// tests/tv.test.js — the television of a room (public/tv.html, api/tv_lib.php): every game is played by robots and at every step the television may
// know only what EVERY phone of the room knows; then the secrets of the match are changed in the database and the television must not notice.
'use strict';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite, Client } = require('./helpers');

let site;
before(async () => { site = await startSite(); await room('spia'); });   // the first key of a new site also makes its secret: one request alone
after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const API = path.join(ROOT, 'public', 'api');
const GAMES = [...fs.readFileSync(path.join(API, 'spia_lib.php'), 'utf8').match(/const PARTY_GAMES = \[([^\]]+)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
const SETTINGS = { tavolo: { kind: 'memory' }, nascondino: { lat: 45.5, lng: 9.2, move: true }, onda: { mode: 'teams' } };   // of the four games for two, the one with a secret; a place for the hide and seek
const PLAYERS = { lupus: 6, codenames: 4, navale: 4, proibita: 4, mimo: 4, undercover: 5, processo: 5, onda: 4 };   // the others: 3

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h() });
        (this.said ??= []).push(`${body.action}: ${r.json?.error || r.status}`);
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}
const get = (c, query, key) => c.get('/api/spia.php?action=' + query, { headers: key ? { 'X-Spia-Tv': key } : {} });

async function room(game, settings = {}, n = PLAYERS[game] || 3) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game, players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const ids = (await a.state()).players.map((p) => p.id);
    const id = site.db('SELECT id FROM spia_rooms WHERE code = ?', [code])[0].id;
    const c = await new Client(site).init();   // the television: no phone of the room
    const key = (await get(c, 'tv&code=' + code)).json.key;
    const tv = async () => (await get(c, 'tv', key)).json;
    const table = game + '_games';
    const load = () => { const r = site.db(`SELECT state FROM ${table} WHERE room_id = ?`, [id])[0]; return r ? JSON.parse(r.state) : null; };
    const save = (g) => site.db(`UPDATE ${table} SET state = ? WHERE room_id = ?`, [JSON.stringify(g), id]);
    return { a, phones, code, ids, id, c, key, tv, load, save, game };
}

