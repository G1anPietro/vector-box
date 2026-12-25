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
$res = function ($h) use ($in, &$resolved) { if (isset($in['boom']) && strpos($h, $in['boom']) === 0) throw new Exception('boom'); $resolved[] = $h; return $in['dns'][$h] ?? $in['defdns'] ?? ['A' => ['93.184.216.34']]; };
$seq = []; $reqs = [];
$con = function ($ip, $h, $p, $t, $o = []) use ($in, &$calls, &$seq, &$reqs) {
    $calls[] = "$ip|$h|$p";
    $path = explode('?', $o['path'] ?? '/')[0]; $m = $o['method'] ?? 'HEAD';
    $reqs[] = ['ip' => $ip, 'host' => $h, 'port' => $p, 'path' => $path, 'method' => $m, 'probe' => $o['probe'] ?? null];
    if (isset($o['probe'])) { $key = "$h:$p#" . $o['probe']; $v = $in['net']["$ip|$key"] ?? $in['net'][$key] ?? ['error' => 'connect']; }
    else {
        $key = !empty($o['bare']) ? "$h:$p#bare" : "$h:$p" . ($path === '/' ? '' : $path) . (($m === 'OPTIONS' || $m === 'TRACE') ? "#$m" : (($m === 'GET' && ($o['body_max'] ?? 0) == 0 && $path === '/') ? '#GET' : ''));
        $v = $in['net']["$ip|$key"] ?? $in['net'][$key] ?? ['error' => 'connect'];
    }
    if (isset($v['seq'])) { $i = $seq[$key] ?? 0; $seq[$key] = $i + 1; $v = $v['seq'][min($i, count($v['seq']) - 1)]; }
    return $v;
};
if (isset($in['section'])) { $ctx = dcCtx($in['host'], $res, $con, $in['now'] ?? ${NOW}); $r = isset($ctx['refused']) ? $ctx : dcSection($in['section'], $ctx); }
else $r = dcCheck($in['host'], $res, $con, $in['now'] ?? ${NOW});
echo json_encode(['r' => $r, 'calls' => $calls, 'reqs' => $reqs, 'resolved' => $resolved]);`;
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
        assert.deepEqual(o.calls.filter((c) => !/\|(www\.)?example\.com\|(443|80)$|\|(cloudflare-dns\.com|rdap\.org)\|443$/.test(c)), [], loc);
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
    assert.equal(noweb.r.web, null); assert.deepEqual(noweb.calls.filter((c) => !/\|(cloudflare-dns\.com|rdap\.org)\|443$/.test(c)), []);   // only the fixed DoH/RDAP hosts are ever contacted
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

// ====================== the many checks (all with fakes) ======================
const base = (dns = {}, net = {}, o = {}) => run({
    host: 'example.com',
    dns: { 'example.com': { A: ['93.184.216.34'], ...(dns.apex || {}) }, ...Object.fromEntries(Object.entries(dns).filter(([k]) => k !== 'apex')) },
    net: { ...site(o.cert || cert(), o.headers || GOOD_HEADERS), ...net }, ...(o.extra || {}),
});
const ck = (o, key) => o.r.checks.find((c) => c.key === key);
const stt = (o, key) => (ck(o, key) || {}).status;
const rs = (o, key) => (ck(o, key) || {}).reasons || [];
const MX2 = [{ pri: 10, target: 'mx1.example.com' }, { pri: 20, target: 'mx2.example.com' }];
const spf = (rec, extra = {}) => base({ apex: { MX: MX2, TXT: rec === null ? [] : [].concat(rec), ...extra } });

test('email: SPF good, +all, two records, 11 lookups, ptr, missing', () => {
    assert.equal(stt(spf('v=spf1 include:_spf.google.com -all'), 'spf'), 'good');
    assert.equal(stt(spf('v=spf1 mx ~all'), 'spf'), 'good');
    let o = spf('v=spf1 +all'); assert.equal(stt(o, 'spf'), 'bad'); assert.deepEqual(rs(o, 'spf'), ['plus_all']);
    o = spf('v=spf1 a'); assert.equal(stt(o, 'spf'), 'warn'); assert.deepEqual(rs(o, 'spf'), ['no_all']);   // no "all" at the end: the rule is open-ended
    o = spf('v=spf1 ?all'); assert.equal(stt(o, 'spf'), 'warn');
    o = spf(['v=spf1 -all', 'v=spf1 mx -all']); assert.equal(stt(o, 'spf'), 'bad'); assert.ok(rs(o, 'spf').includes('multiple'));
    o = spf('v=spf1 ' + ['a', 'mx', ...Array.from({ length: 9 }, (_, i) => `a:h${i}.example.org`)].join(' ') + ' -all');
    assert.equal(ck(o, 'spf_lookups').value, '11'); assert.equal(stt(o, 'spf_lookups'), 'bad');
    assert.equal(stt(spf('v=spf1 a mx -all'), 'spf_lookups'), 'good');
    assert.equal(stt(spf('v=spf1 ptr -all'), 'spf_lookups'), 'warn');
    o = base({ apex: { MX: MX2, TXT: ['v=spf1 include:inc.example.org -all'] }, 'inc.example.org': { TXT: ['v=spf1 a mx a:x.org a:y.org a:z.org -all'] } });
    assert.equal(ck(o, 'spf_lookups').value, '6');   // the include counts, and so does everything inside it
    assert.equal(stt(spf(null), 'spf'), 'missing');
    assert.equal(stt(base(), 'spf'), 'info');         // no mail records at all: not a gap
});

test('email: DMARC policies, pct, rua; DKIM selectors; BIMI / TLS-RPT', () => {
    const dm = (txt) => base({ apex: { MX: MX2 }, '_dmarc.example.com': { TXT: [].concat(txt) } });
    assert.equal(stt(dm('v=DMARC1; p=reject; rua=mailto:a@example.com'), 'dmarc'), 'good');
    assert.equal(stt(dm('v=DMARC1; p=reject; rua=mailto:a@example.com'), 'dmarc_rua'), 'good');
    assert.equal(stt(dm('v=DMARC1; p=quarantine'), 'dmarc_rua'), 'info');
    let o = dm('v=DMARC1; p=none'); assert.equal(stt(o, 'dmarc'), 'warn'); assert.deepEqual(rs(o, 'dmarc'), ['p_none']);
    assert.equal(stt(dm('v=DMARC1; p=reject; pct=25'), 'dmarc_pct'), 'warn');
    assert.equal(stt(dm('v=DMARC1; p=reject; sp=none'), 'dmarc'), 'warn');
    assert.equal(stt(dm('v=DMARC1; rua=mailto:a@b.org'), 'dmarc'), 'bad');
    assert.equal(stt(base({ apex: { MX: MX2 } }), 'dmarc'), 'missing');
    o = base({ 'google._domainkey.example.com': { TXT: ['v=DKIM1; k=rsa; p=' + 'A'.repeat(392)] }, 'selector1._domainkey.example.com': { CNAME: ['x.onmicrosoft.com'] } });
    assert.equal(stt(o, 'dkim'), 'good'); assert.equal(ck(o, 'dkim').value, 'google, selector1');
    assert.equal(stt(base({ 'default._domainkey.example.com': { TXT: ['v=DKIM1; p=' + 'A'.repeat(120)] } }), 'dkim'), 'warn');   // ~90-byte key = 512 bits
    o = base(); assert.equal(stt(o, 'dkim'), 'info'); assert.deepEqual(rs(o, 'dkim'), ['no_selector']);
    assert.equal(stt(base({ '_smtp._tls.example.com': { TXT: ['v=TLSRPTv1; rua=mailto:t@example.com'] } }), 'tlsrpt'), 'good');
    assert.equal(stt(base({ 'default._bimi.example.com': { TXT: ['v=BIMI1; l=https://x.org/l.svg'] } }), 'bimi'), 'info');
});

test('a subdomain: NS, CAA and DMARC of the parent domain count; sp= is its policy', () => {
    const sub = (dmarc) => php(`$z = json_decode($argv[2], true);
        $res = fn($h, $t = []) => ($z[$h] ?? []) + ['A' => [], 'AAAA' => [], 'NS' => [], 'MX' => [], 'TXT' => [], 'CAA' => [], 'SOA' => [], 'CNAME' => []];
        $con = fn() => throw new Exception('no net');
        echo json_encode([dcDnsChecks($res('a.news.example.com'), $res, 'a.news.example.com'), dcEmailChecks('a.news.example.com', $res('a.news.example.com'), $res, $con, microtime(true) + 20)]);`, JSON.stringify({
        'example.com': { NS: ['ns1.a.net', 'ns2.b.net'], CAA: [{ tag: 'issue', value: 'letsencrypt.org' }] }, 'a.news.example.com': { A: ['93.184.216.34'], MX: [{ pri: 10, target: 'mx.example.com' }] },
        '_dmarc.example.com': dmarc ? { TXT: [dmarc] } : {}, 'example.com._report._dmarc.b.org': { TXT: ['v=DMARC1'] },
    }));
    const read = (d) => { const [dns, mail] = JSON.parse(sub(d)); return { ...byKey(dns), ...byKey(mail) }; };
    let k = read('v=DMARC1; p=reject; rua=mailto:x@example.com,mailto:y@b.org');
    assert.deepEqual([k.ns, k.caa, k.dmarc, k.dmarc_rua_auth], ['good', 'good', 'good', 'good']);
    assert.equal(read('v=DMARC1; p=reject; sp=none').dmarc, 'warn');
    assert.equal(read('v=DMARC1; p=none; sp=reject').dmarc, 'good');
    assert.equal(read('').dmarc, 'missing');
});

test('a revoked DKIM key (empty p=) is not a key', () => {
    const o = base({ 'default._domainkey.example.com': { TXT: ['v=DKIM1; p='] } });
    assert.equal(stt(o, 'dkim'), 'info'); assert.deepEqual(rs(o, 'dkim'), ['no_selector']);
});

test('email: MX sanity (CNAME, no address, null MX, single) and reverse DNS', () => {
    const mx = (list, dns = {}) => base({ apex: { MX: list }, ...dns });
    assert.equal(stt(mx(MX2), 'mx'), 'good');
    let o = mx(MX2, { 'mx1.example.com': { A: ['93.184.216.34'], CNAME: ['real.example.org'] } }); assert.equal(stt(o, 'mx'), 'bad'); assert.ok(rs(o, 'mx').includes('cname'));
    o = mx(MX2, { 'mx2.example.com': {} }); assert.equal(stt(o, 'mx'), 'bad'); assert.ok(rs(o, 'mx').includes('no_address'));
    o = mx(MX2, { 'mx2.example.com': { A: ['10.0.0.9'] } }); assert.equal(stt(o, 'mx'), 'bad'); assert.ok(rs(o, 'mx').includes('non_public'));
    assert.equal(stt(mx([{ pri: 0, target: '.' }]), 'mx'), 'info'); assert.deepEqual(rs(mx([{ pri: 0, target: '.' }]), 'mx'), ['null_mx']);
    assert.equal(stt(mx([MX2[0]]), 'mx'), 'warn');
    assert.equal(stt(base(), 'mx'), 'info');
    assert.equal(stt(mx(MX2), 'rdns'), 'warn');
    assert.equal(stt(mx(MX2, { '34.216.184.93.in-addr.arpa': { PTR: ['mail.example.com'] } }), 'rdns'), 'good');
});

test('email: MTA-STS record + policy (enforce good, testing warn), and a policy host on a private address is refused', () => {
    const pol = (body, st = 200) => ({ 'mta-sts.example.com:443/.well-known/mta-sts.txt': { status: st, headers: {}, body } });
    const sts = { '_mta-sts.example.com': { TXT: ['v=STSv1; id=1'] } };
    assert.equal(stt(base(), 'mtasts'), 'info');
    let o = base(sts, pol('version: STSv1\nmode: enforce\nmx: *.example.com\nmax_age: 86400\n'));
    assert.equal(stt(o, 'mtasts'), 'good'); assert.equal(stt(o, 'mtasts_policy'), 'good');
    assert.equal(stt(base(sts, pol('version: STSv1\nmode: testing\n')), 'mtasts_policy'), 'warn');
    assert.equal(stt(base(sts, pol('', 404)), 'mtasts_policy'), 'warn');
    o = base({ ...sts, 'mta-sts.example.com': { A: ['10.0.0.1'] } }, pol('mode: enforce'));
    assert.equal(stt(o, 'mtasts_policy'), 'info'); assert.deepEqual(rs(o, 'mtasts_policy'), ['unchecked_not_public']);
    assert.ok(!o.calls.some((c) => c.startsWith('10.0.0.1')));
    // a policy that redirects to a private host
    o = base({ ...sts, 'evil.example.org': { A: ['169.254.169.254'] } }, { 'mta-sts.example.com:443/.well-known/mta-sts.txt': { status: 302, headers: { location: 'https://evil.example.org/x' } } });
    assert.deepEqual(rs(o, 'mtasts_policy'), ['unchecked_not_public']);
    assert.ok(!o.calls.some((c) => c.startsWith('169.254')));
});

test('dns: CAA (allowed CAs, iodef), NS count and networks, SOA, TTL, DNSSEC through DoH', () => {
    let o = base({ apex: { CAA: [{ flags: 0, tag: 'issue', value: 'letsencrypt.org' }, { flags: 0, tag: 'iodef', value: 'mailto:s@x.org' }] } });
    assert.equal(stt(o, 'caa'), 'good'); assert.equal(ck(o, 'caa').value, 'letsencrypt.org'); assert.deepEqual(rs(o, 'caa'), ['iodef']);
    assert.equal(stt(base(), 'caa'), 'warn');
    assert.equal(stt(base({ apex: { NS: ['ns1.example.org'] } }), 'ns'), 'warn');
    assert.equal(stt(base({ apex: { NS: [] } }), 'ns'), 'missing');
    o = base({ apex: { NS: ['ns1.example.org', 'ns2.example.org'] }, 'ns1.example.org': { A: ['198.51.100.1'] }, 'ns2.example.org': { A: ['198.51.100.2'] } });
    assert.deepEqual(rs(o, 'ns'), ['same_network']);
    o = base({ apex: { NS: ['ns1.example.org', 'ns2.example.org'] }, 'ns1.example.org': { A: ['8.8.8.8'] }, 'ns2.example.org': { A: ['1.1.1.1'] } });
    assert.equal(stt(o, 'ns'), 'good');
    assert.equal(stt(base({ apex: { SOA: [{ mname: 'a', rname: 'b', serial: 2024010101, refresh: 7200, retry: 3600, expire: 1209600, minimum: 3600 }] } }), 'soa'), 'good');
    o = base({ apex: { SOA: [{ mname: 'a', rname: 'b', serial: 1, refresh: 30, retry: 5, expire: 100, minimum: 5 }] } });
    assert.equal(stt(o, 'soa'), 'warn'); assert.deepEqual(rs(o, 'soa'), ['refresh_odd', 'retry_odd', 'expire_odd']);
    assert.deepEqual(rs(base({ apex: { TTL: 10 } }), 'ttl'), ['ttl_low']);
    assert.deepEqual(rs(base({ apex: { TTL: 999999 } }), 'ttl'), ['ttl_high']);
    const doh = (...bodies) => ({ 'cloudflare-dns.com:443/dns-query': { seq: bodies.map((b) => ({ status: 200, headers: {}, body: JSON.stringify(b) })) } });
    assert.equal(stt(base({}, doh({ Status: 0, AD: true })), 'dnssec'), 'good');
    assert.equal(stt(base({}, doh({ Status: 0, AD: false }, { Status: 0, Answer: [{ type: 43 }] })), 'dnssec'), 'bad');
    o = base({}, doh({ Status: 0, AD: false }, { Status: 0 })); assert.equal(stt(o, 'dnssec'), 'warn'); assert.deepEqual(rs(o, 'dnssec'), ['unsigned']);
    assert.equal(stt(base(), 'dnssec'), 'info');   // DoH unreachable: "could not check", the report is still there
    assert.equal(base().r.success, true);
    o = base({ 'cloudflare-dns.com': { A: ['10.0.0.1'] } }, doh({ AD: true }));   // even the fixed DoH host must resolve to a public address
    assert.equal(stt(o, 'dnssec'), 'info'); assert.ok(!o.calls.some((c) => c.startsWith('10.0.0.1')));
});

test('domain registration (RDAP): expiry, registrar, lock, age; no personal data; refusal of an internal redirect', () => {
    const rd = (o) => ({
        'rdap.org:443/domain/example.com': { status: 302, headers: { location: 'https://rdap.verisign.com/com/v1/domain/example.com' } },
        'rdap.verisign.com:443/com/v1/domain/example.com': { status: 200, headers: {}, body: JSON.stringify(o) },
    });
    const day = 86400;
    const iso = (d) => new Date((NOW + d * day) * 1000).toISOString();
    const rec = (days, extra = {}) => ({
        events: [{ eventAction: 'expiration', eventDate: iso(days) }, { eventAction: 'registration', eventDate: iso(-4000) }],
        status: ['client transfer prohibited'],
        entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar Inc']]] }, { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Jane Doe'], ['email', {}, 'text', 'jane@home.example']]] }],
        ...extra,
    });
    let o = base({}, rd(rec(200)));
    assert.equal(stt(o, 'reg_expiry'), 'good'); assert.equal(ck(o, 'reg_expiry').value, '200');
    assert.equal(ck(o, 'reg_registrar').value, 'Example Registrar Inc'); assert.equal(stt(o, 'reg_status'), 'good');
    assert.equal(ck(o, 'reg_age').value, '4000');
    assert.doesNotMatch(JSON.stringify(o.r), /Jane Doe|jane@/);
    assert.equal(stt(base({}, rd(rec(10))), 'reg_expiry'), 'warn');
    assert.equal(stt(base({}, rd(rec(-5))), 'reg_expiry'), 'bad');
    assert.equal(stt(base({}, rd(rec(200, { status: ['active'] }))), 'reg_status'), 'warn');
    assert.equal(stt(base({}, rd(rec(200, { status: ['pending delete'] }))), 'reg_status'), 'bad');
    assert.equal(stt(base(), 'rdap'), 'info');
    o = base({ 'rdap.evil.org': { A: ['10.0.0.1'] } }, { 'rdap.org:443/domain/example.com': { status: 302, headers: { location: 'https://rdap.evil.org/d' } } });
    assert.equal(stt(o, 'rdap'), 'info'); assert.deepEqual(rs(o, 'rdap'), ['unchecked_not_public']);
    assert.ok(!o.calls.some((c) => c.startsWith('10.0.0.1')));
});

test('certificate: chain, validity length, www coverage, key, wildcard, SCT', () => {
    const c = (o) => base({}, {}, { cert: cert({ sans: ['example.com', 'www.example.com'], chain_len: 2, self_signed: false, sct: true, ...o }) });
    let o = c({});
    for (const k of ['cert_expiry', 'cert_trust', 'cert_name', 'cert_www', 'cert_chain', 'cert_validity', 'cert_key', 'cert_sig', 'cert_sct']) assert.equal(stt(o, k), 'good', k);
    assert.equal(ck(o, 'cert_chain').value, '2');
    o = c({ chain_len: 1 }); assert.equal(stt(o, 'cert_chain'), 'warn'); assert.deepEqual(rs(o, 'cert_chain'), ['no_intermediate']);
    assert.equal(stt(c({ chain_len: 1, trusted: false }), 'cert_chain'), 'bad');
    assert.equal(stt(c({ chain_len: 1, self_signed: true }), 'cert_chain'), 'good');
    o = c({ not_before: NOW - 86400 * 100, not_after: NOW + 86400 * 400 }); assert.equal(stt(o, 'cert_validity'), 'warn');
    assert.equal(stt(c({ sans: ['example.com'] }), 'cert_www'), 'warn');
    assert.equal(stt(c({ key_type: 'RSA', key_bits: 1024 }), 'cert_key'), 'bad');
    assert.equal(stt(c({ key_type: 'EC', key_bits: 256 }), 'cert_key'), 'good');
    assert.equal(stt(c({ sans: ['example.com', 'www.example.com', '*.example.com'] }), 'cert_wildcard'), 'info');
    assert.equal(stt(c({ sct: false }), 'cert_sct'), 'info');
    assert.equal(stt(c({ must_staple: true }), 'cert_mustaple'), 'info');
    assert.equal(stt(c({ not_after: NOW - 100 }), 'cert_expiry'), 'bad');
    assert.equal(stt(c({ not_after: NOW + 86400 * 10 + 100 }), 'cert_expiry'), 'warn');
    assert.equal(stt(c({ trusted: false }), 'cert_trust'), 'bad');
});

test('connection: TLS version, cipher, probes (1.0/1.1 accepted = bad, refused = good, not testable = info), ALPN, HTTP/3, redirects, HSTS preload, speed', () => {
    const probes = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [`example.com:443#${k}`, v]));
    const net = (m, extra = {}) => ({ ...probes(m), ...extra });
    let o = base({}, net({ 'tlsv1.3': { ok: true }, 'tlsv1.2': { ok: true }, 'tlsv1.1': { ok: false }, 'tlsv1.0': { ok: false }, alpn: { ok: true, alpn: 'h2' } }));
    for (const k of ['tls13', 'tls12', 'tls11', 'tls10', 'alpn']) assert.equal(stt(o, k), 'good', k);
    o = base({}, net({ 'tlsv1.3': { ok: false }, 'tlsv1.2': { ok: true }, 'tlsv1.1': { ok: true }, 'tlsv1.0': { ok: false, local: true }, alpn: { ok: true, alpn: 'http/1.1' } }));
    assert.equal(stt(o, 'tls13'), 'warn'); assert.equal(stt(o, 'tls11'), 'bad'); assert.deepEqual(rs(o, 'tls11'), ['accepted']);
    assert.equal(stt(o, 'tls10'), 'info'); assert.deepEqual(rs(o, 'tls10'), ['local_unsupported']); assert.equal(stt(o, 'alpn'), 'info');
    assert.equal(stt(base(), 'tls11'), 'info');   // handshake could not even connect: not "refused"
    // negotiated version, cipher, speed, hops, alt-svc
    const site2 = (tls, ms, headers) => ({ 'example.com:443': { cert: cert(), status: 200, headers, tls, ms } });
    o = base({}, site2({ protocol: 'TLSv1.3', cipher: 'TLS_AES_256_GCM_SHA384', bits: 256 }, 300, { ...GOOD_HEADERS, 'alt-svc': 'h3=":443"; ma=86400' }));
    assert.equal(stt(o, 'tls_version'), 'good'); assert.equal(stt(o, 'cipher'), 'good'); assert.equal(stt(o, 'http3'), 'good');
    assert.equal(stt(o, 'response_time'), 'info'); assert.equal(ck(o, 'redirect_hops').value, '0');
    o = base({}, site2({ protocol: 'TLSv1.1', cipher: 'ECDHE-RSA-RC4-SHA', bits: 128 }, 4000, GOOD_HEADERS));
    assert.equal(stt(o, 'tls_version'), 'bad'); assert.equal(stt(o, 'cipher'), 'bad'); assert.equal(stt(o, 'response_time'), 'warn'); assert.equal(stt(o, 'http3'), 'info');
    // HTTP -> HTTPS
    const p80 = (status, location) => ({ 'example.com:80': { status, headers: location ? { location } : {} } });
    assert.equal(stt(base({}, p80(301, 'https://example.com/')), 'http_redirect'), 'good');
    assert.equal(stt(base({}, p80(308, 'https://example.com/')), 'http_redirect'), 'good');
    let r = base({}, p80(302, 'https://example.com/')); assert.equal(stt(r, 'http_redirect'), 'warn'); assert.deepEqual(rs(r, 'http_redirect'), ['temporary']);
    assert.equal(stt(base({}, p80(200)), 'http_redirect'), 'warn');
    // HSTS preload
    const hs = (v) => stt(base({}, {}, { headers: { ...GOOD_HEADERS, 'strict-transport-security': v } }), 'hsts_preload');
    assert.equal(hs('max-age=63072000; includeSubDomains; preload'), 'good');
    assert.equal(hs('max-age=63072000; includeSubDomains'), 'warn');
    assert.equal(hs('max-age=3600; includeSubDomains; preload'), 'warn');
    const { 'strict-transport-security': _, ...noHsts } = GOOD_HEADERS;
    assert.equal(stt(base({}, {}, { headers: noHsts }), 'hsts_preload'), 'info');
    // www <-> apex
    const www = (st, loc) => ({ 'www.example.com:443': { cert: null, status: st, headers: loc ? { location: loc } : {} } });
    assert.equal(stt(base({}, www(301, 'https://example.com/')), 'www_consistency'), 'good');
    assert.equal(stt(base({}, www(200)), 'www_consistency'), 'info');
    assert.equal(stt(base(), 'www_consistency'), 'warn');
    assert.equal(stt(base({ 'www.example.com': { A: ['10.0.0.1'] } }), 'www_consistency'), 'info');
});

