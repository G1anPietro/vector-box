<?php
// public/api/profilo_lib.php — one set of numbers about an account, used by three things: the profile page (pages/profilo.php),
// the achievements and "your year" (pages/anno.php). It also counts the matches played in the rooms (partyFinished, called by spia_lib.php and spia.php).
//
// Achievements: to add one, add ONE entry to ACHIEVEMENTS. 'stat' is a key of profileNumbers(); for a room game "x" the keys
// "played_x" and "won_x" exist by themselves. ONLY numbers the server judged or counted itself may be used: never the arcade scores
// (game_scores of the games other than subnet, personal_records), the Parola streak (the page says whether the day was won), the
// reading log or the reading progress: the browser sends those and could make them up.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/records_lib.php';
require_once __DIR__ . '/retention.php';

const PROFILE_TZ = 'Europe/Rome';
/** A match that ended for one of these reasons was not played to the end: it does not count. */
const ROOM_UNFINISHED = ['host_ended', 'too_few', 'nobody_left', 'spy_left'];

/** Line icons (24x24, like DESK_ICONS in includes/scrivania.php). */
const ACHIEVEMENT_ICONS = [
    'cup'    => '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3 5M17 6h3c0 3-1 5-3 5M12 15v4M8 20h8"/>',
    'dice'   => '<path d="M4 4h16v16H4z"/><path d="M8.5 8.5h.01M12 12h.01M15.5 15.5h.01"/>',
    'people' => '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M15.5 5a3.5 3.5 0 0 1 0 6.5M17.5 14.5c2.3.7 3.5 2.5 3.5 5.5"/>',
    'map'    => '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>',
    'star'   => '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/>',
    'spade'  => '<path d="M12 3c4 4 7 6 7 9.5a3.5 3.5 0 0 1-6 2.5l1.5 5h-5L11 15a3.5 3.5 0 0 1-6-2.5C5 9 8 7 12 3z"/>',
    'chips'  => '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
    'chat'   => '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
    'pen'    => '<path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3M13 20h7"/>',
    'cake'   => '<path d="M4 20V12h16v8zM4 15c2 2 4 2 5.3 0 1.3 2 4 2 5.4 0 1.3 2 3.3 2 5.3 0M12 12V8M12 5.5v.01"/>',
    'bulb'   => '<path d="M9 18h6M10 21h4M9 18c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8"/>',
    'word'   => '<path d="M12 6v14M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1z"/>',
    'net'    => '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5M12 12l-6 5M12 12l6 5"/>',
    'stairs' => '<path d="M4 5h4v4h4v4h4v4h4v3H4z"/>',
    'tick'   => '<path d="M5 3h14v18H5zM8 8l1.5 1.5L12 7M14 8h2M8 14l1.5 1.5L12 13M14 14h2"/>',
];

