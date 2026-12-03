<?php
// public/api/viaggio.php — the "Your packet's journey" tool (js/strumenti/viaggio.js) pings this. GET only, no session, no cookie,
// nothing stored (only the usual rate-limit bucket). Answers:
//   server_ms    how long PHP took for THIS request, also as a Server-Timing header (app;dur=...)
//   country      the visitor's own country: Cloudflare's CF-IPCountry, else the local GeoIP file; null when unknown
//   ip           the visitor's own address (getClientIp), shown back to them only
//   origin_http  the protocol of the hop that reached this server (Cloudflare -> nginx behind the proxy, not the visitor's)
//   origin_tls   TLS of that same hop when nginx passes SSL_PROTOCOL, else null
// Never the server's place: the page says only "Italy".
require_once __DIR__ . '/rate_limiter.php';

header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex');
if ($_SERVER['REQUEST_METHOD'] !== 'GET') jsonFail('method', 'GET only', 405);

try {
    if (!checkRateLimit('viaggio', 60, 60, null, false)) jsonFail('slow_down', 'Too many requests', 429);
    // CF-IPCountry is only echoed back to whoever sent it, so a forged one fools nobody but its sender
    $cf = strtoupper((string)($_SERVER['HTTP_CF_IPCOUNTRY'] ?? ''));
    $country = preg_match('/^[A-Z]{2}$/', $cf) && !in_array($cf, ['XX', 'T1'], true) ? $cf : visitorCountry();
    $tls = (string)($_SERVER['SSL_PROTOCOL'] ?? '');
    $ms = round((microtime(true) - (float)$_SERVER['REQUEST_TIME_FLOAT']) * 1000, 2);
    header(sprintf('Server-Timing: app;dur=%.2f;desc="PHP"', $ms));
    jsonResponse([
        'success' => true,
        'server_ms' => $ms,
        'country' => $country,
        'ip' => getClientIp(),
        'origin_http' => preg_match('#^HTTP/[\d.]+$#', (string)($_SERVER['SERVER_PROTOCOL'] ?? '')) ? $_SERVER['SERVER_PROTOCOL'] : null,
        'origin_tls' => preg_match('/^TLSv[\d.]+$/', $tls) ? $tls : null,
    ]);
} catch (Throwable $e) {
    failInternal('VIAGGIO', $e);
}
