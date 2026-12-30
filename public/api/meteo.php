<?php
// public/api/meteo.php — the weather of a city, for the terminal's "meteo" command.
// GET ?city=Roma&lang=it -> {success, place, country, now:{temp, feels, humidity, wind, code}, days:[{date, min, max, rain, code} x3]}
//     400 bad_city   404 off, not_found   429 slow_down   502 unavailable
// GET ?city=Roma&places -> {success, places:[{name, country, lat, lng}]}: only where it is, for the map of pages/posizione.php; signed in
//
// Data: Open-Meteo.com (CC BY 4.0: the attribution is printed by the terminal and is in pages/credits.php).
// ATTENTION: the free API is ONLY for non-commercial use, under 10000 calls a day. If the site ever shows ads or earns money, switch this
// off (METEO=false in .env) or pay for their commercial plan before.
//
// The addresses are fixed: the city is only an encoded parameter. Nothing about the visitor is sent (no IP, no browser, no name).
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

const METEO_CACHE = 1800;       // seconds a result is kept (also "no such city")
const METEO_PER_HOUR = 200;     // new searches of everybody together; each one is two calls: 9600 a day at most

/** One call to Open-Meteo: the decoded answer, or null. METEO_BASE_URL (.env only) sends both services to another server: for the tests. */
function meteoFetch(string $host, string $path, array $query): ?array {
    $base = rtrim((string)envValue('METEO_BASE_URL', ''), '/') ?: "https://$host.open-meteo.com";
    $ch = curl_init("$base/v1/$path?" . http_build_query($query));
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_TIMEOUT => 4,
        CURLOPT_MAXFILESIZE => 200000,
        CURLOPT_USERAGENT => 'weather-client/1.0',
    ]);
    $body = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    $j = $code === 200 ? json_decode((string)$body, true) : null;
    return is_array($j) ? $j : null;
}

/** The weather of a city, [] when there is no such city, null when the service does not answer. */
function meteoOf(string $city, string $lang): ?array {
    $geo = meteoFetch('geocoding-api', 'search', ['name' => $city, 'count' => 1, 'language' => $lang, 'format' => 'json']);
    if ($geo === null) return null;
    $p = $geo['results'][0] ?? null;
    if (!is_array($p) || !is_numeric($p['latitude'] ?? null) || !is_numeric($p['longitude'] ?? null)) return [];
    $w = meteoFetch('api', 'forecast', [
        'latitude' => (float)$p['latitude'], 'longitude' => (float)$p['longitude'], 'timezone' => 'auto', 'forecast_days' => 3,
        'current' => 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code',
        'daily' => 'temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code',
    ]);
    $c = $w['current'] ?? null;
    $d = $w['daily'] ?? null;
    if (!is_array($c) || !is_array($d) || !is_numeric($c['temperature_2m'] ?? null)) return null;
    $int = fn($v) => is_numeric($v) ? (int)round((float)$v) : null;
    $days = [];
    foreach (array_slice((array)($d['time'] ?? []), 0, 3) as $i => $date) {
        if (!is_string($date) || !preg_match('/^\d{4}-\d\d-\d\d$/D', $date)) continue;
        $days[] = ['date' => $date, 'min' => $int($d['temperature_2m_min'][$i] ?? null), 'max' => $int($d['temperature_2m_max'][$i] ?? null),
                   'rain' => $int($d['precipitation_probability_max'][$i] ?? null), 'code' => $int($d['weather_code'][$i] ?? null)];
    }
    return [
        'place' => textCut((string)($p['name'] ?? $city), 80), 'country' => textCut((string)($p['country'] ?? ''), 80),
        'now' => ['temp' => $int($c['temperature_2m']), 'feels' => $int($c['apparent_temperature'] ?? null), 'humidity' => $int($c['relative_humidity_2m'] ?? null),
                  'wind' => $int($c['wind_speed_10m'] ?? null), 'code' => $int($c['weather_code'] ?? null)],
        'days' => $days,
    ];
}

header('Cache-Control: no-store');
try {
    if (strtolower((string)envValue('METEO', 'true')) === 'false') jsonFail('off', 'The weather is switched off', 404);
    $city = is_string($_GET['city'] ?? null) ? trim($_GET['city']) : '';
    if (!preg_match("/^[\p{L}\p{M}\p{N} ,.'’\-]{2,60}$/uD", $city)) jsonFail('bad_city', 'Write the name of a city', 400);
    $lang = ($_GET['lang'] ?? '') === 'it' ? 'it' : 'en';
    if (!checkRateLimit('meteo', 20, 600)) jsonFail('slow_down', 'Too many requests, try again later', 429);

    if (isset($_GET['places'])) {
        initSession();
        requireLogin();
        if (!checkRateLimit('meteo_all', METEO_PER_HOUR, 3600, 'all')) jsonFail('slow_down', 'Too many requests, try again later', 429);
        $geo = meteoFetch('geocoding-api', 'search', ['name' => $city, 'count' => 6, 'language' => $lang, 'format' => 'json']);
        if ($geo === null) jsonFail('unavailable', 'The search does not answer', 502);
        $places = [];
        foreach ((array)($geo['results'] ?? []) as $p) {
            if (!is_array($p) || !is_numeric($p['latitude'] ?? null) || !is_numeric($p['longitude'] ?? null)) continue;
            $places[] = ['name' => textCut((string)($p['name'] ?? $city), 80), 'country' => textCut(implode(', ', array_filter([(string)($p['admin1'] ?? ''), (string)($p['country'] ?? '')])), 120), 'lat' => (float)$p['latitude'], 'lng' => (float)$p['longitude']];
        }
        jsonResponse(['success' => true, 'places' => $places]);
    }

    $db = getDbConnection();
    $key = $lang . ':' . strtolower($city);
    $st = $db->prepare('SELECT body FROM weather_cache WHERE key = :k AND at > CAST(:t AS INTEGER)');
    $st->execute([':k' => $key, ':t' => time() - METEO_CACHE]);
    $body = $st->fetchColumn();
    if ($body !== false) $w = json_decode((string)$body, true);
    else {
        if (!checkRateLimit('meteo_all', METEO_PER_HOUR, 3600, 'all')) jsonFail('slow_down', 'Too many requests, try again later', 429);
        $w = meteoOf($city, $lang);
        if ($w === null) jsonFail('unavailable', 'The weather service does not answer', 502);
        $db->prepare('DELETE FROM weather_cache WHERE at <= CAST(:t AS INTEGER)')->execute([':t' => time() - METEO_CACHE]);
        $db->prepare('INSERT OR REPLACE INTO weather_cache (key, body, at) VALUES (:k, :b, :t)')->execute([':k' => $key, ':b' => json_encode($w, JSON_INVALID_UTF8_SUBSTITUTE), ':t' => time()]);
    }
    if (!$w) jsonFail('not_found', 'No such city', 404);
    jsonResponse(['success' => true] + $w);
} catch (Throwable $e) {
    failInternal('METEO', $e);
}
