<?php
// public/api/partite.php — matches by turns between accounts (rules and notifications: partite_lib.php). Logged-in users only.
//
// GET  ?action=list               -> my matches and challenges, the last touched first
// GET  ?action=match&id=[&v=N]    -> one match with its board; {same: true} when it is still version N
// GET  ?action=invite&code=       -> who made an open challenge, and to what
// POST {action:"new", kind, to: username | null}   null = a challenge for whoever opens the link; if that person already asked me for the same game, it is accepted
//      {action:"accept", id | code} | {action:"drop", id} (a challenge: refused, or taken back) | {action:"move", id, move} | {action:"resign", id}
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/debug_logger.php';
require_once __DIR__ . '/partite_lib.php';

initSession();
requireLogin();
header('Cache-Control: no-store');
$me = (int)$_SESSION['user_id'];

const MATCH_ERRORS = [   // code => [text, status]
    'gone' => ['This challenge is no longer there', 404], 'no_user' => ['Nobody has this name', 404], 'yourself' => ['You cannot challenge yourself', 400],
    'refused' => ['You cannot challenge this person', 403], 'too_many' => ['Too many matches open', 409], 'already' => ['You already sent this challenge', 409],
    'not_your_turn' => ['It is not your turn', 409], 'bad_move' => ['This move is not allowed', 400], 'bad_kind' => ['Unknown game', 400],
];
$fail = fn(string $code) => jsonFail($code, ...MATCH_ERRORS[$code]);
/** A match I play in, or 404. */
$mine = function (PDO $db, int $id) use ($me, $fail): array {
    $m = matchLoad($db, $id);
    if (!$m || !in_array($me, [(int)$m['a_id'], (int)$m['b_id']], true)) $fail('gone');
    return $m;
};

