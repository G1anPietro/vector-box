// public/js/window_manager.js
document.addEventListener("DOMContentLoaded", () => {
    let topZIndex = 100;

    const readSavedWindowState = (winId) => {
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
            isOpen: !isHidden,
            isMaximized: isMaximized
        };
        writeSavedWindowState(id, state);
    };

    // desktop.php on a phone (the same width as in css/os.css): the list of the apps is the first screen, one app at a time covers it, and "back" returns to the list
    const isPhone = window.matchMedia('(max-width: 768px)');
    const mark = (winId, open) => {
        const btn = document.getElementById('tb-' + winId);
        if (!btn) return;
        btn.classList.toggle('active', open);
        btn.setAttribute('aria-pressed', String(open));
    };

    window.bringToFront = (winEl) => {
        if (!winEl) return;
        topZIndex++;
        winEl.style.zIndex = topZIndex;
        winEl.classList.remove('hidden');
        winEl.style.display = 'flex';
        document.querySelectorAll('.m-active').forEach((w) => w.classList.remove('m-active'));
        winEl.classList.add('m-active');
        mark(winEl.id, true);
        if (isPhone.matches && !document.body.classList.contains('m-open')) {
            document.body.classList.add('m-open');
            history.pushState({ app: winEl.id }, '');
            winEl.querySelector('.win-btn-back')?.focus();
        }

        saveWindowState(winEl);
    };

    window.addEventListener('popstate', () => {
        if (!document.body.classList.contains('m-open')) return;
        document.body.classList.remove('m-open');
        const win = document.querySelector('.m-active');
        if (!win) return;
        window.closeWindow(win.id);   // closed, not only covered: the messages of a window nobody sees must not become "read"
        document.getElementById('tb-' + win.id)?.focus();
    });

    window.openWindow = (winId) => window.bringToFront(document.getElementById(winId));

    window.closeWindow = (winId) => {
        const win = document.getElementById(winId);
        if (win) {
            win.classList.add('hidden');
            win.style.display = 'none';
            saveWindowState(win);
        }
        mark(winId, false);
    };

    window.toggleMaximize = (winId) => {
        const win = document.getElementById(winId);
        if (win) {
            win.classList.toggle('maximized');
            window.bringToFront(win);
        }
    };

    // The list of the apps: opens a window, brings up one that is behind another, closes the one in front
    window.toggleTaskbarWindow = (winId) => {
        const win = document.getElementById(winId);
        if (!win) return;
// with the same z-index the last one in the page is on top; the sort keeps that order
        const front = [...document.querySelectorAll('.draggable-window:not(.hidden)')].sort((a, b) => (+a.style.zIndex || 0) - (+b.style.zIndex || 0)).pop() === win;
        if (front && !isPhone.matches) window.closeWindow(winId); else window.openWindow(winId);
    };

    const onEach = (selector, action) => document.querySelectorAll(selector).forEach((btn) => btn.addEventListener('click', () => action(btn.closest('.draggable-window')?.id || btn.id.replace('tb-', ''))));
    onEach('.win-btn-back', () => history.back());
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

            if (savedState.isOpen === false) {
                winEl.classList.add('hidden');
                winEl.style.display = 'none';
                mark(id, false);
            } else if (savedState.isOpen === true) {
                winEl.classList.remove('hidden');
                winEl.style.display = 'flex';
                mark(id, true);
            }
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

                isDragging = true;
                startX = e.clientX;
                startY = e.clientY;
                startLeft = winEl.offsetLeft;
                startTop = winEl.offsetTop;

                const onMouseMove = (moveEvent) => {
                    if (!isDragging) return;
                    const dx = moveEvent.clientX - startX;
                    const dy = moveEvent.clientY - startY;
                    winEl.style.left = `${startLeft + dx}px`;
                    winEl.style.top = `${startTop + dy}px`;
                };

                const onMouseUp = () => {
                    isDragging = false;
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

    // the number of unread messages in the bar (js/scrivania.js) leads here
    if (document.getElementById('win-dm')) {
        if (location.hash === '#dm') window.openWindow('win-dm');
        document.querySelector('.dmcount')?.addEventListener('click', (e) => { e.preventDefault(); window.openWindow('win-dm'); });
    }
});