/** id => it/en: [name, how to get it]; icon; stat >= min. 'private' = about school: shown to its owner only. */
const ACHIEVEMENTS = [
    'room_1'      => ['it' => ['Si comincia', 'Finisci una partita in una stanza.'], 'en' => ['Here we go', 'Finish a match in a room.'], 'icon' => 'dice', 'stat' => 'played', 'min' => 1],
    'room_10'     => ['it' => ['Habitué', 'Finisci 10 partite nelle stanze.'], 'en' => ['Regular', 'Finish 10 matches in the rooms.'], 'icon' => 'people', 'stat' => 'played', 'min' => 10],
    'room_50'     => ['it' => ['Anima della festa', 'Finisci 50 partite nelle stanze.'], 'en' => ['Life of the party', 'Finish 50 matches in the rooms.'], 'icon' => 'people', 'stat' => 'played', 'min' => 50],
    'win_1'       => ['it' => ['Prima vittoria', 'Vinci una partita in una stanza.'], 'en' => ['First win', 'Win a match in a room.'], 'icon' => 'cup', 'stat' => 'won', 'min' => 1],
    'win_10'      => ['it' => ['Ci hai preso gusto', 'Vinci 10 partite nelle stanze.'], 'en' => ['Getting a taste for it', 'Win 10 matches in the rooms.'], 'icon' => 'cup', 'stat' => 'won', 'min' => 10],
    'win_50'      => ['it' => ['Da battere', 'Vinci 50 partite nelle stanze.'], 'en' => ['The one to beat', 'Win 50 matches in the rooms.'], 'icon' => 'cup', 'stat' => 'won', 'min' => 50],
    'games_5'     => ['it' => ['Curioso', 'Gioca a 5 giochi diversi nelle stanze.'], 'en' => ['Curious', 'Play 5 different room games.'], 'icon' => 'map', 'stat' => 'games', 'min' => 5],
    'games_15'    => ['it' => ['Giro completo', 'Gioca a 15 giochi diversi nelle stanze.'], 'en' => ['Grand tour', 'Play 15 different room games.'], 'icon' => 'map', 'stat' => 'games', 'min' => 15],
    'wins_5games' => ['it' => ['Buono a tutto', 'Vinci in 5 giochi diversi.'], 'en' => ['All-rounder', 'Win in 5 different games.'], 'icon' => 'star', 'stat' => 'won_games', 'min' => 5],
    'spy_5'       => ['it' => ['Occhio di falco', 'Vinci 5 volte a Chi è la spia?'], 'en' => ['Hawk eye', "Win Who's the spy? 5 times."], 'icon' => 'star', 'stat' => 'won_spia', 'min' => 5],
    'lupus_5'     => ['it' => ['Sopravvissuto', 'Vinci 5 volte a Lupus.'], 'en' => ['Survivor', 'Win Lupus 5 times.'], 'icon' => 'star', 'stat' => 'won_lupus', 'min' => 5],
    'poker_1'     => ['it' => ['Piatto ricco', 'Vinci una mano di poker.'], 'en' => ['The pot is yours', 'Win a poker hand.'], 'icon' => 'spade', 'stat' => 'poker_won', 'min' => 1],
    'poker_100'   => ['it' => ['Al tavolo verde', 'Gioca 100 mani di poker.'], 'en' => ['At the green table', 'Play 100 poker hands.'], 'icon' => 'spade', 'stat' => 'poker_played', 'min' => 100],
    'poker_won50' => ['it' => ['Faccia da poker', 'Vinci 50 mani di poker.'], 'en' => ['Poker face', 'Win 50 poker hands.'], 'icon' => 'spade', 'stat' => 'poker_won', 'min' => 50],
    'poker_pot'   => ['it' => ['Tutto dentro', 'Vinci un piatto da almeno 2000 fiches.'], 'en' => ['All in', 'Win a pot of at least 2000 chips.'], 'icon' => 'chips', 'stat' => 'poker_pot', 'min' => 2000],
    'roulette_full' => ['it' => ['In pieno', 'Prendi un numero pieno alla roulette.'], 'en' => ['Straight up', 'Hit a single number at roulette.'], 'icon' => 'chips', 'stat' => 'roulette_full', 'min' => 1],
    'chat_1'      => ['it' => ['Ciao a tutti', 'Scrivi il primo messaggio in chat.'], 'en' => ['Hello everyone', 'Write your first chat message.'], 'icon' => 'chat', 'stat' => 'messages', 'min' => 1],
    'chat_100'    => ['it' => ['Chiacchierone', 'Scrivi 100 messaggi in chat.'], 'en' => ['Chatterbox', 'Write 100 chat messages.'], 'icon' => 'chat', 'stat' => 'messages', 'min' => 100],
    'chat_1000'   => ['it' => ['Voce del posto', 'Scrivi 1000 messaggi in chat.'], 'en' => ['Voice of the place', 'Write 1000 chat messages.'], 'icon' => 'chat', 'stat' => 'messages', 'min' => 1000],
    'wall_1'      => ['it' => ['Io sono stato qui', 'Firma il muro.'], 'en' => ['I was here', 'Sign the wall.'], 'icon' => 'pen', 'stat' => 'wall', 'min' => 1],
    'days_30'     => ['it' => ['Un mese insieme', 'Hai un account da 30 giorni.'], 'en' => ['One month together', 'Your account is 30 days old.'], 'icon' => 'cake', 'stat' => 'days', 'min' => 30],
    'days_365'    => ['it' => ['Buon compleanno', 'Hai un account da un anno.'], 'en' => ['Happy birthday', 'Your account is one year old.'], 'icon' => 'cake', 'stat' => 'days', 'min' => 365],
    'idea_1'      => ['it' => ['Ho un’idea', 'Proponi un’idea per il sito.'], 'en' => ['I have an idea', 'Suggest an idea for the site.'], 'icon' => 'bulb', 'stat' => 'ideas', 'min' => 1],
    'idea_done'   => ['it' => ['Detto, fatto', 'Una tua idea è stata realizzata.'], 'en' => ['Said and done', 'One of your ideas was built.'], 'icon' => 'bulb', 'stat' => 'ideas_done', 'min' => 1],
    'dialect_1'   => ['it' => ['Parla come mangi', 'Una tua parola è nel dizionario dei dialetti.'], 'en' => ['Mother tongue', 'One of your words is in the dialect dictionary.'], 'icon' => 'word', 'stat' => 'dialect', 'min' => 1],
    'dialect_10'  => ['it' => ['Custode del dialetto', '10 tue parole sono nel dizionario dei dialetti.'], 'en' => ['Keeper of the dialect', '10 of your words are in the dialect dictionary.'], 'icon' => 'word', 'stat' => 'dialect', 'min' => 10],
    'subnet_1'    => ['it' => ['Maschera giusta', 'Fai almeno 50 punti a Subnetting rush.'], 'en' => ['Right mask', 'Score at least 50 points in Subnetting rush.'], 'icon' => 'net', 'stat' => 'subnet', 'min' => 50],
    'subnet_hard' => ['it' => ['Amministratore di rete', 'Fai almeno 100 punti a Subnetting rush, livello difficile.'], 'en' => ['Network administrator', 'Score at least 100 points in Subnetting rush, hard level.'], 'icon' => 'net', 'stat' => 'subnet_hard', 'min' => 100],
    'dungeon_10'  => ['it' => ['Sotto la scuola', 'Arriva al piano 10 nella Sfida del giorno del Dungeon.'], 'en' => ['Under the school', "Reach floor 10 in the Dungeon's Daily challenge."], 'icon' => 'stairs', 'stat' => 'dungeon_floor', 'min' => 10],
    'dungeon_7'   => ['it' => ['Turno di guardia', 'Arriva al piano 5 nella Sfida del giorno del Dungeon in 7 giorni diversi.'], 'en' => ['Night shift', "Reach floor 5 in the Dungeon's Daily challenge on 7 different days."], 'icon' => 'stairs', 'stat' => 'dungeon_days', 'min' => 7],
    'quiz_10'     => ['it' => ['Ripasso fatto', 'Dai 10 risposte giuste nei quiz degli Appunti.'], 'en' => ['Revision done', 'Give 10 right answers in the Notes quizzes.'], 'icon' => 'tick', 'stat' => 'quiz_right', 'min' => 10, 'private' => true],
    'quiz_100'    => ['it' => ['Secchione', 'Dai 100 risposte giuste nei quiz degli Appunti.'], 'en' => ['Bookworm', 'Give 100 right answers in the Notes quizzes.'], 'icon' => 'tick', 'stat' => 'quiz_right', 'min' => 100, 'private' => true],
];

