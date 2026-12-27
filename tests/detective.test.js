// tests/detective.test.js — Detective: the cases (one culprit, provable, the same in both languages), the rules, a case solved in the browser
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { startSite } = require('./helpers');
const { looksItalian } = require('./lang-helpers');

const D = require('../public/js/detective.js'), CASES = require('../public/js/detective-casi.js'), G = require('../public/js/giorno.js'), { make, OUT } = require('../tools/build-detective.js');
const both = Object.entries(CASES).flatMap(([lang, list]) => list.map((c) => [lang, D.solve(c)]));

test('the file of the page is the one the tool writes (which checks that the two languages match)', () => {
    assert.equal(fs.readFileSync(OUT, 'utf8'), make(), 'run: node tools/build-detective.js');
    assert.ok(CASES.it.length >= 10 && new Set(CASES.it.map((c) => c.id)).size === CASES.it.length);
    for (const l of ['it', 'en']) for (const c of CASES[l]) assert.deepEqual(Object.keys(c).sort(), ['docs', 'id', 'lead', 'level', 'people', 'title', 'x'], 'nothing of the solution can be read in the file');
});

test('every case: 4-5 people, one culprit, three hints, every other person cleared, every clue named exists', () => {
    for (const [lang, c] of both) {
        const at = `${lang} ${c.id}: `, all = c.pairs.map((_, i) => i), end = D.clues(c, all);
        assert.ok(c.people.length >= 4 && c.people.length <= 5 && c.people[c.culprit], at + 'people');
        assert.equal(new Set(c.people.map((p) => p[0])).size, c.people.length, at + 'names');
        assert.equal(c.alibi.length, c.people.length); c.alibi.forEach((a, i) => assert.equal(!!a, i !== c.culprit, at + 'alibi ' + i));
        assert.ok(c.hints.length === 3 && c.why.length >= 4 && c.pairs.length >= 1 && c.level >= 1 && c.level <= 3, at);
        for (const id of [...c.proof, ...c.pairs.flatMap((p) => [...p.a, ...p.b])]) assert.ok(end.has(id), at + id);
        for (const [, d] of D.table(c, all)) {
            assert.match(d.k, /^(chat|table|slip|paper|photo|voice|talk|map)$/);
            for (const l of d.l) {
                if (d.k === 'table') assert.equal(l.split('|').length, d.h.length, at + l);
                if (d.k === 'chat' && !l.startsWith('*')) assert.match(l, /^[^|]+\|\d+:\d\d\|[^|]+(\|[^|]+)?$/, at);
                if (lang === 'en') assert.ok(!looksItalian(l), at + l);
            }
        }
    }
});

test('every case can be solved: the proof is on the table, or in what a reachable pair opens; no pair of clues opens two things', () => {
    for (const [lang, c] of both) {
        const open = [];
        for (let more = true; more;) {   // everything that can be opened from the beginning
            const now = D.clues(c, open); more = false;
            c.pairs.forEach((p, i) => { if (!open.includes(i) && p.a.some((x) => now.has(x)) && p.b.some((x) => now.has(x))) { open.push(i); more = true; } });
        }
        assert.equal(open.length, c.pairs.length, lang + ' ' + c.id);
        const start = D.clues(c, []);
        assert.ok(c.proof.some((x) => start.has(x)), c.id + ': who understands at once can accuse at once');
        const seen = new Set();
        for (const p of c.pairs) for (const x of p.a) for (const y of p.b) { const k = [x, y].sort().join(); assert.ok(x !== y && !seen.has(k), c.id + ' ' + k); seen.add(k); }
    }
});

test('Message deleted: in the chat only the culprit has a message less than the app counts; The collection: the sums', () => {
    for (const list of Object.values(CASES)) {
        const m = D.solve(list.find((c) => c.id === 'messaggio')), seen = {};
        for (const l of m.docs[0].l) if (!l.startsWith('*')) { const who = l.split('|')[0]; seen[who] = (seen[who] || 0) + 1; }
        m.docs[1].l.forEach((l) => { const [who, n] = l.split('|'); assert.equal(+n - seen[who], who === m.people[m.culprit][0] ? 1 : 0, who); });
        const k = list.find((c) => c.id === 'colletta'), num = (s) => +s.replace(/\D/g, '');
        const totals = k.docs[0].l.map((l) => num(l.split('|')[2])), people = k.docs[1].l.map((l) => num(l.split('|')[1]));
        people.reduce((sum, n, i) => { assert.equal(totals[i], sum + n * 10); return sum + n * 10; }, 0);
    }
});

