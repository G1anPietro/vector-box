<?php
// public/api/mailer.php — sending e-mail through a queue. Present in the code, OFF until MAIL_DRIVER is set in .env:
//   MAIL_DRIVER=            nothing is sent (the box still works, messages wait in the queue)
//   MAIL_DRIVER=log         "sends" to data/mail.log (tests, trying the box without a provider)
//   MAIL_DRIVER=http        POST to MAIL_HTTP_URL (Resend) with "Authorization: Bearer MAIL_API_KEY" and a JSON body
//                           {from, to:[address], subject, text}: Resend's shape (https://api.resend.com/emails). Other services
//                           (Brevo, Mailgun...) use different bodies and need their own small driver here
// MAIL_FROM="Name <address@your-domain>"   MAIL_DAILY_LIMIT=200 (messages a day, all kinds)
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/classi_lib.php';   // appSetting / appSettingSet
require_once __DIR__ . '/mail_files_lib.php';

const MAIL_WAITS = [60, 300, 1800, 7200, 14400, 28800];   // seconds before each new attempt (about 14 hours in all): 'sent_at' of a pending row is its last attempt
const MAIL_MAX_AGE = 86400;        // never sent later than this: an old message would arrive out of the blue, and the service remembers our Idempotency-Key for 24 hours only
const MAIL_MAX_AGE_BULK = 604800;  // news: MAIL_DAILY_LIMIT can spread them over some days
const MAIL_TOO_OLD = 'it could not be sent in time';
const MAIL_RUN_SEC = 20;           // a run starts no new message after this long: the class bells share the same minute

/** The service said no to this very message (bad address, bad attachment...): trying again is useless. */
class MailRefused extends RuntimeException {}

function mailDriver(): string {
    $d = strtolower(trim((string)envValue('MAIL_DRIVER', '')));
    return in_array($d, ['log', 'http'], true) ? $d : '';
}

function mailEnabled(): bool { return mailDriver() !== ''; }

function mailValidAddress(string $e): bool {
    return strlen($e) <= 254 && !preg_match('/[\r\n<>,;\s]/', $e) && filter_var($e, FILTER_VALIDATE_EMAIL) !== false;
}

/** One line, no control characters: a subject or a name can never add a header. */
function mailLine(string $s, int $max = 200): string {
    return textCut(trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $s) ?? ''), $max);
}

function mailSecret(PDO $db): string {
    $s = appSetting($db, 'mail_secret');
    if (!$s) { $s = bin2hex(random_bytes(32)); appSettingSet($db, 'mail_secret', $s); }
    return $s;
}

/** A link token for one account and one purpose (verify, unsub): "<id>.<signature>", checked with hash_equals. */
function mailToken(PDO $db, string $kind, int $accountId): string {
    return $accountId . '.' . substr(hash_hmac('sha256', "$kind:$accountId", mailSecret($db)), 0, 40);
}

function mailTokenCheck(PDO $db, string $kind, string $token): ?int {
    if (!preg_match('/^(\d{1,12})\.([a-f0-9]{40})$/', $token, $m)) return null;
    return hash_equals(mailToken($db, $kind, (int)$m[1]), $token) ? (int)$m[1] : null;
}

/** The id inside a token (no check yet): to find the account whose current address the token must be signed for. */
function mailTokenId(string $token): ?int {
    return preg_match('/^(\d{1,12})\.[a-f0-9]{40}$/', $token, $m) ? (int)$m[1] : null;
}

/** The confirmation token is signed with the address itself: a link for the old address is worthless after a change. */
function mailVerifyKind(string $email): string { return 'verify:' . strtolower($email); }

function mailSentToday(PDO $db): int {
    $st = $db->prepare("SELECT COUNT(*) FROM mail_queue WHERE status = 'sent' AND sent_at >= :t");
    $st->execute([':t' => strtotime('today')]);
    return (int)$st->fetchColumn();
}

function mailEnqueue(PDO $db, ?int $messageId, ?int $accountId, string $to, string $subject, string $body, string $kind = 'bulk', string $from = ''): int {
    if (!mailValidAddress($to)) throw new InvalidArgumentException('bad address');
    $db->prepare('INSERT INTO mail_queue (message_id, account_id, to_email, subject, body, kind, created_at, from_email) VALUES (:m, :a, :t, :s, :b, :k, :c, :f)')
       ->execute([':m' => $messageId, ':a' => $accountId, ':t' => $to, ':s' => mailLine($subject), ':b' => $body, ':k' => $kind, ':c' => time(), ':f' => $from]);
    return (int)$db->lastInsertId();
}

