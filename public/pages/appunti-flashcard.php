<?php
// public/pages/appunti-flashcard.php — flashcards: decks of one's own or shared with the class, a daily study, cards from a list, the open questions or the AI.
// Logic in js/appunti-flashcard.js (api/flashcard.php). ?class=ID opens a class; #studia=ID and #modifica=ID (or =nuovo) are the other two screens.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/appunti-top.php';
require_once __DIR__ . '/../api/database.php';

initSession();
if (empty($_SESSION['user_id'])) { header('Location: login.php?next=appunti.php'); exit(); }
$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
$v = filemtime(__DIR__ . '/../js/appunti-flashcard.js') . '-' . filemtime(__DIR__ . '/../js/appunti-common.js') . '-' . filemtime(__DIR__ . '/../css/appunti.css');
$v .= '-' . filemtime(__DIR__ . '/../js/csrf.js');   // the cache buster covers csrf.js too (the files are cached for a year)
$v .= '-' . filemtime(__DIR__ . '/../js/i18n.js') . '-' . filemtime(__DIR__ . '/../js/i18n/appunti-en.js') . '-' . filemtime(__DIR__ . '/../js/i18n/appunti-it.js');   // the translations are inside the cache buster too
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server<?= ($_COOKIE['vb_lefty'] ?? '') === '1' ? ' class="lefty"' : '' ?>>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tr(['en' => 'Flashcards — Class notes', 'it' => 'Flashcard — Appunti di classe']) ?></title>
    <?= nightScript('../') ?>
    <link rel="stylesheet" href="../css/appunti.css?v=<?= $e($v) ?>">
    <link rel="manifest" href="../assets/appunti/manifest.json?v=1">
    <link rel="icon" href="../assets/appunti/icon.svg?v=1" type="image/svg+xml">
    <script src="../js/i18n.js?v=<?= $e($v) ?>"></script>
    <script src="../js/i18n/appunti-en.js?v=<?= $e($v) ?>"></script>
    <script src="../js/i18n/appunti-it.js?v=<?= $e($v) ?>"></script>
    <script src="../js/csrf.js?v=<?= $e($v) ?>"></script>
    <script src="../js/appunti-common.js?v=<?= $e($v) ?>" defer></script>
    <script src="../js/appunti-flashcard.js?v=<?= $e($v) ?>" defer></script>
</head>
<body>
    <?php appuntiTop('flashcard'); ?>
    <main class="wrap">
        <div id="fl-home" hidden>
            <div class="page-tools"><select id="class-select" aria-label="<?= $e(tr(['en' => 'Class', 'it' => 'Classe'])) ?>" hidden></select></div>
            <h1>Flashcard<?= tr(['en' => 's', 'it' => '']) ?></h1>
            <p class="muted"><?= tr(['en' => 'Look at the question, think of the answer, then check. The cards you know come back later and later, the others soon.', 'it' => 'Guarda la domanda, pensa la risposta, poi controlla. Le carte che sai tornano sempre più tardi, le altre presto.']) ?></p>
            <p id="fl-empty" class="empty" hidden></p>
            <div id="fl-decks"></div>
            <p id="fl-new" hidden><a class="ghost-link" href="#modifica=nuovo"><?= tr(['en' => 'New deck', 'it' => 'Nuovo mazzo']) ?></a></p>
            <p id="fl-remind" class="muted small" hidden><?= tr(['en' => 'Do you want a reminder every day? Turn it on in', 'it' => 'Vuoi un promemoria ogni giorno? Accendilo nelle']) ?> <a href="appunti-impostazioni.php"><?= tr(['en' => 'the settings', 'it' => 'impostazioni']) ?></a>.</p>
        </div>

        <div id="fl-study" hidden></div>

        <form id="fl-edit" hidden autocomplete="off">
            <p><a href="#"><?= tr(['en' => 'Back to the decks', 'it' => 'Torna ai mazzi']) ?></a></p>
            <h1 id="fl-edit-title"></h1>
            <div class="stack">
                <label><?= tr(['en' => 'Name of the deck', 'it' => 'Nome del mazzo']) ?> <input name="title" maxlength="120" required></label>
                <div class="grid2">
                    <label><?= tr(['en' => 'Subject', 'it' => 'Materia']) ?> <select name="subject_id"></select></label>
                    <label><?= tr(['en' => 'Day of the test or exam (optional)', 'it' => 'Giorno della verifica o dell\'esame (facoltativo)']) ?> <input type="date" name="exam_date"></label>
                </div>
                <label class="switch"><input type="checkbox" name="shared"> <?= tr(['en' => 'The whole class can study it', 'it' => 'Può studiarlo tutta la classe']) ?></label>
            </div>
            <h2><?= tr(['en' => 'Cards', 'it' => 'Carte']) ?> <span id="fl-count" class="muted"></span></h2>
            <ol id="fl-cards"></ol>
            <div class="row">
                <button type="button" class="ghost" id="fl-add"><?= tr(['en' => 'Add a card', 'it' => 'Aggiungi una carta']) ?></button>
                <button type="button" class="ghost" id="fl-asked"><?= tr(['en' => 'Take the questions of the oral exams', 'it' => 'Prendi le domande dell\'interrogazione']) ?></button>
            </div>
            <details class="card fold">
                <summary><?= tr(['en' => 'Paste a list', 'it' => 'Incolla un elenco']) ?></summary>
                <label><?= tr(['en' => 'One card per line: question ; answer', 'it' => 'Una carta per riga: domanda ; risposta']) ?> <textarea id="fl-paste" rows="5"></textarea></label>
                <div class="row"><button type="button" class="ghost" id="fl-paste-go"><?= tr(['en' => 'Make the cards', 'it' => 'Crea le carte']) ?></button></div>
            </details>
            <details class="card fold" id="fl-ai">
                <summary><?= tr(['en' => 'Let the AI write them', 'it' => 'Falle scrivere all\'AI']) ?></summary>
                <label><?= tr(['en' => 'Topic', 'it' => 'Argomento']) ?> <input id="fl-topic" maxlength="200"></label>
                <div class="row"><button type="button" class="ghost" id="fl-ai-go"><?= tr(['en' => 'Write the cards', 'it' => 'Scrivi le carte']) ?></button></div>
                <p class="muted small"><?= tr(['en' => 'It uses only the material of your class. The parts about the topic go to Google\'s AI, without names. Check every card before saving: it can be wrong.', 'it' => 'Usa solo il materiale della tua classe. I pezzi sull\'argomento vanno all\'AI di Google, senza nomi. Controlla ogni carta prima di salvare: può sbagliare.']) ?></p>
            </details>
            <div class="row fl-save"><button><?= tr(['en' => 'Save the deck', 'it' => 'Salva il mazzo']) ?></button> <a class="ghost-link" href="#"><?= tr(['en' => 'Cancel', 'it' => 'Annulla']) ?></a></div>
        </form>
    </main>
</body>
</html>
