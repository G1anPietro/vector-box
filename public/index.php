<?php
// public/index.php — the desk people land on: the games, the rest of the site as icons, the sentence of the day to say in your dialect (only in Italian),
// the question of the day, then the class notes and what is new.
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
require_once __DIR__ . '/api/dialetti_lib.php';

initSession();

$lang = pageLang();
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);
$isLoggedIn = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$who = $isLoggedIn ? (string)$_SESSION['username'] : '';
$access = homeAccess();   // private cards (book reader, statistics) only for those allowed; the pages check again

// The icons under the games. look: its icon (DESK_ICONS in includes/scrivania.php) and its colour (.mcard in css/giochi.css); line: shown on hover.
$CARDS = [
    [
        'look' => 'family', 'href' => 'pages/famiglia.php', 'private' => true, 'show' => $access['admin'],
        'name' => ['it' => 'Famiglia', 'en' => 'Family'],
        'line' => ['it' => 'Macchine di casa, download e avvisi.', 'en' => 'Machines of the house, downloads and alerts.'],
    ],
    [
        'look' => 'books', 'href' => 'pages/reader.php', 'private' => true, 'show' => $access['books'],
        'name' => ['it' => 'Lettore di libri', 'en' => 'Book reader'],
        'line' => ['it' => 'La biblioteca privata: leggi i libri e riprendi da dove eri rimasto.',
                   'en' => 'The private library: read the books and pick up where you left off.'],
    ],
    [
        'look' => 'toolbox', 'href' => 'pages/strumenti.php',
        'name' => ['it' => 'Strumenti', 'en' => 'Tools'],
        'line' => ['it' => 'Piccoli attrezzi che funzionano nel browser, per la scuola, il lavoro e i server.', 'en' => 'Small tools that run in your browser, for school, work and servers.'],
    ],
    [
        'look' => 'wiki', 'href' => 'pages/wikipedia.php',
        'name' => ['it' => 'Wikipedia', 'en' => 'Wikipedia'],
        'line' => ['it' => 'Tutta Wikipedia in italiano, senza pubblicità.', 'en' => 'The whole Italian Wikipedia, with no ads.'],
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
        'name' => ['it' => 'Amministrazione', 'en' => 'Administration'],
        'line' => ['it' => 'Avvisi, macchine di casa, utenti e statistiche.', 'en' => 'Alerts, machines of the house, users and statistics.'],
    ],
];
$PICKS = ['spia', 'vergogna', 'lupus', 'scacchiera', 'tetris', 'dadi', 'navale', 'bandiere', 'solitario', 'cucu'];   // a phone shows the first five
$GAMES = array_column(array_map(fn($g) => ['id' => pathinfo($g['href'], PATHINFO_FILENAME)] + $g, require __DIR__ . '/includes/giochi-elenco.php'), null, 'id');
$WEEK = $lang === 'it' ? ['Italiano', 'Fisica', 'Storia', 'Inglese', 'Informatica', 'Matematica'] : ['Italian', 'Physics', 'History', 'English', 'Computing', 'Maths'];
$day = (new DateTime('now', new DateTimeZone('Europe/Rome')))->format('Y-m-d');
$question = questionOfDay(questionCards(), $day);
$questionBox = !$question ? '' : '<a class="win wide today" href="pages/domande.html?c=' . urlencode($question['id']) . '"><span class="lead">' . tt('Question of the day', 'Domanda del giorno') . '</span> <b translate="no">' . htmlspecialchars($question['q'][uiLang()] ?? $question['q']['en']) . '</b></a>';
try { $dialect = $lang === 'it' ? dialectToday(getDbConnection(), $day) : null; } catch (Throwable $e) { $dialect = null; }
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
    <?php if ($dialect): ?><script src="js/dialetto-oggi.js?v=<?= filemtime(__DIR__ . '/js/dialetto-oggi.js') ?>" defer></script><?php endif; ?>
    <script src="js/codice.js?v=<?= filemtime(__DIR__ . '/js/codice.js') ?>" defer></script>
