<?php
// public/api/retention.php — storage limitation (GDPR art. 5): personal data is not kept for ever.
// maybeRunRetention() is called by every page (head.php) but only does anything once a day (a stamp file in data/), after the
// page has been sent. It can also be run by hand: `php public/api/retention.php`.
// Periods (days) can be changed in .env; the privacy page prints these same numbers, so the text always matches the code.
//   RETENTION_VISITS_DAYS  visit log lines and the visitor counter         90
//   RETENTION_BOTS_DAYS    bot log lines (IP addresses)                    30
//   RETENTION_IP_DAYS      IP address stored with chat / guestbook         90   (the message stays, the address goes)
//   RETENTION_CHAT_DAYS    public chat messages and guestbook entries      365
//   RETENTION_DM_DAYS      private messages and messages of the groups     365
//   RETENTION_NOTIF_DAYS   notifications                                   180
//   RETENTION_SESSIONS_DAYS phones with the app that asked nothing for this long 90   (sign-ins: SESSION_DAYS, like their cookie)
//   RETENTION_SHARE_DAYS   temporary links, after they expired             30
//   RETENTION_DUNGEON_DAYS moves of the Dungeon's Daily challenge             7    (the result stays, the replay goes)
//   RETENTION_EXAMS_DAYS   practice tests of the class notes, with answers  365
//   RETENTION_MAILQ_DAYS   outgoing mail queue: copies already sent/failed 90   (and data/mail.log is cut at 5 MB)
//   RETENTION_ROULETTE_DAYS single spins of the roulette                   30   (the chips stay)
//   RETENTION_MATCHES_DAYS matches by turns, after they ended              30   (challenges nobody answered: 14)
//   RETENTION_CONOSCI_DAYS quizzes of "How well do you know me?", with who played them 30   (from the day they were made)
//   RETENTION_SPESE_DAYS   groups of "Split the costs", after the last change      180
//   RETENTION_QUANDO_DAYS  "When do we meet?", after the last day proposed         30
//   RETENTION_PRONOSTICI_DAYS predictions, after the last change or the closing    180
require_once __DIR__ . '/helpers.php';

function retentionDays(string $key): int {
    static $defaults = ['VISITS' => 90, 'BOTS' => 30, 'IP' => 90, 'CHAT' => 365, 'DM' => 365, 'NOTIF' => 180, 'SHARE' => 30, 'ADMINLOG' => 365, 'SESSIONS' => 90, 'MAILQ' => 90, 'ROULETTE' => 30, 'DUNGEON' => 7, 'EXAMS' => 365, 'MATCHES' => 30, 'CONOSCI' => 30, 'SPESE' => 180, 'QUANDO' => 30, 'PRONOSTICI' => 180];
    $n = (int)envValue('RETENTION_' . $key . '_DAYS', (string)$defaults[$key]);
    return $n >= 1 ? $n : $defaults[$key];
}

/** Keeps only the lines whose first 10 characters (a date) are not older than $cutoff (Y-m-d). */
function retentionTrimLog(string $file, string $cutoff): int {
    if (!is_file($file)) return 0;
    $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    $keep = array_values(array_filter($lines, fn($l) => substr($l, 0, 10) >= $cutoff));
    $removed = count($lines) - count($keep);
    if ($removed > 0) file_put_contents($file, $keep ? implode("\n", $keep) . "\n" : '', LOCK_EX);
    return $removed;
}

