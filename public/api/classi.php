<?php
// public/api/classi.php
// School classes for the shared notes. A registered user asks for a class, the admin approves it
// (and can close new requests); the requester becomes the class manager, classmates join with the
// invite code. The manager keeps the subjects, bell times, timetable and summary time up to date.
//
// GET  ?action=mine              -> my classes, my requests, whether requests are open
// GET  ?action=class&id=ID       -> one class (members and admin only)
// GET  ?action=requests          -> pending requests (admin)
// GET  ?action=all               -> every class (admin)
// POST {action:"request", name, school, note}
//      {action:"decide", id, approve}                 (admin)
//      {action:"set_requests_open", open}             (admin)
//      {action:"set_limits", file_mb, class_mb[, id]} (admin; with id: that class only, empty = site default)
//      {action:"delete_class", id}                    (admin)
//      {action:"join", code} | {action:"leave", id}
//      {action:"regen_code", id} | {action:"remove_member", id, user_id} | {action:"set_manager", id, user_id}
//      {action:"settings", id, summary_time, timezone, summary_on?}
//      multipart {action:"read_timetable", id, files[]}: the AI reads a photo/PDF of the timetable (and of the bell
//                times) and returns {periods, slots} to review in the editor; nothing is saved
//      {action:"save_timetable", id, valid_from, periods:{"1":[{start,end}],...,"6":[...]} (or one list for Mon-Fri),
//                                slots:[{day,period,subject,label,room}]}
require_once __DIR__ . '/database.php';
require_once __DIR__ . '/rate_limiter.php';
require_once __DIR__ . '/classi_lib.php';

initSession();
requireLoginOrDemoGuest();
header('Cache-Control: no-store');

$me = (int)($_SESSION['user_id'] ?? 0);
$isAdmin = !empty($_SESSION['is_admin']);

/** Loads a class the caller may see (member or admin), or stops with 404. */
function clVisible(PDO $db, int $id, int $me, bool $isAdmin): array {
    $class = classLoad($db, $id);
    if ($class && !$isAdmin && !classCanView($db, $id, $me)) {
        if ((int)($class['is_demo'] ?? 0) === 1) jsonFail('demo', CLASS_DEMO_MESSAGE, 403);
        $class = null;
    }
    if (!$class) jsonFail('not_found', 'Class not found', 404);
    return $class;
}

/** Loads an active class where the caller has a permission (the representative and the admin have all), or stops. */
function clManaged(PDO $db, int $id, int $me, bool $isAdmin, string $perm = 'settings'): array {
    $class = clVisible($db, $id, $me, $isAdmin);
    if ($class['status'] !== 'active') jsonFail('not_active', 'This class is not active', 409);
    if (!in_array($perm, classPerms($db, $class, $me, $isAdmin), true)) jsonFail('not_manager', 'You do not have the permission to do this', 403);
    return $class;
}

/** Only the representative (or the site admin). */
function clRepresentative(PDO $db, int $id, int $me, bool $isAdmin): array {
    $class = clVisible($db, $id, $me, $isAdmin);
    if ($class['status'] !== 'active') jsonFail('not_active', 'This class is not active', 409);
    if (!$isAdmin && (int)$class['manager_id'] !== $me) jsonFail('not_manager', 'Only the representative can do this', 403);
    return $class;
}

/** A "roles" holder may hand out only the permissions they hold themselves (the representative and the site admin: all). */
function clGrantable(PDO $db, array $class, int $me, bool $isAdmin, array $wanted): array {
    if ($isAdmin || (int)$class['manager_id'] === $me) return $wanted;
    return array_values(array_intersect($wanted, classPerms($db, $class, $me, $isAdmin)));
}

/** On an edit the editor may touch only what they could grant: permissions they do not hold stay as they were. */
function clGrantableKeep(PDO $db, array $class, int $me, bool $isAdmin, array $wanted, array $old): array {
    $given = clGrantable($db, $class, $me, $isAdmin, $wanted);
    $mine = ($isAdmin || (int)$class['manager_id'] === $me) ? null : classPerms($db, $class, $me, $isAdmin);
    $kept = $mine === null ? [] : array_values(array_diff($old, $mine));
    return array_values(array_unique(array_merge($given, $kept)));
}

/** Taking a role away from someone, or deleting it: only who could also give it. */
function clNeedRole(PDO $db, array $class, int $me, bool $isAdmin, ?array $role): void {
    $rp = json_decode((string)($role['perms'] ?? ''), true);
    if (is_array($rp) && count(clGrantable($db, $class, $me, $isAdmin, $rp)) !== count($rp)) jsonFail('not_allowed', 'That role has permissions you do not hold', 403);
}

function clRoleOf(PDO $db, int $classId, int $roleId): ?array {
    $st = $db->prepare('SELECT * FROM class_roles WHERE id = :r AND class_id = :c');
    $st->execute([':r' => $roleId, ':c' => $classId]);
    return $st->fetch() ?: null;
}

