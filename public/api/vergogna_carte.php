<?php
// public/api/vergogna_carte.php — admin only: the cards that people wrote in their rooms of "Cards Without Shame" (table vergogna_cards).
//   GET                                      -> {cards: the ones waiting, then the approved ones; at most 300}
//   GET ?all=1                               -> {cards: every card of the site: [{kind, deck, it, en, mark, note, played, won, score}], place: how far the admin got}; score 1 = wins as often as luck would
//   POST {id, status: ok|no, deck, text}     -> ok: in everybody's deck (its number in VERGOGNA_DECKS), with the text as corrected; no: only its room keeps it
//   POST {kind, card, mark: off|look|''}     -> a card of the site (its English text): no longer dealt, to review, or nothing
//   POST {kind, card, note}                 -> what the admin says about that card, at most 500 characters; '' takes it away
//   POST {place}                            -> how far the admin got: the position of the card in the list
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/spia_lib.php';
require_once __DIR__ . '/vergogna_lib.php';

initSession();
requireAdmin();
try {
    $db = getDbConnection();
    if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['all'])) {
        $marks = $wins = $cards = [];
        foreach ($db->query('SELECT kind, card, mark, note FROM vergogna_marks')->fetchAll() as $m) $marks[$m['kind']][$m['card']] = $m;
        foreach ($db->query('SELECT card, played, won, due FROM vergogna_wins')->fetchAll() as $w) $wins[$w['card']] = $w;
        foreach (vergognaBank() as $kind => $all) {
            foreach ($all as $c) {
                $w = $kind === 'white' ? $wins[$c[2]] ?? null : null;
                $cards[] = ['kind' => $kind, 'deck' => $c[0], 'it' => $c[1], 'en' => $c[2], 'mark' => $marks[$kind][$c[2]]['mark'] ?? '', 'note' => $marks[$kind][$c[2]]['note'] ?? '', 'played' => (int)($w['played'] ?? 0), 'won' => (int)($w['won'] ?? 0), 'score' => $w ? round($w['won'] / $w['due'], 2) : 0];
            }
        }
        jsonResponse(['success' => true, 'cards' => $cards, 'place' => (int)$db->query("SELECT value FROM app_settings WHERE key = 'vergogna_place'")->fetchColumn()]);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $rows = $db->query("SELECT id, kind, text, lang, deck, status, created_at FROM vergogna_cards WHERE status IN ('new', 'ok') ORDER BY status = 'ok', id DESC LIMIT 300")->fetchAll();
        jsonResponse(['success' => true, 'cards' => array_map(fn($c) => ['id' => (int)$c['id'], 'deck' => (int)$c['deck'], 'created_at' => (int)$c['created_at']] + $c, $rows)]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('METHOD', 'Method not allowed', 405);
    requireCsrf();
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (isset($in['place'])) {   // shortcut: one place for all the admins, make it one each when there are two who read the cards
        if (!is_int($in['place']) || $in['place'] < 0 || $in['place'] > 100000) jsonFail('BAD_INPUT', 'No such place');
        $db->prepare("INSERT INTO app_settings (key, value) VALUES ('vergogna_place', :v) ON CONFLICT(key) DO UPDATE SET value = excluded.value")->execute([':v' => (string)$in['place']]);
        jsonResponse(['success' => true]);
    }
    if (isset($in['mark']) || isset($in['note'])) {
        $field = isset($in['mark']) ? 'mark' : 'note';   // one at a time: the other one stays as it is
        $value = is_string($in[$field]) ? trim($in[$field]) : null;
        $kind = $in['kind'] ?? '';
        $card = $in['card'] ?? '';
        if (!in_array($kind, ['black', 'white'], true) || !in_array($card, array_column(vergognaBank()[$kind], 2), true) || $value === null || ($field === 'mark' ? !in_array($value, ['off', 'look', ''], true) : textLength($value) > 500)) jsonFail('BAD_INPUT', 'No such card or mark, or the comment is too long');
        $db->prepare("INSERT INTO vergogna_marks (kind, card, mark, note) VALUES (:k, :c, :m, :n) ON CONFLICT(kind, card) DO UPDATE SET $field = excluded.$field")
            ->execute([':k' => $kind, ':c' => $card, ':m' => $field === 'mark' ? $value : '', ':n' => $field === 'note' ? $value : '']);
        $db->exec("DELETE FROM vergogna_marks WHERE mark = '' AND note = ''");
        jsonResponse(['success' => true]);
    }
    $st = $db->prepare('SELECT kind, text FROM vergogna_cards WHERE id = :i');
    $st->execute([':i' => (int)($in['id'] ?? 0)]);
    $card = $st->fetch();
    if (!$card) jsonFail('NOT_FOUND', 'No such card', 404);
    $status = $in['status'] ?? '';
    $deck = $in['deck'] ?? 0;
    $text = vergognaClean($card['kind'], is_string($in['text'] ?? null) ? $in['text'] : $card['text']);
    if (!in_array($status, ['ok', 'no'], true) || !is_int($deck) || !isset(VERGOGNA_DECKS[$deck]) || $text === null) jsonFail('BAD_INPUT', 'Check the text of the card');
    $db->prepare('UPDATE vergogna_cards SET status = :s, deck = :d, text = :t WHERE id = :i')->execute([':s' => $status, ':d' => $deck, ':t' => $text, ':i' => (int)$in['id']]);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('VERGOGNA_CARTE', $e);
}
