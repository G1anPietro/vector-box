// tests/strumenti-dominio.test.js — "Domain check" tool: the server connects to hosts chosen by strangers, so most tests are about what it REFUSES.
// The logic (api/domain_check_lib.php) runs with a fake resolver and a fake connector: no network needed.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client } = require('./helpers');

const LIB = path.resolve(__dirname, '..', 'public', 'api', 'domain_check_lib.php');
const NOW = 1800000000;
const DRIVER = `require $argv[1]; $in = json_decode($argv[2], true); $calls = []; $resolved = [];
$res = function ($h) use ($in, &$resolved) { $resolved[] = $h; return $in['dns'][$h] ?? $in['defdns'] ?? ['A' => ['93.184.216.34']]; };
$con = function ($ip, $h, $p, $t) use ($in, &$calls) { $calls[] = "$ip|$h|$p"; return $in['net']["$h:$p"] ?? ['error' => 'connect']; };
echo json_encode(['r' => dcCheck($in['host'], $res, $con, $in['now'] ?? ${NOW}), 'calls' => $calls, 'resolved' => $resolved]);`;
const run = (input) => JSON.parse(execFileSync('php', ['-r', DRIVER, LIB, JSON.stringify(input)]).toString());
const php = (code, ...args) => execFileSync('php', ['-r', `require $argv[1]; ${code}`, LIB, ...args]).toString();

const GOOD_HEADERS = {
    'strict-transport-security': 'max-age=63072000; includeSubDomains', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=()', 'cross-origin-opener-policy': 'same-origin',
    server: 'nginx',
};
const cert = (o = {}) => ({ cn: 'example.com', issuer: 'Test CA', not_before: NOW - 86400 * 30, not_after: NOW + 86400 * 60, sans: ['example.com', '*.example.net'], sig: 'RSA-SHA256', key_type: 'RSA', key_bits: 2048, trusted: true, ...o });
const site = (c, h = GOOD_HEADERS, status = 200, extra = {}) => ({ 'example.com:443': { cert: c, status, headers: h, ...extra }, 'example.com:80': { cert: null, status: 301, headers: { location: 'https://example.com/' } } });
const byKey = (checks) => Object.fromEntries(checks.map((c) => [c.key, c.status]));

// ---------- refused before any lookup ----------
const BAD_NAMES = [
    'localhost', 'localhost.', 'x.localhost', '127.0.0.1', '0x7f.1', '2130706433', '0177.0.0.1', '[::1]', '::1', '[::ffff:127.0.0.1]', '::ffff:7f00:1', '10.0.0.5', '192.168.1.1',
    '169.254.169.254', '1.1.1.1', 'metadata.google.internal', 'printer.lan', 'nas.local', 'router.home.arpa', 'foo.test', 'http://example.com', 'https://example.com/x', 'example.com/path',
    'user@example.com', 'user:pw@example.com', 'example.com:8080', 'example.com:80@evil.com', 'evil.com\\@good.com', 'example.com?x=1', 'example.com#frag', 'exa mple.com', 'example.com\n',
    'exämple.com', '', 'example', '-bad.com', 'bad-.com', 'example..com', '.example.com', 'a'.repeat(64) + '.com', ('a.'.repeat(130)) + 'com', 'example.com\u0000.evil.com',
];
test('names that are not a plain public hostname are refused without any lookup or connection', () => {
    assert.ok(BAD_NAMES.length >= 30);
    for (const host of BAD_NAMES) {
        const o = run({ host });
        assert.equal(o.r.refused, 'bad_host', JSON.stringify(host));
        assert.deepEqual(o.resolved, [], host);
        assert.deepEqual(o.calls, [], host);
    }
});

