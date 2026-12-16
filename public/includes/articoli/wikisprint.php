<?php
// Article 3: Wikisprint, how to play well. Rules and numbers come from pages/catena.html (the in-game guide).
$it = <<<'H'
        <p class="lead">Wikisprint è una gara dentro la Wikipedia del sito: parti da un articolo, devi arrivare a un altro cliccando solo i link scritti nel testo. Sembra facile finché non ti accorgi di essere in un vicolo cieco con trenta secondi sul timer. Ecco come la penso, con esempi.</p>

        <h2>Le regole che contano</h2>
        <p>Ogni sfida ti dà un articolo di partenza e uno di arrivo. Contano solo i link dentro il testo degli articoli, non quelli di tabelle e note. Il pulsante Indietro funziona, ma tornare indietro conta come un clic. Il gioco conosce una "strada nota", cioè un percorso breve tra i due articoli, e il contatore in alto confronta i tuoi clic con quella.</p>
        <p>Il punteggio di una sfida è semplice: 1000 punti per la strada nota, meno 150 per ogni clic in più (mai sotto 100), più 5 punti per ogni secondo rimasto. Un esempio: la strada nota è di 4 clic, tu ne fai 6 e ti restano 40 secondi. Hai due clic extra, quindi 1000 − 300 = 700, più 40 × 5 = 200, per un totale di 900. Se ne facevi 4 con gli stessi 40 secondi avanzati, prendevi 1200. Dalla matematica si ricava già una regola: due clic in più costano 300 punti, mentre per recuperarli dovresti avanzare sessanta secondi. Quindi il modo di vincere è fare meno clic, non correre.</p>

        <h2>Le modalità</h2>
        <ul>
            <li><strong>Classica:</strong> cinque sfide contro un rivale che avanza lungo la strada nota alla sua velocità. Se arriva prima di te, o scade il tempo, perdi la sfida. Il rivale può anche sabotarti.</li>
            <li><strong>Sfida del giorno:</strong> una sola sfida, uguale per tutti nella stessa giornata, con un solo tentativo. È il posto giusto per provare una strategia con calma: nessuno ti corre dietro, ma non puoi riprovare.</li>
            <li><strong>Sprint:</strong> tre minuti, tante sfide quante ne risolvi.</li>
            <li><strong>Libera:</strong> niente tempo, niente rivale, niente sabotaggi. Ottima per esplorare e imparare come sono collegati gli argomenti.</li>
            <li><strong>Con gli amici:</strong> una stanza con un codice di quattro lettere, da 2 a 8 giocatori sulle stesse sfide, e chi ospita sceglie le regole. I giocatori possono sabotarsi a vicenda.</li>
        </ul>
        <p>Nelle Impostazioni puoi cambiare tempo per sfida (da 60 secondi a 5 minuti), numero di sfide, velocità del rivale e quanti link arcobaleno hai. I tuoi record restano sul dispositivo.</p>

        <h2>Strategia 1: pensa in snodi</h2>
        <p>Gli articoli grandi e generali, come i grandi paesi, le città importanti e i periodi storici, sono collegati da quasi ovunque e portano quasi ovunque. Sono gli snodi di una rete. Passare da un tema stretto a un altro tema stretto è raramente la strada più breve: di solito conviene salire verso un tema generale e poi scendere verso l'arrivo.</p>
        <p>Immagina di partire da un piccolo paese e di dover arrivare a una battaglia. Il percorso tipico è: il paese, la sua regione, il Paese di cui fa parte, il periodo storico, la battaglia. Sono quattro passi, ognuno in una pagina molto collegata. Provare a trovare un link diretto dal paese alla battaglia è quasi sempre una perdita di tempo. Non ti prometto che quei link esistano proprio così: il gioco usa gli articoli veri, e il tuo compito è leggere cosa offre la pagina in cui sei.</p>

        <h2>Strategia 2: parti dall'arrivo</h2>
        <p>Prima di muoverti, chiediti chi punta all'obiettivo. Se l'arrivo è una guerra, un trattato o una persona, la pagina sul periodo o sul luogo probabilmente la nomina. Se l'arrivo è un concetto scientifico, la pagina sul campo di studio lo cita. Lavorare all'indietro dall'arrivo ti dice quale tipo di snodo cercare. Spesso basta pensare a "in quale articolo lo troverei nominato" per capire in che direzione muoversi.</p>

        <h2>Strategia 3: leggi dall'alto</h2>
        <p>In un articolo i link più importanti sono nei primi paragrafi, dove il testo definisce l'argomento e lo colloca nello spazio e nel tempo. Quelli sono i link più generali: la categoria a cui appartiene, il luogo, il periodo. Leggi quelli prima di scorrere tutta la pagina, perché ogni scorrimento costa secondi e spesso porta a link specifici, utili solo se l'arrivo è molto vicino.</p>

        <h2>Strategia 4: i link arcobaleno e il tempo</h2>
        <p>I link arcobaleno sono in numero limitato per sfida: premendo il pulsante, evidenzia un link sulla strada nota, oppure ti dice che in questa pagina non ce n'è nessuno. Non sprecarli all'inizio, quando hai tutta la pagina da leggere. Tienili per il momento in cui sei perso, e tieni conto che un "non ce n'è nessuno" è comunque un'informazione: sei fuori strada, torna indietro.</p>
        <p>Tornare indietro presto è una strategia. Ogni clic in più costa 150 punti, ma consumare tutto il tempo costa molto di più, perché perdi la sfida. Se dopo due o tre pagine ti accorgi di essere in un angolo della rete molto specifico, un solo passo indietro vale più di cinque passi avanti. Nelle sfide in solitaria c'è anche un pulsante Salta per rinunciare a una sfida.</p>

        <h2>Sabotaggi</h2>
        <p>Nelle modalità con sabotaggio, il rivale o gli altri giocatori possono rovinarti la pagina per qualche secondo. La Torre di Babele mescola le lettere di ogni link, la Censura oscura i link e ti costringe a sceglierne uno a caso. L'errore tipico è farsi prendere dal panico e cliccare. Se non riesci a leggere, aspetta: il sabotaggio dura pochi secondi, un clic sbagliato costa 150 punti.</p>

        <h2>Sprint e partite con gli amici</h2>
        <p>Nello Sprint conta il ritmo più della perfezione. Con tre minuti per tante sfide, un percorso un po' lungo ma sicuro vale più di una strada brillante che ti fa perdere trenta secondi. Nelle partite con gli amici vince chi arriva per primo, quindi la strada nota conta meno e la lettura veloce conta di più: conviene aprire subito lo snodo più grande e muoversi da lì.</p>

        <h2>Un esercizio per allenarsi</h2>
        <p>Scegli la modalità Libera e dai a te stesso due partenze qualsiasi. Prima di cliccare, scrivi su un foglio i tre snodi che pensi di toccare. Poi gioca e confronta. Dopo qualche prova noterai che certi articoli ti ricompaiono continuamente: sono i tuoi snodi personali, e conoscerli è il vero allenamento. Quando sei pronto, prova la Sfida del giorno.</p>
        <p>Wikisprint usa la <a href="articolo.php?slug=wikipedia-offline">Wikipedia offline</a> ospitata qui, quindi le gare sono veloci e non dipendono da un altro sito. Lo trovi nella pagina dei <a href="giochi.php">giochi</a>.</p>
