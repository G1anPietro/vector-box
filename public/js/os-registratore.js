// public/js/os-registratore.js — the microphone of the desktop (window.vbMic) and Recorder, a window of desktop.php: records, cuts and changes a sound, saves it as a WAV in ~/Music or gives it to Beat (js/os-ritmo.js).
// Nothing goes to the server. The microphone is asked for only when somebody presses Record, and it is switched off (track.stop) when the recording ends, when its window closes or is put away, when the page is hidden or left.
// What was recorded is never changed: the changes are a few numbers (set), and make() applies them when it is played or saved. A sound here is a Float32Array, one channel at RATE.
(() => {
    'use strict';
    const RATE = 44100, NODE = document.currentScript.src.replace('os-registratore', 'os-microfono');
    const $ = (id) => document.getElementById(id), { ask, tell, item, size, isSound, askFile, look, typeOf, el, T } = window.vbFiles;
    const loudest = (x) => { let a = 0; for (const v of x) if (Math.abs(v) > a) a = Math.abs(v); return a; };

    // ---------- the microphone: one at a time ----------
    let live = null;   // switches off the one that is on, or that is being asked for
    const refused = (e) => (e.name === 'NotAllowedError' || e.name === 'SecurityError' ? T('The microphone is blocked. You can allow it from the icon next to the address of the site, or open a sound you already have in Recorder.', 'Il microfono è bloccato. Puoi permetterlo dall’icona accanto all’indirizzo del sito, oppure aprire nel Registratore un suono che hai già.')
        : e.name === 'NotFoundError' ? T('I cannot find a microphone. You can open a sound you already have in Recorder.', 'Non trovo nessun microfono. Puoi aprire nel Registratore un suono che hai già.')
            : T('The microphone does not start: maybe another program is using it. You can open a sound you already have in Recorder.', 'Il microfono non parte: forse lo sta usando un altro programma. Puoi aprire nel Registratore un suono che hai già.'));
    /**
     * Listens until stop(), `most` seconds, or until nobody sees the window `win` any more. hear(loudest point, seconds) many times a second; end(sound, time of its first number on the clock of ctx, why) once:
     * why = '' stop(), 'full', 'hidden', 'lost'. Returns { stop, late: how late the microphone is, in seconds }, or null: it did not start, and it was said.
     */
    const vbMic = window.vbMic = async (ctx, win, { most, hear, end }) => {
        live?.('lost');
        const got = [], session = navigator.audioSession, before = session?.type;
        let stream = null, source = null, node = null, over = false;
        const off = (why = '') => {
            if (over) return;
            over = true; live = null;
            watch.disconnect();
            stream?.getTracks().forEach((t) => t.stop());
            if (session) session.type = before;
            if (!node) return;
            source.disconnect(); node.disconnect(); node.port.onmessage = null; node.port.postMessage('end');
            const place = (b) => Math.round((b.at - first) * RATE), first = got[0]?.at || 0, x = new Float32Array(got.length ? place(got.at(-1)) + 1024 : 0);
            for (const b of got) x.set(b.x, place(b));   // each piece at its own time: some may be missing, and what comes after must not come early
            end(x, first, why);
        };
        live = off;
        const watch = new MutationObserver(() => { if (win.classList.contains('hidden')) off('hidden'); });
        watch.observe(win, { attributes: true, attributeFilter: ['class'] });
        try {
            if (!navigator.mediaDevices?.getUserMedia || !ctx.audioWorklet) throw new Error('not here');
            if (session) session.type = 'play-and-record';   // Safari
            // as it is: what cleans a phone call spoils a clap or a voice that sings
            const mine = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
            stream = mine;
            if (!over) await ctx.audioWorklet.addModule(NODE);
            if (!over) await ctx.resume();
            if (over) { mine.getTracks().forEach((t) => t.stop()); return null; }   // closed while the browser was asking
            const track = stream.getAudioTracks()[0];
            track.addEventListener('ended', () => off('lost'));
            source = ctx.createMediaStreamSource(stream);
            const pipe = new AudioWorkletNode(ctx, 'vb-mic', { channelCount: 1, channelCountMode: 'explicit' });
            pipe.port.onmessage = ({ data }) => {
                got.push(data);
                hear(loudest(data.x), got.length * 1024 / RATE);
                if (got.length * 1024 >= most * RATE) off('full');
            };
            source.connect(pipe).connect(ctx.destination);   // it says nothing, but only what leads there is run everywhere
            node = pipe;
            return { stop: () => off(), late: track.getSettings().latency || 0 };
        } catch (e) {
            const asked = !over;
            off();
            if (asked) { console.warn(e); tell(refused(e)); }
            return null;
        }
    };
    /** Off now, also if the browser is still asking. */
    vbMic.off = () => live?.();
    document.addEventListener('visibilitychange', () => { if (document.hidden) live?.('hidden'); });
    addEventListener('pagehide', () => live?.('hidden'));

    // ---------- sounds as numbers, for Beat too ----------
    /** One channel, 16 bits: RIFF, WAVE, fmt, data. */
    vbMic.wav = (x) => { const pcm = Int16Array.from(x, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)), bytes = pcm.length * 2; return new Blob([new Uint32Array([0x46464952, 36 + bytes, 0x45564157, 0x20746d66, 16, 0x10001, RATE, RATE * 2, 0x100002, 0x61746164, bytes]), pcm], { type: 'audio/wav' }); };
    /** Any sound the browser knows. It throws when it does not. */
    vbMic.read = async (blob) => {
        const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer()), x = b.getChannelData(0).slice();
        for (let c = 1; c < b.numberOfChannels; c++) b.getChannelData(c).forEach((v, i) => { x[i] += v; });
        return b.numberOfChannels > 1 ? x.map((v) => v / b.numberOfChannels) : x;
    };
    vbMic.buffer = (x) => { const b = new AudioBuffer({ length: Math.max(1, x.length), sampleRate: RATE }); b.copyToChannel(x, 0); return b; };
    /** The same sound with its loudest point at `top`; what is almost silence does not become a storm. */
    const level = vbMic.level = (x, top) => { const k = Math.min(30, top / (loudest(x) || 1)); return x.map((v) => v * k); };
    /** From nothing and to nothing, or it clicks. */
    const soft = vbMic.soft = (x) => { const n = Math.min(130, x.length >> 1); for (let i = 0; i < n; i++) { x[i] *= i / n; x[x.length - 1 - i] *= i / n; } return x; };
    vbMic.loudest = loudest;

    // ---------- what can be done to a sound ----------
    /** k times longer with the same notes: pieces of 46 ms laid one over the half of the other, each taken where it goes on best from the one before. */
    const stretch = (x, k) => {
        const W = 2048, H = W / 2, S = 512, out = new Float32Array(Math.round(x.length * k) + W), src = new Float32Array(x.length + 2 * W + 2 * S);
        const like = (a, b, step) => { let s = 0, e = 1e-9; for (let i = 0; i < H; i += step) { s += src[a + i] * src[b + i]; e += src[b + i] ** 2; } return s / Math.sqrt(e); };
        src.set(x);
        let at = 0;
        for (let o = 0; o < out.length - W; o += H) {
            if (o) {
                const next = at + H, want = Math.min(x.length, Math.round(o / k));
                let best = want, top = -Infinity;
                const seek = (from, to, by, step) => { for (let c = Math.max(0, from); c <= to; c += by) { const v = like(next, c, step); if (v > top) { top = v; best = c; } } };
                seek(want - S, want + S, 4, 8);
                top = -Infinity;
                seek(best - 3, best + 3, 1, 2);
                at = best;
            }
            for (let i = 0; i < W; i++) out[o + i] += src[at + i] * (i < H && !o ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * i / H));
        }
        return out.subarray(0, Math.round(x.length * k));
    };
    /** f times faster and higher, like a tape. shortcut: straight lines between the numbers, a proper filter if somebody hears the difference on very high sounds. */
    const tape = (x, f) => Float32Array.from({ length: Math.floor(x.length / f) }, (v, i) => { const p = i * f, n = Math.floor(p); return x[n] + ((x[n + 1] ?? 0) - x[n]) * (p - n); });
    const FAR = Math.round(0.28 * RATE);
    const echo = (x) => { const out = new Float32Array(x.length + 4 * FAR); out.set(x); for (let i = FAR; i < out.length; i++) out[i] += out[i - FAR] * 0.45; return out; };
    const change = (x, s) => {
        let y = x.slice(Math.round(s.from * RATE), Math.round(s.to * RATE));
        const faster = s.speed / 100, higher = 2 ** (s.pitch / 12);
        if (s.back) y.reverse();
        if (higher !== faster) y = stretch(y, higher / faster);
        if (higher !== 1) y = tape(y, higher);
        soft(y);
        if (s.echo) y = echo(y);
        return s.loud ? level(y, 0.9) : y;
    };

    // ---------- the window ----------
    const win = $('win-rec'), body = win.querySelector('.os-rec'), canvas = $('rec-wave'), [low, high] = [$('rec-from'), $('rec-to')];
    const MOST = 180, GAP = 0.05;   // seconds. MOST: a file of the desktop is at most 20 MB, a minute of WAV is 5
    let x = null, name = '', set = null, saved = '', past = [], future = [], last = '';   // x: what was recorded or opened; set: the changes; saved: those of the last file; last: the last step that can be undone
    let ctx = null, on = null, player = null, ready = {}, bits = [], frame = 0, out = null;   // on: { stop } while it records or asks; bits: the loudest points of the recording in progress; out: the last file saved
    const fresh = () => ({ from: 0, to: x.length / RATE, speed: 100, pitch: 0, back: false, echo: false, loud: true });
    const dirty = () => !!x && last !== saved;
    const load = (sound, called, kept) => { x = sound; name = called; set = x && fresh(); last = JSON.stringify(set); saved = kept ? last : ''; past = []; future = []; ready = {}; out = null; $('rec-music').hidden = true; paint(); };
    const done = () => { const now = JSON.stringify(set); if (now === last) return; past = [...past.slice(-199), last]; future = []; last = now; again(); };
    const step = (back, ahead) => { if (!back.length || on) return; ahead.push(last); last = back.pop(); set = JSON.parse(last); again(); };
    const again = () => { const heard = !!player; stop(); paint(); if (heard) play(); };
    const undo = () => step(past, future), redo = () => step(future, past);
    /** The sound as it is now. The last one is kept: it is asked for by Play, Save and Beat. */
    const make = () => { if (ready.of !== last) ready = { of: last, x: change(x, set) }; return ready.x; };
    const long = () => (set.to - set.from) * 100 / set.speed + (set.echo ? 4 * FAR / RATE : 0);
    const clock = (s) => Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (Math.floor(s % 60 * 10) / 10).toFixed(1);
    const say = (text) => { $('rec-note').textContent = text; };

    const wake = () => {
        ctx ??= new AudioContext({ sampleRate: RATE });
        if (navigator.audioSession) navigator.audioSession.type = 'playback';   // Safari: it sounds with the phone on silent too
        ctx.resume();
        return ctx;
    };
    const stop = () => { if (!player) return; player.src.onended = null; player.src.stop(); player = null; ctx.suspend(); paint(); };
    const play = () => {
        if (!x || on) return;
        const buffer = vbMic.buffer(make()), src = wake().createBufferSource();
        src.buffer = buffer; src.connect(ctx.destination); src.start();
        src.onended = stop;
        player = { src, t: ctx.currentTime, long: (set.to - set.from) * 100 / set.speed };
        paint();
    };
    const toggle = () => { if (player) stop(); else play(); };

    const WHY = { hidden: T('The window or the page was put away: the microphone is off, and what came before is here.', 'La finestra o la pagina è stata messa via: il microfono è spento, e quello che c’era prima è qui.'), lost: T('The microphone was taken away: what came before is here.', 'Il microfono è stato staccato: quello che c’era prima è qui.'), full: T('Three minutes: this is as long as it gets.', 'Tre minuti: di più non ci sta.') };
    const record = async () => {
        if (on) { on.stop(); return; }
        stop();
        if (!await leave()) return;
        if (on) return;
        const none = () => { if (on === mine) { on = null; ctx?.suspend(); paint(); } };
        const mine = on = { stop: () => { vbMic.off(); none(); } };   // none(): the browser was still asking
        say(''); paint();
        const mic = await vbMic(wake(), win, {
            most: MOST,
            hear: (top, s) => { bits.push(top); $('rec-time').textContent = clock(s); $('rec-level').style.setProperty('--l', Math.min(1, top * 1.5)); look2(); },
            end: (sound, at, why) => {
                on = null;
                ctx?.suspend();
                if (sound.length < RATE / 10) { say(T('Too short: there is nothing in it.', 'Troppo corto: non c’è dentro niente.')); paint(); return; }
                load(sound, T('recording', 'registrazione'), false);
                say(loudest(sound) < 0.002 ? T('It is all silence: is it the right microphone?', 'È tutto silenzio: il microfono è quello giusto?') : WHY[why] || '');
                $('rec-play').focus({ preventScroll: true });
            },
        });
        if (mic) { bits = []; load(null, '', true); } else none();
    };

    // the wave: what is outside the two handles is pale
    let tops = {};
    const columns = (n) => {
        if (tops.x === x && tops.n === n) return tops.y;
        const y = new Float32Array(n), per = x.length / n;
        for (let c = 0; c < n; c++) for (let i = Math.floor(c * per), e = Math.min(x.length, Math.floor((c + 1) * per) + 1); i < e; i++) if (Math.abs(x[i]) > y[c]) y[c] = Math.abs(x[i]);
        tops = { x, n, y };
        return y;
    };
    const look2 = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const draw = () => {
        frame = 0;
        const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(devicePixelRatio, 2), pen = canvas.getContext('2d'), n = Math.floor(w / 3);
        if (!w) return;
        if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
        pen.setTransform(k, 0, 0, k, 0, 0); pen.clearRect(0, 0, w, h);
        pen.fillStyle = getComputedStyle(canvas).color;
        const each = Math.max(1, bits.length / n), y = x ? columns(n) : Array.from({ length: Math.round(bits.length / each) }, (v, c) => Math.max(...bits.slice(Math.floor(c * each), Math.floor((c + 1) * each)))), top = Math.max(0.05, loudest(y));
        const all = x ? x.length / RATE : 1;
        for (let c = 0; c < y.length; c++) {
            const s = (c + 0.5) / n * all, tall = Math.max(1, y[c] / top * (h - 8));
            pen.globalAlpha = !x || (s >= set.from && s <= set.to) ? 1 : 0.28;
            pen.fillRect(c * 3, (h - tall) / 2, 2, tall);
        }
        pen.globalAlpha = 1;
        if (!player) return;
        const part = Math.min(1, (ctx.currentTime - (ctx.outputLatency || 0) - player.t) / player.long), s = set.from + (set.to - set.from) * Math.max(0, set.back ? 1 - part : part);
        pen.fillStyle = getComputedStyle(body).getPropertyValue('--warn');
        pen.fillRect(s / all * w - 1, 0, 2, h);
        look2();
    };
    new ResizeObserver(look2).observe(canvas);
    new MutationObserver(look2).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });   // night, or another style: other colours

    const TOGGLES = ['back', 'echo', 'loud'];
    const paint = () => {
        const asked = !!on, some = !!x, b = $('rec-go'), label = asked ? T('Stop', 'Ferma') : T('Record', 'Registra');
        body.classList.toggle('live', asked); body.classList.toggle('on', asked || !!player);   // on: the screen saver stays away
        body.classList.toggle('some', some);
        b.setAttribute('aria-pressed', String(asked)); b.lastElementChild.textContent = label;
        for (const id of ['play', 'save', 'beat', 'speed', 'pitch', ...TOGGLES]) $('rec-' + id).disabled = !some;
        for (const id of ['open', 'pick']) $('rec-' + id).disabled = asked;
        $('rec-undo').disabled = !past.length; $('rec-redo').disabled = !future.length; $('rec-first').disabled = !some || last === JSON.stringify(fresh());
        const p = player ? T('Stop the sound', 'Ferma il suono') : T('Listen', 'Ascolta');
        $('rec-play').setAttribute('aria-label', p); $('rec-play').title = p;
        low.disabled = high.disabled = !some; $('rec-hint').hidden = some || asked;
        const s = set || { from: 0, to: 0, speed: 100, pitch: 0 };
        low.max = high.max = some ? x.length / RATE : 0; low.value = s.from; high.value = s.to;
        low.style.zIndex = some && s.from > x.length / RATE / 2 ? 2 : '';   // both at the end: the one that can still move is on top
        for (const e of [low, high]) e.setAttribute('aria-valuetext', clock(+e.value));
        $('rec-speed').value = s.speed; $('rec-speed-out').value = s.speed + '%'; $('rec-pitch').value = s.pitch; $('rec-pitch-out').value = (s.pitch > 0 ? '+' : '') + s.pitch;
        for (const id of TOGGLES) $('rec-' + id).setAttribute('aria-pressed', String(!!s[id]));
        if (!asked) { $('rec-time').textContent = clock(some ? long() : 0); $('rec-level').style.setProperty('--l', 0); }
        $('rec-name').textContent = some ? name : '';
        $('rec-size').textContent = some ? '· WAV ' + size({ size: 44 + Math.round(long() * RATE) * 2, blob: '-' }) : '';
        look2();
    };

    // ---------- open, save, Beat ----------
    const open = async (blob, called) => {
        let sound;
        try { sound = await vbMic.read(blob); } catch (e) { console.warn(e); tell(T('This browser cannot read this sound.', 'Questo browser non riesce a leggere questo suono.'), called); return; }
        if (on || !await leave()) return;
        stop();
        load(sound.length > MOST * RATE ? sound.slice(0, MOST * RATE) : sound, called.replace(/\.\w{1,5}$/, ''), true);
        say(sound.length > MOST * RATE ? T('Only the first three minutes were taken.', 'Ho preso solo i primi tre minuti.') : '');
    };
    const choose = async () => {
        const p = await askFile(T('Which sound?', 'Quale suono?'), isSound), i = p && item(p);
        if (!i) return;
        const blob = await window.vbBytes.get(i.blob).catch(() => null);
        if (blob) open(blob, p.at(-1)); else tell(T('The content of this file is not in this browser: it is in the one where you brought it in.', 'Il contenuto di questo file non è in questo browser: è in quello dove l’hai portato dentro.'), p.at(-1));
    };
    const save = async () => {
        if (!x || on) return false;
        const called = await ask(T('Name of the recording', 'Nome della registrazione'), { value: name + '.wav', ok: T('Save', 'Salva'), check: (n) => (n ? '' : T('Write a name.', 'Scrivi un nome.')) }), state = last;
        if (!called || !x) return false;
        const path = await window.vbFiles.toMusic(new File([vbMic.wav(make())], called.replace(/\.wav$/i, '') + '.wav', { type: 'audio/wav' }));
        if (!path) return false;
        saved = state; out = path; $('rec-music').hidden = false;
        say(`${T('Saved in File', 'Salvata in File')}: ${path.slice(1).join('/')}, ${size(item(path))}`);
        return true;
    };
    /** Before the recording goes away. True: it may. */
    const leave = async () => {
        if (!dirty()) return true;
        const a = await ask(T('Save the recording first?', 'Prima salvi la registrazione?'), { ok: T('Save', 'Salva'), other: T('Do not save', 'Non salvare') });
        if (a === 'other') { saved = last; return true; }
        return a ? save() : false;
    };
    win.vbClose = () => {
        on?.stop();
        stop();
        if (dirty()) { leave().then((yes) => { if (yes) window.closeWindow('win-rec'); else window.openWindow('win-rec'); }); return false; }
        load(null, '', true); say(''); bits = [];
        ctx?.close(); ctx = null;
        return true;
    };
    addEventListener('beforeunload', (e) => { if (dirty() || on) e.preventDefault(); });

    // ---------- buttons and keys ----------
    const pick = $('rec-file');
    pick.addEventListener('change', () => { if (pick.files[0]) open(pick.files[0], pick.files[0].name); });
    body.vbDrop = (all) => { const f = all[0]; if (f instanceof File ? look(typeOf(f)) === 'audio' : isSound(item(f))) { if (f instanceof File) open(f, f.name); else window.vbBytes.get(item(f).blob).then((b) => b && open(b, f.at(-1))); } };
    for (const [id, run] of Object.entries({
        go: record, play: toggle, open: choose, save, undo, redo, pick: () => { pick.value = ''; pick.click(); },
        first: () => { set = fresh(); done(); },
        beat: () => { stop(); window.vbBeatSound(make(), name); },
        music: () => { stop(); if (out && item(out)) window.vbMusic(out); },
    })) $('rec-' + id).addEventListener('click', () => run());
    for (const id of TOGGLES) $('rec-' + id).addEventListener('click', () => { set[id] = !set[id]; done(); });
    for (const id of ['speed', 'pitch']) $('rec-' + id).addEventListener('input', (e) => { set[id] = +e.target.value; $(`rec-${id}-out`).value = id === 'speed' ? set.speed + '%' : (set.pitch > 0 ? '+' : '') + set.pitch; });
    low.addEventListener('input', () => { set.from = Math.min(+low.value, Math.max(0, set.to - GAP)); paint(); });
    high.addEventListener('input', () => { set.to = Math.max(+high.value, Math.min(x.length / RATE, set.from + GAP)); paint(); });
    for (const e of [low, high, $('rec-speed'), $('rec-pitch')]) e.addEventListener('change', done);
    win.tabIndex = -1;   // a click on its title leaves the keys here
    win.addEventListener('keydown', (e) => {
        const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase();
        const what = ctrl ? { z: e.shiftKey ? redo : undo, y: redo, s: save, o: choose }[ctrl] : e.key === ' ' && !e.target.closest('button') ? toggle : null;
        if (what) { e.preventDefault(); if (!e.repeat) what(); }
    });
    paint();
})();
