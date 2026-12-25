<?php
// public/api/app_notifiche.php — what the Android app shows as notifications. The app asks every 15 minutes or so, without the site's session:
// `Authorization: Bearer <token>`, a token of this phone (app_devices, made by notifiche.php "app_on"). A 401 = the app forgets its token.
//
// GET  ?n=<last notification seen>&m=<last private message seen>   -> {n, m, items: [{id, channel, title, body, url}]}; without n and m: only where to start from
// POST ?off=1   -> forgets this phone (log out). No CSRF token: a browser never adds this header by itself.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

header('Cache-Control: no-store');
try {
    if (!checkRateLimit('app_notify', 600, 3600)) jsonFail('slow_down', 'Too many requests', 429);
    $token = preg_match('/^Bearer ([0-9a-f]{64})$/', (string)($_SERVER['HTTP_AUTHORIZATION'] ?? ''), $x) ? $x[1] : '';
    $db = getDbConnection();
    $st = $db->prepare('SELECT d.id, d.user_id, a.lang FROM app_devices d JOIN accounts a ON a.id = d.user_id WHERE d.token_hash = :h AND a.is_banned = 0');
    $st->execute([':h' => hash('sha256', $token)]);
    $dev = $st->fetch();
    if (!$dev) jsonFail('unknown_device', 'Unknown device', 401);
    $me = (int)$dev['user_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $db->prepare('DELETE FROM app_devices WHERE id = :i')->execute([':i' => $dev['id']]);
        jsonResponse(['success' => true]);
    }

    $db->prepare('UPDATE app_devices SET last_seen = :t WHERE id = :i')->execute([':t' => time(), ':i' => $dev['id']]);
    $last = function (string $sql) use ($db, $me): int { $st = $db->prepare($sql); $st->execute([':u' => $me]); return (int)$st->fetchColumn(); };
    $n = $last('SELECT MAX(id) FROM notifications WHERE user_id = :u');
    $m = $last('SELECT MAX(id) FROM dm_messages WHERE recipient_id = :u');
    $items = [];
    if (isset($_GET['n'], $_GET['m'])) {
        $it = $dev['lang'] !== 'en';
        $st = $db->prepare('SELECT id, kind, title, body, url FROM notifications WHERE user_id = :u AND id > :n AND read_at IS NULL ORDER BY id DESC LIMIT 5');
        $st->execute([':u' => $me, ':n' => (int)$_GET['n']]);
        foreach ($st->fetchAll() as $r) $items[] = ['id' => 'n' . $r['id'], 'channel' => $r['kind'] === 'partita' ? 'partite' : 'avvisi', 'title' => $r['title'], 'body' => $r['body'], 'url' => $r['url']];
        // private messages: who and how many, never the text (it would stay on the lock screen, and the encrypted ones cannot be read here)
        $st = $db->prepare('SELECT a.id, a.username, COUNT(*) AS c FROM dm_messages m JOIN accounts a ON a.id = m.sender_id
                            WHERE m.recipient_id = :u AND m.id > :m AND m.read_at IS NULL AND m.deleted_at IS NULL GROUP BY a.id ORDER BY MAX(m.id) DESC LIMIT 5');
        $st->execute([':u' => $me, ':m' => (int)$_GET['m']]);
        foreach ($st->fetchAll() as $r) {
            $c = (int)$r['c'];
            $items[] = ['id' => 'm' . $r['id'], 'channel' => 'messaggi', 'title' => $r['username'], 'url' => '/pages/chat.php#dm',
                        'body' => $it ? ($c === 1 ? 'Un messaggio privato' : "$c messaggi privati") : ($c === 1 ? 'A private message' : "$c private messages")];
        }
    }
    jsonResponse(['success' => true, 'n' => $n, 'm' => $m, 'items' => $items]);
} catch (Throwable $e) {
    failInternal('APP_NOTIFY', $e);
}