// ---------- matches in the rooms ----------

/** Who won a finished room match, as player ids. A game with teams or roles says it here, or with its own xWinners($g); the others through result.winners, result.winner or rows. */
function roomWinners(string $game, array $g): array {
    if (function_exists($game . 'Winners')) return ($game . 'Winners')($g);
    $res = $g['result'] ?? [];
    $w = $res['winner'] ?? null;
    $in = fn(array $map, array $values) => array_map('intval', array_keys(array_filter($map, fn($v) => in_array($v, $values, true))));   // player id => team or role
    switch ($game) {
        case 'bingo': return array_slice($res['winners'] ?? [], 0, 1);   // the others of the podium are placed, they did not win
        case 'codenames': case 'mimo': return $w === null ? [] : $in($g['team'], [$w]);
        case 'navale': return $w === null ? [] : $g['teams'][$w];
        case 'proibita': return $w === null ? [] : $g['teams'][$w];
        case 'undercover': return $in($g['roles'], ['civilians' => ['civ'], 'undercover' => ['und', 'white'], 'white' => ['white']][$w] ?? []);
    }
    if (isset($res['winners'])) return array_map('intval', $res['winners']);
    if (array_key_exists('winner', $res)) return is_int($w) ? [$w] : [];
    $top = $res['rows'][0]['pts'] ?? 0;   // standings, best first
    return $top > 0 ? array_column(array_filter($res['rows'], fn($r) => $r['pts'] === $top), 'p') : [];
}

