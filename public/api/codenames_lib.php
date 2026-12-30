<?php
// public/api/codenames_lib.php — "Codenames" (two teams, 5x5 words), on the shared rooms of spia.php (game "codenames").
// One JSON state per room (table codenames_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// 25 words; the secret map says which are red (9 or 8), blue (8 or 9), neutral (7) and the assassin (1). The team that starts has 9.
// Players are split into two teams; each team has one captain who sees the map. The others guess.
// A turn: the captain of the team on the move gives a clue (a word, which may be left empty when spoken aloud, and a number 1-9);
// the team may uncover up to number+1 cards, one at a time. Own colour: go on. Neutral or enemy colour: the turn ends. Assassin: the
// team loses. A team that uncovers all its cards wins. The captain never guesses.
// SECRET: the map goes ONLY to the phones that hold an active captain, and to everybody once the match is over. Everybody else sees
// the colour of a card only after it is uncovered (see codenamesView). Words: lib/codenames-words.json {it: [...], en: [...]}.

const CODENAMES_MIN_PLAYERS = 4;
const CODENAMES_CARDS = 25;

function codenamesDefaultSettings(): array {
    return ['lang' => 'it'];
}

function codenamesSanitizeSettings(array $in, array $base): array {
    $s = array_merge(codenamesDefaultSettings(), array_intersect_key($base, codenamesDefaultSettings()));
    if (isset($in['lang']) && in_array($in['lang'], ['it', 'en'], true)) $s['lang'] = $in['lang'];
    return $s;
}

function codenamesWords(string $lang): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/codenames-words.json'), true) ?: [];
    return $bank[$lang] ?? [];
}

function codenamesLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM codenames_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function codenamesSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO codenames_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function codenamesEvent(array &$g, array $ev): void {
    $ev['id'] = ++$g['event_seq'];
    $g['events'][] = $ev;
    if (count($g['events']) > 40) $g['events'] = array_slice($g['events'], -40);
}

function codenamesShuffle(array $a): array {
    for ($i = count($a) - 1; $i > 0; $i--) { $j = random_int(0, $i); [$a[$i], $a[$j]] = [$a[$j], $a[$i]]; }
    return $a;
}

function codenamesActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

function codenamesOther(string $team): string {
    return $team === 'r' ? 'b' : 'r';
}

/** Cards of a colour not yet uncovered. */
function codenamesLeft(array $g, string $c): int {
    $n = 0;
    foreach ($g['map'] as $i => $col) if ($col === $c && !$g['up'][$i]) $n++;
    return $n;
}

function codenamesEnd(array &$g, ?string $winner, string $reason): void {
    $g['status'] = 'ended';
    $g['phase'] = 'ended';
    $g['result'] = ['winner' => $winner, 'reason' => $reason];
    codenamesEvent($g, ['t' => 'end', 'w' => $winner]);
}

function codenamesTurnTo(array &$g, string $team): void {
    $g['turn'] = $team;
    $g['phase'] = 'clue';
    $g['clue'] = null;
    $g['guesses'] = 0;
    $g['made'] = 0;
    codenamesEvent($g, ['t' => 'turn', 'team' => $team]);
}

