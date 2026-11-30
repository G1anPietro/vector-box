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
$seq = [];
$con = function ($ip, $h, $p, $t, $o = []) use ($in, &$calls, &$seq) {
    $calls[] = "$ip|$h|$p";
    $path = explode('?', $o['path'] ?? '/')[0];
    $key = isset($o['probe']) ? "$h:$p#" . $o['probe'] : "$h:$p" . ($path === '/' ? '' : $path);
    $v = $in['net'][$key] ?? ['error' => 'connect'];
    if (isset($v['seq'])) { $i = $seq[$key] ?? 0; $seq[$key] = $i + 1; $v = $v['seq'][min($i, count($v['seq']) - 1)]; }
    return $v;
};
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
