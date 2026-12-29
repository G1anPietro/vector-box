<?php
// public/api/disegna_lib.php — "Disegna e indovina" (Draw and guess), on the shared rooms of spia.php (game "disegna").
// One JSON state per room (table disegna_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// One player at a time picks one of three words and draws it with a finger, the others write what it is. The faster the answer, the more the
// points; the drawer gets the average of the others' points. While the time runs some letters of the word come out. One phone each.
// The DRAWING is not in the state: each batch of strokes is a row of disegna_strokes, and the phones ask only for the rows after the last one
// they have (GET spia.php?action=draw&turn=&since=, read only, no write lock). `beat` goes up when everybody has to read the state again.
// SECRET: the word goes only to the drawer's phone until the turn is over. A right answer, or one that nearly is, is never shown to the others.
// Bank: lib/disegna-q.json, one row per word: [it, en, es, fr, de] (written for this site).

const DISEGNA_MIN_PLAYERS = 3;
const DISEGNA_MAX_PLAYERS = 12;
const DISEGNA_CHOOSE_SECONDS = 15;
const DISEGNA_REVEAL_SECONDS = 8;
const DISEGNA_LANGS = ['it', 'en', 'es', 'fr', 'de'];
const DISEGNA_FEED = 12;            // guesses kept for the list under the drawing
const DISEGNA_COLORS = 9;           // 0 = the rubber (paper), then eight colours (js/disegna/tela.js)
const DISEGNA_SIZES = 3;
const DISEGNA_BATCH_OPS = 40;       // strokes, undos and clears in one request
const DISEGNA_BATCH_POINTS = 800;
const DISEGNA_TURN_POINTS = 15000;  // on the sheet at one time ("clear" starts again from zero)
const DISEGNA_TURN_ROWS = 400;

function disegnaDefaultSettings(): array {
    return ['rounds' => 2, 'time' => 80, 'lang' => 'it'];
}

function disegnaSanitizeSettings(array $in, array $base): array {
    $s = array_merge(disegnaDefaultSettings(), array_intersect_key($base, disegnaDefaultSettings()));
    foreach (['rounds' => [1, 2, 3], 'time' => [60, 80, 100], 'lang' => DISEGNA_LANGS] as $k => $ok) if (in_array($in[$k] ?? null, $ok, true)) $s[$k] = $in[$k];
    return $s;
}

function disegnaBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/disegna-q.json'), true) ?: [];
    return $bank;
}

function disegnaLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM disegna_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function disegnaSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO disegna_games (room_id, state, beat, updated_at) VALUES (:r, :s, :b, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, beat = excluded.beat, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':b' => $g['beat'], ':t' => time()]);
}

function disegnaActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

/** The word of this turn in the language of the room. */
function disegnaWord(array $g, ?int $i = null): string {
    return (string)(disegnaBank()[$i ?? $g['w']][array_search($g['rules']['lang'], DISEGNA_LANGS, true)] ?? '');
}

/** An answer or a word without accents, articles, spaces and punctuation. */
function disegnaNorm(string $s): string {
    return str_replace(' ', '', indovinaNorm(textCut($s, 60)));
}

/** 'right' (in any of the five languages), 'near' (one letter wrong, or the word inside a longer text, in any of them) or 'no'. */
function disegnaJudge(array $g, string $text): string {
    $x = disegnaNorm($text);
    $near = false;
    foreach (disegnaBank()[$g['w']] as $word) {
        $w = disegnaNorm($word);
        if ($w === $x) return 'right';
        $near = $near || str_contains(' ' . indovinaNorm($text) . ' ', ' ' . indovinaNorm($word) . ' ') || (strlen($w) > 3 && levenshtein($x, $w) === 1);
    }
    return $near ? 'near' : 'no';
}

/** The word as the others see it: "_" for a hidden letter. A third of the letters at most (three) come out, at 40, 60 and 80% of the time. */
function disegnaMask(array $g, float $now): string {
    $chars = preg_split('//u', disegnaWord($g), -1, PREG_SPLIT_NO_EMPTY);
    $gone = 1 - ($g['ends_at'] - $now) / $g['rules']['time'];
    $open = array_slice($g['hint'], 0, min(max(0, (int)floor($gone * 5) - 1), 3, intdiv(count($g['hint']), 3)));
    foreach ($chars as $i => $c) if (preg_match('/\pL/u', $c) && !in_array($i, $open, true)) $chars[$i] = '_';
    return implode('', $chars);
}

function disegnaEnd(array &$g, string $reason): void {
    $g['status'] = $g['phase'] = 'ended';
    $g['beat']++;
    $rows = array_map(fn($p) => ['p' => $p, 'pts' => $g['scores'][(string)$p]], disegnaActive($g));
    usort($rows, fn($a, $b) => $b['pts'] <=> $a['pts']);
    $top = $rows[0]['pts'] ?? 0;
    $g['result'] = ['reason' => $reason, 'rows' => $rows, 'winners' => $top > 0 ? array_column(array_filter($rows, fn($r) => $r['pts'] === $top), 'p') : []];
}

