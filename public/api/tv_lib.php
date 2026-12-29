<?php
// public/api/tv_lib.php — the television of a room (public/tv.html): what everybody at the table may see, and nothing else.
// The view is BUILT from the list below, field by field. It is never the phones' view with something taken away: a field nobody wrote here
// does not come out, so a new game (or a new field) shows nothing until somebody decides that it is public. tests/tv.test.js plays every game.
// Not here, on purpose: roles, secret words and questions, cards in hand, fleets, hidden dice, who voted for whom before the count.

/** Public fields per game. 'a' = the whole field, 'a' => [...] = only those inside it, '*' = each element. */
const TV_FIELDS = [
    'lupus' => ['status', 'phase', 'day', 'alive', 'timer_ends', 'dead' => ['*' => ['p', 'role']], 'dawn' => ['day', 'died'], 'lynch' => ['day', 'p'],
        'vote' => ['open', 'voted'], 'result' => ['winner', 'reason', 'roles']],
    'cucu' => ['status', 'phase', 'hand', 'dealer', 'turn', 'alive', 'reveal' => ['cards', 'loser'], 'result' => ['winner', 'reason', 'lives']],
    'botola' => ['status', 'phase', 'round', 'alive', 'lives', 'answered', 'q' => ['text', 'options', 'left'], 'reveal' => ['right', 'hit'], 'next_left', 'result' => ['winner', 'reason']],
    'probabile' => ['status', 'phase', 'round', 'rules' => ['rounds'], 'active', 'voted', 'q' => ['text', 'left'], 'reveal' => ['counts', 'marked'], 'next_left', 'result' => ['reason', 'rows']],
    'preferiresti' => ['status', 'phase', 'round', 'rules' => ['rounds'], 'active', 'voted', 'q' => ['a', 'b', 'left'], 'reveal' => ['a', 'b', 'scorers'], 'next_left', 'result' => ['reason', 'rows']],
    'bomba' => ['status', 'phase', 'round', 'alive', 'lives', 'holder', 'q' => ['text'], 'boom' => ['p', 'out'], 'next_left', 'result' => ['winner', 'reason']],
    'undercover' => ['status', 'phase', 'round', 'alive', 'out' => ['*' => ['p', 'role']], 'speaker', 'voted', 'last' => ['p', 'role'], 'guess' => ['p', 'ok', 'text'], 'next_left',
        'result' => ['winner', 'reason', 'civ', 'und', 'rows']],
    'mimo' => ['status', 'phase', 'round', 'rounds', 'team_of', 'score', 'team', 'mime', 'left', 'got', 'last' => ['team', 'n', 'words'], 'result' => ['winner', 'reason']],
    'obbligo' => ['status', 'phase', 'lap', 'laps', 'active', 'cur', 'card' => ['k', 'text'], 'pts', 'voted', 'left', 'reveal' => ['ok', 'no', 'result'], 'next_left', 'result' => ['reason', 'winners']],
    'proibita' => ['status', 'phase', 'turn', 'turns', 'team', 'teams', 'score', 'giver', 'guardian', 'turn_pts', 'left', 'next_left', 'log' => ['*' => ['r', 'word']], 'result' => ['winner', 'reason']],
    'indovina' => ['status', 'phase', 'round', 'total', 'active', 'scores', 'limit', 'keeper', 'answers', 'left', 'next_left', 'reveal' => ['p', 'word'], 'result' => ['reason', 'winners']],
    'bugiardo' => ['status', 'phase', 'round', 'total', 'active', 'scores', 'question', 'qtype', 'opts', 'answered', 'shown', 'voted', 'next_left', 'last' => ['kind', 'liar', 'true', 'fake'], 'result' => ['reason', 'winners']],
    'bandiere' => ['status', 'phase', 'round', 'total', 'alive', 'points', 'answered', 'q' => ['kind', 'flag', 'prompt', 'options', 'left'], 'reveal' => ['right', 'gain', 'info'], 'next_left', 'result' => ['reason', 'winners']],
    'bingo' => ['status', 'active', 'counts', 'pool', 'said', 'winners' => ['*' => ['p', 'place']], 'result' => ['reason']],
    'storia' => ['status', 'phase', 'active', 'turn', 'turns_total', 'writer', 'left', 'read_left', 'story' => ['*' => ['t', 'tr']], 'voted', 'result' => ['reason', 'winners', 'best', 'story']],
    'scommessa' => ['status', 'phase', 'round', 'rounds', 'active', 'cur', 'target', 'stake', 'card' => ['text'], 'chips', 'voted', 'left', 'reveal' => ['result', 'ok', 'no'], 'next_left', 'result' => ['reason', 'winners']],
    'inventato' => ['status', 'phase', 'round', 'total', 'active', 'points', 'answered', 'q' => ['text', 'left'], 'reveal' => ['truth', 'explain', 'gain'], 'next_left', 'result' => ['reason', 'winners']],
    'dieci' => ['status', 'phase', 'round', 'rounds', 'active', 'target', 'scores', 'wrote', 'voted', 'q' => ['left'], 'items' => ['*' => ['text']], 'reveal' => ['rows'], 'next_left', 'result' => ['reason', 'rows']],
    'vergogna' => ['status', 'phase', 'round', 'rules' => ['goal'], 'active', 'judge', 'scores', 'black', 'played', 'q' => ['left'], 'answers', 'reveal' => ['p', 'i'], 'next_left', 'result' => ['reason', 'winners']],
    'processo' => ['status', 'phase', 'round', 'total', 'active', 'scores', 'defendant', 'lawyer', 'prosecutor', 'charge', 'speaker', 'left', 'voted', 'verdict' => ['guilty', 'g', 'i', 'best'], 'sentence', 'result' => ['reason', 'winners']],
    'scritto' => ['status', 'phase', 'round', 'total', 'active', 'scores', 'q', 'wrote', 'items' => ['*' => ['text', 'by', 'votes']], 'k', 'done', 'result' => ['reason', 'winners']],
    // no mission before the end, not even how many were accused
    'missioni' => ['status', 'phase', 'active', 'scores', 'names', 'ends', 'log' => ['*' => ['e', 'p', 'to', 't', 'by', 'st', 'text', 'q']], 'result' => ['reason', 'winners']],
    'onda' => ['status', 'phase', 'round', 'total', 'active', 'team_of', 'team', 'giver', 'scores', 'scale', 'clue', 'pos', 'side', 'gain', 'target', 'result' => ['reason', 'team', 'winners', 'max']],
    'nomi' => ['status', 'phase', 'round', 'rounds', 'active', 'letter', 'scores', 'sent', 'q' => ['left'], 'rules' => ['cats'], 'review' => ['round', 'next_left'], 'result' => ['reason', 'rows']],
    'quizlive' => ['status', 'phase', 'n', 'total', 'board', 'answered', 'q' => ['text', 'options', 'left'], 'reveal' => ['right', 'counts', 'gains'], 'next_left', 'result' => ['reason', 'winners', 'ranking']],
    'codenames' => ['status', 'phase', 'team', 'cap', 'turn', 'clue', 'made', 'left', 'cards' => ['*' => ['w', 'up', 'c']], 'result' => ['winner', 'reason']],
    'catena' => ['status', 'phase', 'round', 'total', 'alive', 'points', 'challenge' => ['start', 'target', 'best'], 'prog' => ['*' => ['clicks', 'done']], 'winner', 'left', 'next_left', 'result' => ['reason', 'winners']],
    'dadi' => ['status', 'phase', 'round', 'alive', 'left', 'total', 'turn', 'bid', 'shown' => ['bid', 'by', 'count', 'true', 'loser', 'hands'], 'next_left', 'result' => ['winner', 'reason']],
    'navale' => ['status', 'phase', 'rules' => ['size'], 'teams', 'ready', 'boards' => ['*' => ['shots', 'hits', 'sunk']], 'turn', 'shooter', 'last' => ['team', 'p', 'cell', 'hit', 'sunk'], 'result' => ['winner', 'reason']],
    // Memory: 'cards' has a drawing only for the cards that are face up (tavoloView)
    'tavolo' => ['status', 'phase', 'kind', 'seats', 'turn', 'last', 'line', 'board', 'cards', 'open', 'owner', 'result' => ['winner', 'reason']],
    'telefono' => ['status', 'phase', 'active', 'step', 'steps', 'done', 'left', 'at', 'total', 'pages' => ['*' => ['p', 'k', 't', 'tr', 'd', 'n']], 'result' => ['reason', 'rows', 'winners']],
    'disegna' => ['status', 'phase', 'active', 'turn', 'turns', 'tid', 'beat', 'drawer', 'scores', 'got', 'feed', 'mask', 'left', 'last', 'result'],
    // no place at all, not even the area: who hides, who was found, the hints as words
    'nascondino' => ['status', 'phase', 'rules' => ['radius', 'move'], 'active', 'hiders', 'seekers', 'loose', 'ready', 'found' => ['*' => ['p', 't', 'by']], 'left', 'next_left',
        'clues' => ['*' => ['id', 'at', 'kind', 'by', 'target', 'r', 'q', 'ans', 'text']], 'result' => ['reason', 'winners', 'rows']],
];
/** "Who's the Spy" keeps its round in tables of its own: the same list, for the field "round" of spiaView(). */
const TV_ROUND_FIELDS = ['number', 'status', 'spy_count', 'all_seen', 'starter', 'timer_ends', 'out', 'vote' => ['open', 'voted'], 'result' => ['winner', 'reason', 'spies', 'location_id']];

