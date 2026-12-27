// public/js/os-ritmo.js — Beat, a window of desktop.php: eight sounds on sixteen steps, four parts (A-D) put in a line to make a song.
// The sounds are made here with numbers, no file is loaded. A rhythm is a small text in File (JSON, name ending in .beat: js/os-file.js opens it here); the song is exported as a WAV for Music.
// song = {v, bpm, swing (0-100: 100 is a triplet), vol [8 × 0-100], mute [8], parts {A: [8 rows of 16 digits], …}, line 'AAB'}. A digit is 0 = nothing, 1 = on; for bass and melody it is the note, 1-8.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { at, ask, tell, save, same, did, isBeat, size, el, T, TRASH, item, askPlace, askFile, toMusic } = window.vbFiles;
    const win = $('win-beat'), body = win.querySelector('.os-beat'), grid = $('beat-grid');
    const ROWS = [T('Kick drum', 'Cassa'), T('Snare', 'Rullante'), T('Closed hi-hat', 'Charleston chiuso'), T('Open hi-hat', 'Charleston aperto'), T('Clap', 'Battimani'), T('Tom', 'Tom'), T('Bass', 'Basso'), T('Melody', 'Melodia')];
    const BASS = 6, STEPS = 16, PARTS = ['A', 'B', 'C', 'D'], LONGEST = 32, EMPTY = '0'.repeat(STEPS);   // from BASS on a row has notes

    // ---------- the rhythms to start from ----------
    const START = {
        Rock: [112, 0, 'AAAB', {
            A: '1000000010100000 0000100000001000 1010101010101010 0000000000000000 0000000000000000 0000000000000000 1010101010104050 0000000060504000',
            B: '1000000010000000 0000100000001010 1010101000000000 0000000010000000 0000000000000000 0000000000110101 3030303044404040 6060704050000000' }],
        Dance: [124, 0, 'AABB', {
            A: '1000100010001000 0000000000000000 1001100110011001 0010001000100010 0000100000001000 0000000000000000 0010001000100050 6004007004006005',
            B: '1000100010001000 0000000000000011 1001100110011001 0010001000100010 0000100000001000 0000000000000000 0030003000400040 7005008005007006' }],
        'Hip hop': [88, 55, 'AAAB', {
            A: '1000000100100000 0000100000001000 1010101010101011 0000000000000000 0000000000000000 0000000000000000 1000000100300000 0000504000003000',
            B: '1000000100100010 0000100000001000 1010101010101000 0000000000000010 0000000000000000 0000000000000000 4000000400500000 0000605000004030' }],
        Reggaeton: [94, 0, 'AABA', {
            A: '1000100010001000 0001001000010010 1010101010101010 0000000000000000 0000000000000000 0000000000000000 1001001030030030 5006004000300400',
            B: '1000100010001000 0001001000010010 1010101010101000 0000000000000010 0000000000000000 0000000000001011 4004004050050050 7006005000400500' }],
        Trap: [140, 0, 'AABB', {
            A: '1000000000100000 0000000000000000 1010101010111010 0000000000000000 0000000010000000 0000000000000000 1000000000300000 6000500040003000',
            B: '1000001000100000 0000000000000000 1011101010101110 0000000000000001 0000000010000000 0000000000000000 1000001000400000 6000700050004000' }],
    };
    const make = ([bpm, swing, line, parts]) => ({ v: 1, bpm, swing, vol: ROWS.map(() => 80), mute: ROWS.map(() => false), line, parts: Object.fromEntries(PARTS.map((p) => [p, parts[p]?.split(' ') || ROWS.map(() => EMPTY)])) });
    /** The song written in a file, or null: it may come from anybody, so only what we know is taken. */
    const read = (text) => {
        try {
            const s = JSON.parse(text), num = (n, a, b) => { if (!Number.isFinite(n)) throw new Error('number'); return Math.min(b, Math.max(a, Math.round(n))); };
            const good = /^[A-D]{1,32}$/.test(s.line) && PARTS.every((p) => s.parts[p].length === ROWS.length && s.parts[p].every((r) => /^[0-8]{16}$/.test(r)));
            return good ? { v: 1, bpm: num(s.bpm, 60, 180), swing: num(s.swing, 0, 100), vol: ROWS.map((x, r) => num(s.vol[r], 0, 100)), mute: ROWS.map((x, r) => !!s.mute[r]), line: s.line, parts: Object.fromEntries(PARTS.map((p) => [p, [...s.parts[p]]])) } : null;
        } catch { return null; }
    };

    // ---------- the sounds: one short AudioBuffer for each, made the first time it is needed ----------
    const RATE = 44100, TAIL = 0.8, made = {};
    /** Every note of A minor pentatonic goes with all the others. */
    const pitch = (low, n) => low * 2 ** ([0, 3, 5, 7, 10, 12, 15, 17][n - 1] / 12);
    /** Keeps what is above hz (or, with `band`, only what is around it): the usual two-pole filter. */
    const filter = (x, hz, q = 0.7, band = false) => {
        const w = 2 * Math.PI * hz / RATE, k = Math.sin(w) / (2 * q), c = Math.cos(w), b0 = band ? k : (1 + c) / 2, b1 = band ? 0 : -(1 + c), b2 = band ? -k : (1 + c) / 2;
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        return x.map((v) => { const y = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - k) * y2) / (1 + k); x2 = x1; x1 = v; y2 = y1; y1 = y; return y; });
    };
    const noise = (n) => { let s = 1; return Float32Array.from({ length: n }, () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1); };   // always the same
    const TAU = 2 * Math.PI, fall = (t, speed) => Math.exp(-t * speed);
    /** A drum skin: a sine that starts higher and comes down to hz. */
    const skin = (t, hz, more, speed) => Math.sin(TAU * (hz * t + more * (1 - fall(t, speed)) / speed));
    const metal = (length, speed) => { const x = filter(noise(length * RATE).map((v, i) => v * 0.6 + [205, 304, 370, 523, 540, 800].reduce((a, f) => a + Math.sign(Math.sin(TAU * f * 1.6 * i / RATE)), 0) / 9), 7000); return (t, i) => x[i] * fall(t, speed); };
    const SOUNDS = [   // [seconds, loudest point, what makes it]
        [0.45, 0.9, () => (t) => Math.tanh(1.8 * skin(t, 50, 170, 34) * fall(t, 7))],
        [0.25, 0.6, (length) => { const x = filter(noise(length * RATE), 1400); return (t, i) => x[i] * fall(t, 17) + 0.55 * skin(t, 185, 60, 40) * fall(t, 24); }],
        [0.09, 0.28, (length) => metal(length, 55)],
        [0.5, 0.3, (length) => metal(length, 7)],
        [0.25, 0.5, (length) => { const x = filter(noise(length * RATE), 1200, 1.2, true); return (t, i) => x[i] * (t < 0.024 ? fall(t % 0.012, 180) : fall(t - 0.024, 20)); }],
        [0.4, 0.65, () => (t) => skin(t, 105, 75, 18) * fall(t, 8)],
        [0.5, 0.55, (length, n) => { const f = pitch(55, n); return (t) => { let y = 0; for (let k = 1; k < 13; k++) y += Math.sin(TAU * f * k * t) / k * fall(t, 1.5 + k * 1.3); return y; }; }],
        [0.7, 0.4, (length, n) => { const f = pitch(440, n); return (t) => Math.sin(TAU * f * t) * fall(t, 5) + 0.35 * Math.sin(TAU * 2 * f * t) * fall(t, 9) + 0.2 * Math.sin(TAU * 4 * f * t) * fall(t, 25); }],
    ];
    const sound = (r, n) => made[r + ':' + n] ??= (() => {
        const [length, loud, how] = SOUNDS[r], wave = how(length, n), x = new Float32Array(Math.round(length * RATE)), out = new AudioBuffer({ length: x.length, sampleRate: RATE });
        for (let i = 0; i < x.length; i++) { const t = i / RATE; x[i] = wave(t, i) * Math.min(1, t / 0.001, (length - t) / 0.02); }   // from nothing and to nothing, or it clicks
        const top = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
        out.copyToChannel(x.map((v) => v / top * loud), 0);
        return out;
    })();

    // ---------- the mixer, the same for the loudspeakers and for the WAV ----------
    const SOFT = Float32Array.from({ length: 4097 }, (x, i) => Math.tanh(i / 512 - 4));   // from -4 to 4: many sounds together are pressed, never cut
    const mixer = (ctx) => {
        const press = ctx.createWaveShaper(), sum = ctx.createGain(), rows = ROWS.map(() => { const g = ctx.createGain(); g.connect(sum); return g; });
        press.curve = SOFT; sum.gain.value = 0.25; sum.connect(press).connect(ctx.destination);
        return level({ ctx, sum, press, rows, ringing: {} });
    };
    const level = (mix) => { mix?.rows.forEach((g, r) => { g.gain.value = song.mute[r] ? 0 : (song.vol[r] / 100) ** 2; }); return mix; };
    const CHOKE = { 2: 'hat', 3: 'hat', 6: 'bass' };   // a new one stops the one before: the two hats are one thing, and a bass plays one note at a time
    const hit = (mix, r, n, t) => {
        const src = mix.ctx.createBufferSource(), group = CHOKE[r];
        src.buffer = sound(r, r < BASS ? 1 : n);
        if (group) {
            const out = mix.ctx.createGain();
            mix.ringing[group]?.gain.setTargetAtTime(0, t, 0.006);
            mix.ringing[group] = out;
            src.connect(out).connect(mix.rows[r]);
        } else src.connect(mix.rows[r]);
        src.start(t);
    };
    const beat = () => 15 / song.bpm;   // seconds of one step
    /** Every sound of one step, t = when it would be without swing. Returns when it is. */
    const strike = (mix, part, s, t) => {
        if (s % 2) t += beat() * song.swing / 300;
        song.parts[part].forEach((row, r) => { if (+row[s]) hit(mix, r, +row[s], t); });
        return t;
    };

    // ---------- the song and its undo: every state is its own text ----------
    let song = make(START.Rock), last = '', saved = '', past = [], future = [];
    let file = null, was = '';   // where it is saved (null: nowhere yet), what was in the file
    let shown = 'A', whole = false, note = 5, cur = [0, 0];   // the part on the grid, whether the whole song plays, the note for a new cell, the cell the keys are on
    const dirty = () => last !== saved;
    const load = (path, s, text = '') => { song = s; file = path; was = text; last = saved = JSON.stringify(s); past = []; future = []; shown = s.line[0]; bar = 0; say(); level(mix); paint(); };
    /** Something is finished: one step to undo. */
    const done = () => { const now = JSON.stringify(song); if (now !== last) { past = [...past.slice(-199), last]; future = []; last = now; } paint(); };
    const step = (back, ahead) => { if (!back.length) return; ahead.push(last); last = back.pop(); song = JSON.parse(last); level(mix); paint(); };
    const undo = () => step(past, future), redo = () => step(future, past);

    // ---------- playing: the sounds are given to the audio clock a little before their time, and the lights follow that clock ----------
    let ctx = null, mix = null, timer = 0, rest = 0, now = 0, bar = 0, when = 0, seen = [], lit = null, frame = 0;   // now, bar, when: the next step to give, its time; seen: the steps given and not shown yet
    const wake = () => {
        if (!ctx) {
            ctx = new AudioContext({ sampleRate: RATE });
            if (navigator.audioSession) navigator.audioSession.type = 'playback';   // Safari: it sounds with the phone on silent too
        }
        clearTimeout(rest);
        if (!timer) rest = setTimeout(() => ctx.suspend(), 1500);   // a sound card left on uses the battery
        ctx.resume();
        return mix ??= mixer(ctx);
    };
    const feed = () => {
        if (when < ctx.currentTime) when = ctx.currentTime + 0.05;   // the browser was busy: it goes on from here, not all at once
        while (when < ctx.currentTime + (document.hidden ? 1.6 : 0.12)) {   // behind another page the timers are slow
            const place = bar % song.line.length, part = whole ? song.line[place] : shown;
            seen.push({ t: strike(mix, part, now, when), s: now, part, place });
            when += beat();
            now = (now + 1) % STEPS;
            if (!now) bar++;
        }
        seen = seen.slice(-64);
    };
    const play = () => {
        timer = setInterval(feed, 25);
        wake();
        now = bar = 0; seen = []; when = ctx.currentTime + 0.06;
        feed(); look(); dress();
    };
    const stop = () => {
        if (!timer) return;
        const old = mix;
        clearInterval(timer);
        timer = 0; mix = null; seen = [];
        old.sum.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
        setTimeout(() => old.press.disconnect(), 150);
        rest = setTimeout(() => ctx.suspend(), 300);
        light(null); dress();
    };
    const toggle = () => { if (timer) stop(); else play(); };
    const look = () => { if (!frame) frame = requestAnimationFrame(show); };
    const show = () => {
        frame = 0;
        if (!timer || !grid.offsetParent) return;   // put away: nothing to light
        const t = ctx.currentTime - (ctx.outputLatency || 0);   // what is heard now left a moment ago
        while (seen[1]?.t <= t) seen.shift();
        if (seen[0]?.t <= t && seen[0] !== lit) light(seen[0]);
        look();
    };
    const light = (x) => {
        lit = x;
        for (const e of body.querySelectorAll('.now')) e.classList.remove('now');
        if (!x) return;
        ruler[x.s].classList.add('now');
        $('beat-see').children[x.s >> 3].classList.add('now');
        if (x.part === shown) for (const row of cells) row[x.s].classList.add('now');
        if (whole) { win.querySelector(`[data-part="${x.part}"]`).classList.add('now'); chips.children[x.place]?.classList.add('now'); }
    };
    document.addEventListener('visibilitychange', () => { if (timer) feed(); });
    new ResizeObserver(look).observe(grid);   // seen again

    // ---------- the grid ----------
    const ruler = [], cells = ROWS.map(() => []), heads = [], chips = $('beat-line');
    const line = el('div', 'beat-row beat-ruler', el('i', 'beat-name'), el('i', 'beat-vol'));
    line.setAttribute('aria-hidden', 'true');
    for (let s = 0; s < STEPS; s++) line.append(ruler[s] = el('i', 'cell', s % 4 ? '' : String(s / 4 + 1)));
    grid.append(line, ...ROWS.map((name, r) => {
        const b = el('button', 'beat-name', name), v = el('input', 'beat-vol'), row = el('div', 'beat-row', b, v);
        row.setAttribute('role', 'group'); row.setAttribute('aria-label', name);
        b.type = 'button'; b.title = T('Silence it, or let it play', 'Azzittisci, o fai suonare');
        b.addEventListener('click', () => { song.mute[r] = !song.mute[r]; level(mix); done(); });
        v.type = 'range'; v.min = 0; v.max = 100; v.setAttribute('aria-label', `${name}: ${T('volume', 'volume')}`);
        v.addEventListener('input', () => { song.vol[r] = +v.value; level(mix); });
        v.addEventListener('change', done);
        heads.push([b, v]);
        for (let s = 0; s < STEPS; s++) {
            const c = el('button', 'cell' + (r < BASS ? '' : ' note'));
            c.type = 'button'; c.tabIndex = -1; c.vbAt = [r, s];
            row.append(cells[r][s] = c);
        }
        return row;
    }));
    for (const e of grid.querySelectorAll('.beat-row')) [...e.querySelectorAll('.cell')].forEach((c, s) => { c.classList.toggle('late', s > 7); c.classList.toggle('one', s % 4 === 0); c.classList.toggle('dim', (s >> 2) % 2 === 1); });

    const digit = (r, s) => +song.parts[shown][r][s];
    const paintCell = (r, s) => {
        const c = cells[r][s], n = digit(r, s), label = `${ROWS[r]}, ${T('step', 'passo')} ${s + 1}` + (r >= BASS && n ? `, ${T('note', 'nota')} ${n}` : '');
        c.setAttribute('aria-pressed', String(!!n));
        if (c.vbLabel !== label) { c.vbLabel = label; c.setAttribute('aria-label', label); }   // vbLabel: the attribute may be in another language
        c.style.setProperty('--n', n);
    };
    const set = (r, s, n) => { const row = song.parts[shown][r]; song.parts[shown][r] = row.slice(0, s) + n + row.slice(s + 1); paintCell(r, s); };
    /** Turns a cell on or off, and lets it be heard when nothing plays. */
    const flip = (r, s, on = !digit(r, s)) => { set(r, s, !on ? 0 : r < BASS ? 1 : note); if (on && !timer) hit(wake(), r, digit(r, s), ctx.currentTime + 0.01); };
    const stand = (r, s) => { cells[cur[0]][cur[1]].tabIndex = -1; cur = [r, s]; cells[r][s].tabIndex = 0; if (r >= BASS && digit(r, s)) note = digit(r, s); paintNotes(); };
    const tune = (n) => { const [r, s] = cur; note = n; if (r >= BASS && digit(r, s)) { flip(r, s, true); done(); } else paintNotes(); };
    const notes = Array.from({ length: 8 }, (x, i) => { const b = el('button', '', String(i + 1)); b.type = 'button'; b.setAttribute('aria-label', `${T('Note', 'Nota')} ${i + 1}`); b.addEventListener('click', () => tune(i + 1)); return b; });
    $('beat-notes').append(...notes);
    const paintNotes = () => notes.forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === note)));

    const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    const barFrames = () => Math.round(STEPS * beat() * RATE), frames = () => song.line.length * barFrames() + TAIL * RATE;   // whole numbers: TAIL * RATE is one too
    const dress = () => {
        const label = timer ? T('Stop the rhythm', 'Ferma il ritmo') : T('Play the rhythm', 'Suona il ritmo'), b = $('beat-play');
        body.classList.toggle('on', !!timer);
        b.setAttribute('aria-label', label); b.title = `${label} (${T('space bar', 'barra spaziatrice')})`;
    };
    const paint = () => {
        ROWS.forEach((x, r) => {
            for (let s = 0; s < STEPS; s++) paintCell(r, s);
            heads[r][0].setAttribute('aria-pressed', String(!song.mute[r])); heads[r][1].value = song.vol[r];
        });
        for (const b of win.querySelectorAll('[data-part]')) { const p = b.dataset.part; b.setAttribute('aria-pressed', String(p === shown)); b.classList.toggle('some', song.parts[p].some((r) => r !== EMPTY)); }
        $('beat-bpm').value = $('beat-bpm-out').value = song.bpm; $('beat-swing').value = song.swing; $('beat-swing-out').value = song.swing + '%';
        const focus = [...chips.children].indexOf(document.activeElement);
        chips.replaceChildren(...[...song.line].map((p, i) => {
            const letter = el('span', '', p), b = el('button', '', letter), label = `${T('Take away part', 'Togli la parte')} ${p}, ${T('place', 'posto')} ${i + 1}`;
            b.type = 'button'; letter.translate = false; b.title = label; b.setAttribute('aria-label', label); b.disabled = song.line.length === 1;
            b.addEventListener('click', () => { song.line = song.line.slice(0, i) + song.line.slice(i + 1); done(); });
            return b;
        }));
        if (focus >= 0) (chips.children[Math.min(focus, song.line.length - 1)].disabled ? $('beat-add') : chips.children[Math.min(focus, song.line.length - 1)]).focus({ preventScroll: true });
        $('beat-add').disabled = song.line.length === LONGEST;
        $('beat-undo').disabled = !past.length; $('beat-redo').disabled = !future.length;
        $('beat-name').translate = !file;   // a name written by the visitor, or our words
        $('beat-name').textContent = file ? file.slice(1).join('/') : T('Not saved yet', 'Non ancora salvato');
        $('beat-state').textContent = '· ' + (dirty() ? T('changed', 'modificato') : file ? T('only in this browser', 'solo in questo browser') : T('a rhythm to start from', 'un ritmo da cui partire'));
        $('beat-long').textContent = `${T('Song', 'Canzone')}: ${clock(frames() / RATE)} · WAV ${size({ size: 44 + frames() * 2, blob: '-' })}`;
        paintNotes(); dress();
        if (lit) light(lit);
    };

    // with the finger or the mouse: the first cell decides if the hand turns on or off
    let hand = null, up = -1000;   // hand: { id, on }; up: when it left the grid
    const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#beat-grid button.cell');
    grid.addEventListener('pointerdown', (e) => {
        const c = e.target.closest('button.cell');
        if (!c || e.button || hand) return;
        const [r, s] = c.vbAt;
        hand = { id: e.pointerId, on: !digit(r, s) };
        grid.setPointerCapture(e.pointerId);
        flip(r, s); stand(r, s);
        c.focus({ preventScroll: true });
        e.preventDefault();
    });
    grid.addEventListener('pointermove', (e) => {
        if (e.pointerId !== hand?.id) return;
        const all = e.getCoalescedEvents?.() || [];
        for (const p of all.length ? all : [e]) { const c = under(p); if (c && !!digit(...c.vbAt) !== hand.on) { const [r, s] = c.vbAt; set(r, s, !hand.on ? 0 : r < BASS ? 1 : note); } }
    });
    grid.addEventListener('lostpointercapture', (e) => { if (e.pointerId === hand?.id) { hand = null; up = e.timeStamp; done(); } });
    grid.addEventListener('click', (e) => {   // from the keyboard or from a screen reader; the click that follows a finger was already done
        const c = e.target.closest('button.cell');
        if (!c || (e.detail && e.timeStamp - up < 500)) return;
        flip(...c.vbAt); stand(...c.vbAt); done();
    });
    grid.addEventListener('focusin', (e) => { if (e.target.vbAt) stand(...e.target.vbAt); });

    // ---------- the file ----------
    const store = async (path) => {
        const d = at(path.slice(0, -1)), old = item(path), text = JSON.stringify(song);
        if (!d) return false;
        d[path.at(-1)] = { ...old, type: 'file', content: text, t: Date.now() };
        if (!old) did([[null, path]]);
        file = path; was = saved = last = text;
        if (!save()) { saved = ''; paint(); return false; }
        paint();
        return true;
    };
    const saveAs = async () => { const path = await askPlace(file, T('rhythm.beat', 'ritmo.beat'), (n) => (!n || isBeat(n) ? n : n + '.beat')); return path ? store(path) : false; };
    /** True: the rhythm is safe. */
    const keep = async () => {
        const i = item(file);
        if (!i || i.blob || i.type !== 'file') return saveAs();
        if (!dirty()) return true;
        if (i.content !== was && !await ask(T('Somebody else changed this file in the meantime. Save over it?', 'Nel frattempo questo file è stato cambiato altrove. Ci salvi sopra?'), { what: file.at(-1), ok: T('Save', 'Salva') })) return false;
        return store(file);
    };
    /** Before the rhythm goes away. True: it may. */
    const leave = async () => {
        if (!dirty()) return true;
        const a = await ask(T('Save the changes?', 'Salvi le modifiche?'), { what: file?.at(-1) || '', ok: T('Save', 'Salva'), other: T('Do not save', 'Non salvare') });
        if (a === 'other') { saved = last; return true; }
        return a ? keep() : false;
    };
    window.vbBeat = async (path) => {
        if (!(file && same(path, file))) {
            const text = item(path).content, s = read(text);
            if (!s) { tell(T('This file is not a rhythm, or it is damaged.', 'Questo file non è un ritmo, o è rovinato.'), path.at(-1)); return; }
            if (!await leave()) return;
            load(path, s, text);
        }
        window.openWindow('win-beat');
        cells[cur[0]][cur[1]].focus({ preventScroll: true });
    };
    win.vbClose = () => {
        stop();
        if (!dirty()) { load(null, make(START.Rock)); return true; }
        leave().then((yes) => { if (yes) window.closeWindow('win-beat'); else window.openWindow('win-beat'); });   // on a phone "back" has already covered it: it returns
        return false;
    };
    addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
    addEventListener('vb-moved', ({ detail: { from, to } }) => { if (file && same(file.slice(0, from.length), from) && to[1] !== TRASH[1]) { file = [...to, ...file.slice(from.length)]; paint(); } });
    addEventListener('vb-files', () => {   // changed or deleted somewhere else: what is here and not saved stays
        if (!file) return;
        const i = item(file), s = i?.type === 'file' && (i.content === was ? song : read(i.content));
        if (s) { if (!dirty() && s !== song) load(file, s, i.content); } else if (dirty()) { file = null; paint(); } else load(null, song);
    });

    // ---------- the song as a WAV, in ~/Music ----------
    const wav = async () => {
        // one bar at a time, with the one before it that may still ring, and the same two only once: a long song in one piece takes a browser more than a minute
        const long = barFrames(), pcm = new Int16Array(frames()), bytes = pcm.length * 2, ready = {};
        const two = async (before, part) => {
            const off = new OfflineAudioContext(1, long + (part ? long : TAIL * RATE), RATE), out = mixer(off);
            [before, part].forEach((p, b) => { for (let s = 0; p && s < STEPS; s++) strike(out, p, s, b * long / RATE + s * beat()); });
            return Int16Array.from((await off.startRendering()).getChannelData(0).subarray(long), (v) => Math.round(v * 32767));
        };
        const bars = Array.from({ length: song.line.length + 1 }, (x, b) => { const pair = [song.line[b - 1] || '', song.line[b] || '']; return ready[pair] ??= two(...pair); });   // all started now: the song may change in the meantime
        (await Promise.all(bars)).forEach((x, b) => pcm.set(x, b * long));
        return new Blob([new Uint32Array([0x46464952, 36 + bytes, 0x45564157, 0x20746d66, 16, 0x10001, RATE, RATE * 2, 0x100002, 0x61746164, bytes]), pcm], { type: 'audio/wav' });   // RIFF, WAVE, fmt: one channel, 16 bits; data
    };
    let out = null;   // the last song exported
    const say = (text = '') => { $('beat-note').textContent = text; $('beat-music').hidden = !text; };
    const exportSong = async () => {
        if (![...song.line].some((p) => song.parts[p].some((r) => r !== EMPTY))) { tell(T('The song is empty: turn on some cells first.', 'La canzone è vuota: prima accendi qualche casella.')); return; }
        const b = $('beat-export');
        b.disabled = true; say();
        try {
            const blob = await wav(), path = await toMusic(new File([blob], (file?.at(-1) || T('rhythm', 'ritmo')).replace(/\.beat$/i, '') + '.wav', { type: 'audio/wav' }));
            if (path) { out = path; say(`${T('Saved in File', 'Salvata in File')}: ${path.slice(1).join('/')}, ${size(item(path))}`); }
        } catch (e) { console.warn(e); tell(T('The song could not be exported.', 'Non sono riuscito a esportare la canzone.')); }
        b.disabled = false;
        (out && !$('beat-music').hidden ? $('beat-music') : b).focus();
    };

    // ---------- buttons and keys ----------
    const choose = async () => { const p = await askFile(T('Which rhythm?', 'Quale ritmo?'), (i, path) => isBeat(path.at(-1)) && !i.blob, file); if (p) window.vbBeat(p); };
    const fresh = async () => {
        if (!await leave()) return;
        const a = await ask(T('Which rhythm do you start from?', 'Da quale ritmo parti?'), { list: Object.keys(START).map((n) => [n, n]), chosen: 'Rock', ok: T('Choose', 'Scegli'), other: T('From nothing', 'Da zero') });
        if (a) load(null, make(START[a] || [110, 0, 'A', {}]));
    };
    const see = (v) => { grid.dataset.see = v; for (const b of $('beat-see').children) b.setAttribute('aria-pressed', String(b.dataset.see === v)); };
    const go = (part) => { shown = part; paint(); };
    const run = {
        new: fresh, open: choose, save: keep, as: saveAs, undo, redo, export: exportSong, play: toggle,
        music: () => { stop(); if (item(out)) window.vbMusic(out); else say(); },
        whole: () => { whole = !whole; bar = 0; $('beat-whole').setAttribute('aria-pressed', String(whole)); },
        copy: () => { const to = PARTS[(PARTS.indexOf(shown) + 1) % 4]; song.parts[to] = [...song.parts[shown]]; go(to); done(); },
        clear: () => { song.parts[shown] = ROWS.map(() => EMPTY); done(); },
        add: () => { song.line += shown; done(); chips.scrollLeft = 1e5; },
    };
    for (const [id, what] of Object.entries(run)) $('beat-' + id).addEventListener('click', () => what());
    for (const b of win.querySelectorAll('[data-part]')) b.addEventListener('click', () => go(b.dataset.part));
    for (const b of $('beat-see').children) b.addEventListener('click', () => { see(b.dataset.see); if (b.dataset.see !== 'vol') stand(cur[0], cur[1] % 8 + b.dataset.see * 8); });
    for (const id of ['bpm', 'swing']) {
        $('beat-' + id).addEventListener('input', (e) => { song[id] = +e.target.value; $(`beat-${id}-out`).value = song[id] + (id === 'swing' ? '%' : ''); });
        $('beat-' + id).addEventListener('change', done);
    }
    win.tabIndex = -1;   // a click on its title leaves the keys here
    let tabbed = false, spaced = false;   // a button reached with Tab keeps its own space bar; after a click of the mouse the space bar plays
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') tabbed = true; }, true);
    document.addEventListener('pointerdown', () => { tabbed = false; }, true);
    win.addEventListener('keydown', (e) => {
        const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase(), c = e.target.vbAt;
        const what = ctrl ? { z: e.shiftKey ? redo : undo, y: redo, s: e.shiftKey ? saveAs : keep, o: choose }[ctrl] : e.key === ' ' && (c || !tabbed || !e.target.closest('button')) ? toggle : null;
        if (e.key === ' ') spaced = !!what;
        if (what) { e.preventDefault(); if (!e.repeat) what(); return; }
        const by = !ctrl && c && { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
        if (by) {
            const r = Math.min(ROWS.length - 1, Math.max(0, c[0] + by[0])), s = Math.min(STEPS - 1, Math.max(0, c[1] + by[1]));
            e.preventDefault();
            if (grid.dataset.see !== 'vol') see(String(s >> 3));
            cells[r][s].focus({ preventScroll: false });
        } else if (!ctrl && c?.[0] >= BASS && /^[1-8]$/.test(e.key)) tune(+e.key);
    });
    win.addEventListener('keyup', (e) => { if (e.key === ' ' && spaced) e.preventDefault(); });   // Firefox presses the button here

    see('0'); stand(0, 0); load(null, song);
})();
