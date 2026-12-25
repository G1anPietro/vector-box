// js/scacchiera/bot.js — the computer players of the chess page that are not Stockfish: a small engine of our own and the character of each one.
// In the browser it is a Web Worker (motore.js loads scacchi-regole.js before it): { id, fen, last, bot } in, { id, move } out. In Node (tests, tools/scacchi-elo.js) require() gives think().
(function (root) {
    'use strict';
    const R = typeof module !== 'undefined' && module.exports ? require('../scacchi-regole.js') : root.Scacchi;

    const WORTH = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    // how good a square is for a piece, seen by White from a8 to h1
    const CENTRE = [0, 1, 2, 3, 3, 2, 1, 0], near = (i) => CENTRE[i & 7] + CENTRE[i >> 3];
    const SQUARE = {
        p: (i) => { const up = 6 - (i >> 3); return up * up * 3 + ((i & 7) > 1 && (i & 7) < 6 ? up * 4 : 0); },
        n: (i) => near(i) * 9 - 30, b: (i) => near(i) * 5 - 12, r: (i) => (i >> 3 === 1 ? 20 : 0) + ((i & 7) === 3 || (i & 7) === 4 ? 6 : 0), q: (i) => near(i) * 2,
        k: (i, end) => (end ? near(i) * 10 : ((i >> 3) === 7 && ((i & 7) > 5 || (i & 7) < 3) ? 35 : -(7 - (i >> 3)) * 15)),
    };
    /** The value of a position for whoever has to move, in hundredths of a pawn. */
    function value(p) {
        let sum = 0, heavy = 0;
        for (const c of p.b) if (c && 'qrbn'.includes(c.toLowerCase())) heavy += WORTH[c.toLowerCase()];
        const end = heavy < 2700;
        for (let i = 0; i < 64; i++) {
            const c = p.b[i];
            if (!c) continue;
            const k = c.toLowerCase(), white = c !== k;
            const v = WORTH[k] + SQUARE[k](white ? i : i ^ 56, end);
            sum += white ? v : -v;
        }
        return p.turn === 'w' ? sum : -sum;
    }
    const prize = (p, m) => (p.b[m.to] ? 10 * WORTH[p.b[m.to].toLowerCase()] - WORTH[p.b[m.from].toLowerCase()] : 0) + (m.promo === 'q' ? 9000 : 0);
    const sorted = (p, list) => list.map((m) => [prize(p, m), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);

    const TAKEN = 1000000;                                         // the king can be taken: the move before was not legal
    /** Negamax with alpha-beta; at the end only the captures go on (quiet), so that it never stops in the middle of an exchange. */
    function search(p, depth, a, b, quiet) {
        if (R.inCheck(p, p.turn === 'w' ? 'b' : 'w')) return TAKEN;
        const last = depth <= 0;
        let best = -TAKEN;
        if (last) {
            best = value(p);
            if (!quiet || best >= b || depth < -5) return best;
            a = Math.max(a, best);
        }
        for (const m of sorted(p, last ? R.reach(p).filter((x) => p.b[x.to] || x.promo === 'q') : R.reach(p))) {
            const v = -search(R.play(p, m), depth - 1, -b, -a, quiet);
            if (v > best) best = v;
            if (v >= b) return v;
            a = Math.max(a, v);
        }
        if (best === -TAKEN) return R.inCheck(p) ? -100000 - depth : 0;   // no legal move
        return best;
    }

    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const flip = (i) => i ^ 56;                                    // the same square seen from the other side
    /** depth: moves looked at; quiet: finishes the exchanges; noise: how badly it judges; slip: how often it moves without thinking; taste: what it likes. */
    const BOTS = {
        pulcino: { slip: 1 },                                      // any legal move
        maiale: { greedy: true },                                  // eats the biggest piece it can
        specchio: { mirror: true, depth: 1, noise: 40 },           // copies the move of the other one
        nonna: { depth: 1, noise: 60, slip: 0.1 },                 // sees what she can take, not what you can take back
        cinghiale: { depth: 2, noise: 25, taste: (p, m, next) => (R.inCheck(next) ? 90 : 0) + (p.b[m.to] ? 25 : 0) + ((p.turn === 'w' ? m.from - m.to : m.to - m.from) > 7 ? 15 : 0) },   // checks, captures, forward
        tartaruga: { depth: 2, quiet: true, noise: 20, taste: (p, m) => (p.b[m.to] ? -30 : 0) - ((p.turn === 'w' ? m.to < 32 : m.to > 31) ? 20 : 0) },                                 // stays at home, does not like exchanges
        professore: { depth: 3, quiet: true, noise: 6 },
    };

    /** The move of a bot, or null when there is none. `last` is the move just played by the other side ("e2e4"). */
    function think(fen, name, last) {
        const p = R.fromFen(fen), bot = BOTS[name], list = R.moves(p);
        if (!list.length) return null;
        if (bot.slip && Math.random() < bot.slip) return pick(list);
        if (bot.greedy) {
            const food = list.filter((m) => p.b[m.to]), best = Math.max(...food.map((m) => WORTH[p.b[m.to].toLowerCase()]));
            return pick(food.length ? food.filter((m) => WORTH[p.b[m.to].toLowerCase()] === best) : list);
        }
        if (bot.mirror && last) {
            const same = list.find((m) => m.from === flip(R.index(last)) && m.to === flip(R.index(last.slice(2))));
            if (same) return same;
        }
        let best = null, top = -Infinity;
        for (const m of sorted(p, list)) {
            const next = R.play(p, m);
            // with noise a move just below the best can still win: the window is a little wider than the best one
            const v = -search(next, bot.depth - 1, -Infinity, -(top - 4 * bot.noise - 150), bot.quiet) + (Math.random() + Math.random() - 1) * 2 * bot.noise + (bot.taste ? bot.taste(p, m, next) : 0);
            if (v > top) { top = v; best = m; }
        }
        return best;
    }

    if (typeof module !== 'undefined' && module.exports) { module.exports = { think, value, BOTS }; return; }
    root.onmessage = (e) => { const m = think(e.data.fen, e.data.bot, e.data.last); root.postMessage({ id: e.data.id, move: m && R.text(m) }); };
})(typeof self !== 'undefined' ? self : globalThis);
