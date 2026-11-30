// js/strumenti/dominio.js — "Domain check": DNS records, TLS certificate and security headers, with a plain verdict per item.
// The server does the checking (api/domain_check.php); everything it sends back is drawn with textContent.
(() => {
    const root = document.getElementById('tool-dominio');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        ph: 'esempio.it', go: 'Controlla', busy: 'Controllo in corso…', label: 'Nome del sito (solo dominio, senza https://)',
        bad_host: 'Scrivi un nome di dominio pubblico, per esempio example.com.', not_public: 'Questo nome non punta a un indirizzo pubblico: non lo controllo.',
        RATE: 'Troppi controlli: riprova tra qualche minuto.', fail: 'Il controllo non è riuscito: riprova più tardi.',
        dns: 'Record DNS', cert: 'Certificato TLS', hdr: 'Header di sicurezza', redir: 'Da HTTP a HTTPS',
        good: 'ok', warn: 'attenzione', bad: 'problema', missing: 'manca', unknown: 'non so',
        address: ['Il nome punta a un indirizzo.', 'Il nome non punta a nessun indirizzo.'],
        ipv6: ['Risponde anche su IPv6.', 'Niente IPv6 (non è grave).'],
        ns: ['Almeno due server dei nomi: bene.', 'Un solo server dei nomi: se cade, il sito sparisce.', 'Nessun server dei nomi trovato.'],
        caa: ['Il record CAA limita chi può emettere certificati.', 'Nessun record CAA: qualsiasi autorità può emettere certificati.'],
        spf: ['Il record SPF c\'è: protegge la posta in uscita.', 'Manca il record SPF: la posta può essere falsificata.'],
        nosite: 'Nessun sito web su questo nome: solo DNS.', noconn: 'Non riesco a collegarmi in HTTPS (porta 443).',
        expired: 'Il certificato è scaduto.', expires_soon: 'Il certificato scade presto.', not_yet_valid: 'Il certificato non è ancora valido.',
        name_mismatch: 'Il certificato non è per questo nome.', untrusted: 'Il certificato non è fidato (autorità sconosciuta o autofirmato).',
        weak_signature: 'Firma debole (SHA-1 o MD5).', weak_key: 'Chiave troppo corta.', certgood: 'Certificato valido e fidato.',
        days: (n) => n < 0 ? `scaduto da ${-n} giorni` : `scade tra ${n} giorni`, issuer: 'Emesso da', subject: 'Nome', names: 'Nomi coperti', key: 'Chiave', valid: 'Valido dal',
        hsts: ['HSTS attivo: il browser userà sempre HTTPS.', 'HSTS dura poco: meglio almeno 6 mesi.', 'Manca HSTS: il browser può ancora usare HTTP.'],
        csp: ['Content-Security-Policy presente.', 'La CSP è presente ma lascia aperti gli script:', 'Manca la CSP: nessun freno contro script iniettati.'],
        xfo: ['Protegge dal clickjacking (la pagina non si incornicia).', 'Valore insolito per X-Frame-Options.', 'Manca la protezione dal clickjacking.'],
        xcto: ['nosniff attivo.', 'Valore insolito per X-Content-Type-Options.', 'Manca X-Content-Type-Options: nosniff.'],
        referrer: ['Referrer-Policy presente.', 'Referrer-Policy poco prudente (unsafe-url).', 'Manca Referrer-Policy: l\'indirizzo può finire ad altri siti.'],
        permissions: ['Permissions-Policy presente.', '', 'Manca Permissions-Policy: nessun limite a camera, microfono, posizione.'],
        coop: ['Cross-Origin-Opener-Policy presente.', '', 'Manca Cross-Origin-Opener-Policy.'],
        disclosure: ['Il server non rivela versioni.', 'Il server rivela software o versioni (aiuta chi attacca).', ''],
        httpGood: 'La porta 80 manda a HTTPS.', httpWarn: 'La porta 80 risponde senza mandare a HTTPS.', httpUnknown: 'La porta 80 non risponde.',
        redirRefused: 'Un reindirizzamento puntava a un indirizzo non consentito ed è stato rifiutato.', hops: 'Reindirizzamenti seguiti',
        why: { no_script_src: 'nessuna regola per gli script (né script-src né default-src)', 'unsafe-inline': 'script scritti dentro la pagina (unsafe-inline)', 'unsafe-eval': 'eval() consentito (unsafe-eval)', '*': 'script da qualsiasi sito (*)', 'data:': 'script da data:', 'http:': 'script da qualsiasi sito http', 'https:': 'script da qualsiasi sito https' },
        records: 'Mostra i record', status: 'Risposta',
    } : {
        ph: 'example.com', go: 'Check', busy: 'Checking…', label: 'Site name (domain only, no https://)',
        bad_host: 'Enter a public domain name, for example example.com.', not_public: 'This name does not point to a public address: I will not check it.',
        RATE: 'Too many checks: try again in a few minutes.', fail: 'The check did not work: try again later.',
        dns: 'DNS records', cert: 'TLS certificate', hdr: 'Security headers', redir: 'HTTP to HTTPS',
        good: 'good', warn: 'warning', bad: 'problem', missing: 'missing', unknown: 'unknown',
        address: ['The name points to an address.', 'The name points to no address.'],
        ipv6: ['Also answers on IPv6.', 'No IPv6 (not serious).'],
        ns: ['At least two name servers: good.', 'Only one name server: if it fails, the site disappears.', 'No name servers found.'],
        caa: ['A CAA record limits who may issue certificates.', 'No CAA record: any authority may issue certificates.'],
        spf: ['An SPF record exists: it protects outgoing mail.', 'No SPF record: mail can be forged.'],
        nosite: 'No website on this name: DNS only.', noconn: 'Cannot connect over HTTPS (port 443).',
        expired: 'The certificate has expired.', expires_soon: 'The certificate expires soon.', not_yet_valid: 'The certificate is not valid yet.',
        name_mismatch: 'The certificate is not for this name.', untrusted: 'The certificate is not trusted (unknown authority or self-signed).',
        weak_signature: 'Weak signature (SHA-1 or MD5).', weak_key: 'Key too short.', certgood: 'Valid and trusted certificate.',
        days: (n) => n < 0 ? `expired ${-n} days ago` : `expires in ${n} days`, issuer: 'Issued by', subject: 'Name', names: 'Names covered', key: 'Key', valid: 'Valid from',
        hsts: ['HSTS is on: browsers will always use HTTPS.', 'HSTS is short: aim for at least 6 months.', 'No HSTS: browsers may still use HTTP.'],
        csp: ['Content-Security-Policy present.', 'CSP present but leaves scripts open:', 'No CSP: nothing slows down injected scripts.'],
        xfo: ['Protected from clickjacking (the page cannot be framed).', 'Unusual X-Frame-Options value.', 'No clickjacking protection.'],
        xcto: ['nosniff is on.', 'Unusual X-Content-Type-Options value.', 'X-Content-Type-Options: nosniff is missing.'],
        referrer: ['Referrer-Policy present.', 'Careless Referrer-Policy (unsafe-url).', 'No Referrer-Policy: the address may leak to other sites.'],
        permissions: ['Permissions-Policy present.', '', 'No Permissions-Policy: no limit on camera, microphone, location.'],
        coop: ['Cross-Origin-Opener-Policy present.', '', 'No Cross-Origin-Opener-Policy.'],
        disclosure: ['The server does not reveal versions.', 'The server reveals software or versions (helps attackers).', ''],
        httpGood: 'Port 80 redirects to HTTPS.', httpWarn: 'Port 80 answers without redirecting to HTTPS.', httpUnknown: 'Port 80 does not answer.',
        redirRefused: 'A redirect pointed to a forbidden address and was refused.', hops: 'Redirects followed',
        why: { no_script_src: 'no rule for scripts (neither script-src nor default-src)', 'unsafe-inline': 'scripts written inside the page (unsafe-inline)', 'unsafe-eval': 'eval() allowed (unsafe-eval)', '*': 'scripts from any site (*)', 'data:': 'scripts from data:', 'http:': 'scripts from any http site', 'https:': 'scripts from any https site' },
        records: 'Show records', status: 'Response',
    };
    const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } n.append(...kids); return n; };
    const idx = { good: 0, warn: 1, missing: 2, bad: 2 };
    const say = (key, status) => { const v = T[key]; return Array.isArray(v) ? (v[idx[status] ?? 0] || v[v.length - 1] || key) : (v || key); };

    const form = el('form', { class: 'dom-form', autocomplete: 'off' });
    const input = el('input', { type: 'text', id: 'dom-host', placeholder: T.ph, maxlength: '300', autocapitalize: 'off', spellcheck: 'false', 'aria-label': T.label });
    const btn = el('button', { type: 'submit', class: 'btn', text: T.go });
    form.append(input, btn);
    const out = el('div', { class: 'dom-out', 'aria-live': 'polite' });
    root.append(el('label', { for: 'dom-host', class: 'hint', text: T.label }), form, out);

    // pasted URLs: keep only the host (the server validates strictly anyway)
    const clean = (s) => s.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^@/]*@/, '').split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();

    const row = (status, text, detail) => {
        const r = el('li', { class: 'dom-row dom-' + status });
        r.append(el('span', { class: 'dom-badge', text: T[status] || status }), el('span', { class: 'dom-text', text }));
        if (detail) r.append(el('code', { class: 'dom-detail', text: detail }));
        return r;
    };
    const section = (title, ...kids) => { const s = el('section', { class: 'dom-sec' }, el('h3', { text: title })); s.append(...kids); return s; };
    const list = (rows) => el('ul', { class: 'dom-list' }, ...rows);
    const fmtDate = (t) => new Date(t * 1000).toISOString().slice(0, 10);

    function recordsBlock(rec) {
        const lines = [];
        for (const t of ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'CAA', 'SOA']) {
            for (const r of rec[t] || []) {
                const v = typeof r === 'string' ? r : t === 'MX' ? `${r.pri} ${r.target}` : t === 'CAA' ? `${r.flags} ${r.tag} "${r.value}"` : `${r.mname} ${r.rname} ${r.serial}`;
                lines.push(`${t}\t${v}`);
            }
        }
        const d = el('details', { class: 'dom-rec' }, el('summary', { text: T.records + ` (${lines.length})` }), el('pre', { class: 'out', text: lines.join('\n') }));
        return d;
    }

    function render(j) {
        out.replaceChildren();
        const kids = [];
        kids.push(section(T.dns, list(j.dns.checks.map((c) => row(c.status, say(c.key, c.status)))), recordsBlock(j.dns.records)));
        if (!j.web) { kids.push(el('p', { class: 'hint', text: T.nosite })); out.append(...kids); return; }
        if (j.cert) {
            const c = j.cert;
            const rows = Object.keys(c.issues).map((k) => row(c.issues[k], T[k] || k, k === 'expires_soon' || k === 'expired' ? T.days(c.days_left) : ''));
            if (!rows.length) rows.push(row('good', T.certgood, T.days(c.days_left)));
            const info = el('dl', { class: 'dom-info' });
            const add = (k, v) => { if (v) info.append(el('dt', { text: k }), el('dd', { text: v })); };
            add(T.subject, c.cn); add(T.issuer, c.issuer);
            add(T.valid, c.not_before ? `${fmtDate(c.not_before)} → ${fmtDate(c.not_after)}` : '');
            add(T.names, (c.sans || []).slice(0, 10).join(', '));
            add(T.key, [c.key_type, c.key_bits, c.sig].filter(Boolean).join(' '));
            kids.push(section(T.cert, list(rows), info));
        } else kids.push(section(T.cert, list([row('bad', T.noconn)])));
        const w = j.web;
        const hrows = w.checks.map((c) => row(c.status, say(c.key, c.status) + (c.status === 'warn' && c.reasons && c.reasons.length ? ' ' + c.reasons.map((r) => T.why[r] || r).join(', ') + '.' : ''), c.value || ''));
        if (w.error) hrows.unshift(row('bad', T.noconn));
        if (w.redirect_refused) hrows.push(row('warn', T.redirRefused));
        const sec = section(T.hdr, list(hrows));
        if (w.hops && w.hops.length > 1) sec.append(el('p', { class: 'hint', text: `${T.hops}: ${w.hops.map((h) => `${h.host} (${h.status})`).join(' → ')}` }));
        kids.push(sec);
        if (j.http) kids.push(section(T.redir, list([row(j.http.status, j.http.status === 'good' ? T.httpGood : j.http.status === 'warn' ? T.httpWarn : T.httpUnknown)])));
        out.append(...kids);
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const host = clean(input.value);
        input.value = host;
        out.replaceChildren();
        if (!host) return;
        btn.disabled = true; out.append(el('p', { class: 'hint', text: T.busy }));
        try {
            const r = await fetch('../api/domain_check.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host }) });
            const j = await r.json().catch(() => null);
            if (r.ok && j && j.success) render(j);
            else { out.replaceChildren(el('p', { class: 'dom-err', text: (j && T[j.code]) || (r.status === 429 ? T.RATE : T.fail) })); }
        } catch (err) {
            out.replaceChildren(el('p', { class: 'dom-err', text: T.fail }));
        }
        btn.disabled = false;
    });
})();
