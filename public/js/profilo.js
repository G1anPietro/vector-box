// js/profilo.js — pages/profilo.php: saves who sees my profile (api/profilo.php). csrf.js adds the token.
(() => {
    'use strict';
    const form = document.getElementById('vis-form'), msg = document.getElementById('vis-msg');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        msg.textContent = '';
        let ok = false;
        try {
            const r = await fetch('/api/profilo.php', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'settings', vis: form.vis.value, books: form.books.checked }) });
            ok = r.ok;
        } catch (err) { /* offline */ }
        msg.textContent = ok ? msg.dataset.ok : msg.dataset.bad;
    });
})();
