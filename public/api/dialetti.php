<?php
// public/api/dialetti.php — dialect dictionary: words and sayings sent by the users, with optional audio.
//   GET  ?dialect=&q=&kind=&offset=   -> {items:[...], more}                      approved entries only (30 per page)
//   GET  ?mine=1                      -> {items:[...]}                            the user's own entries, any status (login)
//   GET  ?audio=<id>                  -> the audio bytes (Range supported)        approved entry, or its author, or an admin
//   GET  ?pending=1                   -> {items:[...]}                            admin: entries to approve + reported ones
//   POST submit  (multipart: dialect, kind, term, meaning, example, audio_ms, audio file)  login + CSRF; admin entries are approved at once
//   POST today   {phrase, dialect, term}  the sentence of the day on the home page; no account needed, CSRF; always waits for approval (an admin's does not)
//   POST delete  {id}                 own entry, or any for an admin (login + CSRF)
//   POST report  {id}                 once per user (login + CSRF)
//   POST approve / reject {id}        admin + CSRF
// Pending and rejected entries, and their audio, are visible to their author and to admins only.
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/dialetti_lib.php';

const DIALECT_PAGE = 30;
const DIALECT_MAX_PENDING = 10;
const DIALECT_MAX_GUESTS = 200;   // entries without an account that wait, all together

$isPost = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
initSession($isPost);
if (!isset($_GET['audio'])) header('Content-Type: application/json');

