// tests/navale.test.js — "Battleship" rooms: the place of a ship reaches only the phones of its team, moving the ships, the order of the shots,
// hits, sinking and winning, teams, leaving, host tools, the admin LIVE view, the five languages and the page files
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

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h() });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

/** Phone A (host) has P1, B has P2, ... (n players, one per phone). */
async function room(settings = {}, n = 2) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'navale', players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const id = Object.fromEntries((await a.state()).players.map((p) => [p.name, p.id]));
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM navale_games WHERE ${where}`, [code])[0].state);
    const setGame = (g) => site.db(`UPDATE navale_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]);
    return { a, phones, code, id, game, setGame };
}
const act = (r, pid, action, more = {}) => r.phones[Object.values(r.id).indexOf(pid)].post({ action, player_id: pid, ...more });
const N = async (r) => (await r.a.state()).navale;
// a small known fleet for team 0 on the first rows, for team 1 on the last ones (8 x 8)
const FLEET0 = [[0, 1, 2, 3], [8, 9, 10], [16, 17, 18], [24, 25]], FLEET1 = [[56, 57, 58, 59], [48, 49, 50], [40, 41, 42], [32, 33]];
/** Starts, puts the known fleets, everybody ready, team 0 shoots first. */
async function battle(r) {
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    const g = r.game(); g.fleets = [FLEET0, FLEET1]; g.turn = 0; r.setGame(g);
    for (const t of [0, 1]) assert.equal((await act(r, g.teams[t][0], 'ready')).status, 200);
    return g;
}

test('settings are cleaned; two players are needed; the server places legal fleets of both sizes', async () => {
    const r = await room({ size: 9, again: 'x' }, 1);
    assert.deepEqual((await r.a.state()).settings, { size: 8, again: true });
    const no = await r.a.post({ action: 'start' });
    assert.equal(no.status, 409); assert.equal(no.json.error, 'need_players_navale');
    for (const [size, lens] of [[8, [4, 3, 3, 2]], [10, [5, 4, 3, 3, 2]]]) {
        const q = await room({ size });
        await q.a.post({ action: 'start' });
        for (let i = 0; i < 12; i++) {
            const g = q.game();
            for (const fleet of g.fleets) {
                assert.deepEqual(fleet.map((s) => s.length), lens);
                const cells = fleet.flat();
                assert.equal(new Set(cells).size, cells.length, 'no two ships on one square');
                for (const s of fleet) {
                    const d = s[1] - s[0];
                    assert.ok(d === 1 || d === size);
                    assert.ok(s.every((c, k) => c === s[0] + k * d && c < size * size));
                    if (d === 1) assert.equal(Math.floor(s[0] / size), Math.floor(s.at(-1) / size), 'does not go round the edge');
                }
            }
            for (const t of [0, 1]) await act(q, g.teams[t][0], 'shuffle');
        }
    }
});

test('placing: move and turn, never outside or on another ship; not after "ready"; the shots wait for both teams', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    let g = r.game(); g.fleets = [FLEET0, FLEET1]; r.setGame(g);
    const p = g.teams[0][0], q = g.teams[1][0];
    const put = (o) => act(r, p, 'place', o);
    for (const o of [{ ship: 3, x: 7, y: 7, down: false }, { ship: 3, x: 0, y: 0, down: true }, { ship: 9, x: 0, y: 5 }, { ship: 0, x: -1, y: 5 }, { ship: 0, x: '1', y: 5 }, { ship: 0 }]) {
        assert.equal((await put(o)).json.error, 'bad_place', JSON.stringify(o));
    }
    assert.equal((await put({ ship: 0, x: 7, y: 4, down: true })).status, 200);
    assert.deepEqual(r.game().fleets[0][0], [39, 47, 55, 63]);
    assert.equal((await put({ ship: 0, x: 7, y: 3, down: true })).status, 200, 'over its own old place');
    assert.equal((await act(r, p, 'shoot', { cell: 0 })).json.error, 'not_now');
    await act(r, p, 'ready');
    assert.equal((await put({ ship: 0, x: 0, y: 6 })).json.error, 'fleet_ready');
    assert.equal((await act(r, p, 'shuffle')).json.error, 'fleet_ready');
    assert.equal((await N(r)).phase, 'setup');
    await act(r, q, 'ready');
    assert.equal((await N(r)).phase, 'play');
    assert.equal((await act(r, q, 'place', { ship: 0, x: 0, y: 0 })).json.error, 'not_now');
});

