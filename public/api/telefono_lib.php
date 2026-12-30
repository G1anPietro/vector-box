<?php
// public/api/telefono_lib.php — "Telefono senza fili" (Broken telephone), on the shared rooms of spia.php (game "telefono").
// One JSON state per room (table telefono_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Everybody writes a sentence; the sentences go round the table and everybody, at the same time, draws the sentence or describes the drawing they
// were handed, seeing ONLY the last page of that chain. Then the chains are read in front of everybody and the best pages get hearts.
// Player i has chain (i - step) in hand, so nobody meets the same chain twice (steps <= players). A page nobody made in time is a "skip": the next
// player works on the last real page. SECRET: a page goes only to the phone that has to work on it, until the reading reaches it.
// The strokes are not in the state: one row of telefono_draws per drawing, asked for once by its number (GET spia.php?action=page&id=, no write lock).
// Bank of ideas: lib/telefono-q.json, one row each: [it, en, es, fr, de] (written for this site).

const TELEFONO_MIN_PLAYERS = 3;
const TELEFONO_MAX_PLAYERS = 12;
const TELEFONO_TEXT = 90;
const TELEFONO_GRACE = 3;           // seconds after the clock for the pages the phones send by themselves at zero
const TELEFONO_STROKES = 600;
const TELEFONO_POINTS = 12000;
const TELEFONO_READ = ['text' => 5, 'draw' => 8, 'last' => 40];   // the reading goes on by itself; the host can be faster

function telefonoDefaultSettings(): array {
    return ['steps' => 6, 'time' => 90];
}

function telefonoSanitizeSettings(array $in, array $base): array {
    $s = array_merge(telefonoDefaultSettings(), array_intersect_key($base, telefonoDefaultSettings()));
    foreach (['steps' => [4, 6, 8], 'time' => [0, 60, 90, 120]] as $k => $ok) if (in_array($in[$k] ?? null, $ok, true)) $s[$k] = $in[$k];
    return $s;
}

function telefonoBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/telefono-q.json'), true) ?: [];
    return $bank;
}

function telefonoLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM telefono_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function telefonoSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO telefono_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function telefonoActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

/** The chain this player has in hand at this step. */
function telefonoChain(array $g, int $pid): int {
    $n = count($g['order']);
    return (array_search($pid, $g['order'], true) - $g['step'] + $n) % $n;
}

/** What this player has to do now: ['kind' => write | draw | describe, 'from' => the page to work on], or null. */
function telefonoTask(array $g, int $pid): ?array {
    if ($g['phase'] !== 'make' || in_array($pid, $g['done'], true) || !in_array($pid, telefonoActive($g), true)) return null;
    $real = array_filter($g['chains'][telefonoChain($g, $pid)], fn($p) => $p['k'] !== 'skip');
    $from = $real ? end($real) : null;
    return ['kind' => !$from ? 'write' : ($from['k'] === 'draw' ? 'describe' : 'draw'), 'from' => $from];
}

function telefonoPut(array &$g, int $pid, array $page): void {
    $g['chains'][telefonoChain($g, $pid)][] = ['p' => $pid] + $page + ['likes' => []];
    $g['done'][] = $pid;
}

function telefonoClock(array $g): ?float {
    if (!$g['rules']['time']) return null;
    $draws = array_filter(telefonoActive($g), fn($p) => telefonoTask($g, $p)['kind'] === 'draw');
    return microtime(true) + $g['rules']['time'] / ($draws ? 1 : 2);   // half the time for a sentence
}

/** Everybody passes on what they have: whoever has made nothing leaves an empty page (at the first step, one of their ideas). */
function telefonoCloseStep(array &$g): void {
    foreach (array_diff($g['order'], $g['done']) as $pid) {
        telefonoPut($g, $pid, $g['step'] === 0 ? ['k' => 'text', 'q' => $g['ideas'][(string)$pid][0]] : ['k' => 'skip']);
    }
    $g['done'] = [];
    if (++$g['step'] < $g['steps']) { $g['ends_at'] = telefonoClock($g); return; }
    $g['phase'] = 'show';
    $g['ends_at'] = null;
    $g['at'] = [0, 0];
    $g['next_at'] = microtime(true) + telefonoReadTime($g);
}

