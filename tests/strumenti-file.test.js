// tests/strumenti-file.test.js — the tools that open files (hidden data, PDF, fingerprint) and the other tools of 30/12.
// tests/fixtures/metadati are small real files made by other programs (Pillow, ffmpeg, libheif), all "by Mario Rossi", some taken at 45.4642, 9.19.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite } = require('./helpers');
const JS = path.join(__dirname, '../public/js'), FIX = path.join(__dirname, 'fixtures/metadati');
const tool = (n) => require(`${JS}/strumenti/${n}.js`), lib = async (n) => require(`${JS}/vendor/${n}.min.js`);
const meta = tool('metadati'), open = (n) => new Blob([fs.readFileSync(path.join(FIX, n))]);
const bytes = async (b) => Buffer.from(await b.arrayBuffer());
let chromium = null;
try { chromium = require('playwright').chromium; } catch (e) { /* no browser here */ }
const SECRET = /Mario Rossi|Anna Bianchi|SM-A54|SN12345|segreto|un video nascosto|a cat|Vacanze|9\.1900/;

test('hidden data: every kind of file is read, cleaned and read again', async () => {
    for (const n of fs.readdirSync(FIX)) {
        const x = await meta.inspect(open(n), lib), about = Object.fromEntries(x.found.map((f) => [f.k, f.v]));
        if (n !== 'semplice.webp') assert.ok(x.found.length, n + ': nothing found');
        if (/^foto\.(jpg|png|webp|avif|heic)$/.test(n)) assert.deepEqual([about.author, about.model, about.serial, about.place.lat, about.place.lng], ['Mario Rossi', 'SM-A54', 'SN12345', 45.4642, 9.19], n);
        if (n === 'video.mov') assert.deepEqual(about.place, { lat: 45.4642, lng: 9.19 });
        if (n === 'lettera.docx') assert.deepEqual([about.author, about.editor, about.people, about.inside], ['Mario Rossi', 'Anna Bianchi', 'Anna Bianchi', 1]);
        const clean = await meta.rewrite(open(n), null, lib), again = await meta.inspect(clean, lib);
        assert.deepEqual(again.found.filter((f) => f.k !== 'inside'), [], n);
        assert.equal(again.orientation, x.orientation, n + ': the picture would be turned');
        let text = (await bytes(clean)).toString('latin1');
        if (n.endsWith('.docx')) { const zip = await (await lib('jszip')).loadAsync(await clean.arrayBuffer()); text = ''; for (const f of Object.values(zip.files)) text += (await f.async('nodebuffer')).toString('latin1'); assert.match(text, /Cara Maria Rossi/); }
        assert.doesNotMatch(text, SECRET, n);
    }
});

test('hidden data: other values are written, and the picture itself does not change', async () => {
    const f = { title: 'Città è', author: 'Anna', copyright: 'CC', date: '2020-02-03T04:05', place: { lat: -33.8568, lng: 151.2153 } };
    for (const n of ['foto.jpg', 'foto.png', 'foto.webp', 'semplice.webp', 'canto.mp3', 'canto.flac', 'tesi.pdf', 'lettera.docx']) {
        const x = await meta.inspect(await meta.rewrite(open(n), f, lib), lib);
        assert.equal(x.fields.title, f.title, n); assert.equal(x.fields.author, 'Anna', n);
        if (x.can.includes('place')) { assert.deepEqual(x.fields.place, f.place, n); assert.equal(x.fields.date, f.date, n); assert.ok(!x.found.some((k) => ['maker', 'serial', 'tail'].includes(k.k)), n); }
    }
    const jpg = await bytes(open('foto.jpg')), out = await bytes(await meta.rewrite(open('foto.jpg'), null, lib)), scan = (b) => b.subarray(b.indexOf(Buffer.from([0xff, 0xda])), b.indexOf(Buffer.from([0xff, 0xd9])));
    assert.ok(scan(jpg).equals(scan(out)));
});

test('hidden data: a file that is broken, cut short or unknown says so and is not touched', async () => {
    await assert.rejects(meta.inspect(new Blob(['ciao']), lib), /type/);
    await assert.rejects(meta.inspect(new Blob([]), lib), /type/);
    for (const n of fs.readdirSync(FIX)) {
        const b = await bytes(open(n));
        for (const part of [0.2, 0.5, 0.9]) { try { await meta.inspect(new Blob([b.subarray(0, b.length * part)]), lib); } catch (e) { assert.ok(e instanceof Error, n); } }   // no endless loop
    }
});

