// js/strumenti/verita.js — truth table of a boolean expression. A small parser, never eval(). Pure functions in `api`.
(function () {
    'use strict';
    const WORDS = { AND: '&', E: '&', OR: '|', O: '|', NOT: '!', NON: '!', XOR: '^', NAND: '↑', NOR: '↓' };
    const SAME = { '&&': '&', '∧': '&', '·': '&', '*': '&', '||': '|', '∨': '|', '+': '|', '¬': '!', '~': '!', '⊕': '^', '->': '→', '=>': '→', '<->': '↔', '<=>': '↔', '=': '↔', '==': '↔' };
    const LEVEL = { '↔': 1, '→': 2, '|': 3, '↓': 3, '^': 4, '&': 5, '↑': 5 };
    const OP = { '&': (a, b) => a && b, '|': (a, b) => a || b, '^': (a, b) => a !== b, '→': (a, b) => !a || b, '↔': (a, b) => a === b, '↑': (a, b) => !(a && b), '↓': (a, b) => !(a || b) };
    /** The parts of the expression; throws {at} where it stops making sense. A single letter is a variable, also A, E and O when they stand where a value must be. */
    function parse(text) {
        const tokens = [];
        const re = /\s*(<->|<=>|->|=>|&&|\|\||==|[A-Za-z][A-Za-z0-9_]*|[01()&|!^=~¬∧∨⊕·*+→↔↑↓'])/y;
        let at = 0;
        while (at < text.length) {
            if (!text.slice(at).trim()) break;
            re.lastIndex = at;
            const m = re.exec(text);
            if (!m) throw { at: at + /^\s*/.exec(text.slice(at))[0].length };
            tokens.push({ s: SAME[m[1]] || m[1], at: re.lastIndex - m[1].length });
            at = re.lastIndex;
        }
        let i = 0;
        const peek = () => tokens[i], op = (t) => t && (WORDS[t.s.toUpperCase()] || t.s), end = () => ({ at: peek() ? peek().at : text.length });
        function value() {
            const t = peek();
            if (!t) throw end();
            if (t.s === '!' || /^(not|non)$/i.test(t.s)) { i++; return { not: value() }; }
            let e;
            if (t.s === '(') { i++; e = expr(1); if (!peek() || peek().s !== ')') throw end(); i++; }
            else if (/^[01]$/.test(t.s)) { i++; e = { bit: t.s === '1' }; }
            else if (/^[A-Za-z]/.test(t.s) && (t.s.length === 1 || !WORDS[t.s.toUpperCase()])) { i++; e = { name: t.s }; }
            else throw end();
            while (peek() && peek().s === "'") { i++; e = { not: e }; }   // A' = not A
            return e;
        }
        function expr(min) {
            let a = value();
            for (;;) {
                const o = op(peek());
                if (!LEVEL[o] || LEVEL[o] < min) return a;
                i++;
                a = { op: o, a, b: expr(o === '→' ? LEVEL[o] : LEVEL[o] + 1) };
            }
        }
        const tree = expr(1);
        if (peek()) throw end();
        return tree;
    }
    const names = (e, out = new Set()) => { if (e.name) out.add(e.name); for (const k of ['not', 'a', 'b']) if (e[k]) names(e[k], out); return [...out].sort(); };
    const run = (e, v) => (e.name ? v[e.name] : 'bit' in e ? e.bit : e.not ? !run(e.not, v) : OP[e.op](run(e.a, v), run(e.b, v)));
    function table(text) {
        const tree = parse(text), vars = names(tree);
        if (vars.length > 6) throw { many: true };
        const rows = Array.from({ length: 2 ** vars.length }, (_, r) => { const v = Object.fromEntries(vars.map((n, i) => [n, !!(r >> (vars.length - 1 - i) & 1)])); return { in: vars.map((n) => v[n]), out: run(tree, v) }; });
        const term = (r, one) => vars.map((n, i) => (r.in[i] === one ? n : '!' + n));
        const ones = rows.filter((r) => r.out), zeros = rows.filter((r) => !r.out);
        return { vars, rows, kind: !zeros.length ? 'always' : !ones.length ? 'never' : 'some',
            sop: ones.length && vars.length ? ones.map((r) => '(' + term(r, true).join(' & ') + ')').join(' | ') : '',
            pos: zeros.length && vars.length ? zeros.map((r) => '(' + term(r, false).join(' | ') + ')').join(' & ') : '' };
    }
    const api = { parse, table };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-verita');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { expr: 'Espressione', help: 'AND (&), OR (|), NOT (!), XOR (^), NAND, NOR, implicazione (->) ed equivalenza (<->). Al massimo 6 variabili.', always: 'Sempre vera: è una tautologia.', never: 'Sempre falsa: è una contraddizione.', some: 'Vera in alcune righe.', bad: 'Non capisco da qui: ', stop: 'L\'espressione non è finita.', many: 'Troppe variabili: al massimo 6.', result: 'Risultato', sop: 'Somma di prodotti', pos: 'Prodotto di somme', table: 'Tabella di verità' }
        : { expr: 'Expression', help: 'AND (&), OR (|), NOT (!), XOR (^), NAND, NOR, implies (->) and equivalent (<->). At most 6 variables.', always: 'Always true: it is a tautology.', never: 'Always false: it is a contradiction.', some: 'True in some rows.', bad: 'I do not understand from here: ', stop: 'The expression is not finished.', many: 'Too many variables: at most 6.', result: 'Result', sop: 'Sum of products', pos: 'Product of sums', table: 'Truth table' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const input = el('input', { className: 'input vt-in', type: 'text', value: '(A & B) | !C', spellcheck: false, autocomplete: 'off', autocapitalize: 'characters' });
    const keys = el('div', { className: 'vt-keys' }, ['&', '|', '!', '^', '->', '<->', '(', ')'].map((k) => el('button', { type: 'button', className: 'btn small ghost', textContent: k, onclick: () => { input.setRangeText(k, input.selectionStart, input.selectionEnd, 'end'); input.focus(); draw(); } })));
    const msg = el('p', { className: 'vt-msg' }), out = el('div', { className: 'vt-out' });
    msg.setAttribute('role', 'status');
    function draw() {
        out.replaceChildren(); msg.classList.remove('bad');
        if (!input.value.trim()) { msg.textContent = ''; return; }
        let t;
        try { t = table(input.value); }
        catch (e) {
            const rest = e.many ? '' : input.value.slice(e.at);
            msg.classList.add('bad');
            msg.replaceChildren(el('span', { textContent: e.many ? T.many : rest ? T.bad : T.stop }), ' ', el('code', { textContent: rest, hidden: !rest }));
            return;
        }
        msg.textContent = T[t.kind];
        const row = (cells, tag, cls) => el('tr', { className: cls || '' }, cells.map((c) => el(tag, { textContent: c })));
        const tab = el('table', { className: 'vt-table', ariaLabel: T.table }, [el('thead', {}, [row([...t.vars, T.result], 'th')]), el('tbody', {}, t.rows.map((r) => row([...r.in, r.out].map(Number), 'td', r.out ? 'yes' : '')))]);
        out.append(el('div', { className: 'vt-scroll' }, [tab]));
        for (const k of ['sop', 'pos']) if (t[k]) out.append(el('h3', { textContent: T[k] }), el('p', {}, [el('code', { textContent: t[k] })]));
    }
    input.addEventListener('input', draw);
    root.append(el('label', { className: 'md-field' }, [el('span', { textContent: T.expr }), input]), keys, el('p', { className: 'hint', textContent: T.help }), msg, out);
    draw();
})();
