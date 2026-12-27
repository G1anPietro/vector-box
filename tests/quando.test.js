// tests/quando.test.js — When do we meet?: the best day, the server (answers, secrets, two at once, limits, deletion, 30 days), the page with two phones
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');
const Q = require('../public/js/quando.js');

const API = '/api/quando.php';
let site;
test.before(async () => { site = await startSite(); await fetch(site.base + API); });   // the first request makes the database
test.after(() => site.stop());
test.beforeEach(() => { site.db('DELETE FROM rate_limits'); });
const person = () => new Client(site).init();
const inDays = (n) => { const d = new Date(); return Q.iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)); };
const DAYS = [3, 4, 5].map(inDays);
const create = async (c, extra) => c.post(API, { action: 'create', title: 'Dinner', days: DAYS, parts: false, ...extra });
const answer = (c, id, name, a, extra) => c.post(API, { action: 'answer', id, name, a, ...extra });

test('the best day: who can, then maybe, then fewer no, then the first; days gone by only if there is nothing else', () => {
    const days = ['2027-01-04', '2027-01-05', '2027-01-06'], P = (...a) => a.map((x, i) => ({ name: 'p' + i, a: x }));
    const order = (people, today = '2027-01-01', per = 1) => Q.best(days, per, people, today).map((s) => s.i);
    assert.deepEqual(order(P('123', '231', '312')), [0, 1, 2], 'all level: in order');
    assert.deepEqual(order(P('011', '021')), [2, 1, 0]);
    assert.deepEqual(order(P('102', '010')), [0, 1, 2]);
    assert.deepEqual(order(P('313', '011')), [1, 2, 0]);
    assert.deepEqual(order(P('110', '130')), [0, 1, 2], 'fewer no');
    assert.deepEqual(order(P('111'), '2027-01-05'), [1, 2]);
    assert.deepEqual(order(P('111'), '2028-01-01'), [0, 1, 2]);
    assert.deepEqual(order(P('000000010'), '2027-01-01', 3)[0], 7);
    assert.deepEqual(Q.best(days, 1, P('102', '130'), '')[0].who, [[], ['p0', 'p1'], [], []]);
    assert.equal(Q.iso(Q.dateOf('2027-03-28')), '2027-03-28');
    assert.deepEqual(Q.month(2027, 1).slice(0, 2), ['2027-02-01', '2027-02-02'], 'February 2027 starts on a Monday');
    assert.equal(Q.month(2028, 1).filter(Boolean).length, 29);
    assert.equal(Q.month(2027, 7).indexOf('2027-08-01'), 6);
});

