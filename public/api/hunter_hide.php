<?php
// public/api/hunter_hide.php — admin: hide a hardware-hunter listing for good.
//   POST {url, hide: true|false}  admin + CSRF  -> {ok, hidden: n}
// Hidden URLs live in hidden.json next to results.json; hunter.py reads it too, so a hidden listing never comes back or notifies.
require_once __DIR__ . '/database.php';

initSession();
header('Content-Type: application/json');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') jsonResponse(['error' => 'POST only'], 405);
requireCsrf();
requireAdmin();

try {
    $in = readJsonBody() ?: [];
    $url = is_string($in['url'] ?? null) ? trim($in['url']) : '';
    if ($url === '' || strlen($url) > 2000 || !preg_match('~^https?://~i', $url)) jsonResponse(['error' => 'bad url'], 400);
    $results = envValue('HUNTER_RESULTS') ?: dirname(__DIR__, 2) . '/data/hunter/results.json';
    $file = dirname($results) . '/hidden.json';
    if (!is_dir(dirname($file))) @mkdir(dirname($file), 0770, true);
    $fh = fopen($file, 'c+');
    if (!$fh) throw new RuntimeException('cannot open hidden.json');
    flock($fh, LOCK_EX);
    $list = json_decode(stream_get_contents($fh) ?: '[]', true);
    if (!is_array($list)) $list = [];
    $list = array_values(array_filter($list, 'is_string'));
    if (($in['hide'] ?? true) === false) $list = array_values(array_diff($list, [$url]));
    elseif (!in_array($url, $list, true)) $list[] = $url;
    $list = array_slice($list, -5000);
    ftruncate($fh, 0); rewind($fh);
    fwrite($fh, json_encode($list, JSON_UNESCAPED_SLASHES));
    fflush($fh); flock($fh, LOCK_UN); fclose($fh);
    jsonResponse(['ok' => true, 'hidden' => count($list)]);
} catch (Throwable $e) {
    failInternal('HUNTER_HIDE', $e);
}
