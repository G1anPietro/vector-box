// tests/dungeon-sfida.test.js — the Dungeon's Daily challenge: the moves played again give the same run, the server believes only that, one attempt a day,
// replays only after your own attempt; export, erasure, retention and achievements; the music as notes.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client } = require('./helpers');
const dir = path.join(__dirname, '..', 'public', 'js', 'rogue');
const load = (f) => require(path.join(dir, f + '.js'));
const G = load('game'), MAP = load('map'), RP = load('replay'), WATCH = load('watch'), MUSIC = load('music'), BOT = load('bot').create(G, MAP);

/** A run of the bot on the dungeon of a seed: the state, the moves, and what the page would send. `max` = give up after that many actions; `each(s)` may replace the state. */
const played = new Map();
function botRun(seed, o = {}) {
    const key = JSON.stringify([seed, o.max || 0, o.style]);
    if (o.each) return play(seed, o);
    if (!played.has(key)) played.set(key, play(seed, o));
    return played.get(key);
}
function play(seed, { max = Infinity, style = 'normal', each } = {}) {
    let s = RP.start(G, seed), moves = '', n = 0;
    const memo = { style };
    while (s.status === 'play' && n++ < max) {
        const a = BOT.decide(s, memo);
        moves += RP.encode(G, a);
        G.act(s, a);
        if (each) s = each(s, n);
    }
    const quit = s.status === 'play';
    if (quit) RP.giveUp(s);
    return { s, moves, quit, result: RP.result(s) };
}
const SEED = 20261224;

test('determinism: the moves of the bot, played again, end in exactly the same state', () => {
    for (let seed = 1; seed <= 4; seed++) {
        const a = botRun(seed * 7919, { style: seed % 2 ? 'normal' : 'careful' }), r = RP.run(G, { seed: seed * 7919, moves: a.moves, quit: a.quit });
        assert.deepEqual(JSON.parse(G.save(r.s)), JSON.parse(G.save(a.s)), 'seed ' + seed);
        assert.deepEqual(RP.verify(G, { seed: seed * 7919, moves: a.moves, quit: a.quit, rules: RP.RULES }), { status: 'ok', ...a.result });
    }
});

test('determinism: a page reloaded in the middle of a run (saved as JSON) goes on as if nothing had happened', () => {
    const plain = botRun(SEED, { max: 2500 }), again = botRun(SEED, { max: 2500, each: (s, n) => {
        if (n % 37) return s;
        const text = G.save(s), back = G.load(text);
        back.sleeping = JSON.parse(text).sleeping || 0;             // what dungeon.js does for a recorded run
        return back;
    } });
    assert.equal(again.moves, plain.moves);
    assert.deepEqual(JSON.parse(G.save(again.s)), JSON.parse(G.save(plain.s)));
});

test('determinism: the rules use no clock and no Math.random, and no number depends on the last digits of Math.pow', () => {
    const files = ['rng', 'map', 'mobs', 'items', 'classes', 'meta', 'hazards', 'recipes', 'game', 'replay'].map((f) => fs.readFileSync(path.join(dir, f + '.js'), 'utf8'));
    for (const src of files) assert.doesNotMatch(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), /Math\.(random|sin|cos|tan|exp|log|atan2?|hypot|cbrt)|\bDate\b|performance|toLocale|localeCompare|Intl\./);
    // Math.pow may differ by a hair between browsers: the tables must come out the same
    const real = Math.pow, file = require.resolve(path.join(dir, 'mobs.js')), table = JSON.stringify(load('mobs').LIST), kept = require.cache[file];
    try {
        for (const k of [1 - 1e-12, 1 + 1e-12]) { Math.pow = (a, b) => real(a, b) * k; delete require.cache[file]; assert.equal(JSON.stringify(require(file).LIST), table); }
    } finally { Math.pow = real; require.cache[file] = kept; }
    // a file of the rules changed. If the same moves can now end differently, raise RULES in replay.js; then write the new number here
    assert.equal(RP.RULES + ':' + crypto.createHash('sha256').update(files.join('')).digest('hex').slice(0, 16), '1:0c6d63ed191c6c31');
});

