<?php
// public/api/scacchi_lib.php — the rules of chess on the server, for the matches between accounts (tavolo_lib.php, partite_lib.php), and the Elo of the people.
// The same rules as js/scacchi-regole.js (page and bots): change them together, tests/scacchiera.test.js compares the two on thousands of positions.
// A board is a string of 64 squares from a8 to h1: capitals are White, '.' is empty.

const CHESS_START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';
const CHESS_STRAIGHT = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const CHESS_DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const CHESS_RAYS = ['r' => CHESS_STRAIGHT, 'b' => CHESS_DIAGONAL, 'q' => [...CHESS_STRAIGHT, ...CHESS_DIAGONAL]];
const CHESS_JUMPS = ['n' => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], 'k' => CHESS_RAYS['q']];
const CHESS_CLOCKS = ['', '3+0', '5+0', '10+0', '15+10'];   // minutes + seconds for each move; '' = a week for each move
const CHESS_FIRST_ELO = 1000;
const CHESS_TOP_GAMES = 5;                                    // matches before the leaderboard shows somebody

function chessNew(): array {
    $c = ['b' => CHESS_START, 'turn' => 'w', 'castle' => 'KQkq', 'ep' => -1, 'quiet' => 0, 'moves' => [], 'seen' => []];
    $c['seen'][chessKey($c)] = 1;
    return $c;
}
function chessName(int $i): string { return 'abcdefgh'[$i & 7] . (8 - ($i >> 3)); }
function chessSide(string $p): string { return $p === '.' ? '' : ($p < 'a' ? 'w' : 'b'); }
/** The square $dy rows and $dx columns away, or -1 outside the board. */
function chessStep(int $i, int $dy, int $dx): int {
    $y = ($i >> 3) + $dy;
    $x = ($i & 7) + $dx;
    return $y >= 0 && $y < 8 && $x >= 0 && $x < 8 ? $y * 8 + $x : -1;
}
/** Is square $i attacked by the pieces of $by? */
function chessAttacked(string $b, int $i, string $by): bool {
    $is = fn(int $s, string $kinds) => $s >= 0 && chessSide($b[$s]) === $by && str_contains($kinds, strtolower($b[$s]));
    $back = $by === 'w' ? 1 : -1;   // a white pawn attacks upwards, so it stands one row below
    if ($is(chessStep($i, $back, 1), 'p') || $is(chessStep($i, $back, -1), 'p')) return true;
    foreach (CHESS_JUMPS as $k => $jumps) foreach ($jumps as [$dy, $dx]) if ($is(chessStep($i, $dy, $dx), $k)) return true;
    foreach (['r', 'b'] as $k) foreach (CHESS_RAYS[$k] as [$dy, $dx]) {
        $s = chessStep($i, $dy, $dx);
        while ($s >= 0 && $b[$s] === '.') $s = chessStep($s, $dy, $dx);
        if ($is($s, $k . 'q')) return true;
    }
    return false;
}
function chessInCheck(array $c, string $side): bool { return chessAttacked($c['b'], (int)strpos($c['b'], $side === 'w' ? 'K' : 'k'), $side === 'w' ? 'b' : 'w'); }

/** The position after a move [from, to, promoted piece or '']; the move is not checked here. */
function chessAfter(array $c, array $m): array {
    [$from, $to, $promo] = $m;
    $white = $c['turn'] === 'w';
    $piece = $c['b'][$from];
    $kind = strtolower($piece);
    $c['quiet'] = $c['b'][$to] !== '.' || $kind === 'p' ? 0 : $c['quiet'] + 1;
    $c['b'][$to] = $promo === '' ? $piece : ($white ? strtoupper($promo) : $promo);
    $c['b'][$from] = '.';
    if ($kind === 'p' && $to === $c['ep']) $c['b'][$to + ($white ? 8 : -8)] = '.';   // en passant: the taken pawn is beside
    if ($kind === 'k' && abs($to - $from) === 2) {                                     // castling: the rook jumps over the king
        $right = $to > $from;
        $rook = $right ? $from + 3 : $from - 4;
        $c['b'][$right ? $to - 1 : $to + 1] = $c['b'][$rook];
        $c['b'][$rook] = '.';
    }
    $gone = [60 => 'KQ', 4 => 'kq', 63 => 'K', 56 => 'Q', 7 => 'k', 0 => 'q'];        // king or rook moved, or the rook was taken
    $c['castle'] = str_replace(str_split(($gone[$from] ?? '') . ($gone[$to] ?? '') ?: '-'), '', $c['castle']);
    $c['ep'] = $kind === 'p' && abs($to - $from) === 16 ? intdiv($from + $to, 2) : -1;
    $c['turn'] = $white ? 'b' : 'w';
    return $c;
}

