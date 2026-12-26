<?php
// public/api/processo_lib.php — "The trial" (Il processo), on the shared rooms of spia.php (game "processo").
// One JSON state per room (table processo_games), changed inside the caller's BEGIN IMMEDIATE transaction.
//
// Every round has a defendant, a defence lawyer, a prosecutor and a jury (everybody else). A ridiculous charge comes out; prosecutor, lawyer and
// defendant speak in that order, aloud, with a soft clock (it never cuts anybody off: the trial goes on PROC_GRACE seconds after zero). The jury votes
// guilty or innocent, and who spoke best; a tie is innocent. If guilty, three silly sentences come out and the jury (from three jurors up) or the
// prosecutor picks one. Points: verdict won 2 (prosecutor or lawyer), best speaker 1. The roles go round in the order of the players.
// SECRET: the two evidence cards are only for whoever holds them; of the votes the phones see who has voted, never what.
// Bank: lib/processo-q.json, {charges, evidence, sentences}, each row [it, en, es, fr, de]. New rows go at the end: a match remembers the number.

const PROC_MIN_PLAYERS = 4;
const PROC_GRACE = 15;
const PROC_JURY_PICKS = 3;       // from this many jurors the jury chooses the sentence, with fewer the prosecutor does
const PROC_TIMES = [0, 30, 45, 60, 90];
const PROC_ROUNDS = [0, 3, 5, 8]; // 0 = until everybody has been the defendant

function processoSanitizeSettings(array $in, array $base): array {
    $s = array_merge(['rounds' => 0, 'time' => 45], array_intersect_key($base, ['rounds' => 1, 'time' => 1]));
    if (in_array($in['rounds'] ?? null, PROC_ROUNDS, true)) $s['rounds'] = $in['rounds'];
    if (in_array($in['time'] ?? null, PROC_TIMES, true)) $s['time'] = $in['time'];
    return $s;
}

function processoBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/processo-q.json'), true) ?: [];
    return $bank;
}

function processoLoad(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT state FROM processo_games WHERE room_id = :r');
    $st->execute([':r' => $roomId]);
    $raw = $st->fetchColumn();
    return $raw ? json_decode($raw, true) : null;
}

