<?php
// public/pages/credits.php — static credits page ("CIAO ZUFFI"). No API calls.
require_once __DIR__ . '/../includes/head.php';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <?php renderHead("Credits // Ciao Zuffi", true); ?>
</head>
<body>
    <canvas id="canvas"></canvas>
    
    <header class="cyber-header">
        <div class="glitch">// SECURE_ARCHIVE</div>
        <a href="../index.php" class="nav-btn">// <?= tt('RETURN_HOME', 'TORNA_ALLA_HOME') ?></a>
    </header>

    <main class="page-container-centered">
        <div class="cyber-panel credits-box">
            <h1 class="glitch credits-title">CIAO ZUFFI</h1>
            <p class="credits-subtitle"><?= tt('SYSTEM ARCHITECTURE DESIGNED BY DENYS', 'ARCHITETTURA DEL SISTEMA PROGETTATA DA DENYS') ?></p>
            <p class="credits-subtitle"><?= tt('WORD GAME DICTIONARY: ITALIAN SPELLING DICTIONARY FOR LIBREOFFICE (G. TURCONI, D. PRINA), GNU GPL V3', 'DIZIONARIO DEL GIOCO DI PAROLE: DIZIONARIO ITALIANO PER LIBREOFFICE (G. TURCONI, D. PRINA), GNU GPL V3') ?></p>
            <p class="credits-subtitle"><?= tt('CHESS PROBLEMS: OPEN PUZZLE DATABASE OF LICHESS (DATABASE.LICHESS.ORG), CC0 1.0', 'PROBLEMI DI SCACCHI: DATABASE APERTO DI LICHESS (DATABASE.LICHESS.ORG), CC0 1.0') ?></p>
            <p class="credits-subtitle"><?= tt('WEATHER IN THE TERMINAL:', 'METEO NEL TERMINALE:') ?> <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license">CC BY 4.0</a>)</p>
            <p class="credits-subtitle"><?= tt('MAP OF THE HIDE AND SEEK:', 'MAPPA DEL NASCONDINO:') ?> © <a href="https://www.openstreetmap.org/copyright" rel="noopener license">OpenStreetMap contributors</a> (ODbL), LEAFLET (BSD-2-CLAUSE)</p>
            <p class="credits-subtitle"><?= tt('CHESS:', 'SCACCHI:') ?> <a href="https://github.com/nmrugg/stockfish.js" rel="noopener">STOCKFISH.JS 19</a> (CHESS.COM, <a href="https://github.com/official-stockfish/Stockfish" rel="noopener">STOCKFISH</a>, <a href="../js/stockfish/LICENSE.txt" rel="license">GNU GPL V3</a>)</p>
            <p class="credits-subtitle"><?= tt('BOOKS AND PDF:', 'LIBRI E PDF:') ?> PDF.JS (APACHE 2.0), JSZIP (MIT), EPUB.JS (BSD-2-CLAUSE): <a href="../js/vendor/LICENSES.txt" rel="license"><?= tt('LICENCES', 'LICENZE') ?></a></p>
            <p class="credits-footer"><?= tt('END OF FILE.', 'FINE DEL FILE.') ?></p>
        </div>
    </main>
</body>
</html>