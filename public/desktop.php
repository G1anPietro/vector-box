<?php
// public/desktop.php — the small operating system: icons, windows (js/window_manager.js), a bar with the open windows, a menu and the clock (js/os.js), css/os.css.
// Four styles (Appearance): Talvera, Cyberpunk (the first look of the site) and Frutiger Aero (css/os-stili.css), 1999. The pages of the site open inside windows.
// On a phone the icons are the home screen, the bar is at the top and an app takes the whole screen. The menu people land on is index.php.
define('VB_FILES_PAGE', true);   // sounds and videos of the visitor (sendPageSecurityHeaders())
require_once __DIR__ . '/includes/head.php';
require_once __DIR__ . '/api/database.php';
require_once __DIR__ . '/includes/home-access.php';

initSession();
require_once __DIR__ . '/includes/scrivania.php';
header('Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()');   // js/os-registratore.js: asked for only when somebody presses Record

$isLoggedIn = !empty($_SESSION['username']) && !str_starts_with($_SESSION['username'], 'guest_');
$activeUsername = $_SESSION['username'] ?? 'GUEST';

$access = homeAccess();   // what this visitor may see: the pages check it again
// APP_VERSION, BUILD_DATE and BUILD_HASH come from includes/head.php (version.php in the project root).

// The apps: id => [icon, name, where the window opens, page, true = a window without an icon]. With a page the window shows that page of the site; the others are written below.
$APPS = [
    'win-terminal'  => ['os', tt('Terminal', 'Terminale'), 'top: 24px; left: 330px; width: min(620px, 100% - 350px); height: 420px;'],
    'win-chat'      => ['dialect', 'Chat', 'top: 60px; left: 300px; width: 860px; height: 560px;', 'pages/chat.php'],
    'win-mail'      => $access['mail'] ? ['mail', tt('Mail', 'Posta'), 'top: 36px; left: 260px; width: 1000px; height: 600px;', 'pages/mail.php'] : null,
    'win-files'     => ['project', 'File', 'top: 70px; left: 300px; width: 860px; height: 460px;'],
    'win-send'      => ['forward', tt('Send', 'Manda'), 'top: 40px; left: 340px; width: 720px; height: 560px;', 'pages/manda.php'],
    'win-pad'       => ['pad', tt('Notepad', 'Blocco note'), 'top: 60px; left: 380px; width: 640px; height: 460px;'],
    'win-paint'     => ['paint', 'Paint', 'top: 20px; left: 300px; width: 880px; height: 672px;'],
    'win-music'     => ['sound', tt('Music', 'Musica'), 'top: 40px; left: 460px; width: 400px; height: 540px;'],
    'win-rec'       => ['mic', tt('Recorder', 'Registratore'), 'top: 24px; left: 400px; width: 560px; height: 600px;'],
    'win-beat'      => ['beat', tt('Beat', 'Ritmo'), 'top: 8px; left: 290px; width: 900px; height: 736px;'],
    'win-view'      => ['picture', tt('Viewer', 'Visore'), 'top: 40px; left: 320px; width: 760px; height: 540px;', null, true],
    'win-browser'   => ['browser', 'Browser', 'top: 24px; left: 240px; width: 1000px; height: 620px;', 'pages/browser.php'],
    'win-games'     => ['games', tt('Games', 'Giochi'), 'top: 30px; left: 250px; width: 960px; height: 600px;', 'pages/giochi.php'],
    'win-notes'     => ['notes', tt('Notes', 'Appunti'), 'top: 40px; left: 270px; width: 960px; height: 600px;', 'pages/appunti.php'],
    'win-tools'     => ['toolbox', tt('Tools', 'Strumenti'), 'top: 50px; left: 290px; width: 960px; height: 600px;', 'pages/strumenti.php'],
    'win-wiki'      => ['wiki', 'Wikipedia', 'top: 60px; left: 310px; width: 900px; height: 580px;', 'pages/wikipedia.php'],
    'win-books'     => $access['books'] ? ['books', tt('Books', 'Libri'), 'top: 30px; left: 250px; width: 1000px; height: 620px;', 'pages/reader.php'] : null,
    'win-guestbook' => ['wall', tt('Wall', 'Bacheca'), 'top: 70px; left: 360px; width: 540px; height: 420px;'],
    'win-msgbox'    => ['send', tt('Write to the admin', 'Scrivi all’admin'), 'top: 90px; left: 380px; width: 480px; height: 320px;'],
    'win-status'    => ['stats', tt('Server status', 'Stato del server'), 'top: 50px; left: 420px; width: 380px; height: 340px;'],
    'win-stats'     => $access['admin'] ? ['stats', tt('Statistics', 'Statistiche'), 'top: 30px; left: 250px; width: 1000px; height: 600px;', 'pages/stats.php'] : null,
    'win-dossier'   => $access['resume'] ? ['account', 'Dossier', 'top: 40px; left: 320px; width: 820px; height: 600px;', 'pages/resume.php'] : null,
    'win-vault'     => ['lock', tt('Vault', 'Cassaforte'), 'top: 110px; left: 400px; width: 460px; height: 300px;'],
    'win-virus'     => ['hunter', tt('Pretend viruses', 'Virus finti'), 'top: 30px; left: 360px; width: 560px; height: 560px;', null, true],
    'win-goals'     => ['star', tt('Hidden achievements', 'Obiettivi nascosti'), 'top: 30px; left: 380px; width: 520px; height: 560px;', null, true],
    'win-look'      => ['look', tt('Appearance', 'Aspetto'), 'top: 40px; left: 440px; width: 460px; height: 600px;'],
];
$APPS = array_filter($APPS);
$ICONS = array_filter($APPS, fn($a) => empty($a[4]));

