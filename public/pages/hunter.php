<?php
// public/pages/hunter.php — what hardware-hunter found (admin, and accounts allowed with can_use_hunter). Reads a JSON file kept outside the web root.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/database.php';

initSession();
$isAdmin = sessionIsAdmin();
// admin, or accounts allowed in the users panel (can_use_hunter); each one hides and saves in their own lists
$uid = isset($_SESSION['user_id']) ? (int)$_SESSION['user_id'] : null;
if (!userCanUseHunter(getDbConnection(), $uid, $isAdmin)) {
    denyPage('Questa pagina è solo per gli account autorizzati. Se ti serve, chiedi a chi gestisce il sito.', 'This page is only for authorised accounts. If you need it, ask whoever runs the site.');
}
header('X-Robots-Tag: noindex');
$v = max(filemtime(__DIR__ . '/../js/hunter.js'), filemtime(__DIR__ . '/../css/admin_users.css'), filemtime(__DIR__ . '/../css/hunter.css'), filemtime(__DIR__ . '/../js/csrf.js'));

// File: HUNTER_RESULTS, else data/hunter/results.json. A bare array or {"listings": [...]} are both fine.
$file = envValue('HUNTER_RESULTS') ?: dirname(__DIR__, 2) . '/data/hunter/results.json';
$rows = [];
$mtime = 0;
if (is_readable($file) && ($raw = @file_get_contents($file)) !== false) {
    $j = json_decode($raw, true);
    if (is_array($j) && isset($j['listings']) && is_array($j['listings'])) $j = $j['listings'];
    if (is_array($j)) {
        foreach ($j as $r) {
            if (!is_array($r)) continue;
            $o = [];
            foreach (['source', 'title', 'currency', 'url', 'location', 'first_seen', 'ddr4_flag', 'query', 'category', 'sale', 'ends'] as $k) $o[$k] = isset($r[$k]) && is_scalar($r[$k]) ? (string)$r[$k] : '';
            $o['price'] = isset($r['price']) && is_numeric($r['price']) ? (float)$r['price'] : null;
            $o['gone'] = !empty($r['gone']);
            $rows[] = $o;
        }
        $mtime = (int)@filemtime($file);
    }
}
// This person's lists (api/hunter_hide.php): thrown away and saved. Each listing gets both flags.
$urlList = function (string $name) use ($uid, $isAdmin): array {
    $l = json_decode((string)@file_get_contents(hunterListFile($name, $uid, $isAdmin)), true);
    return is_array($l) ? array_flip(array_filter($l, 'is_string')) : [];
};
$hiddenSet = $urlList('hidden');
$savedSet = $urlList('saved');
foreach ($rows as &$r) { $r['hidden'] = isset($hiddenSet[$r['url']]); $r['saved'] = isset($savedSet[$r['url']]); }
unset($r);
$data = ['rows' => $rows, 'mtime' => $mtime, 'now' => time(), 'i18n' => [
    'empty' => tt('No data yet', 'Nessun dato ancora'),
    'updated' => tt('Updated', 'Aggiornato'),
    'new' => tt('New', 'Nuovo'),
    'tabs' => [tt('Boards / Mini PC / Laptops', 'Schede / Mini PC / Laptop'), tt('Components', 'Componenti'), '★ ' . tt('Saved', 'Salvati'), tt('Removed', 'Eliminati')],
    'save' => tt('Save', 'Salva'),
    'unsave' => tt('Remove from saved', 'Togli dai salvati'),
    'restore' => tt('Put back', 'Ripristina'),
    'sold' => tt('No longer available', 'Non più disponibile'),
    'open' => tt('Open', 'Apri'),
    'all' => tt('All sources', 'Tutte le fonti'),
    'sort' => [tt('Newest', 'Più recenti'), tt('Cheapest', 'Prezzo')],
    'sale' => [tt('Sales and auctions', 'Vendite e aste'), tt('Sales only', 'Solo vendite'), tt('Auctions only', 'Solo aste')],
    'auction' => tt('Auction', 'Asta'),
    'ends' => tt('ends', 'finisce'),
    'hide' => tt('Hide for good', 'Nascondi per sempre'),
    'hidden' => tt('Hidden.', 'Nascosto.'),
    'undo' => tt('Undo', 'Annulla'),
]];
$json = json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title>Hunter — Talvera · vector-box</title>
    <script src="../js/csrf.js?v=<?= $v ?>"></script>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/admin_users.css?v=<?= $v ?>">
    <link rel="stylesheet" href="../css/hunter.css?v=<?= $v ?>">
    <script src="../js/hunter.js?v=<?= $v ?>" defer></script>
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="hu win"><?= deskTitle('hunter') ?><div class="in">
        <div class="hu-head"><h1>Hunter</h1><span id="hu-updated" class="hu-updated"></span></div>
        <?php if ($isAdmin): ?><nav class="au-nav" aria-label="<?= tt('Administration', 'Amministrazione') ?>"><a class="btn quiet" href="admin_users.php"><?= tt('Users', 'Utenti') ?></a></nav><?php endif; ?>
        <div id="hu-tabs" class="hu-tabs" role="tablist"></div>
        <form id="hu-bar" class="hu-bar" onsubmit="return false">
            <input id="hu-q" type="search" placeholder="<?= tt('Filter: ryzen, 16gb, Milano…', 'Filtra: ryzen, 16gb, Milano…') ?>" aria-label="<?= tt('Filter', 'Filtra') ?>" autocomplete="off">
            <select id="hu-src" aria-label="<?= tt('Source', 'Fonte') ?>"></select>
            <select id="hu-sale" aria-label="<?= tt('Sale type', 'Tipo di vendita') ?>"></select>
            <div id="hu-sort" class="hu-seg" role="group" aria-label="<?= tt('Sort', 'Ordina') ?>"></div>
        </form>
        <div id="hu-list" class="hu-grid" aria-live="polite"></div>
        <script id="hu-data" type="application/json"><?= $json ?></script>
    </div></main>
</body>
</html>
