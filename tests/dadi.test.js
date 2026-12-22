// tests/dadi.test.js — "Liar's dice" rooms: the dice of the others never reach a phone before the reveal, the order of the bids, the jokers,
// who loses the die, going out and winning, leaving, host tools, the clock, the admin LIVE view, the five languages and the page files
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
async function room(settings = {}, n = 3) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'dadi', players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const id = Object.fromEntries((await a.state()).players.map((p) => [p.name, p.id]));
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM dadi_games WHERE ${where}`, [code])[0].state);
    const setGame = (g) => site.db(`UPDATE dadi_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]);
    return { a, phones, code, id, game, setGame };
}
const who = (r, pid) => r.phones[Number(Object.keys(r.id).find((k) => r.id[k] === pid).slice(1)) - 1];
const D = async (r) => (await r.a.state()).dadi;
/** Starts the match with known hands ({P1: [..], ...}) and P1 to speak. */
async function begin(r, hands) {
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    deal(r, hands, 'P1');
}
function deal(r, hands, first) {
    const g = r.game();
    for (const [n, hand] of Object.entries(hands)) { g.hands[r.id[n]] = hand; g.left[r.id[n]] = hand.length; }
    g.turn = r.id[first]; g.bid = null; g.bids = []; g.phase = 'bid';
    r.setGame(g);
}
const bid = (r, name, n, f) => who(r, r.id[name]).post({ action: 'bid', player_id: r.id[name], n, f });
const doubt = (r, name) => who(r, r.id[name]).post({ action: 'doubt', player_id: r.id[name] });

test('settings are cleaned; two players are needed; the match starts with the chosen dice', async () => {
    const r = await room({ dice: 9, jokers: 'x' }, 1);
    assert.deepEqual((await r.a.state()).settings, { dice: 5, jokers: true });
    const no = await r.a.post({ action: 'start' });
    assert.equal(no.status, 409); assert.equal(no.json.error, 'need_players_dadi');
    const two = await room({ dice: 3, jokers: false }, 2);
    await two.a.post({ action: 'settings', settings: { dice: 4 } });
    assert.deepEqual((await two.a.state()).settings, { dice: 4, jokers: false });
    assert.equal((await two.phones[1].post({ action: 'start' })).status, 403);
    assert.equal((await two.a.post({ action: 'start' })).status, 200);
    const g = two.game();
    for (const pid of g.order) { assert.equal(g.hands[pid].length, 4); assert.ok(g.hands[pid].every((d) => d >= 1 && d <= 6)); }
    assert.equal((await D(two)).total, 8);
    assert.equal((await two.a.post({ action: 'start' })).status, 409, 'already running');
});

test('a phone gets only its own dice until somebody doubts', async () => {
    const r = await room();
    await begin(r, { P1: [2, 2, 3, 4, 5], P2: [6, 6, 6, 6, 6], P3: [1, 1, 1, 1, 1] });
    await bid(r, 'P1', 1, 6);
    for (const [i, ph] of r.phones.entries()) {
        const d = (await ph.state()).dadi;
        assert.deepEqual(d.me.map((m) => m.player_id), [r.id['P' + (i + 1)]]);
        assert.deepEqual(d.me[0].dice, r.game().hands[r.id['P' + (i + 1)]]);
        assert.equal(d.shown, null);
        assert.ok(!('hands' in d));
        assert.equal(d.left[r.id.P2], 5, 'how many dice each one has is known');
    }
    const late = await Phone.fresh();
    await late.post({ action: 'join', code: r.code });
    await late.post({ action: 'player_add', name: 'Late' });
    assert.deepEqual((await late.state()).dadi.me, [], 'who comes late watches');
    await doubt(r, 'P2');
    assert.deepEqual((await late.state()).dadi.shown.hands[r.id.P3], [1, 1, 1, 1, 1], 'all the dice on the table');
});

test('a bid must go up: more dice, or the same number of a higher face; never more dice than on the table', async () => {
    const r = await room();
    await begin(r, { P1: [2, 2, 3, 4, 5], P2: [6, 6, 6, 6, 6], P3: [3, 3, 3, 3, 3] });
    assert.equal((await doubt(r, 'P1')).json.error, 'nothing_said');
    assert.equal((await bid(r, 'P2', 2, 3)).status, 403, 'not their turn');
    assert.equal((await r.a.post({ action: 'bid', player_id: r.id.P2, n: 2, f: 3 })).json.error, 'not_your_player');
    for (const [n, f] of [[0, 3], [16, 3], [2, 7], [2, 1], ['2', 3], [2.5, 3], [2, null]]) assert.equal((await bid(r, 'P1', n, f)).json.error, 'bad_bid', `${n} x ${f}`);
    assert.equal((await bid(r, 'P1', 3, 4)).status, 200);
    for (const [n, f] of [[3, 4], [3, 3], [2, 6]]) assert.equal((await bid(r, 'P2', n, f)).json.error, 'bad_bid', `${n} x ${f} after 3 x 4`);
    assert.equal((await bid(r, 'P2', 3, 5)).status, 200);
    assert.equal((await bid(r, 'P3', 4, 2)).status, 200);
    const d = await D(r);
    assert.equal(d.turn, r.id.P1);
    assert.deepEqual(d.bid, { p: r.id.P3, n: 4, f: 2 });
    assert.equal(d.bids.length, 3);
    assert.equal((await bid(r, 'P1', 15, 6)).status, 200);
    assert.equal((await bid(r, 'P2', 15, 6)).json.error, 'bad_bid', 'nothing above the top: only the doubt is left');
});

