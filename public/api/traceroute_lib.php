<?php
// public/api/traceroute_lib.php — the pure parts of the packet map (admin statistics): the fixed list of targets, the parser of
// traceroute / tracepath / mtr output, the public-address test and the country centroid used to put a hop on the map.
// No request handling here (that is traceroute.php), so the tests can call these functions directly.
require_once __DIR__ . '/helpers.php';

/** The only targets besides the visitor: id => [name, address]. The user never types an address. Anycast: the path ends at the nearest copy. */
const TRACEROUTE_TARGETS = [
    'cloudflare' => ['Cloudflare DNS', '1.1.1.1'],
    'google' => ['Google DNS', '8.8.8.8'],
    'quad9' => ['Quad9 DNS', '9.9.9.9'],
    'opendns' => ['OpenDNS', '208.67.222.222'],
    'ripe' => ['RIPE NCC (Amsterdam)', '193.0.14.129'],
    'wikimedia' => ['Wikimedia', '208.80.154.224'],
];

/** True for a valid, globally routable address (no private, loopback, link-local or reserved range, v4 or v6). */
function tracerouteIsPublicIp(string $ip): bool {
    return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
}

/**
 * Reads the text printed by `traceroute -n`, `tracepath -n` or `mtr -r -n` and returns the hops:
 * [['n' => 1, 'ip' => '192.168.1.1'|null, 'ms' => 0.5|null], ...]. A hop that did not answer ("*", "no reply", "???") has ip null.
 * Lines that are not hops (headers, "[LOCALHOST]", "Resume") are ignored. Never throws.
 */
function tracerouteParse(string $out): array {
    $hops = [];
    foreach (preg_split('/\r?\n/', $out) as $line) {
        $n = null; $rest = '';
        if (preg_match('/^\s*(\d{1,3})\.\|--\s+(\S+)\s+[\d.]+%\s+\d+\s+([\d.]+)/', $line, $m)) {          // mtr report
            $hops[$m[1]] ??= ['n' => (int)$m[1], 'ip' => filter_var($m[2], FILTER_VALIDATE_IP) ? $m[2] : null, 'ms' => $m[2] === '???' ? null : (float)$m[3]];
            continue;
        }
        if (preg_match('/^\s*(\d{1,3})\??:\s+(.*)$/', $line, $m)) { $n = (int)$m[1]; $rest = $m[2]; }       // tracepath
        elseif (preg_match('/^\s*(\d{1,3})\s+(\S.*)$/', $line, $m)) { $n = (int)$m[1]; $rest = $m[2]; }     // traceroute
        if ($n === null || $n < 1 || $n > 64) continue;
        $tok = preg_split('/\s+/', trim($rest))[0] ?? '';
        $ip = filter_var(trim($tok, '()'), FILTER_VALIDATE_IP) ? trim($tok, '()') : null;
        if ($ip === null && $tok !== '*' && stripos($rest, 'no reply') !== 0) continue;                     // "[LOCALHOST]", "Resume: ..." and so on
        $ms = $ip !== null && preg_match('/([\d.]+)\s*ms/', $rest, $t) ? (float)$t[1] : null;
        if (!isset($hops[$n]) || ($hops[$n]['ip'] === null && $ip !== null)) $hops[$n] = ['n' => $n, 'ip' => $ip, 'ms' => $ms];
    }
    ksort($hops);
    return array_values($hops);
}

/**
 * Centre of a country on the map (the world.json coordinates): the middle of the bounding box of its biggest piece, so that
 * islands and far territories (Alaska, Hawaii, French Guiana...) do not drag the point into the sea. Null if the country is not drawn.
 */
function tracerouteCentroid(string $cc, array $map): ?array {
    $d = $map['countries'][$cc]['d'] ?? null;
    if (!is_string($d)) return null;
    $best = null; $bestArea = -1.0;
    foreach (preg_split('/(?=M)/', $d, -1, PREG_SPLIT_NO_EMPTY) as $piece) {
        if (!preg_match_all('/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/', $piece, $p, PREG_SET_ORDER)) continue;
        $xs = array_map(fn($q) => (float)$q[1], $p); $ys = array_map(fn($q) => (float)$q[2], $p);
        $area = (max($xs) - min($xs)) * (max($ys) - min($ys));
        if ($area > $bestArea) { $bestArea = $area; $best = [round((min($xs) + max($xs)) / 2, 1), round((min($ys) + max($ys)) / 2, 1)]; }
    }
    return $best;
}

/** Adds the country and the map point to every hop. Private or reserved addresses are marked and get no place. $lookup: ip => country code|null. */
function tracerouteLocate(array $hops, callable $lookup, array $map): array {
    foreach ($hops as &$h) {
        $h['private'] = $h['ip'] !== null && !tracerouteIsPublicIp($h['ip']);
        $h['cc'] = $h['ip'] !== null && !$h['private'] ? $lookup($h['ip']) : null;
        $c = $h['cc'] !== null ? tracerouteCentroid($h['cc'], $map) : null;
        $h['x'] = $c[0] ?? null; $h['y'] = $c[1] ?? null;
        $h['country'] = $h['cc'] !== null ? ($map['countries'][$h['cc']]['n'] ?? $h['cc']) : null;
    }
    return $hops;
}

/**
 * The command to run, as an argument list (no shell is involved, so nothing in it can be interpreted), or null if the server has no tool.
 * Every value comes from a fixed list or from a validated address.
 */
function tracerouteCommand(string $ip, ?array $paths = null): ?array {
    $paths ??= ['traceroute' => '/usr/bin/traceroute', 'tracepath' => '/usr/bin/tracepath', 'mtr' => '/usr/bin/mtr'];
    $v6 = strpos($ip, ':') !== false;
    foreach ($paths as $tool => $bin) {
        if (!is_executable($bin)) continue;
        if ($tool === 'traceroute') return [$bin, $v6 ? '-6' : '-4', '-n', '-q', '1', '-w', '1', '-m', '20', $ip];
        if ($tool === 'tracepath') return [$bin, $v6 ? '-6' : '-4', '-n', '-m', '20', $ip];
        return [$bin, $v6 ? '-6' : '-4', '-r', '-n', '-c', '1', '-m', '20', $ip];
    }
    return null;
}

/** Runs the command and returns [output, timedOut]. Stops it after $seconds. */
function tracerouteExec(array $cmd, int $seconds = 18): array {
    $p = @proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($p)) return ['', false];
    stream_set_blocking($pipes[1], false);
    $out = ''; $end = microtime(true) + $seconds; $timedOut = false;
    while (true) {
        $out .= (string)fread($pipes[1], 8192);
        $st = proc_get_status($p);
        if (!$st['running']) { $out .= (string)stream_get_contents($pipes[1]); break; }
        if (microtime(true) > $end) { $timedOut = true; proc_terminate($p, 9); break; }
        usleep(50000);
    }
    fclose($pipes[1]); fclose($pipes[2]); proc_close($p);
    return [substr($out, 0, 20000), $timedOut];
}
