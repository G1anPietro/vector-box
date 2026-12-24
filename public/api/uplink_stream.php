<?php
// public/api/uplink_stream.php
// Fallback chat stream (the Node chat hub is preferred when configured).
// Each event carries "id: <message id>", so the browser's automatic reconnect
// (Last-Event-ID) resumes exactly where it left off and no message is lost
// between the 20-second cycles.
require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/rate_limiter.php';

// Read-only session: released immediately so the stream never holds the lock
initSession();

// Each stream holds a PHP worker for ~20 s: too many opened from one address are told to wait (EventSource obeys retry)
if (!checkRateLimit('sse_open', 240, 60, null, false)) {
    header('Content-Type: text/event-stream');
    echo "retry: 30000\n\n";
    exit();
}

// Disable execution timeouts for long polling
@ini_set('max_execution_time', 0);
set_time_limit(0);

header('Content-Type: text/event-stream');
header('Cache-Control: no-cache, no-transform');
header('Connection: keep-alive');
header('X-Accel-Buffering: no'); // Prevents Nginx buffering

// Disable PHP output buffering completely
if (function_exists('apache_setenv')) {
    @apache_setenv('no-gzip', 1);
}
@ini_set('zlib.output_compression', 0);
@ini_set('implicit_flush', 1);

while (ob_get_level() > 0) {
    @ob_end_flush();
}
@ob_implicit_flush(true);

$isAdmin = sessionIsAdmin();
$me = (int)($_SESSION['user_id'] ?? 0);
$db = getDbConnection();

// Resume point: Last-Event-ID (automatic reconnect) wins over ?last_id (first connect)
$lastId = 0;
if (isset($_SERVER['HTTP_LAST_EVENT_ID']) && ctype_digit((string)$_SERVER['HTTP_LAST_EVENT_ID'])) {
    $lastId = (int)$_SERVER['HTTP_LAST_EVENT_ID'];
} elseif (isset($_GET['last_id']) && ctype_digit((string)$_GET['last_id'])) {
    $lastId = (int)$_GET['last_id'];
}

$hiddenFilter = $isAdmin ? '' : ' AND room_id NOT IN (SELECT id FROM rooms WHERE is_hidden = 1)';
$deleted = [];
try {
    $maxId = (int)$db->query("SELECT COALESCE(MAX(id), 0) FROM transmissions WHERE 1$hiddenFilter")->fetchColumn();   // not even the activity of a hidden room shows
    $deleted = $db->query('SELECT id, room_id FROM transmissions WHERE is_deleted = 1 AND id > ' . ($maxId - 200) . $hiddenFilter)->fetchAll();
} catch (Throwable $e) {
    $maxId = 0;
}
// No resume point (or a bogus one from the future): start from "now"
if ($lastId <= 0 || $lastId > $maxId) {
    $lastId = $maxId;
}

// Reconnect quickly after the server closes the cycle
echo "retry: 1500\n";
// Tell the client where we are, so its first reconnect has a Last-Event-ID too
echo "id: {$lastId}\nevent: ready\ndata: {}\n\n";
// What an administrator removed lately: said again at every cycle (no id: it is not a resume point), so it leaves every screen within 20 s
foreach ($deleted as $d) echo "event: delete\ndata: " . json_encode(['id' => (int)$d['id'], 'room_id' => $d['room_id'] ?: 'general']) . "\n\n";
@flush();

$stmt = $db->prepare("SELECT id, room_id, username, message, created_at, reply_to, changed_at
                      FROM transmissions
                      WHERE id > :last_id AND (is_deleted = 0 OR is_deleted IS NULL)" . $hiddenFilter . "
                      ORDER BY id ASC LIMIT 200");

// Votes and reactions: the event "update" (no id, the numbers are whole, so hearing one twice does no harm). It starts a minute back to cover the pause between two cycles
$changed = $db->prepare("SELECT id, room_id, username, message, created_at, reply_to, changed_at
                         FROM transmissions
                         WHERE changed_at > :since AND (is_deleted = 0 OR is_deleted IS NULL)" . $hiddenFilter . "
                         ORDER BY changed_at LIMIT 100");
$since = (time() - 60) * 1000;

$startTime = time();
$maxDuration = 20; // 20-second clean cycle to avoid PHP-FPM worker exhaustion
$lastActivity = time() - 30;   // a quiet room starts in the slow rhythm; a message makes it fast for 30 s

while ((time() - $startTime) < $maxDuration) {
    if (connection_aborted()) {
        break;
    }

    try {
        $stmt->execute([':last_id' => $lastId]);
        $messages = $stmt->fetchAll();
        $stmt->closeCursor();

        if (!empty($messages)) {
            $lastActivity = time();
            foreach (chatMessages($db, $messages, $me) as $msg) {
                $lastId = $msg['id'];
                echo "id: {$lastId}\ndata: " . json_encode($msg) . "\n\n";
            }
        } else {
            // SSE comment: keep-alive, ignored by EventSource
            echo ": heartbeat\n\n";
        }

        $changed->execute([':since' => $since]);
        foreach (chatMessages($db, $changed->fetchAll(), $me) as $msg) {
            $since = $msg['rev'];
            $lastActivity = time();
            echo "event: update\ndata: " . json_encode(chatUpdate($msg)) . "\n\n";
        }

        @flush();
    } catch (Throwable $e) {
        require_once __DIR__ . '/debug_logger.php';
        logSystemError('UPLINK_STREAM', $e->getMessage());
        break;
    }

    sleep(time() - $lastActivity < 30 ? 1 : 2);   // a quiet room is polled half as often
}

exit();
