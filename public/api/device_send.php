<?php
// public/api/device_send.php — two devices of the same account find each other, then send files straight to one another (pages/manda.php, js/manda.js).
// No file, name of a file or size comes here: only who has the page open, and the two messages of WebRTC with the addresses of the devices. A message is
// deleted when it is delivered, and in any case after SEND_KEEP seconds.
//
// POST {action:"here", dev, name}     -> {devices: [{dev, name}], signals: [{from, body}]}: I am here; who else is, and what they sent me
// POST {action:"signal", dev, to, body}
// POST {action:"bye", dev}            the page was closed
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

const SEND_SEEN = 10;       // seconds without a word: the page was closed
const SEND_KEEP = 120;
const SEND_BODY = 20000;
const SEND_WAITING = 20;    // messages, and devices, of one account

initSession();
requireLogin();
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
requireCsrf();
$me = (int)$_SESSION['user_id'];

try {
    if (!checkRateLimit('device_send', 2000, 600, (string)$me)) jsonFail('slow_down', 'RATE_LIMIT: Too many requests, try again later', 429);
    $in = readJsonBody();
    $id = fn(string $k): string => is_string($in[$k] ?? null) && preg_match('/^[0-9a-f]{16}$/D', $in[$k]) ? $in[$k] : jsonFail('bad', 'Invalid parameters');
    $dev = $id('dev');
    $db = getDbConnection();
    $now = time();
    $run = function (string $sql, array $p) use ($db, $me): PDOStatement { $st = $db->prepare($sql); $st->execute([':u' => $me] + $p); return $st; };

    if (($in['action'] ?? '') === 'here') {
        $name = is_string($in['name'] ?? null) ? textCut(trim($in['name']), 40) : '';
        if ($name === '') jsonFail('bad', 'Invalid parameters');
        $db->exec('BEGIN IMMEDIATE');
        $db->prepare('DELETE FROM send_signals WHERE created_at < :t')->execute([':t' => $now - SEND_KEEP]);
        $db->prepare('DELETE FROM send_devices WHERE seen < :t')->execute([':t' => $now - SEND_SEEN]);
        $run('INSERT INTO send_devices (user_id, dev, name, seen) VALUES (:u, :d, :n, :t) ON CONFLICT(user_id, dev) DO UPDATE SET name = :n, seen = :t', [':d' => $dev, ':n' => $name, ':t' => $now]);
        $devices = $run('SELECT dev, name FROM send_devices WHERE user_id = :u AND dev != :d ORDER BY name, dev LIMIT ' . SEND_WAITING, [':d' => $dev])->fetchAll();
        $signals = $run('SELECT sender AS "from", body FROM send_signals WHERE user_id = :u AND dev = :d ORDER BY id', [':d' => $dev])->fetchAll();
        if ($signals) $run('DELETE FROM send_signals WHERE user_id = :u AND dev = :d', [':d' => $dev]);
        $db->exec('COMMIT');
        jsonResponse(['success' => true, 'devices' => $devices, 'signals' => $signals]);
    }

    if (($in['action'] ?? '') === 'bye') {
        $run('DELETE FROM send_devices WHERE user_id = :u AND dev = :d', [':d' => $dev]);
        jsonResponse(['success' => true]);
    }
    if (($in['action'] ?? '') !== 'signal' || !is_string($in['body'] ?? null) || $in['body'] === '' || strlen($in['body']) > SEND_BODY) jsonFail('bad', 'Invalid parameters');
    $to = $id('to');
    if (!$run('SELECT 1 FROM send_devices WHERE user_id = :u AND dev = :d AND seen >= :t', [':d' => $to, ':t' => $now - SEND_SEEN])->fetchColumn()) jsonFail('gone', 'That device is not there any more', 404);
    if ($run('SELECT COUNT(*) FROM send_signals WHERE user_id = :u', [])->fetchColumn() >= SEND_WAITING) jsonFail('slow_down', 'RATE_LIMIT: Too many requests, try again later', 429);
    $run('INSERT INTO send_signals (user_id, dev, sender, body, created_at) VALUES (:u, :d, :s, :b, :t)', [':d' => $to, ':s' => $dev, ':b' => $in['body'], ':t' => $now]);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->exec('ROLLBACK');
    failInternal('DEVICE_SEND', $e);
}
