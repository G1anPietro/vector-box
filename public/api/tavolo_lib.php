<?php
// public/api/tavolo_lib.php — "Table for two": tic-tac-toe, Connect Four, Memory, Italian draughts and chess for two players with a phone each,
// on the shared rooms of spia.php (game "tavolo"; the setting "kind" says which one).
// One JSON state per room (table tavolo_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Two seats: 0 moves first (X, red, white), 1 second. The first two players of the room sit down, the others watch; in a rematch the seats are swapped.
// The boards are strings: '.' = empty, '0' / '1' = the mark of a seat; draughts has the state of dama_lib.php, chess the one of scacchi_lib.php
// (in the matches between accounts it has a clock, draw offers and an Elo too).
// Memory: a card goes to the phones only once it is turned. Two different cards stay up until the other player turns one, so everybody has seen them.

require_once __DIR__ . '/dama_lib.php';
require_once __DIR__ . '/scacchi_lib.php';

const TAVOLO_KINDS = ['tris', 'forza4', 'memory', 'dama', 'scacchi'];
const TAVOLO_LINES = ['tris' => [3, 3, 3], 'forza4' => [7, 6, 4]];   // columns, rows, how many in a row win
const TAVOLO_CARDS = ['♠', '♥', '♦', '♣', '★', '☀', '☾', '☂', '✿', '♪'];   // two of each

function tavoloSanitizeSettings(array $in, array $base): array {
    $kind = in_array($base['kind'] ?? null, TAVOLO_KINDS, true) ? $base['kind'] : 'tris';
    return ['kind' => in_array($in['kind'] ?? null, TAVOLO_KINDS, true) ? $in['kind'] : $kind];
}

function tavoloLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM tavolo_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function tavoloSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO tavolo_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function tavoloEnd(array &$g, string $reason, ?int $winner = null): void {
    $g['status'] = $g['phase'] = 'ended';
    $g['result'] = ['reason' => $reason, 'winner' => $winner];
}

/** A new match: $seats are the two players in the order they move (player ids of a room, account ids in partite_lib.php). */
function tavoloNew(string $kind, array $seats, int $match): array {
    $g = ['match' => $match, 'status' => 'play', 'phase' => 'play', 'kind' => $kind, 'order' => $seats, 'seats' => $seats, 'turn' => 0, 'moved' => [], 'last' => null, 'line' => [], 'result' => null];
    if ($kind === 'dama') $g['dama'] = damaNewGame();
    elseif ($kind === 'scacchi') $g['chess'] = chessNew();
    elseif ($kind === 'memory') {
        $cards = [...array_keys(TAVOLO_CARDS), ...array_keys(TAVOLO_CARDS)];
        for ($i = count($cards) - 1; $i > 0; $i--) { $j = random_int(0, $i); [$cards[$i], $cards[$j]] = [$cards[$j], $cards[$i]]; }
        $g += ['cards' => $cards, 'owner' => array_fill(0, count($cards), null), 'open' => []];
    } else $g['board'] = str_repeat('.', TAVOLO_LINES[$kind][0] * TAVOLO_LINES[$kind][1]);
    return $g;
}

function tavoloStart(PDO $db, array $room): ?string {
    $kind = tavoloSanitizeSettings([], json_decode($room['settings'], true) ?: [])['kind'];
    $seats = array_slice(array_map(fn($p) => (int)$p['id'], spiaPlayers($db, (int)$room['id'])), 0, 2);
    if (count($seats) < 2) return 'need_players_tavolo';
    $prev = tavoloLoad($db, (int)$room['id']);
    if ($prev && !array_diff($seats, $prev['seats'])) $seats = array_reverse($prev['seats']);
    else shuffle($seats);
    tavoloSave($db, (int)$room['id'], tavoloNew($kind, $seats, (int)($prev['match'] ?? 0) + 1));
    return null;
}

/** The winning line through $cell (all its cells), or an empty list. */
function tavoloLine(string $b, string $kind, int $cell): array {
    [$cols, $rows, $need] = TAVOLO_LINES[$kind];
    foreach ([[1, 0], [0, 1], [1, 1], [1, -1]] as [$dx, $dy]) {
        $line = [$cell];
        foreach ([1, -1] as $way) {
            $x = $cell % $cols + $way * $dx;
            $y = intdiv($cell, $cols) + $way * $dy;
            for (; $x >= 0 && $x < $cols && $y >= 0 && $y < $rows && $b[$y * $cols + $x] === $b[$cell]; $x += $way * $dx, $y += $way * $dy) $line[] = $y * $cols + $x;
        }
        if (count($line) >= $need) return $line;
    }
    return [];
}

