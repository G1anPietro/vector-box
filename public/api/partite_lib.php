<?php
// public/api/partite_lib.php — matches by turns between two accounts: everybody moves when they have time (api/partite.php, pages/partite.php).
// The games are the ones of the "Table for two" (tavolo_lib.php); here the seats are account ids and one row of turn_matches is one match.
// Whoever accepts moves first: they are there now, so the match does not start by waiting. In chess the colours are drawn: White has an advantage.
// Chess has its own page (pages/scacchiera.html), an Elo and, if asked for, a clock (scacchi_lib.php).
require_once __DIR__ . '/tavolo_lib.php';
require_once __DIR__ . '/notifiche_lib.php';

const MATCH_NAMES = ['tris' => ['Tic-tac-toe', 'Tris'], 'forza4' => ['Connect Four', 'Forza 4'], 'memory' => ['Memory', 'Memory'], 'dama' => ['Italian draughts', 'Dama'], 'scacchi' => ['Chess', 'Scacchi']];
const MATCH_OPEN_MAX = 20;          // challenges and matches going on, per person
const MATCH_TURN_SEC = 7 * 86400;   // this long without a move and the other one wins
const MATCH_WARN_SEC = 86400;       // the warning goes out this long before
const MATCH_SEEK_SEC = 15;          // a search with a clock is alive this long after its last call: the page repeats it every few seconds
const MATCH_HERE_SEC = 15;          // whoever had the board open this recently gets no push: the page shows the move, and takes the notification away

function matchLoad(PDO $db, int $id): ?array {
    $st = $db->prepare('SELECT m.*, a.username AS a_name, b.username AS b_name FROM turn_matches m JOIN accounts a ON a.id = m.a_id LEFT JOIN accounts b ON b.id = m.b_id WHERE m.id = :id');
    $st->execute([':id' => $id]);
    return $st->fetch() ?: null;
}

/** One match as $me may see it; with the board only when $full. */
function matchView(array $m, int $me, bool $full = false): array {
    $mine = (int)$m['a_id'] === $me;
    $g = $m['state'] ? json_decode($m['state'], true) : null;
    $v = ['id' => (int)$m['id'], 'kind' => $m['kind'], 'status' => $m['status'], 'version' => (int)$m['version'], 'mine' => $mine, 'opponent' => $mine ? $m['b_name'] : $m['a_name'],
          'my_turn' => $m['status'] === 'play' && (int)$m['turn_id'] === $me, 'moved_at' => (int)$m['moved_at'], 'clock' => $m['clock']];
    if ($m['status'] === 'play') $v['lost_at'] = (int)$m['moved_at'] + MATCH_TURN_SEC;
    if ($m['status'] === 'wait' && $mine) $v += ['code' => $m['code'], 'seek' => (bool)$m['seek']];
    if ($m['status'] === 'ended') $v['won'] = $g['result']['winner'] === null ? null : $g['seats'][$g['result']['winner']] === $me;
    if ($full && $g) $v['game'] = ['names' => array_map(fn($s) => $s === (int)$m['a_id'] ? $m['a_name'] : $m['b_name'], $g['seats'])] + tavoloPublic($g, [array_search($me, $g['seats'], true)]);
    return $v;
}

/** Writes the game back and says whose turn it is. */
function matchSave(PDO $db, array $m, array $g): void {
    if ($g['status'] === 'ended' && $g['kind'] === 'scacchi') chessRate($db, $g);
    $db->prepare('UPDATE turn_matches SET state = :s, status = :st, turn_id = :u, version = version + 1, warned = 0, moved_at = :t, code = NULL WHERE id = :id')
       ->execute([':s' => json_encode($g), ':st' => $g['status'], ':u' => $g['status'] === 'play' ? $g['seats'][$g['turn']] : null, ':t' => time(), ':id' => $m['id']]);
}

/** How many challenges and matches this person has open. */
function matchOpenCount(PDO $db, int $user): int {
    $st = $db->prepare("SELECT COUNT(*) FROM turn_matches WHERE (a_id = :u OR b_id = :u) AND status != 'ended'");
    $st->execute([':u' => $user]);
    return (int)$st->fetchColumn();
}

