// tests/account-sicurezza.test.js — what an open session alone must not be able to do, bans that say the truth, and an erasure/export that miss nothing.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client, makeAdmin, REPO } = require('./helpers');

let site, admin;
const IP = (ip) => ({ headers: { 'X-Forwarded-For': ip } });
const clear = () => site.db('DELETE FROM rate_limits');
const person = async (name) => { clear(); const c = new Client(site); await c.register(name); return c; };
const idOf = (name) => site.db('SELECT id FROM accounts WHERE username = ?', [name])[0].id;
const form = async (c, data) => {
    const token = /name="csrf_token" value="([0-9a-f]+)"/.exec((await c.get('/pages/account.php?lang=en')).text)[1];
    const res = await fetch(site.base + '/pages/account.php?lang=en', { method: 'POST', redirect: 'manual', headers: { Cookie: c.cookieHeader() }, body: new URLSearchParams({ csrf_token: token, ...data }) });
    c.storeCookies(res);
    return res.text();
};
const passkey = (uid) => site.db("INSERT INTO passkeys (user_id, cred_id, public_key, name, created_at) VALUES (?, ?, 'x', 'Key', 1)", [uid, 'cred' + uid]);
const count = (table, uid) => site.db(`SELECT COUNT(*) n FROM ${table} WHERE user_id = ?`, [uid])[0].n;

test.before(async () => { site = await startSite({ TRUSTED_PROXIES: '127.0.0.1' }); admin = await makeAdmin(site, 'as_admin'); });
test.after(() => site.stop());

test('the e-mail address changes or goes away only with the password; the consent alone is free', async () => {
    const c = await person('as_mail');
    const mail = () => site.db("SELECT email, email_optin FROM accounts WHERE username = 'as_mail'")[0];
    const refused = await form(c, { action: 'save_email', email: 'thief@example.com' });
    assert.match(refused, /Incorrect current password/); assert.match(refused, /value="thief@example\.com"/, 'what was typed is kept');
    assert.equal(mail().email, '');
    await form(c, { action: 'save_email', email: 'me@example.com', password: 'password123' });
    assert.equal(mail().email, 'me@example.com');
    await form(c, { action: 'save_email', email: 'me@example.com', email_optin: '1' });
    assert.equal(mail().email_optin, 1);
    await form(c, { action: 'save_email', email: '' });
    assert.equal(mail().email, 'me@example.com', 'removing it needs the password too');
    await form(c, { action: 'save_email', email: '', password: 'password123' });
    assert.equal(mail().email, '');
});

test('password guesses inside an open session stop at ten, whichever form they use', async () => {
    const c = await person('as_guess');
    clear();
    for (let i = 0; i < 5; i++) assert.match(await form(c, { action: 'change_password', old_password: 'wrong' + i, new_password: 'new-password-1' }), /Incorrect current password/);
    for (let i = 0; i < 5; i++) assert.match(await form(c, { action: 'change_username', new_username: 'as_guess2', password: 'wrong' + i }), /Incorrect current password/);
    assert.match(await form(c, { action: 'change_password', old_password: 'password123', new_password: 'new-password-1' }), /Too many attempts/);
});

test('a new password: the page mentions the passkeys; the command line tool puts everybody out', async () => {
    const c = await person('as_reset'); const id = idOf('as_reset');
    assert.ok(!(await form(c, { action: 'change_password', old_password: 'password123', new_password: 'password456' })).includes('passkeys still work'));
    passkey(id);
    assert.match(await form(c, { action: 'change_password', old_password: 'password456', new_password: 'password123' }), /passkeys still work/);
    fs.mkdirSync(path.join(site.root, 'tools'), { recursive: true }); fs.copyFileSync(path.join(REPO, 'tools', 'password-reset.php'), path.join(site.root, 'tools', 'password-reset.php'));   // it opens the database next to it
    execFileSync('php', [path.join(site.root, 'tools', 'password-reset.php'), 'AS_RESET', ' from-the-cli ']);
    assert.deepEqual([count('passkeys', id), count('account_sessions', id)], [0, 0]);
    assert.notEqual((await c.get('/api/check_session.php')).json.username, 'as_reset');
    clear(); assert.equal((await new Client(site).login('as_reset', 'from-the-cli')).json.success, true, 'stored trimmed, like login reads it');
});

