// tests/desktop-salvaschermo.test.js — the screen saver of the desktop (js/os-salva.js) and the hidden goals (js/os-obiettivi.js): when it starts and when it does not, what wakes it does nothing else,
// reduced motion, the corner of the logo; every goal with what a visitor can press, the notice, the gifts, the start over; the files are never read for it (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
// Always midday in the pages that keep the real time: between midnight and one the desktop gives the goal "midnight" by itself
const off = 12 - new Date().getUTCHours(), MIDDAY = `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`;
/** keep: what the browser already has in localStorage. clock: the time of the page is moved by the test. */
const desk = async ({ keep = {}, clock = false, ...options } = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...(clock ? {} : { timezoneId: MIDDAY }), ...options })).newPage();
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.errors.push(m.text()); });
    if (clock) await p.clock.install({ time: new Date('2026-12-27T15:00:00') });
    await p.addInitScript((k) => { if (self === top && !localStorage.vb_test) { localStorage.vb_test = '1'; Object.assign(localStorage, k); } }, keep);
    await p.goto(site.base + '/desktop.php');
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const saver = (p) => p.locator('.os-saver').count();
const start = (p) => p.evaluate(() => vbSaver.start());
const won = (p) => p.evaluate(() => JSON.parse(localStorage.vb_os_goals || '{"won":[]}').won);
/** Until it is so, for two seconds: the time of the page may be stopped, not that of the test. */
const soon = async (fn, why) => { for (let i = 0; i < 40; i++) { if (await fn()) return; await new Promise((ok) => { setTimeout(ok, 50); }); } assert.fail(why); };
const term = (p, line) => p.evaluate(async (l) => { let t = ''; await handleCommand(l, (x) => { t += typeof x === 'string' ? x : x.map((y) => y.text ?? y.b ?? y).join(''); }); return t; }, line);

test('on at the start, after five minutes; the time, "never" and the kind are chosen in Appearance and stay', opts, async () => {
    const p = await desk({ clock: true });
    await p.clock.runFor(280000); assert.equal(await saver(p), 0);
    await p.clock.runFor(40000); assert.equal(await saver(p), 1); assert.equal(await p.locator('.os-saver canvas').count(), 1, 'the pipes');
    await p.mouse.move(300, 300); await p.mouse.move(304, 300); assert.equal(await saver(p), 1, 'the table shaking'); await p.mouse.move(400, 300); assert.equal(await saver(p), 0);
    await p.evaluate(() => openWindow('win-look')); await p.selectOption('#saver-min', '2'); await p.selectOption('#saver-kind', 'clock'); await p.reload();
    await p.clock.runFor(140000); assert.match(await p.locator('.saver-clock').textContent(), /\d:\d\d/); await p.keyboard.press('Shift'); assert.equal(await saver(p), 0);
    await p.evaluate(() => openWindow('win-look')); assert.equal(await p.inputValue('#saver-kind'), 'clock'); await p.selectOption('#saver-min', '0'); await p.clock.runFor(3000000); assert.equal(await saver(p), 0, 'never');
    await p.click('#saver-try'); await p.clock.runFor(100); assert.equal(await saver(p), 1); await p.keyboard.press('Escape'); assert.equal(await saver(p), 0); await end(p);
    for (const [old, min, kind] of [['0', '0', 'pipes'], ['1', '5', 'logo'], ['{broken', '5', 'pipes'], ['{"kind":"constructor"}', '5', 'pipes']]) {   // what the switch of before left, and what cannot be read
        const q = await desk({ keep: { vb_os_saver: old } }); assert.deepEqual([await q.inputValue('#saver-min'), await q.inputValue('#saver-kind')], [min, kind], old); await end(q);
    }
});

test('not while something plays, a question is open, or somebody is in the page of a window; what happens in a page counts', opts, async () => {
    const p = await desk({ clock: true }), wait = async () => { await p.clock.runFor(320000); const n = await saver(p); if (n) await p.keyboard.press('Shift'); return n; };
    await p.evaluate(() => { for (const w of document.querySelectorAll('.draggable-window[id]')) closeWindow(w.id); });
    assert.equal(await wait(), 1);
    await p.evaluate(() => openWindow('win-beat')); await p.click('#beat-play'); assert.equal(await wait(), 0, 'Beat plays'); await p.click('#beat-play'); assert.equal(await wait(), 1); await p.evaluate(() => closeWindow('win-beat'));
    await p.evaluate(() => { vbFiles.tell('a question'); }); assert.equal(await wait(), 0, 'a question'); await p.click('#ask-yes');
    await p.evaluate(() => openWindow('win-tools')); const f = p.frameLocator('#win-tools iframe'); await f.locator('h1').first().waitFor(); assert.equal(await wait(), 1, 'open, but nobody is in it');
    await p.clock.runFor(200000); await f.locator('h1').first().hover(); await p.clock.runFor(200000); assert.equal(await saver(p), 0, 'the mouse was moving in there');
    await f.locator('h1').first().click(); assert.equal(await wait(), 0, 'somebody is in it');
    await p.evaluate(() => closeWindow('win-tools')); assert.equal(await wait(), 1); await end(p);
});

