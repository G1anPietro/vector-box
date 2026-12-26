<?php
// public/api/scritto_lib.php — "Who wrote it?" (Chi l'ha scritto?), on the shared rooms of spia.php (game "scritto").
// One JSON state per room (table scritto_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Every round has a question and everybody writes a short answer without a name. At most SCRITTO_SHOWN answers go on (first those of whoever has been
// shown least), in random order: for each one everybody taps who wrote it, the author too, who pretends. Then they are revealed one after the other:
// 1 point to who guessed, 1 to the author for each person who chose somebody else. Two equal answers are one answer with two authors.
// SECRET: whose an answer is (`by`). It comes out only with its reveal, and the reveals start when ALL the answers of the round have been guessed: one at a
// time the last ones would be known by exclusion. The author must choose like the others, and the phones get how many have chosen, never who: a player
// missing from the list would be the author. Only the author's own phone is told (`me.own`).
// One phone for everybody (`solo`): each player gets it twice, to write and to guess all the answers of the others in one go.
// Bank: lib/scritto-q.json, rows [it, en, es, fr, de]. New rows go at the end: a match remembers the number.

const SCRITTO_MIN_PLAYERS = 3;
const SCRITTO_MAX_PLAYERS = 16;
const SCRITTO_SHOWN = 6;
const SCRITTO_TEXT_MAX = 80;
const SCRITTO_ROUNDS = [3, 4, 6, 8];   // three rounds of six answers are enough for sixteen players to be shown once

function scrittoSanitizeSettings(array $in, array $base): array {
    $s = array_merge(['rounds' => 4], array_intersect_key($base, ['rounds' => 1]));
    if (in_array($in['rounds'] ?? null, SCRITTO_ROUNDS, true)) $s['rounds'] = $in['rounds'];
    return $s;
}

function scrittoBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/scritto-q.json'), true) ?: [];
    return $bank;
}

function scrittoLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM scritto_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function scrittoSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO scritto_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function scrittoActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

/** The players still here who wrote something this round: the names to choose among. In the order of the table, never in the order they wrote. */
function scrittoWriters(array $g): array {
    return array_values(array_filter(scrittoActive($g), fn($p) => isset($g['texts'][(string)$p])));
}

function scrittoQuestion(array &$g): void {
    if (!$g['deck']) { $g['deck'] = array_keys(scrittoBank()); shuffle($g['deck']); }
    $g['q'] = array_shift($g['deck']);
    $g['texts'] = $g['items'] = [];
    $g['k'] = 0;
    $g['phase'] = 'write';
    $g['step']++;
}

/** Chooses the answers of this round (whoever has been shown least comes first) and shuffles them. */
function scrittoDeal(array &$g): void {
    $who = scrittoWriters($g);
    shuffle($who);
    usort($who, fn($a, $b) => $g['shown'][(string)$a] <=> $g['shown'][(string)$b]);
    $items = [];
    foreach ($who as $p) {
        $text = $g['texts'][(string)$p];
        $key = preg_replace('/[^\p{L}\p{N}]+/u', '', function_exists('mb_strtolower') ? mb_strtolower($text, 'UTF-8') : strtolower($text)) ?: $text;   // "Boh." and "boh" are the same answer
        if (!isset($items[$key]) && count($items) >= SCRITTO_SHOWN) continue;
        $items[$key] ??= ['text' => $text, 'by' => [], 'votes' => []];
        $items[$key]['by'][] = $p;
        $g['shown'][(string)$p]++;
    }
    $g['items'] = array_values($items);
    shuffle($g['items']);
    $g['k'] = 0;
    $g['phase'] = 'guess';
    $g['step']++;
}

/** Item k comes out with its author, and its points are given. */
function scrittoReveal(array &$g, int $k): void {
    $g['phase'] = 'reveal';
    $g['k'] = $k;
    $g['step']++;
    $x = $g['items'][$k];
    foreach ($x['votes'] as $p => $target) {
        if (in_array($p, $x['by'], true)) continue;   // the author was pretending
        $right = in_array($target, $x['by'], true);
        foreach ($right ? [$p] : $x['by'] as $to) {
            $g['scores'][(string)$to]++;
            $g[$right ? 'right' : 'fooled'][(string)$to]++;
        }
    }
}

/** Which answers a player still has to guess now. */
function scrittoTodo(array $g, int $pid): array {
    if ($g['phase'] !== 'guess' || !in_array($pid, scrittoActive($g), true)) return [];
    $items = $g['solo'] ? array_filter($g['items'], fn($x) => !in_array($pid, $x['by'], true)) : array_intersect_key($g['items'], [$g['k'] => 1]);
    return array_keys(array_filter($items, fn($x) => !isset($x['votes'][(string)$pid])));
}