test('coordinates: written by hand or inside the link of a map', () => {
    const { coords } = require(`${JS}/mappe.js`);
    for (const s of ['45.4642, 9.19', '45.4642 9.19', 'https://www.google.com/maps/@45.4642,9.19,15z', 'https://maps.google.com/?q=45.4642,9.19', 'https://www.openstreetmap.org/#map=16/45.4642/9.19', 'https://www.google.com/maps/place/Duomo/@45.1,9.1,17z/data=!3m1!3d45.4642!4d9.19']) assert.deepEqual(coords(s), { lat: 45.4642, lng: 9.19 }, s);
    for (const s of ['Milano', '95, 9', '45', '']) assert.equal(coords(s), null, s);
});

test('pages of a PDF, fingerprints, percentages, text', () => {
    const { pages } = tool('pdf'), { pasted } = tool('impronta'), { num, calc } = tool('percentuali'), { does } = tool('testo');
    assert.deepEqual([pages('1 - 3, 5', 9), pages('9-7', 9), pages('4-', 6), pages('', 2), pages('1 3', 5)], [[0, 1, 2, 4], [8, 7, 6], [3, 4, 5], [0, 1], [0, 2]]);
    for (const x of ['0', '4', 'a', '-2', ',']) assert.equal(pages(x, 3), null, x);
    assert.equal(pasted('SHA256 (a.iso) = ' + 'AB'.repeat(32)).kind, 'SHA-256'); assert.equal(pasted('ab:'.repeat(20)).kind, 'SHA-1'); assert.equal(pasted('abc'), null);
    assert.deepEqual(['1.234,50', '1,234.50', '19,90', '20%', '1.000.000', 'a'].map(num), [1234.5, 1234.5, 19.9, 20, 1e6, NaN]);
    assert.deepEqual([calc.of(20, 150), calc.change(80, 100), calc.minus(122, 22), calc.what(1, 0)], [[30], [25], [100, 22], [null]]);
    assert.equal(does.join('una pa-\nrola\ndue\n\ntre'), 'una parola due\n\ntre');
    assert.equal(does.sort('b10\nb2\nà'), 'à\nb2\nb10'); assert.equal(does.twice('a\nb\na'), 'a\nb'); assert.equal(does.phrase('CIAO. come VA?'), 'Ciao. Come va?');
});

test('subnets', () => {
    const { read, net, split } = tool('reti'), of = (s) => net(read(s));
    let x = of('192.168.1.10 255.255.255.0'); assert.deepEqual([x.network, x.broadcast, x.from, x.to, x.hosts, x.wildcard, x.kind], ['192.168.1.0', '192.168.1.255', '192.168.1.1', '192.168.1.254', 254, '0.0.0.255', 'private']);
    x = of('172.20.1.1/20'); assert.deepEqual([x.network, x.mask, x.hosts], ['172.20.0.0', '255.255.240.0', 4094]);
    assert.deepEqual([of('1.2.3.4/31').hosts, of('1.2.3.4/32').hosts, of('8.8.8.8/0').network, of('172.32.0.1/16').kind], [2, 1, '0.0.0.0', 'public']);
    for (const s of ['1.2.3', '300.1.1.1/8', '1.1.1.1/33', '1.1.1.1 255.0.255.0', '']) assert.equal(read(s), null, s);
    assert.deepEqual(split(read('10.0.0.9').ip, 24, 26).list.map((n) => n.network), ['10.0.0.0', '10.0.0.64', '10.0.0.128', '10.0.0.192']);
});

test('equations: exact solutions', () => {
    const { read, solve } = tool('equazioni'), x = (s) => { const r = solve(read(s)); return [r.kind, ...r.x].join(' | '); };
    for (const [s, want] of [['2x²-3x+1=0', 'two | 1/2 | 1'], ['x^2=2', 'two | −√2 | √2'], ['x^2+x+1=0', 'complex | (−1 − i√3) / 2 | (−1 + i√3) / 2'], ['x2 - 4x + 4 = 0', 'one | 2'], ['3x+5=2x-1', 'one | −6'], ['x/2+1/3=0', 'one | −2/3'], ['1,5x = 3', 'one | 2'], ['x=x', 'all'], ['x=x+1', 'none'], ['3x^2+6x-1=0', 'two | (−3 − 2√3) / 3 | (−3 + 2√3) / 3'], ['2x²-8=0', 'two | −2 | 2']]) assert.equal(x(s), want, s);
    for (const s of ['', 'x+', 'x^3=1', '2y=1', 'x==1', 'x/0=1', '<b>']) assert.equal(read(s), null, s);
    for (let i = 0; i < 400; i++) {   // the solutions, put back into the equation, give zero
        const [a, b, c] = [1, 1, 1].map(() => Math.floor(Math.random() * 41) - 20), e = read(`${a}x^2+${b}x+${c}=0`.replace(/\+-/g, '-'));
        for (const v of solve(e).about) assert.ok(Math.abs(e.a * v * v + e.b * v + e.c) < 1e-6, [a, b, c].join());
    }
});

