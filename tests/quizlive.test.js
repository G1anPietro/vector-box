// tests/quizlive.test.js — Quiz live rooms: the host writes the questions, the server judges and scores by speed, the right
// answer never reaches a phone before the question is closed, the host's set is private, leaving, scores, rate limit, and the
// page + texts + the pure set parser of the browser
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client, makeAdmin } = require('./helpers');

const ROOT = path.join(__dirname, '..');
let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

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

const QS = [
    { q: 'Two plus two?', o: ['3', '4', '5'], r: 1 },
    { q: 'Capital of Italy?', o: ['Milan', 'Rome', 'Turin', 'Naples'], r: 0 },
    { q: 'Sky colour?', o: ['Blue', 'Green'], r: 0 },
];

/** Host phone A (the "screen", no players), B has P1, C has P2. */
async function room(settings = {}, questions = QS) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'quizlive', players: [], settings })).json.code;
    if (questions) assert.equal((await a.post({ action: 'set_questions', questions })).status, 200);
    const b = await Phone.fresh(), c = await Phone.fresh();
    for (const [p, n] of [[b, 'P1'], [c, 'P2']]) { await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: n }); }
    const id = Object.fromEntries((await a.state()).players.map((p) => [p.name, p.id]));
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM quizlive_games WHERE ${where}`, [code])[0].state);
    const setGame = (g) => site.db(`UPDATE quizlive_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]);
    return { a, b, c, code, id, game, setGame };
}
const ans = (r, who, choice) => (who === 1 ? r.b : r.c).post({ action: 'answer', player_id: r.id['P' + who], choice });
const cur = (r) => r.game().qs[r.game().n - 1];

test('migration V72 created quizlive_games; a room is created with cleaned settings and needs questions and a player to start', async () => {
    await fetch(`${site.base}/api/rooms.php`);
    assert.ok(site.db('PRAGMA user_version')[0].user_version >= 72);
    assert.equal(site.db("SELECT name FROM sqlite_master WHERE name = 'quizlive_games'").length, 1);
    const a = await Phone.fresh();
    await a.post({ action: 'create', game: 'quizlive', players: [], settings: { time: 7, scores: 1 } });
    const s = await a.state();
    assert.equal(s.game, 'quizlive');
    assert.deepEqual(s.settings, { time: 20, scores: true }, 'a bad time falls back to 20');
    assert.equal((await a.post({ action: 'start' })).status, 409, 'no questions yet');
    assert.equal((await a.post({ action: 'set_questions', questions: QS })).status, 200);
    assert.equal((await a.post({ action: 'start' })).status, 409, 'nobody has a name yet');
});

test('set_questions: only the host, every question is checked, no half sets; sample sets load in both languages', async () => {
    const r = await room({}, null);
    const bad = [
        [], 'x', [{ q: '', o: ['a', 'b'], r: 0 }], [{ q: 'q', o: ['a'], r: 0 }], [{ q: 'q', o: ['a', 'b', 'c', 'd', 'e'], r: 0 }],
        [{ q: 'q', o: ['a', 'A'], r: 0 }], [{ q: 'q', o: ['a', 'b'], r: 2 }], [{ q: 'q', o: ['a', 'b'], r: '1' }], [{ q: 'q', o: ['a', ''], r: 0 }],
        [QS[0], { q: 'q', o: ['a', 'b'], r: -1 }], Array.from({ length: 31 }, () => QS[0]),
    ];
    for (const questions of bad) assert.equal((await r.a.post({ action: 'set_questions', questions })).status, 409, JSON.stringify(questions).slice(0, 60));
    assert.equal((await r.b.post({ action: 'set_questions', questions: QS })).status, 403, 'a player is not the host');
    assert.equal((await r.b.post({ action: 'load_sample', lang: 'it' })).status, 403);
    assert.equal((await r.a.post({ action: 'start' })).status, 409, 'nothing was saved by the bad sets');
    const ok = await r.a.post({ action: 'set_questions', questions: [{ q: '  Tab\there  ', o: [' a ', 'b'], r: 1, extra: 'x' }] });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json.quizlive.set, [{ q: 'Tab here', o: ['a', 'b'], r: 1 }], 'text is cleaned, unknown fields dropped');
    for (const lang of ['it', 'en']) {
        const s = (await r.a.post({ action: 'load_sample', lang })).json;
        assert.equal(s.quizlive.total, 10); assert.equal(s.quizlive.set.length, 10);
    }
    assert.match((await r.a.post({ action: 'load_sample', lang: 'it' })).json.quizlive.set[0].q, /capitale/);
    assert.match((await r.a.post({ action: 'load_sample', lang: 'xx' })).json.quizlive.set[0].q, /capital/, 'unknown language gives English');
});

