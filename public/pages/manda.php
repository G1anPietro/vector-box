<?php
// public/pages/manda.php — files straight from one device to another of the same person (js/manda.js, css/manda.css). The two pages look for each other with
// api/device_send.php, then the browsers talk to one another: the files never reach the server. It also opens inside a window of the desktop.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';
header('X-Robots-Tag: noindex');

initSession();
$in = !empty($_SESSION['user_id']);
$v = max(array_map(fn($f) => (int)@filemtime(__DIR__ . '/../' . $f), ['js/csrf.js', 'js/os-bytes.js', 'js/vendor/qrcode.js', 'js/manda.js', 'css/manda.css']));
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('Send to another device of yours', 'Manda a un altro tuo dispositivo') ?> — Talvera</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/manda.css?v=<?= $v ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="doc win"><?= deskTitle() ?><div class="in">
        <h1><?= tt('Send to another device of yours', 'Manda a un altro tuo dispositivo') ?></h1>
        <p class="lead"><?= tt('The files go straight from one device to the other, without passing through the server: they can be as big as you want.', 'I file vanno dritti da un dispositivo all’altro, senza passare dal server: possono essere grandi quanto vuoi.') ?></p>
        <?php if (!$in): ?>
            <p><?= tt('Log in with the same account on both devices: that is how they find each other.', 'Accedi con lo stesso account su tutti e due i dispositivi: è così che si trovano.') ?></p>
            <p><a class="btn" href="login.php?next=manda.php"><?= tt('Log in', 'Accedi') ?></a></p>
        <?php else: ?>
            <p id="md-msg" role="status" hidden></p>
            <div id="md-moves"></div>
            <div id="md-app" hidden>
                <h2><?= tt('What to send', 'Che cosa mandare') ?></h2>
                <ul id="md-files" class="md-list" translate="no"></ul>
                <p class="md-row"><label class="btn quiet" for="md-pick"><?= tt('Choose the files', 'Scegli i file') ?></label><input type="file" id="md-pick" class="sr" multiple>
                    <button type="button" class="btn quiet" id="md-none" hidden><?= tt('Empty the list', 'Svuota l’elenco') ?></button></p>
                <h2><?= tt('Where', 'A quale') ?></h2>
                <div id="md-devices" class="md-list"></div>
                <div id="md-alone" class="md-alone">
                    <p><?= tt('Open this page on the other device too, with the same account, and leave it open: it appears here by itself.', 'Apri questa pagina anche sull’altro dispositivo, con lo stesso account, e lasciala aperta: compare qui da solo.') ?></p>
                    <div id="md-qr"></div>
                </div>
            </div>
            <noscript><p><?= tt('JavaScript is needed to send files.', 'Serve JavaScript per mandare i file.') ?></p></noscript>
            <p class="muted"><?= tt('It works best when both are on the same Wi-Fi. Keep the two pages open and the screens on until the end: if the connection drops, you start again.', 'Funziona meglio se sono tutti e due sullo stesso Wi-Fi. Tieni aperte le due pagine e accesi gli schermi fino alla fine: se cade la connessione si ricomincia.') ?></p>
        <?php endif; ?>
    </div></main>
    <?php if ($in): foreach (['csrf', 'os-bytes', 'vendor/qrcode', 'manda'] as $f): ?>
    <script src="../js/<?= $f ?>.js?v=<?= $v ?>" defer></script>
    <?php endforeach; endif; ?>
</body>
</html>
