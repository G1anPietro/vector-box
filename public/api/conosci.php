<?php
// public/api/conosci.php — "How well do you know me?" (pages/conosci.html, js/conosci.js). No account: the owner of a quiz has a secret token
// that stays on that phone, the friends have the code of the link. The questions are in assets/conosci/domande.json; here only their ids and
// the number of the chosen answer. Everything goes 30 days after the quiz was made (api/retention.php), or when its owner deletes it.
//   GET  ?id=<id>                                        {name, questions:[id…], expires_at}: never the right answers, nor who has played
//   POST {action:'create', name, answers:[[id,n]…]}      -> {id, token, expires_at}
//   POST {action:'play', id, name, answers:[n…]}         -> {score, right:[n…]}: the answers leave only here, after the friend's own
//   POST {action:'results', id, token}                   -> {name, answers, plays:[{name, score, at}], expires_at}
//   POST {action:'delete', id, token}
require_once __DIR__ . '/link_lib.php';

const CONOSCI_QUESTIONS = 10;
const CONOSCI_MAX_PLAYS = 100;

function conosciQuiz(PDO $db, $id): array {
    $q = linkRow($db, 'conosci_quizzes', $id);
    $q['answers'] = json_decode($q['answers'], true);
    $q['expires_at'] = (int)$q['created_at'] + retentionDays('CONOSCI') * 86400;
    if ($q['expires_at'] <= time()) throw linkGone();
    return $q;
}

function conosciPost(PDO $db, string $action, array $in): ?array {
    if ($action === 'create') {
        $name = linkText($in['name'] ?? null);
        $list = $in['answers'] ?? null;
        $all = json_decode((string)file_get_contents(dirname(__DIR__) . '/assets/conosci/domande.json'), true);
        $clean = [];
        foreach (is_array($list) && count($list) === CONOSCI_QUESTIONS ? $list : [] as $a) {
            [$qid, $n] = [$a[0] ?? null, $a[1] ?? null];
            if (is_string($qid) && isset($all[$qid]) && is_int($n) && $n >= 0 && $n < count($all[$qid]['en']) - 1) $clean[$qid] = [$qid, $n];
        }
        if (count($clean) !== CONOSCI_QUESTIONS) throw new LinkRefused('bad_input', 'Invalid quiz');   // the same question twice counts as one
        linkLimit('conosci_create', 20, 3600);
        [$id, $token, $now] = [linkCode(), linkCode(), time()];
        $db->prepare('INSERT INTO conosci_quizzes (id, token_hash, name, answers, created_at) VALUES (:id, :t, :n, :a, :c)')
           ->execute([':id' => $id, ':t' => hash('sha256', $token), ':n' => $name, ':a' => json_encode(array_values($clean)), ':c' => $now]);
        return ['id' => $id, 'token' => $token, 'expires_at' => $now + retentionDays('CONOSCI') * 86400];
    }

    if ($action === 'play') {
        linkLimit('conosci_play', 60, 600);   // a whole class can share one address
        return linkWrite($db, function () use ($db, $in) {
            $q = conosciQuiz($db, $in['id'] ?? null);
            $name = linkText($in['name'] ?? null);
            $mine = $in['answers'] ?? null;
            $right = array_column($q['answers'], 1);
            if (!is_array($mine) || array_keys($mine) !== array_keys($right) || array_filter($mine, fn($n) => !is_int($n) || $n < 0 || $n > 9)) throw new LinkRefused('bad_input', 'Answer every question');
            $score = count(array_filter($right, fn($n, $i) => $mine[$i] === $n, ARRAY_FILTER_USE_BOTH));
            $st = $db->prepare('SELECT COUNT(*) AS plays, SUM(name_key = :k) AS taken FROM conosci_plays WHERE quiz_id = :q');
            $st->execute([':q' => $q['id'], ':k' => spiaNameKey($name)]);
            $now = $st->fetch();
            $st->closeCursor();
            if ($now['taken']) throw new LinkRefused('name_taken', 'Somebody has already played with this name', 409);
            if ($now['plays'] >= CONOSCI_MAX_PLAYS) throw new LinkRefused('full', 'Too many people have played this quiz', 409);
            $db->prepare('INSERT INTO conosci_plays (quiz_id, name, name_key, score, created_at) VALUES (:q, :n, :k, :s, :c)')
               ->execute([':q' => $q['id'], ':n' => $name, ':k' => spiaNameKey($name), ':s' => $score, ':c' => time()]);
            return ['score' => $score, 'right' => $right];
        });
    }

    if ($action === 'results') {
        linkLimit('conosci_results', 120, 60, false);
        $q = conosciQuiz($db, $in['id'] ?? null);
        linkOwner($q['token_hash'], $in['token'] ?? null);
        $st = $db->prepare('SELECT name, score, created_at AS at FROM conosci_plays WHERE quiz_id = :q ORDER BY score DESC, id');
        $st->execute([':q' => $q['id']]);
        return ['name' => $q['name'], 'answers' => $q['answers'], 'plays' => $st->fetchAll(), 'expires_at' => $q['expires_at']];
    }

    if ($action === 'delete') return linkWrite($db, function () use ($db, $in) {
        $q = conosciQuiz($db, $in['id'] ?? null);
        linkOwner($q['token_hash'], $in['token'] ?? null);
        $db->prepare('DELETE FROM conosci_plays WHERE quiz_id = :q')->execute([':q' => $q['id']]);
        $db->prepare('DELETE FROM conosci_quizzes WHERE id = :q')->execute([':q' => $q['id']]);
        return [];
    });
    return null;
}

linkServe('CONOSCI', function (PDO $db) {
    linkLimit('conosci_open', 120, 60, false);
    $q = conosciQuiz($db, $_GET['id'] ?? null);
    return ['name' => $q['name'], 'questions' => array_column($q['answers'], 0), 'expires_at' => $q['expires_at']];
}, 'conosciPost');
