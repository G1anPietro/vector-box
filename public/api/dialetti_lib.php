<?php
// public/api/dialetti_lib.php — dialect dictionary: the list of dialects, text folding, audio sniffing, the seed entries.
require_once __DIR__ . '/helpers.php';

/** Adding a dialect = one line here (no migration). Key = id stored in dialect_words.dialect. */
const DIALECTS = [
    'pavese'      => ['it' => 'Pavese',      'en' => 'Pavese',      'area_it' => 'Pavia e provincia',   'area_en' => 'Pavia and its province'],
    'veneto'      => ['it' => 'Veneto',      'en' => 'Venetan',     'area_it' => 'Veneto',              'area_en' => 'Veneto'],
    'bergamasco'  => ['it' => 'Bergamasco',  'en' => 'Bergamasque', 'area_it' => 'Bergamo e provincia', 'area_en' => 'Bergamo and its province'],
    'napoletano'  => ['it' => 'Napoletano',  'en' => 'Neapolitan',  'area_it' => 'Napoli e Campania',   'area_en' => 'Naples and Campania'],
    'romano'      => ['it' => 'Romano',      'en' => 'Roman',       'area_it' => 'Roma e Lazio',        'area_en' => 'Rome and Lazio'],
    'siciliano'   => ['it' => 'Siciliano',   'en' => 'Sicilian',    'area_it' => 'Sicilia',                    'area_en' => 'Sicily'],
    'sardo'       => ['it' => 'Sardo',       'en' => 'Sardinian',   'area_it' => 'Sardegna',                   'area_en' => 'Sardinia'],
    'friulano'    => ['it' => 'Friulano',    'en' => 'Friulian',    'area_it' => 'Friuli',                     'area_en' => 'Friuli'],
    'piemontese'  => ['it' => 'Piemontese',  'en' => 'Piedmontese', 'area_it' => 'Piemonte',                   'area_en' => 'Piedmont'],
    'milanese'    => ['it' => 'Milanese',    'en' => 'Milanese',    'area_it' => 'Milano e dintorni',          'area_en' => 'Milan and around'],
    'genovese'    => ['it' => 'Ligure (genovese)', 'en' => 'Ligurian (Genoese)', 'area_it' => 'Liguria e Genova', 'area_en' => 'Liguria and Genoa'],
    'toscano'     => ['it' => 'Toscano (fiorentino)', 'en' => 'Tuscan (Florentine)', 'area_it' => 'Toscana',    'area_en' => 'Tuscany'],
    'bolognese'   => ['it' => 'Bolognese',   'en' => 'Bolognese',   'area_it' => 'Bologna e Romagna',          'area_en' => 'Bologna and Romagna'],
    'barese'      => ['it' => 'Pugliese (barese)', 'en' => 'Apulian (Bari)', 'area_it' => 'Bari e Puglia',     'area_en' => 'Bari and Apulia'],
    'calabrese'   => ['it' => 'Calabrese',   'en' => 'Calabrian',   'area_it' => 'Calabria',                   'area_en' => 'Calabria'],
    'umbro'       => ['it' => 'Umbro',       'en' => 'Umbrian',     'area_it' => 'Umbria',                     'area_en' => 'Umbria'],
    'marchigiano' => ['it' => 'Marchigiano', 'en' => 'Marchigiano', 'area_it' => 'Marche',                     'area_en' => 'The Marche'],
    'trentino'    => ['it' => 'Trentino',    'en' => 'Trentino',    'area_it' => 'Trentino',                   'area_en' => 'Trentino'],
];

const DIALECT_AUDIO_MAX_BYTES = 1572864;   // 1.5 MB
const DIALECT_AUDIO_MAX_MS = 20000;

function dialectAudioDir(): string { return dirname(__DIR__, 2) . '/data/dialect_audio'; }

/** Lower case, no accents, single spaces: for search and duplicate checks. */
function dialectFold(string $s): string {
    $s = function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
    $s = strtr($s, ['à' => 'a', 'á' => 'a', 'â' => 'a', 'ä' => 'a', 'è' => 'e', 'é' => 'e', 'ê' => 'e', 'ë' => 'e', 'ì' => 'i', 'í' => 'i', 'î' => 'i', 'ï' => 'i',
                    'ò' => 'o', 'ó' => 'o', 'ô' => 'o', 'ö' => 'o', 'ù' => 'u', 'ú' => 'u', 'û' => 'u', 'ü' => 'u', 'ç' => 'c', 'ñ' => 'n', '’' => "'"]);
    return trim(preg_replace('/\s+/u', ' ', $s) ?? $s);
}

/** Text typed by a person: no control characters, single spaces, cut to $max. */
function dialectClean(string $s, int $max): string {
    return textCut(trim(preg_replace('/\s+/u', ' ', preg_replace('/[\x00-\x1f\x7f]/u', ' ', $s) ?? '') ?? ''), $max);
}

/** Looks at the first bytes of a file: [mime, extension] of the audio formats we accept, or null. The client's mime is never believed. */
function dialectSniffAudio(string $path): ?array {
    $h = (string)@file_get_contents($path, false, null, 0, 16);
    if (strlen($h) < 12) return null;
    if (substr($h, 0, 4) === "\x1A\x45\xDF\xA3") return ['audio/webm', 'webm'];
    if (substr($h, 0, 4) === 'OggS') return ['audio/ogg', 'ogg'];
    if (substr($h, 0, 4) === 'RIFF' && substr($h, 8, 4) === 'WAVE') return ['audio/wav', 'wav'];
    if (substr($h, 4, 4) === 'ftyp') return ['audio/mp4', 'm4a'];
    if (substr($h, 0, 3) === 'ID3' || (ord($h[0]) === 0xFF && (ord($h[1]) & 0xE0) === 0xE0)) return ['audio/mpeg', 'mp3'];
    return null;
}

