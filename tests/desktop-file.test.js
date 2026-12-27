// tests/desktop-file.test.js — the files of the desktop (js/os-file.js): the File window, the icons on the desk, the menu of the right button, the trash;
// and the options of the screen: lines, 4:3, the bar and the dial-up screen of 1999, a window dragged away from the full screen (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite(); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
const open = async (options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', locale: 'en-US', reducedMotion: 'reduce', ...options })).newPage();
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('dialog', (d) => { p.errors.push('a window of the browser: ' + d.message()); d.dismiss(); });
    await p.goto(site.base + '/desktop.php');
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const PHONE = { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true };
const names = (p) => p.locator('#files-list .n').allInnerTexts();
const item = (p, name) => p.locator(`#files-list li[data-name="${name}"] .item`);
const onDesk = (p, name) => p.locator(`.os-icons [data-name="${name}"]`);
const menu = (p, text) => p.locator('#os-context').getByRole('menuitem', { name: text, exact: true }).click();
const answer = async (p, text) => { await p.locator('#os-ask').waitFor(); if (text !== undefined) await p.fill('#ask-field', text); await p.click('#ask-yes'); await p.waitForFunction(() => !document.getElementById('os-ask').open); await p.waitForTimeout(50); };   // the answer arrives with the "close" event
const drag = async (p, from, to, at) => {
    const n = from.locator('.n'), a = await (await n.count() ? n : from).boundingBox(), b = await to.boundingBox();   // a row is taken by its name: beside it the mouse draws a rectangle
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
    await p.mouse.move(b.x + (at?.x ?? b.width / 2), b.y + (at?.y ?? b.height / 2), { steps: 6 }); await p.mouse.up();
    await p.waitForFunction(() => !document.body.classList.contains('os-drag'));
};
/** A command; then its answer, or (true) the files that change: a command that succeeds says nothing. */
const term = async (p, cmd, wait) => {
    const before = await p.evaluate(() => { openWindow('win-terminal'); return JSON.stringify(fileSystem); });
    await p.fill('#guest-cmd-input', cmd); await p.press('#guest-cmd-input', 'Enter');
    if (wait === true) await p.waitForFunction((b) => JSON.stringify(fileSystem) !== b, before);
    else if (wait) await p.locator('#guest-term-log p', { hasText: wait }).last().waitFor();
};
const files = async (p) => { await p.evaluate(() => openWindow('win-files')); };

test('folders and files: made, opened, renamed, and the terminal sees the same things', opts, async () => {
    const p = await open();
    await p.click('.os-icons [data-open="win-files"]');
    await p.click('#files-dir'); await answer(p, 'My school');
    assert.ok((await names(p)).includes('My school'));
    await item(p, 'My school').click();
    assert.equal(await p.textContent('#files-path'), 'Home', 'one click only selects');
    assert.match(await p.textContent('#files-status'), /1 selected/);
    await item(p, 'My school').dblclick();
    assert.equal(await p.textContent('#files-path'), 'HomeMy school');
    assert.ok(await p.isVisible('#files-none'));
    await p.click('#files-new'); await answer(p, 'milk.txt');
    await p.fill('#pad-text', 'two bottles'); await p.click('#pad-save');
    await term(p, 'cd "My school"'); await term(p, 'cat milk.txt', 'two bottles');
    await term(p, 'mkdir "in the terminal"', true);
    await files(p);
    assert.deepEqual(await names(p), ['in the terminal', 'milk.txt']);

    // names: never over something else, never a name that breaks the file system; F2 renames
    await item(p, 'milk.txt').click(); await p.keyboard.press('F2');
    for (const bad of ['in the terminal', '__proto__', 'a/b', '..', '  ']) { await p.fill('#ask-field', bad); await p.click('#ask-yes'); assert.ok(await p.textContent('#ask-bad'), bad); }
    await answer(p, 'water.txt');
    assert.deepEqual(await names(p), ['in the terminal', 'water.txt']);
    assert.equal(await p.evaluate(() => document.activeElement.closest('li')?.dataset.name), 'water.txt', 'the focus follows');

    // back, forward, up, the path, the keys
    await p.click('#files-up'); assert.equal(await p.textContent('#files-path'), 'Home');
    await p.click('#files-back'); assert.equal(await p.textContent('#files-path'), 'HomeMy school');
    await p.click('#files-back'); await p.click('#files-ahead');
    await item(p, 'in the terminal').focus(); await p.keyboard.press('Enter');
    assert.equal(await p.textContent('#files-path'), 'HomeMy schoolin the terminal');
    await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace');
    assert.equal(await p.textContent('#files-path'), 'Home');
    await item(p, 'My school').dblclick(); await p.locator('#files-path button', { hasText: 'Home' }).click();
    assert.ok((await names(p)).includes('.config'));

    await p.click('#files-view');
    await p.reload();
    assert.equal(await p.getAttribute('#files-view', 'aria-pressed'), 'true', 'icons or list: remembered');
    assert.ok((await names(p)).includes('My school'));
    await end(p);
});

test('several at once: copy, cut, paste, dragging into a folder; nothing is ever overwritten', opts, async () => {
    const p = await open();
    await term(p, 'mkdir box', true); for (const f of ['a.txt', 'b.txt', 'c.txt']) await term(p, 'echo ' + f + ' > ' + f, true);
    await files(p); await p.click('#win-files .win-btn-max');
    await item(p, 'a.txt').click(); await item(p, 'c.txt').click({ modifiers: ['Shift'] });
    assert.match(await p.textContent('#files-status'), /3 selected/);
    await item(p, 'b.txt').click({ modifiers: ['Control'] });
    await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v');
    assert.ok((await names(p)).includes('a (2).txt') && (await names(p)).includes('c (2).txt') && !(await names(p)).includes('b (2).txt'));
    await item(p, 'b.txt').click();
    await drag(p, item(p, 'b.txt'), item(p, 'box'));
    assert.ok(!(await names(p)).includes('b.txt'));
    await item(p, 'a.txt').click(); await p.keyboard.press('Control+x');
    await item(p, 'box').dblclick();
    await p.click('#files-paste');
    assert.deepEqual(await names(p), ['a.txt', 'b.txt']);
    assert.ok(await p.isDisabled('#files-paste'), 'what was cut is pasted once');

    // a folder never goes inside itself
    await p.click('#files-up'); await item(p, 'box').click(); await p.keyboard.press('Control+x');
    await item(p, 'box').dblclick(); await p.click('#files-paste');
    assert.match(await p.textContent('#ask-text'), /inside itself/); await p.click('#ask-yes');
    assert.deepEqual(await names(p), ['a.txt', 'b.txt']);
    await end(p);
});

test('the trash: put back where it was, emptied only after a question', opts, async () => {
    const p = await open(), trash = () => p.locator('#files-side button', { hasText: 'Trash' }).click();
    await term(p, 'mkdir box', true); await term(p, 'echo one > a.txt', true); await files(p);
    await drag(p, item(p, 'a.txt'), item(p, 'box'));
    await item(p, 'box').dblclick(); await item(p, 'a.txt').click(); await p.keyboard.press('Delete');
    assert.deepEqual(await names(p), []);
    await p.click('#files-up');
    assert.ok(!(await names(p)).includes('.Trash'));
    await trash();
    assert.deepEqual(await names(p), ['a.txt']);
    assert.ok(!await p.isVisible('#files-dir'), 'nothing new is made in the trash');
    await item(p, 'a.txt').click({ button: 'right' }); await menu(p, 'Put back');
    assert.deepEqual(await names(p), []);
    await term(p, 'cd box'); await term(p, 'cat a.txt', 'one'); await files(p);

    await p.locator('#files-side button', { hasText: 'Home' }).click();
    await item(p, 'Desktop').click(); await p.keyboard.press('Delete');
    assert.ok((await names(p)).includes('Desktop'), 'the desk itself stays');
    await item(p, 'box').click(); await p.keyboard.press('Delete');
    await trash(); await p.click('#files-empty');
    await p.click('#ask-no'); assert.deepEqual(await names(p), ['box']);
    await p.click('#files-empty'); await answer(p);
    assert.deepEqual(await names(p), []);
    await end(p);
});

test('the desk: files and folders next to the apps, icons that stay where they are left, also on a smaller screen', opts, async () => {
    const p = await open(), at = async (l) => { const b = await l.boundingBox(); return [Math.round(b.x), Math.round(b.y)]; }, app = (id) => p.locator(`.os-icons [data-open="${id}"]`);
    await p.click('#win-terminal .win-btn-close');
    const right = (x = 1200, y = 600) => p.click('.os-icons', { button: 'right', position: { x, y } });
    await right(); await menu(p, 'New folder'); await answer(p, 'Photos');
    await right(); await menu(p, 'New file'); await answer(p, 'todo.txt');
    await p.click('#win-pad .win-btn-close');
    assert.ok(await onDesk(p, 'Photos').isVisible() && await onDesk(p, 'todo.txt').isVisible());

    const chat = await at(app('win-chat')), games = await at(app('win-games'));
    await drag(p, app('win-chat'), p.locator('.os-icons'), { x: 1010, y: 330 });
    const moved = await at(app('win-chat'));
    assert.ok(moved[0] > 900 && moved[1] > 250, String(moved));
    assert.ok(!await p.isVisible('#win-chat'), 'the end of a drag does not open the app');
    assert.deepEqual(await at(app('win-games')), games, 'the others do not move');
    await drag(p, onDesk(p, 'todo.txt'), app('win-games'));
    assert.notDeepEqual(await at(onDesk(p, 'todo.txt')), games, 'never two in one place');
    await p.reload();
    assert.deepEqual(await at(app('win-chat')), moved);
    await p.setViewportSize({ width: 900, height: 520 });
    const b = await app('win-chat').boundingBox();
    assert.ok(b.x + b.width <= 900 && b.y + b.height <= 520, JSON.stringify(b));
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.waitForFunction(([x]) => Math.round(document.querySelector('.os-icons [data-open="win-chat"]').getBoundingClientRect().x) === x, moved);

    await drag(p, onDesk(p, 'todo.txt'), onDesk(p, 'Photos'));
    assert.equal(await onDesk(p, 'todo.txt').count(), 0);
    await onDesk(p, 'Photos').click();
    assert.deepEqual([await p.textContent('#files-path'), await names(p)], ['HomeDesktopPhotos', ['todo.txt']]);
    await drag(p, item(p, 'todo.txt'), p.locator('.os-icons'), { x: 1250, y: 620 });
    const t = await onDesk(p, 'todo.txt').boundingBox();
    assert.ok(t.x > 1150 && t.y > 500, 'where it was dropped: ' + JSON.stringify(t));
    await onDesk(p, 'todo.txt').focus(); await p.keyboard.press('F2'); await answer(p, 'done.txt');
    assert.deepEqual(await onDesk(p, 'done.txt').boundingBox(), t, 'a new name, the same place');
    await onDesk(p, 'done.txt').click({ button: 'right' }); await menu(p, 'Delete');
    assert.equal(await onDesk(p, 'done.txt').count(), 0);

    await p.evaluate(() => closeWindow('win-files'));
    await right(); await menu(p, 'Tidy up the icons');
    assert.deepEqual(await at(app('win-chat')), chat);
    // from the File window to the desk, with the menu
    await files(p); await p.locator('#files-side button', { hasText: 'Home' }).click();
    await item(p, 'motd.txt').hover(); await p.locator('#files-list li[data-name="motd.txt"] .more').click(); await menu(p, 'Put on the desktop');
    assert.ok(await onDesk(p, 'motd.txt').isVisible() && !(await names(p)).includes('motd.txt'));
    await end(p);
});

test('a window that fills the screen becomes small again when its title is dragged, under the mouse; two clicks go back and forth', opts, async () => {
    const p = await open(), win = () => p.locator('#win-terminal').boundingBox(), title = { position: { x: 300, y: 15 } };
    const small = await win();
    await p.dblclick('#win-terminal .window-header', title);
    assert.equal((await win()).width, 1366);
    await p.mouse.move(1000, 15); await p.mouse.down(); await p.mouse.move(1002, 16);
    assert.equal((await win()).width, 1366, 'not for a hand that shakes');
    await p.mouse.move(900, 200, { steps: 5 });
    const now = await win();
    assert.equal(Math.round(now.width), Math.round(small.width));
    assert.ok(now.x < 900 && now.x + now.width > 900 && Math.abs(now.y - 185) < 3, JSON.stringify(now));
    await p.mouse.up();
    await p.dblclick('#win-terminal .window-header', title); assert.equal((await win()).width, 1366);
    await p.dblclick('#win-terminal .window-header', title); assert.equal(Math.round((await win()).width), Math.round(small.width));
    await end(p);
});

test('old monitor: the lines are of 1999 and every style remembers its own; the 4:3 screen holds windows, menus and wallpaper', opts, async () => {
    const p = await open(), lines = () => p.evaluate(() => getComputedStyle(document.body, '::after').content !== 'none');
    await p.click('.os-icons [data-open="win-look"]');
    const to = (l) => p.check(`[name="os-look"][value="${l}"]`);
    for (const l of ['talvera', 'cyber', 'aero']) { await to(l); assert.ok(!await lines(), l); }
    await to('1999'); assert.ok(await lines() && await p.isChecked('#scanline-toggle'));
    await to('aero'); await p.check('#scanline-toggle'); assert.ok(await lines());
    await to('1999'); await p.uncheck('#scanline-toggle'); assert.ok(!await lines());
    await to('cyber'); assert.ok(!await lines());
    await p.reload(); await to('aero'); assert.ok(await lines()); await to('1999'); assert.ok(!await lines());

    await p.evaluate(() => openWindow('win-games'));
    await p.evaluate(() => openWindow('win-look'));
    await p.check('#crt-toggle');
    const screen = await p.locator('body').boundingBox();
    assert.ok(Math.abs(screen.width / screen.height - 4 / 3) < 0.01 && screen.height <= 768 && Math.abs(screen.x - (1366 - screen.width) / 2) < 1, JSON.stringify(screen));
    const inside = async (sel) => { const b = await p.locator(sel).boundingBox(); assert.ok(b.x >= screen.x && b.y >= screen.y && b.x + b.width <= screen.x + screen.width + 1 && b.y + b.height <= screen.y + screen.height + 1, sel + JSON.stringify(b)); };
    for (const sel of ['#win-games', '#win-look', '.taskbar']) await inside(sel);
    await p.click('#os-menu'); await inside('#os-start'); await p.click('#os-menu');
    await p.reload();
    assert.ok(Math.abs((await p.locator('body').boundingBox()).width - screen.width) < 1, 'remembered');
    await p.evaluate(() => document.querySelectorAll('.draggable-window').forEach((w) => closeWindow(w.id)));
    await p.click('.os-icons', { button: 'right', position: { x: 700, y: 500 } });
    const m = await p.locator('#os-context').boundingBox(), d = await p.locator('.os-icons').boundingBox();
    assert.ok(Math.abs(m.x - d.x - 700) < 3, 'the menu opens under the mouse'); await inside('#os-context');
    await end(p);
});

test('1999: the bar at the top can be closed for good, and so the dial-up screen', opts, async () => {
    const p = await open({ reducedMotion: 'no-preference' });
    await p.click('.os-icons [data-open="win-look"]');
    await p.check('[value="1999"]');
    await p.getByRole('button', { name: 'Do not show it again' }).click();
    assert.equal(await p.locator('.r99-dial').count(), 0);
    assert.ok(await p.isChecked('#r99-skip-toggle'));
    await p.click('.r99-close');
    assert.ok(!await p.isVisible('#r99-strip') && !await p.isChecked('#r99-bar-toggle'));
    await p.reload();
    assert.ok(!await p.isVisible('#r99-strip') && await p.isVisible('.os-icons'));
    await p.check('[value="aero"]'); await p.check('[value="1999"]');
    assert.equal(await p.locator('.r99-dial').count(), 0, 'not shown again');
    await p.check('#r99-bar-toggle'); assert.ok(await p.isVisible('#r99-strip'));
    await p.uncheck('#r99-skip-toggle'); await p.check('[value="aero"]'); await p.check('[value="1999"]');
    assert.equal(await p.locator('.r99-dial').count(), 1);
    await end(p);
});

test('on a phone: one touch opens, the button of every row has the menu, the files of the desk come after the apps', opts, async () => {
    const p = await open(PHONE);
    await p.evaluate(() => { localStorage.setItem('vb_os_43', '1'); localStorage.setItem('vb_os_icons', '{"win-chat":[9,5]}'); }); await p.reload();
    assert.equal((await p.locator('body').boundingBox()).width, 390, 'no 4:3 here');
    await p.tap('.os-icons [data-open="win-files"]');
    await p.tap('#files-dir'); await answer(p, 'Trip');
    await p.tap('#files-list li[data-name="Trip"] .more');
    const m = await p.locator('#os-context').boundingBox();
    assert.ok(m.x >= 0 && m.x + m.width <= 390 && m.y + m.height <= 780);
    await menu(p, 'Put on the desktop');
    await p.tap('#files-list li[data-name="chat"] .item');
    assert.equal(await p.textContent('#files-path'), 'Homechat');
    await p.tap('#win-files .win-btn-back');
    const order = await p.locator('.os-icons button').evaluateAll((all) => all.map((b) => b.dataset.name || b.dataset.open));
    assert.equal(order.at(-1), 'Trip'); assert.equal(order[1], 'win-chat');
    await onDesk(p, 'Trip').tap();
    assert.equal(await p.textContent('#files-path'), 'HomeDesktopTrip');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await end(p);
});

test('the night button works in every style with a light: the pages in the windows follow, texts can be read, the glass stays glass', opts, async () => {
    const p = await open(), root = (f) => p.evaluate(f);
    await p.click('.os-icons [data-open="win-tools"]');
    const page = p.frameLocator('#win-tools iframe').locator('html'); await page.locator('h1').waitFor();
    await p.click('.os-icons [data-open="win-look"]');
    const night = () => root(() => document.documentElement.classList.contains('night'));
    /** The lowest contrast of the texts on the grounds of a style. */
    const contrast = () => root(() => {
        const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), s = getComputedStyle(document.documentElement);
        const light = (v) => { g.fillStyle = s.getPropertyValue(v); g.fillRect(0, 0, 1, 1); const [r, b, c] = [...g.getImageData(0, 0, 1, 1).data].map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * b + 0.0722 * c; };
        const all = [];
        for (const t of ['--ink', '--ink-2', '--link', '--bad', '--good', '--warn']) for (const w of ['--win', '--card', '--bar']) { const [a, b] = [light(t), light(w)].sort((x, y) => y - x); all.push([(a + 0.05) / (b + 0.05), t + ' on ' + w]); }
        return all.sort((x, y) => x[0] - y[0])[0];
    });
    const seen = new Set();
    for (const l of ['talvera', 'aero', '1999']) {
        await p.check(`[name="os-look"][value="${l}"]`);
        assert.equal(await night(), false);
        await p.click('.nightbtn');
        assert.ok(await night(), l);
        await p.waitForFunction(() => document.querySelector('#win-tools iframe').contentDocument.documentElement.classList.contains('night'), null, { timeout: 3000 });   // it hears of the choice a moment later
        const [low, where] = await contrast();
        assert.ok(low >= 4.5, `${l}: ${where} ${low}`);
        const win = await root(() => getComputedStyle(document.documentElement).getPropertyValue('--win'));
        assert.equal(await page.evaluate((e) => getComputedStyle(e).getPropertyValue('--win')), win, 'the same colours inside');
        seen.add(win);
        if (l === 'aero') assert.match(await root(() => getComputedStyle(document.getElementById('win-look')).backgroundColor + getComputedStyle(document.getElementById('win-look')).backdropFilter), /rgba\(.+, 0\.\d+\)blur/);
        await p.check('[name="os-night"][value="0"]');   // the same choice from the Appearance window
        assert.ok(!await night() && await p.evaluate(() => localStorage.getItem('vb_night')) === '0');
        await p.check('[name="os-night"][value=""]');
        assert.equal(await p.evaluate(() => localStorage.getItem('vb_night')), null, 'like the device again');
    }
    assert.equal(seen.size, 3);
    await p.check('[name="os-look"][value="cyber"]');
    assert.ok(await night() && !await p.isVisible('.nightbtn') && !await p.isVisible('.os-light'), 'Cyberpunk is always dark');
    await end(p);
});

