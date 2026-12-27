<?php
// public/api/groups.php — the groups of the chat: conversations between a few registered people, chosen by whoever made the group.
// Everything is scoped to the groups the logged-in person is in NOW: a group they are not in answers 404 like one that does not exist, to an administrator too.
// The messages stay in tables of their own (chat_group_*) and never go through get_feed.php, uplink_stream.php or the Node hub; no text is written to logs or notifications.
//
// GET  ?action=list                                  -> my groups (last message, unread count, who added me if I have not answered yet)
// GET  ?action=thread&id=G[&before=M][&peek=1]       -> the group with its people, 50 messages; marks them read (not with peek=1)
// GET  ?action=since&id=G&after=M&rev=R[&peek=1]     -> my groups and, of the open one (id 0 = none), what is new, changed (votes, reactions) or deleted; "open" null = I am not in it any more
// POST {action:"create", name, people:[user names]}  -> id, refused: the names that could not be added
// POST {action:"send", id, message[, reply_to]}      ("/poll question | choice | choice" is a poll) | {action:"delete", message_id} (mine; the owner: any)
// POST {action:"react", message_id, emoji, on} | {action:"vote", message_id, choice}
// POST {action:"accept", id} | {action:"leave", id[, block:true]} (block: whoever added me cannot do it again)
// POST, the owner only: {action:"rename", id, name} | {action:"add", id, username} | {action:"remove"|"owner", id, user_id} | {action:"drop", id}
// Reports: api/report.php {kind:"group", id}.
require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/rate_limiter.php';

const GROUP_PEOPLE = 50;
const GROUP_OWNED = 20;
const GROUP_NAME = 40;
const GROUP_MESSAGE = 1000;   // like a private message
const GROUP_PAGE = 50;

initSession();
requireLogin();
header('Cache-Control: no-store');

$me = (int)$_SESSION['user_id'];

/** The group, only if $me is in it. */
function groupOf(PDO $db, int $id, int $me): ?array {
    $st = $db->prepare('SELECT g.id, g.name, g.owner_id, m.last_read_id, m.added_by FROM chat_groups g JOIN chat_group_members m ON m.group_id = g.id AND m.user_id = :me WHERE g.id = :id');
    $st->execute([':id' => $id, ':me' => $me]);
    return $st->fetch() ?: null;
}

/** A refusal from inside the transaction. */
function groupFail(PDO $db, string $code, string $message, int $status): void {
    $db->exec('ROLLBACK');
    jsonFail($code, $message, $status);
}