test('in a browser: the new tools work on a small phone, and no file is sent', { skip: !chromium && 'Playwright missing' }, async () => {
    const site = await startSite(), b = await chromium.launch();
    try {
        const p = await b.newPage({ viewport: { width: 360, height: 740 }, locale: 'it-IT' }), errors = [], sent = [];
        p.setDefaultTimeout(8000);
        p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        p.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
        const narrow = async (t) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t + ' is wider than the phone');
        const go = async (t) => { await p.goto(`${site.base}/pages/strumenti.php?tool=${t}&lang=it`); await narrow(t); };
        const saved = async (link) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(link)]); return [d.suggestedFilename(), new Blob([fs.readFileSync(await d.path())])]; };
        await go('metadati');
        await p.setInputFiles('.im-file', ['foto.jpg', 'tesi.pdf', 'lettera.docx'].map((n) => path.join(FIX, n)));
        await p.waitForSelector('.mt-list li:nth-child(3) .mt-btns'); await narrow('metadati, files');
        assert.match(await p.textContent('.mt-list li:first-child'), /LuogoVedi|Luogo45\.4642, 9\.19/);
        await p.click('text=Togli tutto da tutti'); await p.waitForSelector('.mt-list li:nth-child(3) .mt-out a[download]');
        for (const i of [1, 2, 3]) { const [, f] = await saved(`.mt-list li:nth-child(${i}) .mt-out a[download]`); assert.deepEqual((await meta.inspect(f, lib)).found.filter((x) => x.k !== 'inside'), []); }
        await p.click('.mt-list li:first-child .mt-btns .ghost'); await p.fill('.mt-edit input[maxlength="500"]', 'niente'); await p.click('.mt-edit .btn'); assert.match(await p.textContent('.mt-edit .bad'), /due numeri/);
        await p.fill('.mt-edit input[maxlength="500"]', '41.9, 12.5'); await narrow('metadati, edit'); await p.click('.mt-edit .btn'); await p.waitForSelector('text=contiene solo questi dati');
        const [name, f] = await saved('.mt-list li:first-child .mt-out a[download]'); assert.equal(name, 'foto.jpg'); assert.deepEqual((await meta.inspect(f, lib)).fields.place, { lat: 41.9, lng: 12.5 });
        await go('pdf');
        await p.setInputFiles('.im-file', ['tesi.pdf', 'foto.jpg', 'foto.png'].map((n) => path.join(FIX, n)));
        await p.waitForSelector('.pf-list li:nth-child(3)'); await narrow('pdf, files');
        await p.click('.pf-list li:nth-child(3) [aria-label="Più su"]'); assert.match(await p.textContent('.pf-list li:nth-child(2)'), /foto\.png/);
        await p.fill('.pf-list li:first-child input', '1,1'); await p.selectOption('.pf-list li:first-child select', '90'); await p.click('text=Crea il PDF'); await p.waitForSelector('.pf-out a');
        const [, made] = await saved('.pf-out a'), doc = await (await lib('pdf-lib')).PDFDocument.load(await made.arrayBuffer());
        assert.deepEqual(doc.getPages().map((x) => x.getRotation().angle), [90, 90, 0, 0]);
        await p.fill('.pf-list li:first-child input', '7'); await p.click('text=Crea il PDF'); assert.match(await p.textContent('#tool-pdf .bad'), /Controlla le pagine/);
        await go('impronta'); await p.setInputFiles('.im-file', path.join(FIX, 'foto.gif'));
        const sum = require('node:crypto').createHash('sha512').update(fs.readFileSync(path.join(FIX, 'foto.gif'))).digest('hex');
        await p.fill('.fp-row input', sum + '  foto.gif'); await p.waitForSelector('.fp-say.ok'); await narrow('impronta, result');
        await p.fill('.fp-row input', '0'.repeat(64)); await p.waitForSelector('.fp-say.no');
        await go('testo'); await p.fill('textarea', 'b\na\nb'); await p.click('button:text("Togli i doppioni")'); await p.click('button:text("Ordine alfabetico")'); assert.equal(await p.inputValue('textarea'), 'a\nb'); await p.click('button:text("Annulla")'); assert.equal(await p.inputValue('textarea'), 'b\na');
        await go('percentuali'); assert.match(await p.textContent('#tool-percentuali'), /costa *41,93 \(risparmi 17,97\)/);
        await go('reti'); await p.selectOption('#tool-reti select', '26'); assert.equal(await p.locator('#tool-reti tbody tr').count(), 4); await narrow('reti, table');
        await go('equazioni'); assert.match(await p.textContent('.eq-end'), /x₁ = 1\/2.*x₂ = 1/); await p.fill('.eq-in', '<img src=x>'); assert.match(await p.textContent('#tool-equazioni .bad'), /Non la capisco/);
        assert.deepEqual(errors, []); assert.deepEqual(sent.filter((u) => !/\/api\/(visit|stats|hit)/.test(u)), []);
    } finally { await b.close(); await site.stop(); }
});
