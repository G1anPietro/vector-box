// tests/desktop-app.test.js — what the desktop does with its files besides the File window (js/os-app.js, js/os-bytes.js): undo, dates and sorting, selections, the trash on the desk, the Notepad,
// files of the computer, links to pages, wallpapers, widgets, two tabs open at once (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
const page = async (ctx) => { const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.errors.push(m.text()); }); await p.goto(site.base + '/desktop.php'); await p.evaluate(() => closeWindow('win-terminal')); return p; };
const open = async (options = {}) => page(await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', locale: 'en-US', reducedMotion: 'reduce', ...options }));
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const names = (p) => p.locator('#files-list .n').allInnerTexts();
const item = (p, name) => p.locator(`#files-list li[data-name="${name}"] .item`);
const onDesk = (p, name) => p.locator(`.os-icons [data-name="${name}"]`);
const menu = (p, text) => p.locator('#os-context').getByRole('menuitem', { name: text, exact: true }).click();
const closed = (p) => p.waitForFunction(() => !document.getElementById('os-ask').open);
const answer = async (p, text) => { await p.locator('#os-ask').waitFor(); if (text !== undefined) await p.fill('#ask-field', text); await p.click('#ask-yes'); await closed(p); await p.waitForTimeout(50); };
/** Puts files in the tree as an old version of the desktop did (no date), or as they are given. */
const seed = (p, tree) => p.evaluate((t) => { for (const [path, v] of Object.entries(t)) { const all = path.split('/'), name = all.pop(); let d = fileSystem['~'].children; for (const n of all) d = (d[n] ??= { type: 'dir', children: {} }).children; d[name] = typeof v === 'string' ? { type: 'file', content: v } : v; } saveFileSystem(); }, tree);
const tree = (p) => p.evaluate(() => JSON.parse(localStorage.vectorbox_vfs)['~'].children);
const files = (p) => p.evaluate(() => openWindow('win-files'));
const mouse = async (p, from, to, keys = []) => { for (const k of keys) await p.keyboard.down(k); await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 3 }); await p.mouse.move(...to, { steps: 3 }); await p.mouse.up(); for (const k of keys) await p.keyboard.up(k); };
const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const bytes = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('vb_os'); r.onsuccess = () => { const q = r.result.transaction('bytes').objectStore('bytes').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((k) => k !== 'wallpaper').length); }; }; }));

test('Ctrl+Z and Ctrl+Y: a move, a new name, a copy, a new file, a delete; never while writing; what is gone for good stays gone', opts, async () => {
    const p = await open();
    await seed(p, { 'a.txt': 'one', 'box/b.txt': 'two' }); await files(p);
    await item(p, 'a.txt').click(); await p.keyboard.press('F2'); await answer(p, 'z.txt');
    await p.keyboard.press('Control+c'); await item(p, 'box').dblclick(); await p.keyboard.press('Control+v');
    assert.deepEqual(await names(p), ['b.txt', 'z.txt']);
    await item(p, 'b.txt').click(); await p.keyboard.press('Delete');
    assert.deepEqual(await names(p), ['z.txt']);
    await p.keyboard.press('Control+z'); assert.deepEqual(await names(p), ['b.txt', 'z.txt'], 'the delete');
    assert.equal((await tree(p)).box.children['b.txt'].was, undefined);
    await p.keyboard.press('Control+z'); assert.deepEqual(await names(p), ['b.txt'], 'the copy');
    await p.click('#files-up');
    await p.keyboard.press('Control+z'); assert.ok((await names(p)).includes('a.txt') && !(await names(p)).includes('z.txt'), 'the name');
    await p.keyboard.press('Control+y'); await p.keyboard.press('Control+y'); await p.keyboard.press('Control+y');
    assert.deepEqual(Object.keys((await tree(p)).box.children), ['z.txt'], 'all of it again');
    await p.keyboard.press('Control+Shift+z');   // nothing left to do again
    await item(p, 'z.txt').click({ button: 'right' }); await menu(p, 'Undo');
    assert.deepEqual(Object.keys((await tree(p)).box.children).sort(), ['b.txt', 'z.txt']);

    // in a text field Ctrl+Z is of the field
    await p.click('#files-new'); await p.fill('#ask-field', 'n.txt'); await p.press('#ask-field', 'Control+z'); await p.click('#ask-no');
    await seed(p, { 'box/c.txt': '3' }); await p.locator('#files-side button', { hasText: 'Home' }).click(); await item(p, 'box').dblclick();
    await item(p, 'c.txt').click(); await p.keyboard.press('Delete');
    await p.locator('#files-side button', { hasText: 'Trash' }).click(); await p.click('#files-empty'); await answer(p);
    await p.keyboard.press('Control+z');
    assert.match(await p.textContent('#ask-text'), /cannot be undone/); await answer(p);
    assert.ok(!('c.txt' in (await tree(p)).box.children));
    await end(p);
});

