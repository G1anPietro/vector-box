// tests/desktop-virus.test.js — the pretend viruses of the desktop (js/os-virus.js): every one starts, goes away in its own way, with "Enough" and with Esc, and what the browser keeps
// (files, settings, places of the windows and of the icons) is the same to the letter before, during and after; the file that is not there; the day it comes (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
/** A visitor with files, a note, a style and icons of their own. keep: what vb_os_virus holds; the windows the solutions use are open and in their places before anything is measured. */
const open = async (keep = {}, options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options })).newPage();
    p.errors = []; p.posts = [];
    p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.errors.push(m.text()); });
    await p.addInitScript((k) => {
        if (localStorage.vb_os_virus) return;
        localStorage.vb_os_virus = JSON.stringify(k); localStorage.vb_os_look = 'aero'; localStorage.vb_os_wall = '{"aero":"bubbles"}'; localStorage.vb_os_icons = '{"win-chat":[6,3]}';
        localStorage.vectorbox_vfs = JSON.stringify({ '~': { type: 'dir', children: { 'mine.txt': { type: 'file', content: 'do not touch', t: 5 }, Desktop: { type: 'dir', children: { 'isaac.dll': { type: 'file', content: 'mine too', t: 6 } } }, '.Trash': { type: 'dir', children: { 'old.txt': { type: 'file', content: 'x', t: 1, was: ['~', 'old.txt'] } } }, chat: { type: 'dir', children: {} } } } });
    }, keep);
    await p.goto(site.base + '/desktop.php');
    await p.evaluate(() => { for (const id of ['win-virus', 'win-look', 'win-files', 'win-terminal']) openWindow(id); });
    await p.waitForTimeout(150);
    p.on('request', (r) => { if (r.method() !== 'GET') p.posts.push(r.url()); });
    await p.evaluate(() => { saveFileSystem(); });   // what a new version adds to the files is saved before measuring
    p.first = await stored(p);
    return p;
};
/** Everything this browser keeps, but the memory of the game, the hidden goals (js/os-obiettivi.js) and which window is open or in front. */
const stored = (p) => p.evaluate(() => {
    const place = (k, v) => { if (!k.startsWith('win_state_')) return v; const { left, top, width, height, isMaximized } = JSON.parse(v); return { left, top, width, height, isMaximized }; };
    const cookies = document.cookie.split('; ').map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }).map(([k, v]) => [k, place(k, v)]);
    return JSON.stringify([fileSystem, Object.keys(localStorage).filter((k) => k !== 'vb_os_virus' && k !== 'vb_os_goals').sort().map((k) => [k, place(k, localStorage[k])]), cookies.sort(), document.documentElement.className, document.documentElement.dataset.wall]);
});
const same = async (p, when) => assert.equal(await stored(p), p.first, when);
const end = async (p) => { await same(p, 'at the end'); assert.deepEqual(p.errors, []); assert.deepEqual(p.posts, [], 'nothing goes to the server'); await p.context().close(); };
const kept = (p) => p.evaluate(() => JSON.parse(localStorage.vb_os_virus));
const words = (p) => p.locator('.vx-strip p').textContent();
const start = (p, id) => p.evaluate((n) => vbVirus.start(n), id);
const term = (p, line) => p.evaluate(async (l) => { let t = ''; await handleCommand(l, (x) => { t += (typeof x === 'string' ? x : x.map((y) => y.text ?? y.b ?? y).join('')) + '\n'; }); return t; }, line);
const odd = (p, name) => p.locator('#files-odd li', { hasText: name });
const front = (p, id) => p.evaluate((i) => openWindow(i), id);
/** Nothing of the game is left on the page. */
const clean = async (p) => assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.vx-win, .vx-bar, .vx-floor, .vx-gone, .vx-flip, .vx-shy, .os-icons[data-vx], #files-odd li').length, [...document.querySelectorAll('.os-icons button')].filter((b) => b.style.translate).length]), [0, 0]);