test('moves: every action goes to text and back; anything else is not a move', () => {
    const skills = Object.keys(G.SKILL), all = [{ t: 'wait' }, { t: 'sleep' }, { t: 'search' }, { t: 'descend' }, { t: 'active' }, { t: 'leave' }, { t: 'rest' }, { t: 'use', i: 23 }, { t: 'drop', i: 0 }, { t: 'buy', i: 8 },
        { t: 'recycle', i: 11 }, { t: 'unequip', slot: 'plugin' }, { t: 'throw', i: 2, x: 39, y: 27 }, { t: 'craft', i: [0, 5] }, { t: 'craft', i: [23, 1, 1] }, { t: 'skill', id: skills[0] }, { t: 'skill', id: skills[skills.length - 1] }];
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (dx || dy) all.push({ t: 'move', dx, dy });
    assert.deepEqual(RP.decode(G, all.map((a) => RP.encode(G, a)).join('')), all);
    for (const bad of ['0', 'x', '8 8', 'u', 'uz', 'uo', 'q3', 't0', 't00s', 'k1a', 'k4aaaa', 'iDD', '8\n', '{"t":"move","dx":9}', null, 5, ['8']]) assert.equal(RP.decode(G, bad), null, JSON.stringify(bad));
    assert.equal(RP.decode(G, '5'.repeat(RP.MAX_MOVES)).length, RP.MAX_MOVES);
    assert.equal(RP.decode(G, '5'.repeat(RP.MAX_MOVES + 1)), null);
});

test('a run that stops too early, goes on after the end or has other rules is not accepted; giving up is', () => {
    const a = botRun(SEED), v = (o) => RP.verify(G, { seed: SEED, rules: RP.RULES, quit: false, moves: a.moves, ...o });
    assert.ok(!a.quit);
    assert.equal(v({}).status, 'ok');
    assert.deepEqual(v({ moves: a.moves + '5' }), { status: 'bad', why: 'after_end' });
    assert.deepEqual(v({ quit: true }), { status: 'bad', why: 'after_end' });
    assert.deepEqual(v({ moves: a.moves.slice(0, 1) }), { status: 'bad', why: 'unfinished' });
    assert.equal(v({ moves: '', quit: true }).depth, 1);
    assert.deepEqual(v({ rules: RP.RULES + 1 }), { status: 'old' });
});

test('the viewer shows the recorded run to the same end', () => {
    for (const max of [Infinity, 300]) {
        const a = botRun(SEED, { max }), w = WATCH.create(G, RP.player(G, a.moves, a.quit), { state: RP.start(G, SEED), stall: Infinity, maxActions: Infinity });
        while (w.status === 'play') w.step();
        assert.equal(w.status, a.s.status);
        assert.deepEqual(RP.result(w.s), a.result);
    }
});

test('music: the same notes every time, in the range of a phone, other notes per sector, a bass only in a fight', () => {
    const song = (sector, fight) => Array.from({ length: 32 }, (_, n) => MUSIC.phrase(sector, fight, n));
    const seen = new Set();
    for (let sector = 0; sector < MUSIC.SECTORS; sector++) for (const fight of [false, true]) {
        const a = song(sector, fight), notes = a.flat();
        assert.deepEqual(a, song(sector, fight));
        seen.add(JSON.stringify(a));
        assert.equal(notes.some((e) => e.v === 'bass'), fight);
        assert.ok(notes.some((e) => e.v === 'bell') && notes.some((e) => e.v === 'pad'));
        for (const e of notes) { assert.ok(Number.isInteger(e.m) && e.m >= 43 && e.m <= 88, 'note ' + e.m); assert.ok(e.g > 0 && e.g <= 0.2 && e.at >= 0 && e.at < 2); }
        if (!fight) assert.ok(a.filter((h) => h.length === 0).length >= 3, 'there is silence, too');
    }
    assert.equal(seen.size, MUSIC.SECTORS * 2);
    assert.equal(MUSIC.SECTORS, load('mobs').SECTORS.length);
});

