// tests/tessere.test.js — the loyalty cards (pages/tessere.php): which numbers fit which code, the bars, our reader; then in a real browser the whole way of a card:
// by hand, from a photo, from the camera, at the till, without internet, to another phone. Where ZXingReader is installed (zxing-cpp) it reads the screen of the
// till too: a reader that is not ours. Without it that check is skipped.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const C = require('../public/js/tessere-codici.js');

const zxing = (files) => spawnSync('ZXingReader', ['-single', '-json', ...files], { encoding: 'utf8' });
const hasZxing = !spawnSync('ZXingReader', ['-version']).error;

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('the page: the camera is allowed, both languages, in the site map', async () => {
    const r = await fetch(site.base + '/pages/tessere.php?lang=it'), t = await r.text();
    assert.equal(r.status, 200); assert.match(r.headers.get('permissions-policy'), /camera=\(self\), microphone=\(\)/);
    assert.match(t, /<h1>Tessere<\/h1>/); assert.match(t, /Restano solo su questo telefono/); assert.match(t, /mai il numero di una carta di pagamento/);
    assert.match(await (await fetch(site.base + '/pages/tessere.php?lang=en')).text(), /<h1>My cards<\/h1>/);
    assert.ok((await (await fetch(site.base + '/sitemap.php')).text()).includes('/pages/tessere.php'));
});

test('which numbers fit: the check digit, the lengths, the characters', () => {
    for (const [f, s] of [['ean_13', '4006381333931'], ['ean_8', '96385074'], ['upc_a', '036000291452']]) {
        assert.ok(C.valid(f, s)); assert.equal(C.guess(s), f);
        const wrong = s.slice(0, -1) + (+s.at(-1) + 1) % 10;
        assert.ok(!C.valid(f, wrong) && !C.valid(f, s + '0')); assert.equal(C.guess(wrong), 'code_128'); assert.ok(C.slip(wrong) && !C.slip(s));
    }
    assert.equal(C.guess('ABC-123'), 'code_128'); assert.equal(C.guess('perché'), 'qr_code'); assert.equal(C.guess(''), null);
    assert.ok(C.valid('code_39', 'ABC-123') && !C.valid('code_39', 'abc') && !C.valid('code_39', 'A*B'));
    assert.ok(C.valid('itf', '123456') && !C.valid('itf', '12345')); assert.ok(!C.valid('x', '1') && !C.valid(undefined, '1'));
    assert.equal(C.tidy(' 4 006381-333931 '), '4006381333931'); assert.equal(C.tidy(' AB 12-3 '), 'AB 12-3');
});

test('the bars, module by module, as another program draws them (ZXingWriter)', () => {
    const draw = (f, s) => C.bars(f, s).map((n, i) => (i % 2 ? '0' : '1').repeat(n)).join('');
    assert.equal(draw('ean_13', '4006381333931'), '10100011010100111010111101111010001001011001101010100001010000101000010111010010000101100110101');
    assert.equal(draw('ean_8', '96385074'), '1010001011010111101111010110111010101001110111001010001001011100101');
    assert.equal(draw('upc_a', '036000291452'), '10100011010111101010111100011010001101000110101010110110011101001100110101110010011101101100101');
    assert.equal(draw('code_128', '1234'), '110100111001011001110010001011000100100111101100011101011', 'digits two by two');
});

/** A picture of a code: `k` pixels for a module, turned by `deg`, grey and noisy like a photo. */
function picture(format, code, k, deg, W = 640, H = 640) {
    const bars = C.bars(format, code), row = bars.flatMap((n, i) => Array(n).fill(i % 2 ? 215 : 45)), data = new Uint8ClampedArray(W * H * 4), a = deg * Math.PI / 180, wide = row.length * k;
    let seed = 7;
    const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed / 0x7fffffff - 0.5) * 24; };
    const at = (x, y) => { const u = x * Math.cos(a) + y * Math.sin(a) + wide / 2, v = -x * Math.sin(a) + y * Math.cos(a); return Math.abs(v) < wide / 4 && u >= 0 && u < wide ? row[Math.floor(u / k)] : 215; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = 0; for (const [i, j] of [[0.2, 0.2], [0.7, 0.2], [0.2, 0.7], [0.7, 0.7]]) v += at(x + i - W / 2, y + j - H / 2) / 4;
        const p = (y * W + x) * 4; data[p] = data[p + 1] = data[p + 2] = v * (0.8 + 0.2 * x / W) + noise(); data[p + 3] = 255;
    }
    return { data, width: W, height: H };
}
test('our reader: straight, tilted, sideways, upside down; nothing where there is nothing', () => {
    for (const [f, s] of [['ean_13', '8001234567897'], ['ean_8', '96385074'], ['upc_a', '036000291452'], ['code_128', 'Tessera 0012345678'], ['code_128', '99'], ['code_128', '1234567']]) {
        assert.ok(C.valid(f, s), s);
        for (const deg of [0, 8, 90, 180, 263]) assert.deepEqual(C.readBars(picture(f, s, 3, deg)), { format: f, code: s }, `${s} ${deg}°`);
    }
    assert.equal(C.readBars(picture('code_39', 'ABC-123', 3, 0)), null);
    const p = picture('ean_13', '8001234567897', 3, 0); p.data.fill(200); assert.equal(C.readBars(p), null);
});

