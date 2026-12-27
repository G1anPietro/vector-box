// tests/altobasso.test.js — Higher or Lower: the numbers (sources, names, nothing absurd), the rules, a game in the browser, the challenge of the day
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite } = require('./helpers');

const PUB = path.join(__dirname, '..', 'public');
const D = require('../public/js/altobasso-dati.js'), A = require('../public/js/altobasso.js'), { makeRng } = require('../public/js/parola-logic.js');
const CATS = Object.keys(A.CATS), nameOf = (row, i) => (Array.isArray(row[0]) ? row[0][i] : row[0]);

test('numbers: at least 300, ten kinds, five names each, a source for every one, no name twice in a kind', () => {
    assert.deepEqual(Object.keys(D).sort(), [...CATS].sort());
    assert.ok(Object.values(D).flat().length >= 300);
    for (const c of CATS) {
        assert.ok(D[c].length >= 40, c);
        for (const row of D[c]) {
            assert.ok(typeof row[0] === 'string' || (row[0].length === 5 && new Set(row[0]).size > 1), c + ' ' + row[0]);
            for (let i = 0; i < 5; i++) assert.ok(nameOf(row, i).length > 0 && nameOf(row, i).length < 60 && !/[<>|]|\?\?/.test(nameOf(row, i)), c + ': ' + nameOf(row, i));
            assert.ok(Number.isFinite(row[1]) && row[1] > 0, c + ' ' + row[0]);
            assert.ok(row[2] === 0 || (row[2] > 2010 && row[2] <= 2026), 'year of the number: ' + row[0]);
            assert.equal(new URL(A.source(row[3])).protocol, 'https:');
        }
        for (let i = 0; i < 5; i++) assert.equal(new Set(D[c].map((r) => nameOf(r, i))).size, D[c].length, c + ' names ' + i);
    }
    const at = (c, it) => D[c].find((r) => nameOf(r, 0) === it)[1], near = (v, w) => assert.ok(Math.abs(v / w - 1) < 0.03, v + ' ' + w);
    near(at('people', 'Italia'), 59e6); near(at('area', 'Italia'), 302000); near(at('cities', 'Roma'), 2.75e6); near(at('peaks', 'Monte Bianco'), 4806); near(at('rivers', 'Po'), 652);
    near(at('towers', 'Torre Eiffel'), 330); near(at('weight', 'Gatto'), 4.5); near(at('speed', 'Ghepardo'), 104); assert.equal(at('films', 'Titanic'), 1997); assert.equal(at('games', 'Tetris'), 1985);
    for (const c of ['films', 'games']) for (const r of D[c]) assert.ok(Number.isInteger(r[1]) && r[1] >= 1900 && r[1] <= 2026, r[0]);
    assert.ok(Math.max(...D.people.map((r) => r[1])) < 1.6e9 && Math.min(...D.people.map((r) => r[1])) > 50000);
});

test('rules: right and wrong, and with equal numbers both answers are good', () => {
    assert.ok(A.right(1, 2, true) && A.right(2, 1, false) && !A.right(1, 2, false) && !A.right(2, 1, true) && A.right(5, 5, true) && A.right(5, 5, false));
});

test('a game: same kind on both cards, the second becomes the first, never two numbers too close, closer and closer', () => {
    const early = [], late = []; let more = 0, all = 0;
    for (let s = 0; s < 100; s++) for (const cats of [['people'], ['speed'], CATS]) {
        const g = A.game(D, cats, makeRng(s));
        for (let i = 0; i < 120; i++) {   // longer than the shortest list: it starts again and does not stop
            const { a, b, cat } = g;
            assert.ok(cats.includes(cat) && D[cat].includes(a) && D[cat].includes(b) && a !== b);
            assert.ok(A.far(cat, a[1], b[1]) >= A.CATS[cat].gap, cat + ': ' + a[0] + ' ' + b[0]);
            all++; more += b[1] > a[1];
            if (cat === 'people' && cats.length === 1) { if (i < 6) early.push(A.far(cat, a[1], b[1])); else if (i > 25 && i < 40) late.push(A.far(cat, a[1], b[1])); }
            g.next();
            if (cats.length === 1 || g.n % A.SWITCH) assert.equal(g.a, b); else assert.notEqual(g.cat, cat);
        }
    }
    const mid = (x) => x.sort((p, q) => p - q)[x.length >> 1];
    assert.ok(mid(early) > 2 * mid(late), mid(early) + ' ' + mid(late));
    assert.ok(more / all > 0.4 && more / all < 0.6, 'saying always the same is worth nothing');
});

test('the challenge of the day: the same for everybody, another one tomorrow, no Italian towns', () => {
    const run = (day) => { const g = A.daily(D, day, makeRng), out = []; for (let i = 0; i < 40; i++) { out.push(g.cat + g.a[3] + g.b[3]); assert.notEqual(g.cat, 'cities'); g.next(); } return out.join(); };
    assert.equal(run(360), run(360)); assert.notEqual(run(360), run(361));
});

