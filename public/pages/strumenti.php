<?php
// public/pages/strumenti.php — a page of small tools. Each tool lives in js/strumenti/<name>.js (and css/strumenti/<name>.css) and draws itself
// inside #tool-<name>; the page only gives the card, the title and the one-line help. To add a tool: one entry in $TOOLS, one js file, one css file.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';

$GROUPS = ['code' => tt('Encoding and security', 'Codifica e sicurezza'), 'dev' => tt('Development', 'Sviluppo'), 'conv' => tt('Converters', 'Convertitori'), 'srv' => tt('Servers and network', 'Server e rete')];
// id => [name, one-line help, group]
$TOOLS = [
    'encoder' => [tt('Encoder and converter', 'Codifica e conversione'), tt('Base64, URL, hex, SHA-256, ROT13, Caesar, Morse, binary and an ASCII banner. Runs in your browser.', 'Base64, URL, esadecimale, SHA-256, ROT13, Cesare, Morse, binario e un banner ASCII. Funziona nel tuo browser.'), 'code'],
    'password' => [tt('Password generator', 'Generatore di password'), tt('Random passwords and passphrases made in your browser, with a strength estimate.', 'Password e frasi segrete casuali, create nel tuo browser, con una stima della robustezza.'), 'code'],
    'jwt' => [tt('JWT decoder', 'Decodifica JWT'), tt('Read the header, the payload and the dates of a JSON Web Token. Nothing is sent anywhere.', 'Leggi header, payload e date di un JSON Web Token. Non viene inviato nulla.'), 'code'],
    'qr' => [tt('QR code generator', 'Generatore di codici QR'), tt('Turn a link, text or Wi-Fi details into a QR code you can save.', 'Trasforma un link, un testo o i dati di una rete Wi-Fi in un codice QR da salvare.'), 'code'],
    'json' => [tt('JSON formatter', 'Formattatore JSON'), tt('Check, pretty-print, minify and sort JSON, with the exact place of an error.', 'Controlla, formatta, comprimi e ordina il JSON, con il punto esatto dell\'errore.'), 'dev'],
    'diff' => [tt('Text compare', 'Confronto di testi'), tt('Paste two texts and see what changed, line by line and word by word.', 'Incolla due testi e vedi cosa è cambiato, riga per riga e parola per parola.'), 'dev'],
    'regex' => [tt('Regex tester', 'Prova delle espressioni regolari'), tt('Try a regular expression on your text and see the matches and the groups.', 'Prova un\'espressione regolare sul tuo testo e guarda i risultati e i gruppi.'), 'dev'],
    'basi' => [tt('Number bases', 'Basi numeriche'), tt('Convert between binary, octal, decimal and hexadecimal, and see the bits.', 'Converti tra binario, ottale, decimale ed esadecimale e guarda i bit.'), 'dev'],
    'tempo' => [tt('Dates and timestamps', 'Date e timestamp'), tt('Unix timestamps, time zones and the difference between two dates.', 'Timestamp Unix, fusi orari e differenza tra due date.'), 'conv'],
    'colori' => [tt('Colour converter', 'Convertitore di colori'), tt('HEX, RGB and HSL, a picker and the contrast between two colours.', 'HEX, RGB e HSL, un selettore e il contrasto tra due colori.'), 'conv'],
    'unita' => [tt('Unit converter', 'Convertitore di unità'), tt('Length, weight, temperature, data size, speed and more.', 'Lunghezza, peso, temperatura, dimensione dei dati, velocità e altro.'), 'conv'],
    'cron' => [tt('Cron explainer', 'Spiegatore di cron'), tt('Paste a cron expression and read it in plain words, with the next runs.', 'Incolla un\'espressione cron e leggila in parole semplici, con le prossime esecuzioni.'), 'srv'],
    'nginx' => [tt('Nginx config generator', 'Generatore di configurazioni Nginx'), tt('Pick the options and get a ready file.', 'Scegli le opzioni e ottieni il file pronto.'), 'srv'],
    'dominio' => [tt('Domain check', 'Controllo di dominio'), tt('DNS records, certificate expiry and security headers of a public site.', 'Record DNS, scadenza del certificato e header di sicurezza di un sito pubblico.'), 'srv'],
    'mailheader' => [tt('E-mail header analyser', 'Analisi delle intestazioni e-mail'), tt('Paste the headers of a message: path, delays, SPF, DKIM and DMARC results.', 'Incolla le intestazioni di un messaggio: percorso, ritardi ed esiti di SPF, DKIM e DMARC.'), 'srv'],
    'comandi' => [tt('Linux commands by problem', 'Comandi Linux per problema'), tt('Search by what is wrong ("the disk is full"), not by the name of the command.', 'Cerca per problema ("il disco è pieno"), non per nome del comando.'), 'srv'],
];
// extra search words (both languages), only used by the search box
$KW = [
    'password' => 'generatore passphrase pin sicurezza random casuale generator strength',
    'jwt' => 'token json web token bearer header payload hs256 firma signature decode',
    'qr' => 'qrcode codice qr wifi vcard barcode stampa print',
    'json' => 'yaml formatta format minify valida validate beautify indent',
    'diff' => 'confronta confronto differenze differences compare testi texts versioni cosa è cambiato',
    'regex' => 'regexp espressioni regolari regular expression pattern match gruppi groups',
    'basi' => 'binario ottale decimale esadecimale hex binary octal bit ieee 754 float bitwise complemento a due',
    'tempo' => 'data date time orologio clock fuso orario timezone time zone unix epoch calendario settimana giorni days',
    'colori' => 'colore color colour hex rgb hsl oklch contrasto contrast palette accessibilità daltonismo',
    'unita' => 'unità misure conversione km miglia mi celsius fahrenheit kg libbre temperature convert metrico imperial',
    'mailheader' => 'email mail posta intestazioni headers spf dkim dmarc spam received percorso',
];
$asset = fn(string $rel) => $rel . '?v=' . filemtime(__DIR__ . '/../' . $rel);
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= tt('Free online tools for developers: JSON, regex, JWT, QR, Cron, Nginx — vector-box', 'Strumenti online gratuiti per sviluppatori: JSON, regex, JWT, QR, Cron, Nginx — vector-box') ?></title>
    <?= socialMeta(tt('Free online tools for developers — vector-box', 'Strumenti online gratuiti per sviluppatori — vector-box'), tt('16 free tools that run in your browser: JSON formatter, regex tester, JWT decoder, QR code and password generators, cron explainer, Nginx config, domain check, e-mail header analyser and Linux commands by problem.', '16 strumenti gratuiti che funzionano nel browser: formattatore JSON, prova delle regex, decodifica JWT, generatori di QR e password, spiegatore di cron, configurazioni Nginx, controllo di dominio, analisi delle intestazioni e-mail e comandi Linux per problema.'), '/pages/strumenti.php', '/assets/og/vector-box.png', [
        '@graph' => array_merge([['@type' => 'WebSite', 'name' => 'vector-box', 'url' => siteUrl() . '/']],
            array_map(fn($id, $t) => ['@type' => 'WebApplication', 'name' => strip_tags($t[0]), 'description' => strip_tags($t[1]), 'url' => siteUrl() . '/pages/strumenti.php?tool=' . $id,
                'applicationCategory' => 'DeveloperApplication', 'operatingSystem' => 'Any', 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'EUR']], array_keys($TOOLS), $TOOLS))]) ?>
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
        <p class="hint"><?= tt('Small free tools for developers and sysadmins. They run in your browser: what you type is not sent to the server, no account needed.', 'Piccoli strumenti gratuiti per chi sviluppa e amministra server. Funzionano nel browser: quello che scrivi non viene inviato al server, senza account.') ?></p>
        <div class="tools-layout">
            <aside class="tools-side" aria-label="<?= tt('Tools', 'Strumenti') ?>">
                <input type="search" id="tool-search" class="input" placeholder="<?= tt('Search tools…', 'Cerca uno strumento…') ?>" autocomplete="off" aria-label="<?= tt('Search tools', 'Cerca uno strumento') ?>">
                <nav id="tool-list" class="tool-nav">
                    <?php $lastGroup = ''; foreach ($TOOLS as $id => [$name, $line, $grp]): if ($grp !== $lastGroup): $lastGroup = $grp; ?><span class="tool-group"><?= $GROUPS[$grp] ?></span>
                    <?php endif; ?><a href="#strumento-<?= $id ?>" data-tool="<?= $id ?>"<?= isset($KW[$id]) ? ' data-k="' . htmlspecialchars($KW[$id], ENT_QUOTES) . '"' : '' ?>><?= $name ?></a>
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
