// tests/sudoku.test.js — Sudoku: the rules and the generator (seeded, no browser) and the page
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { startSite } = require('./helpers');
const S = require(path.join(__dirname, '..', 'public', 'js', 'sudoku.js'));

test('the puzzles of the day: one solution, solved by logic of their level, mirrored, the same for everybody', () => {
    for (const [level, want] of Object.entries(S.LEVELS)) for (let day = 20800; day < 20812; day++) {
        const { puzzle, solution } = S.daily(day, level), name = level + ' ' + day;
        assert.deepEqual(S.daily(day, level).puzzle, puzzle, name + ': same day, same puzzle');
        const out = [];
        assert.equal(S.solve(puzzle, 2, null, out), 1, name + ': one solution');
        assert.deepEqual(out, solution, name);
        assert.ok(S.UNITS.every((u) => new Set(u.map((c) => solution[c])).size === 9), name + ': the solution is a real one');
        assert.equal(S.logic(puzzle), want.logic, name + ': as hard as it says');
        const givens = puzzle.filter(Boolean).length;
        assert.ok(givens >= want.givens && givens <= want.givens + 8, name + ': ' + givens + ' givens');
        assert.ok(puzzle.every((v, c) => !v === !puzzle[80 - c]), name + ': mirrored');
    }
    assert.notDeepEqual(S.daily(20800, 'easy').puzzle, S.daily(20801, 'easy').puzzle);
});

test('solver, logic and conflicts on known grids', () => {
    assert.equal(S.solve(Array(81).fill(0), 2), 2, 'an empty grid has more than one');
    assert.equal(S.logic(Array(81).fill(0)), 0, 'and takes a guess');
    // 17 givens, a famous one: one solution
    const g17 = [...'000000010400000000020000000000050407008000300001090000300400200050100000000806000'].map(Number);
    assert.equal(S.solve(g17, 2), 1);
    const g = Array(81).fill(0); g[0] = 5; g[8] = 5; g[40] = 5;
    assert.deepEqual([...S.conflicts(g)].sort(), [0, 8], 'same row; the centre sees neither');
    assert.equal(S.PEERS[0].length, 20);
    assert.equal(S.clockText(65000), '1:05'); assert.equal(S.clockText(3725000), '1:02:05');
    assert.equal(S.dayNumber(new Date(2026, 11, 22, 23, 59)), S.dayNumber(new Date(2026, 11, 22, 0, 1)), 'the day of the player');
    assert.equal(S.dayNumber(new Date(2026, 11, 23, 0, 1)) - S.dayNumber(new Date(2026, 11, 22, 23, 59)), 1);
});

test('the page is served, has no inline script, and the game list and sitemap know it', async () => {
    const site = await startSite();
    try {
        const html = await (await fetch(`${site.base}/pages/sudoku.html`)).text();
        assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts (the CSP allows files only)');
        for (const f of ['/js/sudoku.js', '/css/sudoku.css', '/assets/sudoku/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.match(await (await fetch(`${site.base}/pages/giochi.php?g=solo`)).text(), /data-id="sudoku" data-kind="puzzle"/);
        assert.match(await (await fetch(`${site.base}/sitemap.php`)).text(), /pages\/sudoku\.html/);
        assert.match(await (await fetch(`${site.base}/pages/pagina-it.php?p=sudoku`)).text(), /<html lang="it"/);
    } finally { await site.stop(); }
});
