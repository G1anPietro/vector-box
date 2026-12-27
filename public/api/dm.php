<?php
// public/api/dm.php
// Private messages between registered users (guests cannot use them).
// Every query is scoped to the logged-in user: there is deliberately no admin path to read
// other people's conversations, and message bodies are never written to logs.
//
// GET  ?action=conversations              -> my conversations (last message, unread count)
// GET  ?action=thread&with=ID[&before=ID][&peek=1] -> messages with one user (newest 50), marks them read (not with peek=1)
// GET  ?action=since&after=ID[&with=ID]   -> my messages newer than ID (live polling); of the open conversation also the last of mine that was read and the ones deleted lately
// GET  ?action=unread                   -> how many messages (private and of my groups), and matches by turns, wait for me (the numbers in the bar, js/scrivania.js)
// GET  ?action=users&q=TEXT               -> registered users whose name starts with TEXT
// GET  ?action=blocks                     -> users I blocked
// GET  ?action=my_key                     -> my encryption key, with the private half wrapped by my recovery phrase
// POST {action:"send", to, body[, from_key, to_key]} (with the keys: body is sealed by js/dm-cifra.js) | {action:"delete", id} (my own: the text goes for both) | {action:"block"|"unblock", user_id}
// POST {action:"key", public, wrapped:{salt, iv, iter, data}, replace: id of my present key or null} | {action:"enc", on:true|false}
// Encryption holds in a conversation when both have it on: then a readable message is refused. The server never sees the private keys or the phrases.
require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/rate_limiter.php';

const DM_MAX_LENGTH = 1000;
const DM_MAX_SEALED = 4100;   // 1000 UTF-16 units: at most 3000 bytes, plus IV and tag, in base64
const DM_PAGE = 50;

initSession();
requireLogin();
header('Cache-Control: no-store');

$me = (int)$_SESSION['user_id'];

function dmUser(PDO $db, int $id): ?array {
    $st = $db->prepare('SELECT id, username FROM accounts WHERE id = :id');
    $st->execute([':id' => $id]);
    return $st->fetch() ?: null;
}

function dmFormat(array $m, int $me): array {
    return [
        'id' => (int)$m['id'],
        'from' => (int)$m['sender_id'],
        'to' => (int)$m['recipient_id'],
        'mine' => (int)$m['sender_id'] === $me,
        'body' => $m['body'],
        'created_at' => $m['created_at'],
        'read' => $m['read_at'] !== null,
        'deleted' => $m['deleted_at'] !== null,
        'enc' => $m['from_key'] !== null ? [(int)$m['from_key'], (int)$m['to_key']] : null,
    ];
}

/** The present encryption key of a person, or null when they never made one. */
function dmKey(PDO $db, int $userId): ?array {
    $st = $db->prepare('SELECT id, public_key, wrapped, active FROM dm_keys WHERE user_id = :u ORDER BY id DESC LIMIT 1');
    $st->execute([':u' => $userId]);
    return $st->fetch() ?: null;
}

/** What the page compares to notice that somebody changed key or switched the encryption. */
function dmEncState(?array ...$keys): string {
    return implode(':', array_map(fn($k) => $k ? $k['id'] . ($k['active'] ? '+' : '-') : '0', $keys));
}

