// public/js/telecomando.js — pages/telecomando.php: phones as Wii Remotes for Dolphin.
// Phone: buttons and sensors, PACKET bytes at every reading of the sensors, on a channel that never sends again what was lost (the next one says it all anyway).
// Computer: up to four phones, whose packets go as they are, with the number of the player in front, to assets/telecomando/telecomandi.py on this computer.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), it = document.documentElement.lang === 'it', T = (en, ita) => (it ? ita : en);
    const hex = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const kept = (key, make) => { try { let v = sessionStorage.getItem(key); if (!v) sessionStorage.setItem(key, v = make()); return v; } catch { return make(); } };
    const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    const PC = 'c'.repeat(16), PACKET = 33, OLD_PACKET = 31, KEYS = ['a', 'b', 'one', 'two', 'minus', 'plus', 'home', 'up', 'down', 'left', 'right', 'center', 'c', 'z', 'nunchuk'];   // the order of the bits in telecomandi.py
    const room = /^#[0-9a-f]{16}$/.test(location.hash) ? location.hash.slice(1) : '';
    const ask = async (body) => {
        const r = await fetch('../api/pad_signal.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error(r.status);
        return r.json();
    };
    const connection = () => new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
    /** Our half with the addresses in it. Browsers hide the address at home behind a name that some networks do not carry: where we know it, we write it. */
    const half = async (pc, ips = []) => {
        if (pc.iceGatheringState !== 'complete') await new Promise((ok) => {
            pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok());
            pc.addEventListener('icecandidate', (e) => e.candidate?.type === 'srflx' && setTimeout(ok, 300));
            setTimeout(ok, 2000);
        });
        const { type, sdp } = pc.localDescription;
        return { type, sdp: sdp.replace(/^(a=candidate:\S+ \d+ udp \d+ )\S+\.local( .*\r\n)/gim, (line, a, b) => line + ips.map((ip) => a + ip + b).join('')) };
    };
    if (!window.RTCPeerConnection) { document.querySelector('.in').append(T('This browser cannot connect to another device.', 'Questo browser non sa collegarsi a un altro dispositivo.')); return; }

    if (room) phone(); else computer();

    function phone() {
        const me = kept('vb_pad_dev', hex), packet = new DataView(new ArrayBuffer(PACKET));
        let held = 0, motion = [0, 0, 1, 0, 0, 0], sensed = 0, gyro = false, count = 0, channel = null, stick = [0, 0];
        const state = (text, n = 0) => { $('tc-state').textContent = text; [...$('tc-leds').children].forEach((led, i) => led.classList.toggle('on', i === n - 1)); };
        const send = () => {
            if (channel?.readyState !== 'open' || channel.bufferedAmount > PACKET * 2) return;   // on a bad network the old readings are thrown away, not queued
            packet.setUint32(1, count = (count + 1) >>> 0, true);
            packet.setUint16(5, held, true);
            motion.forEach((v, i) => packet.setFloat32(7 + i * 4, v, true));
            stick.forEach((v, i) => packet.setInt8(31 + i, v));
            channel.send(packet.buffer);
        };
        // The iPhone gives the acceleration with the opposite sign of what the standard says
        const sign = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? -1 : 1;
        addEventListener('devicemotion', ({ accelerationIncludingGravity: a, rotationRate: r }) => {
            if (a?.x == null) return;
            sensed = Date.now();
            gyro ||= r?.alpha != null;
            motion = [a.x, a.y, a.z].map((v) => sign * v / 9.80665).concat(r?.alpha ?? 0, r?.beta ?? 0, r?.gamma ?? 0);   // around x, y, z: not the order of deviceorientation
            send();
        });
        setInterval(() => { if (Date.now() - sensed > 200) { motion = [0, 0, 1, 0, 0, 0]; send(); } }, 50);   // no sensors: the buttons work all the same

        // Held sideways, the top of the phone is on the left: the arrow that points up for who plays is the right one of the remote, and so on
        const pad = $('tc-pad'), cross = pad.querySelector('.cross'), SIDEWAYS = { up: 'right', right: 'down', down: 'left', left: 'up' }, fingers = new Map(), lever = pad.querySelector('.stick');
        let side = false, turned = 0, nunchuk = false, thumb = null;   // thumb: the finger on the stick
        try { nunchuk = sessionStorage.getItem('vb_pad_nunchuk') === '1'; } catch { /* not kept */ }
        const press = () => {
            const seen = new Set([...fingers.values()].flat()), now = [...seen].reduce((bits, k) => bits | 1 << KEYS.indexOf(side && SIDEWAYS[k] || k), nunchuk ? 1 << KEYS.indexOf('nunchuk') : 0);
            if (now & ~held) navigator.vibrate?.(12);
            held = now;
            for (const b of pad.querySelectorAll('.k')) b.classList.toggle('on', seen.has(b.dataset.k));
            send();
        };
        /** Where a finger is, from the middle of a round thing as wide as 2, for who holds the phone. */
        const from = (thing, e) => {
            const box = thing.getBoundingClientRect(), a = -turned * Math.PI / 180, r = box.width / 2, dx = (e.clientX - box.x - r) / r, dy = (e.clientY - box.y - box.height / 2) / r;
            return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
        };
        /** The arrows under a finger, two on the diagonals: it counts from the middle of the cross, so a thumb never has to be lifted or looked at. */
        const arrows = (e) => {
            const [x, y] = from(cross, e), far = Math.hypot(x, y);
            if (far < 0.2) return [];
            return [x < far * -0.38 && 'left', x > far * 0.38 && 'right', y < far * -0.38 && 'up', y > far * 0.38 && 'down'].filter(Boolean);
        };
        const push = (x, y) => {
            const far = Math.max(1, Math.hypot(x, y) / 0.7);   // all the way before the edge
            stick = [x, -y].map((v) => Math.round(v / 0.7 / far * 127));
            lever.style.setProperty('--x', stick[0] / 127);
            lever.style.setProperty('--y', -stick[1] / 127);
            send();
        };
        const letGo = () => { fingers.clear(); thumb = null; push(0, 0); press(); };
        pad.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.k-side')) return;
            e.preventDefault();
            e.target.releasePointerCapture?.(e.pointerId);
            if (lever.contains(e.target)) { if (thumb === null) { thumb = e.pointerId; push(...from(lever, e)); } return; }
            const k = e.target.closest('.k')?.dataset.k, on = cross.contains(e.target);
            if (on || k) { fingers.set(e.pointerId, on ? arrows(e) : [k]); if (on) e.target.closest('.cross').dataset.finger = e.pointerId; press(); }
        });
        pad.addEventListener('pointermove', (e) => {
            if (e.pointerId === thumb) return push(...from(lever, e));
            if (cross.dataset.finger !== String(e.pointerId) || !fingers.has(e.pointerId)) return;
            const now = arrows(e);
            if (String(now) !== String(fingers.get(e.pointerId))) { fingers.set(e.pointerId, now); press(); }
        });
        for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { if (e.pointerId === thumb) { thumb = null; push(0, 0); } if (cross.dataset.finger === String(e.pointerId)) delete cross.dataset.finger; if (fingers.delete(e.pointerId)) press(); });
        // Keyboards and screen readers send a click without a finger
        pad.addEventListener('click', async (e) => { const k = e.target.closest?.('.k')?.dataset.k; if (!k || e.detail) return; fingers.set('key', [k]); press(); await wait(120); fingers.delete('key'); press(); });
        pad.addEventListener('contextmenu', (e) => e.preventDefault());

        // The browser may turn the page with the phone: the buttons stay where the hand has them
        const turn = () => {
            const angle = window.orientation ?? screen.orientation?.angle ?? 0;
            turned = ((side ? 90 : 0) - angle + 720) % 360;
            pad.style.setProperty('--turned', turned + 'deg');
            pad.classList.toggle('across', turned % 180 !== 0);
            pad.classList.toggle('side', side);
            pad.classList.toggle('nunchuk', nunchuk);
            $('tc-nunchuk').setAttribute('aria-pressed', nunchuk);
            $('tc-side').textContent = side ? T('Upright', 'Verticale') : T('Sideways', 'Orizzontale');
            $('tc-side').setAttribute('aria-pressed', side);
        };
        const hold = (sideways, two) => {   // never both: no game wants the Nunchuk with the remote sideways
            [side, nunchuk] = [sideways, two];
            try { sessionStorage.setItem('vb_pad_nunchuk', nunchuk ? '1' : '0'); } catch { /* not kept */ }
            letGo(); turn();
        };
        $('tc-side').addEventListener('click', () => hold(!side, false));
        $('tc-nunchuk').addEventListener('click', () => hold(false, !nunchuk));
        addEventListener('resize', turn); screen.orientation?.addEventListener('change', turn); press(); turn();

        /** One connection, until it falls: true = it had worked. */
        const connect = async () => {
            const pc = connection(), line = pc.createDataChannel('pad', { ordered: false, maxRetransmits: 0 });
            let worked = false, over;
            const ended = new Promise((ok) => { over = ok; });
            line.onopen = () => { worked = true; channel = line; send(); };
            line.onmessage = ({ data }) => {
                const m = JSON.parse(data);
                if (typeof m === 'number') { $('tc-ms').textContent = Math.round(performance.now() - m) + ' ms'; return; }
                if (m.full) return state(T('There are already four players.', 'Ci sono già quattro giocatori.'));
                state(!sensed ? T('No motion sensors: buttons only', 'Niente sensori di movimento: solo i tasti') : !gyro ? T('No gyroscope in this phone: it cannot point', 'Questo telefono non ha il giroscopio: non può puntare') : T('Player', 'Giocatore') + ' ' + m.player, m.player);
            };
            line.onclose = over;
            pc.addEventListener('connectionstatechange', async () => {
                if (pc.connectionState === 'failed') over();
                if (pc.connectionState === 'disconnected') { await wait(2500); if (pc.connectionState === 'disconnected') over(); }
            });
            try {
                await pc.setLocalDescription();
                await ask({ action: 'signal', room, dev: me, to: PC, body: JSON.stringify(await half(pc)) });
                for (let i = 0; i < 12 && !worked && !pc.remoteDescription; i++) {
                    await wait(800);
                    const answer = (await ask({ action: 'take', room, dev: me })).signals.pop();
                    if (answer) await pc.setRemoteDescription(JSON.parse(answer.body));
                }
                if (pc.remoteDescription) await Promise.race([ended, wait(10000).then(() => worked && ended)]);
            } catch (e) { console.warn(e); }
            channel = null;
            $('tc-ms').textContent = '';
            pc.close();
            return worked;
        };
        setInterval(() => { if (channel?.readyState === 'open') channel.send(String(performance.now())); }, 2000);   // the page of the computer sends it back: the delay between the two
        const awake = async () => { try { await navigator.wakeLock.request('screen'); } catch { /* not in this browser */ } };
        $('tc-go').addEventListener('click', async () => {
            const allowed = window.DeviceMotionEvent?.requestPermission?.().catch(() => '');   // the iPhone asks, and only from a touch
            document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation.lock('portrait')).catch(() => {});
            await allowed;
            document.body.classList.add('playing');
            pad.hidden = false;
            awake();
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') awake(); else letGo(); });
            for (let failed = 0; ;) {
                state(failed > 1 ? T('I cannot reach the computer: same Wi-Fi, and its page open?', 'Non raggiungo il computer: stesso Wi-Fi, e la sua pagina aperta?') : T('Connecting…', 'Mi collego…'));
                failed = await connect() ? 0 : failed + 1;
                await wait(500);
            }
        });
        $('tc-start').hidden = false;
    }

    function computer() {
        const code = kept('vb_pad_room', hex), players = [null, null, null, null];   // {dev, pc, line, last}: a phone that comes back finds its place
        let program = null, ips = [], old = false;
        const draw = () => $('tc-players').replaceChildren(...players.map((p, i) => {
            const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span');
            b.textContent = T('Player', 'Giocatore') + ' ' + (i + 1);
            s.className = 'tc-now';
            s.textContent = !p ? T('free', 'libero') : p.line?.readyState === 'open' ? T('connected', 'collegato') : T('gone, waiting', 'andato via, lo aspetto');
            li.className = p?.line?.readyState === 'open' ? 'on' : '';
            li.append(b, s);
            if (p) {
                const out = document.createElement('button');
                out.type = 'button'; out.className = 'btn quiet'; out.textContent = T('Free the place', 'Libera il posto');
                out.addEventListener('click', () => { players[i] = null; p.pc.close(); draw(); });
                li.append(out);
            }
            return li;
        }));

        const plug = () => {
            const ws = new WebSocket('ws://127.0.0.1:26761');
            ws.binaryType = 'arraybuffer';
            ws.onmessage = ({ data }) => { ({ ips, v: old = 0 } = JSON.parse(data)); old = old < 2; program = ws; told(); };
            ws.onclose = () => { program = null; told(); setTimeout(plug, 2000); };
        };
        const told = () => {
            $('tc-prog').textContent = program ? old ? T('It is running, but it is an old version: without the new one there is no Nunchuk.', 'È acceso, ma è una versione vecchia: senza quella nuova niente Nunchuk.') : T('It is running.', 'È acceso.') : T('It is not running on this computer, or this browser does not let the page reach it.', 'Su questo computer non è acceso, o questo browser non lascia che la pagina lo raggiunga.');
            $('tc-prog').className = program && !old ? 'yes' : 'no';
            $('tc-how').hidden = !!program && !old;
        };

        const hear = async (dev, offer) => {
            let n = players.findIndex((p) => p?.dev === dev);
            if (n < 0) n = players.findIndex((p) => !p);
            const pc = connection(), p = { dev, pc, line: null, last: 0 };
            if (n >= 0) { players[n]?.pc.close(); players[n] = p; }
            pc.ondatachannel = ({ channel }) => {
                channel.binaryType = 'arraybuffer';
                const hello = () => { channel.send(JSON.stringify(n < 0 ? { full: true } : { player: n + 1 })); if (n < 0) setTimeout(() => pc.close(), 5000); draw(); };
                p.line = channel;
                if (channel.readyState === 'open') hello(); else channel.onopen = hello;
                channel.onclose = draw;
                channel.onmessage = ({ data }) => {
                    if (typeof data === 'string') { if (data.length < 40) channel.send(data); return; }
                    if (players[n] !== p || !(data instanceof ArrayBuffer) || data.byteLength !== PACKET) return;
                    const count = new DataView(data).getUint32(1, true);
                    if (count <= p.last) return;   // it arrived after a newer one
                    p.last = count;
                    new Uint8Array(data)[0] = n;
                    if (program?.readyState === 1) program.send(old ? data.slice(0, OLD_PACKET) : data);
                };
            };
            pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') pc.close(); draw(); });
            await pc.setRemoteDescription(offer);
            await pc.setLocalDescription();
            await ask({ action: 'signal', room: code, dev: PC, to: dev, body: JSON.stringify(await half(pc, ips)) });
        };
        const look = async () => {
            try { for (const s of (await ask({ action: 'take', room: code, dev: PC })).signals) hear(s.from, JSON.parse(s.body)).catch(console.warn); } catch (e) { console.warn(e); }
            setTimeout(look, 1200);
        };

        const q = window.qrcode(0, 'M'), url = location.origin + location.pathname + '#' + code;
        q.addData(url); q.make();
        const n = q.getModuleCount(), cv = document.createElement('canvas'), x = cv.getContext('2d');
        cv.width = cv.height = (n + 4) * 8;
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);   // black on white at night too: that is what cameras read
        x.fillStyle = '#000000';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 2) * 8, (r + 2) * 8, 8, 8);
        cv.setAttribute('role', 'img');
        cv.setAttribute('aria-label', T('The code for the phones', 'Il codice per i telefoni'));
        $('tc-qr').append(cv);
        $('tc-pc').hidden = false;
        told(); draw(); plug(); look();
    }
})();
