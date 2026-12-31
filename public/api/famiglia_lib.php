<?php
// public/api/famiglia_lib.php — the machines of the house and the alerts sent to the owner's phone (pages/famiglia.php, admin only).
//
// .env: FAMILY_MACHINES  "name|address|MAC|user, name|address, name": the address is pinged, the MAC gives the button that turns it on, a bare name only reports by itself;
//                        the user gives the buttons of FAMILY_ACTIONS, over SSH
//       FAMILY_SSH_KEY   the key for that; next to it <key>.hosts, the known host keys. On the machine the key must be tied to one program (command="..." in authorized_keys):
//                        this site is public, whoever broke in must find those words there and not a shell
//       FAMILY_TOKEN     the secret (32 characters or more) with which a machine sends its own state (tools/famiglia-invia.py -> api/famiglia.php)
// The alerts are read back from ntfy: whoever sends one there (the site, the backup, the server's own checks) needs no change to appear here.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/attacks.php';   // attacksNotify()

const FAMILY_ACTIONS = ['monitor_on' => 'monitor-on', 'monitor_off' => 'monitor-off', 'lock' => 'lock', 'unlock' => 'unlock', 'hibernate' => 'hibernate', 'off' => 'shutdown'];   // asked by the page => said to the machine
const FAMILY_FRESH = 1500;         // seconds: a machine sends when something changes, or every 10 minutes; silent for this long it is off, asleep or without network
const FAMILY_LOW_BATTERY = 20;     // %
const ALERTS_EVERY = 120;          // seconds between two readings of ntfy
const ALERTS_QUIET = 2;            // ntfy priority: this one and lower (the visits) are counted, not listed one by one

/** [name => ['ip' => string, 'mac' => string, 'user' => string]], '' when missing. A wrong address, MAC or user is dropped. */
function familyMachines(): array {
    $out = [];
    foreach (explode(',', (string)envValue('FAMILY_MACHINES', '')) as $one) {
        [$name, $ip, $mac, $user] = array_map('trim', explode('|', $one)) + ['', '', '', ''];
        if (!preg_match('/^[a-z0-9-]{1,30}$/i', $name)) continue;
        $out[$name] = ['ip' => filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '', 'mac' => preg_match('/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i', $mac) ? $mac : '',
                       'user' => preg_match('/^[a-z0-9_][a-z0-9_.-]{0,31}$/i', $user) ? $user : ''];
    }
    return $out;
}

