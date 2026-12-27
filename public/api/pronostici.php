<?php
// public/api/pronostici.php — "Predictions" (pages/pronostici.html, js/pronostici.js). No account and no money: some questions, a link, everybody
// picks one answer for each. Nobody else's picks leave the server before the closing, only how many people have answered.
// Only who made it has the token that closes, marks the right answers, adds a question, takes a person off or deletes it all.
// Picks and right answers are numbers of the list of answers, from 0; a question is known by its place, so they are only ever added at the end.
//   GET  ?id=<id>   {title, questions:[{q, o:[…], r}], closes_at, closed, count, people:[{id, name, p:[…]}] (empty until closed), expires_at}
//                   r = null not known yet, a number = the right answer, -1 = cancelled, no points; times are UTC, in seconds
//   POST {action:'create', title, closes_at|null, questions:[{q, o}]}   -> {token} + the same
//   POST {action:'answer', id, name, secret, p:[number|null, …]}        the secret is made by the phone: the same one again changes that answer
//   POST {action:'add', id, token, q, o} | {action:'close', id, token} | {action:'mark', id, token, question, r}
//   POST {action:'off', id, token, person} | {action:'delete', id, token}
require_once __DIR__ . '/link_lib.php';

const PRONO_MAX_QUESTIONS = 30;
const PRONO_MAX_ANSWERS = 20;
const PRONO_MAX_PEOPLE = 60;

function pronoGame(PDO $db, $id): array {
    $g = linkRow($db, 'pronostici_games', $id);
    $g['questions'] = json_decode($g['questions'], true);
    $g['closed'] = $g['closes_at'] !== null && $g['closes_at'] <= time();
    $g['expires_at'] = max($g['changed_at'], (int)$g['closes_at']) + retentionDays('PRONOSTICI') * 86400;
    if ($g['expires_at'] <= time()) throw linkGone();
    return $g;
}
function pronoView(PDO $db, $id): array {
    $g = pronoGame($db, $id);
    $st = $db->prepare('SELECT id, name, picks FROM pronostici_people WHERE game_id = :g ORDER BY id');
    $st->execute([':g' => $g['id']]);
    $people = array_map(fn($x) => ['id' => $x['id'], 'name' => $x['name'], 'p' => json_decode($x['picks'], true)], $st->fetchAll());
    return ['id' => $g['id'], 'title' => $g['title'], 'questions' => $g['questions'], 'closes_at' => $g['closes_at'], 'closed' => $g['closed'],
        'count' => count($people), 'people' => $g['closed'] ? $people : [], 'expires_at' => $g['expires_at']];
}

function pronoText($s, int $max): string {
    $t = is_string($s) && strlen($s) <= 500 ? spiaCleanName($s, $max) : '';
    if ($t === '') throw new LinkRefused('bad_question', 'Write the question and its answers');
    return $t;
}
/** A question as it is saved, from {q, o}. */
function pronoQuestion($in): array {
    $o = is_array($in) && is_array($in['o'] ?? null) ? array_values($in['o']) : [];
    if (count($o) < 2 || count($o) > PRONO_MAX_ANSWERS) throw new LinkRefused('bad_question', 'A question has from 2 to 20 answers');
    $q = ['q' => pronoText($in['q'] ?? null, 100), 'o' => array_map(fn($x) => pronoText($x, 50), $o), 'r' => null];
    if (count(array_unique($q['o'])) !== count($q['o'])) throw new LinkRefused('twice', 'The same thing is written twice');
    return $q;
}
function pronoQuestions(array $list): array {
    if (count($list) > PRONO_MAX_QUESTIONS) throw new LinkRefused('many', 'Too many questions', 409);
    if (count(array_unique(array_column($list, 'q'))) !== count($list)) throw new LinkRefused('twice', 'The same thing is written twice');
    return $list;
}

