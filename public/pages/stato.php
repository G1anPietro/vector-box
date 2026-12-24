<?php
// public/pages/stato.php — is the site working? In plain words: now, and in the last 90 days (api/stato_lib.php). No script: everything is in the page.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/stato_lib.php';
require_once __DIR__ . '/../includes/scrivania.php';

$lang = pageLang();
$it = $lang === 'it';
$s = statoRead();
$names = $it ? ['site' => 'Sito', 'chat' => 'Chat', 'games' => 'Giochi', 'notes' => 'Appunti', 'mail' => 'Posta']
             : ['site' => 'Site', 'chat' => 'Chat', 'games' => 'Games', 'notes' => 'Class notes', 'mail' => 'Mail'];
$words = $it ? ['ok' => 'funziona', 'bad' => 'non funziona', 'off' => 'spenta adesso'] : ['ok' => 'working', 'bad' => 'not working', 'off' => 'switched off now'];
$dayWords = $it ? ['ok' => 'sempre funzionante', 'part' => 'con problemi', 'bad' => 'quasi sempre fermo', 'none' => 'non misurato']
                : ['ok' => 'always working', 'part' => 'with problems', 'bad' => 'down most of the time', 'none' => 'not measured'];
$months = $it ? ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
$dayName = fn(string $d) => (int)substr($d, 8) . ' ' . $months[(int)substr($d, 5, 2) - 1];
$at = fn(int $t) => (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone(STATO_TZ));
$num = fn(float $n) => str_replace('.', $it ? ',' : '.', (string)$n);

$days = [];   // the 90 days, oldest first
for ($i = STATO_DAYS - 1, $today = $at($s['generated_at'])->setTime(12, 0); $i >= 0; $i--) $days[] = $today->modify("-$i day")->format('Y-m-d');
$broken = array_keys(array_filter($s['now'], fn($v) => $v === false));
$title = $it ? 'Funziona tutto?' : 'Is everything working?';
$v = (string)@filemtime(__DIR__ . '/../css/stato.css');
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $title ?> — Talvera · vector-box</title>
    <?= socialMeta($title . ' — Talvera · vector-box', $it ? 'Lo stato di sito, chat, giochi, appunti e posta: adesso e negli ultimi 90 giorni.' : 'The state of the site, chat, games, class notes and mail: now and in the last 90 days.', '/pages/stato.php') ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/stato.css?v=<?= $v ?>">
