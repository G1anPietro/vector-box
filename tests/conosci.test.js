// tests/conosci.test.js — How well do you know me?: the questions, the whole flow on the server (no leaks, limits, deletion, 30 days), the page
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');

const PUB = path.join(__dirname, '..', 'public');
const Q = JSON.parse(fs.readFileSync(path.join(PUB, 'assets/conosci/domande.json'), 'utf8')), K = require('../public/js/conosci.js');
const IDS = Object.keys(Q), LANGS = ['it', 'en', 'es', 'fr', 'de'], API = '/api/conosci.php';
const TEN = IDS.slice(0, 10).map((id, i) => [id, i % 4]);

let site;
test.before(async () => { site = await startSite(); await fetch(site.base + API); });   // the first request makes the database
test.after(() => site.stop());
test.beforeEach(() => { site.db('DELETE FROM rate_limits'); });
const person = () => new Client(site).init();
const create = async (c, extra) => c.post(API, { action: 'create', name: 'Anna', answers: TEN, ...extra });

test('questions: sixty, a question and four answers in each of the five languages, nothing private', () => {
    assert.ok(IDS.length >= 60);
    for (const id of IDS) {
        assert.match(id, /^[a-z]+$/);
        for (const l of LANGS) {
            assert.equal(Q[id][l].length, 5, id + ' ' + l);
            assert.equal(new Set(Q[id][l]).size, 5, id + ' ' + l);
            for (const t of Q[id][l]) assert.ok(t.length > 1 && t.length <= 60 && !/[<>]/.test(t), `${id} ${l}: ${t}`);
        }
    }
    // the classic "security questions", health, faith, politics, love life, addresses
    const all = IDS.map((id) => Q[id].en.join(' ')).join(' ');
    assert.ok(!/password|maiden|first (school|pet|car)|mother|address|street you|born|vote|church|god|sex|boyfriend|girlfriend|doctor|medicine|weight|salary/i.test(all));
});

test('rules of the page: a question put aside comes back last; damaged or expired data on the device is dropped', () => {
    const d = K.deck(IDS), ten = d.list.slice(0, 10), old = ten[3];
    d.skip(3);
    assert.deepEqual(d.list.slice(0, 10).map((x, i) => (i === 3 ? old : x)), ten, 'only that one changes');
    assert.notEqual(d.list[3], old);
    assert.equal(d.list.at(-1), old);
    assert.equal(new Set(d.list).size, IDS.length);
    const id = 'a'.repeat(22), p = { until: 200, right: [], answers: [], questions: [] };
    for (const bad of ['', '{', '7', 'null', '{"mine":{"id":"x","token":1}}']) assert.deepEqual(K.saved(bad, 100), { mine: null, played: {} }, bad);
    assert.deepEqual(Object.keys(K.saved(JSON.stringify({ played: { [id]: p, zz: p } }), 100).played), [id]);
    assert.deepEqual(K.saved(JSON.stringify({ played: { [id]: p } }), 300).played, {});
});

test('the whole flow: create, open, play, results; the answers leave only after the friend has given theirs', async () => {
    const anna = await person(), bob = await person(), eve = await person();
    const made = (await create(anna)).json;
    assert.match(made.id, /^[\w-]{22}$/); assert.match(made.token, /^[\w-]{22}$/);
    assert.ok(Math.abs(made.expires_at - Date.now() / 1000 - 30 * 86400) < 60);

    const open = await bob.get(`${API}?id=${made.id}`);
    assert.deepEqual(Object.keys(open.json).sort(), ['expires_at', 'name', 'questions', 'success']);
    assert.deepEqual(open.json.questions, TEN.map((a) => a[0]));
    assert.equal(open.json.name, 'Anna');
    assert.match(open.headers.get('cache-control'), /no-store/);

    // incomplete answers: refused, without a hint of the right ones, and nothing is counted
    for (const answers of [undefined, [], [0, 1], Array(11).fill(0), Array(10).fill('0'), Array(10).fill(null), { 0: 0 }, Array(10).fill(-1), Array(10).fill(99)]) {
        const r = await bob.post(API, { action: 'play', id: made.id, name: 'Bob', answers });
        assert.equal(r.status, 400, JSON.stringify(answers)); assert.ok(!('right' in r.json) && !('score' in r.json));
    }
    const right = TEN.map((a) => a[1]), mine = right.map((n, i) => (i < 7 ? n : (n + 1) % 4));
    const played = (await bob.post(API, { action: 'play', id: made.id, name: '  Bob‮  ', answers: mine })).json;
    assert.deepEqual([played.score, played.right], [7, right]);
    assert.ok(!('plays' in played), 'the others are not shown to a friend');
    const twice = await eve.post(API, { action: 'play', id: made.id, name: 'BOB', answers: right });
    assert.deepEqual([twice.status, twice.json.code, 'right' in twice.json], [409, 'name_taken', false]);
    assert.equal((await eve.post(API, { action: 'play', id: made.id, name: '<b>Eve</b>', answers: right })).json.score, 10);

    const res = (await anna.post(API, { action: 'results', id: made.id, token: made.token })).json;
    assert.deepEqual(res.plays.map((p) => [p.name, p.score]), [['<b>Eve</b>', 10], ['Bob', 7]]);
    assert.deepEqual(res.answers, TEN);
    // only the owner's phone: a wrong or missing token looks like a quiz that is gone, also for deleting
    for (const token of [undefined, '', 'x', made.id, [made.token], null]) for (const action of ['results', 'delete']) assert.equal((await bob.post(API, { action, id: made.id, token })).status, 404, action);
    const row = site.db('SELECT * FROM conosci_quizzes WHERE id = ?', [made.id])[0];
    assert.ok(!JSON.stringify(row).includes(made.token), 'the token is not in the database');
    assert.ok(!/ip|address|user/i.test(Object.keys({ ...row, ...site.db('SELECT * FROM conosci_plays')[0] }).join()), 'nothing about who');
});