/** Takes a waiting challenge: the match starts and $me moves. $open: also one made for nobody in particular (a link, a search). The row must have been read inside the caller's transaction. Null, or an error code. */
function matchAccept(PDO $db, array $m, int $me, bool $open = false): ?string {
    if ($m['status'] !== 'wait' || (int)$m['a_id'] === $me || ($m['b_id'] === null ? !$open : (int)$m['b_id'] !== $me)) return 'gone';
    if (dmBlocked($db, $me, (int)$m['a_id'])) return 'gone';
    if ($m['b_id'] === null) {   // an open link: from now on it counts for me too
        if (matchOpenCount($db, $me) >= MATCH_OPEN_MAX) return 'too_many';
        $db->prepare('UPDATE turn_matches SET b_id = :u WHERE id = :id')->execute([':u' => $me, ':id' => $m['id']]);
    }
    $seats = [$me, (int)$m['a_id']];
    if ($m['kind'] === 'scacchi') shuffle($seats);
    $g = tavoloNew($m['kind'], $seats, 1);
    if ($m['kind'] === 'scacchi') {
        $g['elo'] = array_map(fn($u) => chessPerson($db, $u)['r'], $seats);
        chessClock($g, $m['clock']);
    }
    matchSave($db, $m, $g);
    return null;
}

/** "Find an opponent" (chess): takes the search of somebody else with the same clock, the nearest Elo first, or leaves mine for the next one.
 *  $id: my search so far. Returns [match id, null, somebody was found] or [0, error code, false]. Inside the caller's transaction. */
function matchFind(PDO $db, int $me, string $clock, int $id): array {
    if (!in_array($clock, CHESS_CLOCKS, true)) return [0, 'bad_kind', false];
    $m = $id ? matchLoad($db, $id) : null;
    if ($m && $m['seek'] && (int)$m['a_id'] === $me && $m['status'] !== 'wait') return [$id, null, false];   // somebody took it between two calls
    $old = time() - MATCH_SEEK_SEC;
    $db->prepare("DELETE FROM turn_matches WHERE status = 'wait' AND seek = 1 AND clock != '' AND (seen_a < :old OR (a_id = :me AND clock != :k))")->execute([':old' => $old, ':me' => $me, ':k' => $clock]);
    $st = $db->prepare("SELECT m.id FROM turn_matches m JOIN accounts a ON a.id = m.a_id LEFT JOIN chess_profiles p ON p.user_id = m.a_id
                        WHERE m.status = 'wait' AND m.seek = 1 AND m.clock = :k AND m.a_id != :me AND a.is_banned = 0 ORDER BY ABS(COALESCE(p.r, :first) - :r), m.id");
    $st->bindValue(':k', $clock);
    foreach ([':me' => $me, ':first' => CHESS_FIRST_ELO, ':r' => chessPerson($db, $me)['r']] as $k => $v) $st->bindValue($k, $v, PDO::PARAM_INT);
    $st->execute();
    $mine = $db->prepare("SELECT id FROM turn_matches WHERE status = 'wait' AND seek = 1 AND clock = :k AND a_id = :me");
    $mine->execute([':k' => $clock, ':me' => $me]);
    $own = (int)$mine->fetchColumn();
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $other) {
        $error = matchAccept($db, matchLoad($db, (int)$other), $me, true);
        if ($error === 'too_many') return [0, $error, false];
        if ($error !== null) continue;   // one of the two has blocked the other
        $db->prepare('DELETE FROM turn_matches WHERE id = :id')->execute([':id' => $own]);
        return [(int)$other, null, true];
    }
    if ($own) $db->prepare('UPDATE turn_matches SET seen_a = :t WHERE id = :id')->execute([':t' => time(), ':id' => $own]);
    else {
        if (matchOpenCount($db, $me) >= MATCH_OPEN_MAX) return [0, 'too_many', false];
        $db->prepare("INSERT INTO turn_matches (kind, a_id, clock, seek, seen_a, created_at, moved_at) VALUES ('scacchi', :a, :k, 1, :t, :t, :t)")->execute([':a' => $me, ':k' => $clock, ':t' => time()]);
        $own = (int)$db->lastInsertId();
    }
    return [$own, null, false];
}