/** The next player still here chooses among three words; after the last turn the match ends. */
function disegnaNextTurn(array &$g): void {
    do { $g['turn']++; } while (isset($g['turns'][$g['turn']]) && in_array($g['turns'][$g['turn']], $g['gone'], true));
    if (!isset($g['turns'][$g['turn']])) { disegnaEnd($g, 'done'); return; }
    $free = array_values(array_diff(array_keys(disegnaBank()), $g['used']));
    if (count($free) < 3) { $g['used'] = []; $free = array_keys(disegnaBank()); }
    $g['opts'] = array_slice(spiaShuffle($free), 0, 3);
    $g['tid']++;
    $g['beat']++;
    $g['phase'] = 'choose';
    $g['w'] = null;
    $g['got'] = $g['near'] = $g['feed'] = [];
    $g['last'] = null;
    $g['next_at'] = microtime(true) + DISEGNA_CHOOSE_SECONDS;
}

function disegnaPick(array &$g, int $k): void {
    $g['w'] = $g['used'][] = $g['opts'][$k];
    $letters = array_filter(preg_split('//u', disegnaWord($g), -1, PREG_SPLIT_NO_EMPTY), fn($c) => preg_match('/\pL/u', $c));
    $g['hint'] = spiaShuffle(array_keys($letters));
    $g['phase'] = 'draw';
    $g['ends_at'] = microtime(true) + $g['rules']['time'];
    $g['beat']++;
}

/** Closes the turn: the word comes out, the points are given. $why: all | time | left | skip. */
function disegnaCloseTurn(array &$g, string $why): void {
    $drawer = $g['turns'][$g['turn']];
    $gain = $g['got'];
    $guessers = count(array_diff(disegnaActive($g), [$drawer]));
    if ($gain && !in_array($drawer, $g['gone'], true)) $gain[(string)$drawer] = (int)round(array_sum($gain) / max(1, $guessers));
    foreach ($gain as $p => $n) $g['scores'][(string)$p] += $n;
    $g['last'] = ['word' => disegnaWord($g), 'drawer' => $drawer, 'why' => $why, 'gain' => (object)$gain];
    $g['phase'] = 'reveal';
    $g['next_at'] = microtime(true) + DISEGNA_REVEAL_SECONDS;
    $g['beat']++;
}

/** Advances what the clock or the last answer closes. Returns true when the state changed. */
function disegnaTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play') return false;
    $now = $now ?? microtime(true);
    if ($g['phase'] === 'draw') {
        $all = !array_diff(disegnaActive($g), [$g['turns'][$g['turn']]], array_keys($g['got']));
        if (!$all && $now < $g['ends_at']) return false;
        disegnaCloseTurn($g, $all ? 'all' : 'time');
        return true;
    }
    if ($now < $g['next_at']) return false;
    if ($g['phase'] === 'choose') disegnaPick($g, random_int(0, 2));
    else disegnaNextTurn($g);
    return true;
}

function disegnaStart(PDO $db, array $room): ?string {
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) < DISEGNA_MIN_PLAYERS) return 'need_players_disegna';
    if (count($players) > DISEGNA_MAX_PLAYERS) return 'too_many_disegna';
    if (count(array_unique(array_column($players, 'device_id'))) < count($players)) return 'one_phone_each';
    if (count(disegnaBank()) < 3) return 'no_questions';
    $s = disegnaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $order = array_map(fn($p) => (int)$p['id'], $players);
    $prev = disegnaLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'phase' => 'choose', 'rules' => $s, 'order' => $order, 'gone' => [],
        'scores' => array_fill_keys(array_map('strval', $order), 0), 'turns' => array_merge(...array_fill(0, $s['rounds'], spiaShuffle($order))),
        'turn' => -1, 'tid' => (int)($prev['tid'] ?? 0), 'beat' => (int)($prev['beat'] ?? 0), 'used' => $prev['used'] ?? [],
        'opts' => [], 'w' => null, 'hint' => [], 'got' => [], 'near' => [], 'feed' => [], 'last' => null, 'ends_at' => null, 'next_at' => null, 'result' => null,
    ];
    disegnaNextTurn($g);
    disegnaSave($db, (int)$room['id'], $g);
    return null;
}

function disegnaPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, disegnaActive($g), true)) return;
    $g['gone'][] = $pid;
    unset($g['got'][(string)$pid]);
    if (count(disegnaActive($g)) < 2) { disegnaEnd($g, 'too_few'); return; }
    if ($g['turns'][$g['turn']] !== $pid || $g['phase'] === 'reveal') { disegnaTick($g); return; }
    if ($g['phase'] === 'choose') disegnaNextTurn($g);
    else disegnaCloseTurn($g, 'left');
}

