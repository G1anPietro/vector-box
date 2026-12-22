<?php
// public/index.php — the menu people land on: games, class notes, account, the project and the desktop (desktop.php).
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

initSession();

$lang = pageLang();
$other = $lang === 'it' ? 'en' : 'it';
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);
$isLoggedIn = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$who = $isLoggedIn ? (string)$_SESSION['username'] : '';
$access = homeAccess();   // private cards (book reader, statistics) only for those allowed; the pages check again

// To add a card, add an entry here. look: CSS class of the card; glyph: a short symbol shown big.
$CARDS = [
    [
        'look' => 'games', 'href' => 'pages/giochi.php', 'glyph' => '▶',
        'name' => ['it' => 'Giochi', 'en' => 'Games'],
        'line' => ['it' => 'Giochi da festa per il telefono e giochi da soli, gratis e senza account.',
                   'en' => 'Party games for your phone and games to play alone, free and with no account.'],
    ],
    [
        'look' => 'books', 'href' => 'pages/reader.php', 'glyph' => '▤', 'private' => true, 'show' => $access['books'],
        'name' => ['it' => 'Lettore di libri', 'en' => 'Book reader'],
        'line' => ['it' => 'La biblioteca privata: leggi i libri e riprendi da dove eri rimasto.',
                   'en' => 'The private library: read the books and pick up where you left off.'],
    ],
    [
        'look' => 'notes', 'href' => 'pages/appunti.php', 'glyph' => '✎',
        'name' => ['it' => 'Appunti di classe', 'en' => 'Class notes'],
        'line' => ['it' => 'Gli appunti della classe, condivisi: cerca, ripassa e fai i quiz.',
                   'en' => 'The class notes, shared: search, review and take quizzes.'],
    ],
    [
        'look' => 'wiki', 'href' => 'pages/wikipedia.php', 'glyph' => 'W',
        'name' => ['it' => 'Wikipedia offline', 'en' => 'Offline Wikipedia'],
        'line' => ['it' => 'Una copia di Wikipedia in italiano su questo server: cerca e leggi, senza pubblicità.',
                   'en' => 'A copy of the Italian Wikipedia on this server: search and read, no ads.'],
    ],
    [
        'look' => 'toolbox', 'href' => 'pages/strumenti.php', 'glyph' => '⚙',
        'name' => ['it' => 'Strumenti', 'en' => 'Tools'],
        'line' => ['it' => 'Codifiche, spiegatore di cron, configurazioni Nginx, controllo di dominio e comandi Linux per problema.',
                   'en' => 'Encoder, cron explainer, Nginx configs, domain check and Linux commands by problem.'],
    ],
    [
        'look' => 'dialect', 'href' => 'pages/dialetti.php', 'glyph' => '♪',
        'name' => ['it' => 'Dizionario dei dialetti', 'en' => 'Dialect dictionary'],
        'line' => ['it' => 'Parole e modi di dire dei dialetti, mandati da chi li parla, con l\'audio.',
                   'en' => 'Words and sayings in the dialects, sent by the people who speak them, with audio.'],
    ],
    [
        'look' => 'os', 'href' => 'desktop.php', 'glyph' => '>_',
        'name' => ['it' => 'Sistema operativo', 'en' => 'Operating system'],
        'line' => ['it' => 'Il desktop cyberpunk: terminale, chat e finestre da spostare.',
                   'en' => 'The cyberpunk desktop: terminal, chat and windows you can move.'],
    ],
    [
        'look' => 'account', 'href' => $isLoggedIn ? 'pages/account.php' : 'pages/login.php', 'glyph' => '◉',
        'name' => ['it' => 'Account', 'en' => 'Account'],
        'line' => $isLoggedIn
            ? ['it' => 'Connesso come ' . $who . ': impostazioni, dispositivi e dati.', 'en' => 'Signed in as ' . $who . ': settings, devices and data.']
            : ['it' => 'Accedi o registrati per salvare le tue cose.', 'en' => 'Sign in or register to keep your things.'],
    ],
    [
        'look' => 'news', 'href' => 'pages/novita.php', 'glyph' => '✦',
        'name' => ['it' => 'Novità', 'en' => 'News'],
        'line' => ['it' => 'Cosa c\'è di nuovo, cosa stiamo costruendo e le idee in arrivo.',
                   'en' => 'What is new, what we are building and the ideas on the way.'],
    ],
    [
        'look' => 'project', 'href' => 'pages/progetto.php', 'glyph' => '◇',
        'name' => ['it' => 'Il progetto', 'en' => 'The project'],
        'line' => ['it' => 'Cos\'è vector-box, come è fatto e a che punto siamo.',
                   'en' => 'What vector-box is, how it is built and where we are.'],
    ],
    [
        'look' => 'tempmail', 'href' => 'pages/tempmail.php', 'glyph' => '⏳',
        'name' => ['it' => 'Mail temporanea', 'en' => 'Temporary mail'],
        'line' => ['it' => 'Un indirizzo e-mail usa e getta, per un\'ora, senza account.',
                   'en' => 'A throwaway e-mail address for one hour, no account needed.'],
    ],
    [
        'look' => 'mail', 'href' => 'pages/mail.php', 'glyph' => '✉', 'private' => true, 'show' => $access['mail'],
        'name' => ['it' => 'Posta', 'en' => 'Mail'],
        'line' => ['it' => 'La tua casella e-mail @talvera.site: leggi, scrivi e rispondi. Solo per chi è stato abilitato.',
                   'en' => 'Your @talvera.site mailbox: read, write and reply. Only for people who were allowed in.'],
    ],
    [
        'look' => 'hunter', 'href' => 'pages/hunter.php', 'glyph' => '⌖', 'private' => true, 'show' => $access['hunter'],
        'name' => ['it' => 'Hunter', 'en' => 'Hunter'],
        'line' => ['it' => 'Schede, mini PC, laptop e componenti usati a buon prezzo, trovati in automatico.',
                   'en' => 'Cheap used boards, mini PCs, laptops and parts, found automatically.'],
    ],
    [
        'look' => 'stats', 'href' => 'pages/stats.php', 'glyph' => '▥', 'private' => true, 'show' => $access['admin'],
        'name' => ['it' => 'Statistiche', 'en' => 'Statistics'],
        'line' => ['it' => 'Visite al sito e pagine più viste.', 'en' => 'Site visits and most viewed pages.'],
    ],
];
$title = $lang === 'it' ? 'Talvera (vector-box) — giochi, appunti di classe e un desktop cyberpunk' : 'Talvera (vector-box) — games, class notes and a cyberpunk desktop';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= htmlspecialchars($title) ?></title>
    <?= socialMeta('Talvera (vector-box)', tt('Talvera (vector-box): games, shared class notes and a cyberpunk desktop in your browser: terminal, chat, party games for your phone and games to play alone.', 'Talvera (vector-box): giochi, appunti di classe condivisi e un desktop cyberpunk nel browser: terminale, chat, giochi da festa per il telefono e giochi da soli.'), '/', '/assets/og/vector-box.png', ['@type' => 'WebSite', 'name' => 'Talvera', 'alternateName' => ['vector-box', 'talvera.site'], 'url' => siteUrl() . '/', 'inLanguage' => $lang]) ?>
    <link rel="icon" href="assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <link rel="stylesheet" href="css/giochi.css?v=5">
    <link rel="stylesheet" href="css/menu.css?v=<?= filemtime(__DIR__ . '/css/menu.css') ?>">
