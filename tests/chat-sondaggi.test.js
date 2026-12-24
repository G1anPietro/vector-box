// tests/chat-sondaggi.test.js — chat: polls, reactions, quotes (who may, hidden and read-only rooms, removed messages, streams)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');

let site, admin, alice, bob, guest;
const act = (c, body, opts) => c.post('/api/chat_react.php', body, opts);
const last = async (c, room = 'general') => (await c.get(`/api/get_feed.php?room_id=${room}&limit=1`)).json.messages[0];
const say = async (c, room, message, extra = {}) => {
    site.db("DELETE FROM rate_limits");
    const r = await c.post('/api/uplink_send.php', { room_id: room, message, ...extra });
    assert.equal(r.status, 200, r.text);
    return last(admin, room);
};

test.before(async () => {
    site = await startSite();
    admin = await makeAdmin(site);
    alice = new Client(site); await alice.register('alice');
    bob = new Client(site); await bob.register('bob');
    guest = await new Client(site).init();
});
test.after(() => site.stop());

test('a poll: the question is the message, badly written ones are refused', async () => {
    const m = await say(alice, 'general', '/poll Pizza o sushi? | Pizza | Sushi |');
    assert.equal(m.message, 'Pizza o sushi?');
    assert.deepEqual(m.poll, { options: ['Pizza', 'Sushi'], votes: [0, 0], mine: null });
    for (const bad of ['/poll', '/poll Solo?', '/poll Una? | a', '/poll Uguali? | a | a', '/poll Troppe? | 1 | 2 | 3 | 4 | 5 | 6 | 7', '/poll | a | b', `/poll Lunga? | a | ${'x'.repeat(81)}`]) {
        site.db('DELETE FROM rate_limits');
        const r = await alice.send('general', bad);
        assert.equal(r.status, 400, bad);
        assert.equal(r.json.code, 'poll_usage', bad);
    }
    assert.equal((await last(alice)).id, m.id, 'nothing was written');
});

test('one vote each, it can be changed; guests, no CSRF and impossible choices are refused', async () => {
    const { id } = await say(alice, 'general', '/poll Mare o monti? | Mare | Monti | Lago');
    assert.deepEqual((await act(alice, { action: 'vote', id, choice: 0 })).json.update.poll, { options: ['Mare', 'Monti', 'Lago'], votes: [1, 0, 0], mine: 0 });
    await act(bob, { action: 'vote', id, choice: 0 });
    await act(alice, { action: 'vote', id, choice: 2 });
    assert.deepEqual((await last(alice)).poll, { options: ['Mare', 'Monti', 'Lago'], votes: [1, 0, 1], mine: 2 });
    assert.equal((await last(bob)).poll.mine, 0);
    assert.equal((await last(guest)).poll.mine, null);

    assert.equal((await act(guest, { action: 'vote', id, choice: 0 })).status, 401);
    assert.equal((await act(alice, { action: 'vote', id, choice: 0 }, { csrf: false })).status, 403);
    for (const choice of [3, -1]) assert.equal((await act(alice, { action: 'vote', id, choice })).status, 404);
    for (const choice of ['0', null, 1.5]) assert.equal((await act(alice, { action: 'vote', id, choice })).status, 400);
    const plain = await say(alice, 'general', 'nessun sondaggio qui');
    assert.equal((await act(alice, { action: 'vote', id: plain.id, choice: 0 })).status, 404);
});

test('reactions: one of each kind per person, off again, only the fixed ones', async () => {
    const { id } = await say(alice, 'general', 'che bello');
    await act(alice, { action: 'react', id, emoji: '👍', on: true });
    await act(alice, { action: 'react', id, emoji: '👍', on: true });
    const r = await act(bob, { action: 'react', id, emoji: '👍', on: true });
    assert.deepEqual(r.json.update.reactions, { '👍': 2 });
    await act(bob, { action: 'react', id, emoji: '🎉', on: true });
    assert.deepEqual((await last(bob)).my.sort(), ['👍', '🎉'].sort());
    await act(bob, { action: 'react', id, emoji: '👍', on: false });
    assert.deepEqual((await last(bob)).reactions, { '👍': 1, '🎉': 1 });
    assert.equal((await act(bob, { action: 'react', id, emoji: '💩', on: true })).status, 400);
    assert.equal((await act(bob, { action: 'react', id, emoji: '👍' })).status, 400);
    assert.equal((await act(guest, { action: 'react', id, emoji: '👍', on: true })).status, 401);
    assert.equal((await act(bob, { action: 'react', id, emoji: '👍', on: true }, { csrf: false })).status, 403);

    site.db("UPDATE accounts SET is_banned = 1 WHERE username = 'bob'");
    assert.equal((await act(bob, { action: 'react', id, emoji: '👍', on: true })).status, 403);
    site.db("UPDATE accounts SET is_banned = 0 WHERE username = 'bob'");
});

