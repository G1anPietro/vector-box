<?php
// public/api/flashcard_lib.php — the flashcards of the class notes: when a card comes back, and how many wait today (api/flashcard.php, the daily reminder of notifiche_lib.php).

const FLASH_DAYS = [1, 3, 7, 14, 30, 60];   // days until a card of box 1, 2... comes back; box 0 = not known, still for today
const FLASH_KNOWN = 3;                      // from this box on a card counts as known

/** The next [box, due date] of a card. $grade: 0 not known, 1 almost, 2 known. With an exam ahead, the card comes back at the latest the day before it. */
function flashNext(int $box, int $grade, string $today, ?string $exam): array {
    if ($grade === 0) return [0, $today];
    $box = min(count(FLASH_DAYS), $grade === 1 ? max(1, $box) : $box + 1);
    $day = fn(string $from, string $step) => (new DateTimeImmutable($from))->modify($step)->format('Y-m-d');
    $due = $day($today, '+' . FLASH_DAYS[$box - 1] . ' days');
    if ($exam !== null && $exam > $today) $due = min($due, max($day($today, '+1 day'), $day($exam, '-1 day')));
    return [$box, $due];
}

/** The cards this person has already studied in a class and that are due by $today (their own decks, and the shared ones). */
function flashDueCount(PDO $db, int $classId, int $user, string $today): int {
    $st = $db->prepare('SELECT COUNT(*) FROM flash_progress p JOIN flash_cards c ON c.id = p.card_id JOIN flash_decks d ON d.id = c.deck_id
                        WHERE p.user_id = :u AND p.due_date <= :d AND d.class_id = :c AND (d.user_id = :u OR d.shared = 1)');
    $st->execute([':u' => $user, ':d' => $today, ':c' => $classId]);
    return (int)$st->fetchColumn();
}
