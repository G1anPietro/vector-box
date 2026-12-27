<?php
// public/pages/browser.php — a browser inside the browser: a bar with an address, and an <iframe> that shows the site (js/browser.js, css/browser.css).
// The visitor's own browser asks the sites, this server never does: no proxy, and nobody here knows what is opened. Bookmarks and history stay in localStorage.
// Only this page may frame other sites (VB_BROWSER_PAGE, see sendPageSecurityHeaders()); it also opens inside a window of the desktop.
define('VB_BROWSER_PAGE', true);
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';
header('X-Robots-Tag: noindex');

$v = max(array_map(fn($f) => (int)@filemtime(__DIR__ . '/../' . $f), ['js/browser.js', 'css/browser.css']));
$wiki = uiLang();
// The start page: sites that accept to be shown inside another page (checked on 27/12/2026). [name, what it is, address, year of the time machine]
$SITES = [
    tt('Places', 'Posti') => [
        ['Wikipedia', tt('The encyclopedia', 'L’enciclopedia'), "https://$wiki.wikipedia.org/"],
        [tt('Wikisource', 'Wikisource'), tt('Old books and documents', 'Libri e documenti di una volta'), "https://$wiki.wikisource.org/"],
        ['Wikibooks', tt('Handbooks written by everyone', 'Manuali scritti da tutti'), "https://$wiki.wikibooks.org/"],
        ['Project Gutenberg', tt('Thousands of free books', 'Migliaia di libri gratis'), 'https://www.gutenberg.org/'],
        ['OpenStreetMap', tt('The map of the world', 'La mappa del mondo'), 'https://www.openstreetmap.org/export/embed.html?bbox=-15,33,35,60&layer=mapnik'],
        ['Wiby', tt('Searches only small, old-style sites', 'Cerca solo tra i siti piccoli e all’antica'), 'https://wiby.me/'],
        ['The Old Net', tt('The web of the nineties', 'Il web degli anni Novanta'), 'https://theoldnet.com/'],
        [tt('This desktop', 'Questo desktop'), tt('Inside itself, like a matryoshka', 'Dentro se stesso, come una matrioska'), '/desktop.php'],
    ],
    tt('With the time machine', 'Con la macchina del tempo') => [
        ['Google, 1999', tt('When it was still a beta', 'Quando era ancora in prova'), 'https://www.google.com/', '1999'],
        ['Yahoo, 1997', tt('The web in one list', 'Tutto il web in un elenco'), 'https://www.yahoo.com/', '1997'],
        ['Space Jam, 1997', tt('The site of the film', 'Il sito del film'), 'https://www.spacejam.com/', '1997'],
        ['YouTube, 2006', tt('One year old', 'A un anno di vita'), 'https://www.youtube.com/', '2006'],
    ],
];
$tool = fn(string $id, string $label, string $icon) => '<button type="button" id="' . $id . '" aria-label="' . $label . '" title="' . $label . '">' . $icon . '<span aria-hidden="true">' . $label . '</span></button>';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <meta name="referrer" content="no-referrer">
    <title>Browser — Talvera</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/browser.css?v=<?= $v ?>">
    <script src="../js/browser.js?v=<?= $v ?>" defer></script>
