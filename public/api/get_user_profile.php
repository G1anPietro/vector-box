<?php
// public/api/get_user_profile.php
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

initSession();
header('Content-Type: application/json');

$targetUser = is_string($_GET['username'] ?? '') ? trim($_GET['username'] ?? '') : '';

if (empty($targetUser)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Username parameter required']);
    exit();
}

try {
    if (!checkRateLimit('profile', 60, 60)) {
        http_response_code(429);
        echo json_encode(['success' => false, 'error' => 'Too many requests']);
        exit();
    }
    $db = getDbConnection();
    
    $stmt = $db->prepare("SELECT username, is_admin, created_at, bio FROM accounts WHERE username = :u AND (profile_vis != 'none' OR id = :me)");   // a hidden profile answers like one that does not exist
    $stmt->execute([':u' => $targetUser, ':me' => (int)($_SESSION['user_id'] ?? 0)]);
    $user = $stmt->fetch();

    if ($user) {
        echo json_encode([
            'success' => true,
            'username' => $user['username'],
            'is_admin' => (int)$user['is_admin'] === 1,
            'created_at' => $user['created_at'] ?? 'RECORDED',
            'bio' => $user['bio'] ?? ''
        ]);
    } else {
        jsonResponse(['success' => false, 'error' => "User '{$targetUser}' not found"], 404);
    }
} catch (Exception $e) {
    failInternal('GET_USER_PROFILE', $e);
}