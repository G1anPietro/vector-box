<?php
// public/pages/progetto.php — the project told for the "maturità" oral exam: what it is, how it works, security,
// the home server, real problems and how they were solved. Public: no addresses, ports or private details.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/scrivania.php';
require_once __DIR__ . '/../api/database.php';   // DB_SCHEMA_VERSION
// how many games there are, from the same list as pages/giochi.php (the pages of the shelf "table" there are not games)
$giochi = array_filter(require __DIR__ . '/../includes/giochi-elenco.php', fn($g) => !in_array($g['href'], ['segnapunti.html', 'sorteggio.html', 'spese.html', 'quando.html', 'pronostici.html'], true));
$soli = count(array_filter($giochi, fn($g) => $g['group'] === 'solo'));
$amici = count($giochi) - $soli;
$pagine = count(glob(__DIR__ . '/*.{php,html}', GLOB_BRACE)) + 2;   // and the home, the desktop and the TV page; dashboard.php is only a redirect
$peso = $app = 0;   // bytes of the site and of the Android app (the Linux packages count in neither: $linux)
foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator(dirname(__DIR__), FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::LEAVES_ONLY, RecursiveIteratorIterator::CATCH_GET_CHILD) as $f) {
    if (in_array($f->getFilename(), ['talvera.deb', 'talvera.tar.gz'], true)) continue;
    if ($f->getExtension() === 'apk') $app += $f->getSize(); else $peso += $f->getSize();
}
$linux = (int) @filesize(__DIR__ . '/../assets/app/talvera.deb');
$numeri = json_decode((string)@file_get_contents(__DIR__ . '/../includes/numeri.json'), true) ?: [];   // lines, tests, commits: tools/numeri.php measures them at every deploy
$num = fn(string $k) => number_format($numeri[$k] ?? 0, 0, ',', '.');
$mb = fn(int $bytes) => round($bytes / 1e6);
?>
<!DOCTYPE html>
<html lang="it">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title>Il progetto — Talvera · vector-box</title>
    <?= socialMeta('Il progetto vector-box', 'Un sito e un server costruiti da zero da uno studente di informatica: architettura, sicurezza, giochi multigiocatore e i problemi veri risolti lungo la strada.', '/pages/progetto.php', '/assets/og/desktop.jpg') ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/progetto.css?v=3">
