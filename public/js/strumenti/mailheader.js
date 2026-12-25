// js/strumenti/mailheader.js — e-mail header analyser: Received path with delays, SPF/DKIM/DMARC/ARC results, alignment, spam headers, oddities. Parsed locally: nothing is sent anywhere.
(function () {
    'use strict';
    // ---- encoded words ----
    function bytesToText(bytes, charset) {
        try { return new TextDecoder((charset || 'utf-8').trim().toLowerCase().replace(/^utf8$/, 'utf-8')).decode(bytes); }
        catch (e) { return Array.from(bytes, (b) => String.fromCharCode(b)).join(''); }
    }
    function decodeWords(str) {
        const s = String(str == null ? '' : str);
        // whitespace between two adjacent encoded words is dropped (RFC 2047)
        return s.replace(/(=\?[^?\s]+\?[bBqQ]\?[^?\s]*\?=)\s+(?==\?[^?\s]+\?[bBqQ]\?[^?\s]*\?=)/g, '$1').replace(/=\?([^?\s]+?)(?:\*[^?]*)?\?([bBqQ])\?([^?\s]*)\?=/g, (all, cs, enc, text) => {
            try {
                let bytes;
                if (enc.toUpperCase() === 'B') bytes = Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0));
                else {
                    const t = text.replace(/_/g, ' '), out = [];
                    for (let i = 0; i < t.length; i++) {
                        if (t[i] === '=' && /^[0-9a-fA-F]{2}$/.test(t.substr(i + 1, 2))) { out.push(parseInt(t.substr(i + 1, 2), 16)); i += 2; }
                        else out.push(t.charCodeAt(i) & 255);
                    }
                    bytes = Uint8Array.from(out);
                }
                return bytesToText(bytes, cs);
            } catch (e) { return all; }
        });
    }

    // ---- header block ----
    function parseHeaders(raw) {
        const lines = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n').split('\n'), out = [];
        for (const line of lines) {
            if (line.trim() === '' ) { if (out.length) break; else continue; }
            if (/^[ \t]/.test(line)) { if (out.length) out[out.length - 1].value += ' ' + line.trim(); continue; }
            const m = /^([^\s:]+):[ \t]*(.*)$/.exec(line);
            if (m) out.push({ name: m[1], value: m[2].trimEnd() });
        }
        return out;
    }
    const get = (hs, n) => { const k = n.toLowerCase(), h = hs.find((x) => x.name.toLowerCase() === k); return h ? h.value : null; };
    const all = (hs, n) => { const k = n.toLowerCase(); return hs.filter((x) => x.name.toLowerCase() === k).map((x) => x.value); };

    // ---- dates ----
    const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
    const ZONES = { gmt: 0, utc: 0, ut: 0, z: 0, est: -300, edt: -240, cst: -360, cdt: -300, mst: -420, mdt: -360, pst: -480, pdt: -420 };
    function parseDate(s) {
        const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([+-]\d{4}|[A-Za-z]{1,4})?/.exec(String(s || '').replace(/\([^)]*\)/g, ' '));
        if (!m || MON[m[2].toLowerCase()] == null) return null;
        let y = +m[3]; if (y < 100) y += y < 50 ? 2000 : 1900;
        let off = 0;
        if (m[7]) off = /^[+-]/.test(m[7]) ? (m[7][0] === '-' ? -1 : 1) * (+m[7].slice(1, 3) * 60 + +m[7].slice(3, 5)) : (ZONES[m[7].toLowerCase()] || 0);
        const t = Date.UTC(y, MON[m[2].toLowerCase()], +m[1], +m[4], +m[5], +(m[6] || 0)) - off * 60000;
        return Number.isNaN(t) ? null : new Date(t);
    }

    // ---- Received ----
    const V4 = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/;
    function findIp(s) {
        const m6 = /\[(?:IPv6:)?([0-9a-f:.]{3,45})\]/i.exec(s) || /\bIPv6:([0-9a-f:.]+)/i.exec(s) || /\(((?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4})\)/i.exec(s);
        const m4 = V4.exec(s);
        const c6 = m6 && /:/.test(m6[1]) ? m6[1] : null;
        if (m4 && (!c6 || m4.index < s.indexOf(m6[0]))) return m4[0];
        return c6 || (m4 && m4[0]) || null;
    }
    function parseReceived(line) {
        let s = String(line == null ? '' : line).replace(/^Received:\s*/i, '').replace(/\s+/g, ' ').trim();
        const semi = s.lastIndexOf(';');
        const date = semi >= 0 ? parseDate(s.slice(semi + 1)) : null, dateText = semi >= 0 ? s.slice(semi + 1).trim() : '';
        const body = semi >= 0 ? s.slice(0, semi) : s;
        const byIdx = body.search(/\bby\s/i), fromPart = byIdx > 0 ? body.slice(0, byIdx) : (/^\s*from\s/i.test(body) ? body : '');
        const byPart = byIdx >= 0 ? body.slice(byIdx) : '';
        const fm = /\bfrom\s+(\S+)/i.exec(fromPart), bm = /\bby\s+(\S+)/i.exec(byPart);
        const wm = /\bwith\s+(.+?)(?=\s+id\s|\s+for\s|$)/i.exec(byPart);
        const withFull = wm ? wm[1].trim() : '';
        const rdns = /\(([^\s()\[\]]+)\.?\s*\[/.exec(fromPart);
        return {
            from: fm ? fm[1] : '', rdns: rdns ? rdns[1].replace(/\.$/, '') : '', ip: findIp((/\(([^)]*)\)/.exec(fromPart) || [])[1] || '') || findIp(fromPart), // the address in (...) is the one the server saw; the [..] after HELO is only what the client claimed
            by: bm ? bm[1] : '', protocol: withFull.split(/\s+/)[0] || '', withFull,
            tls: /\bESMTPS|\bSMTPS|ESMTPSA|\bTLS|STARTTLS/i.test(withFull + ' ' + byPart) || /version=TLS/i.test(byPart),
            id: ((/\bid\s+(\S+)/i.exec(byPart) || [])[1] || '').replace(/;$/, ''), for: ((/\bfor\s+<?([^>\s;]+)/i.exec(byPart) || [])[1] || ''),
            date, dateText
        };
    }

    // ---- Authentication-Results ----
    function parseAuthResults(str) {
        const comments = [];
        let s = String(str == null ? '' : str).replace(/\s+/g, ' ');
        let prev; do { prev = s; s = s.replace(/\(([^()]*)\)/g, (a, c) => { comments.push(c); return '\u0001' + (comments.length - 1) + '\u0001'; }); } while (s !== prev);
        const segs = s.split(';').map((x) => x.trim()).filter(Boolean);
        let authserv = '', instance = null;
        const bare = (x) => x.replace(/\u0001\d+\u0001/g, '').trim();
        if (segs.length && /^i=\d+$/.test(bare(segs[0]))) instance = +bare(segs.shift()).slice(2);
        if (segs.length && !bare(segs[0]).includes('=')) authserv = bare(segs.shift()).split(' ')[0];
        const results = [];
        for (const seg of segs) {
            const m = /^([a-z0-9_-]+)\s*=\s*([a-z]+)\s*(.*)$/i.exec(seg);
            if (!m) continue;
            const cm = [], rest = m[3].replace(/\u0001(\d+)\u0001/g, (a, i) => { cm.push(comments[+i]); return ' '; });
            const props = {};
            rest.replace(/([a-z0-9_-]+\.[a-z0-9_-]+)\s*=\s*("[^"]*"|\S+)/gi, (a, k, v) => { props[k.toLowerCase()] = v.replace(/^"|"$/g, ''); return ''; });
            const dom = (x) => (x ? String(x).replace(/^.*@/, '').replace(/[<>]/g, '').toLowerCase() : '');
            const method = m[1].toLowerCase();
            let domain = '';
            if (method === 'dkim' || method === 'arc') domain = dom(props['header.d'] || props['header.i']);
            else if (method === 'spf') domain = dom(props['smtp.mailfrom'] || props['smtp.helo']);
            else if (method === 'dmarc') domain = dom(props['header.from']);
            else domain = dom(props['header.from'] || props['smtp.mailfrom'] || props['header.d']);
            results.push({ method, result: m[2].toLowerCase(), comment: cm.join(' ').trim(), props, domain, selector: props['header.s'] || '' });
        }
        return { authserv, instance, results };
    }

    // ---- DKIM-Signature ----
    function parseDkim(v) {
        const t = {};
        String(v || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) t[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).replace(/\s+/g, '').trim(); });
        return { d: t.d || '', s: t.s || '', a: t.a || '', c: t.c || '', h: t.h || '', t: t.t || '', i: t.i || '' };
    }

    // ---- addresses ----
    function parseAddress(v) {
        const d = decodeWords(String(v || '')).trim();
        const m = /^(.*)<([^<>]+)>\s*$/.exec(d) || /^(.*?)<([^<>]+)>/.exec(d);
        if (m) return { name: m[1].replace(/^\s*"|"\s*$/g, '').trim(), addr: m[2].trim().toLowerCase() };
        const b = /(?:^|[\s<>"(),;])([^\s<>"(),;]+@[^\s<>"(),;]+)/.exec(d);   // only from the start of a word: a very long line must not be read again from every letter
        return { name: '', addr: b ? b[1].toLowerCase() : d.toLowerCase() };
    }
    const domainOf = (a) => (a && a.includes('@') ? a.split('@').pop().replace(/[>\s]/g, '').toLowerCase() : '');
    const SLD = ['co', 'com', 'org', 'net', 'gov', 'ac', 'edu'];
    function orgDomain(d) { // approximation of the organisational domain (no public suffix list)
        const p = String(d || '').split('.').filter(Boolean);
        if (p.length <= 2) return p.join('.');
        const n = p.length >= 3 && p[p.length - 1].length === 2 && SLD.includes(p[p.length - 2]) ? 3 : 2;
        return p.slice(-n).join('.');
    }

    // ---- texts ----
    const M = {
        it: {
            noFrom: 'Manca l\'intestazione From.', noDate: 'Manca l\'intestazione Date.', noMid: 'Manca l\'intestazione Message-ID.', noRecv: 'Nessuna intestazione Received: il messaggio potrebbe essere stato incollato in modo incompleto.',
            dup: (n, c) => 'L\'intestazione ' + n + ' compare ' + c + ' volte (dovrebbe essere una sola).', replyTo: (a, b) => 'Reply-To (' + a + ') è diverso da From (' + b + '): le risposte non vanno al mittente.',
            rpath: (a, b) => 'Return-Path (' + a + ') è su un dominio diverso da From (' + b + ').', skew: (a, b) => 'Orologio incoerente: «' + b + '» ha una data precedente a «' + a + '» (differenza negativa).',
            slow: (a, b, t) => 'Ritardo di ' + t + ' tra «' + a + '» e «' + b + '».', noDkim: 'Nessuna firma DKIM-Signature.', nameAddr: (a) => 'Il nome visualizzato contiene un indirizzo (' + a + ') diverso da quello reale.',
            noAuth: 'Nessuna intestazione Authentication-Results (SPF/DKIM/DMARC non verificabili da qui).', future: 'La data del messaggio è nel futuro rispetto all\'ultimo passaggio.',
            alignOk: (a, b) => 'Allineati: ' + a + ' e ' + b + ' sono lo stesso dominio.', alignRel: (a, b) => a + ' e ' + b + ' sono sottodomini dello stesso dominio (allineamento rilassato: va bene per DMARC).', alignBad: (a, b) => a + ' e ' + b + ' sono domini diversi (non allineati).',
            r: { pass: 'Superato.', fail: 'Fallito.', softfail: 'Fallito in modo morbido: il dominio sconsiglia questo mittente ma non lo vieta.', neutral: 'Neutro: il dominio non dice né sì né no.', none: 'Nessun dato: nessun record o nessuna firma.', temperror: 'Errore temporaneo (per esempio DNS non raggiungibile).', permerror: 'Errore permanente: il record del dominio è sbagliato.', policy: 'Respinto da una regola locale.', hardfail: 'Fallito.', bestguesspass: 'Probabilmente superato (stima).' },
            m: { spf: 'SPF: il server che ha inviato è autorizzato dal dominio del mittente?', dkim: 'DKIM: la firma crittografica del dominio è valida?', dmarc: 'DMARC: il dominio del From è allineato con SPF o DKIM e che cosa dice la sua policy?', arc: 'ARC: catena di autenticazione conservata dai server che inoltrano.' },
            ms: (n) => n + ' s', min: 'min', h: 'h'
        },
        en: {
            noFrom: 'The From header is missing.', noDate: 'The Date header is missing.', noMid: 'The Message-ID header is missing.', noRecv: 'No Received headers: the message may have been pasted incompletely.',
            dup: (n, c) => 'The ' + n + ' header appears ' + c + ' times (it should appear once).', replyTo: (a, b) => 'Reply-To (' + a + ') differs from From (' + b + '): replies do not go to the sender.',
            rpath: (a, b) => 'Return-Path (' + a + ') is on a different domain than From (' + b + ').', skew: (a, b) => 'Clock skew: "' + b + '" is dated before "' + a + '" (negative difference).',
            slow: (a, b, t) => 'Delay of ' + t + ' between "' + a + '" and "' + b + '".', noDkim: 'No DKIM-Signature header.', nameAddr: (a) => 'The display name contains an address (' + a + ') different from the real one.',
            noAuth: 'No Authentication-Results header (SPF/DKIM/DMARC cannot be checked from here).', future: 'The message date is in the future compared with the last hop.',
            alignOk: (a, b) => 'Aligned: ' + a + ' and ' + b + ' are the same domain.', alignRel: (a, b) => a + ' and ' + b + ' are subdomains of the same domain (relaxed alignment: fine for DMARC).', alignBad: (a, b) => a + ' and ' + b + ' are different domains (not aligned).',
            r: { pass: 'Passed.', fail: 'Failed.', softfail: 'Soft fail: the domain discourages this sender but does not forbid it.', neutral: 'Neutral: the domain says neither yes nor no.', none: 'No data: no record or no signature.', temperror: 'Temporary error (for example DNS unreachable).', permerror: 'Permanent error: the domain\'s record is broken.', policy: 'Rejected by a local policy.', hardfail: 'Failed.', bestguesspass: 'Probably passed (best guess).' },
            m: { spf: 'SPF: is the sending server authorised by the sender\'s domain?', dkim: 'DKIM: is the domain\'s cryptographic signature valid?', dmarc: 'DMARC: is the From domain aligned with SPF or DKIM, and what is its policy?', arc: 'ARC: authentication chain kept by forwarding servers.' },
            ms: (n) => n + ' s', min: 'min', h: 'h'
        }
    };
    function span(sec, lang) {
        const m = M[lang === 'it' ? 'it' : 'en'], a = Math.abs(Math.round(sec)), sign = sec < 0 ? '-' : '';
        if (a < 60) return sign + a + ' s';
        if (a < 3600) return sign + Math.floor(a / 60) + ' ' + m.min + ' ' + (a % 60) + ' s';
        return sign + Math.floor(a / 3600) + ' ' + m.h + ' ' + Math.floor((a % 3600) / 60) + ' ' + m.min;
    }
    const SPAM_RE = /^(x-spam|x-rspamd|x-barracuda|x-ms-exchange-organization-scl|x-microsoft-antispam$|x-forefront-antispam-report$|x-proofpoint-spam|x-mimecast-spam|x-ovh-spam|x-virus|x-antiabuse$)/i;
    const SPAM_SKIP = /^x-spam-report$/i;

    function analyse(raw, lang) {
        lang = lang === 'it' ? 'it' : 'en'; const m = M[lang];
        const hs = parseHeaders(raw), out = { ok: hs.length > 0, count: hs.length, oddities: [] };
        if (!hs.length) return out;
        const g = (n) => { const v = get(hs, n); return v == null ? null : decodeWords(v); };
        const from = g('From'), fromA = from ? parseAddress(from) : null, rp = get(hs, 'Return-Path'), rpA = rp ? parseAddress(rp) : null, reply = g('Reply-To');
        out.summary = { from: from || '', to: g('To') || '', cc: g('Cc') || '', subject: g('Subject') || '', date: g('Date') || '', messageId: get(hs, 'Message-ID') || '', replyTo: reply || '', returnPath: rp || '' };
        out.dateIso = parseDate(out.summary.date) ? parseDate(out.summary.date).toISOString() : null;
        // Received: top one is the newest, so the timeline is the reverse
        const recv = all(hs, 'Received').map(parseReceived).reverse();
        out.hops = recv.map((h, i) => {
            const prev = i > 0 ? recv[i - 1] : null;
            const delay = prev && prev.date && h.date ? (h.date - prev.date) / 1000 : null;
            let warn = '';
            if (delay != null && delay < -1) warn = 'skew'; else if (delay != null && delay > 300) warn = 'slow';
            return { n: i + 1, from: h.from, rdns: h.rdns, ip: h.ip, by: h.by, protocol: h.protocol, withFull: h.withFull, tls: h.tls, id: h.id, date: h.date ? h.date.toISOString() : null, dateText: h.dateText, delay, delayText: delay == null ? '' : span(delay, lang), warn };
        });
        const first = recv.find((h) => h.date), last = [...recv].reverse().find((h) => h.date);
        out.totalSec = first && last && first !== last ? (last.date - first.date) / 1000 : null;
        out.totalText = out.totalSec == null ? '' : span(out.totalSec, lang);
        // authentication
        out.auth = [];
        for (const h of hs) {
            const k = h.name.toLowerCase();
            if (k === 'authentication-results' || k === 'arc-authentication-results') {
                const p = parseAuthResults(h.value);
                out.auth.push({ header: h.name, authserv: p.authserv, instance: p.instance, results: p.results.map((r) => ({ ...r, text: (m.r[r.result] || '') })) });
            }
        }
        out.receivedSpf = all(hs, 'Received-SPF').map((v) => ({ value: decodeWords(v), result: ((/^\s*(\w+)/.exec(v) || [])[1] || '').toLowerCase() }));
        out.dkim = all(hs, 'DKIM-Signature').map(parseDkim);
        // alignment
        const fromD = domainOf(fromA && fromA.addr), rpD = domainOf(rpA && rpA.addr);
        const cmp = (a, b) => (!a || !b ? null : a === b ? { level: 'ok', text: m.alignOk(a, b) } : orgDomain(a) === orgDomain(b) ? { level: 'relaxed', text: m.alignRel(a, b) } : { level: 'bad', text: m.alignBad(a, b) });
        out.alignment = { from: fromD, returnPath: rpD, dkim: out.dkim.map((d) => d.d), spf: cmp(fromD, rpD), dkimVs: out.dkim.map((d) => ({ d: d.d, ...cmp(fromD, d.d.toLowerCase()) })).filter((x) => x.level) };
        out.listUnsub = { unsubscribe: get(hs, 'List-Unsubscribe') || '', post: get(hs, 'List-Unsubscribe-Post') || '', id: get(hs, 'List-Id') || '' };
        out.mailer = hs.filter((h) => /^(x-mailer|user-agent|x-originating-ip|x-php-originating-script|x-google-smtp-source)$/i.test(h.name)).map((h) => ({ name: h.name, value: decodeWords(h.value) }));
        out.spam = hs.filter((h) => SPAM_RE.test(h.name) && !SPAM_SKIP.test(h.name)).map((h) => ({ name: h.name, value: h.value.length > 400 ? h.value.slice(0, 400) + '…' : h.value }));
        // oddities
        const o = out.oddities;
        if (!from) o.push(m.noFrom);
        if (!get(hs, 'Date')) o.push(m.noDate);
        if (!get(hs, 'Message-ID')) o.push(m.noMid);
        if (!recv.length) o.push(m.noRecv);
        ['Subject', 'From', 'Date', 'Message-ID', 'To', 'Reply-To'].forEach((n) => { const c = all(hs, n).length; if (c > 1) o.push(m.dup(n, c)); });
        if (reply && fromA && parseAddress(reply).addr !== fromA.addr) o.push(m.replyTo(parseAddress(reply).addr, fromA.addr));
        if (fromD && rpD && orgDomain(fromD) !== orgDomain(rpD)) o.push(m.rpath(rpD, fromD));
        if (fromA && fromA.name) { const e = /[^\s<>"]+@[^\s<>"]+/.exec(fromA.name); if (e && e[0].toLowerCase() !== fromA.addr) o.push(m.nameAddr(e[0])); }
        out.hops.forEach((h, i) => {
            if (!i) return;
            const a = out.hops[i - 1].by || out.hops[i - 1].from || '#' + i, b = h.by || h.from || '#' + (i + 1);
            if (h.warn === 'skew') o.push(m.skew(a, b)); else if (h.warn === 'slow') o.push(m.slow(a, b, h.delayText));
        });
        const sent = parseDate(out.summary.date);
        if (sent && last && sent - last.date > 300000) o.push(m.future);
        if (!out.dkim.length) o.push(m.noDkim);
        if (!out.auth.length) o.push(m.noAuth);
        return out;
    }

    function toText(a, lang) {
        if (!a || !a.ok) return '';
        const L = [], s = a.summary;
        [['From', s.from], ['To', s.to], ['Subject', s.subject], ['Date', s.date], ['Message-ID', s.messageId], ['Reply-To', s.replyTo], ['Return-Path', s.returnPath]].forEach((p) => { if (p[1]) L.push(p[0] + ': ' + p[1]); });
        L.push('');
        a.hops.forEach((h) => L.push(h.n + '. ' + (h.from || '?') + (h.ip ? ' [' + h.ip + ']' : '') + ' -> ' + (h.by || '?') + (h.protocol ? ' (' + h.protocol + ')' : '') + (h.date ? ' ' + h.date : '') + (h.delayText ? ' +' + h.delayText : '')));
        a.auth.forEach((x) => x.results.forEach((r) => L.push(x.header + ' ' + r.method + '=' + r.result + (r.domain ? ' ' + r.domain : '') + (r.selector ? ' s=' + r.selector : ''))));
        a.oddities.forEach((x) => L.push('! ' + x));
        return L.join('\n');
    }

    const api = { parseHeaders, decodeWords, parseReceived, parseAuthResults, parseDkim, parseDate, parseAddress, orgDomain, analyse, toText };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const root = document.getElementById('tool-mailheader');
    if (!root) return;
    const it = document.documentElement.lang === 'it', lang = it ? 'it' : 'en';
    const T = it ? {
        paste: 'Incolla qui le intestazioni complete del messaggio', ph: 'Received: from …\nAuthentication-Results: …\nFrom: …', hint: 'In Gmail: ⋮ → «Mostra originale». In Outlook: File → Proprietà → Intestazioni Internet. Tutto è analizzato nel tuo browser: niente viene inviato e nessun IP viene cercato online.',
        clear: 'Svuota', copy: 'Copia', copied: 'Copiato', copyAll: 'Copia il riepilogo', empty: 'Nessuna intestazione riconosciuta: incolla le righe «Nome: valore».',
        summary: 'Messaggio', path: 'Percorso (dal mittente al destinatario)', total: 'Tempo totale', auth: 'Autenticazione', dkim: 'Firme DKIM', align: 'Allineamento dei domini', list: 'Liste e disdetta', mailer: 'Programma e origine', spam: 'Intestazioni antispam', odd: 'Anomalie', none: 'Nessuna anomalia trovata.',
        from: 'Da', by: 'verso', via: 'protocollo', tls: 'cifrato', plain: 'senza cifratura indicata', delay: 'ritardo', ip: 'IP', selector: 'selettore', domain: 'dominio', unsub: 'List-Unsubscribe', lid: 'List-Id', post: 'List-Unsubscribe-Post',
        k: { from: 'Da', to: 'A', cc: 'Cc', subject: 'Oggetto', date: 'Data', messageId: 'Message-ID', replyTo: 'Reply-To', returnPath: 'Return-Path' }, sample: 'Esempio'
    } : {
        paste: 'Paste the full headers of the message here', ph: 'Received: from …\nAuthentication-Results: …\nFrom: …', hint: 'In Gmail: ⋮ → "Show original". In Outlook: File → Properties → Internet headers. Everything is parsed in your browser: nothing is sent and no IP is looked up online.',
        clear: 'Clear', copy: 'Copy', copied: 'Copied', copyAll: 'Copy the summary', empty: 'No header recognised: paste lines like "Name: value".',
        summary: 'Message', path: 'Path (from sender to recipient)', total: 'Total time', auth: 'Authentication', dkim: 'DKIM signatures', align: 'Domain alignment', list: 'Lists and unsubscribe', mailer: 'Software and origin', spam: 'Spam headers', odd: 'Oddities', none: 'No oddity found.',
        from: 'From', by: 'to', via: 'protocol', tls: 'encrypted', plain: 'no encryption mentioned', delay: 'delay', ip: 'IP', selector: 'selector', domain: 'domain', unsub: 'List-Unsubscribe', lid: 'List-Id', post: 'List-Unsubscribe-Post',
        k: { from: 'From', to: 'To', cc: 'Cc', subject: 'Subject', date: 'Date', messageId: 'Message-ID', replyTo: 'Reply-To', returnPath: 'Return-Path' }, sample: 'Example'
    };
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    async function copy(text, btn) {
        try { await navigator.clipboard.writeText(text); }
        catch (e) { const t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* value stays visible */ } t.remove(); }
        const old = btn.dataset.t || btn.textContent; btn.dataset.t = old; btn.textContent = T.copied; setTimeout(() => { btn.textContent = old; }, 1200);
    }
    const cbtn = (text) => { const b = el('button', 'btn small', T.copy); b.type = 'button'; b.addEventListener('click', () => copy(text, b)); return b; };
    const ta = el('textarea', 'input mh-input'); ta.id = 'mh-in'; ta.rows = 10; ta.placeholder = T.ph; ta.spellcheck = false; ta.autocomplete = 'off';
    const lab = el('label', 'mh-label', T.paste); lab.htmlFor = 'mh-in';
    const clear = el('button', 'btn ghost', T.clear); clear.type = 'button';
    const all2 = el('button', 'btn', T.copyAll); all2.type = 'button';
    const bar = el('div', 'mh-bar'); bar.append(clear, all2);
    const out = el('div', 'mh-out');
    root.append(lab, ta, bar, el('p', 'hint', T.hint), out);
    let last = null;
    const h3 = (t) => el('h3', 'mh-h', t);
    function row(k, v, withCopy) { const r = el('div', 'mh-row'); r.append(el('span', 'mh-k', k), el('span', 'mh-v', v)); if (withCopy && v) r.appendChild(cbtn(v)); return r; }
    function render() {
        out.textContent = ''; last = analyse(ta.value, lang);
        if (!ta.value.trim()) return;
        if (!last.ok) { const e = el('p', 'mh-bad', T.empty); e.setAttribute('role', 'alert'); out.appendChild(e); return; }
        const sec = el('section'); sec.appendChild(h3(T.summary));
        Object.keys(T.k).forEach((k) => { if (last.summary[k]) sec.appendChild(row(T.k[k], last.summary[k], true)); });
        out.appendChild(sec);
        // oddities first: it is what people look for
        const od = el('section'); od.appendChild(h3(T.odd));
        if (!last.oddities.length) od.appendChild(el('p', 'mh-good', T.none));
        else { const ul = el('ul', 'mh-list'); last.oddities.forEach((x) => ul.appendChild(el('li', 'mh-warn', x))); od.appendChild(ul); }
        out.appendChild(od);
        if (last.hops.length) {
            const ps = el('section'); ps.appendChild(h3(T.path));
            if (last.totalText) ps.appendChild(el('p', 'hint', T.total + ': ' + last.totalText));
            const ol = el('ol', 'mh-hops');
            last.hops.forEach((h) => {
                const li = el('li', 'mh-hop' + (h.warn ? ' ' + h.warn : ''));
                li.appendChild(el('div', 'mh-hopmain', (h.from || '?') + '  →  ' + (h.by || '?')));
                const det = [];
                if (h.ip) det.push(T.ip + ': ' + h.ip);
                if (h.protocol) det.push(T.via + ': ' + h.protocol + (h.tls ? ' (' + T.tls + ')' : ''));
                if (h.dateText) det.push(h.dateText);
                if (h.delayText) det.push(T.delay + ': ' + h.delayText);
                li.appendChild(el('div', 'mh-hopdet', det.join('  ·  ')));
                if (h.ip) li.appendChild(cbtn(h.ip));
                ol.appendChild(li);
            });
            ps.appendChild(ol); out.appendChild(ps);
        }
        if (last.auth.length || last.receivedSpf.length) {
            const as = el('section'); as.appendChild(h3(T.auth));
            last.auth.forEach((a) => {
                as.appendChild(el('p', 'hint', a.header + (a.instance ? ' #' + a.instance : '') + (a.authserv ? ' — ' + a.authserv : '')));
                a.results.forEach((r) => {
                    const c = r.result === 'pass' ? 'good' : /fail|error/.test(r.result) ? 'bad' : 'mid';
                    const d = el('div', 'mh-auth'); d.appendChild(el('span', 'mh-badge ' + c, r.method.toUpperCase() + ' ' + r.result));
                    const bits = []; if (r.domain) bits.push(T.domain + ' ' + r.domain); if (r.selector) bits.push(T.selector + ' ' + r.selector);
                    d.appendChild(el('span', 'mh-v', (bits.join(', ') + (bits.length ? ' — ' : '') + r.text + (r.comment ? ' (' + r.comment + ')' : '')).trim()));
                    as.appendChild(d);
                });
            });
            last.receivedSpf.forEach((r) => as.appendChild(row('Received-SPF', r.value, true)));
            out.appendChild(as);
        }
        if (last.dkim.length) {
            const ds = el('section'); ds.appendChild(h3(T.dkim));
            last.dkim.forEach((d) => ds.appendChild(row('d=' + d.d, 's=' + d.s + '  a=' + d.a + '  c=' + (d.c || 'simple/simple'), false)));
            out.appendChild(ds);
        }
        const al = last.alignment;
        if (al.spf || al.dkimVs.length) {
            const s = el('section'); s.appendChild(h3(T.align));
            s.appendChild(row('From', al.from, false));
            if (al.returnPath) s.appendChild(row('Return-Path', al.returnPath, false));
            if (al.spf) s.appendChild(el('p', 'mh-' + (al.spf.level === 'bad' ? 'warn' : 'good'), 'Return-Path: ' + al.spf.text));
            al.dkimVs.forEach((x) => s.appendChild(el('p', 'mh-' + (x.level === 'bad' ? 'warn' : 'good'), 'DKIM d=' + x.d + ': ' + x.text)));
            out.appendChild(s);
        }
        const lu = last.listUnsub;
        if (lu.unsubscribe || lu.id) { const s = el('section'); s.appendChild(h3(T.list)); if (lu.id) s.appendChild(row(T.lid, lu.id, true)); if (lu.unsubscribe) s.appendChild(row(T.unsub, lu.unsubscribe, true)); if (lu.post) s.appendChild(row(T.post, lu.post, false)); out.appendChild(s); }
        if (last.mailer.length) { const s = el('section'); s.appendChild(h3(T.mailer)); last.mailer.forEach((x) => s.appendChild(row(x.name, x.value, true))); out.appendChild(s); }
        if (last.spam.length) {
            const s = el('section'); s.appendChild(h3(T.spam)); const tb = el('table', 'mh-table'), sc = el('div', 'mh-scroll');
            last.spam.forEach((x) => { const tr = el('tr'); tr.append(el('td', 'mh-k', x.name), el('td', 'mh-v', x.value)); tb.appendChild(tr); });
            sc.appendChild(tb); s.appendChild(sc); out.appendChild(s);
        }
    }
    ta.addEventListener('input', render);
    clear.addEventListener('click', () => { ta.value = ''; render(); ta.focus(); });
    all2.addEventListener('click', () => { if (last && last.ok) copy(toText(last, lang), all2); });
    render();
})();
