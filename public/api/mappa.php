<?php
// public/api/mappa.php — the map pictures of "Hide and seek in town" and of "Change the GPS position" (js/mappe.js).
// GET ?z=15&x=17000&y=11700 with the header X-Spia-Device (a room of the game) or signed in -> a 256 x 256 PNG of OpenStreetMap
//     400 bad_tile   403 no_device   404 off   429 slow_down   502 unavailable
//
// The pictures pass through here so that OpenStreetMap never sees the players' addresses. Rules of their server that this file keeps
// (operations.osmfoundation.org/policies/tiles): a User-Agent of our own, their cache times (at least 7 days), If-None-Match for an old
// picture, nothing fetched that nobody is looking at, no headless browsing: only a phone inside a room of the game, or an account, may ask.
// The attribution is on the map. The copies are in data/tmp/tiles (not in the backup); retention.php throws away the old ones. Switch: MAPS=false in .env. MAP_USER_AGENT should name the site and a contact address.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/spia_lib.php';

const MAP_MIN_ZOOM = 11;      // of the game; an account can see the whole world
const MAP_WORLD_ZOOM = 2;
const MAP_MAX_ZOOM = 18;
const MAP_KEEP = 7 * 86400;
const MAP_PER_ADDRESS = 400;  // new pictures an hour: a match in a new place takes about forty
const MAP_PER_DAY = 10000;    // new pictures for everybody together: about 200 MB
const MAP_PAUSE = 15;         // seconds without asking, when the map server does not answer or says no: each wait holds a PHP process

/** One picture from the map server: [status, body, etag, seconds it may be kept]. MAP_BASE_URL (.env only) is for the tests. */
function mapFetch(string $path, ?string $etag): array {
    $keep = MAP_KEEP;
    $newTag = null;
    $ch = curl_init((rtrim((string)envValue('MAP_BASE_URL', ''), '/') ?: 'https://tile.openstreetmap.org') . $path);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 4,
        CURLOPT_MAXFILESIZE => 500000,
        CURLOPT_USERAGENT => (string)envValue('MAP_USER_AGENT', '') ?: 'TownHideAndSeek/1.0',
        CURLOPT_HTTPHEADER => $etag ? ["If-None-Match: $etag"] : [],
        CURLOPT_HEADERFUNCTION => function ($ch, string $line) use (&$keep, &$newTag) {
            if (preg_match('/^etag:\s*((?:W\/)?"[^"\r\n]{1,200}")/i', $line, $m)) $newTag = $m[1];
            if (preg_match('/^cache-control:.*max-age=(\d{1,9})/i', $line, $m)) $keep = min(60 * 86400, max(MAP_KEEP, (int)$m[1]));
            return strlen($line);
        },
    ]);
    $body = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return [$code, (string)$body, $newTag, $keep];
}

/** Written aside and renamed: another request never reads half a picture. The first line is the memo, then the PNG. */
function mapStore(string $file, string $png, ?string $etag, int $keep): void {
    if (!is_dir(dirname($file)) && !@mkdir(dirname($file), 0750, true) && !is_dir(dirname($file))) return;
    $tmp = $file . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, json_encode(['until' => time() + $keep, 'etag' => $etag]) . "\n" . $png) !== false) @rename($tmp, $file);
}

try {
    if (strtolower((string)envValue('MAPS', 'true')) === 'false') jsonFail('off', 'The maps are switched off', 404);
    $n = fn(string $k) => preg_match('/^\d{1,7}$/D', (string)($_GET[$k] ?? '')) ? (int)$_GET[$k] : -1;
    [$z, $x, $y] = [$n('z'), $n('x'), $n('y')];
    if ($z < MAP_WORLD_ZOOM || $z > MAP_MAX_ZOOM || $x < 0 || $y < 0 || $x >= 2 ** $z || $y >= 2 ** $z) jsonFail('bad_tile', 'No such place', 400);

    if (isset($_SERVER['HTTP_X_SPIA_DEVICE'])) {
        $hash = spiaTokenHash((string)$_SERVER['HTTP_X_SPIA_DEVICE']);
        $st = getDbConnection()->prepare("SELECT 1 FROM spia_devices d JOIN spia_rooms r ON r.id = d.room_id WHERE d.token_hash = :h AND r.game = 'nascondino'");
        $st->execute([':h' => $hash]);
        if (!$st->fetchColumn()) jsonFail('no_device', 'Only for a room of the game', 403);
        if ($z < MAP_MIN_ZOOM) jsonFail('bad_tile', 'No such place', 400);
        $who = 'dev:' . substr($hash, 0, 24);
    } else {
        initSession();
        if (empty($_SESSION['user_id']) || !sessionAccountRow()) jsonFail('no_device', 'Only for a room of the game or an account', 403);
        $who = 'user:' . (int)$_SESSION['user_id'];
    }
    if (!checkRateLimit('map_tiles', 600, 600, $who)) jsonFail('slow_down', 'Too many requests, try again later', 429);

    $file = dirname(__DIR__, 2) . "/data/tmp/tiles/$z/$x/$y";
    [$memo, $png] = array_pad(explode("\n", (string)@file_get_contents($file), 2), 2, '');
    $memo = json_decode($memo, true) ?: ['until' => 0, 'etag' => null];
    if ($memo['until'] <= time()) {
        // over the limit, or with their server down, an old picture is still a good map
        $down = dirname(__DIR__, 2) . '/data/tmp/tiles/down';
        $may = time() - (int)@filemtime($down) > MAP_PAUSE && checkRateLimit('map_new', MAP_PER_ADDRESS, 3600) && checkRateLimit('map_all', MAP_PER_DAY, 86400, 'all');
        [$code, $body, $etag, $keep] = $may ? mapFetch("/$z/$x/$y.png", $png !== '' ? $memo['etag'] : null) : [-1, '', null, 0];
        if (in_array($code, [0, 403, 429], true) && (is_dir(dirname($down)) || @mkdir(dirname($down), 0750, true))) @touch($down);
        if ($code === 200 && str_starts_with($body, "\x89PNG")) mapStore($file, $png = $body, $etag, $keep);
        elseif ($code === 304 && $png !== '') mapStore($file, $png, $etag ?? $memo['etag'], $keep);
        elseif ($png === '') jsonFail('unavailable', 'The map does not answer', 502);
    }
    header('Content-Type: image/png');
    header('Cache-Control: private, max-age=' . MAP_KEEP);
    header('Content-Length: ' . strlen($png));
    echo $png;
} catch (Throwable $e) {
    failInternal('MAP', $e);
}
