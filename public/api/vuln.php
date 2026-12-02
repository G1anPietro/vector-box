<?php
// public/api/vuln.php — "Spot the bug": short pieces of code with ONE vulnerable line (bank: lib/vuln-snippets.json).
// No account, no table: the server picks the snippet and judges the click; the vulnerable line never reaches the page before.
//
// GET  ?action=question&level=easy|hard|mix&exclude=1,2,3   -> {success, id, lang, level, lines: [string]}   (NO answer)
// POST {id, line}  (+ CSRF)   line = index of the clicked line (0-based)
//        -> {success, right: bool, bad, fix, owasp, name: {it,en}, why: {it,en}}
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

initSession();
header('Cache-Control: no-store');

function vulnBank(): array {
    static $bank = null;
    if ($bank === null) $bank = json_decode((string)@file_get_contents(dirname(__DIR__, 2) . '/lib/vuln-snippets.json'), true) ?: [];
    return $bank;
}

try {
    $bank = vulnBank();
    if (!$bank) jsonFail('no_snippets', 'Snippets are not available', 503);

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        requireCsrf();
        if (!checkRateLimit('vuln_check', 300, 600)) jsonFail('slow_down', 'Too many requests', 429);
        $in = readJsonBody();
        $id = $in['id'] ?? null;
        $line = $in['line'] ?? null;
        if (!is_int($id) || !isset($bank[$id])) jsonFail('bad_snippet', 'Unknown snippet', 400);
        if (!is_int($line) || $line < 0 || $line >= count($bank[$id]['lines'])) jsonFail('bad_line', 'Unknown line', 400);
        // shortcut: judged per id with no served-question token, so the answer can be asked twice; the score is a personal record only, seal the id (see bandiere_solo.php) if a public ranking appears
        $s = $bank[$id];
        jsonResponse(['success' => true, 'right' => $line === $s['bad'], 'bad' => $s['bad'], 'fix' => $s['fix'],
                      'owasp' => $s['owasp'], 'name' => $s['name'], 'why' => $s['why']]);
    }

    if (($_GET['action'] ?? '') !== 'question') jsonFail('unknown_action', 'Unknown action', 400);
    if (!checkRateLimit('vuln_question', 300, 600)) jsonFail('slow_down', 'Too many requests', 429);
    $level = in_array($_GET['level'] ?? '', ['easy', 'hard'], true) ? $_GET['level'] : 'mix';
    $exclude = array_slice(array_map('intval', array_filter(explode(',', (string)($_GET['exclude'] ?? '')), 'is_numeric')), 0, 100);
    $pick = fn(array $skip) => array_values(array_filter(array_keys($bank), fn($i) => ($level === 'mix' || $bank[$i]['level'] === $level) && !in_array($i, $skip, true)));
    $cands = $pick($exclude) ?: $pick([]);   // all of that level already seen: start over
    $i = $cands[random_int(0, count($cands) - 1)];
    jsonResponse(['success' => true, 'id' => $i, 'lang' => $bank[$i]['lang'], 'level' => $bank[$i]['level'], 'lines' => $bank[$i]['lines']]);
} catch (Throwable $e) {
    failInternal('VULN', $e);
}
