// js/dama.js — Italian draughts against the computer or a friend on the same screen. The rules and the computer are in js/dama-regole.js, the board in
// js/dama-campo.js. The computer thinks in a Worker; where a Worker does not start (some offline or private windows) it thinks here, for a shorter time.
(function (root) {
    'use strict';
    VBI18N.add('it', {
        title: 'Dama italiana — Talvera · vector-box', desc: 'Dama italiana gratis nel browser con le regole ufficiali: contro il computer (facile, medio o difficile), in due sullo stesso schermo o con un telefono a testa. Nessun account.',
        back: '← Giochi', h1: 'Dama', new: 'Nuova', opponent: 'Avversario', easy: 'PC facile', medium: 'PC medio', hard: 'PC difficile', two: 'Due giocatori', score: 'Punteggio',
        friend: 'Gioca con un amico, un telefono a testa',
        help: 'Tocca una pedina, poi la casella dove va. Mangiare è obbligatorio. Contro il computer, dopo ogni partita ci si scambia il colore. Con la tastiera: frecce e Invio.',
        board: 'Damiera', sq: 'casella {n}: {v}', sq_goal: 'casella {n}: {v}, puoi andare qui', empty: 'vuota', p_w: 'pedina bianca', p_W: 'dama bianca', p_b: 'pedina nera', p_B: 'dama nera',
        score_two: 'Bianco {w} · patte {d} · Nero {l}', score_cpu: 'Tu {w} · patte {d} · PC {l}',
        m_white: 'Tocca al bianco', m_black: 'Tocca al nero', m_you: 'Tocca a te', m_must: 'Tocca a te: devi mangiare', m_think: 'Penso…',
        m_wwhite: 'Vince il bianco!', m_wblack: 'Vince il nero!', m_won: 'Hai vinto!', m_lost: 'Ha vinto il computer.',
        m_repeat: 'Patta: la stessa posizione per la terza volta.', m_quiet: 'Patta: 40 mosse a testa senza prese e senza muovere pedine.',
        w_stuck: 'Questo pezzo non ha caselle libere dove andare.', w_must: 'Mangiare è obbligatorio: tocca a un pezzo segnato in giallo.',
        w_most: 'Devi mangiare dove si prendono più pezzi.', w_king: 'A parità di pezzi si mangia con la dama.',
        w_kings: 'A parità di pezzi devi prendere più dame.', w_first: 'Devi mangiare dove la dama avversaria si incontra per prima.',
    });
    VBI18N.add('en', {
        board: 'Draughts board', sq: 'square {n}: {v}', sq_goal: 'square {n}: {v}, you can go here', empty: 'empty', p_w: 'white man', p_W: 'white king', p_b: 'black man', p_B: 'black king',
        score_two: 'White {w} · draws {d} · Black {l}', score_cpu: 'You {w} · draws {d} · CPU {l}',
        m_white: 'White to move', m_black: 'Black to move', m_you: 'Your turn', m_must: 'Your turn: you must capture', m_think: 'Thinking…',
        m_wwhite: 'White wins!', m_wblack: 'Black wins!', m_won: 'You won!', m_lost: 'The computer won.',
        m_repeat: 'Draw: the same position for the third time.', m_quiet: 'Draw: 40 moves each with no capture and no man moved.',
        w_stuck: 'This piece has no free square to go to.', w_must: 'Capturing is compulsory: move a piece marked in yellow.',
        w_most: 'You must capture where you take the most pieces.', w_king: 'With the same number of pieces, you capture with the king.',
        w_kings: 'With the same number of pieces, you must take the most kings.', w_first: 'You must capture where you meet the enemy king first.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), t = (k, v) => VBLang.t(k, v), D = root.Dama;
        if (!$('dm-board')) return;
        const KEY = 'vb_dama_score';
        const score = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
        const u = {};
        let mode = 'easy', human = 'w', g, last = null, ask = 0;
        const mine = () => !g.end && (mode === 'two' || g.turn === human);

        let worker = null;
        try {
            worker = new Worker(document.querySelector('script[src*="dama-regole"]').src);
            worker.onmessage = (e) => { if (e.data.id === ask) move(e.data.path); };
            worker.onerror = () => { worker = null; if (!mine() && !g.end) think(); };
        } catch (e) { worker = null; }
        function think() {
            const id = ++ask, q = { id, b: g.b, turn: g.turn, level: mode, seen: g.seen };
            setTimeout(() => {   // the player sees their own move first
                if (id !== ask) return;
                if (worker) worker.postMessage(q); else move(D.bestMove(q.b, q.turn, q.level, { seen: q.seen, ms: 300 }));
            }, 350);
        }

        function message() {
            const w = g.end && g.end.winner;
            if (g.end) return t(!w ? 'm_' + g.end.why : mode === 'two' ? (w === 'w' ? 'm_wwhite' : 'm_wblack') : (w === human ? 'm_won' : 'm_lost'));
            if (u.why) return t('w_' + u.why);
            if (mode === 'two') return t(g.turn === 'w' ? 'm_white' : 'm_black');
            return t(!mine() ? 'm_think' : D.legal(g.b, g.turn)[0].taken.length ? 'm_must' : 'm_you');
        }
        function paint() {
            const focus = document.activeElement && document.activeElement.id;
            const board = Campo.draughts('dm-board', {
                b: g.b, turn: g.turn, can: mine(), flip: mode !== 'two' && human === 'b', last, label: t('board'),
                name: (p, n, goal) => t(goal ? 'sq_goal' : 'sq', { n, v: t(p === '.' ? 'empty' : 'p_' + p) }),
            }, u, { move, redraw: paint });
            $('dm-board').replaceWith(board);
            if (focus && focus.startsWith('dm-board-')) $(focus).focus({ preventScroll: true });
            $('dm-msg').textContent = message();
            $('dm-score').textContent = t(mode === 'two' ? 'score_two' : 'score_cpu', score[mode === 'two' ? 'two' : 'cpu'] || { w: 0, d: 0, l: 0 });
        }
        function move(path) {
            u.why = null; last = path;
            D.play(g, path);
            if (g.end) {
                const k = mode === 'two' ? 'two' : 'cpu', s = score[k] = score[k] || { w: 0, d: 0, l: 0 }, w = g.end.winner, won = w === (mode === 'two' ? 'w' : human);
                s[!w ? 'd' : won ? 'w' : 'l']++;
                try { localStorage.setItem(KEY, JSON.stringify(score)); } catch (e) { /* private mode */ }
                VBFx.play(!w ? 'bad' : won || mode === 'two' ? 'win' : 'lose');
            } else VBFx.play(Math.abs(path[1] - path[0]) > 9 ? 'good' : 'click');
            paint();
            if (g.end) VBFx.end($('dm-new')); else if (!mine()) think();
        }
        function start(m, color) {
            ask++; VBFx.endClear();   // an answer still being thought is thrown away
            mode = m; human = color; g = D.newGame(); last = null; u.path = []; u.why = null; u.tab = undefined;
            document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === mode)));
            paint();
            if (!mine()) think();
        }
        document.querySelectorAll('[data-mode]').forEach((x) => x.addEventListener('click', () => start(x.dataset.mode, 'w')));
        $('dm-new').addEventListener('click', () => start(mode, D.other(human)));
        window.addEventListener('vb-lang', paint);
        start('easy', 'w');
    });
})(typeof window !== 'undefined' ? window : globalThis);
