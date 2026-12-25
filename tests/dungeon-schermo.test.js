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
        // the arrow buttons on a phone held sideways, the keys of a focused button, the bot's screen
        for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
            const p = await b.newPage({ viewport });
            await p.goto(`${site.base}/pages/dungeon.html?lang=en`);
            await p.click('#dg-start');
            await p.evaluate(() => { document.getElementById('dg-game').classList.replace('mode-touch', 'mode-dpad'); });
            const off = await p.evaluate(() => [...document.querySelectorAll('.dg-dpad button, .dg-acts button')].filter((e) => e.getBoundingClientRect().bottom > innerHeight + 1).length);
            assert.equal(off, 0, `${viewport.width}px: buttons under the edge of the screen`);
            const turn = () => p.evaluate(() => window.RogueUI.state().turn);
            const before = await turn();
            await p.focus('#dg-menu');
            await p.keyboard.press('Space');
            assert.equal(await turn(), before, 'the key goes to the button, not to the hero');
            assert.equal(await p.locator('#dg-modal').isVisible(), true);
            const focus = () => p.evaluate(() => document.activeElement.id);
            assert.equal(await focus(), 'dg-mtitle', 'an open sheet has the focus');
            for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !document.activeElement.closest('.dg-top, .dg-screen')), 'the keyboard stays out of the game under the sheet'); }
            await p.keyboard.press('Escape');
            await p.waitForFunction(() => document.activeElement.id === 'dg-menu', null, { timeout: 2000 });
            await p.close();
        }
        const p = await b.newPage({ viewport: { width: 390, height: 844 } });
        await p.goto(`${site.base}/pages/dungeon.html?lang=en`);
        await p.click('#dg-watch');
        await p.locator('#dg-mbody button', { hasText: 'Start' }).click();
        const [stage, room] = await p.evaluate(() => ['dg-stage', 'dg-wrap'].map((id) => document.getElementById(id).getBoundingClientRect().height));
        assert.ok(stage <= room + 1, `the bot's map (${stage}px) covers the lines around it (${room}px)`);
    } finally { await b.close(); await site.stop(); }
});
