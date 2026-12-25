// js/subnet.js — Subnetting rush (pages/subnet.html). The server asks and judges (api/subnet.php): this file only draws, keeps the
// clock on screen and remembers the best score per level in localStorage. Texts from the server go in with textContent.
(function () {
    'use strict';
    const API = '/api/subnet.php';
    VBI18N.add('it', {
        title: 'Subnetting rush — Talvera · vector-box', desc: 'Subnetting rush: 90 secondi di esercizi IPv4 per studenti di informatica. Indirizzo di rete e broadcast, host utilizzabili, maschere e CIDR, stessa subnet, VLSM. Ogni risposta con il calcolo in binario.',
        back: '← Giochi', new: 'Nuova partita', level: 'Livello', easy: 'Facile', medium: 'Medio', hard: 'Difficile',
        time: 'Tempo', score: 'Punti', streak: 'Serie', best: 'Record', answer: 'La tua risposta', send: 'OK', skip: 'Salta', yes: 'Sì', no: 'No',
        intro: 'Scegli il livello e premi Nuova partita: 90 secondi, più risposte giuste che puoi.',
        help: 'Ogni risposta giusta vale 10 punti, più 2 per ogni risposta giusta di fila prima di lei (fino a +10). Scrivi gli indirizzi come 192.168.1.0 (va bene anche /24 o la maschera dopo), i numeri con o senza spazi. Invio manda, Salta mostra la soluzione. Facile: solo /8 /16 /24; Medio: qualsiasi prefisso; Difficile: prefissi strani e VLSM.',
        h_ip: 'Un indirizzo, es. 10.1.2.0', h_net: 'Indirizzo e prefisso, es. 10.1.2.64/26 o 10.1.2.64 255.255.255.192', h_mask: 'Una maschera, es. 255.255.255.0',
        h_cidr: 'Un prefisso, es. /24', h_int: 'Un numero', h_yesno: 'Sì o No (tasti S/Y o N)',
        m_format: 'Non ho capito la risposta: guarda l\'esempio sotto.', m_right: 'Giusto! +{p}', m_wrong: 'Sbagliato: era {c}', m_skip: 'Saltata: era {c}',
        m_over: 'Tempo! {s} punti, {r} giuste su {t}.', m_saved: ' Nuovo record in classifica!', m_guest: ' Accedi per entrare in classifica.',
        m_err: 'Connessione persa: riprova.', m_start: 'Via!',
    });
    VBI18N.add('en', {
        h_ip: 'An address, e.g. 10.1.2.0', h_net: 'Address and prefix, e.g. 10.1.2.64/26 or 10.1.2.64 255.255.255.192', h_mask: 'A mask, e.g. 255.255.255.0',
        intro: 'Pick a level and press New game: 90 seconds, as many right answers as you can.',
        h_cidr: 'A prefix, e.g. /24', h_int: 'A number', h_yesno: 'Yes or No (keys Y or N)',
        m_format: 'I could not read that answer: see the example below.', m_right: 'Right! +{p}', m_wrong: 'Wrong: it was {c}', m_skip: 'Skipped: it was {c}',
        m_over: 'Time! {s} points, {r} right out of {t}.', m_saved: ' New best on the leaderboard!', m_guest: ' Log in to enter the leaderboard.',
        m_err: 'Connection lost: try again.', m_start: 'Go!',
    });
    // what the phone keyboard should look like for each kind of answer
    const MODE = { ip: 'decimal', mask: 'decimal', int: 'numeric', cidr: 'text', net: 'text' };

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const form = $('sn-form'), input = $('sn-answer'), yesno = $('sn-yesno');
        const lvls = [...document.querySelectorAll('[data-level]')];
        let level = 'easy', q = null, busy = false, endAt = 0, tick = null, playing = false;
        let msg = null;   // [key, vars] so it is redrawn when the language changes
        const say = (k, v, extra) => { msg = [k, v, extra]; $('sn-msg').textContent = k ? VBLang.t(k, v) + (extra ? VBLang.t(extra) : '') : ''; };
        const bestKey = () => 'vb_subnet_best_' + level;
        const getBest = () => { try { return +localStorage.getItem(bestKey()) || 0; } catch (e) { return 0; } };
        const paint = (j) => {
            if (j) { $('sn-score').textContent = String(j.score); $('sn-streak').textContent = String(j.streak); }
            $('sn-best').textContent = String(getBest());
        };
        const lock = () => lvls.forEach((b) => { b.disabled = playing; });   // the level cannot change during a game
        const hint = () => { $('sn-hint').textContent = q ? VBLang.t('h_' + q.input) : ''; };

        async function call(body) {
            const r = await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            return { status: r.status, j: await r.json().catch(() => null) };
        }

        function show(question) {
            q = question;
            $('sn-prompt').textContent = q ? q.prompt : VBLang.t('intro');
            const yn = !!q && q.input === 'yesno';
            form.hidden = !q || yn;
            yesno.hidden = !yn;
            input.value = '';
            input.inputMode = q ? (MODE[q.input] || 'text') : 'text';
            hint();
            if (q && !yn) input.focus();
        }

        let retryAt = 0;
        function clock() {
            const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
            $('sn-time').textContent = String(left);
            if (left === 0 && playing && !busy && Date.now() >= retryAt) finish();
        }

        function over(f) {
            playing = false; lock(); clearInterval(tick); show(null);
            $('sn-time').textContent = '0';
            if (f.score > getBest()) { try { localStorage.setItem(bestKey(), String(f.score)); } catch (e) { /* private mode */ } }
            paint();
            say('m_over', { s: f.score, r: f.right, t: f.total }, f.improved ? 'm_saved' : (f.saved || !f.score ? '' : 'm_guest'));
            if (window.VBScores) VBScores.show('subnet', level);
            if (f.saved) import('/js/traguardi.js').then((m) => m.check()).catch(() => {});
            VBFx.end($('sn-new'), true);
        }

        async function finish() {
            busy = true;
            retryAt = Date.now() + 5000;   // no answer: again in 5 seconds
            try { const { j } = await call({ action: 'finish' }); if (!j || !j.success) throw new Error('finish'); over(j.final); }
            catch (e) { say('m_err'); }
            busy = false;
        }

        async function start() {
            if (busy) return;
            VBFx.endClear();
            busy = true; clearInterval(tick);
            $('sn-last').hidden = true; say(null);
            try {
                const { j } = await call({ action: 'start', level, lang: VBLang.lang });
                if (!j || !j.success) throw new Error('start');
                playing = true; lock(); retryAt = 0; endAt = Date.now() + j.left * 1000;
                paint(j); show(j.question); say('m_start');
                tick = setInterval(clock, 250); clock();
            } catch (e) { say('m_err'); }
            busy = false;
        }

        async function answer(value) {
            if (busy || !playing || !q) return;
            busy = true;
            try {
                const { status, j } = await call({ action: 'answer', answer: value });
                if (status === 400 && j && j.code === 'format') { say('m_format'); input.focus(); return; }
                if (!j || !j.success) throw new Error('answer');
                if (j.correct !== undefined) {
                    $('sn-last').hidden = false;
                    $('sn-last').classList.toggle('ok', j.right);
                    $('sn-last-head').textContent = q.prompt;
                    $('sn-explain').textContent = j.explain;
                    say(j.right ? 'm_right' : (value === null ? 'm_skip' : 'm_wrong'), { p: j.points, c: j.correct });
                    paint(j);
                    endAt = Date.now() + j.left * 1000;   // the server's clock wins
                }
                if (j.over) { busy = false; over(j.final); return; }
                show(j.question);
            } catch (e) { say('m_err'); }
            finally { busy = false; }
        }

        form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value.trim(); if (v) answer(v); });
        $('sn-skip').addEventListener('click', () => answer(null));
        yesno.addEventListener('click', (e) => { const b = e.target.closest('[data-yn]'); if (b) answer(b.dataset.yn); });
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || !q || q.input !== 'yesno' || e.target === input) return;
            const k = e.key.toLowerCase();
            if (k === 's' || k === 'y') answer('si'); else if (k === 'n') answer('no');
        });
        $('sn-new').addEventListener('click', start);
        lvls.forEach((b) => b.addEventListener('click', () => {
            level = b.dataset.level;
            lvls.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            paint();
            if (window.VBScores) VBScores.show('subnet', level);
        }));
        window.addEventListener('vb-lang', () => { if (msg) say(msg[0], msg[1], msg[2]); hint(); if (!q) $('sn-prompt').textContent = VBLang.t('intro'); });
        paint(); show(null);
        if (window.VBScores) VBScores.show('subnet', level);
    });
})();
