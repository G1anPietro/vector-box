<?php
// public/pages/partita.php — one match by turns (?id=): the board of the "Table for two" drawn by js/tavolo/game.js, fed by js/partita.js.
require_once __DIR__ . '/../includes/head.php';
initSession();
if (empty($_SESSION['user_id'])) { header('Location: login.php?next=partite.php'); exit(); }
header('Cache-Control: no-store');
$it = pageLang() === 'it';
$v = fn(string $f) => '../' . $f . '?v=' . (int)@filemtime(__DIR__ . '/../' . $f);
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#25203a">
    <meta name="color-scheme" content="dark">
    <meta name="robots" content="noindex">
    <title><?= $it ? 'Partita a turni' : 'Match by turns' ?> — Talvera</title>
    <link rel="icon" href="../assets/tavolo/icon.svg?v=1" type="image/svg+xml">
    <?php foreach (['css/spia.css', 'css/dama.css', 'css/tavolo.css'] as $f): ?><link rel="stylesheet" href="<?= $v($f) ?>">
    <?php endforeach; ?>
    <?php foreach (['js/csrf.js', 'js/spia/i18n.js', 'js/dama-regole.js', 'js/dama-campo.js', 'js/tavolo/texts.js', 'js/tavolo/game.js', 'js/partita.js'] as $f): ?><script src="<?= $v($f) ?>" defer></script>
    <?php endforeach; ?>
    <?= visitScript('../') ?>
</head>
<body class="by-turns">
    <div id="app">
        <header class="topbar">
            <a class="icon-btn back-btn" href="partite.php" aria-label="<?= $it ? 'Le tue partite' : 'Your matches' ?>">←</a>
            <h1 class="brand"><span id="title"><?= $it ? 'Partita a turni' : 'Match by turns' ?></span></h1>
        </header>
        <main class="view">
            <div id="board" class="stack"></div>
            <p id="msg" class="center" role="status"></p>
        </main>
    </div>
    <dialog id="ask" class="modal"><form method="dialog"><p></p><div class="tv-row"><button class="btn" value="no"><?= $it ? 'Annulla' : 'Cancel' ?></button><button class="btn danger" value="yes"></button></div></form></dialog>
</body>
</html>