/** A new array with the listed fields of $from, and only those. */
function tvPick(array $from, array $fields): array {
    $out = [];
    foreach ($fields as $k => $inside) {
        if (is_int($k)) { if (array_key_exists($inside, $from)) $out[$inside] = $from[$inside]; }
        elseif ($k === '*') foreach ($from as $i => $row) $out[$i] = tvPick((array)$row, $inside);
        elseif (isset($from[$k])) $out[$k] = tvPick((array)$from[$k], $inside);
    }
    return $out;
}

/** What a television shows of this room: read as a phone that is nobody's (device -1), then picked from the list. */
function tvView(PDO $db, array $room): array {
    $game = $room['game'];
    $all = spiaRoomView($db, $room, ['id' => -1], false);
    $out = ['success' => true, 'now' => $all['now'], 'code' => $room['code'], 'game' => $game,
        'players' => array_map(fn($p) => tvPick($p, ['id', 'name', 'score']), $all['players'])];
    $state = $game === 'spia' ? $all['round'] : $all[$game];
    // Quiz live has a state before the match too (the questions written by the host, 'lobby'): the television still shows the code of the room
    $out['play'] = $state && $state['status'] !== 'lobby' ? tvPick($state, $game === 'spia' ? TV_ROUND_FIELDS : (TV_FIELDS[$game] ?? [])) : null;
    return $out;
}

/** The key of a television: the room and a signature, so that the four letters are tried only through the rate limit. Nothing is stored. */
function tvKey(PDO $db, array $room): string {
    require_once __DIR__ . '/mailer.php';   // mailSecret(): the secret this site signs its links with
    return $room['id'] . '.' . substr(hash_hmac('sha256', "tv:{$room['id']}:{$room['code']}:{$room['created_at']}", mailSecret($db)), 0, 40);
}

function tvRoom(PDO $db, string $key): ?array {
    $room = spiaRoom($db, (int)strtok($key, '.'));   // not (int)$key: "7.1e4..." would be 71000
    return $room && hash_equals(tvKey($db, $room), $key) ? $room : null;
}
