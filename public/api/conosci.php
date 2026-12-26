<?php
// public/api/conosci.php — "How well do you know me?" (pages/conosci.html, js/conosci.js). No account: the owner of a quiz has a secret token
// that stays on that phone, the friends have the code of the link. The questions are in assets/conosci/domande.json; here only their ids and
// the number of the chosen answer. Everything goes 30 days after the quiz was made (api/retention.php), or when its owner deletes it.
//   GET  ?id=<id>                                        {name, questions:[id…], expires_at}: never the right answers, nor who has played
//   POST {action:'create', name, answers:[[id,n]…]}      -> {id, token, expires_at}
//   POST {action:'play', id, name, answers:[n…]}         -> {score, right:[n…]}: the answers leave only here, after the friend's own
//   POST {action:'results', id, token}                   -> {name, answers, plays:[{name, score, at}], expires_at}
//   POST {action:'delete', id, token}
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/retention.php';
require_once __DIR__ . '/spia_lib.php';   // spiaCleanName, spiaNameKey

const CONOSCI_QUESTIONS = 10;
const CONOSCI_MAX_PLAYS = 100;

header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex');
header('Referrer-Policy: no-referrer');

function conosciToken(): string { return rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '='); }

/** The quiz with this id, or the "gone" answer. */
function conosciQuiz(PDO $db, $id): array {
    $st = $db->prepare('SELECT * FROM conosci_quizzes WHERE id = :id AND created_at > :t');
    $st->execute([':id' => is_string($id) && preg_match('/^[A-Za-z0-9_-]{22}$/', $id) ? $id : '', ':t' => time() - retentionDays('CONOSCI') * 86400]);
    $q = $st->fetch();
    $st->closeCursor();
    if (!$q) jsonFail('gone', 'This quiz does not exist any more', 404);
    $q['answers'] = json_decode($q['answers'], true);
    $q['expires_at'] = (int)$q['created_at'] + retentionDays('CONOSCI') * 86400;
    return $q;
}
/** The same quiz, for its owner only: a wrong token looks like a quiz that is gone. */
function conosciMine(PDO $db, array $in): array {
    $q = conosciQuiz($db, $in['id'] ?? null);
    if (!is_string($in['token'] ?? null) || !hash_equals($q['token_hash'], hash('sha256', $in['token']))) jsonFail('gone', 'This quiz does not exist any more', 404);
    return $q;
}
function conosciName($s): string {
    $name = is_string($s) && strlen($s) <= 200 ? spiaCleanName($s) : '';
    if ($name === '') jsonFail('bad_name', 'Write a name', 400);
    return $name;
}

initSession();

