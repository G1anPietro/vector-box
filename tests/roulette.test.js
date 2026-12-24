// tests/roulette.test.js — the roulette: every spot and its payout, the bets refused, the chips of an account (not enough, sent twice,
// many at once), the daily refill, the leaderboard, guests, export and erasure
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client, REPO } = require('./helpers');
const R = require('../public/js/roulette.js');

let site, anna, n = 0;
const API = '/api/roulette.php';
const id = () => (++n).toString(16).padStart(32, '0');
const spin = (c, bets, playId = id(), opts) => c.post(API, { action: 'spin', play_id: playId, bets }, opts);
const php = (code, ...args) => JSON.parse(execFileSync('php', ['-r', `require '${path.join(REPO, 'public/api/roulette_lib.php')}'; ${code}`, ...args]).toString());
const uid = (name) => site.db('SELECT id FROM accounts WHERE username = ?', [name])[0].id;
const chipsOf = (name) => site.db('SELECT chips FROM roulette_accounts WHERE user_id = ?', [uid(name)])[0].chips;
const setChips = (name, chips) => site.db('UPDATE roulette_accounts SET chips = ? WHERE user_id = ?', [chips, uid(name)]);

test.before(async () => { site = await startSite(); anna = new Client(site); await anna.register('rl_anna'); });
test.after(() => site.stop());

test('spots: the page and the server have the same 157, with the classic counts', () => {
    const server = php('echo json_encode(rouletteSpots());');
    assert.deepEqual(Object.fromEntries(Object.entries(R.SPOTS).map(([k, s]) => [k, s.n])), server);
    const count = {};
    for (const s of Object.values(R.SPOTS)) count[s.kind] = (count[s.kind] || 0) + 1;
    assert.deepEqual(count, { full: 37, split: 60, street: 14, corner: 23, six: 11, col: 3, doz: 3, red: 1, black: 1, even: 1, odd: 1, low: 1, high: 1 });
    for (const [k, want] of Object.entries({ red: 18, black: 18, even: 18, odd: 18, low: 18, high: 18, col1: 12, doz3: 12 })) assert.equal(R.SPOTS[k].n.length, want, k);
    assert.equal(R.SPOTS.red.n.filter((x) => R.SPOTS.black.n.includes(x)).length, 0);
    assert.equal(new Set(R.WHEEL).size, 37);
    R.WHEEL.slice(1).forEach((x, i) => { if (i) assert.notEqual(R.color(x), R.color(R.WHEEL[i]), 'the colours alternate on the wheel'); });
    for (const k of Object.keys(R.SPOTS)) if (/^\d/.test(k)) { const p = R.place(k); assert.ok(p.l >= 0 && p.t >= 0 && p.l + p.w <= 3.001 && p.t + p.h <= 13.001, k); }
});

test('payouts: on every number, for every spot; the house keeps 1/37 on each', () => {
    const paid = php('$o = []; foreach (rouletteSpots() as $k => $s) for ($n = 0; $n <= 36; $n++) $o[$k][] = roulettePaid([$k => 10], $n); echo json_encode($o);');
    const odds = { full: 35, split: 17, street: 11, corner: 8, six: 5, col: 2, doz: 2, red: 1, black: 1, even: 1, odd: 1, low: 1, high: 1 };
    for (const [k, s] of Object.entries(R.SPOTS)) {
        assert.equal(R.odds(k), odds[s.kind], k);
        paid[k].forEach((p, num) => assert.equal(p, s.n.includes(num) ? 10 * (odds[s.kind] + 1) : 0, `${k} on ${num}`));
        assert.equal(paid[k].reduce((a, b) => a + b, 0), 360, k + ': 370 staked over the 37 numbers, 360 back');
    }
    assert.equal(php('echo json_encode(roulettePaid(["17" => 5, "17-20" => 10, "black" => 20, "red" => 50], 17));'), 5 * 36 + 10 * 18 + 20 * 2);
});

test('a spin of an account: the server draws, takes the stake and pays; the state remembers it', async () => {
    const first = await anna.get(API);
    assert.deepEqual([first.json.logged_in, first.json.chips, first.json.can_refill, first.json.last], [true, 1000, false, []]);
    let chips = 1000;
    for (let i = 0; i < 8; i++) {
        const bets = { 17: 5, '1-2': 5, red: 50, doz2: 20 };
        const r = await spin(anna, bets);
        assert.equal(r.status, 200, r.text);
        const { number, staked, paid } = r.json;
        assert.ok(Number.isInteger(number) && number >= 0 && number <= 36);
        assert.equal(staked, 80);
        assert.equal(paid, Object.entries(bets).reduce((a, [k, c]) => a + (R.SPOTS[k].n.includes(number) ? c * (R.odds(k) + 1) : 0), 0));
        chips += paid - staked;
        assert.equal(r.json.chips, chips);
        assert.equal(r.json.last[0], number);
    }
    assert.equal((await anna.get(API)).json.chips, chips);
    assert.equal(chipsOf('rl_anna'), chips);
});