</head>
<body class="br-page">
    <?= deskBar('../', pageLang(), '') ?>
    <main class="br" id="br" data-wiki="<?= $wiki ?>">
        <h1 class="sr">Browser</h1>
        <form class="br-bar" id="br-form" autocomplete="off">
            <div class="br-tools" role="group" aria-label="<?= tt('Buttons', 'Pulsanti') ?>">
                <?= $tool('br-back', tt('Back', 'Indietro'), deskIcon('back')) ?>
                <?= $tool('br-ahead', tt('Forward', 'Avanti'), deskIcon('back')) ?>
                <?= $tool('br-again', tt('Reload', 'Ricarica'), deskIcon('refresh')) ?>
                <?= $tool('br-home', tt('Home', 'Inizio'), deskIcon('maildone')) ?>
            </div>
            <input type="text" id="br-where" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="2000" enterkeyhint="go" translate="no" aria-label="<?= tt('Address, or words to search', 'Indirizzo, o parole da cercare') ?>" placeholder="<?= tt('Address, or words to search', 'Indirizzo, o parole da cercare') ?>">
            <div class="br-tools">
                <?= $tool('br-star', tt('Bookmark', 'Segnalibro'), deskIcon('star')) ?>
                <a id="br-out" target="_blank" rel="noopener noreferrer" aria-label="<?= tt('Open in a new tab', 'Apri in una nuova scheda') ?>" title="<?= tt('Open in a new tab', 'Apri in una nuova scheda') ?>"><svg class="di" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h10v10M19 5L6 18"/></svg><span aria-hidden="true"><?= tt('New tab', 'Scheda') ?></span></a>
            </div>
            <label class="br-year"><span><?= tt('Year', 'Anno') ?></span><select id="br-year" aria-label="<?= tt('Time machine: the year', 'Macchina del tempo: l’anno') ?>"><option value=""><?= tt('Today', 'Oggi') ?></option><?php for ($y = 1997; $y <= 2015; $y++) echo "<option>$y</option>"; ?></select></label>
            <svg class="br-doll" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2c4 0 6 3 6 6 0 2-1 3-1 5 3 2 5 5 5 9 0 5-4 8-10 8S6 27 6 22c0-4 2-7 5-9 0-2-1-3-1-5 0-3 2-6 6-6z" fill="#c8102e" stroke="#000"/><circle cx="16" cy="9" r="4" fill="#ffd9b0" stroke="#000"/><path d="M16 16c3 0 5 3 5 6s-2 5-5 5-5-2-5-5 2-6 5-6z" fill="#ffe14d" stroke="#000"/><circle cx="16" cy="19.5" r="2" fill="#ffd9b0" stroke="#000"/><path d="M14.5 9h.01M17.5 9h.01" stroke="#000" stroke-width="1.5" stroke-linecap="round"/></svg>
        </form>
        <p class="br-note" id="br-note" hidden><span></span><button type="button" id="br-note-x" aria-label="<?= tt('Do not show it again', 'Non mostrarlo più') ?>" title="<?= tt('Do not show it again', 'Non mostrarlo più') ?>"><?= deskIcon('close') ?></button></p>

        <div class="br-view" id="br-view" hidden></div>
        <section class="br-start" id="br-no" hidden>
            <h2></h2><p></p>
            <div class="br-row"><a class="btn" target="_blank" rel="noopener noreferrer"><?= tt('Open in a new tab', 'Apri in una nuova scheda') ?></a><button type="button" class="btn quiet" id="br-old"><?= tt('See it in the time machine', 'Guardalo nella macchina del tempo') ?></button></div>
        </section>
        <div class="br-start" id="br-start">
            <p class="br-tm"><b>Matrioska 4.0</b></p>
            <label class="br-engine"><span><?= tt('Words are searched on', 'Le parole si cercano su') ?></span><select id="br-engine"><option value="wiki">Wikipedia</option><option value="wiby">Wiby</option><option value="google"><?= tt('Google (opens a new tab)', 'Google (apre una nuova scheda)') ?></option></select></label>
            <section id="br-marks" hidden><h2><?= tt('Your bookmarks', 'I tuoi segnalibri') ?></h2><ul class="br-list" translate="no"></ul></section>
            <?php foreach ($SITES as $title => $sites): ?>
                <section><h2><?= $title ?></h2><div class="br-sites">
                    <?php foreach ($sites as $s): ?><button type="button" data-go="<?= htmlspecialchars($s[2]) ?>" data-year="<?= $s[3] ?? '' ?>"><b><?= $s[0] ?></b><small><?= $s[1] ?></small></button><?php endforeach; ?>
                </div></section>
            <?php endforeach; ?>
            <section id="br-past" hidden><h2><?= tt('Opened before', 'Aperti prima') ?></h2><ul class="br-list" translate="no"></ul><button type="button" class="btn quiet" id="br-forget"><?= tt('Clear the history', 'Cancella la cronologia') ?></button></section>
            <p class="muted"><?= tt('The sites are opened by your own browser: they see your IP address and can set their own cookies, as in any tab. We are not told what you open; bookmarks and history stay in this browser.', 'I siti li apre il tuo browser: vedono il tuo indirizzo IP e possono salvare i loro cookie, come in qualsiasi scheda. Noi non sappiamo cosa apri; segnalibri e cronologia restano in questo browser.') ?> <a href="privacy.php#cookie">Privacy</a></p>
        </div>
        <p class="br-status" id="br-status" role="status"></p>
    </main>
</body>
</html>
