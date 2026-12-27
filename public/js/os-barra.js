// public/js/os-barra.js — the bar of desktop.php: the menu of a window's button, "show the desktop", the calendar of the clock, the files in the search of the
// start menu, and the screen saver. The windows are in js/window_manager.js, the files in js/os-file.js (window.vbFiles).
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { T, el, at, names, open, picture, showMenu } = window.vbFiles;
    const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: until the page closes */ } };
    const lang = window.VBLang?.ui || document.documentElement.lang;
    const button = (cls, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; return b; };

    // ---------- the button of a window ----------
    const bar = document.querySelector('.os-open'), windowOf = (e) => e.target.closest('.taskbar-btn')?.id.slice(3);
    bar.addEventListener('contextmenu', (e) => {
        const id = windowOf(e);
        if (!id) return;
        e.preventDefault();
        const win = $(id), away = win.classList.contains('hidden'), big = win.classList.contains('maximized');
        showMenu(e.clientX, e.clientY, [
            away ? [T('Show', 'Mostra'), () => window.openWindow(id)] : [T('Put away', 'Riduci a icona'), () => window.minimizeWindow(id)],
            [big ? T('Its own size', 'Dimensione normale') : T('Fill the screen', 'Ingrandisci'), () => window.toggleMaximize(id)],
            [T('Left half', 'Metà sinistra'), () => window.vbHalf(id, 'left')],
            [T('Right half', 'Metà destra'), () => window.vbHalf(id, 'right')],
            [T('Close', 'Chiudi'), () => window.closeWindow(id)],
        ], e.target.closest('button'));
    });
    bar.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });   // no scrolling with the wheel button
    bar.addEventListener('auxclick', (e) => { const id = windowOf(e); if (id && e.button === 1) window.closeWindow(id); });

    // ---------- show the desktop ----------
    let away = [];
    $('os-bare').addEventListener('click', () => {
        const seen = [...document.querySelectorAll('.draggable-window[id]:not(.hidden)')].sort((a, b) => a.style.zIndex - b.style.zIndex).map((w) => w.id);
        if (seen.length) { away = seen; seen.forEach(window.minimizeWindow); return; }
        for (const id of away) if ($(id).dataset.min) window.openWindow(id);   // in the order they had, not the ones closed since
        away = [];
    });

    // ---------- the calendar ----------
    const when = $('os-when'), cal = $('os-cal');
    let month = null;   // the first day of the month shown
    const first = (() => { try { const l = new Intl.Locale(lang); return (l.getWeekInfo?.() ?? l.weekInfo).firstDay % 7; } catch { return 1; } })();   // 0 = Sunday
    const drawCal = () => {
        const now = new Date(), y = month.getFullYear(), m = month.getMonth(), days = new Date(y, m + 1, 0).getDate(), skip = (month.getDay() - first + 7) % 7;
        const turn = (by, text, sign) => { const b = button('', sign); b.setAttribute('aria-label', text); b.addEventListener('click', () => { month = new Date(y, m + by, 1); drawCal(); cal.querySelectorAll('.cal-top button')[by < 0 ? 0 : 1].focus(); }); return b; };
        const title = el('p', '', month.toLocaleDateString(lang, { month: 'long', year: 'numeric' }));
        title.setAttribute('aria-live', 'polite');
        const row = (kids) => el('tr', '', ...kids), table = el('table');
        table.append(row(Array.from({ length: 7 }, (_, i) => { const d = new Date(2023, 0, 1 + first + i), th = el('th', '', d.toLocaleDateString(lang, { weekday: 'narrow' })); th.scope = 'col'; th.abbr = d.toLocaleDateString(lang, { weekday: 'long' }); return th; })));   // 1 January 2023 was a Sunday
        for (let i = -skip; i < days; i += 7) table.append(row(Array.from({ length: 7 }, (_, k) => {
            const n = i + k + 1, td = el('td', '', n > 0 && n <= days ? String(n) : '');
            if (n === now.getDate() && y === now.getFullYear() && m === now.getMonth()) td.setAttribute('aria-current', 'date');
            return td;
        })));
        const today = button('cal-day', now.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }));
        today.addEventListener('click', () => { month = new Date(now.getFullYear(), now.getMonth(), 1); drawCal(); cal.querySelector('.cal-day').focus(); });
        cal.replaceChildren(today, el('div', 'cal-top', turn(-1, T('Month before', 'Mese prima'), '‹'), title, turn(1, T('Month after', 'Mese dopo'), '›')), table);
    };
    const showCal = (on) => {
        if (on) { const d = new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); drawCal(); }
        cal.hidden = !on;
        when.setAttribute('aria-expanded', String(on));
    };
    when.addEventListener('click', () => showCal(cal.hidden));
    document.addEventListener('mousedown', (e) => { if (!cal.hidden && !e.target.closest('#os-cal, #os-when')) showCal(false); });
    addEventListener('blur', () => { if (document.activeElement?.tagName === 'IFRAME') showCal(false); });   // a click inside the page of a window
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cal.hidden) { showCal(false); when.focus(); } });

    // ---------- the files in the search of the start menu ----------
    const find = $('os-find'), found = $('os-found');
    const lookIn = (path, typed, out) => {
        for (const n of names(path)) {   // without the trash
            if (out.length === 6) return out;
            const dir = at(path)[n].type === 'dir';
            if (window.vbFind(n, typed)) {
                const text = el('span', '', n, el('small', '', path.join('/')));
                text.translate = false;
                const b = button('', picture(at(path)[n]), text);
                b.addEventListener('click', () => { $('os-menu').click(); open(path, n); });
                out.push(b);
            }
            if (dir) lookIn([...path, n], typed, out);
        }
        return out;
    };
    find.addEventListener('input', () => { found.replaceChildren(...(find.value.trim() ? lookIn(['~'], find.value, []) : [])); });   // js/os.js empties it when the menu opens

    // ---------- the screen saver ----------
    const KEY = 'vb_os_saver', WAIT = 300000, still = matchMedia('(prefers-reduced-motion: reduce)'), box = $('saver-toggle');
    let saver = null, last = Date.now(), from = null;
    const stop = () => { last = Date.now(); saver?.remove(); saver = null; };
    const start = () => {
        if (saver) return;
        const name = el('b', '', 'Talvera'), lift = el('div', '', name);
        saver = el('div', 'os-saver', lift);
        saver.setAttribute('aria-hidden', 'true');
        from = null;
        document.body.append(saver);
        if (still.matches) return;
        const go = (e, axis, room, ms) => e.animate([{ transform: `translate${axis}(0)` }, { transform: `translate${axis}(${room}px)` }], { duration: ms, iterations: Infinity, direction: 'alternate' });
        const w = saver.clientWidth - name.offsetWidth, h = saver.clientHeight - name.offsetHeight, me = saver;
        go(lift, 'X', w, w * 7); go(name, 'Y', h, h * 7);   // the same speed both ways: every bounce is at 45 degrees
        let turn = 0;
        const bounce = () => { if (saver !== me) return; name.style.filter = `hue-rotate(${++turn * 67}deg)`; };   // another colour at every bounce, 67 degrees further
        const every = (ms) => { const t = setInterval(() => (saver === me ? bounce() : clearInterval(t)), ms); };
        every(w * 7); every(h * 7);
    };
    for (const type of ['pointerdown', 'keydown', 'wheel']) addEventListener(type, stop, { capture: true, passive: true });
    addEventListener('pointermove', (e) => {
        if (!saver) { last = Date.now(); return; }
        from ??= [e.clientX, e.clientY];
        if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) stop();   // the table shaking is not a person
    }, { passive: true });
    // Not over a page somebody is reading or playing in a window: what happens in there does not reach the desktop
    setInterval(() => { if (box.checked && !document.hidden && Date.now() - last > WAIT && document.activeElement?.tagName !== 'IFRAME') start(); }, 10000);
    box.checked = read(KEY) === '1';
    box.addEventListener('change', () => write(KEY, box.checked ? '1' : '0'));
    $('saver-try').addEventListener('click', () => setTimeout(start, 50));
})();
