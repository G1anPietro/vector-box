<?php
// public/api/famiglia.php — the machines of the house (famiglia_lib.php).
//
// POST {action: "wake", name}                                   the admin turns a machine on (session + CSRF)
// POST {action: "monitor_on" | "monitor_off" | "lock" | "unlock" | "hibernate" | "off", name}   the admin commands a machine that is on (FAMILY_ACTIONS)
// POST {name, battery, charging, jobs: [{name, kind, pct, note}]}   a machine sends its own state: `Authorization: Bearer FAMILY_TOKEN`.
//      No CSRF token here: a browser never adds that header by itself.
require_once __DIR__ . '/famiglia_lib.php';
require_once __DIR__ . '/rate_limiter.php';

header('Cache-Control: no-store');
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        if (!checkRateLimit('family_report', 60, 300)) jsonFail('slow_down', 'Too many requests', 429);
        $token = (string)envValue('FAMILY_TOKEN', '');
        if (strlen($token) < 32 || !hash_equals('Bearer ' . $token, (string)$_SERVER['HTTP_AUTHORIZATION'])) jsonFail('unknown_token', 'Unknown token', 401);
        $in = readJsonBody();
        $name = is_string($in['name'] ?? null) ? $in['name'] : '';
        if (!isset(familyMachines()[$name])) jsonFail('unknown_machine', 'Unknown machine', 404);
        familySave(getDbConnection(), $name, $in);
        jsonResponse(['success' => true]);
    }
    initSession();
    requireCsrf();
    requireAdmin();
    $in = readJsonBody();
    $action = is_string($in['action'] ?? null) ? $in['action'] : '';
    $machine = familyMachines()[is_string($in['name'] ?? null) ? $in['name'] : ''] ?? ['mac' => '', 'user' => ''];
    if (isset(FAMILY_ACTIONS[$action])) {
        if ($machine['user'] === '') jsonFail('unknown_machine', 'Unknown machine', 404);
        if (!checkRateLimit('family_do', 40, 600)) jsonFail('slow_down', 'Too many attempts', 429);
        $said = familyTell($machine, $action);
        if ($said === 'nobody') jsonFail('nobody', 'Nobody is logged in there', 409);
        if ($said === 'failed') jsonFail('failed', 'The machine could not do it', 502);
        if ($said !== 'ok') jsonFail('no_answer', 'The machine did not answer', 502);
        jsonResponse(['success' => true]);
    }
    if ($action !== 'wake') jsonFail('unknown_action', 'Unknown action');
    $mac = $machine['mac'];
    if ($mac === '') jsonFail('unknown_machine', 'Unknown machine', 404);
    if (!checkRateLimit('family_wake', 10, 600)) jsonFail('slow_down', 'Too many attempts', 429);
    if (!familyWake($mac)) jsonFail('not_sent', 'The signal could not be sent', 502);
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('FAMILY', $e);
}
