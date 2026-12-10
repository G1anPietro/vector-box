<?php
// public/pages/poker.php — Texas Hold'em on a green table: lobby (public rooms, join by code, create), the table, the leaderboard.
// Data: api/poker.php (rooms/state/join/deal/play/leave/create_room) and api/poker_leaderboard.php; drawn by js/poker.js.
require_once __DIR__ . '/../includes/head.php';

$lang = pageLang();
$it = $lang === 'it';
$other = $it ? 'en' : 'it';
$h = fn(string $s) => htmlspecialchars($s);
$v = fn(string $f) => (int)@filemtime(__DIR__ . '/../' . $f);   // every file the page loads is in its own ?v=, csrf.js too
$title = $it ? 'Poker — Talvera · vector-box' : 'Poker — Talvera · vector-box';
$S = [   // the texts the script needs
    'room' => tt('Room', 'Stanza'), 'code' => tt('Code', 'Codice'), 'pot' => tt('Pot', 'Piatto'),
    'WAITING' => tt('Waiting', 'In attesa'), 'FLOP' => tt('Flop', 'Flop'), 'TURN' => tt('Turn', 'Turn'),
    'RIVER' => tt('River', 'River'), 'SHOWDOWN' => tt('Showdown', 'Showdown'),
    'folded' => tt('folded', 'passato'), 'bot' => 'BOT', 'you' => tt('you', 'tu'),
    'yourturn' => tt('Your turn', 'Tocca a te'), 'waitturn' => tt('Waiting for the others…', 'Aspetto gli altri…'),
    'nocards' => tt('No cards yet', 'Ancora niente carte'), 'empty' => tt('Nobody at the table', 'Nessuno al tavolo'),
    'norooms' => tt('No public rooms yet: create one.', 'Nessuna stanza pubblica: creane una.'),
    'players' => tt('players', 'giocatori'), 'bots' => tt('bots', 'bot'), 'join' => tt('Join', 'Entra'),
    'notfound' => tt('Room not found.', 'Stanza non trovata.'), 'fail' => tt('Something went wrong, try again.', 'Qualcosa è andato storto, riprova.'),
    'loading' => tt('Loading…', 'Carico…'), 'lbfail' => tt('Could not load the leaderboard.', 'Classifica non disponibile.'),
    'nohands' => tt('No hands played yet.', 'Nessuna mano giocata.'), 'player' => tt('Player', 'Giocatore'),
    'won' => tt('Won', 'Vinte'), 'crwon' => tt('Chips won', 'Fiches vinte'),
    'biggest' => tt('Your biggest pot', 'Il tuo piatto più grande'), 'copied' => tt('Link copied', 'Link copiato'),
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
    <link rel="stylesheet" href="../css/giochi.css?v=5">
    <link rel="stylesheet" href="../css/poker.css?v=<?= $v('css/poker.css') ?>">
    <script src="../js/csrf.js?v=<?= $v('js/csrf.js') ?>"></script>
    <script src="../js/poker.js?v=<?= $v('js/poker.js') ?>" defer></script>
</head>
<body class="shelf-page pk-page">
    <header class="top">
        <a class="home" href="giochi.php">← <?= $it ? 'Giochi' : 'Games' ?></a>
        <a class="lang" href="?lang=<?= $other ?>" hreflang="<?= $other ?>"><?= strtoupper($other) ?></a>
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
</body>
</html>
