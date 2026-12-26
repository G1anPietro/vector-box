// tests/onda.test.js — "Same wavelength" rooms: the bank of scales, the target that only the phone of the player in turn receives, the clue, the one needle
// (light requests, no new state for the room), the points by distance, the two teams with left or right, who arrives and who leaves, one phone, the end, LIVE, texts
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client, makeAdmin } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'onda-q.json'), 'utf8'));

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h() });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async get(q) { return await this.c.get('/api/spia.php?action=' + q, { headers: this.h() }); }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

/** n players, one per phone; the first phone is the host's. */
async function room(n = 4, settings = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'onda', players: ['P1'], settings })).json.code;
    const phones = [a], ids = [(await a.state()).players[0].id];
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const r = {
        a, phones, ids, code, start: () => a.post({ action: 'start' }), view: async (p = a) => (await p.state()).onda, of: (id) => phones[ids.indexOf(id)],
        game: () => JSON.parse(site.db(`SELECT state FROM onda_games WHERE ${where}`, [code])[0].state),
        set: (patch) => site.db(`UPDATE onda_games SET state = ? WHERE ${where}`, [JSON.stringify({ ...r.game(), ...patch }), code]),
        version: () => site.db('SELECT version FROM spia_rooms WHERE code = ?', [code])[0].version,
        join: async (name) => { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name }); phones.push(p); ids.push((await a.state()).players.find((x) => x.name === name).id); return p; },
        /** A whole turn: the clue, then the needle stopped at pos with this target. */
        turn: async (target, pos, side) => {
            r.set({ target });
            const g = r.game();
            assert.equal((await r.of(g.giver).post({ action: 'clue', text: '' })).status, 200);
            const mover = r.ids.find((p) => p !== g.giver && !g.gone.includes(p) && (g.team === null || g.team_of[p] === g.team));
            assert.equal((await r.of(mover).post({ action: 'lock', pos })).status, 200);
            if (side) assert.equal((await r.of(r.ids.find((p) => g.team_of[p] === 1 - g.team)).post({ action: 'side', side })).status, 200);
            return r.view();
        },
    };
    for (let i = 2; i <= n; i++) await r.join('P' + i);
    return r;
}

test('the bank: enough scales, two ends in five languages, no scale twice', () => {
    assert.ok(BANK.length >= 90);
    for (const s of BANK) { assert.equal(s.length, 2); for (const end of s) { assert.equal(end.length, 5); assert.ok(end.every((x) => typeof x === 'string' && x.length > 1 && x.length <= 40), end[1]); } for (let l = 0; l < 5; l++) assert.notEqual(s[0][l].toLowerCase(), s[1][l].toLowerCase()); }
    for (let l = 0; l < 5; l++) assert.equal(new Set(BANK.map((s) => s[0][l] + s[1][l])).size, BANK.length);
});

test('the target is only in what the phone of the player in turn receives, in every phase before the reveal', async () => {
    const r = await room(4, { mode: 'teams' });
    await r.start();
    const g = r.game(), giver = r.of(g.giver);
    /** Everything the others receive, asked twice with two targets: it must be the same. */
    const sees = async () => { const out = []; for (const p of r.phones) if (p !== giver) { const s = await p.state(); assert.deepEqual([s.onda.target, s.onda.secret], [null, null]); out.push(JSON.stringify({ ...s, now: 0 }, (k, v) => (k === 'last_seen' ? 0 : v)), (await p.get('dial')).text); } return out; };
    const same = async (phase) => {
        assert.equal(r.game().phase, phase);
        r.set({ target: 20 }); const one = await sees(); assert.equal((await r.view(giver)).secret, 20);
        r.set({ target: 81 }); assert.deepEqual(await sees(), one, phase); assert.equal((await r.view(giver)).secret, 81); assert.equal((await r.view(giver)).target, null);
    };
    await same('clue');
    await giver.post({ action: 'clue', text: '  the  sea ' });
    assert.equal((await r.view()).clue, 'the sea');
    await same('guess');
    const mate = r.of(g.order.find((p) => p !== g.giver && g.team_of[p] === g.team));
    await mate.post({ action: 'lock', pos: 40 });
    await same('side');
    await r.of(g.order.find((p) => g.team_of[p] !== g.team)).post({ action: 'side', side: 'r' });
    for (const p of r.phones) { const v = await r.view(p); assert.deepEqual([v.phase, v.target, v.secret], ['reveal', 81, null]); }
});

