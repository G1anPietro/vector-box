<?php
// public/api/app_notifiche.php — what the Android app shows as notifications. The app asks every 15 minutes or so, without the site's session:
// `Authorization: Bearer <token>`, a token of this phone (app_devices, made by notifiche.php "app_on"). A 401 = the app forgets its token.
//
// GET  ?n=<last notification seen>&m=<last private message seen>   -> {n, m, items: [{id, channel, title, body, url}]}; without n and m: only where to start from
// POST ?off=1   -> forgets this phone (log out). No CSRF token: a browser never adds this header by itself.
require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/famiglia_lib.php';
require_once __DIR__ . '/app_suoni_lib.php';

header('Cache-Control: no-store');
try {
    if (!checkRateLimit('app_notify', 600, 3600)) jsonFail('slow_down', 'Too many requests', 429);
    $token = preg_match('/^Bearer ([0-9a-f]{64})$/', (string)($_SERVER['HTTP_AUTHORIZATION'] ?? ''), $x) ? $x[1] : '';
    $db = getDbConnection();
    $st = $db->prepare('SELECT d.id, d.user_id, d.group_seen, d.alert_seen, a.lang, a.is_admin, a.app_silent FROM app_devices d JOIN accounts a ON a.id = d.user_id WHERE d.token_hash = :h AND a.is_banned = 0');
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
    // the groups: which one this phone was told about last is kept here, the app sends only n and m
    $g = $last('SELECT MAX(x.id) FROM chat_group_messages x JOIN chat_group_members m ON m.group_id = x.group_id WHERE m.user_id = :u');
    $seen = $dev['group_seen'] === null || !isset($_GET['n'], $_GET['m']) ? $g : (int)$dev['group_seen'];
    if ($dev['group_seen'] === null || (int)$dev['group_seen'] !== max($g, $seen)) $db->prepare('UPDATE app_devices SET group_seen = :g WHERE id = :i')->execute([':g' => max($g, $seen), ':i' => $dev['id']]);
    $items = [];
    if (isset($_GET['n'], $_GET['m'])) {
        $it = $dev['lang'] !== 'en';
        $st = $db->prepare('SELECT id, kind, title, body, url FROM notifications WHERE user_id = :u AND id > :n AND read_at IS NULL ORDER BY id DESC LIMIT 5');
        $st->execute([':u' => $me, ':n' => (int)$_GET['n']]);
        foreach ($st->fetchAll() as $r) $items[] = ['id' => 'n' . $r['id'], 'channel' => $r['kind'] === 'partita' ? 'partite' : 'avvisi', 'title' => $r['title'], 'body' => $r['body'], 'url' => $r['url']];
        // private messages and groups: who and how many, never the text (it would stay on the lock screen, and the encrypted ones cannot be read here)
        $st = $db->prepare('SELECT a.id, a.username, COUNT(*) AS c FROM dm_messages m JOIN accounts a ON a.id = m.sender_id
                            WHERE m.recipient_id = :u AND m.id > :m AND m.read_at IS NULL AND m.deleted_at IS NULL GROUP BY a.id ORDER BY MAX(m.id) DESC LIMIT 5');
        $st->execute([':u' => $me, ':m' => (int)$_GET['m']]);
        foreach ($st->fetchAll() as $r) {
            $c = (int)$r['c'];
            $items[] = ['id' => 'm' . $r['id'], 'channel' => 'messaggi', 'title' => $r['username'], 'url' => '/pages/chat.php#dm',
                        'body' => $it ? ($c === 1 ? 'Un messaggio privato' : "$c messaggi privati") : ($c === 1 ? 'A private message' : "$c private messages")];
        }
        $st = $db->prepare('SELECT g.id, g.name, ' . CHAT_GROUP_UNREAD . ' AS c FROM chat_group_members m JOIN chat_groups g ON g.id = m.group_id WHERE m.user_id = :u AND m.last_read_id IS NOT NULL
                            AND EXISTS (SELECT 1 FROM chat_group_messages x WHERE x.group_id = g.id AND x.id > :s AND x.id > m.last_read_id AND x.user_id != :u AND x.deleted_at IS NULL) LIMIT 5');
        $st->execute([':u' => $me, ':s' => $seen]);
        foreach ($st->fetchAll() as $r) {
            $c = (int)$r['c'];
            $items[] = ['id' => 'g' . $r['id'], 'channel' => 'messaggi', 'title' => $r['name'], 'url' => '/pages/chat.php#group/' . $r['id'],
                        'body' => $it ? ($c === 1 ? 'Un messaggio nel gruppo' : "$c messaggi nel gruppo") : ($c === 1 ? 'A message in the group' : "$c messages in the group")];
        }
    }
    if ((int)$dev['is_admin'] === 1) {   // what goes to the owner's ntfy: the first time only where to start from
        $top = (int)$db->query('SELECT MAX(id) FROM admin_alerts')->fetchColumn();
        if ($dev['alert_seen'] !== null && isset($_GET['n'], $_GET['m'])) $items = [...$items, ...alertsForApp($db, (int)$dev['alert_seen'], $dev['lang'] !== 'en')];
        if ($dev['alert_seen'] === null || (int)$dev['alert_seen'] !== $top) $db->prepare('UPDATE app_devices SET alert_seen = :a WHERE id = :i')->execute([':a' => $top, ':i' => $dev['id']]);
    }
    // "visite" is the name of the channel without sound in the app (0.1.18 and later; an older one rings)
    $silent = appSilent($dev['app_silent']);
    foreach ($items as &$i) {
        if (in_array($i['kind'] ?? $i['channel'], $silent, true)) $i['channel'] = 'visite';
        unset($i['kind']);
    }
    unset($i);
    jsonResponse(['success' => true, 'n' => $n, 'm' => $m, 'items' => $items]);
} catch (Throwable $e) {
    failInternal('APP_NOTIFY', $e);
}
