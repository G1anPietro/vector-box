// tests/desktop-animale.test.js — the pet of the desktop (js/os-animale.js): off until it is called, it stands on the bar and on the windows and goes with them, it can be stroked, picked up
// and dropped, it takes offence when nobody looks, and it is not there when it would be in the way (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
/** kind: the pet that is already there; dice: what every Math.random() gives. The clock of the timers is ours, the animations keep the real one. */
const open = async (options = {}, kind = 'cat', dice = 0.3) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options })).newPage();
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.clock.install();
    await p.addInitScript(([k, d]) => { localStorage.vb_os_saver = '{"min":0}'; window.dice = d; Math.random = () => window.dice; if (k && !localStorage.vb_os_pet) localStorage.vb_os_pet = k; }, [kind, dice]);
    await p.goto(site.base + '/desktop.php'); await p.evaluate(() => closeWindow('win-terminal'));
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const pet = (p) => p.locator('.os-pet');
const pose = (p) => pet(p).getAttribute('data-pose');
const says = (p) => p.locator('.os-pet p:not([hidden])').count().then((n) => (n ? p.locator('.os-pet p').textContent() : ''));
/** [the middle of its feet, how far they are from the bottom of the desk, their height on the screen] */
const feet = (p) => p.evaluate(() => { const r = document.querySelector('.os-pet').getBoundingClientRect(), v = document.querySelector('.desktop-viewport').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(v.bottom - r.bottom), Math.round(r.bottom)]; });
const quiet = async (p) => { await p.waitForFunction(() => { const e = document.querySelector('.os-pet'); return !e.getAnimations().length && e.dataset.pose !== 'walk' && e.dataset.pose !== 'held'; }); await p.waitForTimeout(60); };
const put = (p, id, left, top) => p.evaluate(([i, l, t]) => { openWindow(i); const w = document.getElementById(i); w.style.left = l + 'px'; w.style.top = t + 'px'; }, [id, left, top]);
const drag = async (p, x, y) => { const [a, , b] = await feet(p); await p.mouse.move(a, b - 12); await p.mouse.down(); await p.mouse.move(x, y, { steps: 5 }); assert.equal(await pose(p), 'held'); await p.mouse.up(); await quiet(p); };

test('nobody has a pet until it is called, from the menu of the desk or from Appearance; it is remembered, and sent away it leaves nothing', opts, async () => {
    const p = await open({}, ''); assert.equal(await pet(p).count(), 0);
    const menu = async (name) => { await p.mouse.click(700, 300, { button: 'right' }); await p.locator('#os-context').getByRole('menuitem', { name }).click(); };
    await menu('Call a pet'); await pet(p).waitFor(); assert.equal(await says(p), 'So this is where you work.'); assert.equal(await pet(p).getAttribute('aria-hidden'), 'true');
    assert.equal((await feet(p))[1], 0, 'on the bar'); await p.clock.runFor(6500); assert.equal(await says(p), '');
    await p.evaluate(() => openWindow('win-look')); assert.equal(await p.inputValue('#pet-kind'), 'cat'); await p.selectOption('#pet-kind', 'dragon');
    await p.reload(); await pet(p).waitFor(); assert.equal(await p.inputValue('#pet-kind'), 'dragon');
    await p.evaluate(() => closeWindow('win-look')); await menu('Send the pet away'); assert.equal(await pet(p).count(), 0); await p.clock.runFor(400000);
    await p.reload(); await p.evaluate(() => 1); assert.equal(await pet(p).count(), 0);
    await end(p);
});

test('nobody near it for three minutes: it turns its back and says so; a stroke, and it is a friend again; asleep it can be woken', opts, async () => {
    const p = await open(); await quiet(p); assert.equal(await pose(p), 'sit');
    await p.mouse.move(20, 300); await p.clock.runFor(150000); assert.notEqual(await pose(p), 'back');
    await p.clock.runFor(60000); assert.equal(await pose(p), 'back'); let words = ''; for (let i = 0; i < 30 && !words; i++) { await p.clock.runFor(5000); words = await says(p); } assert.ok(words, 'every two minutes it says something');
    await p.clock.runFor(300000); assert.equal(await pose(p), 'back', 'it does not get over it by itself');
    const [x, , y] = await feet(p); await p.mouse.click(x, y - 12); await quiet(p); assert.equal(await pose(p), 'sit'); assert.equal(await says(p), 'Took you long enough.');
    await p.mouse.click(x, y - 12); await quiet(p); assert.equal(await says(p), 'Go on.');
    await p.evaluate(() => { window.dice = 0.1; }); await p.clock.runFor(12000); assert.equal(await pose(p), 'sleep');
    await p.mouse.click(x, y - 8); await quiet(p); assert.equal(await says(p), 'I was almost at the end of the dream.');
    // the eyes go where the mouse is
    const eye = () => p.evaluate(() => document.querySelector('.os-pet').style.getPropertyValue('--x')); await p.mouse.move(x - 300, y - 40); await p.waitForTimeout(90); await p.mouse.move(x - 320, y - 40); assert.equal(await eye(), '-1.4px');
    await end(p);
});

