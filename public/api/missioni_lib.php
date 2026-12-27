<?php
// public/api/missioni_lib.php — "Secret Missions" (Missioni segrete), on the shared rooms of spia.php (game "missioni").
// One JSON state per room (table missioni_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// It goes on under a real evening: everybody has a secret mission on their own phone, about one person of the group chosen here or about anybody. Done = 2 points
// and another mission at once; found out = 1 point to who found out, and another mission. Whoever thinks they know somebody's mission writes it: that person says
// yes or no. The server cannot know the truth, so it goes on trust, with two checks: who a mission was done to sees it at once and can say it did not
// happen (the others vote), and at the end everything comes out, the "no" of whoever was accused included.
// SECRET: the mission in hand (`hand`) goes to its own phone only; what a player wrote for the room (`own`) to that phone only; the accusations to the two of
// them. The points are public. Everything else (`log`, `hand`) comes out when the match has ended.
// The phones are in a pocket for hours: nobody loses the room because their screen is off (MISSIONI_HOST_AWAY, MISSIONI_ROOM_TTL in spia_lib.php).
// Bank: lib/missioni-q.json, rows [level, kind, it, en, es, fr, de], {p} = the person. New rows go at the end: a match remembers the number.
// kind: w a word to be said, g a gesture, t a subject, c something to be believed, r something to receive, d something to do. Never two alike in a row.

const MISSIONI_MIN_PLAYERS = 3;
const MISSIONI_MAX_PLAYERS = 12;
const MISSIONI_LEVELS = ['calm', 'awkward', 'adult'];   // the number of the level is the place in this list
const MISSIONI_HOURS = [0, 1, 2, 3];   // 0 = until the host ends it
const MISSIONI_SWAPS = 3;
const MISSIONI_DONE = 2;
const MISSIONI_CAUGHT = 1;
const MISSIONI_RETRY = 600;   // seconds before accusing the same person again after a "no"
const MISSIONI_TEXT_MAX = 100;
const MISSIONI_OWN_MAX = 10;   // missions one player writes for the room
const MISSIONI_LOG_MAX = 200;

function missioniSanitizeSettings(array $in, array $base): array {
    $s = array_merge(['calm' => true, 'awkward' => true, 'adult' => false, 'hours' => 0], array_intersect_key($base, ['calm' => 1, 'awkward' => 1, 'adult' => 1, 'hours' => 1]));
    foreach (MISSIONI_LEVELS as $k) if (is_bool($in[$k] ?? null)) $s[$k] = $in[$k];
    if (!$s['calm'] && !$s['awkward'] && !$s['adult']) $s['calm'] = true;
    if (in_array($in['hours'] ?? null, MISSIONI_HOURS, true)) $s['hours'] = $in['hours'];
    return $s;
}

function missioniBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/missioni-q.json'), true) ?: [];
    return $bank;
}

/** The numbers of the missions these settings allow. */
function missioniPool(array $rules): array {
    return array_keys(array_filter(missioniBank(), fn($row) => $rules[MISSIONI_LEVELS[$row[0]]]));
}

function missioniLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM missioni_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function missioniSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO missioni_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function missioniActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

/** Who $pid's next mission is about: whoever the fewest missions are about now, and not the same person twice running. */
function missioniTarget(array $g, int $pid, ?int $last): int {
    $hunted = array_count_values(array_filter(array_column($g['hand'], 't')));
    $who = array_values(array_diff(missioniActive($g), [$pid]));
    if (count($who) > 1) $who = array_values(array_diff($who, [$last]));
    $least = min(array_map(fn($p) => $hunted[$p] ?? 0, $who));
    return spiaPick(array_values(array_filter($who, fn($p) => ($hunted[$p] ?? 0) === $least)));
}

