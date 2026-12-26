<?php
// public/api/onda_lib.php — "Same wavelength" (Sulla stessa onda), on the shared rooms of spia.php (game "onda").
// One JSON state per room (table onda_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// A scale between two opposites, from 0 to 100. The player in turn sees a secret target on it and gives a clue, aloud or written; the others agree and
// move one pointer. The nearer, the more points: 4, 3, 2 or 0. Together (coop) the points are of the whole group. In two teams the team of the player in
// turn moves the pointer and the other team says if the target is more to the left or to the right: 1 point if they are right, unless it was a 4.
// SECRET: the target. Before the reveal it is only in what the phone of the player in turn receives (field `secret`); `target` is null for everybody.
// The pointer moves often: action "dial" does not change the version of the room, and the others read it with GET ?action=dial (ondaDial, no write lock).
// Bank: lib/onda-q.json, rows [[left in it, en, es, fr, de], [right in the same]]. New rows go at the end: a match remembers the number.

const ONDA_ROUNDS = [0, 6, 10, 16];              // 0 = everybody gives a clue, at least six turns; all even, for the two teams
const ONDA_BANDS = [4 => 4, 9 => 3, 15 => 2];    // distance from the target => points (js/onda/game.js draws the same bands)

function ondaSanitizeSettings(array $in, array $base): array {
    $s = array_merge(['mode' => 'coop', 'rounds' => 0], array_intersect_key($base, ['mode' => 1, 'rounds' => 1]));
    if (in_array($in['mode'] ?? null, ['coop', 'teams'], true)) $s['mode'] = $in['mode'];
    if (in_array($in['rounds'] ?? null, ONDA_ROUNDS, true)) $s['rounds'] = $in['rounds'];
    return $s;
}

function ondaBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/onda-q.json'), true) ?: [];
    return $bank;
}

function ondaLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM onda_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function ondaSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO onda_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

/** Where the pointer is, for the phones that only look (GET ?action=dial): nothing secret. Phase and round say when the whole state must be read again. */
function ondaDial(PDO $db, int $roomId): array {
    $g = ondaLoad($db, $roomId);
    return ['success' => true, 'pos' => $g['pos'] ?? null, 'phase' => $g['phase'] ?? null, 'round' => $g['round'] ?? null];
}

/** The players still in the match; with a team, only the ones in it. */
function ondaActive(array $g, ?int $team = null): array {
    return array_values(array_filter($g['order'], fn($p) => !in_array($p, $g['gone'], true) && ($team === null || $g['team_of'][(string)$p] === $team)));
}

/** Who moves the pointer: everybody but the player in turn, or the rest of that player's team. */
function ondaMovers(array $g): array {
    return array_values(array_diff(ondaActive($g, $g['team']), [$g['giver']]));
}

function ondaCard(array &$g): void {
    if (!$g['deck']) { $g['deck'] = array_keys(ondaBank()); shuffle($g['deck']); }
    $g['scale'] = array_shift($g['deck']);
    $g['target'] = random_int(3, 97);
    $g['pos'] = 50;
    $g['clue'] = $g['side'] = $g['gain'] = null;
    $g['phase'] = 'clue';
}

/** A new turn: of the team that plays, whoever has given the fewest clues. */
function ondaTurn(array &$g, ?int $team): void {
    $g['team'] = $team;
    $who = ondaActive($g, $team);
    usort($who, fn($a, $b) => $g['turns'][(string)$a] <=> $g['turns'][(string)$b]);   // stable: among equals the order of the table
    $g['giver'] = $who[0];
    $g['turns'][(string)$who[0]]++;
    ondaCard($g);
}

function ondaTotal(array $g): int {
    if ($g['rules']['rounds']) return $g['rules']['rounds'];
    $n = count(ondaActive($g));
    return max($g['round'], $g['team'] === null ? $n * (int)ceil(6 / $n) : 2 * max(3, count(ondaActive($g, 0)), count(ondaActive($g, 1))));
}

