// tests/chat.test.js — auth, CSRF, room permissions, streams
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');

let site, admin, user, guest;

test.before(async () => {
    site = await startSite();
    admin = await makeAdmin(site);
    user = new Client(site);
    await user.register('alice');
    guest = await new Client(site).init();
});
test.after(() => site.stop());

test('auth: wrong password is rejected, right one works', async () => {
    const c = new Client(site);
    assert.equal((await c.login('alice', 'wrongpassword')).status, 401);
    const ok = await c.login('alice');
    assert.equal(ok.status, 200);
    assert.equal(ok.json.username, 'alice');
});

test('auth: registration validates username and password', async () => {
    const c = new Client(site);
    assert.equal((await c.register('guest_abc')).status, 400, 'guest_ prefix is reserved');
    assert.equal((await c.register('bob', 'short')).status, 400, 'password too short');
    assert.equal((await c.register('alice')).status, 409, 'duplicate username');
});

test('guests get a guest_ handle and a CSRF token', async () => {
    assert.match(guest.session.username, /^guest_[0-9a-f]{8}$/);
    assert.ok(guest.csrf.length >= 32);
});

test('CSRF: sends without a valid token are refused (guest and user)', async () => {
    for (const c of [guest, user]) {
        const r = await c.post('/api/uplink_send.php', { room_id: 'general', message: 'x' }, { csrf: false });
        assert.equal(r.status, 403);
        const bad = await c.post('/api/uplink_send.php', { room_id: 'general', message: 'x' },
            { csrf: false, headers: { 'X-CSRF-Token': 'nope' } });
        assert.equal(bad.status, 403);
    }
});

test('rooms: guests and users can post in general', async () => {
    assert.equal((await guest.send('general', 'hi from guest')).json.success, true);
    assert.equal((await user.send('general', 'hi from alice')).json.success, true);
});

test('rooms: private (announcement) rooms are admin-post only', async () => {
    assert.equal((await user.send('announcements', 'nope')).status, 403);
    assert.equal((await admin.send('announcements', 'news!')).json.success, true);
});

test('rooms: hidden rooms are admin-read and admin-post only', async () => {
    assert.equal((await user.send('admin', 'nope')).status, 403);
    assert.equal((await admin.send('admin', 'secret')).json.success, true);

    assert.equal((await user.get('/api/get_feed.php?room_id=admin')).status, 403);
    assert.equal((await guest.get('/api/get_feed.php?room_id=admin')).status, 403);
    const feed = await admin.get('/api/get_feed.php?room_id=admin');
    assert.ok(feed.json.messages.some((m) => m.message === 'secret'));
    // the newest id a non-admin sees does not move with hidden-room messages (no activity leak)
    const seen = (await user.get('/api/get_feed.php?room_id=general&limit=1')).json.latest_id;
    await admin.send('admin', 'secret2');
    assert.equal((await user.get('/api/get_feed.php?room_id=general&limit=1')).json.latest_id, seen);
    assert.ok((await admin.get('/api/get_feed.php?room_id=general&limit=1')).json.latest_id > seen);
});

test('stream: resumes from Last-Event-ID and hides hidden rooms from non-admins', async () => {
    const before = (await user.get('/api/get_feed.php?room_id=general&limit=1')).json.latest_id;
    await admin.send('admin', 'hidden-after');
    await user.send('general', 'public-after');

    const forUser = await user.stream('/api/uplink_stream.php', { headers: { 'Last-Event-ID': String(before) } });
    const userMsgs = forUser.events.filter((e) => e.event === 'message').map((e) => e.json.message);
    assert.ok(userMsgs.includes('public-after'));
    assert.ok(!userMsgs.includes('hidden-after'));
    // every message event carries its id so reconnects can resume
    assert.ok(forUser.events.filter((e) => e.event === 'message').every((e) => Number(e.id) === e.json.id));

    const forAdmin = await admin.stream(`/api/uplink_stream.php?last_id=${before}`);
    const adminMsgs = forAdmin.events.filter((e) => e.event === 'message').map((e) => e.json.message);
    assert.ok(adminMsgs.includes('hidden-after') && adminMsgs.includes('public-after'));
});

