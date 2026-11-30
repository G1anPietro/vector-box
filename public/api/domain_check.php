<?php
// public/api/domain_check.php — "Domain check" tool, in two steps so the page can show each part as soon as it is ready.
//   POST {host}                       -> {success, host, token, expires_in, sections:[...]}   validates + resolves the host, costs ONE rate-limit unit, hands out a signed ticket (3 minutes)
//   POST {token, section[, host]}     -> {success, section, checks:[...], extra:{...}}        one part of the report; no extra rate-limit unit, but each section is capped at 2 calls per ticket
// Anyone may use it (CSRF + rate limit). The server connects to hosts the visitor names, so everything risky (SSRF, DNS rebinding, redirects) is in
// domain_check_lib.php, and every section re-resolves and re-validates the addresses it touches. The ticket only says "this host was accepted".
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/classi_lib.php';   // appSetting()
require_once __DIR__ . '/domain_check_lib.php';

initSession();
header('Content-Type: application/json');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') jsonFail('method', 'POST only', 405);
requireCsrf();
$in = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($in)) jsonFail('bad_request', 'Send JSON like {"host":"example.com"}', 400);

function dcSecret(PDO $db): string {
    $s = appSetting($db, 'domain_check_secret');
    if (!$s) { $s = bin2hex(random_bytes(32)); appSettingSet($db, 'domain_check_secret', $s); }
    return $s;
}

@set_time_limit(40);   // each section has its own 25 s budget; every network step is at most 4 s
try {
    $db = getDbConnection();
    if (is_string($in['token'] ?? null)) {
        // ---- one section ----
        $section = is_string($in['section'] ?? null) ? $in['section'] : '';
        if (!in_array($section, DC_SECTIONS, true)) jsonFail('bad_section', 'Unknown section', 400);
        $t = dcTokenVerify($in['token'], getClientIp(), dcSecret($db), time());
        if (!isset($t['ok'])) jsonFail($t['error'], 'This check ticket is not valid any more: start the check again', 403);
        if (isset($in['host']) && (!is_string($in['host']) || strtolower($in['host']) !== $t['host'])) jsonFail('wrong_host', 'The ticket is for another host', 403);
        if (!checkRateLimit('domain_check_sec', 150, 300, null, false, true) || !checkRateLimit('dcs_' . $section, 2, 300, $t['nonce'], false, true)) {
            jsonFail('RATE', 'This part was already checked: start a new check', 429);
        }
        $ctx = dcCtx($t['host']);
        if (isset($ctx['refused'])) jsonFail($ctx['refused'], 'That name does not point to a public address', 400);
        $r = dcSection($section, $ctx);
        jsonResponse(['success' => true, 'section' => $section, 'checks' => $r['checks'], 'extra' => $r['extra']]);
    }
    // ---- start ----
    if (!is_string($in['host'] ?? null)) jsonFail('bad_request', 'Send JSON like {"host":"example.com"}', 400);
    if (!checkRateLimit('domain_check', 6, 120, null, true, true) || !checkRateLimit('domain_check_hour', 40, 3600, null, true, true)) {
        jsonFail('RATE', 'Too many checks. Try again in a few minutes', 429);
    }
    $ctx = dcCtx($in['host']);
    if (isset($ctx['refused'])) {
        jsonFail($ctx['refused'], $ctx['refused'] === 'not_public' ? 'That name does not point to a public address' : 'Enter a public domain name like example.com', 400);
    }
    jsonResponse(['success' => true, 'host' => $ctx['host'], 'token' => dcTokenIssue($ctx['host'], $ctx['ips'] ?? [], getClientIp(), dcSecret($db), time()), 'expires_in' => 180, 'sections' => DC_SECTIONS]);
} catch (Throwable $e) {
    failInternal('DOMAIN_CHECK', $e);
}
