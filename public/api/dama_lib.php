<?php
// public/api/dama_lib.php — the rules of Italian draughts for the rooms (tavolo_lib.php): the server checks every move with these.
// The same rules, names and conventions as js/dama-regole.js (read its header: board of 64 characters, dark corner on the RIGHT of each player,
// row + column even = dark, white at the bottom and first to move). Change both: tests/dama.test.js compares them.

const DAMA_START = 'b.b.b.b..b.b.b.bb.b.b.b..................w.w.w.ww.w.w.w..w.w.w.w';
const DAMA_QUIET_MAX = 80;
const DAMA_REPEAT_MAX = 3;
const DAMA_DIRS = ['w' => [0, 1], 'b' => [2, 3], 'W' => [0, 1, 2, 3], 'B' => [0, 1, 2, 3]];   // up left, up right, down left, down right
const DAMA_FOES = ['w' => 'b', 'b' => 'w', 'W' => 'bB', 'B' => 'wW'];                         // a man cannot capture a king

/** The next cell in a direction, -1 outside the board. */
function damaNear(int $c, int $dir): int {
    $y = intdiv($c, 8) + ($dir < 2 ? -1 : 1);
    $x = $c % 8 + ($dir % 2 ? 1 : -1);
    return $y < 0 || $y > 7 || $x < 0 || $x > 7 ? -1 : $y * 8 + $x;
}

/** Adds to $out every complete capture ([path, taken]) of the piece on $path[0]. */
function damaJumps(string $b, array $path, array $taken, array &$out): void {
    $from = $path[0];
    $end = true;
    foreach (DAMA_DIRS[$b[$from]] as $dir) {
        $over = damaNear($path[count($path) - 1], $dir);
        if ($over < 0 || !str_contains(DAMA_FOES[$b[$from]], $b[$over]) || in_array($over, $taken, true)) continue;
        $to = damaNear($over, $dir);
        if ($to < 0 || ($b[$to] !== '.' && $to !== $from)) continue;
        $end = false;
        damaJumps($b, [...$path, $to], [...$taken, $over], $out);
    }
    if ($end && $taken) $out[] = ['path' => $path, 'taken' => $taken];
}

/** The legal moves of 'w' or 'b': compulsory capture, then the most pieces, with a king, the most kings, where a king is met first. */
function damaLegal(string $b, string $turn): array {
    $mine = [];
    for ($c = 0; $c < 64; $c++) if (strtolower($b[$c]) === $turn) $mine[] = $c;
    $list = [];
    foreach ($mine as $c) damaJumps($b, [$c], [], $list);
    if ($list) {
        $values = array_map(function (array $m) use ($b): array {
            $kings = array_keys(array_filter($m['taken'], fn(int $c): bool => ctype_upper($b[$c])));
            return [count($m['taken']), ctype_upper($b[$m['path'][0]]) ? 1 : 0, count($kings), -($kings[0] ?? 0)];
        }, $list);
        $top = max($values);   // arrays of the same length are compared one value after the other
        return array_values(array_filter($list, fn(int $i): bool => $values[$i] === $top, ARRAY_FILTER_USE_KEY));
    }
    foreach ($mine as $c) {
        foreach (DAMA_DIRS[$b[$c]] as $dir) {
            $to = damaNear($c, $dir);
            if ($to >= 0 && $b[$to] === '.') $list[] = ['path' => [$c, $to], 'taken' => []];
        }
    }
    return $list;
}

function damaNewGame(): array {
    return ['b' => DAMA_START, 'turn' => 'w', 'quiet' => 0, 'seen' => ['w' . DAMA_START => 1], 'end' => null];
}

/** Plays a move if it is legal; false and nothing changed when it is not. The end of the game: ['winner' => 'w' | 'b' | null, 'why' => pieces | blocked | repeat | quiet]. */
function damaPlay(array &$g, array $path): bool {
    $move = null;
    foreach (damaLegal($g['b'], $g['turn']) as $m) if ($m['path'] === $path) $move = $m;
    if (!$move) return false;
    $b = $g['b'];
    $me = $g['turn'];
    $p = $b[$path[0]];
    $to = $path[count($path) - 1];
    $lasting = ctype_lower($p) || $move['taken'];   // no earlier position can come back
    foreach ([$path[0], ...$move['taken']] as $c) $b[$c] = '.';
    $b[$to] = ($p === 'w' && $to < 8) || ($p === 'b' && $to > 55) ? strtoupper($p) : $p;
    $g['b'] = $b;
    $g['turn'] = $me === 'w' ? 'b' : 'w';
    $g['quiet'] = $lasting ? 0 : $g['quiet'] + 1;
    if ($lasting) $g['seen'] = [];
    $key = $g['turn'] . $b;
    $g['seen'][$key] = ($g['seen'][$key] ?? 0) + 1;
    if (!damaLegal($b, $g['turn'])) $g['end'] = ['winner' => $me, 'why' => str_contains(strtolower($b), $g['turn']) ? 'blocked' : 'pieces'];
    elseif ($g['seen'][$key] >= DAMA_REPEAT_MAX) $g['end'] = ['winner' => null, 'why' => 'repeat'];
    elseif ($g['quiet'] >= DAMA_QUIET_MAX) $g['end'] = ['winner' => null, 'why' => 'quiet'];
    return true;
}
