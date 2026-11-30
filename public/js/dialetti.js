// public/js/dialetti.js — dialect dictionary page. User text always goes in with textContent.
(() => {
    'use strict';
    const IT = document.documentElement.lang === 'it';
    const T = IT ? {
        play: 'Ascolta', stop: 'Ferma', report: 'Segnala', reported: 'Segnalata, grazie', del: 'Cancella', confirmDel: 'Cancellare davvero?', ok: 'Approva', no: 'Rifiuta',
        all: 'Tutti', more: 'Carica altre', pending: 'in attesa', approved: 'pubblicata', rejected: 'rifiutata', sent: 'Inviata! Comparirà quando sarà approvata.', sentAdmin: 'Pubblicata.',
        recording: 'Registrazione…', recStart: '● Registra', redo: '● Rifai', noMic: 'Microfono non disponibile: scegli un file.', micDenied: 'Non posso usare il microfono.', tooBig: 'Audio troppo grande (1,5 MB al massimo).',
        tooLong: 'Audio troppo lungo (20 secondi al massimo).', err: 'Qualcosa è andato storto, riprova.', sending: 'Invio…', phrase: 'frase', word: 'parola', by: 'di', audioFail: 'Audio non riproducibile.',
        codes: { DUPLICATE: 'Questa parola con questo significato c’è già.', LIMIT: 'Hai già 10 voci in attesa di approvazione.', RATE: 'Troppi invii, riprova più tardi.', BAD_AUDIO: 'Formato audio non accettato.', AUDIO_TOO_BIG: 'Audio troppo grande (1,5 MB al massimo).', AUDIO_TOO_LONG: 'Audio troppo lungo (20 secondi al massimo).', TOO_LONG: 'Testo troppo lungo.', BAD_INPUT: 'Compila parola e significato.' },
    } : {
        play: 'Play', stop: 'Stop', report: 'Report', reported: 'Reported, thanks', del: 'Delete', confirmDel: 'Really delete?', ok: 'Approve', no: 'Reject',
        all: 'All', more: 'Load more', pending: 'waiting', approved: 'published', rejected: 'rejected', sent: 'Sent! It will appear once approved.', sentAdmin: 'Published.',
        recording: 'Recording…', recStart: '● Record', redo: '● Redo', noMic: 'Microphone not available: choose a file.', micDenied: 'Cannot use the microphone.', tooBig: 'Audio too big (1.5 MB at most).',
        tooLong: 'Audio too long (20 seconds at most).', err: 'Something went wrong, try again.', sending: 'Sending…', phrase: 'phrase', word: 'word', by: 'by', audioFail: 'Audio cannot be played.',
        codes: { DUPLICATE: 'This word with this meaning is already there.', LIMIT: 'You already have 10 entries waiting for approval.', RATE: 'Too many entries, try later.', BAD_AUDIO: 'Audio format not accepted.', AUDIO_TOO_BIG: 'Audio too big (1.5 MB at most).', AUDIO_TOO_LONG: 'Audio too long (20 seconds at most).', TOO_LONG: 'Text too long.', BAD_INPUT: 'Fill in word and meaning.' },
    };
    const MAX_BYTES = 1572864, MAX_MS = 20000;
    const $ = (id) => document.getElementById(id);
    const root = $('dz');
    const dialects = JSON.parse(root.dataset.dialects);
    const API = '../api/dialetti.php';
    let me = { logged_in: false, is_admin: 0 };
    let dialect = '', offset = 0, timer = null;
    const audio = new Audio();
    let playingBtn = null;

    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (label, cls, fn) => { const b = el('button', 'btn small ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const api = async (action, data) => {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...data }) });
        return r.json().catch(() => ({ success: false }));
    };

    // ---- one shared player ----
    const resetPlay = () => { if (playingBtn) { playingBtn.textContent = '▶ ' + T.play; playingBtn = null; } };
    audio.addEventListener('ended', resetPlay);
    audio.addEventListener('error', () => { if (playingBtn) { const b = playingBtn; resetPlay(); b.title = T.audioFail; } });
    function toggle(b, id) {
        const same = playingBtn === b;
        audio.pause(); resetPlay();
        if (same) return;
        audio.src = API + '?audio=' + id;
        audio.play().catch(() => {});
        playingBtn = b; b.textContent = '■ ' + T.stop;
    }

    // ---- cards ----
    function card(w, kind) {   // kind: 'list' | 'mine' | 'admin'
        const c = el('div', 'dz-item');
        c.appendChild(el('div', 'dz-term', w.term));
        c.appendChild(el('div', 'dz-meaning', w.meaning));
        if (w.example) c.appendChild(el('div', 'dz-ex', w.example));
        const m = el('div', 'dz-meta');
        const d = dialects.find((x) => x.id === w.dialect);
        m.appendChild(el('span', 'chip', (d ? d.name : w.dialect) + ' · ' + (w.kind === 'phrase' ? T.phrase : T.word)));
        if (w.has_audio) { const p = btn('▶ ' + T.play, '', () => toggle(p, w.id)); m.appendChild(p); }
        if (kind === 'mine') m.appendChild(el('span', 'dz-status-' + w.status, T[w.status] || w.status));
        if (kind === 'admin') {
            if (w.author) m.appendChild(el('span', '', T.by + ' ' + w.author));
            if (w.reports) m.appendChild(el('span', 'dz-status-rejected', '⚑ ' + w.reports));
            m.appendChild(btn(T.ok, '', () => decide('approve', w.id)));
            m.appendChild(btn(T.no, 'ghost danger', () => decide('reject', w.id)));
        }
        if (kind === 'list' && me.logged_in) {
            const r = btn('⚑', 'ghost', async () => { r.disabled = true; const j = await api('report', { id: w.id }); r.title = j.success ? T.reported : T.err; if (j.success) r.textContent = '✓'; });
            r.title = T.report; r.setAttribute('aria-label', T.report); m.appendChild(r);
        }
        if (kind === 'mine' || (kind === 'list' && w.can_delete)) {
            let armed = false;
            const x = btn(T.del, 'ghost danger', async () => {
                if (!armed) { armed = true; x.textContent = T.confirmDel; return; }   // no confirm() dialogs in embedded views: confirm in the button itself
                const j = await api('delete', { id: w.id });
                if (j.success) { c.remove(); if (kind === 'mine') loadMine(); } else x.textContent = T.err;
            });
            m.appendChild(x);
        }
        c.appendChild(m);
        return c;
    }
    async function decide(action, id) { await api(action, { id }); loadAdmin(); loadList(true); }

    // ---- list ----
    function renderTabs() {
        const box = $('dzTabs'); box.textContent = '';
        for (const x of [{ id: '', name: T.all }, ...dialects]) {
            const b = el('button', '', x.name); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(x.id === dialect));
            if (x.area) b.title = x.area;
            b.addEventListener('click', () => { dialect = x.id; renderTabs(); loadList(true); });
            box.appendChild(b);
        }
    }
    let listSeq = 0;
    async function loadList(reset) {
        const seq = ++listSeq;
        if (reset) { offset = 0; $('dzList').textContent = ''; }
        const q = new URLSearchParams({ dialect, kind: $('dzKind').value, q: $('dzSearch').value.trim(), offset });
        const j = await (await fetch(API + '?' + q)).json().catch(() => null);
        if (seq !== listSeq || !j || !j.success) return;
        for (const w of j.items) $('dzList').appendChild(card(w, 'list'));
        offset += j.items.length;
        $('dzMore').hidden = !j.more;
        $('dzEmpty').hidden = offset > 0;
    }
    async function loadMine() {
        const j = await (await fetch(API + '?mine=1')).json().catch(() => null);
        const box = $('dzMineList'); box.textContent = '';
        if (!j || !j.success) return;
        for (const w of j.items) box.appendChild(card(w, 'mine'));
        $('dzMine').hidden = !j.items.length;
    }
    async function loadAdmin() {
        const j = await (await fetch(API + '?pending=1')).json().catch(() => null);
        const box = $('dzAdminList'); box.textContent = '';
        if (!j || !j.success) return;
        for (const w of j.items) box.appendChild(card(w, 'admin'));
        $('dzAdmin').hidden = !j.items.length;
    }

    // ---- recording ----
    let blob = null, stream = null, rec = null, recMs = 0, recStarted = 0, tick = null, previewUrl = '';
    const msg = (t) => { $('recMsg').textContent = t || ''; $('recMsg').hidden = !t; };
    function setAudio(b, ms) {
        blob = b; recMs = ms;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = b ? URL.createObjectURL(b) : '';
        $('recPreview').hidden = !b; if (b) $('recPreview').src = previewUrl; else $('recPreview').removeAttribute('src');
        $('recClear').hidden = !b;
        $('recStart').textContent = b ? T.redo : T.recStart;
    }
    function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }
    async function startRec() {
        msg('');
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { msg(T.micDenied); return; }
        const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
        const mt = window.MediaRecorder && types.find((t) => MediaRecorder.isTypeSupported(t));
        try { rec = mt ? new MediaRecorder(stream, { mimeType: mt }) : new MediaRecorder(stream); } catch (e) { stream.getTracks().forEach((t) => t.stop()); msg(T.noMic); return; }
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        rec.onstop = () => {
            clearInterval(tick); stream.getTracks().forEach((t) => t.stop());
            $('recStop').hidden = true; $('recStart').hidden = false; $('recTime').hidden = true;
            const b = new Blob(chunks, { type: rec.mimeType || mt || 'audio/webm' });
            if (b.size > MAX_BYTES) { msg(T.tooBig); return; }
            setAudio(b, Math.min(MAX_MS, Date.now() - recStarted));
        };
        setAudio(null, 0);
        rec.start();
        recStarted = Date.now();
        $('recStart').hidden = true; $('recStop').hidden = false; $('recTime').hidden = false;
        tick = setInterval(() => {
            const left = Math.ceil((MAX_MS - (Date.now() - recStarted)) / 1000);
            $('recTime').textContent = T.recording + ' ' + Math.max(0, left) + 's';
            if (left <= 0) stopRec();
        }, 200);
        $('recTime').textContent = T.recording + ' 20s';
    }
    $('recStart').addEventListener('click', startRec);
    $('recStop').addEventListener('click', stopRec);
    $('recClear').addEventListener('click', () => { setAudio(null, 0); $('fFile').value = ''; msg(''); });
    $('fFile').addEventListener('change', () => {
        const f = $('fFile').files[0]; msg('');
        if (!f) return;
        if (f.size > MAX_BYTES) { $('fFile').value = ''; msg(T.tooBig); return; }
        const u = URL.createObjectURL(f), probe = new Audio();
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => {
            URL.revokeObjectURL(u);
            const ms = isFinite(probe.duration) ? Math.round(probe.duration * 1000) : 0;
            if (ms > MAX_MS) { $('fFile').value = ''; msg(T.tooLong); return; }
            setAudio(f, ms);
        };
        probe.onerror = () => { URL.revokeObjectURL(u); setAudio(f, 0); };   // the server checks the real format anyway
        probe.src = u;
    });
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) { $('recStart').hidden = true; msg(T.noMic); }

    // ---- form ----
    $('dzForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const out = $('dzFormMsg'); out.textContent = T.sending; $('dzSend').disabled = true;
        const fd = new FormData();
        fd.append('action', 'submit');
        fd.append('dialect', $('fDialect').value);
        fd.append('kind', document.querySelector('input[name=kind]:checked').value);
        fd.append('term', $('fTerm').value); fd.append('meaning', $('fMeaning').value); fd.append('example', $('fExample').value);
        if (blob) { fd.append('audio_ms', String(recMs)); fd.append('audio', blob, 'audio'); }
        try {
            const j = await (await fetch(API, { method: 'POST', body: fd })).json().catch(() => ({}));
            if (j.success) {
                out.textContent = j.status === 'approved' ? T.sentAdmin : T.sent;
                $('fTerm').value = $('fMeaning').value = $('fExample').value = ''; setAudio(null, 0); $('fFile').value = '';
                loadMine(); if (j.status === 'approved') loadList(true);
            } else out.textContent = T.codes[j.code] || T.err;
        } catch (e) { out.textContent = T.err; }
        $('dzSend').disabled = false;
    });

    // ---- start ----
    for (const d of dialects) { const o = el('option', '', d.name); o.value = d.id; $('fDialect').appendChild(o); }
    renderTabs();
    let st; $('dzSearch').addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => loadList(true), 250); });
    $('dzKind').addEventListener('change', () => loadList(true));
    $('dzMore').addEventListener('click', () => loadList(false));
    loadList(true);
    fetch('../api/check_session.php', { cache: 'no-store' }).then((r) => r.json()).then((s) => {
        me = s;
        $('dzForm').hidden = !s.logged_in; $('dzGuest').hidden = !!s.logged_in;
        if (s.logged_in) { loadMine(); loadList(true); }
        if (s.logged_in && s.is_admin) loadAdmin();
    }).catch(() => { $('dzGuest').hidden = false; });
})();
