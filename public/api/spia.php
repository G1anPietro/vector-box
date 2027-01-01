<?php
// public/api/spia.php
// "Who's the Spy" rooms. A phone is identified by the device token it got on create/join
// (header X-Spia-Device); no account is needed to play.
//
// Rooms host one of the games: "spia" (Who's the Spy), "catena" (Wikisprint, catena_lib.php), "lupus" (werewolf, lupus_lib.php), "cucu" (cucu_lib.php) "botola" (quiz, botola_lib.php) "probabile" (most likely to, probabile_lib.php) "preferiresti" (would you rather, preferiresti_lib.php) "bomba" (hot potato bomb, bomba_lib.php) or "obbligo" (truth or dare, obbligo_lib.php).
// GET  ?action=state                  -> this phone's view of the room (polled every ~2s)
// GET  ?action=draw&turn=&since=      -> "Draw and guess": the strokes after the last batch this phone (or television) has
// GET  ?action=tv&code=ABCD           -> the key of a television for that room; ?action=tv with the header X-Spia-Tv -> what it shows (tv_lib.php)
// POST {action: create|join|leave|kick|host|take|player_add|player_remove|settings|
//               local_live (the match on one phone alone, for the admin)|start|seen|vote_call|vote|vote_close|guess|end|reset_scores, ...}
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/spia_lib.php';
require_once __DIR__ . '/tv_lib.php';
foreach (PARTY_GAMES as $partyGame) require_once __DIR__ . '/' . $partyGame . '_lib.php';

initSession();
header('Cache-Control: no-store');

$isAdmin = sessionIsAdmin();
$method = $_SERVER['REQUEST_METHOD'];

function spiaFail(string $code, int $status = 400): void {
    jsonResponse(['success' => false, 'error' => $code], $status);
}

/** Anything a non-admin must not be able to tell apart from a typo. */
function spiaUnknown(): void {
    spiaFail('unknown_action');
}

/** Look up the calling phone. Touches last_seen (at most every 5s). */
function spiaDevice(PDO $db): array {
    $token = (string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '');
    if (!preg_match('/^[a-f0-9]{48}$/', $token)) spiaFail('no_device', 401);
    $st = $db->prepare('SELECT * FROM spia_devices WHERE token_hash = :h');
    $st->execute([':h' => spiaTokenHash($token)]);
    $device = $st->fetch();
    if (!$device) spiaFail('gone', 404);
    if (time() - (int)$device['last_seen'] >= 5) {
        $db->prepare('UPDATE spia_devices SET last_seen = :t WHERE id = :id')->execute([':t' => time(), ':id' => $device['id']]);
        $device['last_seen'] = time();
    }
    return $device;
}

function spiaNewDevice(PDO $db, int $roomId): array {
    $token = bin2hex(random_bytes(24));
    $db->prepare('INSERT INTO spia_devices (room_id, token_hash, joined_at, last_seen, user_id) VALUES (:r, :h, :t, :t, :u)')
       ->execute([':r' => $roomId, ':h' => spiaTokenHash($token), ':t' => time(), ':u' => $_SESSION['user_id'] ?? null]);
    return ['id' => (int)$db->lastInsertId(), 'token' => $token];
}

function spiaOwnPlayer(PDO $db, array $device, $playerId): array {
    $st = $db->prepare('SELECT * FROM spia_players WHERE id = :id AND device_id = :d AND removed = 0');
    $st->execute([':id' => (int)$playerId, ':d' => $device['id']]);
    $p = $st->fetch();
    if (!$p) spiaFail('not_your_player', 403);
    return $p;
}

