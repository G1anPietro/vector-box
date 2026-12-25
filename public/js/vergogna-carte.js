// public/js/vergogna-carte.js — the admin's list of all the cards of "Cards Without Shame" (pages/vergogna-carte.php): filters, "take out" and "to review", saved at every tap.
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it', lang = it ? 'it' : 'en';
    const L = it
        ? { off: 'Togli', look: 'Da riguardare', decks: ['Sempre', 'Attualità', '18+', 'Italia'], white: 'bianca', black: 'nera', won: (c) => `vinte ${c.won} su ${c.played}`, count: (n, all, off, look) => `${n} carte su ${all}. Tolte: ${off}. Da riguardare: ${look}.`, err: 'Non salvato: riprova.', load: 'Non è stato possibile caricare le carte.' }
        : { off: 'Take out', look: 'To review', decks: ['Always', 'News', '18+', 'Italy'], white: 'white', black: 'black', won: (c) => `won ${c.won} out of ${c.played}`, count: (n, all, off, look) => `${n} cards of ${all}. Taken out: ${off}. To review: ${look}.`, err: 'Not saved: try again.', load: 'The cards could not be loaded.' };
    const $ = (id) => document.getElementById(id);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const list = $('vc-list'), count = $('vc-count');
    let cards = [], shown = 0;

    const total = () => { count.textContent = L.count(shown, cards.length, cards.filter((c) => c.mark === 'off').length, cards.filter((c) => c.mark === 'look').length); };

    function row(c) {
        const li = el('li'), line = el('div', 'vc-row'), buttons = {};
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
                const r = await fetch('../api/vergogna_carte.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: c.kind, card: c.en, mark }) }).catch(() => null);
                Object.values(buttons).forEach((x) => { x.disabled = false; });
                b.focus();
                if (!r || !r.ok) { count.textContent = L.err; return; }
                c.mark = mark;   // the row stays where it is, also when the filter would hide it: a wrong tap is undone at once
                paint(); total();
            });
            line.append(b);
        }
        li.append(el('span', 'vc-text', c[lang]), line);
        paint();
        return li;
    }

    function draw() {
        const q = $('vc-q').value.trim().toLowerCase(), kind = $('vc-kind').value, deck = $('vc-deck').value, mark = $('vc-mark').value, sort = $('vc-sort').value;
        let rows = cards.filter((c) => (!kind || c.kind === kind) && (!deck || String(c.deck) === deck) && (!mark || (c.mark || 'none') === mark) && (!q || c[lang].toLowerCase().includes(q)));
        if (sort) rows = rows.filter((c) => c.played).sort((a, b) => (sort === 'best' ? b.score - a.score : a.score - b.score) || b.played - a.played);
        shown = rows.length;
        list.replaceChildren(...rows.map(row));
        total();
    }
    $('vc-filters').addEventListener('submit', (e) => e.preventDefault());
    $('vc-filters').addEventListener('input', draw);
    fetch('../api/vergogna_carte.php?all=1', { cache: 'no-store' }).then((r) => r.json()).then((d) => { cards = d.cards; draw(); }).catch(() => { count.textContent = L.load; });
})();