test('the needle: only who may move it, in the scale, without a new state for the room; the others read it with a light request', async () => {
    const r = await room(3);
    await r.start();
    const g = r.game(), giver = r.of(g.giver), [m1, m2] = g.order.filter((p) => p !== g.giver).map((p) => r.of(p));
    assert.equal((await m1.post({ action: 'dial', pos: 10 })).status, 409, 'not before the clue');
    assert.equal((await m1.post({ action: 'clue', text: 'x' })).status, 403);
    await giver.post({ action: 'clue', text: 'x'.repeat(90) });
    assert.equal((await r.view()).clue.length, 60);
    const v = r.version();
    const moved = await m1.post({ action: 'dial', pos: 73 });
    assert.deepEqual(moved.json, { success: true });
    assert.equal(r.version(), v, 'the room has nothing new');
    const seen = (await m2.get('dial')).json;
    assert.deepEqual([seen.pos, seen.phase, seen.round, Object.keys(seen).length], [73, 'guess', 1, 4]);
    assert.equal((await m2.state()).onda.pos, 73);
    assert.equal((await giver.post({ action: 'dial', pos: 1 })).status, 403, 'who gave the clue keeps the hands off');
    for (const pos of [-1, 101, 5.5, '7', null, undefined]) assert.equal((await m1.post({ action: 'dial', pos })).json.error, 'bad_target');
    assert.equal((await m1.post({ action: 'lock', pos: 500 })).json.error, 'bad_target');
    assert.equal((await new Phone(await new Client(site).init()).get('dial')).status, 401);
    await m2.post({ action: 'lock' });
    assert.deepEqual([(await r.view()).phase, r.game().pos], ['reveal', 73], 'stopped where it was');
    let last = 0;
    for (let i = 0; i < 160 && last !== 429; i++) last = (await m1.post({ action: 'dial', pos: 5 })).status;
    assert.equal(last, 429, 'a phone cannot flood the server');
});

test('together: 4, 3, 2 or 0 points by distance, everybody gives a clue, at least six turns', async () => {
    const r = await room(3);
    await r.start();
    assert.equal((await r.view()).total, 6);
    const givers = [], scales = [];
    for (const [i, [target, pos, pts]] of [[50, 54, 4], [50, 45, 3], [50, 59, 3], [50, 35, 2], [50, 66, 0], [3, 3, 4]].entries()) {
        givers.push(r.game().giver); scales.push(r.game().scale);
        const v = await r.turn(target, pos);
        assert.deepEqual([v.phase, v.gain.pts, v.gain.side], ['reveal', pts, 0], `${target} ${pos}`);
        assert.equal(v.round, i + 1);
        await r.a.post({ action: 'next' });
    }
    assert.deepEqual([...givers].sort(), [...r.ids, ...r.ids].sort(), 'two clues each');
    assert.equal(new Set(scales).size, 6);
    const v = await r.view();
    assert.deepEqual([v.status, v.scores[0], v.result.max, v.result.reason, v.result.winners, v.result.turns.length], ['ended', 16, 24, 'done', [], 6]);
    await r.start();
    assert.ok(!scales.includes(r.game().scale), 'a new match brings new scales');
});