/** How each one shows, and how it is beaten with what a visitor can press. */
const SIX = {
    1: { on: async (p) => {
        const b = p.locator('.os-icons [data-open="win-games"]'), a = await b.boundingBox(); await p.mouse.move(a.x + 50, a.y + 30);
        await b.evaluate(async (e, [x, y]) => { for (;;) { const n = e.getBoundingClientRect(); if (Math.hypot(n.x - x, n.y - y) > 60) return; await new Promise(requestAnimationFrame); } }, [a.x, a.y]);   // it runs away
    }, beat: async (p) => {
        const row = (await term(p, 'ps')).split('\n').find((l) => l.includes('96%')); assert.match(await term(p, 'kill 4'), /Time went on/); assert.ok(await p.locator('.vx-shy').count());
        assert.match(await term(p, 'kill ' + row.trim().split(' ')[0]), /stays that way/);
    } },
    2: { on: async (p) => {
        assert.equal(await p.locator('.vx-win').count(), 4); assert.equal(await p.locator('.vx-win .vx-tag').count(), 4);
        for (let i = 0; i < 12; i++) await p.locator('.vx-win .win-btn-close').last().click(); const n = await p.locator('.vx-win').count(); assert.ok(n > 8 && n <= 12, 'more and more, but not for ever: ' + n);
    }, beat: async (p) => { await p.locator('.vx-bar').click(); await p.locator('.vx-win', { hasText: 'The others are copies' }).locator('.win-btn-close').click(); } },
    3: { on: async (p) => {
        await p.locator('.vx-paper.over').waitFor(); assert.equal((await p.locator('.vx-word .stay').allTextContents()).join(''), 'isaac');
        await p.waitForFunction(() => { const f = document.querySelector('.vx-paper').getBoundingClientRect(); return [...document.querySelectorAll('.down')].every((s) => { const r = s.getBoundingClientRect(); return r.bottom <= f.bottom + 1 && r.top > f.bottom - 75; }); }, null, { timeout: 10000 });   // all in a heap at the bottom, when they have finished falling
    }, beat: async (p) => {
        await front(p, 'win-files'); await odd(p, 'font.dll').locator('.item').click(); await p.keyboard.press('Delete'); assert.equal(await p.locator('#files-odd li').count(), 2);
        await odd(p, 'isaac.dll').locator('.more').click(); await p.locator('#os-context').getByRole('menuitem', { name: 'Delete' }).click();
    } },
    4: { on: async (p) => {
        assert.ok(await p.locator('.os-icons .bin').isHidden()); const pay = p.locator('.vx-win .btn'); for (let i = 0; i < 5; i++) await pay.click(); assert.match(await p.locator('.vx-win').textContent(), /the price goes up/);
        assert.equal(await p.evaluate(() => Object.keys(vbFiles.at(vbFiles.TRASH)).join()), 'old.txt', 'the real one is where it was');
    }, beat: async (p) => { await front(p, 'win-files'); await odd(p, 'trash_copy.zip').locator('.item').click(); await p.keyboard.press('Delete'); assert.equal(await odd(p, 'trash_copy.zip').count(), 1); await odd(p, 'trash_copy.zip').locator('.item').dblclick(); } },
    5: { on: async (p) => {
        await p.waitForFunction(() => getComputedStyle(document.querySelector('.desktop-viewport')).rotate === '180deg');
        const drag = async (sel) => { const r = await p.locator(sel).first().boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x - 200, r.y - 120, { steps: 4 }); await p.mouse.up(); };
        await drag('#win-look .window-header > span'); await drag('.os-icons [data-open="win-chat"]'); await same(p, 'nothing can be put in a wrong place');
    }, beat: async (p) => { await front(p, 'win-look'); await p.locator('.vx-floor select').selectOption('down'); } },
    6: { on: async (p) => {
        await p.locator('.vx-win .win-btn-close').click(); assert.match(await words(p), /advises you not to close/); await p.locator('.vx-win .btn', { hasText: 'Remove everything' }).click(); assert.match(await p.locator('.vx-win .vx-big').textContent(), /1800/);
        await p.getByRole('button', { name: 'Remove: clock.exe' }).click(); assert.match(await p.locator('.vx-win .vx-big').textContent(), /1817/); assert.equal(await p.locator('.os-icons').getAttribute('data-vx'), '2');
    }, beat: (p) => p.getByRole('button', { name: 'Remove: safe_enough.exe' }).click() },
};

