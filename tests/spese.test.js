// tests/spese.test.js — Split the costs: the sums, the server (two phones at once, conflicts, limits, deletion, 180 days), the page with two phones
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');
const S = require('../public/js/spese.js'), L = require('../public/js/link.js');

const API = '/api/spese.php';
let site, n = 0;
test.before(async () => { site = await startSite(); await fetch(site.base + API); });   // the first request makes the database
test.after(() => site.stop());
test.beforeEach(() => { site.db('DELETE FROM rate_limits'); });
const person = () => new Client(site).init();
const id = () => String(++n).padStart(22, 'x');
const create = async (c, extra) => c.post(API, { action: 'create', name: 'Trip', currency: 'EUR', people: ['Ale', 'Bea', 'Carl'], ...extra });
const add = (c, g, item, action = 'add', more) => c.post(API, { action, id: g, item: { id: id(), what: 'Pizza', cents: 1000, by: 1, for: [1, 2, 3], ...item }, ...more });
const sum = (list) => list.reduce((t, x) => t + x, 0);

test('amounts: commas, points, thousands; letters, zero, minus and huge numbers are refused', () => {
    const ok = { '12': 1200, '12,5': 1250, '12.50': 1250, ' 12,50 € ': 1250, '€3': 300, '12,': 1200, ',5': 50, '0,01': 1, '0.10': 10, '1.234,56': 123456, '1,234.56': 123456, '1 234,5': 123450, "1'234.50": 123450, '1.234': 123400, '1,234': 123400, '1234567': null, '1000000': 100000000, '1.000.000,00': 100000000, '1234,5': 123450, '007': 700 };
    for (const [t, c] of Object.entries(ok)) assert.equal(S.cents(t), c, t);
    for (const t of ['', ' ', 'abc', '12a', '1e3', '0', '0,00', '-5', '+5', '1,2,3', '1.23.45', '12,345,6', '1,234,56', '1.2345', '0.500', '1.000.000,01', '9'.repeat(40), 'NaN', 'Infinity', '٣', '..', ',', '1..2', '5%', '<b>5</b>', '10/2']) assert.equal(S.cents(t), null, JSON.stringify(t));
});

test('splitting: the parts always add up to the total and differ by one cent at most', () => {
    for (const cents of [1, 2, 10, 100, 1000, 3333, 99999999, 100000000]) for (let k = 1; k <= 30; k++) {
        const parts = S.split({ id: id(), cents, for: Array.from({ length: k }, (_, i) => i + 1) }).map((x) => x[1]);
        assert.equal(sum(parts), cents); assert.ok(Math.max(...parts) - Math.min(...parts) <= 1 && parts.every(Number.isInteger));
    }
    const unlucky = new Set(Array.from({ length: 30 }, () => S.split({ id: id(), cents: 100, for: [1, 2, 3] }).find((x) => x[1] === 34)[0]));
    assert.equal(unlucky.size, 3, 'the odd cent is not always for the same person');
});

test('who owes whom: everything is settled, with few payments and none to oneself', () => {
    const bal = (o) => new Map(Object.entries(o).map(([p, c]) => [Number(p), c]));
    assert.deepEqual(S.settle(bal({ 1: -1250, 2: 1250 })), [[1, 2, 1250]]);
    assert.deepEqual(S.settle(bal({ 1: 0, 2: 0 })), []);
    assert.equal(S.settle(bal({ 1: -500, 2: -300, 3: 300, 4: 500 })).length, 2, 'exact pairs first');
    let seed = 7; const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
    for (let t = 0; t < 300; t++) {
        const people = Array.from({ length: 2 + rnd(29) }, (_, i) => [i + 1, 'p' + i]), items = [];
        for (let i = 0; i < 1 + rnd(20); i++) { const f = people.map((p) => p[0]).filter(() => rnd(2)); items.push({ id: id(), cents: 1 + rnd(100000), by: people[rnd(people.length)][0], for: f.length ? f : [1] }); }
        const b = S.balances(people, items);
        assert.equal(sum([...b.values()]), 0);
        const pays = S.settle(b);
        assert.ok(pays.length < people.length);
        for (const [from, to, c] of pays) { assert.ok(from !== to && c > 0); items.push({ id: id(), pay: true, cents: c, by: from, for: [to] }); }
        assert.ok([...S.balances(people, items).values()].every((c) => c === 0), 'after the payments everybody is even');
    }
});