function processoSave(PDO $db, int $roomId, array $g): void {
    $db->prepare('INSERT INTO processo_games (room_id, state, updated_at) VALUES (:r, :s, :t)
                  ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
       ->execute([':r' => $roomId, ':s' => json_encode($g), ':t' => time()]);
}

function procActive(array $g): array {
    return array_values(array_diff($g['order'], $g['gone']));
}

/** The next player still in the match after this one, in the order of the table. */
function procAfter(array $g, int $pid): int {
    $n = count($g['order']);
    $at = (int)array_search($pid, $g['order'], true);
    do { $at = ($at + 1) % $n; } while (in_array($g['order'][$at], $g['gone'], true));
    return $g['order'][$at];
}

/** The three who speak, in the order they do: prosecutor, lawyer, defendant. */
function procSpeakers(array $g): array {
    return [$g['prosecutor'], $g['lawyer'], $g['defendant']];
}

/** Cards from a deck; a deck too short is shuffled again from the whole bank. */
function procDraw(array &$g, string $kind, int $n): array {
    if (count($g['deck'][$kind] ?? []) < $n) { $g['deck'][$kind] = array_keys(processoBank()[$kind]); shuffle($g['deck'][$kind]); }
    return array_splice($g['deck'][$kind], 0, $n);
}

/** A new charge for this defendant; the two after them are the lawyer and the prosecutor, so everybody does every role in turn. */
function procTrial(array &$g, int $defendant): void {
    $g['defendant'] = $defendant;
    $g['lawyer'] = procAfter($g, $defendant);
    $g['prosecutor'] = procAfter($g, $g['lawyer']);
    if (!in_array($defendant, $g['tried'], true)) $g['tried'][] = $defendant;
    $g['jury'] = array_values(array_diff(procActive($g), procSpeakers($g)));
    $g['charge'] = procDraw($g, 'charges', 1)[0];
    $g['evidence'] = [(string)$g['prosecutor'] => procDraw($g, 'evidence', 2), (string)$g['lawyer'] => procDraw($g, 'evidence', 2)];
    $g['step'] = 0;
    $g['deadline'] = null;
    $g['votes'] = $g['picks'] = $g['options'] = [];
    $g['verdict'] = $g['sentence'] = null;
    $g['phase'] = 'charge';
}

function procStep(array &$g, int $step): void {
    $g['step'] = $step;
    $g['phase'] = $step < 3 ? 'speech' : 'vote';
    $g['deadline'] = $step < 3 && $g['rules']['time'] ? microtime(true) + $g['rules']['time'] : null;
}

/** The keys with the most votes ([] when nobody voted). */
function procTop(array $picked): array {
    $n = array_count_values($picked);
    return $n ? array_keys($n, max($n), true) : [];
}

/** Counts the jury: more guilty than innocent, or it is innocent. Without a single vote there are no points. */
function procVerdict(array &$g): void {
    $votes = array_values($g['votes']);
    $guilty = count(array_filter($votes, fn($v) => $v['g']));
    $innocent = count($votes) - $guilty;
    $best = procTop(array_column($votes, 'b'));
    $gain = array_fill_keys($best, 1);
    if ($votes) { $won = $guilty > $innocent ? $g['prosecutor'] : $g['lawyer']; $gain[$won] = ($gain[$won] ?? 0) + 2; }
    foreach ($gain as $p => $n) $g['scores'][(string)$p] += $n;
    $g['verdict'] = ['guilty' => $guilty > $innocent, 'g' => $guilty, 'i' => $innocent, 'best' => $best, 'gain' => $gain];
    $g['phase'] = 'verdict';
    if ($guilty > $innocent) { $g['options'] = procDraw($g, 'sentences', 3); $g['phase'] = 'sentence'; }
}

/** Who picks the sentence. */
function procPickers(array $g): array {
    $jury = array_values(array_diff($g['jury'], $g['gone']));
    return count($jury) >= PROC_JURY_PICKS || in_array($g['prosecutor'], $g['gone'], true) ? $jury : [$g['prosecutor']];
}

/** The sentence with the most votes; among equals, or when nobody picked, chance decides. */
function procSentence(array &$g): void {
    $top = procTop(array_values($g['picks'])) ?: [0, 1, 2];
    $g['sentence'] = $g['options'][$top[random_int(0, count($top) - 1)]];
    $g['phase'] = 'verdict';
}

function procTotal(array $g): int {
    return $g['rules']['rounds'] ?: $g['round'] + count(array_diff(procActive($g), $g['tried']));
}

function procEnd(array &$g, string $reason): void {
    $g['status'] = $g['phase'] = 'ended';
    $g['deadline'] = null;
    $rows = array_map(fn($p) => ['p' => $p, 'pts' => $g['scores'][(string)$p]], procActive($g));
    usort($rows, fn($a, $b) => $b['pts'] <=> $a['pts']);
    $top = $rows[0]['pts'] ?? 0;
    $g['result'] = ['reason' => $reason, 'rows' => $rows, 'winners' => $top > 0 ? array_column(array_filter($rows, fn($r) => $r['pts'] === $top), 'p') : []];
}

function procNextRound(array &$g): void {
    if ($g['round'] >= procTotal($g)) { procEnd($g, 'done'); return; }
    $g['round']++;
    procTrial($g, procAfter($g, $g['defendant']));
}

/** Advances what depends on the clock or on the last vote. Returns true when the state changed. */
function processoTick(array &$g, ?float $now = null): bool {
    if ($g['status'] !== 'play') return false;
    $now = $now ?? microtime(true);
    $all = fn(array $who, array $done) => !array_filter($who, fn($p) => !isset($done[(string)$p]));
    if ($g['phase'] === 'speech' && $g['deadline'] !== null && $now >= $g['deadline'] + PROC_GRACE) procStep($g, $g['step'] + 1);
    elseif ($g['phase'] === 'vote' && $all($g['jury'], $g['votes'])) procVerdict($g);
    elseif ($g['phase'] === 'sentence' && $all(procPickers($g), $g['picks'])) procSentence($g);
    else return false;
    return true;
}

function processoStart(PDO $db, array $room): ?string {
    $players = array_map(fn($p) => (int)$p['id'], spiaPlayers($db, (int)$room['id']));
    if (count($players) < PROC_MIN_PLAYERS) return 'need_players_processo';
    if (!processoBank()) return 'no_questions';
    shuffle($players);
    $prev = processoLoad($db, (int)$room['id']);
    $g = [
        'match' => (int)($prev['match'] ?? 0) + 1, 'status' => 'play', 'phase' => 'charge',
        'rules' => processoSanitizeSettings([], json_decode($room['settings'], true) ?: []),
        'order' => $players, 'gone' => [], 'scores' => array_fill_keys(array_map('strval', $players), 0), 'round' => 1, 'tried' => [],
        'deck' => $prev['deck'] ?? [], 'result' => null,   // the cards already seen in this room do not come back in the next match
    ];
    procTrial($g, $players[0]);
    processoSave($db, (int)$room['id'], $g);
    return null;
}

/** Somebody comes in while the others play: on the jury at once, unless the jury is already voting; their turn in the dock comes last. */
function processoPlayerJoined(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || in_array($pid, $g['order'], true)) return;
    $g['order'][] = $pid;
    $g['scores'][(string)$pid] = 0;
    if (in_array($g['phase'], ['charge', 'speech'], true)) $g['jury'][] = $pid;
}

