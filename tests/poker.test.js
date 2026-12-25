// tests/poker.test.js — hand stats recording and the public leaderboard
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client } = require('./helpers');

let site, alice, bob;

/** Run recordHandResult() against the test DB, exactly as poker.php does. */
function recordHand(players, winnerIdx, pot) {
    const script = 'require $argv[1]; $db = new PDO("sqlite:" . $argv[2]);'
        + ' $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);'
        + ' $p = json_decode($argv[3], true); $w = (int)$argv[4];'
        + ' recordHandResult($db, $p, $w >= 0 ? $p[$w] : null, (int)$argv[5]);';
    execFileSync('php', ['-r', script,
        path.join(site.root, 'public', 'api', 'poker_stats.php'),
        path.join(site.root, 'data', 'vector_uplink.sqlite'),
        JSON.stringify(players), String(winnerIdx), String(pot)]);
}

test.before(async () => {
    site = await startSite();
    alice = new Client(site); await alice.register('pk_alice');
    bob = new Client(site); await bob.register('pk_bob');
});
test.after(() => site.stop());

test('migration V5 created poker_stats', () => {
    assert.ok(site.db('PRAGMA user_version')[0].user_version >= 5);
});

test('hands are recorded for humans only; leaderboard ranks by hands won', async () => {
    const ids = Object.fromEntries(site.db('SELECT id, username FROM accounts').map((r) => [r.username, r.id]));
    const seat = (id, user_id, username, is_bot = 0) => ({ id, user_id, username, is_bot });
    const table = [seat(1, ids.pk_alice, 'pk_alice'), seat(2, ids.pk_bob, 'pk_bob'), seat(3, null, 'CYBER_BOT_1', 1), seat(4, null, 'guest_abcd1234')];

    recordHand(table, 1, 300); // bob wins 300
    recordHand(table, 1, 120); // bob wins 120
    recordHand(table, 0, 500); // alice wins 500
    recordHand(table, 2, 80);  // bot wins: nobody human gets a win

    const stats = site.db('SELECT username, hands_played, hands_won, chips_won, biggest_pot FROM poker_stats ORDER BY username');
    assert.deepEqual(stats.map((s) => s.username), ['pk_alice', 'pk_bob'], 'bots and guests not tracked');
    const bobRow = stats.find((s) => s.username === 'pk_bob');
    assert.deepEqual([bobRow.hands_played, bobRow.hands_won, bobRow.chips_won, bobRow.biggest_pot], [4, 2, 420, 300]);

    const lb = (await alice.get('/api/poker_leaderboard.php')).json;
    assert.deepEqual(lb.top.map((r) => r.username), ['pk_bob', 'pk_alice']);
    assert.equal(lb.top[0].win_rate, 50);
    assert.equal(lb.me.username, 'pk_alice');
    assert.equal(lb.me.rank, 2);

    const anon = (await (await new Client(site).init()).get('/api/poker_leaderboard.php')).json;
    assert.equal(anon.me, null);
});

test('rooms: the code is found in any case, creation is rate limited and the names are capped', async () => {
    const form = (c, q, fields) => fetch(`${site.base}/api/poker.php?${q}`, { method: 'POST', body: new URLSearchParams(fields),
        headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf } }).then(async (r) => ({ status: r.status, json: await r.json() }));
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* none yet */ }
    const made = await form(alice, 'action=create_room', { room_name: 'x'.repeat(60), room_code: 'abc-12', bot_count: '1' });
    assert.equal(made.json.success, true, JSON.stringify(made.json));
    assert.equal(made.json.room_id.length, 24, 'the name is cut');
    assert.equal(made.json.room_code, 'ABC-12');
    const viaCode = (await alice.get('/api/poker.php?action=state&table_id=abc-12')).json;
    assert.equal(viaCode.table.id, made.json.room_id, 'joining by code, typed in lower case, finds the room');
    for (let i = 0; i < 6; i++) await form(alice, 'action=create_room', { room_name: 'room' + i, room_code: 'C' + i });
    const over = await form(alice, 'action=create_room', { room_name: 'one-too-many', room_code: 'ZZZ' });
    assert.equal(over.json.success, false, 'at most 6 rooms an hour from one address');
});

