<?php
// public/pages/ads.php — "Support vector-box". It used to be an "ad wall" (a page made only of ad
// slots that asked people to keep it open): AdSense bans exactly that, so it is now a real page
// that explains what the site is and what keeps it running, with one labelled ad unit.
define('VB_ADS_PAGE', true);
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/ads.php';

$lang = pageLang();
$it = $lang === 'it';
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $it ? 'Supporta vector-box' : 'Support vector-box' ?></title>
    <?= socialMeta($it ? 'Supporta vector-box' : 'Support vector-box', $it ? 'Cos’è vector-box, cosa lo tiene acceso e come dargli una mano.' : 'What vector-box is, what keeps it running and how to help.', '/pages/ads.php') ?>
    <?= deskHead('../') ?>
    <?= adsScriptTag() ?>
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>

    <main class="doc win"><?= deskTitle() ?><div class="in">
<?php if ($it): ?>
        <h1>Supporta vector-box</h1>
        <p>vector-box è un sito fatto in casa, nel senso letterale: gira su un vecchio portatile senza schermo, in una casa in Italia, ed è curato da uno studente di informatica. Dentro ci sono una chat, un lettore di libri per gli amici, gli appunti di classe (foto, audio e file di tutta la classe messi in ordine da un’AI, con riassunti, quiz e promemoria delle verifiche) e dei giochi che chiunque può usare gratis, senza account.</p>

        <h2>Cosa costa tenerlo acceso</h2>
        <p>Il server è acceso giorno e notte: corrente, una chiavetta per i backup notturni e, prima o poi, pezzi di ricambio (il disco ha già dato qualche segno di stanchezza). Non sono cifre enormi, ma ci sono.</p>

        <h2>Come dare una mano</h2>
        <ul>
            <li><strong>Giocate e fate giocare.</strong> <?= adsOn() ? 'Nella pagina dei giochi c’è qualche annuncio: ogni visita aiuta un pochino a coprire le spese. Non serve cliccare niente.' : 'Sul sito non c’è pubblicità e niente è a pagamento: le spese le copre chi lo gestisce. Il modo migliore di dare una mano è usarlo.' ?></li>
            <li><strong>Passate parola.</strong> Chi è la spia?, Lupus e Non ho mai… sono fatti per le serate con gli amici: se vi sono piaciuti, mandate il link a qualcuno.</li>
            <li><strong>Segnalate problemi e idee</strong> dalla pagina <a href="contatti.php">Contatti</a>: arrivano direttamente a chi gestisce il sito.</li>
            <li><strong>Il codice è pubblico</strong> su <a href="https://github.com/G1anPietro/vector-box" rel="noopener">GitHub</a>: se sapete programmare, potete guardarlo e proporre modifiche.</li>
        </ul>
        <?php if (donationsOn()): ?>
            <h2>Offrimi un caffè</h2>
            <p>Se vector-box ti ha fatto passare una bella serata e ti va di contribuire alle spese, puoi lasciare qualcosa
            una volta sola o ogni mese. Si apre la pagina del servizio di donazioni: il sito non vede né salva i dati di pagamento.</p>
            <a class="cta coffee" href="dona.php">☕ Offrimi un caffè</a>
        <?php endif; ?>
        <a class="cta<?= donationsOn() ? ' secondary' : '' ?>" href="giochi.php">Vai ai giochi</a>
<?php else: ?>
        <h1>Support vector-box</h1>
        <p>vector-box is home-made, literally: it runs on an old screenless laptop in a house in Italy and is looked after by a computer science student. It has a chat, a book reader for friends, class notes (photos, recordings and files of a whole class put in order by an AI, with summaries, quizzes and test reminders), and games anyone can play for free, with no account.</p>

        <h2>What it costs to keep it running</h2>
        <p>The server is on day and night: electricity, a USB drive for the nightly backups and, sooner or later, spare parts (the disk has already shown some signs of wear). Not huge amounts, but they add up.</p>

        <h2>How to help</h2>
        <ul>
            <li><strong>Play, and get others to play.</strong> <?= adsOn() ? 'The games page shows a few ads: every visit helps a little with the costs. There is nothing to click.' : 'The site has no ads and nothing is for sale: whoever runs it pays the costs. The best way to help is to use it.' ?></li>
            <li><strong>Spread the word.</strong> Who’s the spy?, Lupus and Never have I ever… are made for evenings with friends: if you liked them, send the link to someone.</li>
            <li><strong>Report problems and ideas</strong> from the <a href="contatti.php">Contact</a> page: they go straight to whoever runs the site.</li>
            <li><strong>The code is public</strong> on <a href="https://github.com/G1anPietro/vector-box" rel="noopener">GitHub</a>: if you can program, have a look and suggest changes.</li>
        </ul>
        <?php if (donationsOn()): ?>
            <h2>Buy me a coffee</h2>
            <p>If vector-box gave you a good evening and you'd like to help with the costs, you can chip in once or every
            month. The donation service's page opens: the site never sees or stores any payment details.</p>
            <a class="cta coffee" href="dona.php">☕ Buy me a coffee</a>
        <?php endif; ?>
        <a class="cta<?= donationsOn() ? ' secondary' : '' ?>" href="giochi.php">Go to the games</a>
<?php endif; ?>

        <?= adsSlot('ADSENSE_SLOT_SUPPORT', $lang) ?>
    </div></main>

    <footer class="foot">
        <a href="giochi.php"><?= $it ? 'Giochi' : 'Games' ?></a>
        <a href="soldi.php"><?= $it ? 'Dove vanno i soldi' : 'Where the money goes' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="sicurezza.php"><?= $it ? 'Sicurezza' : 'Security' ?></a>
        <?= adsCookieLink($lang) ?>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener"><?= $lang === 'it' ? 'Codice sorgente' : 'Source code' ?></a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