H;
$en = <<<'H'
        <p class="lead">Wikisprint is a race inside the site's Wikipedia: you start at one article and must reach another by clicking only the links written in the text. It looks easy until you find yourself in a dead end with thirty seconds on the clock. Here is how I think about it, with examples.</p>

        <h2>The rules that matter</h2>
        <p>Each challenge gives you a start article and a target article. Only links inside the article text count, not those in tables and notes. The Back button works, but going back counts as a click. The game knows a "known path", a short route between the two articles, and the counter at the top compares your clicks with it.</p>
        <p>The score of a challenge is simple: 1000 points for the known path, minus 150 for each extra click (never below 100), plus 5 points for every second left. An example: the known path is 4 clicks, you make 6 and 40 seconds remain. You have two extra clicks, so 1000 − 300 = 700, plus 40 × 5 = 200, for a total of 900. If you had made 4 with the same 40 seconds left, you would have scored 1200. The maths already gives a rule: two extra clicks cost 300 points, and to win them back you would need sixty spare seconds. So the way to win is to make fewer clicks, not to rush.</p>

        <h2>The modes</h2>
        <ul>
            <li><strong>Classic:</strong> five challenges against a rival that advances along the known path at its own speed. If it arrives before you, or the time runs out, you lose the challenge. The rival can also sabotage you.</li>
            <li><strong>Daily challenge:</strong> one challenge, the same for everybody on the same day, with a single try. It is the right place to test a strategy calmly: nobody is chasing you, but you cannot retry.</li>
            <li><strong>Sprint:</strong> three minutes, as many challenges as you solve.</li>
            <li><strong>Free:</strong> no clock, no rival, no sabotage. Great for exploring and learning how topics connect.</li>
            <li><strong>With friends:</strong> a room with a four-letter code, 2 to 8 players on the same challenges, and the host picks the rules. Players can sabotage each other.</li>
        </ul>
        <p>In Settings you can change the time per challenge (from 60 seconds to 5 minutes), the number of challenges, the rival's speed and how many rainbow links you get. Your records stay on your device.</p>

        <h2>Strategy 1: think in hubs</h2>
        <p>Big, general articles, such as large countries, important cities and historical periods, are linked from almost everywhere and lead almost everywhere. They are the hubs of a network. Going from a narrow topic to another narrow topic is rarely the shortest road: it usually pays to climb towards a general topic and then descend towards the target.</p>
        <p>Imagine starting from a small village and having to reach a battle. The typical route is: the village, its region, the country it belongs to, the historical period, the battle. That is four steps, each on a heavily linked page. Trying to find a direct link from the village to the battle is almost always a waste of time. I do not promise those links exist exactly like that: the game uses the real articles, and your job is to read what the page you are on offers.</p>

        <h2>Strategy 2: start from the target</h2>
        <p>Before moving, ask yourself who points at the goal. If the target is a war, a treaty or a person, the page about the period or place probably names it. If the target is a scientific concept, the page about the field of study mentions it. Working backwards from the target tells you what kind of hub to look for. Often it is enough to think "in which article would I find it named" to know which way to go.</p>

        <h2>Strategy 3: read from the top</h2>
        <p>In an article the most important links are in the first paragraphs, where the text defines the subject and places it in space and time. Those are the most general links: the category it belongs to, the place, the period. Read those before scrolling through the whole page, because every scroll costs seconds and often leads to specific links, useful only if the target is very close.</p>

        <h2>Strategy 4: rainbow links and time</h2>
        <p>Rainbow links are limited per challenge: pressing the button highlights a link on the known path, or tells you there is none on this page. Do not waste them at the start, when you have the whole page to read. Keep them for when you are lost, and remember that a "there is none" is still information: you are off the path, go back.</p>
        <p>Going back early is a strategy. Every extra click costs 150 points, but spending the whole clock costs far more, because you lose the challenge. If after two or three pages you notice you are in a very specific corner of the network, one step back is worth more than five steps forward. In the solo modes there is also a Skip button to give up a challenge.</p>

        <h2>Sabotage</h2>
        <p>In the modes with sabotage, the rival or the other players can spoil your page for a few seconds. The Tower of Babel scrambles the letters of every link, and Censorship blacks the links out and forces you to pick one at random. The typical mistake is to panic and click. If you cannot read, wait: the sabotage lasts a few seconds, while a wrong click costs 150 points.</p>

        <h2>Sprint and games with friends</h2>
        <p>In Sprint, rhythm matters more than perfection. With three minutes for many challenges, a slightly longer but safe route is worth more than a brilliant road that makes you lose thirty seconds. In games with friends the first to arrive wins, so the known path matters less and quick reading matters more: it pays to open the biggest hub straight away and move from there.</p>

        <h2>An exercise to train</h2>
        <p>Pick Free mode and give yourself any two starting points. Before clicking, write down on a sheet the three hubs you think you will touch. Then play and compare. After a few tries you will notice that some articles keep coming back: they are your personal hubs, and knowing them is the real training. When you are ready, try the Daily challenge.</p>
        <p>Wikisprint uses the <a href="articolo.php?slug=wikipedia-offline">offline Wikipedia</a> hosted here, so races are fast and do not depend on another site. You can find it on the <a href="giochi.php">games</a> page.</p>
H;
return [
    'date' => '2026-12-16',
    'title' => ['it' => 'Wikisprint: come giocare bene, con esempi', 'en' => 'Wikisprint: how to play well, with examples'],
    'desc' => ['it' => 'Punteggio, modalità e quattro strategie per arrivare da un articolo all\'altro cliccando solo i link: snodi, lettura dall\'alto, link arcobaleno e sabotaggi.',
               'en' => 'Scoring, modes and four strategies to get from one article to another by clicking links only: hubs, reading from the top, rainbow links and sabotage.'],
    'body' => ['it' => $it, 'en' => $en],
];
