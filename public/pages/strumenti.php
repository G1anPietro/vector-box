<?php
// public/pages/strumenti.php — a page of small tools. Each tool lives in js/strumenti/<name>.js (and css/strumenti/<name>.css) and draws itself
// inside #tool-<name>; the page only gives the card, the title and the one-line help. To add a tool: one entry in $TOOLS, one js file, one css file.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';

// group => [name, look: the colour of its icons, from css/giochi.css]
$GROUPS = [
    'day' => [tt('Every day', 'Tutti i giorni'), 'notes'],
    'sch' => [tt('For school', 'Per la scuola'), 'notes'],
    'fun' => [tt('Just curious', 'Curiosità'), 'games'],
    'dev' => [tt('For programmers', 'Per chi programma'), 'wiki'],
    'srv' => [tt('For servers', 'Per chi gestisce server'), 'toolbox'],
];
// id => [name, one short line, group, icon]; the order is the one of the page
$TOOLS = [
    'password' => [tt('Password generator', 'Generatore di password'), tt('Random passwords and passphrases that are hard to guess.', 'Password e frasi segrete casuali, difficili da indovinare.'), 'day', '<path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v2"/>'],
    'media' => [tt('Grade average', 'Media dei voti'), tt('Your average, and the grade you need in the next tests.', 'La tua media e il voto che ti serve nelle prossime verifiche.'), 'sch', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
    'timer' => [tt('Study timer', 'Timer per studiare'), tt('Study and breaks in turn, with a sound when the time is up.', 'Studio e pause a turno, con un suono quando il tempo finisce.'), 'sch', '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'],
    'conta' => [tt('Text counter', 'Conta parole'), tt('Words, characters and how long it takes to read or say a text.', 'Parole, caratteri e quanto ci vuole a leggere o dire un testo.'), 'sch', '<path d="M4 5h16M4 10h16M4 15h9M16 18l2 2 4-5"/>'],
    'verita' => [tt('Truth tables', 'Tabelle di verità'), tt('Write a logic expression and get its whole table.', 'Scrivi un\'espressione logica e ottieni tutta la sua tabella.'), 'sch', '<path d="M4 4h16v16H4zM4 9h16M12 4v16"/>'],
    'equazioni' => [tt('Equations with their steps', 'Equazioni con i passaggi'), tt('First and second degree, solved as at school.', 'Di primo e secondo grado, risolte come a scuola.'), 'sch', '<path d="M4 7h7M4 7l7 7M11 7l-7 7M15 9h6M15 13h6"/>'],
    'integrali' => [tt('Integrals step by step', 'Integrali passo passo'), tt('Write or scan an integral and read every step; lessons from zero.', 'Scrivi o scansiona un integrale e leggi ogni passaggio; lezioni da zero.'), 'sch', '<path d="M16 5c-.5-1.3-3-1.3-3.5 1.5L11 17.5C10.5 20.3 8 20.3 7.5 19"/>'],
    'immagini' => [tt('Lighter pictures', 'Immagini più leggere'), tt('Smaller photos in WebP, JPEG or PNG, without the hidden data.', 'Foto più piccole in WebP, JPEG o PNG, senza i dati nascosti.'), 'day', '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01"/>'],
    'metadati' => [tt('Hidden data of files', 'Dati nascosti dei file'), tt('See, remove or change what photos, documents and videos say about you.', 'Vedi, togli o cambia quello che foto, documenti e video dicono di te.'), 'day', '<path d="M6 3h8l4 4v5M6 3v18h6M14 3v4h4"/><circle cx="17" cy="17" r="3"/><path d="M19.2 19.2 22 22"/>'],
    'pdf' => [tt('Join and split PDFs', 'Unire e dividere PDF'), tt('Join PDFs and pictures, take out pages, turn them.', 'Unisci PDF e immagini, prendi solo alcune pagine, ruotale.'), 'day', '<path d="M8 3h7l4 4v10H8zM15 3v4h4"/><path d="M8 7H5v14h10v-4"/>'],
    'testo' => [tt('Tidy up a text', 'Sistemare un testo'), tt('Sort lines, remove duplicates, join broken lines, change capitals.', 'Ordina le righe, togli i doppioni, unisci le righe spezzate, cambia le maiuscole.'), 'day', '<path d="M4 6h16M4 11h10M4 16h7M15 17l2.5 2.5L22 15"/>'],
    'percentuali' => [tt('Percentages, discounts and VAT', 'Percentuali, sconti e IVA'), tt('Fill in a sentence and read the result.', 'Completa una frase e leggi il risultato.'), 'day', '<path d="M19 5 5 19"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>'],
    'qr' => [tt('QR code generator', 'Generatore di codici QR'), tt('A link, a text or your Wi-Fi as a code to save or print.', 'Un link, un testo o il Wi-Fi in un codice da salvare o stampare.'), 'day', '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v2M14 20h2M20 20h.01"/>'],
    'unita' => [tt('Unit converter', 'Convertitore di unità'), tt('Length, weight, temperature, speed, data size and more.', 'Lunghezza, peso, temperatura, velocità, dimensione dei dati e altro.'), 'day', '<path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4"/>'],
    'tempo' => [tt('Dates and timestamps', 'Date e timestamp'), tt('Days between two dates, time zones and Unix timestamps.', 'Giorni tra due date, fusi orari e timestamp Unix.'), 'day', '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01"/>'],
    'colori' => [tt('Colour converter', 'Convertitore di colori'), tt('HEX, RGB and HSL, a picker and the contrast between two colours.', 'HEX, RGB e HSL, un selettore e il contrasto tra due colori.'), 'day', '<path d="M12 3c4 5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2-6 6-11zM12 17a3 3 0 0 0 3-3"/>'],
    'biglietto' => [tt('Business card maker', 'Biglietto da visita'), tt('With a QR code on the back, to print or save as an image.', 'Con un codice QR sul retro, da stampare o salvare come immagine.'), 'day', '<path d="M3 6h18v12H3zM13 10h5M13 14h3"/><circle cx="8" cy="12" r="2"/>'],
    'segreto' => [tt('Self-destructing secret', 'Segreto che si autodistrugge'), tt('Send a password with a link that opens only once.', 'Manda una password con un link che si apre una volta sola.'), 'day', '<circle cx="11" cy="14" r="6"/><path d="M15 10l3-3M18 7c0-2 2-1 2-4"/>'],
    'crack' => [tt('How long to crack it?', 'Quanto ci mettono a romperla?'), tt('Type a password and see how long it lasts, and why.', 'Scrivi una password e guarda quanto resiste, e perché.'), 'fun', '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>'],
    'battitura' => [tt('I know you by how you type', 'Ti riconosco da come scrivi'), tt('The page learns your typing rhythm, then tells whether it is you.', 'La pagina impara il tuo ritmo sulla tastiera e poi dice se sei tu.'), 'fun', '<path d="M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8"/>'],
    'viaggio' => [tt('Your packet\'s journey', 'Il viaggio del tuo pacchetto'), tt('From you to our server in Italy, step by step, in real time.', 'Da te al nostro server in Italia, un passo alla volta, con i tempi veri.'), 'fun', '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>'],
    'json' => [tt('JSON formatter', 'Formattatore JSON'), tt('Check, tidy up or minify JSON, with the exact place of an error.', 'Controlla, formatta o comprimi il JSON, con il punto esatto dell\'errore.'), 'dev', '<path d="M9 4H8a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1M15 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1"/>'],
    'regex' => [tt('Regex tester', 'Prova delle espressioni regolari'), tt('Try an expression on your text and see the matches and the groups.', 'Prova un\'espressione sul tuo testo e guarda i risultati e i gruppi.'), 'dev', '<path d="M15 4v10M10.7 6.5l8.6 5M19.3 6.5l-8.6 5M6 19h.01"/>'],
    'diff' => [tt('Text compare', 'Confronto di testi'), tt('Paste two texts and see what changed, word by word.', 'Incolla due testi e vedi cosa è cambiato, parola per parola.'), 'dev', '<path d="M4 4h7v16H4zM15 4h5v16h-5M7 9h1M7 13h1M17 9h.01M17 13h.01"/>'],
    'encoder' => [tt('Encoder and converter', 'Codifica e conversione'), tt('Base64, URL, hexadecimal, SHA-256, Morse, binary and more.', 'Base64, URL, esadecimale, SHA-256, Morse, binario e altro.'), 'dev', '<path d="M4 8h15l-4-4M20 16H5l4 4"/>'],
    'basi' => [tt('Number bases', 'Basi numeriche'), tt('Binary, octal, decimal and hexadecimal, with the bits.', 'Binario, ottale, decimale ed esadecimale, con i bit.'), 'dev', '<path d="M4 6l2-1v14M12 5h6v14h-6z"/>'],
    'jwt' => [tt('JWT decoder', 'Decodifica JWT'), tt('What a JSON Web Token says and when it expires.', 'Cosa dice un JSON Web Token e quando scade.'), 'dev', '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M15 8l3 3"/>'],
    'cron' => [tt('Cron explainer', 'Spiegatore di cron'), tt('A cron expression in plain words, with the next runs.', 'Un\'espressione cron in parole semplici, con le prossime esecuzioni.'), 'srv', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    'nginx' => [tt('Nginx config generator', 'Generatore di configurazioni Nginx'), tt('Pick the options and get a ready file.', 'Scegli le opzioni e ottieni il file pronto.'), 'srv', '<path d="M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01M12 7h4M12 17h4"/>'],
    'dominio' => [tt('Domain check', 'Controllo di dominio'), tt('DNS, certificate and security headers of a public site.', 'DNS, certificato e header di sicurezza di un sito pubblico.'), 'srv', '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5"/>'],
    'permessi' => [tt('File permissions (chmod)', 'Permessi dei file (chmod)'), tt('Tick who can do what and get the number and the command.', 'Spunta chi può fare cosa e ottieni il numero e il comando.'), 'srv', '<path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0M12 15v2"/>'],
    'mailheader' => [tt('E-mail header analyser', 'Analisi delle intestazioni e-mail'), tt('The path of a message and whether it is genuine (SPF, DKIM, DMARC).', 'Il percorso di un messaggio e se è autentico (SPF, DKIM, DMARC).'), 'srv', '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>'],
    'comandi' => [tt('Linux commands by problem', 'Comandi Linux per problema'), tt('Search by what is wrong ("the disk is full"), not by name.', 'Cerca per problema ("il disco è pieno"), non per nome.'), 'srv', '<path d="M3 4h18v16H3zM7 9l3 3-3 3M13 15h4"/>'],
    'reti' => [tt('Subnet calculator', 'Calcolatore di sottoreti'), tt('Network, broadcast, hosts and mask of an IPv4 address, and smaller networks.', 'Rete, broadcast, host e maschera di un indirizzo IPv4, e reti più piccole.'), 'srv', '<path d="M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4"/>'],
    'impronta' => [tt('Fingerprint of a file', 'Impronta di un file'), tt('SHA-256 of a file, to check that a download is whole.', 'SHA-256 di un file, per controllare che un download sia integro.'), 'srv', '<path d="M6 11a6 6 0 0 1 12 0v3M9 20c-1-2-1-5-1-9a4 4 0 0 1 8 0v4c0 2-.5 4-1 5M12 11v5c0 2-.3 3.5-1 5"/>'],
];
// tools with a page of their own, first in "Every day": [name, line, icon, search words]; the page is <id>.html (.php for manda and tessere)
$PAGES = [
    'spese' => [tt('Split the costs', 'Dividi le spese'), tt('Who owes how much to whom, after a dinner or a trip.', 'Chi deve quanto a chi, dopo una cena o un viaggio.'), '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h4"/>', 'conto dividere soldi debiti viaggio cena coinquilini tricount splitwise bill money debts trip dinner flatmates'],
    'manda' => [tt('Send to another device of yours', 'Manda a un altro tuo dispositivo'), tt('Files of any size from the phone to the computer and back, without a cable.', 'File di qualsiasi grandezza dal telefono al computer e viceversa, senza cavo.'), '<path d="M15 7l5 5-5 5M20 12h-9a7 7 0 0 0-7 7"/>', 'send transfer share file airdrop wifi trasferire inviare condividere telefono computer foto'],
    'tessere' => [tt('My cards', 'Tessere'), tt('The loyalty cards of the shops on your phone, ready for the till.', 'Le carte fedeltà dei negozi sul telefono, pronte per la cassa.'), '<path d="M3 6h18v13H3zM7 10v5M10 10v5M12.5 10v5M15 10v5M17.5 10v5"/>', 'fedeltà fidelity loyalty punti spesa supermercato negozio codice a barre barcode ean qr cassa points shop supermarket wallet stocard'],
    'telecomando' => [tt('Phones as Wii Remotes', 'Telefoni come telecomandi Wii'), tt('Play Wii games in Dolphin with your friends’ phones as controllers.', 'Gioca ai giochi Wii in Dolphin con i telefoni degli amici come controller.'), '<path d="M8 2h8v20H8zM12 5v4M10 7h4M10 13h4M11 18h2"/>', 'wii remote wiimote dolphin controller gamepad joystick telecomando emulatore emulator party tv amici friends'],
    'posizione' => [tt('Change the GPS position', 'Cambiare la posizione GPS'), tt('A made-up place or a whole route for the apps of your Android phone.', 'Un posto inventato o un percorso intero per le app del tuo telefono Android.'), '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><path d="M9.5 9.5 11.3 11.3 14.8 7.8"/>', 'gps finto posizione falsa fake location mock joystick percorso simulare gpx spoof android app'],
    'quando' => [tt('When do we meet?', 'Quando ci vediamo?'), tt('Everybody taps when they can, the page finds the best day.', 'Ognuno tocca quando può, la pagina trova il giorno migliore.'), '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>', 'data giorno appuntamento sondaggio calendario riunione doodle date day poll calendar meeting schedule'],
    'pronostici' => [tt('Predictions', 'Pronostici'), tt('Everybody picks before the match, the page counts the points after.', 'Ognuno sceglie prima della partita, la pagina conta i punti dopo.'), '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7zM6 6l3 3M9 6l-3 3M15 15l3 3M18 15l-3 3"/>', 'schedina totocalcio sanremo partita scommessa indovinare classifica amici match bet guess football eurovision ranking friends'],
];
// extra search words (both languages), only used by the search box
$KW = [
    'media' => 'voti scuola pagella verifica interrogazione grades school marks average gpa',
    'timer' => 'pomodoro studio studiare pausa cronometro sveglia study focus countdown',
    'conta' => 'contaparole caratteri lettere tema saggio word count characters essay reading time',
    'verita' => 'logica booleana algebra di boole and or not xor nand porte logiche logic gates boolean',
    'immagini' => 'foto comprimi ridimensiona converti webp jpg png exif gps compress resize convert photo image',
    'impronta' => 'hash checksum sha256 sha1 sha512 impronta verifica integrità download iso file fingerprint verify integrity',
    'reti' => 'subnet sottorete sottoreti ipv4 ip cidr maschera netmask wildcard broadcast subnetting rete host cisco network calculator',
    'equazioni' => 'equazione secondo grado primo grado matematica delta discriminante radici formula algebra compiti equation quadratic linear math solve steps',
    'integrali' => 'integrale integrali primitiva antiderivata analisi matematica foto scansiona photomath area sostituzione per parti fratti semplici derivata integral antiderivative calculus scan photo substitution by parts steps lessons',
    'percentuali' => 'percentuale percento sconto saldi iva aumento calo prezzo calcolo percentage percent discount sale vat tax increase decrease',
    'testo' => 'testo righe ordina alfabetico doppioni duplicati maiuscole minuscole spazi pulire lista elenco copia da pdf text lines sort unique duplicates case uppercase lowercase clean',
    'pdf' => 'pdf unire unisci dividere dividi separare estrarre pagine ruotare foto in pdf immagini scansione merge split join extract rotate pages jpg to pdf',
    'metadati' => 'metadati metadata exif gps luogo posizione foto autore anonimo privacy rimuovi togli modifica word pdf docx video mp3 id3 heic xmp remove edit strip author location',
    'permessi' => 'chmod linux unix rwx 755 644 ottale file permissions',
    'encoder' => 'base64 url hex sha256 hash rot13 cesare caesar morse binario binary ascii banner encode decode decodifica',
    'cron' => 'crontab pianificazione schedule orario ripetere',
    'nginx' => 'server web config reverse proxy',
    'dominio' => 'dns certificato certificate ssl tls https sito site whois',
    'comandi' => 'terminale terminal shell bash',
    'password' => 'generatore passphrase pin sicurezza random casuale generator strength',
    'segreto' => 'segreto secret autodistruzione self-destruct burn one-time una volta link condividi share password nota note cifrato encrypted',
    'crack' => 'password robustezza strength forza entropia entropy bit attacco attack brute force forza bruta dizionario dictionary zxcvbn hash bcrypt quantistico quantum universo universe tempo time crack',
    'jwt' => 'token json web token bearer header payload hs256 firma signature decode',
    'qr' => 'qrcode codice qr wifi vcard barcode stampa print',
    'battitura' => 'keystroke dynamics biometria biometrics tastiera keyboard typing digitazione ritmo rhythm riconoscimento identity privacy',
    'json' => 'yaml formatta format minify valida validate beautify indent',
    'diff' => 'confronta confronto differenze differences compare testi texts versioni cosa è cambiato',
    'regex' => 'regexp espressioni regolari regular expression pattern match gruppi groups',
    'basi' => 'binario ottale decimale esadecimale hex binary octal bit ieee 754 float bitwise complemento a due',
    'tempo' => 'data date time orologio clock fuso orario timezone time zone unix epoch calendario settimana giorni days',
    'colori' => 'colore color colour hex rgb hsl oklch contrasto contrast palette accessibilità daltonismo',
    'unita' => 'unità misure conversione km miglia mi celsius fahrenheit kg libbre temperature convert metrico imperial',
    'viaggio' => 'pacchetto packet viaggio journey percorso path ping latenza latency ttfb dns tls cloudflare rete network traceroute http3 quic',
    'biglietto' => 'business card biglietto visita contatti contacts stampa print qr vcard cyberpunk neon a4',
    'mailheader' => 'email mail posta intestazioni headers spf dkim dmarc spam received percorso',
];
// id => [what it does (2-3 sentences), a usage example]: shown under the tool, on its page (?tool=<id>).
// Only "dominio" talks to the server (api/domain_check.php): the others never send what you type.
$LOCAL = tt('It runs in your browser: what you type is not sent to the server.', 'Funziona nel browser: quello che scrivi non viene inviato al server.');
$INFO = [
    'integrali' => [tt('Write an integral, or take a photo of the exercise, and read the solution one step at a time: which rule is used, why, and what comes out. With limits you also get the value and the graph of the area. The lessons start from zero and end with choosing the method, with exercises that tell you what went wrong. The calculations happen on your device; a photo, only if you turn it on, is read by Google Gemini.', 'Scrivi un integrale, o fotografa l\'esercizio, e leggi la soluzione un passaggio alla volta: quale regola si usa, perché e cosa viene fuori. Con gli estremi hai anche il valore e il grafico dell\'area. Le lezioni partono da zero e arrivano alla scelta del metodo, con esercizi che ti dicono cosa hai sbagliato. I calcoli li fa il tuo dispositivo; la foto, solo se la attivi, la legge Google Gemini.'),
        tt('Example: x·eˣ is done by parts and gives x·eˣ − eˣ + c.', 'Esempio: x·eˣ si fa per parti e dà x·eˣ − eˣ + c.')],
    'impronta' => [tt('Choose a file to get its SHA-256, SHA-1 or SHA-512 fingerprint, and paste the one of the website to see whether they are the same. The file never leaves your device.', 'Scegli un file per avere la sua impronta SHA-256, SHA-1 o SHA-512, e incolla quella del sito per vedere se sono uguali. Il file non lascia mai il tuo dispositivo.'),
        tt('Example: check the image of a Linux system before you write it to a USB stick.', 'Esempio: controlla l\'immagine di un sistema Linux prima di scriverla su una chiavetta.')],
    'reti' => [tt('Write an IPv4 address with its prefix or its mask and read the network, the broadcast, the first and the last host, how many hosts fit and the wildcard, with the bits in view. Then cut the network into smaller ones.', 'Scrivi un indirizzo IPv4 con il prefisso o la maschera e leggi rete, broadcast, primo e ultimo host, quanti host ci stanno e la wildcard, con i bit in vista. Poi dividi la rete in altre più piccole.') . ' ' . $LOCAL,
        tt('Example: 192.168.1.0/24 cut into /26 gives four networks of 62 hosts.', 'Esempio: 192.168.1.0/24 divisa in /26 dà quattro reti da 62 host.')],
    'equazioni' => [tt('Write a first or second degree equation and see how it is solved: standard form, discriminant, formula and solutions, with exact fractions and square roots. When there is no real solution it shows the complex ones.', 'Scrivi un\'equazione di primo o secondo grado e guarda come si risolve: forma normale, discriminante, formula e soluzioni, con frazioni e radici esatte. Quando non ci sono soluzioni reali mostra quelle complesse.') . ' ' . $LOCAL,
        tt('Example: 2x² − 3x + 1 = 0 has the solutions 1/2 and 1.', 'Esempio: 2x² − 3x + 1 = 0 ha come soluzioni 1/2 e 1.')],
    'percentuali' => [tt('The percentage calculations of every day, each written as a sentence: a part of a number, an increase or a decrease, a discount, the price before the discount, VAT to add or to remove.', 'I calcoli con le percentuali di tutti i giorni, ognuno scritto come una frase: una parte di un numero, un aumento o un calo, uno sconto, il prezzo prima dello sconto, l\'IVA da aggiungere o da togliere.') . ' ' . $LOCAL,
        tt('Example: 59.90 with 30% off costs 41.93.', 'Esempio: 59,90 con lo sconto del 30% costa 41,93.')],
    'testo' => [tt('Paste a text or a list and fix it with one tap: alphabetical order, no duplicates, no extra spaces or empty lines, broken lines of a PDF joined, capitals and small letters. Every step can be undone.', 'Incolla un testo o un elenco e sistemalo con un tocco: ordine alfabetico, niente doppioni, niente spazi in più o righe vuote, righe spezzate di un PDF unite, maiuscole e minuscole. Ogni passo si può annullare.') . ' ' . $LOCAL,
        tt('Example: paste a list of names and get it in order without repeats.', 'Esempio: incolla un elenco di nomi e lo hai in ordine e senza ripetizioni.')],
    'pdf' => [tt('Put several PDFs and pictures into one PDF, in the order you choose. For each file you can pick only some pages, put them in another order or turn them; or get one file for each page. The files never leave your device.', 'Metti più PDF e immagini in un PDF solo, nell\'ordine che vuoi. Di ogni file puoi prendere solo alcune pagine, cambiarne l\'ordine o ruotarle; oppure avere un file per ogni pagina. I file non lasciano mai il tuo dispositivo.'),
        tt('Example: the photos of four pages of homework become one PDF to hand in.', 'Esempio: le foto di quattro pagine di compiti diventano un PDF solo da consegnare.')],
    'metadati' => [tt('Choose photos, PDFs, Word, Excel, PowerPoint or LibreOffice files, videos or songs and read the data hidden inside: where and when a photo was taken, the phone, the author of a document, who made its corrections. Remove everything, or write your own values. The pictures, sound and pages are not compressed again, so the quality stays the same. The files never leave your device.', 'Scegli foto, PDF, file Word, Excel, PowerPoint o LibreOffice, video o canzoni e leggi i dati nascosti dentro: dove e quando è stata scattata una foto, il telefono, l\'autore di un documento, chi ha fatto le correzioni. Togli tutto, oppure scrivi i valori che vuoi. Immagini, suono e pagine non vengono compressi di nuovo, quindi la qualità resta uguale. I file non lasciano mai il tuo dispositivo.'),
        tt('Example: before you sell something online, remove from its photos the coordinates of your home.', 'Esempio: prima di vendere qualcosa online, togli dalle foto le coordinate di casa tua.')],
    'media' => [tt('Write your grades to get the average, also when some of them count less than others, and see which grade you need in the next tests to reach the average you want. The grades stay in this browser, so you find them again next time.', 'Scrivi i tuoi voti per avere la media, anche quando alcuni contano meno di altri, e guarda che voto ti serve nelle prossime verifiche per arrivare alla media che vuoi. I voti restano in questo browser, così la prossima volta li ritrovi.') . ' ' . $LOCAL,
        tt('Example: with 5, 6 and 6½ you need a 6½ in the next test to reach 6.', 'Esempio: con 5, 6 e 6½ ti serve un 6½ nella prossima verifica per arrivare al 6.')],
    'timer' => [tt('A timer that alternates study and breaks, the "pomodoro" way: 25 minutes of study and 5 of rest, with a longer break every four rounds. You can change the minutes; a sound tells you when to stop and when to start again.', 'Un timer che alterna studio e pause, col metodo del «pomodoro»: 25 minuti di studio e 5 di riposo, con una pausa più lunga ogni quattro giri. I minuti si possono cambiare; un suono ti dice quando fermarti e quando riprendere.'),
        tt('Example: four rounds are about two hours of real study, breaks included.', 'Esempio: quattro giri sono circa due ore di studio vero, pause comprese.')],
    'conta' => [tt('Paste an essay to know how many words, characters, sentences and paragraphs it has, how long it takes to read it or say it aloud, and which words you repeat too often. With a word limit a bar shows how much room is left.', 'Incolla un tema per sapere quante parole, caratteri, frasi e paragrafi ha, quanto ci vuole a leggerlo o a dirlo a voce e quali parole ripeti troppo. Con un limite di parole una barra mostra quanto spazio resta.') . ' ' . $LOCAL,
        tt('Example: a five-minute talk is about 650 words.', 'Esempio: un\'esposizione di cinque minuti è di circa 650 parole.')],
    'verita' => [tt('Write a logic expression with AND, OR, NOT, XOR, implication and equivalence, and get its truth table with up to six variables. It also says whether it is always true or always false, and writes the two canonical forms (sum of products and product of sums).', 'Scrivi un\'espressione logica con AND, OR, NOT, XOR, implicazione ed equivalenza e ottieni la tabella di verità, fino a sei variabili. Dice anche se è sempre vera o sempre falsa e scrive le due forme canoniche (somma di prodotti e prodotto di somme).') . ' ' . $LOCAL,
        tt('Example: "!(A & B) <-> (!A | !B)" is always true: it is one of De Morgan\'s laws.', 'Esempio: "!(A & B) <-> (!A | !B)" è sempre vera: è una delle leggi di De Morgan.')],
    'immagini' => [tt('Choose one or more pictures to make them smaller and lighter, or to change their format to WebP, JPEG or PNG. The new files no longer carry the data that phones hide in photos, such as the place where they were taken. The pictures never leave your device.', 'Scegli una o più immagini per renderle più piccole e leggere, o per cambiarne il formato in WebP, JPEG o PNG. I file nuovi non contengono più i dati che i telefoni nascondono nelle foto, come il luogo dello scatto. Le immagini non lasciano mai il tuo dispositivo.'),
        tt('Example: a 4 MB phone photo usually becomes a WebP of about 300 KB at 1920 pixels.', 'Esempio: una foto del telefono da 4 MB di solito diventa un WebP di circa 300 KB a 1920 pixel.')],
    'permessi' => [tt('Tick who can read, write and execute a file and get the number for chmod, the letters shown by ls -l and the command to copy. It works the other way round too: write 755 or rwxr-xr-x to see what it allows. It warns you about risky permissions.', 'Spunta chi può leggere, scrivere ed eseguire un file e ottieni il numero per chmod, le lettere che mostra ls -l e il comando da copiare. Funziona anche al contrario: scrivi 755 o rwxr-xr-x per vedere cosa permette. Ti avvisa sui permessi rischiosi.') . ' ' . $LOCAL,
        tt('Example: 600 is right for a private SSH key: only you can read and write it.', 'Esempio: 600 va bene per una chiave SSH privata: solo tu puoi leggerla e scriverla.')],
    'encoder' => [tt('Encode and decode text in Base64, URL encoding, hexadecimal, ROT13, Caesar, Morse and binary, or compute its SHA-256 hash. It also draws a big ASCII banner from a word.', 'Codifica e decodifica un testo in Base64, URL encoding, esadecimale, ROT13, Cesare, Morse e binario, oppure calcolane l\'hash SHA-256. Disegna anche un grande banner ASCII partendo da una parola.') . ' ' . $LOCAL,
        tt('Example: paste "aGVsbG8=" and decode it from Base64 to get "hello".', 'Esempio: incolla "aGVsbG8=" e decodificalo da Base64 per ottenere "hello".')],
    'password' => [tt('Make random passwords, passphrases of common words or PINs, choosing length and character sets. The randomness comes from the browser\'s crypto API, and you also get an estimate of how hard the result is to guess.', 'Crea password casuali, frasi segrete fatte di parole comuni o PIN, scegliendo lunghezza e tipi di caratteri. La casualità viene dalla API crittografica del browser e ottieni anche una stima di quanto è difficile indovinarle.') . ' ' . $LOCAL,
        tt('Example: ask for a 5-word passphrase to get something like "amber-crisp-otter-lunar-plank".', 'Esempio: chiedi una frase segreta di 5 parole per ottenere qualcosa come "ambra-lince-sasso-pioggia-ruota".')],
    'segreto' => [tt('Write a password or a note and get a link that shows it once, then it is gone. The text is encrypted in your browser and the key travels only in the link, after the #, so the server keeps only scrambled bytes; an optional passphrase adds a second lock. This tool needs the server, which stores the encrypted text until it is read or expires (1 hour to 7 days).', 'Scrivi una password o una nota e ottieni un link che la mostra una volta, poi sparisce. Il testo viene cifrato nel tuo browser e la chiave viaggia solo nel link, dopo il #, quindi il server tiene solo byte rimescolati; una frase di accesso facoltativa aggiunge un secondo lucchetto. Questo strumento usa il server, che conserva il testo cifrato finché non viene letto o scade (da 1 ora a 7 giorni).'),
        tt('Example: send a colleague the Wi-Fi password in chat as a one-time link instead of plain text.', 'Esempio: manda a un collega la password del Wi-Fi in chat come link da aprire una volta, invece che in chiaro.')],
    'crack' => [tt('Type a password to see how an attacker would really guess it: common passwords, dictionary words with letters swapped for symbols, keyboard walks, dates and repeats are found and explained one by one. You get the time it takes online, against a slow or a fast hash and for a nation-state, placed on a cosmic timeline from one second to the evaporation of black holes. It runs in your browser: the password is never sent or saved.', 'Scrivi una password per vedere come la indovinerebbe davvero chi attacca: password comuni, parole del dizionario con lettere cambiate in simboli, sequenze di tasti, date e ripetizioni vengono trovate e spiegate una per una. Ottieni il tempo che serve online, contro un hash lento o veloce e per uno Stato, su una linea del tempo cosmica che va da un secondo all\'evaporazione dei buchi neri. Funziona nel browser: la password non viene mai inviata né salvata.'),
        tt('Example: "Password1!" looks fine to many sign-up forms, yet it is a common password plus "!": it falls in under a second against a fast hash.', 'Esempio: "Password1!" va bene per molti moduli di registrazione, ma è una password comune più un "!": cade in meno di un secondo contro un hash veloce.')],
    'jwt' => [tt('Paste a JSON Web Token to read its header and payload as formatted JSON, with the dates (exp, iat, nbf) in readable form. You can also check an HMAC signature with your secret or build a test token.', 'Incolla un JSON Web Token per leggerne header e payload come JSON formattato, con le date (exp, iat, nbf) in forma leggibile. Puoi anche verificare una firma HMAC con il tuo segreto o creare un token di prova.') . ' ' . $LOCAL,
        tt('Example: paste the token from an "Authorization: Bearer …" header to see when it expires.', 'Esempio: incolla il token di un header "Authorization: Bearer …" per vedere quando scade.')],
    'qr' => [tt('Make a QR code from a link, a plain text or the details of a Wi-Fi network, with your colours, and save it as an image. The code is drawn in the page.', 'Crea un codice QR da un link, da un testo o dai dati di una rete Wi-Fi, con i tuoi colori, e salvalo come immagine. Il codice viene disegnato nella pagina.') . ' ' . $LOCAL,
        tt('Example: enter your Wi-Fi name and password and print the QR so guests can join by pointing the camera.', 'Esempio: inserisci nome e password della tua rete Wi-Fi e stampa il QR, così gli ospiti si collegano inquadrandolo.')],
    'battitura' => [tt('A hands-on demo of keystroke dynamics: type a short phrase a few times, the page measures how long you hold each key and the gaps between keys, then recognises you (or not) on a new attempt and shows why on a chart. With several profiles it guesses who is typing.', 'Una prova pratica della dinamica di battitura: scrivi una frase corta qualche volta, la pagina misura quanto tieni premuto ogni tasto e le pause tra un tasto e l\'altro, poi ti riconosce (o no) a un nuovo tentativo e mostra il perché su un grafico. Con più profili indovina chi sta scrivendo.') . ' ' . tt('The timings never leave your browser and nothing is stored on the server.', 'I tempi non escono mai dal tuo browser e sul server non si salva nulla.'),
        tt('Example: make a profile "Me", then let a friend type the same phrase and see the page answer "That\'s not Me".', 'Esempio: crea il profilo "Io", poi fai scrivere la stessa frase a un amico e guarda la pagina rispondere "Non sei Io".')],
    'json' => [tt('Check whether a JSON text is valid and, if not, see the line and column of the error. You can pretty-print it, minify it, sort its keys, view it as a tree or convert simple YAML to JSON and back.', 'Controlla se un testo JSON è valido e, se non lo è, vedi riga e colonna dell\'errore. Puoi formattarlo, comprimerlo, ordinarne le chiavi, vederlo ad albero o convertire YAML semplice in JSON e viceversa.') . ' ' . $LOCAL,
        tt('Example: paste {"a":1,} and it points at the extra comma before the brace.', 'Esempio: incolla {"a":1,} e ti indica la virgola di troppo prima della graffa.')],
    'diff' => [tt('Paste two versions of a text to see which lines were added, removed or changed, with the changed words highlighted. You can copy the result as a unified diff.', 'Incolla due versioni di un testo per vedere quali righe sono state aggiunte, tolte o cambiate, con le parole modificate evidenziate. Puoi copiare il risultato come diff unificato.') . ' ' . $LOCAL,
        tt('Example: compare two copies of a config file to find the one setting that differs.', 'Esempio: confronta due copie di un file di configurazione per trovare l\'unica impostazione diversa.')],
    'regex' => [tt('Write a regular expression (JavaScript flavour) and see live what it matches in your text, with the captured groups and a preview of a replace. Each part of the pattern is explained.', 'Scrivi un\'espressione regolare (sintassi JavaScript) e guarda in tempo reale cosa trova nel tuo testo, con i gruppi catturati e un\'anteprima della sostituzione. Ogni parte del pattern viene spiegata.') . ' ' . $LOCAL,
        tt('Example: \d{4}-\d{2}-\d{2} finds every date written as 2026-12-02.', 'Esempio: \d{4}-\d{2}-\d{2} trova ogni data scritta come 2026-12-02.')],
    'basi' => [tt('Convert a number between binary, octal, decimal, hexadecimal and other bases up to 36, and toggle its bits one by one. It also shows two\'s complement and how a float is stored (IEEE 754).', 'Converti un numero tra binario, ottale, decimale, esadecimale e altre basi fino a 36, e cambia i suoi bit uno per uno. Mostra anche il complemento a due e come viene salvato un numero in virgola mobile (IEEE 754).') . ' ' . $LOCAL,
        tt('Example: type 255 in decimal to read 11111111 in binary and FF in hexadecimal.', 'Esempio: scrivi 255 in decimale per leggere 11111111 in binario e FF in esadecimale.')],
    'tempo' => [tt('Turn a Unix timestamp into a date and back, see the same moment in other time zones and count the time between two dates.', 'Trasforma un timestamp Unix in una data e viceversa, guarda lo stesso istante in altri fusi orari e conta il tempo tra due date.') . ' ' . $LOCAL,
        tt('Example: 1700000000 is 14 November 2023, 22:13:20 UTC.', 'Esempio: 1700000000 corrisponde al 14 novembre 2023, 22:13:20 UTC.')],
    'colori' => [tt('Write a colour in HEX, RGB, HSL or by name and get it in every other format. It also measures the contrast between two colours against the WCAG thresholds and suggests palettes.', 'Scrivi un colore in HEX, RGB, HSL o per nome e ottienilo in tutti gli altri formati. Misura anche il contrasto tra due colori rispetto alle soglie WCAG e propone delle palette.') . ' ' . $LOCAL,
        tt('Example: #ff6347 is rgb(255, 99, 71), the CSS colour "tomato".', 'Esempio: #ff6347 è rgb(255, 99, 71), il colore CSS "tomato".')],
    'unita' => [tt('Convert between units of length, weight, temperature, data size, speed and more, metric and imperial.', 'Converti tra unità di lunghezza, peso, temperatura, dimensione dei dati, velocità e altro, metriche e imperiali.') . ' ' . $LOCAL,
        tt('Example: 100 °F is about 37.8 °C.', 'Esempio: 100 °F sono circa 37,8 °C.')],
    'cron' => [tt('Paste a cron expression and read in plain words when it runs, field by field, with the list of the next run times.', 'Incolla un\'espressione cron e leggi in parole semplici quando viene eseguita, campo per campo, con l\'elenco delle prossime esecuzioni.') . ' ' . $LOCAL,
        tt('Example: "30 2 * * 1-5" means at 02:30, Monday to Friday.', 'Esempio: "30 2 * * 1-5" significa alle 02:30, dal lunedì al venerdì.')],
    'nginx' => [tt('Pick what your site needs (static files, PHP, reverse proxy, HTTPS redirect, headers) and get an Nginx server block to copy. Always test it with nginx -t before reloading.', 'Scegli quello che serve al tuo sito (file statici, PHP, reverse proxy, redirect a HTTPS, header) e ottieni un blocco server Nginx da copiare. Provalo sempre con nginx -t prima di ricaricare.') . ' ' . $LOCAL,
        tt('Example: a reverse proxy from example.com to a Node app on port 3000.', 'Esempio: un reverse proxy da example.com verso un\'app Node sulla porta 3000.')],
    'dominio' => [tt('Enter a public domain to see its DNS and mail records, when its certificate expires and which security headers the site sends, each with a short verdict. This tool needs the server: the domain name is sent to vector-box, which does the checks.', 'Inserisci un dominio pubblico per vedere i suoi record DNS e di posta, quando scade il certificato e quali header di sicurezza invia il sito, ognuno con un breve giudizio. Questo strumento usa il server: il nome del dominio viene inviato a vector-box, che fa i controlli.'),
        tt('Example: check example.com before a launch to see whether SPF, DMARC and HSTS are in place.', 'Esempio: controlla example.com prima di un lancio per vedere se SPF, DMARC e HSTS sono a posto.')],
    'mailheader' => [tt('Paste the full headers of an e-mail to see the servers it passed through, the delay at each hop and the SPF, DKIM and DMARC results.', 'Incolla le intestazioni complete di un\'e-mail per vedere i server da cui è passata, il ritardo a ogni passaggio e gli esiti di SPF, DKIM e DMARC.') . ' ' . $LOCAL,
        tt('Example: in Gmail use "Show original" and paste the text to find out why a message ended up in spam.', 'Esempio: in Gmail usa "Mostra originale" e incolla il testo per capire perché un messaggio è finito nello spam.')],
    'viaggio' => [tt('See, step by step, the road your own request takes to reach this site: your device, the DNS lookup, the connection and its encryption, the Cloudflare data centre that answered you and the home server in Italy, with the real time of each step and a short explanation. This tool needs the server: it sends a few small requests, and your address is shown only to you and not saved.', 'Guarda, passo per passo, la strada che fa la tua richiesta per arrivare a questo sito: il tuo dispositivo, la ricerca DNS, la connessione e la sua cifratura, il data center di Cloudflare che ti ha risposto e il server di casa in Italia, con il tempo vero di ogni passo e una breve spiegazione. Questo strumento usa il server: manda alcune piccole richieste, e il tuo indirizzo lo vedi solo tu e non viene salvato.'),
        tt('Example: from Germany you will often pass through Cloudflare in Frankfurt, then reach Italy in a few dozen milliseconds.', 'Esempio: dalla Germania passerai spesso da Cloudflare a Francoforte, poi arriverai in Italia in qualche decina di millisecondi.')],
    'comandi' => [tt('Find the Linux command for a problem by describing the problem, not by knowing the command name. Each command comes with a short explanation, and risky ones are marked.', 'Trova il comando Linux per un problema descrivendo il problema, senza sapere il nome del comando. Ogni comando ha una breve spiegazione e quelli rischiosi sono segnalati.') . ' ' . $LOCAL,
        tt('Example: search "disk full" to get du and df commands that show what is taking the space.', 'Esempio: cerca "disco pieno" per avere i comandi du e df che mostrano cosa occupa spazio.')],
    'biglietto' => [tt('Type your name, a role and up to four contact lines and see the card change as you type, in one of four styles: three neon ones and a black-and-white one that prints well. The back carries a big QR code with your link. Print one card at its true size (85 × 55 mm) or an A4 sheet of ten with crop marks, or save each side as a 600 dpi PNG.', 'Scrivi il nome, un ruolo e fino a quattro righe di contatti e guarda il biglietto cambiare mentre scrivi, in uno di quattro stili: tre neon e uno in bianco e nero che si stampa bene. Sul retro c\'è un grande codice QR con il tuo link. Stampa un biglietto in misura reale (85 × 55 mm) o un foglio A4 da dieci con i segni di taglio, oppure salva ogni lato come PNG a 600 dpi.') . ' ' . $LOCAL,
        tt('Example: write "Computer science student" and your site, choose Black and white and print the A4 sheet on thick paper.', 'Esempio: scrivi "Studente di informatica" e il tuo sito, scegli Bianco e nero e stampa il foglio A4 su carta spessa.')],
];
$tool = is_string($_GET['tool'] ?? null) && isset($TOOLS[$_GET['tool']]) ? $_GET['tool'] : '';   // unknown id -> the generic page
$asset = fn(string $rel) => $rel . '?v=' . filemtime(__DIR__ . '/../' . $rel);
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <?php if ($tool): $tn = strip_tags($TOOLS[$tool][0]); ?>
    <title><?= htmlspecialchars($tn) ?> — <?= tt('free online tool', 'strumento online gratuito') ?> — Talvera · vector-box</title>
    <?= socialMeta($tn . ' — Talvera · vector-box', strip_tags($TOOLS[$tool][1]) . ' ' . strip_tags($INFO[$tool][1]), '/pages/strumenti.php?tool=' . $tool, '/assets/og/vector-box.png', [
        '@type' => 'WebApplication', 'name' => $tn, 'description' => strip_tags($INFO[$tool][0]), 'url' => siteUrl() . '/pages/strumenti.php?tool=' . $tool,
        'applicationCategory' => 'DeveloperApplication', 'operatingSystem' => 'Any', 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'EUR']]) ?>
    <?php else: ?>
    <title><?= tt('Free online tools for developers: JSON, regex, JWT, QR, Cron, Nginx — Talvera · vector-box', 'Strumenti online gratuiti per sviluppatori: JSON, regex, JWT, QR, Cron, Nginx — Talvera · vector-box') ?></title>
    <?= socialMeta(tt('Free online tools for developers — Talvera · vector-box', 'Strumenti online gratuiti per sviluppatori — Talvera · vector-box'), tt('35 free tools that run in your browser: JSON formatter, regex tester, JWT decoder, QR code, business card and password generators, how long a password takes to crack, cron explainer, Nginx config, domain check, e-mail header analyser, Linux commands by problem, your packet\'s journey, a typing-rhythm test, self-destructing secrets, grade average, study timer, truth tables and lighter pictures.', '35 strumenti gratuiti che funzionano nel browser: formattatore JSON, prova delle regex, decodifica JWT, generatori di QR, biglietti da visita e password, quanto ci vuole a rompere una password, spiegatore di cron, configurazioni Nginx, controllo di dominio, analisi delle intestazioni e-mail, comandi Linux per problema, il viaggio del tuo pacchetto, il test del ritmo di battitura, i segreti che si autodistruggono, la media dei voti, il timer per studiare, le tabelle di verità e le immagini più leggere.'), '/pages/strumenti.php', '/assets/og/vector-box.png', [
        '@graph' => array_merge([['@type' => 'WebSite', 'name' => 'vector-box', 'url' => siteUrl() . '/']],
            array_map(fn($id, $t) => ['@type' => 'WebApplication', 'name' => strip_tags($t[0]), 'description' => strip_tags($t[1]), 'url' => siteUrl() . '/pages/strumenti.php?tool=' . $id,
                'applicationCategory' => 'DeveloperApplication', 'operatingSystem' => 'Any', 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'EUR']], array_keys($TOOLS), $TOOLS))]) ?>
    <?php endif; ?>
    <script src="../js/csrf.js?v=<?= APP_VERSION ?>"></script>
    <link rel="icon" href="../assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../<?= $asset($tool ? 'css/account.css' : 'css/giochi.css') ?>">
    <link rel="stylesheet" href="../<?= $asset('css/strumenti.css') ?>">
    <?php // the generator and "how long to crack it?" use each other's functions: the word lists first
    $scripts = in_array($tool, ['password', 'crack'], true) ? ['strumenti/password', 'strumenti/crack'] : (['metadati' => ['mappe'], 'integrali' => ['csrf', 'integrali']][$tool] ?? []);
    if (!in_array("strumenti/$tool", $scripts, true)) $scripts[] = "strumenti/$tool"; ?>
    <?php if ($tool): ?><link rel="stylesheet" href="../<?= $asset("css/strumenti/$tool.css") ?>">
    <?php foreach ($scripts as $id): ?><script src="../<?= $asset("js/$id.js") ?>" defer></script>
    <?php endforeach; else: ?><script src="../<?= $asset('js/strumenti.js') ?>" defer></script>
    <?php endif; ?>
