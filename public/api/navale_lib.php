<?php
// public/api/navale_lib.php — "Battaglia navale" (battleship), on the shared rooms of spia.php (game "navale").
// One JSON state per room (table navale_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// The players are split in two teams (0 and 1), each with one fleet. In "setup" the server has already placed both fleets at
// random; each team can shuffle, move or turn its ships and then says it is ready. In "play" the teams shoot in turn, one cell at a
// time, the members of a team one after the other; with "again" on, a hit gives another shot. All the ships of a team sunk = it loses.
// A cell is one number, y * size + x. The place of a ship never leaves the server for the other team before it is sunk.

const NAVALE_MIN_PLAYERS = 2;
const NAVALE_FLEET = [8 => [4, 3, 3, 2], 10 => [5, 4, 3, 3, 2]];

function navaleDefaultSettings(): array {
    return ['size' => 8, 'again' => true];
}

function navaleSanitizeSettings(array $in, array $base): array {
    $s = array_merge(navaleDefaultSettings(), array_intersect_key($base, navaleDefaultSettings()));
    if (isset($in['size']) && in_array($in['size'], [8, 10], true)) $s['size'] = $in['size'];
    if (isset($in['again']) && is_bool($in['again'])) $s['again'] = $in['again'];
    return $s;
}

function navaleLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM navale_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function navaleSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO navale_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function navaleEvent(array &$g, array $ev): void {
    $ev['id'] = ++$g['event_seq'];
    $g['events'][] = $ev;
    if (count($g['events']) > 40) $g['events'] = array_slice($g['events'], -40);
}

/** The cells of a ship of length $len from (x, y), to the right or down; null when it leaves the board. */
function navaleCells(int $size, int $len, int $x, int $y, bool $down): ?array {
    if ($x < 0 || $y < 0 || $x + ($down ? 1 : $len) > $size || $y + ($down ? $len : 1) > $size) return null;
    $out = [];
    for ($i = 0; $i < $len; $i++) $out[] = ($y + ($down ? $i : 0)) * $size + $x + ($down ? 0 : $i);
    return $out;
}

/** A whole fleet at random, no two ships on the same cell. */
function navaleRandomFleet(int $size): array {
    while (true) {
        $fleet = [];
        $busy = [];
        foreach (NAVALE_FLEET[$size] as $len) {
            for ($try = 0; $try < 100; $try++) {
                $c = navaleCells($size, $len, random_int(0, $size - 1), random_int(0, $size - 1), random_int(0, 1) === 1);
                if ($c && !array_intersect($c, $busy)) { $fleet[] = $c; array_push($busy, ...$c); break; }
            }
        }
        if (count($fleet) === count(NAVALE_FLEET[$size])) return $fleet;
    }
}

/** The team (0 or 1) of a player of the match who has not left, or null. */
function navaleTeamOf(array $g, int $pid): ?int {
    if (in_array($pid, $g['gone'], true)) return null;
    foreach ([0, 1] as $t) if (in_array($pid, $g['teams'][$t], true)) return $t;
    return null;
}

function navaleMembers(array $g, int $team): array {
    return array_values(array_diff($g['teams'][$team], $g['gone']));
}

/** Whose turn it is to shoot in a team. */
function navaleShooter(array $g, int $team): ?int {
    $m = navaleMembers($g, $team);
    return $m ? $m[$g['shot_no'][$team] % count($m)] : null;
}

/** The ships of $team whose cells have all been hit. */
function navaleSunk(array $g, int $team): array {
    return array_values(array_filter($g['fleets'][$team], fn($ship) => !array_diff($ship, $g['shots'][$team])));
}

function navaleEnd(array &$g, string $reason, ?int $winner = null): void {
    $g['status'] = 'ended';
    $g['phase'] = 'ended';
    $row = function (int $t) use ($g): array {
        $at = $g['shots'][1 - $t];   // what this team shot, on the board of the other one
        return ['team' => $t, 'shots' => count($at), 'hits' => count(array_intersect($at, array_merge(...$g['fleets'][1 - $t]))), 'sunk' => count(navaleSunk($g, 1 - $t))];
    };
    $g['result'] = ['reason' => $reason, 'winner' => $winner, 'rows' => [$row(0), $row(1)]];
    navaleEvent($g, ['t' => 'end']);
}

function navaleShoot(array &$g, int $pid, int $cell): void {
    $team = $g['turn'];
    $foe = 1 - $team;
    $g['shots'][$foe][] = $cell;
    $g['shot_no'][$team]++;
    $ship = null;
    foreach ($g['fleets'][$foe] as $s) if (in_array($cell, $s, true)) $ship = $s;
    $sunk = $ship !== null && !array_diff($ship, $g['shots'][$foe]);
    $g['last'] = ['team' => $team, 'p' => $pid, 'cell' => $cell, 'hit' => $ship !== null, 'sunk' => $sunk ? count($ship) : 0];
    navaleEvent($g, ['t' => $sunk ? 'sunk' : ($ship ? 'hit' : 'miss'), 'p' => $pid, 'cell' => $cell, 'len' => $sunk ? count($ship) : 0]);
    if (count(navaleSunk($g, $foe)) === count($g['fleets'][$foe])) { navaleEnd($g, 'sunk', $team); return; }
    if (!$ship || !$g['rules']['again']) $g['turn'] = $foe;
}