function clText($value, int $max): string {
    $s = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string)$value) ?? '');
    return textCut($s, $max);
}

try {
    $db = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $action = (string)($_GET['action'] ?? '');

        if ($action === 'mine') {
            // The site admin sees every active class (marked when not a member)
            $st = $db->prepare("SELECT c.*, (SELECT COUNT(*) FROM class_members m2 WHERE m2.class_id = c.id) AS members,
                                       EXISTS (SELECT 1 FROM class_members m WHERE m.class_id = c.id AND m.user_id = :me) AS is_member
                                FROM school_classes c WHERE c.status = 'active'
                                " . ($isAdmin ? '' : 'AND EXISTS (SELECT 1 FROM class_members m WHERE m.class_id = c.id AND m.user_id = :me)') . "
                                ORDER BY is_member DESC, c.school, c.name");
            $st->execute([':me' => $me]);
            $classes = array_map(fn($c) => classSummaryRow($c, $me), array_filter($st->fetchAll(), fn($c) => (int)$c['is_demo'] === 0));
            $classes = array_values($classes);
            // The example class is offered to everybody apart from the real ones (see the page: a button, or the last option of the list)
            // the example class comes in Italian and English: the one of the visitor's language, else any
            $demo = $db->query("SELECT * FROM school_classes WHERE is_demo = 1 AND status = 'active'
                                ORDER BY (settings LIKE '%\"demo_lang\":\"en\"%') = " . (pageLang() === 'en' ? '1' : '0') . " DESC, id LIMIT 1")->fetch();

            $st = $db->prepare("SELECT * FROM school_classes WHERE manager_id = :me AND status IN ('pending','rejected')
                                ORDER BY created_at DESC LIMIT 10");
            $st->execute([':me' => $me]);
            $requests = array_map(fn($c) => [
                'id' => (int)$c['id'], 'name' => $c['name'], 'school' => $c['school'],
                'status' => $c['status'], 'created_at' => (int)$c['created_at'],
            ], $st->fetchAll());

            jsonResponse([
                'success' => true,
                'is_admin' => $isAdmin,
                'guest' => $me === 0,
                'requests_open' => classRequestsOpen($db),
                'classes' => $classes,
                'demo' => $demo ? ['id' => (int)$demo['id'], 'name' => $demo['name'], 'school' => $demo['school'], 'is_member' => false, 'demo' => true, 'is_manager' => false, 'members' => 0] : null,
                'requests' => $requests,
            ]);
        }

        if ($action === 'class') {
            $class = clVisible($db, (int)($_GET['id'] ?? 0), $me, $isAdmin);
            jsonResponse(['success' => true, 'class' => classDetail($db, $class, $me, $isAdmin)]);
        }

        if ($action === 'log') {
            // The change log: for who manages the class settings (the representative has the permission)
            $id = (int)($_GET['id'] ?? 0);
            clManaged($db, $id, $me, $isAdmin, 'settings');
            $st = $db->prepare("SELECT l.id, l.action, l.detail, l.created_at, CASE WHEN LENGTH(m.display_name) > 0 THEN m.display_name ELSE a.username END AS who
                                FROM class_log l LEFT JOIN accounts a ON a.id = l.user_id LEFT JOIN class_members m ON m.class_id = l.class_id AND m.user_id = l.user_id
                                WHERE l.class_id = :c ORDER BY l.id DESC LIMIT 100");
            $st->execute([':c' => $id]);
            jsonResponse(['success' => true, 'log' => array_map(fn($r) => ['id' => (int)$r['id'], 'action' => $r['action'], 'detail' => $r['detail'], 'at' => (int)$r['created_at'], 'who' => $r['who'] ?? '?'], $st->fetchAll())]);
        }

        if ($action === 'requests' || $action === 'all') {
            requireAdmin();
            $where = $action === 'requests' ? "WHERE c.status = 'pending'" : '';
            $rows = $db->query("SELECT c.*, a.username AS manager_name,
                                       (SELECT COUNT(*) FROM class_members m WHERE m.class_id = c.id) AS members
                                FROM school_classes c LEFT JOIN accounts a ON a.id = c.manager_id
                                $where ORDER BY c.created_at DESC LIMIT 200")->fetchAll();
            jsonResponse([
                'success' => true,
                'requests_open' => classRequestsOpen($db),
                'default_limits_mb' => classDefaultLimits($db),
                'upload_limits' => classUploadLimits($db),
                'classes' => array_map(fn($c) => [
                    'id' => (int)$c['id'], 'name' => $c['name'], 'school' => $c['school'],
                    'status' => $c['status'], 'note' => $c['request_note'], 'all_adults' => !empty($c['ai_adults_at']) && !empty($c['ai_allowed']),
                    'manager' => $c['manager_name'], 'members' => (int)$c['members'],
                    'limits_mb' => classLimits($db, $c),
                    'created_at' => (int)$c['created_at'],
                ], $rows),
            ]);
        }

        jsonFail('unknown_action', 'Unknown action');
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonFail('method', 'Method not allowed', 405);
    requireCsrf();
    $in = str_starts_with((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'multipart/') ? $_POST : readJsonBody();
    $action = (string)($in['action'] ?? '');
    $id = (int)($in['id'] ?? 0);
    // banned or timed out: read only (leaving a class is still allowed)
    if ($action !== 'leave' && ($restriction = accountRestriction($db, $me))) jsonFail('restricted', $restriction, 403);

    if ($action === 'request') {
        if (!$isAdmin && !classRequestsOpen($db)) jsonFail('requests_closed', 'New class requests are closed right now', 403);
        // Spam brakes (a bot, or someone with a lot of patience): per person and per address, per hour and per day;
        // the same class already waiting; too many refused lately; and a ceiling on the requests waiting for the admin at once
        if (!checkRateLimit('class_request', 5, 3600, 'user:' . $me)
            || !checkRateLimit('class_request_day', 10, 86400, 'user:' . $me)
            || !checkRateLimit('class_request_ip', 10, 86400, 'ip:' . getClientIp())) jsonFail('slow_down', 'Too many requests, try again later', 429);
        $refused = $db->prepare("SELECT COUNT(*) FROM school_classes WHERE manager_id = :me AND status = 'rejected' AND created_at > :t");
        $refused->execute([':me' => $me, ':t' => time() - 7 * 86400]);
        if (!$isAdmin && (int)$refused->fetchColumn() >= CLASS_MAX_REFUSED_WEEK) jsonFail('too_many_refused', 'Several of your requests were refused this week: try again later', 429);
        if (!$isAdmin && (int)$db->query("SELECT COUNT(*) FROM school_classes WHERE status = 'pending'")->fetchColumn() >= CLASS_MAX_PENDING_ALL) {
            jsonFail('requests_full', 'There are too many requests waiting right now: try again in a few days', 429);
        }

        $name = clText($in['name'] ?? '', CLASS_NAME_MAX);
        $school = clText($in['school'] ?? '', CLASS_SCHOOL_MAX);
        $note = clText($in['note'] ?? '', CLASS_NOTE_MAX);
        if ($name === '') jsonFail('bad_name', 'Write the name of the class');
        if (textLength($school) < 2) jsonFail('bad_school', 'Write the name of the school');

        $st = $db->prepare("SELECT COUNT(*) FROM school_classes WHERE manager_id = :me AND status = 'pending'");
        $st->execute([':me' => $me]);
        if ((int)$st->fetchColumn() >= CLASS_MAX_PENDING) jsonFail('requests_waiting', 'You already have requests waiting');
        $dup = $db->prepare("SELECT 1 FROM school_classes WHERE status = 'pending' AND LOWER(name) = LOWER(:n) AND LOWER(school) = LOWER(:s)");
        $dup->execute([':n' => $name, ':s' => $school]);
        if ($dup->fetchColumn()) jsonFail('duplicate', 'This class was already requested and is waiting for approval');

        // "All the students are adults": only then the AI may read the class material (Google Gemini). Unticked = AI off,
        // and the representative can switch it on later in the class settings.
        $adults = !empty($in['adults']);
        $db->prepare("INSERT INTO school_classes (name, school, status, manager_id, request_note, periods, created_at, ai_allowed, ai_adults_at, ai_adults_by)
                      VALUES (:n, :s, 'pending', :me, :note, :p, :t, :ai, :at, :by)")
           ->execute([':n' => $name, ':s' => $school, ':me' => $me, ':note' => $note,
                      ':p' => json_encode(classDefaultPeriods()), ':t' => time(),
                      ':ai' => $adults ? 1 : 0, ':at' => $adults ? time() : null, ':by' => $adults ? $me : null]);
        jsonResponse(['success' => true, 'id' => (int)$db->lastInsertId(), 'status' => 'pending']);
    }

    if ($action === 'decide') {
        requireAdmin();
        $class = classLoad($db, $id);
        if (!$class) jsonFail('not_found', 'Class not found', 404);
        if ($class['status'] !== 'pending') jsonFail('already_decided', 'This request was already decided', 409);
        $approve = !empty($in['approve']);

        $db->exec('BEGIN IMMEDIATE');
        try {
            if ($approve) {
                $db->prepare("UPDATE school_classes SET status = 'active', invite_code = :c, decided_at = :t WHERE id = :id")
                   ->execute([':c' => classNewInviteCode($db), ':t' => time(), ':id' => $id]);
                $db->prepare('INSERT OR IGNORE INTO class_members (class_id, user_id, joined_at) VALUES (:c, :u, :t)')
                   ->execute([':c' => $id, ':u' => $class['manager_id'], ':t' => time()]);
            } else {
                $db->prepare("UPDATE school_classes SET status = 'rejected', decided_at = :t WHERE id = :id")
                   ->execute([':t' => time(), ':id' => $id]);
            }
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        jsonResponse(['success' => true, 'status' => $approve ? 'active' : 'rejected']);
    }

    if ($action === 'set_requests_open') {
        requireAdmin();
        $open = !empty($in['open']);
        appSettingSet($db, 'class_requests_open', $open ? '1' : '0');
        jsonResponse(['success' => true, 'requests_open' => $open]);
    }

    if ($action === 'set_limits') {
        requireAdmin();
        $file = classParseLimit($in['file_mb'] ?? null, CLASS_LIMIT_FILE_MB_MAX);
        $class = classParseLimit($in['class_mb'] ?? null, CLASS_LIMIT_CLASS_MB_MAX);
        if (is_string($file)) jsonFail('bad_limit', $file);
        if (is_string($class)) jsonFail('bad_limit', $class);
        if ($id > 0) {
            $row = classLoad($db, $id);
            if (!$row) jsonFail('not_found', 'Class not found', 404);
            $db->prepare('UPDATE school_classes SET max_file_mb = :f, max_class_mb = :c WHERE id = :id')
               ->execute([':f' => $file, ':c' => $class, ':id' => $id]);
            jsonResponse(['success' => true, 'limits_mb' => classLimits($db, classLoad($db, $id))]);
        }
        if ($file === null || $class === null) jsonFail('bad_limit', 'Both site-wide limits are required');
        appSettingSet($db, 'notes_max_file_mb', (string)$file);
        appSettingSet($db, 'notes_max_class_mb', (string)$class);
        // the other upload limits: optional, each within its range
        foreach (['files' => ['notes_max_files', 1, 100], 'per_hour' => ['notes_per_hour', 10, 3000], 'open' => ['notes_max_open', 5, 200]] as $key => [$setting, $lo, $hi]) {
            if (!array_key_exists($key, $in) || $in[$key] === '' || $in[$key] === null) continue;
            if (!is_numeric($in[$key]) || (int)$in[$key] < $lo || (int)$in[$key] > $hi) jsonFail('bad_limit', "Limit must be between $lo and $hi");
            appSettingSet($db, $setting, (string)(int)$in[$key]);
        }
        jsonResponse(['success' => true, 'limits_mb' => classDefaultLimits($db), 'upload' => classUploadLimits($db)]);
    }

    if ($action === 'delete_class') {
        requireAdmin();
        if (!classLoad($db, $id)) jsonFail('not_found', 'Class not found', 404);
        classDelete($db, $id);
        jsonResponse(['success' => true]);
    }

    if ($action === 'join') {
        $restriction = accountRestriction($db, $me);
        if ($restriction) jsonFail('restricted', $restriction, 403);
        // Invite codes must not be guessable by trying: tight limits per account and per address
        if (!checkRateLimit('class_join', 10, 600, 'user:' . $me) || !checkRateLimit('class_join_ip', 20, 600)) {
            jsonFail('slow_down', 'Too many attempts, try again in a few minutes', 429);
        }
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($in['code'] ?? '')) ?? '');
        $st = $db->prepare("SELECT * FROM school_classes WHERE invite_code = :c AND status = 'active'");
        $st->execute([':c' => $code]);
        $class = $code === '' ? null : ($st->fetch() ?: null);
        if (!$class) jsonFail('bad_code', 'Invalid invite code', 404);

        $db->prepare('INSERT OR IGNORE INTO class_members (class_id, user_id, joined_at) VALUES (:c, :u, :t)')
           ->execute([':c' => $class['id'], ':u' => $me, ':t' => time()]);
        jsonResponse(['success' => true, 'id' => (int)$class['id'], 'name' => $class['name'], 'school' => $class['school']]);
    }

    if ($action === 'leave') {
        $class = clVisible($db, $id, $me, false);
        if ((int)$class['manager_id'] === $me) jsonFail('manager_cannot_leave', 'Give the class to another member before leaving', 409);
        $db->prepare('DELETE FROM class_members WHERE class_id = :c AND user_id = :u')->execute([':c' => $id, ':u' => $me]);
        jsonResponse(['success' => true]);
    }

    if ($action === 'regen_code') {
        clManaged($db, $id, $me, $isAdmin, 'members');
        $code = classNewInviteCode($db);
        $db->prepare('UPDATE school_classes SET invite_code = :c WHERE id = :id')->execute([':c' => $code, ':id' => $id]);
        classLog($db, $id, $me, 'Nuovo codice d\'invito');
        jsonResponse(['success' => true, 'invite_code' => $code]);
    }

    if ($action === 'remove_member' || $action === 'set_manager') {
        $class = $action === 'set_manager' ? clRepresentative($db, $id, $me, $isAdmin) : clManaged($db, $id, $me, $isAdmin, 'members');
        $userId = (int)($in['user_id'] ?? 0);
        if (!classIsMember($db, $id, $userId)) jsonFail('not_member', 'That user is not in the class', 404);
        if ($action === 'remove_member') {
            if ($userId === (int)$class['manager_id']) jsonFail('is_manager', 'The manager cannot be removed', 409);
            $db->prepare('DELETE FROM class_members WHERE class_id = :c AND user_id = :u')->execute([':c' => $id, ':u' => $userId]);
        } else {
            $db->prepare('UPDATE school_classes SET manager_id = :u WHERE id = :id')->execute([':u' => $userId, ':id' => $id]);
        }
        classLog($db, $id, $me, $action === 'remove_member' ? 'Compagno tolto dalla classe' : 'Nuovo rappresentante', 'utente ' . $userId);
        jsonResponse(['success' => true]);
    }

    if (in_array($action, ['display_name', 'save_role', 'delete_role', 'set_member_access', 'merge_subject', 'delete_subject'], true)
        && !checkRateLimit('class_manage', 120, 3600, 'user:' . $me)) {
        jsonFail('slow_down', 'Too many changes, try later', 429);
    }

    if ($action === 'display_name') {
        // My name in this class (or another member's, for whoever manages members)
        $class = clVisible($db, $id, $me, $isAdmin);
        $userId = (int)($in['user_id'] ?? $me);
        if ($userId !== $me) clManaged($db, $id, $me, $isAdmin, 'members');
        if (!classIsMember($db, $id, $userId)) jsonFail('not_member', 'That user is not in the class', 404);
        $name = clText($in['name'] ?? '', 40);
        $db->prepare('UPDATE class_members SET display_name = :n WHERE class_id = :c AND user_id = :u')
           ->execute([':n' => $name !== '' ? $name : null, ':c' => $id, ':u' => $userId]);
        jsonResponse(['success' => true]);
    }

    if ($action === 'save_role') {
        // Create (no role_id) or change a role: name, colour, permissions
        $class0 = clManaged($db, $id, $me, $isAdmin, 'roles');
        $name = clText($in['name'] ?? '', 30);
        if ($name === '') jsonFail('bad_name', 'Give the role a name');
        $color = preg_match('/^#[0-9a-fA-F]{6}$/', (string)($in['color'] ?? '')) ? (string)$in['color'] : '#5b8def';
        $roleId = (int)($in['role_id'] ?? 0);
        $oldRole = $roleId ? clRoleOf($db, $id, $roleId) : null;
        $oldPerms = $oldRole ? (json_decode((string)$oldRole['perms'], true) ?: []) : [];
        $perms = json_encode(clGrantableKeep($db, $class0, $me, $isAdmin, classCleanPerms($in['perms'] ?? []), $oldPerms));
        if ($roleId) {
            if (!$oldRole) jsonFail('not_found', 'Role not found', 404);
            $db->prepare('UPDATE class_roles SET name = :n, color = :col, perms = :p WHERE id = :r')
               ->execute([':n' => $name, ':col' => $color, ':p' => $perms, ':r' => $roleId]);
        } else {
            $n = $db->prepare('SELECT COUNT(*) FROM class_roles WHERE class_id = :c');
            $n->execute([':c' => $id]);
            if ((int)$n->fetchColumn() >= 20) jsonFail('too_many', 'At most 20 roles');
            $db->prepare('INSERT INTO class_roles (class_id, name, color, perms, created_at) VALUES (:c, :n, :col, :p, :t)')
               ->execute([':c' => $id, ':n' => $name, ':col' => $color, ':p' => $perms, ':t' => time()]);
            $roleId = (int)$db->lastInsertId();
        }
        classLog($db, $id, $me, 'Ruolo salvato', $name);
        jsonResponse(['success' => true, 'role_id' => $roleId]);
    }

    if ($action === 'delete_role') {
        $class = clManaged($db, $id, $me, $isAdmin, 'roles');
        $roleId = (int)($in['role_id'] ?? 0);
        $role = clRoleOf($db, $id, $roleId);
        if (!$role) jsonFail('not_found', 'Role not found', 404);
        clNeedRole($db, $class, $me, $isAdmin, $role);
        $db->prepare('UPDATE class_members SET role_id = NULL WHERE class_id = :c AND role_id = :r')->execute([':c' => $id, ':r' => $roleId]);
        $db->prepare('DELETE FROM class_roles WHERE id = :r')->execute([':r' => $roleId]);
        classLog($db, $id, $me, 'Ruolo eliminato', 'ruolo ' . $roleId);
        jsonResponse(['success' => true]);
    }

    if ($action === 'set_member_access') {
        // A member's role and personal permissions (on top of the role's)
        $class = clManaged($db, $id, $me, $isAdmin, 'roles');
        $userId = (int)($in['user_id'] ?? 0);
        if (!classIsMember($db, $id, $userId)) jsonFail('not_member', 'That user is not in the class', 404);
        if ($userId === (int)$class['manager_id']) jsonFail('is_manager', 'The representative already has every permission', 409);
        $roleId = (int)($in['role_id'] ?? 0);
        $role = $roleId ? clRoleOf($db, $id, $roleId) : null;
        if ($roleId && !$role) jsonFail('not_found', 'Role not found', 404);
        clNeedRole($db, $class, $me, $isAdmin, $role);
        $cur = $db->prepare('SELECT perms, role_id FROM class_members WHERE class_id = :c AND user_id = :u');
        $cur->execute([':c' => $id, ':u' => $userId]);
        $old = $cur->fetch();
        if ((int)$old['role_id'] !== $roleId) clNeedRole($db, $class, $me, $isAdmin, clRoleOf($db, $id, (int)$old['role_id']));
        $oldMine = json_decode((string)$old['perms'], true) ?: [];
        $db->prepare('UPDATE class_members SET role_id = :r, perms = :p WHERE class_id = :c AND user_id = :u')
           ->execute([':r' => $roleId ?: null, ':p' => json_encode(clGrantableKeep($db, $class, $me, $isAdmin, classCleanPerms($in['perms'] ?? []), $oldMine)), ':c' => $id, ':u' => $userId]);
        classLog($db, $id, $me, 'Ruolo o permessi di un compagno cambiati', 'utente ' . $userId);
        jsonResponse(['success' => true]);
    }

    if ($action === 'merge_subject' || $action === 'delete_subject') {
        // Merge "Lab Informatica" into "Informatica" (material, calendar, documents, timetable), or delete an empty subject
        clManaged($db, $id, $me, $isAdmin, 'subjects');
        $from = (int)($in['subject_id'] ?? 0);
        $subs = array_column(classSubjects($db, $id), 'name', 'id');
        if (!isset($subs[$from])) jsonFail('not_found', 'Subject not found', 404);
        $into = (int)($in['into'] ?? 0);
        if ($action === 'merge_subject' && (!isset($subs[$into]) || $into === $from)) jsonFail('bad_target', 'Choose another subject of this class');
        $used = 0;
        foreach (['class_items', 'class_events', 'class_docs', 'class_homework', 'class_turns', 'class_topics'] as $t) {
            $q = $db->prepare("SELECT COUNT(*) FROM $t WHERE class_id = :c AND subject_id = :s");
            $q->execute([':c' => $id, ':s' => $from]);
            $used += (int)$q->fetchColumn();
        }
        if ($action === 'delete_subject' && $used > 0) jsonFail('not_empty', 'This subject has material: merge it into another one instead');
        $db->exec('BEGIN IMMEDIATE');
        try {
            if ($action === 'merge_subject') {
                $p = [':to' => $into, ':c' => $id, ':s' => $from];
                // The site's documents of a day with material of BOTH subjects are written again (the new date of the items brings the day back to the
                // automatic run); every other day keeps its documents, under the merged subject
                $both = 'SELECT a.lesson_date FROM class_items a JOIN class_items b ON b.class_id = a.class_id AND b.lesson_date = a.lesson_date AND b.subject_id = :to WHERE a.class_id = :c AND a.subject_id = :s';
                $db->prepare("DELETE FROM class_docs WHERE class_id = :c AND subject_id IN (:s, :to) AND author_id IS NULL AND event_id IS NULL AND lesson_date IN ($both)")->execute($p);
                $db->prepare("UPDATE class_items SET updated_at = :now WHERE class_id = :c AND subject_id = :s AND lesson_date IN ($both)")->execute($p + [':now' => time()]);
                // a leftover (its material is no longer there) gives way to the document of the subject that stays; no OR REPLACE below: it would skip the triggers of the search index
                $db->prepare("DELETE FROM class_docs WHERE class_id = :c AND subject_id = :s AND author_id IS NULL AND event_id IS NULL AND lesson_date IS NOT NULL
                              AND EXISTS (SELECT 1 FROM class_docs k WHERE k.class_id = :c AND k.doc_key = substr(class_docs.doc_key, 1, instr(class_docs.doc_key, ':')) || :to || substr(class_docs.doc_key, instr(class_docs.doc_key, ':') + 1 + length(:s)))")->execute($p);
                $db->prepare("UPDATE class_docs SET doc_key = substr(doc_key, 1, instr(doc_key, ':')) || :to || substr(doc_key, instr(doc_key, ':') + 1 + length(:s))
                              WHERE class_id = :c AND subject_id = :s AND author_id IS NULL AND event_id IS NULL AND lesson_date IS NOT NULL")->execute($p);   // lezione:<subject>:<day>
                foreach (['class_items', 'class_events', 'class_homework', 'class_turns', 'class_topics', 'class_docs', 'exam_sims', 'flash_decks'] as $t) {
                    $db->prepare("UPDATE $t SET subject_id = :to WHERE class_id = :c AND subject_id = :s")->execute($p);
                }
            }
            else $db->prepare('UPDATE flash_decks SET subject_id = NULL WHERE class_id = :c AND subject_id = :s')->execute([':c' => $id, ':s' => $from]);   // the decks stay, with no subject
            // Timetable versions: the hours of the old subject become the new one's (merge) or free hours (delete)
            $tts = $db->prepare('SELECT id, slots FROM class_timetables WHERE class_id = :c');
            $tts->execute([':c' => $id]);
            $upd = $db->prepare('UPDATE class_timetables SET slots = :s WHERE id = :id');
            foreach ($tts->fetchAll() as $tt) {
                $slots = [];
                foreach (json_decode($tt['slots'], true) ?: [] as $sl) {
                    if ((int)$sl['subject_id'] === $from) {
                        if ($action === 'delete_subject') continue;
                        $sl['subject_id'] = $into;
                    }
                    $slots[] = $sl;
                }
                $upd->execute([':s' => json_encode($slots), ':id' => $tt['id']]);
            }
            $db->prepare('DELETE FROM class_subjects WHERE id = :s AND class_id = :c')->execute([':s' => $from, ':c' => $id]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        classLog($db, $id, $me, $action === 'merge_subject' ? 'Materie unite' : 'Materia eliminata', 'materia ' . $from);
        jsonResponse(['success' => true]);
    }

    if ($action === 'ai_switch') {
        // The AI (Google Gemini) reads the class material only if the class says all its students are adults.
        // Switching it on needs that declaration again (people grow up, but it must be true); switching off is always allowed.
        $class = empty($in['on']) ? clManaged($db, $id, $me, $isAdmin, 'settings') : clRepresentative($db, $id, $me, $isAdmin);   // off: anyone with settings; on (the adults declaration): only the representative   // the declaration "all adults" is the representative's, not any settings holder's
        if (!empty($in['on'])) {
            if (empty($in['adults_confirm'])) jsonFail('adults_needed', 'Confirm that all the students of the class are adults to switch the AI on', 400);
            $db->prepare('UPDATE school_classes SET ai_allowed = 1, ai_adults_at = :t, ai_adults_by = :u WHERE id = :id')->execute([':t' => time(), ':u' => $me, ':id' => $id]);
            classLog($db, $id, $me, 'AI attivata', 'dichiarati tutti maggiorenni');
        } else {
            $db->prepare('UPDATE school_classes SET ai_allowed = 0, ai_requested_at = NULL WHERE id = :id')->execute([':id' => $id]);
            classLog($db, $id, $me, 'AI disattivata');
        }
        jsonResponse(['success' => true, 'ai_allowed' => !empty($in['on'])]);
    }

    if ($action === 'settings') {
        $class = clManaged($db, $id, $me, $isAdmin, 'settings');
        $time = (string)($in['summary_time'] ?? '');
        if (!classValidTime($time)) jsonFail('bad_time', 'Time must be HH:MM');
        $tz = (string)($in['timezone'] ?? 'Europe/Rome');
        if (!in_array($tz, timezone_identifiers_list(), true)) jsonFail('bad_timezone', 'Unknown time zone');
        // the automatic daily summary can be switched off (kept in the class settings; "Genera ora" still works)
        $settings = json_decode((string)($class['settings'] ?? '{}'), true);
        if (!is_array($settings)) $settings = [];
        if (array_key_exists('summary_on', $in)) $settings['summary_on'] = !empty($in['summary_on']);
        if (array_key_exists('links_on', $in)) $settings['links_on'] = !empty($in['links_on']);      // temporary links of the class: on / off
        if (array_key_exists('missing_on', $in)) {
            // "Appunti mancanti": on/off, dates, subjects left out (the lessons marked "not needed" are kept)
            $m = notesMissingSettings($class);
            $m['on'] = !empty($in['missing_on']);
            if (array_key_exists('missing_from', $in)) $m['from'] = classValidDate((string)$in['missing_from']) ? (string)$in['missing_from'] : '';
            if (array_key_exists('missing_to', $in)) $m['to'] = classValidDate((string)$in['missing_to']) ? (string)$in['missing_to'] : '';
            if (array_key_exists('missing_subjects_off', $in)) $m['subjects_off'] = array_values(array_filter(array_map('intval', (array)$in['missing_subjects_off']), fn($i) => in_array($i, array_map('intval', array_column(classSubjects($db, (int)$class['id']), 'id')), true)));
            if ($m['on'] && $m['from'] === '') $m['from'] = classToday($class);
            $settings['missing'] = $m;
        }
        if (array_key_exists('digest_on', $in) || array_key_exists('digest_day', $in) || array_key_exists('digest_hour', $in)) {
            $d = is_array($settings['digest'] ?? null) ? $settings['digest'] : [];
            if (array_key_exists('digest_on', $in)) $d['on'] = !empty($in['digest_on']);
            if (array_key_exists('digest_day', $in)) $d['day'] = max(0, min(6, (int)$in['digest_day']));
            if (array_key_exists('digest_hour', $in)) $d['hour'] = max(0, min(23, (int)$in['digest_hour']));
            $settings['digest'] = $d;
        }
        $db->prepare('UPDATE school_classes SET summary_time = :s, timezone = :z, settings = :j WHERE id = :id')
           ->execute([':s' => $time, ':z' => $tz, ':j' => json_encode($settings), ':id' => $id]);
        classLog($db, $id, $me, 'Impostazioni della classe cambiate');
        jsonResponse(['success' => true]);
    }

    if ($action === 'read_timetable') {
        require_once __DIR__ . '/classi_ai.php';
        $class = clManaged($db, $id, $me, $isAdmin, 'timetable');
        if (empty($class['ai_allowed'])) jsonFail('ai_not_allowed', 'The AI is off for this class', 403);
        if (!geminiConfigured()) jsonFail('ai_off', 'The AI is not configured on this server', 503);
        if (!checkRateLimit('timetable_ai', 5, 3600, 'class:' . $id)) jsonFail('slow_down', 'Too many attempts, try again later', 429);
        $files = [];
        $raw = $_FILES['files'] ?? null;
        if (is_array($raw) && isset($raw['name'])) {
            foreach ((array)$raw['name'] as $i => $name) {
                $err = (int)((array)$raw['error'])[$i];
                if ($err === UPLOAD_ERR_NO_FILE) continue;
                $tmp = (string)((array)$raw['tmp_name'])[$i];
                if ($err !== UPLOAD_ERR_OK || !is_uploaded_file($tmp) || filesize($tmp) > TIMETABLE_AI_MAX_BYTES) jsonFail('bad_file', 'Upload a photo or PDF up to 15 MB');
                $type = timetableFileType($tmp, (string)$name);
                if (!$type) jsonFail('bad_type', 'Use a photo (JPG, PNG, WEBP, HEIC) or a PDF');
                $files[] = ['mime' => $type, 'data' => (string)file_get_contents($tmp)];
            }
        }
        if (!$files || count($files) > 3) jsonFail('no_file', 'Upload one to three photos or PDFs');
        set_time_limit(170);
        try {
            $result = timetableFromImages($db, $class, $files);
        } catch (GeminiError $e) {
            require_once __DIR__ . '/debug_logger.php';
            logSystemError('TIMETABLE_AI', $e->getMessage());
            if ($e->busy) jsonFail('ai_busy', 'Gemini is busy right now, try again in a few minutes', 503);
            jsonFail($e->quota ? 'ai_quota' : 'ai_failed', $e->quota ? 'The AI has no requests left today' : 'The AI could not read the timetable', 502);
        }
        require_once __DIR__ . '/debug_logger.php';
        logSystemError('TIMETABLE_AI', 'class ' . $id . ': ' . (is_string($result) ? 'unreadable' : 'read') . ' with ' . ($result['model'] ?? 'the AI'));
        if (is_string($result)) jsonFail('ai_unreadable', $result, 422);
        jsonResponse(['success' => true] + $result);
    }

    if ($action === 'save_timetable') {
        $class = clManaged($db, $id, $me, $isAdmin, 'timetable');
        $periods = classParsePeriods($in['periods'] ?? null);
        if (is_string($periods)) jsonFail('bad_periods', $periods);
        $slots = classParseSlots($in['slots'] ?? null, $periods);
        if (is_string($slots)) jsonFail('bad_slots', $slots);
        $validFrom = (string)($in['valid_from'] ?? '');
        if ($validFrom === '') $validFrom = classToday($class);
        if (!classValidDate($validFrom)) jsonFail('bad_date', 'Date must be YYYY-MM-DD');

        $db->exec('BEGIN IMMEDIATE');
        try {
            $subjectIds = classEnsureSubjects($db, $id, array_column($slots, 'subject'));
            $stored = array_map(fn($s) => [
                'day' => $s['day'], 'period' => $s['period'], 'subject_id' => $subjectIds[$s['subject']],
                'label' => $s['label'], 'room' => $s['room'],
            ], $slots);
            $db->prepare('UPDATE school_classes SET periods = :p WHERE id = :id')
               ->execute([':p' => json_encode($periods), ':id' => $id]);
            $db->prepare('INSERT INTO class_timetables (class_id, valid_from, slots, created_at) VALUES (:c, :f, :s, :t)
                          ON CONFLICT(class_id, valid_from) DO UPDATE SET slots = excluded.slots, created_at = excluded.created_at')
               ->execute([':c' => $id, ':f' => $validFrom, ':s' => json_encode($stored), ':t' => time()]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        classLog($db, $id, $me, 'Orario salvato');
        jsonResponse(['success' => true, 'valid_from' => $validFrom]);
    }

    jsonFail('unknown_action', 'Unknown action');
} catch (Throwable $e) {
    failInternal('CLASSES', $e);
}