/** Plays the move of the seat on turn: a cell (tris), a column (forza4), a card (memory) or the squares touched (dama). False = not legal. */
function tavoloMove(array &$g, $move): bool {
    $seat = $g['turn'];
    if ($g['kind'] === 'dama') {
        if (!is_array($move) || count($move) > 32 || !damaPlay($g['dama'], $move)) return false;
        $g['last'] = $move;
        $g['turn'] = 1 - $seat;
        $end = $g['dama']['end'];
        if ($end) tavoloEnd($g, $end['why'], $end['winner'] === null ? null : $seat);
        return true;
    }
    if ($g['kind'] === 'scacchi') {
        $end = is_string($move) ? chessPlay($g['chess'], $move) : false;
        if ($end === false) return false;
        $g['last'] = $move;
        $g['turn'] = 1 - $seat;
        if ($end !== '') tavoloEnd($g, $end, $end === 'mate' ? $seat : null);
        return true;
    }
    if (!is_int($move) || $move < 0) return false;
    if ($g['kind'] === 'memory') {
        if (count($g['open']) === 2) $g['open'] = [];   // the pair that did not match is covered again
        if (!isset($g['cards'][$move]) || $g['owner'][$move] !== null || in_array($move, $g['open'], true)) return false;
        $g['open'][] = $move;
        if (count($g['open']) < 2) return true;
        [$a, $b] = $g['open'];
        if ($g['cards'][$a] !== $g['cards'][$b]) { $g['turn'] = 1 - $seat; return true; }
        $g['owner'][$a] = $g['owner'][$b] = $seat;   // a pair: the same player goes on
        $g['open'] = [];
        if (!in_array(null, $g['owner'], true)) {
            $won = array_count_values($g['owner']);
            $diff = ($won[0] ?? 0) <=> ($won[1] ?? 0);
            tavoloEnd($g, 'pairs', $diff === 0 ? null : ($diff > 0 ? 0 : 1));
        }
        return true;
    }
    $cell = $move;
    if ($g['kind'] === 'forza4') {
        if ($move > 6) return false;
        for ($cell = $move + 35; $cell >= 0 && $g['board'][$cell] !== '.'; $cell -= 7);   // the disc falls to the lowest free place
    }
    if ($cell < 0 || $cell >= strlen($g['board']) || $g['board'][$cell] !== '.') return false;
    $g['board'][$cell] = (string)$seat;
    $g['last'] = [$cell];
    $g['line'] = tavoloLine($g['board'], $g['kind'], $cell);
    $g['turn'] = 1 - $seat;
    if ($g['line']) tavoloEnd($g, 'line', $seat);
    elseif (!str_contains($g['board'], '.')) tavoloEnd($g, 'full');
    return true;
}

/** A player who leaves in the middle of a match loses it. */
function tavoloPlayerLeft(array &$g, int $pid): void {
    $seat = array_search($pid, $g['seats'], true);
    if ($g['status'] === 'play' && $seat !== false) tavoloEnd($g, 'left', 1 - $seat);
}

/** Who won, as player ids, for the match counts of the profiles (roomWinners in profilo_lib.php, which reads the players from 'order'): the winner here is a seat. */
function tavoloWinners(array $g): array {
    return ($g['result']['winner'] ?? null) === null ? [] : [$g['seats'][$g['result']['winner']]];
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function tavoloHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = tavoloLoad($db, (int)$room['id']);
    $playing = $g && $g['status'] === 'play';
    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = tavoloSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return tavoloStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            tavoloEnd($g, 'host_ended');
            break;
        case 'move':
        case 'resign':
            if (!$playing) return 'not_now';
            $pid = (int)($in['player_id'] ?? 0);
            $st = $db->prepare('SELECT 1 FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
            $st->execute([':id' => $pid, ':d' => $device['id']]);
            if (!$st->fetchColumn()) return 'not_your_player';
            $seat = array_search($pid, $g['seats'], true);
            if ($action === 'resign') {
                if ($seat === false) return 'not_your_turn';
                tavoloEnd($g, 'resign', 1 - $seat);
                break;
            }
            if ($seat !== $g['turn']) return 'not_your_turn';
            if (!tavoloMove($g, $in['move'] ?? null)) return 'bad_move';
            $g['moved'][$seat] = 1;   // read by partyFinished (profilo_lib.php)
            break;
        default:
            return null;
    }
    tavoloSave($db, (int)$room['id'], $g);
    return true;
}

/** The match as the seats $me (0, 1 or both) may see it. */
function tavoloPublic(array $g, array $me): array {
    $t = ['me' => $me];
    foreach (['match', 'status', 'phase', 'kind', 'seats', 'turn', 'last', 'line', 'result'] as $k) $t[$k] = $g[$k];
    if ($g['kind'] === 'dama') $t['board'] = $g['dama']['b'];
    elseif ($g['kind'] === 'scacchi') {
        $t += ['board' => $g['chess']['b'], 'moves' => $g['chess']['moves'], 'elo' => $g['elo'] ?? null, 'change' => $g['change'] ?? null, 'draw' => $g['draw'] ?? null, 'clock' => null];
        if (!empty($g['clock'])) $t['clock'] = ['left' => chessLeft($g, (int)(microtime(true) * 1000)), 'running' => $g['status'] === 'play' && $g['clock']['at'] !== null];
    }
    elseif ($g['kind'] === 'memory') {
        $t['open'] = $g['open'];
        $t['owner'] = $g['owner'];
        $t['cards'] = array_map(fn($i) => $g['owner'][$i] !== null || in_array($i, $g['open'], true) ? TAVOLO_CARDS[$g['cards'][$i]] : null, array_keys($g['cards']));
    } else $t['board'] = $g['board'];
    return $t;
}

/** What one phone may see: the board, and of Memory only the cards that are face up. */
function tavoloView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'tavolo';
    $view['settings'] = tavoloSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $view['tavolo'] = null;
    $g = tavoloLoad($db, (int)$room['id']);
    if (!$g) return $view;
    $here = array_column(array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']), 'id');
    $view['tavolo'] = tavoloPublic($g, array_values(array_filter([0, 1], fn($s) => in_array($g['seats'][$s], $here, true))));   // the seats played on this phone
    return $view;
}

/** For the admin LIVE panel: which game, who plays, whose turn. */
function tavoloLiveInfo(PDO $db, int $roomId): ?array {
    $g = tavoloLoad($db, $roomId);
    return $g ? array_intersect_key($g, array_flip(['status', 'phase', 'kind', 'seats', 'turn', 'result'])) : null;
}