test('the list on the phone: damaged data is dropped', () => {
    for (const bad of [null, '', '{', '7', 'null', '{}', '[null,{"id":"x"},3]']) assert.deepEqual(L.rows(bad), [], String(bad));
    assert.equal(L.rows(JSON.stringify([{ id: id() }])).length, 1);
});

test('the server: create, add, correct, remove; the secret leaves only at the creation', async () => {
    const a = await person(), b = await person(), g = (await create(a, { people: ['  Ale‮ ', '<b>Bea</b>', 'Carl'] })).json;
    assert.match(g.id, /^[\w-]{22}$/); assert.match(g.token, /^[\w-]{22}$/);
    assert.deepEqual(g.people, [[1, 'Ale'], [2, '<b>Bea</b>'], [3, 'Carl']]);
    const seen = await b.get(`${API}?id=${g.id}`);
    assert.ok(!/token/.test(JSON.stringify(seen.json)));
    assert.match(seen.headers.get('cache-control'), /no-store/);
    const x = id();
    let r = (await add(b, g.id, { id: x, for: [3, 1, 1] })).json;
    assert.deepEqual([r.items.length, r.items[0].for, r.items[0].pay, r.items[0].cents, r.rev], [1, [1, 3], false, 1000, 2]);
    r = (await add(b, g.id, { id: x, for: [1, 3] })).json;
    assert.deepEqual([r.items.length, r.rev], [1, 2], 'the same request twice counts once');
    assert.equal((await b.get(`${API}?id=${g.id}&rev=2`)).json.same, true);
    assert.equal((await b.get(`${API}?id=${g.id}&rev=1`)).json.items.length, 1);
    r = await add(a, g.id, { id: x, v: 1, cents: 999, what: 'Sushi' }, 'edit');
    assert.deepEqual([r.json.items[0].cents, r.json.items[0].what, r.json.items[0].v], [999, 'Sushi', 2]);
    for (const action of ['edit', 'remove']) for (const v of [1, undefined, '2', 3]) { r = await add(b, g.id, { id: x, v }, action); assert.deepEqual([r.status, r.json.code], [409, 'changed']); }
    assert.equal((await add(b, g.id, { id: x, v: 2 }, 'remove')).json.items.length, 0);
    assert.equal((await add(b, g.id, { id: x, v: 2 }, 'edit')).json.code, 'changed', 'removed meanwhile');
});