test('bets refused, and no chip moves: not on the table, negative, zero, huge, not whole, empty', async () => {
    const anna = new Client(site); await anna.register('rl_bad');   // its own account: the limit is 60 spins a minute
    await spin(anna, { 0: 1 });
    const before = chipsOf('rl_bad'), spins = site.db('SELECT COUNT(*) AS n FROM roulette_spins')[0].n;
    const bad = [{ '1-5': 10 }, { '3-4': 10 }, { '36-37': 10 }, { '2-1': 10 }, { 37: 10 }, { '-1': 10 }, { '01': 10 }, { '1-2-3-4': 10 }, { '2-3-4': 10 }, { col4: 10 }, { green: 10 }, { constructor: 10 },
        { 17: -10 }, { 17: 0 }, { 17: 1.5 }, { 17: '10' }, { 17: 1e30 }, { 17: null }, { 17: [10] }, { 17: true }, { red: 10, 17: -5 }, {}, [], 'red', null, 7];
    for (const b of bad) { const r = await spin(anna, b); assert.deepEqual([r.status, r.json.code], [400, 'bad_bet'], JSON.stringify(b)); }
    for (const b of [{ 17: 501 }, { 17: 9007199254740991 }, { 1: 500, 2: 500, 3: 500, 4: 500, 5: 1 }]) { const r = await spin(anna, b); assert.deepEqual([r.status, r.json.code], [400, 'limit'], JSON.stringify(b)); }
    for (const p of ['', 'x', 'zz'.repeat(16), 5, null, ['a'], 'a'.repeat(65)]) assert.equal((await spin(anna, { 17: 1 }, p)).json.code, 'bad_play');
    assert.equal((await anna.post(API, { action: 'nope' })).status, 400);
    assert.equal((await spin(anna, { 17: 1 }, id(), { csrf: false })).status, 403);
    assert.equal(chipsOf('rl_bad'), before);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM roulette_spins')[0].n, spins);
});

test('not enough chips: refused, nothing taken; exactly the balance is fine', async () => {
    setChips('rl_anna', 30);
    const r = await spin(anna, { red: 31 });
    assert.deepEqual([r.status, r.json.code], [409, 'no_chips']);
    assert.equal(chipsOf('rl_anna'), 30);
    assert.equal((await spin(anna, { 17: 10, 18: 20 })).status, 200);
});

test('the same spin sent twice, or many times together, counts once', async () => {
    setChips('rl_anna', 1000);
    const play = id(), all = await Promise.all(Array.from({ length: 8 }, () => spin(anna, { red: 100, 5: 10 }, play)));
    for (const r of all) assert.deepEqual([r.status, r.json.number, r.json.paid], [200, all[0].json.number, all[0].json.paid]);
    const chips = 1000 - 110 + all[0].json.paid;
    assert.equal(chipsOf('rl_anna'), chips);
    const again = await spin(anna, { black: 500 }, play);   // other bets under the old id: still the old spin
    assert.deepEqual([again.json.number, again.json.staked, again.json.chips], [all[0].json.number, 110, chips]);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM roulette_spins WHERE play_id = ?', [play])[0].n, 1);
    const other = new Client(site); await other.register('rl_other');   // the id belongs to one account
    assert.equal((await spin(other, { red: 1 }, play)).json.staked, 1);
});

test('many different spins at once: never below zero, and the sums are right', async () => {
    const c = new Client(site); await c.register('rl_conc');
    await spin(c, { 0: 1 });
    setChips('rl_conc', 300);
    site.db('DELETE FROM roulette_spins WHERE user_id = ?', [uid('rl_conc')]);
    const rs = await Promise.all(Array.from({ length: 12 }, () => spin(c, { 7: 100 })));
    assert.ok(rs.every((r) => r.status === 200 || r.json.code === 'no_chips'), rs.map((r) => r.status).join());
    const [s] = site.db('SELECT COUNT(*) AS n, SUM(staked) AS staked, SUM(paid) AS paid FROM roulette_spins WHERE user_id = ?', [uid('rl_conc')]);
    assert.equal(s.n, rs.filter((r) => r.status === 200).length);
    assert.equal(chipsOf('rl_conc'), 300 - s.staked + s.paid);
    assert.ok(chipsOf('rl_conc') >= 0 && (s.paid > 0 || s.n === 3));
});

