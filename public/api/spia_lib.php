<?php
// public/api/spia_lib.php
// "Who's the Spy" game engine: rooms, dealing, votes, guesses, scores, per-device views.
// Every mutating function expects to run inside the caller's BEGIN IMMEDIATE transaction.
require_once __DIR__ . '/profilo_lib.php';   // partyFinished, roomCount: the matches on the profile

const SPIA_MAX_PLAYERS = 20;
const SPIA_MAX_DEVICES = 20;
const SPIA_NAME_MAX = 24;
const SPIA_OFFLINE_AFTER = 20;   // seconds without a poll -> phone shown as offline
const SPIA_HOST_TIMEOUT = 30;    // seconds -> host role moves automatically
const SPIA_ROOM_TTL = 86400;     // idle rooms are deleted after a day
const SPIA_LIVE_SEEN = 1800;     // admin LIVE panel: a room no phone has opened for half an hour is over
const MISSIONI_ROOM_TTL = 259200;   // Secret Missions lasts an evening or a trip: three days
const MISSIONI_HOST_AWAY = 10800;   // and its phones are in a pocket: while it is played the host changes only after three hours
const SPIA_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O (look like 1/0)
const SPIA_NO_SPIES = 0;         // vote target meaning "no spies (left)"

/**
 * The other games played in these rooms. A game "x" is the file x_lib.php, the table x_games (room_id, state) and the functions
 * xSanitizeSettings, xLoad, xSave, xHandle, xPlayerLeft, xView, plus (only if it needs them) xTick, xSaveAndAward and xLiveInfo.
 */
const PARTY_GAMES = ['lupus', 'cucu', 'botola', 'probabile', 'preferiresti', 'bomba', 'undercover', 'mimo', 'obbligo', 'proibita', 'indovina',
    'bugiardo', 'bandiere', 'bingo', 'storia', 'scommessa', 'inventato', 'dieci', 'nomi', 'quizlive', 'codenames', 'catena', 'dadi', 'navale', 'tavolo', 'disegna', 'nascondino', 'vergogna',
    'processo', 'onda', 'scritto', 'missioni', 'telefono'];
/** Refusals of a game that mean "not you" (403); the others mean "not now" (409). */
const PARTY_FORBIDDEN = ['host_only', 'not_your_player', 'not_your_turn', 'you_are_out', 'not_white', 'not_liar', 'not_target', 'not_judge', 'not_captain', 'not_your_team', 'captain_cant_guess', 'drawer_cant_guess', 'not_jury'];

/** Saves the state of the room's game; when the match has just ended, the winners get their point ($was = the status before the change). */
function partySave(PDO $db, array $room, array &$g, string $was): void {
    $award = $room['game'] . 'SaveAndAward';
    (function_exists($award) ? $award : $room['game'] . 'Save')($db, (int)$room['id'], $g);
    if ($room['game'] === 'lupus' && $was === 'play' && $g['status'] === 'ended') lupusAwardScores($db, $g);
    if ($was === 'play' && $g['status'] === 'ended') partyFinished($db, $room, $g);
}

/** Advances the room's game when its clock says so. True = the state changed. */
function partyTick(PDO $db, array $room): bool {
    $tick = $room['game'] . 'Tick';
    if (!in_array($room['game'], PARTY_GAMES, true) || !function_exists($tick)) return false;
    $g = ($room['game'] . 'Load')($db, (int)$room['id']);
    if (!$g) return false;
    $was = $g['status'];
    if (!$tick($g)) return false;
    partySave($db, $room, $g, $was);
    return true;
}

/** Several players on one phone: when one has chosen, the next one there gets the whole time again (they pass it around one by one). */
function partyNextOnPhone(PDO $db, array &$g, int $deviceId, array $active): void {
    $st = $db->prepare('SELECT id FROM spia_players WHERE device_id = :d AND removed = 0');
    $st->execute([':d' => $deviceId]);
    $here = array_intersect(array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN)), $active);
    if (array_diff($here, array_keys($g['votes']))) $g['q']['deadline'] = max($g['q']['deadline'], microtime(true) + $g['q']['time']);
}

function spiaLocationsData(): array {
    static $data = null;
    if ($data !== null) return $data;
    $raw = json_decode((string)file_get_contents(dirname(__DIR__) . '/assets/spia/locations.json'), true);
    $data = ['locations' => [], 'categories' => []];
    foreach ($raw['categories'] ?? [] as $c) $data['categories'][] = $c['id'];
    foreach ($raw['locations'] ?? [] as $l) {
        $adult = [];
        foreach ($l['roles'] as $i => $r) if (!empty($r['adult'])) $adult[] = $i;
        $data['locations'][$l['id']] = ['cat' => $l['cat'], 'roles' => count($l['roles']), 'adult_roles' => $adult];
    }
    return $data;
}

function spiaDefaultSettings(): array {
    return [
        'spy_mode'    => 'fixed',  // fixed | range
        'spies'       => 1,
        'spy_min'     => 1,
        'spy_max'     => 2,
        'show_count'  => false,    // range mode: tell everyone how many spies were drawn
        'vote'        => true,
        'guess'       => true,
        'timer'       => false,
        'timer_min'   => 8,
        'scores'      => false,
        'spy_list'    => true,     // everyone can open the list of possible locations
        'spy_hint'    => false,    // spies see the category of the location
        'no_repeat'   => true,
        'no_repeat_n' => 5,
        'packs'       => spiaLocationsData()['categories'],
        'custom'      => false,
        'custom_locations' => [],
        'family'      => false,    // hide "adults only" locations and heavy/vulgar roles
    ];
}

/**
 * A player's name as shown: control characters and invisible ones (zero-width spaces, joiners, right-to-left overrides, BOM) are removed,
 * any run of spaces (also non-breaking ones) becomes one space, letters with a separate accent are composed ("e" + dots = "ë").
 * A joiner is kept only between two symbols (emoji families such as the ones with a laptop).
 */
