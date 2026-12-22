<?php
// public/api/passkeys.php — sign in with a passkey (fingerprint, face, PIN or a security key) instead of a password.
//   GET                                  -> {passkeys:[{id,name,created_at,last_used}], needs_code}   (signed in; needs_code: adding one also wants the two-step code)
//   POST {action:'register_begin', password, code?}   -> options for navigator.credentials.create        (signed in + CSRF; the password stops a stolen cookie from enrolling its own device)
//   POST {action:'register_finish', credential, name} -> stores the new key                        (signed in + CSRF)
//   POST {action:'delete', id}                 -> removes one passkey                              (signed in + CSRF)
//   POST {action:'login_begin'}                -> options for navigator.credentials.get            (anyone: no account is named, so nothing leaks)
//   POST {action:'login_finish', credential}   -> checks the signature and opens the session       (anyone)
// A passkey sign-in needs the device to have verified the person (fingerprint/face/PIN), so it counts as both factors: it is allowed
// for accounts with the two-step login on, without the code.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/webauthn_lib.php';
require_once __DIR__ . '/totp_lib.php';

initSession(true);
header('Content-Type: application/json');
$isPost = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';

/** One field of the credential the page sends, decoded from base64url ('' if missing or malformed). */
function pkField(array $in, string ...$path): string {
    foreach ($path as $p) { if (!is_array($in)) return ''; $in = $in[$p] ?? null; }
    return is_string($in) ? (waB64uDecode($in) ?? '') : '';
}

