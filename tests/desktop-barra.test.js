// tests/desktop-barra.test.js — the bar of the desktop (js/os-barra.js): the menu of a window's button, "show the desktop", the calendar, the files in the search,
// the halves of the screen and the screen saver (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
const desk = async (options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', locale: 'en-US', ...options })).newPage();
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.errors.push(m.text()); });
    await p.goto(site.base + '/desktop.php');
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const open = (p) => p.locator('.draggable-window:not(.hidden)').evaluateAll((all) => all.map((w) => w.id).sort());
const menu = async (p, id, text) => { await p.click('#tb-' + id, { button: 'right' }); await p.locator('#os-context').getByRole('menuitem', { name: text, exact: true }).click(); };
const box = (p, id) => p.locator('#' + id).evaluate((w) => { const a = w.parentElement; return [w.offsetLeft / a.clientWidth, w.offsetWidth / a.clientWidth, w.offsetHeight / a.clientHeight].map((n) => Math.round(n * 100) / 100); });

test('the button of a window: its menu, the wheel button; "show the desktop" puts everything away and back in the same order', opts, async () => {
    const p = await desk();
    for (const id of await open(p)) await p.evaluate((w) => closeWindow(w), id);
    await p.evaluate(() => { openWindow('win-files'); openWindow('win-look'); });
    await menu(p, 'win-files', 'Left half'); assert.deepEqual(await box(p, 'win-files'), [0, 0.5, 1]);
    await menu(p, 'win-look', 'Fill the screen'); assert.deepEqual(await box(p, 'win-look'), [0, 1, 1]);
    await menu(p, 'win-look', 'Right half'); assert.deepEqual(await box(p, 'win-look'), [0.5, 0.5, 1]);
    await p.click('#os-bare'); assert.deepEqual(await open(p), []);
    await p.click('#os-bare'); assert.deepEqual(await open(p), ['win-files', 'win-look']);
    assert.equal(await p.getAttribute('#tb-win-look', 'aria-pressed'), 'true', 'the one that was in front');
    await p.click('#os-bare'); await p.click('#tb-win-files', { button: 'middle' }); await p.click('#os-bare');
    assert.deepEqual(await open(p), ['win-look'], 'the one closed meanwhile stays closed');
    await menu(p, 'win-look', 'Put away'); await menu(p, 'win-look', 'Show'); assert.deepEqual(await open(p), ['win-look']);
    await end(p);
});

test('dragging to an edge shows where the window goes', opts, async () => {
    const p = await desk();
    await p.evaluate(() => openWindow('win-look'));
    const h = await p.locator('#win-look .window-header').boundingBox(), shade = p.locator('.os-half');
    await p.mouse.move(h.x + 60, h.y + 10); await p.mouse.down(); await p.mouse.move(500, 300); assert.ok(await shade.isHidden());
    await p.mouse.move(1365, 300); assert.ok(await shade.isVisible()); assert.ok((await shade.boundingBox()).x > 680);
    await p.mouse.move(700, 300); assert.ok(await shade.isHidden(), 'away from the edge');
    await p.mouse.move(0, 300); await p.mouse.up();
    assert.ok(await shade.isHidden()); assert.deepEqual(await box(p, 'win-look'), [0, 0.5, 1]);
    await end(p);
});

test('the calendar: today, the other months, Escape; the week starts as in the language of the page', opts, async () => {
    const p = await desk(), now = new Date();
    await p.click('#os-when');
    assert.equal(await p.textContent('#os-cal td[aria-current]'), String(now.getDate()));
    assert.equal(await p.locator('#os-cal td:not(:empty)').count(), new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
    const column = await p.locator('#os-cal td[aria-current]').evaluate((td) => td.closest('table').rows[0].cells[td.cellIndex].abbr);
    assert.equal(column, now.toLocaleDateString('en-US', { weekday: 'long' }));
    await p.getByRole('button', { name: 'Month after' }).click();
    assert.equal(await p.textContent('#os-cal .cal-top p'), new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
    assert.equal(await p.locator('#os-cal td[aria-current]').count(), 0);
    await p.click('#os-cal .cal-day'); assert.equal(await p.locator('#os-cal td[aria-current]').count(), 1);
    await p.keyboard.press('Escape'); assert.ok(await p.isHidden('#os-cal'));
    await p.click('#os-when'); await p.mouse.click(700, 200); assert.ok(await p.isHidden('#os-cal'));
    await end(p);
});

test('the search of the start menu finds the files too, not the ones in the trash', opts, async () => {
    const p = await desk();
    await p.evaluate(() => { const home = fileSystem['~'].children; home.box = { type: 'dir', children: { 'Shopping <b>.txt': { type: 'file', content: 'milk' } } }; home['.Trash'] = { type: 'dir', children: { 'shopping old.txt': { type: 'file', content: '' } } }; saveFileSystem(); });
    await p.click('#os-menu'); await p.fill('#os-find', 'shop');
    assert.deepEqual(await p.locator('#os-found button').allInnerTexts().then((all) => all.map((t) => t.split('\n').map((x) => x.trim()))), [['Shopping <b>.txt', '~/box']]);
    await p.press('#os-find', 'Enter');
    assert.ok(await p.isVisible('#win-pad')); assert.equal(await p.inputValue('#win-pad textarea'), 'milk'); assert.ok(await p.isHidden('#os-start'));
    await p.click('#os-menu'); assert.equal(await p.locator('#os-found button').count(), 0, 'the field starts empty again');
    await end(p);
});

test('the screen saver: tried by hand, after five minutes when it is on, gone at the first key', opts, async () => {
    const p = await desk();
    await p.clock.install(); await p.reload();
    const saver = p.locator('.os-saver');
    await p.evaluate(() => openWindow('win-look'));
    await p.click('#saver-try'); await p.clock.runFor(100); assert.equal(await saver.count(), 1);
    await p.keyboard.press('Shift'); assert.equal(await saver.count(), 0);
    await p.clock.runFor(400000); assert.equal(await saver.count(), 0, 'off at the start');
    await p.check('#saver-toggle'); await p.clock.runFor(200000); assert.equal(await saver.count(), 0);
    await p.clock.runFor(120000); assert.equal(await saver.count(), 1);
    await p.mouse.move(300, 300); await p.mouse.move(400, 300); assert.equal(await saver.count(), 0);
    await end(p);
});
