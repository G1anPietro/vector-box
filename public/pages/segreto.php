<?php
// public/pages/segreto.php — opens a "self-destructing secret" link: segreto.php?s=<id>#<key>. Never reveals on load (link previews and
// mail scanners would burn it): js/strumenti/segreto.js asks the API whether it still exists and reveals only on a click (POST).
// The key is in the #fragment, which never reaches this server. Not indexed, not cached, no referrer (keeps the id out of other sites' logs).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex, nofollow');
$asset = fn(string $rel) => $rel . '?v=' . filemtime(__DIR__ . '/../' . $rel);
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <title><?= tt('A secret for you', 'Un segreto per te') ?> — Talvera · vector-box</title>
    <script src="../js/csrf.js?v=<?= APP_VERSION ?>"></script>
    <link rel="icon" href="../assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <link rel="stylesheet" href="../css/giochi.css?v=5">
    <link rel="stylesheet" href="../css/account.css?v=<?= filemtime(__DIR__ . '/../css/account.css') ?>">
    <link rel="stylesheet" href="../<?= $asset('css/strumenti/segreto.css') ?>">
</head>
<body class="shelf-page account-page">
    <header class="top"><a class="home" href="../index.php">vector-box</a><a class="back" href="strumenti.php?tool=segreto">&larr; <?= tt('Self-destructing secret', 'Segreto che si autodistrugge') ?></a></header>
    <main class="acc sg-page">
        <h1><?= tt('A secret for you', 'Un segreto per te') ?></h1>
        <section class="card">
            <div id="segreto-view"><p><?= tt('This page needs JavaScript: the secret is decrypted in your browser.', 'Questa pagina ha bisogno di JavaScript: il segreto si decifra nel tuo browser.') ?></p></div>
        </section>
        <p class="hint"><?= tt('The text was encrypted in the sender\'s browser. The key is the part of the link after the #, which browsers never send to the server: the server only kept scrambled bytes and deletes them the moment they are read. That is why the secret does not open by itself: link previews in chats and mail scanners would otherwise use up the one reading.', 'Il testo è stato cifrato nel browser di chi l\'ha mandato. La chiave è la parte del link dopo il #, che i browser non mandano mai al server: il server ha tenuto solo byte rimescolati e li cancella nel momento in cui vengono letti. Per questo il segreto non si apre da solo: le anteprime dei link nelle chat e i controlli delle e-mail consumerebbero l\'unica lettura.') ?></p>
    </main>
    <script src="../<?= $asset('js/strumenti/segreto.js') ?>" defer></script>
</body>
</html>
