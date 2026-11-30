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
