<?php
// public/pages/mail.php — personal mail (accounts the admin allows): folders | messages | reading, search, writing window, settings.
// The admin also makes the addresses here. The news e-mails are in newsletter.php.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/database.php';

initSession();
if (!userCanUseMail(getDbConnection(), (int)($_SESSION['user_id'] ?? 0), sessionIsAdmin())) {
    denyPage('La posta è solo per gli account autorizzati. Se ti serve, chiedi a chi gestisce il sito.', 'The mail is only for authorised accounts. If you need it, ask whoever runs the site.');
}
header('X-Robots-Tag: noindex');
$v = max(filemtime(__DIR__ . '/../js/webmail.js'), filemtime(__DIR__ . '/../js/window_manager.js'), filemtime(__DIR__ . '/../css/mail.css'), filemtime(__DIR__ . '/../js/csrf.js'));
$other = pageLang() === 'it' ? 'en' : 'it';
require_once __DIR__ . '/../includes/scrivania.php';

$admin = sessionIsAdmin();
$folders = [
    ['inbox', 'inbox', tt('Inbox', 'In arrivo')], ['starred', 'star', tt('Starred', 'Speciali')], ['sent', 'send', tt('Sent', 'Inviata')], ['draft', 'draft', tt('Drafts', 'Bozze')],
    ['label:work', '.work', tt('Work', 'Lavoro')], ['label:personal', '.personal', tt('Personal', 'Personale')], ['label:important', '.important', tt('Important', 'Importante')], ['label:later', '.later', tt('Later', 'Dopo')],
    ['trash', 'trash', tt('Trash', 'Cestino')],
];
// the "label" button: a select laid over an icon, so the phone opens its own menu (one markup, used in the bulk bar, and as a template for the open message)
$labelPicker = '<label class="wm-ico wm-tagsel" title="' . tt('Label', 'Etichetta') . '">' . deskIcon('tag') . '<select class="wm-label" aria-label="' . tt('Label', 'Etichetta') . '"><option value="?">' . tt('Label…', 'Etichetta…') . '</option><option value="">' . tt('No label', 'Nessuna') . '</option><option value="work">' . tt('Work', 'Lavoro') . '</option><option value="personal">' . tt('Personal', 'Personale') . '</option><option value="important">' . tt('Important', 'Importante') . '</option><option value="later">' . tt('Later', 'Dopo') . '</option></select></label>';
// the texts the script needs: [English, Italiano]
$tr = [
    'noaddr' => ['You have no address yet: ask whoever runs the site.', 'Non hai ancora un indirizzo: chiedilo a chi gestisce il sito.'], 'you' => ['Me', 'Tu'], 'nosub' => ['(no subject)', '(senza oggetto)'], 'to' => ['To', 'A'], 'from' => ['From', 'Da'],
    'thread_n' => ['{n} messages in this conversation', '{n} messaggi in questa conversazione'], 'reply' => ['Reply', 'Rispondi'], 'replyall' => ['Reply all', 'Rispondi a tutti'], 'forward' => ['Forward', 'Inoltra'], 'source' => ['Original message', 'Messaggio originale'],
    'saved' => ['Draft saved.', 'Bozza salvata.'], 'not_saved' => ['Draft not saved: ', 'Bozza non salvata: '], 'draft_copy' => ['This draft changed in another tab: the text is saved in a new draft.', 'Questa bozza era cambiata in un\'altra scheda: il testo è salvato in una bozza nuova.'],
    'sent' => ['Sent.', 'Inviato.'], 'sentext' => ['Sent (to another address: queued).', 'Inviato (all\'esterno: in coda).'], 'newm' => ['New message', 'Nuovo messaggio'],
    'wrote' => ['wrote', 'ha scritto'], 'confirm_del' => ['Delete forever?', 'Eliminare per sempre?'], 'confirm_empty' => ['Empty the trash?', 'Svuotare il cestino?'], 'mine' => ['Your addresses', 'I tuoi indirizzi'],
    'off' => ['For now you can only write to @talvera.site addresses: sending to other addresses is not switched on yet.', 'Per ora puoi scrivere solo agli indirizzi @talvera.site: l\'invio all\'esterno non è ancora attivato.'],
    'all_addr' => ['All my addresses', 'Tutti i miei indirizzi'], 'attached' => ['Attachments', 'Allegati'], 'too_big' => ['File too big (10 MB at most).', 'File troppo grande (massimo 10 MB).'], 'saved_nofiles' => ['Draft saved (attachments are not kept in drafts).', 'Bozza salvata (gli allegati non si salvano nelle bozze).'],
    'a_new' => ['New address', 'Nuovo indirizzo'], 'a_local' => ['part before the @', 'parte prima della @'], 'a_user' => ['username', 'nome utente'], 'a_make' => ['Create', 'Crea'], 'a_del' => ['Delete', 'Elimina'], 'a_made' => ['Created: ', 'Creato: '],
    'local_only' => ['You can write to @talvera.site addresses; sending outside is for the admin only.', 'Puoi scrivere agli indirizzi @talvera.site; l\'invio all\'esterno è riservato all\'admin.'], 'a_none' => ['No addresses yet: make one above and give it to a user.', 'Nessun indirizzo: creane uno qui sopra e assegnalo a un utente.'],
    'a_owner' => ['owner', 'di'], 'a_sure' => ['Delete the address? The messages stay.', 'Eliminare l\'indirizzo? I messaggi restano.'],
    'no_to' => ['Write who it is for', 'Scrivi a chi è destinato'], 'cc' => ['Cc', 'Cc'], 'bcc' => ['Bcc', 'Ccn'], 'sending' => ['Sending…', 'Invio in corso…'], 'undo_ok' => ['Sending cancelled.', 'Invio annullato.'], 'not_sent' => ['Not sent: ', 'Non inviato: '], 'refused' => ['Not delivered: ', 'Non consegnato: '],
    'autosaved' => ['Draft saved at ', 'Bozza salvata alle '], 'sig_saved' => ['Signature saved.', 'Firma salvata.'], 'new_mail' => ['new messages', 'nuovi messaggi'], 'preview' => ['Open', 'Apri'], 'wrong' => ['Something went wrong. Try again in a moment.', 'Qualcosa è andato storto. Riprova tra un momento.'],
    'moved' => ['Moved to trash.', 'Spostato nel cestino.'], 'restored' => ['Restored.', 'Ripristinato.'], 'deleted' => ['Deleted.', 'Eliminato.'], 'draft_to' => ['Draft', 'Bozza'],
    'back' => ['Back', 'Indietro'], 'star' => ['Star', 'Metti tra gli speciali'], 'unstar' => ['Remove from starred', 'Togli dagli speciali'], 'mark_unread' => ['Mark as unread', 'Segna come non letto'], 'trash' => ['Move to trash', 'Sposta nel cestino'], 'restore' => ['Restore', 'Ripristina'], 'del_forever' => ['Delete forever', 'Elimina per sempre'],
    'select' => ['Select', 'Seleziona'], 'sel_n' => ['{n} selected', '{n} scelti'], 'remove' => ['Remove', 'Togli'], 'search_title' => ['Results for “{q}”', 'Risultati per «{q}»'], 'site_mail' => ['Site mail', 'Mail del sito'],
    'e_inbox' => ['Nothing in the inbox. New messages show up here by themselves.', 'Niente in arrivo. I nuovi messaggi compaiono qui da soli.'], 'e_starred' => ['No starred messages. Tap the star on a message to keep it here.', 'Nessun messaggio speciale. Tocca la stella di un messaggio per tenerlo qui.'],
    'e_sent' => ['You have not sent anything yet. Press Compose to write.', 'Non hai ancora inviato niente. Premi Scrivi per cominciare.'], 'e_draft' => ['No drafts. What you start writing is saved here by itself.', 'Nessuna bozza. Quello che inizi a scrivere si salva qui da solo.'],
    'e_trash' => ['The trash is empty.', 'Il cestino è vuoto.'], 'e_label' => ['No messages with this label. Open a message and use the tag button.', 'Nessun messaggio con questa etichetta. Apri un messaggio e usa il tasto etichetta.'], 'e_search' => ['No result. Try other words, or part of an address.', 'Nessun risultato. Prova con altre parole o con una parte dell\'indirizzo.'],
    'e_sys' => ['The site has not sent any mail yet.', 'Il sito non ha ancora inviato posta.'], 'load_err' => ['The mail did not load. Check the connection and press Refresh.', 'La posta non si è caricata. Controlla la connessione e premi Aggiorna.'],
    'read_err' => ['This message did not open. Press Back and try again.', 'Questo messaggio non si è aperto. Premi Indietro e riprova.'],
];
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('Mail', 'Posta') ?> — Talvera · vector-box</title>
    <script src="../js/csrf.js?v=<?= $v ?>"></script>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/mail.css?v=<?= $v ?>">
    <script src="../js/window_manager.js?v=<?= $v ?>" defer></script>
    <script src="../js/webmail.js?v=<?= $v ?>" defer></script>