test('in the browser', { skip: !chromium && 'Playwright missing' }, async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-tessere-')), url = site.base + '/pages/tessere.php';
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625, locale: 'it-IT' };
    const CARDS = [['Supermercato', 'ean_13', '4006381333931'], ['Ottica', 'ean_8', '96385074'], ['America', 'upc_a', '036000291452'], ['Libreria', 'code_128', '00012345678901234567'], ['Lunga', 'code_128', 'CLIENTE-2026-ABCDEF-998877'],
        ['Profumeria', 'code_39', 'ABC-12345'], ['Giochi', 'itf', '12345678901234'], ['Palestra', 'qr_code', 'https://example.com/socio/perché']];
    const kept = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vb_tessere') || '[]'));
    const add = async (p, [name, format, code], pick = false) => {
        await p.click('#ts-add'); await p.fill('#ts-code', code); if (pick) await p.selectOption('#ts-kind', format);
        await p.fill('#ts-name', name); await p.click('#ts-form [type=submit]'); await p.waitForSelector('#ts-home:not([hidden])');
    };
    const b = await chromium.launch();
    try {
        await t.test('by hand, then at the till: whole pixels, and another reader reads every one', async (t2) => {
            const p = await (await b.newContext(phone)).newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message));
            await p.addInitScript(() => { window.awake = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.awake++; return { released: false, release: async () => { window.awake--; } }; } } }); });
            await p.goto(url); assert.ok(await p.isVisible('#ts-none'));
            for (const c of CARDS) await add(p, c, !['ean_13', 'ean_8', 'upc_a'].includes(c[1]));
            assert.deepEqual((await kept(p)).map((c) => [c.name, c.format, c.code]), [...CARDS].sort((x, y) => x[0].localeCompare(y[0])));
            await p.reload(); assert.equal(await p.locator('.ts-list button').count(), CARDS.length);
            const shots = [];
            for (const [name, format, code] of CARDS) {
                await p.click(`.ts-list button:has(b:text-is("${name}"))`); await p.waitForSelector('#ts-show[open]');
                const file = path.join(dir, name + '.png'), sharp = await p.evaluate(() => { const c = document.getElementById('ts-big'), r = c.getBoundingClientRect(); return [r.width * devicePixelRatio - c.width, r.height * devicePixelRatio - c.height, r.left, innerWidth - r.right]; });
                assert.ok(Math.abs(sharp[0]) < 0.6 && Math.abs(sharp[1]) < 0.6, name + ': a pixel of the drawing is a pixel of the screen'); assert.ok(sharp[2] >= 0 && sharp[3] >= 0, name + ' fits');
                await p.screenshot({ path: file }); shots.push([file, format, code]); assert.equal(await p.evaluate(() => window.awake), 1, 'the screen stays on');
                await p.goBack(); await p.waitForSelector('#ts-show:not([open])', { state: 'attached' });   // the Back button of the phone closes it, and stays here
                await p.waitForFunction(() => window.awake === 0);   // the "close" event comes a moment after the dialog is closed
            }
            assert.ok(p.url().includes('tessere.php')); assert.deepEqual(errors, []);
            await t2.test('ZXing', { skip: !hasZxing && 'ZXingReader is not installed' }, () => {
                const out = zxing(shots.map((s) => s[0])).stdout.trim().split('\n').map((l) => JSON.parse(l));
                assert.deepEqual(out.map((o) => [o.Format.replace(/ (Standard|Extended|Model 2)$/, '').replace('QR Code', 'QR'), o.Text]), shots.map(([, f, s]) => (f === 'upc_a' ? ['EAN-13', '0' + s] : [C.FORMATS[f], s])));   // a UPC-A is an EAN-13 that starts with 0
            });
            // a wrong last digit is said, and the same code again keeps one card with the new name
            await p.click('#ts-add'); await p.fill('#ts-code', '4006381333932'); assert.match(await p.textContent('#ts-err'), /ultima cifra/);
            await p.selectOption('#ts-kind', 'ean_13'); assert.match(await p.textContent('#ts-err'), /EAN-13/); await p.click('#ts-cancel');
            await add(p, ['Alimentari', 'ean_13', '4 006381 333931']); assert.equal((await kept(p)).length, CARDS.length);
            // change and delete
            await p.click('.ts-list button:has-text("Alimentari")'); await p.click('#ts-edit'); await p.fill('#ts-name', '<b>Bottega</b>'); await p.check('input[value=pink]', { force: true }); await p.click('#ts-form [type=submit]');
            assert.equal(await p.textContent('.ts-list [data-colour=pink] b'), '<b>Bottega</b>');
            await p.click('.ts-list button:has-text("Bottega")'); await p.click('#ts-edit'); p.once('dialog', (d) => d.accept()); await p.click('#ts-del');
            assert.equal((await kept(p)).length, CARDS.length - 1);
            await p.context().close();
        });

        await t.test('without internet the page and the cards are there; a file takes them to another phone, twice is once', async () => {
            const c = await b.newContext({ ...phone, acceptDownloads: true }), p = await c.newPage();
            await p.goto(url); await add(p, CARDS[0]); await add(p, CARDS[3]);
            for (let i = 0; i < 60 && !await p.evaluate(async () => { const s = await caches.open('vb-giochi-1'); return (await s.keys()).some((k) => k.url.includes('/js/tessere.js')) && !!(await s.match(location.origin + '/pages/tessere.php')); }); i++) await p.waitForTimeout(250);
            await c.setOffline(true); await p.reload();
            await p.click('.ts-list button:has-text("Supermercato")'); assert.ok(await p.isVisible('#ts-big')); await p.click('#ts-close'); await c.setOffline(false);
            await p.click('.ts-more summary');
            const [d] = await Promise.all([p.waitForEvent('download'), p.click('#ts-save')]), file = path.join(dir, d.suggestedFilename()); await d.saveAs(file);
            const other = await (await b.newContext(phone)).newPage(); await other.goto(url); await other.click('.ts-more summary');
            for (const n of [2, 0]) { await other.setInputFiles('#ts-open', file); await other.waitForFunction((x) => document.getElementById('ts-msg').textContent.includes(`: ${x}.`), n); }
            assert.deepEqual(await kept(other), await kept(p));
            for (const bad of ['no', '{"cards":1}', 'null']) { await other.setInputFiles('#ts-open', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(bad) }); await other.waitForFunction(() => /non è un file/.test(document.getElementById('ts-msg').textContent)); }
            await other.setInputFiles('#ts-open', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ cards: [{ name: 'x', format: 'ean_13', code: '123' }, { name: 'y', format: '__proto__', code: '1' }, null] })) });
            await other.waitForFunction(() => document.getElementById('ts-msg').textContent.includes(': 0.')); assert.equal((await kept(other)).length, 2);
            await c.close(); await other.context().close();
        });

        /** What a camera or a photo sees: the points of a card, one byte each. */
        const grey = (format, code) => { const q = picture(format, code, 4, 4, 640, 480); return Buffer.from(q.data.filter((_, i) => i % 4 === 0)); };
        await t.test('from a photo, bars and QR; with the reader of the browser where there is one', async () => {
            const p = await (await b.newContext(phone)).newPage(); await p.goto(url); await p.click('#ts-add');
            const png = async (g) => Buffer.from((await p.evaluate(([bytes, w, h]) => { const raw = atob(bytes); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { d.data.fill(raw.charCodeAt(i), i * 4, i * 4 + 3); d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); return c.toDataURL().split(',')[1]; }, [g.toString('base64'), 640, 480])), 'base64');
            const photo = async (buffer) => { await p.setInputFiles('#ts-photo', { name: 'a.png', mimeType: 'image/png', buffer }); };
            await photo(await png(Buffer.alloc(640 * 480, 200))); await p.waitForFunction(() => /non trovo/.test(document.getElementById('ts-say').textContent));
            await photo(await png(grey('ean_13', '8001234567897'))); await p.waitForFunction(() => document.getElementById('ts-code').value === '8001234567897'); assert.equal(await p.inputValue('#ts-kind'), 'ean_13');
            await p.fill('#ts-name', 'Uno'); await p.click('#ts-form [type=submit]');
            await add(p, CARDS[7], true); await p.click('.ts-list button:has-text("Palestra")'); const qr = await p.screenshot(); await p.click('#ts-close');
            await p.click('#ts-add'); await photo(qr); await p.waitForFunction((x) => document.getElementById('ts-code').value === x, CARDS[7][2]); assert.equal(await p.inputValue('#ts-kind'), 'qr_code');
            await p.addInitScript(() => { window.BarcodeDetector = class { constructor(o) { window.asked = o.formats; } static async getSupportedFormats() { return ['aztec', 'code_39', 'ean_13']; } async detect() { return [{ format: 'aztec', rawValue: 'x' }, { format: 'code_39', rawValue: 'ABC-1' }]; } }; });
            await p.reload(); await p.click('#ts-add'); await photo(await png(Buffer.alloc(640 * 480, 200))); await p.waitForFunction(() => document.getElementById('ts-code').value === 'ABC-1');
            assert.deepEqual(await p.evaluate(() => window.asked), ['code_39', 'ean_13']); assert.equal(await p.inputValue('#ts-kind'), 'code_39');
            await p.context().close();
        });

        await t.test('from the camera: it reads, turns itself off, and is off after Back, a link or a hidden page', async () => {
            const film = path.join(dir, 'camera.y4m'), frame = (g) => Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\nFRAME\n'), g, Buffer.alloc(640 * 480 / 2, 128)]);
            for (const [what, reads] of [[grey('code_128', 'SOCIO-0042'), true], [Buffer.alloc(640 * 480, 180), false]]) {
                fs.writeFileSync(film, frame(what));
                const cam = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + film] }), p = await (await cam.newContext(phone)).newPage();
                await p.addInitScript(() => { const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.tracks = []; navigator.mediaDevices.getUserMedia = async (o) => { const s = await real(o); window.tracks.push(...s.getTracks()); return s; }; addEventListener('pagehide', () => sessionStorage.setItem('was', window.tracks.at(-1).readyState), true); });
                const off = () => p.waitForFunction(() => window.tracks.length && window.tracks.every((x) => x.readyState === 'ended'), null, { timeout: 8000 }), live = (n) => p.waitForFunction((x) => window.tracks.length === x && window.tracks.at(-1).readyState === 'live', n, { timeout: 8000 });
                await p.goto(url); await p.click('#ts-add'); await p.click('#ts-scan');
                if (reads) {
                    await p.waitForFunction(() => document.getElementById('ts-code').value === 'SOCIO-0042', null, { timeout: 15000 }); await off();
                    assert.equal(await p.inputValue('#ts-kind'), 'code_128'); assert.ok(await p.isHidden('#ts-view'));
                } else {
                    await live(1); await p.click('#ts-scan'); await off();
                    await p.click('#ts-scan'); await live(2); await p.goBack(); await off(); assert.ok(await p.isVisible('#ts-form'), 'Back turns the camera off first');
                    await p.goBack(); await p.waitForSelector('#ts-home:not([hidden])'); await p.click('#ts-add'); await p.click('#ts-scan'); await live(3);
                    const hide = (h) => p.evaluate((x) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, h);
                    await hide(true); await off(); await hide(false); await live(4);   // back on the page it goes on
                    await p.click('.desknav a'); await p.waitForURL(/giochi\.php/); assert.equal(await p.evaluate(() => sessionStorage.getItem('was')), 'ended');
                }
                await cam.close();
            }
            const p = await (await b.newContext(phone)).newPage(); await p.goto(url); await p.click('#ts-add'); await p.click('#ts-scan');   // no camera at all
            await p.waitForFunction(() => /fotocamera (non parte|è bloccata)/.test(document.getElementById('ts-say').textContent)); assert.equal(await p.textContent('#ts-scan'), 'Inquadra il codice');
            await p.context().close();
        });
    } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
