<?php
// public/api/webmail.php — personal mailboxes (accounts with the mail permission; the admin makes the addresses).
//   GET  ?action=boot                       -> my addresses, folder counts, domain, is_admin
//   GET  ?action=list&folder=inbox|starred|sent|draft|trash[&q=text]
//   GET  ?action=get&id=N                   -> the message (an inbox message becomes read)
//   POST {action:'send', from_id, to, subject, body[, draft_id]}   -> local addresses get it at once; other addresses (admin, or accounts.can_mail_out) go out through the mail queue
//   POST {action:'save_draft', id?, rev?, from_id, to, subject, body}   -> id, rev; when the draft is no longer the one the page knew (rev), it is kept and the text goes into a new one (copy)
//   POST {action:'star'|'read', ids:[…], value:0|1}   {action:'trash'|'restore'|'delete', ids:[…]}   {action:'empty_trash'}
//   admin: GET ?action=addresses  POST {action:'create_address', local, username}  {action:'delete_address', id}
require_once __DIR__ . '/mailer.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/mail_files_lib.php';

const WM_FOLDERS = ['inbox', 'sent', 'draft', 'trash'];
const WM_LABELS = ['work', 'personal', 'important', 'later'];

/** What the bytes really are (never the sender's word), if the browser may show it inline: png, jpeg, gif, webp, pdf. */
function wmSniff(string $head): string {
    if (str_starts_with($head, "\x89PNG\r\n\x1a\n")) return 'image/png';
    if (str_starts_with($head, "\xFF\xD8\xFF")) return 'image/jpeg';
    if (str_starts_with($head, 'GIF87a') || str_starts_with($head, 'GIF89a')) return 'image/gif';
    if (str_starts_with($head, 'RIFF') && substr($head, 8, 4) === 'WEBP') return 'image/webp';
    if (str_starts_with($head, '%PDF-')) return 'application/pdf';
    return '';
}

/** The subject without "Re:" / "Fwd:" (and the Italian/German/Spanish forms), lower case: the messages with the same key are one conversation. */
function wmThreadKey(string $subject): string {
    $s = preg_replace('/^(?:\s*(?:re|r|fwd?|i|aw|wg|sv|tr|rv)\s*:\s*)+/iu', '', $subject) ?? $subject;
    return trim(mb_strtolower(trim($s), 'UTF-8'));
}

function wmDomain(): string { return strtolower(trim((string)envValue('MAIL_DOMAIN', 'talvera.site'))); }

/** The addresses of one account, as full addresses. */
function wmMyAddresses(PDO $db, int $me): array {
    $st = $db->prepare('SELECT id, local_part, signature FROM mail_addresses WHERE account_id = :a ORDER BY id');
    $st->execute([':a' => $me]);
    return array_map(fn($r) => ['id' => (int)$r['id'], 'address' => strtolower($r['local_part']) . '@' . wmDomain(), 'signature' => (string)$r['signature']], $st->fetchAll());
}

/** The account owning a full address on the site domain, or null. */
function wmOwnerOf(PDO $db, string $addr): ?int {
    $addr = strtolower(trim($addr));
    $suffix = '@' . wmDomain();
    if (!str_ends_with($addr, $suffix)) return null;
    $st = $db->prepare('SELECT account_id FROM mail_addresses WHERE local_part = :l');
    $st->execute([':l' => substr($addr, 0, -strlen($suffix))]);
    $id = $st->fetchColumn();
    return $id === false ? null : (int)$id;
}

/** Puts one message in an account's mailbox. */
function wmStore(PDO $db, int $account, string $folder, string $from, string $to, string $subject, string $body, int $read, string $cc = '', string $bcc = '', string $raw = ''): int {
    $db->prepare('INSERT INTO mail_inbox (account_id, folder, from_addr, to_addr, cc_addr, bcc_addr, subject, body, is_read, created_at, raw) VALUES (:a, :f, :fr, :t, :cc, :bcc, :s, :b, :r, :c, :raw)')
       ->execute([':a' => $account, ':f' => $folder, ':fr' => $from, ':t' => $to, ':cc' => mailLine($cc, 600), ':bcc' => mailLine($bcc, 600), ':s' => mailLine($subject, 150), ':b' => textCut(str_replace("\r", '', $body), 50000), ':r' => $read, ':c' => time(), ':raw' => $raw]);
    return (int)$db->lastInsertId();
}

/** The fingerprint of a draft: a page that knows an older one (a second tab) must not write over it. */
function wmDraftRev(array $m): string {
    return md5(implode("\0", array_map(fn($k) => (string)$m[$k], ['from_addr', 'to_addr', 'cc_addr', 'bcc_addr', 'subject', 'body'])));
}