test('delete: admin only, with CSRF', async () => {
    const id = (await user.get('/api/get_feed.php?room_id=general&limit=1')).json.messages[0].id;
    assert.equal((await user.post('/api/delete_message.php', { id })).status, 403);
    assert.equal((await admin.post('/api/delete_message.php', { id }, { csrf: false })).status, 403);
    assert.equal((await admin.post('/api/delete_message.php', { id })).json.success, true);
    const feed = await user.get('/api/get_feed.php?room_id=general&limit=50');
    assert.ok(!feed.json.messages.some((m) => m.id === id));
    // who has the chat open is told by the stream; about a hidden room only the admin is, and its activity does not show in the first id either
    await admin.send('admin', 'hidden-gone');
    const hidden = (await admin.get('/api/get_feed.php?room_id=admin&limit=1')).json.messages[0].id;
    await admin.post('/api/delete_message.php', { id: hidden });
    const gone = async (c) => { const s = await c.stream('/api/uplink_stream.php'); return [s.events.filter((e) => e.event === 'delete').map((e) => e.json.id), Number(s.events.find((e) => e.event === 'ready').id)]; };
    const [forUser, ready] = await gone(user), [forAdmin] = await gone(admin);
    assert.ok(forUser.includes(id) && !forUser.includes(hidden) && ready < hidden);
    assert.ok(forAdmin.includes(id) && forAdmin.includes(hidden));
});

test('moderation commands: admin gets a success notice, users are refused', async () => {
    const ok = await admin.send('general', '/grantbook alice');
    assert.equal(ok.json.success, true);
    assert.match(ok.json.notice, /COMMAND SUCCESS/);
    assert.equal((await user.send('general', '/ban root_admin')).status, 403);
});

test('a command the server does not know is refused, never shown to the room', async () => {
    for (const m of ['/donor add 20 user=alice name=Alice', '/whois alice', '/bna alice', '/donor\tadd 5', '/grant-cv alice']) {
        const r = await admin.send('general', m);
        assert.equal(r.status, 400, m);
        assert.match(r.json.error, /UNKNOWN_COMMAND/);
    }
    assert.equal((await user.send('general', '/24 are 256 addresses, see /etc/hosts')).status, 200, 'not a command');
    const feed = (await guest.get('/api/get_feed.php?room_id=general&limit=50')).json.messages.map((m) => m.message);
    assert.ok(!feed.some((m) => /donor|whois|bna/.test(m)));
});

test('nobody writes in a room that does not exist: nothing waits there for the day it is made', async () => {
    site.db('DELETE FROM rate_limits');
    for (const [who, room] of [[guest, 'avvisi'], [user, 'genral'], [admin, 'genral'], [user, '!!!']]) {
        const r = await who.send(room, 'scritto prima');
        assert.deepEqual([r.status, r.json.code], [404, 'no_room'], room);
    }
    assert.equal(site.db("SELECT COUNT(*) AS n FROM transmissions WHERE message = 'scritto prima'")[0].n, 0);
    assert.equal((await admin.post('/api/rooms.php', { id: 'avvisi', name: 'Avvisi', is_private: true })).json.success, true);
    assert.equal((await admin.send('avvisi', 'ora si')).status, 200);
    assert.equal((await guest.send('avvisi', 'io no')).json.code, 'read_only');
});

test('parameters sent as arrays or not in UTF-8 get an answer, not an empty 500', async () => {
    for (const [url, status] of [['/?lang[]=it', 200], ['/api/lang.php?lang[]=x', 200], ['/api/get_feed.php?room_id[]=x', 200], ['/api/get_user_profile.php?username[]=x', 400], ['/api/get_user_profile.php?username=%ff', 404]]) {
        const r = await guest.get(url);
        assert.equal(r.status, status, url);
        assert.ok(r.text.length > 20, url);
    }
});

test('security headers: baseline on API, CSP (report-only by default) on pages', async () => {
    const api = await guest.get('/api/get_feed.php?room_id=general');
    assert.equal(api.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(api.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(api.headers.get('strict-transport-security'), null, 'HSTS only over HTTPS (the test site is plain HTTP)');
    assert.equal(api.headers.get('x-frame-options'), 'SAMEORIGIN');
    const page = await guest.get('/');
    const csp = page.headers.get('content-security-policy-report-only');
    assert.ok(csp && csp.includes("frame-ancestors 'self'") && csp.includes("object-src 'none'"));
    assert.equal(page.headers.get('content-security-policy'), null);
});
