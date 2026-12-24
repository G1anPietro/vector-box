// js/tetris.js — Tetris. The rules (no DOM) are at the top and can be tested from Node; the page is below.
(function (root) {
    'use strict';
    const W = 10, H = 20;
    // each piece: the cells of its box in the spawn orientation, and the box size (rotation turns the cells inside the box)
    const PIECES = {
        I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]], color: 1 },
        O: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], color: 2 },
        T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]], color: 3 },
        S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]], color: 4 },
        Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]], color: 5 },
        J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: 6 },
        L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]], color: 7 },
    };
    const TYPES = Object.keys(PIECES);
    const LINE_POINTS = [0, 100, 300, 500, 800];

    function makeRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

    /** 7-bag: every piece once, in random order, before any repeats. */
    function draw(g) {
        if (!g.bag.length) {
            g.bag = TYPES.slice();
            for (let i = g.bag.length - 1; i > 0; i--) { const j = Math.floor(g.rng() * (i + 1)); [g.bag[i], g.bag[j]] = [g.bag[j], g.bag[i]]; }
        }
        return g.bag.pop();
    }

    const rotCells = (cells, size, turns) => {
        let c = cells;
        for (let t = ((turns % 4) + 4) % 4; t > 0; t--) c = c.map(([x, y]) => [size - 1 - y, x]);
        return c;
    };
    /** Absolute board cells [[x, y], ...] of a piece {type, rot, x, y}. */
    const cellsOf = (p) => rotCells(PIECES[p.type].cells, PIECES[p.type].size, p.rot).map(([x, y]) => [p.x + x, p.y + y]);
    const fits = (board, p) => cellsOf(p).every(([x, y]) => x >= 0 && x < W && y < H && (y < 0 || !board[y][x]));

    function spawn(g, forced) {
        const type = forced || g.next || draw(g);
        if (!forced) g.next = draw(g);
        g.cur = { type, rot: 0, x: Math.floor((W - PIECES[type].size) / 2), y: type === 'I' ? -1 : 0 };
        if (!fits(g.board, g.cur)) { g.status = 'over'; }
    }

    function newGame(rng) {
        const g = { board: Array.from({ length: H }, () => new Array(W).fill(0)), rng: rng || Math.random, bag: [], next: null, cur: null, hold: null, canHold: true, score: 0, lines: 0, level: 1, status: 'play' };
        spawn(g);
        return g;
    }

    function move(g, dx) {
        if (g.status !== 'play') return false;
        const p = { ...g.cur, x: g.cur.x + dx };
        if (!fits(g.board, p)) return false;
        g.cur = p; return true;
    }

    /** Rotates (dir +1 clockwise, -1 the other way) trying small sideways kicks so a piece can turn next to a wall. */
    function rotate(g, dir) {
        if (g.status !== 'play') return false;
        if (g.cur.type === 'O') return true;
        const rot = g.cur.rot + dir;
        for (const kick of [0, -1, 1, -2, 2]) {
            const p = { ...g.cur, rot, x: g.cur.x + kick };
            if (fits(g.board, p)) { g.cur = p; return true; }
        }
        return false;
    }

    function clearLines(g) {
        const keep = g.board.filter((row) => row.some((c) => !c));
        const n = H - keep.length;
        if (n) g.board = [...Array.from({ length: n }, () => new Array(W).fill(0)), ...keep];
        return n;
    }

    /** Fixes the piece on the board, clears lines, scores, brings the next piece. Returns the number of lines cleared. */
    function lock(g) {
        for (const [x, y] of cellsOf(g.cur)) { if (y < 0) { g.status = 'over'; return 0; } g.board[y][x] = PIECES[g.cur.type].color; }
        const n = clearLines(g);
        g.lines += n;
        g.score += LINE_POINTS[n] * g.level;
        g.level = 1 + Math.floor(g.lines / 10);
        g.canHold = true;
        spawn(g);
        return n;
    }

    /** One step down (gravity or soft drop). Returns 'moved' | 'locked'. A soft drop is worth a point per row. */
    function down(g, soft) {
        if (g.status !== 'play') return 'locked';
        const p = { ...g.cur, y: g.cur.y + 1 };
        if (fits(g.board, p)) { g.cur = p; if (soft) g.score += 1; return 'moved'; }
        lock(g);
        return 'locked';
    }

    /** Swaps the falling piece with the held one (the first time: takes the next piece). Only one hold per piece drop. */
    function hold(g) {
        if (g.status !== 'play' || !g.canHold) return false;
        const old = g.cur.type;
        if (g.hold) spawn(g, g.hold); else spawn(g);
        g.hold = old; g.canHold = false;
        return true;
    }

    const ghostY = (g) => { let p = { ...g.cur }; while (fits(g.board, { ...p, y: p.y + 1 })) p.y++; return p.y; };

    function hardDrop(g) {
        if (g.status !== 'play') return 0;
        const y = ghostY(g), rows = y - g.cur.y;
        g.cur = { ...g.cur, y };
        g.score += rows * 2;
        lock(g);
        return rows;
    }

    /** Milliseconds per gravity step at a level. */
    const speed = (level) => Math.max(90, 800 - (level - 1) * 70);

    const api = { W, H, PIECES, TYPES, makeRng, newGame, cellsOf, fits, move, rotate, down, hold, hardDrop, ghostY, lock, speed, rotCells };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Tetris = api;
    VBI18N.add('it', {
        title: 'Tetris — Talvera · vector-box', desc: 'Tetris gratis nel browser: pezzi che cadono, righe da completare, livelli sempre più veloci. Tastiera o tasti sullo schermo, record personale, nessun account.',
        back: '← Giochi', new: 'Nuova', field: 'Campo di gioco', score: 'Punti', lines: 'Righe', level: 'Livello', best: 'Record', next: 'Pezzo successivo', hold: 'Riserva', holdtip: 'Riserva (C o Maiusc)', controls: 'Comandi',
        left: 'Sinistra', rotate: 'Ruota', right: 'Destra', down: 'Giù', drop: 'Caduta veloce',
        help: 'Frecce o W A S D: muovi e ruota (Z e X girano nei due sensi), Spazio per far cadere subito il pezzo, C o Maiusc per mettere il pezzo in riserva (una volta per pezzo), P per la pausa. Completa le righe per fare punti: ogni 10 righe si sale di livello. In pausa se cambi scheda.',
        m_over: 'Fine partita. Premi Nuova per riprovare.', m_start: 'Premi una freccia o un tasto per cominciare.', m_pause: 'In pausa: premi P o il pulsante Riprendi per continuare.', gestures: 'Sul campo: tocca per ruotare, trascina di lato per muovere, trascina in basso per scendere, scorri in basso veloce per la caduta.', pause: 'Pausa', resume: 'Riprendi', paused: 'PAUSA',
    });
    VBI18N.add('en', { hold: 'Hold', holdtip: 'Hold (C or Shift)', gestures: 'On the field: tap to rotate, drag sideways to move, drag down to soft drop, flick down to hard drop.', m_over: 'Game over. Press New to try again.', m_start: 'Press an arrow key or any key to start.', m_pause: 'Paused: press P or the Resume button to continue.', pause: 'Pause', resume: 'Resume', paused: 'PAUSED' });

    // ------------------------------ the page ------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const canvas = $('tt-canvas');
        if (!canvas) return;
        const VS = window.VBScores || { show() {}, submit() {}, begin() {}, reset() {} };   // leaderboard (js/arcade-scores.js)
        const ctx = canvas.getContext('2d'), nctx = $('tt-next').getContext('2d'), hctx = $('tt-hold').getContext('2d');
        const COLORS = ['#14121a', '#4dd0e1', '#f2c66d', '#b388ff', '#9be564', '#ff5e5e', '#4da3ff', '#ffb74d'];
        const KEY = 'vb_tetris_best';
        let g, timer = null, best = 0, running = false, paused = false, began = false, cell = 24;
        try { best = +localStorage.getItem(KEY) || 0; } catch (e) { /* private mode */ }

        let msgKey = null;   // kept as a key so it is redrawn when the language changes
        const say = (k) => { msgKey = k; $('tt-msg').textContent = k ? VBLang.t(k) : ''; };

        function layout() {
            const dpr = window.devicePixelRatio || 1;
            cell = Math.max(14, Math.min(28, Math.floor((window.innerHeight - 330) / H), Math.floor((window.innerWidth - 130) / W)));
            canvas.style.width = cell * W + 'px'; canvas.style.height = cell * H + 'px';
            canvas.width = cell * W * dpr; canvas.height = cell * H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            draw();
        }
        const square = (c, x, y, color, alpha) => { c.globalAlpha = alpha || 1; c.fillStyle = color; c.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2); c.globalAlpha = 1; };
        function mini(c, type, dim) {
            c.fillStyle = COLORS[0]; c.fillRect(0, 0, 80, 60);
            if (!type) return;
            const pc = PIECES[type];
            c.globalAlpha = dim ? 0.4 : 1;
            for (const [x, y] of pc.cells) { c.fillStyle = COLORS[pc.color]; c.fillRect(10 + x * 14, 8 + y * 14, 12, 12); }
            c.globalAlpha = 1;
        }
        function draw() {
            ctx.fillStyle = COLORS[0]; ctx.fillRect(0, 0, cell * W, cell * H);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g.board[y][x]) square(ctx, x, y, COLORS[g.board[y][x]]);
            if (g.cur && g.status === 'play') {
                const gy = ghostY(g), col = COLORS[PIECES[g.cur.type].color];
                for (const [x, y] of cellsOf({ ...g.cur, y: gy })) if (y >= 0) square(ctx, x, y, col, 0.25);
                for (const [x, y] of cellsOf(g.cur)) if (y >= 0) square(ctx, x, y, col);
            }
            if (paused) {   // the board is hidden while paused: no planning a move during a pause
                ctx.fillStyle = 'rgba(20,18,26,0.92)'; ctx.fillRect(0, 0, cell * W, cell * H);
                ctx.fillStyle = '#ece6dc'; ctx.font = 'bold ' + Math.round(cell * 0.9) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(VBLang.t('paused'), cell * W / 2, cell * H / 2);
            }
            mini(nctx, g.next); mini(hctx, g.hold, !g.canHold);
            if (g.score > best) { best = g.score; try { localStorage.setItem(KEY, String(best)); } catch (e) { /* private mode */ } }   // at once: a game left in the middle counts too
            $('tt-score').textContent = String(g.score); $('tt-lines').textContent = String(g.lines); $('tt-level').textContent = String(g.level); $('tt-best').textContent = String(best);
        }
        function tick() {
            down(g, false); fxLines(); draw();
            if (g.status === 'over') return over();
            timer = setTimeout(tick, speed(g.level));
        }
        const fx = (n) => { if (window.VBFx) VBFx.play(n); };   // sounds and vibration: off unless the player switched them on
        let seenLines = 0;
        const fxLines = () => { if (g.lines > seenLines) fx('line'); seenLines = g.lines; };
        function over() {
            fx('lose');
            if (g.score > 0) VS.submit('tetris', '', g.score);
            running = false; clearTimeout(timer);
            draw(); say('m_over'); if (window.VBFx) VBFx.end($('tt-new'), true);
        }
        function begin() { if (!running && g.status === 'play') { running = true; if (!began) { began = true; VS.begin(); } say(null); timer = setTimeout(tick, speed(g.level)); } }
        const paintPause = () => { const b = $('tt-pause'); b.textContent = VBLang.t(paused ? 'resume' : 'pause'); b.setAttribute('aria-pressed', String(paused)); };
        function pause() { if (!running || paused) return; clearTimeout(timer); running = false; paused = true; paintPause(); say('m_pause'); draw(); }
        function resume() { if (!paused) return; paused = false; paintPause(); draw(); begin(); }
        function restart() { if (window.VBFx) VBFx.endClear(); clearTimeout(timer); running = false; began = false; VS.reset(); paused = false; paintPause(); g = newGame(); seenLines = 0; say('m_start'); draw(); }
        function act(fn) { if (g.status !== 'play' || paused) return; begin(); fn(); fxLines(); draw(); if (g.status === 'over') over(); }

        const keys = { ArrowLeft: () => move(g, -1), ArrowRight: () => move(g, 1), ArrowUp: () => rotate(g, 1), ArrowDown: () => down(g, true), ' ': () => hardDrop(g),
                       a: () => move(g, -1), d: () => move(g, 1), w: () => rotate(g, 1), s: () => down(g, true), z: () => rotate(g, -1), c: () => hold(g), Shift: () => hold(g), x: () => rotate(g, 1) };
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'p' || e.key === 'P') { e.preventDefault(); if (!e.repeat) (paused ? resume : pause)(); return; }
            const f = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!f) return; e.preventDefault(); if (e.key === ' ' && e.repeat) return; act(f);   // Space held down drops one piece only
        });
        document.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault(); });   // Firefox presses the focused button when Space comes up
        $('tt-pause').addEventListener('click', (e) => { (paused ? resume : pause)(); e.currentTarget.blur(); });
        document.querySelectorAll('[data-act]').forEach((b) => {
            const f = { left: () => move(g, -1), right: () => move(g, 1), rotate: () => rotate(g, 1), down: () => down(g, true), drop: () => hardDrop(g), hold: () => hold(g) }[b.dataset.act];
            let rep = null;
            const stop = () => { clearInterval(rep); rep = null; };
            b.addEventListener('pointerdown', (e) => { e.preventDefault(); act(f); if (['left', 'right', 'down'].includes(b.dataset.act)) rep = setInterval(() => act(f), 110); });
            b.addEventListener('click', (e) => { if (!e.detail) act(f); });   // Enter on the button, or a screen reader: no pointer
            ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
        });
        // touch on the field: tap rotates, a drag moves one column per cell-width, a fast flick down drops
        let tp = null;
        canvas.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' || tp) return;
            try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ }
            tp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, ax: e.clientX, ay: e.clientY, t: Date.now(), moved: false };
        });
        canvas.addEventListener('pointermove', (e) => {
            if (!tp || e.pointerId !== tp.id) return;
            if (Math.abs(e.clientX - tp.x0) > 8 || Math.abs(e.clientY - tp.y0) > 8) tp.moved = true;
            while (e.clientX - tp.ax >= cell) { tp.ax += cell; act(() => move(g, 1)); }
            while (tp.ax - e.clientX >= cell) { tp.ax -= cell; act(() => move(g, -1)); }
            while (e.clientY - tp.ay >= cell && Math.abs(e.clientY - tp.y0) > Math.abs(e.clientX - tp.x0)) { tp.ay += cell; act(() => down(g, true)); }
        });
        const endTouch = (e) => {
            if (!tp || e.pointerId !== tp.id) return;
            const dy = e.clientY - tp.y0, dx = e.clientX - tp.x0, dt = Date.now() - tp.t, t = tp; tp = null;
            if (e.type === 'pointercancel') return;
            if (!t.moved) act(() => rotate(g, 1));
            else if (dy > cell * 2 && dy > Math.abs(dx) * 2 && dt < 250) act(() => hardDrop(g));
        };
        canvas.addEventListener('pointerup', endTouch); canvas.addEventListener('pointercancel', endTouch);
        $('tt-new').addEventListener('click', restart);
        window.addEventListener('resize', layout);
        document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
        window.addEventListener('vb-lang', () => { say(msgKey); paintPause(); draw(); });
        g = newGame(); layout(); say('m_start'); VS.show('tetris', '');
    });
})(typeof window !== 'undefined' ? window : globalThis);
