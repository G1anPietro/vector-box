// tests/disegna.test.js — "Draw and guess" rooms: the word reaches only the drawer's phone, the strokes and their limits, right and near answers,
// letters that come out, points, the clock, leaving, host tools, the admin LIVE view, the bank, the five languages and the page files
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client, makeAdmin } = require('./helpers');
const { encode, decode, COLORS, SIZES } = require('../public/js/disegna/tela.js');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'disegna-q.json'), 'utf8'));
const LANGS = ['it', 'en', 'es', 'fr', 'de'];

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body, more = {}) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h(), ...more });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
    async draw(turn, since = 0) { return (await this.c.get(`/api/spia.php?action=draw&turn=${turn}&since=${since}`, { headers: this.h() })).json; }
}

/** Phone A (host) has P1, B has P2, ... (n players, one per phone). */
async function room(settings = {}, n = 3) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'disegna', players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const ids = (await a.state()).players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM disegna_games WHERE ${where}`, [code])[0].state);
    const setGame = (change) => { const g = game(); change(g); site.db(`UPDATE disegna_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]); return g; };
    const of = (pid) => phones[ids.indexOf(pid)];
    return { a, phones, code, ids, game, setGame, of };
}
/** Starts and picks: { drawer (phone), others: [{pid, phone}], word, tid }. The word is BANK[w] when given. */
async function drawing(r, w = null) {
    if (!(await r.a.state()).disegna) assert.equal((await r.a.post({ action: 'start' })).status, 200);
    if (w !== null) r.setGame((g) => { g.opts[0] = w; });
    const g = r.game(), pid = g.turns[g.turn];
    assert.equal((await r.of(pid).post({ action: 'pick', choice: 0 })).status, 200);
    const after = r.game();
    return { pid, drawer: r.of(pid), others: r.ids.filter((x) => x !== pid).map((x) => ({ pid: x, phone: r.of(x) })), word: BANK[after.w][LANGS.indexOf(after.rules.lang)], tid: after.tid };
}
const guess = (o, text) => o.phone.post({ action: 'guess', player_id: o.pid, text });
const row = (en) => BANK.findIndex((w) => w[1] === en);

test('settings are cleaned; three to twelve players, one phone each', async () => {
    const r = await room({ rounds: 9, time: '60', lang: 'xx' }, 2);
    assert.deepEqual((await r.a.state()).settings, { rounds: 2, time: 80, lang: 'it' });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'need_players_disegna');
    await r.a.post({ action: 'player_add', name: 'P3' });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'one_phone_each');
    assert.equal((await r.phones[1].post({ action: 'settings', settings: { time: 60 } })).status, 403, 'only the host');
    assert.deepEqual((await r.a.post({ action: 'settings', settings: { rounds: 1, time: 60, lang: 'en' } })).json.settings, { rounds: 1, time: 60, lang: 'en' });
});

test('three words to choose from, only for the drawer; the word never reaches another phone before the end of the turn', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    const g = r.game(), pid = g.turns[g.turn];
    for (const p of r.phones) {
        const v = (await p.state()).disegna;
        assert.equal(v.phase, 'choose'); assert.equal(v.drawer, pid);
        if (p === r.of(pid)) assert.deepEqual(v.choices, g.opts.map((i) => BANK[i][0])); else assert.equal(v.choices, null);
    }
    const other = r.of(r.ids.find((x) => x !== pid));
    assert.equal((await other.post({ action: 'pick', choice: 0 })).json.error, 'not_your_turn');
    assert.equal((await r.of(pid).post({ action: 'pick', choice: 3 })).json.error, 'bad_target');
    const t = await drawing(r, row('hot-air balloon') >= 0 ? row('hot-air balloon') : 0);
    assert.equal((await t.drawer.state()).disegna.word, t.word);
    for (const o of t.others) {
        const s = await o.phone.state();
        assert.equal(s.disegna.word, null); assert.equal(s.disegna.last, null);
        assert.equal(s.disegna.mask, t.word.replace(/\p{L}/gu, '_'));
        assert.ok(!JSON.stringify(s).toLowerCase().includes(t.word.toLowerCase()), 'the word is not on a guesser\'s phone');
        assert.ok(!JSON.stringify(await o.phone.draw(t.tid)).includes(t.word));
    }
    await r.a.post({ action: 'next' });
    for (const p of r.phones) assert.equal((await p.state()).disegna.last.word, t.word);
});