/** The place of the next page to read, or null after the last one. */
function telefonoAfter(array $g): ?array {
    [$c, $n] = $g['at'];
    if (isset($g['chains'][$c][$n + 1])) return [$c, $n + 1];
    return isset($g['chains'][$c + 1]) ? [$c + 1, 0] : null;
}

function telefonoReadTime(array $g): float {
    [$c, $n] = $g['at'];
    if (!isset($g['chains'][$c][$n + 1])) return TELEFONO_READ['last'];
    return TELEFONO_READ[$g['chains'][$c][$n]['k'] === 'draw' ? 'draw' : 'text'];
}

function telefonoNextPage(array &$g): void {
    $to = telefonoAfter($g);
    if (!$to) { telefonoEnd($g, 'done'); return; }
    $g['at'] = $to;
    $g['next_at'] = microtime(true) + telefonoReadTime($g);
}

function telefonoEnd(array &$g, string $reason): void {
    $hearts = array_fill_keys($g['order'], 0);
    foreach ($g['chains'] as $chain) foreach ($chain as $page) $hearts[$page['p']] += count($page['likes']);
    $top = max($hearts);
    arsort($hearts);
    $g['status'] = $g['phase'] = 'ended';
    $g['result'] = ['reason' => $reason, 'rows' => array_map(fn($p, $n) => ['p' => $p, 'n' => $n], array_keys($hearts), $hearts), 'winners' => $top > 0 ? array_keys($hearts, $top, true) : []];
}

/** Advances what the clock or the last page closes. Returns true when the state changed. */
function telefonoTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play') return false;
    $now = $now ?? microtime(true);
    if ($g['phase'] === 'show') {
        if ($now < $g['next_at']) return false;
        telefonoNextPage($g);
        return true;
    }
    if (array_diff(telefonoActive($g), $g['done']) && ($g['ends_at'] === null || $now < $g['ends_at'] + TELEFONO_GRACE)) return false;
    telefonoCloseStep($g);
    return true;
}

function telefonoStart(PDO $db, array $room): ?string {
    $players = spiaPlayers($db, (int)$room['id']);
    $n = count($players);
    if ($n < TELEFONO_MIN_PLAYERS) return 'need_players_telefono';
    if ($n > TELEFONO_MAX_PLAYERS) return 'too_many_telefono';
    if (count(array_unique(array_column($players, 'device_id'))) < $n) return 'one_phone_each';
    $s = telefonoSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $prev = telefonoLoad($db, (int)$room['id']);
    $free = array_values(array_diff(array_keys(telefonoBank()), $prev['used'] ?? []));
    $used = $prev['used'] ?? [];
    if (count($free) < 3 * $n) { $used = []; $free = array_keys(telefonoBank()); }
    if (count($free) < 3 * $n) return 'no_questions';
    $order = spiaShuffle(array_map(fn($p) => (int)$p['id'], $players));
    $ideas = array_chunk(array_slice(spiaShuffle($free), 0, 3 * $n), 3);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'phase' => 'make', 'rules' => $s, 'order' => $order, 'gone' => [],
        'chains' => array_fill(0, $n, []), 'step' => 0, 'steps' => min($n, $s['steps']), 'done' => [], 'ideas' => array_combine(array_map('strval', $order), $ideas),
        'used' => array_merge($used, ...$ideas), 'ends_at' => null, 'at' => null, 'next_at' => null, 'result' => null,
    ];
    $g['ends_at'] = telefonoClock($g);
    $db->prepare('DELETE FROM telefono_draws WHERE room_id = :r')->execute([':r' => $room['id']]);
    telefonoSave($db, (int)$room['id'], $g);
    return null;
}

function telefonoPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, telefonoActive($g), true)) return;
    $g['gone'][] = $pid;
    if ($g['phase'] !== 'make') return;
    if (count(telefonoActive($g)) < 2) telefonoEnd($g, 'too_few');
    else telefonoTick($g);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function telefonoHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = telefonoLoad($db, (int)$room['id']);
    if ($g && telefonoTick($g)) telefonoSave($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';
    if (in_array($action, ['page', 'like'], true)) {
        $pid = (int)($in['player_id'] ?? 0);
        if (!in_array($pid, telefonoOnPhone($db, $room, $device), true)) return 'not_your_player';
        if (!$playing) return 'not_now';
        if (!in_array($pid, telefonoActive($g), true)) return 'you_are_out';
    }

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = telefonoSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return telefonoStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            telefonoEnd($g, 'host_ended');
            break;
        case 'next':   // the host does not wait: the step is closed, or the next page is read. `at` is what the phone was showing: a late press does nothing
            if (!$isHost) return 'host_only';
            if (!$playing) return 'not_now';
            if (($in['at'] ?? null) !== ($g['phase'] === 'make' ? $g['step'] : $g['at'])) return true;
            if ($g['phase'] === 'make') telefonoCloseStep($g); else telefonoNextPage($g);
            break;
        case 'page':
            $task = telefonoTask($g, $pid);
            if (!$task || ($in['step'] ?? null) !== $g['step']) return 'not_now';
            if ($task['kind'] === 'draw') {
                $clean = disegnaCleanOps($in['ops'] ?? null, TELEFONO_STROKES, TELEFONO_POINTS);
                if (!$clean) return 'bad_strokes';
                $db->prepare('INSERT INTO telefono_draws (room_id, ops) VALUES (:r, :o)')->execute([':r' => $room['id'], ':o' => json_encode($clean[0])]);
                telefonoPut($g, $pid, ['k' => 'draw', 'd' => (int)$db->lastInsertId()]);
            } else {
                $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', TELEFONO_TEXT);
                if ($text === '') return 'bad_answer';
                telefonoPut($g, $pid, ['k' => 'text', 't' => $text]);
            }
            break;
        case 'like':
            [$c, $n] = [$in['chain'] ?? null, $in['n'] ?? null];
            if ($g['phase'] !== 'show' || !is_int($c) || !is_int($n) || !telefonoIsOut($g, $c, $n)) return 'not_now';
            $page = &$g['chains'][$c][$n];
            if ($page['k'] === 'skip' || $page['p'] === $pid) return 'bad_target';
            $page['likes'] = array_values(array_diff($page['likes'], [$pid]));
            if (!empty($in['on'])) $page['likes'][] = $pid;
            unset($page);
            break;
        case 'blank':   // moderation: the host takes a page out of the reading
            if (!$isHost) return 'host_only';
            [$c, $n] = [$in['chain'] ?? null, $in['n'] ?? null];
            if (!$playing || $g['phase'] !== 'show' || !is_int($c) || !is_int($n) || !telefonoIsOut($g, $c, $n)) return 'not_now';
            $g['chains'][$c][$n] = ['p' => $g['chains'][$c][$n]['p'], 'k' => 'skip', 'likes' => []];
            break;
        default:
            return null;
    }
    telefonoTick($g);
    telefonoSave($db, (int)$room['id'], $g);
    return true;
}

function telefonoOnPhone(PDO $db, array $room, array $device): array {
    return array_map(fn($p) => (int)$p['id'], array_values(array_filter(spiaPlayers($db, (int)$room['id']), fn($p) => (int)$p['device_id'] === (int)$device['id'])));
}

/** Everybody may see this page: the reading has reached it, or the match is over. */
function telefonoIsOut(array $g, int $c, int $n): bool {
    if (!isset($g['chains'][$c][$n])) return false;
    return $g['phase'] === 'ended' || ($g['phase'] === 'show' && ([$c, $n] <=> $g['at']) <= 0);
}

