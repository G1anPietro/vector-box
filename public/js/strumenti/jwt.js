// js/strumenti/jwt.js — JWT decoder, optional signature check (WebCrypto) and a test-token builder. Pure logic in `api`, UI drawn with textContent only. The token never leaves the browser.
(function () {
    'use strict';
    const SUBTLE = () => { const c = globalThis.crypto || (typeof require !== 'undefined' ? require('crypto').webcrypto : null); return c && c.subtle; };
    const utf8 = (s) => new TextEncoder().encode(s);
    const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

    function b64urlDecode(s) {
        s = String(s).replace(/=+$/, '');
        if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new Error('b64');
        const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
        return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    }
    function b64urlEncode(bytes) {
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    // ---- decode ----
    function decode(input) {
        const tok = String(input || '').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '').replace(/\s+/g, '');
        if (!tok) return { ok: false, code: 'empty' };
        const parts = tok.split('.');
        if (parts.length === 5) return { ok: false, code: 'jwe' };
        if (parts.length !== 3) return { ok: false, code: 'parts', count: parts.length };
        const res = { ok: true, token: tok, parts };
        for (let i = 0; i < 2; i++) {
            let bytes, text, val;
            try { bytes = b64urlDecode(parts[i]); } catch (e) { return { ok: false, code: 'b64', part: i }; }
            try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); val = JSON.parse(text); } catch (e) { return { ok: false, code: 'json', part: i }; }
            if (!val || typeof val !== 'object' || Array.isArray(val)) return { ok: false, code: 'notobject', part: i };
            res[i ? 'payload' : 'header'] = val;
        }
        try { res.signature = parts[2]; res.sigBytes = b64urlDecode(parts[2]).length; } catch (e) { return { ok: false, code: 'b64', part: 2 }; }
        res.alg = typeof res.header.alg === 'string' ? res.header.alg : null;
        return res;
    }

    // ---- time reading ----
    const UNITS = {
        en: { s: ['second', 'seconds'], m: ['minute', 'minutes'], h: ['hour', 'hours'], d: ['day', 'days'], mo: ['month', 'months'], y: ['year', 'years'] },
        it: { s: ['secondo', 'secondi'], m: ['minuto', 'minuti'], h: ['ora', 'ore'], d: ['giorno', 'giorni'], mo: ['mese', 'mesi'], y: ['anno', 'anni'] }
    };
    function span(sec, lang) {                        // "3 hours" from a positive number of seconds
        const U = UNITS[lang === 'it' ? 'it' : 'en'];
        const steps = [['y', 31536000], ['mo', 2592000], ['d', 86400], ['h', 3600], ['m', 60], ['s', 1]];
        for (const [u, n] of steps) if (sec >= n || u === 's') { const v = Math.floor(sec / n); return v + ' ' + U[u][v === 1 ? 0 : 1]; }
    }
    const REL = {
        en: { exp: [(s) => 'expires in ' + s, (s) => 'expired ' + s + ' ago'], nbf: [(s) => 'not valid before: starts in ' + s, (s) => 'valid since ' + s + ' ago'], iat: [(s) => 'issued in ' + s + ' (in the future!)', (s) => 'issued ' + s + ' ago'] },
        it: { exp: [(s) => 'scade tra ' + s, (s) => 'scaduto ' + s + ' fa'], nbf: [(s) => 'non ancora valido: inizia tra ' + s, (s) => 'valido da ' + s], iat: [(s) => 'emesso tra ' + s + ' (nel futuro!)', (s) => 'emesso ' + s + ' fa'] }
    };
    function claims(payload, nowMs, lang) {
        const R = REL[lang === 'it' ? 'it' : 'en'], out = [];
        for (const name of ['exp', 'nbf', 'iat']) {
            if (!(name in payload)) continue;
            const v = payload[name];
            if (typeof v !== 'number' || !isFinite(v)) { out.push({ name, raw: v, ok: false }); continue; }
            const delta = v - Math.floor(nowMs / 1000), date = new Date(v * 1000);
            out.push({ name, raw: v, ok: !isNaN(date.getTime()), date, delta, text: R[name][delta >= 0 ? 0 : 1](span(Math.abs(delta), lang)) });
        }
        return out;
    }
    function warnings(header, payload, nowMs) {
        const w = [], alg = typeof header.alg === 'string' ? header.alg : null, now = Math.floor(nowMs / 1000);
        if (!alg) w.push({ code: 'noAlg', level: 'warn' });
        else if (alg.toLowerCase() === 'none') w.push({ code: 'algNone', level: 'bad' });
        else if (/^HS/i.test(alg)) w.push({ code: 'hmac', level: 'info' });
        if (!('exp' in payload)) w.push({ code: 'noExp', level: 'warn' });
        for (const k of ['exp', 'nbf', 'iat']) if (k in payload && (typeof payload[k] !== 'number' || !isFinite(payload[k]))) w.push({ code: 'badClaim', level: 'warn', claim: k });
        if (typeof payload.exp === 'number' && payload.exp > 1e11) w.push({ code: 'millis', level: 'warn', claim: 'exp' });
        else if (typeof payload.iat === 'number' && payload.iat > 1e11) w.push({ code: 'millis', level: 'warn', claim: 'iat' });
        else {
            if (typeof payload.exp === 'number' && payload.exp < now) w.push({ code: 'expired', level: 'bad' });
            if (typeof payload.nbf === 'number' && payload.nbf > now) w.push({ code: 'notYet', level: 'warn' });
            if (typeof payload.iat === 'number' && payload.iat > now + 60) w.push({ code: 'iatFuture', level: 'warn' });
        }
        return w;
    }

    // ---- verify (WebCrypto) ----
    const HASH = { 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' };
    const CURVE = { 256: 'P-256', 384: 'P-384', 512: 'P-521' };
    function algSpec(alg) {
        const m = /^(HS|RS|PS|ES)(256|384|512)$/.exec(alg || '');
        if (!m) return null;
        const h = HASH[m[2]];
        if (m[1] === 'HS') return { kind: 'hmac', imp: { name: 'HMAC', hash: h }, ver: 'HMAC' };
        if (m[1] === 'RS') return { kind: 'pub', imp: { name: 'RSASSA-PKCS1-v1_5', hash: h }, ver: { name: 'RSASSA-PKCS1-v1_5' } };
        if (m[1] === 'PS') return { kind: 'pub', imp: { name: 'RSA-PSS', hash: h }, ver: { name: 'RSA-PSS', saltLength: Number(m[2]) / 8 } };
        return { kind: 'pub', imp: { name: 'ECDSA', namedCurve: CURVE[m[2]] }, ver: { name: 'ECDSA', hash: h } };
    }
    function pemToDer(pem) {
        const m = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/.exec(pem);
        if (!m) throw new Error('pem');
        if (m[1] !== 'PUBLIC KEY') throw new Error('pemtype:' + m[1]);
        return b64urlDecode(m[2].replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_'));
    }
    async function verify(token, key) {
        const d = decode(token);
        if (!d.ok) return { ok: false, reason: 'decode' };
        if (d.alg && d.alg.toLowerCase() === 'none') return { ok: false, reason: 'none' };
        const spec = algSpec(d.alg);
        if (!spec) return { ok: false, reason: 'unsupported', alg: d.alg };
        const subtle = SUBTLE();
        if (!subtle) return { ok: false, reason: 'nocrypto' };
        if (!String(key || '').trim()) return { ok: false, reason: 'nokey', alg: d.alg };
        const data = ascii(d.parts[0] + '.' + d.parts[1]), sig = b64urlDecode(d.parts[2]);
        let k;
        try {
            if (spec.kind === 'hmac') k = await subtle.importKey('raw', utf8(key), spec.imp, false, ['verify']);
            else if (key.trim()[0] === '{') k = await subtle.importKey('jwk', JSON.parse(key), spec.imp, false, ['verify']);
            else k = await subtle.importKey('spki', pemToDer(key), spec.imp, false, ['verify']);
        } catch (e) { return { ok: false, reason: /^pemtype/.test(e.message) ? e.message : 'badkey', alg: d.alg }; }
        try { return { ok: await subtle.verify(spec.ver, k, sig, data), reason: 'mismatch', alg: d.alg }; } catch (e) { return { ok: false, reason: 'badkey', alg: d.alg }; }
    }

    // ---- build a test token (HS256/384/512) ----
    async function sign(headerText, payloadText, secret) {
        let h, p;
        try { h = JSON.parse(headerText); } catch (e) { return { ok: false, code: 'headerJson' }; }
        try { p = JSON.parse(payloadText); } catch (e) { return { ok: false, code: 'payloadJson' }; }
        if (!h || typeof h !== 'object' || Array.isArray(h)) return { ok: false, code: 'headerJson' };
        if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, code: 'payloadJson' };
        const spec = algSpec(h.alg);
        if (!spec || spec.kind !== 'hmac') return { ok: false, code: 'alg' };
        if (!secret) return { ok: false, code: 'secret' };
        const subtle = SUBTLE();
        if (!subtle) return { ok: false, code: 'nocrypto' };
        const head = b64urlEncode(utf8(JSON.stringify(h))) + '.' + b64urlEncode(utf8(JSON.stringify(p)));
        const k = await subtle.importKey('raw', utf8(secret), spec.imp, false, ['sign']);
        return { ok: true, token: head + '.' + b64urlEncode(new Uint8Array(await subtle.sign('HMAC', k, ascii(head)))) };
    }

    const api = { b64urlDecode, b64urlEncode, decode, claims, warnings, span, verify, sign, algSpec };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ================= UI =================
    const root = document.getElementById('tool-jwt');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const lang = it ? 'it' : 'en';
    const T = it ? {
        privacy: 'Tutto avviene nel tuo browser: il token e le chiavi non vengono inviati a nessun server. Un JWT firmato NON è cifrato: chiunque lo legga vede il contenuto.', token: 'Token JWT', ph: 'Incolla qui un token: xxxxx.yyyyy.zzzzz (anche con "Bearer ")',
        header: 'Header', payload: 'Payload', sig: 'Firma (base64url)', sigInfo: (c, b) => c + ' caratteri, ' + b + ' byte', alg: 'Algoritmo', copy: 'Copia', copied: 'Copiato', claims: 'Date e scadenze', claim: 'Claim', value: 'Valore', when: 'Data (ora locale)', reading: 'Lettura', warn: 'Avvisi',
        err: { empty: 'Incolla un token JWT per leggerlo.', jwe: 'Questo sembra un JWE (5 parti): è cifrato, non si può leggere senza la chiave.', parts: (n) => 'Un JWT ha 3 parti separate da punti (header.payload.firma): qui ne ho trovate ' + n + '.', b64: (p) => 'La parte ' + ['header', 'payload', 'firma'][p] + ' non è base64url valida.', json: (p) => 'La parte ' + ['header', 'payload'][p] + ' non contiene JSON valido in UTF-8.', notobject: (p) => 'La parte ' + ['header', 'payload'][p] + ' deve essere un oggetto JSON.' },
        w: { noAlg: 'L\'header non ha il campo "alg".', algNone: 'alg è "none": il token non ha firma e chiunque può falsificarlo. Un server serio deve rifiutarlo.', hmac: 'Algoritmo HMAC (HS*): per verificare la firma serve lo stesso segreto usato per crearla; senza segreto qui si può solo leggere.', noExp: 'Manca "exp": il token non scade mai.', badClaim: (c) => '"' + c + '" deve essere un numero (secondi da 1970).', millis: (c) => '"' + c + '" sembra in millisecondi: JWT usa i secondi.', expired: 'Il token è scaduto.', notYet: 'Il token non è ancora valido (nbf nel futuro).', iatFuture: 'Il token è stato emesso nel futuro (orologi non allineati?).' },
        verifyH: 'Verifica della firma (facoltativa)', secretLab: 'Segreto (HS256/384/512)', keyLab: 'Chiave pubblica PEM (-----BEGIN PUBLIC KEY-----) o JWK (RS/PS/ES)', verify: 'Verifica', verifyNote: 'La verifica usa WebCrypto nel browser. Non incollare qui segreti di produzione che non vuoi tenere sul tuo schermo.',
        v: { ok: 'Firma VALIDA: il token non è stato alterato e la chiave corrisponde.', mismatch: 'Firma NON valida: la chiave/segreto è sbagliata oppure il token è stato modificato.', none: 'alg è "none": non c\'è nessuna firma da verificare.', unsupported: (a) => 'Algoritmo non supportato per la verifica: ' + a + '.', nokey: 'Inserisci il segreto o la chiave pubblica.', badkey: 'Chiave non valida o non adatta all\'algoritmo del token.', nocrypto: 'Questo browser non offre WebCrypto (serve HTTPS).', decode: 'Token non leggibile.', pemtype: (t) => 'Serve una chiave PUBBLICA in formato "PUBLIC KEY" (SPKI); questa è "' + t + '". Non incollare mai una chiave privata.' },
        encH: 'Crea un token di prova (HS256)', encWarn: 'SOLO PER PROVE: non usare questi token né segreti reali in produzione. I token di produzione si firmano sul server con una libreria collaudata.', hLab: 'Header (JSON)', pLab: 'Payload (JSON)', sLab: 'Segreto', gen: 'Genera token',
        e: { headerJson: 'L\'header non è un oggetto JSON valido.', payloadJson: 'Il payload non è un oggetto JSON valido.', alg: 'Qui si firma solo con HS256, HS384 o HS512: imposta "alg" nell\'header.', secret: 'Inserisci un segreto.', nocrypto: 'Questo browser non offre WebCrypto (serve HTTPS).' }, locale: 'it-IT'
    } : {
        privacy: 'Everything runs in your browser: the token and keys are never sent to a server. A signed JWT is NOT encrypted: anyone who reads it sees its content.', token: 'JWT token', ph: 'Paste a token here: xxxxx.yyyyy.zzzzz (a "Bearer " prefix is fine)',
        header: 'Header', payload: 'Payload', sig: 'Signature (base64url)', sigInfo: (c, b) => c + ' characters, ' + b + ' bytes', alg: 'Algorithm', copy: 'Copy', copied: 'Copied', claims: 'Dates and expiry', claim: 'Claim', value: 'Value', when: 'Date (local time)', reading: 'Reading', warn: 'Warnings',
        err: { empty: 'Paste a JWT to read it.', jwe: 'This looks like a JWE (5 parts): it is encrypted and cannot be read without the key.', parts: (n) => 'A JWT has 3 dot-separated parts (header.payload.signature): found ' + n + '.', b64: (p) => 'The ' + ['header', 'payload', 'signature'][p] + ' part is not valid base64url.', json: (p) => 'The ' + ['header', 'payload'][p] + ' part is not valid UTF-8 JSON.', notobject: (p) => 'The ' + ['header', 'payload'][p] + ' part must be a JSON object.' },
        w: { noAlg: 'The header has no "alg" field.', algNone: 'alg is "none": the token has no signature and anyone can forge it. A serious server must reject it.', hmac: 'HMAC algorithm (HS*): verifying the signature needs the same secret that created it; without the secret it can only be read here.', noExp: 'No "exp": the token never expires.', badClaim: (c) => '"' + c + '" must be a number (seconds since 1970).', millis: (c) => '"' + c + '" looks like milliseconds: JWT uses seconds.', expired: 'The token has expired.', notYet: 'The token is not valid yet (nbf in the future).', iatFuture: 'The token was issued in the future (clocks out of sync?).' },
        verifyH: 'Signature check (optional)', secretLab: 'Secret (HS256/384/512)', keyLab: 'Public key PEM (-----BEGIN PUBLIC KEY-----) or JWK (RS/PS/ES)', verify: 'Verify', verifyNote: 'The check uses WebCrypto in the browser. Do not paste production secrets you do not want on your screen.',
        v: { ok: 'Signature VALID: the token was not altered and the key matches.', mismatch: 'Signature NOT valid: the key/secret is wrong or the token was modified.', none: 'alg is "none": there is no signature to verify.', unsupported: (a) => 'Algorithm not supported for verification: ' + a + '.', nokey: 'Enter the secret or the public key.', badkey: 'The key is invalid or does not fit the token\'s algorithm.', nocrypto: 'This browser has no WebCrypto (HTTPS is required).', decode: 'The token cannot be read.', pemtype: (t) => 'A PUBLIC key in "PUBLIC KEY" (SPKI) format is needed; this one is "' + t + '". Never paste a private key.' },
        encH: 'Build a test token (HS256)', encWarn: 'FOR TESTS ONLY: do not use these tokens or real secrets in production. Production tokens are signed on the server with a proven library.', hLab: 'Header (JSON)', pLab: 'Payload (JSON)', sLab: 'Secret', gen: 'Generate token',
        e: { headerJson: 'The header is not a valid JSON object.', payloadJson: 'The payload is not a valid JSON object.', alg: 'Only HS256, HS384 or HS512 can be signed here: set "alg" in the header.', secret: 'Enter a secret.', nocrypto: 'This browser has no WebCrypto (HTTPS is required).' }, locale: 'en-GB'
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const uid = 'jwt-' + Math.random().toString(36).slice(2, 7);
    const copyBtn = (get) => {
        const b = el('button', { type: 'button', className: 'btn small', textContent: T.copy });
        b.addEventListener('click', async () => {
            const v = get();
            try { await navigator.clipboard.writeText(v); }
            catch (e) { const s = el('textarea', { value: v }); document.body.appendChild(s); s.select(); try { document.execCommand('copy'); } catch (e2) { /* nothing */ } s.remove(); }
            b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1500);
        });
        return b;
    };
    const block = (label, text) => el('div', { className: 'jwt-block' }, [el('div', { className: 'jwt-bh' }, [el('span', { className: 'jwt-lab', textContent: label }), copyBtn(() => text)]), el('pre', { className: 'jwt-pre', textContent: text })]);
    const fmtDate = (d) => d.toLocaleString(T.locale, { dateStyle: 'medium', timeStyle: 'medium' });

    const tokenIn = el('textarea', { id: uid + '-t', className: 'input jwt-mono', rows: 5, spellcheck: false, placeholder: T.ph });
    const out = el('div', { className: 'jwt-out' });
    let cur = null;
    function render() {
        out.textContent = ''; cur = null;
        const d = decode(tokenIn.value);
        tokenIn.setAttribute('aria-invalid', d.ok || d.code === 'empty' ? 'false' : 'true');
        if (!d.ok) { out.appendChild(el('p', { className: d.code === 'empty' ? 'hint' : 'jwt-msg bad', textContent: typeof T.err[d.code] === 'function' ? T.err[d.code](d.part !== undefined ? d.part : d.count) : T.err[d.code] })); return; }
        cur = d;
        out.appendChild(el('p', { className: 'jwt-alg' }, [el('span', { className: 'jwt-lab', textContent: T.alg + ': ' }), el('strong', { textContent: d.alg || '?' }), document.createTextNode(d.header.typ ? '  (typ: ' + d.header.typ + ')' : '')]));
        out.appendChild(block(T.header, JSON.stringify(d.header, null, 2)));
        out.appendChild(block(T.payload, JSON.stringify(d.payload, null, 2)));
        out.appendChild(el('div', { className: 'jwt-block' }, [el('div', { className: 'jwt-bh' }, [el('span', { className: 'jwt-lab', textContent: T.sig }), copyBtn(() => d.signature)]), el('pre', { className: 'jwt-pre', textContent: d.signature || '—' }), el('p', { className: 'hint', textContent: T.sigInfo(d.signature.length, d.sigBytes) })]));
        const now = Date.now(), cl = claims(d.payload, now, lang);
        if (cl.length) {
            const tb = el('table', { className: 'jwt-table' }), hr = el('tr');
            [T.claim, T.value, T.when, T.reading].forEach((h) => hr.appendChild(el('th', { textContent: h })));
            tb.appendChild(el('thead', {}, [hr]));
            const body = el('tbody');
            cl.forEach((c) => body.appendChild(el('tr', {}, [el('td', { textContent: c.name }), el('td', { className: 'jwt-mono', textContent: String(typeof c.raw === 'object' ? JSON.stringify(c.raw) : c.raw) }), el('td', { textContent: c.ok ? fmtDate(c.date) : '—' }), el('td', { textContent: c.ok ? c.text : T.w.badClaim(c.name) })])));
            tb.appendChild(body);
            out.append(el('h3', { className: 'jwt-h', textContent: T.claims }), el('div', { className: 'jwt-scroll' }, [tb]));
        }
        const ws = warnings(d.header, d.payload, now);
        if (ws.length) {
            const ul = el('ul', { className: 'jwt-warn' });
            ws.forEach((w) => ul.appendChild(el('li', { className: w.level, textContent: typeof T.w[w.code] === 'function' ? T.w[w.code](w.claim) : T.w[w.code] })));
            out.append(el('h3', { className: 'jwt-h', textContent: T.warn }), ul);
        }
        if (algSpec(d.alg)) {
            const hm = algSpec(d.alg).kind === 'hmac';
            const keyIn = el(hm ? 'input' : 'textarea', { id: uid + '-k', className: 'input jwt-mono', spellcheck: false, autocomplete: 'off' });
            if (hm) keyIn.type = 'text'; else keyIn.rows = 6;
            const res = el('p', { className: 'jwt-msg', role: 'status' });
            const go = el('button', { type: 'button', className: 'btn', textContent: T.verify });
            go.addEventListener('click', async () => {
                const r = await verify(tokenIn.value, keyIn.value);
                res.className = 'jwt-msg ' + (r.ok ? 'ok' : 'bad');
                const m = T.v[r.ok ? 'ok' : r.reason];
                res.textContent = typeof m === 'function' ? m(r.alg || (r.reason || '').slice(8)) : m;
                if (r.reason && /^pemtype:/.test(r.reason)) res.textContent = T.v.pemtype(r.reason.slice(8));
            });
            out.append(el('h3', { className: 'jwt-h', textContent: T.verifyH }), el('label', { htmlFor: uid + '-k', className: 'jwt-lab', textContent: hm ? T.secretLab : T.keyLab }), keyIn, el('div', { className: 'jwt-row' }, [go]), res, el('p', { className: 'hint', textContent: T.verifyNote }));
        }
    }
    tokenIn.addEventListener('input', render);

    // test-token builder
    const encH = el('textarea', { id: uid + '-eh', className: 'input jwt-mono', rows: 3, spellcheck: false, value: '{"alg":"HS256","typ":"JWT"}' });
    const encP = el('textarea', { id: uid + '-ep', className: 'input jwt-mono', rows: 5, spellcheck: false, value: JSON.stringify({ sub: 'test-user', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }, null, 2) });
    const encS = el('input', { id: uid + '-es', className: 'input jwt-mono', type: 'text', spellcheck: false, autocomplete: 'off', value: 'test-secret' });
    const encOut = el('textarea', { id: uid + '-eo', className: 'input jwt-mono', rows: 4, readOnly: true, ariaLabel: T.gen });
    const encMsg = el('p', { className: 'jwt-msg', role: 'status' });
    const gen = el('button', { type: 'button', className: 'btn', textContent: T.gen });
    gen.addEventListener('click', async () => {
        const r = await sign(encH.value, encP.value, encS.value);
        encMsg.className = 'jwt-msg' + (r.ok ? '' : ' bad'); encMsg.textContent = r.ok ? '' : T.e[r.code];
        if (r.ok) { encOut.value = r.token; }
    });
    const lab = (id, t) => el('label', { htmlFor: id, className: 'jwt-lab', textContent: t });
    const enc = el('details', { className: 'jwt-enc' }, [el('summary', { textContent: T.encH }), el('p', { className: 'jwt-msg warn', textContent: T.encWarn }),
        lab(uid + '-eh', T.hLab), encH, lab(uid + '-ep', T.pLab), encP, lab(uid + '-es', T.sLab), encS, el('div', { className: 'jwt-row' }, [gen, copyBtn(() => encOut.value)]), encMsg, encOut]);
    root.append(el('p', { className: 'hint', textContent: T.privacy }), lab(uid + '-t', T.token), tokenIn, out, enc);
    render();
})();