// ---------- the robots: moves a phone tries, the server says which ones are good ----------
const any = (a) => a[Math.floor(Math.random() * a.length)];
const MOVES = {
    lupus: (v, id, ids) => [{ action: 'seen' }, { action: 'fish_seen' }, { action: 'turn_seen' }, { action: 'night', target: any(ids), target2: any(ids) }, { action: 'witch' }, { action: 'shoot', target: any(ids) }, { action: 'vote', target: any(ids) }],
    cucu: (v) => [{ action: 'recite', ok: true }, { action: 'confirm' }, { action: any(['keep', 'swap']), player_id: v.turn }, { action: 'deck', player_id: v.turn }],
    botola: () => [{ action: 'answer', choice: any([0, 1, 2, 3]) }],
    probabile: (v, id, ids) => [{ action: 'vote', target: any(ids) }],
    preferiresti: () => [{ action: 'vote', side: any(['a', 'b']) }],
    bomba: (v, id, ids) => [{ action: 'pass', to: any(ids) }],
    undercover: (v, id, ids) => [{ action: 'seen' }, { action: 'clue_done' }, { action: 'vote', target: any(ids) }, { action: 'guess', text: 'something' }],
    mimo: () => [{ action: 'go' }, { action: 'guess' }],
    obbligo: (v) => [{ action: 'choose', kind: any(['t', 'd']) }, { action: 'done' }, { action: 'vote', v: any(['ok', 'no']) }],
    proibita: (v) => [{ action: 'begin' }, { action: any(['right', 'skip']), n: v.card_n ?? (v.card || {}).n ?? v.n }],
    indovina: () => [{ action: 'answer', a: any(['yes', 'no']) }, { action: 'guess', text: 'something' }],
    bugiardo: (v, id, ids) => [{ action: 'answer', value: any([1, 0, 'yes', 5]) }, { action: 'answer', value: id }, { action: 'vote', target: any(ids) }, { action: 'guess', pick: any([0, 1, 2]) }],
    bandiere: () => [{ action: 'answer', choice: any([0, 1, 2, 3]) }],
    bingo: () => [{ action: 'say', phrase: any([...Array(30).keys()]) }, { action: 'mark', cell: any([...Array(16).keys()]) }, { action: 'bingo' }],
    storia: () => [{ action: 'write', text: 'and then it rained' }, { action: 'vote', line: any([0, 1, 2]) }],
    scommessa: (v, id, ids) => [{ action: 'pick', target: any(ids), stake: 1 }, { action: 'accept' }, { action: 'bet', v: any([0, 1, true, false, 'yes', 'no']) }, { action: 'done' }, { action: 'vote', v: any([0, 1, true, false, 'yes', 'no']) }],
    inventato: () => [{ action: 'answer', choice: any([0, 1]) }],
    dieci: () => [{ action: 'write', text: 'idea ' + any('abcdefghijklmnopqrstuvwxyz'.split('')) + any('abcdefghijklmnopqrstuvwxyz'.split('')) }, { action: 'vote', idx: any([0, 1, 2]), prize: any(['best', 'fun', 'laugh', 0, 1]) }],
    processo: (v) => [{ action: 'next', step: ['charge', 'speech'].includes(v.phase) ? v.step : 9 }, { action: 'vote', guilty: any([true, false]), best: any([v.lawyer, v.prosecutor, v.defendant]) }, { action: 'sentence', pick: any([0, 1, 2]) }],
    missioni: (v, id, ids) => [{ action: 'accuse', target: any(ids), text: 'make me laugh' }, { action: 'answer', id: ((v.me || {}).accused || [{}])[0]?.id, yes: false }, { action: any(['done', 'caught', 'swap']), n: (v.me || {}).n, target: 0 }, id === ids[0] && (v.me || {}).n > 30 && { action: 'end' }].filter(Boolean),
    scritto: (v, id, ids) => [{ action: 'write', text: any(['a queue', 'nothing', 'the neighbour']) + ' ' + id }, { action: 'vote', item: v.k, target: any(ids) }],
    onda: (v) => [{ action: 'clue', text: any(['a queue', '']) }, { action: 'dial', pos: any([10, 40, 80]) }, { action: 'side', side: any(['l', 'r']) }].concat(v.phase === 'guess' && Math.random() < 0.4 ? [{ action: 'lock', pos: 30 }] : []),
    vergogna: (v, id) => { const me = (v.me || []).find((m) => m.player_id === id) || { hand: [] }; return [{ action: 'play', cards: me.hand.slice(0, v.black ? v.black.pick : 1).map((x) => x.c) }, { action: 'choose', idx: 0 }]; },
    nomi: () => [{ action: 'submit', answers: ['Anna', 'Roma', 'Albero', 'Ape', 'Arancia', 'Ago', 'Avvocato', 'Austria'] }],
    quizlive: () => [{ action: 'answer', choice: any([0, 1, 2, 3]) }],
    codenames: () => [{ action: 'clue', word: any(['zebrastripe', 'moonwalker']), number: 1 }, { action: 'guess', idx: any([...Array(25).keys()]) }, { action: 'pass' }],
    catena: () => [{ action: 'move', title: 'Roma' }],
    dadi: (v) => [{ action: 'bid', n: (v.bid ? v.bid.n : 0) + 1, f: any([2, 3, 4, 5, 6]) }, { action: 'doubt' }],
    navale: () => [{ action: 'ready' }, { action: 'shoot', cell: any([...Array(64).keys()]) }],
    tavolo: () => [{ action: 'move', move: any([...Array(20).keys()]) }],
    telefono: (v) => (v.phase === 'show' ? [{ action: 'next', at: v.at }] : [{ action: 'page', step: v.step, text: 'a dog on the moon', ops: [[1, 1, 1, '_AAAA']] }]),
    disegna: () => [{ action: 'pick', choice: any([0, 1, 2]) }, { action: 'guess', text: 'something' }],
    nascondino: (v) => { const at = { lat: 45.5 + Math.random() / 1000, lng: 9.2 + Math.random() / 1000, acc: 5 }, target = (v.loose || [])[0]; return [{ action: 'pos', ...at }, { action: 'hidden', ...at }, { action: 'answer', text: 'a tree' }, { action: 'ask', target, kind: 'radar', r: any(v.radar || [0]), ...at }, { action: 'ask', target, kind: 'ask', ...at }]; },
    spia: (v, id, ids) => [{ action: 'seen' }, { action: 'vote_call' }, { action: 'vote', target: any(ids) }, { action: 'guess', location_id: 1 }],
};
const FIRST = {   // what a room needs before the start
    quizlive: (r) => r.a.post({ action: 'load_sample', lang: 'en' }),
    bingo: async (r) => { for (let i = 0; i < 30; i++) await r.a.post({ action: 'phrase_add', text: 'phrase ' + i }); },
};

