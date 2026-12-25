// public/js/appunti-upload.js — the upload queue of the class notes, shared by every Appunti page.
// Files are shrunk (photos), fingerprinted (duplicates) and sent in 2 MB pieces (api/appunti.php upload_begin/chunk/commit).
// The queue lives in IndexedDB, so a lost connection, a closed tab or a reload does not lose anything: the next Appunti page
// that opens carries on from the byte where it stopped. Retries wait longer each time (2, 4, 8, 16, 30 s) and give up
// (paused, with a "Riprendi" button) after 8 failures in a row. A small box at the bottom shows the progress on every page.
// Every job belongs to the account whose page made it (job.owner): on a shared computer the files of somebody else are neither sent
// nor shown, they wait for that person to come back. Jobs saved before there was an owner are only sent after asking whose they are.
//   AppuntiUpload.enqueue({ class_id, label, fields: {subject_id, kind, lesson_date, period, title, body}, files: [File] })
//   AppuntiUpload.on('done' | 'failed', (job, info) => ...)    AppuntiUpload.settings()    AppuntiUpload.setSetting(key, bool)
(() => {
    'use strict';
    const C = window.AppuntiCommon;
    const { el } = C;
    const DB_NAME = 'vb-appunti-up';
    const MAX_ATTEMPTS = 8;
    const BACKOFF = [2, 4, 8, 16, 30];
    const KEYS = { auto: 'vb_up_auto', wifi: 'vb_up_wifi', shrink: 'vb_up_shrink' };
    const listeners = { done: [], failed: [] };
    const ME = Number(document.querySelector('.app-top').dataset.user) || 0;   // who this page was made for; the server compares it with the session

    /* ---------- settings of this device ---------- */
    const settings = () => ({ auto: C.stored(KEYS.auto) !== '0', wifi: C.stored(KEYS.wifi) === '1', shrink: C.stored(KEYS.shrink) !== '0' });
    const setSetting = (k, on) => { C.store(KEYS[k], on ? '1' : '0'); if (k !== 'shrink') kick(); };
    /** True unless the user wants Wi-Fi only and the browser says the connection is a mobile one (only Android Chrome can tell). */
    function networkAllowed() {
        if (!navigator.onLine) return false;
        if (!settings().wifi) return true;
        const c = navigator.connection;
        if (!c || !c.type) return true;
        return ['wifi', 'ethernet', 'unknown', 'none'].includes(c.type) ? c.type !== 'none' : false;
    }

    /* ---------- storage: small job records and the files apart ---------- */
    const idb = () => new Promise((resolve, reject) => {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('jobs', { keyPath: 'id' }); r.result.createObjectStore('blobs'); };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
    const tx = async (stores, mode, fn) => {
        const db = await idb();
        return new Promise((resolve, reject) => {
            const t = db.transaction(stores, mode);
            let out;
            Promise.resolve(fn(t)).then((v) => { out = v; }).catch(reject);
            t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
        });
    };
    const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const saveJob = (job) => (job.cancelled ? Promise.resolve() : tx(['jobs'], 'readwrite', (t) => t.objectStore('jobs').put(job)));   // a cancelled job is not written back
    let unknown = [];   // jobs of before, with no owner, that this person has not said "not mine" to
    async function loadJobs() {
        const all = (ME ? await tx(['jobs'], 'readonly', (t) => req(t.objectStore('jobs').getAll())) : []).sort((a, b) => a.created - b.created);
        unknown = all.filter((j) => !j.owner && !(j.not || []).includes(ME));
        // files of somebody who has not come back to this device for a month are deleted (never mine, never the ones still to ask about)
        const old = all.filter((j) => j.owner !== ME && !unknown.includes(j) && j.created < Date.now() - 30 * 86400000);
        for (const j of old) await removeJob(j).catch(() => {});
        return all.filter((j) => j.owner === ME);
    }
    const blobKey = (job, i) => `${job.id}:${i}`;
    const getBlob = (job, i) => tx(['blobs'], 'readonly', (t) => req(t.objectStore('blobs').get(blobKey(job, i))));
    async function removeJob(job) {
        await tx(['jobs', 'blobs'], 'readwrite', (t) => {
            t.objectStore('jobs').delete(job.id);
            job.files.forEach((f, i) => t.objectStore('blobs').delete(blobKey(job, i)));
        });
    }

    /* ---------- preparing a file: smaller photos, a fingerprint ---------- */
    async function shrinkImage(file) {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600 * 1024 || typeof createImageBitmap !== 'function') return file;
        try {
            const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
            const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
            bmp.close && bmp.close();
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
            if (!blob || blob.size > file.size * 0.9) return file;
            return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
        } catch (e) { return file; }
    }
    async function fingerprint(file) {
        try {
            if (!window.crypto || !crypto.subtle || file.size > 60 * 1048576) return '';
            const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
            return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
        } catch (e) { return ''; }
    }

    /* ---------- state and the box on the page ---------- */
    let jobs = [];
    let running = false;
    let state = { phase: 'idle', text: '', wait: 0 };   // idle | running | waiting | paused
    let cancelWait = null;
    let box = null;

    const totalOf = (list) => list.reduce((a, j) => a + j.files.reduce((b, f) => b + (f.duplicate ? 0 : f.size), 0), 0);
    const doneOf = (list) => list.reduce((a, j) => a + j.files.reduce((b, f) => b + (f.duplicate ? 0 : (f.received || 0)), 0), 0);

    function render() {
        if (!box) {
            box = el('div', { class: 'up-widget', role: 'status', 'aria-live': 'polite', hidden: true });
            document.body.append(box);
        }
        const live = jobs.filter((j) => j.status !== 'failed');
        const failed = jobs.filter((j) => j.status === 'failed');
        box.hidden = !jobs.length && !unknown.length;
        if (box.hidden) return;
        const total = totalOf(live); const done = doneOf(live);
        const pct = total ? Math.round(100 * done / total) : 0;
        const nFiles = live.reduce((a, j) => a + j.files.filter((f) => !f.duplicate).length, 0);
        const rows = [];
        if (live.length) {
            const head = state.phase === 'paused' ? state.text || VBLang.t('upload_paused') : state.phase === 'waiting' ? state.text : VBLang.t('uploading_files', { n: nFiles });
            rows.push(el('div', { class: 'up-line' }, el('b', { text: head }), el('span', { class: 'muted small', text: state.phase === 'running' ? `${pct}%` : VBLang.t('done', { pct }) })));
            rows.push(el('div', { class: 'up-bar' }, el('i', { style: `width:${pct}%` })));
            rows.push(el('div', { class: 'up-actions' },
                state.phase === 'paused' || (state.phase === 'idle' && live.length) ? el('button', { type: 'button', class: 'mini', text: VBLang.t('resume'), onclick: () => { resume(); } }) : null,
                el('button', { type: 'button', class: 'ghost mini', text: VBLang.t('cancel'), onclick: () => cancelAll(live) })));
        }
        failed.forEach((j) => rows.push(el('div', { class: 'up-line up-failed' }, el('span', { text: j.error || VBLang.t('upload_failed') }),
            el('button', { type: 'button', class: 'mini', text: VBLang.t('try_again'), onclick: async () => { j.status = 'queued'; await saveJob(j); resume(); } }),
            el('button', { type: 'button', class: 'ghost mini', text: VBLang.t('close'), onclick: async () => { await removeJob(j); jobs = jobs.filter((x) => x !== j); render(); } }))));
        if (unknown.length) {
            rows.push(el('div', { class: 'up-line', text: VBLang.t('upload_whose', { n: unknown.reduce((a, j) => a + j.files.length, 0), date: C.dayFmt.format(new Date(unknown[0].created)) }) }),
                el('div', { class: 'up-actions' }, el('button', { type: 'button', class: 'mini', text: VBLang.t('upload_mine'), onclick: () => claim(true) }),
                    el('button', { type: 'button', class: 'ghost mini', text: VBLang.t('upload_not_mine'), onclick: () => claim(false) })));
        }
        box.replaceChildren(...rows);
    }
    async function claim(mine) {
        const list = unknown;
        unknown = [];
        for (const j of list) { if (mine) { j.owner = ME; jobs.push(j); } else j.not = [...(j.not || []), ME]; await saveJob(j); }
        if (mine) resume(); else render();
    }
    const setState = (phase, text = '') => { state = { phase, text }; render(); };

    /* ---------- the engine ---------- */
    class Fatal extends Error {}
    class Tired extends Error {}

    const sleep = (s) => new Promise((resolve) => { const t = setTimeout(resolve, s * 1000); cancelWait = () => { clearTimeout(t); resolve(); }; });

    async function call(url, init) {
        let r;
        try { r = await fetch(url, { credentials: 'same-origin', ...init }); } catch (e) { return { status: 0, json: null }; }
        let json = null;
        try { json = await r.json(); } catch (e) { /* an error page */ }
        return { status: r.status, json };
    }
    const postJson = (body) => call('../api/appunti.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const MESSAGES = { file_too_large: VBLang.t('a_file_is_bigger_than_the'), class_full: VBLang.t('the_class_has_run_out_of'), bad_type: VBLang.t('a_file_is_not_of_an'),
        not_found: VBLang.t('the_upload_no_longer_exists'), restricted: VBLang.t('you_cannot_upload_right_now'), bad_file: VBLang.t('empty_file'), too_many_open: VBLang.t('too_many_uploads_started_and_not') };

    /** Runs one request with retries: waits 2, 4, 8, 16, 30 s between failures, a refused request (4xx) is final. */
    async function withRetry(fn, onTick) {
        let attempts = 0;
        for (;;) {
            while (!networkAllowed()) { setState('waiting', navigator.onLine ? VBLang.t('waiting_for_wi_fi') : VBLang.t('no_connection_i_will_resume_as')); await sleep(5); if (state.phase === 'paused') throw new Tired(); }
            const r = await fn();
            if (r.status >= 200 && r.status < 300 && r.json && r.json.success !== false) { attempts = 0; return r; }
            if (r.status === 409) return r;   // the caller knows what to do (a different offset, an incomplete file)
            if (r.status === 401) { setState('paused', VBLang.t('session_expired_sign_in_again_then')); throw new Tired(); }   // nothing is lost
            if (r.json && r.json.code === 'other_account') { setState('paused', VBLang.t('upload_other_account')); throw new Tired(); }
            const transient = r.status === 0 || r.status >= 500 || r.status === 429 || r.status === 408;
            if (!transient) throw new Fatal((r.json && (MESSAGES[r.json.code] || r.json.error)) || VBLang.t('upload_failed'));
            if (++attempts > MAX_ATTEMPTS) throw new Tired();
            const wait = BACKOFF[Math.min(attempts - 1, BACKOFF.length - 1)];
            for (let s = wait; s > 0; s--) { setState('waiting', VBLang.t('unstable_connection_retrying_in_s', { s })); await sleep(1); if (state.phase === 'paused') throw new Tired(); }
            setState('running');
            if (onTick) onTick();
        }
    }

    async function sendFile(job, i) {
        const f = job.files[i];
        const blob = await getBlob(job, i);
        if (!blob) throw new Fatal(VBLang.t('the_file_is_no_longer_available'));
        if (!f.upload_id) {
            const r = await withRetry(() => postJson({ action: 'upload_begin', owner: job.owner, class_id: job.class_id, name: f.name, size: f.size, sha256: f.hash || '' }));
            if (r.json.duplicate) { f.duplicate = true; f.dupName = r.json.name; await saveJob(job); return; }
            f.upload_id = r.json.upload_id; f.received = 0; f.chunk = r.json.chunk || 2097152;
            await saveJob(job);
        } else {
            // after a break: where did the server stop?
            const st = await call(`../api/appunti.php?action=upload_status&upload_id=${f.upload_id}&owner=${job.owner}`);
            if (st.status === 404) { f.upload_id = null; f.received = 0; await saveJob(job); return sendFile(job, i); }
            if (st.json && st.json.success) f.received = st.json.received;
        }
        while (f.received < f.size) {
            if (job.cancelled) throw new Tired();
            const end = Math.min(f.size, f.received + (f.chunk || 2097152));
            const piece = blob.slice(f.received, end);
            const r = await withRetry(() => {
                const fd = new FormData();
                fd.set('action', 'upload_chunk'); fd.set('owner', job.owner); fd.set('upload_id', f.upload_id); fd.set('offset', String(f.received));
                fd.append('chunk', piece, 'chunk');
                return call('../api/appunti.php', { method: 'POST', body: fd });
            });
            if (r.status === 409 && r.json && r.json.code === 'offset') f.received = r.json.received;   // already there: carry on from the server's byte
            else f.received = r.json.received;
            await saveJob(job);
            render();
        }
    }

    async function runJob(job) {
        for (let i = 0; i < job.files.length; i++) {
            if (job.files[i].duplicate || job.files[i].received >= job.files[i].size && job.files[i].upload_id) continue;
            await sendFile(job, i);
        }
        const live = job.files.filter((f) => !f.duplicate);
        let id = null;
        if (live.length || (job.fields.body || '').trim()) {
            const r = await withRetry(() => postJson({ action: 'upload_commit', owner: job.owner, job: job.id, class_id: job.class_id, upload_ids: live.map((f) => f.upload_id), ...job.fields }));
            if (r.status === 409) { live.forEach((f) => { if (f.upload_id === (r.json && r.json.upload_id)) f.received = r.json.received; }); throw new Tired(); }
            id = r.json.id;
        }
        const dups = job.files.filter((f) => f.duplicate).map((f) => f.name);
        await removeJob(job);
        jobs = jobs.filter((j) => j !== job);
        listeners.done.forEach((fn) => fn(job, { id, duplicates: dups }));
    }

    // Only one tab of a person sends at a time (the one that got the lock): another tab opened meanwhile leaves the queue alone
    async function loop() {
        if (running) return;
        if (!navigator.locks || !navigator.locks.request) return runLoop();
        let got = false;
        await navigator.locks.request('vb-notes-upload-' + ME, { ifAvailable: true }, async (lock) => { if (!lock) return; got = true; await runLoop(); });
        if (!got) { jobs = []; state = { phase: 'idle', text: '' }; render(); }
    }
    async function runLoop() {
        if (running) return;
        running = true;
        try {
            for (;;) {
                let job = jobs.find((j) => j.status !== 'failed');
                if (!job) {   // another tab may have queued files while this one held the lock: they are only in IndexedDB
                    try { jobs = await loadJobs(); } catch (e) { /* keep what we have */ }
                    job = jobs.find((j) => j.status !== 'failed');
                }
                if (!job) break;
                setState('running');
                try { await runJob(job); }
                catch (e) {
                    if (e instanceof Fatal) {
                        job.status = 'failed'; job.error = e.message;
                        // pieces already on the server are no use now
                        for (const f of job.files) if (f.upload_id) { await postJson({ action: 'upload_cancel', upload_id: f.upload_id }); f.upload_id = null; f.received = 0; }
                        await saveJob(job);
                        listeners.failed.forEach((fn) => fn(job, e.message));
                        continue;
                    }
                    setState('paused', state.phase === 'paused' ? state.text : ''); return;     // Tired or a pause: nothing is lost, "Riprendi" carries on
                }
            }
            setState('idle');
        } finally { running = false; render(); }
    }
    function kick() { if (state.phase !== 'paused' && !running && jobs.some((j) => j.status !== 'failed')) loop(); }
    function resume() { state = { phase: 'idle', text: '' }; if (cancelWait) cancelWait(); loop(); }
    async function cancelAll(list) {
        state = { phase: 'paused', text: '' };
        if (cancelWait) cancelWait();
        for (const j of list) {
            j.cancelled = true;   // the running loop checks it: it must not write the job back or send one more piece
            for (const f of j.files) if (f.upload_id) postJson({ action: 'upload_cancel', upload_id: f.upload_id });
            await removeJob(j);
            jobs = jobs.filter((x) => x !== j);
        }
        state = { phase: 'idle', text: '' };
        render();
    }

    /** Adds files to the queue (shrinks and fingerprints them first) and starts sending. */
    async function enqueue({ class_id, label = '', fields, files }) {
        const job = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, owner: ME, class_id, label, fields, status: 'queued', created: Date.now(), files: [] };
        const prepared = [];
        for (const f of files) {
            const file = settings().shrink ? await shrinkImage(f) : f;
            prepared.push(file);
            job.files.push({ name: file.name, size: file.size, hash: await fingerprint(file), upload_id: null, received: 0 });
        }
        await tx(['jobs', 'blobs'], 'readwrite', (t) => {
            t.objectStore('jobs').put(job);
            prepared.forEach((file, i) => t.objectStore('blobs').put(file, blobKey(job, i)));
        });
        jobs.push(job);
        if (state.phase === 'paused') state = { phase: 'idle', text: '' };
        render();
        loop();
    }

    window.addEventListener('online', kick);
    if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', kick);
    // Going to another page of the notes while a file is on its way: it opens in a new tab, so the upload is not interrupted
    // (and the browser does not ask "leave this page?")
    document.addEventListener('click', (ev) => {
        if (!(running && state.phase === 'running') || ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
        const a = ev.target.closest && ev.target.closest('a[href]');
        if (!a || a.target === '_blank' || a.hasAttribute('download') || a.origin !== location.origin || a.pathname === location.pathname) return;
        ev.preventDefault();
        window.open(a.href, '_blank', 'noopener');
    });
    window.addEventListener('beforeunload', (ev) => { if (running && state.phase === 'running') { ev.preventDefault(); ev.returnValue = ''; } });

    // Jobs left from an earlier visit: carried on by themselves, or only when asked (setting "Riprendi da solo")
    (async () => {
        try { jobs = await loadJobs(); } catch (e) { jobs = []; }
        if (!jobs.length) { if (unknown.length) render(); return; }
        if (settings().auto) loop(); else { state = { phase: 'paused', text: '' }; render(); }
    })();

    window.AppuntiUpload = {
        enqueue, settings, setSetting,
        on: (what, fn) => { listeners[what].push(fn); },
        pending: () => jobs.filter((j) => j.status !== 'failed').length,
    };
})();
