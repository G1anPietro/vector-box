<?php
// public/includes/head.php
// Every page includes this before any output: send the security headers here.
require_once __DIR__ . '/../api/helpers.php';
sendPageSecurityHeaders();
require_once __DIR__ . '/../api/bots.php';
require_once __DIR__ . '/../api/visits.php';
botBlockIfAbusive();
// a program that says it is one is counted here; a visit only when somebody is at the page (js/visit.js)
botNotePageRequest(substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400), (string)parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));

/** Every page has it in its <head>: deskHead() and nightScript() (scrivania.php) and renderHead() already do. */
function visitScript(string $base): string {
    static $done = false;   // the desktop is made of two of them
    if ($done) return '';
    $done = true;
    return '<script src="' . $base . 'js/visit.js?v=' . filemtime(__DIR__ . '/../js/visit.js') . '" defer></script>';
}
require_once __DIR__ . '/../api/retention.php';
maybeRunRetention();

// updatesite.sh writes version.php in the project root, outside public/ (it is not web-reachable).
// APP_VERSION is the ?v= cache-buster of every CSS/JS file, so it must change on each deploy.
if (!defined('APP_VERSION')) {
    $versionFile = dirname(__DIR__, 2) . '/version.php';
    if (file_exists($versionFile)) {
        require_once $versionFile;
    }
    unset($versionFile);
}
if (!defined('APP_VERSION')) define('APP_VERSION', 'v2.4.0');
if (!defined('BUILD_DATE')) define('BUILD_DATE', date('Y-m-d'));
if (!defined('BUILD_HASH')) define('BUILD_HASH', 'dev');

/** A page of public/pages/ that this visitor may not open (or that does not exist): says so in their language, with the way out. Ends the request. */
function denyPage(string $it, string $en, int $code = 403): never {
    http_response_code($code);
    header('X-Robots-Tag: noindex');
    $lang = pageLang();
    $isIt = $lang === 'it';
    $title = match ($code) { 404 => $isIt ? 'Pagina non trovata' : 'Page not found', 429 => $isIt ? 'Troppe richieste' : 'Too many requests', default => $isIt ? 'Pagina privata' : 'Private page' };
    $guest = $code !== 404 && empty($_SESSION['user_id']);
    $self = basename((string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH));
    require_once __DIR__ . '/scrivania.php';
    ?><!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title><?= $title ?></title>
    <?= deskHead('../') ?>
</head>
<body><?= deskBar('../', $lang, '') ?><main class="doc win"><?= deskTitle($title) ?><div class="in">
    <h1><?= $title ?></h1>
    <p><?= htmlspecialchars($isIt ? $it : $en) ?></p>
    <?php if ($guest): ?><a class="cta" href="login.php?next=<?= rawurlencode($self) ?>"><?= $isIt ? 'Accedi' : 'Log in' ?></a><?php endif; ?>
    <a class="cta<?= $guest ? ' secondary' : '' ?>" href="../index.php"><?= $isIt ? 'Torna al sito' : 'Back to the site' ?></a>
</div></main></body>
</html>
<?php
    exit();
}

function renderHead($title = "Node // Vector-Box", $isSubpage = false, $customScripts = [], $isLightPage = false) {
    $pathPrefix = $isSubpage ? '../' : '';
    $ver = APP_VERSION;
    ?>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?php echo htmlspecialchars($title); ?></title>
    
    <?php if (($saved = savedAccountTheme()) !== null): ?><meta name="vb-theme" content="<?php echo htmlspecialchars($saved); ?>"><?php endif; ?>
    <meta name="vb-lang" content="<?php echo pageLang(); ?>">
    <script src="<?php echo $pathPrefix; ?>js/csrf.js?v=<?php echo $ver; ?>"></script>
    <?php echo visitScript($pathPrefix); ?>

    <script src="<?php echo $pathPrefix; ?>js/i18n.js?v=<?php echo $ver; ?>"></script>
    <script src="<?php echo $pathPrefix; ?>js/i18n-ui.js?v=<?php echo $ver; ?>"></script>

    <?php if ($isLightPage): ?>
        <!-- Standalone Light Theme Stack for Reader -->
        <link rel="stylesheet" href="<?php echo $pathPrefix; ?>css/reader.css?v=<?php echo $ver; ?>">
    <?php else: ?>
        <!-- Centralized Cyberpunk CSS Stack -->
        <link rel="stylesheet" href="<?php echo $pathPrefix; ?>css/base.css?v=<?php echo $ver; ?>">
        <link rel="stylesheet" href="<?php echo $pathPrefix; ?>css/layout.css?v=<?php echo $ver; ?>">
        <link rel="stylesheet" href="<?php echo $pathPrefix; ?>css/components.css?v=<?php echo $ver; ?>">
        <link rel="stylesheet" href="<?php echo $pathPrefix; ?>css/widgets.css?v=<?php echo $ver; ?>">

        <!-- Core Engine Scripts -->
        <script src="<?php echo $pathPrefix; ?>js/cookie_consent.js?v=<?php echo $ver; ?>"></script>
        <script src="<?php echo $pathPrefix; ?>js/theme.js?v=<?php echo $ver; ?>"></script>
        <script src="<?php echo $pathPrefix; ?>js/matrix.js?v=<?php echo $ver; ?>" defer></script>
        
        <?php if (!$isSubpage): ?>
            <!-- Desktop OS Exclusive Scripts -->
            <script src="<?php echo $pathPrefix; ?>js/menu.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/terminal.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/ascii-avatar.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/commands.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/terminal-texts.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/terminal-extra.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/uplink.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/window_manager.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/status.js?v=<?php echo $ver; ?>" defer></script>
            <script src="<?php echo $pathPrefix; ?>js/guestbook.js?v=<?php echo $ver; ?>" defer></script>
        <?php endif; ?>
    <?php endif; ?>

    <?php foreach ($customScripts as $script): ?>
        <script src="<?php echo $pathPrefix . htmlspecialchars($script); ?>?v=<?php echo $ver; ?>" defer></script>
    <?php endforeach; ?>
    <?php
}
?>