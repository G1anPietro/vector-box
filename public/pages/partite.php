<?php
// public/pages/partite.php — matches by turns against a friend: whose turn it is, the challenges, a new one (js/partite.js, api/partite.php).
// ?sfida=<code> = somebody's open challenge. Without an account the page explains what it is and sends to the log in.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';

$it = pageLang() === 'it';
$in = !empty($_SESSION['user_id']);
$invited = isset($_GET['sfida']);
$v = fn(string $f) => '../' . $f . '?v=' . (int)@filemtime(__DIR__ . '/../' . $f);
$title = ($it ? 'Partite a turni' : 'Matches by turns') . ' — Talvera';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $title ?></title>
    <?= socialMeta($title, $it ? 'Tris, Forza 4, Memory, dama e scacchi contro un amico, una mossa quando hai tempo. Gratis, dal browser.' : 'Tic-tac-toe, Connect Four, Memory, draughts and chess against a friend, a move whenever you have time. Free, in the browser.', '/pages/partite.php') ?>
    <link rel="icon" href="../assets/tavolo/icon.svg?v=1" type="image/svg+xml">
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="<?= $v('css/partite.css') ?>">
    <script src="<?= $v('js/csrf.js') ?>"></script>
    <script src="<?= $v('js/partite.js') ?>" defer></script>
</head>
<body>
    <?= deskBar('../', pageLang(), 'games') ?>

    <main class="doc matches win"><?= deskTitle($it ? 'partite a turni' : 'matches by turns') ?><div class="in">
        <h1><?= $it ? 'Partite a turni' : 'Matches by turns' ?></h1>
        <p class="muted"><?= $it ? 'Una mossa quando hai tempo. Chi non muove per 7 giorni perde.' : 'A move whenever you have time. Whoever does not move for 7 days loses.' ?></p>
        <?php if (!$in): ?>
        <p><?= $invited ? ($it ? 'Un amico ti ha sfidato. Per giocare serve un account: un nome e una password, senza e-mail.' : 'A friend challenges you. To play you need an account: a name and a password, no e-mail.')
            : ($it ? 'Tris, Forza 4, Memory, dama e scacchi contro un amico. Serve un account, per sapere di chi è il turno: un nome e una password, senza e-mail.' : 'Tic-tac-toe, Connect Four, Memory, draughts and chess against a friend. You need an account, so that the site knows whose turn it is: a name and a password, no e-mail.') ?></p>
        <p><a class="cta" href="login.php?mode=register&amp;next=partite.php"><?= $it ? 'Crea un account' : 'Create an account' ?></a> <a class="cta secondary" href="login.php?next=partite.php"><?= $it ? 'Ho già un account' : 'I have an account' ?></a></p>
        <p><a href="tavolo.html"><?= $it ? 'Siete liberi adesso? Giocate subito, senza account' : 'Both free now? Play at once, with no account' ?></a></p>
        <?php else: ?>
        <section id="invite" hidden><h2></h2><button type="button" class="btn"><?= $it ? 'Gioca' : 'Play' ?></button></section>
        <section id="turn" hidden><h2><?= $it ? 'Tocca a te' : 'Your turn' ?></h2><ul></ul></section>
        <section id="asked" hidden><h2><?= $it ? 'Ti hanno sfidato' : 'They challenge you' ?></h2><ul></ul></section>
        <section id="waiting" hidden><h2><?= $it ? 'Aspetti l’altro' : 'Waiting for the other' ?></h2><ul></ul></section>

        <h2><?= $it ? 'Nuova sfida' : 'New challenge' ?></h2>
        <form id="new">
            <fieldset><legend class="sr"><?= $it ? 'Gioco' : 'Game' ?></legend>
            <?php foreach (['tris' => ['Tris', 'Tic-tac-toe'], 'forza4' => ['Forza 4', 'Connect Four'], 'memory' => ['Memory', 'Memory'], 'dama' => ['Dama', 'Draughts'], 'scacchi' => ['Scacchi', 'Chess']] as $k => $n): ?>
                <label><input type="radio" name="kind" value="<?= $k ?>"<?= $k === 'tris' ? ' checked' : '' ?>><?= $n[$it ? 0 : 1] ?></label>
            <?php endforeach; ?>
            </fieldset>
            <label class="to" for="to"><?= $it ? 'Nome utente dell’amico' : 'Your friend’s username' ?></label>
            <div class="send">
                <input id="to" name="to" list="names" maxlength="50" autocomplete="off" autocapitalize="none" spellcheck="false">
                <button class="btn" type="submit"><?= $it ? 'Sfida' : 'Challenge' ?></button>
                <button class="btn quiet" type="submit" name="link"><?= $it ? 'Sfida con un link' : 'Challenge with a link' ?></button>
            </div>
            <datalist id="names"></datalist>
        </form>
        <p id="msg" role="status"></p>
        <?= noticesBox('../', 'on') ?>
        <section id="ended" hidden><h2><?= $it ? 'Finite' : 'Ended' ?></h2><ul></ul></section>
        <?php endif; ?>
    </div></main>

    <footer class="foot">
        <a href="giochi.php"><?= $it ? 'Tutti i giochi' : 'All the games' ?></a>
        <a href="tavolo.html"><?= $it ? 'Tavolo per due' : 'Table for two' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