/** All the legal moves: "e2e4" => [from, to, promoted piece or '']. */
function chessMoves(array $c): array {
    ['b' => $b, 'turn' => $turn] = $c;
    $white = $turn === 'w';
    $foe = $white ? 'b' : 'w';
    $out = [];
    $add = function (int $from, int $to) use (&$out, $b): void {
        foreach (strtolower($b[$from]) === 'p' && ($to < 8 || $to > 55) ? ['q', 'r', 'b', 'n'] : [''] as $promo) $out[chessName($from) . chessName($to) . $promo] = [$from, $to, $promo];
    };
    for ($i = 0; $i < 64; $i++) {
        if (chessSide($b[$i]) !== $turn) continue;
        $kind = strtolower($b[$i]);
        if ($kind === 'p') {
            $up = $white ? -1 : 1;
            $one = chessStep($i, $up, 0);
            if ($one >= 0 && $b[$one] === '.') {
                $add($i, $one);
                if (($i >> 3) === ($white ? 6 : 1) && $b[$i + 16 * $up] === '.') $add($i, $i + 16 * $up);
            }
            foreach ([-1, 1] as $dx) {
                $t = chessStep($i, $up, $dx);
                if ($t >= 0 && (chessSide($b[$t]) === $foe || $t === $c['ep'])) $add($i, $t);
            }
        } elseif (isset(CHESS_JUMPS[$kind])) {
            foreach (CHESS_JUMPS[$kind] as [$dy, $dx]) {
                $t = chessStep($i, $dy, $dx);
                if ($t >= 0 && chessSide($b[$t]) !== $turn) $add($i, $t);
            }
            if ($kind !== 'k' || $i !== ($white ? 60 : 4)) continue;
            foreach ([['K', 1, 3, [1, 2]], ['Q', -1, -4, [-1, -2, -3]]] as [$flag, $dir, $rook, $empty]) {
                if (!str_contains($c['castle'], $white ? $flag : strtolower($flag)) || $b[$i + $rook] !== ($white ? 'R' : 'r')) continue;
                foreach ($empty as $e) if ($b[$i + $e] !== '.') continue 2;
                foreach ([0, $dir, 2 * $dir] as $s) if (chessAttacked($b, $i + $s, $foe)) continue 2;
                $add($i, $i + 2 * $dir);
            }
        } else foreach (CHESS_RAYS[$kind] as [$dy, $dx]) {
            for ($t = chessStep($i, $dy, $dx); $t >= 0; $t = chessStep($t, $dy, $dx)) {
                if (chessSide($b[$t]) !== $turn) $add($i, $t);
                if ($b[$t] !== '.') break;
            }
        }
    }
    return array_filter($out, fn($m) => !chessInCheck(chessAfter($c, $m), $turn));
}

/** The name of a position, for the draw by repetition: en passant counts only when a pawn can really take. */
function chessKey(array $c): string {
    $ep = '-';
    if ($c['ep'] >= 0) foreach (chessMoves($c) as [$from, $to]) if ($to === $c['ep'] && strtolower($c['b'][$from]) === 'p') $ep = chessName($to);
    return $c['b'] . $c['turn'] . $c['castle'] . $ep;
}
/** Neither side can give mate any more: only kings, with one bishop or knight, or bishops all on one colour. */
function chessBare(string $b): bool {
    $left = [];
    for ($i = 0; $i < 64; $i++) if (!in_array($b[$i], ['.', 'K', 'k'], true)) $left[] = [strtolower($b[$i]), (($i >> 3) + $i) & 1];
    if (!$left || (count($left) === 1 && in_array($left[0][0], ['b', 'n'], true))) return true;
    foreach ($left as [$kind, $shade]) if ($kind !== 'b' || $shade !== $left[0][1]) return false;
    return true;
}
/** Plays "e2e4" on the game. False = not legal; otherwise '' while it goes on, or why it is over (mate, stale, bare, three, fifty). */
function chessPlay(array &$c, string $move): string|false {
    $m = chessMoves($c)[$move] ?? null;
    if (!$m) return false;
    $c = chessAfter($c, $m);
    $c['moves'][] = $move;
    if ($c['quiet'] === 0) $c['seen'] = [];   // after a capture or a pawn move no position comes back
    $k = chessKey($c);
    $c['seen'][$k] = ($c['seen'][$k] ?? 0) + 1;
    if (!chessMoves($c)) return chessInCheck($c, $c['turn']) ? 'mate' : 'stale';
    return chessBare($c['b']) ? 'bare' : ($c['seen'][$k] >= 3 ? 'three' : ($c['quiet'] >= 100 ? 'fifty' : ''));
}

