<?php
// public/api/visits.php — visit log + phone notification for every NEW visit.
//
// recordVisit() is called by api/visit.php, the beacon that every page sends (js/visit.js) when somebody
// touches it or stays on it: four "visits" out of five were programs that pretend to be a browser and only
// read the HTML (January 2027). A visit is "new" when the same visitor
// (IP + browser) has not been seen for VISIT_GAP_MIN minutes (default 30): then one line
// goes to data/visits.log and one ntfy notification is sent, after the page has been
// delivered (never slows the page down). Page views inside a visit are not logged.
//
// Skipped (but counted by bots.php): bots and crawlers, the server itself (health checks), link previews/prefetch.
// Not counted: admins. Not notified (but logged): anything beyond VISIT_NOTIFY_MAX_PER_HOUR.
// .env: VISIT_NTFY_URL (default: NTFY_TOPIC_URL), VISIT_NOTIFY=false to turn the
// notifications off, VISIT_GAP_MIN, VISIT_NOTIFY_MAX_PER_HOUR (default 20).
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/bots.php';

const VISIT_LOG_MAX_BYTES = 2 * 1024 * 1024;   // then rotated to visits.log.1

/** "Firefox, Android" — just enough to recognise who it is. */
function visitDescribeUa(string $ua): string {
    $browser = 'browser';
    foreach (['Edg/' => 'Edge', 'OPR/' => 'Opera', 'SamsungBrowser' => 'Samsung Internet', 'Firefox/' => 'Firefox',
              'Chrome/' => 'Chrome', 'Safari/' => 'Safari'] as $needle => $name) {
        if (stripos($ua, $needle) !== false) { $browser = $name; break; }
    }
    $os = '';
    foreach (['Android' => 'Android', 'iPhone' => 'iPhone', 'iPad' => 'iPad', 'Windows' => 'Windows',
              'Mac OS X' => 'Mac', 'CrOS' => 'ChromeOS', 'Linux' => 'Linux'] as $needle => $name) {
        if (stripos($ua, $needle) !== false) { $os = $name; break; }
    }
    return $os ? "$browser, $os" : $browser;
}

/** Known sources: [group, name, pattern of the host (or of the Android app)]. The first match wins. */
const VISIT_SOURCES = [
    ['ai', 'ChatGPT', '~(^|\.)(chatgpt|openai)\.com$|^com\.openai\.~'], ['ai', 'Gemini', '~^gemini\.google\.~'], ['ai', 'Claude', '~(^|\.)claude\.ai$~'],
    ['ai', 'Perplexity', '~(^|\.)perplexity\.ai$~'], ['ai', 'Copilot', '~^copilot\.~'],
    ['search', 'Google', '~^(www\.|m\.)?google\.|googlequicksearchbox$~'], ['search', 'Bing', '~(^|\.)bing\.com$~'], ['search', 'DuckDuckGo', '~duckduckgo~'], ['search', 'Ecosia', '~ecosia~'],
    ['search', 'Yahoo', '~(^|\.)yahoo\.~'], ['search', 'Qwant', '~qwant~'], ['search', 'Brave', '~^search\.brave\.~'], ['search', 'Startpage', '~startpage~'], ['search', 'Yandex', '~(^|\.)yandex\.~'], ['search', 'Baidu', '~(^|\.)baidu\.~'],
    ['chat', 'Telegram', '~(^|\.)telegram\.|(^|\.)t\.me$~'], ['chat', 'WhatsApp', '~whatsapp|^wa\.me$~'], ['chat', 'Discord', '~discord~'], ['chat', 'Teams', '~(^|\.)teams\.~'],
    ['chat', 'Gmail', '~^mail\.google\.|^com\.google\.android\.gm$~'], ['chat', 'Outlook', '~(^|\.)outlook\.~'],
    ['social', 'Instagram', '~instagram~'], ['social', 'Facebook', '~(^|\.)(facebook|fb)\.~'], ['social', 'TikTok', '~tiktok~'], ['social', 'YouTube', '~youtube~'], ['social', 'X', '~^(www\.|mobile\.)?(x|twitter)\.com$|^t\.co$~'],
    ['social', 'Reddit', '~reddit~'], ['social', 'Snapchat', '~snapchat~'], ['social', 'Threads', '~(^|\.)threads\.~'], ['social', 'LinkedIn', '~linkedin|^lnkd\.in$~'], ['social', 'Pinterest', '~pinterest~'],
];

