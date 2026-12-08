<?php
// tools/mail-address.php — give an account a new @MAIL_DOMAIN address (the same as Posta → Indirizzi, without the admin login).
//   sudo -u www-data php tools/mail-address.php <local-part> <username>      e.g.  hunter claude  ->  hunter@talvera.site
// Run it as www-data (the owner of the database), never as another user: a second user opening the SQLite file leaves side files that break the site.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../public/api/webmail.php';
[$local, $user] = [(string)($argv[1] ?? ''), (string)($argv[2] ?? '')];
if ($local === '' || $user === '') { fwrite(STDERR, "usage: mail-address.php <local-part> <username>\n"); exit(1); }
$r = wmCreateAddress(getDbConnection(), $local, $user);
$why = ['bad_local' => 'bad local part (letters, digits, . _ -, 1-32 characters; tmp- is reserved)', 'no_user' => 'no such account', 'taken' => 'that address already exists'];
if (isset($why[$r])) { fwrite(STDERR, $why[$r] . "\n"); exit(1); }
echo "created $r for $user\n";