test('the doubt: with jokers the ones count; whoever is wrong loses a die and starts', async () => {
    const r = await room();
    const hands = { P1: [2, 2, 3, 4, 5], P2: [1, 4, 6, 6, 6], P3: [1, 3, 3, 3, 3] };
    await begin(r, hands);
    await bid(r, 'P1', 4, 2);                 // two 2s and two ones: true
    await doubt(r, 'P2');
    let d = await D(r);
    assert.equal(d.phase, 'show');
    assert.equal(d.shown.count, 4); assert.equal(d.shown.true, true); assert.equal(d.shown.loser, r.id.P2);
    assert.equal(d.left[r.id.P2], 4);
    assert.equal((await bid(r, 'P2', 1, 2)).json.error, 'not_now');
    assert.equal((await r.phones[1].post({ action: 'next' })).status, 403);
    await r.a.post({ action: 'next', phase: 'show' });
    await r.a.post({ action: 'next', phase: 'show' });   // a late second press changes nothing
    d = await D(r);
    assert.equal(d.phase, 'bid'); assert.equal(d.round, 2); assert.equal(d.turn, r.id.P2); assert.equal(d.bid, null); assert.equal(d.shown, null);
    assert.equal(r.game().hands[r.id.P2].length, 4);
    // the same number, one too many
    deal(r, hands, 'P1');
    await bid(r, 'P1', 5, 2);
    await doubt(r, 'P2');
    assert.equal((await D(r)).shown.loser, r.id.P1);
    // without jokers the ones are ones, and can be named
    const n = await room({ jokers: false });
    await begin(n, hands);
    assert.equal((await bid(n, 'P1', 2, 1)).status, 200);
    await bid(n, 'P2', 3, 2);
    await doubt(n, 'P3');
    d = await D(n);
    assert.equal(d.shown.count, 2); assert.equal(d.shown.loser, n.id.P2);
});

test('no dice left = out; the next one starts; the last with dice wins and the table is right', async () => {
    const r = await room();
    await begin(r, { P1: [2], P2: [3], P3: [4, 4] });
    await bid(r, 'P1', 4, 6);
    await doubt(r, 'P2');
    let d = await D(r);
    assert.equal(d.shown.out, true); assert.deepEqual(d.alive, [r.id.P2, r.id.P3]);
    await r.a.post({ action: 'next' });
    d = await D(r);
    assert.equal(d.turn, r.id.P2, 'the one after the player who is out');
    assert.deepEqual(d.me[0].dice, []);
    deal(r, { P2: [3], P3: [4, 4] }, 'P2');
    await bid(r, 'P2', 2, 4);
    await doubt(r, 'P3');                     // true: P3 loses one
    await r.a.post({ action: 'next' });
    deal(r, { P2: [3], P3: [4] }, 'P3');
    await bid(r, 'P3', 2, 5);
    await doubt(r, 'P2');
    d = await D(r);
    assert.equal(d.status, 'ended'); assert.equal(d.result.reason, 'last'); assert.equal(d.result.winner, r.id.P2);
    assert.deepEqual(d.result.rows.map((x) => x.p), [r.id.P2, r.id.P3, r.id.P1]);
    assert.deepEqual([d.result.rows[0].caught, d.result.rows[0].fooled], [2, 1]);
    assert.ok(d.shown.hands, 'the last dice stay on the screen');
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    assert.equal((await D(r)).match, 2);
});

test('after the reveal the game goes on by itself', async () => {
    const r = await room();
    await begin(r, { P1: [2, 2, 3, 4, 5], P2: [6, 6, 6, 6, 6], P3: [3, 3, 3, 3, 3] });
    await bid(r, 'P1', 9, 2);
    await doubt(r, 'P2');
    assert.ok((await D(r)).next_left > 5);
    const g = r.game(); g.next_at = Date.now() / 1000 - 1; r.setGame(g);
    const d = await D(r);
    assert.equal(d.phase, 'bid'); assert.equal(d.turn, r.id.P1);
});

