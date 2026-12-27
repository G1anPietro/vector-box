<?php
// public/api/catena_lib.php — Wikisprint (pages/catena.html) with friends, on the shared rooms of spia.php (game "catena").
// One JSON state per room (table catena_games, migration V77), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Every round all the players race on the same challenge (start article -> target) of public/js/catena-sfide.js, each on
// their own device, browsing the offline Wikipedia in the page. Each page they open is reported with "move" (the SERVER
// counts the clicks and keeps the current article, shown live to the others); the move that reaches the target is the
// finish: the server checks it is the target of the round and that the time is plausible, and the FIRST valid finish wins
// the round (points like the solo game). Whether a page really links the next one is not checked here (it would mean
// fetching Wikipedia pages on the server). Each player can sabotage another once per round (Babel = scrambled letters,
// Censor = blacked-out links, 7 seconds). After the chosen number of rounds the most points win.

const CATENA_MIN_PLAYERS = 2;
const CATENA_MAX_PLAYERS = 8;
const CATENA_ROUNDS = [3, 5, 8, 10];
const CATENA_TIMES = [60, 90, 120, 180, 300];
const CATENA_LENGTHS = [0, 2, 3, 4];      // clicks of the known path: 0 = any, 4 = four or more
const CATENA_REVEAL_SECONDS = 8;
const CATENA_SABOTAGE_SECONDS = 7;
const CATENA_MIN_MOVE_GAP = 0.4;        // seconds between two pages of the same player: faster is a script
const CATENA_MIN_SECONDS_PER_CLICK = 1.5;
const CATENA_MIN_FINISH = 3.0;          // seconds from the start of the round

function catenaDefaultSettings(): array {
    return ['rounds' => 5, 'time' => 120, 'sabotage' => true, 'rainbow' => 1, 'len' => 0];
}

function catenaSanitizeSettings(array $in, array $base): array {
    $s = array_merge(catenaDefaultSettings(), array_intersect_key($base, catenaDefaultSettings()));
    if (isset($in['rounds']) && in_array($in['rounds'], CATENA_ROUNDS, true)) $s['rounds'] = $in['rounds'];
    if (isset($in['time']) && in_array($in['time'], CATENA_TIMES, true)) $s['time'] = $in['time'];
    if (isset($in['len']) && in_array($in['len'], CATENA_LENGTHS, true)) $s['len'] = $in['len'];
    if (is_bool($in['sabotage'] ?? null)) $s['sabotage'] = $in['sabotage'];
    if (is_int($in['rainbow'] ?? null)) $s['rainbow'] = max(0, min(3, $in['rainbow']));
    return $s;
}

/** The challenges, read from the generated JS file the page loads (one list for both sides). Each: [[title, via], ...]. */
function catenaBank(): array {
    static $bank = null;
    if ($bank === null) {
        $js = (string)@file_get_contents(dirname(__DIR__) . '/js/catena-sfide.js');
        $bank = preg_match('/const SFIDE = (\[.*\]);/', $js, $m) ? (json_decode($m[1], true) ?: []) : [];
    }
    return $bank;
}

/** The indexes of the challenges with a known path of that many clicks. Same rule as ofLength() in js/catena.js. */
function catenaOfLength(int $len): array {
    return array_keys(array_filter(catenaBank(), fn($c) => !$len || ($len === 4 ? count($c) > 4 : count($c) === $len + 1)));
}

/** Same formula as points() in js/catena.js: 1000 for the known path, -150 per extra click (at least 100), +5 per second left. */
function catenaPoints(int $clicks, int $best, float $secondsLeft): int {
    return max(100, 1000 - 150 * max(0, $clicks - $best)) + 5 * max(0, (int)floor($secondsLeft));
}

/** A plausible article title as the page reports it (underscores, no spaces, no markup). */
function catenaCleanTitle($t): ?string {
    return is_string($t) && preg_match('/^[^\x00-\x20<>"#?\x7f]{1,255}$/u', $t) ? $t : null;
}

function catenaLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM catena_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function catenaSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO catena_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function catenaEvent(array &$g, array $ev): void {
    $ev['id'] = ++$g['event_seq'];
    $ev['round'] = $g['round'];
    $g['events'][] = $ev;
    if (count($g['events']) > 40) $g['events'] = array_slice($g['events'], -40);
}

function catenaAlive(array $g): array {
    return array_values(array_filter($g['order'], fn($p) => !in_array($p, $g['gone'], true)));
}

