<?php
// public/api/desktop_files.php — the files of the desktop (js/os-file.js, the terminal) on the account, for whoever turned it on: js/os-account.js.
// One tree per account, text only: a file brought in from the computer (item with `blob`) stays in the browser. Nobody else can ask for it, an administrator either.
//
// GET  [?rev=N]                    -> {uid, on, rev, data} ("same": true and no data when N is still the last one)
// POST {action:"save", rev, data}  -> {rev}. data: the tree as a JSON text; rev: the one it was made from (0 = turn it on). Changed meanwhile: 409 with rev and data
// POST {action:"off"}              -> the copy on the server is deleted
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';

const DESK_BYTES = 1048576;
const DESK_ITEMS = 3000;
const DESK_DEPTH = 30;

/** One item with only what we know, or null if it is not one. Objects, not arrays: an empty folder must stay {}. */
function deskItem(mixed $x, int $depth, int &$left): ?stdClass {
    if (!$x instanceof stdClass || $depth > DESK_DEPTH || --$left < 0) return null;
    $out = new stdClass();
    if (($x->type ?? '') === 'dir') {
        if (!($x->children ?? null) instanceof stdClass) return null;
        $out->type = 'dir';
        $out->children = new stdClass();
        foreach (get_object_vars($x->children) as $name => $kid) {
            $name = (string)$name;
            if ($name === '' || strlen($name) > 400 || str_contains($name, '/') || !($kid = deskItem($kid, $depth + 1, $left))) return null;
            $out->children->{$name} = $kid;
        }
    } elseif (($x->type ?? '') === 'file' && is_string($x->content ?? null)) {
        $out->type = 'file';
        $out->content = $x->content;
        if (($x->link ?? null) === true) $out->link = true;
    } else {
        return null;
    }
    if (is_int($x->t ?? null)) $out->t = $x->t;
    if (is_array($x->was ?? null) && $x->was === array_filter($x->was, 'is_string') && count($x->was) <= DESK_DEPTH) $out->was = array_values($x->was);   // where it was before the trash
    return $out;
}

initSession();
requireLogin();
header('Cache-Control: no-store');
$me = (int)$_SESSION['user_id'];

try {
    $db = getDbConnection();
    $row = function () use ($db, $me): ?array {
        $st = $db->prepare('SELECT rev, data FROM desktop_files WHERE user_id = :u');
        $st->execute([':u' => $me]);
        return $st->fetch() ?: null;
    };
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $r = $row();
        if (!$r) jsonResponse(['success' => true, 'uid' => $me, 'on' => false]);
        if ((int)$r['rev'] === (int)($_GET['rev'] ?? 0)) jsonResponse(['success' => true, 'uid' => $me, 'on' => true, 'rev' => (int)$r['rev'], 'same' => true]);
        jsonResponse(['success' => true, 'uid' => $me, 'on' => true, 'rev' => (int)$r['rev'], 'data' => $r['data']]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    requireCsrf();
    if (!checkRateLimit('desktop_files', 120, 600, (string)$me)) jsonFail('slow_down', 'RATE_LIMIT: Too many changes, try again later', 429);
    $in = readJsonBody();

    if (($in['action'] ?? '') === 'off') {
        $db->exec('PRAGMA secure_delete = ON');   // the old text is overwritten in the file too
        $db->prepare('DELETE FROM desktop_files WHERE user_id = :u')->execute([':u' => $me]);
        jsonResponse(['success' => true]);
    }
    if (($in['action'] ?? '') !== 'save' || !is_string($in['data'] ?? null)) jsonFail('bad', 'Invalid parameters');
    if (strlen($in['data']) > 2 * DESK_BYTES) jsonFail('too_big', 'The files take more than 1 MB', 413);
    $left = DESK_ITEMS;
    $tree = deskItem(json_decode($in['data'], false, 128), 0, $left);
    if ($left < 0) jsonFail('too_big', 'Too many files', 413);
    if (!$tree || $tree->type !== 'dir') jsonFail('bad', 'Invalid parameters');
    $data = json_encode($tree, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (strlen($data) > DESK_BYTES) jsonFail('too_big', 'The files take more than 1 MB', 413);

    $db->exec('BEGIN IMMEDIATE');
    $r = $row();
    if ((int)($r['rev'] ?? 0) !== (int)($in['rev'] ?? 0)) {
        $db->exec('ROLLBACK');
        jsonResponse(['success' => false, 'code' => 'changed', 'error' => 'Changed on another device', 'on' => (bool)$r, 'rev' => (int)($r['rev'] ?? 0), 'data' => $r['data'] ?? null], 409);
    }
    // the number never starts again from 1 after "off" and "on": a device that was away would take the new copy for its own
    $rev = $r ? (int)$r['rev'] + 1 : time();
    $db->prepare('INSERT INTO desktop_files (user_id, rev, data, updated_at) VALUES (:u, :r, :d, :t) ON CONFLICT(user_id) DO UPDATE SET rev = :r, data = :d, updated_at = :t')
        ->execute([':u' => $me, ':r' => $rev, ':d' => $data, ':t' => time()]);
    $db->exec('COMMIT');
    jsonResponse(['success' => true, 'rev' => $rev]);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->exec('ROLLBACK');
    failInternal('DESKTOP_FILES', $e);
}
