// tests/vero.test.js — True or made up?: the headlines (five languages, sources), the rules, the page
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite } = require('./helpers');

const PUB = path.join(__dirname, '..', 'public');
const LIST = require('../public/js/vero-titoli.js'), V = require('../public/js/vero.js');
const LANGS = ['it', 'en', 'es', 'fr', 'de'];
const TRUE = LIST.filter((x) => x.u), FALSE = LIST.filter((x) => !x.u);

test('headlines: about eighty, half true and half made up, each in five languages, no copies', () => {
    assert.ok(LIST.length >= 80);
    assert.equal(TRUE.length, FALSE.length);
    assert.equal(new Set(LIST.map((x) => x.id)).size, LIST.length);
    for (const l of LANGS) {
        assert.equal(new Set(LIST.map((x) => x[l][0])).size, LIST.length, l);
        for (const x of LIST) {
            assert.equal(x[l].length, 2, x.id + ' ' + l);
            assert.ok(x[l][0].length >= 25 && x[l][0].length <= 125, `${x.id} ${l}: headline of ${x[l][0].length}`);
            assert.ok(x[l][1].length >= 20 && x[l][1].length <= 260, `${x.id} ${l}: explanation of ${x[l][1].length}`);
            assert.ok(!/[<>]/.test(x[l].join('')), x.id);
        }
    }
    for (const x of LIST) assert.equal(new Set(LANGS.map((l) => x[l][0])).size, 5, x.id + ': the same text in two languages');
});

test('sources: https and a year on every true one, nothing on the made-up ones, which also say so', () => {
    for (const x of TRUE) {
        assert.equal(new URL(x.u).protocol, 'https:', x.id);
        assert.ok(Number.isInteger(x.y) && x.y > 1800 && x.y <= new Date().getFullYear(), x.id);
        assert.ok(x.s, x.id);
    }
    const start = { it: 'Inventato', en: 'Made up', es: 'Inventado', fr: 'Inventé', de: 'Erfunden' };
    for (const x of FALSE) {
        for (const k of ['u', 'y', 's']) assert.ok(!(k in x), x.id + ' ' + k);
        for (const l of LANGS) assert.ok(x[l][1].startsWith(start[l]), `${x.id} ${l}`);
    }
});

test('nothing gives the answer away: same length and same punctuation in the two halves', () => {
    const mean = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length;
    for (const l of LANGS) {
        assert.ok(Math.abs(mean(TRUE, (x) => x[l][0].length) - mean(FALSE, (x) => x[l][0].length)) < 12, l + ': length');
        assert.ok(Math.abs(mean(TRUE, (x) => +x[l][0].includes(':')) - mean(FALSE, (x) => +x[l][0].includes(':'))) < 0.15, l + ': colons');
    }
});

test('rounds: no headline comes back until all have been seen, then a new lap without copies', () => {
    const all = LIST.map((x) => x.id);
    let seen = [], met = [];
    for (let r = 0; r < Math.floor(all.length / 10); r++) {
        const d = V.deal(all, seen, 10);
        assert.equal(new Set(d.ids).size, 10);
        for (const id of d.ids) assert.ok(!met.includes(id), id);
        met = met.concat(d.ids); seen = [...d.seen, ...d.ids];
    }
    const five = V.deal(all, all.slice(5), 10);
    assert.deepEqual([...five.ids.slice(0, 5)].sort(), all.slice(0, 5).sort(), 'the ones left come first');
    assert.equal(new Set(five.ids).size, 10);
    assert.deepEqual(five.seen, []);
    assert.deepEqual(V.deal(all, ['gone'], 10).seen, [], 'a headline taken off the list is forgotten');
});

test('answers: the streak grows and breaks, the longest one stays; a damaged record starts from zero', () => {
    const rec = V.record(null), round = { right: 0 };
    assert.equal(V.answer(rec, round, TRUE[0], true), true);
    assert.equal(V.answer(rec, round, FALSE[0], false), true);
    assert.equal(V.answer(rec, round, FALSE[1], true), false);
    assert.equal(V.answer(rec, round, TRUE[1], false), false);
    assert.deepEqual([rec.streak, rec.long, round.right, rec.seen.length], [0, 2, 2, 4]);
    for (const bad of ['', '{', '5', 'null', '{"seen":5,"streak":-1,"long":"x","best":99}']) {
        const r = V.record(bad);
        assert.deepEqual([r.seen, r.streak, r.long], [[], 0, 0], bad);
        assert.ok(r.best <= 10);
    }
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('the page: served, listed, in the sitemap; a whole round in the browser, in Italian and in Spanish', async () => {
    const site = await startSite();
    let b;
    try {
        for (const f of ['/pages/vero.html', '/js/vero.js', '/js/vero-titoli.js', '/css/vero.css', '/assets/vero/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.match(await (await fetch(site.base + '/pages/giochi.php')).text(), /vero\.html/);
        assert.match(await (await fetch(site.base + '/sitemap.php')).text(), /pages\/vero\.html/);
        assert.match(fs.readFileSync(path.join(PUB, 'pages/giochi.php'), 'utf8'), /'vero' => 'quiz'/);
        if (!pw) return;
        b = await pw.chromium.launch();
        const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, locale: 'it-IT' })).newPage(), errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(site.base + '/pages/vero.html?lang=it');
        const by = new Map(LIST.map((x) => [x.it[0], x]));
        for (let i = 0; i < 10; i++) {
            const x = by.get(await p.textContent('#vr-head'));
            assert.ok(x, 'an Italian headline');
            assert.equal(await p.locator('#vr-out *').count(), 0, 'no answer before the answer');
            await p.keyboard.press(x.u ? 'v' : 'i');
            assert.equal(await p.textContent('.vr-stamp'), x.u ? 'Vero' : 'Inventato');
            assert.equal(await p.locator('.vr-src a').count(), x.u ? 1 : 0);
            if (x.u) assert.equal(await p.getAttribute('.vr-src a', 'href'), x.u);
            await p.keyboard.press('v');   // a second key changes nothing
            assert.equal(await p.textContent('#vr-right'), String(i + 1));
            await p.keyboard.press('Enter');
        }
        assert.equal(await p.textContent('#vr-head'), '10 su 10');
        assert.match(await p.textContent('#vr-out'), /record/);
        assert.equal(await p.isVisible('#vr-answer'), false, 'no answer buttons on the last page');
        await p.click('#ar-end button');
        assert.equal(await p.textContent('#vr-n'), '1/10');
        assert.equal(await p.textContent('#vr-streak'), '10');
        await p.goto(site.base + '/pages/vero.html?lang=es');
        const es = await p.textContent('#vr-head');
        assert.ok(LIST.some((x) => x.es[0] === es), 'a Spanish headline: ' + es);
        assert.equal(await p.textContent('#vr-streak'), '10', 'kept on the device');
        for (let i = 0; !await p.locator('.vr-src a').count(); i++) { if (i) await p.click('#vr-next'); await p.click('#vr-no'); }   // up to a true one: the source is in Spanish too
        await p.waitForFunction(() => /^Leer la fuente: /.test(document.querySelector('.vr-src a').textContent));
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(errors, []);
    } finally { if (b) await b.close(); await site.stop(); }
});
