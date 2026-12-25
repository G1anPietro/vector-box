// js/strumenti/timer.js — study timer: work and pause in turn (25 + 5, a long pause every 4), a sound at the end. The end is a clock time: a sleeping tab stays right.
(function () {
    'use strict';
    const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    /** What comes after a phase: the pause (long after every 4th round) or the next round. */
    const after = (phase, done, set) => (phase === 'work' ? (done % 4 === 0 ? ['long', set.pause * 3] : ['pause', set.pause]) : ['work', set.work]);
    const api = { clock, after };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-timer');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { work: 'Studio', pause: 'Pausa', long: 'Pausa lunga', start: 'Via', stop: 'Ferma', skip: 'Salta', reset: 'Da capo', mWork: 'Minuti di studio', mPause: 'Minuti di pausa', sound: 'Suono alla fine', done: 'Giri finiti', help: 'Dopo quattro giri la pausa è tre volte più lunga. Lascia aperta la pagina: il tempo resta giusto anche se cambi scheda.' }
        : { work: 'Study', pause: 'Break', long: 'Long break', start: 'Start', stop: 'Stop', skip: 'Skip', reset: 'Start over', mWork: 'Minutes of study', mPause: 'Minutes of break', sound: 'Sound at the end', done: 'Rounds done', help: 'After four rounds the break is three times as long. Keep the page open: the time stays right even in another tab.' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const num = (value, max) => el('input', { className: 'input', type: 'number', min: 1, max, value, inputMode: 'numeric' });
    const work = num(25, 180), pause = num(5, 60), sound = el('input', { type: 'checkbox', checked: true });
    const set = () => ({ work: Math.min(180, Math.max(1, +work.value || 25)), pause: Math.min(60, Math.max(1, +pause.value || 5)) });
    const name = el('p', { className: 'tm-name' }), face = el('p', { className: 'tm-face' }), bar = el('progress'), rounds = el('b', { textContent: '0' });
    face.setAttribute('role', 'timer'); name.setAttribute('role', 'status'); bar.setAttribute('aria-hidden', 'true');
    const title = document.title;
    let phase = 'work', left = 25 * 60000, whole = left, end = 0, done = 0, tick = 0, audio = null;
    function beep() {
        if (!sound.checked || !audio) return;
        [0, 0.3, 0.6].forEach((t, i) => { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + t; o.frequency.value = i === 2 ? 880 : 660; g.gain.setValueAtTime(0.2, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.25); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.26); });
    }
    const go = (p, min) => { phase = p; left = whole = min * 60000; if (end) end = Date.now() + left; };
    function paint() {
        const ms = end ? end - Date.now() : left;
        if (end && ms <= 0) { if (phase === 'work') done++; beep(); go(...after(phase, done, set())); paint(); return; }
        name.textContent = T[phase]; face.textContent = clock(ms); bar.max = whole; bar.value = whole - ms; rounds.textContent = done;
        root.dataset.phase = phase;
        main.textContent = end ? T.stop : T.start;
        document.title = end ? clock(ms) + ' ' + T[phase] : title;
    }
    const main = el('button', { type: 'button', className: 'btn tm-main', onclick: () => {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();   // a sound needs a tap first
        if (end) { left = end - Date.now(); end = 0; clearInterval(tick); } else { end = Date.now() + left; tick = setInterval(paint, 250); }
        paint();
    } });
    const skip = el('button', { type: 'button', className: 'btn ghost', textContent: T.skip, onclick: () => { if (phase === 'work') done++; go(...after(phase, done, set())); paint(); } });
    const reset = el('button', { type: 'button', className: 'btn ghost', textContent: T.reset, onclick: () => { clearInterval(tick); end = 0; done = 0; go('work', set().work); paint(); } });
    for (const [x, p] of [[work, 'work'], [pause, 'pause']]) x.addEventListener('change', () => { x.value = set()[p]; if (!end && phase === p && left === whole) { go(p, set()[p]); paint(); } });
    const field = (label, input) => el('label', { className: 'md-field' }, [el('span', { textContent: label }), input]);
    root.append(el('div', { className: 'tm-box' }, [name, face, bar, el('p', {}, [el('span', { textContent: T.done }), ' ', rounds])]), el('div', { className: 'tm-btns' }, [main, skip, reset]),
        el('div', { className: 'md-row' }, [field(T.mWork, work), field(T.mPause, pause)]), el('label', { className: 'tm-sound' }, [sound, ' ', el('span', { textContent: T.sound })]), el('p', { className: 'hint', textContent: T.help }));
    paint();
})();
