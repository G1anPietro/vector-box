// js/passkey.js — passkeys: the "Sign in with a passkey" button (login page) and the list to add/remove them (Account page).
// Everything from the server is drawn with textContent. Without WebAuthn support (old browser, no secure connection) both parts hide themselves.
(() => {
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        signin: 'Accedi con una passkey', working: 'Un attimo…', fail: 'Non è andata: riprova, oppure usa la password.', cancelled: 'Annullato.', wait: 'Troppi tentativi: riprova tra qualche minuto.',
        none: 'Nessuna passkey ancora.', used: 'ultimo uso', never: 'mai usata', added: 'aggiunta',
        name: 'Nome del dispositivo (facoltativo)', pw: 'Password, per confermare', add: 'Aggiungi una passkey su questo dispositivo', del: 'Rimuovi', ok: 'Passkey aggiunta.', pwBad: 'La password non è giusta.', code: 'Codice dell’accesso in due passaggi', codeBad: 'Il codice non è giusto, o è già stato usato: aspetta il prossimo.', dup: 'Questo dispositivo è già registrato.',
        full: 'Hai già troppe passkey: rimuovine una.', unsupported: 'Questo browser non supporta le passkey.', defName: 'Passkey' }
      : {
        signin: 'Sign in with a passkey', working: 'One moment…', fail: 'That did not work: try again, or use your password.', cancelled: 'Cancelled.', wait: 'Too many tries: try again in a few minutes.',
        none: 'No passkeys yet.', used: 'last used', never: 'never used', added: 'added',
        name: 'Device name (optional)', pw: 'Password, to confirm', add: 'Add a passkey on this device', del: 'Remove', ok: 'Passkey added.', pwBad: 'The password is not right.', code: 'Two-step login code', codeBad: 'The code is not right, or already used: wait for the next one.', dup: 'This device is already registered.',
        full: 'You already have too many passkeys: remove one.', unsupported: 'This browser does not support passkeys.', defName: 'Passkey' };
    const supported = !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && navigator.credentials.get);
    const enc = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const dec = (str) => { str = str.replace(/-/g, '+').replace(/_/g, '/'); str += '='.repeat((4 - str.length % 4) % 4); const bin = atob(str); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a.buffer; };
    const $ = (id) => document.getElementById(id);
    const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } n.append(...kids); return n; };
    async function api(body) {
        const r = await fetch('../api/passkeys.php', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
        const j = await r.json().catch(() => ({ success: false }));
        j.status = r.status;
        return j;
    }
    const failText = (e, j) => (e && e.name === 'NotAllowedError') ? T.cancelled : (j && j.status === 429) ? T.wait : (j && j.code === 'BAD_CODE') ? T.codeBad : (j && j.status === 403) ? T.pwBad : (j && j.status === 409) ? (j.code === 'LIMIT' ? T.full : T.dup) : T.fail;

    // ---- login page ----
    const loginBtn = $('passkey-login');
    if (loginBtn) {
        if (!supported) { loginBtn.hidden = true; }
        else loginBtn.addEventListener('click', async () => {
            const note = $('passkey-note'); note.textContent = T.working; loginBtn.disabled = true;
            let j = null;
            try {
                const b = await api({ action: 'login_begin' });
                if (!b.success) { j = b; throw new Error('begin'); }
                const pk = b.publicKey; pk.challenge = dec(pk.challenge);
                const c = await navigator.credentials.get({ publicKey: pk });
                const r = c.response;
                j = await api({ action: 'login_finish', credential: { rawId: enc(c.rawId), response: { clientDataJSON: enc(r.clientDataJSON), authenticatorData: enc(r.authenticatorData), signature: enc(r.signature) } } });
                if (j.success) { location.href = loginBtn.dataset.next || '../index.php'; return; }
                throw new Error('finish');
            } catch (e) { note.textContent = failText(e, j); }
            loginBtn.disabled = false;
        });
    }

    // ---- account page ----
    const body = $('passkeys-body');
    if (body) {
        const say = (m) => { $('passkeys-state').textContent = m; };
        const day = (t) => new Date(t * 1000).toLocaleDateString(it ? 'it-IT' : 'en-GB');
        async function render() {
            if (!supported) { say(T.unsupported); return; }
            const s = await api();
            if (!s.success) return;
            const list = el('div', { class: 'pk-list' });
            for (const p of s.passkeys) {
                const del = el('button', { type: 'button', class: 'btn ghost danger', text: T.del });
                del.addEventListener('click', async () => { del.disabled = true; await api({ action: 'delete', id: p.id }); render(); });
                list.append(el('div', { class: 'pk-row' }, el('span', { class: 'pk-name', text: p.name }), el('span', { class: 'hint', text: T.added + ' ' + day(p.created_at) + ' · ' + (p.last_used ? T.used + ' ' + day(p.last_used) : T.never) }), del));
            }
            const name = el('input', { id: 'pk-name', type: 'text', class: 'input', maxlength: '40', placeholder: T.name, autocomplete: 'off' });
            const pw = el('input', { id: 'pk-pw', type: 'password', class: 'input', placeholder: T.pw, autocomplete: 'current-password' });
            const code = el('input', { id: 'pk-code', type: 'text', class: 'input', placeholder: T.code, 'aria-label': T.code, autocomplete: 'one-time-code', maxlength: '20' });
            const add = el('button', { type: 'button', class: 'btn', text: T.add });
            add.addEventListener('click', async () => {
                say(T.working); add.disabled = true;
                let j = null;
                try {
                    const b = await api({ action: 'register_begin', password: pw.value, code: code.value });
                    if (!b.success) { j = b; throw new Error('begin'); }
                    const pk = b.publicKey; pk.challenge = dec(pk.challenge); pk.user.id = dec(pk.user.id);
                    pk.excludeCredentials = (pk.excludeCredentials || []).map((c) => ({ type: c.type, id: dec(c.id) }));
                    const c = await navigator.credentials.create({ publicKey: pk });
                    j = await api({ action: 'register_finish', name: name.value.trim() || T.defName, credential: { response: { clientDataJSON: enc(c.response.clientDataJSON), attestationObject: enc(c.response.attestationObject) } } });
                    if (!j.success) throw new Error('finish');
                    await render(); say(T.ok); return;
                } catch (e) { say(failText(e, j)); }
                add.disabled = false;
            });
            say(s.passkeys.length ? '' : T.none);
            body.replaceChildren(list, name, pw, ...(s.needs_code ? [code] : []), add);
        }
        render();
    }
})();
