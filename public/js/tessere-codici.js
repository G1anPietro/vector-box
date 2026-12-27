// js/tessere-codici.js — the codes of the loyalty cards (js/tessere.js): which number fits which kind of code, the bars to draw, and a reader of
// EAN-13, EAN-8, UPC-A and Code 128 for the browsers without BarcodeDetector. No DOM here: tests/tessere.test.js runs it in Node.
// Bars are always a list of widths in modules: bar, space, bar, … starting and ending with a bar.
(function (root) {
    'use strict';
    const FORMATS = { ean_13: 'EAN-13', ean_8: 'EAN-8', upc_a: 'UPC-A', code_128: 'Code 128', code_39: 'Code 39', itf: 'ITF', qr_code: 'QR' };   // the names of BarcodeDetector
    const DIGITS = { ean_13: 13, ean_8: 8, upc_a: 12 };

    /** space, bar, space, bar of a digit in the left half; the right half has the same widths starting with a bar, the "G" ones are read backwards. */
    const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map((s) => [...s].map(Number));
    const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];   // the first digit of an EAN-13 is only here
    const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 '
        + '321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 '
        + '213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 '
        + '413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 '
        + '211412 211214 211232').split(' ').map((s) => [...s].map(Number));
    const STOP = [2, 3, 3, 1, 1, 1, 2];
    const C39 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*';
    const C39W = [0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049, 0x148, 0x019, 0x118, 0x058, 0x00D, 0x10C, 0x04C, 0x01C, 0x103, 0x043,
        0x142, 0x013, 0x112, 0x052, 0x007, 0x106, 0x046, 0x016, 0x181, 0x0C1, 0x1C0, 0x091, 0x190, 0x0D0, 0x085, 0x184, 0x0C4, 0x0A8, 0x0A2, 0x08A, 0x02A, 0x094];   // nine bits: 1 = wide
    const ITF = ['00110', '10001', '01001', '11000', '00101', '10100', '01100', '00011', '10010', '01010'];

    /** Is the last digit the one the others ask for? (EAN and UPC) */
    const checked = (s) => [...s].reverse().reduce((n, d, i) => n + d * (i % 2 ? 3 : 1), 0) % 10 === 0;

    /** Can this text be drawn as this kind of code? */
    function valid(format, s) {
        if (DIGITS[format]) return /^\d+$/.test(s) && s.length === DIGITS[format] && checked(s);
        if (format === 'code_128') return /^[ -~]{1,48}$/.test(s);
        if (format === 'code_39') return /^[0-9A-Z. $/+%-]{1,30}$/.test(s);
        if (format === 'itf') return /^(\d\d){1,20}$/.test(s);
        return format === 'qr_code' && s.length > 0 && s.length <= 600;
    }
    /** The kind of code of a number written by hand; anything else is most likely a Code 128. */
    const guess = (s) => ['ean_13', 'upc_a', 'ean_8', 'code_128', 'qr_code'].find((f) => valid(f, s)) || null;
    /** As long as an EAN or a UPC, but the last digit does not add up: probably a slip of the finger. */
    const slip = (s) => /^(\d{8}|\d{12,13})$/.test(s) && !checked(s);
    /** What was typed: the spaces printed between the digits are not part of the number. */
    const tidy = (s) => { const t = String(s).trim(), d = t.replace(/[\s-]/g, ''); return /^\d+$/.test(d) ? d : t; };

    /** The values of a Code 128: digits two by two (C) where there are at least four in a row, the rest one by one (B). */
    function values128(s) {
        const out = [];
        let set = '', i = 0;
        const to = (next) => { if (next !== set) { out.push(out.length ? { B: 100, C: 99 }[next] : { B: 104, C: 105 }[next]); set = next; } };
        while (i < s.length) {
            const run = /^\d*/.exec(s.slice(i))[0].length;
            if (set === 'C' ? run > 1 : run % 2 === 0 && (run >= 4 || (run && run === s.length))) { to('C'); out.push(+s.substr(i, 2)); i += 2; } else { to('B'); out.push(s.charCodeAt(i) - 32); i++; }
        }
        out.push(out.reduce((n, v, k) => n + v * (k || 1), 0) % 103);
        return out;
    }

    /** The widths of the bars and the spaces, without the white margins. */
    function bars(format, s) {
        if (format === 'upc_a') return bars('ean_13', '0' + s);
        if (format === 'ean_13' || format === 'ean_8') {
            const half = s.length >> 1, odd = s.length % 2, left = s.slice(odd, half + odd), par = odd ? PARITY[s[0]] : 'LLLL';
            return [1, 1, 1, ...[...left].flatMap((d, i) => (par[i] === 'G' ? [...L[d]].reverse() : L[d])), 1, 1, 1, 1, 1, ...[...s.slice(half + odd)].flatMap((d) => L[d]), 1, 1, 1];
        }
        if (format === 'code_128') return [...values128(s).flatMap((v) => C128[v]), ...STOP];
        if (format === 'code_39') return [...`*${s}*`].flatMap((c, i) => [...(i ? [1] : []), ...C39W[C39.indexOf(c)].toString(2).padStart(9, '0').split('').map((b) => (b === '1' ? 3 : 1))]);
        const out = [1, 1, 1, 1];   // itf: one digit in the bars, the next in the spaces between them
        for (let i = 0; i < s.length; i += 2) for (let k = 0; k < 5; k++) out.push(ITF[s[i]][k] === '1' ? 3 : 1, ITF[s[i + 1]][k] === '1' ? 3 : 1);
        return [...out, 3, 1, 1];
    }

    // ---------- the reader ----------
    /** The edges of a line of greys, at a fraction of a pixel, each one where the line crosses the middle between the darkest and the lightest around it. The first goes from white to black. */
    function edges(line) {
        const n = line.length, W = Math.max(8, n >> 5), out = [], lo = [], hi = [];
        for (let b = 0; b * W < n; b++) { let a = 255, z = 0; for (let i = b * W; i < Math.min(n, (b + 1) * W); i++) { if (line[i] < a) a = line[i]; if (line[i] > z) z = line[i]; } lo.push(a); hi.push(z); }
        const mid = lo.map((_, b) => { const a = Math.min(...lo.slice(Math.max(0, b - 1), b + 2)), z = Math.max(...hi.slice(Math.max(0, b - 1), b + 2)); return z - a < 30 ? a - 1 : (a + z) / 2; });   // no contrast: all white
        const at = (i) => { const x = i / W - 0.5, b = Math.max(0, Math.min(mid.length - 1, Math.floor(x))), c = Math.min(mid.length - 1, b + 1), k = Math.max(0, Math.min(1, x - b)); return mid[b] * (1 - k) + mid[c] * k; };
        let dark = false, before = line[0] - at(0);
        if (before < 0) dark = true;
        for (let i = 1; i < n; i++) {
            const d = line[i] - at(i);
            if ((d < 0) !== dark) { dark = !dark; if (dark || out.length) out.push(i - 1 + before / (before - d)); }
            before = d;
        }
        return out;
    }
    /** The digit or the character whose widths look most like these, or -1 when nothing does. */
    function nearest(table, w, from, modules) {
        const n = table[0].length;
        let sum = 0, best = -1, least = modules * 0.13, second = 99;
        for (let i = 0; i < n; i++) sum += w[from + i];
        for (let c = 0; c < table.length; c++) {
            let e = 0;
            for (let i = 0; i < n; i++) e += Math.abs(w[from + i] * modules / sum - table[c][i]);
            if (e < least) { second = least; least = e; best = c; } else if (e < second) second = e;
        }
        return second - least < 0.12 ? -1 : best;   // two of them as good as each other: better nothing than a wrong number
    }
    const LG = [...L, ...L.map((d) => [...d].reverse())];
    const near = (w, from, n, m) => { for (let i = from; i < from + n; i++) if (w[i] < m * 0.4 || w[i] > m * 1.8) return false; return true; };

    function readEan(w, i, digits) {   // digits: 6 or 4 in each half
        const n = digits * 8 + 11, modules = digits * 14 + 11;
        if (i + n > w.length) return null;
        let sum = 0;
        for (let k = i; k < i + n; k++) sum += w[k];
        const m = sum / modules;
        if (!near(w, i, 3, m) || !near(w, i + 3 + digits * 4, 5, m) || !near(w, i + n - 3, 3, m) || (w[i - 1] ?? 99) < m * 4 || (w[i + n] ?? 99) < m * 4) return null;
        let s = '', par = '';
        for (let d = 0; d < digits * 2; d++) {
            const right = d >= digits, c = nearest(right ? L : LG, w, i + 3 + d * 4 + (right ? 5 : 0), 7);
            if (c < 0) return null;
            s += c % 10; if (!right) par += c > 9 ? 'G' : 'L';
        }
        if (digits === 4) return par === 'LLLL' && checked(s) ? { format: 'ean_8', code: s } : null;
        const first = PARITY.indexOf(par);
        if (first < 0 || !checked(first + s)) return null;
        return first ? { format: 'ean_13', code: first + s } : { format: 'upc_a', code: s };
    }
    function read128(w, i) {
        const start = i + 6 <= w.length ? nearest(C128, w, i, 11) : -1;
        if (start < 103) return null;
        const one = (w[i] + w[i + 1] + w[i + 2] + w[i + 3] + w[i + 4] + w[i + 5]) / 11;
        if ((w[i - 1] ?? 99) < one * 4) return null;
        const v = [start];
        for (let k = i + 6; ; k += 6) {
            if (k + 7 > w.length || v.length > 60) return null;
            if (nearest([STOP], w, k, 13) === 0 && (w[k + 7] ?? 99) > one * 4) break;
            const c = nearest(C128, w, k, 11);
            if (c < 0 || c > 102) return null;
            v.push(c);
        }
        const sum = v.pop();
        if (v.length < 2 || v.reduce((n, x, k) => n + x * (k || 1), 0) % 103 !== sum) return null;
        let set = 'ABC'[start - 103], once = '', s = '';
        for (const x of v.slice(1)) {
            const now = once || set; once = '';
            if (now === 'C' && x < 100) s += String(x).padStart(2, '0');
            else if (x < 96) { if (now === 'A' && x > 63) return null; s += String.fromCharCode(x + 32); }   // control characters: they cannot be typed or drawn here
            else if (x === 99) set = 'C'; else if (x === 100 && now !== 'B') set = 'B'; else if (x === 101 && now !== 'A') set = 'A'; else if (x === 98) once = now === 'A' ? 'B' : 'A';
            else return null;   // shortcut: a code with FNC (GS1 labels) is not read, it would be drawn without it
        }
        return valid('code_128', s) ? { format: 'code_128', code: s } : null;
    }
    function readLine(line) {
        const e = edges(line), w = e.slice(1).map((x, i) => x - e[i]);
        if (w.length % 2 === 0) w.pop();   // the first and the last one are bars
        for (const r of [w, [...w].reverse()]) {   // then upside down
            for (let i = 0; i + 25 <= r.length; i += 2) { const found = readEan(r, i, 6) || readEan(r, i, 4) || read128(r, i); if (found) return found; }
        }
        return null;
    }
    /** The bar code in a picture (the ImageData of a canvas), or null. Lines across, then lines down; the same answer from two lines is needed. */
    function readBars({ data, width, height }) {
        const seen = new Set();
        for (const [n, lines, step, next] of [[width, height, 4, width * 4], [height, width, width * 4, 4]]) {
            for (let k = 1; k < 48; k++) {
                const y = Math.round(lines * (0.5 + (k >> 1) * (k % 2 ? 1 : -1) / 50)), line = new Float32Array(n);   // from the middle outwards
                if (y < 1 || y >= lines - 1) continue;
                for (let x = 0, p = y * next; x < n; x++, p += step) line[x] = data[p] * 0.3 + data[p + 1] * 0.6 + data[p + 2] * 0.1;
                const r = readLine(line), key = r && r.format + r.code;
                if (key && seen.has(key)) return r;
                if (key) seen.add(key);
            }
        }
        return null;
    }

    const api = { FORMATS, valid, guess, slip, tidy, bars, readBars };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VBCodici = api;
})(typeof window !== 'undefined' ? window : globalThis);