/** Before the verdict, a trial that loses one of its three speakers starts again with a new charge (the same defendant, if still here). */
function processoPlayerLeft(array &$g, int $pid): void {
    if ($g['status'] !== 'play' || !in_array($pid, procActive($g), true)) return;
    $g['gone'][] = $pid;
    if (count(procActive($g)) < PROC_MIN_PLAYERS) { procEnd($g, 'too_few'); return; }
    $g['jury'] = array_values(array_diff($g['jury'], [$pid]));
    unset($g['votes'][(string)$pid], $g['picks'][(string)$pid]);
    if (in_array($g['phase'], ['charge', 'speech', 'vote'], true) && (in_array($pid, procSpeakers($g), true) || !$g['jury'])) {
        procTrial($g, $pid === $g['defendant'] ? procAfter($g, $pid) : $g['defendant']);
    } else processoTick($g);
}

/** Room actions for the game. Returns true (handled), null (not one of its actions) or an error code. */
function processoHandle(PDO $db, array $room, array $device, bool $isHost, array $in, string $action) {
    $g = processoLoad($db, (int)$room['id']);
    if ($g && processoTick($g)) processoSave($db, (int)$room['id'], $g);
    $playing = $g && $g['status'] === 'play';
    $mine = array_map(fn($p) => (int)$p['id'], array_filter(spiaPlayers($db, (int)$room['id']), fn($p) => (int)$p['device_id'] === (int)$device['id']));
    $pid = (int)($in['player_id'] ?? 0);

    switch ($action) {
        case 'settings':
            if (!$isHost) return 'host_only';
            $new = processoSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], json_decode($room['settings'], true) ?: []);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            return true;
        case 'start':
            if (!$isHost) return 'host_only';
            if ($playing) return 'round_running';
            return processoStart($db, $room) ?? true;
        case 'end':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            procEnd($g, 'host_ended');
            break;
        case 'exclude':
            if (!$isHost) return 'host_only';
            if (!$playing) return 'no_round';
            if (!in_array($pid, procActive($g), true)) return 'bad_target';
            processoPlayerLeft($g, $pid);
            break;
        case 'next':   // the host moves things along in every phase; the prosecutor opens the trial, who speaks ends their speech, any player leaves the verdict
            if (!$playing) return 'not_now';
            if (isset($in['step']) && $in['step'] !== $g['step']) return true;   // a second press: the word has already passed on
            $may = ['charge' => [$g['prosecutor']], 'speech' => [procSpeakers($g)[min($g['step'], 2)]], 'verdict' => procActive($g)][$g['phase']] ?? [];
            if (!$isHost && !array_intersect($mine, $may)) return 'not_your_turn';
            if ($g['phase'] === 'charge') procStep($g, 0);
            elseif ($g['phase'] === 'speech') procStep($g, $g['step'] + 1);
            elseif ($g['phase'] === 'vote') procVerdict($g);
            elseif ($g['phase'] === 'sentence') procSentence($g);
            else procNextRound($g);
            break;
        case 'vote':
            if (!$playing || $g['phase'] !== 'vote') return 'not_now';
            if (!in_array($pid, $mine, true)) return 'not_your_player';
            if (!in_array($pid, $g['jury'], true)) return 'not_jury';
            if (isset($g['votes'][(string)$pid])) return 'already_voted';
            if (!is_bool($in['guilty'] ?? null) || !in_array($in['best'] ?? null, procSpeakers($g), true)) return 'bad_target';
            $g['votes'][(string)$pid] = ['g' => $in['guilty'], 'b' => $in['best']];
            break;
        case 'sentence':
            if (!$playing || $g['phase'] !== 'sentence') return 'not_now';
            if (!in_array($pid, $mine, true)) return 'not_your_player';
            if (!in_array($pid, procPickers($g), true)) return 'not_jury';
            if (isset($g['picks'][(string)$pid])) return 'already_voted';
            if (!in_array($in['pick'] ?? null, [0, 1, 2], true)) return 'bad_target';
            $g['picks'][(string)$pid] = $in['pick'];
            break;
        default:
            return null;
    }
    processoTick($g);
    processoSave($db, (int)$room['id'], $g);
    return true;
}