</head>
<body class="wm" data-admin="<?= $admin ? '1' : '0' ?>">
    <?php // the icons the script draws: one <symbol> for each name of deskIcon() (the same single source) ?>
    <svg class="sr" aria-hidden="true" focusable="false"><?php foreach (array_keys(DESK_ICONS) as $n): ?><symbol id="i-<?= $n ?>" viewBox="0 0 24 24"><?= DESK_ICONS[$n] ?></symbol><?php endforeach; ?></svg>
    <header class="wm-top">
        <button type="button" class="wm-ico wm-burger" id="wm-burger" aria-label="<?= tt('Menu', 'Menu') ?>" aria-expanded="false" aria-controls="wm-rail"><?= deskIcon('menu') ?></button>
        <a class="wm-home" href="../index.php">Talvera</a>
        <h1 class="wm-h1"><?= tt('Mail', 'Posta') ?></h1>
        <form id="wm-search" class="wm-search" role="search">
            <input id="wm-q" type="search" placeholder="<?= tt('Search mail', 'Cerca nella posta') ?>" aria-label="<?= tt('Search mail', 'Cerca nella posta') ?>" autocomplete="off">
        </form>
        <div id="wm-bulk" class="wm-bulk" role="toolbar" aria-label="<?= tt('Selected messages', 'Messaggi scelti') ?>" hidden>
            <button type="button" class="wm-ico" id="wm-unsel" aria-label="<?= tt('Clear the selection', 'Togli la selezione') ?>" title="<?= tt('Clear the selection', 'Togli la selezione') ?>"><?= deskIcon('close') ?></button>
            <b id="wm-bulk-n" aria-live="polite"></b>
            <button type="button" class="wm-ico" data-bulk="read" aria-label="<?= tt('Mark as read', 'Segna come letto') ?>" title="<?= tt('Mark as read', 'Segna come letto') ?>"><?= deskIcon('maildone') ?></button>
            <button type="button" class="wm-ico" data-bulk="unread" aria-label="<?= tt('Mark as unread', 'Segna come non letto') ?>" title="<?= tt('Mark as unread', 'Segna come non letto') ?>"><?= deskIcon('mail') ?></button>
            <?= $labelPicker ?>
            <button type="button" class="wm-ico" data-bulk="trash" aria-label="<?= tt('Move to trash', 'Sposta nel cestino') ?>" title="<?= tt('Move to trash', 'Sposta nel cestino') ?>"><?= deskIcon('trash') ?></button>
            <button type="button" class="wm-ico" data-bulk="restore" aria-label="<?= tt('Restore', 'Ripristina') ?>" title="<?= tt('Restore', 'Ripristina') ?>" hidden><?= deskIcon('restore') ?></button>
            <button type="button" class="wm-ico" data-bulk="delete" aria-label="<?= tt('Delete forever', 'Elimina per sempre') ?>" title="<?= tt('Delete forever', 'Elimina per sempre') ?>" hidden><?= deskIcon('close') ?></button>
        </div>
        <button type="button" class="wm-compose wm-compose-top" aria-label="<?= tt('Compose', 'Scrivi') ?>"><?= deskIcon('compose') ?><span class="wm-t"><?= tt('Compose', 'Scrivi') ?></span></button>
    </header>
    <div class="wm-scrim" id="wm-scrim" hidden></div>
    <div class="wm-app" id="wm-app" data-view="list">
        <nav class="wm-rail" id="wm-rail" aria-label="<?= tt('Folders', 'Cartelle') ?>">
            <button type="button" class="wm-compose wm-compose-rail"><?= deskIcon('compose') ?><span class="wm-fn"><?= tt('Compose', 'Scrivi') ?></span></button>
            <?php foreach ($folders as [$key, $icon, $name]): ?>
            <button type="button" class="wm-folder" data-folder="<?= $key ?>" title="<?= $name ?>"><?= $icon[0] === '.' ? '<i class="wm-dot l-' . substr($icon, 1) . '"></i>' : deskIcon($icon) ?><span class="wm-fn"><?= $name ?></span><b id="wm-n-<?= $key ?>"></b></button>
            <?php endforeach; ?>
            <div class="wm-rail-foot">
                <button type="button" class="wm-folder" id="wm-settings-btn" title="<?= tt('Settings', 'Impostazioni') ?>"><?= deskIcon('settings') ?><span class="wm-fn"><?= tt('Settings', 'Impostazioni') ?></span></button>
                <div class="wm-rail-links"><?= nightButton(pageLang()) ?><a class="wm-lang" href="?lang=<?= $other ?>" hreflang="<?= $other ?>" aria-label="<?= $other === 'en' ? 'English' : 'Italiano' ?>" title="<?= $other === 'en' ? 'English' : 'Italiano' ?>"><?= strtoupper($other) ?></a></div>
            </div>
        </nav>
        <section class="wm-listcol" aria-label="<?= tt('Messages', 'Messaggi') ?>">
            <div class="wm-listhead">
                <input type="checkbox" class="wm-all" id="wm-all" aria-label="<?= tt('Select all', 'Seleziona tutto') ?>" title="<?= tt('Select all', 'Seleziona tutto') ?>">
                <h2 id="wm-title"></h2>
                <button type="button" class="wm-ico" id="wm-empty" hidden><?= deskIcon('trash') ?><span class="wm-t"><?= tt('Empty', 'Svuota') ?></span></button>
                <button type="button" class="wm-ico" id="wm-refresh" aria-label="<?= tt('Refresh', 'Aggiorna') ?>" title="<?= tt('Refresh', 'Aggiorna') ?>"><?= deskIcon('refresh') ?></button>
            </div>
            <p id="wm-note" class="wm-note" role="status"></p>
            <div id="wm-list" class="wm-list" aria-live="polite"></div>
        </section>
        <main class="wm-pane" id="wm-pane">
            <div id="wm-none" class="wm-none"><?= deskIcon('mail') ?><p><?= tt('Choose a message', 'Scegli un messaggio') ?></p></div>
            <article id="wm-read" class="wm-read" hidden></article>
            <section id="wm-set" class="wm-set" hidden aria-labelledby="wm-set-h">
                <div class="wm-rbar"><button type="button" class="wm-ico wm-back" aria-label="<?= tt('Back', 'Indietro') ?>" title="<?= tt('Back', 'Indietro') ?>"><?= deskIcon('back') ?></button><h2 id="wm-set-h"><?= tt('Settings', 'Impostazioni') ?></h2></div>
                <div class="wm-set-in">
                    <section><h3><?= tt('Address in use', 'Indirizzo in uso') ?></h3><p id="wm-mine"></p>
                        <?php if ($admin): ?><select id="wm-switch" class="wm-field" aria-label="<?= tt('Address in use', 'Indirizzo in uso') ?>" hidden></select><?php endif; ?></section>
                    <section><h3><?= tt('Signature', 'Firma') ?></h3>
                        <select id="wm-sigaddr" class="wm-field" aria-label="<?= tt('Address', 'Indirizzo') ?>" hidden></select>
                        <textarea id="wm-sigtxt" class="wm-field" rows="3" maxlength="500" aria-label="<?= tt('Signature', 'Firma') ?>" placeholder="<?= tt('Signature for this address', 'Firma per questo indirizzo') ?>"></textarea>
                        <p><button type="button" class="wm-pill" id="wm-sigsave"><?= tt('Save signature', 'Salva la firma') ?></button> <span id="wm-sigmsg" class="muted" role="status"></span></p></section>
                    <section class="wm-keysec"><h3><?= tt('Keyboard shortcuts', 'Scorciatoie da tastiera') ?></h3>
                        <dl class="wm-keys"><?php foreach ([['c', tt('write', 'scrivi')], ['/', tt('search', 'cerca')], ['r', tt('reply', 'rispondi')], ['a', tt('reply all', 'rispondi a tutti')], ['f', tt('forward', 'inoltra')], ['# / ' . tt('Del', 'Canc'), tt('to the trash', 'nel cestino')], ['u', tt('back to the list', 'torna all\'elenco')], ['Ctrl+' . tt('Enter', 'Invio'), tt('send (while writing)', 'invia (mentre scrivi)')], ['Esc', tt('save and close the message', 'salva e chiudi il messaggio')], ['?', tt('open these settings', 'apri queste impostazioni')]] as [$k, $d]): ?><div><dt><kbd><?= htmlspecialchars($k) ?></kbd></dt><dd><?= htmlspecialchars($d) ?></dd></div><?php endforeach; ?></dl></section>
                    <section id="wm-bellsec" hidden><h3><?= tt('Notifications', 'Notifiche') ?></h3><p><button type="button" class="wm-pill" id="wm-bell"><?= deskIcon('bell') ?> <?= tt('Desktop notifications for new mail', 'Notifiche sul desktop per le nuove mail') ?></button></p></section>
                    <?php if ($admin): ?>
                    <section><h3><?= tt('Addresses', 'Indirizzi') ?></h3><div id="wm-addr"></div></section>
                    <section><h3><?= tt('Site', 'Sito') ?></h3><p class="wm-links"><button type="button" class="wm-pill" id="wm-sys"><?= deskIcon('os') ?> <?= tt('Site mail', 'Mail del sito') ?></button><a class="wm-pill" href="admin_users.php"><?= tt('Users', 'Utenti') ?></a><a class="wm-pill" href="newsletter.php">Newsletter</a></p></section>
                    <?php endif; ?>
                </div>
            </section>
        </main>
    </div>
    <form id="wm-win" class="wm-win" hidden aria-label="<?= tt('New message', 'Nuovo messaggio') ?>">
        <div class="wm-win-head"><b id="wm-win-title"><?= tt('New message', 'Nuovo messaggio') ?></b><button type="button" class="wm-ico" id="wm-win-close" aria-label="<?= tt('Save and close', 'Salva e chiudi') ?>" title="<?= tt('Save and close', 'Salva e chiudi') ?>"><?= deskIcon('close') ?></button></div>
        <label class="wm-fl" id="wm-fromrow"><span><?= tt('From', 'Da') ?></span><select id="wm-from"></select></label>
        <datalist id="wm-contacts"></datalist>
        <label class="wm-fl"><span><?= tt('To', 'A') ?></span><input id="wm-to" list="wm-contacts" placeholder="<?= tt('separate with commas', 'separa con virgole') ?>" autocomplete="off" maxlength="600"></label>
        <div class="wm-ccrow" id="wm-ccrow" hidden>
            <label class="wm-fl"><span>Cc</span><input id="wm-cc" list="wm-contacts" autocomplete="off" maxlength="600"></label>
            <label class="wm-fl"><span><?= tt('Bcc', 'Ccn') ?></span><input id="wm-bcc" list="wm-contacts" placeholder="<?= tt('hidden', 'nascosti') ?>" autocomplete="off" maxlength="600"></label>
        </div>
        <input id="wm-subject" placeholder="<?= tt('Subject', 'Oggetto') ?>" aria-label="<?= tt('Subject', 'Oggetto') ?>" maxlength="150" autocomplete="off">
        <textarea id="wm-body" rows="12" maxlength="50000" aria-label="<?= tt('Message', 'Messaggio') ?>"></textarea>
        <div id="wm-sigbox" class="wm-sigbox" hidden><textarea id="wm-sig" rows="3" maxlength="500" placeholder="<?= tt('Signature for this address', 'Firma per questo indirizzo') ?>" aria-label="<?= tt('Signature', 'Firma') ?>"></textarea><button type="button" class="wm-pill" id="wm-sig-save"><?= tt('Save signature', 'Salva la firma') ?></button></div>
        <div id="wm-files" class="wm-files"></div>
        <input type="file" id="wm-file" multiple hidden>
        <div class="wm-win-foot"><button type="submit" class="wm-send" id="wm-send"><?= tt('Send', 'Invia') ?></button><button type="button" class="wm-ico" id="wm-attach" title="<?= tt('Attach files', 'Allega file') ?>" aria-label="<?= tt('Attach files', 'Allega file') ?>"><?= deskIcon('clip') ?></button><button type="button" class="wm-ico" id="wm-cc-btn" aria-expanded="false" title="Cc / <?= tt('Bcc', 'Ccn') ?>" aria-label="Cc / <?= tt('Bcc', 'Ccn') ?>">Cc</button><button type="button" class="wm-ico" id="wm-sig-btn" aria-expanded="false" title="<?= tt('Signature', 'Firma') ?>" aria-label="<?= tt('Signature', 'Firma') ?>"><?= deskIcon('draft') ?></button><span id="wm-win-msg" class="muted" role="status"></span></div>
    </form>
    <div id="wm-undo" class="wm-undo" role="status" hidden><span id="wm-undo-txt"></span><button type="button" class="wm-pill" id="wm-undo-btn"><?= tt('Undo', 'Annulla') ?></button></div>
    <template id="wm-tpl-label"><?= $labelPicker ?></template>
    <script type="application/json" id="wm-i18n"><?= json_encode(array_map(fn($p) => $p[pageLang() === 'it' ? 1 : 0], $tr), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
</body>
</html>