/** Every clock of the match is over. */
function hurry(x) {
    for (const k of Object.keys(x)) {
        if (/(_at|_ends)$/.test(k) && typeof x[k] === 'number') x[k] = 1;
        else if (x[k] && typeof x[k] === 'object') hurry(x[k]);
    }
    return x;
}

const CLOCK = /^(now|left|next_left|read_left)$/;
/** Every value of the television is on this phone too, at the same place. */
function onPhone(tv, phone, where) {
    if (tv === null || typeof tv !== 'object') { assert.equal(phone, tv, where); return; }
    assert.ok(phone && typeof phone === 'object', where + ' is not on the phone');
    for (const k of Object.keys(tv)) if (!CLOCK.test(k)) onPhone(tv[k], phone[k], where + '.' + k);
}

async function check(r) {
    await r.a.state();   // the phones move the clocks on, the television only looks
    const tv = await r.tv();
    assert.equal(tv.success, true, r.game + ' ' + JSON.stringify(tv));
    assert.deepEqual(Object.keys(tv).sort(), ['code', 'game', 'now', 'play', 'players', 'success']);
    for (const p of r.phones) {
        const s = await p.state();
        onPhone(tv.players, s.players, r.game + '.players');
        if (tv.play) onPhone(tv.play, r.game === 'spia' ? s.round : s[r.game], r.game);
    }
    return tv;
}

/** Plays a match; look(tv, r) is called at every step. Returns the phases seen. */
async function play(r, look, steps = 10) {
    if (FIRST[r.game]) await FIRST[r.game](r);
    await check(r);
    const start = await r.a.post({ action: 'start' });
    assert.equal(start.status, 200, r.game + ' ' + start.text.slice(0, 200));
    const seen = new Set(), note = (tv) => seen.add(tv.play.status === 'ended' ? 'ended' : tv.play.phase || tv.play.status);
    for (let i = 0; i < steps; i++) {
        const tv = await check(r);
        assert.ok(tv.play, r.game + ': the television shows the match');
        note(tv);
        if (look) await look(tv, r);
        if (tv.play.status === 'ended') break;
        for (const [k, p] of r.phones.entries()) {
            const s = await p.state(), v = (r.game === 'spia' ? s.round : s[r.game]) || {};
            for (const m of (MOVES[r.game](v, r.ids[k], r.ids))) await p.post({ player_id: r.ids[k], ...m });
            note(await r.tv());   // a phase can open and close within one round of the players
            if (k === 0) { const mid = await check(r); if (look) await look(mid, r); }   // one has played, the others have not
        }
        const now = await check(r);
        note(now);
        if (look) await look(now, r);
        if (r.game === 'lupus' && i % 3 === 2) { await r.a.post({ action: 'vote_call' }); await check(r); await r.a.post({ action: 'vote_close' }); }
        if (i % 3 === 2) await r.a.post({ action: 'next' });
        else if (r.game !== 'spia') r.save(hurry(r.load()));
    }
    return seen;
}

