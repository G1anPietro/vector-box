// js/scrivania.js — the windows of the "desktop" look: a button rolls a window up, and with a mouse the title bar drags it around.
// Nothing is remembered: opening the page again puts the desk in order.
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it';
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
