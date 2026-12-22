<?php
// public/pages/pagina-it.php — a static game page (tris.html, spia.html...) already in Italian, for the address with ?lang=it.
// The pages are written in English and translated by their scripts: search engines and link previews read the English title and
// description. nginx sends /pages/<name>.html?lang=it here (docs/DEPLOY.md); the address in the bar does not change.
// The English text stays in data-i18n-en..., where js/i18n.js looks for it when somebody switches language.
require_once __DIR__ . '/../api/helpers.php';
sendPageSecurityHeaders();

$id = (string)($_GET['p'] ?? '');
$game = null;
foreach (require __DIR__ . '/../includes/giochi-elenco.php' as $g) if ($g['href'] === $id . '.html') $game = $g;
$html = $game ? (string)@file_get_contents(__DIR__ . '/' . $game['href']) : '';   // only files of the list are ever read
if ($html === '') { http_response_code(404); readfile(__DIR__ . '/../errors/404.html'); exit; }

$e = fn(string $s) => htmlspecialchars($s, ENT_QUOTES);
$name = $game['name']['it'];
$title = $e(($game['title_it'] ?? $name) . ' — Talvera · vector-box');
$desc = $e($game['line']['it'] . ' Gratis nel browser: ' . $game['who']['it'] . ', ' . $game['how']['it'] . '.');
$url = 'https://talvera.site/pages/' . $game['href'] . '?lang=it';
$swap = function (string $pattern, callable $to) use (&$html) { $html = preg_replace_callback($pattern, $to, $html, 1) ?? $html; };

$swap('/<html lang="en"/', fn() => '<html lang="it"');
$swap('/<title([^>]*)>(.*?)<\/title>/s', fn($m) => "<title{$m[1]} data-i18n-en=\"" . str_replace('"', '&quot;', $m[2]) . "\">$title</title>");
$swap('/(<meta name="description"[^>]*?) content="([^"]*)"/', fn($m) => "{$m[1]} content=\"$desc\" data-i18n-en-content=\"{$m[2]}\"");
$swap('/(<meta property="og:title" content=")[^"]*/', fn($m) => $m[1] . $title);
$swap('/(<meta property="og:description" content=")[^"]*/', fn($m) => $m[1] . $desc);
$swap('/(<meta property="og:url" content=")[^"]*/', fn($m) => $m[1] . $url);
$swap('/<h1([^>]*data-i18n="[^"]*"[^>]*)>([^<]*)<\/h1>/', fn($m) => "<h1{$m[1]} data-i18n-en=\"" . str_replace('"', '&quot;', $m[2]) . '">' . $e($name) . '</h1>');
$swap('/<\/head>/', fn() => "    <link rel=\"canonical\" href=\"$url\">\n</head>");
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
echo $html;
