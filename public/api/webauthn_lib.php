<?php
// public/api/webauthn_lib.php — passkeys (WebAuthn), no dependencies: a small CBOR reader, the key conversion and the two checks.
// Only "none" attestation is wanted (we never ask who made the device), so the attestation statement is not verified; what is
// verified is everything that matters for signing in: challenge, origin, rpIdHash, the user-verified flag and the signature.
// Keys: ES256 (-7, phones, most computers) and RS256 (-257, some Windows setups). Needs the openssl extension.
require_once __DIR__ . '/helpers.php';

const WA_CHALLENGE_TTL = 300;
const WA_MAX_PER_ACCOUNT = 10;

function waB64u(string $raw): string { return rtrim(strtr(base64_encode($raw), '+/', '-_'), '='); }
function waB64uDecode(string $s): ?string {
    if ($s === '' || !preg_match('/^[A-Za-z0-9_-]+$/', $s)) return null;
    $r = base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
    return $r === false ? null : $r;
}

/** [relying party id, origin] as the browser sees this request (the page and the API are on the same host). */
function waRelyingParty(): array {
    $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? 'localhost'));
    return [preg_replace('/:\d+$/', '', $host), (isHttps() ? 'https://' : 'http://') . $host];
}

/** A fresh challenge, kept in the session for 5 minutes and usable once. Call with a writable session. */
function waNewChallenge(string $kind, int $userId = 0): string {
    $c = waB64u(random_bytes(32));
    $_SESSION['wa_challenge'] = ['c' => $c, 'kind' => $kind, 'uid' => $userId, 'until' => time() + WA_CHALLENGE_TTL];
    return $c;
}

/** The pending challenge of this kind (and removes it), or null. Call with a writable session. */
function waTakeChallenge(string $kind, int $userId = 0): ?string {
    $p = $_SESSION['wa_challenge'] ?? null;
    unset($_SESSION['wa_challenge']);
    if (!is_array($p) || ($p['kind'] ?? '') !== $kind || (int)($p['until'] ?? 0) < time() || (int)($p['uid'] ?? -1) !== $userId) return null;
    return (string)$p['c'];
}

/** Minimal CBOR: ints, byte/text strings, arrays, maps, true/false/null. Returns the value, moves $o on. Throws on anything else. */
function waCbor(string $d, int &$o = 0, int $depth = 0) {
    if ($depth > 8 || $o >= strlen($d)) throw new RuntimeException('cbor');
    $b = ord($d[$o++]);
    $major = $b >> 5; $info = $b & 31;
    if ($info < 24) $n = $info;
    elseif ($info === 24) { $n = ord($d[$o] ?? "\0"); $o += 1; }
    elseif ($info === 25) { $n = unpack('n', substr($d, $o, 2))[1]; $o += 2; }
    elseif ($info === 26) { $n = unpack('N', substr($d, $o, 4))[1]; $o += 4; }
    elseif ($info === 27) { $n = unpack('J', substr($d, $o, 8))[1]; $o += 8; }
    else throw new RuntimeException('cbor');
    if ($major === 0) return $n;
    if ($major === 1) return -1 - $n;
    if ($major === 2 || $major === 3) {
        if ($n < 0 || $o + $n > strlen($d)) throw new RuntimeException('cbor');
        $s = substr($d, $o, $n); $o += $n;
        return $s;
    }
    if ($major === 4) { $a = []; for ($i = 0; $i < $n && $i < 64; $i++) $a[] = waCbor($d, $o, $depth + 1); return $a; }
    if ($major === 5) { $m = []; for ($i = 0; $i < $n && $i < 64; $i++) { $k = waCbor($d, $o, $depth + 1); $m[$k] = waCbor($d, $o, $depth + 1); } return $m; }
    if ($major === 7) { return $info === 20 ? false : ($info === 21 ? true : null); }
    throw new RuntimeException('cbor');
}