</head>
<body>
    <?= deskBar('', $lang, '') ?>

    <main class="desk">
        <h1 class="sr">Talvera (vector-box)</h1>

        <section class="win door games">
            <div class="in">
                <h2><span class="tile"><?= deskIcon('games') ?></span><a href="pages/giochi.php"><?= $lang === 'it' ? 'Giocare' : 'Play' ?></a></h2>
                <p class="lead"><?= tt('Alone, or in a group with your phones. Free, no account.', 'Da soli o in gruppo con i telefoni. Gratis e senza account.') ?></p>
                <div class="taste">
                    <div class="pics"><?php foreach ($PICKS as $id): ?><a href="pages/<?= $GAMES[$id]['href'] ?>" title="<?= $T($GAMES[$id]['name']) ?>"><img src="<?= substr($GAMES[$id]['icon'], 3) ?>?v=2" alt="<?= $T($GAMES[$id]['name']) ?>" width="64" height="64"></a><?php endforeach; ?></div>
                    <?= deskCode('', $lang) ?>
                </div>
                <p class="go"><a class="btn" href="pages/giochi.php"><?= tt('All the games', 'Tutti i giochi') ?></a><a class="btn quiet" href="pages/giochi.php?g=friends"><?= tt('In a group', 'In gruppo') ?></a><a class="btn quiet" href="pages/giochi.php?g=solo"><?= tt('Alone', 'Da solo') ?></a></p>
            </div>
        </section>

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

        <?php if ($dialect): ?>
        <section class="win wide say" aria-labelledby="say-h"><div class="in">
            <h2 id="say-h">Come si dice da te?</h2>
            <p class="phrase">«<?= htmlspecialchars($dialect['phrase']) ?>»</p>
            <form id="say" data-phrase="<?= htmlspecialchars($dialect['phrase']) ?>">
                <label class="sr" for="say-d">Dialetto</label>
                <select class="field" id="say-d" required><option value="">Il tuo dialetto…</option><?php foreach (DIALECTS as $id => $d): ?><option value="<?= $id ?>"><?= htmlspecialchars($d['it']) ?></option><?php endforeach; ?></select>
                <label class="sr" for="say-t">Come lo dici</label>
                <input class="field" id="say-t" required maxlength="60" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Come lo dici">
                <button class="btn">Manda</button>
            </form>
            <p id="say-msg" role="status"></p>
            <?php if ($dialect['said']): ?><ul class="said"><?php foreach ($dialect['said'] as $w): ?><li><b><?= htmlspecialchars(DIALECTS[$w['dialect']]['it'] ?? $w['dialect']) ?></b> <?= htmlspecialchars($w['term']) ?></li><?php endforeach; ?></ul><?php endif; ?>
        </div></section>
        <?php endif; ?>
        <?= $questionBox ?>

        <section class="win door notes">
            <div class="in">
                <h2><span class="tile"><?= deskIcon('notes') ?></span><a href="pages/appunti.php"><?= $lang === 'it' ? 'Studiare' : 'Study' ?></a></h2>
                <p class="lead"><?= tt('The notes of the whole class in one place, with summaries, quizzes and the dates of the tests.', 'Gli appunti di tutta la classe in un posto solo, con riassunti, quiz e le date delle verifiche.') ?></p>
                <div class="taste"><div class="week" aria-hidden="true"><?php foreach ($WEEK as $i => $w): ?><span style="--h: <?= [280, 10, 90, 42, 155, 190][$i] ?>"><?= $w ?></span><?php endforeach; ?></div></div>
                <p class="go"><a class="btn" href="pages/appunti.php"><?= tt('Class notes', 'Appunti di classe') ?></a><a class="btn quiet" href="pages/appunti-guida.php"><?= tt('How they work', 'Come funzionano') ?></a></p>
            </div>
        </section>

        <?php if (is_file(__DIR__ . '/assets/app/talvera.apk') && !preg_match('~ Talvera(App|Desktop)/~', (string)($_SERVER['HTTP_USER_AGENT'] ?? ''))): ?>
        <section class="win wide getapp"><div class="in">
            <img src="assets/app/icon.png" alt="" width="56" height="56" loading="lazy">
            <div><h2><?= tt('Talvera on Android and Linux', 'Talvera su Android e Linux') ?></h2>
            <p class="lead"><?= tt('The games also without internet, and functions that a site cannot have.', 'I giochi anche senza internet, e funzioni che un sito non può avere.') ?></p></div>
            <a class="btn" href="pages/app.php"><?= tt('Download the app', 'Scarica l’app') ?></a>
        </div></section>
        <?php endif; ?>

        <section class="win wide getapp"><div class="in">
            <div><h2><?= tt('What is missing?', 'Cosa manca?') ?></h2>
            <p class="lead"><?= tt('A game, a tool, something to fix: tell me, no account needed.', 'Un gioco, uno strumento, qualcosa da sistemare: dimmelo, anche senza account.') ?></p></div>
            <a class="btn" href="pages/idee.php"><?= tt('Write a suggestion', 'Scrivi un suggerimento') ?></a>
        </div></section>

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
