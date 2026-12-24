// tests/giorno.test.js — the puzzles of the day: the day of Rome and the days in a row, the crosswords, the nonograms, the rules of chess and its problems, the pages
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { startSite } = require('./helpers');
const pub = (f) => require(path.join(__dirname, '..', 'public', f));
const G = pub('js/giorno.js'), C = pub('js/cruciverba.js'), N = pub('js/nonogramma.js'), R = pub('js/scacchi-regole.js'), P = pub('js/scacchi.js'), PROBLEMS = pub('assets/scacchi/problemi.json');

test('the day changes at midnight in Rome, in winter and in summer, wherever the player is', () => {
    const d = (iso) => G.today(new Date(iso));
    assert.equal(d('2025-12-31T23:30:00Z'), 0, 'puzzle 1 is 2026-01-01 in Rome, when London is still in the old year');
    assert.equal(d('2026-12-24T22:59:59Z') + 1, d('2026-12-24T23:00:00Z'));
    assert.equal(d('2026-07-10T21:59:59Z') + 1, d('2026-07-10T22:00:00Z'));
    assert.equal(d('2026-12-24T23:00:00Z'), d('2026-12-25T22:59:59Z'));
});

test('days in a row: once a day, broken by a missed day, an old puzzle finished late changes nothing; the shared text has no solution', () => {
    let s = G.addWin(null, 10); s = G.addWin(s, 10); assert.equal(s.streak, 1);
    s = G.addWin(s, 11); s = G.addWin(s, 12); assert.equal(s.streak, 3);
    assert.equal(G.addWin(s, 11), s);
    s = G.addWin(s, 14); assert.deepEqual([s.streak, s.best, s.played], [1, 3, 4]);
    assert.equal(G.shareText('Mini crossword', 357, G.timeText(83000), 'cruciverba'), 'Mini crossword #358 1:23\nhttps://talvera.site/pages/cruciverba.html');
    assert.equal(G.timeText(3725000), '1:02:05');
    assert.equal(P.marks({ easy: 1, hard: 3 }), '\u{1F7E9}⬜\u{1F7E5}');
});

