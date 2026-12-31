<?php
// public/pages/famiglia.php — the machines of the house and the alerts sent to the owner's phone (admin only, api/famiglia_lib.php).
// js/famiglia.js asks for this same page again and changes only #fam.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/famiglia_lib.php';
require_once __DIR__ . '/../includes/scrivania.php';

initSession();
if (!sessionIsAdmin()) denyPage('Questa pagina è solo per chi gestisce il sito.', 'This page is only for whoever runs the site.');
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

$db = getDbConnection();
try { $ntfy = alertsCollect($db); }
catch (Throwable $e) { require_once __DIR__ . '/../api/debug_logger.php'; logSystemError('ALERTS', $e->getMessage()); $ntfy = false; }
$machines = familyState($db);
$alerts = $db->query('SELECT at, title, body, priority FROM admin_alerts WHERE priority > ' . ALERTS_QUIET . ' ORDER BY at DESC, id DESC LIMIT 40')->fetchAll();
$quiet = $db->query('SELECT at, title, body, priority FROM admin_alerts WHERE priority <= ' . ALERTS_QUIET . ' ORDER BY at DESC, id DESC LIMIT 40')->fetchAll();
$h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
$when = function (int $t): string {
    $d = (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone('Europe/Rome'));
    return $d->format($d->format('Y-m-d') === (new DateTimeImmutable('now', new DateTimeZone('Europe/Rome')))->format('Y-m-d') ? 'H:i' : 'd/m H:i');
};
$list = function (array $rows) use ($h, $when): void {
    echo '<ul class="fa-alerts" translate="no">';
    foreach ($rows as $a) echo '<li' . ($a['priority'] >= 4 ? ' class="high"' : '') . '><time>' . $when((int)$a['at']) . '</time><div><b>' . $h($a['title']) . '</b><p>' . nl2br(preg_replace('#^https?://\S+$#m', '<a href="$0" target="_blank" rel="noopener noreferrer">$0</a>', $h($a['body']))) . '</p></div></li>';
    echo '</ul>';
};
$v = max(filemtime(__DIR__ . '/../css/famiglia.css'), filemtime(__DIR__ . '/../js/famiglia.js'), filemtime(__DIR__ . '/../js/csrf.js'));
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('Family', 'Famiglia') ?> — Talvera · vector-box</title>
    <script src="../js/csrf.js?v=<?= $v ?>"></script>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/famiglia.css?v=<?= $v ?>">
    <script src="../js/famiglia.js?v=<?= $v ?>" defer></script>
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="doc win"><?= deskTitle('famiglia') ?><div class="in">
        <h1><?= tt('Family', 'Famiglia') ?></h1>
        <p id="fa-msg" role="status"></p>
        <div id="fam">
        <h2><?= tt('Machines', 'Macchine') ?></h2>
        <?php if (!$machines): ?><p class="muted"><?= tt('No machine yet: they go in FAMILY_MACHINES, in the .env file of the server.', 'Ancora nessuna macchina: vanno in FAMILY_MACHINES, nel file .env del server.') ?></p><?php endif; ?>
        <ul class="fa-machines">
        <?php foreach ($machines as $name => $m): $d = $m['data']; $state = $m['on'] === null ? 'none' : ($m['on'] ? 'on' : 'off'); ?>
            <li class="<?= $state ?>">
                <h3><span translate="no"><?= $h($name) ?></span> <span class="fa-state"><?= $m['on'] === null ? tt('never heard', 'mai sentita') : ($m['on'] ? tt('on', 'accesa')
                    : ($m['ip'] === '' ? tt('silent: off, asleep or without network', 'non risponde: spenta, a riposo o senza rete') : tt('off', 'spenta'))) ?></span></h3>
                <?php if (($d['battery'] ?? null) !== null): ?><p><?= tt('Battery', 'Batteria') ?> <b><?= (int)$d['battery'] ?>%</b>, <?= $d['charging'] ? tt('plugged in', 'in carica') : tt('not plugged in', 'senza caricatore') ?></p>
                <meter min="0" max="100" low="<?= FAMILY_LOW_BATTERY + 1 ?>" optimum="100" value="<?= (int)$d['battery'] ?>" aria-label="<?= tt('Battery', 'Batteria') ?>"></meter><?php endif; ?>
                <?php foreach ($d['jobs'] ?? [] as $j): ?>
                <p class="fa-job"><?= $j['kind'] === 'print' ? tt('Printing', 'Stampa') : 'Download' ?>: <b translate="no"><?= $h($j['name']) ?></b><?= $j['pct'] === null ? '' : ' ' . (int)$j['pct'] . '%' ?><?php if ($j['note'] !== ''): ?> <span class="muted" translate="no"><?= $h($j['note']) ?></span><?php endif; ?></p>
                <?php if ($j['pct'] !== null): ?><progress max="100" value="<?= (int)$j['pct'] ?>" aria-label="<?= $h($j['name']) ?>"></progress><?php endif; endforeach; ?>
                <?php if ($m['at'] !== null): ?><p class="muted"><?= tt('Last update at', 'Ultimo aggiornamento alle') ?> <?= $when($m['at']) ?></p><?php endif; ?>
                <?php if ($m['mac'] !== '' && !$m['on']): ?><p class="fa-do"><button type="button" class="btn" data-wake="<?= $h($name) ?>"><?= tt('Turn on', 'Accendi') ?></button><?php if ($m['user'] !== ''): ?>
                    <button type="button" class="btn" data-wake="<?= $h($name) ?>" data-dark><?= tt('Turn on, monitor off', 'Accendi a monitor spento') ?></button><?php endif; ?></p><?php endif; ?>
                <?php if ($m['user'] !== '' && $m['on']): ?><p class="fa-do"><?php foreach (['monitor_on' => tt('Monitor on', 'Accendi il monitor'), 'monitor_off' => tt('Monitor off', 'Spegni il monitor'), 'lock' => tt('Lock', 'Blocca'), 'unlock' => tt('Unlock', 'Sblocca'), 'hibernate' => tt('Hibernate', 'Iberna'), 'off' => tt('Shut down', 'Spegni')] as $do => $label): ?>
                    <button type="button" class="btn" data-do="<?= $do ?>" data-name="<?= $h($name) ?>"><?= $label ?></button><?php endforeach; ?></p><?php endif; ?>
            </li>
        <?php endforeach; ?>
        </ul>

        <h2><?= tt('Alerts', 'Avvisi') ?></h2>
        <p><a href="account.php#sounds"><?= tt('Choose which ones make a sound in the app', 'Scegli quali suonano nell’app') ?></a></p>
        <?php if (!$ntfy): ?><p class="muted"><?= tt('ntfy does not answer now: the latest ones may be missing.', 'ntfy adesso non risponde: possono mancare gli ultimi.') ?></p><?php endif; ?>
        <?php if (!$alerts): ?><p class="muted"><?= tt('None yet.', 'Ancora nessuno.') ?></p><?php else: $list($alerts); endif; ?>
        <?php if ($quiet): ?><details id="fa-quiet"><summary><?= tt('Visits to the site', 'Visite al sito') ?></summary><?php $list($quiet); ?></details><?php endif; ?>
        </div>
    </div></main>
</body>
</html>