/** Add a player to a phone. Admin sessions mark their first player as "the admin" (server-side only). */
function spiaAddPlayer(PDO $db, array $room, array $device, string $rawName, bool $isAdmin): void {
    $name = spiaCleanName($rawName);
    if ($name === '' || spiaNameKey($name) === '') spiaFail('name_empty');
    $players = spiaPlayers($db, (int)$room['id']);
    if (count($players) >= SPIA_MAX_PLAYERS) spiaFail('room_full');
    foreach ($players as $p) {
        if (spiaNameKey($p['name']) === spiaNameKey($name)) spiaFail('name_taken');
    }
    $isOwner = 0;
    if ($isAdmin) {
        $hasOwner = false;
        foreach ($players as $p) if ((int)$p['is_owner'] === 1) $hasOwner = true;
        $isOwner = $hasOwner ? 0 : 1;
    }
    $db->prepare('INSERT INTO spia_players (room_id, device_id, name, is_owner, created_at) VALUES (:r, :d, :n, :o, :t)')
       ->execute([':r' => $room['id'], ':d' => $device['id'], ':n' => $name, ':o' => $isOwner, ':t' => time()]);
    $player = ['id' => (int)$db->lastInsertId(), 'is_owner' => $isOwner];

    $joined = $room['game'] . 'PlayerJoined';   // a game that lets people in while it is being played
    if (function_exists($joined) && ($g = ($room['game'] . 'Load')($db, (int)$room['id']))) {
        $joined($g, $player['id']);
        ($room['game'] . 'Save')($db, (int)$room['id'], $g);
    }

    $round = spiaRound($db, $room['round_id'] ? (int)$room['round_id'] : null);
    if ($round && $round['status'] === 'play') {
        spiaDealLate($db, $round, $player);
        spiaAppendLog($db, $round, ['t' => 'join', 'p' => $player['id']]);
    }
}

function mb_strtolower_safe(string $s): string {
    return function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
}

