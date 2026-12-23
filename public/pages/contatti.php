<?php
// public/pages/contatti.php — how to reach the owner: one support address (default support@MAIL_DOMAIN, or SUPPORT_EMAIL in .env).
// Mail to it arrives in the owner's mailbox (pages/mail.php) through the Cloudflare Worker, like every address on the domain.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/helpers.php';

$addr = trim((string)envValue('SUPPORT_EMAIL', ''));
if ($addr === '') $addr = 'support@' . strtolower(trim((string)envValue('MAIL_DOMAIN', 'talvera.site')));
$h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
require_once __DIR__ . '/../includes/scrivania.php';
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <title><?= tt('Contact — Talvera · vector-box', 'Contatti — Talvera · vector-box') ?></title>
    <?= socialMeta(tt('Contact — Talvera · vector-box', 'Contatti — Talvera · vector-box'), tt('How to reach Talvera: questions, problems with your account, ideas or something to report.', 'Come contattare Talvera: domande, problemi con l\'account, idee o qualcosa da segnalare.'), '/pages/contatti.php') ?>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/account.css?v=<?= filemtime(__DIR__ . '/../css/account.css') ?>">
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="acc auth win"><?= deskTitle('contatti') ?><div class="in"><section class="card">
        <h1><?= tt('Contact', 'Contatti') ?></h1>
        <p class="hint"><?= tt('Questions, problems with your account, ideas or something to report? Write to us:', 'Domande, problemi con l\'account, idee o qualcosa da segnalare? Scrivici:') ?></p>
        <p><a class="btn wide" href="mailto:<?= $h($addr) ?>"><?= $h($addr) ?></a></p>
        <p class="hint"><?= tt('Please do not send passwords. Forgot yours? Use "Forgot your password?" on the sign-in page; if your account has no confirmed e-mail, write to us from any address and say your username.', 'Non mandare password. Hai dimenticato la tua? Usa "Password dimenticata?" nella pagina di accesso; se il tuo account non ha un\'e-mail confermata, scrivici da qualsiasi indirizzo indicando il nome utente.') ?></p>
    </section></div></main>
</body>
</html>
