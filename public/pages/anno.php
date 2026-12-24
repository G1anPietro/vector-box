<?php
// public/pages/anno.php — "your year on Talvera": the numbers of the year of who is signed in, as cards to scroll, and a last card drawn on a canvas
// (js/anno.js) to save or share. Only one's own: no name in the address, no public link. Numbers: yearOf() in api/profilo_lib.php.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/profilo_lib.php';

initSession();
if (empty($_SESSION['user_id'])) { header('Location: login.php'); exit(); }
header('Cache-Control: no-store');
$it = pageLang() === 'it';
$h = fn($s) => htmlspecialchars((string)$s);
$db = getDbConnection();
$me = (int)$_SESSION['user_id'];
achievementsCheck($db, $me);
$y = yearOf($db, $me);

require_once __DIR__ . '/../includes/scrivania.php';
$v = fn(string $f) => '../' . $f . '?v=' . (int)@filemtime(__DIR__ . '/../' . $f);
$num = fn(int $n) => number_format($n, 0, '', $it ? '.' : ',');
$date = fn(int $t) => (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone(PROFILE_TZ))->format('d/m/Y');
$dayName = fn(string $d) => (int)substr($d, 8) . ' ' . ($it ? ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
    : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'])[(int)substr($d, 5, 2) - 1];
$chatDays = retentionDays('CHAT');
$chatFrom = fn(?int $t) => $t ? ($it ? "Contati dal {$date($t)}: la chat si cancella dopo $chatDays giorni." : "Counted since {$date($t)}: the chat is deleted after $chatDays days.") : '';
$n = fn(int $c, string $one, string $many) => $c === 1 ? $one : $many;

// [title, big text, sentence, note, is a word]; and the lines of the picture: [number, label]
$cards = $lines = [];
if ($m = $y['messages']) {
    $cards[] = [$it ? 'In chat' : 'In the chat', $num($m['n']), $it ? $n($m['n'], 'messaggio scritto', 'messaggi scritti') : $n($m['n'], 'message written', 'messages written'), $chatFrom($m['from']), false];
    $lines[] = [$num($m['n']), $it ? 'messaggi' : 'messages'];
}
if ($r = $y['rooms']) {
    $note = $r['from'] ? ($it ? "Contate dal {$date($r['from'])}: prima il sito non teneva il conto." : "Counted since {$date($r['from'])}: the site did not keep count before.") : '';
    $cards[] = [$it ? 'Nelle stanze' : 'In the rooms', $num($r['played']), $it ? $n($r['played'], 'partita finita', 'partite finite') . ', ' . $num($r['won']) . ' ' . $n($r['won'], 'vinta', 'vinte')
        : $n($r['played'], 'match finished', 'matches finished') . ', ' . $num($r['won']) . ' won', $note, false];
    $cards[] = [$it ? 'Il tuo gioco' : 'Your game', roomGameName($r['top'], $it), $it ? 'È quello a cui hai giocato di più nelle stanze.' : 'It is the one you played most in the rooms.', $note, true];
    $lines[] = [$num($r['played']), $it ? 'partite nelle stanze' : 'matches in the rooms'];
    $lines[] = [$num($r['won']), $it ? 'vittorie' : 'wins'];
}
if ($rec = $y['records']) {
    $names = array_map(fn($g) => recordLabels()[$g][$it ? 0 : 1], $rec);
    $cards[] = [$it ? 'I tuoi record' : 'Your records', $num(count($rec)), ($it ? $n(count($rec), 'gioco con un record nuovo: ', 'giochi con un record nuovo: ') : $n(count($rec), 'game with a new best: ', 'games with a new best: ')) . implode(', ', $names) . '.', '', false];
    $lines[] = [$num(count($rec)), $it ? $n(count($rec), 'gioco con un record nuovo', 'giochi con un record nuovo') : $n(count($rec), 'game with a new best', 'games with a new best')];
}
if ($b = $y['reading']) {
    $parts = [];
    if ($b['pages']) $parts[] = [$num($b['pages']), $it ? $n($b['pages'], 'pagina letta', 'pagine lette') : $n($b['pages'], 'page read', 'pages read')];
    if ($b['books']) $parts[] = [$num($b['books']), $it ? $n($b['books'], 'libro finito', 'libri finiti') : $n($b['books'], 'book finished', 'books finished')];
    if ($b['minutes'] >= 60) $parts[] = [$num(intdiv($b['minutes'], 60)), $it ? $n(intdiv($b['minutes'], 60), 'ora di lettura', 'ore di lettura') : $n(intdiv($b['minutes'], 60), 'hour of reading', 'hours of reading')];
    elseif ($b['minutes']) $parts[] = [$num($b['minutes']), $it ? $n($b['minutes'], 'minuto di lettura', 'minuti di lettura') : $n($b['minutes'], 'minute of reading', 'minutes of reading')];
    $first = array_shift($parts);
    $cards[] = [$it ? 'In biblioteca' : 'In the library', $first[0], $first[1] . implode('', array_map(fn($p) => ", $p[0] $p[1]", $parts)), ($it ? 'Secondo il tuo lettore.' : 'According to your reader.')
        . ($b['books'] ? ($it ? ' I libri: quelli letti fino in fondo tra quelli aperti quest’anno.' : ' The books: the ones read to the end among those opened this year.') : ''), false];
    $lines[] = $first;
}
if ($q = $y['quiz']) {
    $cards[] = [$it ? 'Nei quiz degli Appunti' : 'In the Notes quizzes', $num($q['answers']), ($it ? $n($q['answers'], 'risposta', 'risposte') . ', ' . $num($q['right']) . ' ' . $n($q['right'], 'giusta', 'giuste') : $n($q['answers'], 'answer', 'answers') . ', ' . $num($q['right']) . ' right') . ($it ? ' al primo colpo' : ' at the first try'),
        $it ? 'Solo dai quiz che ci sono ancora.' : 'Only from the quizzes that are still there.', false];
    $lines[] = [$num($q['right']), $it ? 'risposte giuste nei quiz' : 'right answers in the quizzes'];
}
if ($y['day']) $cards[] = [$it ? 'Il giorno più attivo' : 'Your busiest day', $dayName($y['day']['day']), ($it ? 'Tra messaggi e risposte ai quiz: ' : 'Messages and quiz answers: ') . $num($y['day']['n']) . '.', $chatFrom($y['day']['from']), true];
if ($t = $y['achievements']) {
    $cards[] = [$it ? 'Traguardi' : 'Achievements', $num(count($t)), ($it ? $n(count($t), 'preso', 'presi') . ': ' : 'earned: ') . implode(', ', array_map(fn($id) => ACHIEVEMENTS[$id][$it ? 'it' : 'en'][0], array_slice($t, 0, 4))) . (count($t) > 4 ? '…' : '.'), '', false];
    $lines[] = [$num(count($t)), $it ? $n(count($t), 'traguardo', 'traguardi') : $n(count($t), 'achievement', 'achievements')];
}
$title = $it ? "Il tuo {$y['year']} su Talvera" : "Your {$y['year']} on Talvera";
$picture = ['name' => $_SESSION['username'], 'title' => $it ? 'Il mio ' . $y['year'] . ' su Talvera' : 'My ' . $y['year'] . ' on Talvera', 'lines' => array_slice($lines, 0, 6), 'file' => "talvera-{$y['year']}.png"];
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $h($title) ?></title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="<?= $v('css/profilo.css') ?>">
    <script src="<?= $v('js/anno.js') ?>" defer></script>
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>

    <main class="doc year win"><?= deskTitle($it ? 'il tuo anno' : 'your year') ?><div class="in">
        <h1><?= $h($title) ?></h1>
        <p class="lead"><?= $it ? 'Questi numeri li vedi solo tu.' : 'Only you can see these numbers.' ?></p>
        <?php if ($y['few']): ?><p><?= $it ? 'Quest’anno c’è ancora poco da raccontare: il sito ha pochi dati tuoi, e preferiamo dirtelo invece di mostrarti una fila di zeri. Gioca in una stanza o scrivi in chat, poi torna qui.'
            : 'There is not much to tell about this year yet: the site has little about you, and we would rather say so than show a row of zeros. Play in a room or write in the chat, then come back.' ?></p><?php endif; ?>
        <?php if ($cards): ?>
        <div class="strip" id="strip" tabindex="0" role="region" aria-label="<?= $it ? 'Schede da scorrere' : 'Cards to scroll' ?>">
            <?php foreach ($cards as [$t1, $big, $line, $note, $word]): ?>
            <section><h2><?= $h($t1) ?></h2><p class="big<?= $word ? ' word' : '' ?>"><?= $h($big) ?></p><p><?= $h($line) ?></p><?php if ($note): ?><p class="muted"><?= $h($note) ?></p><?php endif; ?></section>
            <?php endforeach; ?>
            <?php if (!$y['few']): ?>
            <section><h2><?= $it ? 'Da tenere' : 'To keep' ?></h2>
                <canvas id="pic" width="1080" height="1350" role="img" aria-label="<?= $h($picture['title'] . ': ' . implode(', ', array_map(fn($l) => "$l[0] $l[1]", $picture['lines']))) ?>" data-pic="<?= $h(json_encode($picture, JSON_UNESCAPED_UNICODE)) ?>"></canvas>
                <div class="acts"><button type="button" class="btn" id="save"><?= $it ? 'Salva l’immagine' : 'Save the picture' ?></button><button type="button" class="btn quiet" id="share" hidden><?= $it ? 'Condividi' : 'Share' ?></button></div>
                <p class="muted"><?= $it ? 'L’immagine nasce nel tuo telefono: non viene inviata a nessuno.' : 'The picture is made on your phone: it is sent to nobody.' ?></p>
            </section>
            <?php endif; ?>
        </div>
        <div class="acts"><button type="button" class="btn quiet" id="prev"><?= $it ? 'Indietro' : 'Back' ?></button><button type="button" class="btn quiet" id="next"><?= $it ? 'Avanti' : 'Next' ?></button></div>
        <?php endif; ?>
        <p><a href="profilo.php"><?= $it ? 'Il tuo profilo' : 'Your profile' ?></a></p>
    </div></main>

    <footer class="foot">
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
