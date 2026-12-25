<?php
// public/api/scacchi.php — the numbers of the chess page (pages/scacchiera.html). The matches between people are in partite.php.
//   GET           -> {logged, name, data: what the page saved for this account (Elo against bots and problems, last games) or null, people: Elo against people or null, top: the best ones}
//   POST {data}   -> keeps the text the page sends (its own JSON, at most 60 KB). Only its owner reads it back: the browser works those numbers out, so they have no leaderboard.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/scacchi_lib.php';

initSession();
header('Cache-Control: no-store');
$me = (int)($_SESSION['user_id'] ?? 0);

try {
    $db = getDbConnection();
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $st = $db->prepare('SELECT a.username, p.data FROM accounts a LEFT JOIN chess_profiles p ON p.user_id = a.id WHERE a.id = :u');
        $st->execute([':u' => $me]);
        $row = $st->fetch() ?: null;
        $top = $db->prepare('SELECT a.username AS name, p.r FROM chess_profiles p JOIN accounts a ON a.id = p.user_id WHERE p.n >= :n AND a.is_banned = 0 ORDER BY p.r DESC, p.n DESC LIMIT 10');
        $top->execute([':n' => CHESS_TOP_GAMES]);
        jsonResponse(['success' => true, 'logged' => $row !== null, 'name' => $row['username'] ?? null, 'data' => $row['data'] ?? null, 'people' => $row ? chessPerson($db, $me) : null,
                      'top' => array_map(fn($x) => ['name' => $x['name'], 'r' => (int)$x['r']], $top->fetchAll())]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    requireCsrf();
    requireLogin();
    if (!checkRateLimit('chess_save', 60, 60, 'user:' . $me)) jsonFail('slow_down', 'Too many requests', 429);
    $text = readJsonBody()['data'] ?? null;
    if (!is_string($text) || strlen($text) > 60000 || (json_decode($text, true)['v'] ?? null) !== 1) jsonFail('bad_data', 'Not a chess profile');
    $db->prepare('INSERT INTO chess_profiles (user_id, r, data, updated_at) VALUES (:u, :r, :d, :t) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
       ->execute([':u' => $me, ':r' => CHESS_FIRST_ELO, ':d' => $text, ':t' => time()]);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('CHESS', $e);
}