/** What one phone may see: the evidence of ITS OWN players only; of the votes, who has voted. */
function processoView(PDO $db, array $room, array $device, bool $adminSession): array {
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'processo';
    $view['settings'] = processoSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $g = processoLoad($db, (int)$room['id']);
    $view['processo'] = null;
    if (!$g) return $view;
    $bank = processoBank();
    $ph = $g['phase'];
    $ids = fn(array $map) => array_map('intval', array_keys($map));
    $me = [];
    foreach ($view['players'] as $p) {
        if ($p['device_id'] !== (int)$device['id'] || !in_array($p['id'], $g['order'], true)) continue;
        $cards = in_array($ph, ['charge', 'speech'], true) ? $g['evidence'][(string)$p['id']] ?? [] : [];
        $me[] = ['player_id' => $p['id'], 'active' => in_array($p['id'], procActive($g), true), 'evidence' => array_map(fn($i) => $bank['evidence'][$i], $cards)];
    }
    $view['processo'] = [
        'match' => $g['match'], 'status' => $g['status'], 'phase' => $ph, 'round' => $g['round'], 'total' => procTotal($g), 'rules' => $g['rules'],
        'order' => $g['order'], 'active' => procActive($g), 'scores' => $g['scores'],
        'defendant' => $g['defendant'], 'lawyer' => $g['lawyer'], 'prosecutor' => $g['prosecutor'], 'jury' => $g['jury'],
        'charge' => $bank['charges'][$g['charge']], 'step' => $g['step'], 'speaker' => $ph === 'speech' ? procSpeakers($g)[$g['step']] : null,
        'left' => $ph === 'speech' && $g['deadline'] !== null ? max(0, round($g['deadline'] - microtime(true), 1)) : null,
        'voted' => $ph === 'vote' ? $ids($g['votes']) : ($ph === 'sentence' ? $ids($g['picks']) : []),
        'verdict' => $g['verdict'] ? ['gain' => (object)$g['verdict']['gain']] + $g['verdict'] : null,
        'options' => $ph === 'sentence' ? array_map(fn($i) => $bank['sentences'][$i], $g['options']) : null,
        'pickers' => $ph === 'sentence' ? procPickers($g) : [],
        'sentence' => $g['sentence'] !== null ? $bank['sentences'][$g['sentence']] : null,
        'me' => $me, 'result' => $g['result'],
    ];
    return $view;
}

/** For the admin LIVE panel: the charge, the evidence and the votes with their names. */
function processoLiveInfo(PDO $db, int $roomId): ?array {
    $g = processoLoad($db, $roomId);
    if (!$g) return null;
    $bank = processoBank();
    return [
        'status' => $g['status'], 'phase' => $g['phase'], 'round' => $g['round'], 'charge' => $bank['charges'][$g['charge']],
        'defendant' => $g['defendant'], 'lawyer' => $g['lawyer'], 'prosecutor' => $g['prosecutor'], 'scores' => $g['scores'], 'votes' => (object)$g['votes'],
        'evidence' => (object)array_map(fn($cards) => array_map(fn($i) => $bank['evidence'][$i], $cards), $g['evidence']),
    ];
}