function spiaCleanName($s, int $max = SPIA_NAME_MAX): string {
    $s = str_replace("\u{200D}", "\u{E000}", (string)$s);                     // joiners set aside for a moment
    $s = preg_replace('/[\p{Cf}\x{2028}\x{2029}]+/u', '', $s) ?? '';            // zero-width, bidi marks, BOM
    $s = preg_replace('/(?<=\p{So})\x{E000}(?=\p{So})/u', "\u{200D}", $s) ?? ''; // a joiner between two symbols stays
    $s = str_replace("\u{E000}", '', $s);
    $s = preg_replace('/[\x00-\x1F\x7F\s]+/u', ' ', $s) ?? '';
    return textCut(trim(spiaCompose($s)), $max);
}

/** Composes the common letter + combining mark pairs (the Normalizer class needs the intl extension, which may be missing). */
function spiaCompose(string $s): string {
    if (class_exists('Normalizer')) return Normalizer::normalize($s, Normalizer::FORM_C) ?: $s;
    static $map = null;
    if ($map === null) {
        $marks = ["\u{0300}" => 'àèìòùÀÈÌÒÙ', "\u{0301}" => 'áéíóúýÁÉÍÓÚÝ', "\u{0302}" => 'âêîôûÂÊÎÔÛ', "\u{0303}" => 'ãñõÃÑÕ', "\u{0308}" => 'äëïöüÿÄËÏÖÜ', "\u{030A}" => 'åÅ', "\u{0327}" => 'çÇ', "\u{030C}" => 'šžčŠŽČ'];
        $bases = ["\u{0300}" => 'aeiouAEIOU', "\u{0301}" => 'aeiouyAEIOUY', "\u{0302}" => 'aeiouAEIOU', "\u{0303}" => 'anoANO', "\u{0308}" => 'aeiouyAEIOUY', "\u{030A}" => 'aA', "\u{0327}" => 'cC', "\u{030C}" => 'szcSZC'];
        $map = [];
        foreach ($marks as $mark => $composed) {
            $chars = preg_split('//u', $composed, -1, PREG_SPLIT_NO_EMPTY);
            foreach (str_split($bases[$mark]) as $i => $b) if (isset($chars[$i])) $map[$b . $mark] = $chars[$i];
        }
    }
    return strtr($s, $map);
}

/** The comparison form of a name: the same for "Zoë", "ZOË", "zoe + dots" and a name with an invisible character in it. */
function spiaNameKey(string $name): string {
    $n = str_replace(["\u{200D}", "\u{FE0F}"], '', spiaCleanName($name));
    return function_exists('mb_strtolower') ? mb_strtolower($n, 'UTF-8') : strtolower($n);
}

function spiaCleanText($s, int $max): string {
    $s = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string)$s) ?? '';
    return textCut(trim(preg_replace('/\s+/u', ' ', $s) ?? ''), $max);
}

/** Merge user input over $base, clamping every field. Unknown keys are dropped. */
function spiaSanitizeSettings(array $in, array $base): array {
    $s = array_merge(spiaDefaultSettings(), $base);
    $int = fn($v, $min, $max, $def) => is_numeric($v) ? max($min, min($max, (int)$v)) : $def;
    $bool = fn($v, $def) => is_bool($v) ? $v : (is_numeric($v) ? (bool)(int)$v : $def);

    if (isset($in['spy_mode']) && in_array($in['spy_mode'], ['fixed', 'range'], true)) $s['spy_mode'] = $in['spy_mode'];
    $s['spies']   = $int($in['spies'] ?? $s['spies'], 0, SPIA_MAX_PLAYERS, 1);
    $s['spy_min'] = $int($in['spy_min'] ?? $s['spy_min'], 0, SPIA_MAX_PLAYERS, 0);
    $s['spy_max'] = $int($in['spy_max'] ?? $s['spy_max'], 0, SPIA_MAX_PLAYERS, 2);
    if ($s['spy_max'] < $s['spy_min']) $s['spy_max'] = $s['spy_min'];
    foreach (['show_count', 'vote', 'guess', 'timer', 'scores', 'spy_list', 'spy_hint', 'no_repeat', 'custom', 'family'] as $k) {
        $s[$k] = $bool($in[$k] ?? $s[$k], (bool)$s[$k]);
    }
    $s['timer_min']   = $int($in['timer_min'] ?? $s['timer_min'], 1, 30, 8);
    $s['no_repeat_n'] = $int($in['no_repeat_n'] ?? $s['no_repeat_n'], 1, 15, 5);

    if (isset($in['packs']) && is_array($in['packs'])) {
        $s['packs'] = array_values(array_intersect(spiaLocationsData()['categories'], $in['packs']));
    }
    if (isset($in['custom_locations']) && is_array($in['custom_locations'])) {
        $locs = [];
        foreach (array_slice($in['custom_locations'], 0, 30) as $l) {
            if (!is_array($l)) continue;
            $name = spiaCleanText($l['name'] ?? '', 40);
            $roles = [];
            foreach (array_slice(is_array($l['roles'] ?? null) ? $l['roles'] : [], 0, 12) as $r) {
                $r = spiaCleanText($r, 40);
                if ($r !== '') $roles[] = $r;
            }
            if ($name !== '' && $roles) $locs[] = ['name' => $name, 'roles' => $roles];
        }
        $s['custom_locations'] = $locs;
    }
    return $s;
}

/** Location ids playable with these settings: built-in ones in the chosen packs + custom ("c0", "c1", ...). */
function spiaPool(array $settings): array {
    $pool = [];
    foreach (spiaLocationsData()['locations'] as $id => $l) {
        if (!empty($settings['family']) && $l['cat'] === 'adult') continue;
        if (in_array($l['cat'], $settings['packs'], true)) $pool[] = $id;
    }
    if (!empty($settings['custom'])) {
        foreach ($settings['custom_locations'] as $i => $_) $pool[] = 'c' . $i;
    }
    return $pool;
}

/**
 * Role indexes that may be dealt at this location. Family mode drops the tagged roles
 * (never all of them: a location always keeps at least one role). Custom roles are always allowed.
 * $settings can be the room settings or a round's rules (both carry family + custom_locations).
 */
function spiaRolePool(string $locId, array $settings): array {
    if (preg_match('/^c(\d+)$/', $locId, $m)) {
        $n = count($settings['custom_locations'][(int)$m[1]]['roles'] ?? []);
        return $n ? range(0, $n - 1) : [];
    }
    $loc = spiaLocationsData()['locations'][$locId] ?? null;
    if (!$loc || $loc['roles'] === 0) return [];
    $all = range(0, $loc['roles'] - 1);
    if (empty($settings['family'])) return $all;
    $clean = array_values(array_diff($all, $loc['adult_roles']));
    return $clean ?: $all;
}