test('headers: CORP/COEP, CSP extras, cookies, cache, deprecated and obsolete headers', () => {
    const h = (extra) => base({}, {}, { headers: { ...GOOD_HEADERS, ...extra } });
    assert.equal(stt(h({}), 'corp'), 'info'); assert.equal(stt(h({ 'cross-origin-resource-policy': 'same-origin' }), 'corp'), 'good');
    assert.equal(stt(h({ 'cross-origin-embedder-policy': 'require-corp' }), 'coep'), 'good');
    let o = h({}); assert.equal(stt(o, 'csp_extra'), 'info'); assert.deepEqual(rs(o, 'csp_extra'), ['no_object_src', 'no_base_uri']);
    assert.equal(stt(h({ 'content-security-policy': "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" }), 'csp_extra'), 'good');
    assert.equal(ck(o, 'cookies'), undefined);
    o = base({}, { 'example.com:443': { cert: cert(), status: 200, headers: GOOD_HEADERS, cookies: ['sid=1; Path=/', 'ok=1; Secure; HttpOnly; SameSite=Lax; Expires=Wed, 01 Jan 2031 00:00:00 GMT'] } });
    assert.equal(stt(o, 'cookies'), 'warn'); assert.deepEqual(rs(o, 'cookies'), ['no_secure:sid', 'no_httponly:sid', 'no_samesite:sid']);
    o = base({}, { 'example.com:443': { cert: cert(), status: 200, headers: GOOD_HEADERS, cookies: ['__Host-s=1; Secure; HttpOnly; SameSite=Strict; Path=/'] } });
    assert.equal(stt(o, 'cookies'), 'good');
    assert.equal(ck(h({ 'cache-control': 'no-store' }), 'cache').value, 'no-store');
    assert.deepEqual(rs(h({ 'x-xss-protection': '1; mode=block' }), 'xxss'), ['deprecated']);
    o = h({ 'expect-ct': 'max-age=0', 'public-key-pins': 'x' }); assert.equal(stt(o, 'obsolete'), 'info'); assert.equal(ck(o, 'obsolete').value, 'expect-ct, public-key-pins');
    assert.equal(ck(h({}), 'obsolete'), undefined);
});

