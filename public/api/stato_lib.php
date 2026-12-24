<?php
// public/api/stato_lib.php — the public status page (pages/stato.php, api/stato.php): does each part of the site work now, and did it in
// the last 90 days. Only "works / does not work / off" ever leaves here: no versions, paths, addresses, load numbers or error texts.
//
// The measures: every 5 minutes one of the two programs that already run on the server (bin/mail-worker.php, bin/appunti-ai.php) calls
// statoMeasure(), which asks the site for api/stato.php through its public address, like a visitor, and adds one to the counters of the
// day (status_days). Nothing is written when nobody measured: a day with no rows is "not measured", never "working".
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/attacks.php';

const STATO_PARTS = ['site', 'chat', 'games', 'notes', 'mail'];
const STATO_DAYS = 90;
const STATO_EVERY = 300;     // seconds between two measures
const STATO_CACHE_TTL = 60;
const STATO_TZ = 'Europe/Rome';

/** [part => true works, false does not, null switched off]: a small read of what each part needs. */
function statoNow(): array {
    $root = dirname(__DIR__, 2);
    try {
        $db = getDbConnection();
        $db->query('SELECT 1')->fetchColumn();
    } catch (Throwable $e) {
        return array_fill_keys(STATO_PARTS, false);   // nothing works without the database
    }
    $try = function (callable $f): ?bool { try { return $f(); } catch (Throwable $e) { return false; } };
    $read = fn(string $table) => $db->query("SELECT 1 FROM $table LIMIT 1")->fetchColumn() !== null;   // an empty table is fine, a broken one throws
    return [
        'site'  => $try(fn() => attacksHealthOk(true, attacksDiskPct("$root/data"))),
        'chat'  => $try(fn() => (bool)$db->query('SELECT 1 FROM rooms LIMIT 1')->fetchColumn() && $read('transmissions')),
        'games' => $try(fn() => $read('spia_rooms') && $read('game_scores') && is_readable("$root/lib/botola-q.json")),
        'notes' => $try(fn() => $read('class_items') && $read('class_docs') && is_writable(is_dir("$root/data/appunti") ? "$root/data/appunti" : "$root/data")),
        // mail: off without a sender; not working when a message has been waiting for more than an hour and nothing was sent after it (one refused address is not a fault)
        'mail'  => (string)envValue('MAIL_DRIVER', '') === '' ? null
            : $try(function () use ($db) {
                $st = $db->prepare("SELECT 1 FROM mail_queue WHERE status = 'pending' AND created_at < CAST(:t AS INTEGER)
                    AND created_at > (SELECT COALESCE(MAX(sent_at), 0) FROM mail_queue WHERE status = 'sent') LIMIT 1");
                $st->execute([':t' => time() - 3600]);
                return !$st->fetchColumn();
            }),
    ];
}

/** What the page shows, at most one minute old: 'now', the days that have measures (day => part => [ok, bad]; null = cannot be read) and the time of the last one. */
function statoRead(): array {
    return cachedJson(dirname(__DIR__, 2) . '/data/stato_cache.json', STATO_CACHE_TTL, function (): array {
        $out = ['generated_at' => time(), 'now' => statoNow(), 'days' => null, 'measured' => 0];
        if (!$out['now']['site']) return $out;
        try {
            $db = getDbConnection();
            $st = $db->prepare('SELECT day, part, ok, bad FROM status_days WHERE day > :d');
            $st->execute([':d' => statoDay(time() - STATO_DAYS * 86400)]);
            $out['days'] = [];
            foreach ($st->fetchAll() as $r) $out['days'][$r['day']][$r['part']] = [(int)$r['ok'], (int)$r['bad']];
            $out['measured'] = (int)$db->query("SELECT value FROM app_settings WHERE key = 'status_measured'")->fetchColumn();
        } catch (Throwable $e) { /* the page says the history cannot be read */ }
        return $out;
    });
}

function statoDay(int $t): string {
    return (new DateTimeImmutable("@$t"))->setTimezone(new DateTimeZone(STATO_TZ))->format('Y-m-d');
}

/** Asks the site from outside. [part => bool|null]; everything false when it does not answer or fails (5xx); null = the measure itself did not work (no name resolution, a challenge page...). */
function statoAsk(): ?array {
    $ch = curl_init(siteUrl() . '/api/stato.php');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10, CURLOPT_USERAGENT => 'status-check/1.0']);
    $body = curl_exec($ch);
    $err = curl_errno($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if ($code >= 500 || in_array($err, [CURLE_COULDNT_CONNECT, CURLE_OPERATION_TIMEDOUT, CURLE_GOT_NOTHING, CURLE_RECV_ERROR], true)) return array_fill_keys(STATO_PARTS, false);
    $now = $code === 200 ? (json_decode((string)$body, true)['now'] ?? null) : null;
    return is_array($now) && array_keys($now) === STATO_PARTS ? $now : null;
}

/** One measure, if the last one is at least STATO_EVERY seconds old. True when it was written. */
function statoMeasure(PDO $db, int $now): bool {
    if (strtolower((string)envValue('STATUS_MEASURE', 'true')) === 'false') return false;
    // claimed first, so two programs never count the same five minutes; 20 seconds of tolerance for a timer that comes a little early
    $st = $db->prepare("UPDATE app_settings SET value = CAST(:n AS INTEGER) WHERE key = 'status_measured' AND CAST(value AS INTEGER) <= CAST(:t AS INTEGER)");
    $st->execute([':n' => $now, ':t' => $now - STATO_EVERY + 20]);
    if ($st->rowCount() !== 1 || !($parts = statoAsk())) return false;
    $db->exec('BEGIN IMMEDIATE');
    try {
        $add = $db->prepare('INSERT INTO status_days (day, part, ok, bad) VALUES (:d, :p, CAST(:o AS INTEGER), 1 - CAST(:o AS INTEGER)) ON CONFLICT(day, part) DO UPDATE SET ok = ok + excluded.ok, bad = bad + excluded.bad');
        foreach ($parts as $part => $ok) if ($ok !== null) $add->execute([':d' => statoDay($now), ':p' => $part, ':o' => (int)$ok]);
        $db->prepare('DELETE FROM status_days WHERE day < :d')->execute([':d' => statoDay($now - (STATO_DAYS + 5) * 86400)]);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        try { $db->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
        throw $e;
    }
    return true;
}

/** How a day is drawn: 'none' not measured, 'ok', 'part' some measures failed, 'bad' most failed. */
function statoDayState(?array $n): string {
    [$ok, $bad] = $n ?? [0, 0];
    return !$ok && !$bad ? 'none' : (!$bad ? 'ok' : ($bad > $ok ? 'bad' : 'part'));
}