/** Who may receive site news: a verified address AND the person said yes. 'supporters' = those with the badge. */
function mailAudience(PDO $db, string $audience): array {
    $rows = $db->query("SELECT id, username, email FROM accounts WHERE email != '' AND email_verified = 1 AND email_optin = 1 AND is_banned = 0 ORDER BY id")->fetchAll();
    if ($audience === 'supporters') $rows = array_values(array_filter($rows, fn($r) => accountIsSupporter($db, (int)$r['id'])));
    return $rows;
}

/** The text every news message ends with: who sends it, why the person gets it, and the one-click way out. */
function mailFooter(PDO $db, int $accountId): string {
    $base = siteUrl();
    $url = "$base/api/mail_link.php?a=unsub&t=" . mailToken($db, 'unsub', $accountId);
    if (accountLang($db, $accountId) === 'it') {   // the language of the person who reads it, not of the admin who wrote it
        return "\n\n--\nRicevi questo messaggio perché hai chiesto le novità di vector-box ($base) nelle impostazioni del tuo account.\n"
             . "Per smettere basta un clic: $url\n";
    }
    return "\n\n--\nYou get this because you asked for news from vector-box ($base) in your account settings.\n"
         . "Stop them with one click: $url\n";
}

/** The confirmation e-mail of an address, in the language of the person: [subject, text]. */
function mailVerifyMessage(PDO $db, array $account, string $email, string $lang): array {
    $url = siteUrl() . '/api/mail_link.php?a=verify&t=' . mailToken($db, mailVerifyKind($email), (int)$account['id']);
    if ($lang === 'it') {
        return ['Conferma il tuo indirizzo e-mail',
            "Ciao,\n\nqualcuno (speriamo tu) ha aggiunto questo indirizzo all'account \"{$account['username']}\" su vector-box.\nConfermalo qui: $url"
            . "\n\nSe non sei stato tu, ignora questo messaggio: senza il clic non succede niente.\n"];
    }
    return ['Confirm your e-mail address',
        "Hello,\n\nsomeone (hopefully you) added this address to the account \"{$account['username']}\" on vector-box.\nConfirm it here: $url"
        . "\n\nIf it was not you, ignore this message: nothing happens without the click.\n"];
}

/** A readable sender name for a person's own address: "ada.rossi@x.org" -> "Ada Rossi <ada.rossi@x.org>" (a bare address looks more like spam). */
function mailFromWithName(string $addr): string {
    if (str_contains($addr, '<')) return $addr;
    $name = ucwords(str_replace(['.', '_', '-'], ' ', strstr($addr, '@', true) ?: ''));
    return $name !== '' ? $name . ' <' . $addr . '>' : $addr;
}

