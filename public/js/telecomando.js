// public/js/telecomando.js — pages/telecomando.php: phones as Wii Remotes for Dolphin.
// Phone: buttons and sensors, PACKET bytes at every reading of the sensors, on a channel that never sends again what was lost (the next one says it all anyway).
// Computer: up to four phones, whose packets go as they are, with the number of the player in front, to assets/telecomando/telecomandi.py on this computer.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), it = document.documentElement.lang === 'it', T = (en, ita) => (it ? ita : en);
    const hex = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const kept = (key, make, where = 'sessionStorage') => { try { let v = window[where].getItem(key); if (!v) window[where].setItem(key, v = make()); return v; } catch { return make(); } };
    const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
    const PC = 'c'.repeat(16), PACKET = 38, VERSION = 3, KEYS = ['a', 'b', 'one', 'two', 'minus', 'plus', 'home', 'up', 'down', 'left', 'right', 'center', 'c', 'z', 'nunchuk'];   // the order of the bits in telecomandi.py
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
        let held = 0, motion = [0, 0, 1, 0, 0, 0], sensed = 0, gyro = false, count = 0, channel = null, stick = [0, 0], tries = 0, unheard = 0, drop = null, player = 0;
        const state = (text, n = 0) => { $('tc-state').textContent = text; [...$('tc-leds').children].forEach((led, i) => led.classList.toggle('on', i === n - 1)); };
        const who = () => player && state(!sensed ? T('No motion sensors: buttons only', 'Niente sensori di movimento: solo i tasti') : !gyro && !track ? T('No gyroscope in this phone: to point, use “Trackpad”', 'Questo telefono non ha il giroscopio: per puntare usa “Trackpad”') : T('Player', 'Giocatore') + ' ' + player, player);
        const send = () => {
            if (channel?.readyState !== 'open' || channel.bufferedAmount > PACKET * 2) return;   // on a bad network the old readings are thrown away, not queued
            packet.setUint32(1, count = (count + 1) >>> 0, true);
            packet.setUint16(5, held, true);
            motion.forEach((v, i) => packet.setFloat32(7 + i * 4, v, true));
            stick.forEach((v, i) => packet.setInt8(31 + i, v));
            aim.forEach((v, i) => packet.setUint16(33 + i * 2, Math.round((v + 1) * 32767.5), true));
            packet.setInt8(37, Math.round(roll / 90 * 127));
            channel.send(packet.buffer);
        };
        // The iPhone gives the acceleration with the opposite sign of what the standard says
        const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), sign = apple ? -1 : 1;
        $('tc-apple').hidden = !apple;
        const YAW = 12.5, PITCH = 10, RAD = Math.PI / 180;   // degrees from the middle to the edge in Dolphin (telecomandi.py)
        const speed = $('tc-speed'), within = (v, most) => Math.max(-most, Math.min(most, v)), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
        const cross3 = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((c) => c / n); };
        try { speed.value = localStorage.getItem('vb_pad_pace') ?? speed.value; } catch { /* the usual one */ }
        speed.addEventListener('input', () => { try { localStorage.setItem('vb_pad_pace', speed.value); } catch { /* not kept */ } });
        let aim = [0, 0], roll = 0, up = null, raised = 0, read = 0, centre = false, told = [0, 0, 0];   // up: where the sky is, for the remote; told: aim and roll of the last reading
        /** Where the phone points, in degrees to the right and up from where it was centred. It is a direction, not a sum of movements: past the edge of the screen it goes on, and coming back it finds its place. */
        const pointer = () => {
            const STILL = 1.2, QUICKER = 0.25, PACE = 1.5, part = (hertz, dt) => 1 - Math.exp(-2 * Math.PI * hertz * dt);   // One Euro filter: Hz at rest, more Hz for each degree a second, Hz of the speed itself
            let sky = null, ahead = null, heading = 0, out = [0, 0], last = [0, 0], pace = 0, rest = 0, bias = [0, 0, 0];
            const centre = () => { ahead = null; };
            const point = (acc, turn, dt) => {
                const size = Math.hypot(...acc);
                if (!sky || (!ahead && Math.abs(size - 1) < 0.1)) sky = unit(acc);   // centred: from here on nothing of the old errors is left
                rest = Math.hypot(...turn) < 0.3 && Math.abs(size - 1) < 0.05 ? rest + dt : 0;   // on a table: what the gyroscope says there is its own error
                if (rest > 0.5) bias = bias.map((v, i) => v + (turn[i] - v) * part(0.3, dt));
                // The rotation carries the sky, the weight corrects it slowly, and only when the hand is not shaking
                const w = turn.map((v, i) => (v - bias[i]) * RAD * dt), carried = cross3(sky, w), trust = part(0.12, dt) * Math.max(0, 1 - Math.abs(size - 1) / 0.25), weight = size > 0.2 ? unit(acc) : sky;
                sky = unit(sky.map((v, i) => { const now = v + carried[i]; return now + (weight[i] - now) * trust; }));
                if (!ahead) {
                    const flat = cross3(sky, [1, 0, 0]);
                    ahead = unit(Math.hypot(...flat) > 0.3 ? flat : [0, 1, 0].map((v, i) => v - sky[i] * sky[1]));
                    heading = pace = 0; out = [0, 0]; last = [0, 0];
                }
                const high = dot(sky, ahead);
                heading -= (dot(w, sky) - dot(w, ahead) * high) / Math.max(0.1, 1 - high * high) / RAD;   // without the wrist that rolls: pointing up, it would push the hand to a side
                const now = [heading, Math.asin(within(high, 1)) / RAD];
                if (dt) {
                    pace += (Math.hypot(now[0] - last[0], now[1] - last[1]) / dt - pace) * part(PACE, dt);
                    const near = part(STILL + QUICKER * pace, dt);
                    out = out.map((v, i) => v + (now[i] - v) * near);
                }
                last = now;
                return out;
            };
            return { centre, point };
        }, hand = pointer();
        /** How the phone is held now becomes "level": held upright in front of the face, games would believe in a remote that points at the ceiling, and turn the pointer upside down. */
        const level = ([x, y, z]) => { raised = Math.hypot(y, z) > 0.3 ? Math.atan2(y, z) : raised; };
        /** acc in g and turn in degrees a second, as the remote feels them: x right, y to its top, z out of its face. */
        const sense = (acc, turn, dt) => {
            if (up) {
                const [x, y, z] = up, [p, q, r] = turn.map((v) => v * RAD * dt), near = Math.min(1, dt);   // the rotation carries it, the weight corrects it in a second
                up = [x + y * r - z * q, y + z * p - x * r, z + x * q - y * p].map((v, i) => v + (acc[i] - v) * near);
            } else up = acc;
            const long = Math.hypot(...up) || 1;
            up = up.map((v) => v / long);
            if (track || (side && !nunchuk)) roll = 0;   // a wheel or a pad: the pointer waits where it is
            else if (gyro) {
                roll = within(Math.atan2(-up[0], up[2]) / RAD, 90) * within(Math.max(0, Math.hypot(up[0], up[2]) - 0.3) / 0.3, 1);   // a remote that points at the ceiling has no roll
            }
            // Dolphin turns the remote by aim and roll and adds that to what the sensors say: it is taken away here, so games feel the phone as it is
            const was = told;
            told = [aim[0] * YAW, aim[1] * PITCH, roll];
            const [cx, cy, cr] = told.map((v) => Math.cos(v * RAD)), [sx, sy, sr] = told.map((v) => Math.sin(v * RAD));
            const x = -acc[0] * cr - acc[2] * sr, z = -acc[0] * sr + acc[2] * cr, y = -acc[1] * cx - x * sx;
            const [dx, dy, dr] = told.map((v, i) => (dt ? (v - was[i]) / dt : 0));
            motion = [-(x * cx - acc[1] * sx), -(y * cy + z * sy), z * cy - y * sy, turn[0] - dy, turn[1] - dr, turn[2] + dx];
        };
        const moved = ({ accelerationIncludingGravity: a, rotationRate: r, timeStamp }) => {
            if (a?.x == null) return;
            const news = !sensed || (!gyro && r?.alpha != null);
            sensed = Date.now();
            gyro ||= r?.alpha != null;
            if (news) who();
            // Sideways with the Nunchuk it is held like a game pad, but for the game it is a remote that points ahead
            const ahead = ([x, y, z]) => (side && nunchuk ? [-y, x, z] : [x, y, z]), acc = ahead([a.x, a.y, a.z].map((v) => sign * v / 9.80665));
            if (side && !nunchuk) raised = 0; else if (centre || (!up && nunchuk)) level(acc);
            centre = false;
            const lower = ([x, y, z]) => [x, y * Math.cos(raised) - z * Math.sin(raised), y * Math.sin(raised) + z * Math.cos(raised)];
            const rate = ahead([r?.alpha ?? 0, r?.beta ?? 0, r?.gamma ?? 0]), dt = read ? within(Math.max(0, timeStamp - read) / 1000, 0.1) : 0;   // around x, y, z: not the order of deviceorientation
            if (gyro && !track && !(side && !nunchuk)) { const [right, high] = hand.point(acc, rate, dt); aim = [within(right * speed.value / 15, 1), within(high * speed.value / 9, 1)]; }   // at speed 1, 15 and 9 degrees from the middle to the edge
            sense(lower(acc), lower(rate), dt);
            read = timeStamp;
            send();
        };
        setInterval(() => { if (Date.now() - sensed > 200) { sense([0, 0, 1], [0, 0, 0], 0.05); send(); } }, 50);   // no sensors: the buttons and the trackpad work all the same

        // Held sideways, the top of the phone is on the left: the arrow that points up for who plays is the right one of the remote, and so on
        const pad = $('tc-pad'), cross = pad.querySelector('.cross'), SIDEWAYS = { up: 'right', right: 'down', down: 'left', left: 'up' }, fingers = new Map(), lever = pad.querySelector('.stick'), glass = pad.querySelector('.glass');
        let side = false, turned = 0, nunchuk = false, track = false, thumb = null, glide = null;   // thumb: the finger on the stick; glide: the one on the trackpad
        try { nunchuk = sessionStorage.getItem('vb_pad_nunchuk') === '1'; track = localStorage.getItem('vb_pad_track') === '1'; } catch { /* not kept */ }
        const press = () => {
            const seen = new Set([...fingers.values()].flat()), now = [...seen].reduce((bits, k) => bits | 1 << KEYS.indexOf(side && !nunchuk && SIDEWAYS[k] || k), nunchuk ? 1 << KEYS.indexOf('nunchuk') : 0);
            if (now & ~held) navigator.vibrate?.(12);
            if (seen.has('center') && !(held & 1 << KEYS.indexOf('center'))) { aim = [0, 0]; up = null; centre = true; hand.centre(); }
            held = now;
            for (const b of pad.querySelectorAll('.k')) b.classList.toggle('on', seen.has(b.dataset.k));
            send();
        };
        /** A movement on the glass, for who holds the phone. */
        const spin = (dx, dy) => { const a = -turned * RAD; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
        /** Where a finger is, from the middle of a round thing as wide as 2, for who holds the phone. */
        const from = (thing, e) => {
            const box = thing.getBoundingClientRect(), r = box.width / 2;
            return spin((e.clientX - box.x - r) / r, (e.clientY - box.y - box.height / 2) / r);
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
        /** The trackpad: the pointer moves as much as the finger, and stays where it is left. At speed 1, 130 pixels from the middle to the side. */
        const slide = (e) => {
            const [dx, dy] = spin(e.clientX - glide.x, e.clientY - glide.y), pace = speed.value / 130;
            glide.far = Math.max(glide.far, Math.hypot(e.clientX - glide.x0, e.clientY - glide.y0));
            [glide.x, glide.y] = [e.clientX, e.clientY];
            aim = [within(aim[0] + dx * pace, 1), within(aim[1] - dy * pace * 15 / 9, 1)];
            send();
        };
        const tap = async (k, id) => { fingers.set(id, [k]); press(); await wait(120); fingers.delete(id); press(); };
        const letGo = () => { fingers.clear(); thumb = glide = null; push(0, 0); press(); };
        pad.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.k-side')) return;
            e.preventDefault();
            e.target.releasePointerCapture?.(e.pointerId);
            if (lever.contains(e.target)) { if (thumb === null) { thumb = e.pointerId; push(...from(lever, e)); } return; }
            if (e.target === glass) { glide ??= { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, at: performance.now(), aim }; return; }
            const k = e.target.closest('.k')?.dataset.k, on = cross.contains(e.target);
            if (on || k) { fingers.set(e.pointerId, on ? arrows(e) : [k]); if (on) e.target.closest('.cross').dataset.finger = e.pointerId; press(); }
        });
        pad.addEventListener('pointermove', (e) => {
            if (e.pointerId === thumb) return push(...from(lever, e));
            if (e.pointerId === glide?.id) return slide(e);
            if (cross.dataset.finger !== String(e.pointerId) || !fingers.has(e.pointerId)) return;
            const now = arrows(e);
            if (String(now) !== String(fingers.get(e.pointerId))) { fingers.set(e.pointerId, now); press(); }
        });
        /** A quick touch that did not slide is A, where the pointer was. */
        const lift = (up) => { const { at, far, aim: was } = glide; glide = null; if (up && far < 10 && performance.now() - at < 220) { aim = was; tap('a', 'tap'); } };
        for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { if (e.pointerId === thumb) { thumb = null; push(0, 0); } if (e.pointerId === glide?.id) lift(end === 'pointerup'); if (cross.dataset.finger === String(e.pointerId)) delete cross.dataset.finger; if (fingers.delete(e.pointerId)) press(); });
        // Keyboards and screen readers send a click without a finger
        pad.addEventListener('click', (e) => { const k = e.target.closest?.('.k')?.dataset.k; if (k && !e.detail) tap(k, 'key'); });
        pad.addEventListener('contextmenu', (e) => e.preventDefault());
        // Safari on the iPhone: a finger that slides from the side of the screen goes back a page, two taps zoom, a long one selects
        for (const touch of ['touchstart', 'touchmove']) pad.addEventListener(touch, (e) => { if (e.cancelable && !e.target.closest('.k-side')) e.preventDefault(); }, { passive: false });

        // The browser may turn the page with the phone: the buttons stay where the hand has them
        const turn = () => {
            const angle = window.orientation ?? screen.orientation?.angle ?? 0;
            turned = ((side ? 90 : 0) - angle + 720) % 360;
            pad.style.setProperty('--turned', turned + 'deg');
            pad.classList.toggle('across', turned % 180 !== 0);
            pad.classList.toggle('side', side);
            pad.classList.toggle('nunchuk', nunchuk);
            pad.classList.toggle('track', track);
            $('tc-nunchuk').setAttribute('aria-pressed', nunchuk);
            $('tc-track').setAttribute('aria-pressed', track);
            $('tc-side').textContent = side ? T('Upright', 'Verticale') : T('Sideways', 'Orizzontale');
            $('tc-side').setAttribute('aria-pressed', side);
        };
        const hold = (sideways, two) => {
            [side, nunchuk, up] = [sideways, two, null];
            hand.centre();
            try { sessionStorage.setItem('vb_pad_nunchuk', nunchuk ? '1' : '0'); } catch { /* not kept */ }
            letGo(); turn();
        };
        $('tc-side').addEventListener('click', () => hold(!side, nunchuk));
        $('tc-nunchuk').addEventListener('click', () => hold(side, !nunchuk));
        $('tc-track').addEventListener('click', () => {
            track = !track; aim = [0, 0];
            try { localStorage.setItem('vb_pad_track', track ? '1' : '0'); } catch { /* not kept */ }
            hold(side, nunchuk); who();
        });
        addEventListener('resize', turn); screen.orientation?.addEventListener('change', turn); press(); turn();

        /** One connection, until it falls: true = it had worked. */
        const connect = async () => {
            const pc = connection(), line = pc.createDataChannel('pad', { ordered: false, maxRetransmits: 0 });
            let worked = false, over;
            const ended = new Promise((ok) => { over = drop = ok; }), n = ++tries;
            unheard = 0;
            line.onopen = () => { worked = true; channel = line; send(); };
            line.onmessage = ({ data }) => {
                const m = JSON.parse(data);
                unheard = 0;
                if (typeof m === 'number') { $('tc-ms').textContent = Math.round(performance.now() - m) + ' ms'; return; }
                if (m.full) return state(T('There are already four players.', 'Ci sono già quattro giocatori.'));
                player = m.player; who();
            };
            line.onclose = over;
            pc.addEventListener('connectionstatechange', async () => {
                if (pc.connectionState === 'failed') over();
                if (pc.connectionState === 'disconnected') { await wait(2500); if (pc.connectionState === 'disconnected') over(); }
            });
            try {
                await pc.setLocalDescription();
                await ask({ action: 'signal', room, dev: me, to: PC, body: JSON.stringify({ ...await half(pc), n }) });
                // Not longer: a request taken by a page that was closing gets no answer, and has to be made again
                for (let i = 0; i < 7 && !worked && !pc.remoteDescription; i++) {
                    await wait(800);
                    const answer = (await ask({ action: 'take', room, dev: me })).signals.map((s) => JSON.parse(s.body)).find((s) => s.n === n);   // not the late answer to a try before
                    if (answer) await pc.setRemoteDescription(answer);
                }
                if (pc.remoteDescription) await Promise.race([ended, wait(10000).then(() => worked && ended)]);
            } catch (e) { console.warn(e); }
            channel = null; player = 0;
            $('tc-ms').textContent = '';
            pc.close();
            return worked;
        };
        // The page of the computer sends it back: the delay between the two. Three without an answer = the line is dead (the phone was locked, the page opened again), and the browser would take half a minute to say so
        setInterval(() => { if (channel?.readyState !== 'open') return; if (++unheard > 3) drop(); else channel.send(String(performance.now())); }, 1000);
        const awake = async () => { try { await navigator.wakeLock.request('screen'); } catch { /* not in this browser */ } };
        $('tc-go').addEventListener('click', async () => {
            const allowed = window.DeviceMotionEvent?.requestPermission?.().catch(() => '');   // the iPhone asks, and only from a touch
            document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation.lock('portrait')).catch(() => {});
            // Refused once, Safari does not ask again until it is closed: say so, and at the second touch play with the buttons
            if (await allowed === 'denied' && $('tc-denied').hidden) { $('tc-denied').hidden = false; return; }
            addEventListener('devicemotion', moved);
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
        const code = kept('vb_pad_room', hex, 'localStorage'), players = [null, null, null, null];   // {dev, pc, line, last}: a phone that comes back finds its place
        let program = null, ips = [], old = false, again = false;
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
            ws.onmessage = ({ data }) => { const hello = JSON.parse(data); ips = hello.ips; again = !!hello.again; old = hello.v !== VERSION; program = ws; told(); };
            ws.onclose = () => { program = null; told(); setTimeout(plug, 2000); };
        };
        const told = () => {
            $('tc-prog').textContent = program ? old ? T('It is running, but it is an old version: stop it, download the new one and start it with --dolphin.', 'È acceso, ma è una versione vecchia: fermalo, scarica quella nuova e avviala con --dolphin.') : again ? T('It is running, and it has updated the settings of Dolphin: if Dolphin was open, close it and open it again.', 'È acceso, e ha aggiornato le impostazioni di Dolphin: se Dolphin era aperto, chiudilo e riaprilo.') : T('It is running.', 'È acceso.') : T('It is not running on this computer, or this browser does not let the page reach it.', 'Su questo computer non è acceso, o questo browser non lascia che la pagina lo raggiunga.');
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
                    if (program?.readyState === 1) program.send(data);
                };
            };
            pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') pc.close(); draw(); });
            await pc.setRemoteDescription(offer);
            await pc.setLocalDescription();
            await ask({ action: 'signal', room: code, dev: PC, to: dev, body: JSON.stringify({ ...await half(pc, ips), n: offer.n }) });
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
