<?php
// public/api/link_lib.php — what the pages "make it, send the link" share (conosci.php, spese.php, quando.php, pronostici.php): no account, whoever has
// the code of the link takes part, whoever made it also has a secret token that stays on that phone (here only its hash).
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/retention.php';
require_once __DIR__ . '/spia_lib.php';   // spiaCleanName, spiaNameKey

/** "No", with the code the page turns into words. Thrown, so that a transaction in progress is undone first. */
class LinkRefused extends RuntimeException {
    public function __construct(public string $reason, string $message, public int $status = 400) { parent::__construct($message); }
}

/** 128 random bits as 22 characters: the code of a link, or a secret. */
function linkCode(): string { return rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '='); }
function linkIsCode($s): bool { return is_string($s) && preg_match('/^[A-Za-z0-9_-]{22}$/D', $s) === 1; }

function linkGone(): LinkRefused { return new LinkRefused('gone', 'This page does not exist any more', 404); }

/** The row of $table with this code. */
function linkRow(PDO $db, string $table, $id): array {
    $st = $db->prepare("SELECT * FROM $table WHERE id = :id");
    $st->execute([':id' => linkIsCode($id) ? $id : '']);
    $row = $st->fetch();
    $st->closeCursor();
    if (!$row) throw linkGone();
    return $row;
}
/** Only for who has the secret: a wrong one looks like a page that is gone. */
function linkOwner(string $hash, $token): void {
    if (!is_string($token) || !hash_equals($hash, hash('sha256', $token))) throw linkGone();
}
/** A short text written by a person, cleaned; empty = refused with 'bad_name'. */
function linkText($s, int $max = SPIA_NAME_MAX): string {
    $t = is_string($s) && strlen($s) <= 250 ? spiaCleanName($s, $max) : '';
    if ($t === '') throw new LinkRefused('bad_name', 'Write a name');
    return $t;
}
function linkLimit(string $action, int $max, int $seconds, bool $log = true): void {
    if (!checkRateLimit($action, $max, $seconds, null, $log)) throw new LinkRefused('slow_down', 'Too many requests, try again later', 429);
}
/** $do inside one BEGIN IMMEDIATE: read and write are one step, two phones cannot overwrite each other. */
function linkWrite(PDO $db, callable $do) {
    $db->exec('BEGIN IMMEDIATE');
    try {
        $out = $do();
        $db->exec('COMMIT');
        return $out;
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
}
/** The whole endpoint: $get answers a GET, $post(action, body) a POST; both return the JSON to send. */
function linkServe(string $source, callable $get, callable $post): void {
    header('Cache-Control: no-store, private');
    header('X-Robots-Tag: noindex');
    header('Referrer-Policy: no-referrer');
    initSession();
    try {
        $db = getDbConnection();
        if ($_SERVER['REQUEST_METHOD'] === 'GET') $out = $get($db);
        else {
            requireCsrf();
            $in = readJsonBody();
            $out = $post($db, is_string($in['action'] ?? null) ? $in['action'] : '', $in);
        }
        if ($out === null) throw new LinkRefused('bad_action', 'Unknown action');
    } catch (LinkRefused $e) {
        jsonFail($e->reason, $e->getMessage(), $e->status);
    } catch (Throwable $e) {
        failInternal($source, $e);
    }
    jsonResponse(['success' => true] + $out);
}
