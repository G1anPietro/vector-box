<?php
// public/api/poker.php
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/poker_stats.php';
require_once __DIR__ . '/rate_limiter.php';

initSession();
header('Content-Type: application/json');

$action = $_GET['action'] ?? $_POST['action'] ?? 'state';

// Every request that mutates game state must carry the CSRF token
if (!in_array($action, ['state', 'rooms'], true) || $_SERVER['REQUEST_METHOD'] === 'POST') {
    requireCsrf();
}
$inputTarget = trim($_REQUEST['table_id'] ?? '') ?: 'general';
$username = $_SESSION['username'];
$userId = $_SESSION['user_id'] ?? null;

$db = getDbConnection();
if (!in_array($action, ['state', 'rooms'], true) && !checkRateLimit('poker_act', 60, 10, $username)) {
    jsonFail('rate_limited', 'Too many actions, slow down.', 429);
}

// Resolve room by ID or Room Code
$stmt = $db->prepare("SELECT * FROM poker_tables WHERE id = :t OR room_code = :c");
$stmt->execute([':t' => strtolower($inputTarget), ':c' => strtoupper($inputTarget)]);   // ids are stored lower case, codes upper case
$table = $stmt->fetch();

// A code or name that matches nothing is an error, not a silent jump to the general table
if (!$table && !in_array($action, ['create_room', 'rooms'], true) && strtolower($inputTarget) !== 'general') {
    jsonFail('not_found', 'Room not found.', 404);
}
if (!$table && $action !== 'create_room') {
    $tableId = 'general';
    $stmt = $db->prepare("SELECT * FROM poker_tables WHERE id = 'general'");
    $stmt->execute();
    $table = $stmt->fetch();
    if (!$table) {
        $db->exec("INSERT INTO poker_tables (id, room_code, creator_username, max_players, bot_count, pot, current_bet, game_stage) VALUES ('general', 'GENERAL', 'system', 4, 1, 0, 0, 'waiting')");
        $stmt = $db->prepare("SELECT * FROM poker_tables WHERE id = 'general'");
        $stmt->execute();
        $table = $stmt->fetch();
    }
} else if ($table) {
    $tableId = $table['id'];
}

/** Category and tie-break ranks of exactly five cards, as a comparable list: [category, r1, r2, ...] (higher is better). */
function scoreFive(array $cards): array {
    $valMap = ['2'=>2,'3'=>3,'4'=>4,'5'=>5,'6'=>6,'7'=>7,'8'=>8,'9'=>9,'10'=>10,'J'=>11,'Q'=>12,'K'=>13,'A'=>14];
    $ranks = []; $suits = [];
    foreach ($cards as $c) {
        $ranks[] = $valMap[substr($c, 0, -1)] ?? 0;
        $suits[substr($c, -1)] = true;
    }
    rsort($ranks);
    $flush = count($suits) === 1;
    $uniq = array_values(array_unique($ranks));
    $straightHigh = 0;
    if (count($uniq) === 5) {
        if ($uniq[0] - $uniq[4] === 4) $straightHigh = $uniq[0];
        elseif ($uniq === [14, 5, 4, 3, 2]) $straightHigh = 5;   // the wheel: A-2-3-4-5
    }
    $counts = array_count_values($ranks);
    // groups ordered by size, then by rank: the tie-break order of paired hands
    uksort($counts, fn($a, $b) => $counts[$b] <=> $counts[$a] ?: $b <=> $a);
    $groups = array_keys($counts);
    $sizes = array_values($counts);
    if ($flush && $straightHigh) return [8, $straightHigh];
    if ($sizes[0] === 4) return [7, ...$groups];
    if ($sizes[0] === 3 && ($sizes[1] ?? 0) === 2) return [6, ...$groups];
    if ($flush) return [5, ...$ranks];
    if ($straightHigh) return [4, $straightHigh];
    if ($sizes[0] === 3) return [3, ...$groups];
    if ($sizes[0] === 2 && ($sizes[1] ?? 0) === 2) return [2, ...$groups];
    if ($sizes[0] === 2) return [1, ...$groups];
    return [0, ...$ranks];
}

/** Best five of the (up to seven) cards. 'key' is comparable with compareHands(); 'score' is the category 0-8. */
function evaluateHand($holeCards, $communityCards) {
    $names = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];
    $all = array_values(array_filter(array_merge($holeCards, $communityCards), fn($c) => $c !== '??'));
    $n = count($all);
    if ($n < 5) return ['score' => 0, 'name' => 'High Card', 'key' => [0]];
    $best = null;
    for ($a = 0; $a < $n - 4; $a++) for ($b = $a + 1; $b < $n - 3; $b++) for ($c = $b + 1; $c < $n - 2; $c++)
        for ($d = $c + 1; $d < $n - 1; $d++) for ($e = $d + 1; $e < $n; $e++) {
            $k = scoreFive([$all[$a], $all[$b], $all[$c], $all[$d], $all[$e]]);
            if ($best === null || compareHands($k, $best) > 0) $best = $k;
        }
    return ['score' => $best[0], 'name' => $names[$best[0]], 'key' => $best];
}

