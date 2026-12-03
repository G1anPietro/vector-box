// js/strumenti/biglietto.js — business card maker: front (name, role, contacts) and back (big QR + one line), 85 × 55 mm.
// One drawing function paints the card on a canvas in millimetres: the preview, the PNG (600 dpi) and the printed sheet are the same picture.
// The QR matrix comes from js/vendor/qrcode.js (qrcode-generator, MIT). Nothing is stored on the server; the last card stays in localStorage.
(function () {
    'use strict';
    const W = 85, H = 55;                       // ISO 7810 ID-1 is 85.6 × 54; 85 × 55 is the usual European business card
    const LIMITS = { name: 40, role: 60, c0: 60, c1: 60, c2: 60, c3: 60, qr: 300, tag: 60 };
    const THEMES = {
        neon: { bg: '#0a0b14', fg: '#e9f4ff', accent: '#20e3ff', dim: '#8d97bd', glow: true, qrDark: '#0a0b14', qrLight: '#e9f4ff' },
        magenta: { bg: '#14081b', fg: '#fdeeff', accent: '#ff3fd0', dim: '#b796c8', glow: true, qrDark: '#14081b', qrLight: '#fdeeff' },
        terminal: { bg: '#040b06', fg: '#dcffe8', accent: '#39ff88', dim: '#7fae8f', glow: true, qrDark: '#040b06', qrLight: '#dcffe8' },
        carta: { bg: '#ffffff', fg: '#111111', accent: '#111111', dim: '#555555', glow: false, qrDark: '#000000', qrLight: '#ffffff' },
    };

    /** Every field as one trimmed line, no control characters, cut to its limit (by code point, so an emoji is never split). */
    function clean(f) {
        const out = {};
        for (const k of Object.keys(LIMITS)) out[k] = Array.from(String((f && f[k]) == null ? '' : f[k]).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()).slice(0, LIMITS[k]).join('');
        out.theme = f && THEMES[f.theme] ? f.theme : 'neon';
        return out;
    }
    const URL_RE = /^https?:\/\/\S+$/i, HOST_RE = /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i, MAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
    /** What the QR holds: the QR field if typed, else the first link among the contacts, else the first e-mail as mailto:, else nothing. */
    function qrText(f) {
        if (f.qr) return f.qr;
        const lines = [f.c0, f.c1, f.c2, f.c3].filter(Boolean);
        for (const l of lines) { if (URL_RE.test(l)) return l; if (!l.includes('@') && HOST_RE.test(l)) return 'https://' + l; }
        for (const l of lines) if (MAIL_RE.test(l)) return 'mailto:' + l;
        return '';
    }
    /** Print pages on A4 (mm): 'one' = one card at true size (front above back), 'sheet' = 2 × 5 cards per page, one page per side. Crop marks sit outside the cards. */
    function sheet(mode, sides) {
        const pages = [];
        if (mode === 'one') pages.push({ items: sides.map((s, i) => ({ side: s, x: (210 - W) / 2, y: 30 + i * (H + 15) })) });
        else for (const s of sides) { const items = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) items.push({ side: s, x: 20 + c * W, y: 11 + r * H }); pages.push({ items }); }
        for (const p of pages) {
            const xs = [...new Set(p.items.flatMap((i) => [i.x, i.x + W]))], ys = [...new Set(p.items.flatMap((i) => [i.y, i.y + H]))];
            const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
            p.marks = [...xs.flatMap((x) => [[x, y0 - 8, x, y0 - 2], [x, y1 + 2, x, y1 + 8]]), ...ys.flatMap((y) => [[x0 - 8, y, x0 - 2, y], [x1 + 2, y, x1 + 8, y]])];
        }
        return pages;
    }
    /** QR modules as rows of booleans (UTF-8, level M), or null when the text is empty or too long. */
    function qrMatrix(lib, text) {
        if (!text || !lib) return null;
        if (lib.stringToBytesFuncs && lib.stringToBytesFuncs['UTF-8']) lib.stringToBytes = lib.stringToBytesFuncs['UTF-8'];
        try { const q = lib(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), rows = []; for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(q.isDark(r, c)); rows.push(row); } return rows; } catch (e) { return null; }
    }

    const SANS = 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', MONO = '"Courier Prime", "Courier New", ui-monospace, monospace';
    /** Paints one side on a 2D context where 1 mm = k px. */
    function draw(g, k, side, f, qr) {
        const t = THEMES[f.theme] || THEMES.neon, mm = (v) => v * k;
        g.save();
        g.fillStyle = t.bg; g.fillRect(0, 0, mm(W), mm(H));
        if (t.glow) { g.fillStyle = 'rgba(255,255,255,0.035)'; for (let y = 0; y < H; y += 0.9) g.fillRect(0, mm(y), mm(W), Math.max(1, mm(0.3))); }   // faint scanlines
        // corner brackets
        g.strokeStyle = t.accent; g.lineWidth = mm(0.3); g.lineCap = 'square';
        const i = 2.6, a = 4;
        [[i, i, 1, 1], [W - i, i, -1, 1], [i, H - i, 1, -1], [W - i, H - i, -1, -1]].forEach(([x, y, dx, dy]) => { g.beginPath(); g.moveTo(mm(x), mm(y + dy * a)); g.lineTo(mm(x), mm(y)); g.lineTo(mm(x + dx * a), mm(y)); g.stroke(); });
        const text = (s, x, y, size, font, color, maxW, align) => {
            if (!s) return;
            g.font = font.replace('#', mm(size) + 'px'); g.textAlign = align || 'left'; g.textBaseline = 'alphabetic';
            const w = g.measureText(s).width;
            if (w > mm(maxW)) g.font = font.replace('#', (mm(size) * mm(maxW) / w) + 'px');   // too wide: shrink to fit, never cut
            g.fillStyle = color; g.fillText(s, mm(x), mm(y));
        };
        if (side === 'front') {
            if (t.glow) { g.shadowColor = t.accent; g.shadowBlur = mm(1.2); }
            text(f.name, 7.5, 15, 5.6, '700 # ' + SANS, t.fg, 70);
            g.shadowBlur = 0;
            text(f.role, 7.5, 20.5, 2.9, '600 # ' + SANS, t.accent, 70);
            g.fillStyle = t.accent; g.fillRect(mm(7.5), mm(23.4), mm(10), mm(0.45));
            const lines = [f.c0, f.c1, f.c2, f.c3].filter(Boolean);
            lines.forEach((l, n) => {
                const y = 47.5 - (lines.length - 1 - n) * 4.2;
                text('>', 7.5, y, 2.5, '700 # ' + MONO, t.accent, 3);
                text(l, 10.5, y, 2.5, '700 # ' + MONO, t.fg, 67);
            });
        } else {
            const size = 33, top = 5.5, x0 = (W - size) / 2;
            g.fillStyle = t.qrLight;
            g.beginPath(); if (g.roundRect) g.roundRect(mm(x0), mm(top), mm(size), mm(size), mm(1.2)); else g.rect(mm(x0), mm(top), mm(size), mm(size)); g.fill();
            if (qr) {
                const n = qr.length, quiet = 4, px = Math.max(1, Math.floor(mm(size) / (n + 2 * quiet)));   // whole pixels per module: no seams between modules
                const ox = Math.round(mm(x0) + (mm(size) - px * n) / 2), oy = Math.round(mm(top) + (mm(size) - px * n) / 2);
                g.fillStyle = t.qrDark;
                qr.forEach((row, r) => row.forEach((d, c) => { if (d) g.fillRect(ox + c * px, oy + r * px, px, px); }));
            }
            text(f.tag || f.name, W / 2, 45.5, 2.7, '700 # ' + SANS, t.fg, 74, 'center');
            text(f.tagSub, W / 2, 49.6, 2.2, '700 # ' + MONO, t.dim, 74, 'center');
        }
        g.restore();
    }

    const api = { W, H, LIMITS, THEMES, clean, qrText, sheet, qrMatrix, draw };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ---- UI
    const root = document.getElementById('tool-biglietto');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        name: 'Nome', role: 'Ruolo o sottotitolo', contacts: 'Contatti (una riga ciascuno)', ph: ['nome@esempio.it', 'esempio.it', '+39 333 123 4567', '@nickname'], namePh: 'Ada Rossi', rolePh: 'Studente di informatica',
        qr: 'Contenuto del QR', qrPh: 'Vuoto: il primo link o la prima e-mail dei contatti', tag: 'Riga sotto il QR', tagPh: 'Vuoto: il nome',
        theme: 'Stile', themes: { neon: 'Neon ciano', magenta: 'Neon magenta', terminal: 'Terminale', carta: 'Bianco e nero' },
        front: 'Fronte', back: 'Retro', qrIs: 'Il QR contiene:', qrNone: 'niente: scrivi un link, un\'e-mail o il contenuto del QR', qrLong: 'troppo lungo per un QR: accorcialo',
        png: 'Salva PNG', print: 'Stampa', mode: 'Cosa stampare', modes: { one: 'Un biglietto, misura reale', sheet: 'Foglio A4 da 10 con segni di taglio' }, sides: 'Lati', sidesOpt: { both: 'Fronte e retro', front: 'Solo fronte', back: 'Solo retro' },
        mine: 'Usa i dati del mio account', mineDone: 'Fatto: controlla i campi.', clear: 'Svuota', size: '85 × 55 mm. Stampa al 100% (senza "adatta alla pagina") per avere la misura vera.',
        local: 'Tutto resta nel tuo browser: l\'ultimo biglietto viene ricordato solo su questo dispositivo.', alt: 'Anteprima del biglietto',
    } : {
        name: 'Name', role: 'Role or subtitle', contacts: 'Contacts (one per line)', ph: ['name@example.com', 'example.com', '+44 7700 900123', '@handle'], namePh: 'Ada Rossi', rolePh: 'Computer science student',
        qr: 'QR content', qrPh: 'Empty: the first link or e-mail from the contacts', tag: 'Line under the QR', tagPh: 'Empty: your name',
        theme: 'Style', themes: { neon: 'Cyan neon', magenta: 'Magenta neon', terminal: 'Terminal', carta: 'Black and white' },
        front: 'Front', back: 'Back', qrIs: 'The QR holds:', qrNone: 'nothing: add a link, an e-mail or the QR content', qrLong: 'too long for a QR: shorten it',
        png: 'Save PNG', print: 'Print', mode: 'What to print', modes: { one: 'One card, true size', sheet: 'A4 sheet of 10 with crop marks' }, sides: 'Sides', sidesOpt: { both: 'Front and back', front: 'Front only', back: 'Back only' },
        mine: 'Use my account details', mineDone: 'Done: check the fields.', clear: 'Clear', size: '85 × 55 mm. Print at 100% (not "fit to page") to get the true size.',
        local: 'Everything stays in your browser: the last card is remembered on this device only.', alt: 'Card preview',
    };
    const KEY = 'vb-biglietto';
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); if (kids) n.append(...kids); return n; };
    let uid = 0;
    const field = (label, ctl) => { ctl.id = 'bc-' + (++uid); return el('div', { className: 'bc-field' }, [el('label', { htmlFor: ctl.id, textContent: label }), ctl]); };
    const inp = (k, ph) => el('input', { type: 'text', className: 'input', maxLength: LIMITS[k], placeholder: ph, autocomplete: 'off', spellcheck: false });
    const ins = { name: inp('name', T.namePh), role: inp('role', T.rolePh), c0: inp('c0', T.ph[0]), c1: inp('c1', T.ph[1]), c2: inp('c2', T.ph[2]), c3: inp('c3', T.ph[3]), qr: inp('qr', T.qrPh), tag: inp('tag', T.tagPh) };
    ins.name.spellcheck = ins.role.spellcheck = true;
    const contacts = el('fieldset', { className: 'bc-contacts' }, [el('legend', { textContent: T.contacts }), ...['c0', 'c1', 'c2', 'c3'].map((k, n) => { ins[k].setAttribute('aria-label', T.contacts + ' ' + (n + 1)); return ins[k]; })]);
    const themeBox = el('fieldset', { className: 'bc-themes' }, [el('legend', { textContent: T.theme })]);
    const radios = {};
    for (const k of Object.keys(THEMES)) {
        const r = el('input', { type: 'radio', name: 'bc-theme', value: k }); radios[k] = r;
        const sw = el('span', { className: 'bc-swatch' }); sw.style.background = THEMES[k].bg; sw.style.borderColor = THEMES[k].accent;
        themeBox.appendChild(el('label', { className: 'bc-theme' }, [r, sw, document.createTextNode(T.themes[k])]));
    }
    const mkCanvas = (label) => { const c = el('canvas', { width: W * 12, height: H * 12, className: 'bc-canvas' }); c.setAttribute('role', 'img'); c.setAttribute('aria-label', T.alt + ' — ' + label); return c; };
    const cvFront = mkCanvas(T.front), cvBack = mkCanvas(T.back);
    const qrInfo = el('p', { className: 'hint bc-qrinfo' }), qrShown = el('code', { className: 'bc-qrtext' });
    const btn = (label, cls) => el('button', { type: 'button', className: 'btn ' + (cls || 'ghost'), textContent: label });
    const bPngF = btn(T.png + ' — ' + T.front, 'btn'), bPngB = btn(T.png + ' — ' + T.back), bPrint = btn(T.print, 'btn'), bMine = btn(T.mine), bClear = btn(T.clear);
    bMine.hidden = true;
    const modeSel = el('select', { className: 'input' }, Object.keys(T.modes).map((k) => el('option', { value: k, textContent: T.modes[k] })));
    const sidesSel = el('select', { className: 'input' }, Object.keys(T.sidesOpt).map((k) => el('option', { value: k, textContent: T.sidesOpt[k] })));
    const status = el('p', { className: 'hint' }); status.setAttribute('aria-live', 'polite');

    let lib = typeof qrcode === 'function' ? qrcode : null, cur = null, qr = null;
    function read() { const f = {}; for (const k in ins) f[k] = ins[k].value; f.theme = (Object.keys(radios).find((k) => radios[k].checked)) || 'neon'; return clean(f); }
    function render() {
        cur = read();
        const q = qrText(cur);
        qr = qrMatrix(lib, q);
        cur.tagSub = q.replace(/^mailto:/i, '').replace(/^https?:\/\//i, '').replace(/\/$/, '');   // the QR content, shown as text under the code
        qrInfo.textContent = T.qrIs + ' ' + (!q ? T.qrNone : !qr && lib ? T.qrLong : '');
        qrShown.textContent = qr ? q : '';
        for (const [cv, side] of [[cvFront, 'front'], [cvBack, 'back']]) draw(cv.getContext('2d'), cv.width / W, side, cur, qr);
        try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { /* private mode: nothing remembered */ }
    }
    function big(side) { const k = 600 / 25.4, c = el('canvas', { width: Math.round(W * k), height: Math.round(H * k) }); draw(c.getContext('2d'), c.width / W, side, cur, qr); return c; }   // 600 dpi
    function save(side) {
        big(side).toBlob((b) => { if (!b) return; const u = URL.createObjectURL(b), a = el('a', { href: u, download: 'biglietto-' + side + '.png' }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png');
    }
    async function print() {
        const sides = sidesSel.value === 'both' ? ['front', 'back'] : [sidesSel.value];
        const src = {}; for (const s of sides) src[s] = big(s).toDataURL('image/png');
        let box = document.getElementById('bc-print');
        if (!box) { box = el('div', { id: 'bc-print' }); document.body.appendChild(box); }
        box.textContent = '';
        const imgs = [], NS = 'http://www.w3.org/2000/svg';
        for (const p of sheet(modeSel.value, sides)) {
            const page = el('div', { className: 'bc-page' });
            const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 210 297'); svg.setAttribute('class', 'bc-marks');
            for (const [x1, y1, x2, y2] of p.marks) { const l = document.createElementNS(NS, 'line'); Object.entries({ x1, y1, x2, y2 }).forEach(([a, v]) => l.setAttribute(a, v)); svg.appendChild(l); }
            page.appendChild(svg);
            for (const item of p.items) { const im = el('img', { src: src[item.side], alt: '' }); im.style.left = item.x + 'mm'; im.style.top = item.y + 'mm'; imgs.push(im); page.appendChild(im); }
            box.appendChild(page);
        }
        await Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
        document.body.classList.add('bc-printing');
        window.addEventListener('afterprint', () => { document.body.classList.remove('bc-printing'); box.textContent = ''; }, { once: true });
        window.print();
    }
    bPngF.addEventListener('click', () => save('front'));
    bPngB.addEventListener('click', () => save('back'));
    bPrint.addEventListener('click', print);
    bClear.addEventListener('click', () => { for (const k in ins) ins[k].value = ''; render(); });
    for (const k in ins) ins[k].addEventListener('input', render);
    for (const k in radios) radios[k].addEventListener('change', render);

    // logged in: offer the account's name and its @domain address (webmail boot answers only for accounts with the mail)
    let asked = false;
    async function checkAccount() {
        if (asked || document.getElementById('strumento-biglietto')?.hidden) return;
        asked = true;
        try { const s = await (await fetch('../api/check_session.php', { credentials: 'same-origin' })).json(); if (s && s.logged_in) { bMine.hidden = false; bMine.dataset.user = String(s.username || ''); } } catch (e) { /* offline: hand typing only */ }
    }
    bMine.addEventListener('click', async () => {
        let addr = '';
        try { const r = await fetch('../api/webmail.php?action=boot', { credentials: 'same-origin' }); if (r.ok) { const j = await r.json(); addr = (j.addresses && j.addresses[0] && j.addresses[0].address) || ''; } } catch (e) { /* no mailbox */ }
        ins.name.value = Array.from(bMine.dataset.user || '').slice(0, LIMITS.name).join('');
        if (addr && ![ins.c0, ins.c1, ins.c2, ins.c3].some((i) => i.value.trim() === addr)) { const free = [ins.c0, ins.c1, ins.c2, ins.c3].find((i) => !i.value.trim()) || ins.c0; free.value = addr; }
        status.textContent = T.mineDone; render();
    });
    window.addEventListener('hashchange', checkAccount);

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    const start = clean(saved || {});
    for (const k in ins) ins[k].value = start[k];
    radios[start.theme].checked = true;

    root.append(
        el('div', { className: 'bc-layout' }, [
            el('div', { className: 'bc-form' }, [field(T.name, ins.name), field(T.role, ins.role), contacts, field(T.qr, ins.qr), field(T.tag, ins.tag), themeBox, el('div', { className: 'bc-actions' }, [bMine, bClear])]),
            el('div', { className: 'bc-preview' }, [el('figure', {}, [cvFront, el('figcaption', { textContent: T.front })]), el('figure', {}, [cvBack, el('figcaption', { textContent: T.back })])]),
            el('div', { className: 'bc-out' }, [
                qrInfo, qrShown,
                el('div', { className: 'bc-actions' }, [bPngF, bPngB]),
                el('div', { className: 'bc-print-opts' }, [field(T.mode, modeSel), field(T.sides, sidesSel)]),
                el('div', { className: 'bc-actions' }, [bPrint]), status,
                el('p', { className: 'hint', textContent: T.size }), el('p', { className: 'hint', textContent: T.local }),
            ]),
        ]));
    render();
    checkAccount();
    if (document.fonts && document.fonts.load) document.fonts.load('700 10px "Courier Prime"').then(render, () => {});
    if (!lib) { const s = el('script', { src: '../js/vendor/qrcode.js?v=1.4.4' }); s.onload = () => { lib = typeof qrcode === 'function' ? qrcode : null; render(); }; document.head.appendChild(s); }
})();
