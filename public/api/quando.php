<?php
// public/api/quando.php — "When do we meet?" (pages/quando.html, js/quando.js). No account: whoever has the link sees the days and everybody's
// answers and adds their own; a secret on their phone lets them change it. Only who made it has the token that deletes it or takes a person off.
// The answers of a person are one character for each day (or for each morning, afternoon, evening): 0 no answer, 1 yes, 2 maybe, 3 no.
//   GET  ?id=<id>                                         {title, days, parts, people:[{id, name, a}], expires_at}
//   POST {action:'create', title, days:['2027-01-05'…], parts}  -> {id, token} + the same
//   POST {action:'answer', id, name, a[, person, secret]}       -> {person, secret?} + the same: with person and secret it changes that answer
//   POST {action:'off', id, token, person} | {action:'delete', id, token}
require_once __DIR__ . '/link_lib.php';

const QUANDO_MAX_DAYS = 31;
const QUANDO_MAX_PEOPLE = 60;

function quandoPoll(PDO $db, $id): array {
    $p = linkRow($db, 'quando_polls', $id);
    $p['days'] = json_decode($p['days'], true);
    $p['expires_at'] = strtotime($p['last_day'] . ' +' . (retentionDays('QUANDO') + 1) . ' days');   // the last day itself is still in
    if ($p['expires_at'] <= time()) throw linkGone();
    return $p;
}
function quandoView(PDO $db, $id): array {
    $p = quandoPoll($db, $id);
    $st = $db->prepare('SELECT id, name, a FROM quando_people WHERE poll_id = :p ORDER BY id');
    $st->execute([':p' => $p['id']]);
    return ['id' => $p['id'], 'title' => $p['title'], 'days' => $p['days'], 'parts' => (bool)$p['parts'], 'people' => $st->fetchAll(), 'expires_at' => $p['expires_at']];
}

function quandoPost(PDO $db, string $action, array $in): ?array {
    if ($action === 'create') {
        $title = linkText($in['title'] ?? null, 60);
        $days = is_array($in['days'] ?? null) ? array_values($in['days']) : [];
        [$from, $to] = [date('Y-m-d', time() - 86400), date('Y-m-d', time() + 400 * 86400)];   // yesterday: elsewhere it may still be today
        $ok = count($days) >= 1 && count($days) <= QUANDO_MAX_DAYS;
        foreach ($ok ? $days : [] as $d) $ok = $ok && is_string($d) && preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $d, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && $d >= $from && $d <= $to;
        if (!$ok || count(array_unique($days)) !== count($days)) throw new LinkRefused('bad_days', 'Choose from 1 to 31 days');
        sort($days);
        linkLimit('quando_create', 20, 3600);
        [$id, $token] = [linkCode(), linkCode()];
        $db->prepare('INSERT INTO quando_polls (id, token_hash, title, days, parts, last_day) VALUES (:id, :t, :n, :d, :p, :l)')
           ->execute([':id' => $id, ':t' => hash('sha256', $token), ':n' => $title, ':d' => json_encode($days), ':p' => (int)(($in['parts'] ?? false) === true), ':l' => end($days)]);
        return ['token' => $token] + quandoView($db, $id);
    }
    if (!in_array($action, ['answer', 'off', 'delete'], true)) return null;

    linkLimit('quando_write', 300, 600);   // a whole class can share one address
    return linkWrite($db, function () use ($db, $action, $in) {
        $p = quandoPoll($db, $in['id'] ?? null);
        $key = [':p' => $p['id']];
        $who = $in['person'] ?? null;
        if ($action !== 'answer') {
            linkOwner($p['token_hash'], $in['token'] ?? null);
            if ($action === 'off') {
                $db->prepare('DELETE FROM quando_people WHERE poll_id = :p AND id = :i')->execute($key + [':i' => is_int($who) ? $who : 0]);
                return quandoView($db, $p['id']);
            }
            $db->prepare('DELETE FROM quando_people WHERE poll_id = :p')->execute($key);
            $db->prepare('DELETE FROM quando_polls WHERE id = :p')->execute($key);
            return [];
        }
        $name = linkText($in['name'] ?? null);
        $a = $in['a'] ?? null;
        if (!is_string($a) || !preg_match('/^[0-3]{' . count($p['days']) * ($p['parts'] ? 3 : 1) . '}$/D', $a)) throw new LinkRefused('bad_input', 'Invalid answers');
        $st = $db->prepare('SELECT id, name_key, secret_hash FROM quando_people WHERE poll_id = :p');
        $st->execute($key);
        $people = array_column($st->fetchAll(), null, 'id');
        if ($who !== null) {
            if (!is_int($who) || !isset($people[$who])) throw new LinkRefused('taken_off', 'Your answer is not there any more', 404);
            linkOwner($people[$who]['secret_hash'], $in['secret'] ?? null);
        }
        foreach ($people as $i => $x) if ($i !== $who && $x['name_key'] === spiaNameKey($name)) throw new LinkRefused('name_taken', 'Somebody has already answered with this name', 409);
        $row = $key + [':n' => $name, ':k' => spiaNameKey($name), ':a' => $a];
        if ($who !== null) {
            $db->prepare('UPDATE quando_people SET name = :n, name_key = :k, a = :a WHERE poll_id = :p AND id = :i')->execute($row + [':i' => $who]);
            return ['person' => $who] + quandoView($db, $p['id']);
        }
        if (count($people) >= QUANDO_MAX_PEOPLE) throw new LinkRefused('full', 'Too many people', 409);
        $secret = linkCode();
        $db->prepare('INSERT INTO quando_people (poll_id, name, name_key, a, secret_hash) VALUES (:p, :n, :k, :a, :s)')->execute($row + [':s' => hash('sha256', $secret)]);
        return ['person' => (int)$db->lastInsertId(), 'secret' => $secret] + quandoView($db, $p['id']);
    });
}

linkServe('QUANDO', function (PDO $db) {
    linkLimit('quando_open', 300, 60, false);
    return quandoView($db, $_GET['id'] ?? null);
}, 'quandoPost');