test('a ban that touched nobody says so and leaves no line in the admin log', async () => {
    await person('AnnaMaria');
    const before = site.db('SELECT COUNT(*) n FROM admin_log')[0].n;
    for (const username of ['nobody_here', 'as_admin']) for (const action of ['ban', 'timeout']) assert.equal((await admin.post('/api/moderate_user.php', { username, action })).status, 404, username);
    assert.equal((await admin.post('/api/moderate_user.php', { username: 'annamaria', action: 'unban' })).status, 404);
    assert.equal(site.db('SELECT COUNT(*) n FROM admin_log')[0].n, before);
    assert.equal((await admin.post('/api/moderate_user.php', { username: 'AnnaMaria', action: 'ban' })).json.success, true);
    assert.equal(site.db('SELECT target_user_id t FROM admin_log ORDER BY id DESC LIMIT 1')[0].t, idOf('AnnaMaria'), 'the row is tied to the account, not only to its name');
});

test('chat commands are in the admin log, refused ones are not', async () => {
    await person('as_chat');
    const rows = () => site.db("SELECT script, action, target_user_id t, detail FROM admin_log WHERE target_name = 'as_chat' ORDER BY id");
    assert.equal((await admin.post('/api/uplink_send.php', { room_id: 'general', message: '/timeout as_chat 5' })).json.success, true);
    await admin.post('/api/uplink_send.php', { room_id: 'general', message: '/ban as_nobody' });
    assert.deepEqual(rows().map((r) => [r.script, r.action, r.t, JSON.parse(r.detail).minutes]), [['uplink_send', 'timeout', idOf('as_chat'), '5']]);
    assert.equal(site.db("SELECT COUNT(*) n FROM admin_log WHERE target_name = 'as_nobody'")[0].n, 0);
});

test('a short timeout never shortens a longer block of the same connection, and any name on it can lift it', async () => {
    clear();
    const names = [];
    for (let i = 0; i < 2; i++) { const g = new Client(site); await g.init(); names.push(g.session.username); await g.post('/api/uplink_send.php', { room_id: 'general', message: 'hello ' + i }, IP('203.0.113.9')); clear(); }
    const until = () => site.db('SELECT MAX(until) u FROM guest_bans')[0].u;
    await admin.post('/api/moderate_user.php', { username: names[0], action: 'ban' });
    const long = until();
    await admin.post('/api/moderate_user.php', { username: names[1], action: 'timeout', minutes: 1 });
    assert.equal(until(), long);
    assert.equal((await admin.post('/api/moderate_user.php', { username: names[0], action: 'unban' })).json.success, true);
    assert.equal(until(), null);
});

test('the sign-up form cannot be used to try names one after the other', async () => {
    clear();
    const c = await new Client(site).init();
    await new Client(site).register('as_taken');
    const seen = [];
    for (let i = 0; i < 45; i++) seen.push((await c.post('/api/login.php', { action: 'register', username: 'as_taken', password: 'password123', accept_terms: true })).status);
    assert.deepEqual([seen[0], seen[44]], [409, 429]);
    clear();
});

test('mistakes in the sign-up form do not use up the sign-ups of the address', async () => {
    clear();
    const c = await new Client(site).init();
    for (let i = 0; i < 7; i++) assert.equal((await c.post('/api/login.php', { action: 'register', username: 'as_new', password: 'short', accept_terms: true })).status, 400);
    assert.equal((await c.post('/api/login.php', { action: 'register', username: 'as_new', password: 'password123', accept_terms: true })).json.success, true);
    for (let i = 0; i < 4; i++) await new Client(site).register('as_more' + i);
    assert.equal((await new Client(site).register('as_more9')).status, 429, 'five real ones are still the limit');
});

test('signing in again in the same browser leaves one device; a device signed out from the list cannot delete the account', async () => {
    const c = await person('as_dev'); const id = idOf('as_dev');
    await c.login('as_dev'); await c.login('as_dev');
    assert.equal(count('account_sessions', id), 1);
    site.db('DELETE FROM account_sessions WHERE user_id = ?', [id]);
    assert.equal((await c.post('/api/account_data.php', { action: 'delete', password: 'password123' })).status, 401);
    assert.equal(site.db('SELECT COUNT(*) n FROM accounts WHERE id = ?', [id])[0].n, 1);
});