try {
    $db = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = (string)($_GET['action'] ?? '');

        if ($action === 'unread') {
            $st = $db->prepare('SELECT COUNT(*) FROM dm_messages WHERE recipient_id = :me AND read_at IS NULL AND deleted_at IS NULL');
            $st->execute([':me' => $me]);
            $unread = (int)$st->fetchColumn();
            $st = $db->prepare('SELECT COALESCE(SUM(' . CHAT_GROUP_UNREAD . '), 0) FROM chat_group_members m WHERE m.user_id = :me');
            $st->execute([':me' => $me]);
            $unread += (int)$st->fetchColumn();
            $st = $db->prepare("SELECT COUNT(*) FROM turn_matches WHERE (status = 'play' AND turn_id = :me) OR (status = 'wait' AND b_id = :me)");
            $st->execute([':me' => $me]);
            jsonResponse(['success' => true, 'unread' => $unread, 'turns' => (int)$st->fetchColumn()]);
        }

        if ($action === 'conversations') {
            $st = $db->prepare('SELECT partner, MAX(id) AS last_id FROM (
                                    SELECT recipient_id AS partner, id FROM dm_messages WHERE sender_id = :me
                                    UNION ALL
                                    SELECT sender_id AS partner, id FROM dm_messages WHERE recipient_id = :me
                                ) GROUP BY partner ORDER BY last_id DESC LIMIT 100');
            $st->execute([':me' => $me]);
            $rows = $st->fetchAll();

            $msg = $db->prepare('SELECT * FROM dm_messages WHERE id = :id');
            $unread = $db->prepare('SELECT COUNT(*) FROM dm_messages WHERE recipient_id = :me AND sender_id = :p AND read_at IS NULL AND deleted_at IS NULL');
            $blocked = $db->prepare('SELECT 1 FROM dm_blocks WHERE blocker_id = :me AND blocked_id = :p');
            $out = [];
            foreach ($rows as $r) {
                $partner = dmUser($db, (int)$r['partner']);
                if (!$partner) continue;
                $msg->execute([':id' => $r['last_id']]);
                $unread->execute([':me' => $me, ':p' => $partner['id']]);
                $blocked->execute([':me' => $me, ':p' => $partner['id']]);
                $out[] = [
                    'user' => ['id' => (int)$partner['id'], 'username' => $partner['username']],
                    'last' => dmFormat($msg->fetch(), $me),
                    'unread' => (int)$unread->fetchColumn(),
                    'blocked' => (bool)$blocked->fetchColumn(),
                ];
            }
            jsonResponse(['success' => true, 'me' => $me, 'conversations' => $out]);
        }

        if ($action === 'thread') {
            $other = dmUser($db, (int)($_GET['with'] ?? 0));
            if (!$other || (int)$other['id'] === $me) jsonFail('not_found', 'User not found', 404);
            $before = (int)($_GET['before'] ?? 0);
            $st = $db->prepare('SELECT * FROM dm_messages
                                WHERE ((sender_id = :me AND recipient_id = :o) OR (sender_id = :o AND recipient_id = :me))
                                  AND (:before = 0 OR id < :before)
                                ORDER BY id DESC LIMIT ' . DM_PAGE);
            $st->bindValue(':me', $me, PDO::PARAM_INT);
            $st->bindValue(':o', (int)$other['id'], PDO::PARAM_INT);
            $st->bindValue(':before', $before, PDO::PARAM_INT);
            $st->execute();
            $messages = array_reverse(array_map(fn($m) => dmFormat($m, $me), $st->fetchAll()));

            if (empty($_GET['peek'])) {   // peek=1: the page shows the list, or is in the background: nothing is read yet
                $db->prepare('UPDATE dm_messages SET read_at = CURRENT_TIMESTAMP WHERE recipient_id = :me AND sender_id = :o AND read_at IS NULL')
                   ->execute([':me' => $me, ':o' => $other['id']]);
            }

            $iBlocked = $db->prepare('SELECT 1 FROM dm_blocks WHERE blocker_id = :me AND blocked_id = :o');
            $iBlocked->execute([':me' => $me, ':o' => $other['id']]);

            $mine = dmKey($db, $me);
            $theirs = dmKey($db, (int)$other['id']);
            $short = fn(?array $k) => $k ? ['id' => (int)$k['id'], 'pub' => $k['public_key'], 'active' => (bool)$k['active']] : null;
            $st = $db->prepare('SELECT id, public_key FROM dm_keys WHERE user_id IN (:me, :o)');
            $st->execute([':me' => $me, ':o' => $other['id']]);
            $pubs = array_column($st->fetchAll(), 'public_key', 'id');
            $st = $db->prepare('SELECT 1 FROM dm_messages WHERE from_key IS NOT NULL AND ((sender_id = :me AND recipient_id = :o) OR (sender_id = :o AND recipient_id = :me)) LIMIT 1');
            $st->execute([':me' => $me, ':o' => $other['id']]);

            jsonResponse([
                'success' => true,
                'me' => $me,
                'enc' => ['state' => dmEncState($mine, $theirs), 'me' => $short($mine), 'other' => $short($theirs), 'pubs' => (object)$pubs, 'had' => (bool)$st->fetchColumn()],
                'user' => ['id' => (int)$other['id'], 'username' => $other['username']],
                'messages' => $messages,
                'more' => count($messages) === DM_PAGE,
                'blocked' => (bool)$iBlocked->fetchColumn(),
                // whether I can write here; never says which side blocked
                'can_send' => !dmBlocked($db, $me, (int)$other['id']),
            ]);
        }

        if ($action === 'since') {
            $st = $db->prepare('SELECT * FROM dm_messages WHERE (sender_id = :me OR recipient_id = :me) AND id > :after ORDER BY id LIMIT 100');
            $st->bindValue(':me', $me, PDO::PARAM_INT);
            $st->bindValue(':after', (int)($_GET['after'] ?? 0), PDO::PARAM_INT);
            $st->execute();
            $out = ['success' => true, 'messages' => array_map(fn($m) => dmFormat($m, $me), $st->fetchAll())];
            if ($with = (int)($_GET['with'] ?? 0)) {
                $st = $db->prepare('SELECT id FROM dm_messages WHERE sender_id = :me AND recipient_id = :o AND read_at IS NOT NULL ORDER BY id DESC LIMIT 1');
                $st->execute([':me' => $me, ':o' => $with]);
                $out['seen'] = (int)$st->fetchColumn();
                $st = $db->prepare("SELECT id FROM dm_messages WHERE deleted_at >= datetime('now', '-1 day') AND ((sender_id = :me AND recipient_id = :o) OR (sender_id = :o AND recipient_id = :me))");
                $st->execute([':me' => $me, ':o' => $with]);
                $out['enc_state'] = dmEncState(dmKey($db, $me), dmKey($db, $with));
                $out['deleted'] = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
            }
            jsonResponse($out);
        }

        if ($action === 'users') {
            $q = trim((string)($_GET['q'] ?? ''));
            if ($q === '') jsonResponse(['success' => true, 'users' => []]);
            if (!checkRateLimit('dm_users', 30, 60, 'user:' . $me)) jsonResponse(['success' => false, 'error' => 'Too many searches'], 429);
            $like = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
            $st = $db->prepare("SELECT id, username FROM accounts WHERE username LIKE :q ESCAPE '\\' AND id != :me ORDER BY username LIMIT 10");
            $st->execute([':q' => $like, ':me' => $me]);
            jsonResponse(['success' => true, 'users' => array_map(fn($u) => ['id' => (int)$u['id'], 'username' => $u['username']], $st->fetchAll())]);
        }

        if ($action === 'my_key') {
            $k = dmKey($db, $me);
            jsonResponse(['success' => true, 'me' => $me, 'key' => $k ? ['id' => (int)$k['id'], 'pub' => $k['public_key'], 'active' => (bool)$k['active'], 'wrapped' => json_decode($k['wrapped'], true)] : null]);
        }

        if ($action === 'blocks') {
            $st = $db->prepare('SELECT a.id, a.username FROM dm_blocks b JOIN accounts a ON a.id = b.blocked_id WHERE b.blocker_id = :me ORDER BY a.username');
            $st->execute([':me' => $me]);
            jsonResponse(['success' => true, 'users' => array_map(fn($u) => ['id' => (int)$u['id'], 'username' => $u['username']], $st->fetchAll())]);
        }

        jsonFail('unknown_action', 'Unknown action', 400);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    requireCsrf();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');

    if ($action === 'send') {
        $restriction = accountRestriction($db, $me);
        if ($restriction) jsonFail('restricted', $restriction, 403);
        if (!checkRateLimit('dm_send', 30, 60, 'user:' . $me)) jsonFail('slow_down', 'Too many messages, slow down', 429);

        $other = dmUser($db, (int)($in['to'] ?? 0));
        if (!$other || (int)$other['id'] === $me) jsonFail('not_found', 'User not found', 404);
        if (dmBlocked($db, $me, (int)$other['id'])) jsonFail('blocked', 'You cannot write to this user', 403);

        $sealed = isset($in['from_key']) || isset($in['to_key']);
        if ($sealed) {
            $body = is_string($in['body'] ?? null) ? $in['body'] : '';
            if (!preg_match('/^[A-Za-z0-9_-]{39,' . DM_MAX_SEALED . '}$/D', $body)) jsonFail('invalid', 'Invalid encrypted message', 400);
        } else {
            // Keep line breaks, drop other control characters
            $body = trim(preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', (string)($in['body'] ?? '')) ?? '');
            if ($body === '') jsonFail('empty', 'Message is empty', 400);
            if (textLength($body) > DM_MAX_LENGTH) jsonFail('too_long', 'Message is too long (max ' . DM_MAX_LENGTH . ')', 400);
        }

        // the keys are read under the same lock as the write: nobody can switch the encryption on in between
        $db->exec('BEGIN IMMEDIATE');
        $mine = dmKey($db, $me);
        $theirs = dmKey($db, (int)$other['id']);
        $both = !empty($mine['active']) && !empty($theirs['active']);
        $refusal = match (true) {
            $both && !$sealed => ['needs_encryption', 'This conversation is encrypted: the message was not sent'],
            !$both && $sealed => ['encryption_off', 'One of you switched the encryption off: the message was not sent'],
            $sealed && ((int)$in['from_key'] !== (int)$mine['id'] || (int)$in['to_key'] !== (int)$theirs['id']) => ['key_changed', 'The key changed: the message was not sent'],
            default => null,
        };
        if ($refusal) {
            $db->exec('ROLLBACK');
            jsonFail($refusal[0], $refusal[1], 409);
        }
        $db->prepare('INSERT INTO dm_messages (sender_id, recipient_id, body, from_key, to_key) VALUES (:s, :r, :b, :fk, :tk)')
           ->execute([':s' => $me, ':r' => $other['id'], ':b' => $body, ':fk' => $sealed ? $mine['id'] : null, ':tk' => $sealed ? $theirs['id'] : null]);
        $id = $db->lastInsertId();
        $db->exec('COMMIT');
        $st = $db->prepare('SELECT * FROM dm_messages WHERE id = :id');
        $st->execute([':id' => $id]);
        jsonResponse(['success' => true, 'message' => dmFormat($st->fetch(), $me)]);
    }

    if ($action === 'key') {
        if (!checkRateLimit('dm_key', 10, 3600, 'user:' . $me)) jsonFail('slow_down', 'Too many new keys, try again later', 429);
        $w = is_array($in['wrapped'] ?? null) ? $in['wrapped'] : [];
        $b64 = fn($v, int $min, int $max) => is_string($v) && preg_match('/^[A-Za-z0-9_-]{' . $min . ',' . $max . '}$/D', $v);
        if (!$b64($in['public'] ?? null, 87, 87) || $in['public'][0] !== 'B' || !$b64($w['salt'] ?? null, 22, 64) || !$b64($w['iv'] ?? null, 16, 16)
            || !$b64($w['data'] ?? null, 100, 400) || !is_int($w['iter'] ?? null) || $w['iter'] < 600000 || $w['iter'] > 5000000) {
            jsonFail('invalid', 'Invalid key', 400);
        }
        $db->exec('BEGIN IMMEDIATE');
        if ((int)(dmKey($db, $me)['id'] ?? 0) !== (int)($in['replace'] ?? 0)) {
            $db->exec('ROLLBACK');
            jsonFail('key_changed', 'Your key was changed on another device', 409);
        }
        $db->prepare("UPDATE dm_keys SET active = 0, wrapped = '' WHERE user_id = :u")->execute([':u' => $me]);
        $db->prepare('INSERT INTO dm_keys (user_id, public_key, wrapped) VALUES (:u, :p, :w)')
           ->execute([':u' => $me, ':p' => $in['public'], ':w' => json_encode(['salt' => $w['salt'], 'iv' => $w['iv'], 'iter' => $w['iter'], 'data' => $w['data']])]);
        $id = (int)$db->lastInsertId();
        $db->exec('COMMIT');
        jsonResponse(['success' => true, 'id' => $id]);
    }

    if ($action === 'enc') {
        if (!is_bool($in['on'] ?? null)) jsonFail('invalid', 'Invalid parameters', 400);
        if (!checkRateLimit('dm_enc', 20, 60, 'user:' . $me)) jsonFail('slow_down', 'Too many requests, slow down', 429);
        $st = $db->prepare('UPDATE dm_keys SET active = :a WHERE id = (SELECT MAX(id) FROM dm_keys WHERE user_id = :u)');
        $st->execute([':a' => (int)$in['on'], ':u' => $me]);
        if (!$st->rowCount()) jsonFail('not_found', 'You have no key yet', 404);
        jsonResponse(['success' => true]);
    }

    if ($action === 'delete') {
        if (!checkRateLimit('dm_delete', 60, 60, 'user:' . $me)) jsonFail('slow_down', 'Too many requests, slow down', 429);
        $db->exec('PRAGMA secure_delete = ON');   // the old text is overwritten in the file too, not only unlinked
        $st = $db->prepare("UPDATE dm_messages SET body = '', deleted_at = CURRENT_TIMESTAMP WHERE id = :id AND sender_id = :me AND deleted_at IS NULL");
        $st->execute([':id' => (int)($in['id'] ?? 0), ':me' => $me]);
        if (!$st->rowCount()) jsonFail('not_found', 'Message not found', 404);
        jsonResponse(['success' => true]);
    }

    if ($action === 'block' || $action === 'unblock') {
        $other = dmUser($db, (int)($in['user_id'] ?? 0));
        if (!$other || (int)$other['id'] === $me) jsonFail('not_found', 'User not found', 404);
        $sql = $action === 'block'
            ? 'INSERT OR IGNORE INTO dm_blocks (blocker_id, blocked_id) VALUES (:me, :o)'
            : 'DELETE FROM dm_blocks WHERE blocker_id = :me AND blocked_id = :o';
        $db->prepare($sql)->execute([':me' => $me, ':o' => $other['id']]);
        jsonResponse(['success' => true, 'blocked' => $action === 'block']);
    }

    jsonFail('unknown_action', 'Unknown action', 400);
} catch (Throwable $e) {
    try { getDbConnection()->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
    failInternal('DM', $e);
}
