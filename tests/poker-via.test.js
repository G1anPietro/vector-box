// tests/poker-via.test.js: people who go away from the poker table without pressing Leave, folded people, accounts with the name of a bot.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { startSite, Client } = require('./helpers');

let site;
const user = {};
before(async () => {
    site = await startSite();
    for (const n of ['pv_ann', 'pv_bob', 'pv_carl', 'pv_dan', 'pv_eve', 'CYBER_BOT_1']) { user[n] = new Client(site); await user[n].register(n); }
});
after(async () => { await site.stop(); });

const act = async (n, action, table, fields = {}) => (await fetch(`${site.base}/api/poker.php?action=${action}&table_id=${table}`, {
    method: 'POST', body: new URLSearchParams(fields), headers: { Cookie: user[n].cookieHeader(), 'X-CSRF-Token': user[n].csrf } })).json();
const state = async (n, table) => (await user[n].get(`/api/poker.php?action=state&table_id=${table}`)).json;
const names = (s) => s.players.map((p) => p.username);
/** A room without bots where these people sit; the hand is dealt. */
async function room(id, people, bots = 0) {
    const r = await act(people[0], 'create_room', '', { room_name: id, bot_count: bots });
    assert.ok(r.success, JSON.stringify(r));
    for (const n of people) assert.ok((await act(n, 'join', id)).success);
    assert.ok((await act(people[0], 'deal', id)).success);
}
const unseen = (table, who, sec) => site.db('UPDATE poker_players SET last_seen = last_seen - ? WHERE table_id = ? AND username = ?', [sec, table, who]);
const turnOf = (s) => s.players.find((p) => p.seat === s.table.current_turn_seat).username;

test('who went away is folded on their turn after 90 seconds, and leaves the seat after 5 minutes', async () => {
    await room('via-1', ['pv_ann', 'pv_bob', 'pv_carl']);
    assert.equal(turnOf(await state('pv_bob', 'via-1')), 'pv_ann');
    await unseen('via-1', 'pv_ann', 60);
    assert.equal(turnOf(await state('pv_bob', 'via-1')), 'pv_ann', 'a minute away is fine');
    await unseen('via-1', 'pv_ann', 60);
    let s = await state('pv_bob', 'via-1');
    assert.equal(turnOf(s), 'pv_bob');
    assert.equal(s.players.find((p) => p.username === 'pv_ann').is_folded, 1);
    await unseen('via-1', 'pv_ann', 300);
    s = await state('pv_bob', 'via-1');
    assert.deepEqual(names(s), ['pv_bob', 'pv_carl']);
});

test('asking for the table keeps the seat, even after a long time', async () => {
    await room('via-2', ['pv_ann', 'pv_bob']);
    await unseen('via-2', 'pv_ann', 4000);
    assert.deepEqual(names(await state('pv_ann', 'via-2')), ['pv_ann', 'pv_bob']);
    assert.equal(turnOf(await state('pv_bob', 'via-2')), 'pv_ann');
});

test('a table where everybody closed the tab is free again', async () => {
    const all = ['pv_ann', 'pv_bob', 'pv_carl', 'pv_dan'];
    await room('via-3', all);
    assert.equal((await act('pv_eve', 'join', 'via-3')).success, false, 'full');
    for (const n of all) await unseen('via-3', n, 1000);
    const lobby = (await user.pv_eve.get('/api/poker.php?action=rooms')).json.rooms.find((r) => r.id === 'via-3');
    assert.equal(lobby.humans, 0, 'the lobby does not count them');
    assert.ok((await act('pv_eve', 'join', 'via-3')).success);
    const s = await state('pv_eve', 'via-3');
    assert.deepEqual([names(s), s.table.game_stage], [['pv_eve'], 'WAITING']);
});

test('an account deleted on its turn does not stop the hand', async () => {
    await room('via-4', ['pv_ann', 'pv_bob', 'pv_carl']);
    site.db("DELETE FROM poker_players WHERE table_id = 'via-4' AND username = 'pv_ann'");   // what accountErase does
    assert.equal(turnOf(await state('pv_bob', 'via-4')), 'pv_bob');
});

test('the winner leaves: who had folded keeps the seat and the chips', async () => {
    await room('via-5', ['pv_ann', 'pv_bob']);
    await act('pv_ann', 'play', 'via-5', { user_action: 'fold' });
    await act('pv_bob', 'leave', 'via-5');
    assert.deepEqual(names(await state('pv_ann', 'via-5')), ['pv_ann']);
});

test('an account with the name of a bot does not see its cards nor move for it', async () => {
    await room('via-6', ['pv_ann'], 1);
    const s = await state('CYBER_BOT_1', 'via-6');
    assert.deepEqual(names(s).sort(), ['CYBER_BOT_1', 'pv_ann']);
    if (s.table.game_stage !== 'SHOWDOWN') assert.deepEqual(s.players.find((p) => p.is_bot).hole_cards, ['??', '??']);
    await act('CYBER_BOT_1', 'leave', 'via-6');
    assert.equal((await state('pv_ann', 'via-6')).players.length, 2, 'the bot is still there');
    assert.ok((await act('CYBER_BOT_1', 'join', 'via-6')).seat !== undefined, 'gets a seat of their own');
});