for (const [n, { on, beat }] of Object.entries(SIX)) test(`virus ${n}: it starts, "Enough" and Esc end it, its own way beats it, and nothing that is kept changes`, opts, async () => {
    const p = await open({ day: '2020-01-01', off: true }), id = +n;
    await start(p, id); assert.match(await words(p), /not touched/); await on(p); await same(p, 'while it runs');
    await p.evaluate(() => saveFileSystem()); await same(p, 'even when something saves the files in the middle of it');
    assert.ok(await p.evaluate(() => { const r = document.querySelector('.vx-strip .btn:last-child').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.vx-strip'); }), 'the way out is over everything');
    await p.getByRole('button', { name: 'Enough, clean up' }).click(); await clean(p); await same(p, 'after Enough'); assert.match(await words(p), /Nothing of yours/);
    await start(p, id); await p.keyboard.press('Escape'); await clean(p); assert.deepEqual((await kept(p)).won, [], 'stopped is not beaten');
    // three clues, one at a time, and the last one stays
    await start(p, id); const clue = p.locator('.vx-strip .btn').first(), told = new Set();
    for (let i = 1; i < 5; i++) { assert.equal(await clue.textContent(), `Clue ${Math.min(i, 3)} of 3`); await clue.click(); told.add(await words(p)); } assert.equal(told.size, 3);
    if (id !== 1) { const row = (await term(p, 'ps')).split('\n').find((l) => l.includes('96%')).trim().split(' ')[0]; assert.match(await term(p, 'kill ' + row), /started again/); assert.match(await term(p, 'kill ' + row), /Nothing called|usage/i); }
    await beat(p); await clean(p); assert.deepEqual((await kept(p)).won, [id]); assert.match(await words(p), /gone\.$/); await same(p, 'after it was beaten');
    const li = p.locator('#virus-list li').nth(id - 1); assert.ok(await li.evaluate((e) => e === document.activeElement && e.querySelector('p').textContent.length > 100), 'the collection says how the real one works');
    // the page goes away in the middle of it
    await start(p, id); await p.reload(); await p.waitForTimeout(100); await clean(p); await same(p, 'after a reload in the middle'); assert.equal(await words(p), '');
    await end(p);
});

test('with reduced motion they are still there and can be beaten: nothing moves slowly', opts, async () => {
    const p = await open({ day: '2020-01-01', off: true }, { reducedMotion: 'reduce' });
    for (const id of [1, 3, 5]) {
        await start(p, id); assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.transitionProperty === 'translate' || a.transitionProperty === 'rotate').length), 0);
        await SIX[id].on(p); await SIX[id].beat(p); await clean(p);
    }
    assert.deepEqual((await kept(p)).won, [1, 3, 5]); await end(p);
});