// ------------------------------ the clock ------------------------------

/** Starts the clock of a match: it runs only after the first move of both, so nobody loses while the other one is not there yet. */
function chessClock(array &$g, string $clock): void {
    if ($clock === '') return;
    [$min, $inc] = array_map('intval', explode('+', $clock));
    $g['clock'] = ['left' => [$min * 60000, $min * 60000], 'inc' => $inc * 1000, 'at' => null];
}
/** The milliseconds each seat has now. */
function chessLeft(array $g, int $now): array {
    $left = $g['clock']['left'];
    if ($g['status'] === 'play' && $g['clock']['at'] !== null) $left[$g['turn']] = max(0, $left[$g['turn']] - ($now - $g['clock']['at']));
    return $left;
}
/** Is the time of the seat on turn over? Then the match ends here: lost, or a draw when the other one has only the king. */
function chessFlag(array &$g, int $now): bool {
    if (empty($g['clock']) || $g['status'] !== 'play' || chessLeft($g, $now)[$g['turn']] > 0) return false;
    $g['clock']['left'][$g['turn']] = 0;
    $other = preg_replace($g['turn'] === 0 ? '/[^a-z]/' : '/[^A-Z]/', '', $g['chess']['b']);
    tavoloEnd($g, strlen($other) === 1 ? 'bare' : 'time', strlen($other) === 1 ? null : 1 - $g['turn']);
    return true;
}
/** After a move of $seat: its time stops, the one of the other starts. */
function chessPress(array &$g, int $seat, int $now): void {
    if (empty($g['clock'])) return;
    if ($g['clock']['at'] !== null) $g['clock']['left'][$seat] = max(0, $g['clock']['left'][$seat] - ($now - $g['clock']['at'])) + $g['clock']['inc'];
    if (count($g['chess']['moves']) >= 2) $g['clock']['at'] = $now;
}

// ------------------------------ the Elo of the people ------------------------------

/** The new rating after a result (1, 0.5, 0); the same numbers as elo() in js/scacchiera/conti.js. */
function chessElo(int $mine, int $other, float $score, int $games): int {
    $k = $games < 10 ? 60 : ($games < 30 ? 32 : 20);
    return max(100, (int)round($mine + $k * ($score - 1 / (1 + 10 ** (($other - $mine) / 400)))));
}
function chessPerson(PDO $db, int $user): array {
    $st = $db->prepare('SELECT r, n, w, d, l, top, h FROM chess_profiles WHERE user_id = :u');
    $st->execute([':u' => $user]);
    $p = $st->fetch();
    if (!$p) return ['r' => CHESS_FIRST_ELO, 'n' => 0, 'w' => 0, 'd' => 0, 'l' => 0, 'top' => 0, 'h' => []];
    $h = json_decode($p['h'], true) ?: [];
    return ['h' => $h] + array_map('intval', $p);
}
/** A finished match moves the two ratings (inside the caller's transaction); not when somebody never made a move. Writes the changes in the match. */
function chessRate(PDO $db, array &$g): void {
    if (count($g['chess']['moves']) < 2) return;
    $people = array_map(fn($u) => chessPerson($db, $u), $g['seats']);
    $won = $g['result']['winner'];
    $g['change'] = [];
    foreach ($g['seats'] as $s => $user) {
        $p = $people[$s];
        $score = $won === null ? 0.5 : ($won === $s ? 1.0 : 0.0);
        $r = chessElo($p['r'], $people[1 - $s]['r'], $score, $p['n']);
        $g['change'][$s] = $r - $p['r'];
        $col = $score === 1.0 ? 'w' : ($score === 0.5 ? 'd' : 'l');
        $db->prepare("INSERT INTO chess_profiles (user_id, r, n, $col, top, h, updated_at) VALUES (:u, :r, 1, 1, :r, :h, :t)
                      ON CONFLICT(user_id) DO UPDATE SET r = excluded.r, n = n + 1, $col = $col + 1, top = MAX(top, excluded.r), h = excluded.h, updated_at = excluded.updated_at")
           ->execute([':u' => $user, ':r' => $r, ':h' => json_encode(array_slice([...$p['h'], $r], -200)), ':t' => time()]);
    }
}