/** Who played a room match, as player ids ('in_game' is Lupus, 'teams' the games that keep only those). */
function roomPlayers(array $g): array {
    return $g['order'] ?? $g['in_game'] ?? array_merge(...array_values($g['teams'] ?? []));
}

/** A match of a room game has just ended (called inside the room's transaction, exactly once per match). */
function partyFinished(PDO $db, array $room, array $g): void {
    if (in_array($g['result']['reason'] ?? '', ROOM_UNFINISHED, true)) return;
    if (isset($g['moved']) && count($g['moved']) < 2) return;   // Table for two: somebody resigned before both had moved
    roomCount($db, (int)$room['id'], (string)$room['game'], roomPlayers($g), roomWinners((string)$room['game'], $g));
}

/**
 * Adds a finished match to the accounts that played it. Only a phone with ONE player counts (with more, nobody knows which one is
 * the account), and at least two different people must have played: alone with two browser windows on one account nothing counts.
 */
function roomCount(PDO $db, int $roomId, string $game, array $playerIds, array $winnerIds): void {
    $st = $db->prepare('SELECT p.id, p.device_id, d.user_id FROM spia_players p JOIN spia_devices d ON d.id = p.device_id WHERE p.room_id = :r AND p.removed = 0');
    $st->execute([':r' => $roomId]);
    $phones = [];
    foreach ($st->fetchAll() as $p) if (in_array((int)$p['id'], array_map('intval', $playerIds), true)) $phones[$p['device_id']][] = $p;
    $people = [];   // account, or phone of a guest => player id (0 = more than one)
    foreach ($phones as $dev => $players) {
        $who = $players[0]['user_id'] ? 'u' . $players[0]['user_id'] : 'd' . $dev;
        $people[$who] = count($players) === 1 && !isset($people[$who]) ? (int)$players[0]['id'] : 0;
    }
    if (count($people) < 2) return;
    $month = (new DateTimeImmutable('now', new DateTimeZone(PROFILE_TZ)))->format('Y-m');
    $up = $db->prepare('INSERT INTO room_months (user_id, month, game, played, won) VALUES (:u, :m, :g, 1, :w)
                        ON CONFLICT(user_id, month, game) DO UPDATE SET played = played + 1, won = won + excluded.won');
    foreach ($people as $who => $pid) {
        if ($who[0] !== 'u' || !$pid) continue;
        $up->bindValue(':u', (int)substr($who, 1), PDO::PARAM_INT);
        $up->bindValue(':m', $month);
        $up->bindValue(':g', $game);
        $up->bindValue(':w', in_array($pid, $winnerIds, true) ? 1 : 0, PDO::PARAM_INT);
        $up->execute();
    }
}

/** Room games of an account, the most played first: [game => [played, won]]. $year = only that year. */
function roomGames(PDO $db, int $userId, ?int $year = null): array {
    $st = $db->prepare('SELECT game, SUM(played) AS played, SUM(won) AS won FROM room_months WHERE user_id = :u AND month >= :a AND month <= :b GROUP BY game ORDER BY 2 DESC, 3 DESC, 1');
    $st->execute([':u' => $userId, ':a' => $year ? "$year-01" : '', ':b' => $year ? "$year-12" : '9']);
    $out = [];
    foreach ($st->fetchAll() as $r) $out[$r['game']] = [(int)$r['played'], (int)$r['won']];
    return $out;
}

/** When the site started counting the matches (unix time). */
function roomStatsSince(PDO $db): int {
    return (int)$db->query("SELECT value FROM app_settings WHERE key = 'room_stats_since'")->fetchColumn();
}

/** The name of a room game, from the list of the games. */
function roomGameName(string $game, bool $it): string {
    static $names = null;
    if ($names === null) foreach (require __DIR__ . '/../includes/giochi-elenco.php' as $g) $names[$g['href']] = $g['name'];
    return $names["$game.html"][$it ? 'it' : 'en'] ?? $game;
}

// ---------- numbers and achievements ----------

/** Everything an achievement can ask for: judged or counted by the server only. */
function profileNumbers(PDO $db, int $userId): array {
    $n = ['played' => 0, 'won' => 0, 'games' => 0, 'won_games' => 0];
    foreach (roomGames($db, $userId) as $game => [$played, $won]) {
        $n['played'] += $played;
        $n['won'] += $won;
        $n['games']++;
        if ($won) $n['won_games']++;
        $n["played_$game"] = $played;
        $n["won_$game"] = $won;
    }
    $st = $db->prepare("SELECT
        (SELECT COUNT(*) FROM transmissions WHERE user_id = a.id AND COALESCE(is_deleted, 0) = 0) AS messages,
        (SELECT COUNT(*) FROM guestbook WHERE user_id = a.id AND is_deleted = 0) AS wall,
        (SELECT COUNT(*) FROM news_ideas WHERE user_id = a.id) AS ideas,
        (SELECT COUNT(*) FROM news_ideas WHERE user_id = a.id AND status = 'done') AS ideas_done,
        (SELECT COUNT(*) FROM dialect_words WHERE author_id = a.id AND status = 'approved') AS dialect,
        (SELECT COALESCE(SUM(correct), 0) FROM quiz_answers WHERE user_id = a.id) AS quiz_right,
        (SELECT COALESCE(MAX(score), 0) FROM game_scores WHERE user_id = a.id AND game = 'subnet') AS subnet,
        (SELECT COALESCE(MAX(score), 0) FROM game_scores WHERE user_id = a.id AND game = 'subnet' AND variant = 'hard') AS subnet_hard,
        (SELECT COALESCE(MAX(full_hits), 0) FROM roulette_accounts WHERE user_id = a.id) AS roulette_full,
        (SELECT COALESCE(MAX(depth), 0) FROM dungeon_runs WHERE user_id = a.id AND status = 'ok') AS dungeon_floor,
        (SELECT COUNT(*) FROM dungeon_runs WHERE user_id = a.id AND status = 'ok' AND depth >= 5) AS dungeon_days,
        COALESCE(p.hands_played, 0) AS poker_played, COALESCE(p.hands_won, 0) AS poker_won, COALESCE(p.biggest_pot, 0) AS poker_pot,
        CAST(COALESCE(julianday('now') - julianday(a.created_at), 0) AS INTEGER) AS days
        FROM accounts a LEFT JOIN poker_stats p ON p.user_id = a.id WHERE a.id = :u");
    $st->execute([':u' => $userId]);
    return $n + array_map('intval', $st->fetch() ?: []);
}

/** [achievement id => when it was earned], the newest first. */
function achievementsOf(PDO $db, int $userId): array {
    $st = $db->prepare('SELECT achievement, earned_at FROM achievements WHERE user_id = :u ORDER BY earned_at DESC, achievement');
    $st->execute([':u' => $userId]);
    return array_intersect_key(array_map('intval', $st->fetchAll(PDO::FETCH_KEY_PAIR)), ACHIEVEMENTS);
}

/** Gives the achievements whose condition is now true. Returns the ids given by THIS call: never the same one twice. */
function achievementsCheck(PDO $db, int $userId, ?array $numbers = null): array {
    $numbers ??= profileNumbers($db, $userId);
    $have = achievementsOf($db, $userId);
    $add = $db->prepare('INSERT OR IGNORE INTO achievements (user_id, achievement, earned_at) VALUES (:u, :a, :t)');
    $new = [];
    foreach (ACHIEVEMENTS as $id => $a) {
        if (isset($have[$id]) || ($numbers[$a['stat']] ?? 0) < $a['min']) continue;
        $add->execute([':u' => $userId, ':a' => $id, ':t' => time()]);
        if ($add->rowCount()) $new[] = $id;
    }
    return $new;
}

// ---------- the profile ----------

/**
 * The profile of $name as $viewerId may see it, or null: an account that does not exist, is banned or is hidden gives the SAME answer.
 * 'level': 'own' everything; 'users' what the owner agreed to show; 'basic' (nothing chosen yet) only what the site already showed to anybody: name, bio, registration.
 * Never here: e-mail, IP, classes, last access; the reading is shown to others only when profile_books is on, and only as a number.
 */
function profileView(PDO $db, string $name, int $viewerId): ?array {
    $st = $db->prepare('SELECT id, username, is_admin, created_at, bio, is_banned, profile_vis, profile_books FROM accounts WHERE username = :u');
    $st->execute([':u' => $name]);
    $a = $st->fetch();
    if (!$a) return null;
    $id = (int)$a['id'];
    $own = $id === $viewerId;
    if (!$own && ((int)$a['is_banned'] === 1 || $a['profile_vis'] === 'none')) return null;
    $out = ['name' => $a['username'], 'admin' => (int)$a['is_admin'] === 1, 'bio' => (string)$a['bio'], 'since' => substr((string)$a['created_at'], 0, 7),
            'level' => $own ? 'own' : ($a['profile_vis'] === 'users' ? 'users' : 'basic')];
    if ($out['level'] === 'basic') return $out;

    $n = profileNumbers($db, $id);
    $new = $own ? achievementsCheck($db, $id, $n) : [];
    $out += ['numbers' => $n, 'rooms' => roomGames($db, $id), 'rooms_since' => roomStatsSince($db), 'records' => recordsOfAccount($db, $id), 'new' => $new, 'books' => null];
    $out['achievements'] = $own ? achievementsOf($db, $id) : array_filter(achievementsOf($db, $id), fn($k) => empty(ACHIEVEMENTS[$k]['private']), ARRAY_FILTER_USE_KEY);
    if ($own || (int)$a['profile_books'] === 1) {
        $st = $db->prepare('SELECT COUNT(*) FROM reading_progress WHERE user_id = :u AND percentage >= 99');
        $st->execute([':u' => $id]);
        $out['books'] = (int)$st->fetchColumn();
    }
    if ($own) $out += ['vis' => $a['profile_vis'], 'show_books' => (int)$a['profile_books'] === 1];
    return $out;
}

// ---------- your year ----------

/** The numbers of a year of an account (in January still the year before). A part with nothing in it is null; 'from' = the count starts later than 1 January. */
function yearOf(PDO $db, int $userId, ?int $now = null): array {
    $now ??= time();
    $tz = new DateTimeZone(PROFILE_TZ);
    $today = (new DateTimeImmutable("@$now"))->setTimezone($tz);
    $year = (int)$today->format('Y') - ($today->format('n') === '1' ? 1 : 0);
    $a = (new DateTimeImmutable("$year-01-01", $tz))->getTimestamp();
    $b = (new DateTimeImmutable(($year + 1) . '-01-01', $tz))->getTimestamp();
    $q = function (string $sql, array $p) use ($db, $userId) { $s = $db->prepare($sql); $s->execute([':u' => $userId] + $p); return $s; };
    $days = [];   // local day => messages and quiz answers
    $day = fn(int $t) => (new DateTimeImmutable("@$t"))->setTimezone($tz)->format('Y-m-d');

    // chat: retention.php deletes the old messages, so the count may start after 1 January
    $from = max($a, $now - retentionDays('CHAT') * 86400);
    $messages = 0;
    foreach ($q("SELECT substr(created_at, 1, 13) AS h, COUNT(*) AS n FROM transmissions
                 WHERE user_id = :u AND created_at >= :a AND created_at < :b AND COALESCE(is_deleted, 0) = 0 GROUP BY h",
               [':a' => gmdate('Y-m-d H:i:s', $from), ':b' => gmdate('Y-m-d H:i:s', $b)])->fetchAll() as $r) {
        $messages += (int)$r['n'];
        $d = $day((int)strtotime($r['h'] . ':00:00 UTC'));
        $days[$d] = ($days[$d] ?? 0) + (int)$r['n'];
    }
    $quiz = ['answers' => 0, 'right' => 0];
    foreach ($q('SELECT answered_at / 3600 AS h, COUNT(*) AS n, SUM(correct) AS ok FROM quiz_answers WHERE user_id = :u AND answered_at >= CAST(:a AS INTEGER) AND answered_at < CAST(:b AS INTEGER) GROUP BY h', [':a' => $a, ':b' => $b])->fetchAll() as $r) {
        $quiz['answers'] += (int)$r['n'];
        $quiz['right'] += (int)$r['ok'];
        $d = $day((int)$r['h'] * 3600);
        $days[$d] = ($days[$d] ?? 0) + (int)$r['n'];
    }
    arsort($days);
    $games = roomGames($db, $userId, $year);
    $since = roomStatsSince($db);
    $records = [];
    foreach (recordsOfAccount($db, $userId) as $game => $variants) if (array_filter($variants, fn($r) => $r['at'] >= $a && $r['at'] < $b)) $records[] = $game;
    $read = $q('SELECT COALESCE(SUM(pages), 0) AS pages, COALESCE(SUM(seconds), 0) AS seconds FROM reading_log WHERE user_id = :u AND day >= :a AND day <= :b', [':a' => "$year-01-01", ':b' => "$year-12-31"])->fetch();
    $books = (int)$q('SELECT COUNT(*) FROM reading_progress WHERE user_id = :u AND percentage >= 99 AND updated_at >= :a AND updated_at < :b',
        [':a' => gmdate('Y-m-d H:i:s', $a), ':b' => gmdate('Y-m-d H:i:s', $b)])->fetchColumn();
    $out = [
        'year' => $year,
        'messages' => $messages ? ['n' => $messages, 'from' => $from > $a ? $from : null] : null,
        'rooms' => $games ? ['played' => array_sum(array_column($games, 0)), 'won' => array_sum(array_column($games, 1)), 'top' => (string)array_key_first($games), 'from' => $since > $a ? $since : null] : null,
        'records' => $records ?: null,
        'reading' => (int)$read['pages'] || (int)$read['seconds'] >= 60 || $books ? ['pages' => (int)$read['pages'], 'minutes' => intdiv((int)$read['seconds'], 60), 'books' => $books] : null,
        'quiz' => $quiz['answers'] ? $quiz : null,
        'day' => $days ? ['day' => (string)array_key_first($days), 'n' => reset($days), 'from' => $from > $a ? $from : null] : null,
    ];
    $out['few'] = count(array_filter([$out['messages'], $out['rooms'], $out['records'], $out['reading'], $out['quiz']])) < 2;
    $out['achievements'] = array_keys(array_filter(achievementsOf($db, $userId), fn($t) => $t >= $a && $t < $b)) ?: null;
    return $out;
}