function compareHands(array $x, array $y): int {
    for ($i = 0, $n = max(count($x), count($y)); $i < $n; $i++) {
        if (($x[$i] ?? 0) !== ($y[$i] ?? 0)) return ($x[$i] ?? 0) <=> ($y[$i] ?? 0);
    }
    return 0;
}

/**
 * How good the bot's own hand looks, 0..1. It is given ONLY its own two cards and the board: it never sees anybody else's.
 * shortcut: a rough scale (pair with a hole card, flush draw), not equity simulation; upgrade if the bots get too easy.
 */
function botStrength(array $hole, array $community): float {
    $valMap = ['2'=>2,'3'=>3,'4'=>4,'5'=>5,'6'=>6,'7'=>7,'8'=>8,'9'=>9,'10'=>10,'J'=>11,'Q'=>12,'K'=>13,'A'=>14];
    $hr = array_map(fn($c) => $valMap[strtoupper(substr($c, 0, -1))] ?? 0, $hole);
    $res = evaluateHand($hole, $community);
    $k = $res['key'];
    $mine = fn($r) => in_array($r, $hr, true);
    $s = match ($res['score']) {
        8, 7 => 0.99, 6 => 0.95, 5 => 0.9, 4 => 0.86,
        3 => $mine($k[1]) ? 0.8 : 0.4,
        2 => ($mine($k[1]) || $mine($k[2])) ? 0.65 : 0.4,
        1 => $mine($k[1]) ? 0.35 + $k[1] / 14 * 0.2 : 0.22,
        default => 0.1 + max($hr ?: [0]) / 14 * 0.12,
    };
    if ($res['score'] < 5 && count($community) < 5) {   // four to a flush, one of them in hand
        $bySuit = [];
        foreach (array_merge($hole, $community) as $c) $bySuit[substr($c, -1)][] = $c;
        foreach ($bySuit as $suit => $cs) {
            if (count($cs) === 4 && count(array_filter($hole, fn($c) => substr($c, -1) === $suit)) >= 1) $s += 0.12;
        }
    }
    return min(1.0, $s);
}

/** What a bot does: ['fold'|'call'|'raise', raise amount]. $room = how much a raise may still add (0 = cannot raise). */
function botDecide(array $hole, array $community, int $toCall, int $pot, int $room): array {
    $s = botStrength($hole, $community) + random_int(-8, 8) / 100;
    if ($toCall <= 0) {   // nothing to pay: bet a good hand (and now and then bluff), otherwise check
        $size = max(20, (int)(round($pot / 2 / 10) * 10));
        if ($room > 0 && ($s > 0.7 || ($s < 0.25 && random_int(1, 100) <= 8))) return ['raise', $size];
        return ['call', 0];
    }
    $odds = $toCall / ($pot + $toCall);   // pot odds: what the call costs against what it can win
    if ($s < $odds * 0.9 + 0.1) return ['fold', 0];
    if ($room > 0 && $s > 0.8 && random_int(1, 100) <= 60) return ['raise', max(20, (int)(round($pot / 2 / 10) * 10))];
    return ['call', 0];
}

/** Most a player can raise to this round: the smallest stack still in the hand, so every raise can be matched (no side pots). */
function pokerCap(PDO $db, string $tid): int {
    $q = $db->prepare("SELECT MIN(chips + current_bet) FROM poker_players WHERE table_id = :t AND is_folded = 0");
    $q->execute([':t' => $tid]);
    return (int)$q->fetchColumn();
}

/** One action (fold / raise / call-check) by a seated player, then the hand moves on. Call inside the poker transaction. */
function pokerAct(PDO $db, string $tid, array $player, string $act, int $raise): void {
    $q = $db->prepare("SELECT current_bet FROM poker_tables WHERE id = :t");
    $q->execute([':t' => $tid]);
    $cb = (int)$q->fetchColumn();
    if ($act === 'fold') {
        $db->prepare("UPDATE poker_players SET is_folded = 1, has_acted = 1 WHERE id = :id")->execute([':id' => $player['id']]);
    } else {
        $target = $act === 'raise' ? min(pokerCap($db, $tid), $cb + max(10, $raise)) : $cb;
        $target = max($target, $cb);
        $put = max(0, min((int)$player['chips'], $target - (int)$player['current_bet']));
        $db->prepare("UPDATE poker_players SET chips = chips - :p, current_bet = current_bet + :p, has_acted = 1 WHERE id = :id")
           ->execute([':p' => $put, ':id' => $player['id']]);
        $db->prepare("UPDATE poker_tables SET pot = pot + :p, current_bet = :cb WHERE id = :t")
           ->execute([':p' => $put, ':cb' => max($cb, (int)$player['current_bet'] + $put), ':t' => $tid]);
        if ($target > $cb) {   // a raise: everybody else has to answer it
            $db->prepare("UPDATE poker_players SET has_acted = 0 WHERE table_id = :t AND id != :id")->execute([':t' => $tid, ':id' => $player['id']]);
        }
    }
    pokerProgress($db, $tid, (int)$player['seat']);
}

