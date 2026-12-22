<?php
// public/api/dadi_lib.php — "Dadi bugiardi" (liar's dice), on the shared rooms of spia.php (game "dadi").
// One JSON state per room (table dadi_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Everybody rolls their dice in secret. In turn a player says how many dice of one face there are ON THE WHOLE TABLE ("five 4s");
// the next one must raise (more dice, or the same number of a higher face) or doubt. On a doubt all the dice are shown: if there
// are at least as many as said, the doubter loses a die, otherwise the one who said it does. With "jokers" on, the ones count as
// every face (and cannot be named). No dice left = out; the last player with dice wins. Whoever lost the die starts the next round.
// The dice of the others never leave the server before the reveal.

const DADI_MIN_PLAYERS = 2;
const DADI_SHOW_SECONDS = 15;

function dadiDefaultSettings(): array {
    return ['dice' => 5, 'jokers' => true];
}

function dadiSanitizeSettings(array $in, array $base): array {
    $s = array_merge(dadiDefaultSettings(), array_intersect_key($base, dadiDefaultSettings()));
    if (isset($in['dice']) && in_array($in['dice'], [3, 4, 5], true)) $s['dice'] = $in['dice'];
    if (isset($in['jokers']) && is_bool($in['jokers'])) $s['jokers'] = $in['jokers'];
    return $s;
}

function dadiLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM dadi_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function dadiSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO dadi_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function dadiEvent(array &$g, array $ev): void {
    $ev['id'] = ++$g['event_seq'];
    $ev['round'] = $g['round'];
    $g['events'][] = $ev;
    if (count($g['events']) > 40) $g['events'] = array_slice($g['events'], -40);
}

/** Players still in the match: present and with dice left. */
function dadiAlive(array $g): array {
    return array_values(array_filter($g['order'], fn($p) => !in_array($p, $g['gone'], true) && $g['left'][$p] > 0));
}

/** The next player with dice after $pid in the seating order. */
function dadiNextAlive(array $g, int $pid): int {
    $alive = dadiAlive($g);
    $pos = (int)array_search($pid, $g['order'], true);
    $n = count($g['order']);
    for ($i = 1; $i <= $n; $i++) {
        $c = $g['order'][($pos + $i) % $n];
        if (in_array($c, $alive, true)) return $c;
    }
    return $pid;
}

/** All the dice on the table. */
function dadiTotal(array $g): int {
    return array_sum(array_map(fn($p) => $g['left'][$p], dadiAlive($g)));
}

/** How many dice on the table show $face (the ones too, when they are jokers). */
function dadiCount(array $g, int $face): int {
    $n = 0;
    foreach (dadiAlive($g) as $p) foreach ($g['hands'][$p] as $d) $n += (int)($d === $face || ($g['rules']['jokers'] && $d === 1));
    return $n;
}

/** Can "n dice of face f" be said now? */
function dadiValidBid(array $g, int $n, int $f): bool {
    if ($n < 1 || $n > dadiTotal($g) || $f > 6 || $f < ($g['rules']['jokers'] ? 2 : 1)) return false;
    $b = $g['bid'];
    return !$b || $n > $b['n'] || ($n === $b['n'] && $f > $b['f']);
}

/** Everybody rolls; $starter speaks first. */
function dadiRoll(array &$g, int $starter): void {
    $g['round']++;
    $g['hands'] = [];
    foreach (dadiAlive($g) as $p) {
        $hand = [];
        for ($i = 0; $i < $g['left'][$p]; $i++) $hand[] = random_int(1, 6);
        sort($hand);
        $g['hands'][$p] = $hand;
    }
    $g['phase'] = 'bid';
    $g['turn'] = $starter;
    $g['bid'] = null;
    $g['bids'] = [];
    $g['shown'] = null;
    $g['next_at'] = null;
    dadiEvent($g, ['t' => 'round', 'p' => $starter]);
}

function dadiEnd(array &$g, string $reason): void {
    $g['status'] = 'ended';
    $g['phase'] = 'ended';
    $alive = dadiAlive($g);
    $rows = [];
    foreach ($g['order'] as $p) {
        if (in_array($p, $g['gone'], true)) continue;
        $rows[] = ['p' => $p, 'dice' => $g['left'][$p], 'caught' => $g['stats'][$p]['caught'], 'fooled' => $g['stats'][$p]['fooled'], 'out' => $g['stats'][$p]['out']];
    }
    // more dice first; among the ones who are out, who lasted longer
    usort($rows, fn($a, $b) => [$b['dice'], $b['out'] ?? PHP_INT_MAX] <=> [$a['dice'], $a['out'] ?? PHP_INT_MAX]);
    $g['result'] = ['reason' => $reason, 'rounds' => $g['round'], 'winner' => $reason === 'last' ? $alive[0] : null, 'rows' => $rows];
    dadiEvent($g, ['t' => 'end']);
}

/** $pid does not believe the last bid: every die is shown and one of the two loses a die. */
function dadiDoubt(array &$g, int $pid, ?float $now = null): void {
    $b = $g['bid'];
    $count = dadiCount($g, $b['f']);
    $true = $count >= $b['n'];
    $loser = $true ? $pid : $b['p'];
    $g['shown'] = ['bid' => $b, 'by' => $pid, 'count' => $count, 'true' => $true, 'loser' => $loser, 'hands' => $g['hands'], 'out' => $g['left'][$loser] === 1];
    $g['stats'][$true ? $b['p'] : $pid][$true ? 'fooled' : 'caught']++;
    $g['left'][$loser]--;
    if ($g['left'][$loser] === 0) $g['stats'][$loser]['out'] = $g['round'];
    dadiEvent($g, ['t' => 'doubt', 'p' => $pid, 'to' => $b['p'], 'n' => $count, 'f' => $b['f'], 'loser' => $loser, 'out' => $g['shown']['out']]);
    if (count(dadiAlive($g)) < 2) { dadiEnd($g, 'last'); return; }
    $g['phase'] = 'show';
    $g['next_at'] = ($now ?? microtime(true)) + DADI_SHOW_SECONDS;
}

