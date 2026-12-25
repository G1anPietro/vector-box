// js/freecell.js — FreeCell. The rules (no DOM) are at the top and can be tested from Node; the table is js/carte.js.
(function (root) {
    'use strict';
    const C = typeof require === 'function' ? require('./carte.js') : root.VBCarte;
    const COLS = [...Array(8).keys()].map((i) => 't' + i), CELLS = ['c0', 'c1', 'c2', 'c3'], BASES = ['f0', 'f1', 'f2', 'f3'];
    const SUIT = { f0: 'h', f1: 'd', f2: 'c', f3: 's' };
    const MAX = 1000000, LOST = 11982;   // of the first 32000 games only number 11982 cannot be won (checked by many people since 1994)
    const end = (a) => a[a.length - 1];
    const empty = (g, ids) => ids.filter((id) => !g.p[id].length).length;

    /** o: { n: the number of the game }. The same number gives the same cards as the classic Windows FreeCell. */
    function deal(o) {
        const deck = Array.from({ length: 52 }, (_, i) => ({ s: 'cdhs'[i % 4], r: Math.floor(i / 4) + 1, up: true }));
        const cards = C.shuffled(deck, o.n), g = { p: {} };
        [...CELLS, ...BASES].forEach((id) => { g.p[id] = []; });
        COLS.forEach((id, k) => { g.p[id] = cards.filter((c, i) => i % 8 === k); });
        return g;
    }

    /** How many cards move together: one by one through the free cells and the empty columns. The column they go to does not count as empty. */
    const limit = (g, to) => (empty(g, CELLS) + 1) * 2 ** (empty(g, COLS) - (to && !g.p[to].length ? 1 : 0));
    const joins = (under, c) => !!under && under.r === c.r + 1 && C.red(under) !== C.red(c);

    function grab(g, id, i) {
        if (!g.p[id] || BASES.includes(id) || !(i >= 0)) return [];
        const run = g.p[id].slice(i);
        return run.length <= limit(g) && run.every((c, k) => !k || joins(run[k - 1], c)) ? run : [];
    }
    function fits(g, id, i, to) {
        const c = g.p[id] && g.p[id][i], under = g.p[to];
        if (!c || !under || to === id) return false;
        // the place first: it is quicker than looking at the cards that move
        if (CELLS.includes(to)) return !under.length && grab(g, id, i).length === 1;
        if (BASES.includes(to)) return c.s === SUIT[to] && c.r === under.length + 1 && grab(g, id, i).length === 1;
        if (under.length && !joins(end(under), c)) return false;
        const n = grab(g, id, i).length;
        return n > 0 && n <= limit(g, to);
    }
    function play(g, [id, i, to]) {
        if (!fits(g, id, i, to)) return false;
        g.p[to].push(...g.p[id].splice(i));
        return true;
    }
    const progress = (g) => BASES.reduce((n, id) => n + g.p[id].length, 0);
    const won = (g) => progress(g) === 52;

    const baseOf = (c) => BASES.find((id) => SUIT[id] === c.s);
    function best(g, id, i) {
        const c = g.p[id][i], ok = (to) => fits(g, id, i, to);
        if (ok(baseOf(c))) return baseOf(c);
        return COLS.find((to) => g.p[to].length && ok(to)) || (i > 0 || CELLS.includes(id) ? COLS.find(ok) : null)
            || (CELLS.includes(id) ? null : CELLS.find(ok)) || null;
    }
    /** How far from tidy: cards on top of a lower one, broken joints, busy cells; cards on the foundations and empty columns help. */
    function mess(g, cell, column) {
        let n = cell * (4 - empty(g, CELLS)) - 3 * progress(g) - column * empty(g, COLS);
        for (const id of COLS) {
            let low = 14;
            g.p[id].forEach((c, i, a) => { if (c.r > low) n += 2; else low = c.r; if (i && !joins(a[i - 1], c)) n++; });
        }
        return n;
    }
    /** A way to win from here, tidiest positions first: a list of moves, null = there is none, undefined = not found within `max` tries or before `until` (the page stands still meanwhile: a slow phone must not wait long). */
    function solve(g, max, cell, column, until = Infinity) {
        const seen = new Set([C.keyOf(g)]), todo = new Map();   // todo: how messy -> positions
        const add = (s) => { const k = mess(s.g, cell, column); if (todo.has(k)) todo.get(k).push(s); else todo.set(k, [s]); };
        let tries = 0;
        add({ g });
        while (todo.size) {
            const k = Math.min(...todo.keys()), s = todo.get(k).pop();
            if (!todo.get(k).length) todo.delete(k);
            if (finish(s.g)) { const way = [finish(s.g)]; for (let x = s; x.m; x = x.from) way.unshift(x.m); return way; }
            for (const m of C.moves(R, s.g)) {
                if (++tries > max || (tries % 256 === 0 && Date.now() > until)) return undefined;
                const next = C.copy(s.g);
                play(next, m);
                const key = C.keyOf(next);
                if (!seen.has(key)) { seen.add(key); add({ g: next, m, from: s }); }
            }
        }
        return null;
    }
    /** The next card to send up when all the rest goes to the foundations without any other move, else null. */
    function finish(g) {
        const s = C.copy(g);
        let first = null;
        for (;;) {
            const id = [...CELLS, ...COLS].find((x) => s.p[x].length && fits(s, x, s.p[x].length - 1, baseOf(end(s.p[x]))));
            if (!id) return won(s) ? first : null;
            const m = [id, s.p[id].length - 1, baseOf(end(s.p[id]))];
            first = first || m;
            play(s, m);
        }
    }

    const R = { rows: [[...CELLS, ...BASES], COLS], deal, grab, fits, play, deals: () => [], best, won, progress, limit, finish, MAX, LOST };
    if (C) R.hint = C.follow(R, (g) => { const until = Date.now() + 2000, way = solve(g, 6000, 3, 5, until); return way === undefined ? solve(g, 16000, 2, 3, until) : way; });   // two ways of looking find more than one long search
    if (typeof module !== 'undefined' && module.exports) { module.exports = R; return; }

    VBI18N.add('it', {
        title: 'FreeCell — Talvera · vector-box', desc: 'FreeCell gratis nel browser: quattro celle libere, partite numerate da rigiocare uguali, annulla senza limiti e aiuto. Anche senza internet, senza account.',
        back: '← Giochi', table: 'Tavolo di FreeCell', random: 'Partita a caso', number: 'Numero della partita (da 1 a 1000000)', play_n: 'Gioca questo numero',
        st: 'Partita n. {n} · carte da spostare insieme: {k}',
    });
    VBI18N.add('en', { st: 'Game no. {n} · cards you can move together: {k}' });

    document.addEventListener('DOMContentLoaded', () => {
        const input = document.getElementById('fc-n');
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector('button[value="number"]').click(); } });   // Enter would press the first button: a random game
        const random = () => { let n; do n = 1 + Math.floor(Math.random() * 32000); while (n === LOST); return { n }; };
        C.table(R, {
            key: 'vb_freecell', first: random, choose: (v) => (v === 'number' ? { n: +input.value } : random()),
            valid: (o) => Number.isInteger(o.n) && o.n > 0 && o.n <= MAX,
            status: (g, o) => ['st', { n: o.n, k: Math.min(13, limit(g)) }],
            mark: (id) => (SUIT[id] ? C.SYM[SUIT[id]] : ''),
            finish,
        });
    });
})(typeof window !== 'undefined' ? window : globalThis);