for (const lang of ['it', 'en']) test('crosswords (' + lang + '): every grid is valid, every word has its clue, no word twice', () => {
    const data = pub('assets/cruciverba/' + lang + '.json'), last = new Map();
    assert.ok(data.grids.length >= 120); assert.equal(new Set(data.grids).size, data.grids.length, 'no grid twice');
    data.grids.forEach((g, day) => {
        assert.match(g, /^[A-Z#]{25}$/);
        const { words, numbers } = C.daily(data, day), at = lang + ' ' + day + ' ' + g;
        assert.equal(C.daily(data, day + data.grids.length).grid, g, 'then it starts again');
        // read again here, without the code of the page: rows and columns cut at the black squares
        const rows = [0, 1, 2, 3, 4].map((y) => g.slice(y * 5, y * 5 + 5)), cols = [0, 1, 2, 3, 4].map((x) => rows.map((r) => r[x]).join(''));
        const runs = (lines) => lines.flatMap((l) => l.split('#')).filter((w) => w.length > 1).sort();
        assert.deepEqual(words.filter((w) => w.dir === 'a').map((w) => w.word).sort(), runs(rows), at);
        assert.deepEqual(words.filter((w) => w.dir === 'd').map((w) => w.word).sort(), runs(cols), at);
        assert.equal(new Set(words.map((w) => w.word)).size, words.length, at + ': a word twice');
        for (const w of words) {
            assert.ok(w.word.length >= 3 && w.clue && w.clue === data.clues[w.word], at + ': ' + w.word);
            assert.ok(!(day - last.get(w.word) <= 12), at + ': ' + w.word + ' came back too soon'); last.set(w.word, day);
            assert.equal(w.n, numbers[w.cells[0]]);
        }
        const covered = new Set(words.flatMap((w) => w.cells));
        assert.ok([...g].every((ch, c) => ch === '#' || covered.has(c)), at + ': a letter outside every word');
        const crossed = words.flatMap((w) => w.cells).length - covered.size;
        assert.ok(crossed >= 8, at + ': few crossings');
    });
    for (const [w, clue] of Object.entries(data.clues)) {
        const plain = clue.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
        assert.ok(last.has(w) && clue.length <= 60 && !plain.split(/[^A-Z]+/).includes(w), w + ': ' + clue);
    }
});

/** Counts the pictures that fit the numbers (stops at 2), row by row: a solver that shares nothing with the one of the page. */
function countPictures({ rows, cols }) {
    const n = rows.length, line = (cells) => (cells.join('').match(/1+/g) || ['']).map((s) => s.length);
    const all = [...Array(2 ** n).keys()].map((m) => [...Array(n).keys()].map((x) => m >> x & 1));
    const options = rows.map((r) => all.filter((l) => String(line(l)) === String(r)));
    let found = 0;
    const fits = (done) => cols.every((want, x) => {   // the runs of the column so far: the closed ones equal, the open one not too long, enough room for the rest
        const got = line(done.map((r) => r[x])).filter(Boolean), open = done[done.length - 1][x] === 1, closed = open ? got.slice(0, -1) : got;
        if (got.length > want.length || closed.some((k, i) => k !== want[i]) || (open && got[got.length - 1] > want[got.length - 1])) return false;
        const rest = want.slice(closed.length).reduce((s, k) => s + k + 1, -1) - (open ? got[got.length - 1] : 0) + (!open && closed.length === want.length ? 1 : 0);
        return rest <= n - done.length;
    });
    const step = (done) => { if (done.length === n) { if (cols.every((want, x) => String(line(done.map((r) => r[x]))) === String(want))) found++; return; } for (const l of options[done.length]) { if (found > 1) return; const next = [...done, l]; if (fits(next)) step(next); } };
    step([]);
    return found;
}

test('nonograms: one solution each (checked by a second solver), the same for everybody, no empty line', () => {
    assert.equal(countPictures(N.clues([1, 2])), 2, 'two cells on a diagonal: two pictures, so the second solver can count');
    assert.equal(N.solve(N.clues([1, 2])), null, 'and the first one refuses it');
    for (let day = 0; day < 60; day++) for (const n of [5, 10]) {
        const rows = N.daily(day, n), c = N.clues(rows);
        assert.deepEqual(N.daily(day, n), rows); assert.equal(rows.length, n);
        assert.deepEqual(N.solve(c), rows);
        assert.equal(countPictures(c), 1, n + ' ' + day);
        assert.ok([...c.rows, ...c.cols].every((l) => l[0] > 0));
    }
    assert.notDeepEqual(N.daily(1, 10), N.daily(2, 10));
});

test('chess rules: perft of the known positions', () => {
    const count = (fen, depth) => R.perft(R.fromFen(fen), depth);
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    assert.deepEqual([1, 2, 3, 4].map((d) => count(START, d)), [20, 400, 8902, 197281]);
    assert.deepEqual([1, 2, 3].map((d) => count(KIWIPETE, d)), [48, 2039, 97862]);
    assert.equal(count('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4), 43238, 'en passant with a pin');
    assert.equal(count('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3), 9467, 'promotions');
});

test('chess rules: castling, en passant, promotion, checkmate, and texts that are not a position', () => {
    const go = (fen, ...list) => list.reduce((p, m) => R.play(p, R.parse(p, m)), R.fromFen(fen));
    const castled = go('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1g1');
    assert.equal(castled.b[R.index('f1')], 'R'); assert.equal(castled.b[R.index('h1')], ''); assert.equal(castled.castle, '');
    assert.equal(R.parse(R.fromFen('4k3/8/8/8/8/5r2/8/R3K2R w KQ - 0 1'), 'e1g1'), undefined, 'not through an attacked square');
    const taken = go('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 'd7d5', 'e5d6');
    assert.equal(taken.b[R.index('d5')], ''); assert.equal(taken.b[R.index('d6')], 'P');
    assert.equal(go('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8n').b[0], 'N');
    assert.equal(R.parse(R.fromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'), 'a7a8'), undefined, 'a promotion says its piece');
    assert.ok(R.isMate(go('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'f2f3', 'e7e5', 'g2g4', 'd8h4')));
    for (const bad of ['', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', '4k3/8/8/8/8/8/8/4K3 x - -', '<b>']) assert.equal(R.fromFen(bad), null, bad);
});

test('chess problems: 500 for each level, every line legal to the end, harder ratings in the harder lists, the source written in the file', () => {
    assert.match(PROBLEMS.source, /Lichess.*CC0/);
    const ids = new Set(), range = { easy: [700, 1200], medium: [1350, 1700], hard: [1850, 2300] };
    for (const level of P.LEVELS) {
        assert.equal(PROBLEMS[level].length, 500);
        for (const [fen, line, rating, id] of PROBLEMS[level]) {
            let p = R.fromFen(fen); const moves = line.split(' ');
            assert.ok(p && /^[A-Za-z0-9]{5}$/.test(id) && !ids.has(id), id); ids.add(id);
            assert.ok(rating >= range[level][0] && rating <= range[level][1], id);
            assert.ok(moves.length >= 2 && moves.length % 2 === 0, id + ': the player has the last word');
            for (const m of moves) { const legal = R.parse(p, m); assert.ok(legal, id + ' ' + m); p = R.play(p, legal); }
        }
    }
    assert.equal(P.dailyIndex(503, 500), 3); assert.equal(P.dailyIndex(-1, 500), 499);
});

test('the pages are served with their files and work offline; the shelf, the sitemap and the credits know them', async () => {
    const site = await startSite();
    try {
        const get = async (u) => { const r = await fetch(site.base + u); assert.equal(r.status, 200, u); return r.text(); };
        const hub = await get('/pages/giochi.php?g=solo'), map = await get('/sitemap.php');
        for (const g of Object.keys(G.GAMES)) {
            const html = await get('/pages/' + g + '.html');
            assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), g + ': no inline scripts');
            assert.ok(html.includes('id="gi-nav"') && html.includes('js/giorno.js') && html.includes('js/offline.js') && html.includes('rel="manifest"'), g);
            for (const m of html.matchAll(/(?:src|href)="\.\.\/((?:js|css)\/[^"?]+)/g)) await get('/' + m[1]);
            await get('/assets/' + g + '/icon.svg');
            assert.ok(hub.includes(`data-id="${g}" data-kind="daily"`), g + ' on the shelf'); assert.ok(map.includes('pages/' + g + '.html'), g + ' in the sitemap');
            assert.match(await get('/pages/pagina-it.php?p=' + g), /<html lang="it"/);
        }
        for (const f of ['cruciverba/it.json', 'cruciverba/en.json', 'scacchi/problemi.json']) JSON.parse(await get('/assets/' + f));
        assert.match(await get('/pages/credits.php'), /LICHESS[^<]*CC0/);
    } finally { await site.stop(); }
});
