<?php
// public/index.php — the desk people land on: the games in the main window, the other places as icons, the desktop with the terminal (desktop.php).
// nginx sends every unknown path here (try_files fallback): only "/" is the home page, the rest is a 404.
$reqPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if (!in_array($reqPath, ['/', '/index.php', null, false, ''], true)) {
    require_once __DIR__ . '/api/bots.php';
    botBlockIfAbusive();
    $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400);
    $probe = botScanLabel((string)$reqPath);
    $status = 404;
    if ($probe !== '') {
        // a scanner: after a few probes in an hour this address is told to go away without the page
        require_once __DIR__ . '/api/rate_limiter.php';
        if (!checkRateLimit('scanner', 8, 3600, null, false)) $status = 429;
    }
    $bot = botClassify($ua);
    if ($probe !== '') botRecord('scanner', $probe, (string)$reqPath, $status);
    elseif ($bot) botRecord($bot[0], $bot[1], (string)$reqPath, $status);
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');
    if ($status === 429) { header('Retry-After: 3600'); exit("Too many requests.\n"); }
    readfile(__DIR__ . '/errors/404.html');
    exit;
}
require_once __DIR__ . '/includes/head.php';
require_once __DIR__ . '/includes/articoli.php';
require_once __DIR__ . '/includes/termini.php';
require_once __DIR__ . '/api/database.php';
require_once __DIR__ . '/includes/home-access.php';
require_once __DIR__ . '/includes/scrivania.php';
require_once __DIR__ . '/api/news_lib.php';

initSession();

$lang = pageLang();
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);
$isLoggedIn = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$who = $isLoggedIn ? (string)$_SESSION['username'] : '';
$access = homeAccess();   // private cards (book reader, statistics) only for those allowed; the pages check again