test('wrong input: nothing is written', async () => {
    const c = await person(), g = (await create(c)).json;
    for (const [extra, code] of [[{ name: '' }, 'bad_name'], [{ name: ['x'] }, 'bad_name'], [{ people: ['Ale'] }, 'bad_input'], [{ people: ['Ale', 'ALE'] }, 'name_taken'], [{ people: ['Ale', ''] }, 'bad_name'], [{ people: 'Ale' }, 'bad_input'], [{ people: Array.from({ length: 31 }, (_, i) => 'p' + i) }, 'bad_input'], [{ currency: 'JPY' }, 'bad_input'], [{ currency: null }, 'bad_input']]) assert.equal((await create(c, extra)).json.code, code, JSON.stringify(extra));
    for (const cents of [0, -1, 1.5, '1000', null, 100000001, 1e300, [5]]) assert.equal((await add(c, g.id, { cents })).json.code, 'bad_amount', String(cents));
    for (const bad of [{ for: [] }, { for: 1 }, { for: ['1'] }, { for: [[1]] }, { by: '1' }, { by: null }, { id: 'x' }, { id: null }]) assert.equal((await add(c, g.id, bad)).json.code, 'bad_input', JSON.stringify(bad));
    for (const bad of [{ for: [9] }, { by: 9 }]) assert.equal((await add(c, g.id, bad)).json.code, 'changed');
    for (const what of ['', ' ', null, 'x'.repeat(300)]) assert.equal((await add(c, g.id, { what })).json.code, 'bad_name');
    assert.equal((await add(c, g.id, {}, 'nope')).json.code, 'bad_action');
    assert.equal((await c.post(API, { action: 'add', id: g.id, item: 'x' })).status, 400);
    for (const bad of ['', 'x', 'a'.repeat(22), "' OR 1=1 --"]) { assert.equal((await c.get(`${API}?id=${encodeURIComponent(bad)}`)).status, 404); assert.equal((await add(c, bad, {})).status, 404); }
    assert.equal((await c.get(API + '?id[]=a')).status, 404);
    for (const action of ['create', 'add', 'pay', 'edit', 'remove', 'person', 'person_off', 'delete']) assert.equal((await c.post(API, { action, id: g.id, token: g.token }, { csrf: false })).status, 403, action);
    const now = (await c.get(`${API}?id=${g.id}`)).json;
    assert.deepEqual([now.items, now.rev], [[], 1]);
});

test('two phones at the same moment: every expense stays, a debt is paid once, one correction wins and the other is told', async () => {
    const a = await person(), b = await person(), g = (await create(a)).json;
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => add(i % 2 ? a : b, g.id, { what: 'n' + i, cents: 100 + i })));
    assert.ok(all.every((r) => r.status === 200));
    let now = (await a.get(`${API}?id=${g.id}`)).json;
    assert.equal(new Set(now.items.map((x) => x.what)).size, 20);
    assert.equal(now.rev, 21);
    const two = (rs) => rs.map((r) => r.status).sort();
    const pay = (c) => add(c, g.id, { by: 2, for: [1], cents: 500 }, 'pay', { rev: now.rev });
    assert.deepEqual(two(await Promise.all([pay(a), pay(b)])), [200, 409]);
    now = (await a.get(`${API}?id=${g.id}`)).json;
    assert.equal(now.items.filter((x) => x.pay).length, 1);
    const x = now.items.find((i) => !i.pay);
    assert.deepEqual(two(await Promise.all([a, b].map((c, i) => add(c, g.id, { id: x.id, v: x.v, cents: 7000 + i }, 'edit')))), [200, 409]);
    for (const bad of [{ by: 1, for: [1] }, { by: 1, for: [2, 3] }]) assert.equal((await add(a, g.id, bad, 'pay', { rev: now.rev + 1 })).json.code, 'bad_input');
});

test('people: add, rename, take off only who is in no expense', async () => {
    const c = await person(), g = (await create(c)).json, p = (body) => c.post(API, { id: g.id, ...body });
    assert.deepEqual((await p({ action: 'person', name: 'Dan' })).json.people[3], [4, 'Dan']);
    assert.equal((await p({ action: 'person', name: 'dan' })).json.code, 'name_taken');
    assert.equal((await p({ action: 'person', person: 4, name: 'bea' })).json.code, 'name_taken');
    assert.deepEqual((await p({ action: 'person', person: 4, name: 'DAN' })).json.people[3], [4, 'DAN']);
    for (const who of [9, '1', 1.5]) assert.equal((await p({ action: 'person', person: who, name: 'Zed' })).json.code, 'changed');
    await add(c, g.id, { by: 1, for: [1, 2] });
    for (const who of [1, 2]) assert.equal((await p({ action: 'person_off', person: who })).json.code, 'in_use');
    assert.equal((await p({ action: 'person_off' })).status, 409);
    assert.equal((await p({ action: 'person_off', person: 3 })).json.people.length, 3);
    assert.equal((await add(c, g.id, { for: [1, 3] })).json.code, 'changed', 'somebody who has just been taken off');
    assert.deepEqual((await p({ action: 'person', name: 'Eve' })).json.people.at(-1), [5, 'Eve']);
    for (let i = 0; i < 26; i++) assert.equal((await p({ action: 'person', name: 'n' + i })).status, 200);
    assert.equal((await p({ action: 'person', name: 'late' })).json.code, 'full');
});

