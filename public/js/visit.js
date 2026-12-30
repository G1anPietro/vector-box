// public/js/visit.js — tells the server about a visit to a static page (see api/visit.php).
(() => {
    try {
        let from = '';
        try { from = new URL(document.referrer).host; } catch (e) { /* none: the usual case */ }
        fetch('../api/visit.php?p=' + encodeURIComponent(location.pathname) + (from && from !== location.host ? '&r=' + encodeURIComponent(from) : ''), { credentials: 'same-origin', keepalive: true, cache: 'no-store' }).catch(() => {});
    } catch (e) { /* never break the page */ }
})();
