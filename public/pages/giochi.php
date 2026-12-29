<?php
// public/pages/giochi.php — every game on the site, as files in a window of the desk (css/scrivania.css).
// Three views: no ?g = the start (one question: in a group, alone, or with a room code) and the A-Z list; ?g=friends and ?g=solo = the shelves.
// To add a game, add an entry to includes/giochi-elenco.php.
define('VB_ADS_PAGE', true);
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/ads.php';
require_once __DIR__ . '/../includes/articoli.php';
require_once __DIR__ . '/../includes/termini.php';
require_once __DIR__ . '/../includes/scrivania.php';

$lang = pageLang();
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);

$GAMES = require __DIR__ . '/../includes/giochi-elenco.php';

$GROUPS = [
    'friends' => ['it' => 'Giochi in gruppo', 'en' => 'Group games'],
    'solo'    => ['it' => 'Giochi da solo', 'en' => 'Solo games'],
];
$view = isset($GROUPS[$_GET['g'] ?? '']) ? $_GET['g'] : '';
/** The six games at the top of the start page: the ones everybody plays most, then good first games while there are not enough. */
$PICKS = array_slice(array_unique([...mostPlayed(6), 'spia', 'nonhomai', 'lupus', 'parola', 'tetris', 'catena']), 0, 6);

// The shelves are grouped by kind of game (not by the order they were added). A game missing here goes to "other".
$KINDS = [
    'bluff'   => ['it' => 'Bluff e ruoli segreti', 'en' => 'Bluff and secret roles'],
    'talk'    => ['it' => 'Chiacchiere e risate', 'en' => 'Talk and laughs'],
    'action'  => ['it' => 'Azione e squadre', 'en' => 'Action and teams'],
    'daily'   => ['it' => 'Rompicapi del giorno', 'en' => 'Puzzles of the day'],
    'quiz'    => ['it' => 'Domande e parole', 'en' => 'Questions and words'],
    'cards'   => ['it' => 'Carte e tavolo', 'en' => 'Cards and table'],
    'table'   => ['it' => 'Utili in gruppo', 'en' => 'Handy when you are a group'],
    'arcade'  => ['it' => 'Arcade e riflessi', 'en' => 'Arcade and reflexes'],
    'puzzle'  => ['it' => 'Rompicapi', 'en' => 'Puzzles'],
    'other'   => ['it' => 'Altro', 'en' => 'Other'],
];
$KIND_OF = [
    'spia' => 'bluff', 'lupus' => 'bluff', 'undercover' => 'bluff', 'bugiardo' => 'bluff', 'dadi' => 'bluff',
    'nonhomai' => 'talk', 'conosci' => 'talk', 'domande' => 'talk', 'appuntamento' => 'talk', 'vergogna' => 'talk', 'processo' => 'talk', 'onda' => 'talk', 'scritto' => 'talk', 'missioni' => 'bluff', 'dieci' => 'talk', 'storia' => 'talk', 'probabile' => 'talk', 'preferiresti' => 'talk', 'obbligo' => 'talk', 'bingo' => 'talk', 'nomi' => 'quiz', 'quizlive' => 'quiz',
    'bomba' => 'action', 'codenames' => 'action', 'disegna' => 'action', 'telefono' => 'action', 'mimo' => 'action', 'nascondino' => 'action', 'navale' => 'action', 'proibita' => 'action', 'scommessa' => 'action',
    'botola' => 'quiz', 'indovina' => 'quiz', 'bandiere' => 'quiz', 'inventato' => 'quiz', 'impiccato' => 'quiz', 'vuln' => 'quiz', 'phishing' => 'quiz', 'subnet' => 'quiz', 'dogana' => 'quiz', 'catena' => 'quiz', 'vero' => 'quiz', 'altobasso' => 'quiz', 'detective' => 'quiz',
    'parola' => 'daily', 'cruciverba' => 'daily', 'nonogramma' => 'daily', 'sudoku' => 'daily', 'scacchi' => 'daily',
    'cucu' => 'cards', 'tavolo' => 'cards', 'poker' => 'cards', 'solitario' => 'cards', 'spider' => 'cards', 'freecell' => 'cards', 'blackjack' => 'cards', 'roulette' => 'cards',
    'segnapunti' => 'table', 'sorteggio' => 'table', 'spese' => 'table', 'quando' => 'table', 'pronostici' => 'table',
    'skillcheck' => 'arcade', 'simon' => 'arcade', 'snake' => 'arcade', 'tetris' => 'arcade', 'difesa' => 'arcade', 'dungeon' => 'arcade', 'cantina' => 'arcade', 'hack' => 'arcade',
    'dueamila' => 'puzzle', 'sokoban' => 'puzzle', 'minato' => 'puzzle', 'vita' => 'puzzle', 'memory' => 'puzzle', 'forza4' => 'puzzle', 'dama' => 'puzzle', 'tris' => 'puzzle', 'vault' => 'puzzle', 'scacchiera' => 'puzzle',
];
/** id (file name without extension), kind, and the player range read from the English "who" text ("3–20 players", "2 or more players", "up to 4"). */
function gameMeta(array $g, array $kindOf): array {
    $id = pathinfo($g['href'], PATHINFO_FILENAME);
    preg_match_all('/\d+/', $g['who']['en'], $m);
    $n = array_map('intval', $m[0]);
    $min = str_contains($g['who']['en'], 'up to') ? 1 : ($n[0] ?? 1);
    $max = str_contains($g['who']['en'], 'more') ? 99 : ($n ? end($n) : $min);
    $one = (bool)preg_match('/one phone (to pass|in)|one to pass/', $g['how']['en']);   // playable with a single phone
    return ['id' => $id, 'kind' => $kindOf[$id] ?? 'other', 'min' => $min, 'max' => $max, 'one' => $one];
}