function ondaReveal(array &$g): void {
    $pts = 0;
    foreach (ONDA_BANDS as $far => $n) if (abs($g['pos'] - $g['target']) <= $far) { $pts = $n; break; }
    $g['scores'][$g['team'] ?? 0] += $pts;
    $right = $g['side'] !== null && $pts < 4 && ($g['side'] === 'r') === ($g['target'] > $g['pos']);
    if ($right) $g['scores'][1 - $g['team']]++;
    $g['gain'] = ['pts' => $pts, 'side' => $right ? 1 : 0];
    $g['history'][] = ['scale' => $g['scale'], 'clue' => $g['clue'], 'giver' => $g['giver'], 'pts' => $pts];
    $g['phase'] = 'reveal';
}

function ondaEnd(array &$g, string $reason): void {
    $g['status'] = $g['phase'] = 'ended';
    [$a, $b] = $g['scores'];
    $team = $g['rules']['mode'] === 'teams' && $a !== $b ? (int)($b > $a) : null;   // together nobody wins against anybody
    $g['result'] = ['reason' => $reason, 'team' => $team, 'winners' => $team === null ? [] : ondaActive($g, $team), 'max' => 4 * count($g['history'])];
}

function ondaStart(PDO $db, array $room): ?string {
    $players = array_map(fn($p) => (int)$p['id'], spiaPlayers($db, (int)$room['id']));
    $rules = ondaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $teams = $rules['mode'] === 'teams';
    if (count($players) < 2) return 'need_players_onda';
    if ($teams && count($players) < 4) return 'need_players_teams';
    if (!ondaBank()) return 'no_questions';
    shuffle($players);
    $keys = array_map('strval', $players);
    $prev = ondaLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'rules' => $rules, 'order' => $players, 'gone' => [], 'round' => 1,
        'team_of' => array_combine($keys, array_map(fn($i) => $teams ? $i % 2 : null, array_keys($players))), 'turns' => array_fill_keys($keys, 0),
        'scores' => [0, 0], 'history' => [], 'deck' => $prev['deck'] ?? [], 'result' => null,   // the scales already seen in this room do not come back in the next match
    ];
    ondaTurn($g, $teams ? 0 : null);
    ondaSave($db, (int)$room['id'], $g);
    return null;
}

/** Somebody comes in while the others play: at once, in the smaller team. */
function ondaPlayerJoined(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || in_array($pid, $g['order'], true)) return;
    $g['turns'][(string)$pid] = min(array_map(fn($p) => $g['turns'][(string)$p], ondaActive($g)));
    $g['team_of'][(string)$pid] = $g['team'] === null ? null : (int)(count(ondaActive($g, 1)) < count(ondaActive($g, 0)));
    $g['order'][] = $pid;
}

