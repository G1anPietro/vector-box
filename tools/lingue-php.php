<?php
// tools/lingue-php.php — the English texts written in the PHP files (used by tools/lingue.js): tt('en', 'it'), tr(['en' => …]), $it ? it : en, 'error' => '…'.
// A piece that is not a plain string becomes {x}. Prints a JSON list of [file, text].
$out = [];
$text = function (array $toks): ?string {   // a string, or strings joined with anything else
    $s = ''; $has = false; $hole = false; $d = 0; $quoted = false;
    foreach ($toks as $t) {
        [$id, $v] = is_array($t) ? $t : [0, $t];
        if ($v === '"' && $d === 0) { $quoted = !$quoted; continue; }
        if (in_array($v, ['(', '[', '{', '${'], true) || $id === T_CURLY_OPEN) { $d++; $hole = true; continue; }
        if (in_array($v, [')', ']', '}'], true)) { $d--; continue; }
        if ($d > 0 || $id === T_WHITESPACE && !$quoted || $id === T_COMMENT) continue;
        if ($id === T_CONSTANT_ENCAPSED_STRING || $id === T_ENCAPSED_AND_WHITESPACE) {
            if ($hole) { $s .= '{x}'; $hole = false; }
            $s .= $id === T_CONSTANT_ENCAPSED_STRING ? stripcslashes(substr($v, 1, -1)) : stripcslashes($v); $has = true;
        } elseif ($v !== '.') $hole = true;
    }
    return $has ? $s . ($hole ? '{x}' : '') : null;
};
foreach (array_slice($argv, 1) as $file) {
    $T = token_get_all(file_get_contents($file)); $n = count($T);
    $val = fn($i) => is_array($T[$i] ?? null) ? $T[$i][1] : ($T[$i] ?? '');
    $next = function (int $i) use ($T, $n) { do $i++; while ($i < $n && is_array($T[$i]) && in_array($T[$i][0], [T_WHITESPACE, T_COMMENT], true)); return $i; };
    $expr = function (int $i, array $stop) use ($T, $n, $val) {   // the tokens up to one of $stop at this depth, and where it is
        $a = []; $d = 0; $q = 0;
        for (; $i < $n; $i++) {
            $v = $val($i);
            if ($d === 0 && $q === 0 && in_array($v, $stop, true)) break;
            if (in_array($v, ['(', '[', '{', '${'], true)) $d++;
            if (in_array($v, [')', ']', '}'], true) && --$d < 0) break;
            if ($v === '?') $q++; elseif ($v === ':' && $q) $q--;
            $a[] = $T[$i];
        }
        return [$a, $i];
    };
    $all = function (array $toks) use ($text) {   // a list of strings: each one; anything else: one text
        if (($toks[0] ?? '') !== '[' && !(is_array($toks[0] ?? null) && $toks[0][0] === T_WHITESPACE && ($toks[1] ?? '') === '[')) return [$text($toks)];
        return array_map(fn($t) => is_array($t) && $t[0] === T_CONSTANT_ENCAPSED_STRING ? stripcslashes(substr($t[1], 1, -1)) : null, $toks);
    };
    for ($i = 0; $i < $n; $i++) {
        $v = $val($i); $found = [];
        if ($v === 'tt' && $val($next($i)) === '(') $found = $all($expr($next($i) + 1, [','])[0]);
        elseif (in_array($v, ["'en'", "'error'"], true) && $val($next($i)) === '=>') $found = $all($expr($next($next($i)), [','])[0]);
        elseif ($v === '?') {
            $p = $i - 1; while ($p > 0 && trim($val($p)) === '') $p--;
            if (in_array($val($p), ['$it', "'it'", '$IT'], true)) { [, $j] = $expr($i + 1, [':']); if ($val($j) === ':') $found = $all($expr($j + 1, [',', ';', ':', '?>'])[0]); }
        }
        foreach ($found as $f) if ($f !== null && preg_match('/\p{L}{2}/u', $f)) $out[] = [$file, $f];
    }
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