test('strokes: only what is new, undo and clear, only the drawer, only this turn', async () => {
    const r = await room();
    const t = await drawing(r);
    const line = [[10, 10], [20, 25], [500, 900]];
    const send = (ops, turn = t.tid, who = t.drawer) => who.post({ action: 'strokes', turn, ops });
    const version = (await r.a.state()).version;
    const res = await send([[1, 2, 1, encode(line)]]);
    assert.equal(res.status, 200); assert.deepEqual(res.json, { success: true });
    let d = await t.others[0].phone.draw(t.tid);
    assert.deepEqual(d.ops, [[1, 2, 1, encode(line)]]);
    assert.deepEqual(decode(d.ops[0][3]), line);
    assert.equal((await r.a.state()).version, version, 'a stroke is not a new state for everybody');
    await send(['u', [2, 0, 2, encode([[0, 0]])]]);
    const d2 = await t.others[0].phone.draw(t.tid, d.n);
    assert.deepEqual(d2.ops, ['u', [2, 0, 2, encode([[0, 0]])]], 'only the rows after the last one');
    assert.deepEqual((await t.others[0].phone.draw(t.tid, d2.n)).ops, []);
    await send([[3, 1, 0, encode(line)], 'c', [4, 1, 0, encode(line)]]);
    assert.deepEqual((await t.others[1].phone.draw(t.tid)).ops, ['c', [4, 1, 0, encode(line)]], 'a clear throws away what was before');
    assert.deepEqual((await t.others[1].phone.draw(t.tid, d2.n)).ops, ['c', [4, 1, 0, encode(line)]]);
    assert.equal((await send(['c'], t.tid, t.others[0].phone)).status, 403);
    assert.equal((await send(['c'], t.tid - 1)).json.error, 'not_now', 'late strokes of the turn before');
    const out = await Phone.fresh();
    assert.equal((await out.c.get(`/api/spia.php?action=draw&turn=${t.tid}&since=0`)).status, 401, 'without a phone of the room there is no drawing');
    assert.equal((await t.drawer.post({ action: 'strokes', turn: t.tid, ops: ['c'] }, { csrf: false })).status, 403, 'without CSRF');
});

