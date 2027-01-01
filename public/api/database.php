<?php
// public/api/database.php

require_once __DIR__ . '/helpers.php';

const DB_SCHEMA_VERSION = 121;

/**
 * Session bootstrap.
 * By default the session is released immediately (read-only) so background polling never blocks.
 * Pass $writable = true when the request has to modify $_SESSION (the caller must then close it).
 */
function initSession(bool $writable = false) {
    startWritableSession();

    // The session caches user_id / is_admin for days: believe the database instead. A deleted account is a guest again,
    // a demoted admin is no longer admin (one primary-key read, and only for logged-in sessions).
    if (!empty($_SESSION['user_id'])) {
        try {
            $st = getDbConnection()->prepare('SELECT is_admin FROM accounts WHERE id = :id');
            $st->execute([':id' => (int)$_SESSION['user_id']]);
            $acc = $st->fetch();
            require_once __DIR__ . '/sessions_lib.php';
            if (!$acc || !sessionCheck((int)$_SESSION['user_id'])) {   // deleted account, or this device was signed out from the Account page
                unset($_SESSION['user_id'], $_SESSION['username'], $_SESSION['is_admin'], $_SESSION['theme']);
            } else {
                $_SESSION['is_admin'] = (int)$acc['is_admin'];
            }
        } catch (Throwable $e) { /* the DB is busy: keep what the session says rather than logging everybody out */ }
    }

    // Ensure guest sessions get a unique session-bound handle (8 hex chars: collisions are negligible)
    if (!isset($_SESSION['username'])) {
        $_SESSION['username'] = 'guest_' . substr(hash('sha256', session_id()), 0, 8);
    }

    if (!$writable && session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }
}

function addColumnIfMissing(PDO $db, string $table, string $column, string $ddl): void {
    $cols = $db->query("PRAGMA table_info($table)")->fetchAll(PDO::FETCH_COLUMN, 1);
    if (!in_array($column, $cols, true)) {
        $db->exec("ALTER TABLE $table ADD COLUMN $column $ddl");
    }
}

