<?php
// public/pages/app.php — the apps to download, for Android and for Linux: what each one does more than the site, and how to install it. Not indexed; the home page links it when the APK is there.
// The files come from the app's own project (tools/pubblica.sh and tools/pubblica-linux.sh there copy them here and write version.txt and linux.txt).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';
$dir = __DIR__ . '/../assets/app/';
$FILES = ['apk' => ['talvera.apk', 'application/vnd.android.package-archive'], 'deb' => ['talvera.deb', 'application/vnd.debian.binary-package'], 'tar' => ['talvera.tar.gz', 'application/gzip']];
$apk = $dir . 'talvera.apk';
$version = trim((string)@file_get_contents($dir . 'version.txt'));
$linux = is_file($dir . 'talvera.deb') && is_file($dir . 'talvera.tar.gz') ? trim((string)@file_get_contents($dir . 'linux.txt')) : '';
header('X-Robots-Tag: noindex');
$ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
// inside the app, from 0.1.2 (the first one that can update itself): a button that does it all, never a file to open by hand
$mine = preg_match('~ TalveraApp/(\d+\.\d+\.\d+)~', $ua, $m) && version_compare($m[1], '0.1.2', '>=') ? $m[1] : null;
$pc = preg_match('~ TalveraDesktop/(\d+\.\d+\.\d+)~', $ua, $m) ? $m[1] : null;
if (isset($_GET['version'])) {   // the app asks if there is a newer one (its pages live on tauri.localhost; on Linux at tauri://localhost)
    $l = $_GET['version'] === 'linux';
    header('Access-Control-Allow-Origin: ' . ($l ? 'tauri://localhost' : 'https://tauri.localhost'));
    header('Content-Type: text/plain; charset=UTF-8');
    header('Cache-Control: no-store');
    exit($l ? $linux : (is_file($apk) ? $version : ''));
}
$get = $_GET['download'] ?? null;
$get = $get === '' ? 'apk' : $get;
if (is_string($get) && isset($FILES[$get]) && is_file($dir . $FILES[$get][0])) {   // the buttons of this page and the app itself (Updater.kt); through PHP: nginx does not know the type of an .apk, and a phone may not know how to open it
    [$name, $type] = $FILES[$get];
    header('Content-Type: ' . $type);
    header('Content-Disposition: attachment; filename="' . preg_replace('/\./', '-' . ($get === 'apk' ? $version : $linux) . '.', $name, 1) . '"');
    // a download cut halfway goes on from where it was, if the file is still the same one
    $size = filesize($dir . $name); $from = 0; $to = $size - 1;
    $tag = '"' . filemtime($dir . $name) . '-' . $size . '"';
    header('Accept-Ranges: bytes');
    header('ETag: ' . $tag);
    if (preg_match('/^bytes=(\d{1,12})-(\d{0,12})$/', $_SERVER['HTTP_RANGE'] ?? '', $m) && ($_SERVER['HTTP_IF_RANGE'] ?? $tag) === $tag) {
        $from = (int)$m[1];
        $to = $m[2] === '' ? $to : min($to, (int)$m[2]);
        if ($from > $to) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
        http_response_code(206);
        header("Content-Range: bytes $from-$to/$size");
    }
    header('Content-Length: ' . ($to - $from + 1));
    $f = fopen($dir . $name, 'rb');
    fseek($f, $from);
    for ($left = $to - $from + 1; $left > 0 && !connection_aborted() && ($part = fread($f, min(65536, $left))) !== false && $part !== ''; $left -= strlen($part)) echo $part;
    exit;
}
$mb = fn(string $f) => number_format(filesize($dir . $f) / 1e6, 1, tt('.', ','), '') . ' MB';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('The apps — Talvera · vector-box', 'Le app — Talvera · vector-box') ?></title>
    <?= deskHead('../') ?>
    <style>.cmp { width: 100%; border-collapse: collapse; } .cmp th, .cmp td { padding: 10px 8px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; overflow-wrap: normal; } .scroll { overflow-x: auto; margin-top: 14px; } @media (max-width: 480px) { .cmp { font-size: 15px; line-height: 1.3; } .cmp :is(th, td) { padding: 8px 4px; } } main h3 { margin-top: 22px; }</style>
    <?php if ($mine): ?><script src="../js/app-aggiorna.js?v=<?= filemtime(__DIR__ . '/../js/app-aggiorna.js') ?>" defer></script><?php endif; ?>

