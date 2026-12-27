<?php
// public/api/report.php — "Report" next to a chat message or a guestbook entry: tells the administrators, who decide what to remove.
// POST {kind:"chat"|"guestbook"|"group", id}  (CSRF, rate limit; guests too, not for "group": a message of a group of mine, api/groups.php; the administrators then read that message and nothing else of the group). Each text is reported once; who reported it is not stored.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/notifiche_lib.php';

initSession();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
requireCsrf();
if (!checkRateLimit('report', 5, 600)) jsonResponse(['success' => false, 'error' => 'RATE_LIMIT: Too many reports, try again later'], 429);

try {
    $in = readJsonBody();
    $id = (int)($in['id'] ?? 0);
    $chat = ($in['kind'] ?? '') === 'chat';
    $group = ($in['kind'] ?? '') === 'group';
    if ($id <= 0 || (!$chat && !$group && ($in['kind'] ?? '') !== 'guestbook')) jsonResponse(['success' => false, 'error' => 'Invalid parameters'], 400);
    if ($group) requireLogin();
    $table = $chat ? 'transmissions' : ($group ? 'chat_group_messages' : 'guestbook');
    $db = getDbConnection();
    $st = $db->prepare($group
        ? 'SELECT a.username, x.body AS message, p.options FROM chat_group_messages x JOIN chat_group_members m ON m.group_id = x.group_id AND m.user_id = :me
           JOIN accounts a ON a.id = x.user_id LEFT JOIN chat_group_polls p ON p.message_id = x.id WHERE x.id = :id AND x.deleted_at IS NULL'
        : "SELECT * FROM $table WHERE id = :id AND is_deleted = 0");
    $st->execute([':id' => $id] + ($group ? [':me' => (int)$_SESSION['user_id']] : []));
    $row = $st->fetch();
    // a message of a hidden room does not exist for who cannot read it
    if (!$row || ($chat && empty($_SESSION['is_admin']) && isRoomHidden($db, $row['room_id'] ?: 'general'))) jsonResponse(['success' => false, 'error' => 'Not found'], 404);

    $st = $db->prepare("UPDATE $table SET reported_at = :t WHERE id = :id AND reported_at IS NULL");
    $st->execute([':t' => time(), ':id' => $id]);
    if ($st->rowCount() === 1) {
        $admins = array_map('intval', $db->query('SELECT id FROM accounts WHERE is_admin = 1')->fetchAll(PDO::FETCH_COLUMN));
        if ($group) {   // the whole message: the administrators have no other way to read it. On the phones, only that there is one
            $body = 'Gruppo / Group · /delmsg ' . $id . ' · ' . $row['username'] . ': ' . $row['message'] . ($row['options'] ? ' [' . implode(' | ', json_decode($row['options'], true)) . ']' : '');
            notifyUsers($db, $admins, null, 'segnalazione', 'Messaggio segnalato', $body, '/desktop.php', false, true, null, ['Message reported', $body]);
            notifyUsers($db, $admins, null, 'segnalazione', 'Messaggio segnalato', 'In un gruppo', '/desktop.php', true, false, null, ['Message reported', 'In a group']);
            jsonResponse(['success' => true]);
        }
        $where = $chat ? '#' . ($row['room_id'] ?: 'general') : 'Muro / Wall';
        $body = $where . ' · ' . $row['username'] . ': ' . textCut((string)$row['message'], 140);
        notifyUsers($db, $admins, null, 'segnalazione', 'Messaggio segnalato', $body, '/desktop.php', true, true, null, ['Message reported', $body]);
    }
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('REPORT', $e);
}
