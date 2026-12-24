// js/sokoban.js — Sokoban: push every crate onto a goal. The rules (no DOM) are at the top and can be tested from Node; the levels are in js/sokoban-livelli.js.
(function (root) {
    'use strict';
    /** A level written with the usual signs: # wall, . goal, $ crate, * crate on a goal, @ you, + you on a goal; rows divided by |.
     *  Cells are numbers (row * w + column); DIR holds the step for l r u d. */
    function parse(text) {
        const rows = text.split('|'), w = Math.max(...rows.map((r) => r.length)), all = rows.map((r) => r.padEnd(w, ' ')).join('');
        const at = (signs) => [...all].map((c, i) => (signs.includes(c) ? i : -1)).filter((i) => i >= 0);
        const lv = { w, h: rows.length, walls: new Set(at('#')), goals: new Set(at('.*+')), crates: at('$*'), me: at('@+')[0], DIR: { l: -1, r: 1, u: -w, d: w } };
        lv.floor = new Set([lv.me]);   // what you can reach once the crates are out of the way
        for (const c of lv.floor) for (const d of Object.values(lv.DIR)) if (!lv.walls.has(c + d)) lv.floor.add(c + d);
        lv.dead = dead(lv);
        return lv;
    }
    /** Cells where a crate is lost for good: from there no goal can be reached, even alone on the board (found by pulling a crate away from every goal). */
    function dead(lv) {
        const good = new Set(lv.goals);
        for (const c of good) for (const d of Object.values(lv.DIR)) if (lv.floor.has(c + d) && lv.floor.has(c + 2 * d)) good.add(c + d);
        return new Set([...lv.floor].filter((c) => !good.has(c)));
    }

    const start = (lv) => ({ lv, crates: lv.crates.slice(), me: lv.me, log: '' });
    const won = (g) => g.crates.every((c) => g.lv.goals.has(c));
    const lost = (g) => g.crates.filter((c) => g.lv.dead.has(c));
    /** One step l, r, u or d. The log has a capital letter when a crate moved. False when there is a wall, or a crate that cannot move. */
    function step(g, k) {
        const d = g.lv.DIR[k], to = g.me + d, i = g.crates.indexOf(to);
        if (!d || !g.lv.floor.has(to)) return false;
        if (i >= 0) {
            if (!g.lv.floor.has(to + d) || g.crates.includes(to + d)) return false;
            g.crates[i] = to + d;
        }
        g.me = to; g.log += i >= 0 ? k.toUpperCase() : k;
        return true;
    }
    function undo(g) {
        const k = g.log.slice(-1);
        if (!k) return false;
        const d = g.lv.DIR[k.toLowerCase()];
        if (k !== k.toLowerCase()) g.crates[g.crates.indexOf(g.me + d)] = g.me;
        g.me -= d; g.log = g.log.slice(0, -1);
        return true;
    }
    /** Open levels: the solved ones and the first three that are not. best: level -> moves. */
    const isOpen = (best, n) => { let left = 0; for (let i = 0; i < n; i++) if (!(i in best)) left++; return n in best || left < 3; };

    const api = { parse, start, step, undo, won, lost, isOpen };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    VBI18N.add('it', {
        title: 'Sokoban — Talvera · vector-box', desc: 'Sokoban gratis nel browser: 50 livelli originali, sempre più difficili. Spingi le casse sulle mete. Annulla, record di mosse, anche senza internet.',
        back: '← Giochi', restart: 'Ricomincia', level: 'Livello', moves: 'Mosse', best: 'Record', undo: 'Annulla', next: 'Livello successivo', levels: 'Livelli', arrows: 'Frecce', up: 'Su', down: 'Giù', left: 'Sinistra', right: 'Destra',
        help: 'Spingi ogni cassa su una meta. Puoi spingerne una sola alla volta, e non puoi tirare. Muoviti con le frecce, con W A S D, scorrendo il dito sul gioco o con i pulsanti. U annulla, R ricomincia, N passa al livello successivo.',
        state: 'Livello {n}: {k} casse su {m} sulle mete', won: 'Livello {n} risolto in {k} mosse!', won_best: 'Livello {n} risolto in {k} mosse: nuovo record!', all: 'Hai risolto tutti i livelli!',
        stuck: 'Una cassa è finita in un punto da cui non arriva più a nessuna meta: annulla.', l_open: 'Livello {n}', l_done: 'Livello {n}, risolto in {k} mosse', l_shut: 'Livello {n}, ancora chiuso', open_d: 'Hai sempre tre livelli aperti da risolvere: se uno non ti riesce, prova quello dopo.',
    });
    VBI18N.add('en', {
        state: 'Level {n}: {k} crates of {m} on the goals', won: 'Level {n} solved in {k} moves!', won_best: 'Level {n} solved in {k} moves: a new best!', all: 'You solved every level!',
        stuck: 'A crate is in a spot from where it cannot reach any goal: undo.', l_open: 'Level {n}', l_done: 'Level {n}, solved in {k} moves', l_shut: 'Level {n}, still locked',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), KEY = 'vb_sokoban', LEVELS = root.SokobanLevels;
        const board = $('sk-board'), me = $('sk-me');
        let at = 0, g, before = '', crates = [], news = null;
        let best = {}, saved = {};   // best: level -> fewest moves
        try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private mode */ }
        for (const [n, k] of Object.entries(saved.best || {})) if (LEVELS[n] && Number.isInteger(k) && k > 0) best[n] = k;
        const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ best, at, log: g.log })); } catch (e) { /* private mode */ } };

        function replay(log) { g = start(g.lv); for (const k of log) if (!step(g, k.toLowerCase())) break; }

        function load(n, log) {
            at = n; g = start(parse(LEVELS[n])); before = ''; news = null;
            if (typeof log === 'string' && /^[lrud]*$/i.test(log)) replay(log);
            const { w, h, walls, goals, floor } = g.lv;
            board.style.setProperty('--w', w); board.style.setProperty('--h', h);
            board.replaceChildren(...Array.from({ length: w * h }, (_, c) => { const d = document.createElement('i'); d.className = walls.has(c) ? 'wall' : goals.has(c) ? 'goal' : floor.has(c) ? 'floor' : ''; return d; }));
            crates = g.crates.map(() => { const d = document.createElement('b'); d.className = 'crate'; board.append(d); return d; });
            board.append(me);
            save(); paint(); list();
        }
        const put = (e, c) => { e.style.setProperty('--x', c % g.lv.w); e.style.setProperty('--y', Math.floor(c / g.lv.w)); };
        function paint() {
            const bad = won(g) ? [] : lost(g);
            g.crates.forEach((c, i) => { put(crates[i], c); crates[i].className = 'crate' + (g.lv.goals.has(c) ? ' done' : '') + (bad.includes(c) ? ' lost' : ''); });
            put(me, g.me);
            const last = g.log.slice(-1).toLowerCase();
            me.classList.toggle('left', last === 'l');
            $('sk-level').textContent = (at + 1) + '/' + LEVELS.length;
            $('sk-moves').textContent = String(g.log.length);
            $('sk-best').textContent = best[at] ? String(best[at]) : '—';
            $('sk-msg').textContent = news ? T(...news) : bad.length ? T('stuck') : '';
            $('sk-undo').disabled = !g.log && !before;
            $('sk-next').hidden = !won(g) || at + 1 >= LEVELS.length;
            board.setAttribute('aria-label', T('state', { n: at + 1, k: g.crates.filter((c) => g.lv.goals.has(c)).length, m: g.crates.length }));
        }
        function list() {
            $('sk-list').replaceChildren(...LEVELS.map((_, n) => {
                const b = document.createElement('button');
                b.type = 'button'; b.textContent = String(n + 1); b.disabled = !isOpen(best, n);
                if (n in best) { b.className = 'solved'; const s = document.createElement('small'); s.textContent = String(best[n]); b.append(s); }
                if (n === at) b.setAttribute('aria-current', 'true');
                b.setAttribute('aria-label', T(n in best ? 'l_done' : isOpen(best, n) ? 'l_open' : 'l_shut', { n: n + 1, k: best[n] }));
                b.addEventListener('click', () => { load(n); board.scrollIntoView({ block: 'nearest' }); });
                return b;
            }));
        }

        function go(k) {
            if (won(g)) return;
            const n = lost(g).length;
            if (!step(g, k)) return;
            before = '';
            const pushed = /[LRUD]$/.test(g.log);
            if (won(g)) {
                const k2 = g.log.length, record = best[at] && k2 < best[at];
                if (!best[at] || record) best[at] = k2;
                news = LEVELS.every((_, i) => i in best) ? ['all'] : [record ? 'won_best' : 'won', { n: at + 1, k: k2 }];
                list(); VBFx.play('win');
            } else VBFx.play(lost(g).length > n ? 'bad' : pushed ? 'good' : 'click');
            save(); paint();
            if (won(g) && !$('sk-next').hidden) $('sk-next').scrollIntoView({ block: 'nearest' });
        }
        function back() {
            if (before) { replay(before); before = ''; } else if (!undo(g)) return;   // the first undo after a restart brings the game back
            news = null; save(); paint();
        }
        function again() { if (!g.log) return; before = won(g) ? '' : g.log; replay(''); news = null; save(); paint(); }
        const next = () => { if (at + 1 < LEVELS.length && isOpen(best, at + 1)) load(at + 1); };

        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); back(); } return; }
            const k = e.key.toLowerCase(), d = { arrowleft: 'l', arrowright: 'r', arrowup: 'u', arrowdown: 'd', a: 'l', d: 'r', w: 'u', s: 'd' }[k];
            if (d) { e.preventDefault(); go(d); } else if (k === 'u' || k === 'backspace') { e.preventDefault(); back(); } else if (k === 'r') again(); else if (k === 'n') next();
        });
        let from = null;   // one step for each swipe on the board
        board.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
        window.addEventListener('pointermove', (e) => {
            if (!from) return;
            const dx = e.clientX - from.x, dy = e.clientY - from.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            from = null;
            go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u'));
        }, { passive: true });
        for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => { from = null; });
        document.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => go(b.dataset.dir)));
        $('sk-undo').addEventListener('click', back);
        $('sk-new').addEventListener('click', again);
        $('sk-next').addEventListener('click', next);
        window.addEventListener('vb-lang', () => { paint(); list(); });
        const n = Number.isInteger(saved.at) && LEVELS[saved.at] && isOpen(best, saved.at) ? saved.at : 0;
        load(n, saved.log);
    });
})(typeof window !== 'undefined' ? window : globalThis);
