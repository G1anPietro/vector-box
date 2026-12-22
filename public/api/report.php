<?php
// public/api/report.php — "Report" next to a chat message or a guestbook entry: tells the administrators, who decide what to remove.
// POST {kind:"chat"|"guestbook", id}  (CSRF, rate limit; guests too). Each text is reported once; who reported it is not stored.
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
    if ($id <= 0 || (!$chat && ($in['kind'] ?? '') !== 'guestbook')) jsonResponse(['success' => false, 'error' => 'Invalid parameters'], 400);
    $table = $chat ? 'transmissions' : 'guestbook';
    $db = getDbConnection();
    $st = $db->prepare("SELECT * FROM $table WHERE id = :id AND is_deleted = 0");
    $st->execute([':id' => $id]);
    $row = $st->fetch();
    // a message of a hidden room does not exist for who cannot read it
    if (!$row || ($chat && empty($_SESSION['is_admin']) && isRoomHidden($db, $row['room_id'] ?: 'general'))) jsonResponse(['success' => false, 'error' => 'Not found'], 404);

    $st = $db->prepare("UPDATE $table SET reported_at = :t WHERE id = :id AND reported_at IS NULL");
    $st->execute([':t' => time(), ':id' => $id]);
    if ($st->rowCount() === 1) {
        $admins = array_map('intval', $db->query('SELECT id FROM accounts WHERE is_admin = 1')->fetchAll(PDO::FETCH_COLUMN));
        $where = $chat ? '#' . ($row['room_id'] ?: 'general') : 'Muro / Wall';
        $body = $where . ' · ' . $row['username'] . ': ' . textCut((string)$row['message'], 140);
        notifyUsers($db, $admins, null, 'segnalazione', 'Messaggio segnalato', $body, '/desktop.php', true, true, null, ['Message reported', $body]);
    }
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('REPORT', $e);
}