test('without a device, without the CSRF token, and with a wrong room game: refused', async () => {
    const r = await room();
    assert.equal((await new Client(site).init().then((c) => c.post('/api/spia.php', { action: 'set_questions', questions: QS }))).status, 401);
    assert.equal((await r.a.post({ action: 'set_questions', questions: QS }, { csrf: false })).status, 403);
    const other = await Phone.fresh();
    await other.post({ action: 'create', game: 'spia', players: ['X'] });
    assert.equal((await other.post({ action: 'answer', player_id: 1, choice: 0 })).status, 400, 'not a Quiz live room');
});

test('the set is private: only the host reads it, and never during a match; the right answer is not in any view before the question closes', async () => {
    const r = await room();
    assert.equal((await r.a.state()).quizlive.set.length, 3, 'the host reads the set back while editing');
    assert.equal((await r.b.state()).quizlive.set, null, 'a player does not');
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    for (const ph of [r.a, r.b, r.c]) {
        const s = await ph.state(), Q = s.quizlive;
        assert.equal(Q.phase, 'question'); assert.equal(Q.reveal, null); assert.equal(Q.set, null);
        assert.equal(Q.q.text, 'Two plus two?'); assert.deepEqual(Q.q.options, ['3', '4', '5']);
        assert.ok(Q.q.left > 0 && Q.q.time === 20 && Q.n === 1 && Q.total === 3);
        const raw = JSON.stringify(s);
        assert.ok(!raw.includes('"right"') && !raw.includes('Capital of Italy') && !raw.includes('Sky colour'), 'no right answer, no later question');
    }
    assert.deepEqual((await r.a.state()).quizlive.me, [], 'the host phone has no players: it is the screen');
    assert.equal((await r.b.state()).quizlive.me.length, 1);
});

test('answers: not your player, out of range, twice, a late joiner, after the time; then the question closes when everybody has answered', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    assert.equal((await r.b.post({ action: 'answer', player_id: r.id.P2, choice: 0 })).status, 403, 'not your player');
    assert.equal((await ans(r, 1, 3)).status, 409, 'only 3 options');
    assert.equal((await ans(r, 1, -1)).status, 409); assert.equal((await ans(r, 1, '1')).status, 409);
    assert.equal((await ans(r, 1, 1)).status, 200);
    assert.equal((await ans(r, 1, 0)).status, 409, 'already answered');
    assert.deepEqual((await r.a.state()).quizlive.answered, [r.id.P1], 'who answered is public, what they chose is not');
    assert.equal((await r.b.state()).quizlive.me[0].choice, 1, 'you see your own choice');
    assert.equal((await r.c.state()).quizlive.me[0].choice, null);
    const late = await Phone.fresh();
    await late.post({ action: 'join', code: r.code }); await late.post({ action: 'player_add', name: 'Late' });
    const lateId = (await late.state()).players.find((p) => p.name === 'Late').id;
    assert.equal((await late.post({ action: 'answer', player_id: lateId, choice: 0 })).status, 403, 'joined after the start: watches');
    assert.deepEqual((await late.state()).quizlive.me, []);
    assert.equal((await ans(r, 2, 2)).status, 200);
    const Q = (await r.a.state()).quizlive;
    assert.equal(Q.phase, 'reveal', 'everybody answered: closed at once');
    assert.equal(Q.reveal.right, 1); assert.deepEqual(Q.reveal.counts, [0, 1, 1]);
    assert.ok(Q.next_left > 0);
    assert.equal((await ans(r, 2, 1)).status, 409, 'closed');
});