/** Goes on when nobody is missing. */
function scrittoAdvance(array &$g): void {
    if ($g['status'] !== 'play') return;
    if ($g['phase'] === 'write' && count(scrittoWriters($g)) === count(scrittoActive($g))) scrittoDeal($g);
    while ($g['phase'] === 'guess') {
        if ($g['k'] >= count($g['items'])) scrittoGuessed($g);
        elseif (array_filter(scrittoActive($g), fn($p) => scrittoTodo($g, $p))) return;
        elseif ($g['solo']) scrittoGuessed($g);
        else { $g['k']++; $g['step']++; }
    }
}

function scrittoGuessed(array &$g): void {
    if ($g['items']) scrittoReveal($g, 0); else scrittoNextRound($g);
}

function scrittoNextRound(array &$g): void {
    if ($g['round'] >= $g['rules']['rounds']) { scrittoEnd($g, 'done'); return; }
    $g['round']++;
    scrittoQuestion($g);
}

function scrittoEnd(array &$g, string $reason): void {
    $g['status'] = $g['phase'] = 'ended';
    $rows = array_map(fn($p) => ['p' => $p, 'pts' => $g['scores'][(string)$p], 'right' => $g['right'][(string)$p], 'fooled' => $g['fooled'][(string)$p]], scrittoActive($g));
    usort($rows, fn($a, $b) => $b['pts'] <=> $a['pts']);
    $top = $rows[0]['pts'] ?? 0;
    $g['result'] = ['reason' => $reason, 'rows' => $rows, 'winners' => $top > 0 ? array_column(array_filter($rows, fn($r) => $r['pts'] === $top), 'p') : []];
}

/** Is there one phone for all the players? */
function scrittoSolo(array $g, array $players): bool {
    $active = scrittoActive($g);
    return count(array_unique(array_map(fn($p) => (int)$p['device_id'], array_filter($players, fn($p) => in_array((int)$p['id'], $active, true))))) === 1;
}

function scrittoStart(PDO $db, array $room): ?string {
    $all = spiaPlayers($db, (int)$room['id']);
    $players = array_map(fn($p) => (int)$p['id'], $all);
    if (count($players) < SCRITTO_MIN_PLAYERS) return 'need_players_scritto';
    if (count($players) > SCRITTO_MAX_PLAYERS) return 'too_many_scritto';
    if (!scrittoBank()) return 'no_questions';
    shuffle($players);
    $zero = array_fill_keys(array_map('strval', $players), 0);
    $prev = scrittoLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'rules' => scrittoSanitizeSettings([], json_decode($room['settings'], true) ?: []),
        'order' => $players, 'gone' => [], 'round' => 1, 'step' => 0, 'scores' => $zero, 'right' => $zero, 'fooled' => $zero, 'shown' => $zero,
        'deck' => $prev['deck'] ?? [], 'result' => null,   // the questions already seen in this room do not come back in the next match
    ];
    $g['solo'] = scrittoSolo($g, $all);
    scrittoQuestion($g);
    scrittoSave($db, (int)$room['id'], $g);
    return null;
}

/** Somebody comes in while the others play: they write, or guess, at once. */
function scrittoPlayerJoined(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || in_array($pid, $g['order'], true)) return;
    $g['order'][] = $pid;
    foreach (['scores', 'right', 'fooled', 'shown'] as $k) $g[$k][(string)$pid] = 0;
}

