// js/strumenti/regex.js — regular expression tester (JavaScript flavour): live matches, groups, replace preview, token-by-token explanation, cheat sheet. Matching runs in a Worker with a 1 s timeout (catastrophic backtracking). Pure logic in `api`; UI drawn with textContent only; nothing leaves the browser.
(function () {
    'use strict';
    const MAX_MATCHES = 1000;

    // Self-contained on purpose: its source text is also run inside the Worker.
    function work(p, f, t, repl, max) {
        let re;
        try { re = new RegExp(p, f); } catch (e) { return { error: String(e.message) }; }
        const matches = []; let truncated = false;
        for (;;) {
            const m = re.exec(t);
            if (!m) break;
            matches.push({ index: m.index, text: m[0], groups: Array.prototype.slice.call(m, 1), named: m.groups ? Object.assign({}, m.groups) : null });
            if (matches.length >= max) { truncated = true; break; }
            if (!re.global) break;
            if (m[0] === '') re.lastIndex += (re.unicode && t.codePointAt(re.lastIndex) > 0xffff) ? 2 : 1;
        }
        let replaced = null;
        if (repl !== null && repl !== undefined) { try { replaced = t.replace(new RegExp(p, f), repl); } catch (e) { return { error: String(e.message) }; } }
        return { matches, truncated, replaced };
    }
    // Nested quantifier such as (a+)+ or ([a-z]+\s?)*: the classic catastrophic shape (heuristic, used only without Worker).
    const risky = (p) => /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)(?:[+*]|\{\d+,)/.test(p);
    function runLimited(p, f, t, repl) {   // fallback without Worker: a step cap by input size and a refusal of risky shapes
        if (risky(p) && t.length > 30) return { error: 'risky' };
        return work(p, f, t.slice(0, 20000), repl, MAX_MATCHES);
    }

    // ---- explanation, token by token ----
    const D = {
        en: {
            lit: (s) => 'The text "' + s + '"', any: 'Any character (except a line break, unless the s flag is on)', start: 'Start of the text (or of a line with the m flag)', end: 'End of the text (or of a line with the m flag)',
            alt: 'OR: either what is on the left or what is on the right', close: 'End of the group', cap: 'Start of a capturing group (its text is saved as $1, $2…)', nc: 'Start of a non-capturing group',
            named: (n) => 'Start of the capturing group named "' + n + '"', la: 'Lookahead: what follows must match (not consumed)', nla: 'Negative lookahead: what follows must NOT match',
            lb: 'Lookbehind: what precedes must match', nlb: 'Negative lookbehind: what precedes must NOT match', cls: (s, neg) => (neg ? 'Any character NOT in the set ' : 'Any one character of the set ') + s, anyc: 'Any character at all (including line breaks)', empty: 'An empty set: never matches',
            q: { '*': 'zero or more times', '+': 'one or more times', '?': 'zero or one time (optional)' }, qn: (a, b) => b === undefined ? 'exactly ' + a + ' times' : b === '' ? a + ' or more times' : 'between ' + a + ' and ' + b + ' times',
            lazy: ', as few as possible (lazy)', rep: (q) => 'Repeat the previous item ' + q, unclosed: 'A "[" that is never closed', ref: (n) => 'Back-reference: the same text captured by group ' + n, nref: (n) => 'Back-reference to the group named "' + n + '"',
            esc: { d: 'A digit (0-9)', D: 'Any character that is NOT a digit', w: 'A word character (letter, digit, underscore)', W: 'A character that is NOT a word character', s: 'A whitespace character (space, tab, line break…)', S: 'A character that is NOT whitespace', b: 'A word boundary', B: 'A position that is NOT a word boundary', n: 'A line break', r: 'A carriage return', t: 'A tab', f: 'A form feed', v: 'A vertical tab', 0: 'The NUL character' },
            uni: (h) => 'The Unicode character U+' + h.toUpperCase(), hex: (h) => 'The character with code 0x' + h, prop: (s) => 'Unicode property ' + s, escLit: (c) => 'The literal character "' + c + '"'
        },
        it: {
            lit: (s) => 'Il testo "' + s + '"', any: 'Un carattere qualsiasi (tranne l\'a capo, a meno del flag s)', start: 'Inizio del testo (o di una riga con il flag m)', end: 'Fine del testo (o di una riga con il flag m)',
            alt: 'OPPURE: o quello che sta a sinistra o quello a destra', close: 'Fine del gruppo', cap: 'Inizio di un gruppo di cattura (il testo viene salvato come $1, $2…)', nc: 'Inizio di un gruppo senza cattura',
            named: (n) => 'Inizio del gruppo di cattura chiamato "' + n + '"', la: 'Lookahead: quello che segue deve corrispondere (non viene consumato)', nla: 'Lookahead negativo: quello che segue NON deve corrispondere',
            lb: 'Lookbehind: quello che precede deve corrispondere', nlb: 'Lookbehind negativo: quello che precede NON deve corrispondere', cls: (s, neg) => (neg ? 'Un carattere che NON è nell\'insieme ' : 'Un solo carattere dell\'insieme ') + s, anyc: 'Un carattere qualsiasi (anche l\'a capo)', empty: 'Un insieme vuoto: non corrisponde mai',
            q: { '*': 'zero o più volte', '+': 'una o più volte', '?': 'zero o una volta (facoltativo)' }, qn: (a, b) => b === undefined ? 'esattamente ' + a + ' volte' : b === '' ? a + ' o più volte' : 'da ' + a + ' a ' + b + ' volte',
            lazy: ', il meno possibile (lazy)', rep: (q) => 'Ripete l\'elemento precedente ' + q, unclosed: 'Una "[" che non viene mai chiusa', ref: (n) => 'Riferimento: lo stesso testo catturato dal gruppo ' + n, nref: (n) => 'Riferimento al gruppo chiamato "' + n + '"',
            esc: { d: 'Una cifra (0-9)', D: 'Un carattere che NON è una cifra', w: 'Un carattere di parola (lettera, cifra, trattino basso)', W: 'Un carattere che NON è di parola', s: 'Uno spazio bianco (spazio, tab, a capo…)', S: 'Un carattere che NON è uno spazio bianco', b: 'Un confine di parola', B: 'Una posizione che NON è un confine di parola', n: 'Un a capo', r: 'Un ritorno a capo (CR)', t: 'Un tab', f: 'Un avanzamento pagina', v: 'Un tab verticale', 0: 'Il carattere NUL' },
            uni: (h) => 'Il carattere Unicode U+' + h.toUpperCase(), hex: (h) => 'Il carattere con codice 0x' + h, prop: (s) => 'Proprietà Unicode ' + s, escLit: (c) => 'Il carattere letterale "' + c + '"'
        }
    };
    function explain(p, lang) {
        const L = D[lang === 'it' ? 'it' : 'en'], out = []; let lit = '', i = 0;
        const flush = () => { if (lit) { out.push({ t: lit, d: L.lit(lit) }); lit = ''; } };
        while (i < p.length) {
            const c = p[i];
            if (c === '\\') {
                flush();
                const n = p[i + 1]; let tok, d, m;
                const rest = p.slice(i);
                if (n === undefined) { out.push({ t: '\\', d: L.escLit('\\') }); break; }
                if ((m = /^\\u\{([0-9a-fA-F]+)\}/.exec(rest)) || (m = /^\\u([0-9a-fA-F]{4})/.exec(rest))) { tok = m[0]; d = L.uni(m[1]); }
                else if ((m = /^\\x([0-9a-fA-F]{2})/.exec(rest))) { tok = m[0]; d = L.hex(m[1]); }
                else if ((m = /^\\[pP]\{[^}]*\}/.exec(rest))) { tok = m[0]; d = (n === 'P' ? '¬ ' : '') + L.prop(m[0].slice(2)); }
                else if ((m = /^\\k<([^>]*)>/.exec(rest))) { tok = m[0]; d = L.nref(m[1]); }
                else if ((m = /^\\([1-9]\d*)/.exec(rest))) { tok = m[0]; d = L.ref(m[1]); }
                else { tok = '\\' + n; d = Object.prototype.hasOwnProperty.call(L.esc, n) ? L.esc[n] : L.escLit(n); }
                out.push({ t: tok, d }); i += tok.length; continue;
            }
            if (c === '[') {
                flush();
                let j = i + 1;
                if (p[j] === '^') j++;
                while (j < p.length && p[j] !== ']') j += p[j] === '\\' ? 2 : 1;
                if (j >= p.length) { out.push({ t: p.slice(i), d: L.unclosed }); break; }
                const tok = p.slice(i, j + 1), body = tok.slice(1, -1);
                out.push({ t: tok, d: tok === '[]' ? L.empty : tok === '[^]' ? L.anyc : L.cls(body.replace(/^\^/, ''), body[0] === '^') }); i = j + 1; continue;
            }
            if (c === '(') {
                flush();
                const m = /^\(\?(<=|<!|=|!|:|<([A-Za-z_$][\w$]*)>)/.exec(p.slice(i));
                if (!m) { out.push({ t: '(', d: L.cap }); i++; continue; }
                const k = m[1];
                out.push({ t: m[0], d: k === ':' ? L.nc : k === '=' ? L.la : k === '!' ? L.nla : k === '<=' ? L.lb : k === '<!' ? L.nlb : L.named(m[2]) });
                i += m[0].length; continue;
            }
            if (c === ')') { flush(); out.push({ t: ')', d: L.close }); i++; continue; }
            if (c === '|') { flush(); out.push({ t: '|', d: L.alt }); i++; continue; }
            if (c === '^') { flush(); out.push({ t: '^', d: L.start }); i++; continue; }
            if (c === '$') { flush(); out.push({ t: '$', d: L.end }); i++; continue; }
            if (c === '.') { flush(); out.push({ t: '.', d: L.any }); i++; continue; }
            let q = null;
            if (c === '*' || c === '+' || c === '?') q = [c, L.q[c]];
            else { const m = /^\{(\d+)(?:(,)(\d*))?\}/.exec(p.slice(i)); if (m) q = [m[0], L.qn(m[1], m[2] ? m[3] : undefined)]; }
            if (q) {
                if (lit.length > 1) { const last = lit.slice(-1); lit = lit.slice(0, -1); flush(); lit = last; }
                flush();
                let tok = q[0], d = L.rep(q[1]); i += tok.length;
                if (p[i] === '?') { tok += '?'; d += L.lazy; i++; }
                out.push({ t: tok, d }); continue;
            }
            lit += c; i++;
        }
        flush();
        return out;
    }

    const CHEAT = [
        ['.', 'any character', 'un carattere qualsiasi'], ['\\d \\w \\s', 'digit, word character, whitespace', 'cifra, carattere di parola, spazio'], ['\\D \\W \\S', 'the opposite of the above', 'il contrario dei precedenti'],
        ['^ $', 'start / end of text (or line with m)', 'inizio / fine del testo (o riga con m)'], ['\\b \\B', 'word boundary / not a boundary', 'confine di parola / non confine'],
        ['[abc] [a-z] [^abc]', 'one of / a range / none of', 'uno di / un intervallo / nessuno di'], ['a|b', 'a or b', 'a oppure b'], ['(…)', 'capturing group ($1, $2…)', 'gruppo di cattura ($1, $2…)'],
        ['(?:…)', 'non-capturing group', 'gruppo senza cattura'], ['(?<name>…)', 'named group ($<name>)', 'gruppo con nome ($<name>)'], ['\\1  \\k<name>', 'back-reference', 'riferimento a un gruppo'],
        ['* + ?', '0 or more, 1 or more, 0 or 1', '0 o più, 1 o più, 0 o 1'], ['{3} {2,} {2,5}', 'exactly 3, at least 2, between 2 and 5', 'esattamente 3, almeno 2, da 2 a 5'], ['*? +? ??', 'lazy: as few as possible', 'lazy: il meno possibile'],
        ['(?=…) (?!…)', 'lookahead / negative lookahead', 'lookahead / lookahead negativo'], ['(?<=…) (?<!…)', 'lookbehind / negative lookbehind', 'lookbehind / lookbehind negativo'],
        ['\\p{L} \\p{Lu}', 'Unicode letter / uppercase (needs u)', 'lettera Unicode / maiuscola (serve u)'], ['$1 $<name> $& $$', 'in the replacement: group, named group, whole match, a dollar', 'nella sostituzione: gruppo, gruppo con nome, tutto il match, un dollaro'],
        ['g i m s u y', 'flags: all matches, ignore case, multiline, dot matches newline, unicode, sticky', 'flag: tutti i match, ignora maiuscole, multiriga, il punto include l\'a capo, unicode, sticky']
    ];

    const api = { work, risky, runLimited, explain, MAX_MATCHES };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ================= UI =================
    const root = document.getElementById('tool-regex');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        flavour: 'Sintassi JavaScript (RegExp del browser): lookbehind e gruppi con nome sì; niente possessivi né gruppi atomici come in PCRE.', pattern: 'Espressione regolare', flags: 'Flag', text: 'Testo di prova', hl: 'Corrispondenze evidenziate',
        list: 'Elenco delle corrispondenze', n: 'N.', pos: 'Posizione', match: 'Testo', groups: 'Gruppi', none: 'Nessuna corrispondenza.', count: (n, cap) => n + (n === 1 ? ' corrispondenza' : ' corrispondenze') + (cap ? ' (mostrate le prime ' + MAX_MATCHES + ')' : ''),
        repl: 'Sostituzione (usa $1, $<nome>, $&)', replOut: 'Risultato della sostituzione', copy: 'Copia', copied: 'Copiato', explain: 'Spiegazione dell\'espressione', cheat: 'Promemoria della sintassi',
        timeout: 'Interrotta dopo 1 secondo: l\'espressione è troppo lenta su questo testo (probabile backtracking catastrofico, per esempio (a+)+). Rendila meno ambigua.', risky: 'Senza Worker nel browser non posso eseguire in sicurezza un\'espressione con quantificatori annidati su un testo lungo. Accorcia il testo o riscrivi l\'espressione.',
        fallback: 'Il browser non permette i Worker: uso un limite di sicurezza (testo tagliato a 20000 caratteri).', bad: 'Espressione non valida: ', unmatched: 'non catturato', empty: '(vuoto)', zero: 'corrispondenza vuota', ex: 'es. (\\d+)-(?<nome>\\w+)', textPh: 'Scrivi qui il testo da provare', hint: 'Tutto avviene nel browser: nulla viene inviato a un server.'
    } : {
        flavour: 'JavaScript syntax (the browser\'s RegExp): lookbehind and named groups work; no possessive quantifiers or atomic groups as in PCRE.', pattern: 'Regular expression', flags: 'Flags', text: 'Test text', hl: 'Highlighted matches',
        list: 'Match list', n: 'No.', pos: 'Index', match: 'Text', groups: 'Groups', none: 'No match.', count: (n, cap) => n + (n === 1 ? ' match' : ' matches') + (cap ? ' (first ' + MAX_MATCHES + ' shown)' : ''),
        repl: 'Replacement (use $1, $<name>, $&)', replOut: 'Replace result', copy: 'Copy', copied: 'Copied', explain: 'Pattern explained', cheat: 'Syntax cheat sheet',
        timeout: 'Stopped after 1 second: the expression is too slow on this text (likely catastrophic backtracking, for example (a+)+). Make it less ambiguous.', risky: 'Without Workers in this browser I cannot safely run an expression with nested quantifiers on a long text. Shorten the text or rewrite the expression.',
        fallback: 'This browser does not allow Workers: a safety limit is used (text cut at 20000 characters).', bad: 'Invalid expression: ', unmatched: 'unmatched', empty: '(empty)', zero: 'empty match', ex: 'e.g. (\\d+)-(?<name>\\w+)', textPh: 'Type the text to test here', hint: 'Everything runs in your browser: nothing is sent to a server.'
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const uid = 'rx-' + Math.random().toString(36).slice(2, 7);
    const pat = el('input', { id: uid + '-p', className: 'input rx-mono', type: 'text', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', placeholder: T.ex });
    const flagBoxes = {};
    const flagRow = el('div', { className: 'rx-flags', role: 'group', ariaLabel: T.flags }, [...'gimsuy'].map((f) => {
        const b = el('input', { type: 'checkbox', value: f, checked: f === 'g' }); flagBoxes[f] = b;
        return el('label', { className: 'rx-flag' }, [b, document.createTextNode(' ' + f)]);
    }));
    const txt = el('textarea', { id: uid + '-t', className: 'input rx-mono', rows: 6, spellcheck: false, placeholder: T.textPh });
    const repl = el('input', { id: uid + '-r', className: 'input rx-mono', type: 'text', spellcheck: false, autocomplete: 'off' });
    const msg = el('div', { className: 'rx-msg', role: 'status' });
    const hl = el('div', { className: 'rx-hl' });
    const list = el('div', { className: 'rx-list' });
    const replOut = el('textarea', { id: uid + '-o', className: 'input rx-mono', rows: 4, readOnly: true });
    const replWrap = el('div', {}, [el('label', { htmlFor: uid + '-o', className: 'rx-lab', textContent: T.replOut }), replOut]);
    const copyBtn = el('button', { type: 'button', className: 'btn small', textContent: T.copy });
    const exp = el('div', { className: 'rx-explain' });
    copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(replOut.value); }
        catch (e) { replOut.select(); try { document.execCommand('copy'); } catch (e2) { /* result stays visible */ } }
        copyBtn.textContent = T.copied; setTimeout(() => { copyBtn.textContent = T.copy; }, 1500);
    });
    replWrap.appendChild(copyBtn); replWrap.hidden = true;

    // Worker with a 1 s timeout; any failure to start one falls back to the step-capped inline run
    let workerOk = typeof Worker !== 'undefined', blobUrl = null, cur = null;
    function runSafe(args) {
        return new Promise((resolve) => {
            if (cur) { cur.terminate(); cur = null; }
            const fb = () => resolve(Object.assign(runLimited(args.p, args.f, args.t, args.repl), { limited: true }));
            if (!workerOk) return fb();
            let w;
            try {
                if (!blobUrl) blobUrl = URL.createObjectURL(new Blob(['const work=' + work.toString() + ';onmessage=function(e){var d=e.data;postMessage(work(d.p,d.f,d.t,d.repl,d.max));};'], { type: 'text/javascript' }));
                w = new Worker(blobUrl);
            } catch (e) { workerOk = false; return fb(); }
            cur = w;
            const timer = setTimeout(() => { w.terminate(); if (cur === w) cur = null; resolve({ timeout: true }); }, 1000);
            w.onmessage = (e) => { clearTimeout(timer); w.terminate(); if (cur === w) cur = null; resolve(e.data); };
            w.onerror = () => { clearTimeout(timer); w.terminate(); if (cur === w) cur = null; workerOk = false; fb(); };
            w.postMessage({ p: args.p, f: args.f, t: args.t, repl: args.repl, max: MAX_MATCHES });
        });
    }
    function drawHighlight(text, ms) {
        hl.textContent = '';
        let pos = 0, k = 0;
        for (const m of ms) {
            if (m.index < pos) continue;
            if (m.index > pos) hl.appendChild(document.createTextNode(text.slice(pos, m.index)));
            hl.appendChild(el('mark', { className: 'rx-m' + (k++ % 2) + (m.text === '' ? ' zero' : ''), textContent: m.text, title: m.text === '' ? T.zero : '' }));
            pos = m.index + m.text.length;
        }
        hl.appendChild(document.createTextNode(text.slice(pos)));
    }
    function drawList(ms, capped) {
        list.textContent = '';
        list.appendChild(el('p', { className: 'rx-count', textContent: ms.length ? T.count(ms.length, capped) : T.none }));
        if (!ms.length) return;
        const tb = el('table', { className: 'rx-table' }), hr = el('tr');
        [T.n, T.pos, T.match, T.groups].forEach((h) => hr.appendChild(el('th', { textContent: h })));
        tb.appendChild(el('thead', {}, [hr]));
        const body = el('tbody');
        ms.slice(0, 200).forEach((m, i) => {
            const g = el('td');
            m.groups.forEach((v, gi) => g.appendChild(el('div', { textContent: '$' + (gi + 1) + ' = ' + (v === undefined ? '— (' + T.unmatched + ')' : v === '' ? T.empty : v) })));
            if (m.named) Object.keys(m.named).forEach((k) => g.appendChild(el('div', { textContent: '<' + k + '> = ' + (m.named[k] === undefined ? '— (' + T.unmatched + ')' : m.named[k] === '' ? T.empty : m.named[k]) })));
            body.appendChild(el('tr', {}, [el('td', { textContent: String(i + 1) }), el('td', { textContent: String(m.index) }), el('td', { className: 'rx-mono', textContent: m.text === '' ? T.empty : m.text }), g]));
        });
        tb.appendChild(body);
        list.appendChild(el('div', { className: 'rx-scroll' }, [tb]));
    }
    function drawExplain() {
        exp.textContent = '';
        if (!pat.value) return;
        const ul = el('ul', { className: 'rx-exp' });
        explain(pat.value, it ? 'it' : 'en').forEach((x) => ul.appendChild(el('li', {}, [el('code', { textContent: x.t }), el('span', { textContent: ' — ' + x.d })])));
        exp.appendChild(ul);
    }
    let seq = 0;
    async function run() {
        const me = ++seq, p = pat.value, t = txt.value;
        const f = Object.keys(flagBoxes).filter((k) => flagBoxes[k].checked).join('');
        drawExplain();
        msg.className = 'rx-msg'; msg.textContent = '';
        if (!p) { hl.textContent = t; list.textContent = ''; replWrap.hidden = true; return; }
        const r = await runSafe({ p, f, t, repl: repl.value === '' ? null : repl.value });
        if (me !== seq) return;
        if (r.timeout || r.error) {
            msg.className = 'rx-msg bad';
            msg.textContent = r.timeout ? T.timeout : r.error === 'risky' ? T.risky : T.bad + r.error;
            hl.textContent = t; list.textContent = ''; replWrap.hidden = true; return;
        }
        if (r.limited) { msg.className = 'rx-msg warn'; msg.textContent = T.fallback; }
        drawHighlight(t, r.matches); drawList(r.matches, r.truncated);
        replWrap.hidden = r.replaced === null; if (r.replaced !== null) replOut.value = r.replaced;
    }
    let timer; const later = () => { clearTimeout(timer); timer = setTimeout(run, 150); };
    [pat, txt, repl].forEach((x) => x.addEventListener('input', later));
    Object.values(flagBoxes).forEach((b) => b.addEventListener('change', run));
    const cheat = el('details', { className: 'rx-cheat' }, [el('summary', { textContent: T.cheat })]);
    const ct = el('table', { className: 'rx-table' });
    CHEAT.forEach((r) => ct.appendChild(el('tr', {}, [el('td', { className: 'rx-mono', textContent: r[0] }), el('td', { textContent: it ? r[2] : r[1] })])));
    cheat.appendChild(el('div', { className: 'rx-scroll' }, [ct]));
    root.append(el('p', { className: 'hint', textContent: T.flavour }),
        el('label', { htmlFor: uid + '-p', className: 'rx-lab', textContent: T.pattern }), pat, flagRow,
        el('label', { htmlFor: uid + '-t', className: 'rx-lab', textContent: T.text }), txt, msg,
        el('div', { className: 'rx-lab', textContent: T.hl }), hl, list,
        el('label', { htmlFor: uid + '-r', className: 'rx-lab', textContent: T.repl }), repl, replWrap,
        el('h3', { className: 'rx-h', textContent: T.explain }), exp, cheat, el('p', { className: 'hint', textContent: T.hint }));
    run();
})();
