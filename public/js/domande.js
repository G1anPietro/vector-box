// public/js/domande.js — "Awkward questions" (pages/domande.html) and "First date" (pages/appuntamento.html, <body class="date">): one card at a time, a start for talking.
// No votes, no answers, no points. The cards are in assets/domande/carte.json, the approved ones of the people in api/domande.php (the last copy stays on the phone).
// What the phone remembers (localStorage): the cards already seen and the decks (vb_domande), the same and the five to prepare (vb_appuntamento).
(function (root) {
    'use strict';
    const DECKS = ['profonde', 'opinioni', 'attualita', 'amici', 'famiglia', 'viaggio', 'coppia', 'appuntamento'];   // the same ids as QUESTION_DECKS in api/domande_lib.php
    const START = DECKS.slice(0, 6);   // a couple and a first date turn on their own decks

    const one = (list, rnd) => list[Math.floor(rnd() * list.length)];
    /** The next card. seen: the ids already shown, in order; pos: the one on the table (before the end after a step back). pool: the ids that can come out.
     *  A card comes back only when the whole pool has been seen. */
    function next({ seen, pos }, pool, rnd = Math.random) {
        if (pos < seen.length - 1) return { seen, pos: pos + 1 };
        const now = seen[pos];
        let left = pool.filter((id) => !seen.includes(id));
        if (!left.length) {
            seen = seen.filter((id) => id === now || !pool.includes(id));
            left = pool.filter((id) => id !== now);
        }
        if (left.length) seen = [...seen, one(left, rnd)];
        return { seen, pos: seen.length - 1 };
    }
    /** Five first-date cards to read before going out: an easy one, then deeper and deeper. */
    function five(cards, rnd = Math.random) {
        const out = [];
        for (const ok of [(c) => c.easy, (c) => c.stage === 1, (c) => c.stage === 2, (c) => c.stage === 2, (c) => c.stage === 3]) {
            const left = cards.filter((c) => c.deck === 'appuntamento' && ok(c) && !out.includes(c));
            if (left.length) out.push(one(left, rnd));
        }
        return out;
    }
    /** The biggest text that stays inside a box: { size, lines }. width(text, size): how wide it is written. */
    function fitText(text, box, [max, min], width) {
        for (let size = max; ; size -= 2) {
            const lines = [''];
            for (const w of text.split(' ')) {
                const longer = (lines[lines.length - 1] + ' ' + w).trim();
                if (width(longer, size) <= box.w || !lines[lines.length - 1]) lines[lines.length - 1] = longer; else lines.push(w);
            }
            if (size <= min || lines.length * size * 1.2 <= box.h && lines.every((l) => width(l, size) <= box.w)) return { size, lines };
        }
    }

    const api = { DECKS, START, next, five, fitText };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    VBI18N.add('en', {
        d_profonde: 'Deep', d_opinioni: 'Opinions', d_attualita: 'In the news', d_amici: 'Friends', d_famiglia: 'Family', d_viaggio: 'Car journey', d_coppia: 'Couple', d_appuntamento: 'First date',
        s_1: 'Break the ice', s_2: 'Get to know', s_3: 'Go deeper',
        count: 'Questions in these decks: {n}', last_deck: 'At least one deck stays on.', again: 'You have seen them all: they start again.', none: 'The questions could not be loaded: check the connection and open the page again.',
        sent: 'Sent, thank you! It comes out after somebody has read it.', not_sent: 'It was not sent: check the connection.', bad: 'Write between 10 and 200 characters.', many: 'Too many questions for today: try again tomorrow.', saved: 'Image saved.', no_share: 'It could not be shared.',
    });
    VBI18N.add('it', {
        d_profonde: 'Profonde', d_opinioni: 'Opinioni', d_attualita: 'Attualità', d_amici: 'Amici', d_famiglia: 'Famiglia', d_viaggio: 'Viaggio in macchina', d_coppia: 'Coppia', d_appuntamento: 'Primo appuntamento',
        s_1: 'Rompere il ghiaccio', s_2: 'Conoscersi', s_3: 'Più a fondo',
        count: 'Domande in questi mazzi: {n}', last_deck: 'Almeno un mazzo resta acceso.', again: 'Le avete viste tutte: si ricomincia.', none: 'Non riesco a caricare le domande: controlla la connessione e riapri la pagina.',
        sent: 'Inviata, grazie! Esce dopo che qualcuno l’ha letta.', not_sent: 'Non è partita: controlla la connessione.', bad: 'Scrivi da 10 a 200 caratteri.', many: 'Troppe domande per oggi: riprova domani.', saved: 'Immagine salvata.', no_share: 'Non riesco a condividerla.',
        title: 'Domande scomode: una carta e si comincia a parlare — Talvera', desc: 'Una domanda alla volta, grande, da leggere con il telefono in mezzo al tavolo. Poi il telefono si mette via e si parla.', h1: 'Domande scomode',
        t_title: 'Primo appuntamento: di cosa parlare — Talvera', t_desc: 'Domande per il primo appuntamento: cinque da preparare prima, una facile per i silenzi, e qualche consiglio breve.', t_h1: 'Primo appuntamento',
        night: 'Modalità notte', back: 'Carta precedente', info: 'Informazioni', go: 'Prossima', share: 'Condividi',
        decks: 'Scegli i mazzi', propose: 'Proponi una domanda', p_label: 'La tua domanda, o una frase su cui litigare (10-200 caratteri)', p_who: 'Esce per tutti dopo che chi gestisce il sito l’ha letta, senza il tuo nome.', send: 'Invia',
        to_date: 'Hai un primo appuntamento? C’è una pagina apposta', to_all: 'Tutte le altre domande', stages: 'A che punto siete', help: 'Aiuto, silenzio',
        p_h: 'Preparati prima', p_lead: 'Leggine cinque prima di uscire: una facile, poi si sale. Non impararle, ne bastano due.', p_more: 'Altre cinque', tips: 'Consigli brevi',
        tip1: 'Rispondi anche tu alla domanda che fai: se no è un interrogatorio.', tip2: 'Non sai cosa dire? Parti da quello che avete intorno: il locale, il piatto, la gente.', tip3: 'La domanda dopo sta quasi sempre dentro la risposta: ascolta quella.', tip4: 'Niente ex e niente stipendio, almeno la prima sera.',
    });

    const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v);
    const date = document.body.classList.contains('date'), KEY = date ? 'vb_appuntamento' : 'vb_domande', OWN = 'vb_domande_own';
    const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
    const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window: it lasts for this page */ } };
    const say = (x) => ((x && (x[VBLang.ui] || x.en)) || '').replace(/ (?=[?!:;»])|(?<=«) /g, '\u00a0');   // French: the mark stays with its word
    const label = (c) => T(date && c.stage ? 's_' + c.stage : 'd_' + c.deck);

    let file = [], cards = new Map(), me = { seen: [], pos: 0, decks: START, stage: 1, five: [], ...load(KEY) };
    const list = () => [...cards.values()], now = () => cards.get(me.seen[me.pos]);
    const pool = () => list().filter((c) => (date ? c.deck === 'appuntamento' && (c.stage || 2) === me.stage : me.decks.includes(c.deck))).map((c) => c.id);   // a card of the people has no stage: the middle one

    // ---------- the card ----------
    const card = $('q-card'), text = $('q-text'), more = $('q-next'), info = $('q-info'), about = $('q-about'), said = $('q-said');
    /** The question as big as its card allows; when not even the smallest fits, the card grows. */
    function fit() {
        card.style.height = '';
        for (let size = Math.min(76, card.clientWidth * 0.125); ; size -= 1) {
            text.style.fontSize = size + 'px';
            if (card.scrollHeight <= card.clientHeight) return;
            if (size <= 24) { card.style.height = 'auto'; return; }
        }
    }
    function open(on) {
        info.hidden = !on;
        about.setAttribute('aria-expanded', String(on));
        fit();
    }
    function draw(from = 0) {
        const c = now();
        card.hidden = $('q-do').hidden = false;
        if (!c) { text.textContent = T('none'); $('q-do').hidden = true; fit(); return; }
        $('q-deck').textContent = label(c);
        text.textContent = say(c.q); more.textContent = say(c.next);
        info.querySelector('p').textContent = say(c.info);
        info.querySelector('ul').replaceChildren(...(c.src || []).map((s) => {
            const li = document.createElement('li'), a = document.createElement('a');
            a.href = s.u; a.target = '_blank'; a.rel = 'noopener'; a.textContent = s.t;
            li.append(a);
            return li;
        }));
        if (document.activeElement === about && !c.info) $('q-go').focus();
        about.hidden = !c.info;
        $('q-back').disabled = !me.pos;
        open(false);
        if (from && !matchMedia('(prefers-reduced-motion: reduce)').matches) $('q-words').animate([{ opacity: 0, transform: `translateX(${from * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }
    function move(state, from) { Object.assign(me, state); store(KEY, me); draw(from); }
    function forward(ids = pool()) {
        const before = me.seen.length, end = me.pos === before - 1, state = next(me, ids);
        said.textContent = end && state.seen.length <= before && ids.length > 1 ? T('again') : '';
        if (new URLSearchParams(location.search).has('c')) history.replaceState(history.state, '', location.pathname);
        move(state, 1);
    }
    const back = () => { if (me.pos) { said.textContent = ''; move({ pos: me.pos - 1 }, -1); } };

    $('q-go').addEventListener('click', () => forward());
    $('q-back').addEventListener('click', back);
    about.addEventListener('click', () => open(info.hidden));
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, summary') || !now()) return;
        if (e.key === 'ArrowRight') forward();
        else if (e.key === 'ArrowLeft') back();
        else if (e.key === 'Escape' && !info.hidden) { open(false); about.focus(); }
    });
    let from = null;
    card.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
    card.addEventListener('touchend', (e) => {
        if (!from || !now()) return;
        const dx = e.changedTouches[0].clientX - from.clientX, dy = e.changedTouches[0].clientY - from.clientY;
        from = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx < 0) forward(); else back(); }
    }, { passive: true });
    let width = 0;
    addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (cards.size) fit(); } });   // on a phone the height changes while scrolling: the words stay as they are
    document.fonts.ready.then(() => { if (cards.size) fit(); });

    // ---------- share: a picture as tall as a phone ----------
    async function picture(c) {
        const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), css = getComputedStyle(document.documentElement), colour = (n) => css.getPropertyValue(n).trim();
        const font = (weight, size) => { g.font = `${weight} ${size}px Onest, system-ui, sans-serif`; }, width = (weight) => (t, size) => { font(weight, size); return g.measureText(t).width; };
        canvas.width = 1080; canvas.height = 1920;
        g.fillStyle = colour('--night'); g.fillRect(0, 0, 1080, 1920);
        const sky = new Image();
        sky.src = document.documentElement.classList.contains('night') ? '../assets/desk/sfondo-notte.svg' : '../assets/desk/sfondo.svg';
        await Promise.allSettled([document.fonts.load('800 80px Onest'), sky.decode().then(() => g.drawImage(sky, -1200, 0, 3072, 1920))]);   // without the landscape: the plain ground
        g.fillStyle = colour('--win'); g.beginPath(); g.roundRect(70, 260, 940, 1300, 36); g.fill();
        const q = fitText(say(c.q), { w: 800, h: say(c.next) ? 800 : 1000 }, [112, 40], width(800)), n = fitText(say(c.next), { w: 800, h: 190 }, [48, 30], width(500));
        const write = (lines, size, x, y) => { for (const l of lines) { y += size * 1.2; g.fillText(l, x, y - size * 0.25); } return y; };
        g.fillStyle = colour('--ink-2'); font(700, 36); g.fillText($('q-deck').textContent, 140, 370);   // from the page: js/lingue.js has translated it
        g.fillStyle = colour('--ink'); font(800, q.size);
        const tall = q.lines.length * q.size * 1.2, below = say(c.next) ? 50 + n.lines.length * n.size * 1.2 : 0, y = write(q.lines, q.size, 140, 420 + (1080 - tall - below) / 2);
        g.fillStyle = colour('--ink-2'); font(500, n.size); write(n.lines, n.size, 140, y + 50);
        g.fillStyle = '#fff'; font(800, 54); g.textAlign = 'center'; g.fillText('talvera.site', 540, 1670);
        return new Promise((done) => canvas.toBlob(done, 'image/png'));
    }
    const shareButton = $('q-share');
    shareButton.addEventListener('click', async () => {
        const c = now();
        if (!c) return;
        shareButton.disabled = true; said.textContent = '';
        try {
            const file = new File([await picture(c)], 'talvera.png', { type: 'image/png' }), data = { files: [file], text: 'https://talvera.site' + location.pathname + (c.id[0] === 'u' ? '' : '?c=' + c.id) };
            if (navigator.canShare && navigator.canShare(data)) await navigator.share(data);
            else {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(file); a.download = file.name; a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                said.textContent = T('saved');
            }
        } catch (e) { if (e.name !== 'AbortError') said.textContent = T('no_share'); }
        shareButton.disabled = false;
    });

    // ---------- the general page: the decks, a proposal ----------
    function drawDecks() {
        $('q-decks').replaceChildren(...DECKS.filter((d) => list().some((c) => c.deck === d)).map((d) => {
            const l = document.createElement('label'), box = document.createElement('input'), name = document.createElement('span');
            box.type = 'checkbox'; box.checked = me.decks.includes(d); name.textContent = T('d_' + d);
            box.addEventListener('change', () => {
                const on = DECKS.filter((x) => (x === d ? box.checked : me.decks.includes(x)));
                if (!list().some((c) => on.includes(c.deck))) { box.checked = true; $('q-count').textContent = T('last_deck'); return; }
                me.decks = on; store(KEY, me);
                $('q-count').textContent = T('count', { n: pool().length });
                if (!on.includes(now().deck)) { me.pos = me.seen.length - 1; forward(); }   // the card on the table is of a deck that is now off
            });
            l.append(box, name);
            return l;
        }));
        $('q-count').textContent = T('count', { n: pool().length });
    }
    if (!date) {
        $('q-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const field = $('q-mine'), out = $('q-sent'), send = e.submitter || $('q-form').querySelector('button');
            if (field.value.trim().length < 10) { out.textContent = T('bad'); return; }
            send.disabled = true;
            const r = await fetch('../api/domande.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: field.value, l: VBLang.ui }) }).catch(() => null);
            send.disabled = false;
            out.textContent = T(!r ? 'not_sent' : r.ok ? 'sent' : r.status === 429 ? 'many' : r.status === 400 ? 'bad' : 'not_sent');
            if (r && r.ok) field.value = '';
        });
    }

    // ---------- the first date: the stage, the help, the five to read before ----------
    function drawDate() {
        $('q-stages').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.stage === me.stage)));
        $('q-five').replaceChildren(...me.five.map((id) => cards.get(id)).filter(Boolean).map((c) => {
            const li = document.createElement('li'), q = document.createElement('b'), n = document.createElement('span');
            q.textContent = say(c.q); n.textContent = say(c.next);
            li.append(q, n);
            return li;
        }));
    }
    if (date) {
        $('q-stages').addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            me.stage = +b.dataset.stage; me.pos = me.seen.length - 1;
            forward(); drawDate();
        });
        $('q-help').addEventListener('click', () => { me.pos = me.seen.length - 1; forward(list().filter((c) => c.easy).map((c) => c.id)); });
        $('q-more5').addEventListener('click', () => { me.five = five(list()).map((c) => c.id); store(KEY, me); drawDate(); });
    }

    // ---------- start ----------
    function gather() {   // the cards of the site and the ones of the people in this language
        const own = load(OWN);
        cards = new Map([...file, ...(own.l === VBLang.ui ? own.cards : []).map((c) => ({ id: c.id, deck: c.deck, q: { en: c.text }, next: { en: c.next } }))].map((c) => [c.id, c]));
    }
    async function people() {
        const l = VBLang.ui, d = await fetch('../api/domande.php?l=' + l).then((r) => r.json()).catch(() => null);
        if (!d || !d.success || l !== VBLang.ui) return;
        store(OWN, { l, cards: d.cards });
        gather(); lists();
    }
    const lists = () => { if (date) drawDate(); else drawDecks(); };
    (async () => {
        try { file = await (await fetch('../assets/domande/carte.json', { cache: 'no-cache' })).json(); } catch (e) { draw(); return; }   // no-cache: asks every time if it changed, so a new deck arrives at once
        gather();
        const asked = new URLSearchParams(location.search).get('c'), current = me.seen[me.pos];
        me.seen = me.seen.filter((id) => cards.has(id)); me.pos = Math.max(0, me.seen.indexOf(current));   // a card taken off the site
        let same = false;
        try { same = !!sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, '1'); } catch (e) { /* as above */ }
        if (asked && cards.has(asked) && !(date && cards.get(asked).deck !== 'appuntamento')) {
            me.seen = [...me.seen.filter((id) => id !== asked), asked]; me.pos = me.seen.length - 1; move({}, 0);
        } else if (same && now()) draw();   // the page was only loaded again: the card people are talking about stays
        else { me.pos = Math.max(0, me.seen.length - 1); move(next(me, pool()), 0); }
        if (date && !me.five.some((id) => cards.has(id))) { me.five = five(list()).map((c) => c.id); store(KEY, me); }
        lists();
        addEventListener('vb-lang', () => { gather(); if (!now()) forward(); else draw(); lists(); people(); });
        people();
    })();
})(typeof window !== 'undefined' ? window : globalThis);