// ── the server
let site, ada, bea, carl, guest, day, seed;
const API = '/api/dungeon.php';
const finish = (c, run, o = {}, opts) => c.post(API, { action: 'finish', day, seed, rules: RP.RULES, moves: run.moves, quit: run.quit, result: run.result, ...o }, opts);
const uid = (n) => site.db('SELECT id FROM accounts WHERE username = ?', [n])[0].id;
const php = (code) => execFileSync('php', ['-r', code], { cwd: site.root, encoding: 'utf8' });
/** Gives an account its attempt back (no page can do that). */
const replayable = (id) => site.db("UPDATE dungeon_runs SET status = 'playing', checked_at = 0 WHERE user_id = ?", [id]);
const romeDay = (add = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(Date.now() + add * 864e5);
before(async () => {
    site = await startSite({ NODE_BIN: process.execPath });
    [ada, bea, carl] = await Promise.all(['dg_ada', 'dg_bea', 'dg_carl'].map(async (n) => { const c = new Client(site); await c.register(n); return c; }));
    guest = await new Client(site).init();
});
after(() => site && site.stop());

test('start: login and CSRF; the seed is given only to who starts, and once until the attempt is over', async () => {
    assert.equal((await guest.post(API, { action: 'start' })).status, 401);
    assert.equal((await ada.post(API, { action: 'start' }, { csrf: false })).status, 403);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM dungeon_runs')[0].n, 0);
    const a = (await ada.post(API, { action: 'start' })).json;
    assert.deepEqual([a.success, a.ranked, a.day], [true, true, romeDay()]);
    ({ day, seed } = a);
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xFFFFFFFF);
    const second = await ada.post(API, { action: 'start' });       // another device: no practice on the dungeon of an attempt that is still open
    assert.deepEqual([second.status, second.json.code], [403, 'play_first']);
    assert.ok(!second.text.includes(String(seed)));
    assert.equal((await bea.post(API, { action: 'start' })).json.seed, seed, 'the same dungeon for everybody');
    const g = (await guest.get(API)).json;
    site.db('UPDATE dungeon_days SET seed = ?', [seed = SEED]);      // from here on always the same dungeon
    assert.deepEqual([g.logged_in, g.me, g.top], [false, null, []]);
    assert.ok(!JSON.stringify(g).includes(String(a.seed)), 'the seed is not in the public answer');
    assert.equal((await ada.get(API)).json.me.status, 'playing');
});

test('finish: refused at the door without using up the attempt', async () => {
    const run = botRun(seed, { max: 200 });
    assert.equal((await finish(guest, run)).status, 401);
    assert.equal((await finish(ada, run, {}, { csrf: false })).status, 403);
    site.db("INSERT INTO dungeon_days (day, seed) VALUES (?, ?)", [romeDay(-1), (seed + 1) % 2 ** 32]);
    const bad = [
        [{ seed: (seed + 1) % 2 ** 32 }, 409, 'other_seed'],                       // the seed of yesterday sent as today's
        [{ day: romeDay(-1), seed: (seed + 1) % 2 ** 32 }, 409, 'not_started'], [{ day: romeDay(-2) }, 409, 'other_day'], [{ day: romeDay(1) }, 409, 'other_day'], [{ day: ['x'] }, 409, 'other_day'],
        [{ seed: String(seed) }, 409, 'other_seed'],
        [{ moves: '8'.repeat(120001) }, 413, 'too_big'], [{ moves: '8'.repeat(3e6) }, 413, 'too_big'], [{ moves: ['8'] }, 413, 'too_big'],
        [{ moves: '88;process.exit()' }, 422, 'bad_run'], [{ moves: '88\n' }, 422, 'bad_run'], [{ rules: '1' }, 422, 'bad_run'], [{ quit: 1 }, 422, 'bad_run'],
        [{ result: null }, 422, 'bad_run'], [{ result: { ...run.result, depth: '50' } }, 422, 'bad_run'], [{ result: { ...run.result, depth: -1 } }, 422, 'bad_run'],
    ];
    for (const [o, status, code] of bad) { const r = await finish(ada, run, o); assert.deepEqual([r.status, r.json.code], [status, code], JSON.stringify(o).slice(0, 80)); }
    assert.equal((await ada.post(API, { action: 'nope' })).status, 400);
    assert.equal((await ada.get(API)).json.me.status, 'playing', 'the attempt is still there');
    site.db('DELETE FROM rate_limits');
});

test('a real run is played again and accepted, once; a second result is refused', async () => {
    const run = botRun(seed, { max: 1500 }), r = await finish(ada, run);
    assert.equal(r.status, 200);
    assert.deepEqual({ ...r.json.me, id: 0 }, { id: 0, status: 'ok', ...run.result, rank: 1 });
    const again = await finish(ada, botRun(seed, { max: 400 }));
    assert.deepEqual([again.status, again.json.code], [409, 'already_sent']);
    assert.deepEqual((await ada.post(API, { action: 'start' })).json, { success: true, day, seed, ranked: false }, 'after the attempt: practice');
    const d = (await guest.get(API)).json;
    assert.deepEqual(d.top, [{ id: r.json.me.id, name: 'dg_ada', ...run.result }]);
    assert.deepEqual((await carl.post(API, { action: 'finish', day, seed, rules: RP.RULES, ...run })).json.code, 'not_started', 'who has not started sends nothing');
});

