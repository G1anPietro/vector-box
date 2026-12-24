<?php
// public/api/uplink_send.php

// Disabilita il buffering dell'output per inviare il JSON immediatamente
@ini_set('zlib.output_compression', 0);
@ini_set('implicit_flush', 1);
for ($i = 0; $i < ob_get_level(); $i++) {
    @ob_end_clean();
}

require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/rate_limiter.php';

header('Content-Type: application/json; charset=utf-8');

try {
    initSession();

    // Rilascia immediatamente il lock della sessione per non bloccare lo stream SSE
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }

    // Guests get a CSRF token from check_session.php too, so every sender is checked
    requireCsrf();

    $senderKey = !empty($_SESSION['user_id']) ? 'u' . $_SESSION['user_id'] : getClientIp();
    if (empty($_SESSION['is_admin']) && !checkRateLimit('chat_send', 8, 10, $senderKey)) {
        jsonResponse(['success' => false, 'code' => 'slow_down', 'error' => 'RATE_LIMIT: Slow down'], 429);
    }

    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true) ?? [];
    $message = trim($input['message'] ?? '');
    $roomId = preg_replace('/[^a-zA-Z0-9_\-]/', '', strtolower(trim($input['room_id'] ?? 'general')));

    if (empty($message)) {
        echo json_encode(['success' => false, 'error' => 'Message cannot be empty']);
        exit();
    }

    // Fallback sicuro se mbstring non è installato sul server
    $msgLength = function_exists('mb_strlen') ? mb_strlen($message) : strlen($message);
    if ($msgLength > 500) {
        http_response_code(400);
        echo json_encode(['success' => false, 'code' => 'too_long', 'error' => 'MESSAGE_TOO_LONG: Maximum length is 500 characters']);
        exit();
    }

    $clientIp = getClientIp();
    $userId = $_SESSION['user_id'] ?? null;
    $username = $_SESSION['username'] ?? 'guest';
    $isAdmin = !empty($_SESSION['is_admin']);

    $db = getDbConnection();

    if ($reason = accountRestriction($db, $userId ? (int)$userId : null)) {
        jsonResponse(['success' => false, 'code' => 'restricted', 'error' => $reason], 403);
    }

    // Intercetta i comandi di moderazione e permessi riservati agli admin
    if (strpos($message, '/') === 0) {
        $parts = explode(' ', $message);
        $cmd = strtolower($parts[0]);

        if (in_array($cmd, ['/ban', '/timeout', '/unban', '/grantbook', '/revokebook'])) {
            if (!$isAdmin) {
                http_response_code(403);
                echo json_encode(['success' => false, 'error' => 'UNAUTHORIZED: Moderation commands require admin rights']);
                exit();
            }

            $targetUser = trim($parts[1] ?? '');
            if (empty($targetUser)) {
                echo json_encode(['success' => false, 'error' => "USAGE: {$cmd} <username>"]);
                exit();
            }

            adminLogRequest((int)$userId, (string)$username, ['action' => substr($cmd, 1), 'username' => $targetUser] + ($cmd === '/timeout' ? ['minutes' => (int)($parts[2] ?? 10)] : []));

            if (isGuestName($targetUser) && in_array($cmd, ['/ban', '/timeout', '/unban'], true)) {
                $minutes = min(GUEST_BAN_MINUTES, $cmd === '/unban' ? 0 : ($cmd === '/ban' ? GUEST_BAN_MINUTES : max(1, (int)($parts[2] ?? 10))));
                if (!guestBan($db, $targetUser, $minutes)) {
                    jsonResponse(['success' => false, 'error' => "Guest '{$targetUser}' not found"]);
                }
                jsonResponse(['success' => true, 'notice' => 'COMMAND SUCCESS: ' . ($minutes ? "Guests on the connection of '{$targetUser}' cannot write for at least {$minutes} minute(s)" : "Guest '{$targetUser}' unblocked")]);
            }

            if ($cmd === '/grantbook') {
                $stmt = $db->prepare("UPDATE accounts SET can_read_books = 1 WHERE username = :u");
                $stmt->execute([':u' => $targetUser]);
                
                if ($stmt->rowCount() === 0) {
                    echo json_encode(['success' => false, 'error' => "User '{$targetUser}' not found"]);
                } else {
                    jsonResponse(['success' => true, 'notice' => "COMMAND SUCCESS: Granted book reader access to '{$targetUser}'"]);
                }
                exit();
            }

            if ($cmd === '/revokebook') {
                $stmt = $db->prepare("UPDATE accounts SET can_read_books = 0 WHERE username = :u");
                $stmt->execute([':u' => $targetUser]);

                if ($stmt->rowCount() === 0) {
                    echo json_encode(['success' => false, 'error' => "User '{$targetUser}' not found"]);
                } else {
                    jsonResponse(['success' => true, 'notice' => "COMMAND SUCCESS: Revoked book reader access from '{$targetUser}'"]);
                }
                exit();
            }

            if ($cmd === '/ban') {
                $stmt = $db->prepare("UPDATE accounts SET is_banned = 1, banned_until = NULL WHERE username = :u AND is_admin = 0");
                $stmt->execute([':u' => $targetUser]);
                
                if ($stmt->rowCount() === 0) {
                    echo json_encode(['success' => false, 'error' => "User '{$targetUser}' not found or is an admin"]);
                } else {
                    guestBan($db, $targetUser, GUEST_BAN_MINUTES);
                    jsonResponse(['success' => true, 'notice' => "COMMAND SUCCESS: User '{$targetUser}' permanently banned"]);
                }
                exit();
            }

            if ($cmd === '/timeout') {
                $minutes = isset($parts[2]) ? (int)$parts[2] : 10;
                if ($minutes <= 0) $minutes = 10;
                $minutes = min($minutes, 525600);
                $until = date('Y-m-d H:i:s', strtotime("+{$minutes} minutes"));

                $stmt = $db->prepare("UPDATE accounts SET banned_until = :until WHERE username = :u AND is_admin = 0");
                $stmt->execute([':until' => $until, ':u' => $targetUser]);

                if ($stmt->rowCount() === 0) {
                    echo json_encode(['success' => false, 'error' => "User '{$targetUser}' not found or is an admin"]);
                } else {
                    guestBan($db, $targetUser, $minutes);
                    jsonResponse(['success' => true, 'notice' => "COMMAND SUCCESS: User '{$targetUser}' timed out for {$minutes} minute(s)"]);
                }
                exit();
            }

            if ($cmd === '/unban') {
                $stmt = $db->prepare("UPDATE accounts SET is_banned = 0, banned_until = NULL WHERE username = :u");
                $stmt->execute([':u' => $targetUser]);

                if ($stmt->rowCount() === 0) {
                    echo json_encode(['success' => false, 'error' => "User '{$targetUser}' not found"]);
                } else {
                    guestBan($db, $targetUser, 0);
                    jsonResponse(['success' => true, 'notice' => "COMMAND SUCCESS: User '{$targetUser}' unbanned"]);
                }
                exit();
            }
        }
    }

    // A poll: the question is the message, the choices go in chat_polls
    $poll = null;
    if (preg_match('~^/poll(\s.*)?$~is', $message, $m)) {
        $poll = chatParsePoll($m[1] ?? '');
        if (!$poll) jsonResponse(['success' => false, 'code' => 'poll_usage', 'error' => 'USAGE: /poll Question? | choice | choice (2 to 6 different choices, at most 80 characters each)'], 400);
        $message = $poll[0];
    }

    // A command this file does not know (a typo, or one of the terminal's: /donor, /grantcv...) must never end up in the room, in front of everybody
    if (preg_match('~^/[a-z][\w-]*(\s|$)~i', $message)) {
        jsonResponse(['success' => false, 'code' => 'unknown_command', 'error' => 'UNKNOWN_COMMAND: nothing was sent'], 400);
    }

    // Verifica permessi canale
    $refusal = chatRoomRefusal($db, $roomId, $isAdmin);
    if ($refusal === 'hidden') jsonResponse(['success' => false, 'error' => 'FORBIDDEN: Restricted room'], 403);
    if ($refusal === 'missing') jsonResponse(['success' => false, 'code' => 'no_room', 'error' => "NO_ROOM: There is no room '#{$roomId}'. Nothing was sent"], 404);
    if ($refusal) jsonResponse(['success' => false, 'code' => 'read_only', 'error' => "READ_ONLY: Room '#{$roomId}' is an announcement channel. Only administrators can post."], 403);

    // A quote: only of a message still there, in the same room (nothing can be quoted out of a hidden one)
    $replyTo = (int)($input['reply_to'] ?? 0) ?: null;

    $db->exec('BEGIN IMMEDIATE');
    if ($replyTo) {
        $stmt = $db->prepare('SELECT 1 FROM transmissions WHERE id = :id AND room_id = :rid AND COALESCE(is_deleted, 0) = 0');
        $stmt->execute([':id' => $replyTo, ':rid' => $roomId]);
        if (!$stmt->fetchColumn()) {
            $db->exec('ROLLBACK');
            jsonResponse(['success' => false, 'code' => 'quote_gone', 'error' => 'The message you are answering is not there any more'], 404);
        }
    }
    $stmt = $db->prepare("INSERT INTO transmissions (room_id, user_id, username, message, sender_ip, reply_to) VALUES (:rid, :uid, :uname, :msg, :ip, :reply)");
    $stmt->execute([
        ':rid' => $roomId,
        ':uid' => $userId,
        ':uname' => $username,
        ':msg' => $message,
        ':ip' => $clientIp,
        ':reply' => $replyTo
    ]);
    $newId = (int)$db->lastInsertId();
    if ($poll) $db->prepare('INSERT INTO chat_polls (message_id, options) VALUES (:id, :o)')->execute([':id' => $newId, ':o' => json_encode($poll[1])]);
    $db->exec('COMMIT');

    // Push to the Node chat hub (no-op when it isn't configured)
    $stmt = $db->prepare("SELECT id, room_id, username, message, created_at, reply_to, changed_at FROM transmissions WHERE id = :id");
    $stmt->execute([':id' => $newId]);
    if ($row = $stmt->fetch()) {
        notifyChatHub([
            'type'    => 'message',
            'hidden'  => isRoomHidden($db, $roomId),
            'message' => chatMessages($db, [$row])[0],
        ]);
    }

    echo json_encode(['success' => true, 'username' => $username, 'room_id' => $roomId]);
    exit();

} catch (Throwable $e) {
    try { getDbConnection()->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
    failInternal('UPLINK_SEND', $e, 'DB_ERROR');
}