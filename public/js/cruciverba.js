// js/cruciverba.js — the 5x5 mini crossword of the day, one in Italian and one in English (assets/cruciverba/<lang>.json, made by
// tools/build-cruciverba.js). The rules (no DOM) are at the top and can be tested from Node; the page is below.
(function (root) {
    'use strict';
    /** The words of a grid (25 letters, # = black): { dir: 'a' across | 'd' down, cells, word }, in the order of their first cell. */
    function words(g) {
        const out = [];
        for (const dir of ['a', 'd']) for (let c = 0; c < 25; c++) {
            const step = dir === 'a' ? 1 : 5, at = dir === 'a' ? c % 5 : Math.floor(c / 5);
            if (g[c] === '#' || (at && g[c - step] !== '#')) continue;
            const cells = []; for (let k = at, x = c; k < 5 && g[x] !== '#'; k++, x += step) cells.push(x);
            if (cells.length > 1) out.push({ dir, cells, word: cells.map((x) => g[x]).join('') });
        }
        return out;
    }
    /** The puzzle of a day (Giorno.today()): { grid, words (with n = the printed number and clue), numbers: {cell: n} }. */
    function daily(data, day) {
        const n = data.grids.length, grid = data.grids[((day % n) + n) % n], list = words(grid);
        const numbers = Object.fromEntries([...new Set(list.map((w) => w.cells[0]))].sort((a, b) => a - b).map((c, i) => [c, i + 1]));
        return { grid, numbers, words: list.map((w) => ({ ...w, n: numbers[w.cells[0]], clue: data.clues[w.word] })) };
    }

    const api = { words, daily };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Cruciverba = api;

    VBI18N.add('it', {
        title: 'Cruciverba mini del giorno — Talvera · vector-box', desc: 'Un cruciverba 5×5 nuovo ogni giorno, uguale per tutti, in italiano e in inglese. Si fa in due minuti, anche senza internet. Nessun account.',
        back: '← Giochi', h1: 'Cruciverba mini', pause: 'Pausa', time: 'Tempo', board: 'Griglia del cruciverba', keyboard: 'Tastiera', check: 'Controlla', hint: 'Una lettera', prev: 'Definizione precedente', next: 'Definizione successiva',
        across: 'Orizzontali', down: 'Verticali', del: 'Cancella',
        help: 'Tocca una casella e scrivi. Tocca di nuovo la stessa casella per passare da orizzontale a verticale. Tastiera: lettere, frecce, Spazio cambia direzione, Invio va alla parola dopo.',
        c_cell: 'riga {r}, colonna {c}, {v}. {w}', c_empty: 'vuota', c_wrong: '{v}, sbagliata', dir_a: '{n} orizzontale', dir_d: '{n} verticale',
        won: 'Finito in {t}!', won_hints: 'Finito in {t}. Lettere di aiuto: {n}.', full: 'La griglia è piena, ma qualche lettera non torna.', wrong_n: 'Lettere sbagliate: {n}. Sono segnate in rosso.', wrong_0: 'Fin qui è tutto giusto.',
        noload: 'Non riesco a caricare il cruciverba: controlla la connessione e riapri la pagina.', sh_name: 'Cruciverba mini', sh_hints: 'aiuti: {n}',
    });
    VBI18N.add('en', {
        c_cell: 'row {r}, column {c}, {v}. {w}', c_empty: 'empty', c_wrong: '{v}, wrong', dir_a: '{n} across', dir_d: '{n} down',
        won: 'Finished in {t}!', won_hints: 'Finished in {t}. Letters of help: {n}.', full: 'The grid is full, but some letters are wrong.', wrong_n: 'Wrong letters: {n}. They are marked in red.', wrong_0: 'All correct so far.',
        noload: 'Cannot load the crossword: check the connection and open the page again.', sh_name: 'Mini crossword', sh_hints: 'hints: {n}',
    });

    // ------------------------------ the page ------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const board = $('cw-board');
        if (!board) return;
        const T = (k, v) => VBLang.t(k, v), G = window.Giorno, SAVE = 'vb_cruciverba';
        const time = G.timer($('cw-time'), $('cw-pause'), $('cw-play'));
        let g = null, day = 0, lang = '', cur = 0, dir = 'a', marked = new Set(), msg = null, turn = 0;

        const say = (key, vars) => { msg = key ? [key, vars] : null; $('cw-msg').textContent = key ? T(key, vars) : ''; if (key) $('cw-msg').scrollIntoView({ block: 'nearest' }); };   // under the keys: on a phone it is off the screen
        const wordAt = (c, d) => g.words.find((w) => w.dir === d && w.cells.includes(c));
        const word = () => wordAt(cur, dir);
        const save = () => G.store(SAVE, { ...G.load(SAVE), [lang]: { day, vals: g.vals.map((v) => v || '.').join(''), ms: time.ms(), hints: g.hints } });
        const play = () => g && !g.done && !time.paused;

        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const cells = [];
        function build() {
            board.replaceChildren(); cells.length = 0;
            for (let c = 0; c < 25; c++) {
                const black = g.grid[c] === '#', b = el(black ? 'span' : 'button', 'cw-cell' + (black ? ' black' : ''));
                if (!black) { b.type = 'button'; b.append(el('small', '', g.numbers[c] ? String(g.numbers[c]) : ''), el('b')); b.addEventListener('click', () => { if (c === cur && wordAt(c, dir === 'a' ? 'd' : 'a')) dir = dir === 'a' ? 'd' : 'a'; go(c); }); }
                board.append(b); cells.push(b);
            }
            for (const d of ['a', 'd']) $('cw-' + d).replaceChildren(...g.words.filter((w) => w.dir === d).map((w) => {
                const li = el('li'), b = el('button', '', w.n + '. ' + w.clue);
                b.translate = false;   // the grid is in English: a translated clue would not match its word (js/lingue.js)
                b.type = 'button'; b.addEventListener('click', () => { goWord(w); board.scrollIntoView({ block: 'nearest' }); });
                w.button = b; li.append(b); return li;
            }));
        }
        function paint() {
            const w = word();
            cells.forEach((b, c) => {
                if (g.grid[c] === '#') return;
                const v = g.vals[c], bad = marked.has(c), own = wordAt(c, dir) || wordAt(c, dir === 'a' ? 'd' : 'a');
                b.className = 'cw-cell' + (c === cur ? ' cur' : w.cells.includes(c) ? ' word' : '') + (bad ? ' wrong' : '');
                b.lastChild.textContent = v; b.tabIndex = c === cur ? 0 : -1;
                b.setAttribute('aria-label', T('c_cell', { r: Math.floor(c / 5) + 1, c: c % 5 + 1, v: v ? (bad ? T('c_wrong', { v }) : v) : T('c_empty'), w: T('dir_' + own.dir, { n: own.n }) + ': ' + own.clue }));
            });
            for (const x of g.words) { x.button.setAttribute('aria-current', String(x === w)); x.button.classList.toggle('full', x.cells.every((c) => g.vals[c])); }
            $('cw-clue').textContent = T('dir_' + w.dir, { n: w.n }) + ': ' + w.clue;
            $('pa-keys').hidden = $('cw-check').parentNode.hidden = g.done;
            $('cw-check').disabled = $('cw-hint').disabled = g.done;
        }
        function go(c, quiet) { cur = c; if (!word()) dir = dir === 'a' ? 'd' : 'a'; paint(); if (!quiet) cells[c].focus({ preventScroll: true }); }
        const goWord = (w) => { dir = w.dir; go(w.cells.find((c) => !g.vals[c]) ?? w.cells[0]); };
        const other = (step) => goWord(g.words[(g.words.indexOf(word()) + step + g.words.length) % g.words.length]);

        function put(c, v) { time.go(); g.vals[c] = v; marked.delete(c); say(null); }
        function type(ch) {
            if (!play()) return;
            put(cur, ch); VBFx.play('click');
            const w = word(), i = w.cells.indexOf(cur);
            const next = w.cells.slice(i + 1).find((c) => !g.vals[c]) ?? w.cells[i + 1];
            if (next !== undefined) cur = next;
            after();
        }
        function back() {
            if (!play()) return;
            const w = word(), i = w.cells.indexOf(cur);
            if (!g.vals[cur] && i) cur = w.cells[i - 1];
            put(cur, ''); after();
        }
        function check() {
            if (!play()) return;
            marked = new Set(g.vals.map((v, c) => (v && v !== g.grid[c] ? c : -1)).filter((c) => c >= 0));
            say(marked.size ? 'wrong_n' : 'wrong_0', { n: marked.size }); VBFx.play(marked.size ? 'bad' : 'good'); paint();
        }
        /** Writes the right letter in the chosen cell, or in the first wrong one if that cell is already right. */
        function hint() {
            if (!play()) return;
            const c = g.vals[cur] !== g.grid[cur] ? cur : g.vals.findIndex((v, i) => g.grid[i] !== '#' && v !== g.grid[i]);
            put(c, g.grid[c]); g.hints++; cur = c; if (!word()) dir = dir === 'a' ? 'd' : 'a'; after();
        }
        const right = () => g.vals.every((v, c) => g.grid[c] === '#' || v === g.grid[c]);
        function after() {
            if (right()) { g.done = true; time.stop(); G.win('cruciverba', day); finished(); VBFx.play('win'); }
            else if (g.vals.every((v, c) => v || g.grid[c] === '#')) say('full');
            save(); paint();
        }
        function finished() {
            say(g.hints ? 'won_hints' : 'won', { t: G.timeText(time.ms()), n: g.hints });
            VBFx.end(null);
            G.share(() => G.shareText(T('sh_name'), day, G.timeText(time.ms()) + (g.hints ? ' (' + T('sh_hints', { n: g.hints }) + ')' : ''), 'cruciverba'));
        }

        async function start() {
            const mine = ++turn, l = VBLang.lang === 'it' ? 'it' : 'en';
            let data;
            try { data = await (await fetch('../assets/cruciverba/' + l + '.json')).json(); } catch (e) { if (mine === turn && !g) say('noload'); return; }
            if (mine !== turn) return;   // the language changed again in the meantime
            VBFx.endClear(); marked.clear(); say(null);
            lang = l; day = G.today(); g = { ...daily(data, day), hints: 0, done: false }; g.vals = Array(25).fill('');
            const old = G.load(SAVE)[lang];
            const same = old && old.day === day && typeof old.vals === 'string' && /^[A-Z.]{25}$/.test(old.vals);
            if (same) { g.vals = [...old.vals].map((v, c) => (v === '.' || g.grid[c] === '#' ? '' : v)); g.hints = old.hints | 0; }
            time.reset(same ? old.ms : 0);
            g.done = right();
            build(); dir = 'a'; cur = g.words[0].cells[0];
            $('cw-play').hidden = false; paint();
            if (g.done) finished();
        }

        ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM-'].forEach((line) => {
            const row = el('div', 'pa-krow');
            for (const ch of line) {
                const b = el('button', 'pa-key' + (ch === '-' ? ' wide' : ''), ch === '-' ? '⌫' : ch);
                b.type = 'button'; if (ch === '-') { b.setAttribute('aria-label', T('del')); b.dataset.i18nAttr = 'aria-label:del'; }
                b.addEventListener('click', () => (ch === '-' ? back() : type(ch))); row.append(b);
            }
            $('pa-keys').append(row);
        });
        document.addEventListener('keydown', (e) => {
            if (!g || e.ctrlKey || e.metaKey || e.altKey || time.paused) return;
            const inBoard = board.contains(e.target);
            if (!inBoard && e.target !== document.body && !e.target.closest('#pa-keys')) return;   // the other buttons keep their keys
            const move = { ArrowLeft: ['a', -1], ArrowRight: ['a', 1], ArrowUp: ['d', -5], ArrowDown: ['d', 5] }[e.key];
            const ch = e.key.length === 1 ? e.key.normalize('NFD')[0].toUpperCase() : '';
            if (move) {
                e.preventDefault();
                const same = (c) => (move[0] === 'a' ? Math.floor(c / 5) === Math.floor(cur / 5) : true) && c >= 0 && c < 25;
                let c = cur + move[1]; while (same(c) && g.grid[c] === '#') c += move[1];
                if (same(c)) { dir = move[0]; go(c); }
            } else if (/^[A-Z]$/.test(ch) && !g.done) { e.preventDefault(); e.stopImmediatePropagation(); type(ch); if (inBoard) cells[cur].focus({ preventScroll: true }); }
            else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); back(); if (inBoard) cells[cur].focus({ preventScroll: true }); }
            else if (e.key === ' ' && inBoard) { e.preventDefault(); if (wordAt(cur, dir === 'a' ? 'd' : 'a')) { dir = dir === 'a' ? 'd' : 'a'; paint(); } }
            else if (e.key === 'Enter' && inBoard) { e.preventDefault(); other(1); }
        }, true);   // before the P key of the pause: here P is a letter
        $('cw-prev').addEventListener('click', () => { if (g) other(-1); });
        $('cw-next').addEventListener('click', () => { if (g) other(1); });
        $('cw-check').addEventListener('click', check);
        $('cw-hint').addEventListener('click', hint);
        window.addEventListener('vb-lang', () => { if (g) save(); if (msg) say(...msg); start(); });
        window.addEventListener('pagehide', () => { if (g) save(); });
        G.onNewDay(() => (g ? day : G.today()), start);
        start();
    });
})(typeof window !== 'undefined' ? window : globalThis);
