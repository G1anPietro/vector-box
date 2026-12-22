// js/offline.js — on the games that can be played without internet: saves the page and its files on the phone (pages/giochi-sw.js)
// and shows an "Install" button where the browser allows it (Android, desktop; on an iPhone it is Share > Add to Home Screen).
(() => {
    'use strict';
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', async () => {
            try {
                const reg = await navigator.serviceWorker.register('giochi-sw.js', { scope: location.pathname });
                setTimeout(() => {   // the files asked for a moment later (word lists, fonts) are in the list too
                    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin + '/'));
                    (reg.active || reg.waiting || reg.installing).postMessage({ keep: [location.href, ...files] });
                }, 2500);
            } catch (e) { /* private window or no storage: the game simply needs the network */ }
        });
    }
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        if (document.getElementById('vb-install')) return;
        const it = document.documentElement.lang === 'it';
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'vb-install';
        b.textContent = it ? 'Installa sul telefono (funziona anche senza internet)' : 'Install it (works without internet too)';
        b.style.cssText = 'display:block;margin:24px auto;padding:10px 18px;min-height:44px;max-width:92%;border:1px solid currentColor;border-radius:8px;background:none;color:inherit;font:inherit;font-weight:700;cursor:pointer';
        b.addEventListener('click', async () => { b.remove(); await e.prompt(); });
        const guide = document.querySelector('.vb-guide');
        if (guide) guide.before(b); else (document.querySelector('main') || document.body).append(b);
    });
})();