// ---------- the secrets of each game, changed in the state of the match: true = there was something to change ----------
const spin = (o, f) => { const k = Object.keys(o || {}); for (const x of k) o[x] = f(o[x], x); return k.length > 0; };
const turn = (o, only) => {   // the values go round among the keys (roles, cards, dice...)
    const k = Object.keys(o || {}).filter((x) => !only || only(x)), v = k.map((x) => o[x]);
    k.forEach((x, i) => { o[x] = v[(i + 1) % v.length]; });
    return v.length > 1 && new Set(v.map((x) => JSON.stringify(x))).size > 1;
};
const other = (id, ids) => ids[(ids.indexOf(id) + 1) % ids.length];
const answers = (g) => spin(g.answers, (a) => ({ ...a, c: (a.c + 1) % 4 }));
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'disegna-q.json'), 'utf8')).map((w) => w[0]);
const SECRETS = {
    lupus: (g, ids) => (spin(g.vote.votes, (x) => other(x, ids)), spin(g.night, () => ({ [g.alive[0]]: g.alive[1] })), g.witch = {}, turn(g.roles, (x) => g.alive.includes(+x))),
    cucu: (g) => g.phase === 'knock' && (g.deck.reverse(), turn(g.cards)),
    botola: (g) => g.phase === 'question' && (answers(g), g.q.right = (g.q.right + 1) % 4, true),
    probabile: (g, ids) => g.phase === 'vote' && spin(g.votes, (x) => other(x, ids)),
    preferiresti: (g) => g.phase === 'vote' && spin(g.votes, (x) => (x === 'a' ? 'b' : 'a')),
    bomba: (g) => g.phase === 'armed' && (g.fuse_at += 7, true),
    undercover: (g, ids) => (spin(g.votes, (x) => other(x, ids)), g.pair.swap = !g.pair.swap, g.pair.i++, turn(g.roles, (x) => !(g.out || []).some((o) => o.p === +x))),
    mimo: (g) => g.phase === 'play' && (g.cur.word = ['animals', 'easy', 0], true),
    obbligo: (g) => g.phase === 'vote' && spin(g.votes, (x) => (x === 'ok' ? 'no' : 'ok')),
    proibita: (g) => g.phase === 'play' && (g.card = g.card === 'e1' ? 'e2' : 'e1', g.passes_left = 1, true),
    indovina: (g) => g.phase === 'ask' && (g.w = g.w ? 0 : 1, true),
    bugiardo: (g, ids) => g.phase !== 'reveal' && (g.liar = other(g.liar, ids), spin(g.votes, (x) => other(x, ids)), true),
    bandiere: (g) => g.phase === 'question' && (answers(g), g.q.right = (g.q.right + 1) % 4, true),
    bingo: (g) => turn(g.cards),
    storia: (g) => (g.phase === 'write' ? spin(g.story, (l) => ({ ...l, text: 'another line' })) : g.phase === 'vote' && (spin(g.votes, (x) => (x === 1 ? 2 : 1)), spin(g.story, (l) => ({ ...l, p: null })))),
    scommessa: (g) => (g.phase === 'pick' ? (g.card = g.card ? 0 : 1, true) : g.phase === 'vote' && spin(g.votes, (x) => (x === 'ok' ? 'no' : 'ok'))),
    inventato: (g) => g.phase === 'question' && spin(g.answers, (a) => ({ ...a, c: 1 - a.c })),
    dieci: (g) => (g.phase === 'write' ? spin(g.texts, () => 'another idea') : g.phase === 'vote' && spin(g.votes, () => ({}))),
    vergogna: (g) => {   // the hands; while they play, what is on the table; then whose answer each one is
        g.deck.white.reverse(); spin(g.hands, (c) => c.map((x) => (x + 1) % 176));
        if (g.phase === 'play') return spin(g.plays, (c) => c.map((x) => (x + 1) % 176)) || true;
        const k = Object.keys(g.plays);
        g.show = g.show.map((p) => +k[(k.indexOf(String(p)) + k.length - 1) % k.length]);
        return g.phase === 'judge' && turn(g.plays);
    },
    processo: (g) => (spin(g.evidence, (c) => c.map((x) => (x + 1) % 90)), g.phase === 'vote' ? spin(g.votes, (v) => ({ ...v, g: !v.g })) : g.phase === 'sentence' ? spin(g.picks, (x) => (x + 1) % 3) : true),
    scritto: (g, ids) => {   // what they write; then whose the answers not out yet are, and what they chose
        if (g.phase === 'write') return spin(g.texts, () => 'another answer');
        const next = g.items.filter((x, i) => g.phase === 'guess' || i > g.k), by = next.map((x) => x.by);
        next.forEach((x, i) => { x.by = by[(i + 1) % by.length]; spin(x.votes, (p) => other(p, ids)); });
        return next.length > 1;
    },
    missioni: (g, ids) => (g.own.push({ id: 1, by: ids[0], text: 'a secret of the room', used: false }), g.log.forEach((x) => { x.m = x.m === null ? null : (x.m + 1) % 200; }), g.acc.push({ id: 2, by: ids[0], to: ids[1], text: 'I know' }), spin(g.hand, (x) => ({ ...x, m: 0, t: other(x.t || ids[0], ids) }))),
    onda: (g) => g.phase !== 'reveal' && (g.target = g.target > 50 ? g.target - 40 : g.target + 40, true),
    nomi: (g) => g.phase === 'write' && (spin(g.answers, (a) => a.map(() => 'Zorro')), g.letters = g.letters.map((l, i) => (i < g.round ? l : 'Z')), true),
    quizlive: (g) => g.phase === 'question' && (answers(g), g.qs.forEach((q, i) => { q.r = (q.r + 1) % q.o.length; if (i >= g.n) q.q = 'another question'; }), true),
    codenames: (g) => turn(g.map, (i) => !g.up[i]),
    catena: (g) => spin(g.prog, (p) => ({ ...p, at: 'Pizza', path: ['Pizza'] })),
    dadi: (g) => g.phase === 'bid' && turn(g.hands),
    navale: (g) => g.fleets.map((fleet, t) => {   // the ships nobody has come near go somewhere else
        const shot = g.shots.flat(), free = [...Array(64).keys()].filter((c) => !shot.includes(c) && !fleet.flat().includes(c));
        return fleet.map((s, i) => !s.some((c) => shot.includes(c)) && (fleet[i] = s.map(() => free.pop()), true)).some(Boolean);
    }).some(Boolean),
    tavolo: (g) => { const down = Object.keys(g.cards).filter((i) => g.owner[i] === null && !g.open.includes(+i)); return turn(g.cards, (i) => down.includes(i)); },   // Memory: the cards face down
    nascondino: (g) => (spin(g.pos, ([lat, lng, ...x]) => [lat + 0.001, lng - 0.001, ...x]), spin(g.spot, (x) => (Array.isArray(x) ? [x[0] + 0.001, ...x.slice(1)] : x)), spin(g.codes, (c) => String((+c + 1) % 10000).padStart(4, '0'))),
    telefono(g) {   // the pages not read yet
        const [c, n] = g.at || [-1, 0];
        let changed = false;
        g.chains.forEach((chain, i) => chain.forEach((p, k) => { if ((i > c || (i === c && k > n)) && p.k === 'text') { p.t = 'another secret'; changed = true; } }));
        return changed;
    },
    disegna: (g) => {
        g.opts.reverse();
        if (g.phase === 'choose') return true;
        if (g.phase !== 'draw') return false;
        const same = BANK.findIndex((w, i) => i !== g.w && w.replace(/\p{L}/gu, '_') === BANK[g.w].replace(/\p{L}/gu, '_'));
        g.near = { [g.order[0]]: 'nearly the word' };
        g.w = same < 0 ? g.w : same;
        return same >= 0;
    },
};
const still = (tv) => JSON.stringify(tv, (k, v) => (CLOCK.test(k) ? undefined : v));

