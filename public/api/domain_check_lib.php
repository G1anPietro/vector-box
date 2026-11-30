<?php
// public/api/domain_check_lib.php — logic of the "Domain check" tool: DNS records, TLS certificate and security headers of a public site.
// Self-contained (no helpers.php) so tests can call it with `php -r`. The server connects to hosts chosen by strangers, so the rules are:
//   1. dcValidHost(): a plain hostname only (no IP literals, ports, paths, local-ish names).
//   2. EVERY address the name resolves to must be public (dcIpPublic); one private answer refuses the whole name.
//   3. We connect to the validated IP (never re-resolve) and read only the status line + headers (16 KB cap), never a body.
//   4. Redirects (max 3) are re-validated hop by hop with the same rules.
// Injectable for tests: $resolver(host): ['A'=>[ip],'AAAA'=>[ip],'CNAME'=>[host],'MX'=>[['pri','target']],'NS'=>[host],'TXT'=>[str],'CAA'=>[['flags','tag','value']],'SOA'=>[..]]
//                       $connector(ip, host, port, timeout): ['cert'=>array|null,'status'=>int,'headers'=>[lowercase name=>value]] or ['error'=>'connect'].

const DC_BAD_TLDS = ['localhost', 'local', 'localdomain', 'internal', 'lan', 'home', 'corp', 'intranet', 'private', 'test', 'invalid', 'onion', 'arpa', 'example', 'wan', 'lcl', 'host', 'router'];
const DC_BLOCKED_CIDRS = [
    '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24',
    '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
    '::/128', '::1/128', '100::/64', '2001::/32', '2001:db8::/32', 'fc00::/7', 'fe80::/10', 'fec0::/10', 'ff00::/8',
];

/** The hostname lowercased, or null when it is anything but a plain public-looking domain name. */
function dcValidHost($h): ?string {
    if (!is_string($h)) return null;
    $h = strtolower($h);
    if (substr($h, -1) === '.') $h = substr($h, 0, -1);
    if ($h === '' || strlen($h) > 253) return null;
    $labels = explode('.', $h);
    if (count($labels) < 2) return null;
    foreach ($labels as $l) {
        if (!preg_match('/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\z/', $l)) return null;
    }
    $tld = end($labels);
    if (!preg_match('/^([a-z]{2,63}|xn--[a-z0-9-]{1,59})\z/', $tld)) return null;   // all-digit TLD = an IP in disguise (127.0.0.1, 0x7f.1)
    if (in_array($tld, DC_BAD_TLDS, true) || $h === 'home.arpa') return null;
    return $h;
}

function dcInCidr(string $bin, string $cidr): bool {
    [$net, $bits] = explode('/', $cidr);
    $nb = inet_pton($net);
    if (strlen($nb) !== strlen($bin)) return false;
    $bits = (int)$bits;
    $bytes = intdiv($bits, 8); $rest = $bits % 8;
    if ($bytes && substr($bin, 0, $bytes) !== substr($nb, 0, $bytes)) return false;
    return $rest === 0 || ((ord($bin[$bytes]) ^ ord($nb[$bytes])) >> (8 - $rest)) === 0;
}

/** True only for a globally routable address. IPv6 forms that carry an IPv4 (mapped, compatible, NAT64, 6to4) are judged by that IPv4. */
function dcIpPublic(string $ip): bool {
    if (!filter_var($ip, FILTER_VALIDATE_IP)) return false;
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return false;
    $bin = inet_pton($ip);
    if ($bin === false) return false;
    if (strlen($bin) === 16) {
        $zero10 = substr($bin, 0, 10) === str_repeat("\0", 10);
        if ($zero10 && substr($bin, 10, 2) === "\xff\xff") return dcIpPublic(inet_ntop(substr($bin, 12, 4)));   // ::ffff:a.b.c.d
        if ($zero10 && substr($bin, 10, 2) === "\0\0") return false;                                              // ::a.b.c.d compatible, :: and ::1
        if (substr($bin, 0, 12) === "\0\x64\xff\x9b" . str_repeat("\0", 8)) return dcIpPublic(inet_ntop(substr($bin, 12, 4)));   // 64:ff9b::/96
        if (substr($bin, 0, 2) === "\x20\x02") return dcIpPublic(inet_ntop(substr($bin, 2, 4)));                  // 6to4
    }
    foreach (DC_BLOCKED_CIDRS as $c) if (dcInCidr($bin, $c)) return false;
    return true;
}