test('a narrow File window: the names keep their room, no column covers another', opts, async () => {
    const p = await open();
    await p.click('.os-icons [data-open="win-files"]');
    for (const style of ['', 'cyber', 'aero', 'retro1999']) for (const width of [900, 780, 700, 600, 515, 400, 300, 257]) {
        const bad = await p.evaluate(([css, w]) => {
            document.documentElement.classList.remove('cyber', 'aero', 'retro1999'); if (css) document.documentElement.classList.add(css);
            const win = document.getElementById('win-files'); win.style.width = w + 'px'; win.style.left = '10px';
            const out = [];
            for (const row of [document.querySelector('.files-head'), ...document.querySelectorAll('#files-list .item')]) {
                const cells = [...row.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width);
                cells.forEach((r, i) => { if (i && r.left < cells[i - 1].right - 17) out.push('covered ' + row.textContent); });   // the buttons of the head reach 8 pixels out on each side
                const n = row.querySelector('.n'); if (n && n.getBoundingClientRect().width < 60) out.push('name ' + n.getBoundingClientRect().width);
            }
            const list = document.getElementById('files-list'); if (list.scrollWidth > list.clientWidth) out.push('scrolls sideways');
            return out;
        }, [style, width]);
        assert.deepEqual(bad, [], `${style || 'talvera'} ${width}`);
    }
    await end(p);
});
