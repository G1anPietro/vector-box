<?php
// public/pages/chat.php — the public rooms, the private messages and the groups in one app (js/chat.js, css/chat.css).
// #room/<id> a room, #dm the people, #dm/<user name> one conversation, #group/<id> a group. Without an account: the rooms only. It also opens inside a window of the desktop.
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
    <meta name="description" content="<?= tt('Talk in the public rooms, in private or in a group of yours, in one place.', 'Parla nelle stanze pubbliche, in privato o in un gruppo tuo, in un posto solo.') ?>">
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
            <div class="cx-tabs" role="tablist" aria-label="<?= tt('What to show', 'Che cosa mostrare') ?>">
                <button type="button" role="tab" id="cx-tab-people" aria-controls="cx-panel-people" aria-selected="false" tabindex="-1"><span><?= tt('People', 'Persone') ?></span> <b class="unread-badge" hidden></b></button>
                <button type="button" role="tab" id="cx-tab-rooms" aria-controls="cx-panel-rooms" aria-selected="true"><span><?= tt('Public rooms', 'Stanze pubbliche') ?></span> <b class="unread-badge" hidden></b></button>
            </div>
            <div class="cx-panel" role="tabpanel" id="cx-panel-people" aria-labelledby="cx-tab-people" hidden>
                <?php if ($in): ?>
                    <input type="search" id="cx-search" class="cx-field" maxlength="40" autocomplete="off" placeholder="<?= tt('Find a person or a group', 'Cerca una persona o un gruppo') ?>" aria-label="<?= tt('Find a person or a group', 'Cerca una persona o un gruppo') ?>">
                    <button type="button" id="cx-newgroup" class="cx-new"><?= deskIcon('group') ?> <?= tt('New group', 'Nuovo gruppo') ?></button>
                    <div id="cx-people" class="cx-list"></div>
                <?php else: ?>
                    <p class="cx-login"><?= tt('With an account you write in private and make groups with the people you choose.', 'Con un account scrivi in privato e crei gruppi con le persone che scegli tu.') ?></p>
                    <p class="cx-login"><a href="login.php?next=chat.php"><?= tt('Log in for private messages', 'Accedi per i messaggi privati') ?></a></p>
                <?php endif; ?>
            </div>
            <div class="cx-panel" role="tabpanel" id="cx-panel-rooms" aria-labelledby="cx-tab-rooms">
                <p class="cx-login"><?= tt('Everybody can read here, also without an account.', 'Qui leggono tutti, anche senza account.') ?></p>
                <div id="cx-rooms" class="cx-list"></div>
            </div>
        </aside>

        <section class="cx-conv" id="cx-conv" aria-label="<?= tt('Conversation', 'Conversazione') ?>">
            <p class="cx-empty" id="cx-empty"><?= tt('Choose a conversation', 'Scegli una conversazione') ?></p>
            <div class="cx-open" id="cx-open" hidden>
                <header class="cx-head">
                    <button type="button" id="cx-back" class="cx-icon back-round" aria-label="<?= tt('Back to the list', 'Torna all’elenco') ?>"><?= deskIcon('back') ?></button>
                    <h2 id="cx-title" translate="no"></h2>
                    <button type="button" id="cx-ginfo" class="cx-people-btn" aria-haspopup="dialog" hidden><?= deskIcon('group') ?> <span></span></button>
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
                    <div class="cx-menu" id="cx-plus-box">
                        <button type="button" id="cx-plus" class="cx-icon" aria-label="<?= tt('Add something to the conversation', 'Aggiungi qualcosa alla conversazione') ?>" aria-haspopup="true" aria-expanded="false" aria-controls="cx-plus-menu"><svg class="di" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>
                        <div id="cx-plus-menu" class="cx-pop up" role="menu" hidden>
                            <button type="button" role="menuitem" id="cx-poll-btn" class="cx-mi"><?= deskIcon('stats') ?> <?= tt('Poll', 'Sondaggio') ?></button>
                        </div>
                    </div>
                    <textarea id="cx-text" rows="1" aria-label="<?= tt('Message', 'Messaggio') ?>" placeholder="<?= tt('Write a message', 'Scrivi un messaggio') ?>"></textarea>
                    <button type="submit" class="btn"><?= tt('Send', 'Invia') ?></button>
                </form>
            </div>
        </section>
    </div>

    <dialog id="cx-poll" class="dm-dialog" aria-labelledby="cx-poll-h">
        <form id="cx-poll-form" class="cx-dform">
            <h2 id="cx-poll-h"><?= tt('New poll', 'Nuovo sondaggio') ?></h2>
            <label><?= tt('Question', 'Domanda') ?><input type="text" id="cx-poll-q" class="cx-input" maxlength="150" required autocomplete="off" placeholder="<?= tt('Pizza or sushi?', 'Pizza o sushi?') ?>"></label>
            <fieldset id="cx-poll-choices"><legend><?= tt('Choices', 'Scelte') ?></legend></fieldset>
            <button type="button" id="cx-poll-add" class="btn quiet"><?= tt('Add a choice', 'Aggiungi una scelta') ?></button>
            <p class="cx-hint"><?= tt('One vote each, only with an account, and it can be changed. The others see the totals, not who voted what.', 'Un voto a testa, solo con un account, e si può cambiare. Gli altri vedono i totali, non chi ha votato cosa.') ?></p>
            <p id="cx-poll-out" class="cx-err" role="alert"></p>
            <div class="cx-btns"><button type="submit" class="btn"><?= tt('Send the poll', 'Invia il sondaggio') ?></button><button type="button" class="btn quiet" data-close><?= tt('Cancel', 'Annulla') ?></button></div>
        </form>
    </dialog>

    <?php if ($in): ?>
    <template id="cx-gicon"><?= deskIcon('group') ?></template>
    <dialog id="cx-group" class="dm-dialog" aria-labelledby="cx-group-h">
        <form id="cx-group-form" class="cx-dform">
            <h2 id="cx-group-h"><?= tt('New group', 'Nuovo gruppo') ?></h2>
            <label><?= tt('Name of the group', 'Nome del gruppo') ?><input type="text" id="cx-group-name" class="cx-input" maxlength="40" required autocomplete="off"></label>
            <div id="cx-group-find"></div>
            <ul id="cx-group-picked" translate="no" aria-label="<?= tt('People in the new group', 'Persone nel nuovo gruppo') ?>"></ul>
            <p class="cx-hint"><?= tt('Up to 50 people. You can add others later: whoever comes in sees everything written before too.', 'Fino a 50 persone. Puoi aggiungerne altre anche dopo: chi entra vede anche tutto quello che è stato scritto prima.') ?></p>
            <p id="cx-group-out" class="cx-err" role="alert"></p>
            <div class="cx-btns"><button type="submit" class="btn"><?= tt('Create the group', 'Crea il gruppo') ?></button><button type="button" class="btn quiet" data-close><?= tt('Cancel', 'Annulla') ?></button></div>
        </form>
    </dialog>
    <dialog id="cx-info" class="dm-dialog" aria-labelledby="cx-info-h">
        <h2 id="cx-info-h" translate="no"></h2>
        <p class="cx-hint"><?= tt('Only the people of the group can read here. The messages are not end-to-end encrypted: whoever runs the server could technically read them, but there is no page or button to do it. If you report a message, the administrators see that one only.', 'Qui leggono solo le persone del gruppo. I messaggi non sono cifrati da un capo all’altro: chi gestisce il server tecnicamente potrebbe leggerli, ma non esiste una pagina o un pulsante per farlo. Se segnali un messaggio, gli amministratori vedono solo quello.') ?></p>
        <div id="cx-owner" hidden>
            <form id="cx-rename" class="cx-inline"><label><?= tt('Name of the group', 'Nome del gruppo') ?><input type="text" id="cx-rename-name" class="cx-input" maxlength="40" required autocomplete="off"></label><button type="submit" class="btn"><?= tt('Rename', 'Rinomina') ?></button></form>
            <div id="cx-info-find"></div>
            <p class="cx-hint"><?= tt('Whoever comes in sees everything written before too.', 'Chi entra vede anche tutto quello che è stato scritto prima.') ?></p>
        </div>
        <p id="cx-info-out" class="cx-err" role="alert"></p>
        <h3><?= tt('People', 'Persone') ?> <span id="cx-info-n"></span></h3>
        <ul id="cx-info-people"></ul>
        <div class="cx-btns"><button type="button" class="btn" data-close><?= tt('Close', 'Chiudi') ?></button><button type="button" id="cx-leave" class="btn quiet"><?= tt('Leave the group', 'Esci dal gruppo') ?></button><button type="button" id="cx-drop" class="btn quiet" hidden><?= tt('Delete the group', 'Elimina il gruppo') ?></button></div>
    </dialog>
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
