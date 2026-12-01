// tests/mappa-pacchetti.test.js — the packet map: parser of traceroute output (pure), the endpoint with a simulated traceroute, the page layout
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { startSite, makeAdmin, Client, REPO } = require('./helpers');

const lib = path.join(REPO, 'public/api/traceroute_lib.php');
const php = (code, ...args) => execFileSync('php', ['-r', `require ${JSON.stringify(lib)}; ${code}`, ...args], { encoding: 'utf8' });
const parse = (txt) => JSON.parse(php('echo json_encode(tracerouteParse($argv[1]));', txt));

const TRACEROUTE = `traceroute to 1.1.1.1 (1.1.1.1), 20 hops max, 60 byte packets
 1  192.168.1.1  0.512 ms
 2  *
 3  5.1.2.3  10.2 ms
 4  8.8.8.8  80.1 ms !N
`;

test('parser: traceroute, tracepath and mtr output; unanswered hops have no address', () => {
    const t = parse(TRACEROUTE);
    assert.deepEqual(t.map((h) => h.n), [1, 2, 3, 4]);
    assert.deepEqual(t[1], { n: 2, ip: null, ms: null });
    assert.deepEqual(t[2], { n: 3, ip: '5.1.2.3', ms: 10.2 });
    assert.equal(t[3].ms, 80.1);
    const tp = parse(' 1?: [LOCALHOST]                      pmtu 1500\n 1:  192.168.1.1                 0.4ms\n 2:  no reply\n 3:  5.1.2.3   12.5ms asymm  4\n     Resume: pmtu 1500 hops 3 back 3\n');
    assert.deepEqual(tp.map((h) => [h.n, h.ip, h.ms]), [[1, '192.168.1.1', 0.4], [2, null, null], [3, '5.1.2.3', 12.5]]);
    const m = parse('Start: 2026-01-01T00:00:00\nHOST: x   Loss%   Snt   Last   Avg  Best  Wrst StDev\n  1.|-- 192.168.1.1   0.0%     1    0.5   0.5   0.5   0.5   0.0\n  2.|-- ???         100.0%     1    0.0   0.0   0.0   0.0   0.0\n  3.|-- 2001:db8::1    0.0%     1   11.0  11.0  11.0  11.0   0.0\n');
    assert.deepEqual(m.map((h) => [h.n, h.ip]), [[1, '192.168.1.1'], [2, null], [3, '2001:db8::1']]);
    assert.deepEqual(parse('garbage\n\nnothing here'), []);
});

test('public address test and the command: private, reserved and bad values are refused; no tool gives null', () => {
    const pub = (ip) => php('echo var_export(tracerouteIsPublicIp($argv[1]), true);', ip);
    assert.equal(pub('8.8.8.8'), 'true'); assert.equal(pub('2606:4700::1111'), 'true');
    for (const ip of ['10.0.0.1', '192.168.1.5', '127.0.0.1', '169.254.1.1', '172.16.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', 'x; rm -rf /', '']) assert.equal(pub(ip), 'false', ip);
    assert.equal(php('echo var_export(tracerouteCommand("8.8.8.8", ["traceroute" => "/nonexistent/traceroute"]), true);'), 'NULL');
    const cmd = JSON.parse(php('echo json_encode(tracerouteCommand("8.8.8.8", ["traceroute" => "/bin/sh"]));'));
    assert.equal(cmd[cmd.length - 1], '8.8.8.8'); assert.ok(Array.isArray(cmd), 'an argument list: no shell');
});

test('centroid: the middle of the biggest piece', () => {
    const out = php('echo json_encode(tracerouteCentroid("XX", ["countries" => ["XX" => ["d" => "M0 0L10 0L10 10L0 10ZM100 50L101 50L101 51Z"]]]));');
    assert.deepEqual(JSON.parse(out), [5, 5]);
    assert.equal(php('echo var_export(tracerouteCentroid("YY", ["countries" => []]), true);'), 'NULL');
});