/** The sentences of "Come si dice da te?" on the home page (lib/dialetti-frasi.json, in Italian): one a day, in turn. */
function dialectPhrases(): array { return json_decode((string)file_get_contents(dirname(__DIR__, 2) . '/lib/dialetti-frasi.json'), true) ?: []; }

/** The sentence of a day ('2026-12-27') and how it is said in the dialects that already have it: the last approved entry of each one, at most four. */
function dialectToday(PDO $db, string $day): ?array {
    $all = dialectPhrases();
    if (!$all) return null;
    $phrase = $all[intdiv(strtotime($day . ' UTC'), 86400) % count($all)];
    $st = $db->prepare("SELECT dialect, term, MAX(id) FROM dialect_words WHERE status = 'approved' AND meaning_norm = :m GROUP BY dialect ORDER BY MAX(id) DESC LIMIT 4");
    $st->execute([':m' => dialectFold($phrase)]);
    return ['phrase' => $phrase, 'said' => $st->fetchAll(PDO::FETCH_ASSOC)];
}

/** True when this word with this meaning is already there (approved or waiting). */
function dialectKnown(PDO $db, string $dialect, string $term, string $meaning): bool {
    $st = $db->prepare("SELECT 1 FROM dialect_words WHERE dialect = :d AND term_norm = :t AND meaning_norm = :m AND status != 'rejected' LIMIT 1");
    $st->execute([':d' => $dialect, ':t' => dialectFold($term), ':m' => dialectFold($meaning)]);
    return (bool)$st->fetchColumn();
}

/** Adds an entry; $author null = somebody without an account. $audio = [file, mime, ms]. Returns its id. */
function dialectAdd(PDO $db, string $dialect, string $kind, string $term, string $meaning, string $example, array $audio, ?int $author, bool $approved): int {
    $db->prepare('INSERT INTO dialect_words (dialect, kind, term, meaning_it, example, term_norm, meaning_norm, example_norm, audio_file, audio_mime, audio_ms, author_id, status, created_at, decided_at)
                  VALUES (:d, :k, :t, :m, :e, :tn, :mn, :en, :af, :am, :ms, :u, :s, :n, :dn)')
       ->execute([':d' => $dialect, ':k' => $kind, ':t' => $term, ':m' => $meaning, ':e' => $example, ':tn' => dialectFold($term), ':mn' => dialectFold($meaning), ':en' => dialectFold($example),
                  ':af' => $audio[0], ':am' => $audio[1], ':ms' => $audio[2], ':u' => $author, ':s' => $approved ? 'approved' : 'pending', ':n' => time(), ':dn' => $approved ? time() : 0]);
    return (int)$db->lastInsertId();
}

function dialectRow(array $r, bool $withAuthor = false): array {
    $o = ['id' => (int)$r['id'], 'dialect' => (string)$r['dialect'], 'kind' => (string)$r['kind'], 'term' => (string)$r['term'],
          'meaning' => (string)$r['meaning_it'], 'example' => (string)$r['example'], 'has_audio' => $r['audio_file'] !== null && $r['audio_file'] !== '',
          'audio_ms' => (int)$r['audio_ms'], 'status' => (string)$r['status'], 'created_at' => (int)$r['created_at']];
    if ($withAuthor) { $o['reports'] = (int)$r['reports']; $o['author'] = (string)($r['username'] ?? ''); }
    return $o;
}

/** Entries of the site itself (author NULL, approved, no audio). Only words that are real, common and correctly spelled. */
function dialectSeed(PDO $db): void {
    $seed = [
        ['romano', 'word', 'daje', 'dai, forza (incoraggiamento o approvazione)', 'Daje, che ce la famo!'],
        ['romano', 'word', 'anvedi', 'guarda un po\' (stupore o ironia)', 'Anvedi chi se vede!'],
        ['romano', 'word', 'regà', 'ragazzi, amico (per chiamare qualcuno)', ''],
        ['napoletano', 'word', 'guaglione', 'ragazzo', ''],
        ['napoletano', 'word', 'jamme', 'andiamo', ''],
        ['napoletano', 'word', 'scugnizzo', 'ragazzino di strada, monello sveglio', ''],
        ['veneto', 'word', 'bòcia', 'ragazzo, ragazzino', ''],
        ['veneto', 'word', 'ciò', 'ehi, senti (per richiamare l\'attenzione)', ''],
        ['veneto', 'word', 'magnar', 'mangiare', ''],
        ['bergamasco', 'word', 'pota', 'esclamazione: beh, insomma, certo', ''],
    ];
    $st = $db->prepare("INSERT INTO dialect_words (dialect, kind, term, meaning_it, example, term_norm, meaning_norm, example_norm, status, created_at, decided_at)
                        VALUES (:d, :k, :t, :m, :e, :tn, :mn, :en, 'approved', :n, :n)");
    foreach ($seed as [$d, $k, $t, $m, $e]) {
        $st->execute([':d' => $d, ':k' => $k, ':t' => $t, ':m' => $m, ':e' => $e, ':tn' => dialectFold($t), ':mn' => dialectFold($m), ':en' => dialectFold($e), ':n' => time()]);
    }
}
