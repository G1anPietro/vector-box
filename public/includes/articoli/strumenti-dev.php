<?php
// Article 5: practical guide to some dev tools of pages/strumenti.php (JWT, regex, cron) and the Subnetting rush game, with worked examples.
$it = <<<'H'
        <p class="lead">La pagina Strumenti raccoglie utilità che uso io stesso quando studio o lavoro con i computer. Qui ne prendo quattro, JWT, espressioni regolari, cron e subnetting, e le provo con esempi veri che puoi ripetere passo passo.</p>

        <h2>1. JWT: leggere un token senza fidarsi di lui</h2>
        <p>Un JSON Web Token è una stringa fatta di tre parti separate da punti: <code>header.payload.firma</code>. Le prime due sono JSON codificato in Base64 "per URL" (non è cifratura: chiunque può leggerlo), la terza è una firma calcolata con una chiave segreta. Serve a un server per dire "questo utente è stato autenticato" senza dover ricordare niente. Lo strumento Decodifica JWT mostra header e payload in forma leggibile, traduce le date e può controllare una firma HMAC. Tutto avviene nel tuo browser, non viene inviato nulla.</p>
        <p>Prova con questo token di esempio (l'ho creato io con il segreto <code>segreto-di-prova</code>):</p>
<pre>eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0IiwibmFtZSI6IkFkYSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxNzAwMDAzNjAwfQ.EYaJZjBGmNUm0FIbEn86nFu-QioGeTAhI6ZGlwePguY</pre>
        <p>Incollalo nello strumento. L'header dice <code>{"alg":"HS256","typ":"JWT"}</code>: algoritmo HMAC con SHA-256. Il payload contiene <code>sub</code> (il soggetto, qui "1234"), <code>name</code> e due date in formato Unix: <code>iat</code> 1700000000 (emesso il 14 novembre 2023 alle 22:13:20 UTC) ed <code>exp</code> 1700003600, cioè esattamente un'ora dopo. Dopo quell'ora un server corretto deve rifiutare il token.</p>
        <p>La lezione più importante: <strong>decodificare non è verificare</strong>. Chiunque può costruire un token con un payload a piacere. È la firma a dire se il contenuto è stato alterato, e solo chi conosce il segreto può controllarla. Prova a inserire il segreto di prova nel campo della verifica: la firma risulta valida. Poi cambia una lettera del payload e riprova: non lo sarà più. Nel codice di un'applicazione, mai fidarsi di un JWT senza controllare firma, scadenza e algoritmo atteso.</p>

        <h2>2. Espressioni regolari: trovare un pattern</h2>
        <p>Una regex descrive la forma di un testo. Lo strumento usa la sintassi di JavaScript, mostra in tempo reale cosa trova, i gruppi catturati, un'anteprima della sostituzione e una spiegazione di ogni parte del pattern.</p>
        <p><strong>Esempio 1: riordinare le date.</strong> Ho il testo <code>Scadenza 24/12/2026 e 06/01/2027</code> e voglio le date nel formato ISO. Il pattern è:</p>
<pre>(\d{2})/(\d{2})/(\d{4})</pre>
        <p><code>\d{2}</code> vuol dire "esattamente due cifre", le parentesi creano tre gruppi: giorno, mese, anno. Nel campo di sostituzione scrivi <code>$3-$2-$1</code> e l'anteprima mostra <code>Scadenza 2026-12-24 e 2027-01-06</code>. I gruppi sono numerati nell'ordine in cui si aprono le parentesi.</p>
        <p><strong>Esempio 2: avido contro pigro.</strong> Sul testo <code>&lt;b&gt;ciao&lt;/b&gt; e &lt;i&gt;x&lt;/i&gt;</code>, il pattern <code>&lt;.+&gt;</code> trova un solo blocco lunghissimo, dal primo <code>&lt;</code> all'ultimo <code>&gt;</code>, perché <code>+</code> è "avido" e prende più caratteri possibile. Con <code>&lt;.+?&gt;</code> il punto interrogativo lo rende "pigro": si ferma alla prima chiusura e trova quattro pezzi separati (<code>&lt;b&gt;</code>, <code>&lt;/b&gt;</code>, <code>&lt;i&gt;</code>, <code>&lt;/i&gt;</code>). Questo è l'errore classico di chi comincia. La regola pratica: se il pattern trova troppo, prova a renderlo pigro o a escludere il carattere di chiusura, per esempio <code>&lt;[^&gt;]+&gt;</code>.</p>
        <p>Un avviso onesto: le regex sono ottime per estrarre e controllare formati semplici, pessime per analizzare linguaggi nidificati come HTML. E un pattern complicato è difficile da rileggere dopo un mese: scrivilo a pezzi e provalo a ogni pezzo.</p>

        <h2>3. Cron: dire quando far partire qualcosa</h2>
        <p>Cron è il programma che esegue comandi a orari prestabiliti. Un'espressione ha cinque campi: minuto, ora, giorno del mese, mese, giorno della settimana. Lo strumento "Spiegatore di cron" la traduce in parole e mostra le prossime esecuzioni, il che ti salva da molti errori.</p>
<pre>30 3 * * *        ogni giorno alle 03:30
*/15 9-17 * * 1-5 ogni 15 minuti, dalle 9 alle 17, dal lunedì al venerdì
0 8 1 * *         alle 08:00 del primo giorno di ogni mese</pre>
        <p>Leggiamo la seconda: <code>*/15</code> nel campo dei minuti significa "ogni 15" (minuti 0, 15, 30, 45); <code>9-17</code> è l'intervallo di ore; <code>1-5</code> sono lunedì-venerdì. Un dettaglio che sorprende: l'ora 17 compare intera, quindi l'ultima esecuzione è alle 17:45, non alle 17:00. Se volevi fermarti alle 17:00, scrivi ore <code>9-16</code> e aggiungi un'altra riga solo per <code>0 17</code>.</p>
        <p>L'errore più subdolo: nel cron classico, se imposti sia il giorno del mese sia il giorno della settimana, il comando parte quando <em>uno dei due</em> è vero, non quando lo sono tutti e due. <code>0 0 13 * 5</code> parte ogni 13 del mese <em>e</em> ogni venerdì, non solo i venerdì 13. Controlla sempre le prossime date nello strumento. Ricorda anche che l'ora è quella del server, e che un lavoro che parte con cron ha un ambiente molto più povero del tuo terminale: usa percorsi completi.</p>

        <h2>4. Subnetting: ragionare con i blocchi</h2>
        <p>Per il subnetting non c'è uno strumento a pagina, ma il gioco <strong>Subnetting rush</strong>, un quiz a tempo di 90 secondi con tre livelli. Dopo ogni risposta mostra i passaggi, anche in binario. Prima di giocarci conviene capire il metodo dei blocchi.</p>
        <p><strong>Esempio 1: l'indirizzo 192.168.1.130/26.</strong> Il prefisso /26 significa 26 bit di rete e quindi 6 bit di host: 2<sup>6</sup> = 64 indirizzi per blocco. La maschera è 255.255.255.192. Guarda l'ultimo ottetto (l'unico in cui la maschera non è 0 né 255): i blocchi iniziano a 0, 64, 128, 192. Il 130 cade nel blocco che inizia a 128, quindi la rete è <code>192.168.1.128</code>. Il broadcast è l'ultimo indirizzo del blocco, <code>192.168.1.191</code>. Gli host utilizzabili vanno da <code>.129</code> a <code>.190</code>: sono 64 − 2 = 62, perché si tolgono l'indirizzo di rete e quello di broadcast.</p>
        <p><strong>Esempio 2: stessa subnet?</strong> 10.0.0.77 e 10.0.0.200 con maschera 255.255.255.128 (/25). I blocchi da 128 iniziano a 0 e a 128. Il 77 sta nel primo, il 200 nel secondo: sono in subnet diverse e per parlarsi serve un router.</p>
        <p><strong>Esempio 3: VLSM.</strong> Devi dividere 192.168.10.0/24 in tre reti da 100, 50 e 20 host. Si parte dalla più grande: per 100 host servono 7 bit (126 utilizzabili), quindi /25. Poi 50 host: 6 bit (62), quindi /26. Poi 20 host: 5 bit (30), quindi /27. Le assegni in fila senza sovrapposizioni:</p>
<pre>192.168.10.0/25     host .1   - .126   (100 host)
192.168.10.128/26   host .129 - .190   (50 host)
192.168.10.192/27   host .193 - .222   (20 host)</pre>
        <p>Restano liberi gli indirizzi da .224 in poi, utili per crescere. Partire dalla rete più grande è la regola d'oro: così i blocchi restano allineati.</p>
        <p>Per allenarti, le potenze di due fino a 256 vanno imparate a memoria, e dopo ogni errore vale la pena leggere i passaggi che il gioco mostra.</p>

        <h2>Un consiglio finale</h2>
        <p>Questi strumenti non sostituiscono la comprensione: ti fanno controllare più in fretta quello che hai già capito. Prima prova a risolvere a mano, poi verifica. Li trovi nella pagina <a href="strumenti.php">Strumenti</a>; il gioco è tra i <a href="giochi.php">giochi</a>.</p>
H;
$en = <<<'H'
        <p class="lead">The Tools page collects utilities that I use myself when I study or work with computers. Here I take four of them, JWT, regular expressions, cron and subnetting, and try them with real examples you can repeat step by step.</p>

        <h2>1. JWT: reading a token without trusting it</h2>
        <p>A JSON Web Token is a string made of three parts separated by dots: <code>header.payload.signature</code>. The first two are JSON encoded in URL-safe Base64 (it is not encryption: anyone can read it), the third is a signature computed with a secret key. A server uses it to say "this user was authenticated" without having to remember anything. The JWT decoder tool shows header and payload in readable form, translates the dates and can check an HMAC signature. Everything happens in your browser, nothing is sent.</p>
        <p>Try this example token (I made it myself with the secret <code>segreto-di-prova</code>):</p>
<pre>eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0IiwibmFtZSI6IkFkYSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxNzAwMDAzNjAwfQ.EYaJZjBGmNUm0FIbEn86nFu-QioGeTAhI6ZGlwePguY</pre>
        <p>Paste it into the tool. The header says <code>{"alg":"HS256","typ":"JWT"}</code>: an HMAC algorithm with SHA-256. The payload contains <code>sub</code> (the subject, here "1234"), <code>name</code> and two Unix dates: <code>iat</code> 1700000000 (issued on 14 November 2023 at 22:13:20 UTC) and <code>exp</code> 1700003600, exactly one hour later. After that hour a correct server must reject the token.</p>
        <p>The most important lesson: <strong>decoding is not verifying</strong>. Anyone can build a token with any payload they like. It is the signature that tells whether the content was altered, and only someone who knows the secret can check it. Try typing the example secret in the verification field: the signature comes out valid. Then change one letter of the payload and try again: it will no longer be. In application code, never trust a JWT without checking the signature, the expiry and the expected algorithm.</p>

        <h2>2. Regular expressions: finding a pattern</h2>
        <p>A regex describes the shape of a text. The tool uses JavaScript syntax, shows in real time what it matches, the captured groups, a preview of the replacement and an explanation of each part of the pattern.</p>
        <p><strong>Example 1: reordering dates.</strong> I have the text <code>Scadenza 24/12/2026 e 06/01/2027</code> and I want the dates in ISO format. The pattern is:</p>
<pre>(\d{2})/(\d{2})/(\d{4})</pre>
        <p><code>\d{2}</code> means "exactly two digits", and the parentheses create three groups: day, month, year. In the replace field you write <code>$3-$2-$1</code> and the preview shows <code>Scadenza 2026-12-24 e 2027-01-06</code>. Groups are numbered in the order their parentheses open.</p>
        <p><strong>Example 2: greedy against lazy.</strong> On the text <code>&lt;b&gt;ciao&lt;/b&gt; e &lt;i&gt;x&lt;/i&gt;</code>, the pattern <code>&lt;.+&gt;</code> finds one single huge block, from the first <code>&lt;</code> to the last <code>&gt;</code>, because <code>+</code> is "greedy" and takes as many characters as it can. With <code>&lt;.+?&gt;</code> the question mark makes it "lazy": it stops at the first closing and finds four separate pieces (<code>&lt;b&gt;</code>, <code>&lt;/b&gt;</code>, <code>&lt;i&gt;</code>, <code>&lt;/i&gt;</code>). This is the classic beginner mistake. The practical rule: if the pattern matches too much, try making it lazy or excluding the closing character, for example <code>&lt;[^&gt;]+&gt;</code>.</p>
        <p>An honest warning: regexes are excellent for extracting and checking simple formats, and terrible for parsing nested languages like HTML. And a complicated pattern is hard to reread after a month: write it in pieces and test at every piece.</p>

        <h2>3. Cron: saying when to run something</h2>
        <p>Cron is the program that runs commands at set times. An expression has five fields: minute, hour, day of the month, month, day of the week. The "Cron explainer" tool translates it into words and shows the next runs, which saves you from many mistakes.</p>
<pre>30 3 * * *        every day at 03:30
*/15 9-17 * * 1-5 every 15 minutes, from 9 to 17, Monday to Friday
0 8 1 * *         at 08:00 on the first day of every month</pre>
        <p>Let us read the second one: <code>*/15</code> in the minute field means "every 15" (minutes 0, 15, 30, 45); <code>9-17</code> is the range of hours; <code>1-5</code> is Monday to Friday. A detail that surprises people: hour 17 is included in full, so the last run is at 17:45, not at 17:00. If you wanted to stop at 17:00, write the hours as <code>9-16</code> and add another line only for <code>0 17</code>.</p>
        <p>The sneakiest mistake: in classic cron, if you set both the day of the month and the day of the week, the command runs when <em>either</em> is true, not when both are. <code>0 0 13 * 5</code> runs on the 13th of every month <em>and</em> on every Friday, not only on Friday the 13th. Always check the next dates in the tool. Remember too that the time is the server's, and that a job started by cron has a much poorer environment than your terminal: use full paths.</p>

        <h2>4. Subnetting: thinking in blocks</h2>
        <p>For subnetting there is no tool page, but the game <strong>Subnetting rush</strong>, a timed 90-second quiz with three levels. After each answer it shows the working, in binary too. Before playing it helps to understand the block method.</p>
        <p><strong>Example 1: the address 192.168.1.130/26.</strong> The /26 prefix means 26 network bits and so 6 host bits: 2<sup>6</sup> = 64 addresses per block. The mask is 255.255.255.192. Look at the last octet (the only one where the mask is neither 0 nor 255): blocks start at 0, 64, 128, 192. 130 falls in the block that starts at 128, so the network is <code>192.168.1.128</code>. The broadcast is the last address of the block, <code>192.168.1.191</code>. The usable hosts go from <code>.129</code> to <code>.190</code>: that is 64 − 2 = 62, because you remove the network and the broadcast addresses.</p>
        <p><strong>Example 2: same subnet?</strong> 10.0.0.77 and 10.0.0.200 with mask 255.255.255.128 (/25). The blocks of 128 start at 0 and at 128. 77 is in the first, 200 in the second: they are in different subnets and need a router to talk.</p>
        <p><strong>Example 3: VLSM.</strong> You must split 192.168.10.0/24 into three networks of 100, 50 and 20 hosts. Start from the biggest: 100 hosts need 7 bits (126 usable), so /25. Then 50 hosts: 6 bits (62), so /26. Then 20 hosts: 5 bits (30), so /27. You assign them in a row with no overlap:</p>
<pre>192.168.10.0/25     hosts .1   - .126   (100 hosts)
192.168.10.128/26   hosts .129 - .190   (50 hosts)
192.168.10.192/27   hosts .193 - .222   (20 hosts)</pre>
        <p>The addresses from .224 on stay free, useful for growth. Starting from the biggest network is the golden rule: that way the blocks stay aligned.</p>
        <p>To train, learn the powers of two up to 256 by heart, and after every mistake it is worth reading the working the game shows.</p>

        <h2>A final tip</h2>
        <p>These tools do not replace understanding: they let you check faster what you already grasp. First try to solve by hand, then verify. You can find them on the <a href="strumenti.php">Tools</a> page; the game is among the <a href="giochi.php">games</a>.</p>
H;
return [
    'date' => '2026-12-16',
    'title' => ['it' => 'Strumenti per sviluppatori: JWT, regex, cron e subnetting con esempi', 'en' => 'Developer tools: JWT, regex, cron and subnetting with worked examples'],
    'desc' => ['it' => 'Quattro strumenti del sito provati con esempi numerici che puoi ripetere: un token JWT, una regex avida e una pigra, tre righe di cron e un VLSM.',
               'en' => 'Four of the site\'s tools tried with numeric examples you can repeat: a JWT, a greedy and a lazy regex, three cron lines and a VLSM.'],
    'body' => ['it' => $it, 'en' => $en],
];