/** The public addresses of a resolver answer (IPv4 first), or null if there are none or ANY is not public. */
function dcPublicIps(array $rec): ?array {
    $ips = array_merge(array_values($rec['A'] ?? []), array_values($rec['AAAA'] ?? []));
    if (!$ips) return null;
    foreach ($ips as $ip) if (!is_string($ip) || !dcIpPublic($ip)) return null;
    return $ips;
}

function dcDefaultResolver(string $host): array {
    $out = ['A' => [], 'AAAA' => [], 'CNAME' => [], 'MX' => [], 'NS' => [], 'TXT' => [], 'CAA' => [], 'SOA' => []];
    $types = ['A' => DNS_A, 'AAAA' => DNS_AAAA, 'CNAME' => DNS_CNAME, 'MX' => DNS_MX, 'NS' => DNS_NS, 'TXT' => DNS_TXT, 'SOA' => DNS_SOA];
    if (defined('DNS_CAA')) $types['CAA'] = constant('DNS_CAA');
    foreach ($types as $name => $const) {
        $rows = @dns_get_record($host, $const);
        if (!is_array($rows)) continue;
        foreach (array_slice($rows, 0, 25) as $r) {
            switch ($name) {
                case 'A': $out['A'][] = (string)($r['ip'] ?? ''); break;
                case 'AAAA': $out['AAAA'][] = (string)($r['ipv6'] ?? ''); break;
                case 'CNAME': case 'NS': $out[$name][] = (string)($r['target'] ?? ''); break;
                case 'MX': $out['MX'][] = ['pri' => (int)($r['pri'] ?? 0), 'target' => (string)($r['target'] ?? '')]; break;
                case 'TXT': $out['TXT'][] = (string)($r['txt'] ?? implode('', $r['entries'] ?? [])); break;
                case 'CAA': $out['CAA'][] = ['flags' => (int)($r['flags'] ?? 0), 'tag' => (string)($r['tag'] ?? ''), 'value' => (string)($r['value'] ?? '')]; break;
                case 'SOA': $out['SOA'][] = ['mname' => (string)($r['mname'] ?? ''), 'rname' => (string)($r['rname'] ?? ''), 'serial' => (int)($r['serial'] ?? 0)]; break;
            }
        }
    }
    return $out;
}

/** Real connection: TLS on 443 (verified first; if that fails, retried unverified just to read the certificate), plain on 80. HEAD only. */
function dcDefaultConnector(string $ip, string $host, int $port, float $timeout): array {
    $target = (strpos($ip, ':') !== false ? "[$ip]" : $ip) . ':' . $port;
    $tries = $port === 443 ? [true, false] : [false];
    foreach ($tries as $verify) {
        $ssl = ['verify_peer' => $verify, 'verify_peer_name' => $verify, 'peer_name' => $host, 'SNI_enabled' => true, 'SNI_server_name' => $host, 'capture_peer_cert' => true, 'allow_self_signed' => false];
        $ctx = stream_context_create(['ssl' => $ssl]);
        $fp = @stream_socket_client(($port === 443 ? 'ssl://' : 'tcp://') . $target, $en, $es, $timeout, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) continue;
        stream_set_timeout($fp, (int)max(1, ceil($timeout)));
        $cert = null;
        if ($port === 443) {
            $p = stream_context_get_params($fp);
            $x = $p['options']['ssl']['peer_certificate'] ?? null;
            if ($x) {
                $cert = dcCertInfo($x);
                $cert['trusted'] = $verify;
            }
        }
        @fwrite($fp, "HEAD / HTTP/1.1\r\nHost: $host\r\nUser-Agent: vector-box-domain-check/1.0 (+public tool)\r\nAccept: */*\r\nConnection: close\r\n\r\n");
        $buf = '';
        while (strlen($buf) < 16384 && strpos($buf, "\r\n\r\n") === false) {
            $chunk = @fread($fp, 2048);
            if ($chunk === false || $chunk === '') break;
            $buf .= $chunk;
        }
        fclose($fp);
        $parsed = dcParseHead($buf);
        if ($parsed) return ['cert' => $cert, 'status' => $parsed[0], 'headers' => $parsed[1]];
        if ($cert) return ['cert' => $cert, 'status' => 0, 'headers' => []];   // TLS worked, the web server said nothing useful
    }
    return ['error' => 'connect'];
}

