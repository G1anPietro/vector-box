<?php
// public/pages/articolo.php?slug=… — one article. The text comes from includes/articoli/<slug>.php; draft switch in includes/articoli.php.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/articoli.php';

$slug = (string)($_GET['slug'] ?? '');
$a = articleGet($slug);
if ($a === null) denyPage('Questo articolo non esiste, o è stato tolto.', 'This article does not exist, or was removed.', 404);
if (ARTICLES_DRAFT) header('X-Robots-Tag: noindex');

$lang = pageLang();
$it = $lang === 'it';
$v = (string)@filemtime(__DIR__ . '/../css/articoli.css');
$title = $a['title'][$lang];
$path = '/pages/articolo.php?slug=' . $slug;
$ld = ['@type' => 'Article', 'headline' => $title, 'description' => $a['desc'][$lang], 'inLanguage' => $lang,
    'datePublished' => $a['date'], 'dateModified' => $a['date'], 'mainEntityOfPage' => siteUrl() . $path,
    'author' => ['@type' => 'Organization', 'name' => 'Talvera'], 'publisher' => ['@type' => 'Organization', 'name' => 'Talvera']];
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= htmlspecialchars($title) ?> — Talvera · vector-box</title>
<?php if (ARTICLES_DRAFT): ?>    <meta name="robots" content="noindex">
<?php endif; ?>
    <?= socialMeta($title . ' — Talvera · vector-box', $a['desc'][$lang], $path, '/assets/og/desktop.jpg', $ld) ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/articoli.css?v=<?= $v ?>">
</head>
<body>
    <?= deskBar('../', $lang, '', ['slug' => $slug]) ?>

    <main class="doc win"><?= deskTitle() ?><div class="in">
        <p class="muted"><a class="back-text" href="articoli.php"><?= $it ? 'Tutti gli articoli' : 'All articles' ?></a></p>
        <h1><?= htmlspecialchars($title) ?></h1>
<?php if (ARTICLES_DRAFT): ?>
        <p class="draft-note"><?= $it ? 'Bozza: testo in revisione, non ancora definitivo.' : 'Draft: text under review, not final yet.' ?></p>
<?php endif; ?>
<?= $a['body'][$lang] ?>
    </div></main>

    <footer class="foot">
        <a href="articoli.php"><?= $it ? 'Articoli' : 'Articles' ?></a>
        <a href="progetto.php"><?= $it ? 'Il progetto' : 'About the project (in Italian)' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