test('the other team never gets the place of a ship before it is sunk', async () => {
    const r = await room({}, 3);
    const g = await battle(r);
    const spy = await Phone.fresh(); await spy.post({ action: 'join', code: r.code });
    for (const [i, ph] of r.phones.entries()) {
        const d = (await ph.state()).navale, team = g.teams[0].includes(r.id['P' + (i + 1)]) ? 0 : 1;
        assert.deepEqual(d.me.map((m) => m.team), [team]);
        assert.deepEqual(d.boards[team].fleet, [FLEET0, FLEET1][team]);
        assert.equal(d.boards[1 - team].fleet, null);
        assert.ok(!('fleets' in d));
    }
    assert.deepEqual((await spy.state()).navale.boards.map((b) => b.fleet), [null, null], 'who only watches sees no ship');
    await act(r, g.teams[0][0], 'shoot', { cell: 32 });
    let d = (await spy.state()).navale;
    assert.deepEqual(d.boards[1].hits, [32]); assert.deepEqual(d.boards[1].sunk, []);
    assert.equal(d.last.sunk, 0);
    const second = r.game().teams[0][r.game().shot_no[0] % r.game().teams[0].length];
    await act(r, second, 'shoot', { cell: 33 });
    d = (await spy.state()).navale;
    assert.deepEqual(d.boards[1].sunk, [[32, 33]]); assert.equal(d.last.sunk, 2);
});

test('the shots: only on your turn, one per square; a hit shoots again (when on), team mates one after the other; all sunk = won', async () => {
    const r = await room({}, 4);
    const g = await battle(r);
    const [a1, a2] = g.teams[0], [b1] = g.teams[1];
    assert.equal((await act(r, b1, 'shoot', { cell: 5 })).status, 403);
    assert.equal((await act(r, a2, 'shoot', { cell: 5 })).status, 403, 'the team mate waits');
    assert.equal((await r.phones[0].post({ action: 'shoot', player_id: Object.values(r.id)[1], cell: 1 })).json.error, 'not_your_player');
    for (const cell of [-1, 64, '5', 1.5, null]) assert.equal((await act(r, a1, 'shoot', { cell })).json.error, 'bad_cell', String(cell));
    await act(r, a1, 'shoot', { cell: 56 });
    let d = await N(r);
    assert.equal(d.turn, 0); assert.equal(d.shooter, a2);
    assert.equal((await act(r, a2, 'shoot', { cell: 56 })).json.error, 'bad_cell', 'already shot');
    await act(r, a2, 'shoot', { cell: 5 });          // water
    d = await N(r);
    assert.equal(d.turn, 1); assert.equal(d.shooter, b1);
    await act(r, b1, 'shoot', { cell: 63 });
    const rest = FLEET1.flat().filter((c) => c !== 56);
    for (const [i, c] of rest.entries()) assert.equal((await act(r, i % 2 ? a2 : a1, 'shoot', { cell: c })).status, 200, 'shot ' + i);
    d = await N(r);
    assert.equal(d.status, 'ended'); assert.equal(d.result.winner, 0); assert.equal(d.result.reason, 'sunk');
    assert.deepEqual(d.result.rows[0], { team: 0, shots: 13, hits: 12, sunk: 4 });
    assert.deepEqual(d.result.rows[1], { team: 1, shots: 1, hits: 0, sunk: 0 });
    assert.ok(d.boards.every((b) => b.fleet.length === 4), 'at the end both fleets are shown');
    assert.equal((await act(r, b1, 'shoot', { cell: 1 })).json.error, 'not_now');
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    assert.equal((await N(r)).match, 2);
    const one = await room({ again: false });
    const o = await battle(one);
    await act(one, o.teams[0][0], 'shoot', { cell: 56 });
    assert.equal((await N(one)).turn, 1, 'with the option off a hit passes the turn too');
});