test('files: security.txt (missing = info, wrong type = warn), robots, sitemap, favicon, change-password: HEAD only', () => {
    const f = (m) => base({}, Object.fromEntries(Object.entries(m).map(([p, v]) => [`example.com:443${p}`, { status: v[0], headers: v[1] ? { 'content-type': v[1] } : {} }])));
    let o = f({ '/.well-known/security.txt': [200, 'text/plain; charset=utf-8'], '/robots.txt': [200, 'text/plain'], '/sitemap.xml': [200, 'application/xml'], '/favicon.ico': [200, 'image/x-icon'], '/.well-known/change-password': [302] });
    for (const k of ['security_txt', 'robots', 'sitemap', 'favicon']) assert.equal(stt(o, k), 'good', k);
    assert.equal(stt(o, 'change_password'), 'info'); assert.deepEqual(rs(o, 'change_password'), ['redirects']);
    o = f({ '/.well-known/security.txt': [404], '/robots.txt': [200, 'text/html'] });
    assert.equal(stt(o, 'security_txt'), 'info'); assert.deepEqual(rs(o, 'security_txt'), ['absent']);
    assert.equal(stt(o, 'robots'), 'warn'); assert.deepEqual(rs(o, 'robots'), ['wrong_type']);   // a soft-404 page served as 200
    assert.equal(stt(base(), 'sitemap'), 'info');
    assert.ok(ck(o, 'security_txt').section === 'files');
    assert.ok(o.calls.every((c) => !/^(127\.|10\.|169\.254)/.test(c)));
});

test('report: sections, summary counts, soft failures, and a stable key on every check', () => {
    let o = base({ apex: { MX: MX2, TXT: ['v=spf1 -all'] } });
    assert.deepEqual([...new Set(o.r.checks.map((c) => c.section))].sort(), ['cert', 'connection', 'dns', 'domain', 'email', 'files', 'headers']);
    for (const c of o.r.checks) { assert.match(c.key, /^[a-z0-9_]+$/); assert.ok(['good', 'warn', 'bad', 'missing', 'info'].includes(c.status), c.key); }
    const sum = o.r.summary; assert.equal(sum.good + sum.warn + sum.bad + sum.missing + sum.info, o.r.checks.length);
    assert.ok(sum.good > 5);
    // a resolver that throws for the mail names: only that group is lost
    o = run({ host: 'example.com', boom: '_dmarc', net: site(cert()) });
    assert.equal(o.r.success, true); assert.equal(ck(o, 'check_failed').value, 'email'); assert.ok(ck(o, 'cert_expiry'));
    assert.ok(!JSON.stringify(o.r).includes('boom'));   // the exception text is never returned
    // a name with no website still gets DNS, mail and registration checks
    o = run({ host: 'mailonly.example.com', dns: { 'mailonly.example.com': { MX: MX2, TXT: ['v=spf1 -all'] } } });
    assert.equal(stt(o, 'spf'), 'good'); assert.equal(stt(o, 'no_website'), 'info');
});