/** [status, [lowercase name => value]] from the head of an HTTP response (the body, if any, is cut off), or null. */
function dcParseHead(string $raw): ?array {
    $head = explode("\r\n\r\n", substr($raw, 0, 16384), 2)[0];
    $lines = explode("\r\n", $head);
    if (!preg_match('#^HTTP/\d(?:\.\d)? (\d{3})#', $lines[0], $m)) return null;
    $h = [];
    foreach (array_slice($lines, 1) as $l) {
        $i = strpos($l, ':');
        if ($i === false || $i === 0) continue;
        $k = strtolower(trim(substr($l, 0, $i)));
        $v = trim(substr($l, $i + 1));
        $h[$k] = isset($h[$k]) ? $h[$k] . ', ' . $v : $v;
    }
    return [(int)$m[1], $h];
}

/** The readable parts of a certificate (OpenSSL\X509 object, resource or PEM string). */
function dcCertInfo($x): array {
    $p = @openssl_x509_parse($x) ?: [];
    $sans = [];
    foreach (explode(',', (string)($p['extensions']['subjectAltName'] ?? '')) as $s) {
        $s = trim($s);
        if (stripos($s, 'DNS:') === 0) $sans[] = strtolower(substr($s, 4));
    }
    $bits = null; $keyType = null;
    $pub = @openssl_pkey_get_public($x);
    if ($pub) {
        $d = openssl_pkey_get_details($pub);
        $bits = $d['bits'] ?? null;
        $keyType = [OPENSSL_KEYTYPE_RSA => 'RSA', OPENSSL_KEYTYPE_EC => 'EC'][$d['type'] ?? -1] ?? 'other';
    }
    return [
        'cn' => (string)($p['subject']['CN'] ?? ''), 'issuer' => (string)($p['issuer']['O'] ?? $p['issuer']['CN'] ?? ''),
        'not_before' => (int)($p['validFrom_time_t'] ?? 0), 'not_after' => (int)($p['validTo_time_t'] ?? 0),
        'sans' => array_slice($sans, 0, 50), 'sig' => (string)($p['signatureTypeSN'] ?? ''), 'key_type' => $keyType, 'key_bits' => $bits,
        'trusted' => null,
    ];
}

function dcNameMatches(string $host, string $pattern): bool {
    if ($pattern === $host) return true;
    if (strpos($pattern, '*.') !== 0) return false;
    $rest = substr($pattern, 2);
    $dot = strpos($host, '.');
    return $dot !== false && substr($host, $dot + 1) === $rest && substr_count($rest, '.') >= 1;
}

/** Adds status and the reasons to a certificate array. status: good | warn | bad. */
function dcGradeCert(array $c, string $host, int $now): array {
    $names = $c['sans'] ?: ($c['cn'] !== '' ? [strtolower($c['cn'])] : []);
    $match = false;
    foreach ($names as $n) if (dcNameMatches($host, $n)) { $match = true; break; }
    $days = $c['not_after'] ? (int)floor(($c['not_after'] - $now) / 86400) : null;
    $c['days_left'] = $days;
    $c['name_match'] = $match;
    $issues = [];
    if ($days === null || $days < 0) $issues['expired'] = 'bad';
    elseif ($days <= 21) $issues['expires_soon'] = 'warn';
    if ($c['not_before'] > $now) $issues['not_yet_valid'] = 'bad';
    if (!$match) $issues['name_mismatch'] = 'bad';
    if ($c['trusted'] === false && !isset($issues['expired']) && $match) $issues['untrusted'] = 'bad';
    if (preg_match('/md5|sha1/i', $c['sig'])) $issues['weak_signature'] = 'bad';
    if ($c['key_type'] === 'RSA' && $c['key_bits'] && $c['key_bits'] < 2048) $issues['weak_key'] = 'bad';
    $c['issues'] = $issues;
    $c['status'] = in_array('bad', $issues, true) ? 'bad' : ($issues ? 'warn' : 'good');
    return $c;
}

/**
 * Why a Content-Security-Policy leaves scripts weak (empty list = fine). Only the script policy counts (script-src, else default-src):
 * 'unsafe-inline' in style-src is very common and far less dangerous, so it is not a reason. 'unsafe-inline' is ignored by browsers
 * when a nonce, a hash or 'strict-dynamic' is present, so then it is not a reason either.
 * @return string[] 'unsafe-inline', 'unsafe-eval', '*', 'data:', 'http:', 'https:' or 'no_script_src'
 */
