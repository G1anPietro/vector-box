<?php
// public/api/domande_lib.php — "Awkward questions" (pages/domande.html, pages/appuntamento.html): the decks, the question of the day of the home page, the text of a proposed question.
require_once __DIR__ . '/helpers.php';

const QUESTION_DECKS = ['profonde', 'opinioni', 'attualita', 'amici', 'famiglia', 'viaggio', 'coppia', 'appuntamento'];   // the same ids as DECKS in js/domande.js

/** The questions of the site (format: tests/domande.test.js). */
function questionCards(): array {
    return json_decode((string)@file_get_contents(__DIR__ . '/../assets/domande/carte.json'), true) ?: [];
}

/** The question of the day, the same for everybody: only the date in Rome ('2026-12-26') decides. Not the ones for a couple or a first date, nor news of more than 60 days ago.
 *  Every card has its place on a ring and every day is a point on it, 0.618 of a turn after the day before: the points stay far from each other for weeks, and a card added
 *  or taken away only moves its neighbours. */
function questionOfDay(array $cards, string $day): ?array {
    $n = intdiv(strtotime($day . ' UTC'), 86400);
    $point = fmod($n * 0.6180339887498949, 1);
    $best = null;
    $near = 2.0;
    foreach ($cards as $c) {
        if (in_array($c['deck'], ['coppia', 'appuntamento'], true)) continue;
        $age = isset($c['date']) ? $n - intdiv(strtotime($c['date'] . '-01 UTC'), 86400) : 0;   // from the first day of its month
        if ($c['deck'] === 'attualita' && ($age < 0 || $age > 60)) continue;
        $gap = fmod(crc32($c['id']) / 4294967296 - $point + 1, 1);
        if ($gap < $near) [$best, $near] = [$c, $gap];
    }
    return $best;
}

/** A question as somebody typed it, cleaned; null when it is too short or too long. */
function questionClean(string $text, int $min = 10, int $max = 200): ?string {
    $text = preg_replace('/[\x00-\x1F\x7F\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', $text) ?? '';
    $text = trim(preg_replace('/\s+/u', ' ', $text));
    $n = textLength($text);
    return $n < $min || $n > $max ? null : $text;
}