/** The source of a logged visit: [group, name]. Without one: ['back' | 'link' | 'none', '']. */
function visitSourceName(string $ref, string $page, bool $returning): array {
    $ref = strtolower($ref);
    if ($ref === 'invito') return ['invite', ''];
    if ($ref === 'app' || $ref === 'tauri.localhost') return ['app', ''];
    $site = strtolower((string)parse_url((string)envValue('SITE_URL', ''), PHP_URL_HOST));
    if ($ref === '' || $ref === '-' || preg_replace('/^www\./', '', $ref) === preg_replace('/^www\./', '', $site) || str_ends_with($ref, '.duckdns.org')) {   // the old address of the site
        return [$returning ? 'back' : (in_array($page, ['/', '/index.php'], true) ? 'none' : 'link'), ''];
    }
    foreach (VISIT_SOURCES as [$group, $name, $host]) if (preg_match($host, $ref)) return [$group, $name];
    return ['site', $ref];
}

/**
 * Where a visit comes from, as it goes in the log: the host of the other site, 'app' (our Android app), 'invito' (the link of a room or of
 * something made for friends) or ''. $query is the one of the page: only its kind is kept, never the code of a room.
 */
function visitSource(string $refHost, array $query, string $ua): string {
    $clean = fn(string $s) => substr(preg_replace('/[^a-z0-9._-]/', '', strtolower($s)) ?? '', 0, 80);
    $bare = fn(string $s) => preg_replace('/^www\.|:\d+$/', '', strtolower($s));
    if (str_contains($ua, ' TalveraApp/')) return 'app';
    if ($refHost !== '' && $bare($refHost) !== $bare((string)($_SERVER['HTTP_HOST'] ?? ''))) return $clean($refHost);
    // the browser inside a social app says no site, but its own name; ChatGPT and others write theirs in the link
    foreach (['Instagram' => 'instagram.com', 'FBAN' => 'facebook.com', 'FBAV' => 'facebook.com', 'musical_ly' => 'tiktok.com', 'BytedanceWebview' => 'tiktok.com', 'Snapchat' => 'snapchat.com'] as $in => $host) {
        if (str_contains($ua, $in)) return $host;
    }
    if (is_string($query['utm_source'] ?? null) && $clean($query['utm_source']) !== '') return $clean($query['utm_source']);
    if (isset($query['fbclid'])) return 'facebook.com';
    if (isset($query['room']) || isset($query['sfida'])) return 'invito';
    foreach ($query as $v) if (is_string($v) && preg_match('/^[A-Za-z0-9_-]{22}$/', $v)) return 'invito';   // js/link.js
    return '';
}

/** Who is browsing, without creating a session for people who don't have one yet. */
function visitUser(): array {
    if (session_status() !== PHP_SESSION_ACTIVE && empty($_SESSION) && isset($_COOKIE[session_name()])) {
        initSession(); // read-only: opens and closes at once
    }
    $name = (string)($_SESSION['username'] ?? '');
    $isGuest = $name === '' || str_starts_with($name, 'guest_');
    return ['name' => $isGuest ? '' : $name, 'admin' => !empty($_SESSION['is_admin'])];
}

/** Counts a game that was opened, once every half hour for each person (a reload is not another game). Only the total of the day is kept. */
function gameOpened(PDO $db, string $page, string $hash, int $now): void {
    if (!preg_match('#^/pages/([a-z0-9]+)\.(html|php)$#', $page, $m)) return;
    if (!in_array("$m[1].$m[2]", array_column(require __DIR__ . '/../includes/giochi-elenco.php', 'href'), true)) return;
    require_once __DIR__ . '/rate_limiter.php';
    if (!checkRateLimit('open_' . $m[1], 1, 1800, $hash, false)) return;
    $db->prepare('INSERT INTO game_opens (game, day, n) VALUES (:g, :d, 1) ON CONFLICT(game, day) DO UPDATE SET n = n + 1')
       ->execute([':g' => $m[1], ':d' => date('Y-m-d', $now)]);
}

/** The games everybody opened most in the last 30 days, the first one first. Without a database there are none: the page has its own. */
function mostPlayed(int $max): array {
    try {
        $st = getDbConnection()->prepare('SELECT game FROM game_opens WHERE day > :d GROUP BY game ORDER BY SUM(n) DESC, game LIMIT ' . $max);
        $st->execute([':d' => date('Y-m-d', time() - 30 * 86400)]);
        return $st->fetchAll(PDO::FETCH_COLUMN);
    } catch (Throwable $e) { return []; }
}

/**
 * Is this line of visits.log (its columns) a person? The ones with 'ok' at the end come from the beacon. Before it every request for a PHP page was a
 * visit: of those only the signed-in people are sure, and the static pages, which already needed JavaScript.
 */
function visitIsPerson(array $c): bool {
    return ($c[7] ?? '') === 'ok' || $c[2] !== '-' || str_ends_with($c[3], '.html');
}

