<?php
// Article 6: class notes, shared notes + AI quizzes, honest about limits. Facts from pages/appunti-guida.php and pages/progetto.php.
$it = <<<'H'
        <p class="lead">Gli Appunti di classe sono la parte del sito di cui sono più orgoglioso e anche quella su cui sono più cauto. L'idea è semplice: invece di cento quaderni, un posto solo dove tutta la classe mette quello che ha. Qui spiego come si usa per studiare, cosa fa l'intelligenza artificiale e, soprattutto, cosa non sa fare.</p>

        <h2>Il problema da cui sono partito</h2>
        <p>In una classe gli appunti sono sparsi: uno ha la foto della lavagna, uno ha scritto bene la prima metà della lezione, uno era assente. Prima di una verifica qualcuno chiede nel gruppo "chi ha gli appunti di giovedì?" e comincia il rimbalzo di foto storte. Volevo un posto dove ognuno carica quello che ha, e dove il lavoro di mettere in ordine non sia sempre della stessa persona.</p>

        <h2>Come funziona</h2>
        <ul>
            <li><strong>Entri nella classe</strong> con un codice d'invito dato dal rappresentante. Ogni classe vede solo i suoi appunti, separati da tutte le altre.</li>
            <li><strong>Carichi quello che hai:</strong> foto del quaderno, slide, PDF, pagine del libro, le domande che il professore fa alle interrogazioni. I caricamenti vanno a pezzi, così se cade la connessione riprendono da dove erano. Scegliendo le foto, il sito guarda l'ora dello scatto e l'orario della classe e propone la lezione giusta; se sbaglia, la cambi.</li>
            <li><strong>Un'AI unisce il materiale</strong> ogni sera in un documento per lezione e, per ogni verifica dei prossimi trenta giorni, prepara la dispensa completa, un riassunto, una scheda di soli punti chiave, una preparazione mirata con le domande probabili e un quiz.</li>
            <li><strong>Calendario e ricerca:</strong> si segnano verifiche e interrogazioni con gli argomenti, e si può cercare una parola in tutto il materiale.</li>
        </ul>

        <h2>Cosa aiuta davvero a studiare</h2>
        <p>La parte che ritengo più utile non è la più appariscente. Mettere insieme gli appunti di più persone riempie i buchi: se eri assente c'è comunque la lezione, e se hai scritto male un passaggio lo trovi nelle note di un compagno. Quando due compagni dicono cose diverse, il documento segna il punto con un avviso: è un modo molto concreto per accorgersi che qualcosa va ricontrollato sul libro.</p>
        <p>Poi ci sono i quiz. Sono fatti come quelli delle piattaforme scolastiche: domanda, quattro risposte, e dopo aver risposto vedi se hai sbagliato e perché. Rispondere a domande è uno dei modi più efficaci per ricordare, molto più che rileggere: costringe il cervello a recuperare l'informazione invece di riconoscerla. Il consiglio che do ai compagni è di fare il quiz prima di rileggere la dispensa, di segnare le domande sbagliate e di riprovarle dopo un paio di giorni. Il quiz non sostituisce lo studio, lo misura.</p>
        <p>C'è una classifica, ma l'ho progettata in modo che non si possa barare con facilità: i punti li conta il server, e la pagina non conosce la risposta giusta prima che tu risponda. Se non fosse così, basterebbe guardare il codice della pagina per avere tutti i punti. Ci sono anche flashcard e la possibilità di esportare tutto per usarlo in altri programmi.</p>

        <h2>I limiti dell'AI, detti chiaramente</h2>
        <ul>
            <li><strong>Può sbagliare.</strong> Un modello linguistico scrive testo plausibile, non testo verificato. Può unire male due appunti, semplificare troppo o inventare un dettaglio che suona giusto. Per questo ogni parte del documento dice da quali appunti viene, e la regola è una sola: controlla sul libro e sugli appunti originali, soprattutto per date, formule e definizioni.</li>
            <li><strong>Non sa cosa ha detto davvero il professore.</strong> Conosce solo ciò che è stato caricato. Se nessuno ha scritto un passaggio, non c'è; e le "domande probabili" sono una stima, non una previsione.</li>
            <li><strong>Dipende da quello che gli dai.</strong> Foto sfocate o appunti incompleti producono documenti incompleti. Più materiale c'è, meglio funziona.</li>
            <li><strong>Può essere lenta o fermarsi.</strong> Usa il livello gratuito di un servizio esterno, quindi poche richieste al giorno. Se la generazione fallisce, il sito non riprova da solo all'infinito: c'è un pulsante "Genera ora", utilizzabile una volta l'ora per classe.</li>
            <li><strong>Non deve sostituire la tua testa.</strong> Una dispensa perfetta che non hai letto non ti fa studiare. Se la usi per saltare lo studio, stai spostando il problema alla verifica.</li>
        </ul>

        <h2>Si può spegnere, ed è la scelta di partenza</h2>
        <p>Non volevo che l'AI leggesse materiale di minorenni senza una scelta consapevole. Per questo l'AI funziona solo nelle classi in cui, al momento della richiesta, si dichiara che tutti gli studenti sono maggiorenni. Altrimenti resta spenta: gli appunti si caricano, si leggono e si cercano comunque, e il rappresentante può accenderla più avanti dalle Impostazioni, confermando di nuovo. Il riassunto automatico, il riepilogo della settimana e la classifica si accendono e spengono a parte. Esiste anche un interruttore generale per chi gestisce il sito, che disattiva i controlli dell'AI sui caricamenti. Una classe di esempio, con dati finti e in sola lettura, è aperta a tutti per provare.</p>
        <p>Chi preferisce un'altra AI può usarla: la pagina Carica ha una scheda per scaricare il materiale come testo, PDF o archivio e prompt pronti da incollare.</p>

        <h2>Privacy e responsabilità</h2>
        <p>Un'avvertenza pratica: non caricare quello che non è tuo da condividere. Gli appunti sono visibili a tutta la classe con il nome di chi li ha caricati, e puoi modificare o cancellare solo i tuoi, mentre il rappresentante può anche il resto. Per i dati personali e la loro durata vale la pagina Privacy.</p>

        <h2>Come lo userei io</h2>
        <p>Dopo la lezione carico una foto. La sera guardo il documento della lezione e controllo i punti segnati con l'avviso. Una settimana prima della verifica leggo la dispensa con il libro aperto accanto, poi faccio il quiz, e rifaccio solo le domande sbagliate dopo due giorni. Il giorno prima uso la scheda dei punti chiave. È un metodo normale di studio: la tecnologia fa il lavoro noioso di mettere in ordine, il resto resta tuo.</p>
        <p>La guida completa è nella pagina <a href="appunti-guida.php">Appunti di classe</a>.</p>
