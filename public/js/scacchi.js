// js/scacchi.js — the chess problems of the day (three levels) and training. The rules are in scacchi-regole.js, the problems in
// assets/scacchi/problemi.json (Lichess database, CC0): [fen, moves, rating, id], the first move is the opponent's.
(function (root) {
    'use strict';
    const LEVELS = ['easy', 'medium', 'hard'];
    /** Which problem of a list a day gets. */
    const dailyIndex = (day, n) => ((day % n) + n) % n;
    const MARKS = { 1: '\u{1F7E9}', 2: '\u{1F7E8}', 3: '\u{1F7E5}' };   // solved alone, with a hint or a mistake, solution seen
    const marks = (today) => LEVELS.map((l) => MARKS[today[l]] || '⬜').join('');

    const api = { LEVELS, dailyIndex, marks };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.ScacchiPagina = api;

    VBI18N.add('it', {
        title: 'Problemi di scacchi del giorno — Talvera · vector-box', desc: 'Tre problemi di scacchi al giorno, uguali per tutti: facile, medio e difficile. E una raccolta di 1500 per allenarsi, anche senza internet. Nessun account.',
        back: '← Giochi', h1: 'Problemi di scacchi', mode: 'Modalità', daily: 'Del giorno', free: 'Allenamento', level: 'Livello', easy: 'Facile', medium: 'Medio', hard: 'Difficile',
        rating: 'Difficoltà', side: 'Muove', white: 'Bianco', black: 'Nero', board: 'Scacchiera', hint: 'Aiuto', solution: 'Soluzione', another: 'Un altro', promo: 'Il pedone diventa',
        help: 'Trova la mossa migliore: l’avversario risponde da solo. Tocca un pezzo e poi la casella, o trascinalo. Tastiera: frecce e Invio. I quadrati del risultato: verde da solo, giallo con un aiuto o un errore, rosso con la soluzione.',
        credit: 'Problemi dal database aperto di Lichess (CC0).', see: 'Vedi questo problema su Lichess',
        go_w: 'Muove il Bianco: trova la mossa migliore.', go_b: 'Muove il Nero: trova la mossa migliore.', opp: 'L’avversario muove…', reply: 'L’avversario gioca {m}. Tocca a te.', good: 'Giusto!',
        wrong: 'Non è questa: riprova.', hint1: 'Muovi il pezzo segnato.', hint2: 'Portalo sulla casella segnata.', won: 'Problema risolto!', won_help: 'Risolto, con qualche aiuto o errore.', seen: 'Questa era la soluzione.',
        noload: 'Non riesco a caricare i problemi: controlla la connessione e riapri la pagina.', sh_name: 'Problemi di scacchi',
        c_empty: 'vuota', c_piece: '{p} {s}', c_sel: 'scelto', c_can: 'puoi andare qui', w: 'bianco', b: 'nero', wf: 'bianca', bf: 'nera', p: 'pedone', n: 'cavallo', bi: 'alfiere', r: 'torre', q: 'donna', k: 're',
    });
    VBI18N.add('en', {
        go_w: 'White to move: find the best move.', go_b: 'Black to move: find the best move.', opp: 'The opponent moves…', reply: 'The opponent plays {m}. Your turn.', good: 'Right!',
        wrong: 'Not this one: try again.', hint1: 'Move the marked piece.', hint2: 'Take it to the marked square.', won: 'Problem solved!', won_help: 'Solved, with a hint or a mistake.', seen: 'This was the solution.',
        noload: 'Cannot load the problems: check the connection and open the page again.', sh_name: 'Chess problems', white: 'White', black: 'Black', easy: 'Easy', medium: 'Medium', hard: 'Hard',
        c_empty: 'empty', c_piece: '{s} {p}', c_sel: 'chosen', c_can: 'you can go here', w: 'white', b: 'black', wf: 'white', bf: 'black', p: 'pawn', n: 'knight', bi: 'bishop', r: 'rook', q: 'queen', k: 'king',
    });

    // the pieces, drawn for this page (45 x 45)
    const SHAPES = {
        p: 'M22.5 9a6 6 0 0 1 4.3 10.2l2.7 1.8v2.5h-3.3c.4 5 2.8 8 5.3 11H13.5c2.5-3 4.9-6 5.3-11h-3.3V21l2.7-1.8A6 6 0 0 1 22.5 9zM11 36.5h23V40H11z',
        r: 'M11.5 8.5h5V12h3.5V8.5h5V12h3.5V8.5h5V16l-3.5 3v11.5l3 4h-21l3-4V19l-3.5-3zM10 36.5h25V40H10z',
        n: 'M21 5.5l3.5 4c8 2 11.5 9 10.5 25H15c0-7 6.5-9.5 7-14.5-2.5 1.5-4.5 2.5-6 5-1 1.5-4.5.5-5-1.5-.5-2 .5-3.5 2-5.5 1.5-4 3-6.5 7-9zM10.5 36.5h25V40h-25z',
        b: 'M22.5 4.5a2.8 2.8 0 0 1 1.7 5c5.3 3.7 8.8 8.5 6.8 14-.7 1.8-1.8 3-3 4l2.5 7h-16l2.5-7c-1.2-1-2.3-2.2-3-4-2-5.5 1.5-10.3 6.8-14a2.8 2.8 0 0 1 1.7-5zM10 36.5h25V40H10z',
        q: 'M8 12.5l6 10 1.5-13.5 5 12L22.5 6l2 15 5-12L31 22.5l6-10-4.5 22h-20zM10 36.5h25V40H10z',
        k: 'M20.8 4h3.4v3H27v3.2h-2.8v3.3c6-3 13.3-.5 12.3 6.5-.7 5-5 8-5.5 14.5H14c-.5-6.5-4.8-9.5-5.5-14.5-1-7 6.3-9.5 12.3-6.5v-3.3H18V7h2.8zM10 36.5h25V40H10z',
    };
    const LINES = { n: 'M18.5 14.5v.1', b: 'M22.5 14v8M18.5 18h8', k: 'M22.5 17v13', r: 'M15 19h15M15 30.5h15' };

    // ------------------------------ the page ------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const board = $('sc-board');
        if (!board) return;
        const T = (k, v) => VBLang.t(k, v), G = window.Giorno, R = window.Scacchi, SAVE = 'vb_scacchi';
        let data = null, mode = 'daily', level = 'easy', day = 0, g = null, sel = -1, cur = 60, msg = null, timer = null, drag = null;
        // g: { pos, line, step, me, id, last: [from, to], hint: 0..2, bad: [squares], result: 0..3, over, busy }

        const say = (key, vars) => { msg = key ? [key, vars] : null; $('sc-msg').textContent = key ? T(key, vars) : ''; };
        const today = () => { const s = G.load(SAVE); return s.day === day ? s : { day }; };
        const kindName = (p) => T(p.toLowerCase() === 'b' ? 'bi' : p.toLowerCase());
        const pieceName = (p) => T('c_piece', { p: kindName(p), s: T(R.colour(p) + ('rq'.includes(p.toLowerCase()) ? 'f' : '')) });   // in Italian a rook and a queen are feminine
        const flip = () => g && g.me === 'b';
        const at = (d) => (flip() ? 63 - d : d);   // the square shown in place d of the board

        function pieceSvg(p) {
            const NS = 'http://www.w3.org/2000/svg', k = p.toLowerCase(), svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('viewBox', '0 0 45 45'); svg.setAttribute('class', 'sc-p ' + R.colour(p)); svg.setAttribute('aria-hidden', 'true');
            for (const d of [SHAPES[k], LINES[k]]) if (d) { const e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); if (d === LINES[k]) e.setAttribute('class', 'l'); svg.append(e); }
            return svg;
        }
        const cells = [...Array(64).keys()].map((d) => {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'sc-cell'; b.dataset.d = String(d);
            board.append(b); return b;
        });
        const mine = (c) => R.colour(g.pos.b[c]) === g.me;
        const myTurn = () => g && !g.over && !g.busy;

        function paint() {
            document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
            const done = today();
            document.querySelectorAll('[data-level]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.level === level)); b.textContent = T(b.dataset.level) + (mode === 'daily' && done[b.dataset.level] ? ' ✓' : ''); });
            $('sc-next').hidden = mode === 'daily';
            if (!g) return;
            const had = document.activeElement;
            const can = sel < 0 ? [] : R.moves(g.pos).filter((m) => m.from === sel).map((m) => m.to);
            const want = g.hint && !g.over ? R.parse(g.pos, g.line[g.step]) : null;
            cells.forEach((b, d) => {
                const c = at(d), p = g.pos.b[c], go = can.includes(c);
                b.className = 'sc-cell' + (((c >> 3) + c) & 1 ? ' dark' : '') + (g.last.includes(c) ? ' last' : '') + (c === sel ? ' sel' : '') + (go ? (p ? ' take' : ' go') : '')
                    + (g.bad.includes(c) ? ' bad' : '') + (want && (c === want.from || (g.hint > 1 && c === want.to)) ? ' hint' : '');
                b.replaceChildren(); if (p) b.append(pieceSvg(p));
                if (d > 55) b.dataset.f = R.name(c)[0]; if (d % 8 === 0) b.dataset.r = R.name(c)[1];
                b.tabIndex = d === cur ? 0 : -1;
                b.setAttribute('aria-label', [R.name(c), p ? pieceName(p) : T('c_empty'), c === sel ? T('c_sel') : '', go ? T('c_can') : ''].filter(Boolean).join(', '));
            });
            $('sc-rating').textContent = String(g.rating);
            $('sc-side').textContent = T(g.me === 'w' ? 'white' : 'black');
            $('sc-link').href = 'https://lichess.org/training/' + g.id;
            $('sc-hint').disabled = !myTurn() || g.hint > 1; $('sc-solution').disabled = !myTurn();
            if (had.disabled) cells[cur].focus({ preventScroll: true });   // a disabled button loses the keyboard
        }

        /** Plays the next move of the line on the board; the words for it. */
        function advance() {
            const m = R.parse(g.pos, g.line[g.step]), text = pieceName(g.pos.b[m.from]) + ' ' + R.name(m.from) + '–' + R.name(m.to);
            g.pos = R.play(g.pos, m); g.last = [m.from, m.to]; g.step++; g.hint = 0; g.bad = []; sel = -1;
            return text;
        }
        const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };
        function reply(first) {
            g.busy = true; paint();
            later(() => { const m = advance(); g.busy = false; if (first) say(g.me === 'w' ? 'go_w' : 'go_b'); else say('reply', { m }); paint(); }, first ? 700 : 450);
        }

        function open(row, solved) {
            clearTimeout(timer); VBFx.endClear(); $('sc-promo').hidden = true; sel = -1; drag = null;
            const pos = R.fromFen(row[0]);
            g = { pos, line: row[1].split(' '), step: 0, me: pos.turn === 'w' ? 'b' : 'w', rating: row[2], id: row[3], last: [], hint: 0, bad: [], result: solved || 1, over: false, busy: false };
            cur = 60;
            if (solved) { while (g.step < g.line.length) advance(); g.over = true; finished(); paint(); } else { say('opp'); reply(true); }
        }
        function start() {
            day = G.today();
            const list = data[level];
            if (mode === 'daily') { open(list[dailyIndex(day, list.length)], today()[level]); g.result = today()[level] || today()['now_' + level] || 1; }
            else open(list[Math.floor(Math.random() * list.length)]);
        }

        /** A hint or a mistake counts also after a reload or a change of level. */
        function helped(n) { g.result = Math.max(n, g.result); if (mode === 'daily') G.store(SAVE, { ...today(), ['now_' + level]: g.result }); }
        function end() {
            g.over = true;
            if (mode === 'daily') { const t = today(); if (!t[level]) { t[level] = g.result; G.store(SAVE, t); } if (g.result < 3) G.win('scacchi', day); }
            finished(); VBFx.play(g.result < 3 ? 'win' : 'lose'); paint();
        }
        function finished() {
            say(['won', 'won_help', 'seen'][g.result - 1]);
            VBFx.end(null);
            if (mode === 'daily') G.share(() => G.shareText(T('sh_name'), day, marks(today()), 'scacchi'));
        }

        function answer(m) {
            const want = R.parse(g.pos, g.line[g.step]), same = m.from === want.from && m.to === want.to && m.promo === want.promo;
            const mate = !same && R.isMate(R.play(g.pos, m));   // another mate is as good as the one of the line
            sel = -1;
            if (!same && !mate) { helped(2); g.bad = [m.from, m.to]; say('wrong'); VBFx.play('bad'); paint(); return; }
            if (mate) { g.pos = R.play(g.pos, m); g.last = [m.from, m.to]; g.step = g.line.length; } else advance();
            if (g.step >= g.line.length) { end(); return; }
            say('good'); VBFx.play('good'); reply(false);
        }
        function tryMove(from, to) {
            const list = R.moves(g.pos).filter((m) => m.from === from && m.to === to);
            if (!list.length) { sel = -1; paint(); return; }
            if (list.length === 1) { answer(list[0]); return; }
            const box = $('sc-promo-list');   // a pawn on the last row: which piece?
            box.replaceChildren(...list.map((m) => { const b = document.createElement('button'), p = g.me === 'w' ? m.promo.toUpperCase() : m.promo; b.type = 'button'; b.setAttribute('aria-label', kindName(p)); b.append(pieceSvg(p)); b.addEventListener('click', () => { $('sc-promo').hidden = true; if (myTurn()) answer(m); }); return b; }));
            $('sc-promo').hidden = false; box.firstChild.focus();
        }
        /** A tap or Enter on a square: choose a piece, or move the chosen one there. */
        function tap(c, was = sel) {
            if (!myTurn()) return;
            g.bad = []; $('sc-promo').hidden = true;
            if (mine(c)) sel = c === was ? -1 : c;
            else if (sel >= 0) { tryMove(sel, c); return; }
            paint();
        }

        const squareAt = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.sc-cell'); return b ? at(+b.dataset.d) : -1; };
        const place = (c) => (flip() ? 63 - c : c);
        board.addEventListener('pointerdown', (e) => {
            const c = squareAt(e);
            if (c < 0 || !myTurn() || drag || e.button) return;
            e.preventDefault(); cur = place(c); cells[cur].focus({ preventScroll: true });
            drag = { id: e.pointerId, from: c, was: sel, x: e.clientX, y: e.clientY, moved: false };
            if (mine(c)) { sel = c; g.bad = []; $('sc-promo').hidden = true; paint(); }
        });
        window.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.id || sel !== drag.from) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (Math.hypot(dx, dy) > 6) drag.moved = true;
            const svg = drag.moved && cells[place(drag.from)].firstChild;
            if (svg) { svg.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`; svg.parentNode.classList.add('drag'); }
        });
        window.addEventListener('pointerup', (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            const d = drag, c = squareAt(e); drag = null;
            if (!myTurn()) return;
            if (!d.moved) tap(d.from, d.was);
            else if (c === d.from || c < 0) paint();
            else tryMove(d.from, c);
        });
        window.addEventListener('pointercancel', () => { drag = null; if (g) paint(); });
        board.addEventListener('click', (e) => { const b = e.target.closest('.sc-cell'); if (b && e.detail === 0) { cur = +b.dataset.d; tap(at(cur)); } });   // Enter, Space or a screen reader: no pointer behind it
        board.addEventListener('keydown', (e) => {
            const to = { ArrowLeft: cur % 8 ? cur - 1 : -1, ArrowRight: cur % 8 < 7 ? cur + 1 : -1, ArrowUp: cur - 8, ArrowDown: cur + 8 }[e.key];
            if (to === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
            e.preventDefault();
            if (to >= 0 && to < 64) { cells[cur].tabIndex = -1; cur = to; cells[cur].tabIndex = 0; cells[cur].focus({ preventScroll: true }); }
        });

        $('sc-hint').addEventListener('click', () => { if (!myTurn()) return; g.hint = Math.min(2, g.hint + 1); helped(2); g.bad = []; say(g.hint === 1 ? 'hint1' : 'hint2'); paint(); });
        $('sc-solution').addEventListener('click', () => {
            if (!myTurn()) return;
            helped(3); g.busy = true; $('sc-promo').hidden = true;
            const next = () => { advance(); paint(); if (g.step < g.line.length) later(next, 900); else { g.busy = false; end(); } };
            next();
        });
        $('sc-next').addEventListener('click', () => { if (data) start(); });
        document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; if (data) start(); }));
        document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { level = b.dataset.level; if (data) start(); }));
        window.addEventListener('vb-lang', () => { if (msg) say(...msg); paint(); });
        G.onNewDay(() => (g && mode === 'daily' ? day : G.today()), start);

        fetch('../assets/scacchi/problemi.json').then((r) => r.json()).then((j) => {
            data = j; day = G.today();
            const t = today(); level = LEVELS.find((l) => !t[l]) || 'easy';   // the first of today's still to do
            start();
        }).catch(() => say('noload'));
        paint();
    });
})(typeof window !== 'undefined' ? window : globalThis);