/** The HTML twin of a plain text body (mail with both parts is trusted more than text alone): escaped, line breaks kept, links clickable. */
function mailHtml(string $text): string {
    $esc = fn(string $s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $e = '';
    foreach (preg_split('~(https?://[^\s<>"\']+)~i', $text, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [$text] as $i => $part) {   // odd pieces are links
        if ($i % 2 === 0) { $e .= $esc($part); continue; }
        // the punctuation after a link, and a bracket it did not open, stay text (as linkParts() in js/webmail.js does)
        $n = strlen($part); $extra = substr_count($part, ')') - substr_count($part, '(');
        while ($n > 0 && (strpbrk($part[$n - 1], '.,;:!?*_]') !== false || ($part[$n - 1] === ')' && $extra-- > 0))) $n--;
        $url = $esc(substr($part, 0, $n));
        $e .= '<a href="' . $url . '">' . $url . '</a>' . $esc(substr($part, $n));
    }
    return '<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;white-space:pre-wrap">' . $e . '</div>';
}

/** The real sending of one queued row. Throws on failure. */
function mailTransport(array $row): void {
    $driver = mailDriver();
    $files = [];
    if (!empty($row['id'])) { $fs = getDbConnection()->prepare('SELECT * FROM mail_files WHERE queue_id = :q'); $fs->execute([':q' => $row['id']]); $files = $fs->fetchAll(); }
    $from = mailLine((string)envValue('MAIL_FROM', 'vector-box <no-reply@localhost>'));
    if (!empty($row['from_email']) && mailValidAddress((string)$row['from_email'])) $from = mailFromWithName((string)$row['from_email']);   // a person's own address (kind 'user')
    if ($driver === 'log') {
        $file = dirname(__DIR__, 2) . '/data/mail.log';
        file_put_contents($file, date('c') . "\tfrom=" . $from . "\tto=" . $row['to_email'] . "\tsubject=" . $row['subject'] . ($files ? "\tfiles=" . implode('|', array_map(fn($f) => $f['name'] . ':' . $f['size'], $files)) : '') . "\n" . $row['body'] . "\n----\n", FILE_APPEND | LOCK_EX);
        return;
    }
    if ($driver === 'http') {
        $url = (string)envValue('MAIL_HTTP_URL', '');
        $key = (string)envValue('MAIL_API_KEY', '');
        if (!preg_match('#^https://#', $url) || $key === '') throw new RuntimeException('MAIL_HTTP_URL (https) and MAIL_API_KEY are needed');
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode(['from' => $from, 'to' => [$row['to_email']], 'subject' => $row['subject'] !== '' ? $row['subject'] : '(no subject)', 'text' => trim($row['body']) !== '' ? $row['body'] : ' ', 'html' => mailHtml((string)$row['body'])]
                + ($files ? ['attachments' => array_map(fn($f) => ['filename' => $f['name'], 'content' => base64_encode((string)file_get_contents(mfPath($f)))], $files)] : []), JSON_UNESCAPED_UNICODE),
            // the same key at every attempt: when an answer got lost on the way, the service does not send the message a second time
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key, "Idempotency-Key: vector-box-{$row['id']}-{$row['created_at']}"],
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 15, CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $out = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($out !== false && $code >= 200 && $code < 300) return;
        $why = json_decode((string)$out, true);
        if ($code === 409 && ($why['name'] ?? '') === 'invalid_idempotent_request') return;   // it already accepted this message at an earlier attempt
        $text = trim("mail service answered HTTP $code $err " . mailLine(is_string($why['message'] ?? null) ? $why['message'] : ''));
        // 401 and 403 are about our key or domain, not about the message: worth another try once the settings are right
        if ($code >= 400 && $code < 500 && !in_array($code, [401, 403, 408, 409, 425, 429], true)) throw new MailRefused($text);
        throw new RuntimeException($text);
    }
    throw new RuntimeException('MAIL_DRIVER is not set');
}

/** Gives a queued row up. Who wrote it from the personal mail is told: a message in their inbox and a notification. */
function mailGiveUp(PDO $db, array $row, string $why): void {
    $up = $db->prepare("UPDATE mail_queue SET status = 'failed', last_error = :e, sent_at = NULL WHERE id = :id AND status IN ('pending', 'sending')");
    $up->execute([':e' => textCut($why, 300), ':id' => $row['id']]);
    if ($up->rowCount() !== 1) return;   // another run did it
    try {
        mfDrop($db, 'queue_id = ?', [$row['id']]);
        if ($row['kind'] !== 'user' || !(int)$row['account_id']) return;
        require_once __DIR__ . '/webmail.php';
        require_once __DIR__ . '/notifiche_lib.php';
        $me = (int)$row['account_id'];
        $subject = $row['subject'] !== '' ? $row['subject'] : '-';
        $day = date('d/m/Y H:i', (int)$row['created_at']);
        $perche = str_replace(MAIL_TOO_OLD, 'non è stato possibile spedirla in tempo', $why);
        $it = ["Non consegnata: $subject", "La mail che hai scritto il $day a {$row['to_email']} non è stata consegnata.\nMotivo: $perche\n\nIl testo è ancora in \"Inviata\": controlla l'indirizzo e mandala di nuovo."];
        $en = ["Not delivered: $subject", "The mail you wrote on $day to {$row['to_email']} was not delivered.\nReason: $why\n\nThe text is still in \"Sent\": check the address and send it again."];
        [$title, $body] = accountLang($db, $me) === 'it' ? $it : $en;
        wmStore($db, $me, 'inbox', mailLine((string)envValue('MAIL_FROM', 'vector-box')), (string)$row['from_email'], $title, $body, 0);
        notifyUsers($db, [$me], null, 'posta', mailLine($it[0], 100), $row['to_email'], '/pages/mail.php', true, true, null, [mailLine($en[0], 100), $row['to_email']]);
    } catch (Throwable $e) {
        logSystemError('MAIL_GIVE_UP', $e->getMessage());   // the queue goes on
    }
}

/**
 * Sends up to $limit pending rows that are due (people's messages first, or only $ids), within the daily limit. Each row is CLAIMED
 * first (a conditional update), so the workers, "send now" and the account page can overlap without sending twice. News (kind bulk) are
 * re-checked at the moment of sending: a person who unsubscribed, removed or changed the address since is skipped. A failed row is tried
 * again after MAIL_WAITS; a refused, too old or always failing one is given up. The first failure of the service ends the run: the others
 * would wait for the same timeout. Returns ['sent','failed','left','off','errors' => ["address: reason"]].
 */
function mailProcessQueue(PDO $db, int $limit = 20, ?array $ids = null): array {
    $out = ['sent' => 0, 'failed' => 0, 'left' => 0, 'off' => mailDriver() === '', 'errors' => []];
    if (!$out['off']) {
        $start = time();
        // a row claimed by a run that died is given back after ten minutes
        $db->prepare("UPDATE mail_queue SET status = 'pending' WHERE status = 'sending' AND sent_at < :t")->execute([':t' => $start - 600]);
        $old = $db->prepare("SELECT * FROM mail_queue WHERE status = 'pending' AND created_at < CASE kind WHEN 'bulk' THEN CAST(:b AS INTEGER) ELSE CAST(:t AS INTEGER) END");
        $old->execute([':b' => $start - MAIL_MAX_AGE_BULK, ':t' => $start - MAIL_MAX_AGE]);
        foreach ($old->fetchAll() as $row) { mailGiveUp($db, $row, MAIL_TOO_OLD . ($row['last_error'] !== '' ? " ({$row['last_error']})" : '')); $out['failed']++; }
        $room = max(0, (int)envValue('MAIL_DAILY_LIMIT', '200') - mailSentToday($db));
        if ($ids === null) {
            $wait = 'CASE attempts WHEN 0 THEN 0'; foreach (MAIL_WAITS as $i => $sec) $wait .= ' WHEN ' . ($i + 1) . " THEN $sec"; $wait .= ' ELSE 0 END';
            $st = $db->prepare("SELECT * FROM mail_queue WHERE status = 'pending' AND COALESCE(sent_at, 0) + $wait <= :now ORDER BY kind = 'bulk', id LIMIT :l");
            $st->bindValue(':now', $start, PDO::PARAM_INT);
            $st->bindValue(':l', min($limit, $room), PDO::PARAM_INT);
            $st->execute();
            $rows = $st->fetchAll();
        } else {
            $rows = [];
            foreach (array_slice(array_map('intval', $ids), 0, min($limit, $room)) as $id) {
                $st = $db->prepare("SELECT * FROM mail_queue WHERE id = :id AND status = 'pending'");
                $st->execute([':id' => $id]);
                if ($r = $st->fetch()) $rows[] = $r;
            }
        }
        $claim = $db->prepare("UPDATE mail_queue SET status = 'sending', sent_at = :t WHERE id = :id AND status = 'pending' AND attempts = :n");
        foreach ($rows as $row) {
            if (time() - $start >= MAIL_RUN_SEC) break;
            $claim->execute([':t' => time(), ':id' => $row['id'], ':n' => $row['attempts']]);
            if ($claim->rowCount() !== 1) continue;                // somebody else took it (or just tried it)
            try {
                if ($row['kind'] === 'bulk' || $row['kind'] === 'direct') {   // kind 'user' (webmail): the address was chosen by the writer, nothing to re-check
                    // news need the consent too; a direct message from the admin only needs the address to be the confirmed one
                    $ok = $db->prepare('SELECT 1 FROM accounts WHERE id = :a AND email = :e AND email_verified = 1' . ($row['kind'] === 'bulk' ? ' AND email_optin = 1 AND is_banned = 0' : ''));
                    $ok->execute([':a' => (int)$row['account_id'], ':e' => $row['to_email']]);
                    if (!$ok->fetchColumn()) { mailGiveUp($db, $row, 'no longer subscribed'); continue; }
                }
                mailTransport($row);
            } catch (Throwable $e) {
                if ($e instanceof MailRefused || (int)$row['attempts'] >= count(MAIL_WAITS)) {
                    mailGiveUp($db, $row, $e->getMessage());
                    $out['failed']++; $out['errors'][] = $row['to_email'] . ': ' . $e->getMessage();
                } else {
                    $db->prepare("UPDATE mail_queue SET status = 'pending', attempts = attempts + 1, last_error = :e, sent_at = :t WHERE id = :id")
                       ->execute([':e' => textCut($e->getMessage(), 300), ':t' => time(), ':id' => $row['id']]);
                }
                if ($e instanceof MailRefused) continue;
                break;
            }
            // sent: from here on an error of ours must not put it back in the queue
            try {
                $db->prepare("UPDATE mail_queue SET status = 'sent', sent_at = :t, attempts = attempts + 1, last_error = '' WHERE id = :id")->execute([':t' => time(), ':id' => $row['id']]);
                $out['sent']++;
                mfDrop($db, 'queue_id = ?', [$row['id']]);   // the Sent folder keeps its own copy
            } catch (Throwable $e) {
                logSystemError('MAIL_SENT_MARK', $e->getMessage());   // the row stays 'sending' and is tried again in ten minutes, with the same key
            }
        }
    }
    $out['left'] = (int)$db->query("SELECT COUNT(*) FROM mail_queue WHERE status = 'pending'")->fetchColumn();
    return $out;
}
