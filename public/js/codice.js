// js/codice.js — the "I have a code" form (index.php and pages/giochi.php): the server says which game the room is, and that page finds the
// phone already inside (same keys as js/spia/app.js).
(() => {
    'use strict';
    const base = new URL('..', document.currentScript.src).href, it = document.documentElement.lang === 'it';
    const form = document.getElementById('code');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button'), msg = document.getElementById('code-msg');
        btn.disabled = true; msg.textContent = '';
        try {
            const r = await fetch(base + 'api/spia.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'join', code: document.getElementById('room').value }) });
            const d = await r.json();
            if (d.success) {
                localStorage.setItem(d.game + '_token', JSON.stringify(d.token));
                localStorage.setItem(d.game + '_mode', '"online"');
                localStorage.removeItem(d.game + '_state');   // the copy of an older room
                location.href = base + 'pages/' + d.game + (d.game === 'nascondino' ? '.php' : '.html');
                return;
            }
            msg.textContent = { room_not_found: it ? 'Nessuna stanza con questo codice: ricontrolla le 4 lettere.' : 'No room with this code: check the 4 letters.',
                room_full: it ? 'La stanza è piena.' : 'The room is full.',
                slow_down: it ? 'Troppi tentativi: aspetta qualche minuto.' : 'Too many tries: wait a few minutes.' }[d.error] || (it ? 'Non riesco a entrare: riprova.' : 'Could not join: try again.');
        } catch (err) { msg.textContent = it ? 'Niente connessione: riprova.' : 'No connection: try again.'; }
        btn.disabled = false;
    });
})();
