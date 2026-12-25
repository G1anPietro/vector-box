// tests/sistema-operativo.test.js — desktop.php as an operating system: styles, start menu, bar, pages inside windows, files (js/os.js, js/window_manager.js; needs Playwright, else skipped)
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
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(site.base + '/desktop.php');
    return p;
};
const PHONE = { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true };
const box = (p, sel) => p.locator(sel).boundingBox();
const drag = async (p, id, x, y) => { const b = await box(p, `#${id} .window-header`); await p.mouse.move(b.x + 90, b.y + 12); await p.mouse.down(); await p.waitForFunction(() => document.body.classList.contains('os-drag')); await p.mouse.move(x, y, { steps: 5 }); await p.mouse.up(); await p.waitForFunction(() => !document.body.classList.contains('os-drag')); await p.waitForTimeout(60); };   // the reduced motion of the old stylesheet is a transition of 0.01 ms

test('the four styles: chosen in Appearance, remembered, on the pages inside the windows too', opts, async () => {
    const p = await open(), has = (c) => p.evaluate((x) => document.documentElement.classList.contains(x), c), win = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--win').trim());
    await p.click('.os-icons [data-open="win-tools"]');
    const page = p.frameLocator('#win-tools iframe').locator('html');
    await page.locator('h1').waitFor();
    assert.match(await page.getAttribute('class'), /inwin/);
    assert.ok(!await page.locator('.deskbar').isVisible(), 'one bar only: the one of the system');
    await p.click('.os-icons [data-open="win-look"]');
    const colours = [await win()];
    for (const look of ['cyber', 'aero', '1999', 'talvera', 'aero']) {
        await p.check(`[name="os-look"][value="${look}"]`);
        const c = look === '1999' ? 'retro1999' : look;
        for (const x of ['cyber', 'aero', 'retro1999']) assert.equal(await has(x), x === c, look + ' ' + x);
        assert.equal(await page.evaluate((e, x) => e.classList.contains(x), c), c !== 'talvera', look);
        assert.equal(await p.isVisible('#rice-selector'), look === 'cyber');
        colours.push(await win());
    }
    assert.equal(new Set(colours).size, 4);
    await p.reload();
    assert.ok(await has('aero') && await p.isChecked('[value="aero"]'), 'remembered');
    await p.evaluate(() => VBRetro.set(true)); await p.reload();
    assert.ok(await has('retro1999') && !await has('aero'));
    await p.click('.r99-back');
    assert.ok(await has('aero'), 'back from 1999 to the style of before');
    assert.deepEqual(p.errors, []);
    await p.context().close();
});

test('windows: minimised in the bar, half of the screen, all of it, pages stop when closed, everything is remembered', opts, async () => {
    const p = await open(), area = await box(p, '.desktop-viewport');
    assert.equal(await p.locator('.taskbar-btn:visible').count(), 1, 'only what is open is in the bar');
    await p.click('#win-terminal .win-btn-min');
    assert.ok(!await p.isVisible('#win-terminal') && await p.isVisible('#tb-win-terminal'));
    await p.click('#tb-win-terminal'); assert.ok(await p.isVisible('#win-terminal'));
    await p.click('#tb-win-terminal'); assert.ok(!await p.isVisible('#win-terminal'), 'in front: the bar puts it away');
    await p.click('#tb-win-terminal');

    const free = await box(p, '#win-terminal');
    await drag(p, 'win-terminal', 1365, 300);
    let b = await box(p, '#win-terminal');
    assert.ok(Math.abs(b.x - 683) < 2 && Math.abs(b.width - 683) < 2 && Math.abs(b.height - area.height) < 2, JSON.stringify(b));
    await drag(p, 'win-terminal', 600, 200);
    assert.equal(Math.round((await box(p, '#win-terminal')).width), Math.round(free.width), 'its own size again');
    await drag(p, 'win-terminal', 600, 0);
    assert.equal((await box(p, '#win-terminal')).width, 1366);
    await p.dblclick('#win-terminal .window-header', { position: { x: 200, y: 15 } });
    assert.ok((await box(p, '#win-terminal')).width < 800);

    await p.click('#os-menu'); await p.fill('#os-find', 'wiki'); await p.keyboard.press('Enter');
    await p.frameLocator('#win-wiki iframe').locator('h1').waitFor();
    assert.ok(!await p.isVisible('#os-start'));
    await drag(p, 'win-wiki', 700, 90);
    assert.equal(await p.evaluate(() => document.body.classList.contains('os-drag')), false);
    await p.evaluate(() => bringToFront(document.getElementById('win-terminal')));
    await p.frameLocator('#win-wiki iframe').locator('body').click({ position: { x: 700, y: 400 } }).catch(() => {});
    await p.reload();
    await p.frameLocator('#win-wiki iframe').locator('h1').waitFor();
    await p.click('#tb-win-wiki'); if (!await p.isVisible('#win-wiki')) await p.click('#tb-win-wiki');
    await p.click('#win-wiki .win-btn-close');
    assert.equal(await p.getAttribute('#win-wiki iframe', 'src'), null);
    assert.ok(!await p.isVisible('#tb-win-wiki'));
    assert.deepEqual(p.errors, []);
    await p.context().close();
});

