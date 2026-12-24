// js/nonogramma.js — the nonograms of the day (5x5 and 10x10). The rules (no DOM) are at the top and can be tested from Node; the page is below.
// The picture comes from the date, the same for everybody. A picture is kept only if solve() finishes it line by line: no guess, so one solution.
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const makeRng = (node ? require('./parola-logic.js') : root.ParolaLogic).makeRng;

    /** The lengths of the filled runs of a line (a bit mask of n cells, bit 0 = the first one); an empty line is [0]. */
    function runs(mask, n) {
        const out = []; let k = 0;
        for (let i = 0; i <= n; i++) if (mask >> i & 1) k++; else if (k) { out.push(k); k = 0; }
        return out.length ? out : [0];
    }
    /** Rows and columns of a picture (one mask per row): { rows: [[..]], cols: [[..]] }. */
    function clues(rows) {
        const n = rows.length;
        const cols = rows.map((_, x) => rows.reduce((m, r, y) => m | (r >> x & 1) << y, 0));
        return { rows: rows.map((r) => runs(r, n)), cols: cols.map((c) => runs(c, n)) };
    }
    const tables = {};
    /** All the lines of n cells, by their numbers: {"1,3": [masks]}. */
    function lines(n) {
        if (!tables[n]) { const t = tables[n] = {}; for (let m = 0; m < 1 << n; m++) (t[runs(m, n)] ||= []).push(m); }
        return tables[n];
    }
    /** The picture (one mask per row), found only with steps that are certain in one line; null when a guess would be needed. */
    function solve(c) {
        const n = c.rows.length, full = (1 << n) - 1, yes = Array(n).fill(0), no = Array(n).fill(0), t = lines(n);
        for (let moved = true; moved;) {
            moved = false;
            for (const side of ['rows', 'cols']) for (let i = 0; i < n; i++) {
                const get = (a) => (side === 'rows' ? a[i] : a.reduce((m, r, y) => m | (r >> i & 1) << y, 0));
                const on = get(yes), off = get(no), fits = (t[c[side][i]] || []).filter((m) => (m & on) === on && !(m & off));
                if (!fits.length) return null;
                const sure = fits.reduce((a, b) => a & b), never = full & ~fits.reduce((a, b) => a | b);
                if (sure === on && never === off) continue;
                moved = true;
                for (let k = 0; k < n; k++) { const y = side === 'rows' ? i : k, bit = 1 << (side === 'rows' ? k : i); if (sure >> k & 1) yes[y] |= bit; if (never >> k & 1) no[y] |= bit; }
            }
        }
        return yes.every((r, y) => (r | no[y]) === full) ? yes : null;
    }
    /** A picture of n x n cells: blots grown from noise, no empty row or column. The same rng gives the same picture. */
    function generate(n, rng) {
        for (;;) {
            let a = Array.from({ length: n }, () => Array.from({ length: n }, () => +(rng() < 0.56)));
            if (n > 5) {   // each cell looks at its neighbours, so the cells gather in shapes; then the left half is mirrored, like a creature
                a = a.map((r, y) => r.map((v, x) => { let s = v; for (const [dy, dx] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) s += (a[y + dy] || [])[x + dx] || 0; return +(s + rng() > 3); }));
                a = a.map((r) => r.map((v, x) => (x < n / 2 ? v : r[n - 1 - x])));
            }
            const rows = a.map((r) => r.reduce((m, v, x) => m | v << x, 0)), c = clues(rows), size = a.flat().reduce((s, v) => s + v, 0);
            if (size < n * n * 0.42 || size > n * n * 0.72 || [...c.rows, ...c.cols].some((x) => x[0] === 0)) continue;
            if (solve(c)) return rows;
        }
    }
    const daily = (day, n) => generate(n, makeRng(day * 100 + n));

    const api = { runs, clues, solve, generate, daily };
    if (node) { module.exports = api; return; }
    root.Nonogramma = api;

    VBI18N.add('it', {
        title: 'Nonogramma del giorno — Talvera · vector-box', desc: 'Due nonogrammi nuovi ogni giorno, uguali per tutti: uno facile 5×5 e uno 10×10. Si risolvono ragionando, anche senza internet. Nessun account.',
        back: '← Giochi', h1: 'Nonogramma', pause: 'Pausa', time: 'Tempo', size: 'Grandezza', easy: '5×5 facile', big: '10×10', board: 'Griglia del nonogramma',
        tool: 'Cosa scrive il dito', fill: '■ Riempi', cross: '× Croce', check: 'Controlla', clear: 'Svuota',
        help: 'I numeri dicono quanto sono lunghi i gruppi di caselle piene in quella riga o colonna, in ordine. Tocca o trascina per riempire; tocco lungo, clic destro o il pulsante Croce per segnare le caselle vuote. Tastiera: frecce, Spazio riempie, X mette la croce, P per la pausa.',
        c_cell: 'riga {r} ({rc}), colonna {c} ({cc}): {v}', c_0: 'vuota', c_1: 'piena', c_2: 'croce',
        won: 'Finito in {t}!', wrong_n: 'Caselle sbagliate: {n}. Sono segnate in rosso.', wrong_0: 'Fin qui è tutto giusto.', sure: 'Cancelli tutto quello che hai segnato?', sh_name: 'Nonogramma',
    });
    VBI18N.add('en', {
        c_cell: 'row {r} ({rc}), column {c} ({cc}): {v}', c_0: 'empty', c_1: 'filled', c_2: 'cross',
        won: 'Finished in {t}!', wrong_n: 'Wrong cells: {n}. They are marked in red.', wrong_0: 'All correct so far.', sure: 'Clear everything you marked?', sh_name: 'Nonogram',
    });

    // ------------------------------ the page ------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const board = $('no-board');
        if (!board) return;
        const T = (k, v) => VBLang.t(k, v), G = window.Giorno, SAVE = 'vb_nonogramma', LONG_MS = 420;
        const time = G.timer($('no-time'), $('no-pause'), board);
        let n = 5, g = null, day = 0, cur = 0, tool = 1, marked = new Set(), msg = null, cells = [], heads = { rows: [], cols: [] };   // a cell: 0 empty, 1 filled, 2 cross

        const say = (key, vars) => { msg = key ? [key, vars] : null; $('no-msg').textContent = key ? T(key, vars) : ''; };
        const save = () => G.store(SAVE, { ...G.load(SAVE), [n]: { day, vals: g.vals.join(''), ms: time.ms() }, last: n });
        const mask = (side, i) => { let m = 0; for (let k = 0; k < n; k++) if (g.vals[side === 'rows' ? i * n + k : k * n + i] === 1) m |= 1 << k; return m; };
        const isFull = (c) => !!(g.rows[Math.floor(c / n)] >> (c % n) & 1);

        function build() {
            const el = (cls) => { const e = document.createElement('div'); e.className = cls; board.append(e); return e; };
            board.replaceChildren(); board.style.setProperty('--n', n); cells = []; heads = { rows: [], cols: [] };
            el('no-corner');
            const head = (side, i) => { const e = el('no-' + side); e.setAttribute('aria-hidden', 'true'); e.append(...g.clues[side][i].map((x) => { const s = document.createElement('span'); s.textContent = x; return s; })); heads[side].push(e); };
            for (let x = 0; x < n; x++) head('cols', x);
            for (let c = 0; c < n * n; c++) {
                if (c % n === 0) head('rows', c / n);
                const b = document.createElement('button'); b.type = 'button'; b.dataset.c = String(c); board.append(b); cells.push(b);
            }
        }
        function paint() {
            cells.forEach((b, c) => {
                const v = g.vals[c], x = c % n, y = Math.floor(c / n);
                b.className = 'no-cell' + (v === 1 ? ' on' : v === 2 && !g.done ? ' x' : '') + (marked.has(c) ? ' wrong' : '') + (x % 5 === 4 && x < n - 1 ? ' r' : '') + (y % 5 === 4 && y < n - 1 ? ' b' : '');
                b.tabIndex = c === cur ? 0 : -1;
                b.setAttribute('aria-label', T('c_cell', { r: y + 1, rc: g.clues.rows[y].join(' '), c: x + 1, cc: g.clues.cols[x].join(' '), v: T('c_' + v) }));
            });
            for (const side of ['rows', 'cols']) heads[side].forEach((e, i) => e.classList.toggle('ok', String(runs(mask(side, i), n)) === String(g.clues[side][i])));   // a finished line steps back
            document.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.tool === tool)));
            $('no-check').disabled = $('no-clear').disabled = g.done;
        }
        const play = () => !g.done && !time.paused;
        function set(c, v) { time.go(); g.vals[c] = v; marked.delete(c); if (msg) say(null); }
        function after() {
            if (g.rows.every((r, y) => mask('rows', y) === r)) { g.done = true; time.stop(); G.win('nonogramma', day); finished(); VBFx.play('win'); }
            save(); paint();
        }
        function finished() {
            say('won', { t: G.timeText(time.ms()) }); VBFx.end(null);
            G.share(() => G.shareText(T('sh_name') + ' ' + n + '×' + n, day, G.timeText(time.ms()), 'nonogramma'));
        }
        function start(size) {
            VBFx.endClear(); marked.clear(); say(null); stroke = null;
            n = size === 10 ? 10 : 5; day = G.today(); cur = 0;
            const rows = daily(day, n), old = G.load(SAVE)[n];
            g = { rows, clues: clues(rows), vals: Array(n * n).fill(0), done: false };
            const same = old && old.day === day && typeof old.vals === 'string' && old.vals.length === n * n && /^[012]+$/.test(old.vals);
            if (same) g.vals = [...old.vals].map(Number);
            time.reset(same ? old.ms : 0);
            g.done = g.rows.every((r, y) => mask('rows', y) === r);
            document.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.size === n)));
            build(); save(); paint();
            if (g.done) finished();
        }

        // One stroke of the finger or the mouse: the first cell decides (write or erase), the next ones follow only if they were like the first.
        let stroke = null;
        const cellAt = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY); return b && b.dataset.c !== undefined && board.contains(b) ? +b.dataset.c : -1; };
        board.addEventListener('contextmenu', (e) => e.preventDefault());
        board.addEventListener('pointerdown', (e) => {
            const c = cellAt(e);
            if (c < 0 || !play() || stroke) return;
            e.preventDefault(); cur = c; cells[c].focus({ preventScroll: true });
            const from = g.vals[c], put = e.button === 2 ? 2 : tool;
            stroke = { id: e.pointerId, from, to: from === put ? 0 : put, last: c };
            if (e.pointerType !== 'mouse' && put === 1) stroke.timer = setTimeout(() => { stroke.to = from === 2 ? 0 : 2; set(c, stroke.to); VBFx.vibrate(20); paint(); }, LONG_MS);
            set(c, stroke.to); VBFx.play('click'); paint();
        });
        window.addEventListener('pointermove', (e) => {
            if (!stroke || e.pointerId !== stroke.id) return;
            const c = cellAt(e);
            if (c < 0 || c === stroke.last) return;
            clearTimeout(stroke.timer); stroke.last = cur = c;
            if (g.vals[c] === stroke.from) { set(c, stroke.to); paint(); }
        });
        const lift = (e) => { if (stroke && e.pointerId === stroke.id) { clearTimeout(stroke.timer); stroke = null; if (!g.done) after(); } };
        window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift);
        const act = (c, v) => { if (play()) { set(c, g.vals[c] === v ? 0 : v); VBFx.play('click'); after(); } };
        board.addEventListener('click', (e) => { const b = e.target.closest('.no-cell'); if (b && e.detail === 0) { cur = +b.dataset.c; act(cur, tool); } });   // a screen reader's click: no pointer behind it
        board.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const x = cur % n, y = Math.floor(cur / n), to = { ArrowLeft: [x - 1, y], ArrowRight: [x + 1, y], ArrowUp: [x, y - 1], ArrowDown: [x, y + 1] }[e.key];
            if (to) { e.preventDefault(); if (to.every((k) => k >= 0 && k < n)) { cur = to[1] * n + to[0]; paint(); cells[cur].focus({ preventScroll: true }); } }
            else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); act(cur, 1); }
            else if (e.key === 'x' || e.key === 'X') { e.preventDefault(); act(cur, 2); }
        });
        document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => { tool = +b.dataset.tool; paint(); }));
        document.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { save(); start(+b.dataset.size); }));
        $('no-check').addEventListener('click', () => {
            if (!play()) return;
            marked = new Set(g.vals.map((v, c) => ((v === 1 && !isFull(c)) || (v === 2 && isFull(c)) ? c : -1)).filter((c) => c >= 0));
            say(marked.size ? 'wrong_n' : 'wrong_0', { n: marked.size }); VBFx.play(marked.size ? 'bad' : 'good'); paint();
        });
        $('no-clear').addEventListener('click', () => { if (play() && g.vals.some(Boolean) && confirm(T('sure'))) { g.vals.fill(0); marked.clear(); say(null); save(); paint(); } });
        window.addEventListener('vb-lang', () => { if (msg) say(...msg); paint(); });
        window.addEventListener('pagehide', save);
        G.onNewDay(() => day, () => start(n));
        start(G.load(SAVE).last);
    });
})(typeof window !== 'undefined' ? window : globalThis);