test('create and play: names, questions, CSRF and unknown actions', async () => {
    const c = await person();
    for (const name of ['', '   ', '​​', null, 5, ['a'], 'x'.repeat(300)]) assert.equal((await create(c, { name })).json.code, 'bad_name', JSON.stringify(name));
    const bad = [null, 'x', [], TEN.slice(1), [...TEN, ['doccia', 0]], [...TEN.slice(1), TEN[1]], [...TEN.slice(1), ['nope', 0]], [...TEN.slice(1), ['bordo', 4]], [...TEN.slice(1), ['bordo', -1]], [...TEN.slice(1), ['bordo', '0']], [...TEN.slice(1), 'bordo'], [...TEN.slice(1), 5]];
    for (const answers of bad) assert.equal((await create(c, { answers })).json.code, 'bad_input', JSON.stringify(answers));
    assert.equal((await create(c, { name: 'n'.repeat(60) })).status, 200);
    assert.equal(site.db('SELECT MAX(LENGTH(name)) n FROM conosci_quizzes')[0].n, 24);
    assert.equal((await c.post(API, { action: 'create', name: 'A', answers: TEN }, { csrf: false })).status, 403);
    assert.equal((await c.post(API, { action: 'play', id: 'x', name: 'A', answers: [] }, { csrf: false })).status, 403);
    assert.equal((await c.post(API, { action: 'boh' })).json.code, 'bad_action');
    for (const id of ['', 'x', 'a'.repeat(22), "' OR 1=1 --"]) assert.equal((await c.get(`${API}?id=${encodeURIComponent(id)}`)).status, 404);
    assert.equal((await c.get(API + '?id[]=a')).status, 404);
});

test('limits: a hundred people for each quiz, quizzes and answers per address', async () => {
    const c = await person(), made = (await create(c)).json;
    for (let i = 0; i < 100; i++) site.db('INSERT INTO conosci_plays (quiz_id, name, name_key, score, created_at) VALUES (?, ?, ?, 1, 1)', [made.id, 'p' + i, 'p' + i]);
    assert.equal((await c.post(API, { action: 'play', id: made.id, name: 'late', answers: Array(10).fill(0) })).json.code, 'full');
    let last;
    for (let i = 0; i < 21; i++) last = await create(c);
    assert.equal(last.status, 429);
    for (let i = 0; i < 61; i++) last = await c.post(API, { action: 'play', id: 'x', name: 'x', answers: [] });
    assert.equal(last.status, 429);
});

test('the end: the owner deletes everything; after 30 days it is refused at once and then cleaned', async () => {
    const c = await person(), a = (await create(c)).json, b = (await create(c)).json, young = (await create(c)).json;
    const play = (id, name) => c.post(API, { action: 'play', id, name, answers: Array(10).fill(0) });
    for (const q of [a, b, young]) assert.equal((await play(q.id, 'Zoe')).status, 200);
    assert.equal((await c.post(API, { action: 'delete', id: a.id, token: a.token })).json.success, true);
    const count = (id) => [site.db('SELECT COUNT(*) n FROM conosci_quizzes WHERE id = ?', [id])[0].n, site.db('SELECT COUNT(*) n FROM conosci_plays WHERE quiz_id = ?', [id])[0].n];
    assert.deepEqual(count(a.id), [0, 0]);
    assert.equal((await c.get(`${API}?id=${a.id}`)).json.code, 'gone');
    assert.equal((await play(a.id, 'Max')).json.code, 'gone');

    const age = (id, days) => site.db('UPDATE conosci_quizzes SET created_at = ? WHERE id = ?', [Math.floor(Date.now() / 1000) - days * 86400, id]);
    age(b.id, 30); age(young.id, 29);
    assert.equal((await c.get(`${API}?id=${b.id}`)).status, 404, 'refused also before the daily clean-up');
    assert.equal((await play(b.id, 'Max')).status, 404);
    assert.equal((await c.post(API, { action: 'results', id: b.id, token: b.token })).status, 404);
    execFileSync('php', [path.join(site.root, 'public/api/retention.php')]);
    assert.deepEqual(count(b.id), [0, 0]);
    assert.deepEqual(count(young.id), [1, 1]);
});

