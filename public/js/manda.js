// public/js/manda.js — pages/manda.php: sends files from this browser to another one of the same account with WebRTC. api/device_send.php only introduces the two.
// One connection for every sending. On its channel: the sender writes {files: [{name, size}]}, the receiver answers {ok: true} or {ok: false}, then come the bytes
// of all the files, one after the other. The receiver writes back {got: <bytes written so far>}: the sender never runs more than AHEAD in front of it, so
// a slow disk does not fill the memory. {done: true} = every file is written and closed. A channel closed before that is a sending that failed.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), it = document.documentElement.lang === 'it', T = (en, ita) => (it ? ita : en);
    const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
    const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const person = (text) => { const s = el('span', '', text); s.translate = false; return s; };
    const hex = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const size = (n) => { const u = ['B', 'kB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1000 && i < 4) { n /= 1000; i++; } return `${n.toLocaleString(document.documentElement.lang, { maximumFractionDigits: i > 1 ? 1 : 0 })} ${u[i]}`; };
    const MB = 1024 * 1024, PIECE = 64 * 1024, AHEAD = 8 * MB, ASK_WHERE = 200 * MB;
    const FAR = T('The two devices cannot reach each other: put them on the same Wi-Fi and try again.', 'I due dispositivi non riescono a raggiungersi: mettili sullo stesso Wi-Fi e riprova.');
    const DEV = hex(), app = $('md-app'), msg = $('md-msg');
    const say = (text) => { msg.textContent = text; msg.hidden = !text; };

    const ua = navigator.userAgent;
    const NAME = (/Edg/.test(ua) ? 'Edge' : /OPR/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser')
        + ' · ' + (/Android/.test(ua) ? 'Android' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : 'Linux');

    // ---------- what to send ----------
    let chosen = [];
    const drawFiles = () => {
        $('md-files').replaceChildren(...chosen.map((f) => el('li', '', el('span', '', f.name), el('span', '', size(f.size)))));
        $('md-none').hidden = !chosen.length;
        for (const b of $('md-devices').children) b.disabled = !chosen.length;
    };
    const add = (files) => { chosen.push(...files); drawFiles(); };
    $('md-pick').addEventListener('change', (e) => { add(e.target.files); e.target.value = ''; });
    $('md-none').addEventListener('click', () => { chosen = []; drawFiles(); });
    const box = document.querySelector('.in');
    addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); box.classList.add('over'); } });
    addEventListener('dragleave', (e) => { if (!e.relatedTarget) box.classList.remove('over'); });
    addEventListener('drop', (e) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); box.classList.remove('over'); add(e.dataTransfer.files); });
    /** The files the File window of the desktop left for this page (js/os-file.js). */
    window.vbTake = async () => { try { const files = await window.vbBytes.get('send'); if (files) { await window.vbBytes.del('send'); add(files); } } catch { /* no storage: they are chosen here */ } };

    // ---------- the server: who is there ----------
    const names = new Map(), moves = new Map();   // moves: number of the sending -> its connection
    const ask = async (body, more = {}) => {
        const r = await fetch('../api/device_send.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dev: DEV, ...body }), ...more });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw Object.assign(new Error(d.error || r.status), { status: r.status });
        return d;
    };
    const drawDevices = (devices) => {
        if (JSON.stringify(devices.map((d) => [d.dev, d.name])) === JSON.stringify([...names])) return;
        names.clear();
        for (const d of devices) names.set(d.dev, d.name);
        $('md-devices').replaceChildren(...devices.map((d) => { const b = button('btn', T('Send to', 'Manda a'), () => send(d.dev)); b.append(person(d.name)); b.disabled = !chosen.length; return b; }));
        $('md-alone').hidden = devices.length > 0;
    };
    const look = async () => {
        try {
            const d = await ask({ action: 'here', name: NAME });
            say('');
            drawDevices(d.devices);
            for (const side of [...moves.values()]) if (!side.met && !names.has(side.to)) side.lost();
            for (const s of d.signals) hear(s.from, JSON.parse(s.body));
        } catch (e) {
            drawDevices([]);
            if (e.status === 401) { say(T('You are not logged in any more: reload the page.', 'Non sei più collegato: ricarica la pagina.')); return; }
            say(T('The server does not answer: I keep trying.', 'Il server non risponde: continuo a provare.'));
        }
        setTimeout(look, 2000);
    };

    // ---------- one sending ----------
    /** Its box, its connection and its end. `side.finish(text)` closes everything; only the first one counts. */
    const start = (id, to, title) => {
        const text = el('p'), bar = el('progress'), row = el('div', 'md-row'), head = el('p', '', title + ' ', person(names.get(to) || '?')), card = el('section', 'md-move', head, bar, text, row);
        text.setAttribute('role', 'status');
        bar.hidden = true;
        $('md-moves').prepend(card);
        const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
        let lock = null;
        const side = {
            to, pc, text, bar, row, card, over: false, wake: () => {},
            finish: (words, ...buttons) => {
                if (side.over) return;
                side.over = true;
                clearTimeout(timer);
                text.textContent = words;
                bar.hidden = true;
                row.replaceChildren(...buttons, button('btn quiet', T('Close', 'Chiudi'), () => card.remove()));
                setTimeout(() => pc.close(), 1000);   // the last message must leave first
                moves.delete(id);
                lock?.release().catch(() => {});
                side.wake();
                side.ended?.();
            },
            lost: () => side.finish(side.met ? T('The connection dropped before the end: send it again.', 'La connessione è caduta prima della fine: rimanda il file.') : FAR),
            /** From here the bytes move: the screen stays on. */
            go: async () => { bar.hidden = false; try { lock = await navigator.wakeLock.request('screen'); } catch { /* not in this browser, or the battery is low */ } if (side.over) lock?.release().catch(() => {}); },
            show: (done, all) => { bar.max = all || 1; bar.value = done; text.textContent = `${size(done)} / ${size(all)}`; },
        };
        const timer = setTimeout(() => side.lost(), 30000);
        side.open = () => { side.met = true; clearTimeout(timer); };
        pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') side.lost(); });
        text.textContent = T('Connecting…', 'Mi collego…');
        row.append(button('btn quiet', T('Cancel', 'Annulla'), () => side.finish(T('Cancelled.', 'Annullato.'))));
        moves.set(id, side);
        return side;
    };
    /** Our own half, complete with the addresses: with a server asked every two seconds, one message is better than many. */
    const half = async (pc) => {
        if (pc.iceGatheringState !== 'complete') await new Promise((ok) => {
            pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok());
            pc.addEventListener('icecandidate', (e) => e.candidate?.type === 'srflx' && setTimeout(ok, 300));   // the address from outside is the last one that matters; "complete" may come seconds later
            setTimeout(ok, 2000);
        });
        return pc.localDescription;
    };

    const send = async (to) => {
        const files = chosen, id = hex(), all = files.reduce((n, f) => n + f.size, 0);
        if (!files.length) return;
        chosen = [];
        drawFiles();
        const side = start(id, to, T('Sending to', 'Invio a')), channel = side.pc.createDataChannel('files');
        channel.binaryType = 'arraybuffer';
        let got = 0, said = false;
        channel.onopen = () => {
            side.open();
            side.text.textContent = T('Accept on the other device.', 'Accetta sull’altro dispositivo.');
            channel.send(JSON.stringify({ files: files.map((f) => ({ name: f.name, size: f.size })) }));
        };
        channel.onclose = side.lost;
        channel.onmessage = async ({ data }) => {
            const m = JSON.parse(data);
            if (m.ok === false) return side.finish(T('The other device said no.', 'L’altro dispositivo ha rifiutato.'));
            if (m.done) return side.finish(T('Arrived.', 'Arrivato tutto.'));
            if (m.got !== undefined) { got = m.got; side.show(got, all); side.wake(); return; }
            if (!m.ok || said) return;
            said = true;
            side.go();
            side.show(0, all);
            try {
                let sent = 0;
                for (const f of files) {
                    for (let at = 0; at < f.size;) {
                        const part = new Uint8Array(await f.slice(at, at + MB).arrayBuffer());
                        if (!part.length) throw new Error('shorter than before');
                        for (let i = 0; i < part.length; i += PIECE) channel.send(part.subarray(i, i + PIECE));
                        at += part.length;
                        sent += part.length;
                        while (sent - got > AHEAD && !side.over) await new Promise((ok) => { side.wake = ok; });
                        if (side.over) return;
                    }
                }
            } catch (e) {
                console.warn(e);
                if (channel.readyState === 'open') side.finish(T('One of the files cannot be read any more: choose it again.', 'Uno dei file non si legge più: sceglilo di nuovo.')); else side.lost();
            }
        };
        try {
            await side.pc.setLocalDescription();
            await ask({ action: 'signal', to, body: JSON.stringify({ id, half: await half(side.pc) }) });
        } catch (e) { console.warn(e); side.lost(); }
    };

    /** A message of another device of ours: the answer to a sending of this one, or the start of a new one. */
    const hear = async (from, { id, half: theirs }) => {
        const mine = moves.get(id);
        try {
            if (theirs.type === 'answer') { if (mine) await mine.pc.setRemoteDescription(theirs); return; }
            if (mine) return;
            const side = start(id, from, T('Coming from', 'In arrivo da'));
            side.pc.ondatachannel = ({ channel }) => receive(side, channel);
            await side.pc.setRemoteDescription(theirs);
            await side.pc.setLocalDescription();
            await ask({ action: 'signal', to: from, body: JSON.stringify({ id, half: await half(side.pc) }) });
        } catch (e) { console.warn(e); moves.get(id)?.lost(); }
    };

    // ---------- where the bytes go: a file chosen by the person, the private disk of the browser, or the memory when there is no other place ----------
    const disk = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('manda', { create: true });
    const memory = (parts = []) => ({ write: (b) => { parts.push(b); }, close: () => {}, abort: () => { parts.length = 0; }, file: () => new Blob(parts) });
    const place = async () => {
        try {
            const dir = await disk(), name = `${Date.now()}-${hex()}`, handle = await dir.getFileHandle(name, { create: true }), out = await handle.createWritable();
            return { write: (b) => out.write(b), close: () => out.close(), abort: async () => { await out.abort().catch(() => {}); await dir.removeEntry(name).catch(() => {}); }, file: () => handle.getFile() };
        } catch { return memory(); }
    };
    /** The copies already given to the person, or left by a sending that dropped: they go after a day. */
    (async () => { try { const dir = await disk(); for await (const name of dir.keys()) if (parseInt(name, 10) < Date.now() - 86400000) await dir.removeEntry(name).catch(() => {}); } catch { /* no private disk here */ } })();

    const save = (blob, name) => {
        const a = el('a'), url = URL.createObjectURL(blob.slice(0, blob.size, 'application/octet-stream'));   // always a download, never a page of ours
        a.href = url; a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 600000);
    };

    const receive = (side, channel) => {
        channel.binaryType = 'arraybuffer';
        let files = null, all = 0, got = 0, i = 0, left = 0, out = null, parts = [], held = 0, chain = Promise.resolve();
        const ready = [];
        side.ended = () => { chain.finally(() => out?.abort()); };
        channel.onclose = () => { chain.finally(side.lost); };   // what already arrived is written first: the last piece and the closing come together
        const flush = async () => { if (held) { await out.write(new Blob(parts)); got += held; parts = []; held = 0; channel.send(JSON.stringify({ got })); } };
        /** Closes the files that are complete (an empty one too) and opens the next. */
        const next = async () => {
            while (!left) {
                await flush();
                await out.close();
                if (out.file) ready.push([await out.file(), files[i].name]);
                out = null;
                if (++i === files.length) return end();
                out = await place();
                left = files[i].size;
            }
        };
        const end = async () => {
            channel.send('{"done":true}');
            for (const [blob, name] of ready) { save(blob, name); await new Promise((ok) => { setTimeout(ok, 250); }); }   // browsers drop downloads that start together
            side.finish(T('Arrived.', 'Arrivato tutto.'), ...ready.map(([blob, name]) => { const b = button('btn quiet', T('Save again:', 'Salva di nuovo:'), () => save(blob, name)); b.append(person(name)); return b; }));
        };
        const take = async (data) => {
            if (side.over || !out) return;
            if (data.byteLength > left) throw new Error('more than was said');
            parts.push(data);
            held += data.byteLength;
            left -= data.byteLength;
            if (held >= MB) await flush();
            side.show(got + held, all);
            await next();
        };
        const wrong = (e) => {
            if (side.over) return;
            console.warn(e);
            side.finish(e.name === 'QuotaExceededError' ? T('There is not enough room on this device.', 'Non c’è abbastanza spazio su questo dispositivo.') : T('This browser could not write the file.', 'Questo browser non è riuscito a scrivere il file.'));
        };
        const accept = async (yes) => {
            let where = null;
            if (files.length === 1 && all > ASK_WHERE && window.showSaveFilePicker) {   // a big one goes straight in its place, not on the disk twice
                try { where = await (await window.showSaveFilePicker({ suggestedName: files[0].name })).createWritable(); } catch (e) { if (e.name === 'AbortError') return; }
            } else {
                const room = await navigator.storage?.estimate?.().catch(() => null);
                if (room?.quota && all > room.quota - room.usage) return wrong({ name: 'QuotaExceededError' });
            }
            if (side.over) { where?.abort(); return; }
            yes.remove();
            side.go();
            side.show(0, all);
            chain = chain.then(async () => {
                out = where ? { write: (b) => where.write(b), close: () => where.close(), abort: () => where.abort().catch(() => {}) } : await place();
                left = files[0].size;
                channel.send('{"ok":true}');
                await next();
            }).catch(wrong);
        };
        channel.onmessage = ({ data }) => {
            if (typeof data !== 'string') { chain = chain.then(() => take(data)).catch(wrong); return; }
            if (files) return;
            side.open();
            files = JSON.parse(data).files.map((f) => ({ name: String(f.name).slice(-200) || 'file', size: Number(f.size) }));
            all = files.reduce((n, f) => n + f.size, 0);
            if (!files.length || !files.every((f) => Number.isSafeInteger(f.size) && f.size >= 0)) return wrong(new Error('a list that is not one'));
            const list = el('ul', 'md-list', ...files.map((f) => el('li', '', el('span', '', f.name), el('span', '', size(f.size)))));
            list.translate = false;
            side.bar.before(list);
            side.text.textContent = T('Do you want it?', 'Lo vuoi?');
            const yes = button('btn', T('Accept', 'Accetta'), () => { yes.disabled = true; accept(yes).catch(wrong).finally(() => { yes.disabled = false; }); });
            const no = button('btn quiet', T('Refuse', 'Rifiuta'), () => { if (channel.readyState === 'open') channel.send('{"ok":false}'); side.finish(T('Refused.', 'Rifiutato.')); });
            side.row.replaceChildren(yes, no);
            side.card.scrollIntoView({ block: 'nearest' });
        };
    };

    addEventListener('pagehide', () => { ask({ action: 'bye' }, { keepalive: true }).catch(() => {}); });   // or it stays in the list of the others for ten seconds
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
    addEventListener('beforeunload', (e) => { if ([...moves.values()].some((s) => !s.bar.hidden)) e.preventDefault(); });
    if (!window.RTCPeerConnection) { say(T('This browser cannot connect to another device.', 'Questo browser non sa collegarsi a un altro dispositivo.')); return; }

    const q = window.qrcode(0, 'M'), url = location.origin + location.pathname;
    q.addData(url); q.make();
    const n = q.getModuleCount(), cv = el('canvas'), x = cv.getContext('2d');
    cv.width = cv.height = (n + 4) * 8;
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);   // black on white at night too: that is what cameras read
    x.fillStyle = '#000000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 2) * 8, (r + 2) * 8, 8, 8);
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', T('The address of this page, to scan with the phone', 'L’indirizzo di questa pagina, da inquadrare con il telefono'));
    $('md-qr').append(cv);
    app.hidden = false;
    window.vbTake();
    look();
})();
