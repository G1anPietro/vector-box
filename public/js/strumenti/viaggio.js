// js/strumenti/viaggio.js — "Your packet's journey": the real road of the visitor's request (device, DNS, connection + TLS, Cloudflare,
// the home server in Italy, back), with real timings. Where the numbers come from:
//   - DNS, TCP and TLS: the Navigation Timing entry of this page (the connection that loaded it; later requests reuse it);
//   - Cloudflare: /cdn-cgi/trace, answered by the Cloudflare edge itself (colo, TLS, HTTP version, country, address) — its round trip
//     is "you <-> Cloudflare"; missing on a copy not behind Cloudflare, then the CF-Ray header or nothing;
//   - home server: api/viaggio.php (PHP time in the body and in Server-Timing), 5 pings, min and median.
// Pure helpers in `api` (tests/strumenti-viaggio.test.js); every text goes in with textContent. The server's place is only ever "Italy".
(function () {
    'use strict';
    // Cloudflare data centres: IATA code -> [city, lat, lon, Italian name if different]. Unknown codes are shown bare.
    const COLOS = {
        AMS: ['Amsterdam', 52.3, 4.8], ATH: ['Athens', 37.9, 23.7, 'Atene'], BCN: ['Barcelona', 41.4, 2.2, 'Barcellona'], BEG: ['Belgrade', 44.8, 20.5, 'Belgrado'],
        BER: ['Berlin', 52.5, 13.4, 'Berlino'], BRU: ['Brussels', 50.8, 4.4, 'Bruxelles'], BTS: ['Bratislava', 48.1, 17.1], BUD: ['Budapest', 47.5, 19.0],
        CDG: ['Paris', 48.9, 2.4, 'Parigi'], CPH: ['Copenhagen', 55.7, 12.6, 'Copenaghen'], DUB: ['Dublin', 53.3, -6.3, 'Dublino'], DUS: ['Düsseldorf', 51.2, 6.8],
        EDI: ['Edinburgh', 55.9, -3.2, 'Edimburgo'], FCO: ['Rome', 41.9, 12.5, 'Roma'], FRA: ['Frankfurt', 50.1, 8.7, 'Francoforte'], GVA: ['Geneva', 46.2, 6.1, 'Ginevra'],
        HAM: ['Hamburg', 53.6, 10.0, 'Amburgo'], HEL: ['Helsinki', 60.2, 24.9], IST: ['Istanbul', 41.0, 29.0], KBP: ['Kyiv', 50.4, 30.5, 'Kiev'],
        KIV: ['Chișinău', 47.0, 28.9], LHR: ['London', 51.5, -0.1, 'Londra'], LIS: ['Lisbon', 38.7, -9.1, 'Lisbona'], LJU: ['Ljubljana', 46.1, 14.5, 'Lubiana'],
        LUX: ['Luxembourg', 49.6, 6.1, 'Lussemburgo'], LYS: ['Lyon', 45.8, 4.8, 'Lione'], MAD: ['Madrid', 40.4, -3.7], MAN: ['Manchester', 53.5, -2.2],
        MLA: ['Malta', 35.9, 14.5], MRS: ['Marseille', 43.3, 5.4, 'Marsiglia'], MUC: ['Munich', 48.1, 11.6, 'Monaco di Baviera'], MXP: ['Milan', 45.5, 9.2, 'Milano'],
        OSL: ['Oslo', 59.9, 10.8], OTP: ['Bucharest', 44.4, 26.1, 'Bucarest'], PMO: ['Palermo', 38.1, 13.4], PRG: ['Prague', 50.1, 14.4, 'Praga'],
        RIX: ['Riga', 56.9, 24.1], SKG: ['Thessaloniki', 40.6, 22.9, 'Salonicco'], SOF: ['Sofia', 42.7, 23.3], ARN: ['Stockholm', 59.3, 18.1, 'Stoccolma'],
        TLL: ['Tallinn', 59.4, 24.8], VIE: ['Vienna', 48.2, 16.4], VNO: ['Vilnius', 54.7, 25.3], WAW: ['Warsaw', 52.2, 21.0, 'Varsavia'],
        ZAG: ['Zagreb', 45.8, 16.0, 'Zagabria'], ZRH: ['Zurich', 47.4, 8.5, 'Zurigo'], KEF: ['Reykjavík', 64.1, -21.9],
        IAD: ['Ashburn', 39.0, -77.5], EWR: ['Newark', 40.7, -74.2], ORD: ['Chicago', 41.9, -87.6], DFW: ['Dallas', 32.8, -96.8], ATL: ['Atlanta', 33.7, -84.4],
        MIA: ['Miami', 25.8, -80.2], DEN: ['Denver', 39.7, -105.0], LAX: ['Los Angeles', 34.1, -118.2], SJC: ['San Jose', 37.3, -121.9], SEA: ['Seattle', 47.6, -122.3],
        YYZ: ['Toronto', 43.7, -79.4], YVR: ['Vancouver', 49.3, -123.1], MEX: ['Mexico City', 19.4, -99.1, 'Città del Messico'], BOG: ['Bogotá', 4.7, -74.1],
        LIM: ['Lima', -12.0, -77.0], GRU: ['São Paulo', -23.6, -46.6, 'San Paolo'], EZE: ['Buenos Aires', -34.6, -58.4], SCL: ['Santiago', -33.4, -70.6],
        LOS: ['Lagos', 6.5, 3.4], NBO: ['Nairobi', -1.3, 36.8], JNB: ['Johannesburg', -26.2, 28.0], CPT: ['Cape Town', -33.9, 18.4, 'Città del Capo'],
        CAI: ['Cairo', 30.0, 31.2, 'Il Cairo'], TLV: ['Tel Aviv', 32.1, 34.8], DXB: ['Dubai', 25.2, 55.3], BOM: ['Mumbai', 19.1, 72.9], DEL: ['New Delhi', 28.6, 77.2, 'Nuova Delhi'],
        MAA: ['Chennai', 13.1, 80.3], SIN: ['Singapore', 1.35, 103.8], KUL: ['Kuala Lumpur', 3.1, 101.7], CGK: ['Jakarta', -6.2, 106.8, 'Giacarta'],
        BKK: ['Bangkok', 13.8, 100.5], MNL: ['Manila', 14.6, 121.0], HKG: ['Hong Kong', 22.3, 114.2], TPE: ['Taipei', 25.0, 121.6], ICN: ['Seoul', 37.6, 127.0],
        NRT: ['Tokyo', 35.7, 139.7], KIX: ['Osaka', 34.7, 135.5], SYD: ['Sydney', -33.9, 151.2], MEL: ['Melbourne', -37.8, 145.0], AKL: ['Auckland', -36.8, 174.8],
    };
    // the world map (assets/stats/world.json) is equirectangular: x = lon + 180, y = 84 - lat
    const xy = (lat, lon) => [Math.round((lon + 180) * 10) / 10, Math.round((84 - lat) * 10) / 10];

    /** The text of /cdn-cgi/trace ("key=value" lines) -> {colo, tls, http, loc, ip}, or null when it is not Cloudflare's answer. */
    function parseTrace(text) {
        const o = {};
        for (const line of String(text || '').split('\n')) { const i = line.indexOf('='); if (i > 0) o[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
        return /^[A-Z]{3}$/.test(o.colo || '') ? { colo: o.colo, tls: o.tls || '', http: o.http || '', loc: /^[A-Z]{2}$/.test(o.loc || '') ? o.loc : '', ip: o.ip || '' } : null;
    }
    /** IATA code -> {code, city, x, y}; an unknown code keeps the bare code as its name and has no place on the map. */
    function colo(code, lang) {
        const c = COLOS[code];
        return c ? { code, city: (lang === 'it' && c[3]) || c[0], x: xy(c[1], c[2])[0], y: xy(c[1], c[2])[1] } : { code, city: code, x: null, y: null };
    }
    /** Centre of a country path of world.json: the middle of the bounding box of its biggest piece (same rule as tracerouteCentroid in PHP). */
    function centroid(d) {
        let best = null, bestArea = -1;
        for (const piece of String(d || '').split(/(?=M)/)) {
            const p = [...piece.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)];
            if (!p.length) continue;
            const xs = p.map((q) => +q[1]), ys = p.map((q) => +q[2]);
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            if ((x1 - x0) * (y1 - y0) > bestArea) { bestArea = (x1 - x0) * (y1 - y0); best = [Math.round((x0 + x1) * 5) / 10, Math.round((y0 + y1) * 5) / 10]; }
        }
        return best;
    }
    /** Smallest and median of a list of numbers (null for an empty list). */
    function stats(a) {
        if (!a.length) return null;
        const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
        return { min: s[0], median: s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
    }
    /** The three legs of one trip: you <-> Cloudflare (edge round trip), Cloudflare <-> home (the rest of the wait minus PHP), PHP. */
    function legs(edge, total, server) {
        return { toEdge: edge, edgeHome: edge === null ? null : Math.max(0, total - edge - server), server };
    }
    /** Map window (SVG viewBox) around the points, landscape, never smaller than ~a third of Europe. */
    function frame(points) {
        const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        let w = Math.max(40, Math.max(...xs) - Math.min(...xs) + 24), h = Math.max(...ys) - Math.min(...ys) + 16;
        w = Math.min(360, Math.max(w, h * 1.8)); h = w / 1.8;
        const r = (n) => Math.round(n * 10) / 10;
        return [r(cx - w / 2), r(cy - h / 2), r(w), r(h)];
    }
    const browserName = (ua) => /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox'
        : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';

    const api = { parseTrace, colo, centroid, stats, legs, frame, browserName, xy, COLOS };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const root = document.getElementById('tool-viaggio');
    if (!root) return;
    const lang = document.documentElement.lang === 'it' ? 'it' : 'en';
    const T = lang === 'it' ? {
        run: 'Manda 5 pacchetti', again: 'Rimanda 5 pacchetti', busy: 'Il pacchetto è in viaggio…', slow: 'Troppi pacchetti: aspetta un minuto.',
        fail: 'Il pacchetto non è tornato. Riprova tra poco.', map: 'Mappa del viaggio: tu, il data center di Cloudflare e il server in Italia',
        you: 'tu', home: 'Italia (server)', steps: {
            device: ['Il tuo dispositivo', 'Il browser mette la richiesta in un pacchetto e la manda fuori dalla tua rete, verso internet.'],
            dns: ['DNS', 'Il nome del sito va trasformato in un indirizzo numerico: il dispositivo lo chiede a un server DNS.'],
            conn: ['Connessione e TLS', 'Prima dei dati, dispositivo e server si mettono d\'accordo per parlare (TCP, o QUIC con HTTP/3) e scelgono le chiavi di cifratura (TLS): da qui in poi nessuno lungo la strada può leggere il pacchetto.'],
            cf: ['Cloudflare', 'Il pacchetto arriva al data center di Cloudflare più vicino. Cloudflare ferma gli attacchi, nasconde l\'indirizzo vero del server e apre una sua connessione verso casa.'],
            home: ['Il server di casa, in Italia', 'Il pacchetto attraversa internet fino a un piccolo server di casa, in Italia. nginx lo riceve e lo passa a PHP, che prepara la risposta.'],
            back: ['Ritorno da te', 'La risposta fa la stessa strada al contrario. Il tempo tra l\'invio e il primo byte della risposta è il viaggio di andata e ritorno (TTFB).'],
        },
        ip: (a) => 'Il tuo indirizzo: ' + a + ' (lo vedi solo tu: questo strumento non lo salva).', from: (c) => 'Paese: ' + c,
        proto: { h3: 'HTTP/3 (QUIC su UDP)', h2: 'HTTP/2', 'http/1.1': 'HTTP/1.1' }, atLoad: 'Misurato quando questa pagina si è caricata.',
        dns0: '0 ms: l\'indirizzo era già in una cache (browser, sistema o router), quindi non c\'era nessuno da interrogare.',
        conn0: '0 ms: la connessione era già aperta, il browser l\'ha riusata.', quic: 'Con HTTP/3 connessione e TLS sono un unico scambio (QUIC).',
        tcp: 'TCP', tls: 'TLS', tlsHop: (v) => v + ' tra te e Cloudflare', httpHop: (v) => 'Parli con Cloudflare in ' + v + '.', noTls: 'Niente cifratura: questa è una copia locale in HTTP semplice.',
        originTls: (v) => v + ' tra Cloudflare e il server di casa', originHttp: (v) => 'Cloudflare parla al server di casa in ' + v + '.',
        colo: (c) => c.code + (c.city !== c.code ? ' · ' + c.city : ''), edge: (s) => 'Tu ↔ Cloudflare: minimo ' + s.min + ', mediano ' + s.median + '.',
        ray: 'Il codice viene dall\'header CF-Ray: /cdn-cgi/trace non ha risposto.',
        noCf: 'Non sulla strada: questa copia del sito non è dietro Cloudflare (per esempio una copia locale).',
        php: (s) => 'PHP ' + s.median, phpMore: 'Tempo di lavoro del server per ogni richiesta (anche nell\'header Server-Timing).',
        cfHome: (s) => 'Cloudflare ↔ Italia: circa ' + s + ' (il resto dell\'attesa, tolto il tempo di PHP).',
        rtt: (s) => 'mediano ' + s.median + ' (minimo ' + s.min + ')', trips: (a) => '5 viaggi: ' + a.join(', ') + '.',
        total: (v) => 'Risposta completa in ' + v + ' (fino all\'ultimo byte).', unknown: 'non disponibile',
    } : {
        run: 'Send 5 packets', again: 'Send 5 packets again', busy: 'The packet is on its way…', slow: 'Too many packets: wait a minute.',
        fail: 'The packet did not come back. Try again shortly.', map: 'Map of the journey: you, the Cloudflare data centre and the server in Italy',
        you: 'you', home: 'Italy (server)', steps: {
            device: ['Your device', 'Your browser wraps the request in a packet and sends it out of your network, towards the internet.'],
            dns: ['DNS', 'The site name has to become a numeric address: your device asks a DNS server for it.'],
            conn: ['Connection and TLS', 'Before any data, your device and the server agree to talk (TCP, or QUIC with HTTP/3) and pick the encryption keys (TLS): from here on nobody along the way can read the packet.'],
            cf: ['Cloudflare', 'The packet reaches the nearest Cloudflare data centre. Cloudflare stops attacks, hides the real address of the server and opens its own connection towards home.'],
            home: ['The home server, in Italy', 'The packet crosses the internet to a small server at home, in Italy. nginx receives it and hands it to PHP, which prepares the answer.'],
            back: ['Back to you', 'The answer takes the same road backwards. The time from sending to the first byte of the answer is the round trip (TTFB).'],
        },
        ip: (a) => 'Your address: ' + a + ' (only you see it: this tool does not save it).', from: (c) => 'Country: ' + c,
        proto: { h3: 'HTTP/3 (QUIC over UDP)', h2: 'HTTP/2', 'http/1.1': 'HTTP/1.1' }, atLoad: 'Measured when this page loaded.',
        dns0: '0 ms: the address was already in a cache (browser, system or router), so nobody had to be asked.',
        conn0: '0 ms: the connection was already open and the browser reused it.', quic: 'With HTTP/3, connection and TLS are one single exchange (QUIC).',
        tcp: 'TCP', tls: 'TLS', tlsHop: (v) => v + ' between you and Cloudflare', httpHop: (v) => 'You talk to Cloudflare in ' + v + '.', noTls: 'No encryption: this is a local copy over plain HTTP.',
        originTls: (v) => v + ' between Cloudflare and the home server', originHttp: (v) => 'Cloudflare talks to the home server in ' + v + '.',
        colo: (c) => c.code + (c.city !== c.code ? ' · ' + c.city : ''), edge: (s) => 'You ↔ Cloudflare: min ' + s.min + ', median ' + s.median + '.',
        ray: 'The code comes from the CF-Ray header: /cdn-cgi/trace did not answer.',
        noCf: 'Not on the road: this copy of the site is not behind Cloudflare (a local copy, for example).',
        php: (s) => 'PHP ' + s.median, phpMore: 'Time the server worked on each request (also in the Server-Timing header).',
        cfHome: (s) => 'Cloudflare ↔ Italy: about ' + s + ' (the rest of the wait, minus the PHP time).',
        rtt: (s) => 'median ' + s.median + ' (min ' + s.min + ')', trips: (a) => '5 trips: ' + a.join(', ') + '.',
        total: (v) => 'Whole answer in ' + v + ' (to the last byte).', unknown: 'not available',
    };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const NS = 'http://www.w3.org/2000/svg';
    const ms = (v) => (v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' ms';
    const fmtS = (s) => ({ min: ms(s.min), median: ms(s.median) });
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const svgEl = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
    const regionName = (cc) => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(cc) || cc; } catch (e) { return cc; } };

    const btn = el('button', 'btn', T.run); btn.type = 'button';
    const msg = el('p', 'hint vj-msg'); msg.setAttribute('role', 'status');
    const bar = el('div', 'vj-bar'); bar.append(btn, msg);
    const svg = svgEl('svg', { class: 'vj-map', viewBox: '0 0 360 142', role: 'img', 'aria-label': T.map, preserveAspectRatio: 'xMidYMid meet' });
    const road = el('div', 'vj-road'), packet = el('span', 'vj-packet'), ol = el('ol', 'vj-steps');
    packet.setAttribute('aria-hidden', 'true');
    const S = {};
    for (const k of Object.keys(T.steps)) {
        const li = el('li', 'vj-step'), body = el('div', 'vj-body');
        S[k] = { li, val: el('p', 'vj-val', '…'), more: el('div', 'vj-more') };
        body.append(el('h3', '', T.steps[k][0]), S[k].val, el('p', 'hint', T.steps[k][1]), S[k].more);
        li.append(el('span', 'vj-mark'), body);
        ol.appendChild(li);
    }
    road.append(packet, ol);
    root.append(bar, svg, road);

    let world = null, timers = [], n = 0, noTrace = false;
    const loadWorld = () => world || (world = fetch('../assets/stats/world.json').then((r) => r.json()).catch(() => ({ countries: {} })));

    /** One timed request: the round trip to the first byte (Resource Timing, else the wall clock) and the whole answer. */
    async function timed(url, json) {
        const abs = new URL(url, location.href).href;
        const t0 = performance.now();
        const res = await fetch(abs, { cache: 'no-store', credentials: 'omit' });
        const body = json ? await res.json().catch(() => null) : await res.text();
        const t1 = performance.now();
        await new Promise((r) => setTimeout(r, 0));   // let the browser file the timing entry
        const e = performance.getEntriesByName(abs).pop();
        const ok = e && e.requestStart > 0 && e.responseStart >= e.requestStart;
        return { res, body, ttfb: ok ? e.responseStart - e.requestStart : t1 - t0, total: e && e.responseEnd > 0 ? e.responseEnd - e.startTime : t1 - t0 };
    }

    async function measure() {
        const out = { trace: null, ray: '', edge: [], ttfb: [], total: [], server: [], api: null };
        for (let i = 0; i < 5; i++) {
            if (!noTrace) {
                const t = await timed('/cdn-cgi/trace', false).catch(() => null);
                const p = t && t.res.ok ? parseTrace(t.body) : null;
                if (!p) noTrace = true;   // not behind Cloudflare: stop asking
                else { out.trace = p; out.edge.push(t.ttfb); }
            }
            const a = await timed('../api/viaggio.php?n=' + Date.now() + '-' + (n++), true);
            if (a.res.status === 429) throw new Error('slow');
            if (!a.res.ok || !a.body || !a.body.success) throw new Error('fail');
            out.api = a.body; out.ray = (a.res.headers.get('cf-ray') || '').split('-').pop();
            out.ttfb.push(a.ttfb); out.total.push(a.total); out.server.push(a.body.server_ms);
        }
        return out;
    }

    function fill(m, w) {
        const nav = performance.getEntriesByType('navigation')[0] || {};
        const set = (k, val, lines) => { S[k].val.textContent = val; S[k].more.replaceChildren(...lines.filter(Boolean).map((l) => el('p', 'vj-line', l))); };
        const proto = nav.nextHopProtocol || '';
        const cc = (m.trace && m.trace.loc) || m.api.country || '';
        const ip = (m.trace && m.trace.ip) || m.api.ip || '';
        set('device', [browserName(navigator.userAgent), T.proto[proto] || proto].filter(Boolean).join(' · ') || T.unknown,
            [cc ? T.from(regionName(cc)) : '', ip ? T.ip(ip) : '']);
        const dns = Math.max(0, (nav.domainLookupEnd || 0) - (nav.domainLookupStart || 0));
        set('dns', ms(dns), [dns < 0.5 ? T.dns0 : '', T.atLoad]);
        const tlsStart = nav.secureConnectionStart > 0 ? nav.secureConnectionStart : 0;
        const conn = Math.max(0, (nav.connectEnd || 0) - (nav.connectStart || 0));
        const tcp = tlsStart ? Math.max(0, tlsStart - nav.connectStart) : conn, tls = tlsStart ? Math.max(0, nav.connectEnd - tlsStart) : 0;
        set('conn', conn < 0.5 ? ms(0) : T.tcp + ' ' + ms(tcp) + (tlsStart ? ' + ' + T.tls + ' ' + ms(tls) : ''), [
            conn < 0.5 ? T.conn0 : '', proto === 'h3' ? T.quic : '',
            m.trace && m.trace.tls ? T.tlsHop(m.trace.tls.replace('TLSv', 'TLS ')) : location.protocol === 'http:' ? T.noTls : '',
            m.api.origin_tls ? T.originTls(m.api.origin_tls.replace('TLSv', 'TLS ')) : '', T.atLoad]);
        const code = (m.trace && m.trace.colo) || (/^[A-Z]{3}$/.test(m.ray) ? m.ray : '');
        const c = code ? colo(code, lang) : null, edge = stats(m.edge);
        set('cf', c ? T.colo(c) : '—', c ? [edge ? T.edge(fmtS(edge)) : '', m.trace ? '' : T.ray, m.trace && m.trace.http ? T.httpHop(m.trace.http.toUpperCase()) : ''] : [T.noCf]);
        const server = stats(m.server), ttfb = stats(m.ttfb), total = stats(m.total);
        const lg = legs(edge && edge.median, ttfb.median, server.median);
        set('home', T.php(fmtS(server)), [T.phpMore, lg.edgeHome !== null ? T.cfHome(ms(lg.edgeHome)) : '', m.api.origin_http && c ? T.originHttp(m.api.origin_http) : '']);
        set('back', T.rtt(fmtS(ttfb)), [T.trips(m.ttfb.map((v) => ms(v))), T.total(ms(total.median))]);
        drawMap(w, cc, c);
    }

    function drawMap(w, cc, c) {
        svg.replaceChildren();
        const land = svgEl('g', { class: 'vj-land' });
        for (const k in w.countries) land.appendChild(svgEl('path', { d: w.countries[k].d }));
        svg.appendChild(land);
        const it = w.countries.IT ? centroid(w.countries.IT.d) : xy(42.5, 12.5);
        const pts = [];
        const you = cc && w.countries[cc] ? centroid(w.countries[cc].d) : null;
        if (you) pts.push({ x: you[0], y: you[1], label: T.you, cls: 'you' });
        if (c && c.x !== null) pts.push({ x: c.x, y: c.y, label: 'Cloudflare ' + c.code, cls: 'cf' });
        pts.push({ x: it[0], y: it[1], label: T.home, cls: 'home' });
        if (you && Math.hypot(pts[0].x - it[0], pts[0].y - it[1]) < 2) { pts[0].x -= 2.5; pts[0].y += 2; }   // you are in Italy too: keep both dots visible
        const [x, y, vw, vh] = frame(pts);
        svg.setAttribute('viewBox', [x, y, vw, vh].join(' '));
        const r = vw / 110, fs = vw / 28;
        const d = 'M' + pts.map((p) => p.x + ' ' + p.y).join(' L') + (pts.length > 1 ? ' L' + pts.slice(0, -1).reverse().map((p) => p.x + ' ' + p.y).join(' L') : '');
        if (pts.length > 1) svg.appendChild(svgEl('path', { d, class: 'vj-route', 'stroke-width': r / 2.5 }));
        pts.forEach((p, i) => {
            svg.appendChild(svgEl('circle', { cx: p.x, cy: p.y, r, class: 'vj-pt vj-' + p.cls }));
            svg.appendChild(svgEl('text', { x: p.x + r * 1.6, y: p.y + (i % 2 ? fs * 1.1 : -r), 'font-size': fs, class: 'vj-label' }, p.label));
        });
        if (pts.length > 1 && !calm) {   // the packet: there and back along the route (no moving dot with reduced motion)
            const dot = svgEl('circle', { r: r * 0.8, class: 'vj-dot' });
            dot.appendChild(svgEl('animateMotion', { dur: pts.length * 1.4 + 's', repeatCount: 'indefinite', path: d }));
            svg.appendChild(dot);
        }
    }

    /** Lights the stops one after the other, the packet sliding down the rail (all at once with reduced motion). */
    function travel() {
        timers.forEach(clearTimeout); timers = [];
        const lis = [...ol.children];
        lis.forEach((li) => li.classList.remove('on'));
        lis.forEach((li, i) => timers.push(setTimeout(() => {
            li.classList.add('on');
            packet.style.transform = 'translateY(' + (li.offsetTop + 4) + 'px)';
        }, calm ? 0 : i * 380)));
    }

    async function run() {
        btn.disabled = true; msg.textContent = T.busy;
        for (const k in S) { S[k].val.textContent = '…'; S[k].more.replaceChildren(); }
        try {
            const [m, w] = await Promise.all([measure(), loadWorld()]);
            fill(m, w);
            msg.textContent = '';
            travel();
        } catch (err) {
            msg.textContent = err.message === 'slow' ? T.slow : T.fail;
        }
        btn.disabled = false; btn.textContent = T.again;
    }
    btn.addEventListener('click', run);
    // measure by itself only when this tool is the one on screen (the tools page shows one at a time)
    const section = root.closest('section');
    let started = false;
    const maybe = () => { if (!started && !(section && section.hidden)) { started = true; run(); } };
    maybe();
    window.addEventListener('hashchange', () => setTimeout(maybe, 0));
})();