/** The rows of chat_group_messages for chatMessages(): "g:<id>" is the room of js/chat.js (no real room has a colon in its id). */
function groupRows(PDO $db, string $where, array $p): array {
    $st = $db->prepare("SELECT m.id, 'g:' || m.group_id AS room_id, a.username, m.body AS message, m.created_at, m.reply_to, m.changed_at
                        FROM chat_group_messages m JOIN accounts a ON a.id = m.user_id WHERE m.deleted_at IS NULL AND $where");
    foreach ($p as $k => $v) $st->bindValue($k, $v, PDO::PARAM_INT);
    $st->execute();
    return $st->fetchAll();
}

function groupList(PDO $db, int $me): array {
    $st = $db->prepare("SELECT g.id, g.name, g.owner_id, (SELECT COUNT(*) FROM chat_group_members x WHERE x.group_id = g.id) AS people, b.username AS added_by, m.joined_at,
                               l.body, l.created_at, l.user_id, a.username, " . CHAT_GROUP_UNREAD . " AS unread
                        FROM chat_group_members m JOIN chat_groups g ON g.id = m.group_id LEFT JOIN accounts b ON b.id = m.added_by
                        LEFT JOIN chat_group_messages l ON l.id = (SELECT MAX(id) FROM chat_group_messages x WHERE x.group_id = g.id AND x.deleted_at IS NULL) LEFT JOIN accounts a ON a.id = l.user_id
                        WHERE m.user_id = :me ORDER BY COALESCE(l.created_at, m.joined_at) DESC, g.id DESC LIMIT 200");
    $st->execute([':me' => $me]);
    return array_map(fn($g) => [
        'id' => (int)$g['id'], 'name' => $g['name'], 'owner' => (int)$g['owner_id'] === $me, 'people' => (int)$g['people'], 'unread' => (int)$g['unread'], 'added_by' => $g['added_by'],
        'at' => $g['created_at'] ?? $g['joined_at'],
        'last' => $g['username'] === null ? null : ['username' => $g['username'], 'mine' => (int)$g['user_id'] === $me, 'body' => textCut($g['body'], 120)],
    ], $st->fetchAll());
}

function groupMarkRead(PDO $db, int $id, int $me, int $upTo): void {
    $db->prepare('UPDATE chat_group_members SET last_read_id = :m WHERE group_id = :g AND user_id = :me AND (last_read_id IS NULL OR last_read_id < :m)')->execute([':m' => $upTo, ':g' => $id, ':me' => $me]);
}

/** Name of a group: one line, 1 to GROUP_NAME characters. */
function groupName(mixed $name): string {
    $name = is_string($name) ? trim(preg_replace('/[\s\x00-\x1F\x7F]+/u', ' ', $name) ?? '') : '';
    if ($name === '' || textLength($name) > GROUP_NAME) jsonFail('bad_name', 'The name of a group has 1 to ' . GROUP_NAME . ' characters', 400);
    return $name;
}

/** Adds one person (inside the transaction). Returns their id, or why not: 'no_user', 'cannot_add' (a block, never says whose), 'already', 'full'. */
function groupAdd(PDO $db, int $id, int $me, mixed $username): int|string {
    $st = $db->prepare('SELECT id FROM accounts WHERE username = :u');
    $st->execute([':u' => is_string($username) ? trim($username) : '']);
    $user = (int)$st->fetchColumn();
    if (!$user) return 'no_user';
    if ($user === $me) return 'already';
    if (dmBlocked($db, $me, $user)) return 'cannot_add';
    $st = $db->prepare('SELECT COUNT(*) AS n, COALESCE(SUM(user_id = :u), 0) AS already FROM chat_group_members WHERE group_id = :g');
    $st->execute([':g' => $id, ':u' => $user]);
    $now = $st->fetch();
    if ($now['already']) return 'already';
    if ((int)$now['n'] >= GROUP_PEOPLE) return 'full';
    $db->prepare('INSERT INTO chat_group_members (group_id, user_id, added_by) VALUES (:g, :u, :me)')->execute([':g' => $id, ':u' => $user, ':me' => $me]);
    return $user;
}

/** The name of the group and nothing else: who added them is inside. */
function groupTell(PDO $db, array $users, int $id, string $name): void {
    if (!$users) return;
    require_once __DIR__ . '/notifiche_lib.php';
    notifyUsers($db, $users, null, 'gruppo', 'Ti hanno aggiunto a un gruppo', $name, '/pages/chat.php#group/' . $id, true, true, null, ['You were added to a group', $name]);
}

try {
    $db = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = (string)($_GET['action'] ?? '');
        if ($action === 'list') jsonResponse(['success' => true, 'groups' => groupList($db, $me)]);
        if ($action !== 'thread' && $action !== 'since') jsonFail('unknown_action', 'Unknown action', 400);

        $id = (int)($_GET['id'] ?? 0);
        $peek = !empty($_GET['peek']);   // peek=1: the page is in the background, nothing is read yet
        $db->exec('BEGIN');              // one picture of the database: membership and messages cannot disagree
        $group = groupOf($db, $id, $me);

        if ($action === 'thread') {
            if (!$group) groupFail($db, 'not_found', 'Group not found', 404);
            $before = (int)($_GET['before'] ?? 0);
            $rows = array_reverse(groupRows($db, 'm.group_id = :g AND (:b = 0 OR m.id < :b) ORDER BY m.id DESC LIMIT ' . GROUP_PAGE, [':g' => $id, ':b' => $before]));
            $messages = chatMessages($db, $rows, $me, CHAT_GROUP);
            $st = $db->prepare('SELECT a.id, a.username FROM chat_group_members m JOIN accounts a ON a.id = m.user_id WHERE m.group_id = :g ORDER BY a.username COLLATE NOCASE');
            $st->execute([':g' => $id]);
            $people = array_map(fn($a) => ['id' => (int)$a['id'], 'username' => $a['username'], 'owner' => (int)$a['id'] === (int)$group['owner_id']], $st->fetchAll());
            $st = $db->prepare('SELECT username FROM accounts WHERE id = :i');
            $st->execute([':i' => (int)$group['added_by']]);
            $addedBy = $st->fetchColumn() ?: null;
            $db->exec('COMMIT');
            if (!$peek && !$before) groupMarkRead($db, $id, $me, $rows ? (int)end($rows)['id'] : 0);
            jsonResponse(['success' => true, 'messages' => $messages, 'has_more' => count($rows) === GROUP_PAGE,
                          'group' => ['id' => $id, 'name' => $group['name'], 'owner' => (int)$group['owner_id'] === $me, 'added_by' => $addedBy, 'people' => $people]]);
        }

        $open = null;
        if ($group) {
            $after = (int)($_GET['after'] ?? 0);
            $rows = groupRows($db, 'm.group_id = :g AND m.id > :a ORDER BY m.id LIMIT 100', [':g' => $id, ':a' => $after]);
            $changed = groupRows($db, 'm.group_id = :g AND m.id <= :a AND m.changed_at > :r ORDER BY m.changed_at LIMIT 100', [':g' => $id, ':a' => $after, ':r' => (int)($_GET['rev'] ?? 0)]);
            $st = $db->prepare('SELECT MAX(id) FROM chat_group_messages WHERE group_id = :g');
            $st->execute([':g' => $id]);
            $newest = (int)$st->fetchColumn();
            $st = $db->prepare("SELECT id FROM chat_group_messages WHERE group_id = :g AND deleted_at >= datetime('now', '-1 day')");
            $st->execute([':g' => $id]);
            $open = ['messages' => chatMessages($db, $rows, $me, CHAT_GROUP), 'updates' => array_map('chatUpdate', chatMessages($db, $changed, $me, CHAT_GROUP)),
                     'deleted' => array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN))];
        }
        $db->exec('COMMIT');
        if ($group && !$peek && ($upTo = $rows ? (int)end($rows)['id'] : min($after, $newest)) > (int)$group['last_read_id']) groupMarkRead($db, $id, $me, $upTo);
        jsonResponse(['success' => true, 'open' => $open, 'groups' => groupList($db, $me)]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    requireCsrf();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');
    $id = (int)($in['id'] ?? 0);

    [$limit, $window] = ['create' => [10, 3600], 'add' => [60, 3600], 'send' => [30, 60], 'react' => [30, 30], 'vote' => [30, 30]][$action] ?? [30, 60];
    if (!checkRateLimit('group_' . ($action === 'vote' ? 'react' : (in_array($action, ['create', 'add', 'send', 'react'], true) ? $action : 'other')), $limit, $window, 'user:' . $me)) jsonFail('slow_down', 'Too many requests, slow down', 429);
    // a suspended person can still leave, close or delete, not write to others
    if (in_array($action, ['create', 'add', 'rename', 'send', 'react', 'vote'], true) && ($reason = accountRestriction($db, $me))) jsonFail('restricted', $reason, 403);

    if ($action === 'create') {
        $name = groupName($in['name'] ?? null);
        $people = array_values(array_unique(array_filter(is_array($in['people'] ?? null) ? $in['people'] : [], 'is_string')));
        if (count($people) >= GROUP_PEOPLE) jsonFail('full', 'A group has at most ' . GROUP_PEOPLE . ' people', 400);
        $db->exec('BEGIN IMMEDIATE');
        $st = $db->prepare('SELECT COUNT(*) FROM chat_groups WHERE owner_id = :me');
        $st->execute([':me' => $me]);
        if ((int)$st->fetchColumn() >= GROUP_OWNED) groupFail($db, 'too_many', 'You already have ' . GROUP_OWNED . ' groups', 409);
        $db->prepare('INSERT INTO chat_groups (name, owner_id) VALUES (:n, :me)')->execute([':n' => $name, ':me' => $me]);
        $id = (int)$db->lastInsertId();
        $db->prepare('INSERT INTO chat_group_members (group_id, user_id, last_read_id) VALUES (:g, :me, 0)')->execute([':g' => $id, ':me' => $me]);
        $added = $refused = [];
        foreach ($people as $p) {
            $r = groupAdd($db, $id, $me, $p);
            if (is_int($r)) $added[] = $r; elseif ($r !== 'already') $refused[] = $p;
        }
        $db->exec('COMMIT');
        groupTell($db, $added, $id, $name);
        jsonResponse(['success' => true, 'id' => $id, 'refused' => $refused]);
    }

    // every other action is about one group: the lock comes first, so nobody can be removed between the check and the write
    if ($action === 'delete' || $action === 'drop') $db->exec('PRAGMA secure_delete = ON');   // the old text is overwritten in the file too, not only unlinked
    $db->exec('BEGIN IMMEDIATE');
    $message = null;
    if (in_array($action, ['delete', 'react', 'vote'], true)) {
        $st = $db->prepare('SELECT id, group_id, user_id, reported_at FROM chat_group_messages WHERE id = :m AND deleted_at IS NULL');
        $st->execute([':m' => (int)($in['message_id'] ?? 0)]);
        $message = $st->fetch() ?: null;
        $id = (int)($message['group_id'] ?? 0);
    }
    $group = groupOf($db, $id, $me);
    // an administrator can remove a message somebody reported (/delmsg, its number is in the notification), and do nothing else in the group
    $moderates = $action === 'delete' && !empty($_SESSION['is_admin']) && !empty($message['reported_at']);
    if (!$group && !$moderates) groupFail($db, 'not_found', 'Not found', 404);
    $owner = $moderates || (int)$group['owner_id'] === $me;
    if (in_array($action, ['rename', 'add', 'remove', 'owner', 'drop'], true) && !$owner) groupFail($db, 'not_owner', 'Only the owner of the group can do this', 403);

    if ($action === 'send') {
        $body = trim(preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', is_string($in['message'] ?? null) ? $in['message'] : '') ?? '');   // line breaks stay
        if ($body === '') groupFail($db, 'empty', 'Message is empty', 400);
        if (textLength($body) > GROUP_MESSAGE) groupFail($db, 'too_long', 'Message is too long (max ' . GROUP_MESSAGE . ')', 400);
        $poll = null;
        if (preg_match('~^/poll(\s.*)?$~is', $body, $m)) {
            $poll = chatParsePoll($m[1] ?? '');
            if (!$poll) groupFail($db, 'poll_usage', 'USAGE: /poll Question? | choice | choice (2 to 6 different choices, at most 80 characters each)', 400);
            $body = $poll[0];
        }
        $replyTo = (int)($in['reply_to'] ?? 0) ?: null;
        if ($replyTo && !groupRows($db, 'm.group_id = :g AND m.id = :r', [':g' => $id, ':r' => $replyTo])) groupFail($db, 'quote_gone', 'The message you are answering is not there any more', 404);
        $db->prepare('INSERT INTO chat_group_messages (group_id, user_id, body, reply_to) VALUES (:g, :me, :b, :r)')->execute([':g' => $id, ':me' => $me, ':b' => $body, ':r' => $replyTo]);
        $new = (int)$db->lastInsertId();
        if ($poll) $db->prepare('INSERT INTO chat_group_polls (message_id, options) VALUES (:m, :o)')->execute([':m' => $new, ':o' => json_encode($poll[1])]);
        $out = ['message' => chatMessages($db, groupRows($db, 'm.id = :m', [':m' => $new]), $me, CHAT_GROUP)[0]];
        $db->exec('COMMIT');
        jsonResponse(['success' => true] + $out);
    }

    if ($action === 'react' || $action === 'vote') {
        $mid = (int)$message['id'];
        if ($action === 'react') {
            if (!in_array($in['emoji'] ?? null, CHAT_EMOJI, true) || !is_bool($in['on'] ?? null)) groupFail($db, 'invalid', 'Invalid parameters', 400);
            $db->prepare($in['on'] ? 'INSERT OR IGNORE INTO chat_group_reactions (message_id, user_id, emoji) VALUES (:m, :u, :e)'
                                   : 'DELETE FROM chat_group_reactions WHERE message_id = :m AND user_id = :u AND emoji = :e')->execute([':m' => $mid, ':u' => $me, ':e' => $in['emoji']]);
        } else {
            $st = $db->prepare('SELECT options FROM chat_group_polls WHERE message_id = :m');
            $st->execute([':m' => $mid]);
            $options = json_decode((string)$st->fetchColumn(), true);
            if (!is_int($in['choice'] ?? null) || !isset($options[$in['choice']])) groupFail($db, 'not_found', 'Not found', 404);
            $db->prepare('INSERT INTO chat_group_poll_votes (message_id, user_id, choice) VALUES (:m, :u, :c) ON CONFLICT(message_id, user_id) DO UPDATE SET choice = excluded.choice')
               ->execute([':m' => $mid, ':u' => $me, ':c' => $in['choice']]);
        }
        // always growing, set under the write lock: "since" follows it, the page drops an answer older than what it shows (like chat_react.php)
        $db->prepare('UPDATE chat_group_messages SET changed_at = MAX(:now, 1 + COALESCE((SELECT MAX(changed_at) FROM chat_group_messages WHERE group_id = :g), 0)) WHERE id = :m')
           ->execute([':now' => (int)(microtime(true) * 1000), ':g' => $id, ':m' => $mid]);
        $update = chatUpdate(chatMessages($db, groupRows($db, 'm.id = :m', [':m' => $mid]), $me, CHAT_GROUP)[0]);
        $db->exec('COMMIT');
        jsonResponse(['success' => true, 'update' => $update]);
    }

    if ($action === 'delete') {
        if ((int)$message['user_id'] !== $me && !$owner) groupFail($db, 'not_yours', 'Only its author or the owner of the group can delete a message', 403);
        $db->prepare("UPDATE chat_group_messages SET body = '', deleted_at = CURRENT_TIMESTAMP WHERE id = :m")->execute([':m' => $message['id']]);
        $db->exec('COMMIT');
        jsonResponse(['success' => true]);
    }

    if ($action === 'accept') {
        $db->prepare('UPDATE chat_group_members SET added_by = NULL WHERE group_id = :g AND user_id = :me')->execute([':g' => $id, ':me' => $me]);
        $db->exec('COMMIT');
        jsonResponse(['success' => true]);
    }

    if ($action === 'leave') {
        if (!empty($in['block']) && $group['added_by']) $db->prepare('INSERT OR IGNORE INTO dm_blocks (blocker_id, blocked_id) VALUES (:me, :o)')->execute([':me' => $me, ':o' => $group['added_by']]);
        chatGroupLeave($db, $id, $me);
        $db->exec('COMMIT');
        jsonResponse(['success' => true]);
    }

    if ($action === 'rename') {
        $name = groupName($in['name'] ?? null);
        $db->prepare('UPDATE chat_groups SET name = :n WHERE id = :g')->execute([':n' => $name, ':g' => $id]);
        $db->exec('COMMIT');
        jsonResponse(['success' => true]);
    }

    if ($action === 'add') {
        $r = groupAdd($db, $id, $me, $in['username'] ?? null);
        if (!is_int($r)) groupFail($db, $r, ['no_user' => 'There is nobody with that name', 'cannot_add' => 'This person cannot be added', 'already' => 'Already in the group', 'full' => 'The group is full'][$r], $r === 'no_user' ? 404 : 409);
        $db->exec('COMMIT');
        groupTell($db, [$r], $id, $group['name']);
        jsonResponse(['success' => true]);
    }

    if ($action === 'remove' || $action === 'owner') {
        $user = (int)($in['user_id'] ?? 0);
        if ($user === $me || !groupOf($db, $id, $user)) groupFail($db, 'no_user', 'This person is not in the group', 404);
        if ($action === 'remove') chatGroupLeave($db, $id, $user);
        else {
            $st = $db->prepare('SELECT COUNT(*) FROM chat_groups WHERE owner_id = :u');
            $st->execute([':u' => $user]);
            if ((int)$st->fetchColumn() >= GROUP_OWNED) groupFail($db, 'owner_full', 'This person already has too many groups', 409);
            $db->prepare('UPDATE chat_groups SET owner_id = :u WHERE id = :g')->execute([':u' => $user, ':g' => $id]);
        }
        $db->exec('COMMIT');
        jsonResponse(['success' => true]);
    }

    if ($action === 'drop') {
        $db->prepare('DELETE FROM chat_groups WHERE id = :g')->execute([':g' => $id]);
        $db->exec('COMMIT');
        jsonResponse(['success' => true]);
    }

    groupFail($db, 'unknown_action', 'Unknown action', 400);
} catch (Throwable $e) {
    try { getDbConnection()->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
    failInternal('GROUPS', $e);
}