/** Whoever leaves takes away their answers that are not out yet; who had chosen them chooses again. */
function scrittoPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, scrittoActive($g), true)) return;
    $g['gone'][] = $pid;
    if (count(scrittoActive($g)) < SCRITTO_MIN_PLAYERS) { scrittoEnd($g, 'too_few'); return; }
    unset($g['texts'][(string)$pid]);
    $guess = $g['phase'] === 'guess';
    $before = count($g['items']);
    foreach ($g['items'] as $i => &$x) {
        if ($guess || $i > $g['k']) $x['by'] = array_values(array_diff($x['by'], [$pid]));   // the ones already out stay as they are
        if ($guess && ($g['solo'] || $i === $g['k'])) $x['votes'] = array_filter($x['votes'], fn($t, $p) => $t !== $pid && $p !== $pid, ARRAY_FILTER_USE_BOTH);
    }
    unset($x);
    $gone = array_keys(array_filter($g['items'], fn($x) => !$x['by']));
    $g['k'] -= count(array_filter($gone, fn($i) => $i < $g['k']));
    $g['items'] = array_values(array_diff_key($g['items'], array_flip($gone)));
    if (count($g['items']) !== $before) $g['step']++;
    scrittoAdvance($g);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function scrittoHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = scrittoLoad($db, (int)$room['id']);
    $playing = $g && $g['status'] === 'play';
    $players = spiaPlayers($db, (int)$room['id']);
    $mine = array_map(fn($p) => (int)$p['id'], array_filter($players, fn($p) => (int)$p['device_id'] === (int)$device['id']));
    if ($playing) $g['solo'] = scrittoSolo($g, $players);
    $pid = (int)($in['player_id'] ?? 0);

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = scrittoSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return scrittoStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            scrittoEnd($g, 'host_ended');
            break;
        case 'exclude':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            if (!in_array($pid, scrittoActive($g), true)) return 'bad_target';
            scrittoPlayerLeft($g, $pid);
            break;
        case 'write':
            if (!$playing || $g['phase'] !== 'write') return 'not_now';
            if (!in_array($pid, $mine, true) || !in_array($pid, scrittoActive($g), true)) return 'not_your_player';
            if (isset($g['texts'][(string)$pid])) return 'already_wrote';
            $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', SCRITTO_TEXT_MAX);
            if ($text === '') return 'text_empty';
            $g['texts'][(string)$pid] = $text;
            break;
        case 'vote':   // may be changed until everybody has chosen
            if (!$playing || $g['phase'] !== 'guess') return 'not_now';
            if (!in_array($pid, $mine, true) || !in_array($pid, scrittoActive($g), true)) return 'not_your_player';
            $i = $in['item'] ?? null;
            if (!is_int($i) || !isset($g['items'][$i])) return 'bad_target';
            if (!$g['solo'] && $i !== $g['k']) return 'not_now';
            if (!in_array($in['target'] ?? null, array_diff(scrittoWriters($g), [$pid]), true)) return 'bad_target';
            $g['items'][$i]['votes'][(string)$pid] = $in['target'];
            break;
        case 'swap':   // another question, for everybody
            if (!$isHost) return 'host_only';
            if (!$playing || $g['phase'] !== 'write') return 'not_now';
            scrittoQuestion($g);
            break;
        case 'next':   // any player goes on after a reveal; the host goes on without who does not write or choose
            if (!$playing) return 'not_now';
            if (isset($in['step']) && $in['step'] !== $g['step']) return true;   // a second press: the game has already moved on
            if (!$isHost && ($g['phase'] !== 'reveal' || !array_intersect($mine, scrittoActive($g)))) return 'not_your_turn';
            if ($g['phase'] === 'write') {
                if (count(scrittoWriters($g)) < 2) return 'need_answers';
                scrittoDeal($g);
            } elseif ($g['phase'] === 'guess') {
                if ($g['solo']) $g['k'] = count($g['items']); else { $g['k']++; $g['step']++; }
            } elseif ($g['k'] + 1 < count($g['items'])) scrittoReveal($g, $g['k'] + 1);
            else scrittoNextRound($g);
            break;
        default:
            return null;
    }
    scrittoAdvance($g);
    scrittoSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: an answer when its turn comes, its author and the choices only after its reveal. */
function scrittoView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'scritto';
    $view['settings'] = scrittoSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = scrittoLoad($db, (int)$room['id']);
    $view['scritto'] = null;
    if (!$g) return $view;
    $k = $g['k'];
    $guess = $g['phase'] === 'guess';
    $now = $guess && !$g['solo'] ? $g['items'][$k] : null;
    $me = [];
    foreach ($view['players'] as $p) {
        $id = $p['id'];
        if ($p['device_id'] !== (int)$device['id'] || !in_array($id, $g['order'], true)) continue;
        $me[] = ['player_id' => $id, 'active' => in_array($id, scrittoActive($g), true), 'text' => $g['texts'][(string)$id] ?? null, 'todo' => scrittoTodo($g, $id),
            'own' => $now !== null && in_array($id, $now['by'], true), 'vote' => $now['votes'][(string)$id] ?? null];
    }
    $items = [];
    foreach ($g['items'] as $i => $x) {
        $open = $g['phase'] === 'reveal' && $i <= $k;
        $items[] = $open || ($guess && ($g['solo'] || $i === $k)) ? ['text' => $x['text'], 'by' => $open ? $x['by'] : null,
            'votes' => $open ? (object)array_diff_key($x['votes'], array_flip($x['by'])) : null] : null;
    }
    $view['scritto'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'total' => $g['rules']['rounds'], 'rules' => $g['rules'], 'step' => $g['step'],
        'order' => $g['order'], 'active' => scrittoActive($g), 'scores' => $g['scores'], 'solo' => $g['solo'], 'q' => scrittoBank()[$g['q']],
        'wrote' => $g['phase'] === 'write' ? scrittoWriters($g) : [], 'names' => $guess ? scrittoWriters($g) : [], 'items' => $items, 'k' => $k,
        'done' => $now !== null ? count($now['votes']) : 0, 'me' => $me, 'result' => $g['result'],
    ];
    return $view;
}

/** For the admin LIVE panel: whose every answer is. */
function scrittoLiveInfo(PDO $db, int $roomId): ?array {
    $g = scrittoLoad($db, $roomId);
    if (!$g) return null;
    return array_intersect_key($g, ['status' => 1, 'phase' => 1, 'round' => 1, 'scores' => 1]) + ['q' => scrittoBank()[$g['q']], 'texts' => (object)$g['texts'],
        'text' => $g['items'][$g['k']]['text'] ?? null, 'votes' => (object)($g['items'][$g['k']]['votes'] ?? [])];
}