/** One ping for each address, all at the same time (a second at most): [name => bool]. */
function familyPing(array $machines): array {
    $run = $out = [];
    foreach ($machines as $name => $m) {
        if ($m['ip'] === '') continue;
        $p = proc_open(['ping', '-n', '-c', '1', '-W', '1', $m['ip']], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
        if ($p) $run[$name] = $p;
    }
    foreach ($run as $name => $p) $out[$name] = proc_close($p) === 0;
    return $out;
}

/** Everything the page shows about the machines: [name => ip, mac, on (null: never heard), at (of the last report), data]. */
function familyState(PDO $db): array {
    $machines = familyMachines();
    $reports = array_column($db->query('SELECT name, at, data FROM machine_reports')->fetchAll(), null, 'name');
    $ping = familyPing($machines);
    foreach ($machines as $name => &$m) {
        $r = $reports[$name] ?? null;
        $m['at'] = $r ? (int)$r['at'] : null;
        $m['fresh'] = $r && time() - (int)$r['at'] < FAMILY_FRESH;
        $m['data'] = $r ? (array)json_decode((string)$r['data'], true) : [];
        $m['on'] = $m['fresh'] || !empty($ping[$name]) ? true : ($r || isset($ping[$name]) ? false : null);
    }
    return $machines;
}

/** Keeps only what the page knows how to show. */
function familyClean(array $in): array {
    $pct = fn($v) => is_numeric($v) ? max(0, min(100, (int)$v)) : null;
    $out = ['battery' => $pct($in['battery'] ?? null), 'charging' => !empty($in['charging']), 'jobs' => []];
    foreach (array_slice(is_array($in['jobs'] ?? null) ? $in['jobs'] : [], 0, 20) as $j) {
        if (!is_array($j) || !is_string($j['name'] ?? null) || trim($j['name']) === '') continue;
        $out['jobs'][] = ['name' => textCut(trim($j['name']), 80), 'kind' => ($j['kind'] ?? '') === 'print' ? 'print' : 'download', 'pct' => $pct($j['pct'] ?? null),
                          'note' => is_string($j['note'] ?? null) ? textCut(trim($j['note']), 80) : ''];
    }
    return $out;
}

/** What deserves an alert between two reports of a machine: [[title, body]]. No file names: ntfy is somebody else's server. */
function familyAlerts(string $name, array $old, array $new): array {
    $low = fn(array $d) => ($d['battery'] ?? null) !== null && $d['battery'] <= FAMILY_LOW_BATTERY && empty($d['charging']);
    $out = [];
    if ($low($new) && !$low($old)) $out[] = ["$name: batteria bassa", "Batteria al {$new['battery']}%, senza caricatore."];
    $before = array_column($old['jobs'] ?? [], 'pct', 'name');
    foreach (['download' => ['download finito', 'Un download'], 'print' => ['stampa finita', 'Una stampa']] as $kind => [$title, $what]) {
        $done = count(array_filter($new['jobs'], fn($j) => $j['kind'] === $kind && $j['pct'] === 100 && isset($before[$j['name']]) && $before[$j['name']] < 100));
        if ($done) $out[] = ["$name: $title", $done === 1 ? "$what: finito al 100%." : "Finiti: $done."];
    }
    return $out;
}

/** Saves the state sent by a machine and tells the phone when something ended or the battery is low. */
function familySave(PDO $db, string $name, array $in): void {
    $new = familyClean($in);
    $db->exec('BEGIN IMMEDIATE');
    try {
        $st = $db->prepare('SELECT data FROM machine_reports WHERE name = :n');
        $st->execute([':n' => $name]);
        $old = (array)json_decode((string)$st->fetchColumn(), true);
        $db->prepare('INSERT INTO machine_reports (name, at, data) VALUES (:n, :t, :d) ON CONFLICT(name) DO UPDATE SET at = excluded.at, data = excluded.data')
           ->execute([':n' => $name, ':t' => time(), ':d' => json_encode($new, JSON_INVALID_UTF8_SUBSTITUTE)]);
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    foreach (familyAlerts($name, $old, $new) as [$t, $b]) attacksNotify($t, $b);
}

/** The Wake-on-LAN packet: 6 bytes FF and 16 times the MAC, to the whole network. */
function familyWake(string $mac): bool {
    $to = (string)envValue('FAMILY_WAKE_ADDR', '255.255.255.255:9');
    $s = @stream_socket_client('udp://' . $to, $no, $err, 2, STREAM_CLIENT_CONNECT, stream_context_create(['socket' => ['so_broadcast' => true]]));
    if (!$s) return false;
    $packet = str_repeat("\xFF", 6) . str_repeat((string)hex2bin(str_replace(':', '', $mac)), 16);
    $ok = true;
    for ($i = 0; $i < 3; $i++) $ok = @fwrite($s, $packet) === 102 && $ok;   // UDP may lose one
    fclose($s);
    return $ok;
}

/** Says one of FAMILY_ACTIONS to a machine. Its answer: "ok", "nobody" (nobody is logged in: there is no screen to command), "failed", '' when it did not answer. */
function familyTell(array $m, string $action): string {
    $key = (string)envValue('FAMILY_SSH_KEY', '');
    if ($key === '' || $m['ip'] === '' || $m['user'] === '') return '';
    $p = proc_open(['timeout', '15', 'ssh', '-n', '-T', '-F', '/dev/null', '-i', $key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'ConnectTimeout=4', '-o', 'StrictHostKeyChecking=yes',
                    '-o', "UserKnownHostsFile=$key.hosts", $m['user'] . '@' . $m['ip'], FAMILY_ACTIONS[$action]], [1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    if (!$p) return '';
    $said = trim((string)stream_get_contents($pipes[1], 200));
    fclose($pipes[1]);
    proc_close($p);
    return in_array($said, ['ok', 'nobody', 'failed'], true) ? $said : '';
}

/** Copies the new alerts from ntfy (it keeps them for 12 hours) into admin_alerts, every ALERTS_EVERY seconds at most. False: ntfy did not answer. */
function alertsCollect(PDO $db): bool {
    $urls = array_unique(array_filter([(string)envValue('NTFY_TOPIC_URL', ''), (string)envValue('VISIT_NTFY_URL', '')], fn($u) => preg_match('#^(https://|http://127\.0\.0\.1[:/])#', $u)));
    $all = true;
    foreach ($urls as $url) {
        $key = substr(hash('sha256', $url), 0, 16);   // the address is a secret: it stays in .env
        // whoever moves the clock reads; the others find it already moved
        $st = $db->prepare('INSERT INTO alert_sources (source, tried_at) VALUES (:s, :t) ON CONFLICT(source) DO UPDATE SET tried_at = excluded.tried_at WHERE tried_at <= :old');
        $st->execute([':s' => $key, ':t' => time(), ':old' => time() - ALERTS_EVERY]);
        if (!$st->rowCount()) continue;
        $st = $db->prepare('SELECT last_id FROM alert_sources WHERE source = :s');
        $st->execute([':s' => $key]);
        $since = (string)$st->fetchColumn() ?: 'all';
        $ch = curl_init(rtrim($url, '/') . '/json?poll=1&since=' . rawurlencode($since));
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 5, CURLOPT_CONNECTTIMEOUT => 2]);
        $text = curl_exec($ch);
        if ($text === false || curl_getinfo($ch, CURLINFO_HTTP_CODE) !== 200) { $all = false; continue; }
        $ins = $db->prepare('INSERT OR IGNORE INTO admin_alerts (ntfy_id, at, title, body, priority) VALUES (:i, :a, :t, :b, :p)');
        $last = null;
        $db->exec('BEGIN IMMEDIATE');
        try {
            foreach (explode("\n", $text) as $line) {
                $m = json_decode($line, true);
                if (!is_array($m) || ($m['event'] ?? '') !== 'message' || !is_string($m['id'] ?? null)) continue;
                $ins->execute([':i' => $m['id'], ':a' => (int)($m['time'] ?? time()), ':t' => textCut((string)($m['title'] ?? ''), 200), ':b' => textCut((string)($m['message'] ?? ''), 2000) . (preg_match('#^https?://\S{1,500}$#', (string)($m['click'] ?? '')) ? "\n" . $m['click'] : ''), ':p' => (int)($m['priority'] ?? 3)]);
                $last = $m['id'];
            }
            if ($last !== null) $db->prepare('UPDATE alert_sources SET last_id = :i WHERE source = :s')->execute([':i' => $last, ':s' => $key]);
            $db->exec('COMMIT');
        } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    }
    return $all;
}

/** Which line of the settings an alert belongs to (APP_KINDS_ADMIN). What is not recognised is a problem: better a sound too many than a fault nobody hears. */
function alertKind(string $title, int $priority): string {
    return match (true) {
        $priority <= ALERTS_QUIET => 'visite',
        str_ends_with($title, ': batteria bassa') => 'batteria',
        str_ends_with($title, ': download finito'), str_ends_with($title, ': stampa finita') => 'lavori',
        str_starts_with($title, 'Banned: '), $title === 'SSH guessing' => 'attacchi',
        (bool)preg_match('/^(ASTA )?\d+ EUR - /', $title) => 'hunter',
        $title === 'Daily digest', str_starts_with($title, 'Music Sync Complete') => 'riepilogo',
        $title === 'New Public Terminal Transmission' => 'scritti',
        default => 'problemi',
    };
}

/** The alerts after $seen for the app: the important ones one by one (the newest 10), the visits in one line. */
function alertsForApp(PDO $db, int $seen, bool $it): array {
    $st = $db->prepare('SELECT id, title, body, priority FROM admin_alerts WHERE id > :s AND priority > ' . ALERTS_QUIET . ' ORDER BY id DESC LIMIT 10');
    $st->execute([':s' => $seen]);
    $items = array_map(fn($r) => ['id' => 'a' . $r['id'], 'channel' => 'avvisi', 'kind' => alertKind($r['title'], (int)$r['priority']), 'title' => $r['title'] ?: 'Server', 'body' => $r['body'], 'url' => '/pages/famiglia.php'], $st->fetchAll());
    $st = $db->prepare('SELECT COUNT(*) FROM admin_alerts WHERE id > :s AND priority <= ' . ALERTS_QUIET);
    $st->execute([':s' => $seen]);
    if ($n = (int)$st->fetchColumn()) $items[] = ['id' => 'visite', 'channel' => 'avvisi', 'kind' => 'visite', 'title' => $it ? 'Visite al sito' : 'Visits to the site', 'url' => '/pages/famiglia.php',
        'body' => $it ? ($n === 1 ? 'Una visita nuova' : "$n visite nuove") : ($n === 1 ? 'A new visit' : "$n new visits")];
    return $items;
}
