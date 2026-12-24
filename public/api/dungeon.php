<?php
// public/api/dungeon.php — the Dungeon's Daily challenge (rules of the check: dungeon_lib.php; the game: js/dungeon.js, js/rogue/).
//
// GET  ?day=YYYY-MM-DD (today or yesterday, Europe/Rome; today when missing) -> {day, prev, logged_in, top:[{id, name, won, depth, kills, turns, ...}] (10), me}   public
//      me = null or {id, status: playing|pending|ok|bad|old|left, won, depth, ..., rank}. The seed is NOT here: it is given only to who starts.
// GET  ?replay=ID   login; own run, or a run of the leaderboard once your own attempt of that day is over -> {seed, moves, quit, rules, day, name}
// POST {action:'start'}   login + CSRF -> {day, seed, ranked}   ranked = this is the one attempt of the day that counts; 403 play_first while it is open
// POST {action:'giveup'}  login + CSRF -> {me}   closes the open attempt of today without a result
// POST {action:'finish', day, seed, rules, moves, quit, result:{won, depth, kills, turns, bosses, lvl}}   login + CSRF -> {me}
//      the result is only compared with what the moves really give
require_once __DIR__ . '/dungeon_lib.php';
require_once __DIR__ . '/rate_limiter.php';

initSession();
header('Cache-Control: no-store');

try {
    $db = getDbConnection();
    $uid = (int)($_SESSION['user_id'] ?? 0);
    $today = dungeonDay();
    $prev = dungeonDay('yesterday');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        if (isset($_GET['replay'])) {
            requireLogin();
            if (!checkRateLimit('dungeon_replay', 120, 3600, 'u' . $uid)) jsonFail('slow_down', 'Too many requests', 429);
            $st = $db->prepare('SELECT r.user_id, r.day, r.status, r.moves, r.quit, r.rules, d.seed, a.username AS name, a.is_banned FROM dungeon_runs r
                                JOIN dungeon_days d ON d.day = r.day JOIN accounts a ON a.id = r.user_id WHERE r.id = :i');
            $st->execute([':i' => (int)$_GET['replay']]);
            $r = $st->fetch();
            $own = $r && (int)$r['user_id'] === $uid;
            if (!$r || $r['moves'] === null || (!$own && ($r['status'] !== 'ok' || (int)$r['is_banned'] === 1))) jsonFail('gone', 'Run not found', 404);
            if (!$own) {   // no copying: first your own attempt
                $mine = dungeonRunOf($db, $uid, $r['day']);
                if ($mine ? $mine['status'] === 'playing' : $r['day'] === $today) jsonFail('play_first', 'Make your own attempt first', 403);
            }
            jsonResponse(['success' => true, 'seed' => (int)$r['seed'], 'moves' => $r['moves'], 'quit' => (bool)$r['quit'], 'rules' => (int)$r['rules'], 'day' => $r['day'], 'name' => $r['name']]);
        }
        $day = (string)(is_string($_GET['day'] ?? null) ? $_GET['day'] : $today);
        if ($day !== $today && $day !== $prev) jsonFail('bad_day', 'Only today and yesterday', 400);
        // runs left to check: tried again after the answer has gone out
        if ($db->query("SELECT 1 FROM dungeon_runs WHERE status = 'pending' AND checked_at < " . (time() - 60) . ' LIMIT 1')->fetchColumn()) {
            register_shutdown_function(function () use ($db) {
                if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
                try { dungeonCheckPending($db); } catch (Throwable $e) { require_once __DIR__ . '/debug_logger.php'; logSystemError('DUNGEON', $e->getMessage()); }
            });
        }
        jsonResponse(['success' => true, 'day' => $day, 'prev' => $prev, 'logged_in' => $uid > 0, 'top' => dungeonBoard($db, $day), 'me' => $uid ? dungeonRunOf($db, $uid, $day) : null]);
    }

    requireLogin();
    requireCsrf();
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > DUNGEON_MAX_BYTES + 1000) jsonFail('too_big', 'Too many moves', 413);
    $in = readJsonBody();
    $action = $in['action'] ?? '';
    if ($why = accountRestriction($db, $uid)) jsonFail('restricted', $why, 403);
    if (!checkRateLimit('dungeon', 30, 3600, 'u' . $uid, true, true)) jsonFail('slow_down', 'Too many requests', 429);

    if ($action === 'start') {
        $run = dungeonStart($db, $uid);
        if (!$run) jsonFail('play_first', 'Finish or give up your attempt first', 403);
        jsonResponse(['success' => true] + $run);
    }
    if ($action === 'giveup') {
        if (!dungeonGiveUp($db, $uid)) jsonFail('not_started', 'No attempt of today is open', 409);
        jsonResponse(['success' => true, 'me' => dungeonRunOf($db, $uid, $today)]);
    }
    if ($action !== 'finish') jsonFail('bad_request', 'Unknown action', 400);

    // a run started before midnight may end the day after
    $day = $in['day'] ?? null;
    if ($day !== $today && $day !== $prev) jsonFail('other_day', 'That day is over', 409);
    $seed = dungeonSeed($db, $day);
    if ($seed === null || ($in['seed'] ?? null) !== $seed) jsonFail('other_seed', 'This is not the dungeon of that day', 409);
    $moves = $in['moves'] ?? null;
    if (!is_string($moves) || strlen($moves) > DUNGEON_MAX_BYTES) jsonFail('too_big', 'Too many moves', 413);
    $rules = $in['rules'] ?? null;
    $quit = $in['quit'] ?? false;
    $res = $in['result'] ?? null;
    $okResult = is_array($res) && array_filter(DUNGEON_RESULT, fn($k) => !is_int($res[$k] ?? null) || $res[$k] < 0) === [];
    if (!preg_match('/^[0-9a-zA-D]*\z/', $moves) || !is_int($rules) || !is_bool($quit) || !$okResult) jsonFail('bad_run', 'This is not a run', 422);

    $st = $db->prepare("UPDATE dungeon_runs SET status = 'pending', sent_at = :t, rules = :r, moves = :m, quit = :q, won = :won, depth = :depth, kills = :kills, turns = :turns, bosses = :bosses, lvl = :lvl
                        WHERE user_id = :u AND day = :d AND status = 'playing'");
    $st->execute([':t' => time(), ':r' => $rules, ':m' => $moves, ':q' => (int)$quit, ':u' => $uid, ':d' => $day] + array_combine(array_map(fn($k) => ":$k", DUNGEON_RESULT), array_map(fn($k) => $res[$k], DUNGEON_RESULT)));
    if (!$st->rowCount()) jsonFail(dungeonRunOf($db, $uid, $day) ? 'already_sent' : 'not_started', 'No attempt of that day is waiting for a result', 409);
    dungeonCheckPending($db);
    jsonResponse(['success' => true, 'me' => dungeonRunOf($db, $uid, $day)]);
} catch (Throwable $e) {
    failInternal('DUNGEON', $e);
}
