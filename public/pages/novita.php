<?php
// public/pages/novita.php — the news board: what is being built right now, what comes next, what is new.
// The list comes from api/news.php and refreshes by itself (js/novita.js); items are put there with tools/news.php.
require_once __DIR__ . '/../includes/head.php';
$lang = pageLang();
$it = $lang === 'it';
// the files are cached for a year: the number follows their modification time (csrf.js included)
$v = filemtime(__DIR__ . '/../js/novita.js') . '-' . filemtime(__DIR__ . '/../css/novita.css') . '-' . filemtime(__DIR__ . '/../js/csrf.js');
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $it ? 'Novità' : 'News' ?> — Talvera · vector-box</title>
    <?= socialMeta($it ? 'Novità — Talvera · vector-box' : 'News — Talvera · vector-box',
        $it ? 'Cosa c\'è di nuovo su vector-box e a cosa stiamo lavorando in questo momento.' : 'What is new on vector-box and what we are working on right now.',
        '/pages/novita.php', '/assets/og/desktop.jpg') ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/novita.css?v=<?= $v ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), 'news') ?>
    <main class="doc win"><?= deskTitle() ?><div class="in">
        <h1><?= $it ? 'Novità' : 'News' ?></h1>
        <p><a class="btn" href="idee.php"><?= $it ? 'Suggerisci un\'idea' : 'Suggest an idea' ?></a></p>
        <p class="muted" id="nv-live"><?= $it ? 'Si aggiorna da sola.' : 'Updates by itself.' ?></p>
        <section id="nv-doing" hidden><h2><?= $it ? 'In lavorazione adesso' : 'Working on it now' ?></h2><div class="nv-list"></div></section>
        <section id="nv-planned" hidden><h2><?= $it ? 'Prossimamente' : 'Coming next' ?></h2><div class="nv-list"></div></section>
        <section id="nv-done" hidden><h2><?= $it ? 'Novità' : 'What is new' ?></h2><div class="nv-list"></div></section>
        <p id="nv-empty" class="muted" hidden><?= $it ? 'Ancora niente qui.' : 'Nothing here yet.' ?></p>
        <noscript><p><?= $it ? 'Serve JavaScript per vedere l\'elenco.' : 'JavaScript is needed to see the list.' ?></p></noscript>
    </div></main>
    <script src="../js/csrf.js?v=<?= $v ?>"></script>
    <script src="../js/novita.js?v=<?= $v ?>"></script>
</body>
</html>
