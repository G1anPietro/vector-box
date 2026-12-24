<?php
// public/api/chat_lib.php — what the chat endpoints share: who may write in a room, and a message with its quote, poll and reactions.
require_once __DIR__ . '/database.php';

const CHAT_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🎉'];   // the same list as in js/uplink_feed.js

/** Why this visitor may not write (nor vote, nor react) in the room: 'hidden', 'read_only', 'missing' (rooms are made by the administrators: rooms.php), or null when they may. */
function chatRoomRefusal(PDO $db, string $roomId, bool $isAdmin): ?string {
    $st = $db->prepare('SELECT is_private, is_hidden FROM rooms WHERE id = :id');
    $st->execute([':id' => $roomId]);
    $room = $st->fetch();
    if ($isAdmin) return $room ? null : 'missing';
    if ($room && (int)$room['is_hidden'] === 1) return 'hidden';
    if (in_array($roomId, ['announcements', 'news'], true) || ($room && (int)$room['is_private'] === 1)) return 'read_only';
    return $room ? null : 'missing';
}

/** "/poll Question | choice | choice" -> [question, choices], or null when it is not written well. */
function chatParsePoll(string $text): ?array {
    $parts = array_map('trim', explode('|', $text));
    $question = array_shift($parts);
    $options = array_values(array_filter($parts, fn($o) => $o !== ''));
    if ($question === '' || count($options) < 2 || count($options) > 6 || count(array_unique($options)) !== count($options)) return null;
    foreach ($options as $o) if (textLength($o) > 80) return null;
    return [$question, $options];
}

/**
 * Rows of transmissions (id, room_id, username, message, created_at, reply_to, changed_at) as the browser gets them.
 * $me: whose votes and reactions are marked as their own (0 = nobody: what goes to everybody through the hub).
 * A quote is read again every time, so a removed message leaves no text behind; it must be in the same room, so nothing leaves a hidden one.
 */
function chatMessages(PDO $db, array $rows, int $me = 0): array {
    if (!$rows) return [];
    $in = implode(',', array_map(fn($r) => (int)$r['id'], $rows));
    $by = function (string $sql) use ($db): array {
        $out = [];
        foreach ($db->query($sql)->fetchAll() as $r) $out[(int)$r['message_id']][] = $r;
        return $out;
    };
    $quotes = $by("SELECT t.id AS message_id, o.id, o.username, o.message FROM transmissions t
                   JOIN transmissions o ON o.id = t.reply_to AND o.room_id IS t.room_id AND COALESCE(o.is_deleted, 0) = 0 WHERE t.id IN ($in)");
    $reactions = $by("SELECT message_id, emoji, COUNT(*) AS n, MAX(user_id = $me) AS mine FROM chat_reactions WHERE message_id IN ($in) GROUP BY message_id, emoji");
    $polls = $by("SELECT message_id, options FROM chat_polls WHERE message_id IN ($in)");
    $votes = $polls ? $by("SELECT message_id, choice, COUNT(*) AS n, MAX(user_id = $me) AS mine FROM chat_poll_votes WHERE message_id IN ($in) GROUP BY message_id, choice") : [];

    return array_map(function (array $r) use ($quotes, $reactions, $polls, $votes) {
        $id = (int)$r['id'];
        $m = formatTransmission($r) + ['rev' => (int)$r['changed_at'], 'reactions' => new stdClass(), 'my' => []];
        if ($r['reply_to'] !== null) {
            $q = $quotes[$id][0] ?? null;
            $m['reply'] = $q ? ['id' => (int)$q['id'], 'username' => $q['username'], 'text' => preg_match('/^.{0,120}/su', $q['message'], $cut) ? $cut[0] : ''] : ['id' => (int)$r['reply_to'], 'deleted' => true];
        }
        foreach ($reactions[$id] ?? [] as $x) {
            $m['reactions']->{$x['emoji']} = (int)$x['n'];
            if ($x['mine']) $m['my'][] = $x['emoji'];
        }
        if (isset($polls[$id])) {
            $m['poll'] = ['options' => json_decode($polls[$id][0]['options'], true), 'votes' => [], 'mine' => null];
            $m['poll']['votes'] = array_fill(0, count($m['poll']['options']), 0);
            foreach ($votes[$id] ?? [] as $v) {
                $m['poll']['votes'][(int)$v['choice']] = (int)$v['n'];
                if ($v['mine']) $m['poll']['mine'] = (int)$v['choice'];
            }
        }
        return $m;
    }, $rows);
}

/** The part of a message that changes after it is written: the event "update" of the streams. */
function chatUpdate(array $m): array {
    return array_intersect_key($m, array_flip(['id', 'room_id', 'rev', 'reactions', 'my', 'poll']));
}