/**
 * The strokes of one request, checked: [id, colour, thickness, "points"], "u" (undo) or "c" (clear). Points: two characters each (the step from
 * the one before, -31..31) or "_" and four characters (an absolute place on the 1024 x 1024 sheet), see js/disegna/tela.js.
 * Returns [ops, number of points], or null when anything is not right.
 */
function disegnaCleanOps($raw, int $maxOps = DISEGNA_BATCH_OPS, int $maxPoints = DISEGNA_BATCH_POINTS): ?array {
    if (!is_array($raw) || !array_is_list($raw) || !$raw || count($raw) > $maxOps) return null;
    $points = 0;
    $in = fn($v, int $n) => is_int($v) && $v >= 0 && $v < $n;
    foreach ($raw as $op) {
        if ($op === 'u' || $op === 'c') continue;
        if (!is_array($op) || !array_is_list($op) || count($op) !== 4 || !is_string($op[3])) return null;
        if (!$in($op[0], 10000) || !$in($op[1], DISEGNA_COLORS) || !$in($op[2], DISEGNA_SIZES)) return null;
        if (strlen($op[3]) > 5 * $maxPoints || !preg_match('/^_[A-Za-z0-9.-]{4}(?:[A-Za-z0-9.-]{2}|_[A-Za-z0-9.-]{4})*+$/D', $op[3])) return null;
        $far = substr_count($op[3], '_');
        $points += $far + intdiv(strlen($op[3]) - 5 * $far, 2);
    }
    return $points > $maxPoints ? null : [$raw, $points];
}

/** Adds one batch to the drawing of this turn. Returns an error code or null. */
function disegnaAddStrokes(PDO $db, int $roomId, int $tid, $raw): ?string {
    $clean = disegnaCleanOps($raw);
    if (!$clean) return 'bad_strokes';
    [$ops, $points] = $clean;
    $wiped = array_search('c', array_reverse($ops, true), true);   // the last "clear" of the batch: nothing before it matters any more
    if ($wiped !== false) $ops = array_slice($ops, $wiped);
    else {
        $st = $db->prepare('SELECT COUNT(*) AS n, COALESCE(SUM(pts), 0) AS pts FROM disegna_strokes WHERE room_id = :r AND turn = :t');
        $st->execute([':r' => $roomId, ':t' => $tid]);
        $sum = $st->fetch();
        if ((int)$sum['n'] >= DISEGNA_TURN_ROWS || (int)$sum['pts'] + $points > DISEGNA_TURN_POINTS) return 'sheet_full';
    }
    $db->prepare('INSERT INTO disegna_strokes (room_id, turn, pts, ops) VALUES (:r, :t, :p, :o)')
       ->execute([':r' => $roomId, ':t' => $tid, ':p' => $points, ':o' => json_encode($ops)]);
    $db->prepare('DELETE FROM disegna_strokes WHERE room_id = :r AND (turn < :t OR id < :id)')
       ->execute([':r' => $roomId, ':t' => $tid, ':id' => $wiped !== false ? (int)$db->lastInsertId() : 0]);
    return null;
}

