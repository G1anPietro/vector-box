<?php
// public/pages/termini.php — terms of use. TERMS_DRAFT = true: the page shows a "Draft" note, is noindex, is not in the sitemap and
// nothing links to it. The owner rereads it, then sets it to false (footers of index.php and privacy.php show the link by themselves).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/termini.php';

$lang = pageLang();
$it = $lang === 'it';
$other = $it ? 'en' : 'it';
$title = ($it ? 'Termini d’uso' : 'Terms of use') . ' — Talvera · vector-box';
$updated = '2026-12-22';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <title><?= $title ?></title>
    <?= socialMeta($title, $it ? 'Le regole di Talvera: chi lo gestisce, cosa si può scrivere e caricare, come segnalare un contenuto.' : 'The rules of Talvera: who runs it, what you may write and upload, how to report something.', '/pages/termini.php') ?>
    <?php if (TERMS_DRAFT): ?><meta name="robots" content="noindex"><?php endif; ?>
    <link rel="stylesheet" href="../css/giochi.css?v=<?= filemtime(__DIR__ . '/../css/giochi.css') ?>">
</head>
<body>
    <header class="top">
        <a class="home" href="../index.php">vector-box</a>
        <a class="lang" href="?lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
    </header>
    <main class="doc">
<?php if ($it): ?>
        <h1>Termini d’uso</h1>
        <?php if (TERMS_DRAFT): ?><p><strong>Bozza: questo testo non è ancora in vigore.</strong></p><?php endif; ?>
        <p class="muted">Ultimo aggiornamento: <?= $updated ?></p>
        <h2>Chi gestisce il sito</h2>
        <p>Talvera (talvera.site, detto anche vector-box) è un sito personale e gratuito gestito da Denys Khavruniak, in Italia. Per scrivere: la pagina <a href="contatti.php">Contatti</a>. Come vengono trattati i dati è spiegato nella pagina <a href="privacy.php">Privacy</a>.</p>
        <h2>Cosa offre</h2>
        <p>Giochi, strumenti, una chat, appunti di classe e altre pagine, gratis. È un progetto fatto da una persona sola: può cambiare, fermarsi o perdere dati. Tieni una copia di quello che per te è importante.</p>
        <h2>Il tuo account</h2>
        <ul>
            <li>Per la maggior parte delle pagine non serve. Se hai meno di 14 anni, crealo solo insieme a un genitore.</li>
            <li>Tieni la password per te: di quello che si fa con il tuo account rispondi tu, salvo che te l’abbiano rubato e ci avvisi.</li>
            <li>Puoi scaricare i tuoi dati e cancellare l’account quando vuoi, dalla pagina Account.</li>
        </ul>
        <h2>Cosa non si può fare</h2>
        <ul>
            <li>Insultare, minacciare, discriminare o molestare qualcuno, o fingersi un’altra persona.</li>
            <li>Pubblicare dati o foto di altri senza il loro permesso.</li>
            <li>Pubblicare contenuti illegali, sessuali o violenti, o spam.</li>
            <li>Caricare opere protette da diritto d’autore (libri, manuali, film, musica) senza averne il diritto.</li>
            <li>Attaccare il sito, aggirare i suoi limiti o rovinare i giochi agli altri con programmi automatici. Se trovi una falla, scrivici: vedi la pagina <a href="sicurezza.php">Sicurezza</a>.</li>
        </ul>
        <h2>Quello che scrivi e carichi</h2>
        <p>Resta tuo. Ci permetti solo di conservarlo e mostrarlo alle persone a cui è destinato, finché non lo cancelli o finché non scade. Ne sei responsabile tu.</p>
        <h2>Segnalare un contenuto</h2>
        <p>Nella chat e nel libro degli ospiti c’è il pulsante [!] accanto ai messaggi. Per tutto il resto, anche per un’opera tua pubblicata senza permesso, usa la pagina <a href="contatti.php">Contatti</a>: indica l’indirizzo della pagina, che cosa c’è che non va e come risponderti. Una persona legge la segnalazione, decide e, se hai lasciato un contatto, ti dice com’è finita.</p>
        <h2>Se qualcuno non rispetta le regole</h2>
        <p>Possiamo togliere un contenuto, bloccare un account o impedire per qualche ora di scrivere a chi non ha un account. Chi pensa che sia un errore può scriverci e la decisione viene riguardata.</p>
        <h2>Testi scritti dall’intelligenza artificiale</h2>
        <p>Riassunti, quiz e mappe degli appunti di classe sono scritti da un programma e possono contenere errori: controllali sempre sul libro o con chi insegna.</p>
        <h2>Responsabilità</h2>
        <p>Il sito è offerto così com’è, senza garanzie. Nei limiti della legge non rispondiamo dei danni dovuti a interruzioni, errori o perdita di dati. Niente in questa pagina toglie i diritti che la legge ti riconosce, e resta la responsabilità per dolo o colpa grave.</p>
        <h2>Fiches e giochi di carte</h2>
        <p>Poker, blackjack e scommesse tra amici usano solo fiches finte: non si vince e non si perde denaro.</p>
        <h2>Modifiche e legge</h2>
        <p>Se le regole cambiano, cambia la data in alto; per le novità importanti lo diciamo anche sul sito. Vale la legge italiana, insieme alle tutele del paese in cui vivi.</p>
