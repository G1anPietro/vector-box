<?php
// public/api/domain_check.php — "Domain check" tool.
//   POST {host}  -> {success, host, dns:{records,checks}, cert, web:{checks,...}, http}   (anyone; CSRF + rate limit)
// The server connects to the host the visitor names, so everything risky (SSRF, DNS rebinding, redirects) is in domain_check_lib.php.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/domain_check_lib.php';

initSession();
header('Content-Type: application/json');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') jsonFail('method', 'POST only', 405);
requireCsrf();
$in = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($in) || !is_string($in['host'] ?? null)) jsonFail('bad_request', 'Send JSON like {"host":"example.com"}', 400);
if (!checkRateLimit('domain_check', 6, 120, null, true, true) || !checkRateLimit('domain_check_hour', 40, 3600, null, true, true)) {
    jsonFail('RATE', 'Too many checks. Try again in a few minutes', 429);
}
@set_time_limit(40);   // the report has its own 30 s deadline; each network step is at most 4 s
try {
    $r = dcCheck($in['host']);
} catch (Throwable $e) {
    failInternal('DOMAIN_CHECK', $e);
}
if (isset($r['refused'])) {
    jsonFail($r['refused'], $r['refused'] === 'not_public' ? 'That name does not point to a public address' : 'Enter a public domain name like example.com', 400);
}
jsonResponse($r);
