<?php
// public/desktop.php — the small operating system: the list of its apps on the left, their windows on the right (js/window_manager.js, css/os.css).
// On a phone the list is the first screen and an app takes the whole screen. The menu people land on is index.php.
require_once __DIR__ . '/includes/head.php';
require_once __DIR__ . '/api/database.php';
require_once __DIR__ . '/includes/home-access.php';

initSession();
require_once __DIR__ . '/includes/scrivania.php';

$isLoggedIn = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$activeUsername = $_SESSION['username'] ?? 'GUEST';
$isAdmin = !empty($_SESSION['is_admin']);

// Book Reader / dossier permissions (admin automatically granted access)
$access = homeAccess();
$canReadBooks = $access['books'];
$canViewResume = $access['resume'];
// APP_VERSION, BUILD_DATE and BUILD_HASH come from includes/head.php (version.php in the project root).

// The apps: id => [icon, name, what it is for (shown under the name on a phone)]. Each one has its window below; the "tb-" button opens it.
$APPS = [
    'win-terminal'  => ['os', tt('Terminal', 'Terminale'), tt('Commands, small games, secrets', 'Comandi, giochini, segreti')],
    'win-chatfeed'  => ['dialect', 'Chat', tt('Talk with whoever is here', 'Parla con chi c’è')],
    'win-dm'        => ['mail', tt('Messages', 'Messaggi'), tt('Private, one to one', 'Privati, a due')],
    'win-guestbook' => ['wall', tt('Wall', 'Bacheca'), tt('Leave your signature', 'Lascia la tua firma')],
    'win-msgbox'    => ['send', tt('Write to the admin', 'Scrivi all’admin'), tt('Only the admin reads it', 'Lo legge solo chi gestisce il sito')],
    'win-status'    => ['stats', tt('Server status', 'Stato del server'), tt('Is everything working?', 'Funziona tutto?')],
    'win-vault'     => ['lock', tt('Vault', 'Cassaforte'), tt('For whoever finds the keys', 'Per chi trova le chiavi')],
    'win-look'      => ['look', tt('Appearance', 'Aspetto'), tt('Background, colours, 1999 mode', 'Sfondo, colori, modalità 1999')],
];
if (!$isLoggedIn) unset($APPS['win-dm']);

$LINKS = array_filter([
    $canViewResume ? ['pages/resume.php', 'project', 'Dossier'] : null,
    $canReadBooks ? ['pages/reader.php', 'books', tt('Book reader', 'Libri')] : null,
    $isAdmin ? ['pages/stats.php', 'stats', tt('Statistics', 'Statistiche')] : null,
]);

/** The opening of a window, up to its title bar: $style is where it opens. The JavaScript moves, resizes and remembers it. */
function osWindow(string $id, string $style, bool $open = false): void {
    global $APPS;
    $name = $APPS[$id][1];
    $btn = fn(string $class, string $label, string $path) => '<button type="button" class="win-btn ' . $class . '" aria-label="' . $label . ': ' . $name . '" title="' . $label . '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' . $path . '"/></svg></button>';
    echo '<section id="' . $id . '" class="cyber-panel draggable-window' . ($open ? '' : ' hidden') . '" style="' . $style . '" aria-label="' . $name . '">'
        . '<div class="window-header">' . $btn('win-btn-back', tt('Back', 'Indietro'), 'M15 5l-7 7 7 7') . '<span>' . $name . '</span><div class="win-controls">'
        . $btn('win-btn-max', tt('Maximize', 'Ingrandisci'), 'M5 5h14v14H5z') . $btn('win-btn-close', tt('Close', 'Chiudi'), 'M6 6l12 12M18 6L6 18') . '</div></div>';
}
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta name="theme-color" content="#fffaf3">
    <?= deskHead('') ?>
    <?php renderHead(tt('Operating system — Talvera', 'Sistema operativo — Talvera'), false); ?>
    <link rel="stylesheet" href="css/os.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/retro1999.css?v=<?= APP_VERSION ?>">
    <script src="js/retro1999.js?v=<?= APP_VERSION ?>"></script>
    <?= socialMeta('vector-box', tt('A small operating system in your browser: terminal, chat, private messages, a wall to sign.', 'Un piccolo sistema operativo nel browser: terminale, chat, messaggi privati, una bacheca da firmare.'), '/desktop.php', '/assets/og/desktop.jpg') ?>