test('scoring: right answers score 1000 down to 500 by speed, wrong or missing score 0, the board is sorted', async () => {
    const r = await room({ time: 30 });
    await r.a.post({ action: 'start' });
    assert.equal((await ans(r, 1, 1)).status, 200);                                  // right and instant
    const g = r.game(); g.q.started -= 15; r.setGame(g);                             // half of the 30 s are gone
    assert.equal((await ans(r, 2, 1)).status, 200);                                  // right, at half time
    let Q = (await r.a.state()).quizlive;
    const g1 = Q.reveal.gains[r.id.P1], g2 = Q.reveal.gains[r.id.P2];
    // the server timed each answer including how long the request really took (more on a busy machine): check the formula on those times
    const ms = (p) => r.game().answers[String(r.id[p])].ms, pts = (t) => Math.round(1000 * (1 - 0.5 * Math.min(1, t / 30000)));
    assert.ok(ms('P2') >= 15000, 'at least half the time: ' + ms('P2'));
    assert.equal(g1, pts(ms('P1')), 'quick: ' + g1); assert.equal(g2, pts(ms('P2')), 'half the time: ' + g2);
    assert.ok(g1 > g2 && g2 <= 750, 'quick beats slow, half the time gives at most 750');
    assert.deepEqual(Q.board.map((b) => b.id), [r.id.P1, r.id.P2]);
    assert.equal(Q.board[0].points, g1);
    await r.a.post({ action: 'next' });                                             // question 2: P1 wrong, P2 silent
    assert.equal((await ans(r, 1, 3)).status, 200);
    assert.equal((await r.a.post({ action: 'next' })).status, 200, 'the host closes the open question');
    Q = (await r.a.state()).quizlive;
    assert.equal(Q.phase, 'reveal'); assert.deepEqual(Q.reveal.gains, {}); assert.equal(Q.reveal.right, 0);
    assert.equal(Q.board.find((b) => b.id === r.id.P1).points, g1, 'a wrong answer adds nothing');
});

test('the clock closes the question and moves on by itself; the host can skip; only the host', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    assert.equal((await r.b.post({ action: 'next' })).status, 403);
    let g = r.game(); g.q.deadline = g.q.started - 1; r.setGame(g);
    assert.equal((await r.b.state()).quizlive.phase, 'reveal', 'time is up: closed by the next poll');
    assert.deepEqual((await r.a.state()).quizlive.reveal.answers, {}, 'nobody answered');
    assert.equal((await ans(r, 1, 0)).status, 409);
    g = r.game(); g.next_at = 0; r.setGame(g);
    const Q = (await r.c.state()).quizlive;
    assert.equal(Q.phase, 'question'); assert.equal(Q.n, 2); assert.equal(Q.q.text, 'Capital of Italy?'); assert.equal(Q.reveal, null);
    assert.equal((await r.a.post({ action: 'next' })).json.quizlive.phase, 'reveal');
    assert.equal((await r.a.post({ action: 'next' })).json.quizlive.n, 3, 'next skips the wait');
});

test('the last question ends the match with a ranking; scores go to the winners once; play again resets; new questions go back to the lobby', async () => {
    const r = await room({ scores: true, time: 10 });
    await r.a.post({ action: 'start' });
    for (let i = 0; i < 3; i++) {
        const right = cur(r).r;
        await ans(r, 1, right);                                                       // P1 always right
        await ans(r, 2, (right + 1) % cur(r).o.length);                               // P2 always wrong
        await r.a.post({ action: 'next' });
    }
    const Q = (await r.a.state()).quizlive;
    assert.equal(Q.status, 'ended');
    assert.deepEqual(Q.result.winners, [r.id.P1]); assert.equal(Q.result.ranking[0][0], r.id.P1); assert.equal(Q.result.ranking[1][1], 0);
    assert.equal(Q.result.reason, 'finished'); assert.equal(Q.q, null);
    const sc = (s, n) => s.players.find((p) => p.name === n).score;
    const s = await r.a.state();
    assert.equal(sc(s, 'P1'), 1); assert.equal(sc(s, 'P2'), 0);
    await r.a.state(); await r.b.state();
    assert.equal(sc(await r.a.state(), 'P1'), 1, 'awarded only once');
    assert.equal((await r.a.post({ action: 'start' })).status, 200, 'play again with the same questions');
    const again = (await r.a.state()).quizlive;
    assert.equal(again.n, 1); assert.deepEqual(again.board.map((b) => b.points), [0, 0]); assert.equal(again.match, Q.match + 1);
    await r.a.post({ action: 'end' });
    assert.equal((await r.a.post({ action: 'set_questions', questions: [QS[2]] })).json.quizlive.status, 'lobby');
});