/** Random element of a non-empty list. */
function spiaPick(array $list) {
    return $list[random_int(0, count($list) - 1)];
}

function spiaShuffle(array $a): array {
    for ($i = count($a) - 1; $i > 0; $i--) {
        $j = random_int(0, $i);
        [$a[$i], $a[$j]] = [$a[$j], $a[$i]];
    }
    return $a;
}

function spiaNewCode(PDO $db): string {
    $check = $db->prepare('SELECT 1 FROM spia_rooms WHERE code = :c');
    for ($try = 0; $try < 50; $try++) {
        $code = '';
        for ($i = 0; $i < 4; $i++) $code .= SPIA_CODE_ALPHABET[random_int(0, strlen(SPIA_CODE_ALPHABET) - 1)];
        $check->execute([':c' => $code]);
        if (!$check->fetchColumn()) return $code;
    }
    throw new RuntimeException('Could not allocate a room code');
}

function spiaTokenHash(string $token): string {
    return hash('sha256', $token);
}

function spiaBump(PDO $db, int $roomId): void {
    $db->prepare('UPDATE spia_rooms SET version = version + 1, updated_at = :t WHERE id = :id')
       ->execute([':t' => time(), ':id' => $roomId]);
}

function spiaRoom(PDO $db, int $roomId): ?array {
    $st = $db->prepare('SELECT * FROM spia_rooms WHERE id = :id');
    $st->execute([':id' => $roomId]);
    return $st->fetch() ?: null;
}

function spiaRound(PDO $db, ?int $roundId): ?array {
    if (!$roundId) return null;
    $st = $db->prepare('SELECT * FROM spia_rounds WHERE id = :id');
    $st->execute([':id' => $roundId]);
    $r = $st->fetch();
    if (!$r) return null;
    $r['rules'] = json_decode($r['rules'], true);
    $r['pool'] = json_decode($r['pool'], true);
    $r['log'] = json_decode($r['log'], true) ?: [];
    $r['result'] = $r['result'] ? json_decode($r['result'], true) : null;
    return $r;
}

function spiaPlayers(PDO $db, int $roomId): array {
    $st = $db->prepare('SELECT * FROM spia_players WHERE room_id = :r AND removed = 0 ORDER BY id');
    $st->execute([':r' => $roomId]);
    return $st->fetchAll();
}

function spiaAssignments(PDO $db, int $roundId): array {
    $st = $db->prepare('SELECT * FROM spia_assign WHERE round_id = :r');
    $st->execute([':r' => $roundId]);
    $out = [];
    foreach ($st->fetchAll() as $a) $out[(int)$a['player_id']] = $a;
    return $out;
}

function spiaAppendLog(PDO $db, array &$round, array $event): void {
    $round['log'][] = $event;
    $db->prepare('UPDATE spia_rounds SET log = :l WHERE id = :id')
       ->execute([':l' => json_encode($round['log']), ':id' => $round['id']]);
}

/** Number of spies for a new round, given the settings and how many players there are. */
function spiaDrawSpyCount(array $s, int $players): int {
    if ($s['spy_mode'] === 'range') {
        $min = min($s['spy_min'], $players);
        $max = min($s['spy_max'], $players);
        return random_int($min, max($min, $max));
    }
    return min($s['spies'], $players);
}

/** Start a new round: pick a location, deal roles, reset votes. Returns an error string or null. */
function spiaStartRound(PDO $db, array $room): ?string {
    $settings = spiaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) < 3) return 'need_players';

    $pool = spiaPool($settings);
    if (!$pool) return 'no_locations';
    $candidates = $pool;
    if ($settings['no_repeat']) {
        $recent = array_slice(json_decode($room['recent_locations'], true) ?: [], -$settings['no_repeat_n']);
        $fresh = array_values(array_diff($pool, $recent));
        if ($fresh) $candidates = $fresh;
    }
    $location = $candidates[random_int(0, count($candidates) - 1)];
    $rolePool = spiaRolePool($location, $settings);

    $n = count($players);
    $spyCount = spiaDrawSpyCount($settings, $n);
    $countVisible = $settings['spy_mode'] === 'fixed' || $settings['show_count'];
    $rules = [
        'vote' => $settings['vote'], 'guess' => $settings['guess'], 'scores' => $settings['scores'],
        'timer' => $settings['timer'], 'timer_min' => $settings['timer_min'],
        'spy_hint' => $settings['spy_hint'], 'spy_list' => $settings['spy_list'],
        'count_visible' => $countVisible,
        // late joiners can only become spies while the count is secret, and within the range
        'late_spy_max' => $countVisible ? 0 : min($settings['spy_max'], SPIA_MAX_PLAYERS),
        'custom_locations' => $settings['custom_locations'],
        'family' => $settings['family'],
    ];

    $shuffled = spiaShuffle($players);
    $spyIds = array_map(fn($p) => (int)$p['id'], array_slice($shuffled, 0, $spyCount));
    $starter = $players[random_int(0, $n - 1)];

    $roundNo = (int)$room['round_count'] + 1;
    $db->prepare('INSERT INTO spia_rounds (room_id, number, location_id, pool, rules, spy_count, deal_players, starter_player_id, started_at)
                  VALUES (:r, :n, :l, :p, :ru, :sc, :dp, :st, :t)')
       ->execute([':r' => $room['id'], ':n' => $roundNo, ':l' => $location, ':p' => json_encode($pool),
                  ':ru' => json_encode($rules), ':sc' => $spyCount, ':dp' => $n, ':st' => $starter['id'], ':t' => time()]);
    $roundId = (int)$db->lastInsertId();

    // Civilians take distinct roles while they last; then roles repeat (unavoidable with big groups)
    $roles = spiaShuffle($rolePool);
    $used = [];
    $ins = $db->prepare('INSERT INTO spia_assign (round_id, player_id, is_spy, role, fake_role) VALUES (:r, :p, :s, :role, :fake)');
    $owners = [];
    foreach ($players as $p) {
        $isSpy = in_array((int)$p['id'], $spyIds, true);
        if ($isSpy) {
            if ((int)$p['is_owner'] === 1) $owners[] = (int)$p['id'];
            $ins->execute([':r' => $roundId, ':p' => $p['id'], ':s' => 1, ':role' => null, ':fake' => null]);
            continue;
        }
        $role = $roles ? array_pop($roles) : spiaPick($rolePool);
        $used[] = $role;
        $ins->execute([':r' => $roundId, ':p' => $p['id'], ':s' => 0, ':role' => $role, ':fake' => null]);
    }
    foreach ($owners as $pid) spiaGiveFakeRole($db, $roundId, $pid, $rolePool);

    $recent = json_decode($room['recent_locations'], true) ?: [];
    $recent[] = $location;
    $db->prepare('UPDATE spia_rooms SET round_id = :rid, round_count = :n, recent_locations = :rl WHERE id = :id')
       ->execute([':rid' => $roundId, ':n' => $roundNo, ':rl' => json_encode(array_slice($recent, -15)), ':id' => $room['id']]);
    return null;
}

