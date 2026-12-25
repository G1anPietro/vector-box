// js/scacchiera/profilo.js — the Elo of who plays and the saved games of the chess page, and the tab "Your Elo". Kept in this browser, one box per account
// ("vb_scacchiera", then "vb_scacchiera:name"); with an account also on the server (api/scacchi.php), so that phone and computer show the same numbers.
// These numbers are for whoever plays: only the Elo against people, which the server works out, has a leaderboard.
(function (root) {
    'use strict';
    const { h, T, button, C } = root.SC, SC = root.SC, KEY = 'vb_scacchiera', WHO = 'vb_scacchiera_who', API = '../api/scacchi.php', GAMES = 40, HISTORY = 200;
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window: until the page closes */ } };
    const side = () => ({ r: 800, n: 0, w: 0, d: 0, l: 0, top: 0, h: [] });
    const fresh = () => ({ v: 1, n: 0, level: 0, bot: side(), puz: { ...side(), rush: 0 }, beaten: {}, games: [], cur: null, set: null });
    const box = () => KEY + (me.name ? ':' + me.name : '');
    function load(text) {
        try { const d = JSON.parse(text), f = fresh(); return d && d.v === 1 ? { ...f, ...d, bot: { ...f.bot, ...d.bot }, puz: { ...f.puz, ...d.puz } } : null; } catch (e) { return null; }
    }

    const me = SC.me = { name: read(WHO) || '', logged: false, store: fresh(), people: null, top: [], ready: false, begin, keep, level, botResult, puzzleResult, rushResult, refresh };
    function keep() { write(box(), JSON.stringify(me.store)); }

    function begin() { me.store = load(read(box())) || fresh(); refresh(true); }
    /** Asks the server who this is and brings the two copies together: the one with more results wins. */
    async function refresh(first) {
        let r;
        try { r = await (await fetch(API, { cache: 'no-store' })).json(); } catch (e) { return; }   // no network: this browser's copy is enough
        if (!r.success) return;
        me.logged = r.logged; me.people = r.people; me.top = r.top; me.ready = true;
        if (first) {
            const guest = !me.name && me.store.n ? me.store : null, was = me.name;
            me.name = r.logged ? r.name : ''; write(WHO, me.name);
            const here = load(read(box())) || (r.logged && !r.data ? guest : null) || fresh(), there = r.data ? load(r.data) : null;
            const running = me.store.cur;
            me.store = there && there.n > here.n ? { ...there, cur: here.cur, set: here.set } : here;
            if (r.logged && me.store.n > (there ? there.n : 0)) push();
            if (was !== me.name || !running) SC.resumeBot(); else me.store.cur = running;
            keep();
        }
        SC.draw();
    }
    function push() {
        if (!me.logged) return;
        const { cur, set, ...data } = me.store;
        fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: JSON.stringify(data) }) }).catch(() => {});   // it goes with the next result
    }

    function level(r) { const s = me.store; s.level = r; if (!s.bot.n) s.bot.r = r; if (!s.puz.n) s.puz.r = Math.max(800, r); keep(); }
    /** Moves one of the two Elo; returns the change. */
    function rate(x, other, score) {
        const now = C.elo(x.r, other, score, x.n), change = now - x.r;
        x.r = now; x.n++; x[score === 1 ? 'w' : score ? 'd' : 'l']++; x.top = Math.max(x.top, now); x.h = [...x.h, now].slice(-HISTORY);
        return change;
    }
    function done() { me.store.n++; keep(); push(); }
    function botResult(o) {
        const change = o.rated ? rate(me.store.bot, o.elo, o.score) : null;
        if (o.score === 1 && o.rated) me.store.beaten[o.bot] = Math.max(me.store.beaten[o.bot] || 0, o.elo);
        me.store.games = [{ t: Math.round(Date.now() / 1000), bot: o.bot, elo: o.elo, me: o.me, result: o.result, reason: o.reason, change, moves: o.moves.join(' ') }, ...me.store.games].slice(0, GAMES);
        done();
        return change;
    }
    function puzzleResult(rating, solved) { const c = rate(me.store.puz, rating, solved ? 1 : 0); done(); return c; }
    /** True when it is a new record. */
    function rushResult(n) { const best = n > me.store.puz.rush; if (best) { me.store.puz.rush = n; done(); } return best; }

    // ------------------------------ the tab ------------------------------
    const NS = 'http://www.w3.org/2000/svg';
    /** The line of an Elo over the last results. */
    function graph(list) {
        if (list.length < 2) return null;
        const lo = Math.min(...list), hi = Math.max(...list), svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'polyline');
        svg.setAttribute('viewBox', '0 0 300 60'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'cs-graph'); svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', T(`From ${list[0]} to ${list.at(-1)} in ${list.length} results`, `Da ${list[0]} a ${list.at(-1)} in ${list.length} risultati`));
        p.setAttribute('points', list.map((v, i) => `${(i * 300 / (list.length - 1)).toFixed(1)},${(56 - 52 * (v - lo) / Math.max(1, hi - lo)).toFixed(1)}`).join(' '));
        svg.append(p);
        return svg;
    }
    const tally = (x) => T(`${x.w} won, ${x.d} drawn, ${x.l} lost.`, `${x.w} vinte, ${x.d} patte, ${x.l} perse.`), solved = (x) => T(`${x.w} solved, ${x.l} missed.`, `${x.w} risolti, ${x.l} sbagliati.`);
    function card(name, x, extra) {
        return h('section', { class: 'cs-card' }, h('h3', null, name), h('strong', { class: 'cs-big' }, x && x.n ? x.r : '—'),
            x && x.n ? h('p', null, (extra.count || tally)(x) + T(` Best: ${x.top}`, ` Massimo: ${x.top}`)) : h('p', null, extra.empty), x ? graph(x.h || []) : null, extra.more);
    }
    const day = (t) => new Date(t * 1000).toLocaleDateString(VBLang.ui, { day: 'numeric', month: 'short' });

    SC.tabs.me = {
        enter: () => { refresh(); },
        view: () => ({ pos: SC.line(null).pos(), side: '', away: true }),
        panel() {
            const s = me.store, names = (g) => (g.me === 'w' ? [SC.name(), SC.botName(g.bot)] : [SC.botName(g.bot), SC.name()]);
            return [
                h('h2', null, T('Your Elo', 'Il tuo Elo')),
                h('div', { class: 'cs-cards' },
                    card(T('Against the bots', 'Contro i bot'), s.bot, { empty: T('Play a match that counts.', 'Gioca una partita che vale.') }),
                    card(T('Problems', 'Problemi'), s.puz, { count: solved, empty: T('Solve one.', 'Risolvine uno.'), more: s.puz.rush ? h('p', null, T(`Sprint record: ${s.puz.rush}`, `Record dello sprint: ${s.puz.rush}`)) : null }),
                    card(T('Against people', 'Contro persone'), me.people, { empty: me.logged ? T('Challenge somebody.', 'Sfida qualcuno.') : T('With an account.', 'Con un account.') })),
                h('p', { class: 'cs-note' }, me.logged ? T('Saved on your account: you find it on every device.', 'Salvato sul tuo account: lo ritrovi su ogni dispositivo.') : [T('Saved in this browser. ', 'Salvato in questo browser. '), h('a', { href: 'login.php' }, T('Log in to find it everywhere', 'Accedi per ritrovarlo ovunque'))]),
                h('h2', null, T('Last matches', 'Ultime partite')),
                s.games.length ? h('ul', { class: 'cs-list' }, s.games.map((g, i) => h('li', null, button([h('span', { class: 'cs-face', 'aria-hidden': 'true' }, SC.botFace(g.bot)), h('span', null, h('b', null, `${SC.botName(g.bot)} (${g.elo})`),
                    h('small', null, `${day(g.t)}, ${SC.resultText(g.result, g.reason, g.me)}`)), g.change === null ? null : h('b', { class: g.change < 0 ? 'down' : 'up' }, SC.changeText(g.change))],
                () => SC.open('analysis', { moves: g.moves ? g.moves.split(' ') : [], me: g.me, names: names(g), result: g.result, review: true }), '', { id: 'gm-' + i })))) : h('p', { class: 'cs-note' }, T('None yet.', 'Ancora nessuna.')),
                me.top.length ? h('h2', null, T('Best against people', 'I migliori contro le persone')) : null,
                me.top.length ? h('ol', { class: 'cs-top' }, me.top.map((x) => h('li', null, h('a', { href: 'profilo.php?u=' + encodeURIComponent(x.name), translate: 'no' }, x.name), h('b', null, x.r)))) : null,
            ];
        },
    };
})(window);
