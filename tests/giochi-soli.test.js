// tests/giochi-soli.test.js — the small solo games in a real browser: what only shows by playing them (long press, live records, links, building while paused)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const PUB = path.join(__dirname, '..', 'public');

test('every text the scripts ask for exists in English too (a missing one shows its key)', () => {
    for (const g of ['minato', 'sudoku', 'dueamila', 'memory', 'tris', 'snake', 'forza4', 'dama', 'impiccato', 'simon', 'tetris', 'parola', 'vita', 'difesa']) {
        const js = fs.readFileSync(path.join(PUB, 'js', g + '.js'), 'utf8') + fs.readFileSync(path.join(PUB, 'js', 'arcade-fx.js'), 'utf8');
        const en = [...js.matchAll(/VBI18N\.add\('en', \{[\s\S]*?\}\);/g)].join('\n');
        const asked = new Set([...js.matchAll(/(?:VBLang\.t|\b[tT]|\bsay|\bmsg|\bshowMsg)\('(\w+)'[,)]/g)].map((m) => m[1]));
        for (const k of asked) assert.match(en, new RegExp('\\b' + k + ':'), g + ': ' + k);
    }
});

test('the solo games in a browser', { skip: !chromium && 'Playwright missing' }, async (t) => {
    const site = await startSite();
    const b = await chromium.launch();
    const open = async (page) => { const p = await (await b.newContext({ locale: 'it-IT' })).newPage(); p.setDefaultTimeout(5000); await p.goto(`${site.base}/pages/${page}.html`); return p; };
    try {
        await t.test('minesweeper: a long press puts one flag also when the browser sends contextmenu; the best time shows at once', async () => {
            const p = await open('minato');
            await p.evaluate(async () => {
                const c = document.querySelector('#mn-board .cell'), o = { bubbles: true, cancelable: true, pointerType: 'touch' };
                c.dispatchEvent(new PointerEvent('pointerdown', o)); await new Promise((r) => setTimeout(r, 500));
                c.dispatchEvent(new MouseEvent('contextmenu', o)); c.dispatchEvent(new PointerEvent('pointerup', o));
            });
            assert.equal(await p.textContent('#mn-mines'), '009');
            await p.click('#mn-board .cell', { button: 'right' });
            assert.equal(await p.textContent('#mn-mines'), '010', 'the right button of a mouse still works');
            await p.evaluate(async () => {   // the same field in a copy of the game: its mines are the ones to avoid
                const seed = () => Minato.makeRng(7), g = Minato.newGame('easy', seed()); Math.random = seed(); document.getElementById('mn-face').click();
                Minato.reveal(g, 40); const cells = document.querySelectorAll('#mn-board .cell'); cells[40].click();
                await new Promise((r) => setTimeout(r, 1100));   // a time of 0 seconds is not a record
                cells.forEach((c, i) => { if (!g.bomb[i] && !c.classList.contains('open')) c.click(); });
            });
            assert.match(await p.textContent('#mn-msg'), /Hai vinto/);
            assert.match(await p.textContent('#mn-best'), /^\d+ s$/);
        });
        await t.test('tetris: the record stays when a new game starts in the middle; Enter works on the buttons; Caps Lock does not matter', async () => {
            const p = await open('tetris');
            await p.keyboard.press(' ');
            const one = +(await p.textContent('#tt-score'));
            await p.focus('[data-act=drop]'); await p.keyboard.press('Enter');
            const two = +(await p.textContent('#tt-score')); assert.ok(two > one, 'Enter drops the piece');
            await p.keyboard.press('S'); assert.equal(+(await p.textContent('#tt-score')), two + 1);
            await p.click('#tt-new'); assert.equal(+(await p.textContent('#tt-best')), two + 1);
        });
        await t.test('word of the day: Enter on a link follows it', async () => {
            const p = await open('parola');
            await p.focus('.ar-top a'); await p.keyboard.press('Enter'); await p.waitForURL(/giochi\.php/);
        });
        await t.test('defend the server: a tower can be built while paused, and the message says it is still paused', async () => {
            const p = await open('difesa'), box = await p.locator('#df-canvas').boundingBox();
            const tap = (x, y) => p.mouse.click(box.x + (x + 0.5) * box.width / 12, box.y + (y + 0.5) * box.height / 8);
            await p.click('#df-go'); assert.equal(await p.textContent('#df-best'), '1'); await p.click('#df-pause'); await tap(5, 2);
            assert.equal(await p.textContent('#df-bytes'), '100'); assert.match(await p.textContent('#df-msg'), /In pausa/);
        });
        await t.test('defend the server: sounds when a tower is built or refused, when a wave starts, when a virus falls or gets through', async () => {
            const p = await open('difesa'), box = await p.locator('#df-canvas').boundingBox();
            const tap = (x, y) => p.mouse.click(box.x + (x + 0.5) * box.width / 12, box.y + (y + 0.5) * box.height / 8);
            await p.evaluate(() => { window.heard = []; VBFx.play = (n) => window.heard.push(n); });
            const heard = () => p.evaluate(() => window.heard.splice(0));
            await tap(5, 2); await tap(5, 1); assert.deepEqual(await heard(), ['click', 'bad']);
            await p.click('#df-go'); assert.equal((await heard())[0], 'line');
            await p.waitForFunction(() => window.heard.includes('click'), null, { timeout: 15000 });
        });
        await t.test('2048: New asks first when a game is being played, not when nothing has been moved', async () => {
            const p = await open('dueamila'), asked = []; let answer = false;
            p.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
            const board = () => p.evaluate(() => [...document.querySelectorAll('#db-grid .t')].map((c) => c.textContent).join());
            await p.click('#db-new'); assert.equal(asked.length, 0);
            await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowRight');
            const before = await board();
            await p.click('#db-new'); assert.match(asked[0], /Lasci questa partita/); assert.equal(await board(), before, 'No keeps the game');
            answer = true; await p.click('#db-new'); assert.equal(asked.length, 2); assert.equal((await board()).split(',').filter(Boolean).length, 2);
        });
        await t.test('game of life: S takes a step also after a click on a button', async () => {
            const p = await open('vita');
            await p.click('#vi-step'); await p.keyboard.press('s'); assert.equal(await p.textContent('#vi-gen'), '2');
        });
    } finally { await b.close(); await site.stop(); }
});
