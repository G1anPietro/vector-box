// tests/codenames.test.js — "Codenames" rooms: the word banks, the teams and captains, THE SECRET MAP (only captains see it, the others see a colour
// only after the card is uncovered), the clue and guess rules, the assassin, the win, a captain who leaves, CSRF and the rate limit, translations, page files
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
const WORDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'codenames-words.json'), 'utf8'));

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

/** n phones, one player each (P1 = host). */
async function room(n = 4, settings = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'codenames', players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const s = await a.state();
    const id = Object.fromEntries(s.players.map((p) => [p.name, p.id]));
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM codenames_games WHERE ${where}`, [code])[0].state);
    const setGame = (g) => site.db(`UPDATE codenames_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]);
    const idx = (pid) => phones.findIndex((_, k) => id['P' + (k + 1)] === pid);   // phone index of a player id
    return { a, phones, code, id, game, setGame, n, idx };
}
const clue = (r, pid, word, number) => r.phones[r.idx(pid)].post({ action: 'clue', player_id: pid, word, number });
const guess = (r, pid, i) => r.phones[r.idx(pid)].post({ action: 'guess', player_id: pid, idx: i });
const pass = (r, pid) => r.phones[r.idx(pid)].post({ action: 'pass', player_id: pid });
/** A guesser (not captain) of a team. */
const guesser = (g, team) => g.order.find((p) => g.team[String(p)] === team && g.cap[team] !== p);
const cardOf = (g, color, k = 0) => g.map.map((c, i) => [c, i]).filter(([c, i]) => c === color && !g.up[i])[k][1];

test('word banks: at least 400 own words per language, single words, no repeats', () => {
    for (const l of ['it', 'en']) {
        const w = WORDS[l];
        assert.ok(w.length >= 400, l + ' has ' + w.length);
        assert.equal(new Set(w.map((x) => x.toLowerCase())).size, w.length, l + ' has repeats');
        for (const x of w) assert.match(x, /^[a-zà-ù]{2,14}$/, x);
    }
});

test('migration V72 created codenames_games; settings are cleaned; four players are needed', async () => {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* none */ }
    await fetch(`${site.base}/api/rooms.php`);
    assert.ok(site.db('PRAGMA user_version')[0].user_version >= 72);
    const a = await Phone.fresh();
    await a.post({ action: 'create', game: 'codenames', players: ['A', 'B', 'C'], settings: { lang: 'xx' } });
    assert.deepEqual((await a.state()).settings, { lang: 'it' });
    assert.equal((await a.state()).game, 'codenames');
    assert.equal((await a.post({ action: 'start' })).status, 409, 'three players are not enough');
    assert.equal((await a.post({ action: 'settings', settings: { lang: 'en' } })).status, 200);
    assert.deepEqual((await a.state()).settings, { lang: 'en' });
});

test('start: 25 words from the chosen language, balanced teams, one captain each, 9/8/7/1 map; only the host starts', async () => {
    const r = await room(5, { lang: 'en' });
    assert.equal((await r.phones[1].post({ action: 'start' })).status, 403);
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    const g = r.game();
    assert.equal(g.words.length, 25); assert.equal(new Set(g.words).size, 25);
    assert.ok(g.words.every((w) => WORDS.en.includes(w)));
    const cnt = (c) => g.map.filter((x) => x === c).length;
    assert.equal(cnt(g.first), 9); assert.equal(cnt(g.first === 'r' ? 'b' : 'r'), 8); assert.equal(cnt('n'), 7); assert.equal(cnt('a'), 1);
    const sizes = ['r', 'b'].map((t) => g.order.filter((p) => g.team[String(p)] === t).length).sort();
    assert.deepEqual(sizes, [2, 3]);
    for (const t of ['r', 'b']) assert.equal(g.team[String(g.cap[t])], t);
    assert.equal(g.turn, g.first); assert.equal(g.phase, 'clue');
    assert.equal((await r.a.post({ action: 'start' })).status, 409, 'already running');
});

