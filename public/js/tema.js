// js/tema.js — night mode of the pages with the "desktop" look and of the class notes: the class "night" on <html>.
// It follows the device; the button of the bar (nightButton() in includes/scrivania.php) and the Appearance window of the desktop choose by hand. Loaded in the <head> without defer: no white flash.
(() => {
    'use strict';
    const KEY = 'vb_night', root = document.documentElement, device = matchMedia('(prefers-color-scheme: dark)');
    let choice = null;   // '1', '0' or null = like the device
    const read = () => { try { choice = localStorage.getItem(KEY); } catch { /* storage blocked: the choice lasts for this page */ } };
    const paint = () => {
        const night = root.matches('.cyber') || (choice ? choice === '1' : device.matches);   // Cyberpunk, a style of the operating system (js/os.js), is always dark
        root.classList.toggle('night', night);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#241b33' : '#fffaf3');
        document.querySelector('.nightbtn')?.setAttribute('aria-pressed', String(night));
        for (const r of document.querySelectorAll('[name="os-night"]')) r.checked = r.value === (choice ?? '');
    };
    const choose = (c) => {
        choice = c;
        try { if (c) localStorage.setItem(KEY, c); else localStorage.removeItem(KEY); } catch { /* storage blocked: as above */ }
        paint();
    };
    window.vbNight = paint;
    if (self !== top) try { parent.vbDress(root); } catch { /* not a window of the operating system */ }
    read(); paint();
    document.addEventListener('DOMContentLoaded', paint);
    device.addEventListener('change', paint);
    addEventListener('storage', (e) => { if (e.key === KEY) { read(); paint(); } });
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.nightbtn')) return;
        const night = !root.classList.contains('night');
        choose(night === device.matches ? null : night ? '1' : '0');   // the same as the device: follow it again
    });
    document.addEventListener('change', (e) => { if (e.target.name === 'os-night') choose(e.target.value || null); });
    // es, fr, de: js/lingue.js translates the English page, hidden until then (the same block is in js/i18n.js and js/spia/i18n.js)
    if (typeof location === 'undefined' || !document.documentElement) return;   // the tests read this file without a page
    const l = (/[?&]lang=([a-z]{2})/.exec(location.search) || /(?:^|;\s*)vb_lang=([a-z]{2})/.exec(document.cookie) || [])[1]
        || (navigator.languages || []).map((x) => x.slice(0, 2)).find((x) => ['en', 'it', 'es', 'fr', 'de'].includes(x));
    if (['es', 'fr', 'de'].includes(l) && document.documentElement.lang !== 'it' && !window.VBLingueOn) {
        window.VBLingueOn = true;
        document.documentElement.style.visibility = 'hidden'; setTimeout(() => { document.documentElement.style.visibility = ''; }, 1500);
        for (const f of ['lingue.js', `lingue/${l}.js`]) { const e = document.createElement('script'); e.async = false; e.src = new URL(f, document.currentScript.src).href; document.head.append(e); }
    }
})();
