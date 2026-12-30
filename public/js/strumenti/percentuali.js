// js/strumenti/percentuali.js — percentages, discounts and VAT, each as a sentence to fill in.
(function () {
    'use strict';
    /** "1.234,50", "1,234.50", "19,90", "20%" -> number, NaN when it is not one. */
    function num(s) {
        s = String(s).replace(/[\s€$£%']/g, '');
        const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
        if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
        else if ((s.match(/[.,]/g) || []).length > 1) s = s.replace(/[.,]/g, ''); else s = s.replace(',', '.');
        return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : NaN;
    }
    const ok = (x) => (Number.isFinite(x) ? x : null);
    const calc = {
        of: (p, n) => [ok(n * p / 100)],
        what: (a, n) => [ok(a / n * 100)],
        change: (a, b) => [ok((b - a) / Math.abs(a) * 100)],
        less: (n, p) => [ok(n * (1 - p / 100)), ok(n * p / 100)],
        before: (n, p) => [ok(p < 100 ? n / (1 - p / 100) : NaN)],
        plus: (n, p) => [ok(n * (1 + p / 100)), ok(n * p / 100)],
        minus: (n, p) => [ok(n / (1 + p / 100)), ok(n - n / (1 + p / 100))],
    };
    const api = { num, calc };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-percentuali');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    // {0} and {1} are the fields, the last part is how the result is said ({0} = first result, {1} = second)
    const LIST = it ? [['of', 'Percentuale di un numero', 'Il {0}% di {1} è', [20, 150], '{0}'], ['what', 'Che percentuale è', '{0} su {1} è il', [18, 30], '{0}%'], ['change', 'Aumento o calo', 'Da {0} a {1} cambia del', [80, 100], '{0}%'], ['less', 'Sconto', '{0} con lo sconto del {1}% costa', [59.9, 30], '{0} (risparmi {1})'], ['before', 'Prezzo prima dello sconto', '{0} dopo uno sconto del {1}% costava', [42, 30], '{0}'], ['plus', 'Aggiungere l\'IVA', '{0} più IVA al {1}% fa', [100, 22], '{0} (IVA {1})'], ['minus', 'Togliere l\'IVA', '{0} con IVA al {1}% inclusa, senza è', [122, 22], '{0} (IVA {1})']]
        : [['of', 'Percentage of a number', '{0}% of {1} is', [20, 150], '{0}'], ['what', 'What percentage is it', '{0} out of {1} is', [18, 30], '{0}%'], ['change', 'Increase or decrease', 'From {0} to {1} is a change of', [80, 100], '{0}%'], ['less', 'Discount', '{0} with {1}% off costs', [59.9, 30], '{0} (you save {1})'], ['before', 'Price before a discount', '{0} after {1}% off used to cost', [42, 30], '{0}'], ['plus', 'Add VAT', '{0} plus {1}% VAT is', [100, 22], '{0} (VAT {1})'], ['minus', 'Remove VAT', '{0} including {1}% VAT, without it is', [122, 22], '{0} (VAT {1})']];
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const show = (x) => x.toLocaleString(document.documentElement.lang || 'en', { maximumFractionDigits: 2 });
    /** The pieces of a sentence: the texts stay whole for the translation, `slot(i)` gives what goes in {i}. */
    const fill = (s, slot) => s.split(/(\{\d\})/).filter((x) => x.trim()).map((x) => (/^\{\d\}$/.test(x) ? slot(+x[1]) : el('span', { textContent: x })));
    root.append(...LIST.map(([id, name, sentence, start, said]) => {
        const out = el('output', { className: 'pc-out' });
        const boxes = start.map((v, i) => el('input', { className: 'input', type: 'text', inputMode: 'decimal', autocomplete: 'off', value: show(v), ariaLabel: `${name} ${i + 1}`, oninput: () => draw() }));
        const draw = () => { const n = boxes.map((b) => num(b.value)), r = n.some(Number.isNaN) ? [null] : calc[id](...n); out.replaceChildren(...(r.includes(null) ? ['—'] : fill(said, (i) => el('b', { textContent: show(r[i]) })))); };
        draw();
        return el('section', { className: 'pc-one' }, [el('h3', { textContent: name }), el('p', {}, [...fill(sentence, (i) => boxes[i]), out])]);
    }));
})();