</head>
<body>
    <?= deskBar('../', pageLang(), 'toolbox', ['tool' => $tool]) ?>
    <?php if ($tool): ?>
    <main class="acc tools-wrap win"><?= deskTitle($tool) ?><div class="in">
        <p class="back"><a class="back-text" href="strumenti.php"><?= tt('All the tools', 'Tutti gli strumenti') ?></a></p>
        <h1><?= $TOOLS[$tool][0] ?></h1>
        <p class="hint"><?= $TOOLS[$tool][1] ?></p>
        <div class="card tool" id="tool-<?= $tool ?>"></div>
        <noscript><p><?= tt('This tool needs JavaScript.', 'Questo strumento ha bisogno di JavaScript.') ?></p></noscript>
        <section class="card">
            <h2><?= tt('What it does', 'A cosa serve') ?></h2>
            <p><?= htmlspecialchars($INFO[$tool][0]) ?></p>
            <p class="hint"><?= htmlspecialchars($INFO[$tool][1]) ?></p>
        </section>
        <nav class="card" aria-labelledby="more">
            <h2 id="more"><?= $GROUPS[$TOOLS[$tool][2]][0] ?></h2>
            <p class="more"><?php foreach ($TOOLS as $id => [$name, , $grp]) if ($grp === $TOOLS[$tool][2] && $id !== $tool) echo '<a href="?tool=' . $id . '">' . $name . '</a>'; ?></p>
        </nav>
    </div></main>
    <?php else: ?>
    <main class="wrap"><section class="win"><?= deskTitle(tt('Tools', 'Strumenti')) ?><div class="in">
        <h1><?= tt('Tools', 'Strumenti') ?></h1>
        <p class="lead"><?= tt('Free, no account. Most of them work in your browser: what you type is not sent to the server.', 'Gratis e senza account. Quasi tutti funzionano nel browser: quello che scrivi non viene inviato al server.') ?></p>
        <div class="tools" role="search"><label class="srch"><span class="sr"><?= tt('Search tools', 'Cerca uno strumento') ?></span>
            <input type="search" id="tool-search" class="field" placeholder="<?= tt('Search tools…', 'Cerca uno strumento…') ?>" autocomplete="off"></label></div>
        <?php foreach ($GROUPS as $key => [$group, $look]): ?>
        <section class="group <?= $look ?>">
            <h2><?= $group ?></h2>
            <div class="boxes">
                <?php foreach ($key === 'day' ? $PAGES : [] as $id => [$name, $line, $icon, $words]): ?><a class="box" href="<?= $id . (in_array($id, ['manda', 'tessere', 'telecomando', 'posizione'], true) ? '.php' : '.html') ?>" data-tool="<?= $id ?>" data-k="<?= $words ?>">
                    <span class="tile"><svg class="di" aria-hidden="true" viewBox="0 0 24 24"><?= $icon ?></svg></span>
                    <span class="name"><?= $name ?></span><span class="line"><?= $line ?></span></a>
                <?php endforeach; ?>
                <?php foreach ($TOOLS as $id => [$name, $line, $grp, $icon]): if ($grp !== $key) continue; ?><a class="box" href="?tool=<?= $id ?>" data-tool="<?= $id ?>" data-k="<?= htmlspecialchars($KW[$id] ?? '', ENT_QUOTES) ?>">
                    <span class="tile"><svg class="di" aria-hidden="true" viewBox="0 0 24 24"><?= $icon ?></svg></span>
                    <span class="name"><?= $name ?></span><span class="line"><?= $line ?></span></a>
                <?php endforeach; ?>
            </div>
        </section>
        <?php endforeach; ?>
        <p class="none" id="tool-none" role="status" hidden><?= tt('No tool matches.', 'Nessuno strumento trovato.') ?></p>
    </div></section></main>
    <?php endif; ?>
</body>
</html>
