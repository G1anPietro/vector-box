// js/anno.js — pages/anno.php: the two buttons that scroll the cards, and the picture of the last card (canvas, made in the browser: nothing is sent).
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const strip = $('strip');
    if (!strip) return;
    const step = (dir) => strip.scrollBy({ left: dir * (strip.firstElementChild.offsetWidth + 14), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('prev').addEventListener('click', () => step(-1));
    $('next').addEventListener('click', () => step(1));
    const edges = () => {
        $('prev').disabled = strip.scrollLeft < 4;
        $('next').disabled = strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 4;
    };
    strip.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    edges();

    const cv = $('pic');
    if (!cv) return;
    const p = JSON.parse(cv.dataset.pic), g = cv.getContext('2d'), W = cv.width, H = cv.height;
    /** Text that never goes past the width: the font shrinks until it fits. */
    const text = (s, x, y, size, weight, colour, max) => {
        do { g.font = `${weight} ${size}px Onest, system-ui, sans-serif`; size -= 2; } while (g.measureText(s).width > max && size > 16);
        g.fillStyle = colour;
        g.fillText(s, x, y);
    };
    const draw = () => {
        const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(n).trim();
        g.fillStyle = c('--night'); g.fillRect(0, 0, W, H);
        g.fillStyle = c('--win'); g.beginPath(); g.roundRect(50, 50, W - 100, H - 100, 36); g.fill();
        g.fillStyle = c('--bar'); g.beginPath(); g.roundRect(50, 50, W - 100, 90, [36, 36, 0, 0]); g.fill();
        text(p.name, 100, 108, 38, 700, c('--ink'), W - 200);
        text(p.title, 100, 250, 72, 800, c('--ink'), W - 200);
        const rowH = Math.min(170, (H - 450) / p.lines.length);
        p.lines.forEach(([n, label], i) => {
            const y = 300 + rowH * i;
            text(n, 100, y + 90, 92, 800, c('--link'), 330);
            text(label, 450, y + 84, 42, 600, c('--ink'), W - 550);
        });
        text('talvera.site', 100, H - 95, 34, 700, c('--ink-2'), W - 200);
    };
    draw();
    document.fonts.load('800 72px Onest').then(draw, () => {});
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });   // night mode switched

    const blob = () => new Promise((res) => cv.toBlob(res, 'image/png'));
    $('save').addEventListener('click', async () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(await blob());
        a.download = p.file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    });
    const files = (b) => ({ files: [new File([b], p.file, { type: 'image/png' })] });
    if (navigator.canShare && navigator.canShare(files(new Blob(['x'])))) {
        $('share').hidden = false;
        $('share').addEventListener('click', async () => { try { await navigator.share(files(await blob())); } catch (e) { /* closed by the user */ } });
    }
})();
