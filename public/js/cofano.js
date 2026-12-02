// public/js/cofano.js — "Under the hood" page: one probe request with its real timings, and the live anonymous numbers,
// both printed like terminal output. splitTimings() and bar() are pure and run in node too (tests/cofano.test.js).
(function (root) {
    'use strict';

    /** Browser timing entry + server timings (ms) -> the time of each stop on the road. Network = waiting time minus the PHP time. */
    function splitTimings(e, s) {
        const setup = Math.max(0, (e.connectEnd || 0) - (e.domainLookupStart || 0));
        const wait = Math.max(0, (e.responseStart || 0) - (e.requestStart || 0));
        const php = s.php_ms || 0, db = (s.db_open_ms || 0) + (s.query_ms || 0);
        return {
            browser: setup,
            nginx: Math.max(0, wait - php),          // Cloudflare + nginx + the network, both ways: they cannot be told apart from here
            php: Math.max(0, php - db),
            db: db,
            back: Math.max(0, (e.responseEnd || 0) - (e.responseStart || 0)),
            total: Math.max(0, (e.responseEnd || 0) - (e.startTime || 0)),
        };
    }
    /** An ASCII bar of `width` cells for part/whole. */
    function bar(part, whole, width) {
        const n = whole > 0 ? Math.min(width, Math.round(width * part / whole)) : 0;
        return '#'.repeat(n) + '.'.repeat(width - n);
    }
    const api = { splitTimings, bar };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Cofano = api;

    const main = document.getElementById('hood');
    if (!main) return;
    const T = JSON.parse(main.dataset.t);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (id) => document.getElementById(id);
    const fmt = (ms) => (ms < 10 ? ms.toFixed(2) : ms < 100 ? ms.toFixed(1) : String(Math.round(ms))) + ' ms';
    const fill = (s, ...v) => v.reduce((t, x) => t.replace(/%[sd]/, x), s);
    const road = $('road'), btn = $('probe'), msg = $('probe-msg');
    const cmd = road.textContent;
    let n = 0, timers = [];

    btn.addEventListener('click', async () => {
        timers.forEach(clearTimeout); timers = [];
        btn.disabled = true; msg.textContent = ''; $('colo').textContent = ''; road.textContent = cmd;
        const url = new URL('../api/cofano.php?action=probe&n=' + Date.now() + '-' + (n++), location.href).href;
        try {
            const res = await fetch(url, { credentials: 'omit', cache: 'no-store' });
            const s = await res.json();
            if (res.status === 429) throw new Error(T.slow);
            if (!res.ok || !s.success) throw new Error(T.fail);
            await new Promise((r) => setTimeout(r, 0));   // let the browser file the timing entry
            const e = performance.getEntriesByName(url).pop() || {};
            const t = splitTimings(e, s);
            const ray = res.headers.get('cf-ray');
            const colo = ray ? ray.split('-').pop() : '';
            const max = Math.max(t.browser, t.nginx, t.php, t.db, t.back);
            const row = (i, id, val, ms) => String(i).padStart(2, '0') + '  ' + T.stops[id].padEnd(11) + val.padStart(9) + (ms === null ? '' : '  ' + bar(ms, max, 10));
            const lines = [
                row(1, 'browser', t.browser ? fmt(t.browser) : T.reused, t.browser),
                row(2, 'cf', colo || T.local, null),
                row(3, 'nginx', fmt(t.nginx), t.nginx),
                row(4, 'php', fmt(t.php), t.php),
                row(5, 'db', fmt(t.db), t.db),
                row(6, 'back', fmt(t.back), t.back),
                '    ' + T.total.padEnd(11) + (t.total ? fmt(t.total) : '?').padStart(9) + '  ' + (e.nextHopProtocol || ''),
            ];
            lines.forEach((l, i) => timers.push(setTimeout(() => { road.textContent += '\n' + l; }, calm ? 0 : (i + 1) * 220)));
            timers.push(setTimeout(() => { $('colo').textContent = colo ? fill(T.colo, colo) : T.noColo; btn.disabled = false; btn.textContent = T.again; },
                                   calm ? 0 : (lines.length + 1) * 220));
        } catch (err) {
            msg.textContent = err.message === T.slow ? T.slow : T.fail;
            btn.disabled = false;
        }
    });

    // ---- the site right now ----
    const size = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
    async function live() {
        if (document.hidden) return;
        try {
            const res = await fetch('../api/cofano.php?action=live', { credentials: 'omit', cache: 'no-store' });
            const d = await res.json();
            if (!res.ok || !d.success) return;
            const time = new Date(d.generated_at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const up = d.uptime_s === null ? '' : fill(T.up, Math.floor(d.uptime_s / 86400), Math.floor(d.uptime_s % 86400 / 3600)) + ', ';
            $('live').textContent = [
                '$ uptime',
                ' ' + time + ' ' + up + fill(T.active, d.active_now) + ', ' + fill(T.vpm, d.visits_per_min),
                '',
                '$ top -b -n 1',
                'php-fpm ' + d.php_version + '   ' + (d.php_samples ? fill(T.php, fmt(d.php_avg_ms), fmt(d.php_p95_ms), d.php_samples) : T.noPhp),
                'sqlite  ' + d.sqlite_version + '  ' + T.db + ' ' + size(d.db_bytes),
                '',
                '$ ' + T.last30,
                Object.entries(d.rain).map(([c, k]) => T.cat[c] + ' ' + k).join('  '),
            ].join('\n');
        } catch (e) { /* the next round retries */ }
    }
    live();
    setInterval(live, 5000);
    document.addEventListener('visibilitychange', live);
})(this);
