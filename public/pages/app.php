<?php
// public/pages/app.php — the Android app (test version): the APK to download and how to install it. Not indexed; the home page links it when the APK is there.
// The APK comes from the app's own project (tools/pubblica.sh there copies it here and writes version.txt).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';
$apk = __DIR__ . '/../assets/app/talvera.apk';
$version = trim((string)@file_get_contents(__DIR__ . '/../assets/app/version.txt'));
header('X-Robots-Tag: noindex');
// inside the app, from 0.1.2 (the first one that can update itself): a button that does it all, never a file to open by hand
$mine = preg_match('~ TalveraApp/(\d+\.\d+\.\d+)~', (string)($_SERVER['HTTP_USER_AGENT'] ?? ''), $m) && version_compare($m[1], '0.1.2', '>=') ? $m[1] : null;
if (isset($_GET['version'])) {   // the app asks if there is a newer one (its pages live on tauri.localhost)
    header('Access-Control-Allow-Origin: https://tauri.localhost');
    header('Content-Type: text/plain; charset=UTF-8');
    header('Cache-Control: no-store');
    exit(is_file($apk) ? $version : '');
}
if (isset($_GET['download']) && is_file($apk)) {   // the button of this page and the app itself (Updater.kt); through PHP: nginx does not know the type of an .apk, and a phone may not know how to open it
    header('Content-Type: application/vnd.android.package-archive');
    header('Content-Disposition: attachment; filename="talvera-' . $version . '.apk"');
    header('Content-Length: ' . filesize($apk));
    readfile($apk);
    exit;
}
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('Android app — Talvera · vector-box', 'App per Android — Talvera · vector-box') ?></title>
    <?= deskHead('../') ?>
    <?php if ($mine): ?><script src="../js/app-aggiorna.js?v=<?= filemtime(__DIR__ . '/../js/app-aggiorna.js') ?>" defer></script><?php endif; ?>

</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="doc win"><?= deskTitle('talvera.apk') ?><div class="in">
        <img src="../assets/app/icon.png?v=<?= filemtime(__DIR__ . '/../assets/app/icon.png') ?>" alt="" width="96" height="96" style="border-radius: 22px">
        <h1><?= tt('Talvera for Android', 'Talvera per Android') ?></h1>
        <p><?= tt('A test version, before the Play Store. Almost all the games work without internet: the ones you play alone, and more than 20 group games on one phone that you pass around.',
            'Una versione di prova, prima del Play Store. Quasi tutti i giochi funzionano senza internet: quelli da solo, e più di 20 giochi di gruppo su un solo telefono da passarsi.') ?></p>
        <?php if ($mine && is_file($apk)): ?>
        <?php if (version_compare($mine, $version, '<')): ?>
        <p><button type="button" class="cta" id="app-update"><?= tt('Update the app', 'Aggiorna l’app') ?></button></p>
        <?php endif; ?>
        <p id="app-said" role="status"><?= version_compare($mine, $version, '<')
            ? tt("You have version $mine, the new one is $version. Your scores stay.", "Hai la versione $mine, la nuova è la $version. I punteggi restano.")
            : tt("You already have the latest version ($mine).", "Hai già l’ultima versione ($mine).") ?></p>
        <?php elseif (is_file($apk)): ?>
        <p><a class="cta" href="app.php?download"><?= tt('Download the app', 'Scarica l’app') ?></a></p>
        <p class="muted"><?= tt('Version', 'Versione') ?> <?= htmlspecialchars($version) ?>, <?= number_format(filesize($apk) / 1e6, 1, tt('.', ','), '') ?> MB. <?= tt('It needs Android 8 or later, 64-bit (almost every phone since 2017).', 'Serve Android 8 o più recente, a 64 bit (quasi tutti i telefoni dal 2017).') ?></p>
        <?php else: ?>
        <p class="muted"><?= tt('The app is not here yet: come back soon.', 'L’app non è ancora qui: torna fra poco.') ?></p>
        <?php endif; ?>
        <?php if (!$mine): ?>
        <h2><?= tt('How to install it', 'Come si installa') ?></h2>
        <ol>
            <li><?= tt('Tap “Download the app” and open the file when it is ready.', 'Tocca “Scarica l’app” e apri il file quando è pronto.') ?></li>
            <li><?= tt('Android asks if this browser may install apps: allow it, then go back. You can turn it off afterwards.', 'Android chiede se questo browser può installare app: consentilo e torna indietro. Dopo puoi disattivarlo.') ?></li>
            <li><?= tt('Tap “Install”. Your phone or Play Protect may say that they have no information about this app: they check a list of known apps, and this one is not in the Play Store yet.', 'Tocca “Installa”. Il telefono o Play Protect possono dire che non trovano informazioni sull’app: guardano un elenco di app conosciute, e questa non è ancora sul Play Store.') ?></li>
        </ol>
        <?php endif; ?>
        <h2><?= tt('Good to know', 'Da sapere') ?></h2>
        <ul>
            <li><?= tt('Games marked “Needs internet”, class notes, tools and the account open the site inside the app.', 'I giochi con “Serve internet”, gli appunti, gli strumenti e l’account aprono il sito dentro l’app.') ?></li>
            <li><?= tt('When there is a new version the app tells you: tap “Update” and it downloads and installs it by itself. The first time Android asks if Talvera may install apps: allow it. Your scores stay.', 'Quando c’è una versione nuova l’app ti avvisa: tocca “Aggiorna” e la scarica e la installa da sola. La prima volta Android chiede se Talvera può installare app: consentilo. I punteggi restano.') ?></li>
            <?php if (!$mine): ?><li><?= tt('With version 0.1.1 or older, download the app from here one last time and install it over the old one.', 'Con la versione 0.1.1 o più vecchia, scarica l’app da qui un’ultima volta e installala sopra la vecchia.') ?></li><?php endif; ?>

            <li><?= tt('The app and the browser keep separate scores.', 'L’app e il browser tengono i punteggi separati.') ?></li>
        </ul>
        <p><?= tt('Something does not work?', 'Qualcosa non va?') ?> <a href="contatti.php"><?= tt('Write to us', 'Scrivici') ?></a> <?= tt('with the phone model and what you were doing.', 'con il modello del telefono e cosa stavi facendo.') ?></p>
    </div></main>
</body>
</html>
