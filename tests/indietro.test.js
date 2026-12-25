// tests/indietro.test.js — the way back is the same round button on every page: at least 40px, its words still there for screen readers (needs Playwright, else skipped)
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

test('every game goes back with the round button', { skip: !chromium && 'Playwright missing' }, async () => {
    const site = await startSite(), browser = await chromium.launch();
    try {
        const p = await (await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'it-IT', serviceWorkers: 'block' })).newPage();
        for (const f of [...fs.readdirSync(path.join(__dirname, '../public/pages')).filter((x) => x.endsWith('.html')), 'poker.php']) {
            await p.goto(site.base + '/pages/' + f);
            const back = p.locator('.ar-top > a:first-child, .topbar .back-btn, .top .home, .dg-back, .sol-brand').first();
            await back.waitFor();
            const b = await back.boundingBox();
            assert.ok(b.width === b.height && b.width >= 40, f + ' ' + JSON.stringify(b));
            const look = await back.evaluate((e) => ({ round: getComputedStyle(e).borderRadius, arrow: getComputedStyle(e, '::before').maskImage, words: (e.ariaLabel || e.textContent).replace('←', '').trim(), wide: document.documentElement.scrollWidth }));
            assert.equal(look.round, '50%', f); assert.match(look.arrow, /^url/, f); assert.ok(look.words.length > 3, f + ': no words for screen readers'); assert.ok(look.wide <= 360, f + ' is wider than the phone');
        }
    } finally { await browser.close(); await site.stop(); }
});