test('the key, the click and the wheel that wake it do nothing else', opts, async () => {
    const p = await desk({ keep: { vb_os_saver: '{"kind":"stars","min":5}' } });
    await p.evaluate(() => { window.heard = []; for (const t of ['keydown', 'keyup', 'mousedown', 'mouseup', 'click', 'wheel', 'pointerdown']) document.addEventListener(t, () => heard.push(t)); openWindow('win-pad'); });
    const heard = () => p.evaluate(() => heard.splice(0));
    await p.click('#pad-text'); await p.keyboard.type('ab'); await heard();
    await start(p); assert.equal(await p.evaluate(() => document.activeElement === document.body), true);
    await p.keyboard.down('x'); await p.keyboard.down('x'); await p.keyboard.down('x'); await p.keyboard.up('x');   // held down: it repeats
    assert.equal(await saver(p), 0); assert.equal(await p.inputValue('#pad-text'), 'ab'); assert.deepEqual(await heard(), []);
    await p.keyboard.type('c'); assert.equal(await p.inputValue('#pad-text'), 'abc', 'the next one writes, where it was');
    await start(p); await p.keyboard.down('x'); await p.keyboard.type('d'); assert.equal(await p.inputValue('#pad-text'), 'abcd', 'another key before the first is up'); await p.keyboard.up('x');
    await start(p); await p.keyboard.press('Enter'); await start(p); await p.keyboard.press('Control+a'); await p.keyboard.press('End'); await p.keyboard.type('e'); assert.equal(await p.inputValue('#pad-text'), 'abcde'); await heard();
    // a click on the cross of a window
    const x = await p.locator('#win-pad .win-btn-close').boundingBox(); await p.mouse.move(x.x + 9, x.y + 9); await start(p); await p.mouse.down(); await p.waitForTimeout(200); assert.equal(await saver(p), 1, 'until the button is up'); await p.mouse.up();
    await p.waitForTimeout(150); assert.equal(await saver(p), 0); assert.ok(await p.isVisible('#win-pad')); assert.deepEqual(await heard(), []); assert.ok(await p.evaluate(() => document.activeElement.id === 'pad-text'));
    await start(p); await p.mouse.wheel(0, 200); await p.waitForTimeout(500); assert.equal(await saver(p), 0); assert.deepEqual(await heard(), []);
    // a pretend virus is not ended by the Esc that wakes the desktop
    await p.evaluate(() => vbVirus.start(4)); await start(p); await p.keyboard.press('Escape'); assert.equal(await p.locator('.vx-win').count(), 1); await p.keyboard.press('Escape'); assert.equal(await p.locator('.vx-win').count(), 0);
    // from the terminal: the Enter that starts it does not wake it
    await p.evaluate(() => openWindow('win-terminal')); await p.click('#guest-cmd-input'); await p.keyboard.type('salvaschermo'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); assert.equal(await saver(p), 1);
    await p.keyboard.press('Enter'); assert.equal(await saver(p), 0); await p.setViewportSize({ width: 1100, height: 700 }); await end(p);
});

