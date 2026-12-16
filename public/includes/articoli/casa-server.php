<?php
// Article 1: how the site runs on a home server. No addresses, ports, host names or user names on purpose.
$it = <<<'H'
        <p class="lead">Talvera non vive in un data center. Gira su un vecchio portatile senza schermo, acceso giorno e notte in un angolo di casa. Qui racconto com'è fatto, perché ho scelto strumenti semplici e cosa ho imparato quando le cose si sono rotte.</p>

        <h2>Perché un portatile</h2>
        <p>All'inizio cercavo solo un posto dove far girare un sito per gli amici. Un portatile ha già tutto quello che serve a un piccolo server: una CPU, memoria, un disco e, particolare che si apprezza il giorno in cui salta la corrente, una batteria. Costa zero perché era già mio e consuma poco. Il rovescio della medaglia è che è un solo computer in una sola casa: se manca la corrente per ore o la connessione cade, il sito non c'è. Lo dico anche nella pagina del progetto, perché un sito onesto deve dire i propri limiti.</p>

        <h2>Il percorso di una richiesta</h2>
        <p>Quando apri una pagina, la richiesta fa questo giro. Prima incontra Cloudflare, un servizio che sta davanti al sito: gestisce il DNS, nasconde l'indirizzo di casa e blocca parte del traffico dannoso. Poi arriva al server, dove la accoglie <strong>nginx</strong>. Nginx è il portiere: parla HTTPS con un certificato valido, comprime le risposte e serve direttamente i file che non cambiano mai, cioè immagini, fogli di stile e script. Per tutto il resto chiama <strong>PHP</strong>, che esegue il codice del sito, e PHP legge e scrive su <strong>SQLite</strong>. Nella pagina "Sotto il cofano" puoi mandare una richiesta vera e vedere quanto ci mette ogni passaggio.</p>
        <p>Per la chat in tempo reale c'è un secondo programma, scritto in Node.js. Invece di far chiedere a ogni browser "ci sono messaggi nuovi?" ogni pochi secondi, tiene aperta una sola connessione per browser e spinge i messaggi appena arrivano. Se Node si ferma, il sito torna da solo al sistema di riserva in PHP e nessun messaggio si perde.</p>

        <h2>Perché PHP e SQLite</h2>
        <p>Sono scelte poco alla moda ma molto sensate per un sito piccolo. PHP non ha bisogno di un processo da tenere acceso per ogni applicazione e quasi ogni hosting lo capisce. SQLite è un database contenuto in un unico file: niente servizio da configurare, niente password del database, niente porta da proteggere. Fare un backup significa copiare un file in modo coerente, e provare una modifica significa lavorare su una copia. Per un gruppo di amici e qualche classe è più che sufficiente. Per migliaia di utenti insieme non basterebbe, e lo scrivo senza problemi: la scelta giusta dipende dalla dimensione del problema.</p>
        <p>La struttura del database cambia con il tempo, e lo fa con migrazioni numerate. Ogni modifica è una piccola funzione con un numero di versione; all'aggiornamento il sito guarda a che versione è il database e applica quelle che mancano. Mai modifiche a mano sul server, mai modifiche fatte durante una richiesta normale.</p>

        <h2>Aggiornare senza paura</h2>
        <p>Lavoro per piccoli passi: una modifica, i test, un commit. I test automatici sono più di mille e partono ogni volta da una copia del sito con un database vuoto, così non toccano mai i dati veri. Se passano, pubblico il codice e un solo comando sul server scarica la nuova versione. Cambia anche il numero di versione usato nei file di stile e negli script, così nginx può tenerli in cache per un anno senza che nessuno veda mai una pagina vecchia.</p>

        <h2>I backup: la parte noiosa che salva la giornata</h2>
        <p>Ogni notte uno script salva una copia coerente del database e specchia la cartella dei dati (libri, copertine, appunti caricati). Le copie finiscono su un disco USB e vengono tenute in modo scalare: le giornaliere per un mese, quella della domenica per qualche settimana, quella del primo del mese per un anno. Lo script controlla il proprio lavoro in tre modi: verifica l'integrità del database, prova che l'archivio compresso non sia rotto e apre la copia per vedere che le tabelle ci siano. Si rifiuta di partire se il disco non è collegato, per non riempire per errore il disco interno.</p>
        <p>Un backup che non è mai stato ripristinato è solo una speranza. Per questo c'è anche una prova di ripristino: ogni tanto lo script ripristina l'ultima copia in una cartella temporanea, esegue le migrazioni e controlla che libri e copertine ci siano. Il limite lo conosco: il disco dei backup sta nella stessa casa del server. Un incendio porterebbe via tutto. Una copia fuori casa è nella lista delle cose da fare.</p>

        <h2>Accorgersi dei problemi prima degli utenti</h2>
        <p>Un server senza schermo non ti dice quando sta male. Per questo controlli automatici ogni pochi minuti guardano se il sito risponde, se il DNS funziona, se i backup sono freschi, quanto spazio resta sul disco e se il portatile è ancora alimentato. Se qualcosa non va arriva un avviso sul telefono. Gli avvisi non contengono segreti né dati degli utenti.</p>
        <p>Sul fronte della sicurezza uso un firewall, fail2ban per chiudere la porta a chi prova password a raffica, limiti di richieste per indirizzo, e il sito stesso fa le sue difese: token contro le richieste false, testo degli utenti sempre inserito come testo e mai come HTML, file caricati controllati per contenuto e tenuti fuori dalla cartella pubblica. Nessun professionista esterno l'ha controllato, e lo dico nella pagina Sicurezza.</p>

        <h2>Tre guasti veri</h2>
        <ul>
            <li><strong>Il disco che spariva.</strong> Una notte il portatile si è bloccato e al riavvio il disco non si vedeva. Nei registri c'erano da settimane migliaia di errori sul collegamento del disco NVMe, legati al risparmio energetico. Con due parametri del kernel gli errori sono scesi a zero. Lezione: leggere i registri prima di tirare a indovinare.</li>
            <li><strong>Il sito fermo per 13 minuti.</strong> Ho aperto il database del sito con lo strumento a riga di comando usando un utente diverso da quello del sito. SQLite ha creato file di appoggio con i permessi sbagliati e il sito non riusciva più ad aprirlo. Da allora sul server lavoro solo su una copia del database, ed è una regola scritta nel progetto.</li>
            <li><strong>La batteria al 4%.</strong> Staccando il caricatore per errore, la batteria è scesa quasi a zero e le porte USB hanno iniziato a staccarsi, rete e disco dei backup compresi. Nessun dato perso, ma ora un avviso arriva appena il caricatore si stacca.</li>
        </ul>

        <h2>Cosa non scrivo, e perché</h2>
        <p>In questo articolo non trovi indirizzi, porte, nomi di macchine o di utenti, e non è una dimenticanza. Un sito pubblico con un server di casa deve essere descritto senza dare indizi a chi vuole attaccarlo. Il codice è pubblico, ma i segreti stanno in un file di configurazione che non entra mai nel repository: una volta ne ho pubblicato uno per errore e ho dovuto cambiare tutte le password.</p>

        <h2>Se vuoi provare</h2>
        <p>Il consiglio che darei a chi vuole costruirsi un server di casa è semplice: parti da un solo servizio, mettilo dietro nginx, fai subito un backup e provalo a ripristinare, e aggiungi un avviso sul telefono prima di aggiungere qualsiasi funzione. Per vedere il percorso di una tua richiesta passo per passo c'è la pagina <a href="cofano.php">Sotto il cofano</a>; il racconto completo del progetto è in <a href="progetto.php">Il progetto</a>.</p>