/** The opening of a window, up to its title bar. The JavaScript moves, resizes and remembers it. */
function osWindow(string $id): void {
    global $APPS;
    [, $name, $style] = $APPS[$id];
    $page = $APPS[$id][3] ?? '';
    $open = $id === 'win-terminal';
    $btn = fn(string $class, string $label, string $path) => '<button type="button" class="win-btn ' . $class . '" aria-label="' . $label . ': ' . $name . '" title="' . $label . '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' . $path . '"/></svg></button>';
    echo '<section id="' . $id . '" class="cyber-panel draggable-window' . ($open ? '' : ' hidden') . '" style="' . $style . '" aria-label="' . $name . '">'
        . '<div class="window-header">' . $btn('win-btn-back back-round', tt('Back', 'Indietro'), 'M20 12H5M11.5 5.5 5 12l6.5 6.5') . '<span>' . $name . '</span><div class="win-controls">'
        . ($page ? '<a class="win-btn" href="' . $page . '" aria-label="' . tt('Open as a page', 'Apri come pagina') . ': ' . $name . '" title="' . tt('Open as a page', 'Apri come pagina') . '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h10v10M19 5L6 18"/></svg></a>' : '')
        . $btn('win-btn-min', tt('Minimize', 'Riduci a icona'), 'M5 18h14') . $btn('win-btn-max', tt('Maximize', 'Ingrandisci'), 'M5 5h14v14H5z') . $btn('win-btn-close', tt('Close', 'Chiudi'), 'M6 6l12 12M18 6L6 18') . '</div></div>'
        . ($page ? '<iframe data-src="' . $page . '" title="' . $name . '"></iframe></section>' : '');
}
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta name="theme-color" content="#fffaf3">
    <?= deskHead('') ?>
    <?php renderHead(tt('Operating system — Talvera', 'Sistema operativo — Talvera'), false); ?>
    <link rel="stylesheet" href="css/os.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/os-stili.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/os-sfondi.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/os-virus.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/os-salva.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/retro1999.css?v=<?= APP_VERSION ?>">
    <link rel="stylesheet" href="css/terminale.css?v=<?= APP_VERSION ?>">
    <script src="js/retro1999.js?v=<?= APP_VERSION ?>"></script>
    <script src="js/os.js?v=<?= APP_VERSION ?>"></script>
    <script src="js/os-account.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-bytes.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-file.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-salva.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-app.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-paint.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-musica.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-registratore.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-ritmo.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-animale.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-barra.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-virus.js?v=<?= APP_VERSION ?>" defer></script>
    <script src="js/os-obiettivi.js?v=<?= APP_VERSION ?>" defer></script>
    <?= socialMeta('vector-box', tt('A small operating system in your browser: terminal, chat, private messages, a wall to sign.', 'Un piccolo sistema operativo nel browser: terminale, chat, messaggi privati, una bacheca da firmare.'), '/desktop.php', '/assets/og/desktop.jpg') ?>