describe('every game', { concurrency: 4 }, () => { for (const game of GAMES) {   // some at a time: a match is a few hundred requests
    test(`${game}: the television knows only what every phone knows, and nothing of it depends on the secrets`, async () => {
        const list = fs.readFileSync(path.join(API, 'tv_lib.php'), 'utf8');
        assert.match(list, new RegExp(`^    '${game}' => \\[`, 'm'), 'add the public fields of the game to TV_FIELDS');
        assert.ok(MOVES[game] && SECRETS[game], 'add the moves and the secrets of the game to this test');
        const r = await room(game, SETTINGS[game]);
        let changed = 0;
        const times = {};
        const seen = await play(r, async (tv) => {
            if (tv.play.status === 'ended' || times[tv.play.phase] >= 2) return;   // twice in each phase is enough
            const real = r.load(), fake = r.load();
            if (!SECRETS[game](fake, r.ids) || JSON.stringify(fake) === JSON.stringify(real)) return;
            changed++;
            times[tv.play.phase] = (times[tv.play.phase] || 0) + 1;
            r.save(real);   // written again as it was: the order of the keys is that of JavaScript in both
            const before = still(await r.tv());
            r.save(fake);
            try { assert.equal(still(await r.tv()), before, 'a secret of the match is on the television'); } finally { r.save(real); }
        });
        const said = () => '\n' + r.phones.map((p) => p.said.join(', ')).join('\n');   // what the server answered: a match that stays still explains itself
        assert.ok(changed, 'the secrets were really changed at least once' + said());
        assert.ok(seen.size > 1 || ['bingo', 'catena', 'tavolo'].includes(game), 'the match went through its phases (three games have only one): ' + [...seen] + said());
    });
} });

