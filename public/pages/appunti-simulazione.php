<?php
// public/pages/appunti-simulazione.php — a timed practice test made from the class quizzes and questions. The clock, the right answers and the
// grade are on the server; only the person who did the test ever sees it. Logic in js/appunti-simulazione.js (api/appunti.php: exam_*, study_info).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/appunti-top.php';
require_once __DIR__ . '/../api/database.php';

initSession();       // a visitor with no account may open this page (it only explains what it is for)
$e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
$v = filemtime(__DIR__ . '/../js/appunti-simulazione.js') . '-' . filemtime(__DIR__ . '/../js/appunti-common.js') . '-' . filemtime(__DIR__ . '/../css/appunti.css');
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
    <title><?= tr(['en' => 'Practice test — Class notes', 'it' => 'Verifica simulata — Appunti di classe']) ?></title>
    <?= nightScript('../') ?>
    <link rel="stylesheet" href="../css/appunti.css?v=<?= $e($v) ?>">
    <link rel="manifest" href="../assets/appunti/manifest.json?v=1">
    <link rel="icon" href="../assets/appunti/icon.svg?v=1" type="image/svg+xml">
    <script src="../js/i18n.js?v=<?= $e($v) ?>"></script>
    <script src="../js/i18n/appunti-en.js?v=<?= $e($v) ?>"></script>
    <script src="../js/i18n/appunti-it.js?v=<?= $e($v) ?>"></script>
    <script src="../js/csrf.js?v=<?= $e($v) ?>"></script>
    <script src="../js/appunti-common.js?v=<?= $e($v) ?>" defer></script>
    <script src="../js/appunti-simulazione.js?v=<?= $e($v) ?>" defer></script>
</head>
<body>
    <?php appuntiTop('simulazione'); ?>
    <main class="wrap">
        <div class="page-tools"><select id="class-select" aria-label="<?= $e(tr(['en' => 'Class', 'it' => 'Classe'])) ?>" hidden></select></div>
        <h1><?= tr(['en' => 'Practice test', 'it' => 'Verifica simulata']) ?></h1>
        <div id="ex-home">
            <p class="muted"><?= tr(['en' => 'A timed test with the questions of your class. At the end you get an indicative grade: it helps you study, it can be wrong and it is not a real grade.', 'it' => 'Una prova a tempo con le domande della tua classe. Alla fine hai un voto indicativo: serve per studiare, può sbagliare e non è un voto vero.']) ?></p>
            <p id="off-note" class="card" role="status" hidden></p>
            <form id="ex-form" class="card stack" hidden>
                <label><?= tr(['en' => 'Subject', 'it' => 'Materia']) ?> <select name="subject_id"></select></label>
                <p id="ex-pool" class="muted small" role="status"></p>
                <details id="ex-topics" hidden>
                    <summary><?= tr(['en' => 'Only some topics', 'it' => 'Solo alcuni argomenti']) ?></summary>
                    <div id="ex-topic-list" class="ex-topics"></div>
                </details>
                <div class="ex-nums">
                    <label><?= tr(['en' => 'Closed questions', 'it' => 'Domande chiuse']) ?> <select name="closed"><option>0</option><option>5</option><option selected>10</option><option>15</option><option>20</option></select></label>
                    <label><?= tr(['en' => 'Open questions', 'it' => 'Domande aperte']) ?> <select name="open"><option>0</option><option>1</option><option selected>2</option><option>3</option><option>4</option><option>6</option></select></label>
                    <label><?= tr(['en' => 'Minutes', 'it' => 'Minuti']) ?> <select name="minutes"><option>10</option><option>20</option><option selected>30</option><option>45</option><option>60</option><option>90</option><option>120</option></select></label>
                </div>
                <div><button><?= tr(['en' => 'Start', 'it' => 'Inizia']) ?></button></div>
                <p class="muted small"><?= tr(['en' => 'The time starts at once and goes on even if you close the page; your answers are saved while you write. Open answers are corrected by Google\'s AI, which receives them without your name: do not write personal data. Only you can see your tests.', 'it' => 'Il tempo parte subito e continua anche se chiudi la pagina; le risposte si salvano mentre scrivi. Le risposte aperte le corregge l\'AI di Google, che le riceve senza il tuo nome: non scrivere dati personali. Le tue verifiche le vedi solo tu.']) ?></p>
            </form>
            <section id="ex-past" class="card" hidden>
                <h2><?= tr(['en' => 'Your tests', 'it' => 'Le tue verifiche']) ?></h2>
                <ul id="ex-list" class="plain"></ul>
            </section>
        </div>
        <div id="ex-run" hidden></div>
    </main>
</body>
</html>