// The icons on the desk. look: its icon (DESK_ICONS in includes/scrivania.php) and its colour (.mcard in css/scrivania.css); line: shown on hover.
$CARDS = [
    [
        'look' => 'games', 'href' => 'pages/giochi.php',
        'name' => ['it' => 'Giochi', 'en' => 'Games'],
        'line' => ['it' => 'Giochi da festa per il telefono e giochi da soli, gratis e senza account.',
                   'en' => 'Party games for your phone and games to play alone, free and with no account.'],
    ],
    [
        'look' => 'books', 'href' => 'pages/reader.php', 'private' => true, 'show' => $access['books'],
        'name' => ['it' => 'Lettore di libri', 'en' => 'Book reader'],
        'line' => ['it' => 'La biblioteca privata: leggi i libri e riprendi da dove eri rimasto.',
                   'en' => 'The private library: read the books and pick up where you left off.'],
    ],
    [
        'look' => 'notes', 'href' => 'pages/appunti.php',
        'name' => ['it' => 'Appunti di classe', 'en' => 'Class notes'],
        'line' => ['it' => 'Gli appunti della classe, condivisi: cerca, ripassa e fai i quiz.',
                   'en' => 'The class notes, shared: search, review and take quizzes.'],
    ],
    [
        'look' => 'wiki', 'href' => 'pages/wikipedia.php',
        'name' => ['it' => 'Wikipedia offline', 'en' => 'Offline Wikipedia'],
        'line' => ['it' => 'Una copia di Wikipedia in italiano su questo server: cerca e leggi, senza pubblicità.',
                   'en' => 'A copy of the Italian Wikipedia on this server: search and read, no ads.'],
    ],
    [
        'look' => 'toolbox', 'href' => 'pages/strumenti.php',
        'name' => ['it' => 'Strumenti', 'en' => 'Tools'],
        'line' => ['it' => 'Codifiche, spiegatore di cron, configurazioni Nginx, controllo di dominio e comandi Linux per problema.',
                   'en' => 'Encoder, cron explainer, Nginx configs, domain check and Linux commands by problem.'],
    ],
    [
        'look' => 'dialect', 'href' => 'pages/dialetti.php',
        'name' => ['it' => 'Dizionario dei dialetti', 'en' => 'Dialect dictionary'],
        'line' => ['it' => 'Parole e modi di dire dei dialetti, mandati da chi li parla, con l\'audio.',
                   'en' => 'Words and sayings in the dialects, sent by the people who speak them, with audio.'],
    ],
    [
        'look' => 'os', 'href' => 'desktop.php',
        'name' => ['it' => 'Sistema operativo', 'en' => 'Operating system'],
        'line' => ['it' => 'Il desktop cyberpunk: terminale, chat e finestre da spostare.',
                   'en' => 'The cyberpunk desktop: terminal, chat and windows you can move.'],
    ],
    [
        'look' => 'account', 'href' => $isLoggedIn ? 'pages/account.php' : 'pages/login.php',
        'name' => ['it' => 'Account', 'en' => 'Account'],
        'line' => $isLoggedIn
            ? ['it' => 'Connesso come ' . $who . ': impostazioni, dispositivi e dati.', 'en' => 'Signed in as ' . $who . ': settings, devices and data.']
            : ['it' => 'Accedi o registrati per salvare le tue cose.', 'en' => 'Sign in or register to keep your things.'],
    ],
    [
        'look' => 'news', 'href' => 'pages/novita.php',
        'name' => ['it' => 'Novità', 'en' => 'News'],
        'line' => ['it' => 'Cosa c\'è di nuovo, cosa stiamo costruendo e le idee in arrivo.',
                   'en' => 'What is new, what we are building and the ideas on the way.'],
    ],
    [
        'look' => 'project', 'href' => 'pages/progetto.php',
        'name' => ['it' => 'Il progetto', 'en' => 'The project'],
        'line' => ['it' => 'Cos\'è vector-box, come è fatto e a che punto siamo.',
                   'en' => 'What vector-box is, how it is built and where we are.'],
    ],
    [
        'look' => 'tempmail', 'href' => 'pages/tempmail.php',
        'name' => ['it' => 'Mail temporanea', 'en' => 'Temporary mail'],
        'line' => ['it' => 'Un indirizzo e-mail usa e getta, per un\'ora, senza account.',
                   'en' => 'A throwaway e-mail address for one hour, no account needed.'],
    ],
    [
        'look' => 'mail', 'href' => 'pages/mail.php', 'private' => true, 'show' => $access['mail'],
        'name' => ['it' => 'Posta', 'en' => 'Mail'],
        'line' => ['it' => 'La tua casella e-mail @talvera.site: leggi, scrivi e rispondi. Solo per chi è stato abilitato.',
                   'en' => 'Your @talvera.site mailbox: read, write and reply. Only for people who were allowed in.'],
    ],
    [
        'look' => 'hunter', 'href' => 'pages/hunter.php', 'private' => true, 'show' => $access['hunter'],
        'name' => ['it' => 'Hunter', 'en' => 'Hunter'],
        'line' => ['it' => 'Schede, mini PC, laptop e componenti usati a buon prezzo, trovati in automatico.',
                   'en' => 'Cheap used boards, mini PCs, laptops and parts, found automatically.'],
    ],
    [
        'look' => 'stats', 'href' => 'pages/stats.php', 'private' => true, 'show' => $access['admin'],
        'name' => ['it' => 'Statistiche', 'en' => 'Statistics'],
        'line' => ['it' => 'Visite al sito e pagine più viste.', 'en' => 'Site visits and most viewed pages.'],
    ],
];
// Good first games, in the main window.
$PICKS = ['spia', 'lupus', 'nonhomai', 'dadi', 'navale', 'bomba', 'mimo', 'undercover', 'obbligo', 'quizlive', 'nomi', 'cucu', 'codenames', 'storia', 'poker', 'indovina', 'preferiresti', 'bandiere'];
$GAMES = array_column(array_map(fn($g) => ['id' => pathinfo($g['href'], PATHINFO_FILENAME)] + $g, require __DIR__ . '/includes/giochi-elenco.php'), null, 'id');
$icon = fn(string $id) => substr($GAMES[$id]['icon'], 3) . '?v=2';   // the list is written for pages/: '../assets/...'
$TODAY = [
    'parola'  => ['it' => 'Cinque lettere, sei tentativi', 'en' => 'Five letters, six tries (in Italian)'],
    'sudoku'  => ['it' => 'Tre schemi, uguali per tutti', 'en' => 'Three puzzles, the same for everybody'],
    'dungeon' => ['it' => 'La sfida del giorno', 'en' => 'The daily challenge'],
];
try { $news = newsLatest(getDbConnection(), 3); } catch (Throwable $e) { $news = []; }
$title = $lang === 'it' ? 'Talvera (vector-box) — giochi, appunti di classe e un desktop cyberpunk' : 'Talvera (vector-box) — games, class notes and a cyberpunk desktop';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= htmlspecialchars($title) ?></title>
    <?= socialMeta('Talvera (vector-box)', tt('Talvera (vector-box): games, shared class notes and a cyberpunk desktop in your browser: terminal, chat, party games for your phone and games to play alone.', 'Talvera (vector-box): giochi, appunti di classe condivisi e un desktop cyberpunk nel browser: terminale, chat, giochi da festa per il telefono e giochi da soli.'), '/', '/assets/og/vector-box.png', ['@type' => 'WebSite', 'name' => 'Talvera', 'alternateName' => ['vector-box', 'talvera.site'], 'url' => siteUrl() . '/', 'inLanguage' => $lang]) ?>
    <link rel="icon" href="assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <?= deskHead('') ?>
    <link rel="stylesheet" href="css/giochi.css?v=<?= filemtime(__DIR__ . '/css/giochi.css') ?>">
    <script src="js/csrf.js?v=<?= filemtime(__DIR__ . '/js/csrf.js') ?>" defer></script>
    <script src="js/codice.js?v=<?= filemtime(__DIR__ . '/js/codice.js') ?>" defer></script>