function waDerLen(int $n): string {
    if ($n < 128) return chr($n);
    $b = ltrim(pack('N', $n), "\0");
    return chr(0x80 | strlen($b)) . $b;
}
function waDer(int $tag, string $body): string { return chr($tag) . waDerLen(strlen($body)) . $body; }
function waDerInt(string $big): string { $big = ltrim($big, "\0"); if ($big === '' || ord($big[0]) >= 128) $big = "\0" . $big; return waDer(0x02, $big); }
function waPem(string $spki): string { return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n"; }

/** The PEM of a COSE public key (ES256 or RS256), or null. */
function waCoseToPem(array $k): ?string {
    $alg = $k[3] ?? null;
    if ($alg === -7 && ($k[1] ?? null) === 2 && ($k[-1] ?? null) === 1 && strlen((string)($k[-2] ?? '')) === 32 && strlen((string)($k[-3] ?? '')) === 32) {
        $spki = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . "\x04" . $k[-2] . $k[-3];
        return waPem($spki);
    }
    if ($alg === -257 && ($k[1] ?? null) === 3 && is_string($k[-1] ?? null) && is_string($k[-2] ?? null) && strlen($k[-1]) >= 128) {
        $rsa = waDer(0x30, waDerInt($k[-1]) . waDerInt($k[-2]));
        $spki = waDer(0x30, hex2bin('300d06092a864886f70d0101010500') . waDer(0x03, "\0" . $rsa));
        return waPem($spki);
    }
    return null;
}

/** The bits every check shares: client data (type, challenge, origin) and the authenticator data header (rpIdHash, flags). Returns [authData, flags, signCount] or an error string. */
function waCheckCommon(string $clientDataJson, string $authData, string $type, string $challenge) {
    $cd = json_decode($clientDataJson, true);
    if (!is_array($cd) || ($cd['type'] ?? '') !== $type) return 'type';
    if (!hash_equals($challenge, (string)($cd['challenge'] ?? ''))) return 'challenge';
    [$rpId, $origin] = waRelyingParty();
    if (!hash_equals($origin, (string)($cd['origin'] ?? ''))) return 'origin';
    if (!empty($cd['crossOrigin'])) return 'origin';
    if (strlen($authData) < 37 || !hash_equals(hash('sha256', $rpId, true), substr($authData, 0, 32))) return 'rp';
    $flags = ord($authData[32]);
    if (!($flags & 0x01)) return 'presence';
    return [$authData, $flags, unpack('N', substr($authData, 33, 4))[1]];
}

/** Checks a new credential. Returns ['cred_id' => b64url, 'pem' => string, 'sign_count' => int] or an error string. */
function waVerifyRegistration(string $clientDataJson, string $attestationObject, string $challenge) {
    try {
        $att = waCbor($attestationObject);
        if (!is_array($att) || !is_string($att['authData'] ?? null)) return 'attestation';
        $c = waCheckCommon($clientDataJson, $att['authData'], 'webauthn.create', $challenge);
        if (is_string($c)) return $c;
        [$auth, $flags, $count] = $c;
        if (!($flags & 0x40) || !($flags & 0x04) || strlen($auth) < 55) return 'flags';   // attested data present, user verified (we ask for it at sign-in)
        $idLen = unpack('n', substr($auth, 53, 2))[1];
        if ($idLen < 16 || $idLen > 1023 || strlen($auth) < 55 + $idLen) return 'credential';
        $credId = substr($auth, 55, $idLen);
        $o = 55 + $idLen;
        $key = waCbor($auth, $o);
        $pem = is_array($key) ? waCoseToPem($key) : null;
        if ($pem === null) return 'key';
        return ['cred_id' => waB64u($credId), 'pem' => $pem, 'sign_count' => $count];
    } catch (Throwable $e) {
        return 'malformed';
    }
}

/** Checks a sign-in. Returns the new signature counter, or an error string. $storedCount: the one we saw last time. */
function waVerifyAssertion(string $clientDataJson, string $authData, string $signature, string $challenge, string $pem, int $storedCount) {
    $c = waCheckCommon($clientDataJson, $authData, 'webauthn.get', $challenge);
    if (is_string($c)) return $c;
    [, $flags, $count] = $c;
    if (!($flags & 0x04)) return 'uv';   // the fingerprint / face / PIN must have been checked: that is what makes it two factors
    $signed = $authData . hash('sha256', $clientDataJson, true);
    if (openssl_verify($signed, $signature, $pem, OPENSSL_ALGO_SHA256) !== 1) return 'signature';
    if (($count !== 0 || $storedCount !== 0) && $count <= $storedCount) return 'clone';   // a counter that did not move forward: the key may have been copied
    return $count;
}
