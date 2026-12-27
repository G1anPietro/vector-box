// js/tessere.js — pages/tessere.php: the loyalty cards. They are a list in localStorage ('vb_tessere'): {name, colour, format, code}; nothing is sent anywhere.
// The bars and the reader of the bar codes are in js/tessere-codici.js; the camera follows the rules of js/scansiona.js: on only while it is looked at.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), it = document.documentElement.lang === 'it', T = (en, ita) => (it ? ita : en);
    const C = window.VBCodici, KEY = 'vb_tessere', COLOURS = ['red', 'orange', 'green', 'teal', 'blue', 'violet', 'pink', 'grey'], MAX = 300;
    const jsqr = document.currentScript.dataset.jsqr;

    // ---------- the list ----------
    /** A card from outside (this storage, a file), or null when it cannot be drawn. */
    function clean(c) {
        if (!c || typeof c.name !== 'string' || typeof c.code !== 'string' || !C.valid(c.format, c.code)) return null;
        return { name: c.name.trim().slice(0, 40) || C.FORMATS[c.format], colour: COLOURS.includes(c.colour) ? c.colour : 'blue', format: c.format, code: c.code };
    }
    function load() {
        try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l.map(clean).filter(Boolean) : []; } catch { return []; }
    }
    const same = (a, b) => a.code === b.code && a.format === b.format;
    /** Changes the list as it is now (another tab may have changed it) and writes it. False: the browser did not keep it. */
    function change(what) {
        const list = what(load()).sort((a, b) => a.name.localeCompare(b.name));
        try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { return false; }
        navigator.storage?.persist?.().catch(() => {});   // not to be thrown away when the phone is full
        draw();
        return true;
    }
    const NOROOM = T('The browser could not keep it: a private window, or no space left.', 'Il browser non è riuscito a tenerla: finestra privata, o spazio finito.');
    const digits = (s) => (/^\d{9,}$/.test(s) ? s.replace(/(\d{4})(?=\d)/g, '$1 ') : s);
    function draw() {
        const list = load();
        $('ts-list').replaceChildren(...list.map((c) => {
            const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), li = document.createElement('li');
            b.type = 'button'; b.dataset.colour = c.colour; n.textContent = c.name; s.textContent = digits(c.code);
            b.append(n, s); b.addEventListener('click', () => open(c)); li.append(b);
            return li;
        }));
        $('ts-none').hidden = list.length > 0; $('ts-save').disabled = $('ts-send').disabled = !list.length;
    }
    addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) draw(); });

    // ---------- the drawing ----------
    /** Draws the code with whole pixels of the screen for every module, as big as it fits. Returns how wide a module is, in CSS pixels. */
    function paint(canvas, card, w, h, turned, most) {
        const dpr = window.devicePixelRatio || 1, g = canvas.getContext('2d');
        let k, width, height, dots;
        if (card.format === 'qr_code') {
            window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
            const q = window.qrcode(0, 'M'); q.addData(card.code); q.make();
            const n = q.getModuleCount(), side = n + 8;
            k = Math.max(1, Math.floor(Math.min(w, h, 380) * dpr / side)); width = height = side * k;
            dots = () => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * k, (y + 4) * k, k, k); };
        } else {
            const bars = C.bars(card.format, card.code), n = bars.reduce((a, b) => a + b, 0) + 22;   // 11 white modules on each side: what an EAN-13 asks for
            k = Math.max(1, Math.min(Math.floor((turned ? h : w) * dpr / n), Math.floor(most * dpr)));
            const long = n * k, deep = Math.round(Math.min(turned ? w : h, Math.max(90, long / dpr * 0.45)) * dpr);
            [width, height] = turned ? [deep, long] : [long, deep];
            dots = () => { let at = 11 * k; bars.forEach((b, i) => { if (i % 2 === 0) g.fillRect(turned ? 0 : at, turned ? at : 0, turned ? deep : b * k, turned ? b * k : deep); at += b * k; }); };
        }
        canvas.width = width; canvas.height = height; canvas.style.width = width / dpr + 'px'; canvas.style.height = height / dpr + 'px';
        g.fillStyle = '#fff'; g.fillRect(0, 0, width, height); g.fillStyle = '#000'; dots();
        return k / dpr;
    }

    // ---------- at the till ----------
    const show = $('ts-show');
    let card = null, turned = null, lock = null;   // turned: null = as it fits best
    function fit() {
        if (!show.open) return;
        const box = $('ts-stage'), w = box.clientWidth, h = box.clientHeight, qr = card.format === 'qr_code', width = (t) => paint($('ts-big'), card, w, h, t, 4);
        if (turned === null) turned = !qr && width(false) < 2 && h > w;   // under a third of a millimetre many readers give up: along the phone there is more room
        $('ts-turn').hidden = qr || width(!turned) < 1;   // the other way it would be too thin to be read
        width(turned);
    }
    async function awake() {
        if (!show.open || document.hidden || !navigator.wakeLock || (lock && !lock.released)) return;
        try { lock = await navigator.wakeLock.request('screen'); if (!show.open) lock.release(); } catch { /* not allowed, or the battery is low */ }
    }
    function open(c) {
        card = c; turned = null;
        $('ts-shop').textContent = c.name; $('ts-shop').dataset.colour = c.colour;
        $('ts-number').textContent = c.format === 'qr_code' && c.code.length > 60 ? '' : digits(c.code);
        show.showModal(); fit(); awake(); sync();
    }
    show.addEventListener('close', () => { lock?.release().catch(() => {}); lock = null; sync(); });
    $('ts-close').addEventListener('click', () => show.close());
    $('ts-turn').addEventListener('click', () => { turned = !turned; fit(); });
    $('ts-edit').addEventListener('click', () => { const c = card; show.close(); edit(c); });
    addEventListener('resize', () => { if (show.open) { turned = null; fit(); } });

    // ---------- the form ----------
    const form = $('ts-form');
    let old = null;   // the card that is being changed
    const typed = () => { const code = C.tidy($('ts-code').value); return { code, format: $('ts-kind').value || C.guess(code) }; };
    function check() {
        const { code, format } = typed(), ok = C.valid(format, code), name = C.FORMATS[format] || '';
        $('ts-err').textContent = !code ? '' : !ok ? T('This number does not fit the kind of code {k}.', 'Questo numero non va bene per il tipo di codice {k}.').replace('{k}', name || $('ts-kind').value)
            : !$('ts-kind').value && C.slip(code) ? T('Check the number: the last digit does not match the others.', 'Controlla il numero: l’ultima cifra non torna con le altre.') : '';
        $('ts-look').hidden = !ok;
        if (ok) paint($('ts-small'), { code, format }, Math.min(320, form.clientWidth), 200, false, 2);
        return ok;
    }
    function edit(c) {
        old = c; form.reset(); $('ts-home').hidden = true; form.hidden = false;
        $('ts-title').textContent = c ? T('Edit the card', 'Modifica la tessera') : T('A new card', 'Una nuova tessera');
        $('ts-ways').hidden = !!c; $('ts-del').hidden = !c; say('');
        if (c) { $('ts-code').value = c.code; $('ts-kind').value = c.format; $('ts-name').value = c.name; }
        form.elements.colour.value = c ? c.colour : COLOURS[load().length % COLOURS.length];
        check(); $('ts-title').focus(); scrollTo(0, 0); sync();
    }
    function back() { stop(); form.hidden = true; $('ts-home').hidden = false; $('ts-add').focus(); sync(); }
    $('ts-add').addEventListener('click', () => { note(''); edit(null); });
    $('ts-cancel').addEventListener('click', back);
    $('ts-code').addEventListener('input', check); $('ts-kind').addEventListener('change', check);
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!check()) { $('ts-code').focus(); return; }
        const c = clean({ ...typed(), name: $('ts-name').value, colour: form.elements.colour.value });
        if (!change((l) => [...l.filter((x) => !same(x, c) && !(old && same(x, old))), c])) { $('ts-err').textContent = NOROOM; return; }   // the same code again: the new name wins
        back();
    });
    $('ts-del').addEventListener('click', () => {
        if (!confirm(T('Delete this card?', 'Eliminare questa tessera?'))) return;
        change((l) => l.filter((x) => !same(x, old))); back();
    });

    // ---------- reading: the camera or a photo ----------
    const video = $('ts-video'), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    let stream = null, timer = 0, starting = false, on = false, last = '', detector, library;   // on: the person wants the camera
    const say = (text) => { $('ts-say').textContent = text; };
    const LOOK = T('Hold the code straight in front of the camera, not too close.', 'Tieni il codice dritto davanti alla fotocamera, non troppo vicino.');

    /** The code in a picture: {format, code} or null. The browser reads it where it can; elsewhere our lines for the bars and jsQR for the squares. */
    async function read(source, w, h, sizes) {
        if (detector === undefined) {
            const known = window.BarcodeDetector ? (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).filter((f) => C.FORMATS[f]) : [];
            detector = known.length ? new window.BarcodeDetector({ formats: known }) : null;
        }
        const put = (max) => { const k = Math.min(1, max / Math.max(w, h)); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); ctx.drawImage(source, 0, 0, canvas.width, canvas.height); return ctx.getImageData(0, 0, canvas.width, canvas.height); };
        for (const max of sizes) {
            const picture = put(max);
            if (detector) {
                const b = (await detector.detect(canvas)).find((x) => C.valid(x.format, x.rawValue));
                if (b) return { format: b.format, code: b.rawValue };
            } else { const b = C.readBars(picture); if (b) return b; }
        }
        if (detector) return null;
        library = library || new Promise((ok, no) => { const s = document.createElement('script'); s.src = jsqr; s.onload = ok; s.onerror = () => { library = null; no(new Error('jsqr')); }; document.head.append(s); });
        await library;
        const p = put(800), q = window.jsQR(p.data, p.width, p.height);
        return q && C.valid('qr_code', q.data) ? { format: 'qr_code', code: q.data } : null;
    }
    function found(r) {
        stop(); $('ts-code').value = r.code; $('ts-kind').value = r.format; check();
        if (navigator.vibrate) navigator.vibrate(60);
        say(T('Read. Now write the name of the shop.', 'Letto. Adesso scrivi il nome del negozio.')); $('ts-name').focus();
    }
    /** Turns the camera off; `keep`: only while the page is hidden. */
    function stop(keep) {
        clearTimeout(timer);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        stream = null; video.srcObject = null; last = '';
        if (!keep) { on = false; $('ts-view').hidden = true; button(); }
    }
    const button = () => { $('ts-scan').textContent = on ? T('Turn off the camera', 'Spegni la fotocamera') : T('Scan the code', 'Inquadra il codice'); };
    async function frame() {
        if (!stream) return;
        const r = video.videoWidth ? await read(video, video.videoWidth, video.videoHeight, [1920]).catch(() => null) : null;
        if (!stream) return;
        if (r && last === r.format + r.code) { found(r); return; }   // twice the same: a code without a check digit can be read wrong once
        last = r ? r.format + r.code : '';
        timer = setTimeout(frame, r ? 30 : 160);
    }
    async function start() {
        if (stream || starting || !on || document.hidden) return;
        starting = true;
        try {
            const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
            stream = s;
            if (!on || document.hidden) stop(on);   // the person went away while the camera was starting
            else { video.srcObject = s; $('ts-view').hidden = false; await video.play(); say(LOOK); frame(); }
        } catch (e) {
            if (on && !document.hidden) {
                stop();
                say(e && e.name === 'NotAllowedError' ? T('The camera is blocked: allow it in the settings of the browser, use a photo or type the number.', 'La fotocamera è bloccata: consentila nelle impostazioni del browser, usa una foto o scrivi il numero.')
                    : T('The camera does not start here: use a photo or type the number.', 'Qui la fotocamera non parte: usa una foto o scrivi il numero.'));
            }
        }
        starting = false;
    }
    $('ts-scan').addEventListener('click', () => { if (on) { stop(); say(''); } else { on = true; button(); say(T('Allow the camera when the phone asks.', 'Consenti la fotocamera quando il telefono lo chiede.')); start(); } });
    $('ts-photo').addEventListener('change', async (e) => {
        const file = e.target.files[0]; e.target.value = '';
        if (!file) return;
        stop(); say(T('Reading the photo…', 'Leggo la foto…'));
        let r = null;
        try { const img = await createImageBitmap(file); r = await read(img, img.width, img.height, [2000, 1000]); } catch { /* not a picture */ }
        if (r) found(r); else say(T('No code found in this photo. Try closer and straight, or type the number.', 'In questa foto non trovo un codice. Prova più da vicino e dritto, o scrivi il numero.'));
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(on); else { start(); awake(); } });
    // off before the next page comes: Firefox for Android kept its "the camera is on" notice (see js/scansiona.js)
    document.addEventListener('click', (e) => { if (e.target.closest('a[href]')) stop(); });
    for (const ev of ['beforeunload', 'pagehide']) addEventListener(ev, () => stop());

    // ---------- to another phone ----------
    const note = (text) => { $('ts-msg').textContent = text; };
    const file = () => new File([JSON.stringify({ tessere: 1, cards: load() }, null, 1)], T('cards.json', 'tessere.json'), { type: 'application/json' });
    $('ts-save').addEventListener('click', () => {
        const f = file(), a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    });
    $('ts-send').addEventListener('click', async () => {
        try { await window.vbBytes.set('send', [file()]); location.href = 'manda.php'; } catch { note(NOROOM); }
    });
    $('ts-open').addEventListener('change', async (e) => {
        const f = e.target.files[0]; e.target.value = '';
        if (!f) return;
        let cards = null;
        try { cards = JSON.parse(await f.text()).cards.map(clean).filter(Boolean); } catch { /* another file */ }
        if (!cards) { note(T('This is not a file of cards.', 'Questo non è un file di tessere.')); return; }
        const before = load(), fresh = cards.filter((c, i) => !before.some((x) => same(x, c)) && cards.findIndex((x) => same(x, c)) === i).slice(0, Math.max(0, MAX - before.length));
        if (!change((l) => [...l, ...fresh])) { note(NOROOM); return; }
        note(T('Cards added: {n}.', 'Tessere aggiunte: {n}.').replace('{n}', fresh.length));
    });

    const sync = window.VBBack(() => show.open || !form.hidden, () => { if (show.open) show.close(); else if (on) stop(); else back(); });
    button(); draw(); sync();
})();
