# vector-box — architettura e ricette

Questa pagina è per chi **modifica** il codice (il proprietario o una sessione di Claude). Dice dove sta ogni cosa, che
strada fa una richiesta e, in fondo, **quali file toccare** per i cambi più comuni. La guida per chi usa il sito, l'elenco
delle API e la pubblicazione sul server stanno in [DOCUMENTAZIONE.md](DOCUMENTAZIONE.md) e [DEPLOY.md](DEPLOY.md).

Prima di chiudere qualsiasi modifica: `bash tools/check.sh --changed` (sintassi di ogni file PHP e JS, poi i test che riguardano i file cambiati: circa 30 secondi). Prima di mettere online: `bash tools/check.sh` (tutti i test).
Con `--fast` controlla solo la sintassi, in pochi secondi.

---

## 1. Mappa delle cartelle

```
public/                 l'unica cartella servita da nginx
  index.php             la home (giochi, icone del resto, frase del giorno in dialetto, domanda del giorno, appunti: Wikipedia, strumenti, dialetti, desktop, account, novità, progetto,
                        mail temporanea; lettore, posta, Hunter e statistiche solo per chi può) e la pagina 404
  desktop.php           il desktop: icone, finestre, barra, menu ($APPS = elenco delle app; con una pagina, la finestra la mostra in un iframe)
  sitemap.php           elenco delle pagine pubbliche per i motori di ricerca
  pages/                una pagina per file: *.php passano da PHP, *.html sono giochi statici (pages/chat.php: stanze, messaggi privati e gruppi in un'app sola)
  api/                  endpoint JSON (un file = un indirizzo) e librerie (*_lib.php, helpers.php, database.php)
  includes/             pezzi di pagina: head.php (ogni pagina PHP), appunti-top.php (barra degli Appunti), ads.php,
                        home-access.php (chi vede le voci private della home e del desktop)
  js/                   uno script per pagina/finestra; una sottocartella per ogni gioco da festa (spia/ lupus/ botola/ codenames/ ...),
                        rogue/ per il Dungeon, strumenti/ per gli strumenti, i18n/ per le traduzioni, vendor/ per le librerie esterne
  css/                  uno stile per pagina; os/os-stili/base/layout/components/widgets sono del desktop
  assets/ errors/       icone, font, immagini; pagine di errore statiche (generate da tools/make-error-pages.py)
bin/                    programmi da riga di comando (cron/systemd), mai chiamati dal web
lib/                    codice Node usato da server.js e i JSON delle domande/parole dei giochi (letti dai *_lib.php)
server.js               hub Node della chat (SSE) e vecchio pannello: NON esegue PHP
tests/                  test automatici (node:test); tests/helpers.js avvia una copia pulita del sito
tools/                  check.sh, backup.sh, generatori (make-lefty-css.py, make-error-pages.py, build-botola-q.py, make-world-map.py, build-catena.py, build-vault.js),
                        stamp-assets.php, news.php, reset di password/TOTP, bot e bilanciamento del Dungeon, Whisper
docs/                   questa documentazione
data/                   (non in git, FUORI da public/) database SQLite, sessioni, libri, file delle classi, log
```

### `public/api/`: chi è cosa

