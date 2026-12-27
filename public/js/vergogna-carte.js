// public/js/vergogna-carte.js — the admin's list of all the cards of "Cards Without Shame" (pages/vergogna-carte.php): filters, "take out", "to review" and a comment, saved at once; "Save" also keeps the point reached, and the page opens there the next time.
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it', lang = it ? 'it' : 'en';
    const L = it
        ? { off: 'Togli', look: 'Da riguardare', decks: ['Sempre', 'Attualità', '18+', 'Italia', 'Spagna', 'Francia', 'Germania', 'Regno Unito', 'Stati Uniti', 'Mondo assurdo', 'Meme e brainrot'], white: 'bianca', black: 'nera', won: (c) => `vinte ${c.won} su ${c.played}`, note: 'Commento', write: 'Cosa non va, o come la vorresti', saved: 'Salvato.', unsaved: 'Commento non ancora salvato.', here: 'Salvato. La prossima volta riparti da qui.', back: 'Riparti da dove avevi salvato.', count: (n, all, off, look, note) => `${n} carte su ${all}. Tolte: ${off}. Da riguardare: ${look}. Commenti: ${note}.`, err: 'Non salvato: riprova.', load: 'Non è stato possibile caricare le carte.' }
        : { off: 'Take out', look: 'To review', decks: ['Always', 'News', '18+', 'Italy', 'Spain', 'France', 'Germany', 'United Kingdom', 'United States', 'Absurd world', 'Memes and brainrot'], white: 'white', black: 'black', won: (c) => `won ${c.won} out of ${c.played}`, note: 'Comment', write: 'What is wrong, or how you would like it', saved: 'Saved.', unsaved: 'Comment not saved yet.', here: 'Saved. The next time you start from here.', back: 'You start from where you saved.', count: (n, all, off, look, note) => `${n} cards of ${all}. Taken out: ${off}. To review: ${look}. Comments: ${note}.`, err: 'Not saved: try again.', load: 'The cards could not be loaded.' };
    const $ = (id) => document.getElementById(id);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const list = $('vc-list'), count = $('vc-count'), said = $('vc-said'), bar = $('vc-bar');
    let cards = [], shown = 0;

    const total = () => { count.textContent = L.count(shown, cards.length, cards.filter((c) => c.mark === 'off').length, cards.filter((c) => c.mark === 'look').length, cards.filter((c) => c.note).length); };
    const send = async (body) => { const r = await fetch('../api/vergogna_carte.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null); return !!r && r.ok; };
    async function keep(c) {   // the comment of a card, if it changed
        const note = (c.draft ?? c.note).trim();
        if (note === c.note) return true;
        if (!await send({ kind: c.kind, card: c.en, note })) return false;
        c.note = note; total();
        return true;
    }

    function row(c) {
        const li = el('li'); li.card = c;
        const line = el('div', 'vc-row'), buttons = {};
        const paint = () => {
            li.className = c.kind + ' ' + c.mark;
            for (const m in buttons) buttons[m].setAttribute('aria-pressed', String(c.mark === m));
        };
        line.append(el('span', 'muted', [L[c.kind], L.decks[c.deck], c.played ? L.won(c) : ''].filter(Boolean).join(', ')));
        for (const m of ['look', 'off']) {
            const b = buttons[m] = el('button', '', L[m]);
            b.type = 'button';
            b.addEventListener('click', async () => {
                const mark = c.mark === m ? '' : m;
                Object.values(buttons).forEach((x) => { x.disabled = true; });
                const ok = await send({ kind: c.kind, card: c.en, mark });
                Object.values(buttons).forEach((x) => { x.disabled = false; });
                b.focus();
                said.textContent = ok ? L.saved : L.err;
                if (!ok) return;
                c.mark = mark;   // the row stays where it is, also when the filter would hide it: a wrong tap is undone at once
                paint(); total();
            });
            line.append(b);
        }
        const box = el('div', 'vc-note'), area = el('textarea'), open = el('button', '', L.note);
        open.type = 'button';
        area.maxLength = 500; area.rows = 2; area.placeholder = L.write; area.setAttribute('aria-label', L.note + ': ' + c[lang]);
        area.value = c.draft ?? c.note;   // a filter draws the rows again: what is not saved yet stays
        const show = (on) => { box.hidden = !on; open.setAttribute('aria-expanded', String(on)); };
        open.addEventListener('click', () => { show(box.hidden); if (!box.hidden) area.focus(); });
        area.addEventListener('input', () => { c.draft = area.value; said.textContent = L.unsaved; });
        area.addEventListener('change', async () => { said.textContent = await keep(c) ? L.saved : L.err; });
        show(!!area.value);
        line.append(open);
        box.append(area);
        li.append(el('span', 'vc-text', c[lang]), line, box);
        paint();
        return li;
    }

    function draw() {
        const q = $('vc-q').value.trim().toLowerCase(), kind = $('vc-kind').value, deck = $('vc-deck').value, mark = $('vc-mark').value, sort = $('vc-sort').value;
        let rows = cards.filter((c) => (!kind || c.kind === kind) && (!deck || String(c.deck) === deck) && (!mark || (mark === 'note' ? c.note : (c.mark || 'none') === mark)) && (!q || c[lang].toLowerCase().includes(q)));
        if (sort) rows = rows.filter((c) => c.played).sort((a, b) => (sort === 'best' ? b.score - a.score : a.score - b.score) || b.played - a.played);
        shown = rows.length;
        list.replaceChildren(...rows.map(row));
        total();
    }
    $('vc-save').addEventListener('click', async () => {
        const under = bar.getBoundingClientRect().bottom + 10, li = [...list.children].find((x) => x.getBoundingClientRect().bottom > under);
        let ok = true;
        for (const c of cards) if (!await keep(c)) ok = false;
        if (li && !await send({ place: cards.indexOf(li.card) })) ok = false;
        said.textContent = ok ? L.here : L.err;
    });
    $('vc-filters').addEventListener('submit', (e) => e.preventDefault());
    $('vc-filters').addEventListener('input', draw);
    fetch('../api/vergogna_carte.php?all=1', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
        cards = d.cards; draw();
        const li = d.place && [...list.children].find((x) => x.card === cards[d.place]);
        if (li) { document.fonts.ready.then(() => li.scrollIntoView({ behavior: 'instant' })); said.textContent = L.back; }
    }).catch(() => { count.textContent = L.load; });
})();
