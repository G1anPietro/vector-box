<?php
// public/api/get_feed.php
require_once __DIR__ . '/chat_lib.php';

initSession();
header('Content-Type: application/json');

$roomId = preg_replace('/[^a-zA-Z0-9_\-]/', '', strtolower(is_string($_GET['room_id'] ?? null) ? $_GET['room_id'] : 'general'));
$beforeId = isset($_GET['before_id']) ? (int)$_GET['before_id'] : 0;
$limit = isset($_GET['limit']) ? max(1, min((int)$_GET['limit'], 50)) : 25;

try {
    $db = getDbConnection();

    // Hidden rooms (e.g. the admin room) are readable by admins only
    $stmt = $db->prepare("SELECT is_hidden FROM rooms WHERE id = :id");
    $stmt->execute([':id' => $roomId]);
    $room = $stmt->fetch();
    if ($room && (int)$room['is_hidden'] === 1 && empty($_SESSION['is_admin'])) {
        jsonResponse(['success' => false, 'error' => 'FORBIDDEN: Restricted room'], 403);
    }

    // Newest id overall (read BEFORE the rows): the live stream resumes from here,
    // so nothing posted between this request and the stream connecting is lost.
    $latestId = (int)$db->query("SELECT COALESCE(MAX(id), 0) FROM transmissions"
        . (empty($_SESSION['is_admin']) ? " WHERE room_id NOT IN (SELECT id FROM rooms WHERE is_hidden = 1)" : ''))->fetchColumn();   // hidden rooms: not even their activity

    if ($beforeId > 0) {
        $stmt = $db->prepare("SELECT id, room_id, username, message, created_at, reply_to, changed_at 
                              FROM transmissions 
                              WHERE room_id = :rid AND id < :before_id AND (is_deleted = 0 OR is_deleted IS NULL) 
                              ORDER BY id DESC LIMIT :lim");
        $stmt->bindValue(':before_id', $beforeId, PDO::PARAM_INT);
    } else {
        $stmt = $db->prepare("SELECT id, room_id, username, message, created_at, reply_to, changed_at 
                              FROM transmissions 
                              WHERE room_id = :rid AND (is_deleted = 0 OR is_deleted IS NULL) 
                              ORDER BY id DESC LIMIT :lim");
    }

    $stmt->bindValue(':rid', $roomId, PDO::PARAM_STR);
    $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
    $stmt->execute();
    $rows = $stmt->fetchAll();

    $messages = array_reverse($rows);

    $formatted = chatMessages($db, $messages, (int)($_SESSION['user_id'] ?? 0));

    echo json_encode([
        'success' => true,
        'messages' => $formatted,
        'has_more' => count($rows) === $limit,
        'latest_id' => $latestId
    ]);

} catch (Exception $e) {
    failInternal('GET_FEED', $e);
}