test('the host can end the match; a player cannot; starting twice is refused; settings are the host\'s', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    assert.equal((await r.a.post({ action: 'start' })).status, 409);
    assert.equal((await r.a.post({ action: 'set_questions', questions: QS })).status, 409, 'not during a match');
    assert.equal((await r.b.post({ action: 'end' })).status, 403);
    assert.equal((await r.b.post({ action: 'settings', settings: { time: 10 } })).status, 403);
    const s = (await r.a.post({ action: 'end' })).json.quizlive;
    assert.equal(s.status, 'ended'); assert.equal(s.result.reason, 'host_ended'); assert.deepEqual(s.result.winners, []);
    assert.equal((await r.a.post({ action: 'end' })).status, 409);
    assert.equal((await r.a.post({ action: 'settings', settings: { time: 10, scores: true } })).json.settings.time, 10);
});

test('a player who leaves drops out of the match; when nobody is left the match ends', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    await ans(r, 1, 1);
    await r.c.post({ action: 'player_remove', player_id: r.id.P2 });
    let Q = (await r.a.state()).quizlive;
    assert.equal(Q.phase, 'reveal', 'P1 was the only one left to answer: the question closed');
    assert.deepEqual(Q.order, [r.id.P1]);
    await r.b.post({ action: 'player_remove', player_id: r.id.P1 });
    Q = (await r.a.state()).quizlive;
    assert.equal(Q.status, 'ended'); assert.equal(Q.result.reason, 'nobody_left');
});

test('the admin LIVE view has the right answer and what everybody chose, nobody else gets it', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    const right = cur(r).r;
    assert.equal((await ans(r, 1, right)).status, 200);
    const admin = await makeAdmin(site, 'quizlive_admin');
    const P = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code).quizlive;
    assert.equal(P.q.r, right); assert.deepEqual(P.answers, { [r.id.P1]: right });
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /quizliveCard\(room, title\)\)/);
    assert.equal((await r.b.c.get('/api/spia.php?action=live')).status, 400);
});

test('rate limit: too many question saves from one address are refused with 429', async () => {
    const r = await room();
    site.db('DELETE FROM rate_limits');
    let last = 0;
    for (let i = 0; i < 62; i++) { last = (await r.a.post({ action: 'set_questions', questions: QS })).status; if (last === 429) break; }
    assert.equal(last, 429);
    site.db('DELETE FROM rate_limits');
});

// ---------------- the browser side ----------------
const load = () => {
    const win = {};
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'quizlive', 'game.js'), 'utf8'), { window: win });
    const G = win.QuizliveGame;
    const plain = (x) => JSON.parse(JSON.stringify(x));   // the vm has its own Array/Object: compare plain copies
    return { parseSet: (t) => plain(G.parseSet(t)), formatSet: (x) => G.formatSet(x) };
};

