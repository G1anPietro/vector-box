// public/js/os-animale.js — the pet of desktop.php: it walks on the bar and on the top edge of the windows, sits, sleeps and follows the mouse with its eyes. Click: a stroke; dragged: it falls
// where it is left. Nobody near it for three minutes: it turns its back until somebody strokes it. Off at the start (Appearance, or the menu of the desk); only with a big screen.
// Still, it costs nothing: one timer, no frames. It moves with animations of the browser, and it sees the windows move with a MutationObserver.
(() => {
    'use strict';
    const { T, el } = window.vbFiles, view = document.querySelector('.desktop-viewport'), choice = document.getElementById('pet-kind');
    const KEY = 'vb_os_pet', PHONE = matchMedia('(max-width: 768px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
    const W = 52, H = 46, ROOM = 116, BORED = 180000;   // its size; how much space it wants over a window, with its words; how long it waits for somebody

    // ---------- the drawings: one animal, with other ears, tail and colours. The head is around 0,0 ----------
    const KINDS = {
        cat: { fur: '#8d8a99', light: '#e4e1ea', ear: 'M-9-4-8-14-1-9ZM9-4 8-14 1-9Z', tail: 'M7 25C-1 22 0 13 4 9', back: 'M24 36c9 2 14-3 11-10', w: 5 },
        fox: { fur: '#d9702b', light: '#fbeede', ear: 'M-10-3-11-17-1-9ZM10-3 11-17 1-9Z', tail: 'M8 27C1 28-1 20 3 15', back: 'M24 36c10 3 15-2 13-9', w: 9 },
        dragon: { fur: '#3f9a63', light: '#f0dd8c', ear: 'M-7-7-10-16-2-9ZM7-7 10-16 2-9ZM-3-9 0-15 3-9Z', tail: 'M8 27C1 27-1 20 1 15L-2 16 2 10 5 16Z', back: 'M24 36c10 3 15-3 13-9l-3 1 4-6 3 6z', w: 4 },
    };
    const draw = ({ fur, light, ear, tail, back, w }) => {
        const head = (x, y) => `<g transform="translate(${x} ${y})"><path d="${ear}" fill="${fur}"/><circle r="10.5" fill="${fur}"/><g class="face"><ellipse cy="4.5" rx="6" ry="4.2" fill="${light}"/>
            <g class="eyes"><circle cx="-4.5" cy="-1.5" r="3.2" fill="#fff"/><circle cx="4.5" cy="-1.5" r="3.2" fill="#fff"/><g class="look"><circle cx="-4.5" cy="-1.5" r="1.7" fill="#1d1626"/><circle cx="4.5" cy="-1.5" r="1.7" fill="#1d1626"/></g></g>
            <path class="shut" d="M-7-1q2.5 2.5 5 0M2-1q2.5 2.5 5 0"/><path d="M-1.5 3h3L0 4.800zM0 4.800v1.5"/></g></g>`;
        const leg = (x, n) => `<path class="leg l${n}" d="M${x} 30v13" stroke="${fur}" stroke-width="5"/>`, line = (d) => `<path class="tail" d="${d}" stroke="${fur}" stroke-width="${w}"/>`;
        return `<svg viewBox="-3 -4 52 50" stroke="none"><g class="side">${line(tail)}${leg(11, 1)}${leg(28, 2)}<ellipse cx="20" cy="29" rx="14" ry="8" fill="${fur}"/>${leg(15, 2)}${leg(32, 1)}${head(34, 18)}</g>
            <g class="front"><g class="behind">${line(back)}</g><path d="M24 22c8 0 12 9 12 21.500a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2C12 31 16 22 24 22z" fill="${fur}"/><g class="face"><ellipse cx="24" cy="35" rx="6.5" ry="7.5" fill="${light}"/></g><path class="paws" d="M18 43.500h2M28 43.500h2" stroke="${light}" stroke-width="4"/>${head(24, 16)}<g class="over"><path d="${back}" stroke="#1d1626" stroke-opacity="0.4" stroke-width="${w + 2.5}"/>${line(back)}</g></g>
            <g class="curl"><ellipse cx="22" cy="37" rx="18" ry="8.5" fill="${fur}"/>${head(34, 33)}<path d="M5 40c4 6 14 6 20 4" stroke="${fur}" stroke-width="${w}"/><path d="M6 41c4 5 13 5 18 3" stroke="${light}" stroke-width="1"/></g></svg>`;
    };

    // ---------- what it says ----------
    const SAY = {
        hello: [T('So this is where you work.', 'Quindi è qui che lavori.')],
        bored: [T('Keep working. Don’t mind me.', 'Lavora pure. Fai come se non ci fossi.'), T('The clock gets more looks than I do.', 'Guardi più l’orologio di me.'), T('I had something to tell you. Too late.', 'Avevo una cosa da dirti. Ormai è tardi.'),
            T('Fine. I’ll talk to the trash.', 'Va bene. Parlo col cestino.'), T('I’m not offended. I’m just facing this way.', 'Non sono offesa. Sono solo girata di qua.'), T('Three minutes. I counted them.', 'Tre minuti. Li ho contati.'), T('Talk to the tail.', 'Parla con la coda.'), T('I’m writing you a review. One star.', 'Ti sto scrivendo una recensione. Una stella.')],
        pardon: [T('Took you long enough.', 'Era ora.'), T('Apology accepted. This once.', 'Scuse accettate. Per stavolta.'), T('I’ll pretend nothing happened.', 'Faccio finta di niente.')],
        stroke: [T('A bit more to the left.', 'Un po’ più a sinistra.'), T('Go on.', 'Continua.'), T('Cold hands.', 'Mani fredde.'), T('That will do.', 'Può bastare.')],
        woken: [T('I was almost at the end of the dream.', 'Ero quasi alla fine del sogno.'), T('Five more minutes.', 'Altri cinque minuti.')],
        dropped: [T('I can walk, you know.', 'So camminare, eh.'), T('Next time, ask.', 'La prossima volta chiedi.')],
    };

    let kind = '', last = 'cat', pet = null, off = null;   // off: takes away every listener of this pet
    let x = 0, y = 0, on = null, was = [0, 0];   // the middle of its feet; the window it stands on (null: the bar) and where that window was
    let anim = null, timer = 0, hush = 0, life = null, seen = 0, sulky = false, held = false, left = 0;
    const any = (all) => all[Math.floor(Math.random() * all.length)];
    const pose = (p) => { pet.dataset.pose = p; };
    const rest = () => pose(sulky ? 'back' : 'sit');
    const place = () => { pet.style.translate = `${x - W / 2}px ${y - H}px`; pet.style.zIndex = held ? 4500 : on ? on.style.zIndex : 5; };   // over its window but under those in front of it; on the bar, behind them all
    const say = (what) => {
        const p = pet.querySelector('p');
        const all = SAY[what].filter((t) => t !== p.textContent);
        clearTimeout(hush);
        p.textContent = any(all.length ? all : SAY[what]);
        p.hidden = false;
        const half = p.offsetWidth / 2 + 6;
        p.style.marginLeft = Math.max(half, Math.min(x, view.clientWidth - half)) - x + 'px';
        hush = setTimeout(() => { p.hidden = true; }, 6000);
    };

    // ---------- where it can stand ----------
    const windows = () => [...view.querySelectorAll('.draggable-window[id]:not(.hidden)')];   // those of js/os-virus.js have no id
    const floors = () => [{ win: null, from: 0, to: view.clientWidth, y: view.clientHeight }, ...windows().filter((w) => w.offsetTop >= ROOM).map((w) => ({ win: w, from: Math.max(0, w.offsetLeft), to: Math.min(view.clientWidth, w.offsetLeft + w.offsetWidth), y: w.offsetTop }))];
    /** Nothing under it that somebody may want to press or read: icons, widgets, other windows. */
    const free = (px, py, win) => {
        const v = view.getBoundingClientRect(), [l, t] = [v.left + px - W / 2, v.top + py - H];
        return [...windows().filter((w) => w !== win), ...document.querySelectorAll('.os-icons button, .os-widget:not([hidden])')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= l || r.left >= l + W || r.bottom <= t || r.top >= t + H; });
    };
    const target = () => any(floors().flatMap((f) => Array.from({ length: 8 }, () => ({ ...f, x: f.from + W / 2 + Math.random() * (f.to - f.from - W) }))).filter((f) => f.to - f.from > W && free(f.x, f.y, f.win)));

    // ---------- moving ----------
    /** Goes through these points. False: something stopped it on the way. */
    const glide = async (points, ms, easing = 'linear') => {
        [x, y] = points.at(-1);
        place();
        if (still.matches || ms < 30) return true;
        const a = anim = pet.animate(points.map(([px, py]) => ({ translate: `${px - W / 2}px ${py - H}px` })), { duration: ms, easing });
        try { await a.finished; } catch { return false; }
        anim = null;
        return true;
    };
    /** Stops it where it is seen now. */
    const halt = () => {
        clearTimeout(timer); life = {};
        if (!anim) return;
        const [l, t] = getComputedStyle(pet).translate.split(' ').map(parseFloat);
        x = l + W / 2; y = (t || 0) + H;
        anim.cancel(); anim = null;
        place();
    };
    const stand = (win) => { on = win; was = win ? [win.offsetLeft, win.offsetTop] : [0, 0]; place(); };
    /** Down to the first thing under it. False: it was stopped on the way. */
    const fall = async () => {
        const f = floors().filter((a) => a.y >= y - 1 && (!a.win || (x > a.from && x < a.to && windows().every((w) => w === a.win || +w.style.zIndex < +a.win.style.zIndex || !(x > w.offsetLeft && x < w.offsetLeft + w.offsetWidth && a.y > w.offsetTop && a.y - H < w.offsetTop + w.offsetHeight))))).sort((a, b) => a.y - b.y)[0];
        x = Math.max(W / 2, Math.min(x, view.clientWidth - W / 2));
        const deep = Math.max(0, f.y - y);
        if (deep > 2) pose('held');
        const ok = await glide([[x, y], [x, f.y]], Math.sqrt(deep) * 26, 'cubic-bezier(0.5, 0, 0.9, 0.6)');
        if (ok) stand(f.win);
        return ok;
    };
    const walk = async (to) => {
        pet.style.setProperty('--d', to < x ? -1 : 1);
        pose('walk');
        return glide([[x, y], [to, y]], Math.abs(to - x) * 17);
    };
    const jump = async (f) => {
        const [a, b] = [x, y], high = Math.min(b, f.y) - 40, up = Math.sqrt(b - high), down = Math.sqrt(f.y - high), all = up + down;
        pet.style.setProperty('--d', f.x < x ? -1 : 1);
        pose('walk'); on = null; pet.style.zIndex = 4500;
        const arc = Array.from({ length: 13 }, (_, i) => { const t = i / 12 * all - up; return [a + (f.x - a) * i / 12, high + t * t]; });
        held = true;   // over everything while it flies
        const ok = await glide(arc, all * 26);
        held = false;
        return ok;
    };

    // ---------- what it does by itself ----------
    const later = (ms) => { clearTimeout(timer); if (!still.matches && !document.hidden) timer = setTimeout(act, ms); };
    const act = async () => {
        const me = life = {}, f = target(), bad = !free(x, y, on);
        if (!sulky && Date.now() - seen > BORED) sulky = true;
        if (sulky && !bad) { rest(); say('bored'); later(120000); return; }
        const dice = Math.random();
        if (!f || (dice < 0.4 && !bad)) {
            pose(dice < 0.15 && !sulky ? 'sleep' : sulky ? 'back' : 'sit');
            later(pet.dataset.pose === 'sleep' ? 45000 : 7000 + dice * 12000);
            return;
        }
        if (f.win === on) { if (!await walk(f.x)) return; } else {
            const here = floors().find((a) => a.win === on), edge = here ? Math.max(here.from + W / 2, Math.min(f.x, here.to - W / 2)) : x;
            if (!await walk(x + Math.max(-260, Math.min(edge - x, 260))) || life !== me || !await jump(f)) return;
            stand(null);
        }
        if (life !== me || !await fall() || life !== me) return;   // the window may have gone in the meantime
        rest();
        later(6000 + Math.random() * 9000);
    };
    const land = async (then) => { const me = life = {}; if (!await fall() || life !== me) return; rest(); if (then) say(then); later(free(x, y, on) ? 9000 : 700); };
    /** A window moved, opened or closed, or the screen changed. */
    const look = () => {
        const away = PHONE.matches || windows().some((w) => w.classList.contains('maximized'));
        if (away || (pet.hidden && !target())) { if (!pet.hidden) { halt(); pet.hidden = true; } return; }
        if (pet.hidden) { pet.hidden = false; const f = target(); x = f.x; y = f.y; stand(f.win); rest(); later(6000); return; }
        if (held) return;
        if (still.matches && !free(x, y, on)) { const f = target(); if (f) { x = f.x; y = f.y; stand(f.win); return; } }   // it does not walk away by itself
        if (!on) { if (!anim && Math.abs(y - view.clientHeight) > 1) { y = Math.min(y, view.clientHeight); land(); } return; }
        const [l, t] = [on.offsetLeft, on.offsetTop], gone = on.classList.contains('hidden'), dx = l - was[0], dy = t - was[1];
        if (gone || t < ROOM || x + dx < l || x + dx > l + on.offsetWidth) { halt(); on = null; land(); } else if (dx || dy) { halt(); x += dx; y += dy; stand(on); rest(); later(6000); } else place();
    };

    // ---------- the hand ----------
    const hand = (e) => {
        if (e.button) return;
        const far = [e.clientX, e.clientY], slept = pet.dataset.pose === 'sleep';
        let moved = false;
        pet.setPointerCapture(e.pointerId);
        e.preventDefault(); e.stopPropagation();   // not a rectangle on the desk
        const move = (m) => {
            if (!moved && Math.hypot(m.clientX - far[0], m.clientY - far[1]) < 6) return;
            if (!moved) { moved = held = true; halt(); on = null; pose('held'); }
            const v = view.getBoundingClientRect();
            x = m.clientX - v.left; y = Math.min(m.clientY - v.top + 34, view.clientHeight);
            place();
        };
        pet.addEventListener('pointermove', move);
        pet.addEventListener('lostpointercapture', () => {
            pet?.removeEventListener('pointermove', move);
            if (!pet) return;
            seen = Date.now(); held = false;
            halt();
            const then = moved ? 'dropped' : sulky ? 'pardon' : slept ? 'woken' : 'stroke';
            if (!moved && sulky) window.vbDid?.('pet');
            sulky = false;
            land(then);
            if (!moved && !still.matches) pet.firstElementChild.animate([{ transform: 'none' }, { transform: 'scaleY(0.88)' }, { transform: 'none' }], 260);
        }, { once: true });
    };
    let looked = 0;
    const eyes = (e) => {
        if (pet.hidden || e.timeStamp - looked < 70) return;
        looked = e.timeStamp;
        const v = view.getBoundingClientRect(), dx = e.clientX - v.left - x, dy = e.clientY - v.top - (y - 30), far = Math.hypot(dx, dy) || 1;
        if (far < 110) seen = Date.now();
        if (pet.dataset.pose !== 'sit' || still.matches) return;
        pet.style.setProperty('--x', (dx / far * 1.4).toFixed(1) + 'px'); pet.style.setProperty('--y', (dy / far * 1.4).toFixed(1) + 'px');
    };

    // ---------- on and off ----------
    const show = (name) => {
        kind = Object.hasOwn(KINDS, name) ? name : '';
        choice.value = kind;
        off?.abort(); clearTimeout(timer); clearTimeout(hush); life = {}; anim?.cancel(); anim = null; pet?.remove(); pet = null;
        if (!kind) return;
        last = kind; sulky = held = false; seen = Date.now(); off = new AbortController();
        const words = el('p'), signal = off.signal;
        words.hidden = true;
        pet = el('div', 'os-pet', words);
        pet.setAttribute('aria-hidden', 'true');
        pet.insertAdjacentHTML('afterbegin', draw(KINDS[kind]));   // our own drawing
        pet.hidden = true;
        view.append(pet);
        const watch = new MutationObserver(look), size = new ResizeObserver(look);
        for (const w of view.querySelectorAll('.draggable-window')) watch.observe(w, { attributes: true, attributeFilter: ['class', 'style'] });
        size.observe(view);
        signal.addEventListener('abort', () => { watch.disconnect(); size.disconnect(); });
        pet.addEventListener('pointerdown', hand);
        addEventListener('pointermove', eyes, { passive: true, signal });
        document.addEventListener('visibilitychange', () => {   // nobody can see it: it stops, and that time does not count
            if (document.hidden) { left = Date.now(); clearTimeout(timer); anim?.pause(); } else { seen += Date.now() - left; if (anim) anim.play(); else if (!pet.hidden) later(4000); }
        }, { signal });
        still.addEventListener('change', () => { if (!pet.hidden) { halt(); land(); } }, { signal });
        look();
    };
    const choose = (name) => {
        try { localStorage.setItem(KEY, name); } catch { /* storage blocked: until the page closes */ }
        show(name);
        if (pet && !pet.hidden) say('hello');
    };
    window.vbPet = { on: () => !!kind, toggle: () => choose(kind ? '' : last) };   // the menu of the desk (js/os-file.js)
    choice.addEventListener('change', () => choose(choice.value));
    document.addEventListener('DOMContentLoaded', () => { let name = ''; try { name = localStorage.getItem(KEY) || ''; } catch { /* storage blocked: no pet */ } show(name); });   // after the windows are in their places
})();
