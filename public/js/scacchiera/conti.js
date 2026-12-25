// js/scacchiera/conti.js — the numbers of the chess page, no DOM (tests/scacchiera.test.js): Elo, how good a move was, accuracy, clock, openings, PGN.
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const R = node ? require('../scacchi-regole.js') : root.Scacchi;

    /** Points a player should get against another one (Elo). */
    const expected = (mine, other) => 1 / (1 + 10 ** ((other - mine) / 400));
    /** The new rating after a result (1, 0.5, 0): it moves faster in the first games. api/scacchi_lib.php has the same numbers. */
    function elo(rating, other, score, games) {
        const k = games < 10 ? 60 : games < 30 ? 32 : 20;
        return Math.max(100, Math.round(rating + k * (score - expected(rating, other))));
    }

    /** Chance to win of White in 0..100, from the judgement of the engine ({ cp } or { mate }, seen by White); the curve is the one Lichess measured on its games. */
    function win(score) {
        if (score.mate !== undefined) return score.mate > 0 ? 100 : 0;
        return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, score.cp)))) - 1);
    }
    /** How good a move was, from the chance to win it threw away. `best`: it is the move of the engine. */
    const grade = (lost, best) => (best ? 'best' : lost < 2 ? 'great' : lost < 5 ? 'good' : lost < 10 ? 'slip' : lost < 20 ? 'error' : 'blunder');
    const GRADES = ['book', 'best', 'great', 'good', 'slip', 'error', 'blunder'];
    /** 0..100 for one move (the formula of Lichess). */
    const precision = (lost) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * lost) - 3.1669));

    /** The review of a game. moves: ["e2e4", ...]; judged: for each position, the first one included, { score (White), best: "e2e4" }; book: how many moves are of a known opening. */
    function review(moves, judged, book) {
        const list = moves.map((m, i) => {
            const white = i % 2 === (judged.black ? 1 : 0), side = white ? 1 : -1, before = win(judged[i].score), after = win(judged[i + 1].score), lost = Math.max(0, side * (before - after));
            return { white, lost, best: judged[i].best, grade: i < book ? 'book' : grade(lost, m === judged[i].best) };
        });
        const of = (white) => { const l = list.filter((x) => x.white === white); return l.length ? Math.round(10 * l.reduce((n, x) => n + precision(x.lost), 0) / l.length) / 10 : null; };
        const count = (white) => Object.fromEntries(GRADES.map((k) => [k, list.filter((x) => x.white === white && x.grade === k).length]));
        return { list, white: of(true), black: of(false), counts: { w: count(true), b: count(false) } };
    }

    /** 65000 -> "1:05", under 10 seconds with the tenths. */
    function clock(ms) {
        const t = Math.max(0, ms), s = t < 10000 ? Math.floor(t / 100) / 10 : Math.ceil(t / 1000);
        return t < 10000 ? '0:0' + s.toFixed(1) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    const PIECES = 'qrbnp', FULL = { q: 1, r: 2, b: 2, n: 2, p: 8 }, WORTH = { q: 9, r: 5, b: 3, n: 3, p: 1 };
    /** What each side has taken and who is ahead: { w: ['Q', ...], b: [...], ahead: points of White }. A promoted pawn counts as a pawn taken. */
    function taken(b) {
        const out = { w: [], b: [], ahead: 0 };
        for (const k of PIECES) for (const [side, mine] of [['w', k.toUpperCase()], ['b', k]]) {
            const n = b.filter((c) => c === mine).length;
            out.ahead += (side === 'w' ? 1 : -1) * n * WORTH[k];
            for (let i = n; i < FULL[k]; i++) out[side === 'w' ? 'b' : 'w'].push(mine);
        }
        return out;
    }

    // ------------------------------ PGN ------------------------------
    /** The text of a game: { white, black, date: "2026.12.25", result: "1-0", fen, moves }. */
    function pgn(g) {
        const tag = (k, v) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`;
        const head = [tag('Event', 'Talvera'), tag('Site', 'https://talvera.site'), tag('Date', g.date || '????.??.??'), tag('White', g.white), tag('Black', g.black), tag('Result', g.result || '*')];
        if (g.fen) head.push(tag('SetUp', '1'), tag('FEN', g.fen + ' 0 1'));
        const all = R.replay(g.fen, g.moves).all, black = all[0].turn === 'b' ? 1 : 0;
        const words = g.moves.map((m, i) => { const n = i + black; return (n % 2 === 0 ? n / 2 + 1 + '. ' : i === 0 ? (n + 1) / 2 + '... ' : '') + R.san(all[i], R.parse(all[i], m)); });
        return head.join('\n') + '\n\n' + [...words, g.result || '*'].join(' ') + '\n';
    }
    /** What a person pasted, a FEN or a PGN: { fen (null = the usual start), moves }, or null when it is neither. */
    function read(text) {
        const t = String(text).trim();
        if (R.fromFen(t)) { const p = R.fromFen(t); return playable(p) ? { fen: R.toFen(p), moves: [] } : null; }
        const tag = /\[FEN "([^"]+)"\]/.exec(t), fen = tag ? tag[1] : null;
        let p = R.fromFen(fen || R.START), body = t.replace(/^\s*\[[^\]]*\]\s*$/gm, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;.*$/gm, ' ');
        while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
        const words = body.replace(/\d+\.+/g, ' ').replace(/\$\d+/g, ' ').split(/\s+/).filter((w) => w && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(w));
        if (!p || !playable(p) || (!words.length && !fen) || words.length > 1000) return null;
        const start = fen ? R.toFen(p) : null, moves = [];
        for (const w of words) { const m = R.fromSan(p, w) || R.parse(p, w); if (!m) return null; moves.push(R.text(m)); p = R.play(p, m); }
        return { fen: start, moves };
    }
    /** A position the engine can take: the side that is not on move is not in check, no pawn on the first or last row. */
    const playable = (p) => !R.inCheck(p, p.turn === 'w' ? 'b' : 'w') && !p.b.some((c, i) => c.toLowerCase() === 'p' && (i < 8 || i > 55));

    const api = { expected, elo, win, grade, GRADES, precision, review, clock, taken, pgn, read };
    if (node) { module.exports = api; return; }
    root.ScacchieraConti = api;
})(typeof window !== 'undefined' ? window : globalThis);
