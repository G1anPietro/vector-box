<?php
// public/api/roulette_lib.php — European roulette (one zero) with play chips: the spots of the table, the stakes allowed, the payout.
//
// The chips are roulette's own (table roulette_accounts). Poker keeps none on the account: its chips are on the seat
// (poker_players.chips), start again at 1000 at every table and are tied up in the hand, so there is nothing to share.
//
// A spot is a set of numbers and has a short id: the numbers joined with "-" for the inside bets ("17", "17-20", "0-1-2-3"), a word
// for the outside ones. The payout follows from how many numbers it covers: 36 / count, stake included (35 to 1 on one number,
// 1 to 1 on eighteen). The zero is the 37th number and is in no outside bet: that is the house edge, 1/37 = 2.70% on every spot.
require_once __DIR__ . '/database.php';

const ROULETTE_START = 1000;       // chips of a new player, and what the daily refill brings back to
const ROULETTE_MAX_SPOT = 500;     // on one spot
const ROULETTE_MAX_TOTAL = 2000;   // on the whole table
const ROULETTE_RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const ROULETTE_LAST = 12;          // how many past numbers the page shows

/** Every spot of the table: id => the numbers it covers. js/roulette.js has the same list (a test compares them). */
function rouletteSpots(): array {
    static $spots = null;
    if ($spots !== null) return $spots;
    $spots = [];
    $add = function (array $n) use (&$spots) { $spots[implode('-', $n)] = $n; };
    for ($n = 0; $n <= 36; $n++) $add([$n]);
    foreach ([1, 2, 3] as $n) $add([0, $n]);
    $add([0, 1, 2]);
    $add([0, 2, 3]);
    $add([0, 1, 2, 3]);
    for ($n = 1; $n <= 36; $n++) {              // three numbers a row: 1 2 3 / 4 5 6 / ...
        $right = $n % 3 !== 0;
        $below = $n <= 33;
        if ($right) $add([$n, $n + 1]);
        if ($below) $add([$n, $n + 3]);
        if ($right && $below) $add([$n, $n + 1, $n + 3, $n + 4]);
        if ($n % 3 === 1) $add([$n, $n + 1, $n + 2]);
        if ($n % 3 === 1 && $below) $add(range($n, $n + 5));
    }
    $all = range(1, 36);
    foreach ([1, 2, 3] as $i) {
        $spots["col$i"] = range($i, 36, 3);
        $spots["doz$i"] = range($i * 12 - 11, $i * 12);
    }
    $spots['red'] = ROULETTE_RED;
    $spots['black'] = array_values(array_diff($all, ROULETTE_RED));
    $spots['even'] = range(2, 36, 2);
    $spots['odd'] = range(1, 35, 2);
    $spots['low'] = range(1, 18);
    $spots['high'] = range(19, 36);
    return $spots;
}

/** The whole stake, or the reason the bets are refused: 'bad_bet' (unknown spot, not a whole number, less than 1) or 'limit'. */
function rouletteStake($bets): int|string {
    if (!is_array($bets) || !$bets) return 'bad_bet';
    $total = 0;
    foreach ($bets as $spot => $chips) {
        if (!isset(rouletteSpots()[$spot]) || !is_int($chips) || $chips < 1) return 'bad_bet';
        if ($chips > ROULETTE_MAX_SPOT) return 'limit';
        $total += $chips;
    }
    return $total > ROULETTE_MAX_TOTAL ? 'limit' : $total;
}

/** What comes back when $number is drawn, stakes of the winning spots included. */
function roulettePaid(array $bets, int $number): int {
    $paid = 0;
    foreach ($bets as $spot => $chips) {
        $in = rouletteSpots()[$spot];
        if (in_array($number, $in, true)) $paid += $chips * intdiv(36, count($in));
    }
    return $paid;
}

function rouletteToday(): string {
    return (new DateTimeImmutable('now', new DateTimeZone('Europe/Rome')))->format('Y-m-d');
}