test('dates and sorting: every change has a date, the old files a dash; the columns sort both ways and are remembered', opts, async () => {
    const p = await open(), t0 = Date.now();
    await seed(p, { 'x/old.txt': 'aaaa', 'x/big.txt': { type: 'file', content: 'a'.repeat(3000), t: 1000 }, 'x/new.md': { type: 'file', content: 'a', t: 9e11 }, 'x/dir': { type: 'dir', children: {} } });
    await files(p); await item(p, 'x').dblclick();
    assert.equal(await item(p, 'old.txt').locator('.d').innerText(), '–');
    const by = (n) => p.locator(`.files-head [data-by="${n}"]`).click();
    assert.deepEqual(await names(p), ['dir', 'big.txt', 'new.md', 'old.txt']);
    await by('name'); assert.deepEqual(await names(p), ['dir', 'old.txt', 'new.md', 'big.txt']);
    await by('date'); assert.deepEqual(await names(p), ['dir', 'new.md', 'big.txt', 'old.txt']);
    await by('kind'); assert.deepEqual(await names(p), ['dir', 'new.md', 'big.txt', 'old.txt']);
    await by('size'); assert.deepEqual(await names(p), ['dir', 'big.txt', 'old.txt', 'new.md']);
    await by('size'); await p.reload(); await item(p, 'x').dblclick();
    assert.deepEqual(await names(p), ['dir', 'new.md', 'old.txt', 'big.txt']);
    assert.equal(await p.getAttribute('.files-head [data-by="size"]', 'aria-pressed'), 'true');
    for (const l of ['echo hi > ~/x/old.txt', 'touch ~/x/t.txt', 'mkdir ~/x/d2', 'cp ~/x/new.md ~/x/copy.md']) await p.evaluate((c) => handleCommand(c, () => {}), l);
    const x = (await tree(p)).x.children;
    for (const n of ['old.txt', 't.txt', 'd2']) assert.ok(x[n].t >= t0, n);
    assert.equal(x['copy.md'].t, 9e11, 'a copy is as old as the text in it');
    await end(p);
});