test('a damaged record starts from zero', () => {
    for (const bad of [null, '', '{', '5', 'null', '{"mode":"x","best":{"mix":-1,"people":"a","zz":9},"day":{"day":"x"}}']) assert.deepEqual(A.record(bad), { mode: 'mix', best: {}, day: null }, String(bad));
    const r = { mode: 'area', best: { area: 4, day: 2 }, day: { day: 3, n: 2, over: true } };
    assert.deepEqual(A.record(JSON.stringify(r)), r);
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('the page: listed; a game with the keyboard and by touch, the record stays; the challenge of the day once, also after a reload', async () => {
    const site = await startSite();
    let b;
    try {
        for (const f of ['/pages/altobasso.html', '/js/altobasso.js', '/js/altobasso-dati.js', '/css/altobasso.css', '/assets/altobasso/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.match(await (await fetch(site.base + '/pages/giochi.php')).text(), /altobasso\.html/);
        assert.match(await (await fetch(site.base + '/sitemap.php')).text(), /pages\/altobasso\.html/);
        assert.match(fs.readFileSync(path.join(PUB, 'pages/giochi.php'), 'utf8'), /'altobasso' => 'quiz'/);
        if (!pw) return;
        b = await pw.chromium.launch();
        const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, locale: 'it-IT', reducedMotion: 'reduce' })).newPage(), errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const text = (id) => p.textContent('#ab-' + id);
        const answer = async () => {   // looks the two names up in the data: the page must show them, and must not show the number
            const kind = await p.getAttribute('#ab', 'data-cat'), [x, y] = [await text('a'), await text('b')];
            const [ra, rb] = [x, y].map((n) => D[kind].find((r) => [0, 1, 2, 3, 4].some((i) => nameOf(r, i) === n)));
            assert.ok(ra && rb, x + ' / ' + y);
            assert.equal(await text('b-v'), '?'); assert.equal(await text('b-y'), '');
            return rb[1] > ra[1];
        };
        const turned = (n) => p.waitForFunction((k) => document.getElementById('ab-streak').textContent === String(k) && document.getElementById('ab-b-v').textContent === '?', n);
        await p.goto(site.base + '/pages/altobasso.html?lang=it');
        assert.equal(await p.locator('#ab-kind option').count(), 11);
        await p.selectOption('#ab-kind', 'people');
        assert.ok(await p.evaluate(() => document.getElementById('ab-second').getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'one screen, no scrolling');
        for (let i = 0; i < 4; i++) {
            const more = await answer();
            if (i % 2) await p.click(more ? '#ab-more' : '#ab-less'); else { await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press(more ? 'ArrowUp' : 'ArrowDown'); }
            await p.evaluate(() => document.getElementById('ab-more').click());   // while the number is shown a second answer does nothing
            await turned(i + 1);
        }
        assert.match(await text('live'), /^Giusto\. .+: [\d,.]+.* Adesso: .+/);
        const more = await answer();
        await p.click(more ? '#ab-less' : '#ab-more'); await p.waitForSelector('#ab-end:visible');
        assert.equal(await text('result'), '4 di fila'); assert.match(await p.textContent('#ab-end'), /È il tuo record/);
        assert.equal(await p.locator('#ab-src a').count(), 2); assert.match(await p.getAttribute('#ab-src a', 'href'), /^https:\/\/(data\.worldbank|www\.wikidata)\.org\//);
        assert.ok(await p.evaluate(() => document.activeElement.closest('#ar-end') && document.activeElement.getBoundingClientRect().bottom <= innerHeight), 'Play again is on the screen, with the focus');
        await p.keyboard.press('Enter'); assert.equal(await text('streak'), '0'); assert.equal(await text('best'), '4');
        await p.reload(); assert.equal(await p.inputValue('#ab-kind'), 'people'); assert.equal(await text('best'), '4');

        await p.click('#ab-day'); assert.equal(await p.getAttribute('#ab-day', 'aria-pressed'), 'true');
        const first = await text('a');
        await p.click(await answer() ? '#ab-more' : '#ab-less'); await turned(1);
        const second = await text('b');
        await p.reload(); await p.click('#ab-day'); assert.equal(await text('streak'), '1'); assert.equal(await text('b'), second, 'it goes on from there');
        await p.click(await answer() ? '#ab-less' : '#ab-more');
        await p.reload(); await p.click('#ab-day');   // a reload while the number turns is not a second try
        assert.match(await text('result'), /^Sfida del giorno: 1 di fila$/); assert.equal(await p.isVisible('#ab-go'), false);
        assert.equal(await p.locator('#ar-end button').count(), 1, 'Share, no Play again');
        const shared = await p.evaluate(async () => { let t; Object.defineProperty(navigator, 'share', { value: async (o) => { t = o.text; }, configurable: true }); document.querySelector('#ar-end button').click(); await new Promise((r) => setTimeout(r, 50)); return t; });
        assert.match(shared, /^Più alto o più basso #\d+ 1 \u{1F7E9}\u{1F7E5}\nhttps:\/\/talvera\.site\/pages\/altobasso\.html$/u);
        await p.click('#ab-day'); assert.equal(await p.getAttribute('#ab-day', 'aria-pressed'), 'false'); assert.ok(await p.isVisible('#ab-go'));

        const other = await (await b.newContext({ locale: 'de-DE' })).newPage();   // somebody else, in German: the same challenge
        other.on('pageerror', (e) => errors.push(e.message));
        await other.goto(site.base + '/pages/altobasso.html?lang=de'); await other.click('#ab-day');
        const kind = await other.getAttribute('#ab', 'data-cat'), de = await other.textContent('#ab-a');
        assert.equal(nameOf(D[kind].find((r) => nameOf(r, 4) === de), 0), first);
        await other.waitForFunction(() => document.querySelector('#ab-more span').textContent !== 'More');
        assert.deepEqual(errors, []);
    } finally { if (b) await b.close(); await site.stop(); }
});