test('every one draws and stops drawing; with reduced motion only the clock, still, or black; never on a phone', opts, async () => {
    const p = await desk({ keep: { vb_os_goals: '{"won":["trash","undo","deep","link","paint"]}' } });
    const lit = () => p.evaluate(() => { const c = document.querySelector('.os-saver canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n; });
    for (const kind of ['pipes', 'stars', 'rain', 'eyes']) {
        await p.evaluate((k) => { localStorage.vb_os_saver = JSON.stringify({ kind: k, min: 5 }); }, kind); await p.reload(); await start(p); await p.waitForFunction(() => { const c = document.querySelector('.os-saver canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 < 3 && v > 90); }, null, { timeout: 25000 }); assert.ok(await lit() > 20, kind);
        await p.setViewportSize({ width: kind === 'rain' ? 1280 : 1200, height: 760 }); await soon(() => p.evaluate((w) => document.querySelector('.os-saver canvas').width === w, kind === 'rain' ? 1280 : 1200), 'drawn again as big as the screen'); await p.keyboard.press('a'); assert.equal(await saver(p), 0);
    }
    await end(p);
    for (const [kind, what] of [['pipes', '.saver-clock'], ['black', ':empty']]) { const q = await desk({ reducedMotion: 'reduce', keep: { vb_os_saver: JSON.stringify({ kind, min: 5 }) } }); await start(q); assert.equal(await q.locator('.os-saver' + (kind === 'black' ? what : ' ' + what)).count(), 1); assert.equal(await q.evaluate(() => document.querySelector('.os-saver').getAnimations({ subtree: true }).length), 0); await end(q); }
    const m = await desk({ clock: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await m.clock.runFor(700000); assert.equal(await saver(m), 0); await start(m); assert.equal(await saver(m), 0); assert.match(await term(m, 'screensaver'), /only for computers/); await end(m);
});

test('the logo: right in a corner it counts it, and the goal is told after the desktop is awake', opts, async () => {
    const p = await desk({ keep: { vb_os_saver: '{"kind":"logo","min":5}' } });
    await p.setViewportSize({ width: 1400, height: 800 }); await start(p); const [w, h] = await p.evaluate(() => { const b = document.querySelector('.os-saver > b'); return [b.offsetWidth, b.offsetHeight]; }); await p.keyboard.press('a');
    await p.setViewportSize({ width: 1400, height: 1400 - w + h });   // as much room to the side as down: from the middle, at 45 degrees, it ends in the corner
    await p.evaluate(() => { Math.random = () => 0.5; });
    assert.equal(await p.evaluate(() => { vbSaver.start(); const s = document.querySelector('.os-saver'), b = s.lastChild; return (s.clientWidth - b.offsetWidth) - (s.clientHeight - b.offsetHeight); }), 0);
    await p.waitForFunction(() => JSON.parse(localStorage.vb_os_goals).corners === 1, null, { timeout: 8000 }); assert.deepEqual(await won(p), ['corner']); assert.equal(await p.textContent('.os-saver > p'), '★ 1');
    await p.waitForTimeout(1200); assert.equal(await p.locator('#goal-note button').count(), 0, 'not under the screen saver'); await p.keyboard.press('a'); await p.locator('#goal-note button').waitFor(); assert.match(await p.textContent('#goal-note'), /Right in the corner/); await end(p);
});

test('the goals of the apps: each one with what a visitor can press; what is kept is only which ones', opts, async () => {
    const p = await desk({ clock: true }), has = (id) => soon(async () => (await won(p)).includes(id), id), not = async (id) => assert.ok(!(await won(p)).includes(id), 'too early: ' + id);
    assert.deepEqual(await won(p), []);
    await p.evaluate(() => { for (const id of ['files', 'pad', 'paint', 'music', 'beat', 'status', 'vault', 'virus']) openWindow('win-' + id); openWindow('win-guestbook'); }); await p.waitForTimeout(50); await has('windows');
    await p.evaluate(() => { for (const w of document.querySelectorAll('.draggable-window[id]')) closeWindow(w.id); });
    await term(p, 'virus'); await term(p, 'echo sudo'); await not('$sudo'); await not('virus'); assert.match(await term(p, 'sudo ls'), /./); await has('$sudo'); await not('$|'); await term(p, 'fortune | cowsay'); await has('$|');
    await p.evaluate(() => { closeWindow('win-virus'); openWindow('win-look'); }); await p.click('#tb-win-look', { button: 'right' }); await p.locator('#os-context').getByRole('menuitem', { name: 'Left half' }).click(); await has('half');
    // files: a folder in a folder, undo, the trash
    await p.evaluate(() => { let d = fileSystem['~'].children; for (const n of ['a', 'b', 'c', 'd', 'e']) { d[n] = { type: 'dir', children: {} }; d = d[n].children; } fileSystem['~'].children.old = { type: 'file', content: '' }; saveFileSystem(); openWindow('win-files'); });
    for (const n of ['a', 'b', 'c', 'd', 'e']) { await not('deep'); await p.locator('#files-list li', { hasText: n }).filter({ has: p.locator(`.n:text-is("${n}")`) }).locator('.item').dblclick(); } await has('deep');
    await p.locator('#files-side button', { hasText: 'Home' }).click(); const old = p.locator('#files-list li', { has: p.locator('.n:text-is("old")') }).locator('.item');
    await old.click(); await p.keyboard.press('Delete'); await not('undo'); await p.keyboard.press('Control+z'); await has('undo'); await old.click(); await p.keyboard.press('Delete');
    await p.locator('#files-side button', { hasText: 'Trash' }).click(); await p.click('#files-empty'); await p.click('#ask-no'); await not('trash'); await p.click('#files-empty'); await p.click('#ask-yes'); await has('trash');
    await p.click('#os-menu'); await p.click('#os-add'); await p.selectOption('#ask-list', { index: 2 }); await not('link'); await p.click('#ask-yes'); await has('link');
    // paint
    await p.evaluate(() => { closeWindow('win-look'); openWindow('win-paint'); }); const c = await p.locator('#paint-sheet').boundingBox(); await p.mouse.move(c.x + 40, c.y + 40); await p.mouse.down(); await p.mouse.move(c.x + 90, c.y + 80); await p.mouse.up(); await not('paint'); await p.click('#paint-save'); await p.click('#ask-yes'); await p.waitForFunction(() => JSON.parse(localStorage.vb_os_goals).won.includes('paint'));
    // the calendar, the four styles, 4:3
    await p.evaluate(() => { closeWindow('win-paint'); }); await p.click('#os-when'); for (let i = 0; i < 12; i++) { await not('cal'); await p.getByRole('button', { name: 'Month after' }).click(); } await has('cal'); await p.keyboard.press('Escape');
    await p.evaluate(() => openWindow('win-look')); for (const s of ['cyber', 'aero', 'talvera']) await p.check(`[name="os-look"][value="${s}"]`); await not('styles'); await p.evaluate(() => { VBRetro.skip = true; }); await p.check('[name="os-look"][value="1999"]'); await p.waitForTimeout(50); await has('styles'); await not('old'); await p.evaluate(() => { document.getElementById('crt-toggle').click(); }); await p.waitForTimeout(50); await has('old');
    // midnight, seen from the page
    await not('midnight'); await p.clock.setSystemTime(new Date('2026-12-28T00:04:00')); await p.clock.runFor(31000); await has('midnight');
    // the virus and the file nobody put there
    await p.evaluate(() => { vbVirus.start(5); }); await p.locator('.vx-floor select').selectOption('down'); await has('virus');
    await p.evaluate(() => { localStorage.vb_os_virus = JSON.stringify({ won: [], day: new Date().toLocaleDateString('sv'), bait: 1 }); }); await p.reload(); await p.evaluate(() => openWindow('win-files')); await p.locator('#files-odd .item').click(); await not('bait'); await p.keyboard.press('Delete'); await has('bait');
    assert.equal(await p.evaluate(() => JSON.stringify(Object.keys(JSON.parse(localStorage.vb_os_goals)).sort())), '["corners","styles","won"]', 'only which goals, nothing else'); await end(p);
});

test('the goals that take longer: a stroke after the pet turned its back, a rhythm in Music, a picture as wallpaper, a desktop in the Browser', opts, async () => {
    const p = await desk({ clock: true }), has = (id) => soon(async () => (await won(p)).includes(id), id);
    await p.evaluate(() => { closeWindow('win-terminal'); openWindow('win-look'); }); await p.selectOption('#pet-kind', 'cat'); await p.evaluate(() => closeWindow('win-look')); await p.clock.runFor(3000);
    const stroke = async () => { const b = await p.locator('.os-pet svg').boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.up(); };
    await stroke(); assert.deepEqual(await won(p), []); await p.mouse.move(5, 5); await p.evaluate(() => { Math.random = () => 0.3; });
    for (let i = 0; i < 40 && await p.locator('.os-pet').getAttribute('data-pose') !== 'back'; i++) await p.clock.runFor(10000); assert.equal(await p.locator('.os-pet').getAttribute('data-pose'), 'back'); if (await saver(p)) await p.keyboard.press('a'); await stroke(); await has('pet'); await end(p);

    const q = await desk(), got = (id) => q.waitForFunction((i) => JSON.parse(localStorage.vb_os_goals).won.includes(i), id, { timeout: 30000 });
    await q.evaluate(() => openWindow('win-beat')); await q.click('#beat-export'); await q.locator('#beat-music').waitFor({ timeout: 60000 }); await q.click('#ask-yes'); assert.deepEqual(await won(q), []); await q.click('#beat-music'); await got('beat');
    await q.evaluate(() => openWindow('win-look')); await q.setInputFiles('#wall-pick', { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }); await got('mine');
    await q.evaluate(() => openWindow('win-browser')); const b = q.frameLocator('#win-browser iframe'); await b.locator('#br-where').fill(site.base + '/desktop.php'); await b.locator('#br-where').press('Enter'); await got('doll');
    assert.equal(await b.frameLocator('iframe').locator('#goal-note button').count(), 0, 'the one inside is silent'); await q.waitForFunction(() => /Russian dolls/.test(document.getElementById('goal-list').textContent)); await end(q);
});

test('the notice is in the bar and covers nothing, can be switched off; the window tells only what was found; five open a screen saver, twelve a wallpaper; start over', opts, async () => {
    const p = await desk({ clock: true }); await p.evaluate(() => { openWindow('win-look'); openWindow('win-goals'); });
    assert.match(await p.textContent('#goal-count'), /0 of 20/); assert.equal(await p.locator('#goal-list li').count(), 20); assert.doesNotMatch(await p.textContent('#goal-list'), /Plumber|sudo/); assert.ok(await p.isDisabled('#goal-reset')); await p.evaluate(() => closeWindow('win-goals'));
    await term(p, 'ls | sort'); const note = p.locator('#goal-note button'); await note.waitFor(); assert.match(await note.textContent(), /found: Plumber/);
    const [n, bar] = [await note.boundingBox(), await p.locator('.taskbar').boundingBox()]; assert.ok(n.y >= bar.y && n.y + n.height <= bar.y + bar.height, 'inside the bar');
    await term(p, 'sudo'); assert.equal(await note.count(), 1, 'one at a time'); await p.clock.runFor(8100); assert.match(await note.textContent(), /in charge/); await note.click(); assert.equal(await note.count(), 0);
    assert.ok(await p.evaluate(() => /You typed sudo/.test(document.activeElement.textContent) && document.activeElement.classList.contains('won'))); assert.match(await p.textContent('#goal-count'), /2 of 20/);
    await term(p, 'sudo'); await term(p, 'ls | sort'); assert.equal(await note.count(), 0, 'only once');
    await p.evaluate(() => openWindow('win-look')); await p.uncheck('#goal-on'); await p.evaluate(() => { vbDid('trash'); vbDid('nothing'); vbDid('constructor'); }); assert.equal(await note.count(), 0, 'switched off'); assert.equal((await won(p)).length, 3);
    const eyes = () => p.evaluate(() => !document.querySelector('#saver-kind [value="eyes"]').disabled), sky = () => p.evaluate(() => !document.querySelector('[value="sky"]').closest('label').hidden);
    assert.equal(await eyes(), false); await p.evaluate(() => { vbDid('undo'); vbDid('deep'); }); assert.equal(await eyes(), true); await p.selectOption('#saver-kind', 'eyes');
    assert.equal(await sky(), false); await p.evaluate(() => { for (const id of ['link', 'paint', 'beat', 'pet', 'old', 'cal', 'virus']) vbDid(id); }); assert.equal(await sky(), true); await p.check('[value="sky"]'); assert.equal(await p.getAttribute('html', 'data-wall'), 'sky');
    await p.reload(); assert.equal((await won(p)).length, 12); await p.evaluate(() => openWindow('win-goals')); await p.click('#goal-reset'); await p.click('#ask-no'); assert.equal((await won(p)).length, 12); await p.click('#goal-reset'); await p.click('#ask-yes');
    await soon(async () => !(await won(p)).length, 'all forgotten'); assert.equal(await p.getAttribute('html', 'data-wall'), null); assert.equal(await sky(), false); assert.equal(await eyes(), false); assert.equal(await p.inputValue('#saver-kind'), 'pipes'); assert.equal(await p.isChecked('#goal-on'), false, 'the switch stays');
    assert.match(await term(p, 'obiettivi'), /own window/); await end(p);
    for (const bad of ['{x', '{"won":7}', 'null', '{"won":["zzz","trash"],"corners":"a"}']) { const q = await desk({ keep: { vb_os_goals: bad } }); await q.evaluate(() => vbDid('paint')); assert.deepEqual(await won(q), bad.includes('zzz') ? ['trash', 'paint'] : ['paint'], bad); await end(q); }
    // on a phone it waits for the home screen, where the bar is
    const m = await desk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await m.evaluate(() => { closeWindow('win-terminal'); openWindow('win-look'); vbDid('paint'); }); await m.waitForTimeout(300); assert.equal(await m.locator('#goal-note button').count(), 0);
    await m.goBack(); await m.locator('#goal-note button').waitFor(); const r = await m.locator('#goal-note button').boundingBox(); assert.ok(r.width >= 40 && r.x >= 0 && r.x + r.width <= 390); assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await end(m);
});
