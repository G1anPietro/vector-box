<?php
// public/api/notifiche_lib.php
// Notifications: rows for the in-site bell, plus Web Push to the phones/browsers the user enabled.
// Test reminders are sent by the worker (bin/appunti-ai.php) 2 days before, the day before and the evening before.
require_once __DIR__ . '/classi_lib.php';
require_once __DIR__ . '/appunti_lib.php';
require_once __DIR__ . '/webpush.php';
require_once __DIR__ . '/flashcard_lib.php';

const NOTIFY_KEEP = 200;               // notifications kept per user
const NOTIFY_PUSH_MAX_FAILURES = 10;   // a subscription failing this many times in a row is dropped
// Reminder slots: [days before the test, local time from which it is sent]
const REMINDER_SLOTS = ['d7' => [7, '16:00'], 'd3' => [3, '16:00'], 'd2' => [2, '16:00'], 'd1' => [1, '16:00'], 'sera' => [1, '21:00']];
const REMINDER_DEFAULT = ['d2', 'd1', 'sera'];   // on unless the member chose otherwise (a week and 3 days before are opt-in)
const BELL_LEAD_SEC = 300;             // "next lesson" push: this long before the end of the current one

const NOTIFY_PREF_KINDS = ['promemoria', 'turno', 'annuncio', 'riepilogo'];   // what a member can switch off (the bell has its own switch)

/** A member's notification choices in a class, with defaults (everything on, all three reminders of a test). */
function notifyPrefs(string $settingsJson): array {
    $s = json_decode($settingsJson, true);
    $n = is_array($s) && is_array($s['notify'] ?? null) ? $s['notify'] : [];
    $slots = isset($n['slots']) && is_array($n['slots']) ? array_values(array_intersect(array_keys(REMINDER_SLOTS), $n['slots'])) : REMINDER_DEFAULT;
    return ['promemoria' => ($n['promemoria'] ?? true) !== false, 'slots' => $slots,
            'turno' => ($n['turno'] ?? true) !== false, 'annuncio' => ($n['annuncio'] ?? true) !== false, 'riepilogo' => ($n['riepilogo'] ?? true) !== false,
            'ripasso_on' => !empty($n['ripasso_on']), 'ripasso_hour' => max(0, min(23, (int)($n['ripasso_hour'] ?? 18)))];
}

/** Drops the members who switched this kind of notification (or this reminder slot) off. */
function notifyAllowed(PDO $db, array $userIds, int $classId, string $kind, ?string $slot): array {
    if (!in_array($kind, NOTIFY_PREF_KINDS, true) || !$userIds) return $userIds;
    $st = $db->prepare('SELECT user_id, settings FROM class_members WHERE class_id = :c');
    $st->execute([':c' => $classId]);
    $off = [];
    foreach ($st->fetchAll() as $m) {
        $p = notifyPrefs((string)$m['settings']);
        if (!$p[$kind] || ($kind === 'promemoria' && $slot !== null && !in_array($slot, $p['slots'], true))) $off[(int)$m['user_id']] = true;
    }
    return array_values(array_filter($userIds, fn($u) => !isset($off[(int)$u])));
}

/**
 * Saves a notification for each user and pushes it to their devices. Returns how many pushes were delivered.
 * The texts are Italian (class notes are used by Italian classes); with $en = [title, body] the members whose account
 * language (accounts.lang) is English get that text instead.
 */