/** A new mission for $pid: now and then one written in the room by somebody else, or the next of the deck of another kind than the last one. */
function missioniDeal(array &$g, int $pid): void {
    $old = $g['hand'][(string)$pid] ?? null;
    unset($g['hand'][(string)$pid]);
    $new = ['n' => ++$g['seq'], 'm' => null, 'x' => null, 't' => null, 'k' => 'own'];
    $own = array_keys(array_filter($g['own'], fn($o) => !$o['used'] && $o['by'] !== $pid));
    if ($own && random_int(1, 3) === 1) {
        $i = spiaPick($own);
        $g['own'][$i]['used'] = true;
        $new['x'] = $g['own'][$i]['text'];
    } else {
        $bank = missioniBank();
        if (!$g['deck']) $g['deck'] = spiaShuffle(array_values(array_diff(missioniPool($g['rules']), array_column($g['hand'], 'm'))));
        $at = 0;
        foreach ($g['deck'] as $i => $m) if ($bank[$m][1] !== ($old['k'] ?? '')) { $at = $i; break; }
        $new['m'] = array_splice($g['deck'], $at, 1)[0];
        $new['k'] = $bank[$new['m']][1];
        if (str_contains($bank[$new['m']][2], '{p}')) $new['t'] = missioniTarget($g, $pid, $old['t'] ?? null);
    }
    $g['hand'][(string)$pid] = $new;
}

/** Something that comes out at the end. e: done (to = who it was done to, 0 = nobody in particular), caught (by), denied and silent (by, text: what they had been accused of). */
function missioniLog(array &$g, string $e, int $pid, array $more): void {
    $h = $g['hand'][(string)$pid];
    $g['log'][] = ['id' => ++$g['seq'], 'e' => $e, 'p' => $pid, 'at' => time()] + $more + ['m' => $h['m'], 'x' => $h['x'], 't' => $h['t']];
    $g['log'] = array_slice($g['log'], -MISSIONI_LOG_MAX);
}

/** Who votes on a mission somebody says never happened: everybody but the two of them. */
function missioniVoters(array $g, array $x): array {
    return array_values(array_diff(missioniActive($g), [$x['p'], $x['to']]));
}

/** Closes the votes that are decided ($final: all of them). As many yes as no: the mission stands. */
function missioniCount(array &$g, bool $final = false): void {
    foreach ($g['log'] as &$x) {
        if (($x['st'] ?? '') !== 'vote') continue;
        $n = count(missioniVoters($g, $x));
        $yes = count(array_filter($x['votes']));
        $no = count($x['votes']) - $yes;
        if ($no * 2 > $n || ($final && $no > $yes)) {
            $x['st'] = 'void';
            $g['scores'][(string)$x['p']] -= MISSIONI_DONE;
        } elseif ($yes * 2 >= $n || $final) $x['st'] = 'kept';
    }
}

/** $pid has been found out by $by (0 = nobody in particular): what the others were accusing them of is about a mission that is over. */
function missioniCaught(array &$g, int $pid, int $by): void {
    if ($by) $g['scores'][(string)$by] += MISSIONI_CAUGHT;
    missioniLog($g, 'caught', $pid, ['by' => $by]);
    $g['acc'] = array_values(array_filter($g['acc'], fn($a) => $a['to'] !== $pid));
    missioniDeal($g, $pid);
}

function missioniEnd(array &$g, string $reason): void {
    foreach ($g['acc'] as $a) missioniLog($g, 'silent', $a['to'], ['by' => $a['by'], 'text' => $a['text']]);
    $g['acc'] = [];
    missioniCount($g, true);
    $g['status'] = $g['phase'] = 'ended';
    $rows = array_map(fn($p) => ['p' => $p, 'pts' => $g['scores'][(string)$p]], $g['order']);
    usort($rows, fn($a, $b) => $b['pts'] <=> $a['pts']);
    $here = array_filter($rows, fn($r) => !in_array($r['p'], $g['gone'], true));
    $top = max([0, ...array_column($here, 'pts')]);
    if ($reason === 'done' && $top === 0) $reason = 'host_ended';   // ended before anything happened: not a match for the profile
    $g['result'] = ['reason' => $reason, 'rows' => $rows, 'winners' => $top > 0 ? array_column(array_filter($here, fn($r) => $r['pts'] === $top), 'p') : []];
}

