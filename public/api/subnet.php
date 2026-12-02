<?php
// public/api/subnet.php — Subnetting rush (pages/subnet.html): 90 seconds of IPv4 questions. Questions and rules: subnet_lib.php.
// The game lives in the PHP session, so the right answer never reaches the page before it answers and a wrong answer cannot be
// taken back. At the end the score of a signed-in account goes to the game_scores leaderboard (game 'subnet', variant = level);
// the page cannot send a score of its own (api/game_scores.php refuses POSTs for this game).
//
// POST {action:'start', level:'easy'|'medium'|'hard', lang:'it'|'en'} -> {success, left, score, streak, question:{kind, input, prompt}}
// POST {action:'answer', answer:string|null (null = skip)}            -> {success, right, correct, explain, points, score, streak, left,
//                                                                         question|null, over, final?}   400 'format' = unreadable, ask again
// POST {action:'finish'}                                              -> {success, over:true, final:{score, right, total, saved, improved}}
// All need CSRF.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/subnet_lib.php';

const SN_GRACE = 3;   // seconds of network delay forgiven on the last answer

/** Ends the game once: the account's best goes to the board. */
function snFinish(PDO $db, array &$g): array {
    if (empty($g['final'])) {
        $uid = (int)($_SESSION['user_id'] ?? 0);
        $saved = $improved = false;
        if ($uid && $g['score'] > 0 && !accountRestriction($db, $uid)) {
            $st = $db->prepare('SELECT score FROM game_scores WHERE user_id = :u AND game = \'subnet\' AND variant = :v');
            $st->execute([':u' => $uid, ':v' => $g['level']]);
            $before = $st->fetchColumn();
            $db->prepare('INSERT INTO game_scores (user_id, game, variant, score, created_at) VALUES (:u, \'subnet\', :v, :s, :t)
                          ON CONFLICT(user_id, game, variant) DO UPDATE SET score = excluded.score, created_at = excluded.created_at
                          WHERE excluded.score > game_scores.score')
               ->execute([':u' => $uid, ':v' => $g['level'], ':s' => $g['score'], ':t' => time()]);
            $saved = true;
            $improved = $before === false || $g['score'] > (int)$before;
        }
        $g['final'] = ['score' => $g['score'], 'right' => $g['right'], 'total' => $g['total'], 'saved' => $saved, 'improved' => $improved];
    }
    return $g['final'];
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'POST only', 405);
    initSession(true);
    requireCsrf();
    if (!checkRateLimit('subnet', 600, 600)) jsonFail('slow_down', 'Too many requests', 429);
    $db = getDbConnection();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');
    $now = microtime(true);
    $left = fn(array $g) => max(0, (int)ceil($g['t0'] + SN_SECONDS - $now));

    if ($action === 'start') {
        $level = in_array($in['level'] ?? '', SN_LEVELS, true) ? $in['level'] : 'easy';
        $it = ($in['lang'] ?? '') === 'it';
        $g = ['level' => $level, 'it' => $it, 't0' => $now, 'score' => 0, 'streak' => 0, 'right' => 0, 'total' => 0, 'q' => snQuestion($level, $it)];
        $_SESSION['subnet'] = $g;
        session_write_close();
        jsonResponse(['success' => true, 'left' => SN_SECONDS, 'score' => 0, 'streak' => 0, 'question' => snPublic($g['q'])]);
    }

    $g = $_SESSION['subnet'] ?? null;
    if (!is_array($g)) jsonFail('no_game', 'No game in progress', 409);

    if ($action === 'answer' && empty($g['final'])) {
        if ($now > $g['t0'] + SN_SECONDS + SN_GRACE) {   // too late: this answer does not count
            $final = snFinish($db, $g);
            $_SESSION['subnet'] = $g;
            session_write_close();
            jsonResponse(['success' => true, 'over' => true, 'late' => true, 'final' => $final]);
        }
        $raw = $in['answer'] ?? null;
        $ok = snCheck($g['q'], $raw);
        if ($ok === null) { session_write_close(); jsonFail('format', 'Answer not understood', 400); }
        $q = $g['q'];
        $g['total']++;
        $points = 0;
        if ($ok) { $g['streak']++; $g['right']++; $points = snPoints($g['streak']); $g['score'] += $points; }
        else $g['streak'] = 0;
        $over = $now >= $g['t0'] + SN_SECONDS;
        $g['q'] = $over ? null : snQuestion($g['level'], $g['it']);
        $out = ['success' => true, 'right' => $ok, 'correct' => $q['show'], 'explain' => $q['explain'], 'points' => $points,
                'score' => $g['score'], 'streak' => $g['streak'], 'left' => $left($g), 'over' => $over,
                'question' => $over ? null : snPublic($g['q'])];
        if ($over) $out['final'] = snFinish($db, $g);
        $_SESSION['subnet'] = $g;
        session_write_close();
        jsonResponse($out);
    }

    if ($action === 'finish' || $action === 'answer') {   // 'answer' after the end just repeats the result
        $final = snFinish($db, $g);
        $_SESSION['subnet'] = $g;
        session_write_close();
        jsonResponse(['success' => true, 'over' => true, 'final' => $final]);
    }
    jsonFail('unknown_action', 'Unknown action', 400);
} catch (Throwable $e) {
    failInternal('SUBNET', $e);
}