test('a made-up result and impossible moves are refused by playing them again, and never enter the leaderboard', async () => {
    const run = botRun(seed, { max: 60 });
    const lies = [
        [run, { result: { ...run.result, depth: 50, won: 1 } }], [run, { result: { ...run.result, kills: run.result.kills + 1 } }],
        [run, { moves: run.moves + 'iDD' }],                           // a skill that does not exist
        [run, { moves: run.moves, quit: false }],                      // the hero is still alive
        [run, { moves: '9'.repeat(500) }],                             // walking into walls does not get there
    ];
    for (const [r, o] of lies) {
        replayable(uid('dg_bea'));
        const res = await finish(bea, r, o);
        assert.deepEqual([res.status, res.json.me.status], [200, 'bad'], JSON.stringify(o).slice(0, 60));
        assert.equal(res.json.me.rank, undefined);
    }
    assert.deepEqual((await guest.get(API)).json.top.map((x) => x.name), ['dg_ada']);
});

test('a huge list of moves is checked within the limits', async () => {
    replayable(uid('dg_bea'));
    const t = Date.now(), res = await finish(bea, { moves: '5'.repeat(120000), quit: true, result: botRun(seed, { max: 1 }).result });
    assert.equal(res.json.me.status, 'bad');
    assert.ok(Date.now() - t < 25000);
});

test('replays: only with an account and after your own attempt; other rules are said', async () => {
    const id = (await ada.get(API)).json.top[0].id, see = (c) => c.get(API + '?replay=' + id);
    assert.equal((await see(guest)).status, 401);
    assert.deepEqual([(await see(carl)).status, (await see(carl)).json.code], [403, 'play_first']);
    await carl.post(API, { action: 'start' });
    assert.equal((await see(carl)).status, 403, 'started is not finished');
    assert.equal((await see(bea)).status, 200, 'an attempt that failed is an attempt');
    const r = (await see(ada)).json;
    assert.deepEqual(RP.verify(G, r), { status: 'ok', ...RP.result(botRun(seed, { max: 1500 }).s) });
    const bad = site.db('SELECT id FROM dungeon_runs WHERE user_id = ?', [uid('dg_bea')])[0].id;
    assert.equal((await ada.get(API + '?replay=' + bad)).status, 404, 'a refused run is shown to its owner only');
    assert.equal((await bea.get(API + '?replay=' + bad)).status, 200);
    assert.equal((await ada.get(API + '?replay=999999')).status, 404);
    assert.equal((await ada.get(API + '?day=2020-01-01')).status, 400);
});

test('without Node, or with other rules, a run waits or is marked; it is checked later by itself', async () => {
    const run = botRun(seed, { max: 2500 }), id = uid('dg_carl'), env = path.join(site.root, '.env'), text = fs.readFileSync(env, 'utf8');
    const lib = path.join(site.root, 'lib', 'dungeon-verify.js'), good = fs.readFileSync(lib, 'utf8');
    fs.writeFileSync(lib, 'process.exit(3);');                     // Node cannot do its work
    let r = await finish(carl, run);
    assert.deepEqual([r.status, r.json.me.status, r.json.me.rank], [200, 'pending', undefined]);
    assert.deepEqual((await guest.get(API)).json.top.map((x) => x.name), ['dg_ada'], 'not in the leaderboard before the check');
    fs.writeFileSync(lib, good);
    site.db('UPDATE dungeon_runs SET checked_at = 0 WHERE user_id = ?', [id]);
    await guest.get(API);                                           // any visit checks what waits
    r = (await carl.get(API)).json;
    assert.equal(r.me.status, 'ok');
    assert.deepEqual(r.top.map((x) => x.name), RP.result(run.s).depth > r.top.find((x) => x.name === 'dg_ada').depth || run.result.kills > r.top.find((x) => x.name === 'dg_ada').kills ? ['dg_carl', 'dg_ada'] : ['dg_ada', 'dg_carl']);
    assert.equal(r.me.rank, r.top.findIndex((x) => x.name === 'dg_carl') + 1);
    // the rules have changed since that run
    replayable(id);
    assert.equal((await finish(carl, run, { rules: RP.RULES + 1 })).json.me.status, 'old');
    assert.equal(fs.readFileSync(env, 'utf8'), text);
});

