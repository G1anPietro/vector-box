<?php
// public/api/appunti_lib.php
// Study material of a class (api/appunti.php): which lesson a moment belongs to, file storage,
// local text extraction (plain text and Office files; photos and PDFs are transcribed later by the AI).
require_once __DIR__ . '/classi_lib.php';

const NOTE_KINDS = ['appunti', 'slide', 'libro', 'domande', 'prova', 'altro'];
const EVENT_KINDS = ['verifica', 'interrogazione', 'altro'];
const NOTE_TITLE_MAX = 120;
const NOTE_BODY_MAX = 50000;
const NOTE_MAX_FILES = 20;
const NOTE_TEXT_MAX = 400000;          // characters kept from one extracted file
const EVENT_TOPICS_MAX = 2000;
const AI_PERIOD_MAX_DAYS = 120;            // first test of a subject: material of at most this many days before
const REVIEW_DAYS = [1, 3, 7, 14, 30];     // spaced review: days before a question comes back, box by box
const AI_RANGE_MAX_DAYS = 120;   // "Genera ora" on chosen days: at most this long a range

// Accepted uploads: extension => mime types finfo may report for it
const NOTE_FILE_TYPES = [
    'jpg' => ['image/jpeg'], 'jpeg' => ['image/jpeg'], 'png' => ['image/png'], 'webp' => ['image/webp'],
    'heic' => ['image/heic', 'image/heif'], 'heif' => ['image/heif', 'image/heic'],
    'pdf' => ['application/pdf'],
    'txt' => ['text/plain'], 'md' => ['text/plain', 'text/markdown'],
    // web pages (the teacher's HTML notes): never kept as uploaded, see notesSanitizeHtml()
    'html' => ['text/html', 'text/plain', 'application/xhtml+xml', 'text/xml', 'application/xml'],
    'htm' => ['text/html', 'text/plain', 'application/xhtml+xml', 'text/xml', 'application/xml'],
    // recordings of lessons (phone voice recorders, WhatsApp voice notes, ...)
    'mp3' => ['audio/mpeg', 'audio/mp3'], 'm4a' => ['audio/mp4', 'audio/x-m4a', 'video/mp4', 'audio/aac'],
    'aac' => ['audio/aac', 'audio/x-hx-aac-adts'], 'wav' => ['audio/wav', 'audio/x-wav', 'audio/wave'],
    'ogg' => ['audio/ogg', 'application/ogg'], 'opus' => ['audio/ogg', 'audio/opus'], 'flac' => ['audio/flac', 'audio/x-flac'],
    'webm' => ['audio/webm', 'video/webm'],
    'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    'pptx' => ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip', 'application/octet-stream'],
    'odt' => ['application/vnd.oasis.opendocument.text', 'application/zip'],
    'odp' => ['application/vnd.oasis.opendocument.presentation', 'application/zip'],
];
const NOTE_MIME_OUT = [
    'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
    'heic' => 'image/heic', 'heif' => 'image/heif', 'pdf' => 'application/pdf',
    'txt' => 'text/plain', 'md' => 'text/markdown', 'html' => 'text/html', 'htm' => 'text/html',
    'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'aac' => 'audio/aac', 'wav' => 'audio/wav', 'ogg' => 'audio/ogg',
    'opus' => 'audio/ogg', 'flac' => 'audio/flac', 'webm' => 'audio/webm',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'odt' => 'application/vnd.oasis.opendocument.text',
    'odp' => 'application/vnd.oasis.opendocument.presentation',
];

function notesDir(int $classId): string {
    return dirname(__DIR__, 2) . '/data/appunti/' . $classId;
}

/** Bytes used by a class's files. */
function notesUsedBytes(PDO $db, int $classId): int {
    $st = $db->prepare('SELECT COALESCE(SUM(size), 0) FROM class_item_files WHERE class_id = :c');
    $st->execute([':c' => $classId]);
    return (int)$st->fetchColumn();
}

/**
 * The lessons of a day, with consecutive hours of the same subject merged into one lesson
 * (e.g. a two-hour lab). Each: {period, period_to, subject_id, label, room, start, end}.
 * Who asks for many days gives the timetable of that day, already read.
 */
function notesLessonsOn(PDO $db, array $class, string $date, ?array $timetable = null): array {
    $weekday = (int)(new DateTimeImmutable($date))->format('N');
    if ($weekday > CLASS_MAX_DAYS) return [];
    // Days (or single hours) without lessons: holidays, strikes, trips, absent teacher
    $off = $db->prepare('SELECT period FROM class_days_off WHERE class_id = :c AND date_from <= :d AND date_to >= :d');
    $off->execute([':c' => $class['id'], ':d' => $date]);
    $offPeriods = [];
    foreach ($off->fetchAll(PDO::FETCH_COLUMN) as $p) {
        if ($p === null) return [];
        $offPeriods[(int)$p] = true;
    }
    $timetable ??= classTimetableFor($db, (int)$class['id'], $date);
    if (!$timetable) return [];
    $bells = classPeriods($class)[(string)$weekday] ?? [];

    $slots = array_values(array_filter($timetable['slots'], fn($s) => (int)$s['day'] === $weekday && isset($bells[$s['period'] - 1])
        && !isset($offPeriods[(int)$s['period']])));
    usort($slots, fn($a, $b) => $a['period'] <=> $b['period']);
    $out = [];
    foreach ($slots as $s) {
        $bell = $bells[$s['period'] - 1];
        $last = $out ? count($out) - 1 : -1;
        if ($last >= 0 && $out[$last]['subject_id'] === (int)$s['subject_id'] && $out[$last]['period_to'] === $s['period'] - 1) {
            $out[$last]['period_to'] = (int)$s['period'];
            $out[$last]['end'] = $bell['end'];
            continue;
        }
        $out[] = [
            'period' => (int)$s['period'], 'period_to' => (int)$s['period'], 'subject_id' => (int)$s['subject_id'],
            'label' => (string)($s['label'] ?? ''), 'room' => (string)($s['room'] ?? ''),
            'start' => $bell['start'], 'end' => $bell['end'],
        ];
    }
    return $out;
}

