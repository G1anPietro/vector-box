// js/strumenti/equazioni.js — first and second degree equations, with the steps as they are written at school. Exact: fractions and square roots, no rounding.
(function () {
    'use strict';
    const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
    const frac = (n, d = 1) => { const g = gcd(n, d) * (d < 0 ? -1 : 1); return [n / g, d / g]; };
    const show = ([n, d]) => (d === 1 ? String(n) : `${n}/${d}`).replace('-', '−');
    /** One side of an equation -> [x² , x, number] as fractions; null when something is not understood. */
    function side(s) {
        const sum = [[0, 1], [0, 1], [0, 1]], add = (k, n, d) => { sum[k] = frac(sum[k][0] * d + n * sum[k][1], sum[k][1] * d); };
        const re = /([+-]?)(\d+(?:\.\d+)?)?(?:\/(\d+))?\*?(x(?:\^?2)?)?(?:\/(\d+))?/y;
        for (let at = 0; at < s.length; at = re.lastIndex) {
            re.lastIndex = at; const m = re.exec(s);
            if (!m || !m[0] || (!m[2] && !m[4]) || (!m[2] && m[3]) || (at && !m[1]) || m[3] === '0' || m[5] === '0' || (!m[4] && m[5])) return null;
            const [whole, dec = ''] = (m[2] || '1').split('.');
            if (whole.length + dec.length > 7 || (m[3] || '').length > 5 || (m[5] || '').length > 5) return null;   // beyond this the numbers would no longer be exact
            add(!m[4] ? 2 : m[4] === 'x' ? 1 : 0, +(whole + dec) * (m[1] === '-' ? -1 : 1), 10 ** dec.length * (m[3] || 1) * (m[5] || 1));
        }
        return sum;
    }
    /** "2x² - 3x + 1 = 0" -> whole numbers { a, b, c }, or null */
    function read(text) {
        const s = text.toLowerCase().replace(/²/g, '^2').replace(/[−–]/g, '-').replace(/,/g, '.').replace(/[·×]/g, '*').replace(/\s+/g, ''), two = s.split('=');
        if (two.length > 2 || two.some((x) => !x)) return null;
        const l = side(two[0]), r = side(two[1] || '0');
        if (!l || !r) return null;
        const k = l.map((x, i) => frac(x[0] * r[i][1] - r[i][0] * x[1], x[1] * r[i][1])), m = k.reduce((t, x) => t * x[1] / gcd(t, x[1]), 1), n = k.map((x) => x[0] * m / x[1]), g = n.reduce(gcd) * (n.find(Boolean) < 0 ? -1 : 1);
        return n.every((x) => Number.isSafeInteger(x) && Math.abs(x) < 2 ** 25) ? { a: n[0] / g || 0, b: n[1] / g || 0, c: n[2] / g || 0 } : null;
    }
    /** √n = out·√in */
    function radical(n) { let out = 1; for (let i = 2; i * i <= n; i++) while (n % (i * i) === 0) { n /= i * i; out *= i; } return [out, n]; }
    const poly = (a, b, c) => { let s = ''; for (const [n, x] of [[a, 'x²'], [b, 'x'], [c, '']]) if (n) s += (s ? (n < 0 ? ' − ' : ' + ') : n < 0 ? '−' : '') + (Math.abs(n) === 1 && x ? '' : Math.abs(n)) + x; return s || '0'; };
    const par = (n) => (n < 0 ? `(−${-n})` : String(n));
    /** { kind: 'all' | 'none' | 'one' | 'two' | 'complex', x: [texts], about: [numbers], steps: [[name, text]] } */
    function solve({ a, b, c }) {
        const steps = [['form', `${poly(a, b, c)} = 0`]];
        if (!a) {
            if (!b) return { kind: c ? 'none' : 'all', x: [], about: [], steps };
            const x = show(frac(-c, b));
            if (c) steps.push(['move', `${poly(0, b, 0)} = ${show([-c, 1])}`]);
            if (b !== 1) steps.push(['divide', `x = ${show([-c, 1])} / ${par(b)} = ${x}`]);
            return { kind: 'one', x: [x], about: [-c / b], steps };
        }
        const d = b * b - 4 * a * c, [out, left] = radical(Math.abs(d));
        steps.push(['delta', `Δ = b² − 4ac = ${par(b)}² − 4·${par(a)}·${par(c)} = ${show([d, 1])}`]);
        if (!d) { const x = show(frac(-b, 2 * a)); steps.push(['formula', `x = −b / 2a = ${show([-b, 1])} / ${2 * a} = ${x}`]); return { kind: 'one', x: [x], about: [-b / 2 / a], steps }; }
        steps.push(['formula', `x = (−b ± √Δ) / 2a = (${show([-b, 1])} ± √${d < 0 ? `(−${-d})` : d}) / ${2 * a}`]);
        const r = Math.sqrt(Math.abs(d));
        if (d > 0 && left === 1) { const two = [-1, 1].map((s) => frac(-b + s * out, 2 * a)).sort((p, q) => p[0] / p[1] - q[0] / q[1]); return { kind: 'two', x: two.map(show), about: two.map(([n, k]) => n / k), steps }; }
        const g = gcd(gcd(b, out), 2 * a), k = out / g, den = 2 * a / g, rad = (d < 0 ? (k === 1 ? '' : k) + 'i' : k === 1 ? '' : String(k)) + (left === 1 ? '' : `√${left}`), top = b ? show([-b / g, 1]) : '';
        const one = (s) => { const n = top ? `${top} ${s} ${rad}` : (s === '−' ? '−' : '') + rad; return den === 1 ? n : top ? `(${n}) / ${den}` : `${n} / ${den}`; };
        return { kind: d < 0 ? 'complex' : 'two', x: [one('−'), one('+')], about: d < 0 ? [] : [(-b - r) / 2 / a, (-b + r) / 2 / a], steps };
    }
    const api = { read, solve };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-equazioni');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { in: 'Equazione', bad: 'Non la capisco. Scrivi per esempio 2x² − 3x + 1 = 0: solo x, numeri, + e −.', form: 'Forma normale', move: 'Porto il numero a destra', divide: 'Divido', delta: 'Discriminante', formula: 'Formula', result: 'Soluzioni', all: 'Vera per ogni x (indeterminata).', none: 'Nessuna soluzione (impossibile).', complex: 'Nessuna soluzione reale. Con i numeri complessi:', about: 'circa' }
        : { in: 'Equation', bad: 'I do not understand it. Write for example 2x² − 3x + 1 = 0: only x, numbers, + and −.', form: 'Standard form', move: 'Move the number to the right', divide: 'Divide', delta: 'Discriminant', formula: 'Formula', result: 'Solutions', all: 'True for every x.', none: 'No solution.', complex: 'No real solution. With complex numbers:', about: 'about' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    let hash = ''; try { hash = decodeURIComponent(location.hash.slice(1)).slice(0, 200); } catch (e) { /* not ours */ }   // read from a photo by the integrals tool
    const field = el('input', { className: 'input eq-in', type: 'text', spellcheck: false, autocomplete: 'off', autocapitalize: 'none', value: hash || '2x² − 3x + 1 = 0' }), bad = el('p', { className: 'bad' }), out = el('div');
    bad.setAttribute('role', 'alert'); out.setAttribute('role', 'status');
    const near = (x) => x.toLocaleString(document.documentElement.lang || 'en', { maximumFractionDigits: 4 });
    function draw() {
        const e = read(field.value);
        bad.textContent = e || !field.value.trim() ? '' : T.bad; out.replaceChildren();
        if (!e) return;
        const s = solve(e);
        out.append(el('ol', { className: 'eq-steps' }, s.steps.map(([k, t]) => el('li', {}, [el('span', { textContent: T[k] }), el('b', { textContent: t, translate: false })]))), el('div', { className: 'eq-end' }, [el('span', { textContent: T[s.kind] || T.result }), ...s.x.map((x, i) => el('b', { translate: false }, [(s.x.length > 1 ? `x${'₁₂'[i]} = ` : 'x = ') + x, ...(s.about[i] !== undefined && /[/√]/.test(x) ? [' ', el('small', {}, [el('span', { textContent: T.about, translate: true }), ' ' + near(s.about[i])])] : [])]))]));
    }
    field.addEventListener('input', draw);
    root.append(el('label', { className: 'md-field' }, [el('span', { textContent: T.in }), field]), el('div', { className: 'eq-keys' }, ['x²', 'x', '+', '−', '='].map((k) => el('button', { type: 'button', className: 'btn small ghost', textContent: k, onclick: () => { const a = field.selectionStart; field.setRangeText(k, a, field.selectionEnd, 'end'); field.focus(); draw(); } }))), bad, out);
    draw();
})();