try {
    $db = getDbConnection();
    $me = (int)($_SESSION['user_id'] ?? 0);
    $in = [];
    if ($isPost) {
        requireCsrf();
        $in = readJsonBody() ?: $_POST;
        if (($in['action'] ?? '') !== 'today') requireLogin();
        session_write_close();   // nothing below writes the session; do not hold its lock during an upload
    }
    $isAdmin = $me > 0 && sessionIsAdmin();
    $action = (string)($in['action'] ?? '');
    $id = (int)($in['id'] ?? 0);

    // ---------- reads ----------
    if (!$isPost) {
        if (isset($_GET['audio'])) {
            $st = $db->prepare('SELECT audio_file, audio_mime, author_id, status FROM dialect_words WHERE id = :i AND audio_file IS NOT NULL');
            $st->execute([':i' => (int)$_GET['audio']]);
            $r = $st->fetch(PDO::FETCH_ASSOC);
            $st->closeCursor();
            $path = $r ? dialectAudioDir() . '/' . basename((string)$r['audio_file']) : '';
            $seen = $r && ($r['status'] === 'approved' || $isAdmin || ($me > 0 && (int)$r['author_id'] === $me));
            if (!$seen || !is_file($path)) { http_response_code(404); header('Content-Type: application/json'); echo '{"success":false,"error":"Not found"}'; exit; }
            $size = filesize($path);
            $start = 0; $end = $size - 1; $code = 200;
            if (preg_match('/^bytes=(\d*)-(\d*)$/', (string)($_SERVER['HTTP_RANGE'] ?? ''), $m) && ($m[1] !== '' || $m[2] !== '')) {
                if ($m[1] === '') { $start = max(0, $size - (int)$m[2]); }
                else { $start = (int)$m[1]; if ($m[2] !== '') $end = min($end, (int)$m[2]); }
                if ($start > $end || $start >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
                $code = 206;
            }
            http_response_code($code);
            header('Content-Type: ' . $r['audio_mime']);
            header('X-Content-Type-Options: nosniff');
            header('Content-Disposition: inline; filename="audio"');
            header('Accept-Ranges: bytes');
            header('Cache-Control: private, max-age=3600');
            header('Content-Length: ' . ($end - $start + 1));
            if ($code === 206) header("Content-Range: bytes $start-$end/$size");
            $f = fopen($path, 'rb');
            fseek($f, $start);
            for ($left = $end - $start + 1; $left > 0 && !feof($f); $left -= strlen($chunk)) { echo $chunk = fread($f, min(65536, $left)); }
            fclose($f);
            exit;
        }
        $cols = 'w.id, w.dialect, w.kind, w.term, w.meaning_it, w.example, w.audio_file, w.audio_ms, w.status, w.created_at, w.reports, a.username';
        $from = 'FROM dialect_words w LEFT JOIN accounts a ON a.id = w.author_id';
        if (!empty($_GET['mine'])) {
            if ($me <= 0) jsonFail('UNAUTHENTICATED', 'Login required', 401);
            $st = $db->prepare("SELECT $cols $from WHERE w.author_id = :u ORDER BY w.id DESC LIMIT 200");
            $st->execute([':u' => $me]);
            jsonResponse(['success' => true, 'items' => array_map('dialectRow', $st->fetchAll(PDO::FETCH_ASSOC))]);
        }
        if (!empty($_GET['pending'])) {
            if (!$isAdmin) jsonFail('FORBIDDEN', 'Admin only', 403);
            $st = $db->query("SELECT $cols $from WHERE w.status = 'pending' OR (w.status = 'approved' AND w.reports > 0) ORDER BY (w.status = 'pending') DESC, w.reports DESC, w.id LIMIT 100");
            jsonResponse(['success' => true, 'items' => array_map(fn($r) => dialectRow($r, true), $st->fetchAll(PDO::FETCH_ASSOC))]);
        }
        $where = ["w.status = 'approved'"]; $p = [];
        $d = (string)($_GET['dialect'] ?? '');
        if ($d !== '') { if (!isset(DIALECTS[$d])) jsonFail('BAD_INPUT', 'Unknown dialect', 400); $where[] = 'w.dialect = :d'; $p[':d'] = $d; }
        $k = (string)($_GET['kind'] ?? '');
        if ($k !== '') { if ($k !== 'word' && $k !== 'phrase') jsonFail('BAD_INPUT', 'Bad kind', 400); $where[] = 'w.kind = :k'; $p[':k'] = $k; }
        $q = dialectFold(textCut((string)($_GET['q'] ?? ''), 60));
        if ($q !== '') { $where[] = "(w.term_norm || ' ' || w.meaning_norm || ' ' || w.example_norm) LIKE :q ESCAPE '\\'"; $p[':q'] = '%' . addcslashes($q, '%_\\') . '%'; }
        $off = max(0, min(100000, (int)($_GET['offset'] ?? 0)));
        $st = $db->prepare("SELECT $cols $from WHERE " . implode(' AND ', $where) . ' ORDER BY w.term_norm, w.id LIMIT ' . (DIALECT_PAGE + 1) . " OFFSET $off");
        $st->execute($p);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);
        $more = count($rows) > DIALECT_PAGE;
        $items = array_map(function ($r) use ($me, $isAdmin) { $o = dialectRow($r); $o['can_delete'] = $isAdmin; return $o; }, array_slice($rows, 0, DIALECT_PAGE));
        jsonResponse(['success' => true, 'items' => $items, 'more' => $more]);
    }

    // ---------- writes ----------
    if (!checkRateLimit('dialect_write', 60, 600, $me > 0 ? (string)$me : null, true, true)) jsonFail('RATE', 'Too many tries, wait a few minutes', 429);

    if ($action === 'submit') {
        $dialect = (string)($in['dialect'] ?? '');
        $kind = (string)($in['kind'] ?? '');
        if (!isset(DIALECTS[$dialect])) jsonFail('BAD_INPUT', 'Unknown dialect', 400);
        if ($kind !== 'word' && $kind !== 'phrase') jsonFail('BAD_INPUT', 'Bad kind', 400);
        $term = dialectClean((string)($in['term'] ?? ''), 61);
        $meaning = dialectClean((string)($in['meaning'] ?? ''), 201);
        $example = dialectClean((string)($in['example'] ?? ''), 201);
        if ($term === '' || $meaning === '') jsonFail('BAD_INPUT', 'Word and meaning are required', 400);
        if (textLength($term) > 60 || textLength($meaning) > 200 || textLength($example) > 200) jsonFail('TOO_LONG', 'Text too long (word 60, meaning 200, example 200)', 400);
        if (dialectKnown($db, $dialect, $term, $meaning)) jsonFail('DUPLICATE', 'This word with this meaning is already in the dictionary', 409);
        if (!$isAdmin) {
            $n = $db->prepare("SELECT COUNT(*) FROM dialect_words WHERE author_id = :u AND status = 'pending'");
            $n->execute([':u' => $me]);
            if ((int)$n->fetchColumn() >= DIALECT_MAX_PENDING) jsonFail('LIMIT', 'You already have ' . DIALECT_MAX_PENDING . ' entries waiting for approval', 409);
            $n->closeCursor();
        }
        // counted only for entries that passed validation
        if (!checkRateLimit('dialect_submit', 10, 3600, (string)$me, true, true)) jsonFail('RATE', 'Too many entries this hour, try later', 429);
        $stored = null; $mime = null; $ms = 0; $dest = '';
        $up = $_FILES['audio'] ?? null;
        if ($up && (int)$up['error'] !== UPLOAD_ERR_NO_FILE) {
            if ((int)$up['error'] === UPLOAD_ERR_INI_SIZE || (int)$up['error'] === UPLOAD_ERR_FORM_SIZE || (int)$up['size'] > DIALECT_AUDIO_MAX_BYTES) jsonFail('AUDIO_TOO_BIG', 'The audio is too big (1.5 MB at most)', 413);
            if ((int)$up['error'] !== UPLOAD_ERR_OK || !is_uploaded_file((string)$up['tmp_name']) || (int)$up['size'] < 12) jsonFail('BAD_AUDIO', 'The audio could not be read', 400);
            $ms = (int)($in['audio_ms'] ?? 0);
            if ($ms < 0 || $ms > DIALECT_AUDIO_MAX_MS + 1000) jsonFail('AUDIO_TOO_LONG', 'The audio is too long (20 seconds at most)', 413);
            $kindOf = dialectSniffAudio((string)$up['tmp_name']);
            if (!$kindOf) jsonFail('BAD_AUDIO', 'Audio format not accepted (webm, ogg, mp3, m4a or wav)', 415);
            [$mime, $ext] = $kindOf;
            $dir = dialectAudioDir();
            if (!is_dir($dir)) @mkdir($dir, 0750, true);
            $stored = bin2hex(random_bytes(16)) . '.' . $ext;
            $dest = $dir . '/' . $stored;
            if (!move_uploaded_file((string)$up['tmp_name'], $dest)) throw new RuntimeException('cannot store audio');
        }
        try {
            $new = dialectAdd($db, $dialect, $kind, $term, $meaning, $example, [$stored, $mime, $ms], $me, $isAdmin);
        } catch (Throwable $e) {
            if ($dest !== '') @unlink($dest);
            throw $e;
        }
        jsonResponse(['success' => true, 'id' => $new, 'status' => $isAdmin ? 'approved' : 'pending']);
    }

    if ($action === 'today') {
        $dialect = (string)($in['dialect'] ?? '');
        $phrase = (string)($in['phrase'] ?? '');
        $term = dialectClean((string)($in['term'] ?? ''), 61);
        if (!isset(DIALECTS[$dialect]) || !in_array($phrase, dialectPhrases(), true) || $term === '') jsonFail('BAD_INPUT', 'Dialect and words are required', 400);
        if (textLength($term) > 60) jsonFail('TOO_LONG', 'At most 60 characters', 400);
        if (dialectKnown($db, $dialect, $term, $phrase)) jsonFail('DUPLICATE', 'Already in the dictionary', 409);
        $n = $db->prepare("SELECT COUNT(*) FROM dialect_words WHERE author_id IS :u AND status = 'pending'");
        $n->execute([':u' => $me ?: null]);
        $waiting = (int)$n->fetchColumn();
        $n->closeCursor();
        if (!$isAdmin && $waiting >= ($me ? DIALECT_MAX_PENDING : DIALECT_MAX_GUESTS)) jsonFail('LIMIT', 'Too many entries waiting for approval', 409);
        if (!checkRateLimit('dialect_today', 5, 3600, $me > 0 ? (string)$me : null, true, true)) jsonFail('RATE', 'Too many entries this hour, try later', 429);
        $kind = preg_match("/^(il|lo|la|i|gli|le|l')\s?\S+$/iu", $phrase) ? 'word' : 'phrase';   // "La forchetta" is a word
        dialectAdd($db, $dialect, $kind, $term, $phrase, '', [null, null, 0], $me ?: null, $isAdmin);
        jsonResponse(['success' => true, 'status' => $isAdmin ? 'approved' : 'pending']);
    }

    $st = $db->prepare('SELECT id, author_id, status, audio_file FROM dialect_words WHERE id = :i');
    $st->execute([':i' => $id]);
    $w = $st->fetch(PDO::FETCH_ASSOC);
    $st->closeCursor();

    if ($action === 'delete') {
        if (!$w || (!$isAdmin && (int)$w['author_id'] !== $me)) jsonFail('NOT_FOUND', 'Entry not found', 404);
        $db->prepare('DELETE FROM dialect_words WHERE id = :i')->execute([':i' => $id]);
        $db->prepare('DELETE FROM dialect_reports WHERE word_id = :i')->execute([':i' => $id]);
        if ($w['audio_file']) @unlink(dialectAudioDir() . '/' . basename((string)$w['audio_file']));
        jsonResponse(['success' => true]);
    }
    if ($action === 'report') {
        if (!$w || $w['status'] !== 'approved') jsonFail('NOT_FOUND', 'Entry not found', 404);
        $ins = $db->prepare('INSERT OR IGNORE INTO dialect_reports (word_id, user_id) VALUES (:w, :u)');
        $ins->execute([':w' => $id, ':u' => $me]);
        if ($ins->rowCount() === 1) $db->prepare('UPDATE dialect_words SET reports = reports + 1 WHERE id = :i')->execute([':i' => $id]);
        jsonResponse(['success' => true]);
    }
    if ($action === 'approve' || $action === 'reject') {
        requireAdmin();
        if (!$w) jsonFail('NOT_FOUND', 'Entry not found', 404);
        $db->prepare('UPDATE dialect_words SET status = :s, reports = 0, decided_at = :n WHERE id = :i')
           ->execute([':s' => $action === 'approve' ? 'approved' : 'rejected', ':n' => time(), ':i' => $id]);
        $db->prepare('DELETE FROM dialect_reports WHERE word_id = :i')->execute([':i' => $id]);
        jsonResponse(['success' => true]);
    }
    jsonFail('BAD_ACTION', 'Unknown action', 400);
} catch (Throwable $e) {
    failInternal('DIALETTI', $e);
}
