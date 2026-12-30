// js/strumenti/testo.js — tidies up a text: lines in order, without copies, broken lines joined, capitals. Pure functions in `api.does`.
(function () {
    'use strict';
    const rows = (f) => (t) => f(t.split('\n')).join('\n');
    const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const does = {
        spaces: (t) => t.replace(/[^\S\n]+/g, ' ').replace(/^ | $/gm, ''),
        empty: rows((l) => l.filter((x) => x.trim())),
        // a text copied from a PDF: one line for each paragraph, and the words cut at the end of a line whole again
        join: (t) => t.split(/\n\s*\n/).map((p) => p.replace(/(\p{Ll})-\n\s*(?=\p{Ll})/gu, '$1').replace(/\s*\n\s*/g, ' ').trim()).join('\n\n'),
        sort: rows((l) => l.sort(order.compare)),
        twice: rows((l) => [...new Set(l)]),
        back: rows((l) => l.reverse()),
        mix: rows((l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }),
        number: rows((l) => l.map((x, i) => `${i + 1}. ${x}`)),
        upper: (t) => t.toUpperCase(),
        lower: (t) => t.toLowerCase(),
        title: (t) => t.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
        phrase: (t) => t.toLowerCase().replace(/(^|[.!?…]\s+|\n)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
        quotes: (t) => t.replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, ''),
    };
    const api = { does };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-testo');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { text: 'Il tuo testo', undo: 'Annulla', copy: 'Copia', copied: 'Copiato', groups: [['Pulire', { spaces: 'Togli gli spazi in più', empty: 'Togli le righe vuote', join: 'Unisci le righe spezzate', quotes: 'Virgolette e trattini semplici' }], ['Righe', { sort: 'Ordine alfabetico', twice: 'Togli i doppioni', back: 'Al contrario', mix: 'Mescola', number: 'Numera' }], ['Maiuscole', { upper: 'TUTTO MAIUSCOLO', lower: 'tutto minuscolo', title: 'Iniziali Maiuscole', phrase: 'Come in una frase' }]], hint: '“Unisci le righe spezzate” sistema i testi copiati da un PDF.', lines: 'righe' }
        : { text: 'Your text', undo: 'Undo', copy: 'Copy', copied: 'Copied', groups: [['Clean', { spaces: 'Remove extra spaces', empty: 'Remove empty lines', join: 'Join broken lines', quotes: 'Plain quotes and dashes' }], ['Lines', { sort: 'Alphabetical order', twice: 'Remove duplicates', back: 'Reverse', mix: 'Shuffle', number: 'Number' }], ['Capitals', { upper: 'ALL CAPITALS', lower: 'all small letters', title: 'Capital Initials', phrase: 'As in a sentence' }]], hint: '"Join broken lines" fixes a text copied from a PDF.', lines: 'lines' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const area = el('textarea', { className: 'input', rows: 10, ariaLabel: T.text, placeholder: T.text }), was = [];
    const count = el('span'), undo = el('button', { type: 'button', className: 'btn small ghost', textContent: T.undo, disabled: true });
    const draw = () => { count.textContent = area.value ? area.value.split('\n').length : 0; undo.disabled = !was.length; };
    const copy = el('button', { type: 'button', className: 'btn small', textContent: T.copy, onclick: async () => { try { await navigator.clipboard.writeText(area.value); copy.textContent = T.copied; setTimeout(() => { copy.textContent = T.copy; }, 1500); } catch (e) { area.select(); } } });
    undo.addEventListener('click', () => { area.value = was.pop(); draw(); });
    area.addEventListener('input', draw);
    root.append(area, el('div', { className: 'tx-row' }, [copy, undo, el('span', { className: 'hint' }, [count, ' ', el('span', { textContent: T.lines })])]),
        ...T.groups.map(([name, set]) => el('div', {}, [el('h3', { textContent: name }), el('div', { className: 'tx-row' }, Object.entries(set).map(([id, textContent]) => el('button', { type: 'button', className: 'btn small ghost', textContent, onclick: () => { const next = does[id](area.value); if (next !== area.value) { was.push(area.value); if (was.length > 30) was.shift(); area.value = next; } draw(); } })))])),
        el('p', { className: 'hint', textContent: T.hint }));
    draw();
})();
