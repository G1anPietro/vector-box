<?php
// public/api/roulette.php — European roulette with play chips (pages/roulette.html). Rules, limits and payout: roulette_lib.php.
//
// GET                                             -> {success, logged_in, limits:{start, spot, total}, chips, can_refill, last:[numbers, newest first]}
// POST {action:'spin', play_id, bets:{spot:chips}} -> {success, number, staked, paid, chips, can_refill, last}   play_id: made by the page, one per spin
//      400 bad_play, bad_bet, limit   409 no_chips
// POST {action:'refill'}                          -> {success, chips, can_refill, last}   login; 409 no_refill
// The POSTs need CSRF. Without an account the draw is the same but nothing is kept: chips is null and the page counts its own.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/roulette_lib.php';

initSession();
header('Cache-Control: no-store');

try {
    $db = getDbConnection();
    $uid = (int)($_SESSION['user_id'] ?? 0);
    $state = fn() => $uid ? rouletteState($db, $uid) : ['chips' => null, 'can_refill' => false, 'last' => []];

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['success' => true, 'logged_in' => $uid > 0, 'limits' => ['start' => ROULETTE_START, 'spot' => ROULETTE_MAX_SPOT, 'total' => ROULETTE_MAX_TOTAL]] + $state());
    }

    requireCsrf();
    // guests are counted by address: a whole class may be behind one
    if (!($uid ? checkRateLimit('roulette', 60, 60, 'user:' . $uid) : checkRateLimit('roulette_guest', 300, 60))) jsonFail('slow_down', 'Too many spins, slow down.', 429);
    $in = readJsonBody();
    $action = $in['action'] ?? '';

    if ($action === 'spin') {
        $playId = $in['play_id'] ?? null;
        if (!is_string($playId) || !preg_match('/^[a-f0-9]{16,64}$/D', $playId)) jsonFail('bad_play', 'Missing play id', 400);
        $bets = $in['bets'] ?? null;
        $stake = rouletteStake($bets);
        if ($stake === 'limit') jsonFail('limit', 'At most ' . ROULETTE_MAX_SPOT . ' chips on one spot and ' . ROULETTE_MAX_TOTAL . ' on the table', 400);
        if (is_string($stake)) jsonFail('bad_bet', 'Bet not valid', 400);
        if ($uid) {
            $spin = rouletteSpin($db, $uid, $playId, $bets, $stake);
            if (!$spin) jsonFail('no_chips', 'Not enough chips', 409);
        } else {
            $number = random_int(0, 36);
            $spin = ['number' => $number, 'staked' => $stake, 'paid' => roulettePaid($bets, $number)];
        }
        jsonResponse(['success' => true] + $spin + $state());
    }

    if ($action === 'refill') {
        requireLogin();
        if (!rouletteRefill($db, $uid)) jsonFail('no_refill', 'No free chips now: once a day, when you have fewer than ' . ROULETTE_START, 409);
        jsonResponse(['success' => true] + $state());
    }
    jsonFail('unknown_action', 'Unknown action', 400);
} catch (Throwable $e) {
    failInternal('ROULETTE', $e);
}
