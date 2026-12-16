<?php
// Article 2: what the offline Wikipedia is and how it is served (Kiwix).
$it = <<<'H'
        <p class="lead">Su Talvera c'è una copia di Wikipedia in italiano che vive sul mio server. Non è un sito che imita Wikipedia e non è un collegamento: è l'enciclopedia intera, con le immagini, servita da qui. In questo articolo spiego cos'è, come funziona e perché l'ho voluta.</p>

        <h2>Cos'è una Wikipedia "offline"</h2>
        <p>Wikipedia è fatta di milioni di articoli scritti da volontari, e il suo contenuto è libero: si può copiare e ridistribuire, a patto di citare gli autori e di mantenere la stessa licenza (la Creative Commons Attribuzione – Condividi allo stesso modo 4.0, in breve CC BY-SA). Questo permette a un progetto come <strong>Kiwix</strong> di prendere un'intera edizione dell'enciclopedia e metterla in un solo file, in formato <strong>ZIM</strong>. Dentro ci sono gli articoli già compressi, le immagini e un indice per la ricerca. Quel file si può copiare su una chiavetta, scaricare su un telefono o, come faccio io, servire su una rete.</p>
        <p>Il punto è la parola "copia". Quando cerchi un articolo qui, non parte nessuna richiesta verso i server di Wikipedia: il tuo browser parla solo con il mio server, che legge la pagina dal file. L'edizione è una fotografia di una data precisa, agosto 2026, quindi non vedi le modifiche fatte dopo. Per un'enciclopedia di consultazione di solito non è un problema; per una notizia di ieri sì.</p>

        <h2>Come la servo</h2>
        <p>Kiwix fornisce anche un programma libero, <code>kiwix-serve</code>, che apre un file ZIM e lo trasforma in un piccolo sito: pagine, immagini e una ricerca. Io lo faccio girare in un contenitore sul server, raggiungibile solo dall'interno. Davanti c'è nginx, lo stesso che serve il resto del sito: tutto quello che arriva sotto il percorso <code>/wiki/</code> viene girato a Kiwix, il resto va a PHP come sempre. Per chi visita non cambia niente: è un indirizzo del sito, con il suo certificato e la sua compressione.</p>
        <p>La pagina "Wikipedia offline" è volutamente semplice. C'è una casella di ricerca che manda la query al motore di Kiwix indicando quale libro cercare, un link per sfogliare dall'inizio, e i crediti che la licenza richiede: chi sono gli autori, quale licenza, e che il sito non è affiliato alla Wikimedia Foundation. Quest'ultimo punto lo dico con chiarezza: se trovi un errore, non correggerlo da me, perché la mia è una copia. Vai su Wikipedia e modificalo lì, così lo sistemi per tutti.</p>
        <p>Il file completo in italiano con le immagini pesa circa 30 GB. È la parte meno elegante del progetto: richiede spazio su un disco, e i dischi non sono infiniti. All'inizio ho usato una versione molto più piccola, con solo l'introduzione degli articoli più letti e senza immagini, come primo passo. Poi l'ho sostituita con quella completa. La pagina mostra ancora la differenza tra le due versioni, per non promettere quello che il file non contiene.</p>

        <h2>Perché l'ho fatto</h2>
        <ul>
            <li><strong>Per Wikisprint.</strong> Il gioco di corsa tra articoli ha bisogno di leggere pagine vere e di conoscere i loro link. Farlo contro il sito di Wikipedia significherebbe migliaia di richieste a un servizio che non è mio, con il rischio di dipendere dalla sua disponibilità o di disturbarlo. Avere la copia in casa rende il gioco veloce e prevedibile. Il gioco ricostruisce gli articoli come testo semplice, così la pagina non esegue niente che arrivi da fuori.</li>
            <li><strong>Per la riservatezza.</strong> Sulla copia non ci sono pubblicità, tracciamento né account, e la pagina che la presenta non salva niente. Quello che leggi resta tra te e il mio server.</li>
            <li><strong>Per la stabilità.</strong> Una copia locale non cambia sotto i piedi, non va offline quando succede qualcosa altrove e non dipende da un'altra rete.</li>
            <li><strong>Per imparare.</strong> È stato un modo concreto per capire un formato di archivio, un reverse proxy che instrada i percorsi e il costo reale di tenere dati grandi su un disco domestico.</li>
        </ul>

        <h2>Cosa non è</h2>
        <p>Vale la pena essere chiari su alcuni limiti. Non è Wikipedia: non ha la cronologia delle modifiche, non ha le pagine di discussione e non si può modificare. Ha una sola lingua e una sola edizione, e per cambiarla bisogna sostituire il file. Non sostituisce i siti ufficiali per cose che cambiano in fretta, come notizie recenti o dati aggiornati. E non voglio far credere che sia mia: il lavoro enorme è dei volontari che scrivono gli articoli e dal progetto Kiwix che prepara i pacchetti. Io ho solo messo insieme i pezzi.</p>

        <h2>Come usarla bene</h2>
        <p>Usa la ricerca per un nome preciso, e sfoglia gli articoli seguendo i link nel testo: è un modo ottimo per scoprire cose che non cercavi. Se studi, tratta Wikipedia come un punto di partenza: leggi la voce per farti un'idea, poi controlla le fonti citate in fondo prima di usarla in una relazione. Se vuoi giocare con questa copia, prova <a href="articolo.php?slug=wikisprint">Wikisprint</a>.</p>

        <h2>Averla anche tu, senza di me</h2>
        <p>La parte più bella di questo meccanismo è che non dipende dal mio sito. Il progetto Kiwix pubblica i file ZIM e ha applicazioni per telefono e computer che li aprono: puoi scaricare un'edizione, o anche solo un sottoinsieme più piccolo, e consultarla in aereo, in montagna o in una scuola con la rete lenta. È lo stesso principio per cui un libro stampato funziona senza Internet. Io l'ho fatto per un gruppo di amici e per un gioco, ma l'idea è utile a chiunque abbia una connessione incerta.</p>
        <p>Se vuoi provarla, la trovi alla pagina <a href="wikipedia.php">Wikipedia offline</a>. I testi sono di Wikipedia e dei suoi autori, sotto licenza CC BY-SA 4.0.</p>
