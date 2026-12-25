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
        rating: 'Difficoltà', side: 'Muove', white: 'Bianco', black: 'Nero', hint: 'Aiuto', solution: 'Soluzione', another: 'Un altro',
        help: 'Trova la mossa migliore: l’avversario risponde da solo. Tocca un pezzo e poi la casella, o trascinalo. Tastiera: frecce e Invio. I quadrati del risultato: verde da solo, giallo con un aiuto o un errore, rosso con la soluzione.',
        credit: 'Problemi dal database aperto di Lichess (CC0).', see: 'Vedi questo problema su Lichess',
        go_w: 'Muove il Bianco: trova la mossa migliore.', go_b: 'Muove il Nero: trova la mossa migliore.', opp: 'L’avversario muove…', reply: 'L’avversario gioca {m}. Tocca a te.', good: 'Giusto!',
        wrong: 'Non è questa: riprova.', hint1: 'Muovi il pezzo segnato.', hint2: 'Portalo sulla casella segnata.', won: 'Problema risolto!', won_help: 'Risolto, con qualche aiuto o errore.', seen: 'Questa era la soluzione.',
        noload: 'Non riesco a caricare i problemi: controlla la connessione e riapri la pagina.', sh_name: 'Problemi di scacchi',
    });
    VBI18N.add('en', {
        go_w: 'White to move: find the best move.', go_b: 'Black to move: find the best move.', opp: 'The opponent moves…', reply: 'The opponent plays {m}. Your turn.', good: 'Right!',
        wrong: 'Not this one: try again.', hint1: 'Move the marked piece.', hint2: 'Take it to the marked square.', won: 'Problem solved!', won_help: 'Solved, with a hint or a mistake.', seen: 'This was the solution.',
        noload: 'Cannot load the problems: check the connection and open the page again.', sh_name: 'Chess problems', white: 'White', black: 'Black', easy: 'Easy', medium: 'Medium', hard: 'Hard',
    });

    // ------------------------------ the page ------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        if (!$('sc-field')) return;
        const T = (k, v) => VBLang.t(k, v), G = window.Giorno, R = window.Scacchi, SAVE = 'vb_scacchi';
        let data = null, mode = 'daily', level = 'easy', day = 0, g = null, msg = null, timer = null;
        // g: { pos, line, step, me, id, last: [from, to], hint: 0..2, bad: [squares], result: 0..3, over, busy }

        const say = (key, vars) => { msg = key ? [key, vars] : null; $('sc-msg').textContent = key ? T(key, vars) : ''; };
        const today = () => { const s = G.load(SAVE); return s.day === day ? s : { day }; };
        const myTurn = () => g && !g.over && !g.busy;
        const field = ScacchiCampo.make($('sc-field'), { side: () => (myTurn() ? g.me : ''), onMove: answer });

        function paint() {
            document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
            const done = today();
            document.querySelectorAll('[data-level]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.level === level)); b.textContent = T(b.dataset.level) + (mode === 'daily' && done[b.dataset.level] ? ' ✓' : ''); });
            $('sc-next').hidden = mode === 'daily';
            if (!g) return;
            const had = document.activeElement;
            const want = g.hint && !g.over ? R.parse(g.pos, g.line[g.step]) : null;
            field.show({ pos: g.pos, flip: g.me === 'b', last: g.last, bad: g.bad, hint: want ? [want.from, ...(g.hint > 1 ? [want.to] : [])] : [] }, !myTurn());
            $('sc-rating').textContent = String(g.rating);
            $('sc-side').textContent = T(g.me === 'w' ? 'white' : 'black');
            $('sc-link').href = 'https://lichess.org/training/' + g.id;
            $('sc-hint').disabled = !myTurn() || g.hint > 1; $('sc-solution').disabled = !myTurn();
            if (had.disabled) field.focus();   // a disabled button loses the keyboard
        }

        /** Plays the next move of the line on the board; the words for it. */
        function advance() {
            const m = R.parse(g.pos, g.line[g.step]), text = ScacchiCampo.pieceName(g.pos.b[m.from]) + ' ' + R.name(m.from) + '–' + R.name(m.to);
            g.pos = R.play(g.pos, m); g.last = [m.from, m.to]; g.step++; g.hint = 0; g.bad = [];
            return text;
        }
        const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };
        function reply(first) {
            g.busy = true; paint();
            later(() => { const m = advance(); g.busy = false; if (first) say(g.me === 'w' ? 'go_w' : 'go_b'); else say('reply', { m }); paint(); }, first ? 700 : 450);
        }

        function open(row, solved) {
            clearTimeout(timer); VBFx.endClear();
            const pos = R.fromFen(row[0]);
            g = { pos, line: row[1].split(' '), step: 0, me: pos.turn === 'w' ? 'b' : 'w', rating: row[2], id: row[3], last: [], hint: 0, bad: [], result: solved || 1, over: false, busy: false };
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
            if (!same && !mate) { helped(2); g.bad = [m.from, m.to]; say('wrong'); VBFx.play('bad'); paint(); return; }
            if (mate) { g.pos = R.play(g.pos, m); g.last = [m.from, m.to]; g.step = g.line.length; } else advance();
            if (g.step >= g.line.length) { end(); return; }
            say('good'); VBFx.play('good'); reply(false);
        }

        $('sc-hint').addEventListener('click', () => { if (!myTurn()) return; g.hint = Math.min(2, g.hint + 1); helped(2); g.bad = []; say(g.hint === 1 ? 'hint1' : 'hint2'); paint(); });
        $('sc-solution').addEventListener('click', () => {
            if (!myTurn()) return;
            helped(3); g.busy = true;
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
