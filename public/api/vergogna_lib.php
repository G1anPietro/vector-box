<?php
// public/api/vergogna_lib.php — "Carte senza vergogna" (Cards Without Shame), on the shared rooms of spia.php (game "vergogna").
// One JSON state per room (table vergogna_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Everybody holds 7 white cards. Every round one player in turn is the judge and a black card with one or two gaps is on the table: the others
// play the white cards that fill it, in secret. When all have played (or the time is up: the missing ones are skipped) the answers are shown to
// everybody in a random order, without names, and the judge picks the best one: its player scores 1. Only the winner's name comes out, the other
// answers stay anonymous. As it starts there are no points to reach and no clock (goal 0, time 0): everybody takes their time, the host skips who is missing and
// says when they are done. With a goal the first one with those points wins; with a clock three rounds in a row without a point end the match.
// Cards: lib/vergogna-q.json, {black: [[deck, it, en, es, fr, de], ...], white: [...]}, deck 0 = always, 1 = the news (setting "news"), 2 = 18+ (setting "adult", on until the host turns it off), from 3 on = what only one country understands: its politicians, crimes and TV (VERGOGNA_DECKS; the page turns on the ones of the language it is read in), "world" = the absurd things that really happen all over the world and "meme" = the memes of the internet (both on at the start). A match
// keeps the NUMBERS of the cards: add new ones at the end of their list. Each phone gets the five languages and shows its own.
// People's cards: table vergogna_cards, numbered VERGOGNA_OWN + id, one language only. The ones of the room are always in its matches; the ones an
// admin approved (api/vergogna_carte.php) are in the matches of whoever reads the site in their language. With the setting "write" cards are written
// during the match too: a white one instead of a card of the hand, the black one by the judge before anybody has played.

const VERGOGNA_MIN_PLAYERS = 3;
const VERGOGNA_HAND = 10;
const VERGOGNA_SWAPS = 4;
const VERGOGNA_JUDGE_SECONDS = 60;
const VERGOGNA_REVEAL_SECONDS = 12;
const VERGOGNA_IDLE_ROUNDS = 3;
const VERGOGNA_LANGS = ['it', 'en', 'es', 'fr', 'de'];
const VERGOGNA_DECKS = ['always', 'news', 'adult', 'italy', 'spain', 'france', 'germany', 'uk', 'usa', 'world', 'meme'];   // the number of a deck is its place here, its name is its setting
const VERGOGNA_OWN = 1000000;
const VERGOGNA_ROOM_CARDS = 300;

function vergognaDefaultSettings(): array {
    return ['goal' => 0, 'time' => 0, 'news' => true, 'adult' => true, 'world' => true, 'meme' => true, 'write' => false] + array_fill_keys(array_slice(VERGOGNA_DECKS, 3), false);
}

function vergognaSanitizeSettings(array $in, array $base): array {
    $s = array_merge(vergognaDefaultSettings(), array_intersect_key($base, vergognaDefaultSettings()));
    if (isset($in['goal']) && in_array($in['goal'], [0, 3, 5, 7, 10], true)) $s['goal'] = $in['goal'];
    if (isset($in['time']) && in_array($in['time'], [0, 45, 60, 90], true)) $s['time'] = $in['time'];
    foreach (['write', ...array_slice(VERGOGNA_DECKS, 1)] as $k) $s[$k] = isset($in[$k]) && is_bool($in[$k]) ? $in[$k] : (bool)$s[$k];
    return $s;
}

/** The cards (read once per request). */
function vergognaBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/vergogna-q.json'), true) ?: ['black' => [], 'white' => []];
    return $bank;
}

/** The numbers of the cards of the site that are dealt: all but the ones the admin took out (api/vergogna_carte.php). */
function vergognaDealt(PDO $db, string $kind): array {
    $st = $db->prepare("SELECT card FROM vergogna_marks WHERE kind = :k AND mark = 'off'");
    $st->execute([':k' => $kind]);
    $off = array_flip($st->fetchAll(PDO::FETCH_COLUMN));
    return array_filter(vergognaBank()[$kind], fn($c) => !isset($off[$c[2]]));
}