H;
$en = <<<'H'
        <p class="lead">Talvera hosts a copy of the Italian Wikipedia on my own server. It is not a site that imitates Wikipedia and it is not a link: it is the whole encyclopedia, with images, served from here. In this article I explain what it is, how it works and why I wanted it.</p>

        <h2>What an "offline" Wikipedia is</h2>
        <p>Wikipedia is made of millions of articles written by volunteers, and its content is free: it can be copied and redistributed, as long as the authors are credited and the same licence is kept (Creative Commons Attribution-ShareAlike 4.0, CC BY-SA for short). This allows a project like <strong>Kiwix</strong> to take a whole edition of the encyclopedia and put it in a single file, in the <strong>ZIM</strong> format. Inside there are the articles already compressed, the images and a search index. That file can be copied to a USB stick, downloaded to a phone or, as I do, served over a network.</p>
        <p>The point is the word "copy". When you look up an article here, no request goes to Wikipedia's servers: your browser talks only to my server, which reads the page from the file. The edition is a snapshot of one precise date, August 2026, so you do not see later edits. For a reference encyclopedia that is usually fine; for yesterday's news it is not.</p>

        <h2>How I serve it</h2>
        <p>Kiwix also provides a free program, <code>kiwix-serve</code>, that opens a ZIM file and turns it into a small website: pages, images and a search. I run it in a container on the server, reachable only from the inside. In front of it sits nginx, the same one that serves the rest of the site: whatever arrives under the path <code>/wiki/</code> is passed on to Kiwix, and the rest goes to PHP as usual. For visitors nothing changes: it is an address of the site, with its certificate and its compression.</p>
        <p>The "Offline Wikipedia" page is deliberately simple. There is a search box that sends the query to Kiwix's engine saying which book to search, a link to browse from the start, and the credits the licence requires: who the authors are, which licence, and that the site is not affiliated with the Wikimedia Foundation. I state that last point clearly: if you find a mistake, do not fix it here, because mine is a copy. Go to Wikipedia and edit it there, so you fix it for everyone.</p>
        <p>The full Italian file with images weighs about 30 GB. That is the least elegant part of the project: it needs disk space, and disks are not infinite. At first I used a much smaller version, with only the introduction of the most read articles and no images, as a first step. Then I replaced it with the complete one. The page still shows the difference between the two versions, so as not to promise what the file does not contain.</p>

        <h2>Why I did it</h2>
        <ul>
            <li><strong>For Wikisprint.</strong> The race game between articles needs to read real pages and to know their links. Doing it against Wikipedia's own site would mean thousands of requests to a service that is not mine, with the risk of depending on its availability or bothering it. Having the copy at home makes the game fast and predictable. The game rebuilds the articles as plain text, so the page runs nothing that comes from outside.</li>
            <li><strong>For privacy.</strong> The copy has no ads, no tracking and no accounts, and the page that presents it stores nothing. What you read stays between you and my server.</li>
            <li><strong>For stability.</strong> A local copy does not change under your feet, does not go offline when something happens elsewhere and does not depend on another network.</li>
            <li><strong>To learn.</strong> It was a concrete way to understand an archive format, a reverse proxy that routes paths and the real cost of keeping large data on a home disk.</li>
        </ul>

        <h2>What it is not</h2>
        <p>It is worth being clear about some limits. It is not Wikipedia: it has no edit history, no discussion pages and it cannot be edited. It has one language and one edition, and changing it means replacing the file. It does not replace official sites for things that change fast, such as recent news or up-to-date data. And I do not want to suggest it is mine: the enormous work belongs to the volunteers who write the articles and to the Kiwix project that prepares the packages. I only put the pieces together.</p>

        <h2>How to use it well</h2>
        <p>Use the search for a precise name, and browse by following the links in the text: it is a great way to find things you were not looking for. If you study, treat Wikipedia as a starting point: read the entry to get an idea, then check the sources cited at the bottom before using it in an essay. If you want to play with this copy, try <a href="articolo.php?slug=wikisprint">Wikisprint</a>.</p>

        <h2>Having it yourself, without me</h2>
        <p>The nicest part of this mechanism is that it does not depend on my site. The Kiwix project publishes the ZIM files and has apps for phones and computers that open them: you can download an edition, or just a smaller subset, and read it on a plane, in the mountains or in a school with a slow network. It is the same principle by which a printed book works without the Internet. I did it for a group of friends and for a game, but the idea is useful to anyone with an unreliable connection.</p>
        <p>If you want to try it, it is on the <a href="wikipedia.php">Offline Wikipedia</a> page. The texts are by Wikipedia and its authors, under the CC BY-SA 4.0 licence.</p>
H;
return [
    'date' => '2026-12-16',
    'title' => ['it' => 'Wikipedia offline: cos\'è e come la servo da casa', 'en' => 'Offline Wikipedia: what it is and how I serve it from home'],
    'desc' => ['it' => 'Kiwix, il formato ZIM, nginx che gira i percorsi e i motivi per cui una copia di Wikipedia vive sul mio server.',
               'en' => 'Kiwix, the ZIM format, nginx routing paths, and the reasons a copy of Wikipedia lives on my server.'],
    'body' => ['it' => $it, 'en' => $en],
];
