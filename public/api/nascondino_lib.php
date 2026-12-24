<?php
// public/api/nascondino_lib.php — "Nascondino in città" (Hide and seek with GPS), on the shared rooms of spia.php (game "nascondino").
// One JSON state per room (table nascondino_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// The hiders hide inside a circle on the map; the seekers ask for hints and the SERVER answers them from the phones' positions: radar (within X
// metres of me?), compass (north or south, east or west of me?), thermometer (I walked: closer or farther?) and a question the hider answers in words.
// A hider is found when a seeker types the 4 digits of the hider's phone (or the hider says so).
// SECRET: where a hider is never goes to anybody else's phone while the match runs, with one exception that the rules say aloud: a hider who leaves
// the area (or moves, when moving is not allowed) is shown for as long as it lasts. Where the seekers are never goes to a hider: only "how near".
// PRIVACY: only the LAST position of each phone is kept, never a track. At the end the hiding places are shown for ten minutes, then
// nascondinoWipe() removes every position; a match nobody came back to is wiped an hour after its last sign of life.

const NASCONDINO_MIN_PLAYERS = 2;
const NASCONDINO_MAX_PLAYERS = 20;
const NASCONDINO_RADIUS = [200, 400, 800, 1500, 3000];
const NASCONDINO_RADAR = [200 => [25, 50, 100], 400 => [50, 100, 200], 800 => [100, 200, 400], 1500 => [200, 400, 750], 3000 => [400, 800, 1500]];
const NASCONDINO_WALK = [200 => 40, 400 => 60, 800 => 100, 1500 => 200, 3000 => 400];   // metres to walk for a thermometer
const NASCONDINO_BANDS = [50, 100, 200, 500];   // how near the nearest seeker is, as a hider sees it: 0 = under 50 m ... 4 = farther than 500
const NASCONDINO_QUESTIONS = 20;                // hs_q0 ... in js/nascondino/texts.js
const NASCONDINO_ANSWER_SECONDS = 150;
const NASCONDINO_FRESH = 60;                    // seconds: an older position is not "where I am now"
const NASCONDINO_STILL = 50;                    // metres a hider may drift when moving is not allowed (a GPS under a roof does)
const NASCONDINO_GOOD = 60;                     // metres: a position less precise than this does not say where somebody is hidden
const NASCONDINO_ROUGH = 200;                   // worse than this, the place a hider is taken to be in may still get better once
const NASCONDINO_TRIES = 5;                     // wrong codes a minute
const NASCONDINO_TEAM_TRIES = 15;               // of the whole team: twenty phones could try thousands of the 10,000 codes
const NASCONDINO_WALK_LOST = 300;               // seconds: the walk of a phone that went silent is dropped
const NASCONDINO_SHOW_SECONDS = 600;            // the hiding places stay on the map this long after the end
const NASCONDINO_STALE_SECONDS = 3600;

function nascondinoDefaultSettings(): array {
    return ['lat' => null, 'lng' => null, 'radius' => 400, 'hide' => 5, 'seek' => 30, 'hiders' => 'one', 'wait' => 120, 'move' => false];
}

/** [lat, lng] rounded to about a metre, or null when it is not a place (the poles, where the map ends, are not either). */
function nascondinoPlace($lat, $lng): ?array {
    if (!(is_int($lat) || is_float($lat)) || !(is_int($lng) || is_float($lng)) || abs($lat) > 84 || abs($lng) > 180) return null;
    return [round($lat, 5), round($lng, 5)];
}

function nascondinoSanitizeSettings(array $in, array $base): array {
    $s = array_merge(nascondinoDefaultSettings(), array_intersect_key($base, nascondinoDefaultSettings()));
    $ok = ['radius' => NASCONDINO_RADIUS, 'hide' => [2, 5, 10, 15], 'seek' => [15, 30, 45, 60], 'hiders' => ['one', 'half', 'most'], 'wait' => [60, 120, 240], 'move' => [true, false]];
    foreach ($ok as $k => $values) if (in_array($in[$k] ?? null, $values, true)) $s[$k] = $in[$k];
    $place = nascondinoPlace($in['lat'] ?? null, $in['lng'] ?? null);
    if ($place) [$s['lat'], $s['lng']] = $place;
    return $s;
}

function nascondinoLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM nascondino_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function nascondinoSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO nascondino_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

/** Metres between two places: the earth is flat enough for a few kilometres. */
function nascondinoDistance(array $a, array $b): float {
    $dLng = fmod($b[1] - $a[1] + 540, 360) - 180;
    return 6371000 * hypot(deg2rad($b[0] - $a[0]), deg2rad($dLng) * cos(deg2rad(($a[0] + $b[0]) / 2)));
}

/** A place $north and $east metres away. */
function nascondinoShift(array $a, float $north, float $east): array {
    return [round($a[0] + rad2deg($north / 6371000), 5), round($a[1] + rad2deg($east / 6371000 / cos(deg2rad($a[0]))), 5)];
}

function nascondinoActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}
/** The players still here with this role: 'h' hides, 's' seeks. */
function nascondinoRole(array $g, string $role): array {
    return array_values(array_filter(nascondinoActive($g), fn($p) => $g['roles'][(string)$p] === $role));
}
/** The hiders nobody has found yet. */
function nascondinoLoose(array $g): array {
    return array_values(array_diff(nascondinoRole($g, 'h'), array_column($g['found'], 'p')));
}

/** Keeps where a phone is, instead of where it was before. False = not a position. */
function nascondinoPut(array &$g, int $pid, array $in): bool {
    $place = nascondinoPlace($in['lat'] ?? null, $in['lng'] ?? null);
    if (!$place) return false;
    $acc = is_numeric($in['acc'] ?? null) ? min(5000, max(0, (int)round((float)$in['acc']))) : 100;
    $g['pos'][(string)$pid] = [$place[0], $place[1], $acc, time()];
    if ($g['phase'] === 'seek' && $g['roles'][(string)$pid] === 'h') nascondinoSpot($g, $pid);
    return true;
}

/**
 * Keeps where a hider is as the hiding place: the first position, whatever it is worth, then a better one at most twice (rough, good). Never freely:
 * a phone that lies about its precision could move on paper and work out from "how near" where the seekers are.
 */
function nascondinoSpot(array &$g, int $pid): void {
    $worth = fn(array $at) => $at[2] <= NASCONDINO_GOOD ? 2 : ($at[2] <= NASCONDINO_ROUGH ? 1 : 0);
    $at = $g['pos'][(string)$pid];
    $old = $g['spot'][(string)$pid] ?? null;
    if (!$old || $worth($at) > $worth($old)) $g['spot'][(string)$pid] = $at;
}

/** The hiding place when it is known well enough to be shown or to say that somebody left it. */
function nascondinoGoodSpot(array $g, int $pid): ?array {
    $spot = $g['spot'][(string)$pid] ?? null;
    return $spot && $spot[2] <= NASCONDINO_GOOD ? $spot : null;
}

/** 'out' = outside the area, 'moved' = left the hiding place when that is not allowed, null = all right. The GPS gets the benefit of the doubt. */
function nascondinoStray(array $g, int $pid): ?string {
    $at = $g['pos'][(string)$pid] ?? null;
    if (!$at || $at[2] > NASCONDINO_GOOD) return null;
    if (nascondinoDistance($at, [$g['rules']['lat'], $g['rules']['lng']]) - $at[2] > $g['rules']['radius']) return 'out';
    $spot = nascondinoGoodSpot($g, $pid);
    return $spot && $g['phase'] === 'seek' && !$g['rules']['move'] && nascondinoDistance($at, $spot) - $at[2] - $spot[2] > NASCONDINO_STILL ? 'moved' : null;
}

/** The seekers go. Where each hider is now is the hiding place; without a recent position it is the first one that arrives (nascondinoSpot). */
function nascondinoSeek(array &$g): void {
    $g['phase'] = 'seek';
    $g['seek_from'] = time();
    $g['ends_at'] = microtime(true) + $g['rules']['seek'] * 60;
    $g['next_at'] = microtime(true) + min(60, $g['rules']['wait']);
    foreach (nascondinoRole($g, 'h') as $p) {
        $at = $g['pos'][(string)$p] ?? null;
        if ($at && time() - $at[3] <= NASCONDINO_FRESH) nascondinoSpot($g, $p);
    }
}

