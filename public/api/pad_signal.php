<?php
// public/api/pad_signal.php — a phone and the computer it plays on find each other (pages/telecomando.php, js/telecomando.js); after that they talk without the server.
// No account: who has the code of the QR is in. Only the two messages of WebRTC pass here, deleted when delivered and in any case after PAD_KEEP seconds.
//
// POST {action:"take", room, dev}            -> {signals: [{from, body}]}: what is there for me
// POST {action:"signal", room, dev, to, body}
// room, dev, to = 16 hexadecimal digits
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

const PAD_KEEP = 60;
const PAD_BODY = 20000;
const PAD_WAITING = 20;    // messages of one room

initSession();
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
requireCsrf();

try {
    if (!checkRateLimit('pad_signal', 3000, 600)) jsonFail('slow_down', 'RATE_LIMIT: Too many requests, try again later', 429);   // friends in one house share the address
    $in = readJsonBody();
    $id = fn(string $k): string => is_string($in[$k] ?? null) && preg_match('/^[0-9a-f]{16}$/D', $in[$k]) ? $in[$k] : jsonFail('bad', 'Invalid parameters');
    $room = $id('room');
    $dev = $id('dev');
    $db = getDbConnection();
    $now = time();
    $run = function (string $sql, array $p) use ($db, $room): PDOStatement { $st = $db->prepare($sql); $st->execute([':r' => $room] + $p); return $st; };

    if (($in['action'] ?? '') === 'take') {
        // Asked every second or two: it writes only when there is something
        $signals = $run('SELECT id, sender AS "from", body FROM pad_signals WHERE room = :r AND dev = :d AND created_at >= :t ORDER BY id', [':d' => $dev, ':t' => $now - PAD_KEEP])->fetchAll();
        if ($signals) $run('DELETE FROM pad_signals WHERE room = :r AND dev = :d AND id <= :i', [':d' => $dev, ':i' => (int)end($signals)['id']]);
        jsonResponse(['success' => true, 'signals' => array_map(fn($s) => ['from' => $s['from'], 'body' => $s['body']], $signals)]);
    }
    if (($in['action'] ?? '') !== 'signal' || !is_string($in['body'] ?? null) || $in['body'] === '' || strlen($in['body']) > PAD_BODY) jsonFail('bad', 'Invalid parameters');
    $to = $id('to');
    $db->prepare('DELETE FROM pad_signals WHERE created_at < :t')->execute([':t' => $now - PAD_KEEP]);
    $run('DELETE FROM pad_signals WHERE room = :r AND dev = :d AND sender = :s', [':d' => $to, ':s' => $dev]);   // a new try replaces the old one
    if ($run('SELECT COUNT(*) FROM pad_signals WHERE room = :r', [])->fetchColumn() >= PAD_WAITING) jsonFail('slow_down', 'RATE_LIMIT: Too many requests, try again later', 429);
    $run('INSERT INTO pad_signals (room, dev, sender, body, created_at) VALUES (:r, :d, :s, :b, :t)', [':d' => $to, ':s' => $dev, ':b' => $in['body'], ':t' => $now]);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('PAD_SIGNAL', $e);
}