function notifyUsers(PDO $db, array $userIds, ?int $classId, string $kind, string $title, string $body, string $url, bool $push = true, bool $save = true, ?string $slot = null, ?array $en = null): int {
    if ($en !== null && $userIds) {
        $in = implode(',', array_map('intval', $userIds));
        $enIds = array_map('intval', $db->query("SELECT id FROM accounts WHERE lang = 'en' AND id IN ($in)")->fetchAll(PDO::FETCH_COLUMN));
        $itIds = array_values(array_diff(array_map('intval', $userIds), $enIds));
        $n = 0;
        if ($itIds) $n += notifyUsers($db, $itIds, $classId, $kind, $title, $body, $url, $push, $save, $slot);
        if ($enIds) $n += notifyUsers($db, $enIds, $classId, $kind, (string)$en[0], (string)$en[1], $url, $push, $save, $slot);
        return $n;
    }
    $now = time();
    if ($classId !== null) $userIds = notifyAllowed($db, $userIds, $classId, $kind, $slot);
    if (!$userIds) return 0;
    if (!$save) $userIds = array_values(array_unique($userIds));
    $ins = $db->prepare('INSERT INTO notifications (user_id, class_id, kind, title, body, url, created_at) VALUES (:u, :c, :k, :t, :b, :url, :now)');
    $trim = $db->prepare('DELETE FROM notifications WHERE user_id = :u AND id <= (SELECT id FROM notifications WHERE user_id = :u ORDER BY id DESC LIMIT 1 OFFSET ' . NOTIFY_KEEP . ')');
    foreach ($save ? array_unique($userIds) : [] as $u) {
        $ins->execute([':u' => $u, ':c' => $classId, ':k' => $kind, ':t' => $title, ':b' => $body, ':url' => $url, ':now' => $now]);
        $trim->execute([':u' => $u]);
    }
    if (!$push || !$userIds) return 0;

    $ids = implode(',', array_map('intval', array_unique($userIds)));
    $subs = $db->query("SELECT * FROM push_subscriptions WHERE user_id IN ($ids)")->fetchAll();
    $delivered = 0;
    foreach ($subs as $sub) {
        try {
            $code = webpushSend($sub, ['title' => $title, 'body' => $body, 'url' => $url, 'tag' => $kind . ':' . ($classId ?? $url)]);
        } catch (Throwable $e) {
            $code = 0;     // our own side (VAPID key file, openssl, bad keys): neither "subscription gone" nor the subscriber's fault
            logSystemError('PUSH_SEND', get_class($e));
        }
        if ($code >= 200 && $code < 300) {
            $db->prepare('UPDATE push_subscriptions SET last_ok_at = :t, failures = 0 WHERE id = :id')->execute([':t' => $now, ':id' => $sub['id']]);
            $delivered++;
        } elseif ($code === 404 || $code === 410) {
            $db->prepare('DELETE FROM push_subscriptions WHERE id = :id')->execute([':id' => $sub['id']]);
        } elseif ($code >= 400 && $code < 500 && $code !== 429) {
            // only a refusal that is the subscription's own fault counts; a network error, a 5xx or "slow down" does not
            if ((int)$sub['failures'] + 1 >= NOTIFY_PUSH_MAX_FAILURES) $db->prepare('DELETE FROM push_subscriptions WHERE id = :id')->execute([':id' => $sub['id']]);
            else $db->prepare('UPDATE push_subscriptions SET failures = failures + 1 WHERE id = :id')->execute([':id' => $sub['id']]);
        }
    }
    return $delivered;
}

function classMemberIds(PDO $db, int $classId): array {
    $st = $db->prepare('SELECT user_id FROM class_members WHERE class_id = :c');
    $st->execute([':c' => $classId]);
    return array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
}

/**
 * Sends the reminders that are due for upcoming tests and oral exams. If the server was off and several slots are
 * due at once, only the latest one is sent (no burst of old reminders). Returns how many reminders went out.
 */