| Tipo | File | Note |
|---|---|---|
| Fondamenta | `helpers.php`, `database.php`, `rate_limiter.php`, `debug_logger.php` | incluse da quasi tutto |
| Controllo e attacchi | `health.php`, `stato.php`, `attacks.php` (+ `bin/attacks-collect.php`) | `stato.php` (+ `stato_lib.php`): pagina pubblica `pages/stato.php`, un controllo al minuto al massimo; le misure (ogni 5 minuti, tabella `status_days`) le fanno `bin/mail-worker.php` o `bin/appunti-ai.php`. `health.php`: pubblico, per il monitor esterno (200/503, nessun dettaglio). `attacks.php`: riepilogo attacchi, velocità (`speed`), digest giornaliero (`data/digest.state`) |
| Sessione e account | `login.php`, `logout.php`, `check_session.php`, `save_theme.php`, `account_data.php` (+ `account_data_lib.php`), `get_user_profile.php`, `profilo.php` (+ `profilo_lib.php`), `sessions.php` (+ `sessions_lib.php`), `passkeys.php` (+ `webauthn_lib.php`), `totp.php` (+ `totp_lib.php`), `password_reset_lib.php`, `lang.php` | `totp.php` solo per l'admin |
| Chat | `get_feed.php`, `uplink_send.php`, `uplink_stream.php`, `rooms.php`, `delete_message.php`, `chat_typing.php`, `chat_react.php`, `chat_lib.php`, `dm.php`, `groups.php`, `guestbook.php`, `report.php`, `command.php` | stanze nascoste: vedi sezione 3 |
| Biblioteca | `books.php` (+ `books_lib.php`), `bookmarks.php`, `highlights.php`, `progress.php`, `reading_stats.php`, `book_tags.php`, `book_convert.php`, `cover_lib.php`, `epub_meta.php`, `moderate_book_access.php` | |
| Giochi con server | `poker.php` (+ `poker_stats.php`, `poker_leaderboard.php`), `spia.php` + `spia_lib.php` e un `<gioco>_lib.php` per ogni gioco da festa (`lupus_lib.php`, `cucu_lib.php`, `botola_lib.php`, `codenames_lib.php`, `catena_lib.php` per Wikisprint con gli amici, ...), `mappa.php` (le immagini della mappa per il Nascondino), `botola_solo.php`, `bandiere_solo.php`, `inventato_solo.php` | tutti i giochi da festa usano le stanze di `spia.php`; i `_solo` servono le modalità senza stanza |
| Giochi da soli e record | `records.php` (+ `records_lib.php`), `game_scores.php` (+ `game_scores_lib.php`), `parola.php` (+ `parola_top.php`, le serie più lunghe), `subnet.php` (+ `subnet_lib.php`), `vuln.php`, `roulette.php` (+ `roulette_lib.php`), `dungeon.php` (+ `dungeon_lib.php`) | record sull'account, classifiche Top 10, serie della Parola del giorno |
| Strumenti e pagine pubbliche | `get_ip.php` (l'IP di chi chiede, per gli strumenti), `meteo.php` (comando `meteo` del terminale; Open-Meteo gratis solo per uso non commerciale: `METEO=false` prima di mettere pubblicità), `domain_check.php` (+ `domain_check_lib.php`), `segreto.php`, `viaggio.php`, `cofano.php`, `dialetti.php` (+ `dialetti_lib.php`), `tempmail.php` (+ `tempmail_lib.php`), `news.php` (+ `news_lib.php`, `news_ideas.php`) | |
| Appunti di classe | `classi.php`, `appunti.php`, `calendario.php`, `bacheca.php`, `classifica.php`, `notifiche.php`, `condividi.php` | librerie: `classi_lib.php`, `appunti_lib.php`, `classifica_lib.php`, `notifiche_lib.php` |
| AI degli Appunti | `appunti_ai.php`, `classi_ai.php`, `gemini.php`, `appunti_studio_lib.php`, `appunti_zip.php`, `appunti_pptx.php`, `pdf_lib.php`, `appunti_demo.php` | l'AI gira dal lavoratore `bin/appunti-ai.php` |
| E-mail | `mailer.php` (coda e invio), `mail.php` (newsletter dell'admin), `webmail.php` (caselle personali, + `mail_files_lib.php` per gli allegati), `mail_inbound.php` (posta in arrivo dal Cloudflare Email Worker), `mail_link.php` (link nelle e-mail) | invio spento finché manca `MAIL_DRIVER` |
| Admin e stato | `admin_users.php`, `moderate_user.php`, `donors.php`, `get_log.php`, `status.php`, `pihole.php`, `telemetry.php`, `geoip.php`, `traceroute.php` (+ `traceroute_lib.php`), `hunter_hide.php`, `hunter_mail.php` | `hunter_hide.php`: anche per chi ha `can_use_hunter`; `hunter_mail.php`: solo con il token `HUNTER_MAIL_TOKEN` (per hunter.py) |
| Visite e pulizia | `visits.php`, `visit.php`, `bots.php`, `retention.php`, `webpush.php` | chiamate da `includes/head.php` |

---

## 2. La strada di una richiesta

### Una pagina PHP (`public/pages/*.php`, `public/index.php`)

1. `require_once includes/head.php`: manda le intestazioni di sicurezza (`sendPageSecurityHeaders()`), ferma i bot
   molesti (`botBlockIfAbusive()`), conta i bot dichiarati (le visite le manda `js/visit.js`, `visitScript()`), ogni tanto fa pulizia (`maybeRunRetention()`)
   e definisce `APP_VERSION`, il `?v=` di ogni CSS/JS.
2. `initSession()` (in `database.php`) apre la sessione, ricontrolla sul database che l'account esista e sia ancora
   admin, dà un nome `guest_xxxxxxxx` a chi non è entrato e **chiude subito la sessione** (sola lettura).
3. Nel `<head>` la pagina chiama `renderHead(...)`, che carica `js/csrf.js`, gli stili e gli script comuni.

### Una chiamata API (`public/api/*.php`)

Lo schema è sempre lo stesso; `public/api/mail.php` è un buon esempio corto da copiare.

```php
require_once __DIR__ . '/database.php';       // porta con sé helpers.php
require_once __DIR__ . '/rate_limiter.php';   // solo se serve checkRateLimit()

initSession();                                // sola lettura; initSession(true) + session_write_close() se scrivi $_SESSION
requireLogin();                               // oppure requireAdmin(), oppure niente se è pubblico
$me = (int)$_SESSION['user_id'];

try {
    $db = getDbConnection();                  // apre SQLite e, solo se serve, applica le migrazioni
    if ($_SERVER['REQUEST_METHOD'] === 'GET') { /* ...letture... */ }

    requireCsrf();                            // OBBLIGATORIO prima di ogni modifica
    $in = readJsonBody();
    if (!checkRateLimit('nome_azione', 60, 3600, 'user:' . $me)) jsonFail('slow_down', 'Too many requests', 429);
    /* ...modifica... */
    jsonResponse(['success' => true]);
} catch (Throwable $e) {
    failInternal('NOME', $e);                 // scrive in data/system_errors.log, al browser va un testo generico
}
```

- **Risposte:** `jsonResponse($array, $status)` manda il JSON e termina. `jsonFail($code, $message, $status)` è il
  rifiuto standard `{success:false, code, error}`: `code` è la parola che il JavaScript controlla, `error` il testo.
  (`apFail` in `appunti.php` fa lo stesso e aggiunge `Cache-Control: no-store`; `spiaFail` ha una forma sua.)
- **CSRF:** il token sta in `$_SESSION['csrf_token']`; `public/js/csrf.js` avvolge `fetch` e lo aggiunge da solo
  nell'intestazione `X-CSRF-Token` di ogni scrittura verso il sito. Nelle pagine basta usare `fetch`.
- **Limiti di frequenza:** `checkRateLimit('secchio', quante, in_quanti_secondi, chiave)` in `rate_limiter.php`. I numeri
  stanno scritti nel punto in cui si usano, accanto al nome del secchio: per trovarli tutti,
  `grep -rn "checkRateLimit(" public`. Senza chiave limita per indirizzo IP (`getClientIp()`); con `'user:' . $me` per account.
- **Database:** un solo file SQLite. Lo schema cambia **solo** con le migrazioni: `runMigrations()` chiama in ordine
  `migrateV1()` ... fino a `DB_SCHEMA_VERSION`, dentro una transazione, quando il file è a una versione più vecchia.
- **Errori:** mai `$e->getMessage()` al browser; sempre `failInternal()`.
- **IP del visitatore:** sempre `getClientIp()` (crede a `X-Forwarded-For` solo dai proxy di `TRUSTED_PROXIES`).

### Una pagina statica di gioco (`public/pages/*.html`)

Non passa da PHP: nessuna sessione, nessuno script scritto dentro la pagina (la CSP lo vieta), solo file con `?v=`,
che `php tools/stamp-assets.php` calcola dal contenuto dopo ogni modifica. I giochi da festa parlano con `api/spia.php` e registrano la visita
con `js/visit.js`; i giochi da soli girano nel browser e tengono i record nel `localStorage`; con un account li
sincronizzano anche con `api/records.php` (`js/records.js`), e Tetris, 2048, Snake, Campo minato e Subnetting rush
mandano il punteggio alle classifiche di `api/game_scores.php` (`js/arcade-scores.js`). La Sfida del giorno del Dungeon manda
le mosse, non il punteggio: `api/dungeon_lib.php` le rigioca con Node (`lib/dungeon-verify.js`, avviato da PHP; vedi `docs/ROGUELIKE.md`).

---

## 3. Come girano i dati

**Chat.** `pages/chat.php` + `js/chat.js` (stile in `css/chat.css`) è l'app unica di stanze e messaggi privati: indirizzi `#room/<id>`, `#dm`, `#dm/<nome>`, `#group/<id>`, nessuna dipendenza dal desktop. Legge con `api/get_feed.php` e resta in ascolto su `api/uplink_stream.php` (o sull'hub
Node, se configurato: `chatStreamConfig()` in `helpers.php`). Si scrive con `api/uplink_send.php`, che salva nel
database e avvisa l'hub con `notifyChatHub()`. Le stanze sono in `api/rooms.php`: `is_private = 1` = scrive solo
l'admin, `is_hidden = 1` = legge solo l'admin (`isRoomHidden()`); una stanza nascosta va filtrata **in tutti e tre**:
feed, stream, invio (e in voti, reazioni e citazioni). Sondaggi (`/poll`), citazioni e reazioni: `api/chat_lib.php` compone il
messaggio per tutti e tre (`chatMessages()`) e dice chi può scrivere (`chatRoomRefusal()`), `api/chat_react.php` riceve voti e
reazioni, poi parte l'evento `update` (hub: solo i totali; stream PHP: segue `transmissions.changed_at`). Un messaggio tolto
porta via sondaggio e reazioni con un trigger. I messaggi privati sono a parte, in `api/dm.php` (stessa pagina, `js/chat.js`): `thread` segna letto, `thread&peek=1` no (si usa quando la conversazione non è davvero visibile).

**Gruppi.** `api/groups.php` + tabelle `chat_group*` (v112), separate da quelle delle stanze: un messaggio di un gruppo non deve mai arrivare a chi non ne fa
parte. Ogni richiesta passa da `groupOf()` (chi non è membro riceve 404, admin compreso); niente hub, `get_feed` o stream: la pagina chiede `since` ogni 4
secondi. In `js/chat.js` un gruppo è una stanza che si chiama `g:<id>`: messaggi, sondaggi, reazioni e citazioni sono lo stesso codice
(`chatMessages(…, CHAT_GROUP)`), ma stream, "sta scrivendo" e notifiche del browser lo saltano (`isGroup()`). Chi esce passa da `chatGroupLeave()`: il
proprietario diventa chi c'è da più tempo, un gruppo vuoto si elimina. Le schede Persone / Stanze pubbliche: `setTab()`. Test: `tests/gruppi.test.js`
(quello `LEAK` prova tutte le porte: aggiungi lì ogni endpoint nuovo che legge la chat), `tests/gruppi-schermo.test.js`.

**Privati cifrati.** `js/dm-cifra.js` fa i conti (ECDH P-256, HKDF, AES-GCM; chiave privata avvolta con la frase via PBKDF2),
`js/chat.js` decide quando (`loadCtx()`: `plain`, `sealed`, `locked`, `changed`, `stopped`; si scrive solo nei primi due), il server
conserva e rifiuta un testo in chiaro se tutti e due hanno la cifratura accesa. `dm_keys`: l'ultima riga di una persona è la sua chiave;
delle vecchie resta la parte pubblica. Il browser ricorda in IndexedDB (`vb-dm-<id>`) la propria chiave e quelle viste degli altri:
se una cambia, avvisa e si ferma. Chi tocca questo codice non deve mai far tornare in chiaro una conversazione da sola.

**Appunti di classe.** Le classi, i membri, i ruoli e l'orario sono di `api/classi.php` (+ `classi_lib.php`); il
materiale, i documenti, i quiz e le verifiche di `api/appunti.php` (+ `appunti_lib.php`); argomenti, compiti e
turni di `api/calendario.php`; annunci di `api/bacheca.php`; punti di `api/classifica.php`; campanella e Web Push di
`api/notifiche.php`. I file caricati passano dalla coda a pezzi (`js/appunti-upload.js` → azioni `upload_*`) e finiscono
in `data/appunti/<classe>/`; ogni lavoro della coda porta l'account che l'ha creato (`owner`) e il server lo rifiuta (`other_account`) se è entrato qualcun altro. I file in coda di chi non torna su quel dispositivo per 30 giorni li cancella la visita di un altro account. I documenti dell'AI **non si scrivono mai in una richiesta web**: `bin/appunti-ai.php` (ogni 5 minuti) chiama le
funzioni di `api/appunti_ai.php` e `api/notifiche_lib.php`. L'indice di ricerca (`notes_fts`) è tenuto da trigger:
basta scrivere il materiale con INSERT/UPDATE/DELETE normali. Le risposte dei quiz le giudica il server
(`quiz_answer`, `review_answer`): la risposta giusta non va mai mandata alla pagina prima.
Le flashcard (`pages/appunti-flashcard.php`, `api/flashcard.php`) hanno le tabelle `flash_decks`, `flash_cards` e `flash_progress`; quando torna una carta lo
decide `flashNext()` in `api/flashcard_lib.php`. Due copie aperte: il mazzo ha una `version` (salvare quella vecchia dà 409 `changed` e la pagina unisce le
modifiche); la verifica simulata manda con `knew` i testi che conosce, e una risposta aperta cambiata altrove tiene tutti e due i testi.
«Chiedi agli appunti» (`ask`) e «Verifica simulata» (`exam_*`, tabella `exam_sims`) stanno in `api/appunti_studio_lib.php`: qui l'AI risponde
mentre la persona aspetta, con **una sola chiamata** (`no_retry`) del modello veloce, limiti al giorno per persona e per sito e l'interruttore
`AI_STUDY`. Materiale, domande e risposte degli studenti partono sempre come JSON nella parte utente, mai nelle istruzioni; fonti e punteggi
li controlla il server. Una verifica la legge solo chi l'ha fatta: ogni query ha `user_id`, anche per l'admin.
Lato browser: `js/appunti-common.js` (funzioni comuni a tutte le pagine degli Appunti), poi uno script per pagina
(`appunti.js`, `appunti-archivio.js`, `appunti-carica.js`, `appunti-impostazioni.js`...).

**Giochi.** L'elenco è `includes/giochi-elenco.php`. Giochi da festa: stato in JSON per stanza, cambiato dentro
transazioni in `spia_lib.php` e nel `<gioco>_lib.php` di ciascuno, tutti dietro `api/spia.php`; domande e parole stanno in `lib/<gioco>-q.json`.
I testi: quelli comuni in `js/spia/i18n.js` (italiano, inglese) e in `i18n-es/-fr/-de.js`, scaricati al primo uso di quella lingua; quelli di un gioco in `js/<gioco>/texts.js`. Con più persone sullo stesso telefono
`partyNextOnPhone()` ridà il tempo intero a chi riceve il telefono. Partite a turni: `api/partite.php` + `partite_lib.php`, con le regole di `tavolo_lib.php`. Poker: `api/poker.php`,
ogni mossa in una sola transazione `BEGIN IMMEDIATE`. Giochi da soli: tutto nel browser, le regole in un file JS che
funziona anche in Node (così i test le provano senza browser). Roulette: estrae e paga `api/roulette.php`, con fiches sue (`roulette_accounts`; il poker non ha un saldo
dell'account, le fiches stanno sul posto al tavolo); `play_id` è l'id del giro: ripetuto, ridà lo stesso risultato. Una casella è l'insieme dei suoi numeri e paga 36 / quanti sono.

**Profili.** `api/profilo_lib.php` è l'unica fonte dei numeri di un account, per tre cose: `pages/profilo.php` (`profileView()` decide chi vede cosa: un profilo
nascosto e uno che non esiste danno la stessa risposta), i traguardi (`achievementsCheck()`, a fine partita e all'apertura del profilo) e `pages/anno.php`
(`yearOf()`). Le partite delle stanze stanno in `room_months`, un conto per mese senza giorno né ora, dalla data `room_stats_since`: contano solo se sul telefono
gioca una persona sola e hanno giocato almeno due persone diverse. Prima di mostrare un numero dell'anno guarda in `retention.php` se i dati restano tutto l'anno.

**E-mail.** Chi vuole mandare un messaggio chiama `mailEnqueue()` (`api/mailer.php`): una riga nella coda. La coda la
svuotano `bin/appunti-ai.php` (ogni minuto, dopo le campanelle) e, se installato, `bin/mail-worker.php`, con `mailProcessQueue()` → `mailTransport()`:
attese crescenti (`MAIL_WAITS`), stessa `Idempotency-Key` a ogni tentativo, niente parte dopo 24 ore; se una mail di una persona è persa, `mailGiveUp()` la avvisa. Con `MAIL_DRIVER` vuoto non
parte niente; con `log` finisce in `data/mail.log` (così lavorano i test). I link dentro le e-mail (conferma, disiscrizione)
sono firmati con `mailToken()` e arrivano a `api/mail_link.php`.

**Admin.** Tre posti: i comandi del terminale (`js/admin_commands.js` → `api/moderate_user.php`,
`api/moderate_book_access.php`, `api/delete_message.php`...), il pannello delle persone (`pages/admin_users.php` +
`js/admin_users.js` → `api/admin_users.php`, dove si danno anche i permessi libri, posta, posta verso l'esterno, Hunter e CV)
e la newsletter (`pages/newsletter.php` + `js/newsletter.js` → `api/mail.php`). La posta personale (`pages/mail.php` + `js/webmail.js` → `api/webmail.php`) è dell'admin
e degli account con il permesso.
Ogni endpoint admin chiama `requireAdmin()` (che rilegge dal database se l'account è ancora admin) e `requireCsrf()`.

---

## 4. Ricette

### Fare una pagina con l'aspetto del sito (la "scrivania")
`require_once includes/scrivania.php` prima di qualunque output (legge la sessione se il visitatore ne ha già una), poi `deskHead('../')` nell'`<head>` prima del
css della pagina, `deskBar('../', pageLang(), '<sezione>', [parametri da tenere nel cambio lingua])` all'inizio del `<body>` e
`<main class="doc win"><?= deskTitle() ?><div class="in">…</div></main>`. Colori e bottoni sono in `css/scrivania.css` (`--win --card --line --ink --ink-2 --link`, `.btn`, `.btn.quiet`, `.cta`).
Il **ritorno indietro** è lo stesso bottone tondo ovunque: `button.back-round` (con l'icona `back`) e `a.back-text` (con il nome della pagina) in `scrivania.css`; i giochi, il lettore e gli appunti, che non caricano quel file, hanno la stessa regola nel loro css (`tests/indietro.test.js`).
Modalità notte: `js/tema.js` mette `html.night` (segue il dispositivo; il pulsante nella barra è `nightButton()`), e le variabili cambiano valore da sole. Quindi mai `#fff` o altri colori scritti a mano: `--card` per un riquadro, `--win` per il testo su `--ink`, `--bad --good --warn --info` per gli esiti. Una pagina senza `deskHead()` chiama `nightScript('../')` prima del suo css.
I giochi piccoli da soli (Tetris, Parola, scacchi, segnapunti... le 38 pagine con `css/arcade.css`) hanno lo stesso aspetto, con la stessa tavolozza copiata dentro `arcade.css` (`tests/arcade-stile.test.js` controlla che sia uguale: se cambi `scrivania.css`, cambia anche lì), `js/tema.js` nell'`<head>` e `--wide` su `body` per una finestra più larga; un tabellone scuro ridefinisce lì le sue variabili (`--ink`, `--accent`...). Tengono il loro aspetto la cantina, il Vault, i giochi di gruppo (`css/spia.css`) e il poker. `pages/chat.php` (con `css/chat.css`) e `desktop.php` usano questo, il desktop con `css/os.css` sopra ai vecchi `base/layout/components/widgets.css` (in comune con i due giochi di hacking). Gli stili del desktop sono classi di `<html>` (`cyber`, `aero`, `retro1999`; nessuna = Talvera) in `css/os-stili.css` e `css/retro1999.css`; le loro variabili stanno in `css/scrivania.css`. Una pagina aperta in una finestra ha `html.inwin` e prende lo stile da `window.vbDress()` (`js/os.js`), quindi con le variabili di `scrivania.css` funziona senza altro. La notte (`html.night`) vale anche per `aero` e `retro1999` (`html.aero.night`, `html.retro1999.night`); `cyber` è sempre scuro. Aggiungere un'app: una riga in `$APPS` di `desktop.php`.
I file del desktop e del terminale sono un albero solo (`fileSystem` in `js/commands.js`, `localStorage` `vectorbox_vfs`): chi lo cambia chiama `saveFileSystem()`, che avvisa tutti con l'evento `vb-files`. Finestra File, icone sullo sfondo, cestino (`~/.Trash`), annulla/ripeti, file portati dal computer e menu del tasto destro sono in `js/os-file.js`; Blocco note, Visore, immagine come sfondo e widget in `js/os-app.js`; menu della barra, calendario, "mostra il desktop" e file nella ricerca in `js/os-barra.js`. Paint è in `js/os-paint.js`: un disegno è un solo PNG in `vbBytes`, riscritto sopra al vecchio a ogni salvataggio con `vbBytes.put()` (che gli dà un posto nuovo se una copia usa gli stessi byte); l'elemento ha `by: 'paint'` e si apre lì invece che nel Visore; ogni passo di «annulla» tiene solo il rettangolo cambiato (100 passi o 32 MB). Musica è in `js/os-musica.js`: suona i file audio di File e quelli aperti dal dispositivo (questi non si copiano se non si preme «Tieni»); tiene un solo indirizzo `blob:` per volta, la scaletta (`vb_os_music`) ricorda solo i percorsi di File, il suono passa da un `AnalyserNode` per le barre e poi dal volume. Ritmo è in `js/os-ritmo.js`: un ritmo è un testo JSON con il nome che finisce in `.beat` (`isBeat()`: si apre lì invece che nel Blocco note; `read()` prende solo ciò che conosce); i suoni sono calcolati a numeri in `SOUNDS` e lo stesso mixer serve per le casse e per il WAV. Le note si danno all'orologio audio 0,12 s prima (1,6 s con la pagina nascosta) e le luci seguono quell'orologio. Il WAV si fa con `OfflineAudioContext` una battuta alla volta (in un pezzo solo una canzone lunga ci mette più di un minuto) e va in `~/Music` con `vbFiles.toMusic()`. I suoni registrati (`mine`, righe dopo le otto) e la voce (`voice`) sono WAV in `vbBytes`, scritti quando si salva: nel testo del `.beat` c'è solo il loro posto (`"blob":"…","size":…`, che `os-bytes.js` legge per contarli e liberarli); se mancano, la riga resta muta e lo si dice. La voce si aggiunge al WAV dopo le battute, con la formula di tanh(a + b). Il microfono passa sempre da `vbMic()` in `js/os-registratore.js` (Registratore): uno alla volta, chiesto solo al tocco, spento con `track.stop()` a stop, finestra chiusa o ridotta, pagina nascosta o lasciata; `js/os-microfono.js` gira nel thread audio e dà a ogni pezzo la sua ora, perché il browser ne salta qualcuno. Le modifiche del Registratore sono numeri applicati all'originale (`change()`). `desktop.php` manda un `Permissions-Policy` suo con `microphone=(self)`. La bestiola è in `js/os-animale.js`: disegnata in SVG, spenta all'inizio (`vb_os_pet`), solo su schermo grande; da ferma ha un timer solo e nessun fotogramma, si muove con `animate()` e segue le finestre con un `MutationObserver`; ha lo `z-index` della finestra su cui sta, e sulla barra passa dietro a tutte. I virus finti (`js/os-virus.js`, `css/os-virus.css`, prova `tests/desktop-virus.test.js`) sono sei scherzi da togliere di mezzo: niente server, e **non scrivono mai** file, impostazioni o testi del visitatore (solo `vb_os_virus`: quali ha battuto, il file di oggi, spento o no). I loro file non stanno in `fileSystem` ma in un elenco a parte (`#files-odd`), le loro finestre non hanno `id`, così `window_manager.js` le muove e non le salva: chi scorre le finestre cerca `.draggable-window[id]`. Ogni effetto mette in `run.undo` come si toglie; «Basta, ripulisci», Esc e la vittoria passano tutti da `clean()`. `ps`, `kill` e `virus` sono in `js/terminal-extra.js`. Il salvaschermo è in `js/os-salva.js` (`css/os-salva.css`, prova `tests/desktop-salvaschermo.test.js`; `vb_os_saver` = `{kind, min}`, `min` 0 = mai): uno nuovo è una voce di `KINDS` più una `<option>` in `desktop.php`, disegna solo dentro `every()` (che si ferma da solo e a pagina nascosta) e ridisegna solo ciò che cambia. Non parte se qualcosa suona: una finestra che suona o registra mette la classe `on` sul suo `.os-pad`. Il tasto o il clic che lo toglie viene mangiato lì, quindi il file sta prima di quelli che ascoltano i tasti. Gli obiettivi nascosti sono in `js/os-obiettivi.js` (`vb_os_goals`): uno nuovo è una riga di `GOALS`, e l'app dice che è successo con `window.vbDid?.('id')`; si passa solo **che cosa** è stato fatto, mai nomi, testi o file. L'avviso sta nella barra e aspetta se la barra non si vede. Un elemento con la classe `drop` riceve ciò che ci si trascina sopra: `vbPath` è una cartella, `vbDrop(lista)` una finestra che prende file del computer o percorsi di File. Tutti usano `window.vbFiles`.
`pages/manda.php` (`js/manda.js`) manda file da un browser all'altro dello stesso account con WebRTC: `api/device_send.php` li fa solo incontrare, i file non arrivano al server. La finestra File le lascia i file in IndexedDB, chiave `send` di `vbBytes`, e la pagina li prende con `vbTake()`.
`pages/telecomando.php` (`js/telecomando.js`) fa dei telefoni dei telecomandi Wii per Dolphin: telefono -> pagina sul computer con WebRTC (`api/pad_signal.php` li fa solo incontrare) -> programma `assets/telecomando/telecomandi.py` su `ws://127.0.0.1:26761` (permesso dalla CSP solo a questa pagina, `VB_PAD_PAGE`) -> Dolphin con il protocollo DSU, UDP 26760. Un pacchetto è di 38 byte (`PHONE` nel programma, `PACKET` nella pagina): cambiali insieme, e con loro la versione (`v` nel programma, `VERSION` nella pagina, il nome del file scaricato).
Un elemento è `{type:'dir', children, t}`, `{type:'file', content, t}`, un file con i byte `{…, content:'', blob, size, mime}` (i byte stanno in IndexedDB, `js/os-bytes.js`: si cancellano solo quando l'elemento è eliminato per sempre, mai cercando quelli "non usati") o un collegamento `{…, link:true, content:'/pages/…'}` (vale solo se la pagina è in `termPlaces()`). `t` = ultima modifica in ms: chi crea o cambia un elemento la scrive.
Non tenere mai un pezzo dell'albero in una variabile: un'altra scheda (evento `storage`) o l'account può sostituire `fileSystem['~']`; si riparte sempre dal percorso. Un file portato dentro non si apre mai come documento del sito: immagini in `<img>` (gli SVG come `data:`), PDF disegnati da pdf.js, il resto solo da scaricare. `VB_FILES_PAGE` aggiunge `media-src blob:` alla CSP di `desktop.php`.
Gli sfondi sono in `css/os-sfondi.css` (`data-wall` su `<html>`, uno per stile, scelto con `vbWall()` di `js/os.js`); una finestra che deve chiedere prima di chiudersi ha `vbClose()` (`false` = non ancora).
`pages/browser.php` (`js/browser.js`) mostra siti di altri in un `<iframe sandbox>`: è l'unica pagina con `https:` in `frame-src` (`define('VB_BROWSER_PAGE', true)`, letto da `sendPageSecurityHeaders()`). Il server non scarica niente: niente proxy. I siti che rifiutano la cornice sono l'elenco `REFUSE`.

Ogni ricetta elenca **tutti** i file da toccare. Alla fine, sempre: `bash tools/check.sh`.

### Aggiungere un gioco da festa (stanze di `api/spia.php`)
1. `api/<gioco>_lib.php` con le funzioni che `spia.php` e `spia_lib.php` chiamano per nome: `<gioco>Load`, `Save` (o `SaveAndAward`), `SanitizeSettings`,
   `Handle`, `View`, `PlayerLeft` e, se servono, `Tick` e `LiveInfo`. Poi il nome in `PARTY_GAMES` (`spia_lib.php`): è l'unico elenco.
   Un rifiuto "non tocca a te" (403) va in `PARTY_FORBIDDEN`; tutti gli altri codici rispondono 409.
2. Tabella `<gioco>_games` con una `migrateVN()` (copia quella dell'ultimo gioco).
3. Pagina, `js/<gioco>/game.js` + `texts.js` (it en es fr de), css, icona; il gioco va aggiunto in `js/spia/app.js`, `includes/giochi-elenco.php`,
   `pages/giochi.php` (`$KIND_OF`), `sitemap.php`; poi `php tools/stamp-assets.php`.
4. Un test come `tests/bugiardo.test.js`, e il nome nell'elenco `PARTY` di `tests/traduzioni-giochi.test.js`.

I QR delle stanze si leggono con `pages/scansiona.php` + `js/scansiona.js`: `BarcodeDetector` se il browser ce l'ha, altrimenti `js/vendor/jsqr.js`
(jsQR 1.4.0, Apache-2.0). Del QR si tengono solo il nome della pagina e il codice (`roomLink()`), così un QR estraneo non porta fuori dal sito. La pagina manda
un `Permissions-Policy` suo (`camera=(self)`): nginx vieta la fotocamera alle altre; l'altra che la può chiedere è `pages/tessere.php`.

**Tessere** (`pages/tessere.php`, `js/tessere.js`, `js/tessere-codici.js`): le carte fedeltà, solo in `localStorage` (`vb_tessere`: `{name, colour, format, code}`), niente sul server.
I codici si disegnano con un numero intero di pixel dello schermo per modulo e 11 moduli bianchi ai lati: non ridimensionare quel `<canvas>` dal css. Dove manca `BarcodeDetector` (Firefox,
iPhone) `readBars()` legge EAN, UPC e Code 128 e jsQR i QR; Code 39 e ITF lì si scrivono a mano. Dopo un cambio a `tessere-codici.js` fai girare `tests/tessere.test.js` con `ZXingReader`
installato (pacchetto `zxing-cpp`): rilegge i disegni con un lettore che non è il nostro; senza, quel controllo si salta.

5. Il profilo conta da solo le partite finite (`partyFinished()` in `api/profilo_lib.php`). Basta che lo stato abbia `status` `play` → `ended`, i giocatori in
   `order` e i vincitori in `result.winners` (elenco di id) o `result.winner` (un id); se si vince a squadre o a ruoli, una funzione `<gioco>Winners($g)`.
   Una partita interrotta ha come `result.reason` uno di `ROOM_UNFINISHED` e non conta.

6. La **vista TV** (`tv.html`, `js/tv.js`, `api/tv_lib.php`): i campi che tutti possono vedere vanno in `TV_FIELDS` (elenco di quelli permessi: un campo non
   scritto non esce), il disegno in `BOARDS` di `js/tv.js`, le mosse e i segreti del gioco in `tests/tv.test.js` (il test fallisce finché mancano).
   La TV non è un telefono della stanza: legge con una chiave firmata (`X-Spia-Tv`), presa con il codice (`?action=tv&code=`, limitata), e non può fare mosse.

**Disegna e indovina** (`disegna`): il disegno non sta nello stato della partita. Ogni gruppo di tratti è una riga di `disegna_strokes` (`strokes`, con limiti
su punti, dimensione e frequenza) e chi guarda chiede solo le righe dopo l'ultima che ha (`GET ?action=draw&turn=&since=`, sola lettura); `beat` dice quando
rileggere lo stato. Il formato è in `js/disegna/tela.js` e lo controlla `disegnaCleanOps()`: si cambiano insieme. Parole in `lib/disegna-q.json`.

**Telefono senza fili** (`telefono`): tutti lavorano insieme, ognuno su una catena diversa (`telefonoChain()`); la pagina da fare la decide l'ultima pagina vera
(`telefonoTask()`). I disegni arrivano interi e stanno in `telefono_draws`; si chiedono una volta sola per numero (`GET ?action=page&id=`) e `telefonoDrawing()` li dà
solo a chi ci deve lavorare o quando la lettura ci è arrivata. Foglio e strumenti sono quelli di Disegna e indovina: `pen()` e `picture()` in `js/disegna/tela.js`. Idee: `lib/telefono-q.json`.

**Nascondino in città** (`nascondino`): l'unica pagina `.php` tra i giochi delle stanze, perché nginx vieta la posizione (`Permissions-Policy`) alle pagine statiche.
Il telefono manda `pos` ogni 6 secondi (non cambia la versione della stanza); agli indizi risponde il server, quindi dov'è nascosto qualcuno non esce mai verso gli altri
telefoni: ogni campo nuovo di `nascondinoView()` va controllato con quel test. Le posizioni si cancellano in `nascondinoForget()` (10 minuti dopo la fine) e
`nascondinoWipe()` (abbandonate, la chiama anche il worker `bin/appunti-ai.php`); `tools/backup.sh` le toglie dalla copia. La mappa è Leaflet (`js/vendor/leaflet.js`) in
`js/nascondino/mappa.js`; la pagina di gioco è a pezzi (`PARTS` in `game.js`), ognuno ridisegnato solo quando cambia ciò che mostra.

**Carte senza vergogna** (`vergogna`): le carte stanno in `lib/vergogna-q.json`, una riga ciascuna, `[mazzo, it, en, es, fr, de]`. Il numero del mazzo
è il posto in `VERGOGNA_DECKS` (`api/vergogna_lib.php`): 0 = sempre, 1 = attualità, 2 = 18+, da 3 a 8 uno per paese, 9 = il mondo. Per un paese nuovo: il nome in fondo a quell'elenco e a `DECKS`
in `js/vergogna/game.js` (con `HOME`, la lingua che lo accende), il testo `vg_set_<nome>`, e i nomi dei mazzi in `js/idee.js`, `js/vergogna-carte.js` e `pages/vergogna-carte.php`.
La partita ricorda il numero della carta: quelle nuove si aggiungono in fondo all'elenco. Una carta nera ha uno o due `____` (gli stessi in ogni lingua) o nessuno (domanda);
il buco non va mai dopo una preposizione, perché le bianche hanno l'articolo; in tedesco le bianche sono al nominativo, quindi il buco va dopo i due punti.
Le notizie: satira su chi ha potere, mai sulle vittime o su persone private, e solo fatti pubblici verificati. `VergognaFill()` (`js/vergogna/texts.js`) mette insieme la frase, anche per la TV.

**Domande scomode** (`pages/domande.html`, `pages/appuntamento.html`, un solo script `js/domande.js`): le carte sono in `assets/domande/carte.json`, una per riga; il formato lo controlla
`tests/domande.test.js`. L'`id` non cambia mai (il telefono ricorda le carte viste con quello) e non comincia con `u`, che è delle domande delle persone (`question_ideas`, `api/domande.php`). Per una notizia:
mazzo `attualita` e `date` con il mese; dopo 60 giorni non è più domanda del giorno (`questionOfDay()` in `api/domande_lib.php`, solo dalla data, senza database). Il file non ha `?v=`: la pagina lo chiede con `no-cache`, quindi basta cambiarlo.
Un mazzo nuovo: `DECKS` in `js/domande.js` (con `d_<nome>` nelle due lingue), `QUESTION_DECKS` in `api/domande_lib.php`, `qDecks` in `js/idee.js`, poi `node tools/lingue.js`.

**Il processo** (`processo`): le carte stanno in `lib/processo-q.json`, tre elenchi (`charges`, `evidence`, `sentences`) di righe `[it, en, es, fr, de]`; quelle nuove in fondo,
perché la partita ricorda il numero. Un reato continua la frase «{nome} …», quindi comincia con il verbo, minuscolo e senza maschile o femminile; una pena si fa sul posto e non
umilia nessuno (niente alcol). L'orologio è morbido: a zero lo dice, e il server passa la parola solo `PROC_GRACE` secondi dopo.

**Sulla stessa onda** (`onda`): la lancetta si sposta spesso, quindi viaggia a parte. `dial` (POST, al massimo 150 al minuto per telefono) la salva senza cambiare la versione
della stanza, e chi guarda chiede solo quel numero (`GET ?action=dial`, `ondaDial()`, senza lock di scrittura); `patch()` in `js/onda/game.js` muove la lancetta senza ridisegnare la pagina.
Il bersaglio esce solo nel campo `secret`, per il telefono di chi dà l'indizio; `target` è vuoto per tutti finché non si scopre (`tests/onda.test.js` confronta quello che ricevono gli altri
con due bersagli diversi). Le fasce dei punti sono in `ONDA_BANDS` e disegnate in `dial()`: si cambiano insieme. Le scale: `lib/onda-q.json`, `[[sinistra in it, en, es, fr, de], [destra]]`.

**Chi l'ha scritto?** (`scritto`): il segreto è di chi è una risposta (`by`). Esce solo con la sua rivelazione, e le rivelazioni cominciano quando si sono indovinate **tutte** le risposte
del giro: scoperte una per volta, le ultime si saprebbero per esclusione. Anche l'autore deve scegliere un nome, e i telefoni ricevono quanti hanno scelto, mai chi: chi manca sarebbe l'autore.
Lo sa solo il suo telefono (`me.own`). Ogni campo nuovo di `scrittoView()` va controllato con `tests/scritto.test.js`, che scambia gli autori e pretende la stessa risposta byte per byte.
Con un telefono solo (`solo`) ognuno indovina in una volta tutte le risposte degli altri. Le domande: `lib/scritto-q.json`, `[it, en, es, fr, de]`, quelle nuove in fondo.
Attenzione al francese: `js/lingue.js` passa anche sui testi già tradotti dei giochi, e la forma `On {0}` (una data) trasforma «On écrit» in «Le écrit»: niente testi di due parole che cominciano con «On».

**Missioni segrete** (`missioni`): si gioca con il telefono in tasca. `pocket: true` nel modulo dice a `js/spia/app.js` che c'è un giocatore per telefono, che lo schermo si può spegnere e che
una pagina nascosta chiede ogni 5 minuti (e subito quando la si guarda). Sul server chi ha creato la stanza resta tale per 3 ore di silenzio (`MISSIONI_HOST_AWAY`) e la stanza vive 3 giorni (`MISSIONI_ROOM_TTL`);
`take` è vietato: prendere il giocatore di un telefono addormentato vorrebbe dire leggerne la missione. Il segreto è `hand` (la missione in mano), poi `own` (le missioni scritte nella stanza) e le accuse:
ognuno riceve solo le sue, il resto esce in `log` e `left` a partita finita. `done`, `caught` e `swap` portano il numero della missione (`n`): un secondo tocco non fa niente.
Il server non può sapere la verità: chi subisce una missione la vede e può contestarla (votano gli altri, a parità vale), e un «no» a un'accusa giusta si vede nel conto. Le missioni: `lib/missioni-q.json`,
`[livello, tipo, it, en, es, fr, de]`, `{p}` = la persona, quelle nuove in fondo. Senza un genere: né chi gioca né `{p}`. Il nome lo mette `MissioniFill()` (`js/missioni/texts.js`: «ad Anna», « d'Anna »), anche in TV.

### Aggiungere un traguardo

Una voce in `ACHIEVEMENTS` (`api/profilo_lib.php`): testo IT/EN, icona di `ACHIEVEMENT_ICONS`, `stat` e `min`. `stat` è una chiave di `profileNumbers()`;
per un gioco delle stanze `x` ci sono già `played_x` e `won_x`. Solo numeri che il server conta o giudica: mai punteggi, serie o letture mandati dal browser.
Per l'avviso a fine partita, una riga nel gioco: `import('/js/traguardi.js').then((m) => m.check()).catch(() => {});` (le stanze di `js/spia/app.js` ce l'hanno già).

**Partite a turni** (`pages/partite.php` elenco, `pages/partita.php?id=` campo): gli stessi quattro giochi tra due account, una mossa quando si ha tempo.
Una riga di `turn_matches` è una partita (`api/partite_lib.php`, `api/partite.php`); le regole sono quelle di `tavolo_lib.php` (`tavoloNew`, `tavoloMove`,
`tavoloPublic`), con gli id degli account al posto dei giocatori, e il campo lo disegna `js/tavolo/game.js` tramite `js/partita.js`. Chi accetta muove per primo;
7 giorni senza muovere = sconfitta (`matchesRun`, dal lavoratore). Un gioco aggiunto a `TAVOLO_KINDS` arriva anche qui: servono il nome in `MATCH_NAMES` e in `js/partite.js`.
Gli scacchi qui hanno la loro pagina, `scacchiera.html#match-ID`; orologio, patta, Elo (`api/scacchi_lib.php`) e ricerca di un avversario (`matchFind`) ci sono solo tra account, non nelle stanze.

**Notifiche dell'app Android**: `js/avvisi.js` (blocco `noticesBox()` di `includes/scrivania.php`) chiede il permesso e un codice (`notifiche.php`, `app_on`,
tabella `app_devices`); il telefono lo usa ogni 15 minuti con `api/app_notifiche.php`, senza sessione. Tutto ciò che passa da `notifyUsers()` arriva anche lì.
Quali suonano lo sceglie l'account (`accounts.app_silent`, `api/app_suoni_lib.php`, in `pages/account.php#sounds`): le silenziose partono nel canale `visite` dell'app. Un avviso nuovo del server va riconosciuto in `alertKind()`, altrimenti conta come "problema" e suona.

**Famiglia** (`pages/famiglia.php`, solo admin, `api/famiglia_lib.php`): il server fa un ping alle macchine con un indirizzo (`FAMILY_MACHINES`); le altre mandano da sole il loro stato almeno ogni 10
minuti con `tools/famiglia-invia.py` (batteria, più i lavori scritti dal programma `~/.config/famiglia/jobs`). Gli avvisi si rileggono da ntfy (`alertsCollect`, dal lavoratore ogni due minuti
e all'apertura della pagina): chi scrive a ntfy compare qui e nell'app degli admin senza cambiare niente. Le visite (priorità 2 o meno) nell'app sono una riga sola.

**Giochi in due con un telefono a testa** (`tavolo.html`, gioco `tavolo`): Tris, Forza 4, Memory e dama stanno in un solo modulo, `api/tavolo_lib.php`,
e in una sola tabella; l'impostazione `kind` dice quale. Per aggiungerne uno: il nome in `TAVOLO_KINDS`, la mossa in `tavoloMove()`, che cosa vedono i
telefoni in `tavoloView()`, il disegno in `js/tavolo/game.js` e i testi `tv_*`. Le regole della dama esistono due volte, `js/dama-regole.js` (pagina e
computer) e `api/dama_lib.php` (server): si cambiano insieme, `tests/dama.test.js` le confronta su migliaia di posizioni.

### Aggiungere un gioco da soli (pagina statica)

Modello: Tris. Copia i suoi file e cambia il nome (qui `nuovo`).

1. `public/js/nuovo.js`: le **regole** in cima, senza toccare la pagina, esportate con le due righe che hanno tutti:
   `if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }` e `root.Nuovo = api;`.
   Sotto, la parte che disegna e ascolta i tasti. Il record va nel `localStorage` dentro `try/catch` (in navigazione
   privata può fallire). Il testo che arriva dall'utente si scrive con `textContent`.
2. `public/pages/nuovo.html`: copia `public/pages/tris.html` (titolo, descrizione, `og:`). Nessuno script dentro la
   pagina, solo `<script src="../js/nuovo.js?v=1" defer>`.
3. `public/css/nuovo.css`: solo quello che è del gioco; barra, bottoni e messaggi sono già in `public/css/arcade.css`.
4. `public/assets/nuovo/icon.svg`: l'icona.
5. `public/includes/giochi-elenco.php`: una voce (da qui vengono anche titolo e descrizione italiani per Google, `pages/pagina-it.php`) (`'group' => 'solo'`, `href`, `icon`, testi IT/EN).
6. `public/sitemap.php`: una riga `['/pages/nuovo.html', 'monthly', '0.7']`.
7. Test: in `tests/arcade2.test.js` (o un file nuovo uguale) carica le regole con `require` e provale; aggiungi il nome
   all'elenco del test "the three pages are served..." che controlla pagina, file, lista dei giochi e sitemap.
8. Quando poi cambi il JS o il CSS: `php tools/stamp-assets.php`.
9. Se il gioco non usa il server: `js/offline.js` e il manifest `assets/giochi/manifest.json` nella pagina, così si apre senza internet
   (service worker `pages/giochi-sw.js`, uno `scope` per pagina: `/pages/` è di `appunti-sw.js`).

**Rompicapi del giorno** (scaffale `daily`: Parola, Cruciverba, Nonogramma, Sudoku, Scacchi): `js/giorno.js` dà il giorno di Roma, la serie di giorni di fila
(solo nel browser, `vb_giorno`), Condividi, il tempo con la pausa e l'elenco `<nav id="gi-nav">`; per aggiungerne uno: una riga in `GAMES` lì, `Giorno.win()` quando è risolto.
- *Cruciverba*: griglie in `assets/cruciverba/{it,en}.json`, fatte da `node tools/build-cruciverba.js` con le parole e definizioni nostre di `tools/cruciverba/*.txt`. Rifarle cambia la griglia di ogni giorno.
- *Nonogramma*: generato dalla data; si tiene solo un disegno che `solve()` finisce senza tentativi (quindi una sola soluzione).
- *Scacchi*: regole in `js/scacchi-regole.js` (provate con perft), 1500 problemi in `assets/scacchi/problemi.json` scelti da `tools/build-scacchi.js` dal database di Lichess (CC0).

**Scacchi** (`pages/scacchiera.html`, `js/scacchiera/`): `app.js` ha il campo e la scheda Bot e crea `SC`; ogni altra scheda è un file che aggiunge una voce a `SC.tabs`
(`problemi`, `amico`, `analisi`, `profilo`). Il campo è `js/scacchi-campo.js`, lo stesso dei problemi del giorno. Le premosse stanno lì e solo nel browser (`show({ ahead: colore })`, caselle da `Scacchi.ahead()`): il server riceve una mossa normale quando tocca a chi l'ha preparata. Le regole esistono due volte, `js/scacchi-regole.js` e
`api/scacchi_lib.php`: se ne cambi una cambia l'altra (`tests/scacchiera.test.js` le confronta). I bot nostri sono in `bot.js` (elenco e testi in `motore.js`): dopo averli
cambiati, `node tools/scacchi-elo.js` ne misura l'Elo. Stockfish (`js/stockfish/`, GPLv3) è un worker del browser: file nuovi = numero nuovo in `FISH_V`. Il suo worker non può
essere `blob:`, perché la CSP della pagina vieta WebAssembly.

Giochi di carte: `js/carte.js` disegna le carte (anche del Solitario) ed è il tavolo di Spider e FreeCell (trascinamento, tasti, annulla,
salvataggio); un solitario nuovo scrive solo le regole, come `js/freecell.js` (l'elenco delle funzioni è in cima a `carte.js`). La partita
salvata è il numero più la lista delle mosse: se cambi le regole o `shuffled()`, le partite in corso si perdono.
I livelli di Sokoban (`js/sokoban-livelli.js`) li scrive `tools/sokoban-genera.js` (seme fisso, circa 3 minuti); i record sono per numero di
livello: livelli nuovi vanno aggiunti in fondo, non in mezzo.
I numeri di Più alto o più basso (`js/altobasso-dati.js`) li scrive `python3 tools/build-altobasso.py --cache <cartella>` (Wikidata, Banca Mondiale
per gli abitanti dei paesi, Wikipedia per gli animali): non si cambiano a mano, si correggono nello script (`FIX`, `WEIGHTS`, `SPEEDS`). Rifarli
cambia la sfida del giorno: chi ha già giocato quel giorno ne vede una diversa da chi gioca dopo.
I casi di Detective stanno in `tools/detective/it.js` (testi e logica: colpevole, prove, coppie che si contraddicono) e `en.js` (gli stessi, solo testi);
`node tools/build-detective.js` controlla che combacino e scrive `js/detective-casi.js`, con la soluzione in base64. Un caso nuovo va **in fondo**: ne esce uno
ogni lunedì in quell'ordine, dal 14/12/2026 (`FIRST` in `js/detective.js`), e finiti tutti si ricomincia. Le righe segnate si salvano per posizione: in un caso
già uscito non spostare le righe. Regola di ogni caso: documenti e foto veri, le persone possono mentire, tutti gli altri esclusi da un documento.
Il server in cantina (`js/cantina.js`): prezzi, guadagni, scale di calore e contatore sono le tabelle in cima; `node tools/cantina-prova.js` gioca da solo e dice i tempi
(primo acquisto, attese, traslochi, finale): rilanciarlo dopo ogni numero cambiato, `tests/cantina.test.js` ne controlla i limiti. Il salvataggio (`vb_cantina`) è uno stato
con l'ora `t` in cui era vero, il resto si calcola: non cambiare l'ordine di `MACHINES` (le quantità sono per posizione) né gli id di `UPS` e `NOTES`.

Le pagine che non sono giochi ma servono al gruppo (`segnapunti.html`, `sorteggio.html`, `spese.html`, `quando.html`, `pronostici.html`) stanno in `$GAMES` con il tipo `table`:
si vedono nello scaffale in gruppo ma non entrano nel conto dei giochi (`giochi.php`, `progetto.php`). Quelle che sono anche strumenti
stanno in `$PAGES` di `strumenti.php`.

**Pagina «la crei, mandi il link» senza account** (`conosci`, `spese`, `quando`, `pronostici`): lato server `api/link_lib.php` (codice del link, segreto di chi
l'ha creata salvato come hash, rifiuti con codice, una scrittura = un `BEGIN IMMEDIATE`, `linkServe()` fa tutto l'endpoint), lato pagina
`js/link.js` (richieste, elenco tenuto sul telefono, copia e condividi). La scadenza va in
`retentionDays()` e l'endpoint la controlla anche prima della pulizia.

ARG Vault (`pages/vault.php`, `js/vault.js`): nomi, indizi, storia e posti **non sono nel repo**, stanno in una cartella privata del proprietario (`VAULT_DIR`, di suo
`~/Documents/vector-box-note/vault`). `node tools/build-vault.js` li cifra in `assets/vault/rooms.json`: PBKDF2 sul nome, HKDF per ogni casella, AES-GCM. Le chiavi dei fogli
restano in `chiavi.json` di quella cartella: rifarle chiude i fogli a chi li ha già aperti. `tests/vault.test.js` va a prendere ogni nome al suo posto se la cartella c'è,
altrimenti salta quella parte. Se un test o un commit parla di uno di quei posti, non dice perché quella cosa è lì.

### Aggiungere un endpoint API

1. `public/api/nome.php` con lo schema della sezione 2. Commento in cima: cosa fa e l'elenco delle azioni.
2. Se modifica qualcosa: `requireCsrf()`; se è dell'admin anche `requireAdmin()`; se si può abusare: `checkRateLimit()`.
3. Rifiuti con `jsonFail('codice', 'Testo', 4xx)`, errori con `failInternal('NOME', $e)`.
4. Dal browser basta `fetch('/api/nome.php', {method: 'POST', body: JSON.stringify({...})})`: il token lo mette `csrf.js`.
5. Test nuovo in `tests/` (vedi "Aggiungere un test"): almeno il caso buono, senza login, senza CSRF.

Per un'azione nuova degli Appunti non serve un file: aggiungi un blocco `if ($action === '...') { ... }` in
`public/api/appunti.php` e una riga nell'elenco in cima allo stesso file.

### Aggiungere una tabella o una colonna (migrazione)

Tutto in `public/api/database.php`:

1. Scrivi `function migrateVN(PDO $db): void { ... }` (N = il numero dopo l'ultimo: se `DB_SCHEMA_VERSION` è 76, N è 77). Per una colonna usa
   `addColumnIfMissing($db, 'tabella', 'colonna', 'TIPO DEFAULT ...')`; per una tabella `CREATE TABLE IF NOT EXISTS`.
2. Porta `DB_SCHEMA_VERSION` a N. Poi aggiungi `if ($current < N) migrateVN($db);` in fondo a `runMigrations()`.
3. Mai `CREATE`/`ALTER` in una richiesta normale, e mai modificare una migrazione già pubblicata: se ne aggiunge una nuova.
4. I test partono da un database vuoto, quindi provano tutte le migrazioni a ogni giro.
5. Sul server il database vero non si apre mai a mano con `sqlite3`: si lavora su una copia.

### Aggiungere un permesso di classe

1. `public/api/classi_lib.php`: una riga in `CLASS_PERMS` (`'chiave' => 'Testo in italiano'`). Compare da solo nelle
   caselle dei ruoli, perché la pagina le disegna da `perm_labels`.
2. Dove serve il controllo, nell'endpoint: `[$class, $perms] = apClass($db, $classId, $me, $isAdmin);` (o l'equivalente
   del file) e poi `if (!in_array('chiave', $perms, true)) ...Fail('forbidden', '...', 403);`. Il rappresentante e
   l'admin li hanno tutti (`classPerms()`).
3. Nel JavaScript, per nascondere il bottone a chi non può: `(c.perms || []).includes('chiave')`.
4. Test: `tests/classi-permessi.test.js`.

### Aggiungere un tema

1. `public/js/theme.js`: una voce in `THEMES` con **tutti** i colori (`label`, `bg`, `accent`, `muted`, `prompt`, `panel`, `matrix`).
2. `public/api/helpers.php`: lo stesso id in `SYSTEM_THEMES`.
3. `tests/temi.test.js` controlla che i due elenchi coincidano e che non manchi nessun colore.

### Aggiungere un'impostazione nel `.env`

1. Leggila con `envValue('NOME', 'valore di default')` (`helpers.php`): funziona nelle pagine e nei programmi di `bin/`.
2. Aggiungi la riga, commentata, in `.env.example` (il `.env` vero non va mai in git).
3. Nei test si passa a `startSite({ NOME: 'valore' })`.
4. Sul server il `.env` va aggiornato a mano **prima** di pubblicare (`updatesite.sh` non lo tocca), con il sì del proprietario.

### Aggiungere un'azione al pannello admin delle persone

1. `public/api/admin_users.php`: un blocco `if ($action === 'nuova') { ... }` dopo `requireCsrf()` (il file ha già
   `requireAdmin()` in cima); aggiorna l'elenco delle azioni nel commento iniziale.
2. `public/js/admin_users.js`: il bottone e la `fetch`. I nomi e i testi delle persone con `textContent`.
3. `public/pages/admin_users.php` e `public/css/admin_users.css` solo se serve un elemento nuovo nella pagina.
4. Test in `tests/admin-utenti.test.js`: un utente normale deve ricevere 403.

### Aggiungere un tipo di e-mail

Non ci sono modelli separati: il testo si compone nel punto che manda, e passa sempre dalla coda.

1. Componi oggetto e testo (testo semplice) e chiama
   `mailEnqueue($db, null, $accountId, $indirizzo, $oggetto, $testo . mailFooter($db, $accountId), 'tipo')`.
   Esempi: la conferma dell'indirizzo in `public/pages/account.php`, il messaggio diretto in `public/api/admin_users.php`.
2. L'oggetto e i nomi vanno puliti con `mailLine()`; l'indirizzo controllato con `mailValidAddress()`.
3. Un link che deve valere senza login: `mailToken($db, 'tipo', $accountId)` e il controllo in `public/api/mail_link.php`.
4. Test in `tests/email.test.js` con `MAIL_DRIVER=log`: il messaggio si legge in `data/mail.log` della copia di prova.

### Aggiungere una pagina agli Appunti

1. `public/pages/appunti-nome.php`; la barra in alto è `appuntiTop('nome', $username)` di `public/includes/appunti-top.php`
   (un bottone nuovo si aggiunge lì, non a mano nella pagina).
2. Ogni file che la pagina carica deve stare nel suo `$v` (anche `csrf.js`): nginx tiene in cache per un anno i file con `?v=`.
3. Dopo aver cambiato `public/css/appunti.css`: `python3 tools/make-lefty-css.py` (modalità mancini).
4. Non toccare `public/pages/appunti-sw.js` senza motivo: ogni suo cambio fa reinstallare il service worker a tutti.

### Aggiungere un test

```js
// tests/nome.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');

let site, anna;
test.before(async () => { site = await startSite(); anna = new Client(site); await anna.register('anna_test'); });
test.after(() => site.stop());

test('cosa deve succedere', async () => {
    const r = await anna.post('/api/nome.php', { action: 'x' });
    assert.equal(r.status, 200);
    assert.equal(r.json.success, true);
});
```

- `startSite(env)` copia `public/`, `lib/` e `bin/` in una cartella temporanea con un `data/` vuoto e avvia PHP: il
  database vero non viene mai toccato. `site.db('SELECT ...', [parametri])` legge il database di prova.
- `Client` è un piccolo browser: tiene i cookie e manda da solo il token CSRF (`{ csrf: false }` per provare il rifiuto).
  `makeAdmin(site)` restituisce un client admin.
- Un solo file: `node --test tests/nome.test.js`. Tutto: `npm test`, oppure `bash tools/check.sh`.

---

## 5. Regole che non si rompono

Sono le stesse del `CLAUDE.md` del proprietario (fuori dal repo); qui solo il promemoria con il perché.

| Regola | Perché |
|---|---|
| `initSession(true)` + `session_write_close()` se scrivi `$_SESSION` | `initSession()` chiude la sessione: una scrittura dopo va persa |
| `requireCsrf()` su ogni modifica | senza, un altro sito può far fare l'azione a chi è entrato |
| `failInternal()`, mai `$e->getMessage()` | i messaggi d'errore mostrano percorsi e query |
| `getClientIp()`, mai `X-Forwarded-For` a mano | quell'intestazione la scrive chiunque |
| schema solo con `migrateVN()` | il database del server deve arrivare allo stesso punto di quello dei test |
| testo dell'utente con `textContent` | `innerHTML` esegue quello che l'utente ha scritto |
| niente funzioni che differiscono da una di PHP solo per maiuscole | in PHP `strLen` e `strlen` sono la stessa funzione |
| `textLength()` / `textCut()` invece di `mb_*` | `mbstring` può mancare |
| mai `.env` o `data/` in git | il repository è pubblico |