</head>
<body class="home" data-uid="<?= $isLoggedIn ? (int)$_SESSION['user_id'] : 0 ?>">
    <canvas id="canvas" aria-hidden="true"></canvas>
    <main class="desktop-viewport">
        <div class="os-half" hidden></div>
        <h1 class="sr"><?= tt('Operating system', 'Sistema operativo') ?></h1>
        <nav class="os-icons drop" aria-label="Desktop">
            <?php foreach ($ICONS as $id => [$icon, $name]): ?>
                <button type="button" data-open="<?= $id ?>"><?= deskIcon($icon) ?><span><?= $name ?></span></button>
            <?php endforeach; ?>
            <button type="button" class="bin drop"><?= deskIcon('bin') ?><span><?= tt('Trash', 'Cestino') ?></span></button>
        </nav>

        <?php foreach (['clock' => tt('Clock', 'Orologio'), 'note' => tt('Note', 'Foglietto')] as $id => $name): ?>
            <section class="os-widget" id="wid-<?= $id ?>" aria-label="<?= $name ?>" hidden>
                <div class="wid-bar"><button type="button" class="wid-grip" aria-label="<?= $name . ': ' . tt('drag it, or move it with the arrows', 'trascinalo, o spostalo con le frecce') ?>"><?= $name ?></button><button type="button" class="wid-close" aria-label="<?= tt('Close', 'Chiudi') . ': ' . $name ?>"><?= deskIcon('close') ?></button></div>
                <?php if ($id === 'clock'): ?>
                    <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><path d="M50 8v6M50 86v6M8 50h6M86 50h6"/><path id="hand-h" d="M50 52V28"/><path id="hand-m" d="M50 52V16"/></svg>
                    <b id="wid-time"></b><span id="wid-day"></span>
                <?php else: ?>
                    <textarea id="wid-text" spellcheck="false" translate="no" aria-label="<?= tt('Note, kept in Notes/note.txt', 'Foglietto, salvato in Notes/note.txt') ?>"></textarea>
                <?php endif; ?>
            </section>
        <?php endforeach; ?>

        <?php foreach ($APPS as $id => $app) if (isset($app[3])) osWindow($id); ?>

        <?php osWindow('win-terminal'); ?>
            <div class="terminal-box" id="guest-term-box" tabindex="-1" data-user="<?= htmlspecialchars($activeUsername) ?>" data-version="<?= APP_VERSION ?>">
                <div class="term-scroll" id="term-scroll">
                    <div id="guest-term-log" role="log"></div>
                    <div class="term-line">
                        <span class="term-prompt" id="term-prompt" translate="no"></span>
                        <span class="term-ghost" aria-hidden="true" translate="no"><span id="term-typed"></span><span id="guest-ghost-text"></span></span>
                        <textarea id="guest-cmd-input" rows="1" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" name="terminal_command_input" aria-label="<?= tt('Terminal command', 'Comando del terminale') ?>"></textarea>
                    </div>
                    <div id="term-words" role="group" translate="no" hidden></div>
                </div>
                <script type="application/json" id="term-games"><?= json_encode(array_map(fn($g) => [pathinfo($g['href'], PATHINFO_FILENAME), $g['href'], $g['name'][pageLang()], $g['line'][pageLang()]], require __DIR__ . '/includes/giochi-elenco.php'), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?></script>
            </div>
        </section>

        <?php osWindow('win-msgbox'); ?>
            <div class="window-content-inner">
                <label for="public-msg-input"><?= tt('Only the admin reads this message. If you want an answer, say how to reach you.', 'Questo messaggio lo legge solo chi gestisce il sito. Se vuoi una risposta, scrivi come contattarti.') ?></label>
                <textarea id="public-msg-input"></textarea>
                <button id="public-send-btn" type="button" class="btn"><?= tt('Send', 'Invia') ?></button>
                <div id="public-msg-status" class="os-status" role="status"></div>
            </div>
        </section>

        <?php osWindow('win-vault'); ?>
            <div class="window-content-inner">
                <label for="vault-key-input"><?= tt('There are keys hidden around the site. Found one? Try it here.', 'Nel sito sono nascoste delle chiavi. Ne hai trovata una? Provala qui.') ?></label>
                <div class="os-row">
                    <input type="text" id="vault-key-input" autocomplete="off" spellcheck="false">
                    <button type="button" id="vault-unlock-btn" class="btn"><?= tt('Open', 'Apri') ?></button>
                </div>
                <div id="vault-output" class="os-status" role="status"></div>
            </div>
        </section>

        <?php osWindow('win-status'); ?>
            <div class="window-content-inner">
                <div id="status-body"><span class="term-muted"><?= tt('Asking the server…', 'Chiedo al server…') ?></span></div>
            </div>
        </section>

        <?php osWindow('win-guestbook'); ?>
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

        <?php osWindow('win-files'); ?>
            <div class="window-content-inner os-files">
                <div class="files-bar" role="group" aria-label="<?= tt('What to do', 'Cosa fare') ?>">
                    <?php foreach (['back' => [tt('Back', 'Indietro'), 'back'], 'ahead' => [tt('Forward', 'Avanti'), 'back'], 'up' => [tt('Up', 'Su'), 'back']] as $id => [$label, $icon]): ?>
                        <button type="button" id="files-<?= $id ?>" aria-label="<?= $label ?>" title="<?= $label ?>"><?= deskIcon($icon) ?></button>
                    <?php endforeach; ?>
                    <button type="button" id="files-dir" title="<?= tt('New folder', 'Nuova cartella') ?>"><?= deskIcon('project') ?><span><?= tt('New folder', 'Nuova cartella') ?></span></button>
                    <button type="button" id="files-new" title="<?= tt('New file', 'Nuovo file') ?>"><?= deskIcon('draft') ?><span><?= tt('New file', 'Nuovo file') ?></span></button>
                    <button type="button" id="files-in" title="<?= tt('Bring in a file', 'Porta dentro un file') ?>"><?= deskIcon('bring') ?><span><?= tt('Bring in a file', 'Porta dentro un file') ?></span></button>
                    <input type="file" id="files-pick" multiple hidden>
                    <button type="button" id="files-paste" title="<?= tt('Paste', 'Incolla') ?>"><?= deskIcon('clip') ?><span><?= tt('Paste', 'Incolla') ?></span></button>
                    <button type="button" id="files-empty" title="<?= tt('Empty the trash', 'Svuota il cestino') ?>"><?= deskIcon('trash') ?><span><?= tt('Empty the trash', 'Svuota il cestino') ?></span></button>
                    <button type="button" id="files-view" aria-pressed="false" aria-label="<?= tt('Show as icons', 'Mostra come icone') ?>" title="<?= tt('Show as icons', 'Mostra come icone') ?>"><?= deskIcon('grid') ?></button>
                </div>
                <nav id="files-path" aria-label="<?= tt('Path', 'Percorso') ?>"></nav>
                <nav id="files-side" aria-label="<?= tt('Places', 'Posizioni') ?>"></nav>
                <div class="files-main">
                    <div class="files-head" role="group" aria-label="<?= tt('Sort by', 'Ordina per') ?>"><?php foreach (['name' => tt('Name', 'Nome'), 'kind' => tt('Type', 'Tipo'), 'date' => tt('Changed', 'Modificato'), 'size' => tt('Size', 'Dimensione')] as $by => $label): ?><button type="button" data-by="<?= $by ?>"><?= $label ?></button><?php endforeach; ?></div>
                    <ul id="files-list" class="drop" tabindex="-1" aria-label="<?= tt('Files and folders', 'File e cartelle') ?>"></ul>
                    <p id="files-none"><?= tt('This folder is empty.', 'Questa cartella è vuota.') ?></p>
                </div>
                <div class="files-foot"><p id="files-status" role="status"></p><p id="files-account"></p></div>
                <template id="files-more"><?= deskIcon('more') ?></template>
                <template id="files-kinds"><?php foreach (['draft', 'picture', 'sound', 'film', 'books', 'link'] as $i) echo '<i data-i="' . $i . '">' . deskIcon($i) . '</i>'; ?></template>
            </div>
        </section>

        <?php osWindow('win-pad'); ?>
            <div class="window-content-inner os-pad">
                <div class="files-bar" role="group" aria-label="<?= tt('What to do', 'Cosa fare') ?>">
                    <?php foreach (['new' => tt('New', 'Nuovo'), 'open' => tt('Open', 'Apri'), 'save' => tt('Save', 'Salva'), 'as' => tt('Save as', 'Salva con nome')] as $id => $label): ?>
                        <button type="button" id="pad-<?= $id ?>"><?= $label ?></button>
                    <?php endforeach; ?>
                    <button type="button" id="pad-wrap" aria-pressed="true"><?= tt('Word wrap', 'A capo automatico') ?></button>
                    <button type="button" id="pad-less" aria-label="<?= tt('Smaller text', 'Testo più piccolo') ?>">A−</button>
                    <button type="button" id="pad-more" aria-label="<?= tt('Bigger text', 'Testo più grande') ?>">A+</button>
                </div>
                <textarea id="pad-text" spellcheck="false" aria-label="<?= tt('Text', 'Testo') ?>" translate="no"></textarea>
                <p id="pad-status" role="status"><span id="pad-name" translate="no"></span> <span id="pad-state"></span></p>
            </div>
        </section>

        <?php osWindow('win-paint'); ?>
            <div class="window-content-inner os-pad os-paint">
                <div class="files-bar" role="group" aria-label="<?= tt('What to do', 'Cosa fare') ?>">
                    <?php foreach (['new' => tt('New', 'Nuovo'), 'open' => tt('Open', 'Apri'), 'save' => tt('Save', 'Salva'), 'as' => tt('Save as', 'Salva con nome')] as $id => $label): ?>
                        <button type="button" id="paint-<?= $id ?>"><?= $label ?></button>
                    <?php endforeach; ?>
                </div>
                <div class="paint-side">
                    <div class="paint-tools" role="group" aria-label="<?= tt('Drawing tools', 'Strumenti per disegnare') ?>">
                        <?php foreach (['pencil' => [tt('Pencil', 'Matita'), 'compose'], 'eraser' => [tt('Eraser', 'Gomma'), 'eraser'], 'line' => [tt('Straight line', 'Linea dritta'), 'line'], 'box' => [tt('Rectangle', 'Rettangolo'), 'box'], 'oval' => [tt('Ellipse', 'Ellisse'), 'oval'], 'bucket' => [tt('Fill with colour', 'Riempi di colore'), 'bucket']] as $id => [$label, $icon]): ?>
                            <button type="button" data-tool="<?= $id ?>" aria-pressed="<?= $id === 'pencil' ? 'true' : 'false' ?>" aria-label="<?= $label ?>" title="<?= $label ?>"><?= deskIcon($icon) ?></button>
                        <?php endforeach; ?>
                        <button type="button" id="paint-undo" aria-label="<?= tt('Undo', 'Annulla') ?>" title="<?= tt('Undo', 'Annulla') ?>"><?= deskIcon('restore') ?></button>
                        <button type="button" id="paint-redo" aria-label="<?= tt('Redo', 'Ripeti') ?>" title="<?= tt('Redo', 'Ripeti') ?>"><?= deskIcon('restore') ?></button>
                    </div>
                    <div class="paint-sizes" role="group" aria-label="<?= tt('Thickness', 'Spessore') ?>">
                        <?php foreach ([2 => tt('Thin', 'Sottile'), 5 => tt('Medium thickness', 'Medio'), 10 => tt('Thick', 'Spesso'), 22 => tt('Very thick', 'Molto spesso')] as $size => $label): ?>
                            <button type="button" data-size="<?= $size ?>" aria-pressed="<?= $size === 5 ? 'true' : 'false' ?>" aria-label="<?= $label ?>" title="<?= $label ?>"><i style="--s: <?= $size ?>px"></i></button>
                        <?php endforeach; ?>
                    </div>
                </div>
                <div class="paint-room"><canvas id="paint-sheet" width="0" height="0" tabindex="0" role="img" aria-label="<?= tt('Sheet to draw on', 'Foglio su cui disegnare') ?>"></canvas></div>
                <div class="paint-inks" role="group" aria-label="<?= tt('Colours', 'Colori') ?>">
                    <?php foreach (['#000000' => tt('Jet black', 'Nero'), '#5f5f5f' => tt('Dark grey', 'Grigio scuro'), '#b4b4b4' => tt('Light grey', 'Grigio chiaro'), '#ffffff' => tt('Paper white', 'Bianco'), '#7a1f1f' => tt('Dark red', 'Rosso scuro'), '#e02020' => tt('Red', 'Rosso'), '#ff8a00' => tt('Orange', 'Arancione'), '#ffd400' => tt('Yellow', 'Giallo'), '#7a4a21' => tt('Brown', 'Marrone'), '#f3c9a2' => tt('Beige', 'Beige'),
                        '#1f6b2c' => tt('Dark green', 'Verde scuro'), '#35b54a' => tt('Green', 'Verde'), '#a8dc3c' => tt('Light green', 'Verde chiaro'), '#0f8f94' => tt('Teal', 'Verde acqua'), '#1b2f8f' => tt('Dark blue', 'Blu scuro'), '#2f6fe0' => tt('Blue', 'Blu'), '#5cc4f2' => tt('Light blue', 'Azzurro'), '#5b2a86' => tt('Purple', 'Viola'), '#c79be8' => tt('Lilac', 'Lilla'), '#ff6fae' => tt('Pink', 'Rosa')] as $ink => $label): ?>
                        <button type="button" data-ink="<?= $ink ?>" style="--c: <?= $ink ?>" aria-pressed="<?= $ink === '#000000' ? 'true' : 'false' ?>" aria-label="<?= $label ?>" title="<?= $label ?>"></button>
                    <?php endforeach; ?>
                    <input type="color" id="paint-ink" aria-label="<?= tt('Another colour', 'Un altro colore') ?>" title="<?= tt('Another colour', 'Un altro colore') ?>">
                </div>
                <p id="paint-status" role="status"><span id="paint-name" translate="no"></span> <span id="paint-state"></span></p>
            </div>
        </section>

        <?php osWindow('win-music'); ?>
            <div class="window-content-inner os-pad os-music drop">
                <div class="music-screen">
                    <p class="music-time"><b id="music-now">0:00</b> <span id="music-all"></span></p>
                    <button type="button" id="music-wave" aria-label="<?= tt('Bars or wave', 'Barre o onda') ?>" title="<?= tt('Bars or wave', 'Barre o onda') ?>"><canvas aria-hidden="true"></canvas></button>
                    <p id="music-title" translate="no"><span></span></p>
                </div>
                <input type="range" id="music-seek" min="0" max="0" step="1" value="0" aria-label="<?= tt('Position in the song', 'Punto della canzone') ?>">
                <div class="music-keys" role="group" aria-label="<?= tt('Controls', 'Comandi') ?>">
                    <?php foreach (['prev' => [tt('Previous song', 'Canzone precedente'), 'skip'], 'play' => [tt('Play the song', 'Riproduci'), 'play'], 'stop' => [tt('Stop', 'Ferma'), 'stop'], 'next' => [tt('Next song', 'Canzone successiva'), 'skip']] as $id => [$label, $icon]): ?>
                        <button type="button" id="music-<?= $id ?>" aria-label="<?= $label ?>" title="<?= $label ?>"><?= deskIcon($icon) . ($id === 'play' ? deskIcon('pause') : '') ?></button>
                    <?php endforeach; ?>
                    <button type="button" id="music-shuffle" aria-pressed="false" aria-label="<?= tt('Random order', 'Ordine casuale') ?>" title="<?= tt('Random order', 'Ordine casuale') ?>"><?= deskIcon('shuffle') ?></button>
                    <button type="button" id="music-repeat"><?= deskIcon('repeat') ?><b aria-hidden="true">1</b></button>
                    <label><?= deskIcon('news') ?><input type="range" id="music-volume" min="0" max="100" aria-label="<?= tt('Sound volume', 'Volume') ?>"></label>
                </div>
                <div class="files-bar" role="group" aria-label="<?= tt('What to do', 'Cosa fare') ?>">
                    <button type="button" id="music-open"><?= tt('Open songs', 'Apri canzoni') ?></button>
                    <button type="button" id="music-mine" title="<?= tt('Add all the songs you keep in File', 'Aggiungi tutte le canzoni che tieni in File') ?>"><?= tt('Take from File', 'Prendi da File') ?></button>
                    <button type="button" id="music-clear"><?= tt('Empty the list', 'Svuota la lista') ?></button>
                    <input type="file" id="music-pick" accept="audio/*" multiple hidden>
                </div>
                <ol id="music-list" tabindex="-1" aria-label="<?= tt('Songs', 'Canzoni') ?>"></ol>
                <p id="music-none"><?= tt('Open some songs from your device, or drop them here. They play in your browser: nothing is sent to the site.', 'Apri qualche canzone dal tuo dispositivo, o trascinala qui. Suonano nel tuo browser: al sito non arriva niente.') ?></p>
                <p id="music-status"><span id="music-note" role="status"></span> <span id="music-count"></span></p>
            </div>
        </section>

        <?php osWindow('win-rec'); ?>
            <div class="window-content-inner os-pad os-rec drop">
                <div class="files-bar" role="group" aria-label="<?= tt('What to do', 'Cosa fare') ?>">
                    <button type="button" id="rec-open"><?= tt('Open from File', 'Apri da File') ?></button>
                    <button type="button" id="rec-pick"><?= tt('Open from the device', 'Apri dal dispositivo') ?></button>
                    <button type="button" id="rec-save"><?= tt('Save', 'Salva') ?></button>
                    <span class="beat-undo"><?php foreach (['undo' => tt('Undo', 'Annulla'), 'redo' => tt('Redo', 'Ripeti')] as $id => $label): ?><button type="button" id="rec-<?= $id ?>" aria-label="<?= $label ?>" title="<?= $label ?>"><?= deskIcon('restore') ?></button><?php endforeach; ?></span>
                    <input type="file" id="rec-file" accept="audio/*" hidden>
                </div>
                <div class="rec-top">
                    <button type="button" id="rec-go" aria-pressed="false"><i aria-hidden="true"></i><span></span></button>
                    <b id="rec-time"></b>
                    <i id="rec-level" class="mic-level" aria-hidden="true"></i>
                </div>
                <div class="rec-wave">
                    <canvas id="rec-wave" aria-hidden="true"></canvas>
                    <input type="range" id="rec-from" min="0" step="0.01" aria-label="<?= tt('Where the sound begins', 'Dove comincia il suono') ?>"><input type="range" id="rec-to" min="0" step="0.01" aria-label="<?= tt('Where the sound ends', 'Dove finisce il suono') ?>">
                    <p id="rec-hint"><?= tt('Press Record and speak, sing or make a noise: at most three minutes. The microphone is on only while you record, and what you record stays in this browser.', 'Premi Registra e parla, canta o fai un rumore: al massimo tre minuti. Il microfono è acceso solo mentre registri, e quello che registri resta in questo browser.') ?></p>
                </div>
                <div class="rec-keys">
                    <button type="button" id="rec-play"><?= deskIcon('play') . deskIcon('stop') ?></button>
                    <?php foreach (['loud' => [tt('Right volume', 'Volume giusto'), tt('Bring the loudest point to the right volume', 'Porta il punto più forte al volume giusto')], 'back' => [tt('Backwards', 'Al contrario'), ''], 'echo' => [tt('Echo', 'Eco'), '']] as $id => [$label, $title]): ?><button type="button" id="rec-<?= $id ?>" aria-pressed="false"<?= $title ? ' title="' . $title . '"' : '' ?>><?= $label ?></button><?php endforeach; ?>
                    <button type="button" id="rec-first"><?= tt('As it was', 'Com’era') ?></button>
                </div>
                <div class="rec-keys">
                    <label><span><?= tt('Speed', 'Velocità') ?></span><input type="range" id="rec-speed" min="50" max="200" step="5"><output id="rec-speed-out"></output></label>
                    <label title="<?= tt('In semitones: twelve are an octave', 'In semitoni: dodici sono un’ottava') ?>"><span><?= tt('Lower or higher', 'Più grave o più acuto') ?></span><input type="range" id="rec-pitch" min="-12" max="12"><output id="rec-pitch-out"></output></label>
                </div>
                <div class="rec-keys"><button type="button" id="rec-beat" title="<?= tt('It becomes a new row of Beat: at most two seconds', 'Diventa una riga nuova di Ritmo: al massimo due secondi') ?>"><?= tt('Use it in Beat', 'Usa in Ritmo') ?></button><button type="button" id="rec-music" hidden><?= tt('Play it in Music', 'Suonala in Musica') ?></button></div>
                <p id="rec-status"><span id="rec-note" role="status"></span> <span><span id="rec-name" translate="no"></span> <span id="rec-size"></span></span></p>
            </div>
        </section>

        <?php osWindow('win-beat'); ?>
            <div class="window-content-inner os-pad os-beat">
                <div class="files-bar" role="group" aria-label="<?= tt('What to do', 'Cosa fare') ?>">
                    <?php foreach (['new' => tt('New', 'Nuovo'), 'open' => tt('Open', 'Apri'), 'save' => tt('Save', 'Salva'), 'as' => tt('Save as', 'Salva con nome')] as $id => $label): ?>
                        <button type="button" id="beat-<?= $id ?>"><?= $label ?></button>
                    <?php endforeach; ?>
                    <button type="button" id="beat-export"><?= tt('Export the song', 'Esporta canzone') ?></button>
                    <span class="beat-undo"><?php foreach (['undo' => tt('Undo', 'Annulla'), 'redo' => tt('Redo', 'Ripeti')] as $id => $label): ?><button type="button" id="beat-<?= $id ?>" aria-label="<?= $label ?>" title="<?= $label ?>"><?= deskIcon('restore') ?></button><?php endforeach; ?></span>
                </div>
                <div class="beat-keys">
                    <button type="button" id="beat-play"><?= deskIcon('play') . deskIcon('stop') ?></button>
                    <button type="button" id="beat-whole" aria-pressed="false" title="<?= tt('Play all the parts in a line, not only the one you see', 'Suona tutte le parti in fila, non solo quella che vedi') ?>"><?= tt('Whole song', 'Canzone intera') ?></button>
                    <label title="<?= tt('Beats per minute', 'Battiti al minuto') ?>"><span>BPM</span><input type="range" id="beat-bpm" aria-label="<?= tt('Beats per minute', 'Battiti al minuto') ?>" min="60" max="180"><output id="beat-bpm-out"></output></label>
                    <label><span>Swing</span><input type="range" id="beat-swing" min="0" max="100" step="5"><output id="beat-swing-out"></output></label>
                </div>
                <div class="beat-parts">
                    <div role="group" aria-label="<?= tt('Part to change', 'Parte da modificare') ?>"><b aria-hidden="true"><?= tt('Part', 'Parte') ?></b><?php foreach (['A', 'B', 'C', 'D'] as $p): ?><button type="button" data-part="<?= $p ?>" translate="no"><?= $p ?></button><?php endforeach; ?>
                        <button type="button" id="beat-copy" title="<?= tt('Copy this part to the next one', 'Copia questa parte nella successiva') ?>"><?= tt('Copy', 'Copia') ?></button><button type="button" id="beat-clear" title="<?= tt('Turn off all the cells of this part', 'Spegni tutte le caselle di questa parte') ?>"><?= tt('Clear', 'Svuota') ?></button></div>
                    <div role="group" aria-label="<?= tt('Order of the song', 'Ordine della canzone') ?>"><b aria-hidden="true"><?= tt('Song', 'Canzone') ?></b><span id="beat-line"></span><button type="button" id="beat-add" aria-label="<?= tt('Add this part to the song', 'Aggiungi questa parte alla canzone') ?>" title="<?= tt('Add this part to the song', 'Aggiungi questa parte alla canzone') ?>">+</button></div>
                </div>
                <div id="beat-see" role="group" aria-label="<?= tt('What to show', 'Cosa mostrare') ?>"><button type="button" data-see="0"><?= tt('Steps', 'Passi') ?> 1–8</button><button type="button" data-see="1"><?= tt('Steps', 'Passi') ?> 9–16</button><button type="button" data-see="vol"><?= tt('Volumes', 'Volumi') ?></button></div>
                <div id="beat-grid" role="group" aria-label="<?= tt('Grid: the arrows move, Enter turns a cell on or off, the space bar plays', 'Griglia: le frecce spostano, Invio accende o spegne una casella, la barra spaziatrice suona') ?>"></div>
                <button type="button" id="beat-own"><span></span><i id="beat-own-level" class="mic-level" aria-hidden="true"></i></button>
                <div class="beat-low"><b id="beat-notes-name"><?= tt('Note for bass and melody', 'Nota per basso e melodia') ?></b><div id="beat-notes" role="group" aria-labelledby="beat-notes-name"></div></div>
                <div class="beat-voice" role="group" aria-label="<?= tt('Voice', 'Voce') ?>">
                    <button type="button" id="beat-sing"></button><i id="beat-level" class="mic-level" aria-hidden="true"></i>
                    <span id="beat-voice" hidden><button type="button" id="beat-voice-on" title="<?= tt('Silence it, or let it play', 'Azzittisci, o fai suonare') ?>"><?= tt('Voice', 'Voce') ?></button>
                        <label><span><?= tt('Sound volume', 'Volume') ?></span><input type="range" id="beat-voice-vol" min="0" max="100"></label>
                        <label title="<?= tt('If the voice comes late, move it to the left', 'Se la voce arriva in ritardo, sposta a sinistra') ?>"><span><?= tt('Earlier or later', 'Prima o dopo') ?></span><input type="range" id="beat-voice-shift" min="-500" max="500" step="10"><output id="beat-voice-out"></output></label>
                        <button type="button" id="beat-voice-del"><?= tt('Remove the voice', 'Togli la voce') ?></button></span>
                    <span id="beat-tip"></span>
                </div>
                <p id="beat-status"><span role="status"><span id="beat-name" translate="no"></span> <span id="beat-state"></span></span> <span id="beat-long"></span></p>
                <p id="beat-done"><span id="beat-note" role="status"></span> <button type="button" id="beat-music" hidden><?= tt('Play it in Music', 'Suonala in Musica') ?></button></p>
            </div>
        </section>

        <?php osWindow('win-view'); ?>
            <div class="window-content-inner os-view">
                <div id="view-box"></div>
                <div class="os-row"><p id="view-name" translate="no"></p><button type="button" class="btn quiet" id="view-save"><?= tt('Download', 'Scarica') ?></button></div>
            </div>
        </section>

        <?php osWindow('win-virus'); ?>
            <div class="window-content-inner">
                <p><?= tt('Six viruses for show. They stay on this page and touch nothing of yours; Esc ends them at any time. Each one goes away in its own way: when you find it, here you read how the real thing works.', 'Sei virus per finta. Restano in questa pagina e non toccano niente di tuo; con Esc finiscono in qualsiasi momento. Ognuno se ne va a modo suo: quando lo trovi, qui leggi come funziona quello vero.') ?></p>
                <p id="virus-phone" hidden><?= tt('They need a mouse and a big screen: open the desktop on a computer.', 'Servono un mouse e uno schermo grande: apri il desktop da un computer.') ?></p>
                <p id="virus-count"></p>
                <ol id="virus-list"></ol>
            </div>
        </section>

        <?php osWindow('win-goals'); ?>
            <div class="window-content-inner">
                <p><span class="goal-star"><?= deskIcon('star') ?></span><?= tt('Things you find by using the desktop. Only what you do counts: your files and texts are not read, and nothing leaves this browser.', 'Cose che si scoprono usando il desktop. Conta solo quello che fai: i tuoi file e i tuoi testi non vengono letti, e niente esce da questo browser.') ?></p>
                <p><b id="goal-count"></b> <span id="goal-gifts"></span></p>
                <ol id="goal-list"></ol>
                <div class="os-row"><button type="button" class="btn quiet" id="goal-reset"><?= tt('Start over', 'Ricomincia da capo') ?></button></div>
            </div>
        </section>

        <?php osWindow('win-look'); ?>
            <div class="window-content-inner">
                <fieldset class="os-look"><legend><?= tt('Style', 'Stile') ?></legend>
                    <label><input type="radio" name="os-look" value="talvera"> Talvera</label>
                    <label><input type="radio" name="os-look" value="cyber"> Cyberpunk</label>
                    <label><input type="radio" name="os-look" value="aero"> Frutiger Aero</label>
                    <label><input type="radio" name="os-look" value="1999"> 1999</label>
                </fieldset>
                <fieldset class="os-look os-light"><legend><?= tt('Light or dark', 'Chiaro o scuro') ?></legend>
                    <label><input type="radio" name="os-night" value=""><span><?= tt('Like the device', 'Come il dispositivo') ?></span></label>
                    <label><input type="radio" name="os-night" value="0"><span><?= tt('Light', 'Chiaro') ?></span></label>
                    <label><input type="radio" name="os-night" value="1"><span><?= tt('Dark', 'Scuro') ?></span></label>
                </fieldset>
                <fieldset class="os-look os-walls"><legend><?= tt('Wallpaper', 'Sfondo') ?></legend>
                    <label class="only-talvera"><input type="radio" name="os-wall" value=""><i data-wall="hills"></i><span><?= tt('Hills', 'Colline') ?></span></label>
                    <label class="only-talvera"><input type="radio" name="os-wall" value="tiles"><i data-wall="tiles"></i><span><?= tt('Tiles', 'Mattonelle') ?></span></label>
                    <label class="only-talvera"><input type="radio" name="os-wall" value="sea"><i data-wall="sea"></i><span><?= tt('Sea', 'Mare') ?></span></label>
                    <label class="only-cyber"><input type="radio" name="os-wall" value=""><i data-wall="grid"></i><span><?= tt('Grid', 'Griglia') ?></span></label>
                    <label class="only-cyber"><input type="radio" name="os-wall" value="road"><i data-wall="road"></i><span><?= tt('Horizon', 'Orizzonte') ?></span></label>
                    <label class="only-cyber"><input type="radio" name="os-wall" value="dots"><i data-wall="dots"></i><span><?= tt('Dots', 'Puntini') ?></span></label>
                    <label class="only-aero"><input type="radio" name="os-wall" value=""><i data-wall="meadow"></i><span><?= tt('Meadow', 'Prato') ?></span></label>
                    <label class="only-aero"><input type="radio" name="os-wall" value="bubbles"><i data-wall="bubbles"></i><span><?= tt('Bubbles', 'Bolle') ?></span></label>
                    <label class="only-aero"><input type="radio" name="os-wall" value="aurora"><i data-wall="aurora"></i><span><?= tt('Aurora', 'Aurora') ?></span></label>
                    <label class="only-1999"><input type="radio" name="os-wall" value=""><i data-wall="teal"></i><span><?= tt('Teal', 'Verde acqua') ?></span></label>
                    <label class="only-1999"><input type="radio" name="os-wall" value="clouds"><i data-wall="clouds"></i><span><?= tt('Clouds', 'Nuvole') ?></span></label>
                    <label class="only-1999"><input type="radio" name="os-wall" value="bricks"><i data-wall="bricks"></i><span><?= tt('Bricks', 'Mattoni') ?></span></label>
                    <label class=""><input type="radio" name="os-wall" value="plain"><i data-wall="plain"></i><span><?= tt('Plain', 'Tinta unita') ?></span></label>
                    <label class="" hidden><input type="radio" name="os-wall" value="sky"><i data-wall="sky"></i><span><?= tt('Starry sky', 'Cielo stellato') ?></span></label>
                    <label class=""><input type="radio" name="os-wall" value="mine"><i data-wall="mine"></i><span><?= tt('My picture', 'La mia immagine') ?></span></label>
                </fieldset>
                <div class="os-row"><button type="button" class="btn quiet" id="wall-choose"><?= tt('Choose a picture', 'Scegli un’immagine') ?></button><button type="button" class="btn quiet" id="wall-forget" hidden><?= tt('Delete the picture', 'Elimina l’immagine') ?></button></div>
                <input type="file" id="wall-pick" accept="image/*" hidden>
                <label class="os-opt only-pc"><span><?= tt('Clock on the desktop', 'Orologio sul desktop') ?></span><input type="checkbox" id="wid-clock-on"></label>
                <label class="os-opt only-pc"><span><?= tt('Note on the desktop', 'Foglietto sul desktop') ?></span><input type="checkbox" id="wid-note-on"></label>
                <label class="os-opt only-pc"><span><?= tt('Pet on the desktop', 'Bestiola sul desktop') ?></span><select id="pet-kind"><option value=""><?= tt('No pet', 'Nessuna') ?></option><option value="cat"><?= tt('Cat', 'Gatto') ?></option><option value="fox"><?= tt('Fox', 'Volpe') ?></option><option value="dragon"><?= tt('Dragon', 'Drago') ?></option></select></label>
                <label class="os-opt only-pc"><span><?= tt('Screen saver', 'Salvaschermo') ?></span><select id="saver-kind"><?php foreach (['pipes' => tt('Pipes', 'Tubi'), 'stars' => tt('Stars', 'Stelle'), 'logo' => tt('Bouncing logo', 'Logo che rimbalza'), 'rain' => tt('Falling letters', 'Pioggia di lettere'), 'clock' => tt('Clock', 'Orologio'), 'black' => tt('Black screen', 'Schermo nero'), 'eyes' => tt('Eyes in the dark', 'Occhi nel buio')] as $k => $label): ?><option value="<?= $k ?>"><?= $label ?></option><?php endforeach; ?></select></label>
                <label class="os-opt only-pc"><span><?= tt('It starts after', 'Parte dopo') ?></span><select id="saver-min"><?php foreach ([0 => tt('Never', 'Mai'), 2 => tt('2 minutes', '2 minuti'), 5 => tt('5 minutes', '5 minuti'), 10 => tt('10 minutes', '10 minuti'), 20 => tt('20 minutes', '20 minuti')] as $m => $label): ?><option value="<?= $m ?>"><?= $label ?></option><?php endforeach; ?></select></label>
                <div class="os-row only-pc"><button type="button" class="btn quiet" id="saver-try"><?= tt('Try the screen saver', 'Prova il salvaschermo') ?></button></div>
                <label class="os-opt"><span><?= tt('Tell me when I find a hidden achievement', 'Avviso quando trovo un obiettivo nascosto') ?></span><input type="checkbox" id="goal-on"></label>
                <div class="os-row"><button type="button" class="btn quiet" data-open="win-goals"><?= tt('See the hidden achievements', 'Vedi gli obiettivi nascosti') ?></button></div>
                <label class="os-opt only-pc"><span><?= tt('A pretend virus among the files, now and then', 'Un virus finto tra i file, ogni tanto') ?></span><input type="checkbox" id="virus-on"></label>
                <div class="os-row only-pc"><button type="button" class="btn quiet" data-open="win-virus"><?= tt('See the pretend viruses', 'Vedi i virus finti') ?></button></div>
                <label class="os-opt only-cyber"><span><?= tt('Colours', 'Colori') ?></span><select id="rice-selector"><?php echo systemThemeOptions(savedAccountTheme()); ?></select></label>
                <label class="os-opt only-cyber"><span><?= tt('Matrix rain', 'Pioggia Matrix') ?></span><input type="checkbox" id="matrix-toggle"></label>
                <label class="os-opt only-cyber"><span><?= tt('Speed of the rain', 'Velocità della pioggia') ?></span><input type="range" id="matrix-speed-slider" min="10" max="70" value="45"></label>
                <label class="os-opt only-cyber"><span><?= tt('See-through windows', 'Finestre trasparenti') ?></span><input type="checkbox" id="glass-toggle"></label>
                <label class="os-opt"><span><?= tt('Old monitor lines', 'Righe da vecchio monitor') ?></span><input type="checkbox" id="scanline-toggle"></label>
                <label class="os-opt only-pc"><span><?= tt('4:3 screen, like old monitors', 'Schermo 4:3, come i vecchi monitor') ?></span><input type="checkbox" id="crt-toggle"></label>
                <label class="os-opt only-1999"><span><?= tt('1999 bar at the top', 'Barra del 1999 in alto') ?></span><input type="checkbox" id="r99-bar-toggle"></label>
                <label class="os-opt only-1999"><span><?= tt('Skip the dial-up animation', 'Salta l’animazione della connessione') ?></span><input type="checkbox" id="r99-skip-toggle"></label>
            </div>
        </section>
    </main>

    <div class="os-start" id="os-start" hidden>
        <input type="search" id="os-find" class="field" placeholder="<?= tt('Search apps and files', 'Cerca app e file') ?>" aria-label="<?= tt('Search apps and files', 'Cerca app e file') ?>" autocomplete="off">
        <div class="os-apps">
            <?php foreach ($ICONS as $id => [$icon, $name]): ?>
                <button type="button" data-open="<?= $id ?>"><?= deskIcon($icon) ?><span><?= $name ?></span></button>
            <?php endforeach; ?>
        </div>
        <div class="os-found" id="os-found"></div>
        <button type="button" class="os-add" id="os-add"><?= deskIcon('link') ?><span><?= tt('Add a page to the desktop', 'Aggiungi una pagina al desktop') ?></span></button>
        <p class="os-foot"><?= APP_VERSION ?>-<?= BUILD_HASH ?> (<?= BUILD_DATE ?>) <a href="pages/credits.php">ciao zuffi</a></p>
        <div class="os-out">
            <a href="pages/<?= $isLoggedIn ? 'account' : 'login' ?>.php"><?= deskIcon('account') ?><span><?= $isLoggedIn ? htmlspecialchars($activeUsername) : tt('Log in', 'Accedi') ?></span></a>
            <a href="index.php"><?= tt('Back to the site', 'Torna al sito') ?></a>
        </div>
    </div>
    <div class="os-context" id="os-context" role="menu" hidden></div>
    <section class="os-cal" id="os-cal" aria-label="<?= tt('Calendar', 'Calendario') ?>" hidden></section>
    <dialog class="os-ask" id="os-ask" aria-labelledby="ask-text"><form method="dialog">
        <p id="ask-text"></p>
        <p id="ask-what" translate="no"></p>
        <select id="ask-list" size="8" aria-labelledby="ask-text"></select>
        <input type="text" id="ask-field" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false" aria-labelledby="ask-text" aria-describedby="ask-bad">
        <p id="ask-bad" role="alert"></p>
        <div class="os-row"><button type="button" class="btn quiet" id="ask-no"><?= tt('Cancel', 'Annulla') ?></button><button type="button" class="btn quiet" id="ask-other"></button><button class="btn" id="ask-yes" value="yes"></button></div>
    </form></dialog>
    <header class="taskbar">
        <button type="button" id="os-menu" aria-expanded="false" aria-controls="os-start">Talvera</button>
        <div class="os-open" role="group" aria-label="<?= tt('Open windows', 'Finestre aperte') ?>">
            <?php foreach ($APPS as $id => [$icon, $name]): ?>
                <button type="button" class="taskbar-btn" id="tb-<?= $id ?>" aria-pressed="false" hidden><?= deskIcon($icon) ?><span><?= $name ?></span></button>
            <?php endforeach; ?>
        </div>
        <?php if ($isLoggedIn): ?>
            <a class="turncount" href="pages/partite.php" hidden><?= deskIcon('games') ?><b class="unread-badge"></b></a>
            <a class="dmcount" href="pages/chat.php#dm" hidden><?= deskIcon('mail') ?><b class="unread-badge"></b></a>
        <?php endif; ?>
        <?= nightButton(pageLang()) . langMenu() ?>
        <button type="button" id="os-when" aria-expanded="false" aria-controls="os-cal"><time id="os-clock"></time></button>
        <button type="button" id="os-bare" class="only-pc" title="<?= tt('Show the desktop', 'Mostra il desktop') ?>" aria-label="<?= tt('Show the desktop', 'Mostra il desktop') ?>"></button>
    </header>
</body>
</html>
