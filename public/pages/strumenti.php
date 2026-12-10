<?php
// public/pages/strumenti.php — a page of small tools. Each tool lives in js/strumenti/<name>.js (and css/strumenti/<name>.css) and draws itself
// inside #tool-<name>; the page only gives the card, the title and the one-line help. To add a tool: one entry in $TOOLS, one js file, one css file.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';

$GROUPS = ['code' => tt('Encoding and security', 'Codifica e sicurezza'), 'dev' => tt('Development', 'Sviluppo'), 'conv' => tt('Converters', 'Convertitori'), 'srv' => tt('Servers and network', 'Server e rete'), 'make' => tt('Make and print', 'Crea e stampa')];
// id => [name, one-line help, group]
$TOOLS = [
    'encoder' => [tt('Encoder and converter', 'Codifica e conversione'), tt('Base64, URL, hex, SHA-256, ROT13, Caesar, Morse, binary and an ASCII banner. Runs in your browser.', 'Base64, URL, esadecimale, SHA-256, ROT13, Cesare, Morse, binario e un banner ASCII. Funziona nel tuo browser.'), 'code'],
    'password' => [tt('Password generator', 'Generatore di password'), tt('Random passwords and passphrases made in your browser, with a strength estimate.', 'Password e frasi segrete casuali, create nel tuo browser, con una stima della robustezza.'), 'code'],
    'segreto' => [tt('Self-destructing secret', 'Segreto che si autodistrugge'), tt('Share a password or a note through a link that opens only once, encrypted in your browser.', 'Passa una password o una nota con un link che si apre una volta sola, cifrato nel tuo browser.'), 'code'],
    'crack' => [tt('How long to crack it?', 'Quanto ci mettono a romperla?'), tt('Type a password and see which patterns give it away and how long each kind of attacker needs, on a timeline that runs to the end of the universe.', 'Scrivi una password e guarda quali schemi la tradiscono e quanto tempo serve a ogni tipo di attacco, su una linea del tempo che arriva alla fine dell\'universo.'), 'code'],
    'jwt' => [tt('JWT decoder', 'Decodifica JWT'), tt('Read the header, the payload and the dates of a JSON Web Token. Nothing is sent anywhere.', 'Leggi header, payload e date di un JSON Web Token. Non viene inviato nulla.'), 'code'],
    'qr' => [tt('QR code generator', 'Generatore di codici QR'), tt('Turn a link, text or Wi-Fi details into a QR code you can save.', 'Trasforma un link, un testo o i dati di una rete Wi-Fi in un codice QR da salvare.'), 'code'],
    'battitura' => [tt('I know you by how you type', 'Ti riconosco da come scrivi'), tt('Type a phrase a few times and the page learns your typing rhythm, then tells whether it is you. Nothing leaves your browser.', 'Scrivi una frase qualche volta e la pagina impara il tuo ritmo di battitura, poi dice se sei tu. Non esce nulla dal tuo browser.'), 'code'],
    'json' => [tt('JSON formatter', 'Formattatore JSON'), tt('Check, pretty-print, minify and sort JSON, with the exact place of an error.', 'Controlla, formatta, comprimi e ordina il JSON, con il punto esatto dell\'errore.'), 'dev'],
    'diff' => [tt('Text compare', 'Confronto di testi'), tt('Paste two texts and see what changed, line by line and word by word.', 'Incolla due testi e vedi cosa è cambiato, riga per riga e parola per parola.'), 'dev'],
    'regex' => [tt('Regex tester', 'Prova delle espressioni regolari'), tt('Try a regular expression on your text and see the matches and the groups.', 'Prova un\'espressione regolare sul tuo testo e guarda i risultati e i gruppi.'), 'dev'],
    'basi' => [tt('Number bases', 'Basi numeriche'), tt('Convert between binary, octal, decimal and hexadecimal, and see the bits.', 'Converti tra binario, ottale, decimale ed esadecimale e guarda i bit.'), 'dev'],
    'tempo' => [tt('Dates and timestamps', 'Date e timestamp'), tt('Unix timestamps, time zones and the difference between two dates.', 'Timestamp Unix, fusi orari e differenza tra due date.'), 'conv'],
    'colori' => [tt('Colour converter', 'Convertitore di colori'), tt('HEX, RGB and HSL, a picker and the contrast between two colours.', 'HEX, RGB e HSL, un selettore e il contrasto tra due colori.'), 'conv'],
    'unita' => [tt('Unit converter', 'Convertitore di unità'), tt('Length, weight, temperature, data size, speed and more.', 'Lunghezza, peso, temperatura, dimensione dei dati, velocità e altro.'), 'conv'],
    'cron' => [tt('Cron explainer', 'Spiegatore di cron'), tt('Paste a cron expression and read it in plain words, with the next runs.', 'Incolla un\'espressione cron e leggila in parole semplici, con le prossime esecuzioni.'), 'srv'],
    'nginx' => [tt('Nginx config generator', 'Generatore di configurazioni Nginx'), tt('Pick the options and get a ready file.', 'Scegli le opzioni e ottieni il file pronto.'), 'srv'],
    'dominio' => [tt('Domain check', 'Controllo di dominio'), tt('DNS records, certificate expiry and security headers of a public site.', 'Record DNS, scadenza del certificato e header di sicurezza di un sito pubblico.'), 'srv'],
    'mailheader' => [tt('E-mail header analyser', 'Analisi delle intestazioni e-mail'), tt('Paste the headers of a message: path, delays, SPF, DKIM and DMARC results.', 'Incolla le intestazioni di un messaggio: percorso, ritardi ed esiti di SPF, DKIM e DMARC.'), 'srv'],
    'viaggio' => [tt('Your packet\'s journey', 'Il viaggio del tuo pacchetto'), tt('Follow your own request from your device to Cloudflare and to a home server in Italy, with real timings.', 'Segui la tua richiesta dal tuo dispositivo a Cloudflare e a un server di casa in Italia, con i tempi veri.'), 'srv'],
    'comandi' => [tt('Linux commands by problem', 'Comandi Linux per problema'), tt('Search by what is wrong ("the disk is full"), not by the name of the command.', 'Cerca per problema ("il disco è pieno"), non per nome del comando.'), 'srv'],
    'biglietto' => [tt('Business card maker', 'Biglietto da visita'), tt('A neon business card with a QR code on the back, to print at true size or save as PNG.', 'Un biglietto da visita neon con il codice QR sul retro, da stampare in misura reale o salvare in PNG.'), 'make'],
];
// extra search words (both languages), only used by the search box
$KW = [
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
// id => [what it does (2-3 sentences), a usage example]: shown only on the page of one tool (?tool=<id>), where it is the h1 text.
// Only "dominio" talks to the server (api/domain_check.php): the others never send what you type.
$LOCAL = tt('It runs in your browser: what you type is not sent to the server.', 'Funziona nel browser: quello che scrivi non viene inviato al server.');
$INFO = [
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
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <?php if ($tool): $tn = strip_tags($TOOLS[$tool][0]); ?>
    <title><?= htmlspecialchars($tn) ?> — <?= tt('free online tool', 'strumento online gratuito') ?> — Talvera · vector-box</title>
    <?= socialMeta($tn . ' — Talvera · vector-box', strip_tags($TOOLS[$tool][1]) . ' ' . strip_tags($INFO[$tool][1]), '/pages/strumenti.php?tool=' . $tool, '/assets/og/vector-box.png', [
        '@type' => 'WebApplication', 'name' => $tn, 'description' => strip_tags($INFO[$tool][0]), 'url' => siteUrl() . '/pages/strumenti.php?tool=' . $tool,
        'applicationCategory' => 'DeveloperApplication', 'operatingSystem' => 'Any', 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'EUR']]) ?>
    <?php else: ?>
    <title><?= tt('Free online tools for developers: JSON, regex, JWT, QR, Cron, Nginx — Talvera · vector-box', 'Strumenti online gratuiti per sviluppatori: JSON, regex, JWT, QR, Cron, Nginx — Talvera · vector-box') ?></title>
    <?= socialMeta(tt('Free online tools for developers — Talvera · vector-box', 'Strumenti online gratuiti per sviluppatori — Talvera · vector-box'), tt('21 free tools that run in your browser: JSON formatter, regex tester, JWT decoder, QR code, business card and password generators, how long a password takes to crack, cron explainer, Nginx config, domain check, e-mail header analyser, Linux commands by problem, your packet\'s journey, a typing-rhythm test and self-destructing secrets.', '21 strumenti gratuiti che funzionano nel browser: formattatore JSON, prova delle regex, decodifica JWT, generatori di QR, biglietti da visita e password, quanto ci vuole a rompere una password, spiegatore di cron, configurazioni Nginx, controllo di dominio, analisi delle intestazioni e-mail, comandi Linux per problema, il viaggio del tuo pacchetto, il test del ritmo di battitura e i segreti che si autodistruggono.'), '/pages/strumenti.php', '/assets/og/vector-box.png', [
        '@graph' => array_merge([['@type' => 'WebSite', 'name' => 'vector-box', 'url' => siteUrl() . '/']],
            array_map(fn($id, $t) => ['@type' => 'WebApplication', 'name' => strip_tags($t[0]), 'description' => strip_tags($t[1]), 'url' => siteUrl() . '/pages/strumenti.php?tool=' . $id,
                'applicationCategory' => 'DeveloperApplication', 'operatingSystem' => 'Any', 'offers' => ['@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'EUR']], array_keys($TOOLS), $TOOLS))]) ?>
    <?php endif; ?>
    <script src="../js/csrf.js?v=<?= APP_VERSION ?>"></script>
    <link rel="icon" href="../assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <link rel="stylesheet" href="../css/giochi.css?v=5">
    <link rel="stylesheet" href="../css/account.css?v=<?= filemtime(__DIR__ . '/../css/account.css') ?>">
    <link rel="stylesheet" href="../<?= $asset('css/strumenti.css') ?>">
    <?php foreach ($TOOLS as $id => $_): ?><link rel="stylesheet" href="../<?= $asset("css/strumenti/$id.css") ?>">
    <?php endforeach; ?>
</head>
<body class="shelf-page account-page">
    <header class="top"><a class="home" href="../index.php">vector-box</a><a class="back" href="../index.php">&larr; <?= tt('Menu', 'Menu') ?></a></header>
    <main class="acc tools-wrap">
        <?php if ($tool): ?>
        <h1><?= $TOOLS[$tool][0] ?></h1>
        <p><?= htmlspecialchars($INFO[$tool][0]) ?></p>
        <p class="hint"><?= htmlspecialchars($INFO[$tool][1]) ?></p>
        <?php else: ?>
        <h1><?= tt('Tools', 'Strumenti') ?></h1>
        <p class="hint"><?= tt('Small free tools for developers and sysadmins. They run in your browser: what you type is not sent to the server, no account needed.', 'Piccoli strumenti gratuiti per chi sviluppa e amministra server. Funzionano nel browser: quello che scrivi non viene inviato al server, senza account.') ?></p>
        <?php endif; ?>
        <div class="tools-layout">
            <aside class="tools-side" aria-label="<?= tt('Tools', 'Strumenti') ?>">
                <input type="search" id="tool-search" class="input" placeholder="<?= tt('Search tools…', 'Cerca uno strumento…') ?>" autocomplete="off" aria-label="<?= tt('Search tools', 'Cerca uno strumento') ?>">
                <nav id="tool-list" class="tool-nav">
                    <?php $lastGroup = ''; foreach ($TOOLS as $id => [$name, $line, $grp]): if ($grp !== $lastGroup): $lastGroup = $grp; ?><span class="tool-group"><?= $GROUPS[$grp] ?></span>
                    <?php endif; ?><a href="#strumento-<?= $id ?>" data-tool="<?= $id ?>"<?= isset($KW[$id]) ? ' data-k="' . htmlspecialchars($KW[$id], ENT_QUOTES) . '"' : '' ?>><?= $name ?></a>
                    <?php endforeach; ?>
                </nav>
                <p class="hint" id="tool-none" hidden><?= tt('No tool matches.', 'Nessuno strumento trovato.') ?></p>
            </aside>
            <div class="tools-content">
                <?php foreach ($TOOLS as $id => [$name, $line]): ?>
                <section id="strumento-<?= $id ?>" class="card tool" aria-labelledby="h-<?= $id ?>">
                    <h2 id="h-<?= $id ?>"><?= $name ?></h2>
                    <p class="hint"><?= $line ?></p>
                    <div id="tool-<?= $id ?>"></div>
                </section>
                <?php endforeach; ?>
            </div>
        </div>
        <?php if ($tool): ?>
        <nav class="hint" aria-label="<?= tt('Other tools', 'Altri strumenti') ?>"><?= tt('Other tools', 'Altri strumenti') ?>:
            <?= implode(' · ', array_map(fn($id) => '<a href="?tool=' . $id . '">' . $TOOLS[$id][0] . '</a>', array_diff(array_keys($TOOLS), [$tool]))) ?>
            · <a href="strumenti.php"><?= tt('all tools', 'tutti gli strumenti') ?></a>
        </nav>
        <?php endif; ?>
    </main>
    <script src="../<?= $asset('js/strumenti.js') ?>" defer></script>
    <?php foreach ($TOOLS as $id => $_): ?><script src="../<?= $asset("js/strumenti/$id.js") ?>" defer></script>
    <?php endforeach; ?>
</body>
</html>
