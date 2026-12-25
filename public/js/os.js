// public/js/os.js — desktop.php as an operating system: the style (Talvera, Cyberpunk, Frutiger Aero, 1999), the start menu, the clock, the right-click menu,
// the Files app (the same files as the terminal, js/commands.js) and what the windows tell the pages inside them. The windows: js/window_manager.js.
// Loaded without defer: the style is on <html> before the first paint.
(() => {
    'use strict';
    if (self !== top) { top.location.href = location.href; return; }   // a link of a page inside a window: never a desktop inside the desktop
    if (location.hash === '#dm') { location.replace('pages/chat.php#dm'); return; }   // the address of the private messages before the chat had its page (old notifications)

    const root = document.documentElement, KEY = 'vb_os_look', $ = (id) => document.getElementById(id);
    const all = (sel, from = document) => [...from.querySelectorAll(sel)];
    let look = 'talvera';
    try { look = localStorage.getItem(KEY) || look; } catch { /* storage blocked: the choice lasts for this page */ }

    /** Gives a page inside a window the style of the desktop (js/tema.js of that page calls it before its first paint). */
    window.vbDress = (html) => {
        html.classList.add('inwin');
        for (const c of ['cyber', 'aero', 'retro1999']) html.classList.toggle(c, root.classList.contains(c));
        for (const p of ['--bg-color', '--accent-color', '--text-muted']) html.style.setProperty(p, root.style.getPropertyValue(p));
    };
    const paint = () => {
        const old = root.classList.contains('retro1999'), cyber = look === 'cyber' && !old;
        root.classList.toggle('cyber', cyber);
        root.classList.toggle('aero', look === 'aero' && !old);
        for (const r of all('[name="os-look"]')) r.checked = r.value === (old ? '1999' : look);
        for (const f of all('iframe')) { const h = f.contentDocument?.documentElement; if (h?.classList.contains('inwin')) { window.vbDress(h); f.contentWindow.vbNight?.(); } }
        window.vbNight?.();
        const on = cyber && window.matrixWanted?.();
        if (window.isMatrixEnabled && on !== window.isMatrixEnabled()) window.setMatrixEnabled(on, false);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--win').trim());
    };
    paint();
    new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['class'] });   // the night button, the terminal command `1999`, the strip of 1999
    addEventListener('vb-theme-change', paint);

    document.addEventListener('DOMContentLoaded', () => {
        const PHONE = matchMedia('(max-width: 768px)');
        paint();
        for (const r of all('[name="os-look"]')) r.addEventListener('change', () => {
            if (r.value === '1999') { window.VBRetro.set(true, { gesture: true }); return; }
            look = r.value;
            try { localStorage.setItem(KEY, look); } catch { /* as above */ }
            window.VBRetro.set(false);
            paint();
        });

        // ---------- opening ----------
        const start = $('os-start'), menu = $('os-menu'), context = $('os-context'), find = $('os-find');
        const showStart = (on) => {
            start.hidden = !on;
            menu.setAttribute('aria-expanded', String(on));
            if (on) { find.value = ''; filter(); if (!PHONE.matches) find.focus(); }   // on a phone the keyboard would cover the menu
        };
        const filter = () => { for (const b of all('.os-apps button')) b.hidden = !window.vbFind(b.textContent, find.value); };
        /** Shows an address of the site in the window of an app. */
        const goIn = (id, href) => { if (PHONE.matches) { location.href = href; return; } $(id).querySelector('iframe').src = href; window.openWindow(id); };
        window.openChatRoom = (room) => goIn('win-chat', 'pages/chat.php#room/' + room);   // the terminal commands `join` and `create`
        menu.addEventListener('click', () => showStart(start.hidden));
        find.addEventListener('input', filter);
        find.addEventListener('keydown', (e) => { if (e.key === 'Enter') start.querySelector('.os-apps button:not([hidden])')?.click(); });
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            context.hidden = true;
            if (!start.hidden) { showStart(false); menu.focus(); }
        });
        document.addEventListener('click', (e) => {
            context.hidden = true;
            if (!start.hidden && !e.target.closest('#os-start, #os-menu')) showStart(false);
            const app = e.target.closest('[data-open]');
            if (app) { showStart(false); if (app.dataset.open === 'win-files') files(); window.openWindow(app.dataset.open); }
        });
        for (const [sel, id] of [['.taskbar .dmcount', 'win-chat'], ['.taskbar .turncount', 'win-games']]) {
            const a = document.querySelector(sel);
            a?.addEventListener('click', (e) => { e.preventDefault(); goIn(id, a.href); });
        }

        // ---------- windows ----------
        for (const f of all('iframe[data-src]')) {   // "open as a page": the page that is open now, not the first one
            f.closest('.draggable-window').querySelector('a.win-btn').addEventListener('click', (e) => { e.currentTarget.href = f.contentWindow.location.href; });
        }
        // a click inside a page does not reach the desktop: the window with the focus comes to the front
        addEventListener('blur', () => setTimeout(() => {
            const win = document.activeElement?.closest('iframe') && document.activeElement.closest('.draggable-window');
            if (win) { showStart(false); context.hidden = true; if (!document.querySelector('#tb-' + win.id + '.active')) window.bringToFront(win); }
        }));
        for (const h of all('.window-header')) h.addEventListener('dblclick', (e) => { if (!PHONE.matches && !e.target.closest('button, a')) window.toggleMaximize(h.parentElement.id); });

        // ---------- right click on the desk ----------
        const desk = document.querySelector('.desktop-viewport');
        desk.addEventListener('contextmenu', (e) => {
            if (PHONE.matches || e.target.closest('.draggable-window, button')) return;
            e.preventDefault();
            context.hidden = false;
            context.style.left = Math.min(e.clientX, innerWidth - context.offsetWidth - 4) + 'px';
            context.style.top = Math.min(e.clientY, innerHeight - context.offsetHeight - 4) + 'px';
            context.querySelector('button').focus();
        });
        $('ctx-tidy').addEventListener('click', () => all('.draggable-window:not(.hidden)').forEach((win, i) => {
            win.classList.remove('maximized');
            win.style.left = 220 + (i % 8) * 34 + 'px'; win.style.top = 12 + (i % 8) * 34 + 'px';
            window.bringToFront(win);
        }));
        $('ctx-full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()));

        // ---------- clock ----------
        const clock = $('os-clock'), lang = window.VBLang?.ui || root.lang;
        const tick = () => {
            const d = new Date();
            clock.dateTime = d.toISOString();
            clock.textContent = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
            clock.title = d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        };
        tick();
        setInterval(tick, 5000);

        // ---------- files ----------
        const list = $('files-list'), it = window.VBLang?.lang === 'it';
        let path = ['~'];
        const dir = () => path.reduce((d, name) => d[name].children, fileSystem);
        const edit = (d, name) => {
            window.openWindow('win-terminal');   // the editor (nano) lives in the terminal
            window.openNanoEditor(name, d[name]?.content || '', (text) => {
                d[name] = { type: 'file', content: text };
                saveFileSystem();
                if (name.endsWith('.conf')) parseAndApplyRiceConf(text);
                files();
            });
        };
        const button = (text, icon, run) => {
            const b = document.createElement('button');
            b.type = 'button';
            if (icon) b.append(document.querySelector(`.os-icons [data-open="${icon}"] .di`).cloneNode(true));
            b.append(text);
            b.addEventListener('click', run);
            return b;
        };
        function files() {
            try { dir(); } catch { path = ['~']; }   // the folder was deleted from the terminal
            const d = dir();
            $('files-path').textContent = path.join('/');
            $('files-up').disabled = path.length === 1;
            list.replaceChildren(...Object.keys(d).sort((a, b) => (d[b].type === 'dir') - (d[a].type === 'dir') || a.localeCompare(b)).map((name) => {
                const li = document.createElement('li'), folder = d[name].type === 'dir';
                const del = button('×', '', () => {
                    if (!confirm((it ? 'Eliminare ' : 'Delete ') + name + '?')) return;
                    delete d[name]; saveFileSystem(); files();
                });
                del.className = 'del';
                del.setAttribute('aria-label', (it ? 'Elimina: ' : 'Delete: ') + name);
                li.append(button(name, folder ? 'win-files' : 'win-notes', () => { if (folder) { path.push(name); files(); } else edit(d, name); }), del);
                return li;
            }));
        }
        const newFile = () => {
            const name = (prompt(it ? 'Nome del file' : 'Name of the file', 'note.txt') || '').trim().replaceAll('/', '-');
            if (!name) return;
            if (dir()[name]?.type === 'dir') { alert(it ? 'Esiste già una cartella con questo nome.' : 'There is already a folder with this name.'); return; }
            edit(dir(), name);
        };
        $('files-up').addEventListener('click', () => { path.pop(); files(); });
        $('files-new').addEventListener('click', newFile);
        $('ctx-new').addEventListener('click', newFile);
        files();
    });
})();
