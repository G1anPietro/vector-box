<?php
// public/pages/dialetti.php — dialect dictionary: words and sayings sent by the users, with audio. All the work is done by js/dialetti.js + api/dialetti.php.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';
require_once __DIR__ . '/../api/dialetti_lib.php';
header('Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()');   // the other page that records is desktop.php
$lang = pageLang();
$dialects = [];
foreach (DIALECTS as $id => $d) $dialects[] = ['id' => $id, 'name' => $d[$lang === 'it' ? 'it' : 'en'], 'area' => $d[$lang === 'it' ? 'area_it' : 'area_en']];
$v = fn(string $f) => filemtime(__DIR__ . '/../' . $f);
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= tt('Dialect dictionary — Talvera · vector-box', 'Dizionario dei dialetti — Talvera · vector-box') ?></title>
    <?= socialMeta(tt('Dialect dictionary — Talvera · vector-box', 'Dizionario dei dialetti — Talvera · vector-box'), tt('Words and sayings of Italian dialects, sent by the users and read aloud: Pavese, Venetan, Bergamasque, Neapolitan, Roman.', 'Parole e modi di dire dei dialetti italiani, mandati dagli utenti e letti ad alta voce: pavese, veneto, bergamasco, napoletano, romano.'), '/pages/dialetti.php', '/assets/og/vector-box.png', ['@type' => 'WebPage', 'name' => tt('Dialect dictionary', 'Dizionario dei dialetti'), 'inLanguage' => $lang, 'isPartOf' => ['@type' => 'WebSite', 'name' => 'vector-box', 'url' => siteUrl() . '/']]) ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/account.css?v=<?= $v('css/account.css') ?>">
    <link rel="stylesheet" href="../css/dialetti.css?v=<?= $v('css/dialetti.css') ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="acc dz win" id="dz" data-dialects="<?= htmlspecialchars(json_encode($dialects), ENT_QUOTES) ?>"><?= deskTitle('dialetti ' . ['it' => '1M', 'en' => '2OW', 'es' => '3G', 'fr' => '4L', 'de' => '5I'][uiLang()]) ?><div class="in">
        <section class="card">
            <h1><?= tt('Dialect dictionary', 'Dizionario dei dialetti') ?></h1>
            <p class="hint"><?= tt('Words and sayings from the dialects, sent by people like you. Press play to hear them.', 'Parole e modi di dire dei dialetti, mandati da persone come te. Premi play per ascoltarli.') ?></p>
            <div class="dz-tabs" id="dzTabs" role="tablist"></div>
            <div class="dz-filters">
                <input type="search" id="dzSearch" maxlength="60" placeholder="<?= tt('Search…', 'Cerca…') ?>" aria-label="<?= tt('Search', 'Cerca') ?>">
                <select id="dzKind" aria-label="<?= tt('Type', 'Tipo') ?>">
                    <option value=""><?= tt('Words and phrases', 'Parole e frasi') ?></option>
                    <option value="word"><?= tt('Words', 'Parole') ?></option>
                    <option value="phrase"><?= tt('Phrases', 'Frasi') ?></option>
                </select>
            </div>
            <div id="dzList" class="dz-list"></div>
            <p id="dzEmpty" class="hint" hidden><?= tt('Nothing here yet. Add the first one!', 'Ancora niente qui. Aggiungi la prima!') ?></p>
            <p><button type="button" class="btn ghost" id="dzMore" hidden><?= tt('Load more', 'Carica altre') ?></button></p>
        </section>

        <section class="card" id="dzAdd">
            <h2><?= tt('Add a word or phrase', 'Aggiungi una parola o frase') ?></h2>
            <p class="hint" id="dzGuest" hidden><?= tt('To add one you need an account.', 'Per aggiungerne una serve un account.') ?> <a href="login.php"><?= tt('Log in', 'Accedi') ?></a></p>
            <form id="dzForm" hidden autocomplete="off">
                <label><?= tt('Dialect', 'Dialetto') ?> <select id="fDialect" required></select></label>
                <div class="dz-radio">
                    <label><input type="radio" name="kind" value="word" checked> <?= tt('Word', 'Parola') ?></label>
                    <label><input type="radio" name="kind" value="phrase"> <?= tt('Phrase', 'Frase') ?></label>
                </div>
                <label><?= tt('Word or phrase in dialect', 'Parola o frase in dialetto') ?> <input id="fTerm" maxlength="60" required></label>
                <label><?= tt('Meaning (in Italian)', 'Significato (in italiano)') ?> <input id="fMeaning" maxlength="200" required></label>
                <label><?= tt('Example (optional)', 'Esempio (facoltativo)') ?> <input id="fExample" maxlength="200"></label>
                <fieldset class="dz-audio">
                    <legend><?= tt('Audio (optional, 20 seconds at most)', 'Audio (facoltativo, al massimo 20 secondi)') ?></legend>
                    <p class="hint"><?= tt('A voice recording can identify you. It is published only after approval, and removed if you delete the entry or your account.', 'Una registrazione della voce può identificarti. Viene pubblicata solo dopo l’approvazione e rimossa se cancelli la voce o il tuo account.') ?></p>
                    <div class="dz-rec">
                        <button type="button" class="btn small" id="recStart"><?= tt('● Record', '● Registra') ?></button>
                        <button type="button" class="btn small danger" id="recStop" hidden><?= tt('■ Stop', '■ Ferma') ?></button>
                        <span id="recTime" class="dz-time" hidden></span>
                    </div>
                    <p id="recMsg" class="hint" hidden></p>
                    <audio id="recPreview" controls hidden></audio>
                    <div class="dz-file"><label><?= tt('or choose a file', 'oppure scegli un file') ?> <input type="file" id="fFile" accept="audio/*"></label>
                        <button type="button" class="btn ghost small" id="recClear" hidden><?= tt('Remove audio', 'Togli audio') ?></button></div>
                </fieldset>
                <p><button class="btn wide" type="submit" id="dzSend"><?= tt('Send', 'Invia') ?></button></p>
                <p id="dzFormMsg" class="hint" role="status"></p>
            </form>
        </section>

        <section class="card" id="dzMine" hidden>
            <h2><?= tt('My entries', 'Le mie voci') ?></h2>
            <div id="dzMineList" class="dz-list"></div>
        </section>

        <section class="card" id="dzAdmin" hidden>
            <h2><?= tt('To approve', 'Da approvare') ?></h2>
            <div id="dzAdminList" class="dz-list"></div>
        </section>
    </div></main>
    <script src="../js/csrf.js?v=<?= $v('js/csrf.js') ?>"></script>
    <script src="../js/dialetti.js?v=<?= $v('js/dialetti.js') ?>"></script>
</body>
</html>