test('several icons: a rectangle on the desk and in the File window, Ctrl, Ctrl+A; they move, copy and go to the trash of the desk together', opts, async () => {
    const p = await open();
    await seed(p, { 'Desktop/a.txt': '1', 'Desktop/b.txt': '2', 'Desktop/c.txt': '3', 'Desktop/box': { type: 'dir', children: {} } });
    const desk = await p.locator('.os-icons').boundingBox(), at = async (n) => (await onDesk(p, n).boundingBox()).x, sel = () => p.locator('.os-icons [aria-pressed="true"]').evaluateAll((all) => all.map((b) => b.dataset.name || b.dataset.open || 'bin'));
    const boxes = await Promise.all(['a.txt', 'b.txt', 'c.txt'].map((n) => onDesk(p, n).boundingBox()));
    const left = Math.min(...boxes.map((b) => b.x)), low = Math.max(...boxes.map((b) => b.y + b.height));
    await mouse(p, [left + 300, Math.min(low + 30, desk.y + desk.height - 3)], [left + 20, Math.min(...boxes.map((b) => b.y)) + 10]);
    for (const n of ['a.txt', 'b.txt', 'c.txt']) assert.ok((await sel()).includes(n), n + ' in ' + await sel());
    assert.equal(await p.locator('.os-lasso').count(), 0);
    await p.keyboard.press('Escape'); assert.deepEqual(await sel(), []);

    await onDesk(p, 'a.txt').click({ modifiers: ['Control'] }); await onDesk(p, 'b.txt').click({ modifiers: ['Shift'] });
    assert.deepEqual(await sel(), ['a.txt', 'b.txt']); assert.ok(!await p.isVisible('#win-pad'), 'a selection opens nothing');
    const [ax, bx] = [await at('a.txt'), await at('b.txt')];
    await mouse(p, await middle(onDesk(p, 'a.txt')), [900, 300]);
    assert.ok(await at('a.txt') > 800 && Math.round(await at('b.txt') - await at('a.txt')) === Math.round(bx - ax), 'they keep their distance');
    assert.deepEqual(await sel(), ['a.txt', 'b.txt'], 'still selected');
    const bin = p.locator('.os-icons .bin');
    assert.equal(await bin.getAttribute('aria-label'), 'Trash: empty');
    await mouse(p, await middle(onDesk(p, 'b.txt')), await middle(bin));
    assert.equal(await bin.getAttribute('aria-label'), 'Trash: 2 items'); assert.ok(await bin.evaluate((b) => b.classList.contains('full')));
    const where = await onDesk(p, 'c.txt').boundingBox();
    await p.mouse.click(700, 600); await p.keyboard.press('Control+z');
    assert.equal(await onDesk(p, 'a.txt').count() + await onDesk(p, 'b.txt').count(), 2);
    assert.ok(await at('a.txt') > 800, 'back in the same place'); assert.deepEqual(await onDesk(p, 'c.txt').boundingBox(), where);

    await p.mouse.click(700, 600); await p.keyboard.press('Control+a');
    assert.equal((await sel()).length, await p.locator('.os-icons button').count());
    await p.keyboard.press('Delete');
    assert.equal(await p.locator('.os-icons .file').count(), 0); assert.ok(await p.locator('.os-icons [data-open]').count() > 10, 'the apps stay');
    await bin.click({ button: 'right' }); await menu(p, 'Empty the trash'); await answer(p);
    assert.equal(await bin.getAttribute('aria-label'), 'Trash: empty');
    await bin.click(); assert.equal(await p.textContent('#files-path'), 'HomeTrash');

    await seed(p, { 'k/1.txt': '', 'k/2.txt': '', 'k/3.txt': '', 'k/4.txt': '' });
    await p.locator('#files-side button', { hasText: 'Home' }).click(); await item(p, 'k').dblclick();
    const second = await item(p, '2.txt').locator('.s').boundingBox(), last = await item(p, '4.txt').boundingBox();
    await mouse(p, [last.x + 40, last.y + last.height + 25], [second.x + 5, second.y + second.height / 2]);
    assert.match(await p.textContent('#files-status'), /3 selected/);
    await mouse(p, await middle(item(p, '1.txt').locator('.d')), [second.x - 30, second.y - 8], ['Control']);
    assert.match(await p.textContent('#files-status'), /4 selected/);
    await end(p);
});