test('spia: neither the spies nor the place before the end', async () => {
    const r = await room('spia');
    let changed = 0;
    await play(r, async (tv) => {
        if (tv.play.status === 'ended') { assert.ok(tv.play.result.spies.length); return; }
        assert.ok(!('result' in tv.play) || tv.play.result === null);
        const round = site.db('SELECT id, location_id FROM spia_rounds WHERE room_id = ? ORDER BY id DESC LIMIT 1', [r.id])[0];
        const spy = site.db('SELECT player_id FROM spia_assign WHERE round_id = ? AND is_spy = 1', [round.id])[0].player_id;
        const set = (place, id) => { site.db('UPDATE spia_rounds SET location_id = ? WHERE id = ?', [place, round.id]); site.db('UPDATE spia_assign SET is_spy = (player_id = ?) WHERE round_id = ?', [id, round.id]); };
        set(round.location_id === 'casino' ? 'morgue' : 'casino', other(spy, r.ids));
        try { assert.equal(still(await r.tv()), still(tv)); } finally { set(round.location_id, spy); }
        changed++;
    });
    assert.ok(changed);
});

test('the key: only through the code, limited; a television is not a phone, not a player and cannot act', async () => {
    const r = await room('quizlive');
    assert.equal((await get(r.c, 'tv&code=ZZZZ')).status, 404);
    assert.equal((await get(r.c, 'tv')).status, 404);
    for (const bad of ['x', '', r.id + '.', r.id + '.' + 'a'.repeat(40), r.key.slice(0, -1), (r.id + 1) + r.key.slice(r.key.indexOf('.'))]) if (bad) assert.equal((await get(r.c, 'tv', bad)).status, 404, bad);
    const before = site.db('SELECT (SELECT COUNT(*) FROM spia_devices) AS d, (SELECT COUNT(*) FROM spia_players) AS p, (SELECT version FROM spia_rooms WHERE id = ?) AS v', [r.id])[0];
    for (let i = 0; i < 3; i++) assert.equal((await r.tv()).code, r.code);
    assert.deepEqual(site.db('SELECT (SELECT COUNT(*) FROM spia_devices) AS d, (SELECT COUNT(*) FROM spia_players) AS p, (SELECT version FROM spia_rooms WHERE id = ?) AS v', [r.id])[0], before, 'a television writes nothing');
    for (const h of [{ 'X-Spia-Tv': r.key }, { 'X-Spia-Device': r.key }]) for (const action of ['start', 'end', 'next', 'player_add', 'answer']) {
        const res = await r.c.post('/api/spia.php', { action, name: 'TV', player_id: r.ids[0], choice: 0 }, { headers: h });
        assert.equal(res.status, 401, action);
    }
    assert.equal((await r.c.get('/api/spia.php?action=state', { headers: { 'X-Spia-Device': r.key } })).status, 401);
    let last = 0;
    for (let i = 0; i < 40 && last !== 429; i++) last = (await get(r.c, 'tv&code=' + r.code)).status;
    assert.equal(last, 429, 'the four letters cannot be tried forever');
    assert.equal((await get(r.c, 'tv', r.key)).status, 200, 'who has the key goes on');
    for (const p of r.phones) await p.post({ action: 'leave' });
    assert.equal((await get(r.c, 'tv', r.key)).status, 404, 'the room is closed');
});