function codenamesStart(PDO $db, array $room): ?string {
    $s = codenamesSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) < CODENAMES_MIN_PLAYERS) return 'need_players_codenames';
    $words = codenamesWords($s['lang']);
    if (count($words) < CODENAMES_CARDS) return 'no_questions';
    $order = array_map(fn($p) => (int)$p['id'], $players);
    // balanced random teams; the captains are picked preferring different phones (a phone with a captain sees the map)
    $mixed = codenamesShuffle($order);
    $team = [];
    foreach ($mixed as $i => $pid) $team[(string)$pid] = $i % 2 === 0 ? 'r' : 'b';
    $dev = [];
    foreach ($players as $p) $dev[(int)$p['id']] = (int)$p['device_id'];
    $cap = [];
    $usedDev = [];
    foreach (['r', 'b'] as $t) {
        $mine = array_values(array_filter($mixed, fn($pid) => $team[(string)$pid] === $t));
        $pick = null;
        foreach ($mine as $pid) if (!in_array($dev[$pid], $usedDev, true)) { $pick = $pid; break; }
        $pick = $pick ?? $mine[0];
        $cap[$t] = $pick;
        $usedDev[] = $dev[$pick];
    }
    $first = random_int(0, 1) ? 'r' : 'b';
    $colors = array_merge(array_fill(0, 9, $first), array_fill(0, 8, codenamesOther($first)), array_fill(0, 7, 'n'), ['a']);
    $prev = codenamesLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'phase' => 'clue', 'rules' => $s,
        'order' => $order, 'gone' => [], 'team' => $team, 'cap' => $cap,
        'words' => array_slice(codenamesShuffle($words), 0, CODENAMES_CARDS),
        'map' => codenamesShuffle($colors), 'up' => array_fill(0, CODENAMES_CARDS, false),
        'first' => $first, 'turn' => $first, 'clue' => null, 'guesses' => 0, 'made' => 0, 'history' => [],
        'events' => [], 'event_seq' => (int)($prev['event_seq'] ?? 0), 'result' => null,
    ];
    codenamesEvent($g, ['t' => 'start']);
    codenamesEvent($g, ['t' => 'turn', 'team' => $first]);
    codenamesSave($db, (int)$room['id'], $g);
    return null;
}

/** A player leaves: out of the match. A captain is replaced by a team mate; a team of fewer than 2 ends the match. */
function codenamesPlayerLeft(array &$g, int $pid, string $ev = 'left'): void {
    if ($g['status'] !== 'play' || !in_array($pid, $g['order'], true) || in_array($pid, $g['gone'], true)) return;
    $g['gone'][] = $pid;
    codenamesEvent($g, ['t' => $ev, 'p' => $pid]);
    foreach (['r', 'b'] as $t) {
        $mates = array_values(array_filter(codenamesActive($g), fn($p) => $g['team'][(string)$p] === $t));
        if (count($mates) < 2) { codenamesEnd($g, codenamesOther($t), 'too_few'); return; }
        if ($g['cap'][$t] === $pid) { $g['cap'][$t] = $mates[0]; codenamesEvent($g, ['t' => 'captain', 'p' => $mates[0]]); }
    }
}

/** Clue words: one token, no markup. Empty is allowed (the clue is spoken aloud). Returns [word, error]. */
function codenamesCheckClue($raw, array $g): array {
    if ($raw === null || $raw === '') return ['', null];
    if (!is_string($raw)) return [null, 'bad_text'];
    $t = trim((string)preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $raw));
    if ($t === '') return ['', null];
    if (preg_match('/\s/u', $t) || strpbrk($t, '<>') !== false) return [null, 'bad_text'];
    if (textLength($t) > 24) return [null, 'text_too_long'];
    $lower = fn(string $x) => function_exists('mb_strtolower') ? mb_strtolower($x, 'UTF-8') : strtolower($x);
    $low = $lower($t);
    foreach ($g['words'] as $i => $w) if (!$g['up'][$i] && $lower($w) === $low) return [null, 'clue_on_board'];
    return [$t, null];
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function codenamesHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = codenamesLoad($db, (int)$room['id']);
    $playing = $g && $g['status'] === 'play';
    $own = function ($pid) use ($db, $device): ?int {
        $st = $db->prepare('SELECT id FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
        $st->execute([':id' => (int)$pid, ':d' => $device['id']]);
        $id = $st->fetchColumn();
        return $id === false ? null : (int)$id;
    };

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = codenamesSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return codenamesStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            codenamesEnd($g, null, 'host_ended');
            break;
        case 'clue':
            if (!$playing || $g['phase'] !== 'clue') return 'not_now';
            $pid = $own($in['player_id'] ?? 0);
            if ($pid === null) return 'not_your_player';
            if (!in_array($pid, codenamesActive($g), true)) return 'you_are_out';
            if ($g['cap'][$g['turn']] !== $pid) return 'not_captain';
            $n = $in['number'] ?? null;
            if (!is_int($n) || $n < 1 || $n > 9) return 'bad_number';
            [$word, $err] = codenamesCheckClue($in['word'] ?? '', $g);
            if ($err !== null) return $err;
            $g['clue'] = ['word' => $word, 'number' => $n, 'team' => $g['turn']];
            $g['guesses'] = $n + 1;
            $g['made'] = 0;
            $g['phase'] = 'guess';
            $g['history'][] = $g['clue'];
            if (count($g['history']) > 30) $g['history'] = array_slice($g['history'], -30);
            codenamesEvent($g, ['t' => 'clue', 'team' => $g['turn'], 'word' => $word, 'n' => $n]);
            break;
        case 'guess':
        case 'pass':
            if (!$playing || $g['phase'] !== 'guess') return 'not_now';
            $pid = $own($in['player_id'] ?? 0);
            if ($pid === null) return 'not_your_player';
            if (!in_array($pid, codenamesActive($g), true)) return 'you_are_out';
            if ($g['team'][(string)$pid] !== $g['turn']) return 'not_your_team';
            if ($g['cap'][$g['turn']] === $pid) return 'captain_cant_guess';
            if ($action === 'pass') {
                if ($g['made'] < 1) return 'guess_first';
                codenamesTurnTo($g, codenamesOther($g['turn']));
                break;
            }
            $i = $in['idx'] ?? null;
            if (!is_int($i) || $i < 0 || $i >= CODENAMES_CARDS) return 'bad_target';
            if ($g['up'][$i]) return 'already_up';
            $g['up'][$i] = true;
            $g['made']++;
            $g['guesses']--;
            $col = $g['map'][$i];
            $me = $g['turn'];
            codenamesEvent($g, ['t' => 'flip', 'i' => $i, 'c' => $col, 'p' => $pid]);
            if ($col === 'a') { codenamesEnd($g, codenamesOther($me), 'assassin'); break; }
            foreach (['r', 'b'] as $t) {
                if (codenamesLeft($g, $t) === 0) { codenamesEnd($g, $t, 'all_found'); break 2; }
            }
            if ($col === $me && $g['guesses'] > 0) break;   // right card: the team may go on
            codenamesTurnTo($g, codenamesOther($me));
            break;
        default:
            return null;
    }
    codenamesSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see. The map only for an active captain (or when the match is over); never the colour of a covered card otherwise. */
