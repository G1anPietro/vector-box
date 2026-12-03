<?php
// public/api/segreto.php — "Self-destructing secret" (js/strumenti/segreto.js, pages/segreto.php). The text is encrypted in the
// browser (AES-GCM); the key stays in the link's #fragment, so this file only ever stores scrambled bytes and never sees the key or
// the passphrase. No login needed (CSRF token from check_session.php like every page). Never log ids, ciphertext or request bodies.
//   GET  ?id=<id>                          peek: {exists, pass} — consumes nothing, returns no data (the page asks the passphrase before revealing)
//   POST {action:'create', ct, iv, salt?, ttl}  -> {id, burn}; ttl = 3600 | 86400 | 604800; burn = a token that only the creator gets
//   POST {action:'reveal', id}             -> {ct, iv, salt}; the row is deleted in the same transaction: exactly one reader ever gets it
//   POST {action:'burn', id, burn}         destroy it unread; a wrong token or a gone secret both answer "gone"
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

const SECRET_MAX_CT = 10240 + 16;   // 10 KB of UTF-8 text + the 16-byte GCM tag
const SECRET_TTLS = [3600, 86400, 604800];

header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex');
header('Referrer-Policy: no-referrer');

/** Byte length of a clean base64url string (no padding), or null when it is not one. Stored as given: only the browser decodes it. */
function secretLen($s): ?int {
    if (!is_string($s) || strlen($s) > 20000 || !preg_match('/^[A-Za-z0-9_-]+$/', $s) || strlen($s) % 4 === 1) return null;
    return intdiv(strlen($s) * 3, 4);
}
function secretB64(string $b): string { return rtrim(strtr(base64_encode($b), '+/', '-_'), '='); }
function secretId($s): ?string { return is_string($s) && preg_match('/^[A-Za-z0-9_-]{22}$/', $s) ? $s : null; }

initSession();

try {
    $db = getDbConnection();
    $now = time();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (!checkRateLimit('secret_peek', 60, 60, null, false)) jsonFail('slow_down', 'Too many requests', 429);
        $st = $db->prepare('SELECT salt FROM secrets WHERE id = :id AND expires_at > :n');
        $st->execute([':id' => (string)secretId($_GET['id'] ?? null), ':n' => $now]);
        $row = $st->fetch();
        jsonResponse(['success' => true, 'exists' => (bool)$row, 'pass' => $row ? $row['salt'] !== null : false]);
    }

    requireCsrf();
    $in = readJsonBody();
    $action = (string)($in['action'] ?? '');

    if ($action === 'create') {
        if (!checkRateLimit('secret_create', 20, 3600)) jsonFail('slow_down', 'Too many secrets, try again later', 429);
        [$ct, $iv, $salt] = [$in['ct'] ?? null, $in['iv'] ?? null, $in['salt'] ?? null];
        if (secretLen($ct) > SECRET_MAX_CT || (is_string($ct) && strlen($ct) > 20000)) jsonFail('too_big', 'The text is too long (max 10 KB)', 413);
        $ttl = $in['ttl'] ?? 0;
        if (secretLen($ct) < 17 || secretLen($iv) !== 12 || ($salt !== null && secretLen($salt) !== 16) || !in_array($ttl, SECRET_TTLS, true)) jsonFail('bad_input', 'Invalid secret', 400);
        $db->prepare('DELETE FROM secrets WHERE expires_at <= :n')->execute([':n' => $now]);   // cheap cleanup, on the expires_at index
        $id = secretB64(random_bytes(16));
        $burn = secretB64(random_bytes(16));
        $db->prepare('INSERT INTO secrets (id, ct, iv, salt, burn_hash, created_at, expires_at) VALUES (:id, :ct, :iv, :s, :b, :c, :e)')
           ->execute([':id' => $id, ':ct' => $ct, ':iv' => $iv, ':s' => $salt, ':b' => hash('sha256', $burn), ':c' => $now, ':e' => $now + $ttl]);
        jsonResponse(['success' => true, 'id' => $id, 'burn' => $burn, 'expires_at' => $now + $ttl]);
    }

    if ($action === 'reveal' || $action === 'burn') {
        if (!checkRateLimit('secret_reveal', 30, 600)) jsonFail('slow_down', 'Too many requests', 429);
        $id = secretId($in['id'] ?? null);
        $burn = is_string($in['burn'] ?? null) ? $in['burn'] : '';
        $db->exec('BEGIN IMMEDIATE');   // read and delete as one step: a second reader waits, then finds nothing
        try {
            $st = $db->prepare('SELECT ct, iv, salt, burn_hash, expires_at FROM secrets WHERE id = :id');
            $st->execute([':id' => (string)$id]);
            $row = $st->fetch();
            $st->closeCursor();
            $ok = $row && (int)$row['expires_at'] > $now && ($action === 'reveal' || hash_equals($row['burn_hash'], hash('sha256', $burn)));
            if ($row && ($ok || (int)$row['expires_at'] <= $now)) $db->prepare('DELETE FROM secrets WHERE id = :id')->execute([':id' => $id]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        if (!$ok) jsonFail('gone', 'This secret was already read or has expired', 404);
        if ($action === 'burn') jsonResponse(['success' => true]);
        jsonResponse(['success' => true, 'ct' => $row['ct'], 'iv' => $row['iv'], 'salt' => $row['salt']]);
    }

    jsonFail('bad_action', 'Unknown action', 400);
} catch (Throwable $e) {
    failInternal('SECRET', $e);
}
