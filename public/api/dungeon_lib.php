<?php
// public/api/dungeon_lib.php — the Dungeon's Daily challenge: the seed of the day, the leaderboard, and the check of a run.
// The rules of the game are JavaScript (js/rogue/*.js), so a run is checked by playing its moves again with Node: lib/dungeon-verify.js, started from here with a time
// and memory limit, one at a time on the whole site, with nothing of the player on the command line. Without Node, or while another check is running, a run stays
// 'pending' (shown as "to be checked", never in the leaderboard) and is tried again later.
require_once __DIR__ . '/database.php';

const DUNGEON_TZ = 'Europe/Rome';
const DUNGEON_MAX_BYTES = 120000;      // of moves (a long run of the bot is about 12000)
const DUNGEON_SECONDS = 20;            // for one check (60000 moves take about 6)
const DUNGEON_RESULT = ['won', 'depth', 'kills', 'turns', 'bosses', 'lvl'];
const DUNGEON_ORDER = 'r.won DESC, r.depth DESC, r.kills DESC, r.turns ASC, r.sent_at ASC, r.id ASC';

function dungeonDay(string $when = 'now'): string {
    return (new DateTimeImmutable($when, new DateTimeZone(DUNGEON_TZ)))->format('Y-m-d');
}

/** The seed of a day, null if nobody has started that day yet. It is drawn at random by the first start: nobody can know it before. */
function dungeonSeed(PDO $db, string $day): ?int {
    $st = $db->prepare('SELECT seed FROM dungeon_days WHERE day = :d');
    $st->execute([':d' => $day]);
    $s = $st->fetchColumn();
    return $s === false ? null : (int)$s;
}

/** Starts the attempt of the day. 'ranked' is false when this account has already finished it: it can only practise. Null while the attempt is open: no practice on the same dungeon first. */
function dungeonStart(PDO $db, int $userId): ?array {
    $day = dungeonDay();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $db->prepare('INSERT OR IGNORE INTO dungeon_days (day, seed) VALUES (:d, :s)')->execute([':d' => $day, ':s' => random_int(0, 0xFFFFFFFF)]);
        $run = $db->prepare('INSERT OR IGNORE INTO dungeon_runs (user_id, day, started_at) VALUES (:u, :d, :t)');
        $run->execute([':u' => $userId, ':d' => $day, ':t' => time()]);
        $ranked = $run->rowCount() === 1;
        $seed = dungeonSeed($db, $day);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
    if (!$ranked && dungeonRunOf($db, $userId, $day)['status'] === 'playing') return null;
    return ['day' => $day, 'seed' => $seed, 'ranked' => $ranked];
}

/** Closes the open attempt of today without a result (the device that had it lost it). False = there is none. */
function dungeonGiveUp(PDO $db, int $userId): bool {
    $st = $db->prepare("UPDATE dungeon_runs SET status = 'left', quit = 1, sent_at = :t WHERE user_id = :u AND day = :d AND status = 'playing'");
    $st->execute([':t' => time(), ':u' => $userId, ':d' => dungeonDay()]);
    return $st->rowCount() === 1;
}