/** My draft with this id, or null. */
function wmDraft(PDO $db, int $me, int $id): ?array {
    $st = $db->prepare("SELECT from_addr, to_addr, cc_addr, bcc_addr, subject, body FROM mail_inbox WHERE id = :id AND account_id = :a AND folder = 'draft'");
    $st->execute([':id' => $id, ':a' => $me]);
    return $st->fetch() ?: null;
}

/** Gives an account a new address (also tools/mail-address.php) -> the full address, or 'bad_local' | 'no_user' | 'taken'. */
function wmCreateAddress(PDO $db, string $local, string $username): string {
    $local = strtolower(trim($local));
    if (!preg_match('/^[a-z0-9](?:[a-z0-9._-]{0,30}[a-z0-9])?$/', $local) || str_contains($local, '..') || str_starts_with($local, 'tmp-')) return 'bad_local';
    $st = $db->prepare('SELECT id FROM accounts WHERE username = :u COLLATE NOCASE');
    $st->execute([':u' => trim($username)]);
    $acc = $st->fetchColumn();
    if (!$acc) return 'no_user';
    try {
        $db->prepare('INSERT INTO mail_addresses (local_part, account_id, created_at) VALUES (:l, :a, :t)')->execute([':l' => $local, ':a' => (int)$acc, ':t' => time()]);
    } catch (PDOException $e) {
        if (str_contains($e->getMessage(), 'UNIQUE')) return 'taken';
        throw $e;
    }
    // the owner needs the permission to open the box: an address without it would be useless
    $db->prepare('UPDATE accounts SET can_use_mail = 1 WHERE id = :a')->execute([':a' => (int)$acc]);
    return $local . '@' . wmDomain();
}

if (basename($_SERVER['SCRIPT_NAME'] ?? '') !== 'webmail.php') return;   // included by the tests/inbound endpoint: only the helpers

initSession();
$db = getDbConnection();
$me = (int)($_SESSION['user_id'] ?? 0);
$isAdmin = sessionIsAdmin();
if (!userCanUseMail($db, $me, $isAdmin)) jsonResponse(['success' => false, 'error' => 'UNAUTHORIZED: no access to the mail'], 403);

$ids = function (array $in): array { return array_slice(array_values(array_unique(array_filter(array_map('intval', (array)($in['ids'] ?? [])), fn($i) => $i > 0))), 0, 200); };
$ph = fn(array $a) => implode(',', array_fill(0, count($a), '?'));