function runRetention(PDO $db): array {
    $now = time();
    $day = fn(int $days) => $now - $days * 86400;
    $date = fn(int $days) => date('Y-m-d H:i:s', $now - $days * 86400);
    $dataDir = dirname(__DIR__, 2) . '/data';
    $done = [];
    $run = function (string $name, string $sql, array $p = []) use ($db, &$done) { $s = $db->prepare($sql); $s->execute($p); $done[$name] = $s->rowCount(); };

    $run('visitors', 'DELETE FROM visitors WHERE last_seen < :t', [':t' => $day(retentionDays('VISITS'))]);
    $run('chat_ip', "UPDATE transmissions SET sender_ip = '' WHERE sender_ip != '' AND created_at < :d", [':d' => $date(retentionDays('IP'))]);
    $run('guestbook_ip', "UPDATE guestbook SET sender_ip = '' WHERE sender_ip != '' AND created_at < :d", [':d' => $date(retentionDays('IP'))]);
    $run('guest_bans', 'DELETE FROM guest_bans WHERE until < :t', [':t' => $now]);
    $run('chat', 'DELETE FROM transmissions WHERE created_at < :d', [':d' => $date(retentionDays('CHAT'))]);
    $run('guestbook', 'DELETE FROM guestbook WHERE created_at < :d', [':d' => $date(retentionDays('CHAT'))]);
    $run('admin_log', 'DELETE FROM admin_log WHERE created_at < :t', [':t' => $day(retentionDays('ADMINLOG'))]);
    $run('sessions', 'DELETE FROM account_sessions WHERE last_seen < :t', [':t' => $day(SESSION_DAYS)]);
    $run('idea_votes', 'DELETE FROM news_idea_votes WHERE idea_id NOT IN (SELECT id FROM news_ideas)', []);
    require_once __DIR__ . '/news_lib.php';
    $old = $db->prepare('SELECT id FROM news_ideas WHERE created_at < :t');
    $old->execute([':t' => $day(retentionDays('CHAT'))]);
    foreach ($old->fetchAll(PDO::FETCH_COLUMN) as $id) newsDelete($db, "idea-$id");   // the copy on the public board too
    $run('news_ideas', 'DELETE FROM news_ideas WHERE created_at < :t', [':t' => $day(retentionDays('CHAT'))]);
    $run('vergogna_cards', "DELETE FROM vergogna_cards WHERE status != 'ok' AND created_at < :t", [':t' => $day(retentionDays('CHAT'))]);
    $run('question_ideas', "DELETE FROM question_ideas WHERE status != 'ok' AND created_at < :t", [':t' => $day(retentionDays('CHAT'))]);
    $run('spia_local', 'DELETE FROM spia_local WHERE updated_at < :t', [':t' => $now - 1800]);
    $run('dm', 'DELETE FROM dm_messages WHERE created_at < :d', [':d' => $date(retentionDays('DM'))]);
    $run('group_messages', 'DELETE FROM chat_group_messages WHERE created_at < :d', [':d' => $date(retentionDays('DM'))]);
    $run('notifications', 'DELETE FROM notifications WHERE created_at < :t', [':t' => $day(retentionDays('NOTIF'))]);
    $run('admin_alerts', 'DELETE FROM admin_alerts WHERE at < :t', [':t' => $day(90)]);   // like the visits: they may hold an address
    $run('app_devices', 'DELETE FROM app_devices WHERE last_seen < :t', [':t' => $day(retentionDays('SESSIONS'))]);
    $run('turn_matches', "DELETE FROM turn_matches WHERE (status = 'ended' AND moved_at < :t) OR (status = 'wait' AND created_at < :w)", [':t' => $day(retentionDays('MATCHES')), ':w' => $day(14)]);
    $run('match_notices', "DELETE FROM notifications WHERE kind = 'partita' AND url != '/pages/partite.php' AND url NOT IN (SELECT '/pages/partita.php?id=' || id FROM turn_matches UNION SELECT '/pages/partite.php#sfida-' || id FROM turn_matches)");   // they name the opponent and open nothing any more
    $run('conosci', 'DELETE FROM conosci_quizzes WHERE created_at <= :t', [':t' => $day(retentionDays('CONOSCI'))]);
    $run('conosci_plays', 'DELETE FROM conosci_plays WHERE quiz_id NOT IN (SELECT id FROM conosci_quizzes)');
    $run('spese', 'DELETE FROM spese_groups WHERE changed_at <= :t', [':t' => $day(retentionDays('SPESE'))]);
    $run('spese_items', 'DELETE FROM spese_items WHERE group_id NOT IN (SELECT id FROM spese_groups)');
    $run('quando', 'DELETE FROM quando_polls WHERE last_day < :d', [':d' => date('Y-m-d', $day(retentionDays('QUANDO')))]);
    $run('quando_people', 'DELETE FROM quando_people WHERE poll_id NOT IN (SELECT id FROM quando_polls)');
    $run('pronostici', 'DELETE FROM pronostici_games WHERE changed_at <= :t AND (closes_at IS NULL OR closes_at <= :c)', [':t' => $day(retentionDays('PRONOSTICI')), ':c' => $day(retentionDays('PRONOSTICI'))]);   // plain columns: an expression compared with a bound text is always smaller
    $run('pronostici_people', 'DELETE FROM pronostici_people WHERE game_id NOT IN (SELECT id FROM pronostici_games)');
    $run('exam_sims', 'DELETE FROM exam_sims WHERE started_at < :t', [':t' => $day(retentionDays('EXAMS'))]);
    $run('share_links', 'DELETE FROM share_links WHERE expires_at < :t', [':t' => $day(retentionDays('SHARE'))]);
    // a row still pointing at attachments keeps them (their files are cleaned with the message they belong to)
    $run('mail_queue', "DELETE FROM mail_queue WHERE status IN ('sent', 'failed') AND created_at < :t AND id NOT IN (SELECT queue_id FROM mail_files WHERE queue_id IS NOT NULL)", [':t' => $day(retentionDays('MAILQ'))]);
    $run('roulette_spins', 'DELETE FROM roulette_spins WHERE created_at < :t', [':t' => $day(retentionDays('ROULETTE'))]);
    $dungeon = date('Y-m-d', $day(retentionDays('DUNGEON')));
    $run('dungeon_unfinished', "DELETE FROM dungeon_runs WHERE status IN ('playing', 'pending') AND day < :d", [':d' => $dungeon]);
    $run('dungeon_moves', 'UPDATE dungeon_runs SET moves = NULL WHERE moves IS NOT NULL AND day < :d', [':d' => $dungeon]);
    $run('dungeon_days', 'DELETE FROM dungeon_days WHERE day < :d', [':d' => $dungeon]);
    require_once __DIR__ . '/spia_lib.php';
    require_once __DIR__ . '/nascondino_lib.php';
    $done['hide_and_seek'] = nascondinoWipe($db);   // the worker does it every few minutes: this is for a site without the worker
    spiaPruneRooms($db);   // a new room does it too: this is for the days when nobody opens one
    $run('bot_stats', 'DELETE FROM bot_stats WHERE day < :d', [':d' => date('Y-m-d', $day(400))]);

    $visitsCutoff = date('Y-m-d', $day(retentionDays('VISITS')));
    $done['visits_log'] = retentionTrimLog("$dataDir/visits.log", $visitsCutoff) + retentionTrimLog("$dataDir/visits.log.1", $visitsCutoff);
    $botsCutoff = date('Y-m-d', $day(retentionDays('BOTS')));
    $done['bots_log'] = retentionTrimLog("$dataDir/bots.log", $botsCutoff) + retentionTrimLog("$dataDir/bots.log.1", $botsCutoff);
    $done['map_tiles'] = 0;   // pictures of places nobody has asked for in two weeks (each phone keeps its own copy for a week)
    foreach (glob("$dataDir/tmp/tiles/*/*/*") ?: [] as $f) if (filemtime($f) < $day(14)) $done['map_tiles'] += (int)@unlink($f);
    $mailLog = "$dataDir/mail.log";   // MAIL_DRIVER=log only: keep one older copy
    if (is_file($mailLog) && filesize($mailLog) > 5 * 1048576) { @rename($mailLog, "$mailLog.1"); $done['mail_log'] = 1; }
    // daily upkeep after the clean-up: fresh query-planner statistics and a compact full-text index (both cheap; never fatal)
    try { $db->exec('PRAGMA optimize'); } catch (Throwable $e) { /* busy: tomorrow */ }
    try { $db->exec("INSERT INTO notes_fts(notes_fts) VALUES('optimize')"); } catch (Throwable $e) { /* no FTS table */ }
    return $done;
}

/** At most once a day, after the response has gone out. Never breaks a page. */
function maybeRunRetention(): void {
    if (PHP_SAPI === 'cli') return;
    $stamp = dirname(__DIR__, 2) . '/data/retention.stamp';
    $last = @filemtime($stamp);
    if ($last !== false && time() - $last < 86400) return;
    if (!is_dir(dirname($stamp))) return;
    @touch($stamp);   // claim the day first, so a burst of requests does not start it many times
    register_shutdown_function(function () {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        try {
            require_once __DIR__ . '/database.php';
            runRetention(getDbConnection());
        } catch (Throwable $e) {
            require_once __DIR__ . '/debug_logger.php';
            logSystemError('RETENTION', $e->getMessage());
        }
        // the country database for the statistics map: refreshed monthly by itself (GEOIP_AUTO=false switches it off)
        if (strtolower((string)envValue('GEOIP_AUTO', 'true')) !== 'false') {
            require_once __DIR__ . '/geoip.php';
            geoipRefreshIfDue();
        }
    });
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    require_once __DIR__ . '/database.php';
    echo json_encode(runRetention(getDbConnection()), JSON_PRETTY_PRINT), "\n";
}
