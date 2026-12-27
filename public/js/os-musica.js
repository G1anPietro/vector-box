// public/js/os-musica.js — Music, a window of desktop.php: a small player as they were at the end of the nineties, with a display that moves and a list of songs.
// It plays the sounds of the files (js/os-bytes.js) and those opened from the device, which are not copied unless "Keep" is pressed. Nothing goes to the server.
// Only the song that plays is held, with one blob: address. vb_os_music = {list: [[path, seconds], …], at, volume, shuffle, repeat, wave}: the list has only what is in File.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { at, item, same, look, typeOf, isSound, bring, names, save: saveFiles, el, T, TRASH } = window.vbFiles;
    const win = $('win-music'), body = win.querySelector('.os-music'), list = $('music-list'), seek = $('music-seek'), canvas = $('music-wave').firstElementChild, title = $('music-title');
    const KEY = 'vb_os_music', HOME = ['~', 'Music'], still = matchMedia('(prefers-reduced-motion: reduce)');   // HOME: the same name in every language, or a change of language would make another folder
    const audio = new Audio();

    // ---------- the list: { name, path (in File) or file (only opened), time (seconds, 0 = not known) } ----------
    let old = {};
    try { old = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* not readable: an empty list */ }
    const set = { volume: 80, shuffle: false, repeat: '', wave: false, ...old };
    const make = (x, time) => (x instanceof File ? { file: x, name: x.name, time } : { path: x, name: x.at(-1), time });
    const here = (t) => !t.bad && (!!t.file || isSound(item(t.path)));
    let songs = (Array.isArray(old.list) ? old.list : []).map(([path, time]) => make(path, time ?? undefined)), cur = songs[old.at] || null, heard = new Set();   // heard: for the shuffle
    const lost = songs.filter((t) => !here(t)).length;   // said once with their number: the names may be of somebody who has left this browser
    songs = songs.filter(here);
    if (!songs.includes(cur)) cur = null;
    const save = () => {
        const kept = songs.filter((t) => t.path);
        try { localStorage.setItem(KEY, JSON.stringify({ ...set, list: kept.map((t) => [t.path, t.time]), at: kept.indexOf(cur) })); } catch { /* storage blocked: until the page closes */ }
    };
    const plain = (t) => t.name.replace(/\.\w{1,5}$/, '');
    const clock = (s) => { s = Math.floor(s); return (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
    const say = (text) => { $('music-note').textContent = text; };
    const bytes = async (t) => { const i = !t.file && item(t.path), blob = t.file || (i && await window.vbBytes.get(i.blob).catch(() => null)); return blob ? new Blob([blob], { type: t.file ? typeOf(t.file) : i.mime }) : null; };

    const button = (cls, text, label, run) => { const b = el('button', cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.addEventListener('click', run); return b; };
    const cross = document.querySelector('.wid-close .di');
    const paint = () => {
        const focus = list.contains(document.activeElement) && [[...list.children].indexOf(document.activeElement.closest('li')), document.activeElement.className];
        list.replaceChildren(...songs.map((t) => {
            const name = el('span', here(t) ? '' : 'gone', plain(t)), b = el('button', 'song', name, el('time', '', t.time ? clock(t.time) : '–')), li = el('li', '', b);
            b.type = 'button'; b.title = t.name; name.translate = false;
            if (t === cur) b.setAttribute('aria-current', 'true');
            b.addEventListener('click', () => { delete t.bad; play(t); });
            if (t.file) li.append(button('keep', T('Keep', 'Tieni'), T(`Keep in File: ${t.name}`, `Tieni in File: ${t.name}`), () => keep(t)));
            li.append(button('out', cross.cloneNode(true), T(`Take off the list: ${t.name}`, `Togli dalla lista: ${t.name}`), () => drop(t)));
            return li;
        }));
        if (focus) (list.children[Math.min(focus[0], songs.length - 1)]?.querySelector('.' + focus[1].split(' ')[0]) || list).focus({ preventScroll: true });
        const all = songs.reduce((n, t) => n + (t.time || 0), 0), n = songs.length;
        $('music-count').textContent = n ? (n === 1 ? T('1 song', '1 canzone') : T(`${n} songs`, `${n} canzoni`)) + (all ? ' · ' + clock(all) : '') : '';
        list.hidden = !n; $('music-none').hidden = !!n; $('music-clear').disabled = !n;
        for (const id of ['play', 'prev', 'next']) $('music-' + id).disabled = !n;
        title.firstElementChild.textContent = title.title = cur ? plain(cur) : '';
        roll();
        tick();
    };
    /** A title too long for the display goes slowly from one end to the other. */
    const roll = () => {
        title.classList.remove('far');
        const far = title.firstElementChild.scrollWidth - title.clientWidth;
        if (far > 0 && title.clientWidth) { title.style.setProperty('--far', -far + 'px'); title.style.setProperty('--ms', 3 + far / 25 + 's'); title.classList.add('far'); }
    };

    // ---------- playing ----------
    let url = '', turn = null, wires = null;   // turn: the last song asked for, when two are asked quickly
    /** The sound goes through the display, and the volume is after it: with no volume the bars move all the same, and an iPhone has no other volume. */
    const wire = () => {
        if (!wires) try {
            const ctx = new AudioContext(), eye = ctx.createAnalyser(), gain = ctx.createGain();
            if (navigator.audioSession) navigator.audioSession.type = 'playback';   // Safari: the sound goes on with the screen locked
            eye.fftSize = 512; eye.smoothingTimeConstant = 0.75;
            ctx.createMediaElementSource(audio).connect(eye).connect(gain).connect(ctx.destination);
            wires = { ctx, eye, gain };
        } catch (e) { console.warn(e); wires = {}; }   // it plays without the bars
        loud();
        wires.ctx?.resume();
    };
    const loud = () => { const v = (set.volume / 100) ** 2; if (wires?.gain) wires.gain.gain.value = v; else audio.volume = v; };
    const release = () => { turn = null; audio.pause(); if (url) { URL.revokeObjectURL(url); url = ''; audio.removeAttribute('src'); audio.load(); } };
    const go = () => { wire(); audio.play().catch(() => { /* the browser wants another click, or the song was changed */ }); };
    const gone = (t) => T(`${t.name}: it is not there any more, skipped`, `${t.name}: non c’è più, saltata`);
    const play = async (t) => {
        wire();
        release();
        const mine = turn = {};
        cur = t; heard.add(t);
        paint(); save();
        const blob = here(t) && await bytes(t);
        if (turn !== mine) return;
        if (!blob) { skip(t, here(t) ? T(`${t.name}: it is not in this browser, skipped`, `${t.name}: non è in questo browser, saltata`) : gone(t)); return; }
        audio.src = url = URL.createObjectURL(blob);
        if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: plain(t), artist: 'Talvera' });
        go();
    };
    /** A song that cannot be played: the next one, if there is any that was not tried. */
    const skip = (t, why) => { say(why); if (here(t)) t.bad = true; paint(); if (songs.some(here)) step(1, true); else stop(); };
    /** dir: 1 the next one, -1 the one before. alone: nobody pressed, the song has ended. */
    const step = (dir, alone = false) => {
        const good = songs.filter(here);
        if (!good.length) return;
        let to;
        if (set.shuffle && dir > 0) {
            let left = good.filter((t) => !heard.has(t));
            if (!left.length && (set.repeat || !alone)) { heard = new Set([cur]); left = good.length > 1 ? good.filter((t) => t !== cur) : good; }
            to = left[Math.floor(Math.random() * left.length)];
        } else if (set.shuffle) {
            const all = [...heard].filter((t) => good.includes(t)), i = all.indexOf(cur);
            if (i > 0) { heard.delete(cur); heard.delete(all[i - 1]); to = all[i - 1]; } else to = cur;
        } else {
            const i = songs.indexOf(cur), line = dir > 0 ? [...songs.slice(i + 1), ...(alone && !set.repeat ? [] : songs)] : [...songs.slice(0, Math.max(i, 0)).reverse(), ...[...songs].reverse()];
            to = line.find(here);
            const miss = line.slice(0, to ? line.indexOf(to) : undefined).find((t) => !here(t) && !t.bad);
            if (miss) say(gone(miss));
        }
        if (to) play(to); else stop();
    };
    const stop = () => { audio.pause(); if (url) audio.currentTime = 0; heard.clear(); tick(); };
    const toggle = () => { if (!audio.paused) audio.pause(); else if (url) go(); else { const t = cur && here(cur) ? cur : songs.find(here); if (t) play(t); } };
    const back = () => { if (audio.currentTime > 3) audio.currentTime = 0; else step(-1); };

    const tick = () => {
        const all = Number.isFinite(audio.duration) ? audio.duration : cur?.time || 0, now = audio.currentTime, on = !audio.paused;
        $('music-now').textContent = clock(now);
        $('music-all').textContent = all ? '/ ' + clock(all) : '';
        seek.max = Math.floor(all); seek.disabled = !url || !all;
        if (!seek.matches(':active')) seek.value = now;
        seek.setAttribute('aria-valuetext', clock(now));
        body.classList.toggle('on', on);
        const label = on ? T('Pause', 'Pausa') : T('Play the song', 'Riproduci');
        $('music-play').setAttribute('aria-label', label); $('music-play').title = label;
        $('music-stop').disabled = !url;
        const m = navigator.mediaSession;
        if (m) { m.playbackState = url ? (on ? 'playing' : 'paused') : 'none'; if (url && Number.isFinite(audio.duration)) m.setPositionState?.({ duration: audio.duration, position: Math.min(now, audio.duration) }); }
    };
    for (const type of ['timeupdate', 'seeked', 'emptied']) audio.addEventListener(type, tick);
    audio.addEventListener('play', () => { tick(); draw(); });
    audio.addEventListener('pause', () => { tick(); if (audio.paused) wires?.ctx?.suspend(); });   // a sound card left on uses the battery; this event may come after the next song has started
    audio.addEventListener('loadedmetadata', () => { if (cur && Number.isFinite(audio.duration) && cur.time !== audio.duration) { cur.time = audio.duration; paint(); save(); } else tick(); });
    audio.addEventListener('ended', () => { if (set.repeat === 'one') { audio.currentTime = 0; go(); } else step(1, true); });
    audio.addEventListener('error', () => { if (url && cur) skip(cur, T(`${cur.name}: this browser cannot play it, skipped`, `${cur.name}: questo browser non riesce a suonarla, saltata`)); });
    for (const [what, run] of Object.entries({ play: toggle, pause: toggle, stop, previoustrack: back, nexttrack: () => step(1), seekto: (d) => { audio.currentTime = d.seekTime; } })) try { navigator.mediaSession?.setActionHandler(what, run); } catch { /* an action this browser does not have */ }

    // ---------- the list changes ----------
    /** all: files of the device or paths of File. Returns the songs, new or already there. */
    const add = (all) => {
        const good = all.filter((x) => (x instanceof File ? look(typeOf(x)) === 'audio' : isSound(item(x))));
        const out = good.map((x) => songs.find((t) => (x instanceof File ? t.file && t.file.name === x.name && t.file.size === x.size && t.file.lastModified === x.lastModified : t.path && same(t.path, x))) || songs[songs.push(make(x)) - 1]);
        for (const t of out) delete t.bad;
        say(good.length < all.length ? T('What is not a sound was left out.', 'Quello che non è un suono è rimasto fuori.') : '');
        paint(); save(); measure();
        return out;
    };
    let measuring = false;
    /** How long the songs are: one at a time, only their beginning is read. */
    const measure = async () => {
        if (measuring) return;
        measuring = true;
        for (let t; (t = songs.find((x) => x.time === undefined && here(x)));) {
            const blob = await bytes(t), probe = new Audio(), src = blob && URL.createObjectURL(blob);
            t.time = src ? await new Promise((ok) => { probe.onloadedmetadata = () => ok(Number.isFinite(probe.duration) ? probe.duration : 0); probe.onerror = () => ok(0); probe.src = src; }) : 0;
            probe.removeAttribute('src');
            if (src) URL.revokeObjectURL(src);
            paint(); save();
        }
        measuring = false;
    };
    const drop = (t) => {
        songs = songs.filter((x) => x !== t); heard.delete(t);
        if (t === cur) { release(); cur = null; }
        paint(); save();
    };
    /** Puts a sound of the device, or one made here (js/os-ritmo.js), in ~/Music. Its path, or null. */
    const toMusic = window.vbFiles.toMusic = async (f) => {
        const home = at(['~']);
        if (home.Music?.type !== 'dir') { if (home.Music) return null; home.Music = { type: 'dir', children: {}, t: Date.now() }; }
        const [name] = await bring(HOME, [f]);   // it says by itself what goes wrong
        if (!name) saveFiles();
        return name ? [...HOME, name] : null;
    };
    const keep = async (t) => {
        const path = await toMusic(t.file);
        if (!path) return;
        Object.assign(t, { path, name: path.at(-1), file: null });
        say(T('Kept in File, in the folder Music.', 'Tenuta in File, nella cartella Music.'));
        paint(); save();
    };
    /** From File: adds these and plays the first one. */
    window.vbMusic = (...paths) => { window.openWindow('win-music'); const [t] = add(paths); if (t && (t !== cur || audio.paused)) play(t); };
    body.vbDrop = (all) => { const [t] = add(all); if (t && !url) play(t); };
    win.vbClose = () => { release(); heard.clear(); say(''); paint(); };
    addEventListener('vb-moved', ({ detail: { from, to } }) => {
        if (to[1] === TRASH[1]) return;
        for (const t of songs) if (t.path && same(t.path.slice(0, from.length), from)) { t.path = [...to, ...t.path.slice(from.length)]; t.name = t.path.at(-1); }
        save();
    });
    addEventListener('vb-files', () => { if (songs.some((t) => t.path)) paint(); });   // deleted, or put back

    // ---------- the display: bars or a wave, drawn only while something plays and the window is seen ----------
    let frame = 0, caps = [];
    const draw = () => {
        if (!frame && wires?.eye) frame = requestAnimationFrame(show);
    };
    const show = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight, pen = canvas.getContext('2d'), k = Math.min(devicePixelRatio, 2);
        frame = 0;
        if (!w || still.matches) return;
        if (canvas.width !== Math.round(w * k)) { canvas.width = w * k; canvas.height = h * k; }
        pen.setTransform(k, 0, 0, k, 0, 0);
        pen.clearRect(0, 0, w, h);
        pen.fillStyle = pen.strokeStyle = getComputedStyle(canvas).color;
        const { eye, ctx } = wires, data = new Uint8Array(eye.frequencyBinCount);
        const on = !audio.paused;   // the analyser keeps the last sound when it is stopped
        let moving = on;
        if (set.wave) {
            eye.getByteTimeDomainData(data);
            pen.lineWidth = 2;
            pen.beginPath();
            for (let x = 0; x <= w; x += 2) pen.lineTo(x, h / 2 + (on ? (data[Math.floor(x / w * (data.length - 1))] - 128) / 128 * h / 2 : 0));
            pen.stroke();
        } else {
            eye.getByteFrequencyData(data);
            const n = Math.max(8, Math.floor(w / 9)), top = data.length * 16000 / (ctx.sampleRate / 2);   // up to 16 kHz: above there is almost nothing to see
            for (let i = 0; i < n; i++) {
                const a = Math.floor(top ** (i / n)), b = Math.max(a + 1, Math.floor(top ** ((i + 1) / n))), v = on ? Math.max(...data.subarray(a, b)) / 255 * (h - 4) : 0;
                caps[i] = Math.max(v, (caps[i] || 0) - 0.7);   // the cap stays up and comes down slowly
                if (caps[i] > 0) moving = true;
                for (let y = 0; y < v; y += 4) pen.fillRect(i * w / n, h - y - 3, w / n - 2, 3);
                pen.fillRect(i * w / n, h - caps[i] - 3, w / n - 2, 2);
            }
        }
        if (moving) draw();
    };
    new ResizeObserver(() => { roll(); draw(); }).observe(canvas);   // seen again, or another size
    still.addEventListener('change', draw);

    // ---------- buttons and keys ----------
    const REPEAT = { '': T('Repeat: off', 'Ripeti: no'), all: T('Repeat: all the songs', 'Ripeti: tutte le canzoni'), one: T('Repeat: this song', 'Ripeti: questa canzone') };
    const dress = () => {
        const r = $('music-repeat');
        $('music-shuffle').setAttribute('aria-pressed', String(!!set.shuffle));
        r.setAttribute('aria-pressed', String(!!set.repeat)); r.classList.toggle('one', set.repeat === 'one'); r.setAttribute('aria-label', REPEAT[set.repeat]); r.title = REPEAT[set.repeat];
        save();
    };
    const pick = $('music-pick');
    for (const [id, run] of Object.entries({
        play: toggle, stop, prev: back, next: () => step(1),
        shuffle: () => { set.shuffle = !set.shuffle; heard = new Set(audio.paused ? [] : [cur]); dress(); },
        repeat: () => { set.repeat = { '': 'all', all: 'one', one: '' }[set.repeat]; dress(); },
        wave: () => { set.wave = !set.wave; save(); draw(); },
        open: () => { pick.value = ''; pick.click(); },
        mine: () => {
            const all = [], walk = (path) => { for (const n of names(path)) { const p = [...path, n], i = item(p); if (i.type === 'dir') walk(p); else if (isSound(i)) all.push(p); } };   // names() leaves the trash out
            walk(['~']);
            const fresh = all.filter((p) => !songs.some((t) => t.path && same(t.path, p)));
            add(fresh);
            if (!fresh.length) say(T('There are no other songs in File.', 'In File non ci sono altre canzoni.'));
        },
        clear: () => { songs = []; heard.clear(); release(); cur = null; say(''); paint(); save(); $('music-open').focus(); },
    })) $('music-' + id).addEventListener('click', run);
    pick.addEventListener('change', () => { const [t] = add([...pick.files]); if (t && audio.paused) play(t); });
    seek.addEventListener('input', () => { audio.currentTime = seek.value; });
    $('music-volume').value = set.volume;
    $('music-volume').addEventListener('input', (e) => { set.volume = +e.target.value; loud(); save(); });
    win.addEventListener('click', (e) => { if (e.target.closest('button')) say(''); }, true);   // what was said is about the last thing done
    win.tabIndex = -1;   // a click on its title leaves the keys here
    win.addEventListener('keydown', (e) => {
        const t = songs[[...list.children].indexOf(e.target.closest('li'))];
        if (e.key === 'Delete' && t) drop(t); else if (e.key === ' ' && !e.target.closest('button, a')) toggle(); else return;
        e.preventDefault();
    });

    dress(); paint(); measure();
    if (lost) say(lost === 1 ? T('1 song of the list is not in File any more.', '1 canzone della lista non è più in File.') : T(`${lost} songs of the list are not in File any more.`, `${lost} canzoni della lista non sono più in File.`));
})();