test('dcHttpGet refuses every unsafe hop: http, other port, userinfo, IP literal, private host, odd path', () => {
    const get = (url, loc) => JSON.parse(php(
        'echo json_encode(dcHttpGet($argv[2], fn($h) => ["A" => in_array($h, ["evil.org", "mta-sts.evil.org"]) ? ["10.0.0.1"] : ["93.184.216.34"]], function ($ip, $h, $p, $t, $o = []) use ($argv) { return $argv[3] === "" ? ["status" => 200, "headers" => [], "body" => "ok"] : ["status" => 302, "headers" => ["location" => $argv[3]]]; }, microtime(true) + 10, 1000));', url, loc));
    assert.equal(get('https://good.example.com/x', '').body, 'ok');
    for (const loc of ['http://good.example.com/', 'https://good.example.com:8443/', 'https://u:p@good.example.com/', 'https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', 'https://good.example.com/a b', 'ftp://good.example.com/', 'gopher://x.com/', 'file:///etc/passwd', '//127.0.0.1/', 'relative']) {
        assert.ok(get('https://good.example.com/x', loc).error, loc);
    }
    assert.equal(get('https://good.example.com/x', 'https://evil.org/').error, 'not_public');
    assert.equal(get('https://good.example.com/x', 'https://evil.org/').error, 'not_public');
    assert.equal(get('https://good.example.com/x', '/same').error, 'too_many_redirects');   // loops forever on itself: stops after 3
    assert.equal(get('http://good.example.com/', '').error, 'bad_url');
    assert.equal(get('https://127.0.0.1/', '').error, 'bad_url');
});

// ====================== round 3: more checks, tokens, the progressive flow ======================
const sec = (section, dns = {}, net = {}, o = {}) => run({
    host: 'example.com', section,
    dns: { 'example.com': { A: ['93.184.216.34'], ...(dns.apex || {}) }, ...Object.fromEntries(Object.entries(dns).filter(([k]) => k !== 'apex')) },
    net: { ...site(o.cert || cert(), o.headers || GOOD_HEADERS), ...net },
});
const doh = (...bodies) => ({ 'cloudflare-dns.com:443/dns-query': { seq: bodies.map((b) => ({ status: 200, headers: {}, body: JSON.stringify(b) })) } });

test('email: SPF include without a record, DMARC alignment / ruf / external rua authorisation, MTA-STS age and MX coverage', () => {
    let o = sec('email', { apex: { MX: MX2, TXT: ['v=spf1 include:gone.example.org -all'] } });
    assert.equal(stt(o, 'spf_lookups'), 'bad'); assert.deepEqual(rs(o, 'spf_lookups'), ['include_missing']);
    const dm = (txt, extra = {}) => sec('email', { apex: { MX: MX2 }, '_dmarc.example.com': { TXT: [txt] }, ...extra });
    o = dm('v=DMARC1; p=reject; adkim=s; aspf=r; ruf=mailto:f@example.com; rua=mailto:r@example.com');
    assert.equal(ck(o, 'dmarc_align').value, 'adkim=s aspf=r'); assert.equal(stt(o, 'dmarc_ruf'), 'info'); assert.equal(stt(o, 'dmarc_rua_auth'), 'good');   // same domain: nothing to authorise
    o = dm('v=DMARC1; p=reject; rua=mailto:r@reports.example.org'); assert.equal(stt(o, 'dmarc_rua_auth'), 'warn'); assert.deepEqual(rs(o, 'dmarc_rua_auth'), ['rua_unauthorized']);
    o = dm('v=DMARC1; p=reject; rua=mailto:r@reports.example.org', { 'example.com._report._dmarc.reports.example.org': { TXT: ['v=DMARC1'] } }); assert.equal(stt(o, 'dmarc_rua_auth'), 'good');
    const sts = { '_mta-sts.example.com': { TXT: ['v=STSv1; id=1'] } };
    const pol = (body) => ({ 'mta-sts.example.com:443/.well-known/mta-sts.txt': { status: 200, headers: {}, body } });
    o = sec('email', { apex: { MX: MX2 }, ...sts }, pol('mode: enforce\nmx: mx1.example.com\nmx: *.example.com\nmax_age: 604800\n'));
    assert.equal(stt(o, 'mtasts_age'), 'good'); assert.equal(stt(o, 'mtasts_mx'), 'good');
    o = sec('email', { apex: { MX: MX2 }, ...sts }, pol('mode: enforce\nmx: mail.other.org\nmax_age: 60\n'));
    assert.equal(stt(o, 'mtasts_age'), 'warn'); assert.equal(stt(o, 'mtasts_mx'), 'bad'); assert.deepEqual(rs(o, 'mtasts_mx'), ['mx_not_covered']);
});

test('mail servers: STARTTLS on port 25 (offered / missing / unreachable), MX certificate, banner, FCrDNS, DANE, DNSBL (Spamhaus errors are never "listed")', () => {
    const smtp = (v) => ({ 'mx1.example.com:25#smtp': v, 'mx2.example.com:25#smtp': v });
    const good = { banner: '220 mx ESMTP', starttls: true, cert: cert({ cn: 'mx1.example.com', sans: ['mx1.example.com', 'mx2.example.com'] }), tls: 'TLSv1.3' };
    const mx = (net, dns = {}) => sec('mailsrv', { apex: { MX: MX2 }, ...dns }, net);
    let o = mx(smtp(good));
    assert.equal(stt(o, 'mx_starttls'), 'good'); assert.equal(stt(o, 'mx_cert'), 'good'); assert.equal(ck(o, 'mx_banner').value, '220 mx ESMTP');
    assert.ok(o.reqs.filter((r) => r.port === 25).every((r) => r.probe === 'smtp' && /^mx[12]\.example\.com$/.test(r.host)));
    o = mx(smtp({ ...good, starttls: false, cert: null })); assert.equal(stt(o, 'mx_starttls'), 'bad'); assert.deepEqual(rs(o, 'mx_starttls'), ['no_starttls']);
    o = mx(smtp({ ...good, cert: cert({ cn: 'mx1.example.com', sans: ['mx1.example.com'], not_after: NOW - 100 }) })); assert.equal(stt(o, 'mx_cert'), 'bad');
    o = mx(smtp({ ...good, cert: cert({ cn: 'other.org', sans: ['other.org'] }) })); assert.equal(stt(o, 'mx_cert'), 'warn');
    o = mx({}); assert.equal(stt(o, 'mx_starttls'), 'info'); assert.deepEqual(rs(o, 'mx_starttls'), ['port25_unreachable']);   // blocked port: never a verdict
    assert.equal(stt(sec('mailsrv'), 'mx_starttls'), 'info');   // no MX
    // forward-confirmed reverse DNS
    assert.equal(stt(mx({}, { '34.216.184.93.in-addr.arpa': { PTR: ['mx1.example.com'] }, 'mx1.example.com': { A: ['93.184.216.34'] } }), 'fcrdns'), 'good');
    o = mx({}, { '34.216.184.93.in-addr.arpa': { PTR: ['mx1.example.com'] }, 'mx1.example.com': { A: ['8.8.8.8'] } }); assert.equal(stt(o, 'fcrdns'), 'warn');
    assert.equal(stt(mx({}), 'fcrdns'), 'warn');
    // DANE through DoH
    assert.equal(stt(mx(doh({ Status: 0, Answer: [{ type: 52, data: '3 1 1 abc' }] })), 'dane'), 'good');
    assert.equal(stt(mx(doh({ Status: 0 })), 'dane'), 'info'); assert.equal(stt(mx({}), 'dane'), 'info');
    // DNSBL
    assert.equal(stt(mx({}), 'dnsbl'), 'good');
    o = mx({}, { '34.216.184.93.zen.spamhaus.org': { A: ['127.0.0.2'] } }); assert.equal(stt(o, 'dnsbl'), 'bad'); assert.match(ck(o, 'dnsbl').value, /zen\.spamhaus\.org/);
    o = mx({}, { '34.216.184.93.zen.spamhaus.org': { A: ['127.255.255.254'] }, '34.216.184.93.b.barracudacentral.org': { A: ['127.255.255.254'] }, '34.216.184.93.bl.spamcop.net': { A: ['127.255.255.254'] } });
    assert.notEqual(stt(o, 'dnsbl'), 'bad'); assert.equal(stt(o, 'dnsbl'), 'info');
});

