// js/sudoku.js — Sudoku. The rules (no DOM) are at the top and can be tested from Node; the page is below.
// Every puzzle has one solution and can be solved by reasoning: the generator keeps only grids that logic() finishes without guessing.
// The three puzzles of the day come from the date in Rome (js/giorno.js), so everybody gets the same ones and nothing is asked of the server.
(function (root) {
    'use strict';

    const LEVELS = { easy: { givens: 40, logic: 1 }, medium: { givens: 31, logic: 1 }, hard: { givens: 26, logic: 2 } };
    const ALL = 0x1ff;   // nine bits: the digits a cell can still hold

    function makeRng(seed) {
        let a = seed >>> 0;
        return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    const shuffle = (list, rng) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };

    // the 27 groups (rows, columns, boxes), the groups of each cell and the 20 cells that see it
    const UNITS = [];
    for (let i = 0; i < 9; i++) {
        UNITS.push([...Array(9).keys()].map((k) => i * 9 + k));
        UNITS.push([...Array(9).keys()].map((k) => k * 9 + i));
        UNITS.push([...Array(9).keys()].map((k) => (Math.floor(i / 3) * 3 + Math.floor(k / 3)) * 9 + (i % 3) * 3 + k % 3));
    }
    const PEERS = [...Array(81).keys()].map((c) => [...new Set(UNITS.filter((u) => u.includes(c)).flat())].filter((x) => x !== c));

    const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
    const digit = (m) => 32 - Math.clz32(m);          // the digit of a mask with one bit
    const candidates = (g, c) => PEERS[c].reduce((m, p) => (g[p] ? m & ~(1 << (g[p] - 1)) : m), ALL);

    /** Counts the solutions, stopping at `max`. With `rng` the digits are tried in random order; `out` receives the first solution. */
    function solve(grid, max, rng, out) {
        const g = Array.from(grid);
        let found = 0;
        const step = () => {
            let best = -1, mask = 0, few = 10;
            for (let c = 0; c < 81 && few > 1; c++) if (!g[c]) { const m = candidates(g, c), n = bits(m); if (n < few) { few = n; best = c; mask = m; } }
            if (best < 0) { if (!found && out) out.push(...g); found++; return found >= max; }
            const digits = []; for (let m = mask; m; m &= m - 1) digits.push(digit(m & -m));
            if (rng) shuffle(digits, rng);
            for (const d of digits) { g[best] = d; if (step()) return true; }
            g[best] = 0;
            return false;
        };
        step();
        return found;
    }

    /**
     * Solves the way a person does. Returns the hardest step needed: 1 = only "this cell has one digit left" and "this digit has one place left",
     * 2 = also pairs and digits locked in a line or a box, 0 = it would take a guess.
     */
    function logic(grid) {
        const g = Array.from(grid), can = g.map((v, c) => (v ? 0 : candidates(g, c)));
        let left = g.filter((v) => !v).length, level = 1;
        const put = (c, bit) => { g[c] = digit(bit); can[c] = 0; left--; PEERS[c].forEach((p) => { can[p] &= ~bit; }); };
        const singles = () => {
            for (let c = 0; c < 81; c++) if (can[c] && bits(can[c]) === 1) { put(c, can[c]); return true; }
            for (const u of UNITS) for (let bit = 1; bit < ALL; bit <<= 1) { const at = u.filter((c) => can[c] & bit); if (at.length === 1) { put(at[0], bit); return true; } }
            return false;
        };
        const drop = (cells, mask) => { let any = false; cells.forEach((c) => { if (can[c] & mask) { can[c] &= ~mask; any = true; } }); return any; };
        const harder = () => {
            for (const u of UNITS) {
                for (let bit = 1; bit < ALL; bit <<= 1) {   // every place of a digit in this group is also inside another group: nowhere else in that one
                    const at = u.filter((c) => can[c] & bit);
                    if (at.length < 2 || at.length > 3) continue;
                    for (const o of UNITS) if (o !== u && at.every((c) => o.includes(c)) && drop(o.filter((c) => !at.includes(c)), bit)) return true;
                }
                const open = u.filter((c) => can[c]);
                for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
                    const a = open[i], b = open[j], rest = open.filter((c) => c !== a && c !== b);
                    if (can[a] === can[b] && bits(can[a]) === 2 && drop(rest, can[a])) return true;                 // two cells with the same two digits
                    const only = (can[a] & can[b]) & ~rest.reduce((m, c) => m | can[c], 0);
                    if (bits(only) === 2 && drop([a, b], ALL & ~only)) return true;                                   // two digits with the same two cells
                }
            }
            return false;
        };
        while (left) { if (singles()) continue; if (!harder()) return 0; level = 2; }
        return level;
    }

    /** A puzzle of a level: { puzzle, solution } (81 digits, 0 = empty). The same rng gives the same puzzle. */
    function generate(level, rng) {
        const want = LEVELS[level];
        for (let tries = 0; ; tries++) {
            const solution = []; solve(Array(81).fill(0), 1, rng, solution);
            const p = solution.slice();
            let givens = 81;
            for (const c of shuffle([...Array(41).keys()], rng)) {      // cells go two by two, mirrored through the centre
                const o = 80 - c, n = c === o ? 1 : 2;
                if (givens - n < want.givens) continue;
                const a = p[c], b = p[o]; p[c] = p[o] = 0;
                const l = logic(p);                                     // solved by logic = one solution only
                if (l && l <= want.logic) givens -= n; else { p[c] = a; p[o] = b; }
            }
            // hard must need more than single steps; after many tries a slightly easier one is better than a page that hangs
            if (logic(p) === want.logic && (givens <= want.givens + 3 || tries > 6) || tries > 40) return { puzzle: p, solution };
        }
    }

    const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);   // the page gives it the date in Rome
    const daily = (day, level) => generate(level, makeRng(day * 10 + Object.keys(LEVELS).indexOf(level)));

    /** Cells that break the rule: the same digit twice in a row, a column or a box. */
    const conflicts = (g) => new Set([...Array(81).keys()].filter((c) => g[c] && PEERS[c].some((p) => g[p] === g[c])));
    const clockText = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : String(Math.floor(s / 60))) + ':' + String(s % 60).padStart(2, '0'); };

    const api = { LEVELS, UNITS, PEERS, makeRng, solve, logic, generate, daily, dayNumber, conflicts, clockText };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Sudoku = api;

    VBI18N.add('it', {
        title: 'Sudoku — Talvera · vector-box', desc: 'Sudoku gratis nel browser: tre schemi nuovi al giorno e partite infinite, appunti, aiuti, tastiera e record. Si risolve sempre ragionando. Nessun account.',
        back: '← Giochi', h1: 'Sudoku', new_game: 'Nuova', mode: 'Schema', daily: 'Del giorno', free: 'Libero', level: 'Livello', easy: 'Facile', medium: 'Medio', hard: 'Difficile',
        time: 'Tempo', best: 'Record', sh_hints: 'aiuti: {n}', board: 'Griglia del sudoku', keys: 'Numeri', notes: 'Appunti', erase: 'Cancella', undo: 'Annulla', check: 'Controlla', hint: 'Aiuto',
        help: 'Ogni riga, ogni colonna e ogni riquadro 3×3 contiene i numeri da 1 a 9, una volta sola. Tocca una casella, poi un numero. Tastiera: frecce, 1-9, N appunti, Canc cancella, U annulla, H aiuto, P per la pausa.',
        c_cell: 'riga {r}, colonna {c}: {v}', c_empty: 'vuota', c_given: '{v}, dato', c_notes: 'appunti {v}', c_wrong: '{v}, in conflitto', c_left: '{d}, ne mancano {n}',
        won: 'Risolto in {t}!', won_hints: 'Risolto in {t}. Aiuti usati: {n}, quindi non conta per il record.', wrong_n: 'Numeri sbagliati: {n}. Sono segnati in rosso.', wrong_0: 'Fin qui è tutto giusto.',
        full: 'La griglia è piena, ma qualcosa non torna.', sure: 'Lasci questo schema e ne inizi uno nuovo?',
    });
    VBI18N.add('en', {
        c_cell: 'row {r}, column {c}: {v}', c_empty: 'empty', c_given: '{v}, given', c_notes: 'notes {v}', c_wrong: '{v}, clashes', c_left: '{d}, {n} left',
        won: 'Solved in {t}!', won_hints: 'Solved in {t}. Hints used: {n}, so it does not count as a best time.', wrong_n: 'Wrong numbers: {n}. They are marked in red.', wrong_0: 'All correct so far.',
        sh_hints: 'hints: {n}', easy: 'Easy', medium: 'Medium', hard: 'Hard', full: 'The grid is full, but something is wrong.', sure: 'Leave this puzzle and start a new one?',
    });

    // ------------------------------ the page ------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const board = $('su-board');
        if (!board) return;
        const T = (k, v) => VBLang.t(k, v), G = window.Giorno, today = () => dayNumber(G.romeDate());
        const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } };
        const store = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private mode */ } };
        const SAVE = 'vb_sudoku', BEST = 'vb_sudoku_best';
        const saved = load(SAVE), best = load(BEST);   // saved: one game for each mode and level
        const clock = VBFx.clock();
        let mode = 'daily', level = 'easy', g = null, cur = 40, notesOn = false, marked = new Set(), base = 0, timer = null, msg = null, pz;

        const slot = () => mode + '-' + level;
        const elapsed = () => base + clock.elapsed();
        const say = (key, vars) => { msg = key ? [key, vars] : null; $('su-msg').textContent = key ? T(key, vars) : ''; if (key) $('su-msg').scrollIntoView({ block: 'nearest' }); };
        // only what this page changed: the other games may have gone on in another tab
        const keep = (...keys) => store(SAVE, { ...load(SAVE), ...Object.fromEntries(keys.map((k) => [k, saved[k]])) });
        const save = () => { saved[slot()] = { seed: g.seed, vals: g.vals.join(''), notes: g.notes, ms: elapsed(), hints: g.hints, done: g.done }; keep(slot()); };

        const cells = [...Array(81).keys()].map((c) => {
            const b = document.createElement('button');
            b.type = 'button'; b.dataset.c = String(c); b.className = 'su-cell';
            board.append(b);
            return b;
        });
        const pad = [...Array(9).keys()].map((i) => {
            const b = document.createElement('button'), n = document.createElement('small');
            b.type = 'button'; b.append(String(i + 1), n);
            b.addEventListener('click', () => type(i + 1));
            $('su-pad').append(b);
            return b;
        });

        function paint() {
            const bad = conflicts(g.vals), v = g.vals[cur];
            cells.forEach((el, c) => {
                const val = g.vals[c], fixed = !!g.puzzle[c], wrong = bad.has(c) || marked.has(c);
                el.className = 'su-cell' + (fixed ? ' given' : '') + (wrong ? ' wrong' : '') + (c === cur ? ' cur' : PEERS[cur].includes(c) ? ' near' : '') + (v && val === v && c !== cur ? ' same' : '');
                el.tabIndex = c === cur ? 0 : -1;
                el.replaceChildren();
                if (val) el.textContent = String(val);
                else if (g.notes[c]) for (let d = 1; d <= 9; d++) { const s = document.createElement('span'); s.textContent = g.notes[c] & (1 << (d - 1)) ? String(d) : ''; el.append(s); }
                const what = val ? (wrong ? T('c_wrong', { v: val }) : fixed ? T('c_given', { v: val }) : String(val))
                    : g.notes[c] ? T('c_notes', { v: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => g.notes[c] & (1 << (d - 1))).join(' ') }) : T('c_empty');
                el.setAttribute('aria-label', T('c_cell', { r: Math.floor(c / 9) + 1, c: c % 9 + 1, v: what }));
            });
            pad.forEach((b, i) => {
                const left = Math.max(0, 9 - g.vals.filter((x) => x === i + 1).length);
                b.lastChild.textContent = left || '✓'; b.classList.toggle('all', !left); b.setAttribute('aria-label', T('c_left', { d: i + 1, n: left }));
            });
            $('su-notes').setAttribute('aria-pressed', String(notesOn));
            $('su-undo').disabled = !g.past.length || g.done;
            for (const id of ['su-erase', 'su-check', 'su-hint']) $(id).disabled = g.done;
            head();
        }
        function head() {
            $('su-time').textContent = clockText(elapsed());
            $('su-best').textContent = best[level] ? clockText(best[level]) : '—';
        }

        function go(c, focus) { cur = c; paint(); if (focus) cells[c].focus({ preventScroll: true }); }
        const play = () => !g.done && !pz.paused;
        const remember = () => { g.past.push([g.vals.slice(), g.notes.slice()]); if (g.past.length > 200) g.past.shift(); marked.clear(); say(null); if (clock.state === 'idle') { clock.start(); timer = setInterval(head, 500); } };

        function put(c, d) {
            g.vals[c] = d; g.notes[c] = 0;
            PEERS[c].forEach((p) => { g.notes[p] &= ~(1 << (d - 1)); });   // the notes around it follow
        }
        function type(d) {
            if (!play() || g.puzzle[cur]) return;
            if (notesOn) { if (g.vals[cur]) return; remember(); g.notes[cur] ^= 1 << (d - 1); }
            else if (g.vals[cur] === d) { erase(); return; }
            else { remember(); put(cur, d); }
            VBFx.play('click'); after();
        }
        function erase() { if (play() && !g.puzzle[cur] && (g.vals[cur] || g.notes[cur])) { remember(); g.vals[cur] = 0; g.notes[cur] = 0; after(); } }
        function undo() { if (!play() || !g.past.length) return; [g.vals, g.notes] = g.past.pop(); marked.clear(); say(null); save(); paint(); }
        function check() {
            if (!play()) return;
            marked = new Set(g.vals.map((v, c) => (v && v !== g.solution[c] ? c : -1)).filter((c) => c >= 0));
            say(marked.size ? 'wrong_n' : 'wrong_0', { n: marked.size }); VBFx.play(marked.size ? 'bad' : 'good'); paint();
        }
        /** Fills the chosen cell, or the first empty one if that cell is already right. */
        function hint() {
            if (!play()) return;
            const c = g.vals[cur] !== g.solution[cur] ? cur : g.vals.findIndex((v, i) => v !== g.solution[i]);
            if (c < 0) return;
            remember(); g.hints++; put(c, g.solution[c]); g.past = []; cur = c; after();   // a hint cannot be undone: it would come back for free
        }
        function after() {
            if (g.vals.every((v, c) => v === g.solution[c])) {
                g.done = true; clearInterval(timer); clock.stop();
                const ms = elapsed();
                if (!g.hints && (!best[level] || ms < best[level])) { best[level] = ms; store(BEST, best); }
                if (mode === 'daily') G.win('sudoku', puzzleDay());   // the day of the puzzle, also when it is finished after midnight
                finished(); VBFx.play('win');
            } else if (g.vals.every(Boolean)) say('full');
            save(); paint();
        }
        const puzzleDay = () => g.seed - today() + G.today();   // Giorno counts from 2026-01-01, the seeds from 1970
        function finished() {
            say(g.hints ? 'won_hints' : 'won', { t: clockText(elapsed()), n: g.hints });
            VBFx.end($('su-new'), false);
            if (mode === 'daily') G.share(() => G.shareText('Sudoku ' + T(level).toLowerCase(), puzzleDay(), clockText(elapsed()) + (g.hints ? ' (' + T('sh_hints', { n: g.hints }) + ')' : ''), 'sudoku'));
            $('ar-end').scrollIntoView({ block: 'nearest' });
        }

        function start(m, lv, fresh) {
            mode = m; level = lv;
            VBFx.endClear(); clearInterval(timer); clock.reset(); marked.clear(); say(null); pz.reset();
            const day = today(), old = saved[slot()] = load(SAVE)[slot()];
            const same = !fresh && old && Number.isInteger(old.seed) && (mode === 'free' || old.seed === day);
            const seed = mode === 'daily' ? day : same ? old.seed : Math.floor(Math.random() * 2147483647);
            g = { seed, ...(mode === 'daily' ? daily(seed, level) : generate(level, makeRng(seed))), notes: Array(81).fill(0), past: [], hints: 0, done: false };
            g.vals = g.puzzle.slice(); base = 0;
            // a saved game counts only if it fits this puzzle (the givens in their place)
            if (same && /^\d{81}$/.test(old.vals) && g.puzzle.every((v, c) => !v || v === +old.vals[c]) && Array.isArray(old.notes) && old.notes.length === 81) {
                g.vals = [...old.vals].map(Number); g.notes = old.notes.map((n) => n & ALL); g.hints = old.hints | 0; base = Math.max(0, +old.ms || 0);
                g.done = g.vals.every((v, c) => v === g.solution[c]);
            }
            cur = Math.max(0, g.vals.indexOf(0));
            document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
            document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
            save(); saved.last = [mode, level]; keep('last');
            if (g.done) finished();
            paint();
        }

        board.addEventListener('click', (e) => { const b = e.target.closest('.su-cell'); if (b && !pz.paused) go(+b.dataset.c, true); });
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || pz.paused) { if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); } return; }
            const inBoard = board.contains(e.target), k = e.key.toLowerCase();
            const x = cur % 9, y = Math.floor(cur / 9);
            const to = { arrowleft: [x - 1, y], arrowright: [x + 1, y], arrowup: [x, y - 1], arrowdown: [x, y + 1] }[k];
            if (to && (inBoard || e.target === document.body || e.target.closest('#su-pad, .su-tools'))) { e.preventDefault(); if (to.every((n) => n >= 0 && n < 9)) go(to[1] * 9 + to[0], true); }
            else if (/^[1-9]$/.test(k)) { e.preventDefault(); type(+k); }
            else if (k === 'backspace' || k === 'delete' || k === '0') { e.preventDefault(); erase(); }
            else if (k === 'n') { notesOn = !notesOn; paint(); }
            else if (k === 'u') undo();
            else if (k === 'h') hint();
        });
        $('su-notes').addEventListener('click', () => { notesOn = !notesOn; paint(); });
        $('su-erase').addEventListener('click', erase);
        $('su-undo').addEventListener('click', undo);
        $('su-check').addEventListener('click', check);
        $('su-hint').addEventListener('click', hint);
        $('su-new').addEventListener('click', () => {
            const begun = mode === 'free' && !g.done && g.vals.some((v, c) => v !== g.puzzle[c]);
            if (!begun || confirm(T('sure'))) start('free', level, mode === 'free' || !!(saved['free-' + level] || {}).done);
        });
        document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { save(); start(b.dataset.mode, level); }));
        document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { save(); start(mode, b.dataset.level); }));
        window.addEventListener('vb-lang', () => { if (msg) say(...msg); paint(); });
        window.addEventListener('pagehide', () => { if (g) save(); });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'daily' && g.seed !== today()) start(mode, level); });   // left open over midnight
        pz = VBFx.bindPause({ button: $('su-pause'), cover: board, can: () => clock.state === 'run',
            onPause: () => { clock.pause(); clearInterval(timer); save(); head(); },
            onResume: () => { clock.resume(); timer = setInterval(head, 500); head(); } });
        const last = Array.isArray(saved.last) ? saved.last : [];
        start(last[0] === 'free' ? 'free' : 'daily', last[1] in LEVELS ? last[1] : 'easy');
    });
})(typeof window !== 'undefined' ? window : globalThis);
