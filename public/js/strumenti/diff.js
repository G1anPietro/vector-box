// js/strumenti/diff.js — text compare: Myers line diff, word-level highlight inside changed lines, unified diff export. Pure logic in `api`, UI drawn with textContent only; nothing leaves the browser.
(function () {
    'use strict';
    const MAX_LINES = 5000;     // per side; above this the tool refuses (a message is shown)
    const MAX_D = 1500;         // Myers edit-distance cap (memory is O(D^2)); beyond it the differing middle is shown as replaced

    const splitLines = (t) => { if (t === '') return []; const a = t.split(/\r\n|\r|\n/); if (/(\r\n|\r|\n)$/.test(t)) a.pop(); return a; };
    const keyFn = (o) => (s) => { if (o.trim) s = s.trim(); if (o.ws) s = s.replace(/\s+/g, ''); if (o.case) s = s.toLowerCase(); return s; };

    // Myers O(ND) on integer arrays; returns edit script [['=',x,y]...] or null when D exceeds maxD
    function myers(A, B, maxD) {
        const N = A.length, M = B.length, lim = Math.min(N + M, maxD), off = lim + 1;
        const V = new Int32Array(2 * lim + 3), trace = [];
        for (let d = 0; d <= lim; d++) {
            trace.push(V.slice());
            for (let k = -d; k <= d; k += 2) {
                let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1;
                let y = x - k;
                while (x < N && y < M && A[x] === B[y]) { x++; y++; }
                V[off + k] = x;
                if (x >= N && y >= M) return backtrack(trace, A, N, M, off, d);
            }
        }
        return null;
    }
    function backtrack(trace, A, N, M, off, dEnd) {
        const ops = []; let x = N, y = M;
        for (let d = dEnd; d >= 0; d--) {
            const V = trace[d], k = x - y;
            const pk = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? k + 1 : k - 1;
            const px = V[off + pk], py = px - pk;
            while (x > px && y > py) { ops.push(['=', x - 1, y - 1]); x--; y--; }
            if (d > 0) { ops.push(x === px ? ['+', -1, py] : ['-', px, -1]); }
            x = px; y = py;
        }
        return ops.reverse();
    }
    // generic diff on two arrays of strings (already normalised keys); returns [{t, a, b}] with indexes into the originals
    function diffKeys(ka, kb, maxD) {
        let s = 0; const ea = ka.length, eb = kb.length;
        while (s < ea && s < eb && ka[s] === kb[s]) s++;
        let ta = ea, tb = eb;
        while (ta > s && tb > s && ka[ta - 1] === kb[tb - 1]) { ta--; tb--; }
        const ids = new Map(), id = (k) => { let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
        const A = ka.slice(s, ta).map(id), B = kb.slice(s, tb).map(id);
        const ops = [];
        for (let i = 0; i < s; i++) ops.push({ t: '=', a: i, b: i });
        let mid = A.length || B.length ? myers(A, B, maxD) : [], approx = false;
        if (!mid) { approx = true; mid = []; A.forEach((_, i) => mid.push(['-', i, -1])); B.forEach((_, i) => mid.push(['+', -1, i])); }
        mid.forEach(([t, x, y]) => ops.push({ t, a: x < 0 ? -1 : x + s, b: y < 0 ? -1 : y + s }));
        for (let i = 0; i < ea - ta; i++) ops.push({ t: '=', a: ta + i, b: tb + i });
        ops.approx = approx;
        return ops;
    }
    // text-level diff with options {case, ws, trim}; every op gets its original text; '=' keeps the left text
    function diffText(textA, textB, opts) {
        const o = opts || {}, la = splitLines(textA), lb = splitLines(textB);
        if (la.length > MAX_LINES || lb.length > MAX_LINES) return { tooBig: true, max: MAX_LINES, la: la.length, lb: lb.length };
        const f = keyFn(o), ops = diffKeys(la.map(f), lb.map(f), MAX_D);
        let added = 0, removed = 0, same = 0;
        ops.forEach((op) => {
            op.text = op.t === '+' ? lb[op.b] : la[op.a];
            if (op.t === '=') { op.textB = lb[op.b]; same++; } else if (op.t === '+') added++; else removed++;
        });
        return { ops, added, removed, same, approx: !!ops.approx, la, lb };
    }

    // ---- word level: tokens of a changed line pair ----
    const tokens = (s) => s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) || [];
    function wordDiff(a, b, opts) {
        const ta = tokens(a), tb = tokens(b);
        if (ta.length > 400 || tb.length > 400) return { a: [{ s: a, c: true }], b: [{ s: b, c: true }] };
        const f = keyFn(opts || {}), ops = diffKeys(ta.map(f), tb.map(f), 400);
        const ra = [], rb = [];
        const push = (r, s, c) => { if (r.length && r[r.length - 1].c === c) r[r.length - 1].s += s; else r.push({ s, c }); };
        ops.forEach((op) => {
            if (op.t === '=') { push(ra, ta[op.a], false); push(rb, tb[op.b], false); }
            else if (op.t === '-') push(ra, ta[op.a], true);
            else push(rb, tb[op.b], true);
        });
        return { a: ra, b: rb };
    }

    // ---- rows for the side-by-side view: pairs runs of removed/added lines ----
    function rows(ops, opts) {
        const out = []; let i = 0;
        while (i < ops.length) {
            if (ops[i].t === '=') { out.push({ l: ops[i], r: { t: '=', b: ops[i].b, text: ops[i].textB !== undefined ? ops[i].textB : ops[i].text } }); i++; continue; }
            const del = [], add = [];
            while (i < ops.length && ops[i].t !== '=') { (ops[i].t === '-' ? del : add).push(ops[i]); i++; }
            const n = Math.max(del.length, add.length);
            for (let k = 0; k < n; k++) {
                const l = del[k] || null, r = add[k] || null;
                const row = { l, r };
                if (l && r) row.words = wordDiff(l.text, r.text, opts);
                out.push(row);
            }
        }
        return out;
    }

    // ---- unified diff ----
    function unified(ops, nameA, nameB, context) {
        const ctx = context === undefined ? 3 : context, lines = ['--- ' + (nameA || 'a'), '+++ ' + (nameB || 'b')];
        const idx = []; ops.forEach((o, i) => { if (o.t !== '=') idx.push(i); });
        if (!idx.length) return lines.join('\n') + '\n';
        const groups = []; let g = [idx[0], idx[0]];
        for (let k = 1; k < idx.length; k++) { if (idx[k] - g[1] <= 2 * ctx + 1) g[1] = idx[k]; else { groups.push(g); g = [idx[k], idx[k]]; } }
        groups.push(g);
        // number of left/right lines consumed before every op
        const pa = [], pb = []; let ca = 0, cb = 0;
        ops.forEach((o, i) => { pa[i] = ca; pb[i] = cb; if (o.t !== '+') ca++; if (o.t !== '-') cb++; });
        groups.forEach(([s, e]) => {
            const from = Math.max(0, s - ctx), to = Math.min(ops.length - 1, e + ctx);
            let na = 0, nb = 0; const body = [];
            for (let i = from; i <= to; i++) {
                const o = ops[i];
                if (o.t === '=') { body.push(' ' + o.text); na++; nb++; } else if (o.t === '-') { body.push('-' + o.text); na++; } else { body.push('+' + o.text); nb++; }
            }
            lines.push('@@ -' + (na ? pa[from] + 1 : pa[from]) + ',' + na + ' +' + (nb ? pb[from] + 1 : pb[from]) + ',' + nb + ' @@', ...body);
        });
        return lines.join('\n') + '\n';
    }

    const api = { splitLines, diffText, wordDiff, rows, unified, tokens, MAX_LINES };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ================= UI =================
    const root = document.getElementById('tool-diff');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        a: 'Testo originale', b: 'Testo modificato', case: 'Ignora maiuscole', ws: 'Ignora spazi', trim: 'Togli spazi a inizio/fine riga', swap: 'Scambia', copy: 'Copia come diff unificato', copied: 'Copiato',
        added: 'righe aggiunte', removed: 'righe rimosse', same: 'righe uguali', identical: 'I due testi sono uguali.', big: (m, a, b) => 'Troppo lungo: massimo ' + m + ' righe per testo (qui ' + a + ' e ' + b + ').',
        approx: 'I testi sono molto diversi: la parte centrale è mostrata come sostituita per intero.', hidden: (n) => '… ' + n + ' righe uguali nascoste …', showAll: 'Mostra anche le righe uguali',
        capped: 'Mostrate solo le prime 3000 righe del confronto; il diff unificato copiato è completo.', hint: 'Il confronto avviene nel browser: i testi non vengono inviati a nessun server.', empty: 'Scrivi o incolla due testi.'
    } : {
        a: 'Original text', b: 'Changed text', case: 'Ignore case', ws: 'Ignore whitespace', trim: 'Trim line ends', swap: 'Swap', copy: 'Copy as unified diff', copied: 'Copied',
        added: 'lines added', removed: 'lines removed', same: 'lines unchanged', identical: 'The two texts are identical.', big: (m, a, b) => 'Too long: at most ' + m + ' lines per text (here ' + a + ' and ' + b + ').',
        approx: 'The texts are very different: the middle part is shown as fully replaced.', hidden: (n) => '… ' + n + ' unchanged lines hidden …', showAll: 'Show unchanged lines too',
        capped: 'Only the first 3000 comparison rows are shown; the copied unified diff is complete.', hint: 'The comparison runs in your browser: the texts are never sent to a server.', empty: 'Type or paste two texts.'
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const uid = 'diff-' + Math.random().toString(36).slice(2, 7);
    const mkArea = (id, label) => el('div', { className: 'diff-col' }, [el('label', { htmlFor: id, textContent: label, className: 'diff-lab' }), el('textarea', { id, className: 'input diff-text', rows: 10, spellcheck: false })]);
    const colA = mkArea(uid + '-a', T.a), colB = mkArea(uid + '-b', T.b);
    const ta = colA.querySelector('textarea'), tb = colB.querySelector('textarea');
    const chk = (label) => { const b = el('input', { type: 'checkbox' }); return [b, el('label', { className: 'diff-chk' }, [b, document.createTextNode(' ' + label)])]; };
    const [cCase, lCase] = chk(T.case), [cWs, lWs] = chk(T.ws), [cTrim, lTrim] = chk(T.trim), [cAll, lAll] = chk(T.showAll);
    const swapBtn = el('button', { type: 'button', className: 'btn ghost', textContent: T.swap });
    const copyBtn = el('button', { type: 'button', className: 'btn', textContent: T.copy });
    const summary = el('p', { className: 'diff-summary', role: 'status' });
    const view = el('div', { className: 'diff-view' });
    let last = null;

    function cell(op, side, words) {
        const c = el('div', { className: 'diff-cell' + (op ? (op.t === '-' ? ' del' : op.t === '+' ? ' add' : '') : ' empty') });
        if (!op) return c;
        c.appendChild(el('span', { className: 'diff-n', textContent: String((side === 'l' ? op.a : op.b) + 1) }));
        const t = el('span', { className: 'diff-t' });
        if (words) words.forEach((w) => t.appendChild(w.c ? el('mark', { className: 'diff-w', textContent: w.s }) : document.createTextNode(w.s)));
        else t.textContent = op.text;
        c.appendChild(t);
        return c;
    }
    function render() {
        view.textContent = ''; last = null;
        if (!ta.value && !tb.value) { summary.textContent = T.empty; return; }
        const o = { case: cCase.checked, ws: cWs.checked, trim: cTrim.checked };
        const d = diffText(ta.value, tb.value, o);
        if (d.tooBig) { summary.textContent = T.big(d.max, d.la, d.lb); return; }
        last = d;
        summary.textContent = '+' + d.added + ' ' + T.added + ' · −' + d.removed + ' ' + T.removed + ' · ' + d.same + ' ' + T.same + (d.approx ? ' — ' + T.approx : '');
        if (!d.added && !d.removed) { view.appendChild(el('p', { className: 'hint', textContent: T.identical })); return; }
        const rs = rows(d.ops, o), showAll = cAll.checked, CTX = 3, LIMIT = 3000;
        const keep = rs.map(() => showAll);
        if (!showAll) rs.forEach((r, i) => { if (r.l && r.l.t !== '=' || r.r && r.r.t !== '=') for (let k = Math.max(0, i - CTX); k <= Math.min(rs.length - 1, i + CTX); k++) keep[k] = true; });
        let made = 0;
        for (let i = 0; i < rs.length; i++) {
            if (made >= LIMIT) { view.appendChild(el('p', { className: 'hint', textContent: T.capped })); break; }
            if (!keep[i]) { let j = i; while (j < rs.length && !keep[j]) j++; view.appendChild(el('div', { className: 'diff-fold', textContent: T.hidden(j - i) })); i = j - 1; continue; }
            const r = rs[i], same = r.l && r.l.t === '=';
            const L = r.l, R = r.r;
            view.appendChild(el('div', { className: 'diff-row' }, [cell(L, 'l', r.words && r.words.a), same ? cell({ t: '=', b: r.r.b, text: r.r.text }, 'r') : cell(R, 'r', r.words && r.words.b)]));
            made++;
        }
    }
    copyBtn.addEventListener('click', async () => {
        if (!last) return;
        const txt = unified(last.ops, 'original', 'changed');
        try { await navigator.clipboard.writeText(txt); }
        catch (e) { const s = el('textarea', { value: txt }); document.body.appendChild(s); s.select(); try { document.execCommand('copy'); } catch (e2) { /* nothing */ } s.remove(); }
        copyBtn.textContent = T.copied; setTimeout(() => { copyBtn.textContent = T.copy; }, 1500);
    });
    swapBtn.addEventListener('click', () => { const x = ta.value; ta.value = tb.value; tb.value = x; render(); });
    let timer; const later = () => { clearTimeout(timer); timer = setTimeout(render, 250); };
    [ta, tb].forEach((x) => x.addEventListener('input', later));
    [cCase, cWs, cTrim, cAll].forEach((x) => x.addEventListener('change', render));
    root.append(el('div', { className: 'diff-inputs' }, [colA, colB]), el('div', { className: 'diff-opts' }, [lCase, lWs, lTrim, lAll]),
        el('div', { className: 'diff-opts' }, [swapBtn, copyBtn]), summary, view, el('p', { className: 'hint', textContent: T.hint }));
    render();
})();
