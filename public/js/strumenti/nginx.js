// js/strumenti/nginx.js — Nginx config generator. generate(options) is pure (tested in tests/strumenti-nginx.test.js): every user value is
// validated with a strict whitelist BEFORE it can reach the text, so no value can add a directive, close a block or open a new one.
(() => {
    'use strict';
    const MSG = {
        en: { domain: 'Not a valid domain (letters, digits and hyphens; international names only as punycode, xn--)', domainReq: 'Enter at least one domain', www: 'With the www option use plain domains (no www. and no *.)',
            req: 'Required', path: 'Not a valid path: it must be absolute, with only letters, digits and _ . - / + @ ~ (no spaces, quotes, ; { } $ or ..)',
            hostport: 'Use host:port, for example 127.0.0.1:3000 (port 1-65535)', url: 'Not a valid URL: only http:// or https://, no spaces or special characters',
            size: 'Use a size like 10m, 512k or 1g', php: 'A socket path (/run/php/php8.3-fpm.sock) or host:port', log: 'Not a valid log path (absolute, safe characters only)',
            fix: 'Fix these fields to get the file:', many: 'At most 20 domains', ver: 'Choose the nginx version' },
        it: { domain: 'Dominio non valido (lettere, cifre e trattini; i nomi internazionali solo in punycode, xn--)', domainReq: 'Inserisci almeno un dominio', www: 'Con l’opzione www usa domini semplici (senza www. e senza *.)',
            req: 'Obbligatorio', path: 'Percorso non valido: deve essere assoluto, con solo lettere, cifre e _ . - / + @ ~ (niente spazi, virgolette, ; { } $ o ..)',
            hostport: 'Usa host:porta, per esempio 127.0.0.1:3000 (porta 1-65535)', url: 'URL non valido: solo http:// o https://, senza spazi o caratteri speciali',
            size: 'Usa una dimensione come 10m, 512k o 1g', php: 'Un percorso di socket (/run/php/php8.3-fpm.sock) oppure host:porta', log: 'Percorso di log non valido (assoluto, solo caratteri sicuri)',
            fix: 'Correggi questi campi per ottenere il file:', many: 'Al massimo 20 domini', ver: 'Scegli la versione di nginx' },
    };
    const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
    const okDomain = (d, wild) => {
        let s = d; if (wild && s.startsWith('*.')) s = s.slice(2);
        if (s.length > 253) return false;
        const p = s.split('.');
        return p.every((l) => LABEL.test(l)) && !/^\d+$/.test(p[p.length - 1]);
    };
    const okPath = (p) => typeof p === 'string' && /^\/[A-Za-z0-9_.\-/+@~]*$/.test(p) && !p.includes('..');
    const okPort = (s) => /^\d{1,5}$/.test(s) && +s >= 1 && +s <= 65535;
    const okHost = (h) => {
        const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
        if (v4) return v4.slice(1).every((x) => +x <= 255);
        return /^\[[0-9a-f:]{2,39}\]$/i.test(h) || okDomain(h.toLowerCase(), false);
    };
    const okHostPort = (s) => { const i = s.lastIndexOf(':'); return i > 0 && okHost(s.slice(0, i)) && okPort(s.slice(i + 1)); };
    const okUrl = (u) => /^https?:\/\/(?:[A-Za-z0-9-]+\.)*[A-Za-z0-9-]+(?::\d{1,5})?(?:[/?][A-Za-z0-9_.\-/~%+@:=&,?]*)?$/.test(u);
    const okSize = (s) => /^\d{1,5}[kKmMgG]?$/.test(s);

    const blk = (head, lines) => [head + ' {', ...lines.map((l) => '    ' + l), '}'];
    const DEFAULTS = { type: 'static', domains: '', www: 'none', root: '', upstream: '127.0.0.1:3000', phpPass: '/run/php/php8.3-fpm.sock', redirectUrl: '', keepPath: true,
        https: true, sslOpts: true, http2: true, nginxVer: 'new', hsts: false, headers: true, csp: false, gzip: true, cache: true, maxBody: '10m',
        websocket: false, proxyHeaders: true, rate: false, denyDot: true, accessLog: '', errorLog: '', ipv6: true, lang: 'en' };

    function generate(input) {
        const o = Object.assign({}, DEFAULTS, input || {});
        const M = MSG[o.lang === 'it' ? 'it' : 'en'];
        const c = (en, it) => '# ' + (o.lang === 'it' ? it : en);
        const errors = []; const bad = (field, key) => errors.push({ field, msg: M[key] });
        const str = (v) => (typeof v === 'string' ? v.trim() : '');
        const type = ['static', 'proxy', 'php', 'spa', 'redirect'].includes(o.type) ? o.type : 'static';
        const needsRoot = type === 'static' || type === 'spa' || type === 'php';

        const domains = str(o.domains).toLowerCase().split(/\s+/).filter(Boolean);
        const wwwMode = ['bare', 'www'].includes(o.www) ? o.www : 'none';
        if (!domains.length) bad('domains', 'domainReq');
        else if (domains.length > 20) bad('domains', 'many');
        else if (!domains.every((d) => okDomain(d, true))) bad('domains', 'domain');
        else if (wwwMode !== 'none' && domains.some((d) => d.startsWith('www.') || d.startsWith('*.'))) bad('domains', 'www');
        if (o.https && o.http2 && !['new', 'old'].includes(o.nginxVer)) bad('nginxVer', 'ver');
        const root = str(o.root);
        if (needsRoot && !okPath(root)) bad('root', root ? 'path' : 'req');
        let upstream = str(o.upstream);
        if (type === 'proxy' && !okHostPort(upstream)) bad('upstream', 'hostport');
        let phpPass = str(o.phpPass);
        if (type === 'php') { if (phpPass.startsWith('/') ? okPath(phpPass) : okHostPort(phpPass)) { if (phpPass.startsWith('/')) phpPass = 'unix:' + phpPass; } else bad('phpPass', 'php'); }
        const redirectUrl = str(o.redirectUrl);
        if (type === 'redirect' && !okUrl(redirectUrl)) bad('redirectUrl', redirectUrl ? 'url' : 'req');
        const maxBody = str(o.maxBody);
        if (maxBody && !okSize(maxBody)) bad('maxBody', 'size');
        const accessLog = str(o.accessLog), errorLog = str(o.errorLog);
        if (accessLog && accessLog !== 'off' && !okPath(accessLog)) bad('accessLog', 'log');
        if (errorLog && !okPath(errorLog)) bad('errorLog', 'log');
        if (errors.length) return { ok: false, errors, main: M.fix + '\n- ' + errors.map((e) => e.field + ': ' + e.msg).join('\n- '), http: '', commands: '', name: '' };

        const https = !!o.https, old = https && o.http2 && o.nginxVer === 'old', h2new = https && o.http2 && o.nginxVer !== 'old';
        const first = domains[0].replace(/^\*\./, '');
        const canon = wwwMode === 'www' ? domains.map((d) => 'www.' + d) : domains;
        const redir = wwwMode === 'bare' ? domains.map((d) => 'www.' + d) : wwwMode === 'www' ? domains : [];
        const zone = 'rl_' + first.replace(/[^a-z0-9]/g, '_');
        const listen = (ssl) => (ssl
            ? [`listen 443 ssl${old ? ' http2' : ''};`, ...(o.ipv6 ? [`listen [::]:443 ssl${old ? ' http2' : ''};`] : []), ...(h2new ? ['http2 on;'] : [])]
            : ['listen 80;', ...(o.ipv6 ? ['listen [::]:80;'] : [])]);
        const sslLines = () => [`ssl_certificate /etc/letsencrypt/live/${first}/fullchain.pem;`, `ssl_certificate_key /etc/letsencrypt/live/${first}/privkey.pem;`,
            ...(o.sslOpts ? ['include /etc/letsencrypt/options-ssl-nginx.conf;', 'ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;'] : ['ssl_protocols TLSv1.2 TLSv1.3;'])];
        const logs = () => [...(accessLog ? [`access_log ${accessLog};`] : []), ...(errorLog ? [`error_log ${errorLog};`] : [])];
        const hdrs = () => [
            ...(https && o.hsts ? [c('HSTS: browsers will refuse plain HTTP for this domain for a year. Hard to undo.', 'HSTS: i browser rifiuteranno HTTP semplice per questo dominio per un anno. Difficile da annullare.'), 'add_header Strict-Transport-Security "max-age=31536000" always;'] : []),
            ...(o.headers ? ['add_header X-Content-Type-Options "nosniff" always;', 'add_header X-Frame-Options "SAMEORIGIN" always;', 'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
                'add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;'] : []),
            ...(o.csp ? [c('Basic CSP: may break scripts, fonts or images from other sites.', 'CSP di base: può rompere script, font o immagini di altri siti.'),
                `add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'" always;`] : [])];
        const common = () => [...logs(), ...(maxBody ? [`client_max_body_size ${maxBody};`] : []), ...hdrs(),
            ...(o.gzip ? ['gzip on;', 'gzip_vary on;', 'gzip_comp_level 5;', 'gzip_min_length 256;', 'gzip_proxied any;',
                'gzip_types text/plain text/css text/xml application/json application/javascript application/xml image/svg+xml;'] : []),
            ...(o.rate ? [`limit_req zone=${zone} burst=20 nodelay;`] : [])];
        const dot = () => (o.denyDot ? blk('location ~ /\\.(?!well-known)', ['deny all;']) : []);
        const cacheLoc = () => (o.cache ? blk('location ~* \\.(?:css|js|mjs|jpg|jpeg|png|gif|webp|avif|svg|ico|woff2?|ttf)$', ['expires 30d;', ...hdrs(), 'access_log off;']) : []);

        let body = [];
        if (type === 'redirect') {
            const tgt = o.keepPath && !redirectUrl.includes('?') ? redirectUrl.replace(/\/+$/, '') + '$request_uri' : redirectUrl;
            body = [`return 301 ${tgt};`];
        } else if (type === 'proxy') {
            const ph = o.proxyHeaders ? ['proxy_set_header Host $host;', 'proxy_set_header X-Real-IP $remote_addr;', 'proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;', 'proxy_set_header X-Forwarded-Proto $scheme;'] : [];
            const ws = o.websocket ? ['proxy_set_header Upgrade $http_upgrade;', 'proxy_set_header Connection $connection_upgrade;'] : [];
            body = [...dot(), ...blk('location /', [`proxy_pass http://${upstream};`, 'proxy_http_version 1.1;', ...ph, ...ws])];
        } else if (type === 'php') {
            body = [`root ${root};`, 'index index.php index.html;', ...dot(), ...cacheLoc(), ...blk('location /', ['try_files $uri $uri/ /index.php?$query_string;']),
                ...blk('location ~ \\.php$', ['try_files $uri =404;', 'include fastcgi_params;', 'fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;', `fastcgi_pass ${phpPass};`])];
        } else {
            body = [`root ${root};`, 'index index.html index.htm;', ...dot(), ...cacheLoc(), ...blk('location /', [type === 'spa' ? 'try_files $uri $uri/ /index.html;' : 'try_files $uri $uri/ =404;'])];
        }
        const mainBlock = blk('server', [...listen(https), `server_name ${canon.join(' ')};`, ...(https ? sslLines() : []), ...(type === 'redirect' ? [] : common()), ...(type === 'redirect' ? logs() : []), ...body]);

        const out = [];
        if (https) {
            const acme = needsRoot ? root : '/var/www/html';
            out.push(...blk('server', [...listen(false), `server_name ${[...canon, ...redir].join(' ')};`,
                ...blk('location ^~ /.well-known/acme-challenge/', [`root ${acme};`]), ...blk('location /', ['return 301 https://$host$request_uri;'])]), '');
        }
        if (redir.length) out.push(...blk('server', [...listen(https), `server_name ${redir.join(' ')};`, ...(https ? sslLines() : []), `return 301 ${https ? 'https' : 'http'}://${canon[0]}$request_uri;`]), '');
        out.push(...mainBlock);

        const http = [];
        if (type === 'proxy' && o.websocket) http.push(c('WebSocket: goes in the http context (a file in /etc/nginx/conf.d/ is enough), once for the whole server.', 'WebSocket: va nel contesto http (basta un file in /etc/nginx/conf.d/), una volta sola per tutto il server.'),
            ...blk('map $http_upgrade $connection_upgrade', ['default upgrade;', "'' close;"]));
        if (o.rate) { if (http.length) http.push(''); http.push(c('Rate limit: also goes in the http context (conf.d). 10 requests per second per IP, burst 20 set in the server.', 'Rate limit: va anch’esso nel contesto http (conf.d). 10 richieste al secondo per IP, burst 20 impostato nel server.'),
            `limit_req_zone $binary_remote_addr zone=${zone}:10m rate=10r/s;`); }

        const names = [...new Set([...canon, ...redir])];
        const cmds = [];
        if (https) {
            if (names.some((n) => n.startsWith('*.'))) cmds.push(c('wildcard certificates need the DNS challenge (--manual --preferred-challenges dns)', 'i certificati wildcard richiedono la sfida DNS (--manual --preferred-challenges dns)'));
            cmds.push(c('1) the certificate must exist before nginx -t (use a port-80-only file first, or:)', '1) il certificato deve esistere prima di nginx -t (usa prima un file solo porta 80, oppure:)'),
                'sudo certbot certonly --nginx ' + names.map((n) => '-d ' + n).join(' '), c('2) then:', '2) poi:'));
        }
        cmds.push('sudo nginx -t && sudo systemctl reload nginx');
        return { ok: true, errors: [], main: out.join('\n') + '\n', http: http.length ? http.join('\n') + '\n' : '', commands: cmds.join('\n'), name: first };
    }

    if (typeof module !== 'undefined' && module.exports) { module.exports = { generate, okDomain, okPath, okHostPort, okUrl, DEFAULTS }; }
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const it = document.documentElement.lang === 'it';
    const T = it ? { type: 'Tipo di sito', types: { static: 'Sito statico', proxy: 'Reverse proxy verso un’app', php: 'Sito PHP-FPM', spa: 'SPA (try_files verso /index.html)', redirect: 'Solo redirect verso un altro URL' },
        domains: 'Domini (separati da spazio)', www: 'Redirect www', wwws: { none: 'Nessuno', bare: 'www → dominio senza www', www: 'dominio senza www → www' }, root: 'Cartella del sito (document root)', upstream: 'App (host:porta)',
        phpPass: 'PHP-FPM (socket o host:porta)', redirectUrl: 'Reindirizza verso', keepPath: 'Mantieni il percorso richiesto', https: 'HTTPS con Let’s Encrypt (più server sulla porta 80 che reindirizza)', sslOpts: 'Includi options-ssl-nginx.conf',
        http2: 'HTTP/2', ver: { new: 'nginx 1.25.1 o più nuovo (http2 on;)', old: 'nginx più vecchio (listen … ssl http2;)' }, hsts: 'HSTS (attenzione: i browser ricordano “solo HTTPS” per un anno, difficile tornare indietro)',
        headers: 'Header di sicurezza (nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy)', csp: 'CSP di base (può rompere gli script: prova prima)', gzip: 'Compressione gzip', cache: 'Cache lunga per i file statici (30 giorni)',
        maxBody: 'Dimensione massima upload (client_max_body_size)', websocket: 'WebSocket (upgrade)', proxyHeaders: 'Header del proxy (Host, X-Real-IP, X-Forwarded-*)', rate: 'Limite di richieste (rate limit)', denyDot: 'Blocca i file nascosti (tranne .well-known)',
        accessLog: 'Percorso access log (vuoto = predefinito, “off” = spento)', errorLog: 'Percorso error log (vuoto = predefinito)', ipv6: 'Ascolta anche su IPv6',
        out: 'File di configurazione', http: 'Da mettere nel contesto http (file a parte)', copy: 'Copia', copied: 'Copiato', where: 'Dove metterlo', cmds: 'Comandi',
        whereDeb: (n) => `Debian/Ubuntu: salvalo come /etc/nginx/sites-available/${n}.conf e attivalo con: sudo ln -s /etc/nginx/sites-available/${n}.conf /etc/nginx/sites-enabled/`,
        whereOther: (n) => `Altre distribuzioni: salvalo come /etc/nginx/conf.d/${n}.conf (nginx lo legge da solo).` }
        : { type: 'Site type', types: { static: 'Static site', proxy: 'Reverse proxy to an app', php: 'PHP-FPM site', spa: 'SPA (try_files to /index.html)', redirect: 'Redirect only, to another URL' },
        domains: 'Domain names (space separated)', www: 'www redirect', wwws: { none: 'None', bare: 'www → bare domain', www: 'bare domain → www' }, root: 'Site folder (document root)', upstream: 'App (host:port)',
        phpPass: 'PHP-FPM (socket or host:port)', redirectUrl: 'Redirect to', keepPath: 'Keep the requested path', https: 'HTTPS with Let’s Encrypt (plus a port-80 server that redirects)', sslOpts: 'Include options-ssl-nginx.conf',
        http2: 'HTTP/2', ver: { new: 'nginx 1.25.1 or newer (http2 on;)', old: 'older nginx (listen … ssl http2;)' }, hsts: 'HSTS (careful: browsers remember “HTTPS only” for a year, hard to undo)',
        headers: 'Security headers (nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy)', csp: 'Basic CSP (may break scripts: test it first)', gzip: 'gzip compression', cache: 'Long cache for static files (30 days)',
        maxBody: 'Max upload size (client_max_body_size)', websocket: 'WebSocket (upgrade)', proxyHeaders: 'Proxy headers (Host, X-Real-IP, X-Forwarded-*)', rate: 'Rate limiting', denyDot: 'Block dotfiles (except .well-known)',
        accessLog: 'Access log path (empty = default, “off” = disabled)', errorLog: 'Error log path (empty = default)', ipv6: 'Also listen on IPv6',
        out: 'Config file', http: 'Goes in the http context (separate file)', copy: 'Copy', copied: 'Copied', where: 'Where to put it', cmds: 'Commands',
        whereDeb: (n) => `Debian/Ubuntu: save it as /etc/nginx/sites-available/${n}.conf and enable it with: sudo ln -s /etc/nginx/sites-available/${n}.conf /etc/nginx/sites-enabled/`,
        whereOther: (n) => `Other distros: save it as /etc/nginx/conf.d/${n}.conf (nginx reads it by itself).` };

    const root = document.getElementById('tool-nginx');
    if (!root) return;
    const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } n.append(...kids); return n; };
    const ctl = {}, wrap = {}, errBox = {};
    const row = (id, label, control, show) => {
        const e = el('span', { class: 'ngx-err', role: 'alert' }); errBox[id] = e; ctl[id] = control; control.id = 'ngx-' + id;
        const w = el('div', { class: 'ngx-row' }, el('label', { for: 'ngx-' + id, text: label }), control, e); if (show) w.dataset.show = show; wrap[id] = w; return w;
    };
    const text = (id, label, val, show) => row(id, label, el('input', { type: 'text', value: val, autocomplete: 'off', spellcheck: 'false' }), show);
    const sel = (id, label, opts, show) => { const s = el('select'); for (const [k, v] of Object.entries(opts)) s.append(el('option', { value: k, text: v })); return row(id, label, s, show); };
    const chk = (id, label, val, show) => {
        const i = el('input', { type: 'checkbox' }); i.checked = val; ctl[id] = i; i.id = 'ngx-' + id;
        const w = el('div', { class: 'ngx-row ngx-check' }, el('label', { for: 'ngx-' + id }, i, ' ' + label)); if (show) w.dataset.show = show; wrap[id] = w; return w;
    };
    const D = DEFAULTS;
    const form = el('div', { class: 'ngx-form' },
        sel('type', T.type, T.types), text('domains', T.domains, 'example.com'), sel('www', T.www, T.wwws, 'notredirect'),
        text('root', T.root, '/var/www/example.com/html', 'static spa php'), text('upstream', T.upstream, D.upstream, 'proxy'), text('phpPass', T.phpPass, D.phpPass, 'php'),
        text('redirectUrl', T.redirectUrl, 'https://example.org', 'redirect'), chk('keepPath', T.keepPath, true, 'redirect'),
        chk('https', T.https, true), chk('sslOpts', T.sslOpts, true, 'https'), chk('http2', T.http2, true, 'https'), sel('nginxVer', T.http2 + ' – nginx', T.ver, 'https http2'),
        chk('hsts', T.hsts, false, 'https notredirect'), chk('headers', T.headers, true, 'notredirect'), chk('csp', T.csp, false, 'notredirect'), chk('gzip', T.gzip, true, 'notredirect'),
        chk('cache', T.cache, true, 'static spa php'), text('maxBody', T.maxBody, D.maxBody, 'notredirect'), chk('websocket', T.websocket, false, 'proxy'), chk('proxyHeaders', T.proxyHeaders, true, 'proxy'),
        chk('rate', T.rate, false, 'notredirect'), chk('denyDot', T.denyDot, true, 'notredirect'), text('accessLog', T.accessLog, '/var/log/nginx/example.com.access.log'), text('errorLog', T.errorLog, '/var/log/nginx/example.com.error.log'), chk('ipv6', T.ipv6, true));
    ctl.accessLog.value = ''; ctl.errorLog.value = ''; ctl.accessLog.placeholder = '/var/log/nginx/example.com.access.log'; ctl.errorLog.placeholder = '/var/log/nginx/example.com.error.log';
    ctl.domains.placeholder = 'example.com www.example.com';

    async function copy(txt, button) {
        try { await navigator.clipboard.writeText(txt); } catch (e) {
            const t = el('textarea', { style: 'position:fixed;opacity:0;' }); t.value = txt; document.body.append(t); t.select();
            try { document.execCommand('copy'); } catch (e2) { /* nothing more to try */ }
            t.remove();
        }
        const old = button.textContent; button.textContent = T.copied; setTimeout(() => { button.textContent = old; }, 1500);
    }
    const pre = () => el('pre', { class: 'out ngx-pre' });
    const outMain = pre(), outHttp = pre(), outCmd = pre(), outWhere = el('p', { class: 'hint' });
    const cbtn = (src) => { const b = el('button', { type: 'button', class: 'btn ghost', text: T.copy }); b.addEventListener('click', () => copy(src().textContent, b)); return b; };
    const httpBox = el('div', {}, el('h3', { text: T.http }), outHttp, cbtn(() => outHttp));
    root.append(form, el('h3', { text: T.out }), outMain, cbtn(() => outMain), httpBox, el('h3', { text: T.where }), outWhere, el('h3', { text: T.cmds }), outCmd, cbtn(() => outCmd));

    function render() {
        const o = { lang: it ? 'it' : 'en' };
        for (const [k, c] of Object.entries(ctl)) o[k] = c.type === 'checkbox' ? c.checked : c.value;
        const r = generate(o);
        const t = o.type, flags = new Set([t, o.https ? 'https' : '', o.http2 ? 'http2' : '', t !== 'redirect' ? 'notredirect' : '']);
        const AND = ['https', 'http2', 'notredirect'];
        for (const w of Object.values(wrap)) {
            const tok = (w.dataset.show || '').split(' ').filter(Boolean);
            const types = tok.filter((x) => !AND.includes(x));
            w.hidden = !(tok.filter((x) => AND.includes(x)).every((x) => flags.has(x)) && (!types.length || types.some((x) => flags.has(x))));
        }
        for (const e of Object.values(errBox)) e.textContent = '';
        for (const e of r.errors) if (errBox[e.field]) errBox[e.field].textContent = e.msg;
        outMain.textContent = r.main; outHttp.textContent = r.http; httpBox.hidden = !r.http;
        outCmd.textContent = r.ok ? r.commands : ''; outWhere.textContent = r.ok ? T.whereDeb(r.name) + '\n' + T.whereOther(r.name) : '';
    }
    form.addEventListener('input', render); form.addEventListener('change', render);
    render();
})();