test('rules: one case a week from a Monday, then again from the first; accusations and grades', () => {
    assert.equal(D.FIRST, G.today(new Date('2026-12-14T12:00:00+01:00'))); assert.equal(new Date('2026-12-14T12:00:00Z').getUTCDay(), 1);
    assert.deepEqual([D.FIRST - 9, D.FIRST, D.FIRST + 6, D.FIRST + 7, D.FIRST + 7 * 40].map((d) => D.released(d, 12)), [1, 1, 1, 2, 12]);
    assert.deepEqual([D.FIRST - 9, D.FIRST, D.FIRST + 6, D.FIRST + 7, D.FIRST + 7 * 12].map((d) => D.weekly(d, 12)), [0, 0, 0, 1, 0]);
    for (const [, c] of both) {
        const other = (c.culprit + 1) % c.people.length, bad = [...D.clues(c, []).keys()].find((x) => !c.proof.includes(x));
        assert.equal(D.judge(c, c.culprit, c.proof[0]), 'right'); assert.equal(D.judge(c, c.culprit, bad), 'weak'); assert.equal(D.judge(c, other, c.proof[0]), 'wrong');
        assert.equal(D.match(c, c.pairs[0].b[0], c.pairs[0].a[0]), 0); assert.equal(D.match(c, bad, bad), -1);
    }
    assert.deepEqual([{ h: 0, w: 0, p: 0 }, { h: 2, w: 1, p: 1 }, { h: 3, w: 9, p: 0 }].map(D.grade), [10, 5, 1]);
});

