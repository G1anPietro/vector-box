// js/strumenti/encoder.js — encoder / converter tool of pages/strumenti.php (moved from the desktop Toolbox window). Pure functions in `api` (tested in tests/strumenti-encoder.test.js).
(function () {
    'use strict';
    // 5-row block font for the ASCII banner ('#' = filled)
    const FONT = {
        A: ".###./#...#/#####/#...#/#...#", B: "####./#...#/####./#...#/####.",
        C: ".####/#..../#..../#..../.####", D: "####./#...#/#...#/#...#/####.",
        E: "#####/#..../####./#..../#####", F: "#####/#..../####./#..../#....",
        G: ".####/#..../#..##/#...#/.###.", H: "#...#/#...#/#####/#...#/#...#",
        I: "###/.#./.#./.#./###", J: "..###/...#./...#./#..#./.##..",
        K: "#...#/#..#./###../#..#./#...#", L: "#..../#..../#..../#..../#####",
        M: "#...#/##.##/#.#.#/#...#/#...#", N: "#...#/##..#/#.#.#/#..##/#...#",
        O: ".###./#...#/#...#/#...#/.###.", P: "####./#...#/####./#..../#....",
        Q: ".###./#...#/#.#.#/#..#./.##.#", R: "####./#...#/####./#..#./#...#",
        S: ".####/#..../.###./....#/####.", T: "#####/..#../..#../..#../..#..",
        U: "#...#/#...#/#...#/#...#/.###.", V: "#...#/#...#/#...#/.#.#./..#..",
        W: "#...#/#...#/#.#.#/##.##/#...#", X: "#...#/.#.#./..#../.#.#./#...#",
        Y: "#...#/.#.#./..#../..#../..#..", Z: "#####/...#./..#../.#.../#####",
        0: ".###./#..##/#.#.#/##..#/.###.", 1: ".#./##./.#./.#./###",
        2: "####./....#/.###./#..../#####", 3: "####./....#/.###./....#/####.",
        4: "#...#/#...#/#####/....#/....#", 5: "#####/#..../####./....#/####.",
        6: ".###./#..../####./#...#/.###.", 7: "#####/....#/...#./..#../..#..",
        8: ".###./#...#/.###./#...#/.###.", 9: ".###./#...#/.####/....#/.###.",
        " ": "../../../../..", "!": "#/#/#/./#", "?": "###./...#/.##./..../.#..",
        ".": "././././#", "-": ".../.../###/.../...",
        ":": "./#/./#/.", "_": "...../...../...../...../#####",
    };
    const MORSE = {
        A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
        K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
        U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
        0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...',
        8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.',
        '-': '-....-', ':': '---...', '@': '.--.-.', '=': '-...-',
    };
    const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
    const bytes = (s) => Array.from(new TextEncoder().encode(s));
    const hex = (b) => b.toString(16).padStart(2, '0');
    const shiftLetters = (str, n) => str.replace(/[a-z]/gi, (c) => {
        const base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + n) % 26 + 26) % 26 + base);
    });
    const api = {
        shiftLetters,
        rot47: (str) => str.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94))),
        banner: (text) => text.split('\n').map((line) => {
            const glyphs = [...line.toUpperCase().slice(0, 40)].map((ch) => (FONT[ch] || FONT['?']).split('/'));
            if (glyphs.length === 0) return '';
            return [0, 1, 2, 3, 4].map((row) => glyphs.map((g) => g[row]).join('.')
                .replace(/#/g, '█').replace(/\./g, ' ').replace(/\s+$/, '')).join('\n');
        }).join('\n\n'),
        morseEncode: (str) => str.toUpperCase().split(/\s+/).filter(Boolean)
            .map((word) => [...word].map((c) => MORSE[c] || '?').join(' ')).join(' / '),
        morseDecode: (str) => str.trim().split(/\s*\/\s*|\s{3,}/)
            .map((word) => word.split(/\s+/).filter(Boolean).map((code) => MORSE_REV[code] || '?').join('')).join(' '),
        binEncode: (str) => bytes(str).map((b) => b.toString(2).padStart(8, '0')).join(' '),
        binDecode: (str) => {
            const b = str.replace(/[^01]/g, '').match(/.{8}/g) || [];
            return new TextDecoder().decode(new Uint8Array(b.map((x) => parseInt(x, 2))));
        },
        b64Encode: (s) => btoa(Array.from(bytes(s), (b) => String.fromCharCode(b)).join('')),
        b64Decode: (s) => new TextDecoder().decode(Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0))),
        hexEncode: (s) => bytes(s).map(hex).join(' '),
        hexDecode: (s) => {
            const h = s.replace(/0x|[\s,:]/gi, '');
            if (!/^([0-9a-f]{2})*$/i.test(h)) throw new Error('not hexadecimal');
            return new TextDecoder().decode(new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16))));
        },
        sha256: async (s) => Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(hex).join(''),
    };
    const MODES = {
        'b64-enc': ['Base64 Encode', api.b64Encode], 'b64-dec': ['Base64 Decode', api.b64Decode],
        'url-enc': ['URL Encode', encodeURIComponent], 'url-dec': ['URL Decode', decodeURIComponent],
        'hex-enc': ['Hex Encode', api.hexEncode], 'hex-dec': ['Hex Decode', api.hexDecode], 'sha256': ['SHA-256 Hash', api.sha256],
        'banner': ['ASCII Banner', api.banner], 'rot13': ['ROT13', (s) => shiftLetters(s, 13)], 'rot47': ['ROT47', api.rot47],
        'caesar': ['Caesar Shift (+key)', (s, k) => shiftLetters(s, k)], 'caesar-dec': ['Caesar Unshift (-key)', (s, k) => shiftLetters(s, -k)],
        'morse-enc': ['Morse Encode', api.morseEncode], 'morse-dec': ['Morse Decode', api.morseDecode],
        'bin-enc': ['Binary Encode', api.binEncode], 'bin-dec': ['Binary Decode', api.binDecode],
    };
    api.MODES = MODES;
    api.convert = async (mode, text, key) => MODES[mode][1](text, Math.min(25, Math.max(1, parseInt(key, 10) || 3)));
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-encoder');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it
        ? { mode: 'Modalità', key: 'Chiave di Cesare', inp: 'Testo da convertire...', out: 'Risultato...', copy: 'Copia', copied: 'Copiato', err: 'ERRORE: input non valido per la modalità scelta' }
        : { mode: 'Mode', key: 'Caesar key', inp: 'Input raw string...', out: 'Converted result...', copy: 'Copy', copied: 'Copied', err: 'ERROR: invalid input for the selected mode' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const select = el('select', { className: 'input', ariaLabel: T.mode }, Object.entries(MODES).map(([v, m]) => el('option', { value: v, textContent: m[0] })));
    const keyIn = el('input', { type: 'number', className: 'input enc-key', min: 1, max: 25, value: 3, title: T.key, ariaLabel: T.key, hidden: true });
    const input = el('textarea', { className: 'input', placeholder: T.inp, rows: 5, ariaLabel: T.inp });
    const output = el('textarea', { className: 'input', placeholder: T.out, rows: 5, readOnly: true, ariaLabel: T.out });
    const btn = el('button', { type: 'button', className: 'btn small', textContent: T.copy });
    let seq = 0;
    async function run() {
        const me = ++seq;                                   // ignore stale async results (SHA-256)
        keyIn.hidden = !select.value.startsWith('caesar');
        output.wrap = select.value === 'banner' ? 'off' : 'soft';
        let r = '';
        if (input.value) { try { r = await api.convert(select.value, input.value, keyIn.value); } catch (e) { r = '>> ' + T.err; } }
        if (me === seq) output.value = r;
    }
    btn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(output.value); }
        catch (e) { output.select(); try { document.execCommand('copy'); } catch (e2) { /* the result stays visible */ } }
        btn.textContent = T.copied; setTimeout(() => { btn.textContent = T.copy; }, 1500);
    });
    input.addEventListener('input', run); select.addEventListener('change', run); keyIn.addEventListener('input', run);
    root.append(el('div', { className: 'enc-row' }, [select, keyIn]), input, output, btn);
})();
