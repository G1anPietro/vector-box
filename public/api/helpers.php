<?php
// public/api/helpers.php
// Shared helpers: env loading, client IP, JSON responses, CSRF/admin guards, credentials.

/** Shown when someone registers without confirming the privacy page and the minimum age (14, or a parent's consent). */
const REGISTER_TERMS_ERROR = 'To register you must confirm you have read the privacy page and are at least 14 years old (or have a parent\'s consent).';

function envValue(string $key, ?string $default = null): ?string {
    static $fileVars = null;

    $v = getenv($key);
    if ($v !== false && $v !== '') {
        return $v;
    }

    if ($fileVars === null) {
        $fileVars = [];
        $path = dirname(__DIR__, 2) . '/.env';
        if (is_readable($path)) {
            foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                $line = trim($line);
                if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) continue;
                [$k, $val] = explode('=', $line, 2);
                $fileVars[trim($k)] = trim(trim($val), "\"'");
            }
        }
    }
    return $fileVars[$key] ?? $default;
}

function trustedProxies(): array {
    return array_values(array_filter(array_map('trim', explode(',', envValue('TRUSTED_PROXIES', '127.0.0.1,::1')))));
}

/**
 * Real client IP. X-Forwarded-For is honoured ONLY when the request comes from a
 * trusted proxy (TRUSTED_PROXIES, default localhost), otherwise it is attacker-controlled.
 */
/** Is $ip one of the entries (a plain address or a CIDR range such as 173.245.48.0/20)? IPv4 and IPv6. */
function ipInList(string $ip, array $list): bool {
    $bin = @inet_pton($ip);
    if ($bin === false) return false;
    foreach ($list as $entry) {
        [$net, $bits] = array_pad(explode('/', (string)$entry, 2), 2, null);
        $nb = @inet_pton((string)$net);
        if ($nb === false || strlen($nb) !== strlen($bin)) continue;
        $bits = $bits === null ? strlen($nb) * 8 : (int)$bits;
        if ($bits < 0 || $bits > strlen($nb) * 8) continue;
        $bytes = intdiv($bits, 8); $rest = $bits % 8;
        if (substr($bin, 0, $bytes) !== substr($nb, 0, $bytes)) continue;
        if ($rest === 0 || ((ord($bin[$bytes]) ^ ord($nb[$bytes])) >> (8 - $rest)) === 0) return true;
    }
    return false;
}

function getClientIp(): string {
    $remote = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    $trusted = trustedProxies();

    if (ipInList($remote, $trusted) && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $chain = array_map('trim', explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']));
        for ($i = count($chain) - 1; $i >= 0; $i--) {
            if (filter_var($chain[$i], FILTER_VALIDATE_IP) && !ipInList($chain[$i], $trusted)) {
                return $chain[$i];
            }
        }
    }
    return $remote;
}

function isHttps(): bool {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') return true;
    return ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'
        && in_array($_SERVER['REMOTE_ADDR'] ?? '', trustedProxies(), true);
}

function jsonResponse(array $data, int $status = 200): void {
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE);   // text from outside (a DNS record, a parameter) may not be UTF-8: without this the answer would be empty
    exit();
}

/**
 * A refusal the page can act on: {success:false, code, error}. `code` is a short stable word the JS switches on
 * (not_found, forbidden, slow_down...), `error` the English sentence shown as a fallback. Stops the request.
 */
function jsonFail(string $code, string $message, int $status = 400): void {
    jsonResponse(['success' => false, 'code' => $code, 'error' => $message], $status);
}

/** Log the real error server-side, return a generic message to the client. */
function failInternal(string $source, Throwable $e, string $publicMessage = 'Internal server error'): void {
    require_once __DIR__ . '/debug_logger.php';
    logSystemError($source, $e->getMessage());
    jsonResponse(['success' => false, 'error' => $publicMessage], 500);
}

function requireCsrf(): void {
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $token = $_SESSION['csrf_token'] ?? '';
    if ($token === '' || !is_string($sent) || !hash_equals($token, $sent)) {
        jsonResponse(['success' => false, 'error' => 'FORBIDDEN: Invalid or missing CSRF token'], 403);
    }
}

/**
 * The session caches user_id / is_admin for days: ask the DB whether the account still exists (deleted on another
 * device) and is still an admin (demoted). One indexed primary-key read, cached for the request.
 */
function sessionAccountRow(): ?array {
    static $row = false;
    if ($row === false) {
        try {
            $st = getDbConnection()->prepare('SELECT is_admin FROM accounts WHERE id = :id');
            $st->execute([':id' => (int)($_SESSION['user_id'] ?? 0)]);
            $row = $st->fetch() ?: null;
            $st->closeCursor();
        } catch (Throwable $e) {
            // the database is busy: believe the session for this one request (initSession does the same) instead of a bare 500
            $row = ['is_admin' => (int)($_SESSION['is_admin'] ?? 0)];
        }
    }
    return $row;
}

/** Admin by the database, not by the cached session flag (a demoted admin must not keep admin rights for days). */
function sessionIsAdmin(): bool {
    if (empty($_SESSION['is_admin']) || empty($_SESSION['user_id'])) return false;
    $row = sessionAccountRow();
    return !empty($row['is_admin']);
}