test('the Notepad: new, save, save as, open; it asks before losing a text, follows its file and what others change', opts, async () => {
    const p = await open(), area = p.locator('#pad-text');
    await p.click('.os-icons [data-open="win-pad"]');
    await area.fill('milk\nbread'); await p.keyboard.press('Control+s');
    await p.fill('#ask-field', 'list.txt'); await p.selectOption('#ask-list', '~/Desktop'); await p.press('#ask-field', 'Enter'); await closed(p);
    assert.ok(await onDesk(p, 'list.txt').isVisible());
    assert.equal(await p.textContent('#pad-name'), 'Desktop/list.txt');
    await area.press('End'); await area.pressSequentially('!'); assert.match(await p.textContent('#pad-state'), /changed/);
    await p.click('#win-pad .win-btn-close');
    await p.click('#ask-no'); await closed(p); assert.ok(await p.isVisible('#win-pad')); assert.match(await area.inputValue(), /!/);
    await p.click('#win-pad .win-btn-close'); await p.click('#ask-other'); await p.waitForFunction(() => document.getElementById('win-pad').classList.contains('hidden'));
    assert.equal((await tree(p)).Desktop.children['list.txt'].content, 'milk\nbread');

    await seed(p, { 'other.txt': 'other' });
    await onDesk(p, 'list.txt').click(); assert.equal(await area.inputValue(), 'milk\nbread');
    await p.evaluate(() => handleCommand('mv ~/Desktop/list.txt ~/moved.txt', () => {}));   // the terminal does not tell where it went: the text goes with the file
    assert.equal(await area.inputValue(), '');
    await p.click('#pad-open'); await p.selectOption('#ask-list', '~/moved.txt'); await p.click('#ask-yes'); await closed(p);
    await p.waitForFunction(() => document.getElementById('pad-text').value === 'milk\nbread');
    await files(p); await item(p, 'moved.txt').click(); await p.keyboard.press('F2'); await answer(p, 'again.txt');
    assert.equal(await p.textContent('#pad-name'), 'again.txt');
    await seed(p, { 'again.txt': 'from outside' }); assert.equal(await area.inputValue(), 'from outside', 'nothing was written here: the new text is shown');
    await p.evaluate(() => openWindow('win-pad')); await area.fill('mine'); await seed(p, { 'again.txt': 'outside again' });
    assert.equal(await area.inputValue(), 'mine'); await p.click('#pad-save');
    assert.match(await p.textContent('#ask-text'), /Somebody else/); await answer(p);
    assert.equal((await tree(p))['again.txt'].content, 'mine');

    await p.click('#pad-wrap'); await p.click('#pad-more'); await p.click('#pad-more'); await p.reload();
    assert.deepEqual(await p.evaluate(() => [document.getElementById('pad-text').wrap, document.getElementById('pad-text').style.fontSize]), ['off', '20px']);
    await end(p);
});