// ---------- refused after the lookup ----------
const PRIVATE_ANSWERS = [
    ['A', '127.0.0.1'], ['A', '127.1.2.3'], ['A', '10.1.2.3'], ['A', '172.16.0.1'], ['A', '172.31.255.255'], ['A', '192.168.1.1'], ['A', '169.254.169.254'], ['A', '100.64.0.1'],
    ['A', '0.0.0.0'], ['A', '224.0.0.1'], ['A', '240.0.0.1'], ['A', '192.0.2.1'], ['A', '198.18.0.1'], ['A', '255.255.255.255'],
    ['AAAA', '::1'], ['AAAA', '::'], ['AAAA', 'fe80::1'], ['AAAA', 'fc00::1'], ['AAAA', 'fd12:3456::1'], ['AAAA', 'ff02::1'], ['AAAA', '2001:db8::1'],
    ['AAAA', '::ffff:127.0.0.1'], ['AAAA', '::ffff:10.0.0.1'], ['AAAA', '::ffff:a9fe:a9fe'], ['AAAA', '64:ff9b::7f00:1'], ['AAAA', '2002:7f00:1::1'], ['AAAA', '::127.0.0.1'],
];
test('a name that resolves to any non-public address is refused and never connected to', () => {
    for (const [type, ip] of PRIVATE_ANSWERS) {
        const o = run({ host: 'sneaky.example.com', dns: { 'sneaky.example.com': { [type]: [ip] } } });
        assert.equal(o.r.refused, 'not_public', ip);
        assert.deepEqual(o.calls, [], ip);
    }
    // mixed answers: one private address poisons the whole name
    for (const dns of [{ A: ['8.8.8.8', '10.0.0.1'] }, { A: ['8.8.8.8'], AAAA: ['::1'] }, { A: ['8.8.8.8'], AAAA: ['2606:4700::1111', 'fe80::1'] }]) {
        const o = run({ host: 'mixed.example.com', dns: { 'mixed.example.com': dns } });
        assert.equal(o.r.refused, 'not_public');
        assert.deepEqual(o.calls, []);
    }
});

test('public addresses pass the address check, private ones do not (direct)', () => {
    const out = JSON.parse(php('echo json_encode(array_map("dcIpPublic", json_decode($argv[2], true)));', JSON.stringify(['8.8.8.8', '93.184.216.34', '2606:4700::1111', '::ffff:8.8.8.8', '172.32.0.1', '100.63.255.255', '127.0.0.1', 'nonsense', '', '10.0.0.0'])));
    assert.deepEqual(out, [true, true, true, false, true, true, false, false, false, false]);
});

// ---------- redirects ----------
test('a redirect to an internal host or an odd URL is refused, reported, and never connected to', () => {
    const cases = [
        ['https://127.0.0.1/', 'bad_redirect'], ['https://[::1]/', 'bad_redirect'], ['https://evil.example.org@127.0.0.1/', 'bad_redirect'], ['http://example.com/', 'bad_redirect'],
        ['https://example.com:8443/', 'bad_redirect'], ['ftp://example.com/', 'bad_redirect'], ['https://localhost/', 'bad_redirect'], ['https://metadata.google.internal/', 'bad_redirect'],
        ['https://rebind.example.org/', 'not_public'], ['https://mixed.example.org/', 'not_public'],
    ];
    for (const [loc, code] of cases) {
        const o = run({
            host: 'example.com',
            dns: { 'rebind.example.org': { A: ['127.0.0.1'] }, 'mixed.example.org': { A: ['8.8.8.8', '169.254.169.254'] } },
            net: site(cert(), { location: loc }, 302),
        });
        assert.equal(o.r.web.redirect_refused, code, loc);
        assert.deepEqual(o.calls.filter((c) => !/\|example\.com\|(443|80)$/.test(c)), [], loc);
        assert.ok(o.calls.every((c) => c.startsWith('93.184.216.34|')), loc);
    }
});

test('redirects: a relative one stays on the host, a public one is followed, at most 3 hops', () => {
    let o = run({ host: 'example.com', net: { ...site(cert(), { location: '/home' }, 301) } });
    assert.equal(o.r.web.redirect_refused, null);
    assert.ok(o.r.web.hops.length <= 4);   // 301 to itself forever: stops at 4 requests (3 redirects followed)
    o = run({ host: 'example.com', dns: { 'www.example.org': { A: ['8.8.4.4'] } }, net: { ...site(cert(), { location: 'https://www.example.org/' }, 301), 'www.example.org:443': { status: 200, headers: { 'x-content-type-options': 'nosniff' } } } });
    assert.deepEqual(o.r.web.hops.map((h) => h.host), ['example.com', 'www.example.org']);
    assert.ok(o.calls.includes('8.8.4.4|www.example.org|443'));
    assert.equal(byKey(o.r.web.checks).xcto, 'good');
    assert.equal(o.r.cert.cn, 'example.com');   // the certificate is the first host's
});

