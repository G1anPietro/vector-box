// tests/classi-permessi.test.js — class permissions: a "roles" holder cannot grant what they lack; AI declaration and timetable rules
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');

test.describe('class permissions', () => {
    let site, mario, luigi, classId, luigiId;
    const api = (c, body) => c.post('/api/classi.php', body);
    const clear = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not there yet */ } };
    test.before(async () => {
        site = await startSite();
        const admin = await makeAdmin(site, 'cp_admin');
        clear(); mario = new Client(site); await mario.register('cp_mario');
        clear(); luigi = new Client(site); await luigi.register('cp_luigi');
        classId = (await api(mario, { action: 'request', name: '5A', school: 'ITIS', adults: true })).json.id;
        await api(admin, { action: 'decide', id: classId, approve: true });
        const code = (await mario.get(`/api/classi.php?action=class&id=${classId}`)).json.class.invite_code;
        await api(luigi, { action: 'join', code });
        luigiId = site.db("SELECT id FROM accounts WHERE username = 'cp_luigi'")[0].id;
    });
    test.after(async () => { await site.stop(); });

    test('a member with only "roles" cannot give themselves other permissions, nor sign the adults declaration', async () => {
        const role = await api(mario, { action: 'save_role', id: classId, name: 'Capo ruoli', perms: ['roles'] });
        assert.equal(role.status, 200);
        assert.equal((await api(mario, { action: 'set_member_access', id: classId, user_id: luigiId, role_id: role.json.role_id, perms: [] })).status, 200);
        const big = await api(luigi, { action: 'save_role', id: classId, name: 'Tutto', perms: ['roles', 'settings', 'members', 'timetable'] });
        assert.equal(big.status, 200);
        const saved = JSON.parse(site.db('SELECT perms FROM class_roles WHERE id = ?', [big.json.role_id])[0].perms);
        assert.deepEqual(saved, ['roles'], 'only what luigi holds');
        assert.equal((await api(luigi, { action: 'set_member_access', id: classId, user_id: luigiId, role_id: 0, perms: ['members', 'settings'] })).status, 200);
        assert.deepEqual(JSON.parse(site.db('SELECT perms FROM class_members WHERE user_id = ?', [luigiId])[0].perms), []);
        assert.equal((await api(luigi, { action: 'ai_switch', id: classId, on: true, adults_confirm: true })).status, 403);
    });

    test('a "roles" holder editing a role keeps the permissions they could not grant', async () => {
        const capo = site.db("SELECT id FROM class_roles WHERE name = 'Capo ruoli'")[0].id;
        await api(mario, { action: 'set_member_access', id: classId, user_id: luigiId, role_id: capo, perms: [] });
        const r = await api(mario, { action: 'save_role', id: classId, name: 'Orario', perms: ['timetable', 'settings'] });
        const roleId = r.json.role_id;
        assert.equal((await api(luigi, { action: 'save_role', id: classId, role_id: roleId, name: 'Orario 2', perms: ['timetable'] })).status, 200);
        const saved = JSON.parse(site.db('SELECT perms FROM class_roles WHERE id = ?', [roleId])[0].perms).sort();
        assert.deepEqual(saved, ['settings', 'timetable'].sort(), 'a rename must not strip settings');
        // nor take away, or delete, a role they could not give
        const code = (await mario.get(`/api/classi.php?action=class&id=${classId}`)).json.class.invite_code;
        clear(); const peach = new Client(site); await peach.register('cp_peach');
        await api(peach, { action: 'join', code });
        const peachId = site.db("SELECT id FROM accounts WHERE username = 'cp_peach'")[0].id;
        const give = (who, role_id) => api(who, { action: 'set_member_access', id: classId, user_id: peachId, role_id, perms: [] });
        const roleOf = () => site.db('SELECT role_id FROM class_members WHERE user_id = ?', [peachId])[0].role_id;
        await give(mario, roleId);
        assert.equal((await give(luigi, 0)).json.code, 'not_allowed');
        assert.equal((await give(luigi, capo)).json.code, 'not_allowed');
        assert.equal((await api(luigi, { action: 'delete_role', id: classId, role_id: roleId })).json.code, 'not_allowed');
        assert.equal(roleOf(), roleId);
        await give(mario, 0);
        assert.equal((await give(luigi, capo)).status, 200, 'a role they hold: given...');
        assert.equal((await give(luigi, 0)).status, 200, '...and taken away');
        assert.equal((await api(mario, { action: 'delete_role', id: classId, role_id: roleId })).status, 200, 'the representative may always');
    });
});