test('files of the computer: a text is a text, a picture is shown, nothing brought in runs as a page of the site; its bytes go when the last copy is deleted for good', opts, async () => {
    const p = await open();
    await p.route('**/stolen*', () => { p.errors.push('a script of the file ran'); });
    await files(p);
    await p.setInputFiles('#files-pick', [
        { name: 'hello.txt', mimeType: 'text/plain', buffer: Buffer.from('ciao è') }, { name: 'dot.png', mimeType: 'image/png', buffer: PNG },
        { name: 'draw.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><script>fetch("/stolen")</script><rect width="40" height="40" fill="red"/></svg>') },
        { name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<script>fetch("/stolen")</script>' + ' '.repeat(250 * 1024)) }, { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from([0, 1, 2, 255]) },
        { name: 'huge.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(20 * 1024 * 1024 + 1) },
    ]);
    await p.locator('#ask-what', { hasText: 'huge.mp4: more than 20 MB' }).waitFor(); await p.click('#ask-yes');
    await p.locator('#ask-text', { hasText: 'stay in this browser' }).waitFor(); await answer(p);
    const t = await tree(p);
    assert.equal(t['hello.txt'].content, 'ciao è'); assert.ok(!t['huge.mp4'] && t['hello.txt'].t && !t['hello.txt'].blob);
    for (const n of ['dot.png', 'draw.svg', 'page.html', 'bad.txt']) assert.ok(t[n].blob && t[n].content === '' && t[n].size, n);
    assert.equal(await bytes(p), 4);

    await item(p, 'dot.png').dblclick(); await p.waitForFunction(() => document.querySelector('#view-box img')?.naturalWidth === 1);
    const again = () => p.evaluate(() => closeWindow('win-view'));
    await again(); await item(p, 'draw.svg').dblclick(); await p.waitForFunction(() => document.querySelector('#view-box img')?.naturalWidth === 40);
    assert.match(await p.getAttribute('#view-box img', 'src'), /^data:/);
    await again(); await item(p, 'page.html').dblclick(); await p.locator('#view-box', { hasText: 'cannot be shown here' }).waitFor();
    assert.equal(await p.locator('#view-box :is(iframe, embed, object)').count(), 0);
    const wav = Buffer.alloc(844); wav.write('RIFF'); wav.writeUInt32LE(836, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(800, 40);
    await again(); await p.setInputFiles('#files-pick', { name: 'beep.wav', mimeType: 'audio/wav', buffer: wav }); await item(p, 'beep.wav').dblclick();
    await p.locator('#music-list .song', { hasText: 'beep' }).waitFor(); assert.ok(!await p.isVisible('#win-view'), 'a sound opens Music');
    await p.evaluate(() => { closeWindow('win-music'); handleCommand('rm beep.wav', () => {}); }); await item(p, 'page.html').dblclick(); await p.locator('#view-box', { hasText: 'cannot be shown here' }).waitFor();
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#view-save')]);
    assert.equal(d.suggestedFilename(), 'page.html'); assert.equal(fs.statSync(await d.path()).size, t['page.html'].size);
    await p.click('#win-view .win-btn-close'); assert.equal(await p.locator('#view-box > *').count(), 0);

    // the terminal: not a text, copied and moved like the others, deleted with its bytes
    const run = (c) => p.evaluate(async (l) => { const out = []; await handleCommand(l, (x) => out.push(termPlain(x))); return out.join('\n'); }, c);
    assert.match(await run('cat dot.png'), /not a text/); assert.match(await run('echo a >> dot.png'), /not a text/); assert.match(await run('ls'), /dot\.png/);
    await p.evaluate(() => closeWindow('win-files')); await run('cp dot.png two.png'); await run('mv two.png Desktop'); await run('rm dot.png');
    assert.equal(await bytes(p), 4, 'the copy still needs them');
    await onDesk(p, 'two.png').click(); await p.waitForFunction(() => document.querySelector('#view-box img')?.naturalWidth === 1);
    await again(); await p.evaluate(() => localStorage.setItem('vb_files_guest', localStorage.vectorbox_vfs));   // set aside for somebody else (js/os-account.js)
    await run('rm Desktop/two.png'); await p.waitForTimeout(200); assert.equal(await bytes(p), 4);
    await p.evaluate(() => localStorage.removeItem('vb_files_guest'));
    await p.evaluate(() => openWindow('win-files')); await item(p, 'draw.svg').click(); await p.keyboard.press('Delete'); assert.equal(await bytes(p), 4, 'in the trash they are still there');
    await p.locator('#files-side button', { hasText: 'Trash' }).click(); await p.click('#files-empty'); await answer(p);
    await p.waitForTimeout(200); assert.equal(await bytes(p), 3);
    await run('echo a > page.html'); await p.waitForTimeout(200); assert.equal(await bytes(p), 2, 'a text took its place');

    // dropped from the computer on a folder and on the desk; a PDF drawn by pdf.js, on several pages
    const drop = (sel, name, type, data) => p.evaluate(([s, n, m, x]) => { const dt = new DataTransfer(), e = document.querySelector(s), r = e.getBoundingClientRect(); dt.items.add(new File([Uint8Array.from(atob(x), (c) => c.charCodeAt(0))], n, { type: m })); for (const k of ['dragover', 'drop']) e.dispatchEvent(new DragEvent(k, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 1000, clientY: r.y + 400 })); }, [sel, name, type, data.toString('base64')]);
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n4 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
    await p.evaluate(() => closeWindow('win-files')); await drop('.os-icons', 'doc.pdf', 'application/pdf', pdf);
    await onDesk(p, 'doc.pdf').waitFor(); assert.ok((await onDesk(p, 'doc.pdf').boundingBox()).x > 800, 'where it was dropped');
    await onDesk(p, 'doc.pdf').click(); await p.waitForFunction(() => document.querySelectorAll('#view-box canvas').length === 2);
    await again(); await p.evaluate(() => vbBytes.del(fileSystem['~'].children.Desktop.children['doc.pdf'].blob));
    await onDesk(p, 'doc.pdf').click(); await p.locator('#view-box', { hasText: 'not in this browser' }).waitFor();
    await end(p);
});

test('links to pages of the site: from the menu, only to the pages of the list, in a window when there is one', opts, async () => {
    const p = await open();
    await p.click('#os-menu'); await p.click('#os-add');
    await p.selectOption('#ask-list', { label: 'Snake' }); await p.click('#ask-yes'); await closed(p);
    const link = p.locator('.os-icons .file'); await link.waitFor();
    assert.equal((await tree(p)).Desktop.children['Snake.url'].link, true);
    await link.click();
    await p.waitForFunction(() => /snake/.test(document.querySelector('#win-games iframe').contentWindow.location.pathname)); await p.evaluate(() => closeWindow('win-games'));
    await p.click('#os-menu'); await p.locator('.os-apps [data-open="win-chat"]').click({ button: 'right' }); await menu(p, 'Add to the desktop');
    await onDesk(p, 'Chat.url').click(); assert.ok(await p.isVisible('#win-chat')); await p.evaluate(() => closeWindow('win-chat'));
    await seed(p, { 'Desktop/evil.url': { type: 'file', link: true, content: 'javascript:alert(1)' }, 'Desktop/far.url': { type: 'file', link: true, content: '//example.org/' } });
    for (const n of ['evil.url', 'far.url']) { await onDesk(p, n).click(); assert.match(await p.textContent('#ask-text'), /not there/); await answer(p); }
    await p.evaluate(() => handleCommand('echo /pages/chat.php > ~/Desktop/Chat.url', () => {}));
    assert.ok(!(await tree(p)).Desktop.children['Chat.url'].link, 'written by hand it is a text');
    await end(p);
});

test('wallpapers: every style remembers its own, a picture of the visitor is made smaller and stays here; the names of the icons can be read', opts, async () => {
    const p = await open(), wall = () => p.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage), shown = () => p.locator('.os-walls label:visible').allInnerTexts();
    await p.click('.os-icons [data-open="win-look"]');
    const first = await wall();
    assert.deepEqual(await shown(), ['Hills', 'Tiles', 'Sea', 'Plain', 'My picture']);
    await p.check('[name="os-wall"][value="tiles"]'); const tiles = await wall(); assert.notEqual(tiles, first);
    await p.click('.nightbtn'); assert.notEqual(await wall(), tiles, 'the night has a veil'); await p.click('.nightbtn');
    await p.check('[name="os-look"][value="1999"]'); assert.deepEqual(await shown(), ['Teal', 'Clouds', 'Bricks', 'Plain', 'My picture']);
    await p.check('[name="os-wall"][value="clouds"]');
    await p.check('[name="os-look"][value="talvera"]'); assert.equal(await wall(), tiles); assert.ok(await p.isChecked('[name="os-wall"][value="tiles"]'));
    const big = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 4000; c.height = 1000; c.getContext('2d').fillRect(0, 0, 9, 9); const b = await new Promise((r) => c.toBlob(r, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]; });
    await p.setInputFiles('#wall-pick', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(big) });
    await p.waitForFunction(() => document.documentElement.dataset.wall === 'mine');
    assert.deepEqual(await p.evaluate(async () => { const b = await createImageBitmap(await vbBytes.get('wallpaper')); return [b.width, b.height]; }), [2560, 640]);
    await p.reload(); await p.waitForFunction(() => /blob:/.test(getComputedStyle(document.body, '::before').backgroundImage));
    assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('.os-icons span')).backgroundColor), /0\.78/);
    await p.click('#wall-forget'); await p.waitForFunction(() => !document.documentElement.dataset.wall); assert.equal(await wall(), first);
    await p.setInputFiles('#wall-pick', { name: 'no.png', mimeType: 'image/png', buffer: Buffer.from('no') });
    await p.locator('#ask-text', { hasText: 'cannot be used' }).waitFor(); await answer(p);
    await end(p);
});