function missioniTick(array &$g): bool {
    if ($g['status'] !== 'play' || !$g['ends'] || time() < $g['ends']) return false;
    missioniEnd($g, 'time');
    return true;
}

/** Before the first match there is only what people wrote for the room. */
function missioniEmpty(): array {
    return ['status' => 'lobby', 'own' => [], 'seq' => 0, 'match' => 0, 'deck' => []];
}

function missioniStart(PDO $db, array $room): ?string {
    $all = spiaPlayers($db, (int)$room['id']);
    if (count($all) < MISSIONI_MIN_PLAYERS) return 'need_players_missioni';
    if (count($all) > MISSIONI_MAX_PLAYERS) return 'too_many_missioni';
    if (count(array_unique(array_column($all, 'device_id'))) < count($all)) return 'one_each_missioni';
    $rules = missioniSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $pool = missioniPool($rules);
    if (!$pool) return 'no_questions';
    $players = spiaShuffle(array_map(fn($p) => (int)$p['id'], $all));
    $prev = missioniLoad($db, (int)$room['id']) ?? missioniEmpty();
    $g = [
        'match' => $prev['match'] + 1, 'status' => 'play', 'phase' => 'play', 'rules' => $rules, 'order' => $players, 'gone' => [], 'seq' => $prev['seq'],
        'scores' => array_fill_keys(array_map('strval', $players), 0), 'swaps' => array_fill_keys(array_map('strval', $players), MISSIONI_SWAPS),
        'deck' => array_values(array_intersect($prev['deck'], $pool)),   // the missions already seen in this room do not come back in the next match
        'hand' => [], 'acc' => [], 'wait' => [], 'log' => [], 'own' => array_map(fn($o) => ['used' => false] + $o, $prev['own']),
        'ends' => $rules['hours'] ? time() + 3600 * $rules['hours'] : null, 'result' => null,
    ];
    foreach ($players as $p) missioniDeal($g, $p);
    missioniSave($db, (int)$room['id'], $g);
    return null;
}

/** Somebody arrives when the others have already begun. */
function missioniPlayerJoined(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || in_array($pid, $g['order'], true)) return;
    $g['order'][] = $pid;
    $g['scores'][(string)$pid] = 0;
    $g['swaps'][(string)$pid] = MISSIONI_SWAPS;
    missioniDeal($g, $pid);
}