// ---------- grades ----------
test('certificate grades: good, 10 days left = warning, expired = bad, untrusted, wrong name, weak', () => {
    const g = (c) => run({ host: 'example.com', net: site(c) }).r.cert;
    let c = g(cert());
    assert.equal(c.status, 'good'); assert.equal(c.days_left, 60);
    c = g(cert({ not_after: NOW + 86400 * 10 + 100 }));
    assert.equal(c.status, 'warn'); assert.equal(c.days_left, 10); assert.equal(c.issues.expires_soon, 'warn');
    c = g(cert({ not_after: NOW - 86400 * 3 }));
    assert.equal(c.status, 'bad'); assert.equal(c.issues.expired, 'bad'); assert.ok(c.days_left < 0);
    assert.equal(g(cert({ trusted: false })).issues.untrusted, 'bad');
    assert.equal(g(cert({ sans: ['other.org'], cn: 'other.org' })).issues.name_mismatch, 'bad');
    assert.equal(g(cert({ sans: ['*.com'], cn: '' })).issues.name_mismatch, 'bad');   // a wildcard must keep two labels
    assert.equal(g(cert({ sans: ['*.example.com'], cn: '' })).status, 'bad');          // *.example.com does not cover example.com itself
    assert.equal(g(cert({ sig: 'RSA-SHA1' })).issues.weak_signature, 'bad');
    assert.equal(g(cert({ key_bits: 1024 })).issues.weak_key, 'bad');
    assert.equal(g(cert({ not_before: NOW + 86400 })).issues.not_yet_valid, 'bad');
});

test('header grades: a good set, a bad set, disclosure', () => {
    let w = run({ host: 'example.com', net: site(cert()) }).r.web;
    assert.deepEqual(Object.values(byKey(w.checks)).filter((s) => s !== 'good'), []);
    assert.equal(w.status_code, 200);
    w = run({ host: 'example.com', net: site(cert(), { server: 'Apache/2.4.41 (Ubuntu)', 'x-powered-by': 'PHP/7.4.3' }) }).r.web;
    let k = byKey(w.checks);
    for (const m of ['hsts', 'csp', 'xfo', 'xcto', 'referrer', 'permissions', 'coop']) assert.equal(k[m], 'missing', m);
    assert.equal(k.disclosure, 'warn');
    assert.match(w.checks.find((c) => c.key === 'disclosure').value, /Apache\/2\.4\.41/);
    w = run({ host: 'example.com', net: site(cert(), { ...GOOD_HEADERS, 'strict-transport-security': 'max-age=3600', 'content-security-policy': "script-src 'unsafe-inline'", 'x-frame-options': 'ALLOW-FROM x', 'x-content-type-options': 'sniff' }) }).r.web;
    k = byKey(w.checks);
    assert.equal(k.hsts, 'warn'); assert.equal(k.csp, 'warn'); assert.equal(k.xfo, 'warn'); assert.equal(k.xcto, 'warn');
    const h = run({ host: 'example.com', net: site(cert()) }).r.web.checks.find((c) => c.key === 'hsts');
    assert.equal(h.max_age, 63072000); assert.equal(h.subdomains, true);
});

test('the report: DNS checks, plain HTTP redirect, no website, unreachable', () => {
    const o = run({ host: 'EXAMPLE.com.', dns: { 'example.com': { A: ['93.184.216.34'], NS: ['a.ns.x', 'b.ns.x'], MX: [{ pri: 10, target: 'mx.example.com' }], TXT: ['v=spf1 -all'], CAA: [{ flags: 0, tag: 'issue', value: 'ca.test' }] } }, net: site(cert()) });
    assert.equal(o.r.host, 'example.com');
    const d = byKey(o.r.dns.checks);
    assert.equal(d.address, 'good'); assert.equal(d.ipv6, 'warn'); assert.equal(d.ns, 'good'); assert.equal(d.caa, 'good'); assert.equal(d.spf, 'good');
    assert.equal(o.r.http.status, 'good');
    const plain = run({ host: 'example.com', net: { ...site(cert()), 'example.com:80': { status: 200, headers: {} } } }).r;
    assert.equal(plain.http.status, 'warn');
    const noweb = run({ host: 'mailonly.example.com', dns: { 'mailonly.example.com': { MX: [{ pri: 1, target: 'mx.x' }], TXT: [] } } });
    assert.equal(noweb.r.web, null); assert.deepEqual(noweb.calls, []);
    const down = run({ host: 'example.com', net: {} }).r;
    assert.equal(down.web.error, 'connect'); assert.equal(down.cert, null); assert.equal(down.http.status, 'unknown');
});

