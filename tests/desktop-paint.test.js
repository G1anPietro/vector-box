// tests/desktop-paint.test.js — Paint on the desktop (js/os-paint.js): drawing with the mouse and with a finger, bucket, undo, and how a drawing is kept:
// one small PNG in IndexedDB, written over at every save, never in localStorage nor on the server (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
const open = async (options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', reducedMotion: 'reduce', ...options })).newPage();
    p.errors = []; p.posts = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('request', (r) => { if (r.method() !== 'GET') p.posts.push(r.url()); });
    await p.goto(site.base + '/desktop.php'); await p.evaluate(() => closeWindow('win-terminal'));
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const tool = (p, name) => p.click(`[data-tool="${name}"]`), ink = (p, hex) => p.click(`[data-ink="${hex}"]`);
const RED = '#e02020', BLUE = '#2f6fe0', GREEN = '#35b54a';
/** Draws through these points of the sheet (its own points, not those of the screen). */
const draw = async (p, ...points) => {
    const all = await p.evaluate((q) => { const s = document.getElementById('paint-sheet'), r = s.getBoundingClientRect(); return q.map(([x, y]) => [r.x + (x + 0.5) * r.width / s.width, r.y + (y + 0.5) * r.height / s.height]); }, points);
    await p.mouse.move(...all[0]); await p.mouse.down(); for (const q of all.slice(1)) await p.mouse.move(...q, { steps: 4 }); await p.mouse.up();
};
const dot = (p, x, y) => p.evaluate(([a, b]) => '#' + [...document.getElementById('paint-sheet').getContext('2d').getImageData(a, b, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join(''), [x, y]);
const sheet = (p) => p.evaluate(() => document.getElementById('paint-sheet').toDataURL());
const state = (p) => p.textContent('#paint-status');
const desk = (p) => p.evaluate(() => JSON.parse(localStorage.vectorbox_vfs)['~'].children.Desktop.children);
/** Every place of the bytes, with its size. */
const bytes = (p) => p.evaluate(async () => { const db = await new Promise((ok) => { const r = indexedDB.open('vb_os'); r.onsuccess = () => ok(r.result); }), get = (q) => new Promise((ok) => { q.onsuccess = () => ok(q.result); }), s = db.transaction('bytes').objectStore('bytes'), out = {}; for (const k of await get(s.getAllKeys())) out[k] = (await get(s.get(k))).size; db.close(); return out; });
const closed = (p) => p.waitForFunction(() => !document.getElementById('os-ask').open);
const saved = (p) => p.waitForFunction(() => /only in this browser/.test(document.getElementById('paint-state').textContent));
const saveAs = async (p, name) => { await p.locator('#os-ask').waitFor(); await p.fill('#ask-field', name); await p.click('#ask-yes'); await closed(p); await saved(p); };
const onDesk = (p, name) => p.locator(`.os-icons [data-name="${name}"]`);
const menu = (p, text) => p.locator('#os-context').getByRole('menuitem', { name: text, exact: true }).click();
const paint = async (p) => { await p.click('.os-icons [data-open="win-paint"]'); await p.waitForFunction(() => document.getElementById('paint-sheet').width > 0); };

test('the tools: hard edges, no hole for the bucket, undo and redo give back every point', opts, async () => {
    const p = await open(); await paint(p);
    const blank = await sheet(p);
    await ink(p, RED); await draw(p, [20, 20], [120, 60]);
    assert.equal(await dot(p, 20, 20), RED);
    await tool(p, 'line'); await draw(p, [20, 100], [200, 10], [200, 100]);
    assert.equal(await dot(p, 110, 100), RED); assert.equal(await dot(p, 150, 35), '#ffffff', 'only the last position of a line stays');
    // the colours on the sheet are exactly those chosen: nothing in between
    const colours = () => p.evaluate(() => { const s = document.getElementById('paint-sheet'); return new Set(new Uint32Array(s.getContext('2d').getImageData(0, 0, s.width, s.height).data.buffer)).size; });
    assert.equal(await colours(), 2);

    await p.click('#paint-new'); await p.click('#ask-other'); await closed(p); await p.waitForFunction(() => document.getElementById('paint-undo').disabled);
    for (const size of [2, 5, 22]) for (const [w, h] of [[4, 3], [31, 200], [200, 31], [90, 90], [301, 7]]) {
        await p.click(`[data-size="${size}"]`);
        await ink(p, RED); await tool(p, 'oval'); await draw(p, [100, 100], [100 + w, 100 + h]);
        await ink(p, BLUE); await tool(p, 'bucket'); await draw(p, [100 + (w >> 1), 100 + (h >> 1)]);
        assert.equal(await dot(p, 5, 5), '#ffffff', `the colour got out of an ellipse ${w} x ${h}, ${size} thick`);
        await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z');
    }
    assert.equal(await sheet(p), blank);
    assert.match(await state(p), /Not saved yet · 720 × 480/, 'undone to the start: nothing changed');

    await tool(p, 'box'); await p.click('[data-size="5"]'); await draw(p, [300, 300], [400, 400]);
    await ink(p, GREEN); await tool(p, 'bucket'); await draw(p, [10, 10]);
    assert.deepEqual([await dot(p, 719, 479), await dot(p, 350, 350), await dot(p, 300, 350)], [GREEN, '#ffffff', BLUE]);
    await tool(p, 'eraser'); await draw(p, [0, 0], [40, 0]); assert.equal(await dot(p, 30, 0), '#ffffff');
    const full = await sheet(p);
    for (let i = 0; i < 3; i++) await p.click('#paint-undo');
    assert.equal(await sheet(p), blank); assert.ok(await p.isDisabled('#paint-undo'));
    for (let i = 0; i < 3; i++) await p.keyboard.press(i ? 'Control+y' : 'Control+Shift+z');
    assert.equal(await sheet(p), full);
    await end(p);
});

test('saved once and written over: one place in IndexedDB, small, nothing on the server; opened again after a reload', opts, async () => {
    const p = await open(); await paint(p); p.posts = [];
    await ink(p, RED); await draw(p, [50, 50], [300, 200], [600, 90]); await tool(p, 'bucket'); await ink(p, BLUE); await draw(p, [5, 470]);
    assert.match(await state(p), /changed/);
    await p.keyboard.press('Control+s'); await saveAs(p, 'cat');
    const first = (await desk(p))['cat.png'], keys = await bytes(p), look = await sheet(p);
    assert.deepEqual({ ...first, t: 0, blob: '', size: 0 }, { type: 'file', content: '', t: 0, blob: '', size: 0, mime: 'image/png', by: 'paint' });
    assert.deepEqual(keys, { [first.blob]: first.size });
    assert.ok(first.size < 20000, first.size + ' bytes');
    assert.ok(!await p.evaluate(() => Object.values(localStorage).some((v) => /data:image|base64/.test(v))));

    await p.waitForTimeout(20); await p.click('#paint-save'); await p.waitForTimeout(100);
    assert.equal((await desk(p))['cat.png'].t, first.t, 'nothing changed: nothing written');
    await tool(p, 'pencil'); await ink(p, GREEN); await draw(p, [100, 400], [500, 420]); await p.click('#paint-save'); await saved(p);
    const second = (await desk(p))['cat.png'];
    assert.equal(second.blob, first.blob); assert.ok(second.t > first.t);
    assert.deepEqual(await bytes(p), { [first.blob]: second.size }, 'over the old bytes');
    assert.deepEqual(p.posts, []);
    const now = await sheet(p); assert.notEqual(now, look);

    await p.reload(); await p.evaluate(() => { closeWindow('win-terminal'); closeWindow('win-paint'); openWindow('win-files'); });
    await p.locator('#files-side button', { hasText: 'Desktop' }).click();
    await p.locator('#files-list li[data-name="cat.png"] .item').dblclick(); await p.waitForFunction(() => document.getElementById('paint-name').textContent === 'Desktop/cat.png');
    assert.equal(await sheet(p), now); assert.ok(!await p.isVisible('#win-view'));
    // a new name, the same drawing
    await p.evaluate(() => closeWindow('win-files')); await onDesk(p, 'cat.png').focus(); await p.keyboard.press('F2'); await p.fill('#ask-field', 'dog.png'); await p.click('#ask-yes'); await closed(p);
    await p.waitForFunction(() => document.getElementById('paint-name').textContent === 'Desktop/dog.png');
    await end(p);
});

test('a copy has bytes of its own as soon as one of the two changes', opts, async () => {
    const p = await open(); await paint(p);
    await draw(p, [50, 50], [200, 200]); await p.keyboard.press('Control+s'); await saveAs(p, 'one.png');
    const before = await sheet(p);
    await p.click('#win-paint .win-btn-close');
    await onDesk(p, 'one.png').focus(); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v');
    assert.equal((await desk(p))['one (2).png'].blob, (await desk(p))['one.png'].blob);
    await onDesk(p, 'one (2).png').click(); await p.waitForFunction(() => /one \(2\)/.test(document.getElementById('paint-name').textContent));
    await tool(p, 'bucket'); await ink(p, GREEN); await draw(p, [700, 10]); await p.click('#paint-save'); await saved(p);
    const d = await desk(p); assert.notEqual(d['one (2).png'].blob, d['one.png'].blob);
    assert.equal(Object.keys(await bytes(p)).length, 2);
    await tool(p, 'pencil'); await draw(p, [10, 10]); await p.click('#paint-save'); await saved(p);
    assert.equal(Object.keys(await bytes(p)).length, 2, 'alone now: written over');
    await onDesk(p, 'one.png').click(); await p.waitForFunction(() => document.getElementById('paint-name').textContent === 'Desktop/one.png');
    assert.equal(await sheet(p), before, 'the original is as it was');
    await end(p);
});

test('it asks before a drawing is lost; with no room left it says so and keeps the drawing', opts, async () => {
    const p = await open(); await paint(p);
    await draw(p, [50, 50], [200, 200]); const mine = await sheet(p);
    await p.click('#win-paint .win-btn-close'); await p.click('#ask-no'); await closed(p);
    assert.ok(await p.isVisible('#win-paint')); assert.equal(await sheet(p), mine);
    await p.evaluate(() => { window.put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
    await p.click('#win-paint .win-btn-close'); await p.click('#ask-yes'); await p.fill('#ask-field', 'a.png'); await p.locator('#ask-list').waitFor(); await p.click('#ask-yes');
    await p.locator('#ask-text', { hasText: 'could not be saved' }).waitFor(); await p.click('#ask-yes'); await closed(p);
    assert.ok(await p.isVisible('#win-paint')); assert.equal(await sheet(p), mine); assert.match(await state(p), /Not saved yet · changed/); assert.equal(await onDesk(p, 'a.png').count(), 0);
    await p.evaluate(() => { IDBObjectStore.prototype.put = window.put; });
    await p.click('#win-paint .win-btn-close'); await p.click('#ask-yes'); await p.locator('#ask-list').waitFor(); await p.fill('#ask-field', 'a.png'); await p.click('#ask-yes');
    await p.waitForFunction(() => document.getElementById('win-paint').classList.contains('hidden')); assert.ok((await desk(p))['a.png'].size);
    await onDesk(p, 'a.png').click(); await p.waitForFunction(() => /a\.png/.test(document.getElementById('paint-name').textContent)); assert.equal(await sheet(p), mine);
    await draw(p, [300, 300]); await p.click('#win-paint .win-btn-close'); await p.click('#ask-other');
    await p.waitForFunction(() => document.getElementById('win-paint').classList.contains('hidden'));
    assert.equal(await p.evaluate(() => document.getElementById('paint-sheet').width), 0, 'closed: no memory used');
    await end(p);
});

test('pictures brought in: a photo becomes a new PNG and is not touched, a big one gets smaller, an SVG is not offered; the undo has a limit', opts, async () => {
    const p = await open();
    const make = (w, h, type) => p.evaluate(async ([a, b, t]) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'); g.fillStyle = '#2f6fe0'; g.fillRect(0, 0, a, b); return c.toDataURL(t).split(',')[1]; }, [w, h, type]).then((s) => Buffer.from(s, 'base64'));
    await p.evaluate(() => openWindow('win-files')); await p.locator('#files-side button', { hasText: 'Desktop' }).click();
    const [pick] = await Promise.all([p.waitForEvent('filechooser'), p.click('#files-in')]);
    await pick.setFiles([{ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await make(2400, 1200, 'image/jpeg') }, { name: 'draw.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') }]);
    await p.locator('#ask-text', { hasText: 'stay in this browser' }).waitFor(); await p.click('#ask-yes'); await closed(p); await p.evaluate(() => closeWindow('win-files'));
    await onDesk(p, 'draw.svg').click({ button: 'right' }); assert.equal(await p.locator('#os-context').getByRole('menuitem', { name: 'Open with Paint' }).count(), 0); await p.keyboard.press('Escape');
    const jpg = (await desk(p))['photo.jpg'];
    await onDesk(p, 'photo.jpg').click({ button: 'right' }); await menu(p, 'Open with Paint'); await p.waitForFunction(() => document.getElementById('paint-sheet').width === 2000);
    assert.equal(await p.evaluate(() => document.getElementById('paint-sheet').height), 1000);
    // 8 MB for every full sheet: the oldest steps go, the memory stays under 32
    await tool(p, 'bucket'); for (const c of [RED, GREEN, BLUE, RED, GREEN, BLUE]) { await ink(p, c); await draw(p, [5, 5]); }
    let n = 0; while (!await p.isDisabled('#paint-undo')) { await p.click('#paint-undo'); n++; }
    assert.equal(n, 4);
    await p.click('#paint-save'); await saveAs(p, 'photo');
    const d = await desk(p); assert.deepEqual(d['photo.jpg'], jpg); assert.equal(d['photo.png'].mime, 'image/png');
    await end(p);
});

test('on a phone: a finger draws and the page does not move, everything fits, "back" asks', opts, async () => {
    const p = await open(PHONE); await p.tap('.os-icons [data-open="win-paint"]'); await p.waitForFunction(() => document.getElementById('paint-sheet').width === 480);
    const cdp = await p.context().newCDPSession(p), b = await p.locator('#paint-sheet').boundingBox(), touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x: b.x + x, y: b.y + y, id })) });
    await touch('touchStart', [50, 50]); for (let i = 1; i <= 10; i++) await touch('touchMove', [50 + i * 10, 50 + i * 20]); await touch('touchMove', [150, 250], [300, 20]); await touch('touchEnd');
    const k = 480 / b.width;
    assert.equal(await dot(p, Math.floor(100 * k), Math.floor(150 * k)), '#000000'); assert.equal(await dot(p, Math.floor(300 * k), Math.floor(20 * k)), '#ffffff', 'a second finger draws nothing');
    for (const s of ['.files-bar', '.paint-tools', '.paint-sizes', '#paint-sheet', '.paint-inks', '#paint-status']) { const r = await p.locator('#win-paint ' + s).boundingBox(); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 390 && r.y + r.height <= 844, s + JSON.stringify(r)); }
    assert.ok((await p.locator('[data-tool="pencil"]').boundingBox()).height >= 44);
    const mine = await sheet(p);
    await p.tap('#win-paint .win-btn-back'); await p.locator('#os-ask').waitFor(); await p.tap('#ask-no'); await closed(p);
    await p.locator('#paint-sheet').waitFor(); assert.equal(await sheet(p), mine);
    await end(p);
});