try {
    $db = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (!checkRateLimit('conosci_open', 120, 60, null, false)) jsonFail('slow_down', 'Too many requests', 429);
        $q = conosciQuiz($db, $_GET['id'] ?? null);
        jsonResponse(['success' => true, 'name' => $q['name'], 'questions' => array_column($q['answers'], 0), 'expires_at' => $q['expires_at']]);
    }

    requireCsrf();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');

    if ($action === 'create') {
        $name = conosciName($in['name'] ?? null);
        $list = $in['answers'] ?? null;
        $all = json_decode((string)file_get_contents(dirname(__DIR__) . '/assets/conosci/domande.json'), true);
        $clean = [];
        foreach (is_array($list) && count($list) === CONOSCI_QUESTIONS ? $list : [] as $a) {
            [$qid, $n] = [$a[0] ?? null, $a[1] ?? null];
            if (is_string($qid) && isset($all[$qid]) && is_int($n) && $n >= 0 && $n < count($all[$qid]['en']) - 1) $clean[$qid] = [$qid, $n];
        }
        if (count($clean) !== CONOSCI_QUESTIONS) jsonFail('bad_input', 'Invalid quiz', 400);   // the same question twice counts as one
        if (!checkRateLimit('conosci_create', 20, 3600)) jsonFail('slow_down', 'Too many quizzes, try again later', 429);
        [$id, $token, $now] = [conosciToken(), conosciToken(), time()];
        $db->prepare('INSERT INTO conosci_quizzes (id, token_hash, name, answers, created_at) VALUES (:id, :t, :n, :a, :c)')
           ->execute([':id' => $id, ':t' => hash('sha256', $token), ':n' => $name, ':a' => json_encode(array_values($clean)), ':c' => $now]);
        jsonResponse(['success' => true, 'id' => $id, 'token' => $token, 'expires_at' => $now + retentionDays('CONOSCI') * 86400]);
    }

    if ($action === 'play') {
        if (!checkRateLimit('conosci_play', 60, 600)) jsonFail('slow_down', 'Too many requests', 429);   // a whole class can share one address
        $q = conosciQuiz($db, $in['id'] ?? null);
        $name = conosciName($in['name'] ?? null);
        $mine = $in['answers'] ?? null;
        $right = array_column($q['answers'], 1);
        if (!is_array($mine) || array_keys($mine) !== array_keys($right) || array_filter($mine, fn($n) => !is_int($n) || $n < 0 || $n > 9)) jsonFail('bad_input', 'Answer every question', 400);
        $score = count(array_filter($right, fn($n, $i) => $mine[$i] === $n, ARRAY_FILTER_USE_BOTH));
        $why = '';
        $db->exec('BEGIN IMMEDIATE');
        try {
            $st = $db->prepare('SELECT (SELECT COUNT(*) FROM conosci_plays WHERE quiz_id = :q) AS plays, EXISTS(SELECT 1 FROM conosci_plays WHERE quiz_id = :q AND name_key = :k) AS taken, EXISTS(SELECT 1 FROM conosci_quizzes WHERE id = :q) AS there');
            $st->execute([':q' => $q['id'], ':k' => spiaNameKey($name)]);
            $now = $st->fetch();
            $st->closeCursor();
            $why = !$now['there'] ? 'gone' : ($now['taken'] ? 'name_taken' : ($now['plays'] >= CONOSCI_MAX_PLAYS ? 'full' : ''));
            if ($why === '') $db->prepare('INSERT INTO conosci_plays (quiz_id, name, name_key, score, created_at) VALUES (:q, :n, :k, :s, :c)')
                ->execute([':q' => $q['id'], ':n' => $name, ':k' => spiaNameKey($name), ':s' => $score, ':c' => time()]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        if ($why === 'gone') jsonFail('gone', 'This quiz does not exist any more', 404);
        if ($why === 'name_taken') jsonFail('name_taken', 'Somebody has already played with this name', 409);
        if ($why === 'full') jsonFail('full', 'Too many people have played this quiz', 409);
        jsonResponse(['success' => true, 'score' => $score, 'right' => $right]);
    }

    if ($action === 'results') {
        if (!checkRateLimit('conosci_results', 120, 60, null, false)) jsonFail('slow_down', 'Too many requests', 429);
        $q = conosciMine($db, $in);
        $st = $db->prepare('SELECT name, score, created_at AS at FROM conosci_plays WHERE quiz_id = :q ORDER BY score DESC, id');
        $st->execute([':q' => $q['id']]);
        jsonResponse(['success' => true, 'name' => $q['name'], 'answers' => $q['answers'], 'plays' => $st->fetchAll(), 'expires_at' => $q['expires_at']]);
    }

    if ($action === 'delete') {
        $q = conosciMine($db, $in);
        $db->exec('BEGIN IMMEDIATE');
        try {
            $db->prepare('DELETE FROM conosci_plays WHERE quiz_id = :q')->execute([':q' => $q['id']]);
            $db->prepare('DELETE FROM conosci_quizzes WHERE id = :q')->execute([':q' => $q['id']]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        jsonResponse(['success' => true]);
    }

    jsonFail('bad_action', 'Unknown action', 400);
} catch (Throwable $e) {
    failInternal('CONOSCI', $e);
}
