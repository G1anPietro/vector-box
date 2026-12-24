// tests/dama.test.js — Italian draughts: the rules one by one on small positions, the same legal moves in js/dama-regole.js and in
// api/dama_lib.php on thousands of positions, the computer player, the page and its files
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite } = require('./helpers');
const D = require('../public/js/dama-regole.js');

const ROOT = path.join(__dirname, '..');
/** A board from { cell: piece }. */
const board = (o) => Array.from({ length: 64 }, (_, c) => o[c] || '.').join('');
const paths = (b, turn) => D.legal(b, turn).map((m) => m.path.join('-')).sort();
/** Small repeatable random numbers. */
const makeRng = (r) => () => (r = (r * 16807) % 2147483647) / 2147483647;

test('the start: 12 men each on the dark squares, the dark corner on the right of both players, white moves first and up', () => {
    const dark = (c) => ((c >> 3) + (c & 7)) % 2 === 0;
    assert.ok(dark(63) && dark(0) && !dark(56) && !dark(7), 'dark corner at the bottom right for white and at the top left (the right of black)');
    assert.equal([...D.START].filter((p) => p === 'w').length, 12);
    assert.equal([...D.START].filter((p) => p === 'b').length, 12);
    assert.ok([...D.START].every((p, c) => p === '.' || dark(c)));
    const g = D.newGame();
    assert.equal(g.turn, 'w');
    assert.equal(D.legal(g.b, 'w').length, 7);
    assert.ok(D.legal(g.b, 'w').every((m) => m.path[1] < m.path[0]));
});

test('a man moves and captures only forward and cannot capture a king; a king goes one square in every direction', () => {
    assert.deepEqual(paths(board({ 36: 'w', 0: 'b' }), 'w'), ['36-27', '36-29']);
    assert.deepEqual(paths(board({ 27: 'w', 36: 'b' }), 'w'), ['27-18', '27-20'], 'the black man behind is safe');
    assert.deepEqual(paths(board({ 36: 'w', 27: 'B' }), 'w'), ['36-29'], 'the king in front blocks and cannot be taken');
    assert.deepEqual(paths(board({ 36: 'W' }), 'w'), ['36-27', '36-29', '36-43', '36-45']);
    assert.deepEqual(paths(board({ 36: 'W', 45: 'B' }), 'w'), ['36-54'], 'a king takes a king, backwards too');
    assert.deepEqual(paths(board({ 36: 'W', 18: 'b' }), 'w'), ['36-27', '36-29', '36-43', '36-45'], 'no flying kings');
});

test('capture is compulsory: the most pieces, then with a king, then the most kings, then where a king is met first; and the page can say why', () => {
    const check = (o, want, why) => {
        const b = board(o);
        assert.deepEqual(paths(b, 'w'), want);
        for (const [c, k] of Object.entries(why)) assert.equal(D.whyNot(b, 'w', +c), k, `piece on ${c}`);
    };
    check({ 36: 'w', 27: 'b', 63: 'w' }, ['36-18'], { 36: null, 63: 'must' });
    check({ 34: 'w', 27: 'b', 45: 'w', 36: 'b', 29: 'b' }, ['34-20'], { 34: null, 45: 'must' });
    check({ 34: 'w', 27: 'b', 47: 'w', 38: 'b', 22: 'b' }, ['47-29-15'], { 34: 'most', 47: null });
    check({ 34: 'w', 27: 'b', 38: 'W', 29: 'b' }, ['38-20'], { 34: 'king', 38: null });
    check({ 34: 'W', 27: 'b', 38: 'W', 29: 'B' }, ['38-20'], { 34: 'kings', 38: null });
    check({ 41: 'W', 34: 'B', 18: 'b', 47: 'W', 38: 'b', 22: 'B' }, ['41-27-9'], { 41: null, 47: 'first' });
    check({ 36: 'W', 27: 'b', 9: 'B', 29: 'B', 13: 'b' }, ['36-22-4'], { 36: null });          // the same choice between two ways of one king
    check({ 63: 'w', 54: 'w', 45: 'w', 47: 'w' }, ['45-36', '45-38', '47-38'], { 63: 'stuck', 54: 'stuck' });
});

test('a capture never jumps a piece twice, may come back to its own square, and the pieces go away only at the end', () => {
    const ring = board({ 36: 'W', 27: 'b', 11: 'b', 13: 'b', 29: 'b' });      // four men around: 36 > 18 > 4 > 22 > 36
    const moves = D.legal(ring, 'w');
    assert.deepEqual(moves.map((m) => m.path.join('-')).sort(), ['36-18-4-22-36', '36-22-4-18-36']);
    assert.equal(D.apply(ring, moves[0].path).join(''), board({ 36: 'W' }));
});

test('a man on the last row becomes a king and its move ends there', () => {
    assert.equal(D.apply(board({ 9: 'w' }), [9, 0])[0], 'W');
    assert.equal(D.apply(board({ 54: 'b' }), [54, 63])[63], 'B');
    const b = board({ 18: 'w', 11: 'b', 13: 'b', 29: 'b' });      // as a king it could go on from 4 over 13
    assert.deepEqual(paths(b, 'w'), ['18-4']);
    assert.equal(D.apply(b, [18, 4])[4], 'W');
});