/** The part of the drawing after row $since, and the beat of the match. Everybody in the room may see a drawing: nothing here is secret. */
function disegnaStrokesSince(PDO $db, int $roomId, int $tid, int $since): array {
    $st = $db->prepare('SELECT beat FROM disegna_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $beat = (int)$st->fetchColumn();
    $st = $db->prepare('SELECT id, ops FROM disegna_strokes WHERE room_id = :r AND turn = :t AND id > :s ORDER BY id');
    $st->execute([':r' => $roomId, ':t' => $tid, ':s' => $since]);
    $ops = [];
    foreach ($st->fetchAll() as $row) {
        $since = (int)$row['id'];
        array_push($ops, ...json_decode($row['ops'], true));
    }
    return ['success' => true, 'beat' => $beat, 'n' => $since, 'ops' => $ops];
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function disegnaHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = disegnaLoad($db, (int)$room['id']);
    if ($g && disegnaTick($g)) disegnaSave($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';
    $drawer = $playing ? $g['turns'][$g['turn']] : null;
    $mine = array_map(fn($p) => (int)$p['id'], array_filter(spiaPlayers($db, (int)$room['id']), fn($p) => (int)$p['device_id'] === (int)$device['id']));

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = disegnaSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return disegnaStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            disegnaEnd($g, 'host_ended');
            break;
        case 'next':   // the host does not wait: a word at random, the turn closed, the next player
            if (!$isHost) return 'host_only';
            if (!$playing) return 'not_now';
            if ($g['phase'] === 'choose') disegnaPick($g, random_int(0, 2));
            elseif ($g['phase'] === 'draw') disegnaCloseTurn($g, 'skip');
            else disegnaNextTurn($g);
            break;
        case 'pick':
            if (!$playing || $g['phase'] !== 'choose') return 'not_now';
            if (!in_array($drawer, $mine, true)) return 'not_your_turn';
            if (!is_int($in['choice'] ?? null) || !isset($g['opts'][$in['choice']])) return 'bad_target';
            disegnaPick($g, $in['choice']);
            break;
        case 'strokes':
            if (!$playing || $g['phase'] !== 'draw' || ($in['turn'] ?? null) !== $g['tid']) return 'not_now';
            if (!in_array($drawer, $mine, true)) return 'not_your_turn';
            return disegnaAddStrokes($db, (int)$room['id'], $g['tid'], $in['ops'] ?? null) ?? true;
        case 'guess':
            if (!$playing || $g['phase'] !== 'draw') return 'not_now';
            $pid = (int)($in['player_id'] ?? 0);
            if (!in_array($pid, $mine, true)) return 'not_your_player';
            if (!in_array($pid, disegnaActive($g), true)) return 'you_are_out';
            if (in_array($drawer, $mine, true)) return 'drawer_cant_guess';   // also for another player on the drawer's phone: the word is on that screen
            if (isset($g['got'][(string)$pid])) return 'already_answered';
            $text = spiaCleanText(is_string($in['text'] ?? null) ? $in['text'] : '', 40);
            if (disegnaNorm($text) === '') return 'bad_answer';
            $how = disegnaJudge($g, $text);
            unset($g['near'][(string)$pid]);
            if ($how === 'near') { $g['near'][(string)$pid] = $text; break; }
            if ($how === 'right') {
                $g['got'][(string)$pid] = 20 + (int)round(80 * max(0, $g['ends_at'] - microtime(true)) / $g['rules']['time']);
                $g['beat']++;
            }
            $g['feed'][] = $how === 'right' ? ['p' => $pid, 'ok' => true] : ['p' => $pid, 'text' => $text];
            $g['feed'] = array_slice($g['feed'], -DISEGNA_FEED);
            break;
        default:
            return null;
    }
    disegnaTick($g);
    disegnaSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: the word (or the three to choose from) only when the drawer is on it. */
function disegnaView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'disegna';
    $view['settings'] = disegnaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = disegnaLoad($db, (int)$room['id']);
    $view['disegna'] = null;
    if (!$g) return $view;
    $now = microtime(true);
    $ph = $g['phase'];
    $drawer = $ph === 'ended' ? null : $g['turns'][$g['turn']];
    $mine = array_column(array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']), 'id');
    $draws = in_array($drawer, $mine, true);
    $me = [];
    foreach (array_intersect($mine, disegnaActive($g)) as $pid) {
        $got = isset($g['got'][(string)$pid]);
        $me[] = ['player_id' => $pid, 'drawer' => $pid === $drawer, 'got' => $got, 'can_guess' => $ph === 'draw' && !$draws && !$got, 'near' => $ph === 'draw' ? ($g['near'][(string)$pid] ?? null) : null];
    }
    $view['disegna'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $ph, 'rules' => $g['rules'], 'order' => $g['order'], 'active' => disegnaActive($g),
        'turn' => min($g['turn'] + 1, count($g['turns'])), 'turns' => count($g['turns']), 'tid' => $g['tid'], 'beat' => $g['beat'], 'drawer' => $drawer,
        'scores' => (object)$g['scores'], 'got' => array_map('intval', array_keys($g['got'])), 'feed' => $g['feed'],
        'mask' => $ph === 'draw' ? disegnaMask($g, $now) : null,
        'left' => $ph === 'ended' ? null : max(0, round(($ph === 'draw' ? $g['ends_at'] : $g['next_at']) - $now, 1)),
        'choices' => $ph === 'choose' && $draws ? array_map(fn($i) => disegnaWord($g, $i), $g['opts']) : null,
        'word' => $ph === 'draw' && $draws ? disegnaWord($g) : null,
        'last' => $ph === 'reveal' ? $g['last'] : null, 'result' => $g['result'], 'me' => $me,
    ];
    return $view;
}

/** For the admin LIVE panel: the word, who draws, who has got it. */
function disegnaLiveInfo(PDO $db, int $roomId): ?array {
    $g = disegnaLoad($db, $roomId);
    if (!$g) return null;
    return ['status' => $g['status'], 'phase' => $g['phase'], 'turn' => $g['turn'] + 1, 'turns' => count($g['turns']), 'drawer' => $g['turns'][$g['turn']] ?? null,
        'word' => $g['w'] !== null ? disegnaWord($g) : null, 'got' => (object)$g['got'], 'scores' => (object)$g['scores']];
}