/** After the reveal: who lost the die starts, or the player after them when they are out. */
function dadiAdvance(array &$g): void {
    $l = (int)$g['shown']['loser'];
    dadiRoll($g, in_array($l, dadiAlive($g), true) ? $l : dadiNextAlive($g, $l));
}

/** Advances the clock-driven parts. Returns true when the state changed (the caller saves it). */
function dadiTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play' || $g['phase'] !== 'show' || ($now ?? microtime(true)) < $g['next_at']) return false;
    dadiAdvance($g);
    return true;
}

function dadiStart(PDO $db, array $room): ?string {
    $s = dadiSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $order = array_map(fn($p) => (int)$p['id'], spiaPlayers($db, (int)$room['id']));
    if (count($order) < DADI_MIN_PLAYERS) return 'need_players_dadi';
    $prev = dadiLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1,
        'status' => 'play', 'phase' => 'bid', 'rules' => $s, 'order' => $order, 'gone' => [], 'round' => 0,
        'left' => array_fill_keys($order, $s['dice']),
        'stats' => array_fill_keys($order, ['caught' => 0, 'fooled' => 0, 'out' => null]),
        'hands' => [], 'turn' => null, 'bid' => null, 'bids' => [], 'shown' => null, 'next_at' => null,
        'events' => [], 'event_seq' => (int)($prev['event_seq'] ?? 0), 'result' => null,
    ];
    dadiEvent($g, ['t' => 'start']);
    dadiRoll($g, $order[random_int(0, count($order) - 1)]);
    dadiSave($db, (int)$room['id'], $g);
    return null;
}

/** Someone leaves: their dice go with them, so what was said no longer holds and everybody rolls again. */
function dadiPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, $g['order'], true) || in_array($pid, $g['gone'], true)) return;
    $had = $g['left'][$pid] > 0;
    $g['gone'][] = $pid;
    dadiEvent($g, ['t' => 'left', 'p' => $pid]);
    if (!$had) return;
    if (count(dadiAlive($g)) < 2) { dadiEnd($g, 'too_few'); return; }
    if ($g['phase'] === 'bid') dadiRoll($g, (int)$g['turn'] === $pid ? dadiNextAlive($g, $pid) : (int)$g['turn']);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function dadiHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = dadiLoad($db, (int)$room['id']);
    if ($g && dadiTick($g)) dadiSave($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = dadiSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return dadiStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            dadiEnd($g, 'host_ended');
            break;
        case 'next':
            if (!$isHost) return 'host_only';
            if (!$playing || $g['phase'] !== 'show') return 'not_now';
            dadiAdvance($g);
            break;
        case 'bid':
        case 'doubt':
            if (!$playing || $g['phase'] !== 'bid') return 'not_now';
            $pid = (int)($in['player_id'] ?? 0);
            $st = $db->prepare('SELECT 1 FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
            $st->execute([':id' => $pid, ':d' => $device['id']]);
            if (!$st->fetchColumn()) return 'not_your_player';
            if ($pid !== (int)$g['turn']) return 'not_your_turn';
            if ($action === 'doubt') {
                if (!$g['bid']) return 'nothing_said';
                dadiDoubt($g, $pid);
                break;
            }
            $n = $in['n'] ?? null;
            $f = $in['f'] ?? null;
            if (!is_int($n) || !is_int($f) || !dadiValidBid($g, $n, $f)) return 'bad_bid';
            $g['bid'] = ['p' => $pid, 'n' => $n, 'f' => $f];
            $g['bids'][] = $g['bid'];
            $g['turn'] = dadiNextAlive($g, $pid);
            dadiEvent($g, ['t' => 'bid', 'p' => $pid, 'n' => $n, 'f' => $f]);
            break;
        default:
            return null;
    }
    dadiSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: its own dice; the others only how many they have, until the reveal. */
function dadiView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'dadi';
    $view['settings'] = dadiSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $view['dadi'] = null;
    $g = dadiLoad($db, (int)$room['id']);
    if (!$g) return $view;
    $me = [];
    foreach ($view['players'] as $p) {
        $pid = (int)$p['id'];
        if ($p['device_id'] !== (int)$device['id'] || !in_array($pid, $g['order'], true)) continue;
        $me[] = ['player_id' => $pid, 'dice' => $g['phase'] === 'bid' ? ($g['hands'][$pid] ?? []) : []];
    }
    $view['dadi'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'rules' => $g['rules'],
        'order' => $g['order'], 'alive' => dadiAlive($g), 'left' => (object)$g['left'], 'total' => dadiTotal($g),
        'turn' => $g['phase'] === 'bid' ? $g['turn'] : null, 'bid' => $g['phase'] === 'bid' ? $g['bid'] : null, 'bids' => $g['bids'],
        'shown' => $g['shown'],   // null while people are still speaking
        'next_left' => $g['phase'] === 'show' ? max(0, round($g['next_at'] - microtime(true), 1)) : null,
        'events' => $g['events'], 'result' => $g['result'], 'me' => $me,
    ];
    return $view;
}

/** For the admin LIVE panel: every hand and the last bid. */
function dadiLiveInfo(PDO $db, int $roomId): ?array {
    $g = dadiLoad($db, $roomId);
    if (!$g) return null;
    return ['status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'turn' => $g['turn'], 'bid' => $g['bid'], 'left' => (object)$g['left'], 'hands' => (object)$g['hands']];
}
