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

/** $only = the record types wanted (null = all). PTR is only asked for *.arpa names. A CNAME met on the way (e.g. under a TXT query) is kept too. */
function dcDefaultResolver(string $host, ?array $only = null): array {
    $out = ['A' => [], 'AAAA' => [], 'CNAME' => [], 'MX' => [], 'NS' => [], 'TXT' => [], 'CAA' => [], 'SOA' => [], 'PTR' => [], 'TTL' => null];
    $types = ['A' => DNS_A, 'AAAA' => DNS_AAAA, 'CNAME' => DNS_CNAME, 'MX' => DNS_MX, 'NS' => DNS_NS, 'TXT' => DNS_TXT, 'SOA' => DNS_SOA];
    if (defined('DNS_CAA')) $types['CAA'] = constant('DNS_CAA');
    if (substr($host, -5) === '.arpa') $types = ['PTR' => DNS_PTR];
    foreach ($types as $name => $const) {
        if ($only !== null && !in_array($name, $only, true)) continue;
        $rows = @dns_get_record($host, $const);
        if (!is_array($rows)) continue;
        foreach (array_slice($rows, 0, 25) as $r) {
            switch ($r['type'] ?? $name) {
                case 'A': $out['A'][] = (string)($r['ip'] ?? ''); if (isset($r['ttl'])) $out['TTL'] = min($out['TTL'] ?? PHP_INT_MAX, (int)$r['ttl']); break;
                case 'AAAA': $out['AAAA'][] = (string)($r['ipv6'] ?? ''); break;
                case 'CNAME': case 'NS': case 'PTR': $out[$r['type'] ?? $name][] = (string)($r['target'] ?? ''); break;
                case 'MX': $out['MX'][] = ['pri' => (int)($r['pri'] ?? 0), 'target' => (string)($r['target'] ?? '')]; break;
                case 'TXT': $out['TXT'][] = (string)($r['txt'] ?? implode('', $r['entries'] ?? [])); break;
                case 'CAA': $out['CAA'][] = ['flags' => (int)($r['flags'] ?? 0), 'tag' => (string)($r['tag'] ?? ''), 'value' => (string)($r['value'] ?? '')]; break;
                case 'SOA': $out['SOA'][] = ['mname' => (string)($r['mname'] ?? ''), 'rname' => (string)($r['rname'] ?? ''), 'serial' => (int)($r['serial'] ?? 0),
                    'refresh' => (int)($r['refresh'] ?? 0), 'retry' => (int)($r['retry'] ?? 0), 'expire' => (int)($r['expire'] ?? 0), 'minimum' => (int)($r['minimum-ttl'] ?? 0)]; break;
            }
        }
    }
    $out['CNAME'] = array_values(array_unique($out['CNAME']));
    return $out;
}

/**
 * Real connection to a VALIDATED ip. $opts: method (HEAD|GET), path, body_max (bytes of body to keep, 0 = none), accept, probe (tlsv1.0|tlsv1.1|tlsv1.2|tlsv1.3|alpn).
 * Port 443 = TLS (verified first; if that fails, retried unverified just to read the certificate), 80 = plain.
 * Returns cert, status, headers, cookies (each Set-Cookie line), tls {protocol,cipher,bits}, ms (time to the headers), body (only if body_max > 0).
 */
function dcDefaultConnector(string $ip, string $host, int $port, float $timeout, array $opts = []): array {
    if (isset($opts['probe'])) return dcProbe($ip, $host, (string)$opts['probe'], $timeout);
    $method = ($opts['method'] ?? 'HEAD') === 'GET' ? 'GET' : 'HEAD';
    $path = (string)($opts['path'] ?? '/');
    $bodyMax = max(0, min(262144, (int)($opts['body_max'] ?? 0)));
    $accept = preg_match('#^[\x21-\x7e ]{1,60}\z#', (string)($opts['accept'] ?? '*/*')) ? $opts['accept'] ?? '*/*' : '*/*';
    if (!preg_match('#^/[\x21-\x7e]*\z#', $path)) return ['error' => 'bad_path'];
    $target = (strpos($ip, ':') !== false ? "[$ip]" : $ip) . ':' . $port;
    $tries = $port === 443 ? [true, false] : [false];
    foreach ($tries as $verify) {
        $ssl = ['verify_peer' => $verify, 'verify_peer_name' => $verify, 'peer_name' => $host, 'SNI_enabled' => true, 'SNI_server_name' => $host, 'capture_peer_cert' => true, 'capture_peer_cert_chain' => true, 'allow_self_signed' => false];
        $ctx = stream_context_create(['ssl' => $ssl]);
        $t0 = microtime(true);
        $fp = @stream_socket_client(($port === 443 ? 'ssl://' : 'tcp://') . $target, $en, $es, $timeout, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) continue;
        stream_set_timeout($fp, (int)max(1, ceil($timeout)));
        $cert = null; $tls = null;
        if ($port === 443) {
            $p = stream_context_get_params($fp);
            $x = $p['options']['ssl']['peer_certificate'] ?? null;
            if ($x) {
                $cert = dcCertInfo($x);
                $cert['trusted'] = $verify;
                $chain = $p['options']['ssl']['peer_certificate_chain'] ?? [];
                $cert['chain_len'] = is_array($chain) ? count($chain) : 0;
                $cert['chain'] = [];
                foreach (array_slice(is_array($chain) ? $chain : [], 0, 8) as $cx) { $ci = dcCertInfo($cx); $cert['chain'][] = ['cn' => $ci['cn'], 'issuer' => $ci['issuer'], 'self_signed' => $ci['self_signed']]; }
            }
            $m = stream_get_meta_data($fp)['crypto'] ?? null;
            if (is_array($m)) $tls = ['protocol' => $m['protocol'] ?? null, 'cipher' => $m['cipher_name'] ?? null, 'bits' => $m['cipher_bits'] ?? null];
        }
        @fwrite($fp, "$method $path HTTP/1.1\r\nHost: $host\r\nUser-Agent: vector-box-domain-check/1.0 (+public tool)\r\nAccept: $accept\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n");
        $buf = '';
        $stop = microtime(true) + $timeout;
        $cap = 16384 + ($method === 'GET' ? $bodyMax : 0);
        $ms = null;
        while (strlen($buf) < $cap && microtime(true) < $stop) {
            $chunk = @fread($fp, 4096);
            if ($chunk === false || $chunk === '') break;
            if ($ms === null) $ms = (int)round((microtime(true) - $t0) * 1000);
            $buf .= $chunk;
            if ($method === 'HEAD' && strpos($buf, "\r\n\r\n") !== false) break;
        }
        fclose($fp);
        $parsed = dcParseHead($buf);
        if ($parsed) {
            $r = ['cert' => $cert, 'status' => $parsed[0], 'headers' => $parsed[1], 'cookies' => $parsed[2], 'tls' => $tls, 'ms' => $ms];
            if ($bodyMax > 0 && $method === 'GET') {
                $body = (string)substr($buf, (int)strpos($buf, "\r\n\r\n") + 4);
                if (stripos($parsed[1]['transfer-encoding'] ?? '', 'chunked') !== false) $body = dcDechunk($body);
                $r['body'] = substr($body, 0, $bodyMax);
            }
            return $r;
        }
        if ($cert) return ['cert' => $cert, 'status' => 0, 'headers' => [], 'cookies' => [], 'tls' => $tls, 'ms' => $ms];   // TLS worked, the web server said nothing useful
    }
    return ['error' => 'connect'];
}

