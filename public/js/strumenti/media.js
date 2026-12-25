// js/strumenti/media.js — grade average: weighted, and the grade still needed for the average you want. Pure functions in `api` (tests/strumenti-nuovi.test.js).
(function () {
    'use strict';
    /** "7", "7,5", "6+", "6-", "7/8", "7½" and an optional weight "8x50" or "8 (50%)" -> {v, w}, or null. */
    function grade(text) {
        const m = /^(\d+(?:[.,]\d+)?)(½|\+|-|\/(\d+))?\s*(?:[x*(]\s*(\d+(?:[.,]\d+)?)\s*%?\)?)?$/i.exec(text.trim());
        if (!m) return null;
        const n = (s) => parseFloat(s.replace(',', '.'));
        let v = n(m[1]);
        if (m[2] === '½') v += 0.5; else if (m[2] === '+') v += 0.25; else if (m[2] === '-') v -= 0.25; else if (m[3]) v = (v + n(m[3])) / 2;
        const w = m[4] === undefined ? 1 : n(m[4]) / (/%/.test(text) || n(m[4]) > 5 ? 100 : 1);
        return w > 0 ? { v, w } : null;
    }
    const read = (text) => {
        const list = [], bad = [];
        for (const p of text.split(/[\n;]+|\s*,\s+|\s+(?![x*(%)])/).map((s) => s.trim()).filter(Boolean)) { const g = grade(p); if (g) list.push(g); else bad.push(p); }
        return { list, bad };
    };
    const average = (list) => { const w = list.reduce((s, g) => s + g.w, 0); return w ? list.reduce((s, g) => s + g.v * g.w, 0) / w : null; };
    /** The grade that each of the next n tests needs so that the average becomes `want`. */
    const needed = (list, want, n) => { const w = list.reduce((s, g) => s + g.w, 0), sum = list.reduce((s, g) => s + g.v * g.w, 0); return (want * (w + n) - sum) / n; };
    const api = { grade, read, average, needed };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-media');
    if (!root) return;
    const it = document.documentElement.lang === 'it', KEY = 'vb_tool_media';
    const T = it ? {
        grades: 'I tuoi voti', ph: '7  6½  8+  5/6  9x50%', help: 'Separati da uno spazio. Vanno bene anche 6½, 7+, 6/7. Un voto che conta la metà si scrive 9x50%.',
        want: 'Media che vuoi', next: 'Verifiche che mancano', avg: 'Media', none: 'Scrivi almeno un voto.', bad: 'Non capisco: ', max: 'Voto massimo',
        need: 'Ti serve almeno', each: 'in ognuna delle prossime verifiche', done: 'Ci arrivi con qualsiasi voto.', no: 'Non basta neanche il voto massimo in tutte: servono più verifiche.', saved: 'I voti restano solo in questo browser.',
    } : {
        grades: 'Your grades', ph: '7  6½  8+  5/6  9x50%', help: 'Separated by a space. 6½, 7+ and 6/7 work too. A grade that counts for half is written 9x50%.',
        want: 'Average you want', next: 'Tests still to come', avg: 'Average', none: 'Write at least one grade.', bad: 'I do not understand: ', max: 'Highest grade',
        need: 'You need at least', each: 'in each of the next tests', done: 'You get there with any grade.', no: 'Not even the highest grade in all of them is enough: you need more tests.', saved: 'The grades stay in this browser only.',
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const num = (value, min, max, step) => el('input', { type: 'number', className: 'input', value, min, max, step, inputMode: 'decimal' });
    const field = (label, input) => el('label', { className: 'md-field' }, [el('span', { textContent: label }), input]);
    let old = {};
    try { old = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* nothing saved */ }
    const text = el('textarea', { className: 'input', rows: 3, placeholder: T.ph, value: old.text || '', spellcheck: false });
    const want = num(old.want || 6, 0, 1000, 'any'), next = num(old.next || 1, 1, 50, 1), max = num(old.max || 10, 1, 1000, 1);
    const out = el('div', { className: 'md-out' });
    out.setAttribute('role', 'status');
    const say = (n) => n.toLocaleString(it ? 'it' : 'en', { maximumFractionDigits: 2 });
    function run() {
        try { localStorage.setItem(KEY, JSON.stringify({ text: text.value, want: want.value, next: next.value, max: max.value })); } catch (e) { /* not saved */ }
        const { list, bad } = read(text.value), avg = average(list), lines = [];
        if (avg === null) lines.push(el('p', { textContent: T.none }));
        else {
            const n = Math.min(50, Math.max(1, parseInt(next.value, 10) || 1)), need = Math.ceil(needed(list, parseFloat(want.value) || 0, n) * 100 - 1e-6) / 100, top = parseFloat(max.value) || 10;
            lines.push(el('p', { className: 'md-big' }, [el('span', { textContent: T.avg }), ' ', el('b', { textContent: say(avg) })]));
            lines.push(need <= 0 ? el('p', { textContent: T.done }) : need > top ? el('p', { textContent: T.no })
                : el('p', {}, [el('span', { textContent: T.need }), ' ', el('b', { textContent: say(need) }), ' ', el('span', { textContent: T.each })]));
        }
        if (bad.length) lines.push(el('p', { className: 'md-bad' }, [el('span', { textContent: T.bad }), ' ', el('span', { textContent: bad.join('  ') })]));
        out.replaceChildren(...lines);
    }
    [text, want, next, max].forEach((x) => x.addEventListener('input', run));
    root.append(field(T.grades, text), el('p', { className: 'hint', textContent: T.help }), el('div', { className: 'md-row' }, [field(T.want, want), field(T.next, next), field(T.max, max)]), out, el('p', { className: 'hint', textContent: T.saved }));
    run();
})();