test.describe('the endpoint (simulated traceroute)', () => {
    let site, admin, dir;
    const CSV = '0.0.0.0,4.255.255.255,ZZ\n5.0.0.0,5.255.255.255,IT\n6.0.0.0,7.255.255.255,ZZ\n8.0.0.0,8.255.255.255,US\n';
    test.before(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-tr-'));
        fs.writeFileSync(path.join(dir, 'out.txt'), TRACEROUTE);
        site = await startSite({ TRACEROUTE_FAKE_FILE: path.join(dir, 'out.txt'), TRUSTED_PROXIES: '127.0.0.1' });
        await fetch(site.base + '/api/get_feed.php');
        admin = await makeAdmin(site, 'tr_admin');
        const gz = path.join(site.root, 'data', 'x.csv.gz'); fs.writeFileSync(gz, zlib.gzipSync(CSV));
        execFileSync('php', ['-r', `require ${JSON.stringify(path.join(REPO, 'public/api/geoip.php'))}; geoipBuild($argv[1], $argv[2], 1);`, gz, path.join(site.root, 'data', 'geoip-country.bin')]);
    });
    test.after(async () => { await site.stop(); });

    test('refusals: guest, no CSRF, GET', async () => {
        const g = await new Client(site).init();
        assert.equal((await g.post('/api/traceroute.php', { target: 'google' })).status, 403);
        assert.equal((await admin.post('/api/traceroute.php', { target: 'google' }, { csrf: false })).status, 403);
        assert.equal((await admin.get('/api/traceroute.php')).status, 405);
    });

    test('a private visitor address, an unknown or free target are refused; a fixed target works and is placed with local data; rate limit', async () => {
        let r = await admin.post('/api/traceroute.php', { target: 'me' });
        assert.equal(r.status, 422); assert.equal(r.json.code, 'private_ip');
        r = await admin.post('/api/traceroute.php', { target: '8.8.8.8; id' });
        assert.equal(r.status, 400); assert.equal(r.json.code, 'bad_target');
        r = await admin.post('/api/traceroute.php', { target: 'cloudflare' });
        assert.equal(r.status, 200);
        const h = r.json.hops;
        assert.equal(h.length, 4);
        assert.equal(h[0].private, true); assert.equal(h[0].x, null);
        assert.equal(h[1].ip, null); assert.equal(h[1].x, null);
        assert.equal(h[2].cc, 'IT'); assert.ok(h[2].x > 180 && h[2].x < 200 && h[2].y > 30 && h[2].y < 50, 'Italy is near lon 12, lat 42');
        assert.equal(h[3].cc, 'US'); assert.equal(h[3].country, 'United States of America');
        assert.ok(!JSON.stringify(r.json).includes('127.0.0.1'), 'nobody else address in the answer');
        r = await admin.post('/api/traceroute.php', { target: 'google' });
        assert.equal(r.status, 429); assert.equal(r.json.code, 'slow_down', 'at most 3 a minute');
    });

    test('"me" traces the public address of the caller (from the trusted proxy header)', async () => {
        const r = await admin.post('/api/traceroute.php', { target: 'me' }, { headers: { 'X-Forwarded-For': '5.9.9.9' } });
        assert.equal(r.status, 200); assert.equal(r.json.label, 'me');
        assert.ok(!JSON.stringify(r.json).includes('5.9.9.9'), 'the target address is not echoed');
    });
});

test('a server without traceroute says so clearly (503, no_tool)', async () => {
    const site = await startSite({ TRACEROUTE_FAKE_FILE: 'none' });
    try {
        const admin = await makeAdmin(site, 'tr_admin2');
        const r = await admin.post('/api/traceroute.php', { target: 'quad9' });
        assert.equal(r.status, 503); assert.equal(r.json.code, 'no_tool'); assert.match(r.json.error, /traceroute/);
    } finally { await site.stop(); }
});

test('the stats page has the side list, the six sections and the packet map', async () => {
    const site = await startSite();
    try {
        const admin = await makeAdmin(site, 'tr_admin3');
        const html = (await admin.get('/pages/stats.php?lang=en')).text;
        assert.match(html, /<nav id="stats-list" class="stats-nav"/);
        for (const s of ['visite', 'mappa', 'bot', 'attacchi', 'pacchetti']) {
            assert.ok(html.includes(`href="#sez-${s}"`) && html.includes(`id="sez-${s}"`), s);
        }
        assert.match(html, /<section class="panel-s" id="route"[^>]*data-api="..\/api\/traceroute\.php"/);
        assert.match(html, /<svg class="rmap" id="route-map"/);
        assert.match(html, /js\/stats-route\.js\?v=\d+/);
        assert.ok(html.includes('Packet map'));
        // the old sections are still inside the page
        for (const t of ['Visits per day', 'Games', 'Map: where visitors and bots come from', 'Latest visits', 'Latest bot requests']) assert.ok(html.includes(t), t);
    } finally { await site.stop(); }
});

test('routeBuild (browser side): points only for placed hops, a gap flag after unanswered ones, same-country hops spread out', () => {
    const win = {};
    vm.runInNewContext(fs.readFileSync(path.join(REPO, 'public/js/stats-route.js'), 'utf8'), { window: win, document: { documentElement: { lang: 'en' }, getElementById: () => null } });
    const hops = [
        { n: 1, ip: '192.168.1.1', ms: 0.5, private: true, x: null, y: null, country: null },
        { n: 2, ip: null, ms: null, private: false, x: null, y: null },
        { n: 3, ip: '5.1.2.3', ms: 10, private: false, x: 190, y: 40, country: 'Italy' },
        { n: 4, ip: '5.1.2.4', ms: 11, private: false, x: 190, y: 40, country: 'Italy' },
        { n: 5, ip: null, ms: null, private: false, x: null, y: null },
        { n: 6, ip: '8.8.8.8', ms: 80, private: false, x: 80, y: 45, country: 'United States' },
    ];
    const b = win.routeBuild(hops);
    assert.deepEqual(JSON.parse(JSON.stringify(b.points.map((p) => p.n))), [3, 4, 6]);
    assert.notDeepEqual([b.points[0].x, b.points[0].y], [b.points[1].x, b.points[1].y]);
    assert.deepEqual(JSON.parse(JSON.stringify(b.segments.map((s) => s.gap))), [false, true]);
    assert.equal(b.rows.length, 6); assert.equal(b.rows[1].lost, true); assert.equal(b.rows[0].place, null);
});