</head>
<body>
    <?= deskBar('../', $lang, '') ?>

    <main class="doc win"><?= deskTitle() ?><div class="in">
        <h1><?= $title ?></h1>
        <p class="st-sum <?= $broken ? 'bad' : 'ok' ?>"><?php
            if (!$broken) echo $it ? 'Sì, adesso funziona tutto.' : 'Yes, everything works right now.';
            elseif ($broken === STATO_PARTS || in_array('site', $broken, true)) echo $it ? 'No, il sito ha un problema. Alcune pagine possono non aprirsi.' : 'No, the site has a problem. Some pages may not open.';
            else echo ($it ? 'Quasi. Adesso non funziona: ' : 'Almost. Not working now: ') . implode(', ', array_map(fn($p) => $names[$p], $broken)) . '.';
        ?></p>
        <p class="muted"><?= $it ? 'Controllato alle' : 'Checked at' ?> <?= $at($s['generated_at'])->format('H:i') ?> (<?= $it ? 'ora italiana' : 'Italian time' ?>).
            <?= $it ? 'Ricarica la pagina per un controllo nuovo, uno al minuto.' : 'Reload the page for a new check, one a minute.' ?></p>

        <h2><?= $it ? 'Adesso e negli ultimi 90 giorni' : 'Now and in the last 90 days' ?></h2>
        <ul class="st-list">
        <?php foreach (STATO_PARTS as $p):
            $now = $s['now'][$p] === null ? 'off' : ($s['now'][$p] ? 'ok' : 'bad');
            $ok = $bad = $seen = 0;
            $trouble = [];
            foreach ($days as $d) {
                [$o, $b] = $s['days'][$d][$p] ?? [0, 0];
                $ok += $o; $bad += $b; $seen += $o + $b > 0 ? 1 : 0;
                if ($b) $trouble[] = $dayName($d) . ($it ? ': fermo per circa ' : ': down for about ') . ($b * 5 < 120 ? $b * 5 . ($it ? ' minuti' : ' minutes') : round($b / 12) . ($it ? ' ore' : ' hours'));
            }
            // rounded down: 100% only when no measure failed
            $sum = $s['days'] === null ? ($it ? 'Lo storico non si può leggere adesso.' : 'The history cannot be read right now.')
                : (!$seen ? ($it ? 'Mai misurato in questi 90 giorni.' : 'Never measured in these 90 days.')
                : $num(floor(1000 * $ok / ($ok + $bad)) / 10) . '% ' . ($it ? 'delle misure a posto, in ' : 'of the measures were fine, on ') . $seen . ($it ? ($seen === 1 ? ' giorno misurato su ' : ' giorni misurati su ') : ($seen === 1 ? ' measured day out of ' : ' measured days out of ')) . STATO_DAYS . '.');
        ?>
            <li>
                <h3><?= $names[$p] ?> <span class="st-now <?= $now ?>"><?= $words[$now] ?></span></h3>
                <?php if ($s['days'] !== null): ?><div class="st-days" aria-hidden="true"><?php foreach ($days as $d) { $c = statoDayState($s['days'][$d][$p] ?? null); echo '<i class="' . $c . '" title="' . $dayName($d) . ': ' . $dayWords[$c] . '"></i>'; } ?></div><?php endif; ?>
                <p class="muted"><?= $sum ?></p>
                <?php if ($trouble): ?><details><summary><?= $it ? 'Giorni con problemi: ' : 'Days with problems: ' ?><?= count($trouble) ?></summary><ul><?php foreach (array_reverse($trouble) as $t) echo '<li>' . $t . '</li>'; ?></ul></details><?php endif; ?>
            </li>
        <?php endforeach; ?>
        </ul>
        <p class="st-key"><?php foreach ($dayWords as $c => $w): ?><span><i class="<?= $c ?>" aria-hidden="true"></i> <?= $w ?></span><?php endforeach; ?></p>

        <h2><?= $it ? 'Come si misura' : 'How it is measured' ?></h2>
        <p><?= $it
            ? 'Ogni 5 minuti il server chiede al sito, dal suo indirizzo pubblico, se ogni parte risponde. Ogni barretta è un giorno, oggi è l’ultima a destra. Se il server è spento o senza corrente nessuno misura: quel tempo è «non misurato», non «funzionante».'
            : 'Every 5 minutes the server asks the site, through its public address, whether each part answers. Each bar is a day, today is the last on the right. When the server is off or has no power nobody measures: that time is “not measured”, not “working”.' ?></p>
        <p><?= $s['measured']
            ? ($it ? 'Ultima misura automatica: ' : 'Last automatic measure: ') . $dayName($at($s['measured'])->format('Y-m-d')) . ($it ? ', ore ' : ', ') . $at($s['measured'])->format('H:i') . '.'
            : ($it ? 'Le misure automatiche non sono ancora partite.' : 'The automatic measures have not started yet.') ?>
            <?= $it ? 'Il sito gira su un piccolo server di casa: ogni tanto può fermarsi. Se vedi un problema che qui non c’è, <a href="contatti.php">scrivi</a>.' : 'The site runs on a small home server: it can stop now and then. If you see a problem that is not here, <a href="contatti.php">write to us</a>.' ?></p>
    </div></main>

    <footer class="foot">
        <a href="privacy.php">Privacy</a>
        <a href="contatti.php"><?= $it ? 'Contatti' : 'Contact' ?></a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
