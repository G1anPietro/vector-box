// tests/sokoban.test.js — Sokoban: the rules, every level solved by a program, the page
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startSite } = require('./helpers');
const S = require('../public/js/sokoban.js'), LEVELS = require('../public/js/sokoban-livelli.js'), T = require('../tools/sokoban-genera.js');
const play = (text, moves) => { const g = S.start(S.parse(text)); const ok = [...moves].map((k) => S.step(g, k)); return { g, ok }; };

test('push one crate, never two, never into a wall, never pull; undo goes all the way back', () => {
    const { g, ok } = play('#######|#@$ $.#|#    .#|#######', 'rrdl');
    assert.deepEqual(ok, [true, false, true, true], 'the second crate stops the first');
    assert.equal(g.log, 'Rdl');
    assert.deepEqual(g.crates, [10, 11]);
    while (S.undo(g));
    assert.deepEqual([g.crates, g.me, g.log], [[9, 11], 8, '']);
    assert.ok(!S.undo(g));
    assert.ok(!S.step(g, 'u') && !S.step(g, 'x'), 'a wall, an unknown move');
    const w = play('#####|#@$.#|#####', 'r').g;
    assert.ok(S.won(w));
    assert.ok(!S.step(w, 'r'), 'a crate against the wall');
});

test('a crate that can never reach a goal is noticed: a corner, a wall without goals', () => {
    const lv = S.parse('######|#    #|#  $ #|#@  .#|######');
    assert.ok(!lv.dead.has(15), 'the crate at the start can still be placed');
    const g = S.start(lv);
    assert.equal(S.lost(g).length, 0);
    for (const k of 'rruu') S.step(g, k);        // pushes it against the top wall
    assert.deepEqual(S.lost(g), g.crates);
    S.undo(g);
    assert.equal(S.lost(g).length, 0);
});

test('open levels: the solved ones and three to solve', () => {
    const open = (best) => LEVELS.map((_, n) => n).filter((n) => S.isOpen(best, n));
    assert.deepEqual(open({}), [0, 1, 2]);
    assert.deepEqual(open({ 0: 9, 2: 5 }), [0, 1, 2, 3, 4]);
});

test('at least 40 levels, well made, all different, harder and harder, and every one is solved by a program', () => {
    assert.ok(LEVELS.length >= 40);
    const crates = LEVELS.map((t) => S.parse(t).crates.length);
    LEVELS.forEach((text, i) => {
        const lv = S.parse(text), n = i + 1;
        assert.match(text, /^[#.$*@+ |]+$/, 'level ' + n);
        assert.equal((text.match(/[@+]/g) || []).length, 1, n + ': one player');
        assert.equal(lv.crates.length, lv.goals.size, n + ': a goal for each crate');
        assert.ok([...lv.floor].every((c) => c % lv.w > 0 && c % lv.w < lv.w - 1 && c >= lv.w && c < lv.w * (lv.h - 1)), n + ': closed all around');
        assert.ok(lv.w <= 11 && lv.h <= 11, n + ': fits a phone');
        assert.ok(!S.won(S.start(lv)) && !S.lost(S.start(lv)).length, n + ': starts open');
        const way = T.solve(lv);
        assert.ok(way, n + ': can be solved');
        const g = S.start(lv);
        for (const k of way) assert.ok(S.step(g, k.toLowerCase()), n + ': legal move');
        assert.equal(g.log, way);
        assert.ok(S.won(g), n + ': solved with the rules of the game');
        for (let j = 0; j < i; j++) assert.ok(T.alike(LEVELS[j], text) <= 0.8, `${n} looks like ${j + 1}`);
    });
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(mean(crates.slice(0, 10)) < mean(crates.slice(15, 30)) && mean(crates.slice(15, 30)) < mean(crates.slice(-10)));
});

const noBrowser = !(() => { try { return require('playwright'); } catch (e) { return null; } })() && 'Playwright missing';
test('in the browser: keys, buttons, swipe, undo, the lost crate, a level won and kept after a reload', { skip: noBrowser }, async () => {
    const site = await startSite(), b = await require('playwright').chromium.launch();
    try {
        const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, locale: 'en-US' })).newPage(), errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(`${site.base}/pages/sokoban.html`);
        assert.equal(await p.locator('#sk-list button:enabled').count(), 3);
        const way = T.solve(S.parse(LEVELS[0])), KEY = { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' };
        await p.click(`[data-dir="${way[0].toLowerCase()}"]`);
        assert.equal(await p.textContent('#sk-moves'), '1');
        const box = await p.locator('#sk-board').boundingBox(), D = { l: [-60, 0], r: [60, 0], u: [0, -60], d: [0, 60] }[way[1].toLowerCase()];
        await p.mouse.move(box.x + 90, box.y + 90); await p.mouse.down(); await p.mouse.move(box.x + 90 + D[0], box.y + 90 + D[1], { steps: 6 }); await p.mouse.up();
        assert.equal(await p.textContent('#sk-moves'), '2', 'one step for a swipe');
        await p.click('#sk-new');
        assert.equal(await p.textContent('#sk-moves'), '0');
        await p.click('#sk-undo');
        assert.equal(await p.textContent('#sk-moves'), '2', 'undo after a restart');
        for (const k of way.slice(2, -1)) await p.keyboard.press(KEY[k.toLowerCase()]);
        await p.reload();
        assert.equal(await p.textContent('#sk-moves'), String(way.length - 1), 'saved');
        await p.keyboard.press(KEY[way.at(-1).toLowerCase()]);
        assert.equal(await p.textContent('#sk-best'), String(way.length));
        assert.match(await p.textContent('#sk-msg'), /solved/);
        await p.click('#sk-next');
        assert.equal(await p.textContent('#sk-level'), `2/${LEVELS.length}`);
        assert.equal(await p.locator('#sk-list button:enabled').count(), 4);
        // look for any way to lose a crate on level 2, and see the warning
        const seen = new Set(), todo = [''], lv = S.parse(LEVELS[1]);
        let bad = null;
        for (const w of todo) { const g = S.start(lv); for (const k of w) S.step(g, k); if (S.lost(g).length) { bad = w; break; } for (const k of 'lrud') { const h = S.start(lv); for (const x of w) S.step(h, x); if (!S.step(h, k)) continue; const id = h.me + ':' + h.crates; if (!seen.has(id)) { seen.add(id); todo.push(w + k); } } }
        for (const k of bad) await p.keyboard.press(KEY[k]);
        assert.match(await p.textContent('#sk-msg'), /undo/);
        assert.equal(await p.locator('.crate.lost').count(), 1);
        await p.keyboard.press('u');
        assert.equal(await p.textContent('#sk-msg'), '');
        await p.reload();
        assert.equal(await p.textContent('#sk-level'), `2/${LEVELS.length}`);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(errors, []);
    } finally { await b.close(); await site.stop(); }
});
