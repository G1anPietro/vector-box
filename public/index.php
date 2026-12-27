<?php
// public/index.php — the desk people land on: "what do you want to do?", four doors of the same size (study, play, tools, Wikipedia) and the other places as icons.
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
require_once __DIR__ . '/api/domande_lib.php';

initSession();

$lang = pageLang();
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);
$isLoggedIn = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$who = $isLoggedIn ? (string)$_SESSION['username'] : '';
$access = homeAccess();   // private cards (book reader, statistics) only for those allowed; the pages check again

// The icons under the doors. look: its icon (DESK_ICONS in includes/scrivania.php) and its colour (.mcard in css/giochi.css); line: shown on hover.
$CARDS = [
    [
        'look' => 'books', 'href' => 'pages/reader.php', 'private' => true, 'show' => $access['books'],
        'name' => ['it' => 'Lettore di libri', 'en' => 'Book reader'],
        'line' => ['it' => 'La biblioteca privata: leggi i libri e riprendi da dove eri rimasto.',
                   'en' => 'The private library: read the books and pick up where you left off.'],
    ],
    [
        'look' => 'dialect', 'href' => 'pages/chat.php',
        'name' => ['it' => 'Chat', 'en' => 'Chat'],
        'line' => ['it' => 'Stanze pubbliche, messaggi privati e gruppi.', 'en' => 'Public rooms, private messages and groups.'],
    ],
    [
        'look' => 'words', 'href' => 'pages/dialetti.php',
        'name' => ['it' => 'Dizionario dei dialetti', 'en' => 'Dialect dictionary'],
        'line' => ['it' => 'Parole e modi di dire dei dialetti, con l\'audio.', 'en' => 'Words and sayings of the dialects, with audio.'],
    ],
    [
        'look' => 'os', 'href' => 'desktop.php',
        'name' => ['it' => 'Sistema operativo', 'en' => 'Operating system'],
        'line' => ['it' => 'Un piccolo sistema operativo: terminale, chat e finestre da spostare.',
                   'en' => 'A small operating system: terminal, chat and windows you can move.'],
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
        'name' => ['it' => 'Il progetto', 'en' => 'The project (in Italian)'],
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
// The four doors. go: the button and the other ways in; the first one is also where a click anywhere on the door goes.
$DOORS = [
    [
        'look' => 'notes', 'name' => ['it' => 'Studiare', 'en' => 'Study'],
        'line' => ['it' => 'Gli appunti di tutta la classe in un posto solo, con riassunti, quiz e le date delle verifiche.',
                   'en' => 'The notes of the whole class in one place, with summaries, quizzes and the dates of the tests.'],
        'go' => [['pages/appunti.php', ['it' => 'Appunti di classe', 'en' => 'Class notes']], ['pages/appunti-guida.php', ['it' => 'Come funzionano', 'en' => 'How they work']]],
    ],
    [
        'look' => 'games', 'name' => ['it' => 'Giocare', 'en' => 'Play'],
        'line' => ['it' => 'Da soli o in gruppo con i telefoni. Gratis e senza account.', 'en' => 'Alone, or in a group with your phones. Free, no account.'],
        'go' => [['pages/giochi.php', ['it' => 'Tutti i giochi', 'en' => 'All the games']], ['pages/giochi.php?g=friends', ['it' => 'In gruppo', 'en' => 'In a group']], ['pages/giochi.php?g=solo', ['it' => 'Da solo', 'en' => 'Alone']]],
    ],
    [
        'look' => 'toolbox', 'name' => ['it' => 'Usare uno strumento', 'en' => 'Use a tool'],
        'line' => ['it' => 'Piccoli attrezzi che funzionano nel browser, per la scuola, il lavoro e i server.', 'en' => 'Small tools that run in your browser, for school, work and servers.'],
        'go' => [['pages/strumenti.php', ['it' => 'Tutti gli strumenti', 'en' => 'All the tools']]],
    ],
    [
        'look' => 'wiki', 'name' => ['it' => 'Cercare su Wikipedia', 'en' => 'Search Wikipedia'],
        'line' => ['it' => 'Tutta Wikipedia in italiano, senza pubblicità.', 'en' => 'The whole Italian Wikipedia, with no ads.'],
        'go' => [['pages/wikipedia.php', ['it' => 'Apri Wikipedia', 'en' => 'Open Wikipedia']]],
    ],
];
$PICKS = ['spia', 'lupus', 'dadi', 'navale', 'tetris'];
$GAMES = array_column(array_map(fn($g) => ['id' => pathinfo($g['href'], PATHINFO_FILENAME)] + $g, require __DIR__ . '/includes/giochi-elenco.php'), null, 'id');
$TOOLS = ['password' => ['it' => 'Password', 'en' => 'Passwords'], 'qr' => ['it' => 'Codici QR', 'en' => 'QR codes'], 'unita' => ['it' => 'Unità di misura', 'en' => 'Units'],
    'colori' => ['it' => 'Colori', 'en' => 'Colours'], 'diff' => ['it' => 'Confronta testi', 'en' => 'Compare texts'], 'comandi' => ['it' => 'Comandi Linux', 'en' => 'Linux commands']];
$WEEK = $lang === 'it' ? ['Italiano', 'Fisica', 'Storia', 'Inglese', 'Informatica', 'Matematica'] : ['Italian', 'Physics', 'History', 'English', 'Computing', 'Maths'];
$question = questionOfDay(questionCards(), (new DateTime('now', new DateTimeZone('Europe/Rome')))->format('Y-m-d'));
try { $news = newsLatest(getDbConnection(), 3); } catch (Throwable $e) { $news = []; }
$title = $lang === 'it' ? 'Talvera (vector-box) — appunti di classe, giochi, strumenti e Wikipedia offline' : 'Talvera (vector-box) — class notes, games, tools and offline Wikipedia';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= htmlspecialchars($title) ?></title>
    <?= socialMeta('Talvera (vector-box)', tt('Talvera (vector-box): shared class notes, games to play alone or in a group, small tools, an offline Wikipedia and a small operating system with a chat, free in your browser.', 'Talvera (vector-box): appunti di classe condivisi, giochi da soli o in gruppo, piccoli strumenti, Wikipedia offline e un piccolo sistema operativo con la chat, gratis nel browser.'), '/', '/assets/og/vector-box.png', ['@type' => 'WebSite', 'name' => 'Talvera', 'alternateName' => ['vector-box', 'talvera.site'], 'url' => siteUrl() . '/', 'inLanguage' => $lang]) ?>
    <link rel="icon" href="assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <?= deskHead('') ?>
    <link rel="stylesheet" href="css/giochi.css?v=<?= filemtime(__DIR__ . '/css/giochi.css') ?>">
    <script src="js/csrf.js?v=<?= filemtime(__DIR__ . '/js/csrf.js') ?>" defer></script>
    <script src="js/codice.js?v=<?= filemtime(__DIR__ . '/js/codice.js') ?>" defer></script>
</head>
<body>
    <?= deskBar('', $lang, '') ?>

    <main class="desk">
        <div class="hello">
            <h1><?= $lang === 'it' ? 'Cosa vuoi fare?' : 'What do you want to do?' ?></h1>
        </div>

        <div class="doors">
            <?php foreach ($DOORS as $d): ?>
            <section class="win door <?= $d['look'] ?>">
                <div class="in">
                    <h2><span class="tile"><?= deskIcon($d['look']) ?></span><a href="<?= $d['go'][0][0] ?>"><?= $T($d['name']) ?></a></h2>
                    <p class="lead"><?= $T($d['line']) ?></p>
                    <div class="taste">
                        <?php if ($d['look'] === 'notes'): ?>
                        <div class="week" aria-hidden="true"><?php foreach ($WEEK as $i => $w): ?><span style="--h: <?= [280, 10, 90, 42, 155, 190][$i] ?>"><?= $w ?></span><?php endforeach; ?></div>
                        <?php elseif ($d['look'] === 'games'): ?>
                        <div class="pics"><?php foreach ($PICKS as $id): ?><a href="pages/<?= $GAMES[$id]['href'] ?>" title="<?= $T($GAMES[$id]['name']) ?>"><img src="<?= substr($GAMES[$id]['icon'], 3) ?>?v=2" alt="<?= $T($GAMES[$id]['name']) ?>" width="64" height="64"></a><?php endforeach; ?></div>
                        <?= deskCode('', $lang) ?>
                        <?php elseif ($d['look'] === 'toolbox'): ?>
                        <div class="chips"><?php foreach ($TOOLS as $id => $n): ?><a href="pages/strumenti.php?tool=<?= $id ?>"><?= $T($n) ?></a><?php endforeach; ?></div>
                        <?php else: ?>
                        <form class="look" action="pages/wikipedia.php" role="search"><label class="sr" for="wq"><?= $lang === 'it' ? 'Cerca in Wikipedia' : 'Search Wikipedia' ?></label>
                            <input class="field" id="wq" name="q" type="search" required maxlength="200" autocomplete="off" placeholder="<?= $lang === 'it' ? 'Cerca in Wikipedia…' : 'Search Wikipedia…' ?>"><button class="btn red" type="submit"><?= $lang === 'it' ? 'Cerca' : 'Search' ?></button></form>
                        <?php endif; ?>
                    </div>
                    <p class="go"><?php foreach ($d['go'] as $i => [$href, $name]): ?><a class="btn<?= $i ? ' quiet' : '' ?>" href="<?= $href ?>"><?= $T($name) ?></a><?php endforeach; ?></p>
                </div>
            </section>
            <?php endforeach; ?>
        </div>

        <section class="win wide getapp"><div class="in">
            <div><h2>Chat</h2>
            <p class="lead"><?= tt('Public rooms, private messages and groups with your friends.', 'Stanze pubbliche, messaggi privati e gruppi con i tuoi amici.') ?></p></div>
            <a class="btn" href="pages/chat.php"><?= tt('Open the chat', 'Apri la chat') ?></a>
        </div></section>

        <?php if ($question): ?>
        <a class="win wide today" href="pages/domande.html?c=<?= urlencode($question['id']) ?>"><span class="lead"><?= tt('Question of the day', 'Domanda del giorno') ?></span> <b translate="no"><?= htmlspecialchars($question['q'][uiLang()] ?? $question['q']['en']) ?></b></a>
        <?php endif; ?>

        <?php if (is_file(__DIR__ . '/assets/app/talvera.apk') && !str_contains((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), ' TalveraApp/')): ?>
        <section class="win wide getapp"><div class="in">
            <img src="assets/app/icon.png" alt="" width="56" height="56" loading="lazy">
            <div><h2><?= tt('Talvera on your Android phone', 'Talvera sul tuo telefono Android') ?></h2>
            <p class="lead"><?= tt('The games also without internet, and the notifications.', 'I giochi anche senza internet, e le notifiche.') ?></p></div>
            <a class="btn" href="pages/app.php"><?= tt('Download the app', 'Scarica l’app') ?></a>
        </div></section>
        <?php endif; ?>

        <section class="win wide getapp"><div class="in">
            <div><h2><?= tt('What is missing?', 'Cosa manca?') ?></h2>
            <p class="lead"><?= tt('A game, a tool, something to fix: tell me, no account needed.', 'Un gioco, uno strumento, qualcosa da sistemare: dimmelo, anche senza account.') ?></p></div>
            <a class="btn" href="pages/idee.php"><?= tt('Write a suggestion', 'Scrivi un suggerimento') ?></a>
        </div></section>

        <section class="win wide">
        <?= deskTitle($lang === 'it' ? 'Il resto del sito' : 'The rest of the site') ?>
        <nav class="icons" aria-label="<?= $lang === 'it' ? 'Il resto del sito' : 'The rest of the site' ?>">
            <?php foreach ($CARDS as $c): if (isset($c['show']) && !$c['show']) continue; ?>
                <a class="mcard <?= $c['look'] ?>" href="<?= htmlspecialchars($c['href']) ?>" title="<?= $T($c['line']) ?>">
                    <span class="tile"><?= deskIcon($c['look']) ?></span>
                    <?php if (!empty($c['private'])): ?><span class="badge"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"/></svg><span class="sr"><?= $lang === 'it' ? 'Riservato' : 'Private' ?></span></span><?php endif; ?>
                    <span class="name"><?= $T($c['name']) ?></span>
                </a>
            <?php endforeach; ?>
        </nav>
        </section>

        <?php if ($news): ?>
        <section class="win wide">
            <?= deskTitle($lang === 'it' ? 'Novità' : 'News') ?>
            <ul class="rows">
                <?php foreach ($news as $n): ?><li><a href="pages/novita.php"><?= $T($n) ?></a></li><?php endforeach; ?>
            </ul>
        </section>
        <?php endif; ?>

        <section class="win wide" aria-labelledby="about-h">
            <?= deskTitle($lang === 'it' ? 'leggimi.txt' : 'readme.txt') ?>
            <div class="in about-home">
            <h2 id="about-h"><?= $lang === 'it' ? 'Cos\'è Talvera' : 'What is Talvera' ?></h2>
            <p><?= $lang === 'it'
                ? 'Talvera (vector-box) è un sito fatto in casa da uno studente di informatica, su un vecchio portatile in Italia.'
                : 'Talvera (vector-box) is a home-made site by a computer science student, on an old laptop in Italy.' ?></p>
            <details>
            <summary><?= $lang === 'it' ? 'Cosa c\'è dentro' : 'What is inside' ?></summary>
            <ul>
                <li><?= $lang === 'it'
                    ? '<strong>Appunti di classe</strong>: gli appunti della classe, condivisi e ricercabili, con ripasso e quiz generati dal materiale.'
                    : '<strong>Class notes</strong>: the class notes, shared and searchable, with review and quizzes built from the material.' ?></li>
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
                    ? '<strong>Sistema operativo cyberpunk</strong>: un finto sistema operativo nel browser con terminale, chat e finestre da spostare, più il dizionario dei dialetti e la mail temporanea.'
                    : '<strong>Cyberpunk operating system</strong>: a pretend operating system in your browser with a terminal, chat and movable windows, plus the dialect dictionary and temporary mail.' ?></li>
            <?php if (!ARTICLES_DRAFT): ?>
                <li><?= $lang === 'it'
                    ? '<strong>Articoli</strong>: guide scritte da me su come gira il sito, la Wikipedia offline, i giochi da festa, gli strumenti e gli appunti di classe.'
                    : '<strong>Articles</strong>: guides I wrote on how the site runs, the offline Wikipedia, party games, the tools and class notes.' ?> <a href="pages/articoli.php"><?= $lang === 'it' ? 'Leggi' : 'Read' ?></a></li>
<?php endif; ?>
            </ul>
            <p><a href="pages/come-funziona.php"><?= $lang === 'it' ? 'Nuovo qui? Scopri come funziona' : 'New here? See how it works' ?></a></p>
            </details>
            <a class="support" href="pages/ads.php">
                <span class="heart" aria-hidden="true">&#9829;</span>
                <span><span class="name"><?= $lang === 'it' ? 'Supporta vector-box' : 'Support vector-box' ?></span>
                <?= $lang === 'it' ? 'È gratis e resta così.' : 'It is free and stays that way.' ?></span>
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
        <a href="pages/stato.php"><?= $lang === 'it' ? 'Stato del sito' : 'Site status' ?></a>
        <?= articlesLinks('pages/', $lang) ?>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener"><?= $lang === 'it' ? 'Codice sorgente' : 'Source code' ?></a>
    </footer>
</body>
</html>
