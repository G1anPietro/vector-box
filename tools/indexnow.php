<?php
// tools/indexnow.php — tell search engines (IndexNow) that pages changed.
//   php tools/indexnow.php --sitemap          every URL of the live sitemap
//   php tools/indexnow.php /pages/tris.html   (or full URLs) only those
// The key file public/<key>.txt proves we own the host. Failures only print a line (the caller ignores them).
const INDEXNOW_KEY = '1e71af30494f7a8dff5ea3eda7ef9e84';
const INDEXNOW_HOST = 'talvera.site';
if (PHP_SAPI !== 'cli' || realpath($_SERVER['SCRIPT_FILENAME'] ?? '') !== __FILE__) return;   // required by the test: only the constants
$args = array_slice($argv, 1);
$urls = [];
if (in_array('--sitemap', $args, true)) {
    $xml = @file_get_contents('https://' . INDEXNOW_HOST . '/sitemap.php');
    if ($xml === false) { fwrite(STDERR, "indexnow: sitemap not readable\n"); exit(1); }
    preg_match_all('#<loc>([^<]+)</loc>#', $xml, $m);
    $urls = array_map('html_entity_decode', $m[1]);
}
foreach ($args as $a) {
    if ($a === '--sitemap') continue;
    $urls[] = preg_match('#^https://#', $a) ? $a : 'https://' . INDEXNOW_HOST . '/' . ltrim($a, '/');
}
$urls = array_values(array_unique(array_filter($urls, fn($u) => parse_url($u, PHP_URL_HOST) === INDEXNOW_HOST)));
if (!$urls) { fwrite(STDERR, "indexnow: no URLs\n"); exit(1); }
$body = json_encode(['host' => INDEXNOW_HOST, 'key' => INDEXNOW_KEY, 'keyLocation' => 'https://' . INDEXNOW_HOST . '/' . INDEXNOW_KEY . '.txt', 'urlList' => $urls]);
$ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json; charset=utf-8\r\n", 'content' => $body, 'timeout' => 15, 'ignore_errors' => true]]);
@file_get_contents('https://api.indexnow.org/indexnow', false, $ctx);
$code = (int)(preg_match('#HTTP/\S+ (\d+)#', $http_response_header[0] ?? '', $r) ? $r[1] : 0);
echo "indexnow: " . count($urls) . " URL, HTTP $code\n";
exit($code >= 200 && $code < 300 ? 0 : 1);