/** The challenge of the current round: start, target, clicks of the known path. */
function catenaChallenge(array $g): array {
    $c = catenaBank()[$g['seq'][$g['round'] - 1]];
    return ['ci' => $g['seq'][$g['round'] - 1], 'start' => $c[0][0], 'target' => $c[count($c) - 1][0], 'best' => count($c) - 1];
}

function catenaStartRound(array &$g, float $now): void {
    $c = catenaChallenge($g);
    $g['phase'] = 'race';
    $g['started'] = $now;
    $g['deadline'] = $now + $g['rules']['time'];
    $g['prog'] = [];
    foreach ($g['order'] as $p) $g['prog'][(string)$p] = ['at' => $c['start'], 'clicks' => 0, 'last' => 0.0, 'done' => null];
    $g['winner'] = null;
    $g['sab_used'] = [];
    $g['sabs'] = [];
    $g['next_at'] = null;
    catenaEvent($g, ['t' => 'round', 'n' => $g['round']]);
}

function catenaEnd(array &$g, string $reason): void {
    $g['status'] = 'ended';
    $g['phase'] = 'ended';
    $here = array_diff($g['order'], $g['gone']);   // who left does not win
    $top = max([0, ...array_map(fn($p) => $g['points'][(string)$p] ?? 0, $here)]);
    $winners = $top > 0 ? array_values(array_filter($here, fn($p) => ($g['points'][(string)$p] ?? 0) === $top)) : [];
    $g['result'] = ['winners' => $winners, 'reason' => $reason, 'points' => $g['points']];
    catenaEvent($g, ['t' => 'end', 'why' => $reason]);
}

function catenaReveal(array &$g, float $now): void {
    $g['phase'] = 'reveal';
    $g['next_at'] = $now + CATENA_REVEAL_SECONDS;
}

function catenaAdvance(array &$g, float $now): void {
    if ($g['round'] >= count($g['seq'])) { catenaEnd($g, 'rounds_done'); return; }
    if (!catenaAlive($g)) { catenaEnd($g, 'all_out'); return; }
    $g['round']++;
    catenaStartRound($g, $now);
}

/** Advances the clock-driven parts. Returns true when the state changed (the caller saves it). */
function catenaTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play') return false;
    $now = $now ?? microtime(true);
    if ($g['phase'] === 'race' && $now >= $g['deadline']) { catenaReveal($g, $now); return true; }
    if ($g['phase'] === 'reveal' && $now >= $g['next_at']) { catenaAdvance($g, $now); return true; }
    return false;
}

function catenaStart(PDO $db, array $room): ?string {
    $s = catenaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) < CATENA_MIN_PLAYERS) return 'need_players_catena';
    if (count($players) > CATENA_MAX_PLAYERS) return 'room_full';
    $bank = catenaOfLength($s['len']);
    if (count($bank) < $s['rounds']) return 'no_questions';
    $order = array_map(fn($p) => (int)$p['id'], $players);
    $prev = catenaLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'phase' => 'race', 'rules' => $s,
        'order' => $order, 'gone' => [], 'round' => 1,
        'seq' => array_slice(spiaShuffle($bank), 0, $s['rounds']),
        'points' => array_fill_keys(array_map('strval', $order), 0),
        'events' => [], 'event_seq' => (int)($prev['event_seq'] ?? 0), 'result' => null,
    ];
    catenaEvent($g, ['t' => 'start']);
    catenaStartRound($g, microtime(true));
    catenaSave($db, (int)$room['id'], $g);
    return null;
}

function catenaPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, $g['order'], true) || in_array($pid, $g['gone'], true)) return;
    $g['gone'][] = $pid;
    catenaEvent($g, ['t' => 'left', 'p' => $pid]);
    if (!catenaAlive($g)) catenaEnd($g, 'all_out');
}