test('name servers: direct SOA query (serials, lame, slow), IPv6, HTTPS record through DoH, wildcard, apex CNAME, TXT size', () => {
    const ns = { apex: { NS: ['ns1.example.org', 'ns2.example.org'] }, 'ns1.example.org': { A: ['8.8.8.8'] }, 'ns2.example.org': { A: ['1.1.1.1'] } };
    const soa = (a, b) => ({ '8.8.8.8|example.com:53#soa': a, '1.1.1.1|example.com:53#soa': b });
    const R = (serial, o = {}) => ({ rcode: 0, aa: true, serial, ms: 20, ...o });
    let o = sec('nsauth', ns, soa(R(5), R(5)));
    assert.equal(stt(o, 'ns_auth'), 'good'); assert.equal(stt(o, 'ns_serial'), 'good'); assert.equal(stt(o, 'ns_speed'), 'good');
    assert.ok(o.reqs.filter((r) => r.port === 53).every((r) => r.probe === 'soa' && ['8.8.8.8', '1.1.1.1'].includes(r.ip)));
    o = sec('nsauth', ns, soa(R(5), R(4))); assert.equal(stt(o, 'ns_serial'), 'warn'); assert.deepEqual(rs(o, 'ns_serial'), ['serial_mismatch']);
    o = sec('nsauth', ns, soa(R(5), R(5, { aa: false }))); assert.equal(stt(o, 'ns_auth'), 'bad'); assert.match(ck(o, 'ns_auth').value, /ns2\.example\.org \(not authoritative\)/);
    o = sec('nsauth', ns, soa(R(5), { error: 'connect' })); assert.equal(stt(o, 'ns_auth'), 'bad'); assert.match(ck(o, 'ns_auth').value, /connect/);
    o = sec('nsauth', ns, soa(R(5, { ms: 900 }), R(5))); assert.equal(stt(o, 'ns_speed'), 'warn');
    o = sec('nsauth', { ...ns, 'ns2.example.org': { A: ['10.0.0.9'] } }, soa(R(5), R(5)));   // a name server on a private address is never queried
    assert.equal(stt(o, 'ns_auth'), 'bad'); assert.ok(!o.reqs.some((r) => r.ip === '10.0.0.9'));
    assert.match(ck(sec('nsauth', { ...ns, 'ns1.example.org': { A: ['8.8.8.8'], AAAA: ['2001:4860::1'] } }, soa(R(5), R(5))), 'ipv6_infra').value, /NS 1\/2/);
    o = sec('nsauth', {}, doh({ Answer: [{ type: 65, data: '1 . alpn=h2,h3 ech=AAA' }] })); assert.equal(stt(o, 'https_rr'), 'good'); assert.deepEqual(rs(o, 'https_rr'), ['ech']);
    assert.equal(stt(sec('nsauth'), 'https_rr'), 'info');
    // dns section extras
    o = sec('dns', { apex: { CNAME: ['target.example.net'], TXT: ['x'.repeat(2000)] } });
    assert.equal(stt(o, 'cname_record'), 'info'); assert.equal(stt(o, 'txt_size'), 'warn'); assert.equal(stt(o, 'wildcard_dns'), 'info');   // the fake resolver answers every name: looks like a wildcard
    o = run({ host: 'example.com', section: 'dns', dns: { 'example.com': { A: ['93.184.216.34'] }, 'dc-': {} }, defdns: {} });
    assert.equal(stt(o, 'wildcard_dns'), 'good');
});

test('certificate: EKU, OCSP, chain order', () => {
    const c = (o) => sec('cert', {}, {}, { cert: cert({ sans: ['example.com'], chain_len: 2, eku: 'TLS Web Server Authentication, TLS Web Client Authentication', ocsp: true,
        chain: [{ subj: '/CN=example.com', iss: '/CN=R3' }, { subj: '/CN=R3', iss: '/CN=Root' }], ...o }) });
    let o = c({}); assert.equal(stt(o, 'cert_eku'), 'good'); assert.equal(stt(o, 'cert_ocsp'), 'good'); assert.equal(stt(o, 'cert_chain_order'), 'good');
    o = c({ eku: 'Code Signing', ocsp: false, chain: [{ subj: '/CN=R3', iss: '/CN=Root' }, { subj: '/CN=example.com', iss: '/CN=R3' }] });
    assert.equal(stt(o, 'cert_eku'), 'warn'); assert.equal(stt(o, 'cert_ocsp'), 'info'); assert.equal(stt(o, 'cert_chain_order'), 'warn'); assert.deepEqual(rs(o, 'cert_chain_order'), ['out_of_order']);
});

test('TLS: forward secrecy and weak ciphers by short handshakes (accepted = problem, refused = good, not offerable here = info)', () => {
    const pr = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [`example.com:443#${k}`, v]));
    const weak = (v) => ({ c_3des: v, c_rc4: v, c_null: v, c_export: v, c_cbc: v });
    let o = sec('tlsx', {}, pr({ c_fs: { ok: true }, c_nofs: { ok: false }, ...weak({ ok: false }) }));
    assert.equal(stt(o, 'tls_fs'), 'good'); for (const k of ['tls_3des', 'tls_rc4', 'tls_null', 'tls_export', 'tls_cbc']) assert.equal(stt(o, k), 'good', k);
    o = sec('tlsx', {}, pr({ c_fs: { ok: true }, c_nofs: { ok: true }, ...weak({ ok: true }) }));
    assert.equal(stt(o, 'tls_fs'), 'warn'); assert.equal(stt(o, 'tls_3des'), 'warn'); assert.equal(stt(o, 'tls_rc4'), 'bad'); assert.equal(stt(o, 'tls_null'), 'bad'); assert.equal(stt(o, 'tls_export'), 'bad'); assert.equal(stt(o, 'tls_cbc'), 'info');
    assert.equal(stt(sec('tlsx', {}, pr({ c_fs: { ok: false }, c_nofs: { ok: true } })), 'tls_fs'), 'bad');
    assert.equal(stt(sec('tlsx', {}, pr({ c_fs: { ok: false }, c_nofs: { ok: false } })), 'tls_fs'), 'info');   // TLS 1.3-only server
    o = sec('tlsx', {}, pr({ c_fs: { ok: false, local: true }, c_nofs: { ok: false }, ...weak({ ok: false, local: true }) }));
    assert.equal(stt(o, 'tls_fs'), 'info'); assert.deepEqual(rs(o, 'tls_rc4'), ['local_unsupported']);
    assert.equal(stt(sec('tlsx'), 'tls_rc4'), 'info');   // cannot connect: not "refused"
});

test('connection extras: HSTS age classes, redirect downgrade, TRACE / OPTIONS, bare IP, IPv6 reachability', () => {
    const hs = (v) => stt(sec('connection', {}, {}, { headers: { ...GOOD_HEADERS, 'strict-transport-security': v } }), 'hsts_class');
    assert.equal(hs('max-age=0'), 'bad'); assert.equal(hs('max-age=3600'), 'warn'); assert.equal(hs('max-age=10000000'), 'warn'); assert.equal(hs('max-age=20000000'), 'good'); assert.equal(hs('max-age=63072000'), 'good');
    const redir = (loc) => sec('connection', {}, { 'example.com:443': { cert: cert(), status: 301, headers: { location: loc } } });
    let o = redir('http://example.com/'); assert.equal(stt(o, 'redirect_downgrade'), 'bad'); assert.deepEqual(rs(o, 'redirect_downgrade'), ['downgrade']);
    assert.equal(stt(redir('https://example.com/x'), 'redirect_downgrade'), 'good');
    const hx = (net, dns = {}) => sec('httpx', dns, net);
    assert.equal(stt(hx({ 'example.com:443#TRACE': { status: 405, headers: {} } }), 'trace'), 'good');
    o = hx({ 'example.com:443#TRACE': { status: 200, headers: {} } }); assert.equal(stt(o, 'trace'), 'bad'); assert.deepEqual(rs(o, 'trace'), ['trace_enabled']);
    assert.equal(stt(hx({}), 'trace'), 'info');
    o = hx({ 'example.com:443#OPTIONS': { status: 204, headers: { allow: 'GET, HEAD, OPTIONS' } } }); assert.equal(stt(o, 'options_allow'), 'info');
    assert.equal(stt(hx({ 'example.com:443#OPTIONS': { status: 200, headers: { allow: 'GET, TRACE' } } }), 'options_allow'), 'warn');
    o = hx({ 'example.com:443#bare': { status: 200, headers: {}, cert: { cn: 'default.host' } } }); assert.equal(stt(o, 'bare_ip'), 'info'); assert.match(ck(o, 'bare_ip').value, /200 \/ cert default\.host/);
    assert.ok(o.reqs.every((r) => r.port === 443));
    assert.equal(stt(hx({}), 'bare_ip'), 'info');
    o = hx({}, { apex: { AAAA: ['2606:4700::1111'] } }); assert.equal(stt(o, 'ipv6_reach'), 'good');
    o = hx({ '2606:4700::1111|example.com:443': { error: 'connect' } }, { apex: { AAAA: ['2606:4700::1111'] } }); assert.equal(stt(o, 'ipv6_reach'), 'info');
});

test('headers deeper: Permissions-Policy contents, CSP depth, report-only, CORS, preload link, reporting; GET headers: compression, Vary, ETag, charset', () => {
    const h = (extra, drop = []) => { const base = { ...GOOD_HEADERS, ...extra }; for (const d of drop) delete base[d]; return sec('headers', {}, {}, { headers: base }); };
    assert.equal(stt(h({ 'permissions-policy': 'camera=(), microphone=(), geolocation=()' }), 'permissions_detail'), 'good');
    let o = h({ 'permissions-policy': 'camera=(self)' }); assert.equal(stt(o, 'permissions_detail'), 'info'); assert.deepEqual(rs(o, 'permissions_detail'), ['not_disabled:camera', 'not_disabled:microphone', 'not_disabled:geolocation']);
    o = h({ 'content-security-policy': "default-src 'self'; connect-src *; frame-src *; upgrade-insecure-requests" }); assert.equal(stt(o, 'csp_deep'), 'warn'); assert.deepEqual(rs(o, 'csp_deep'), ['connect_wildcard', 'frame_wildcard']);
    assert.equal(stt(h({ 'content-security-policy': "default-src 'self'; upgrade-insecure-requests" }), 'csp_deep'), 'good');
    o = h({ 'content-security-policy-report-only': "default-src 'self'" }, ['content-security-policy']); assert.equal(stt(o, 'csp_report_only'), 'warn');
    assert.equal(stt(h({ 'content-security-policy-report-only': "default-src 'self'" }), 'csp_report_only'), 'info');
    o = h({ 'access-control-allow-origin': '*', 'access-control-allow-credentials': 'true' }); assert.equal(stt(o, 'cors'), 'bad'); assert.deepEqual(rs(o, 'cors'), ['wildcard_credentials']);
    o = h({ 'access-control-allow-origin': '*' }); assert.equal(stt(o, 'cors'), 'info'); assert.deepEqual(rs(o, 'cors'), ['wildcard']);
    assert.equal(stt(h({ link: '</a.css>; rel=preload; as=style' }), 'link_preload'), 'info');
    assert.equal(ck(h({ nel: '{}', 'report-to': 'x' }), 'reporting').value, 'report-to, nel');
    const get = (v) => sec('headers', {}, { 'example.com:443#GET': v });
    o = get({ status: 200, headers: { 'content-encoding': 'br', vary: 'Accept-Encoding', etag: '"abc"', 'content-type': 'text/html; charset=utf-8' } });
    for (const k of ['compression', 'vary', 'charset']) assert.equal(stt(o, k), 'good', k);
    assert.equal(stt(o, 'etag'), 'info');
    o = get({ status: 200, headers: { 'content-encoding': 'gzip', 'content-type': 'text/html' } }); assert.equal(stt(o, 'vary'), 'warn'); assert.equal(stt(o, 'charset'), 'info');
    o = get({ status: 200, headers: {} }); assert.equal(stt(o, 'compression'), 'warn'); assert.deepEqual(rs(o, 'compression'), ['no_compression']);
    assert.equal(stt(get({ status: 301, headers: {} }), 'compression'), 'info'); assert.equal(stt(sec('headers'), 'compression'), 'info');
});

