// tests/cofano.test.js — "Under the hood" page and api/cofano.php: answer shape, no personal data, cache, rate limits
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');
const { splitTimings, bar } = require('../public/js/cofano.js');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const PRIVATE = /\b\d{1,3}(\.\d{1,3}){3}\b|\/pages\/|\/api\/|anna_cofano|Mozilla|user_?agent|"ip"|cookie|token/i;

test('probe: real server timings in the JSON and in Server-Timing, nothing personal, no cookie', async () => {
    const r = await fetch(`${site.base}/api/cofano.php?action=probe`, { headers: { 'User-Agent': 'Mozilla/5.0 test', Cookie: 'x=1' } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('set-cookie'), null);
    assert.match(r.headers.get('cache-control'), /no-store/);
    const j = await r.json();
    assert.deepEqual(Object.keys(j).sort(), ['db_open_ms', 'php_ms', 'query_ms', 'success']);
    for (const k of ['php_ms', 'db_open_ms', 'query_ms']) assert.ok(typeof j[k] === 'number' && j[k] >= 0, k);
    assert.ok(j.php_ms >= j.db_open_ms + j.query_ms);
    const st = r.headers.get('server-timing');
    assert.match(st, /php;dur=[\d.]+/); assert.match(st, /db;dur=[\d.]+/); assert.match(st, /query;dur=[\d.]+/);
    assert.ok(!PRIVATE.test(JSON.stringify(j)));
    assert.equal((await fetch(`${site.base}/api/cofano.php?action=probe`, { method: 'POST' })).status, 405);
    assert.equal((await fetch(`${site.base}/api/cofano.php?action=nope`)).status, 400);
});

test('live: only aggregates and generic categories, even with a full visits log; cached a few seconds', async () => {
    // a log with private data: none of it may come out, only the kind of page
    const at = '2999-01-01 00:00:00';   // "recent" whatever the server's time zone
    fs.writeFileSync(path.join(site.root, 'data', 'visits.log'), [
        [at, '203.0.113.9', 'anna_cofano', '/pages/tris.html', 'Mozilla Firefox', 'first', 'evil.example'],
        [at, '203.0.113.9', '-', '/pages/appunti.php?token=secret', 'Chrome', 'returning', '-'],
        [at, '198.51.100.7', '-', '/pages/privacy.php', 'Safari', 'first', '-'],
        ['2000-01-01 00:00:00', '198.51.100.7', '-', '/pages/tris.html', 'Safari', 'first', '-'],
    ].map((l) => l.join('\t')).join('\n') + '\n');
    const r = await fetch(`${site.base}/api/cofano.php?action=live`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('set-cookie'), null);
    const j = await r.json();
    assert.deepEqual(Object.keys(j).sort(), ['active_now', 'db_bytes', 'generated_at', 'php_avg_ms', 'php_p95_ms', 'php_samples', 'rain',
        'sqlite_version', 'success', 'uptime_s', 'php_version', 'visits_per_min'].sort());
    assert.deepEqual(j.rain, { page: 1, game: 1, notes: 1, tool: 0, library: 0, desktop: 0 });
    assert.ok(j.php_samples >= 1 && j.php_p95_ms > 0 && j.db_bytes > 0);
    assert.match(j.php_version, /^\d+\.\d+$/); assert.match(j.sqlite_version, /^\d+\.\d+$/);
    assert.ok(!PRIVATE.test(JSON.stringify(j)), JSON.stringify(j));
    assert.ok(!/evil|secret|Firefox|Safari/.test(JSON.stringify(j)));
    // cached: a new probe does not show up before the cache expires
    await fetch(`${site.base}/api/cofano.php?action=probe`);
    assert.equal((await (await fetch(`${site.base}/api/cofano.php?action=live`)).json()).php_samples, j.php_samples);
});

test('the browser timings are split into the stops of the road', () => {
    const t = splitTimings({ startTime: 0, domainLookupStart: 1, connectEnd: 11, requestStart: 12, responseStart: 52, responseEnd: 55 },
                           { php_ms: 15, db_open_ms: 3, query_ms: 2 });
    assert.deepEqual(t, { browser: 10, nginx: 25, php: 10, db: 5, back: 3, total: 55 });
    assert.equal(splitTimings({}, {}).nginx, 0, 'no entry (old browser): zeros, never negative');
    assert.equal(bar(5, 10, 10), '#####.....'); assert.equal(bar(1, 0, 4), '....'); assert.equal(bar(99, 10, 4), '####');
});

test('the page is there in both languages, sets no cookie, and the home footer and the sitemap point to it', async () => {
    for (const [lang, h1] of [['it', 'Sotto il cofano'], ['en', 'Under the hood']]) {
        const html = await (await fetch(`${site.base}/pages/cofano.php?lang=${lang}`)).text();
        assert.match(html, new RegExp(`<h1>${h1}</h1>`));
        assert.match(html, /<script src="\.\.\/js\/cofano\.js\?v=\d+" defer><\/script>/);
        assert.ok(!/<script>/.test(html), 'no inline script (CSP)');
        for (const s of ['Cloudflare', 'nginx', 'PHP-FPM', 'SQLite']) assert.ok(html.includes(s), s);
        assert.match((await (await fetch(`${site.base}/?lang=${lang}`)).text()), new RegExp(`<footer[\\s\\S]*cofano\\.php[^>]*>${h1}<`));
    }
    assert.equal((await fetch(`${site.base}/pages/cofano.php`)).headers.get('set-cookie'), null);
    assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('/pages/cofano.php'));
});

test('rate limits: the probe stops at 20 a minute, the live numbers at 30', async () => {
    let probe = 0, live = 0;
    for (let i = 0; i < 22; i++) if ((await fetch(`${site.base}/api/cofano.php?action=probe`)).status === 429) probe++;
    for (let i = 0; i < 32; i++) if ((await fetch(`${site.base}/api/cofano.php?action=live`)).status === 429) live++;
    assert.ok(probe >= 2, 'probe limited'); assert.ok(live >= 2, 'live limited');
    const j = await (await fetch(`${site.base}/api/cofano.php?action=probe`)).json();
    assert.deepEqual(j, { success: false, code: 'slow_down', error: 'Too many requests' });
});
