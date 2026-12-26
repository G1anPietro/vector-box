// js/conosci.js — How well do you know me?: ten questions about you, a link, the friends guess (api/conosci.php keeps the answers and judges).
// The questions are in assets/conosci/domande.json (five languages). The secret of your quiz and the quizzes you have played stay on this device.
(function (root) {
    'use strict';
    const TOTAL = 10;
    const isId = (s) => /^[A-Za-z0-9_-]{22}$/.test(s);

    /** The questions in a random order, the first ten are the quiz. `skip` changes one with the next unused: it goes to the end, so it comes back only after all the others. */
    function deck(ids, rng) {
        const rand = rng || Math.random, a = [...ids];
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return { list: a, skip(at) { const old = a[at]; a[at] = a.splice(TOTAL, 1)[0]; a.push(old); } };
    }
    /** What is saved on the device, whatever is in the storage; the quizzes played go when they end. */
    function saved(raw, now) {
        let r = null;
        try { r = JSON.parse(raw); } catch (e) { /* damaged: from zero */ }
        r = r && typeof r === 'object' ? r : {};
        const played = {};
        for (const [id, p] of Object.entries(r.played || {})) if (isId(id) && p && p.until > now && Array.isArray(p.right) && Array.isArray(p.answers) && Array.isArray(p.questions)) played[id] = p;
        return { mine: r.mine && isId(r.mine.id) && isId(r.mine.token) ? r.mine : null, played };
    }

    const api = { TOTAL, isId, deck, saved };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Conosci = api;
    VBI18N.add('it', {
        title: 'Quanto mi conosci? — Talvera · vector-box', desc: 'Rispondi a dieci domande buffe su di te, manda il link agli amici e guarda chi ti conosce davvero. Gratis, senza account.',
        back: '← Giochi', h1: 'Quanto mi conosci?',
        lead: 'Dieci domande buffe su di te. Poi mandi il link agli amici: loro provano a indovinare che cosa hai risposto, e tu vedi chi ti conosce davvero.',
        lead_friend: ' ha risposto a dieci domande. Indovini che cosa ha detto?',
        name: 'Come ti chiami?', name_note: 'Basta un soprannome.', go: 'Comincia', send: 'Manda le risposte',
        step: 'Domanda {n} di {t}', step_friend: ': che cosa ha risposto?', other: 'Cambia domanda', prev: 'Indietro', wait: 'Un attimo…', retry: 'Riprova',
        ready: 'Il tuo quiz è pronto', ready_note: 'Manda questo link. Le tue risposte le vede solo chi ha già provato a indovinarle.', link: 'Il link del tuo quiz', share: 'Condividi', copy: 'Copia il link', copied: 'Copiato', no_copy: 'Non riesco a copiare: seleziona il link a mano.',
        share_text: 'Quanto mi conosci? Dieci domande su di me, vediamo quante ne indovini.',
        who: 'Chi ha giocato', nobody: 'Ancora nessuno. Il link non si manda da solo.', refresh: 'Aggiorna', yours: 'Le tue risposte',
        until: 'Il quiz si cancella da solo il {d}.', del: 'Cancella il quiz', del_sure: 'Cancello il quiz e i risultati? Il link non funzionerà più.', no_save: 'Questo browser non salva niente: se chiudi la pagina perdi i risultati.',
        score: '{k} su {n}', r0: 'Ma vi siete mai visti?', r1: 'Vi conoscete, ma non esageriamo.', r2: 'Noti i dettagli. Oppure spii.', r3: 'Tutte giuste. Mette un po\' paura.',
        how: 'Com\'è andata', real: 'Risposta: ', make: 'Fai il tuo quiz',
        e_gone: 'Questo quiz non c\'è più: è scaduto o chi l\'ha fatto l\'ha cancellato.', e_name_taken: 'Qualcuno ha già giocato con questo nome. Scrivine un altro.', e_full: 'Hanno già giocato in cento. Il quiz è al completo.',
        e_bad_name: 'Scrivi un nome.', e_slow_down: 'Troppe richieste: riprova tra qualche minuto.', e_net: 'Il server non risponde. Riprova.',
    });
    VBI18N.add('en', {
        lead: 'Ten silly questions about you. Then you send the link to your friends: they try to guess what you answered, and you see who really knows you.',
        go: 'Start', lead_friend: ' answered ten questions. Can you guess what they said?', send: 'Send the answers',
        step: 'Question {n} of {t}', step_friend: ': what was the answer?', wait: 'One moment…', retry: 'Try again',
        copied: 'Copied', no_copy: 'Cannot copy: select the link by hand.', share_text: 'How well do you know me? Ten questions about me, let us see how many you guess.',
        nobody: 'Nobody yet. The link does not send itself.', until: 'The quiz deletes itself on {d}.', del_sure: 'Delete the quiz and its results? The link will stop working.', no_save: 'This browser saves nothing: if you close the page you lose the results.',
        score: '{k} out of {n}', r0: 'Have you two ever met?', r1: 'You know each other, but let us not exaggerate.', r2: 'You notice the details. Or you spy.', r3: 'All of them right. A little scary.',
        real: 'Answer: ',
        e_gone: 'This quiz is gone: it has expired or whoever made it deleted it.', e_name_taken: 'Somebody has already played with this name. Write another one.', e_full: 'A hundred people have played already. The quiz is full.',
        e_bad_name: 'Write a name.', e_slow_down: 'Too many requests: try again in a few minutes.', e_net: 'The server does not answer. Try again.',
    });

    document.addEventListener('DOMContentLoaded', async () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), KEY = 'vb_conosci', API = '../api/conosci.php';
        const VIEWS = ['start', 'ask', 'mine', 'end'];
        let store = saved(null, 0), keeps = true, Q = null;
        let quiz = null;      // the friend's quiz: { id, name, questions, expires_at }; null when it is about you
        let cards = null, at = 0, picks = [], name = '', view = '', err = '', busy = false, results = null, done = null;
        try { store = saved(localStorage.getItem(KEY), Date.now() / 1000); } catch (e) { keeps = false; }
        const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { keeps = false; } };
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const words = (tag, cls, text) => { const e = el(tag, cls, text); e.translate = false; e.lang = VBLang.ui; return e; };   // a question or an answer: already in the right language
        const person = (text) => { const e = el('b', '', text); e.translate = false; return e; };
        const text = (id) => (Q[id] && (Q[id][VBLang.ui] || Q[id].en)) || ['?', '?', '?', '?', '?'];
        const ids = () => (quiz ? quiz.questions : cards.list.slice(0, TOTAL));

        async function call(body, query) {
            let r, j;
            try {
                r = await fetch(API + (query || ''), body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' });
                j = await r.json();
            } catch (e) { return { code: 'net' }; }
            return j.success ? j : { code: ['gone', 'name_taken', 'full', 'bad_name', 'slow_down'].includes(j.code) ? j.code : 'net' };
        }

        function show(v, focus) {
            view = v; paint();
            const f = focus && $(focus);
            if (f) f.focus({ preventScroll: true });
            $('kn-top').scrollIntoView({ block: 'nearest' });
        }
        function answers(list, mine, right) {
            return list.map((id, i) => {
                const t = text(id), li = el('li');
                li.append(words('span', '', t[0]));
                if (!right || mine[i] === right[i]) li.append(words('strong', right ? 'ok' : '', (right ? '✓ ' : '') + t[mine[i] + 1]));
                else { const p = el('span', '', T('real')); p.append(words('strong', '', t[right[i] + 1])); li.append(words('strong', 'no', '✗ ' + t[mine[i] + 1]), p); }
                return li;
            });
        }
        function paint() {
            for (const v of VIEWS) $('kn-' + v).hidden = v !== view;
            $('kn-err').textContent = err ? T('e_' + err) : '';
            if (view === 'start') {
                if (quiz) $('kn-lead').replaceChildren(person(quiz.name), T('lead_friend')); else $('kn-lead').textContent = T('lead');
                $('kn-go').textContent = T(busy ? 'wait' : picks.length === TOTAL ? 'send' : 'go');
                $('kn-go').disabled = busy;
            } else if (view === 'ask') {
                const last = at >= TOTAL, step = $('kn-step');
                if (last) { step.textContent = ''; $('kn-q').textContent = busy ? T('wait') : ''; $('kn-q').translate = true; $('kn-q').removeAttribute('lang'); $('kn-options').replaceChildren(); } else {
                    const t = text(ids()[at]);
                    step.replaceChildren(el('span', '', T('step', { n: at + 1, t: TOTAL })));
                    if (quiz) { const s = el('span'); s.append(person(quiz.name), T('step_friend')); step.append(' · ', s); }
                    $('kn-q').textContent = t[0]; $('kn-q').translate = false; $('kn-q').lang = VBLang.ui;
                    $('kn-options').replaceChildren(...t.slice(1).map((x, n) => { const b = words('button', '', x); b.type = 'button'; if (picks[at] === n) b.setAttribute('aria-pressed', 'true'); b.addEventListener('click', () => pick(n)); return b; }));
                }
                $('kn-other').hidden = !!quiz || last;
                $('kn-prev').disabled = at === 0 || busy;
                $('kn-retry').hidden = !last || busy;
            } else if (view === 'mine') {
                $('kn-link').value = location.href.split('#')[0].split('?')[0] + '#' + store.mine.id;
                $('kn-share').hidden = !navigator.share;
                $('kn-nosave').hidden = keeps;
                const plays = results ? results.plays : [];
                $('kn-plays').replaceChildren(...plays.map((p) => { const li = el('li'), who = el('span', '', p.name); who.translate = false; li.append(who, el('b', '', p.score + '/' + TOTAL)); return li; }));
                $('kn-nobody').hidden = !results || plays.length > 0;
                $('kn-yours').replaceChildren(...(results ? answers(results.answers.map((a) => a[0]), results.answers.map((a) => a[1])) : []));
                $('kn-until').textContent = results ? T('until', { d: new Date(results.expires_at * 1000).toLocaleDateString(VBLang.ui, { day: 'numeric', month: 'long' }) }) : '';
            } else if (view === 'end') {
                const k = done.score;
                $('kn-score').textContent = T('score', { k, n: TOTAL });
                $('kn-say').textContent = T(k < 4 ? 'r0' : k < 7 ? 'r1' : k < TOTAL ? 'r2' : 'r3');
                $('kn-how').replaceChildren(...answers(done.questions, done.answers, done.right));
            }
        }

        function pick(n) {
            picks[at] = n; at++;
            if (at < TOTAL) return show('ask', 'kn-q');
            return send();
        }
        async function send() {
            if (busy) return;
            busy = true; err = ''; show('ask', 'kn-q');
            const r = await call(quiz ? { action: 'play', id: quiz.id, name, answers: picks } : { action: 'create', name, answers: ids().map((id, i) => [id, picks[i]]) });
            busy = false;
            if (r.code) {
                err = r.code;
                return r.code === 'name_taken' || r.code === 'bad_name' ? show('start', 'kn-name') : show('ask', 'kn-retry');
            }
            if (quiz) {
                done = { score: r.score, right: r.right, answers: picks, questions: quiz.questions, until: quiz.expires_at };
                store.played[quiz.id] = done; save(); show('end', 'kn-score');
            } else { store.mine = { id: r.id, token: r.token }; save(); results = null; show('mine', 'kn-ready'); refresh(); }
        }
        async function refresh() {
            const r = await call({ action: 'results', ...store.mine });
            if (view !== 'mine') return;
            if (r.code === 'gone') { store.mine = null; save(); err = 'gone'; return begin(); }
            if (r.code) err = r.code; else { results = r; if (err !== 'gone') err = ''; }   // "gone" is about the link just opened
            paint();
        }
        /** The first screen about you: your quiz if there is one, otherwise the ten questions. */
        function begin() {
            quiz = null; picks = []; at = 0; results = null; cards = deck(Object.keys(Q));
            if (store.mine) { show('mine'); refresh(); } else show('start');
        }
        async function open() {
            const id = decodeURIComponent(location.hash.slice(1));
            err = '';
            if (!isId(id) || (store.mine && store.mine.id === id)) return begin();
            if (store.played[id]) { done = store.played[id]; return show('end'); }
            const r = await call(null, '?id=' + id);
            if (r.code) { err = r.code; return begin(); }
            quiz = { ...r, id }; picks = []; at = 0;
            show('start');
        }

        $('kn-start').addEventListener('submit', (e) => {
            e.preventDefault();
            name = $('kn-name').value.trim();
            err = name ? '' : 'bad_name';
            if (err) { paint(); $('kn-name').focus(); } else if (picks.length === TOTAL) send(); else show('ask', 'kn-q');
        });
        $('kn-other').addEventListener('click', () => { cards.skip(at); picks[at] = undefined; show('ask', 'kn-q'); });
        $('kn-prev').addEventListener('click', () => { at--; err = ''; show('ask', 'kn-q'); });
        $('kn-retry').addEventListener('click', send);
        $('kn-share').addEventListener('click', async () => { try { await navigator.share({ text: T('share_text'), url: $('kn-link').value }); } catch (e) { /* closed without sending */ } });
        $('kn-copy').addEventListener('click', async () => {
            let ok = true;
            try { await navigator.clipboard.writeText($('kn-link').value); } catch (e) { ok = false; $('kn-link').select(); }
            $('kn-copied').textContent = T(ok ? 'copied' : 'no_copy');
        });
        $('kn-refresh').addEventListener('click', refresh);
        $('kn-del').addEventListener('click', async () => {
            if (!confirm(T('del_sure'))) return;
            const r = await call({ action: 'delete', ...store.mine });
            if (r.code && r.code !== 'gone') { err = r.code; return paint(); }
            store.mine = null; save(); err = '';
            if (location.hash) history.replaceState(null, '', location.pathname + location.search);
            begin();
        });
        $('kn-make').addEventListener('click', () => { history.pushState(null, '', location.pathname + location.search); err = ''; begin(); });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && view === 'mine') refresh(); });
        addEventListener('hashchange', () => { if (Q) open(); });
        addEventListener('vb-lang', () => { if (view) paint(); });

        try { Q = await (await fetch('../assets/conosci/domande.json')).json(); } catch (e) { $('kn-err').textContent = T('e_net'); return; }
        open();
    });
})(typeof window !== 'undefined' ? window : globalThis);