test('files: ads/humans/manifest, security.txt contact / expiry / policy (4 KB body), robots Sitemap line (8 KB body)', () => {
    const f = (m) => sec('files', {}, Object.fromEntries(Object.entries(m).map(([p, v]) => [`example.com:443${p}`, v])));
    const ok = (type, body) => ({ status: 200, headers: { 'content-type': type }, ...(body !== undefined ? { body } : {}) });
    let o = f({ '/ads.txt': ok('text/plain'), '/humans.txt': ok('text/plain'), '/site.webmanifest': ok('application/manifest+json') });
    assert.equal(stt(o, 'ads_txt'), 'info'); assert.deepEqual(rs(o, 'ads_txt'), ['present']); assert.equal(ck(o, 'manifest').value, '/site.webmanifest');
    assert.deepEqual(rs(f({}), 'manifest'), ['absent']);
    o = f({ '/.well-known/security.txt': ok('text/plain', 'Contact: mailto:s@example.com\nExpires: 2099-01-01T00:00:00Z\nPolicy: https://example.com/policy\n') });
    assert.equal(stt(o, 'security_txt_contact'), 'good'); assert.equal(stt(o, 'security_txt_expires'), 'good'); assert.equal(ck(o, 'security_txt_policy').value, 'https://example.com/policy');
    o = f({ '/.well-known/security.txt': ok('text/plain', 'Contact: mailto:s@example.com\nExpires: 2020-01-01T00:00:00Z\n') }); assert.equal(stt(o, 'security_txt_expires'), 'bad'); assert.deepEqual(rs(o, 'security_txt_expires'), ['expired']);
    o = f({ '/.well-known/security.txt': ok('text/plain', 'Hello\n') }); assert.equal(stt(o, 'security_txt_contact'), 'warn'); assert.equal(stt(o, 'security_txt_expires'), 'warn');
    assert.equal(ck(f({ '/.well-known/security.txt': ok('text/plain') }), 'security_txt_contact'), undefined);   // no body: no verdict
    o = f({ '/robots.txt': ok('text/plain', 'User-agent: *\nSitemap: https://example.com/sitemap.xml\n') }); assert.equal(stt(o, 'robots_sitemap'), 'good');
    assert.equal(stt(f({ '/robots.txt': ok('text/plain', 'User-agent: *\n') }), 'robots_sitemap'), 'info');
    // the bodies are read through GET with a cap, never more
    o = f({ '/.well-known/security.txt': ok('text/plain', 'Contact: x\n'), '/robots.txt': ok('text/plain', 'a') });
    assert.deepEqual(o.reqs.filter((r) => r.method === 'GET').map((r) => r.path).sort(), ['/.well-known/security.txt', '/robots.txt']);
});

// ---- tokens ----
test('tokens: valid, forged, tampered, expired, other client, other secret', () => {
    const t = (code) => JSON.parse(php(`$tk = dcTokenIssue("example.com", ["93.184.216.34"], "203.0.113.7", "s3cret", 1000); ${code}`));
    assert.deepEqual(t('echo json_encode(array_diff_key(dcTokenVerify($tk, "203.0.113.7", "s3cret", 1100), ["nonce" => 1]));'), { ok: true, host: 'example.com' });
    assert.equal(t('echo json_encode(dcTokenVerify($tk, "203.0.113.7", "s3cret", 1100)["nonce"] !== "");'), true);
    assert.equal(t('echo json_encode(dcTokenVerify($tk, "203.0.113.7", "s3cret", 1180)["ok"] ?? false);'), true);       // the last second of its 180
    assert.equal(t('echo json_encode(dcTokenVerify($tk, "203.0.113.7", "s3cret", 1181)["error"]);'), 'expired');
    assert.equal(t('echo json_encode(dcTokenVerify($tk, "198.51.100.9", "s3cret", 1100)["error"]);'), 'wrong_client');
    assert.equal(t('echo json_encode(dcTokenVerify($tk, "203.0.113.7", "other", 1100)["error"]);'), 'forged');
    assert.equal(t('[$b, $m] = explode(".", $tk); $p = json_decode(base64_decode(strtr($b, "-_", "+/")), true); $p["h"] = "evil.org"; echo json_encode(dcTokenVerify(dcB64(json_encode($p)) . "." . $m, "203.0.113.7", "s3cret", 1100)["error"]);'), 'forged');
    for (const bad of ['', 'abc', 'a.b', 'x'.repeat(50) + '.' + 'f'.repeat(64), '../../etc.' + 'a'.repeat(64)]) {
        assert.equal(JSON.parse(php('echo json_encode(dcTokenVerify($argv[2], "203.0.113.7", "s3cret", 1100)["error"] ?? "ok");', bad)), 'forged', bad);
    }
});

// ---- the real network helpers, against local fake servers ----
const dgram = require('dgram');
const netmod = require('net');
const { execFile } = require('child_process');
const phpAsync = (code, ...args) => new Promise((resolve, reject) => execFile('php', ['-r', `require $argv[1]; ${code}`, LIB, ...args], (e, out) => (e ? reject(e) : resolve(out.toString()))));

test('SOA probe: parses a real DNS answer (name compression, serial, AA flag, rcode) and survives garbage', async () => {
    const enc = (n) => Buffer.concat([...n.split('.').map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])), Buffer.from([0])]);
    const srv = dgram.createSocket('udp4');
    let mode = 'ok';
    srv.on('message', (msg, rinfo) => {
        if (mode === 'garbage') return srv.send(Buffer.from('nope'), rinfo.port, rinfo.address);
        const q = msg.subarray(12);   // question section as sent
        const head = Buffer.alloc(12); msg.copy(head, 0, 0, 2); head.writeUInt16BE(mode === 'lame' ? 0x8000 : 0x8400, 2); head.writeUInt16BE(1, 4); head.writeUInt16BE(1, 6);
        const rdata = Buffer.concat([enc('ns1.example.com'), Buffer.from([1, 0x68, 0xC0, 0x0C + 0]), Buffer.alloc(20)]);   // rname "h" + pointer to the question name (offset 12)
        const serial = Buffer.alloc(4); serial.writeUInt32BE(2024010101);
        rdata.fill(0, rdata.length - 20); serial.copy(rdata, rdata.length - 20);
        const rr = Buffer.concat([Buffer.from([0xC0, 0x0C, 0, 6, 0, 1, 0, 0, 0, 60, 0, rdata.length]), rdata]);
        srv.send(Buffer.concat([head, q, rr]), rinfo.port, rinfo.address);
    });
    await new Promise((r) => srv.bind(0, '127.0.0.1', r));
    const port = srv.address().port;
    try {
        const probe = async () => JSON.parse(await phpAsync('echo json_encode(dcSoaProbe("127.0.0.1", "example.com", 2.0, (int)$argv[2]));', String(port)));
        let r = await probe(); assert.equal(r.rcode, 0); assert.equal(r.aa, true); assert.equal(r.serial, 2024010101); assert.ok(r.ms >= 0);
        mode = 'lame'; r = await probe(); assert.equal(r.aa, false);
        mode = 'garbage'; r = await probe(); assert.ok(r.error);
    } finally { srv.close(); }
});

test('SMTP probe: banner, STARTTLS offered or not, a failed upgrade, no banner at all', async () => {
    const run1 = async (script) => {
        const srv = netmod.createServer((c) => { script(c); c.on('error', () => {}); });
        await new Promise((r) => srv.listen(0, '127.0.0.1', r));
        try { return JSON.parse(await phpAsync('echo json_encode(dcSmtpProbe("127.0.0.1", "mx.example.com", 2.0, (int)$argv[2]));', String(srv.address().port))); } finally { srv.close(); }
    };
    const talk = (offer, onStart) => (c) => {
        c.write('220 mx.example.com ESMTP ready\r\n');
        c.on('data', (d) => {
            const t = d.toString();
            if (/^EHLO/i.test(t)) c.write(offer ? '250-mx.example.com\r\n250-STARTTLS\r\n250 8BITMIME\r\n' : '250-mx.example.com\r\n250 8BITMIME\r\n');
            else if (/^STARTTLS/i.test(t)) { onStart(c); }
            else if (/^QUIT/i.test(t)) c.end('221 bye\r\n');
        });
    };
    let r = await run1(talk(false, () => {})); assert.equal(r.starttls, false); assert.match(r.banner, /^220 mx\.example\.com/);
    r = await run1(talk(true, (c) => c.write('454 TLS not available\r\n'))); assert.equal(r.starttls, true); assert.equal(r.starttls_failed, true); assert.equal(r.cert, null);
    r = await run1((c) => c.end('554 no service\r\n')); assert.equal(r.error, 'banner');
});