function gameIcon(array $g): void { ?><img class="icon" src="<?= htmlspecialchars($g['icon']) ?>?v=2" alt="" width="84" height="84" loading="lazy"><?php }

// What the search box looks into: also the line, so that "impostore" finds Find the liar on the start page too.
function gameWords(array $g): string { return mb_strtolower($g['name']['it'] . ' ' . $g['name']['en'] . ' ' . $g['line']['it'] . ' ' . $g['line']['en']); }

function gameRow(array $g, callable $T, string $id): void { ?><li data-id="<?= htmlspecialchars($id) ?>" data-name="<?= htmlspecialchars(gameWords($g)) ?>"><a href="<?= htmlspecialchars($g['href']) ?>"><?php gameIcon($g); ?><span><?= $T($g['name']) ?></span></a></li>
<?php }

function gameBox(array $g, callable $T, array $meta): void { ?>
    <div class="cell" data-id="<?= htmlspecialchars($meta['id']) ?>" data-kind="<?= $meta['kind'] ?>" data-one="<?= (int)$meta['one'] ?>" data-min="<?= $meta['min'] ?>" data-max="<?= $meta['max'] ?>" data-name="<?= htmlspecialchars(gameWords($g)) ?>">
    <button type="button" class="fav" hidden aria-pressed="false" data-label="<?= htmlspecialchars($T($g['name'])) ?>">☆</button>
    <a class="box" href="<?= htmlspecialchars($g['href']) ?>">
        <?php gameIcon($g); ?>
        <span class="name"><?= $T($g['name']) ?></span>
        <span class="line"><?= $T($g['line']) ?></span>
        <span class="facts"><?= $T($g['who']) ?></span>
    </a>
    </div>
<?php }
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <?php $title = ($view ? $GROUPS[$view][$lang] : ($lang === 'it' ? 'Giochi' : 'Games')) . ' — Talvera · vector-box'; ?>
    <title><?= $title ?></title>
    <?= socialMeta($title, $lang === 'it'
        ? 'Giochi da festa da fare con il telefono (Chi è la spia?, Lupus, Non ho mai…) e giochi da soli, gratis nel browser.'
        : 'Party games to play with your phone (Who’s the spy?, Lupus, Never have I ever…) and solo games, free in the browser.',
        '/pages/giochi.php' . ($view ? '?g=' . $view : '')) ?>
    <link rel="icon" href="../assets/solitario/icon.svg?v=1" type="image/svg+xml">
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/giochi.css?v=<?= filemtime(__DIR__ . '/../css/giochi.css') ?>">
    <link rel="manifest" href="../assets/giochi/manifest.json">
    <link rel="apple-touch-icon" href="../assets/giochi/icon-192.png">
    <?= adsScriptTag() ?>
    <script src="../js/offline.js?v=<?= filemtime(__DIR__ . '/../js/offline.js') ?>" defer></script>
    <script src="../js/csrf.js?v=<?= filemtime(__DIR__ . '/../js/csrf.js') ?>" defer></script>
    <?php if (!$view): ?><script src="../js/codice.js?v=<?= filemtime(__DIR__ . '/../js/codice.js') ?>" defer></script><?php endif; ?>
    <script src="../js/giochi.js?v=<?= filemtime(__DIR__ . '/../js/giochi.js') ?>" defer></script>
