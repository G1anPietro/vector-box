<?php
// public/pages/vault.php — the treasure hunt of the site (js/vault.js, css/vault.css): a night desk with twelve boxes. No API calls of its own.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';
$v = fn(string $f) => '../' . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
$title = tt('ARG Vault: a treasure hunt all over the site', 'ARG Vault: una caccia al tesoro in tutto il sito');
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#14182a">
    <title><?= $title ?> — Talvera · vector-box</title>
    <?= socialMeta($title . ' — Talvera · vector-box', tt('Somebody has been living in this server since the first night and left twelve names around the site. Find them: free, no account.', 'Nel server abita qualcuno dalla prima notte, e ha lasciato dodici nomi in giro per il sito. Trovali: gratis, senza account.'), '/pages/vault.php', '/assets/og/giochi.jpg') ?>
    <link rel="icon" href="../assets/vault/icon.svg?v=2" type="image/svg+xml">
    <script src="<?= $v('js/i18n.js') ?>"></script>
    <?php foreach (['lupus/fonts/alegreya', 'nonhomai/fonts/caveat-700'] as $font): ?><link rel="preload" href="../assets/<?= $font ?>.woff2" as="font" type="font/woff2" crossorigin><?php endforeach; ?>

    <link rel="stylesheet" href="<?= $v('css/arcade.css') ?>">
    <link rel="stylesheet" href="<?= $v('css/vault.css') ?>">
    <script src="<?= $v('js/back-step.js') ?>" defer></script>
    <script src="<?= $v('js/vault.js') ?>" defer></script>
    <?= visitScript('../') ?>
</head>
<body>
    <header class="ar-top"><a href="giochi.php?g=solo"><?= tt('Games', 'Giochi') ?></a><h1 translate="no">ARG Vault</h1></header>
    <p class="idea-tab"><a href="idee.php?g=vault"><?= tt('Got an idea? Tell me', 'Hai un\'idea? Dimmela') ?></a></p>
    <main class="ar-main">
        <div class="va" id="vault" translate="no" data-src="<?= $v('assets/vault/rooms.json') ?>"></div>
        <noscript><p><?= tt('This page needs JavaScript.', 'Questa pagina ha bisogno di JavaScript.') ?></p></noscript>
        <div id="vb-lang"></div>
    </main>
</body>
</html>
