// tests/tavolo.test.js — "Table for two" rooms (tic-tac-toe, Connect Four, Memory, draughts with a phone each): turns, legal moves, the end of
// each game, resigning, leaving, the rematch, the face-down cards that never reach a phone, the admin LIVE view, the five languages, the page files
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { startSite, Client, makeAdmin } = require('./helpers');
const Dama = require('../public/js/dama-regole.js');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body, opts = {}) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h(), ...opts });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

/** n phones with a player each (phone 0 is the host), the match started. seat[0] / seat[1] = who moves first / second: { ph, id }. */
async function room(kind, n = 2, start = true) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'tavolo', players: ['P1'], settings: { kind } })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const ids = (await a.state()).players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const r = {
        a, phones, code, ids, seat: [],
        game: () => JSON.parse(site.db(`SELECT state FROM tavolo_games WHERE ${where}`, [code])[0].state),
        setGame: (g) => site.db(`UPDATE tavolo_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]),
        view: async () => (await a.state()).tavolo,
        async start() {
            const s = await a.post({ action: 'start' });
            assert.equal(s.status, 200, s.text);
            r.seat = s.json.tavolo.seats.map((id) => ({ id, ph: phones[ids.indexOf(id)] }));
        },
        move: (s, move) => r.seat[s].ph.post({ action: 'move', player_id: r.seat[s].id, move }),
        /** The two seats in turn, every move accepted; the last answer. */
        async line(...moves) { let x; for (const [i, m] of moves.entries()) { x = await r.move(i % 2, m); assert.equal(x.status, 200, `move ${i}: ${x.text}`); } return x.json.tavolo; },
    };
    if (start) await r.start();
    return r;
}

test('the room: the setting is cleaned, only the host changes the game and starts, two players are needed, no CSRF token = refused', async () => {
    const r = await room('poker', 1, false);
    assert.deepEqual((await r.a.state()).settings, { kind: 'tris' });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'need_players_tavolo');
    assert.equal((await r.a.post({ action: 'move', player_id: r.ids[0], move: 0 })).json.error, 'not_now');
    const q = await room('dama', 2, false);
    for (const body of [{ action: 'start' }, { action: 'settings', settings: { kind: 'tris' } }]) assert.equal((await q.phones[1].post(body)).status, 403, body.action);
    assert.equal((await q.a.post({ action: 'settings', settings: { kind: 'memory' } })).json.settings.kind, 'memory');
    assert.equal((await q.a.post({ action: 'start' }, { csrf: false })).status, 403);
    await q.start();
    assert.equal((await q.a.post({ action: 'start' })).json.error, 'round_running');
    assert.equal((await q.phones[1].post({ action: 'end' })).status, 403);
    assert.equal((await q.a.post({ action: 'end' })).status, 200);
    assert.deepEqual((await q.view()).result, { reason: 'host_ended', winner: null });
    assert.equal((await q.a.post({ action: 'end' })).json.error, 'no_round');
});

test('tic-tac-toe: turns, only free squares, a line wins, a full board is a draw', async () => {
    const r = await room('tris');
    assert.equal((await r.move(1, 0)).status, 403, 'the second waits');
    assert.equal((await r.seat[1].ph.post({ action: 'move', player_id: r.seat[0].id, move: 0 })).json.error, 'not_your_player', 'nobody moves for the other phone');
    for (const m of [-1, 9, '1', 1.5, null, [1], { a: 1 }]) assert.equal((await r.move(0, m)).json.error, 'bad_move', JSON.stringify(m));
    await r.move(0, 4);
    assert.equal((await r.move(0, 5)).json.error, 'not_your_turn');
    assert.equal((await r.move(1, 4)).json.error, 'bad_move', 'taken');
    for (const [s, m] of [[1, 0], [0, 2], [1, 1]]) assert.equal((await r.move(s, m)).status, 200);
    const d = (await r.move(0, 6)).json.tavolo;
    assert.deepEqual([d.status, d.result, d.board, d.line.sort()], ['ended', { reason: 'line', winner: 0 }, '110.0.0..', [2, 4, 6]]);
    assert.equal((await r.move(1, 8)).json.error, 'not_now');
    const winners = (g) => JSON.parse(execFileSync('php', ['-r', 'require $argv[1]; echo json_encode(tavoloWinners(json_decode($argv[2], true)));', path.join(PUB, 'api', 'tavolo_lib.php'), JSON.stringify(g)]).toString());
    assert.deepEqual(winners(r.game()), [r.seat[0].id], 'for the profiles: the player, not the seat');
    assert.deepEqual(r.game().order, r.seat.map((s) => s.id));
    await r.start();
    const e = await r.line(0, 1, 2, 4, 3, 5, 7, 6, 8);
    assert.deepEqual(e.result, { reason: 'full', winner: null });
    assert.deepEqual(winners(r.game()), []);
});

test('Connect Four: the disc falls, a full column is refused, four in a row win in every direction, a full board is a draw', async () => {
    const r = await room('forza4');
    for (const m of [-1, 7, '3', null]) assert.equal((await r.move(0, m)).json.error, 'bad_move', String(m));
    const d = await r.line(0, 1, 1, 2, 3, 2, 2, 3, 3, 6, 3);
    assert.deepEqual([d.result, d.line.sort((a, b) => a - b)], [{ reason: 'line', winner: 0 }, [17, 23, 29, 35]]);
    await r.start();
    assert.deepEqual((await r.line(0, 6, 0, 6, 0, 6, 0)).line.sort((a, b) => a - b), [14, 21, 28, 35]);
    await r.start();
    const h = await r.line(5, 0, 6, 1, 5, 2, 6, 3);
    assert.deepEqual([h.result.winner, h.line.sort((a, b) => a - b)], [1, [35, 36, 37, 38]], 'the second can win too');
    await r.start();
    await r.line(3, 3, 3, 3, 3, 3);
    assert.equal((await r.move(0, 3)).json.error, 'bad_move', 'column full');
    const g = r.game();
    g.board = '.' + [...Array(41).keys()].map((i) => i + 1).map((i) => String((i % 7 + (i / 7 >> 1)) % 2)).join('');
    r.setGame(g);
    assert.deepEqual((await r.move(0, 0)).json.tavolo.result, { reason: 'full', winner: null });
});

test('Memory: a face-down card never reaches a phone; a pair plays again, a miss passes the turn and stays up until the next card; most pairs win', async () => {
    const r = await room('memory', 3);
    const g = r.game();
    assert.equal(g.cards.length, 20);
    assert.ok([...Array(10).keys()].every((k) => g.cards.filter((c) => c === k).length === 2));
    g.cards = [...Array(20).keys()].map((i) => i >> 1);   // 0-1, 2-3, ... are pairs
    r.setGame(g);
    const up = async () => {   // what every phone sees, the one that only watches too: the same, and nothing else anywhere in the answer
        const all = await Promise.all(r.phones.map(async (p) => {
            const v = await p.state(), n = v.tavolo.cards.filter(Boolean).length;
            assert.equal((JSON.stringify(v).match(/[♠♥♦♣★☀☾☂✿♪]/g) || []).length, n); assert.equal(v.tavolo.cards.length, 20);
            assert.deepEqual(Object.keys(v.tavolo).sort(), ['cards', 'kind', 'last', 'line', 'match', 'me', 'open', 'owner', 'phase', 'result', 'seats', 'status', 'turn']);
            return v.tavolo.cards;
        }));
        for (const c of all) assert.deepEqual(c, all[0]);
        return all[0].flatMap((s, i) => (s === null ? [] : [i]));
    };
    assert.deepEqual(await up(), []);
    await r.move(0, 0);
    assert.deepEqual(await up(), [0]);
    assert.equal((await r.move(0, 0)).json.error, 'bad_move', 'the same card twice');
    assert.equal((await r.move(1, 1)).status, 403);
    let d = (await r.move(0, 2)).json.tavolo;
    assert.equal(d.turn, 1);
    assert.deepEqual(await up(), [0, 2], 'both stay up for the other player');
    assert.equal((await r.move(1, 20)).json.error, 'bad_move');
    await r.move(1, 4);
    assert.deepEqual(await up(), [4]);
    d = (await r.move(1, 5)).json.tavolo;
    assert.deepEqual([d.turn, d.owner[4], d.owner[5]], [1, 1, 1]);
    assert.equal((await r.move(1, 4)).json.error, 'bad_move', 'already taken');
    assert.deepEqual(await up(), [4, 5]);
    for (const i of [0, 1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) d = (await r.move(1, i)).json.tavolo;
    assert.deepEqual(d.result, { reason: 'pairs', winner: 1 });
    await r.start();
    const e = r.game(); e.cards = g.cards; e.owner = [...Array(18).keys()].map((i) => (i < 8 ? 0 : 1)).concat(null, null); r.setGame(e);
    await r.move(0, 18);
    assert.deepEqual((await r.move(0, 19)).json.tavolo.result, { reason: 'pairs', winner: null }, 'five pairs each');
});

test('draughts: the server refuses what is not legal, a capture is compulsory and whole, a random game goes as in the rules of the browser', async () => {
    const r = await room('dama');
    for (const m of [[41, 33], [40, 33], [41], [], [41, 32, 25], '41-32', 41, null, ['41', '32'], { from: 41, to: 32 }, [16, 25], Array(500).fill(1)]) assert.equal((await r.move(0, m)).json.error, 'bad_move', JSON.stringify(m).slice(0, 40));
    assert.equal((await r.move(1, [16, 25])).status, 403);
    const g = Dama.newGame();
    let r1 = 5, d = null;
    const rnd = () => (r1 = (r1 * 16807) % 2147483647) / 2147483647;
    for (let i = 0; !g.end; i++) {
        const legal = Dama.legal(g.b, g.turn), m = legal[Math.floor(rnd() * legal.length)].path;
        if (i % 60 === 59) site.db('DELETE FROM rate_limits');
        const x = await r.move(i % 2, m);
        assert.equal(x.status, 200, x.text);
        Dama.play(g, m);
        d = x.json.tavolo;
        assert.equal(d.board, g.b);
    }
    assert.equal(d.status, 'ended');
    assert.equal(d.result.reason, g.end.why);
    assert.equal(d.result.winner, { w: 0, b: 1 }[g.end.winner] ?? null);
    await r.start();
    const s = r.game();
    s.dama.b = Array.from({ length: 64 }, (_, c) => ({ 36: 'w', 27: 'b', 29: 'b', 13: 'b', 63: 'w', 0: 'b' }[c] || '.')).join('');
    r.setGame(s);
    for (const m of [[63, 54], [36, 18], [36, 22]]) assert.equal((await r.move(0, m)).json.error, 'bad_move', 'must take two');
    d = (await r.move(0, [36, 22, 4])).json.tavolo;
    assert.deepEqual([d.board[4], d.board[29], d.board[13], d.turn, d.last], ['W', '.', '.', 1, [36, 22, 4]]);
});

test('resigning and leaving lose the game; in a rematch the other one starts; a third player only watches', async () => {
    const r = await room('tris', 3);
    const watcher = r.phones[r.ids.findIndex((id) => !r.seat.some((s) => s.id === id))], wid = r.ids[2];
    assert.ok(!r.seat.some((s) => s.id === wid), 'the first two of the room play');
    const v = (await watcher.state()).tavolo;
    assert.deepEqual(v.me, []);
    for (const action of ['move', 'resign']) assert.equal((await watcher.post({ action, player_id: wid, move: 0 })).status, 403);
    assert.equal((await r.seat[0].ph.post({ action: 'resign', player_id: r.seat[1].id })).json.error, 'not_your_player');
    const was = r.seat.map((s) => s.id);
    await r.seat[0].ph.post({ action: 'resign', player_id: r.seat[0].id });
    assert.deepEqual((await r.view()).result, { reason: 'resign', winner: 1 });
    for (let i = 0; i < 3; i++) {
        await r.start();
        assert.deepEqual(r.seat.map((s) => s.id), i % 2 ? was : [...was].reverse(), 'the seats are swapped');
        await watcher.post({ action: 'player_add', name: 'W' + i });
        assert.equal((await r.view()).status, 'play');
        await r.a.post({ action: 'end' });
    }
    await r.start();
    const guest = r.seat.findIndex((s) => s.ph !== r.a);
    await r.seat[guest].ph.post({ action: 'leave' });
    assert.deepEqual((await r.view()).result, { reason: 'left', winner: 1 - guest });
    await r.start();
    assert.ok(r.seat.some((s) => s.id === wid), 'the next one of the room sits down');
});

test('one phone for both players: it moves for whoever is on turn; the same phone finds the game again', async () => {
    const r = await room('tris', 1, false);
    await r.a.post({ action: 'player_add', name: 'P2' });
    const d = (await r.a.post({ action: 'start' })).json.tavolo;
    assert.deepEqual(d.me, [0, 1]);
    for (const [i, m] of [0, 3, 1, 4, 2].entries()) assert.equal((await r.a.post({ action: 'move', player_id: d.seats[i % 2], move: m })).status, 200);
    assert.equal((await r.view()).result.winner, 0);
});

test('the admin LIVE view knows the game and does not carry the cards', async () => {
    const r = await room('memory');
    const admin = await makeAdmin(site, 'tavolo_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.equal(live.tavolo.kind, 'memory');
    assert.ok(!('cards' in live.tavolo));
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /tavoloCard/);
});

test('translations: the five languages have the same keys and every key the game uses exists', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(read('js/tavolo/texts.js'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    const placeholders = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of ['it', 'es', 'fr', 'de']) {
        assert.deepEqual(Object.keys(dict[l]).sort(), keys.slice().sort(), l + ' has the same keys as English');
        for (const k of keys) { assert.ok(String(dict[l][k]).trim(), `${l}.${k} is empty`); assert.equal(placeholders(dict[l][k]), placeholders(dict.en[k]), `${l}.${k} placeholders`); }
    }
    for (const m of read('js/tavolo/game.js').matchAll(/'(tv_[a-z0-9_]+)'/g)) assert.ok(m[1].endsWith('_') || keys.includes(m[1]), 'game.js uses an unknown key ' + m[1]);
    for (const m of read('js/spia/app.js').matchAll(/'(tv_\w+)'/g)) assert.ok(keys.includes(m[1]) || (keys.includes('help_' + m[1]) && keys.includes('help_' + m[1] + '_t')), m[1]);
    for (const k of ['line', 'full', 'pairs', 'pieces', 'blocked', 'repeat', 'quiet', 'resign', 'left', 'host_ended']) assert.ok(keys.includes('tv_reason_' + k), k);
    for (const k of ['stuck', 'must', 'most', 'king', 'kings', 'first']) assert.ok(keys.includes('tv_w_' + k), k);
    for (const k of ['tris', 'forza4', 'memory', 'dama']) assert.ok(keys.includes('tv_k_' + k), k);
    for (const m of read('api/tavolo_lib.php').matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + m[1]) || ['host_only', 'not_now', 'round_running', 'no_round', 'not_your_player', 'not_your_turn'].includes(m[1]), 'no text for error ' + m[1]);
});

test('the pages are served with their files, no inline scripts, texts go in with textContent, listed, and linked from the games played alone', async () => {
    for (const f of ['js/tavolo/game.js', 'js/dama-campo.js', 'js/dama.js']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.onclick\s*=/.test(read(f)), f);
    const get = async (u) => { const r = await fetch(site.base + u); return { status: r.status, text: await r.text() }; };
    const games = (await get('/pages/giochi.php')).text, map = (await get('/sitemap.php')).text;
    for (const p of ['tavolo', 'dama']) {
        const html = (await get(`/pages/${p}.html`)).text;
        assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
        for (const m of html.matchAll(/(?:src|href)="(\.\.\/(?:js|css|assets)\/[^"]+)"/g)) assert.equal((await get('/pages/' + m[1])).status, 200, m[1]);
        assert.ok(games.includes(p + '.html') && map.includes(`pages/${p}.html`), p);
    }
    for (const p of ['tris', 'forza4', 'memory', 'dama']) assert.ok(read(`pages/${p}.html`).includes(`href="tavolo.html?gioco=${p}"`), p);
    assert.ok(read('pages/dama.html').includes('js/offline.js') && read('pages/dama.html').includes('assets/giochi/manifest.json'));
});

test('a match that ends before both have moved is not counted on the profile; a resignation in a real match is', async () => {
    const r = await room('tris', 1, false), c = new Client(site);
    await c.register('tv_ada');
    const ada = new Phone(c);
    await ada.post({ action: 'join', code: r.code }); await ada.post({ action: 'player_add', name: 'Ada' });
    r.phones.push(ada); r.ids.push((await r.a.state()).players[1].id);
    const count = () => site.db("SELECT played, won FROM room_months WHERE user_id = (SELECT id FROM accounts WHERE username = 'tv_ada')");
    const guestResigns = () => r.a.post({ action: 'resign', player_id: r.ids[0] });
    for (const moves of [[], [4]]) {
        await r.start(); if (moves.length) await r.line(...moves);
        assert.equal((await guestResigns()).status, 200);
        assert.equal((await r.view()).result.reason, 'resign', 'on the table it is a win as always');
        assert.deepEqual(count(), []);
    }
    for (const kind of ['tris', 'memory', 'dama']) {
        site.db('DELETE FROM room_months');
        await r.a.post({ action: 'settings', settings: { kind } });
        await r.start();
        if (kind === 'memory') { const g = r.game(), other = g.cards.findIndex((x) => x !== g.cards[0]); await r.move(0, 0); await r.move(0, other); assert.equal((await r.move(1, 0)).status, 200); }
        else if (kind === 'dama') await r.line([41, 32], [16, 25]);
        else await r.line(4, 0);
        await guestResigns();
        assert.deepEqual(count(), [{ played: 1, won: 1 }], kind);
    }
});

test('chess in a room, without an account: legal moves only, mate, the colours change in the rematch', async () => {
    const r = await room('scacchi');
    for (const m of ['e2e5', 12, null, ['e2e4']]) assert.equal((await r.move(0, m)).json.error, 'bad_move', JSON.stringify(m));
    const g = await r.line('f2f3', 'e7e5', 'g2g4', 'd8h4');
    assert.deepEqual([g.status, g.result, g.moves.length, g.board[39]], ['ended', { reason: 'mate', winner: 1 }, 4, 'q']);
    assert.deepEqual([g.clock, g.elo], [null, null]);
    const first = r.seat[0].id; await r.start(); assert.equal(r.seat[1].id, first);
});