test('leaving: everybody rolls again, the turn goes on; one left ends the match; the host can end it', async () => {
    const r = await room({}, 4);
    await begin(r, { P1: [2, 2, 3, 4, 5] });
    await bid(r, 'P1', 3, 3);
    await r.phones[1].post({ action: 'leave' });   // it was their turn
    let d = await D(r);
    assert.equal(d.turn, r.id.P3); assert.equal(d.bid, null); assert.equal(d.total, 15);
    await r.phones[3].post({ action: 'leave' });   // not their turn
    d = await D(r);
    assert.equal(d.turn, r.id.P3); assert.equal(d.status, 'play');
    await r.phones[2].post({ action: 'leave' });
    d = await D(r);
    assert.equal(d.status, 'ended'); assert.equal(d.result.reason, 'too_few'); assert.equal(d.result.winner, null);
    const e = await room({}, 2);
    await e.a.post({ action: 'start' });
    assert.equal((await e.phones[1].post({ action: 'end' })).status, 403);
    assert.equal((await e.a.post({ action: 'end' })).status, 200);
    assert.equal((await D(e)).result.reason, 'host_ended');
});

test('one shared phone: every player of that phone has their own dice and turn', async () => {
    const a = await Phone.fresh();
    await a.post({ action: 'create', game: 'dadi', players: ['X', 'Y'] });
    await a.post({ action: 'start' });
    let d = (await a.state()).dadi;
    assert.equal(d.me.length, 2); assert.ok(d.me.every((m) => m.dice.length === 5));
    const first = d.turn;
    assert.equal((await a.post({ action: 'bid', player_id: first, n: 1, f: 2 })).status, 200);
    d = (await a.state()).dadi;
    assert.notEqual(d.turn, first);
    assert.equal((await a.post({ action: 'doubt', player_id: d.turn })).status, 200);
});

test('the admin LIVE view shows every hand; a normal visitor cannot see it', async () => {
    const r = await room();
    await begin(r, { P1: [2, 2, 3, 4, 5] });
    await bid(r, 'P1', 2, 2);
    const admin = await makeAdmin(site, 'dadi_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.equal(live.game, 'dadi'); assert.deepEqual(live.dadi.hands[r.id.P1], [2, 2, 3, 4, 5]); assert.equal(live.dadi.bid.n, 2);
    assert.notEqual((await new Client(site).get('/api/spia.php?action=live')).status, 200);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /dadiCard/, 'the admin script knows the game');
});

test('translations: the five languages have the same keys and every key the game uses exists', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'dadi', 'texts.js'), 'utf8'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    const placeholders = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of ['it', 'es', 'fr', 'de']) {
        assert.deepEqual(Object.keys(dict[l]).sort(), keys.slice().sort(), l + ' has the same keys as English');
        for (const k of keys) { assert.ok(String(dict[l][k]).trim(), `${l}.${k} is empty`); assert.equal(placeholders(dict[l][k]), placeholders(dict.en[k]), `${l}.${k} placeholders`); }
    }
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'dadi', 'game.js'), 'utf8');
    for (const m of js.matchAll(/'(db_[a-z0-9_]+)'/g)) if (!m[1].endsWith('_')) assert.ok(keys.includes(m[1]), 'game.js uses an unknown key ' + m[1]);
    for (const m of fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8').matchAll(/'(db_\w+)'/g)) {
        if (!keys.includes(m[1])) assert.ok(keys.includes('help_' + m[1]) && keys.includes('help_' + m[1] + '_t'), m[1]);
    }
    for (const k of ['last', 'host_ended', 'too_few']) assert.ok(keys.includes('db_reason_' + k), k);
    const lib = fs.readFileSync(path.join(ROOT, 'public', 'api', 'dadi_lib.php'), 'utf8');
    for (const m of lib.matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + m[1]) || ['host_only', 'not_now', 'round_running', 'no_round', 'not_your_player', 'not_your_turn'].includes(m[1]), 'no text for error ' + m[1]);
});

test('the page is served with its files, texts go in with textContent, and the game is listed', async () => {
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'dadi', 'game.js'), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.onclick\s*=/.test(js));
    const html = await (await fetch(`${site.base}/pages/dadi.html`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const f of ['/js/dadi/game.js', '/js/dadi/texts.js', '/css/dadi.css', '/assets/dadi/icon.svg', '/assets/dadi/manifest.json']) assert.equal((await fetch(site.base + f)).status, 200, f);
    const games = await (await fetch(`${site.base}/pages/giochi.php`)).text();
    const map = await (await fetch(`${site.base}/sitemap.php`)).text();
    assert.ok(games.includes('dadi.html') && map.includes('pages/dadi.html'));
});