function nascondinoEnd(array &$g, string $reason): void {
    $g['status'] = $g['phase'] = 'ended';
    $loose = nascondinoLoose($g);
    $time = array_column($g['found'], 't', 'p');
    $where = array_column($g['found'], 'at', 'p');
    $rows = $spots = [];
    foreach (nascondinoRole($g, 'h') as $p) {
        $rows[] = ['p' => $p, 't' => $time[$p] ?? null];
        $at = $where[$p] ?? $g['pos'][(string)$p] ?? null;
        if ($at) $spots[] = ['p' => $p, 'lat' => $at[0], 'lng' => $at[1]];
    }
    usort($rows, fn($a, $b) => ($b['t'] ?? PHP_INT_MAX) <=> ($a['t'] ?? PHP_INT_MAX));
    $g['result'] = ['reason' => $reason, 'rows' => $rows, 'winners' => $reason === 'found' ? nascondinoRole($g, 's') : ($reason === 'time' ? $loose : [])];
    $g['spots'] = $spots;
    $g['wipe_at'] = microtime(true) + NASCONDINO_SHOW_SECONDS;
    $g['pos'] = $g['spot'] = $g['codes'] = [];
    $g['walk'] = $g['question'] = null;
    foreach ($g['clues'] as $i => $c) $g['clues'][$i] = nascondinoPublicClue($c);
    foreach ($g['found'] as $i => $f) unset($g['found'][$i]['at']);
}

/** Takes every place out of a match that is over. */
function nascondinoForget(array &$g): void {
    $g['spots'] = null;
    $g['pos'] = $g['spot'] = [];
    $g['rules']['lat'] = $g['rules']['lng'] = $g['wipe_at'] = null;
}