test('limits: 500 expenses, groups and writes for each address', async () => {
    const c = await person(), g = (await create(c)).json;
    for (let i = 0; i < 500; i++) site.db("INSERT INTO spese_items (group_id, id, what, cents, paid_by, paid_for, created_at) VALUES (?, ?, 'x', 1, 1, '[1]', 1)", [g.id, 'i' + i]);
    assert.equal((await add(c, g.id, {})).json.code, 'full');
    let last;
    for (let i = 0; i < 21; i++) last = await create(c);
    assert.equal(last.status, 429);
    for (let i = 0; i < 301; i++) last = await add(c, 'x', {});
    assert.equal(last.status, 429);
});

test('the end: only who made it deletes it; after 180 days without changes it is refused at once and then cleaned', async () => {
    const a = await person(), b = await person(), g = (await create(a)).json, old = (await create(a)).json, young = (await create(a)).json;
    for (const x of [g, old, young]) await add(b, x.id, {});
    for (const token of [undefined, '', g.id, old.token, [g.token], null]) assert.equal((await b.post(API, { action: 'delete', id: g.id, token })).status, 404);
    assert.equal((await a.post(API, { action: 'delete', id: g.id, token: g.token })).json.success, true);
    const count = (x) => [site.db('SELECT COUNT(*) n FROM spese_groups WHERE id = ?', [x.id])[0].n, site.db('SELECT COUNT(*) n FROM spese_items WHERE group_id = ?', [x.id])[0].n];
    assert.deepEqual(count(g), [0, 0]);
    assert.equal((await b.get(`${API}?id=${g.id}`)).json.code, 'gone');
    assert.equal((await add(b, g.id, {})).json.code, 'gone');
    const age = (x, days) => site.db('UPDATE spese_groups SET changed_at = ? WHERE id = ?', [Math.floor(Date.now() / 1000) - days * 86400, x.id]);
    age(old, 180); age(young, 179);
    assert.equal((await add(b, old.id, {})).status, 404, 'refused also before the daily clean-up');
    execFileSync('php', [path.join(site.root, 'public/api/retention.php')]);
    assert.deepEqual([count(old), count(young)], [[0, 0], [1, 1]]);
    assert.ok((await add(b, young.id, {})).json.expires_at > Date.now() / 1000 + 179 * 86400, 'a change starts the days again');
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('in the browser: a group in Italian, a second phone in French, uneven amounts, wrong input, a conflict, the end', { skip: !pw && 'Playwright missing' }, async () => {
    const b = await pw.chromium.launch(), errors = [];
    try {
        const phone = async (lang) => { const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, locale: lang, permissions: ['clipboard-read', 'clipboard-write'] })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept()); return p; };
        const flat = async (p, sel) => (await p.textContent(sel)).replace(/\s+/g, ' ').trim();
        const err = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('cs-err').textContent), re.source, { timeout: 8000 });
        const again = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        const a = await phone('it-IT');
        await a.goto(site.base + '/pages/spese.html?lang=it');
        await a.click('#cs-create'); await err(a, /nome al gruppo/);
        await a.fill('#cs-group-name', 'Weekend <b>al mare</b>');
        await a.fill('#cs-people input >> nth=0', 'Ale');
        await a.click('#cs-create'); await err(a, /almeno due/);
        await a.fill('#cs-people input >> nth=1', '<img src=x>'); await a.fill('#cs-people input >> nth=2', 'Carla');
        await a.click('#cs-create');
        await a.waitForSelector('#cs-group:not([hidden])');
        assert.equal(await a.textContent('#cs-name'), 'Weekend <b>al mare</b>');
        assert.match(await a.textContent('#cs-even'), /nessuna spesa/);

        await a.click('#cs-new');
        await a.click('#cs-save'); await err(a, /che cosa avete/);
        await a.fill('#cs-what', 'Pizza');
        for (const bad of ['abc', '0', '-5', '99999999999', '1,2,3', '1e5']) { await a.fill('#cs-amount', bad); assert.equal(await a.textContent('#cs-hint'), ''); await a.click('#cs-save'); await err(a, /12,50/); }
        await a.fill('#cs-amount', '10,00');
        assert.match(await flat(a, '#cs-hint'), /^10,00 € · 3,33 € \/ 3,34 € a testa$/);
        await a.click('#cs-save'); await err(a, /chi ha pagato/);
        await a.click('#cs-by label >> nth=0');
        await a.click('#cs-save');
        await a.waitForSelector('#cs-owe li');
        assert.equal(await a.locator('#cs-owe li').count(), 2);
        const cent = (t) => S.cents(t.replace(/[^\d,.]/g, ''));
        const debts = (await a.locator('#cs-owe strong').allTextContents()).map(cent), pizza = site.db("SELECT * FROM spese_items WHERE what = 'Pizza' AND cents = 1000 AND group_id = ?", [new URL(a.url()).hash.slice(1)])[0];
        assert.deepEqual(debts.sort(), S.split({ ...pizza, for: [1, 2, 3] }).filter((x) => x[0] !== 1).map((x) => x[1]).sort(), 'to the cent');
        assert.match(await flat(a, '#cs-owe p >> nth=0'), /deve a Ale$/);
        const link = await a.inputValue('#cs-link');
        assert.match(link, /spese\.html#[\w-]{22}$/);

        // the second phone, in French, adds its own; the first one sees it when it comes back
        const f = await phone('fr-FR');
        await f.goto(link);
        await f.waitForSelector('#cs-owe li');
        assert.equal(await f.isVisible('#cs-del'), false, 'only who made it can delete it');
        await f.click('#cs-new');
        await f.fill('#cs-what', 'Essence'); await f.fill('#cs-amount', '30.50');
        await f.click('#cs-by label >> nth=1'); await f.click('#cs-for label >> nth=0');
        assert.match(await flat(f, '#cs-hint'), /^30,50 € · 15,25 €/);
        await f.click('#cs-save');
        await f.waitForSelector('#cs-items li >> nth=1');
        await again(a);
        await a.waitForSelector('#cs-items li >> nth=1');
        assert.match(await flat(a, '#cs-items li >> nth=0'), /^EssencePagato da <img src=x> per <img src=x>, Carla ?30,50 €$/);

        // both open the same expense: the second one to save is told, and the first change stays
        await a.click('#cs-items button >> nth=0'); await f.click('#cs-items button >> nth=0');
        assert.equal(await a.inputValue('#cs-amount'), '30,50');
        await a.fill('#cs-amount', '40'); await a.click('#cs-save');
        await a.waitForSelector('#cs-group:not([hidden])');
        await f.fill('#cs-amount', '50'); await f.click('#cs-save');
        await f.waitForSelector('#cs-group:not([hidden])');
        assert.ok((await f.textContent('#cs-err')).length > 10);
        assert.match(await flat(f, '#cs-items li >> nth=0'), /40,00 €/);

        // the same debt marked as paid on both phones at once: one payment
        const before = await a.locator('#cs-owe li').count();
        await again(a); await a.waitForTimeout(300);
        await Promise.all([a.click('#cs-owe button >> nth=0'), f.click('#cs-owe button >> nth=0')]);
        await a.waitForTimeout(800);
        const gid = link.split('#')[1];
        assert.equal(site.db('SELECT COUNT(*) n FROM spese_items WHERE group_id = ? AND pay = 1', [gid])[0].n, 1);
        await again(a); await again(f); await a.waitForTimeout(500);
        for (const p of [a, f]) assert.equal(await p.locator('#cs-owe li').count(), before - 1);
        while (await a.locator('#cs-owe li').count()) { const k = await a.locator('#cs-owe li').count(); await a.click('#cs-owe button >> nth=0'); await a.waitForFunction((k) => document.querySelectorAll('#cs-owe li').length < k, k); }
        assert.match(await a.textContent('#cs-even'), /pari/);

        // the phone's Back leaves the form, not the page; the last payment is taken away again; the accounts are copied as text
        await a.click('#cs-new'); await a.goBack();
        await a.waitForSelector('#cs-group:not([hidden])');
        await a.click('#cs-items button >> nth=0'); await a.click('#cs-remove');
        await a.waitForSelector('#cs-owe li');
        await a.click('#cs-sums');
        await a.waitForFunction(() => document.getElementById('cs-said').textContent === 'Copiato');
        assert.match(await a.evaluate(() => navigator.clipboard.readText()), /^Weekend <b>al mare<\/b>\n(.+ deve a .+: [\d,]+\s€\n)+http.+spese\.html#[\w-]{22}$/);

        // a new name while the page keeps asking the server
        await a.click('#cs-group summary');
        await a.fill('#cs-who input >> nth=2', 'Carlotta'); await a.keyboard.press('Enter');
        await again(f);
        await f.waitForFunction(() => /Carlotta/.test(document.getElementById('cs-owe').textContent + document.getElementById('cs-items').textContent));
        await a.fill('#cs-new-person', 'Dino'); await a.keyboard.press('Enter');
        await a.waitForSelector('#cs-who li >> nth=3');

        // the group is found again without the link; deleted, the link says so on the other phone too
        await a.goto(site.base + '/pages/spese.html?lang=it');
        await a.click('#cs-list a');
        await a.waitForSelector('#cs-del:not([hidden])');
        await a.click('#cs-del');
        await a.waitForSelector('#cs-start:not([hidden])');
        assert.equal(await a.locator('#cs-list li').count(), 0);
        await again(f);
        await f.waitForSelector('#cs-start:not([hidden])');
        const late = await phone('en-US');
        await late.goto(link); await err(late, /gone/);
        assert.match(await late.textContent('.kn-lead'), /^Make a group/);
        for (const p of [a, f, late]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(errors, []);
    } finally { await b.close(); }
});