/** Roles of this round nobody holds yet (real civilian roles and fake ones). */
function spiaFreeRoles(PDO $db, int $roundId, array $rolePool): array {
    $taken = [];
    foreach (spiaAssignments($db, $roundId) as $a) {
        if ($a['role'] !== null) $taken[] = (int)$a['role'];
        if ($a['fake_role'] !== null) $taken[] = (int)$a['fake_role'];
    }
    return array_values(array_diff($rolePool, $taken));
}

function spiaGiveFakeRole(PDO $db, int $roundId, int $playerId, array $rolePool): void {
    $free = spiaFreeRoles($db, $roundId, $rolePool);
    $fake = spiaPick($free ?: $rolePool);
    $db->prepare('UPDATE spia_assign SET fake_role = :f WHERE round_id = :r AND player_id = :p')
       ->execute([':f' => $fake, ':r' => $roundId, ':p' => $playerId]);
}

/** A player who joins while a round is running gets dealt in immediately. */
function spiaDealLate(PDO $db, array $round, array $player): void {
    $rules = $round['rules'];
    $rolePool = spiaRolePool($round['location_id'], $rules);
    $isSpy = false;
    if ($rules['late_spy_max'] > (int)$round['spy_count'] && (int)$round['deal_players'] > 0) {
        // Same odds as the original deal, so a late joiner is not obviously "safe"
        $isSpy = random_int(1, (int)$round['deal_players']) <= max(1, (int)$round['spy_count']);
    }
    if ($isSpy) {
        $db->prepare('INSERT INTO spia_assign (round_id, player_id, is_spy) VALUES (:r, :p, 1)')
           ->execute([':r' => $round['id'], ':p' => $player['id']]);
        $db->prepare('UPDATE spia_rounds SET spy_count = spy_count + 1 WHERE id = :id')->execute([':id' => $round['id']]);
        if ((int)$player['is_owner'] === 1) spiaGiveFakeRole($db, (int)$round['id'], (int)$player['id'], $rolePool);
        return;
    }
    $free = spiaFreeRoles($db, (int)$round['id'], $rolePool);
    $role = spiaPick($free ?: $rolePool);
    $db->prepare('INSERT INTO spia_assign (round_id, player_id, is_spy, role) VALUES (:r, :p, 0, :role)')
       ->execute([':r' => $round['id'], ':p' => $player['id'], ':role' => $role]);
}

