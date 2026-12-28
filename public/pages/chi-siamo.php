<?php
// public/pages/chi-siamo.php — who is behind the site and how it is kept running (no names or personal data: it is public).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= tt('About — Talvera · vector-box', 'Chi siamo — Talvera · vector-box') ?></title>
    <meta name="description" content="<?= tt('vector-box is a free personal project: games to play with friends, a private library and more. Who makes it and how it is kept running.', 'vector-box è un progetto personale gratuito: giochi da fare con gli amici, una biblioteca privata e altro. Chi lo fa e come si sostiene.') ?>">
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/account.css?v=<?= filemtime(__DIR__ . '/../css/account.css') ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <div class="mat" aria-hidden="true"></div>
    <main class="acc auth win"><?= deskTitle() ?><div class="in"><section class="card">
        <h1><?= tt('About', 'Chi siamo') ?></h1>
        <p><?= tt('vector-box is a personal project made and run by one person in their spare time. It started as a desktop-style site and grew into a place for games to play with friends, a small private library, shared class notes and a mailbox.', 'vector-box è un progetto personale fatto e gestito da una persona sola nel tempo libero. È nato come un sito in stile desktop ed è diventato un posto per giocare con gli amici, con una piccola biblioteca privata, gli appunti di classe condivisi e una casella di posta.') ?></p>
        <h2><?= tt('Free, and it stays that way', 'Gratis, e resta così') ?></h2>
        <p><?= tt('Nothing here is sold and the games need no account.', 'Qui non si vende niente e i giochi non chiedono un account.') ?> <?= adsOn() ? tt('A few ads on the games and support pages, only after you accept them, help with the costs of the server.', 'Qualche annuncio nelle pagine dei giochi e del supporto, solo dopo che lo accetti, aiuta con le spese del server.') : tt('There are no ads: whoever runs the site pays for the server.', 'Non c\'è pubblicità: le spese del server le paga chi gestisce il sito.') ?> <a href="ads.php"><?= tt('How to help', 'Come dare una mano') ?></a>.</p>
        <h2><?= tt('Your data', 'I tuoi dati') ?></h2>
        <p><?= tt('We keep as little as possible and never sell it. Read what is stored and how to erase it in the', 'Teniamo il meno possibile e non lo vendiamo mai. Cosa si conserva e come cancellarlo si legge nella') ?> <a href="privacy.php"><?= tt('privacy page', 'pagina privacy') ?></a>.</p>
        <h2><?= tt('Open source', 'Codice aperto') ?></h2>
        <p><?= tt('The code is public, so anyone can see how it works:', 'Il codice è pubblico, così chiunque può vedere come funziona:') ?> <a href="https://github.com/G1anPietro/vector-box" rel="noopener">GitHub</a>. <?= tt('See also', 'Guarda anche') ?> <a href="come-funziona.php"><?= tt('how it works', 'come funziona') ?></a> <?= tt('and', 'e') ?> <a href="sicurezza.php"><?= tt('security', 'sicurezza') ?></a>.</p>
        <p><a class="btn wide" href="contatti.php"><?= tt('Write to us', 'Scrivici') ?></a></p>
    </section></div></main>
</body>
</html>
