// js/strumenti/segreto.js — "Self-destructing secret". Two screens in one file:
//   - #tool-segreto (strumenti.php?tool=segreto): write the text, encrypt it here, get the link pages/segreto.php?s=<id>#<key>;
//   - #segreto-view (pages/segreto.php): never opens by itself (link previews and mail scanners would burn it), reveals on click.
// Crypto (WebCrypto only): a random 256-bit key K and a 96-bit IV per secret, AES-256-GCM over the UTF-8 text. K travels only in the
// #fragment, which browsers never send to a server. With a passphrase: P = PBKDF2-SHA256(passphrase, random 16-byte salt, 600 000),
// and the AES key = HKDF-SHA256(K || P, salt, "vector-box secret v1"): the link alone or the passphrase alone opens nothing.
// The server stores ciphertext, iv and salt (api/segreto.php). Pure helpers in `api` (tests/strumenti-segreto.test.js).
(function () {
    'use strict';
    const C = globalThis.crypto;
    const MAX = 10240, ITER = 600000;
    const te = new TextEncoder();

    const b64u = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

    /** The AES-GCM key: K itself, or HKDF(K || PBKDF2(passphrase)) when there is a passphrase. */
    async function aesKey(raw, pass, salt) {
        if (!salt) return C.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
        const pk = await C.subtle.importKey('raw', te.encode(String(pass).normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
        const p = new Uint8Array(await C.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, pk, 256));
        const ikm = new Uint8Array(64); ikm.set(raw); ikm.set(p, 32);
        const hk = await C.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
        return C.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('vector-box secret v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    /** text (+ optional passphrase) -> {ct, iv, salt, key}, all base64url; salt is null without a passphrase. Throws 'empty' / 'big'. */
    async function seal(text, pass) {
        const data = te.encode(text);
        if (!data.length) throw new Error('empty');
        if (data.length > MAX) throw new Error('big');
        const raw = C.getRandomValues(new Uint8Array(32)), iv = C.getRandomValues(new Uint8Array(12));
        const salt = pass ? C.getRandomValues(new Uint8Array(16)) : null;
        const ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(raw, pass, salt), data));
        return { ct: b64u(ct), iv: b64u(iv), salt: salt && b64u(salt), key: b64u(raw) };
    }
    /** {ct, iv, salt} + the key from the link (+ passphrase) -> the text. Throws on a wrong key or passphrase (GCM checks the tag). */
    async function unseal(box, key, pass) {
        const raw = unb64u(key);
        if (raw.length !== 32) throw new Error('key');
        const salt = box.salt ? unb64u(box.salt) : null;
        const pt = await C.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(box.iv) }, await aesKey(raw, pass || '', salt), unb64u(box.ct));
        return new TextDecoder('utf-8', { fatal: true }).decode(pt);
    }
    /** The #fragment -> {key} (43 base64url chars) or {burn} ("burn=" + 22 chars), else null. */
    function parseFragment(hash) {
        const h = String(hash || '').replace(/^#/, '');
        if (/^[A-Za-z0-9_-]{43}$/.test(h)) return { key: h };
        const m = /^burn=([A-Za-z0-9_-]{22})$/.exec(h);
        return m ? { burn: m[1] } : null;
    }
    const byteLength = (text) => te.encode(text).length;

    const api = { seal, unseal, parseFragment, byteLength, b64u, unb64u, MAX, ITER };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const lang = document.documentElement.lang === 'it' ? 'it' : 'en';
    const T = lang === 'it' ? {
        text: 'Il segreto', ph: 'Una password, un codice, un indirizzo…', bytes: (n) => n.toLocaleString('it') + ' / 10 240 byte',
        ttl: 'Si distrugge comunque dopo', ttls: [[3600, '1 ora'], [86400, '1 giorno'], [604800, '7 giorni']],
        pass: 'Frase di accesso (facoltativa)', passHint: 'Se la metti, chi apre il link deve conoscerla: diglielo a voce o per un\'altra strada, non nello stesso messaggio.',
        create: 'Crea il link', busy: 'Cifro nel browser…', empty: 'Scrivi qualcosa prima.', big: 'Troppo lungo: al massimo 10 KB.',
        slow: 'Troppi segreti creati: riprova più tardi.', fail: 'Non è andata. Riprova tra poco.',
        link: 'Il link (si apre una volta sola)', copy: 'Copia', copied: 'Copiato', until: (d) => 'Scade il ' + d + ' se nessuno lo apre.',
        burnLink: 'Link per distruggerlo senza leggerlo (tienilo per te)', burnNow: 'Distruggilo adesso', burned: 'Distrutto: il link non apre più niente.',
        another: 'Nuovo segreto',
        how: 'Come funziona', howList: [
            'Il testo viene cifrato qui, nel tuo browser, con una chiave casuale nuova (AES-256-GCM).',
            'La chiave sta nel link dopo il #: quella parte i browser non la mandano mai al server. Il server riceve e conserva solo byte rimescolati, che senza la chiave non significano niente.',
            'Chi apre il link vede prima un bottone: il segreto non si apre da solo, perché le anteprime dei link nelle chat e i controlli antivirus delle e-mail lo brucerebbero.',
            'Al primo clic il server lo consegna e lo cancella nello stesso istante. Dopo, il link dice solo che è già stato letto.'],
        limits: 'Limiti', limitList: [
            'Chi ha il link completo per primo lo legge: mandalo solo alla persona giusta.',
            'Il link resta nella cronologia del browser e nella chat dove lo incolli: per questo funziona una volta sola.',
            'Se qualcuno lo apre prima del destinatario, il destinatario lo trova già bruciato: almeno te ne accorgi.',
            'Non sostituisce un gestore di password: serve a passare una cosa una volta, non a conservarla.'],
        // view page
        incomplete: 'Il link è incompleto: manca la parte dopo il #, che contiene la chiave. Copialo di nuovo per intero.',
        checking: 'Controllo…', gone: 'Questo segreto è già stato letto oppure è scaduto.',
        shared: 'Qualcuno ti ha mandato un segreto. Si può leggere una volta sola: quando lo apri, sul server viene distrutto.',
        needPass: 'Serve anche la frase di accesso che ti ha dato chi te l\'ha mandato.', reveal: 'Mostra il segreto (verrà distrutto)',
        opening: 'Apro…', wrongPass: 'Frase di accesso sbagliata. Il segreto è qui nella pagina: riprova senza chiuderla.', tryAgain: 'Riprova',
        badKey: 'Il link è rovinato: la chiave non corrisponde. Il segreto non si può più leggere.',
        done: 'Ecco il segreto. Sul server non esiste più: copialo adesso, quando chiudi la pagina è perso.',
        burnAsk: 'Questo link distrugge il segreto senza leggerlo.', burnBtn: 'Distruggi il segreto', make: 'Crea un segreto',
    } : {
        text: 'The secret', ph: 'A password, a code, an address…', bytes: (n) => n.toLocaleString('en') + ' / 10,240 bytes',
        ttl: 'Destroyed anyway after', ttls: [[3600, '1 hour'], [86400, '1 day'], [604800, '7 days']],
        pass: 'Passphrase (optional)', passHint: 'If you set one, whoever opens the link must know it: tell them by voice or another channel, not in the same message.',
        create: 'Create the link', busy: 'Encrypting in your browser…', empty: 'Write something first.', big: 'Too long: 10 KB at most.',
        slow: 'Too many secrets created: try again later.', fail: 'That did not work. Try again shortly.',
        link: 'The link (opens only once)', copy: 'Copy', copied: 'Copied', until: (d) => 'Expires on ' + d + ' if nobody opens it.',
        burnLink: 'Link to destroy it unread (keep it to yourself)', burnNow: 'Destroy it now', burned: 'Destroyed: the link opens nothing any more.',
        another: 'New secret',
        how: 'How it works', howList: [
            'The text is encrypted here, in your browser, with a brand-new random key (AES-256-GCM).',
            'The key sits in the link after the #: browsers never send that part to the server. The server receives and keeps only scrambled bytes, meaningless without the key.',
            'Whoever opens the link first sees a button: the secret does not open by itself, because link previews in chats and mail virus scanners would burn it.',
            'On the first click the server hands it over and deletes it in the same instant. After that, the link only says it was already read.'],
        limits: 'Limits', limitList: [
            'Whoever gets the full link first can read it: send it only to the right person.',
            'The link stays in the browser history and in the chat where you paste it: that is why it works only once.',
            'If someone opens it before the recipient, the recipient finds it already burnt: at least you find out.',
            'It is not a password manager: it is for passing something on once, not for keeping it.'],
        incomplete: 'This link is incomplete: the part after the #, which holds the key, is missing. Copy it again in full.',
        checking: 'Checking…', gone: 'This secret was already read or has expired.',
        shared: 'Someone shared a secret with you. It can be read only once: when you open it, it is destroyed on the server.',
        needPass: 'You also need the passphrase the sender gave you.', reveal: 'Reveal the secret (it will be destroyed)',
        opening: 'Opening…', wrongPass: 'Wrong passphrase. The secret is here in the page: try again without closing it.', tryAgain: 'Try again',
        badKey: 'This link is damaged: the key does not match. The secret cannot be read any more.',
        done: 'Here is the secret. It no longer exists on the server: copy it now, it is lost when you close the page.',
        burnAsk: 'This link destroys the secret without reading it.', burnBtn: 'Destroy the secret', make: 'Create a secret',
    };
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const button = (text, cls) => { const b = el('button', cls || 'btn', text); b.type = 'button'; return b; };
    const API = new URL('../../api/segreto.php', document.currentScript ? document.currentScript.src : location.href).href;
    const post = async (body) => {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
        return { status: r.status, j: await r.json().catch(() => ({})) };
    };
    async function copy(text, b) {
        try { await navigator.clipboard.writeText(text); } catch (e) { const t = el('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* text stays visible */ } t.remove(); }
        const old = b.textContent; b.textContent = T.copied; setTimeout(() => { b.textContent = old; }, 1500);
    }
    function field(label, input, id) { const l = el('label', 'field', label); l.htmlFor = id; input.id = id; return [l, input]; }
    function linkRow(label, url, id) {
        const inp = el('input', 'input sg-link'); inp.readOnly = true; inp.value = url;
        const b = button(T.copy, 'btn ghost'); b.addEventListener('click', () => copy(url, b));
        const row = el('div', 'sg-row'); row.append(inp, b);
        const [l] = field(label, inp, id);
        return [l, row];
    }
    function list(title, items) { const d = el('details', 'sg-how'), ul = el('ul'); d.append(el('summary', '', title), ul); items.forEach((t) => ul.appendChild(el('li', '', t))); return d; }

    // ---- create (strumenti.php?tool=segreto) ----
    const root = document.getElementById('tool-segreto');
    if (root) {
        const ta = el('textarea', 'input sg-text'); ta.rows = 6; ta.placeholder = T.ph; ta.spellcheck = false; ta.autocomplete = 'off';
        const count = el('p', 'hint sg-count', T.bytes(0));
        const ttl = el('select', 'input');
        for (const [v, t] of T.ttls) { const o = el('option', '', t); o.value = v; ttl.appendChild(o); }
        ttl.value = '86400';
        const pass = el('input', 'input'); pass.type = 'password'; pass.autocomplete = 'new-password';
        const go = button(T.create);
        const msg = el('p', 'hint sg-msg'); msg.setAttribute('role', 'status');
        const form = el('div', 'sg-form'), goRow = el('div', 'sg-row');
        goRow.appendChild(go);
        form.append(...field(T.text, ta, 'sg-text'), count, ...field(T.ttl, ttl, 'sg-ttl'), ...field(T.pass, pass, 'sg-pass'), el('p', 'hint', T.passHint), goRow, msg);
        const out = el('div', 'sg-out'); out.hidden = true;
        root.append(form, out, list(T.how, T.howList), list(T.limits, T.limitList));
        ta.addEventListener('input', () => { const n = byteLength(ta.value); count.textContent = T.bytes(n); count.classList.toggle('sg-over', n > MAX); });

        go.addEventListener('click', async () => {
            msg.textContent = T.busy; go.disabled = true;
            try {
                const box = await seal(ta.value, pass.value);
                const { status, j } = await post({ action: 'create', ct: box.ct, iv: box.iv, salt: box.salt, ttl: +ttl.value });
                if (status === 429) throw new Error('slow');
                if (!j.success) throw new Error(j.code === 'too_big' ? 'big' : 'fail');
                const page = new URL('segreto.php?s=' + j.id, location.href).href;
                const burnBtn = button(T.burnNow, 'btn ghost'), burnMsg = el('p', 'hint'), again = button(T.another, 'btn ghost');
                burnMsg.setAttribute('role', 'status');
                burnBtn.addEventListener('click', async () => {
                    burnBtn.disabled = true;
                    const r = await post({ action: 'burn', id: j.id, burn: j.burn }).catch(() => ({ j: {} }));
                    burnMsg.textContent = r.j.success || r.j.code === 'gone' ? T.burned : T.fail;
                    if (!r.j.success && r.j.code !== 'gone') burnBtn.disabled = false;
                });
                again.addEventListener('click', () => { out.hidden = true; out.replaceChildren(); form.hidden = false; ta.focus(); });
                const when = new Date(j.expires_at * 1000).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
                const actions = el('div', 'sg-row'); actions.append(burnBtn, again);
                out.replaceChildren(...linkRow(T.link, page + '#' + box.key, 'sg-made'), el('p', 'hint', T.until(when)),
                    ...linkRow(T.burnLink, page + '#burn=' + j.burn, 'sg-burn'), actions, burnMsg);
                ta.value = ''; pass.value = ''; count.textContent = T.bytes(0); msg.textContent = '';
                form.hidden = true; out.hidden = false;
                out.querySelector('.sg-link').select();
            } catch (e) {
                msg.textContent = T[e.message] || T.fail;
            }
            go.disabled = false;
        });
    }

    // ---- view (pages/segreto.php?s=<id>#<key>) ----
    const view = document.getElementById('segreto-view');
    if (view) {
        const id = new URLSearchParams(location.search).get('s') || '';
        const frag = parseFragment(location.hash);
        const msg = el('p', 'sg-msg'); msg.setAttribute('role', 'status');
        const make = el('a', '', T.make); make.href = 'strumenti.php?tool=segreto';
        const end = (text) => { msg.textContent = text; view.replaceChildren(msg, el('p', 'hint', null)); view.lastChild.appendChild(make); };
        if (!frag || !/^[A-Za-z0-9_-]{22}$/.test(id)) { end(T.incomplete); return; }
        // once used, the key (or burn token) leaves the address bar: a later screenshot or screen share does not show it
        const forget = () => history.replaceState(null, '', location.pathname);
        if (frag.burn) {
            const b = button(T.burnBtn);
            view.replaceChildren(el('p', '', T.burnAsk), b, msg);
            b.addEventListener('click', async () => {
                b.disabled = true;
                const r = await post({ action: 'burn', id, burn: frag.burn }).catch(() => ({ j: {} }));
                if (r.j.success || r.j.code === 'gone') forget();
                if (r.j.success) end(T.burned); else if (r.j.code === 'gone') end(T.gone); else { msg.textContent = r.status === 429 ? T.slow : T.fail; b.disabled = false; }
            });
            return;
        }
        msg.textContent = T.checking; view.replaceChildren(msg);
        fetch(API + '?id=' + encodeURIComponent(id), { cache: 'no-store', credentials: 'omit' }).then((r) => r.json()).then((p) => {
            if (!p.success) { msg.textContent = T.fail; return; }
            if (!p.exists) { end(T.gone); return; }
            const pass = el('input', 'input'); pass.type = 'password'; pass.autocomplete = 'off';
            const b = button(T.reveal);
            const parts = [el('p', '', T.shared)];
            if (p.pass) parts.push(el('p', 'hint', T.needPass), ...field(T.pass.replace(/ \(.*\)$/, ''), pass, 'sg-vpass'));
            const row = el('div', 'sg-row'); row.appendChild(b);
            msg.textContent = '';
            view.replaceChildren(...parts, row, msg);
            let box = null;   // once revealed it lives only in this page: a wrong passphrase can be retried without the server
            b.addEventListener('click', async () => {
                b.disabled = true; msg.textContent = T.opening;
                try {
                    if (!box) {
                        const r = await post({ action: 'reveal', id });
                        if (r.status === 429) { msg.textContent = T.slow; b.disabled = false; return; }
                        if (!r.j.success) { if (r.j.code === 'gone') { forget(); end(T.gone); } else { msg.textContent = T.fail; b.disabled = false; } return; }
                        box = r.j;
                        forget();
                    }
                    let text;
                    try { text = await unseal(box, frag.key, pass.value); } catch (e) {
                        if (box.salt) { msg.textContent = T.wrongPass; b.textContent = T.tryAgain; b.disabled = false; pass.select(); } else end(T.badKey);
                        return;
                    }
                    const pre = el('pre', 'sg-secret', text);
                    const c = button(T.copy, 'btn ghost'); c.addEventListener('click', () => copy(text, c));
                    msg.textContent = T.done;
                    view.replaceChildren(msg, pre, c, el('p', 'hint', null));
                    view.lastChild.appendChild(make);
                } catch (e) { msg.textContent = T.fail; b.disabled = false; }
            });
        }).catch(() => { msg.textContent = T.fail; });
    }
})();
