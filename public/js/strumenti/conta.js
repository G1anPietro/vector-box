// js/strumenti/conta.js — text counter: words, characters, sentences, reading and speaking time, the words used most. Pure functions in `api`.
(function () {
    'use strict';
    const words = (s) => s.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];
    // the little words that would always win (Italian, English, Spanish, French, German)
    const LITTLE = new Set(('il lo la i gli le un uno una di a da in con su per tra fra e o ma che è non si al del della dei delle nel nella alla dal sul come più anche sono ha ho se ci mi ti the of and to is it that was for on are as with his they at be this have from or had by not but what all were we when your can an el los las y es en por con para una se del lo como más pero sus le les des du de et est dans que qui sur pas au aux der die das und ist nicht ein eine zu den dem mit von auf für im sich').split(' '));
    function count(s) {
        const w = words(s), by = new Map();
        for (const x of w) { const k = x.toLowerCase(); if (k.length > 2 && !LITTLE.has(k)) by.set(k, (by.get(k) || 0) + 1); }
        return {
            words: w.length, chars: [...s].length, noSpaces: [...s.replace(/\s/g, '')].length,
            sentences: (s.match(/[^.!?…]*[\p{L}\p{N}][^.!?…]*(?:[.!?…]+|$)/gu) || []).length,
            paragraphs: s.split(/\n\s*\n/).filter((p) => p.trim()).length,
            read: w.length / 230, speak: w.length / 130,   // minutes: silent reading, speaking to a class
            top: [...by].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8),
        };
    }
    const time = (min) => { const s = Math.round(min * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const api = { words, count, time };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-conta');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { text: 'Il tuo testo', ph: 'Scrivi o incolla il testo…', words: 'parole', chars: 'caratteri', noSpaces: 'senza spazi', sentences: 'frasi', paragraphs: 'paragrafi', read: 'per leggerlo', speak: 'per dirlo a voce', top: 'Parole che usi di più', limit: 'Limite di parole' }
        : { text: 'Your text', ph: 'Type or paste the text…', words: 'words', chars: 'characters', noSpaces: 'without spaces', sentences: 'sentences', paragraphs: 'paragraphs', read: 'to read it', speak: 'to say it aloud', top: 'Words you use most', limit: 'Word limit' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const text = el('textarea', { className: 'input', rows: 9, placeholder: T.ph });
    const limit = el('input', { className: 'input', type: 'number', min: 0, max: 100000, placeholder: '300', inputMode: 'numeric' });
    const bar = el('progress', { hidden: true });
    bar.setAttribute('aria-label', T.limit);
    const grid = el('dl', { className: 'ct-grid' }), top = el('div', { className: 'ct-top' });
    const put = {};
    for (const k of ['words', 'chars', 'noSpaces', 'sentences', 'paragraphs', 'read', 'speak']) { put[k] = el('dd'); grid.append(el('div', {}, [put[k], el('dt', { textContent: T[k] })])); }
    function run() {
        const c = count(text.value), max = parseInt(limit.value, 10) || 0;
        for (const k in put) put[k].textContent = k === 'read' || k === 'speak' ? time(c[k]) : c[k].toLocaleString(it ? 'it' : 'en');
        bar.hidden = !max;
        if (max) { bar.max = max; bar.value = Math.min(max, c.words); }
        put.words.classList.toggle('over', max > 0 && c.words > max);
        top.replaceChildren(...(c.top.length ? [el('h3', { textContent: T.top }), el('p', { translate: false }, c.top.map(([w, n]) => el('span', { className: 'ct-word', textContent: w + ' ×' + n })))] : []));
    }
    [text, limit].forEach((x) => x.addEventListener('input', run));
    root.append(el('label', { className: 'md-field' }, [el('span', { textContent: T.text }), text]), el('label', { className: 'md-field ct-limit' }, [el('span', { textContent: T.limit }), limit]), bar, grid, top);
    run();
})();