test('the set text: parse and format round-trip, every mistake is reported with its question number', () => {
    const Q = load();
    const text = 'Two plus two?\n3\n*4\n5\n\nSky?\n*Blue\n\\*Green';
    const p = Q.parseSet(text);
    assert.equal(p.error, null);
    assert.deepEqual(p.set, [{ q: 'Two plus two?', o: ['3', '4', '5'], r: 1 }, { q: 'Sky?', o: ['Blue', '*Green'], r: 0 }]);
    assert.deepEqual(Q.parseSet(Q.formatSet(p.set)).set, p.set, 'round trip keeps an option that starts with an asterisk');
    assert.equal(Q.parseSet('  \n\n ').error.why, 'empty');
    assert.deepEqual(Q.parseSet('a\n*b\nc\n\nq\nx\ny').error, { block: 2, why: 'bad' }, 'no right answer in question 2');
    assert.equal(Q.parseSet('q\n*a\n*b').error.block, 1, 'two right answers');
    assert.equal(Q.parseSet('q\n*a').error.block, 1, 'one option only');
    assert.equal(Q.parseSet('q\n*a\nb\nc\nd\ne').error.block, 1, 'five options');
    assert.equal(Q.parseSet('q\n*a\nA').error.block, 1, 'same option twice');
    assert.equal(Q.parseSet(Array.from({ length: 31 }, () => 'q\n*a\nb').join('\n\n')).error.why, 'too_many');
    assert.deepEqual(Q.parseSet('q\r\n*a\r\nb\r\n').set, [{ q: 'q', o: ['a', 'b'], r: 0 }], 'Windows line ends');
});

test('the sample file is a valid set in both languages (2-4 distinct options, a right index)', () => {
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'quizlive-q.json'), 'utf8'));
    const Q = load();
    for (const l of ['it', 'en']) {
        assert.equal(all[l].length, 10);
        assert.equal(Q.parseSet(Q.formatSet(all[l])).error, null, l);
        assert.deepEqual(Q.parseSet(Q.formatSet(all[l])).set, all[l], l);
    }
});

test('translations: the five languages have the same keys and placeholders, every key the game and the app use exists', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'quizlive', 'texts.js'), 'utf8'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    assert.ok(keys.length > 60);
    for (const l of ['it', 'es', 'fr', 'de']) assert.deepEqual(Object.keys(dict[l]).sort(), keys.slice().sort(), l);
    const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const k of keys) for (const l of ['it', 'es', 'fr', 'de']) { assert.ok(dict[l][k].trim() && dict.en[k].trim(), k); assert.equal(ph(dict[l][k]), ph(dict.en[k]), `${l} ${k} placeholders`); }
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'quizlive', 'game.js'), 'utf8');
    for (const m of js.matchAll(/'(ql_[a-z_0-9]+)'/g)) if (!m[1].endsWith('_')) assert.ok(keys.includes(m[1]), 'game.js uses an unknown key ' + m[1]);
    for (const k of ['ql_reason_finished', 'ql_reason_host_ended', 'ql_reason_nobody_left']) assert.ok(keys.includes(k));
    for (const m of fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8').matchAll(/(?:title|tagline|note|need): '(ql_\w+)'/g)) assert.ok(keys.includes(m[1]), m[1]);
    for (const t of ['ql_basics', 'ql_screen', 'ql_scoring', 'ql_host', 'ql_settings']) assert.ok(keys.includes(`help_${t}_t`) && keys.includes(`help_${t}`), t);
    for (const n of [1, 2, 3]) assert.ok(keys.includes(`intro_ql_${n}_t`) && keys.includes(`intro_ql_${n}`));
    for (const c of ['need_players_quizlive', 'no_questions', 'bad_questions', 'already_answered', 'bad_choice']) assert.ok(keys.includes('err_' + c), c);
});

test('the page is served with its files and no inline script, and it is listed in the games and the sitemap', async () => {
    const html = await (await fetch(`${site.base}/pages/quizlive.html`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    assert.match(html, /data-game="quizlive"/);
    for (const f of ['/js/quizlive/game.js', '/js/quizlive/texts.js', '/js/vendor/qrcode.js', '/css/quizlive.css', '/assets/quizlive/icon.svg', '/assets/quizlive/manifest.json']) assert.equal((await fetch(site.base + f)).status, 200, f);
    const games = await (await fetch(`${site.base}/pages/giochi.php`)).text();
    const map = await (await fetch(`${site.base}/sitemap.php`)).text();
    assert.ok(games.includes('quizlive.html') && map.includes('pages/quizlive.html'));
    assert.equal((await fetch(`${site.base}/lib/quizlive-q.json`)).status, 404, 'the sample file is not under the web root');
});