test('strokes: format, points, sheet and frequency have hard limits', async () => {
    const r = await room();
    const t = await drawing(r);
    const p = encode([[5, 5], [6, 6]]);
    const send = (ops) => t.drawer.post({ action: 'strokes', turn: t.tid, ops });
    const zig = (n) => encode(Array.from({ length: n }, (_, i) => [i % 1000, i % 2]));
    for (const bad of [null, [], 'u', ['x'], [[1, COLORS.length, 0, p]], [[1, 0, SIZES.length, p]], [[-1, 0, 0, p]], [['1', 0, 0, p]], [[1, 0, 0, '']], [[1, 0, 0, 'AA']], [[1, 0, 0, p + 'A']],
        [[1, 0, 0, '_AAA']], [[1, 0, 0, p + '<b']], [[1, 0, 0, p, 5]], { 0: 'u', a: 'c' }, Array(41).fill('u'), [[1, 1, 0, zig(801)]]]) {
        const res = await send(bad);
        assert.equal(res.status, 409, JSON.stringify(bad)?.slice(0, 60)); assert.equal(res.json.error, 'bad_strokes');
    }
    for (let i = 0; i < 18; i++) assert.equal((await send([[i, 1, 0, zig(800)]])).status, 200);
    assert.equal((await send([[90, 1, 0, zig(800)]])).json.error, 'sheet_full');
    assert.equal((await send(['c', [91, 1, 0, zig(800)]])).status, 200, 'a clear makes room again');
    assert.equal(site.db('SELECT COUNT(*) AS n FROM disegna_strokes WHERE turn = ? AND room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [t.tid, r.code])[0].n, 1);
    let last = 200;
    for (let i = 0; i < 160 && last === 200; i++) last = (await send([[1, 1, 0, p]])).status;
    assert.equal(last, 429);
});

test('answers: right in any language and without accents, near, wrong; what the others see', async () => {
    const r = await room({ lang: 'en' }, 4);
    const w = BANK.findIndex((x) => x[1].length > 5 && /^[a-z]+$/i.test(x[1]) && x[0].toLowerCase() !== x[1].toLowerCase());
    const t = await drawing(r, w);
    const [x, y, z] = t.others;
    assert.equal((await t.drawer.post({ action: 'guess', player_id: t.pid, text: 'x' })).json.error, 'drawer_cant_guess');
    assert.equal((await x.phone.post({ action: 'guess', player_id: y.pid, text: 'x' })).status, 403, 'not for another phone');
    assert.equal((await guess(x, ' !? ')).json.error, 'bad_answer');
    assert.equal((await guess(x, '<b>nothing</b>')).status, 200);
    const near = t.word.slice(0, -1);
    const s = (await guess(x, near)).json.disegna;
    assert.equal(s.me[0].near, near);
    assert.equal((await guess(x, 'maybe ' + t.word)).json.disegna.me[0].near, 'maybe ' + t.word, 'the word inside a longer text is not shown either');
    for (const o of [y, z, { phone: t.drawer }]) {
        const v = (await o.phone.state()).disegna;
        assert.deepEqual(v.feed, [{ p: x.pid, text: '<b>nothing</b>' }]);
        assert.ok(o.phone === t.drawer || !JSON.stringify(v).includes(near), 'a near answer stays on its phone');
        assert.ok(v.me[0].near === null);
    }
    const other = BANK[w][0] + 'x';
    assert.equal((await guess(x, other)).json.disegna.me[0].near, other, 'nearly right in another language');
    assert.ok(!(await y.phone.state()).disegna.feed.some((f) => f.text === other));
    assert.equal((await guess(x, BANK[w][0].toUpperCase())).status, 200, 'the Italian word in an English room');
    const v = (await y.phone.state()).disegna;
    assert.deepEqual(v.got, [x.pid]); assert.deepEqual(v.feed.at(-1), { p: x.pid, ok: true });
    assert.ok(!JSON.stringify(v).toLowerCase().includes(t.word.toLowerCase()) && !JSON.stringify(v).toLowerCase().includes(BANK[w][0].toLowerCase()));
    assert.equal((await guess(x, t.word)).json.error, 'already_answered');
});

test('points: the faster the more, the drawer gets the average; the turn closes when everybody has got it', async () => {
    const r = await room({ rounds: 1, time: 100 });
    const t = await drawing(r);
    await guess(t.others[0], t.word);
    r.setGame((g) => { g.ends_at -= 50; });
    await guess(t.others[1], t.word);
    const v = (await r.a.state()).disegna;
    assert.equal(v.phase, 'reveal'); assert.equal(v.last.why, 'all'); assert.equal(v.last.word, t.word);
    const [a, b] = t.others.map((o) => v.scores[o.pid]);
    assert.ok(a >= 97 && a <= 100, 'fast ' + a); assert.ok(b >= 56 && b <= 60, 'half time ' + b);
    assert.equal(v.scores[t.pid], Math.round((a + b) / 2));
    assert.equal((await guess(t.others[0], 'late')).json.error, 'not_now');
});

test('letters come out with the time, never more than a third; time over closes the turn; the last turn ends the match', async () => {
    const r = await room({ rounds: 1, time: 100 });
    const t = await drawing(r, BANK.findIndex((x) => /^[a-z]{9,}$/.test(x[0])));
    const shown = async () => [...(await t.others[0].phone.state()).disegna.mask].filter((c) => c !== '_').length;
    assert.equal(await shown(), 0);
    for (const [gone, n] of [[41, 1], [61, 2], [81, 3], [99, 3]]) { r.setGame((g) => { g.ends_at = Date.now() / 1000 + 100 - gone; }); assert.equal(await shown(), n, gone + '%'); }
    await drawShort();
    async function drawShort() {
        r.setGame((g) => { g.w = BANK.findIndex((x) => /^[a-z]{4}$/.test(x[0])); g.hint = [0, 1, 2, 3]; });
        assert.equal(await shown(), 1, 'a short word: one letter');
    }
    r.setGame((g) => { g.ends_at = 1; });
    let v = (await r.a.state()).disegna;
    assert.equal(v.phase, 'reveal'); assert.equal(v.last.why, 'time'); assert.equal(Object.keys(v.last.gain).length, 0);
    for (let i = 0; i < 2; i++) {
        r.setGame((g) => { g.next_at = 1; });
        assert.equal((await r.a.state()).disegna.phase, 'choose');
        r.setGame((g) => { g.next_at = 1; });
        assert.equal((await r.a.state()).disegna.phase, 'draw', 'nobody picks: a word at random');
        assert.equal((await r.a.post({ action: 'next' })).json.disegna.phase, 'reveal');
    }
    const g = r.game();
    assert.equal(new Set(g.used).size, g.used.length, 'no word twice'); assert.deepEqual([...g.turns].sort(), [...r.ids].sort(), 'everybody draws once per lap');
    v = (await r.a.post({ action: 'next' })).json.disegna;
    assert.equal(v.status, 'ended'); assert.equal(v.result.reason, 'done'); assert.deepEqual(v.result.winners, [], 'nobody has points: no winner');
    assert.equal((await r.a.post({ action: 'start' })).json.disegna.match, 2);
});

test('who leaves: the drawer closes the turn, a guesser is not waited for, with one player left the match ends', async () => {
    const r = await room({}, 4);
    let t = await drawing(r);
    await guess(t.others[0], t.word); await guess(t.others[1], t.word);
    const kick = (pid) => r.of(pid) === r.a ? r.setGame(() => {}) : r.a.post({ action: 'player_remove', player_id: pid });
    const goes = t.others.find((o) => o.phone !== r.a && !r.game().got[o.pid]);
    if (goes) { await kick(goes.pid); assert.equal((await r.a.state()).disegna.last.why, 'all'); }
    // a turn drawn by somebody who is not the host
    for (let i = 0; i < 6; i++) { const g = r.game(); if (g.phase === 'choose' && r.of(g.turns[g.turn]) !== r.a) break; await r.a.post({ action: 'next' }); }
    t = await drawing(r);
    await kick(t.pid);
    const v = (await r.a.state()).disegna;
    assert.equal(v.phase, 'reveal'); assert.equal(v.last.why, 'left'); assert.ok(!v.active.includes(t.pid));
    for (const pid of v.active.slice()) if (r.of(pid) !== r.a && (await r.a.state()).disegna.status === 'play') await kick(pid);
    assert.equal((await r.a.state()).disegna.result.reason, 'too_few');
});

test('host tools, deleting the room, the admin LIVE view', async () => {
    const r = await room();
    const t = await drawing(r);
    await t.drawer.post({ action: 'strokes', turn: t.tid, ops: [[1, 1, 1, encode([[1, 1]])]] });
    const admin = await makeAdmin(site, 'disegna_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.equal(live.disegna.word, t.word); assert.equal(live.disegna.drawer, t.pid);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /disegnaCard/);
    assert.equal((await r.phones[1].post({ action: 'next' })).status, 403); assert.equal((await r.phones[1].post({ action: 'end' })).status, 403);
    assert.equal((await r.a.post({ action: 'end' })).json.disegna.result.reason, 'host_ended');
    const id = site.db('SELECT id FROM spia_rooms WHERE code = ?', [r.code])[0].id;
    for (const p of r.phones) assert.equal((await p.post({ action: 'leave' })).status, 200);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM spia_rooms WHERE id = ?', [id])[0].n, 0);
    for (const table of ['disegna_games', 'disegna_strokes']) assert.equal(site.db(`SELECT COUNT(*) AS n FROM ${table} WHERE room_id = ?`, [id])[0].n, 0, table);
});

test('the profile counts the matches that got to the end, not the ones stopped by the host', async () => {
    const r = await room({ rounds: 1 });
    const ada = await new Client(site).init();
    await ada.register('disegna_ada'); await ada.login('disegna_ada');
    const p = new Phone(ada);
    await p.post({ action: 'join', code: r.code }); await p.post({ action: 'player_add', name: 'Ada' });
    r.phones.push(p); r.ids.push((await r.a.state()).players.at(-1).id);
    const me = r.ids.at(-1), rows = () => site.db("SELECT played, won FROM room_months WHERE game = 'disegna'");
    await r.a.post({ action: 'start' });
    await r.a.post({ action: 'end' });
    assert.deepEqual(rows(), []);
    await r.a.post({ action: 'start' });
    r.setGame((g) => { g.scores[me] = 500; });
    for (let i = 0; i < 20 && (await r.a.state()).disegna.status === 'play'; i++) await r.a.post({ action: 'next' });
    assert.deepEqual((await r.a.state()).disegna.result.winners, [me]);
    assert.deepEqual(rows(), [{ played: 1, won: 1 }]);
});

test('the bank: at least 250 words in each language, none twice, short enough for the answer', () => {
    assert.ok(BANK.length >= 250);
    for (const [i, l] of LANGS.entries()) {
        const words = BANK.map((x) => x[i]);
        assert.ok(words.every((w) => typeof w === 'string' && w.trim() === w && w.length >= 2 && w.length <= 40), l);
        assert.equal(new Set(words.map((w) => w.toLowerCase())).size, words.length, 'twice in ' + l);
    }
});

test('the sheet: what is written is what is read, near and far points', () => {
    const pts = [[0, 0], [31, 31], [0, 0], [32, 0], [1023, 1023], [992, 992], [960, 1023]];
    assert.deepEqual(decode(encode(pts)), pts);
    assert.equal(encode([[0, 0], [1, 1], [2, 2]]).length, 9, 'two characters for a near point');
});

test('translations: the five languages have the same keys and every key the game uses exists', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'disegna', 'texts.js'), 'utf8'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    const placeholders = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of ['it', 'es', 'fr', 'de']) {
        assert.deepEqual(Object.keys(dict[l]).sort(), keys.slice().sort(), l + ' has the same keys as English');
        for (const k of keys) { assert.ok(String(dict[l][k]).trim(), `${l}.${k} is empty`); assert.equal(placeholders(dict[l][k]), placeholders(dict.en[k]), `${l}.${k} placeholders`); }
    }
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'disegna', 'game.js'), 'utf8');
    for (const m of js.matchAll(/'(di_[a-z0-9_]+)'/g)) assert.ok(m[1].endsWith('_') ? keys.some((k) => k.startsWith(m[1])) : keys.includes(m[1]), 'unknown key ' + m[1]);
    for (const m of fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8').matchAll(/'(di_\w+)'/g)) assert.ok(keys.includes(m[1]) || keys.includes('help_' + m[1]), m[1]);
    for (const k of ['done', 'host_ended', 'too_few']) assert.ok(keys.includes('di_reason_' + k), k);
    const lib = fs.readFileSync(path.join(ROOT, 'public', 'api', 'disegna_lib.php'), 'utf8');
    const shared = ['host_only', 'not_now', 'round_running', 'no_round', 'not_your_player', 'not_your_turn', 'you_are_out', 'bad_target', 'already_answered', 'one_phone_each', 'no_questions', 'bad_answer', 'right', 'no', 'bad_strokes'];   // bad_strokes: only from a broken client, the generic text is enough
    for (const m of lib.matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + m[1]) || shared.includes(m[1]), 'no text for error ' + m[1]);
});

test('the page is served with its files, texts go in with textContent, and the game is listed', async () => {
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'disegna', 'game.js'), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.onclick\s*=/.test(js));
    const html = await (await fetch(`${site.base}/pages/disegna.html`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const f of ['/js/disegna/game.js', '/js/disegna/texts.js', '/js/disegna/tela.js', '/css/disegna.css', '/assets/disegna/icon.svg', '/assets/disegna/manifest.json', '/assets/desk/fonts/onest.woff2']) assert.equal((await fetch(site.base + f)).status, 200, f);
    assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('disegna.html') && (await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/disegna.html'));
});
