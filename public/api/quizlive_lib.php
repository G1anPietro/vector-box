<?php
// public/api/quizlive_lib.php — "Quiz live" (a Kahoot-style quiz), on the shared rooms of spia.php (game "quizlive").
// One JSON state per room (table quizlive_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// The host writes the questions (or loads a sample set), shows the room on a big screen (a phone without players sees the
// "screen" view) and everybody else joins with the code and answers on their own phone. Right answer = points, more for a
// fast answer (1000 down to 500 over the time limit). The server judges: the right answer is never sent to a phone before the
// question is closed, and the host's own copy of the set is sent only while no match is running.
// Questions: [{q: text, o: [2..4 options], r: index of the right option}].

const QL_REVEAL_SECONDS = 8;
const QL_MAX_QUESTIONS = 30;
const QL_TIMES = [10, 20, 30, 45];   // seconds to answer

function quizliveDefaultSettings(): array {
    return ['time' => 20, 'scores' => false];
}

function quizliveSanitizeSettings(array $in, array $base): array {
    $s = array_merge(quizliveDefaultSettings(), array_intersect_key($base, quizliveDefaultSettings()));
    if (isset($in['time']) && in_array($in['time'], QL_TIMES, true)) $s['time'] = $in['time'];
    $s['time'] = in_array($s['time'], QL_TIMES, true) ? (int)$s['time'] : 20;
    $s['scores'] = is_bool($in['scores'] ?? null) ? $in['scores'] : (is_numeric($in['scores'] ?? null) ? (bool)(int)$in['scores'] : (bool)$s['scores']);
    return $s;
}

function quizliveText($s, int $max): string {
    $s = preg_replace('/[\p{C}\s]+/u', ' ', (string)$s) ?? '';
    return textCut(trim($s), $max);
}

/** Validates a set written by the host. Returns the cleaned list, or null when anything is wrong (no half sets). */
function quizliveCleanSet($raw): ?array {
    if (!is_array($raw) || !array_is_list($raw) || !$raw || count($raw) > QL_MAX_QUESTIONS) return null;
    $out = [];
    foreach ($raw as $row) {
        if (!is_array($row) || !is_array($row['o'] ?? null) || !array_is_list($row['o']) || !is_int($row['r'] ?? null)) return null;
        $q = quizliveText($row['q'] ?? '', 140);
        $o = array_map(fn($x) => quizliveText(is_scalar($x) ? $x : '', 70), $row['o']);
        $keys = array_map(fn($x) => function_exists('mb_strtolower') ? mb_strtolower($x) : strtolower($x), $o);
        if ($q === '' || count($o) < 2 || count($o) > 4 || in_array('', $o, true) || count(array_unique($keys)) !== count($o)) return null;
        if ($row['r'] < 0 || $row['r'] >= count($o)) return null;
        $out[] = ['q' => $q, 'o' => $o, 'r' => $row['r']];
    }
    return $out;
}

/** The sample sets (lib/quizlive-q.json): {it: [...], en: [...]}. */
function quizliveSample(string $lang): array {
    $all = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/quizlive-q.json'), true) ?: [];
    return $all[$lang === 'it' ? 'it' : 'en'] ?? [];
}

function quizliveLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM quizlive_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function quizliveSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO quizlive_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

/** A room that has no state yet (nobody wrote questions): an empty lobby. */
function quizliveBlank(array $rules, array $qs = [], int $match = 0): array {
    return ['match' => $match, 'status' => 'lobby', 'phase' => 'lobby', 'rules' => $rules, 'qs' => $qs, 'order' => [], 'points' => [],
            'n' => 0, 'q' => null, 'answers' => [], 'reveal' => null, 'next_at' => null, 'result' => null, 'awarded' => false];
}

function quizliveStartQuestion(array &$g, ?float $now = null): void {
    $now = $now ?? microtime(true);
    $g['n']++;
    $time = (int)$g['rules']['time'];
    $g['q'] = ['started' => $now, 'deadline' => $now + $time, 'time' => $time];
    $g['answers'] = [];
    $g['reveal'] = null;
    $g['phase'] = 'question';
    $g['next_at'] = null;
}

