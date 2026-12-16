<?php
// public/api/parola_top.php — public streak leaderboard of "Parola del giorno" (accounts only, usernames are already public).
//   GET -> {success, current:[{name, streak}], best:[{name, best}]}  (Top 10 each; 5- and 6-letter modes, the larger value counts)
// Ranks only the streaks the server saw itself (stats.v, written by parola.php): the client-sent numbers are never trusted. Current = last seen day is today or yesterday.
require_once __DIR__ . '/database.php';

initSession();
header('Content-Type: application/json');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'GET') jsonFail('METHOD', 'Method not allowed', 405);
try {
    $db = getDbConnection();
    $today = (int)floor((time() - gmmktime(0, 0, 0, 1, 1, 2026)) / 86400);
    $cur = $best = [];
    foreach ($db->query('SELECT a.username, p.stats FROM parola_stats p JOIN accounts a ON a.id = p.user_id WHERE a.is_banned = 0') as $r) {
        $s = json_decode((string)$r['stats'], true);
        if (!is_array($s)) continue;
        $c = $b = 0;
        foreach ([$s, $s['s6'] ?? null] as $m) {
            if (!is_array($m)) continue;
            $v = $m['v'] ?? null;   // seen by the server, see parolaAdvance() in parola.php
            if (!is_array($v)) continue;
            $b = max($b, (int)($v['best'] ?? 0));
            if ((int)($v['day'] ?? -1) >= $today - 1) $c = max($c, (int)($v['streak'] ?? 0));
        }
        if ($c > 0) $cur[] = ['name' => $r['username'], 'streak' => $c];
        if ($b > 0) $best[] = ['name' => $r['username'], 'best' => $b];
    }
    usort($cur, fn($x, $y) => $y['streak'] <=> $x['streak'] ?: strcasecmp($x['name'], $y['name']));
    usort($best, fn($x, $y) => $y['best'] <=> $x['best'] ?: strcasecmp($x['name'], $y['name']));
    jsonResponse(['success' => true, 'current' => array_slice($cur, 0, 10), 'best' => array_slice($best, 0, 10)]);
} catch (Throwable $e) {
    failInternal('PAROLA_TOP', $e);
}
