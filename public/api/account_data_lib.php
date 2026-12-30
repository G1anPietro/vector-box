<?php
// public/api/account_data_lib.php — the owner's rights over their own data (GDPR art. 15 access, 17 erasure, 20 portability):
// accountExport() gathers everything the site keeps about one account; accountErase() removes it.
//
// Erasure rules (kept in step with the privacy page):
//  - chat (with its polls), votes, reactions, guestbook and private messages written or received by the account are deleted (both sides of a conversation), with the encryption keys;
//  - the account leaves its groups: its messages, votes and reactions there are deleted, a group it owned passes to whoever has been there longest (chatGroupLeave), an empty one is deleted;
//  - progress, bookmarks, highlights and notes, book labels, reading log, notifications, push subscriptions, quizzes, scores, room matches, achievements, share links and class membership are deleted;
//  - class material the person made (notes, files, calendar entries, documents): deleted when $deleteMaterials, otherwise it
//    stays in the class with no author (author_id 0, which the pages show as nobody);
//  - the library keeps the books (shared content) without the uploader's name;
//  - a donation stays for accounting (a legal duty) but loses the link to the account and the name;
//  - an admin, or the manager of a class, cannot be erased here: the class must be handed over or closed first.
// Not reachable from the account (no link to it): the visit counter (hash of IP + browser), rate-limit buckets, server logs;
// they expire by themselves (see retention.php).
require_once __DIR__ . '/chat_lib.php';
require_once __DIR__ . '/appunti_lib.php';
require_once __DIR__ . '/news_lib.php';

const ACCOUNT_ERASED_AUTHOR = 0;

/** Why this account cannot be erased right now, or null. */
function accountEraseBlocker(PDO $db, int $userId): ?string {
    $st = $db->prepare('SELECT is_admin FROM accounts WHERE id = :i');
    $st->execute([':i' => $userId]);
    $row = $st->fetch();
    if (!$row) return tt('Account not found.', 'Account non trovato.');
    if (!empty($row['is_admin'])) return tt('An administrator account cannot be deleted from here.', 'Un account amministratore non si può eliminare da qui.');
    $st = $db->prepare("SELECT name FROM school_classes WHERE manager_id = :i AND status IN ('active', 'pending') AND is_demo = 0 LIMIT 3");
    $st->execute([':i' => $userId]);
    $names = $st->fetchAll(PDO::FETCH_COLUMN);
    $names = implode(', ', $names);
    if ($names !== '') return tt("You manage a class ($names): hand it over to someone else or ask the admin to close it before deleting the account.",
        "Gestisci una classe ($names): prima di eliminare l'account passala a qualcun altro o chiedi all'amministratore di chiuderla.");
    return null;
}

