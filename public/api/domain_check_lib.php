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
const DC_PORTS = [25, 53, 80, 443];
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
    // the only ports this tool ever touches: 443/80 (the site), 25 (MX servers) and 53 (the domain's own name servers)
    if (!in_array($port, DC_PORTS, true) || !dcIpPublic($ip)) return ['error' => 'refused'];
    if (isset($opts['probe'])) {
        $pr = (string)$opts['probe'];
        if ($pr === 'smtp') return $port === 25 ? dcSmtpProbe($ip, $host, $timeout) : ['error' => 'refused'];
        if ($pr === 'soa') return $port === 53 ? dcSoaProbe($ip, $host, $timeout) : ['error' => 'refused'];
        return $port === 443 ? dcProbe($ip, $host, $pr, $timeout) : ['error' => 'refused'];
    }
    if ($port === 25 || $port === 53) return ['error' => 'refused'];
    $method = in_array($opts['method'] ?? 'HEAD', ['GET', 'OPTIONS', 'TRACE'], true) ? $opts['method'] : 'HEAD';
    $bare = !empty($opts['bare']);   // the site by its bare IP: no SNI, Host = the IP
    $enc = !empty($opts['accept_enc']) ? 'br, gzip' : 'identity';
    $path = (string)($opts['path'] ?? '/');
    $bodyMax = max(0, min(262144, (int)($opts['body_max'] ?? 0)));
    $accept = preg_match('#^[\x21-\x7e ]{1,60}\z#', (string)($opts['accept'] ?? '*/*')) ? $opts['accept'] ?? '*/*' : '*/*';
    if (!preg_match('#^/[\x21-\x7e]*\z#', $path)) return ['error' => 'bad_path'];
    $target = (strpos($ip, ':') !== false ? "[$ip]" : $ip) . ':' . $port;
    $tries = $port === 443 ? [true, false] : [false];
    foreach ($tries as $verify) {
        $ssl = ['verify_peer' => $verify && !$bare, 'verify_peer_name' => $verify && !$bare, 'peer_name' => $bare ? $ip : $host, 'SNI_enabled' => !$bare, 'capture_peer_cert' => true, 'capture_peer_cert_chain' => true, 'allow_self_signed' => false];
        if (!$bare) $ssl['SNI_server_name'] = $host;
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
                foreach (array_slice(is_array($chain) ? $chain : [], 0, 8) as $cx) { $ci = dcCertInfo($cx); $cert['chain'][] = ['cn' => $ci['cn'], 'issuer' => $ci['issuer'], 'self_signed' => $ci['self_signed'], 'subj' => $ci['subj'], 'iss' => $ci['iss']]; }
            }
            $m = stream_get_meta_data($fp)['crypto'] ?? null;
            if (is_array($m)) $tls = ['protocol' => $m['protocol'] ?? null, 'cipher' => $m['cipher_name'] ?? null, 'bits' => $m['cipher_bits'] ?? null];
        }
        @fwrite($fp, "$method $path HTTP/1.1\r\nHost: " . ($bare ? $ip : $host) . "\r\nUser-Agent: vector-box-domain-check/1.0 (+public tool)\r\nAccept: $accept\r\nAccept-Encoding: $enc\r\nConnection: close\r\n\r\n");
        $buf = '';
        $stop = microtime(true) + $timeout;
        $cap = 16384 + $bodyMax;
        $ms = null;
        while (strlen($buf) < $cap && microtime(true) < $stop) {
            $chunk = @fread($fp, 4096);
            if ($chunk === false || $chunk === '') break;
            if ($ms === null) $ms = (int)round((microtime(true) - $t0) * 1000);
            $buf .= $chunk;
            if ($bodyMax === 0 && strpos($buf, "\r\n\r\n") !== false) break;   // headers only: stop reading as soon as they end
        }
        fclose($fp);
        $parsed = dcParseHead($buf);
        if ($parsed) {
            $r = ['cert' => $cert, 'status' => $parsed[0], 'headers' => $parsed[1], 'cookies' => $parsed[2], 'tls' => $tls, 'ms' => $ms];
            if ($bodyMax > 0 && $method === 'GET' && $parsed[0] === 200) {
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
    $cipherKinds = ['c_fs' => 'ECDHE:DHE:!aNULL:!eNULL', 'c_nofs' => 'kRSA:!ECDHE:!DHE:!aNULL', 'c_3des' => '3DES:@SECLEVEL=0', 'c_rc4' => 'RC4:@SECLEVEL=0',
        'c_null' => 'eNULL:NULL:@SECLEVEL=0', 'c_export' => 'EXPORT:@SECLEVEL=0', 'c_cbc' => 'AES:!AESGCM:!CHACHA20:@SECLEVEL=0'];
    $consts = ['tlsv1.0' => 'STREAM_CRYPTO_METHOD_TLSv1_0_CLIENT', 'tlsv1.1' => 'STREAM_CRYPTO_METHOD_TLSv1_1_CLIENT', 'tlsv1.2' => 'STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT', 'tlsv1.3' => 'STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT', 'alpn' => 'STREAM_CRYPTO_METHOD_TLS_CLIENT'] + array_fill_keys(array_keys($cipherKinds), 'STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT');
    if (!isset($consts[$kind]) || !defined($consts[$kind])) return ['ok' => false, 'local' => true];
    $ssl = ['verify_peer' => false, 'verify_peer_name' => false, 'peer_name' => $host, 'SNI_enabled' => true, 'SNI_server_name' => $host];
    if ($kind === 'tlsv1.0' || $kind === 'tlsv1.1') $ssl['ciphers'] = 'DEFAULT:@SECLEVEL=0';
    if ($kind === 'alpn') $ssl['alpn_protocols'] = 'h2,http/1.1';
    if (isset($cipherKinds[$kind])) $ssl['ciphers'] = $cipherKinds[$kind];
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
    return ['ok' => false, 'local' => (bool)preg_match('/no protocols available|unsupported protocol|no ciphers available|inappropriate fallback|unknown protocol|failed setting cipher list|no cipher match/i', $err)];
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
    $dn = fn($a) => is_array($a) ? '/' . implode('/', array_map(fn($k, $v) => $k . '=' . (is_array($v) ? implode(',', $v) : $v), array_keys($a), $a)) : '';
    $ext = $p['extensions'] ?? [];
    return [
        'subj' => $dn($p['subject'] ?? null), 'iss' => $dn($p['issuer'] ?? null),
        'eku' => isset($ext['extendedKeyUsage']) ? (string)$ext['extendedKeyUsage'] : null,
        'ocsp' => stripos((string)($ext['authorityInfoAccess'] ?? ''), 'OCSP - URI') !== false,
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

/** The answer of the nearest parent domain that has one (NS, CAA and DMARC of a subdomain can live only there), or []. */
function dcFromParent(string $host, callable $ask): array {
    $labels = array_slice(explode('.', $host), -6);
    while (count($labels) > 2) { array_shift($labels); if ($r = $ask(implode('.', $labels))) return $r; }
    return [];
}

// ---- DNS ----
function dcDnsChecks(array $d, callable $resolver, string $host = ''): array {
    $o = [];
    $o[] = dcCk('address', ($d['A'] || $d['AAAA']) ? 'good' : 'bad');
    $o[] = dcCk('ipv6', $d['AAAA'] ? 'good' : 'warn');
    foreach (['NS', 'CAA'] as $t) if (!$d[$t]) $d[$t] = dcFromParent($host, fn($h) => $resolver($h, [$t])[$t] ?? []);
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
    if ($d['CNAME']) $o[] = dcCk('cname_record', 'info', dcCut(implode(', ', $d['CNAME']), 200));
    if ($d['TXT']) { $n = array_sum(array_map('strlen', $d['TXT'])); $o[] = dcCk('txt_size', $n > 1500 ? 'warn' : 'good', (string)$n, $n > 1500 ? ['txt_large'] : []); }
    if ($host !== '') {
        $w = $resolver('dc-' . bin2hex(random_bytes(5)) . '.' . $host, ['A', 'AAAA']);
        $o[] = ($w['A'] ?? []) || ($w['AAAA'] ?? []) ? dcCk('wildcard_dns', 'info', null, ['wildcard']) : dcCk('wildcard_dns', 'good');
    }
    return $o;
}

/** One DNS-over-HTTPS question to Cloudflare (fixed host, still fetched through the validated path): the decoded JSON answer or null. */
function dcDoh(string $name, string $type, callable $resolver, callable $connector, float $deadline): ?array {
    $r = dcHttpGet('https://cloudflare-dns.com/dns-query?name=' . rawurlencode($name) . '&type=' . rawurlencode($type) . '&do=1', $resolver, $connector, $deadline, 262144, 'application/dns-json');
    $j = isset($r['error']) || ($r['status'] ?? 0) !== 200 ? null : json_decode($r['body'], true);
    return is_array($j) ? $j : null;
}

/** DNSSEC: the AD flag of a DoH answer, then the DS record. */
function dcDnssec(string $host, callable $resolver, callable $connector, float $deadline): array {
    $a = dcDoh($host, 'A', $resolver, $connector, $deadline);
    if ($a === null) return [dcCk('dnssec', 'info', null, ['unchecked'])];
    if (!empty($a['AD'])) return [dcCk('dnssec', 'good')];
    $ds = dcDoh($host, 'DS', $resolver, $connector, $deadline);
    if ($ds === null) return [dcCk('dnssec', 'info', null, ['unchecked'])];
    foreach ($ds['Answer'] ?? [] as $x) if (($x['type'] ?? 0) === 43) return [dcCk('dnssec', 'bad', null, ['ds_not_validated'])];
    return [dcCk('dnssec', 'warn', null, ['unsigned'])];
}

// ---- email ----
function dcSpfOf(array $txts): array { return array_values(array_filter($txts, fn($t) => (bool)preg_match('/^v=spf1(\s|$)/i', trim($t)))); }

/** DNS-lookup terms of an SPF record, counting through include/redirect (max 10 fetches, depth 5). */
function dcSpfCount(string $rec, callable $resolver, int &$fetches, int $depth = 0, array &$missing = []): int {
    $n = 0;
    foreach (preg_split('/\s+/', trim($rec)) as $t) {
        $dom = null;
        if (preg_match('/^[+\-~?]?(?:a|mx|ptr|exists)(?:[:\/].*)?$/i', $t)) $n++;
        elseif (preg_match('/^[+\-~?]?include:(.+)$/i', $t, $m)) { $n++; $dom = $m[1]; }
        elseif (preg_match('/^redirect=(.+)$/i', $t, $m)) { $n++; $dom = $m[1]; }
        if ($dom !== null && $depth < 5 && $fetches < 10 && preg_match('/^[a-z0-9.-]{1,253}\z/i', $dom)) {
            $fetches++;
            $sub = dcSpfOf($resolver($dom, ['TXT'])['TXT'] ?? [])[0] ?? null;
            if ($sub !== null) $n += dcSpfCount($sub, $resolver, $fetches, $depth + 1, $missing);
            else $missing[] = $dom;   // an include without an SPF record is a permanent error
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
            if (preg_match('/\bp=\s*[A-Za-z0-9+\/]/', $t)) {   // an empty p= is a revoked key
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
        $f = 0; $incMiss = []; $n = dcSpfCount($rec, $resolver, $f, 0, $incMiss);
        $w2 = []; $st2 = 'good';
        if ($n > 10) { $st2 = 'bad'; $w2[] = 'too_many_lookups'; }
        if ($incMiss) { $st2 = 'bad'; $w2[] = 'include_missing'; }
        if (preg_match('/(^|\s)[+\-~?]?ptr(\s|:|$)/i', $rec)) { if ($st2 === 'good') $st2 = 'warn'; $w2[] = 'ptr'; }
        $o[] = dcCk('spf_lookups', $st2, (string)$n, $w2);
    }
    $dmarcOf = fn($h) => array_values(array_filter($resolver('_dmarc.' . $h, ['TXT'])['TXT'] ?? [], fn($t) => (bool)preg_match('/^v=DMARC1\s*;?/i', trim($t))));
    $dm = $dmarcOf($host); $dmHost = $host;   // the domain the record belongs to
    if ($inherited = !$dm) [$dmHost, $dm] = dcFromParent($host, fn($h) => ($r = $dmarcOf($h)) ? [$h, $r] : []) ?: [$host, []];
    if (!$dm) $o[] = dcCk('dmarc', $miss);
    else {
        $tags = [];
        foreach (explode(';', $dm[0]) as $p) { $kv = explode('=', trim($p), 2); if (count($kv) === 2) $tags[strtolower(trim($kv[0]))] = trim($kv[1]); }
        $p = strtolower(($inherited ? $tags['sp'] ?? null : null) ?? $tags['p'] ?? ''); $why = [];   // sp = what the parent asks for its subdomains
        if (in_array($p, ['reject', 'quarantine'], true)) $st = 'good';
        elseif ($p === 'none') { $st = 'warn'; $why[] = 'p_none'; }
        else { $st = 'bad'; $why[] = 'no_policy'; }
        if (!$inherited && isset($tags['sp']) && strtolower($tags['sp']) === 'none' && $st === 'good') { $st = 'warn'; $why[] = 'sp_none'; }
        $o[] = dcCk('dmarc', $st, dcCut($dm[0]), $why);
        if (isset($tags['pct']) && (int)$tags['pct'] < 100) $o[] = dcCk('dmarc_pct', 'warn', $tags['pct']);
        $o[] = dcCk('dmarc_rua', !empty($tags['rua']) ? 'good' : 'info', $tags['rua'] ?? null);
        $o[] = dcCk('dmarc_align', 'info', 'adkim=' . ($tags['adkim'] ?? 'r') . ' aspf=' . ($tags['aspf'] ?? 'r') . (isset($tags['np']) ? ' np=' . $tags['np'] : '') . (isset($tags['sp']) ? ' sp=' . $tags['sp'] : ''));
        if (!empty($tags['ruf'])) $o[] = dcCk('dmarc_ruf', 'info', dcCut($tags['ruf'], 120));
        // a report address on ANOTHER domain must publish an authorisation record, or the reports are dropped
        $unauth = [];
        foreach (array_slice(explode(',', $tags['rua'] ?? ''), 0, 3) as $addr) {
            if (!preg_match('/mailto:[^@\s]+@([a-z0-9.-]+)/i', $addr, $mm)) continue;
            $rd = strtolower($mm[1]);
            if ($rd === $dmHost || substr($rd, -strlen($dmHost) - 1) === '.' . $dmHost) continue;
            $auth = $resolver($dmHost . '._report._dmarc.' . $rd, ['TXT'])['TXT'] ?? [];
            if (!array_filter($auth, fn($t) => (bool)preg_match('/^v=DMARC1/i', trim($t)))) $unauth[] = $rd;
        }
        if ($unauth) $o[] = dcCk('dmarc_rua_auth', 'warn', implode(', ', $unauth), ['rua_unauthorized']);
        elseif (!empty($tags['rua'])) $o[] = dcCk('dmarc_rua_auth', 'good');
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
            if (preg_match('/^max_age:\s*(\d+)/mi', $r['body'], $m)) $o[] = dcCk('mtasts_age', (int)$m[1] >= 86400 ? 'good' : 'warn', $m[1], (int)$m[1] >= 86400 ? [] : ['short_max_age']);
            if (preg_match_all('/^mx:\s*(\S+)/mi', $r['body'], $mm) && $mx) {
                $miss = [];
                foreach ($mx as $x) {
                    $t = strtolower(rtrim($x['target'], '.')); $okm = false;
                    foreach ($mm[1] as $pat) { $pat = strtolower($pat); if ($pat === $t || (strpos($pat, '*.') === 0 && substr($t, strpos($t, '.') + 1) === substr($pat, 2))) $okm = true; }
                    if (!$okm) $miss[] = $t;
                }
                $o[] = dcCk('mtasts_mx', $miss ? 'bad' : 'good', $miss ? implode(', ', $miss) : null, $miss ? ['mx_not_covered'] : []);
            }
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
    if (!empty($c['chain']) && count($c['chain']) >= 2 && !array_filter($c['chain'], fn($x) => !isset($x['subj'], $x['iss']))) {
        $ord = true;
        for ($i = 0; $i < count($c['chain']) - 1; $i++) if ($c['chain'][$i]['iss'] !== $c['chain'][$i + 1]['subj']) $ord = false;
        $o[] = dcCk('cert_chain_order', $ord ? 'good' : 'warn', null, $ord ? [] : ['out_of_order']);
    }
    if (isset($c['eku'])) $o[] = dcCk('cert_eku', stripos($c['eku'], 'TLS Web Server Authentication') !== false ? 'good' : 'warn', dcCut($c['eku'], 100), stripos($c['eku'], 'TLS Web Server Authentication') !== false ? [] : ['no_server_auth']);
    if (array_key_exists('ocsp', $c)) $o[] = dcCk('cert_ocsp', $c['ocsp'] ? 'good' : 'info', null, $c['ocsp'] ? [] : ['no_ocsp']);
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

// ====================== probes that are not HTTP ======================

/** SMTP on port 25 of an MX address: banner, STARTTLS offer, and the certificate after the upgrade. Never sends mail, only EHLO / STARTTLS / QUIT. */
function dcSmtpProbe(string $ip, string $host, float $timeout, int $port = 25): array {
    $ctx = stream_context_create(['ssl' => ['verify_peer' => false, 'verify_peer_name' => false, 'peer_name' => $host, 'SNI_enabled' => true, 'SNI_server_name' => $host, 'capture_peer_cert' => true]]);
    $fp = @stream_socket_client('tcp://' . (strpos($ip, ':') !== false ? "[$ip]" : $ip) . ':' . $port, $en, $es, $timeout, STREAM_CLIENT_CONNECT, $ctx);   // $port is 25 except in tests
    if (!$fp) return ['error' => 'connect'];
    stream_set_timeout($fp, 3);
    $stop = microtime(true) + $timeout + 2;
    $read = function () use ($fp, $stop): string {
        $out = '';
        while (microtime(true) < $stop && strlen($out) < 4096) {
            $l = @fgets($fp, 1024);
            if ($l === false) break;
            $out .= $l;
            if (preg_match('/^\d{3} /', $l)) break;
        }
        return $out;
    };
    $banner = $read();
    if (!preg_match('/^220/', $banner)) { fclose($fp); return ['error' => 'banner']; }
    @fwrite($fp, "EHLO domain-check.invalid\r\n");
    $ehlo = $read();
    $res = ['banner' => dcCut(trim(strtok($banner, "\r\n")), 160), 'starttls' => (bool)preg_match('/^250[- ]STARTTLS/mi', $ehlo), 'cert' => null, 'tls' => null];
    if ($res['starttls']) {
        @fwrite($fp, "STARTTLS\r\n");
        if (preg_match('/^220/', $read()) && @stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
            $x = stream_context_get_params($fp)['options']['ssl']['peer_certificate'] ?? null;
            if ($x) $res['cert'] = dcCertInfo($x);
            $res['tls'] = stream_get_meta_data($fp)['crypto']['protocol'] ?? null;
        } else $res['starttls_failed'] = true;
    }
    @fclose($fp);
    return $res;
}

function dcDnsName(string $n): string { $o = ''; foreach (explode('.', rtrim($n, '.')) as $l) $o .= chr(strlen($l)) . $l; return $o . "\0"; }

function dcDnsReadName(string $b, int &$o, int $depth = 0): ?string {
    $labels = [];
    for ($i = 0; $i < 128; $i++) {
        if ($o >= strlen($b)) return null;
        $len = ord($b[$o]);
        if ($len === 0) { $o++; return implode('.', $labels); }
        if (($len & 0xC0) === 0xC0) {
            if ($depth > 5 || $o + 1 >= strlen($b)) return null;
            $ptr = (($len & 0x3F) << 8) | ord($b[$o + 1]); $o += 2;
            $rest = dcDnsReadName($b, $ptr, $depth + 1);
            return $rest === null ? null : implode('.', array_merge($labels, $rest === '' ? [] : [$rest]));
        }
        $labels[] = substr($b, $o + 1, $len); $o += 1 + $len;
    }
    return null;
}

/** Ask one authoritative name server (a validated public address) for the SOA of $name: UDP, TCP if truncated. No recursion is requested. */
function dcSoaProbe(string $ip, string $name, float $timeout, int $port = 53): array {   // $port is 53 except in tests
    $target = (strpos($ip, ':') !== false ? "[$ip]" : $ip) . ':' . $port;
    $id = random_int(0, 65535);
    $q = pack('nnnnnn', $id, 0, 1, 0, 0, 0) . dcDnsName($name) . pack('nn', 6, 1);
    $t0 = microtime(true);
    $fp = @stream_socket_client('udp://' . $target, $en, $es, $timeout);
    if (!$fp) return ['error' => 'connect'];
    stream_set_timeout($fp, (int)max(1, ceil($timeout)));
    @fwrite($fp, $q);
    $r = (string)@fread($fp, 1500);
    fclose($fp);
    if (strlen($r) >= 12 && (ord($r[2]) & 2)) {   // TC: ask again over TCP
        $fp = @stream_socket_client('tcp://' . $target, $en, $es, $timeout);
        if (!$fp) return ['error' => 'connect'];
        stream_set_timeout($fp, (int)max(1, ceil($timeout)));
        @fwrite($fp, pack('n', strlen($q)) . $q);
        $l = (string)@fread($fp, 2);
        $r = strlen($l) === 2 ? (string)@fread($fp, min(4096, unpack('n', $l)[1])) : '';
        fclose($fp);
    }
    $ms = (int)round((microtime(true) - $t0) * 1000);
    if (strlen($r) < 12) return ['error' => 'no_answer'];
    $h = unpack('nid/nflags/nqd/nan', $r);
    if ($h['id'] !== $id) return ['error' => 'bad_answer'];
    $o = 12;
    for ($i = 0; $i < $h['qd']; $i++) { if (dcDnsReadName($r, $o) === null) return ['error' => 'bad_answer']; $o += 4; }
    $out = ['rcode' => $h['flags'] & 15, 'aa' => (bool)(($h['flags'] >> 10) & 1), 'serial' => null, 'ms' => $ms];
    for ($i = 0; $i < min(10, $h['an']); $i++) {
        if (dcDnsReadName($r, $o) === null || $o + 10 > strlen($r)) break;
        $rr = unpack('ntype/nclass/Nttl/nlen', substr($r, $o, 10)); $o += 10;
        if ($rr['type'] === 6) {
            $p = $o;
            if (dcDnsReadName($r, $p) !== null && dcDnsReadName($r, $p) !== null && $p + 4 <= strlen($r)) $out['serial'] = unpack('N', substr($r, $p, 4))[1];
            break;
        }
        $o += $rr['len'];
    }
    return $out;
}

// ====================== tokens (progressive checks) ======================

function dcB64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

/** A short-lived signed ticket: the host, a hash of the validated addresses, the caller's address and an expiry. The page presents it for every section. */
function dcTokenIssue(string $host, array $ips, string $clientIp, string $secret, int $now, int $ttl = 180): string {
    $p = ['h' => $host, 'i' => substr(hash('sha256', implode(',', $ips)), 0, 16), 'c' => substr(hash('sha256', $clientIp), 0, 16), 'e' => $now + $ttl, 'n' => bin2hex(random_bytes(8))];
    $b = dcB64((string)json_encode($p));
    return $b . '.' . hash_hmac('sha256', $b, $secret);
}

/** ['ok'=>true, 'host', 'nonce'] or ['error' => forged|expired|wrong_client]. */
function dcTokenVerify(string $token, string $clientIp, string $secret, int $now): array {
    if (!preg_match('/^([A-Za-z0-9_-]{20,400})\.([a-f0-9]{64})\z/', $token, $m)) return ['error' => 'forged'];
    if (!hash_equals(hash_hmac('sha256', $m[1], $secret), $m[2])) return ['error' => 'forged'];
    $p = json_decode((string)base64_decode(strtr($m[1], '-_', '+/')), true);
    if (!is_array($p) || !isset($p['h'], $p['e'], $p['c'], $p['n'])) return ['error' => 'forged'];
    if ($p['e'] < $now) return ['error' => 'expired'];
    if (!hash_equals($p['c'], substr(hash('sha256', $clientIp), 0, 16))) return ['error' => 'wrong_client'];
    return ['ok' => true, 'host' => (string)$p['h'], 'nonce' => (string)$p['n']];
}

// ====================== sections ======================

const DC_SECTIONS = ['dns', 'domain', 'email', 'nsauth', 'mailsrv', 'cert', 'connection', 'headers', 'tlsx', 'httpx', 'files'];
/** The only paths this tool ever asks for on the checked site (and nothing else: it is not a scanner). */
const DC_FILE_PATHS = ['/.well-known/security.txt', '/robots.txt', '/sitemap.xml', '/.well-known/change-password', '/favicon.ico', '/ads.txt', '/humans.txt', '/manifest.json', '/manifest.webmanifest', '/site.webmanifest'];

/** Collects one section's checks; each optional group is soft (a failure or a refusal marks only that group, a near deadline skips it). */
class DcRun {
    public array $checks = []; public array $skipped = []; public array $failed = [];
    public function __construct(public float $deadline) {}
    public function near(float $need = 4): bool { return microtime(true) > $this->deadline - $need; }
    public function push(string $sec, array $list): void { foreach ($list as $c) $this->checks[] = ['section' => $sec] + $c; }
    public function soft(string $name, string $sec, callable $fn): void {
        if ($this->near()) { $this->skipped[] = $name; return; }
        try { $this->push($sec, $fn()); } catch (Throwable $e) { $this->failed[] = $name; }
    }
    public function finish(): array {
        if ($this->skipped) $this->push('connection', [dcCk('time_budget', 'info', implode(', ', array_unique($this->skipped)), ['skipped'])]);
        if ($this->failed) $this->push('connection', [dcCk('check_failed', 'info', implode(', ', array_unique($this->failed)), ['failed'])]);
        return $this->checks;
    }
}

/** Validate and resolve the host: the context every section starts from, or ['refused' => bad_host|not_public]. */
function dcCtx(string $input, ?callable $resolver = null, ?callable $connector = null, ?int $now = null): array {
    $host = dcValidHost($input);
    if ($host === null) return ['refused' => 'bad_host'];
    $resolver ??= 'dcDefaultResolver';
    $dns = $resolver($host);
    $ips = dcPublicIps($dns);
    if ((($dns['A'] ?? []) || ($dns['AAAA'] ?? [])) && $ips === null) return ['refused' => 'not_public'];
    $dns += ['A' => [], 'AAAA' => [], 'CNAME' => [], 'MX' => [], 'NS' => [], 'TXT' => [], 'CAA' => [], 'SOA' => [], 'TTL' => null];
    foreach (['MX', 'NS', 'CNAME'] as $t) $dns[$t] = array_slice($dns[$t], 0, 25);
    return ['host' => $host, 'dns' => $dns, 'ips' => $ips, 'resolver' => $resolver, 'connector' => $connector ?? 'dcDefaultConnector', 'now' => $now ?? time(), 'deadline' => microtime(true) + 25, 'web' => null];
}

/** The HTTPS front page, once per context: certificate of the first hop, headers of the last, every redirect hop re-validated. HEAD only. */
function dcWebFetch(array &$ctx): array {
    if ($ctx['web'] !== null) return $ctx['web'];
    $host = $ctx['host']; $resolver = $ctx['resolver']; $connector = $ctx['connector'];
    $cur = $host; $curIps = $ctx['ips']; $hops = []; $resp = null; $refused = null; $err = null; $cert = null; $first = null; $downgrade = false;
    for ($i = 0; $i <= 3; $i++) {
        $left = $ctx['deadline'] - microtime(true);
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
        if (is_array($u) && strtolower($u['scheme'] ?? '') === 'http') $downgrade = true;
        if (!is_array($u) || isset($u['user']) || isset($u['pass']) || strtolower($u['scheme'] ?? '') !== 'https' || (isset($u['port']) && $u['port'] !== 443)) { $refused = 'bad_redirect'; break; }
        $next = $next === null ? null : dcValidHost($next);
        if ($next === null) { $refused = 'bad_redirect'; break; }
        $nips = dcPublicIps($next === $cur ? ['A' => $curIps, 'AAAA' => []] : $resolver($next));
        if ($nips === null) { $refused = 'not_public'; break; }
        $cur = $next; $curIps = $nips;
    }
    return $ctx['web'] = compact('hops', 'resp', 'first', 'cert', 'refused', 'err', 'cur', 'curIps', 'downgrade');
}

/** [name of the other www/apex form, its validated addresses | null (does not exist) | false (not public)] */
function dcOther(array $ctx): array {
    $host = $ctx['host'];
    $other = strpos($host, 'www.') === 0 ? substr($host, 4) : 'www.' . $host;
    if (dcValidHost($other) === null) return [$other, null];
    $or = ($ctx['resolver'])($other, ['A', 'AAAA']);
    if (!($or['A'] ?? []) && !($or['AAAA'] ?? [])) return [$other, null];
    return [$other, dcPublicIps($or) ?? false];
}

/** The first two MX hosts (by priority) with their validated public addresses: [[host, [ip...]], ...]. */
function dcMxTargets(array $ctx): array {
    $mx = $ctx['dns']['MX'];
    usort($mx, fn($a, $b) => $a['pri'] <=> $b['pri']);
    $out = [];
    foreach (array_slice($mx, 0, 2) as $m) {
        $t = strtolower(rtrim($m['target'], '.'));
        if ($t === '' || dcValidHost($t) === null) continue;
        $ips = dcPublicIps(($ctx['resolver'])($t, ['A', 'AAAA']));
        if ($ips) $out[] = [$t, array_slice($ips, 0, 2)];
    }
    return $out;
}

function dcSecDns(array &$ctx, DcRun $run): array {
    $run->soft('dns', 'dns', fn() => dcDnsChecks($ctx['dns'], $ctx['resolver'], $ctx['host']));
    $run->soft('dnssec', 'dns', fn() => dcDnssec($ctx['host'], $ctx['resolver'], $ctx['connector'], $ctx['deadline']));
    return ['dns' => ['records' => $ctx['dns'], 'checks' => dcGradeDns($ctx['dns'], true)]];
}

function dcSecNsauth(array &$ctx, DcRun $run): array {
    $run->soft('nsauth', 'dns', function () use ($ctx, $run) {
        $o = []; $serials = []; $bad = []; $ms = [];
        foreach (array_slice($ctx['dns']['NS'], 0, 4) as $ns) {
            $ns = strtolower(rtrim($ns, '.'));
            if (dcValidHost($ns) === null) { $bad[] = $ns . ' (invalid)'; continue; }
            $ips = dcPublicIps(($ctx['resolver'])($ns, ['A', 'AAAA']));
            if ($ips === null) { $bad[] = $ns . ' (no public address)'; continue; }
            if ($run->near(3)) break;
            $r = ($ctx['connector'])($ips[0], $ctx['host'], 53, min(3.0, $ctx['deadline'] - microtime(true)), ['probe' => 'soa']);
            if (isset($r['error'])) { $bad[] = $ns . ' (' . $r['error'] . ')'; continue; }
            if (($r['rcode'] ?? 0) !== 0 || empty($r['aa'])) { $bad[] = $ns . ' (' . (($r['rcode'] ?? 0) !== 0 ? 'rcode ' . $r['rcode'] : 'not authoritative') . ')'; continue; }
            $serials[$ns] = $r['serial'] ?? null; $ms[] = (int)($r['ms'] ?? 0);
        }
        if ($ctx['dns']['NS']) $o[] = dcCk('ns_auth', $bad ? 'bad' : 'good', $bad ? implode(', ', $bad) : null, $bad ? ['lame'] : []);
        $vals = array_filter($serials, fn($x) => $x !== null);
        if (count($vals) >= 2) {
            $same = count(array_unique($vals)) === 1;
            $o[] = dcCk('ns_serial', $same ? 'good' : 'warn', implode(', ', array_map(fn($k, $v) => "$k=$v", array_keys($vals), $vals)), $same ? [] : ['serial_mismatch']);
        } else $o[] = dcCk('ns_serial', 'info', null, ['unchecked']);
        if ($ms) $o[] = dcCk('ns_speed', max($ms) > 500 ? 'warn' : 'good', (string)(int)round(array_sum($ms) / count($ms)), max($ms) > 500 ? ['slow']: []);
        // IPv6 on the name servers and the mail servers
        $v6 = fn(array $names) => count(array_filter(array_slice($names, 0, 4), fn($n) => (bool)((($ctx['resolver'])(rtrim($n, '.'), ['AAAA'])['AAAA'] ?? []))));
        $nsN = count(array_slice($ctx['dns']['NS'], 0, 4)); $mxNames = array_map(fn($m) => $m['target'], array_slice($ctx['dns']['MX'], 0, 4));
        if ($nsN || $mxNames) $o[] = dcCk('ipv6_infra', 'info', 'NS ' . $v6($ctx['dns']['NS']) . '/' . $nsN . ', MX ' . $v6($mxNames) . '/' . count($mxNames));
        return $o;
    });
    $run->soft('https_rr', 'dns', function () use ($ctx) {
        $j = dcDoh($ctx['host'], 'HTTPS', $ctx['resolver'], $ctx['connector'], $ctx['deadline']);
        if ($j === null) return [dcCk('https_rr', 'info', null, ['unchecked'])];
        foreach ($j['Answer'] ?? [] as $a) if (($a['type'] ?? 0) === 65) return [dcCk('https_rr', 'good', dcCut((string)($a['data'] ?? ''), 160), stripos((string)($a['data'] ?? ''), 'ech=') !== false ? ['ech'] : [])];
        return [dcCk('https_rr', 'info')];
    });
    return [];
}

function dcSecMailsrv(array &$ctx, DcRun $run): array {
    $targets = dcMxTargets($ctx);
    if (!$targets) { $run->push('email', [dcCk('mx_starttls', 'info', null, ['no_mx'])]); return []; }
    $run->soft('smtp', 'email', function () use ($ctx, $targets, $run) {
        $o = []; $off = []; $no = []; $certs = []; $unch = 0; $n = 0; $banner = null;
        foreach ($targets as [$t, $ips]) {
            foreach ($ips as $ip) {
                if ($run->near(3)) break 2;
                $r = ($ctx['connector'])($ip, $t, 25, min(4.0, $ctx['deadline'] - microtime(true)), ['probe' => 'smtp']);
                $n++;
                if (isset($r['error'])) { $unch++; continue; }
                $banner ??= $r['banner'] ?? null;
                if (empty($r['starttls'])) $no[] = "$t";
                elseif (!empty($r['starttls_failed'])) $off[] = $t;
                if (!empty($r['cert'])) $certs[$t] = dcGradeCert($r['cert'] + ['trusted' => null], $t, $ctx['now']);
            }
        }
        if ($unch >= $n) return [dcCk('mx_starttls', 'info', null, ['port25_unreachable'])];   // port 25 is often blocked outbound: not a verdict
        $o[] = dcCk('mx_starttls', ($no || $off) ? 'bad' : 'good', implode(', ', array_merge($no, $off)) ?: null, array_merge($no ? ['no_starttls'] : [], $off ? ['starttls_failed'] : []));
        if ($banner !== null) $o[] = dcCk('mx_banner', 'info', $banner);
        if ($certs) {
            $why = []; $st = 'good';
            foreach ($certs as $t => $c) {
                if (isset($c['issues']['expired'])) { $st = 'bad'; $why[] = 'expired'; }
                elseif (isset($c['issues']['expires_soon']) && $st !== 'bad') { $st = 'warn'; $why[] = 'expires_soon'; }
                if (!$c['name_match'] && $st === 'good') { $st = 'warn'; $why[] = 'name_mismatch'; }
            }
            $o[] = dcCk('mx_cert', $st, implode(', ', array_keys($certs)), array_values(array_unique($why)));
        }
        return $o;
    });
    $run->soft('fcrdns', 'email', function () use ($ctx, $targets, $run) {
        $bad = []; $n = 0;
        foreach ($targets as [$t, $ips]) foreach ($ips as $ip) {
            if ($run->near(3)) break 2;
            $n++;
            $ptr = ($ctx['resolver'])(dcArpa($ip), ['PTR'])['PTR'] ?? [];
            $okf = false;
            foreach (array_slice($ptr, 0, 2) as $pn) {
                $f = ($ctx['resolver'])(rtrim($pn, '.'), ['A', 'AAAA']);
                if (in_array($ip, array_merge($f['A'] ?? [], $f['AAAA'] ?? []), true)) $okf = true;
            }
            if (!$okf) $bad[] = $ip;
        }
        return $n ? [dcCk('fcrdns', $bad ? 'warn' : 'good', $bad ? implode(', ', $bad) : null, $bad ? ['not_confirmed'] : [])] : [];
    });
    $run->soft('dane', 'email', function () use ($ctx, $targets) {
        $has = []; $any = false;
        foreach ($targets as [$t]) {
            $j = dcDoh('_25._tcp.' . $t, 'TLSA', $ctx['resolver'], $ctx['connector'], $ctx['deadline']);
            if ($j === null) return [dcCk('dane', 'info', null, ['unchecked'])];
            foreach ($j['Answer'] ?? [] as $a) if (($a['type'] ?? 0) === 52) { $has[] = $t; break; }
        }
        return [dcCk('dane', $has ? 'good' : 'info', $has ? implode(', ', $has) : null)];
    });
    $run->soft('dnsbl', 'email', fn() => dcDnsbl($ctx, $targets));
    return [];
}

/** DNS blacklists for the MX and web addresses. 127.0.0.x = listed; 127.255.255.x (Spamhaus: "your resolver is not allowed") = unknown, never "listed". */
function dcDnsbl(array $ctx, array $targets): array {
    $ips = [];
    foreach ($targets as [$t, $l]) foreach ($l as $ip) $ips[] = $ip;
    foreach ($ctx['ips'] ?? [] as $ip) $ips[] = $ip;
    $ips = array_slice(array_values(array_unique(array_filter($ips, fn($ip) => filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false))), 0, 4);
    if (!$ips) return [];
    $listed = []; $unknown = 0; $asked = 0;
    foreach ($ips as $ip) {
        $rev = implode('.', array_reverse(explode('.', $ip)));
        foreach (['zen.spamhaus.org', 'b.barracudacentral.org', 'bl.spamcop.net'] as $zone) {
            if (microtime(true) > $ctx['deadline'] - 3) break 2;
            $asked++;
            foreach (($ctx['resolver'])($rev . '.' . $zone, ['A'])['A'] ?? [] as $a) {
                if (strpos($a, '127.255.255.') === 0) $unknown++;
                elseif (strpos($a, '127.0.0.') === 0) $listed[] = "$ip@$zone";
            }
        }
    }
    if ($listed) return [dcCk('dnsbl', 'bad', implode(', ', array_unique($listed)), ['listed'])];
    return [dcCk('dnsbl', $unknown && $unknown >= $asked ? 'info' : 'good', null, $unknown ? ['unknown_answers'] : [])];
}

function dcSecEmail(array &$ctx, DcRun $run): array {
    $run->soft('email', 'email', fn() => dcEmailChecks($ctx['host'], $ctx['dns'], $ctx['resolver'], $ctx['connector'], $ctx['deadline']));
    return [];
}

function dcSecDomain(array &$ctx, DcRun $run): array {
    $run->soft('rdap', 'domain', fn() => dcRdapChecks($ctx['host'], $ctx['resolver'], $ctx['connector'], $ctx['deadline'], $ctx['now']));
    return [];
}

function dcSecCert(array &$ctx, DcRun $run): array {
    if (!$ctx['ips']) return [];
    $w = dcWebFetch($ctx);
    if (!$w['cert']) { $run->push('cert', [dcCk('cert_expiry', 'info', null, ['unchecked'])]); return []; }
    $c = dcGradeCert($w['cert'], $ctx['host'], $ctx['now']);
    $c['validity_days'] = $c['not_after'] && $c['not_before'] ? (int)floor(($c['not_after'] - $c['not_before']) / 86400) : 0;
    [$other, $oips] = dcOther($ctx);
    $run->soft('cert', 'cert', fn() => dcCertChecks($c, $oips ? $other : null, $ctx['now']));
    return ['cert' => $c];
}

function dcSecConnection(array &$ctx, DcRun $run): array {
    $extra = [];
    if (!$ctx['ips']) { $run->push('connection', [dcCk('no_website', 'info')]); return []; }
    $w = dcWebFetch($ctx); $connector = $ctx['connector']; $host = $ctx['host'];
    $resp = $w['resp'];
    if ($resp) {
        $hh = $resp['headers'] ?? [];
        $run->soft('connection', 'connection', fn() => dcConnectionChecks($w['first']['tls'] ?? null, $hh, isset($w['first']['ms']) ? (int)$w['first']['ms'] : null, max(0, count($w['hops']) - 1)));
        $run->soft('hsts_class', 'connection', fn() => dcHstsClass($hh));
    } else $run->push('connection', [dcCk('https', 'bad', null, [$w['err'] ?? 'connect'])]);
    if ($w['downgrade']) $run->push('connection', [dcCk('redirect_downgrade', 'bad', null, ['downgrade'])]);
    elseif ($resp && count($w['hops']) > 1) $run->push('connection', [dcCk('redirect_downgrade', 'good')]);
    if ($w['refused']) $run->push('connection', [dcCk('redirect_refused', 'info', null, [$w['refused']])]);
    $extra['hops'] = $w['hops'];
    // plain HTTP on port 80: does it send people to HTTPS? One HEAD, never followed
    if (!$run->near(2)) {
        $r = $connector($ctx['ips'][0], $host, 80, min(4.0, $ctx['deadline'] - microtime(true)));
        if (isset($r['error'])) { $extra['http'] = ['status' => 'unknown']; $run->push('connection', [dcCk('http_redirect', 'info', null, ['unchecked'])]); }
        else {
            $st = (int)($r['status'] ?? 0); $loc = (string)($r['headers']['location'] ?? '');
            $toHttps = in_array($st, [301, 302, 307, 308], true) && stripos($loc, 'https://') === 0;
            $extra['http'] = ['status' => $toHttps ? 'good' : 'warn', 'code' => $st];
            $run->push('connection', [dcCk('http_redirect', !$toHttps ? 'warn' : (in_array($st, [301, 308], true) ? 'good' : 'warn'), (string)$st, !$toHttps ? ['no_redirect'] : (in_array($st, [301, 308], true) ? [] : ['temporary']))]);
        }
    } else $run->skipped[] = 'http_redirect';
    // www <-> apex: one HEAD to the other name, on its own validated address
    [$other, $oips] = dcOther($ctx);
    if ($oips === false) $run->push('connection', [dcCk('www_consistency', 'info', null, ['not_public'])]);
    elseif ($oips) $run->soft('www', 'connection', function () use ($other, $oips, $connector, $ctx, $host) {
        $r = $connector($oips[0], $other, 443, min(4.0, $ctx['deadline'] - microtime(true)));
        if (isset($r['error'])) return [dcCk('www_consistency', 'warn', $other, ['unreachable'])];
        $lh = parse_url((string)($r['headers']['location'] ?? ''), PHP_URL_HOST);
        $st = (int)($r['status'] ?? 0);
        if ($st >= 300 && $st < 400 && is_string($lh) && in_array(strtolower($lh), [$host, $other], true)) return [dcCk('www_consistency', 'good', $other, ['redirects'])];
        return [dcCk('www_consistency', 'info', $other, [$st === 200 ? 'both_serve' : 'other_status'])];
    });
    $run->soft('tls_versions', 'connection', function () use ($ctx, $run, $connector, $host) {
        $o = [];
        foreach (['tlsv1.3' => 'tls13', 'tlsv1.2' => 'tls12', 'tlsv1.1' => 'tls11', 'tlsv1.0' => 'tls10', 'alpn' => 'alpn'] as $probe => $key) {
            if ($run->near(3)) { $o[] = dcCk($key, 'info', null, ['skipped']); continue; }
            $r = $connector($ctx['ips'][0], $host, 443, min(3.0, $ctx['deadline'] - microtime(true)), ['probe' => $probe]);
            $old = $probe === 'tlsv1.1' || $probe === 'tlsv1.0';
            if (isset($r['error'])) $o[] = dcCk($key, 'info', null, ['unchecked']);
            elseif ($probe === 'alpn') $o[] = dcCk($key, ($r['alpn'] ?? null) === 'h2' ? 'good' : 'info', $r['alpn'] ?? null);
            elseif (!empty($r['local']) && empty($r['ok'])) $o[] = dcCk($key, 'info', null, ['local_unsupported']);
            elseif ($old) $o[] = !empty($r['ok']) ? dcCk($key, 'bad', null, ['accepted']) : dcCk($key, 'good');
            else $o[] = !empty($r['ok']) ? dcCk($key, 'good') : dcCk($key, $probe === 'tlsv1.3' ? 'warn' : 'bad', null, ['not_supported']);
        }
        return $o;
    });
    return $extra;
}

function dcHstsClass(array $h): array {
    if (!isset($h['strict-transport-security'])) return [];
    $age = preg_match('/max-age\s*=\s*"?(\d+)/i', $h['strict-transport-security'], $m) ? (int)$m[1] : 0;
    if ($age === 0) return [dcCk('hsts_class', 'bad', '0', ['age_zero'])];
    if ($age < 604800) return [dcCk('hsts_class', 'warn', (string)$age, ['age_lt_week'])];
    if ($age < 15552000) return [dcCk('hsts_class', 'warn', (string)$age, ['age_lt_6m'])];
    return [dcCk('hsts_class', 'good', (string)$age, $age >= 31536000 ? ['age_1y'] : ['age_6m'])];
}

/** Checks on the front page headers that are not in dcGradeHeaders / dcGradeHeadersExtra: Permissions-Policy contents, CSP depth, CORS, reporting. */
function dcGradeHeadersDeep(array $h): array {
    $o = [];
    if (isset($h['permissions-policy'])) {
        $open = [];
        foreach (['camera', 'microphone', 'geolocation'] as $f) if (!preg_match('/(^|[\s,;])' . $f . '\s*=\s*\(\s*\)/i', $h['permissions-policy'])) $open[] = $f;
        $o[] = dcCk('permissions_detail', $open ? 'info' : 'good', null, array_map(fn($f) => 'not_disabled:' . $f, $open));
    }
    $csp = $h['content-security-policy'] ?? null;
    if ($csp !== null) {
        $d = [];
        foreach (explode(';', strtolower($csp)) as $p) { $t = preg_split('/\s+/', trim($p)); if ($t && $t[0] !== '') { $n = array_shift($t); $d[$n] ??= $t; } }
        $why = []; $st = 'good';
        foreach (['connect-src' => 'connect_wildcard', 'frame-src' => 'frame_wildcard'] as $dir => $code) if (in_array('*', $d[$dir] ?? [], true)) { $why[] = $code; $st = 'warn'; }
        if (!array_key_exists('upgrade-insecure-requests', $d)) { $why[] = 'no_upgrade'; if ($st === 'good') $st = 'info'; }
        $o[] = dcCk('csp_deep', $st, null, $why);
    }
    if (isset($h['content-security-policy-report-only'])) $o[] = $csp === null ? dcCk('csp_report_only', 'warn', null, ['report_only_only']) : dcCk('csp_report_only', 'info', null, ['report_only_too']);
    if (isset($h['access-control-allow-origin'])) {
        $ao = trim($h['access-control-allow-origin']); $cr = strtolower(trim($h['access-control-allow-credentials'] ?? '')) === 'true';
        $o[] = dcCk('cors', ($cr && ($ao === '*' || $ao === 'null')) ? 'bad' : 'info', dcCut($ao, 100), ($cr && ($ao === '*' || $ao === 'null')) ? ['wildcard_credentials'] : ($ao === '*' ? ['wildcard'] : []));
    }
    if (isset($h['link']) && stripos($h['link'], 'preload') !== false) $o[] = dcCk('link_preload', 'info', dcCut($h['link'], 120));
    $rep = array_values(array_filter(['reporting-endpoints', 'report-to', 'nel'], fn($k) => isset($h[$k])));
    if ($rep) $o[] = dcCk('reporting', 'info', implode(', ', $rep));
    return $o;
}

/** compression / Vary / ETag / charset from a GET of "/" whose body is never read (headers only). */
function dcGetHeaderChecks(?array $r): array {
    if ($r === null || isset($r['error'])) return [dcCk('compression', 'info', null, ['unchecked'])];
    if ((int)($r['status'] ?? 0) !== 200) return [dcCk('compression', 'info', (string)($r['status'] ?? ''), ['not_200'])];
    $h = $r['headers'] ?? []; $o = [];
    $enc = strtolower(trim($h['content-encoding'] ?? ''));
    $o[] = in_array($enc, ['br', 'gzip', 'zstd', 'deflate'], true) ? dcCk('compression', 'good', $enc) : dcCk('compression', 'warn', null, ['no_compression']);
    if ($enc !== '') $o[] = stripos($h['vary'] ?? '', 'accept-encoding') !== false ? dcCk('vary', 'good', dcCut($h['vary'], 100)) : dcCk('vary', 'warn', isset($h['vary']) ? dcCut($h['vary'], 100) : null, ['no_vary_encoding']);
    $o[] = dcCk('etag', 'info', isset($h['etag']) ? dcCut($h['etag'], 60) : null, isset($h['etag']) ? [] : ['absent']);
    $ct = (string)($h['content-type'] ?? '');
    if (stripos($ct, 'text/html') === 0) $o[] = stripos($ct, 'charset=') !== false ? dcCk('charset', 'good', dcCut($ct, 80)) : dcCk('charset', 'info', dcCut($ct, 80), ['no_charset']);
    return $o;
}

function dcSecHeaders(array &$ctx, DcRun $run): array {
    if (!$ctx['ips']) return [];
    $w = dcWebFetch($ctx);
    $resp = $w['resp'];
    $web = ['error' => $resp ? null : ($w['err'] ?? 'connect'), 'redirect_refused' => $w['refused'], 'hops' => $w['hops'], 'status_code' => $resp['status'] ?? null,
        'checks' => $resp ? dcGradeHeaders($resp['headers'] ?? []) : []];
    if ($resp) {
        $hh = $resp['headers'];
        $run->push('headers', $web['checks']);
        $run->soft('headers', 'headers', fn() => dcGradeHeadersExtra($hh, $resp['cookies'] ?? (isset($hh['set-cookie']) ? [$hh['set-cookie']] : [])));
        $run->soft('headers_deep', 'headers', fn() => dcGradeHeadersDeep($hh));
        $run->soft('get', 'headers', function () use ($ctx, $w) {
            $r = ($ctx['connector'])($w['curIps'][0], $w['cur'], 443, min(4.0, $ctx['deadline'] - microtime(true)), ['method' => 'GET', 'path' => '/', 'body_max' => 0, 'accept_enc' => true]);
            return dcGetHeaderChecks($r);
        });
    }
    return ['web' => $web];
}

function dcSecTlsx(array &$ctx, DcRun $run): array {
    if (!$ctx['ips']) return [];
    $ip = $ctx['ips'][0]; $host = $ctx['host']; $connector = $ctx['connector'];
    $p = function (string $kind) use ($ctx, $ip, $host, $connector, $run) { return $run->near(3) ? ['error' => 'skipped'] : $connector($ip, $host, 443, min(3.0, $ctx['deadline'] - microtime(true)), ['probe' => $kind]); };
    $run->soft('tls_fs', 'connection', function () use ($p) {
        $fs = $p('c_fs'); $nofs = $p('c_nofs');
        if (isset($fs['error']) || isset($nofs['error'])) return [dcCk('tls_fs', 'info', null, ['unchecked'])];
        if (!empty($fs['local']) && empty($fs['ok'])) return [dcCk('tls_fs', 'info', null, ['local_unsupported'])];
        if (!empty($fs['ok'])) return [!empty($nofs['ok']) ? dcCk('tls_fs', 'warn', null, ['non_fs_accepted']) : dcCk('tls_fs', 'good')];
        return [!empty($nofs['ok']) ? dcCk('tls_fs', 'bad', null, ['no_fs']) : dcCk('tls_fs', 'info', null, ['tls12_refused'])];
    });
    $run->soft('weak_ciphers', 'connection', function () use ($p) {
        $o = [];
        foreach (['c_3des' => ['tls_3des', 'warn'], 'c_rc4' => ['tls_rc4', 'bad'], 'c_null' => ['tls_null', 'bad'], 'c_export' => ['tls_export', 'bad'], 'c_cbc' => ['tls_cbc', 'info']] as $kind => [$key, $badStatus]) {
            $r = $p($kind);
            if (isset($r['error'])) $o[] = dcCk($key, 'info', null, ['unchecked']);
            elseif (!empty($r['local']) && empty($r['ok'])) $o[] = dcCk($key, 'info', null, ['local_unsupported']);
            elseif (!empty($r['ok'])) $o[] = dcCk($key, $badStatus, null, ['accepted']);
            else $o[] = dcCk($key, 'good');
        }
        return $o;
    });
    return [];
}

function dcSecHttpx(array &$ctx, DcRun $run): array {
    if (!$ctx['ips']) return [];
    $w = dcWebFetch($ctx); $connector = $ctx['connector'];
    if (!$w['resp']) return [];
    $cur = $w['cur']; $cips = $w['curIps'];
    $run->soft('methods', 'headers', function () use ($ctx, $connector, $cur, $cips) {
        $o = [];
        $t = $connector($cips[0], $cur, 443, min(4.0, $ctx['deadline'] - microtime(true)), ['method' => 'TRACE']);
        if (isset($t['error'])) $o[] = dcCk('trace', 'info', null, ['unchecked']);
        else { $st = (int)($t['status'] ?? 0); $o[] = $st === 200 ? dcCk('trace', 'bad', '200', ['trace_enabled']) : (in_array($st, [400, 403, 404, 405, 501], true) ? dcCk('trace', 'good', (string)$st) : dcCk('trace', 'info', (string)$st)); }
        if (microtime(true) < $ctx['deadline'] - 3) {
            $r = $connector($cips[0], $cur, 443, min(4.0, $ctx['deadline'] - microtime(true)), ['method' => 'OPTIONS']);
            if (!isset($r['error']) && isset($r['headers']['allow'])) $o[] = dcCk('options_allow', stripos($r['headers']['allow'], 'TRACE') !== false ? 'warn' : 'info', dcCut($r['headers']['allow'], 120), stripos($r['headers']['allow'], 'TRACE') !== false ? ['trace_listed'] : []);
        }
        return $o;
    });
    $run->soft('bare_ip', 'connection', function () use ($ctx, $connector) {
        $r = $connector($ctx['ips'][0], $ctx['host'], 443, min(4.0, $ctx['deadline'] - microtime(true)), ['bare' => true]);
        if (isset($r['error'])) return [dcCk('bare_ip', 'info', null, ['refuses'])];
        $cn = (string)($r['cert']['cn'] ?? '');
        return [dcCk('bare_ip', 'info', trim((string)($r['status'] ?? '') . ($cn !== '' ? ' / cert ' . $cn : '')), (int)($r['status'] ?? 0) === 200 ? ['serves_site'] : ['refuses'])];
    });
    $v6 = array_values(array_filter($ctx['ips'], fn($i) => strpos($i, ':') !== false));
    if ($v6) $run->soft('ipv6_reach', 'connection', function () use ($ctx, $connector, $v6) {
        $r = $connector($v6[0], $ctx['host'], 443, min(4.0, $ctx['deadline'] - microtime(true)));
        return [isset($r['error']) ? dcCk('ipv6_reach', 'info', null, ['unreachable_from_here']) : dcCk('ipv6_reach', 'good')];
    });
    return [];
}

/** Existence and content type of a few well-known files (HEAD), plus the three small bodies we may read: security.txt (4 KB), robots.txt (8 KB). Nothing else. */
function dcFileChecks(string $host, array $ips, callable $connector, float $deadline): array {
    $o = [];
    $files = ['security_txt' => ['/.well-known/security.txt', '#^text/plain#i'], 'robots' => ['/robots.txt', '#^text/plain#i'], 'sitemap' => ['/sitemap.xml', '#xml#i'],
        'change_password' => ['/.well-known/change-password', null], 'favicon' => ['/favicon.ico', '#^image/#i'], 'ads_txt' => ['/ads.txt', '#^text/plain#i'], 'humans_txt' => ['/humans.txt', '#^text/plain#i']];
    $head = function (string $path) use ($host, $ips, $connector, $deadline) {
        $left = $deadline - microtime(true);
        return $left <= 1 ? ['error' => 'skipped'] : $connector($ips[0], $host, 443, min(4.0, $left), ['method' => 'HEAD', 'path' => $path]);
    };
    $ok = [];
    foreach ($files as $key => [$path, $ct]) {
        $r = $head($path);
        if (isset($r['error'])) { $o[] = dcCk($key, 'info', null, [$r['error'] === 'skipped' ? 'skipped' : 'unchecked']); continue; }
        $st = (int)($r['status'] ?? 0); $type = (string)($r['headers']['content-type'] ?? '');
        if ($st >= 200 && $st < 300) {
            $good = $ct === null || preg_match($ct, $type);
            $ok[$key] = $good;
            $o[] = in_array($key, ['ads_txt', 'humans_txt'], true) ? dcCk($key, 'info', dcCut($type, 80) ?: (string)$st, $good ? ['present'] : ['wrong_type']) : dcCk($key, $good ? 'good' : 'warn', dcCut($type, 80) ?: (string)$st, $good ? [] : ['wrong_type']);
        } elseif ($st >= 300 && $st < 400) $o[] = dcCk($key, 'info', (string)$st, ['redirects']);
        else $o[] = dcCk($key, 'info', (string)$st, ['absent']);
    }
    // web manifest: any of three well-known names
    $found = null;
    foreach (['/manifest.json', '/manifest.webmanifest', '/site.webmanifest'] as $mp) {
        $r = $head($mp);
        if (!isset($r['error']) && (int)($r['status'] ?? 0) >= 200 && (int)($r['status'] ?? 0) < 300) { $found = $mp; break; }
    }
    $o[] = dcCk('manifest', 'info', $found, $found ? ['present'] : ['absent']);
    // security.txt: Contact / Expires / Policy (a 4 KB body, only if the HEAD said it is a text file)
    if (!empty($ok['security_txt']) && $deadline - microtime(true) > 2) {
        $r = $connector($ips[0], $host, 443, min(4.0, $deadline - microtime(true)), ['method' => 'GET', 'path' => '/.well-known/security.txt', 'body_max' => 4096]);
        $b = (string)($r['body'] ?? '');
        if ($b !== '') {
            $o[] = preg_match('/^contact:\s*\S+/mi', $b) ? dcCk('security_txt_contact', 'good') : dcCk('security_txt_contact', 'warn', null, ['no_contact']);
            if (preg_match('/^expires:\s*(\S+)/mi', $b, $m) && ($t = strtotime($m[1]))) {
                $days = (int)floor(($t - time()) / 86400);
                $o[] = $days < 0 ? dcCk('security_txt_expires', 'bad', (string)$days, ['expired']) : ($days < 30 ? dcCk('security_txt_expires', 'warn', (string)$days, ['expires_soon']) : dcCk('security_txt_expires', 'good', (string)$days));
            } else $o[] = dcCk('security_txt_expires', 'warn', null, ['no_expires']);
            if (preg_match('/^policy:\s*(\S+)/mi', $b, $m)) $o[] = dcCk('security_txt_policy', 'info', dcCut($m[1], 120));
        }
    }
    // robots.txt: does it point to a sitemap? (only the "Sitemap:" lines are read; the URLs are never fetched)
    if (!empty($ok['robots']) && $deadline - microtime(true) > 2) {
        $r = $connector($ips[0], $host, 443, min(4.0, $deadline - microtime(true)), ['method' => 'GET', 'path' => '/robots.txt', 'body_max' => 8192]);
        $b = (string)($r['body'] ?? '');
        if ($b !== '') { $n = preg_match_all('/^sitemap:\s*(\S+)/mi', $b, $m); $o[] = $n ? dcCk('robots_sitemap', 'good', dcCut($m[1][0], 120), $n > 1 ? ['several'] : []) : dcCk('robots_sitemap', 'info', null, ['absent']); }
    }
    return $o;
}

function dcSecFiles(array &$ctx, DcRun $run): array {
    if (!$ctx['ips']) return [];
    $w = dcWebFetch($ctx);
    $run->soft('files', 'files', fn() => dcFileChecks($w['cur'], $w['curIps'], $ctx['connector'], $ctx['deadline']));
    return [];
}

/** One section: ['checks' => [...], 'extra' => [...]]. Unknown names return an empty result. */
function dcSection(string $name, array &$ctx): array {
    $ctx['deadline'] = microtime(true) + 25;
    $run = new DcRun($ctx['deadline']);
    $fn = ['dns' => 'dcSecDns', 'domain' => 'dcSecDomain', 'email' => 'dcSecEmail', 'nsauth' => 'dcSecNsauth', 'mailsrv' => 'dcSecMailsrv', 'cert' => 'dcSecCert',
        'connection' => 'dcSecConnection', 'headers' => 'dcSecHeaders', 'tlsx' => 'dcSecTlsx', 'httpx' => 'dcSecHttpx', 'files' => 'dcSecFiles'][$name] ?? null;
    if ($fn === null) return ['checks' => [], 'extra' => []];
    $extra = [];
    try { $extra = $fn($ctx, $run); } catch (Throwable $e) { $run->failed[] = $name; }
    return ['checks' => $run->finish(), 'extra' => $extra];
}

function dcSummary(array $checks): array {
    $s = array_fill_keys(['good', 'warn', 'bad', 'missing', 'info'], 0);
    foreach ($checks as $c) $s[$c['status']] = ($s[$c['status']] ?? 0) + 1;
    $den = $s['good'] + $s['warn'] + $s['bad'] + $s['missing'];
    $s['score'] = $den ? (int)round(100 * ($s['good'] + 0.5 * $s['warn']) / $den) : 0;
    return $s;
}

/** Everything in one go (used by the tests and anywhere a single report is wanted); the web page calls the sections one by one instead. */
function dcCheck(string $input, ?callable $resolver = null, ?callable $connector = null, ?int $now = null): array {
    $ctx = dcCtx($input, $resolver, $connector, $now);
    if (isset($ctx['refused'])) return $ctx;
    $rep = ['success' => true, 'host' => $ctx['host'], 'dns' => ['records' => $ctx['dns'], 'checks' => dcGradeDns($ctx['dns'], true)], 'cert' => null, 'web' => null, 'http' => null, 'checks' => [], 'summary' => null];
    foreach (DC_SECTIONS as $s) {
        $r = dcSection($s, $ctx);
        $rep['checks'] = array_merge($rep['checks'], $r['checks']);
        foreach ($r['extra'] as $k => $v) $rep[$k] = $v;
    }
    $rep['summary'] = dcSummary($rep['checks']);
    return $rep;
}