/** Tells $user something about a match; it takes the place of the one before about that match, read or not: a long match would fill the list (NOTIFY_KEEP) and push out the others. $text: [en title, it title, en body, it body]. */
function matchNotify(PDO $db, int $user, int $matchId, array $text, bool $board = true, bool $push = true): void {
    $url = $board ? '/pages/partita.php?id=' . $matchId : '/pages/partite.php#sfida-' . $matchId;
    $db->prepare("DELETE FROM notifications WHERE user_id = :u AND kind = 'partita' AND url = :l")->execute([':u' => $user, ':l' => $url]);
    notifyUsers($db, [$user], null, 'partita', $text[1], $text[3], $url, $push, true, null, [$text[0], $text[2]]);
}

/** After a move, an acceptance or the end: tells the other one. */
function matchTellOther(PDO $db, int $matchId, int $me): void {
    $m = matchLoad($db, $matchId);
    if (!$m || $m['b_id'] === null) return;
    $mine = (int)$m['a_id'] === $me;
    $other = (int)($mine ? $m['b_id'] : $m['a_id']);
    $push = time() - (int)$m[$mine ? 'seen_b' : 'seen_a'] > MATCH_HERE_SEC;
    [$en, $it] = MATCH_NAMES[$m['kind']];
    $who = (string)($mine ? $m['a_name'] : $m['b_name']);
    if ($m['status'] === 'wait') matchNotify($db, $other, $matchId, ["$who challenges you", "$who ti sfida", "$en, a move whenever you have time.", "$it, una mossa quando hai tempo."], false);
    elseif ($m['status'] === 'play' && (int)$m['turn_id'] === $other) matchNotify($db, $other, $matchId, ['Your turn', 'Tocca a te', "$en with $who", "$it con $who"], true, $push);
    elseif ($m['status'] === 'ended') {
        $won = matchView($m, $other)['won'];
        matchNotify($db, $other, $matchId, $won === null ? ['A draw', 'Pareggio', "$en with $who", "$it con $who"]
            : ($won ? ['You won', 'Hai vinto', "$en with $who", "$it con $who"] : ['You lost', 'Hai perso', "$en with $who", "$it con $who"]), true, $push);
    }
}

/** From the worker: closes the matches where nobody moved for a week and warns one day before. Returns how many people were told. */
function matchesRun(PDO $db, int $now): int {
    $told = 0;
    $st = $db->prepare("SELECT id FROM turn_matches WHERE status = 'play' AND (moved_at < :lost OR (warned = 0 AND moved_at < :warn))");
    $st->execute([':lost' => $now - MATCH_TURN_SEC, ':warn' => $now - MATCH_TURN_SEC + MATCH_WARN_SEC]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $id) {
        $db->exec('BEGIN IMMEDIATE');
        try {
            $m = matchLoad($db, (int)$id);   // again, inside the transaction: a move may have just arrived
            $late = $m && $m['status'] === 'play' ? $now - (int)$m['moved_at'] : 0;
            $lost = $late > MATCH_TURN_SEC;
            if ($lost) {
                $g = json_decode($m['state'], true);
                tavoloEnd($g, 'time', 1 - $g['turn']);
                matchSave($db, $m, $g);
            } elseif ($late > MATCH_TURN_SEC - MATCH_WARN_SEC && !$m['warned']) {
                $db->prepare('UPDATE turn_matches SET warned = 1 WHERE id = :id')->execute([':id' => $id]);
            } else $m = null;
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        if (!$m) continue;
        [$en, $it] = MATCH_NAMES[$m['kind']];
        $slow = (int)$m['turn_id'];
        $names = [(int)$m['a_id'] => $m['a_name'], (int)$m['b_id'] => $m['b_name']];
        foreach ($lost ? array_keys($names) : [$slow] as $u) {
            $with = $names[$u === (int)$m['a_id'] ? (int)$m['b_id'] : (int)$m['a_id']];
            matchNotify($db, $u, (int)$id, !$lost ? ['One day left to move', 'Ti resta un giorno per muovere', "$en with $with: without a move you lose.", "$it con $with: senza una mossa perdi."]
                : ($u === $slow ? ['Time is up: you lost', 'Tempo scaduto: hai perso', "$en with $with", "$it con $with"] : ['You won: their time is up', 'Hai vinto: tempo scaduto', "$en with $with", "$it con $with"]));
            $told++;
        }
    }
    return $told;
}
