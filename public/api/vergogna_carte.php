<?php
// public/api/vergogna_carte.php — admin only: the cards that people wrote in their rooms of "Cards Without Shame" (table vergogna_cards).
//   GET                                      -> {cards: the ones waiting, then the approved ones; at most 300}
//   GET ?all=1                               -> {cards: every card of the site: [{kind, deck, it, en, mark, played, won, score}]}; score 1 = wins as often as luck would
//   POST {id, status: ok|no, deck, text}     -> ok: in everybody's deck (0 always, 1 news, 2 18+), with the text as corrected; no: only its room keeps it
//   POST {kind, card, mark: off|look|''}     -> a card of the site (its English text): no longer dealt, to review, or nothing
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/spia_lib.php';
require_once __DIR__ . '/vergogna_lib.php';

initSession();
requireAdmin();
try {
    $db = getDbConnection();
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['all'])) {
        $marks = $wins = $cards = [];
        foreach ($db->query('SELECT kind, card, mark FROM vergogna_marks')->fetchAll() as $m) $marks[$m['kind']][$m['card']] = $m['mark'];
        foreach ($db->query('SELECT card, played, won, due FROM vergogna_wins')->fetchAll() as $w) $wins[$w['card']] = $w;
        foreach (vergognaBank() as $kind => $all) {
            foreach ($all as $c) {
                $w = $kind === 'white' ? $wins[$c[2]] ?? null : null;
                $cards[] = ['kind' => $kind, 'deck' => $c[0], 'it' => $c[1], 'en' => $c[2], 'mark' => $marks[$kind][$c[2]] ?? '', 'played' => (int)($w['played'] ?? 0), 'won' => (int)($w['won'] ?? 0), 'score' => $w ? round($w['won'] / $w['due'], 2) : 0];
            }
        }
        jsonResponse(['success' => true, 'cards' => $cards]);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $rows = $db->query("SELECT id, kind, text, lang, deck, status, created_at FROM vergogna_cards WHERE status IN ('new', 'ok') ORDER BY status = 'ok', id DESC LIMIT 300")->fetchAll();
        jsonResponse(['success' => true, 'cards' => array_map(fn($c) => ['id' => (int)$c['id'], 'deck' => (int)$c['deck'], 'created_at' => (int)$c['created_at']] + $c, $rows)]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('METHOD', 'Method not allowed', 405);
    requireCsrf();
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (isset($in['mark'])) {
        $kind = $in['kind'] ?? '';
        $card = $in['card'] ?? '';
        if (!in_array($kind, ['black', 'white'], true) || !in_array($card, array_column(vergognaBank()[$kind], 2), true) || !in_array($in['mark'], ['off', 'look', ''], true)) jsonFail('BAD_INPUT', 'No such card or mark');
        if ($in['mark'] === '') $db->prepare('DELETE FROM vergogna_marks WHERE kind = :k AND card = :c')->execute([':k' => $kind, ':c' => $card]);
        else $db->prepare('INSERT INTO vergogna_marks (kind, card, mark) VALUES (:k, :c, :m) ON CONFLICT(kind, card) DO UPDATE SET mark = excluded.mark')->execute([':k' => $kind, ':c' => $card, ':m' => $in['mark']]);
        jsonResponse(['success' => true]);
    }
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