function requireAdmin(): void {
    $row = empty($_SESSION['is_admin']) || empty($_SESSION['user_id']) ? null : sessionAccountRow();
    if (!$row || empty($row['is_admin'])) {
        jsonResponse(['success' => false, 'error' => 'UNAUTHORIZED: Admin privileges required'], 403);
    }
    adminLogRequest((int)($_SESSION['user_id'] ?? 0), (string)($_SESSION['username'] ?? ''));
}

/** Admin action log: remember what this admin POST asks for and, when the request ends with a success status, write one row to admin_log.
 *  Only a short whitelist of fields is kept (never message texts, passwords or mail bodies). GET requests are not logged.
 *  $in: what was asked, when it is not in the request body as fields (the chat commands). */
function adminLogRequest(int $adminId, string $adminName, ?array $in = null): void {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') return;
    $in ??= readJsonBody() ?: $_POST;
    $detail = [];
    foreach (['action', 'flag', 'value', 'minutes', 'status', 'id', 'slug', 'room_id', 'audience'] as $k) {
        if (isset($in[$k]) && is_scalar($in[$k])) $detail[$k] = textCut((string)$in[$k], 60);
    }
    $target = (int)($in['user_id'] ?? 0);
    $targetName = isset($in['username']) && is_string($in['username']) ? textCut($in['username'], 64) : '';   // some endpoints name the person, not the id
    ob_start();   // to see at the end whether the endpoint said success:false (several answer failure with HTTP 200); PHP flushes it by itself afterwards
    $script = basename((string)($_SERVER['SCRIPT_NAME'] ?? ''), '.php');
    register_shutdown_function(function () use ($adminId, $adminName, $detail, $target, $targetName, $script) {
        if (http_response_code() >= 400 || !function_exists('getDbConnection')) return;
        if (preg_match('/"success"\s*:\s*false/', substr((string)ob_get_contents(), 0, 400))) return;   // refused or did nothing: not an action
        try {
            $db = getDbConnection();
            $name = $targetName;
            if ($target > 0) {
                $st = $db->prepare('SELECT username FROM accounts WHERE id = :i');
                $st->execute([':i' => $target]);
                $name = (string)$st->fetchColumn();
                $st->closeCursor();
            } elseif ($name !== '') {   // the id is what ties the row to the person (export, erasure, a later rename)
                $st = $db->prepare('SELECT id FROM accounts WHERE username = :u');
                $st->execute([':u' => $name]);
                $target = (int)$st->fetchColumn();
                $st->closeCursor();
            }
            $db->prepare('INSERT INTO admin_log (admin_id, admin_name, script, action, target_user_id, target_name, detail, created_at)
                          VALUES (:a, :an, :s, :ac, :t, :tn, :d, :n)')
               ->execute([':a' => $adminId, ':an' => $adminName, ':s' => $script, ':ac' => (string)($detail['action'] ?? ''),
                          ':t' => $target > 0 ? $target : null, ':tn' => $name, ':d' => json_encode($detail), ':n' => time()]);
        } catch (Throwable $e) { /* a log failure must never break the admin's request */ }
    });
}

function requireLogin(): void {
    if (empty($_SESSION['user_id']) || !sessionAccountRow()) {
        jsonResponse(['success' => false, 'error' => 'UNAUTHENTICATED: Login required'], 401);
    }
}

/**
 * For the class-notes API: a logged-in user, or (only for the example class) a visitor with no account, who may read (GET)
 * and try a quiz (quiz_answer) and nothing else. The visitor counts as user 0: not a member of anything, so classCanView()
 * lets them into the example class only.
 */
function requireLoginOrDemoGuest(): void {
    if (!empty($_SESSION['user_id'])) return;
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') return;
    $body = json_decode((string)file_get_contents('php://input'), true);
    if (is_array($body) && ($body['action'] ?? '') === 'quiz_answer') return;
    jsonResponse(['success' => false, 'error' => 'UNAUTHENTICATED: Login required'], 401);
}

/** True when either user blocked the other. */
function dmBlocked(PDO $db, int $a, int $b): bool {
    $st = $db->prepare('SELECT 1 FROM dm_blocks WHERE (blocker_id = :a AND blocked_id = :b) OR (blocker_id = :b AND blocked_id = :a)');
    $st->execute([':a' => $a, ':b' => $b]);
    return (bool)$st->fetchColumn();
}

function readJsonBody(): array {
    $data = json_decode(file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

/** Username rules for NEW accounts. Returns an error string or null. */
function validateNewUsername(string $username): ?string {
    if (!preg_match('/^[A-Za-z0-9_\-]{3,32}$/', $username)) {
        return 'Username must be 3-32 characters: letters, digits, "_" or "-"';
    }
    if (stripos($username, 'guest_') === 0) {
        return 'Username prefix "guest_" is reserved';
    }
    // names that look like staff: nobody may pose as the admin in the chat
    if (preg_match('/^(admin|administrator|root|system|mod|moderator|staff|support|vector[-_]?box)[-_0-9]*$|^demo_/i', $username)) {
        return 'That username is reserved';
    }
    return null;
}

/** Password rules for NEW passwords (bcrypt truncates at 72 bytes). */
function validateNewPassword(string $password): ?string {
    if (strlen($password) < 8) return 'Password must be at least 8 characters';
    if (strlen($password) > 72) return 'Password must be at most 72 bytes';
    return null;
}

/** Constant-ish time verify so unknown users cost the same as wrong passwords. */
function verifyPasswordSafe(?array $account, string $password): bool {
    static $dummy = '$2y$12$dWm5.KlPiOxdMF07PG0SdOk2ntcswGaKzrxpQ2tBh/l6ztOX7.pMm';   // same cost as PASSWORD_DEFAULT on PHP 8.4+, so an unknown user takes as long as a wrong password
    $hash = $account['password_hash'] ?? $dummy;
    $ok = password_verify($password, $hash);
    return $account !== null && $ok;
}

/** Forms that can't carry a CSRF token yet (login, register, logout): refuse them when another website sends them (login CSRF). */
function refuseCrossSite(): void {
    if (strtolower($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'none') === 'cross-site') {
        http_response_code(403);
        exit('This request must start from vector-box.');
    }
}

const SESSION_DAYS = 30;   // a sign-in lasts this long after its last use: the cookie, the session file and its row in account_sessions

/** Writable session start (does not close it). Uses the same cookie/save-path config as initSession(). */
function startWritableSession(): void {
    if (session_status() !== PHP_SESSION_NONE) return;

    $dir = dirname(__DIR__, 2) . '/data/sessions';
    if (!is_dir($dir)) @mkdir($dir, 0700, true);

    session_save_path($dir);
    // Debian/Ubuntu ship session.gc_probability = 0 and clean only /var/lib/php/sessions
    // with a cron job, so files in our own save path would never be deleted.
    // Run PHP's GC on ~1% of requests; it removes files idle longer than the cookie lifetime.
    ini_set('session.gc_probability', '1');
    ini_set('session.gc_divisor', '100');
    ini_set('session.gc_maxlifetime', (string)(86400 * SESSION_DAYS));
    ini_set('session.use_strict_mode', '1');   // refuse session ids the server never issued
    session_set_cookie_params([
        'lifetime' => 86400 * SESSION_DAYS,
        'path'     => '/',
        'secure'   => isHttps(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** Create an authenticated session: regenerates the ID (anti-fixation) and persists data. */
function establishSession(array $account): string {
    startWritableSession();
    require_once __DIR__ . '/sessions_lib.php';
    try {   // signing in again in the same browser: the old session id dies here, so its line in the device list goes too
        getDbConnection()->prepare('DELETE FROM account_sessions WHERE sid_hash = :h')->execute([':h' => sessionSidHash()]);
    } catch (Throwable $e) { /* busy database: a stale line must not break a login */ }
    session_regenerate_id(true);

    $csrf = bin2hex(random_bytes(32));
    $_SESSION['user_id']    = (int)$account['id'];
    $_SESSION['username']   = $account['username'];
    $_SESSION['theme']      = $account['theme'] ?? 'monochrome';
    $_SESSION['is_admin']   = (int)($account['is_admin'] ?? 0);
    $_SESSION['csrf_token'] = $csrf;
    sessionTrack((int)$account['id']);   // "where you are signed in"; sets $_SESSION['tracked'], so it must run before the close
    session_write_close();

    return $csrf;
}

/** Shape of one chat message as sent to the browser (feed, streams, hub). */
function formatTransmission(array $row): array {
    $timestamp = !empty($row['created_at']) ? $row['created_at'] : date('Y-m-d H:i:s');
    return [
        'id'         => (int)$row['id'],
        'room_id'    => !empty($row['room_id']) ? $row['room_id'] : 'general',
        'username'   => !empty($row['username']) ? $row['username'] : 'guest',
        'message'    => (string)$row['message'],
        'date'       => substr($timestamp, 0, 10),
        'created_at' => substr($timestamp, 11, 8),
    ];
}

// ------------------------------------------------------------------
// Node chat hub (optional). Enabled only when CHAT_HUB_SECRET is set in
// .env (shared with server.js). PHP stays the source of truth: it stores
// every message, then tells the hub so it can push it to open browsers.
// ------------------------------------------------------------------

function base64UrlEncode(string $raw): string {
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

function chatHubSecret(): string {
    return (string)envValue('CHAT_HUB_SECRET', '');
}

/**
 * Stream config for the browser, or null when the hub is not configured.
 * The token says who the viewer is (for the online list) and whether they may read
 * hidden (admin) rooms; the hub verifies it with the shared secret. It travels in the
 * URL (EventSource can't send headers) when the hub is on another origin; on the same origin it
 * goes in a cookie instead (chatStreamCookie). Either way it is valid for 60 seconds and ONE
 * connection only (the hub remembers the nonce). The browser asks for a fresh one before every
 * (re)connect.
 */
function chatStreamConfig(bool $isAdmin, string $username = ''): ?array {
    $secret = chatHubSecret();
    $url = (string)envValue('CHAT_STREAM_URL', '');
    if ($secret === '' || $url === '') return null;

    $body = base64UrlEncode(json_encode([
        'p'   => 'chat',
        'adm' => $isAdmin ? 1 : 0,
        'u'   => textCut($username, 50), // shown in the hub's online list
        'exp' => time() + 60,
        'n'   => bin2hex(random_bytes(8)),
    ]));
    $sig = base64UrlEncode(hash_hmac('sha256', $body, $secret, true));

    // Hub on the site's own address (a path like /api/chat/stream behind nginx): the token goes in a short-lived
    // HttpOnly cookie limited to that path, so it never appears in a URL or in the access logs.
    // A hub on another origin still gets it in the URL (cookies would not reach it).
    return ['url' => $url, 'token' => $body . '.' . $sig, 'cookie' => str_starts_with($url, '/') && !str_starts_with($url, '//')];
}

/** For a same-origin hub: puts the stream token in its cookie and removes it from the JSON. */
function chatStreamCookie(?array $cfg): ?array {
    if (!$cfg || empty($cfg['cookie']) || headers_sent()) return $cfg;
    setcookie('vb_chat_ticket', $cfg['token'], [
        'expires' => time() + 60,
        'path' => (string)parse_url($cfg['url'], PHP_URL_PATH),
        'secure' => isHttps(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    $cfg['token'] = null;
    return $cfg;
}

/**
 * Fire-and-forget push to the hub. Never throws and never blocks for long:
 * if Node is down the message is still stored and clients fall back to the
 * PHP stream.
 */
function notifyChatHub(array $event): void {
    $secret = chatHubSecret();
    if ($secret === '') return;

    $url = (string)envValue('CHAT_HUB_INTERNAL_URL', 'http://127.0.0.1:' . envValue('PORT', '3000') . '/internal/chat/publish');
    $ctx = stream_context_create(['http' => [
        'method'        => 'POST',
        'header'        => "Content-Type: application/json\r\nX-Chat-Hub-Secret: {$secret}\r\n",
        'content'       => json_encode($event),
        'timeout'       => 0.5,
        'ignore_errors' => true,
    ]]);
    @file_get_contents($url, false, $ctx);
}

/**
 * What $make() returned less than $ttl seconds ago (kept in $file; its 'generated_at' says when), or a new one. One request at a time runs
 * $make(), which may take seconds when a service is down: the others get the last result, or wait if there is none yet.
 */
function cachedJson(string $file, int $ttl, callable $make): array {
    $read = fn() => json_decode((string)@file_get_contents($file), true);
    $old = fn($d) => !is_array($d) || ($d['generated_at'] ?? 0) < time() - $ttl;
    $data = $read();
    if ($old($data) && ($lock = @fopen($file . '.lock', 'c')) && !flock($lock, LOCK_EX | LOCK_NB)) {
        if (is_array($data)) return $data;
        flock($lock, LOCK_EX);
        $data = $read();
    }
    if ($old($data)) {
        $data = $make();
        // Atomic replace so concurrent readers never see a half-written file
        $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (@file_put_contents($tmp, json_encode($data)) !== false) @rename($tmp, $file);
    }
    return $data;
}

/** Look up whether a room is hidden (admin-only to read). Unknown rooms are public. */
function isRoomHidden(PDO $db, string $roomId): bool {
    $stmt = $db->prepare("SELECT is_hidden FROM rooms WHERE id = :id");
    $stmt->execute([':id' => $roomId]);
    return (int)$stmt->fetchColumn() === 1;
}

// ------------------------------------------------------------------
// Security headers
// ------------------------------------------------------------------

// Behind nginx: nginx already adds X-Content-Type-Options and Referrer-Policy to every response, so a copy sent by PHP made the header
// arrive twice ("nosniff, nosniff"), which scanners call an unusual value. Drop PHP's copy just before the headers go out.
// A Referrer-Policy that is STRICTER than nginx's (no-referrer on the token pages) is kept.
if (PHP_SAPI !== 'cli' && str_starts_with((string)($_SERVER['SERVER_SOFTWARE'] ?? ''), 'nginx')) {
    header_register_callback(function (): void {
        header_remove('X-Content-Type-Options');
        foreach (headers_list() as $h) {
            if (strcasecmp(trim($h), 'Referrer-Policy: strict-origin-when-cross-origin') === 0) header_remove('Referrer-Policy');
        }
    });
}

/** Baseline headers for every PHP response (sent when helpers.php is loaded). */
function sendBaseSecurityHeaders(): void {
    if (PHP_SAPI === 'cli' || headers_sent()) return;
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    // Other sites cannot keep a handle on our windows (tab-nabbing, cross-window leaks)
    header('Cross-Origin-Opener-Policy: same-origin');
    // Browsers that have seen the site over HTTPS never go back to plain HTTP (no downgrade on public Wi-Fi)
    if (isHttps()) header('Strict-Transport-Security: max-age=31536000; includeSubDomains; preload');
}

/**
 * Content-Security-Policy for HTML pages (called from includes/head.php).
 * Report-only unless CSP_ENFORCE=true: violations show up in the browser console
 * without breaking anything, so the policy can be tuned before enforcing it.
 */
/** Public address of the site (for link previews and the sitemap): SITE_URL in .env, no trailing slash. */
function siteUrl(): string {
    $u = rtrim(trim((string)envValue('SITE_URL', '')), '/');
    return preg_match('#^https?://[A-Za-z0-9.-]+(:\d+)?$#', $u) ? $u : 'https://talvera.site';
}

/** Description + Open Graph tags (the preview shown when a link is shared on WhatsApp, Telegram…). */
function socialMeta(string $title, string $description, string $path, string $image = '/assets/og/giochi.jpg', ?array $jsonLd = null): string {
    $e = fn($s) => htmlspecialchars($s, ENT_QUOTES);
    $base = siteUrl();
    return '<meta name="description" content="' . $e($description) . '">' . "\n"
        . '    <meta property="og:type" content="website">' . "\n"
        . '    <meta property="og:site_name" content="Talvera · vector-box">' . "\n"
        . '    <meta property="og:title" content="' . $e($title) . '">' . "\n"
        . '    <meta property="og:description" content="' . $e($description) . '">' . "\n"
        . '    <meta property="og:url" content="' . $e($base . $path) . '">' . "\n"
        . '    <meta property="og:image" content="' . $e($base . $image) . '">' . "\n"
        . '    <meta property="og:locale" content="' . (pageLang() === 'it' ? 'it_IT' : 'en_US') . '">' . "\n"
        . '    <link rel="canonical" href="' . $e($base . $path) . '">' . "\n"
        . '    <link rel="alternate" hreflang="it" href="' . $e($base . $path . (str_contains($path, '?') ? '&' : '?') . 'lang=it') . '">' . "\n"
        . '    <link rel="alternate" hreflang="en" href="' . $e($base . $path . (str_contains($path, '?') ? '&' : '?') . 'lang=en') . '">' . "\n"
        . '    <link rel="alternate" hreflang="x-default" href="' . $e($base . $path) . '">' . "\n"
        . '    <meta name="twitter:card" content="summary_large_image">' . "\n"
        . '    <meta name="twitter:title" content="' . $e($title) . '">' . "\n"
        . '    <meta name="twitter:description" content="' . $e($description) . '">' . "\n"
        . '    <meta name="twitter:image" content="' . $e($base . $image) . '">'
        . ($jsonLd ? "\n" . '    <script type="application/ld+json">' . str_replace('<', '\u003c', json_encode($jsonLd + ['@context' => 'https://schema.org'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) . '</script>' : '');
}

/** "Buy me a coffee" link (Ko-fi, Buy Me a Coffee, Liberapay…) from DONATE_URL, or '' when not set. */
function donateUrl(): string {
    $u = trim((string)envValue('DONATE_URL', ''));
    return preg_match('#^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._~%/-]*)?$#', $u) ? $u : '';
}

/** PayPal.me link for donations (DONATE_PAYPAL_URL), or ''. */
function donatePaypalUrl(): string {
    $u = trim((string)envValue('DONATE_PAYPAL_URL', ''));
    return preg_match('#^https://(www\.)?paypal\.me/[A-Za-z0-9._-]+/?$#', $u) ? $u : '';
}

/** True when at least one way to donate is configured. */
function donationsOn(): bool {
    return donateUrl() !== '' || donatePaypalUrl() !== '';
}

/** Optional goal shown on pages/dona.php: [what, goal €, raised €] or null. */
function donateGoal(): ?array {
    $what = trim((string)envValue('DONATE_GOAL_TEXT', ''));
    $goal = (float)envValue('DONATE_GOAL_EUR', '0');
    if ($what === '' || $goal <= 0) return null;
    return [textCut($what, 80), $goal, max(0.0, (float)envValue('DONATE_RAISED_EUR', '0'))];
}

/** True when this account has at least one donation recorded by the admin (shows the supporter badge). */
function accountIsSupporter(PDO $db, int $userId): bool {
    if ($userId <= 0) return false;
    $st = $db->prepare('SELECT 1 FROM donors WHERE account_id = :a LIMIT 1');
    $st->execute([':a' => $userId]);
    return (bool)$st->fetchColumn();
}

/** AdSense publisher id from .env (ca-pub-…), or '' when ads are off. */
function adsenseClient(): string {
    $c = trim((string)envValue('ADSENSE_CLIENT', ''));
    return preg_match('/^ca-pub-\d{10,20}$/', $c) ? $c : '';
}

/** Are there ads on the site? The AdSense id alone (needed while Google reviews the site) shows none: an ad unit is needed too. Until then no banner asks for a consent. */
function adsOn(): bool {
    return adsenseClient() !== '' && (trim((string)envValue('ADSENSE_SLOT_GAMES', '')) !== '' || trim((string)envValue('ADSENSE_SLOT_SUPPORT', '')) !== '');
}

/** The address people write to, also for their data: SUPPORT_EMAIL, or support@ the mail domain. Shown on contatti.php, privacy.php, termini.php and sicurezza.php. */
function supportEmail(): string {
    $a = trim((string)envValue('SUPPORT_EMAIL', ''));
    return filter_var($a, FILTER_VALIDATE_EMAIL) ? $a : 'support@' . strtolower(trim((string)envValue('MAIL_DOMAIN', 'talvera.site')));
}

/** The languages the pages are written in. English is the default; Italian for Italy. */
const SITE_LANGS = ['en', 'it'];
/** The languages a visitor can choose: es, fr and de get the English page, translated in the browser by js/lingue.js (docs/TRADUZIONI.md). */
const UI_LANGS = ['en' => 'English', 'it' => 'Italiano', 'es' => 'Español', 'fr' => 'Français', 'de' => 'Deutsch'];

/** The supported language a browser prefers (Accept-Language, by q weight), or null. "it-IT,it;q=0.9,en;q=0.8" -> 'it'. */
function langFromAccept(string $header): ?string {
    $best = null; $bestQ = -1.0;
    foreach (explode(',', $header) as $part) {
        $bits = explode(';', trim($part));
        $code = strtolower(substr(trim($bits[0]), 0, 2));
        if (!isset(UI_LANGS[$code])) continue;
        $q = 1.0;
        foreach (array_slice($bits, 1) as $b) if (preg_match('/^\s*q\s*=\s*([0-9.]+)/i', $b, $m)) $q = (float)$m[1];
        if ($q > $bestQ) { $best = $code; $bestQ = $q; }
    }
    return $bestQ > 0 ? $best : null;
}

/**
 * Which language to show. Pure function (the same rules are used by the pages, api/lang.php and the tests):
 *   1. an explicit choice: ?lang=xx, then the vb_lang cookie;
 *   2. visitors from Italy (by IP country) get Italian: the site stays Italian in Italy;
 *   3. the browser's language, when it is one we have;
 *   4. English.
 * Returns [language, source] with source = query | cookie | country | browser | default.
 */
function detectLang(?string $query, ?string $cookie, string $accept, ?string $country): array {
    $q = strtolower((string)$query);
    if (isset(UI_LANGS[$q])) return [$q, 'query'];
    $c = strtolower((string)$cookie);
    if (isset(UI_LANGS[$c])) return [$c, 'cookie'];
    if ($country === 'IT') return ['it', 'country'];
    if (($b = langFromAccept($accept)) !== null) return [$b, 'browser'];
    return ['en', 'default'];
}

/** The country of the visitor from the local database (null when unknown or no database yet). */
function visitorCountry(): ?string {
    if (!function_exists('geoipLookup')) {
        if (!is_file(__DIR__ . '/geoip.php')) return null;
        require_once __DIR__ . '/geoip.php';
    }
    return geoipLookup(getClientIp());
}

/**
 * The language the visitor reads: see detectLang(). A ?lang= choice is remembered for a year in the vb_lang cookie, readable by the
 * scripts of the static pages too (js/i18n.js), which is why it is not HttpOnly (a language is not a secret).
 */
function uiLang(): string {
    static $cached = null, $cookieSent = false;   // the cookie goes out ONCE per request: a page with 50 tt() calls used to send 50 Set-Cookie headers and nginx answered 502 ("too big header")
    $q = is_string($_GET['lang'] ?? '') ? $_GET['lang'] ?? '' : '';   // ?lang[]= is an array
    if ($cached !== null && $q === '') return $cached;
    $explicit = isset(UI_LANGS[strtolower($q)]);
    $cookie = is_string($_COOKIE['vb_lang'] ?? null) ? $_COOKIE['vb_lang'] : null;
    $needCountry = !$explicit && !isset(UI_LANGS[strtolower((string)$cookie)]);
    [$lang] = detectLang($q, $cookie, (string)($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? ''), $needCountry ? visitorCountry() : null);
    if ($explicit && !$cookieSent && !headers_sent()) {
        $cookieSent = true;
        setcookie('vb_lang', $lang, ['expires' => time() + 31536000, 'path' => '/', 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']), 'httponly' => false]);
    }
    return $cached = $lang;
}

/** The language to write the page in, 'en' or 'it': English also for who reads it in es, fr or de. */
function pageLang(): string {
    $l = uiLang();
    return in_array($l, SITE_LANGS, true) ? $l : 'en';
}

/** Picks the text of the current language from ['it' => ..., 'en' => ...] (English if the language is missing). */
function tr(array $texts): string {
    return (string)($texts[pageLang()] ?? $texts['en'] ?? reset($texts));
}

/** Short form of tr() for a line of text: the English text, then the Italian one. */
function tt(string $en, string $it): string {
    return pageLang() === 'it' ? $it : $en;
}

/** An English message from the helpers (they also go to the JSON APIs, which stay English) shown on a page: in Italian when the page is Italian. */
function trMsg(string $en): string {
    static $it = [
        'Username must be 3-32 characters: letters, digits, "_" or "-"' => 'Il nome utente deve avere 3-32 caratteri: lettere, cifre, "_" o "-"',
        'Username prefix "guest_" is reserved' => 'Il prefisso "guest_" è riservato',
        'That username is reserved' => 'Questo nome utente è riservato',
        'Password must be at least 8 characters' => 'La password deve avere almeno 8 caratteri',
        'Password must be at most 72 bytes' => 'La password può avere al massimo 72 byte',
        REGISTER_TERMS_ERROR => 'Per registrarti devi confermare di aver letto la pagina sulla privacy e di avere almeno 14 anni (o il consenso di un genitore).',
    ];
    return pageLang() === 'it' ? ($it[$en] ?? $en) : $en;
}

/** The language of a person's account ('en' or 'it'; 'en' when the account is unknown or the column is missing). */
function accountLang(PDO $db, int $userId): string {
    try {
        $st = $db->prepare('SELECT lang FROM accounts WHERE id = :id');
        $st->execute([':id' => $userId]);
        $l = (string)$st->fetchColumn();
        $st->closeCursor();
        return in_array($l, SITE_LANGS, true) ? $l : 'en';
    } catch (Throwable $e) {
        return 'en';
    }
}

function sendPageSecurityHeaders(): void {
    if (PHP_SAPI === 'cli' || headers_sent()) return;

    $connect = ["'self'"];
    $streamUrl = (string)envValue('CHAT_STREAM_URL', '');
    if (preg_match('#^(https?://[^/]+)#i', $streamUrl, $m)) {
        $connect[] = $m[1]; // chat hub on another origin
    }

    // The page of the Wii Remotes gives what the phones send to a program on the same computer (assets/telecomando/telecomandi.py).
    if (defined('VB_PAD_PAGE')) $connect[] = 'ws://127.0.0.1:26761';

    // Pages that show Google ads (they define VB_ADS_PAGE before including head.php, and only
    // when adsOn()) must let AdSense and Google's consent message load their
    // scripts, frames and images. Those pages are static content: no user input on them.
    $ads = defined('VB_ADS_PAGE') && adsOn();
    $google = 'https://*.googlesyndication.com https://*.google.com https://*.googleadservices.com '
            . 'https://*.gstatic.com https://*.doubleclick.net https://*.adtrafficquality.google';
    if ($ads) $connect[] = $google;

    // The browser of the desktop (pages/browser.php) shows other sites in a sandboxed frame: that page, and only that one, may frame any https address.
    $anySite = defined('VB_BROWSER_PAGE');

    // The desktop plays the sounds and videos a visitor brought into it: they are blob: addresses.
    $files = defined('VB_FILES_PAGE');

    $policy = implode('; ', array_filter([
        "default-src 'self'",
        "script-src 'self'" . ($ads ? " $google" : ''),
        // many inline style="" attributes and element.style writes; epub.js loads the book's CSS as blob:
        "style-src 'self' 'unsafe-inline' blob:",
        "img-src 'self' data: blob:" . ($ads ? ' https:' : ''),
        // fonts embedded in EPUBs are loaded as blob: too
        "font-src 'self' data: blob:",
        'connect-src ' . implode(' ', $connect),
        $files ? "media-src 'self' blob:" : '',
        "worker-src 'self' blob:",
        // epub.js renders chapters in blob:/srcdoc iframes
        "frame-src 'self' blob: data:" . ($ads ? " $google" : '') . ($anySite ? ' https:' : ''),
        "frame-ancestors 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ]));

    $enforce = strtolower((string)envValue('CSP_ENFORCE', 'false')) === 'true';
    header(($enforce ? 'Content-Security-Policy: ' : 'Content-Security-Policy-Report-Only: ') . $policy);
}

sendBaseSecurityHeaders();

const GUEST_BAN_MINUTES = 720;   // 12 hours: a school or an office shares one address, so a guest is never blocked for longer

/** The connection a guest writes from: the IPv4 address, or the /64 of an IPv6 one (a phone changes the rest by itself). */
function guestNet(string $ip): string {
    $bin = @inet_pton($ip);
    return $bin !== false && strlen($bin) === 16 ? bin2hex(substr($bin, 0, 8)) : $ip;
}

/**
 * Blocks (minutes > 0) or unblocks (0) a guest from writing, found by the connection of their last chat message or guestbook entry.
 * Called for a banned account too, so that signing out is not a way around. People with an account on the same connection
 * are not touched. False = no such guest (or the address was already deleted).
 */
function guestBan(PDO $db, string $username, int $minutes): bool {
    $st = $db->prepare("SELECT sender_ip FROM (SELECT sender_ip, created_at FROM transmissions WHERE username = :u
        UNION ALL SELECT sender_ip, created_at FROM guestbook WHERE username = :u) WHERE sender_ip != '' ORDER BY created_at DESC LIMIT 1");
    $st->execute([':u' => $username]);
    $ip = (string)$st->fetchColumn();
    if ($minutes <= 0) {   // by name and by connection: the block may carry the name of someone else on it
        $st = $db->prepare('DELETE FROM guest_bans WHERE username = :u OR net = :n');
        $st->execute([':u' => $username, ':n' => $ip === '' ? '' : guestNet($ip)]);
        return $st->rowCount() > 0;
    }
    if ($ip === '') return false;
    $db->prepare('INSERT INTO guest_bans (net, username, until) VALUES (:n, :u, :t) ON CONFLICT(net) DO UPDATE SET username = :u, until = MAX(until, excluded.until)')
        ->execute([':n' => guestNet($ip), ':u' => $username, ':t' => time() + 60 * min($minutes, GUEST_BAN_MINUTES)]);
    return true;
}

function isGuestName(string $username): bool {
    return (bool)preg_match('/^guest_[0-9a-f]{8}$/', $username);
}

/** Ban / timeout check: accounts by account, guests by connection. Returns a user-facing reason, or null if allowed. */
function accountRestriction(PDO $db, ?int $userId): ?string {
    if (!$userId) {
        $stmt = $db->prepare('SELECT until FROM guest_bans WHERE net = :n AND until > :now');
        $stmt->execute([':n' => guestNet(getClientIp()), ':now' => time()]);
        $until = (int)$stmt->fetchColumn();
        return $until ? 'ACCESS RESTRICTED: Guests on this connection cannot write for ' . (int)ceil(($until - time()) / 60) . ' more minute(s)' : null;
    }
    $stmt = $db->prepare("SELECT is_banned, banned_until FROM accounts WHERE id = :id");
    $stmt->execute([':id' => $userId]);
    $acc = $stmt->fetch();
    if (!$acc) return null;
    if ((int)$acc['is_banned'] === 1) return 'ACCESS DENIED: Account permanently banned';
    if (!empty($acc['banned_until']) && strtotime($acc['banned_until']) > time()) {
        $mins = (int)ceil((strtotime($acc['banned_until']) - time()) / 60);
        return "ACCESS RESTRICTED: Timed out for {$mins} more minute(s)";
    }
    return null;
}

/** Book reader permission: admins always, others need accounts.can_read_books = 1. */
function userCanReadBooks(PDO $db, ?int $userId, bool $isAdmin): bool {
    if ($isAdmin) return true;
    if (!$userId) return false;
    $stmt = $db->prepare("SELECT can_read_books FROM accounts WHERE id = :id");
    $stmt->execute([':id' => $userId]);
    return (int)$stmt->fetchColumn() === 1;
}

/** E-mail box permission: admins always, others need accounts.can_use_mail = 1 (checked in the database, not in the session). */
function userCanUseMail(PDO $db, ?int $userId, bool $isAdmin): bool {
    if ($isAdmin) return true;
    if (!$userId) return false;
    $stmt = $db->prepare("SELECT can_use_mail FROM accounts WHERE id = :id AND is_banned = 0");
    $stmt->execute([':id' => $userId]);
    return (int)$stmt->fetchColumn() === 1;
}

/** Hunter page permission: admins always, others need accounts.can_use_hunter = 1. */
function userCanUseHunter(PDO $db, ?int $userId, bool $isAdmin): bool {
    if ($isAdmin) return true;
    if (!$userId) return false;
    $stmt = $db->prepare("SELECT can_use_hunter FROM accounts WHERE id = :id AND is_banned = 0");
    $stmt->execute([':id' => $userId]);
    return (int)$stmt->fetchColumn() === 1;
}

/**
 * A hunter list (hidden|saved) of one person. The admin's lists sit next to results.json (hunter.py reads them for the
 * ntfy alerts); everyone else gets their own users/<id>/ folder, so what one person hides or saves never touches another.
 */
function hunterListFile(string $list, ?int $userId, bool $isAdmin): string {
    $dir = dirname(envValue('HUNTER_RESULTS') ?: dirname(__DIR__, 2) . '/data/hunter/results.json');
    return ($isAdmin ? $dir : $dir . '/users/' . (int)$userId) . '/' . $list . '.json';
}

/** mbstring is optional on some hosts: fall back to byte functions. */
function textLength(string $s): int {
    return function_exists('mb_strlen') ? mb_strlen($s) : strlen($s);
}
function textCut(string $s, int $max): string {
    return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max);
}


/**
 * The themes of the desktop (index, terminal, account settings). The same ids live in js/theme.js (THEMES):
 * tests/temi.test.js checks that the two lists match. Reader themes (light, sepia, dark, black) are separate.
 */
const SYSTEM_THEMES = [
    'monochrome' => 'Monochrome', 'cyan' => 'Cyan', 'matrix' => 'Matrix', 'amber' => 'Amber', 'cyberpunk' => 'Cyberpunk',
    'dracula' => 'Dracula', 'synthwave' => 'Synthwave', 'nord' => 'Nord', 'blood' => 'Blood', 'catppuccin' => 'Catppuccin',
    'gruvbox' => 'Gruvbox', 'solarized' => 'Solarized', 'tokyonight' => 'Tokyo Night', 'rosepine' => 'Rosé Pine',
    'ocean' => 'Ocean', 'forest' => 'Forest', 'sunset' => 'Sunset', 'ice' => 'Ice',
];
const DEFAULT_SYSTEM_THEME = 'monochrome';
const READER_THEMES = ['light', 'sepia', 'dark', 'black'];

/** <option> tags of the theme list, with $current selected. */
function systemThemeOptions(?string $current): string {
    $out = '';
    foreach (SYSTEM_THEMES as $id => $label) {
        $out .= '<option value="' . $id . '"' . ($id === $current ? ' selected' : '') . '>' . htmlspecialchars($label . ($id === DEFAULT_SYSTEM_THEME ? ' (default)' : '')) . '</option>';
    }
    return $out;
}

/** The theme saved on the account of the logged-in user (so every device shows the same), or null. */
function savedAccountTheme(): ?string {
    $uid = $_SESSION['user_id'] ?? null;
    if (!$uid) return null;
    try {
        require_once __DIR__ . '/database.php';
        $st = getDbConnection()->prepare('SELECT theme FROM accounts WHERE id = :id');
        $st->execute([':id' => $uid]);
        $t = (string)$st->fetchColumn();
        return isset(SYSTEM_THEMES[$t]) ? $t : null;
    } catch (Throwable $e) {
        return null;
    }
}