test('an attempt that was lost can be given up: it is over for good, it is on no list, and one can practise', async () => {
    const dan = new Client(site); await dan.register('dg_dan');
    const giveUp = (c, opts) => c.post(API, { action: 'giveup' }, opts);
    assert.equal((await giveUp(guest)).status, 401);
    assert.equal((await giveUp(dan, { csrf: false })).status, 403);
    assert.deepEqual([(await giveUp(dan)).status, (await giveUp(dan)).json.code], [409, 'not_started']);
    await dan.post(API, { action: 'start' });
    const r = await giveUp(dan);
    assert.deepEqual([r.status, r.json.me.status, r.json.me.rank], [200, 'left', undefined]);
    assert.equal((await giveUp(dan)).status, 409);
    assert.equal((await dan.post(API, { action: 'start' })).json.ranked, false);
    assert.equal((await finish(dan, botRun(seed, { max: 60 }))).json.code, 'already_sent', 'the lost run turns up: too late');
    assert.ok(!(await guest.get(API)).json.top.some((x) => x.name === 'dg_dan'));
    assert.equal((await giveUp(ada)).status, 409, 'a run that was sent stays');
    assert.equal((await ada.get(API)).json.me.status, 'ok');
});

test('two results at the same time: one is taken', async () => {
    replayable(uid('dg_carl'));
    const run = botRun(seed, { max: 100 }), codes = (await Promise.all([finish(carl, run), finish(carl, run), finish(carl, run)])).map((r) => r.status).sort();
    assert.deepEqual(codes, [200, 409, 409]);
});

test('achievements come from checked runs only; export, retention and erasure', async () => {
    const a = uid('dg_ada'), numbers = () => JSON.parse(php(`require "public/api/profilo_lib.php"; $db = getDbConnection(); echo json_encode([profileNumbers($db, ${a}), achievementsCheck($db, ${a})]);`));
    for (let i = 1; i <= 7; i++) site.db("INSERT INTO dungeon_runs (user_id, day, status, started_at, sent_at, rules, moves, depth) VALUES (?, ?, ?, 1, 1, 1, '5', 12)", [a, romeDay(-i - 1), i === 7 ? 'bad' : 'pending']);
    site.db('UPDATE dungeon_runs SET depth = 3 WHERE user_id = ? AND day = ?', [a, day]);
    let [n, got] = numbers();
    assert.ok(n.dungeon_floor === 3 && n.dungeon_days === 0);
    assert.ok(!got.some((x) => x.startsWith('dungeon')));
    site.db("UPDATE dungeon_runs SET status = 'ok' WHERE user_id = ? AND depth = 12", [a]);
    [n, got] = numbers();
    assert.equal(n.dungeon_floor, 12);
    assert.equal(n.dungeon_days, 7);
    assert.deepEqual(got.filter((x) => x.startsWith('dungeon')), ['dungeon_10', 'dungeon_7']);

    const mine = JSON.parse(php(`require "public/api/account_data_lib.php"; echo json_encode(accountExport(getDbConnection(), ${a}));`)).dungeon_daily;
    assert.equal(mine.length, 8);
    assert.ok(mine.some((r) => r.day === day && r.moves.length > 1000));

    site.db("INSERT INTO dungeon_runs (user_id, day, status, started_at, rules, moves, depth) VALUES (?, '2026-01-01', 'playing', 1, 1, '5', 1), (?, '2026-01-02', 'ok', 1, 1, '5', 3)", [a, a]);
    php('require "public/api/retention.php"; require_once "public/api/database.php"; runRetention(getDbConnection());');
    assert.deepEqual(site.db("SELECT day, moves FROM dungeon_runs WHERE user_id = ? AND day < '2026-02-01'", [a]), [{ day: '2026-01-02', moves: null }], 'the result stays, the moves go');
    assert.ok(site.db('SELECT moves FROM dungeon_runs WHERE user_id = ? AND day = ?', [a, day])[0].moves);

    php(`require "public/api/account_data_lib.php"; accountErase(getDbConnection(), ${a}, true);`);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM dungeon_runs WHERE user_id = ?', [a])[0].n, 0);
});