/** Living (not voted out / not left) players of the round who are still in the room. */
function spiaAlive(PDO $db, array $round): array {
    $st = $db->prepare('SELECT a.* FROM spia_assign a JOIN spia_players p ON p.id = a.player_id
                        WHERE a.round_id = :r AND a.out_reason IS NULL AND p.removed = 0');
    $st->execute([':r' => $round['id']]);
    $out = [];
    foreach ($st->fetchAll() as $a) $out[(int)$a['player_id']] = $a;
    return $out;
}

function spiaAliveSpies(PDO $db, array $round): int {
    return count(array_filter(spiaAlive($db, $round), fn($a) => (int)$a['is_spy'] === 1));
}

/**
 * Finish the round. $winner: spies | civilians | none | host.
 * Scores (if on): civilians +1 each when they win; surviving spies +2, a spy who guessed right +1 more.
 */
function spiaEndRound(PDO $db, array $room, array $round, string $winner, string $reason, array $extra = []): void {
    $assign = spiaAssignments($db, (int)$round['id']);
    $spies = array_keys(array_filter($assign, fn($a) => (int)$a['is_spy'] === 1));
    if ($winner === 'spies' && !$spies) $winner = 'none';

    if (!empty($round['rules']['scores']) && in_array($winner, ['spies', 'civilians'], true)) {
        $add = $db->prepare('UPDATE spia_players SET score = score + :d WHERE id = :id AND removed = 0');
        foreach ($assign as $pid => $a) {
            $d = 0;
            if ($winner === 'civilians' && (int)$a['is_spy'] === 0) $d = 1;
            if ($winner === 'spies' && (int)$a['is_spy'] === 1 && $a['out_reason'] === null) {
                $d = 2 + ((int)($extra['guesser'] ?? 0) === $pid ? 1 : 0);
            }
            if ($d) $add->execute([':d' => $d, ':id' => $pid]);
        }
    }

    if (in_array($winner, ['spies', 'civilians'], true) && !in_array($reason, ROOM_UNFINISHED, true)) {
        $won = array_filter($assign, fn($a) => $winner === 'civilians' ? (int)$a['is_spy'] === 0 : (int)$a['is_spy'] === 1 && $a['out_reason'] === null);
        roomCount($db, (int)$room['id'], 'spia', array_keys($assign), array_keys($won));
    }

    $roles = [];
    foreach ($assign as $pid => $a) $roles[$pid] = (int)$a['is_spy'] === 1 ? null : (int)$a['role'];
    $result = array_merge([
        'winner' => $winner, 'reason' => $reason,
        'location_id' => $round['location_id'],
        'spies' => array_values($spies),
        'roles' => $roles,
    ], $extra);
    $db->prepare("UPDATE spia_rounds SET status = 'ended', vote_open = 0, timer_ends = NULL, result = :res, ended_at = :t WHERE id = :id")
       ->execute([':res' => json_encode($result), ':t' => time(), ':id' => $round['id']]);
}

/** Mark a player out of the round (voted out or wrong guess). */
function spiaEliminate(PDO $db, array $round, int $playerId, string $why): void {
    $db->prepare('UPDATE spia_assign SET out_reason = :w WHERE round_id = :r AND player_id = :p')
       ->execute([':w' => $why, ':r' => $round['id'], ':p' => $playerId]);
}

function spiaOpenVote(PDO $db, array &$round, bool $forced): void {
    $db->prepare('UPDATE spia_rounds SET vote_no = vote_no + 1, vote_open = 1, vote_forced = :f WHERE id = :id')
       ->execute([':f' => $forced ? 1 : 0, ':id' => $round['id']]);
    $round['vote_no'] = (int)$round['vote_no'] + 1;
    $round['vote_open'] = 1;
    $round['vote_forced'] = $forced ? 1 : 0;
}

/** Count the current vote and apply it. Ends the round when the vote settles it. */
function spiaResolveVote(PDO $db, array $room, array $round): void {
    $st = $db->prepare('SELECT target_id, COUNT(*) AS n FROM spia_votes WHERE round_id = :r AND vote_no = :v GROUP BY target_id ORDER BY n DESC');
    $st->execute([':r' => $round['id'], ':v' => $round['vote_no']]);
    $tally = $st->fetchAll();
    $forced = (int)$round['vote_forced'] === 1;
    $db->prepare('UPDATE spia_rounds SET vote_open = 0, vote_forced = 0 WHERE id = :id')->execute([':id' => $round['id']]);
    $round['vote_open'] = 0;

    $counts = [];
    foreach ($tally as $t) $counts[(string)$t['target_id']] = (int)$t['n'];
    $tie = !$tally || (count($tally) > 1 && (int)$tally[0]['n'] === (int)$tally[1]['n']);
    if ($tie) {
        spiaAppendLog($db, $round, ['t' => 'tie', 'vote' => (int)$round['vote_no'], 'counts' => $counts]);
        if ($forced) spiaEndRound($db, $room, $round, 'spies', 'final_tie');
        return;
    }

    $target = (int)$tally[0]['target_id'];
    if ($target === SPIA_NO_SPIES) {
        $left = spiaAliveSpies($db, $round);
        spiaAppendLog($db, $round, ['t' => 'no_spies', 'vote' => (int)$round['vote_no'], 'counts' => $counts]);
        spiaEndRound($db, $room, $round, $left === 0 ? 'civilians' : 'spies', $left === 0 ? 'no_spies_right' : 'no_spies_wrong');
        return;
    }

    $assign = spiaAssignments($db, (int)$round['id']);
    $isSpy = (int)($assign[$target]['is_spy'] ?? 0) === 1;
    spiaEliminate($db, $round, $target, 'vote');
    spiaAppendLog($db, $round, ['t' => 'out', 'p' => $target, 'spy' => $isSpy, 'why' => 'vote', 'vote' => (int)$round['vote_no'], 'counts' => $counts]);

    if (!$isSpy) {
        spiaEndRound($db, $room, $round, 'spies', 'innocent_out', ['out' => $target]);
    } elseif ($forced) {
        spiaEndRound($db, $room, $round, 'civilians', 'final_caught', ['out' => $target]);
    } elseif (!empty($round['rules']['count_visible']) && spiaAliveSpies($db, $round) === 0) {
        spiaEndRound($db, $room, $round, 'civilians', 'all_caught');
    }
}

/** Resolve the vote once every living player has voted. */
function spiaMaybeCloseVote(PDO $db, array $room, array $round): void {
    if ((int)$round['vote_open'] !== 1) return;
    $alive = spiaAlive($db, $round);
    $st = $db->prepare('SELECT voter_id FROM spia_votes WHERE round_id = :r AND vote_no = :v');
    $st->execute([':r' => $round['id'], ':v' => $round['vote_no']]);
    $voted = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    if (!array_diff(array_keys($alive), $voted)) spiaResolveVote($db, $room, $round);
}

/** The timer starts once every living player has looked at their card (only once per round). */
function spiaMaybeStartTimer(PDO $db, array $round): void {
    if (empty($round['rules']['timer']) || in_array('timer', array_column($round['log'], 't'), true)) return;
    if (array_filter(spiaAlive($db, $round), fn($a) => (int)$a['seen'] === 0)) return;
    $db->prepare('UPDATE spia_rounds SET timer_ends = :e WHERE id = :id')->execute([':e' => time() + 60 * (int)$round['rules']['timer_min'], ':id' => $round['id']]);
    spiaAppendLog($db, $round, ['t' => 'timer']);
}

/** Housekeeping done on polls: final vote at 0:00, host failover. */
function spiaTick(PDO $db, array $room): bool {
    $changed = false;
    $now = time();
    $round = spiaRound($db, $room['round_id'] ? (int)$room['round_id'] : null);
    if ($round && $round['status'] === 'play' && !empty($round['rules']['timer'])
        && $round['timer_ends'] !== null && $now >= (int)$round['timer_ends'] && (int)$round['vote_open'] === 0) {
        $db->prepare('UPDATE spia_rounds SET timer_ends = NULL WHERE id = :id')->execute([':id' => $round['id']]);
        if (!empty($round['rules']['vote'])) {
            spiaOpenVote($db, $round, true);
            spiaAppendLog($db, $round, ['t' => 'time_up']);
        } else {
            spiaAppendLog($db, $round, ['t' => 'time_up']);
        }
        $changed = true;
    }

    // Host failover: the phone that has been in the room the longest among the online ones
    $st = $db->prepare('SELECT id, last_seen FROM spia_devices WHERE room_id = :r ORDER BY joined_at, id');
    $st->execute([':r' => $room['id']]);
    $devices = $st->fetchAll();
    $host = null;
    foreach ($devices as $d) if ((int)$d['id'] === (int)$room['host_device_id']) $host = $d;
    $away = $room['game'] === 'missioni' && (missioniLoad($db, (int)$room['id'])['status'] ?? '') === 'play' ? MISSIONI_HOST_AWAY : SPIA_HOST_TIMEOUT;
    if (!$host || $now - (int)$host['last_seen'] > $away) {
        foreach ($devices as $d) {
            if ((int)$d['id'] !== (int)($host['id'] ?? 0) && $now - (int)$d['last_seen'] <= SPIA_OFFLINE_AFTER) {
                $db->prepare('UPDATE spia_rooms SET host_device_id = :d WHERE id = :id')->execute([':d' => $d['id'], ':id' => $room['id']]);
                $changed = true;
                break;
            }
        }
    }
    if ($changed) spiaBump($db, (int)$room['id']);
    return $changed;
}

/** Remove a phone and its players (leave or kick). Deletes the room when it was the last one. */
function spiaRemoveDevice(PDO $db, array $room, int $deviceId): void {
    $round = spiaRound($db, $room['round_id'] ? (int)$room['round_id'] : null);
    $st = $db->prepare('SELECT id FROM spia_players WHERE device_id = :d AND removed = 0');
    $st->execute([':d' => $deviceId]);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $pid) spiaRemovePlayer($db, $room, $round, (int)$pid);
    $db->prepare('DELETE FROM spia_devices WHERE id = :d')->execute([':d' => $deviceId]);

    $left = $db->prepare('SELECT COUNT(*) FROM spia_devices WHERE room_id = :r');
    $left->execute([':r' => $room['id']]);
    if ((int)$left->fetchColumn() === 0) {
        spiaDeleteRooms($db, [(int)$room['id']]);
        return;
    }
    if ((int)$room['host_device_id'] === $deviceId) {
        $next = $db->prepare('SELECT id FROM spia_devices WHERE room_id = :r ORDER BY last_seen DESC, joined_at LIMIT 1');
        $next->execute([':r' => $room['id']]);
        $db->prepare('UPDATE spia_rooms SET host_device_id = :d WHERE id = :id')->execute([':d' => $next->fetchColumn(), ':id' => $room['id']]);
    }
}