test('the end: no pieces, no moves, the same position three times, 80 moves with only kings', () => {
    const from = (o, turn = 'w') => ({ b: board(o), turn, quiet: 0, seen: {}, end: null });
    assert.deepEqual(D.play(from({ 36: 'w', 27: 'b' }), [36, 18]).end, { winner: 'w', why: 'pieces' });
    assert.deepEqual(D.play(from({ 57: 'b', 41: 'w', 32: 'w', 25: 'w', 50: 'W', 48: 'w' }), [50, 43]).end, { winner: 'w', why: 'blocked' });
    const g = from({ 0: 'W', 63: 'B' });
    const round = [[0, 9], [63, 54], [9, 0], [54, 63]];
    for (let i = 0; !g.end && i < 40; i++) D.play(g, round[i % 4]);
    assert.deepEqual(g.end, { winner: null, why: 'repeat' });
    const q = from({ 0: 'W', 63: 'B' });
    q.quiet = 79;
    assert.deepEqual(D.play(q, [0, 9]).end, { winner: null, why: 'quiet' });
    const m = from({ 0: 'W', 63: 'B', 41: 'w' });
    m.quiet = 79;
    assert.equal(D.play(m, [41, 32]).quiet, 0, 'a man moved: the count starts again');
});

test('the browser and the server find the same legal moves, the same board and the same end in every position of many random games', () => {
    const rng = makeRng(20261224), pick = (a) => a[Math.floor(rng() * a.length)];
    const games = [];
    let positions = 0, captures = 0, kings = 0;
    for (let n = 0; n < 400; n++) {
        const g = D.newGame();
        if (n % 2) {   // half of the games start from a few men and many kings anywhere: there the precedence rules meet all the time
            const dark = [...Array(64).keys()].filter((c) => ((c >> 3) + (c & 7)) % 2 === 0).sort(() => rng() - 0.5), b = Array(64).fill('.');
            for (const p of 'WWWWwwwBBBBBbbb') { const c = dark.pop(); b[c] = p === 'w' && c < 8 ? 'W' : p === 'b' && c > 55 ? 'B' : p; }
            g.b = b.join('');
        }
        g.seen = {};
        const steps = [], start = { ...g };
        while (!g.end) {
            const moves = D.legal(g.b, g.turn);
            if (!moves.length) break;
            const m = pick(moves);
            positions++; if (moves[0].taken.length > 1) captures++; if (/[WB]/.test(g.b)) kings++;
            const legal = moves.map((x) => x.path.join('-')).sort().join(' ');
            D.play(g, m.path);
            steps.push({ move: m.path, legal, b: g.b, quiet: g.quiet, end: g.end });
        }
        games.push({ start: { ...start, seen: [] }, steps });
    }
    assert.ok(positions > 10000 && captures > 300 && kings > 3000, `${positions} positions, ${captures} long captures, ${kings} with kings`);
    const php = `require $argv[1];
        $n = 0;
        foreach (json_decode(stream_get_contents(STDIN), true) as $k => $game) {
            $g = $game['start'];
            foreach ($game['steps'] as $i => $s) {
                $legal = array_map(fn($m) => implode('-', $m['path']), damaLegal($g['b'], $g['turn']));
                sort($legal, SORT_STRING);
                $before = $g['b'] . $g['turn'];
                if (implode(' ', $legal) !== $s['legal']) { echo "game $k step $i $before: php " . implode(' ', $legal) . ' js ' . $s['legal']; exit; }
                if (!damaPlay($g, $s['move']) || $g['b'] !== $s['b'] || $g['quiet'] !== $s['quiet'] || $g['end'] != $s['end']) { echo "game $k step $i $before: different result"; exit; }
                $n++;
            }
        }
        echo $n;`;
    const out = execFileSync('php', ['-d', 'memory_limit=512M', '-r', php, path.join(ROOT, 'public', 'api', 'dama_lib.php')], { input: JSON.stringify(games), maxBuffer: 1e8 }).toString();
    assert.equal(out, String(positions));
});

test('the computer: the levels play legal moves, medium beats easy, hard respects its time', () => {
    const rng = makeRng(7);
    let won = 0;
    for (let i = 0; i < 6; i++) {
        const g = D.newGame(), me = i % 2 ? 'w' : 'b';
        while (!g.end) {
            const p = D.bestMove(g.b, g.turn, g.turn === me ? 'medium' : 'easy', { seen: g.seen, rng });
            assert.ok(D.legal(g.b, g.turn).some((m) => m.path.join() === p.join()));
            D.play(g, p);
        }
        won += g.end.winner === me ? 1 : 0;
    }
    assert.ok(won >= 5, `medium won ${won} of 6`);
    const t = Date.now();
    assert.ok(D.bestMove(D.START, 'w', 'hard', { ms: 150 }));
    assert.ok(Date.now() - t < 600);
    assert.equal(D.bestMove(board({ 0: 'b' }), 'w', 'hard'), null);
    for (const level of ['medium', 'hard']) assert.deepEqual(D.bestMove(board({ 45: 'w', 27: 'b', 9: 'b' }), 'w', level, { rng, ms: 150 }), [45, 38], 'does not give its man away');
});