/** A card in the five languages. */
function vergognaText(string $kind, int $i): array {
    if ($i < VERGOGNA_OWN) return array_combine(VERGOGNA_LANGS, array_slice(vergognaBank()[$kind][$i] ?? [0, '?', '?', '?', '?', '?'], 1, 5));
    static $own = [];
    if (!isset($own[$i])) {
        $st = getDbConnection()->prepare('SELECT text FROM vergogna_cards WHERE id = :i');
        $st->execute([':i' => $i - VERGOGNA_OWN]);
        $own[$i] = (string)($st->fetchColumn() ?: '?');
    }
    return array_fill_keys(VERGOGNA_LANGS, $own[$i]);
}

/** A card as somebody typed it, cleaned; null when it cannot be one. Any run of underscores is a gap: a white card has none, a black one at most two. */
function vergognaClean(string $kind, string $text): ?string {
    $text = preg_replace('/[\x00-\x1F\x7F\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', $text) ?? '';
    $text = trim(preg_replace(['/_{2,}/', '/\s+/u'], ['____', ' '], $text));
    $n = textLength($text);
    $gaps = substr_count($text, '____');
    if ($n < 2 || $n > ($kind === 'black' ? 130 : 80) || $gaps > ($kind === 'black' ? 2 : 0) || trim($text, '_ .?!') === '') return null;
    return $text;
}

/** The numbers of the people's cards for a match: [the ones of the room, the approved ones of the decks that are on]. */
function vergognaOwn(PDO $db, int $roomId, string $kind, array $decks): array {
    $st = $db->prepare("SELECT id, room_id, text FROM vergogna_cards WHERE kind = :k AND (room_id = :r OR (status = 'ok' AND lang = :l AND deck IN (" . implode(',', $decks) . '))) ORDER BY room_id = :r DESC, id');
    $st->execute([':k' => $kind, ':r' => $roomId, ':l' => uiLang()]);
    $out = [[], []];
    $seen = [];   // a card written again during a match is one card
    foreach ($st->fetchAll() as $c) {
        if (isset($seen[$c['text']])) continue;
        $seen[$c['text']] = true;
        $out[(int)$c['room_id'] === $roomId ? 0 : 1][] = VERGOGNA_OWN + (int)$c['id'];
    }
    return $out;
}

