// js/parola.js — "Parola del giorno": the page (board, keyboard, daily/free modes, stats, share). The rules are in parola-logic.js.
(function () {
    'use strict';
    VBI18N.add('it', {
        title: 'Parola del giorno — Talvera · vector-box', desc: 'Indovina la parola italiana di 5 lettere in 6 tentativi: una nuova ogni giorno, oppure gioca libero. Serie di vittorie e statistiche, nessun account.',
        back: '← Giochi', new: 'Nuova', daily: 'Del giorno', free: 'Libera', mode: 'Modalità', board: 'Tabellone', keyboard: 'Tastiera', enter: 'Invio', del: 'Cancella',
        streak: 'Serie', played: 'Partite', wins: 'Vinte', share: 'Condividi', stats: 'Statistiche', copy_res: 'Copia risultato', copied_ok: 'Copiato!', top_h: 'Classifica delle serie', top_cur: 'Serie in corso', top_best: 'Serie migliore', top_none: 'Nessuno ancora.',
        six: '6 lettere', guest_hint: 'Accedi per tenere la serie su tutti i dispositivi.',
        help: 'Indovina la parola (5 lettere, o 6 nella modalità 6 lettere) in 6 tentativi. Dopo ogni tentativo: ● lettera giusta al posto giusto, ◆ lettera nella parola ma altrove, × lettera assente. Vale solo una parola italiana (senza accenti).',
        t_c: 'giusta', t_p: 'altrove', t_a: 'assente', t_empty: 'vuota', k_state: '{l}: {s}',
        short: 'Servono {n} lettere.', unknown: 'Parola non in elenco.', won: 'Bravo! Indovinata al tentativo {n}.', lost: 'Peccato! La parola era: {w}', done_today: 'Hai già giocato oggi. Torna domani per la prossima.',
        copied: 'Risultato copiato negli appunti.', nocopy: 'Non riesco a copiare: seleziona il testo a mano.', share_title: 'Parola del giorno', free_title: 'Parola libera', six_title: 'Parola 6 lettere', dist: 'Tentativi: {d}',
    });
    VBI18N.add('en', {
        enter: 'Enter', del: 'Delete',
        copy_res: 'Copy result', copied_ok: 'Copied!', top_h: 'Streak leaderboard', top_cur: 'Current streak', top_best: 'Best streak', top_none: 'Nobody yet.',
        t_c: 'right place', t_p: 'elsewhere', t_a: 'absent', t_empty: 'empty', k_state: '{l}: {s}',
        six: '6 letters', guest_hint: 'Log in to keep your streak on every device.',
        short: '{n} letters are needed.', unknown: 'Not in the word list.', won: 'Well done! Solved on try {n}.', lost: 'Too bad! The word was: {w}', done_today: 'You already played today. Come back tomorrow for the next one.',
        copied: 'Result copied to the clipboard.', nocopy: 'Cannot copy: select the text by hand.', share_title: 'Parola del giorno', free_title: 'Parola libera', six_title: 'Parola 6 lettere', dist: 'Tries: {d}',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const board = $('pa-board');
        if (!board) return;
        const L = window.ParolaLogic, W = window.ParolaWords, T = (k, v) => VBLang.t(k, v);
        const W6 = window.ParolaWords6;
        const accepted5 = new Set(W.ANSWERS.concat(W.EXTRA)), accepted6 = new Set(W6.ANSWERS6.concat(W6.EXTRA6));
        let len = 5, accepted = accepted5;   // 6 in the 6-letter mode
        const SYM = { c: '●', p: '◆', a: '×' };
        const DAILY_KEY = 'vb_parola_daily', STATS_KEY = 'vb_parola_stats', DAILY6_KEY = 'vb_parola_daily6', STATS6_KEY = 'vb_parola_stats6';
        const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
        const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };

        let mode = 'daily', answer = '', guesses = [], cur = '', over = false, msgKey = null, msgVars = null, today = 0;
        // a stored value that is damaged or from another version must not break the page
        function cleanStats(v) {
            const s = Object.assign(L.EMPTY(), v && typeof v === 'object' ? v : {});
            if (!Array.isArray(s.dist) || s.dist.length !== 6 || s.dist.some((n) => !Number.isFinite(n))) s.dist = [0, 0, 0, 0, 0, 0];
            for (const k of ['played', 'won', 'streak', 'best']) if (!Number.isFinite(s[k])) s[k] = 0;
            return s;
        }
        let stats = cleanStats(load(STATS_KEY)), stats6 = cleanStats(load(STATS6_KEY));   // `stats` = 5 letters, `stats6` = 6 letters
        const rows = [];
        function buildBoard() {
            board.textContent = ''; rows.length = 0; board.style.setProperty('--n', String(len));
            for (let r = 0; r < L.TRIES; r++) {
                const row = document.createElement('div'); row.className = 'pa-row'; row.setAttribute('role', 'row');
                const cells = [];
                for (let c = 0; c < len; c++) { const t = document.createElement('div'); t.className = 'pa-tile'; t.setAttribute('role', 'cell'); row.append(t); cells.push(t); }
                board.append(row); rows.push(cells);
            }
        }
        const keys = {};
        function key(label, action, wide) {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'pa-key' + (wide ? ' wide' : ''); b.dataset.k = action; b.textContent = label;
            keys[action] = b; return b;
        }
        ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'].forEach((line) => {
            const row = document.createElement('div'); row.className = 'pa-krow';
            for (const ch of line) {
                if (ch === '+') { const b = key('', 'enter', true); b.dataset.i18n = 'enter'; row.append(b); }
                else if (ch === '-') { const b = key('⌫', 'back', true); b.setAttribute('aria-label', T('del')); b.dataset.i18nAttr = 'aria-label:del'; row.append(b); }
                else row.append(key(ch, ch));
            }
            $('pa-keys').append(row);
        });
        keys.enter.textContent = T('enter');

        const scores = () => guesses.map((g) => L.score(g, answer));
        const say = (k, v) => { msgKey = k; msgVars = v || null; $('pa-msg').textContent = k ? T(k, v) : ''; };

        function paint() {
            const sc = scores();
            const stats_ = mode === 'six' ? stats6 : stats;
            for (let r = 0; r < L.TRIES; r++) for (let c = 0; c < len; c++) {
                const t = rows[r][c], g = guesses[r], typing = r === guesses.length && !over;
                const ch = g ? g[c] : (typing ? cur[c] || '' : '');
                t.textContent = ch.toUpperCase();
                const s = g ? sc[r][c] : '';
                t.className = 'pa-tile' + (s ? ' ' + s : '') + (!g && ch ? ' typed' : '');
                if (s) t.dataset.m = SYM[s]; else delete t.dataset.m;
                t.setAttribute('aria-label', ch ? ch.toUpperCase() + (s ? ', ' + T('t_' + s) : '') : T('t_empty'));
            }
            const ks = L.keyStates(guesses, sc);
            for (const a in keys) if (a.length === 1) {
                const s = ks[a] || '';
                keys[a].className = 'pa-key' + (s ? ' ' + s : '');
                if (s) keys[a].dataset.m = SYM[s]; else delete keys[a].dataset.m;
                keys[a].setAttribute('aria-label', s ? T('k_state', { l: a.toUpperCase(), s: T('t_' + s) }) : a.toUpperCase());
            }
            $('pa-streak').textContent = String(L.shownStreak(stats_, today));
            $('pa-played').textContent = String(stats_.played);
            $('pa-winpct').textContent = stats_.played ? Math.round(stats_.won * 100 / stats_.played) + '%' : '—';
            $('pa-dist').textContent = T('dist', { d: stats_.dist.join(' · ') });
            $('pa-share').hidden = !over; $('pa-copy').hidden = !over;
            document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === mode)));
            $('pa-new').hidden = mode !== 'free';
            $('pa-guest').hidden = account !== false;
            $('pa-msg').textContent = msgKey ? T(msgKey, msgVars) : '';
        }

        function finish(won) {
            over = true;
            if (mode === 'daily') { stats = L.addResult(stats, today, won, guesses.length); save(STATS_KEY, stats); }
            if (mode === 'six') { stats6 = L.addResult(stats6, today, won, guesses.length); save(STATS6_KEY, stats6); }
            if (won) say('won', { n: guesses.length }); else say('lost', { w: answer.toUpperCase() });
            window.VBFx && VBFx.end(mode === 'free' ? $('pa-new') : null);   // the daily words have no replay: only the way to the other games (+ Share on the page)
        }

        function persist() {
            if (mode === 'daily') save(DAILY_KEY, { day: today, guesses, over });
            if (mode === 'six') save(DAILY6_KEY, { day: today, guesses, over });
            if (mode !== 'free') push();
        }

        function submit() {
            if (over) return;
            if (cur.length < len) { say('short', { n: len }); paint(); return; }
            if (!accepted.has(cur)) { say('unknown'); paint(); return; }
            guesses.push(cur); cur = '';
            const won = guesses[guesses.length - 1] === answer;
            say(null);
            window.VBFx && VBFx.play(won ? 'win' : guesses.length >= L.TRIES ? 'lose' : 'good');
            if (won || guesses.length >= L.TRIES) finish(won);
            persist(); paint();
        }

        function press(k) {
            if (over) return;
            if (k === 'enter') return submit();
            if (k === 'back') cur = cur.slice(0, -1);
            else if (/^[a-z]$/.test(k) && cur.length < len) { cur += k; window.VBFx && VBFx.play('click'); }
            else return;
            say(null); paint();
        }

        let startedOn = new Date();   // the day of the word on screen: a page left open over midnight keeps its own number
        document.addEventListener('visibilitychange', () => { if (!document.hidden && mode !== 'free' && L.dayNumber(new Date()) !== today) start(mode); });
        function start(m) {
            mode = m; cur = ''; say(null); window.VBFx && VBFx.endClear();
            len = m === 'six' ? 6 : 5; accepted = len === 6 ? accepted6 : accepted5; buildBoard();
            startedOn = new Date(); today = L.dayNumber(startedOn);
            if (m !== 'free') {
                answer = len === 6 ? L.dailyWord(startedOn, W6.ANSWERS6, W6.BASE6) : L.dailyWord(startedOn, W.ANSWERS, W.BASE);
                const s = load(len === 6 ? DAILY6_KEY : DAILY_KEY);
                // a saved game counts only if it is today's and every word in it is still valid (a tampered value is ignored)
                const ok = s && s.day === today && Array.isArray(s.guesses) && s.guesses.length <= L.TRIES && s.guesses.every((g) => typeof g === 'string' && new RegExp('^[a-z]{' + len + '}$').test(g));
                guesses = ok ? s.guesses.slice() : [];
                over = ok && (guesses[guesses.length - 1] === answer || guesses.length >= L.TRIES);
                if (over) say(guesses[guesses.length - 1] === answer ? 'won' : 'lost', guesses[guesses.length - 1] === answer ? { n: guesses.length } : { w: answer.toUpperCase() });
            } else {
                answer = W.ANSWERS[Math.floor(Math.random() * W.ANSWERS.length)];
                guesses = []; over = false;
            }
            paint();
            if (over) window.VBFx && VBFx.end(mode === 'free' ? $('pa-new') : null);
        }

        async function share() {
            const won = guesses[guesses.length - 1] === answer;
            const text = L.shareText(T(mode === 'daily' ? 'share_title' : mode === 'six' ? 'six_title' : 'free_title'), mode !== 'free' ? L.puzzleNumber(startedOn) : 0, scores(), won);
            try {
                if (navigator.share) { await navigator.share({ text }); return; }
            } catch (e) { if (e && e.name === 'AbortError') return; }
            try { await navigator.clipboard.writeText(text); say('copied'); } catch (e) { say('nocopy'); }
            paint();
        }

        async function copyResult() {
            const won = guesses[guesses.length - 1] === answer;
            const text = L.copyText(mode !== 'free' ? L.puzzleNumber(startedOn) : 0, scores(), won, 'https://talvera.site/');
            let ok = false;
            try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
                const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
                document.body.append(ta); ta.select();
                try { ok = document.execCommand('copy'); } catch (e2) { /* ok stays false */ }
                ta.remove();
            }
            say(ok ? 'copied_ok' : 'nocopy'); paint();
        }

        // ---- account: keep the streak and today's game on the server too (guests: localStorage only) ----
        let account = null;   // null = unknown yet, true = signed in, false = guest
        let lastSent = '';
        function snapshot() {
            return { stats, daily: load(DAILY_KEY) || { day: 0, guesses: [], over: false }, stats6, daily6: load(DAILY6_KEY) || { day: 0, guesses: [], over: false } };
        }
        function push() {
            if (account !== true) return;
            const body = JSON.stringify(snapshot());
            if (body === lastSent) return;
            lastSent = body;
            fetch('/api/parola.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => { lastSent = ''; });
        }
        async function pull() {
            try {
                const r = await fetch('/api/parola.php', { credentials: 'same-origin' });
                account = r.ok;
                if (!r.ok) { paint(); return; }
                const d = (await r.json()).data;
                if (d && d.stats && d.daily) {
                    const s5 = Object.assign({}, d.stats); delete s5.s6;
                    stats = cleanStats(L.mergeStats(stats, cleanStats(s5))); save(STATS_KEY, stats);
                    stats6 = cleanStats(L.mergeStats(stats6, cleanStats(d.stats.s6))); save(STATS6_KEY, stats6);
                    const m5 = L.mergeDaily(load(DAILY_KEY), d.daily), m6 = L.mergeDaily(load(DAILY6_KEY), d.daily.d6);
                    if (m5 && Array.isArray(m5.guesses)) save(DAILY_KEY, { day: m5.day, guesses: m5.guesses, over: !!m5.over });
                    if (m6 && Array.isArray(m6.guesses)) save(DAILY6_KEY, { day: m6.day, guesses: m6.guesses, over: !!m6.over });
                    const now = mode === 'six' ? m6 : m5;   // today's game may have been played, or gone further, on another device
                    if (mode !== 'free' && now && now.day === today && Array.isArray(now.guesses) && now.guesses.length > guesses.length) start(mode);
                }
                push(); paint();
            } catch (e) { /* offline: stay on localStorage */ }
        }

        // public streak leaderboard (accounts only; the server works the streaks out)
        let top = null;
        function drawTop() {
            if (!top) return;
            const body = $('pa-top-body'); body.textContent = '';
            [['top_cur', top.current, 'streak'], ['top_best', top.best, 'best']].forEach(([k, list, f]) => {
                const h = document.createElement('h3'); h.textContent = T(k); body.append(h);
                if (!list.length) { const p = document.createElement('p'); p.textContent = T('top_none'); body.append(p); return; }
                const ol = document.createElement('ol');
                list.forEach((r) => { const li = document.createElement('li'), a = document.createElement('a'); a.href = '/pages/profilo.php?u=' + encodeURIComponent(r.name); a.textContent = r.name; a.style.color = 'inherit'; li.append(a, ' — ' + r[f]); ol.append(li); });
                body.append(ol);
            });
            $('pa-top').hidden = false;
        }
        fetch('/api/parola_top.php', { credentials: 'same-origin' }).then((r) => r.json()).then((j) => { if (j && j.success) { top = j; drawTop(); } }).catch(() => {});

        $('pa-keys').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) press(b.dataset.k); });
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target.closest && e.target.closest('button, a') && !e.target.classList.contains('pa-key') && (e.key === 'Enter' || e.key === ' ')) return;   // let a focused button or link act
            if (e.key === 'Enter') { e.preventDefault(); press('enter'); }
            else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
            else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
        });
        document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { start(b.dataset.mode); b.blur(); }));   // a focused button would be pressed again by the Enter that sends a word
        $('pa-new').addEventListener('click', (e) => { start('free'); e.currentTarget.blur(); });
        $('pa-copy').addEventListener('click', copyResult);
        $('pa-share').addEventListener('click', (e) => { share(); e.currentTarget.blur(); });
        window.addEventListener('vb-lang', () => { keys.enter.textContent = T('enter'); paint(); drawTop(); });
        start('daily');
        pull();
    });
})();
