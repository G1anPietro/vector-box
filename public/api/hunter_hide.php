<?php
// public/api/hunter_hide.php — hide or save a hardware-hunter listing, in the caller's own lists (helpers: hunterListFile).
//   POST {url, list: "hidden"|"saved", on: true|false}  CSRF + hunter permission (admin or can_use_hunter)  -> {ok, count}
//   (old form {url, hide: bool} still works and means list "hidden")
// The admin's lists live next to results.json (hunter.py skips alerts for hidden ones); others in users/<id>/.
// hunter.py keeps anyone's saved listings in results.json even when sold.
require_once __DIR__ . '/database.php';

initSession();
header('Content-Type: application/json');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') jsonResponse(['error' => 'POST only'], 405);
requireCsrf();
$isAdmin = sessionIsAdmin();
$uid = isset($_SESSION['user_id']) ? (int)$_SESSION['user_id'] : null;
if (!userCanUseHunter(getDbConnection(), $uid, $isAdmin)) jsonResponse(['error' => 'forbidden'], 403);

try {
    $in = readJsonBody() ?: [];
    $url = is_string($in['url'] ?? null) ? trim($in['url']) : '';
    if ($url === '' || strlen($url) > 2000 || !preg_match('~^https?://~i', $url)) jsonResponse(['error' => 'bad url'], 400);
    $list = $in['list'] ?? 'hidden';
    if (!in_array($list, ['hidden', 'saved'], true)) jsonResponse(['error' => 'bad list'], 400);
    $on = array_key_exists('on', $in) ? $in['on'] !== false : ($in['hide'] ?? true) !== false;
    $file = hunterListFile($list, $uid, $isAdmin);
    if (!is_dir(dirname($file))) @mkdir(dirname($file), 0770, true);
    $fh = fopen($file, 'c+');
    if (!$fh) throw new RuntimeException("cannot open $list.json");
    flock($fh, LOCK_EX);
    $urls = json_decode(stream_get_contents($fh) ?: '[]', true);
    $urls = is_array($urls) ? array_values(array_filter($urls, 'is_string')) : [];
    if (!$on) $urls = array_values(array_diff($urls, [$url]));
    elseif (!in_array($url, $urls, true)) $urls[] = $url;
    $urls = array_slice($urls, -5000);
    ftruncate($fh, 0); rewind($fh);
    fwrite($fh, json_encode($urls, JSON_UNESCAPED_SLASHES));
    fflush($fh); flock($fh, LOCK_UN); fclose($fh);
    jsonResponse(['ok' => true, 'count' => count($urls)]);
} catch (Throwable $e) {
    failInternal('HUNTER_HIDE', $e);
}