</head>
<body>
    <?= deskBar('../', 'it', '', null) ?>

    <main class="doc project win"><?= deskTitle() ?><div class="in">
        <h1>Il progetto vector-box</h1>
        <p class="lead">Un sito e il server che lo fa girare, costruiti da zero in un portatile senza schermo. È nato per gioco
        tra amici ed è diventato il posto dove ho imparato come funziona davvero un servizio web: dal codice alla rete di casa.</p>

        <figure><img src="../assets/desktop.webp?v=2" alt="Il sistema operativo di vector-box nel browser" width="1200" height="630" fetchpriority="high">
            <figcaption>Il sistema operativo, una delle sezioni del sito: finestre, terminale e chat, nel browser.</figcaption></figure>

        <div class="numbers" id="numeri">
            <div><b><?= $soli + $amici ?></b><span>giochi</span></div>
            <div><b><?= $pagine ?></b><span>pagine</span></div>
            <div><b><?= $mb($peso) ?> MB</b><span>tutto il sito</span></div>
            <div><b><?= $num('righe') ?></b><span>righe di codice</span></div>
            <div><b><?= $num('test') ?></b><span>test automatici</span></div>
            <div><b><?= $num('commit') ?></b><span>modifiche registrate (commit)</span></div>
            <div><b><?= DB_SCHEMA_VERSION ?></b><span>versioni del database</span></div>
            <div><b>5</b><span>lingue</span></div>
        </div>

        <nav class="toc" aria-label="Indice">
            <a href="#cosa">Cos'è</a><a href="#come">Come funziona</a><a href="#peso">Quanto è grande</a><a href="#parti">Le parti</a><a href="#sicurezza">Sicurezza</a>
            <a href="#server">Il server</a><a href="#problemi">Problemi risolti</a><a href="#limiti">I limiti</a><a href="#imparato">Cosa ho imparato</a>
        </nav>

        <h2 id="cosa">Cos'è</h2>
        <p>Un solo sito con dentro quello che serve a un gruppo di amici e a una classe: <?= $soli + $amici ?> giochi, gli appunti delle lezioni,
        una chat, una biblioteca, una copia di Wikipedia, strumenti di tutti i giorni e un piccolo sistema operativo con finestre e terminale.
        Quasi tutto si usa senza account, dal telefono o dal computer. Lo usa ogni giorno un gruppo di amici.</p>

        <h2 id="come">Come funziona</h2>
        <div class="flow" role="img" aria-label="Schema: il browser passa da Cloudflare e arriva a nginx, sul server di casa; nginx passa le pagine a PHP, che usa il database SQLite, e la chat in tempo reale a Node.js">
            <div class="node">Browser<small>telefono o computer</small></div>
            <div class="arrow">HTTPS</div>
            <div class="node">Cloudflare<small>DNS e protezione</small></div>
            <div class="arrow">HTTPS</div>
            <div class="node">nginx<small>certificato, compressione, cache</small></div>
            <div class="split">
                <div class="branch"><div class="arrow">pagine e API</div><div class="node">PHP<small>account, chat, giochi, libri</small></div><div class="arrow">SQL</div><div class="node">SQLite<small>un solo file di database</small></div></div>
                <div class="branch"><div class="arrow">chat in diretta</div><div class="node">Node.js<small>hub: una connessione per browser</small></div></div>
            </div>
        </div>
        <ul>
            <li><strong>PHP</strong> è la "fonte di verità": salva i messaggi, controlla chi può fare cosa e fa rispettare le regole dei giochi.</li>
            <li><strong>SQLite</strong> tiene tutto in un unico file. Ogni modifica alla struttura ha un numero (oggi siamo alla <?= DB_SCHEMA_VERSION ?>) e si applica
            da sola quando il sito si aggiorna.</li>
            <li><strong>Node.js</strong> serve alla chat: invece di far chiedere a ogni browser "ci sono messaggi nuovi?", tiene aperta una sola
            connessione (<abbr title="Server-Sent Events">SSE</abbr>) e li spinge appena arrivano. Se si ferma, il sito torna da solo al sistema di
            riserva in PHP e non si perde niente.</li>
        </ul>

        <h2 id="peso">Quanto è grande</h2>
        <ul>
            <li><strong>Il sito:</strong> <?= $pagine ?> pagine in <?= $mb($peso) ?> MB, più o meno come <?= max(2, (int)round($peso / 4.5e6)) ?> foto fatte con il telefono. Dentro ci sono il codice, le immagini, le carte dei giochi e le traduzioni.</li>
<?php if ($app): ?>
            <li><strong>L'app per Android:</strong> <?= $mb($app) ?> MB da scaricare.</li>
<?php endif; if ($linux): ?>
            <li><strong>L'app per Linux:</strong> <?= $mb($linux) ?> MB da scaricare.</li>