test('the response head parser reads headers only and ignores a body', () => {
    const out = JSON.parse(php('echo json_encode(dcParseHead("HTTP/1.1 200 OK\\r\\nServer: x\\r\\nSet-Cookie: a=1\\r\\nset-cookie: b=2\\r\\n\\r\\n<html>BODY"));'));
    assert.equal(out[0], 200); assert.equal(out[1].server, 'x'); assert.equal(out[1]['set-cookie'], 'a=1, b=2');
    assert.equal(php('var_export(dcParseHead("garbage"));'), 'NULL');
});

// ---------- the endpoint ----------
let srv;
test.before(async () => { srv = await startSite(); });
test.after(async () => { await srv.stop(); });

test('endpoint: CSRF is required (403) and bad JSON is a 400', async () => {
    const c = await new Client(srv).init();
    assert.equal((await c.get('/api/domain_check.php')).status, 405);
    assert.equal((await c.post('/api/domain_check.php', { host: 'localhost' }, { csrf: false })).status, 403);
    for (const body of ['{not json', {}, { host: 5 }, ['x']]) {
        const r = await c.post('/api/domain_check.php', body);
        assert.equal(r.status, 400, JSON.stringify(body));
        assert.equal(r.json.success, false);
    }
});

test('endpoint: refuses internal targets with a code, never leaks details, and answers 429 after 6 checks in 2 minutes', async () => {
    const c = await new Client(srv).init();
    const hosts = ['localhost', '127.0.0.1', 'http://user@10.0.0.5/', 'metadata.google.internal', '2130706433', '169.254.169.254'];
    for (const host of hosts) {
        const r = await c.post('/api/domain_check.php', { host });
        assert.equal(r.status, 400, host);
        assert.equal(r.json.code, 'bad_host');
        assert.doesNotMatch(r.text, /127\.0\.0\.1|169\.254/);
    }
    const r = await c.post('/api/domain_check.php', { host: 'localhost' });
    assert.equal(r.status, 429);
});

test('real network: example.com (only with NET_TESTS=1)', { skip: !process.env.NET_TESTS }, async () => {
    const out = JSON.parse(execFileSync('php', ['-r', 'require $argv[1]; echo json_encode(dcCheck("example.com"));', LIB], { timeout: 30000 }).toString());
    assert.equal(out.success, true);
    assert.ok(out.dns.records.A.length > 0);
    assert.ok(out.cert && out.cert.days_left > 0);
});

// ---- CSP: only the script policy counts; nosniff sent twice is still nosniff ----
{
    const { execFileSync } = require('child_process');
    const path = require('path');
    const LIB = path.join(__dirname, '..', 'public/api/domain_check_lib.php');
    const weak = (csp) => JSON.parse(execFileSync('php', ['-r', 'require $argv[1]; echo json_encode(dcCspWeakness($argv[2]));', LIB, csp], { encoding: 'utf8' }));
    const xcto = (v) => JSON.parse(execFileSync('php', ['-r', 'require $argv[1]; foreach (dcGradeHeaders(["x-content-type-options" => $argv[2]]) as $r) if ($r["key"] === "xcto") echo json_encode($r["status"]);', LIB, v], { encoding: 'utf8' }));
    test('CSP grading looks at the script policy only', () => {
        const real = "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' blob:; img-src 'self' data: blob:; connect-src 'self'";
        assert.deepEqual(weak(real), []);                                               // 'unsafe-inline' in style-src, data: in img-src: not a script problem
        assert.deepEqual(weak("default-src 'self' 'unsafe-inline'"), ['unsafe-inline']);  // no script-src: default-src applies
        assert.deepEqual(weak("script-src 'self' 'unsafe-inline' 'unsafe-eval' *"), ['unsafe-inline', 'unsafe-eval', '*']);
        assert.deepEqual(weak("script-src 'nonce-abc' 'unsafe-inline'"), []);          // browsers ignore unsafe-inline when a nonce is present
        assert.deepEqual(weak("script-src 'self' https: data:"), ['https:', 'data:']);
        assert.deepEqual(weak("img-src 'self'"), ['no_script_src']);
    });
    test('nosniff sent twice by a server still counts as nosniff; a wrong value does not', () => {
        assert.equal(xcto('nosniff, nosniff'), 'good');
        assert.equal(xcto('nosniff'), 'good');
        assert.equal(xcto('sniff'), 'warn');
    });
}
