<?php
// public/api/domande.php — the questions people propose on pages/domande.html (table question_ideas). No name and no account is kept.
//   GET ?l=it                                -> {cards: the approved ones written in that language: [{id: 'u7', deck, text, next}]}
//   POST {text, l}                           -> a proposal (10-200 characters, 5 a day per address): nobody sees it until an admin says yes
//   GET ?all=1                               -> admin only: {cards: the ones waiting, then the approved ones; at most 300}
//   POST {id, status: ok|no, deck, text, next}  admin only: ok = in everybody's deck, with the text as corrected and the second line (may be empty)
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/domande_lib.php';
require_once __DIR__ . '/rate_limiter.php';

initSession();
try {
    $db = getDbConnection();
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['all'])) {
        requireAdmin();
        $rows = $db->query("SELECT id, text, next, lang, deck, status, created_at FROM question_ideas WHERE status IN ('new', 'ok') ORDER BY status = 'ok', id DESC LIMIT 300")->fetchAll();
        jsonResponse(['success' => true, 'cards' => array_map(fn($c) => ['id' => (int)$c['id'], 'created_at' => (int)$c['created_at']] + $c, $rows)]);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $st = $db->prepare("SELECT 'u' || id AS id, deck, text, next FROM question_ideas WHERE status = 'ok' AND lang = :l ORDER BY question_ideas.id");
        $st->execute([':l' => is_string($_GET['l'] ?? null) ? $_GET['l'] : '']);
        jsonResponse(['success' => true, 'cards' => $st->fetchAll()]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('METHOD', 'Method not allowed', 405);
    requireCsrf();
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($in)) jsonFail('BAD_INPUT', 'JSON expected');
    $text = questionClean(is_string($in['text'] ?? null) ? $in['text'] : '');

    if (!isset($in['id'])) {
        $lang = $in['l'] ?? '';
        if ($text === null) jsonFail('BAD_INPUT', 'The question must be 10-200 characters');
        if (!is_string($lang) || !isset(UI_LANGS[$lang])) jsonFail('BAD_INPUT', 'No such language');
        if (!checkRateLimit('question_add', 5, 86400)) jsonFail('RATE', 'Too many questions today, try again tomorrow', 429);
        if ((int)$db->query("SELECT COUNT(*) FROM question_ideas WHERE status = 'new'")->fetchColumn() >= 300) jsonFail('LIMIT', 'Too many questions are waiting: try again in a few days', 429);
        // the same words again: kept as refused, so the admin does not read them twice
        $db->prepare("INSERT INTO question_ideas (text, lang, status, created_at) VALUES (:t, :l, CASE WHEN EXISTS (SELECT 1 FROM question_ideas WHERE text = :t) THEN 'no' ELSE 'new' END, :n)")
            ->execute([':t' => $text, ':l' => $lang, ':n' => time()]);
        jsonResponse(['success' => true]);
    }

    requireAdmin();
    $next = questionClean(is_string($in['next'] ?? null) ? $in['next'] : '', 0);
    if (!in_array($in['status'] ?? '', ['ok', 'no'], true) || !in_array($in['deck'] ?? '', QUESTION_DECKS, true) || $text === null || $next === null) jsonFail('BAD_INPUT', 'Check the text of the question');
    $st = $db->prepare('UPDATE question_ideas SET status = :s, deck = :d, text = :t, next = :x WHERE id = :i');
    $st->execute([':s' => $in['status'], ':d' => $in['deck'], ':t' => $text, ':x' => $next, ':i' => (int)$in['id']]);
    if (!$st->rowCount()) jsonFail('NOT_FOUND', 'No such question', 404);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('DOMANDE', $e);
}
