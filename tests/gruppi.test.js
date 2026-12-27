// tests/gruppi.test.js — the groups of the chat (api/groups.php): nothing of a group reaches anybody outside it, who may do what, the limits, a deleted account
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { startSite, Client, makeAdmin } = require('./helpers');

const SECRET = 'segretissimo-del-gruppo', CHOICE = 'scelta-riservata', NAME = 'Gruppo riservato';
let site, ann, bob, cat, out, admin, guest;
const ids = {};
const url = '/api/groups.php';
const free = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* table not created yet */ } };
const act = (c, body, opts) => { free(); return c.post(url, body, opts); };
const ok = async (c, body) => { const r = await act(c, body); assert.equal(r.status, 200, JSON.stringify(body) + r.text); return r.json; };
const list = async (c) => (await c.get(url + '?action=list')).json.groups;
const thread = (c, id, q = '') => c.get(`${url}?action=thread&id=${id}${q}`);
const user = async (name) => { free(); const c = new Client(site); await c.register(name); ids[name] = site.db('SELECT id FROM accounts WHERE username = ?', [name])[0].id; return c; };
const n = (sql, p = []) => Number(Object.values(site.db(sql, p)[0])[0]);

test.before(async () => {
    site = await startSite();
    [ann, bob, cat, out] = [await user('gr_ann'), await user('gr_bob'), await user('gr_cat'), await user('gr_out')];
    free();
    admin = await makeAdmin(site, 'gr_admin');
    guest = await new Client(site).init();
});
test.after(() => site.stop());

test('LEAK: an outsider, a guest, a removed member and an admin outside the group get nothing from any endpoint', async () => {
    const { id } = await ok(ann, { action: 'create', name: NAME, people: ['gr_bob', 'gr_cat'] });
    const msg = (await ok(bob, { action: 'send', id, message: SECRET })).message;
    const poll = (await ok(ann, { action: 'send', id, message: `/poll ${SECRET}? | ${CHOICE} | altro` })).message;
    await ok(ann, { action: 'send', id, message: 'risposta', reply_to: msg.id });
    await ok(ann, { action: 'react', message_id: msg.id, emoji: '👍', on: true });
    assert.ok((await thread(cat, id)).text.includes(SECRET), 'a member reads it, also what was written before');
    await ok(cat, { action: 'vote', message_id: poll.id, choice: 0 });
    await ok(ann, { action: 'remove', id, user_id: ids.gr_cat });

    const clean = (r, what) => { for (const s of [SECRET, CHOICE, NAME]) assert.ok(!r.text.includes(s), `${what}: ${s} in ${r.text.slice(0, 300)}`); };
    for (const [who, c, no] of [['outsider', out, 404], ['removed', cat, 404], ['admin', admin, 404], ['guest', guest, 401]]) {
        free();
        for (const q of [`?action=thread&id=${id}`, `?action=thread&id=${id}&before=99`, `?action=thread&id=${id}&peek=1`]) {
            const r = await c.get(url + q);
            assert.equal(r.status, no, `${who} ${q}`);
            clean(r, who + q);
        }
        const l = await c.get(url + '?action=list'), s = await c.get(`${url}?action=since&id=${id}&after=0&rev=0`);
        clean(l, who); clean(s, who);
        if (no === 404) { assert.deepEqual(l.json.groups, []); assert.equal(s.json.open, null); }
        for (const body of [{ action: 'send', id, message: 'x' }, { action: 'react', message_id: msg.id, emoji: '👍', on: true }, { action: 'vote', message_id: poll.id, choice: 0 }, { action: 'delete', message_id: msg.id },
            { action: 'rename', id, name: 'x' }, { action: 'add', id, username: 'gr_out' }, { action: 'remove', id, user_id: ids.gr_bob }, { action: 'owner', id, user_id: ids.gr_bob }, { action: 'drop', id }, { action: 'leave', id }, { action: 'accept', id }]) {
            const r = await act(c, body);
            assert.equal(r.status, no, `${who} ${body.action}: ${r.text}`);
            clean(r, who + body.action);
        }
        // the other doors of the chat: the feed with the inner name of the group too, the stream from the start, a quote, a report, the count, the export
        free();
        for (const p of ['/api/get_feed.php?room_id=general&limit=50', `/api/get_feed.php?room_id=g:${id}`, `/api/get_feed.php?room_id=g${id}`, '/api/rooms.php', '/api/dm.php?action=unread', '/api/dm.php?action=conversations', '/api/dm.php?action=since&after=0',
            '/api/notifiche.php?action=list', '/api/account_data.php?action=export', '/pages/chat.php', `/pages/profilo.php?u=gr_ann`]) clean(await c.get(p), who + p);
        const events = (await c.stream('/api/uplink_stream.php?last_id=0', { ms: 1200 })).events;
        for (const x of [SECRET, CHOICE, NAME]) assert.ok(!JSON.stringify(events).includes(x), who + ' stream');
        free();
        assert.equal((await c.post('/api/report.php', { kind: 'group', id: msg.id })).status, no, who + ' report');
        for (const kind of ['react', 'vote']) assert.notEqual((await c.post('/api/chat_react.php', { action: kind, id: msg.id, emoji: '👍', on: true, choice: 0 })).status, 200);
        assert.notEqual((await c.post('/api/uplink_send.php', { room_id: `g:${id}`, message: 'x' })).status, 200);
    }
    assert.equal((await cat.get('/api/dm.php?action=unread')).json.unread, 0, 'a removed member counts nothing');
    assert.ok(!JSON.stringify(site.db('SELECT * FROM notifications')).includes(SECRET), 'no text in the notifications');
    assert.equal(n("SELECT COUNT(*) FROM notifications WHERE kind = 'gruppo' AND user_id = ?", [ids.gr_cat]), 0, 'the notification with the name went with the membership');
    assert.equal(n('SELECT COUNT(*) FROM transmissions'), 0, 'nothing in the table of the rooms');
    const bobs = (await bob.get('/api/account_data.php?action=export')).json;
    assert.deepEqual(bobs.chat_group_messages.map((m) => m.body), [SECRET], 'the export has only what this person wrote');
    assert.ok(!JSON.stringify(bobs).includes(CHOICE));
    assert.equal((await thread(bob, id)).json.messages.length, 3, 'nothing was written or deleted by the others');
});

