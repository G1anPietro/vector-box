<?php
// public/api/vergogna_carte.php — admin only: the cards that people wrote in their rooms of "Cards Without Shame" (table vergogna_cards).
//   GET                                      -> {cards: the ones waiting, then the approved ones; at most 300,
//                                                 wins: [{it, en, played, won, score}] the white cards of the site played five times or more, best first; score 1 = as luck would do}
//   POST {id, status: ok|no, deck, text}     -> ok: in everybody's deck (0 always, 1 news, 2 18+), with the text as corrected; no: only its room keeps it
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/spia_lib.php';
require_once __DIR__ . '/vergogna_lib.php';

initSession();
requireAdmin();
try {
    $db = getDbConnection();
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $rows = $db->query("SELECT id, kind, text, lang, deck, status, created_at FROM vergogna_cards WHERE status IN ('new', 'ok') ORDER BY status = 'ok', id DESC LIMIT 300")->fetchAll();
        $it = array_column(vergognaBank()['white'], 1, 2);   // a card that is no longer in the decks is left out
        $wins = [];
        foreach ($db->query('SELECT card, played, won, won / due AS score FROM vergogna_wins WHERE played >= 5 ORDER BY score DESC, played DESC')->fetchAll() as $w) {
            if (isset($it[$w['card']])) $wins[] = ['it' => $it[$w['card']], 'en' => $w['card'], 'played' => (int)$w['played'], 'won' => (int)$w['won'], 'score' => round((float)$w['score'], 2)];
        }
        jsonResponse(['success' => true, 'wins' => $wins, 'cards' => array_map(fn($c) => ['id' => (int)$c['id'], 'deck' => (int)$c['deck'], 'created_at' => (int)$c['created_at']] + $c, $rows)]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('METHOD', 'Method not allowed', 405);
    requireCsrf();
    $in = json_decode((string)file_get_contents('php://input'), true);
    $st = $db->prepare('SELECT kind, text FROM vergogna_cards WHERE id = :i');
    $st->execute([':i' => (int)($in['id'] ?? 0)]);
    $card = $st->fetch();
    if (!$card) jsonFail('NOT_FOUND', 'No such card', 404);
    $status = $in['status'] ?? '';
    $deck = $in['deck'] ?? 0;
    $text = vergognaClean($card['kind'], is_string($in['text'] ?? null) ? $in['text'] : $card['text']);
    if (!in_array($status, ['ok', 'no'], true) || !in_array($deck, [0, 1, 2, 3], true) || $text === null) jsonFail('BAD_INPUT', 'Check the text of the card');
    $db->prepare('UPDATE vergogna_cards SET status = :s, deck = :d, text = :t WHERE id = :i')->execute([':s' => $status, ':d' => $deck, ':t' => $text, ':i' => (int)$in['id']]);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('VERGOGNA_CARTE', $e);
}
