<?php
// public/pages/chat.php — the chat of the rooms and the private messages in one app (js/chat.js, css/chat.css).
// #room/<id> a room, #dm the people, #dm/<user name> one conversation. Without an account: the rooms only. It also opens inside a window of the desktop.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/database.php';

initSession();
require_once __DIR__ . '/../includes/scrivania.php';
header('X-Robots-Tag: noindex');

$in = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$files = ['js/csrf.js', 'js/i18n.js', 'js/i18n-ui.js', 'js/chat.js', 'js/dm-cifra.js', 'css/chat.css'];
$v = max(array_map(fn($f) => (int)@filemtime(__DIR__ . '/../' . $f), $files));
$js = fn(string $f) => '<script src="../js/' . $f . '.js?v=' . $v . '"' . ($f === 'csrf' || str_starts_with($f, 'i18n') ? '' : ' defer') . '></script>';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <meta name="description" content="<?= tt('Talk in the rooms or in private, in one place.', 'Parla nelle stanze o in privato, in un posto solo.') ?>">
    <title><?= tt('Chat', 'Chat') ?> — Talvera</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/chat.css?v=<?= $v ?>">
    <?= $js('csrf') ?>
    <?= $js('i18n') ?>
    <?= $js('i18n-ui') ?>
    <?= $in ? $js('dm-cifra') : '' ?>
    <?= $js('chat') ?>
</head>
<body class="cx-page" data-base="../" data-in="<?= $in ? '1' : '0' ?>">
    <?= deskBar('../', pageLang(), 'chat') ?>

    <div class="cx" id="cx">
        <aside class="cx-side" aria-label="<?= tt('Conversations', 'Conversazioni') ?>">
            <h1><?= tt('Chat', 'Chat') ?></h1>
            <input type="search" id="cx-search" class="cx-field" maxlength="32" autocomplete="off" placeholder="<?= tt('Find a person or a room', 'Cerca una persona o una stanza') ?>" aria-label="<?= tt('Find a person or a room', 'Cerca una persona o una stanza') ?>">
            <div class="cx-lists">
                <h2><?= tt('Rooms', 'Stanze') ?></h2>
                <div id="cx-rooms" class="cx-list"></div>
                <h2 id="cx-people-h"><?= tt('People', 'Persone') ?></h2>
                <?php if ($in): ?>
                    <div id="cx-people" class="cx-list"></div>
                <?php else: ?>
                    <p class="cx-login"><a href="login.php?next=chat.php"><?= tt('Log in for private messages', 'Accedi per i messaggi privati') ?></a></p>
                <?php endif; ?>
            </div>
        </aside>

        <section class="cx-conv" id="cx-conv" aria-label="<?= tt('Conversation', 'Conversazione') ?>">
            <p class="cx-empty" id="cx-empty"><?= tt('Choose a conversation', 'Scegli una conversazione') ?></p>
            <div class="cx-open" id="cx-open" hidden>
                <header class="cx-head">
                    <button type="button" id="cx-back" class="cx-icon back-round" aria-label="<?= tt('Back to the list', 'Torna all’elenco') ?>"><?= deskIcon('back') ?></button>
                    <h2 id="cx-title" translate="no"></h2>
                    <div class="cx-menu" id="cx-menu-box" hidden>
                        <button type="button" id="cx-more" class="cx-icon" aria-label="<?= tt('Actions', 'Azioni') ?>" aria-haspopup="true" aria-expanded="false" aria-controls="cx-menu"><?= deskIcon('more') ?></button>
                        <div id="cx-menu" class="cx-pop" role="menu" hidden>
                            <button type="button" role="menuitem" id="dm-block" class="cx-mi" hidden><?= tt('Block', 'Blocca') ?></button>
                            <button type="button" role="menuitem" id="dm-options-btn" class="cx-mi"><?= tt('Options', 'Opzioni') ?></button>
                        </div>
                    </div>
                </header>
                <details id="dm-state" class="dm-state" hidden><summary></summary><p></p><output id="dm-number" class="dm-number"></output></details>
                <div id="dm-alert" class="dm-alert" role="alert" hidden></div>
                <div id="cx-log" class="cx-log" role="log" tabindex="0" aria-label="<?= tt('Messages', 'Messaggi') ?>"></div>
                <div id="cx-status" class="cx-status" hidden><span id="cx-online"></span> <span id="cx-typing"></span></div>
                <div id="dm-note" class="dm-note" role="status"></div>
                <div id="cx-replying" class="chat-replying" hidden></div>
                <form id="cx-form" class="cx-form">
                    <textarea id="cx-text" rows="1" aria-label="<?= tt('Message', 'Messaggio') ?>" placeholder="<?= tt('Write a message', 'Scrivi un messaggio') ?>"></textarea>
                    <button type="submit" class="btn"><?= tt('Send', 'Invia') ?></button>
                </form>
            </div>
        </section>
    </div>

    <?php if ($in): ?>
    <dialog id="dm-options" class="dm-dialog" aria-labelledby="dm-options-h">
        <h2 id="dm-options-h"><?= tt('Private messages: options', 'Messaggi privati: opzioni') ?></h2>
        <h3><?= tt('Blocked people', 'Persone bloccate') ?></h3>
        <ul id="dm-blocked"></ul>
        <h3><?= tt('End-to-end encryption', 'Cifratura da un capo all’altro') ?></h3>
        <p><?= tt('Only you and the other person can read the messages: the site keeps them closed. It works in a conversation when both of you have switched it on.', 'I messaggi li leggete solo tu e l’altra persona: il sito li conserva chiusi. In una conversazione vale quando l’avete attivata tutti e due.') ?></p>
        <div id="dm-enc"></div>
        <details class="dm-limits">
            <summary><?= tt('What it does not do', 'Che cosa non fa') ?></summary>
            <ul>
                <li><?= tt('The server still knows who writes to whom, when, and how long the message is.', 'Il server sa comunque chi scrive a chi, quando e quanto è lungo il messaggio.') ?></li>
                <li><?= tt('Whoever runs the site could change the code of this page and read what you write from then on. If you cannot accept that, use an app made for this.', 'Chi controlla il sito potrebbe cambiare il codice di questa pagina e leggere quello che scrivi da quel momento. Se non puoi accettarlo, usa un’app fatta apposta.') ?></li>
                <li><?= tt('Without the recovery phrase the old messages do not open on another phone or browser, and nobody can give it back to you.', 'Senza la frase di recupero i messaggi vecchi non si aprono su un altro telefono o browser, e nessuno può ridartela.') ?></li>
                <li><?= tt('Whoever gets your key can also read the messages of the past (there is no “forward secrecy”).', 'Chi ottiene la tua chiave può leggere anche i messaggi passati (non c’è “segretezza in avanti”).') ?></li>
                <li><?= tt('The key stays in this browser: on a computer you share, do not switch it on.', 'La chiave resta in questo browser: su un computer condiviso non attivarla.') ?></li>
                <li><?= tt('The messages written before stay as they were: the server can read them.', 'I messaggi scritti prima restano com’erano: il server li può leggere.') ?></li>
            </ul>
        </details>
        <button type="button" id="dm-options-close" class="btn"><?= tt('Close', 'Chiudi') ?></button>
    </dialog>
    <?php endif; ?>
</body>
</html>