test('the message of another group cannot be quoted, and a group message does not wake the hub', async () => {
    const a = (await ok(ann, { action: 'create', name: 'A', people: ['gr_bob'] })).id, b = (await ok(ann, { action: 'create', name: 'B', people: ['gr_out'] })).id;
    const m = (await ok(ann, { action: 'send', id: a, message: 'solo in A' })).message;
    const r = await act(out, { action: 'send', id: b, message: 'cosa?', reply_to: m.id });
    assert.equal(r.json.code, 'quote_gone');
    site.db('INSERT INTO chat_group_messages (group_id, user_id, body, reply_to) VALUES (?, ?, ?, ?)', [b, ids.gr_out, 'forzata', m.id]);
    assert.ok(!(await thread(out, b)).text.includes('solo in A'), 'not even with a wrong row in the table');
    assert.ok(!/notifyChatHub/.test(require('fs').readFileSync(site.root + '/public/api/groups.php', 'utf8')));
});

test('unread, who added me, mark as read, updates and deletions reach the open page', async () => {
    const { id } = await ok(ann, { action: 'create', name: 'Gita', people: ['gr_bob', 'gr_nobody'] });
    assert.deepEqual((await ok(ann, { action: 'create', name: 'Vuoto', people: ['gr_nobody'] })).refused, ['gr_nobody']);
    const mine = async () => (await list(bob)).find((g) => g.id === id);
    assert.deepEqual([(await mine()).added_by, (await mine()).unread], ['gr_ann', 1]);
    assert.equal(n("SELECT COUNT(*) FROM notifications WHERE kind = 'gruppo' AND user_id = ? AND body = 'Gita'", [ids.gr_bob]), 1);
    const count = async () => (await bob.get('/api/dm.php?action=unread')).json.unread, before = await count();
    await thread(bob, id, '&peek=1');
    assert.equal(await count(), before);
    await thread(bob, id);
    assert.equal(await count(), before - 1);
    await ok(bob, { action: 'accept', id });
    assert.equal((await mine()).added_by, null);
    const m = (await ok(ann, { action: 'send', id, message: 'si parte' })).message;
    await ok(bob, { action: 'send', id, message: 'arrivo' });
    assert.equal((await mine()).unread, 1, 'my own do not count');
    let s = (await bob.get(`${url}?action=since&id=${id}&after=0&rev=0&peek=1`)).json;
    assert.deepEqual(s.open.messages.map((x) => x.message), ['si parte', 'arrivo']);
    assert.equal((await mine()).unread, 1);
    const last = s.open.messages[1].id;
    await bob.get(`${url}?action=since&id=${id}&after=${last}&rev=0`);
    assert.equal((await mine()).unread, 0, 'the page that comes back in front reads what it already had');
    await ok(ann, { action: 'react', message_id: m.id, emoji: '🎉', on: true });
    s = (await bob.get(`${url}?action=since&id=${id}&after=${last}&rev=0`)).json;
    assert.deepEqual(s.open.updates.map((u) => [u.id, u.reactions, u.my]), [[m.id, { '🎉': 1 }, []]]);
    assert.deepEqual((await bob.get(`${url}?action=since&id=${id}&after=${last}&rev=${s.open.updates[0].rev}`)).json.open.updates, []);
    assert.equal((await act(bob, { action: 'delete', message_id: m.id })).status, 403, 'not my message, not my group');
    await ok(ann, { action: 'delete', message_id: last });   // the owner
    await ok(ann, { action: 'delete', message_id: m.id });
    s = (await bob.get(`${url}?action=since&id=${id}&after=${last}&rev=0`)).json;
    assert.deepEqual(s.open.deleted, [m.id, last]);
    assert.equal(n("SELECT COUNT(*) FROM chat_group_messages WHERE group_id = ? AND body != ''", [id]), 0);
    assert.equal(n('SELECT COUNT(*) FROM chat_group_reactions WHERE message_id = ?', [m.id]), 0);
});