test('widgets: a clock and a note that is a real file, moved with the mouse or the arrows, remembered; not on a phone', opts, async () => {
    const p = await open(), box = (id) => p.locator(id).boundingBox();
    await p.click('.os-icons [data-open="win-look"]');
    await p.check('#wid-clock-on'); await p.check('#wid-note-on'); await p.evaluate(() => closeWindow('win-look'));
    assert.match(await p.textContent('#wid-time'), /\d:\d\d/);
    await p.fill('#wid-text', 'call Anna'); await p.waitForFunction(() => fileSystem['~'].children.Notes?.children['note.txt']?.content === 'call Anna');
    await seed(p, { 'Notes/note.txt': 'call Bea' }); assert.equal(await p.inputValue('#wid-text'), 'call Bea');
    await p.fill('#wid-text', 'just written'); await p.reload(); assert.equal(await p.inputValue('#wid-text'), 'just written', 'also when the page closes at once');
    const a = await box('#wid-clock');
    await mouse(p, await middle(p.locator('#wid-clock .wid-grip')), [600, 400]);
    const b = await box('#wid-clock'); assert.ok(b.x < a.x - 300 && b.y > a.y + 200);
    await p.focus('#wid-clock .wid-grip'); await p.keyboard.press('ArrowRight'); assert.equal((await box('#wid-clock')).x, b.x + 16);
    await p.setViewportSize({ width: 800, height: 420 }); await p.waitForFunction(() => { const r = document.getElementById('wid-clock').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; });
    await p.setViewportSize({ width: 1366, height: 768 }); await p.reload(); assert.equal((await box('#wid-clock')).x, b.x + 16);
    await p.click('#wid-clock .wid-close'); await p.reload(); assert.ok(!await p.isVisible('#wid-clock') && await p.isVisible('#wid-note'));
    await p.setViewportSize({ width: 390, height: 780 }); assert.ok(!await p.isVisible('#wid-note'));
    await end(p);
});

