// public/js/window_manager.js
document.addEventListener("DOMContentLoaded", () => {
    let topZIndex = 100;

    let doll = false;   // a desktop inside the browser of pages/browser.php: its windows start afresh and leave those of the desktop around it alone
    try { doll = !!parent.vbBrowser; } catch { /* inside a page of somebody else */ }
    const readSavedWindowState = (winId) => {
        if (doll) return null;
        if (typeof window.getSystemCookie === 'function') {
            const cookieVal = window.getSystemCookie(`win_state_${winId}`);
            if (cookieVal) {
                try { return JSON.parse(cookieVal); } catch (e) {}
            }
        }
        try {
            const localVal = localStorage.getItem(`win_state_${winId}`);
            if (localVal) return JSON.parse(localVal);
        } catch (e) {}
        return null;
    };

    const writeSavedWindowState = (winId, state) => {
        if (doll) return;
        const jsonStr = JSON.stringify(state);
        if (typeof window.setSystemCookie === 'function') {
            window.setSystemCookie(`win_state_${winId}`, jsonStr, 30);
        }
        try {
            localStorage.setItem(`win_state_${winId}`, jsonStr);
        } catch (e) {}
    };

    const saveWindowState = (winEl) => {
        const id = winEl.id;
        if (!id) return;
        const isHidden = winEl.classList.contains('hidden');
        const isMaximized = winEl.classList.contains('maximized');
        
        const state = {
            left: winEl.style.left,
            top: winEl.style.top,
            width: winEl.style.width,
            height: winEl.style.height,
            zIndex: winEl.style.zIndex || 100,
            isOpen: !isHidden || !!winEl.dataset.min,
            isMin: !!winEl.dataset.min,
            isMaximized: isMaximized
        };
        writeSavedWindowState(id, state);
    };

    // desktop.php on a phone (the same width as in css/os.css): the icons are the first screen, one app at a time covers them, and "back" returns there
    const isPhone = window.matchMedia('(max-width: 768px)');
    /** The bar: a button for every open window, pressed for the one in front. */
    const paintBar = () => {
        // with the same z-index the last one in the page is on top; the sort keeps that order
        const front = [...document.querySelectorAll('.draggable-window:not(.hidden)')].sort((a, b) => (+a.style.zIndex || 0) - (+b.style.zIndex || 0)).pop();
        document.querySelectorAll('.taskbar-btn').forEach((btn) => {
            const win = document.getElementById(btn.id.slice(3));
            btn.hidden = win.classList.contains('hidden') && !win.dataset.min;
            btn.classList.toggle('active', win === front);
            btn.setAttribute('aria-pressed', String(win === front));
        });
        return front;
    };
    /** A window with a page of the site: loaded when it opens, stopped when it closes. */
    const page = (win, on) => {
        const f = win.querySelector('iframe[data-src]');
        if (f && on && !f.getAttribute('src')) f.src = f.dataset.src;
        if (f && !on) f.removeAttribute('src');
    };

    /** All of the window inside the area: when it opens, or when the screen becomes smaller (4:3, js/os.js). */
    const fit = (win) => {
        if (isPhone.matches || win.classList.contains('maximized')) return;
        const w = win.parentElement.clientWidth, h = win.parentElement.clientHeight;
        if (win.offsetWidth > w) win.style.width = w + 'px';
        if (win.offsetHeight > h) win.style.height = h + 'px';
        if (win.offsetLeft + win.offsetWidth > w) win.style.left = w - win.offsetWidth + 'px';
        if (win.offsetTop + win.offsetHeight > h) win.style.top = h - win.offsetHeight + 'px';
    };
    window.vbFitWindows = () => document.querySelectorAll('.draggable-window:not(.hidden)').forEach(fit);

    window.bringToFront = (winEl) => {
        if (!winEl) return;
        const f = winEl.querySelector('iframe[data-src]');
        if (f && isPhone.matches) { location.href = f.dataset.src; return; }   // on a phone the page itself is the app
        page(winEl, true);
        const opens = winEl.classList.contains('hidden') && !winEl.dataset.min;
        delete winEl.dataset.min;
        topZIndex++;
        winEl.style.zIndex = topZIndex;
        winEl.classList.remove('hidden');
        winEl.style.display = 'flex';
        if (opens) fit(winEl);
        document.querySelectorAll('.m-active').forEach((w) => w.classList.remove('m-active'));
        winEl.classList.add('m-active');
        paintBar();
        if (isPhone.matches && !document.body.classList.contains('m-open')) {
            document.body.classList.add('m-open');
            history.pushState({ app: winEl.id }, '');
            winEl.tabIndex = -1; winEl.focus();   // the window, not its arrow: Firefox would draw the focus ring on it at every tap
        }

        saveWindowState(winEl);
    };

    window.addEventListener('popstate', () => {
        if (!document.body.classList.contains('m-open')) return;
        document.body.classList.remove('m-open');
        const win = document.querySelector('.m-active');
        if (!win) return;
        window.closeWindow(win.id);   // closed, not only covered: the messages of a window nobody sees must not become "read"
        document.querySelector(`.os-icons [data-open="${win.id}"]`)?.focus();
    });

    window.openWindow = (winId) => window.bringToFront(document.getElementById(winId));

    const hide = (win) => { win.classList.add('hidden'); win.style.display = 'none'; saveWindowState(win); paintBar(); };
    window.closeWindow = (winId) => {
        const win = document.getElementById(winId);
        if (!win || win.vbClose?.() === false) return;   // js/os-app.js: a text that is not saved asks first and closes the window itself
        page(win, false);
        delete win.dataset.min;
        hide(win);
    };
    window.minimizeWindow = (winId) => { const win = document.getElementById(winId); if (win) { win.dataset.min = '1'; hide(win); } };

    window.toggleMaximize = (winId) => {
        const win = document.getElementById(winId);
        if (win) {
            win.classList.toggle('maximized');
            window.bringToFront(win);
        }
    };

    /** Fills the left or the right half of the screen; dragged away from there it takes back the size it had. */
    const half = (win, side) => {
        const { clientWidth: w, clientHeight: h } = win.parentElement;
        win.classList.remove('maximized');
        win.dataset.free ||= JSON.stringify([win.style.width, win.style.height]);
        Object.assign(win.style, { left: side === 'left' ? '0px' : w / 2 + 'px', top: '0px', width: w / 2 + 'px', height: h + 'px' });
        window.vbDid?.('half');   // js/os-obiettivi.js
    };
    window.vbHalf = (winId, side) => { const win = document.getElementById(winId); window.openWindow(winId); half(win, side); saveWindowState(win); };
    /** Where the window would go if it were dropped now. */
    const shade = document.querySelector('.os-half');
    const preview = (side) => { if (shade) { shade.hidden = !side; shade.dataset.side = side; } };

    // The bar: brings up a window that is behind or put away, puts away the one in front
    window.toggleTaskbarWindow = (winId) => {
        if (paintBar() === document.getElementById(winId)) window.minimizeWindow(winId); else window.openWindow(winId);
    };

    const onEach = (selector, action) => document.querySelectorAll(selector).forEach((btn) => btn.addEventListener('click', () => action(btn.closest('.draggable-window')?.id || btn.id.replace('tb-', ''))));
    onEach('.win-btn-back', () => history.back());
    onEach('.win-btn-min', window.minimizeWindow);
    onEach('.win-btn-max', window.toggleMaximize);
    onEach('.win-btn-close', window.closeWindow);
    onEach('.taskbar-btn', window.toggleTaskbarWindow);

    // opts.simple: a window of an ordinary page (the mail writing window), not a desktop one. It keeps its CSS position, only moves and
    // resizes, remembers just left/top/width/height (never "open"/"maximized"), and does nothing on phones where CSS makes it full screen.
    const makeWindowInteractive = (winEl, id, opts = {}) => {
        const simple = !!opts.simple;
        const phone = () => simple && window.matchMedia('(max-width: 760px)').matches;
        const front = () => { if (!simple) window.bringToFront(winEl); };
        const save = () => {
            if (!simple) return saveWindowState(winEl);
            writeSavedWindowState(id, { left: winEl.style.left, top: winEl.style.top, width: winEl.style.width, height: winEl.style.height });
        };
        // from CSS anchoring (right/bottom) to plain left/top/width: what the drag and the resize below work on
        const pin = (withHeight) => {
            if (!simple) return;
            const r = winEl.getBoundingClientRect();
            winEl.style.right = winEl.style.bottom = 'auto';
            winEl.style.left = r.left + 'px'; winEl.style.top = r.top + 'px'; winEl.style.width = r.width + 'px';
            if (withHeight) winEl.style.height = r.height + 'px';
        };
        if (!simple) winEl.style.position = 'absolute';

        const header = winEl.querySelector(opts.header || '.window-header') || winEl.firstElementChild;
        // The title bar never ends outside the area of the windows: from there the window could not be moved nor closed
        const keepReachable = () => {
            const left = parseInt(winEl.style.left, 10), top = parseInt(winEl.style.top, 10);
            if (phone() || isNaN(left) || isNaN(top)) return;
            const area = simple ? null : winEl.parentElement, w = area ? area.clientWidth : innerWidth, h = area ? area.clientHeight : innerHeight;
            if (!w || !h) return;
            const width = parseInt(winEl.style.width, 10) || winEl.offsetWidth || 280;
            winEl.style.left = Math.max(120 - width, Math.min(left, w - 80)) + 'px';
            winEl.style.top = Math.max(0, Math.min(top, h - 40)) + 'px';
        };

        // Dropped on the left or right edge: half of the screen; on the top edge: all of it
        const edge = (e) => {
            const a = winEl.parentElement.getBoundingClientRect();
            return e.clientX <= a.left + 4 ? 'left' : e.clientX >= a.right - 4 ? 'right' : e.clientY <= a.top + 1 ? 'top' : '';
        };
        const snap = (side) => { if (side === 'top') winEl.classList.add('maximized'); else if (side) half(winEl, side); };

        const savedState = readSavedWindowState(id);
        if (simple && savedState && !phone()) {
            const w = Math.min(parseInt(savedState.width, 10) || 0, innerWidth), h = Math.min(parseInt(savedState.height, 10) || 0, innerHeight);
            if (w >= 280) winEl.style.width = w + 'px';
            if (h >= 180) winEl.style.height = h + 'px';
            if (savedState.left && savedState.top) {   // keep part of the title bar on the screen, whatever the screen is now
                winEl.style.right = winEl.style.bottom = 'auto';
                winEl.style.left = savedState.left;
                winEl.style.top = savedState.top;
                keepReachable();
            }
        } else if (savedState && !simple) {
            if (savedState.left) winEl.style.left = savedState.left;
            if (savedState.top) winEl.style.top = savedState.top;
            if (savedState.width) winEl.style.width = savedState.width;
            if (savedState.height) winEl.style.height = savedState.height;
            keepReachable();
            if (savedState.zIndex) {
                winEl.style.zIndex = savedState.zIndex;
                topZIndex = Math.max(topZIndex, parseInt(savedState.zIndex, 10));
            }
            if (savedState.isMaximized) winEl.classList.add('maximized');

            if (savedState.isMin) winEl.dataset.min = '1';
            const open = savedState.isOpen && !savedState.isMin && !isPhone.matches;
            winEl.classList.toggle('hidden', !open);
            winEl.style.display = open ? 'flex' : 'none';
            if (savedState.isOpen && !isPhone.matches) page(winEl, true);
        }

        // Without a mouse a window cannot be moved: it never goes past the edge of the area (a phone on its side)
        if (!simple && window.matchMedia('(pointer: coarse)').matches) {
            winEl.style.maxWidth = `max(280px, 100% - ${winEl.style.left || '0px'})`;
            winEl.style.maxHeight = `max(180px, 100% - ${winEl.style.top || '0px'})`;
        }

        winEl.addEventListener('mousedown', front);

        if (header) {
            header.style.cursor = 'move';
            header.style.userSelect = 'none';

            let isDragging = false;
            let startX, startY, startLeft, startTop;

            header.addEventListener('mousedown', (e) => {
                if (['INPUT', 'BUTTON', 'A', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || phone() || (simple && e.button !== 0)) return;
                if (simple) e.preventDefault();   // no text selection while dragging
                pin(false);
                document.body.classList.add('os-drag');   // a page inside a window would swallow the mouse

                isDragging = true;
                startX = e.clientX;
                startY = e.clientY;
                startLeft = winEl.offsetLeft;
                startTop = winEl.offsetTop;

                const onMouseMove = (moveEvent) => {
                    if (!isDragging) return;
                    const dx = moveEvent.clientX - startX;
                    const dy = moveEvent.clientY - startY;
                    if (!simple && (winEl.dataset.free || winEl.classList.contains('maximized'))) {   // it was filling the screen, or half of it: its own size again, under the mouse
                        if (Math.hypot(dx, dy) < 5) return;   // a click, or the first of two
                        const from = winEl.getBoundingClientRect(), part = (startX - from.left) / from.width;
                        winEl.classList.remove('maximized');
                        if (winEl.dataset.free) [winEl.style.width, winEl.style.height] = JSON.parse(winEl.dataset.free);
                        delete winEl.dataset.free;
                        startLeft = startX - winEl.parentElement.getBoundingClientRect().left - winEl.offsetWidth * part;
                        startTop = 0;
                    }
                    winEl.style.left = `${startLeft + dx}px`;
                    winEl.style.top = `${startTop + dy}px`;
                    if (!simple) preview(edge(moveEvent));
                };

                const onMouseUp = (up) => {
                    isDragging = false;
                    document.body.classList.remove('os-drag');
                    preview('');
                    if (!simple && !winEl.classList.contains('maximized')) snap(edge(up));
                    keepReachable();
                    save();
                    document.removeEventListener('mousemove', onMouseMove);
                    document.removeEventListener('mouseup', onMouseUp);
                };

                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
            });
        }

        const handles = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
        handles.forEach(dir => {
            const handle = document.createElement('div');
            handle.className = `resize-handle resize-${dir}`;
            winEl.appendChild(handle);

            handle.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                e.preventDefault();
                if (phone()) return;

                front();
                pin(true);
                document.body.classList.add('os-drag');

                const startX = e.clientX;
                const startY = e.clientY;
                const startW = winEl.offsetWidth;
                const startH = winEl.offsetHeight;
                const startLeft = winEl.offsetLeft;
                const startTop = winEl.offsetTop;

                const onResize = (moveEvent) => {
                    const dx = moveEvent.clientX - startX;
                    const dy = moveEvent.clientY - startY;

                    if (dir.includes('e')) winEl.style.width = `${Math.max(280, startW + dx)}px`;
                    if (dir.includes('s')) winEl.style.height = `${Math.max(180, startH + dy)}px`;
                    
                    if (dir.includes('w')) {
                        const newW = Math.max(280, startW - dx);
                        winEl.style.width = `${newW}px`;
                        winEl.style.left = `${startLeft + (startW - newW)}px`;
                    }
                    if (dir.includes('n')) {
                        const newH = Math.max(180, startH - dy);
                        winEl.style.height = `${newH}px`;
                        winEl.style.top = `${startTop + (startH - newH)}px`;
                    }
                };

                const stopResize = () => {
                    document.body.classList.remove('os-drag');
                    keepReachable();
                    save();
                    document.removeEventListener('mousemove', onResize);
                    document.removeEventListener('mouseup', stopResize);
                };

                document.addEventListener('mousemove', onResize);
                document.addEventListener('mouseup', stopResize);
            });
        });
    };

    window.makeWindowInteractive = makeWindowInteractive;   // pages with their own window call it with {simple: true}

    document.querySelectorAll('.draggable-window').forEach((el, index) => {
        const windowId = el.id || `win_${index}`;
        makeWindowInteractive(el, windowId);
    });

    paintBar();
});