/**
 * Which lesson a moment belongs to: the one in progress, else the last one that ended that day
 * (notes uploaded after class). Returns {date, lesson|null}.
 */
function notesSuggest(PDO $db, array $class, int $ts): array {
    $local = (new DateTimeImmutable('@' . $ts))->setTimezone(classTimezone($class));
    $date = $local->format('Y-m-d');
    $time = $local->format('H:i');
    $pick = null;
    foreach (notesLessonsOn($db, $class, $date) as $lesson) {
        if ($lesson['start'] <= $time) $pick = $lesson;
    }
    return ['date' => $date, 'lesson' => $pick];
}

/**
 * The study period of a test or oral exam: from the day after the previous test of the same subject
 * (or AI_PERIOD_MAX_DAYS before) to the test day. Returns [from, to] as YYYY-MM-DD.
 */
function notesEventPeriod(PDO $db, array $ev, ?array $pre = null): array {
    if (!empty($ev['period_from'])) return [$ev['period_from'], $ev['period_to'] ?: $ev['event_date']];   // chosen by hand
    if ($pre !== null) {   // a whole list at once: test dates and topics read once (notesEventPeriodPrefetch), not twice per event
        $prevDate = null;
        foreach ($pre['tests'][(int)$ev['subject_id']] ?? [] as $d) { if ($d < $ev['event_date']) $prevDate = $d; else break; }
    } else {
        $prev = $db->prepare("SELECT MAX(event_date) FROM class_events WHERE class_id = :c AND subject_id = :s
                              AND kind IN ('verifica', 'interrogazione') AND event_date < :d");
        $prev->execute([':c' => $ev['class_id'], ':s' => $ev['subject_id'], ':d' => $ev['event_date']]);
        $prevDate = $prev->fetchColumn() ?: null;
    }
    $from = $prevDate
        ? (new DateTimeImmutable($prevDate))->modify('+1 day')->format('Y-m-d')
        : (new DateTimeImmutable($ev['event_date']))->modify('-' . AI_PERIOD_MAX_DAYS . ' days')->format('Y-m-d');
    // With topics in the calendar: from the start of the earliest topic of this test (it may have begun before the
    // previous test), not from a guess
    $off = array_flip(array_map('intval', json_decode($ev['topics_off'] ?? '[]', true) ?: []));
    $starts = [];
    foreach ($pre !== null ? ($pre['topics'][(int)$ev['subject_id']] ?? []) : notesTopics($db, (int)$ev['class_id'], (int)$ev['subject_id']) as $t) {
        if (isset($off[(int)$t['id']]) || $t['start_date'] > $ev['event_date']) continue;
        if ($t['end_date'] !== null && $t['end_date'] < $from) continue;   // finished before this period
        $starts[] = $t['start_date'];
    }
    if ($starts) $from = min($starts);
    return [$from, $ev['event_date']];
}

/** What notesEventPeriod() needs for every event of a class, in two queries: test dates per subject (sorted) and topics per subject. */
function notesEventPeriodPrefetch(PDO $db, int $classId): array {
    $pre = ['tests' => [], 'topics' => []];
    $st = $db->prepare("SELECT subject_id, event_date FROM class_events WHERE class_id = :c AND kind IN ('verifica', 'interrogazione') ORDER BY event_date");
    $st->execute([':c' => $classId]);
    foreach ($st->fetchAll() as $r) $pre['tests'][(int)$r['subject_id']][] = $r['event_date'];
    foreach (notesTopics($db, $classId) as $t) $pre['topics'][(int)$t['subject_id']][] = $t;   // keeps the start_date, id order
    return $pre;
}

/** Confirmed topics of a subject (or of the whole class), oldest first. */
function notesTopics(PDO $db, int $classId, ?int $subjectId = null): array {
    $st = $db->prepare("SELECT * FROM class_topics WHERE class_id = :c AND status = 'ok'" . ($subjectId !== null ? ' AND subject_id = :s' : '') . ' ORDER BY start_date, id');
    $st->execute([':c' => $classId] + ($subjectId !== null ? [':s' => $subjectId] : []));
    return $st->fetchAll();
}

/**
 * Which lesson days a test covers inside its period: every day, except those that belong only to topics unticked
 * for this test. Returns a function(date): bool.
 */
function notesEventDayFilter(PDO $db, array $ev): callable {
    $off = array_flip(array_map('intval', json_decode($ev['topics_off'] ?? '[]', true) ?: []));
    if (!$off) return fn(string $d): bool => true;
    $topics = notesTopics($db, (int)$ev['class_id'], (int)$ev['subject_id']);
    $last = $ev['event_date'];
    return function (string $d) use ($topics, $off, $last): bool {
        $inOff = false;
        foreach ($topics as $t) {
            if ($d < $t['start_date'] || $d > ($t['end_date'] ?: $last)) continue;
            if (!isset($off[(int)$t['id']])) return true;   // also part of a topic that is in the test
            $inOff = true;
        }
        return !$inOff;
    };
}

/**
 * Which lessons the daily AI run works on. With no topics in the class: all (as before). With topics: only the lessons
 * of a topic still open (no end yet) or inside the period of a coming test, so finished topics are left alone.
 * Returns a function(subjectId, date): bool, or null for "all".
 */
function notesAiScope(PDO $db, array $class): ?callable {
    $topics = notesTopics($db, (int)$class['id']);
    if (!$topics) return null;
    $today = classToday($class);
    $st = $db->prepare("SELECT * FROM class_events WHERE class_id = :c AND kind IN ('verifica', 'interrogazione') AND event_date >= :d");
    $st->execute([':c' => $class['id'], ':d' => (new DateTimeImmutable($today))->modify('-1 day')->format('Y-m-d')]);
    $events = [];
    foreach ($st->fetchAll() as $ev) $events[] = [(int)$ev['subject_id'], notesEventPeriod($db, $ev), notesEventDayFilter($db, $ev)];
    return function (int $subjectId, string $date) use ($topics, $events): bool {
        foreach ($topics as $t) {
            if ((int)$t['subject_id'] === $subjectId && $t['end_date'] === null && $date >= $t['start_date']) return true;
        }
        foreach ($events as [$sid, [$from, $to], $ok]) {
            if ($sid === $subjectId && $date >= $from && $date <= $to && $ok($date)) return true;
        }
        return false;
    };
}

function notesSubjectOf(PDO $db, int $classId, int $subjectId): ?array {
    $st = $db->prepare('SELECT id, name FROM class_subjects WHERE id = :s AND class_id = :c');
    $st->execute([':s' => $subjectId, ':c' => $classId]);
    return $st->fetch() ?: null;
}

/** Checks an uploaded file's real type. Returns [ext, mime] or null. */
function notesFileType(string $path, string $originalName): ?array {
    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    if (!isset(NOTE_FILE_TYPES[$ext])) return null;
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path) ?: '';
    if (!in_array($mime, NOTE_FILE_TYPES[$ext], true)) return null;
    // Office files are zips: make sure the expected part is inside
    $inner = ['docx' => 'word/document.xml', 'pptx' => 'ppt/presentation.xml', 'odt' => 'content.xml', 'odp' => 'content.xml'][$ext] ?? null;
    if ($inner !== null) {
        $zip = new ZipArchive();
        if ($zip->open($path, ZipArchive::RDONLY) !== true) return null;
        $ok = $zip->locateName($inner) !== false;
        $zip->close();
        if (!$ok) return null;
    }
    return [$ext, NOTE_MIME_OUT[$ext]];
}