/** Matches nobody came back to: ended without the ten minutes passing under anybody's eyes, or left in the middle. Called by the worker and by a new room. */
function nascondinoWipe(PDO $db, ?int $now = null): int {
    $now ??= time();
    $old = $now - NASCONDINO_STALE_SECONDS;
    $st = $db->prepare("SELECT room_id, state FROM nascondino_games WHERE (updated_at < :t OR json_extract(state, '$.wipe_at') < CAST(:now AS INTEGER)) AND json_extract(state, '$.rules.lat') IS NOT NULL");
    $st->execute([':t' => $old, ':now' => $now]);
    $rows = $st->fetchAll();
    foreach ($rows as $row) {
        $g = json_decode($row['state'], true);
        if ($g['status'] === 'play') nascondinoEnd($g, 'host_ended');
        nascondinoForget($g);
        $db->prepare('UPDATE nascondino_games SET state = :s WHERE room_id = :r')->execute([':s' => json_encode($g), ':r' => $row['room_id']]);
    }
    // the centre of the area may be somebody's home: it goes when nobody has used the room for an hour, with or without a match
    $set = $db->prepare("UPDATE spia_rooms SET settings = json_remove(settings, '$.lat', '$.lng') WHERE game = 'nascondino' AND updated_at < :t
                         AND json_extract(settings, '$.lat') IS NOT NULL AND id NOT IN (SELECT room_id FROM nascondino_games WHERE updated_at >= :t2)");
    $set->execute([':t' => $old, ':t2' => $old]);
    return count($rows);
}

/** Advances what the clock closes. Returns true when the state changed. */
function nascondinoTick(array &$g, ?float $now = null): bool {
    $now = $now ?? microtime(true);
    if ($g['status'] === 'ended') {
        if ($g['wipe_at'] === null || $now < $g['wipe_at']) return false;
        nascondinoForget($g);
        return true;
    }
    if ($g['phase'] === 'hide') {
        if (array_diff(nascondinoRole($g, 'h'), $g['ready']) && $now < $g['ends_at']) return false;
        nascondinoSeek($g);
        return true;
    }
    if (!nascondinoLoose($g)) { nascondinoEnd($g, 'found'); return true; }
    if ($now >= $g['ends_at']) { nascondinoEnd($g, 'time'); return true; }
    if ($g['walk'] && time() - ($g['pos'][(string)$g['walk']['by']][3] ?? 0) > NASCONDINO_WALK_LOST) { $g['walk'] = null; return true; }
    if ($g['question'] && $now >= $g['question']['until_at']) {   // no answer: a circle with the hider somewhere inside it
        $q = $g['question'];
        $g['question'] = null;
        $at = $g['pos'][(string)$q['target']] ?? null;
        $r = intdiv($g['rules']['radius'], 4);
        // always moved in the same way for the same hider: the middle of many circles must not be the hiding place
        [$turn, $far] = $g['fog'][(string)$q['target']] ??= [random_int(0, 359), $r * 0.8 * sqrt(random_int(0, 1000) / 1000)];
        nascondinoClue($g, ['kind' => 'ask', 'by' => $q['by'], 'target' => $q['target'], 'q' => $q['q'], 'ans' => 'late'] + ($at ? ['r' => $r, 'c' => nascondinoShift($at, $far * cos(deg2rad($turn)), $far * sin(deg2rad($turn)))] : []));
        return true;
    }
    return false;
}

function nascondinoClue(array &$g, array $clue): void {
    $g['clues'][] = ['id' => ++$g['clue_no'], 'at' => time() - $g['seek_from']] + $clue;
    $g['clues'] = array_slice($g['clues'], -100);
}
/** What everybody may read of a hint: the answer, not where it was asked. */
function nascondinoPublicClue(array $c): array {
    return array_intersect_key($c, ['id' => 1, 'at' => 1, 'kind' => 1, 'by' => 1, 'target' => 1, 'r' => 1, 'q' => 1, 'ans' => 1, 'text' => 1]);
}

function nascondinoFound(array &$g, int $pid, ?int $by): void {
    $g['found'][] = ['p' => $pid, 't' => time() - $g['seek_from'], 'by' => $by, 'at' => $g['pos'][(string)$pid] ?? $g['spot'][(string)$pid] ?? null];
    nascondinoRelease($g, $pid);
}
/** This player is no longer hidden: their position goes, and what was being asked about them too. */
function nascondinoRelease(array &$g, int $pid): void {
    unset($g['pos'][(string)$pid], $g['spot'][(string)$pid]);
    foreach (['walk', 'question'] as $k) if ($g[$k] && ($g[$k]['target'] === $pid || ($k === 'walk' && $g[$k]['by'] === $pid))) $g[$k] = null;
}

function nascondinoStart(PDO $db, array $room): ?string {
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) < NASCONDINO_MIN_PLAYERS) return 'need_players_nascondino';
    if (count($players) > NASCONDINO_MAX_PLAYERS) return 'too_many_nascondino';
    if (count(array_unique(array_column($players, 'device_id'))) < count($players)) return 'one_phone_each';
    $s = nascondinoSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    if ($s['lat'] === null) return 'no_area';
    $order = array_map(fn($p) => (int)$p['id'], $players);
    $n = count($order);
    $prev = nascondinoLoad($db, (int)$room['id']);
    $hid = [];
    foreach ($order as $p) $hid[(string)$p] = (int)($prev['hid'][(string)$p] ?? 0);
    $line = spiaShuffle($order);
    usort($line, fn($a, $b) => $hid[(string)$a] <=> $hid[(string)$b]);   // who has hidden the least goes first; the shuffle decides among equals
    $hiders = array_slice($line, 0, ['one' => 1, 'half' => max(1, intdiv($n, 2)), 'most' => $n - 1][$s['hiders']]);
    $roles = $codes = [];
    foreach ($order as $p) $roles[(string)$p] = in_array($p, $hiders, true) ? 'h' : 's';
    foreach ($hiders as $p) {
        $hid[(string)$p]++;
        do { $code = sprintf('%04d', random_int(0, 9999)); } while (in_array($code, $codes, true));
        $codes[(string)$p] = $code;
    }
    nascondinoSave($db, (int)$room['id'], [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'phase' => 'hide', 'rules' => $s, 'order' => $order, 'gone' => [], 'roles' => $roles, 'hid' => $hid,
        'codes' => $codes, 'tries' => [], 'ready' => [], 'pos' => [], 'spot' => [], 'found' => [], 'clues' => [], 'clue_no' => 0, 'walk' => null, 'question' => null,
        'seek_from' => null, 'ends_at' => microtime(true) + $s['hide'] * 60, 'next_at' => null, 'spots' => null, 'wipe_at' => null, 'result' => null,
    ]);
    return null;
}

function nascondinoPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, nascondinoActive($g), true)) return;
    $g['gone'][] = $pid;
    nascondinoRelease($g, $pid);
    if (!nascondinoRole($g, 's') || !nascondinoRole($g, 'h')) { nascondinoEnd($g, 'too_few'); return; }
    nascondinoTick($g);
}

/** A hint asked by a seeker about one hider. Returns an error code or null. */
function nascondinoAsk(array &$g, int $me, array $in): ?string {
    if (microtime(true) < $g['next_at']) return 'too_soon';
    $target = (int)($in['target'] ?? 0);
    if (!in_array($target, nascondinoLoose($g), true)) return 'bad_target';
    $here = $g['pos'][(string)$me] ?? null;
    if (!$here || time() - $here[3] > NASCONDINO_FRESH) return 'no_gps';
    $there = $g['pos'][(string)$target] ?? null;
    if (!$there && ($in['kind'] ?? '') !== 'ask') return 'no_signal';
    $here = [$here[0], $here[1]];
    $clue = ['by' => $me, 'target' => $target];
    // shortcut: the answer comes from the hider's last position, even an old one (a locked phone sends nothing); show its age if players are misled
    switch ($in['kind'] ?? '') {
        case 'radar':
            $r = $in['r'] ?? null;
            if (!in_array($r, NASCONDINO_RADAR[$g['rules']['radius']], true)) return 'bad_target';
            nascondinoClue($g, ['kind' => 'radar'] + $clue + ['r' => $r, 'c' => $here, 'ans' => nascondinoDistance($here, $there) <= $r ? 'yes' : 'no']);
            break;
        case 'compass':
            if (!in_array($in['axis'] ?? null, ['ns', 'ew'], true)) return 'bad_target';
            $ans = $in['axis'] === 'ns' ? ($there[0] >= $here[0] ? 'n' : 's') : ($there[1] >= $here[1] ? 'e' : 'w');
            nascondinoClue($g, ['kind' => 'compass'] + $clue + ['c' => $here, 'ans' => $ans]);
            break;
        case 'walk':
            if ($g['walk']) return 'walk_open';
            $g['walk'] = $clue + ['a' => $here];
            break;
        case 'ask':
            if ($g['question']) return 'wait_answer';
            $g['question'] = $clue + ['q' => random_int(0, NASCONDINO_QUESTIONS - 1), 'until_at' => microtime(true) + NASCONDINO_ANSWER_SECONDS];
            break;
        default:
            return 'bad_target';
    }
    $g['next_at'] = microtime(true) + $g['rules']['wait'];
    return null;
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function nascondinoHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = nascondinoLoad($db, (int)$room['id']);
    $mine = array_map(fn($p) => (int)$p['id'], array_filter(spiaPlayers($db, (int)$room['id']), fn($p) => (int)$p['device_id'] === (int)$device['id']));
    if ($action === 'pos') {   // every few seconds from every phone: no clock and no new state for anybody (spia.php answers with two words)
        if (!$g || $g['status'] !== 'play') return 'not_now';
        $me = array_values(array_intersect($mine, nascondinoRole($g, 's'), nascondinoActive($g))) ?: array_values(array_intersect($mine, nascondinoLoose($g)));
        if (!$me) return 'you_are_out';
        if (!nascondinoPut($g, $me[0], $in)) return 'no_gps';
        nascondinoSave($db, (int)$room['id'], $g);
        return true;
    }
    if ($g && nascondinoTick($g)) nascondinoSave($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';

    switch ($action) {
        case 'take':   // the players of a sleeping phone: with a hider come the code and the hiding place (the host can remove them instead)
            return $playing ? 'not_now' : null;
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = nascondinoSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return nascondinoStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            nascondinoEnd($g, 'host_ended');
            nascondinoSave($db, (int)$room['id'], $g);
            return true;
        case 'next':   // the host does not wait for the last hider
            if (!$isHost) return 'host_only';
            if (!$playing || $g['phase'] !== 'hide') return 'not_now';
            nascondinoSeek($g);
            nascondinoSave($db, (int)$room['id'], $g);
            return true;
        case 'hidden': case 'answer': case 'caught': case 'ask': case 'arrived': case 'giveup': case 'catch':
            break;
        default:
            return null;
    }

    if (!$playing) return 'not_now';
    $me = (int)($in['player_id'] ?? 0);
    if (!in_array($me, $mine, true)) return 'not_your_player';
    if (!in_array($me, nascondinoActive($g), true)) return 'you_are_out';
    $hides = in_array($action, ['hidden', 'answer', 'caught'], true);
    if (!in_array($me, $hides ? nascondinoLoose($g) : nascondinoRole($g, 's'), true)) return 'not_your_turn';
    if ($g['phase'] !== ($action === 'hidden' ? 'hide' : 'seek')) return 'not_now';
    if (isset($in['lat'])) nascondinoPut($g, $me, $in);

    switch ($action) {
        case 'hidden':
            $at = $g['pos'][(string)$me] ?? null;
            if (!$at) return 'no_gps';
            if (nascondinoStray($g, $me) === 'out') return 'out_of_area';
            if (!in_array($me, $g['ready'], true)) $g['ready'][] = $me;
            break;
        case 'answer':
            $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', 80);
            if ($text === '') return 'bad_answer';
            if (!$g['question'] || $g['question']['target'] !== $me) return 'not_now';
            $q = $g['question'];
            $g['question'] = null;
            nascondinoClue($g, ['kind' => 'ask', 'by' => $q['by'], 'target' => $me, 'q' => $q['q'], 'ans' => 'text', 'text' => $text]);
            break;
        case 'caught':
            nascondinoFound($g, $me, null);
            break;
        case 'ask':
            $err = nascondinoAsk($g, $me, $in);
            if ($err) return $err;
            break;
        case 'arrived':   // the end of the walk: closer to where they are now, or to where they started?
            $w = $g['walk'];
            if (!$w || $w['by'] !== $me) return 'not_now';
            $here = $g['pos'][(string)$me] ?? null;
            if (!$here || time() - $here[3] > NASCONDINO_FRESH) return 'no_gps';
            $b = [$here[0], $here[1]];
            if (nascondinoDistance($w['a'], $b) < NASCONDINO_WALK[$g['rules']['radius']]) return 'walk_more';
            $there = $g['pos'][(string)$w['target']] ?? null;
            if (!$there) return 'no_signal';
            $g['walk'] = null;
            nascondinoClue($g, ['kind' => 'walk', 'by' => $me, 'target' => $w['target'], 'a' => $w['a'], 'b' => $b, 'ans' => nascondinoDistance($b, $there) < nascondinoDistance($w['a'], $there) ? 'hot' : 'cold']);
            break;
        case 'giveup':
            if (!$g['walk'] || $g['walk']['by'] !== $me) return 'not_now';
            $g['walk'] = null;
            break;
        case 'catch':
            [$n, $from] = $g['tries'][(string)$me] ?? [0, 0];
            if (time() - $from >= 60) [$n, $from] = [0, time()];
            [$all, $since] = $g['tries']['all'] ?? [0, 0];
            if (time() - $since >= 60) [$all, $since] = [0, time()];
            if ($n >= NASCONDINO_TRIES || $all >= NASCONDINO_TEAM_TRIES) return 'too_many_codes';
            $code = is_string($in['code'] ?? null) ? $in['code'] : '';
            $who = null;
            foreach (nascondinoLoose($g) as $p) if (hash_equals($g['codes'][(string)$p], $code)) $who = $p;
            if ($who === null) {
                $g['tries'][(string)$me] = [$n + 1, $from];
                $g['tries']['all'] = [$all + 1, $since];
                nascondinoSave($db, (int)$room['id'], $g);   // a wrong code is counted, so it is not a refusal (that would roll it back)
                return true;
            }
            nascondinoFound($g, $who, $me);
            break;
    }
    nascondinoTick($g);
    nascondinoSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see (see SECRET above). A phone that is in no team gets only what is public. */
function nascondinoView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'nascondino';
    $view['settings'] = nascondinoSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = nascondinoLoad($db, (int)$room['id']);
    $view['nascondino'] = null;
    if (!$g) return $view;
    $now = microtime(true);
    $playing = $g['status'] === 'play';
    $loose = nascondinoLoose($g);
    $mine = array_intersect(array_column(array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']), 'id'), $g['order'], nascondinoActive($g));
    $me = [];
    $seeks = false;   // this phone is on the side of the seekers: a seeker, or a hider already found
    foreach ($mine as $pid) {
        $hidden = in_array($pid, $loose, true);
        $row = ['player_id' => $pid, 'role' => $g['roles'][(string)$pid], 'found' => !$hidden && $g['roles'][(string)$pid] === 'h'];
        if ($hidden && $playing) {
            // from the hiding place when one must stay there: false positions must not tell a hider where the seekers are
            $at = (!$g['rules']['move'] ? $g['spot'][(string)$pid] ?? null : null) ?? $g['pos'][(string)$pid] ?? null;
            $near = null;
            foreach (nascondinoRole($g, 's') as $s) {
                $p = $g['pos'][(string)$s] ?? null;
                if ($at && $p && time() - $p[3] <= NASCONDINO_FRESH) $near = min($near ?? INF, nascondinoDistance($at, $p));
            }
            $band = 0;
            while ($near !== null && $band < count(NASCONDINO_BANDS) && $near >= NASCONDINO_BANDS[$band]) $band++;
            $asked = $g['question'] && $g['question']['target'] === $pid ? $g['question'] : null;
            $row += ['ready' => in_array($pid, $g['ready'], true), 'code' => $g['codes'][(string)$pid], 'near' => $near === null || $g['phase'] === 'hide' ? null : $band, 'stray' => nascondinoStray($g, $pid),
                'spot' => array_slice(nascondinoGoodSpot($g, $pid) ?? [], 0, 2) ?: null, 'asked' => $asked ? ['q' => $asked['q'], 'left' => max(0, (int)ceil($asked['until_at'] - $now))] : null];
        } else {
            $seeks = true;
            [$n, $from] = $g['tries'][(string)$pid] ?? [0, 0];
            $row['tries'] = time() - $from < 60 ? NASCONDINO_TRIES - $n : NASCONDINO_TRIES;
        }
        $me[] = $row;
    }
    $team = $strays = [];
    if ($seeks && $playing) {
        foreach (nascondinoRole($g, 's') as $p) if ($at = $g['pos'][(string)$p] ?? null) $team[] = ['p' => $p, 'lat' => $at[0], 'lng' => $at[1], 'old' => time() - $at[3] > NASCONDINO_FRESH];
        if ($g['phase'] === 'seek') foreach ($loose as $p) if ($why = nascondinoStray($g, $p)) $strays[] = ['p' => $p, 'why' => $why, 'lat' => $g['pos'][(string)$p][0], 'lng' => $g['pos'][(string)$p][1]];
    }
    $walk = $g['walk'];
    $view['nascondino'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'],
        'rules' => $g['rules'],
        'radar' => NASCONDINO_RADAR[$g['rules']['radius']], 'walk_m' => NASCONDINO_WALK[$g['rules']['radius']],
        'order' => $g['order'], 'active' => nascondinoActive($g), 'hiders' => nascondinoRole($g, 'h'), 'seekers' => nascondinoRole($g, 's'), 'loose' => $loose, 'ready' => $g['ready'],
        'found' => array_map(fn($f) => ['p' => $f['p'], 't' => $f['t'], 'by' => $f['by']], $g['found']),
        'left' => $playing ? max(0, (int)ceil($g['ends_at'] - $now)) : null,
        'next_left' => $g['phase'] === 'seek' ? max(0, (int)ceil($g['next_at'] - $now)) : null,
        'clues' => $seeks ? $g['clues'] : array_map('nascondinoPublicClue', $g['clues']),
        'walk' => $walk && $seeks ? $walk : null,
        'question' => $g['question'] ? ['by' => $g['question']['by'], 'target' => $g['question']['target'], 'q' => $g['question']['q']] : null,
        'team' => $team, 'strays' => $strays,
        'spots' => $me ? $g['spots'] : null,
        'result' => $g['result'], 'me' => $me,
    ];
    return $view;
}

/** For the admin LIVE panel: who hides, who was found. Not where anybody is: an admin has no reason to know. */
function nascondinoLiveInfo(PDO $db, int $roomId): ?array {
    $g = nascondinoLoad($db, $roomId);
    if (!$g) return null;
    return ['status' => $g['status'], 'phase' => $g['phase'], 'radius' => $g['rules']['radius'], 'roles' => (object)$g['roles'], 'found' => array_column($g['found'], 'p'), 'clues' => count($g['clues'])];
}
