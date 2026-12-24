<?php
// public/api/chat_react.php — votes in the polls of the chat and reactions to its messages. Registered people only (one vote each), where they may write.
// POST {action:"react", id, emoji, on:true|false}   one reaction of each kind per person
// POST {action:"vote", id, choice}                   choice = 0, 1... ; voting again changes the vote
require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/rate_limiter.php';

initSession();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
requireCsrf();
requireLogin();

$me = (int)$_SESSION['user_id'];
if (!checkRateLimit('chat_react', 30, 30, 'u' . $me)) jsonFail('slow_down', 'Too many clicks, slow down', 429);

$in = readJsonBody();
$id = (int)($in['id'] ?? 0);
$action = $in['action'] ?? '';
$emoji = $in['emoji'] ?? null;
$choice = $in['choice'] ?? null;
if (!($action === 'react' && in_array($emoji, CHAT_EMOJI, true) && is_bool($in['on'] ?? null)) && !($action === 'vote' && is_int($choice))) {
    jsonFail('invalid', 'Invalid parameters', 400);
}

try {
    $db = getDbConnection();
    if ($reason = accountRestriction($db, $me)) jsonFail('restricted', $reason, 403);

    $db->exec('BEGIN IMMEDIATE');
    $row = $db->prepare('SELECT id, room_id, username, message, created_at, reply_to, changed_at FROM transmissions WHERE id = :id AND COALESCE(is_deleted, 0) = 0');
    $row->execute([':id' => $id]);
    $message = $row->fetch();
    $room = $message ? ($message['room_id'] ?: 'general') : '';
    $refusal = $message ? chatRoomRefusal($db, $room, sessionIsAdmin()) : 'hidden';
    $options = null;
    if (!$refusal && $action === 'vote') {
        $st = $db->prepare('SELECT options FROM chat_polls WHERE message_id = :id');
        $st->execute([':id' => $id]);
        $options = json_decode((string)$st->fetchColumn(), true);
    }
    if ($refusal || ($action === 'vote' && !isset($options[$choice]))) {
        $db->exec('ROLLBACK');
        if ($refusal === 'read_only') jsonFail('read_only', 'Only the administrators can do this here', 403);
        jsonFail('not_found', 'Not found', 404);   // a hidden room does not exist for who cannot read it
    }

    if ($action === 'vote') {
        $db->prepare('INSERT INTO chat_poll_votes (message_id, user_id, choice) VALUES (:m, :u, :c) ON CONFLICT(message_id, user_id) DO UPDATE SET choice = excluded.choice')
           ->execute([':m' => $id, ':u' => $me, ':c' => $choice]);
    } else {
        $db->prepare($in['on'] ? 'INSERT OR IGNORE INTO chat_reactions (message_id, user_id, emoji) VALUES (:m, :u, :e)'
                               : 'DELETE FROM chat_reactions WHERE message_id = :m AND user_id = :u AND emoji = :e')
           ->execute([':m' => $id, ':u' => $me, ':e' => $emoji]);
    }
    // always growing, and set under the write lock: the PHP stream follows it, the page drops an answer older than what it shows
    $message['changed_at'] = max((int)(microtime(true) * 1000), 1 + (int)$db->query('SELECT MAX(changed_at) FROM transmissions WHERE changed_at IS NOT NULL')->fetchColumn());
    $db->prepare('UPDATE transmissions SET changed_at = :t WHERE id = :id')->execute([':t' => $message['changed_at'], ':id' => $id]);
    $mine = chatUpdate(chatMessages($db, [$message], $me)[0]);
    $db->exec('COMMIT');

    $all = $mine;
    unset($all['my'], $all['poll']['mine'], $all['poll']['options']);   // everybody gets the numbers, not who voted what
    notifyChatHub(['type' => 'update', 'hidden' => isRoomHidden($db, $room), 'update' => $all]);
    jsonResponse(['success' => true, 'update' => $mine]);
} catch (Throwable $e) {
    try { getDbConnection()->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
    failInternal('CHAT_REACT', $e);
}