/**
 * After an action or a departure: end the hand if one player is left, give the turn to the next player who still has
 * to act, or - when the betting round is over (everybody acted, bets level) - deal the next street.
 */
function pokerProgress(PDO $db, string $tid, int $fromSeat): void {
    for ($guard = 0; $guard < 6; $guard++) {
        $q = $db->prepare("SELECT * FROM poker_tables WHERE id = :t");
        $q->execute([':t' => $tid]);
        $t = $q->fetch();
        if (!$t || in_array($t['game_stage'], ['waiting', 'showdown'], true)) return;
        $q = $db->prepare("SELECT seat, chips, current_bet, has_acted FROM poker_players WHERE table_id = :t AND is_folded = 0 ORDER BY seat");
        $q->execute([':t' => $tid]);
        $live = $q->fetchAll();
        if (count($live) <= 1) {
            $db->prepare("UPDATE poker_tables SET game_stage = 'showdown' WHERE id = :t")->execute([':t' => $tid]);
            resolveWinner($db, $tid, json_decode($t['community_cards'], true) ?: []);
            return;
        }
        $canBet = min(array_map(fn($p) => (int)$p['chips'], $live)) > 0;   // somebody is all-in: nobody can raise above the smallest stack (pokerCap), so nothing is left to bet
        $todo = array_values(array_filter($live, fn($p) => (int)$p['chips'] > 0
            && ((int)$p['current_bet'] < (int)$t['current_bet'] || ($canBet && !(int)$p['has_acted']))));
        if ($todo) {
            $next = $todo[0]['seat'];
            foreach ($todo as $p) { if ((int)$p['seat'] > $fromSeat) { $next = $p['seat']; break; } }
            $db->prepare("UPDATE poker_tables SET current_turn_seat = :s WHERE id = :t")->execute([':s' => (int)$next, ':t' => $tid]);
            return;
        }
        advanceStage($db, $tid, $t);
        $fromSeat = -1;   // a new street starts from the first seat
    }
}

function advanceStage($db, $tableId, &$table) {
    $community = json_decode($table['community_cards'], true) ?: [];

    // Turn/river come from the cards NOT already in play (community + every hole card),
    // otherwise duplicates like two Ah could appear. CSPRNG shuffle, like the deal.
    $inPlay = $community;
    $stmtHoles = $db->prepare("SELECT hole_cards FROM poker_players WHERE table_id = :tid");
    $stmtHoles->execute([':tid' => $tableId]);
    foreach ($stmtHoles->fetchAll(PDO::FETCH_COLUMN) as $holes) {
        $inPlay = array_merge($inPlay, json_decode($holes, true) ?: []);
    }
    $fullDeck = array_values(array_diff([
        '2h','3h','4h','5h','6h','7h','8h','9h','10h','Jh','Qh','Kh','Ah',
        '2d','3d','4d','5d','6d','7d','8d','9d','10d','Jd','Qd','Kd','Ad',
        '2c','3c','4c','5c','6c','7c','8c','9c','10c','Jc','Qc','Kc','Ac',
        '2s','3s','4s','5s','6s','7s','8s','9s','10s','Js','Qs','Ks','As'
    ], $inPlay));
    secureShuffle($fullDeck);

    if ($table['game_stage'] === 'flop') {
        $community[] = array_pop($fullDeck);
        $stage = 'turn';
    } elseif ($table['game_stage'] === 'turn') {
        $community[] = array_pop($fullDeck);
        $stage = 'river';
    } elseif ($table['game_stage'] === 'river') {
        $stage = 'showdown';
    } else {
        return;
    }

    $upd = $db->prepare("UPDATE poker_tables SET community_cards = :c, game_stage = :s, current_bet = 0 WHERE id = :tid");
    $upd->execute([':c' => json_encode($community), ':s' => $stage, ':tid' => $tableId]);

    $db->prepare("UPDATE poker_players SET current_bet = 0, has_acted = 0 WHERE table_id = :tid")->execute([':tid' => $tableId]);

    if ($stage === 'showdown') {
        resolveWinner($db, $tableId, $community);
    }
}