function dcCspWeakness(string $csp): array {
    $d = [];
    foreach (explode(';', $csp) as $part) {
        $t = preg_split('/\s+/', trim(strtolower($part)));
        if (!$t || $t[0] === '') continue;
        $name = array_shift($t);
        if (!isset($d[$name])) $d[$name] = $t;   // a repeated directive: the first one counts
    }
    $src = $d['script-src'] ?? $d['default-src'] ?? null;
    if ($src === null) return ['no_script_src'];
    $strict = false;
    foreach ($src as $x) if (str_starts_with($x, "'nonce-") || str_starts_with($x, "'sha") || $x === "'strict-dynamic'") $strict = true;
    $why = [];
    foreach ($src as $x) {
        if ($x === "'unsafe-inline'" && !$strict) $why[] = 'unsafe-inline';
        elseif ($x === "'unsafe-eval'") $why[] = 'unsafe-eval';
        elseif (in_array($x, ['*', 'data:', 'http:', 'https:'], true)) $why[] = $x;
    }
    return array_values(array_unique($why));
}

/** One entry per header: key, status (good | warn | missing | bad), value (cut). */
function dcGradeHeaders(array $h): array {
    $v = fn(string $k) => isset($h[$k]) ? (function_exists('mb_substr') ? mb_substr($h[$k], 0, 300) : substr($h[$k], 0, 300)) : null;
    $out = [];
    $add = function (string $key, string $status, ?string $val = null, array $extra = []) use (&$out) { $out[] = ['key' => $key, 'status' => $status, 'value' => $val] + $extra; };

    $s = $v('strict-transport-security');
    if ($s === null) $add('hsts', 'missing');
    else {
        $age = preg_match('/max-age\s*=\s*"?(\d+)/i', $s, $m) ? (int)$m[1] : 0;
        $add('hsts', $age >= 15552000 ? 'good' : 'warn', $s, ['max_age' => $age, 'subdomains' => (bool)preg_match('/includeSubDomains/i', $s)]);
    }
    $csp = $v('content-security-policy');
    if ($csp === null) $add('csp', 'missing');
    else { $why = dcCspWeakness($csp); $add('csp', $why ? 'warn' : 'good', $csp, ['reasons' => $why]); }
    $xfo = $v('x-frame-options');
    $fa = $csp !== null && stripos($csp, 'frame-ancestors') !== false;
    if ($xfo === null && !$fa) $add('xfo', 'missing');
    else $add('xfo', ($fa || preg_match('/^(deny|sameorigin)\b/i', $xfo)) ? 'good' : 'warn', $xfo ?? 'frame-ancestors');
    $x = $v('x-content-type-options');
    $add('xcto', $x === null ? 'missing' : (strtolower(trim(explode(',', $x)[0])) === 'nosniff' ? 'good' : 'warn'), $x);   // a header sent twice arrives as "nosniff, nosniff": browsers take the first value
    $r = $v('referrer-policy');
    $add('referrer', $r === null ? 'missing' : (preg_match('/unsafe-url/i', $r) ? 'warn' : 'good'), $r);
    $p = $v('permissions-policy') ?? $v('feature-policy');
    $add('permissions', $p === null ? 'missing' : 'good', $p);
    $o = $v('cross-origin-opener-policy');
    $add('coop', $o === null ? 'missing' : 'good', $o);
    $leak = [];
    if (isset($h['server']) && preg_match('/\d+\.\d+/', $h['server'])) $leak[] = 'server: ' . $v('server');
    foreach (['x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version'] as $k) if (isset($h[$k])) $leak[] = "$k: " . $v($k);
    $add('disclosure', $leak ? 'warn' : 'good', $leak ? implode('; ', $leak) : null);
    return $out;
}

function dcGradeDns(array $d, bool $isApex): array {
    $hasTxt = fn(string $p) => (bool)array_filter($d['TXT'], fn($t) => stripos($t, $p) === 0);
    $checks = [
        ['key' => 'address', 'status' => ($d['A'] || $d['AAAA']) ? 'good' : 'bad'],
        ['key' => 'ipv6', 'status' => $d['AAAA'] ? 'good' : 'warn'],
        ['key' => 'ns', 'status' => count($d['NS']) >= 2 ? 'good' : ($d['NS'] ? 'warn' : 'missing')],
        ['key' => 'caa', 'status' => $d['CAA'] ? 'good' : 'warn'],
    ];
    if ($d['MX'] || $hasTxt('v=spf1')) $checks[] = ['key' => 'spf', 'status' => $hasTxt('v=spf1') ? 'good' : 'missing'];
    return $checks;
}