test('a page inside a window: a link to the desktop does not put a desktop inside the desktop', opts, async () => {
    const p = await open();
    await p.click('.os-icons [data-open="win-games"]');
    await p.frameLocator('#win-games iframe').locator('h1').first().waitFor();
    await Promise.all([p.waitForEvent('framenavigated', (f) => f === p.mainFrame()), p.evaluate(() => { document.querySelector('#win-games iframe').contentWindow.location.href = '/desktop.php'; })]);
    assert.ok(p.url().endsWith('/desktop.php'));
    await p.context().close();
});

test('files: the same as in the terminal; new, open, delete; the menu of the right button', opts, async () => {
    const p = await open(), names = () => p.locator('#files-list li button:first-child').allInnerTexts();
    await p.click('.desktop-viewport', { button: 'right', position: { x: 1300, y: 650 } });
    p.once('dialog', (d) => d.accept('spesa.txt'));
    await p.click('#ctx-new');
    await p.fill('#nano-modal textarea', 'latte');
    await p.locator('#nano-modal button').first().click();
    await p.click('.os-icons [data-open="win-files"]');
    assert.ok((await names()).includes('spesa.txt'));
    await p.fill('#guest-cmd-input', 'cat spesa.txt'); await p.press('#guest-cmd-input', 'Enter');
    await p.locator('#guest-term-log', { hasText: 'latte' }).waitFor();
    await p.evaluate(() => openWindow('win-files'));
    await p.locator('#files-list button', { hasText: '.config' }).first().click();
    assert.deepEqual([await p.textContent('#files-path'), await names()], ['~/.config', ['rice.conf']]);
    await p.click('#files-up');
    p.once('dialog', (d) => d.accept());
    await p.click('#files-list [aria-label="Delete: spesa.txt"]');
    assert.ok(!(await names()).includes('spesa.txt'));
    assert.deepEqual(p.errors, []);
    await p.context().close();
});

test('on a phone: icons first, an app of the desktop covers them and "back" returns, an app with a page is that page', opts, async () => {
    const p = await open(PHONE);
    assert.ok(await p.isVisible('.os-icons') && !await p.isVisible('#win-terminal'));
    for (const back of [() => p.goBack(), () => p.tap('#win-status .win-btn-back')]) {
        await p.tap('.os-icons [data-open="win-status"]');
        await p.waitForSelector('#win-status', { state: 'visible', timeout: 3000 });
        await p.waitForSelector('.os-icons', { state: 'hidden', timeout: 3000 });
        await back();
        await p.waitForSelector('.os-icons', { state: 'visible', timeout: 3000 });
        assert.ok(!await p.isVisible('#win-status'));
    }
    await p.tap('#os-menu'); assert.ok(await p.isVisible('#os-start .os-out') && !await p.isVisible('.os-apps') && !await p.isVisible('#os-find'), 'no second copy of the icons');
    await Promise.all([p.waitForURL('**/pages/strumenti.php'), p.tap('.os-icons [data-open="win-tools"]')]);
    assert.ok(!await p.evaluate(() => document.documentElement.classList.contains('inwin')));
    await p.goBack();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(p.errors, []);
    await p.context().close();
});
