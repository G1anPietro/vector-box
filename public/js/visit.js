// public/js/visit.js — tells the server about a visit (api/visit.php), from every page. Most of what asks for a page is a program that pretends to be a
// browser and reads only the HTML: a visit counts when somebody touches the page (finger, mouse, keys) or keeps it in front of them for ten seconds.
(() => {
    try {
        if (window.vbVisit || navigator.webdriver) return;
        window.vbVisit = true;
        const EVENTS = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown'], page = location.href, path = location.pathname;
        let from = '', seen = 0;
        try { from = new URL(document.referrer).host; } catch (e) { /* none: the usual case */ }
        const touch = (e) => { if (e.isTrusted && (e.type !== 'pointermove' || e.movementX || e.movementY)) send(); };   // a browser makes a move with no movement by itself, when the page is drawn under the pointer
        const timer = setInterval(() => { if (document.visibilityState === 'visible' && ++seen >= 10) send(); }, 1000);
        function send() {
            clearInterval(timer);
            EVENTS.forEach((n) => removeEventListener(n, touch, true));
            // referrer: the address the page was opened with, a game takes the code of the room away from it
            fetch('/api/visit.php?p=' + encodeURIComponent(path) + (from && from !== location.host ? '&r=' + encodeURIComponent(from) : ''), { credentials: 'same-origin', keepalive: true, cache: 'no-store', referrer: page }).catch(() => {});
        }
        EVENTS.forEach((n) => addEventListener(n, touch, { capture: true, passive: true }));
    } catch (e) { /* never break the page */ }
})();