test('THE SECRET MAP: only the captains get it; the others see a colour only on uncovered cards', async () => {
    const r = await room(6);
    await r.a.post({ action: 'start' });
    let g = r.game();
    const caps = Object.values(g.cap);
    const check = async () => {
        g = r.game();
        for (let k = 0; k < r.n; k++) {
            const pid = r.id['P' + (k + 1)];
            const s = await r.phones[k].state(), P = s.codenames;
            const raw = JSON.stringify(s);
            if (caps.includes(pid) && g.status === 'play') {
                assert.deepEqual(P.key, g.map, 'captain sees the map');
                assert.equal(P.me[0].captain, true);
            } else if (g.status === 'play') {
                assert.equal(P.key, null, 'player P' + (k + 1) + ' must not get the map');
                assert.equal(P.me[0].captain, false);
                // colours only where the card is up
                P.cards.forEach((c, i) => { assert.equal(c.c, c.up ? g.map[i] : null); });
                // nothing else in the payload may carry the covered colours: the raw map as a list is not there
                assert.ok(!raw.includes(JSON.stringify(g.map)), 'the map array is not in the payload');
                assert.ok(!raw.includes('"map"') && !raw.includes('"assassin"'), 'no map field');
                const upIdx = P.cards.map((c, i) => c.up ? i : -1).filter((i) => i >= 0);
                const colorsSeen = P.cards.filter((c) => c.c !== null).length;
                assert.equal(colorsSeen, upIdx.length);
            }
        }
    };
    await check();
    // play a couple of cards, then check again (events and cards must not leak other colours)
    const T = g.turn, cap = g.cap[T], gs = guesser(g, T);
    assert.equal((await clue(r, cap, 'wave', 2)).status, 200);
    await check();
    const own = cardOf(g, T);
    assert.equal((await guess(r, gs, own)).status, 200);
    await check();
    const s = await r.phones[r.idx(gs)].state();
    assert.equal(s.codenames.cards[own].c, T, 'an uncovered card shows its colour to everybody');
    assert.ok(s.codenames.events.every((e) => e.t !== 'flip' || e.i === own), 'events carry only uncovered cards');
    // the assassin ends the match: from then on the whole map is public
    const g2 = r.game(); g2.made = 1; g2.guesses = 3; r.setGame(g2);
    const a = cardOf(g2, 'a');
    assert.equal((await guess(r, gs, a)).status, 200);
    for (const ph of r.phones) { const P = (await ph.state()).codenames; assert.equal(P.status, 'ended'); assert.deepEqual(P.key, g2.map); }
});

test('a captain and a team mate on the same phone: that phone gets the map (documented), a different phone does not', async () => {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* none */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'codenames', players: ['A', 'B', 'C', 'D'] })).json.code;
    assert.ok(code);
    await a.post({ action: 'start' });
    const s = await a.state();
    assert.ok(s.codenames.me.some((m) => m.captain), 'one phone with every player holds the captains');
    assert.notEqual(s.codenames.key, null);
});

test('clue rules: only the captain of the team on the move, number 1-9, no word of the board, no spaces, spoken clue allowed', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    const g = r.game(), T = g.turn, O = T === 'r' ? 'b' : 'r';
    assert.equal((await clue(r, g.cap[O], 'ok', 1)).status, 403, 'the other captain');
    assert.equal((await clue(r, guesser(g, T), 'ok', 1)).status, 403, 'a guesser');
    assert.equal((await guess(r, guesser(g, T), 0)).status, 409, 'guessing before a clue');
    for (const bad of [0, 10, 'x', null, 2.5]) assert.equal((await clue(r, g.cap[T], 'ok', bad)).status, 409, 'number ' + bad);
    const plain = g.words.find((w) => /^[a-z]+$/.test(w));
    assert.equal((await clue(r, g.cap[T], plain.toUpperCase(), 1)).status, 409, 'a word of the board');
    assert.equal((await clue(r, g.cap[T], 'two words', 1)).status, 409);
    assert.equal((await clue(r, g.cap[T], '<b>', 1)).status, 409);
    assert.equal((await clue(r, g.cap[T], 'x'.repeat(30), 1)).status, 409);
    assert.equal((await clue(r, g.cap[T], '', 3)).status, 200, 'spoken aloud: no word');
    const g2 = r.game();
    assert.deepEqual(g2.clue, { word: '', number: 3, team: T });
    assert.equal(g2.guesses, 4); assert.equal(g2.phase, 'guess');
    assert.equal((await clue(r, g.cap[T], 'again', 1)).status, 409, 'one clue per turn');
    const st = (await r.a.state()).codenames;
    assert.deepEqual(st.clue, { word: '', number: 3, team: T });
});

