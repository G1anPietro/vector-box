<?php
// public/pages/articoli.php — index of the articles (long original texts about how the site works and how to use it).
// Draft switch: ARTICLES_DRAFT in includes/articoli.php.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/articoli.php';
if (ARTICLES_DRAFT) header('X-Robots-Tag: noindex');

$lang = pageLang();
$it = $lang === 'it';
$other = $it ? 'en' : 'it';
$v = (string)@filemtime(__DIR__ . '/../css/articoli.css');
$title = $it ? 'Articoli' : 'Articles';
$desc = $it ? 'Sei articoli scritti da chi ha costruito il sito: come gira su un server di casa, la Wikipedia offline, Wikisprint, i giochi da festa, gli strumenti per sviluppatori e gli appunti di classe.'
            : 'Six articles written by the person who built the site: how it runs on a home server, offline Wikipedia, Wikisprint, party games, developer tools and class notes.';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= $title ?> — Talvera · vector-box</title>
<?php if (ARTICLES_DRAFT): ?>    <meta name="robots" content="noindex">
<?php endif; ?>
    <?= socialMeta($title . ' — Talvera · vector-box', $desc, '/pages/articoli.php', '/assets/og/desktop.jpg') ?>
    <link rel="stylesheet" href="../css/giochi.css?v=5">
    <link rel="stylesheet" href="../css/articoli.css?v=<?= $v ?>">
</head>
<body>
    <header class="top">
        <a class="home" href="../index.php">vector-box</a>
        <a class="lang" href="?lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
    </header>

    <main class="doc">
        <h1><?= $title ?></h1>
<?php if (ARTICLES_DRAFT): ?>
        <p class="draft-note"><?= $it ? 'Bozza: testi in revisione, non ancora definitivi.' : 'Draft: texts under review, not final yet.' ?></p>
<?php endif; ?>
        <p class="lead"><?= htmlspecialchars($desc) ?></p>
        <ul class="art-list">
<?php foreach (articlesList() as $slug => $a): ?>
            <li><a href="articolo.php?slug=<?= $slug ?>"><?= htmlspecialchars($a['title'][$lang]) ?></a>
                <p><?= htmlspecialchars($a['desc'][$lang]) ?></p></li>
<?php endforeach; ?>
        </ul>
    </main>

    <footer class="foot">
        <a href="progetto.php"><?= $it ? 'Il progetto' : 'About the project' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