test('the export holds what the person wrote; after the deletion the name is nowhere', async () => {
    const c = await person('as_gone_old'); const id = idOf('as_gone_old');
    await c.post('/api/uplink_send.php', { room_id: 'general', message: 'my very private words, before the new name' });
    await c.post('/api/report.php', { kind: 'chat', id: site.db("SELECT id FROM transmissions WHERE username = 'as_gone_old'")[0].id });
    assert.match(await form(c, { action: 'change_username', new_username: 'as_gone', password: 'password123' }), /Username changed/);
    await person('as_rival');
    assert.equal((await c.post('/api/partite.php', { action: 'new', kind: 'tris', to: 'as_rival' })).status, 200);
    for (let i = 0; i < 40 && !count('notifications', idOf('as_rival')); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(count('notifications', idOf('as_rival')), 1, 'the challenge arrived');
    await c.post('/api/uplink_send.php', { room_id: 'general', message: 'my very private words' });
    await c.post('/api/report.php', { kind: 'chat', id: site.db("SELECT id FROM transmissions WHERE username = 'as_gone'")[0].id });
    assert.ok(site.db("SELECT COUNT(*) n FROM notifications WHERE body LIKE '%private words%'")[0].n > 0, 'the admins were told');
    await admin.post('/api/moderate_book_access.php', { username: 'as_gone', action: 'grant' });
    site.db("INSERT INTO admin_log (admin_id, admin_name, script, action, target_user_id, target_name, detail, created_at) VALUES (1, 'as_admin', 'old', 'ban', NULL, 'as_gone', '{}', 1)");
    await admin.post('/api/admin_users.php', { action: 'set_flag', user_id: id, flag: 'can_use_hunter', value: 1 });
    assert.equal((await c.post('/api/hunter_hide.php', { url: 'https://example.com/listing/1', list: 'saved', on: true })).json.ok, true);
    site.db("INSERT INTO class_board (class_id, kind, title, body, author_id, created_at) VALUES (1, 'annuncio', 'my board post', 'b', ?, 1)", [id]);
    site.db("INSERT INTO class_turns (class_id, subject_id, turn_date, user_ids, note, author_id, created_at) VALUES (1, 1, '2026-01-01', ?, 'my turn', 0, 1)", [JSON.stringify([id])]);
    site.db("INSERT INTO mail_queue (account_id, to_email, subject, body, created_at) VALUES (?, 'x@example.com', 'Reset', 'secret-link', 1)", [id]);
    const text = (await c.get('/api/account_data.php?action=export')).text, ex = JSON.parse(text);
    for (const s of ['my board post', 'my turn', 'listing/1', '"Reset"']) assert.ok(text.includes(s), s);
    assert.ok(!text.includes('secret-link'), 'never a link that still works');
    assert.ok('lang' in ex.account && 'can_use_mail' in ex.account);
    assert.deepEqual(ex.admin_actions_on_this_account.map((r) => r.script).sort(), ['admin_users', 'moderate_book_access', 'old']);

    assert.equal((await c.post('/api/account_data.php', { action: 'delete', password: 'password123', delete_materials: true })).status, 200);
    for (const { name } of site.db("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'notes_fts%'")) {
        const left = site.db(`SELECT * FROM ${name}`).filter((r) => /as_gone|my very private words/.test(JSON.stringify(r)));
        assert.deepEqual(left, [], 'left in ' + name);
    }
    assert.ok(!fs.existsSync(path.join(site.root, 'data', 'hunter', 'users', String(id), 'saved.json')));
});

test('why an account cannot be deleted is said in the language of the page', async () => {
    clear();
    const ask = async (lang) => (await admin.post('/api/account_data.php?lang=' + lang, { action: 'delete', password: 'password123' })).json.error;
    assert.match(await ask('it'), /amministratore non si può/);
    assert.match(await ask('en'), /administrator account cannot/);
    const c = await person('as_manager');
    site.db("INSERT INTO school_classes (name, school, manager_id, status, created_at) VALUES ('5B', 'ITIS', ?, 'active', 1)", [idOf('as_manager')]);
    const r = await c.post('/api/account_data.php?lang=it', { action: 'delete', password: 'password123' });
    assert.equal(r.status, 409);
    assert.match(r.json.error, /Gestisci una classe \(5B\)/);
});
