<?php
// public/api/hunter_mail.php — hands the listing-alert e-mails of the Hunter mailbox to hardware-hunter (hunter.py on the server).
// Machine to machine: no cookie, no CSRF; protected by HUNTER_MAIL_TOKEN in .env (Authorization: Bearer <token>), OFF (503) while unset.
// The mailbox is HUNTER_MAIL_ADDRESS (default hunter@MAIL_DOMAIN), an ordinary address made with tools/mail-address.php.
//   GET                          -> {messages: [{id, from, subject, body, created_at}]}  inbox mail to that address not handled yet (no label)
//   POST {done: [ids], skip: [ids]}  done = parsed: read + label "later";  skip = not an alert / not understood: label "important", stays unread for a person
require_once __DIR__ . '/webmail.php';

$token = (string)envValue('HUNTER_MAIL_TOKEN', '');
if (strlen($token) < 24) jsonResponse(['success' => false, 'error' => 'OFF'], 503);
if (!hash_equals('Bearer ' . $token, (string)($_SERVER['HTTP_AUTHORIZATION'] ?? ''))) jsonResponse(['success' => false, 'error' => 'UNAUTHORIZED'], 401);

try {
    $db = getDbConnection();
    $addr = strtolower(trim((string)envValue('HUNTER_MAIL_ADDRESS', 'hunter@' . wmDomain())));
    $owner = wmOwnerOf($db, $addr);
    if ($owner === null) jsonResponse(['success' => false, 'error' => 'NO_SUCH_ADDRESS'], 404);
    $mine = "account_id = ? AND folder = 'inbox' AND lower(to_addr) = ?";
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
        $st = $db->prepare("SELECT id, from_addr AS 'from', subject, body, created_at FROM mail_inbox WHERE $mine AND label = '' ORDER BY id LIMIT 50");
        $st->execute([$owner, $addr]);
        jsonResponse(['success' => true, 'messages' => array_map(fn($r) => ['id' => (int)$r['id'], 'created_at' => (int)$r['created_at']] + $r, $st->fetchAll())]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonResponse(['success' => false, 'error' => 'GET or POST'], 405);
    $in = readJsonBody() ?: [];
    $n = 0;
    foreach (['done' => 'is_read = 1, label = \'later\'', 'skip' => 'label = \'important\''] as $k => $set) {
        $ids = array_slice(array_values(array_filter(array_map('intval', (array)($in[$k] ?? [])), fn($i) => $i > 0)), 0, 200);
        if (!$ids) continue;
        $st = $db->prepare("UPDATE mail_inbox SET $set WHERE $mine AND id IN (" . implode(',', array_fill(0, count($ids), '?')) . ')');
        $st->execute(array_merge([$owner, $addr], $ids));
        $n += $st->rowCount();
    }
    jsonResponse(['success' => true, 'updated' => $n]);
} catch (Throwable $e) {
    failInternal('HUNTER_MAIL', $e);
}