H;
$en = <<<'H'
        <p class="lead">Talvera does not live in a data centre. It runs on an old laptop with no screen, switched on day and night in a corner of my home. Here I explain how it is built, why I picked simple tools, and what I learned when things broke.</p>

        <h2>Why a laptop</h2>
        <p>At the start I only wanted somewhere to run a site for my friends. A laptop already has everything a small server needs: a CPU, memory, a disk and, a detail you appreciate the day the power goes out, a battery. It cost nothing because I already owned it and it uses little power. The downside is that it is one computer in one house: if the power is off for hours or the connection drops, the site is gone. I say so on the project page too, because an honest site should state its limits.</p>

        <h2>The path of a request</h2>
        <p>When you open a page, the request takes this route. First it meets Cloudflare, a service in front of the site: it handles the DNS, hides my home address and blocks part of the harmful traffic. Then it reaches the server, where <strong>nginx</strong> receives it. Nginx is the doorman: it speaks HTTPS with a valid certificate, compresses the answers and serves straight away the files that never change, such as images, stylesheets and scripts. For everything else it calls <strong>PHP</strong>, which runs the site's code, and PHP reads and writes <strong>SQLite</strong>. On the "Under the hood" page you can send a real request and see how long each step takes.</p>
        <p>For real-time chat there is a second program, written in Node.js. Instead of making every browser ask "any new messages?" every few seconds, it keeps one connection open per browser and pushes messages as they arrive. If Node stops, the site falls back to a PHP fallback by itself and no message is lost.</p>

        <h2>Why PHP and SQLite</h2>
        <p>They are unfashionable choices but very sensible for a small site. PHP does not need a long-running process for each application, and almost every host understands it. SQLite is a database held in a single file: no service to configure, no database password, no port to protect. A backup means copying one file in a consistent way, and trying a change means working on a copy. For a group of friends and a few classes it is more than enough. For thousands of people at once it would not be, and I write that openly: the right choice depends on the size of the problem.</p>
        <p>The database structure changes over time, and it does so through numbered migrations. Each change is a small function with a version number; on update the site looks at which version the database is at and applies the missing ones. Never hand edits on the server, never changes made during a normal request.</p>

        <h2>Updating without fear</h2>
        <p>I work in small steps: one change, the tests, one commit. There are more than a thousand automated tests, and each run starts from a copy of the site with an empty database, so they never touch the real data. If they pass, I publish the code and a single command on the server fetches the new version. The version number used in stylesheets and scripts changes too, so nginx can cache them for a year without anyone ever seeing an old page.</p>

        <h2>Backups: the boring part that saves the day</h2>
        <p>Every night a script saves a consistent copy of the database and mirrors the data folder (books, covers, uploaded notes). The copies go to a USB disk and are kept in layers: the daily ones for a month, the Sunday one for a few weeks, the first-of-the-month one for a year. The script checks its own work three ways: it verifies the integrity of the database, tests that the compressed archive is not broken, and opens the copy to see that the tables are there. It refuses to start if the disk is not plugged in, so it can never fill the internal disk by mistake.</p>
        <p>A backup that has never been restored is only a hope. That is why there is also a restore test: now and then the script restores the latest copy into a temporary folder, runs the migrations and checks that books and covers are present. I know the limit: the backup disk sits in the same house as the server. A fire would take everything. A copy outside the house is on my to-do list.</p>

        <h2>Noticing problems before users do</h2>
        <p>A server with no screen does not tell you when it is unwell. So automatic checks every few minutes look at whether the site answers, whether DNS works, whether backups are fresh, how much disk space is left and whether the laptop is still on mains power. If something is wrong, an alert reaches my phone. The alerts contain no secrets and no user data.</p>
        <p>On the security side I use a firewall, fail2ban to shut the door on whoever tries passwords in bursts, and request limits per address, and the site has its own defences: tokens against forged requests, user text always inserted as text and never as HTML, uploaded files checked by content and kept outside the public folder. No outside professional has reviewed it, and I say so on the Security page.</p>

        <h2>Three real failures</h2>
        <ul>
            <li><strong>The disk that vanished.</strong> One night the laptop froze and after the reboot the disk was not seen. The logs had held thousands of errors for weeks on the link to the NVMe disk, tied to power saving. Two kernel parameters brought the errors to zero. Lesson: read the logs before guessing.</li>
            <li><strong>The site down for 13 minutes.</strong> I opened the site's database with the command-line tool as a different user from the site's. SQLite created helper files with the wrong permissions and the site could no longer open it. Since then I only work on a copy of the database on the server, and it is a written rule in the project.</li>
            <li><strong>The 4% battery.</strong> Unplugging the charger by mistake, the battery fell close to zero and the USB ports began to drop out, the network and the backup disk with them. No data was lost, but now an alert arrives as soon as the charger comes out.</li>
        </ul>

        <h2>What I do not write, and why</h2>
        <p>In this article you will find no addresses, ports, machine names or user names, and that is not an oversight. A public site on a home server must be described without giving hints to anyone who wants to attack it. The code is public, but the secrets sit in a configuration file that never enters the repository: once I published one by mistake and had to change every password.</p>

        <h2>If you want to try</h2>
        <p>The advice I would give to anyone who wants to build a home server is simple: start with a single service, put it behind nginx, make a backup straight away and try restoring it, and add a phone alert before adding any feature. To see the path of your own request step by step there is the <a href="cofano.php">Under the hood</a> page; the full story of the project is in <a href="progetto.php">The project</a>.</p>
H;
return [
    'date' => '2026-12-16',
    'title' => ['it' => 'Come gira un sito su un server di casa', 'en' => 'How a site runs on a home server'],
    'desc' => ['it' => 'Un vecchio portatile, nginx, PHP, SQLite, Cloudflare e backup provati davvero: com\'è fatto Talvera e cosa ho imparato quando si è rotto.',
               'en' => 'An old laptop, nginx, PHP, SQLite, Cloudflare and backups that were really tested: how Talvera is built and what I learned when it broke.'],
    'body' => ['it' => $it, 'en' => $en],
];
