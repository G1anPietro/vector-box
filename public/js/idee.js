// public/js/idee.js — the suggestions (pages/idee.php): the form, your own ideas with the answers, the ones to vote; for the admin all of them and the cards to review.
(() => {
    'use strict';
    const lang = document.documentElement.lang === 'it' ? 'it' : 'en';
    const fmt = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

    const L = lang === 'it'
        ? { st: { new: 'inviata', considering: 'in valutazione', planned: 'in programma', done: 'fatta', declined: 'non per ora' }, sent: 'Idea inviata, grazie!', err: 'Non è stato possibile inviarla.', votes: 'voti', vote: 'Vota', voted: 'Votata', save: 'Salva', del: 'Elimina', reply: 'Risposta (facoltativa)', board: 'Metti in bacheca', onBoard: 'In bacheca', warn: 'Il testo sarà pubblico, senza l\u2019autore.', tEn: 'Titolo (EN)', tIt: 'Titolo (IT)', cancel: 'Annulla', guest: 'senza account',
            white: 'bianca', black: 'nera', decks: ['Sempre', 'Attualità', 'Senza filtri (18+)', 'Italia', 'Spagna', 'Francia', 'Germania', 'Regno Unito', 'Stati Uniti', 'Mondo assurdo', 'Meme e brainrot'], deck: 'Mazzo', card: 'Testo', yes: 'Metti nel gioco', no: 'Scarta', change: 'Salva', out: 'Togli dal gioco', inGame: 'nel gioco', none: 'Niente da valutare.', bad: 'Controlla il testo.',
            qDecks: { profonde: 'Profonde', opinioni: 'Opinioni', attualita: 'Attualità', amici: 'Amici', famiglia: 'Famiglia', viaggio: 'Viaggio in macchina', coppia: 'Coppia', appuntamento: 'Primo appuntamento' }, next: 'Seconda domanda, per continuare a parlare (facoltativa)' }
        : { st: { new: 'sent', considering: 'under review', planned: 'planned', done: 'done', declined: 'not for now' }, sent: 'Idea sent, thank you!', err: 'It could not be sent.', votes: 'votes', vote: 'Vote', voted: 'Voted', save: 'Save', del: 'Delete', reply: 'Answer (optional)', board: 'Put on the board', onBoard: 'On the board', warn: 'The text will be public, without the author.', tEn: 'Title (EN)', tIt: 'Title (IT)', cancel: 'Cancel', guest: 'no account',
            white: 'white', black: 'black', decks: ['Always', 'News', 'No filter (18+)', 'Italy', 'Spain', 'France', 'Germany', 'United Kingdom', 'United States', 'Absurd world', 'Memes and brainrot'], deck: 'Deck', card: 'Text', yes: 'Put in the game', no: 'Discard', change: 'Save', out: 'Take out of the game', inGame: 'in the game', none: 'Nothing to review.', bad: 'Check the text.',
            qDecks: { profonde: 'Deep', opinioni: 'Opinions', attualita: 'In the news', amici: 'Friends', famiglia: 'Family', viaggio: 'Car journey', coppia: 'Couple', appuntamento: 'First date' }, next: 'Second question, to go on talking (optional)' };
    const idList = document.getElementById('id-list'), idForm = document.getElementById('id-form'), idText = document.getElementById('id-text');
    const idMsg = document.getElementById('id-msg');
    const count = () => { document.getElementById('id-count').textContent = idText.value.length + '/500'; };
    idText.addEventListener('input', count);
    count();
    async function api(body) {
        const r = await fetch('../api/news_ideas.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        return r.json().catch(() => ({ success: false }));
    }
    const own = (text) => { const p = el('p', '', text); p.translate = false; return p; };   // people's words are not translated
    function ideaCard(i, admin) {
        const c = el('article', 'nv-card');
        c.append(own(i.text));
        const m = el('div', 'nv-meta');
        m.append(el('span', 'nv-status', L.st[i.status] || i.status));
        if (admin) { const w = el('span', '', i.username || L.guest); if (i.username) w.translate = false; m.append(w); }
        m.append(el('span', '', fmt.format(new Date(i.created_at * 1000))));
        c.append(m);
        if (i.reply) c.append(own('→ ' + i.reply));
        if (i.votes) m.append(el('span', '', i.votes + ' ' + L.votes));
        const box = el('div', 'nv-admin');
        let late = null;
        if (admin) {
            const sel = el('select');
            Object.entries(L.st).forEach(([k, v]) => { const o = el('option', '', v); o.value = k; if (k === i.status) o.selected = true; sel.append(o); });
            const rep = el('input'); rep.maxLength = 300; rep.placeholder = L.reply; rep.value = i.reply || '';
            const sv = el('button', '', L.save); sv.type = 'button';
            sv.addEventListener('click', async () => { const d = await api({ action: 'set', id: i.id, status: sel.value, reply: rep.value }); if (d.success) loadIdeas(); });
            box.append(sel, rep, sv);
            if (['considering', 'planned', 'done'].includes(i.status)) {
                if (i.on_board) m.append(el('span', 'nv-status', '\u2713 ' + L.onBoard));
                const bb = el('button', '', L.board); bb.type = 'button';
                const form = el('div', 'nv-admin'); form.hidden = true;
                const te = el('input'), ti = el('input'); te.maxLength = ti.maxLength = 80; te.placeholder = L.tEn; ti.placeholder = L.tIt;
                te.value = ti.value = Array.from(i.text).slice(0, 60).join('');
                const go = el('button', '', L.board), no = el('button', '', L.cancel); go.type = no.type = 'button';
                go.addEventListener('click', async () => { const d = await api({ action: 'to_board', id: i.id, title_en: te.value, title_it: ti.value }); if (d.success) loadIdeas(); });
                no.addEventListener('click', () => { form.hidden = true; });
                form.append(el('p', 'muted', '\u26A0 ' + L.warn), te, ti, go, no);
                bb.addEventListener('click', () => { form.hidden = !form.hidden; });
                box.append(bb);
                late = form;
            }
        }
        const dl = el('button', '', L.del); dl.type = 'button';
        dl.addEventListener('click', async () => { const d = await api({ action: 'delete', id: i.id }); if (d.success) loadIdeas(); });
        box.append(dl);
        if (late) box.append(late);
        c.append(box);
        return c;
    }
    function pubCard(i) {
        const c = el('article', 'nv-card');
        c.append(own(i.text));
        const m = el('div', 'nv-meta');
        m.append(el('span', 'nv-status', L.st[i.status] || i.status));
        c.append(m);
        if (i.reply) c.append(own('→ ' + i.reply));
        const b = el('button', 'nv-vote');
        b.type = 'button';
        const paint = (voted, n) => { b.textContent = '▲ ' + (voted ? L.voted : L.vote) + ' · ' + n; b.setAttribute('aria-pressed', String(voted)); };
        paint(i.voted, i.votes);
        b.addEventListener('click', async () => { const d = await api({ action: 'vote', id: i.id }); if (d.success) paint(d.voted, d.votes); });
        c.append(b);
        return c;
    }
    // ---- the admin: what people wrote for a game: the cards of "Cards Without Shame", the questions of "Awkward questions" (these have a second line, next) ----
    const REVIEW = [
        { box: 'id-cards', url: '../api/vergogna_carte.php', get: '', max: 130, decks: L.decks.map((name, n) => [n, name]) },
        { box: 'id-questions', url: '../api/domande.php', get: '?all=1', max: 200, decks: Object.entries(L.qDecks) },
    ];
    function cardBox(k, from) {
        const c = el('article', 'nv-card'), m = el('div', 'nv-meta'), box = el('div', 'nv-admin'), msg = el('p');
        const text = el('input'), next = el('input'), deck = el('select');
        text.value = k.text; text.maxLength = next.maxLength = from.max; text.setAttribute('aria-label', L.card);
        next.value = k.next || ''; next.placeholder = L.next; next.setAttribute('aria-label', L.next);
        from.decks.forEach(([id, name]) => { const o = el('option', '', name); o.value = id; o.selected = id === k.deck; deck.append(o); });
        deck.setAttribute('aria-label', L.deck);
        msg.setAttribute('role', 'status');
        m.append(el('span', 'nv-status', k.status === 'ok' ? '\u2713 ' + L.inGame : L.st.new), el('span', '', L[k.kind]), el('span', '', k.lang), el('span', '', fmt.format(new Date(k.created_at * 1000))));
        const button = (label, status) => {
            const b = el('button', '', label);
            b.type = 'button';
            b.addEventListener('click', async () => {
                const r = await fetch(from.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: k.id, status, deck: from.decks[deck.selectedIndex][0], text: text.value, next: next.value }) });
                if (r.ok) loadCards(from); else msg.textContent = L.bad;
            });
            return b;
        };
        box.append(text, ...('next' in k ? [next] : []), deck, button(k.status === 'ok' ? L.change : L.yes, 'ok'), button(k.status === 'ok' ? L.out : L.no, 'no'), msg);
        c.append(m, box);
        return c;
    }
    async function loadCards(from) {
        const d = await fetch(from.url + from.get, { cache: 'no-store' }).then((r) => r.json());
        const box = document.getElementById(from.box);
        box.hidden = false;
        box.querySelector('.nv-list').replaceChildren(...(d.cards.length ? d.cards.map((k) => cardBox(k, from)) : [el('p', 'muted', L.none)]));
    }

    async function loadIdeas() {
        try {
            const r = await fetch('../api/news_ideas.php', { cache: 'no-store' });
            const d = await r.json();
            if (!d.success) return;
            document.getElementById('id-login').hidden = !d.guest;
            document.getElementById('id-mine').hidden = !d.ideas.length;
            if (d.admin) REVIEW.forEach(loadCards);
            idList.replaceChildren(...d.ideas.map(i => ideaCard(i, d.admin)));
            const pub = d.admin ? [] : d.public;
            document.getElementById('id-pub-title').hidden = !pub.length;
            document.getElementById('id-pub').replaceChildren(...pub.map(pubCard));
        } catch (e) { /* offline: the list stays as it was */ }
    }
    idForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        idMsg.textContent = '';
        const d = await api({ text: idText.value });
        idMsg.textContent = d.success ? L.sent : (d.error || L.err);
        if (d.success) { idText.value = ''; count(); loadIdeas(); }
    });
    loadIdeas();
})();