/** Whoever leaves keeps their place in the final account; the missions about them get somebody else. */
function missioniPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, missioniActive($g), true)) return;
    $g['gone'][] = $pid;
    $g['acc'] = array_values(array_filter($g['acc'], fn($a) => $a['to'] !== $pid && $a['by'] !== $pid));
    unset($g['hand'][(string)$pid]);
    if (count(missioniActive($g)) < MISSIONI_MIN_PLAYERS) { missioniEnd($g, 'too_few'); return; }
    foreach ($g['hand'] as $p => $h) if ($h['t'] === $pid) $g['hand'][$p]['t'] = missioniTarget($g, (int)$p, $pid);
    missioniCount($g);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function missioniHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = missioniLoad($db, (int)$room['id']);
    $playing = $g && $g['status'] === 'play';
    if ($playing && missioniTick($g)) { missioniSave($db, (int)$room['id'], $g); return true; }   // the time was up: the phone gets the final account
    $all = spiaPlayers($db, (int)$room['id']);
    $mine = array_values(array_filter($all, fn($p) => (int)$p['device_id'] === (int)$device['id']));
    $me = $mine ? (int)$mine[0]['id'] : 0;   // one player for each phone

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = missioniSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return missioniStart($db, $room) ?? true;
        case 'take':   // a phone asleep in a pocket is the normal thing here: nobody may take its player, and read the mission
            return 'one_each_missioni';
        case 'player_add':
            if ($mine) return 'one_each_missioni';
            return count($all) >= MISSIONI_MAX_PLAYERS ? 'too_many_missioni' : null;
        case 'own_add':
            if (!$me) return 'not_your_player';
            $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', MISSIONI_TEXT_MAX);
            if ($text === '') return 'text_empty';
            $g ??= missioniEmpty();
            if (count(array_filter($g['own'], fn($o) => $o['by'] === $me)) >= MISSIONI_OWN_MAX) return 'too_many_own';
            $g['own'][] = ['id' => ++$g['seq'], 'by' => $me, 'text' => $text, 'used' => false];
            missioniSave($db, (int)$room['id'], $g);
            return true;
        case 'own_remove':
            if (!$g || !$me) return 'not_now';
            $g['own'] = array_values(array_filter($g['own'], fn($o) => $o['by'] !== $me || $o['id'] !== ($in['id'] ?? null)));
            missioniSave($db, (int)$room['id'], $g);
            return true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            missioniEnd($g, 'done');
            missioniSave($db, (int)$room['id'], $g);
            return true;
        case 'exclude':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            if (!in_array($in['player_id'] ?? null, missioniActive($g), true)) return 'bad_target';
            missioniPlayerLeft($g, $in['player_id']);
            missioniSave($db, (int)$room['id'], $g);
            return true;
        case 'done': case 'caught': case 'swap': case 'accuse': case 'answer': case 'contest': case 'judge':
            break;
        default:
            return null;
    }

    if (!$playing) return 'not_now';
    if (!in_array($me, missioniActive($g), true)) return 'not_your_player';
    $hand = $g['hand'][(string)$me];
    $others = array_values(array_diff(missioniActive($g), [$me]));
    $target = $in['target'] ?? 0;
    if (in_array($action, ['done', 'caught', 'swap'], true)) {
        if (($in['n'] ?? null) !== $hand['n']) return true;   // a second tap: that mission is already over
        if (array_filter($g['acc'], fn($a) => $a['to'] === $me)) return 'answer_first';   // or an accusation would be dodged by closing the mission in time
        if ($target !== 0 && !in_array($target, $others, true)) return 'bad_target';
    }
    switch ($action) {
        case 'done':
            missioniLog($g, 'done', $me, ['to' => $hand['t'] ?? $target, 'st' => 'ok', 'votes' => []]);
            $g['scores'][(string)$me] += MISSIONI_DONE;
            missioniDeal($g, $me);
            break;
        case 'caught':
            missioniCaught($g, $me, $target);
            break;
        case 'swap':
            if ($g['swaps'][(string)$me] < 1) return 'no_swaps';
            $g['swaps'][(string)$me]--;
            missioniDeal($g, $me);
            break;
        case 'accuse':
            if (!in_array($target, $others, true)) return 'bad_target';
            $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', MISSIONI_TEXT_MAX);
            if ($text === '') return 'text_empty';
            if (array_filter($g['acc'], fn($a) => $a['by'] === $me && $a['to'] === $target)) return 'already_accused';
            if (($g['wait']["$me-$target"] ?? 0) > time()) return 'accuse_wait';
            $g['acc'][] = ['id' => ++$g['seq'], 'by' => $me, 'to' => $target, 'text' => $text];
            break;
        case 'answer':
            $a = array_values(array_filter($g['acc'], fn($a) => $a['to'] === $me && $a['id'] === ($in['id'] ?? null)))[0] ?? null;
            if (!$a) return true;
            if (!is_bool($in['yes'] ?? null)) return 'bad_target';
            if ($in['yes']) { missioniCaught($g, $me, $a['by']); break; }
            $g['acc'] = array_values(array_filter($g['acc'], fn($b) => $b['id'] !== $a['id']));
            $g['wait']["{$a['by']}-$me"] = time() + MISSIONI_RETRY;
            missioniLog($g, 'denied', $me, ['by' => $a['by'], 'text' => $a['text']]);
            break;
        case 'contest': case 'judge':
            $i = array_search($in['id'] ?? null, array_column($g['log'], 'id'), true);
            $x = $i === false ? null : $g['log'][$i];
            if ($action === 'contest') {
                if (!$x || $x['e'] !== 'done' || $x['to'] !== $me) return 'bad_target';
                if ($x['st'] !== 'ok') return true;   // once for each mission
                if (!missioniVoters($g, $x)) return 'no_voters';
                $g['log'][$i]['st'] = 'vote';
            } else {
                if (!$x || ($x['st'] ?? '') !== 'vote') return true;   // decided in the meantime
                if (!in_array($me, missioniVoters($g, $x), true) || !is_bool($in['ok'] ?? null)) return 'bad_target';
                $g['log'][$i]['votes'][(string)$me] = $in['ok'];
            }
            missioniCount($g);
            break;
    }
    missioniSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: its own mission, what was done to it, the accusations it is part of; the rest when the match has ended. */