test('the page: the attempt survives a reload, is sent and checked, can be watched; the music is off until asked and stops when hidden (needs Playwright)', async () => {
    const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
    if (!chromium) return;
    const c = new Client(site), b = await chromium.launch(), errors = [];
    await c.register('dg_page');
    try {
        const ctx = await b.newContext({ viewport: { width: 360, height: 740 } });
        await ctx.addCookies([...c.cookies].map(([name, value]) => ({ name, value, url: site.base })));
        const p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        // an ordinary run saved by the game as it was before the challenge still opens
        const old = G.newGame(5, 'studente', G.newMeta(), { daily: '2026-12-01' });
        await p.goto(site.base + '/pages/dungeon.html?lang=en');
        await p.evaluate((t) => localStorage.setItem('vb_dg_run', t), G.save(old));
        await p.reload();
        assert.deepEqual(await p.evaluate(() => [window.RogueUI.state().seed, !!window.RogueUI.state().rec]), [5, false]);
        await p.evaluate(() => localStorage.removeItem('vb_dg_run'));
        await p.reload();
        const play = (n) => p.evaluate((max) => { const memo = { style: 'normal' }, s = window.RogueUI.state(); for (let i = 0; i < max && s.status === 'play'; i++) window.RogueUI.act(window.Rogue.bot.decide(s, memo)); }, n);
        await p.click('#dg-daily');
        await p.click('#dg-mbody .dg-big');
        await p.waitForFunction(() => window.RogueUI.state());
        await play(150);
        await p.reload();
        await play(150);
        const moves = await p.evaluate(() => { document.getElementById('dg-modal').hidden = true; return window.RogueUI.state().rec.moves; });
        assert.equal(RP.decode(G, moves).length, 300);

        const music = () => p.evaluate(() => window.RogueUI.music());
        assert.equal((await music()).audio, 'none', 'no sound before the player asks');
        await p.click('#dg-menu');
        await p.locator('#dg-mbody button', { hasText: 'Music' }).click();
        assert.equal((await music()).playing, true);
        assert.equal(await p.locator('#dg-mbody input[type=range]').isVisible(), true);
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
        assert.equal((await music()).playing, false, 'silent when the page is hidden');
        await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
        assert.equal((await music()).playing, true);
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('vb_dg_opt')).music), true, 'remembered');

        // the network fails at the end: the run is kept and sent by the next visit
        await p.route('**/api/dungeon.php', (r) => r.abort());
        p.on('dialog', (d) => d.accept());
        await p.locator('#dg-mbody button', { hasText: 'Quit' }).click();
        await p.locator('#dg-mbody [role=status]', { hasText: 'could not be sent' }).waitFor();
        await p.unroute('**/api/dungeon.php');
        await p.reload();
        await p.click('#dg-daily');
        await p.locator('#dg-mbody [role=status]', { hasText: 'on the leaderboard' }).waitFor();
        assert.equal(await p.evaluate(() => localStorage.getItem('vb_dg_send')), null);
        assert.equal(site.db('SELECT status FROM dungeon_runs WHERE user_id = ?', [uid('dg_page')])[0].status, 'ok');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.dg-sheet').scrollWidth <= document.querySelector('.dg-sheet').clientWidth), 'nothing wider than the phone');

        await p.locator('#dg-mbody button', { hasText: 'Watch my run' }).click();
        await p.click('#dg-spec-pause');
        const at = await p.evaluate(() => window.RogueUI.watch().count);
        await p.click('#dg-spec-step');
        assert.equal(await p.evaluate(() => window.RogueUI.watch().count), at + 1);
        await p.click('[data-speed=max]');
        await p.click('#dg-spec-pause');
        await p.locator('#dg-mtitle', { hasText: 'End of the replay' }).waitFor();
        assert.equal(await p.evaluate(() => localStorage.getItem('vb_rogue_watch')), null, 'a replay is not saved as a run of the bot');

        // the attempt was started on a device that lost it: no practice before it is given up
        const e = new Client(site); await e.register('dg_lost'); await e.post(API, { action: 'start' });
        const ctx2 = await b.newContext({ viewport: { width: 360, height: 740 } });
        await ctx2.addCookies([...e.cookies].map(([name, value]) => ({ name, value, url: site.base })));
        const q = await ctx2.newPage();
        q.on('pageerror', (x) => errors.push(x.message)); q.on('dialog', (d) => d.accept());
        await q.goto(site.base + '/pages/dungeon.html?lang=en');
        await q.click('#dg-daily');
        const button = (text) => q.locator('#dg-mbody button', { hasText: text });
        await button('Give up').waitFor();
        assert.equal(await button('Practise').count(), 0);
        await button('Give up').click();
        await q.locator('#dg-mbody [role=status]', { hasText: 'gave up' }).waitFor();
        assert.equal(await button('Watch my run').count(), 0);
        await button('Practise').click();
        await q.waitForFunction(() => window.RogueUI.state());
        assert.equal(await q.evaluate(() => window.RogueUI.state().rec.ranked), false);
        assert.deepEqual(errors, []);
    } finally { await b.close(); }
});