/** Room actions for Wikisprint. Returns true (handled), null (not a Wikisprint action) or an error code. */
function catenaHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action, ?float $now = null) {
    $now = $now ?? microtime(true);
    $g = catenaLoad($db, (int)$room['id']);
    if ($g && catenaTick($g, $now)) catenaSave($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';
    $own = function ($pid) use ($db, $device): ?int {
        $st = $db->prepare('SELECT id FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
        $st->execute([':id' => (int)$pid, ':d' => $device['id']]);
        $id = $st->fetchColumn();
        return $id === false ? null : (int)$id;
    };
    $racer = function () use (&$g, $in, $own, $playing) {
        if (!$playing || $g['phase'] !== 'race') return 'not_now';
        $pid = $own($in['player_id'] ?? 0);
        if ($pid === null) return 'not_your_player';
        if (!in_array($pid, catenaAlive($g), true)) return 'you_are_out';
        return $pid;
    };

    switch ($action) {
        case 'player_add':   // at most 8 racers: then the shared code adds the player
            if (count(spiaPlayers($db, (int)$room['id'])) >= CATENA_MAX_PLAYERS) return 'room_full';
            return null;
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = catenaSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return catenaStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            catenaEnd($g, 'host_ended');
            break;
        case 'next':
            if (!$isHost) return 'host_only';
            if (!$playing || $g['phase'] !== 'reveal') return 'not_now';
            catenaAdvance($g, $now);
            break;
        case 'move':
            $pid = $racer();
            if (is_string($pid)) return $pid;
            $title = catenaCleanTitle($in['title'] ?? null);
            if ($title === null) return 'bad_title';
            $p = &$g['prog'][(string)$pid];
            if ($p['done'] !== null) return 'already_done';
            if ($now - $p['last'] < CATENA_MIN_MOVE_GAP) return 'too_fast';
            $c = catenaChallenge($g);
            $clicks = $p['clicks'] + 1;
            $elapsed = $now - $g['started'];
            if ($title === $c['target']) {
                // the finish: the target of THIS round, never sooner than a human could click there
                if ($elapsed < CATENA_MIN_FINISH || $elapsed < CATENA_MIN_SECONDS_PER_CLICK * $clicks) return 'too_fast';
                $p['done'] = (int)round($elapsed * 1000);
            }
            $p['clicks'] = $clicks;
            $p['at'] = $title;
            $p['last'] = $now;
            if ($p['done'] !== null && $g['winner'] === null) {
                $g['winner'] = $pid;
                $pts = catenaPoints($clicks, $c['best'], $g['deadline'] - $now);
                $g['points'][(string)$pid] = ($g['points'][(string)$pid] ?? 0) + $pts;
                catenaEvent($g, ['t' => 'win', 'p' => $pid, 'clicks' => $clicks, 'pts' => $pts]);
                catenaReveal($g, $now);
            }
            unset($p);
            break;
        case 'sabotage':
            $pid = $racer();
            if (is_string($pid)) return $pid;
            if (empty($g['rules']['sabotage'])) return 'no_sabotage';
            if (in_array($pid, $g['sab_used'], true)) return 'sabotage_used';
            $to = (int)($in['target'] ?? 0);
            $kind = $in['kind'] ?? '';
            if ($to === $pid || !in_array($to, catenaAlive($g), true) || !in_array($kind, ['babel', 'censor'], true)) return 'bad_target';
            $g['sab_used'][] = $pid;
            $g['sabs'][] = ['from' => $pid, 'to' => $to, 'kind' => $kind, 'until' => $now + CATENA_SABOTAGE_SECONDS];
            catenaEvent($g, ['t' => 'sab', 'p' => $pid, 'to' => $to, 'kind' => $kind]);
            break;
        default:
            return null;
    }
    catenaSave($db, (int)$room['id'], $g);
    return true;
}

/** What one device may see: everybody's article and clicks (that is the game), the sabotages aimed at its own players. */
function catenaView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'catena';
    $view['settings'] = catenaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = catenaLoad($db, (int)$room['id']);
    $view['catena'] = null;
    if (!$g) return $view;
    $now = microtime(true);
    $mine = array_values(array_intersect(array_map(fn($p) => (int)$p['id'], array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id'])), $g['order']));
    $c = $g['status'] === 'play' ? catenaChallenge($g) : null;
    $prog = [];
    foreach ($g['prog'] ?? [] as $k => $p) $prog[$k] = ['at' => $p['at'], 'clicks' => $p['clicks'], 'done' => $p['done']];
    $onMe = [];
    foreach ($g['sabs'] ?? [] as $s) {
        if (in_array($s['to'], $mine, true) && $s['until'] > $now) $onMe[] = ['to' => $s['to'], 'from' => $s['from'], 'kind' => $s['kind'], 'left' => round($s['until'] - $now, 1)];
    }
    $view['catena'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'total' => count($g['seq']),
        'rules' => $g['rules'], 'order' => $g['order'], 'alive' => catenaAlive($g), 'points' => $g['points'],
        'challenge' => $c, 'prog' => $prog, 'winner' => $g['winner'] ?? null,
        'left' => $g['phase'] === 'race' ? max(0, round($g['deadline'] - $now, 1)) : 0,
        'next_left' => $g['phase'] === 'reveal' ? max(0, round($g['next_at'] - $now, 1)) : null,
        'sab_used' => $g['sab_used'] ?? [], 'sab_on_me' => $onMe, 'me' => $mine,
        'events' => $g['events'], 'result' => $g['result'],
    ];
    return $view;
}