function resolveWinner($db, $tableId, $community) {
    $stmt = $db->prepare("SELECT * FROM poker_players WHERE table_id = :tid AND is_folded = 0");
    $stmt->execute([':tid' => $tableId]);
    $activePlayers = $stmt->fetchAll();

    $stmtTable = $db->prepare("SELECT pot FROM poker_tables WHERE id = :tid");
    $stmtTable->execute([':tid' => $tableId]);
    $pot = (int)$stmtTable->fetchColumn();

    // Everyone dealt into the hand (folded too) counts as having played it
    $stmtAll = $db->prepare("SELECT id, user_id, username, is_bot FROM poker_players WHERE table_id = :tid");
    $stmtAll->execute([':tid' => $tableId]);
    // (someone who sat down during the hand has no cards and played nothing)
    $stmtAll = $db->prepare("SELECT id, user_id, username, is_bot, hole_cards FROM poker_players WHERE table_id = :tid");
    $stmtAll->execute([':tid' => $tableId]);
    $handPlayers = array_values(array_filter($stmtAll->fetchAll(), fn($p) => count(json_decode($p['hole_cards'], true) ?: []) >= 2));

    if (count($activePlayers) === 1) {
        $winner = $activePlayers[0];
        $winners = [$winner];
        $db->prepare("UPDATE poker_players SET chips = chips + :pot WHERE id = :id")->execute([':pot' => $pot, ':id' => $winner['id']]);
        $msg = "{$winner['username']} won {$pot} CR (Everyone else folded)!";
    } else {
        $bestKey = null;
        $winners = [];
        $winningCombo = "";

        foreach ($activePlayers as $p) {
            $holes = json_decode($p['hole_cards'], true) ?: [];
            if (count($holes) < 2) continue;   // joined during the hand: no cards, no showdown
            $res = evaluateHand($holes, $community);
            $cmp = $bestKey === null ? 1 : compareHands($res['key'], $bestKey);
            if ($cmp > 0) { $bestKey = $res['key']; $winners = [$p]; $winningCombo = $res['name']; }
            elseif ($cmp === 0) $winners[] = $p;   // a true tie: the pot is split
        }
        $winner = $winners[0] ?? null;

        if ($winners) {
            $share = intdiv($pot, count($winners));
            $rest = $pot - $share * count($winners);
            foreach ($winners as $k => $w) {
                $db->prepare("UPDATE poker_players SET chips = chips + :pot WHERE id = :id")->execute([':pot' => $share + ($k === 0 ? $rest : 0), ':id' => $w['id']]);
            }
            $msg = count($winners) > 1
                ? 'SPLIT POT ' . $pot . ' CR (' . implode(', ', array_column($winners, 'username')) . ') WITH A ' . strtoupper($winningCombo) . '!'
                : "{$winner['username']} WON {$pot} CR WITH A {$winningCombo}!";
        } else {
            $msg = "SHOWDOWN COMPLETE!";
        }
    }

    $db->prepare("UPDATE poker_tables SET pot = 0, last_winner_msg = :m WHERE id = :tid")->execute([':m' => $msg, ':tid' => $tableId]);
    recordHandResult($db, $handPlayers, $winner ?? null, $pot, $winners ?? null);
}

/** Fisher-Yates with a CSPRNG (PHP's shuffle() is predictable). */
function secureShuffle(array &$items): void {
    for ($i = count($items) - 1; $i > 0; $i--) {
        $j = random_int(0, $i);
        [$items[$i], $items[$j]] = [$items[$j], $items[$i]];
    }
}

// A person whose page has not asked for the table for this long (seconds): folded when it is their turn, then taken off the table.
// A hidden tab does not ask, so a quick look at another page must fit in the first one.
const POKER_AWAY_FOLD = 90;
const POKER_AWAY_LEAVE = 300;

/** A person gets up. In the middle of a hand the pot goes on (or to the last one left); with no people left the table is cleared. */
function pokerLeave(PDO $db, string $tid, array $player): void {
    $db->prepare("DELETE FROM poker_players WHERE id = :id")->execute([':id' => $player['id']]);
    $table = $db->prepare("SELECT * FROM poker_tables WHERE id = :id");
    $table->execute([':id' => $tid]);
    $t = $table->fetch();
    if (!in_array($t['game_stage'], ['waiting', 'showdown'], true)) {
        $live = $db->prepare("SELECT COUNT(*) FROM poker_players WHERE table_id = :tid AND is_folded = 0");
        $live->execute([':tid' => $tid]);
        // next player, or the next street if everyone else had already acted
        if ((int)$t['current_turn_seat'] === (int)$player['seat'] || (int)$live->fetchColumn() <= 1) pokerProgress($db, $tid, (int)$player['seat']);
    }
    $humans = $db->prepare("SELECT COUNT(*) FROM poker_players WHERE table_id = :tid AND is_bot = 0");
    $humans->execute([':tid' => $tid]);
    if ((int)$humans->fetchColumn() === 0) {
        $db->prepare("DELETE FROM poker_players WHERE table_id = :tid")->execute([':tid' => $tid]);
        $db->prepare("UPDATE poker_tables SET pot = 0, current_bet = 0, community_cards = '[]', game_stage = 'waiting', last_winner_msg = '' WHERE id = :tid")->execute([':tid' => $tid]);
    } else {
        $table->execute([':id' => $tid]);
        rebalanceBots($db, $table->fetch());   // the seat that opened up goes back to a bot, between hands
    }
}