/** $from and $query: where the beacon says they come from (visit.php). */
function recordVisit(string $page, string $from, array $query): void {
    try {
        if (PHP_SAPI === 'cli' || ($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') return;
        $purpose = strtolower(($_SERVER['HTTP_SEC_PURPOSE'] ?? '') . ($_SERVER['HTTP_PURPOSE'] ?? '') . ($_SERVER['HTTP_X_MOZ'] ?? ''));
        if (str_contains($purpose, 'prefetch') || str_contains($purpose, 'prerender')) return;

        $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400);
        if (visitIsBot($ua)) { botNotePageRequest($ua, $page); return; }
        $ip = getClientIp();
        if ($ip === '127.0.0.1' || $ip === '::1') return; // the server checking itself
        $user = visitUser();
        if ($user['admin']) return;

        $now = time();
        $gap = max(1, (int)envValue('VISIT_GAP_MIN', '30')) * 60;
        $hash = hash('sha256', $ip . '|' . $ua);
        $db = getDbConnection();
        gameOpened($db, $page, $hash, $now);

        $row = $db->prepare('SELECT last_seen FROM visitors WHERE vhash = :h');
        $row->execute([':h' => $hash]);
        $lastSeen = $row->fetchColumn();
        $isNew = $lastSeen === false || $now - (int)$lastSeen > $gap;

        if (!$isNew) {
            // same visit: refresh last_seen at most once a minute (fewer writes)
            if ($now - (int)$lastSeen > 60) {
                $db->prepare('UPDATE visitors SET last_seen = :t WHERE vhash = :h')->execute([':t' => $now, ':h' => $hash]);
            }
            return;
        }

        $db->prepare('INSERT INTO visitors (vhash, first_seen, last_seen, last_new, visits) VALUES (:h, :t, :t, :t, 1)
                      ON CONFLICT(vhash) DO UPDATE SET last_seen = :t, last_new = :t, visits = visits + 1')
           ->execute([':h' => $hash, ':t' => $now]);
        $returning = $lastSeen !== false;

        $device = visitDescribeUa($ua);
        $page = substr(preg_replace('/[^\x20-\x7E]/', '', $page) ?? '', 0, 120);
        $ref = visitSource($from, $query, $ua);

        // ---- the log file (data/, outside the web root) ----
        $logFile = dirname(__DIR__, 2) . '/data/visits.log';
        if (is_file($logFile) && filesize($logFile) > VISIT_LOG_MAX_BYTES) {
            @rename($logFile, $logFile . '.1');
        }
        $line = sprintf("%s\t%s\t%s\t%s\t%s\t%s\t%s\tok\n", date('Y-m-d H:i:s'), $ip,
            $user['name'] !== '' ? $user['name'] : '-', $page, $device, $returning ? 'returning' : 'first', $ref !== '' ? $ref : '-');
        @file_put_contents($logFile, $line, FILE_APPEND | LOCK_EX);

        // ---- the phone notification, after the response has gone out ----
        if (strtolower((string)envValue('VISIT_NOTIFY', 'true')) === 'false') return;
        $url = (string)(envValue('VISIT_NTFY_URL', '') ?: envValue('NTFY_TOPIC_URL', ''));
        if (!preg_match('#^(https://|http://127\.0\.0\.1[:/])#', $url)) return; // http only for local tests
        $max = (int)envValue('VISIT_NOTIFY_MAX_PER_HOUR', '20');
        $recent = (int)$db->query('SELECT COUNT(*) FROM visitors WHERE last_new > ' . ($now - 3600))->fetchColumn();
        if ($recent > $max) return; // a flood: still logged, not notified

        // ntfy is somebody else's server: no name and no IP leave the site (they are in the log above and in the statistics)
        $who = $user['name'] !== '' ? 'Un utente registrato' : ($returning ? 'Visitatore di ritorno' : 'Nuovo visitatore');
        [$group, $name] = visitSourceName($ref, $page, $returning);
        $from = $name ?: (['invite' => 'un invito', 'app' => 'app Talvera'][$group] ?? '');
        $body = "$who su $page\n$device" . ($from !== '' ? "\nda $from" : '');
        register_shutdown_function(function () use ($url, $body) {
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => ['Title: vector-box: nuova visita', 'Tags: eyes', 'Priority: low'],
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 4,
                CURLOPT_CONNECTTIMEOUT => 2,
            ]);
            curl_exec($ch);
            curl_close($ch);
        });
    } catch (Throwable $e) {
        // A visit counter must never break a page. A busy database (a burst of scanners while something else writes) only
        // loses one count: not worth a line in the error log.
        if (stripos($e->getMessage(), 'database is locked') !== false) return;
        require_once __DIR__ . '/debug_logger.php';
        logSystemError('VISITS', $e->getMessage());
    }
}