</head>
<body>
    <?= deskBar('', $lang, '') ?>

    <main class="desk">
        <nav class="icons" aria-label="<?= $lang === 'it' ? 'Tutto il sito' : 'The whole site' ?>">
            <?php foreach ($CARDS as $c): if (isset($c['show']) && !$c['show']) continue; ?>
                <a class="mcard <?= $c['look'] ?>" href="<?= htmlspecialchars($c['href']) ?>" title="<?= $T($c['line']) ?>">
                    <span class="tile"><?= deskIcon($c['look']) ?></span>
                    <?php if (!empty($c['private'])): ?><span class="badge"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"/></svg><span class="sr"><?= $lang === 'it' ? 'Riservato' : 'Private' ?></span></span><?php endif; ?>
                    <span class="name"><?= $T($c['name']) ?></span>
                </a>
            <?php endforeach; ?>
        </nav>

        <section class="win main">
            <?= deskTitle($lang === 'it' ? 'Giochi' : 'Games') ?>
            <div class="in">
                <h1><?= $lang === 'it' ? 'Quanti siete?' : 'How many of you?' ?></h1>
                <p class="lead"><?= $lang === 'it' ? 'Giochi gratis, dal browser, senza account.' : 'Free games, in the browser, no account.' ?></p>
                <div class="row">
                    <div class="ways">
                        <a class="btn" href="pages/giochi.php?g=friends"><?= $lang === 'it' ? 'Siamo in gruppo' : 'We are a group' ?></a>
                        <a class="btn quiet" href="pages/giochi.php?g=solo"><?= $lang === 'it' ? 'Gioco da solo' : 'I play alone' ?></a>
                    </div>
                    <?= deskCode('', $lang) ?>
                </div>
                <ul class="files">
                    <?php foreach ($PICKS as $id): ?>
                    <li><a href="pages/<?= $GAMES[$id]['href'] ?>"><img src="<?= $icon($id) ?>" alt="" width="88" height="88"><span><?= $T($GAMES[$id]['name']) ?></span></a></li>
                    <?php endforeach; ?>
                </ul>
                <p class="more"><a href="pages/giochi.php"><?= $lang === 'it' ? 'Tutti i giochi, dalla A alla Z' : 'All the games, A to Z' ?></a></p>
            </div>
        </section>

        <div class="side">
            <section class="win today">
                <?= deskTitle($lang === 'it' ? 'Oggi' : 'Today') ?>
                <ul class="rows">
                    <?php foreach ($TODAY as $id => $line): ?>
                    <li><a href="pages/<?= $GAMES[$id]['href'] ?>"><img src="<?= $icon($id) ?>" alt="" width="48" height="48"><span><?= $T($GAMES[$id]['name']) ?><small><?= $T($line) ?></small></span></a></li>
                    <?php endforeach; ?>
                </ul>
            </section>
            <?php if ($news): ?>
            <section class="win">
                <?= deskTitle($lang === 'it' ? 'Novità' : 'News') ?>
                <ul class="rows">
                    <?php foreach ($news as $n): ?><li><a href="pages/novita.php"><?= $T($n) ?></a></li><?php endforeach; ?>
                </ul>
            </section>
            <?php endif; ?>
            <section class="win term">
                <?= deskTitle($lang === 'it' ? 'Terminale' : 'Terminal') ?>
                <a href="desktop.php">guest@vector-box:~$ help<br>chat, whois, snake, matrix…<br><b><?= $lang === 'it' ? 'Apri il sistema operativo' : 'Open the operating system' ?></b></a>
            </section>
        </div>

        <section class="win wide" aria-labelledby="about-h">
            <?= deskTitle($lang === 'it' ? 'leggimi.txt' : 'readme.txt') ?>
            <div class="in about-home">
            <h2 id="about-h"><?= $lang === 'it' ? 'Cos\'è Talvera' : 'What is Talvera' ?></h2>
            <p><?= $lang === 'it'
                ? 'Talvera (vector-box) è un sito fatto in casa da uno studente di informatica: gira su un vecchio portatile in Italia, è gratis e per giocare non serve un account. Dentro trovi:'
                : 'Talvera (vector-box) is a home-made site by a computer science student: it runs on an old laptop in Italy, it is free and you need no account to play. Inside you will find:' ?></p>
            <ul>
                <li><?= $lang === 'it'
                    ? '<strong>Giochi</strong>: giochi da festa per il telefono (Chi è la spia?, Lupus, Non ho mai…, Codenames e altri) e giochi da soli (Tetris, 2048, Snake, un dungeon), con regole spiegate e consigli.'
                    : '<strong>Games</strong>: party games for your phone (Who is the spy?, Werewolf, Never Have I Ever, Codenames and more) and games to play alone (Tetris, 2048, Snake, a dungeon), with rules and tips.' ?></li>
                <li><?= $lang === 'it'
                    ? '<strong>Wikisprint</strong>: una gara dentro la Wikipedia del sito, da una voce qualsiasi fino a un evento storico seguendo solo i link, anche in multigiocatore.'
                    : '<strong>Wikisprint</strong>: a race inside the site\'s Wikipedia, from any article to a historical event following links only, with a multiplayer mode.' ?></li>
                <li><?= $lang === 'it'
                    ? '<strong>Wikipedia offline</strong>: una copia completa della Wikipedia in italiano ospitata qui, senza pubblicità e senza tracciamento.'
                    : '<strong>Offline Wikipedia</strong>: a full copy of the Italian Wikipedia hosted here, with no ads and no tracking.' ?></li>
                <li><?= $lang === 'it'
                    ? '<strong>Strumenti</strong>: utilità per chi studia o lavora con i computer: codifiche, JWT, regex, cron, subnetting, controllo di dominio, generatore di password e altro.'
                    : '<strong>Tools</strong>: utilities for people who study or work with computers: encoders, JWT, regex, cron, subnetting, domain check, a password generator and more.' ?></li>
                <li><?= $lang === 'it'
                    ? '<strong>Appunti di classe</strong>: gli appunti della classe, condivisi e ricercabili, con ripasso e quiz generati dal materiale.'
                    : '<strong>Class notes</strong>: the class notes, shared and searchable, with review and quizzes built from the material.' ?></li>
                <li><?= $lang === 'it'
                    ? '<strong>Sistema operativo cyberpunk</strong>: un finto sistema operativo nel browser con terminale, chat e finestre da spostare, più il dizionario dei dialetti e la mail temporanea.'
                    : '<strong>Cyberpunk operating system</strong>: a pretend operating system in your browser with a terminal, chat and movable windows, plus the dialect dictionary and temporary mail.' ?></li>
            <?php if (!ARTICLES_DRAFT): ?>
                <li><?= $lang === 'it'
                    ? '<strong>Articoli</strong>: guide scritte da me su come gira il sito, la Wikipedia offline, i giochi da festa, gli strumenti e gli appunti di classe.'
                    : '<strong>Articles</strong>: guides I wrote on how the site runs, the offline Wikipedia, party games, the tools and class notes.' ?> <a href="pages/articoli.php"><?= $lang === 'it' ? 'Leggi' : 'Read' ?></a></li>
