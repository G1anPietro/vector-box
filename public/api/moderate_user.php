<?php
// public/api/moderate_user.php
require_once __DIR__ . '/database.php';

initSession();

header('Content-Type: application/json');

requireCsrf();
requireAdmin();   // checks the database and writes the admin log

$input = json_decode(file_get_contents('php://input'), true) ?? [];
$targetUsername = trim($input['username'] ?? '');
$action = $input['action'] ?? ''; // 'ban', 'timeout', or 'unban'
$minutes = max(1, min((int)($input['minutes'] ?? 10), 525600));

if (empty($targetUsername) || !in_array($action, ['ban', 'timeout', 'unban'])) {
    echo json_encode(['success' => false, 'error' => 'Invalid parameters']);
    exit();
}

try {
    $db = getDbConnection();

    if (isGuestName($targetUsername)) {
        if (!guestBan($db, $targetUsername, $action === 'unban' ? 0 : ($action === 'ban' ? GUEST_BAN_MINUTES : $minutes))) {
            jsonResponse(['success' => false, 'error' => 'Guest not found']);
        }
    } elseif ($action === 'ban') {
        $stmt = $db->prepare("UPDATE accounts SET is_banned = 1, banned_until = NULL WHERE username = :u AND is_admin = 0");
        $stmt->execute([':u' => $targetUsername]);
        if (!$stmt->rowCount()) jsonResponse(['success' => false, 'error' => 'User not found or is an admin'], 404);
        guestBan($db, $targetUsername, GUEST_BAN_MINUTES);
    } elseif ($action === 'timeout') {
        $until = date('Y-m-d H:i:s', strtotime("+{$minutes} minutes"));
        $stmt = $db->prepare("UPDATE accounts SET banned_until = :until WHERE username = :u AND is_admin = 0");
        $stmt->execute([':until' => $until, ':u' => $targetUsername]);
        if (!$stmt->rowCount()) jsonResponse(['success' => false, 'error' => 'User not found or is an admin'], 404);
        guestBan($db, $targetUsername, $minutes);
    } elseif ($action === 'unban') {
        $stmt = $db->prepare("UPDATE accounts SET is_banned = 0, banned_until = NULL WHERE username = :u");
        $stmt->execute([':u' => $targetUsername]);
        if (!$stmt->rowCount()) jsonResponse(['success' => false, 'error' => 'User not found'], 404);
        guestBan($db, $targetUsername, 0);
    }

    echo json_encode(['success' => true, 'username' => $targetUsername, 'action' => $action]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Database update failed']);
}