H;
$en = <<<'H'
        <p class="lead">Class Notes is the part of the site I am proudest of and also the one I am most cautious about. The idea is simple: instead of a hundred notebooks, a single place where the whole class puts what it has. Here I explain how to use it to study, what the artificial intelligence does and, above all, what it cannot do.</p>

        <h2>The problem I started from</h2>
        <p>In a class the notes are scattered: one person has a photo of the board, one wrote the first half of the lesson well, one was absent. Before a test someone asks in the group "who has Thursday's notes?" and a bounce of crooked photos begins. I wanted a place where everybody uploads what they have, and where the work of putting things in order is not always done by the same person.</p>

        <h2>How it works</h2>
        <ul>
            <li><strong>You join the class</strong> with an invite code given by the class representative. Each class sees only its own notes, separate from all the others.</li>
            <li><strong>You upload what you have:</strong> photos of your notebook, slides, PDFs, book pages, the questions the teacher asks in oral tests. Uploads go in chunks, so if the connection drops they resume where they were. When you choose photos, the site looks at the time of the shot and at the class timetable and proposes the right lesson; if it is wrong, you change it.</li>
            <li><strong>An AI merges the material</strong> every evening into one document per lesson and, for every test in the next thirty days, prepares the full handout, a summary, a cheat sheet of key points only, a targeted preparation with likely questions and a quiz.</li>
            <li><strong>Calendar and search:</strong> tests and oral exams are logged with their topics, and you can search a word across all the material.</li>
        </ul>

        <h2>What really helps you study</h2>
        <p>The part I find most useful is not the flashiest. Putting together the notes of several people fills the gaps: if you were absent the lesson is there anyway, and if you wrote a step badly you find it in a classmate's notes. When two classmates say different things, the document marks the spot with a warning: it is a very concrete way to notice that something needs rechecking in the book.</p>
        <p>Then there are the quizzes. They are made like those of school platforms: a question, four answers, and after you answer you see whether you were wrong and why. Answering questions is one of the most effective ways to remember, far more than rereading: it forces the brain to retrieve the information instead of just recognising it. The advice I give my classmates is to do the quiz before rereading the handout, to mark the wrong questions and to retry them after a couple of days. The quiz does not replace studying, it measures it.</p>
        <p>There is a leaderboard, but I designed it so that cheating is not easy: the server counts the points, and the page does not know the right answer before you answer. If it were not so, looking at the page code would be enough to get every point. There are also flashcards and the option to export everything to use in other programs.</p>

        <h2>The limits of the AI, stated plainly</h2>
        <ul>
            <li><strong>It can be wrong.</strong> A language model writes plausible text, not verified text. It can merge two sets of notes badly, oversimplify or invent a detail that sounds right. That is why every part of the document says which notes it comes from, and the rule is just one: check against the book and the original notes, especially for dates, formulas and definitions.</li>
            <li><strong>It does not know what the teacher really said.</strong> It knows only what was uploaded. If nobody wrote a passage down, it is not there; and the "likely questions" are an estimate, not a prediction.</li>
            <li><strong>It depends on what you give it.</strong> Blurry photos or incomplete notes produce incomplete documents. The more material there is, the better it works.</li>
            <li><strong>It can be slow or stop.</strong> It uses the free tier of an outside service, so a few requests a day. If a generation fails, the site does not retry by itself forever: there is a "Generate now" button, usable once an hour per class.</li>
            <li><strong>It must not replace your head.</strong> A perfect handout you have not read does not make you study. If you use it to skip studying, you are just moving the problem to the test.</li>
        </ul>

        <h2>It can be switched off, and that is the starting choice</h2>
        <p>I did not want the AI to read the material of minors without a conscious choice. That is why the AI only works in classes where, at the time of the request, it is declared that all students are adults. Otherwise it stays off: notes can still be uploaded, read and searched, and the representative can switch it on later from Settings, confirming again. The automatic summary, the weekly recap and the leaderboard are switched on and off separately. There is also a master switch for whoever runs the site, which turns off the AI's checks on uploads. An example class, with fake data and read-only, is open to everyone to try.</p>
        <p>Whoever prefers another AI can use it: the Upload page has a tab to download the material as text, PDF or archive, and ready-made prompts to paste.</p>

        <h2>Privacy and responsibility</h2>
        <p>A practical warning: do not upload what is not yours to share. Notes are visible to the whole class with the name of who uploaded them, and you can edit or delete only your own, while the representative can also do the rest. For personal data and how long it is kept, see the Privacy page.</p>

        <h2>How I would use it</h2>
        <p>After the lesson I upload a photo. In the evening I look at the lesson document and check the spots marked with the warning. A week before the test I read the handout with the book open next to it, then I do the quiz, and redo only the wrong questions after two days. The day before I use the key-points sheet. It is a normal study method: the technology does the boring work of putting things in order, the rest stays yours.</p>
        <p>The full guide is on the <a href="appunti-guida.php">Class notes</a> page.</p>
H;
return [
    'date' => '2026-12-16',
    'title' => ['it' => 'Appunti di classe condivisi e quiz con l\'AI: come usarli per studiare', 'en' => 'Shared class notes and AI quizzes: how to use them to study'],
    'desc' => ['it' => 'Appunti messi in comune, dispense e quiz generati da un\'AI: cosa aiuta davvero, quali sono i limiti e come si spegne.',
               'en' => 'Pooled notes, handouts and quizzes generated by an AI: what really helps, what the limits are and how to switch it off.'],
    'body' => ['it' => $it, 'en' => $en],
];