test('two teams: the team in turn moves, the other says left or right, 1 point unless it was a 4', async () => {
    const r = await room(4, { mode: 'teams', rounds: 6 });
    await r.start();
    let g = r.game();
    const size = (n) => Object.values(g.team_of).filter((x) => x === n).length;
    assert.deepEqual([size(0), size(1), g.team], [2, 2, 0]);
    const rival = r.of(g.order.find((p) => g.team_of[p] === 1)), mate = r.of(g.order.find((p) => p !== g.giver && g.team_of[p] === 0));
    await r.of(g.giver).post({ action: 'clue' });
    assert.equal((await rival.post({ action: 'dial', pos: 9 })).status, 403); assert.equal((await rival.post({ action: 'lock', pos: 9 })).status, 403);
    await mate.post({ action: 'lock', pos: 30 });
    assert.equal((await mate.post({ action: 'side', side: 'r' })).status, 403); assert.equal((await rival.post({ action: 'side', side: 'up' })).status, 409);
    r.set({ target: 80 });
    await rival.post({ action: 'side', side: 'r' });
    assert.deepEqual((await r.view()).scores, [0, 1]);
    await r.a.post({ action: 'next' });
    for (const [target, pos, side, score] of [[40, 50, 'r', [0, 3]], [40, 42, 'l', [4, 3]], [40, 90, 'l', [5, 3]]]) {   // team B near and A wrong; A spot on; B far and A right
        const v = await r.turn(target, pos, side);
        assert.deepEqual(v.scores, score);
        await r.a.post({ action: 'next' });
    }
    g = r.game();
    assert.equal(g.team, 0); assert.equal(new Set(g.history.map((x) => x.giver)).size, 4, 'four turns, four players');
    for (let i = 0; i < 2; i++) { await r.turn(40, 90, 'r'); await r.a.post({ action: 'next' }); }
    const v = await r.view();
    assert.deepEqual([v.status, v.result.team], ['ended', 0]);
    assert.deepEqual([...v.result.winners].sort(), Object.keys(g.team_of).filter((p) => g.team_of[p] === 0).map(Number).sort());
});

test('another scale before the clue; a late press changes nothing; the host moves on who does not answer', async () => {
    const r = await room(4, { mode: 'teams' });
    await r.start();
    const g = r.game(), giver = r.of(g.giver), plain = r.phones.find((p) => p !== giver && p !== r.a);
    assert.equal((await plain.post({ action: 'next' })).status, 403);
    await giver.post({ action: 'next', phase: 'clue' });
    assert.notEqual(r.game().scale, g.scale); assert.equal(r.game().giver, g.giver);
    await giver.post({ action: 'clue' });
    await giver.post({ action: 'next', phase: 'clue' });
    assert.equal(r.game().phase, 'guess', 'the second press came late');
    await r.a.post({ action: 'next', phase: 'guess' }); assert.equal(r.game().phase, 'side');
    await r.a.post({ action: 'next', phase: 'side' }); assert.deepEqual([r.game().phase, r.game().side, r.game().scores[1]], ['reveal', null, 0]);
    await plain.post({ action: 'next', phase: 'reveal' }); assert.equal(r.game().round, 2, 'any player opens the next turn');
});

test('who arrives plays at once, in the smaller team; who leaves with the target starts the turn again; too few players end the match', async () => {
    const r = await room(4, { mode: 'teams' });
    await r.start();
    await r.join('Late'); await r.join('Later');
    let g = r.game();
    assert.deepEqual([g.team_of[r.ids[4]], g.team_of[r.ids[5]]], [0, 1]);
    assert.equal((await r.view(r.phones[4])).me[0].active, true);
    assert.equal((await r.phones[1].post({ action: 'exclude', player_id: r.ids[4] })).status, 403);
    await r.a.post({ action: 'exclude', player_id: g.giver });
    const now = r.game();
    assert.deepEqual([now.phase, now.round, now.team], ['clue', 1, 0]); assert.notEqual(now.giver, g.giver); assert.notEqual(now.scale, g.scale);
    await r.a.post({ action: 'exclude', player_id: now.giver });
    assert.equal((await r.view()).result.reason, 'too_few', 'one player alone is not a team');
    const q = await room(2);
    await q.start();
    await q.phones[1].post({ action: 'leave' });
    assert.equal((await q.view()).result.reason, 'too_few');
});