/** Takes off the table who went away without pressing Leave (tab closed, phone off). Call inside the poker transaction. */
function pokerDropAway(PDO $db, string $tid): void {
    $q = $db->prepare("SELECT id, seat FROM poker_players WHERE table_id = :t AND last_seen < CAST(:x AS INTEGER)");
    $q->execute([':t' => $tid, ':x' => time() - POKER_AWAY_LEAVE]);
    foreach ($q->fetchAll() as $p) pokerLeave($db, $tid, $p);
}

/** Read-only check, so plain state polling doesn't need the write lock: a bot has to play, or somebody went away. */
function tableWorkPending($db, $tableId): bool {
    $stmt = $db->prepare("SELECT 1 FROM poker_players WHERE table_id = :t AND last_seen < CAST(:x AS INTEGER)");
    $stmt->execute([':t' => $tableId, ':x' => time() - POKER_AWAY_LEAVE]);
    if ($stmt->fetchColumn()) return true;
    $stmt = $db->prepare("SELECT game_stage, current_turn_seat FROM poker_tables WHERE id = :id");
    $stmt->execute([':id' => $tableId]);
    $table = $stmt->fetch();
    if (!$table || in_array($table['game_stage'], ['waiting', 'showdown'], true)) return false;

    $stmt = $db->prepare("SELECT is_bot, last_seen < CAST(:x AS INTEGER) AS away FROM poker_players WHERE table_id = :tid AND seat = :s AND is_folded = 0");
    $stmt->execute([':x' => time() - POKER_AWAY_FOLD, ':tid' => $tableId, ':s' => $table['current_turn_seat']]);
    $p = $stmt->fetch();
    return !$p || (int)$p['is_bot'] === 1 || (int)$p['away'] === 1;
}

/**
 * Keep the bots in step with the humans, only between hands: bots fill the table up to the room's bot_count
 * and step aside (highest seat first) when people need the seats. Call inside the poker transaction.
 */
function rebalanceBots(PDO $db, array $table): void {
    if (!in_array($table['game_stage'], ['waiting', 'showdown'], true)) return;
    $max = max(2, (int)($table['max_players'] ?? 4));
    $q = $db->prepare("SELECT id, seat, is_bot FROM poker_players WHERE table_id = :t ORDER BY seat");
    $q->execute([':t' => $table['id']]);
    $rows = $q->fetchAll();
    $humans = count(array_filter($rows, fn($r) => !(int)$r['is_bot']));
    $bots = array_values(array_filter($rows, fn($r) => (int)$r['is_bot']));
    $want = $humans === 0 ? 0 : min((int)($table['bot_count'] ?? 1), max(0, $max - $humans));
    while (count($bots) > $want) {
        $b = array_pop($bots);
        $db->prepare("DELETE FROM poker_players WHERE id = :id")->execute([':id' => $b['id']]);
    }
    $used = array_map(fn($r) => (int)$r['seat'], $rows);
    for ($s = 0, $n = count($bots) + 1; count($bots) < $want && $s < $max; $s++) {
        if (in_array($s, $used, true)) continue;
        $db->prepare("INSERT INTO poker_players (table_id, username, seat, chips, is_bot) VALUES (:t, :n, :s, 1000, 1)")
           ->execute([':t' => $table['id'], ':n' => 'CYBER_BOT_' . $n++, ':s' => $s]);
        $bots[] = ['seat' => $s];
    }
}

/** Plays the bots; folds a person on the move who went away; moves on from an empty seat (a deleted account). */
function processBotTurn($db, $tableId) {
    for ($i = 0; $i < 12; $i++) {
        $stmt = $db->prepare("SELECT * FROM poker_tables WHERE id = :id");
        $stmt->execute([':id' => $tableId]);
        $table = $stmt->fetch();
        if (!$table || in_array($table['game_stage'], ['waiting', 'showdown'], true)) break;

        $stmt = $db->prepare("SELECT *, last_seen < CAST(:x AS INTEGER) AS away FROM poker_players WHERE table_id = :tid AND seat = :s AND is_folded = 0");
        $stmt->execute([':x' => time() - POKER_AWAY_FOLD, ':tid' => $tableId, ':s' => $table['current_turn_seat']]);
        $bot = $stmt->fetch();
        if (!$bot) { pokerProgress($db, $tableId, (int)$table['current_turn_seat']); continue; }
        if (!(int)$bot['is_bot']) {
            if (!(int)$bot['away']) break;
            pokerAct($db, $tableId, $bot, 'fold', 0);
            continue;
        }

        $toCall = max(0, min((int)$bot['chips'], (int)$table['current_bet'] - (int)$bot['current_bet']));
        $room = max(0, pokerCap($db, $tableId) - (int)$table['current_bet']);
        [$act, $amount] = botDecide(json_decode($bot['hole_cards'], true) ?: [], json_decode($table['community_cards'], true) ?: [], $toCall, (int)$table['pot'], $room);
        pokerAct($db, $tableId, $bot, $act, $amount);
    }
}