/** Whoever knew the target goes away: another player of the same team starts the turn again. */
function ondaPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, ondaActive($g), true)) return;
    $g['gone'][] = $pid;
    if ($g['team'] === null ? count(ondaActive($g)) < 2 : min(count(ondaActive($g, 0)), count(ondaActive($g, 1))) < 2) ondaEnd($g, 'too_few');
    elseif ($pid === $g['giver'] && $g['phase'] !== 'reveal') ondaTurn($g, $g['team']);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function ondaHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = ondaLoad($db, (int)$room['id']);
    $playing = $g && $g['status'] === 'play';
    $mine = array_map(fn($p) => (int)$p['id'], array_filter(spiaPlayers($db, (int)$room['id']), fn($p) => (int)$p['device_id'] === (int)$device['id']));
    $pos = is_int($in['pos'] ?? null) && $in['pos'] >= 0 && $in['pos'] <= 100 ? $in['pos'] : null;

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = ondaSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return ondaStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            ondaEnd($g, 'host_ended');
            break;
        case 'exclude':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            if (!in_array((int)($in['player_id'] ?? 0), ondaActive($g), true)) return 'bad_target';
            ondaPlayerLeft($g, (int)$in['player_id']);
            break;
        case 'clue':   // the clue was said, or it is written here
            if (!$playing || $g['phase'] !== 'clue') return 'not_now';
            if (!in_array($g['giver'], $mine, true)) return 'not_your_turn';
            $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', 60);
            $g['clue'] = $text === '' ? null : $text;
            $g['phase'] = 'guess';
            break;
        case 'dial':   // the pointer: see spia.php, no new state for the room
        case 'lock':
            if (!$playing || $g['phase'] !== 'guess') return 'not_now';
            if (!array_intersect($mine, ondaMovers($g))) return 'not_your_turn';
            if ($pos === null && ($action === 'dial' || isset($in['pos']))) return 'bad_target';
            $g['pos'] = $pos ?? $g['pos'];
            if ($action === 'lock') { if ($g['team'] === null) ondaReveal($g); else $g['phase'] = 'side'; }
            break;
        case 'side':
            if (!$playing || $g['phase'] !== 'side') return 'not_now';
            if (!array_intersect($mine, ondaActive($g, 1 - $g['team']))) return 'not_your_turn';
            if (!in_array($in['side'] ?? null, ['l', 'r'], true)) return 'bad_target';
            $g['side'] = $in['side'];
            ondaReveal($g);
            break;
        case 'next':   // another scale before the clue (player in turn or host), the host moves on who does not answer, any player leaves the reveal
            if (!$playing) return 'not_now';
            $may = $g['phase'] === 'clue' ? [$g['giver']] : ($g['phase'] === 'reveal' ? ondaActive($g) : []);
            if (!$isHost && !array_intersect($mine, $may)) return 'not_your_turn';
            if ($g['phase'] === 'clue') ondaCard($g);
            elseif ($g['phase'] === 'guess' && $g['team'] !== null) $g['phase'] = 'side';
            elseif ($g['phase'] !== 'reveal') ondaReveal($g);
            elseif ($g['round'] >= ondaTotal($g)) ondaEnd($g, 'done');
            else { $g['round']++; ondaTurn($g, $g['team'] === null ? null : 1 - $g['team']); }
            break;
        default:
            return null;
    }
    ondaSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: the target only if the player in turn is on this phone, or after the reveal. */
function ondaView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'onda';
    $view['settings'] = ondaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = ondaLoad($db, (int)$room['id']);
    $view['onda'] = null;
    if (!$g) return $view;
    $bank = ondaBank();
    $me = [];
    foreach ($view['players'] as $p) {
        if ($p['device_id'] === (int)$device['id'] && in_array($p['id'], $g['order'], true)) $me[] = ['player_id' => $p['id'], 'active' => in_array($p['id'], ondaActive($g), true)];
    }
    $shown = in_array($g['phase'], ['reveal', 'ended'], true) && $g['gain'] !== null;
    $view['onda'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'total' => ondaTotal($g), 'rules' => $g['rules'],
        'order' => $g['order'], 'active' => ondaActive($g), 'team_of' => $g['team_of'], 'team' => $g['team'], 'giver' => $g['giver'], 'movers' => ondaMovers($g),
        'scores' => $g['scores'], 'scale' => $bank[$g['scale']], 'clue' => $g['clue'], 'pos' => $g['pos'], 'side' => $g['side'], 'gain' => $g['gain'],
        'target' => $shown ? $g['target'] : null,
        'secret' => !$shown && $g['status'] === 'play' && in_array($g['giver'], array_column($me, 'player_id'), true) ? $g['target'] : null,
        'me' => $me, 'result' => $g['result'] ? $g['result'] + ['turns' => array_map(fn($h) => ['scale' => $bank[$h['scale']]] + $h, $g['history'])] : null,
    ];
    return $view;
}

/** For the admin LIVE panel: the target too. */
function ondaLiveInfo(PDO $db, int $roomId): ?array {
    $g = ondaLoad($db, $roomId);
    if (!$g) return null;
    return array_intersect_key($g, ['status' => 1, 'phase' => 1, 'round' => 1, 'giver' => 1, 'team_of' => 1, 'scores' => 1, 'clue' => 1, 'pos' => 1, 'target' => 1])
        + ['scale' => ondaBank()[$g['scale']]];
}
