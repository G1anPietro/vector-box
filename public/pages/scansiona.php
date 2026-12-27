<?php
// public/pages/scansiona.php — the camera reads the QR code of a room and opens its game (js/scansiona.js). The pictures stay on the phone.
// A page of its own: the web server forbids the camera to every other page, and only this one and tessere.php may ask for it.
require_once __DIR__ . '/../includes/head.php';
header('Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
require_once __DIR__ . '/../includes/scrivania.php';
$v = fn(string $f) => '../' . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('Scan the QR of a room', 'Inquadra il QR di una stanza') ?> — Talvera · vector-box</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="<?= $v('css/scansiona.css') ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), 'giochi') ?>
    <main class="win scan"><?= deskTitle() ?><div class="in">
        <h1><?= tt('Scan the QR of the room', 'Inquadra il QR della stanza') ?></h1>
        <div class="scan-view"><video id="scan-video" playsinline muted aria-label="<?= tt('What the camera sees', 'Quello che vede la fotocamera') ?>"></video></div>
        <div class="scan-msg" role="status">
            <p data-msg="wait"><?= tt('Allow the camera when the phone asks.', 'Consenti la fotocamera quando il telefono lo chiede.') ?></p>
            <p data-msg="look" hidden><?= tt('Point it at the code on your friend’s phone or on the TV.', 'Punta il codice sul telefono di chi ti invita o sulla TV.') ?></p>
            <p data-msg="found" hidden><?= tt('Found it, joining…', 'Trovato, entro…') ?></p>
            <p data-msg="notroom" hidden><?= tt('This QR is not of a room on this site.', 'Questo QR non è di una stanza di questo sito.') ?></p>
            <p data-msg="denied" hidden><?= tt('The camera is blocked. Allow it in the browser settings for this site, or take a photo of the code.', 'La fotocamera è bloccata. Consentila nelle impostazioni del browser per questo sito, oppure scatta una foto al codice.') ?></p>
            <p data-msg="nocam" hidden><?= tt('The camera does not start here. Take a photo of the code instead.', 'Qui la fotocamera non parte. Scatta una foto al codice.') ?></p>
            <p data-msg="nophoto" hidden><?= tt('No QR in this photo. Try closer, with the code straight.', 'In questa foto non c’è un QR. Prova più da vicino, con il codice dritto.') ?></p>
        </div>
        <p class="scan-go">
            <label class="btn"><?= tt('Take a photo', 'Scatta una foto') ?><input type="file" id="scan-photo" accept="image/*" capture="environment"></label>
            <a class="btn" href="giochi.php#code"><?= tt('Type the code', 'Scrivi il codice') ?></a>
        </p>
        <p class="scan-note"><?= tt('The pictures stay on your phone.', 'Le immagini restano sul tuo telefono.') ?></p>
    </div></main>
    <script src="<?= $v('js/scansiona.js') ?>" data-jsqr="<?= $v('js/vendor/jsqr.js') ?>" defer></script>
</body>
</html>