</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="doc win"><?= deskTitle(tt('downloads', 'download')) ?><div class="in">
        <img src="../assets/app/icon.png?v=<?= filemtime(__DIR__ . '/../assets/app/icon.png') ?>" alt="" width="96" height="96" style="border-radius: 22px">
        <h1><?= tt('The Talvera apps', 'Le app di Talvera') ?></h1>
        <p><?= tt('Test versions, free and with no adverts. Almost all the games work without internet: the ones you play alone, and more than 20 group games on one device that you pass around. The rest of the site opens in the same window.',
            'Versioni di prova, gratis e senza pubblicità. Quasi tutti i giochi funzionano senza internet: quelli da solo, e più di 20 giochi di gruppo su un solo dispositivo da passarsi. Il resto del sito si apre nella stessa finestra.') ?></p>
        <?php if ($linux !== ''): ?>
        <div class="scroll" tabindex="0"><table class="cmp">
            <thead><tr><th></th><th><?= tt('Site', 'Sito') ?></th><th>Android</th><th>Linux</th></tr></thead>
            <tbody><?php foreach ([
                [tt('Games without internet', 'Giochi senza internet'), tt('if opened before', 'se già aperti'), 1, 1],
                [tt('Notifications with the page closed', 'Notifiche a pagina chiusa'), tt('from the browser', 'dal browser'), 1, 0],
                [tt('Changing the GPS position', 'Cambiare la posizione GPS'), 0, 1, 0],
                [tt('Phones as Wii Remotes', 'Telefoni come telecomandi Wii'), tt('from the terminal', 'dal terminale'), 0, tt('with a button', 'con un bottone')],
                [tt('Updates', 'Aggiornamenti'), tt('always the latest', 'sempre l’ultima'), tt('with a button', 'con un bottone'), tt('it tells you', 'ti avvisa')],
            ] as [$what, $a, $b, $c]): ?>
                <tr><th scope="row"><?= $what ?></th><?php foreach ([$a, $b, $c] as $x): ?><td><?= is_string($x) ? $x : ($x ? tt('yes', 'sì') : '—') ?></td><?php endforeach; ?></tr>
            <?php endforeach; ?></tbody>
        </table></div>
        <?php endif; ?>
        <h2 id="android"><?= tt('Talvera for Android', 'Talvera per Android') ?></h2>
        <p><?= tt('Only here:', 'Solo qui:') ?> <a href="posizione.php"><?= tt('change the GPS position', 'cambiare la posizione GPS') ?></a><?= tt(', and the notifications of the site without outside services.', ', e le notifiche del sito senza servizi esterni.') ?></p>
        <?php if ($mine && is_file($apk)): ?>
        <?php if (version_compare($mine, $version, '<')): ?>
        <p><button type="button" class="cta" id="app-update"><?= tt('Update the app', 'Aggiorna l’app') ?></button></p>
        <?php endif; ?>
        <p id="app-said" role="status"><?= version_compare($mine, $version, '<')
            ? tt("You have version $mine, the new one is $version. Your scores stay.", "Hai la versione $mine, la nuova è la $version. I punteggi restano.")
            : tt("You already have the latest version ($mine).", "Hai già l’ultima versione ($mine).") ?></p>
        <?php elseif (is_file($apk)): ?>
        <p><a class="cta" href="app.php?download"><?= tt('Download the app', 'Scarica l’app') ?></a></p>
        <p class="muted"><?= tt('Version', 'Versione') ?> <?= htmlspecialchars($version) ?>, <?= $mb('talvera.apk') ?>. <?= tt('It needs Android 8 or later, 64-bit (almost every phone since 2017).', 'Serve Android 8 o più recente, a 64 bit (quasi tutti i telefoni dal 2017).') ?></p>
        <?php else: ?>
        <p class="muted"><?= tt('The app is not here yet: come back soon.', 'L’app non è ancora qui: torna fra poco.') ?></p>
        <?php endif; ?>
        <?php if (!$mine): ?>
        <h3><?= tt('How to install it', 'Come si installa') ?></h3>
        <ol>
            <li><?= tt('Tap “Download the app” and open the file when it is ready.', 'Tocca “Scarica l’app” e apri il file quando è pronto.') ?></li>
            <li><?= tt('Android asks if this browser may install apps: allow it, then go back. You can turn it off afterwards.', 'Android chiede se questo browser può installare app: consentilo e torna indietro. Dopo puoi disattivarlo.') ?></li>
            <li><?= tt('Tap “Install”. Your phone or Play Protect may say that they have no information about this app: they check a list of known apps, and this one is not in the Play Store yet.', 'Tocca “Installa”. Il telefono o Play Protect possono dire che non trovano informazioni sull’app: guardano un elenco di app conosciute, e questa non è ancora sul Play Store.') ?></li>
        </ol>
        <?php endif; ?>
        <h3><?= tt('Good to know', 'Da sapere') ?></h3>
        <ul>
            <li><?= tt('Games marked “Needs internet”, class notes, tools and the account open the site inside the app.', 'I giochi con “Serve internet”, gli appunti, gli strumenti e l’account aprono il sito dentro l’app.') ?></li>
            <li><?= tt('When there is a new version the app tells you: tap “Update” and it downloads and installs it by itself. From 0.1.21 you can leave the app meanwhile: it goes on alone. The first time Android asks if Talvera may install apps: allow it. Your scores stay.', 'Quando c’è una versione nuova l’app ti avvisa: tocca “Aggiorna” e la scarica e la installa da sola. Dalla 0.1.21 intanto puoi uscire dall’app: va avanti lo stesso. La prima volta Android chiede se Talvera può installare app: consentilo. I punteggi restano.') ?></li>
            <?php if (!$mine): ?><li><?= tt('With version 0.1.1 or older, download the app from here one last time and install it over the old one.', 'Con la versione 0.1.1 o più vecchia, scarica l’app da qui un’ultima volta e installala sopra la vecchia.') ?></li><?php endif; ?>

            <li><?= tt('The app and the browser keep separate scores.', 'L’app e il browser tengono i punteggi separati.') ?></li>
        </ul>
        <?php if ($linux !== '' && !$mine): ?>
        <h2 id="linux"><?= tt('Talvera for Linux', 'Talvera per Linux') ?></h2>
        <p><?= tt('Only here: a button that turns the phones into Wii Remotes for Dolphin, without the terminal.', 'Solo qui: un bottone che trasforma i telefoni in telecomandi Wii per Dolphin, senza terminale.') ?></p>
        <?php if ($pc !== null && version_compare($pc, $linux, '>=')): ?>
        <p role="status"><?= tt("You already have the latest version ($pc).", "Hai già l’ultima versione ($pc).") ?></p>
        <?php else: ?>
        <p><a class="cta" href="app.php?download=deb"><?= tt('For Debian, Ubuntu and Mint', 'Per Debian, Ubuntu e Mint') ?> (.deb)</a></p>
        <p><a class="cta" href="app.php?download=tar"><?= tt('For Arch, Fedora and the others', 'Per Arch, Fedora e le altre') ?> (.tar.gz)</a></p>
        <p class="muted"><?= tt('Version', 'Versione') ?> <?= htmlspecialchars($linux) ?>, <?= $mb('talvera.deb') ?>. <?= tt('For 64-bit computers (x86_64) with a distribution from 2024 or later.', 'Per computer a 64 bit (x86_64) con una distribuzione del 2024 o più recente.') ?></p>
        <?php endif; ?>
        <h3><?= tt('How to install it', 'Come si installa') ?></h3>
        <ul>
            <li><?= tt('.deb: open it with the software manager, or', '.deb: aprilo con il gestore dei programmi, oppure') ?> <code translate="no">sudo apt install ./talvera-<?= htmlspecialchars($linux) ?>.deb</code></li>
            <li><?= tt('.tar.gz: extract it and run', '.tar.gz: estrailo e avvia') ?> <code translate="no">sh talvera/installa.sh</code>. <?= tt('It puts the app in your menu without administrator rights, and says what is missing. With', 'Mette l’app nel tuo menu senza permessi di amministratore, e dice se manca qualcosa. Con') ?> <code translate="no">sh talvera/installa.sh togli</code> <?= tt('it takes it away.', 'la toglie.') ?></li>
        </ul>
        <?php endif; ?>
        <p><?= tt('Something does not work?', 'Qualcosa non va?') ?> <a href="contatti.php"><?= tt('Write to us', 'Scrivici') ?></a> <?= tt('with the phone model or the distribution, and what you were doing.', 'con il modello del telefono o la distribuzione e cosa stavi facendo.') ?></p>
    </div></main>
</body>
</html>
