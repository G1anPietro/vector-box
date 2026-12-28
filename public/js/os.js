// public/js/os.js — desktop.php as an operating system: the style (Talvera, Cyberpunk, Frutiger Aero, 1999), the start menu, the clock, the options of the screen
// and what the windows tell the pages inside them. The windows: js/window_manager.js. The files, the icons and the right-click menu: js/os-file.js.
// Loaded without defer: the style is on <html> before the first paint.
(() => {
    'use strict';
    const doll = self !== top && (() => { try { return parent.vbBrowser; } catch { return false; } })();   // inside the browser of pages/browser.php, which counts how many
    if (self !== top && !doll) { top.location.href = location.href; return; }   // a link of a page inside a window: never a desktop inside the desktop
    if (location.hash === '#dm') { location.replace('pages/chat.php#dm'); return; }   // the address of the private messages before the chat had its page (old notifications)

    const root = document.documentElement, KEY = 'vb_os_look', $ = (id) => document.getElementById(id);
    const all = (sel, from = document) => [...from.querySelectorAll(sel)];
    const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: the choice lasts for this page */ } };
    let look = read(KEY) || 'talvera';
    // the lines of an old monitor: every style has its own answer, and at the start only 1999 has them
    let lines = { 1999: true };
    try { lines = { ...lines, ...JSON.parse(read('vb_os_lines')) }; } catch { /* not readable: as at the start */ }
    const style = () => (root.classList.contains('retro1999') ? '1999' : look);
    root.classList.toggle('crt43', read('vb_os_43') === '1');
    let walls = {};   // the wallpaper of every style (css/os-sfondi.css); none = the one it was born with
    try { walls = JSON.parse(read('vb_os_wall')) || {}; } catch { /* not readable: as at the start */ }

    /** Gives a page inside a window the style of the desktop (js/tema.js of that page calls it before its first paint). */
    window.vbDress = (html) => {
        html.classList.add('inwin');
        for (const c of ['cyber', 'aero', 'retro1999']) html.classList.toggle(c, root.classList.contains(c));
        for (const p of ['--bg-color', '--accent-color', '--text-muted']) html.style.setProperty(p, root.style.getPropertyValue(p));
    };
    /** The checkboxes of Appearance that are not in js/theme.js and js/menu.js. */
    const OPTIONS = {
        'scanline-toggle': { get: () => !!lines[style()], set: (on) => { lines[style()] = on; write('vb_os_lines', JSON.stringify(lines)); paint(); } },
        'crt-toggle': { get: () => root.classList.contains('crt43'), set: (on) => { root.classList.toggle('crt43', on); write('vb_os_43', on ? '1' : '0'); window.vbFitWindows(); } },
        'r99-bar-toggle': { get: () => window.VBRetro.bar, set: (on) => { window.VBRetro.bar = on; } },
        'r99-skip-toggle': { get: () => window.VBRetro.skip, set: (on) => { window.VBRetro.skip = on; } },
    };
    const paint = () => {
        const old = root.classList.contains('retro1999'), cyber = look === 'cyber' && !old;
        root.classList.toggle('cyber', cyber);
        root.classList.toggle('aero', look === 'aero' && !old);
        for (const r of all('[name="os-look"]')) r.checked = r.value === style();
        const wall = walls[style()] || '';
        if (wall) root.dataset.wall = wall; else delete root.dataset.wall;
        const w = all('[name="os-wall"]').find((r) => r.value === wall && r.closest(`.only-${style()}, label:not([class*="only"])`));
        if (w) w.checked = true;
        document.body?.classList.toggle('scanlines-active', !!lines[style()]);
        for (const [id, o] of Object.entries(OPTIONS)) if ($(id)) $(id).checked = o.get();
        for (const f of all('iframe')) { const h = f.contentDocument?.documentElement; if (h?.classList.contains('inwin')) { window.vbDress(h); f.contentWindow.vbNight?.(); } }
        window.vbNight?.();
        const on = cyber && window.matrixWanted?.();
        if (window.isMatrixEnabled && on !== window.isMatrixEnabled()) window.setMatrixEnabled(on, false);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--win').trim());
    };
    /** Chooses the wallpaper of this style; with `drop` no style uses that one any more. */
    window.vbWall = (name, drop) => {
        if (drop) { for (const k of Object.keys(walls)) if (walls[k] === name) delete walls[k]; } else walls[style()] = name;
        write('vb_os_wall', JSON.stringify(walls));
        paint();
    };
    paint();
    new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['class'] });   // the night button, the terminal command `1999`, the strip of 1999
    addEventListener('vb-theme-change', paint);
    addEventListener('vb-1999', paint);

    document.addEventListener('DOMContentLoaded', () => {
        const PHONE = matchMedia('(max-width: 768px)');
        paint();
        for (const r of all('[name="os-look"]')) r.addEventListener('change', () => {
            if (r.value === '1999') { window.VBRetro.set(true, { gesture: true }); return; }
            look = r.value;
            write(KEY, look);
            window.VBRetro.set(false);
            paint();
        });
        for (const r of all('[name="os-wall"]')) r.addEventListener('change', () => { window.vbWall(r.value); if (r.value === 'mine') window.dispatchEvent(new Event('vb-wall')); });
        const lamp = () => { let z; try { z = JSON.parse(localStorage.getItem('vb_vault'))?.open?.z; } catch { /* no storage */ } $('wall-lamp').hidden = !z; };   // js/vault.js, also inside its window
        lamp();
        addEventListener('storage', lamp);
        for (const [id, o] of Object.entries(OPTIONS)) $(id).addEventListener('change', (e) => o.set(e.target.checked));

        // ---------- opening ----------
        const start = $('os-start'), menu = $('os-menu'), context = $('os-context'), find = $('os-find');
        const showStart = (on) => {
            start.hidden = !on;
            menu.setAttribute('aria-expanded', String(on));
            if (on) { find.value = ''; find.dispatchEvent(new Event('input')); if (!PHONE.matches) find.focus(); }   // on a phone the keyboard would cover the menu
        };
        const filter = () => { for (const b of all('.os-apps button')) b.hidden = !window.vbFind(b.textContent, find.value); };
        /** Shows an address of the site in the window of an app. */
        const goIn = (id, href) => { if (PHONE.matches) { location.href = href; return; } $(id).querySelector('iframe').src = href; window.openWindow(id); };
        window.openChatRoom = (room) => goIn('win-chat', 'pages/chat.php#room/' + room);   // the terminal commands `join` and `create`
        menu.addEventListener('click', () => showStart(start.hidden));
        find.addEventListener('input', filter);
        find.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); /* or the Notepad that opens gets the new line */ start.querySelector('.os-apps button:not([hidden]), #os-found button')?.click(); });
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            context.hidden = true;
            if (!start.hidden) { showStart(false); menu.focus(); }
        });
        document.addEventListener('click', (e) => {
            context.hidden = true;
            if (!start.hidden && !e.target.closest('#os-start, #os-menu')) showStart(false);
            const app = e.target.closest('[data-open]');
            if (app) { showStart(false); window.openWindow(app.dataset.open); }
        });
        for (const [sel, id] of [['.taskbar .dmcount', 'win-chat'], ['.taskbar .turncount', 'win-games']]) {
            const a = document.querySelector(sel);
            a?.addEventListener('click', (e) => { e.preventDefault(); goIn(id, a.href); });
        }

        // ---------- windows ----------
        if (doll) $('win-browser').querySelector('iframe').dataset.src += location.search;   // a new address for every doll: browsers refuse the same one three times
        for (const f of all('iframe[data-src]')) {   // "open as a page": the page that is open now, not the first one
            f.closest('.draggable-window').querySelector('a.win-btn').addEventListener('click', (e) => { e.currentTarget.href = f.contentWindow.location.href; });
        }
        // a click inside a page does not reach the desktop: the window with the focus comes to the front
        addEventListener('blur', () => setTimeout(() => {
            const win = document.activeElement?.closest('iframe') && document.activeElement.closest('.draggable-window');
            if (win) { showStart(false); context.hidden = true; if (!document.querySelector('#tb-' + win.id + '.active')) window.bringToFront(win); }
        }));
        for (const h of all('.window-header')) h.addEventListener('dblclick', (e) => { if (!PHONE.matches && !e.target.closest('button, a')) window.toggleMaximize(h.parentElement.id); });

        // ---------- clock ----------
        const clock = $('os-clock'), lang = window.VBLang?.ui || root.lang;
        const tick = () => {
            const d = new Date();
            clock.dateTime = d.toISOString();
            clock.textContent = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
            clock.parentElement.title = d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        };
        tick();
        setInterval(tick, 5000);
    });
})();