function quizliveEnd(array &$g, string $reason): void {
    $rank = [];
    foreach ($g['order'] as $p) $rank[] = [(int)$p, (int)($g['points'][(string)$p] ?? 0)];
    usort($rank, fn($a, $b) => $b[1] <=> $a[1] ?: $a[0] <=> $b[0]);
    $top = $rank[0][1] ?? 0;
    $g['status'] = 'ended';
    $g['phase'] = 'ended';
    $g['q'] = null;
    $g['reveal'] = null;
    $g['result'] = ['ranking' => $rank, 'winners' => $top > 0 ? array_values(array_map(fn($r) => $r[0], array_filter($rank, fn($r) => $r[1] === $top))) : [], 'reason' => $reason];
}

/** The question is closed: score it and show the answer. */
function quizliveResolve(array &$g, ?float $now = null): void {
    $now = $now ?? microtime(true);
    $qn = $g['qs'][$g['n'] - 1];
    $counts = array_fill(0, count($qn['o']), 0);
    $gains = [];
    foreach ($g['answers'] as $pid => $a) {
        $counts[$a['c']]++;
        if ($a['c'] === $qn['r']) {
            $gains[$pid] = (int)round(1000 * (1 - 0.5 * min(1, $a['ms'] / ($g['q']['time'] * 1000))));
            $g['points'][$pid] = ($g['points'][$pid] ?? 0) + $gains[$pid];
        }
    }
    $g['reveal'] = ['right' => $qn['r'], 'counts' => $counts, 'answers' => array_map(fn($a) => $a['c'], $g['answers']), 'gains' => $gains];
    $g['phase'] = 'reveal';
    $g['next_at'] = $now + QL_REVEAL_SECONDS;
}

/** After a reveal: the next question, or the end of the match. */
function quizliveAdvance(array &$g, ?float $now = null): void {
    if ($g['n'] >= count($g['qs'])) quizliveEnd($g, 'finished');
    else quizliveStartQuestion($g, $now);
}

/** Advances the clock-driven parts. Returns true when the state changed (the caller saves it). */
function quizliveTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play') return false;
    $now = $now ?? microtime(true);
    if ($g['phase'] === 'question') {
        $all = $g['order'] && !array_diff(array_map('strval', $g['order']), array_keys($g['answers']));
        if ($now >= $g['q']['deadline'] || $all) { quizliveResolve($g, $now); return true; }
    } elseif ($g['phase'] === 'reveal' && $now >= $g['next_at']) {
        quizliveAdvance($g, $now);
        return true;
    }
    return false;
}

function quizliveStart(PDO $db, array $room, ?array $prev): ?string {
    if (!$prev || !$prev['qs']) return 'no_questions';
    $s = quizliveSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $order = array_map(fn($p) => (int)$p['id'], spiaPlayers($db, (int)$room['id']));
    if (!$order) return 'need_players_quizlive';
    $g = quizliveBlank($s, $prev['qs'], (int)$prev['match'] + 1);
    $g['status'] = 'play';
    $g['order'] = $order;
    $g['points'] = array_fill_keys(array_map('strval', $order), 0);
    quizliveStartQuestion($g);
    quizliveSave($db, (int)$room['id'], $g);
    return null;
}

function quizlivePlayerLeft(array &$g, int $pid): void {
    $k = (string)$pid;
    if ($g['status'] !== 'play' || !in_array($pid, $g['order'], true)) return;
    $g['order'] = array_values(array_diff($g['order'], [$pid]));
    unset($g['answers'][$k], $g['points'][$k]);
    if (!$g['order']) quizliveEnd($g, 'nobody_left');
}

/** Saves the state and gives the winners a point once (when the room keeps scores). */
function quizliveSaveAndAward(PDO $db, int $roomId, array &$g): void {
    if ($g['status'] === 'ended' && !$g['awarded'] && !empty($g['rules']['scores']) && !empty($g['result']['winners'])) {
        $up = $db->prepare('UPDATE spia_players SET score = score + 1 WHERE id = :p');
        foreach ($g['result']['winners'] as $w) $up->execute([':p' => $w]);
        $g['awarded'] = true;
    }
    quizliveSave($db, $roomId, $g);
}

