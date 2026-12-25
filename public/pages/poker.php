<?php
// public/pages/poker.php — Texas Hold'em on a green table: lobby (public rooms, join by code, create), the table, the leaderboard.
// Data: api/poker.php (rooms/state/join/deal/play/leave/create_room) and api/poker_leaderboard.php; drawn by js/poker.js.
require_once __DIR__ . '/../includes/head.php';

$lang = pageLang();
$it = $lang === 'it';
$h = fn(string $s) => htmlspecialchars($s);
$v = fn(string $f) => (int)@filemtime(__DIR__ . '/../' . $f);   // every file the page loads is in its own ?v=, csrf.js too
$title = $it ? 'Poker — Talvera · vector-box' : 'Poker — Talvera · vector-box';
$S = [   // the texts the script needs
    'room' => tt('Room', 'Stanza'), 'code' => tt('Code', 'Codice'), 'pot' => tt('Pot', 'Piatto'),
    'WAITING' => tt('Waiting', 'In attesa'), 'FLOP' => tt('Flop', 'Flop'), 'TURN' => tt('Turn', 'Turn'),
    'RIVER' => tt('River', 'River'), 'SHOWDOWN' => tt('Showdown', 'Showdown'),
    'folded' => tt('folded', 'passato'), 'bot' => 'BOT', 'you' => tt('you', 'tu'),
    'yourturn' => tt('Your turn', 'Tocca a te'), 'waitturn' => tt('It is {w}’s turn', 'Tocca a {w}'),
    'nocards' => tt('No cards yet', 'Ancora niente carte'), 'empty' => tt('Nobody at the table', 'Nessuno al tavolo'),
    'norooms' => tt('No public rooms yet: create one.', 'Nessuna stanza pubblica: creane una.'),
    'players' => tt('players', 'giocatori'), 'bots' => tt('bots', 'bot'), 'join' => tt('Join', 'Entra'),
    'notfound' => tt('Room not found.', 'Stanza non trovata.'), 'fail' => tt('Something went wrong, try again.', 'Qualcosa è andato storto, riprova.'),
    'loading' => tt('Loading…', 'Carico…'), 'lbfail' => tt('Could not load the leaderboard.', 'Classifica non disponibile.'),
    'nohands' => tt('No hands played yet.', 'Nessuna mano giocata.'), 'player' => tt('Player', 'Giocatore'),
    'won' => tt('Won', 'Vinte'), 'crwon' => tt('Chips won', 'Fiches vinte'),
    'biggest' => tt('Your biggest pot', 'Il tuo piatto più grande'), 'copied' => tt('Link copied', 'Link copiato'),
    'callword' => tt('Call', 'Vedi'), 'checkword' => tt('Check', 'Check'),
    'nexthand' => tt('A hand is running: you play from the next one.', 'C’è una mano in corso: giochi dalla prossima.'),
    'covered' => tt('Face-down card', 'Carta coperta'), 'offline' => tt('No connection: trying again…', 'Nessuna connessione: riprovo…'),
    'w_fold' => tt('{w} wins {n} chips: everyone else folded.', '{w} vince {n} fiches: gli altri hanno passato.'),
    'w_zero' => tt('{w} wins, but the pot is empty: nobody had bet.', '{w} vince, ma il piatto è vuoto: nessuno aveva puntato.'),
    'w_hand' => tt('{w} wins {n} chips: {h}.', '{w} vince {n} fiches: {h}.'), 'w_split' => tt('{w} split {n} chips: {h}.', '{w} si dividono {n} fiches: {h}.'),
    'hands' => ['high card' => tt('high card', 'carta alta'), 'pair' => tt('a pair', 'coppia'), 'two pair' => tt('two pair', 'doppia coppia'), 'three of a kind' => tt('three of a kind', 'tris'),
        'straight' => tt('a straight', 'scala'), 'flush' => tt('a flush', 'colore'), 'full house' => tt('a full house', 'full'), 'four of a kind' => tt('four of a kind', 'poker'), 'straight flush' => tt('a straight flush', 'scala reale')],
    'err' => [   // the errors of api/poker.php
        'Too many rooms created, try later.' => tt('Too many rooms created, try later.', 'Troppe stanze create: riprova più tardi.'),
        'Invalid room name.' => tt('The name needs letters or digits (a-z, 0-9).', 'Il nome deve avere lettere o cifre (a-z, 0-9).'),
        'Room name or code already taken.' => tt('Name already taken: choose another one.', 'Nome già usato: scegline un altro.'),
        'Table is full.' => tt('The table is full: you can only watch.', 'Il tavolo è pieno: puoi solo guardare.'),
        'Join the table first.' => tt('You are not at the table: leave and join again.', 'Non sei più al tavolo: esci e rientra.'),
        'A hand is already in progress.' => tt('A hand is already running.', 'C’è già una mano in corso.'),
        'At least 2 players required.' => tt('It takes at least 2 players: send the link to a friend, or create a table with bots.', 'Servono almeno 2 giocatori: manda il link a un amico o crea un tavolo con i bot.'),
        'Too many actions, slow down.' => tt('Too fast: wait a moment.', 'Troppo veloce: aspetta un momento.'),
    ],
    'guestnote' => tt('Guests can play, but only accounts enter the leaderboard.', 'Gli ospiti possono giocare, ma in classifica entrano solo gli account.'),
];
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#0c3b27">
    <title><?= $h($title) ?></title>
    <?= socialMeta($title, $it ? 'Texas Hold’em a fiches finte: stanze con codice, bot per riempire il tavolo e classifica.'
                               : 'Texas Hold’em with play chips: rooms with a code, bots to fill the table and a leaderboard.', '/pages/poker.php') ?>
    <link rel="stylesheet" href="../css/poker.css?v=<?= $v('css/poker.css') ?>">
    <script src="../js/csrf.js?v=<?= $v('js/csrf.js') ?>"></script>
    <script src="../js/i18n.js?v=<?= $v('js/i18n.js') ?>"></script>
    <script src="../js/poker.js?v=<?= $v('js/poker.js') ?>" defer></script>