test('polls: votes and totals as in the rooms, a wrong poll or choice is refused', async () => {
    const { id } = await ok(ann, { action: 'create', name: 'Voti', people: ['gr_bob'] });
    const p = (await ok(ann, { action: 'send', id, message: '/poll Mare? | Si | No' })).message;
    assert.deepEqual([p.message, p.poll], ['Mare?', { options: ['Si', 'No'], votes: [0, 0], mine: null }]);
    await ok(ann, { action: 'vote', message_id: p.id, choice: 0 });
    assert.deepEqual((await ok(bob, { action: 'vote', message_id: p.id, choice: 1 })).update.poll.votes, [1, 1]);
    assert.deepEqual((await ok(bob, { action: 'vote', message_id: p.id, choice: 0 })).update.poll, { options: ['Si', 'No'], votes: [2, 0], mine: 0 });
    for (const choice of [2, -1, '0']) assert.equal((await act(bob, { action: 'vote', message_id: p.id, choice })).status, 404);
    assert.equal((await act(ann, { action: 'send', id, message: '/poll Una? | a' })).json.code, 'poll_usage');
    assert.equal((await act(ann, { action: 'react', message_id: p.id, emoji: 'x', on: true })).status, 400);
});

test('only the owner changes the group; hand over; everybody can leave; an empty group is deleted', async () => {
    const { id } = await ok(ann, { action: 'create', name: '  Nome\n  lungo ', people: ['gr_bob'] });
    assert.equal((await list(ann)).find((g) => g.id === id).name, 'Nome lungo');
    for (const body of [{ action: 'rename', id, name: 'x' }, { action: 'add', id, username: 'gr_out' }, { action: 'remove', id, user_id: ids.gr_ann }, { action: 'owner', id, user_id: ids.gr_bob }, { action: 'drop', id }]) assert.equal((await act(bob, body)).status, 403, body.action);
    for (const name of ['', '   ', 'x'.repeat(41), ['a'], null]) assert.equal((await act(ann, { action: 'rename', id, name })).status, 400);
    await ok(ann, { action: 'rename', id, name: 'Nuovo' });
    await ok(ann, { action: 'add', id, username: 'gr_cat' });
    assert.equal((await act(ann, { action: 'add', id, username: 'gr_cat' })).json.code, 'already');
    assert.equal((await act(ann, { action: 'add', id, username: 'gr_nobody' })).json.code, 'no_user');
    assert.equal((await act(ann, { action: 'owner', id, user_id: ids.gr_out })).status, 404, 'only to somebody in the group');
    await ok(ann, { action: 'owner', id, user_id: ids.gr_cat });
    assert.equal((await act(ann, { action: 'rename', id, name: 'x' })).status, 403);
    await ok(cat, { action: 'leave', id });
    const people = (await thread(bob, id)).json.group.people;
    assert.deepEqual([people.length, people.filter((p) => p.owner).length], [2, 1], 'somebody else is the owner now');
    await ok(ann, { action: 'leave', id });
    await ok(bob, { action: 'send', id, message: 'solo' });
    await ok(bob, { action: 'leave', id });
    for (const t of ['chat_groups WHERE id', 'chat_group_members WHERE group_id', 'chat_group_messages WHERE group_id']) assert.equal(n(`SELECT COUNT(*) FROM ${t} = ?`, [id]), 0, t);
});