function pronoPost(PDO $db, string $action, array $in): ?array {
    if ($action === 'create') {
        $title = linkText($in['title'] ?? null, 60);
        $closes = $in['closes_at'] ?? null;
        if ($closes !== null && (!is_int($closes) || $closes <= time() || $closes > time() + 400 * 86400)) throw new LinkRefused('bad_time', 'The closing time must be in the future, within a year');
        $list = is_array($in['questions'] ?? null) ? array_values($in['questions']) : [];
        if (!$list) throw new LinkRefused('bad_question', 'Write at least one question');
        if (count($list) > PRONO_MAX_QUESTIONS) throw new LinkRefused('many', 'Too many questions', 409);
        $list = pronoQuestions(array_map('pronoQuestion', $list));
        linkLimit('pronostici_create', 20, 3600);
        [$id, $token] = [linkCode(), linkCode()];
        $db->prepare('INSERT INTO pronostici_games (id, token_hash, title, questions, closes_at, changed_at) VALUES (:id, :t, :n, :q, :c, :at)')
           ->execute([':id' => $id, ':t' => hash('sha256', $token), ':n' => $title, ':q' => json_encode($list), ':c' => $closes, ':at' => time()]);
        return ['token' => $token] + pronoView($db, $id);
    }
    if (!in_array($action, ['answer', 'add', 'close', 'mark', 'off', 'delete'], true)) return null;

    linkLimit('pronostici_write', 300, 600);   // a whole class can share one address
    return linkWrite($db, function () use ($db, $action, $in) {
        $g = pronoGame($db, $in['id'] ?? null);
        $key = [':g' => $g['id']];
        if ($action !== 'answer') linkOwner($g['token_hash'], $in['token'] ?? null);
        if ($action === 'delete') {
            $db->prepare('DELETE FROM pronostici_people WHERE game_id = :g')->execute($key);
            $db->prepare('DELETE FROM pronostici_games WHERE id = :g')->execute($key);
            return [];
        }
        if ($g['closed'] && in_array($action, ['answer', 'add', 'close'], true)) throw new LinkRefused('closed', 'It is closed', 409);
        $list = $g['questions'];
        $set = ['closes_at' => $g['closes_at'], 'questions' => $list];
        if ($action === 'answer') pronoAnswer($db, $g, $in);
        elseif ($action === 'add') $set['questions'] = pronoQuestions([...$list, pronoQuestion($in)]);
        elseif ($action === 'close') $set['closes_at'] = time();
        elseif ($action === 'off') $db->prepare('DELETE FROM pronostici_people WHERE game_id = :g AND id = :i')->execute($key + [':i' => is_int($in['person'] ?? null) ? $in['person'] : 0]);
        else {   // before the closing the answers could still be changed to the right one
            if (!$g['closed']) throw new LinkRefused('open', 'Close it first', 409);
            [$n, $r] = [$in['question'] ?? null, $in['r'] ?? null];
            if (!is_int($n) || !isset($list[$n]) || ($r !== null && $r !== -1 && (!is_int($r) || !isset($list[$n]['o'][$r])))) throw new LinkRefused('bad_input', 'Invalid answer');
            $set['questions'][$n]['r'] = $r;
        }
        $db->prepare('UPDATE pronostici_games SET questions = :q, closes_at = :c, changed_at = :at WHERE id = :g')
           ->execute($key + [':q' => json_encode($set['questions']), ':c' => $set['closes_at'], ':at' => time()]);
        return pronoView($db, $g['id']);
    });
}

/** Saves the picks of one phone: a new person, or the same one again. */
function pronoAnswer(PDO $db, array $g, array $in): void {
    $name = linkText($in['name'] ?? null);
    $p = $in['p'] ?? null;
    $ok = linkIsCode($in['secret'] ?? null) && is_array($p) && array_is_list($p) && count($p) <= count($g['questions']) && array_filter($p, 'is_int');
    foreach ($ok ? $p : [] as $n => $x) $ok = $ok && ($x === null || (is_int($x) && isset($g['questions'][$n]['o'][$x])));
    if (!$ok) throw new LinkRefused('bad_input', 'Invalid answers');
    $hash = hash('sha256', $in['secret']);
    $st = $db->prepare('SELECT id, name_key, secret_hash FROM pronostici_people WHERE game_id = :g');
    $st->execute([':g' => $g['id']]);
    $people = $st->fetchAll();
    $mine = null;
    foreach ($people as $x) {
        if (hash_equals($x['secret_hash'], $hash)) $mine = $x['id'];
        elseif ($x['name_key'] === spiaNameKey($name)) throw new LinkRefused('name_taken', 'Somebody has already answered with this name', 409);
    }
    $row = [':n' => $name, ':k' => spiaNameKey($name), ':p' => json_encode($p)];
    if ($mine !== null) {
        $db->prepare('UPDATE pronostici_people SET name = :n, name_key = :k, picks = :p WHERE id = :i')->execute($row + [':i' => $mine]);
        return;
    }
    if (count($people) >= PRONO_MAX_PEOPLE) throw new LinkRefused('full', 'Too many people', 409);
    $db->prepare('INSERT INTO pronostici_people (game_id, name, name_key, picks, secret_hash) VALUES (:g, :n, :k, :p, :s)')->execute($row + [':g' => $g['id'], ':s' => $hash]);
}

linkServe('PRONOSTICI', function (PDO $db) {
    linkLimit('pronostici_open', 300, 60, false);
    return pronoView($db, $_GET['id'] ?? null);
}, 'pronoPost');
