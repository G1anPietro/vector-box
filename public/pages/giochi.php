<?php
// public/pages/giochi.php — every game on the site, as a shelf of game boxes.
// Three views: no ?g = the start (one question: in a group, alone, or with a room code) and the A-Z list; ?g=friends and ?g=solo = the shelves.
// Each box wears its game's own colours and type. To add a game, add an entry to $GAMES.
define('VB_ADS_PAGE', true);
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/ads.php';
require_once __DIR__ . '/../includes/articoli.php';

$lang = pageLang();
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);

// group: 'friends' | 'solo'. look: CSS class of the box. icon: image path or a single glyph.
$GAMES = [
    [
        'group' => 'friends', 'look' => 'spia', 'href' => 'spia.html', 'icon' => '../assets/spia/icon.svg',
        'name' => ['it' => 'Chi è la spia?', 'en' => "Who's the spy?"],
        'line' => ['it' => 'Tutti conoscono il luogo segreto, tranne la spia. Fate domande, bluffate, votate.',
                   'en' => 'Everyone knows the secret place except the spy. Ask, bluff, vote.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono da passare, o uno a testa', 'en' => 'one phone to pass around, or one each'],
    ],
    [
        'group' => 'friends', 'look' => 'lupus', 'href' => 'lupus.html', 'icon' => '../assets/lupus/icon.svg',
        'name' => ['it' => 'Lupus', 'en' => 'Lupus'],
        'line' => ['it' => 'Di notte gli assassini scelgono una vittima, di giorno il villaggio sceglie chi giustiziare.',
                   'en' => 'At night the killers pick a victim; by day the village picks who to hang.'],
        'who'  => ['it' => '4–20 giocatori', 'en' => '4–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'nonhomai', 'href' => 'nonhomai.html', 'icon' => '../assets/nonhomai/icon.svg',
        'name' => ['it' => 'Non ho mai…', 'en' => 'Never have I ever…'],
        'line' => ['it' => 'Un sottobicchiere, una frase alla volta. Chi l’ha fatto perde una vita.',
                   'en' => 'One coaster, one sentence at a time. If you have done it, you lose a life.'],
        'who'  => ['it' => '2 o più giocatori', 'en' => '2 or more players'],
        'how'  => ['it' => 'un telefono in mezzo al tavolo', 'en' => 'one phone in the middle of the table'],
    ],
    [
        'group' => 'friends', 'look' => 'probabile', 'href' => 'probabile.html', 'icon' => '../assets/probabile/icon.svg',
        'name' => ['it' => 'Chi è più probabile che…', 'en' => 'Most likely to…'],
        'line' => ['it' => 'Una frase, tutti votano in segreto: chi prende più voti si becca il segno. Alla fine, titoli buffi.',
                   'en' => 'One sentence, everybody votes in secret: whoever gets the most votes takes the mark. Funny titles at the end.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'obbligo', 'href' => 'obbligo.html', 'icon' => '../assets/obbligo/icon.svg',
        'name' => ['it' => 'Obbligo o verità', 'en' => 'Truth or dare'],
        'line' => ['it' => 'Una carta, una bottiglia che gira: scegli verità o obbligo, gli altri votano se vale. Domande e sfide leggere, piccanti spente.',
                   'en' => 'A card, a spinning bottle: pick truth or dare, the others vote whether it counts. Light questions and dares, spicy ones off.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'scommessa', 'href' => 'scommessa.html', 'icon' => '../assets/scommessa/icon.svg',
        'name' => ['it' => 'Scommessa tra amici', 'en' => 'Bet buddy'],
        'line' => ['it' => 'Sfida un amico, punta fiches finte: se accetta e ce la fa vince lui, altrimenti tu. La giuria decide. Nessun denaro.',
                   'en' => 'Dare a friend and stake pretend chips: if they accept and pull it off they win, otherwise you do. The jury decides. No money.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'storia', 'href' => 'storia.html', 'icon' => '../assets/storia/icon.svg',
        'name' => ['it' => 'Storia a catena', 'en' => 'Chain story'],
        'line' => ['it' => 'Una storia scritta insieme, una frase a testa: vedi solo quella di prima. Alla fine si legge tutto e si vota la più bella.',
                   'en' => 'A story written together, one sentence each: you only see the one before yours. At the end it is read out and you vote the best.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'undercover', 'href' => 'undercover.html', 'icon' => '../assets/undercover/icon.svg',
        'name' => ['it' => 'Undercover', 'en' => 'Undercover'],
        'line' => ['it' => 'Una parola segreta a testa, ma una è diversa: un indizio a voce, un voto, e si scopre l’infiltrato. Attenti a Mr. White.',
                   'en' => 'A secret word each, but one is different: a spoken clue, a vote, and the infiltrator is found. Beware of Mr. White.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'mimo', 'href' => 'mimo.html', 'icon' => '../assets/mimo/icon.svg',
        'name' => ['it' => 'Mimo', 'en' => 'Mime'],
        'line' => ['it' => 'Due squadre, un mimo alla volta: fai indovinare la parola solo con i gesti, prima che finisca il tempo.',
                   'en' => 'Two teams, one mime at a time: make your team guess the word with gestures only, before the time runs out.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'bomba', 'href' => 'bomba.html', 'icon' => '../assets/bomba/icon.svg',
        'name' => ['it' => 'La bomba', 'en' => 'The bomb'],
        'line' => ['it' => 'Una miccia nascosta e una categoria: dì una risposta e passa la bomba. Chi la tiene quando esplode perde una vita.',
                   'en' => 'A hidden fuse and a category: say an answer and pass the bomb. Whoever holds it when it blows loses a life.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'proibita', 'href' => 'proibita.html', 'icon' => '../assets/proibita/icon.svg',
        'name' => ['it' => 'Parola proibita', 'en' => 'Forbidden word'],
        'line' => ['it' => 'Fai indovinare la parola alla tua squadra senza dire le cinque vietate: il guardiano avversario preme BUZZ.',
                   'en' => 'Make your team guess the word without saying the five forbidden ones: the opposing guardian hits BUZZ.'],
        'who'  => ['it' => '2–20 giocatori, due squadre', 'en' => '2–20 players, two teams'],
        'how'  => ['it' => 'un telefono a testa (da 4), o uno da passare', 'en' => 'one phone each (from 4), or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'preferiresti', 'href' => 'preferiresti.html', 'icon' => '../assets/preferiresti/icon.svg',
        'name' => ['it' => 'Preferiresti…?', 'en' => 'Would you rather…?'],
        'line' => ['it' => 'Due scelte assurde, tutti decidono in segreto: la minoranza segna e deve spiegarsi.',
                   'en' => 'Two absurd choices, everybody decides in secret: the minority scores and has to explain.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'codenames', 'href' => 'codenames.html', 'icon' => '../assets/codenames/icon.svg',
        'name' => ['it' => 'Codenames', 'en' => 'Codenames'],
        'line' => ['it' => 'Due squadre, 25 parole e una mappa segreta che vedono solo i capitani: un indizio e un numero, e gli altri indovinano. Occhio all\'assassino.',
                   'en' => 'Two teams, 25 words and a secret map only the captains see: one clue and one number, and the others guess. Beware the assassin.'],
        'who'  => ['it' => '4–20 giocatori', 'en' => '4–20 players'],
        'how'  => ['it' => 'un telefono a testa (i capitani ne hanno uno loro)', 'en' => 'one phone each (captains need their own)'],
    ],
    [
        'group' => 'friends', 'look' => 'dieci', 'href' => 'dieci.html', 'icon' => '../assets/dieci/icon.svg',
        'name' => ['it' => '10 su 10, ma…', 'en' => '10 out of 10, but…'],
        'line' => ['it' => 'Uno è un 10/10… ma: tutti scrivono il suo difetto più buffo, poi si vota in segreto la frase più divertente.',
                   'en' => 'One player is a 10/10… but: everybody writes their funniest flaw, then you vote in secret for the funniest sentence.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'bugiardo', 'href' => 'bugiardo.html', 'icon' => '../assets/bugiardo/icon.svg',
        'name' => ['it' => 'Chi è il bugiardo', 'en' => 'Find the liar'],
        'line' => ['it' => 'Tutti ricevono la stessa domanda segreta, tranne uno. Confrontate le risposte, votate e scoprite il bugiardo prima che indovini la domanda vera.',
                   'en' => 'Everybody gets the same secret question, except one. Compare the answers, vote and catch the liar before he guesses the real question.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'nomi', 'href' => 'nomi.html', 'icon' => '../assets/nomi/icon.svg',
        'name' => ['it' => 'Nomi, cose, città', 'en' => 'Names, things, cities'],
        'line' => ['it' => 'Esce una lettera: scrivi più in fretta degli altri un nome, una città, un animale, un film, un colore, un cibo… Parole uguali valgono meno.',
                   'en' => 'A letter comes up: write a name, a city, an animal, a film, a colour, a food… faster than the others. Matching words are worth less.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'quizlive', 'href' => 'quizlive.html', 'icon' => '../assets/quizlive/icon.svg',
        'name' => ['it' => 'Quiz live', 'en' => 'Quiz live'],
        'line' => ['it' => 'Scrivi le domande, mostrale su uno schermo e tutti rispondono dal telefono con il codice: più sei veloce, più punti fai.',
                   'en' => 'Write the questions, show them on a screen and everybody answers from their phone with the code: the faster you are, the more points you score.'],
        'who'  => ['it' => '1–20 giocatori', 'en' => '1–20 players'],
        'how'  => ['it' => 'uno schermo per le domande, un telefono a testa', 'en' => 'one screen for the questions, one phone each'],
    ],
    [
        'group' => 'friends', 'look' => 'indovina', 'href' => 'indovina.html', 'icon' => '../assets/indovina/icon.svg',
        'name' => ['it' => 'Indovina cosa', 'en' => 'Guess what'],
        'line' => ['it' => 'Uno custodisce una parola segreta, gli altri la scoprono con domande sì o no. Venti domande, un solo tentativo a testa.',
                   'en' => 'One player keeps a secret word, the others find it with yes or no questions. Twenty questions, one try each.'],
        'who'  => ['it' => '3–20 giocatori', 'en' => '3–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'bingo', 'href' => 'bingo.html', 'icon' => '../assets/bingo/icon.svg',
        'name' => ['it' => 'Bingo della lezione', 'en' => 'Lesson bingo'],
        'line' => ['it' => 'Il gruppo scrive le frasi tipiche, ognuno ha la sua cartella e tocca la casella quando la sente. Vince la prima riga.',
                   'en' => 'The group writes the typical phrases, everybody gets a card and taps a square when they hear it. First line wins.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa, o uno da passare', 'en' => 'one phone each, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'botola', 'href' => 'botola.html', 'icon' => '../assets/botola/icon.svg',
        'name' => ['it' => 'Botola', 'en' => 'Botola'],
        'line' => ['it' => 'Quiz a eliminazione: stessa domanda per tutti, chi sbaglia cade nella botola. Se sono tutti bravi cade il più lento.',
                   'en' => 'Elimination quiz: same question for everybody, get it wrong and you fall through the trapdoor. If all are right the slowest falls.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa', 'en' => 'one phone each'],
    ],
    [
        'group' => 'friends', 'look' => 'inventato', 'href' => 'inventato.html', 'icon' => '../assets/inventato/icon.svg',
        'name' => ['it' => 'Vero o inventato', 'en' => 'Fake or fact'],
        'line' => ['it' => 'Una notizia curiosa: è vera o inventata? Tutti decidono in segreto, il timbro svela la verità. Anche da solo.',
                   'en' => 'A curious claim: true or made up? Everybody decides in secret, then the stamp reveals the truth. Alone too.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa, da solo o uno da passare', 'en' => 'one phone each, alone, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'bandiere', 'href' => 'bandiere.html', 'icon' => '../assets/bandiere/icon.svg',
        'name' => ['it' => 'Bandiere', 'en' => 'Flags'],
        'line' => ['it' => 'Bandiere, paesi e capitali: stessa domanda su ogni telefono, più punti a chi risponde giusto e in fretta. Anche da solo.',
                   'en' => 'Flags, countries and capitals: the same question on every phone, more points for right and fast answers. Alone too.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa, da solo o uno da passare', 'en' => 'one phone each, alone, or one to pass around'],
    ],
    [
        'group' => 'friends', 'look' => 'cucu', 'href' => 'cucu.html', 'icon' => '../assets/cucu/icon.svg',
        'name' => ['it' => 'Cucù', 'en' => 'Cucù'],
        'line' => ['it' => 'Una carta a testa: tieni o cambia col vicino, il Re blocca. Le vite si ricordano a memoria.',
                   'en' => 'One card each: keep it or swap with your neighbour, the King blocks. Lives are kept in your head.'],
        'who'  => ['it' => '2–20 giocatori', 'en' => '2–20 players'],
        'how'  => ['it' => 'un telefono a testa', 'en' => 'one phone each'],
    ],
    [
        'group' => 'friends', 'look' => 'poker', 'href' => 'poker.php', 'icon' => '♠',
        'name' => ['it' => 'Poker', 'en' => 'Poker'],
        'line' => ['it' => 'Texas Hold’em a fiches finte: stanze con codice, bot per riempire il tavolo e classifica.',
                   'en' => 'Texas Hold’em with play chips: rooms with a code, bots to fill the table and a leaderboard.'],
        'who'  => ['it' => 'fino a 4 al tavolo, anche con i bot', 'en' => 'up to 4 at the table, bots included'],
        'how'  => ['it' => 'anche da ospite; la classifica vuole un account', 'en' => 'guests welcome; the leaderboard needs an account'],
    ],
    // not games, but what a group needs around a table or in class: kind 'table', not counted as games
    [
        'group' => 'friends', 'look' => 'breach', 'href' => 'segnapunti.html', 'icon' => '../assets/segnapunti/icon.svg',
        'name' => ['it' => 'Segnapunti', 'en' => 'Score keeper'],
        'line' => ['it' => 'Scopa, Scopone, Briscola, Burraco e Uno: tocchi chi ha fatto i punti, i conti li fa lui.',
                   'en' => 'Scopa, Scopone, Briscola, Burraco and Uno: tap who took the points, it does the sums.'],
        'who'  => ['it' => '2–10 giocatori', 'en' => '2–10 players'],
        'how'  => ['it' => 'un telefono in mezzo al tavolo', 'en' => 'one phone in the middle of the table'],
    ],
    [
        'group' => 'friends', 'look' => 'breach', 'href' => 'sorteggio.html', 'icon' => '../assets/sorteggio/icon.svg',
        'name' => ['it' => 'Chi viene interrogato?', 'en' => 'Who goes next?'],
        'line' => ['it' => 'Una ruota che estrae un nome, fa le squadre o decide i turni. Da proiettare in classe.',
                   'en' => 'A wheel that draws a name, makes teams or decides the turns. Made to be projected in class.'],
        'who'  => ['it' => '2 o più persone', 'en' => '2 or more people'],
        'how'  => ['it' => 'un telefono in mezzo al tavolo, o uno schermo per tutti', 'en' => 'one phone in the middle of the table, or one screen for everybody'],
    ],
    [
        'group' => 'solo', 'look' => 'solitario', 'href' => 'blackjack.html', 'icon' => '../assets/blackjack/icon.svg',
        'name' => ['it' => 'Blackjack', 'en' => 'Blackjack'],
        'line' => ['it' => 'Arriva a 21 senza sballare e batti il banco: carta, stai, raddoppia, dividi. Fiches finte, niente denaro vero.',
                   'en' => 'Get to 21 without going over and beat the dealer: hit, stand, double, split. Play chips, no real money.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'senza account', 'en' => 'no account'],
    ],
    [
        'group' => 'solo', 'look' => 'solitario', 'href' => 'solitario.html', 'icon' => '../assets/solitario/icon.svg',
        'name' => ['it' => 'Solitario', 'en' => 'Solitaire'],
        'line' => ['it' => 'Il Klondike di sempre: trascina, doppio clic, suggerimenti, quattro tavoli.',
                   'en' => 'Classic Klondike: drag, double-click, hints, four tables.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'funziona anche offline', 'en' => 'works offline too'],
    ],
    [
        'group' => 'solo', 'look' => 'skillcheck', 'href' => 'skillcheck.html', 'icon' => '../assets/skillcheck/icon.svg',
        'name' => ['it' => 'Skill check', 'en' => 'Skill check'],
        'line' => ['it' => 'La lancetta gira: tocca quando è nella zona verde. Più vai avanti, più è piccola e veloce.',
                   'en' => 'The needle goes round: tap when it is in the green zone. The further you go, the smaller and faster.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'funziona anche offline', 'en' => 'works offline too'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'subnet.html', 'icon' => '../assets/subnet/icon.svg',
        'name' => ['it' => 'Subnetting rush', 'en' => 'Subnetting rush'],
        'line' => ['it' => '90 secondi di esercizi IPv4: rete, broadcast, host, maschere, VLSM. Ogni risposta con il calcolo spiegato.',
                   'en' => '90 seconds of IPv4 drills: network, broadcast, hosts, masks, VLSM. Every answer with the working shown.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'tastiera, classifica con account', 'en' => 'keyboard, leaderboard with an account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'parola.html', 'icon' => '../assets/parola/icon.svg',
        'name' => ['it' => 'Parola del giorno', 'en' => 'Word of the day'],
        'line' => ['it' => 'Indovina la parola italiana di 5 lettere in 6 tentativi: una nuova ogni giorno, uguale per tutti.',
                   'en' => 'Guess the 5-letter Italian word in 6 tries: a new one every day, the same for everybody.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'serie di vittorie, senza account', 'en' => 'win streaks, no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'dungeon.html', 'icon' => '../assets/dungeon/icon.svg',
        'name' => ['it' => 'Il Dungeon del Server', 'en' => 'The Server Dungeon'],
        'line' => ['it' => 'Roguelike a turni: scendi nel datacentre sotto la scuola tra bug, script e chiavette. Salva da solo a ogni turno.',
                   'en' => 'Turn-based roguelike: descend into the datacentre under the school past bugs, scripts and USB sticks. Saves itself every turn.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'si gioca col pollice o da tastiera', 'en' => 'thumb or keyboard'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'tetris.html', 'icon' => '../assets/tetris/icon.svg',
        'name' => ['it' => 'Tetris', 'en' => 'Tetris'],
        'line' => ['it' => 'I pezzi cadono, tu completi le righe: livelli sempre più veloci, anteprima e caduta veloce.',
                   'en' => 'The pieces fall, you complete the lines: faster levels, next-piece preview and hard drop.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'tastiera o tasti sullo schermo', 'en' => 'keyboard or on-screen buttons'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'forza4.html', 'icon' => '../assets/forza4/icon.svg',
        'name' => ['it' => 'Forza 4', 'en' => 'Connect Four'],
        'line' => ['it' => 'Quattro dischi in fila per vincere: contro il computer (tre livelli) o in due sullo stesso schermo.',
                   'en' => 'Four discs in a row to win: against the computer (three levels) or two players on one screen.'],
        'who'  => ['it' => '1–2 giocatori', 'en' => '1–2 players'],
        'how'  => ['it' => 'senza account', 'en' => 'no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'impiccato.html', 'icon' => '../assets/impiccato/icon.svg',
        'name' => ['it' => 'Impiccato', 'en' => 'Hangman'],
        'line' => ['it' => 'Indovina la parola italiana prima di finire le vite: animali, cibo, città, scuola, oggetti.',
                   'en' => 'Guess the Italian word before you run out of lives: animals, food, cities, school, objects.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'serie di vittorie, senza account', 'en' => 'win streaks, no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'simon.html', 'icon' => '../assets/simon/icon.svg',
        'name' => ['it' => 'Simon', 'en' => 'Simon'],
        'line' => ['it' => 'Guarda la sequenza di luci e suoni e ripetila: ogni turno una in più.',
                   'en' => 'Watch the sequence of lights and sounds and repeat it: one more each round.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'con o senza suono', 'en' => 'with or without sound'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'memory.html', 'icon' => '../assets/memory/icon.svg',
        'name' => ['it' => 'Memory', 'en' => 'Memory'],
        'line' => ['it' => 'Trova tutte le coppie con meno mosse possibile: tre livelli e record personali.',
                   'en' => 'Find all the pairs in as few moves as you can: three levels and personal bests.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'senza account', 'en' => 'no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'dogana.html', 'icon' => '../assets/dogana/icon.svg',
        'name' => ['it' => 'Controllo passaporti', 'en' => 'Passport Control'],
        'line' => ['it' => 'Sei il viaggiatore al banco di un aeroporto immaginario: rispondi all\'agente e mostra il documento giusto. Anche per allenare l\'inglese.',
                   'en' => 'You are the traveller at a fictional airport desk: answer the officer and show the right document. Good English practice too.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'senza account', 'en' => 'no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'catena.html', 'icon' => '../assets/catena/icon.svg',
        'name' => ['it' => 'Wikisprint', 'en' => 'Wikisprint'],
        'line' => ['it' => 'Da una voce innocua a un disastro storico cliccando solo i link degli articoli veri della Wikipedia offline, prima del rivale.',
                   'en' => 'From a harmless article to a historic disaster by clicking only the links of the real offline Wikipedia articles, before the rival.'],
        'who'  => ['it' => '1-8 giocatori', 'en' => '1-8 players'],
        'how'  => ['it' => 'senza account', 'en' => 'no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'tris.html', 'icon' => '../assets/tris/icon.svg',
        'name' => ['it' => 'Tris', 'en' => 'Tic-tac-toe'],
        'line' => ['it' => 'Contro il computer (facile, medio o imbattibile) o in due sullo stesso schermo.',
                   'en' => 'Against the computer (easy, medium or unbeatable) or two players on one screen.'],
        'who'  => ['it' => '1–2 giocatori', 'en' => '1–2 players'],
        'how'  => ['it' => 'senza account', 'en' => 'no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'snake.html', 'icon' => '../assets/snake/icon.svg',
        'name' => ['it' => 'Snake', 'en' => 'Snake'],
        'line' => ['it' => 'Mangia, cresci e non toccare i muri né te stesso. Più mangi, più corri.',
                   'en' => 'Eat, grow and do not touch the walls or yourself. The more you eat, the faster it gets.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'frecce o scorrimento', 'en' => 'arrow keys or swipe'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'difesa.html', 'icon' => '../assets/difesa/icon.svg',
        'name' => ['it' => 'Difendi il server', 'en' => 'Defend the server'],
        'line' => ['it' => 'Tower defense: costruisci firewall, antivirus e IDS per fermare i virus prima che arrivino al nucleo. 30 ondate.',
                   'en' => 'Tower defense: build firewalls, antivirus and IDS towers to stop the viruses before they reach the core. 30 waves.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'a partite lunghe, senza account', 'en' => 'longer games, no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'vuln.html', 'icon' => '../assets/vuln/icon.svg',
        'name' => ['it' => 'Trova la vulnerabilità', 'en' => 'Spot the bug'],
        'line' => ['it' => 'Un pezzo di codice, una riga vulnerabile: SQL injection, XSS, path traversal... Trovala e leggi la correzione.',
                   'en' => 'A piece of code, one vulnerable line: SQL injection, XSS, path traversal... Find it and read the fix.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => '10 round, per chi studia informatica', 'en' => '10 rounds, for computer science students'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'phishing.html', 'icon' => '../assets/phishing/icon.svg',
        'name' => ['it' => 'Phishing o no?', 'en' => 'Phish or not?'],
        'line' => ['it' => 'E-mail, SMS e chat finte: phishing o legittimo? Guarda il dominio, il link vero e cosa ti chiedono.',
                   'en' => 'Fake e-mails, texts and chats: phishing or legit? Check the domain, the real link and what they ask for.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => '10 messaggi, ognuno spiegato', 'en' => '10 messages, each one explained'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'vita.html', 'icon' => '../assets/vita/icon.svg',
        'name' => ['it' => 'Gioco della vita', 'en' => 'Game of Life'],
        'line' => ['it' => 'Disegna le cellule e guardale nascere e morire secondo le regole di Conway. Con alianti, pulsar e un cannone.',
                   'en' => 'Draw cells and watch them be born and die by Conway\'s rules. With gliders, a pulsar and a glider gun.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'senza fretta, senza account', 'en' => 'no rush, no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'dueamila.html', 'icon' => '../assets/dueamila/icon.svg',
        'name' => ['it' => '2048', 'en' => '2048'],
        'line' => ['it' => 'Scorri per unire i numeri uguali e arriva a 2048. Frecce, tasti W A S D o dito sulla griglia.',
                   'en' => 'Slide to merge equal numbers and reach 2048. Arrow keys, W A S D or a finger on the grid.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'record personale, senza account', 'en' => 'personal best, no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'minato.html', 'icon' => '../assets/minato/icon.svg',
        'name' => ['it' => 'Campo minato', 'en' => 'Minesweeper'],
        'line' => ['it' => 'Tre livelli, bandierine, tocco lungo sul telefono e frecce sulla tastiera. Il primo clic è sempre sicuro.',
                   'en' => 'Three levels, flags, long-press on a phone and arrow keys on a keyboard. The first click is always safe.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'record personali, senza account', 'en' => 'personal bests, no account'],
    ],
    [
        'group' => 'solo', 'look' => 'breach', 'href' => 'hack.php', 'icon' => '⌗',
        'name' => ['it' => 'Node Breach', 'en' => 'Node Breach'],
        'line' => ['it' => 'Trova la sequenza esadecimale nella griglia prima che scada il tempo.',
                   'en' => 'Find the hex sequence in the grid before time runs out.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'manche da 15 secondi', 'en' => '15-second rounds'],
    ],
    [
        'group' => 'solo', 'look' => 'vault', 'href' => 'vault.php', 'icon' => '⚿',
        'name' => ['it' => 'ARG Vault', 'en' => 'ARG Vault'],
        'line' => ['it' => 'Le chiavi sono nascoste in giro per il sito. Trovale e apri i file riservati.',
                   'en' => 'The keys are hidden around the site. Find them and open the classified files.'],
        'who'  => ['it' => '1 giocatore', 'en' => '1 player'],
        'how'  => ['it' => 'caccia al tesoro, senza fretta', 'en' => 'a treasure hunt, no rush'],
    ],
];

$GROUPS = [
    'friends' => ['it' => 'Giochi in gruppo', 'en' => 'Group games'],
    'solo'    => ['it' => 'Giochi da solo', 'en' => 'Solo games'],
];
$view = isset($GROUPS[$_GET['g'] ?? '']) ? $_GET['g'] : '';
/** Good first games, shown on the start page. */
$PICKS = ['spia', 'nonhomai', 'lupus', 'parola', 'tetris', 'catena'];
$other = $lang === 'it' ? 'en' : 'it';

// The shelves are grouped by kind of game (not by the order they were added). A game missing here goes to "other".
$KINDS = [
    'bluff'   => ['it' => 'Bluff e ruoli segreti', 'en' => 'Bluff and secret roles'],
    'talk'    => ['it' => 'Chiacchiere e risate', 'en' => 'Talk and laughs'],
    'action'  => ['it' => 'Azione e squadre', 'en' => 'Action and teams'],
    'quiz'    => ['it' => 'Domande e parole', 'en' => 'Questions and words'],
    'cards'   => ['it' => 'Carte e tavolo', 'en' => 'Cards and table'],
    'table'   => ['it' => 'Punti e sorteggi', 'en' => 'Scores and draws'],
    'arcade'  => ['it' => 'Arcade e riflessi', 'en' => 'Arcade and reflexes'],
    'puzzle'  => ['it' => 'Rompicapi', 'en' => 'Puzzles'],
    'other'   => ['it' => 'Altro', 'en' => 'Other'],
];
$KIND_OF = [
    'spia' => 'bluff', 'lupus' => 'bluff', 'undercover' => 'bluff', 'bugiardo' => 'bluff',
    'nonhomai' => 'talk', 'dieci' => 'talk', 'storia' => 'talk', 'probabile' => 'talk', 'preferiresti' => 'talk', 'obbligo' => 'talk', 'bingo' => 'talk', 'nomi' => 'quiz', 'quizlive' => 'quiz',
    'bomba' => 'action', 'codenames' => 'action', 'mimo' => 'action', 'proibita' => 'action', 'scommessa' => 'action',
    'botola' => 'quiz', 'indovina' => 'quiz', 'bandiere' => 'quiz', 'inventato' => 'quiz', 'parola' => 'quiz', 'impiccato' => 'quiz', 'vuln' => 'quiz', 'phishing' => 'quiz', 'subnet' => 'quiz', 'dogana' => 'quiz', 'catena' => 'quiz',
    'cucu' => 'cards', 'desktop' => 'cards', 'solitario' => 'cards', 'blackjack' => 'cards',
    'segnapunti' => 'table', 'sorteggio' => 'table',
    'skillcheck' => 'arcade', 'simon' => 'arcade', 'snake' => 'arcade', 'tetris' => 'arcade', 'difesa' => 'arcade', 'dungeon' => 'arcade', 'hack' => 'arcade',
    'dueamila' => 'puzzle', 'minato' => 'puzzle', 'vita' => 'puzzle', 'memory' => 'puzzle', 'forza4' => 'puzzle', 'tris' => 'puzzle', 'vault' => 'puzzle',
];
/** id (file name without extension), kind, and the player range read from the English "who" text ("3–20 players", "2 or more players"). */
function gameMeta(array $g, array $kindOf): array {
    $id = pathinfo($g['href'], PATHINFO_FILENAME);
    preg_match_all('/\d+/', $g['who']['en'], $m);
    $n = array_map('intval', $m[0]);
    $min = $n[0] ?? 1;
    $max = str_contains($g['who']['en'], 'more') ? 99 : ($n ? end($n) : $min);
    $one = (bool)preg_match('/one phone to pass|one to pass|one phone in the middle/', $g['how']['en']);   // playable with a single phone
    return ['id' => $id, 'kind' => $kindOf[$id] ?? 'other', 'min' => $min, 'max' => $max, 'one' => $one];
}

function gameIcon(array $g): void {
    if (str_contains($g['icon'], '/')): ?><img class="icon" src="<?= htmlspecialchars($g['icon']) ?>?v=2" alt="" width="56" height="56" loading="lazy"><?php
    else: ?><span class="icon glyph" aria-hidden="true"><?= htmlspecialchars($g['icon']) ?></span><?php endif;
}

function gameBox(array $g, callable $T, array $meta): void { ?>
    <div class="cell" data-id="<?= htmlspecialchars($meta['id']) ?>" data-kind="<?= $meta['kind'] ?>" data-one="<?= (int)$meta['one'] ?>" data-min="<?= $meta['min'] ?>" data-max="<?= $meta['max'] ?>" data-name="<?= htmlspecialchars(mb_strtolower($g['name']['it'] . ' ' . $g['name']['en'] . ' ' . $g['line']['it'] . ' ' . $g['line']['en'])) ?>">
    <button type="button" class="fav" hidden aria-pressed="false" data-label="<?= htmlspecialchars($T($g['name'])) ?>">☆</button>
    <a class="box <?= htmlspecialchars($g['look']) ?>" href="<?= htmlspecialchars($g['href']) ?>">
        <span class="lid">
            <?php gameIcon($g); ?>
            <span class="name"><?= $T($g['name']) ?></span>
        </span>
        <span class="line"><?= $T($g['line']) ?></span>
        <span class="facts"><b><?= $T($g['who']) ?></b><span><?= $T($g['how']) ?></span></span>
    </a>
    </div>
<?php }
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#16141c">
    <?php $title = ($view ? $GROUPS[$view][$lang] : ($lang === 'it' ? 'Giochi' : 'Games')) . ' — Talvera · vector-box'; ?>
    <title><?= $title ?></title>
    <?= socialMeta($title, $lang === 'it'
        ? 'Giochi da festa da fare con il telefono (Chi è la spia?, Lupus, Non ho mai…) e giochi da soli, gratis nel browser.'
        : 'Party games to play with your phone (Who’s the spy?, Lupus, Never have I ever…) and solo games, free in the browser.',
        '/pages/giochi.php' . ($view ? '?g=' . $view : '')) ?>
    <link rel="icon" href="../assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <link rel="stylesheet" href="../css/giochi.css?v=<?= filemtime(__DIR__ . '/../css/giochi.css') ?>">
    <link rel="manifest" href="../assets/giochi/manifest.json">
    <link rel="apple-touch-icon" href="../assets/giochi/icon-192.png">
    <?= adsScriptTag() ?>
    <script src="../js/offline.js?v=<?= filemtime(__DIR__ . '/../js/offline.js') ?>" defer></script>
    <script src="../js/csrf.js?v=<?= filemtime(__DIR__ . '/../js/csrf.js') ?>" defer></script>
    <script src="../js/giochi.js?v=<?= filemtime(__DIR__ . '/../js/giochi.js') ?>" defer></script>
</head>
<body class="shelf-page games-page">
    <header class="top">
        <?php if ($view): ?><a class="home" href="giochi.php">← <?= $lang === 'it' ? 'Giochi' : 'Games' ?></a><?php else: ?><a class="home" href="../index.php">vector-box</a><?php endif; ?>
        <a class="lang" href="?<?= $view ? 'g=' . $view . '&amp;' : '' ?>lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
    </header>

    <main class="wrap">
        <?php $it = $lang === 'it'; ?>
        <?php if (!$view): ?>
        <h1><?= $it ? 'Giochi' : 'Games' ?></h1>
        <p class="lead"><?= $it ? 'Gratis, dal browser, senza account.' : 'Free, in the browser, no account.' ?></p>

        <div class="ways">
            <?php $count = array_count_values(array_column(array_filter($GAMES, fn($g) => gameMeta($g, $KIND_OF)['kind'] !== 'table'), 'group')); ?>
            <a class="way friends" href="?g=friends"><b><?= $it ? 'Siamo in gruppo' : 'We are a group' ?></b><span><?= $it ? $count['friends'] . ' giochi per la stessa stanza, col telefono' : $count['friends'] . ' games for the same room, with a phone' ?></span></a>
            <a class="way solo" href="?g=solo"><b><?= $it ? 'Gioco da solo' : 'I play alone' ?></b><span><?= $it ? $count['solo'] . ' giochi veloci, rompicapi e sfide' : $count['solo'] . ' quick games, puzzles and challenges' ?></span></a>
            <form class="way code" id="code" action="spia.html">
                <label for="room"><b><?= $it ? 'Ho un codice' : 'I have a code' ?></b><span><?= $it ? 'Le 4 lettere sul telefono di chi ti invita' : 'The 4 letters on the phone of who invites you' ?></span></label>
                <div class="code-row"><input id="room" name="room" maxlength="4" pattern="[A-Za-z]{4}" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" title="<?= $it ? '4 lettere' : '4 letters' ?>">
                <button type="submit"><?= $it ? 'Entra' : 'Join' ?></button></div>
                <p id="code-msg" role="alert"></p>
            </form>
        </div>

        <section class="group mine" id="mine" hidden><h2><?= $it ? 'Continua a giocare' : 'Keep playing' ?></h2><ul class="az"></ul></section>

        <section class="group">
            <h2><?= $it ? 'Per iniziare' : 'Good to start with' ?></h2>
            <div class="boxes">
                <?php foreach ($PICKS as $id) foreach ($GAMES as $g) if (($mt = gameMeta($g, $KIND_OF))['id'] === $id) gameBox($g, $T, $mt); ?>
            </div>
        </section>
        <?= adsSlot('ADSENSE_SLOT_GAMES', $lang) ?>

        <section class="group" id="all">
            <h2><?= $it ? 'Tutti i giochi, dalla A alla Z' : 'All the games, A to Z' ?></h2>
            <div class="tools" id="tools" hidden role="search">
                <label class="srch"><span class="sr"><?= $it ? 'Cerca un gioco' : 'Search a game' ?></span>
                    <input type="search" id="q" placeholder="<?= $it ? 'Cerca un gioco…' : 'Search a game…' ?>" autocomplete="off"></label>
            </div>
            <ul class="az" id="az">
                <?php $az = $GAMES; usort($az, fn($a, $b) => strcasecmp($a['name'][$lang], $b['name'][$lang]));
                foreach ($az as $g): ?><li data-id="<?= htmlspecialchars(gameMeta($g, $KIND_OF)['id']) ?>" data-name="<?= htmlspecialchars(mb_strtolower($g['name']['it'] . ' ' . $g['name']['en'])) ?>"><a href="<?= htmlspecialchars($g['href']) ?>"><?php gameIcon($g); ?><span><?= $T($g['name']) ?></span></a></li>
                <?php endforeach; ?>
            </ul>
            <p class="none" id="none" hidden><?= $it ? 'Nessun gioco con questo nome.' : 'No game with this name.' ?></p>
        </section>

        <?php else: ?>
        <h1><?= $T($GROUPS[$view]) ?></h1>
        <?php if ($view === 'solo'): ?><p class="lead"><a href="classifiche.php"><?= $it ? 'Classifiche' : 'Leaderboards' ?></a></p><?php endif; ?>

        <form class="tools" id="tools" hidden role="search">
            <?php if ($view === 'friends'): ?>
            <div class="num"><label for="n"><?= $it ? 'Quanti siete?' : 'How many of you?' ?></label>
                <div class="step"><button type="button" data-step="-1" aria-label="<?= $it ? 'Uno in meno' : 'One less' ?>">−</button><input type="number" id="n" min="1" max="20" inputmode="numeric" placeholder="–"><button type="button" data-step="1" aria-label="<?= $it ? 'Uno in più' : 'One more' ?>">+</button></div></div>
            <button type="button" class="chip" id="one" aria-pressed="false"><?= $it ? 'Abbiamo un solo telefono' : 'We have only one phone' ?></button>
            <?php endif; ?>
            <label class="srch"><span class="sr"><?= $it ? 'Cerca un gioco' : 'Search a game' ?></span>
                <input type="search" id="q" placeholder="<?= $it ? 'Cerca un gioco…' : 'Search a game…' ?>" autocomplete="off"></label>
            <button type="button" class="surprise" id="surprise">🎲 <?= $it ? 'Scegli tu' : 'Pick for me' ?></button>
            <p class="pick" id="pick" role="status" aria-live="polite"></p>
        </form>
        <?php $shelves = [];
        foreach ($GAMES as $g) if ($g['group'] === $view) { $mt = gameMeta($g, $KIND_OF); $shelves[$mt['kind']][] = [$g, $mt]; }
        $shelves = array_replace(array_intersect_key($KINDS, $shelves), $shelves); ?>
        <nav class="kinds" aria-label="<?= $it ? 'Tipi di gioco' : 'Kinds of game' ?>">
            <?php foreach ($shelves as $key => $_): ?><a href="#k-<?= $key ?>"><?= $T($KINDS[$key]) ?></a><?php endforeach; ?>
        </nav>
        <?php $first = true; foreach ($shelves as $key => $mine):
            if (!$first) echo adsSlot('ADSENSE_SLOT_GAMES', $lang); $first = false; ?>
            <section class="group" id="k-<?= $key ?>" data-kind="<?= $key ?>">
                <h2><?= $T($KINDS[$key]) ?></h2>
                <div class="boxes">
                    <?php foreach ($mine as [$g, $mt]) gameBox($g, $T, $mt); ?>
                </div>
            </section>
        <?php endforeach; ?>
        <p class="none" id="none" hidden><?= $it ? 'Nessun gioco così: togli qualche filtro.' : 'No game like that: remove a filter.' ?></p>
        <?php endif; ?>
    </main>

    <footer class="foot">
        <?php if (donationsOn()): ?><a href="dona.php">☕ <?= $lang === 'it' ? 'Offrimi un caffè' : 'Buy me a coffee' ?></a><?php endif; ?>
        <a href="ads.php"><?= $lang === 'it' ? 'Supporta vector-box' : 'Support vector-box' ?></a>
        <a href="progetto.php"><?= $lang === 'it' ? 'Il progetto' : 'About the project' ?></a>
        <?= articlesLinks('', $lang) ?>
        <a href="privacy.php">Privacy</a>
        <a href="sicurezza.php"><?= $lang === 'it' ? 'Sicurezza' : 'Security' ?></a>
        <?= adsCookieLink($lang) ?>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener"><?= $lang === 'it' ? 'Codice sorgente' : 'Source code' ?></a>
        <a href="../index.php"><?= $lang === 'it' ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
