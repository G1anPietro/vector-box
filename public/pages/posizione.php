<?php
// public/pages/posizione.php — "Change the GPS position": the control panel of the made-up position of the Android app (FakeGps.kt, from 0.1.20).
// The page draws the map and the plan (a place, a route, a walk around); the app moves the phone. In a browser it only explains what it is.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';
header('Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=(), usb=()');   // "where I am", only when that button is pressed
initSession();
$in = !empty($_SESSION['user_id']);
$app = preg_match('~ TalveraApp/(\d+\.\d+\.\d+)~', (string)($_SERVER['HTTP_USER_AGENT'] ?? ''), $m) ? $m[1] : null;
$can = $app !== null && version_compare($app, '0.1.20', '>=');
require_once __DIR__ . '/../includes/scrivania.php';
$v = fn(string $f) => '../' . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
$name = tt('Change the GPS position', 'Cambiare la posizione GPS');
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $name ?> — Talvera · vector-box</title>
    <?= socialMeta($name . ' — Talvera · vector-box', tt('Give the apps of your Android phone a made-up place, a route at the speed you want or a joystick. Free, with no adverts.', 'Dai alle app del tuo telefono Android un posto inventato, un percorso alla velocità che vuoi o un joystick. Gratis e senza pubblicità.'), '/pages/posizione.php') ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="<?= $v('css/account.css') ?>">
    <?php if ($can): ?><link rel="stylesheet" href="<?= $v('css/leaflet.css') ?>"><?php endif; ?>
    <link rel="stylesheet" href="<?= $v('css/posizione.css') ?>">
    <?php if ($can): foreach (['csrf', 'vendor/leaflet', 'mappe', 'posizione'] as $f): ?><script src="<?= $v("js/$f.js") ?>" defer></script>
    <?php endforeach; endif; ?>
</head>
<body>
    <?= deskBar('../', pageLang(), 'toolbox') ?>
    <main class="acc win"><?= deskTitle('gps') ?><div class="in">
        <p class="back"><a class="back-text" href="strumenti.php"><?= tt('All the tools', 'Tutti gli strumenti') ?></a></p>
        <h1><?= $name ?></h1>
        <p class="hint"><?= tt('The apps of your phone see the place you choose instead of the real one.', 'Le app del telefono vedono il posto che scegli tu invece di quello vero.') ?></p>
        <?php if ($can): ?>
        <div id="gps" data-in="<?= $in ? 1 : 0 ?>"></div>
        <?php else: ?>
        <p><?= $app !== null
            ? tt('It is a function of the app, from version 0.1.20: update it first.', 'È una funzione dell’app, dalla versione 0.1.20: prima aggiornala.')
            : tt('A website cannot do this: it takes the Talvera app for Android.', 'Un sito non può farlo: serve l’app Talvera per Android.') ?></p>
        <p><a class="cta" href="app.php"><?= $app !== null ? tt('Update the app', 'Aggiorna l’app') : tt('Get the app', 'Scarica l’app') ?></a></p>
        <?php endif; ?>
        <section class="card">
            <h2><?= tt('What it does', 'Cosa fa') ?></h2>
            <ul>
                <li><?= tt('A place on the map, by name or by coordinates, that stays put even with the page closed.', 'Un posto sulla mappa, per nome o con le coordinate, che resta fermo anche a pagina chiusa.') ?></li>
                <li><?= tt('A route drawn by you or read from a GPX file, on foot, by bike or by car, once, back and forth or in a circle.', 'Un percorso disegnato da te o preso da un file GPX, a piedi, in bici o in auto, una volta, avanti e indietro o in tondo.') ?></li>
                <li><?= tt('A walk around at random, and a joystick that stays over the other apps.', 'Una passeggiata a caso nei dintorni, e un joystick che resta sopra le altre app.') ?></li>
                <li><?= tt('Accuracy, altitude and small movements like those of a real GPS; it can switch itself off after a while.', 'Precisione, altitudine e piccoli movimenti come quelli di un GPS vero; può spegnersi da solo dopo un po’.') ?></li>
                <li><?= tt('Your favourite places and the latest ones, kept only on this phone.', 'I posti preferiti e gli ultimi usati, tenuti solo su questo telefono.') ?></li>
            </ul>
            <h2><?= tt('Good to know', 'Da sapere') ?></h2>
            <ul>
                <li><?= tt('It uses the function that Android has for this in the developer options: no root, no changes to the system. Every app can tell that the position is a test one, and some refuse it.', 'Usa la funzione che Android ha apposta nelle opzioni sviluppatore: niente root, niente modifiche al sistema. Ogni app può accorgersi che la posizione è di prova, e alcune la rifiutano.') ?></li>
                <li><?= tt('Good for trying out an app, for privacy and for demonstrations. Games and services may forbid it and close your account: their rules are yours to follow. Do not use it to deceive people.', 'Va bene per provare un’app, per la privacy e per le dimostrazioni. Giochi e servizi possono vietarlo e chiuderti l’account: rispettare le loro regole tocca a te. Non usarlo per ingannare le persone.') ?></li>
                <li><?= tt('While it is on, “find my phone”, the navigator and an emergency call may give the wrong place: switch it off when you have finished.', 'Mentre è attivo, “trova il mio telefono”, il navigatore e una chiamata d’emergenza possono dare il posto sbagliato: spegnilo quando hai finito.') ?></li>
            </ul>
        </section>
    </div></main>
</body>
</html>
