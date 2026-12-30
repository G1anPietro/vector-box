<?php
// public/api/app_suoni_lib.php — which notifications of the Android app make a sound: a choice of the account (accounts.app_silent), for all its phones.
// Set in pages/account.php (js/avvisi.js -> notifiche.php "app_sounds"), used by app_notifiche.php.
require_once __DIR__ . '/helpers.php';

const APP_KINDS = [   // kind => [English, Italian]
    'messaggi' => ['Private messages and groups', 'Messaggi privati e gruppi'],
    'partite'  => ['Matches by turns', 'Partite a turni'],
    'avvisi'   => ['Tests, reminders and notices', 'Verifiche, promemoria e avvisi'],
];
const APP_KINDS_ADMIN = [   // the alerts of the server (alertKind)
    'problemi'  => ['Problems of the server', 'Problemi del server'],
    'batteria'  => ['Low battery', 'Batteria bassa'],
    'lavori'    => ['Downloads and prints that end', 'Download e stampe finiti'],
    'scritti'   => ['Messages written on the site', 'Messaggi scritti dal sito'],
    'hunter'    => ['Hunter: used parts', 'Hunter: annunci'],
    'attacchi'  => ['Attacks and bans', 'Attacchi e ban'],
    'riepilogo' => ['Daily digest', 'Riepilogo del giorno'],
    'visite'    => ['Visits to the site', 'Visite al sito'],
];
const APP_SILENT_FIRST = ['visite', 'attacchi', 'riepilogo'];   // until the account chooses

function appKinds(bool $admin): array { return $admin ? APP_KINDS + APP_KINDS_ADMIN : APP_KINDS; }

/** The kinds that come without a sound. */
function appSilent(?string $saved): array { return $saved === null ? APP_SILENT_FIRST : array_filter(explode(',', $saved)); }
