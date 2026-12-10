<?php
// public/pages/cofano.php — "Under the hood": the road of one request (browser -> Cloudflare -> nginx -> PHP-FPM -> SQLite -> answer)
// with real timings of a request the visitor sends (api/cofano.php?action=probe + the browser's Resource Timing), and anonymous
// live numbers of the site (api/cofano.php?action=live), both printed like terminal output. The page sets no cookie by itself.
require_once __DIR__ . '/../includes/head.php';

$lang = pageLang();
$other = $lang === 'it' ? 'en' : 'it';
$asset = fn(string $rel) => '../' . $rel . '?v=' . filemtime(__DIR__ . '/../' . $rel);
$title = tt('Under the hood', 'Sotto il cofano');
$desc = tt('One real request to my server, timed at every step: browser, Cloudflare, nginx, PHP-FPM, SQLite. Below, the site\'s numbers right now.',
           'Una richiesta vera al mio server, cronometrata a ogni passaggio: browser, Cloudflare, nginx, PHP-FPM, SQLite. Sotto, i numeri del sito in questo momento.');
// the texts the script writes (always with textContent)
$T = [
    'send' => tt('Send a request', 'Manda una richiesta'), 'again' => tt('Send another', 'Mandane un\'altra'),
    'fail' => tt('The request did not come back. Try again in a minute.', 'La richiesta non è tornata. Riprova tra un minuto.'),
    'slow' => tt('Too many requests. Wait a minute.', 'Troppe richieste. Aspetta un minuto.'),
    'stops' => ['browser' => 'browser', 'cf' => 'cloudflare', 'nginx' => tt('nginx+net', 'nginx+rete'), 'php' => 'php-fpm', 'db' => 'sqlite', 'back' => tt('answer', 'risposta')],
    'reused' => tt('open', 'aperta'), 'local' => tt('none', 'nessuno'), 'total' => tt('total', 'totale'),
    'colo' => tt('Cloudflare answered you from its %s data centre.', 'Cloudflare ti ha risposto dal suo data center %s.'),
    'noColo' => tt('This request did not go through Cloudflare.', 'Questa richiesta non è passata da Cloudflare.'),
    'up' => tt('up %d d %d h', 'acceso da %d g %d h'), 'active' => tt('%d active in the last 5 min', '%d attivi negli ultimi 5 min'),
    'vpm' => tt('%s visits/min (last hour)', '%s visite/min (ultima ora)'),
    'php' => tt('avg %s  p95 %s  (%d probes)', 'medio %s  p95 %s  (%d sonde)'), 'noPhp' => tt('no probe yet', 'ancora nessuna sonda'),
    'db' => tt('database', 'database'), 'last30' => tt('last 30 min', 'ultimi 30 min'),
    'cat' => ['page' => tt('page', 'pagina'), 'game' => tt('game', 'gioco'), 'notes' => tt('notes', 'appunti'), 'tool' => tt('tool', 'strumento'),
              'library' => tt('library', 'biblioteca'), 'desktop' => 'desktop'],
];
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= htmlspecialchars($title) ?> — Talvera · vector-box</title>
    <?= socialMeta($title . ' — Talvera · vector-box', $desc, '/pages/cofano.php', '/assets/og/vector-box.png') ?>
    <link rel="stylesheet" href="../css/giochi.css?v=5">
    <link rel="stylesheet" href="<?= $asset('css/cofano.css') ?>">
    <script src="<?= $asset('js/cofano.js') ?>" defer></script>
</head>
<body>
    <header class="top">
        <a class="home" href="../index.php">vector-box</a>
        <a class="lang" href="?lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
    </header>

    <main class="doc hood" id="hood" data-t="<?= htmlspecialchars(json_encode($T)) ?>">
        <h1><?= htmlspecialchars($title) ?></h1>
        <p class="muted"><?= htmlspecialchars($desc) ?></p>

        <h2><?= tt('Your request', 'La tua richiesta') ?></h2>
        <p><?= tt('The button sends one small request. Your browser times the network, I time PHP-FPM and SQLite and send the numbers back, also in the Server-Timing header. Cloudflare and nginx are counted together with the network: from here they cannot be told apart.',
                  'Il bottone manda una piccola richiesta. Il tuo browser misura la rete, io misuro PHP-FPM e SQLite e ti rimando i numeri, anche nell\'header Server-Timing. Cloudflare e nginx sono contati insieme alla rete: da qui non si possono separare.') ?></p>
        <button type="button" class="cta" id="probe"><?= $T['send'] ?></button>
        <pre class="term" id="road" aria-live="polite">$ curl -s /api/cofano.php?action=probe</pre>
        <p id="colo"></p>
        <p class="msg" id="probe-msg" role="status"></p>

        <h2><?= tt('The site right now', 'Il sito adesso') ?></h2>
        <p><?= tt('Counts only, refreshed every 5 seconds. No pages, addresses or names. The PHP time is the one of the requests sent with the button above.',
                  'Solo conteggi, aggiornati ogni 5 secondi. Niente pagine, indirizzi o nomi. Il tempo PHP è quello delle richieste mandate con il bottone qui sopra.') ?></p>
        <pre class="term" id="live">$ uptime</pre>
    </main>

    <footer class="foot">
        <a href="come-funziona.php"><?= tt('How it works', 'Come funziona') ?></a>
        <a href="progetto.php"><?= tt('The project', 'Il progetto') ?></a>
        <a href="sicurezza.php"><?= tt('Security', 'Sicurezza') ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php">Menu</a>
    </footer>
</body>
</html>