function spiaRemovePlayer(PDO $db, array $room, ?array $round, int $playerId): void {
    $wasSpy = false;
    if ($round && $round['status'] === 'play') {
        $a = spiaAssignments($db, (int)$round['id'])[$playerId] ?? null;
        $wasSpy = $a && (int)$a['is_spy'] === 1 && $a['out_reason'] === null;
    }
    $db->prepare('UPDATE spia_players SET removed = 1 WHERE id = :id')->execute([':id' => $playerId]);
    if (in_array($room['game'], PARTY_GAMES, true)) {
        $g = ($room['game'] . 'Load')($db, (int)$room['id']);
        if ($g) {
            $was = $g['status'];
            ($room['game'] . 'PlayerLeft')($g, $playerId);
            partySave($db, $room, $g, $was);
        }
        return;
    }
    if ($round && $round['status'] === 'play') {
        $db->prepare("UPDATE spia_assign SET out_reason = 'left' WHERE round_id = :r AND player_id = :p AND out_reason IS NULL")
           ->execute([':r' => $round['id'], ':p' => $playerId]);
        $alive = spiaAlive($db, $round);
        if ($wasSpy && spiaAliveSpies($db, $round) === 0) {
            // the last spy walked away: nobody is left to find
            spiaEndRound($db, $room, $round, 'civilians', 'spy_left');
        } elseif (count($alive) < 3) {
            // too few players left to go on (the round is stopped, no points)
            spiaEndRound($db, $room, $round, 'none', 'too_few');
        } else {
            // whoever had voted for them votes again
            $db->prepare('DELETE FROM spia_votes WHERE round_id = :r AND vote_no = :v AND (target_id = :p OR voter_id = :p)')
               ->execute([':r' => $round['id'], ':v' => $round['vote_no'], ':p' => $playerId]);
            spiaMaybeCloseVote($db, $room, $round);
            spiaMaybeStartTimer($db, $round);
        }
    }
}

function spiaDeleteRooms(PDO $db, array $roomIds): void {
    if (!$roomIds) return;
    $in = implode(',', array_map('intval', $roomIds));
    $db->exec("DELETE FROM spia_votes WHERE round_id IN (SELECT id FROM spia_rounds WHERE room_id IN ($in))");
    $db->exec("DELETE FROM spia_assign WHERE round_id IN (SELECT id FROM spia_rounds WHERE room_id IN ($in))");
    $db->exec("DELETE FROM spia_rounds WHERE room_id IN ($in)");
    foreach (PARTY_GAMES as $game) $db->exec("DELETE FROM {$game}_games WHERE room_id IN ($in)");
    $db->exec("DELETE FROM disegna_strokes WHERE room_id IN ($in)");
    $db->exec("DELETE FROM telefono_draws WHERE room_id IN ($in)");
    $db->exec("DELETE FROM spia_players WHERE room_id IN ($in)");
    $db->exec("DELETE FROM spia_devices WHERE room_id IN ($in)");
    $db->exec("DELETE FROM spia_rooms WHERE id IN ($in)");
}

function spiaPruneRooms(PDO $db): void {
    $st = $db->prepare("SELECT id FROM spia_rooms WHERE updated_at < CASE WHEN game = 'missioni' THEN :m ELSE :t END");
    $st->execute([':t' => time() - SPIA_ROOM_TTL, ':m' => time() - MISSIONI_ROOM_TTL]);
    spiaDeleteRooms($db, array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN)));
}

/**
 * What one phone is allowed to see. Cards only for the players on this phone.
 * $adminSession: the request comes from a logged-in admin; only then the owner's real status is marked.
 */