function remindersRun(PDO $db, int $now): int {
    $sent = 0;
    $classes = $db->query("SELECT * FROM school_classes WHERE status = 'active' AND is_demo = 0")->fetchAll();
    $mark = $db->prepare('INSERT OR IGNORE INTO class_event_reminders (event_id, slot, sent_at) VALUES (:e, :s, :t)');
    $done = $db->prepare('SELECT slot FROM class_event_reminders WHERE event_id = :e');
    foreach ($classes as $class) {
        $local = (new DateTimeImmutable('@' . $now))->setTimezone(classTimezone($class));
        $today = $local->format('Y-m-d');
        $time = $local->format('H:i');
        $st = $db->prepare("SELECT e.*, s.name AS subject FROM class_events e JOIN class_subjects s ON s.id = e.subject_id
                            WHERE e.class_id = :c AND e.kind IN ('verifica', 'interrogazione') AND e.event_date BETWEEN :f AND :t");
        $st->execute([':c' => $class['id'], ':f' => $today, ':t' => $local->modify('+7 days')->format('Y-m-d')]);
        foreach ($st->fetchAll() as $ev) {
            $done->execute([':e' => $ev['id']]);
            $already = array_flip($done->fetchAll(PDO::FETCH_COLUMN));
            $due = [];
            foreach (REMINDER_SLOTS as $slot => [$daysBefore, $from]) {
                $day = (new DateTimeImmutable($ev['event_date']))->modify("-$daysBefore days")->format('Y-m-d');
                if ($day === $today && $time >= $from && !isset($already[$slot])) $due[] = $slot;
            }
            if (!$due) continue;
            foreach ($due as $slot) $mark->execute([':e' => $ev['id'], ':s' => $slot, ':t' => $now]);
            [$title, $body] = reminderText($db, $ev, end($due));
            notifyUsers($db, classMemberIds($db, (int)$class['id']), (int)$class['id'], 'promemoria', $title, $body,
                '/pages/appunti.php?class=' . (int)$class['id'] . '&tab=study', true, true, end($due));
            $sent++;
        }
    }
    return $sent;
}

/**
 * "Next lesson" pushes: BELL_LEAD_SEC before the end of each lesson, to the members who turned them on, the subject
 * and room of the lesson that follows (none after the last one; hours of the same subject in a row are one lesson).
 * Push only, not kept in the bell list (they would bury the test reminders). Sent once per lesson, even if the worker
 * runs late; never more than BELL_LEAD_SEC early.
 */
function bellsRun(PDO $db, int $now): int {
    $sent = 0;
    $classes = $db->query("SELECT c.* FROM school_classes c WHERE c.status = 'active' AND c.is_demo = 0
                           AND EXISTS (SELECT 1 FROM class_members m WHERE m.class_id = c.id AND m.bell_notify = 1)")->fetchAll();
    $mark = $db->prepare('INSERT OR IGNORE INTO class_bell_sent (class_id, lesson_date, period, sent_at) VALUES (:c, :d, :p, :t)');
    foreach ($classes as $class) {
        $tz = classTimezone($class);
        $date = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->format('Y-m-d');
        $lessons = notesLessonsOn($db, $class, $date);
        for ($i = 0; $i < count($lessons) - 1; $i++) {
            $end = (new DateTimeImmutable("$date {$lessons[$i]['end']}", $tz))->getTimestamp();
            if ($now < $end - BELL_LEAD_SEC || $now >= $end) continue;
            $mark->execute([':c' => $class['id'], ':d' => $date, ':p' => $lessons[$i]['period_to'], ':t' => $now]);
            if ($mark->rowCount() === 0) continue;   // already sent
            $next = $lessons[$i + 1];
            $subject = notesSubjectOf($db, (int)$class['id'], $next['subject_id']);
            $users = $db->prepare('SELECT user_id FROM class_members WHERE class_id = :c AND bell_notify = 1');
            $users->execute([':c' => $class['id']]);
            $mins = max(1, (int)round(($end - $now) / 60));
            notifyUsers($db, array_map('intval', $users->fetchAll(PDO::FETCH_COLUMN)), (int)$class['id'], 'campanella',
                "Tra $mins minuti: " . ($subject['name'] ?? 'lezione'),
                ($next['room'] !== '' ? 'Aula ' . $next['room'] : 'Aula non indicata nell\'orario') . " · dalle {$next['start']} alle {$next['end']}",
                '/pages/appunti.php?class=' . (int)$class['id'], true, false, null,
                ["In $mins minutes: " . ($subject['name'] ?? 'lesson'),
                 ($next['room'] !== '' ? 'Room ' . $next['room'] : 'Room not listed in the timetable') . " · from {$next['start']} to {$next['end']}"]);
            $sent++;
        }
    }
    $db->prepare('DELETE FROM class_bell_sent WHERE sent_at < :t')->execute([':t' => $now - 7 * 86400]);
    return $sent;
}

/** The afternoon before an oral-exam turn (from 16:00), a reminder to who is on it. Returns how many turns were announced. */
function turnsRun(PDO $db, int $now): int {
    $sent = 0;
    $classes = $db->query("SELECT * FROM school_classes WHERE status = 'active' AND is_demo = 0")->fetchAll();
    foreach ($classes as $class) {
        $local = (new DateTimeImmutable('@' . $now))->setTimezone(classTimezone($class));
        if ($local->format('H:i') < '16:00') continue;
        $st = $db->prepare('SELECT t.*, s.name AS subject FROM class_turns t JOIN class_subjects s ON s.id = t.subject_id
                            WHERE t.class_id = :c AND t.turn_date = :d AND t.notified_at IS NULL');
        $st->execute([':c' => $class['id'], ':d' => $local->modify('+1 day')->format('Y-m-d')]);
        foreach ($st->fetchAll() as $t) {
            $claim = $db->prepare('UPDATE class_turns SET notified_at = :n WHERE id = :id AND notified_at IS NULL');
            $claim->execute([':n' => $now, ':id' => $t['id']]);
            if ($claim->rowCount() !== 1) continue;   // another run took it: announce once
            $users = array_values(array_intersect(array_map('intval', json_decode($t['user_ids'], true) ?: []), classMemberIds($db, (int)$class['id'])));
            if (!$users) continue;
            notifyUsers($db, $users, (int)$class['id'], 'turno', "Domani sei interrogato in {$t['subject']}",
                ($t['note'] !== '' ? $t['note'] . '. ' : '') . 'Apri le domande fatte in classe e il ripasso.',
                '/pages/appunti-archivio.php?class=' . (int)$class['id'] . '&subject=' . (int)$t['subject_id']);
            $sent++;
        }
    }
    return $sent;
}

function reminderText(PDO $db, array $ev, string $slot): array {
    $what = $ev['kind'] === 'interrogazione' ? 'Interrogazione' : 'Verifica';
    $when = ['d7' => 'tra una settimana', 'd3' => 'tra 3 giorni', 'd2' => 'tra 2 giorni', 'd1' => 'domani', 'sera' => 'domani: ultimo ripasso'][$slot];
    $date = (new DateTimeImmutable($ev['event_date']))->format('d/m');
    $st = $db->prepare("SELECT kind FROM class_docs WHERE event_id = :e AND status = 'ok'");
    $st->execute([':e' => $ev['id']]);
    $names = ['completo' => 'dispensa', 'riassunto' => 'riassunto', 'scheda' => 'scheda', 'preparazione' => 'preparazione', 'quiz' => 'quiz'];
    $docs = array_values(array_intersect_key($names, array_flip($st->fetchAll(PDO::FETCH_COLUMN))));
    $body = $date . ($ev['title'] !== '' ? ' · ' . $ev['title'] : '')
          . ($ev['topics'] !== '' ? '. Argomenti: ' . textCut($ev['topics'], 120) : '')
          . ($docs ? '. Pronti: ' . implode(', ', $docs) . '.' : '.')
          . ($slot === 'sera' && in_array('quiz', $docs, true) ? ' Fai il quiz prima di dormire!' : '');
    return ["$what di {$ev['subject']} $when", $body];
}


/**
 * Writes one key of a JSON "settings" column and leaves the rest as it is now (somebody may have saved while the worker ran).
 * False when the key already had that value: another run got there first.
 */
function settingsMark(PDO $db, string $table, string $where, array $params, string $key, string $value): bool {
    $cur = "CASE WHEN json_valid(settings) AND json_type(settings) = 'object' THEN settings ELSE '{}' END";
    $st = $db->prepare("UPDATE $table SET settings = json_set($cur, :key, :val) WHERE $where AND COALESCE(json_extract($cur, :key), '') != :val");
    $st->execute($params + [':key' => '$.' . $key, ':val' => $value]);
    return $st->rowCount() === 1;
}

/**
 * The weekly digest: on the chosen weekday and hour, one notification per member with what is coming in the next 7 days (tests,
 * homework, days without lessons and, for who is on them, the oral-exam turns). Sent once a week per class, even if the worker
 * runs late (it is sent at any time of that day after the hour). Returns how many classes got one.
 */
function digestRun(PDO $db, int $now): int {
    $sent = 0;
    $classes = $db->query("SELECT * FROM school_classes WHERE status = 'active' AND is_demo = 0")->fetchAll();
    foreach ($classes as $class) {
        $set = digestSettings($class);
        if (!$set['on']) continue;
        $local = (new DateTimeImmutable('@' . $now))->setTimezone(classTimezone($class));
        if ((int)$local->format('w') !== $set['day'] || (int)$local->format('G') < $set['hour']) continue;
        $key = $local->format('Y-m-d');
        $cfg = json_decode((string)($class['settings'] ?? '{}'), true);
        if (!is_array($cfg)) $cfg = [];
        if (($cfg['digest_last'] ?? '') === $key) continue;
        // mark first: a crash must not turn into a notification every minute
        if (!settingsMark($db, 'school_classes', 'id = :id', [':id' => $class['id']], 'digest_last', $key)) continue;

        $from = $local->modify('+1 day')->format('Y-m-d');
        $to = $local->modify('+7 days')->format('Y-m-d');
        $cid = (int)$class['id'];
        $names = array_column(classSubjects($db, $cid), 'name', 'id');
        $day = fn(string $d) => (new DateTimeImmutable($d))->format('d/m');
        $q = $db->prepare("SELECT subject_id, kind, event_date FROM class_events WHERE class_id = :c AND kind IN ('verifica', 'interrogazione') AND event_date BETWEEN :f AND :t ORDER BY event_date");
        $q->execute([':c' => $cid, ':f' => $from, ':t' => $to]);
        $tests = array_map(fn($e) => ($e['kind'] === 'interrogazione' ? 'Interrogazione ' : 'Verifica ') . ($names[$e['subject_id']] ?? '?') . ' il ' . $day($e['event_date']), $q->fetchAll());
        $q = $db->prepare('SELECT subject_id, due_date FROM class_homework WHERE class_id = :c AND due_date BETWEEN :f AND :t ORDER BY due_date');
        $q->execute([':c' => $cid, ':f' => $from, ':t' => $to]);
        $homework = array_map(fn($h) => ($names[$h['subject_id']] ?? '?') . ' per il ' . $day($h['due_date']), $q->fetchAll());
        $q = $db->prepare('SELECT date_from, date_to, reason FROM class_days_off WHERE class_id = :c AND period IS NULL AND date_to >= :f AND date_from <= :t ORDER BY date_from');
        $q->execute([':c' => $cid, ':f' => $from, ':t' => $to]);
        $off = array_map(fn($o) => ($o['reason'] !== '' ? $o['reason'] : 'Niente lezione') . ' ' . $day($o['date_from']) . ($o['date_to'] !== $o['date_from'] ? '-' . $day($o['date_to']) : ''), $q->fetchAll());
        $q = $db->prepare('SELECT subject_id, turn_date, user_ids FROM class_turns WHERE class_id = :c AND turn_date BETWEEN :f AND :t ORDER BY turn_date');
        $q->execute([':c' => $cid, ':f' => $from, ':t' => $to]);
        $turns = $q->fetchAll();
        if (!$tests && !$homework && !$off && !$turns) continue;   // nothing to say: no empty digest

        $parts = [];
        if ($tests) $parts[] = implode(', ', array_slice($tests, 0, 3)) . (count($tests) > 3 ? ' e altre ' . (count($tests) - 3) : '');
        if ($homework) $parts[] = 'Compiti: ' . implode(', ', array_slice($homework, 0, 3)) . (count($homework) > 3 ? ' e altri ' . (count($homework) - 3) : '');
        if ($off) $parts[] = implode(', ', array_slice($off, 0, 2));
        $title = 'La settimana in arrivo: ' . implode(', ', array_filter([
            $tests ? count($tests) . (count($tests) === 1 ? ' verifica' : ' verifiche') : null, $homework ? count($homework) . (count($homework) === 1 ? ' compito' : ' compiti') : null]) ?: 'cosa c\'è');
        $url = '/pages/appunti.php?class=' . $cid . '&tab=board';
        $members = classMemberIds($db, $cid);
        $mine = [];
        foreach ($turns as $t) foreach (json_decode($t['user_ids'], true) ?: [] as $u) $mine[(int)$u][] = 'Sei interrogato in ' . ($names[$t['subject_id']] ?? '?') . ' il ' . $day($t['turn_date']);
        $plain = array_values(array_filter($members, fn($u) => !isset($mine[$u])));
        if ($plain) notifyUsers($db, $plain, $cid, 'riepilogo', $title, implode('. ', $parts), $url);
        foreach ($mine as $u => $lines) if (in_array($u, $members, true)) notifyUsers($db, [$u], $cid, 'riepilogo', $title, implode('. ', array_merge($lines, $parts)), $url);
        $sent++;
    }
    return $sent;
}


/**
 * The daily review reminder: for the members who asked for it (off by default), at their hour, if some questions of the review are due.
 * Once a day per member. Returns how many reminders went out.
 */
function reviewRemindRun(PDO $db, int $now): int {
    $sent = 0;
    $classes = $db->query("SELECT * FROM school_classes WHERE status = 'active' AND is_demo = 0")->fetchAll();
    foreach ($classes as $class) {
        $cid = (int)$class['id'];
        $local = (new DateTimeImmutable('@' . $now))->setTimezone(classTimezone($class));
        $today = $local->format('Y-m-d');
        $st = $db->prepare('SELECT user_id, settings FROM class_members WHERE class_id = :c');
        $st->execute([':c' => $cid]);
        foreach ($st->fetchAll() as $m) {
            $raw = json_decode((string)$m['settings'], true);
            if (!is_array($raw)) continue;
            $p = notifyPrefs((string)$m['settings']);
            if (!$p['ripasso_on'] || (int)$local->format('G') < $p['ripasso_hour'] || ($raw['ripasso_last'] ?? '') === $today) continue;
            if (!settingsMark($db, 'class_members', 'class_id = :c AND user_id = :u', [':c' => $cid, ':u' => $m['user_id']], 'ripasso_last', $today)) continue;
            $n = $db->prepare('SELECT COUNT(*) FROM review_cards WHERE user_id = :u AND class_id = :c AND due_date <= :d');
            $n->execute([':u' => $m['user_id'], ':c' => $cid, ':d' => $today]);
            $due = (int)$n->fetchColumn();
            $cards = flashDueCount($db, $cid, (int)$m['user_id'], $today);
            if ($due === 0 && $cards === 0) continue;
            if ($due === 0) notifyUsers($db, [(int)$m['user_id']], $cid, 'ripasso', "Il ripasso di oggi: $cards flashcard", 'Quelle che non sai tornano domani, le altre più avanti.', '/pages/appunti-flashcard.php?class=' . $cid, true, true, null,
                ["Today's review: $cards " . ($cards === 1 ? 'flashcard' : 'flashcards'), 'The ones you do not know come back tomorrow, the others later.']);
            else notifyUsers($db, [(int)$m['user_id']], $cid, 'ripasso', "Il ripasso di oggi: $due " . ($due === 1 ? 'domanda' : 'domande'), 'Poche domande ogni giorno: le sbagliate tornano finché non le sai.', '/pages/appunti.php?class=' . $cid . '&tab=study', true, true, null,
                ["Today's review: $due " . ($due === 1 ? 'question' : 'questions'), 'A few questions a day: the ones you get wrong come back until you know them.']);
            $sent++;
        }
    }
    return $sent;
}

/** One notification to the admins for all the rows of $table (status, told, created_at) written since the last one, at most one an hour. $it, $en: [one new, several new, where from]. */
function tellAdminsNew(PDO $db, string $table, string $url, array $it, array $en): int {
    $w = $db->query("SELECT COUNT(*) AS n, MIN(created_at) AS since, MAX(id) AS last FROM $table WHERE status = 'new' AND told = 0")->fetch();
    $n = (int)$w['n'];
    if ($n === 0 || (int)$w['since'] > time() - 3600) return 0;
    $db->prepare("UPDATE $table SET told = 1 WHERE status = 'new' AND told = 0 AND id <= :l")->execute([':l' => $w['last']]);
    $admins = array_map('intval', $db->query('SELECT id FROM accounts WHERE is_admin = 1')->fetchAll(PDO::FETCH_COLUMN));
    notifyUsers($db, $admins, null, 'idea', $n === 1 ? $it[0] : "$n $it[1]", $it[2], $url, true, true, null, [$n === 1 ? $en[0] : "$n $en[1]", $en[2]]);
    return $n;
}

/** The cards people wrote in "Cards Without Shame". */
function vergognaTellAdmins(PDO $db): int {
    return tellAdminsNew($db, 'vergogna_cards', '/pages/idee.php#carte', ['Una carta nuova da valutare', 'carte nuove da valutare', 'Carte senza vergogna'], ['A new card to review', 'new cards to review', 'Cards Without Shame']);
}

/** The questions people proposed for "Awkward questions". */
function questionsTellAdmins(PDO $db): int {
    return tellAdminsNew($db, 'question_ideas', '/pages/idee.php#domande', ['Una domanda nuova da valutare', 'domande nuove da valutare', 'Domande scomode'], ['A new question to review', 'new questions to review', 'Awkward questions']);
}