function migrateV1(PDO $db): void {
    // Accounts table
    $db->exec("CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username VARCHAR(50) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        theme VARCHAR(30) DEFAULT 'monochrome',
        is_admin INTEGER DEFAULT 0,
        can_read_books INTEGER DEFAULT 0,
        can_upload_books INTEGER DEFAULT 0,
        is_banned INTEGER DEFAULT 0,
        banned_until DATETIME NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");

    // Rooms table
    $db->exec("CREATE TABLE IF NOT EXISTS rooms (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(50) NOT NULL,
        is_private INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");

    // Seed default rooms if table is empty
    $roomCount = $db->query("SELECT COUNT(*) FROM rooms")->fetchColumn();
    if ((int)$roomCount === 0) {
        $stmt = $db->prepare("INSERT INTO rooms (id, name, is_private) VALUES (:id, :name, :is_priv)");
        $defaultRooms = [
            ['id' => 'general', 'name' => 'General', 'is_priv' => 0],
            ['id' => 'dev', 'name' => 'Dev Ops', 'is_priv' => 0],
            ['id' => 'lounge', 'name' => 'Cyber Lounge', 'is_priv' => 0],
            ['id' => 'admin', 'name' => 'Root Sanctuary', 'is_priv' => 1]
        ];
        foreach ($defaultRooms as $r) {
            $stmt->execute([':id' => $r['id'], ':name' => $r['name'], ':is_priv' => $r['is_priv']]);
        }
    }

    // Transmissions table
    $db->exec("CREATE TABLE IF NOT EXISTS transmissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id VARCHAR(50) DEFAULT 'general',
        message TEXT NOT NULL,
        sender_ip VARCHAR(45) NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");

    // Poker Tables
    $db->exec("CREATE TABLE IF NOT EXISTS poker_tables (
        id VARCHAR(50) PRIMARY KEY,
        room_code VARCHAR(50) NULL,
        creator_username VARCHAR(50) DEFAULT 'system',
        max_players INTEGER DEFAULT 4,
        bot_count INTEGER DEFAULT 1,
        pot INTEGER DEFAULT 0,
        current_bet INTEGER DEFAULT 0,
        community_cards TEXT DEFAULT '[]',
        game_stage VARCHAR(30) DEFAULT 'waiting',
        current_turn_seat INTEGER DEFAULT 0,
        last_winner_msg TEXT DEFAULT '',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");

    // Poker Players state
    $db->exec("CREATE TABLE IF NOT EXISTS poker_players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_id VARCHAR(50) NOT NULL,
        user_id INTEGER NULL,
        username VARCHAR(50) NOT NULL,
        seat INTEGER NOT NULL,
        chips INTEGER DEFAULT 1000,
        current_bet INTEGER DEFAULT 0,
        hole_cards TEXT DEFAULT '[]',
        is_folded INTEGER DEFAULT 0,
        is_bot INTEGER DEFAULT 0,
        UNIQUE(table_id, seat)
    )");

    // Books Library table
    $db->exec("CREATE TABLE IF NOT EXISTS books (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title VARCHAR(255) NOT NULL,
        author VARCHAR(255) DEFAULT 'Unknown',
        description TEXT DEFAULT '',
        format VARCHAR(10) NOT NULL,
        file_path VARCHAR(500) NOT NULL,
        cover_path VARCHAR(500) DEFAULT '',
        file_size INTEGER DEFAULT 0,
        uploaded_by VARCHAR(50) DEFAULT 'system',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");

    // Reading Progress table
    $db->exec("CREATE TABLE IF NOT EXISTS reading_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        book_id INTEGER NOT NULL,
        cfi_or_page TEXT NOT NULL,
        percentage REAL DEFAULT 0,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, book_id)
    )");


    // Rate limiting (replaces per-IP JSON files)
    $db->exec("CREATE TABLE IF NOT EXISTS rate_limits (
        bucket VARCHAR(200) NOT NULL,
        ts INTEGER NOT NULL
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_rate_limits_bucket ON rate_limits(bucket, ts)");

    // Columns for databases created by older versions
    addColumnIfMissing($db, 'poker_tables', 'room_code', 'VARCHAR(50) NULL');
    addColumnIfMissing($db, 'poker_tables', 'creator_username', "VARCHAR(50) DEFAULT 'system'");
    addColumnIfMissing($db, 'poker_tables', 'max_players', 'INTEGER DEFAULT 4');
    addColumnIfMissing($db, 'poker_tables', 'bot_count', 'INTEGER DEFAULT 1');

    addColumnIfMissing($db, 'transmissions', 'room_id', "VARCHAR(50) DEFAULT 'general'");
    addColumnIfMissing($db, 'transmissions', 'username', "VARCHAR(50) DEFAULT 'guest'");
    addColumnIfMissing($db, 'transmissions', 'user_id', 'INTEGER NULL');
    addColumnIfMissing($db, 'transmissions', 'is_deleted', 'INTEGER DEFAULT 0');

    addColumnIfMissing($db, 'accounts', 'is_admin', 'INTEGER DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'can_read_books', 'INTEGER DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'can_upload_books', 'INTEGER DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'is_banned', 'INTEGER DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'banned_until', 'DATETIME NULL');
    addColumnIfMissing($db, 'accounts', 'bio', "TEXT DEFAULT ''");

    // is_private  = only admins can POST (announcement channel, readable by everyone)
    // is_hidden   = only admins can READ  (e.g. the admin room)
    addColumnIfMissing($db, 'rooms', 'is_hidden', 'INTEGER DEFAULT 0');

    $db->exec("INSERT OR IGNORE INTO rooms (id, name, is_private) VALUES ('general', 'General', 0)");
    $db->exec("INSERT OR IGNORE INTO rooms (id, name, is_private) VALUES ('announcements', 'Announcements Board', 1)");
    $db->exec("UPDATE rooms SET is_hidden = 1 WHERE id = 'admin'");

    $db->exec("CREATE INDEX IF NOT EXISTS idx_transmissions_room_id ON transmissions(room_id, id)");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_poker_players_table ON poker_players(table_id)");
}

function migrateV2(PDO $db): void {
    // Tracks whether the one-time EPUB metadata repair has already been attempted
    addColumnIfMissing($db, 'books', 'meta_checked', 'INTEGER DEFAULT 0');
}

function migrateV3(PDO $db): void {
    // Public guestbook / graffiti wall
    $db->exec("CREATE TABLE IF NOT EXISTS guestbook (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NULL,
        username VARCHAR(50) NOT NULL,
        message TEXT NOT NULL,
        sender_ip VARCHAR(45) NOT NULL,
        is_deleted INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_guestbook_visible ON guestbook(is_deleted, id)");
}

function migrateV4(PDO $db): void {
    // Per-user reader bookmarks (EPUB CFI or PDF page number in `location`)
    $db->exec("CREATE TABLE IF NOT EXISTS bookmarks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        book_id INTEGER NOT NULL,
        location TEXT NOT NULL,
        label VARCHAR(100) NOT NULL DEFAULT '',
        percentage REAL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_bookmarks_user_book ON bookmarks(user_id, book_id)");
}

function migrateV5(PDO $db): void {
    // Poker leaderboard: lifetime stats per account (bots/guests not tracked)
    $db->exec("CREATE TABLE IF NOT EXISTS poker_stats (
        user_id INTEGER PRIMARY KEY,
        username VARCHAR(50) NOT NULL,
        hands_played INTEGER NOT NULL DEFAULT 0,
        hands_won INTEGER NOT NULL DEFAULT 0,
        chips_won INTEGER NOT NULL DEFAULT 0,
        biggest_pot INTEGER NOT NULL DEFAULT 0,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_poker_stats_rank ON poker_stats(hands_won DESC, chips_won DESC)");
}

function migrateV6(PDO $db): void {
    // "Who's the Spy" multiplayer rooms. Times are unix seconds.
    $db->exec("CREATE TABLE IF NOT EXISTS spia_rooms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code VARCHAR(8) NOT NULL UNIQUE,
        host_device_id INTEGER NOT NULL DEFAULT 0,
        settings TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        round_id INTEGER NULL,
        round_count INTEGER NOT NULL DEFAULT 0,
        recent_locations TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS spia_devices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id INTEGER NOT NULL,
        token_hash CHAR(64) NOT NULL UNIQUE,
        joined_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_spia_devices_room ON spia_devices(room_id)");
    $db->exec("CREATE TABLE IF NOT EXISTS spia_players (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id INTEGER NOT NULL,
        device_id INTEGER NOT NULL,
        name VARCHAR(40) NOT NULL,
        score INTEGER NOT NULL DEFAULT 0,
        is_owner INTEGER NOT NULL DEFAULT 0,
        removed INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_spia_players_room ON spia_players(room_id, removed)");
    $db->exec("CREATE TABLE IF NOT EXISTS spia_rounds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id INTEGER NOT NULL,
        number INTEGER NOT NULL,
        location_id VARCHAR(40) NOT NULL,
        pool TEXT NOT NULL,
        rules TEXT NOT NULL,
        spy_count INTEGER NOT NULL,
        deal_players INTEGER NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'play',
        result TEXT NULL,
        vote_no INTEGER NOT NULL DEFAULT 0,
        vote_open INTEGER NOT NULL DEFAULT 0,
        vote_forced INTEGER NOT NULL DEFAULT 0,
        timer_ends INTEGER NULL,
        starter_player_id INTEGER NULL,
        log TEXT NOT NULL DEFAULT '[]',
        started_at INTEGER NOT NULL,
        ended_at INTEGER NULL
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_spia_rounds_room ON spia_rounds(room_id)");
    $db->exec("CREATE TABLE IF NOT EXISTS spia_assign (
        round_id INTEGER NOT NULL,
        player_id INTEGER NOT NULL,
        is_spy INTEGER NOT NULL DEFAULT 0,
        role INTEGER NULL,
        fake_role INTEGER NULL,
        seen INTEGER NOT NULL DEFAULT 0,
        out_reason VARCHAR(10) NULL,
        PRIMARY KEY (round_id, player_id)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS spia_votes (
        round_id INTEGER NOT NULL,
        vote_no INTEGER NOT NULL,
        voter_id INTEGER NOT NULL,
        target_id INTEGER NOT NULL,
        PRIMARY KEY (round_id, vote_no, voter_id)
    )");
}

function migrateV7(PDO $db): void {
    // Rooms can host different games; Lupus (werewolf) keeps its whole match state as JSON
    addColumnIfMissing($db, 'spia_rooms', 'game', "VARCHAR(10) NOT NULL DEFAULT 'spia'");
    $db->exec("CREATE TABLE IF NOT EXISTS lupus_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV8(PDO $db): void {
    // Private messages between registered users. No admin access path exists in the API.
    $db->exec("CREATE TABLE IF NOT EXISTS dm_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_id INTEGER NOT NULL,
        recipient_id INTEGER NOT NULL,
        body TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        read_at DATETIME NULL
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_dm_pair ON dm_messages(sender_id, recipient_id, id)");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_dm_inbox ON dm_messages(recipient_id, read_at)");
    $db->exec("CREATE TABLE IF NOT EXISTS dm_blocks (
        blocker_id INTEGER NOT NULL,
        blocked_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (blocker_id, blocked_id)
    )");
}

function migrateV9(PDO $db): void {
    // Visit log: one row per visitor (hash of IP + browser), to tell a new visit from a page view
    $db->exec("CREATE TABLE IF NOT EXISTS visitors (
        vhash TEXT PRIMARY KEY,
        first_seen INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        last_new INTEGER NOT NULL,
        visits INTEGER NOT NULL DEFAULT 1
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_visitors_new ON visitors(last_new)");
    // EPUB covers: books checked while PHP had no zip extension got no cover and were never
    // retried. Check them again (the repair now waits until ZipArchive is available).
    $db->exec("UPDATE books SET meta_checked = 0 WHERE format = 'epub' AND (cover_path IS NULL OR cover_path = '')");
}

function migrateV10(PDO $db): void {
    // The CV page is private, like the library: only accounts the admin allows (/grantcv)
    addColumnIfMissing($db, 'accounts', 'can_view_resume', 'INTEGER DEFAULT 0');
}

function migrateV11(PDO $db): void {
    // Cucù (card game on the shared rooms): the whole match state as JSON, like lupus_games
    $db->exec("CREATE TABLE IF NOT EXISTS cucu_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV12(PDO $db): void {
    // Shared class notes: classes (one per school class, approved by the admin), members,
    // subjects and timetables. Times are unix seconds; lesson times are local to the class timezone.
    $db->exec("CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS school_classes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        school TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        manager_id INTEGER NOT NULL,
        invite_code TEXT UNIQUE,
        request_note TEXT NOT NULL DEFAULT '',
        timezone TEXT NOT NULL DEFAULT 'Europe/Rome',
        periods TEXT NOT NULL DEFAULT '[]',
        summary_time TEXT NOT NULL DEFAULT '18:00',
        max_file_mb INTEGER,
        max_class_mb INTEGER,
        ai_requested_at INTEGER,
        ai_last_manual INTEGER,
        ai_last_auto TEXT,
        created_at INTEGER NOT NULL,
        decided_at INTEGER
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_school_classes_status ON school_classes(status)');
    $db->exec("CREATE TABLE IF NOT EXISTS class_members (
        class_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (class_id, user_id)
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_members_user ON class_members(user_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS class_subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        UNIQUE (class_id, name)
    )");
    // One row per timetable version: slots is JSON [{day, period, subject_id, label, room}]
    $db->exec("CREATE TABLE IF NOT EXISTS class_timetables (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        valid_from TEXT NOT NULL,
        slots TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (class_id, valid_from)
    )");
    // Study material: notes, the teacher's slides, book pages, oral-exam questions, practice tests.
    // Each item belongs to a subject and a day (the lesson it comes from, or the day it was handed out).
    $db->exec("CREATE TABLE IF NOT EXISTS class_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        lesson_date TEXT NOT NULL,
        period INTEGER,
        title TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        author_id INTEGER NOT NULL,
        source TEXT NOT NULL DEFAULT 'site',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_items_lesson ON class_items(class_id, subject_id, lesson_date)');
    // Files of an item, stored in data/appunti/<class>/. `text` is the transcription: extracted on upload
    // for text/Office files, by the AI once for photos and PDFs (text_status 'pending' until then).
    $db->exec("CREATE TABLE IF NOT EXISTS class_item_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        class_id INTEGER NOT NULL,
        stored_name TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        text TEXT,
        text_status TEXT NOT NULL,
        text_attempts INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_item_files_item ON class_item_files(item_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_item_files_class ON class_item_files(class_id, text_status)');
    // Class calendar: written tests, oral exams, other dates
    $db->exec("CREATE TABLE IF NOT EXISTS class_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        event_date TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        topics TEXT NOT NULL DEFAULT '',
        author_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_events_date ON class_events(class_id, event_date)');
    // Documents written by the AI: one row per doc_key (e.g. "lezione:<subject>:<date>"), rewritten only when
    // the material it comes from changes (input_hash). content is Markdown.
    $db->exec("CREATE TABLE IF NOT EXISTS class_docs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        doc_key TEXT NOT NULL,
        subject_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        lesson_date TEXT,
        event_id INTEGER,
        title TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        sources TEXT NOT NULL DEFAULT '[]',
        input_hash TEXT NOT NULL DEFAULT '',
        model TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ok',
        error TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (class_id, doc_key)
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_docs_subject ON class_docs(class_id, subject_id, kind)');
    // Requests sent to the AI per model and day (Google's free quota resets at midnight Pacific time)
    $db->exec("CREATE TABLE IF NOT EXISTS ai_usage (
        day TEXT NOT NULL,
        model TEXT NOT NULL,
        requests INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, model)
    )");
}

function migrateV13(PDO $db): void {
    // Notifications: the in-site list (bell), Web Push subscriptions of each browser/phone,
    // and which test reminders were already sent (2 days before, 1 day before, the evening before)
    $db->exec("CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        class_id INTEGER,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        read_at INTEGER
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, id)');
    $db->exec("CREATE TABLE IF NOT EXISTS push_subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_ok_at INTEGER,
        failures INTEGER NOT NULL DEFAULT 0
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS class_event_reminders (
        event_id INTEGER NOT NULL,
        slot TEXT NOT NULL,
        sent_at INTEGER NOT NULL,
        PRIMARY KEY (event_id, slot)
    )");
}

function migrateV14(PDO $db): void {
    // Study documents made with another AI and uploaded by hand: who uploaded them (NULL = written by the site's AI)
    addColumnIfMissing($db, 'class_docs', 'author_id', 'INTEGER');
}

function migrateV15(PDO $db): void {
    // A test can say which material to study (from/to), when the topic does not start after the previous test
    addColumnIfMissing($db, 'class_events', 'period_from', 'TEXT');
    addColumnIfMissing($db, 'class_events', 'period_to', 'TEXT');
    // "Genera ora" on a chosen range of lesson days
    addColumnIfMissing($db, 'school_classes', 'ai_range_from', 'TEXT');
    addColumnIfMissing($db, 'school_classes', 'ai_range_to', 'TEXT');
    // Push 5 minutes before the end of each lesson: what comes next and where (each member chooses)
    addColumnIfMissing($db, 'class_members', 'bell_notify', 'INTEGER NOT NULL DEFAULT 0');
    $db->exec("CREATE TABLE IF NOT EXISTS class_bell_sent (
        class_id INTEGER NOT NULL,
        lesson_date TEXT NOT NULL,
        period INTEGER NOT NULL,
        sent_at INTEGER NOT NULL,
        PRIMARY KEY (class_id, lesson_date, period)
    )");
    // Spaced review: quiz questions answered wrong come back after 1, 3, 7, 14, 30 days until known
    $db->exec("CREATE TABLE IF NOT EXISTS review_cards (
        user_id INTEGER NOT NULL,
        doc_id INTEGER NOT NULL,
        q_index INTEGER NOT NULL,
        class_id INTEGER NOT NULL,
        box INTEGER NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL,
        question TEXT NOT NULL,             -- a copy of the question (JSON): the quiz may be rewritten later
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, doc_id, q_index)
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_review_due ON review_cards(user_id, class_id, due_date)');
}

function migrateV16(PDO $db): void {
    // Class roles made by the representative (name, colour, permissions) and per-member extras
    $db->exec("CREATE TABLE IF NOT EXISTS class_roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#5b8def',
        perms TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_roles_class ON class_roles(class_id)');
    addColumnIfMissing($db, 'class_members', 'role_id', 'INTEGER');
    addColumnIfMissing($db, 'class_members', 'perms', "TEXT NOT NULL DEFAULT '[]'");
    // The name shown inside the class (real name), instead of the site username
    addColumnIfMissing($db, 'class_members', 'display_name', 'TEXT');
}

/** v37: the language of the person (accounts.lang, 'en' or 'it'): the e-mails and notifications we send follow it, not the admin's. */
/** v38: the news board (pages/novita.php): what is new, what is being worked on right now, what comes next. Texts in both languages. */
/** v39: ideas the people with an account suggest on the news page (api/news_ideas.php). */
/** v40: the admin action log (every successful admin POST, see adminLogRequest in helpers.php) and the votes on ideas. */
/** v44: the arcade leaderboards (api/game_scores.php): ONE row per account, game and variant: its best score (or best time). */
function migrateV52(PDO $db): void {
    // "Obbligo o verità" (obbligo, on the shared rooms): the whole match state as JSON, like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS obbligo_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV53(PDO $db): void {
    // "Mimo" (mimo, on the shared rooms): the whole match state as JSON (teams, score, the word on stage), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS mimo_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV51(PDO $db): void {
    // "Undercover" (undercover, on the shared rooms): the whole match state as JSON (roles and words included), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS undercover_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV54(PDO $db): void {
    // "Parola proibita" (proibita, on the shared rooms): the whole match state as JSON (the cards included), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS proibita_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV58(PDO $db): void {
    // "Bandiere" (bandiere, on the shared rooms): the whole match state as JSON, like botola_games
    $db->exec("CREATE TABLE IF NOT EXISTS bandiere_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV60(PDO $db): void {
    // "Vero o inventato" (inventato, on the shared rooms): the whole match state as JSON (the truth of the claim included), like bandiere_games
    $db->exec("CREATE TABLE IF NOT EXISTS inventato_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV55(PDO $db): void {
    // "Indovina cosa" (indovina, on the shared rooms): the whole match state as JSON (the secret word included), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS indovina_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV59(PDO $db): void {
    // "Chi è il bugiardo" (bugiardo, on the shared rooms): the whole match state as JSON (the liar and both questions included), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS bugiardo_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV56(PDO $db): void {
    // "Storia a catena" (storia, on the shared rooms): the whole match state as JSON (the story and who wrote what), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS storia_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV57(PDO $db): void {
    // "Bingo della lezione" (bingo, on the shared rooms): the whole match state as JSON (every card and its marks), like indovina_games
    $db->exec("CREATE TABLE IF NOT EXISTS bingo_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV72(PDO $db): void {
    // "Quiz live" (quizlive, on the shared rooms): the whole match state as JSON (the questions the host wrote, answers, points), like botola_games
    $db->exec("CREATE TABLE IF NOT EXISTS quizlive_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV73(PDO $db): void {
    // "Codenames" (codenames, on the shared rooms): the whole match state as JSON (the secret colour map included), like quizlive_games
    $db->exec("CREATE TABLE IF NOT EXISTS codenames_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/**
 * v91: the Dungeon's Daily challenge (api/dungeon_lib.php): the seed of each day and the one run of each account in the leaderboard.
 * A run is 'playing', then 'pending' (sent, its numbers are only what the page said), then 'ok' (played again by the server), 'bad' or 'old' (other rules).
 */
function migrateV91(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS dungeon_days (
        day TEXT PRIMARY KEY,                            -- YYYY-MM-DD, Europe/Rome
        seed INTEGER NOT NULL
    ) WITHOUT ROWID");
    $db->exec("CREATE TABLE IF NOT EXISTS dungeon_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'playing',
        started_at INTEGER NOT NULL,
        sent_at INTEGER NULL,
        rules INTEGER NULL,
        moves TEXT NULL,                                 -- js/rogue/replay.js; emptied by retention.php
        quit INTEGER NOT NULL DEFAULT 0,
        won INTEGER NOT NULL DEFAULT 0,
        depth INTEGER NOT NULL DEFAULT 0,
        kills INTEGER NOT NULL DEFAULT 0,
        turns INTEGER NOT NULL DEFAULT 0,
        bosses INTEGER NOT NULL DEFAULT 0,
        lvl INTEGER NOT NULL DEFAULT 0,
        tries INTEGER NOT NULL DEFAULT 0,
        checked_at INTEGER NOT NULL DEFAULT 0,
        UNIQUE (user_id, day)
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_dungeon_runs_board ON dungeon_runs(day, status)");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_dungeon_runs_pending ON dungeon_runs(checked_at) WHERE status = 'pending'");
}

/** v106: the questions people propose on pages/domande.html: in everybody's deck when an admin says yes (api/domande.php). No name and no account is kept.
 *  told: the admins have had their notification. */
function migrateV110(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS spese_groups (     -- split the costs (api/spese.php), deleted 180 days after the last change by retention.php
        id TEXT PRIMARY KEY,                     -- the code of the link
        token_hash TEXT NOT NULL,                -- of the secret that stays on the phone of who made it
        name TEXT NOT NULL,
        currency TEXT NOT NULL,
        people TEXT NOT NULL,                    -- [[number, name], …]
        rev INTEGER NOT NULL DEFAULT 1,          -- one more at every change
        changed_at INTEGER NOT NULL
    ) WITHOUT ROWID");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_spese_groups_changed ON spese_groups(changed_at)");
    $db->exec("CREATE TABLE IF NOT EXISTS spese_items (
        group_id TEXT NOT NULL,
        id TEXT NOT NULL,                        -- made by the page: the same expense sent twice counts once
        what TEXT NOT NULL,
        cents INTEGER NOT NULL,
        paid_by INTEGER NOT NULL,
        paid_for TEXT NOT NULL,                  -- [number, …]
        pay INTEGER NOT NULL DEFAULT 0,          -- 1 = a debt given back
        v INTEGER NOT NULL DEFAULT 1,            -- one more at every correction
        created_at INTEGER NOT NULL,
        UNIQUE (group_id, id)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS quando_polls (     -- when do we meet? (api/quando.php), deleted 30 days after the last day
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL,
        title TEXT NOT NULL,
        days TEXT NOT NULL,                      -- ['2027-01-05', …]
        parts INTEGER NOT NULL DEFAULT 0,        -- 1 = morning, afternoon and evening of each day
        last_day TEXT NOT NULL
    ) WITHOUT ROWID");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_quando_polls_last ON quando_polls(last_day)");
    $db->exec("CREATE TABLE IF NOT EXISTS quando_people (
        id INTEGER PRIMARY KEY,
        poll_id TEXT NOT NULL,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL,                  -- the name for comparing
        a TEXT NOT NULL,                         -- one character for each day or part: 0 no answer, 1 yes, 2 maybe, 3 no
        secret_hash TEXT NOT NULL,               -- of the secret that lets that phone change it
        UNIQUE (poll_id, name_key)
    )");
}

function migrateV106(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS question_ideas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        next TEXT NOT NULL DEFAULT '',           -- the second question, to go on talking: written by the admin
        lang TEXT NOT NULL,                      -- the language of who wrote it
        deck TEXT NOT NULL DEFAULT 'profonde',   -- QUESTION_DECKS (api/domande_lib.php), chosen by the admin
        status TEXT NOT NULL DEFAULT 'new',      -- new | ok | no
        told INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_question_ideas_status ON question_ideas(status, lang)');
}

function migrateV107(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS conosci_quizzes (  -- \"How well do you know me?\" (api/conosci.php), deleted after 30 days by retention.php
        id TEXT PRIMARY KEY,                     -- the code of the link
        token_hash TEXT NOT NULL,                -- of the secret that stays on the owner's phone
        name TEXT NOT NULL,
        answers TEXT NOT NULL,                   -- [[question, answer], …]
        created_at INTEGER NOT NULL
    ) WITHOUT ROWID");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_conosci_quizzes_created ON conosci_quizzes(created_at)");
    $db->exec("CREATE TABLE IF NOT EXISTS conosci_plays (
        id INTEGER PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL,                  -- the name for comparing: one result for each name
        score INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (quiz_id, name_key)
    )");
}

/** v111: "Who wrote it?" (scritto, on the shared rooms): the match as JSON. */
function migrateV111(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS scritto_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/** v121: the spy game on one phone alone, a copy for the admin LIVE panel (spiaLocalSave in api/spia_lib.php). */
function migrateV121(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS spia_local (
        token_hash TEXT PRIMARY KEY,
        state TEXT NOT NULL,                     -- a room in the shape of spiaLiveView()
        updated_at INTEGER NOT NULL
    )");
}

/** v120: the kinds of notifications that come without a sound in the Android app (api/app_suoni_lib.php), separated by commas; NULL = never chosen. */
function migrateV120(PDO $db): void {
    addColumnIfMissing($db, 'accounts', 'app_silent', 'TEXT');
}

/** v119: the machines of the house and the alerts read back from ntfy (api/famiglia_lib.php). */
function migrateV119(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS machine_reports (
        name TEXT PRIMARY KEY,
        at INTEGER NOT NULL,
        data TEXT NOT NULL                       -- {battery, charging, jobs}
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS admin_alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,    -- the phones keep the last one they saw
        ntfy_id TEXT NOT NULL UNIQUE,
        at INTEGER NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        priority INTEGER NOT NULL
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS alert_sources (
        source TEXT PRIMARY KEY,                 -- hash of the ntfy address, which is a secret
        last_id TEXT,
        tried_at INTEGER NOT NULL
    )");
    addColumnIfMissing($db, 'app_devices', 'alert_seen', 'INTEGER');   // the last alert this phone was told about
}

/** v118: phones as Wii Remotes (pages/telecomando.php): the two messages with which a phone and the computer find each other. Deleted on delivery. */
function migrateV118(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS pad_signals (
        id INTEGER PRIMARY KEY,
        room TEXT NOT NULL,                      -- random, only in the QR code
        dev TEXT NOT NULL,                       -- who it is for
        sender TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_pad_signals_dev ON pad_signals (room, dev)');
}

/** v116: Secret Missions (missioni, on the shared rooms): the match as JSON. */
function migrateV117(PDO $db): void {
    // "Telefono senza fili" (telefono, on the shared rooms): the match as JSON, and one row per drawing. AUTOINCREMENT: the phones keep a drawing by its number
    $db->exec("CREATE TABLE IF NOT EXISTS telefono_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS telefono_draws (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id INTEGER NOT NULL,
        ops TEXT NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_telefono_draws ON telefono_draws (room_id)');
}

function migrateV116(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS missioni_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/** v115: predictions among friends (api/pronostici.php), deleted 180 days after the last change or the closing by retention.php. */
function migrateV115(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS pronostici_games (
        id TEXT PRIMARY KEY,                     -- the code of the link
        token_hash TEXT NOT NULL,                -- of the secret that stays on the phone of who made it
        title TEXT NOT NULL,
        questions TEXT NOT NULL,                 -- [{q, o: [answer, …], r: null | number of the right answer | -1 cancelled}, …]
        closes_at INTEGER,                       -- UTC; NULL = when who made it closes it
        changed_at INTEGER NOT NULL
    ) WITHOUT ROWID");
    $db->exec("CREATE TABLE IF NOT EXISTS pronostici_people (
        id INTEGER PRIMARY KEY,
        game_id TEXT NOT NULL,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL,                  -- the name for comparing
        picks TEXT NOT NULL,                     -- [number of the answer or null, …], one for each question
        secret_hash TEXT NOT NULL,               -- of the secret that lets that phone change it
        UNIQUE (game_id, name_key)
    )");
}

/** v114: two devices of one account that look for each other (api/device_send.php). The files never come here, only the two addresses, for two minutes at most. */
function migrateV114(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS send_devices (
        user_id INTEGER NOT NULL,
        dev TEXT NOT NULL,
        name TEXT NOT NULL,
        seen INTEGER NOT NULL,
        PRIMARY KEY (user_id, dev)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS send_signals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        dev TEXT NOT NULL,                       -- who it is for
        sender TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_send_signals_dev ON send_signals(user_id, dev)');
}

/** v113: the files of the desktop, for whoever keeps them on the account (api/desktop_files.php): one tree of text files as JSON. */
function migrateV113(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS desktop_files (
        user_id INTEGER PRIMARY KEY,
        rev INTEGER NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/** v112: the groups of the chat (api/groups.php). Tables of their own, never the ones of the rooms: what is in here must not reach the feed, the stream or the hub. */
function migrateV112(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS chat_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        owner_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_groups_owner ON chat_groups(owner_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS chat_group_members (
        group_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        added_by INTEGER,                        -- who added them, until they answer 'fine'
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_read_id INTEGER,                    -- NULL = never opened
        PRIMARY KEY (group_id, user_id)
    ) WITHOUT ROWID");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_group_members_user ON chat_group_members(user_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS chat_group_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        body TEXT NOT NULL,
        reply_to INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        changed_at INTEGER,                      -- ms, moves at every vote or reaction, like transmissions
        deleted_at DATETIME,
        reported_at INTEGER
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_group_messages ON chat_group_messages(group_id, id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_group_messages_user ON chat_group_messages(user_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_group_changed ON chat_group_messages(group_id, changed_at) WHERE changed_at IS NOT NULL');
    $db->exec('CREATE TABLE IF NOT EXISTS chat_group_polls (message_id INTEGER PRIMARY KEY, options TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS chat_group_poll_votes (message_id INTEGER NOT NULL, user_id INTEGER NOT NULL, choice INTEGER NOT NULL, PRIMARY KEY (message_id, user_id)) WITHOUT ROWID');
    $db->exec('CREATE TABLE IF NOT EXISTS chat_group_reactions (message_id INTEGER NOT NULL, user_id INTEGER NOT NULL, emoji TEXT NOT NULL, PRIMARY KEY (message_id, user_id, emoji)) WITHOUT ROWID');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_group_votes_user ON chat_group_poll_votes(user_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_group_reactions_user ON chat_group_reactions(user_id)');
    // whoever removes a message or a group (its author, the retention, a deleted account) removes these too
    $clean = 'DELETE FROM chat_group_polls WHERE message_id = old.id; DELETE FROM chat_group_poll_votes WHERE message_id = old.id; DELETE FROM chat_group_reactions WHERE message_id = old.id;';
    $db->exec("CREATE TRIGGER IF NOT EXISTS chat_group_removed AFTER UPDATE OF deleted_at ON chat_group_messages WHEN new.deleted_at IS NOT NULL BEGIN $clean END");
    $db->exec("CREATE TRIGGER IF NOT EXISTS chat_group_erased AFTER DELETE ON chat_group_messages BEGIN $clean END");
    $db->exec('CREATE TRIGGER IF NOT EXISTS chat_group_closed AFTER DELETE ON chat_groups BEGIN DELETE FROM chat_group_messages WHERE group_id = old.id; DELETE FROM chat_group_members WHERE group_id = old.id; END');
    // the notification "you were added" says the name of the group: it goes with the membership
    $db->exec("CREATE TRIGGER IF NOT EXISTS chat_group_left AFTER DELETE ON chat_group_members BEGIN DELETE FROM notifications WHERE user_id = old.user_id AND kind = 'gruppo' AND url = '/pages/chat.php#group/' || old.group_id; END");
    addColumnIfMissing($db, 'app_devices', 'group_seen', 'INTEGER');   // the last group message this phone was told about (api/app_notifiche.php)
}

/** v109: "Same wavelength" (onda, on the shared rooms): the match as JSON. */
function migrateV109(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS onda_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/** v108: "The trial" (processo, on the shared rooms): the match as JSON. */
function migrateV108(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS processo_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV105(PDO $db): void {
    addColumnIfMissing($db, 'turn_matches', 'seek', 'INTEGER NOT NULL DEFAULT 0');   // 1 = made by "find an opponent": anybody who looks for the same clock gets it
}

function migrateV104(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS chess_profiles (  -- one row per account that plays chess (api/scacchi.php)
        user_id INTEGER PRIMARY KEY,
        r INTEGER NOT NULL,                      -- Elo against people: the server works it out (scacchi_lib.php)
        n INTEGER NOT NULL DEFAULT 0,            -- rated matches, then won, drawn, lost
        w INTEGER NOT NULL DEFAULT 0,
        d INTEGER NOT NULL DEFAULT 0,
        l INTEGER NOT NULL DEFAULT 0,
        top INTEGER NOT NULL DEFAULT 0,
        h TEXT NOT NULL DEFAULT '[]',            -- the last 200 ratings
        data TEXT,                               -- what the page saves by itself: Elo against bots and problems, last games
        updated_at INTEGER NOT NULL
    )");
    addColumnIfMissing($db, 'turn_matches', 'clock', "TEXT NOT NULL DEFAULT ''");   // chess: '10+0', or '' = a week for each move
}

function migrateV103(PDO $db): void {
    // what the admin says about the card, for whoever writes it again; a row can hold a note and no mark
    addColumnIfMissing($db, 'vergogna_marks', 'note', "TEXT NOT NULL DEFAULT ''");
}

function migrateV102(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS vergogna_marks (   -- what the admin decided about a card of the site (lib/vergogna-q.json)
        kind TEXT NOT NULL,                      -- black | white
        card TEXT NOT NULL,                      -- its English text: a card that is written again has no mark
        mark TEXT NOT NULL,                      -- off = no longer dealt | look = to review
        PRIMARY KEY (kind, card)
    ) WITHOUT ROWID");
}

function migrateV101(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS vergogna_wins (    -- which white cards of the site make people laugh: totals only, nothing about who or where
        card TEXT PRIMARY KEY,                   -- its English text: a card that is written again starts from zero
        played INTEGER NOT NULL DEFAULT 0,
        won INTEGER NOT NULL DEFAULT 0,
        due REAL NOT NULL DEFAULT 0              -- the wins luck alone would give: one divided by the answers on the table, each time
    ) WITHOUT ROWID");
}

function migrateV100(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS game_opens (       -- how many times a game was opened in a day, by anybody: totals only, nothing about who
        game TEXT NOT NULL,
        day TEXT NOT NULL,
        n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (game, day)
    ) WITHOUT ROWID");
}

/** v99: the cards that people write in a room of "Cards Without Shame": played there at once, and in everybody's deck when an admin says yes
 *  (api/vergogna_carte.php). No name and no account is kept. told: the admins have had their notification. */
function migrateV99(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS vergogna_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id INTEGER NOT NULL,
        device_id INTEGER NOT NULL,
        kind TEXT NOT NULL,                      -- black | white
        text TEXT NOT NULL,
        lang TEXT NOT NULL,                      -- the language of who wrote it
        deck INTEGER NOT NULL DEFAULT 0,         -- 0 always | 1 news | 2 18+, chosen by the admin
        status TEXT NOT NULL DEFAULT 'new',      -- new | ok | no
        told INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_vergogna_cards_room ON vergogna_cards(room_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_vergogna_cards_status ON vergogna_cards(status, lang)');
}

/** v98 (97 was only ever on the test copy, without this table): "Cards Without Shame" (vergogna, on the shared rooms): the match as JSON. */
function migrateV98(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS vergogna_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/** v96: "Hide and seek in town" (nascondino, on the shared rooms): the match as JSON. It holds the last position of each phone, never a track;
 *  nascondinoWipe() takes the positions out (api/nascondino_lib.php). */
function migrateV96(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS nascondino_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

/** v95: the phones with the Android app that asked for notifications (api/app_notifiche.php; only the hash of their key);
 *  matches between two accounts played a turn at a time (api/partite_lib.php); flashcards of the class notes (api/flashcard.php). */
function migrateV95(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS app_devices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_app_devices_user ON app_devices(user_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS turn_matches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,                         -- TAVOLO_KINDS
        a_id INTEGER NOT NULL,                      -- who made the challenge
        b_id INTEGER,                               -- who got it; NULL = an open link, the first one who takes it
        code TEXT UNIQUE,                           -- the link, while it waits
        status TEXT NOT NULL DEFAULT 'wait',        -- wait, play, ended
        state TEXT,                                 -- the game of tavolo_lib.php; its seats are account ids
        turn_id INTEGER,                            -- who has to move
        version INTEGER NOT NULL DEFAULT 1,
        warned INTEGER NOT NULL DEFAULT 0,          -- the 'one day left' notification has gone out for this turn
        seen_a INTEGER NOT NULL DEFAULT 0,          -- when each one last had the board open
        seen_b INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        moved_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_turn_matches_a ON turn_matches(a_id, status)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_turn_matches_b ON turn_matches(b_id, status)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_turn_matches_moved ON turn_matches(status, moved_at)');
    $db->exec("CREATE TABLE IF NOT EXISTS flash_decks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,                   -- who made it: the only one who can change it
        subject_id INTEGER,
        title TEXT NOT NULL,
        shared INTEGER NOT NULL DEFAULT 0,          -- 1 = the class can study it too
        exam_date TEXT,                             -- a card comes back at least once more before this day
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_flash_decks_class ON flash_decks(class_id, user_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS flash_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        deck_id INTEGER NOT NULL,
        front TEXT NOT NULL,
        back TEXT NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_flash_cards_deck ON flash_cards(deck_id)');
    // where each person is with each card: no row = never seen
    $db->exec("CREATE TABLE IF NOT EXISTS flash_progress (
        user_id INTEGER NOT NULL,
        card_id INTEGER NOT NULL,
        box INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, card_id)
    ) WITHOUT ROWID");
}

/** v94: the achievements an account has earned (list and rules: api/profilo_lib.php). Written once, with the date. */
function migrateV94(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS achievements (
        user_id INTEGER NOT NULL,
        achievement TEXT NOT NULL,
        earned_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, achievement)
    ) WITHOUT ROWID");
}

/** v90: roulette (play chips of an account and its spins; the UNIQUE play id is what stops a spin sent twice from paying twice);
 *  the measures of the public status page (api/stato_lib.php), one row per day and part; the last weather results (api/meteo.php). */
function migrateV90(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS roulette_accounts (
        user_id INTEGER PRIMARY KEY,
        chips INTEGER NOT NULL,
        refill_day TEXT NOT NULL DEFAULT '',        -- the last day of the free refill
        full_hits INTEGER NOT NULL DEFAULT 0        -- winning bets on one number (an achievement)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS roulette_spins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        play_id TEXT NOT NULL,
        bets TEXT NOT NULL,                         -- {spot: chips}
        number INTEGER NOT NULL,
        staked INTEGER NOT NULL,
        paid INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (user_id, play_id)
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_roulette_spins_user ON roulette_spins(user_id)');   // the last numbers, by id
    $db->exec("CREATE TABLE IF NOT EXISTS status_days (
        day TEXT NOT NULL,
        part TEXT NOT NULL,                         -- site | chat | games | notes | mail
        ok INTEGER NOT NULL DEFAULT 0,              -- measures of that day that found it working, and not
        bad INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, part)
    ) WITHOUT ROWID");
    $db->exec("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('status_measured', '0')");   // when the last measure was made
    $db->exec("CREATE TABLE IF NOT EXISTS weather_cache (
        key TEXT PRIMARY KEY,                       -- language:city
        body TEXT NOT NULL,
        at INTEGER NOT NULL
    )");
}

/**
 * v93: profiles. profile_vis: '' = never chosen (name, month of registration and bio, already public), 'none' = nobody, 'users' = everything but the reading.
 * room_months counts the matches played in the rooms by an account: only the month is kept, never the hour. It starts empty: 'room_stats_since' says from when.
 */
function migrateV93(PDO $db): void {
    addColumnIfMissing($db, 'accounts', 'profile_vis', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing($db, 'accounts', 'profile_books', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing($db, 'spia_devices', 'user_id', 'INTEGER NULL');   // the account signed in on that phone; the row goes away with the room
    $db->exec("CREATE TABLE IF NOT EXISTS room_months (
        user_id INTEGER NOT NULL,
        month TEXT NOT NULL,                             -- YYYY-MM
        game TEXT NOT NULL,
        played INTEGER NOT NULL DEFAULT 0,
        won INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, month, game)
    ) WITHOUT ROWID");
    $db->prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('room_stats_since', :t)")->execute([':t' => (string)time()]);
    $db->exec('CREATE INDEX IF NOT EXISTS idx_transmissions_user ON transmissions(user_id, created_at)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_guestbook_user ON guestbook(user_id)');
}

function migrateV92(PDO $db): void {
    // practice tests of the class notes: one row per test, only its owner reads it. items holds the right answers: never sent before the delivery
    $db->exec("CREATE TABLE IF NOT EXISTS exam_sims (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        class_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        minutes INTEGER NOT NULL,
        items TEXT NOT NULL,
        answers TEXT NOT NULL DEFAULT '{}',
        result TEXT NOT NULL DEFAULT '{}',
        grade REAL,
        state TEXT NOT NULL DEFAULT 'open',              -- open, to_grade, grading, failed, done
        started_at INTEGER NOT NULL,
        ends_at INTEGER NOT NULL,
        submitted_at INTEGER,
        grading_at INTEGER
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_exam_sims ON exam_sims(user_id, class_id)');
    $db->exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_sims_open ON exam_sims(user_id, class_id) WHERE state = 'open'");   // one running test per person and class
}

function migrateV88(PDO $db): void {
    // "Disegna e indovina" (disegna, on the shared rooms): the match as JSON (the word included), and the drawing in batches of strokes, so that a
    // phone asks only for those it has not got yet. AUTOINCREMENT: the number of a deleted batch must not come back (the phones count from it)
    $db->exec("CREATE TABLE IF NOT EXISTS disegna_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        beat INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS disegna_strokes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id INTEGER NOT NULL,
        turn INTEGER NOT NULL,
        pts INTEGER NOT NULL,
        ops TEXT NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_disegna_strokes ON disegna_strokes (room_id, turn, id)');
}

function migrateV87(PDO $db): void {
    // "Table for two" (tavolo, on the shared rooms: tic-tac-toe, Connect Four, Memory, draughts): the whole match state as JSON, like navale_games
    $db->exec("CREATE TABLE IF NOT EXISTS tavolo_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV86(PDO $db): void {
    // private messages: a message its author deleted (the row stays, the text is gone for both)
    addColumnIfMissing($db, 'dm_messages', 'deleted_at', 'DATETIME');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_dm_deleted ON dm_messages(deleted_at) WHERE deleted_at IS NOT NULL');
    // end-to-end encryption (js/dm-cifra.js): the body is ciphertext when from_key is set. dm_keys: the last row of a person is their key, active = encryption on;
    // of the older ones only the public half stays, so the other person can still read the old messages
    addColumnIfMissing($db, 'dm_messages', 'from_key', 'INTEGER');
    addColumnIfMissing($db, 'dm_messages', 'to_key', 'INTEGER');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_dm_sealed ON dm_messages(sender_id, recipient_id) WHERE from_key IS NOT NULL');
    $db->exec('CREATE TABLE IF NOT EXISTS dm_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        public_key TEXT NOT NULL,
        wrapped TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_dm_keys_user ON dm_keys(user_id, id)');
}

function migrateV85(PDO $db): void {
    // chat: quotes, polls (the question is the message itself) and reactions. changed_at (ms) moves at every vote or reaction: the PHP stream follows it
    addColumnIfMissing($db, 'transmissions', 'reply_to', 'INTEGER');
    addColumnIfMissing($db, 'transmissions', 'changed_at', 'INTEGER');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_transmissions_changed ON transmissions(changed_at) WHERE changed_at IS NOT NULL');
    $db->exec('CREATE TABLE IF NOT EXISTS chat_polls (message_id INTEGER PRIMARY KEY, options TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS chat_poll_votes (
        message_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        choice INTEGER NOT NULL,
        PRIMARY KEY (message_id, user_id)
    ) WITHOUT ROWID');
    $db->exec('CREATE TABLE IF NOT EXISTS chat_reactions (
        message_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        emoji TEXT NOT NULL,
        PRIMARY KEY (message_id, user_id, emoji)
    ) WITHOUT ROWID');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_votes_user ON chat_poll_votes(user_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_chat_reactions_user ON chat_reactions(user_id)');
    // whoever removes a message (an admin, the retention, a deleted account) removes these too
    $clean = 'DELETE FROM chat_polls WHERE message_id = old.id; DELETE FROM chat_poll_votes WHERE message_id = old.id; DELETE FROM chat_reactions WHERE message_id = old.id;';
    $db->exec("CREATE TRIGGER IF NOT EXISTS chat_removed AFTER UPDATE OF is_deleted ON transmissions WHEN new.is_deleted = 1 BEGIN $clean END");
    $db->exec("CREATE TRIGGER IF NOT EXISTS chat_erased AFTER DELETE ON transmissions BEGIN $clean END");
}

function migrateV84(PDO $db): void {
    // "Battaglia navale" (navale, on the shared rooms): the whole match state as JSON (both fleets included), like dadi_games
    $db->exec("CREATE TABLE IF NOT EXISTS navale_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV83(PDO $db): void {
    // "Dadi bugiardi" (dadi, on the shared rooms): the whole match state as JSON (the hidden dice included), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS dadi_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV82(PDO $db): void {
    // poker: when the page of a person last asked for the table (NULL for the bots); who is at a table now counts from now
    addColumnIfMissing($db, 'poker_players', 'last_seen', 'INTEGER');
    $db->exec("UPDATE poker_players SET last_seen = CAST(strftime('%s', 'now') AS INTEGER) WHERE is_bot = 0");
}

/**
 * The search index of the class notes, rebuilt so that a change touches only its own row: the row number says what it is (id * 3 for an item,
 * + 1 for a file, + 2 for a document) and subject and day are read from the real tables. Before, every change of a note read the whole
 * index (seconds, with the write lock of the site) and moving a note wrote its text again.
 */
function migrateV81(PDO $db): void {
    foreach (['items', 'files', 'docs'] as $t) foreach (['ai', 'au', 'ad'] as $e) $db->exec("DROP TRIGGER IF EXISTS fts_{$t}_$e");
    $db->exec('DROP TABLE IF EXISTS notes_fts');
    $db->exec("CREATE VIRTUAL TABLE notes_fts USING fts5(title, body, class_id UNINDEXED, kind UNINDEXED, tokenize = 'unicode61 remove_diacritics 2')");
    foreach ([
        ['items', 'class_items', 0, 'item', 'title', 'body', '1'],
        ['files', 'class_item_files', 1, 'file', 'original_name', 'text', '1'],
        ['docs', 'class_docs', 2, 'doc', 'title', 'content', "x.status = 'ok' AND x.kind IN ('lezione', 'completo', 'riassunto', 'preparazione', 'domande')"],
    ] as [$t, $table, $n, $kind, $title, $body, $if]) {
        $add = fn(string $row, string $from) => "INSERT INTO notes_fts (rowid, title, body, class_id, kind) SELECT $row.id * 3 + $n, $row.$title, $row.$body, $row.class_id, '$kind' $from
                 WHERE LENGTH(TRIM(COALESCE($row.$body, ''))) > 0 AND " . str_replace('x.', "$row.", $if);
        $of = "$title, $body" . ($t === 'docs' ? ', status, kind' : '');
        $db->exec("CREATE TRIGGER fts_{$t}_ai AFTER INSERT ON $table BEGIN " . $add('new', '') . '; END');
        $db->exec("CREATE TRIGGER fts_{$t}_au AFTER UPDATE OF $of ON $table BEGIN DELETE FROM notes_fts WHERE rowid = old.id * 3 + $n; " . $add('new', '') . '; END');
        $db->exec("CREATE TRIGGER fts_{$t}_ad AFTER DELETE ON $table BEGIN DELETE FROM notes_fts WHERE rowid = old.id * 3 + $n; END");
        $db->exec($add('t', "FROM $table t"));
    }
}

function migrateV80(PDO $db): void {
    // guests blocked from writing for some hours: by connection (IPv4 address or IPv6 /64), because a guest gets a new name with a new session
    $db->exec("CREATE TABLE IF NOT EXISTS guest_bans (
        net TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        until INTEGER NOT NULL
    )");
    // reported to the administrators (api/report.php); who reported is not stored
    addColumnIfMissing($db, 'transmissions', 'reported_at', 'INTEGER');
    addColumnIfMissing($db, 'guestbook', 'reported_at', 'INTEGER');
}

function migrateV79(PDO $db): void {
    // poker: who has already acted in the current betting round (a round ends when every live player has acted and the bets are level)
    addColumnIfMissing($db, 'poker_players', 'has_acted', 'INTEGER NOT NULL DEFAULT 0');
}

function migrateV78(PDO $db): void {
    // webmail: the original source (raw MIME, up to 1 MB) of a received message, for the "Source" button
    addColumnIfMissing($db, 'mail_inbox', 'raw', "TEXT NOT NULL DEFAULT ''");
}

function migrateV77(PDO $db): void {
    // Wikisprint with friends (game "catena" on the shared rooms of spia.php): the whole match state as JSON, like bandiere_games
    $db->exec("CREATE TABLE IF NOT EXISTS catena_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV76(PDO $db): void {
    // webmail: writing to addresses outside the site is the admin's, plus the people the admin allows (accounts.can_mail_out)
    addColumnIfMissing($db, 'accounts', 'can_mail_out', 'INTEGER NOT NULL DEFAULT 0');
}

function migrateV75(PDO $db): void {
    // the hardware-hunter page (pages/hunter.php): admin, plus the people the admin allows (accounts.can_use_hunter)
    addColumnIfMissing($db, 'accounts', 'can_use_hunter', 'INTEGER NOT NULL DEFAULT 0');
}

function migrateV74(PDO $db): void {
    // "Self-destructing secret" (api/segreto.php): only what the browser encrypted (base64url ciphertext, iv, PBKDF2 salt when there is
    // a passphrase); the key never reaches the server. burn_hash = sha256 of the creator's delete token. Rows go on first read or expiry.
    $db->exec("CREATE TABLE IF NOT EXISTS secrets (
        id TEXT PRIMARY KEY,
        ct TEXT NOT NULL,
        iv TEXT NOT NULL,
        salt TEXT,
        burn_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_secrets_expires ON secrets(expires_at)');
}

function migrateV71(PDO $db): void {
    // dialect dictionary: words and sayings sent by the users (audio bytes are files in data/dialect_audio/, never under public/)
    $db->exec("CREATE TABLE IF NOT EXISTS dialect_words (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dialect TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'word',          -- word | phrase
        term TEXT NOT NULL,
        meaning_it TEXT NOT NULL,
        example TEXT NOT NULL DEFAULT '',
        term_norm TEXT NOT NULL DEFAULT '',         -- lower case, no accents: search and duplicates
        meaning_norm TEXT NOT NULL DEFAULT '',
        example_norm TEXT NOT NULL DEFAULT '',
        audio_file TEXT,
        audio_mime TEXT,
        audio_ms INTEGER NOT NULL DEFAULT 0,
        author_id INTEGER,                          -- NULL = the site's own entries
        status TEXT NOT NULL DEFAULT 'pending',     -- pending | approved | rejected
        reports INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        decided_at INTEGER NOT NULL DEFAULT 0
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_dialect_words_list ON dialect_words(status, dialect, term_norm)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_dialect_words_author ON dialect_words(author_id, status)');
    $db->exec('CREATE TABLE IF NOT EXISTS dialect_reports (
        word_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        PRIMARY KEY (word_id, user_id)
    )');
    require_once __DIR__ . '/dialetti_lib.php';
    dialectSeed($db);
}

function migrateV70(PDO $db): void {
    // passkeys (WebAuthn): one row per device key; only the PUBLIC key is kept, so a database leak cannot sign anybody in
    $db->exec("CREATE TABLE IF NOT EXISTS passkeys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        cred_id TEXT NOT NULL UNIQUE,       -- credential id, base64url
        public_key TEXT NOT NULL,           -- PEM
        sign_count INTEGER NOT NULL DEFAULT 0,
        name TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        last_used INTEGER NOT NULL DEFAULT 0
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id)');
}

function migrateV69(PDO $db): void {
    // "Nomi, cose, città" (nomi, on the shared rooms): the whole match state as JSON (the answers of the open round included), like dieci_games
    $db->exec("CREATE TABLE IF NOT EXISTS nomi_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV68(PDO $db): void {
    // personal mail: a signature per address, Cc / Bcc lines, one colour label per message
    addColumnIfMissing($db, 'mail_addresses', 'signature', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing($db, 'mail_inbox', 'cc_addr', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing($db, 'mail_inbox', 'bcc_addr', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing($db, 'mail_inbox', 'label', "TEXT NOT NULL DEFAULT ''");
}

function migrateV67(PDO $db): void {
    // attachments of the personal mail (the bytes are files in data/mail_files/)
    $db->exec("CREATE TABLE IF NOT EXISTS mail_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER NOT NULL,
        message_id INTEGER,                 -- mail_inbox.id
        queue_id INTEGER,                   -- mail_queue.id (outgoing, until it is sent)
        name TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT '',
        size INTEGER NOT NULL,
        stored TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_files_msg ON mail_files(message_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_files_queue ON mail_files(queue_id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_files_acc ON mail_files(account_id)');
}

function migrateV66(PDO $db): void {
    // addresses people wrote to, kept per account AND per own address (address_id): the "To" field suggests them next time
    $db->exec("CREATE TABLE IF NOT EXISTS mail_contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER NOT NULL,
        address_id INTEGER NOT NULL,
        email TEXT NOT NULL,
        uses INTEGER NOT NULL DEFAULT 1,
        last_used INTEGER NOT NULL,
        UNIQUE (account_id, address_id, email)
    )");
}

function migrateV65(PDO $db): void {
    // Temporary public mailboxes (tempmail): no account. The secret token is kept only as a hash; boxes and their messages expire.
    $db->exec("CREATE TABLE IF NOT EXISTS temp_boxes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        local_part TEXT NOT NULL UNIQUE,
        token_hash TEXT NOT NULL,
        pow_nonce TEXT NOT NULL UNIQUE,                -- a solved challenge works once
        created_at INTEGER NOT NULL,
        born_at INTEGER NOT NULL,                      -- extending never goes past born_at + TEMPMAIL_MAX_LIFE
        expires_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_temp_boxes_exp ON temp_boxes(expires_at)');
    $db->exec("CREATE TABLE IF NOT EXISTS temp_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        box_id INTEGER NOT NULL,
        from_addr TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_temp_messages_box ON temp_messages(box_id, id)');
}

function migrateV64(PDO $db): void {
    // Personal mailboxes: addresses on the site domain (made by the admin), and every account's messages (inbox, sent, drafts, trash)
    $db->exec("CREATE TABLE IF NOT EXISTS mail_addresses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        local_part TEXT NOT NULL UNIQUE COLLATE NOCASE,
        account_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_addresses_account ON mail_addresses(account_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS mail_inbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER NOT NULL,
        folder TEXT NOT NULL DEFAULT 'inbox',          -- inbox | sent | draft | trash
        prev_folder TEXT NOT NULL DEFAULT '',          -- where a trashed message goes back to
        from_addr TEXT NOT NULL DEFAULT '',
        to_addr TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        is_read INTEGER NOT NULL DEFAULT 0,
        is_starred INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_inbox_acc ON mail_inbox(account_id, folder, id)');
    addColumnIfMissing($db, 'mail_queue', 'from_email', "TEXT NOT NULL DEFAULT ''");   // a person's own address as the sender
}

function migrateV63(PDO $db): void {
    // the e-mail box is for the admin and for the people the admin allows (accounts.can_use_mail)
    addColumnIfMissing($db, 'accounts', 'can_use_mail', 'INTEGER NOT NULL DEFAULT 0');
}

function migrateV62(PDO $db): void {
    // "Scommessa tra amici" (scommessa, on the shared rooms): the whole match state as JSON (chips, the open challenge, the secret votes), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS scommessa_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV61(PDO $db): void {
    // "10 su 10, ma…" (dieci, on the shared rooms): the whole match state as JSON (the authors of the sentences included), like bomba_games
    $db->exec("CREATE TABLE IF NOT EXISTS dieci_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV50(PDO $db): void {
    // "La bomba" (bomba, on the shared rooms): the whole match state as JSON (the hidden fuse included), like preferiresti_games
    $db->exec("CREATE TABLE IF NOT EXISTS bomba_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV49(PDO $db): void {
    // "Preferiresti…?" (preferiresti, on the shared rooms): the whole match state as JSON, like probabile_games
    $db->exec("CREATE TABLE IF NOT EXISTS preferiresti_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV48(PDO $db): void {
    // "Chi è più probabile che…" (probabile, on the shared rooms): the whole match state as JSON, like botola_games
    $db->exec("CREATE TABLE IF NOT EXISTS probabile_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV47(PDO $db): void {
    // Personal records of the solo games (private to the account, not a leaderboard): the best result per game and variant
    $db->exec("CREATE TABLE IF NOT EXISTS personal_records (
        user_id INTEGER NOT NULL,
        game TEXT NOT NULL,
        variant TEXT NOT NULL DEFAULT '',
        best INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, game, variant)
    )");
}

function migrateV46(PDO $db): void {
    // Library: highlights and notes, labels ("shelves") per account, reading time per day, and a file hash to spot duplicates
    $db->exec("CREATE TABLE IF NOT EXISTS book_highlights (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        book_id INTEGER NOT NULL,
        kind TEXT NOT NULL DEFAULT 'hl',
        location TEXT NOT NULL,
        text TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT 'yellow',
        percentage REAL NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_book_highlights ON book_highlights(user_id, book_id)');
    $db->exec("CREATE TABLE IF NOT EXISTS book_tags (
        user_id INTEGER NOT NULL,
        book_id INTEGER NOT NULL,
        tag TEXT NOT NULL,
        PRIMARY KEY (user_id, book_id, tag)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS reading_log (
        user_id INTEGER NOT NULL,
        day TEXT NOT NULL,
        seconds INTEGER NOT NULL DEFAULT 0,
        pages INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, day)
    )");
    addColumnIfMissing($db, 'books', 'file_sha1', "TEXT NOT NULL DEFAULT ''");
}

function migrateV45(PDO $db): void {
    // Botola (quiz on the shared rooms): the whole match state as JSON, like cucu_games
    $db->exec("CREATE TABLE IF NOT EXISTS botola_games (
        room_id INTEGER PRIMARY KEY,
        state TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    )");
}

function migrateV44(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS game_scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        game TEXT NOT NULL,
        variant TEXT NOT NULL DEFAULT '',
        score INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (user_id, game, variant)
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_game_scores_board ON game_scores(game, variant, score DESC)');
}

/** v42: where you are signed in: one row per signed-in browser (hash of the session id, a label, the country, dates; no IP). */
function migrateV42(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS account_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        sid_hash TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_account_sessions_user ON account_sessions(user_id)');
}

/** v43: "Parola del giorno" streak, stats and today's saved game for people with an account (api/parola.php), as JSON texts. */
function migrateV43(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS parola_stats (
        user_id INTEGER PRIMARY KEY,
        stats TEXT NOT NULL DEFAULT '{}',
        daily TEXT NOT NULL DEFAULT '{}',
        updated_at INTEGER NOT NULL
    )");
}

/** v41: two-step login (TOTP) for admins: the encrypted secret, whether it is on, the last accepted 30-second step, the hashed backup codes. */
function migrateV41(PDO $db): void {
    addColumnIfMissing($db, 'accounts', 'totp_secret', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing($db, 'accounts', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'totp_last_step', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'totp_backup', "TEXT NOT NULL DEFAULT ''");
}

function migrateV40(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS admin_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id INTEGER NOT NULL, admin_name TEXT NOT NULL,
        script TEXT NOT NULL, action TEXT NOT NULL DEFAULT '',
        target_user_id INTEGER, target_name TEXT NOT NULL DEFAULT '',
        detail TEXT NOT NULL DEFAULT '',                -- JSON of a short whitelist of fields: never texts, passwords or mail bodies
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_admin_log_time ON admin_log(id DESC)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_admin_log_target ON admin_log(target_user_id)');
    $db->exec('CREATE TABLE IF NOT EXISTS news_idea_votes (
        idea_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (idea_id, user_id)
    ) WITHOUT ROWID');
}

function migrateV39(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS news_ideas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',            -- new | considering | planned | done | declined
        reply TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_ideas_user ON news_ideas(user_id, id)');
}

function migrateV38(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS news_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL DEFAULT 'feature',          -- feature | fix | content | security | ops
        status TEXT NOT NULL DEFAULT 'doing',          -- planned | doing | done
        title_en TEXT NOT NULL DEFAULT '', title_it TEXT NOT NULL DEFAULT '',
        body_en TEXT NOT NULL DEFAULT '', body_it TEXT NOT NULL DEFAULT '',
        progress INTEGER,                              -- 0-100 or NULL (unknown)
        version TEXT NOT NULL DEFAULT '',              -- the site version it went live in
        is_public INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, done_at INTEGER
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_news_status ON news_items(status, updated_at)');
    $db->exec("CREATE TABLE IF NOT EXISTS news_updates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        text_en TEXT NOT NULL, text_it TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_news_updates ON news_updates(item_id, id)');
}

function migrateV37(PDO $db): void {
    $had = (bool)$db->query("SELECT 1 FROM pragma_table_info('accounts') WHERE name = 'lang'")->fetchColumn();
    addColumnIfMissing($db, 'accounts', 'lang', "TEXT NOT NULL DEFAULT 'en'");
    // the people who signed up before this were reading the Italian site: keep their notifications Italian until they choose
    if (!$had) $db->exec("UPDATE accounts SET lang = 'it'");
}

/** v30: a temporary link can be limited to a number of openings (0 = no limit). */
/** v33: the AI (Google Gemini) only reads the material of a class declared to have adult students only: the requester says so
 *  (adults_declared) and the representative can switch it on later (the students grow up). Classes that already existed keep it on. */
/** v36: the notes list (newest day first, 300 rows) read its rows through a temp sort of the whole class; this index serves the order. */
function migrateV36(PDO $db): void {
    $db->exec('CREATE INDEX IF NOT EXISTS idx_items_day ON class_items(class_id, lesson_date DESC, id DESC)');
}

/** v35: the e-mail box. An account may give an e-mail address (optional; verified by a link) and agree to site news;
 *  the admin writes messages (drafts / sent) and the site sends them through a queue (api/mailer.php). Nothing is sent
 *  unless MAIL_DRIVER is set in .env. */
function migrateV35(PDO $db): void {
    addColumnIfMissing($db, 'accounts', 'email', "TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing($db, 'accounts', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing($db, 'accounts', 'email_optin', 'INTEGER NOT NULL DEFAULT 0');       // agreed to site news (separate from the address)
    addColumnIfMissing($db, 'accounts', 'email_optin_at', 'INTEGER');                         // when: proof of consent
    $db->exec("CREATE TABLE IF NOT EXISTS mail_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        folder TEXT NOT NULL DEFAULT 'draft',          -- draft | sent
        subject TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        audience TEXT NOT NULL DEFAULT 'optin',        -- optin | supporters | test
        created_by INTEGER,
        recipients INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        sent_at INTEGER
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS mail_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message_id INTEGER,
        account_id INTEGER,
        to_email TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'bulk',             -- bulk | verify | test
        status TEXT NOT NULL DEFAULT 'pending',        -- pending | sent | failed
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        sent_at INTEGER
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_queue_status ON mail_queue(status, id)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_mail_queue_message ON mail_queue(message_id)');
}

/** v34: user names are unique regardless of case (no "Admin" next to "admin"). Skipped, not failed, if old accounts already clash:
 *  the registration check in login.php covers new ones anyway. */
function migrateV34(PDO $db): void {
    $clash = (int)$db->query('SELECT COUNT(*) FROM (SELECT 1 FROM accounts GROUP BY LOWER(username) HAVING COUNT(*) > 1)')->fetchColumn();
    if ($clash === 0) $db->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_username_nocase ON accounts(username COLLATE NOCASE)');
}

function migrateV33(PDO $db): void {
    addColumnIfMissing($db, 'school_classes', 'ai_allowed', 'INTEGER NOT NULL DEFAULT 1');
    addColumnIfMissing($db, 'school_classes', 'ai_adults_at', 'INTEGER');      // when someone declared "all adults" (NULL: before this rule)
    addColumnIfMissing($db, 'school_classes', 'ai_adults_by', 'INTEGER');      // who declared it
}

/** v32: people who donated (kept by the admin by hand: name as they want it shown, amount, optional account for the badge)
 *  and accounts that never see ads. No e-mail, no payment data: the donation services keep those. */
function migrateV32(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS donors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id INTEGER,
        display_name TEXT NOT NULL DEFAULT '',
        amount_cents INTEGER NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'EUR',
        donated_at TEXT NOT NULL,
        is_public INTEGER NOT NULL DEFAULT 0,
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
    )");
    $db->exec("CREATE INDEX IF NOT EXISTS idx_donors_account ON donors(account_id)");
    addColumnIfMissing($db, 'accounts', 'ads_free', 'INTEGER NOT NULL DEFAULT 0');
}

/** v31: daily counters of bot requests (see bots.php), shown on the statistics page. */
function migrateV31(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS bot_stats (
        day TEXT NOT NULL,
        kind TEXT NOT NULL,
        label TEXT NOT NULL,
        hits INTEGER NOT NULL DEFAULT 0,
        blocked INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, kind, label)
    ) WITHOUT ROWID");
}

function migrateV30(PDO $db): void {
    addColumnIfMissing($db, 'share_links', 'max_views', 'INTEGER NOT NULL DEFAULT 0');
}

/** v29: the example class (fake data, read-only for everybody, made by bin/appunti-demo.php). */
function migrateV29(PDO $db): void {
    addColumnIfMissing($db, 'school_classes', 'is_demo', 'INTEGER NOT NULL DEFAULT 0');
}

/** v28: the default desktop theme is now the monochrome one (accounts that never chose still have the old 'cyan' default). */
function migrateV28(PDO $db): void {
    $db->exec("UPDATE accounts SET theme = 'monochrome' WHERE theme IS NULL OR theme IN ('', 'cyan', 'light', 'sepia', 'dark', 'black', 'emerald', 'slate', 'classic')");
}

function migrateV27(PDO $db): void {
    // Temporary links to one piece of class material (a file, a study document, a note): the token is stored only as a hash
    $db->exec("CREATE TABLE IF NOT EXISTS share_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token_hash TEXT NOT NULL UNIQUE,
        class_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        ref_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        views INTEGER NOT NULL DEFAULT 0,
        revoked INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_share_user ON share_links(user_id, created_at)');
}

function migrateV26(PDO $db): void {
    // Material by date AND topic: which topic of the subject an upload belongs to (topic_manual = chosen by a person, never
    // changed by the automatic assignment), and which topic a study document is about (when its material is all of one topic)
    addColumnIfMissing($db, 'class_items', 'topic_id', 'INTEGER');
    addColumnIfMissing($db, 'class_items', 'topic_manual', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing($db, 'class_docs', 'topic_id', 'INTEGER');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_items_topic ON class_items(class_id, topic_id)');
}

function migrateV25(PDO $db): void {
    // How far each user got in a long document (index of the last heading passed), the same on phone and computer
    $db->exec("CREATE TABLE IF NOT EXISTS read_progress (
        user_id INTEGER NOT NULL,
        ref TEXT NOT NULL,
        idx INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, ref)
    )");
}

function migrateV24(PDO $db): void {
    // AI check of each upload: '' = not checked yet, 'auto' = the uploader asked the AI to decide the type, 'done' = checked
    addColumnIfMissing($db, 'class_items', 'ai_state', "TEXT NOT NULL DEFAULT ''");
    $db->exec("UPDATE class_items SET ai_state = 'done' WHERE ai_state = ''");   // what exists already is not checked retroactively
}

function migrateV23(PDO $db): void {
    // How many times a question of the review was answered wrongly ("you have been getting this one wrong for a while")
    addColumnIfMissing($db, 'review_cards', 'fails', 'INTEGER NOT NULL DEFAULT 0');
}

function migrateV22(PDO $db): void {
    // Change log of a class (who deleted, changed roles, removed members...): for the representative to look at
    $db->exec("CREATE TABLE IF NOT EXISTS class_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        user_id INTEGER,
        action TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_log ON class_log(class_id, id)');
}

function migrateV21(PDO $db): void {
    // "Quiz su misura": questions drawn from the class quizzes for one user; the answers stay on the server until the user answers
    $db->exec("CREATE TABLE IF NOT EXISTS custom_quizzes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        class_id INTEGER NOT NULL,
        subject_id INTEGER,
        items TEXT NOT NULL,
        answered TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_custom_quizzes ON custom_quizzes(user_id, created_at)');
}

function migrateV20(PDO $db): void {
    // Full-text search (SQLite FTS5, no AI) over the typed notes, the text of files (transcriptions, Word, slides) and the written
    // study documents. Triggers keep it up to date, so the code that writes the material does not have to know about it.
    $db->exec("CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(title, body, class_id UNINDEXED, kind UNINDEXED, ref UNINDEXED,
               subject_id UNINDEXED, lesson_date UNINDEXED, tokenize = 'unicode61 remove_diacritics 2')");
    $docKinds = "('lezione', 'completo', 'riassunto', 'preparazione', 'domande')";
    $db->exec("DROP TRIGGER IF EXISTS fts_items_ai"); $db->exec("DROP TRIGGER IF EXISTS fts_items_au"); $db->exec("DROP TRIGGER IF EXISTS fts_items_ad");
    $db->exec("DROP TRIGGER IF EXISTS fts_files_ai"); $db->exec("DROP TRIGGER IF EXISTS fts_files_au"); $db->exec("DROP TRIGGER IF EXISTS fts_files_ad");
    $db->exec("DROP TRIGGER IF EXISTS fts_docs_ai"); $db->exec("DROP TRIGGER IF EXISTS fts_docs_au"); $db->exec("DROP TRIGGER IF EXISTS fts_docs_ad");
    // typed notes of an item
    $db->exec("CREATE TRIGGER fts_items_ai AFTER INSERT ON class_items WHEN LENGTH(TRIM(new.body)) > 0 BEGIN
        INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) VALUES (new.title, new.body, new.class_id, 'item', 'i:' || new.id, new.subject_id, new.lesson_date); END");
    $db->exec("CREATE TRIGGER fts_items_au AFTER UPDATE ON class_items BEGIN
        DELETE FROM notes_fts WHERE ref = 'i:' || old.id;
        INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) SELECT new.title, new.body, new.class_id, 'item', 'i:' || new.id, new.subject_id, new.lesson_date WHERE LENGTH(TRIM(new.body)) > 0;
        UPDATE notes_fts SET subject_id = new.subject_id, lesson_date = new.lesson_date WHERE ref IN (SELECT 'f:' || id FROM class_item_files WHERE item_id = new.id); END");
    $db->exec("CREATE TRIGGER fts_items_ad AFTER DELETE ON class_items BEGIN DELETE FROM notes_fts WHERE ref = 'i:' || old.id; END");
    // text of a file
    $db->exec("CREATE TRIGGER fts_files_ai AFTER INSERT ON class_item_files WHEN new.text IS NOT NULL AND LENGTH(TRIM(new.text)) > 0 BEGIN
        INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date)
        SELECT new.original_name, new.text, new.class_id, 'file', 'f:' || new.id, i.subject_id, i.lesson_date FROM class_items i WHERE i.id = new.item_id; END");
    $db->exec("CREATE TRIGGER fts_files_au AFTER UPDATE OF text ON class_item_files BEGIN
        DELETE FROM notes_fts WHERE ref = 'f:' || old.id;
        INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date)
        SELECT new.original_name, new.text, new.class_id, 'file', 'f:' || new.id, i.subject_id, i.lesson_date FROM class_items i WHERE i.id = new.item_id AND new.text IS NOT NULL AND LENGTH(TRIM(new.text)) > 0; END");
    $db->exec("CREATE TRIGGER fts_files_ad AFTER DELETE ON class_item_files BEGIN DELETE FROM notes_fts WHERE ref = 'f:' || old.id; END");
    // written study documents
    $db->exec("CREATE TRIGGER fts_docs_ai AFTER INSERT ON class_docs WHEN new.kind IN $docKinds AND new.status = 'ok' BEGIN
        INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) VALUES (new.title, new.content, new.class_id, 'doc', 'd:' || new.id, new.subject_id, new.lesson_date); END");
    $db->exec("CREATE TRIGGER fts_docs_au AFTER UPDATE ON class_docs BEGIN
        DELETE FROM notes_fts WHERE ref = 'd:' || old.id;
        INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) SELECT new.title, new.content, new.class_id, 'doc', 'd:' || new.id, new.subject_id, new.lesson_date WHERE new.kind IN $docKinds AND new.status = 'ok'; END");
    $db->exec("CREATE TRIGGER fts_docs_ad AFTER DELETE ON class_docs BEGIN DELETE FROM notes_fts WHERE ref = 'd:' || old.id; END");
    // what exists already
    $db->exec("DELETE FROM notes_fts");
    $db->exec("INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) SELECT title, body, class_id, 'item', 'i:' || id, subject_id, lesson_date FROM class_items WHERE LENGTH(TRIM(body)) > 0");
    $db->exec("INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) SELECT f.original_name, f.text, f.class_id, 'file', 'f:' || f.id, i.subject_id, i.lesson_date
               FROM class_item_files f JOIN class_items i ON i.id = f.item_id WHERE f.text IS NOT NULL AND LENGTH(TRIM(f.text)) > 0");
    $db->exec("INSERT INTO notes_fts (title, body, class_id, kind, ref, subject_id, lesson_date) SELECT title, content, class_id, 'doc', 'd:' || id, subject_id, lesson_date FROM class_docs WHERE kind IN $docKinds AND status = 'ok'");
}

function migrateV19(PDO $db): void {
    // Scoreboard. The answers of a quiz are judged by the server and kept (first try only); points go in score_events so
    // that a member who leaves the scoreboard can have all of theirs deleted in one go.
    $db->exec("CREATE TABLE IF NOT EXISTS quiz_answers (
        user_id INTEGER NOT NULL,
        doc_id INTEGER NOT NULL,
        q_index INTEGER NOT NULL,
        class_id INTEGER NOT NULL,
        choice INTEGER NOT NULL,
        correct INTEGER NOT NULL,
        points INTEGER NOT NULL DEFAULT 0,
        answered_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, doc_id, q_index)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS quiz_seen (
        user_id INTEGER NOT NULL,
        doc_id INTEGER NOT NULL,
        seen_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, doc_id)
    )");
    $db->exec("CREATE TABLE IF NOT EXISTS score_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        points INTEGER NOT NULL,
        ref TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_score_class ON score_events(class_id, created_at)');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_score_user ON score_events(class_id, user_id)');
}

function migrateV18(PDO $db): void {
    // Fingerprint (sha256) of each uploaded file: the same file sent twice to a class is recognised and not stored again
    addColumnIfMissing($db, 'class_item_files', 'sha256', "TEXT NOT NULL DEFAULT ''");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_item_files_hash ON class_item_files(class_id, sha256)');
}

function migrateV17(PDO $db): void {
    // Topics of a subject: from a day to a day (end NULL = still being explained). 'proposed' = suggested by the AI.
    $db->exec("CREATE TABLE IF NOT EXISTS class_topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT,
        status TEXT NOT NULL DEFAULT 'ok',
        author_id INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_topics ON class_topics(class_id, subject_id, start_date)');
    // Topics of the period that a test does NOT cover (unticked in the calendar)
    addColumnIfMissing($db, 'class_events', 'topics_off', "TEXT NOT NULL DEFAULT '[]'");
    $db->exec("CREATE TABLE IF NOT EXISTS class_homework (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        body TEXT NOT NULL,
        author_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_homework ON class_homework(class_id, due_date)');
    // Days (or single hours) without lessons: holidays, strikes, trips, absent teacher
    $db->exec("CREATE TABLE IF NOT EXISTS class_days_off (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        date_from TEXT NOT NULL,
        date_to TEXT NOT NULL,
        period INTEGER,
        reason TEXT NOT NULL DEFAULT '',
        author_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_days_off ON class_days_off(class_id, date_from, date_to)');
    // Oral-exam turns: who is examined on which day; the class keeps one order (template) used for every subject
    $db->exec("CREATE TABLE IF NOT EXISTS class_turns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        turn_date TEXT NOT NULL,
        user_ids TEXT NOT NULL DEFAULT '[]',
        note TEXT NOT NULL DEFAULT '',
        notified_at INTEGER,
        author_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_turns ON class_turns(class_id, turn_date)');
    addColumnIfMissing($db, 'school_classes', 'turn_order', "TEXT NOT NULL DEFAULT '[]'");
    // Board: announcements, things the AI is not sure about, proposals to confirm
    $db->exec("CREATE TABLE IF NOT EXISTS class_board (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        class_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        data TEXT NOT NULL DEFAULT '{}',
        user_id INTEGER,
        status TEXT NOT NULL DEFAULT 'open',
        pinned INTEGER NOT NULL DEFAULT 0,
        author_id INTEGER,
        created_at INTEGER NOT NULL
    )");
    $db->exec('CREATE INDEX IF NOT EXISTS idx_class_board ON class_board(class_id, status, created_at)');
    // Settings: of the class (scoreboard, missing notes, weekly digest) and of each member (notifications, uploads)
    addColumnIfMissing($db, 'school_classes', 'settings', "TEXT NOT NULL DEFAULT '{}'");
    addColumnIfMissing($db, 'class_members', 'settings', "TEXT NOT NULL DEFAULT '{}'");
}

/** Runs pending migrations once, under an exclusive lock. */
function runMigrations(PDO $db): void {
    $db->exec('BEGIN IMMEDIATE');
    try {
        $current = (int)$db->query('PRAGMA user_version')->fetchColumn();
        if ($current < 1) {
            migrateV1($db);
        }
        if ($current < 2) {
            migrateV2($db);
        }
        if ($current < 3) {
            migrateV3($db);
        }
        if ($current < 4) {
            migrateV4($db);
        }
        if ($current < 5) {
            migrateV5($db);
        }
        if ($current < 6) {
            migrateV6($db);
        }
        if ($current < 7) {
            migrateV7($db);
        }
        if ($current < 8) {
            migrateV8($db);
        }
        if ($current < 9) {
            migrateV9($db);
        }
        if ($current < 10) {
            migrateV10($db);
        }
        if ($current < 11) {
            migrateV11($db);
        }
        if ($current < 12) {
            migrateV12($db);
        }
        if ($current < 13) {
            migrateV13($db);
        }
        if ($current < 14) {
            migrateV14($db);
        }
        if ($current < 15) {
            migrateV15($db);
        }
        if ($current < 16) {
            migrateV16($db);
        }
        if ($current < 17) {
            migrateV17($db);
        }
        if ($current < 18) {
            migrateV18($db);
        }
        if ($current < 19) {
            migrateV19($db);
        }
        if ($current < 20) {
            migrateV20($db);
        }
        if ($current < 21) {
            migrateV21($db);
        }
        if ($current < 22) {
            migrateV22($db);
        }
        if ($current < 23) {
            migrateV23($db);
        }
        if ($current < 24) {
            migrateV24($db);
        }
        if ($current < 25) {
            migrateV25($db);
        }
        if ($current < 26) {
            migrateV26($db);
        }
        if ($current < 27) {
            migrateV27($db);
        }
        if ($current < 28) {
            migrateV28($db);
        }
        if ($current < 29) {
            migrateV29($db);
        }
        if ($current < 30) {
            migrateV30($db);
        }
        if ($current < 31) {
            migrateV31($db);
        }
        if ($current < 32) {
            migrateV32($db);
        }
        if ($current < 33) {
            migrateV33($db);
        }
        if ($current < 34) {
            migrateV34($db);
        }
        if ($current < 35) {
            migrateV35($db);
        }
        if ($current < 36) {
            migrateV36($db);
        }
        if ($current < 37) {
            migrateV37($db);
        }
        if ($current < 38) {
            migrateV38($db);
        }
        if ($current < 39) {
            migrateV39($db);
        }
        if ($current < 40) {
            migrateV40($db);
        }
        if ($current < 41) {
            migrateV41($db);
        }
        if ($current < 42) {
            migrateV42($db);
        }
        if ($current < 43) {
            migrateV43($db);
        }
        if ($current < 44) {
            migrateV44($db);
        }
        if ($current < 45) {
            migrateV45($db);
        }
        if ($current < 46) {
            migrateV46($db);
        }
        if ($current < 47) {
            migrateV47($db);
        }
        if ($current < 48) {
            migrateV48($db);
        }
        if ($current < 49) {
            migrateV49($db);
        }
        if ($current < 50) {
            migrateV50($db);
        }
        if ($current < 51) {
            migrateV51($db);
        }
        if ($current < 52) {
            migrateV52($db);
        }
        if ($current < 53) {
            migrateV53($db);
        }
        if ($current < 54) {
            migrateV54($db);
        }
        if ($current < 55) {
            migrateV55($db);
        }
        if ($current < 56) {
            migrateV56($db);
        }
        if ($current < 57) {
            migrateV57($db);
        }
        if ($current < 58) {
            migrateV58($db);
        }
        if ($current < 59) {
            migrateV59($db);
        }
        if ($current < 60) {
            migrateV60($db);
        }
        if ($current < 61) {
            migrateV61($db);
        }
        if ($current < 62) {
            migrateV62($db);
        }
        if ($current < 63) {
            migrateV63($db);
        }
        if ($current < 64) {
            migrateV64($db);
        }
        if ($current < 65) {
            migrateV65($db);
        }
        if ($current < 66) {
            migrateV66($db);
        }
        if ($current < 67) {
            migrateV67($db);
        }
        if ($current < 68) {
            migrateV68($db);
        }
        if ($current < 69) {
            migrateV69($db);
        }
        if ($current < 70) {
            migrateV70($db);
        }
        if ($current < 71) {
            migrateV71($db);
        }
        if ($current < 72) {
            migrateV72($db);
        }
        if ($current < 73) {
            migrateV73($db);
        }
        if ($current < 74) {
            migrateV74($db);
        }
        if ($current < 75) {
            migrateV75($db);
        }
        if ($current < 76) {
            migrateV76($db);
        }
        if ($current < 77) {
            migrateV77($db);
        }
        if ($current < 78) {
            migrateV78($db);
        }
        if ($current < 79) {
            migrateV79($db);
        }
        if ($current < 80) {
            migrateV80($db);
        }
        if ($current < 81) {
            migrateV81($db);
        }
        if ($current < 82) {
            migrateV82($db);
        }
        if ($current < 83) {
            migrateV83($db);
        }
        if ($current < 84) {
            migrateV84($db);
        }
        if ($current < 85) {
            migrateV85($db);
        }
        if ($current < 86) {
            migrateV86($db);
        }
        if ($current < 87) {
            migrateV87($db);
        }
        if ($current < 88) {
            migrateV88($db);
        }
        if ($current < 90) {
            migrateV90($db);
        }
        if ($current < 91) {
            migrateV91($db);
        }
        if ($current < 92) {
            migrateV92($db);
        }
        if ($current < 93) {
            migrateV93($db);
        }
        if ($current < 94) {
            migrateV94($db);
        }
        if ($current < 95) {
            migrateV95($db);
        }
        if ($current < 96) {
            migrateV96($db);
        }
        if ($current < 98) {
            migrateV98($db);
        }
        if ($current < 99) {
            migrateV99($db);
        }
        if ($current < 100) {
            migrateV100($db);
        }
        if ($current < 101) {
            migrateV101($db);
        }
        if ($current < 102) {
            migrateV102($db);
        }
        if ($current < 103) {
            migrateV103($db);
        }
        if ($current < 104) {
            migrateV104($db);
        }
        if ($current < 105) {
            migrateV105($db);
        }
        if ($current < 106) {
            migrateV106($db);
        }
        if ($current < 107) {
            migrateV107($db);
        }
        if ($current < 108) {
            migrateV108($db);
        }
        if ($current < 109) {
            migrateV109($db);
        }
        if ($current < 110) {
            migrateV110($db);
        }
        if ($current < 111) {
            migrateV111($db);
        }
        if ($current < 112) {
            migrateV112($db);
        }
        if ($current < 113) {
            migrateV113($db);
        }
        if ($current < 114) {
            migrateV114($db);
        }
        if ($current < 115) {
            migrateV115($db);
        }
        if ($current < 116) {
            migrateV116($db);
        }
        if ($current < 117) {
            migrateV117($db);
        }
        if ($current < 118) {
            migrateV118($db);
        }
        if ($current < 119) {
            migrateV119($db);
        }
        if ($current < 120) {
            migrateV120($db);
        }
        if ($current < 121) {
            migrateV121($db);
        }
        $db->exec('PRAGMA user_version = ' . DB_SCHEMA_VERSION);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        try { $db->exec('ROLLBACK'); } catch (Throwable $ignored) { /* no active transaction */ }
        throw $e;
    }
}

/**
 * fetch() and fetchColumn() read ONE row and end the read (for more rows: fetchAll() or foreach). A read left open keeps the connection on
 * an old picture of the database, and the next write fails at once with "database is locked" if anybody else wrote in the meantime.
 */
class OneRowStatement extends PDOStatement {
    public function fetch(int $mode = PDO::FETCH_DEFAULT, int $cursorOrientation = PDO::FETCH_ORI_NEXT, int $cursorOffset = 0): mixed {
        $row = parent::fetch($mode, $cursorOrientation, $cursorOffset);
        $this->closeCursor();
        return $row;
    }
    public function fetchColumn(int $column = 0): mixed {
        $value = parent::fetchColumn($column);
        $this->closeCursor();
        return $value;
    }
}

/**
 * The database connection of this request: opened once and shared (opening costs ~1.7 ms, a query costs microseconds).
 * $dedicated = true gives a separate connection of its own: only the rate limiter uses it, so its short write
 * transactions never run on the connection of a caller that may have a read still open.
 */
function getDbConnection(bool $dedicated = false) {
    static $shared = null;
    if (!$dedicated && $shared !== null) return $shared;
    $dataDir = dirname(__DIR__, 2) . '/data';

    if (!is_dir($dataDir)) {
        @mkdir($dataDir, 0750, true);
    }

    $db = new PDO('sqlite:' . $dataDir . '/vector_uplink.sqlite');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->setAttribute(PDO::ATTR_STATEMENT_CLASS, [OneRowStatement::class]);

    $db->exec("PRAGMA busy_timeout = 5000;");
    // on a database just created two requests may both switch it to WAL: SQLite says "locked" at once, without the busy timeout
    for ($try = 1; ; $try++) {
        try { $db->exec("PRAGMA journal_mode = WAL;"); break; } catch (PDOException $e) { if ($try === 50) throw $e; usleep(20000); }
    }
    $db->exec("PRAGMA synchronous = NORMAL;");
    $db->exec("PRAGMA temp_store = MEMORY;");
    $db->exec("PRAGMA cache_size = -8000;");   // 8 MB of page cache per connection

    // Schema work happens only when the DB is behind, not on every request
    if ((int)$db->query('PRAGMA user_version')->fetchColumn() < DB_SCHEMA_VERSION) {
        runMigrations($db);
    }

    if (!$dedicated) $shared = $db;
    return $db;
}