<?php endif; ?>
</ul>
            <p><a href="pages/come-funziona.php"><?= $lang === 'it' ? 'Nuovo qui? Scopri come funziona' : 'New here? See how it works' ?></a></p>
            <a class="support" href="pages/ads.php">
                <span class="heart" aria-hidden="true">&#9829;</span>
                <span><span class="name"><?= $lang === 'it' ? 'Supporta vector-box' : 'Support vector-box' ?></span>
                <?= $lang === 'it' ? 'È gratis e resta così. Scopri cosa lo tiene acceso e come dargli una mano.' : 'It is free and stays that way. See what keeps it running and how to give it a hand.' ?></span>
            </a>
            </div>
        </section>
    </main>

    <footer class="foot">
        <a href="pages/privacy.php">Privacy</a>
        <?= termsLink('pages/', $lang) ?>
        <a href="pages/come-funziona.php"><?= $lang === 'it' ? 'Come funziona' : 'How it works' ?></a>
        <a href="pages/chi-siamo.php"><?= $lang === 'it' ? 'Chi siamo' : 'About' ?></a>
        <a href="pages/contatti.php"><?= $lang === 'it' ? 'Contatti' : 'Contact' ?></a>
        <a href="pages/sicurezza.php"><?= $lang === 'it' ? 'Sicurezza' : 'Security' ?></a>
        <a href="pages/cofano.php"><?= $lang === 'it' ? 'Sotto il cofano' : 'Under the hood' ?></a>
        <?= articlesLinks('pages/', $lang) ?>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener"><?= $lang === 'it' ? 'Codice sorgente' : 'Source code' ?></a>
    </footer>
</body>
</html>