function spiaView(PDO $db, array $room, array $device, bool $adminSession): array {
    $now = time();
    $settings = spiaSanitizeSettings([], json_decode($room['settings'], true) ?: []);
    $players = spiaPlayers($db, (int)$room['id']);
    $st = $db->prepare('SELECT id, last_seen FROM spia_devices WHERE room_id = :r ORDER BY joined_at, id');
    $st->execute([':r' => $room['id']]);

    $devices = [];
    foreach ($st->fetchAll() as $d) {
        $devices[] = [
            'id' => (int)$d['id'],
            'online' => $now - (int)$d['last_seen'] <= SPIA_OFFLINE_AFTER,
            'host' => (int)$d['id'] === (int)$room['host_device_id'],
            'players' => array_values(array_map(fn($p) => (int)$p['id'],
                array_filter($players, fn($p) => (int)$p['device_id'] === (int)$d['id']))),
        ];
    }

    $view = [
        'success' => true,
        'now' => $now,
        'code' => $room['code'],
        'version' => (int)$room['version'],
        'device_id' => (int)$device['id'],
        'is_host' => (int)$device['id'] === (int)$room['host_device_id'],
        'settings' => $settings,
        'devices' => $devices,
        'players' => array_map(fn($p) => [
            'id' => (int)$p['id'], 'name' => $p['name'], 'device_id' => (int)$p['device_id'], 'score' => (int)$p['score'],
        ], $players),
        'round' => null,
        'cards' => [],
    ];

    $round = spiaRound($db, $room['round_id'] ? (int)$room['round_id'] : null);
    if (!$round) return $view;

    $assign = spiaAssignments($db, (int)$round['id']);
    $allSeen = true;
    foreach ($players as $p) {
        $a = $assign[(int)$p['id']] ?? null;
        if ($a && $a['out_reason'] === null && (int)$a['seen'] === 0) $allSeen = false;
    }
    $votedSt = $db->prepare('SELECT voter_id FROM spia_votes WHERE round_id = :r AND vote_no = :v');
    $votedSt->execute([':r' => $round['id'], ':v' => $round['vote_no']]);

    $rules = $round['rules'];
    $view['round'] = [
        'number' => (int)$round['number'],
        'status' => $round['status'],
        'rules' => array_diff_key($rules, ['late_spy_max' => 1, 'custom_locations' => 1]),
        'custom_locations' => $rules['custom_locations'],
        'spy_count' => !empty($rules['count_visible']) ? (int)$round['spy_count'] : null,
        'pool' => !empty($rules['spy_list']) || !empty($rules['guess']) ? $round['pool'] : [],
        'all_seen' => $allSeen,
        'starter' => $allSeen ? (int)$round['starter_player_id'] : null,
        'timer_ends' => $round['timer_ends'] !== null ? (int)$round['timer_ends'] : null,
        'vote' => [
            'open' => (int)$round['vote_open'] === 1,
            'no' => (int)$round['vote_no'],
            'forced' => (int)$round['vote_forced'] === 1,
            'voted' => (int)$round['vote_open'] === 1 ? array_map('intval', $votedSt->fetchAll(PDO::FETCH_COLUMN)) : [],
        ],
        'in_round' => array_map('intval', array_keys($assign)),
        'out' => array_values(array_map(fn($a) => (int)$a['player_id'],
            array_filter($assign, fn($a) => $a['out_reason'] !== null && $a['out_reason'] !== 'left'))),
        'seen' => array_values(array_map(fn($a) => (int)$a['player_id'], array_filter($assign, fn($a) => (int)$a['seen'] === 1))),
        'log' => $round['log'],
        'result' => $round['result'],
    ];

    $hint = null;
    if (!empty($rules['spy_hint'])) {
        $hint = preg_match('/^c\d+$/', $round['location_id']) ? 'custom' : (spiaLocationsData()['locations'][$round['location_id']]['cat'] ?? null);
    }
    foreach ($players as $p) {
        if ((int)$p['device_id'] !== (int)$device['id']) continue;
        $a = $assign[(int)$p['id']] ?? null;
        if (!$a) continue;
        $card = ['player_id' => (int)$p['id'], 'seen' => (int)$a['seen'] === 1, 'out' => $a['out_reason']];
        if ((int)$a['is_spy'] === 1 && $adminSession && (int)$p['is_owner'] === 1 && $a['fake_role'] !== null) {
            // Looks exactly like a civilian card; `x` is only ever sent to the admin's own session
            $card += ['spy' => false, 'location_id' => $round['location_id'], 'role' => (int)$a['fake_role'], 'x' => 1];
        } elseif ((int)$a['is_spy'] === 1) {
            $card += ['spy' => true, 'hint' => $hint];
        } else {
            $card += ['spy' => false, 'location_id' => $round['location_id'], 'role' => (int)$a['role']];
        }
        $view['cards'][] = $card;
    }
    return $view;
}

const SPIA_LOCAL_GAMES = ['spia', 'botola', 'bandiere', 'nonhomai'];   // played on one phone alone, without a room

/** A match played inside one phone: this is the copy it sends (js/telefono-solo.js) for the LIVE panel. No players = the match was closed. */
function spiaLocalSave(PDO $db, array $in): void {
    $id = is_string($in['id'] ?? null) ? $in['id'] : '';
    if (!preg_match('/^[a-f0-9]{48}$/', $id)) spiaFail('no_device', 401);
    $game = in_array($in['game'] ?? null, SPIA_LOCAL_GAMES, true) ? $in['game'] : spiaFail('bad_game');
    $num = fn($v) => is_int($v) ? max(0, min(999999, $v)) : null;
    $players = [];
    foreach (array_slice(is_array($in['players'] ?? null) ? $in['players'] : [], 0, SPIA_MAX_PLAYERS) as $p) {
        $name = is_string($p['name'] ?? null) ? spiaCleanName($p['name']) : '';
        if ($name === '') continue;
        $players[] = ['id' => count($players) + 1, 'name' => $name, 'score' => 0, 'me' => false, 'online' => true,
            'spy' => is_bool($p['spy'] ?? null) ? $p['spy'] : null, 'role' => is_int($p['role'] ?? null) ? $p['role'] : null,
            'fake_role' => is_int($p['fake'] ?? null) ? $p['fake'] : null, 'out' => empty($p['out']) ? null : 'out', 'voted_for' => null, 'lives' => $num($p['lives'] ?? null), 'points' => $num($p['points'] ?? null)];
    }
    $r = is_array($in['round'] ?? null) ? $in['round'] : [];
    $loc = is_string($r['location_id'] ?? null) ? $r['location_id'] : '';
    $custom = spiaSanitizeSettings(['custom_locations' => $r['custom_locations'] ?? []], [])['custom_locations'];
    $known = isset(spiaLocationsData()['locations'][$loc]) || (preg_match('/^c(\d{1,2})$/', $loc, $m) && isset($custom[(int)$m[1]]));
    $ended = ($r['status'] ?? '') === 'ended';
    if ($known) {   // a role of the place for every spy, one nobody has: the same for the whole round
        $st = $db->prepare('SELECT state FROM spia_local WHERE token_hash = :h');
        $st->execute([':h' => spiaTokenHash($id)]);
        $was = json_decode((string)$st->fetchColumn(), true);
        $same = ($was['round']['number'] ?? null) === (int)($r['number'] ?? 0) && ($was['round']['location_id'] ?? null) === $loc;
        $old = $same ? array_column($was['players'], 'fake_role', 'name') : [];
        $pool = spiaRolePool($loc, ['custom_locations' => $custom, 'family' => !empty($r['family'])]);
        $taken = array_column($players, 'role');
        foreach ($players as &$p) {
            if ($p['spy'] !== true) { $p['fake_role'] = null; continue; }
            $free = array_values(array_diff($pool, $taken)) ?: $pool;
            $keep = array_values(array_filter([$p['fake_role'], $old[$p['name']] ?? null], fn($x) => in_array($x, $free, true)));
            $p['fake_role'] = $keep[0] ?? ($free ? spiaPick($free) : null);
            $taken[] = $p['fake_role'];
        }
        unset($p);
    }
    $text = fn($k) => is_string($r[$k] ?? null) ? spiaCleanText($r[$k], 300) : '';
    $room = ['code' => '', 'game' => $game, 'local' => $game === 'spia' ? null : ['round' => $num($r['number'] ?? null), 'ended' => $ended, 'question' => $text('question'), 'answer' => $text('answer')], 'updated_at' => time(), 'phones' => 1, 'phones_online' => 1, 'players' => $players,
        'round' => $known ? ['number' => (int)($r['number'] ?? 0), 'status' => $ended ? 'ended' : 'play', 'location_id' => $loc,
            'spy_count' => count(array_filter($players, fn($p) => $p['spy'] === true)), 'custom_locations' => $custom, 'vote_open' => false, 'result' => null] : null];
    $db->exec('DELETE FROM spia_local WHERE updated_at < ' . (time() - SPIA_LIVE_SEEN));
    if ($players) {
        $db->prepare('INSERT OR REPLACE INTO spia_local (token_hash, state, updated_at) VALUES (:h, :s, :t)')
           ->execute([':h' => spiaTokenHash($id), ':s' => json_encode($room), ':t' => time()]);
    } else $db->prepare('DELETE FROM spia_local WHERE token_hash = :h')->execute([':h' => spiaTokenHash($id)]);
}

