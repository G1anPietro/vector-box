<?php
// public/pages/appunti-chiedi.php — a question answered only with the material of the class, with the sources to open.
// Logic in js/appunti-chiedi.js (api/appunti.php: ask, study_info). Nothing is saved: neither the question nor the answer.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/appunti-top.php';
require_once __DIR__ . '/../api/database.php';

initSession();       // a visitor with no account may open this page (it only explains what it is for)
$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
$v = filemtime(__DIR__ . '/../js/appunti-chiedi.js') . '-' . filemtime(__DIR__ . '/../js/appunti-common.js') . '-' . filemtime(__DIR__ . '/../css/appunti.css');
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
    <title><?= tr(['en' => 'Ask the notes — Class notes', 'it' => 'Chiedi agli appunti — Appunti di classe']) ?></title>
    <?= nightScript('../') ?>
    <link rel="stylesheet" href="../css/appunti.css?v=<?= $e($v) ?>">
    <link rel="manifest" href="../assets/appunti/manifest.json?v=1">
    <link rel="icon" href="../assets/appunti/icon.svg?v=1" type="image/svg+xml">
    <script src="../js/i18n.js?v=<?= $e($v) ?>"></script>
    <script src="../js/i18n/appunti-en.js?v=<?= $e($v) ?>"></script>
    <script src="../js/i18n/appunti-it.js?v=<?= $e($v) ?>"></script>
    <script src="../js/csrf.js?v=<?= $e($v) ?>"></script>
    <script src="../js/appunti-common.js?v=<?= $e($v) ?>" defer></script>
    <script src="../js/appunti-chiedi.js?v=<?= $e($v) ?>" defer></script>
</head>
<body>
    <?php appuntiTop('chiedi'); ?>
    <main class="wrap">
        <div class="page-tools"><select id="class-select" aria-label="<?= $e(tr(['en' => 'Class', 'it' => 'Classe'])) ?>" hidden></select></div>
        <h1><?= tr(['en' => 'Ask the notes', 'it' => 'Chiedi agli appunti']) ?></h1>
        <p class="muted"><?= tr(['en' => 'The AI answers only with the material of your class and tells you where it found it. If the answer is not there, it says so.', 'it' => 'L\'AI risponde solo con il materiale della tua classe e ti dice dove l\'ha trovato. Se la risposta non c\'è, lo dice.']) ?></p>
        <p id="off-note" class="card" role="status" hidden></p>
        <form id="ask-form" class="card stack" hidden>
            <label><?= tr(['en' => 'Subject', 'it' => 'Materia']) ?> <select name="subject_id"></select></label>
            <label><?= tr(['en' => 'Your question', 'it' => 'La tua domanda']) ?> <textarea name="question" rows="3" maxlength="500" required minlength="3"></textarea></label>
            <div><button><?= tr(['en' => 'Ask', 'it' => 'Chiedi']) ?></button></div>
            <p class="muted small"><?= tr(['en' => 'The question and the parts of the notes that match it go to Google\'s AI, without your name. Do not write personal data. The site does not keep questions or answers.', 'it' => 'La domanda e i pezzi di appunti che le somigliano vanno all\'AI di Google, senza il tuo nome. Non scrivere dati personali. Il sito non conserva domande e risposte.']) ?></p>
        </form>
        <div id="answers"></div>
    </main>
</body>
</html>
