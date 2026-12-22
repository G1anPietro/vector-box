// tests/segnala.test.js — reporting a message to the administrators, and blocking a guest from writing
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');

let site, admin, user;
test.before(async () => {
    site = await startSite({ TRUSTED_PROXIES: '127.0.0.1' });
    admin = await makeAdmin(site);
    user = new Client(site);
    await user.register('alice');
});
test.after(() => site.stop());
const from = (ip) => ({ headers: { 'X-Forwarded-For': ip } });
const write = (c, ip, message = 'hi') => c.post('/api/uplink_send.php', { room_id: 'general', message }, from(ip));
const lastId = () => site.db('SELECT MAX(id) id FROM transmissions')[0].id;

test('a report reaches every admin once; hidden rooms and wrong ids do not exist; CSRF is needed', async () => {
    const guest = await new Client(site).init();
    await write(guest, '198.51.100.7', 'something bad');
    const id = lastId();
    assert.equal((await user.post('/api/report.php', { kind: 'chat', id }, { csrf: false })).status, 403);
    assert.equal((await user.post('/api/report.php', { kind: 'chat', id })).json.success, true);
    assert.equal((await user.post('/api/report.php', { kind: 'chat', id })).json.success, true, 'again: fine, but no second notice');
    const notes = site.db("SELECT n.body, a.username FROM notifications n JOIN accounts a ON a.id = n.user_id WHERE n.kind = 'segnalazione'");
    assert.equal(notes.length, 1);
    assert.equal(notes[0].username, 'root_admin');
    assert.match(notes[0].body, /#general · guest_[0-9a-f]{8}: something bad/);
    await admin.send('admin', 'secret');
    assert.equal((await user.post('/api/report.php', { kind: 'chat', id: lastId() })).status, 404);
    assert.equal((await user.post('/api/report.php', { kind: 'accounts', id: 1 })).status, 400);
    assert.equal((await user.post('/api/report.php', { kind: 'chat', id }, from('203.0.113.50'))).status, 200);
});

test('a blocked guest cannot come back with a new name; accounts and other connections still write; unban works', async () => {
    const troll = await new Client(site).init(), again = await new Client(site).init(), other = await new Client(site).init();
    assert.equal((await write(troll, '203.0.113.9')).status, 200);
    const name = troll.session.username;
    assert.equal((await user.send('general', `/ban ${name}`)).status, 403, 'admins only');
    assert.match((await admin.send('general', `/ban ${name}`)).json.notice, /720 minute/);
    assert.equal((await write(troll, '203.0.113.9')).status, 403);
    assert.equal((await write(again, '203.0.113.9')).status, 403, 'a new session is not a way around');
    assert.equal((await again.post('/api/guestbook.php', { action: 'sign', message: 'x' }, from('203.0.113.9'))).status, 403);
    assert.equal((await write(user, '203.0.113.9')).status, 200, 'an account on the same connection');
    assert.equal((await write(other, '203.0.113.10')).status, 200);
    assert.equal((await admin.send('general', `/unban ${name}`)).json.success, true);
    assert.equal((await write(again, '203.0.113.9')).status, 200);
    assert.equal((await admin.send('general', '/ban guest_00000000')).json.success, false, 'never seen');
});

test('IPv6: the block covers the /64, for the minutes asked and never more than 12 hours', async () => {
    const g = await new Client(site).init();
    await write(g, '2001:db8:1:2::5');
    assert.equal((await admin.post('/api/moderate_user.php', { username: g.session.username, action: 'timeout', minutes: 99999 })).json.success, true);
    assert.equal((await write(await new Client(site).init(), '2001:db8:1:2:aaaa::1')).status, 403);
    assert.equal((await write(await new Client(site).init(), '2001:db8:1:3::1')).status, 200);
    const left = site.db('SELECT MAX(until) u FROM guest_bans')[0].u - Date.now() / 1000;
    assert.ok(left > 700 * 60 && left <= 720 * 60);
});