test('the server: create, answer, change with the secret, two people at once; no secret is ever shown', async () => {
    const a = await person(), b = await person(), g = (await create(a, { days: [...DAYS].reverse(), title: ' <b>Dinner</b>‮ ' })).json;
    assert.deepEqual([g.title, g.days, g.parts, g.people], ['<b>Dinner</b>', DAYS, false, []]);
    assert.match(g.token, /^[\w-]{22}$/);
    const [x, y] = (await Promise.all([answer(a, g.id, 'Ale', '123'), answer(b, g.id, 'Bea', '110')])).map((r) => r.json);
    assert.match(x.secret, /^[\w-]{22}$/); assert.notEqual(x.person, y.person);
    const seen = await b.get(`${API}?id=${g.id}`);
    assert.deepEqual(seen.json.people.map((p) => [p.name, p.a]).sort(), [['Ale', '123'], ['Bea', '110']]);
    assert.ok(!/secret|token|hash/.test(JSON.stringify(seen.json)));
    assert.match(seen.headers.get('cache-control'), /no-store/);
    for (const secret of [undefined, '', y.secret, g.token, [x.secret]]) assert.equal((await answer(b, g.id, 'Ale', '333', { person: x.person, secret })).status, 404);
    const r = (await answer(a, g.id, 'Alessia', '333', { person: x.person, secret: x.secret })).json;
    assert.deepEqual(r.people.find((p) => p.id === x.person), { id: x.person, name: 'Alessia', a: '333' });
    assert.ok(!('secret' in r) && r.people.length === 2);
    assert.equal((await answer(a, g.id, 'BEA', '111', { person: x.person, secret: x.secret })).json.code, 'name_taken');
    assert.equal((await answer(b, g.id, 'alessia', '111')).json.code, 'name_taken');
    const twins = await Promise.all([answer(a, g.id, 'Zoe', '111'), answer(b, g.id, 'Zoe', '222')]);
    assert.deepEqual(twins.map((t) => t.status).sort(), [200, 409]);
    // who made it takes a person off; that phone is told, and can answer again
    for (const token of [undefined, x.secret, null]) assert.equal((await b.post(API, { action: 'off', id: g.id, token, person: y.person })).status, 404);
    assert.equal((await a.post(API, { action: 'off', id: g.id, token: g.token, person: y.person })).json.people.length, 2);
    assert.equal((await answer(b, g.id, 'Bea', '111', { person: y.person, secret: y.secret })).json.code, 'taken_off');
    assert.equal((await answer(b, g.id, 'Bea', '111')).status, 200);
    // the key of a person works only on their own page
    const other = (await create(a)).json;
    assert.equal((await answer(a, other.id, 'Ale', '111', { person: x.person, secret: x.secret })).json.code, 'taken_off');
});

test('wrong input: days, names, answers, codes, CSRF', async () => {
    const c = await person(), g = (await create(c)).json, p = (await create(c, { parts: true })).json;
    for (const days of [[], null, 'x', ['x'], [5], [[DAYS[0]]], [DAYS[0], DAYS[0]], ['2027-02-30'], [inDays(-3)], [inDays(500)], [DAYS[0] + '\n'], ["2027-1-5"], Array.from({ length: 32 }, (_, i) => inDays(i + 1))]) assert.equal((await create(c, { days })).json.code, 'bad_days', JSON.stringify(days));
    assert.equal((await create(c, { days: Array.from({ length: 31 }, (_, i) => inDays(i + 1)) })).status, 200);
    for (const title of ['', ' ', null, ['x'], 'x'.repeat(300)]) assert.equal((await create(c, { title })).json.code, 'bad_name');
    for (const a of ['', '11', '1111', '114', 'abc', '11 ', '111\n', null, 111, ['1', '1', '1']]) assert.equal((await answer(c, g.id, 'Ale', a)).json.code, 'bad_input', JSON.stringify(a));
    assert.equal((await answer(c, p.id, 'Ale', '111')).json.code, 'bad_input');
    assert.equal((await answer(c, p.id, 'Ale', '111222333')).status, 200);
    for (const name of ['', ' ', null, 7]) assert.equal((await answer(c, g.id, name, '111')).json.code, 'bad_name');
    for (const bad of ['', 'x', 'a'.repeat(22), "' OR 1=1 --"]) { assert.equal((await c.get(`${API}?id=${encodeURIComponent(bad)}`)).status, 404); assert.equal((await answer(c, bad, 'Ale', '111')).status, 404); }
    assert.equal((await c.get(API + '?id[]=a')).status, 404);
    assert.equal((await c.post(API, { action: 'nope', id: g.id })).json.code, 'bad_action');
    for (const action of ['create', 'answer', 'off', 'delete']) assert.equal((await c.post(API, { action, id: g.id, token: g.token }, { csrf: false })).status, 403, action);
    assert.deepEqual((await c.get(`${API}?id=${g.id}`)).json.people, []);
});

test('limits: sixty people, pages and answers for each address', async () => {
    const c = await person(), g = (await create(c)).json;
    for (let i = 0; i < 60; i++) site.db("INSERT INTO quando_people (poll_id, name, name_key, a, secret_hash) VALUES (?, ?, ?, '111', '')", [g.id, 'p' + i, 'p' + i]);
    assert.equal((await answer(c, g.id, 'late', '111')).json.code, 'full');
    let last;
    for (let i = 0; i < 21; i++) last = await create(c);
    assert.equal(last.status, 429);
    for (let i = 0; i < 301; i++) last = await answer(c, 'x', 'x', '1');
    assert.equal(last.status, 429);
});