test('two tabs of the desktop: what one does arrives in the other, and a text being written there stays', opts, async () => {
    const a = await open(), b = await page(a.context());
    await b.click('.os-icons [data-open="win-pad"]'); await b.fill('#pad-text', 'half a sentence');
    await seed(a, { 'Desktop/from-a.txt': 'A' });
    await onDesk(b, 'from-a.txt').waitFor();
    await seed(b, { 'Desktop/from-b.txt': 'B' });
    await onDesk(a, 'from-b.txt').waitFor();
    assert.deepEqual(Object.keys((await tree(a)).Desktop.children).sort(), ['from-a.txt', 'from-b.txt']);
    assert.equal(await b.inputValue('#pad-text'), 'half a sentence');
    assert.deepEqual(b.errors, []); await end(a);
});

test('on a phone: a file is brought in with the button, the Notepad covers the screen and "back" asks before losing the text', opts, async () => {
    const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await p.tap('.os-icons [data-open="win-files"]'); assert.ok(await p.isVisible('#files-in') && await p.isVisible('.files-head [data-by="date"]'));
    await p.setInputFiles('#files-pick', { name: 'dot.png', mimeType: 'image/png', buffer: PNG }); await p.locator('#ask-text', { hasText: 'stay in this browser' }).waitFor(); await answer(p);
    await item(p, 'dot.png').tap(); await p.waitForFunction(() => document.querySelector('#view-box img')?.naturalWidth === 1);
    await p.tap('#win-view .win-btn-back'); await p.waitForFunction(() => !document.body.classList.contains('m-open'));
    await p.tap('.os-icons [data-open="win-pad"]'); await p.fill('#pad-text', 'hello');
    await p.tap('#win-pad .win-btn-back'); await p.locator('#os-ask').waitFor(); await p.tap('#ask-no'); await closed(p);
    await p.locator('#pad-text').waitFor(); assert.equal(await p.inputValue('#pad-text'), 'hello');
    await p.tap('#win-pad .win-btn-back'); await p.tap('#ask-other'); await closed(p); await p.waitForFunction(() => !document.body.classList.contains('m-open'));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await end(p);
});
