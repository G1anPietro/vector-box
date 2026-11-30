// js/strumenti/basi.js — number bases (2-36) with BigInt, two's complement, bit toggles, IEEE 754 breakdown, bitwise operations and a code point helper. Pure logic in `api`.
(function () {
    'use strict';
    const DIG = '0123456789abcdefghijklmnopqrstuvwxyz', MAXLEN = 4096;

    // parse digits in `base`. Returns {ok, value} or {ok:false, code, ch, pos}. Accepts a leading sign, spaces/underscores between digits and the 0x/0b/0o prefix when it matches the base.
    function parse(str, base) {
        base = base | 0;
        if (base < 2 || base > 36) return { ok: false, code: 'base' };
        let s = String(str).trim().replace(/[\s_]/g, ''), neg = false;
        if (s[0] === '-' || s[0] === '+') { neg = s[0] === '-'; s = s.slice(1); }
        const pre = { 16: /^0x/i, 2: /^0b/i, 8: /^0o/i }[base];
        if (pre && pre.test(s)) s = s.slice(2);
        if (!s) return { ok: false, code: 'empty' };
        if (s.length > MAXLEN) return { ok: false, code: 'toolong' };
        const B = BigInt(base);
        let v = 0n;
        for (let i = 0; i < s.length; i++) {
            const d = DIG.indexOf(s[i].toLowerCase());
            if (d < 0 || d >= base) return { ok: false, code: 'digit', ch: s[i], pos: i, base };
            v = v * B + BigInt(d);
        }
        return { ok: true, value: neg ? -v : v };
    }
    // number typed with an optional prefix (0x, 0b, 0o), decimal otherwise
    function parseAuto(str) { const s = String(str).trim().replace(/^[+-]/, ''); const b = /^0x/i.test(s) ? 16 : /^0b/i.test(s) ? 2 : /^0o/i.test(s) ? 8 : 10; return parse(str, b); }
    const toBase = (v, base, upper) => { const s = v.toString(base); return upper ? s.toUpperCase() : s; };
    // group digits from the right: 4 for binary (nibbles), 2 for hex (bytes), 3 for octal and decimal
    function group(s, n, sep) { const neg = s[0] === '-', d = neg ? s.slice(1) : s; let o = ''; for (let i = d.length; i > 0; i -= n) o = d.slice(Math.max(0, i - n), i) + (o ? (sep || ' ') + o : ''); return (neg ? '-' : '') + o; }
    const GROUP = { 2: 4, 8: 3, 10: 3, 16: 2 };
    const bitLength = (v) => (v < 0n ? -v : v).toString(2).replace(/^0$/, '').length;

    // ---- two's complement
    const WIDTHS = [8, 16, 32, 64];
    function pattern(v, bits) { return BigInt.asUintN(bits, v); }
    const fits = (v, bits) => v >= -(1n << BigInt(bits - 1)) && v < (1n << BigInt(bits));
    function twos(v) {
        return WIDTHS.map((bits) => {
            if (!fits(v, bits)) return { bits, fits: false };
            const p = pattern(v, bits);
            return { bits, fits: true, bin: p.toString(2).padStart(bits, '0'), hex: p.toString(16).padStart(bits / 4, '0'), unsigned: p, signed: BigInt.asIntN(bits, p) };
        });
    }
    function flip(p, i, bits) { return BigInt.asUintN(bits, p ^ (1n << BigInt(i))); }

    // ---- bitwise
    // ops: and or xor not shl shr (logical) sar (arithmetic); the result is cut to `bits`
    function bitwise(op, a, b, bits) {
        const m = (1n << BigInt(bits)) - 1n, A = BigInt.asUintN(bits, a), B = BigInt.asUintN(bits, b), n = Number(b);
        if (['shl', 'shr', 'sar'].includes(op) && (b < 0n || b > BigInt(bits))) return { ok: false, code: 'shift' };
        let r;
        switch (op) {
            case 'and': r = A & B; break; case 'or': r = A | B; break; case 'xor': r = A ^ B; break; case 'not': r = ~A & m; break;
            case 'shl': r = (A << BigInt(n)) & m; break; case 'shr': r = A >> BigInt(n); break; case 'sar': r = BigInt.asUintN(bits, BigInt.asIntN(bits, A) >> BigInt(n)); break;
            default: return { ok: false, code: 'op' };
        }
        return { ok: true, unsigned: r, signed: BigInt.asIntN(bits, r), bin: r.toString(2).padStart(bits, '0'), hex: r.toString(16).padStart(bits / 4, '0') };
    }

    // ---- IEEE 754
    function parseFloatInput(str) {
        const t = String(str).trim().replace(',', '.').toLowerCase();
        if (/^[+-]?(inf|infinity)$/.test(t)) return t[0] === '-' ? -Infinity : Infinity;
        if (t === 'nan') return NaN;
        if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(t)) return null;
        return Number(t);
    }
    // exact decimal expansion of a finite double: m * 2^e is a terminating decimal
    function exactDecimal(x) {
        if (!isFinite(x)) return String(x);
        if (x === 0) return Object.is(x, -0) ? '-0' : '0';
        const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, x);
        const b = dv.getBigUint64(0), neg = b >> 63n, ex = Number((b >> 52n) & 0x7ffn), fr = b & ((1n << 52n) - 1n);
        let m = ex ? fr | (1n << 52n) : fr, e = (ex || 1) - 1075, s;
        while (m % 2n === 0n && e < 0) { m /= 2n; e++; }
        if (e >= 0) s = (m << BigInt(e)).toString();
        else {
            let d = (m * 5n ** BigInt(-e)).toString(); const k = -e;
            if (d.length <= k) d = '0'.repeat(k - d.length + 1) + d;
            s = d.slice(0, d.length - k) + '.' + d.slice(d.length - k);
        }
        return (neg ? '-' : '') + s;
    }
    function ieee(x, size) {
        const E = size === 32 ? 8 : 11, M = size === 32 ? 23 : 52, bias = (1 << (E - 1)) - 1, dv = new DataView(new ArrayBuffer(8));
        let bits;
        if (size === 32) { dv.setFloat32(0, x); bits = BigInt(dv.getUint32(0)); } else { dv.setFloat64(0, x); bits = dv.getBigUint64(0); }
        const sign = Number(bits >> BigInt(size - 1)), expRaw = Number((bits >> BigInt(M)) & ((1n << BigInt(E)) - 1n)), mant = bits & ((1n << BigInt(M)) - 1n);
        const stored = size === 32 ? dv.getFloat32(0) : dv.getFloat64(0);
        const cls = expRaw === (1 << E) - 1 ? (mant ? 'nan' : 'inf') : expRaw === 0 ? (mant ? 'subnormal' : 'zero') : 'normal';
        const unbiased = cls === 'normal' ? expRaw - bias : 1 - bias;
        return {
            size, bits: bits.toString(2).padStart(size, '0'), hex: bits.toString(16).padStart(size / 4, '0'), sign, exp: expRaw.toString(2).padStart(E, '0'), mant: mant.toString(2).padStart(M, '0'),
            expRaw, bias, unbiased, mantInt: mant, cls, stored, exact: exactDecimal(stored), error: isFinite(x) && isFinite(stored) ? exactDecimal(stored) !== exactDecimal(x) : false
        };
    }

    // ---- characters
    function utf8(cp) { return [...new TextEncoder().encode(String.fromCodePoint(cp))]; }
    function charInfo(cp) {
        const s = String.fromCodePoint(cp), u8 = utf8(cp), u16 = [...s].length ? Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)) : [];
        const h = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
        return { cp, char: s, u: 'U+' + h(cp, 4), dec: String(cp), hex: cp.toString(16), oct: cp.toString(8), bin: cp.toString(2), utf8: u8.map((x) => h(x, 2)).join(' '), utf16: u16.map((x) => h(x, 4)).join(' '), control: cp < 32 || (cp >= 127 && cp < 160) };
    }
    function chars(text) { const out = []; for (const c of String(text)) { out.push(charInfo(c.codePointAt(0))); if (out.length >= 200) break; } return out; }
    // "65", "0x41", "U+0041" -> code point (null when invalid, surrogates or past U+10FFFF)
    function codePoint(str) {
        const t = String(str).trim();
        const r = /^u\+/i.test(t) ? parse(t.slice(2), 16) : parseAuto(t);
        if (!r.ok || r.value < 0n || r.value > 0x10ffffn || (r.value >= 0xd800n && r.value <= 0xdfffn)) return null;
        return Number(r.value);
    }
    const CTRL = 'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US'.split(' ');
    const asciiName = (n) => (n < 32 ? CTRL[n] : n === 127 ? 'DEL' : n === 32 ? 'SPACE' : String.fromCharCode(n));

    const api = { parse, parseAuto, toBase, group, GROUP, bitLength, twos, pattern, fits, flip, bitwise, parseFloatInput, exactDecimal, ieee, charInfo, chars, codePoint, asciiName, utf8, WIDTHS };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ---- UI
    const root = document.getElementById('tool-basi');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        val: 'Numero', base: 'Base di partenza', hint: 'Anche negativo. Spazi e _ sono ignorati; accetta 0x, 0b, 0o. Calcolo esatto con numeri di qualsiasi dimensione.', other: 'Altra base', upper: 'Esadecimale maiuscolo', copy: 'Copia', copied: 'Copiato',
        names: { 2: 'Binario (2)', 8: 'Ottale (8)', 10: 'Decimale (10)', 16: 'Esadecimale (16)' }, bits: (n) => 'Bit necessari (senza segno): ' + n,
        err: { empty: 'Scrivi un numero.', toolong: 'Numero troppo lungo (massimo 4096 cifre).', digit: (c, b) => 'La cifra "' + c + '" non è valida in base ' + b + ' (cifre ammesse: ' + DIG.slice(0, b).toUpperCase() + ').', shift: 'Lo scorrimento deve essere fra 0 e il numero di bit.', float: 'Numero decimale non valido.', op: 'Operazione non valida.', cp: 'Punto di codice non valido (0-10FFFF, senza surrogati).' },
        h2: 'Complemento a due', fitsNot: 'non entra', unsigned: 'senza segno', signed: 'con segno', h3: 'Bit', width: 'Larghezza', sgn: 'Interpreta con segno', bitHint: 'Tocca un bit per invertirlo: il numero in alto si aggiorna.', bitLabel: (i, v) => 'bit ' + i + ': ' + v,
        h4: 'Virgola mobile IEEE 754', fin: 'Numero decimale', sign: 'Segno', exp: 'Esponente', mant: 'Mantissa', stored: 'Valore memorizzato (esatto)', formula: 'Formula', f32: 'float32 (singola precisione)', f64: 'float64 (doppia precisione)',
        cls: { normal: 'normale', subnormal: 'subnormale', zero: 'zero', inf: 'infinito', nan: 'NaN' }, clsL: 'Tipo', rounded: 'Arrotondato: il valore memorizzato non coincide con quello scritto.', hexl: 'Esadecimale',
        h5: 'Operazioni bit a bit', a: 'A', b: 'B (o numero di posizioni)', op: 'Operazione', ops: { and: 'A AND B', or: 'A OR B', xor: 'A XOR B', not: 'NOT A', shl: 'A << B', shr: 'A >> B (logico)', sar: 'A >> B (aritmetico)' }, bitsw: 'Bit', opHint: 'Scrivi in decimale o con 0x / 0b / 0o. Il risultato è tagliato alla larghezza scelta.',
        h6: 'Caratteri e punti di codice', text: 'Testo', cpIn: 'Punto di codice (65, 0x41, U+0041)', col: ['Car.', 'Unicode', 'Dec', 'Hex', 'Bin', 'UTF-8', 'UTF-16'], ascii: 'Tabella ASCII (0-127)', acol: ['Dec', 'Hex', 'Oct', 'Bin', 'Car.'], res: 'Risultato', dec: 'Decimale', si: 'con segno', un: 'senza segno'
    } : {
        val: 'Number', base: 'Input base', hint: 'Negative allowed. Spaces and _ are ignored; 0x, 0b, 0o accepted. Exact for numbers of any size.', other: 'Other base', upper: 'Uppercase hex', copy: 'Copy', copied: 'Copied',
        names: { 2: 'Binary (2)', 8: 'Octal (8)', 10: 'Decimal (10)', 16: 'Hexadecimal (16)' }, bits: (n) => 'Bits needed (unsigned): ' + n,
        err: { empty: 'Type a number.', toolong: 'Number too long (4096 digits at most).', digit: (c, b) => 'The digit "' + c + '" is not valid in base ' + b + ' (allowed digits: ' + DIG.slice(0, b).toUpperCase() + ').', shift: 'The shift must be between 0 and the number of bits.', float: 'Invalid decimal number.', op: 'Invalid operation.', cp: 'Invalid code point (0-10FFFF, no surrogates).' },
        h2: 'Two\'s complement', fitsNot: 'does not fit', unsigned: 'unsigned', signed: 'signed', h3: 'Bits', width: 'Width', sgn: 'Read as signed', bitHint: 'Tap a bit to flip it: the number above updates.', bitLabel: (i, v) => 'bit ' + i + ': ' + v,
        h4: 'IEEE 754 floating point', fin: 'Decimal number', sign: 'Sign', exp: 'Exponent', mant: 'Mantissa', stored: 'Stored value (exact)', formula: 'Formula', f32: 'float32 (single precision)', f64: 'float64 (double precision)',
        cls: { normal: 'normal', subnormal: 'subnormal', zero: 'zero', inf: 'infinity', nan: 'NaN' }, clsL: 'Class', rounded: 'Rounded: the stored value is not the one you typed.', hexl: 'Hexadecimal',
        h5: 'Bitwise operations', a: 'A', b: 'B (or shift count)', op: 'Operation', ops: { and: 'A AND B', or: 'A OR B', xor: 'A XOR B', not: 'NOT A', shl: 'A << B', shr: 'A >> B (logical)', sar: 'A >> B (arithmetic)' }, bitsw: 'Bits', opHint: 'Write decimal or use 0x / 0b / 0o. The result is cut to the chosen width.',
        h6: 'Characters and code points', text: 'Text', cpIn: 'Code point (65, 0x41, U+0041)', col: ['Char', 'Unicode', 'Dec', 'Hex', 'Bin', 'UTF-8', 'UTF-16'], ascii: 'ASCII table (0-127)', acol: ['Dec', 'Hex', 'Oct', 'Bin', 'Char'], res: 'Result', dec: 'Decimal', si: 'signed', un: 'unsigned'
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); if (kids) n.append(...kids); return n; };
    let uid = 0;
    const field = (label, ctl) => { ctl.id = 'bs-' + (++uid); return el('div', { className: 'bs-field' }, [el('label', { htmlFor: ctl.id, textContent: label }), ctl]); };
    const sect = (title) => { const s = el('section', { className: 'bs-sect' }, [el('h3', { className: 'bs-h', textContent: title })]); root.appendChild(s); return s; };
    async function copyText(text, b) {
        try { await navigator.clipboard.writeText(text); } catch (e) { const t = el('textarea', { value: text }); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* text stays visible */ } t.remove(); }
        b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1500);
    }
    function line(label, shown, raw) {
        const b = el('button', { type: 'button', className: 'btn ghost small bs-copy', textContent: T.copy }); b.addEventListener('click', () => copyText(raw == null ? shown : raw, b));
        return el('div', { className: 'bs-row' }, [el('span', { className: 'bs-k', textContent: label }), el('code', { className: 'bs-v', textContent: shown }), b]);
    }
    const errMsg = (e) => (e.code === 'digit' ? T.err.digit(e.ch, e.base) : T.err[e.code] || T.err.empty);
    const errP = (e) => el('p', { className: 'bs-err', textContent: typeof e === 'string' ? e : errMsg(e), role: 'alert' });
    const baseSel = (def) => el('select', { className: 'input' }, Array.from({ length: 35 }, (_, i) => el('option', { value: i + 2, textContent: String(i + 2), selected: i + 2 === def })));

    // 1. converter + 2. two's complement
    const s1 = sect(T.val), inp = el('input', { type: 'text', className: 'input bs-mono', value: '255', autocomplete: 'off', spellcheck: false }), inBase = baseSel(10), othBase = baseSel(36), upper = el('input', { type: 'checkbox' });
    const upLab = el('label', { className: 'bs-check' }, [upper, document.createTextNode(' ' + T.upper)]);
    const out1 = el('div'), twosBox = el('div');
    s1.append(field(T.val, inp), el('p', { className: 'hint', textContent: T.hint }), field(T.base, inBase), field(T.other, othBase), upLab, out1);
    const s2 = sect(T.h2); s2.appendChild(twosBox);
    let current = 255n;
    function render1() {
        out1.textContent = ''; twosBox.textContent = '';
        const r = +inBase.value === 10 ? parseAuto(inp.value) : parse(inp.value, +inBase.value); // in base 10 a 0x/0b/0o prefix picks its own base
        inp.setAttribute('aria-invalid', r.ok ? 'false' : 'true');
        if (!r.ok) { out1.appendChild(errP(r)); return; }
        current = r.value;
        [2, 8, 10, 16].forEach((b) => { const s = toBase(r.value, b, upper.checked && b === 16); out1.appendChild(line(T.names[b], group(s, GROUP[b]), s)); });
        const o = toBase(r.value, +othBase.value, upper.checked); out1.appendChild(line(T.other + ' (' + othBase.value + ')', o));
        out1.appendChild(el('p', { className: 'hint', textContent: T.bits(bitLength(r.value)) }));
        twos(r.value).forEach((x) => {
            const box = el('div', { className: 'bs-twos' }, [el('strong', { textContent: x.bits + ' bit' })]);
            if (!x.fits) box.append(el('span', { className: 'bs-muted', textContent: ' — ' + T.fitsNot }));
            else { box.append(line(T.names[2].split(' ')[0], group(x.bin, 4), x.bin), line(T.hexl, '0x' + x.hex.toUpperCase(), x.hex), line(T.unsigned, x.unsigned.toString()), line(T.signed, x.signed.toString())); }
            twosBox.appendChild(box);
        });
        renderBits();
    }
    [inp, inBase, othBase, upper].forEach((c) => c.addEventListener('input', render1));

    // 3. bit toggles
    const s3 = sect(T.h3), wSel = el('select', { className: 'input' }, WIDTHS.map((w) => el('option', { value: w, textContent: String(w), selected: w === 8 }))), sgn = el('input', { type: 'checkbox' }), bitBox = el('div', { className: 'bs-bits' }), bitMsg = el('div');
    s3.append(field(T.width, wSel), el('label', { className: 'bs-check' }, [sgn, document.createTextNode(' ' + T.sgn)]), el('p', { className: 'hint', textContent: T.bitHint }), bitBox, bitMsg);
    function renderBits() {
        const bits = +wSel.value, p = pattern(current, bits);
        bitBox.textContent = ''; bitMsg.textContent = '';
        for (let hi = bits - 1; hi >= 0; hi -= 4) {
            const g = el('div', { className: 'bs-nib' });
            for (let i = hi; i > hi - 4; i--) {
                const on = (p >> BigInt(i)) & 1n, b = el('button', { type: 'button', className: 'bs-bit' + (on ? ' on' : ''), textContent: String(on) });
                b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', T.bitLabel(i, on));
                b.addEventListener('click', () => { const np = flip(p, i, bits), v = sgn.checked ? BigInt.asIntN(bits, np) : np; inBase.value = '10'; inp.value = v.toString(); render1(); });
                g.append(b, el('small', { className: 'bs-idx', textContent: String(i) }));
            }
            bitBox.appendChild(g);
        }
        bitMsg.appendChild(line(T.unsigned, p.toString())); bitMsg.appendChild(line(T.signed, BigInt.asIntN(bits, p).toString()));
    }
    wSel.addEventListener('input', renderBits); sgn.addEventListener('input', renderBits);

    // 4. IEEE 754
    const s4 = sect(T.h4), fIn = el('input', { type: 'text', className: 'input bs-mono', value: '0.1', autocomplete: 'off', spellcheck: false }), fOut = el('div');
    s4.append(field(T.fin, fIn), fOut);
    function bitsView(r) {
        const v = el('div', { className: 'bs-ieee' }, [el('span', { className: 'bs-sg', textContent: r.bits.slice(0, 1) }), el('span', { className: 'bs-ex', textContent: r.exp }), el('span', { className: 'bs-ma', textContent: r.mant })]);
        v.setAttribute('aria-label', T.sign + ' ' + r.sign + ', ' + T.exp + ' ' + r.exp + ', ' + T.mant + ' ' + r.mant); return v;
    }
    function renderF() {
        fOut.textContent = '';
        const x = parseFloatInput(fIn.value);
        if (x === null) { fOut.appendChild(errP(T.err.float)); return; }
        [32, 64].forEach((size) => {
            const r = ieee(x, size), box = el('div', { className: 'bs-twos' }, [el('strong', { textContent: size === 32 ? T.f32 : T.f64 }), bitsView(r)]);
            const f = r.cls === 'normal' || r.cls === 'subnormal' ? (r.sign ? '−' : '+') + (r.cls === 'normal' ? '1' : '0') + '.' + r.mant + '₂ × 2^' + r.unbiased : '';
            box.append(line(T.hexl, '0x' + r.hex.toUpperCase(), r.hex), line(T.sign, r.sign + (r.sign ? ' (−)' : ' (+)'), String(r.sign)), line(T.exp, r.exp + ' = ' + r.expRaw + ' (bias ' + r.bias + (r.cls === 'normal' || r.cls === 'subnormal' ? ', 2^' + r.unbiased : '') + ')', String(r.expRaw)), line(T.mant, r.mant, r.mant), line(T.stored, r.exact), line(T.clsL, T.cls[r.cls]));
            if (f) box.append(line(T.formula, f));
            if (r.error) box.append(el('p', { className: 'bs-muted', textContent: T.rounded }));
            fOut.appendChild(box);
        });
    }
    fIn.addEventListener('input', renderF);

    // 5. bitwise
    const s5 = sect(T.h5), aIn = el('input', { type: 'text', className: 'input bs-mono', value: '0xF0', autocomplete: 'off' }), bIn = el('input', { type: 'text', className: 'input bs-mono', value: '0b00111100', autocomplete: 'off' });
    const opSel = el('select', { className: 'input' }, Object.keys(T.ops).map((k) => el('option', { value: k, textContent: T.ops[k] }))), wSel2 = el('select', { className: 'input' }, WIDTHS.map((w) => el('option', { value: w, textContent: String(w), selected: w === 8 }))), bwOut = el('div');
    s5.append(field(T.a, aIn), field(T.b, bIn), field(T.op, opSel), field(T.bitsw, wSel2), el('p', { className: 'hint', textContent: T.opHint }), bwOut);
    function renderB() {
        bwOut.textContent = '';
        const a = parseAuto(aIn.value), b = opSel.value === 'not' ? { ok: true, value: 0n } : parseAuto(bIn.value);
        if (!a.ok) { bwOut.appendChild(errP(a)); return; } if (!b.ok) { bwOut.appendChild(errP(b)); return; }
        const r = bitwise(opSel.value, a.value, b.value, +wSel2.value);
        if (!r.ok) { bwOut.appendChild(errP(T.err[r.code])); return; }
        bwOut.append(line(T.names[2].split(' ')[0], group(r.bin, 4), r.bin), line(T.hexl, '0x' + r.hex.toUpperCase(), r.hex), line(T.un, r.unsigned.toString()), line(T.si, r.signed.toString()));
    }
    [aIn, bIn, opSel, wSel2].forEach((c) => c.addEventListener('input', renderB));

    // 6. characters
    const s6 = sect(T.h6), tIn = el('input', { type: 'text', className: 'input', value: 'Aé€😀', autocomplete: 'off' }), cIn = el('input', { type: 'text', className: 'input bs-mono', value: '0x1F600', autocomplete: 'off' }), cOut = el('div'), cpOut = el('div');
    s6.append(field(T.text, tIn), cOut, field(T.cpIn, cIn), cpOut);
    function table(head, rowsData, cls) {
        const tb = el('table', { className: 'bs-table ' + (cls || '') }), tr = el('tr'); head.forEach((h) => tr.appendChild(el('th', { textContent: h })));
        tb.appendChild(el('thead', {}, [tr])); const body = el('tbody'); rowsData.forEach((r) => body.appendChild(el('tr', {}, r.map((c) => el('td', { textContent: c }))))); tb.appendChild(body);
        return el('div', { className: 'bs-scroll' }, [tb]);
    }
    const show = (c) => (c.control ? '·' : c.char);
    function renderC() {
        cOut.textContent = ''; cpOut.textContent = '';
        const l = chars(tIn.value); if (l.length) cOut.appendChild(table(T.col, l.map((c) => [show(c), c.u, c.dec, c.hex.toUpperCase(), c.bin, c.utf8, c.utf16])));
        if (cIn.value.trim()) { const cp = codePoint(cIn.value); if (cp === null) cpOut.appendChild(errP(T.err.cp)); else { const c = charInfo(cp); cpOut.append(line(T.res, show(c) + '   ' + c.u + '   ' + c.utf8, c.control ? '' : c.char)); } }
    }
    tIn.addEventListener('input', renderC); cIn.addEventListener('input', renderC);
    const det = el('details', { className: 'bs-details' }, [el('summary', { textContent: T.ascii })]);
    det.addEventListener('toggle', () => { if (det.open && det.childNodes.length === 1) det.appendChild(table(T.acol, Array.from({ length: 128 }, (_, n) => [String(n), n.toString(16).toUpperCase().padStart(2, '0'), n.toString(8).padStart(3, '0'), n.toString(2).padStart(8, '0'), asciiName(n)]))); });
    s6.appendChild(det);
    render1(); renderF(); renderB(); renderC();
})();
