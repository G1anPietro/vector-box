<?php
// public/api/cofano.php — data for the public "Under the hood" page (pages/cofano.php). GET only, no session, no cookie.
//   ?action=probe  real server timings of THIS request (PHP total, DB open, one query), also as a Server-Timing header.
//                  Its PHP time goes into data/cofano_times.json (the last COFANO_SAMPLES numbers, nothing else).
//   ?action=live   anonymous aggregates, cached COFANO_CACHE_TTL seconds: visits per minute and people active now (from the
//                  visitors table: counts only), PHP avg/p95 of the recent probes, DB size, server uptime, PHP/SQLite version,
//                  and the last 30 minutes of visits as generic categories (game, notes...) for the "rain". Never a path,
//                  an IP, a name or anything from the attacks panel or the admin log.
require_once __DIR__ . '/rate_limiter.php';

const COFANO_SAMPLES = 200;
const COFANO_CACHE_TTL = 5;

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

/** A visited path -> a generic category (the only thing about a page that ever leaves this file). */
function cofanoCategory(string $path): string {
    if (preg_match('#^/pages/appunti#', $path)) return 'notes';
    if (preg_match('#^/pages/[a-z0-9_-]+\.html#', $path) || preg_match('#^/pages/(giochi|classifiche)\.php#', $path)) return 'game';
    if (preg_match('#^/pages/strumenti\.php#', $path)) return 'tool';
    if (preg_match('#^/pages/(reader|wikipedia)\.php#', $path)) return 'library';
    if ($path === '/desktop.php' || $path === '/pages/chat.php') return 'desktop';
    return 'page';
}

/** Category counts of the visit lines (tab separated: date time, ip, user, page, ...) newer than $since. Reads columns 0 and 3 only. */
function cofanoRain(array $lines, string $since): array {
    $n = ['page' => 0, 'game' => 0, 'notes' => 0, 'tool' => 0, 'library' => 0, 'desktop' => 0];
    foreach ($lines as $l) {
        $c = explode("\t", $l);
        if (count($c) < 4 || $c[0] < $since) continue;
        $n[cofanoCategory($c[3])]++;
    }
    return $n;
}

/** The last ~64 KB of data/visits.log as lines (a tiny site: that is well over 30 minutes). */
function cofanoLogTail(string $file): array {
    $size = @filesize($file);
    if (!$size) return [];
    $txt = (string)@file_get_contents($file, false, null, max(0, $size - 65536));
    $lines = explode("\n", $txt);
    if ($size > 65536) array_shift($lines);   // the first one is cut
    return array_filter($lines);
}

/** Nearest-rank percentile of an ascending list. */
function cofanoPct(array $sorted, float $p): float {
    return $sorted ? $sorted[max(0, (int)ceil($p / 100 * count($sorted)) - 1)] : 0.0;
}

$action = (string)($_GET['action'] ?? '');
$data = dirname(__DIR__, 2) . '/data';
if ($_SERVER['REQUEST_METHOD'] !== 'GET') jsonFail('method', 'GET only', 405);

try {
    if ($action === 'probe') {
        if (!checkRateLimit('cofano_probe', 20, 60, null, false)) jsonFail('slow_down', 'Too many requests', 429);
        $t = microtime(true);
        $db = getDbConnection(true);   // a fresh connection, so "open" is really measured
        $open = microtime(true) - $t;
        $t = microtime(true);
        $db->query('SELECT COUNT(*) FROM sqlite_master')->fetchColumn();
        $query = microtime(true) - $t;
        $php = microtime(true) - (float)$_SERVER['REQUEST_TIME_FLOAT'];
        $ms = fn(float $s) => round($s * 1000, 2);

        $f = @fopen($data . '/cofano_times.json', 'c+');
        if ($f && flock($f, LOCK_EX)) {
            $old = json_decode((string)stream_get_contents($f), true);
            $times = array_slice(array_merge(is_array($old) ? $old : [], [$ms($php)]), -COFANO_SAMPLES);
            ftruncate($f, 0); rewind($f); fwrite($f, json_encode($times));
            flock($f, LOCK_UN);
        }
        if ($f) fclose($f);

        header(sprintf('Server-Timing: php;dur=%.2f;desc="PHP", db;dur=%.2f;desc="SQLite open", query;dur=%.2f;desc="SQLite query"', $ms($php), $ms($open), $ms($query)));
        jsonResponse(['success' => true, 'php_ms' => $ms($php), 'db_open_ms' => $ms($open), 'query_ms' => $ms($query)]);
    }

    if ($action === 'live') {
        if (!checkRateLimit('cofano_live', 30, 60, null, false)) jsonFail('slow_down', 'Too many requests', 429);
        $cache = $data . '/cofano_cache.json';
        $hit = @filemtime($cache) > time() - COFANO_CACHE_TTL ? json_decode((string)@file_get_contents($cache), true) : null;
        if (is_array($hit)) jsonResponse($hit);

        $db = getDbConnection();
        $now = time();
        $count = fn(string $sql) => (int)$db->query($sql)->fetchColumn();
        $times = json_decode((string)@file_get_contents($data . '/cofano_times.json'), true);
        $times = is_array($times) ? array_map('floatval', $times) : [];
        sort($times);
        $uptime = @file_get_contents('/proc/uptime');
        $sqlite = (string)$db->query('SELECT sqlite_version()')->fetchColumn();

        $out = [
            'success' => true,
            'generated_at' => $now,
            'visits_per_min' => round($count('SELECT COUNT(*) FROM visitors WHERE last_new > ' . ($now - 3600)) / 60, 2),
            'active_now' => $count('SELECT COUNT(*) FROM visitors WHERE last_seen > ' . ($now - 300)),
            'php_avg_ms' => $times ? round(array_sum($times) / count($times), 2) : null,
            'php_p95_ms' => $times ? cofanoPct($times, 95) : null,
            'php_samples' => count($times),
            'db_bytes' => (int)@filesize($data . '/vector_uplink.sqlite'),
            'uptime_s' => $uptime === false ? null : (int)floatval($uptime),
            'php_version' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
            'sqlite_version' => implode('.', array_slice(explode('.', $sqlite), 0, 2)),
            'rain' => cofanoRain(cofanoLogTail($data . '/visits.log'), date('Y-m-d H:i:s', $now - 1800)),
        ];
        @file_put_contents($cache, json_encode($out), LOCK_EX);
        jsonResponse($out);
    }

    jsonFail('bad_action', 'Unknown action', 400);
} catch (Throwable $e) {
    failInternal('COFANO', $e);
}