function missioniView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'missioni';
    $view['settings'] = missioniSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $view['missioni'] = null;
    $g = missioniLoad($db, (int)$room['id']);
    $mine = array_values(array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']));
    $me = $mine[0]['id'] ?? 0;
    $own = $g['own'] ?? [];
    $view['own'] = ['n' => count($own), 'mine' => array_values(array_map(fn($o) => ['id' => $o['id'], 'text' => $o['text']], array_filter($own, fn($o) => $o['by'] === $me)))];
    if (!$g || $g['status'] === 'lobby') return $view;

    $text = fn($x) => $x['m'] === null ? $x['x'] : array_slice(missioniBank()[$x['m']], 2);
    $out = fn($x, $keys) => array_intersect_key($x, array_flip($keys)) + ['q' => $text($x)];
    $ended = $g['status'] === 'ended';
    $feed = $judge = $log = [];
    foreach ($g['log'] as $x) {
        $keys = ['id', 'e', 'p', 'to', 't', 'by', 'st', 'text'];
        if ($ended) $log[] = $out($x, $keys);
        elseif ($x['e'] === 'done' && ($x['p'] === $me || $x['to'] === $me) || $x['e'] === 'caught' && ($x['p'] === $me || $x['by'] === $me)) $feed[] = $out($x, $keys);
        elseif ($x['e'] === 'denied' && $x['by'] === $me) $feed[] = ['id' => $x['id'], 'e' => 'denied', 'p' => $x['p'], 'text' => $x['text']];   // not what the mission really was
        elseif (($x['st'] ?? '') === 'vote' && in_array($me, missioniVoters($g, $x), true) && !isset($x['votes'][(string)$me])) $judge[] = $out($x, ['id', 'p', 'to', 't']);
    }
    $st = $db->prepare('SELECT id, name FROM spia_players WHERE room_id = :r');   // whoever left too: the final account has them
    $st->execute([':r' => $room['id']]);
    $h = $ended ? null : ($g['hand'][(string)$me] ?? null);
    $view['missioni'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'rules' => $g['rules'], 'order' => $g['order'], 'active' => missioniActive($g), 'scores' => $g['scores'],
        'names' => (object)$st->fetchAll(PDO::FETCH_KEY_PAIR), 'ends' => $g['ends'], 'result' => $g['result'], 'log' => $log,
        'left' => $ended ? array_map(fn($p) => ['p' => $p] + $out($g['hand'][(string)$p], ['t']), missioniActive($g)) : [],   // the missions nobody finished
        'me' => $h ? ['player_id' => $me, 'n' => $h['n'], 't' => $h['t'], 'q' => $text($h), 'swaps' => $g['swaps'][(string)$me], 'feed' => array_reverse($feed), 'judge' => $judge,
            'accused' => array_values(array_filter($g['acc'], fn($a) => $a['to'] === $me)), 'accusing' => array_values(array_filter($g['acc'], fn($a) => $a['by'] === $me))] : null,
    ];
    return $view;
}

/** For the admin LIVE panel: everybody's mission. */
function missioniLiveInfo(PDO $db, int $roomId): ?array {
    $g = missioniLoad($db, $roomId);
    if (!$g || $g['status'] === 'lobby') return null;
    $hand = array_map(fn($h) => ['t' => $h['t'], 'q' => $h['m'] === null ? $h['x'] : array_slice(missioniBank()[$h['m']], 2)], $g['hand']);
    return ['status' => $g['status'], 'scores' => $g['scores'], 'done' => count(array_filter($g['log'], fn($x) => $x['e'] === 'done')), 'hand' => (object)$hand];
}
