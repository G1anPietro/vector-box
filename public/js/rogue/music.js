// js/rogue/music.js — the music of the Dungeon, written as it plays (WebAudio, no files): slow chords, a few bells with an echo, and a soft bass only while enemies are awake.
// Every sector has its own key and mode, lower and darker as you go down. Off until the player turns it on.
//   phrase(sector, fight, n)  the notes of the n-th half bar: [{ v: 'pad'|'bell'|'bass', at, len (beats), m (MIDI note), g (volume) }]; pure, the same every time
//   create(AudioContext)      a player: set({ on, vol 0-1, sector, fight }); it starts, fades out and sleeps by itself
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./rng.js'));
    else (root.Rogue = root.Rogue || {}).music = factory(root.Rogue.rng);
})(typeof self !== 'undefined' ? self : this, function (RNG) {
    'use strict';
    const DORIAN = [0, 2, 3, 5, 7, 9, 10], MINOR = [0, 2, 3, 5, 7, 8, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
    // one line per sector: key (MIDI), mode, the four chords (degrees of the mode), how open the sound is (Hz)
    const SECTORS = [
        [57, DORIAN, [0, 3, 0, 4], 1500], [55, MINOR, [0, 5, 2, 6], 1400], [57, MINOR, [0, 3, 5, 4], 1300], [52, DORIAN, [0, 6, 3, 0], 1250], [53, LYDIAN, [0, 1, 4, 0], 1300],
        [55, LYDIAN, [0, 4, 1, 5], 1500], [50, MINOR, [0, 5, 3, 4], 1000], [48, DORIAN, [0, 3, 6, 0], 950], [50, PHRYGIAN, [0, 1, 5, 0], 850], [45, PHRYGIAN, [0, 5, 1, 0], 800],
    ];
    const BPM = 66, BPM_FIGHT = 84, HALF = 2;                     // half a bar = 2 beats: the music follows a fight within a couple of seconds
    const sectorOf = (n) => SECTORS[Math.max(0, Math.min(SECTORS.length - 1, n | 0))];

    function phrase(sector, fight, n) {
        const [key, mode, chords] = sectorOf(sector), r = RNG.make(RNG.mix(sector * 977 + 13, n)), out = [];
        const note = (deg, oct) => { let m = key + mode[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct); while (m < 43) m += 12; return m; };   // nothing under 98 Hz: a phone cannot play it, headphones make it a hum
        const degree = chords[(n >> 2) % 4], chord = degree > 3 ? degree - 7 : degree, first = n % 4 === 0;      // a chord lasts two bars
        if (first) [0, 4, 9].forEach((d, i) => out.push({ v: 'pad', at: 0, len: 8, m: note(chord + d, -1), g: [0.16, 0.1, 0.075][i] }));
        // bells: notes of the chord, seldom a neighbour; often silence
        const tones = [0, 2, 4, 7], slots = fight ? [0, 0.5, 1, 1.5] : [0, 1, 1.5];
        for (const at of slots) {
            if (!RNG.chance(r, fight ? 0.5 : 0.36)) continue;
            const deg = chord + RNG.pick(r, tones) + (RNG.chance(r, 0.12) ? 1 : 0);
            out.push({ v: 'bell', at, len: 2.5, m: note(deg, 1), g: 0.05 + 0.04 * RNG.next(r) });
        }
        if (fight) for (const [at, d, g] of [[0, 0, 0.2], [0.75, 0, 0.12], [1.5, n % 2 ? 4 : 0, 0.15]]) out.push({ v: 'bass', at, len: 0.6, m: note(chord + d, -2), g });
        return out;
    }

    function create(Ctx) {
        let ctx = null, out = null, echo = null, tone = null, timer = 0, next = 0, n = 0, sleep = 0;
        const st = { on: false, vol: 0.4, sector: 0, fight: false };
        function build() {
            ctx = new Ctx();
            out = ctx.createGain(); out.gain.value = 0;
            tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1200; tone.Q.value = 0.3;
            const lim = ctx.createDynamicsCompressor(), fb = ctx.createGain(), wet = ctx.createGain();
            echo = ctx.createDelay(2); echo.delayTime.value = 0.68; fb.gain.value = 0.34; wet.gain.value = 0.4;
            echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(out);
            tone.connect(out); out.connect(lim); lim.connect(ctx.destination);
        }
        function play(e, t0, beat) {
            const t = t0 + e.at * beat, len = e.len * beat, f = 440 * Math.pow(2, (e.m - 69) / 12), g = ctx.createGain(), end = t + len + (e.v === 'pad' ? 2 : 0.1);
            const osc = (type, freq, cents, level) => {
                const o = ctx.createOscillator(), l = ctx.createGain();
                o.type = type; o.frequency.value = freq; o.detune.value = cents; l.gain.value = level;
                o.connect(l); l.connect(g); o.start(t); o.stop(end);
            };
            g.gain.setValueAtTime(0, t);
            if (e.v === 'pad') {                                  // comes in and leaves slowly, over the next chord
                g.gain.linearRampToValueAtTime(e.g, t + 1.8); g.gain.setValueAtTime(e.g, t + len - 0.6); g.gain.linearRampToValueAtTime(0, end);
                osc('triangle', f, -5, 0.6); osc('triangle', f, 5, 0.6); osc('sine', f * 2, 0, 0.12); g.connect(tone);
            } else if (e.v === 'bell') {
                g.gain.linearRampToValueAtTime(e.g, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
                osc('sine', f, 0, 1); osc('sine', f * 3, 0, 0.12); g.connect(out); g.connect(echo);
            } else {
                g.gain.linearRampToValueAtTime(e.g, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + len);
                osc('triangle', f, 0, 1); g.connect(tone);
            }
        }
        function fill() {                                         // writes the next half bars a second ahead
            if (next < ctx.currentTime) next = ctx.currentTime + 0.08;
            while (next < ctx.currentTime + 1) {
                const beat = 60 / (st.fight ? BPM_FIGHT : BPM);
                tone.frequency.setTargetAtTime(sectorOf(st.sector)[3], next, 1.5);
                for (const e of phrase(st.sector, st.fight, n++)) play(e, next, beat);
                next += HALF * beat;
            }
        }
        function set(o) {
            const key = st.sector;
            Object.assign(st, o);
            if (st.sector !== key) n = 0;                         // a new sector starts from its first chord
            if (st.on && !ctx) { try { build(); } catch (e) { st.on = false; return; } }
            if (!ctx) return;
            out.gain.setTargetAtTime(st.on ? st.vol * st.vol * 1.6 : 0, ctx.currentTime, st.on ? 0.5 : 0.12);
            if (st.on && !timer) { clearTimeout(sleep); ctx.resume().catch(() => {}); fill(); timer = setInterval(fill, 250); }
            else if (!st.on && timer) { clearInterval(timer); timer = 0; clearTimeout(sleep); sleep = setTimeout(() => ctx.suspend().catch(() => {}), 500); }
        }
        return { set, state: () => ({ ...st, playing: !!timer, audio: ctx ? ctx.state : 'none' }) };
    }
    return { phrase, create, SECTORS: SECTORS.length };
});
