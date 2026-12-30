<?php
// public/pages/telecomando.php — phones as Wii Remotes for Dolphin (js/telecomando.js, css/telecomando.css). One page, two sides: opened on the computer it shows
// a QR code; opened from that code (#room) it is the remote. The phone talks straight to the computer (WebRTC, api/pad_signal.php introduces them), and there a
// small program (assets/telecomando/telecomandi.py) gives everything to Dolphin.
define('VB_PAD_PAGE', true);
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';

initSession();
$v = max(array_map(fn($f) => (int)@filemtime(__DIR__ . '/../' . $f), ['js/csrf.js', 'js/vendor/qrcode.js', 'js/telecomando.js', 'css/telecomando.css', 'assets/telecomando/telecomandi.py']));
$key = fn(string $k, string $face, string $name): string => '<button type="button" class="k k-' . $k . '" data-k="' . $k . '" aria-label="' . $name . '">' . $face . '</button>';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= tt('Phones as Wii Remotes', 'Telefoni come telecomandi Wii') ?> — Talvera</title>
    <meta name="description" content="<?= tt('Play Wii games in Dolphin with your phones as remotes: buttons, motion and pointer, up to four players, no app.', 'Gioca ai giochi Wii in Dolphin con i telefoni come telecomandi: tasti, movimento e puntatore, fino a quattro giocatori, senza app.') ?>">
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/telecomando.css?v=<?= $v ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="doc win"><?= deskTitle() ?><div class="in">
        <h1><?= tt('Phones as Wii Remotes', 'Telefoni come telecomandi Wii') ?></h1>
        <div id="tc-start" hidden>
            <p class="lead"><?= tt('Hold the phone like the remote: the top towards the TV.', 'Tieni il telefono come il telecomando: la parte alta verso la TV.') ?></p>
            <p><?= tt('When the game wants the remote sideways, press “Sideways” and turn the phone with its top to the left: the arrows go under the left thumb, 1 and 2 under the right one.', 'Quando il gioco vuole il telecomando in orizzontale, premi “Orizzontale” e gira il telefono con la parte alta a sinistra: le frecce vanno sotto il pollice sinistro, 1 e 2 sotto il destro.') ?></p>
            <p><?= tt('For the games with the Nunchuk, press “Nunchuk”: the stick, C and Z appear, and the game sees it attached. Sideways too: hold it like a game pad, and turn it to point.', 'Per i giochi con il Nunchuk, premi “Nunchuk”: compaiono la levetta, C e Z, e il gioco lo vede collegato. Anche in orizzontale: si tiene come un gamepad, e si punta girandolo.') ?></p>
            <p><?= tt('To point with a finger instead of the phone, press “Trackpad”: slide in the box to move the pointer, a quick tap is A.', 'Per puntare con un dito invece che con il telefono, premi “Trackpad”: scorri nel riquadro per muovere il puntatore, un tocco veloce vale A.') ?></p>
            <p><label for="tc-speed"><?= tt('Speed of the pointer', 'Velocità del puntatore') ?></label> <input type="range" id="tc-speed" min="0.3" max="3" step="0.1" value="1"></p>
            <p id="tc-apple" hidden><?= tt('On the iPhone and the iPad open this page in Safari, and turn on the portrait lock in the Control Centre: otherwise the screen turns while you play.', 'Su iPhone e iPad apri questa pagina in Safari e attiva il blocco dell’orientamento nel Centro di Controllo: altrimenti lo schermo gira mentre giochi.') ?></p>
            <p id="tc-denied" role="alert" hidden><?= tt('The motion sensors were refused, and the browser will not ask again. Close it completely, scan the code again and press “Allow”. Or press “Start” again to play with the buttons only.', 'I sensori di movimento sono stati negati, e il browser non lo chiede più. Chiudilo del tutto, inquadra di nuovo il codice e premi “Consenti”. Oppure premi ancora “Inizia” per giocare solo con i tasti.') ?></p>
            <p><?= tt('To change the buttons, press ⚙ while you play: drag one to move it, pull its dot to resize it. To exchange two, touch one, press “Swap” and touch the other. The speed of the pointer is there too. Each way of holding the phone keeps its own.', 'Per cambiare i tasti premi ⚙ mentre giochi: trascinane uno per spostarlo, tira il suo pallino per ingrandirlo. Per scambiarne due, toccane uno, premi “Scambia” e tocca l’altro. Lì c’è anche la velocità del puntatore. Ogni modo di tenere il telefono ha i suoi.') ?></p>
            <p><button type="button" class="btn" id="tc-go"><?= tt('Start', 'Inizia') ?></button></p>
            <p class="muted"><?= tt('If the phone asks, allow the motion sensors. Hold it tight, or use a case with a strap.', 'Se il telefono lo chiede, permetti i sensori di movimento. Tienilo ben stretto, o usa una custodia con il laccetto.') ?></p>
        </div>
        <div id="tc-pc" hidden>
            <p class="lead"><?= tt('For Dolphin, the Wii emulator, on this computer (Windows or Linux). Your friends scan a code and play: no app, no account.', 'Per Dolphin, l’emulatore della Wii, su questo computer (Windows o Linux). Gli amici inquadrano un codice e giocano: niente app, niente account.') ?></p>
            <h2><?= tt('1. The program', '1. Il programma') ?></h2>
            <p id="tc-prog" role="status"></p>
            <div id="tc-how">
                <p><?= tt('Use Chrome or Edge. If the browser asks to reach this device or the local network, allow it: without that the page cannot find the program.', 'Usa Chrome o Edge. Se il browser chiede di raggiungere questo dispositivo o la rete locale, permetti: senza, la pagina non trova il programma.') ?></p>
                <p><?= tt('A page cannot talk to Dolphin by itself: this small program does it. It needs Python, and only this computer can reach it.', 'Una pagina da sola non può parlare con Dolphin: lo fa questo piccolo programma. Serve Python, e lo raggiunge solo questo computer.') ?></p>
                <p><a class="btn" href="../assets/telecomando/telecomandi.py?v=<?= $v ?>" download="telecomandi-3.py"><?= tt('Download the program', 'Scarica il programma') ?></a></p>
                <p><?= tt('The first time, with Dolphin closed, open a terminal in the folder of the file and write:', 'La prima volta, con Dolphin chiuso, apri un terminale nella cartella del file e scrivi:') ?> <code translate="no">python telecomandi-3.py --dolphin</code></p>
                <p><?= tt('It sets Dolphin up for four phones and stays running. The next times', 'Prepara Dolphin per quattro telefoni e resta acceso. Le volte dopo basta') ?> <code translate="no">python telecomandi-3.py</code><?= tt(' is enough.', '.') ?></p>
                <p><?= tt('On Linux write', 'Su Linux scrivi') ?> <code translate="no">python3</code> <?= tt('instead of', 'al posto di') ?> <code translate="no">python</code>.</p>
            </div>
            <h2><?= tt('2. The phones', '2. I telefoni') ?></h2>
            <div class="tc-join">
                <div id="tc-qr"></div>
                <p><?= tt('Scan it with every phone, on the same Wi-Fi as this computer (the hotspot of a phone is fine too). Leave this page open while you play.', 'Inquadralo con ogni telefono, sullo stesso Wi-Fi di questo computer (va bene anche l’hotspot di un telefono). Lascia aperta questa pagina mentre giocate.') ?></p>
            </div>
            <ol id="tc-players" class="tc-players"></ol>
            <h2><?= tt('3. Play', '3. Si gioca') ?></h2>
            <p><?= tt('Start the game in Dolphin. If the hand on the screen drifts away, point the phone at the middle of the TV and press “Center”. Its speed can be changed on the phone, before “Start”.', 'Avvia il gioco in Dolphin. Se la mano sullo schermo si sposta, punta il telefono al centro della TV e premi “Centra”. La velocità si cambia sul telefono, prima di “Inizia”.') ?></p>
            <p><?= tt('Late? The phone shows the delay to this computer, in thousandths of a second. If it is low, the rest comes from the TV: turn on its game mode.', 'In ritardo? Il telefono mostra il ritardo verso questo computer, in millesimi di secondo. Se è basso, il resto viene dalla TV: accendi la modalità gioco.') ?></p>
        </div>
        <noscript><p><?= tt('JavaScript is needed here.', 'Qui serve JavaScript.') ?></p></noscript>
    </div></main>
    <div id="tc-pad" class="pad" hidden>
        <div class="face">
            <p class="state"><span id="tc-leds" aria-hidden="true"><i></i><i></i><i></i><i></i></span> <span id="tc-state" role="status"></span> <span id="tc-ms"></span><button type="button" id="tc-full" class="k-side" aria-label="<?= tt('Full screen', 'Schermo intero') ?>" hidden><svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg></button></p>
            <div class="modes"><button type="button" id="tc-side" class="k-side" aria-pressed="false"><?= tt('Sideways', 'Orizzontale') ?></button><button type="button" id="tc-nunchuk" class="k-side" aria-pressed="false" translate="no">Nunchuk</button><button type="button" id="tc-track" class="k-side" aria-pressed="false" translate="no">Trackpad</button><button type="button" id="tc-edit" class="k-side" aria-label="<?= tt('Change the buttons', 'Cambia i tasti') ?>" translate="no">⚙︎</button></div>
            <p class="state bar"><label for="tc-speed-now"><?= tt('Speed of the pointer', 'Velocità del puntatore') ?></label> <input type="range" id="tc-speed-now" min="0.3" max="3" step="0.1"> <output id="tc-speed-is"></output></p>
            <div class="modes bar"><button type="button" id="tc-less" class="k-side sign" aria-label="<?= tt('Smaller', 'Più piccolo') ?>">−</button><button type="button" id="tc-more" class="k-side sign" aria-label="<?= tt('Bigger', 'Più grande') ?>">+</button><button type="button" id="tc-swap" class="k-side" aria-pressed="false"><?= tt('Swap', 'Scambia') ?></button><button type="button" id="tc-reset" class="k-side"><?= tt('Reset', 'Ripristina') ?></button><button type="button" id="tc-done" class="k-side"><?= tt('Done', 'Fatto') ?></button></div>
            <i class="grip" hidden></i>
            <div class="stick" role="img" aria-label="<?= tt('Stick of the Nunchuk', 'Levetta del Nunchuk') ?>"><i></i></div>
            <div class="glass" role="img" aria-label="<?= tt('Trackpad: slide to move the pointer, tap for A', 'Trackpad: scorri per muovere il puntatore, tocca per A') ?>"></div>
            <?= $key('c', 'C', 'C') . $key('z', 'Z', 'Z') ?>
            <div class="cross"><?= $key('up', '▲', tt('Up', 'Su')) . $key('left', '◀', tt('Left', 'Sinistra')) . $key('right', '▶', tt('Right', 'Destra')) . $key('down', '▼', tt('Down', 'Giù')) ?></div>
            <?= $key('a', 'A', 'A') . $key('b', 'B', 'B') ?>
            <div class="row"><?= $key('minus', '−', tt('Minus', 'Meno')) . $key('home', '⌂', 'Home') . $key('plus', '+', tt('Plus', 'Più')) ?></div>
            <?= $key('center', tt('Center', 'Centra'), tt('Center the pointer', 'Centra il puntatore')) . $key('one', '1', '1') . $key('two', '2', '2') ?>
        </div>
    </div>
    <?php foreach (['csrf', 'vendor/qrcode', 'telecomando'] as $f): ?>
    <script src="../js/<?= $f ?>.js?v=<?= $v ?>" defer></script>
    <?php endforeach; ?>
</body>
</html>
