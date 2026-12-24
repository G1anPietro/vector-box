<?php
// public/api/profilo.php — the achievements and the choices of one's own profile. The pages (pages/profilo.php, pages/anno.php) read api/profilo_lib.php directly.
// POST {action:'check'}                                    -> {success, new: [{id, name:{it,en}}]}   the achievements earned since the last check (js/traguardi.js, after a match)
// POST {action:'settings', vis:''|'none'|'users', books}   -> {success}   '' = only what was already public, 'none' = nobody, 'users' = who has an account; books = show the finished books too
// Login and CSRF needed.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/profilo_lib.php';

initSession();
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
requireLogin();
requireCsrf();

try {
    $me = (int)$_SESSION['user_id'];
    if (!checkRateLimit('profile_post', 60, 600, 'user:' . $me)) jsonFail('rate', 'Too many requests', 429);
    $db = getDbConnection();
    $in = readJsonBody();
    if (($in['action'] ?? '') === 'check') {
        $new = array_map(fn($id) => ['id' => $id, 'name' => ['it' => ACHIEVEMENTS[$id]['it'][0], 'en' => ACHIEVEMENTS[$id]['en'][0]]], achievementsCheck($db, $me));
        jsonResponse(['success' => true, 'new' => $new]);
    }
    if (($in['action'] ?? '') === 'settings') {
        if (!in_array($in['vis'] ?? null, ['', 'none', 'users'], true) || !is_bool($in['books'] ?? null)) jsonFail('bad_input', 'Invalid settings');
        $db->prepare('UPDATE accounts SET profile_vis = :v, profile_books = :b WHERE id = :u')->execute([':v' => $in['vis'], ':b' => (int)$in['books'], ':u' => $me]);
        jsonResponse(['success' => true]);
    }
    jsonFail('unknown_action', 'Unknown action');
} catch (Throwable $e) {
    failInternal('PROFILO', $e);
}