try {
    $db = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = (string)($_GET['action'] ?? '');
        if ($action === 'list') {
            $st = $db->prepare("SELECT m.*, a.username AS a_name, b.username AS b_name FROM turn_matches m JOIN accounts a ON a.id = m.a_id LEFT JOIN accounts b ON b.id = m.b_id
                                WHERE m.a_id = :u OR m.b_id = :u ORDER BY m.status = 'ended', m.moved_at DESC LIMIT 60");
            $st->execute([':u' => $me]);
            jsonResponse(['success' => true, 'matches' => array_map(fn($m) => matchView($m, $me), $st->fetchAll())]);
        }
        if ($action === 'match') {
            $m = $mine($db, (int)($_GET['id'] ?? 0));
            $seen = (int)$m['a_id'] === $me ? 'seen_a' : 'seen_b';
            $same = (int)($_GET['v'] ?? 0) === (int)$m['version'];
            if ($same && time() - (int)$m[$seen] < MATCH_HERE_SEC / 2) jsonResponse(['success' => true, 'same' => true]);
            // the board is on the screen: its notification has done its job
            $db->prepare("UPDATE turn_matches SET $seen = :t WHERE id = :id")->execute([':t' => time(), ':id' => $m['id']]);
            $db->prepare("UPDATE notifications SET read_at = :t WHERE user_id = :u AND kind = 'partita' AND url IN (:l, :c) AND read_at IS NULL")->execute([':t' => time(), ':u' => $me, ':l' => '/pages/partita.php?id=' . $m['id'], ':c' => '/pages/partite.php#sfida-' . $m['id']]);
            jsonResponse(['success' => true] + ($same ? ['same' => true] : ['match' => matchView($m, $me, true)]));
        }
        if ($action === 'invite') {
            if (!checkRateLimit('match_invite', 30, 600, 'user:' . $me)) jsonFail('slow_down', 'Too many attempts', 429);
            $st = $db->prepare("SELECT id FROM turn_matches WHERE code = :c AND status = 'wait'");
            $st->execute([':c' => (string)($_GET['code'] ?? '')]);
            $m = matchLoad($db, (int)$st->fetchColumn());
            if (!$m || dmBlocked($db, $me, (int)$m['a_id'])) $fail('gone');
            jsonResponse(['success' => true, 'kind' => $m['kind'], 'from' => $m['a_name'], 'mine' => (int)$m['a_id'] === $me]);
        }
        jsonFail('unknown_action', 'Unknown action');
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    requireCsrf();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');
    if (!in_array($action, ['new', 'accept', 'drop', 'move', 'resign'], true)) jsonFail('unknown_action', 'Unknown action');
    if ($why = accountRestriction($db, $me)) jsonFail('restricted', $why, 403);
    if (!checkRateLimit('match_' . ($action === 'new' ? 'new' : 'play'), $action === 'new' ? 20 : 120, $action === 'new' ? 3600 : 60, 'user:' . $me)) jsonFail('slow_down', 'Too many requests', 429);

    $error = null;
    $id = (int)($in['id'] ?? 0);
    $tell = true;
    $db->exec('BEGIN IMMEDIATE');
    try {
        if ($action === 'new') {
            $kind = (string)($in['kind'] ?? '');
            $to = trim((string)($in['to'] ?? ''));
            $st = $db->prepare('SELECT id FROM accounts WHERE LOWER(username) = LOWER(:n) ORDER BY username = :n DESC LIMIT 1');
            $st->execute([':n' => $to]);
            $other = $to === '' ? null : (int)$st->fetchColumn();
            $st = $db->prepare("SELECT id, a_id FROM turn_matches WHERE status = 'wait' AND kind = :k AND ((a_id = :o AND b_id = :me) OR (a_id = :me AND b_id IS :o)) ORDER BY a_id = :me LIMIT 1");
            $st->bindValue(':k', $kind);
            $st->bindValue(':me', $me, PDO::PARAM_INT);
            $st->bindValue(':o', $other, $other === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
            $st->execute();
            $open = $st->fetch();
            if (!in_array($kind, TAVOLO_KINDS, true)) $error = 'bad_kind';
            elseif ($other === 0) $error = 'no_user';
            elseif ($other === $me) $error = 'yourself';
            elseif ($other !== null && dmBlocked($db, $me, $other)) $error = 'refused';
            elseif ($open && (int)$open['a_id'] !== $me) $error = matchAccept($db, matchLoad($db, $id = (int)$open['id']), $me);
            elseif ($open && $other !== null) $error = 'already';
            elseif ($open) { $id = (int)$open['id']; $tell = false; }   // the open link of this game is still good: the same one again
            elseif (matchOpenCount($db, $me) >= MATCH_OPEN_MAX) $error = 'too_many';
            else {
                $db->prepare('INSERT INTO turn_matches (kind, a_id, b_id, code, created_at, moved_at) VALUES (:k, :a, :b, :c, :t, :t)')
                   ->execute([':k' => $kind, ':a' => $me, ':b' => $other, ':c' => $other === null ? bin2hex(random_bytes(8)) : null, ':t' => time()]);
                $id = (int)$db->lastInsertId();
            }
        } elseif ($action === 'accept') {
            if (isset($in['code'])) {
                $st = $db->prepare('SELECT id FROM turn_matches WHERE code = :c');
                $st->execute([':c' => (string)$in['code']]);
                $id = (int)$st->fetchColumn();
            }
            $m = matchLoad($db, $id);
            $error = $m ? matchAccept($db, $m, $me) : 'gone';
        } else {
            $m = matchLoad($db, $id);
            if (!$m || !in_array($me, [(int)$m['a_id'], (int)$m['b_id']], true) || $m['status'] !== ($action === 'drop' ? 'wait' : 'play')) $error = 'gone';
            elseif ($action === 'drop') {
                $db->prepare('DELETE FROM turn_matches WHERE id = :id')->execute([':id' => $id]);
                $tell = false;   // a refusal is not announced
            } else {
                $g = json_decode($m['state'], true);
                if ($action === 'resign') tavoloEnd($g, 'resign', 1 - array_search($me, $g['seats'], true));
                elseif ((int)$m['turn_id'] !== $me) $error = 'not_your_turn';
                elseif (!tavoloMove($g, $in['move'] ?? null)) $error = 'bad_move';
                if ($error === null) matchSave($db, $m, $g);
            }
        }
        $db->exec($error === null ? 'COMMIT' : 'ROLLBACK');
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
    if ($error !== null) $fail($error);
    // the push goes out after the answer: it can take seconds
    if ($tell) register_shutdown_function(function () use ($db, $id, $me) {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        try { matchTellOther($db, $id, $me); } catch (Throwable $e) { logSystemError('MATCHES', $e->getMessage()); }
    });
    $m = matchLoad($db, $id);
    jsonResponse(['success' => true, 'match' => $m ? matchView($m, $me, true) : null]);
} catch (Throwable $e) {
    failInternal('MATCHES', $e);
}