test('a damaged record starts from zero', () => {
    for (const bad of [null, '', '{', '5', 'null', '{"cur":4,"week":"x","cases":[1]}', '{"cases":{"torta":7}}']) assert.deepEqual(D.record(bad), { week: -1, cur: '', cases: {} }, String(bad));
    const r = { week: 2, cur: 'torta', cases: { torta: { m: ['0.1'], o: [0], h: 1, w: 0, p: 0, d: null } } };
    assert.deepEqual(D.record(JSON.stringify(r)), r);
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('the page: listed; a case from the first clue to the end, on a phone; it stays after a reload; the other languages', async () => {
    const site = await startSite();
    let b;
    try {
        for (const f of ['/pages/detective.html', '/js/detective.js', '/js/detective-casi.js', '/css/detective.css', '/assets/detective/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.match(await (await fetch(site.base + '/pages/giochi.php')).text(), /detective\.html/);
        assert.match(await (await fetch(site.base + '/sitemap.php')).text(), /pages\/detective\.html/);
        if (!pw) return;
        b = await pw.chromium.launch();
        const open = async (locale, lang, when) => {
            const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, locale, reducedMotion: 'reduce' })).newPage();
            p.on('pageerror', (e) => errors.push(e.message)); await p.clock.setFixedTime(new Date(when)); await p.goto(site.base + '/pages/detective.html?lang=' + lang); return p;
        }, errors = [];
        const p = await open('it-IT', 'it', '2026-12-28T00:30:00+01:00');   // the third Monday, just after midnight in Italy
        const ids = () => p.$$eval('#dt-case option', (o) => o.map((x) => x.value));
        assert.deepEqual(await ids(), ['motorino', 'microfono', 'torta']); assert.equal(await p.inputValue('#dt-case'), 'motorino'); assert.equal(await p.textContent('#dt-when'), 'Il caso della settimana.');
        await p.selectOption('#dt-case', 'torta'); assert.equal(await p.textContent('#dt-title'), 'La torta della nonna');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out');

        const c = D.solve(CASES.it[0]), view = (v) => p.click(`#dt-tabs [data-view=${v}]`), mark = (id) => p.click(`[data-clue="${id}"]`), pick = (id) => p.click(`[data-pick="${id}"]`);
        const [x, y] = [c.pairs[0].a[0], c.pairs[0].b[0]], other = '0.4';
        await p.focus(`[data-clue="${other}"]`); await p.keyboard.press('Space'); assert.equal(await p.getAttribute(`[data-clue="${other}"]`, 'aria-pressed'), 'true');
        await mark(x); await mark(y); assert.equal(await p.textContent('#dt-count'), '3');
        assert.equal(await p.isVisible('.dt-book'), false); await view('book'); assert.equal(await p.isVisible('.dt-docs'), false);
        await pick(x); await pick(other); await p.click('#dt-join'); assert.match(await p.textContent('#dt-said'), /Niente/);
        await pick(y); await pick(x);   // a third choice drops the oldest one
        if (await p.getAttribute(`[data-pick="${x}"]`, 'aria-pressed') !== 'true') await pick(x);
        await p.click('#dt-join');
        assert.equal(await p.evaluate(() => document.activeElement.parentNode.id), 'dt-dp0', 'the new document, with the focus'); assert.ok(await p.isVisible('#dt-dp0'));
        await view('book'); await p.click('#dt-hint'); assert.equal(await p.locator('#dt-hints li').count(), 1);

        await view('end'); await p.click('#dt-form [type=submit]'); assert.match(await p.textContent('#dt-verdict'), /Scegli/);
        const accuse = async (who, clue) => { await p.check(`[name=who][value="${who}"]`); await p.selectOption('#dt-which', clue); await p.click('#dt-form [type=submit]'); };
        await accuse(0, y); assert.match(await p.textContent('#dt-verdict'), /^No/);
        await accuse(c.culprit, other); assert.match(await p.textContent('#dt-verdict'), /pesi di più/);
        await p.reload(); assert.equal(await p.textContent('#dt-title'), 'La torta della nonna'); assert.ok(await p.isVisible('#dt-dp0')); assert.equal(await p.textContent('#dt-count'), '3');
        await view('end'); await accuse(c.culprit, y);
        assert.equal(await p.textContent('#dt-grade'), '6/10'); assert.equal(await p.locator('#dt-why li').count(), c.why.length); assert.equal(await p.locator('#dt-alibi li').count(), c.people.length - 1);
        assert.equal(await p.isVisible('#dt-form'), false); assert.match(await p.textContent('#dt-case option[value=torta]'), /6\/10/);
        const shared = await p.evaluate(async () => { let t; Object.defineProperty(navigator, 'share', { value: async (o) => { t = o.text; }, configurable: true }); document.querySelector('#ar-end [data-i18n=gi_share]').click(); await new Promise((r) => setTimeout(r, 50)); return t; });
        assert.match(shared, /^Detective #1 6\/10 .+\nhttps:\/\/talvera\.site\/pages\/detective\.html$/u);

        await p.click('#ar-end [data-i18n=next]'); assert.equal(await p.inputValue('#dt-case'), 'microfono'); assert.ok(await p.isVisible('.dt-docs'));   // the first one not solved yet
        await view('end'); await p.click('#dt-tell'); assert.equal(await p.isVisible('#dt-end'), false); await p.click('#dt-tell');
        assert.equal(await p.textContent('#dt-grade'), ''); assert.match(await p.textContent('#dt-guilty'), /Walter/);
        await p.click('#ar-end [data-i18n=again]'); assert.equal(await p.isVisible('.dt-docs'), true); await view('end'); assert.ok(await p.isVisible('#dt-form'));

        const de = await open('de-DE', 'de', '2027-06-01T12:00:00+02:00');   // everything is out; the case is in English and says so
        assert.equal(await de.locator('#dt-case option').count(), CASES.en.length);
        for (const c of CASES.en) { await de.selectOption('#dt-case', c.id); assert.equal(await de.textContent('#dt-title'), c.title); assert.equal(await de.getAttribute('#dt-title', 'lang'), 'en'); assert.ok(await de.evaluate(() => document.documentElement.scrollWidth <= innerWidth), c.id); }
        assert.ok(await de.isVisible('#dt-lang')); await de.waitForFunction(() => document.querySelector('#dt-tabs button').textContent !== 'Evidence');
        assert.deepEqual(errors, []);
    } finally { if (b) await b.close(); await site.stop(); }
});