test('blocks: neither side can add the other; "leave and block" stops whoever added me', async () => {
    const dan = await user('gr_dan'), eve = await user('gr_eve');
    await dan.post('/api/dm.php', { action: 'block', user_id: ids.gr_eve });
    const { id, refused } = await ok(eve, { action: 'create', name: 'Trappola', people: ['gr_dan', 'gr_bob'] });
    assert.deepEqual(refused, ['gr_dan']);
    assert.equal((await act(eve, { action: 'add', id, username: 'gr_dan' })).json.code, 'cannot_add');
    const other = (await ok(dan, { action: 'create', name: 'D', people: ['gr_eve'] }));
    assert.deepEqual(other.refused, ['gr_eve']);
    await ok(bob, { action: 'leave', id, block: true });
    assert.equal((await act(eve, { action: 'add', id, username: 'gr_bob' })).json.code, 'cannot_add');
    assert.ok(!(await list(bob)).some((g) => g.id === id));
});

test('limits: 50 people, 20 groups, message length, CSRF, a suspended account cannot write but can leave', async () => {
    const fay = await user('gr_fay');
    const { id } = await ok(fay, { action: 'create', name: 'Pieno', people: ['gr_ann'] });
    for (let i = 0; i < 48; i++) site.db('INSERT INTO chat_group_members (group_id, user_id) VALUES (?, ?)', [id, 9000 + i]);
    assert.equal((await act(fay, { action: 'add', id, username: 'gr_bob' })).json.code, 'full');
    for (let i = 0; i < 19; i++) site.db("INSERT INTO chat_groups (name, owner_id) VALUES ('x', ?)", [ids.gr_fay]);
    assert.equal((await act(fay, { action: 'create', name: 'Uno di troppo' })).json.code, 'too_many');
    const g = (await ok(ann, { action: 'create', name: 'Mio', people: ['gr_fay'] })).id;
    assert.equal((await act(ann, { action: 'owner', id: g, user_id: ids.gr_fay })).json.code, 'owner_full');
    assert.equal((await act(ann, { action: 'send', id, message: 'x'.repeat(1001) })).json.code, 'too_long');
    assert.equal((await act(ann, { action: 'send', id, message: ' ' })).status, 400);
    assert.equal((await act(ann, { action: 'send', id, message: 'x' }, { csrf: false })).status, 403);
    free();
    for (let i = 0; i < 30; i++) await ann.post(url, { action: 'send', id, message: 'm' + i });
    assert.equal((await ann.post(url, { action: 'send', id, message: 'troppo' })).status, 429);
    site.db("UPDATE accounts SET banned_until = datetime('now', '+1 day') WHERE username = 'gr_fay'");
    for (const body of [{ action: 'send', id, message: 'x' }, { action: 'create', name: 'x' }, { action: 'rename', id, name: 'x' }]) assert.equal((await act(fay, body)).json.code, 'restricted');
    assert.equal((await act(fay, { action: 'leave', id })).status, 200);
});

test('report: the administrators get that one message, without the name of the group', async () => {
    const { id } = await ok(ann, { action: 'create', name: 'Nome del gruppo', people: ['gr_bob'] });
    await ok(ann, { action: 'send', id, message: 'messaggio innocente' });
    const long = 'brutto ' + 'x'.repeat(400);
    const m = (await ok(ann, { action: 'send', id, message: long })).message;
    free();
    assert.equal((await bob.post('/api/report.php', { kind: 'group', id: m.id })).status, 200);
    const got = site.db("SELECT user_id, body FROM notifications WHERE kind = 'segnalazione'");
    assert.deepEqual(got, [{ user_id: site.db("SELECT id FROM accounts WHERE username = 'gr_admin'")[0].id, body: `Gruppo / Group · /delmsg ${m.id} · gr_ann: ` + long }]);
    assert.equal((await thread(admin, id)).status, 404, 'the group stays closed');
    const other = (await ok(ann, { action: 'send', id, message: 'mai segnalato' })).message;
    assert.equal((await admin.post('/api/groups.php', { action: 'delete', message_id: other.id })).status, 404, 'only what was reported');
    assert.equal((await admin.post('/api/groups.php', { action: 'react', message_id: m.id, emoji: '👍' })).status, 404, 'removing, nothing else');
    await ok(admin, { action: 'delete', message_id: m.id });
    assert.equal(site.db('SELECT body FROM chat_group_messages WHERE id = ' + m.id)[0].body, '');
});

