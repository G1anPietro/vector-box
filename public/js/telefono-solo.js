// js/telefono-solo.js — party games played on one phone alone, without a room: VBPhoneMatch(game, match) sends a copy of the match
// for the admin LIVE panel (spiaLocalSave in api/spia_lib.php; said in privacy.php); match = null: closed. Nobody waits for it, no error is shown.
(() => {
    'use strict';
    const API = '../api/spia.php', KEY = 'vb_phone_match';   // the id under which the server keeps the copy of this phone
    let next = '', sent = '', timer = null, free = 0, csrf = '';
    const plan = () => { if (!timer && next && next !== sent) timer = setTimeout(send, Math.max(0, free - Date.now())); };

    async function send() {
        const body = next;
        let ok = false;
        try {
            if (navigator.onLine) {
                csrf = csrf || (await (await fetch('../api/check_session.php', { credentials: 'same-origin', cache: 'no-store' })).json()).csrf_token;
                ok = (await fetch(API, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body })).ok;
            }
        } catch (e) { /* no network */ }
        if (ok) sent = body; else csrf = '';
        free = Date.now() + (ok ? 3000 : 30000);
        timer = null;
        plan();
    }

    window.VBPhoneMatch = (game, match) => {
        let id = null;
        try { id = localStorage.getItem(KEY); } catch (e) { /* private mode */ }
        if (!match && !id) return;
        if (!id) {
            id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
            try { localStorage.setItem(KEY, id); } catch (e) { return; }
        }
        next = JSON.stringify({ action: 'local_live', id, game, players: [], ...match });
        plan();
    };
    window.addEventListener('online', () => { clearTimeout(timer); timer = null; free = 0; plan(); });
})();