<?php endif; ?>
            <li><strong>I file delle persone:</strong> circa 300 MB fra libri, foto, audio e database. Non stanno nella cartella pubblica.</li>
            <li><strong>La copia di Wikipedia:</strong> 32 GB, circa <?= number_format(round(32e9 / $peso, -2), 0, ',', '.') ?> volte il sito che la ospita.</li>
        </ul>

        <h2 id="parti">Le parti</h2>
        <p>Tocca una riga per aprirla.</p>
        <details class="part"><summary><b>Giocare insieme</b> <span><?= $amici ?> giochi, ognuno con il suo telefono</span></summary><ul>
            <li>Chi crea una stanza riceve un codice di 4 lettere; gli altri entrano con quello, senza account. Ogni telefono è riconosciuto da un token.</li>
            <li>I ruoli segreti li distribuisce il server e ogni telefono riceve solo la sua parte: nessuno può sbirciare dal codice della pagina.</li>
            <li>Ogni mossa sta dentro una transazione del database, così due telefoni che votano nello stesso istante non si "pestano i piedi".</li>
            <li>La stanza si può mostrare sulla TV, e a Tris, Forza 4, Memory e dama si può giocare a turni, una mossa quando hai tempo.</li>
            <li>Il poker Texas Hold'em ha la vera classifica delle mani; Wikisprint è una gara dentro la Wikipedia del sito, cliccando solo i link degli articoli.</li>
        </ul></details>
        <details class="part"><summary><b>Giocare da soli</b> <span><?= $soli ?> giochi, quasi tutti anche senza internet</span></summary><ul>
            <li>Dal Solitario al Sudoku, dal Tris con un computer imbattibile al Gioco della vita di Conway.</li>
            <li>Le regole sono separate dalla grafica, così i test le provano senza aprire un browser.</li>
            <li>Il Dungeon del Server ha una classifica: il server rigioca da capo tutte le mosse e accetta il punteggio solo se torna.</li>
            <li>Tetris, Parola del giorno, scacchi e gli altri hanno lo stesso aspetto del resto del sito, di giorno e di notte.</li>
        </ul></details>
        <details class="part"><summary><b>Il telefono come telecomando</b> <span>per i giochi Wii sul computer</span></summary><ul>
            <li>Si inquadra un QR e il telefono diventa un <a href="telecomando.php">telecomando Wii</a> per l'emulatore Dolphin: tasti, movimento, Nunchuk e puntatore, fino a quattro giocatori.</li>
            <li>Il telefono parla direttamente con il computer (WebRTC), circa 60 volte al secondo: il sito li fa solo incontrare.</li>
            <li>I tasti si spostano, si ingrandiscono e si scambiano; chi non vuole puntare con il polso usa un trackpad.</li>
        </ul></details>
        <details class="part"><summary><b>Studiare</b> <span>gli appunti condivisi di una classe</span></summary><ul>
            <li>Foto, audio e file delle lezioni si caricano a pezzi, quindi riprendono anche se cade la connessione.</li>
            <li>Un'AI li unisce in appunti, schemi, riassunti, flashcard e quiz, divisi per materia e argomento. Lavora solo nelle classi dichiarate di soli maggiorenni.</li>
            <li>Le risposte dei quiz le giudica il server: la pagina non conosce quella giusta prima che tu risponda.</li>
            <li>Gli <a href="strumenti.php?tool=integrali">integrali</a> si studiano da zero: lezioni, esercizi e ogni passaggio della soluzione, calcolato sul dispositivo. L'esercizio si può anche fotografare.</li>
            <li>Ci sono la ricerca nel materiale, il calendario, i turni delle interrogazioni e una classe di esempio aperta a tutti.</li>
        </ul></details>
        <details class="part"><summary><b>Il sistema operativo</b> <span>finestre, file e terminale nel browser</span></summary><ul>
            <li>Le <a href="../desktop.php">finestre</a> si trascinano, si agganciano ai lati e si ritrovano dove erano. Dentro si aprono le pagine del sito, un browser, un blocco note e un terminale.</li>
            <li>I file restano nel browser di chi li crea; chi vuole li tiene sull'account. Cestino e annulla compresi.</li>
            <li><a href="manda.php">Manda</a> passa i file dal telefono al computer da un browser all'altro (WebRTC), senza limite di grandezza: il server fa solo incontrare i due dispositivi.</li>
            <li>Ha quattro stili, dal 1999 con il suono del modem al cyberpunk, ognuno con le sue regole di colore.</li>
        </ul></details>
        <details class="part"><summary><b>Leggere e cercare</b> <span>biblioteca, Wikipedia, strumenti</span></summary><ul>
            <li>Il lettore apre EPUB e PDF, con segnalibri e avanzamento salvato; gli altri formati vengono controllati e convertiti.</li>
            <li>La <a href="wikipedia.php">Wikipedia in italiano</a> è una copia completa (agosto 2026) che vive sul server: la serve il programma libero
            <a href="https://www.kiwix.org" rel="noopener">Kiwix</a>, senza pubblicità né tracciamento. I testi sono di Wikipedia (licenza CC BY-SA).</li>
            <li>Gli <a href="strumenti.php">strumenti</a> fanno i loro calcoli nel browser quando possono, così quello che scrivi non parte.</li>
            <li>Anche i file restano sul dispositivo: si tolgono i dati nascosti da foto, documenti e video, si uniscono e si dividono i PDF, senza caricarli.</li>
        </ul></details>
        <details class="part"><summary><b>Parlarsi</b> <span>chat, messaggi privati, posta</span></summary><ul>
            <li>Stanze con sondaggi, citazioni e reazioni, che si aggiornano in diretta.</li>
            <li>I messaggi privati si possono cifrare da un capo all'altro: il server vede solo testo illeggibile.</li>
            <li>Chi ha il permesso ha un indirizzo <code>@talvera.site</code> con una casella vera: ricerca, bozze, conversazioni.</li>
        </ul></details>
        <details class="part"><summary><b>Le app per Android e Linux</b> <span>i giochi anche senza rete, scritte in Rust</span></summary><ul>
            <li>Sono fatte con Tauri: i giochi da soli stanno dentro l'app e funzionano senza connessione, il resto è il sito.</li>
            <li>Quella per Android mostra le notifiche senza passare da servizi esterni, cambia la posizione GPS e si aggiorna con un pulsante; quella per Linux trasforma i telefoni in telecomandi Wii. Si scaricano dalla <a href="app.php">loro pagina</a>.</li>
        </ul></details>
        <details class="part"><summary><b>Privacy</b> <span>pochi dati, e te li puoi riprendere</span></summary><ul>
            <li>Due pulsanti: uno scarica tutti i propri dati, l'altro cancella l'account. I dati vecchi si cancellano da soli.</li>
            <li>Nessuna statistica di terzi, e niente di Google viene caricato prima del consenso. I dettagli nella <a href="privacy.php">pagina privacy</a>.</li>
        </ul></details>
        <details class="part"><summary><b>Sotto il cofano</b> <span>come si cambia senza rompere</span></summary><ul>
            <li>Ogni test avvia una copia del sito con un database vuoto e la usa come farebbe una persona. Prima di pubblicare devono passare tutti.</li>
            <li>Le novità passano prima da un sito di prova, separato da quello vero.</li>
            <li>A dicembre 2026 ogni gioco è stato giocato dall'inizio alla fine, su schermi di misure diverse, per trovare quello che i test non vedono.</li>
            <li>Tutte le pagine usano gli stessi colori con un nome: la modalità notte cambia solo quelli.</li>
        </ul></details>

        <h2 id="sicurezza">Sicurezza</h2>
        <p>Un sito aperto su Internet riceve tentativi di attacco ogni giorno. Le difese principali:</p>
        <ul>
            <li><strong>Richieste false (CSRF):</strong> ogni azione che cambia qualcosa porta un codice segreto della sessione, che un altro sito non può conoscere.</li>
            <li><strong>Codice nei messaggi (XSS):</strong> quello che scrivono gli utenti entra nelle pagine come testo, mai come HTML.</li>
            <li><strong>Accesso:</strong> password salvate solo come impronta, passkey per tutti, limiti ai tentativi, account ricontrollato nel database a ogni azione.</li>
            <li><strong>File caricati:</strong> controllati per contenuto, non per estensione, e salvati fuori dalla cartella pubblica.</li>
        </ul>
        <p>La versione completa, con i limiti e il modo per segnalare un problema, è nella <a href="sicurezza.php">pagina Sicurezza</a>.</p>

        <h2 id="server">Il server di casa</h2>
        <p>Tutto gira su un vecchio portatile senza schermo con <strong>Ubuntu Server</strong>, acceso giorno e notte.</p>
        <ul>
            <li><strong>nginx</strong> davanti a tutto, con certificati <strong>Let's Encrypt</strong>; <strong>firewall</strong> e <strong>fail2ban</strong>, e dal router passa solo lo stretto necessario.</li>
            <li><strong>Pi-hole</strong> come DNS di tutta la casa, una <strong>VPN WireGuard</strong> per entrare nella rete da fuori, i servizi in <strong>Docker</strong>.</li>
            <li><strong>Backup</strong> ogni notte su un disco USB, con il ripristino provato davvero su una copia.</li>
            <li><strong>Avvisi sul telefono</strong> se il sito, il DNS, i backup, il disco o la batteria hanno problemi.</li>
        </ul>

        <h2 id="problemi">Problemi veri e come li ho risolti</h2>
        <details class="part"><summary><b>Il server non si avviava più</b> <span>il disco spariva al riavvio</span></summary><p>Una notte il portatile si è bloccato e al riavvio il disco non veniva visto. Nei registri c'erano da settimane migliaia
            di errori sul collegamento PCIe del disco NVMe, legati al risparmio energetico. Con due parametri del kernel gli errori sono
            scesi a zero; poi ho ritrovato un equilibrio per non far scaldare il disco (da 70 a 52 °C).</p></details>
        <details class="part"><summary><b>Le copertine dei libri sul server non comparivano</b> <span>in locale funzionava, sul server no</span></summary><p>In locale funzionava, sul server no. Causa: mancavano due estensioni di PHP (zip e xml). In più il codice segnava i libri
            come "già controllati" anche quando non riusciva a leggerli: l'ho corretto perché aspetti e lo segnali nel registro.</p></details>
        <details class="part"><summary><b>Il sito è caduto per 13 minuti</b> <span>un database aperto con l'utente sbagliato</span></summary><p>Ho aperto il database del server con uno strumento da riga di comando con un utente diverso da quello del sito: SQLite
            ha creato dei file di appoggio con i permessi sbagliati e il sito non riusciva più ad aprirlo. Lezione: sul server si lavora
            su una copia del database.</p></details>
        <details class="part"><summary><b>Una password finita su GitHub</b> <span>e perché cancellare il file non basta</span></summary><p>All'inizio un file di configurazione con delle password era stato pubblicato per errore. Le password vanno cambiate (quello
            che è stato pubblico va considerato visto) e la storia del repository è stata riscritta per toglierlo.</p></details>
        <details class="part"><summary><b>Il puntatore che si perdeva</b> <span>il telefono come telecomando Wii</span></summary><p>Un telefono non ha la telecamera a infrarossi del telecomando vero, quindi il puntatore va ricavato dai sensori di movimento:
            era lento e dopo poco non era più al centro. Ho spostato il calcolo sul telefono e l'ho rifatto più volte provandolo giocando.
            Alla fine ho aggiunto un trackpad: per puntare, un dito è più preciso di un sensore.</p></details>
        <details class="part"><summary><b>Server a batteria</b> <span>la batteria scesa al 4%</span></summary><p>Staccando il caricatore la batteria è scesa al 4% e le porte USB hanno iniziato a staccarsi (rete e disco dei backup). Nessun
            dato perso; ora un avviso arriva appena il caricatore si stacca.</p></details>

        <h2 id="limiti">I limiti, detti onestamente</h2>
        <ul>
            <li>È il lavoro di una persona sola: nessun controllo di sicurezza fatto da professionisti esterni.</li>
            <li>Un solo server in una casa: se manca la corrente o la connessione il sito non c'è, e le copie di sicurezza stanno nella stessa casa.</li>
            <li>Chi dimentica la password la recupera da solo soltanto se aveva confermato un indirizzo e-mail.</li>
            <li>L'AI degli appunti usa il livello gratuito di un servizio esterno: poche richieste al giorno, e può sbagliare. Lo stesso servizio legge le foto degli esercizi, solo per chi è maggiorenne e lo attiva.</li>
            <li>SQLite e un solo computer bastano per un gruppo di amici e qualche classe, non per migliaia di persone insieme.</li>
        </ul>

        <h2 id="imparato">Cosa ho imparato</h2>
        <ul>
            <li>Che un sito "che funziona" e un sito che regge davvero online sono due cose diverse: sicurezza, backup e avvisi contano
            quanto le funzioni.</li>
            <li>A leggere i registri di sistema per trovare la causa vera di un guasto, invece di tirare a indovinare.</li>
            <li>A lavorare per piccoli passi verificati: una modifica, i test, un commit, l'aggiornamento del server.</li>
            <li>A usare gli strumenti giusti, compreso un assistente AI per scrivere e rivedere il codice, controllando sempre il risultato
            con test e prove vere.</li>
        </ul>
        <p class="muted">Cosa cambia ogni settimana è nelle <a href="novita.php">novità</a>.</p>
        <p><a class="cta" href="giochi.php">Prova i giochi</a></p>
    </div></main>

    <footer class="foot">
        <a href="giochi.php">Giochi</a>
        <a href="privacy.php">Privacy</a>
        <a href="sicurezza.php">Sicurezza</a>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener">Codice sorgente</a>
        <a href="../index.php">Torna al sito</a>
    </footer>
</body>
</html>
