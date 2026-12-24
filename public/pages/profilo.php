<?php
// public/pages/profilo.php — the profile of a registered user: ?u=<name>, or one's own without it. Only for who has an account.
// What each viewer may see is decided by profileView() in api/profilo_lib.php; a hidden profile and one that does not exist give the same page.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/profilo_lib.php';
require_once __DIR__ . '/../api/rate_limiter.php';

initSession();
if (empty($_SESSION['user_id'])) { header('Location: login.php'); exit(); }
header('Cache-Control: no-store');
$me = (int)$_SESSION['user_id'];
$it = pageLang() === 'it';
$h = fn($s) => htmlspecialchars((string)$s);
$name = is_string($_GET['u'] ?? null) ? trim($_GET['u']) : (string)$_SESSION['username'];
$db = getDbConnection();
if (!checkRateLimit('profile', 60, 60)) denyPage('Troppe richieste: riprova tra un minuto.', 'Too many requests: try again in a minute.', 429);
$p = profileView($db, $name, $me);
if (!$p) denyPage('Questo profilo non esiste o non è visibile.', 'This profile does not exist or is not visible.', 404);

require_once __DIR__ . '/../includes/scrivania.php';
$own = $p['level'] === 'own';
$v = fn(string $f) => '../' . $f . '?v=' . (int)@filemtime(__DIR__ . '/../' . $f);
$months = $it ? ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
              : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