test('leaving: the team goes on with whoever is left; an empty team ends the match with no winner; the host can end it', async () => {
    const r = await room({}, 4);
    const g = await battle(r);
    const phoneOf = (pid) => r.phones[Object.values(r.id).indexOf(pid)];
    const guests = (t) => g.teams[t].filter((p) => p !== r.id.P1);
    const t = g.teams[0].includes(r.id.P1) ? 1 : 0;     // the team without the host
    await phoneOf(guests(t)[0]).post({ action: 'leave' });
    let d = await N(r);
    assert.equal(d.status, 'play'); assert.equal(d.teams[t].length, 1);
    if (d.turn === t) assert.equal(d.shooter, guests(t)[1]);
    await phoneOf(guests(t)[1]).post({ action: 'leave' });
    d = await N(r);
    assert.equal(d.status, 'ended'); assert.equal(d.result.reason, 'too_few'); assert.equal(d.result.winner, null);
    const e = await room();
    await e.a.post({ action: 'start' });
    assert.equal((await e.phones[1].post({ action: 'end' })).status, 403);
    assert.equal((await e.a.post({ action: 'end' })).status, 200);
    assert.equal((await N(e)).result.reason, 'host_ended');
});

test('the admin LIVE view knows the game and does not carry the fleets', async () => {
    const r = await room();
    await battle(r);
    const admin = await makeAdmin(site, 'navale_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.deepEqual(live.navale.left, [4, 4]); assert.ok(!('fleets' in live.navale));
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /navaleCard/);
});

test('translations: the five languages have the same keys and every key the game uses exists', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'navale', 'texts.js'), 'utf8'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    const placeholders = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of ['it', 'es', 'fr', 'de']) {
        assert.deepEqual(Object.keys(dict[l]).sort(), keys.slice().sort(), l + ' has the same keys as English');
        for (const k of keys) { assert.ok(String(dict[l][k]).trim(), `${l}.${k} is empty`); assert.equal(placeholders(dict[l][k]), placeholders(dict.en[k]), `${l}.${k} placeholders`); }
    }
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'navale', 'game.js'), 'utf8');
    for (const m of js.matchAll(/t\((?:[^()']*\? )?'(bn_[a-z0-9_]+)'(?: : '(bn_[a-z0-9_]+)')?/g)) for (const k of [m[1], m[2]]) if (k && !k.endsWith('_')) assert.ok(keys.includes(k), 'game.js uses an unknown key ' + k);
    for (const m of fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8').matchAll(/'(bn_\w+)'/g)) {
        if (!keys.includes(m[1]) || /topics/.test(m[0])) assert.ok(keys.includes('help_' + m[1]) && keys.includes('help_' + m[1] + '_t'), m[1]);
    }
    for (const k of ['sunk', 'host_ended', 'too_few']) assert.ok(keys.includes('bn_reason_' + k), k);
    for (const k of ['sea', 'ship', 'miss', 'hit', 'sunk']) assert.ok(keys.includes('bn_c_' + k), k);
    const lib = fs.readFileSync(path.join(ROOT, 'public', 'api', 'navale_lib.php'), 'utf8');
    for (const m of lib.matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + m[1]) || ['host_only', 'not_now', 'round_running', 'no_round', 'not_your_player', 'not_your_turn', 'you_are_out'].includes(m[1]), 'no text for error ' + m[1]);
});

test('the page is served with its files, texts go in with textContent, and the game is listed', async () => {
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'navale', 'game.js'), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.onclick\s*=/.test(js));
    const html = await (await fetch(`${site.base}/pages/navale.html`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const f of ['/js/navale/game.js', '/js/navale/texts.js', '/css/navale.css', '/assets/navale/icon.svg', '/assets/navale/manifest.json']) assert.equal((await fetch(site.base + f)).status, 200, f);
    const games = await (await fetch(`${site.base}/pages/giochi.php`)).text();
    const map = await (await fetch(`${site.base}/sitemap.php`)).text();
    assert.ok(games.includes('navale.html') && map.includes('pages/navale.html'));
});