test('the real connector only ever touches ports 80/443 (site), 25 (MX), 53 (name servers), only public addresses, and refuses everything else without connecting', () => {
    const out = JSON.parse(php(`echo json_encode([
        dcDefaultConnector("127.0.0.1", "x.com", 443, 1), dcDefaultConnector("10.0.0.1", "x.com", 25, 1, ["probe" => "smtp"]), dcDefaultConnector("169.254.169.254", "x.com", 80, 1),
        dcDefaultConnector("93.184.216.34", "x.com", 22, 1), dcDefaultConnector("93.184.216.34", "x.com", 8080, 1), dcDefaultConnector("93.184.216.34", "x.com", 3306, 1),
        dcDefaultConnector("93.184.216.34", "x.com", 25, 1), dcDefaultConnector("93.184.216.34", "x.com", 53, 1), dcDefaultConnector("93.184.216.34", "x.com", 80, 1, ["probe" => "smtp"]),
        dcDefaultConnector("93.184.216.34", "x.com", 443, 1, ["probe" => "soa"]), dcDefaultConnector("93.184.216.34", "x.com", 25, 1, ["probe" => "tlsv1.2"]), dcDefaultConnector("::1", "x.com", 443, 1)]);`));
    for (const r of out) assert.deepEqual(r, { error: 'refused' });
    assert.equal(out.length, 12);
});

// ---- the whole flow ----
const RICH = () => ({
    host: 'example.com',
    dns: {
        'example.com': { A: ['93.184.216.34'], AAAA: ['2606:4700::1111'], MX: MX2, NS: ['ns1.example.org', 'ns2.example.org'], TXT: ['v=spf1 mx -all'] },
        'ns1.example.org': { A: ['8.8.8.8'] }, 'ns2.example.org': { A: ['1.1.1.1'] }, '_dmarc.example.com': { TXT: ['v=DMARC1; p=reject; rua=mailto:r@reports.example.org'] },
        '_mta-sts.example.com': { TXT: ['v=STSv1; id=1'] }, 'www.example.com': { A: ['93.184.216.35'] },
    },
    net: {
        ...site(cert({ sans: ['example.com', 'www.example.com'], chain_len: 2, eku: 'TLS Web Server Authentication' })),
        'example.com:443/.well-known/security.txt': { status: 200, headers: { 'content-type': 'text/plain' }, body: 'Contact: x\nExpires: 2099-01-01T00:00:00Z\n' },
        'example.com:443/robots.txt': { status: 200, headers: { 'content-type': 'text/plain' }, body: 'Sitemap: https://example.com/s.xml\n' },
        'mx1.example.com:25#smtp': { banner: '220 x', starttls: true, cert: cert({ cn: 'mx1.example.com', sans: ['mx1.example.com'] }) },
        '8.8.8.8|example.com:53#soa': { rcode: 0, aa: true, serial: 1, ms: 5 }, '1.1.1.1|example.com:53#soa': { rcode: 0, aa: true, serial: 1, ms: 5 },
        'example.com:443#TRACE': { status: 405, headers: {} }, 'example.com:443#GET': { status: 200, headers: { 'content-encoding': 'br' } },
        'mta-sts.example.com:443/.well-known/mta-sts.txt': { status: 200, headers: {}, body: 'mode: enforce\nmax_age: 86400\nmx: *.example.com\n' },
    },
});

test('no recon: across a full report, every request is one of the listed kinds (ports 80/443/25/53, a fixed set of paths, no private address)', () => {
    const allowedFiles = JSON.parse(php('echo json_encode(DC_FILE_PATHS);'));
    const sections = JSON.parse(php('echo json_encode(DC_SECTIONS);'));
    assert.ok(allowedFiles.length >= 8); assert.equal(sections.length, 11);
    for (const f of ['/.env', '/.git/config', '/wp-admin', '/phpinfo.php', '/admin', '/backup.zip', '/server-status']) assert.ok(!allowedFiles.includes(f), f);
    const o = run(RICH());
    assert.ok(o.reqs.length > 40, `only ${o.reqs.length} requests`);
    const bad = o.reqs.filter((r) => {
        if (/^(127\.|10\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(r.ip) || r.ip === '::1') return true;
        if (r.port === 53) return r.probe !== 'soa';
        if (r.port === 25) return r.probe !== 'smtp' || !/^mx[12]\.example\.com$/.test(r.host);
        if (![80, 443].includes(r.port)) return true;
        if (r.probe) return r.port !== 443;
        if (!['HEAD', 'GET', 'OPTIONS', 'TRACE'].includes(r.method)) return true;
        if (r.host === 'cloudflare-dns.com') return r.path !== '/dns-query';
        if (/^rdap\./.test(r.host)) return !/^\/(.+\/)?domain\/[a-z0-9.-]+$/.test(r.path);
        if (r.host === 'mta-sts.example.com') return r.path !== '/.well-known/mta-sts.txt';
        if (r.method === 'OPTIONS' || r.method === 'TRACE') return r.path !== '/';
        if (r.port === 80) return r.path !== '/' || r.method !== 'HEAD';
        return !['/', ...allowedFiles].includes(r.path);
    });
    assert.deepEqual(bad, []);
    const paths = new Set(o.reqs.filter((r) => r.port === 443 && !r.probe && r.host === 'example.com').map((r) => r.path));
    for (const p of ['/', '/robots.txt', '/.well-known/security.txt', '/sitemap.xml', '/favicon.ico', '/ads.txt', '/humans.txt', '/manifest.json']) assert.ok(paths.has(p), p);
    assert.ok(o.reqs.some((r) => r.port === 25) && o.reqs.some((r) => r.port === 53));
    // bodies: only the small policy / JSON / text files are ever asked for (everything else is HEAD or a GET read for headers only)
    const bodyPaths = new Set(o.reqs.filter((r) => r.method === 'GET').map((r) => r.path));
    for (const p of bodyPaths) assert.ok(['/', '/.well-known/security.txt', '/robots.txt', '/.well-known/mta-sts.txt', '/dns-query', '/domain/example.com', '/com/v1/domain/example.com'].includes(p) || /domain/.test(p), p);
});

test('progressive flow: the sections run one by one give the same checks as the single report, and each section on its own refuses internal targets', () => {
    const rich = RICH();
    const all = run(rich);
    const sections = JSON.parse(php('echo json_encode(DC_SECTIONS);'));
    const keys = new Set();
    for (const s of sections) {
        const part = run({ ...rich, section: s });
        assert.ok(Array.isArray(part.r.checks), s);
        for (const c of part.r.checks) keys.add(`${c.section}/${c.key}`);
    }
    const allKeys = new Set(all.r.checks.map((c) => `${c.section}/${c.key}`));
    assert.deepEqual([...keys].sort(), [...allKeys].sort());
    assert.ok(allKeys.size > 90, `${allKeys.size} distinct checks`);
    assert.ok(all.r.summary.score > 0 && all.r.summary.score <= 100);
    // a name that is private is refused by EVERY section, not only the first call
    for (const s of sections) {
        const o = run({ host: 'sneaky.example.com', section: s, dns: { 'sneaky.example.com': { A: ['10.0.0.5'] } }, net: site(cert()) });
        assert.equal(o.r.refused, 'not_public', s); assert.deepEqual(o.calls, [], s);
    }
    // ...and a name that turns private between the first call and a later section (rebinding) is refused at that section
    const later = run({ host: 'example.com', section: 'headers', dns: { 'example.com': { A: ['127.0.0.1'] } }, net: site(cert()) });
    assert.equal(later.r.refused, 'not_public'); assert.deepEqual(later.calls, []);
});

test('the score and the counts add up', () => {
    const s = JSON.parse(php('echo json_encode(dcSummary([["status" => "good"], ["status" => "good"], ["status" => "warn"], ["status" => "bad"], ["status" => "info"], ["status" => "missing"]]));'));
    assert.deepEqual(s, { good: 2, warn: 1, bad: 1, missing: 1, info: 1, score: 50 });   // (2 + 0.5) / 5
    assert.equal(JSON.parse(php('echo json_encode(dcSummary([])["score"]);')), 0);
});

// ---- the endpoint, progressive ----
let srv2;
test.before(async () => { srv2 = await startSite(); });
test.after(async () => { await srv2.stop(); });

test('endpoint: start gives a ticket; sections need it, the right host, CSRF; each section is capped at 2 calls per ticket', async () => {
    const c = await new Client(srv2).init();
    const host = 'no-such-host-vector-box-test.com';
    assert.equal((await c.post('/api/domain_check.php', { host }, { csrf: false })).status, 403);
    const start = await c.post('/api/domain_check.php', { host });
    assert.equal(start.status, 200, start.text);
    assert.equal(start.json.host, host); assert.match(start.json.token, /^[\w-]+\.[0-9a-f]{64}$/); assert.equal(start.json.sections.length, 11); assert.equal(start.json.expires_in, 180);
    const tk = start.json.token;
    // forged / tampered / unknown section / other host / no CSRF
    assert.equal((await c.post('/api/domain_check.php', { token: 'x'.repeat(30) + '.' + 'a'.repeat(64), section: 'files' })).status, 403);
    assert.equal((await c.post('/api/domain_check.php', { token: tk.slice(0, -1) + (tk.endsWith('0') ? '1' : '0'), section: 'files' })).json.code, 'forged');
    assert.equal((await c.post('/api/domain_check.php', { token: tk, section: 'passwd' })).status, 400);
    assert.equal((await c.post('/api/domain_check.php', { token: tk, section: 'files', host: 'other-host.com' })).json.code, 'wrong_host');
    assert.equal((await c.post('/api/domain_check.php', { token: tk, section: 'files' }, { csrf: false })).status, 403);
    // the cap: 2 per section, then 429 (another section is still allowed)
    const a = await c.post('/api/domain_check.php', { token: tk, section: 'files', host });
    assert.equal(a.status, 200, a.text); assert.equal(a.json.section, 'files'); assert.deepEqual(a.json.checks, []);
    assert.equal((await c.post('/api/domain_check.php', { token: tk, section: 'files' })).status, 200);
    const third = await c.post('/api/domain_check.php', { token: tk, section: 'files' });
    assert.equal(third.status, 429); assert.equal(third.json.code, 'RATE');
    assert.equal((await c.post('/api/domain_check.php', { token: tk, section: 'cert' })).status, 200);
    // a ticket made for one browser is useless in another (bound to the client address and the session secret): tampering is the same as forging
    const other = await new Client(srv2).init();
    assert.equal((await other.post('/api/domain_check.php', { token: tk, section: 'httpx' })).status, 200);   // same address here (127.0.0.1): allowed, the address check itself is unit-tested above
});

test('endpoint: only the start costs a rate-limit unit (6 per 2 minutes), sections do not', async () => {
    const c = await new Client(srv2).init();
    const s = await c.post('/api/domain_check.php', { host: 'another-no-such-host-vb.com' });
    assert.equal(s.status, 200, s.text);
    for (const sec of ['files', 'cert', 'httpx', 'tlsx', 'connection', 'headers']) assert.equal((await c.post('/api/domain_check.php', { token: s.json.token, section: sec })).status, 200, sec);
    // 2 starts so far on this site (one in the previous test, one here), so 4 more are allowed and the 7th is refused
    for (let i = 0; i < 4; i++) assert.equal((await c.post('/api/domain_check.php', { host: `nsh-${i}-vb.com` })).status, 200);
    assert.equal((await c.post('/api/domain_check.php', { host: 'nsh-x-vb.com' })).status, 429);
});

// ====================== the page script itself (public/js/strumenti/dominio.js) ======================
// It runs here in a tiny fake DOM with a fake fetch: the flow start -> sections -> render, and every failure path must show a message.
const vm = require('vm');
const fs2 = require('fs');
const JS_PATH = path.resolve(__dirname, '..', 'public', 'js', 'strumenti', 'dominio.js');

class FakeEl {
    constructor(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.value = ''; this.disabled = false; this._t = ''; }
    get textContent() { return this.children.length ? this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('') : this._t; }
    set textContent(v) { this._t = String(v); this.children = []; }
    append(...k) { this.children.push(...k); }
    replaceChildren(...k) { this.children = k; this._t = ''; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    async fire(t, ev = {}) { for (const f of this.listeners[t] || []) await f({ preventDefault() {}, ...ev }); }
    remove() {} select() {}
    find(pred, acc = []) { if (pred(this)) acc.push(this); for (const c of this.children) if (typeof c !== 'string') c.find(pred, acc); return acc; }
    byClass(c) { return this.find((e) => (e.attrs.class || '').split(' ').includes(c)); }
}
function loadPage(lang, fetchImpl, clip) {
    const root = new FakeEl('div');
    const document = { documentElement: { lang }, body: new FakeEl('body'), createElement: (t) => new FakeEl(t), getElementById: (id) => (id === 'tool-dominio' ? root : null), execCommand: () => false };
    const sandbox = { document, fetch: fetchImpl, navigator: { clipboard: clip }, console, setTimeout: () => 0, JSON, Object, Array, Date, Math, String, Number, Map, Promise, Error, RegExp };
    vm.runInNewContext(fs2.readFileSync(JS_PATH, 'utf8'), sandbox);
    const form = root.find((e) => e.tagName === 'form')[0], input = root.find((e) => e.tagName === 'input')[0], btn = root.find((e) => e.tagName === 'button')[0];
    const out = root.byClass('dom-out')[0];
    return { root, form, input, btn, out, submit: async (text) => { input.value = text; await form.fire('submit'); } };
}
const jres = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new Error('not json'); return body; } });
const SECS = ['dns', 'domain', 'email'];
function api(overrides = {}) {
    const calls = [];
    const f = async (url, init) => {
        const b = JSON.parse(init.body); calls.push(b);
        if (overrides.any) { const r = overrides.any(b, calls); if (r) return r; }
        if (b.token) return jres(200, { success: true, section: b.section, checks: [{ section: 'dns', key: 'address', status: 'good' }, { section: 'email', key: 'spf', status: 'bad', value: 'v=spf1 +all', reasons: ['plus_all'] }], extra: b.section === 'dns' ? { dns: { records: { A: ['93.184.216.34'] } } } : {} });
        return jres(200, { success: true, host: b.host, token: 'tok', expires_in: 180, sections: SECS });
    };
    f.calls = calls;
    return f;
}