/** Room actions for Quiz live. Returns true (handled), null (not a Quiz live action) or an error code. */
function quizliveHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = quizliveLoad($db, (int)$room['id']);
    if ($g && quizliveTick($g)) quizliveSaveAndAward($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';
    $rules = quizliveSanitizeSettings([], json_decode($room['settings'], true) ?: []);

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = quizliveSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], $rules);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'set_questions':
        case 'load_sample':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            $set = $action === 'load_sample' ? quizliveCleanSet(quizliveSample((string)($in['lang'] ?? 'en'))) : quizliveCleanSet($in['questions'] ?? null);
            if ($set === null) return 'bad_questions';
            $g = quizliveBlank($rules, $set, (int)($g['match'] ?? 0));   // a finished match is forgotten: back to the lobby
            break;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return quizliveStart($db, $room, $g) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            quizliveEnd($g, 'host_ended');
            break;
        case 'next':   // skip the wait of the reveal, or close the open question now
            if (!$isHost) return 'host_only';
            if (!$playing) return 'not_now';
            if ($g['phase'] === 'question') quizliveResolve($g);
            else quizliveAdvance($g);
            break;
        case 'answer':
            if (!$playing || $g['phase'] !== 'question') return 'not_now';
            $st = $db->prepare('SELECT id FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
            $st->execute([':id' => (int)($in['player_id'] ?? 0), ':d' => $device['id']]);
            $pid = $st->fetchColumn();
            if ($pid === false) return 'not_your_player';
            $k = (string)(int)$pid;
            if (!isset($g['points'][$k])) return 'you_are_out';   // joined after the start: watches this match
            if (isset($g['answers'][$k])) return 'already_answered';
            $choice = $in['choice'] ?? null;
            if (!is_int($choice) || $choice < 0 || $choice >= count($g['qs'][$g['n'] - 1]['o'])) return 'bad_choice';
            $now = microtime(true);
            if ($now > $g['q']['deadline'] + 0.5) return 'not_now';   // half a second of grace for the network
            $g['answers'][$k] = ['c' => $choice, 'ms' => (int)round(($now - $g['q']['started']) * 1000)];
            quizliveTick($g, $now);
            break;
        default:
            return null;
    }
    quizliveSaveAndAward($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see. The right answer only once the question is closed; the host's set only outside a match. */
function quizliveView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'quizlive';
    $view['settings'] = quizliveSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = quizliveLoad($db, (int)$room['id']);
    $view['quizlive'] = null;
    if (!$g) return $view;
    $now = microtime(true);
    $open = $g['phase'] === 'question';
    $me = [];
    foreach ($view['players'] as $p) {
        if ($p['device_id'] !== (int)$device['id'] || !in_array($p['id'], $g['order'], true)) continue;
        $a = $g['answers'][(string)$p['id']] ?? null;
        $me[] = ['player_id' => $p['id'], 'answered' => $a !== null, 'choice' => $a['c'] ?? null];
    }
    $q = null;
    if ($g['status'] === 'play' && $g['q']) {
        $row = $g['qs'][$g['n'] - 1];
        $q = ['text' => $row['q'], 'options' => $row['o'], 'time' => $g['q']['time'], 'left' => $open ? max(0, round($g['q']['deadline'] - $now, 1)) : 0];
    }
    $board = [];
    foreach ($g['order'] as $p) $board[] = ['id' => (int)$p, 'points' => (int)($g['points'][(string)$p] ?? 0)];
    usort($board, fn($a, $b) => $b['points'] <=> $a['points'] ?: $a['id'] <=> $b['id']);
    $view['quizlive'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'n' => $g['n'], 'total' => count($g['qs']),
        'rules' => $g['rules'], 'order' => $g['order'], 'board' => $board,
        'answered' => array_map('intval', array_keys($g['answers'])),
        'q' => $q,
        'reveal' => $open || !$g['reveal'] ? null : array_merge($g['reveal'], ['answers' => (object)$g['reveal']['answers'], 'gains' => (object)$g['reveal']['gains']]),   // {} not [] when empty
        'next_left' => $g['phase'] === 'reveal' ? max(0, round($g['next_at'] - $now, 1)) : null,
        'result' => $g['result'], 'me' => $me,
        'set' => $view['is_host'] && $g['status'] !== 'play' ? $g['qs'] : null,   // the host wrote it: only the host reads it back to edit
    ];
    return $view;
}

/** For the admin LIVE panel (admin only): the question with the right answer, what everybody chose and the points. */
function quizliveLiveInfo(PDO $db, int $roomId): ?array {
    $g = quizliveLoad($db, $roomId);
    if (!$g) return null;
    $row = $g['status'] === 'play' ? ($g['qs'][$g['n'] - 1] ?? null) : null;
    return ['status' => $g['status'], 'phase' => $g['phase'], 'n' => $g['n'], 'total' => count($g['qs']), 'q' => $row,
        'answers' => (object)array_map(fn($a) => $a['c'], $g['answers']), 'points' => (object)$g['points']];
}