try {
    if ($action === 'create_room') {
        $newRoomId = preg_replace('/[^a-zA-Z0-9_\-]/', '', strtolower($_POST['room_name'] ?? ''));
        $roomCode = strtoupper(trim($_POST['room_code'] ?? ''));
        $botCount = min(3, max(0, (int)($_POST['bot_count'] ?? 1)));
        if (!checkRateLimit('poker_create', 6, 3600, null, true, true)) {
            echo json_encode(['success' => false, 'error' => 'Too many rooms created, try later.']);
            exit();
        }
        $newRoomId = substr($newRoomId, 0, !empty($_POST['private']) ? 17 : 24);
        if (!empty($_POST['private']) && $newRoomId) $newRoomId .= '-' . bin2hex(random_bytes(3));   // a private room is reached by its code: its id cannot be guessed from the name
        $roomCode = substr(preg_replace('/[^A-Z0-9_\-]/', '', $roomCode), 0, 12);
        if (!$roomCode && !empty($_POST['private'])) {
            // a private room gets a random code to hand out (no 0/O/1/I: easy to read aloud)
            $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            for ($i = 0; $i < 5; $i++) $roomCode .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        if (!$newRoomId) {
            echo json_encode(['success' => false, 'error' => 'Invalid room name.']);
            exit();
        }

        $stmt = $db->prepare("SELECT COUNT(*) FROM poker_tables WHERE id = :id OR (room_code IS NOT NULL AND room_code = :c AND room_code != '')");
        $stmt->execute([':id' => $newRoomId, ':c' => $roomCode]);
        if ($stmt->fetchColumn() > 0) {
            echo json_encode(['success' => false, 'error' => 'Room name or code already taken.']);
            exit();
        }

        $stmt = $db->prepare("INSERT INTO poker_tables (id, room_code, creator_username, bot_count, max_players, pot, current_bet, game_stage) VALUES (:id, :c, :u, :bc, 4, 0, 0, 'waiting')");
        $stmt->execute([
            ':id' => $newRoomId,
            ':c' => $roomCode ?: NULL,
            ':u' => $username,
            ':bc' => $botCount
        ]);

        echo json_encode(['success' => true, 'room_id' => $newRoomId, 'room_code' => $roomCode]);
        exit();
    }

    // Lobby: public rooms (a room with a code is private: you need the code). Read only, no transaction.
    if ($action === 'rooms') {
        if (!checkRateLimit('poker_rooms', 30, 60, $username)) jsonFail('rate_limited', 'Too many requests.', 429);
        $rows = $db->query("SELECT t.id, t.creator_username AS creator, t.game_stage AS stage, t.max_players, t.bot_count,
                                   (SELECT COUNT(*) FROM poker_players p WHERE p.table_id = t.id AND p.last_seen >= " . (time() - POKER_AWAY_LEAVE) . ") AS humans
                            FROM poker_tables t WHERE t.room_code IS NULL OR t.room_code = '' OR t.id = 'general'
                            ORDER BY humans DESC, t.rowid DESC LIMIT 30")->fetchAll();
        jsonResponse(['success' => true, 'rooms' => array_map(fn($r) => [
            'id' => $r['id'], 'creator' => $r['creator'], 'stage' => strtoupper($r['stage']),
            'max_players' => (int)$r['max_players'], 'bots' => (int)$r['bot_count'], 'humans' => (int)$r['humans'],
        ], $rows)]);
    }

    // The page of a seated person asks every 2 seconds: written at most every 10
    $seen = $db->prepare("SELECT id FROM poker_players WHERE table_id = :t AND username = :u AND is_bot = 0 AND last_seen < CAST(:x AS INTEGER)");
    $seen->execute([':t' => $tableId, ':u' => $username, ':x' => time() - 10]);
    if ($mine = $seen->fetchColumn()) $db->prepare("UPDATE poker_players SET last_seen = :n WHERE id = :id")->execute([':n' => time(), ':id' => $mine]);

    // All mutations run in one exclusive transaction: two concurrent requests can no longer
    // advance the same bot turn twice or double-submit a play. It is committed when the script exits.
    if ($action !== 'state' || tableWorkPending($db, $tableId)) {
        $stmt = null;   // the table lookup above left a read open: with it, BEGIN IMMEDIATE fails "database is locked" whenever another request committed meanwhile
        $db->exec('BEGIN IMMEDIATE');
        $GLOBALS['pokerTxOpen'] = true;
        register_shutdown_function(function () use ($db) {
            // PDO::inTransaction() does not see a raw BEGIN on SQLite, so track it ourselves
            if (!empty($GLOBALS['pokerTxOpen'])) {
                $GLOBALS['pokerTxOpen'] = false;
                try { $db->exec('COMMIT'); } catch (Throwable $e) { /* nothing to commit */ }
            }
        });
        pokerDropAway($db, $tableId);
        processBotTurn($db, $tableId);
    }

    $stmt = $db->prepare("SELECT * FROM poker_tables WHERE id = :id");
    $stmt->execute([':id' => $tableId]);
    $table = $stmt->fetch();

    if ($action === 'state') {
        $stmt = $db->prepare("SELECT seat, username, chips, current_bet, is_folded, is_bot, hole_cards FROM poker_players WHERE table_id = :tid ORDER BY seat ASC");
        $stmt->execute([':tid' => $tableId]);
        $players = $stmt->fetchAll();

        // the cards are shown only when at least two hands were compared: whoever wins because the others folded shows nothing
        // (somebody who sits down after the hand is not folded, but has no cards)
        $isShowdown = $table['game_stage'] === 'showdown'
            && count(array_filter($players, fn($p) => !(int)$p['is_folded'] && json_decode($p['hole_cards'], true))) > 1;

        $sanitizedPlayers = array_map(function($p) use ($username, $isShowdown) {
            $isOwner = $p['username'] === $username && !(int)$p['is_bot'];   // an account can have the name of a bot
            return [
                'seat' => (int)$p['seat'],
                'username' => $p['username'],
                'chips' => (int)$p['chips'],
                'current_bet' => (int)$p['current_bet'],
                'is_folded' => (int)$p['is_folded'],
                'is_bot' => (int)$p['is_bot'],
                'hole_cards' => ($isOwner || ($isShowdown && !(int)$p['is_folded'])) ? json_decode($p['hole_cards']) : ['??', '??']
            ];
        }, $players);

        echo json_encode([
            'success' => true,
            'table' => [
                'id' => $table['id'],
                'room_code' => $table['room_code'] ?? '',
                'creator' => $table['creator_username'] ?? 'system',
                'pot' => (int)$table['pot'],
                'current_bet' => (int)$table['current_bet'],
                'community_cards' => json_decode($table['community_cards']),
                'game_stage' => strtoupper($table['game_stage']),
                'current_turn_seat' => (int)$table['current_turn_seat'],
                'last_winner_msg' => $table['last_winner_msg'] ?? ''
            ],
            'players' => $sanitizedPlayers,
            'you' => $username,
            'max_players' => (int)$table['max_players']
        ]);
        exit();
    }

    if ($action === 'leave') {
        $me = $db->prepare("SELECT id, seat FROM poker_players WHERE table_id = :tid AND username = :u AND is_bot = 0");
        $me->execute([':tid' => $tableId, ':u' => $username]);
        if ($row = $me->fetch()) pokerLeave($db, $tableId, $row);

        echo json_encode(['success' => true]);
        exit();
    }

    if ($action === 'join') {
        $stmt = $db->prepare("SELECT COUNT(*) FROM poker_players WHERE table_id = :tid AND username = :u AND is_bot = 0");
        $stmt->execute([':tid' => $tableId, ':u' => $username]);
        if ($stmt->fetchColumn() > 0) {
            echo json_encode(['success' => true, 'table_id' => $tableId, 'message' => 'Already seated.']);
            exit();
        }

        $stmt = $db->prepare("SELECT seat FROM poker_players WHERE table_id = :tid");
        $stmt->execute([':tid' => $tableId]);
        $takenSeats = $stmt->fetchAll(PDO::FETCH_COLUMN);

        $assignedSeat = null;
        for ($s = 0; $s < 4; $s++) {
            if (!in_array($s, $takenSeats)) {
                $assignedSeat = $s;
                break;
            }
        }

        $idle = in_array($table['game_stage'], ['waiting', 'showdown'], true);
        if ($assignedSeat === null && $idle) {
            // a bot gives up its seat to a person (the bots refill the table afterwards)
            $botSeat = $db->prepare("SELECT seat FROM poker_players WHERE table_id = :tid AND is_bot = 1 ORDER BY seat DESC LIMIT 1");
            $botSeat->execute([':tid' => $tableId]);
            $assignedSeat = $botSeat->fetchColumn();
            if ($assignedSeat !== false) {
                $assignedSeat = (int)$assignedSeat;
                $db->prepare("DELETE FROM poker_players WHERE table_id = :tid AND seat = :s")->execute([':tid' => $tableId, ':s' => $assignedSeat]);
            } else {
                $assignedSeat = null;
            }
        }
        if ($assignedSeat === null) {
            echo json_encode(['success' => false, 'error' => 'Table is full.']);
            exit();
        }

        // sitting down in the middle of a hand: wait for the next deal (no cards, no turn, no say in this pot)
        $stmt = $db->prepare("INSERT INTO poker_players (table_id, user_id, username, seat, chips, is_bot, is_folded, last_seen) VALUES (:tid, :uid, :u, :seat, 1000, 0, :f, :now)");
        $stmt->execute([':tid' => $tableId, ':uid' => $userId, ':u' => $username, ':seat' => $assignedSeat, ':f' => $idle ? 0 : 1, ':now' => time()]);

        rebalanceBots($db, $table);

        echo json_encode(['success' => true, 'table_id' => $tableId, 'seat' => $assignedSeat]);
        exit();
    }

    if ($action === 'deal') {
        $deck = [
            '2h','3h','4h','5h','6h','7h','8h','9h','10h','Jh','Qh','Kh','Ah',
            '2d','3d','4d','5d','6d','7d','8d','9d','10d','Jd','Qd','Kd','Ad',
            '2c','3c','4c','5c','6c','7c','8c','9c','10c','Jc','Qc','Kc','Ac',
            '2s','3s','4s','5s','6s','7s','8s','9s','10s','Js','Qs','Ks','As'
        ];
        secureShuffle($deck);

        $stmt = $db->prepare("SELECT COUNT(*) FROM poker_players WHERE table_id = :tid AND username = :u AND is_bot = 0");
        $stmt->execute([':tid' => $tableId, ':u' => $username]);
        if ((int)$stmt->fetchColumn() === 0) {
            echo json_encode(['success' => false, 'error' => 'Join the table first.']);
            exit();
        }
        if (!in_array($table['game_stage'], ['waiting', 'showdown'], true)) {
            echo json_encode(['success' => false, 'error' => 'A hand is already in progress.']);
            exit();
        }

        // Between hands: broke players get a fresh stack (play chips) and the bots fill the table
        $db->prepare("UPDATE poker_players SET chips = 1000 WHERE table_id = :tid AND chips < 20")->execute([':tid' => $tableId]);
        rebalanceBots($db, $table);

        $stmt = $db->prepare("SELECT id, seat FROM poker_players WHERE table_id = :tid ORDER BY seat ASC");
        $stmt->execute([':tid' => $tableId]);
        $players = $stmt->fetchAll();

        if (count($players) < 2) {
            echo json_encode(['success' => false, 'error' => 'At least 2 players required.']);
            exit();
        }

        foreach ($players as $p) {
            $cards = [array_pop($deck), array_pop($deck)];
            $upd = $db->prepare("UPDATE poker_players SET hole_cards = :cards, is_folded = 0, current_bet = 0, has_acted = 0 WHERE id = :id");
            $upd->execute([':cards' => json_encode($cards), ':id' => $p['id']]);
        }

        $community = [array_pop($deck), array_pop($deck), array_pop($deck)];
        $stmt = $db->prepare("UPDATE poker_tables SET pot = 0, current_bet = 20, community_cards = :c, game_stage = 'flop', current_turn_seat = :first_seat, last_winner_msg = '' WHERE id = :tid");
        $stmt->execute([':c' => json_encode($community), ':first_seat' => $players[0]['seat'], ':tid' => $tableId]);

        processBotTurn($db, $tableId);

        echo json_encode(['success' => true]);
        exit();
    }

    if ($action === 'play') {
        $userAction = $_POST['user_action'] ?? 'call';
        $raiseAmount = max(10, (int)($_POST['raise_amount'] ?? 40));

        $stmt = $db->prepare("SELECT * FROM poker_players WHERE table_id = :tid AND username = :u AND is_bot = 0");
        $stmt->execute([':tid' => $tableId, ':u' => $username]);
        $player = $stmt->fetch();

        if ($player && !(int)$player['is_folded'] && !in_array($table['game_stage'], ['waiting', 'showdown'], true) && $table['current_turn_seat'] == $player['seat']) {
            pokerAct($db, $tableId, $player, $userAction, $raiseAmount);
            processBotTurn($db, $tableId);
        }

        echo json_encode(['success' => true]);
        exit();
    }

} catch (Exception $e) {
    if (!empty($GLOBALS['pokerTxOpen'])) {
        $GLOBALS['pokerTxOpen'] = false;
        try { $db->exec('ROLLBACK'); } catch (Throwable $ignored) {}
    }
    failInternal('POKER', $e);
}