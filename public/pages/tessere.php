<?php
// public/pages/tessere.php — the loyalty cards of the shops, kept in this browser and shown big at the till (js/tessere.js, js/tessere-codici.js). Nothing goes to the server.
// A .php page because it asks for the camera: the web server forbids it to the static ones (the other page that may is scansiona.php).
require_once __DIR__ . '/../includes/head.php';
header('Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
require_once __DIR__ . '/../includes/scrivania.php';
$v = fn(string $f) => '../' . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
$colours = ['red' => tt('Red', 'Rosso'), 'orange' => tt('Orange', 'Arancione'), 'green' => tt('Green', 'Verde'), 'teal' => tt('Teal', 'Verde acqua'),
    'blue' => tt('Blue', 'Blu'), 'violet' => tt('Violet', 'Viola'), 'pink' => tt('Pink', 'Rosa'), 'grey' => tt('Dark grey', 'Grigio scuro')];   // the values are in css/tessere.css, the list again in js/tessere.js
$kinds = ['ean_13' => 'EAN-13', 'ean_8' => 'EAN-8', 'upc_a' => 'UPC-A', 'code_128' => 'Code 128', 'code_39' => 'Code 39', 'itf' => 'ITF', 'qr_code' => 'QR'];
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= tt('Cards: your loyalty cards on the phone', 'Tessere: le carte fedeltà sul telefono') ?> — Talvera</title>
    <?= socialMeta(tt('Cards: your loyalty cards on the phone', 'Tessere: le carte fedeltà sul telefono') . ' — Talvera', tt('Scan the cards of the shops once and show the code at the till. No account, works without internet, and the cards stay only on your phone.', 'Inquadra una volta le tessere dei negozi e mostra il codice alla cassa. Senza account, anche senza internet, e le tessere restano solo sul tuo telefono.'), '/pages/tessere.php', '/assets/og/vector-box.png') ?>
    <link rel="icon" href="../assets/tessere/icon.svg?v=1" type="image/svg+xml">
    <link rel="manifest" href="../assets/tessere/manifest.json?v=1">
    <link rel="apple-touch-icon" href="../assets/tessere/icon-192.png?v=1">
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="<?= $v('css/tessere.css') ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), 'toolbox') ?>
    <main class="doc win ts"><?= deskTitle() ?><div class="in">
        <h1><?= tt('My cards', 'Tessere') ?></h1>
        <section id="ts-home">
            <p class="lead"><?= tt('The loyalty cards of your shops, ready for the till. They stay only on this phone.', 'Le carte fedeltà dei tuoi negozi, pronte per la cassa. Restano solo su questo telefono.') ?></p>
            <ul id="ts-list" class="ts-list" translate="no"></ul>
            <p id="ts-none" class="ts-none" hidden><?= tt('No cards yet. Add the first one: it takes a moment.', 'Ancora nessuna tessera. Aggiungi la prima: ci vuole un attimo.') ?></p>
            <p><button type="button" class="btn" id="ts-add"><?= tt('Add a new card', 'Aggiungi una tessera') ?></button></p>
            <p id="ts-msg" role="status"></p>
            <details class="ts-more"><summary><?= tt('Take them to another phone', 'Portale su un altro telefono') ?></summary>
                <p><?= tt('Just one? Open it here and scan it from this page on the other phone. All of them: save the file and open it there.', 'Una sola? Aprila qui e inquadrala da questa pagina sull’altro telefono. Tutte: salva il file e aprilo di là.') ?></p>
                <p class="ts-row"><button type="button" class="btn quiet" id="ts-save"><?= tt('Save the file', 'Salva il file') ?></button>
                    <label class="btn quiet ts-file"><?= tt('Open a file', 'Apri un file') ?><input type="file" id="ts-open" accept=".json,application/json"></label>
                    <button type="button" class="btn quiet" id="ts-send"><?= tt('Send it to my device', 'Mandalo a un mio dispositivo') ?></button></p>
            </details>
            <details class="ts-more"><summary><?= tt('Good to know', 'Buono a sapersi') ?></summary><ul>
                <li><?= tt('After the first time the page opens without internet too.', 'Dopo la prima volta la pagina si apre anche senza internet.') ?></li>
                <li><?= tt('If the till cannot read the screen, turn the brightness up. Some old laser readers never can: the number is under the code, it can be typed.', 'Se la cassa non legge lo schermo, alza la luminosità. Certi vecchi lettori laser non ci riescono mai: sotto il codice c’è il numero, si può digitare.') ?></li>
                <li><?= tt('A code that changes every time, as in the apps of some shops, does not work from here.', 'Un codice che cambia ogni volta, come nelle app di certi negozi, da qui non funziona.') ?></li>
                <li><?= tt('Clearing the data of the site deletes the cards too: keep the file as a copy.', 'Se svuoti i dati del sito spariscono anche le tessere: tieni il file come copia.') ?></li>
                <li><?= tt('On an iPhone choose Share, then Add to Home Screen, and add the cards from there: Safari can delete the data of a site you have not opened for a week.', 'Su iPhone scegli Condividi, poi Aggiungi alla schermata Home, e aggiungi le tessere da lì: Safari può cancellare i dati di un sito che non apri da una settimana.') ?></li>
            </ul></details>
        </section>

        <form id="ts-form" hidden autocomplete="off">
            <h2 id="ts-title" tabindex="-1"></h2>
            <div class="ts-view" id="ts-view" hidden><video id="ts-video" playsinline muted aria-label="<?= tt('What the camera sees', 'Quello che vede la fotocamera') ?>"></video></div>
            <p class="ts-row" id="ts-ways"><button type="button" class="btn" id="ts-scan"></button>
                <label class="btn quiet ts-file"><?= tt('From a photo', 'Da una foto') ?><input type="file" id="ts-photo" accept="image/*"></label></p>
            <p id="ts-say" role="status"></p>
            <label for="ts-code"><?= tt('Number of the card', 'Numero della tessera') ?></label>
            <input class="ts-field" id="ts-code" maxlength="600" required autocapitalize="off" spellcheck="false" aria-describedby="ts-nopay ts-err">
            <p class="muted" id="ts-nopay"><?= tt('Loyalty cards only, never the number of a payment card.', 'Solo carte fedeltà, mai il numero di una carta di pagamento.') ?></p>
            <label for="ts-kind"><?= tt('Kind of code', 'Tipo di codice') ?></label>
            <select class="ts-field" id="ts-kind"><option value=""><?= tt('Choose it from the number', 'Sceglilo dal numero') ?></option><?php foreach ($kinds as $id => $name): ?><option value="<?= $id ?>" translate="no"><?= $name ?></option><?php endforeach; ?></select>
            <p id="ts-err" role="alert"></p>
            <div id="ts-look" hidden><canvas id="ts-small" role="img" aria-label="<?= tt('How the code looks', 'Come viene il codice') ?>"></canvas>
                <p class="muted"><?= tt('Typed by hand? The lines must be the same as on your card.', 'Scritto a mano? Le righe devono essere uguali a quelle della tua tessera.') ?></p></div>
            <label for="ts-name"><?= tt('Shop', 'Negozio') ?></label>
            <input class="ts-field" id="ts-name" maxlength="40" required>
            <fieldset><legend><?= tt('Colour', 'Colore') ?></legend><div class="ts-colours"><?php foreach ($colours as $id => $name): ?><label data-colour="<?= $id ?>"><input type="radio" name="colour" value="<?= $id ?>"><span class="sr"><?= $name ?></span></label><?php endforeach; ?></div></fieldset>
            <p class="ts-row"><button type="submit" class="btn"><?= tt('Save the card', 'Salva la tessera') ?></button>
                <button type="button" class="btn quiet" id="ts-cancel"><?= tt('Cancel', 'Annulla') ?></button>
                <button type="button" class="btn red" id="ts-del"><?= tt('Delete', 'Elimina') ?></button></p>
        </form>
        <noscript><p><?= tt('This page needs JavaScript.', 'Questa pagina ha bisogno di JavaScript.') ?></p></noscript>
        <div class="ts-cloth" aria-hidden="true"></div>
    </div></main>

    <dialog id="ts-show" aria-labelledby="ts-shop">
        <h2 id="ts-shop" translate="no"></h2>
        <div id="ts-stage"><canvas id="ts-big" role="img" aria-label="<?= tt('The code for the till', 'Il codice per la cassa') ?>"></canvas></div>
        <p id="ts-number" translate="no"></p>
        <p class="ts-row"><button type="button" class="btn quiet" id="ts-turn"><?= tt('Rotate', 'Gira') ?></button>
            <button type="button" class="btn quiet" id="ts-edit"><?= tt('Edit', 'Modifica') ?></button>
            <button type="button" class="btn" id="ts-close" autofocus><?= tt('Close', 'Chiudi') ?></button></p>
    </dialog>
    <?php foreach (['back-step', 'os-bytes', 'vendor/qrcode', 'tessere-codici'] as $f): ?>
    <script src="<?= $v("js/$f.js") ?>" defer></script>
    <?php endforeach; ?>
    <script src="<?= $v('js/tessere.js') ?>" data-jsqr="<?= $v('js/vendor/jsqr.js') ?>" defer></script>
    <script src="<?= $v('js/offline.js') ?>" defer></script>
</body>
</html>
