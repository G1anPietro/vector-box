// js/scrivania.js — the windows of the "desktop" look: a button rolls a window up, and with a mouse the title bar drags it around.
// Nothing is remembered: opening the page again puts the desk in order.
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it';

    // The search boxes (js/giochi.js, js/strumenti.js): every typed word must be in the text; accents, apostrophes and full stops do not count, "forza4" is "forza 4".
    const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/(\p{L})(?=\p{N})/gu, '$1 ');
    window.vbFind = (text, typed) => { const t = plain(text); return plain(typed).split(/\s+/).every((w) => t.includes(w)); };

    // Private messages not read yet and matches where it is my turn: the numbers in the bar (and in the list of the desktop's apps). One small request when the page opens, then one a minute while somebody looks at it.
    const bar = document.querySelector('.deskbar .dmcount'), turns = document.querySelector('.deskbar .turncount');
    if (bar) {
        const url = new URL('../api/dm.php?action=unread', bar.href), app = document.querySelector('#tb-win-dm .unread-badge');
        let last = 0;
        const ask = async () => {
            last = Date.now();
            try {
                const all = await (await fetch(url, { cache: 'no-store' })).json(), n = all.unread || 0, shown = n > 99 ? '99+' : String(n);
                turns.hidden = !all.turns;
                turns.querySelector('b').textContent = all.turns || '';
                turns.setAttribute('aria-label', (it ? 'Partite che aspettano te: ' : 'Matches waiting for you: ') + (all.turns || 0));
                bar.hidden = !n;
                bar.querySelector('b').textContent = shown;
                bar.setAttribute('aria-label', (it ? 'Messaggi privati non letti: ' : 'Unread private messages: ') + n);
                if (app) { app.hidden = !n; app.textContent = shown; app.setAttribute('aria-label', it ? n + ' non letti' : n + ' unread'); }
            } catch (e) { /* offline: the next round */ }
        };
        const tick = () => { if (!document.hidden && Date.now() - last > 55000) ask(); };
        window.vbDmUnread = ask;   // js/dm.js: something was just read
        ask();
        setInterval(tick, 60000);
        document.addEventListener('visibilitychange', tick);
    }

    let top = 1;
    document.querySelectorAll('.win > .winbar').forEach((bar) => {
        const win = bar.parentElement, name = bar.textContent.trim();
        const roll = document.createElement('button');
        roll.type = 'button';
        const paint = () => {
            const up = win.classList.contains('rolled');
            roll.setAttribute('aria-expanded', String(!up));
            roll.setAttribute('aria-label', (up ? (it ? 'Apri: ' : 'Open: ') : (it ? 'Riduci: ' : 'Roll up: ')) + name);
        };
        roll.addEventListener('click', () => { win.classList.toggle('rolled'); paint(); });
        paint();
        bar.append(roll);

        let x = 0, y = 0;
        bar.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'mouse' || e.button || e.target.closest('button') || innerWidth < 900) return;
            e.preventDefault();
            const r = bar.getBoundingClientRect(), sx = e.clientX - x, sy = e.clientY - y;
            const minX = x - r.right + 120, maxX = x + innerWidth - r.left - 120, minY = y - r.top - scrollY + 56;   // the bar stays within reach
            win.style.zIndex = ++top;
            bar.setPointerCapture(e.pointerId);
            const move = (m) => {
                x = Math.max(minX, Math.min(maxX, m.clientX - sx)); y = Math.max(minY, m.clientY - sy);
                win.style.translate = `${x}px ${y}px`;
            };
            bar.addEventListener('pointermove', move);
            bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', move), { once: true });
        });
    });
})();
