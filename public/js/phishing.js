// js/phishing.js — "Phish or not?": 10 messages (e-mail, SMS, chat) in a mock inbox, the player says phishing or legit, then reads
// the clues. Messages are in js/phishing-data.js (all brands invented). Everything runs in the browser: a learning game, no score
// goes to the server. The rules (no DOM) are at the top and testable from Node. All text goes in with textContent.
(function (root) {
    'use strict';
    const ROUNDS = 10;
    const LEVELS = ['easy', 'hard', 'mix'];
    const TAGS = ['domain', 'link', 'urgency', 'credentials', 'otp', 'payment', 'attachment', 'prize', 'qr', 'ceo', 'spoof', 'friend', 'data', 'greeting'];

    function shuffle(a, rng) {
        a = a.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }

    /** Ten messages of that level: half phishing, half legit, in random order. */
    function buildRound(bank, level, rng) {
        rng = rng || Math.random;
        const pool = level === 'mix' ? bank : bank.filter((s) => s.level === level);
        const half = ROUNDS / 2;
        let list;
        for (let tries = 0; tries < 20; tries++) {   // a round of only e-mails is rare but dull: draw again
            const ph = shuffle(pool.filter((s) => s.phish), rng).slice(0, half);
            const ok = shuffle(pool.filter((s) => !s.phish), rng).slice(0, ROUNDS - ph.length);
            list = shuffle(ph.concat(ok), rng);
            if (new Set(list.map((s) => s.kind)).size > 1) break;
        }
        return list;
    }

    function newGame(bank, level, rng) {
        level = LEVELS.includes(level) ? level : 'mix';
        return { level, list: buildRound(bank, level, rng), i: 0, score: 0, answers: [], done: false };
    }

    /** The player says "phishing" (true) or "legit" (false) for the current message. Returns whether it was right, null after the end. */
    function answer(g, saidPhish) {
        if (g.done) return null;
        const s = g.list[g.i];
        const right = saidPhish === s.phish;
        g.answers.push({ id: s.id, right });
        if (right) g.score++;
        g.i++;
        g.done = g.i >= g.list.length;
        return right;
    }

    /** Clues of the phishing messages taken for legit, most missed first: [[tag, times]]. */
    function missedClues(g) {
        const n = {};
        g.answers.forEach((a, k) => { const s = g.list[k]; if (!a.right && s.phish) for (const t of s.tags) n[t] = (n[t] || 0) + 1; });
        return Object.entries(n).sort((a, b) => b[1] - a[1] || TAGS.indexOf(a[0]) - TAGS.indexOf(b[0]));
    }
    /** Legit messages the player threw away as phishing. */
    const falseAlarms = (g) => g.answers.filter((a, k) => !a.right && !g.list[k].phish).length;
    /** Verdict band for the final score: 0-4, 5-7, 8-9, 10. */
    const rating = (score) => (score >= 10 ? 'r3' : score >= 8 ? 'r2' : score >= 5 ? 'r1' : 'r0');

    /** A body paragraph split into text and links: "[[text|https://x]]" or "[[https://x]]". */
    function splitLinks(text) {
        const out = [];
        const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
        let at = 0, m;
        while ((m = re.exec(text))) {
            if (m.index > at) out.push({ text: text.slice(at, m.index) });
            out.push({ text: m[1], href: m[2] || m[1] });
            at = re.lastIndex;
        }
        if (at < text.length) out.push({ text: text.slice(at) });
        return out;
    }

    const api = { ROUNDS, LEVELS, TAGS, buildRound, newGame, answer, missedClues, falseAlarms, rating, splitLinks };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Phish = api;

    VBI18N.add('it', {
        title: 'Phishing o no? — Talvera · vector-box', desc: 'E-mail, SMS e chat finte ma realistiche: è phishing o è legittimo? Guarda il dominio, il link vero dietro il testo e cosa ti chiedono. 10 messaggi, ognuno spiegato.',
        back: '← Giochi', h1: 'Phishing o no?', new: 'Nuova partita', level: 'Livello', easy: 'Facile', hard: 'Difficile', mix: 'Mix',
        round: 'Messaggio', score: 'Punti', best: 'Record', yes: 'Phishing', no: 'Legittimo', next: 'Avanti', clues: 'Indizi',
        help: 'Ogni messaggio è inventato (marchi, persone e domini non esistono). Passa sopra un link, o tienilo premuto sul telefono, per vedere dove porta davvero; tocca un QR per "inquadrarlo". Poi scegli: phishing o legittimo? I segnali che contano davvero sono due: il dominio del mittente e del link, e cosa ti chiedono di fare.',
        m_pick: 'Phishing o legittimo?', m_right: 'Giusto!', m_wrong: 'Sbagliato.', m_was_p: 'Era phishing.', m_was_l: 'Era legittimo.',
        m_end: 'Fine: {s} su {r}.', m_record: 'Nuovo record!', m_hover: 'Passa sopra un link o tienilo premuto per vedere dove porta.',
        inbox: 'Posta in arrivo', to: 'a: me', sms: 'Messaggi', now: 'ora', attach: 'Allegato', scan: 'Tocca per inquadrare il QR', ctx: 'Situazione',
        link_to: 'Porta a: {u}', file_is: 'File: {f}', qr_to: 'Il QR porta a: {u}',
        sum_title: 'Com\'è andata', sum_missed: 'Gli indizi che ti sono sfuggiti', sum_none: 'Nessun phishing ti è sfuggito.', sum_false: 'Messaggi veri scartati come phishing: {n}. Anche un messaggio strano o scritto male può essere vero: controlla dominio e richiesta prima di buttarlo.',
        sum_rule: 'Regola d\'oro: leggi il dominio da destra (mittente e link) e chiediti cosa vogliono. Password, codici, carta, documenti, soldi o un file da aprire? Non da un link: vai tu sul sito o sull\'app.',
        r0: 'Attenzione: molti messaggi ti hanno fregato. Rileggi gli indizi qui sotto.', r1: 'Non male, ma qualcuno ti è sfuggito.', r2: 'Ottimo occhio!', r3: 'Perfetto: nessun messaggio ti ha ingannato.',
        k_email: 'E-mail', k_sms: 'SMS', k_chat: 'Chat',
        c_domain: 'Dominio sbagliato o somigliante: leggilo da destra, lettera per lettera.', c_link: 'Il testo del link non è dove porta: passa sopra (o tieni premuto) prima di aprire.',
        c_urgency: 'Fretta e minacce ("entro 24 ore", "bloccato"): servono a non farti pensare.', c_credentials: 'Chiede password o login da un link: entra sempre dal sito o dall\'app.',
        c_otp: 'Chiede un codice ricevuto via SMS: i codici non si danno mai a nessuno.', c_payment: 'Chiede un pagamento, anche piccolo, o i dati della carta.',
        c_attachment: 'Allegato pericoloso (.exe, .zip, .html, doppia estensione).', c_prize: 'Premio, regalo o guadagno inatteso: troppo bello per essere vero.',
        c_qr: 'QR code ("quishing"): nasconde il link; controlla il dominio prima di aprirlo.', c_ceo: 'Finto capo o docente con una richiesta insolita e segreta.',
        c_spoof: 'Il nome del mittente si può falsificare (anche negli SMS): conta cosa chiedono.', c_friend: 'Account di un amico rubato: verifica a voce prima di fare qualcosa.',
        c_data: 'Chiede documenti o dati personali (carta d\'identità, IBAN).', c_greeting: 'Saluto generico ed errori di scrittura.',
    });
    VBI18N.add('en', {
        round: 'Message', score: 'Score', best: 'Best', yes: 'Phishing', no: 'Legit', next: 'Next', new: 'New game', clues: 'Clues',
        m_pick: 'Phishing or legit?', m_right: 'Right!', m_wrong: 'Wrong.', m_was_p: 'It was phishing.', m_was_l: 'It was legit.',
        m_end: 'Done: {s} out of {r}.', m_record: 'New record!', m_hover: 'Hover over a link or long-press it to see where it goes.',
        inbox: 'Inbox', to: 'to: me', sms: 'Messages', now: 'now', attach: 'Attachment', scan: 'Tap to scan the QR code', ctx: 'Situation',
        link_to: 'Goes to: {u}', file_is: 'File: {f}', qr_to: 'The QR code goes to: {u}',
        sum_title: 'How it went', sum_missed: 'The clues you missed', sum_none: 'No phishing got past you.', sum_false: 'Real messages thrown away as phishing: {n}. Even an odd or badly written message can be real: check the domain and the request before binning it.',
        sum_rule: 'Golden rule: read the domain from the right (sender and link) and ask what they want. Password, codes, card, ID, money or a file to open? Not from a link: go to the site or app yourself.',
        r0: 'Careful: many messages fooled you. Read the clues below again.', r1: 'Not bad, but some got past you.', r2: 'Great eye!', r3: 'Perfect: no message fooled you.',
        k_email: 'E-mail', k_sms: 'SMS', k_chat: 'Chat',
        c_domain: 'Wrong or lookalike domain: read it from the right, letter by letter.', c_link: 'The link text is not where it goes: hover (or long-press) before opening.',
        c_urgency: 'Hurry and threats ("within 24 hours", "blocked"): they stop you thinking.', c_credentials: 'Asks for a password or login from a link: always go through the site or app.',
        c_otp: 'Asks for a code you got by SMS: codes are never given to anyone.', c_payment: 'Asks for a payment, even a tiny one, or card details.',
        c_attachment: 'Dangerous attachment (.exe, .zip, .html, double extension).', c_prize: 'Unexpected prize, gift or earnings: too good to be true.',
        c_qr: 'QR code ("quishing"): it hides the link; check the domain before opening.', c_ceo: 'Fake boss or teacher with an unusual, secret request.',
        c_spoof: 'A sender name can be faked (in SMS too): what matters is what they ask.', c_friend: 'A friend\'s stolen account: check by voice before doing anything.',
        c_data: 'Asks for documents or personal data (ID card, IBAN).', c_greeting: 'Generic greeting and writing mistakes.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const box = $('ph-device');
        if (!box || !root.PhishData) return;
        const BANK = root.PhishData;
        const KEY = 'vb_phish_best', GAME = 'vb_phish_game';
        let best = {};
        try { best = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* private mode */ }
        let level = 'mix', g, last = null, pinned = false;   // last = {s, said, right} after an answer
        const t = (k, v) => VBLang.t(k, v);
        const L = (s) => s[VBLang.lang] || s.en;
        const T = (o) => (o && typeof o === 'object' ? (o[VBLang.lang] || o.en) : o) || '';
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

        function paint() {
            $('ph-round').textContent = Math.min(g.i + (last || g.done ? 0 : 1), ROUNDS) + '/' + ROUNDS;
            $('ph-score').textContent = String(g.score);
            $('ph-best').textContent = String(best[level] || 0);
            document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
        }

        // the status line at the bottom of the mock screen: where a link / QR really goes
        function reveal(text) { const u = $('ph-url'); u.textContent = text || ''; u.hidden = !text; }
        function linkButton(part) {
            const b = el('button', 'ph-link', part.text);
            b.type = 'button';
            const show = () => reveal(t('link_to', { u: part.href }));
            b.addEventListener('mouseenter', show);
            b.addEventListener('focus', show);
            b.addEventListener('mouseleave', () => { if (!pinned) reveal(''); });
            b.addEventListener('click', () => { pinned = true; show(); });   // a tap on a phone = long-press: shows the target, never opens it
            b.addEventListener('contextmenu', (e) => { e.preventDefault(); pinned = true; show(); });
            return b;
        }
        function paragraph(text) {
            const p = el('p');
            for (const part of splitLinks(text)) p.appendChild(part.href ? linkButton(part) : document.createTextNode(part.text));
            return p;
        }
        // a QR-looking picture made from the URL (not a real QR: nothing to scan with a real phone)
        function qrPicture(url) {
            const NS = 'http://www.w3.org/2000/svg', N = 21;
            const svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('viewBox', `0 0 ${N + 2} ${N + 2}`); svg.setAttribute('aria-hidden', 'true');
            let h = 2166136261;
            for (const c of url) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
            const finder = (x, y) => { const dx = x < 7 ? x : x - (N - 7), dy = y < 7 ? y : y - (N - 7); return Math.max(Math.abs(dx - 3), Math.abs(dy - 3)) !== 2; };
            const inFinder = (x, y) => (x < 7 || x >= N - 7) && (y < 7) || (x < 7 && y >= N - 7);
            const bg = document.createElementNS(NS, 'rect'); bg.setAttribute('width', N + 2); bg.setAttribute('height', N + 2); bg.setAttribute('fill', '#fff'); svg.appendChild(bg);
            for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
                h = Math.imul(h ^ (x * 31 + y), 16777619);
                const on = inFinder(x, y) ? finder(x, y) : (h >>> 7) % 2 === 0;
                if (!on) continue;
                const r = document.createElementNS(NS, 'rect');
                r.setAttribute('x', x + 1); r.setAttribute('y', y + 1); r.setAttribute('width', 1); r.setAttribute('height', 1); r.setAttribute('fill', '#111');
                svg.appendChild(r);
            }
            const b = el('button', 'ph-qr'); b.type = 'button'; b.setAttribute('aria-label', t('scan'));
            b.append(svg, el('span', '', t('scan')));
            b.addEventListener('click', () => { pinned = true; reveal(t('qr_to', { u: url })); });
            return b;
        }

        function drawMessage() {
            pinned = false;
            const s = last ? last.s : g.list[g.i];
            const tx = L(s);
            $('ph-ctx').hidden = !tx.ctx;
            $('ph-ctx').textContent = tx.ctx ? t('ctx') + ': ' + tx.ctx : '';
            box.className = 'ph-device ph-' + s.kind;
            const screen = el('div', 'ph-screen');
            const bar = el('div', 'ph-appbar', s.kind === 'email' ? t('inbox') : s.kind === 'sms' ? t('sms') : s.app);
            screen.appendChild(bar);
            const from = T(s.from);
            if (s.kind === 'email') {
                const head = el('div', 'ph-head');
                head.appendChild(el('div', 'ph-subj', tx.subj));
                const who = el('div', 'ph-from');
                who.append(el('span', 'ph-av', from.charAt(0).toUpperCase()), el('strong', '', from), el('span', 'ph-addr', '<' + s.addr + '>'));
                head.append(who, el('div', 'ph-to', t('to') + ' · ' + t('now')));
                screen.appendChild(head);
                const body = el('div', 'ph-body');
                tx.body.forEach((p) => body.appendChild(paragraph(p)));
                screen.appendChild(body);
            } else {
                const head = el('div', 'ph-thread');
                head.append(el('span', 'ph-av', from.replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase() || '#'), el('strong', '', from));
                if (s.addr !== from) head.appendChild(el('span', 'ph-addr', s.addr));
                screen.appendChild(head);
                const body = el('div', 'ph-bubbles');
                tx.body.forEach((p) => { const b = paragraph(p); b.className = 'ph-bubble'; body.appendChild(b); });
                body.appendChild(el('div', 'ph-time', t('now')));
                screen.appendChild(body);
            }
            if (s.attach) {
                const a = el('button', 'ph-file');
                a.type = 'button';
                a.append(el('span', 'ph-clip', '📎'), el('span', '', T(s.attach)));
                a.setAttribute('aria-label', t('attach') + ': ' + T(s.attach));
                a.addEventListener('click', () => { pinned = true; reveal(t('file_is', { f: T(s.attach) })); });
                screen.appendChild(a);
            }
            if (s.qr) screen.appendChild(qrPicture(s.qr));
            const url = el('div', 'ph-url'); url.id = 'ph-url'; url.hidden = true; url.setAttribute('aria-live', 'polite');
            screen.appendChild(url);
            box.replaceChildren(screen);
        }

        function drawInfo() {
            const info = $('ph-info');
            info.hidden = !last;
            const choose = !last && !g.done;
            $('ph-yes').hidden = !choose; $('ph-no').hidden = !choose;
            if (!last) return;
            const tx = L(last.s);
            info.className = last.right ? 'right' : 'wrong';
            $('ph-verdict').textContent = (last.right ? t('m_right') : t('m_wrong')) + ' ' + t(last.s.phish ? 'm_was_p' : 'm_was_l');
            $('ph-why').textContent = tx.why;
            $('ph-clues').replaceChildren(...tx.clues.map((c) => el('li', '', c)));
        }

        function drawEnd() {
            const end = $('ph-end');
            end.hidden = !g.done;
            if (!g.done) return;
            $('ph-final').textContent = t('m_end', { s: g.score, r: ROUNDS }) + ' ' + t(rating(g.score));
            $('ph-list').replaceChildren(...g.list.map((s, k) => {
                const a = g.answers[k], tx = L(s);
                const li = el('li', a.right ? 'right' : 'wrong');
                li.append(el('span', 'ph-mark', a.right ? '✓' : '✗'), el('span', 'ph-kind', t('k_' + s.kind)),
                    el('span', '', (tx.subj || T(s.from)) + ' — ' + t(s.phish ? 'yes' : 'no')));
                return li;
            }));
            const miss = missedClues(g);
            $('ph-missed').replaceChildren(...(miss.length ? miss.map(([tag, n]) => el('li', '', t('c_' + tag) + (n > 1 ? ' ×' + n : ''))) : [el('li', '', t('sum_none'))]));
            const fa = falseAlarms(g);
            $('ph-false').hidden = !fa;
            $('ph-false').textContent = fa ? t('sum_false', { n: fa }) : '';
        }

        function say() {
            let m = last ? '' : t('m_pick') + ' ' + t('m_hover');
            if (g.done) m = t('m_end', { s: g.score, r: ROUNDS }) + (g.score > 0 && g.score === best[level] && last && last.record ? ' ' + t('m_record') : '');
            $('ph-msg').textContent = m;
        }

        function draw() { drawMessage(); drawInfo(); drawEnd(); say(); paint(); const n = $('ph-next'); n.hidden = !last; n.textContent = t(g.done ? 'new' : 'next'); }

        function pick(saidPhish) {
            if (last || g.done) return;
            const s = g.list[g.i];
            const right = answer(g, saidPhish);
            last = { s, right };
            if (window.VBFx) VBFx.play(right ? 'good' : 'bad');
            if (g.done && g.score > (best[level] || 0)) {
                best[level] = g.score; last.record = true;
                try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) { /* private mode */ }
            }
            draw(); store();
            if (g.done) { $('ph-info').focus({ preventScroll: true }); $('ph-info').scrollIntoView(); VBFx.end(null, false, $('ph-next')); }   // the score comes right after: the button is under it
            else $('ph-next').focus();
        }

        function start(lv) { VBFx.endClear(); if (lv) level = lv; g = newGame(BANK, level); last = null; draw(); store(); }
        /** The game in play is kept: a phone reloads a tab left in the background. */
        function store() { try { localStorage.setItem(GAME, JSON.stringify(g.done ? null : { level, ids: g.list.map((s) => s.id), said: g.answers.map((a, k) => a.right === g.list[k].phish) })); } catch (e) { /* private mode */ } }
        function restore() {
            let o = null;
            try { o = JSON.parse(localStorage.getItem(GAME)); } catch (e) { /* private mode */ }
            const list = o && LEVELS.includes(o.level) && Array.isArray(o.ids) && Array.isArray(o.said) ? o.ids.map((id) => BANK.find((s) => s.id === id)) : [];
            if (list.length !== ROUNDS || !list.every(Boolean) || o.said.length >= ROUNDS) return start();
            level = o.level; g = { level, list, i: 0, score: 0, answers: [], done: false };
            o.said.forEach((x) => answer(g, x === true));
            draw();
        }
        /** The next message from its top: the situation above it is part of the question. */
        function top() { $('ph-device').focus({ preventScroll: true }); $($('ph-ctx').hidden ? 'ph-device' : 'ph-ctx').scrollIntoView(); }

        $('ph-yes').addEventListener('click', () => pick(true));
        $('ph-no').addEventListener('click', () => pick(false));
        $('ph-next').addEventListener('click', () => { if (g.done) start(); else { last = null; draw(); } top(); });
        $('ph-new').addEventListener('click', () => start());
        document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => start(b.dataset.level)));
        window.addEventListener('vb-lang', () => draw());
        restore();
    });
})(typeof window !== 'undefined' ? window : globalThis);