test('listed, in the sitemap, on the privacy page in both languages with the real number of days', async () => {
    const get = async (u) => (await fetch(site.base + u)).text();
    for (const f of ['/pages/conosci.html', '/js/conosci.js', '/css/conosci.css', '/assets/conosci/icon.svg', '/assets/conosci/domande.json']) assert.equal((await fetch(site.base + f)).status, 200, f);
    assert.match(await get('/pages/giochi.php'), /conosci\.html/);
    assert.match(await get('/sitemap.php'), /pages\/conosci\.html/);
    assert.match(fs.readFileSync(path.join(PUB, 'pages/giochi.php'), 'utf8'), /'conosci' => 'talk'/);
    assert.match(await get('/pages/privacy.php?lang=it'), /Quanto mi conosci\?<\/strong>[^\n]*30 giorni/);
    assert.match(await get('/pages/privacy.php?lang=en'), /How well do you know me\?<\/strong>[^\n]*30 days/);
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('in the browser: a quiz made in Italian, played in French with a name that is HTML, seen and deleted by its owner', { skip: !pw && 'Playwright missing' }, async () => {
    const b = await pw.chromium.launch(), errors = [];
    try {
        const phone = async (lang) => { const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, locale: lang })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); return p; };
        const a = await phone('it-IT');
        await a.goto(site.base + '/pages/conosci.html?lang=it');
        await a.click('#kn-go');
        assert.match(await a.textContent('#kn-err'), /nome/);
        await a.fill('#kn-name', 'Anna'); await a.keyboard.press('Enter');
        const first = await a.textContent('#kn-q');
        await a.click('#kn-other');
        assert.notEqual(await a.textContent('#kn-q'), first);
        await a.click('#kn-options button >> nth=3');
        await a.click('#kn-prev');
        assert.equal(await a.locator('#kn-options button[aria-pressed="true"]').count(), 1);
        for (let i = 0; i < 10; i++) { assert.match(await a.textContent('#kn-step'), new RegExp(`Domanda ${i + 1} di 10`)); await a.click('#kn-options button >> nth=0'); }
        await a.waitForSelector('#kn-mine:not([hidden])');
        const link = await a.inputValue('#kn-link');
        assert.match(link, /conosci\.html#[\w-]{22}$/);

        const f = await phone('fr-FR'), wire = [];
        f.on('response', async (r) => { if (r.url().includes('conosci.php') && r.request().method() === 'GET') wire.push(await r.text()); });
        await f.goto(link);
        await f.waitForSelector('#kn-start:not([hidden])');
        assert.match(await f.textContent('#kn-lead'), /^Anna/);
        await f.fill('#kn-name', '<img src=x>'); await f.click('#kn-go');
        const french = await f.textContent('#kn-q');
        assert.ok(IDS.some((id) => Q[id].fr[0] === french), 'the question is in French: ' + french);
        for (let i = 0; i < 10; i++) await f.click(`#kn-options button >> nth=${i < 6 ? 0 : 1}`);
        await f.waitForSelector('#kn-end:not([hidden])');
        assert.match(await f.textContent('#kn-score'), /^6\D+10$/);
        assert.equal(await f.locator('#kn-how .ok').count(), 6);
        assert.equal(await f.locator('#kn-how .no').count(), 4);
        assert.ok(wire.length === 1 && !/right|answers|token/.test(wire[0]), 'what a friend receives first: ' + wire);
        await f.reload();
        await f.waitForSelector('#kn-end:not([hidden])');   // already played: the result, not a second try

        await a.click('#kn-refresh');
        await a.waitForSelector('#kn-plays li');
        assert.equal(await a.textContent('#kn-plays li'), '<img src=x>6/10');
        assert.equal(await a.locator('#kn-plays [translate="no"]').count(), 1);
        await a.reload();
        await a.waitForSelector('#kn-plays li');
        a.on('dialog', (d) => d.accept());
        await a.click('#kn-del');
        await a.waitForSelector('#kn-start:not([hidden])');
        const late = await phone('en-US');
        await late.goto(link);
        await late.waitForFunction(() => /gone/.test(document.getElementById('kn-err').textContent));
        assert.match(await late.textContent('#kn-lead'), /^Ten silly questions/);
        assert.equal(await late.textContent('#kn-go'), 'Start');
        for (const p of [a, f, late]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(errors, []);
    } finally { await b.close(); }
});