test('hidden rooms do not exist for who is not an admin: no vote, reaction or quote; read-only rooms: admins only', async () => {
    const secret = await say(admin, 'admin', '/poll Segreto? | Uno | Due');
    assert.equal((await act(alice, { action: 'vote', id: secret.id, choice: 0 })).status, 404);
    assert.equal((await act(alice, { action: 'react', id: secret.id, emoji: '👍', on: true })).status, 404);
    for (const [who, room] of [[alice, 'general'], [guest, 'general'], [admin, 'general']]) {
        const r = await who.post('/api/uplink_send.php', { room_id: room, message: 'cito', reply_to: secret.id });
        assert.equal(r.status, 404, 'not even an admin carries a quote out of the room');
        assert.ok(!r.text.includes('Segreto'));
    }
    assert.equal((await act(admin, { action: 'vote', id: secret.id, choice: 1 })).status, 200);

    const news = await say(admin, 'announcements', 'novità');
    assert.equal((await act(alice, { action: 'react', id: news.id, emoji: '👍', on: true })).status, 403);
    assert.equal((await act(admin, { action: 'react', id: news.id, emoji: '👍', on: true })).status, 200);
    assert.deepEqual((await last(alice, 'announcements')).reactions, { '👍': 1 }, 'everybody sees them');
});

test('a quote shows the message; once that is removed, no text of it is left, and its poll and reactions go too', async () => {
    const poll = await say(alice, 'general', '/poll Da togliere? | Sì | No');
    await act(bob, { action: 'vote', id: poll.id, choice: 0 });
    await act(bob, { action: 'react', id: poll.id, emoji: '😂', on: true });
    const answer = await say(guest, 'general', 'rispondo', { reply_to: poll.id });
    assert.deepEqual(answer.reply, { id: poll.id, username: 'alice', text: 'Da togliere?' });

    await admin.post('/api/delete_message.php', { id: poll.id });
    const after = await alice.get('/api/get_feed.php?room_id=general&limit=50');
    assert.deepEqual(after.json.messages.find((m) => m.id === answer.id).reply, { id: poll.id, deleted: true });
    assert.ok(!after.text.includes('Da togliere'));
    for (const t of ['chat_polls', 'chat_poll_votes', 'chat_reactions']) assert.equal(site.db(`SELECT COUNT(*) AS n FROM ${t} WHERE message_id = ?`, [poll.id])[0].n, 0, t);
    assert.equal((await act(bob, { action: 'vote', id: poll.id, choice: 1 })).status, 404);
    site.db('DELETE FROM rate_limits');
    assert.equal((await alice.post('/api/uplink_send.php', { room_id: 'general', message: 'tardi', reply_to: poll.id })).json.code, 'quote_gone');
});

test('PHP stream: votes and reactions arrive live, never those of a hidden room', async () => {
    const m = await say(alice, 'general', '/poll Dal vivo? | A | B');
    const secret = await say(admin, 'admin', '/poll Nascosto? | A | B');
    // one stream at a time: PHP's test server can queue two of them on the same worker
    const watch = async (c) => {
        const s = c.stream('/api/uplink_stream.php', { ms: 4500 });
        await new Promise((r) => setTimeout(r, 1200));
        await act(bob, { action: 'vote', id: m.id, choice: 1 });
        await act(alice, { action: 'react', id: m.id, emoji: '❤️', on: true });
        await act(admin, { action: 'vote', id: secret.id, choice: 1 });
        return (await s).events.filter((e) => e.event === 'update').map((e) => e.json);
    };
    const forAlice = await watch(alice), forAdmin = await watch(admin);
    const now = forAlice.filter((u) => u.id === m.id).at(-1);
    assert.deepEqual([now.poll.votes, now.poll.mine, now.reactions, now.my], [[0, 1], null, { '❤️': 1 }, ['❤️']]);
    assert.ok(!('message' in now));
    assert.ok(!forAlice.some((u) => u.id === secret.id));
    assert.ok(forAdmin.some((u) => u.id === secret.id));
});

test('my data: the export has polls, votes and reactions; deleting the account takes them away', async () => {
    const mine = await say(bob, 'general', '/poll Di Bob? | A | B'), other = await say(alice, 'general', '/poll Di Alice? | A | B');
    await act(alice, { action: 'vote', id: mine.id, choice: 0 });
    await act(bob, { action: 'vote', id: other.id, choice: 1 });
    await act(bob, { action: 'react', id: other.id, emoji: '🎉', on: true });
    const data = (await bob.get('/api/account_data.php?action=export')).json;
    assert.ok(data.chat_polls.some((p) => p.question === 'Di Bob?'));
    assert.ok(data.chat_poll_votes.some((v) => v.message_id === other.id && v.choice === 'B'));
    assert.ok(data.chat_reactions.some((r) => r.message_id === other.id && r.emoji === '🎉'));
    const id = site.db("SELECT id FROM accounts WHERE username = 'bob'")[0].id;
    assert.equal((await bob.post('/api/account_data.php', { action: 'delete', password: 'password123' })).json.success, true);
    assert.equal(site.db('SELECT (SELECT COUNT(*) FROM chat_poll_votes WHERE user_id = :i OR message_id = :m) + (SELECT COUNT(*) FROM chat_reactions WHERE user_id = :i) + (SELECT COUNT(*) FROM chat_polls WHERE message_id = :m) AS n', { ':i': id, ':m': mine.id })[0].n, 0);
    assert.deepEqual((await last(alice)).poll.votes, [0, 0]);
});