test('a hand: leaving on your turn passes it on, leaving when one player is left pays the pot, and nobody can act outside a live hand', async () => {
    const form = (c, q, fields) => fetch(`${site.base}/api/poker.php?${q}`, { method: 'POST', body: new URLSearchParams(fields),
        headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf } }).then(async (r) => ({ status: r.status, json: await r.json() }));
    const ids = Object.fromEntries(site.db('SELECT id, username FROM accounts').map((r) => [r.username, r.id]));
    const seat = (n, user, chips = 1000, folded = 0) => site.db(
        "INSERT INTO poker_players (table_id, user_id, username, seat, chips, current_bet, hole_cards, is_folded, is_bot) VALUES ('t-leave', ?, ?, ?, ?, 0, '[\"AH\",\"KD\"]', ?, 0)", [ids[user] || null, user, n, chips, folded]);
    site.db("INSERT INTO poker_tables (id, room_code, creator_username, bot_count, max_players, pot, current_bet, community_cards, game_stage, current_turn_seat) VALUES ('t-leave', 'TLEAVE', 'x', 0, 4, 100, 0, '[\"2C\",\"7D\",\"9S\"]', 'flop', 1)");
    seat(1, 'pk_alice'); seat(2, 'pk_bob'); seat(3, 'guest_zzzzzzzz');
    // alice leaves on her turn (seat 1): the turn goes to the next live seat
    await form(alice, 'action=leave&table_id=t-leave', {});
    assert.equal(site.db("SELECT current_turn_seat FROM poker_tables WHERE id = 't-leave'")[0].current_turn_seat, 2);
    // bob folds out by leaving too, with seat 3 the only one left: the hand ends and seat 3 gets the pot
    await form(bob, 'action=leave&table_id=t-leave', {});
    const t = site.db("SELECT game_stage, pot FROM poker_tables WHERE id = 't-leave'")[0];
    assert.equal(t.game_stage, 'showdown');
    assert.equal(site.db("SELECT chips FROM poker_players WHERE table_id = 't-leave' AND seat = 3")[0].chips, 1100, 'the pot went to the last player');
    // not a live hand any more: a play does nothing (no chips destroyed)
    seat(1, 'pk_alice', 1000);
    site.db("UPDATE poker_tables SET current_turn_seat = 1 WHERE id = 't-leave'");
    await form(alice, 'action=play&table_id=t-leave', { user_action: 'raise', raise_amount: '40' });
    assert.equal(site.db("SELECT chips FROM poker_players WHERE table_id = 't-leave' AND seat = 1")[0].chips, 1000, 'no chips taken after the showdown');
});

test('everyone else folds: the cards of the winner stay face down, also after somebody sits down; at a real showdown they are shown', async () => {
    site.db('DELETE FROM rate_limits');
    const carl = new Client(site); await carl.register('pk_carl');
    const seat = (table, n, user, cards, folded = 0) => site.db("INSERT INTO poker_players (table_id, user_id, username, seat, chips, current_bet, hole_cards, is_folded, is_bot, last_seen) VALUES (?, (SELECT id FROM accounts WHERE username = ?), ?, ?, 1000, 0, ?, ?, 0, strftime('%s', 'now'))", [table, user, user, n, JSON.stringify(cards), folded]);
    const table = (id, stage, board) => site.db("INSERT INTO poker_tables (id, creator_username, bot_count, max_players, pot, current_bet, community_cards, game_stage, current_turn_seat) VALUES (?, 'x', 0, 4, 100, 0, ?, ?, 0)", [id, JSON.stringify(board), stage]);
    const act = (c, q, fields = {}) => fetch(`${site.base}/api/poker.php?${q}`, { method: 'POST', body: new URLSearchParams(fields), headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf } });
    const state = async (c, id) => (await c.get('/api/poker.php?action=state&table_id=' + id)).json;
    const cards = (s, name) => s.players.find((p) => p.username === name).hole_cards;

    table('t-fold', 'flop', ['2C', '7D', '9S']); seat('t-fold', 0, 'pk_alice', ['3H', '4D']); seat('t-fold', 1, 'pk_bob', ['QH', 'KD']);
    await act(alice, 'action=play&table_id=t-fold', { user_action: 'fold' });
    const s = await state(alice, 't-fold');
    assert.equal(s.table.game_stage, 'SHOWDOWN');
    assert.match(s.table.last_winner_msg, /pk_bob won 100 CR/);
    assert.deepEqual(cards(s, 'pk_bob'), ['??', '??']);
    assert.ok(!/QH|KD/.test(JSON.stringify(s)));
    assert.deepEqual(cards(await state(bob, 't-fold'), 'pk_bob'), ['QH', 'KD'], 'the winner still sees their own');
    await act(carl, 'action=join&table_id=t-fold');
    for (const c of [alice, carl]) assert.ok(!/QH|KD/.test(JSON.stringify(await state(c, 't-fold'))), 'a new player at the table does not turn them');

    table('t-show', 'river', ['2C', '7D', '9S', 'JC', '3S']); seat('t-show', 0, 'pk_alice', ['3H', '4D']); seat('t-show', 1, 'pk_bob', ['QH', 'KD']);
    await act(alice, 'action=play&table_id=t-show', { user_action: 'call' });
    assert.deepEqual(cards(await state(alice, 't-show'), 'pk_bob'), ['??', '??'], 'not before the end');
    await act(bob, 'action=play&table_id=t-show', { user_action: 'call' });
    assert.deepEqual(cards(await state(alice, 't-show'), 'pk_bob'), ['QH', 'KD']);
});