</head>
<body class="home">
    <canvas id="canvas" aria-hidden="true"></canvas>
    <?= deskBar('', pageLang(), '') ?>

    <nav class="launcher" aria-label="<?= tt('Apps', 'App') ?>">
        <h1><?= tt('Operating system', 'Sistema operativo') ?></h1>
        <?php foreach ($APPS as $id => [$icon, $name, $what]): $open = in_array($id, ['win-terminal', 'win-chatfeed'], true); ?>
            <button type="button" class="taskbar-btn<?= $open ? ' active' : '' ?>" id="tb-<?= $id ?>" aria-pressed="<?= $open ? 'true' : 'false' ?>"><?= deskIcon($icon) ?><span><?= $name ?><small><?= $what ?></small></span><?= $id === 'win-dm' ? '<b class="unread-badge" role="img" hidden></b>' : '' ?></button>
        <?php endforeach; ?>
        <?php foreach ($LINKS as [$href, $icon, $name]): ?>
            <a class="os-link" href="<?= $href ?>"><?= deskIcon($icon) ?><span><?= $name ?></span></a>
        <?php endforeach; ?>
        <p class="os-foot"><?= APP_VERSION ?>-<?= BUILD_HASH ?> (<?= BUILD_DATE ?>) <a href="pages/credits.php">ciao zuffi</a></p>
    </nav>

    <main class="desktop-viewport">
        <?php osWindow('win-terminal', 'top: 20px; left: 20px; width: min(560px, 100% - 40px); height: 440px;', true); ?>
            <div class="terminal-box auth-terminal" id="guest-term-box">
                <div id="guest-term-log">
                    <p class="term-accent">>_ <?= tt('public_node initialized...', 'public_node avviato...') ?></p>
                    <p class="term-muted">>_ <?= tt('establishing secure handshake...', 'handshake sicuro in corso...') ?></p>
                    <p class="term-white">>_ <?= tt('connection stable. Type \'help\' for commands.', 'connessione stabile. Scrivi \'help\' per i comandi.') ?></p>
                </div>
                <div class="terminal-input-line clean-input-line">
                    <span class="prompt-symbol"><?php echo htmlspecialchars($activeUsername); ?>@vector-box:~$</span>
                    <input type="text" id="guest-cmd-input" class="terminal-input" autocomplete="off" autocapitalize="off" spellcheck="false" name="terminal_command_input" aria-label="<?= tt('Terminal command', 'Comando del terminale') ?>">
                </div>
            </div>
        </section>

        <?php osWindow('win-chatfeed', 'top: 20px; left: min(600px, 100% - 340px); width: max(320px, min(620px, 100% - 620px)); height: calc(100% - 44px);', true); ?>
            <div class="chat-tab-bar" id="chat-room-tabs"></div>
            <div class="window-content-inner" id="feed-term-box">
                <div id="uplink-chat-log"></div>
                <div class="os-row">
                    <input type="text" id="chat-feed-input" maxlength="500" placeholder="<?= tt('Write a message', 'Scrivi un messaggio') ?>" aria-label="<?= tt('Message for the chat', 'Messaggio per la chat') ?>" autocomplete="off">
                    <button type="button" id="chat-send-btn" class="btn"><?= tt('Send', 'Invia') ?></button>
                </div>
            </div>
        </section>

        <?php osWindow('win-msgbox', 'top: 90px; left: 110px; width: 480px; height: 320px;'); ?>
            <div class="window-content-inner">
                <label for="public-msg-input"><?= tt('Only the admin reads this message. If you want an answer, say how to reach you.', 'Questo messaggio lo legge solo chi gestisce il sito. Se vuoi una risposta, scrivi come contattarti.') ?></label>
                <textarea id="public-msg-input"></textarea>
                <button id="public-send-btn" type="button" class="btn"><?= tt('Send', 'Invia') ?></button>
                <div id="public-msg-status" class="os-status" role="status"></div>
            </div>
        </section>

        <?php osWindow('win-vault', 'top: 110px; left: 130px; width: 460px; height: 300px;'); ?>
            <div class="window-content-inner">
                <label for="vault-key-input"><?= tt('There are keys hidden around the site. Found one? Try it here.', 'Nel sito sono nascoste delle chiavi. Ne hai trovata una? Provala qui.') ?></label>
                <div class="os-row">
                    <input type="text" id="vault-key-input" autocomplete="off" spellcheck="false">
                    <button type="button" id="vault-unlock-btn" class="btn"><?= tt('Open', 'Apri') ?></button>
                </div>
                <div id="vault-output" class="os-status" role="status"></div>
            </div>
        </section>

        <?php osWindow('win-status', 'top: 50px; left: 70px; width: 380px; height: 340px;'); ?>
            <div class="window-content-inner">
                <div id="status-body"><span class="term-muted"><?= tt('Asking the server…', 'Chiedo al server…') ?></span></div>
            </div>
        </section>

        <?php osWindow('win-guestbook', 'top: 70px; left: 90px; width: 540px; height: 420px;'); ?>
            <div class="window-content-inner">
                <div id="guestbook-ticker" aria-hidden="true"></div>
                <div id="guestbook-list"></div>
                <div class="os-row">
                    <input type="text" id="guestbook-input" maxlength="200" placeholder="<?= tt('Your signature, at most 200 characters', 'La tua firma, al massimo 200 caratteri') ?>" aria-label="<?= tt('Your signature', 'La tua firma') ?>" autocomplete="off">
                    <button type="button" id="guestbook-sign-btn" class="btn"><?= tt('Sign', 'Firma') ?></button>
                </div>
                <div id="guestbook-status" class="os-status" role="status"></div>
            </div>
        </section>

        <?php if ($isLoggedIn): osWindow('win-dm', 'top: 40px; left: 60px; width: 660px; height: 460px;'); ?>
            <div class="window-content-inner dm-layout">
                <aside class="dm-side">
                    <input type="text" id="dm-search" class="dm-input" placeholder="<?= tt('Find a user...', 'Cerca un utente...') ?>" aria-label="<?= tt('Find a user', 'Cerca un utente') ?>" autocomplete="off" maxlength="32">
                    <div id="dm-search-results" class="dm-results"></div>
                    <div id="dm-convs" class="dm-convs"></div>
                    <button type="button" id="dm-options-btn" class="btn quiet"><?= tt('Options', 'Opzioni') ?></button>
                </aside>
                <section class="dm-main">
                    <div class="dm-head">
                        <button type="button" id="dm-back" class="btn quiet dm-back"><?= tt('All', 'Tutte') ?></button>
                        <span id="dm-with" class="term-muted"><?= tt('Select a conversation', 'Scegli una conversazione') ?></span>
                        <button type="button" id="dm-block" class="btn quiet dm-block hidden"><?= tt('Block', 'Blocca') ?></button>
                    </div>
                    <details id="dm-state" class="dm-state" hidden><summary></summary><p></p><output id="dm-number" class="dm-number"></output></details>
                    <div id="dm-alert" class="dm-alert" role="alert" hidden></div>
                    <div id="dm-thread" class="dm-thread"></div>
                    <div id="dm-note" class="dm-note" role="status"></div>
                    <form id="dm-form" class="dm-form hidden">
                        <textarea id="dm-text" class="dm-input" rows="2" maxlength="1000" aria-label="<?= tt('Message', 'Messaggio') ?>" placeholder="<?= tt('Write a message', 'Scrivi un messaggio') ?>"></textarea>
                        <button type="submit" class="btn"><?= tt('Send', 'Invia') ?></button>
                    </form>
                </section>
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
            </div>
        </section>
        <?php endif; ?>

        <?php osWindow('win-look', 'top: 30px; left: 50px; width: 400px; height: 440px;'); ?>
            <div class="window-content-inner">
                <label class="os-opt"><span><?= tt('Matrix background', 'Sfondo Matrix') ?></span><input type="checkbox" id="matrix-toggle"></label>
                <label class="os-opt"><span><?= tt('Speed of the background', 'Velocità dello sfondo') ?></span><input type="range" id="matrix-speed-slider" min="10" max="70" value="45"></label>
                <label class="os-opt"><span><?= tt('Colours of the terminal', 'Colori del terminale') ?></span><select id="rice-selector"><?php echo systemThemeOptions(savedAccountTheme()); ?></select></label>
                <label class="os-opt"><span><?= tt('See-through terminal', 'Terminale trasparente') ?></span><input type="checkbox" id="glass-toggle"></label>
                <label class="os-opt"><span><?= tt('Old monitor lines', 'Righe da vecchio monitor') ?></span><input type="checkbox" id="scanline-toggle"></label>
                <label class="os-opt"><span><?= tt('1999 mode', 'Modalità 1999') ?></span><input type="checkbox" id="retro-toggle"></label>
            </div>
        </section>
    </main>
</body>
</html>
