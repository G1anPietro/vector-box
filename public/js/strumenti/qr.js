// js/strumenti/qr.js — QR code generator on top of js/vendor/qrcode.js (qrcode-generator 1.4.4). Payload builders and the SVG/contrast helpers are pure and live in `api`; the QR matrix itself comes from the vendor library. Nothing is sent anywhere.
(function () {
    'use strict';
    const fail = (code) => { throw new Error(code); };
    const trim = (s) => String(s == null ? '' : s).trim();

    // ---- payload builders
    const wifiEsc = (s) => String(s).replace(/([\\;,:"])/g, '\\$1');
    function wifi(f) {
        const ssid = String(f.ssid == null ? '' : f.ssid);
        if (!ssid) fail('ssid');
        const enc = f.enc === 'WEP' || f.enc === 'nopass' ? f.enc : 'WPA';
        if (enc !== 'nopass' && !f.pass) fail('pass');
        return 'WIFI:T:' + enc + ';S:' + wifiEsc(ssid) + ';' + (enc === 'nopass' ? '' : 'P:' + wifiEsc(f.pass) + ';') + (f.hidden ? 'H:true;' : '') + ';';
    }
    function mailto(f) {
        const to = trim(f.to);
        if (!/^[^\s@,]+@[^\s@,]+$/.test(to)) fail('email');
        const q = [];
        if (trim(f.subject)) q.push('subject=' + encodeURIComponent(f.subject));
        if (f.body) q.push('body=' + encodeURIComponent(f.body));
        return 'mailto:' + to + (q.length ? '?' + q.join('&') : '');
    }
    function tel(f) {
        const n = trim(f.number).replace(/[\s().-]/g, '');
        if (!/^\+?\d{3,20}$/.test(n)) fail('phone');
        return 'tel:' + n;
    }
    function sms(f) {
        const n = trim(f.number).replace(/[\s().-]/g, '');
        if (!/^\+?\d{3,20}$/.test(n)) fail('phone');
        return 'SMSTO:' + n + ':' + String(f.body || '').replace(/\r?\n/g, ' ');
    }
    const vEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
    function vcard(f) {
        const first = trim(f.first), last = trim(f.last);
        if (!first && !last && !trim(f.org)) fail('name');
        const L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + vEsc(last) + ';' + vEsc(first) + ';;;', 'FN:' + vEsc((first + ' ' + last).trim() || trim(f.org))];
        if (trim(f.org)) L.push('ORG:' + vEsc(trim(f.org)));
        if (trim(f.phone)) L.push('TEL:' + vEsc(trim(f.phone)));
        if (trim(f.email)) L.push('EMAIL:' + vEsc(trim(f.email)));
        if (trim(f.url)) L.push('URL:' + trim(f.url).replace(/[\r\n]/g, ''));
        L.push('END:VCARD');
        return L.join('\r\n');
    }
    function geo(f) {
        const la = Number(String(f.lat).trim().replace(',', '.')), lo = Number(String(f.lon).trim().replace(',', '.'));
        if (String(f.lat).trim() === '' || String(f.lon).trim() === '' || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) fail('geo');
        return 'geo:' + la + ',' + lo;
    }
    function text(f) { const s = String(f.text == null ? '' : f.text); if (!s.trim()) fail('empty'); return s; }
    const BUILDERS = { text, wifi, email: mailto, phone: tel, sms, vcard, geo, free: text };
    function payload(type, fields) { const b = BUILDERS[type]; if (!b) fail('type'); return b(fields || {}); }

    // ---- matrix, svg, colours
    const ECL = ['L', 'M', 'Q', 'H'];
    function matrix(lib, str, ecl) {
        if (!ECL.includes(ecl)) ecl = 'M';
        if (lib.stringToBytesFuncs && lib.stringToBytesFuncs['UTF-8']) lib.stringToBytes = lib.stringToBytesFuncs['UTF-8'];
        let q;
        try { q = lib(0, ecl); q.addData(str); q.make(); } catch (e) { fail('toolong'); }
        const n = q.getModuleCount(), rows = [];
        for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(q.isDark(r, c)); rows.push(row); }
        return { n, rows };
    }
    const HEX = /^#[0-9a-f]{6}$/i;
    function svg(m, o) {
        o = o || {};
        const fg = HEX.test(o.fg) ? o.fg : '#000000', bg = HEX.test(o.bg) ? o.bg : '#ffffff', q = o.quiet == null ? 4 : Math.max(0, o.quiet | 0), t = m.n + 2 * q;
        let d = '';
        m.rows.forEach((row, r) => { for (let c = 0; c < m.n;) { if (!row[c]) { c++; continue; } let e = c; while (e < m.n && row[e]) e++; d += 'M' + (c + q) + ' ' + (r + q) + 'h' + (e - c) + 'v1h-' + (e - c) + 'z'; c = e; } });
        const px = o.size ? ' width="' + o.size + '" height="' + o.size + '"' : '';
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '"' + px + ' shape-rendering="crispEdges"><rect width="' + t + '" height="' + t + '" fill="' + bg + '"/><path fill="' + fg + '" d="' + d + '"/></svg>';
    }
    function lum(hex) { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
    function contrast(fg, bg) { const a = lum(fg), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }
    // 'ok' | 'low' (ratio under 3: many scanners fail) | 'inverted' (light modules on a dark ground: some scanners cannot read it)
    function contrastWarning(fg, bg) { if (!HEX.test(fg) || !HEX.test(bg)) return 'ok'; if (contrast(fg, bg) < 3) return 'low'; return lum(fg) > lum(bg) ? 'inverted' : 'ok'; }
    // integer pixels per module so the PNG stays sharp
    const scaleFor = (n, quiet, size) => Math.max(1, Math.floor(size / (n + 2 * quiet)));

    const api = { wifiEsc, wifi, mailto, tel, sms, vcard, geo, text, payload, matrix, svg, contrast, contrastWarning, scaleFor };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ---- UI
    const root = document.getElementById('tool-qr');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        type: 'Tipo di contenuto', types: { text: 'Testo / URL', wifi: 'Wi-Fi', email: 'E-mail', phone: 'Telefono', sms: 'SMS', vcard: 'Biglietto da visita (vCard)', geo: 'Posizione (geo)', free: 'Testo libero (più righe)' },
        f: { text: 'Testo o indirizzo', ssid: 'Nome della rete (SSID)', pass: 'Password', enc: 'Sicurezza', hidden: 'Rete nascosta', to: 'Indirizzo e-mail', subject: 'Oggetto', body: 'Messaggio', number: 'Numero di telefono', first: 'Nome', last: 'Cognome', org: 'Azienda', phone: 'Telefono', email: 'E-mail', url: 'Sito web', lat: 'Latitudine', lon: 'Longitudine', free: 'Testo' },
        enc: { WPA: 'WPA/WPA2/WPA3', WEP: 'WEP', nopass: 'Nessuna (rete aperta)' },
        ecl: 'Correzione errori', eclOpt: { L: 'L (7%)', M: 'M (15%)', Q: 'Q (25%)', H: 'H (30%)' }, size: 'Dimensione (px)', fg: 'Colore del codice', bg: 'Colore dello sfondo', quiet: 'Margine bianco (moduli)',
        warnLow: 'Contrasto basso: molti lettori non riusciranno a leggere il codice. Usa un colore più scuro sul chiaro.', warnInv: 'Codice chiaro su sfondo scuro: alcuni lettori non lo leggono. Meglio scuro su chiaro.',
        png: 'Scarica PNG', svg: 'Scarica SVG', copyImg: 'Copia immagine', copied: 'Copiato', copyTxt: 'Copia il contenuto', copiedTxt: 'Copiato', print: 'Stampa foglio', copies: 'Copie sul foglio',
        err: { ssid: 'Scrivi il nome della rete.', pass: 'Scrivi la password della rete.', email: 'Indirizzo e-mail non valido.', phone: 'Numero di telefono non valido (da 3 a 20 cifre, con + facoltativo).', name: 'Scrivi almeno nome, cognome o azienda.', geo: 'Coordinate non valide (latitudine -90..90, longitudine -180..180).', empty: 'Scrivi qualcosa da codificare.', toolong: 'Il contenuto è troppo lungo per un codice QR con questo livello di correzione. Abbassa il livello o accorcia il testo.', type: 'Tipo non valido.', lib: 'Impossibile caricare la libreria QR.' },
        hint: 'Il codice viene creato nel tuo browser: niente viene inviato a un server. Tutti i campi Wi-Fi, vCard ecc. sono salvati solo nel codice.', content: 'Contenuto codificato', pngFail: 'Copia immagine non disponibile in questo browser: usa Scarica PNG.', alt: 'Codice QR', sheet: 'Codice QR'
    } : {
        type: 'Content type', types: { text: 'Text / URL', wifi: 'Wi-Fi', email: 'E-mail', phone: 'Phone', sms: 'SMS', vcard: 'Contact card (vCard)', geo: 'Location (geo)', free: 'Free text (several lines)' },
        f: { text: 'Text or address', ssid: 'Network name (SSID)', pass: 'Password', enc: 'Security', hidden: 'Hidden network', to: 'E-mail address', subject: 'Subject', body: 'Message', number: 'Phone number', first: 'First name', last: 'Last name', org: 'Company', phone: 'Phone', email: 'E-mail', url: 'Website', lat: 'Latitude', lon: 'Longitude', free: 'Text' },
        enc: { WPA: 'WPA/WPA2/WPA3', WEP: 'WEP', nopass: 'None (open network)' },
        ecl: 'Error correction', eclOpt: { L: 'L (7%)', M: 'M (15%)', Q: 'Q (25%)', H: 'H (30%)' }, size: 'Size (px)', fg: 'Code colour', bg: 'Background colour', quiet: 'Quiet zone (modules)',
        warnLow: 'Low contrast: many scanners will fail to read the code. Use a darker colour on a light ground.', warnInv: 'Light code on a dark ground: some scanners cannot read it. Dark on light is safer.',
        png: 'Download PNG', svg: 'Download SVG', copyImg: 'Copy image', copied: 'Copied', copyTxt: 'Copy content', copiedTxt: 'Copied', print: 'Print sheet', copies: 'Copies on the sheet',
        err: { ssid: 'Enter the network name.', pass: 'Enter the network password.', email: 'Invalid e-mail address.', phone: 'Invalid phone number (3 to 20 digits, optional +).', name: 'Enter at least a first name, last name or company.', geo: 'Invalid coordinates (latitude -90..90, longitude -180..180).', empty: 'Type something to encode.', toolong: 'The content is too long for a QR code at this error-correction level. Lower the level or shorten the text.', type: 'Invalid type.', lib: 'Could not load the QR library.' },
        hint: 'The code is made in your browser: nothing is sent to a server. Wi-Fi, vCard etc. fields are stored only inside the code.', content: 'Encoded content', pngFail: 'Copy image is not available in this browser: use Download PNG.', alt: 'QR code', sheet: 'QR code'
    };
    const FIELDS = {
        text: [['text', 'text']], wifi: [['ssid', 'text'], ['pass', 'text'], ['enc', 'select', ['WPA', 'WEP', 'nopass']], ['hidden', 'check']], email: [['to', 'text'], ['subject', 'text'], ['body', 'area']],
        phone: [['number', 'tel']], sms: [['number', 'tel'], ['body', 'area']], vcard: [['first', 'text'], ['last', 'text'], ['org', 'text'], ['phone', 'tel'], ['email', 'text'], ['url', 'text']],
        geo: [['lat', 'text'], ['lon', 'text']], free: [['text', 'area']]
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); if (kids) n.append(...kids); return n; };
    let uid = 0;
    const row = (label, ctl) => { ctl.id = 'qr-' + (++uid); return el('div', { className: 'qr-field' }, [el('label', { htmlFor: ctl.id, textContent: label }), ctl]); };
    const typeSel = el('select', { className: 'input' }, Object.keys(T.types).map((k) => el('option', { value: k, textContent: T.types[k] })));
    const fieldsBox = el('div', { className: 'qr-fields' });
    const eclSel = el('select', { className: 'input' }, ECL.map((k) => el('option', { value: k, textContent: T.eclOpt[k], selected: k === 'M' })));
    const sizeIn = el('input', { type: 'number', className: 'input', min: 128, max: 2048, step: 32, value: 512 });
    const quietIn = el('input', { type: 'number', className: 'input', min: 0, max: 10, value: 4 });
    const fgIn = el('input', { type: 'color', className: 'qr-color', value: '#000000' }), bgIn = el('input', { type: 'color', className: 'qr-color', value: '#ffffff' });
    const warn = el('p', { className: 'qr-warn' }); warn.setAttribute('role', 'status');
    const err = el('p', { className: 'qr-err' }); err.setAttribute('role', 'alert');
    const prev = el('div', { className: 'qr-preview' }), content = el('code', { className: 'qr-content' });
    const status = el('p', { className: 'hint' }); status.setAttribute('aria-live', 'polite');
    const copiesIn = el('input', { type: 'number', className: 'input', min: 1, max: 24, value: 6 });
    const inputs = {};
    function buildFields() {
        fieldsBox.textContent = ''; Object.keys(inputs).forEach((k) => delete inputs[k]);
        FIELDS[typeSel.value].forEach(([k, kind, opts]) => {
            const lab = typeSel.value === 'free' ? T.f.free : T.f[k];
            let c;
            if (kind === 'area') c = el('textarea', { className: 'input', rows: 4 });
            else if (kind === 'select') c = el('select', { className: 'input' }, opts.map((v) => el('option', { value: v, textContent: T.enc[v] })));
            else if (kind === 'check') { c = el('input', { type: 'checkbox' }); c.id = 'qr-' + (++uid); inputs[k] = c; fieldsBox.appendChild(el('div', { className: 'qr-field' }, [el('label', { className: 'qr-check', htmlFor: c.id }, [c, document.createTextNode(' ' + lab)])])); c.addEventListener('input', render); return; }
            else c = el('input', { type: kind, className: 'input', autocomplete: 'off', spellcheck: false });
            if (k === 'pass') c.type = 'text';
            inputs[k] = c; c.addEventListener('input', render); fieldsBox.appendChild(row(lab, c));
        });
    }
    function values() { const v = {}; for (const k in inputs) v[k] = inputs[k].type === 'checkbox' ? inputs[k].checked : inputs[k].value; return v; }
    let lib = null, cur = null;   // cur = {m, o, str}
    function opt() { return { fg: fgIn.value, bg: bgIn.value, quiet: Math.min(10, Math.max(0, parseInt(quietIn.value, 10) || 0)) }; }
    function render() {
        err.textContent = ''; prev.textContent = ''; content.textContent = ''; cur = null;
        const w = contrastWarning(fgIn.value, bgIn.value); warn.textContent = w === 'low' ? T.warnLow : w === 'inverted' ? T.warnInv : '';
        if (!lib) return;
        let str, m;
        try { str = payload(typeSel.value, values()); m = matrix(lib, str, eclSel.value); } catch (e) { err.textContent = T.err[e.message] || T.err.toolong; return; }
        const o = opt(); cur = { m, o, str };
        const s = new DOMParser().parseFromString(svg(m, o), 'image/svg+xml').documentElement;
        s.setAttribute('role', 'img'); s.setAttribute('aria-label', T.alt); s.setAttribute('class', 'qr-svg');
        prev.appendChild(document.importNode(s, true));
        content.textContent = str;
    }
    const pngBlob = () => new Promise((res) => {
        const { m, o } = cur, size = Math.min(4096, Math.max(128, parseInt(sizeIn.value, 10) || 512)), sc = scaleFor(m.n, o.quiet, size), t = m.n + 2 * o.quiet;
        const cv = el('canvas', { width: sc * t, height: sc * t }), g = cv.getContext('2d');
        g.fillStyle = HEX.test(o.bg) ? o.bg : '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = HEX.test(o.fg) ? o.fg : '#000';
        m.rows.forEach((r, y) => r.forEach((d, x) => { if (d) g.fillRect((x + o.quiet) * sc, (y + o.quiet) * sc, sc, sc); }));
        cv.toBlob(res, 'image/png');
    });
    function save(blob, name) { const u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
    const flash = (b, t0, t1) => { b.textContent = t1; setTimeout(() => { b.textContent = t0; }, 1500); };
    const mkBtn = (label, fn, cls) => { const b = el('button', { type: 'button', className: 'btn ' + (cls || 'ghost'), textContent: label }); b.addEventListener('click', () => { if (cur) fn(b); }); return b; };
    const bPng = mkBtn(T.png, async () => save(await pngBlob(), 'qr.png'), 'btn');
    const bSvg = mkBtn(T.svg, () => save(new Blob([svg(cur.m, Object.assign({ size: 1024 }, cur.o))], { type: 'image/svg+xml' }), 'qr.svg'));
    const bImg = mkBtn(T.copyImg, async (b) => {
        status.textContent = '';
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await pngBlob() })]); flash(b, T.copyImg, T.copied); } catch (e) { status.textContent = T.pngFail; }
    });
    const bTxt = mkBtn(T.copyTxt, async (b) => {
        try { await navigator.clipboard.writeText(cur.str); } catch (e) { const t = el('textarea', { value: cur.str }); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* text stays visible */ } t.remove(); }
        flash(b, T.copyTxt, T.copiedTxt);
    });
    const bPrint = mkBtn(T.print, () => {
        const n = Math.min(24, Math.max(1, parseInt(copiesIn.value, 10) || 1)), w = window.open('', '_blank');
        if (!w) return;
        const d = w.document, one = n === 1, side = one ? '12cm' : '5cm';
        d.title = T.sheet;
        const st = d.createElement('style'); st.textContent = 'body{margin:1.5cm;background:#fff;font-family:system-ui,sans-serif}.g{display:flex;flex-wrap:wrap;gap:.8cm;justify-content:' + (one ? 'center' : 'flex-start') + '}svg{width:' + side + ';height:' + side + ';display:block}';
        d.head.appendChild(st);
        const g = d.createElement('div'); g.className = 'g';
        const src = new DOMParser().parseFromString(svg(cur.m, cur.o), 'image/svg+xml').documentElement;
        for (let i = 0; i < n; i++) g.appendChild(d.importNode(src, true));
        d.body.appendChild(g); w.focus(); setTimeout(() => w.print(), 200);
    });
    [typeSel, eclSel, sizeIn, quietIn, fgIn, bgIn].forEach((c) => c.addEventListener('input', () => { if (c === typeSel) buildFields(); render(); }));
    buildFields();
    root.append(row(T.type, typeSel), fieldsBox, el('div', { className: 'qr-opts' }, [row(T.ecl, eclSel), row(T.size, sizeIn), row(T.quiet, quietIn), row(T.fg, fgIn), row(T.bg, bgIn)]), warn, err, prev,
        el('div', { className: 'qr-actions' }, [bPng, bSvg, bImg, bTxt]), status, el('div', { className: 'qr-opts' }, [row(T.copies, copiesIn)]), el('div', { className: 'qr-actions' }, [bPrint]),
        el('p', { className: 'hint', textContent: T.content }), content, el('p', { className: 'hint', textContent: T.hint }));
    function ready() { lib = typeof qrcode === 'function' ? qrcode : null; if (!lib) err.textContent = T.err.lib; else render(); }
    if (typeof qrcode === 'function') ready();
    else { const s = el('script', { src: '../js/vendor/qrcode.js?v=1.4.4' }); s.onload = ready; s.onerror = ready; document.head.appendChild(s); }
})();
