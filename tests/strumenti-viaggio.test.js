// tests/strumenti-viaggio.test.js — "Your packet's journey": api/viaggio.php (shape, Server-Timing, own country/IP only, no cookie, GET only,
// rate limit), the ?tool=viaggio page in both languages, and the pure helpers of js/strumenti/viaggio.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const v = require('../public/js/strumenti/viaggio.js');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('api: PHP time in the body and in Server-Timing, the visitor\'s own country and address, no cookie, not cached', async () => {
    const r = await fetch(`${site.base}/api/viaggio.php?n=1`, { headers: { 'CF-IPCountry': 'de' } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('set-cookie'), null);
    assert.match(r.headers.get('cache-control'), /no-store/);
    assert.match(r.headers.get('server-timing'), /^app;dur=[\d.]+/);
    const j = await r.json();
    assert.deepEqual(Object.keys(j).sort(), ['country', 'ip', 'origin_http', 'origin_tls', 'server_ms', 'success']);
    assert.ok(typeof j.server_ms === 'number' && j.server_ms >= 0);
    assert.equal(j.country, 'DE');
    assert.equal(j.ip, '127.0.0.1');
    assert.match(j.origin_http, /^HTTP\/1\.[01]$/);
    assert.equal(j.origin_tls, null);
    // a junk or "unknown" country header is not echoed
    for (const h of ['XX', 'T1', '<b>', 'ITA']) assert.equal((await (await fetch(`${site.base}/api/viaggio.php`, { headers: { 'CF-IPCountry': h } })).json()).country, null, h);
    assert.equal((await fetch(`${site.base}/api/viaggio.php`, { method: 'POST' })).status, 405);
});

test('api: 60 pings a minute, then a polite refusal', async () => {
    let slow = 0;
    for (let i = 0; i < 62; i++) if ((await fetch(`${site.base}/api/viaggio.php`)).status === 429) slow++;
    assert.ok(slow >= 2);
    assert.deepEqual(await (await fetch(`${site.base}/api/viaggio.php`)).json(), { success: false, code: 'slow_down', error: 'Too many requests' });
});

test('the ?tool=viaggio page in both languages: its own title, explanation, script and no word about where the server is beyond Italy', async () => {
    for (const [lang, h1, word] of [['it', 'Il viaggio del tuo pacchetto', 'Italia'], ['en', 'Your packet&#039;s journey', 'Italy']]) {
        const html = await (await fetch(`${site.base}/pages/strumenti.php?tool=viaggio&lang=${lang}`)).text();
        assert.ok(html.includes('<title>' + h1 + ' — '), lang + ' title');
        assert.match(html, /<link rel="canonical" href="[^"]*\?tool=viaggio">/);
        assert.match(html, /js\/strumenti\/viaggio\.js\?v=\d+/);
        assert.ok(html.includes('id="tool-viaggio"'));
        assert.ok(html.includes(word) && html.includes('Cloudflare'));
    }
});

test('trace parsing: Cloudflare\'s answer gives colo, TLS, HTTP, country and address; anything else is null', () => {
    const t = v.parseTrace('fl=123\nh=example.org\nip=203.0.113.5\nts=1\nvisit_scheme=https\nuag=x\ncolo=MXP\nhttp=http/3\nloc=IT\ntls=TLSv1.3\nsni=plaintext\n');
    assert.deepEqual(t, { colo: 'MXP', tls: 'TLSv1.3', http: 'http/3', loc: 'IT', ip: '203.0.113.5' });
    assert.equal(v.parseTrace('<!DOCTYPE html><title>404</title>'), null);
    assert.equal(v.parseTrace(''), null);
    assert.equal(v.parseTrace('colo=<script>'), null);
    assert.equal(v.parseTrace('colo=FRA\nloc=Germany').loc, '');
});

test('colos: known codes get a city (Italian name when there is one) and a map point; unknown ones stay bare', () => {
    assert.deepEqual(v.colo('MXP', 'it'), { code: 'MXP', city: 'Milano', x: 189.2, y: 38.5 });
    assert.equal(v.colo('MXP', 'en').city, 'Milan');
    assert.equal(v.colo('AMS', 'it').city, 'Amsterdam');
    assert.deepEqual(v.colo('QQQ', 'en'), { code: 'QQQ', city: 'QQQ', x: null, y: null });
    for (const [k, c] of Object.entries(v.COLOS)) {
        assert.match(k, /^[A-Z]{3}$/);
        assert.ok(Math.abs(c[1]) < 70 && Math.abs(c[2]) <= 180, k);
    }
    assert.ok(Object.keys(v.COLOS).length >= 80);
});

test('timing maths: min/median, the legs of a trip, a map frame around the points', () => {
    assert.deepEqual(v.stats([30, 10, 20, 50, 40]), { min: 10, median: 30 });
    assert.deepEqual(v.stats([4, 2]), { min: 2, median: 3 });
    assert.equal(v.stats([]), null);
    assert.deepEqual(v.legs(12, 50, 5), { toEdge: 12, edgeHome: 33, server: 5 });
    assert.deepEqual(v.legs(null, 50, 5), { toEdge: null, edgeHome: null, server: 5 });
    assert.equal(v.legs(40, 30, 5).edgeHome, 0, 'never negative');
    const [x, y, w, h] = v.frame([{ x: 190, y: 40 }, { x: 189, y: 38 }]);
    assert.ok(w >= 40 && Math.abs(w / h - 1.8) < 0.01 && x < 189 && x + w > 190 && y < 38 && y + h > 40);
    assert.ok(v.frame([{ x: 0, y: 10 }, { x: 350, y: 120 }])[2] <= 360);
    assert.deepEqual(v.centroid('M0 0L10 0L10 4L0 4ZM100 100L101 100L101 101Z'), [5, 2]);
    assert.equal(v.centroid(''), null);
    assert.equal(v.browserName('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'), 'Firefox');
    assert.equal(v.browserName('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0'), 'Edge');
});
