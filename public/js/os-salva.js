// public/js/os-salva.js — the screen saver of desktop.php: pipes, stars, the logo that bounces, letters that fall, a clock, black, and one to be found (js/os-obiettivi.js). Appearance chooses which and when
// (vb_os_saver = {kind, min}, min 0 = never); on at the start, never on a phone. What wakes it does nothing else: the key, the click or the wheel is eaten here until it is over, so this file is loaded before
// the others that listen to the keys. With reduced motion only the clock, still, or black. Everything is drawn a few times a second, and nothing while the page is hidden.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { el } = window.vbFiles, KEY = 'vb_os_saver', PHONE = matchMedia('(max-width: 768px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
    const lang = window.VBLang?.ui || document.documentElement.lang, any = (all) => all[Math.floor(Math.random() * all.length)], pickKind = $('saver-kind'), pickMin = $('saver-min');
    const INKS = [['#0d2a66', '#2f6fe0', '#b9d4ff'], ['#7a4a00', '#f2b632', '#fff0c2'], ['#6b1d0d', '#d9532c', '#ffc9b0'], ['#0c4a34', '#2f9e6b', '#c4f2da'], ['#77706a', '#eee6da', '#ffffff']];   // dark, plain, light: the glazes of a tile

    // ---------- the drawings: (box, every). every(times a second, fn) stops by itself ----------
    const sheet = (box, sharp) => {
        const c = el('canvas'), k = sharp && devicePixelRatio > 1 ? 2 : 1, g = c.getContext('2d', { alpha: false }), w = innerWidth, h = innerHeight;
        c.width = w * k; c.height = h * k;
        g.scale(k, k);
        box.append(c);
        return [g, w, h, c];
    };
    const KINDS = {
        pipes(box, every) {
            const [g, w, h, c] = sheet(box, true), CELL = 48, DEEP = 10, FAR = 640, R = 10, WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
            let all = [], taken = new Set(), live = [], born = 0, rest = 0;
            const at = ([x, y, z]) => { const k = FAR / (FAR + z * CELL); return [w / 2 + x * CELL * k, h / 2 + y * CELL * k, k]; };
            const free = (p) => { const [x, y] = at(p); return p[2] >= 0 && p[2] < DEEP && x > 0 && x < w && y > 0 && y < h && !taken.has(p.join()); };
            /** Something new: only its rectangle is drawn again, with what is there from the far to the near. */
            const add = (z, x0, y0, x1, y1, draw) => {
                const me = { z, x0: Math.floor(x0) - 1, y0: Math.floor(y0) - 1, x1: Math.ceil(x1) + 1, y1: Math.ceil(y1) + 1, draw };
                all.push(me);
                g.save();
                g.beginPath(); g.rect(me.x0, me.y0, me.x1 - me.x0, me.y1 - me.y0); g.clip();
                g.fillStyle = '#000'; g.fillRect(me.x0, me.y0, me.x1 - me.x0, me.y1 - me.y0);
                for (const i of all.filter((o) => o.x0 < me.x1 && o.x1 > me.x0 && o.y0 < me.y1 && o.y1 > me.y0).sort((a, b) => b.z - a.z)) i.draw();
                g.restore();
            };
            const ball = (p, [dark, ink, light]) => {
                const [x, y, k] = at(p), r = R * 1.45 * k, s = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
                s.addColorStop(0, light); s.addColorStop(0.45, ink); s.addColorStop(1, dark);
                add(p[2] - 0.01, x - r, y - r, x + r, y + r, () => { g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
            };
            const tube = (a, b, [dark, ink, light]) => {
                let [x1, y1, k1] = at(a), [x2, y2, k2] = at(b);
                const long = Math.hypot(x2 - x1, y2 - y1), ex = (x2 - x1) / long / 2, ey = (y2 - y1) / long / 2;
                if (long < 1) return;   // it goes straight away from the eye: its ends hide it
                x1 -= ex; y1 -= ey; x2 += ex; y2 += ey;   // half a pixel longer: no line where two pieces meet
                let nx = (y1 - y2) / long, ny = (x2 - x1) / long;
                if (nx + ny > 0) { nx = -nx; ny = -ny; }   // the light comes from the top left
                const r1 = R * k1, r2 = R * k2, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, r = (r1 + r2) / 2, s = g.createLinearGradient(mx + nx * r, my + ny * r, mx - nx * r, my - ny * r);
                s.addColorStop(0, ink); s.addColorStop(0.28, light); s.addColorStop(0.55, ink); s.addColorStop(1, dark);
                add((a[2] + b[2]) / 2, Math.min(x1, x2) - r1 - r2, Math.min(y1, y2) - r1 - r2, Math.max(x1, x2) + r1 + r2, Math.max(y1, y2) + r1 + r2, () => {
                    g.fillStyle = s; g.beginPath(); g.moveTo(x1 + nx * r1, y1 + ny * r1); g.lineTo(x2 + nx * r2, y2 + ny * r2); g.lineTo(x2 - nx * r2, y2 - ny * r2); g.lineTo(x1 - nx * r1, y1 - ny * r1); g.fill();
                });
            };
            /** A small red wheel on a straight piece: somebody has to be able to turn the water off. */
            const wheel = (p) => {
                const [x, y, k] = at(p), r = R * 1.9 * k;
                add(p[2] - 0.4, x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 1.2, () => {
                    g.strokeStyle = INKS[2][1]; g.lineWidth = 4 * k; g.beginPath(); g.arc(x, y, r, 0, 7); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke();
                    g.fillStyle = INKS[2][2]; g.beginPath(); g.arc(x, y, r * 0.28, 0, 7); g.fill();
                });
            };
            const fresh = () => {
                for (let i = 0; i < 200; i++) {
                    const p = [Math.round((Math.random() - 0.5) * w / CELL * 1.6), Math.round((Math.random() - 0.5) * h / CELL * 1.6), Math.floor(Math.random() * DEEP)];
                    if (!free(p)) continue;
                    taken.add(p.join());
                    const pipe = { p, ink: INKS[born++ % INKS.length], way: any(WAYS), left: 30 + Math.random() * 50 };
                    ball(p, pipe.ink);
                    return pipe;
                }
                return null;
            };
            const grow = (pipe) => {
                const step = (way) => pipe.p.map((n, i) => n + way[i]), ways = WAYS.filter((way) => free(step(way)));
                if (!ways.length || pipe.left-- < 0) { ball(pipe.p, pipe.ink); return fresh(); }
                const on = ways.includes(pipe.way) && Math.random() < 0.7, way = on ? pipe.way : any(ways), to = step(way);
                if (way !== pipe.way) ball(pipe.p, pipe.ink);
                tube(pipe.p, to, pipe.ink);
                if (way === pipe.way && way[2] === 0 && Math.random() < 0.03) wheel(pipe.p);
                pipe.p = to; pipe.way = way;
                taken.add(to.join());
                return pipe;
            };
            every(10, () => {
                if (rest) { if (!--rest) { all = []; taken = new Set(); live = []; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); c.classList.remove('off'); } return; }
                if (!live.length) live = [fresh(), fresh()].filter(Boolean);
                live = live.map(grow).filter(Boolean);
                if (all.length > 900 || !live.length) { c.classList.add('off'); rest = 12; }   // full: it fades and starts again
            });
        },
        stars(box, every) {
            const [g, w, h] = sheet(box), size = Math.max(w, h), put = (s, z) => Object.assign(s, { x: (Math.random() - 0.5) * size, y: (Math.random() - 0.5) * size, z, ink: any(INKS)[2], was: null }), all = Array.from({ length: 260 }, () => put({}, Math.random()));
            every(24, () => {
                g.fillStyle = '#000';
                for (const s of all) if (s.was) g.fillRect(...s.was);
                for (const s of all) {
                    s.z -= 0.006;
                    const k = 0.35 / s.z, x = w / 2 + s.x * k, y = h / 2 + s.y * k, r = Math.min(6, 1 + 0.45 / s.z);
                    if (s.z <= 0.02 || x < 0 || y < 0 || x > w || y > h) { put(s, 1); continue; }
                    g.globalAlpha = Math.min(1, 1.15 - s.z); g.fillStyle = s.ink;
                    g.fillRect(x, y, r, r);
                    s.was = [Math.floor(x) - 1, Math.floor(y) - 1, r + 3, r + 3];
                }
                g.globalAlpha = 1;
            });
        },
        /** One straight line at a time, from a side to the next one: the browser moves it, here it only wakes up at every bounce. */
        logo(box, every, signal) {
            const name = el('b', '', 'Talvera'), note = el('p');
            box.append(note, name);
            const w = box.clientWidth - name.offsetWidth, h = box.clientHeight - name.offsetHeight, NEAR = 4;   // px from the corner that are the corner
            let x = Math.random() * w, y = Math.random() * h, dx = Math.random() < 0.5 ? -1 : 1, dy = Math.random() < 0.5 ? -1 : 1, turn = 0, move = null;
            const go = () => {
                const lean = 0.9 + Math.random() * 0.2, wide = dx > 0 ? w - x : x, high = (dy > 0 ? h - y : y) / lean, far = Math.min(wide, high);   // never the same slope twice: or it could go round for ever without a corner
                const from = [x, y];
                x += dx * far; y += dy * far * lean;
                const corner = Math.min(x, w - x) <= NEAR && Math.min(y, h - y) <= NEAR;
                if (corner || wide <= high) x = dx > 0 ? w : 0;
                if (corner || high <= wide) y = dy > 0 ? h : 0;
                move = name.animate([{ transform: `translate(${from[0]}px, ${from[1]}px)` }, { transform: `translate(${x}px, ${y}px)` }], { duration: Math.max(1, far * 6), fill: 'forwards' });
                move.onfinish = () => {
                    if (signal.aborted) return;
                    move.commitStyles(); move.cancel();
                    if (corner || wide <= high) dx = -dx;
                    if (corner || high <= wide) dy = -dy;
                    name.style.filter = `hue-rotate(${++turn * 67}deg)`;
                    if (corner) { const n = window.vbGoals?.corner() || 1; note.textContent = '★ ' + n; note.classList.add('on'); setTimeout(() => note.classList.remove('on'), 4000); }
                    go();
                };
            };
            document.addEventListener('visibilitychange', () => { if (document.hidden) move?.pause(); else move?.play(); }, { signal });
            go();
        },
        rain(box, every) {
            const [g, w, h] = sheet(box), S = 20, rows = Math.ceil(h / S), LETTERS = [...'abcdefghilmnopqrstuvzàèéìòù0123456789&?!'];
            const put = (c, y) => Object.assign(c, { y, slow: null, pace: 1 + Math.floor(Math.random() * 3), long: 6 + Math.floor(Math.random() * 20), ink: any(INKS), old: [] }), all = Array.from({ length: Math.ceil(w / S) }, () => put({}, -Math.floor(Math.random() * rows * 1.5)));
            g.font = `600 ${S - 3}px ui-monospace, "Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
            const PLAIN = String.fromCharCode(115, 111, 108, 97, 114, 105, 115);
            let t = 0;
            every(14, () => {
                if (++t % 280 === 70) {
                    const i = 2 + Math.floor(Math.random() * (all.length - 4));
                    g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(i * S, 0, S, h);
                    Object.assign(put(all[i], 2 + Math.floor(Math.random() * Math.max(1, rows - 14))), { slow: 0, pace: 3, long: 30, ink: ['#fff', '#fff', '#fff'] });
                }
                all.forEach((c, i) => {
                    if (t % c.pace) return;
                    const cell = (back, ink, alpha) => {
                        const y = c.y - back;
                        if (y < 0 || y >= rows) return;
                        g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(i * S, y * S, S, S);
                        if (!ink) return;
                        g.globalAlpha = alpha; g.fillStyle = ink; g.fillText(c.old[back], i * S + S / 2, y * S + S / 2);
                    };
                    c.old.unshift(c.slow === null ? any(LETTERS) : PLAIN[c.slow++] || ' '); c.old.length = Math.min(c.old.length, c.long + 1);
                    cell(0, c.ink[2], 1); if (c.old.length > 1) cell(1, c.ink[1], 1);
                    const half = c.long >> 1; if (c.old.length > half && c.slow === null) cell(half, c.ink[1], 0.45);
                    cell(c.long);
                    if (++c.y - c.long > rows) put(c, -Math.floor(Math.random() * 20));
                });
            });
        },
        clock(box, every) {
            const time = el('b'), day = el('span'), face = el('div', 'saver-clock', time, day);
            box.append(face);
            const tick = () => {
                const d = new Date(), now = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
                if (time.textContent === now) return;
                time.textContent = now;
                day.textContent = d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
                if (!still.matches) face.style.translate = `${(Math.random() - 0.5) * (box.clientWidth - face.offsetWidth)}px ${(Math.random() - 0.5) * (box.clientHeight - face.offsetHeight)}px`;   // another place every minute
            };
            tick();
            every(1, tick);
        },
        black() { /* nothing to draw */ },
        /** The one that is found with some goals: somebody in the dark looks around. */
        eyes(box, every) {
            const [g, w, h] = sheet(box, true), put = (e, t) => Object.assign(e, { x: 80 + Math.random() * (w - 160), y: 60 + Math.random() * (h - 120), r: 14 + Math.random() * 22, ink: any(INKS.slice(0, 4))[2], from: t + Math.random() * 6, to: t + 12 + Math.random() * 14, look: [0, 0], turn: 0, blink: t + 9 });
            const all = Array.from({ length: 5 }, () => put({}, 0));
            let t = 0;
            every(15, () => {
                t += 1 / 15;
                for (const e of all) {
                    if (e.was) { g.fillStyle = '#000'; g.fillRect(...e.was); e.was = null; }
                    if (t > e.to) { put(e, t); continue; }
                    const open = Math.min(1, (t - e.from) * 3, (e.to - t) * 3, Math.abs(t - e.blink) * 7);
                    if (t > e.blink + 0.2) e.blink = t + 1.5 + Math.random() * 5;
                    if (t > e.turn) { const a = Math.random() * 7; e.look = [Math.cos(a) * 0.45, Math.sin(a) * 0.3]; e.turn = t + 0.8 + Math.random() * 2.5; }
                    if (open <= 0.05) continue;
                    for (const side of [-1, 1]) {
                        const x = e.x + side * e.r * 1.25;
                        g.fillStyle = e.ink; g.beginPath(); g.ellipse(x, e.y, e.r, e.r * open, 0, 0, 7); g.fill();
                        g.fillStyle = '#000'; g.beginPath(); g.ellipse(x + e.look[0] * e.r, e.y + e.look[1] * e.r * open, e.r * 0.28, e.r * 0.62 * open, 0, 0, 7); g.fill();
                    }
                    e.was = [Math.floor(e.x - e.r * 2.3) - 1, Math.floor(e.y - e.r) - 1, Math.ceil(e.r * 4.6) + 3, Math.ceil(e.r * 2) + 3];
                }
            });
        },
    };

    // ---------- on and off ----------
    let set = { kind: 'pipes', min: 5 }, on = null, held = '', last = Date.now();   // on: { box, off, art, was, from, gone }; held: the key that woke it, while it is down
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s === 0) set.min = 0; else if (s === 1) set.kind = 'logo'; else set = { ...set, ...s }; } catch { /* not readable: as at the start */ }   // 0 and 1: before there was a choice
    const kind = () => { const k = Object.hasOwn(KINDS, set.kind) && !(set.kind === 'eyes' && !window.vbGoals?.eyes()) ? set.kind : 'pipes'; return still.matches && k !== 'black' ? 'clock' : k; };
    const draw = () => {
        on.art?.abort();
        on.art = new AbortController();
        on.box.replaceChildren();
        const { signal } = on.art;
        KINDS[kind()](on.box, (fps, fn) => { const t = setInterval(() => { if (!document.hidden) fn(); }, 1000 / fps); signal.addEventListener('abort', () => clearInterval(t)); }, signal);
    };
    const finish = () => {
        if (!on) return;
        const { box, off, art, was } = on;
        on = null; held = ''; last = Date.now();
        art.abort(); off.abort(); box.remove();
        was?.focus({ preventScroll: true });
    };
    /** The picture goes away; what takes the pointer stays until the gesture is over. */
    const wake = (ms) => {
        if (!on.gone) { on.gone = true; on.art.abort(); on.box.replaceChildren(); on.box.classList.add('gone'); }
        const me = on;
        if (ms !== undefined) setTimeout(() => { if (on === me) finish(); }, ms);
    };
    const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const start = () => {
        if (on || PHONE.matches) return;
        const box = el('div', 'os-saver'), off = new AbortController(), was = document.activeElement, signal = off.signal;
        box.setAttribute('aria-hidden', 'true');
        on = { box, off, was: was === document.body ? null : was };
        was?.blur?.();   // a key that begins an accent or a Chinese word cannot be stopped: it must find no field
        document.body.append(box);
        draw();
        for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'wheel']) addEventListener(type, (e) => {
            eat(e);
            if (type === 'pointerdown') wake(); else if (type === 'pointerup' || type === 'pointercancel') { if (on?.gone) wake(50); } else if (type === 'wheel') wake(300); else if (type === 'click') wake(0);
        }, { capture: true, passive: false, signal });
        addEventListener('resize', () => { if (!on.gone) draw(); }, { signal });
    };
    addEventListener('keydown', (e) => {
        last = Date.now();
        if (on && !on.gone) { eat(e); if (!e.repeat) { held = e.code; wake(); } } else if (held && e.repeat) eat(e); else if (held) finish();   // the key that is still down writes nothing; another one is a new thing
    }, true);
    addEventListener('keyup', (e) => { if (!on) return; eat(e); if (held && e.code === held) finish(); }, true);
    addEventListener('pointermove', (e) => {
        last = Date.now();
        if (!on) return;
        if (on.gone) { if (!e.buttons && !held) finish(); return; }
        on.from ??= [e.clientX, e.clientY];
        if (Math.hypot(e.clientX - on.from[0], e.clientY - on.from[1]) > 8) finish();   // the table shaking is not a person
    }, { passive: true });
    for (const type of ['pointerdown', 'wheel']) addEventListener(type, () => { last = Date.now(); }, { passive: true });

    // ---------- when: nobody has done anything for a while, here or in the pages of the windows, and nothing is being heard, watched or played ----------
    const pages = [...document.querySelectorAll('iframe[data-src]')], seen = (e) => e.getClientRects().length > 0;
    for (const f of pages) f.addEventListener('load', () => { try { for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel']) f.contentWindow.addEventListener(type, () => { last = Date.now(); }, { capture: true, passive: true }); } catch { /* the window is closed */ } });
    const busy = () => {
        const inside = (all) => all.map((f) => f.contentDocument).filter(Boolean);
        return document.hidden || document.fullscreenElement || document.querySelector('dialog[open], .os-pad.on')   // .on: Music and Beat are playing
            || (document.activeElement?.tagName === 'IFRAME' && seen(document.activeElement))   // a page somebody is reading or playing in
            || inside(pages.filter(seen)).some((d) => d.fullscreenElement || d.querySelector('iframe[src], iframe[srcdoc]'))   // a page in a page (the Browser): what happens in there is not known
            || [document, ...inside(pages)].some((d) => [...d.querySelectorAll('video, audio')].some((m) => !m.paused && !m.ended));
    };
    if (self === top) setInterval(() => { if (set.min && !on && !PHONE.matches && Date.now() - last > set.min * 60000 && !busy()) start(); }, 10000);

    // ---------- Appearance ----------
    const paint = () => { const o = pickKind.querySelector('[value="eyes"]'); o.hidden = o.disabled = !window.vbGoals?.eyes(); pickKind.value = Object.hasOwn(KINDS, set.kind) && !(set.kind === 'eyes' && o.disabled) ? set.kind : 'pipes'; pickMin.value = String(set.min); };
    for (const s of [pickKind, pickMin]) s.addEventListener('change', () => { set = { kind: pickKind.value, min: +pickMin.value }; try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* storage blocked: until the page closes */ } });
    $('saver-try').addEventListener('click', () => setTimeout(start, 50));
    window.vbSaver = { start, on: () => !!on, paint };   // the terminal, js/os-obiettivi.js
    paint();
})();