function dcDechunk(string $b): string {
    $out = '';
    while (preg_match('/^([0-9a-f]{1,8})[^\r\n]*\r\n/i', $b, $m)) {
        $n = hexdec($m[1]);
        if ($n === 0) break;
        $out .= substr($b, strlen($m[0]), $n);
        $b = substr($b, strlen($m[0]) + $n + 2);
    }
    return $out;
}

/** One short TLS handshake (no request sent). Returns ['ok'=>bool, 'alpn'=>?string] or ['error'=>..]; 'local'=>true when this PHP/OpenSSL cannot even try that version. */
function dcProbe(string $ip, string $host, string $kind, float $timeout): array {
    $consts = ['tlsv1.0' => 'STREAM_CRYPTO_METHOD_TLSv1_0_CLIENT', 'tlsv1.1' => 'STREAM_CRYPTO_METHOD_TLSv1_1_CLIENT', 'tlsv1.2' => 'STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT', 'tlsv1.3' => 'STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT', 'alpn' => 'STREAM_CRYPTO_METHOD_TLS_CLIENT'];
    if (!isset($consts[$kind]) || !defined($consts[$kind])) return ['ok' => false, 'local' => true];
    $ssl = ['verify_peer' => false, 'verify_peer_name' => false, 'peer_name' => $host, 'SNI_enabled' => true, 'SNI_server_name' => $host];
    if ($kind === 'tlsv1.0' || $kind === 'tlsv1.1') $ssl['ciphers'] = 'DEFAULT:@SECLEVEL=0';
    if ($kind === 'alpn') $ssl['alpn_protocols'] = 'h2,http/1.1';
    $fp = @stream_socket_client('tcp://' . (strpos($ip, ':') !== false ? "[$ip]" : $ip) . ':443', $en, $es, $timeout, STREAM_CLIENT_CONNECT, stream_context_create(['ssl' => $ssl]));
    if (!$fp) return ['error' => 'connect'];
    stream_set_timeout($fp, (int)max(1, ceil($timeout)));
    error_clear_last();
    $ok = @stream_socket_enable_crypto($fp, true, constant($consts[$kind]));
    $err = (string)(error_get_last()['message'] ?? '');
    $m = $ok ? (stream_get_meta_data($fp)['crypto'] ?? []) : [];
    fclose($fp);
    if ($ok) return ['ok' => true, 'alpn' => $m['alpn_protocol'] ?? null];
    // an error that is about OUR side (no such protocol compiled in) is not the server refusing
    return ['ok' => false, 'local' => (bool)preg_match('/no protocols available|unsupported protocol|no ciphers available|inappropriate fallback|unknown protocol/i', $err)];
}

/**
 * GET a small https document (policy, JSON), following up to 3 redirects. EVERY hop is validated like the main check: https only, no userinfo,
 * port 443, a plain public hostname whose addresses are ALL public. Returns [status, headers, body, host] or ['error' => bad_url|not_public|connect|timeout|too_many_redirects].
 */
function dcHttpGet(string $url, callable $resolver, callable $connector, float $deadline, int $maxBody, string $accept = '*/*'): array {
    for ($i = 0; $i <= 3; $i++) {
        $u = parse_url($url);
        if (!is_array($u) || strtolower($u['scheme'] ?? '') !== 'https' || isset($u['user']) || isset($u['pass']) || (isset($u['port']) && $u['port'] !== 443)) return ['error' => 'bad_url'];
        $host = dcValidHost($u['host'] ?? null);
        $path = ($u['path'] ?? '/') . (isset($u['query']) ? '?' . $u['query'] : '');
        if ($host === null || !preg_match('#^/[\x21-\x7e]*\z#', $path)) return ['error' => 'bad_url'];
        $ips = dcPublicIps($resolver($host, ['A', 'AAAA']));
        if ($ips === null) return ['error' => 'not_public'];
        $left = $deadline - microtime(true);
        if ($left <= 0.5) return ['error' => 'timeout'];
        $r = $connector($ips[0], $host, 443, min(4.0, $left), ['method' => 'GET', 'path' => $path, 'body_max' => $maxBody, 'accept' => $accept]);
        if (isset($r['error'])) return ['error' => 'connect'];
        $st = (int)($r['status'] ?? 0); $loc = $r['headers']['location'] ?? null;
        if (in_array($st, [301, 302, 303, 307, 308], true) && is_string($loc) && $loc !== '') {
            $url = preg_match('#^[a-z][a-z0-9+.-]*:#i', $loc) ? $loc : (($loc[0] ?? '') === '/' ? 'https://' . $host . $loc : '');
            continue;
        }
        return ['status' => $st, 'headers' => $r['headers'] ?? [], 'body' => (string)($r['body'] ?? ''), 'host' => $host];
    }
    return ['error' => 'too_many_redirects'];
}

