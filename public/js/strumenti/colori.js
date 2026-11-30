// js/strumenti/colori.js — colour converter: HEX/RGB/HSL/HWB/names in, every format out, palettes, WCAG contrast, nearest name, colour-blindness preview. Everything runs in the browser.
(function () {
    'use strict';
    const NAMES_SRC = 'aliceblue f0f8ff,antiquewhite faebd7,aqua 00ffff,aquamarine 7fffd4,azure f0ffff,beige f5f5dc,bisque ffe4c4,black 000000,blanchedalmond ffebcd,blue 0000ff,blueviolet 8a2be2,brown a52a2a,burlywood deb887,cadetblue 5f9ea0,chartreuse 7fff00,chocolate d2691e,coral ff7f50,cornflowerblue 6495ed,cornsilk fff8dc,crimson dc143c,cyan 00ffff,darkblue 00008b,darkcyan 008b8b,darkgoldenrod b8860b,darkgray a9a9a9,darkgreen 006400,darkgrey a9a9a9,darkkhaki bdb76b,darkmagenta 8b008b,darkolivegreen 556b2f,darkorange ff8c00,darkorchid 9932cc,darkred 8b0000,darksalmon e9967a,darkseagreen 8fbc8f,darkslateblue 483d8b,darkslategray 2f4f4f,darkslategrey 2f4f4f,darkturquoise 00ced1,darkviolet 9400d3,deeppink ff1493,deepskyblue 00bfff,dimgray 696969,dimgrey 696969,dodgerblue 1e90ff,firebrick b22222,floralwhite fffaf0,forestgreen 228b22,fuchsia ff00ff,gainsboro dcdcdc,ghostwhite f8f8ff,gold ffd700,goldenrod daa520,gray 808080,green 008000,greenyellow adff2f,grey 808080,honeydew f0fff0,hotpink ff69b4,indianred cd5c5c,indigo 4b0082,ivory fffff0,khaki f0e68c,lavender e6e6fa,lavenderblush fff0f5,lawngreen 7cfc00,lemonchiffon fffacd,lightblue add8e6,lightcoral f08080,lightcyan e0ffff,lightgoldenrodyellow fafad2,lightgray d3d3d3,lightgreen 90ee90,lightgrey d3d3d3,lightpink ffb6c1,lightsalmon ffa07a,lightseagreen 20b2aa,lightskyblue 87cefa,lightslategray 778899,lightslategrey 778899,lightsteelblue b0c4de,lightyellow ffffe0,lime 00ff00,limegreen 32cd32,linen faf0e6,magenta ff00ff,maroon 800000,mediumaquamarine 66cdaa,mediumblue 0000cd,mediumorchid ba55d3,mediumpurple 9370db,mediumseagreen 3cb371,mediumslateblue 7b68ee,mediumspringgreen 00fa9a,mediumturquoise 48d1cc,mediumvioletred c71585,midnightblue 191970,mintcream f5fffa,mistyrose ffe4e1,moccasin ffe4b5,navajowhite ffdead,navy 000080,oldlace fdf5e6,olive 808000,olivedrab 6b8e23,orange ffa500,orangered ff4500,orchid da70d6,palegoldenrod eee8aa,palegreen 98fb98,paleturquoise afeeee,palevioletred db7093,papayawhip ffefd5,peachpuff ffdab9,peru cd853f,pink ffc0cb,plum dda0dd,powderblue b0e0e6,purple 800080,rebeccapurple 663399,red ff0000,rosybrown bc8f8f,royalblue 4169e1,saddlebrown 8b4513,salmon fa8072,sandybrown f4a460,seagreen 2e8b57,seashell fff5ee,sienna a0522d,silver c0c0c0,skyblue 87ceeb,slateblue 6a5acd,slategray 708090,slategrey 708090,snow fffafa,springgreen 00ff7f,steelblue 4682b4,tan d2b48c,teal 008080,thistle d8bfd8,tomato ff6347,turquoise 40e0d0,violet ee82ee,wheat f5deb3,white ffffff,whitesmoke f5f5f5,yellow ffff00,yellowgreen 9acd32';
    const NAMES = {};
    NAMES_SRC.split(',').forEach((p) => { const [n, h] = p.split(' '); NAMES[n] = h; });

    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    const round = (x, d) => { const m = Math.pow(10, d || 0); const v = Math.round((x + Number.EPSILON) * m) / m; return v === 0 ? 0 : v; };
    const num = (x, d) => String(round(x, d));
    const hex2 = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

    // ---- parsing ----
    function parseHue(s) {
        const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/i.exec(s);
        if (!m) return NaN;
        let v = parseFloat(m[1]); const u = (m[2] || 'deg').toLowerCase();
        if (u === 'grad') v *= 0.9; else if (u === 'rad') v *= 180 / Math.PI; else if (u === 'turn') v *= 360;
        return ((v % 360) + 360) % 360;
    }
    function parseNum(s, full) { // number or percentage (percentage of `full`)
        const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/i.exec(s);
        if (!m) return NaN;
        return m[2] ? parseFloat(m[1]) / 100 * full : parseFloat(m[1]);
    }
    function hslToRgb(h, s, l) { // h 0-360, s,l 0-1 -> 0-255
        const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
        const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
        return [f(0) * 255, f(8) * 255, f(4) * 255];
    }
    function hwbToRgb(h, w, b) {
        if (w + b >= 1) { const g = w / (w + b) * 255; return [g, g, g]; }
        return hslToRgb(h, 1, 0.5).map((c) => (c / 255 * (1 - w - b) + w) * 255);
    }
    function parse(input) {
        let s = String(input == null ? '' : input).trim().toLowerCase();
        if (!s) return null;
        if (NAMES[s]) s = '#' + NAMES[s];
        if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
        let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
        if (m && (s[0] === '#' || /^[0-9a-f]{6}$|^[0-9a-f]{8}$/.test(s))) {
            let h = m[1];
            if (h.length < 6) h = h.split('').map((c) => c + c).join('');
            return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
        }
        m = /^(rgba?|hsla?|hwb)\(\s*([^)]*?)\s*\)$/.exec(s);
        if (!m) return null;
        const fn = m[1].slice(0, 3), parts = m[2].split(/\s*[,/]\s*|\s+/).filter(Boolean);
        if (parts.length < 3 || parts.length > 4) return null;
        let a = 1;
        if (parts[3] != null) { a = parseNum(parts[3], 1); if (Number.isNaN(a)) return null; }
        a = clamp(a, 0, 1);
        let rgb;
        if (fn === 'rgb') {
            const v = parts.slice(0, 3).map((p) => parseNum(p, 255));
            if (v.some(Number.isNaN)) return null;
            rgb = v;
        } else {
            const h = parseHue(parts[0]), p1 = parseNum(parts[1], 1), p2 = parseNum(parts[2], 1);
            if ([h, p1, p2].some(Number.isNaN)) return null;
            // legacy hsl() without % is tolerated: 50 means 50%
            const f1 = /%/.test(parts[1]) ? p1 : p1 > 1 ? p1 / 100 : p1, f2 = /%/.test(parts[2]) ? p2 : p2 > 1 ? p2 / 100 : p2;
            rgb = fn === 'hsl' ? hslToRgb(h, clamp(f1, 0, 1), clamp(f2, 0, 1)) : hwbToRgb(h, clamp(f1, 0, 1), clamp(f2, 0, 1));
        }
        return { r: clamp(rgb[0], 0, 255), g: clamp(rgb[1], 0, 255), b: clamp(rgb[2], 0, 255), a };
    }

    // ---- conversions ----
    function toHsl(c) {
        const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
        let h = 0, s = 0;
        if (d > 1e-12) {
            s = d / (1 - Math.abs(2 * l - 1));
            h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h = (h * 60 + 360) % 360;
        }
        return { h, s: clamp(s, 0, 1), l };
    }
    function toHwb(c) { const h = toHsl(c).h; return { h, w: Math.min(c.r, c.g, c.b) / 255, b: 1 - Math.max(c.r, c.g, c.b) / 255 }; }
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const unlin = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    function toOklab(c) {
        const r = lin(c.r), g = lin(c.g), b = lin(c.b);
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
    }
    function fromOklab(o) {
        const l = Math.pow(o.L + 0.3963377774 * o.a + 0.2158037573 * o.b, 3), m = Math.pow(o.L - 0.1055613458 * o.a - 0.0638541728 * o.b, 3), s = Math.pow(o.L - 0.0894841775 * o.a - 1.291485548 * o.b, 3);
        return [unlin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), unlin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), unlin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
    }
    function toOklch(c) {
        const o = toOklab(c), C = Math.hypot(o.a, o.b);
        return { L: o.L, C, h: C < 4e-4 ? 0 : ((Math.atan2(o.b, o.a) * 180 / Math.PI) + 360) % 360 };
    }
    function toLab(c) { // CIE Lab, D50 (as CSS lab())
        const r = lin(c.r), g = lin(c.g), b = lin(c.b);
        const X = 0.4360747 * r + 0.3850649 * g + 0.1430804 * b, Y = 0.2225045 * r + 0.7168786 * g + 0.0606169 * b, Z = 0.0139322 * r + 0.0971045 * g + 0.7141733 * b;
        const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
        const fx = f(X / 0.96429), fy = f(Y), fz = f(Z / 0.82511);
        return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
    }
    function formats(c) {
        const hex = '#' + hex2(c.r) + hex2(c.g) + hex2(c.b), A = c.a < 1, al = num(c.a, 3);
        const hsl = toHsl(c), hwb = toHwb(c), lch = toOklch(c), lab = toLab(c);
        const R = Math.round(clamp(c.r, 0, 255)), G = Math.round(clamp(c.g, 0, 255)), B = Math.round(clamp(c.b, 0, 255));
        const H = num(hsl.h), S = num(hsl.s * 100), Lm = num(hsl.l * 100);
        return {
            hex: hex + (A ? hex2(c.a * 255) : ''),
            rgb: A ? `rgba(${R}, ${G}, ${B}, ${al})` : `rgb(${R}, ${G}, ${B})`,
            hsl: A ? `hsla(${H}, ${S}%, ${Lm}%, ${al})` : `hsl(${H}, ${S}%, ${Lm}%)`,
            hwb: `hwb(${H} ${num(hwb.w * 100)}% ${num(hwb.b * 100)}%${A ? ' / ' + al : ''})`,
            oklch: `oklch(${num(lch.L * 100, 2)}% ${num(lch.C, 3)} ${num(lch.h, 2)}${A ? ' / ' + al : ''})`,
            lab: `lab(${num(lab.L, 2)}% ${num(lab.a, 2)} ${num(lab.b, 2)}${A ? ' / ' + al : ''})`,
            name: nameOf(c)
        };
    }
    function nameOf(c) { // exact match only (alpha ignored)
        const h = hex2(c.r) + hex2(c.g) + hex2(c.b);
        for (const n in NAMES) if (NAMES[n] === h) return n;
        return null;
    }
    const NAMED_LAB = Object.keys(NAMES).map((n) => ({ n, o: toOklab(parse('#' + NAMES[n])) }));
    function nearestName(c) {
        const o = toOklab(c); let best = null, bd = Infinity;
        for (const e of NAMED_LAB) { const d = (e.o.L - o.L) ** 2 + (e.o.a - o.a) ** 2 + (e.o.b - o.b) ** 2; if (d < bd) { bd = d; best = e.n; } }
        return { name: best, hex: '#' + NAMES[best], exact: bd < 1e-10 };
    }

    // ---- palettes ----
    const fromHsl = (h, s, l, a) => { const [r, g, b] = hslToRgb(((h % 360) + 360) % 360, s, l); return { r, g, b, a: a == null ? 1 : a }; };
    const mix = (c, t, k) => ({ r: c.r + (t.r - c.r) * k, g: c.g + (t.g - c.g) * k, b: c.b + (t.b - c.b) * k, a: c.a });
    const SCHEMES = ['complementary', 'analogous', 'triadic', 'tetradic', 'shades', 'tints', 'tones'];
    function palette(c, scheme) {
        const hs = toHsl(c), rot = (d) => fromHsl(hs.h + d, hs.s, hs.l, c.a);
        const steps = (t) => [1, 2, 3, 4, 5].map((i) => mix(c, t, i / 6));
        switch (scheme) {
            case 'complementary': return [c, rot(180)];
            case 'analogous': return [rot(-60), rot(-30), c, rot(30), rot(60)];
            case 'triadic': return [c, rot(120), rot(240)];
            case 'tetradic': return [c, rot(90), rot(180), rot(270)];
            case 'shades': return steps({ r: 0, g: 0, b: 0 });
            case 'tints': return steps({ r: 255, g: 255, b: 255 });
            case 'tones': return steps({ r: 128, g: 128, b: 128 });
            default: return [c];
        }
    }

    // ---- WCAG ----
    function luminance(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
    function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    function wcag(ratio) { // compare the unrounded ratio, as the spec does
        return { aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5 };
    }
    function over(c, bg) { return { r: c.r * c.a + bg.r * (1 - c.a), g: c.g * c.a + bg.g * (1 - c.a), b: c.b * c.a + bg.b * (1 - c.a), a: 1 }; }

    // ---- colour blindness (Machado 2009, severity 1, on linear RGB) ----
    const CVD = {
        protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
        deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
        tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]]
    };
    function simulate(c, kind) {
        const m = CVD[kind], v = [lin(c.r), lin(c.g), lin(c.b)];
        const o = m.map((row) => clamp(row[0] * v[0] + row[1] * v[1] + row[2] * v[2], 0, 1));
        return { r: clamp(unlin(o[0]), 0, 255), g: clamp(unlin(o[1]), 0, 255), b: clamp(unlin(o[2]), 0, 255), a: c.a };
    }

    const api = { NAMES, parse, formats, toHsl, toHwb, toOklch, toLab, toOklab, fromOklab, nameOf, nearestName, palette, SCHEMES, luminance, contrast, wcag, over, simulate, hslToRgb, hwbToRgb, hex: (c) => '#' + hex2(c.r) + hex2(c.g) + hex2(c.b) };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const root = document.getElementById('tool-colori');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        title: 'Colore', hint: 'Scrivi un colore in HEX (3, 4, 6 o 8 cifre), rgb(), hsl(), hwb() o un nome CSS. Tutto resta nel tuo browser.', bad: 'Colore non riconosciuto.',
        picker: 'Selettore colore', alpha: 'Trasparenza', copy: 'Copia', copied: 'Copiato', nearest: 'Nome più vicino', exact: 'nome esatto',
        formats: 'Formati', approx: 'OKLCH e Lab sono calcolati dai valori sRGB.', pal: 'Palette', scheme: 'Schema', click: 'Clicca un colore per copiare l’HEX.',
        schemes: { complementary: 'Complementare', analogous: 'Analoghi', triadic: 'Triade', tetradic: 'Tetrade', shades: 'Ombre (verso il nero)', tints: 'Tinte (verso il bianco)', tones: 'Toni (verso il grigio)' },
        contrast: 'Contrasto WCAG', fg: 'Testo', bg: 'Sfondo', ratio: 'Rapporto', normal: 'Testo normale', large: 'Testo grande', pass: 'OK', fail: 'No', sample: 'Testo di esempio', sampleBig: 'Testo grande 24px',
        cvd: 'Daltonismo', normalv: 'Visione normale', protanopia: 'Protanopia', deuteranopia: 'Deuteranopia', tritanopia: 'Tritanopia', swap: 'Inverti'
    } : {
        title: 'Colour', hint: 'Type a colour as HEX (3, 4, 6 or 8 digits), rgb(), hsl(), hwb() or a CSS name. Everything stays in your browser.', bad: 'Colour not recognised.',
        picker: 'Colour picker', alpha: 'Alpha', copy: 'Copy', copied: 'Copied', nearest: 'Nearest name', exact: 'exact name',
        formats: 'Formats', approx: 'OKLCH and Lab are computed from the sRGB values.', pal: 'Palette', scheme: 'Scheme', click: 'Click a colour to copy its HEX.',
        schemes: { complementary: 'Complementary', analogous: 'Analogous', triadic: 'Triadic', tetradic: 'Tetradic', shades: 'Shades (towards black)', tints: 'Tints (towards white)', tones: 'Tones (towards grey)' },
        contrast: 'WCAG contrast', fg: 'Text', bg: 'Background', ratio: 'Ratio', normal: 'Normal text', large: 'Large text', pass: 'Pass', fail: 'Fail', sample: 'Sample text', sampleBig: 'Large text 24px',
        cvd: 'Colour blindness', normalv: 'Normal vision', protanopia: 'Protanopia', deuteranopia: 'Deuteranopia', tritanopia: 'Tritanopia', swap: 'Swap'
    };
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    let uid = 0;
    const field = (label, ctl) => { const id = 'colori-' + (++uid); ctl.id = id; const w = el('div', 'colori-field'), lb = el('label', 'colori-label', label); lb.htmlFor = id; w.append(lb, ctl); return w; };
    async function copy(text, btn) {
        try { await navigator.clipboard.writeText(text); }
        catch (e) { const t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* value stays visible */ } t.remove(); }
        if (btn) { const old = btn.dataset.t || btn.textContent; btn.dataset.t = old; btn.textContent = T.copied; setTimeout(() => { btn.textContent = old; }, 1200); }
    }
    const css = (c) => `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${c.a})`;
    const swatch = (c, label) => { const b = el('button', 'colori-sw'); b.type = 'button'; b.style.background = css(c); b.title = label; b.setAttribute('aria-label', T.copy + ' ' + label); b.addEventListener('click', () => copy(label, null)); return b; };

    const main = el('input', 'input'); main.type = 'text'; main.value = '#3b82f6'; main.spellcheck = false; main.autocomplete = 'off';
    const picker = el('input', 'colori-picker'); picker.type = 'color';
    const alpha = el('input', 'colori-alpha'); alpha.type = 'range'; alpha.min = '0'; alpha.max = '100'; alpha.value = '100';
    const row1 = el('div', 'colori-row'); row1.append(field(T.title, main), field(T.picker, picker), field(T.alpha, alpha));
    const msg = el('p', 'colori-error'); msg.setAttribute('role', 'alert');
    const prev = el('div', 'colori-prev'), out = el('div'), palBox = el('div'), conBox = el('div'), cvdBox = el('div');
    root.append(row1, el('p', 'hint', T.hint), msg, prev, out, palBox, conBox, cvdBox);

    let cur = parse(main.value), mounted = false;
    function line(label, value) {
        const r = el('div', 'colori-line'), b = el('button', 'btn small', T.copy); b.type = 'button';
        b.addEventListener('click', () => copy(value, b));
        r.append(el('span', 'colori-k', label), el('code', 'colori-v', value), b);
        return r;
    }
    function render() {
        const ok = !!cur; msg.textContent = ok || !main.value.trim() ? '' : T.bad; main.setAttribute('aria-invalid', ok ? 'false' : 'true');
        prev.hidden = out.hidden = palBox.hidden = conBox.hidden = cvdBox.hidden = !ok;
        if (!ok) return;
        prev.style.background = css(cur);
        out.textContent = ''; out.appendChild(el('h3', 'colori-h', T.formats));
        const f = formats(cur);
        [['HEX', f.hex], ['RGB', f.rgb], ['HSL', f.hsl], ['HWB', f.hwb], ['OKLCH', f.oklch], ['Lab', f.lab]].forEach((p) => out.appendChild(line(p[0], p[1])));
        if (f.name) out.appendChild(line('CSS', f.name));
        const nn = nearestName(cur), nl = line(T.nearest, nn.name + (nn.exact ? ' (' + T.exact + ')' : ' ' + nn.hex));
        nl.prepend(swatch({ ...parse(nn.hex), a: 1 }, nn.hex)); out.appendChild(nl);
        out.appendChild(el('p', 'hint', T.approx));
        renderPal(); renderCon(); renderCvd();
    }
    let scheme = 'complementary';
    function renderPal() {
        palBox.textContent = ''; palBox.appendChild(el('h3', 'colori-h', T.pal));
        const sel = el('select', 'input');
        SCHEMES.forEach((s) => { const o = el('option', '', T.schemes[s]); o.value = s; sel.appendChild(o); });
        sel.value = scheme; sel.addEventListener('change', () => { scheme = sel.value; renderPal(); });
        palBox.appendChild(field(T.scheme, sel));
        const strip = el('div', 'colori-strip');
        palette(cur, scheme).forEach((c) => strip.appendChild(swatch(c, formats(c).hex)));
        palBox.append(strip, el('p', 'hint', T.click));
        const hexes = el('div', 'colori-hexes'); palette(cur, scheme).forEach((c) => hexes.appendChild(el('code', '', formats(c).hex))); palBox.appendChild(hexes);
    }
    const fg = el('input', 'input'), bg = el('input', 'input'); fg.value = '#ffffff'; bg.value = '#3b82f6';
    [fg, bg].forEach((i) => { i.type = 'text'; i.spellcheck = false; i.autocomplete = 'off'; i.addEventListener('input', renderCon); });
    const swap = el('button', 'btn small', T.swap); swap.type = 'button'; swap.addEventListener('click', () => { const t = fg.value; fg.value = bg.value; bg.value = t; renderCon(); });
    const conOut = el('div');
    function renderCon() {
        if (!conOut.parentNode) { conBox.append(el('h3', 'colori-h', T.contrast), field(T.fg, fg), field(T.bg, bg), swap, conOut); }
        conOut.textContent = '';
        const a = parse(fg.value), b = parse(bg.value);
        if (!a || !b) { conOut.appendChild(el('p', 'colori-error', T.bad)); return; }
        const B = over(b, { r: 255, g: 255, b: 255 }), A = over(a, B), r = contrast(A, B), w = wcag(r);
        const pv = el('div', 'colori-contrast'); pv.style.background = css(B); pv.style.color = css(A);
        pv.append(el('div', '', T.sample), el('div', 'colori-big', T.sampleBig)); conOut.appendChild(pv);
        const big = el('p', 'colori-ratio', T.ratio + ': ' + (Math.floor(r * 100) / 100).toFixed(2) + ' : 1'); conOut.appendChild(big);
        const tb = el('table', 'colori-table'), hd = el('tr'); ['', 'AA', 'AAA'].forEach((x) => hd.appendChild(el('th', '', x))); tb.appendChild(hd);
        [[T.normal, w.aaNormal, w.aaaNormal], [T.large, w.aaLarge, w.aaaLarge]].forEach((x) => {
            const tr = el('tr'); tr.appendChild(el('td', '', x[0]));
            [x[1], x[2]].forEach((p) => tr.appendChild(el('td', p ? 'colori-ok' : 'colori-no', p ? T.pass : T.fail)));
            tb.appendChild(tr);
        });
        const sc = el('div', 'colori-scroll'); sc.appendChild(tb); conOut.appendChild(sc);
    }
    function renderCvd() {
        cvdBox.textContent = ''; cvdBox.appendChild(el('h3', 'colori-h', T.cvd));
        const base = [cur, ...palette(cur, 'triadic').slice(1), ...palette(cur, 'analogous').slice(3, 4)].map((c) => over(c, { r: 255, g: 255, b: 255 }));
        [['normalv', null], ['protanopia', 'protanopia'], ['deuteranopia', 'deuteranopia'], ['tritanopia', 'tritanopia']].forEach((k) => {
            const r = el('div', 'colori-cvdrow'), s = el('div', 'colori-strip small');
            base.forEach((c) => { const x = k[1] ? simulate(c, k[1]) : c; s.appendChild(swatch(x, formats(x).hex)); });
            r.append(el('span', 'colori-k', T[k[0]]), s); cvdBox.appendChild(r);
        });
    }
    function setFromText() { cur = parse(main.value); if (cur) { picker.value = api.hex(cur); alpha.value = String(Math.round(cur.a * 100)); } render(); }
    main.addEventListener('input', setFromText);
    picker.addEventListener('input', () => { const p = parse(picker.value); cur = { ...p, a: Number(alpha.value) / 100 }; main.value = formats(cur).hex; render(); });
    alpha.addEventListener('input', () => { if (!cur) return; cur = { ...cur, a: Number(alpha.value) / 100 }; main.value = formats(cur).hex; render(); });
    picker.value = api.hex(cur);
    render(); renderCon();
})();