/** Admin LIVE panel: every room being played, with the full truth. Secret Missions is played with the phones away, so it stays longer. */
function spiaLiveView(PDO $db): array {
    $now = time();
    $rooms = $db->query("SELECT * FROM spia_rooms r WHERE updated_at > CASE game WHEN 'missioni' THEN " . ($now - SPIA_ROOM_TTL) . ' ELSE ' . ($now - 7200) . " END
        AND EXISTS (SELECT 1 FROM spia_devices d WHERE d.room_id = r.id AND d.last_seen > CASE r.game WHEN 'missioni' THEN " . ($now - 21600) . ' ELSE ' . ($now - SPIA_LIVE_SEEN) . ' END)
        ORDER BY updated_at DESC LIMIT 30')->fetchAll();
    $out = array_map(fn($s) => json_decode($s, true), $db->query('SELECT state FROM spia_local WHERE updated_at > ' . ($now - SPIA_LIVE_SEEN) . ' ORDER BY updated_at DESC LIMIT 30')->fetchAll(PDO::FETCH_COLUMN));
    foreach ($rooms as $room) {
        $players = spiaPlayers($db, (int)$room['id']);
        $devSt = $db->prepare('SELECT id, last_seen FROM spia_devices WHERE room_id = :r');
        $devSt->execute([':r' => $room['id']]);
        $online = [];
        foreach ($devSt->fetchAll() as $d) $online[(int)$d['id']] = $now - (int)$d['last_seen'] <= SPIA_OFFLINE_AFTER;

        $round = spiaRound($db, $room['round_id'] ? (int)$room['round_id'] : null);
        $assign = $round ? spiaAssignments($db, (int)$round['id']) : [];
        $voted = [];
        if ($round && (int)$round['vote_open'] === 1) {
            $vs = $db->prepare('SELECT voter_id, target_id FROM spia_votes WHERE round_id = :r AND vote_no = :v');
            $vs->execute([':r' => $round['id'], ':v' => $round['vote_no']]);
            foreach ($vs->fetchAll() as $v) $voted[(int)$v['voter_id']] = (int)$v['target_id'];
        }
        $live = $room['game'] . 'LiveInfo';   // null for a game that has nothing to show there
        $out[] = array_merge(array_fill_keys(PARTY_GAMES, null), [$room['game'] => function_exists($live) ? $live($db, (int)$room['id']) : null], [
            'code' => $room['code'],
            'game' => $room['game'],
            'updated_at' => (int)$room['updated_at'],
            'phones' => count($online),
            'phones_online' => count(array_filter($online)),
            'settings' => array_diff_key(json_decode($room['settings'], true) ?: [], ['lat' => 1, 'lng' => 1]),   // no places, not even for the admin
            'round' => $round ? [
                'number' => (int)$round['number'], 'status' => $round['status'],
                'location_id' => $round['location_id'], 'spy_count' => (int)$round['spy_count'],
                'custom_locations' => $round['rules']['custom_locations'],
                'vote_open' => (int)$round['vote_open'] === 1, 'result' => $round['result'],
            ] : null,
            'players' => array_map(function ($p) use ($assign, $online, $voted) {
                $a = $assign[(int)$p['id']] ?? null;
                return [
                    'id' => (int)$p['id'], 'name' => $p['name'], 'score' => (int)$p['score'],
                    'me' => (int)$p['is_owner'] === 1,
                    'online' => $online[(int)$p['device_id']] ?? false,
                    'spy' => $a ? (int)$a['is_spy'] === 1 : null,
                    'role' => $a && $a['role'] !== null ? (int)$a['role'] : null,
                    'fake_role' => $a && $a['fake_role'] !== null ? (int)$a['fake_role'] : null,
                    'out' => $a['out_reason'] ?? null,
                    'voted_for' => $voted[(int)$p['id']] ?? null,
                ];
            }, $players),
        ]);
    }
    return $out;
}

/** The state a phone receives, for whichever game the room is playing. */
function spiaRoomView(PDO $db, array $room, array $device, bool $adminSession): array {
    if (in_array($room['game'], PARTY_GAMES, true)) return ($room['game'] . 'View')($db, $room, $device, $adminSession);
    $view = spiaView($db, $room, $device, $adminSession);
    $view['game'] = 'spia';
    return $view;
}
