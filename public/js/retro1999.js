// public/js/retro1999.js — "1999 mode" of the desktop: the page as a 1999 browser would have shown it (grey bevelled windows,
// serif text, tiled background, blue links, a scrolling banner, an under-construction sign, a hit counter of THIS browser only).
// Switched in the Appearance window (js/os.js) or the terminal command `1999`; remembered per visitor in localStorage.
// Switching it ON shows a short dial-up screen with a modem sound synthesised by Web Audio (only after a click/keypress,
// mute remembered, skippable; skipped entirely with prefers-reduced-motion). Styles: css/retro1999.css (all under html.retro1999).
// Loaded WITHOUT defer by desktop.php so the class is on <html> before the first paint. Pure helpers are tested in tests/retro1999.test.js.
(function (root) {
    'use strict';
    const KEY = 'vb_1999', MUTE_KEY = 'vb_1999_mute', HITS_KEY = 'vb_1999_hits', BAR_KEY = 'vb_1999_bar', SKIP_KEY = 'vb_1999_skip';
    const DIAL_MS = 3400;   // the whole dial-up screen, sound included

    /** The mode after `1999 [arg]`: on/off set it, nothing toggles it, anything else is null (print the usage). */
    function nextState(current, arg) {
        const a = String(arg || '').toLowerCase();
        if (a === 'on') return true;
        if (a === 'off') return false;
        return a === '' ? !current : null;
    }

    /** Odometer digits of the counter: 7 -> "000007" (bigger numbers are shown whole). */
    function counterDigits(n, width) {
        return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(width || 6, '0');
    }

    // DTMF pairs (row, column) of the digits the fake modem dials
    const DTMF = { 0: [941, 1336], 1: [697, 1209], 5: [770, 1336], 6: [770, 1477], 9: [852, 1477] };
    /** The modem sound as data: segments {t, dur, kind: tone|warble|noise, f: [Hz]} in seconds from the start. */
    function modemPlan() {
        const plan = [{ t: 0, dur: 0.35, kind: 'tone', f: [350, 440] }];                    // dial tone
        '1999056'.split('').forEach((d, i) => plan.push({ t: 0.4 + i * 0.11, dur: 0.07, kind: 'tone', f: DTMF[d] }));
        plan.push({ t: 1.25, dur: 0.5, kind: 'tone', f: [2100] });                          // the other side answers
        plan.push({ t: 1.8, dur: 0.5, kind: 'warble', f: [980, 1650] });                    // the two modems agree on a speed
        plan.push({ t: 2.35, dur: 0.75, kind: 'noise', f: [1800] });                        // scrambled data hiss
        plan.push({ t: 2.35, dur: 0.75, kind: 'warble', f: [1200, 2400] });
        return plan;
    }

    const api = { nextState, counterDigits, modemPlan, DIAL_MS, KEY };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const doc = root.document;
    const html = doc.documentElement;
    const read = (k) => { try { return root.localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
    const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const YEAR = new Date().getFullYear();
    if (root.VBI18N) {
        root.VBI18N.add('en', {
            r99_back: '◄ Back to ' + YEAR, r99_build: 'Under construction',
            r99_marquee: '*** Welcome to my homepage! *** You are online at 56k *** Sign the guestbook before you go *** New: the terminal! *** Updated every week (maybe) ***',
            r99_pause: 'Pause or resume the scrolling text', r99_guest: 'Sign my guestbook!',
            r99_hits: 'Visits from this browser:', r99_hits_note: 'Counted only in your browser, nothing is sent anywhere',
            r99_best: 'Best viewed at 800×600', r99_dial: 'Connecting… 56k', r99_skip: 'Skip', r99_never: 'Do not show it again', r99_mute: 'Sound', r99_region: '1999 mode', r99_close: 'Close this bar',
            r99_s1: 'Dialling…', r99_s2: 'Verifying user name and password…', r99_s3: 'Connected at 56,000 bps',
            r99_on: '1999 MODE: ON. Type "1999" again (or choose another style in Appearance) to go back to ' + YEAR + '.',
            r99_off: '1999 MODE: OFF. Welcome back to ' + YEAR + '.', r99_usage: 'Usage: 1999 [on|off]',
        });
        root.VBI18N.add('it', {
            r99_back: '◄ Torna al ' + YEAR, r99_build: 'Pagina in costruzione',
            r99_marquee: '*** Benvenuti nella mia homepage! *** Sei collegato a 56k *** Firma il guestbook prima di andare *** Novità: il terminale! *** Aggiornato ogni settimana (forse) ***',
            r99_pause: 'Ferma o riprendi il testo che scorre', r99_guest: 'Firma il mio guestbook!',
            r99_hits: 'Visite da questo browser:', r99_hits_note: 'Contate solo nel tuo browser, non viene mandato niente',
            r99_best: 'Si vede meglio a 800×600', r99_dial: 'Connessione in corso… 56k', r99_skip: 'Salta', r99_never: 'Non mostrarla più', r99_mute: 'Audio', r99_region: 'Modalità 1999', r99_close: 'Chiudi questa barra',
            r99_s1: 'Composizione del numero…', r99_s2: 'Verifica di nome utente e password…', r99_s3: 'Connesso a 56.000 bps',
            r99_on: 'MODALITÀ 1999: ATTIVA. Scrivi di nuovo "1999" (o scegli un altro stile in Aspetto) per tornare al ' + YEAR + '.',
            r99_off: 'MODALITÀ 1999: SPENTA. Bentornato nel ' + YEAR + '.', r99_usage: 'Uso: 1999 [on|off]',
        });
    }
    const t = (k) => (root.VBLang ? root.VBLang.t(k) : k);

    const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const SVG_NS = 'http://www.w3.org/2000/svg';
    /** A small drawing from a list of [tag, attributes]: the construction sign and the two computers. */
    function svg(w, h, parts) {
        const s = doc.createElementNS(SVG_NS, 'svg');
        s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
        parts.forEach(([tag, attrs]) => { const p = doc.createElementNS(SVG_NS, tag); Object.keys(attrs).forEach((k) => p.setAttribute(k, attrs[k])); s.appendChild(p); });
        return s;
    }
    // A yellow diamond sign with a figure digging next to a mound (drawn here, original)
    const signSvg = () => svg(32, 32, [
        ['path', { d: 'M16 1 31 16 16 31 1 16Z', fill: '#ffcc00', stroke: '#000', 'stroke-width': '2' }],
        ['circle', { cx: '13', cy: '9', r: '2.2', fill: '#000' }],
        ['path', { d: 'M13 11.5v7l-3 5M13 18.5l3 5M13 13.5l5 3M18 16.5l3 6', stroke: '#000', 'stroke-width': '1.8', fill: 'none', 'stroke-linecap': 'round' }],
        ['path', { d: 'M19 24.5q3-3 6 0Z', fill: '#000' }],
    ]);
    // Two beige computers joined by a dotted phone line
    const pcsSvg = () => svg(160, 48, [
        ['rect', { x: '4', y: '6', width: '34', height: '26', fill: '#d8d0b8', stroke: '#000' }],
        ['rect', { x: '9', y: '10', width: '24', height: '16', fill: '#000080' }],
        ['rect', { x: '0', y: '36', width: '42', height: '8', fill: '#d8d0b8', stroke: '#000' }],
        ['rect', { x: '122', y: '6', width: '34', height: '26', fill: '#d8d0b8', stroke: '#000' }],
        ['rect', { x: '127', y: '10', width: '24', height: '16', fill: '#008080' }],
        ['rect', { x: '118', y: '36', width: '42', height: '8', fill: '#d8d0b8', stroke: '#000' }],
        ['path', { class: 'r99-line', d: 'M44 24H116', stroke: '#000', 'stroke-width': '3', 'stroke-dasharray': '4 5', fill: 'none' }],
    ]);

    // ---------- the modem sound ----------
    let audio = null;
    function playModem() {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC || read(MUTE_KEY) === '1') return;
        try {
            const ctx = new AC();
            const out = ctx.createGain(); out.gain.value = 0.07; out.connect(ctx.destination);
            const t0 = ctx.currentTime + 0.05;
            modemPlan().forEach((s) => {
                const g = ctx.createGain(); g.connect(out);
                g.gain.setValueAtTime(0, t0 + s.t);
                g.gain.linearRampToValueAtTime(1 / s.f.length, t0 + s.t + 0.01);
                g.gain.setValueAtTime(1 / s.f.length, t0 + s.t + s.dur - 0.01);
                g.gain.linearRampToValueAtTime(0, t0 + s.t + s.dur);
                if (s.kind === 'noise') {
                    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * s.dur), ctx.sampleRate);
                    const d = buf.getChannelData(0);
                    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
                    const src = ctx.createBufferSource(); src.buffer = buf;
                    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = s.f[0]; bp.Q.value = 0.8;
                    src.connect(bp); bp.connect(g); src.start(t0 + s.t); src.stop(t0 + s.t + s.dur);
                    return;
                }
                const freqs = s.kind === 'warble' ? [s.f[0]] : s.f;
                freqs.forEach((f) => {
                    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
                    if (s.kind === 'warble') {   // jump between the two tones every 40 ms, like data
                        for (let x = 0, i = 0; x < s.dur; x += 0.04, i++) o.frequency.setValueAtTime(s.f[i % 2], t0 + s.t + x);
                    }
                    o.connect(g); o.start(t0 + s.t); o.stop(t0 + s.t + s.dur);
                });
            });
            audio = ctx;
        } catch (e) { audio = null; }
    }
    function stopModem() { if (audio) { try { audio.close(); } catch (e) { /* already closed */ } audio = null; } }

    // ---------- the dial-up screen ----------
    function dialUp(done) {
        const back = doc.activeElement;
        const box = el('div', 'r99-dial');
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'r99-dial-title');
        const win = el('div', 'r99-dial-win');
        const title = el('div', 'r99-dial-title', t('r99_dial')); title.id = 'r99-dial-title';
        const status = el('p', 'r99-dial-status', t('r99_s1')); status.setAttribute('aria-live', 'polite');
        const bar = el('div', 'r99-dial-bar'); const fill = el('i'); bar.appendChild(fill);
        const row = el('div', 'r99-dial-row');
        const skip = el('button', 'r99-btn', t('r99_skip')); skip.type = 'button';
        const mute = el('button', 'r99-btn', t('r99_mute')); mute.type = 'button';
        const never = el('button', 'r99-btn', t('r99_never')); never.type = 'button';
        never.addEventListener('click', () => { root.VBRetro.skip = true; finish(); });
        const syncMute = () => mute.setAttribute('aria-pressed', read(MUTE_KEY) === '1' ? 'false' : 'true');
        syncMute();
        row.append(mute, skip, never);
        win.append(title, pcsSvg(), status, bar, row);
        box.appendChild(win);
        doc.body.appendChild(box);
        skip.focus();
        playModem();

        const timers = [
            setTimeout(() => { status.textContent = t('r99_s2'); }, 1250),
            setTimeout(() => { status.textContent = t('r99_s3'); }, 2600),
            setTimeout(finish, DIAL_MS),
        ];
        requestAnimationFrame(() => { fill.style.width = '100%'; });
        function finish() {
            timers.forEach(clearTimeout);
            stopModem();
            box.remove();
            doc.removeEventListener('keydown', onKey, true);
            if (back && back.focus && doc.contains(back)) back.focus();
            done();
        }
        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); finish(); }
            else if (e.key === 'Tab') { e.preventDefault(); const all = [mute, skip, never]; all[(all.indexOf(doc.activeElement) + (e.shiftKey ? 2 : 1)) % 3].focus(); }   // keep focus in the dialog
        }
        doc.addEventListener('keydown', onKey, true);
        skip.addEventListener('click', finish);
        mute.addEventListener('click', () => { const m = read(MUTE_KEY) !== '1'; write(MUTE_KEY, m ? '1' : '0'); syncMute(); if (m) stopModem(); });
    }

    // ---------- the 1999 decorations (built once, shown only under html.retro1999) ----------
    function buildChrome() {
        if (doc.getElementById('r99-strip')) return;
        const header = doc.querySelector('.desktop-viewport');

        const strip = el('div', 'r99-strip'); strip.id = 'r99-strip';
        strip.setAttribute('role', 'region'); strip.setAttribute('aria-label', t('r99_region'));
        const backBtn = el('button', 'r99-btn r99-back', t('r99_back')); backBtn.type = 'button'; backBtn.id = 'r99-back';
        backBtn.addEventListener('click', () => setMode(false));

        const sign = el('span', 'r99-sign'); sign.append(signSvg(), el('span', '', t('r99_build')));

        const marquee = el('button', 'r99-marquee'); marquee.type = 'button';
        marquee.title = t('r99_pause'); marquee.setAttribute('aria-label', t('r99_pause')); marquee.setAttribute('aria-pressed', 'false');
        const run = el('span', 'r99-run', t('r99_marquee')); run.setAttribute('aria-hidden', 'true');
        marquee.appendChild(run);
        marquee.addEventListener('click', () => marquee.setAttribute('aria-pressed', String(marquee.classList.toggle('paused'))));

        const guest = el('button', 'r99-link', t('r99_guest')); guest.type = 'button';
        guest.addEventListener('click', () => { root.openWindow('win-guestbook'); });

        const counter = el('span', 'r99-counter'); counter.title = t('r99_hits_note');
        counter.append(el('span', '', t('r99_hits') + ' '), el('span', 'r99-digits', counterDigits(read(HITS_KEY))));

        const best = el('span', 'r99-best', t('r99_best'));
        const close = el('button', 'r99-btn r99-close', '×'); close.type = 'button';
        close.title = t('r99_close'); close.setAttribute('aria-label', t('r99_close'));
        close.addEventListener('click', () => { root.VBRetro.bar = false; });
        strip.append(backBtn, sign, marquee, guest, counter, best, close);
        strip.hidden = !root.VBRetro.bar;
        header.before(strip);
    }

    function setMode(on, opts) {
        const gesture = !!(opts && opts.gesture);
        if (on && !html.classList.contains('retro1999')) bumpHits();
        write(KEY, on ? '1' : '0');
        html.classList.toggle('retro1999', on);
        if (!on) return;
        buildChrome();
        if (gesture && !reduced() && !root.VBRetro.skip) dialUp(scanIn);
    }
    // Images and windows appear line by line for a moment, like on a slow line
    function scanIn() {
        html.classList.add('r99-loading');
        setTimeout(() => html.classList.remove('r99-loading'), 1700);
    }

    const changed = () => root.dispatchEvent(new Event('vb-1999'));   // the checkboxes of Appearance (js/os.js)
    root.VBRetro = {
        get on() { return html.classList.contains('retro1999'); }, set: setMode, nextState,
        /** The bar at the top: closed for good until it is asked for again in Appearance. */
        get bar() { return read(BAR_KEY) !== '0'; },
        set bar(on) { write(BAR_KEY, on ? '1' : '0'); const s = doc.getElementById('r99-strip'); if (s) s.hidden = !on; changed(); },
        /** No dial-up screen when the mode starts. */
        get skip() { return read(SKIP_KEY) === '1'; },
        set skip(on) { write(SKIP_KEY, on ? '1' : '0'); changed(); },
    };

    // Before the first paint: the class, so nothing flashes in today's colours
    function bumpHits() {
        const n = (parseInt(read(HITS_KEY), 10) || 0) + 1;
        write(HITS_KEY, String(n));
        const d = doc.querySelector('.r99-digits');
        if (d) d.textContent = counterDigits(n);
    }
    const startOn = read(KEY) === '1';
    if (startOn) { html.classList.add('retro1999'); bumpHits(); }
    doc.addEventListener('DOMContentLoaded', () => {
        if (startOn) buildChrome();
    });
})(typeof window !== 'undefined' ? window : globalThis);