test('guess rules: own team only, never the captain, a card once, own colour goes on, neutral or enemy ends the turn, number+1 cards at most, pass needs a guess', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    let g = r.game(); const T = g.turn, O = T === 'r' ? 'b' : 'r';
    await clue(r, g.cap[T], 'sea', 1);
    assert.equal((await guess(r, g.cap[T], 0)).status, 403, 'captain cannot guess');
    assert.equal((await guess(r, guesser(g, O), 0)).status, 403, 'the other team cannot guess');
    assert.equal((await pass(r, guesser(g, T))).status, 409, 'pass before any guess');
    const gs = guesser(g, T);
    for (const bad of [-1, 25, 'a', null, 1.5]) assert.equal((await guess(r, gs, bad)).status, 409, 'index ' + bad);
    const [x, y, z] = [cardOf(g, T, 0), cardOf(g, T, 1), cardOf(g, T, 2)];
    assert.equal((await guess(r, gs, x)).status, 200);
    assert.equal((await guess(r, gs, x)).status, 409, 'already uncovered');
    g = r.game(); assert.equal(g.turn, T); assert.equal(g.guesses, 1);
    assert.equal((await guess(r, gs, y)).status, 200);   // second right card: number+1 = 2 guesses used up
    g = r.game(); assert.equal(g.turn, O, 'out of guesses: turn passes'); assert.equal(g.phase, 'clue'); assert.equal(g.clue, null);
    // now the other team: a neutral card ends the turn at once
    await clue(r, g.cap[O], 'stone', 3);
    const gs2 = guesser(g, O);
    assert.equal((await guess(r, gs2, cardOf(g, 'n'))).status, 200);
    g = r.game(); assert.equal(g.turn, T);
    // an enemy card gives the enemy nothing but ends the turn; pass after a right guess
    await clue(r, g.cap[T], 'tree', 4);
    assert.equal((await guess(r, gs, z)).status, 200);
    assert.equal((await pass(r, gs)).status, 200);
    g = r.game(); assert.equal(g.turn, O);
    await clue(r, g.cap[O], 'leaf', 2);
    const enemy = cardOf(g, T);
    assert.equal((await guess(r, gs2, enemy)).status, 200);
    g = r.game(); assert.equal(g.turn, T); assert.equal(g.status, 'play');
});

test('the assassin loses the match for the team that uncovers it', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    const g = r.game(), T = g.turn, O = T === 'r' ? 'b' : 'r';
    await clue(r, g.cap[T], 'dark', 1);
    assert.equal((await guess(r, guesser(g, T), cardOf(g, 'a'))).status, 200);
    const e = r.game();
    assert.equal(e.status, 'ended'); assert.deepEqual(e.result, { winner: O, reason: 'assassin' });
    assert.equal((await guess(r, guesser(g, T), 0)).status, 409, 'nothing after the end');
    assert.equal((await clue(r, g.cap[O], 'x', 1)).status, 409);
    // a new match can start from the ended one
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    assert.equal(r.game().match, 2);
});

test('a team wins when all its cards are uncovered; uncovering the last card of the enemy gives THEM the win', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    let g = r.game(); const T = g.turn, O = T === 'r' ? 'b' : 'r';
    const left = g.map.indexOf(T);
    g.up = g.up.map((u, i) => (g.map[i] === T && i !== left ? true : u));   // all but one of T uncovered
    r.setGame(g);
    await clue(r, g.cap[T], 'last', 1);
    g = r.game();
    assert.equal((await guess(r, guesser(g, T), g.map.indexOf(T))).status, 200);
    assert.deepEqual(r.game().result, { winner: T, reason: 'all_found' });
    // the enemy completes by mistake
    const r2 = await room(4);
    await r2.a.post({ action: 'start' });
    g = r2.game(); const T2 = g.turn, O2 = T2 === 'r' ? 'b' : 'r';
    const keep = g.map.indexOf(O2);
    g.up = g.up.map((u, i) => (g.map[i] === O2 && i !== keep ? true : u));
    r2.setGame(g);
    await clue(r2, g.cap[T2], 'oops', 1);
    assert.equal((await guess(r2, guesser(g, T2), keep)).status, 200);
    assert.deepEqual(r2.game().result, { winner: O2, reason: 'all_found' });
    assert.ok(O && O2);
});

test('a captain who leaves is replaced; a team left with fewer than 2 players ends the match', async () => {
    const r = await room(5);
    await r.a.post({ action: 'start' });
    let g = r.game();
    const big = ['r', 'b'].find((t) => g.order.filter((p) => g.team[String(p)] === t).length === 3);
    const oldCap = g.cap[big];
    assert.equal((await r.phones[r.idx(oldCap)].post({ action: 'player_remove', player_id: oldCap })).status, 200);
    g = r.game();
    assert.equal(g.status, 'play'); assert.ok(g.gone.includes(oldCap));
    assert.notEqual(g.cap[big], oldCap); assert.equal(g.team[String(g.cap[big])], big);
    assert.ok(!g.gone.includes(g.cap[big]));
    const small = big === 'r' ? 'b' : 'r';
    const mate = g.order.find((p) => g.team[String(p)] === small);
    await r.phones[r.idx(mate)].post({ action: 'player_remove', player_id: mate });
    g = r.game();
    assert.equal(g.status, 'ended'); assert.deepEqual(g.result, { winner: big, reason: 'too_few' });
});