test('the leaderboard leaves out the banned accounts, also when it counts your place', async () => {
    const places = async () => { const d = (await alice.get('/api/poker_leaderboard.php')).json; return [d.top.map((r) => r.username).filter((n) => n !== 'pk_carl'), d.me.rank]; };
    site.db("UPDATE poker_stats SET hands_won = 50 WHERE username = 'pk_bob'");
    assert.deepEqual(await places(), [['pk_bob', 'pk_alice'], 2]);
    site.db("UPDATE accounts SET is_banned = 1 WHERE username = 'pk_bob'");
    assert.deepEqual(await places(), [['pk_alice'], 1]);
});

test('somebody is all-in: nobody could bet more, so the last cards come out at once', async () => {
    site.db('DELETE FROM rate_limits');
    site.db("INSERT INTO poker_tables (id, creator_username, bot_count, max_players, pot, current_bet, community_cards, game_stage, current_turn_seat) VALUES ('t-allin', 'x', 0, 4, 600, 300, ?, 'flop', 1)", [JSON.stringify(['Kh', 'Kd', 'Ks'])]);
    const ids = Object.fromEntries(site.db('SELECT id, username FROM accounts').map((r) => [r.username, r.id]));
    const seat = (n, user, chips, bet, acted, cards) => site.db("INSERT INTO poker_players (table_id, user_id, username, seat, chips, current_bet, has_acted, hole_cards, is_folded, is_bot, last_seen) VALUES ('t-allin', ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)", [ids[user] || null, user, n, chips, bet, acted, JSON.stringify(cards), Math.floor(Date.now() / 1000)]);
    seat(0, 'pk_bob', 0, 300, 1, ['Kc', '2h']); seat(1, 'pk_alice', 700, 0, 0, ['3c', '4d']); seat(2, 'guest_yyyyyyyy', 700, 300, 1, ['3d', '4h']);
    await fetch(`${site.base}/api/poker.php?action=play&table_id=t-allin`, { method: 'POST', body: new URLSearchParams({ user_action: 'call' }), headers: { Cookie: alice.cookieHeader(), 'X-CSRF-Token': alice.csrf } });
    const t = site.db("SELECT game_stage, pot, community_cards FROM poker_tables WHERE id = 't-allin'")[0];
    assert.equal(t.game_stage, 'showdown');
    assert.equal(JSON.parse(t.community_cards).length, 5);
    assert.deepEqual(site.db("SELECT chips FROM poker_players WHERE table_id = 't-allin' ORDER BY seat").map((p) => p.chips), [900, 400, 700], 'four kings take the 900');
});

test('the page has the words for every error of the game and for every hand', () => {
    const fs = require('fs'), path = require('path'), pub = path.join(__dirname, '../public');
    const api = fs.readFileSync(path.join(pub, 'api/poker.php'), 'utf8'), page = fs.readFileSync(path.join(pub, 'pages/poker.php'), 'utf8');
    for (const [, e] of api.matchAll(/'success' => false, 'error' => '([^']+)'/g)) assert.ok(page.includes(`'${e}' => tt(`), e);
    for (const h of api.match(/\$names = \[([^\]]+)\]/)[1].match(/[A-Z][A-Za-z ]+/g)) assert.ok(page.includes(`'${h.toLowerCase()}' => tt(`), h);
});