/** The run of an account on a day, with its place in the leaderboard when it was checked. */
function dungeonRunOf(PDO $db, int $userId, string $day): ?array {
    $st = $db->prepare('SELECT id, status, won, depth, kills, turns, bosses, lvl, sent_at FROM dungeon_runs WHERE user_id = :u AND day = :d');
    $st->execute([':u' => $userId, ':d' => $day]);
    $r = $st->fetch();
    if (!$r) return null;
    $out = ['id' => (int)$r['id'], 'status' => $r['status']];
    foreach (DUNGEON_RESULT as $k) $out[$k] = (int)$r[$k];
    if ($r['status'] !== 'ok') return $out;
    $st = $db->prepare("SELECT COUNT(*) FROM dungeon_runs r JOIN accounts a ON a.id = r.user_id WHERE r.day = :d AND r.status = 'ok' AND a.is_banned = 0
                        AND (-r.won, -r.depth, -r.kills, r.turns, r.sent_at, r.id) < (-:w, -:p, -:k, CAST(:t AS INTEGER), CAST(:s AS INTEGER), CAST(:i AS INTEGER))");
    $st->execute([':d' => $day, ':w' => $r['won'], ':p' => $r['depth'], ':k' => $r['kills'], ':t' => $r['turns'], ':s' => $r['sent_at'], ':i' => $r['id']]);
    return $out + ['rank' => (int)$st->fetchColumn() + 1];
}

/** The ten best checked runs of a day. */
function dungeonBoard(PDO $db, string $day): array {
    $st = $db->prepare("SELECT r.id, a.username AS name, r.won, r.depth, r.kills, r.turns, r.bosses, r.lvl FROM dungeon_runs r JOIN accounts a ON a.id = r.user_id
                        WHERE r.day = :d AND r.status = 'ok' AND a.is_banned = 0 ORDER BY " . DUNGEON_ORDER . ' LIMIT 10');
    $st->execute([':d' => $day]);
    return array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name']] + array_map('intval', array_intersect_key($r, array_flip(DUNGEON_RESULT))), $st->fetchAll());
}

function dungeonNode(): ?string {
    foreach (array_filter([envValue('NODE_BIN'), '/usr/bin/node', '/usr/local/bin/node']) as $p) if (is_file($p) && is_executable($p)) return $p;
    return null;
}

/** Plays a run again: the answer of lib/dungeon-verify.js, 'slow' when it went over the limit, null when the check itself could not be done. */
function dungeonReplay(string $node, array $run): array|string|null {
    $in = json_encode(['seed' => (int)$run['seed'], 'rules' => (int)$run['rules'], 'moves' => $run['moves'], 'quit' => (bool)$run['quit']]);
    $p = proc_open(['timeout', '-k', '2', (string)DUNGEON_SECONDS, $node, '--max-old-space-size=128', '--disallow-code-generation-from-strings', dirname(__DIR__, 2) . '/lib/dungeon-verify.js'],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes, '/', ['PATH' => '/usr/local/bin:/usr/bin:/bin']);
    if (!is_resource($p)) return null;
    @fwrite($pipes[0], $in);
    fclose($pipes[0]);
    $out = stream_get_contents($pipes[1], 2000);
    fclose($pipes[1]);
    $code = proc_close($p);
    if ($code === 124 || $code === 137) return 'slow';   // what `timeout` answers
    $res = $code === 0 ? json_decode((string)$out, true) : null;
    return is_array($res) && in_array($res['status'] ?? '', ['ok', 'bad', 'old'], true) ? $res : null;
}

/** Checks the runs that wait, one process at a time on the whole site. A run that could not be checked is tried again after a minute; three times too slow = refused. */
function dungeonCheckPending(PDO $db): void {
    $node = dungeonNode();
    if ($node === null) return;
    $lock = fopen(dirname(__DIR__, 2) . '/data/dungeon.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;   // the one who holds it checks this run too
    $next = $db->prepare("SELECT r.*, d.seed FROM dungeon_runs r JOIN dungeon_days d ON d.day = r.day WHERE r.status = 'pending' AND r.checked_at < :t ORDER BY r.checked_at, r.id LIMIT 1");
    for ($i = 0; $i < 5; $i++) {
        $next->execute([':t' => time() - 60]);
        $run = $next->fetch();
        if (!$run) break;
        $res = dungeonReplay($node, $run);
        if ($res === null) {
            require_once __DIR__ . '/debug_logger.php';
            logSystemError('DUNGEON', 'the check of a run could not be done (does Node work for the web user?)');
        }
        $status = 'pending';
        if ($res === 'slow') $status = (int)$run['tries'] >= 2 ? 'bad' : 'pending';
        elseif ($res !== null) {
            $status = $res['status'];
            // the page must have told the truth
            if ($status === 'ok') foreach (DUNGEON_RESULT as $k) if ((int)$run[$k] !== (int)$res[$k]) $status = 'bad';
        }
        $db->prepare("UPDATE dungeon_runs SET status = :s, tries = tries + 1, checked_at = :t WHERE id = :i AND status = 'pending'")
            ->execute([':s' => $status, ':t' => time(), ':i' => $run['id']]);
        if ($res === null) break;
    }
    flock($lock, LOCK_UN);
    fclose($lock);
}
