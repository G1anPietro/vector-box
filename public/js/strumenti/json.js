// js/strumenti/json.js — JSON formatter/validator with exact error positions, a "fix common mistakes" helper, tree view and a YAML <-> JSON converter (common subset). Pure logic in `api`, UI drawn with textContent only; nothing leaves the browser.
(function () {
    'use strict';
    const MAX_DEPTH = 1000;
    const lineCol = (text, pos) => { const before = text.slice(0, pos); const nl = before.lastIndexOf('\n'); return { line: before.split('\n').length, col: pos - nl }; };
    const setKey = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

    // ---- strict validator: first error with exact position ----
    function validate(text) {
        let i = 0; const n = text.length;
        const fail = (code, pos, ch) => { const e = { code, pos, ch: ch !== undefined ? ch : (text[pos] || '') }; throw e; };
        function ws() {
            for (;;) {
                const c = text[i];
                if (c === ' ' || c === '\t' || c === '\n' || c === '\r') i++;
                else if (c === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) fail('comment', i, text.substr(i, 2));
                else return;
            }
        }
        function str() {
            const start = i; i++;
            for (;;) {
                if (i >= n) fail('unterminated', start);
                const c = text[i];
                if (c === '"') { i++; return; }
                if (c === '\\') {
                    const d = text[i + 1];
                    if (d === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(text.substr(i + 2, 4))) fail('escape', i, text.substr(i, 6)); i += 6; }
                    else if (d !== undefined && '"\\/bfnrt'.includes(d)) i += 2;
                    else fail('escape', i, text.substr(i, 2));
                } else if (c < ' ') fail('control', i, c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === '\r' ? '\\r' : '');
                else i++;
            }
        }
        function num() {
            const re = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y; re.lastIndex = i;
            const m = re.exec(text);
            if (!m) fail('number', i);
            i += m[0].length;
            if (i < n && /[.\d+\-eE]/.test(text[i])) fail('number', i);
        }
        function value(depth) {
            if (depth > MAX_DEPTH) fail('deep', i, '');
            ws();
            if (i >= n) fail('eof', n, '');
            const c = text[i];
            if (c === '{') {
                i++; ws();
                if (text[i] === '}') { i++; return; }
                let comma = -1;
                for (;;) {
                    ws();
                    if (i >= n) fail('eof', n, '');
                    if (text[i] === '}' && comma >= 0) fail('trailing', comma);
                    if (text[i] === "'") fail('single', i);
                    if (/[A-Za-z_$]/.test(text[i])) fail('unquotedKey', i, /^[\w$]*/.exec(text.slice(i))[0]);
                    if (text[i] !== '"') fail('expectKey', i);
                    str(); ws();
                    if (i >= n) fail('eof', n, '');
                    if (text[i] !== ':') fail('colon', i);
                    i++; value(depth + 1); ws();
                    if (i >= n) fail('eof', n, '');
                    if (text[i] === ',') { comma = i; i++; continue; }
                    if (text[i] === '}') { i++; return; }
                    fail('comma', i);
                }
            }
            if (c === '[') {
                i++; ws();
                if (text[i] === ']') { i++; return; }
                let comma = -1;
                for (;;) {
                    ws();
                    if (i >= n) fail('eof', n, '');
                    if (text[i] === ']' && comma >= 0) fail('trailing', comma);
                    value(depth + 1); ws();
                    if (i >= n) fail('eof', n, '');
                    if (text[i] === ',') { comma = i; i++; continue; }
                    if (text[i] === ']') { i++; return; }
                    fail('comma', i);
                }
            }
            if (c === '"') return str();
            if (c === "'") fail('single', i);
            if (c === '-' || (c >= '0' && c <= '9')) return num();
            if (/[A-Za-z_$]/.test(c)) {
                const w = /^[\w$]*/.exec(text.slice(i))[0];
                if (w === 'true' || w === 'false' || w === 'null') { i += w.length; return; }
                fail('literal', i, w);
            }
            fail('value', i);
        }
        try {
            if (!text.trim()) return Object.assign({ ok: false, code: 'empty', pos: 0, ch: '' }, lineCol(text, 0));
            value(0); ws();
            if (i < n) fail('extra', i);
            return { ok: true };
        } catch (e) {
            if (e && e.code) return Object.assign({ ok: false }, e, lineCol(text, e.pos));
            return Object.assign({ ok: false, code: 'deep', pos: 0, ch: '' }, lineCol(text, 0)); // stack overflow guard
        }
    }

    const MSG = {
        en: {
            empty: () => 'Nothing to check: the text is empty.',
            eof: () => 'Unexpected end of text: something is not closed (a } or ], or a value is missing).',
            single: () => 'Single quotes are not valid JSON: use double quotes "like this".',
            comment: () => 'Comments (// or /* */) are not allowed in JSON.',
            unquotedKey: (c) => 'Unquoted key "' + c + '": keys must be in double quotes.',
            expectKey: (c) => 'Unexpected "' + c + '": a key in double quotes (or }) was expected here.',
            colon: (c) => 'Unexpected "' + c + '": a colon (:) between key and value was expected.',
            comma: (c) => 'Unexpected "' + c + '": a comma (or the closing bracket) was expected here. A comma may be missing on the line before.',
            trailing: () => 'Trailing comma: there is a comma before the closing bracket. Remove it.',
            unterminated: () => 'This string is never closed: the closing double quote is missing.',
            escape: (c) => 'Invalid escape sequence "' + c + '" in a string (valid: \\" \\\\ \\/ \\b \\f \\n \\r \\t \\uXXXX).',
            control: (c) => 'A raw ' + (c || 'control character') + ' inside a string is not allowed: write it as an escape (\\n, \\t).',
            number: (c) => 'Invalid number near "' + c + '" (no leading zeros, no "+", no trailing or leading ".").',
            literal: (c) => 'Unknown word "' + c + '": only true, false and null exist (no undefined, NaN, Infinity); text needs double quotes.',
            value: (c) => 'Unexpected "' + c + '": a value (string, number, object, array, true, false, null) was expected.',
            extra: (c) => 'Unexpected "' + c + '" after the end of the JSON value: only one value is allowed (several objects need an array).',
            deep: () => 'Nesting is too deep (more than 1000 levels).'
        },
        it: {
            empty: () => 'Niente da controllare: il testo è vuoto.',
            eof: () => 'Il testo finisce all\'improvviso: qualcosa non è chiuso (una } o ], oppure manca un valore).',
            single: () => 'Gli apici singoli non sono JSON valido: usa le virgolette doppie "così".',
            comment: () => 'I commenti (// o /* */) non sono ammessi in JSON.',
            unquotedKey: (c) => 'Chiave senza virgolette "' + c + '": le chiavi vanno tra virgolette doppie.',
            expectKey: (c) => 'Carattere inatteso "' + c + '": qui serve una chiave tra virgolette doppie (oppure }).',
            colon: (c) => 'Carattere inatteso "' + c + '": qui servono i due punti (:) tra chiave e valore.',
            comma: (c) => 'Carattere inatteso "' + c + '": qui serve una virgola (o la parentesi di chiusura). Forse manca una virgola nella riga prima.',
            trailing: () => 'Virgola finale: c\'è una virgola prima della parentesi di chiusura. Toglila.',
            unterminated: () => 'Questa stringa non viene mai chiusa: manca la virgoletta doppia finale.',
            escape: (c) => 'Sequenza di escape non valida "' + c + '" in una stringa (valide: \\" \\\\ \\/ \\b \\f \\n \\r \\t \\uXXXX).',
            control: (c) => 'Un carattere "' + (c || 'di controllo') + '" grezzo dentro una stringa non è ammesso: scrivilo come escape (\\n, \\t).',
            number: (c) => 'Numero non valido vicino a "' + c + '" (niente zeri iniziali, niente "+", niente "." all\'inizio o alla fine).',
            literal: (c) => 'Parola sconosciuta "' + c + '": esistono solo true, false e null (non undefined, NaN, Infinity); il testo vuole le virgolette doppie.',
            value: (c) => 'Carattere inatteso "' + c + '": qui serve un valore (stringa, numero, oggetto, array, true, false, null).',
            extra: (c) => 'Carattere inatteso "' + c + '" dopo la fine del valore JSON: è ammesso un solo valore (più oggetti vanno in un array).',
            deep: () => 'Annidamento troppo profondo (oltre 1000 livelli).'
        }
    };
    const describe = (err, lang) => (MSG[lang === 'it' ? 'it' : 'en'][err.code] || MSG.en.value)(err.ch);

    // ---- "fix common mistakes": comments, single quotes, unquoted keys, trailing commas ----
    function fix(text) {
        const n = text.length, counts = {}; let out = '', i = 0;
        const bump = (k) => { counts[k] = (counts[k] || 0) + 1; };
        const skipIgn = (j) => {
            for (;;) {
                if (/\s/.test(text[j] || '')) j++;
                else if (text[j] === '/' && text[j + 1] === '/') { while (j < n && text[j] !== '\n') j++; }
                else if (text[j] === '/' && text[j + 1] === '*') { const e = text.indexOf('*/', j + 2); j = e < 0 ? n : e + 2; }
                else return j;
            }
        };
        while (i < n) {
            const c = text[i];
            if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; bump('comment'); continue; }
            if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; out += ' '; bump('comment'); continue; }
            if (c === '"') { let j = i + 1; while (j < n && text[j] !== '"') { if (text[j] === '\\') j++; j++; } out += text.slice(i, j + 1); i = j + 1; continue; }
            if (c === "'") {
                let j = i + 1, s = '';
                while (j < n && text[j] !== "'") {
                    if (text[j] === '\\' && j + 1 < n) { s += text[j + 1] === "'" ? "'" : '\\' + text[j + 1]; j += 2; continue; }
                    s += text[j] === '"' ? '\\"' : text[j]; j++;
                }
                out += '"' + s + '"'; i = j + 1; bump('single'); continue;
            }
            if (/[-+.\d]/.test(c)) { const m = /[-+.\d][\w.+-]*/y; m.lastIndex = i; const t = m.exec(text)[0]; out += t; i += t.length; continue; }
            if (/[A-Za-z_$]/.test(c)) {
                const m = /[\w$]+/y; m.lastIndex = i; const w = m.exec(text)[0]; i += w.length;
                if (w !== 'true' && w !== 'false' && w !== 'null' && text[skipIgn(i)] === ':') { out += '"' + w + '"'; bump('unquoted'); } else out += w;
                continue;
            }
            if (c === ',') { const nx = text[skipIgn(i + 1)]; if (nx === '}' || nx === ']') { bump('trailing'); i++; continue; } }
            out += c; i++;
        }
        return { text: out, changes: counts };
    }

    // ---- format / minify / stats ----
    function sortKeys(v) {
        if (Array.isArray(v)) return v.map(sortKeys);
        if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach((k) => setKey(o, k, sortKeys(v[k]))); return o; }
        return v;
    }
    function format(text, opts) {
        const o = opts || {}, v = validate(text);
        if (!v.ok) return v;
        let val = JSON.parse(text);
        if (o.sort) val = sortKeys(val);
        const ind = o.indent === 'tab' ? '\t' : (o.indent === 0 ? 0 : (Number(o.indent) || 2));
        return { ok: true, text: JSON.stringify(val, null, o.minify ? 0 : ind), value: val };
    }
    function stats(value, text) {
        let keys = 0, maxDepth = 0, values = 0;
        (function walk(v, d) {
            values++; if (d > maxDepth) maxDepth = d;
            if (Array.isArray(v)) v.forEach((x) => walk(x, d + 1));
            else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { keys++; walk(v[k], d + 1); });
        })(value, 0);
        const bytes = typeof Buffer !== 'undefined' ? Buffer.byteLength(text) : new TextEncoder().encode(text).length;
        return { keys, depth: maxDepth, bytes, values };
    }

    // ---- YAML subset ----
    const yerr = (line, code) => { const e = new Error('yaml:' + code + ':' + line); e.line = line; e.code = code; return e; };
    const YES = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
    function stripComment(s) {
        let q = '';
        for (let i = 0; i < s.length; i++) {
            const c = s[i], p = i ? s[i - 1] : ' ';
            if (q) { if (q === '"' && c === '\\') i++; else if (c === q) q = ''; }
            else if ((c === '"' || c === "'") && /[\s[{,:]/.test(p)) q = c;
            else if (c === '#' && /\s/.test(p)) return s.slice(0, i);
        }
        return s;
    }
    function scalar(s, ln) {
        if (s === '') return null;
        const c = s[0];
        if (c === '"') { try { const v = JSON.parse(s); if (typeof v === 'string') return v; } catch (e) { /* falls to the error */ } throw yerr(ln, 'quote'); }
        if (c === "'") { if (!/^'(?:[^']|'')*'$/.test(s)) throw yerr(ln, 'quote'); return s.slice(1, -1).replace(/''/g, "'"); }
        if (c === '[' || c === '{') return flow(s, ln);
        if ('&*!|>%@`'.includes(c)) throw yerr(ln, 'unsupported');
        if (/^(~|null|Null|NULL)$/.test(s)) return null;
        if (/^(true|True|TRUE)$/.test(s)) return true;
        if (/^(false|False|FALSE)$/.test(s)) return false;
        if (YES.test(s) && !/^[-+]?0\d/.test(s)) return Number(s);
        return s;
    }
    function flow(s, ln) {
        let i = 0;
        const ws = () => { while (s[i] === ' ') i++; };
        function tok(stops) {
            ws();
            const q = /"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'/y; q.lastIndex = i;
            const m = q.exec(s);
            if (m) { i += m[0].length; return scalar(m[0], ln); }
            const st = i;
            while (i < s.length && !stops.includes(s[i])) i++;
            return scalar(s.slice(st, i).trim(), ln);
        }
        function val() {
            ws();
            if (s[i] === '[') {
                i++; const a = []; ws();
                if (s[i] === ']') { i++; return a; }
                for (;;) { a.push(val()); ws(); if (s[i] === ',') { i++; ws(); if (s[i] === ']') { i++; return a; } continue; } if (s[i] === ']') { i++; return a; } throw yerr(ln, 'flow'); }
            }
            if (s[i] === '{') {
                i++; const o = {}; ws();
                if (s[i] === '}') { i++; return o; }
                for (;;) {
                    const k = tok(':,}]'); ws();
                    if (s[i] !== ':') throw yerr(ln, 'flow');
                    i++; setKey(o, String(k), val()); ws();
                    if (s[i] === ',') { i++; ws(); if (s[i] === '}') { i++; return o; } continue; }
                    if (s[i] === '}') { i++; return o; }
                    throw yerr(ln, 'flow');
                }
            }
            return tok(',]}');
        }
        const v = val(); ws();
        if (i < s.length) throw yerr(ln, 'flow');
        return v;
    }
    function splitKey(t) {
        if (t[0] === '[' || t[0] === '{') return null;
        if (t[0] === '"' || t[0] === "'") {
            const m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')\s*:(?:\s+|$)/.exec(t);
            return m ? { key: scalar(m[1], 0), rest: t.slice(m[0].length).trim() } : null;
        }
        const m = /:(\s+|$)/.exec(t);
        if (!m || m.index === 0) return null;
        return { key: t.slice(0, m.index).trim(), rest: t.slice(m.index + m[0].length).trim() };
    }
    const isDash = (t) => t === '-' || t.startsWith('- ');
    function yamlToJson(src) {
        const lines = [];
        let started = false;
        String(src).split(/\r\n|\r|\n/).forEach((raw, k) => {
            const n = k + 1;
            if (/^\t/.test(raw) || /^ +\t/.test(raw)) throw yerr(n, 'tab');
            const t = stripComment(raw).replace(/\s+$/, '');
            if (!t.trim()) return;
            if (t === '---' && !started) { started = true; return; }
            started = true;
            if (t === '---' || t === '...') throw yerr(n, 'multi');
            lines.push({ ind: /^ */.exec(t)[0].length, text: t.trim(), n });
        });
        if (!lines.length) return null;
        const len = lines.length;
        function block(i, ind) {
            const t = lines[i].text;
            if (isDash(t)) return seq(i, ind);
            if (splitKey(t)) return map(i, ind);
            return [scalar(t, lines[i].n), i + 1];
        }
        function seq(i, ind) {
            const arr = [];
            while (i < len && lines[i].ind === ind && isDash(lines[i].text)) {
                const L = lines[i], rest = L.text.slice(1).replace(/^ +/, ''), off = L.text.length - rest.length + 0;
                if (rest === '') {
                    i++;
                    if (i < len && lines[i].ind > ind) { const r = block(i, lines[i].ind); arr.push(r[0]); i = r[1]; } else arr.push(null);
                } else if (isDash(rest) || splitKey(rest)) {
                    lines[i] = { ind: ind + off, text: rest, n: L.n };
                    const r = block(i, ind + off); arr.push(r[0]); i = r[1];
                } else {
                    arr.push(scalar(rest, L.n)); i++;
                    if (i < len && lines[i].ind > ind) throw yerr(lines[i].n, 'indent');
                }
            }
            if (i < len && lines[i].ind > ind) throw yerr(lines[i].n, 'indent');
            return [arr, i];
        }
        function map(i, ind) {
            const obj = {};
            while (i < len && lines[i].ind === ind) {
                const L = lines[i];
                if (isDash(L.text)) throw yerr(L.n, 'structure');
                const kv = splitKey(L.text);
                if (!kv) throw yerr(L.n, 'notkey');
                i++;
                let v = null;
                if (kv.rest === '') {
                    if (i < len && lines[i].ind > ind) { const r = block(i, lines[i].ind); v = r[0]; i = r[1]; }
                    else if (i < len && lines[i].ind === ind && isDash(lines[i].text)) { const r = seq(i, ind); v = r[0]; i = r[1]; }
                } else {
                    v = scalar(kv.rest, L.n);
                    if (i < len && lines[i].ind > ind) throw yerr(lines[i].n, 'indent');
                }
                setKey(obj, String(kv.key), v);
            }
            if (i < len && lines[i].ind > ind) throw yerr(lines[i].n, 'indent');
            return [obj, i];
        }
        const r = block(0, lines[0].ind);
        if (r[1] < len) throw yerr(lines[r[1]].n, 'indent');
        return r[0];
    }
    const plainOK = (s) => s !== '' && s === s.trim() && !/^[-?:,[\]{}#&*!|>'"%@`]/.test(s) && !/: |:$| #|[\n\r\t]/.test(s) &&
        !/^(true|false|null|yes|no|on|off|y|n|~)$/i.test(s) && !YES.test(s) && !/^0[xob]/i.test(s);
    const ys = (s) => (plainOK(s) ? s : JSON.stringify(s));
    function jsonToYaml(value) {
        const leaf = (v) => (typeof v === 'string' ? ys(v) : v === null ? 'null' : Array.isArray(v) ? '[]' : typeof v === 'object' ? '{}' : String(v));
        const isLeaf = (v) => v === null || typeof v !== 'object' || (Array.isArray(v) ? !v.length : !Object.keys(v).length);
        function emit(v, pad) {
            const out = [];
            if (Array.isArray(v)) {
                v.forEach((x) => {
                    if (isLeaf(x)) out.push(pad + '- ' + leaf(x));
                    else { const sub = emit(x, pad + '  '); sub[0] = pad + '- ' + sub[0].slice(pad.length + 2); out.push(...sub); }
                });
            } else {
                Object.keys(v).forEach((k) => {
                    if (isLeaf(v[k])) out.push(pad + ys(k) + ': ' + leaf(v[k]));
                    else { out.push(pad + ys(k) + ':'); out.push(...emit(v[k], pad + '  ')); }
                });
            }
            return out;
        }
        return isLeaf(value) ? leaf(value) : emit(value, '').join('\n');
    }
    const YMSG = {
        en: { tab: 'tabs are not allowed for indentation: use spaces', multi: 'several documents (---) are not supported', quote: 'a quoted string is broken (or uses an escape YAML-only)', unsupported: 'anchors/aliases (& *), tags (!) and block scalars (| >) are not supported', flow: 'the [ ] / { } list is not valid on one line (multi-line flow lists are not supported)', indent: 'unexpected indentation (multi-line values are not supported)', structure: 'a "- " item is mixed with keys at the same level', notkey: 'expected "key: value" here' },
        it: { tab: 'i tab non sono ammessi per l\'indentazione: usa spazi', multi: 'più documenti (---) non sono supportati', quote: 'una stringa tra virgolette è rotta (o usa un escape solo-YAML)', unsupported: 'ancore/alias (& *), tag (!) e blocchi (| >) non sono supportati', flow: 'la lista [ ] / { } non è valida su una riga (le liste su più righe non sono supportate)', indent: 'indentazione inattesa (i valori su più righe non sono supportati)', structure: 'una voce "- " è mescolata a chiavi allo stesso livello', notkey: 'qui serve "chiave: valore"' }
    };
    const describeYaml = (e, lang) => (YMSG[lang === 'it' ? 'it' : 'en'][e.code] || e.message);

    const api = { validate, describe, fix, format, sortKeys, stats, yamlToJson, jsonToYaml, describeYaml, lineCol };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ================= UI =================
    const root = document.getElementById('tool-json');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const lang = it ? 'it' : 'en';
    const T = it ? {
        input: 'Testo JSON (o YAML)', output: 'Risultato', indent: 'Rientro', tab: 'Tab', sort: 'Ordina le chiavi', format: 'Formatta', minify: 'Comprimi', validate: 'Valida', fix: 'Correggi errori comuni',
        toYaml: 'JSON → YAML', fromYaml: 'YAML → JSON', copy: 'Copia', copied: 'Copiato', valid: 'JSON valido', line: 'Riga', col: 'colonna', empty: 'Incolla un JSON qui sopra.',
        keys: 'chiavi', depth: 'profondità', size: 'dimensione', bytes: 'byte', tree: 'Vista ad albero', capped: '… (albero troncato: troppi elementi)', fixed: 'Corretto', stillBad: 'Non tutto è correggibile in automatico. Primo errore rimasto: ',
        nothing: 'Niente da correggere.', chg: { comment: 'commenti rimossi', single: 'apici singoli convertiti', unquoted: 'chiavi messe tra virgolette', trailing: 'virgole finali tolte' },
        yamlErr: 'YAML, riga ', yamlNote: 'YAML supportato: mappe, liste, valori semplici, stringhe tra virgolette, commenti (#), liste [a, b] e {a: 1} su una riga. NON supportati: ancore e alias (& *), tag (!), blocchi | e >, più documenti, valori su più righe.',
        hint: 'Tutto avviene nel browser: il testo non viene inviato a nessun server. Numeri oltre 2^53 perdono precisione quando si riformatta.', fixFirst: 'Prima correggi gli errori JSON: ', yamlOut: 'YAML generato', jsonOut: 'JSON generato'
    } : {
        input: 'JSON (or YAML) text', output: 'Result', indent: 'Indent', tab: 'Tab', sort: 'Sort keys', format: 'Format', minify: 'Minify', validate: 'Validate', fix: 'Fix common mistakes',
        toYaml: 'JSON → YAML', fromYaml: 'YAML → JSON', copy: 'Copy', copied: 'Copied', valid: 'Valid JSON', line: 'Line', col: 'column', empty: 'Paste some JSON above.',
        keys: 'keys', depth: 'depth', size: 'size', bytes: 'bytes', tree: 'Tree view', capped: '… (tree truncated: too many items)', fixed: 'Fixed', stillBad: 'Not everything can be fixed automatically. First remaining error: ',
        nothing: 'Nothing to fix.', chg: { comment: 'comments removed', single: 'single quotes converted', unquoted: 'keys quoted', trailing: 'trailing commas removed' },
        yamlErr: 'YAML, line ', yamlNote: 'Supported YAML: mappings, sequences, plain values, quoted strings, comments (#), one-line [a, b] and {a: 1} lists. NOT supported: anchors and aliases (& *), tags (!), block scalars | and >, several documents, multi-line values.',
        hint: 'Everything runs in your browser: the text is never sent to a server. Numbers beyond 2^53 lose precision when reformatted.', fixFirst: 'Fix the JSON errors first: ', yamlOut: 'Generated YAML', jsonOut: 'Generated JSON'
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const uid = 'json-' + Math.random().toString(36).slice(2, 7);
    const input = el('textarea', { id: uid + '-in', className: 'input json-text', rows: 12, spellcheck: false, ariaLabel: T.input });
    const out = el('textarea', { id: uid + '-out', className: 'input json-text', rows: 10, readOnly: true, spellcheck: false, ariaLabel: T.output });
    const indentSel = el('select', { className: 'input json-sel', id: uid + '-ind' }, [['2', '2'], ['4', '4'], ['tab', T.tab]].map(([v, l]) => el('option', { value: v, textContent: l })));
    const sortBox = el('input', { type: 'checkbox', id: uid + '-sort' });
    const status = el('div', { className: 'json-status', role: 'status' });
    const snip = el('pre', { className: 'json-snippet' });
    const statsEl = el('p', { className: 'hint' });
    const treeBox = el('details', { className: 'json-tree-box' }, [el('summary', { textContent: T.tree })]);
    const treeRoot = el('div', { className: 'json-tree' });
    treeBox.appendChild(treeRoot);
    const mk = (label, fn, ghost) => { const b = el('button', { type: 'button', className: 'btn' + (ghost ? ' ghost' : ''), textContent: label }); b.addEventListener('click', fn); return b; };
    const copyBtn = el('button', { type: 'button', className: 'btn small', textContent: T.copy });
    copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(out.value); }
        catch (e) { out.select(); try { document.execCommand('copy'); } catch (e2) { /* result stays visible */ } }
        copyBtn.textContent = T.copied; setTimeout(() => { copyBtn.textContent = T.copy; }, 1500);
    });

    function setStatus(ok, msg, err, text) {
        status.className = 'json-status ' + (ok ? 'ok' : 'bad');
        status.textContent = msg;
        snip.hidden = !(err && text);
        if (err && text) {
            const ln = text.split('\n')[err.line - 1] || '', s = Math.max(0, err.col - 41), seg = ln.slice(s, err.col + 40);
            snip.textContent = (s ? '…' : '') + seg + '\n' + ' '.repeat(err.col - 1 - s + (s ? 1 : 0)) + '^';
        }
    }
    const errMsg = (e) => T.line + ' ' + e.line + ', ' + T.col + ' ' + e.col + ': ' + describe(e, lang);

    let tval; // last valid value, for the tree
    function buildTree() {
        treeRoot.textContent = '';
        if (tval === undefined) return;
        const budget = { n: 2000 };
        const node = (k, v, open) => {
            if (budget.n-- <= 0) return null;
            const isArr = Array.isArray(v), isObj = v && typeof v === 'object';
            const label = k === null ? '' : k + ': ';
            if (!isObj) {
                const type = v === null ? 'null' : typeof v;
                return el('div', { className: 'json-leaf' }, [el('span', { className: 'json-k', textContent: label }), el('span', { className: 'json-v json-' + type, textContent: type === 'string' ? JSON.stringify(v) : String(v) })]);
            }
            const keys = isArr ? v.map((_, i) => i) : Object.keys(v);
            const d = el('details', { open }, [el('summary', { textContent: label + (isArr ? '[' + keys.length + ']' : '{' + keys.length + '}') })]);
            for (const key of keys) { const c = node(isArr ? '#' + key : key, v[key], false); if (!c) { d.appendChild(el('div', { className: 'hint', textContent: T.capped })); break; } d.appendChild(c); }
            return d;
        };
        treeRoot.appendChild(node(null, tval, true) || el('div'));
    }
    function live() {
        const text = input.value;
        if (!text.trim()) { tval = undefined; setStatus(true, T.empty); statsEl.textContent = ''; buildTreeIfOpen(); return; }
        const v = validate(text);
        if (v.ok) {
            tval = JSON.parse(text);
            const s = stats(tval, text);
            setStatus(true, T.valid);
            statsEl.textContent = s.keys + ' ' + T.keys + ' · ' + T.depth + ' ' + s.depth + ' · ' + T.size + ' ' + s.bytes + ' ' + T.bytes;
        } else { tval = undefined; setStatus(false, errMsg(v), v, text); statsEl.textContent = ''; }
        buildTreeIfOpen();
    }
    function buildTreeIfOpen() { if (treeBox.open) buildTree(); }
    const opts = (minify) => ({ indent: indentSel.value, sort: sortBox.checked, minify });
    function doFormat(minify) {
        const r = format(input.value, opts(minify));
        if (!r.ok) { setStatus(false, errMsg(r), r, input.value); return; }
        out.value = r.text; live();
    }
    function doFix() {
        const f = fix(input.value);
        const list = Object.keys(f.changes).map((k) => f.changes[k] + ' ' + T.chg[k]);
        const r = format(f.text, opts(false));
        out.value = r.ok ? r.text : f.text;
        if (!r.ok) { setStatus(false, T.stillBad + errMsg(r), r, f.text); return; }
        setStatus(true, list.length ? T.fixed + ': ' + list.join(', ') : T.nothing);
    }
    function doToYaml() {
        const r = format(input.value, {});
        if (!r.ok) { setStatus(false, T.fixFirst + errMsg(r), r, input.value); return; }
        out.value = jsonToYaml(r.value); setStatus(true, T.yamlOut);
    }
    function doFromYaml() {
        try {
            const v = yamlToJson(input.value);
            out.value = JSON.stringify(sortBox.checked ? sortKeys(v) : v, null, indentSel.value === 'tab' ? '\t' : Number(indentSel.value));
            setStatus(true, T.jsonOut);
        } catch (e) {
            if (!e.line) throw e;
            setStatus(false, T.yamlErr + e.line + ': ' + describeYaml(e, lang));
        }
    }
    const row = (kids) => el('div', { className: 'json-row' }, kids);
    input.addEventListener('input', () => { clearTimeout(input._t); input._t = setTimeout(live, 150); });
    treeBox.addEventListener('toggle', () => { if (treeBox.open) buildTree(); });
    root.append(
        el('label', { htmlFor: uid + '-in', textContent: T.input, className: 'json-lab' }), input,
        row([el('label', { htmlFor: uid + '-ind', textContent: T.indent, className: 'json-lab' }), indentSel,
            el('label', { className: 'json-chk' }, [sortBox, document.createTextNode(' ' + T.sort)])]),
        row([mk(T.format, () => doFormat(false)), mk(T.minify, () => doFormat(true)), mk(T.validate, live, true), mk(T.fix, doFix, true), mk(T.toYaml, doToYaml, true), mk(T.fromYaml, doFromYaml, true)]),
        status, snip, statsEl,
        el('label', { htmlFor: uid + '-out', textContent: T.output, className: 'json-lab' }), out, copyBtn,
        treeBox, el('p', { className: 'hint', textContent: T.yamlNote }), el('p', { className: 'hint', textContent: T.hint })
    );
    snip.hidden = true;
    live();
})();