test('the file in File: never on the first day, one day in three, only one; opened it starts, thrown away it is over; switched off it does not come', opts, async () => {
    const p = await open(); await p.evaluate(() => { localStorage.removeItem('vb_os_virus'); }); await p.addInitScript(() => { const r = Math.random; Math.random = () => (window.name === 'no' ? 0.9 : 0.1 * r()); });
    const today = await p.evaluate(() => new Date().toLocaleDateString('sv')), yesterday = (more = {}) => p.evaluate((m) => { localStorage.vb_os_virus = JSON.stringify({ day: '2020-01-01', ...m }); }, more);
    const again = async () => { await p.reload(); await front(p, 'win-files'); return p.locator('#files-odd li').count(); };
    await p.evaluate(() => { localStorage.vb_os_virus = '{}'; }); assert.equal(await again(), 0, 'the first visit'); assert.equal((await kept(p)).day, today); assert.equal(await again(), 0, 'the same day');
    await yesterday(); await p.evaluate(() => { window.name = 'no'; }); assert.equal(await again(), 0, 'not every day'); await p.evaluate(() => { window.name = ''; }); assert.equal(await again(), 0, 'already decided for today');
    await yesterday({ won: [1, 2, 3, 4, 6] }); assert.equal(await again(), 1); assert.match(await odd(p, 'free_wallpapers.zip.exe').textContent(), /EXE file/); assert.equal(await again(), 1, 'it waits for that day');
    await p.locator('#files-side button', { hasText: 'Desktop' }).click(); assert.equal(await p.locator('#files-odd li').count(), 0, 'only in Home'); await p.locator('#files-side button', { hasText: 'Home' }).click();
    await odd(p, 'free_wall').locator('.item').click(); assert.equal(await p.locator('.vx-flip').count(), 0, 'one click does nothing'); await p.keyboard.press('Enter'); assert.equal(await p.locator('.vx-flip').count(), 1); await p.keyboard.press('Escape'); assert.equal(await again(), 0, 'it was opened: no more today');
    // thrown away: with the mouse on the trash of the desk, and with the menu
    await yesterday(); await again(); const from = await p.locator('#files-odd .n').boundingBox(), to = await p.locator('#files-side button', { hasText: 'Trash' }).boundingBox();
    await p.mouse.move(from.x + 20, from.y + 8); await p.mouse.down(); await p.mouse.move(to.x + 30, to.y + 12, { steps: 6 }); await p.mouse.up();
    assert.match(await words(p), /without opening/); assert.equal(await p.locator('#files-odd li').count(), 0); assert.equal((await kept(p)).thrown, 1); await front(p, 'win-virus'); assert.match(await p.textContent('#virus-count'), /without opening: 1/);
    await yesterday(); await again(); await p.locator('#files-odd .item').click({ button: 'right' }); await p.locator('#os-context').getByRole('menuitem', { name: 'Delete' }).click(); assert.equal(await p.locator('#files-odd li').count(), 0);
    // off
    await yesterday(); await again(); await front(p, 'win-look'); assert.ok(await p.isChecked('#virus-on')); await p.uncheck('#virus-on'); assert.equal(await p.locator('#files-odd li').count(), 0);
    await yesterday({ off: true }); assert.equal(await again(), 0); assert.ok(!await p.isChecked('#virus-on'));
    await end(p);
});

test('found on purpose: the terminal, Appearance; "show the desktop" and the pet do not trip over its windows; on a phone it says no', opts, async () => {
    const p = await open({ day: '2020-01-01', off: true }); await p.evaluate(() => { closeWindow('win-virus'); });
    assert.match(await term(p, 'virus'), /own window/); assert.ok(await p.isVisible('#win-virus')); await p.evaluate(() => closeWindow('win-virus'));
    await front(p, 'win-look'); await p.locator('#win-look [data-open="win-virus"]').click(); assert.ok(await p.isVisible('#win-virus'));
    await p.getByRole('button', { name: 'Start: The toaster' }).click(); assert.ok(await p.isHidden('#win-virus')); assert.equal(await p.locator('.vx-win').count(), 4);
    await p.click('#os-bare'); await p.click('#os-bare'); assert.ok(await p.isVisible('#win-look')); await p.keyboard.press('Escape'); await clean(p);
    await p.selectOption('#pet-kind', 'cat'); await start(p, 4); assert.match(await p.locator('.vx-win').textContent(), /It is me, the pet/); await p.selectOption('#pet-kind', ''); await p.evaluate(() => localStorage.removeItem('vb_os_pet')); await p.keyboard.press('Escape');
    await end(p);
    const m = await open({ day: '2020-01-01', bait: 1 }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await front(m, 'win-virus');
    assert.ok(await m.isVisible('#virus-phone')); assert.ok(await m.locator('#virus-list button').first().isDisabled()); await start(m, 2); assert.match(await words(m), /on a computer/); assert.equal(await m.locator('.vx-win, #files-odd li').count(), 0);
    await end(m);
});

test('in every language the letters that stay up are the name of the file', opts, async () => {
    for (const lang of ['it', 'es', 'fr', 'de']) {
        const p = await open({ day: '2020-01-01', off: true }, { locale: lang, reducedMotion: 'reduce' }); assert.equal(await p.evaluate(() => VBLang.ui), lang);
        await start(p, 3); assert.equal((await p.locator('.vx-word .stay').allTextContents()).join(''), 'isaac', lang); await end(p);
    }
});
