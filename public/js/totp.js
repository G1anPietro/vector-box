// js/totp.js — the admin's two-step login settings (Account page). Everything is drawn with textContent: nothing from the server is HTML.
(() => {
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        off: 'Spento. Con la verifica in due passaggi, la password da sola non basta per entrare.', on: (n) => 'Attivo. Codici di emergenza rimasti: ' + n + '.',
        start: 'Attiva', key: 'Chiave da inserire nell’app (Aegis, Google Authenticator…):', open: 'Apri nell’app', copyKey: 'Copia la chiave', copyCodes: 'Copia i codici', copyLink: 'Copia il link', copied: 'Copiato', qr: 'Oppure inquadra il QR con l’app (da un altro dispositivo):', code: 'Codice a 6 cifre', confirm: 'Conferma',
        saveCodes: 'Codici di emergenza: salvali ADESSO in un posto sicuro, ognuno vale una volta sola e non si rivedono.', pw: 'Password', newCodes: 'Nuovi codici di emergenza', off2: 'Disattiva', err: 'Non è andata: controlla i dati.', wait: 'Riprova tra qualche minuto.' }
      : {
        off: 'Off. With two-step login, the password alone is not enough to get in.', on: (n) => 'On. Backup codes left: ' + n + '.',
        start: 'Turn on', key: 'Key to enter in the app (Aegis, Google Authenticator…):', open: 'Open in app', copyKey: 'Copy the key', copyCodes: 'Copy the codes', copyLink: 'Copy the link', copied: 'Copied', qr: 'Or scan the QR with the app (from another device):', code: '6-digit code', confirm: 'Confirm',
        saveCodes: 'Backup codes: save them NOW somewhere safe, each works once and they are never shown again.', pw: 'Password', newCodes: 'New backup codes', off2: 'Turn off', err: 'That did not work: check the details.', wait: 'Try again in a few minutes.' };
    const $ = (id) => document.getElementById(id);
    const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } n.append(...kids); return n; };
    const field = (id, label, type = 'text', extra = {}) => el('label', { for: id, class: 'field' }, label, el('input', Object.assign({ id, type, class: 'input' }, extra)));
    const btn = (text, fn, cls = 'btn ghost') => { const b = el('button', { type: 'button', class: cls, text }); b.addEventListener('click', fn); return b; };
    async function api(body) {
        const r = await fetch('../api/totp.php', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
        const j = await r.json().catch(() => ({ success: false }));
        j.status = r.status;
        return j;
    }
    // the site blocks text selection on its pages (layout.css), so the key gets user-select: text AND a copy button
    async function copy(text, button) {
        try { await navigator.clipboard.writeText(text); }
        catch (e) {                                                        // old browser or no permission: select it in a temporary field and copy
            const t = el('textarea', { style: 'position:fixed;opacity:0;' }); t.value = text; document.body.append(t); t.select();
            try { document.execCommand('copy'); } catch (e2) { /* nothing more to try: the key stays visible to read */ }
            t.remove();
        }
        const old = button.textContent; button.textContent = T.copied; setTimeout(() => { button.textContent = old; }, 1500);
    }
    function qrBox(uri) {
        if (typeof qrcode !== 'function') return el('span');
        try {
            const q = qrcode(0, 'M'); q.addData(uri); q.make();
            const svg = new DOMParser().parseFromString(q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }), 'image/svg+xml').documentElement;
            svg.setAttribute('style', 'display:block;width:200px;height:200px;');
            svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'QR');
            return el('div', {}, el('p', { class: 'hint', text: T.qr }), el('div', { style: 'background:#fff;padding:8px;display:inline-block;' }, document.importNode(svg, true)));
        } catch (e) { return el('span'); }
    }
    const say = (msg) => { $('totp-state').textContent = msg; };
    function showCodes(codes) {
        const pre = el('pre', { class: 'codes', text: codes.join('\n') });
        $('totp-body').replaceChildren(el('p', { class: 'hint', text: T.saveCodes }), pre, btn(T.copyCodes, (e) => copy(codes.join('\n'), e.target)), btn('OK', render, 'btn'));
    }
    async function render() {
        const s = await api();
        if (!s.success) return;
        const body = $('totp-body');
        if (!s.enabled) {
            say(T.off);
            const pw0 = field('totp-pw0', T.pw, 'password', { autocomplete: 'current-password' });
            body.replaceChildren(pw0, btn(T.start, async () => {
                const d = await api({ action: 'begin', password: $('totp-pw0').value });
                if (!d.success) { say(d.status === 429 ? T.wait : T.err); return; }
                const link = el('a', { href: d.uri, text: T.open, class: 'btn ghost' });
                const input = field('totp-code', T.code, 'text', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '8' });
                const keyLine = el('pre', { class: 'codes', text: d.secret.replace(/(.{4})/g, '$1 ').trim() });
                const cKey = btn(T.copyKey, () => copy(d.secret, cKey)), cLink = btn(T.copyLink, () => copy(d.uri, cLink));
                body.replaceChildren(el('p', { class: 'hint', text: T.key }), keyLine, cKey, el('br'), link, el('br'), cLink, qrBox(d.uri), input,
                    btn(T.confirm, async () => {
                        const c = await api({ action: 'confirm', code: $('totp-code').value });
                        if (c.success) { say(''); showCodes(c.backup_codes); } else say(c.status === 429 ? T.wait : T.err);
                    }, 'btn'));
            }, 'btn'));
            return;
        }
        say(T.on(s.backup_left));
        const pw = field('totp-pw', T.pw, 'password', { autocomplete: 'current-password' });
        const cd = field('totp-code2', T.code, 'text', { inputmode: 'text', autocomplete: 'one-time-code', maxlength: '16' });
        const proof = () => ({ password: $('totp-pw').value, code: $('totp-code2').value });
        body.replaceChildren(pw, cd,
            btn(T.newCodes, async () => { const d = await api(Object.assign({ action: 'backup' }, proof())); if (d.success) { say(''); showCodes(d.backup_codes); } else say(d.status === 429 ? T.wait : T.err); }),
            btn(T.off2, async () => { const d = await api(Object.assign({ action: 'disable' }, proof())); if (d.success) render(); else say(d.status === 429 ? T.wait : T.err); }, 'btn ghost danger'));
    }
    render();
})();
