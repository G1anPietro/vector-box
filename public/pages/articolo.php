<?php
// public/pages/articolo.php?slug=… — one article. The text comes from includes/articoli/<slug>.php; draft switch in includes/articoli.php.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/articoli.php';

$slug = (string)($_GET['slug'] ?? '');
$a = articleGet($slug);
if ($a === null) { http_response_code(404); header('X-Robots-Tag: noindex'); echo '<!DOCTYPE html><meta charset="UTF-8"><title>404</title><p>404 — <a href="articoli.php">Articoli</a>'; exit; }
if (ARTICLES_DRAFT) header('X-Robots-Tag: noindex');

$lang = pageLang();
$it = $lang === 'it';
$other = $it ? 'en' : 'it';
$v = (string)@filemtime(__DIR__ . '/../css/articoli.css');
$title = $a['title'][$lang];
$path = '/pages/articolo.php?slug=' . $slug;
$ld = ['@type' => 'Article', 'headline' => $title, 'description' => $a['desc'][$lang], 'inLanguage' => $lang,
    'datePublished' => $a['date'], 'dateModified' => $a['date'], 'mainEntityOfPage' => siteUrl() . $path,
    'author' => ['@type' => 'Organization', 'name' => 'Talvera'], 'publisher' => ['@type' => 'Organization', 'name' => 'Talvera']];
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= htmlspecialchars($title) ?> — Talvera · vector-box</title>
<?php if (ARTICLES_DRAFT): ?>    <meta name="robots" content="noindex">
<?php endif; ?>
    <?= socialMeta($title . ' — Talvera · vector-box', $a['desc'][$lang], $path, '/assets/og/desktop.jpg', $ld) ?>
    <link rel="stylesheet" href="../css/giochi.css?v=5">
    <link rel="stylesheet" href="../css/articoli.css?v=<?= $v ?>">
</head>
<body>
    <header class="top">
        <a class="home" href="../index.php">vector-box</a>
        <a class="lang" href="?slug=<?= $slug ?>&amp;lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
    </header>

    <main class="doc">
        <p class="muted"><a href="articoli.php"><?= $it ? '← Tutti gli articoli' : '← All articles' ?></a></p>
        <h1><?= htmlspecialchars($title) ?></h1>
<?php if (ARTICLES_DRAFT): ?>
        <p class="draft-note"><?= $it ? 'Bozza: testo in revisione, non ancora definitivo.' : 'Draft: text under review, not final yet.' ?></p>
<?php endif; ?>
<?= $a['body'][$lang] ?>
    </main>

    <footer class="foot">
        <a href="articoli.php"><?= $it ? 'Articoli' : 'Articles' ?></a>
        <a href="progetto.php"><?= $it ? 'Il progetto' : 'About the project' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
