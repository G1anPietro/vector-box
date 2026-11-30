<?php
// public/pages/strumenti.php — a page of small tools. Each tool lives in js/strumenti/<name>.js (and css/strumenti/<name>.css) and draws itself
// inside #tool-<name>; the page only gives the card, the title and the one-line help. To add a tool: one entry in $TOOLS, one js file, one css file.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';

$TOOLS = [
    'encoder' => [tt('Encoder and converter', 'Codifica e conversione'), tt('Base64, URL, hex, SHA-256, ROT13, Caesar, Morse, binary and an ASCII banner. Runs in your browser.', 'Base64, URL, esadecimale, SHA-256, ROT13, Cesare, Morse, binario e un banner ASCII. Funziona nel tuo browser.')],
    'cron' => [tt('Cron explainer', 'Spiegatore di cron'), tt('Paste a cron expression and read it in plain words, with the next runs.', 'Incolla un\'espressione cron e leggila in parole semplici, con le prossime esecuzioni.')],
    'nginx' => [tt('Nginx config generator', 'Generatore di configurazioni Nginx'), tt('Pick the options and get a ready file.', 'Scegli le opzioni e ottieni il file pronto.')],
    'dominio' => [tt('Domain check', 'Controllo di dominio'), tt('DNS records, certificate expiry and security headers of a public site.', 'Record DNS, scadenza del certificato e header di sicurezza di un sito pubblico.')],
    'comandi' => [tt('Linux commands by problem', 'Comandi Linux per problema'), tt('Search by what is wrong ("the disk is full"), not by the name of the command.', 'Cerca per problema ("il disco è pieno"), non per nome del comando.')],
];
$asset = fn(string $rel) => $rel . '?v=' . filemtime(__DIR__ . '/../' . $rel);
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= tt('Tools — vector-box', 'Strumenti — vector-box') ?></title>
    <meta name="description" content="<?= tt('Free small tools for developers and sysadmins: encoder, cron explainer, Nginx config generator, domain check and Linux commands by problem.', 'Piccoli strumenti gratuiti per chi sviluppa e amministra server: codifiche, spiegatore di cron, generatore di configurazioni Nginx, controllo di dominio e comandi Linux per problema.') ?>">
    <script src="../js/csrf.js?v=<?= APP_VERSION ?>"></script>
    <link rel="icon" href="../assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <link rel="stylesheet" href="../css/giochi.css?v=4">
    <link rel="stylesheet" href="../css/account.css?v=<?= filemtime(__DIR__ . '/../css/account.css') ?>">
    <link rel="stylesheet" href="../<?= $asset('css/strumenti.css') ?>">
    <?php foreach ($TOOLS as $id => $_): ?><link rel="stylesheet" href="../<?= $asset("css/strumenti/$id.css") ?>">
    <?php endforeach; ?>
</head>
<body class="shelf-page account-page">
    <header class="top"><a class="home" href="../index.php">vector-box</a><a class="back" href="../index.php">&larr; <?= tt('Menu', 'Menu') ?></a></header>
    <main class="acc tools-wrap">
        <h1><?= tt('Tools', 'Strumenti') ?></h1>
        <div class="tools-layout">
            <aside class="tools-side" aria-label="<?= tt('Tools', 'Strumenti') ?>">
                <input type="search" id="tool-search" class="input" placeholder="<?= tt('Search tools…', 'Cerca uno strumento…') ?>" autocomplete="off" aria-label="<?= tt('Search tools', 'Cerca uno strumento') ?>">
                <nav id="tool-list" class="tool-nav">
                    <?php foreach ($TOOLS as $id => [$name]): ?><a href="#strumento-<?= $id ?>" data-tool="<?= $id ?>"><?= $name ?></a>
                    <?php endforeach; ?>
                </nav>
                <p class="hint" id="tool-none" hidden><?= tt('No tool matches.', 'Nessuno strumento trovato.') ?></p>
            </aside>
            <div class="tools-content">
                <?php foreach ($TOOLS as $id => [$name, $line]): ?>
                <section id="strumento-<?= $id ?>" class="card tool" aria-labelledby="h-<?= $id ?>">
                    <h2 id="h-<?= $id ?>"><?= $name ?></h2>
                    <p class="hint"><?= $line ?></p>
                    <div id="tool-<?= $id ?>"></div>
                </section>
                <?php endforeach; ?>
            </div>
        </div>
    </main>
    <script src="../<?= $asset('js/strumenti.js') ?>" defer></script>
    <?php foreach ($TOOLS as $id => $_): ?><script src="../<?= $asset("js/strumenti/$id.js") ?>" defer></script>
    <?php endforeach; ?>
</body>
</html>
