// js/spider.js — Spider solitaire with one, two or four suits. The rules (no DOM) are at the top and can be tested from Node; the table is js/carte.js.
(function (root) {
    'use strict';
    const C = typeof require === 'function' ? require('./carte.js') : root.VBCarte;
    const COLS = [...Array(10).keys()].map((i) => 't' + i), OUT = [...Array(8).keys()].map((i) => 'f' + i);
    const SUITS = { 1: 'ssssssss', 2: 'shshshsh', 4: 'shdcshdc' };   // eight runs of 13 cards
    const end = (a) => a[a.length - 1];

    /** o: { n: the number of the game, suits: 1 | 2 | 4 } */
    function deal(o) {
        const cards = C.shuffled([...SUITS[o.suits]].flatMap((s) => Array.from({ length: 13 }, (_, i) => ({ s, r: i + 1, up: false }))), o.n);
        const g = { p: { s: cards.slice(54) } };
        COLS.forEach((id, k) => { g.p[id] = cards.slice(0, 54).filter((c, i) => i % 10 === k); turn(g, id); });
        OUT.forEach((id) => { g.p[id] = []; });
        return g;
    }
    function turn(g, id) { const pile = g.p[id]; if (pile.length && !end(pile).up) pile[pile.length - 1] = { ...end(pile), up: true }; }

    /** Only a run of the same suit, going down by one, moves together. */
    function grab(g, id, i) {
        const run = COLS.includes(id) && i >= 0 ? g.p[id].slice(i) : [];
        return run.every((c, k) => c.up && (!k || (c.s === run[0].s && c.r === run[k - 1].r - 1))) ? run : [];
    }
    function fits(g, id, i, to) {
        const run = grab(g, id, i);
        return run.length > 0 && to !== id && COLS.includes(to) && (!g.p[to].length || end(g.p[to]).r === run[0].r + 1);
    }
    /** The stock deals only when no column is empty (with fewer than ten cards on the table they cannot all be filled: then it may). */
    const canDeal = (g) => g.p.s.length > 0 && (COLS.every((id) => g.p[id].length) || COLS.reduce((n, id) => n + g.p[id].length, 0) < COLS.length);

    function play(g, m) {
        if (m[0] === 's') {
            if (!canDeal(g)) return false;
            COLS.forEach((id) => { g.p[id].push({ ...g.p.s.pop(), up: true }); });
            COLS.forEach((id) => clear(g, id));
            return true;
        }
        const [id, i, to] = m;
        if (!fits(g, id, i, to)) return false;
        g.p[to].push(...g.p[id].splice(i));
        turn(g, id); clear(g, to);
        return true;
    }
    /** A whole run from king to ace of one suit leaves the table (ace first, so the king is what you see). */
    function clear(g, id) {
        const i = g.p[id].length - 13;
        if (i < 0 || grab(g, id, i).length !== 13) return;
        g.p[OUT.find((f) => !g.p[f].length)].push(...g.p[id].splice(i).reverse());
        turn(g, id);
    }

    const out = (g) => OUT.filter((id) => g.p[id].length).length;
    const won = (g) => out(g) === 8;
    /** Runs out, cards dealt and cards turned over: what never comes back. */
    const progress = (g) => out(g) * 100 - g.p.s.length - COLS.reduce((n, id) => n + g.p[id].filter((c) => !c.up).length, 0);

    /** How good is it to put run[0] on this pile: 2 same suit, 1 another suit, 0 empty column. */
    const joint = (under, c) => (under && under.up && under.r === c.r + 1 ? (under.s === c.s ? 2 : 1) : 0);
    function best(g, id, i) {
        const c = g.p[id][i];
        const to = COLS.filter((t) => fits(g, id, i, t) && (g.p[t].length || i > 0));
        return to.sort((a, b) => joint(end(g.p[b]), c) - joint(end(g.p[a]), c))[0] || null;
    }
    /** A move that improves the table (a better joint than before, a card turned over), then the stock, then the shortest way to turn a card or fill a column. */
    function find(g) {
        const list = [], spare = [];
        for (const id of COLS) {
            const pile = g.p[id];
            for (let i = pile.length - 1; i >= 0 && grab(g, id, i).length; i--) {
                const c = pile[i], now = joint(pile[i - 1], c);
                for (const to of COLS) {
                    if (!fits(g, id, i, to)) continue;
                    const then = joint(end(g.p[to]), c);
                    if (then > now) list.push([(then === 2 ? 40 : 10) + (i === 0 ? 8 : pile[i - 1].up ? 0 : 9) + pile.length - i, [id, i, to]]);
                    else if (!g.p[to].length && i > 0 && !now) spare.push([(pile[i - 1].up ? 0 : 20) - i, [id, i, to]]);
                }
            }
        }
        const top = (a) => a.sort((x, y) => y[0] - x[0])[0];
        return list.length ? [top(list)[1]] : canDeal(g) ? [['s']] : spare.length ? [top(spare)[1]] : C.ahead(R, g, 10000);
    }

    const R = { rows: [['s', null, ...OUT], COLS], deal, grab, fits, play, deals: (g) => (canDeal(g) ? [['s']] : []), best, won, progress };
    if (C) R.hint = C.follow(R, find);
    if (typeof module !== 'undefined' && module.exports) { module.exports = R; return; }

    VBI18N.add('it', {
        title: 'Spider — Talvera · vector-box', desc: 'Solitario Spider gratis nel browser: uno, due o quattro semi, trascinamento o tocco, annulla senza limiti e aiuto. Anche senza internet, senza account.',
        back: '← Giochi', table: 'Tavolo dello Spider', suits1: '1 seme (facile)', suits2: '2 semi (medio)', suits4: '4 semi (difficile)',
        st: 'Scale complete: {f} su 8 · distribuzioni nel mazzo: {s}', fill: 'Prima riempi le colonne vuote, poi distribuisci.', s_none: 'Il mazzo è finito.',
    });
    VBI18N.add('en', { st: 'Runs completed: {f} of 8 · deals left in the stock: {s}', fill: 'Fill the empty columns first, then deal.', s_none: 'The stock is empty.' });

    document.addEventListener('DOMContentLoaded', () => {
        const random = (suits) => ({ n: 1 + Math.floor(Math.random() * 2147483646), suits });
        C.table(R, {
            key: 'vb_spider', first: () => random(1), choose: (v) => random(+v),
            valid: (o) => Number.isInteger(o.n) && o.n > 0 && o.n < 2147483648 && o.suits in SUITS,
            status: (g) => ['st', { f: out(g), s: g.p.s.length / 10 }],
            mark: (id) => (id[0] === 'f' ? 'K' : ''),
            blocked: (g, m) => (m[0] === 's' ? (g.p.s.length ? 'fill' : 's_none') : null),
        });
    });
})(typeof window !== 'undefined' ? window : globalThis);