/** The strokes of one drawing, for whoever may see it: $device null = a television. */
function telefonoDrawing(PDO $db, array $room, ?array $device, int $id): ?array {
    $g = $room['game'] === 'telefono' ? telefonoLoad($db, (int)$room['id']) : null;
    if (!$g) return null;
    $may = false;
    foreach ($g['chains'] as $c => $chain) foreach ($chain as $n => $page) if (($page['d'] ?? 0) === $id) $may = telefonoIsOut($g, $c, $n);
    if (!$may && $device) foreach (telefonoOnPhone($db, $room, $device) as $pid) $may = $may || (telefonoTask($g, $pid)['from']['d'] ?? 0) === $id;
    if (!$may) return null;
    $st = $db->prepare('SELECT ops FROM telefono_draws WHERE id = :i AND room_id = :r');
    $st->execute([':i' => $id, ':r' => $room['id']]);
    return ['success' => true, 'ops' => json_decode((string)$st->fetchColumn(), true) ?: []];
}

/** A page for the phones: {p, k, t (text), tr (an idea of ours, in the five languages), d (number of the drawing), n (hearts), mine (given by this phone)}. */
function telefonoPage(array $page, array $mine): array {
    return ['p' => $page['p'], 'k' => $page['k'], 't' => $page['t'] ?? null, 'tr' => isset($page['q']) ? telefonoBank()[$page['q']] : null, 'd' => $page['d'] ?? null,
        'n' => count($page['likes']), 'mine' => (bool)array_intersect($page['likes'], $mine)];
}

/** What one phone may see: of the chains, only the page it has to work on, until they are read. */
function telefonoView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'telefono';
    $view['settings'] = telefonoSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = telefonoLoad($db, (int)$room['id']);
    $view['telefono'] = null;
    if (!$g) return $view;
    $mine = array_values(array_intersect(array_column(array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']), 'id'), telefonoActive($g)));
    $me = $mine[0] ?? null;      // one phone each
    $task = $me ? telefonoTask($g, $me) : null;
    $pages = fn(int $c) => array_map(fn($p) => telefonoPage($p, $mine), array_values(array_filter($g['chains'][$c], fn($n) => telefonoIsOut($g, $c, $n), ARRAY_FILTER_USE_KEY)));
    $end = $g['phase'] === 'make' ? $g['ends_at'] : ($g['phase'] === 'show' ? $g['next_at'] : null);
    $view['telefono'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'rules' => $g['rules'], 'order' => $g['order'], 'active' => telefonoActive($g),
        'step' => $g['step'], 'steps' => $g['steps'], 'done' => $g['done'], 'left' => $end === null ? null : max(0, round($end - microtime(true), 1)),
        'at' => $g['phase'] === 'show' ? $g['at'] : null, 'length' => $g['phase'] === 'show' ? count($g['chains'][$g['at'][0]]) : null, 'total' => count($g['chains']),
        'pages' => $g['phase'] === 'show' ? $pages($g['at'][0]) : [], 'chains' => $g['phase'] === 'ended' ? array_map($pages, array_keys($g['chains'])) : null,
        'result' => $g['result'], 'me' => $me,
        'task' => $task ? ['kind' => $task['kind'], 'page' => $task['from'] ? array_diff_key(telefonoPage($task['from'], []), ['p' => 1, 'n' => 1, 'mine' => 1]) : null,
            'ideas' => $task['kind'] === 'write' ? array_map(fn($i) => telefonoBank()[$i], $g['ideas'][(string)$me]) : null] : null,
    ];
    return $view;
}

/** For the admin LIVE panel (admin only): every chain so far, the written pages in full and only the fact that there is a drawing. */
function telefonoLiveInfo(PDO $db, int $roomId): ?array {
    $g = telefonoLoad($db, $roomId);
    return $g ? ['status' => $g['status'], 'phase' => $g['phase'], 'step' => $g['step'] + 1, 'steps' => $g['steps'], 'done' => $g['done'],
        'chains' => array_map(fn($c) => array_map(fn($p) => telefonoPage($p, []), $c), $g['chains'])] : null;
}
