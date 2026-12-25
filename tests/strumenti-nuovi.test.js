// tests/strumenti-nuovi.test.js — grade average, study timer, text counter, truth tables, permissions and lighter pictures: the pure parts, then every page in a browser.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const tool = (n) => require(`../public/js/strumenti/${n}.js`);
let chromium = null;
try { chromium = require('playwright').chromium; } catch (e) { /* no browser here */ }

test('grade average: the ways to write a grade, the weights, the grade still needed', () => {
    const { grade, read, average, needed } = tool('media');
    assert.deepEqual(['7', '7,5', '6½', '7+', '7-', '6/7', '9x50%', '8 (50%)', '6x2'].map((g) => { const r = grade(g); return [r.v, r.w]; }),
        [[7, 1], [7.5, 1], [6.5, 1], [7.25, 1], [6.75, 1], [6.5, 1], [9, 0.5], [8, 0.5], [6, 2]]);
    for (const x of ['ciao', '7x0', '', '--']) assert.equal(grade(x), null, x);
    const r = read('5 6, 6½\n8 (50%); boh');
    assert.deepEqual([r.list.length, r.bad], [4, ['boh']]);
    assert.equal(average(read('4 8').list), 6);
    assert.equal(average(read('4 8x50%').list).toFixed(3), '5.333');
    assert.equal(average([]), null);
    assert.equal(needed(read('5 6 6½').list, 6, 1), 6.5);
});

test('text counter: words with apostrophes and accents, sentences, times, the words used most', () => {
    const { count, time } = tool('conta');
    const c = count("L'albero è verde. L'albero cresce?\n\nIl gatto dorme sull'albero... Gatto!");
    assert.deepEqual([c.words, c.sentences, c.paragraphs], [10, 4, 2]);
    assert.deepEqual(c.top.map(([w]) => w).sort(), ['gatto', "l'albero"]);
    assert.deepEqual([count('').words, count('').sentences, count('').chars, count('👍a').chars], [0, 0, 0, 2]);
    assert.equal(time(1.5), '1:30');
});

test('truth tables: precedence, the words and the signs, tautologies, errors with their place', () => {
    const { table } = tool('verita');
    const col = (e) => table(e).rows.map((r) => +r.out).join('');
    assert.equal(col('A & B | !C'), '10101011');
    assert.equal(col('A or B and C'), col('A | (B & C)'));
    assert.equal(col('A -> B'), '1101');
    assert.equal(col('A -> B -> C'), col('A -> (B -> C)'));
    assert.equal(col('A xor B'), '0110');
    assert.equal(col("A' + B"), '1101');
    assert.equal(col('a nand b'), '1110');
    assert.equal(table('!(A & B) <-> (!A | !B)').kind, 'always');
    assert.equal(table('A & !A').kind, 'never');
    assert.deepEqual(table('A & E').vars, ['A', 'E']);
    assert.equal(col(table('A ^ B').sop), '0110');
    assert.equal(col(table('A ^ B').pos), '0110');
    for (const [e, at] of [['A &', 3], ['A $ B', 2], ['(A', 2], ['A B', 2], [')', 0]]) assert.throws(() => table(e), (x) => x.at === at, e);
    assert.throws(() => table('a|b|c|d|f|g|h'), (x) => x.many);
});

test('permissions: number and letters are the same thing, special bits, warnings', () => {
    const { parse, octal, letters, risky } = tool('permessi');
    for (const [n, l] of [['755', 'rwxr-xr-x'], ['644', 'rw-r--r--'], ['4755', 'rwsr-xr-x'], ['1777', 'rwxrwxrwt'], ['2640', 'rw-r-S---'], ['000', '---------']]) {
        assert.equal(letters(parse(n)), l); assert.equal(octal(parse(l)), n);
    }
    assert.equal(octal(parse('-rw-r--r--')), '644');
    for (const x of ['8', '789', 'rwx', 'ciao']) assert.equal(parse(x), null, x);
    assert.deepEqual([risky(0o666), risky(0o1777), risky(0o4755), risky(0o644)], ['world', '', 'suid', '']);
});

test('pictures and timer: sizes, names, what comes next', () => {
    const { fit, size, rename } = tool('immagini'), { clock, after } = tool('timer');
    assert.deepEqual([fit(4000, 3000, 1920), fit(800, 600, 1920), fit(800, 600, 0)], [[1920, 1440], [800, 600], [800, 600]]);
    assert.deepEqual([size(500), size(300000), size(4e6)], ['500 B', '293 KB', '3.8 MB']);
    assert.equal(rename('IMG.2026.HEIC', 'image/webp'), 'IMG.2026.webp');
    assert.equal(clock(61000), '1:01');
    assert.deepEqual([after('work', 1, { work: 25, pause: 5 }), after('work', 4, { work: 25, pause: 5 }), after('long', 4, { work: 25, pause: 5 })], [['pause', 5], ['long', 15], ['work', 25]]);
});

test('in a browser: every new tool works, nothing sticks out of a small phone', { skip: !chromium && 'Playwright missing' }, async () => {
    const site = await startSite(), b = await chromium.launch();
    try {
        const p = await b.newPage({ viewport: { width: 360, height: 740 }, locale: 'it-IT' }), errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const open = async (t) => { await p.goto(`${site.base}/pages/strumenti.php?tool=${t}&lang=it`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t + ' is wider than the phone'); };
        await open('media'); await p.fill('textarea', '5 6 6½'); assert.match(await p.textContent('.md-out'), /Media 5,83.*Ti serve almeno 6,5/);
        await p.reload(); assert.equal(await p.inputValue('textarea'), '5 6 6½');
        await open('conta'); await p.fill('textarea', 'uno due tre'); assert.match(await p.textContent('.ct-grid'), /^3parole11caratteri/);
        await open('verita'); await p.fill('.vt-in', 'A & B'); assert.equal(await p.locator('tbody tr').count(), 4);
        await p.fill('.vt-in', 'A & <b>'); assert.match(await p.textContent('.vt-msg'), /<b>/);
        await open('permessi'); await p.check('[aria-label="Tutti gli altri: Scrivere"]'); assert.match(await p.textContent('.pm-cmd'), /chmod 646 file/); assert.match(await p.textContent('.pm-warn >> nth=1'), /chiunque/);
        await open('timer'); await p.click('.tm-main'); await p.waitForTimeout(1300); assert.match(await p.textContent('.tm-face'), /^24:5\d$/); await p.click('.tm-btns .ghost'); assert.match(await p.textContent('.tm-name'), /Pausa/);
        await open('immagini');
        const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; const g = c.getContext('2d'); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7},80%,50%)`; g.fillRect(Math.random() * 3000, Math.random() * 1500, 200, 200); } return c.toDataURL('image/png').split(',')[1]; }), 'base64');
        await p.setInputFiles('.im-file', { name: 'foto <1>.png', mimeType: 'image/png', buffer: png });
        await p.waitForSelector('.im-list .btn:not([hidden])');
        assert.match(await p.textContent('.im-list'), /foto <1>\.png.*1920×960/);
        assert.equal(await p.getAttribute('.im-list .btn', 'download'), 'foto <1>.webp');
        assert.deepEqual(errors, []);
    } finally { await b.close(); await site.stop(); }
});
