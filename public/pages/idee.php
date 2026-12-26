<?php
// public/pages/idee.php — the suggestions: anybody writes one (api/news_ideas.php), with an account the answer comes here too. ?g=<game> = about that game.
// The admin finds here all of them the cards that people wrote for "Cards Without Shame" (api/vergogna_carte.php) and the questions for "Awkward questions" (api/domande.php).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';
$lang = pageLang();
$it = $lang === 'it';
$v = filemtime(__DIR__ . '/../js/idee.js') . '-' . filemtime(__DIR__ . '/../css/novita.css') . '-' . filemtime(__DIR__ . '/../js/csrf.js');
$about = '';
foreach (require __DIR__ . '/../includes/giochi-elenco.php' as $g) if (pathinfo($g['href'], PATHINFO_FILENAME) === ($_GET['g'] ?? '')) $about = $g['name'][$lang] . ': ';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#fffaf3">
    <title><?= tt('Suggestions', 'Suggerimenti') ?> — Talvera · vector-box</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/novita.css?v=<?= $v ?>">
</head>
<body>
    <?= deskBar('../', $lang, '') ?>
    <main class="doc win"><?= deskTitle() ?><div class="in">
        <h1><?= tt('What would you add?', 'Cosa aggiungeresti?') ?></h1>
        <p><?= tt('A game, a tool, something that does not work: write it here, I read everything.', 'Un gioco, uno strumento, qualcosa che non va: scrivilo qui, leggo tutto.') ?></p>
        <form id="id-form">
            <label for="id-text"><?= tt('Your idea (10-500 characters)', 'La tua idea (10-500 caratteri)') ?></label>
            <textarea id="id-text" maxlength="500" rows="4" required translate="no"><?= htmlspecialchars($about) ?></textarea>
            <div class="nv-row"><span class="muted" id="id-count">0/500</span><button type="submit" class="cta"><?= tt('Send', 'Invia') ?></button></div>
            <p id="id-msg" role="status"></p>
        </form>
        <p class="muted" id="id-login" hidden><?= tt('No account needed. If you want an answer,', 'Non serve un account. Se vuoi una risposta,') ?> <a href="login.php"><?= tt('log in first', 'accedi prima') ?></a>.</p>
        <section id="id-cards" hidden>
            <h2 id="carte"><?= tt('Cards to review', 'Carte da valutare') ?></h2>
            <div class="nv-list"></div>
            <p><a href="vergogna-carte.php"><?= tt('All the cards of the site', 'Tutte le carte del sito') ?></a></p>
        </section>
        <section id="id-questions" hidden>
            <h2 id="domande"><?= tt('Questions to review', 'Domande da valutare') ?></h2>
            <div class="nv-list"></div>
        </section>
        <section id="id-mine" hidden>
            <h2><?= tt('Ideas sent', 'Idee inviate') ?></h2>
            <div class="nv-list" id="id-list"></div>
        </section>
        <h2 id="id-pub-title" hidden><?= tt('Ideas under review: vote for the ones you want', 'Idee in valutazione: vota quelle che vuoi') ?></h2>
        <div class="nv-list" id="id-pub"></div>
        <noscript><p><?= tt('JavaScript is needed to send an idea.', 'Serve JavaScript per inviare un\'idea.') ?></p></noscript>
    </div></main>
    <script src="../js/csrf.js?v=<?= $v ?>"></script>
    <script src="../js/idee.js?v=<?= $v ?>"></script>
</body>
</html>