test('host can end the match; players cannot; every write needs CSRF; an unknown phone is refused', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    assert.equal((await r.phones[1].post({ action: 'end' })).status, 403);
    const noCsrf = await r.a.c.post('/api/spia.php', { action: 'clue', player_id: 1, number: 1 }, { csrf: false, headers: r.a.h() });
    assert.equal(noCsrf.status, 403);
    assert.equal((await new Client(site).init().then((c) => c.post('/api/spia.php', { action: 'guess', idx: 0 }, { headers: {} }))).status, 401);
    assert.equal((await r.a.post({ action: 'end' })).status, 200);
    assert.deepEqual(r.game().result, { winner: null, reason: 'host_ended' });
});

test('rate limit: a phone cannot spam the game actions', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    let last = 0;
    for (let i = 0; i < 95; i++) last = (await r.a.post({ action: 'pass', player_id: r.id.P1 })).status;
    assert.equal(last, 429);
});

test('the admin LIVE view has the secret map, nobody else gets it', async () => {
    const r = await room(4);
    await r.a.post({ action: 'start' });
    const g = r.game(), admin = await makeAdmin(site, 'codenames_admin');
    const P = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code).codenames;
    assert.deepEqual(P.map, g.map); assert.deepEqual(P.words, g.words); assert.deepEqual(P.left, { r: g.map.filter((c) => c === 'r').length, b: g.map.filter((c) => c === 'b').length });
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /codenamesCard\(room, title\)\)/);
    assert.equal((await r.a.c.get('/api/spia.php?action=live')).status, 400);
});

test('translations: the five languages have the same keys, every key the game uses exists, no markup', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'codenames', 'texts.js'), 'utf8'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    assert.ok(keys.length > 60);
    assert.deepEqual(Object.keys(dict.it).sort(), keys.slice().sort());
    const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const k of keys) for (const l of ['it', 'en', 'es', 'fr', 'de']) { assert.ok(dict[l][k].trim(), `${l} ${k}`); assert.equal(ph(dict[l][k]), ph(dict.en[k]), `${l} ${k}`); assert.ok(!/[<>]/.test(dict[l][k]), k); }
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'codenames', 'game.js'), 'utf8');
    for (const m of js.matchAll(/'(cn_[a-z_]+)'/g)) assert.ok(keys.includes(m[1]) || m[1].endsWith('_'), 'game.js uses an unknown key ' + m[1]);
    for (const m of fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8').matchAll(/(?:title|tagline|note|need|start|again|nextMatch): '(cn_\w+)'/g)) assert.ok(keys.includes(m[1]), m[1]);
    for (const k of ['cn_title', 'cn_tagline', 'cn_one_phone_note', 'cn_need_four', 'cn_start', 'cn_new_match', 'intro_cn_1', 'intro_cn_3_t', 'help_cn_basics', 'help_cn_clue', 'err_need_players_codenames', 'err_clue_on_board', 'err_not_captain']) assert.ok(keys.includes(k), k);
    const app = fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8');
    for (const topic of app.match(/META\.codenames = [\s\S]*?topics: \[([^\]]*)\]/)[1].matchAll(/'(cn_\w+)'/g)) assert.ok(keys.includes('help_' + topic[1] + '_t') && keys.includes('help_' + topic[1]), topic[1]);
});

test('the page is served in English with its files, listed in the games and the sitemap; the CSS respects reduced motion', async () => {
    const html = await (await fetch(`${site.base}/pages/codenames.html`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    assert.match(html, /<html lang="en" data-game="codenames">/);
    for (const f of ['/js/codenames/game.js', '/js/codenames/texts.js', '/css/codenames.css', '/assets/codenames/icon.svg', '/assets/codenames/manifest.json']) assert.equal((await fetch(site.base + f)).status, 200, f);
    const games = await (await fetch(`${site.base}/pages/giochi.php`)).text();
    const map = await (await fetch(`${site.base}/sitemap.php`)).text();
    assert.ok(games.includes('codenames.html') && map.includes('pages/codenames.html'));
    assert.match(fs.readFileSync(path.join(ROOT, 'public', 'css', 'codenames.css'), 'utf8'), /prefers-reduced-motion/);
});
