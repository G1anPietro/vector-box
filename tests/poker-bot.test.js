// tests/poker-bot.test.js — poker: bots that decide, betting rounds, leaving from the last seat, sitting down mid-hand, split pot, leaderboard
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client, REPO } = require('./helpers');

let site, alice, bob, carl;
const form = (c, q, fields = {}) => fetch(`${site.base}/api/poker.php?${q}`, { method: 'POST', body: new URLSearchParams(fields),
    headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf } }).then(async (r) => ({ status: r.status, json: await r.json() }));
const state = (c, id) => c.get('/api/poker.php?action=state&table_id=' + id).then((r) => r.json);

test.before(async () => {
    site = await startSite();
    alice = new Client(site); await alice.register('pb_alice');
    bob = new Client(site); await bob.register('pb_bob');
    carl = new Client(site); await carl.register('pb_carl');
});
test.after(() => site.stop());

const seat = (table, n, user, extra = {}) => {
    const id = (site.db('SELECT id FROM accounts WHERE username = ?', [user])[0] || {}).id || null;
    const o = Object.assign({ chips: 1000, bet: 0, cards: '["AH","KD"]', folded: 0, bot: 0, acted: 0 }, extra);
    site.db('INSERT INTO poker_players (table_id, user_id, username, seat, chips, current_bet, hole_cards, is_folded, is_bot, has_acted) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [table, id, user, n, o.chips, o.bet, o.cards, o.folded, o.bot, o.acted]);
};
const mkTable = (id, stage, community, cb, pot, turn) => site.db(
    'INSERT INTO poker_tables (id, room_code, creator_username, bot_count, max_players, pot, current_bet, community_cards, game_stage, current_turn_seat) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [id, id.toUpperCase(), 'x', 0, 4, pot, cb, community, stage, turn]);

test('schema: migration V79 added has_acted', () => {
    assert.ok(site.db('PRAGMA user_version')[0].user_version >= 79);
    assert.ok(site.db('PRAGMA table_info(poker_players)').some((c) => c.name === 'has_acted'));
});

test('bots decide from their own cards only: a strong hand bets, a weak one folds to a big bet, a free check stays free', () => {
    const src = path.join(REPO, 'public/api/poker.php');
    const code = `$src = file_get_contents(${JSON.stringify(src)});
preg_match('/function scoreFive.*?(?=function advanceStage)/s', $src, $m); eval($m[0]);
$n = 60; $r = ['raise' => 0, 'fold' => 0, 'call' => 0, 'free_fold' => 0];
$board = ['2C','7D','9S','JH','3D'];
for ($i = 0; $i < $n; $i++) {
  if (botDecide(['AH','AD'], ['AC','AS','9S'], 0, 100, 500)[0] === 'raise') $r['raise']++;      // quads on a free check
  if (botDecide(['4H','5D'], $board, 400, 100, 500)[0] === 'fold') $r['fold']++;                // nothing against a big bet
  if (botDecide(['4H','5D'], $board, 0, 100, 0)[0] === 'fold') $r['free_fold']++;               // never folds when it is free
  if (botDecide(['AH','AD'], ['AC','AS','9S'], 400, 100, 500)[0] === 'fold') $r['call']++;     // never folds quads
}
echo json_encode($r);`;
    const r = JSON.parse(execFileSync('php', ['-r', code], { encoding: 'utf8' }));
    assert.ok(r.raise >= 40, 'quads bet most of the time: ' + r.raise);
    assert.ok(r.fold >= 55, 'trash folds to a big bet: ' + r.fold);
    assert.equal(r.free_fold, 0);
    assert.equal(r.call, 0);
});

test('a hand with bots runs to the showdown; bots never reach the leaderboard; chips are conserved', async () => {
    await form(alice, 'action=create_room', { room_name: 'bot-hand', bot_count: '2' });
    await form(alice, 'action=join&table_id=bot-hand');
    assert.equal((await form(alice, 'action=deal&table_id=bot-hand')).json.success, true);
    for (let i = 0; i < 40; i++) {
        const st = await state(alice, 'bot-hand');
        if (st.table.game_stage === 'SHOWDOWN') break;
        const me = st.players.find((p) => p.username === 'pb_alice');
        if (st.table.current_turn_seat === me.seat && !me.is_folded) await form(alice, 'action=play&table_id=bot-hand', { user_action: 'call' });
        else if (me.is_folded) break;
    }
    const st = await state(alice, 'bot-hand');
    assert.equal(st.table.game_stage, 'SHOWDOWN', 'the hand was finished');
    assert.equal(st.table.pot, 0);
    assert.equal(st.players.reduce((n, p) => n + p.chips, 0), 3000, 'no chip appeared or vanished');
    assert.equal(st.players.filter((p) => p.is_bot).length, 2);
    const stats = site.db('SELECT username, hands_played FROM poker_stats');
    assert.deepEqual(stats.map((s) => s.username), ['pb_alice'], 'only the account is on the leaderboard');
    assert.equal(stats[0].hands_played, 1);
    const lb = (await alice.get('/api/poker_leaderboard.php')).json;
    assert.ok(lb.top.every((r) => !r.username.startsWith('CYBER_BOT')));
});

test('a raise has to be answered: the round does not move on until the others have acted again', async () => {
    mkTable('t-raise', 'flop', '["2C","7D","9S"]', 20, 0, 1);
    seat('t-raise', 1, 'pb_alice'); seat('t-raise', 2, 'pb_bob', { cards: '["QH","QD"]' });
    await form(alice, 'action=play&table_id=t-raise', { user_action: 'raise', raise_amount: '40' });
    let t = site.db("SELECT game_stage, current_bet, current_turn_seat, pot FROM poker_tables WHERE id = 't-raise'")[0];
    assert.deepEqual([t.game_stage, t.current_bet, t.current_turn_seat, t.pot], ['flop', 60, 2, 60]);
    await form(bob, 'action=play&table_id=t-raise', { user_action: 'call' });
    t = site.db("SELECT game_stage, current_bet, current_turn_seat, pot FROM poker_tables WHERE id = 't-raise'")[0];
    assert.deepEqual([t.game_stage, t.current_bet, t.pot], ['turn', 0, 120], 'bets level and both acted: next street');
    assert.equal(t.current_turn_seat, 1, 'the new street starts from the first seat');
});

test('a player leaving from the last seat on their turn moves the hand to the next street instead of replaying the round', async () => {
    mkTable('t-last', 'flop', '["2C","7D","9S"]', 0, 40, 3);
    seat('t-last', 1, 'pb_alice', { acted: 1 }); seat('t-last', 2, 'pb_bob', { acted: 1 }); seat('t-last', 3, 'pb_carl');
    await form(carl, 'action=leave&table_id=t-last');
    const t = site.db("SELECT game_stage, current_turn_seat, current_bet FROM poker_tables WHERE id = 't-last'")[0];
    assert.equal(t.game_stage, 'turn');
    assert.equal(t.current_turn_seat, 1);
    assert.equal(site.db("SELECT COUNT(*) AS n FROM poker_players WHERE table_id = 't-last' AND has_acted = 1")[0].n, 0, 'a fresh round');
});

test('sitting down in the middle of a hand: no cards, no turn, not counted as having played it', async () => {
    mkTable('t-mid', 'river', '["2C","7D","9S","JH","3D"]', 0, 100, 1);
    seat('t-mid', 1, 'pb_alice', { cards: '["AH","AD"]' }); seat('t-mid', 2, 'pb_bob', { cards: '["4H","5D"]', acted: 1 });
    const j = await form(carl, 'action=join&table_id=t-mid');
    assert.equal(j.json.success, true);
    const row = site.db("SELECT is_folded, hole_cards FROM poker_players WHERE table_id = 't-mid' AND username = 'pb_carl'")[0];
    assert.deepEqual([row.is_folded, row.hole_cards], [1, '[]']);
    const before = site.db("SELECT hands_played FROM poker_stats WHERE username = 'pb_carl'");
    await form(alice, 'action=play&table_id=t-mid', { user_action: 'call' });   // river done: showdown
    assert.equal(site.db("SELECT game_stage FROM poker_tables WHERE id = 't-mid'")[0].game_stage, 'showdown');
    assert.equal(site.db("SELECT COUNT(*) AS n FROM poker_stats WHERE username = 'pb_carl'")[0].n, before.length, 'carl did not play that hand');
    assert.equal(site.db("SELECT hands_won FROM poker_stats WHERE username = 'pb_alice'")[0].hands_won >= 1, true);
});

test('a real split pot (both play the board) credits both winners, the bot at the table gets nothing', async () => {
    mkTable('t-split', 'river', '["AH","KH","QH","JH","10H"]', 0, 301, 1);
    seat('t-split', 1, 'pb_alice', { cards: '["2C","3D"]' }); seat('t-split', 2, 'pb_bob', { cards: '["4C","5D"]', acted: 1 });
    seat('t-split', 3, 'CYBER_BOT_9', { bot: 1, cards: '["6C","7D"]', folded: 1 });
    const a0 = site.db("SELECT hands_won, chips_won FROM poker_stats WHERE username = 'pb_alice'")[0];
    const b0 = site.db("SELECT hands_won, chips_won FROM poker_stats WHERE username = 'pb_bob'")[0] || { hands_won: 0, chips_won: 0 };
    await form(alice, 'action=play&table_id=t-split', { user_action: 'call' });
    const a1 = site.db("SELECT hands_won, chips_won FROM poker_stats WHERE username = 'pb_alice'")[0];
    const b1 = site.db("SELECT hands_won, chips_won FROM poker_stats WHERE username = 'pb_bob'")[0];
    assert.deepEqual([a1.hands_won - a0.hands_won, a1.chips_won - a0.chips_won], [1, 150]);
    assert.deepEqual([b1.hands_won - b0.hands_won, b1.chips_won - b0.chips_won], [1, 150], 'the second winner is credited too');
    assert.equal(site.db("SELECT COUNT(*) AS n FROM poker_stats WHERE username LIKE 'CYBER_BOT%'")[0].n, 0);
});

test('rooms and join by code still work: a code typed in lower case opens the private room and seats you', async () => {
    const made = (await form(alice, 'action=create_room', { room_name: 'priv-pb', bot_count: '1', private: '1' })).json;
    const j = await form(bob, 'action=join&table_id=' + made.room_code.toLowerCase());
    assert.equal(j.json.success, true);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM poker_players WHERE table_id = ? AND username = ?', [made.room_id, 'pb_bob'])[0].n, 1);
});
