// tests/scansiona.test.js — the page that reads the QR of a room: which texts are a room, the headers, the buttons that lead there; in a real browser
// with a false camera that films a QR, with a photo, with a QR of something else and without a camera
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const { roomLink } = require('../public/js/scansiona.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('only a room becomes a link, and always inside this site', () => {
    assert.equal(roomLink('https://talvera.site/pages/vergogna.html?room=ABCD'), 'vergogna.html?room=ABCD');
    assert.equal(roomLink(' https://talvera.site/pages/nascondino.php?room=ABCD&lang=it\n'), 'nascondino.php?room=ABCD');
    assert.equal(roomLink('https://evil.example/pages/spia.html?room=ABCD'), 'spia.html?room=ABCD', 'the address in front does not matter: it opens here');
    for (const x of ['', 'ABCD', 'https://evil.example/', 'javascript:alert(1)', 'https://talvera.site/pages/spia.html', 'https://talvera.site/pages/../x.html?room=ABCD',
        'https://talvera.site/pages/a/b.html?room=ABCD', 'https://talvera.site/pages/spia.html?room=<b>', 'https://talvera.site/pages/spia.html?room=AB', 'WIFI:S:casa;T:WPA;P:x;;', null]) assert.equal(roomLink(x), null, String(x));
});

test('the camera is allowed on this page only; the home, the games and every party game lead to it', async () => {
    const r = await fetch(site.base + '/pages/scansiona.php');
    assert.equal(r.status, 200); assert.match(r.headers.get('permissions-policy'), /camera=\(self\), microphone=\(\)/);
    for (const p of ['/', '/pages/giochi.php']) assert.match(await (await fetch(site.base + p)).text(), /href="[^"]*pages\/scansiona\.php"/, p);
    assert.match(read('js/spia/app.js'), /href: 'scansiona\.php'/);
    for (const f of ['i18n', 'i18n-es', 'i18n-fr', 'i18n-de']) assert.match(read(`js/spia/${f}.js`), /scan_btn: "/, f);
});

/** The points of a QR with this text, `size` pixels wide, on white: one byte each. */
function picture(text, size) {
    const box = {}; vm.runInNewContext(read('js/vendor/qrcode.js') + ';this.q = qrcode;', box);
    const q = box.q(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount() + 8, out = Buffer.alloc(size * size, 235);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = Math.floor(y * n / size) - 4, c = Math.floor(x * n / size) - 4;
        if (r >= 0 && c >= 0 && r < n - 8 && c < n - 8 && q.isDark(r, c)) out[y * size + x] = 16;
    }
    return out;
}

test('in the browser', { skip: !chromium && 'Playwright missing' }, async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-qr-')), size = 480;
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };
    /** A browser whose camera films this QR (null = no camera). */
    const film = async (text) => {
        const args = [];
        if (text) {
            const file = path.join(dir, 'camera.y4m');
            fs.writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${size} H${size} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), picture(text, size), Buffer.alloc(size * size / 2, 128)]));
            args.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + file);
        }
        const b = await chromium.launch({ args }), p = await (await b.newContext(phone)).newPage();
        return { b, p };
    };
    const message = (p, k) => p.waitForSelector(`[data-msg="${k}"]:not([hidden])`, { timeout: 15000 });
    try {
        await t.test('from the games to the room, only with the camera', async () => {
            const { b, p } = await film(site.base + '/pages/vergogna.html?room=ZZZZ');
            await p.goto(site.base + '/pages/giochi.php'); await p.click('.scan-btn');
            await p.waitForURL(/\/pages\/vergogna\.html/, { timeout: 15000 });
            await p.goBack(); await p.waitForURL(/giochi\.php/, { timeout: 8000 });   // Back from the room does not turn the camera on again
            await b.close();
        });
        await t.test('a QR of something else says so and the camera goes on', async () => {
            const { b, p } = await film('https://example.com/menu');
            await p.goto(site.base + '/pages/scansiona.php'); await message(p, 'notroom');
            assert.ok(p.url().endsWith('/pages/scansiona.php')); assert.ok(await p.evaluate(() => document.getElementById('scan-video').srcObject.active));
            await b.close();
        });
        await t.test('leaving the page turns the camera off before the next page comes, also while it is still starting', async () => {
            const { b, p } = await film('https://example.com/menu');
            await p.addInitScript(() => {
                const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
                navigator.mediaDevices.getUserMedia = async (o) => { const s = await real(o); await new Promise((ok) => setTimeout(ok, window.slow || 0)); window.track = s.getTracks()[0]; return s; };
                window.addEventListener('pagehide', () => sessionStorage.setItem('was', window.track.readyState), true);
            });
            await p.goto(site.base + '/pages/scansiona.php'); await message(p, 'notroom');
            assert.equal(await p.evaluate(() => window.track.readyState), 'live');
            await p.click('.scan-go a'); await p.waitForURL(/giochi\.php/);
            assert.equal(await p.evaluate(() => sessionStorage.getItem('was')), 'ended');
            await p.addInitScript(() => { window.slow = 1200; });
            await p.goto(site.base + '/pages/scansiona.php'); await p.waitForTimeout(200);
            await p.evaluate(() => window.dispatchEvent(new Event('beforeunload')));
            await p.waitForFunction(() => window.track && window.track.readyState === 'ended', null, { timeout: 8000 });
            assert.ok(await p.isHidden('[data-msg="nocam"]'));
            await b.close();
        });
        await t.test('Back turns the camera off first, then goes back; opened by itself it goes to the games', async () => {
            const { b, p } = await film('https://example.com/menu');
            await p.goto(site.base + '/pages/novita.php'); await p.goto(site.base + '/pages/scansiona.php'); await message(p, 'notroom');
            await p.evaluate(() => { window.track = document.getElementById('scan-video').srcObject.getTracks()[0]; history.back(); });
            await p.waitForFunction(() => window.track.readyState === 'ended' && location.pathname.endsWith('scansiona.php'), null, { polling: 20, timeout: 3000 });
            await p.waitForURL(/novita\.php/, { timeout: 8000 });
            const [q] = await Promise.all([p.waitForEvent('popup'), p.evaluate(() => { window.open('scansiona.php'); })]); await message(q, 'notroom');   // a tab with nothing behind
            await q.evaluate(() => history.back()); await q.waitForURL(/giochi\.php/, { timeout: 8000 });
            await b.close();
        });
        await t.test('without a camera: a photo does the same, one with no QR says so', async () => {
            const { b, p } = await film(null);
            await p.goto(site.base + '/pages/scansiona.php'); await p.waitForSelector('.scan-view.off', { state: 'attached' });
            const png = async (text) => Buffer.from((await p.evaluate(([bytes, n]) => {
                const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n);
                for (let i = 0; i < n * n; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = bytes ? bytes[i] : 200; d.data[i * 4 + 3] = 255; }
                x.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1];
            }, [text && [...picture(text, 300)], 300])), 'base64');
            await p.setInputFiles('#scan-photo', { name: 'a.png', mimeType: 'image/png', buffer: await png(null) }); await message(p, 'nophoto');
            await p.setInputFiles('#scan-photo', { name: 'b.png', mimeType: 'image/png', buffer: await png('https://talvera.site/pages/spia.html?room=ZZZZ') });
            await p.waitForURL(/\/pages\/spia\.html/, { timeout: 15000 });
            await b.close();
        });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
