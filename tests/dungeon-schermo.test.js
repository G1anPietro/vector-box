// tests/dungeon-schermo.test.js: the Server Dungeon fits its screen: the start screen can be used and the map has room (needs Playwright, else only the css rules are checked).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');

test('the guide under the game never takes the room of the start screen or of the map', async () => {
    const css = fs.readFileSync(path.join(__dirname, '../public/css/dungeon.css'), 'utf8');
    assert.match(css, /body\.ingame \.vb-guide \{ display: none; \}/);
    const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
    if (!chromium) return;
    const site = await startSite(), b = await chromium.launch();
    try {
        for (const viewport of [{ width: 360, height: 780 }, { width: 1280, height: 800 }]) {
            const p = await b.newPage({ viewport });
            await p.goto(`${site.base}/pages/dungeon.html`);
            await p.click('#dg-start', { timeout: 5000 });
            const map = await p.evaluate(() => document.getElementById('dg-wrap').getBoundingClientRect().height);
            assert.ok(map > 250, `${viewport.width}px: the map is ${map}px high`);
            await p.close();
        }
    } finally { await b.close(); await site.stop(); }
});
