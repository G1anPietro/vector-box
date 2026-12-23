// js/tema.js — night mode of the pages with the "desktop" look and of the class notes: the class "night" on <html>.
// It follows the device; the button of the bar (nightButton() in includes/scrivania.php) chooses by hand. Loaded in the <head> without defer: no white flash.
(() => {
    'use strict';
    const KEY = 'vb_night', root = document.documentElement, device = matchMedia('(prefers-color-scheme: dark)');
    let choice = null;   // '1', '0' or null = like the device
    const read = () => { try { choice = localStorage.getItem(KEY); } catch { /* storage blocked: the choice lasts for this page */ } };
    const paint = () => {
        const night = choice ? choice === '1' : device.matches;
        root.classList.toggle('night', night);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#241b33' : '#fffaf3');
        document.querySelector('.nightbtn')?.setAttribute('aria-pressed', String(night));
    };
    read(); paint();
    document.addEventListener('DOMContentLoaded', paint);
    device.addEventListener('change', paint);
    addEventListener('storage', (e) => { if (e.key === KEY) { read(); paint(); } });
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.nightbtn')) return;
        const night = !root.classList.contains('night');
        choice = night === device.matches ? null : night ? '1' : '0';   // the same as the device: follow it again
        try { if (choice) localStorage.setItem(KEY, choice); else localStorage.removeItem(KEY); } catch { /* as above */ }
        paint();
    });
})();