/** CSS of an uploaded page made harmless: no imports, no outside addresses, no scriptable values. The look (colours, sizes, layout) stays. */
function notesSanitizeCss(string $css): string {
    $css = substr($css, 0, 400000);
    $css = preg_replace('#/\*.*?\*/#s', '', $css) ?? '';
    $css = str_replace(['\\', '<', '>'], '', $css);             // escapes could hide a keyword; '<' could close the <style>
    $css = preg_replace('/@(import|charset|namespace)\b[^;{]*;?/i', '', $css) ?? '';
    // any url(...) that is not a data: picture is dropped (the browser would not load it anyway: CSP)
    $css = preg_replace_callback('/url\s*\((.*?)\)/is', fn($m) => preg_match('/^\s*[\'"]?data:(image\/(png|jpe?g|gif|webp)|font\/|application\/font)/i', $m[1]) ? $m[0] : 'none', $css) ?? '';
    $css = preg_replace('/(expression|image-set|-moz-binding|behavior|javascript\s*:)/i', 'x', $css) ?? '';
    return $css;
}

/**
 * Makes an uploaded web page safe. Nothing of the original markup is kept: the page is read into a DOM and written again
 * from an allow-list of tags and attributes (no scripts, frames, forms, event handlers, styles, links to javascript:,
 * pictures from other sites). Returns [clean html, plain text] or null when it cannot be read.
 * The file is also served with a CSP that forbids scripts and any request (see the "file" action), so this is a second wall.
 */
