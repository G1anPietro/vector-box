<?php
// public/pages/giochi.php — every game on the site, as a shelf of game boxes.
// Three views: no ?g = the start (one question: in a group, alone, or with a room code) and the A-Z list; ?g=friends and ?g=solo = the shelves.
// Each box wears its game's own colours and type. To add a game, add an entry to includes/giochi-elenco.php.
define('VB_ADS_PAGE', true);
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../includes/ads.php';
require_once __DIR__ . '/../includes/articoli.php';
require_once __DIR__ . '/../includes/termini.php';

$lang = pageLang();
$T = fn(array $s) => htmlspecialchars($s[$lang] ?? $s['it']);

$GAMES = require __DIR__ . '/../includes/giochi-elenco.php';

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
    'spia' => 'bluff', 'lupus' => 'bluff', 'undercover' => 'bluff', 'bugiardo' => 'bluff', 'dadi' => 'bluff',
    'nonhomai' => 'talk', 'dieci' => 'talk', 'storia' => 'talk', 'probabile' => 'talk', 'preferiresti' => 'talk', 'obbligo' => 'talk', 'bingo' => 'talk', 'nomi' => 'quiz', 'quizlive' => 'quiz',
    'bomba' => 'action', 'codenames' => 'action', 'mimo' => 'action', 'navale' => 'action', 'proibita' => 'action', 'scommessa' => 'action',
    'botola' => 'quiz', 'indovina' => 'quiz', 'bandiere' => 'quiz', 'inventato' => 'quiz', 'parola' => 'quiz', 'impiccato' => 'quiz', 'vuln' => 'quiz', 'phishing' => 'quiz', 'subnet' => 'quiz', 'dogana' => 'quiz', 'catena' => 'quiz',
    'cucu' => 'cards', 'desktop' => 'cards', 'solitario' => 'cards', 'blackjack' => 'cards',
    'segnapunti' => 'table', 'sorteggio' => 'table',
    'skillcheck' => 'arcade', 'simon' => 'arcade', 'snake' => 'arcade', 'tetris' => 'arcade', 'difesa' => 'arcade', 'dungeon' => 'arcade', 'hack' => 'arcade',
    'dueamila' => 'puzzle', 'sudoku' => 'puzzle', 'minato' => 'puzzle', 'vita' => 'puzzle', 'memory' => 'puzzle', 'forza4' => 'puzzle', 'tris' => 'puzzle', 'vault' => 'puzzle',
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
        <?= termsLink('', $lang) ?>
        <a href="sicurezza.php"><?= $lang === 'it' ? 'Sicurezza' : 'Security' ?></a>
        <?= adsCookieLink($lang) ?>
        <a href="https://github.com/G1anPietro/vector-box" rel="noopener"><?= $lang === 'it' ? 'Codice sorgente' : 'Source code' ?></a>
        <a href="../index.php"><?= $lang === 'it' ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
