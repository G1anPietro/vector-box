<?php
// public/api/traceroute.php — the packet map of the admin statistics: the path from this server to the visitor or to one site of a fixed list.
//   POST {target: 'me' | cloudflare | google | quad9 | opendns | ripe | wikimedia}
//   -> {success, target, label, hops: [{n, ip|null, ms|null, private, cc|null, country|null, x|null, y|null}], partial, tool}
// Admin only, CSRF, tight rate limit, one run at a time, 18 s at most. The target is NEVER free text: a fixed list, or the caller's own
// address (from getClientIp()) when it is public. Places come from the local country database only (api/geoip.php): a hop is put on the
// middle of its country, no address is sent to any outside service. Tests can set TRACEROUTE_FAKE_FILE in .env (a file with the output
// of traceroute; "none" = this server has no tool) so that no real packet is sent.
require_once __DIR__ . '/traceroute_lib.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/geoip.php';

initSession();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') jsonFail('method', 'POST only', 405);
requireCsrf();
requireAdmin();
if (!checkRateLimit('traceroute', 3, 60) || !checkRateLimit('traceroute_all', 6, 60, 'all')) jsonFail('slow_down', 'Too many traces: wait a minute', 429);

$in = readJsonBody();
$target = is_string($in['target'] ?? null) ? $in['target'] : '';
if ($target === 'me') {
    $ip = getClientIp();
    if (!tracerouteIsPublicIp($ip)) jsonFail('private_ip', 'Your address is on a private or reserved network: it cannot be traced from the internet.', 422);
    $label = 'me';
} elseif (isset(TRACEROUTE_TARGETS[$target])) {
    [$label, $ip] = TRACEROUTE_TARGETS[$target];
} else {
    jsonFail('bad_target', 'Unknown target', 400);
}

try {
    $fake = envValue('TRACEROUTE_FAKE_FILE');
    $timedOut = false; $tool = 'traceroute';
    if ($fake !== null && $fake !== '') {
        $out = $fake === 'none' ? null : (string)@file_get_contents($fake);
        if ($out === null) jsonFail('no_tool', 'This server has no traceroute, tracepath or mtr installed.', 503);
    } else {
        $cmd = tracerouteCommand($ip);
        if ($cmd === null) jsonFail('no_tool', 'This server has no traceroute, tracepath or mtr installed.', 503);
        $tool = basename($cmd[0]);
        $lock = fopen(dirname(__DIR__, 2) . '/data/traceroute.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) jsonFail('busy', 'Another trace is running: try again in a few seconds.', 429);
        [$out, $timedOut] = tracerouteExec($cmd, 18);
        flock($lock, LOCK_UN); fclose($lock);
    }
    $hops = tracerouteParse($out);
    if (!$hops) jsonFail('no_result', 'The trace gave no result: the server may not be allowed to send these packets.', 502);
    $map = json_decode((string)@file_get_contents(__DIR__ . '/../assets/stats/world.json'), true) ?: ['countries' => []];
    $hops = tracerouteLocate($hops, fn($a) => geoipLookup($a), $map);
    jsonResponse(['success' => true, 'target' => $target, 'label' => $label, 'hops' => $hops, 'partial' => $timedOut, 'tool' => $tool, 'geo' => is_file(geoipFile())]);
} catch (Throwable $e) {
    failInternal('TRACEROUTE', $e);
}