</head>
<body>
    <?= deskBar('../', $lang, 'games', ['g' => $view]) ?>

    <main class="wrap">
        <?php $it = $lang === 'it'; ?>
        <?php if (!$view): ?>
        <?php $count = array_count_values(array_column(array_filter($GAMES, fn($g) => gameMeta($g, $KIND_OF)['kind'] !== 'table'), 'group')); ?>
        <section class="win">
            <?= deskTitle($it ? 'Giochi' : 'Games') ?>
            <div class="in">
                <h1><?= $it ? 'Giochi' : 'Games' ?></h1>
                <p class="lead"><?= $it ? 'Gratis, dal browser, senza account.' : 'Free, in the browser, no account.' ?></p>
                <section class="group" id="top">
                    <h2><?= $it ? 'I più giocati' : 'Most played' ?></h2>
                    <ul class="az"><?php foreach ($PICKS as $id) foreach ($GAMES as $g) if (gameMeta($g, $KIND_OF)['id'] === $id) gameRow($g, $T, $id); ?></ul>
                </section>
                <div class="row">
                    <div class="ways">
                        <a class="btn" href="?g=friends"><?= $it ? 'Siamo in gruppo: ' . $count['friends'] . ' giochi' : 'We are a group: ' . $count['friends'] . ' games' ?></a>
                        <a class="btn quiet" href="partite.php"><?= $it ? 'A turni con un amico' : 'By turns with a friend' ?></a>
                        <a class="btn quiet" href="?g=solo"><?= $it ? 'Gioco da solo: ' . $count['solo'] . ' giochi' : 'I play alone: ' . $count['solo'] . ' games' ?></a>
                    </div>
                    <?= deskCode('../', $lang) ?>
                </div>
                <section class="group" id="mine" hidden><h2><?= $it ? 'Continua a giocare' : 'Keep playing' ?></h2><ul class="az"></ul></section>
            </div>
        </section>
        <section class="win getapp"><div class="in">
            <div><h2><?= tt('Which game is missing?', 'Che gioco manca?') ?></h2>
            <p class="lead"><?= tt('A new game, a rule to change, something to fix: tell me, no account needed.', 'Un gioco nuovo, una regola da cambiare, qualcosa da sistemare: dimmelo, anche senza account.') ?></p></div>
            <a class="btn" href="idee.php"><?= tt('Write a suggestion', 'Scrivi un suggerimento') ?></a>
        </div></section>

        <?= adsSlot('ADSENSE_SLOT_GAMES', $lang) ?>

        <section class="win" id="all">
            <?= deskTitle($it ? 'Tutti i giochi' : 'All the games') ?>
            <div class="in">
            <h2><?= $it ? 'Tutti i giochi, dalla A alla Z' : 'All the games, A to Z' ?></h2>
            <div class="tools" id="tools" hidden role="search">
                <label class="srch"><span class="sr"><?= $it ? 'Cerca un gioco' : 'Search a game' ?></span>
                    <input class="field" type="search" id="q" placeholder="<?= $it ? 'Cerca un gioco…' : 'Search a game…' ?>" autocomplete="off"></label>
            </div>
            <ul class="az" id="az">
                <?php $az = $GAMES; usort($az, fn($a, $b) => strcasecmp($a['name'][$lang], $b['name'][$lang]));
                foreach ($az as $g) gameRow($g, $T, gameMeta($g, $KIND_OF)['id']); ?>
            </ul>
            <p class="none" id="none" hidden><?= $it ? 'Nessun gioco con questo nome.' : 'No game with this name.' ?></p>
            </div>
        </section>

        <?php else: ?>
        <?php $shelves = [];
        foreach ($GAMES as $g) if ($g['group'] === $view) { $mt = gameMeta($g, $KIND_OF); $shelves[$mt['kind']][] = [$g, $mt]; }
        $shelves = array_replace(array_intersect_key($KINDS, $shelves), $shelves); ?>
        <section class="win finder">
        <?= deskTitle($GROUPS[$view][$lang]) ?>
        <nav class="kinds" aria-label="<?= $it ? 'Tipi di gioco' : 'Kinds of game' ?>">
            <?php foreach ($shelves as $key => $_): ?><a href="#k-<?= $key ?>"><?= $T($KINDS[$key]) ?></a><?php endforeach; ?>
        </nav>
        <div class="in">
        <h1><?= $T($GROUPS[$view]) ?></h1>
        <?php if ($view === 'solo'): ?><p class="lead"><a href="classifiche.php"><?= $it ? 'Classifiche' : 'Leaderboards' ?></a></p><?php endif; ?>

        <form class="tools" id="tools" hidden role="search">
            <?php if ($view === 'friends'): ?>
            <div class="num"><label for="n"><?= $it ? 'Quanti siete?' : 'How many of you?' ?></label>
                <div class="step"><button type="button" data-step="-1" aria-label="<?= $it ? 'Uno in meno' : 'One less' ?>">−</button><input type="number" id="n" min="1" max="20" inputmode="numeric" placeholder="–"><button type="button" data-step="1" aria-label="<?= $it ? 'Uno in più' : 'One more' ?>">+</button></div></div>
            <button type="button" class="btn quiet chip" id="one" aria-pressed="false"><?= $it ? 'Abbiamo un solo telefono' : 'We have only one phone' ?></button>
            <?php endif; ?>
            <label class="srch"><span class="sr"><?= $it ? 'Cerca un gioco' : 'Search a game' ?></span>
                <input class="field" type="search" id="q" placeholder="<?= $it ? 'Cerca un gioco…' : 'Search a game…' ?>" autocomplete="off"></label>
            <button type="button" class="btn red" id="surprise"><?= $it ? 'Scegli tu' : 'Pick for me' ?></button>
            <p class="pick" id="pick" role="status" aria-live="polite"></p>
        </form>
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
        <p><a href="idee.php"><?= tt('Is a game missing? Tell me', 'Manca un gioco? Dimmelo') ?></a></p>
        </div>
        </section>
        <?php endif; ?>
    </main>

    <footer class="foot">
        <?php if (donationsOn()): ?><a href="dona.php">☕ <?= $lang === 'it' ? 'Offrimi un caffè' : 'Buy me a coffee' ?></a><?php endif; ?>
        <a href="ads.php"><?= $lang === 'it' ? 'Supporta vector-box' : 'Support vector-box' ?></a>
        <a href="progetto.php"><?= $lang === 'it' ? 'Il progetto' : 'About the project (in Italian)' ?></a>
        <?= articlesLinks('', $lang) ?>
        <a href="privacy.php">Privacy</a>
        <?= termsLink('', $lang) ?>
        <a href="sicurezza.php"><?= $lang === 'it' ? 'Sicurezza' : 'Security' ?></a>
        <a href="stato.php"><?= $lang === 'it' ? 'Stato del sito' : 'Site status' ?></a>
        <?= adsCookieLink($lang) ?>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener"><?= $lang === 'it' ? 'Codice sorgente' : 'Source code' ?></a>
        <a href="../index.php"><?= $lang === 'it' ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