</head>
<body class="shelf-page menu-page">
    <header class="top">
        <a class="home" href="index.php">Talvera · vector-box</a>
        <a class="lang" href="?lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
    </header>

    <main class="wrap">
        <h1>Talvera · vector-box</h1>
        <p class="lead"><?= $lang === 'it'
            ? 'Giochi, appunti di classe e un desktop cyberpunk nel browser. Scegli dove andare.'
            : 'Games, class notes and a cyberpunk desktop in your browser. Pick where to go.' ?></p>
        <p class="howto"><a href="pages/come-funziona.php"><?= $lang === 'it' ? 'Nuovo qui? Scopri come funziona →' : 'New here? See how it works →' ?></a></p>

        <nav class="menu-cards" aria-label="<?= $lang === 'it' ? 'Menu principale' : 'Main menu' ?>">
            <?php foreach ($CARDS as $c): if (isset($c['show']) && !$c['show']) continue; ?>
                <a class="mcard <?= $c['look'] ?>" href="<?= htmlspecialchars($c['href']) ?>">
                    <?php if (!empty($c['private'])): ?><span class="badge"><?= $lang === 'it' ? 'Riservato' : 'Private' ?></span><?php endif; ?>
                    <span class="glyph" aria-hidden="true"><?= $c['glyph'] ?></span>
                    <span class="name"><?= $T($c['name']) ?></span>
                    <span class="line"><?= $T($c['line']) ?></span>
                </a>
            <?php endforeach; ?>
        </nav>

        <a class="support" href="pages/ads.php">
            <span class="heart" aria-hidden="true">&#9829;</span>
            <span class="txt">
                <span class="name"><?= $lang === 'it' ? 'Supporta vector-box' : 'Support vector-box' ?></span>
                <span class="line"><?= $lang === 'it' ? 'È gratis e resta così. Scopri cosa lo tiene acceso e come dargli una mano.' : 'It is free and stays that way. See what keeps it running and how to give it a hand.' ?></span>
            </span>
            <span class="go" aria-hidden="true">&rarr;</span>
        </a>

        <section class="about-home" aria-labelledby="about-h">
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
                    ? '<strong>Desktop cyberpunk</strong>: un finto sistema operativo nel browser con terminale, chat e finestre da spostare, più il dizionario dei dialetti e la mail temporanea.'
                    : '<strong>Cyberpunk desktop</strong>: a pretend operating system in your browser with a terminal, chat and movable windows, plus the dialect dictionary and temporary mail.' ?></li>
            <?php if (!ARTICLES_DRAFT): ?>
                <li><?= $lang === 'it'
                    ? '<strong>Articoli</strong>: guide scritte da me su come gira il sito, la Wikipedia offline, i giochi da festa, gli strumenti e gli appunti di classe.'
                    : '<strong>Articles</strong>: guides I wrote on how the site runs, the offline Wikipedia, party games, the tools and class notes.' ?> <a href="pages/articoli.php"><?= $lang === 'it' ? 'Leggi' : 'Read' ?></a></li>
<?php endif; ?>
</ul>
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