test('the app: which group and how many, never the text, once', async () => {
    const { id } = await ok(ann, { action: 'create', name: 'Telefono', people: ['gr_bob'] });
    await thread(bob, id);
    const token = 'a'.repeat(64), now = Math.floor(Date.now() / 1000);
    site.db('INSERT INTO app_devices (user_id, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)', [ids.gr_bob, crypto.createHash('sha256').update(token).digest('hex'), now, now]);
    const ask = async (q = '') => (await fetch(site.base + '/api/app_notifiche.php' + q, { headers: { Authorization: 'Bearer ' + token } })).json();
    const start = await ask(), q = `?n=${start.n}&m=${start.m}`;
    await ok(ann, { action: 'send', id, message: SECRET });
    const r = await ask(q);
    assert.deepEqual(r.items, [{ id: 'g' + id, channel: 'messaggi', title: 'Telefono', url: '/pages/chat.php#group/' + id, body: 'A message in the group' }].map((x) => ({ ...x, body: r.items[0] && r.items[0].body })));
    assert.match(r.items[0].body, /^(A message in the group|Un messaggio nel gruppo)$/);
    assert.deepEqual((await ask(q)).items, [], 'told once');
});

test('erasing the account of the owner: the group goes to the next one, its messages, votes and name go', async () => {
    const own = await user('gr_own');
    const { id } = await ok(own, { action: 'create', name: 'Orfano', people: ['gr_bob', 'gr_ann'] });
    const alone = (await ok(own, { action: 'create', name: 'Solo mio' })).id;
    await ok(own, { action: 'send', id, message: 'parole del proprietario' });
    const p = (await ok(bob, { action: 'send', id, message: '/poll Si? | a | b' })).message;
    await ok(own, { action: 'vote', message_id: p.id, choice: 0 });
    await ok(own, { action: 'react', message_id: p.id, emoji: '👍', on: true });
    free();
    const r = await own.post('/api/account_data.php', { action: 'delete', password: 'password123' });
    assert.equal(r.status, 200, r.text);
    const t = await thread(bob, id);
    assert.deepEqual([t.json.messages.length, t.json.messages[0].poll.votes, t.json.messages[0].reactions, t.json.group.people.filter((x) => x.owner).length, t.json.group.added_by], [1, [0, 0], {}, 1, null]);
    assert.ok(!t.text.includes('gr_own') && !t.text.includes('parole del proprietario'));
    assert.equal(n('SELECT COUNT(*) FROM chat_groups WHERE id = ?', [alone]), 0);
    for (const c of ['chat_group_members WHERE user_id', 'chat_group_members WHERE added_by', 'chat_group_messages WHERE user_id', 'chat_group_poll_votes WHERE user_id', 'chat_group_reactions WHERE user_id']) assert.equal(n(`SELECT COUNT(*) FROM ${c} = ?`, [ids.gr_own]), 0, c);
});

test('retention: the messages of the groups last as long as the private ones', async () => {
    const { id } = await ok(ann, { action: 'create', name: 'Vecchio' });
    const p = (await ok(ann, { action: 'send', id, message: '/poll Vecchia? | a | b' })).message;
    await ok(ann, { action: 'send', id, message: 'nuovo' });
    site.db("UPDATE chat_group_messages SET created_at = datetime('now', '-400 days') WHERE id = ?", [p.id]);
    execFileSync('php', [site.root + '/public/api/retention.php']);
    assert.deepEqual(site.db('SELECT body FROM chat_group_messages WHERE group_id = ?', [id]), [{ body: 'nuovo' }]);
    assert.equal(n('SELECT COUNT(*) FROM chat_group_polls WHERE message_id = ?', [p.id]), 0);
});
