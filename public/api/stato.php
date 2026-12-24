<?php
// public/api/stato.php — does each part of the site work now? GET -> {"now":{"site":true,"chat":true,"games":true,"notes":true,"mail":null}}
// (null = switched off). Public, no session, at most one check a minute (stato_lib.php), so it cannot be used to load the server.
require_once __DIR__ . '/stato_lib.php';

header('Cache-Control: no-store');
try {
    jsonResponse(['now' => statoRead()['now']]);
} catch (Throwable $e) {
    failInternal('STATO', $e);
}