$month = fn(string $ym) => preg_match('/^(\d{4})-(\d{2})$/', $ym, $m) ? $months[(int)$m[2] - 1] . ' ' . $m[1] : '';
$icon = fn(string $k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' . ACHIEVEMENT_ICONS[$k] . '</svg>';
$labels = recordLabels();
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>" data-lang-server>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#fffaf3">
    <title><?= $h($p['name']) ?> — Talvera</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="<?= $v('css/profilo.css') ?>">
    <script src="<?= $v('js/ascii-avatar.js') ?>" defer></script>
    <?php if ($own): ?><script src="<?= $v('js/csrf.js') ?>"></script>
    <script src="<?= $v('js/profilo.js') ?>" defer></script><?php endif; ?>
</head>
<body>
    <?= deskBar('../', pageLang(), '', ['u' => $own ? '' : $name]) ?>

    <main class="doc profile win"><?= deskTitle($it ? 'profilo' : 'profile') ?><div class="in">
        <div class="who">
            <pre class="ascii" data-ascii-avatar="<?= $h($p['name']) ?>" aria-hidden="true"></pre>
            <div>
                <h1><?= $h($p['name']) ?></h1>
                <p class="muted"><?= $p['admin'] ? ($it ? 'Amministratore' : 'Administrator') . ' · ' : '' ?><?= $month($p['since']) ? ($it ? 'Qui da ' : 'Here since ') . $month($p['since']) : '' ?></p>
            </div>
        </div>
        <?php if ($p['bio'] !== ''): ?><p class="bio"><?= $h($p['bio']) ?></p>
        <?php elseif ($own): ?><p class="muted"><a href="account.php#profile"><?= $it ? 'Scrivi una breve bio' : 'Write a short bio' ?></a></p><?php endif; ?>
        <?php if ($p['level'] === 'basic'): ?>
            <p class="muted"><?= $it ? 'Questa persona non ha scelto di mostrare altro.' : 'This person has not chosen to show more.' ?></p>
        <?php else: $n = $p['numbers']; ?>
        <?php if ($own): ?><p><a class="cta secondary" href="anno.php"><?= $it ? 'Il tuo anno su Talvera' : 'Your year on Talvera' ?></a></p><?php endif; ?>

        <h2><?= $it ? 'Nelle stanze' : 'In the rooms' ?></h2>
        <?php if ($p['rooms']): ?>
            <dl class="nums">
                <div><dt><?= $it ? 'Partite finite' : 'Matches finished' ?></dt><dd><?= $n['played'] ?></dd></div>
                <div><dt><?= $it ? 'Vinte' : 'Won' ?></dt><dd><?= $n['won'] ?></dd></div>
            </dl>
            <h3><?= $it ? 'I giochi più giocati' : 'Most played games' ?></h3>
            <ul class="rows">
            <?php foreach (array_slice($p['rooms'], 0, 5, true) as $game => [$played, $won]): ?>
                <li><span><?= $h(roomGameName($game, $it)) ?></span> <span><?= $played ?> <?= $it ? ($played === 1 ? 'partita' : 'partite') : ($played === 1 ? 'match' : 'matches') ?>, <?= $won ?> <?= $it ? ($won === 1 ? 'vinta' : 'vinte') : 'won' ?></span></li>
            <?php endforeach; ?>
            </ul>
        <?php else: ?><p class="muted"><?= $it ? 'Ancora nessuna partita.' : 'No matches yet.' ?></p><?php endif; ?>
        <p class="small muted"><?= $it ? 'Contate da ' : 'Counted since ' ?><?= $month(date('Y-m', $p['rooms_since'])) ?><?= $it ? ', se sei entrato con il tuo account e avevi un telefono tutto tuo.' : ', when signed in and with a phone of one’s own.' ?></p>

        <?php if ($n['poker_played']): ?>
        <h2>Poker</h2>
        <dl class="nums">
            <div><dt><?= $it ? 'Mani giocate' : 'Hands played' ?></dt><dd><?= $n['poker_played'] ?></dd></div>
            <div><dt><?= $it ? 'Vinte' : 'Won' ?></dt><dd><?= $n['poker_won'] ?></dd></div>
            <div><dt><?= $it ? 'Piatto più ricco' : 'Biggest pot' ?></dt><dd><?= $n['poker_pot'] ?></dd></div>
        </dl>
        <?php endif; ?>

        <?php if ($p['records']): ?>
        <h2><?= $it ? 'Record nei giochi da soli' : 'Records in the solo games' ?></h2>
        <ul class="rows">
        <?php foreach ($p['records'] as $game => $variants): $L = $labels[$game]; foreach ($variants as $variant => $r): $vl = $L[4][$variant] ?? [$variant, $variant]; ?>
            <li><span><?= $h($it ? $L[0] : $L[1]) ?><?= count($L[4]) > 1 ? ' · ' . $h($vl[$it ? 0 : 1]) : '' ?></span> <span><?= $h($game === 'minato' ? number_format($r['best'] / 1000, 1, $it ? ',' : '.', '') : $r['best']) ?> <?= $h($it ? $L[2] : $L[3]) ?></span></li>
        <?php endforeach; endforeach; ?>
        </ul>
        <?php endif; ?>

        <?php if ($p['books']): ?>
        <h2><?= $it ? 'Lettura' : 'Reading' ?></h2>
        <dl class="nums"><div><dt><?= $it ? 'Libri finiti' : 'Books finished' ?></dt><dd><?= $p['books'] ?></dd></div></dl>
        <?php if ($own && !$p['show_books']): ?><p class="small muted"><?= $it ? 'Lo vedi solo tu.' : 'Only you see this.' ?></p><?php endif; ?>
        <?php endif; ?>

        <h2 id="traguardi"><?= $it ? 'Traguardi' : 'Achievements' ?></h2>
        <?php if ($p['new']): ?><p role="status" class="new"><?= $it ? (count($p['new']) === 1 ? 'Ne hai appena preso uno nuovo.' : 'Ne hai appena presi ' . count($p['new']) . ' nuovi.') : (count($p['new']) === 1 ? 'You have just earned a new one.' : 'You have just earned ' . count($p['new']) . ' new ones.') ?></p><?php endif; ?>
        <?php if ($p['achievements']): ?>
        <ul class="badges">
        <?php foreach ($p['achievements'] as $id => $at): $a = ACHIEVEMENTS[$id]; [$title, $how] = $a[$it ? 'it' : 'en']; ?>
            <li<?= in_array($id, $p['new'], true) ? ' class="fresh"' : '' ?>><?= $icon($a['icon']) ?><div><b><?= $h($title) ?></b><span><?= $h($how) ?></span><?php if ($own): ?><span class="muted"><time datetime="<?= date('Y-m-d', $at) ?>"><?= date('d/m/Y', $at) ?></time><?= !empty($a['private']) ? ($it ? ' · lo vedi solo tu' : ' · only you see it') : '' ?></span><?php endif; ?></div></li>
        <?php endforeach; ?>
        </ul>
        <?php else: ?><p class="muted"><?= $it ? 'Ancora nessuno.' : 'None yet.' ?></p><?php endif; ?>

        <?php if ($own): $todo = array_diff_key(ACHIEVEMENTS, $p['achievements']); ?>
        <?php if ($todo): ?>
        <details class="todo"><summary><?= $it ? 'Da prendere' : 'Still to earn' ?> (<?= count($todo) ?>)</summary>
            <ul class="badges off">
            <?php foreach ($todo as $id => $a): [$title, $how] = $a[$it ? 'it' : 'en']; ?>
                <li><?= $icon($a['icon']) ?><div><b><?= $h($title) ?></b><span><?= $h($how) ?></span><?php if ($a['min'] > 1): ?><span class="muted"><?= min($n[$a['stat']] ?? 0, $a['min']) ?> / <?= $a['min'] ?></span><?php endif; ?></div></li>
            <?php endforeach; ?>
            </ul>
            <p class="small muted"><?= $it ? 'I traguardi usano solo ciò che il sito conta da solo. I punteggi dei giochi da soli, la serie della Parola del giorno e la lettura arrivano dal tuo telefono: non danno traguardi.'
                : 'Achievements use only what the site counts by itself. The scores of the solo games, the Parola streak and the reading come from your phone: they give no achievements.' ?></p>
        </details>
        <?php endif; ?>

        <h2 id="visibile"><?= $it ? 'Chi vede il mio profilo' : 'Who sees my profile' ?></h2>
        <form id="vis-form" class="vis">
            <fieldset><legend class="muted"><?= $it ? 'E-mail, indirizzo IP, classi e ultimo accesso non si vedono mai.' : 'E-mail, IP address, classes and last access are never shown.' ?></legend>
            <?php foreach ([
                'none'  => $it ? ['Nessuno', 'Per gli altri è come se il profilo non esistesse.'] : ['Nobody', 'For the others it is as if the profile did not exist.'],
                ''      => $it ? ['Solo ciò che era già pubblico', 'Nome, mese di iscrizione e bio.'] : ['Only what was already public', 'Name, month of registration and bio.'],
                'users' => $it ? ['Gli utenti registrati vedono tutto', 'Anche partite, poker, record e traguardi. Mai quando hai giocato.'] : ['Registered users see everything', 'Matches, poker, records and achievements too. Never when you played.'],
            ] as $val => [$t1, $t2]): ?>
                <label><input type="radio" name="vis" value="<?= $val ?>"<?= $p['vis'] === $val ? ' checked' : '' ?>><span><b><?= $t1 ?></b><br><?= $t2 ?></span></label>
            <?php endforeach; ?>
            <label><input type="checkbox" name="books"<?= $p['show_books'] ? ' checked' : '' ?>><span><b><?= $it ? 'Mostra anche quanti libri ho finito' : 'Also show how many books I have finished' ?></b><br><?= $it ? 'Solo il numero, mai i titoli. Vale se gli altri vedono tutto.' : 'Only the number, never the titles. It counts when the others see everything.' ?></span></label>
            </fieldset>
            <button class="btn" type="submit"><?= $it ? 'Salva' : 'Save' ?></button>
            <p id="vis-msg" role="status" data-ok="<?= $it ? 'Salvato.' : 'Saved.' ?>" data-bad="<?= $it ? 'Non salvato: riprova.' : 'Not saved: try again.' ?>"></p>
        </form>
        <?php endif; ?>
        <?php endif; ?>
    </div></main>

    <footer class="foot">
        <a href="classifiche.php"><?= $it ? 'Classifiche' : 'Leaderboards' ?></a>
        <a href="privacy.php">Privacy</a>
        <a href="../index.php"><?= $it ? 'Torna al sito' : 'Back to the site' ?></a>
    </footer>
</body>
</html>
