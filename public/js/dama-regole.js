// js/dama-regole.js — the rules of Italian draughts (Federazione Italiana Dama) and the computer player. No DOM: the pages dama.html and
// tavolo.html load it, tests require() it, and dama.js runs it again as a Worker so that thinking never blocks the page.
// The server has the same rules in api/dama_lib.php: change both (tests/dama.test.js compares them on thousands of positions).
//
// Board: 64 characters (string or array), cell = row * 8 + column, row 0 on top. White (w, W = king) starts at the bottom and moves first, going up.
// Italian convention: the dark corner square is at the RIGHT hand of each player, so the dark squares are those where row + column is even
// (international draughts turns the board the other way, dark corner on the left). Square 1 is on top left, 32 is the corner at the bottom right.
// A move is the list of the squares touched: [from, to] or, for a capture, [from, after 1st jump, after 2nd, ...].
(function (root) {
    'use strict';
    const START = 'b.b.b.b..b.b.b.bb.b.b.b..................w.w.w.ww.w.w.w..w.w.w.w';
    const QUIET_MAX = 80;    // 40 moves for each player with no capture and no man moved = draw
    const REPEAT_MAX = 3;    // the same position (and the same player to move) for the third time = draw

    // the four neighbours of a cell, -1 outside the board: up left, up right, down left, down right
    const NEAR = Array.from({ length: 64 }, (_, c) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dy, dx]) => {
        const y = (c >> 3) + dy, x = (c & 7) + dx;
        return y < 0 || y > 7 || x < 0 || x > 7 ? -1 : y * 8 + x;
    }));
    const DIRS = { w: [0, 1], b: [2, 3], W: [0, 1, 2, 3], B: [0, 1, 2, 3] };   // a man goes only forward, also to capture
    const FOE = { w: 'b', W: 'b', b: 'w', B: 'w' };                             // the men it can capture...
    const FOE_KING = { W: 'B', B: 'W' };                                        // ...and the kings: only a king can capture a king
    const other = (turn) => (turn === 'w' ? 'b' : 'w');
    const isKing = (p) => p === 'W' || p === 'B';
    const isOf = (p, turn) => p === turn || p === (turn === 'w' ? 'W' : 'B');

    /** Adds to `out` every complete capture of the piece on path[0]. The captured pieces leave the board only at the end, and none is jumped twice. */
    function jumpsFrom(b, path, taken, out) {
        const from = path[0], at = path[path.length - 1], p = b[from], dirs = DIRS[p], man = FOE[p], king = FOE_KING[p];
        let end = true;
        for (let i = 0; i < dirs.length; i++) {
            const over = NEAR[at][dirs[i]];
            if (over < 0 || b[over] === '.' || (b[over] !== man && b[over] !== king)) continue;
            const to = NEAR[over][dirs[i]];
            if (to < 0 || (b[to] !== '.' && to !== from) || taken.includes(over)) continue;
            end = false;
            jumpsFrom(b, [...path, to], [...taken, over], out);
        }
        if (end && taken.length) out.push({ path, taken });
    }
    function jumps(b, turn) {
        const out = [];
        for (let c = 0; c < 64; c++) if (b[c] !== '.' && isOf(b[c], turn)) jumpsFrom(b, [c], [], out);
        return out;
    }

    /** The order of precedence between captures: each rule keeps only the best of what the one before left. */
    const RULES = [
        ['most', (b, m) => m.taken.length],                                                // the most pieces
        ['king', (b, m) => (isKing(b[m.path[0]]) ? 1 : 0)],                                // then with a king
        ['kings', (b, m) => m.taken.filter((c) => isKing(b[c])).length],                   // then the most kings
        ['first', (b, m) => -m.taken.findIndex((c) => isKing(b[c]))],                      // then where a king is met first
    ];
    function best(b, list, value) {
        let top = -Infinity;
        for (const m of list) top = Math.max(top, value(b, m));
        return list.filter((m) => value(b, m) === top);
    }

    /** The legal moves: [{ path, taken }]. Capturing is compulsory. */
    function legal(b, turn) {
        let list = jumps(b, turn);
        if (list.length) {
            for (const [, value] of RULES) if (list.length > 1) list = best(b, list, value);
            return list;
        }
        for (let c = 0; c < 64; c++) {
            if (b[c] === '.' || !isOf(b[c], turn)) continue;
            for (const d of DIRS[b[c]]) { const to = NEAR[c][d]; if (to >= 0 && b[to] === '.') list.push({ path: [c, to], taken: [] }); }
        }
        return list;
    }

    /** Why the player's piece on `cell` cannot move: 'stuck', 'must' (another piece has to capture) or the rule that prefers another capture. Null when it can. */
    function whyNot(b, turn, cell) {
        const has = (list) => list.some((m) => m.path[0] === cell);
        if (has(legal(b, turn))) return null;
        let list = jumps(b, turn);
        if (!list.length) return 'stuck';
        if (!has(list)) return 'must';
        for (const [name, value] of RULES) { list = best(b, list, value); if (!has(list)) return name; }
        return null;
    }

    /** The board after a move (an array). A man that reaches the last row becomes a king, and its move ends there. */
    function apply(b, path) {
        const n = typeof b === 'string' ? b.split('') : b.slice(), to = path[path.length - 1];
        let p = n[path[0]];
        n[path[0]] = '.';
        for (let i = 1; i < path.length; i++) if (Math.abs(path[i] - path[i - 1]) > 9) n[(path[i] + path[i - 1]) / 2] = '.';
        if (p === 'w' && to < 8) p = 'W';
        if (p === 'b' && to > 55) p = 'B';
        n[to] = p;
        return n;
    }

    const newGame = () => ({ b: START, turn: 'w', quiet: 0, seen: { ['w' + START]: 1 }, end: null });
    /** Plays a legal move on the game. When it ends the game: end = { winner: 'w' | 'b' | null, why: 'pieces' | 'blocked' | 'repeat' | 'quiet' }. */
    function play(g, path) {
        const man = !isKing(g.b[path[0]]), n = apply(g.b, path).join('');
        const lasting = man || Math.abs(path[1] - path[0]) > 9;   // a capture or a man moved: no earlier position can come back
        if (lasting) { g.quiet = 0; g.seen = {}; } else g.quiet++;
        const me = g.turn;
        g.b = n; g.turn = other(me);
        const key = g.turn + n;
        g.seen[key] = (g.seen[key] || 0) + 1;
        if (!legal(n, g.turn).length) g.end = { winner: me, why: [...n].some((p) => isOf(p, g.turn)) ? 'blocked' : 'pieces' };
        else if (g.seen[key] >= REPEAT_MAX) g.end = { winner: null, why: 'repeat' };
        else if (g.quiet >= QUIET_MAX) g.end = { winner: null, why: 'quiet' };
        return g;
    }

    // ---------- the computer ----------
    /** From the side of `turn`: a man is worth 100 and a bit more as it advances, a king 300 (no man can take it); kings like the centre. */
    function evaluate(b, turn) {
        let s = 0, men = 0;
        for (let c = 0; c < 64; c++) {
            const p = b[c];
            if (p === '.') continue;
            const y = c >> 3, x = c & 7;
            let v;
            if (isKing(p)) v = 300 - 4 * (Math.abs(2 * y - 7) + Math.abs(2 * x - 7)) / 2;
            else { const gone = p === 'w' ? 7 - y : y; v = 100 + 3 * gone + (gone === 0 ? 8 : 0) + (x > 1 && x < 6 ? 2 : 0); }
            s += isOf(p, turn) ? v : -v;
            men++;
        }
        return s + (s > 0 ? 24 - men : men - 24);   // ahead: exchanges are welcome
    }

    const WIN = 100000;
    /** The best move for `turn`, null when there is none. `seen` = the positions already met (the computer does not go back to them for nothing). */
    function bestMove(b, turn, level, { seen = {}, rng = Math.random, ms = 1200 } = {}) {
        const list = legal(b, turn);
        if (list.length < 2) return list.length ? list[0].path : null;
        if (level === 'easy' && rng() < 0.35) return list[Math.floor(rng() * list.length)].path;
        const until = level === 'hard' ? Date.now() + ms : Infinity;
        const max = { easy: 1, medium: 4 }[level] || 30;
        let nodes = 0;
        const good = new Int32Array(4096);   // from * 64 + to: how often this move has cut the search; the most useful ones are tried first
        const at = (m) => m.path[0] * 64 + m.path[m.path.length - 1];
        const search = (bd, side, depth, alpha, beta, ply) => {
            if (++nodes % 512 === 0 && Date.now() > until) throw search;
            const moves = legal(bd, side);
            if (!moves.length) return ply - WIN;
            if (depth <= 0 && !moves[0].taken.length) return evaluate(bd, side);   // never stop in the middle of an exchange
            if (depth > 1) moves.sort((p, q) => good[at(q)] - good[at(p)]);
            for (const m of moves) {
                const v = -search(apply(bd, m.path), other(side), depth - 1, -beta, -alpha, ply + 1);
                if (v > alpha) alpha = v;
                if (alpha >= beta) { if (depth > 0) good[at(m)] += depth * depth; break; }
            }
            return alpha;
        };
        let order = list.map((m) => ({ path: m.path, r: rng(), v: 0 })).sort((p, q) => p.r - q.r);   // equal moves: a different one every time
        try {
            for (let depth = 1; depth <= max; depth++) {
                let alpha = -Infinity;
                const now = [];
                for (const m of order) {
                    const n = apply(b, m.path);
                    const v = seen[other(turn) + n.join('')] ? 0 : -search(n, other(turn), depth - 1, -Infinity, -alpha, 1);
                    now.push({ path: m.path, v: v > alpha ? v : -Infinity });
                    alpha = Math.max(alpha, v);
                }
                order = now.sort((p, q) => q.v - p.v);   // the best one first: the next, deeper search cuts more
                if (Math.abs(alpha) > WIN / 2) break;
            }
        } catch (e) { if (e !== search) throw e; }   // time is over: the answer of the last complete depth
        return order[0].path;
    }

    const api = { START, QUIET_MAX, REPEAT_MAX, NEAR, other, isKing, isOf, legal, whyNot, apply, newGame, play, evaluate, bestMove };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Dama = api;
    if (typeof root.importScripts === 'function') root.onmessage = (e) => root.postMessage({ id: e.data.id, path: bestMove(e.data.b, e.data.turn, e.data.level, { seen: e.data.seen }) });
})(typeof window !== 'undefined' ? window : globalThis);