/** Everything the site keeps about the account, as plain arrays (no password hash, no push keys). */
function accountExport(PDO $db, int $userId): array {
    $one = function (string $sql, array $p = []) use ($db) { $st = $db->prepare($sql); $st->execute($p); return $st->fetch() ?: null; };
    $all = function (string $sql, array $p = []) use ($db) { $st = $db->prepare($sql); $st->execute($p); return $st->fetchAll(); };
    $acc = $one('SELECT id, username, theme, is_admin, can_read_books, can_upload_books, is_banned, banned_until, created_at, bio, can_view_resume, ads_free, can_use_mail, can_use_hunter, lang, app_silent, email, email_verified, email_optin, email_optin_at, profile_vis, profile_books
                 FROM accounts WHERE id = :i', [':i' => $userId]);
    if (!$acc) return [];
    $u = [':i' => $userId];
    $name = [':i' => $userId, ':n' => $acc['username']];
    return [
        'exported_at' => date('c'),
        'note' => 'Everything vector-box keeps about this account. The password is stored only as a one-way hash and is not included.',
        'account' => $acc,
        'chat_messages' => $all('SELECT id, room_id, message, sender_ip, created_at FROM transmissions WHERE (user_id = :i OR username = :n) AND (is_deleted = 0 OR is_deleted IS NULL)', $name),
        'chat_polls' => $all('SELECT p.message_id, t.message AS question, p.options FROM chat_polls p JOIN transmissions t ON t.id = p.message_id WHERE t.user_id = :i', $u),
        'chat_poll_votes' => $all("SELECT v.message_id, json_extract(p.options, '$[' || v.choice || ']') AS choice FROM chat_poll_votes v JOIN chat_polls p ON p.message_id = v.message_id WHERE v.user_id = :i", $u),
        'chat_reactions' => $all('SELECT message_id, emoji FROM chat_reactions WHERE user_id = :i', $u),
        'mailbox' => $all('SELECT folder, from_addr, to_addr, subject, body, is_read, is_starred, created_at FROM mail_inbox WHERE account_id = :i', [':i' => $userId]),
        'mail_attachments' => $all('SELECT message_id, name, mime, size, created_at FROM mail_files WHERE account_id = :i', [':i' => $userId]),   // names only, not the bytes
        'mail_contacts' => $all('SELECT address_id, email, uses, last_used FROM mail_contacts WHERE account_id = :i', [':i' => $userId]),
        'mail_addresses' => $all('SELECT local_part, created_at FROM mail_addresses WHERE account_id = :i', [':i' => $userId]),
        'idea_votes' => $all('SELECT idea_id FROM news_idea_votes WHERE user_id = :i', [':i' => $userId]),
        'admin_actions_on_this_account' => $all('SELECT script, action, detail, created_at FROM admin_log WHERE target_user_id = :i OR (target_user_id IS NULL AND target_name = :n)', $name),
        'news_ideas' => $all('SELECT id, text, status, reply, created_at FROM news_ideas WHERE user_id = :i', [':i' => $userId]),
        'guestbook' => $all('SELECT id, message, sender_ip, created_at FROM guestbook WHERE user_id = :i OR username = :n', $name),
        'private_messages' => $all('SELECT m.id, s.username AS "from", r.username AS "to", m.body, m.from_key IS NOT NULL AS encrypted, m.created_at, m.read_at, m.deleted_at FROM dm_messages m
                                    LEFT JOIN accounts s ON s.id = m.sender_id LEFT JOIN accounts r ON r.id = m.recipient_id
                                    WHERE m.sender_id = :i OR m.recipient_id = :i ORDER BY m.id', $u),
        'message_keys' => $all('SELECT id, public_key, wrapped AS private_key_wrapped_with_your_phrase, active, created_at FROM dm_keys WHERE user_id = :i', $u),   // what is encrypted stays encrypted: the server cannot open it
        'blocked_users' => $all('SELECT a.username, b.created_at FROM dm_blocks b LEFT JOIN accounts a ON a.id = b.blocked_id WHERE b.blocker_id = :i', $u),
        // groups: what this person wrote, voted and is in; the words of the others are theirs (a vote is the number of the choice, from 1)
        'chat_groups' => $all('SELECT g.name, g.owner_id = :i AS owner, m.joined_at FROM chat_group_members m JOIN chat_groups g ON g.id = m.group_id WHERE m.user_id = :i', $u),
        'chat_group_messages' => $all('SELECT m.id, m.group_id, m.body, p.options AS poll, m.created_at FROM chat_group_messages m LEFT JOIN chat_group_polls p ON p.message_id = m.id WHERE m.user_id = :i AND m.deleted_at IS NULL ORDER BY m.id', $u),
        'chat_group_poll_votes' => $all('SELECT message_id, choice + 1 AS choice FROM chat_group_poll_votes WHERE user_id = :i', $u),
        'desktop_files' => $all('SELECT data, updated_at FROM desktop_files WHERE user_id = :i', $u),
        'chat_group_reactions' => $all('SELECT message_id, emoji FROM chat_group_reactions WHERE user_id = :i', $u),
        'poker_stats' => $all('SELECT hands_played, hands_won, chips_won, biggest_pot, updated_at FROM poker_stats WHERE user_id = :i', $u),
        'roulette' => $all('SELECT chips, refill_day, full_hits FROM roulette_accounts WHERE user_id = :i', $u),
        'roulette_spins' => $all('SELECT bets, number, staked, paid, created_at FROM roulette_spins WHERE user_id = :i ORDER BY id', $u),
        'reading_progress' => $all('SELECT b.title, p.cfi_or_page, p.percentage, p.updated_at FROM reading_progress p LEFT JOIN books b ON b.id = p.book_id WHERE p.user_id = :i', $u),
        'game_records' => $all('SELECT game, variant, best, updated_at FROM personal_records WHERE user_id = :i ORDER BY game, variant', $u),
        'book_highlights_and_notes' => $all('SELECT b.title, h.kind, h.text, h.note, h.color, h.location, h.created_at FROM book_highlights h LEFT JOIN books b ON b.id = h.book_id WHERE h.user_id = :i', $u),
        'book_labels' => $all('SELECT b.title, t.tag FROM book_tags t LEFT JOIN books b ON b.id = t.book_id WHERE t.user_id = :i', $u),
        'reading_log' => $all('SELECT day, seconds, pages FROM reading_log WHERE user_id = :i ORDER BY day', $u),
        'bookmarks' => $all('SELECT b.title, k.location, k.label, k.percentage, k.created_at FROM bookmarks k LEFT JOIN books b ON b.id = k.book_id WHERE k.user_id = :i', $u),
        'classes' => $all('SELECT c.name, c.school, m.joined_at, m.display_name, m.perms, m.settings FROM class_members m JOIN school_classes c ON c.id = m.class_id WHERE m.user_id = :i', $u),
        'class_notes' => $all('SELECT i.id, c.name AS class, i.kind, i.lesson_date, i.title, i.body, i.created_at FROM class_items i JOIN school_classes c ON c.id = i.class_id WHERE i.author_id = :i', $u),
        'class_files' => $all('SELECT f.original_name, f.mime, f.size, f.created_at FROM class_item_files f JOIN class_items i ON i.id = f.item_id WHERE i.author_id = :i', $u),
        'class_calendar' => $all('SELECT kind, event_date, title, topics FROM class_events WHERE author_id = :i', $u),
        'class_homework' => $all('SELECT due_date, body FROM class_homework WHERE author_id = :i', $u),
        'class_days_off' => $all('SELECT date_from, date_to, period, reason, created_at FROM class_days_off WHERE author_id = :i', $u),
        'class_topics' => $all('SELECT name, start_date, end_date, created_at FROM class_topics WHERE author_id = :i', $u),
        'class_board' => $all('SELECT kind, title, body, status, created_at FROM class_board WHERE author_id = :i OR user_id = :i', $u),
        'class_documents' => $all('SELECT kind, lesson_date, title, content, created_at FROM class_docs WHERE author_id = :i', $u),
        'class_turns' => $all("SELECT turn_date, note, created_at FROM class_turns WHERE author_id = :i OR EXISTS (SELECT 1 FROM json_each(user_ids) WHERE value = CAST(:i AS INTEGER))", $u),
        'class_activity' => $all('SELECT class_id, action, detail, created_at FROM class_log WHERE user_id = :i', $u),
        'notifications' => $all('SELECT kind, title, body, url, created_at, read_at FROM notifications WHERE user_id = :i', $u),
        'push_subscriptions' => $all('SELECT created_at, last_ok_at FROM push_subscriptions WHERE user_id = :i', $u),
        'quiz_answers' => $all('SELECT doc_id, q_index, choice, correct, points, answered_at FROM quiz_answers WHERE user_id = :i', $u),
        'quizzes_opened' => $all('SELECT doc_id, seen_at FROM quiz_seen WHERE user_id = :i', $u),
        'own_quizzes' => array_map(function ($z) {   // a question not answered yet goes out without its answer
            $done = json_decode($z['answered'], true) ?: [];
            $items = json_decode($z['items'], true) ?: [];
            foreach ($items as $k => $q) if (!isset($done[$k])) unset($items[$k]['answer'], $items[$k]['explanation']);
            return ['items' => json_encode($items, JSON_UNESCAPED_UNICODE)] + $z;
        }, $all('SELECT items, answered, created_at FROM custom_quizzes WHERE user_id = :i', $u)),
        // a test still running goes out without its questions: they hold the right answers
        'practice_tests' => $all("SELECT minutes, started_at, submitted_at, state, grade, answers, result, CASE WHEN state = 'open' THEN NULL ELSE items END AS items FROM exam_sims WHERE user_id = :i", $u),
        'page_reading_progress' => $all('SELECT ref, idx, updated_at FROM read_progress WHERE user_id = :i', $u),
        'review_cards' => $all('SELECT doc_id, q_index, box, due_date, question FROM review_cards WHERE user_id = :i', $u),
        'scores' => $all('SELECT kind, points, ref, created_at FROM score_events WHERE user_id = :i', $u),
        'share_links' => $all('SELECT kind, title, expires_at, views, revoked, created_at FROM share_links WHERE user_id = :i', $u),
        'game_scores' => $all('SELECT game, variant, score, created_at FROM game_scores WHERE user_id = :i', $u),
        'dungeon_daily' => $all('SELECT day, status, started_at, sent_at, won, depth, kills, turns, bosses, lvl AS level, moves FROM dungeon_runs WHERE user_id = :i ORDER BY day', $u),
        'room_matches' => $all('SELECT month, game, played, won FROM room_months WHERE user_id = :i ORDER BY month, game', $u),
        'achievements' => $all('SELECT achievement, earned_at FROM achievements WHERE user_id = :i ORDER BY earned_at', $u),
        'parola_stats' => $all('SELECT stats, daily, updated_at FROM parola_stats WHERE user_id = :i', $u),
        'passkeys' => $all('SELECT name, created_at, last_used FROM passkeys WHERE user_id = :i', $u),
        'dialect_entries' => $all('SELECT dialect, kind, term, meaning_it, example, status, audio_ms, created_at FROM dialect_words WHERE author_id = :i', $u),
        'dialect_reports' => $all('SELECT w.dialect, w.term FROM dialect_reports r JOIN dialect_words w ON w.id = r.word_id WHERE r.user_id = :i', $u),
        'emails_sent_to_you' => $all('SELECT to_email, subject, status, created_at, sent_at FROM mail_queue WHERE account_id = :i', $u),   // not the text: it can hold a working password link
        'hunter_lists' => array_map(fn($l) => json_decode((string)@file_get_contents(hunterListFile($l, $userId, false)), true) ?: [], ['saved' => 'saved', 'hidden' => 'hidden']),
        'matches_by_turns' => $all("SELECT m.kind, m.status, a.username AS challenger, b.username AS opponent, CASE WHEN m.status = 'ended' THEN json_extract(m.state, '$.result') END AS result, m.created_at, m.moved_at
                                    FROM turn_matches m LEFT JOIN accounts a ON a.id = m.a_id LEFT JOIN accounts b ON b.id = m.b_id WHERE m.a_id = :i OR m.b_id = :i", $u),
        'chess' => $all('SELECT r AS elo, n AS matches, w AS won, d AS drawn, l AS lost, top AS best, h AS history, data AS bots_and_problems, updated_at FROM chess_profiles WHERE user_id = :i', $u),
        'flashcards' => $all('SELECT d.title, d.shared, d.exam_date, c.front, c.back FROM flash_decks d JOIN flash_cards c ON c.deck_id = d.id WHERE d.user_id = :i ORDER BY d.id, c.id', $u),
        'flashcards_studied' => $all('SELECT c.front, p.box, p.due_date FROM flash_progress p JOIN flash_cards c ON c.id = p.card_id WHERE p.user_id = :i', $u),
        'app_devices' => $all('SELECT created_at, last_seen FROM app_devices WHERE user_id = :i', $u),
        'signed_in_devices' => $all('SELECT label, country, created_at, last_seen FROM account_sessions WHERE user_id = :i', $u),
        'donations' => $all('SELECT amount_cents, currency, donated_at, display_name, is_public FROM donors WHERE account_id = :i', $u),
    ];
}

/** Deletes the account and its data (see the rules at the top). Returns what was removed, for the confirmation message. */
function accountErase(PDO $db, int $userId, bool $deleteMaterials): array {
    $st = $db->prepare('SELECT username FROM accounts WHERE id = :i');
    $st->execute([':i' => $userId]);
    $username = $st->fetchColumn();
    if ($username === false) return [];
    $files = [];
    $run = function (string $sql, array $p) use ($db): int { $s = $db->prepare($sql); $s->execute($p); return $s->rowCount(); };
    $u = [':i' => $userId];
    $name = [':i' => $userId, ':n' => $username];
    $gone = [];

    $db->exec('BEGIN IMMEDIATE');
    try {
        $gone['chat'] = $run('DELETE FROM transmissions WHERE user_id = :i OR username = :n', $name);
        $gone['guestbook'] = $run('DELETE FROM guestbook WHERE user_id = :i OR username = :n', $name);
        $gone['private_messages'] = $run('DELETE FROM dm_messages WHERE sender_id = :i OR recipient_id = :i', $u);
        $run('DELETE FROM dm_blocks WHERE blocker_id = :i OR blocked_id = :i', $u);
        $gone['group_messages'] = $run('DELETE FROM chat_group_messages WHERE user_id = :i', $u);
        $groups = $db->prepare('SELECT group_id FROM chat_group_members WHERE user_id = :i'); $groups->execute($u);
        foreach ($groups->fetchAll(PDO::FETCH_COLUMN) as $g) chatGroupLeave($db, (int)$g, $userId);
        $run('UPDATE chat_group_members SET added_by = NULL WHERE added_by = :i', $u);
        $run('DELETE FROM poker_players WHERE user_id = :i', $u);
        $run('DELETE FROM poker_stats WHERE user_id = :i', $u);
        $run("UPDATE poker_tables SET creator_username = 'deleted' WHERE creator_username = :n", [':n' => $username]);
        $run("UPDATE books SET uploaded_by = 'deleted' WHERE uploaded_by = :n", [':n' => $username]);
        foreach (['dm_keys', 'chat_poll_votes', 'chat_reactions', 'chat_group_poll_votes', 'chat_group_reactions', 'reading_progress', 'bookmarks', 'book_highlights', 'book_tags', 'reading_log', 'personal_records', 'read_progress', 'notifications', 'push_subscriptions', 'review_cards', 'custom_quizzes',
                  'quiz_answers', 'quiz_seen', 'score_events', 'game_scores', 'class_log', 'share_links', 'class_members', 'room_months', 'achievements', 'roulette_accounts', 'roulette_spins', 'dungeon_runs', 'exam_sims', 'app_devices', 'flash_progress', 'chess_profiles', 'desktop_files', 'send_devices', 'send_signals'] as $t) {
            $run("DELETE FROM $t WHERE user_id = :i", $u);
        }
        $run('UPDATE spia_devices SET user_id = NULL WHERE user_id = :i', $u);   // a match that ends later must not count for a deleted account
        $run('DELETE FROM account_sessions WHERE user_id = :i', $u);
        // the opponents' notifications say the name; the titles are those of the challenges sent before their address had the number of the match
        $run("DELETE FROM notifications WHERE kind = 'partita' AND (title IN (:n || ' challenges you', :n || ' ti sfida') OR url IN (
              SELECT '/pages/partita.php?id=' || id FROM turn_matches WHERE a_id = :i OR b_id = :i UNION SELECT '/pages/partite.php#sfida-' || id FROM turn_matches WHERE a_id = :i OR b_id = :i))", $name);
        $run('DELETE FROM turn_matches WHERE a_id = :i OR b_id = :i', $u);
        $run('DELETE FROM flash_progress WHERE card_id IN (SELECT c.id FROM flash_cards c JOIN flash_decks d ON d.id = c.deck_id WHERE d.user_id = :i)', $u);
        $run('DELETE FROM flash_cards WHERE deck_id IN (SELECT id FROM flash_decks WHERE user_id = :i)', $u);
        $run('DELETE FROM flash_decks WHERE user_id = :i', $u);
        $run('DELETE FROM passkeys WHERE user_id = :i', $u);
        $ds = $db->prepare('SELECT audio_file FROM dialect_words WHERE author_id = :i AND audio_file IS NOT NULL'); $ds->execute($u);
        foreach ($ds->fetchAll(PDO::FETCH_COLUMN) as $a) $files[] = dirname(__DIR__, 2) . '/data/dialect_audio/' . basename((string)$a);
        $run('DELETE FROM dialect_reports WHERE user_id = :i OR word_id IN (SELECT id FROM dialect_words WHERE author_id = :i)', $u);
        $run('DELETE FROM dialect_words WHERE author_id = :i', $u);
        $run('DELETE FROM parola_stats WHERE user_id = :i', $u);
        $run('DELETE FROM class_board WHERE user_id = :i', $u);
        $run('DELETE FROM news_idea_votes WHERE user_id = :i OR idea_id IN (SELECT id FROM news_ideas WHERE user_id = :i)', $u);
        $ideas = $db->prepare('SELECT id FROM news_ideas WHERE user_id = :i'); $ideas->execute($u);
        foreach ($ideas->fetchAll(PDO::FETCH_COLUMN) as $id) newsDelete($db, "idea-$id");   // the copy on the public board too
        $run('DELETE FROM news_ideas WHERE user_id = :i', $u);
        $run("UPDATE admin_log SET target_user_id = NULL, target_name = 'deleted' WHERE target_user_id = :i OR (target_user_id IS NULL AND target_name = :n)", $name);
        $run("DELETE FROM notifications WHERE kind = 'segnalazione' AND instr(body, ' · ' || :n || ': ') > 0", [':n' => $username]);   // a reported message is quoted in the admins' notifications (report.php)

        // documents written until 24/12/2026 keep the names of who wrote their sources: they go for everybody (the page reads them from the notes)
        $db->exec("UPDATE class_docs SET sources = (SELECT json_group_array(json_remove(value, '$.author')) FROM json_each(class_docs.sources)) WHERE sources LIKE '%\"author\":%' AND json_valid(sources)");

        // class material the person made
        if ($deleteMaterials) {
            $s = $db->prepare('SELECT f.class_id, f.stored_name FROM class_item_files f JOIN class_items i ON i.id = f.item_id WHERE i.author_id = :i');
            $s->execute($u);
            foreach ($s->fetchAll() as $f) $files[] = notesDir((int)$f['class_id']) . '/' . basename((string)$f['stored_name']);
            $run('DELETE FROM class_item_files WHERE item_id IN (SELECT id FROM class_items WHERE author_id = :i)', $u);
            $gone['class_notes'] = $run('DELETE FROM class_items WHERE author_id = :i', $u);
            foreach (['class_events', 'class_homework', 'class_days_off', 'class_turns', 'class_topics', 'class_board'] as $t) $run("DELETE FROM $t WHERE author_id = :i", $u);
            $run('DELETE FROM class_docs WHERE author_id = :i', $u);
        } else {
            foreach (['class_items', 'class_events', 'class_homework', 'class_days_off', 'class_turns', 'class_topics', 'class_board', 'class_docs'] as $t) {
                $run("UPDATE $t SET author_id = " . ACCOUNT_ERASED_AUTHOR . ' WHERE author_id = :i', $u);
            }
        }
        // turns name people in a JSON list
        $t = $db->query("SELECT id, user_ids FROM class_turns WHERE user_ids LIKE '%$userId%'")->fetchAll();
        foreach ($t as $row) {
            $ids = json_decode((string)$row['user_ids'], true);
            if (!is_array($ids)) continue;
            $keep = array_values(array_filter($ids, fn($x) => (int)$x !== $userId));
            if (count($keep) !== count($ids)) $run('UPDATE class_turns SET user_ids = :u WHERE id = :id', [':u' => json_encode($keep), ':id' => $row['id']]);
        }

        // donations stay for accounting, without the person
        $run("UPDATE donors SET account_id = NULL, display_name = '', is_public = 0, note = '' WHERE account_id = :i", $u);
        $run('DELETE FROM mail_queue WHERE account_id = :i', $u);   // messages written for this person
        $mfs = $db->prepare('SELECT stored FROM mail_files WHERE account_id = :i'); $mfs->execute($u);
        foreach ($mfs->fetchAll(PDO::FETCH_COLUMN) as $stored) $files[] = dirname(__DIR__, 2) . '/data/mail_files/' . basename((string)$stored);   // removed from disk after the commit, like the class files
        $run('DELETE FROM mail_files WHERE account_id = :i', $u);
        $run('DELETE FROM mail_inbox WHERE account_id = :i', $u);   // the personal mailbox
        $run('DELETE FROM mail_addresses WHERE account_id = :i', $u);
        $run('DELETE FROM mail_contacts WHERE account_id = :i', $u);
        $gone['account'] = $run('DELETE FROM accounts WHERE id = :i', $u);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        try { $db->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
        throw $e;
    }
    foreach (['saved', 'hidden'] as $l) @unlink(hunterListFile($l, $userId, false));
    foreach ($files as $f) @unlink($f);   // after the commit: a failed unlink never undoes the erasure
    $gone['files'] = count($files);
    return $gone;
}