/** Keeps a card somebody wrote and returns its number. One that was already written somewhere does not go to the admin again. */
function vergognaKeep(PDO $db, int $roomId, int $deviceId, string $kind, string $text): int {
    $db->prepare("INSERT INTO vergogna_cards (room_id, device_id, kind, text, lang, status, created_at)
                  VALUES (:r, :d, :k, :t, :l, CASE WHEN EXISTS (SELECT 1 FROM vergogna_cards WHERE kind = :k AND text = :t) THEN 'no' ELSE 'new' END, :n)")
       ->execute([':r' => $roomId, ':d' => $deviceId, ':k' => $kind, ':t' => $text, ':l' => uiLang(), ':n' => time()]);
    return VERGOGNA_OWN + (int)$db->lastInsertId();
}

function vergognaRoomFull(PDO $db, int $roomId): bool {
    $st = $db->prepare('SELECT COUNT(*) FROM vergogna_cards WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    return (int)$st->fetchColumn() >= VERGOGNA_ROOM_CARDS;
}

/** How many cards every deck has, for the settings: [[black, white], ...] with the approved ones in this language; the cards of the room are counted apart. */
function vergognaDeckSizes(PDO $db, int $roomId): array {
    $n = array_fill(0, count(VERGOGNA_DECKS), [0, 0]);
    foreach (['black', 'white'] as $k => $kind) foreach (vergognaDealt($db, $kind) as $c) $n[$c[0]][$k]++;
    $st = $db->prepare("SELECT deck, kind, COUNT(*) AS n FROM vergogna_cards WHERE status = 'ok' AND lang = :l AND room_id != :r GROUP BY deck, kind");
    $st->execute([':l' => uiLang(), ':r' => $roomId]);
    foreach ($st->fetchAll() as $c) $n[(int)$c['deck']][$c['kind'] === 'black' ? 0 : 1] += (int)$c['n'];
    return $n;
}

/** What the waiting room shows: how many cards the room has written, and the ones of this phone. */
function vergognaRoomCards(PDO $db, int $roomId, int $deviceId): array {
    $st = $db->prepare('SELECT id, device_id, kind, text FROM vergogna_cards WHERE room_id = :r ORDER BY id');
    $st->execute([':r' => $roomId]);
    $all = [];
    foreach ($st->fetchAll() as $c) $all[$c['kind'] . $c['text']] ??= $c;
    $mine = array_filter($all, fn($c) => (int)$c['device_id'] === $deviceId);
    return ['n' => count($all), 'mine' => array_map(fn($c) => ['id' => (int)$c['id'], 'kind' => $c['kind'], 'text' => $c['text']], array_values($mine))];
}

/** How many white cards a black one wants: its gaps, or one when it is a question. */
function vergognaPick(int $black): int {
    return max(1, substr_count(vergognaText('black', $black)['en'], '____'));
}

function vergognaLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM vergogna_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function vergognaSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO vergogna_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function vergognaEvent(array &$g, array $ev): void {
    $ev['id'] = ++$g['event_seq'];
    $ev['round'] = $g['round'];
    $g['events'][] = $ev;
    if (count($g['events']) > 40) $g['events'] = array_slice($g['events'], -40);
}

function vergognaActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

/** Who plays white cards this round: everybody but the judge. */
function vergognaPlayers(array $g): array {
    return array_values(array_diff(vergognaActive($g), [$g['judge']]));
}

function vergognaShuffle(array $a): array {
    for ($i = count($a) - 1; $i > 0; $i--) { $j = random_int(0, $i); [$a[$i], $a[$j]] = [$a[$j], $a[$i]]; }
    return $a;
}

/** The next card of a deck ('black' | 'white'); an empty deck is made again from its used cards. */
function vergognaDraw(array &$g, string $kind): ?int {
    if (!$g['deck'][$kind]) { $g['deck'][$kind] = vergognaShuffle($g['used'][$kind]); $g['used'][$kind] = []; }
    return array_pop($g['deck'][$kind]);
}

/** Fills a hand: ten cards, fewer when the decks that are on do not have ten for each player. */
function vergognaFill(array &$g, int $pid): void {
    $all = count($g['deck']['white']) + count($g['used']['white']) + array_sum(array_map('count', $g['hands']));
    $size = min(VERGOGNA_HAND, intdiv($all, count(vergognaActive($g))));
    while (count($g['hands'][(string)$pid]) < $size && ($c = vergognaDraw($g, 'white')) !== null) $g['hands'][(string)$pid][] = $c;
}

/** The clock of a phase; a match without time has none (deadline null). */
function vergognaClock(array $g, int $seconds, float $now): array {
    return $g['rules']['time'] ? ['time' => $seconds, 'deadline' => $now + $seconds] : ['time' => 0, 'deadline' => null];
}

function vergognaEnd(array &$g, string $reason): void {
    $g['status'] = 'ended';
    $g['phase'] = 'ended';
    $rows = array_map(fn($p) => ['p' => $p, 'pts' => $g['scores'][(string)$p]], vergognaActive($g));
    usort($rows, fn($a, $b) => $b['pts'] <=> $a['pts']);
    $top = $rows[0]['pts'] ?? 0;
    $g['result'] = ['reason' => $reason, 'rows' => $rows, 'winners' => $top > 0 ? array_column(array_filter($rows, fn($r) => $r['pts'] === $top), 'p') : []];
    vergognaEvent($g, ['t' => 'end']);
}

/** Next round: the cards on the table are used, the hands are full again, the next player in the order is the judge. */
function vergognaStartRound(array &$g, ?float $now = null): void {
    $now = $now ?? microtime(true);
    $g['round']++;
    foreach ($g['plays'] as $cards) array_push($g['used']['white'], ...$cards);
    if ($g['black'] !== null) $g['used']['black'][] = $g['black'];
    $active = vergognaActive($g);
    $at = (int)array_search($g['judge'], $g['order'], true);   // the first judge is set by vergognaStart()
    do { $at = ($at + 1) % count($g['order']); } while (!in_array($g['order'][$at], $active, true));
    $g['judge'] = $g['order'][$at];
    $g['black'] = vergognaDraw($g, 'black');
    $g['plays'] = []; $g['show'] = []; $g['swaps'] = []; $g['reveal'] = null; $g['next_at'] = null;
    foreach ($active as $p) vergognaFill($g, $p);
    $g['q'] = vergognaClock($g, (int)$g['rules']['time'], $now);
    $g['phase'] = 'play';
    vergognaEvent($g, ['t' => 'round', 'n' => $g['round'], 'p' => $g['judge']]);
}

/** The cards are down: the judge sees them in a random order. */
function vergognaStartJudge(array &$g, ?float $now = null): void {
    $now = $now ?? microtime(true);
    $g['show'] = vergognaShuffle(array_map('intval', array_keys($g['plays'])));
    if (!$g['show']) { vergognaResolve($g, null, $now); return; }
    $g['q'] = vergognaClock($g, VERGOGNA_JUDGE_SECONDS, $now);
    $g['phase'] = 'judge';
}

/** The round is decided: $idx = the chosen answer in g['show'], null = nobody played or the judge did not choose. */
function vergognaResolve(array &$g, ?int $idx, ?float $now = null): void {
    $now = $now ?? microtime(true);
    $winner = $idx === null ? null : $g['show'][$idx];
    if ($winner === null) {
        $g['idle']++;
        vergognaEvent($g, ['t' => 'none']);
    } else {
        $g['idle'] = 0;
        $g['scores'][(string)$winner]++;
        vergognaEvent($g, ['t' => 'win', 'p' => $winner]);
    }
    $over = $winner !== null && $g['rules']['goal'] && $g['scores'][(string)$winner] >= $g['rules']['goal'];
    $g['reveal'] = ['p' => $winner, 'i' => $idx, 'last' => $over || ($g['rules']['time'] && $g['idle'] >= VERGOGNA_IDLE_ROUNDS)];
    $g['phase'] = 'reveal';
    $g['next_at'] = $g['rules']['time'] ? $now + VERGOGNA_REVEAL_SECONDS : null;
}

/** The judge has chosen: counts the white cards of the site that were on the table (the ones people wrote are not counted). */
function vergognaCount(PDO $db, array $g, int $winner): void {
    if (count($g['show']) < 2) return;   // one answer wins whatever it says
    $st = $db->prepare('INSERT INTO vergogna_wins (card, played, won, due) VALUES (:c, 1, :w, :d)
                        ON CONFLICT(card) DO UPDATE SET played = played + 1, won = won + excluded.won, due = due + excluded.due');
    foreach ($g['show'] as $pid) {
        foreach ($g['plays'][(string)$pid] as $c) {
            if ($c < VERGOGNA_OWN && isset(vergognaBank()['white'][$c])) $st->execute([':c' => vergognaText('white', $c)['en'], ':w' => (int)($pid === $winner), ':d' => 1 / count($g['show'])]);
        }
    }
}

/** After the reveal: another round or the standings. */
function vergognaNext(array &$g, ?float $now = null): void {
    if ($g['reveal']['last']) vergognaEnd($g, $g['reveal']['p'] !== null ? 'finished' : 'idle');
    else vergognaStartRound($g, $now);
}

/** Advances the clock-driven parts. Returns true when the state changed (the caller saves it). */
function vergognaTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play') return false;
    $now = $now ?? microtime(true);
    $late = fn($at) => $at !== null && $now >= $at;
    if ($g['phase'] === 'play') {
        $all = !array_filter(vergognaPlayers($g), fn($p) => !isset($g['plays'][(string)$p]));
        if ($late($g['q']['deadline']) || $all) { vergognaStartJudge($g, $now); return true; }
    } elseif ($g['phase'] === 'judge') {
        if ($late($g['q']['deadline'])) { vergognaResolve($g, null, $now); return true; }
    } elseif ($g['phase'] === 'reveal' && $late($g['next_at'])) {
        vergognaNext($g, $now);
        return true;
    }
    return false;
}

function vergognaStart(PDO $db, array $room): ?string {
    $s = vergognaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) < VERGOGNA_MIN_PLAYERS) return 'need_players_vergogna';
    $order = vergognaShuffle(array_map(fn($p) => (int)$p['id'], $players));
    $decks = array_keys(array_filter(VERGOGNA_DECKS, fn($d) => $d === 'always' || $s[$d]));
    // the cards the room has written come out early (the end of the list is drawn first): among hundreds nobody would see them
    $deck = function (string $kind, int $early) use ($db, $room, $decks): array {
        [$ours, $approved] = vergognaOwn($db, (int)$room['id'], $kind, $decks);
        $ours = vergognaShuffle($ours);
        $rest = array_splice($ours, 20);   // a room that writes a lot still sees the other cards
        $all = vergognaShuffle(array_merge(array_keys(array_filter(vergognaDealt($db, $kind), fn($c) => in_array($c[0], $decks, true))), $approved, $rest));
        return $ours ? array_merge(array_slice($all, 0, -$early), vergognaShuffle(array_merge(array_slice($all, -$early), $ours))) : $all;
    };
    $black = $deck('black', 4);
    if (!$black) return 'no_questions';
    $prev = vergognaLoad($db, (int)$room['id']);
    $keys = array_map('strval', $order);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1,
        'status' => 'play', 'phase' => 'play', 'rules' => $s, 'order' => $order, 'gone' => [],
        'deck' => ['black' => $black, 'white' => $deck('white', VERGOGNA_HAND * count($order))], 'used' => ['black' => [], 'white' => []],
        'hands' => array_fill_keys($keys, []), 'scores' => array_fill_keys($keys, 0),
        'round' => 0, 'judge' => end($order), 'black' => null, 'plays' => [], 'show' => [], 'swaps' => [], 'q' => null, 'reveal' => null, 'next_at' => null, 'idle' => 0,
        'events' => [], 'event_seq' => (int)($prev['event_seq'] ?? 0), 'result' => null,
    ];
    vergognaEvent($g, ['t' => 'start']);
    vergognaStartRound($g);
    vergognaSave($db, (int)$room['id'], $g);
    return null;
}