test('it walks and jumps on a window; picked up it falls where it is left; it goes with its window and falls when that is put away', opts, async () => {
    const p = await open(); await quiet(p); await put(p, 'win-pad', 500, 300);
    const top = (await p.locator('#win-pad').boundingBox()).y; await p.clock.runFor(100);
    await drag(p, 700, 150); assert.equal((await feet(p))[2], Math.round(top)); assert.equal((await feet(p))[0], 700); assert.equal(await says(p), 'I can walk, you know.');
    await put(p, 'win-pad', 560, 340); await p.waitForTimeout(60); let f = await feet(p); assert.deepEqual([f[0], f[2]], [760, Math.round(top) + 40], 'with the window');
    // a window in front covers it, and does not have it over its buttons
    await put(p, 'win-status', 600, 200); await p.waitForTimeout(60); assert.ok(await p.evaluate(() => +document.querySelector('.os-pet').style.zIndex < +document.getElementById('win-status').style.zIndex));
    await p.evaluate(() => closeWindow('win-status')); await p.evaluate(() => minimizeWindow('win-pad')); await quiet(p); assert.equal((await feet(p))[1], 0, 'down on the bar');
    await p.evaluate(() => { openWindow('win-pad'); window.dice = 0.9; }); await p.clock.runFor(20000); await quiet(p); f = await feet(p); assert.equal(f[2], Math.round(top) + 40, 'it jumped up by itself'); assert.ok(f[0] > 560 && f[0] < 1200);
    await end(p);
});

test('never in the way: only its body takes the mouse, it keeps off the icons, it goes when a window fills the screen; still, nothing runs', opts, async () => {
    const p = await open(); await quiet(p);
    const [x, , y] = await feet(p); assert.ok(await p.evaluate(([a, b]) => !document.elementFromPoint(a - 24, b - 43).closest('.os-pet') && !!document.elementFromPoint(a, b - 12).closest('.os-pet'), [x, y]));
    assert.ok(await p.evaluate(() => { const r = document.querySelector('.os-pet').getBoundingClientRect(); return [...document.querySelectorAll('.os-icons button')].every((b) => { const q = b.getBoundingClientRect(); return q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom; }); }));
    assert.equal(await p.evaluate(() => document.querySelector('.os-pet').getAnimations({ subtree: true }).length), 0);
    await p.evaluate(() => { openWindow('win-pad'); toggleMaximize('win-pad'); }); await p.waitForTimeout(60); assert.ok(await pet(p).isHidden());
    await p.evaluate(() => toggleMaximize('win-pad')); await p.waitForTimeout(60); assert.ok(await pet(p).isVisible());
    await p.setViewportSize({ width: 1280, height: 700 }); await quiet(p); assert.equal((await feet(p))[1], 0);
    await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(80); assert.ok(await pet(p).isHidden(), 'not on a phone');
    await end(p);
});

test('with reduced motion it sits, and that is all; it can still be stroked and moved', opts, async () => {
    const p = await open({ reducedMotion: 'reduce' }, 'fox', 0.9); const a = await feet(p);
    await p.clock.runFor(600000); assert.equal(await pose(p), 'sit'); assert.deepEqual(await feet(p), a); assert.equal(await says(p), '');
    await p.mouse.click(a[0], a[2] - 12); assert.ok(await says(p)); await put(p, 'win-pad', 500, 300);   // over the pet: it finds another place
    const [x, , y] = await feet(p); assert.ok(await p.evaluate(([l, t]) => !!document.elementFromPoint(l, t).closest('.os-pet'), [x, y - 12])); await p.mouse.move(x, y - 12); await p.mouse.down(); await p.mouse.move(700, 200, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(60);
    assert.equal((await feet(p))[2], Math.round((await p.locator('#win-pad').boundingBox()).y)); assert.equal(await pose(p), 'sit');
    await end(p);
});
