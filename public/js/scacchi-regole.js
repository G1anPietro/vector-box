// js/scacchi-regole.js — the rules of chess, no DOM (tested with perft in tests/giorno.test.js; tools/build-scacchi.js checks the puzzles with it).
// Squares are 0..63 from a8 (0) to h1 (63). Pieces are the letters of FEN: capitals are White, '' is an empty square.
(function (root) {
    'use strict';
    const isWhite = (p) => p !== '' && p < 'a';
    const colour = (p) => (p === '' ? '' : isWhite(p) ? 'w' : 'b');
    const name = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
    const index = (s) => 'abcdefgh'.indexOf(s[0]) + (8 - +s[1]) * 8;

    const STRAIGHT = [[0, 1], [0, -1], [1, 0], [-1, 0]], DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const RAYS = { r: STRAIGHT, b: DIAGONAL, q: [...STRAIGHT, ...DIAGONAL] };
    const JUMPS = { n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], k: RAYS.q };
    /** The square dy rows and dx columns away, or -1 outside the board. */
    const step = (i, dy, dx) => { const y = (i >> 3) + dy, x = (i & 7) + dx; return y >= 0 && y < 8 && x >= 0 && x < 8 ? y * 8 + x : -1; };

    /** { b: 64 squares, turn: 'w'|'b', castle: 'KQkq', ep: square behind a pawn that has just moved two, or -1 }; null if the text is not a position. */
    function fromFen(fen) {
        const m = /^([1-8pnbrqkPNBRQK/]+) ([wb]) (-|K?Q?k?q?) (-|[a-h][36])(?: \d+ \d+)?$/.exec(fen);
        if (!m) return null;
        const rows = m[1].split('/').map((r) => [...r].flatMap((c) => (c >= '1' && c <= '8' ? Array(+c).fill('') : [c])));
        const b = rows.flat();
        if (rows.length !== 8 || rows.some((r) => r.length !== 8) || b.filter((p) => p === 'K').length !== 1 || b.filter((p) => p === 'k').length !== 1) return null;
        return { b, turn: m[2], castle: m[3].replace('-', ''), ep: m[4] === '-' ? -1 : index(m[4]) };
    }

    /** Is square i attacked by the pieces of `by`? */
    function attacked(b, i, by) {
        const mine = (sq, kinds) => sq >= 0 && colour(b[sq]) === by && kinds.includes(b[sq].toLowerCase());
        const back = by === 'w' ? 1 : -1;   // a white pawn attacks upwards, so it stands one row below
        if (mine(step(i, back, 1), 'p') || mine(step(i, back, -1), 'p')) return true;
        for (const k of ['n', 'k']) for (const [dy, dx] of JUMPS[k]) if (mine(step(i, dy, dx), k)) return true;
        for (const k of ['r', 'b']) for (const [dy, dx] of RAYS[k]) {
            let s = step(i, dy, dx);
            while (s >= 0 && b[s] === '') s = step(s, dy, dx);
            if (mine(s, k + 'q')) return true;
        }
        return false;
    }
    const other = (t) => (t === 'w' ? 'b' : 'w');
    const inCheck = (p, side = p.turn) => attacked(p.b, p.b.indexOf(side === 'w' ? 'K' : 'k'), other(side));

    /** The position after a move { from, to, promo? } (the move is not checked here: take it from moves()). */
    function play(p, m) {
        const b = p.b.slice(), piece = b[m.from], kind = piece.toLowerCase(), white = p.turn === 'w';
        b[m.to] = m.promo ? (white ? m.promo.toUpperCase() : m.promo) : piece; b[m.from] = '';
        if (kind === 'p' && m.to === p.ep) b[m.to + (white ? 8 : -8)] = '';                    // en passant: the taken pawn is beside
        if (kind === 'k' && Math.abs(m.to - m.from) === 2) {                                    // castling: the rook jumps over the king
            const right = m.to > m.from, rook = right ? m.from + 3 : m.from - 4;
            b[right ? m.to - 1 : m.to + 1] = b[rook]; b[rook] = '';
        }
        const gone = { 60: 'KQ', 4: 'kq', 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };                  // king or rook moved, or the rook was taken
        const lost = (gone[m.from] || '') + (gone[m.to] || '');
        return { b, turn: other(p.turn), castle: [...p.castle].filter((c) => !lost.includes(c)).join(''), ep: kind === 'p' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1 };
    }

    /** The moves of the pieces, also the ones that leave the own king in check (for the search of scacchiera/bot.js, which finds that out by itself). */
    function reach(p) {
        const { b, turn } = p, out = [], white = turn === 'w', foe = other(turn);
        const add = (from, to) => {
            if (b[from].toLowerCase() === 'p' && (to < 8 || to > 55)) for (const promo of 'qrbn') out.push({ from, to, promo }); else out.push({ from, to });
        };
        for (let i = 0; i < 64; i++) {
            if (colour(b[i]) !== turn) continue;
            const kind = b[i].toLowerCase();
            if (kind === 'p') {
                const up = white ? -1 : 1, one = step(i, up, 0);
                if (one >= 0 && b[one] === '') { add(i, one); if ((i >> 3) === (white ? 6 : 1) && b[step(i, 2 * up, 0)] === '') add(i, step(i, 2 * up, 0)); }
                for (const dx of [-1, 1]) { const t = step(i, up, dx); if (t >= 0 && (colour(b[t]) === foe || t === p.ep)) add(i, t); }
            } else if (JUMPS[kind]) {
                for (const [dy, dx] of JUMPS[kind]) { const t = step(i, dy, dx); if (t >= 0 && colour(b[t]) !== turn) add(i, t); }
                if (kind === 'k') for (const [flag, dir, rook, empty] of white ? [['K', 1, 63, [61, 62]], ['Q', -1, 56, [59, 58, 57]]] : [['k', 1, 7, [5, 6]], ['q', -1, 0, [3, 2, 1]]]) {
                    if (p.castle.includes(flag) && i === (white ? 60 : 4) && b[rook] === (white ? 'R' : 'r') && empty.every((s) => b[s] === '')
                        && [i, i + dir, i + 2 * dir].every((s) => !attacked(b, s, foe))) out.push({ from: i, to: i + 2 * dir });
                }
            } else for (const [dy, dx] of RAYS[kind]) {
                for (let t = step(i, dy, dx); t >= 0; t = step(t, dy, dx)) { if (colour(b[t]) !== turn) add(i, t); if (b[t] !== '') break; }
            }
        }
        return out;
    }
    /** All the legal moves: [{ from, to, promo? }], one for each piece a pawn can become. */
    const moves = (p) => reach(p).filter((m) => !inCheck(play(p, m), p.turn));

    /** The squares a piece could reach whatever the other side plays first: for the moves prepared before one's own turn (premoves). */
    function ahead(p, from) {
        const { b, castle } = p, kind = b[from].toLowerCase(), white = isWhite(b[from]), out = [];
        if (kind === 'p') { const up = white ? -1 : 1; out.push(step(from, up, 0), step(from, up, 1), step(from, up, -1)); if ((from >> 3) === (white ? 6 : 1)) out.push(step(from, 2 * up, 0)); }
        else if (JUMPS[kind]) out.push(...JUMPS[kind].map(([dy, dx]) => step(from, dy, dx)));
        else for (const [dy, dx] of RAYS[kind]) for (let t = step(from, dy, dx); t >= 0; t = step(t, dy, dx)) out.push(t);
        if (kind === 'k' && from === (white ? 60 : 4)) for (const [flag, dx] of white ? [['K', 2], ['Q', -2]] : [['k', 2], ['q', -2]]) if (castle.includes(flag)) out.push(from + dx);
        return out.filter((t) => t >= 0);
    }

    const isMate = (p) => inCheck(p) && !moves(p).length;
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
    /** The first four fields of a FEN; the en passant square only when a pawn can really take there, so the same position has one name. */
    function toFen(p) {
        const rows = [0, 1, 2, 3, 4, 5, 6, 7].map((y) => p.b.slice(y * 8, y * 8 + 8).map((c) => c || '1').join('').replace(/1+/g, (x) => x.length)).join('/');
        const ep = p.ep >= 0 && moves(p).some((m) => m.to === p.ep && p.b[m.from].toLowerCase() === 'p');
        return `${rows} ${p.turn} ${p.castle || '-'} ${ep ? name(p.ep) : '-'}`;
    }
    /** The move as players write it: Nf3, exd5, O-O, e8=Q+. */
    function san(p, m) {
        const kind = p.b[m.from].toLowerCase(), next = play(p, m), end = inCheck(next) ? (moves(next).length ? '+' : '#') : '';
        if (kind === 'k' && Math.abs(m.to - m.from) === 2) return (m.to > m.from ? 'O-O' : 'O-O-O') + end;
        const takes = p.b[m.to] !== '' || (kind === 'p' && m.to === p.ep), from = name(m.from);
        if (kind === 'p') return (takes ? from[0] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '') + end;
        const twins = moves(p).filter((x) => x.to === m.to && x.from !== m.from && p.b[x.from] === p.b[m.from]).map((x) => name(x.from));
        const which = !twins.length ? '' : twins.every((t) => t[0] !== from[0]) ? from[0] : twins.every((t) => t[1] !== from[1]) ? from[1] : from;
        return kind.toUpperCase() + which + (takes ? 'x' : '') + name(m.to) + end;
    }
    /** The legal move written as players write it ("Nf3", "exd5", "0-0"), or undefined. */
    const fromSan = (p, text) => { const t = text.replace(/0/g, 'O').replace(/[+#!?]+$/, ''); return moves(p).find((m) => san(p, m).replace(/[+#]$/, '') === t); };
    const text = (m) => name(m.from) + name(m.to) + (m.promo || '');
    /** Neither side can give mate any more: only kings, with one bishop or knight, or bishops all on one colour. */
    function bare(p) {
        const left = p.b.map((c, i) => [c.toLowerCase(), ((i >> 3) + i) & 1]).filter(([c]) => c && c !== 'k');
        return left.length === 0 || (left.length === 1 && 'bn'.includes(left[0][0])) || left.every(([c, shade]) => c === 'b' && shade === left[0][1]);
    }
    /** A game from its first position (FEN or null) and its moves: { pos, all: positions, seen: how often each came, quiet: half moves without a capture or a pawn }; null if a move is not legal. */
    function replay(fen, list) {
        let pos = fromFen(fen || START), quiet = 0;
        if (!pos) return null;
        const all = [pos], seen = {}, count = () => { const k = toFen(pos); seen[k] = (seen[k] || 0) + 1; };
        count();
        for (const t of list) {
            const m = parse(pos, t);
            if (!m) return null;
            quiet = pos.b[m.to] !== '' || pos.b[m.from].toLowerCase() === 'p' ? 0 : quiet + 1;
            all.push(pos = play(pos, m)); count();
        }
        return { pos, all, seen, quiet };
    }
    /** Why a game is over: 'mate' (who has to move lost), 'stale', 'bare', 'three' (same position), 'fifty' (moves); null while it goes on. */
    function over(g) {
        if (!moves(g.pos).length) return inCheck(g.pos) ? 'mate' : 'stale';
        return bare(g.pos) ? 'bare' : g.seen[toFen(g.pos)] >= 3 ? 'three' : g.quiet >= 100 ? 'fifty' : null;
    }
    /** The legal move written like "e7e8q", or undefined. */
    const parse = (p, text) => moves(p).find((m) => name(m.from) + name(m.to) + (m.promo || '') === text);
    /** Counts the positions `depth` moves away: the known totals prove the rules. */
    const perft = (p, depth) => (depth === 0 ? 1 : moves(p).reduce((n, m) => n + perft(play(p, m), depth - 1), 0));

    const api = { START, fromFen, toFen, moves, reach, ahead, play, inCheck, isMate, parse, san, fromSan, text, replay, over, bare, perft, name, index, colour };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Scacchi = api;
})(typeof window !== 'undefined' ? window : globalThis);