function codenamesView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'codenames';
    $view['settings'] = codenamesSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = codenamesLoad($db, (int)$room['id']);
    $view['codenames'] = null;
    if (!$g) return $view;
    $mine = array_map(fn($p) => (int)$p['id'], array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']));
    $active = codenamesActive($g);
    $me = [];
    $seesMap = $g['status'] === 'ended';
    foreach (array_values(array_intersect($mine, $g['order'])) as $pid) {
        $isActive = in_array($pid, $active, true);
        $cap = $isActive && ($g['cap']['r'] === $pid || $g['cap']['b'] === $pid);
        if ($cap) $seesMap = true;
        $me[] = ['player_id' => $pid, 'active' => $isActive, 'team' => $g['team'][(string)$pid], 'captain' => $cap];
    }
    $cards = [];
    foreach ($g['words'] as $i => $w) {
        $cards[] = ['w' => $w, 'up' => $g['up'][$i], 'c' => $g['up'][$i] ? $g['map'][$i] : null];
    }
    $view['codenames'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'rules' => $g['rules'],
        'order' => $g['order'], 'active' => $active, 'team' => $g['team'], 'cap' => $g['cap'],
        'turn' => $g['turn'], 'first' => $g['first'], 'clue' => $g['clue'], 'guesses' => $g['guesses'], 'made' => $g['made'],
        'left' => ['r' => codenamesLeft($g, 'r'), 'b' => codenamesLeft($g, 'b')],
        'cards' => $cards,
        'key' => $seesMap ? $g['map'] : null,   // the secret map: captains, or everybody after the end
        'history' => $g['history'], 'events' => $g['events'], 'result' => $g['result'], 'me' => $me,
    ];
    return $view;
}

/** For the admin LIVE panel (admin only): the secret map too. */
function codenamesLiveInfo(PDO $db, int $roomId): ?array {
    $g = codenamesLoad($db, $roomId);
    if (!$g) return null;
    return ['status' => $g['status'], 'phase' => $g['phase'], 'turn' => $g['turn'],
        'left' => ['r' => codenamesLeft($g, 'r'), 'b' => codenamesLeft($g, 'b')],
        'words' => $g['words'], 'map' => $g['map'], 'up' => $g['up'], 'clue' => $g['clue']];
}