test('one phone for everybody plays a whole turn; the settings and the start are checked; the host ends the match', async () => {
    const r = await room(1, { mode: 'x', rounds: 7 });
    assert.deepEqual((await r.a.state()).settings, { mode: 'coop', rounds: 0 });
    assert.equal((await r.start()).json.error, 'need_players_onda');
    await r.a.post({ action: 'player_add', name: 'B' });
    await r.a.post({ action: 'settings', settings: { mode: 'teams' } });
    assert.equal((await r.start()).json.error, 'need_players_teams');
    await r.a.post({ action: 'settings', settings: { mode: 'coop', rounds: 10 } });
    assert.equal((await r.start()).status, 200); assert.equal((await r.start()).status, 409);
    assert.equal((await r.view()).total, 10);
    for (const body of [{ action: 'clue' }, { action: 'dial', pos: 20 }, { action: 'lock', pos: 22 }]) assert.equal((await r.a.post(body)).status, 200, body.action);
    assert.equal((await r.view()).phase, 'reveal');
    await r.a.post({ action: 'end' });
    const v = await r.view();
    assert.deepEqual([v.result.reason, v.result.winners, v.result.turns.length], ['host_ended', [], 1]);
    assert.equal((await r.a.post({ action: 'dial', pos: 1 })).status, 409);
});

test('the admin LIVE view shows the target, a visitor cannot open it', async () => {
    const r = await room(3);
    await r.start();
    const admin = await makeAdmin(site, 'onda_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code).onda;
    assert.deepEqual([live.target, live.giver, live.scale], [r.game().target, r.game().giver, BANK[r.game().scale]]);
    assert.notEqual((await new Client(site).get('/api/spia.php?action=live')).status, 200);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /ondaCard/);
});

test('the texts: every key of the screens exists in five languages, every refusal has its words, the bands on the screen are those of the server', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} }, win = { SpiaI18n: { strings: dict } };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public/js/onda/texts.js'), 'utf8'), { window: win });
    const keys = Object.keys(dict.en), holes = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of Object.keys(dict)) for (const k of keys) { assert.ok(String(dict[l][k] || '').trim(), `${l}.${k}`); assert.equal(holes(dict[l][k]), holes(dict.en[k]), `${l}.${k} holes`); }
    const own = fs.readFileSync(path.join(ROOT, 'public/js/onda/game.js'), 'utf8');
    const js = own + fs.readFileSync(path.join(ROOT, 'public/js/tv.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'public/js/spia/app.js'), 'utf8');
    const topics = ['basics', 'clue', 'dial', 'teams', 'host', 'settings'];
    for (const [, k] of js.matchAll(/'((?:intro_)?wv_\w+)'/g)) if (!k.endsWith('_') && !topics.includes(k.slice(3))) assert.ok(keys.includes(k), k);
    for (const k of topics) assert.ok(keys.includes('help_wv_' + k) && keys.includes(`help_wv_${k}_t`), k);
    for (const k of ['team_0', 'team_1', 'got_4', 'got_3', 'got_2', 'got_0', 'rate_0', 'rate_1', 'rate_2', 'rate_3', 'reason_host_ended', 'reason_too_few', 'mode_coop', 'mode_teams', 'set_mode', 'set_mode_d', 'set_rounds', 'set_rounds_d']) assert.ok(keys.includes('wv_' + k), k);
    const lib = fs.readFileSync(path.join(ROOT, 'public/api/onda_lib.php'), 'utf8'), common = fs.readFileSync(path.join(ROOT, 'public/js/spia/i18n.js'), 'utf8');
    for (const [, e] of lib.matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + e) || common.includes(`err_${e}:`), e);
    assert.match(lib, /\[4 => 4, 9 => 3, 15 => 2\]/); assert.match(own, /\[\[2, 15\.5, 9\.5\], \[3, 9\.5, 4\.5\]\]/);
});

test('the start screen: with no room yet the needle has nothing to move, and nothing breaks', () => {
    const ctx = vm.createContext({ window: {}, document: { querySelector: () => null } });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js/onda/game.js'), 'utf8'), ctx);
    const game = ctx.window.OndaGame.init({ state: null });
    assert.equal(game.patch(), false); assert.equal(game.pollMs(), 0);
});