test('page script: the whole flow in a fake DOM (start, one request per section, progress line, rows, score, copy button) in both languages', async () => {
    for (const lang of ['it', 'en']) {
        const copied = [];
        const f = api();
        const pg = loadPage(lang, f, { writeText: async (t) => { copied.push(t); } });
        await pg.submit(' https://Example.com/some/path?x=1 ');
        assert.equal(pg.input.value, 'example.com');                                    // a pasted URL is cut down to the host
        assert.deepEqual(f.calls.map((c) => c.section || 'start'), ['start', ...SECS]);   // ONE request per section after the start: the bug was "only the start"
        assert.ok(f.calls.slice(1).every((c) => c.token === 'tok' && c.host === 'example.com'));
        const txt = pg.out.textContent;
        assert.match(txt, lang === 'it' ? /DNS ✓ · Dominio ✓ · Email ✓/ : /DNS ✓ · Domain ✓ · Email ✓/);   // the progress line
        assert.match(txt, lang === 'it' ? /Punteggio \d+\/100 \([A-F]\)/ : /Score \d+\/100 \([A-F]\)/);
        assert.equal(pg.out.byClass('dom-row').length, 6);                               // 2 checks x 3 sections
        assert.ok(pg.out.byClass('dom-sec').length >= 2);
        assert.ok(pg.out.byClass('dom-sec').some((d) => 'open' in d.attrs));           // a section with a problem starts open
        assert.equal(pg.out.byClass('dom-err').length, 0);
        assert.equal(pg.btn.disabled, false);
        const copy = pg.out.byClass('dom-copy')[0]; assert.ok(copy);
        await copy.fire('click');
        assert.match(copied[0], /example\.com/); assert.match(copied[0], /\[(PROBLEMA|PROBLEM)\]/);
    }
});

test('page script: runFlow with a fake post gives the same model, in order, and calls update after every step', async () => {
    const { runFlow, counts } = require(JS_PATH);
    const seen = [];
    const post = async (b) => (b.token ? { ok: true, status: 200, j: { success: true, checks: [{ section: 'dns', key: 'address', status: 'good' }], extra: {} } } : { ok: true, status: 200, j: { success: true, host: 'x.com', token: 't', sections: ['dns', 'cert'] } });
    const st = await runFlow('x.com', post, (s) => seen.push(JSON.stringify(s.progress)));
    assert.equal(st.done, true); assert.equal(st.checks.length, 2); assert.deepEqual(st.progress, { dns: 'ok', cert: 'ok' }); assert.deepEqual(st.messages, []);
    assert.equal(seen[0], '{"dns":"wait","cert":"wait"}'); assert.ok(seen.includes('{"dns":"run","cert":"wait"}')); assert.ok(seen.length >= 6);
    assert.equal(counts(st.checks).score, 100);
});

test('page script: failures are always visible (start 429 / 400 / 500 / not JSON / network error / old server shape, a section 500 / 429 / network error, an expired ticket)', async () => {
    const msg = async (lang, f) => { const pg = loadPage(lang, f, {}); await pg.submit('example.com'); return { text: pg.out.textContent, errs: pg.out.byClass('dom-err').map((e) => e.textContent), pg }; };
    // the start
    let r = await msg('en', api({ any: (b) => (!b.token ? jres(429, { success: false, code: 'RATE' }) : null) })); assert.deepEqual(r.errs, ['Too many checks: try again in a few minutes.']);
    r = await msg('it', api({ any: (b) => (!b.token ? jres(429, { success: false, code: 'RATE' }) : null) })); assert.deepEqual(r.errs, ['Troppi controlli: riprova tra qualche minuto.']);
    r = await msg('en', api({ any: (b) => (!b.token ? jres(400, { success: false, code: 'bad_host' }) : null) })); assert.match(r.errs[0], /public domain name/);
    r = await msg('en', api({ any: (b) => (!b.token ? jres(400, { success: false, code: 'not_public' }) : null) })); assert.match(r.errs[0], /public address/);
    r = await msg('en', api({ any: (b) => (!b.token ? jres(500, undefined) : null) })); assert.match(r.errs[0], /did not work/);
    r = await msg('en', async () => { throw new Error('offline'); }); assert.match(r.errs[0], /did not work/);
    r = await msg('en', api({ any: (b) => (!b.token ? jres(200, { success: true, host: 'example.com' }) : null) })); assert.match(r.errs[0], /out of date, reload/);   // an answer in the old (single-call) shape is never silence
    r = await msg('it', api({ any: (b) => (!b.token ? jres(200, { success: true, host: 'example.com', checks: [] }) : null) })); assert.match(r.errs[0], /ricaricala/);
    assert.equal(r.pg.btn.disabled, false);
    // one section fails: a visible message with the part and the HTTP status, the others are still drawn
    const f1 = api({ any: (b) => (b.section === 'domain' ? jres(500, undefined) : null) });
    r = await msg('en', f1); assert.deepEqual(f1.calls.map((c) => c.section || 'start'), ['start', ...SECS]);
    assert.deepEqual(r.errs, ['Domain: this part failed (HTTP 500)']); assert.match(r.text, /DNS ✓ · Domain ✗ · Email ✓/); assert.equal(r.pg.out.byClass('dom-row').length, 4);
    r = await msg('it', api({ any: (b) => (b.section === 'email' ? jres(429, { success: false, code: 'RATE' }) : null) })); assert.match(r.errs[0], /Email: questa parte è già stata controllata \(HTTP 429\)/);
    r = await msg('en', api({ any: (b) => { if (b.section === 'dns') throw new Error('net'); return null; } })); assert.match(r.errs[0], /DNS: this part failed$/);
    // the ticket expires halfway: say so and stop asking
    const f2 = api({ any: (b) => (b.section === 'domain' ? jres(403, { success: false, code: 'expired' }) : null) });
    r = await msg('en', f2); assert.deepEqual(f2.calls.map((c) => c.section || 'start'), ['start', 'dns', 'domain']);
    assert.deepEqual(r.errs, ['The check timed out: start again.']); assert.equal(r.pg.btn.disabled, false);
    // a section answers 200 but without a checks list: also a message
    r = await msg('en', api({ any: (b) => (b.section === 'dns' ? jres(200, { success: true }) : null) })); assert.match(r.errs[0], /DNS: this part failed/);
});