/** Dates and time all in $now (unix) so tests are stable. Returns ['refused'=>code] or the full report. */
function dcCheck(string $input, ?callable $resolver = null, ?callable $connector = null, ?int $now = null): array {
    $resolver ??= 'dcDefaultResolver';
    $connector ??= 'dcDefaultConnector';
    $now ??= time();
    $start = microtime(true);
    $deadline = $start + 12;
    $host = dcValidHost($input);
    if ($host === null) return ['refused' => 'bad_host'];
    $dns = $resolver($host);
    $ips = dcPublicIps($dns);
    $hasAddr = ($dns['A'] ?? []) || ($dns['AAAA'] ?? []);
    if ($hasAddr && $ips === null) return ['refused' => 'not_public'];
    $dns += ['A' => [], 'AAAA' => [], 'CNAME' => [], 'MX' => [], 'NS' => [], 'TXT' => [], 'CAA' => [], 'SOA' => []];
    foreach (['MX', 'NS', 'CNAME'] as $t) $dns[$t] = array_slice($dns[$t], 0, 25);
    $rep = ['success' => true, 'host' => $host, 'dns' => ['records' => $dns, 'checks' => dcGradeDns($dns, true)], 'cert' => null, 'web' => null, 'http' => null];
    if (!$ips) return $rep;   // a name with no website (mail-only, parked): the DNS part is all there is

    // ---- HTTPS: certificate of the first hop, headers of the last ----
    $cur = $host; $curIps = $ips; $hops = []; $resp = null; $refused = null; $err = null; $cert = null;
    for ($i = 0; $i <= 3; $i++) {
        $left = $deadline - microtime(true);
        if ($left <= 0.5) { $err = 'timeout'; break; }
        $r = $connector($curIps[0], $cur, 443, min(5.0, $left));
        if (isset($r['error'])) { $err = $err ?? 'connect'; break; }
        if ($i === 0) $cert = $r['cert'] ?? null;
        $resp = $r; $err = null;
        $hops[] = ['host' => $cur, 'status' => (int)($r['status'] ?? 0)];
        $loc = $r['headers']['location'] ?? null;
        if ($i === 3 || !in_array((int)($r['status'] ?? 0), [301, 302, 303, 307, 308], true) || !is_string($loc) || $loc === '') break;
        $u = preg_match('#^[a-z][a-z0-9+.-]*:#i', $loc) ? parse_url($loc) : parse_url('https://' . $cur . '/' . ltrim($loc, '/'));
        $next = is_array($u) ? ($u['host'] ?? null) : null;
        if (!is_array($u) || isset($u['user']) || isset($u['pass']) || strtolower($u['scheme'] ?? '') !== 'https' || (isset($u['port']) && $u['port'] !== 443)) { $refused = 'bad_redirect'; break; }
        $next = $next === null ? null : dcValidHost($next);
        if ($next === null) { $refused = 'bad_redirect'; break; }
        $nrec = $next === $cur ? ['A' => $curIps, 'AAAA' => []] : $resolver($next);
        $nips = dcPublicIps($nrec);
        if ($nips === null) { $refused = 'not_public'; break; }
        $cur = $next; $curIps = $nips;
    }
    if ($cert) $rep['cert'] = dcGradeCert($cert, $host, $now);
    $rep['web'] = ['error' => $resp ? null : ($err ?? 'connect'), 'redirect_refused' => $refused, 'hops' => $hops, 'status_code' => $resp['status'] ?? null,
        'checks' => $resp ? dcGradeHeaders($resp['headers'] ?? []) : []];

    // ---- plain HTTP on port 80: does it send people to HTTPS? One HEAD, never followed ----
    if ($deadline - microtime(true) > 2) {
        $r = $connector($ips[0], $host, 80, min(4.0, $deadline - microtime(true)));
        if (isset($r['error'])) $rep['http'] = ['status' => 'unknown'];
        else {
            $st = (int)($r['status'] ?? 0); $loc = (string)($r['headers']['location'] ?? '');
            $rep['http'] = ['status' => (in_array($st, [301, 302, 307, 308], true) && stripos($loc, 'https://') === 0) ? 'good' : 'warn', 'code' => $st];
        }
    }
    return $rep;
}