<?php else: ?>
        <h1>Terms of use</h1>
        <?php if (TERMS_DRAFT): ?><p><strong>Draft: this text is not in force yet.</strong></p><?php endif; ?>
        <p class="muted">Last updated: <?= $updated ?></p>
        <h2>Who runs the site</h2>
        <p>Talvera (talvera.site, also called vector-box) is a personal, free website run by Denys Khavruniak, in Italy. To write: the <a href="contatti.php">Contact</a> page. How data is handled is explained on the <a href="privacy.php">Privacy</a> page.</p>
        <h2>What it offers</h2>
        <p>Games, tools, a chat, class notes and other pages, for free. One person makes it: it may change, stop or lose data. Keep a copy of whatever matters to you.</p>
        <h2>Your account</h2>
        <ul>
            <li>Most pages do not need one. If you are under 14, create it only together with a parent.</li>
            <li>Keep your password to yourself: you answer for what is done with your account, unless it was stolen and you tell us.</li>
            <li>You can download your data and delete the account whenever you like, from the Account page.</li>
        </ul>
        <h2>What is not allowed</h2>
        <ul>
            <li>Insulting, threatening, discriminating against or harassing anybody, or pretending to be somebody else.</li>
            <li>Publishing other people’s data or photos without their permission.</li>
            <li>Publishing illegal, sexual or violent content, or spam.</li>
            <li>Uploading works protected by copyright (books, textbooks, films, music) without having the right to.</li>
            <li>Attacking the site, getting around its limits or spoiling the games for others with automatic programs. If you find a flaw, write to us: see the <a href="sicurezza.php">Security</a> page.</li>
        </ul>
        <h2>What you write and upload</h2>
        <p>It stays yours. You only allow us to keep it and show it to the people it is meant for, until you delete it or it expires. You are responsible for it.</p>
        <h2>Reporting something</h2>
        <p>In the chat and in the guestbook there is a [!] button next to the messages. For anything else, including a work of yours published without permission, use the <a href="contatti.php">Contact</a> page: give the address of the page, what is wrong and how to answer you. A person reads the report, decides and, if you left a contact, tells you the outcome.</p>
        <h2>When somebody breaks the rules</h2>
        <p>We may remove something, block an account, or stop people without an account from writing for some hours. Whoever thinks it is a mistake can write to us and the decision is looked at again.</p>
        <h2>Texts written by artificial intelligence</h2>
        <p>Summaries, quizzes and maps of the class notes are written by a program and may contain mistakes: always check them against the book or with the teacher.</p>
        <h2>Liability</h2>
        <p>The site is offered as it is, without guarantees. Within the limits of the law we are not liable for damage caused by interruptions, errors or loss of data. Nothing on this page takes away the rights the law gives you, and liability for intent or gross negligence remains.</p>
        <h2>Chips and card games</h2>
        <p>Poker, blackjack and bets between friends use pretend chips only: no money is won or lost.</p>
        <h2>Changes and law</h2>
        <p>If the rules change, the date at the top changes; important news is also announced on the site. Italian law applies, together with the protections of the country you live in.</p>
<?php endif; ?>
    </main>
</body>
</html>