test('the end: only who made it deletes it; thirty days after the last day it is refused at once and then cleaned', async () => {
    const a = await person(), b = await person(), g = (await create(a)).json, old = (await create(a)).json, young = (await create(a)).json;
    for (const x of [g, old, young]) assert.equal((await answer(b, x.id, 'Bea', '111')).status, 200);
    for (const token of [undefined, old.token, [g.token]]) assert.equal((await b.post(API, { action: 'delete', id: g.id, token })).status, 404);
    assert.equal((await a.post(API, { action: 'delete', id: g.id, token: g.token })).json.success, true);
    const count = (x) => [site.db('SELECT COUNT(*) n FROM quando_polls WHERE id = ?', [x.id])[0].n, site.db('SELECT COUNT(*) n FROM quando_people WHERE poll_id = ?', [x.id])[0].n];
    assert.deepEqual(count(g), [0, 0]);
    assert.equal((await b.get(`${API}?id=${g.id}`)).json.code, 'gone');
    const last = (x, days) => site.db('UPDATE quando_polls SET last_day = ? WHERE id = ?', [inDays(-days), x.id]);
    last(old, 32); last(young, 29);
    assert.equal((await answer(a, old.id, 'Ale', '111')).status, 404, 'refused also before the daily clean-up');
    assert.equal((await answer(a, young.id, 'Ale', '111')).status, 200);
    execFileSync('php', [path.join(site.root, 'public/api/retention.php')]);
    assert.deepEqual([count(old), count(young)], [[0, 0], [1, 2]]);
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('in the browser: a page made in Italian, answered in German, changed later, taken off, deleted', { skip: !pw && 'Playwright missing' }, async () => {
    const b = await pw.chromium.launch(), errors = [];
    try {
        const phone = async (lang) => { const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, locale: lang })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept()); return p; };
        const flat = async (p, sel) => (await p.textContent(sel)).replace(/\s+/g, ' ').trim();
        const err = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('qd-err').textContent), re.source, { timeout: 8000 });
        const again = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        const a = await phone('it-IT');
        await a.goto(site.base + '/pages/quando.html?lang=it');
        await a.click('#qd-start [type="submit"]'); await err(a, /per che cosa/);
        await a.fill('#qd-title', 'Cena <i>di classe</i>');
        await a.click('#qd-start [type="submit"]'); await err(a, /almeno un giorno/);
        await a.click('#qd-next');
        for (const n of [4, 9, 14]) await a.click(`#qd-days button >> nth=${n}`);
        await a.click('#qd-days button >> nth=20'); await a.click('#qd-days button >> nth=20');
        assert.match(await a.textContent('#qd-count'), /^3 giorni scelti/);
        await a.click('#qd-start [type="submit"]');
        await a.waitForSelector('#qd-poll:not([hidden])');
        assert.equal(await a.textContent('#qd-name'), 'Cena <i>di classe</i>');
        assert.match(await a.textContent('#qd-empty'), /nessuna risposta/);
        const link = await a.inputValue('#qd-link');
        assert.match(link, /quando\.html#[\w-]{22}$/);

        const g = await phone('de-DE');
        await g.goto(link);
        await g.waitForSelector('#qd-slots fieldset');
        assert.equal(await g.locator('#qd-slots [aria-pressed="true"]').count(), 0, 'nothing chosen at the start');
        assert.equal(await g.isVisible('#qd-owner'), false);
        await g.click('#qd-send'); assert.ok((await g.textContent('#qd-err')).length > 5);
        await g.fill('#qd-who', '<img src=x>');
        await g.click('#qd-send'); assert.ok((await g.textContent('#qd-err')).length > 5);
        await g.click('#qd-slots fieldset:nth-child(2) .qd-a1');
        await g.click('#qd-rest');
        assert.equal(await g.locator('#qd-slots .qd-a3[aria-pressed="true"]').count(), 2);
        // the first phone is writing its own answers while the other sends: they are not lost, and both arrive
        await a.fill('#qd-who', 'Ale'); await a.click('#qd-slots fieldset:nth-child(3) .qd-a1'); await a.click('#qd-slots fieldset:nth-child(2) .qd-a2');
        await g.click('#qd-send');
        await g.waitForSelector('#qd-leaf:not([hidden])');
        await again(a);
        await a.waitForSelector('#qd-leaf:not([hidden])');
        assert.deepEqual([await a.inputValue('#qd-who'), await a.locator('#qd-slots [aria-pressed="true"]').count()], ['Ale', 2]);
        await a.click('#qd-send');
        await a.waitForFunction(() => /Salvato/.test(document.getElementById('qd-said').textContent));
        assert.equal(await a.textContent('#qd-leaf-day'), '10');
        assert.match(await flat(a, '#qd-leaf-who'), /^Possono 1 su 2Forse: Ale$/);
        await a.click('#qd-answers summary');
        assert.match(await flat(a, '#qd-all li:nth-child(3)'), /Possono: Ale ?Non possono: <img src=x>$/);

        // the same phone, later: the answers are there and can be changed
        await a.reload();
        await a.waitForSelector('#qd-slots fieldset');
        assert.deepEqual([await a.inputValue('#qd-who'), await a.textContent('#qd-send')], ['Ale', 'Salva le modifiche']);
        await a.click('#qd-slots fieldset:nth-child(2) .qd-a1'); await a.click('#qd-send');
        await a.waitForFunction(() => /Possono tutti/.test(document.getElementById('qd-leaf-who').textContent));
        const taken = await phone('en-US');
        await taken.goto(link); await taken.waitForSelector('#qd-slots fieldset');
        await taken.fill('#qd-who', 'ALE'); await taken.click('#qd-slots .qd-a1 >> nth=0'); await taken.click('#qd-send'); await err(taken, /already answered/);

        // taken off by who made it; the other phone sends again and is back
        await again(a);
        await a.click('#qd-people-box summary'); await a.click('#qd-people button >> nth=0');
        await a.waitForFunction(() => document.querySelectorAll('#qd-people li').length === 1);
        await g.click('#qd-slots fieldset:nth-child(1) .qd-a2'); await g.click('#qd-send');
        await g.waitForFunction(() => document.getElementById('qd-err').textContent.length > 5);
        await g.click('#qd-send');
        await g.waitForFunction(() => document.getElementById('qd-err').textContent === '' && document.getElementById('qd-said').textContent.length > 5);

        await a.click('#qd-del');
        await a.waitForSelector('#qd-start:not([hidden])');
        assert.equal(await a.locator('#qd-list li').count(), 0);
        await again(g);
        await g.waitForSelector('#qd-start:not([hidden])');
        const late = await phone('en-US');
        await late.goto(link); await err(late, /gone/);
        for (const p of [a, g, late, taken]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        // the parts of the day
        await late.fill('#qd-title', 'Party'); await late.click('#qd-next'); await late.click('#qd-days button >> nth=0'); await late.check('#qd-parts'); await late.click('#qd-start [type="submit"]');
        await late.waitForSelector('#qd-slots fieldset');
        assert.equal(await late.locator('#qd-slots .ar-bar').count(), 3);
        await late.fill('#qd-who', 'Zoe'); await late.click('#qd-slots .qd-a1 >> nth=2'); await late.click('#qd-send');
        await late.waitForSelector('#qd-leaf:not([hidden])');
        assert.match(await flat(late, '#qd-leaf-week'), / · evening$/);
        assert.deepEqual(errors, []);
    } finally { await b.close(); }
});