try {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
        $action = (string)($_GET['action'] ?? 'boot');
        if ($action === 'boot') {
            $c = $db->prepare("SELECT folder, COUNT(*) AS n, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread FROM mail_inbox WHERE account_id = :a GROUP BY folder");
            $c->execute([':a' => $me]);
            $counts = ['inbox' => 0, 'inbox_unread' => 0, 'draft' => 0];
            foreach ($c->fetchAll() as $r) {
                if ($r['folder'] === 'inbox') { $counts['inbox'] = (int)$r['n']; $counts['inbox_unread'] = (int)$r['unread']; }
                if ($r['folder'] === 'draft') $counts['draft'] = (int)$r['n'];
            }
            jsonResponse(['success' => true, 'addresses' => wmMyAddresses($db, $me), 'counts' => $counts, 'domain' => wmDomain(), 'is_admin' => $isAdmin, 'username' => (string)($_SESSION['username'] ?? ''),
                'driver' => mailDriver()]);
        }
        if ($action === 'list') {
            $folder = (string)($_GET['folder'] ?? 'inbox');
            $q = trim((string)($_GET['q'] ?? ''));
            if ($folder === 'system' && $isAdmin) {   // admin: what the site itself sent (verification, newsletter, tests, people's outgoing mail)
                $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], textCut($q, 80)) . '%';
                $st = $db->prepare("SELECT id, kind, status, to_email, subject, substr(replace(body, char(10), ' '), 1, 110) AS snippet, created_at FROM mail_queue WHERE (subject LIKE :q ESCAPE '\\' OR to_email LIKE :q ESCAPE '\\') ORDER BY id DESC LIMIT 100");
                $st->execute([':q' => $like]);
                jsonResponse(['success' => true, 'rows' => array_map(fn($r) => ['id' => (int)$r['id'], 'folder' => 'sys', 'from_addr' => $r['kind'] . ' · ' . $r['status'], 'to_addr' => $r['to_email'], 'subject' => $r['subject'], 'snippet' => $r['snippet'], 'is_read' => 1, 'is_starred' => 0, 'created_at' => (int)$r['created_at']], $st->fetchAll())]);
            }
            $where = 'account_id = ?'; $args = [$me];
            if ($folder === 'starred') $where .= " AND is_starred = 1 AND folder != 'trash'";
            elseif ($folder === 'all') $where .= " AND folder != 'trash'";   // the search: every folder but the trash
            elseif (str_starts_with($folder, 'label:') && in_array(substr($folder, 6), WM_LABELS, true)) { $where .= " AND label = ? AND folder != 'trash'"; $args[] = substr($folder, 6); }
            elseif (in_array($folder, WM_FOLDERS, true)) { $where .= ' AND folder = ?'; $args[] = $folder; }
            else jsonFail('bad_folder', 'Unknown folder');
            if ($q !== '') {
                $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], textCut($q, 80)) . '%';
                $where .= " AND (subject LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR from_addr LIKE ? ESCAPE '\\' OR to_addr LIKE ? ESCAPE '\\' OR id IN (SELECT message_id FROM mail_files WHERE name LIKE ? ESCAPE '\\'))";
                array_push($args, $like, $like, $like, $like, $like);
            }
            $addr = $isAdmin ? strtolower(trim((string)($_GET['addr'] ?? ''))) : '';   // admin: look at one of my addresses only
            if ($addr !== '' && in_array($addr, array_column(wmMyAddresses($db, $me), 'address'), true)) {
                $a = '%' . $addr . '%';   // addresses hold only letters, digits and . _ - @ : no LIKE wildcards but _ , harmless here
                $where .= " AND (lower(from_addr) LIKE ? OR lower(to_addr) LIKE ?)"; array_push($args, $a, $a);
            }
            $st = $db->prepare("SELECT id, folder, from_addr, to_addr, subject, substr(replace(body, char(10), ' '), 1, 110) AS snippet, is_read, is_starred, label, created_at, (SELECT COUNT(*) FROM mail_files f WHERE f.message_id = mail_inbox.id) AS nfiles FROM mail_inbox WHERE $where ORDER BY id DESC LIMIT " . (in_array($folder, ['draft', 'trash'], true) ? 100 : 400));
            $st->execute($args);
            $rows = $st->fetchAll();
            if (!in_array($folder, ['draft', 'trash'], true)) {
                // conversations: one row per subject (the newest message), with how many messages the conversation has in all
                $all = $db->prepare("SELECT id, subject FROM mail_inbox WHERE account_id = ? AND folder NOT IN ('trash', 'draft')");
                $all->execute([$me]);
                $members = [];   // the page acts on the whole conversation, as when it is open
                foreach ($all->fetchAll(PDO::FETCH_KEY_PAIR) as $id => $sub) { $k = wmThreadKey((string)$sub); if ($k !== '') $members[$k][] = $id; }
                $seen = []; $out = [];
                foreach ($rows as $r) {
                    $k = wmThreadKey((string)$r['subject']);
                    if ($k === '') { $r['nthread'] = 1; $out[] = $r; continue; }
                    if (isset($seen[$k])) { if ((int)$r['is_read'] === 0 && $r['folder'] === 'inbox') $out[$seen[$k]]['is_read'] = 0; continue; }
                    $seen[$k] = count($out);
                    $r['ids'] = $members[$k] ?? [$r['id']];
                    $r['nthread'] = count($r['ids']);
                    $out[] = $r;
                }
                $rows = array_slice($out, 0, 100);
            }
            jsonResponse(['success' => true, 'rows' => $rows]);
        }
        if ($action === 'get' && $isAdmin && ($_GET['sys'] ?? '') === '1') {
            $st = $db->prepare('SELECT kind, status, last_error, to_email, from_email, subject, body, created_at FROM mail_queue WHERE id = :id');
            $st->execute([':id' => (int)($_GET['id'] ?? 0)]);
            $m = $st->fetch();
            if (!$m) jsonFail('not_found', 'Message not found', 404);
            jsonResponse(['success' => true, 'message' => ['id' => (int)($_GET['id'] ?? 0), 'folder' => 'sys', 'from_addr' => ($m['from_email'] ?: (string)envValue('MAIL_FROM', 'no-reply')) . ' (' . $m['kind'] . ' · ' . $m['status'] . ($m['last_error'] !== '' ? ': ' . $m['last_error'] : '') . ')', 'to_addr' => $m['to_email'], 'subject' => $m['subject'], 'body' => $m['body'], 'is_read' => 1, 'created_at' => (int)$m['created_at']]]);
        }
        if ($action === 'file') {   // download one attachment of mine: always as a download, never shown by the browser
            $st = $db->prepare('SELECT * FROM mail_files WHERE id = :i AND account_id = :a AND message_id IS NOT NULL');
            $st->execute([':i' => (int)($_GET['id'] ?? 0), ':a' => $me]);
            $f = $st->fetch();
            if (!$f || !is_file(mfPath($f))) jsonFail('not_found', 'File not found', 404);
            $ascii = preg_replace('/[^A-Za-z0-9._-]+/', '_', (string)$f['name']);
            $show = '';
            if (($_GET['preview'] ?? '') === '1') {   // inline only when the bytes themselves are a picture or a PDF
                $fh = fopen(mfPath($f), 'rb'); $show = $fh ? wmSniff((string)fread($fh, 16)) : ''; if ($fh) fclose($fh);
            }
            if ($show !== '') {
                header('Content-Type: ' . $show);
                header('Content-Disposition: inline; filename="' . $ascii . '"');
                if ($show !== 'application/pdf') header("Content-Security-Policy: default-src 'none'; sandbox");   // the PDF viewer does not run inside a sandbox
                header('Content-Length: ' . (int)$f['size']);
                header('X-Content-Type-Options: nosniff');
                header('Cache-Control: private, no-store');
                readfile(mfPath($f));
                exit();
            }
            header('Content-Type: application/octet-stream');
            header('Content-Disposition: attachment; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode((string)$f['name']));
            header('Content-Length: ' . (int)$f['size']);
            header('X-Content-Type-Options: nosniff');
            header("Content-Security-Policy: default-src 'none'; sandbox");
            header('Cache-Control: private, no-store');
            readfile(mfPath($f));
            exit();
        }
        if ($action === 'thread') {   // the whole conversation of a message of mine: oldest first, the inbox ones become read
            $cols = 'id, folder, from_addr, to_addr, cc_addr, bcc_addr, subject, body, is_read, is_starred, label, created_at';   // not raw (up to 1 MB each): only the "source" action sends it
            $st = $db->prepare("SELECT $cols FROM mail_inbox WHERE id = :id AND account_id = :a");
            $st->execute([':id' => (int)($_GET['id'] ?? 0), ':a' => $me]);
            $m = $st->fetch();
            if (!$m) jsonFail('not_found', 'Message not found', 404);
            $key = wmThreadKey((string)$m['subject']);
            $msgs = [$m];
            if ($key !== '' && !in_array($m['folder'], ['draft', 'trash'], true)) {
                // the subjects are compared here, as the list does: LIKE ignores the case of ASCII letters only
                $q = $db->prepare("SELECT id, subject FROM mail_inbox WHERE account_id = :a AND folder NOT IN ('trash', 'draft') ORDER BY created_at DESC, id DESC");
                $q->execute([':a' => $me]);
                $ids = array_keys(array_filter($q->fetchAll(PDO::FETCH_KEY_PAIR), fn($s) => wmThreadKey((string)$s) === $key));
                $ids = array_unique([(int)$m['id'], ...array_slice($ids, 0, 50)]);   // the newest 50, and always the one that was opened
                $msgs = $db->query("SELECT $cols FROM mail_inbox WHERE id IN (" . implode(',', array_map('intval', $ids)) . ') ORDER BY created_at, id')->fetchAll();
            }
            $in = implode(',', array_map('intval', array_column($msgs, 'id')));   // one read and one write for the whole conversation
            $db->exec("UPDATE mail_inbox SET is_read = 1 WHERE id IN ($in) AND folder = 'inbox' AND is_read = 0");
            $fs = $db->prepare("SELECT message_id, id, name, size, mime FROM mail_files WHERE message_id IN ($in) AND account_id = :a ORDER BY id");
            $fs->execute([':a' => $me]);
            $files = $fs->fetchAll(PDO::FETCH_GROUP);
            foreach ($msgs as &$x) {
                if ($x['folder'] === 'inbox') $x['is_read'] = 1;
                $x['files'] = array_map(fn($f) => ['id' => (int)$f['id'], 'name' => $f['name'], 'size' => (int)$f['size'], 'mime' => (string)$f['mime']], $files[$x['id']] ?? []);
            }
            unset($x);
            jsonResponse(['success' => true, 'messages' => $msgs]);
        }
        if ($action === 'get') {
            $st = $db->prepare('SELECT * FROM mail_inbox WHERE id = :id AND account_id = :a');
            $st->execute([':id' => (int)($_GET['id'] ?? 0), ':a' => $me]);
            $m = $st->fetch();
            if (!$m) jsonFail('not_found', 'Message not found', 404);
            if ((int)$m['is_read'] === 0 && $m['folder'] !== 'draft') {
                $db->prepare('UPDATE mail_inbox SET is_read = 1 WHERE id = :id')->execute([':id' => $m['id']]);
                $m['is_read'] = 1;
            }
            if ($m['folder'] === 'draft') $m['rev'] = wmDraftRev($m);
            unset($m['raw']);   // up to 1 MB: only the "source" action sends it
            $fs = $db->prepare('SELECT id, name, size, mime FROM mail_files WHERE message_id = :m AND account_id = :a ORDER BY id');
            $fs->execute([':m' => $m['id'], ':a' => $me]);
            $m['files'] = array_map(fn($f) => ['id' => (int)$f['id'], 'name' => $f['name'], 'size' => (int)$f['size'], 'mime' => (string)$f['mime']], $fs->fetchAll());
            jsonResponse(['success' => true, 'message' => $m]);
        }
        if ($action === 'source') {   // the original mail as plain text (read-only; nothing is marked read)
            $st = $db->prepare('SELECT folder, from_addr, to_addr, cc_addr, subject, body, raw, created_at FROM mail_inbox WHERE id = :id AND account_id = :a');
            $st->execute([':id' => (int)($_GET['id'] ?? 0), ':a' => $me]);
            $m = $st->fetch();
            if (!$m) jsonFail('not_found', 'Message not found', 404);
            $out = (string)$m['raw'];
            if ($out === '') {
                $out = "X-Note: original source not saved (message received before this feature, or with the mailbox space full, or written on the site)\r\nFrom: " . mailLine((string)$m['from_addr'], 254) . "\r\nTo: " . mailLine((string)$m['to_addr'], 600) . "\r\n"
                     . ($m['cc_addr'] !== '' ? 'Cc: ' . mailLine((string)$m['cc_addr'], 600) . "\r\n" : '') . 'Subject: ' . mailLine((string)$m['subject'], 150) . "\r\nDate: " . date('r', (int)$m['created_at']) . "\r\n\r\n" . $m['body'];
            }
            $mid = (int)($_GET['id'] ?? 0);
            header('Content-Type: text/plain; charset=utf-8'); header('X-Content-Type-Options: nosniff'); header('Content-Security-Policy: sandbox');
            header('Content-Disposition: inline; filename="mail-' . $mid . '.eml"'); header('Cache-Control: private, no-store');
            echo $out; exit;
        }
        if ($action === 'contacts') {   // who I wrote to before, from one of my addresses (from_id) or from all of them (0)
            $fid = (int)($_GET['from_id'] ?? 0);
            $st = $db->prepare('SELECT email FROM mail_contacts WHERE account_id = :a AND (:f = 0 OR address_id = :f) GROUP BY email ORDER BY MAX(last_used) DESC LIMIT 200');
            $st->bindValue(':a', $me, PDO::PARAM_INT); $st->bindValue(':f', $fid, PDO::PARAM_INT);   // as integers: the text '0' is not equal to 0 in SQLite
            $st->execute();
            jsonResponse(['success' => true, 'contacts' => $st->fetchAll(PDO::FETCH_COLUMN)]);
        }
        if ($action === 'addresses' && $isAdmin) {
            $rows = $db->query('SELECT a.id, a.local_part, a.created_at, c.username FROM mail_addresses a LEFT JOIN accounts c ON c.id = a.account_id ORDER BY a.id')->fetchAll();
            $users = $db->query("SELECT username FROM accounts WHERE username NOT LIKE 'guest\\_%' ESCAPE '\\' ORDER BY username COLLATE NOCASE LIMIT 1000")->fetchAll(PDO::FETCH_COLUMN);
            jsonResponse(['success' => true, 'users' => $users, 'domain' => wmDomain(), 'rows' => array_map(fn($r) => ['id' => (int)$r['id'], 'address' => strtolower($r['local_part']) . '@' . wmDomain(), 'username' => $r['username'], 'created_at' => (int)$r['created_at']], $rows)]);
        }
        jsonFail('unknown_action', 'Unknown action');
    }

    requireCsrf();
    $in = readJsonBody();
    if (!$in && isset($_POST['action'])) $in = $_POST;   // a file upload is a form, not JSON
    $action = (string)($in['action'] ?? '');
    if (!checkRateLimit('webmail', 300, 3600, 'user:' . $me)) jsonFail('slow_down', 'Too many requests', 429);

    // ---- admin: addresses
    if ($action === 'create_address' || $action === 'delete_address') {
        if (!$isAdmin) jsonResponse(['success' => false, 'error' => 'UNAUTHORIZED: Admin privileges required'], 403);
        if ($action === 'delete_address') {
            $db->prepare('DELETE FROM mail_contacts WHERE address_id = :id')->execute([':id' => (int)($in['id'] ?? 0)]);
            $db->prepare('DELETE FROM mail_addresses WHERE id = :id')->execute([':id' => (int)($in['id'] ?? 0)]);   // the messages stay in the mailbox
            jsonResponse(['success' => true]);
        }
        $r = wmCreateAddress($db, (string)($in['local'] ?? ''), (string)($in['username'] ?? ''));
        if ($r === 'bad_local') jsonFail('bad_local', 'Use letters, numbers, dots, dashes and underscores (1-32 characters); tmp- is reserved');
        if ($r === 'no_user') jsonFail('no_user', 'No account with that name', 404);
        if ($r === 'taken') jsonFail('taken', 'That address already exists', 409);
        jsonResponse(['success' => true, 'address' => $r]);
    }

    // ---- attachments: upload one file (kept as pending until the message is sent), or take it back
    if ($action === 'upload') {
        $up = $_FILES['file'] ?? null;
        if (!$up || ($up['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file((string)$up['tmp_name'])) jsonFail('upload_failed', 'The file could not be uploaded', 400);
        if ((int)$up['size'] > MF_MAX_FILE) jsonFail('too_big', 'A file can be at most 10 MB', 413);
        if (!checkRateLimit('webmail_up', 60, 3600, 'user:' . $me)) jsonFail('slow_down', 'Too many files, try later', 429);
        mfSweepPending($db);
        $pend = $db->prepare('SELECT COUNT(*), COALESCE(SUM(size), 0) FROM mail_files WHERE account_id = :a AND message_id IS NULL AND queue_id IS NULL');
        $pend->execute([':a' => $me]);
        [$np, $sp] = array_map('intval', $pend->fetch(PDO::FETCH_NUM));
        if ($np >= MF_MAX_FILES || $sp + (int)$up['size'] > MF_MAX_TOTAL) jsonFail('too_many', 'At most 5 files and 20 MB for one message', 413);
        if (mfUsed($db, $me) + (int)$up['size'] > MF_QUOTA) jsonFail('quota', 'Your attachment space (300 MB) is full: delete old messages with files', 413);
        $bytes = (string)file_get_contents((string)$up['tmp_name']);
        $id = mfStore($db, $me, (string)($up['name'] ?? 'file'), (string)($up['type'] ?? ''), $bytes);
        jsonResponse(['success' => true, 'id' => $id, 'name' => mfName((string)($up['name'] ?? 'file')), 'size' => strlen($bytes)]);
    }
    if ($action === 'remove_file') {
        mfDrop($db, 'id = ? AND account_id = ? AND message_id IS NULL AND queue_id IS NULL', [(int)($in['id'] ?? 0), $me]);
        jsonResponse(['success' => true]);
    }

    // ---- my signature for one of my addresses, and the colour label of messages
    if ($action === 'set_signature') {
        $sig = textCut(str_replace("\r", '', (string)($in['signature'] ?? '')), 500);
        $st = $db->prepare('UPDATE mail_addresses SET signature = :s WHERE id = :i AND account_id = :a');
        $st->execute([':s' => $sig, ':i' => (int)($in['id'] ?? 0), ':a' => $me]);
        if ($st->rowCount() !== 1) jsonFail('not_found', 'Address not found', 404);
        jsonResponse(['success' => true]);
    }
    if ($action === 'label') {
        $list = $ids($in);
        $value = (string)($in['value'] ?? '');
        if ($value !== '' && !in_array($value, WM_LABELS, true)) jsonFail('bad_label', 'Unknown label');
        if (!$list) jsonResponse(['success' => true, 'changed' => 0]);
        $st = $db->prepare("UPDATE mail_inbox SET label = ? WHERE account_id = ? AND id IN (" . $ph($list) . ')');
        $st->execute(array_merge([$value, $me], $list));
        jsonResponse(['success' => true, 'changed' => $st->rowCount()]);
    }

    // ---- flags, trash
    if (in_array($action, ['star', 'read', 'trash', 'restore', 'delete'], true)) {
        $list = $ids($in);
        if (!$list) jsonResponse(['success' => true, 'changed' => 0]);
        $mark = $ph($list);
        $value = !empty($in['value']) ? 1 : 0;
        if ($action === 'star') $st = $db->prepare("UPDATE mail_inbox SET is_starred = $value WHERE account_id = ? AND id IN ($mark)");
        elseif ($action === 'read') $st = $db->prepare("UPDATE mail_inbox SET is_read = $value WHERE account_id = ? AND folder != 'draft' AND id IN ($mark)");
        elseif ($action === 'trash') $st = $db->prepare("UPDATE mail_inbox SET prev_folder = folder, folder = 'trash' WHERE account_id = ? AND folder != 'trash' AND id IN ($mark)");
        elseif ($action === 'restore') $st = $db->prepare("UPDATE mail_inbox SET folder = CASE WHEN prev_folder = '' THEN 'inbox' ELSE prev_folder END, prev_folder = '' WHERE account_id = ? AND folder = 'trash' AND id IN ($mark)");
        else $st = $db->prepare("DELETE FROM mail_inbox WHERE account_id = ? AND folder = 'trash' AND id IN ($mark)");
        $st->execute(array_merge([$me], $list));
        if ($action === 'delete') mfSweep($db, $me);
        jsonResponse(['success' => true, 'changed' => $st->rowCount()]);
    }
    if ($action === 'empty_trash') {
        $st = $db->prepare("DELETE FROM mail_inbox WHERE account_id = :a AND folder = 'trash'");
        $st->execute([':a' => $me]);
        mfSweep($db, $me);
        jsonResponse(['success' => true, 'changed' => $st->rowCount()]);
    }

    // ---- writing
    if ($action === 'save_draft' || $action === 'send') {
        $mine = wmMyAddresses($db, $me);
        $from = null;
        foreach ($mine as $a) if ($a['id'] === (int)($in['from_id'] ?? 0)) $from = $a['address'];
        if ($from === null) jsonFail('no_address', 'You have no address to write from: ask the admin to create one for you');
        $subject = mailLine((string)($in['subject'] ?? ''), 150);
        $body = textCut(str_replace("\r", '', (string)($in['body'] ?? '')), 50000);   // as much as a received message holds: a forward is not cut
        $toRaw = textCut((string)($in['to'] ?? ''), 600);
        $ccRaw = textCut((string)($in['cc'] ?? ''), 600);
        $bccRaw = textCut((string)($in['bcc'] ?? ''), 600);
        $draftId = (int)($in[$action === 'send' ? 'draft_id' : 'id'] ?? 0);

        if ($action === 'save_draft') {
            $db->exec('BEGIN IMMEDIATE');
            $old = $draftId ? wmDraft($db, $me, $draftId) : null;
            $copy = $old !== null && isset($in['rev']) && $in['rev'] !== wmDraftRev($old);   // changed in another tab since: both texts stay
            if ($old !== null && !$copy) {
                $st = $db->prepare("UPDATE mail_inbox SET from_addr = :f, to_addr = :t, cc_addr = :cc, bcc_addr = :bcc, subject = :s, body = :b WHERE id = :id AND account_id = :a AND folder = 'draft'");
                $st->execute([':f' => $from, ':t' => mailLine($toRaw, 600), ':cc' => mailLine($ccRaw, 600), ':bcc' => mailLine($bccRaw, 600), ':s' => $subject, ':b' => $body, ':id' => $draftId, ':a' => $me]);
            } else $draftId = wmStore($db, $me, 'draft', $from, mailLine($toRaw, 600), $subject, $body, 1, $ccRaw, $bccRaw);
            $rev = wmDraftRev(wmDraft($db, $me, $draftId));
            $db->exec('COMMIT');
            jsonResponse(['success' => true, 'id' => $draftId, 'rev' => $rev, 'copy' => $copy]);
        }

        $split = fn(string $raw) => array_values(array_unique(array_filter(array_map('trim', preg_split('/[,;]+/', $raw) ?: []), fn($x) => $x !== '')));
        $toL = $split($toRaw);
        $ccL = array_values(array_diff($split($ccRaw), $toL));
        $bccL = array_values(array_diff($split($bccRaw), $toL, $ccL));
        if (!$toL) jsonFail('no_recipient', 'Write who it is for');
        $to = array_merge($toL, $ccL, $bccL);   // everybody gets one copy; $to below means "all recipients"
        if (count($to) > 10) jsonFail('too_many', 'At most 10 recipients in all');
        foreach ($to as $addr) if (!mailValidAddress($addr)) jsonFail('bad_address', "That does not look like an address: " . mailLine($addr, 60));
        $fileIds = array_slice(array_values(array_unique(array_filter(array_map('intval', (array)($in['file_ids'] ?? [])), fn($i) => $i > 0))), 0, MF_MAX_FILES);
        $files = [];
        if ($fileIds) {
            $fs = $db->prepare('SELECT * FROM mail_files WHERE id IN (' . implode(',', array_fill(0, count($fileIds), '?')) . ') AND account_id = ? AND message_id IS NULL AND queue_id IS NULL');
            $fs->execute(array_merge($fileIds, [$me]));
            $files = $fs->fetchAll();
            if (count($files) !== count($fileIds)) jsonFail('bad_file', 'An attached file is no longer there: attach it again');
            if (array_sum(array_map(fn($f) => (int)$f['size'], $files)) > MF_MAX_TOTAL) jsonFail('too_many', 'At most 5 files and 20 MB for one message', 413);
        }
        $weight = array_sum(array_map(fn($f) => (int)$f['size'], $files));
        foreach ($weight ? $to : [] as $addr) {
            $owner = wmOwnerOf($db, $addr);
            if ($owner !== null && mfUsed($db, $owner) + $weight > MF_QUOTA) jsonFail('quota_to', 'The attachment space of this address is full: ' . $addr . '. Send without files', 413);
        }
        if ($subject === '' && trim($body) === '' && !$files) jsonFail('empty', 'Write a subject, a text or attach a file first');
        $external = array_values(array_filter($to, fn($a) => wmOwnerOf($db, $a) === null));
        if ($external && !$isAdmin) {   // others need the permission from the users panel (accounts.can_mail_out)
            $out = $db->prepare('SELECT can_mail_out FROM accounts WHERE id = :a AND is_banned = 0');
            $out->execute([':a' => $me]);
            $canOut = (int)$out->fetchColumn() === 1;
            $out->closeCursor();   // an open read keeps a lock: the rate limiter writes through its own connection next
            if (!$canOut) jsonFail('admin_only', 'Only the admin and the people the admin allows can write to addresses outside the site', 403);
        }
        if ($external) {
            foreach ($files as $f) if ((int)$f['size'] === 0) jsonFail('empty_file', 'This file is empty and cannot go to an outside address: ' . $f['name']);   // the mail service refuses the whole message
            // one hit per outside recipient: 10 per message would otherwise eat the site-wide MAIL_DAILY_LIMIT that verification mails share
            foreach ($external as $_) if (!checkRateLimit('webmail_out', 40, 86400, 'user:' . $me)) jsonFail('daily_limit', 'You reached today\'s limit of messages to other addresses', 429);
            if (!mailEnabled()) jsonFail('mail_off', 'Sending to other addresses is not switched on yet', 503);
        }
        $db->exec('BEGIN IMMEDIATE');
        $queued = [];
        try {
            foreach ($to as $addr) {
                $owner = wmOwnerOf($db, $addr);
                // everybody sees the whole To line (a Bcc'd person also gets their own address there)
                if ($owner !== null) { $mid = wmStore($db, $owner, 'inbox', $from, implode(', ', in_array($addr, $toL, true) ? $toL : array_merge($toL, [$addr])), $subject, $body, 0, implode(', ', $ccL)); foreach ($files as $f) mfClone($db, $f, $owner, $mid, null); }
                else { $qid = mailEnqueue($db, null, $me, $addr, $subject, $body, 'user', $from); $queued[] = $qid; foreach ($files as $f) mfClone($db, $f, $me, null, $qid); }
            }
            $sid = wmStore($db, $me, 'sent', $from, implode(', ', $toL), $subject, $body, 1, implode(', ', $ccL), implode(', ', $bccL));
            foreach ($files as $f) $db->prepare('UPDATE mail_files SET message_id = :m WHERE id = :i')->execute([':m' => $sid, ':i' => $f['id']]);   // the Sent copy keeps the uploaded file itself
            $keep = $db->prepare('INSERT INTO mail_contacts (account_id, address_id, email, last_used) VALUES (:a, :f, :e, :t) ON CONFLICT (account_id, address_id, email) DO UPDATE SET uses = uses + 1, last_used = excluded.last_used');
            foreach ($to as $addr) $keep->execute([':a' => $me, ':f' => (int)$in['from_id'], ':e' => strtolower($addr), ':t' => time()]);
            $db->prepare('DELETE FROM mail_contacts WHERE account_id = :a AND id NOT IN (SELECT id FROM mail_contacts WHERE account_id = :a ORDER BY last_used DESC, id DESC LIMIT 500)')->execute([':a' => $me]);
            $old = $draftId ? wmDraft($db, $me, $draftId) : null;
            if ($old !== null && (!isset($in['draft_rev']) || $in['draft_rev'] === wmDraftRev($old)))   // changed in another tab since: it stays
                $db->prepare("DELETE FROM mail_inbox WHERE id = :id AND account_id = :a AND folder = 'draft'")->execute([':id' => $draftId, ':a' => $me]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->exec('ROLLBACK');
            throw $e;
        }
        $res = $queued ? mailProcessQueue($db, 5, $queued) : ['sent' => 0, 'errors' => []];
        jsonResponse(['success' => true, 'delivered_here' => count($to) - count($queued), 'external' => count($queued), 'sent_now' => $res['sent'], 'refused' => $res['errors']]);
    }

    jsonFail('unknown_action', 'Unknown action');
} catch (Throwable $e) {
    failInternal('WEBMAIL', $e);
}