try {
    $db = getDbConnection();
    $in = $isPost ? readJsonBody() : [];
    $action = (string)($in['action'] ?? '');

    // ---- anyone: the sign-in ceremony ----
    if ($isPost && ($action === 'login_begin' || $action === 'login_finish')) {
        if (!checkRateLimit('passkey_login', 30, 300, null, true, true)) jsonFail('RATE', 'Too many attempts. Try again in a few minutes', 429);
        [$rpId] = waRelyingParty();
        if ($action === 'login_begin') {
            $challenge = waNewChallenge('get');
            jsonResponse(['success' => true, 'publicKey' => ['challenge' => $challenge, 'rpId' => $rpId, 'timeout' => 120000, 'userVerification' => 'required', 'allowCredentials' => []]]);
        }
        $challenge = waTakeChallenge('get');
        $credId = pkField($in, 'credential', 'rawId');
        $clientData = pkField($in, 'credential', 'response', 'clientDataJSON');
        $authData = pkField($in, 'credential', 'response', 'authenticatorData');
        $sig = pkField($in, 'credential', 'response', 'signature');
        if ($challenge === null || $credId === '' || $clientData === '' || $authData === '' || $sig === '') jsonFail('BAD_INPUT', 'The sign-in expired: try again', 400);
        $st = $db->prepare('SELECT * FROM passkeys WHERE cred_id = :c');
        $st->execute([':c' => waB64u($credId)]);
        $pk = $st->fetch(PDO::FETCH_ASSOC) ?: null;
        $st->closeCursor();
        $count = $pk ? waVerifyAssertion($clientData, $authData, $sig, $challenge, (string)$pk['public_key'], (int)$pk['sign_count']) : 'unknown';
        if (!is_int($count)) jsonFail('BAD_PASSKEY', 'This passkey was not accepted', 401);
        $st = $db->prepare('SELECT * FROM accounts WHERE id = :i');
        $st->execute([':i' => (int)$pk['user_id']]);
        $acc = $st->fetch(PDO::FETCH_ASSOC) ?: null;
        $st->closeCursor();
        if (!$acc) jsonFail('BAD_PASSKEY', 'This passkey was not accepted', 401);
        $db->prepare('UPDATE passkeys SET sign_count = :n, last_used = :t WHERE id = :i')->execute([':n' => $count, ':t' => time(), ':i' => (int)$pk['id']]);
        $csrf = establishSession($acc);
        jsonResponse(['success' => true, 'username' => $acc['username'], 'theme' => $acc['theme'] ?? 'monochrome', 'is_admin' => (int)($acc['is_admin'] ?? 0), 'csrf_token' => $csrf]);
    }

    // ---- signed in: manage your own passkeys ----
    if ($isPost) requireCsrf();
    requireLogin();
    $me = (int)$_SESSION['user_id'];
    if (!checkRateLimit('passkey_manage', 60, 600, (string)$me, true, true)) jsonFail('RATE', 'Too many tries, wait a few minutes', 429);

    $acc = $db->prepare('SELECT * FROM accounts WHERE id = :i');
    $acc->execute([':i' => $me]);
    $acc = $acc->fetch(PDO::FETCH_ASSOC);
    if (!$acc) jsonFail('UNAUTHENTICATED', 'Login required', 401);

    if (!$isPost) {
        $st = $db->prepare('SELECT id, name, created_at, last_used FROM passkeys WHERE user_id = :u ORDER BY id');
        $st->execute([':u' => $me]);
        $out = [];
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) $out[] = ['id' => (int)$r['id'], 'name' => (string)$r['name'], 'created_at' => (int)$r['created_at'], 'last_used' => (int)$r['last_used']];
        jsonResponse(['success' => true, 'passkeys' => $out, 'needs_code' => totpEnabled($acc)]);
    }

    if ($action === 'register_begin') {
        if (!password_verify(trim((string)($in['password'] ?? '')), (string)$acc['password_hash'])) jsonFail('BAD_CREDENTIALS', 'Password not right', 403);
        if (totpEnabled($acc)) {   // a passkey signs in without the code: adding one needs both proofs, like turning the two-step login off
            if (!checkRateLimit('totp_login', 5, 300, (string)$me, true, true)) jsonFail('RATE', 'Too many tries, wait a few minutes', 429);
            if (!totpVerifyLogin($db, $acc, trim((string)($in['code'] ?? '')))) jsonFail('BAD_CODE', 'The two-step code is not right', 403);
        }
        $have = $db->prepare('SELECT cred_id FROM passkeys WHERE user_id = :u');
        $have->execute([':u' => $me]);
        $ids = $have->fetchAll(PDO::FETCH_COLUMN);
        if (count($ids) >= WA_MAX_PER_ACCOUNT) jsonFail('LIMIT', 'You already have ' . WA_MAX_PER_ACCOUNT . ' passkeys: remove one first', 409);
        [$rpId] = waRelyingParty();
        $challenge = waNewChallenge('create', $me);
        jsonResponse(['success' => true, 'publicKey' => [
            'challenge' => $challenge,
            'rp' => ['name' => 'vector-box', 'id' => $rpId],
            'user' => ['id' => waB64u('vb-user-' . $me), 'name' => (string)$acc['username'], 'displayName' => (string)$acc['username']],
            'pubKeyCredParams' => [['type' => 'public-key', 'alg' => -7], ['type' => 'public-key', 'alg' => -257]],
            'timeout' => 120000,
            'attestation' => 'none',
            'authenticatorSelection' => ['residentKey' => 'required', 'requireResidentKey' => true, 'userVerification' => 'required'],   // a discoverable key: no username to type at sign-in
            'excludeCredentials' => array_map(fn($c) => ['type' => 'public-key', 'id' => $c], $ids),
        ]]);
    }
    if ($action === 'register_finish') {
        $challenge = waTakeChallenge('create', $me);
        $clientData = pkField($in, 'credential', 'response', 'clientDataJSON');
        $attestation = pkField($in, 'credential', 'response', 'attestationObject');
        if ($challenge === null || $clientData === '' || $attestation === '') jsonFail('BAD_INPUT', 'That took too long: start again', 400);
        $r = waVerifyRegistration($clientData, $attestation, $challenge);
        if (is_string($r)) jsonFail('BAD_PASSKEY', 'This device could not be added (' . $r . ')', 400);
        $n = (int)$db->query('SELECT COUNT(*) FROM passkeys WHERE user_id = ' . $me)->fetchColumn();
        if ($n >= WA_MAX_PER_ACCOUNT) jsonFail('LIMIT', 'Too many passkeys', 409);
        $name = textCut(trim(preg_replace('/[\x00-\x1f\x7f]/', '', (string)($in['name'] ?? ''))), 40) ?: 'Passkey';
        try {
            $db->prepare('INSERT INTO passkeys (user_id, cred_id, public_key, sign_count, name, created_at) VALUES (:u, :c, :k, :n, :nm, :t)')
               ->execute([':u' => $me, ':c' => $r['cred_id'], ':k' => $r['pem'], ':n' => $r['sign_count'], ':nm' => $name, ':t' => time()]);
        } catch (PDOException $e) {
            if ((string)$e->getCode() === '23000') jsonFail('DUPLICATE', 'This device is already registered', 409);
            throw $e;
        }
        jsonResponse(['success' => true]);
    }
    if ($action === 'delete') {
        $st = $db->prepare('DELETE FROM passkeys WHERE id = :i AND user_id = :u');
        $st->execute([':i' => (int)($in['id'] ?? 0), ':u' => $me]);
        if ($st->rowCount() === 0) jsonFail('not_found', 'Passkey not found', 404);
        jsonResponse(['success' => true]);
    }
    jsonFail('BAD_INPUT', 'action');
} catch (Throwable $e) {
    failInternal('PASSKEYS', $e);
}