/** [status, [lowercase name => value], [each Set-Cookie line]] from the head of an HTTP response (the body, if any, is cut off), or null. */
function dcParseHead(string $raw): ?array {
    $head = explode("\r\n\r\n", substr($raw, 0, 16384), 2)[0];
    $lines = explode("\r\n", $head);
    if (!preg_match('#^HTTP/\d(?:\.\d)? (\d{3})#', $lines[0], $m)) return null;
    $h = []; $cookies = [];
    foreach (array_slice($lines, 1) as $l) {
        $i = strpos($l, ':');
        if ($i === false || $i === 0) continue;
        $k = strtolower(trim(substr($l, 0, $i)));
        $v = trim(substr($l, $i + 1));
        if ($k === 'set-cookie') $cookies[] = $v;
        $h[$k] = isset($h[$k]) ? $h[$k] . ', ' . $v : $v;
    }
    return [(int)$m[1], $h, array_slice($cookies, 0, 20)];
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
        'trusted' => null, 'self_signed' => ($p['subject'] ?? 1) === ($p['issuer'] ?? 2),
        'sct' => isset($p['extensions']['ct_precert_scts']), 'must_staple' => isset($p['extensions']['tlsfeature']),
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

// ====================== the flat list of checks ======================
// Every check is ['section'=>..., 'key'=>stable word, 'status'=>good|warn|bad|missing|info, 'value'=>?string, 'reasons'=>[codes]?]. Sections: dns, domain, email, cert, connection, headers, files.
// Each optional group runs "soft": a failure or a refusal marks that one check info, a near deadline skips the rest and says so.

function dcCk(string $key, string $status, ?string $value = null, array $reasons = []): array {
    $c = ['key' => $key, 'status' => $status, 'value' => $value];
    if ($reasons) $c['reasons'] = array_values($reasons);
    return $c;
}
function dcCut(string $s, int $n = 300): string { return function_exists('mb_substr') ? mb_substr($s, 0, $n) : substr($s, 0, $n); }

// ---- DNS ----
function dcDnsChecks(array $d, callable $resolver): array {
    $o = [];
    $o[] = dcCk('address', ($d['A'] || $d['AAAA']) ? 'good' : 'bad');
    $o[] = dcCk('ipv6', $d['AAAA'] ? 'good' : 'warn');
    if (!$d['NS']) $o[] = dcCk('ns', 'missing');
    elseif (count($d['NS']) < 2) $o[] = dcCk('ns', 'warn', null, ['one_ns']);
    else {
        $nets = [];
        foreach (array_slice($d['NS'], 0, 4) as $n) {
            $ip = ($resolver(rtrim($n, '.'), ['A'])['A'] ?? [])[0] ?? null;
            if ($ip) $nets[] = implode('.', array_slice(explode('.', $ip), 0, 3));
        }
        $o[] = (count($nets) >= 2 && count(array_unique($nets)) < 2) ? dcCk('ns', 'warn', implode(', ', array_slice($d['NS'], 0, 4)), ['same_network']) : dcCk('ns', 'good', implode(', ', array_slice($d['NS'], 0, 4)));
    }
    if (!$d['CAA']) $o[] = dcCk('caa', 'warn');
    else {
        $cas = []; $iodef = false;
        foreach ($d['CAA'] as $r) { if (in_array($r['tag'], ['issue', 'issuewild'], true)) $cas[] = trim($r['value'], '; "'); if ($r['tag'] === 'iodef') $iodef = true; }
        $o[] = dcCk('caa', 'good', implode(', ', array_unique($cas)) ?: null, $iodef ? ['iodef'] : []);
    }
    if ($s = ($d['SOA'][0] ?? null)) {
        $why = [];
        if ($s['refresh'] && ($s['refresh'] < 600 || $s['refresh'] > 172800)) $why[] = 'refresh_odd';
        if ($s['retry'] && ($s['retry'] < 60 || $s['retry'] > 86400)) $why[] = 'retry_odd';
        if ($s['expire'] && $s['expire'] < 604800) $why[] = 'expire_odd';
        $o[] = dcCk('soa', $why ? 'warn' : 'good', 'serial ' . $s['serial'] . ', refresh ' . $s['refresh'] . ', retry ' . $s['retry'] . ', expire ' . $s['expire'], $why);
    }
    if (isset($d['TTL']) && $d['TTL'] !== null) $o[] = dcCk('ttl', 'info', (string)$d['TTL'], $d['TTL'] < 60 ? ['ttl_low'] : ($d['TTL'] > 86400 ? ['ttl_high'] : []));
    return $o;
}

/** DNSSEC through Cloudflare's DNS-over-HTTPS (fixed host, but it still goes through the same validated fetch). */
function dcDnssec(string $host, callable $resolver, callable $connector, float $deadline): array {
    $q = function (string $type) use ($host, $resolver, $connector, $deadline) {
        $r = dcHttpGet('https://cloudflare-dns.com/dns-query?name=' . rawurlencode($host) . '&type=' . $type . '&do=1', $resolver, $connector, $deadline, 262144, 'application/dns-json');
        $j = isset($r['error']) || ($r['status'] ?? 0) !== 200 ? null : json_decode($r['body'], true);
        return is_array($j) ? $j : null;
    };
    $a = $q('A');
    if ($a === null) return [dcCk('dnssec', 'info', null, ['unchecked'])];
    if (!empty($a['AD'])) return [dcCk('dnssec', 'good')];
    $ds = $q('DS');
    if ($ds === null) return [dcCk('dnssec', 'info', null, ['unchecked'])];
    foreach ($ds['Answer'] ?? [] as $x) if (($x['type'] ?? 0) === 43) return [dcCk('dnssec', 'bad', null, ['ds_not_validated'])];
    return [dcCk('dnssec', 'warn', null, ['unsigned'])];
}

// ---- email ----
function dcSpfOf(array $txts): array { return array_values(array_filter($txts, fn($t) => (bool)preg_match('/^v=spf1(\s|$)/i', trim($t)))); }

/** DNS-lookup terms of an SPF record, counting through include/redirect (max 10 fetches, depth 5). */
function dcSpfCount(string $rec, callable $resolver, int &$fetches, int $depth = 0): int {
    $n = 0;
    foreach (preg_split('/\s+/', trim($rec)) as $t) {
        $dom = null;
        if (preg_match('/^[+\-~?]?(?:a|mx|ptr|exists)(?:[:\/].*)?$/i', $t)) $n++;
        elseif (preg_match('/^[+\-~?]?include:(.+)$/i', $t, $m)) { $n++; $dom = $m[1]; }
        elseif (preg_match('/^redirect=(.+)$/i', $t, $m)) { $n++; $dom = $m[1]; }
        if ($dom !== null && $depth < 5 && $fetches < 10 && preg_match('/^[a-z0-9.-]{1,253}\z/i', $dom)) {
            $fetches++;
            $sub = dcSpfOf($resolver($dom, ['TXT'])['TXT'] ?? [])[0] ?? null;
            if ($sub !== null) $n += dcSpfCount($sub, $resolver, $fetches, $depth + 1);
        }
    }
    return $n;
}

function dcDkimCheck(string $host, callable $resolver, float $deadline): array {
    $found = []; $weak = [];
    foreach (['default', 'google', 'selector1', 'selector2', 'k1', 'k2', 'mail', 'dkim', 's1', 's2', 'smtp', 'mandrill', 'cf2024-1', 'resend', 'scph0123', 'mxvault', 'zoho', 'protonmail', 'everlytickey1', 'mailjet'] as $sel) {
        if (microtime(true) > $deadline - 3) break;
        $r = $resolver($sel . '._domainkey.' . $host, ['TXT']);
        foreach ($r['TXT'] ?? [] as $t) {
            if (preg_match('/v=DKIM1/i', $t) || preg_match('/\bp=[A-Za-z0-9+\/]/', $t)) {
                $found[] = $sel;
                $len = preg_match('/\bp=([A-Za-z0-9+\/=\s]*)/', $t, $m) ? strlen((string)base64_decode(preg_replace('/\s+/', '', $m[1]))) : 0;
                if ($len > 0 && $len < 200 && stripos($t, 'k=ed25519') === false) $weak[] = $sel;
                break;
            }
        }
        if (!in_array($sel, $found, true) && ($r['CNAME'] ?? [])) $found[] = $sel;   // a selector delegated by CNAME (Microsoft 365, many senders)
    }
    if (!$found) return dcCk('dkim', 'info', null, ['no_selector']);
    return dcCk('dkim', $weak ? 'warn' : 'good', implode(', ', $found), $weak ? ['weak_key'] : []);
}

/** DNS-based mail checks. $mailRelevant: the domain has MX or SPF, so a missing record counts as a gap and not as "does not do mail". */
function dcEmailChecks(string $host, array $dns, callable $resolver, callable $connector, float $deadline): array {
    $o = [];
    $txt = $dns['TXT'] ?? [];
    $spf = dcSpfOf($txt);
    $mx = $dns['MX'] ?? [];
    $relevant = $mx || $spf;
    $miss = $relevant ? 'missing' : 'info';
    if (!$spf) $o[] = dcCk('spf', $miss);
    else {
        $rec = $spf[0]; $why = []; $st = 'good';
        if (count($spf) > 1) { $st = 'bad'; $why[] = 'multiple'; }
        if (preg_match('/\s([+\-~?]?)all\s*$/i', ' ' . $rec, $m)) {
            if ($m[1] === '' || $m[1] === '+') { $st = 'bad'; $why[] = 'plus_all'; }
            elseif ($m[1] === '?') { if ($st === 'good') $st = 'warn'; $why[] = 'neutral_all'; }
            elseif ($m[1] === '~') $why[] = 'softfail';
        } elseif (!preg_match('/redirect=/i', $rec)) { if ($st === 'good') $st = 'warn'; $why[] = 'no_all'; }
        $o[] = dcCk('spf', $st, dcCut($rec), $why);
        $f = 0; $n = dcSpfCount($rec, $resolver, $f);
        $w2 = []; $st2 = 'good';
        if ($n > 10) { $st2 = 'bad'; $w2[] = 'too_many_lookups'; }
        if (preg_match('/(^|\s)[+\-~?]?ptr(\s|:|$)/i', $rec)) { if ($st2 === 'good') $st2 = 'warn'; $w2[] = 'ptr'; }
        $o[] = dcCk('spf_lookups', $st2, (string)$n, $w2);
    }
    $dm = array_values(array_filter($resolver('_dmarc.' . $host, ['TXT'])['TXT'] ?? [], fn($t) => (bool)preg_match('/^v=DMARC1\s*;?/i', trim($t))));
    if (!$dm) $o[] = dcCk('dmarc', $miss);
    else {
        $tags = [];
        foreach (explode(';', $dm[0]) as $p) { $kv = explode('=', trim($p), 2); if (count($kv) === 2) $tags[strtolower(trim($kv[0]))] = trim($kv[1]); }
        $p = strtolower($tags['p'] ?? ''); $why = [];
        if (in_array($p, ['reject', 'quarantine'], true)) $st = 'good';
        elseif ($p === 'none') { $st = 'warn'; $why[] = 'p_none'; }
        else { $st = 'bad'; $why[] = 'no_policy'; }
        if (isset($tags['sp']) && strtolower($tags['sp']) === 'none' && $st === 'good') { $st = 'warn'; $why[] = 'sp_none'; }
        $o[] = dcCk('dmarc', $st, dcCut($dm[0]), $why);
        if (isset($tags['pct']) && (int)$tags['pct'] < 100) $o[] = dcCk('dmarc_pct', 'warn', $tags['pct']);
        $o[] = dcCk('dmarc_rua', !empty($tags['rua']) ? 'good' : 'info', $tags['rua'] ?? null);
    }
    $o[] = dcDkimCheck($host, $resolver, $deadline);
    // MTA-STS: the record, then the policy file through the validated fetch
    $sts = array_filter($resolver('_mta-sts.' . $host, ['TXT'])['TXT'] ?? [], fn($t) => (bool)preg_match('/^v=STSv1/i', trim($t)));
    if (!$sts) $o[] = dcCk('mtasts', 'info');
    else {
        $o[] = dcCk('mtasts', 'good');
        $r = dcHttpGet('https://mta-sts.' . $host . '/.well-known/mta-sts.txt', $resolver, $connector, $deadline, 65536, 'text/plain');
        if (isset($r['error'])) $o[] = dcCk('mtasts_policy', 'info', null, ['unchecked_' . $r['error']]);
        elseif ($r['status'] !== 200) $o[] = dcCk('mtasts_policy', 'warn', (string)$r['status'], ['policy_http']);
        else {
            $mode = preg_match('/^mode:\s*(\w+)/mi', $r['body'], $m) ? strtolower($m[1]) : '';
            $o[] = dcCk('mtasts_policy', $mode === 'enforce' ? 'good' : ($mode === 'testing' ? 'warn' : 'bad'), $mode ?: null, $mode === 'enforce' ? [] : [$mode === 'testing' ? 'testing' : 'bad_mode']);
        }
    }
    $o[] = dcCk('tlsrpt', array_filter($resolver('_smtp._tls.' . $host, ['TXT'])['TXT'] ?? [], fn($t) => (bool)preg_match('/^v=TLSRPTv1/i', trim($t))) ? 'good' : 'info');
    $bimi = array_filter($resolver('default._bimi.' . $host, ['TXT'])['TXT'] ?? [], fn($t) => (bool)preg_match('/^v=BIMI1/i', trim($t)));
    $o[] = dcCk('bimi', 'info', $bimi ? dcCut(reset($bimi)) : null, $bimi ? ['present'] : []);
    // MX sanity + reverse DNS of the first MX addresses (only DNS questions, no connection)
    $targets = array_values(array_filter($mx, fn($m) => true));
    if (!$targets) $o[] = dcCk('mx', 'info', null, ['no_mx']);
    elseif (count($targets) === 1 && in_array(trim($targets[0]['target'], '.'), ['', '0'], true)) $o[] = dcCk('mx', 'info', null, ['null_mx']);
    else {
        $why = []; $ips = [];
        foreach (array_slice($targets, 0, 5) as $m) {
            $t = rtrim($m['target'], '.');
            $r = $resolver($t, ['A', 'AAAA', 'CNAME']);
            if (!empty($r['CNAME'])) $why['cname'] = 'cname';
            if (!($r['A'] ?? []) && !($r['AAAA'] ?? [])) $why['no_address'] = 'no_address';
            else foreach (array_merge($r['A'] ?? [], $r['AAAA'] ?? []) as $ip) { if (dcIpPublic($ip)) $ips[] = $ip; else $why['non_public'] = 'non_public'; }
        }
        if (count($targets) === 1) $why['single_mx'] = 'single_mx';
        $bad = isset($why['cname']) || isset($why['no_address']) || isset($why['non_public']);
        $o[] = dcCk('mx', $bad ? 'bad' : ($why ? 'warn' : 'good'), implode(', ', array_map(fn($m) => $m['target'], array_slice($targets, 0, 5))), array_values($why));
        $bad = []; $n = 0;
        foreach (array_slice(array_values(array_unique($ips)), 0, 2) as $ip) {
            if (microtime(true) > $deadline - 3) break;
            $n++;
            if (!($resolver(dcArpa($ip), ['PTR'])['PTR'] ?? [])) $bad[] = $ip;
        }
        if ($n) $o[] = dcCk('rdns', $bad ? 'warn' : 'good', $bad ? implode(', ', $bad) : null, $bad ? ['no_ptr'] : []);
    }
    return $o;
}

function dcArpa(string $ip): string {
    $b = inet_pton($ip);
    if (strlen($b) === 4) return implode('.', array_reverse(explode('.', $ip))) . '.in-addr.arpa';
    return implode('.', array_reverse(str_split(bin2hex($b)))) . '.ip6.arpa';
}

// ---- registration (RDAP): dates, registrar and status flags only. No registrant data is ever read or returned. ----
function dcRdapChecks(string $host, callable $resolver, callable $connector, float $deadline, int $now): array {
    $labels = explode('.', $host);
    $j = null;
    for ($i = 0; $i < 3 && count($labels) - $i >= 2; $i++) {
        $name = implode('.', array_slice($labels, $i));
        $r = dcHttpGet('https://rdap.org/domain/' . $name, $resolver, $connector, $deadline, 262144, 'application/rdap+json');
        if (isset($r['error'])) return [dcCk('rdap', 'info', null, ['unchecked_' . $r['error']])];
        if ($r['status'] === 200 && is_array($d = json_decode($r['body'], true))) { $j = $d; break; }
        if ($r['status'] !== 404) return [dcCk('rdap', 'info', null, ['unchecked'])];
    }
    if ($j === null) return [dcCk('rdap', 'info', null, ['unchecked'])];
    $ev = [];
    foreach ($j['events'] ?? [] as $e) if (isset($e['eventAction'], $e['eventDate']) && is_string($e['eventDate'])) $ev[$e['eventAction']] = strtotime($e['eventDate']) ?: null;
    $o = [];
    if (!empty($ev['expiration'])) {
        $days = (int)floor(($ev['expiration'] - $now) / 86400);
        $o[] = dcCk('reg_expiry', $days < 0 ? 'bad' : ($days <= 30 ? 'warn' : 'good'), (string)$days, [$days < 0 ? 'expired' : ($days <= 30 ? 'expires_soon' : 'ok')]);
    } else $o[] = dcCk('reg_expiry', 'info', null, ['unchecked']);
    $reg = null;
    foreach ($j['entities'] ?? [] as $en) {
        if (!in_array('registrar', $en['roles'] ?? [], true)) continue;
        foreach ($en['vcardArray'][1] ?? [] as $f) if (($f[0] ?? '') === 'fn' && is_string($f[3] ?? null)) $reg = dcCut($f[3], 100);
    }
    $o[] = dcCk('reg_registrar', 'info', $reg);
    $st = array_map('strtolower', array_filter($j['status'] ?? [], 'is_string'));
    $lock = (bool)array_filter($st, fn($s) => str_contains($s, 'transfer prohibited') || str_contains($s, 'transferprohibited'));
    $danger = (bool)array_filter($st, fn($s) => str_contains($s, 'pending delete') || str_contains($s, 'redemption'));
    $o[] = dcCk('reg_status', $danger ? 'bad' : ($lock ? 'good' : 'warn'), implode(', ', array_slice($st, 0, 6)), $danger ? ['pending_delete'] : ($lock ? [] : ['no_lock']));
    if (!empty($ev['registration'])) { $age = (int)floor(($now - $ev['registration']) / 86400); $o[] = dcCk('reg_age', 'info', (string)$age, $age < 30 ? ['young'] : []); }
    return $o;
}

// ---- certificate ----
function dcCertChecks(array $c, ?string $other, int $now): array {
    $o = []; $days = $c['days_left'];
    if (isset($c['issues']['expired'])) $o[] = dcCk('cert_expiry', 'bad', (string)$days, ['expired']);
    elseif (isset($c['issues']['not_yet_valid'])) $o[] = dcCk('cert_expiry', 'bad', (string)$days, ['not_yet_valid']);
    elseif (isset($c['issues']['expires_soon'])) $o[] = dcCk('cert_expiry', 'warn', (string)$days, ['expires_soon']);
    else $o[] = dcCk('cert_expiry', 'good', (string)$days);
    if ($c['trusted'] !== null) $o[] = dcCk('cert_trust', $c['trusted'] ? 'good' : 'bad', null, $c['trusted'] ? [] : ['untrusted']);
    $o[] = dcCk('cert_name', $c['name_match'] ? 'good' : 'bad', implode(', ', array_slice($c['sans'] ?: [$c['cn']], 0, 8)), $c['name_match'] ? [] : ['name_mismatch']);
    if ($other !== null) {
        $names = $c['sans'] ?: [strtolower($c['cn'])]; $cov = false;
        foreach ($names as $n) if (dcNameMatches($other, $n)) { $cov = true; break; }
        $o[] = dcCk('cert_www', $cov ? 'good' : 'warn', $other, $cov ? [] : ['not_covered']);
    }
    if (($c['chain_len'] ?? 0) > 0) {
        $one = $c['chain_len'] === 1 && empty($c['self_signed']);
        $o[] = $one ? dcCk('cert_chain', $c['trusted'] === false ? 'bad' : 'warn', '1', ['no_intermediate']) : dcCk('cert_chain', 'good', (string)$c['chain_len']);
    }
    $vd = $c['validity_days'];
    $o[] = dcCk('cert_validity', $vd > 398 ? 'warn' : 'good', (string)$vd, $vd > 398 ? ['too_long'] : []);
    $kb = (int)$c['key_bits'];
    $weak = $c['key_type'] === 'RSA' ? $kb < 2048 : ($c['key_type'] === 'EC' ? $kb < 224 : false);
    $o[] = dcCk('cert_key', $weak ? 'bad' : 'good', trim(($c['key_type'] ?? '') . ' ' . ($kb ?: '')), $weak ? ['weak_key'] : []);
    $o[] = dcCk('cert_sig', isset($c['issues']['weak_signature']) ? 'bad' : 'good', $c['sig'], isset($c['issues']['weak_signature']) ? ['weak_signature'] : []);
    $o[] = dcCk('cert_issuer', 'info', $c['issuer']);
    foreach ($c['sans'] ?? [] as $n) if (strpos($n, '*.') === 0) { $o[] = dcCk('cert_wildcard', 'info', $n); break; }
    $o[] = dcCk('cert_sct', !empty($c['sct']) ? 'good' : 'info');
    if (!empty($c['must_staple'])) $o[] = dcCk('cert_mustaple', 'info');
    return $o;
}

// ---- headers: the ones added after the first version ----
function dcGradeHeadersExtra(array $h, array $cookies): array {
    $o = [];
    $o[] = dcCk('corp', isset($h['cross-origin-resource-policy']) ? 'good' : 'info', isset($h['cross-origin-resource-policy']) ? dcCut($h['cross-origin-resource-policy'], 100) : null);
    $o[] = dcCk('coep', isset($h['cross-origin-embedder-policy']) ? 'good' : 'info', isset($h['cross-origin-embedder-policy']) ? dcCut($h['cross-origin-embedder-policy'], 100) : null);
    if (isset($h['content-security-policy'])) {
        $d = [];
        foreach (explode(';', strtolower($h['content-security-policy'])) as $p) { $t = preg_split('/\s+/', trim($p)); if ($t && $t[0] !== '') $d[$t[0]] = true; }
        $miss = [];
        foreach (['object-src' => 'no_object_src', 'base-uri' => 'no_base_uri', 'frame-ancestors' => 'no_frame_ancestors'] as $dir => $code) if (!isset($d[$dir])) $miss[] = $code;
        $o[] = dcCk('csp_extra', $miss ? 'info' : 'good', isset($d['report-uri']) || isset($d['report-to']) ? 'report' : null, $miss);
    }
    if ($cookies) {
        $why = [];
        foreach (array_slice($cookies, 0, 10) as $c) {
            $name = trim(explode('=', $c, 2)[0]);
            if (!preg_match('/;\s*secure\b/i', $c)) $why[] = 'no_secure:' . dcCut($name, 40);
            if (!preg_match('/;\s*httponly\b/i', $c)) $why[] = 'no_httponly:' . dcCut($name, 40);
            if (!preg_match('/;\s*samesite\s*=/i', $c)) $why[] = 'no_samesite:' . dcCut($name, 40);
        }
        $o[] = dcCk('cookies', $why ? 'warn' : 'good', (string)count($cookies), $why);
    }
    $o[] = dcCk('cache', 'info', isset($h['cache-control']) ? dcCut($h['cache-control'], 120) : null);
    if (isset($h['x-xss-protection'])) $o[] = dcCk('xxss', 'info', dcCut($h['x-xss-protection'], 60), ['deprecated']);
    $old = array_values(array_filter(['expect-ct', 'public-key-pins', 'public-key-pins-report-only'], fn($k) => isset($h[$k])));
    if ($old) $o[] = dcCk('obsolete', 'info', implode(', ', $old), ['obsolete']);
    return $o;
}

// ---- connection ----
function dcConnectionChecks(?array $first, array $h, ?int $ms, int $hops): array {
    $o = [];
    if ($first && !empty($first['protocol'])) {
        $p = (string)$first['protocol'];
        $o[] = dcCk('tls_version', in_array($p, ['TLSv1.3', 'TLSv1.2'], true) ? 'good' : 'bad', $p, in_array($p, ['TLSv1.3', 'TLSv1.2'], true) ? [] : ['old_tls']);
        $c = (string)($first['cipher'] ?? '');
        $o[] = dcCk('cipher', preg_match('/RC4|3DES|DES-CBC|NULL|MD5|EXPORT|anon/i', $c) ? 'bad' : 'good', trim($c . ' ' . ($first['bits'] ?? '')), preg_match('/RC4|3DES|DES-CBC|NULL|MD5|EXPORT|anon/i', $c) ? ['weak_cipher'] : []);
    }
    $alt = $h['alt-svc'] ?? '';
    $o[] = dcCk('http3', preg_match('/\bh3(-\d+)?=/', $alt) ? 'good' : 'info', $alt !== '' ? dcCut($alt, 120) : null);
    if ($ms !== null) $o[] = dcCk('response_time', $ms < 1500 ? 'info' : 'warn', (string)$ms, $ms < 1500 ? [] : ['slow']);
    $o[] = dcCk('redirect_hops', $hops >= 3 ? 'warn' : 'info', (string)$hops, $hops >= 3 ? ['many_hops'] : []);
    if (isset($h['strict-transport-security'])) {
        $s = $h['strict-transport-security'];
        $age = preg_match('/max-age\s*=\s*"?(\d+)/i', $s, $m) ? (int)$m[1] : 0;
        $why = [];
        if ($age < 31536000) $why[] = 'short_age';
        if (!preg_match('/includeSubDomains/i', $s)) $why[] = 'no_subdomains';
        if (!preg_match('/;\s*preload\b/i', $s)) $why[] = 'no_preload';
        $o[] = dcCk('hsts_preload', $why ? 'warn' : 'good', null, $why);
    } else $o[] = dcCk('hsts_preload', 'info', null, ['no_hsts']);
    return $o;
}

/** Existence + content type of small well-known files: HEAD only, never a body. */
function dcFileChecks(string $host, array $ips, callable $connector, float $deadline): array {
    $o = [];
    $files = ['security_txt' => ['/.well-known/security.txt', '#^text/plain#i'], 'robots' => ['/robots.txt', '#^text/plain#i'], 'sitemap' => ['/sitemap.xml', '#xml#i'],
        'change_password' => ['/.well-known/change-password', null], 'favicon' => ['/favicon.ico', '#^image/#i']];
    foreach ($files as $key => [$path, $ct]) {
        $left = $deadline - microtime(true);
        if ($left <= 1) { $o[] = dcCk($key, 'info', null, ['skipped']); continue; }
        $r = $connector($ips[0], $host, 443, min(4.0, $left), ['method' => 'HEAD', 'path' => $path]);
        if (isset($r['error'])) { $o[] = dcCk($key, 'info', null, ['unchecked']); continue; }
        $st = (int)($r['status'] ?? 0); $type = (string)($r['headers']['content-type'] ?? '');
        if ($st >= 200 && $st < 300) {
            $ok = $ct === null || preg_match($ct, $type);
            $o[] = dcCk($key, $ok ? 'good' : 'warn', dcCut($type, 80) ?: (string)$st, $ok ? [] : ['wrong_type']);
        } elseif ($st >= 300 && $st < 400) $o[] = dcCk($key, 'info', (string)$st, ['redirects']);
        else $o[] = dcCk($key, 'info', (string)$st, ['absent']);
    }
    return $o;
}

/** Dates and time all in $now (unix) so tests are stable. Returns ['refused'=>code] or the full report. */
function dcCheck(string $input, ?callable $resolver = null, ?callable $connector = null, ?int $now = null): array {
    $resolver ??= 'dcDefaultResolver';
    $connector ??= 'dcDefaultConnector';
    $now ??= time();
    $start = microtime(true);
    $deadline = $start + 30;
    $host = dcValidHost($input);
    if ($host === null) return ['refused' => 'bad_host'];
    $dns = $resolver($host);
    $ips = dcPublicIps($dns);
    $hasAddr = ($dns['A'] ?? []) || ($dns['AAAA'] ?? []);
    if ($hasAddr && $ips === null) return ['refused' => 'not_public'];
    $dns += ['A' => [], 'AAAA' => [], 'CNAME' => [], 'MX' => [], 'NS' => [], 'TXT' => [], 'CAA' => [], 'SOA' => [], 'TTL' => null];
    foreach (['MX', 'NS', 'CNAME'] as $t) $dns[$t] = array_slice($dns[$t], 0, 25);
    $rep = ['success' => true, 'host' => $host, 'dns' => ['records' => $dns, 'checks' => dcGradeDns($dns, true)], 'cert' => null, 'web' => null, 'http' => null, 'checks' => [], 'summary' => null];
    $checks = []; $skipped = []; $failed = [];
    $push = function (string $sec, array $list) use (&$checks) { foreach ($list as $c) $checks[] = ['section' => $sec] + $c; };
    $near = fn(float $need = 4) => microtime(true) > $deadline - $need;
    // one optional group: skipped when the deadline is near, any failure marks only that group
    $soft = function (string $name, string $sec, callable $fn) use (&$skipped, &$failed, $push, $near) {
        if ($near()) { $skipped[] = $name; return; }
        try { $push($sec, $fn()); } catch (Throwable $e) { $failed[] = $name; }
    };

    $soft('dns', 'dns', fn() => dcDnsChecks($dns, $resolver));
    $first = null; $resp = null; $cur = $host; $curIps = $ips;

    if ($ips) {
        // ---- HTTPS: certificate of the first hop, headers of the last ----
        $hops = []; $refused = null; $err = null; $cert = null;
        for ($i = 0; $i <= 3; $i++) {
            $left = $deadline - microtime(true);
            if ($left <= 0.5) { $err = 'timeout'; break; }
            $r = $connector($curIps[0], $cur, 443, min(4.0, $left));
            if (isset($r['error'])) { $err = $err ?? 'connect'; break; }
            if ($i === 0) { $cert = $r['cert'] ?? null; $first = $r; }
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
        $other = strpos($host, 'www.') === 0 ? substr($host, 4) : 'www.' . $host;
        $otherIps = null;
        if (dcValidHost($other) !== null && !$near(8)) { $or = $resolver($other, ['A', 'AAAA']); if (($or['A'] ?? []) || ($or['AAAA'] ?? [])) $otherIps = dcPublicIps($or) ?? false; }
        if ($cert) {
            $rep['cert'] = dcGradeCert($cert, $host, $now);
            $rep['cert']['validity_days'] = $cert['not_after'] && $cert['not_before'] ? (int)floor(($cert['not_after'] - $cert['not_before']) / 86400) : 0;
            $c = $rep['cert'];
            $soft('cert', 'cert', fn() => dcCertChecks($c, $otherIps ? $other : null, $now));
        } else $push('cert', [dcCk('cert_expiry', 'info', null, ['unchecked'])]);
        $rep['web'] = ['error' => $resp ? null : ($err ?? 'connect'), 'redirect_refused' => $refused, 'hops' => $hops, 'status_code' => $resp['status'] ?? null,
            'checks' => $resp ? dcGradeHeaders($resp['headers'] ?? []) : []];
        if ($resp) {
            $hh = $resp['headers'] ?? [];
            $push('headers', $rep['web']['checks']);
            $soft('headers', 'headers', fn() => dcGradeHeadersExtra($hh, $resp['cookies'] ?? (isset($hh['set-cookie']) ? [$hh['set-cookie']] : [])));
            $soft('connection', 'connection', fn() => dcConnectionChecks($first['tls'] ?? null, $hh, isset($first['ms']) ? (int)$first['ms'] : null, max(0, count($hops) - 1)));
        } else $push('connection', [dcCk('https', 'bad', null, [$err ?? 'connect'])]);
        if ($refused) $push('connection', [dcCk('redirect_refused', 'info', null, [$refused])]);

        // ---- plain HTTP on port 80: does it send people to HTTPS? One HEAD, never followed ----
        if (!$near(2)) {
            $r = $connector($ips[0], $host, 80, min(4.0, $deadline - microtime(true)));
            if (isset($r['error'])) { $rep['http'] = ['status' => 'unknown']; $push('connection', [dcCk('http_redirect', 'info', null, ['unchecked'])]); }
            else {
                $st = (int)($r['status'] ?? 0); $loc = (string)($r['headers']['location'] ?? '');
                $toHttps = in_array($st, [301, 302, 307, 308], true) && stripos($loc, 'https://') === 0;
                $rep['http'] = ['status' => $toHttps ? 'good' : 'warn', 'code' => $st];
                $push('connection', [dcCk('http_redirect', !$toHttps ? 'warn' : (in_array($st, [301, 308], true) ? 'good' : 'warn'), (string)$st, !$toHttps ? ['no_redirect'] : (in_array($st, [301, 308], true) ? [] : ['temporary']))]);
            }
        } else $skipped[] = 'http_redirect';

        // www <-> apex: one HEAD to the other name, on its own validated address
        if ($otherIps === false) $push('connection', [dcCk('www_consistency', 'info', null, ['not_public'])]);
        elseif ($otherIps) $soft('www', 'connection', function () use ($other, $otherIps, $connector, $deadline, $host) {
            $r = $connector($otherIps[0], $other, 443, min(4.0, $deadline - microtime(true)));
            if (isset($r['error'])) return [dcCk('www_consistency', 'warn', $other, ['unreachable'])];
            $lh = parse_url((string)($r['headers']['location'] ?? ''), PHP_URL_HOST);
            $st = (int)($r['status'] ?? 0);
            if ($st >= 300 && $st < 400 && is_string($lh) && in_array(strtolower($lh), [$host, $other], true)) return [dcCk('www_consistency', 'good', $other, ['redirects'])];
            return [dcCk('www_consistency', 'info', $other, [$st === 200 ? 'both_serve' : 'other_status'])];
        });

        // TLS versions and ALPN: short handshakes to the validated address
        $soft('tls_versions', 'connection', function () use ($ips, $host, $connector, $deadline, $near) {
            $o = [];
            foreach (['tlsv1.3' => 'tls13', 'tlsv1.2' => 'tls12', 'tlsv1.1' => 'tls11', 'tlsv1.0' => 'tls10', 'alpn' => 'alpn'] as $probe => $key) {
                if ($near(3)) { $o[] = dcCk($key, 'info', null, ['skipped']); continue; }
                $r = $connector($ips[0], $host, 443, min(3.0, $deadline - microtime(true)), ['probe' => $probe]);
                $old = $probe === 'tlsv1.1' || $probe === 'tlsv1.0';
                if (isset($r['error'])) $o[] = dcCk($key, 'info', null, ['unchecked']);
                elseif ($probe === 'alpn') $o[] = dcCk($key, ($r['alpn'] ?? null) === 'h2' ? 'good' : 'info', $r['alpn'] ?? null);
                elseif (!empty($r['local']) && empty($r['ok'])) $o[] = dcCk($key, 'info', null, ['local_unsupported']);
                elseif ($old) $o[] = !empty($r['ok']) ? dcCk($key, 'bad', null, ['accepted']) : dcCk($key, 'good');
                else $o[] = !empty($r['ok']) ? dcCk($key, 'good') : dcCk($key, $probe === 'tlsv1.3' ? 'warn' : 'bad', null, ['not_supported']);
            }
            return $o;
        });

        // well-known files on the host the user ends on (HEAD only)
        $soft('files', 'files', fn() => dcFileChecks($cur, $curIps, $connector, $deadline));
    } else $push('connection', [dcCk('no_website', 'info')]);

    // ---- email, DNSSEC, registration: DNS questions and two small capped JSON/policy fetches, all through the validated fetch ----
    $soft('email', 'email', fn() => dcEmailChecks($host, $dns, $resolver, $connector, $deadline));
    $soft('dnssec', 'dns', fn() => dcDnssec($host, $resolver, $connector, $deadline));
    $soft('rdap', 'domain', fn() => dcRdapChecks($host, $resolver, $connector, $deadline, $now));
    if ($skipped) $push('connection', [dcCk('time_budget', 'info', implode(', ', array_unique($skipped)), ['skipped'])]);
    if ($failed) $push('connection', [dcCk('check_failed', 'info', implode(', ', array_unique($failed)), ['failed'])]);

    $rep['checks'] = $checks;
    $rep['summary'] = array_fill_keys(['good', 'warn', 'bad', 'missing', 'info'], 0);
    foreach ($checks as $c) $rep['summary'][$c['status']] = ($rep['summary'][$c['status']] ?? 0) + 1;
    return $rep;
}