test('free chips: once a day, only below 1000, only with an account', async () => {
    const c = new Client(site); await c.register('rl_ref');
    assert.equal((await c.post(API, { action: 'refill' })).status, 409, 'nothing lost yet');
    await spin(c, { 0: 1 });
    setChips('rl_ref', 40);
    assert.equal((await c.get(API)).json.can_refill, true);
    assert.equal((await c.post(API, { action: 'refill' }, { csrf: false })).status, 403);
    const rs = await Promise.all([1, 2, 3].map(() => c.post(API, { action: 'refill' })));
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409, 409]);
    assert.equal(chipsOf('rl_ref'), 1000);
    setChips('rl_ref', 0);
    assert.equal((await c.get(API)).json.can_refill, false);
    assert.equal((await c.post(API, { action: 'refill' })).json.code, 'no_refill');
    site.db("UPDATE roulette_accounts SET refill_day = '2020-01-01' WHERE user_id = ?", [uid('rl_ref')]);
    assert.equal((await c.post(API, { action: 'refill' })).json.chips, 1000);
    assert.equal((await new Client(site).init().then((g) => g.post(API, { action: 'refill' }))).status, 401);
});

test('a guest plays the same table and nothing is kept', async () => {
    const g = await new Client(site).init(), before = site.db('SELECT COUNT(*) AS n FROM roulette_spins')[0].n;
    assert.deepEqual([(await g.get(API)).json.logged_in, (await g.get(API)).json.chips], [false, null]);
    const r = await spin(g, { red: 10, black: 10 });
    assert.equal(r.status, 200);
    assert.equal(r.json.paid, r.json.number ? 20 : 0);
    assert.equal(r.json.chips, null);
    assert.equal((await spin(g, { '1-5': 10 })).status, 400);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM roulette_spins')[0].n, before);
});

test('leaderboard: the highest balance, written only by the server; the achievement of a number hit', async () => {
    site.db('DELETE FROM rate_limits');   // a sixth account from one address in an hour
    const c = new Client(site); await c.register('rl_top');
    await spin(c, Object.fromEntries(R.WHEEL.map((x) => [x, 1])));   // a chip on every number: one always wins, and the house keeps one
    assert.equal(chipsOf('rl_top'), 999);
    assert.equal(site.db("SELECT COUNT(*) AS n FROM game_scores WHERE game = 'roulette' AND user_id = ?", [uid('rl_top')])[0].n, 0);
    setChips('rl_top', 100000);
    let r;
    do r = await spin(c, { doz1: 500, doz2: 500 }); while (r.json.paid === 0);   // 24 numbers out of 37 win
    const best = site.db("SELECT score FROM game_scores WHERE game = 'roulette' AND user_id = ?", [uid('rl_top')])[0].score;
    assert.equal(best, r.json.chips);
    const board = (await c.get('/api/game_scores.php?game=roulette&variant=')).json;
    assert.ok(board.top.some((x) => x.name === 'rl_top' && x.score === best));
    assert.equal((await c.post('/api/game_scores.php', { game: 'roulette', variant: '', score: 999999, duration_ms: 100000 })).status, 400);
    assert.ok(site.db('SELECT full_hits FROM roulette_accounts WHERE user_id = ?', [uid('rl_top')])[0].full_hits === 1);
    assert.ok((await c.post('/api/profilo.php', { action: 'check' })).json.new.some((a) => a.id === 'roulette_full' || /pieno/.test(JSON.stringify(a))));
}, { timeout: 60000 });

test('poker is not touched', () => {
    assert.equal(site.db('SELECT COUNT(*) AS n FROM poker_stats')[0].n, 0);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM poker_players WHERE is_bot = 0')[0].n, 0);
});

test('export, erasure and the 30 days of the spins', async () => {
    const data = (await anna.get('/api/account_data.php?action=export')).json;
    assert.equal(data.roulette.length, 1);
    assert.ok(data.roulette_spins.length > 5);
    site.db('UPDATE roulette_spins SET created_at = created_at - 31 * 86400 WHERE user_id = ?', [uid('rl_top')]);
    execFileSync('php', [path.join(site.root, 'public/api/retention.php')]);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM roulette_spins WHERE user_id = ?', [uid('rl_top')])[0].n, 0);
    assert.ok(chipsOf('rl_top') > 0);
    const me = uid('rl_anna');
    assert.equal((await anna.post('/api/account_data.php', { action: 'delete', password: 'password123', confirm: 'rl_anna' })).status, 200);
    for (const t of ['roulette_accounts', 'roulette_spins']) assert.equal(site.db(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`, [me])[0].n, 0, t);
});

test('the page is listed among the games and in the sitemap, and says the chips are not money', async () => {
    const c = new Client(site);
    const page = (await c.get('/pages/roulette.html')).text;
    assert.match(page, /cannot buy them/);
    assert.match(page, /2\.70%/);
    assert.match((await c.get('/pages/giochi.php?g=solo')).text, /data-id="roulette" data-kind="cards"/);
    assert.match((await c.get('/sitemap.php')).text, /pages\/roulette\.html/);
    assert.match((await c.get('/pages/classifiche.php')).text, /data-vbs="roulette"/);
});