/** A player leaves or is excluded: their cards go to the used ones. Without its judge a round starts again with the next one. */
function vergognaPlayerLeft(array &$g, int $pid, string $ev = 'left'): void {
    if ($g['status'] !== 'play' || !in_array($pid, vergognaActive($g), true)) return;
    $k = (string)$pid;
    $g['gone'][] = $pid;
    array_push($g['used']['white'], ...$g['hands'][$k]);
    $g['hands'][$k] = [];
    if ($g['phase'] === 'play' && isset($g['plays'][$k])) { array_push($g['used']['white'], ...$g['plays'][$k]); unset($g['plays'][$k]); }   // on the table it stays: no gap says whose it was
    vergognaEvent($g, ['t' => $ev, 'p' => $pid]);
    if (count(vergognaActive($g)) < VERGOGNA_MIN_PLAYERS) { vergognaEnd($g, 'too_few'); return; }
    if ($g['phase'] !== 'reveal' && $g['judge'] === $pid) vergognaStartRound($g);
}

/** Somebody comes in while the others play: a full hand and zero points, in this round when it still waits for the cards, or in the next one. */
function vergognaPlayerJoined(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || in_array($pid, $g['order'], true)) return;
    $g['order'][] = $pid;
    $g['scores'][(string)$pid] = 0;
    $g['hands'][(string)$pid] = [];
    vergognaFill($g, $pid);
    vergognaEvent($g, ['t' => 'joined', 'p' => $pid]);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function vergognaHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = vergognaLoad($db, (int)$room['id']);
    if ($g && vergognaTick($g)) vergognaSave($db, (int)$room['id'], $g);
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
            $new = vergognaSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'card_add':
            $many = is_array($in['cards'] ?? null);   // the cards saved on a phone, all together: the ones that cannot come in are left out
            foreach ($many ? array_slice($in['cards'], 0, 100) : [$in] as $c) {
                $kind = is_array($c) && ($c['kind'] ?? '') === 'black' ? 'black' : 'white';
                $text = vergognaClean($kind, is_array($c) && is_string($c['text'] ?? null) ? $c['text'] : '');
                $error = null;
                if ($text === null) $error = 'bad_card';
                else {
                    $st = $db->prepare('SELECT 1 FROM vergogna_cards WHERE room_id = :r AND kind = :k AND text = :t');
                    $st->execute([':k' => $kind, ':t' => $text, ':r' => $room['id']]);
                    if ($st->fetchColumn()) $error = 'card_exists';
                    elseif (vergognaRoomFull($db, (int)$room['id'])) $error = 'too_many_cards';
                }
                if ($error !== null && !$many) return $error;
                if ($error === null) vergognaKeep($db, (int)$room['id'], (int)$device['id'], $kind, $text);
            }
            return true;
        case 'card_remove':
            if ($playing) return 'round_running';   // it may be in a hand
            $db->prepare("DELETE FROM vergogna_cards WHERE room_id = :r AND device_id = :d AND status != 'ok'
                          AND (kind, text) = (SELECT kind, text FROM vergogna_cards WHERE id = :i AND room_id = :r AND device_id = :d)")
               ->execute([':i' => (int)($in['id'] ?? 0), ':r' => $room['id'], ':d' => $device['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return vergognaStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            vergognaEnd($g, $g['rules']['goal'] ? 'host_ended' : 'finished');
            break;
        case 'next':
            $free = $playing && !$g['rules']['time'] && array_filter(vergognaActive($g), $own);   // without a clock any player goes on
            if (!$isHost && !$free) return 'host_only';
            if (!$playing || $g['phase'] !== 'reveal') return 'not_now';
            vergognaNext($g);
            break;
        case 'skip':   // without a clock: on without who has not played, or without the choice of the judge. "phase" is what the host saw: a double tap does not skip both
            if (!$isHost) return 'host_only';
            if (!$playing || $g['rules']['time'] || !in_array($g['phase'], ['play', 'judge'], true) || ($in['phase'] ?? '') !== $g['phase']) return 'not_now';
            if ($g['phase'] === 'play') vergognaStartJudge($g);
            else vergognaResolve($g, null);
            break;
        case 'exclude':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            $pid = $in['player_id'] ?? null;
            if (!is_int($pid) || !in_array($pid, vergognaActive($g), true)) return 'bad_target';
            vergognaPlayerLeft($g, $pid, 'excluded');
            break;
        case 'play':
            if (!$playing || $g['phase'] !== 'play') return 'not_now';
            $pid = $own($in['player_id'] ?? 0);
            if ($pid === null) return 'not_your_player';
            $k = (string)$pid;
            if (!in_array($pid, vergognaActive($g), true)) return 'you_are_out';
            if ($pid === $g['judge']) return 'judge_waits';
            if (isset($g['plays'][$k])) return 'already_played';
            if (isset($in['black']) && $in['black'] !== $g['black']) return 'black_changed';   // the judge wrote another one meanwhile
            $cards = $in['cards'] ?? null;
            if (!is_array($cards) || !array_is_list($cards) || count($cards) !== vergognaPick($g['black'])) return 'bad_cards';
            foreach ($cards as $i => $c) {
                if (is_int($c) ? !in_array($c, $g['hands'][$k], true) : !is_string($c) || empty($g['rules']['write'])) return 'bad_cards';
                if (is_string($c) && ($cards[$i] = vergognaClean('white', $c)) === null) return 'bad_card';
            }
            if (count(array_unique($cards)) !== count($cards)) return 'bad_cards';
            foreach ($cards as $i => $c) {
                if (!is_string($c)) continue;
                if (vergognaRoomFull($db, (int)$room['id'])) return 'too_many_cards';
                $cards[$i] = vergognaKeep($db, (int)$room['id'], (int)$device['id'], 'white', $c);
            }
            $g['plays'][$k] = $cards;
            $g['hands'][$k] = array_values(array_diff($g['hands'][$k], $cards));
            $v = ['votes' => $g['plays'], 'q' => $g['q']];
            if ($g['q']['deadline'] !== null) partyNextOnPhone($db, $v, (int)$device['id'], vergognaPlayers($g));
            $g['q'] = $v['q'];
            vergognaTick($g);
            break;
        case 'swap':   // other cards for the ones that are no use: up to four a round, before playing
            if (!$playing || $g['phase'] !== 'play') return 'not_now';
            $pid = $own($in['player_id'] ?? 0);
            if ($pid === null) return 'not_your_player';
            $k = (string)$pid;
            if (!in_array($pid, vergognaActive($g), true)) return 'you_are_out';
            if ($pid === $g['judge']) return 'judge_waits';
            if (isset($g['plays'][$k])) return 'already_played';
            $cards = $in['cards'] ?? null;
            if (!is_array($cards) || !$cards || !array_is_list($cards) || array_filter($cards, fn($c) => !is_int($c) || !in_array($c, $g['hands'][$k], true)) || count(array_unique($cards)) !== count($cards)) return 'bad_cards';
            if (count($cards) + ($g['swaps'][$k] ?? 0) > VERGOGNA_SWAPS) return 'too_many_swaps';
            $new = [];   // the new ones come out first: nobody gets back what they gave
            foreach ($cards as $_) if (($c = vergognaDraw($g, 'white')) !== null) $new[] = $c;
            $cards = array_slice($cards, 0, count($new));   // the deck is over: the rest stays in the hand
            $g['hands'][$k] = array_merge(array_values(array_diff($g['hands'][$k], $cards)), $new);
            array_push($g['used']['white'], ...$cards);
            $g['swaps'][$k] = ($g['swaps'][$k] ?? 0) + count($cards);
            break;
        case 'black':   // the judge writes the black card, as long as nobody has played on the one that came out
            if (!$playing || $g['phase'] !== 'play' || empty($g['rules']['write']) || $g['plays']) return 'not_now';
            $pid = $own($in['player_id'] ?? 0);
            if ($pid === null) return 'not_your_player';
            if ($pid !== $g['judge']) return 'not_judge';
            $text = vergognaClean('black', is_string($in['text'] ?? null) ? $in['text'] : '');
            if ($text === null) return 'bad_card';
            if (vergognaRoomFull($db, (int)$room['id'])) return 'too_many_cards';
            $g['used']['black'][] = $g['black'];
            $g['black'] = vergognaKeep($db, (int)$room['id'], (int)$device['id'], 'black', $text);
            $g['q'] = vergognaClock($g, (int)$g['rules']['time'], microtime(true));
            break;
        case 'choose':
            if (!$playing || $g['phase'] !== 'judge') return 'not_now';
            $pid = $own($in['player_id'] ?? 0);
            if ($pid === null) return 'not_your_player';
            if ($pid !== $g['judge']) return 'not_judge';
            $idx = $in['idx'] ?? null;
            if (!is_int($idx) || !isset($g['show'][$idx])) return 'bad_target';
            vergognaCount($db, $g, $g['show'][$idx]);
            vergognaResolve($g, $idx);
            break;
        default:
            return null;
    }
    vergognaSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: its own hands only, the answers without names, then the name of the winner and nobody else's. */
function vergognaView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'vergogna';
    $view['settings'] = vergognaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = vergognaLoad($db, (int)$room['id']);
    $view['vergogna'] = null;
    $view['cards'] = vergognaRoomCards($db, (int)$room['id'], (int)$device['id']) + ['decks' => vergognaDeckSizes($db, (int)$room['id'])];
    if (!$g) return $view;
    $now = microtime(true);
    $mine = array_map(fn($p) => (int)$p['id'], array_filter($view['players'], fn($p) => $p['device_id'] === (int)$device['id']));
    $phase = $g['phase'];
    $me = [];
    foreach (array_values(array_intersect($mine, $g['order'])) as $pid) {
        $k = (string)$pid;
        $me[] = [
            'player_id' => $pid, 'active' => !in_array($pid, $g['gone'], true), 'judge' => $pid === $g['judge'], 'played' => isset($g['plays'][$k]), 'swaps' => VERGOGNA_SWAPS - ($g['swaps'][$k] ?? 0),
            'hand' => array_map(fn($c) => ['c' => $c, 'text' => vergognaText('white', $c)], $g['status'] === 'play' ? $g['hands'][$k] : []),
        ];
    }
    $open = in_array($phase, ['judge', 'reveal'], true);
    $view['vergogna'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $phase, 'round' => $g['round'], 'rules' => $g['rules'],
        'order' => $g['order'], 'active' => vergognaActive($g), 'judge' => $g['judge'], 'scores' => $g['scores'],
        'black' => ['c' => $g['black'], 'text' => vergognaText('black', $g['black']), 'pick' => vergognaPick($g['black'])],
        'played' => $phase === 'play' ? array_map('intval', array_keys($g['plays'])) : [],
        'q' => in_array($phase, ['play', 'judge'], true) ? ['time' => $g['q']['time'], 'left' => $g['q']['deadline'] === null ? null : max(0, round($g['q']['deadline'] - $now, 1))] : null,
        'answers' => $open ? array_map(fn($p) => array_map(fn($c) => vergognaText('white', $c), $g['plays'][(string)$p]), $g['show']) : null,
        'reveal' => $phase === 'reveal' ? $g['reveal'] : null,
        'next_left' => $phase === 'reveal' && $g['next_at'] !== null ? max(0, round($g['next_at'] - $now, 1)) : null,
        'events' => $g['events'], 'result' => $g['result'], 'me' => $me,
    ];
    return $view;
}

/** For the admin LIVE panel: who played what (the players see it only for the winner). */
function vergognaLiveInfo(PDO $db, int $roomId): ?array {
    $g = vergognaLoad($db, $roomId);
    if (!$g) return null;
    return [
        'status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'judge' => $g['judge'], 'scores' => $g['scores'],
        'black' => vergognaText('black', $g['black']),
        'plays' => array_map(fn($cards) => array_map(fn($c) => vergognaText('white', $c), $cards), $g['plays']),
    ];
}