function notesSanitizeHtml(string $raw): ?array {
    if (!class_exists('DOMDocument') || $raw === '') return null;
    $raw = substr($raw, 0, 12 * 1048576);
    if (!preg_match('//u', $raw)) {
        $raw = function_exists('mb_convert_encoding') ? mb_convert_encoding($raw, 'UTF-8', 'Windows-1252') : (string)iconv('Windows-1252', 'UTF-8//IGNORE', $raw);
    }
    $raw = preg_replace('/^\xEF\xBB\xBF/', '', $raw) ?? $raw;
    $dom = new DOMDocument();
    $prev = libxml_use_internal_errors(true);
    $ok = $dom->loadHTML('<?xml encoding="UTF-8">' . $raw, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors();
    libxml_use_internal_errors($prev);
    if (!$ok) return null;

    $keep = array_flip(['h1','h2','h3','h4','h5','h6','p','div','span','a','ul','ol','li','table','thead','tbody','tfoot','tr','td','th','caption',
        'img','br','hr','pre','code','kbd','samp','b','i','u','s','strong','em','mark','small','blockquote','q','cite','sup','sub','figure','figcaption',
        'section','article','header','footer','nav','main','aside','dl','dt','dd','abbr','del','ins','details','summary','center']);
    $drop = array_flip(['script','style','iframe','frame','frameset','object','embed','applet','noscript','template','svg','math','form','input','button',
        'textarea','select','option','link','meta','base','head','audio','video','source','track','canvas','map','area','dialog','title']);
    $block = array_flip(['h1','h2','h3','h4','h5','h6','p','div','ul','ol','li','table','tr','pre','blockquote','figure','figcaption','section','article','header','footer','nav','main','aside','dl','dt','dd','caption','details','summary','center','hr']);
    $text = '';
    $budget = 4000000;   // output size cap (bytes)

    $walk = function (DOMNode $n) use (&$walk, $keep, $drop, $block, &$text, &$budget): string {
        $out = '';
        foreach ($n->childNodes as $c) {
            if ($budget <= 0) break;
            if ($c->nodeType === XML_TEXT_NODE || $c->nodeType === XML_CDATA_SECTION_NODE) {
                $t = (string)$c->nodeValue;
                $text .= $t;
                $out .= htmlspecialchars($t, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
                $budget -= strlen($t);
                continue;
            }
            if ($c->nodeType !== XML_ELEMENT_NODE) continue;   // comments, processing instructions
            $tag = strtolower($c->nodeName);
            if (isset($drop[$tag])) continue;
            if (!isset($keep[$tag])) { $out .= $walk($c); continue; }   // unknown tag: keep only its content
            if ($tag === 'br') { $text .= "\n"; $out .= '<br>'; continue; }
            if ($tag === 'hr') { $text .= "\n"; $out .= '<hr>'; continue; }
            $attrs = '';
            foreach (['class', 'id', 'lang', 'dir', 'title', 'align'] as $a) {
                $v = (string)$c->getAttribute($a);
                if ($v !== '' && strlen($v) < 300 && preg_match('/^[\p{L}\p{N} _\-:.,()]+$/u', $v)) $attrs .= " $a=\"" . htmlspecialchars($v, ENT_QUOTES, 'UTF-8') . '"';
            }
            $st = (string)$c->getAttribute('style');
            if ($st !== '' && strlen($st) < 4000 && ($st = notesSanitizeCss($st)) !== '') $attrs .= ' style="' . htmlspecialchars($st, ENT_QUOTES, 'UTF-8') . '"';
            if ($tag === 'a') {
                $href = trim((string)$c->getAttribute('href'));
                if (preg_match('#^(https?://|mailto:)#i', $href) && !preg_match('/[\x00-\x1F\s]/', $href)) $attrs .= ' href="' . htmlspecialchars($href, ENT_QUOTES, 'UTF-8') . '" rel="noopener noreferrer nofollow" target="_blank"';
            } elseif ($tag === 'img') {
                $src = trim((string)$c->getAttribute('src'));
                $alt = (string)$c->getAttribute('alt');
                if (preg_match('#^data:image/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$#i', $src) && strlen($src) < 6000000) {
                    $budget -= strlen($src);
                    $out .= '<img' . $attrs . ' src="' . $src . '" alt="' . htmlspecialchars($alt, ENT_QUOTES, 'UTF-8') . '">';
                    if ($alt !== '') $text .= "\n[Immagine: $alt]\n";
                } elseif ($alt !== '') {
                    $text .= "\n[Immagine: $alt]\n";
                    $out .= '<em>[' . htmlspecialchars($alt, ENT_QUOTES, 'UTF-8') . ']</em>';
                }
                continue;
            } elseif ($tag === 'td' || $tag === 'th') {
                foreach (['colspan', 'rowspan'] as $a) { $v = (int)$c->getAttribute($a); if ($v > 1 && $v <= 50) $attrs .= " $a=\"$v\""; }
                foreach (['width', 'height'] as $a) { $v = trim((string)$c->getAttribute($a)); if (preg_match('/^\d{1,4}%?$/', $v)) $attrs .= " $a=\"$v\""; }
            }
            if (isset($block[$tag])) $text .= "\n";
            elseif ($tag === 'td' || $tag === 'th') $text .= "\t";
            $inner = $walk($c);
            if (isset($block[$tag])) $text .= "\n";
            $out .= "<$tag$attrs>$inner</$tag>";
        }
        return $out;
    };
    // the page's own <style> blocks (cleaned): so the page looks as its author made it
    $pageCss = '';
    foreach ($dom->getElementsByTagName('style') as $styleNode) {
        $media = strtolower(trim((string)$styleNode->getAttribute('media')));
        if ($media === 'print') continue;
        $pageCss .= notesSanitizeCss((string)$styleNode->textContent) . "\n";
        if (strlen($pageCss) > 400000) break;
    }
    $bodyNode = $dom->getElementsByTagName('body')->item(0) ?? $dom->documentElement;
    if (!$bodyNode) return null;
    $body = $walk($bodyNode);
    $bodyAttrs = '';
    $bst = (string)$bodyNode->getAttribute('style');
    if ($bst !== '' && strlen($bst) < 4000 && ($bst = notesSanitizeCss($bst)) !== '') $bodyAttrs .= ' style="' . htmlspecialchars($bst, ENT_QUOTES, 'UTF-8') . '"';
    $bcl = (string)$bodyNode->getAttribute('class');
    if ($bcl !== '' && preg_match('/^[\p{L}\p{N} _\-]{1,200}$/u', $bcl)) $bodyAttrs .= ' class="' . htmlspecialchars($bcl, ENT_QUOTES, 'UTF-8') . '"';
    $bbg = trim((string)$bodyNode->getAttribute('bgcolor'));
    if (preg_match('/^#?[0-9a-fA-F]{3,8}$/', $bbg)) $bodyAttrs .= ' bgcolor="' . htmlspecialchars($bbg, ENT_QUOTES, 'UTF-8') . '"';
    $text = trim(preg_replace(["/[ \\t]+\\n/", "/\\n{3,}/", "/[ \\t]{2,}/"], ["\n", "\n\n", ' '], str_replace("\xC2\xA0", ' ', $text)) ?? '');
    if ($text === '') return null;
    $css = 'body{font:16px/1.55 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem;color:#1a1a1a;background:#fff;overflow-wrap:anywhere}'
         . 'img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #bbb;padding:.3rem .5rem}'
         . 'pre,code{font-family:ui-monospace,monospace;background:#f2f2f2}pre{padding:.6rem;overflow:auto}blockquote{border-left:3px solid #bbb;margin-left:0;padding-left:1rem}';
    $html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' . $css . '</style>' . ($pageCss !== '' ? '<style>' . $pageCss . '</style>' : '') . '</head><body' . $bodyAttrs . '>' . $body . '</body></html>';
    return [$html, $text];
}

/** Plain text of an XML part: one line per paragraph, entities decoded. */
function notesXmlText(string $xml, string $paragraphTag): string {
    $xml = preg_replace('#</' . preg_quote($paragraphTag, '#') . '>#', "\n", $xml) ?? '';
    $xml = preg_replace('#<(w:tab|text:tab)[^>]*/>#', "\t", $xml) ?? '';
    $xml = preg_replace('#<(w:br|a:br|text:line-break)[^>]*/>#', "\n", $xml) ?? '';
    $text = html_entity_decode(strip_tags($xml), ENT_QUOTES | ENT_XML1, 'UTF-8');
    return trim(preg_replace("/\n{3,}/", "\n\n", $text) ?? '');
}

/**
 * Text that can be read without the AI. Returns [text, status]: status 'done' with the text,
 * 'pending' for photos and PDFs (transcribed by the AI later), 'failed' if a document is unreadable.
 */
function notesExtractText(string $path, string $ext): array {
    if (in_array($ext, ['txt', 'md'], true)) {
        $text = (string)file_get_contents($path, false, null, 0, NOTE_TEXT_MAX * 4);
        if (!preg_match('//u', $text)) {   // not UTF-8: old Windows text files (mbstring may be missing)
            $text = function_exists('mb_convert_encoding')
                ? mb_convert_encoding($text, 'UTF-8', 'Windows-1252')
                : (string)iconv('Windows-1252', 'UTF-8//IGNORE', $text);
        }
        return [textCut($text, NOTE_TEXT_MAX), 'done'];
    }
    if (in_array($ext, ['html', 'htm'], true)) {
        $res = notesSanitizeHtml((string)file_get_contents($path));
        return $res && trim($res[1]) !== '' ? [textCut($res[1], NOTE_TEXT_MAX), 'done'] : [null, 'failed'];
    }
    if (!in_array($ext, ['docx', 'pptx', 'odt', 'odp'], true)) return [null, 'pending'];

    $zip = new ZipArchive();
    if ($zip->open($path, ZipArchive::RDONLY) !== true) return [null, 'failed'];
    if ($zip->numFiles > 5000) { $zip->close(); return [null, 'failed']; }
    $parts = [];
    if ($ext === 'docx') {
        $parts[] = notesXmlText((string)notesZipEntry($zip, 'word/document.xml'), 'w:p');
    } elseif ($ext === 'pptx') {
        $slides = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = (string)$zip->getNameIndex($i);
            if (preg_match('#^ppt/slides/slide(\d+)\.xml$#', $name, $m)) $slides[(int)$m[1]] = $name;
        }
        ksort($slides);
        $size = 0;
        foreach ($slides as $n => $name) {
            if ($size > NOTE_TEXT_MAX * 4) break;   // bytes: already more than what is kept (a small zip can hold gigabytes of text)
            $text = notesXmlText((string)notesZipEntry($zip, $name), 'a:p');
            $notes = notesZipEntry($zip, "ppt/notesSlides/notesSlide$n.xml");
            $parts[] = "--- Slide $n ---\n" . $text
                . ($notes !== false && ($nt = notesXmlText($notes, 'a:p')) !== '' ? "\n[Note: $nt]" : '');
            $size += strlen(end($parts));
        }
    } else {
        $parts[] = notesXmlText((string)notesZipEntry($zip, 'content.xml'), 'text:p');
    }
    $zip->close();
    $text = trim(implode("\n\n", $parts));
    return $text === '' ? [null, 'failed'] : [textCut($text, NOTE_TEXT_MAX), 'done'];
}

/** One entry of an office zip, refused (false) when it would inflate past 8 MB: a zip bomb must not fill the memory. */
function notesZipEntry(ZipArchive $zip, string $name) {
    $st = $zip->statName($name);
    if (!$st || $st['size'] > 8 * 1048576) return false;
    return $zip->getFromName($name);
}

function notesFormatItem(array $item, array $files, int $me, bool $canManage): array {
    return [
        'id' => (int)$item['id'],
        'subject_id' => (int)$item['subject_id'],
        'subject' => $item['subject'] ?? '',
        'kind' => $item['kind'],
        'lesson_date' => $item['lesson_date'],
        'period' => $item['period'] !== null ? (int)$item['period'] : null,
        'title' => $item['title'],
        'body' => $item['body'],
        'author' => $item['author'] ?? null,
        'mine' => (int)$item['author_id'] === $me,
        'can_edit' => $canManage || (int)$item['author_id'] === $me,
        'source' => $item['source'],
        'topic_id' => isset($item['topic_id']) && $item['topic_id'] !== null ? (int)$item['topic_id'] : null,
        'created_at' => (int)$item['created_at'],
        'files' => array_map(fn($f) => [
            'id' => (int)$f['id'], 'name' => $f['original_name'], 'mime' => $f['mime'],
            'size' => (int)$f['size'], 'text_status' => $f['text_status'], 'can_delete' => $canManage || (int)$item['author_id'] === $me,
        ], $files),
    ];
}

function notesFormatEvent(array $e, int $me, bool $canManage): array {
    return [
        'id' => (int)$e['id'], 'subject_id' => (int)$e['subject_id'], 'subject' => $e['subject'] ?? '',
        'kind' => $e['kind'], 'date' => $e['event_date'], 'title' => $e['title'], 'topics' => $e['topics'],
        'period_from' => $e['period_from'] ?? null, 'period_to' => $e['period_to'] ?? null,
        'topics_off' => array_map('intval', json_decode($e['topics_off'] ?? '[]', true) ?: []),
        'author' => $e['author'] ?? null, 'can_edit' => $canManage || (int)$e['author_id'] === $me,
    ];
}


/**
 * Full-text search in the material of ONE class (the index has no quizzes and no unfinished documents). $match: FTS5 expression;
 * $text: the SQL that gives the 'snip' column (a snippet, or the whole body). Best rows first. The caller has already checked the class.
 */
function notesSearchRows(PDO $db, int $classId, string $match, int $subjectId, string $text, int $limit): array {
    // the index holds only the text; subject, day and the rest come from the real rows (the row number of the index says which: migrateV81)
    $st = $db->prepare("SELECT notes_fts.kind, notes_fts.rowid / 3 AS id, notes_fts.title, $text AS snip,
                           COALESCE(i.subject_id, d.subject_id) AS subject_id, COALESCE(i.lesson_date, d.lesson_date) AS lesson_date,
                           f.original_name, f.mime, f.size, f.text_status, i.id AS item_id, i.kind AS item_kind, i.title AS item_title, i.body AS item_body,
                           CASE WHEN LENGTH(cm.display_name) > 0 THEN cm.display_name ELSE a.username END AS author, d.kind AS doc_kind, d.author_id AS doc_author
                    FROM notes_fts
                    LEFT JOIN class_item_files f ON notes_fts.kind = 'file' AND f.id = notes_fts.rowid / 3
                    LEFT JOIN class_items i ON i.id = CASE notes_fts.kind WHEN 'item' THEN notes_fts.rowid / 3 WHEN 'file' THEN f.item_id END
                    LEFT JOIN class_docs d ON notes_fts.kind = 'doc' AND d.id = notes_fts.rowid / 3
                    LEFT JOIN accounts a ON a.id = i.author_id
                    LEFT JOIN class_members cm ON cm.class_id = i.class_id AND cm.user_id = i.author_id
                    WHERE CAST(notes_fts.class_id AS INTEGER) = :c AND notes_fts MATCH :m AND COALESCE(i.id, d.id) IS NOT NULL"
                 . ($subjectId ? ' AND COALESCE(i.subject_id, d.subject_id) = CAST(:s AS INTEGER)' : '') . " ORDER BY rank LIMIT $limit");
    $st->execute([':c' => $classId, ':m' => $match] + ($subjectId ? [':s' => $subjectId] : []));
    return $st->fetchAll();
}

/** The documents of a test follow it to its subject and its day of now (a test put under the wrong subject, then corrected). */
function notesAlignEventDocs(PDO $db, int $classId): void {
    $db->prepare('UPDATE class_docs SET (subject_id, lesson_date) = (SELECT e.subject_id, e.event_date FROM class_events e WHERE e.id = class_docs.event_id)
                  WHERE class_id = :c AND EXISTS (SELECT 1 FROM class_events e WHERE e.id = class_docs.event_id AND (e.subject_id != class_docs.subject_id OR e.event_date IS NOT class_docs.lesson_date))')
       ->execute([':c' => $classId]);
}

/* ---------- question pools: custom quizzes and the questions asked in class ---------- */

/** The question a test or a made-to-measure quiz was built from, or null when that quiz has been written again since (its number is another question now). */
function notesSourceQuestion(PDO $db, int $docId, int $q, string $shown): ?array {
    $st = $db->prepare("SELECT content FROM class_docs WHERE id = :d AND kind = 'quiz'");
    $st->execute([':d' => $docId]);
    $now = json_decode((string)$st->fetchColumn(), true)['questions'][$q] ?? null;
    // a true/false one shows "<question> — <option>"
    return is_array($now) && ($shown === $now['question'] || str_starts_with($shown, $now['question'] . ' — ')) ? $now : null;
}

/** The multiple-choice questions of the class quizzes: [{doc_id, q, question, options, answer, explanation, prof, topic, subject_id}]. */
function notesQuizPool(PDO $db, int $classId, int $subjectId = 0): array {
    $st = $db->prepare("SELECT id, subject_id, content FROM class_docs WHERE class_id = :c AND kind = 'quiz' AND status = 'ok'" . ($subjectId ? ' AND subject_id = :s' : ''));
    $st->execute($subjectId ? [':c' => $classId, ':s' => $subjectId] : [':c' => $classId]);
    $pool = [];
    foreach ($st->fetchAll() as $d) {
        $qs = json_decode($d['content'], true)['questions'] ?? [];
        foreach ($qs as $i => $q) {
            if (!is_array($q) || !isset($q['question'], $q['options'], $q['answer']) || !is_array($q['options']) || count($q['options']) < 2) continue;
            $pool[] = ['doc_id' => (int)$d['id'], 'q' => (int)$i, 'question' => (string)$q['question'], 'options' => array_map('strval', array_values($q['options'])),
                       'answer' => (int)$q['answer'], 'explanation' => (string)($q['explanation'] ?? ''), 'prof' => !empty($q['prof']),
                       'topic' => (string)($q['topic'] ?? ''), 'subject_id' => (int)$d['subject_id']];
        }
    }
    return $pool;
}

/** Meaningful words of a question (3+ letters, no filler words), to recognise the same question asked in other words. */
function notesWords(string $s): array {
    static $stop = ['che', 'per', 'del', 'della', 'delle', 'dei', 'degli', 'come', 'cosa', 'qual', 'quale', 'quali', 'sono', 'nel', 'nella', 'nelle', 'alla', 'alle', 'allo',
                    'con', 'una', 'uno', 'gli', 'fra', 'tra', 'spiega', 'spiegare', 'dimmi', 'dici', 'parla', 'perché', 'perche', 'cos', 'più', 'sul', 'sulla', 'dal', 'dalla', 'questo', 'questa'];
    preg_match_all('/[\p{L}\p{N}]{3,}/u', function_exists('mb_strtolower') ? mb_strtolower($s) : strtolower($s), $m);
    return array_values(array_diff(array_unique($m[0]), $stop));
}

/**
 * The open questions asked in class (documents "domande"), the same question asked on different days counted together:
 * [{domanda, risposta, origine, count, dates[], subject_id, doc_id, topic_id}] (the document the answer comes from) with the most asked first (the teacher's before the AI's).
 */
function notesAskedQuestions(PDO $db, int $classId, int $subjectId = 0): array {
    $st = $db->prepare("SELECT id, topic_id, subject_id, lesson_date, content FROM class_docs WHERE class_id = :c AND kind = 'domande' AND status = 'ok'" . ($subjectId ? ' AND subject_id = :s' : '') . ' ORDER BY lesson_date');
    $st->execute($subjectId ? [':c' => $classId, ':s' => $subjectId] : [':c' => $classId]);
    $groups = [];
    $index = [];   // "subject:word" => the groups with that word: only those can be the same question (a year of lessons has thousands)
    foreach ($st->fetchAll() as $d) {
        foreach ((json_decode($d['content'], true)['domande'] ?? []) as $q) {
            if (!is_array($q) || trim((string)($q['domanda'] ?? '')) === '') continue;
            $w = notesWords((string)$q['domanda']);
            $hit = null;
            $near = [];
            foreach ($w as $x) $near += array_flip($index[$d['subject_id'] . ':' . $x] ?? []);
            ksort($near);
            foreach (array_keys($near) as $k) {
                $g = $groups[$k];
                $common = count(array_intersect($w, $g['words']));
                $small = min(count($w), count($g['words']));
                // the same question in other words: most of the shorter one's words are in the other (a very short one must match almost fully)
                if ($small > 0 && $common >= min(2, $small) && $common / $small >= ($small <= 3 ? 0.8 : 0.6)) { $hit = $k; break; }
            }
            $prof = ($q['origine'] ?? '') === 'prof';
            if ($hit === null) {
                foreach ($w as $x) $index[$d['subject_id'] . ':' . $x][] = count($groups);
                $groups[] = ['domanda' => (string)$q['domanda'], 'risposta' => (string)($q['risposta'] ?? ''), 'origine' => $prof ? 'prof' : 'ai', 'words' => $w,
                             'count' => $prof ? 1 : 0, 'dates' => $d['lesson_date'] ? [$d['lesson_date']] : [], 'subject_id' => (int)$d['subject_id'],
                             'doc_id' => (int)$d['id'], 'topic_id' => (int)$d['topic_id']];
            } else {
                $g = &$groups[$hit];
                if ($prof) { $g['count']++; $g['origine'] = 'prof'; }
                if ($d['lesson_date'] && !in_array($d['lesson_date'], $g['dates'], true)) $g['dates'][] = $d['lesson_date'];
                if ($g['risposta'] === '' && !empty($q['risposta'])) [$g['risposta'], $g['doc_id'], $g['topic_id']] = [(string)$q['risposta'], (int)$d['id'], (int)$d['topic_id']];
                unset($g);
            }
        }
    }
    usort($groups, fn($a, $b) => ($b['origine'] === 'prof') <=> ($a['origine'] === 'prof') ?: $b['count'] <=> $a['count'] ?: strcmp($a['domanda'], $b['domanda']));
    return array_map(function ($g) { unset($g['words']); return $g; }, $groups);
}


/**
 * Lessons already held (days before today, inside the chosen dates, at most 60 days back) for which nobody uploaded anything:
 * [{date, subject_id, subject}], newest first. Empty when the option is off. Days without lessons are not counted.
 */
function notesMissing(PDO $db, array $class): array {
    $set = notesMissingSettings($class);
    if (!$set['on'] || !classValidDate($set['from'])) return [];
    $today = classToday($class);
    $last = (new DateTimeImmutable($today))->modify('-1 day')->format('Y-m-d');
    if (classValidDate($set['to']) && $set['to'] < $last) $last = $set['to'];
    $first = max($set['from'], (new DateTimeImmutable($today))->modify('-60 days')->format('Y-m-d'));
    if ($first > $last) return [];
    $st = $db->prepare('SELECT DISTINCT subject_id, lesson_date FROM class_items WHERE class_id = :c AND lesson_date BETWEEN :f AND :t');
    $st->execute([':c' => $class['id'], ':f' => $first, ':t' => $last]);
    $have = [];
    foreach ($st->fetchAll() as $r) $have[$r['lesson_date'] . ':' . $r['subject_id']] = true;
    $names = array_column(classSubjects($db, (int)$class['id']), 'name', 'id');
    $out = [];
    $timetable = null;
    for ($d = new DateTimeImmutable($last); $d->format('Y-m-d') >= $first; $d = $d->modify('-1 day')) {
        $date = $d->format('Y-m-d');
        if (!$timetable || $date < $timetable['valid_from']) $timetable = classTimetableFor($db, (int)$class['id'], $date);
        if (!$timetable) break;   // before the first timetable of the class
        $seen = [];
        foreach (notesLessonsOn($db, $class, $date, $timetable) as $l) {
            $sid = (int)$l['subject_id'];
            if (isset($seen[$sid]) || in_array($sid, $set['subjects_off'], true) || in_array("$date:$sid", $set['skip'], true) || isset($have["$date:$sid"])) continue;
            $seen[$sid] = true;
            $out[] = ['date' => $date, 'subject_id' => $sid, 'subject' => $names[$sid] ?? '?'];
        }
    }
    return $out;
}


/* ---------- material by date AND topic ---------- */

/**
 * Puts each upload of a subject under its topic: the topic (confirmed in the calendar) that covers the lesson day, when there is exactly one.
 * What a person chose by hand (topic_manual) is never touched; a day with two topics at once stays unassigned until someone picks.
 * Also tells the study documents which topic they are about, when all the material of their lesson is of that topic.
 */
function notesAssignTopics(PDO $db, int $classId, int $subjectId = 0): void {
    $topics = [];
    foreach (notesTopics($db, $classId, $subjectId ?: null) as $t) $topics[(int)$t['subject_id']][] = $t;
    $where = $subjectId ? ' AND subject_id = :s' : '';
    $items = $db->prepare("SELECT id, subject_id, lesson_date, topic_id FROM class_items WHERE class_id = :c AND topic_manual = 0$where");
    $items->execute([':c' => $classId] + ($subjectId ? [':s' => $subjectId] : []));
    $set = $db->prepare('UPDATE class_items SET topic_id = :t WHERE id = :id');
    foreach ($items->fetchAll() as $it) {
        $cover = array_values(array_filter($topics[(int)$it['subject_id']] ?? [], fn($t) => $t['start_date'] <= $it['lesson_date'] && ($t['end_date'] === null || $t['end_date'] >= $it['lesson_date'])));
        $want = count($cover) === 1 ? (int)$cover[0]['id'] : null;
        if ($want !== ($it['topic_id'] === null ? null : (int)$it['topic_id'])) $set->execute([':t' => $want, ':id' => $it['id']]);
    }
    // documents of a lesson day: the topic when every upload of that day has the same one
    $docs = $db->prepare("SELECT id, subject_id, lesson_date, doc_key, topic_id FROM class_docs WHERE class_id = :c AND kind IN ('lezione', 'domande', 'schema') AND event_id IS NULL AND lesson_date IS NOT NULL$where");
    $docs->execute([':c' => $classId] + ($subjectId ? [':s' => $subjectId] : []));
    $day = $db->prepare('SELECT DISTINCT topic_id FROM class_items WHERE class_id = :c AND subject_id = :s AND lesson_date = :d');
    $upd = $db->prepare('UPDATE class_docs SET topic_id = :t WHERE id = :id');
    foreach ($docs->fetchAll() as $d) {
        if (preg_match('/:t(\d+)$/', $d['doc_key'], $m)) { $want = in_array((int)$m[1], array_column($topics[(int)$d['subject_id']] ?? [], 'id')) ? (int)$m[1] : null; }       // split by topic: the key says it (unless the topic was deleted)
        else {
            $day->execute([':c' => $classId, ':s' => $d['subject_id'], ':d' => $d['lesson_date']]);
            $vals = $day->fetchAll(PDO::FETCH_COLUMN);
            $want = count($vals) === 1 && $vals[0] !== null ? (int)$vals[0] : null;
        }
        if ($want !== ($d['topic_id'] === null ? null : (int)$d['topic_id'])) $upd->execute([':t' => $want, ':id' => $d['id']]);
    }
}

/** Topics a member may pick for an upload of this subject on this day: the confirmed ones that cover it, plus those that start later (still open). */
function notesTopicChoices(PDO $db, int $classId, int $subjectId): array {
    return array_map(fn($t) => ['id' => (int)$t['id'], 'name' => $t['name'], 'start' => $t['start_date'], 'end' => $t['end_date']], notesTopics($db, $classId, $subjectId));
}

/**
 * Which uploads count for a test: those of its study period, except what belongs to a topic unticked for it. An upload with its own
 * topic follows that topic; one without follows the day rule (notesEventDayFilter). Returns a function(item row): bool.
 */
function notesEventItemFilter(PDO $db, array $ev): callable {
    $off = array_flip(array_map('intval', json_decode($ev['topics_off'] ?? '[]', true) ?: []));
    $dayOk = notesEventDayFilter($db, $ev);
    return function (array $it) use ($off, $dayOk): bool {
        if (!empty($it['topic_id'])) return !isset($off[(int)$it['topic_id']]);
        return $dayOk($it['lesson_date']);
    };
}