test('in the browser: the answer to an expense is lost on the way, the amount is corrected and sent again: one expense, the new amount', { skip: !pw && 'Playwright missing' }, async () => {
    const g = (await create(await person())).json, b = await pw.chromium.launch();
    try {
        const p = await (await b.newContext({ locale: 'it-IT' })).newPage();
        await p.goto(`${site.base}/pages/spese.html?lang=it#${g.id}`);
        await p.click('#cs-new'); await p.fill('#cs-what', 'Gelato'); await p.fill('#cs-amount', '6'); await p.click('#cs-by label');
        await p.route('**/api/spese.php', async (r) => { await r.fetch(); await r.abort(); }, { times: 1 });
        await p.click('#cs-save');
        await p.waitForFunction(() => /non risponde/.test(document.getElementById('cs-err').textContent));
        assert.equal(await p.inputValue('#cs-what'), 'Gelato', 'what was written is still there');
        await p.fill('#cs-amount', '7,5'); await p.click('#cs-save');
        await p.waitForSelector('#cs-items li');
        assert.deepEqual(site.db('SELECT what, cents FROM spese_items WHERE group_id = ?', [g.id]).map((x) => ({ ...x })), [{ what: 'Gelato', cents: 750 }]);
        assert.match(await p.textContent('#cs-items li'), /7,50/);
    } finally { await b.close(); }
});