/** What the page shows of an account: chips, whether today's free refill can be taken, the last numbers. */
function rouletteState(PDO $db, int $userId): array {
    $st = $db->prepare('SELECT chips, refill_day FROM roulette_accounts WHERE user_id = :u');
    $st->execute([':u' => $userId]);
    $a = $st->fetch() ?: ['chips' => ROULETTE_START, 'refill_day' => ''];
    $st = $db->prepare('SELECT number FROM roulette_spins WHERE user_id = :u ORDER BY id DESC LIMIT ' . ROULETTE_LAST);
    $st->execute([':u' => $userId]);
    return [
        'chips' => (int)$a['chips'],
        'can_refill' => (int)$a['chips'] < ROULETTE_START && $a['refill_day'] !== rouletteToday(),
        'last' => array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN)),
    ];
}

/**
 * One spin of an account, in one transaction: the stake is taken first, then the number is drawn, then the winnings are paid.
 * The same $playId again (a double tap, a repeated request) gives back the first result and moves no chips.
 * Returns ['number', 'staked', 'paid'], or null when the chips are not enough.
 */
function rouletteSpin(PDO $db, int $userId, string $playId, array $bets, int $stake): ?array {
    $db->exec('BEGIN IMMEDIATE');
    try {
        $st = $db->prepare('SELECT number, staked, paid FROM roulette_spins WHERE user_id = :u AND play_id = :p');
        $st->execute([':u' => $userId, ':p' => $playId]);
        if ($old = $st->fetch()) {
            $db->exec('COMMIT');
            return array_map('intval', $old);
        }
        $db->prepare('INSERT OR IGNORE INTO roulette_accounts (user_id, chips) VALUES (:u, ' . ROULETTE_START . ')')->execute([':u' => $userId]);
        $st = $db->prepare('UPDATE roulette_accounts SET chips = chips - CAST(:s AS INTEGER) WHERE user_id = :u AND chips >= CAST(:s AS INTEGER)');
        $st->execute([':s' => $stake, ':u' => $userId]);
        if ($st->rowCount() !== 1) {
            $db->exec('ROLLBACK');
            return null;
        }
        $number = random_int(0, 36);
        $paid = roulettePaid($bets, $number);
        $db->prepare('UPDATE roulette_accounts SET chips = chips + CAST(:p AS INTEGER), full_hits = full_hits + CAST(:f AS INTEGER) WHERE user_id = :u')
           ->execute([':p' => $paid, ':f' => isset($bets[$number]) ? 1 : 0, ':u' => $userId]);
        $db->prepare('INSERT INTO roulette_spins (user_id, play_id, bets, number, staked, paid, created_at) VALUES (:u, :p, :b, :n, :s, :w, :t)')
           ->execute([':u' => $userId, ':p' => $playId, ':b' => json_encode($bets, JSON_FORCE_OBJECT), ':n' => $number, ':s' => $stake, ':w' => $paid, ':t' => time()]);
        if ($paid > $stake && !accountRestriction($db, $userId)) {   // the leaderboard keeps the highest balance ever reached, above the starting one
            $db->prepare("INSERT INTO game_scores (user_id, game, variant, score, created_at)
                          SELECT user_id, 'roulette', '', chips, CAST(:t AS INTEGER) FROM roulette_accounts WHERE user_id = :u AND chips > " . ROULETTE_START . "
                          ON CONFLICT(user_id, game, variant) DO UPDATE SET score = excluded.score, created_at = excluded.created_at
                          WHERE excluded.score > game_scores.score")->execute([':t' => time(), ':u' => $userId]);
        }
        $db->exec('COMMIT');
        return ['number' => $number, 'staked' => $stake, 'paid' => $paid];
    } catch (Throwable $e) {
        try { $db->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
        throw $e;
    }
}

/** The free chips: once a day, back to the starting ones. False when there is nothing to give. */
function rouletteRefill(PDO $db, int $userId): bool {
    $st = $db->prepare('UPDATE roulette_accounts SET chips = ' . ROULETTE_START . ', refill_day = :d WHERE user_id = :u AND chips < ' . ROULETTE_START . ' AND refill_day <> :d');
    $st->execute([':d' => rouletteToday(), ':u' => $userId]);
    return $st->rowCount() === 1;
}