function navaleStart(PDO $db, array $room): ?string {
    $s = navaleSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $order = array_map(fn($p) => (int)$p['id'], spiaPlayers($db, (int)$room['id']));
    if (count($order) < NAVALE_MIN_PLAYERS) return 'need_players_navale';
    $prev = navaleLoad($db, (int)$room['id']);
    $mix = $order;
    shuffle($mix);
    $teams = [[], []];
    foreach ($mix as $i => $p) $teams[$i % 2][] = $p;
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1,
        'status' => 'play', 'phase' => 'setup', 'rules' => $s, 'order' => $order, 'gone' => [], 'teams' => $teams,
        'fleets' => [navaleRandomFleet($s['size']), navaleRandomFleet($s['size'])], 'ready' => [false, false],
        'shots' => [[], []], 'shot_no' => [0, 0], 'turn' => random_int(0, 1), 'last' => null,
        'events' => [], 'event_seq' => (int)($prev['event_seq'] ?? 0), 'result' => null,
    ];
    navaleEvent($g, ['t' => 'start']);
    navaleSave($db, (int)$room['id'], $g);
    return null;
}

/** Someone leaves: the rest of the team goes on; a team with nobody left ends the match without a winner. */
function navalePlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || navaleTeamOf($g, $pid) === null) return;
    $g['gone'][] = $pid;
    navaleEvent($g, ['t' => 'left', 'p' => $pid]);
    if (!navaleMembers($g, 0) || !navaleMembers($g, 1)) navaleEnd($g, 'too_few');
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function navaleHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = navaleLoad($db, (int)$room['id']);
    $playing = $g && $g['status'] === 'play';

    if (in_array($action, ['shuffle', 'place', 'ready', 'shoot'], true)) {
        if (!$playing || $g['phase'] !== ($action === 'shoot' ? 'play' : 'setup')) return 'not_now';
        $pid = (int)($in['player_id'] ?? 0);
        $st = $db->prepare('SELECT 1 FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
        $st->execute([':id' => $pid, ':d' => $device['id']]);
        if (!$st->fetchColumn()) return 'not_your_player';
        $team = navaleTeamOf($g, $pid);
        if ($team === null) return 'you_are_out';
    }

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = navaleSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return navaleStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            navaleEnd($g, 'host_ended');
            break;
        case 'shuffle':
            if ($g['ready'][$team]) return 'fleet_ready';
            $g['fleets'][$team] = navaleRandomFleet($g['rules']['size']);
            break;
        case 'place':
            if ($g['ready'][$team]) return 'fleet_ready';
            $i = $in['ship'] ?? null;
            if (!is_int($i) || !isset($g['fleets'][$team][$i]) || !is_int($in['x'] ?? null) || !is_int($in['y'] ?? null)) return 'bad_place';
            $cells = navaleCells($g['rules']['size'], count($g['fleets'][$team][$i]), $in['x'], $in['y'], !empty($in['down']));
            $others = $g['fleets'][$team];
            unset($others[$i]);
            if (!$cells || array_intersect($cells, array_merge(...$others))) return 'bad_place';
            $g['fleets'][$team][$i] = $cells;
            break;
        case 'ready':
            $g['ready'][$team] = true;
            if ($g['ready'][0] && $g['ready'][1]) {
                $g['phase'] = 'play';
                navaleEvent($g, ['t' => 'battle', 'p' => navaleShooter($g, $g['turn'])]);
            }
            break;
        case 'shoot':
            if ($team !== $g['turn'] || $pid !== navaleShooter($g, $team)) return 'not_your_turn';
            $cell = $in['cell'] ?? null;
            if (!is_int($cell) || $cell < 0 || $cell >= $g['rules']['size'] ** 2 || in_array($cell, $g['shots'][1 - $team], true)) return 'bad_cell';
            navaleShoot($g, $pid, $cell);
            break;
        default:
            return null;
    }
    navaleSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: both boards with the shots and the sunk ships, and the whole fleet only of the teams it plays for. */
function navaleView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'navale';
    $view['settings'] = navaleSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $view['navale'] = null;
    $g = navaleLoad($db, (int)$room['id']);
    if (!$g) return $view;
    $me = [];
    foreach ($view['players'] as $p) {
        $team = $p['device_id'] === (int)$device['id'] ? navaleTeamOf($g, (int)$p['id']) : null;
        if ($team !== null) $me[] = ['player_id' => (int)$p['id'], 'team' => $team];
    }
    $boards = [];
    foreach ([0, 1] as $t) {
        $open = $g['phase'] === 'ended' || in_array($t, array_column($me, 'team'), true);
        $boards[] = [
            'shots' => $g['shots'][$t], 'hits' => array_values(array_intersect($g['shots'][$t], array_merge(...$g['fleets'][$t]))),
            'sunk' => navaleSunk($g, $t), 'fleet' => $open ? $g['fleets'][$t] : null,
        ];
    }
    $view['navale'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'rules' => $g['rules'], 'lengths' => NAVALE_FLEET[$g['rules']['size']],
        'teams' => [navaleMembers($g, 0), navaleMembers($g, 1)], 'ready' => $g['ready'], 'boards' => $boards,
        'turn' => $g['phase'] === 'play' ? $g['turn'] : null, 'shooter' => $g['phase'] === 'play' ? navaleShooter($g, $g['turn']) : null,
        'last' => $g['last'], 'events' => $g['events'], 'result' => $g['result'], 'me' => $me,
    ];
    return $view;
}

/** For the admin LIVE panel: who is in which team and how many ships each one still has. */
function navaleLiveInfo(PDO $db, int $roomId): ?array {
    $g = navaleLoad($db, $roomId);
    if (!$g) return null;
    $left = fn(int $t) => count($g['fleets'][$t]) - count(navaleSunk($g, $t));
    return ['status' => $g['status'], 'phase' => $g['phase'], 'teams' => $g['teams'], 'left' => [$left(0), $left(1)],
            'shots' => [count($g['shots'][1]), count($g['shots'][0])], 'shooter' => $g['phase'] === 'play' ? navaleShooter($g, $g['turn']) : null];
}