</head>
<body class="shelf-page pk-page">
    <header class="top">
        <a class="home" href="giochi.php?g=friends">← <?= $it ? 'Giochi' : 'Games' ?></a>
        <span id="vb-lang"></span>
    </header>
    <script type="application/json" id="pk-i18n"><?= json_encode($S, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>

    <main class="wrap">
        <h1>Poker</h1>
        <p class="lead"><?= $it ? 'Texas Hold’em a fiches finte. Entra in una stanza, apri un tavolo privato con un codice da dare agli amici, o riempi i posti con i bot.'
                                : 'Texas Hold’em with play chips. Join a room, open a private table with a code for your friends, or fill the seats with bots.' ?></p>

        <section id="pk-lobby">
            <div class="pk-cols">
                <div class="pk-panel">
                    <h2><?= $it ? 'Stanze pubbliche' : 'Public rooms' ?></h2>
                    <ul id="pk-rooms" class="pk-rooms" aria-live="polite"></ul>
                </div>
                <div class="pk-panel">
                    <h2><?= $it ? 'Entra con un codice' : 'Join with a code' ?></h2>
                    <form id="pk-join-form" class="pk-row">
                        <input id="pk-join-code" maxlength="24" autocomplete="off" placeholder="<?= $it ? 'Codice o nome stanza' : 'Code or room name' ?>" aria-label="<?= $it ? 'Codice stanza' : 'Room code' ?>">
                        <button type="submit"><?= $it ? 'Entra' : 'Join' ?></button>
                    </form>
                    <h2><?= $it ? 'Crea una stanza' : 'Create a room' ?></h2>
                    <form id="pk-create-form" class="pk-col">
                        <input id="pk-create-name" maxlength="24" autocomplete="off" required placeholder="<?= $it ? 'Nome del tavolo' : 'Table name' ?>" aria-label="<?= $it ? 'Nome del tavolo' : 'Table name' ?>">
                        <label class="pk-row"><?= $it ? 'Bot' : 'Bots' ?>
                            <select id="pk-create-bots"><option>0</option><option selected>1</option><option>2</option><option>3</option></select>
                        </label>
                        <label class="pk-row"><input type="checkbox" id="pk-create-private"> <?= $it ? 'Privata (codice casuale)' : 'Private (random code)' ?></label>
                        <button type="submit"><?= $it ? 'Crea e siediti' : 'Create and sit' ?></button>
                    </form>
                    <p id="pk-msg" class="pk-msg" role="status"></p>
                </div>
            </div>
            <div class="pk-panel">
                <h2><?= $it ? 'Classifica' : 'Leaderboard' ?></h2>
                <div id="pk-board" class="pk-board"></div>
            </div>
        </section>

        <section id="pk-game" hidden>
            <div class="pk-bar">
                <span id="pk-title"></span>
                <button type="button" id="pk-share" class="pk-ghost"><?= $it ? 'Copia link' : 'Copy link' ?></button>
                <button type="button" id="pk-leave" class="pk-ghost pk-danger"><?= $it ? 'Esci' : 'Leave' ?></button>
            </div>
            <div class="pk-table">
                <div class="pk-pot"><?= $it ? 'Piatto' : 'Pot' ?>: <b id="pk-pot">0</b></div>
                <div id="pk-community" class="pk-cards"></div>
                <p id="pk-winner" class="pk-winner" role="status" hidden></p>
            </div>
            <div id="pk-seats" class="pk-seats"></div>
            <p id="pk-turn" class="pk-turn" role="status"></p>
            <p id="pk-note" class="pk-msg" role="status"></p>
            <div class="pk-actions">
                <button type="button" id="pk-deal"><?= $it ? 'Dai le carte' : 'Deal' ?></button>
                <button type="button" id="pk-fold" class="pk-danger"><?= $it ? 'Passa' : 'Fold' ?></button>
                <button type="button" id="pk-call"><?= $it ? 'Vedi / Check' : 'Call / Check' ?></button>
                <span class="pk-row"><input type="number" id="pk-bet" value="40" min="10" step="10" aria-label="<?= $it ? 'Importo del rilancio' : 'Raise amount' ?>"><button type="button" id="pk-raise"><?= $it ? 'Rilancia' : 'Raise' ?></button></span>
            </div>
        </section>
    </main>

    <footer class="foot">
        <a href="giochi.php"><?= $it ? 'Tutti i giochi' : 'All games' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
    <section class="vb-guide" aria-labelledby="vbg-h">
      <div class="g-en" lang="en">
        <p class="vb-idea"><a href="idee.php?g=poker">Got an idea for this game? Tell me</a></p>
        <h2 id="vbg-h">How to play Poker</h2>
        <p>This is Texas Hold'em, the best known kind of poker, played with play chips only: there is no real money. You sit at a table with up to three other seats, which can be taken by friends or by bots. Everyone gets two private cards, and five shared cards are turned up on the table. The best five-card hand wins the pot.</p>
        <h3>How a hand works here</h3>
        <ul>
          <li>Join a public room, enter a room code, or create your own table. A private table gets a random code that you can share with friends. Each table has four seats, and you can add up to three bots to fill them.</li>
          <li>Press Deal. Every player gets two face-down cards, and the first three shared cards, the flop, are already on the table. This version has no blinds: the first bet to match is 20.</li>
          <li>On your turn you can fold, which means giving up the hand, call or check, which means matching the current bet or staying in for free, or raise by the amount you type, with a minimum of 10.</li>
          <li>A betting round goes on until everyone still in the hand has acted and all bets are level: a raise makes everyone else answer it again. Then the turn card appears, then the river, with a new round each time. Nobody can raise above the smallest stack at the table.</li>
          <li>If you sit down while a hand is running, you wait for the next deal: no cards, no turn, and no say in that pot.</li>
          <li>At the showdown, the players still in the hand show their cards. The best hand takes the pot, and equal hands split it. If everyone else folds, the last player wins without showing.</li>
          <li>You start with 1000 chips. If you are down to less than 20 when a new hand begins, your stack is refilled to 1000.</li>
        </ul>
        <h3>Hand rankings</h3>
        <p>From the strongest to the weakest: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, one pair and high card. A straight is five cards in sequence, a flush is five cards of one suit, and a full house is three of a kind plus a pair. You use the best five cards out of your two and the five on the table. The ace can count high or low in a straight, so A-2-3-4-5 is allowed.</p>
        <h3>About the bots</h3>
        <p>The bots look only at their own two cards and the shared cards, never at yours. They judge how strong their hand is, compare it with the price of calling against the size of the pot, and then fold, call or raise, with an occasional bluff. They are not experts, but they are no longer pushovers. A bot gives up its seat when a person wants to join. Only people with an account enter the leaderboard: bots and guests never do, so a bot win scores nothing.</p>
        <h3>Strategy tips</h3>
        <ul>
          <li>Starting cards matter. Pairs and two high cards are strong, while low unconnected cards are weak.</li>
          <li>Because the flop is already visible, you can judge your hand right away. Fold when your cards and the table do not fit together and the bet keeps growing.</li>
          <li>Bots fold weak hands when the bet is big, so a large raise can win the pot on its own, but a bot that raises usually has something.</li>
          <li>Look at the shared cards for what others might hold: three of one suit means a flush is possible.</li>
          <li>Do not chase a hand just because you have already put chips in.</li>
        </ul>
        <h3>Did you know?</h3>
        <p>Texas Hold'em became the most popular poker game in the world, and it is the one used in most big tournaments. Its appeal is that everyone sees the same shared cards, so the game is about reading the situation and guessing what others hold. Here the chips are only for fun, and the leaderboard counts hands won and chips won for logged-in accounts. Guests can play but do not enter the leaderboard.</p>
      </div>
      <div class="g-it" lang="it">
        <p class="vb-idea"><a href="idee.php?g=poker">Hai un'idea per questo gioco? Dimmela</a></p>
        <h2>Come si gioca a Poker</h2>
        <p>Questo è il Texas Hold'em, il tipo di poker più conosciuto, giocato solo con fiches finte: non c'è denaro vero. Ti siedi a un tavolo con altri tre posti al massimo, occupati da amici o da bot. Ognuno riceve due carte private e sul tavolo vengono scoperte cinque carte comuni. La migliore combinazione di cinque carte vince il piatto.</p>
        <h3>Come funziona una mano qui</h3>
        <ul>
          <li>Entra in una stanza pubblica, inserisci il codice di una stanza oppure crea un tavolo tuo. Un tavolo privato ha un codice casuale da dare agli amici. Ogni tavolo ha quattro posti e puoi aggiungere fino a tre bot per riempirli.</li>
          <li>Premi "Dai le carte". Ogni giocatore riceve due carte coperte e le prime tre carte comuni, il flop, sono già sul tavolo. Questa versione non ha i bui: la prima puntata da pareggiare è 20.</li>
          <li>Al tuo turno puoi passare, cioè lasciare la mano, vedere o fare check, cioè pareggiare la puntata o restare gratis, oppure rilanciare dell'importo che scrivi, con un minimo di 10.</li>
          <li>Un giro di puntate continua finché tutti quelli ancora in gioco hanno agito e le puntate sono pari: un rilancio costringe tutti gli altri a rispondere di nuovo. Poi esce la quarta carta, il turn, e infine la quinta, il river, con un nuovo giro ogni volta. Nessuno può rilanciare oltre la scorta più piccola al tavolo.</li>
          <li>Se ti siedi mentre una mano è in corso, aspetti la prossima distribuzione: niente carte, niente turno e niente voce in quel piatto.</li>
          <li>Allo showdown i giocatori ancora in gioco mostrano le carte. La mano migliore prende il piatto e le mani uguali lo dividono. Se tutti gli altri passano, l'ultimo vince senza mostrare.</li>
          <li>Parti con 1000 fiches. Se all'inizio di una nuova mano ne hai meno di 20, la tua scorta viene riportata a 1000.</li>
        </ul>
        <h3>Valore delle mani</h3>
        <p>Dalla più forte alla più debole: scala reale, poker, full, colore, scala, tris, doppia coppia, coppia e carta alta. Una scala è formata da cinque carte in sequenza, un colore da cinque carte dello stesso seme e un full da un tris più una coppia. Si usano le cinque migliori carte tra le tue due e le cinque sul tavolo. L'asso può valere alto o basso in una scala, quindi A-2-3-4-5 è valida.</p>
        <h3>Sui bot</h3>
        <p>I bot guardano solo le loro due carte e quelle comuni, mai le tue. Valutano quanto è forte la loro mano, la confrontano con il prezzo per vedere rispetto al piatto, e poi passano, vedono o rilanciano, con un bluff ogni tanto. Non sono esperti, ma non sono più ingenui. Un bot cede il suo posto quando una persona vuole entrare. In classifica entrano solo gli account: bot e ospiti mai, quindi una vittoria di un bot non vale nulla.</p>
        <h3>Consigli di strategia</h3>
        <ul>
          <li>Le carte iniziali contano. Coppie e due carte alte sono forti, mentre carte basse e scollegate sono deboli.</li>
          <li>Poiché il flop è già visibile, puoi valutare subito la tua mano. Passa quando le tue carte e il tavolo non vanno d'accordo e la puntata continua a crescere.</li>
          <li>I bot passano le mani deboli quando la puntata è grossa, quindi un rilancio alto può vincere il piatto da solo, ma un bot che rilancia di solito ha qualcosa.</li>
          <li>Guarda le carte comuni per capire cosa potrebbero avere gli altri: tre carte dello stesso seme rendono possibile un colore.</li>
          <li>Non rincorrere una mano solo perché hai già messo delle fiches.</li>
        </ul>
        <h3>Lo sapevi?</h3>
        <p>Il Texas Hold'em è diventato il poker più popolare al mondo ed è quello usato nella maggior parte dei grandi tornei. Il suo fascino sta nel fatto che tutti vedono le stesse carte comuni, quindi il gioco consiste nel leggere la situazione e indovinare cosa hanno gli altri. Qui le fiches sono solo per divertimento, e la classifica conta mani vinte e fiches vinte per gli account con l'accesso. Gli ospiti possono giocare ma non entrano in classifica.</p>
      </div>
    </section>
</body>
</html>