try {
    $db = getDbConnection();
    $action = (string)($_GET['action'] ?? '');

    if ($method === 'GET') {
        if ($action === 'live') {
            if (!$isAdmin) spiaUnknown();
            jsonResponse(['success' => true, 'now' => time(), 'rooms' => spiaLiveView($db)]);
        }
        if ($action === 'ext') {
            if (!$isAdmin) spiaUnknown();
            header('Content-Type: application/javascript; charset=utf-8');
            readfile(dirname(__DIR__, 2) . '/lib/spia-admin.js');
            exit;
        }
        if ($action === 'nomi_rare') {   // admin only (the secret button of "Names, things, cities", see lib/spia-admin.js): an improbable word for a category and a letter
            if (!$isAdmin) spiaUnknown();
            $cat = (string)($_GET['cat'] ?? ''); $letter = strtoupper((string)($_GET['letter'] ?? ''));
            if (!in_array($cat, NOMI_CATS, true) || !preg_match('/^[A-Z]$/', $letter)) spiaFail('bad_request', 400);
            jsonResponse(['success' => true, 'word' => nomiRareWord($cat, $letter, (string)($_GET['lang'] ?? 'it'))]);
        }
        if ($action === 'tv') {   // read only: a television never moves the game on, the phones do
            if (!isset($_SERVER['HTTP_X_SPIA_TV'])) {
                if (!checkRateLimit('spia_join', 30, 600)) spiaFail('slow_down', 429);
                $st = $db->prepare('SELECT * FROM spia_rooms WHERE code = :c');
                $st->execute([':c' => strtoupper((string)($_GET['code'] ?? ''))]);
                $room = $st->fetch() ?: spiaFail('room_not_found', 404);
                jsonResponse(['success' => true, 'key' => tvKey($db, $room)]);
            }
            jsonResponse(tvView($db, tvRoom($db, (string)$_SERVER['HTTP_X_SPIA_TV']) ?? spiaFail('gone', 404)));
        }
        if (!in_array($action, ['state', 'draw', 'dial', 'page'], true)) spiaUnknown();
        $turn = (int)($_GET['turn'] ?? 0); $since = (int)($_GET['since'] ?? 0);
        if ($action === 'draw' && isset($_SERVER['HTTP_X_SPIA_TV'])) {
            jsonResponse(disegnaStrokesSince($db, (int)(tvRoom($db, (string)$_SERVER['HTTP_X_SPIA_TV']) ?? spiaFail('gone', 404))['id'], $turn, $since));
        }

        if ($action === 'page' && isset($_SERVER['HTTP_X_SPIA_TV'])) {
            jsonResponse(telefonoDrawing($db, tvRoom($db, (string)$_SERVER['HTTP_X_SPIA_TV']) ?? spiaFail('gone', 404), null, (int)($_GET['id'] ?? 0)) ?? spiaFail('not_now', 404));
        }

        // check the phone BEFORE taking the write lock: anonymous polls must not queue behind the chat and poker writes
        $tk = (string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '');
        if (!preg_match('/^[a-f0-9]{48}$/', $tk)) spiaFail('no_device', 401);
        $known = $db->prepare('SELECT room_id, id FROM spia_devices WHERE token_hash = :h');
        $known->execute([':h' => spiaTokenHash($tk)]);
        [$exists, $phone] = $known->fetch(PDO::FETCH_NUM) ?: [null, null];
        $known = null;   // free the read before the write lock (see poker.php)
        if (!$exists) spiaFail('gone', 404);
        if ($action === 'draw') jsonResponse(disegnaStrokesSince($db, (int)$exists, $turn, $since));
        if ($action === 'dial') jsonResponse(ondaDial($db, (int)$exists));
        if ($action === 'page') jsonResponse(telefonoDrawing($db, spiaRoom($db, (int)$exists), ['id' => $phone], (int)($_GET['id'] ?? 0)) ?? spiaFail('not_now', 404));

        $db->exec('BEGIN IMMEDIATE');
        $device = spiaDevice($db);
        $room = spiaRoom($db, (int)$device['room_id']);
        if (spiaTick($db, $room)) $room = spiaRoom($db, (int)$room['id']);
        if (partyTick($db, $room)) {
            spiaBump($db, (int)$room['id']);
            $room = spiaRoom($db, (int)$room['id']);
        }
        $view = spiaRoomView($db, $room, $device, $isAdmin);
        $db->exec('COMMIT');
        jsonResponse($view);
    }

    if ($method !== 'POST') spiaFail('method', 405);
    requireCsrf();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');

    if ($action === 'local_live') {
        if (!checkRateLimit('spia_local', 300, 600)) spiaFail('slow_down', 429);
        spiaLocalSave($db, $in);
        jsonResponse(['success' => true]);
    }

    // --- Entering a room (no device yet) ---
    if ($action === 'create') {
        if (!checkRateLimit('spia_create', 10, 600)) spiaFail('slow_down', 429);
        $db->exec('BEGIN IMMEDIATE');
        spiaPruneRooms($db);
        nascondinoWipe($db);
        $game = in_array($in['game'] ?? 'spia', PARTY_GAMES, true) ? $in['game'] : 'spia';
        $rawSettings = is_array($in['settings'] ?? null) ? $in['settings'] : [];
        $settings = ($game . 'SanitizeSettings')($rawSettings, []);
        $db->prepare('INSERT INTO spia_rooms (code, game, settings, created_at, updated_at) VALUES (:c, :g, :s, :t, :t)')
           ->execute([':c' => spiaNewCode($db), ':g' => $game, ':s' => json_encode($settings), ':t' => time()]);
        $roomId = (int)$db->lastInsertId();
        $dev = spiaNewDevice($db, $roomId);
        $db->prepare('UPDATE spia_rooms SET host_device_id = :d WHERE id = :id')->execute([':d' => $dev['id'], ':id' => $roomId]);
        $room = spiaRoom($db, $roomId);
        foreach (array_slice(is_array($in['players'] ?? null) ? $in['players'] : [], 0, SPIA_MAX_PLAYERS) as $name) {
            spiaAddPlayer($db, $room, ['id' => $dev['id']], (string)$name, $isAdmin);
        }
        $db->exec('COMMIT');
        jsonResponse(['success' => true, 'code' => $room['code'], 'token' => $dev['token'], 'game' => $room['game']]);
    }

    if ($action === 'join') {
        if (!checkRateLimit('spia_join', 30, 600)) spiaFail('slow_down', 429);
        $code = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)($in['code'] ?? '')));
        $db->exec('BEGIN IMMEDIATE');
        $st = $db->prepare('SELECT * FROM spia_rooms WHERE code = :c');
        $st->execute([':c' => $code]);
        $room = $st->fetch();
        if (!$room) { $db->exec('ROLLBACK'); spiaFail('room_not_found', 404); }
        $n = $db->prepare('SELECT COUNT(*) FROM spia_devices WHERE room_id = :r');
        $n->execute([':r' => $room['id']]);
        if ((int)$n->fetchColumn() >= SPIA_MAX_DEVICES) { $db->exec('ROLLBACK'); spiaFail('room_full'); }
        $dev = spiaNewDevice($db, (int)$room['id']);
        spiaBump($db, (int)$room['id']);
        $db->exec('COMMIT');
        jsonResponse(['success' => true, 'code' => $room['code'], 'token' => $dev['token'], 'game' => $room['game']]);
    }

    // --- Everything else acts as a phone already in a room ---
    // the limiter has its own connection: it must run before our write transaction opens
    if (in_array($action, ['set_questions', 'load_sample'], true) && !checkRateLimit('quizlive_set', 60, 600)) spiaFail('slow_down', 429);
    // Wikisprint: one request per article opened, so its own, larger bucket
    if (in_array($action, ['move', 'sabotage'], true) && !checkRateLimit('catena_move', 120, 60, 'dev:' . substr(spiaTokenHash((string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '')), 0, 24))) spiaFail('slow_down', 429);
    if (in_array($action, ['clue', 'guess', 'pass', 'page', 'like'], true) && !checkRateLimit('party_act', 90, 60, 'dev:' . substr(spiaTokenHash((string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '')), 0, 24))) spiaFail('slow_down', 429);
    if ($action === 'card_add' && !checkRateLimit('vergogna_card', 60, 3600)) spiaFail('slow_down', 429);
    if (($action === 'black' || ($action === 'play' && is_array($in['cards'] ?? null) && array_filter($in['cards'], 'is_string'))) && !checkRateLimit('vergogna_write', 150, 3600, 'dev:' . substr(spiaTokenHash((string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '')), 0, 24))) spiaFail('slow_down', 429);
    if ($action === 'pos' && !checkRateLimit('nascondino_pos', 40, 60, 'dev:' . substr(spiaTokenHash((string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '')), 0, 24))) spiaFail('slow_down', 429);
    if ($action === 'dial' && !checkRateLimit('onda_dial', 150, 60, 'dev:' . substr(spiaTokenHash((string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '')), 0, 24))) spiaFail('slow_down', 429);
    if ($action === 'strokes' && !checkRateLimit('disegna_draw', 150, 60, 'dev:' . substr(spiaTokenHash((string)($_SERVER['HTTP_X_SPIA_DEVICE'] ?? '')), 0, 24))) spiaFail('slow_down', 429);
    $db->exec('BEGIN IMMEDIATE');
    $device = spiaDevice($db);
    $room = spiaRoom($db, (int)$device['room_id']);
    $isHost = (int)$room['host_device_id'] === (int)$device['id'];
    $round = spiaRound($db, $room['round_id'] ? (int)$room['round_id'] : null);
    $playing = $round && $round['status'] === 'play';
    $fail = function (string $code, int $status = 400) use ($db) {
        $db->exec('ROLLBACK');
        spiaFail($code, $status);
    };
    $needHost = function () use ($isHost, $fail) { if (!$isHost) $fail('host_only', 403); };

    $handled = false;
    if (in_array($room['game'], PARTY_GAMES, true)) {
        $args = [$db, $room, $device, $isHost, $in, $action];
        if ($room['game'] === 'cucu') $args[] = $isAdmin;
        // "next" pressed twice, or while the game was moving on by itself: the phone says which phase it saw, a late press changes nothing
        $before = ($room['game'] . 'Load')($db, (int)$room['id']);
        $late = $action === 'next' && isset($in['phase']) && ($before['phase'] ?? null) !== $in['phase'];
        $r = $late ? true : ($room['game'] . 'Handle')(...$args);
        if (is_string($r)) $fail($r, in_array($r, PARTY_FORBIDDEN, true) ? 403 : 409);
        $handled = $r === true;
        if ($handled && in_array($action, ['strokes', 'pos', 'dial'], true)) {   // the drawing travels apart (?action=draw), the pointer too (?action=dial), a position is kept and nothing more: no new state for anybody
            $db->exec('COMMIT');
            jsonResponse(['success' => true]);
        }
        if (($before['status'] ?? '') === 'play') {
            $after = ($room['game'] . 'Load')($db, (int)$room['id']);
            if ($after['status'] === 'ended') partyFinished($db, $room, $after);
        }
        // not an action of that game: only the room actions shared by every game are allowed
        if (!$handled && !in_array($action, ['leave', 'kick', 'host', 'take', 'player_add', 'player_remove', 'reset_scores', 'me'], true)) {
            $fail('unknown_action');
        }
    }

    if (!$handled) switch ($action) {
        case 'leave':
            spiaRemoveDevice($db, $room, (int)$device['id']);
            break;

        case 'kick':
            $needHost();
            $target = (int)($in['device_id'] ?? 0);
            if ($target === (int)$device['id']) $fail('bad_target');
            $st = $db->prepare('SELECT 1 FROM spia_devices WHERE id = :d AND room_id = :r');
            $st->execute([':d' => $target, ':r' => $room['id']]);
            if (!$st->fetchColumn()) $fail('bad_target', 404);
            spiaRemoveDevice($db, $room, $target);
            break;

        case 'host':
            $needHost();
            $target = (int)($in['device_id'] ?? 0);
            $st = $db->prepare('SELECT 1 FROM spia_devices WHERE id = :d AND room_id = :r');
            $st->execute([':d' => $target, ':r' => $room['id']]);
            if (!$st->fetchColumn()) $fail('bad_target', 404);
            $db->prepare('UPDATE spia_rooms SET host_device_id = :d WHERE id = :id')->execute([':d' => $target, ':id' => $room['id']]);
            break;

        case 'take':
            // Move the players of an offline phone onto this one
            $target = (int)($in['device_id'] ?? 0);
            $st = $db->prepare('SELECT * FROM spia_devices WHERE id = :d AND room_id = :r');
            $st->execute([':d' => $target, ':r' => $room['id']]);
            $other = $st->fetch();
            if (!$other || $target === (int)$device['id']) $fail('bad_target', 404);
            if (time() - (int)$other['last_seen'] <= SPIA_OFFLINE_AFTER) $fail('still_online', 409);
            // only the host takes over a sleeping phone (or anyone, when the host's own phone is gone too): a player
            // must not be able to read another player's secret card by waiting for the screen to lock
            $hostRow = $db->prepare('SELECT last_seen FROM spia_devices WHERE id = :h');
            $hostRow->execute([':h' => (int)$room['host_device_id']]);
            $hostSeen = $hostRow->fetchColumn();
            if ((int)$room['host_device_id'] !== (int)$device['id'] && $hostSeen !== false && time() - (int)$hostSeen <= SPIA_OFFLINE_AFTER) $fail('not_host', 403);
            $db->prepare('UPDATE spia_players SET device_id = :me WHERE device_id = :d AND removed = 0')
               ->execute([':me' => $device['id'], ':d' => $target]);
            if ((int)$room['host_device_id'] === $target) {
                $db->prepare('UPDATE spia_rooms SET host_device_id = :me WHERE id = :id')->execute([':me' => $device['id'], ':id' => $room['id']]);
            }
            break;

        case 'player_add':
            spiaAddPlayer($db, $room, $device, (string)($in['name'] ?? ''), $isAdmin);
            break;

        case 'player_remove':
            $pid = (int)($in['player_id'] ?? 0);
            $st = $db->prepare('SELECT device_id FROM spia_players WHERE id = :id AND room_id = :r AND removed = 0');
            $st->execute([':id' => $pid, ':r' => $room['id']]);
            $owner = $st->fetchColumn();
            if ($owner === false) $fail('bad_target', 404);
            if ((int)$owner !== (int)$device['id'] && !$isHost) $fail('not_your_player', 403);
            spiaRemovePlayer($db, $room, $round, $pid);
            break;

        case 'me':
            // Admin only, and indistinguishable from a typo for everybody else
            if (!$isAdmin) $fail('unknown_action');
            $p = spiaOwnPlayer($db, $device, $in['player_id'] ?? 0);
            $db->prepare('UPDATE spia_players SET is_owner = 0 WHERE room_id = :r')->execute([':r' => $room['id']]);
            $db->prepare('UPDATE spia_players SET is_owner = 1 WHERE id = :id')->execute([':id' => $p['id']]);
            // no version bump: nothing visible changes for the other phones
            $db->exec('COMMIT');
            jsonResponse(['success' => true]);

        case 'settings':
            $needHost();
            $current = json_decode($room['settings'], true) ?: [];
            $new = spiaSanitizeSettings(is_array($in['settings'] ?? null) ? $in['settings'] : [], $current);
            $db->prepare('UPDATE spia_rooms SET settings = :s WHERE id = :id')->execute([':s' => json_encode($new), ':id' => $room['id']]);
            break;

        case 'start':
            $needHost();
            if ($playing) $fail('round_running', 409);
            $err = spiaStartRound($db, $room);
            if ($err) $fail($err);
            break;

        case 'end':
            $needHost();
            if (!$playing) $fail('no_round', 409);
            spiaEndRound($db, $room, $round, 'host', 'host_ended');
            break;

        case 'seen':
            if (!$round) $fail('no_round', 409);
            $p = spiaOwnPlayer($db, $device, $in['player_id'] ?? 0);
            $db->prepare('UPDATE spia_assign SET seen = 1 WHERE round_id = :r AND player_id = :p')
               ->execute([':r' => $round['id'], ':p' => $p['id']]);
            if ($playing) spiaMaybeStartTimer($db, $round);
            break;

        case 'vote_call':
            if (!$playing || empty($round['rules']['vote'])) $fail('no_round', 409);
            if ((int)$round['vote_open'] === 1) $fail('vote_open', 409);
            spiaOpenVote($db, $round, false);
            spiaAppendLog($db, $round, ['t' => 'vote', 'vote' => (int)$round['vote_no']]);
            break;

        case 'vote':
            if (!$playing || (int)$round['vote_open'] !== 1) $fail('no_vote', 409);
            $p = spiaOwnPlayer($db, $device, $in['player_id'] ?? 0);
            $alive = spiaAlive($db, $round);
            if (!isset($alive[(int)$p['id']])) $fail('you_are_out', 403);
            $target = (int)($in['target'] ?? -1);
            if ($target !== SPIA_NO_SPIES && (!isset($alive[$target]) || $target === (int)$p['id'])) $fail('bad_target');
            $db->prepare('INSERT OR REPLACE INTO spia_votes (round_id, vote_no, voter_id, target_id) VALUES (:r, :v, :p, :t)')
               ->execute([':r' => $round['id'], ':v' => $round['vote_no'], ':p' => $p['id'], ':t' => $target]);
            spiaMaybeCloseVote($db, $room, $round);
            break;

        case 'vote_close':
            // Host can count the votes cast so far (e.g. a phone went offline mid-vote)
            $needHost();
            if (!$playing || (int)$round['vote_open'] !== 1) $fail('no_vote', 409);
            spiaResolveVote($db, $room, $round);
            break;

        case 'guess':
            if (!$playing || empty($round['rules']['guess'])) $fail('no_round', 409);
            $p = spiaOwnPlayer($db, $device, $in['player_id'] ?? 0);
            $alive = spiaAlive($db, $round);
            $a = $alive[(int)$p['id']] ?? null;
            if (!$a) $fail('you_are_out', 403);
            if ((int)$a['is_spy'] !== 1) {
                // Answer privately, change nothing
                $db->exec('ROLLBACK');
                jsonResponse(['success' => true, 'not_spy' => true]);
            }
            $loc = (string)($in['location_id'] ?? '');
            if (!in_array($loc, $round['pool'], true)) $fail('bad_target');
            if ($loc === $round['location_id']) {
                spiaAppendLog($db, $round, ['t' => 'guess', 'p' => (int)$p['id'], 'loc' => $loc, 'ok' => true]);
                spiaEndRound($db, $room, $round, 'spies', 'guess_right', ['guesser' => (int)$p['id'], 'guess' => $loc]);
            } else {
                spiaEliminate($db, $round, (int)$p['id'], 'guess');
                spiaAppendLog($db, $round, ['t' => 'guess', 'p' => (int)$p['id'], 'loc' => $loc, 'ok' => false]);
                if (!empty($round['rules']['count_visible']) && spiaAliveSpies($db, $round) === 0) {
                    spiaEndRound($db, $room, $round, 'civilians', 'all_caught');
                } else {
                    spiaMaybeCloseVote($db, $room, $round);
                }
            }
            break;

        case 'reset_scores':
            $needHost();
            $db->prepare('UPDATE spia_players SET score = 0 WHERE room_id = :r')->execute([':r' => $room['id']]);
            break;

        default:
            $fail('unknown_action');
    }

    $roomStillThere = spiaRoom($db, (int)$room['id']);
    if ($roomStillThere) spiaBump($db, (int)$room['id']);
    $db->exec('COMMIT');

    if ($action === 'leave' || !$roomStillThere) jsonResponse(['success' => true, 'left' => true]);
    jsonResponse(spiaRoomView($db, spiaRoom($db, (int)$room['id']), $device, $isAdmin));
} catch (Throwable $e) {
    if (isset($db)) {
        try { $db->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no open transaction */ }
    }
    failInternal('SPIA', $e);
}