test('quizlive: with the questions written and the match not started, the television shows the invitation, not a board without a question', async () => {
    const r = await room('quizlive');
    await r.a.post({ action: 'load_sample', lang: 'en' });
    assert.equal((await r.a.state()).quizlive.status, 'lobby');
    assert.equal((await r.tv()).play, null);
    await r.a.post({ action: 'start' });
    assert.equal((await r.tv()).play.status, 'play');
});

test('tavolo: of a Memory the television gets only the cards that are face up; the other boards are open', async () => {
    const r = await room('tavolo', { kind: 'memory' });
    await r.a.post({ action: 'start' });
    let v = (await r.tv()).play;
    assert.deepEqual(v.cards, Array(20).fill(null));
    const g = r.load();
    await r.phones[r.ids.indexOf(g.seats[g.turn])].post({ action: 'move', player_id: g.seats[g.turn], move: 7 });
    v = (await r.tv()).play;
    assert.deepEqual(v.cards.map((c, i) => (c ? i : null)).filter((i) => i !== null), [7]);
    for (const [kind, size] of [['tris', 9], ['forza4', 42], ['dama', 64], ['scacchi', 64]]) {
        const q = await room('tavolo', { kind });
        await q.a.post({ action: 'start' });
        v = (await check(q)).play;
        assert.equal(v.board.length, size); assert.ok(!('cards' in v));
    }
});

test('disegna: the television gets the drawing, with its key only', async () => {
    const r = await room('disegna');
    await r.a.post({ action: 'start' });
    const g = r.load(), drawer = r.phones[r.ids.indexOf(g.turns[0])];
    await drawer.post({ action: 'pick', choice: 0 });
    assert.equal((await drawer.post({ action: 'strokes', turn: g.tid, ops: [[1, 1, 1, '_AAAA']] })).status, 200);
    const d = await get(r.c, `draw&turn=${g.tid}&since=0`, r.key);
    assert.deepEqual(d.json.ops, [[1, 1, 1, '_AAAA']]);
    assert.equal((await get(r.c, `draw&turn=${g.tid}&since=0`)).status, 401);
    assert.equal((await get(r.c, `draw&turn=${g.tid}&since=0`, r.id + '.no')).status, 404);
});

test('the page: its files, a board for every game, its words in five languages, texts with textContent, the way in from every room', async () => {
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'tv.js'), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.onclick\s*=|method: 'POST'/.test(js), 'it only reads, and a text stays a text');
    const boards = js.slice(js.indexOf('const BOARDS = {'), js.indexOf('const PIPS'));
    for (const g of [...GAMES, 'spia']) assert.match(boards, new RegExp(`^        ${g}(: \\(g\\)|\\(g\\))`, 'm'), 'no board for ' + g);
    for (const g of GAMES) if (g !== 'catena') assert.match(js, new RegExp(`\\b${g}: '\\w+_'`), 'no title for ' + g);
    const words = js.slice(js.indexOf('const W = {'), js.indexOf('const fill'));
    const W = new Function(words + ' return W;')();
    for (const [k, v] of Object.entries(W)) {
        assert.equal(v.length, 5, k);
        for (const s of v) assert.equal((s.match(/\{\w\}/g) || []).sort().join(), (v[1].match(/\{\w\}/g) || []).sort().join(), k + ' placeholders');
    }
    for (const m of js.matchAll(/\bw\('(\w+)'/g)) assert.ok(W[m[1]], 'unknown word ' + m[1]);
    const html = await (await fetch(`${site.base}/tv.html?room=ABCD`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert.equal((await fetch(`${site.base}/${m[1]}`)).status, 200, m[1]);
    assert.match(fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8'), /tv\.html\?room=/);
    assert.match(fs.readFileSync(path.join(ROOT, 'public', 'js', 'catena.js'), 'utf8'), /tv\.html\?room=/);
    const i18n = ['i18n', 'i18n-es', 'i18n-fr', 'i18n-de'].map((f) => fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', f + '.js'), 'utf8')).join('\n');
    for (const k of ['screen_show', 'screen_how']) assert.equal(i18n.match(new RegExp(`^ +${k}: `, 'gm')).length, 5, k);
});
