<?php
// public/api/subnet_lib.php — Subnetting rush: the IPv4 questions, how answers are read and judged, the points. Pure (no DB, no
// session), so tests/subnet.test.js can drive it with `php -r`. The endpoint is api/subnet.php.
//
// A question is ['kind', 'input', 'prompt', 'answer', 'show', 'explain', 'data']. Only 'kind', 'input' and 'prompt' may reach the
// page before it answers (snPublic); 'answer' is what snCheck compares with, 'show' + 'explain' are sent after the answer.
// Inputs: ip (an address, "/n" or a mask after it is allowed if it is the right one), int, mask, cidr, yesno, net (address + /n or mask).

const SN_SECONDS = 90;
const SN_LEVELS = ['easy', 'medium', 'hard'];
const SN_KINDS = ['net', 'bc', 'first', 'last', 'hosts', 'mask', 'cidr', 'same', 'count'];

function snIp(int $a): string { return implode('.', [$a >> 24 & 255, $a >> 16 & 255, $a >> 8 & 255, $a & 255]); }
function snMaskInt(int $n): int { return $n === 0 ? 0 : (0xFFFFFFFF << (32 - $n)) & 0xFFFFFFFF; }
function snNet(int $ip, int $n): int { return $ip & snMaskInt($n); }
function snBc(int $ip, int $n): int { return snNet($ip, $n) | (~snMaskInt($n) & 0xFFFFFFFF); }
function snBin(int $a): string { return implode('.', array_map(fn($o) => str_pad(decbin($o), 8, '0', STR_PAD_LEFT), explode('.', snIp($a)))); }
function snOct(int $a, int $k): int { return $a >> (24 - 8 * $k) & 255; }
function snBits(int $o): string { return str_pad(decbin($o), 8, '0', STR_PAD_LEFT); }

/** "192 . 168.1.0" -> int, or null. */
function snParseIp(string $s): ?int {
    if (!preg_match('/^(\d{1,3})\s*\.\s*(\d{1,3})\s*\.\s*(\d{1,3})\s*\.\s*(\d{1,3})$/', trim($s), $m)) return null;
    $a = 0;
    for ($i = 1; $i <= 4; $i++) { if ((int)$m[$i] > 255) return null; $a = $a << 8 | (int)$m[$i]; }
    return $a;
}

/** A dotted mask -> its prefix length, or null if it is not a valid mask. */
function snMaskLen(int $m): ?int {
    for ($n = 0; $n <= 32; $n++) if (snMaskInt($n) === $m) return $n;
    return null;
}

/** "a.b.c.d", "a.b.c.d/n", "a.b.c.d 255.x.x.x" -> [ip, n|null], or null when it cannot be read. */
function snParseAddr(string $s): ?array {
    $s = preg_replace(['~\s*([./])\s*~', '~\s+~'], ['$1', ' '], trim($s));
    if (!preg_match('~^([\d.]+)(?:/(\d{1,2})| ([\d.]+))?$~', $s, $m)) return null;
    $ip = snParseIp($m[1]);
    if ($ip === null) return null;
    if (($m[2] ?? '') !== '') return (int)$m[2] > 32 ? null : [$ip, (int)$m[2]];
    if (($m[3] ?? '') !== '') { $mk = snParseIp($m[3]); $n = $mk === null ? null : snMaskLen($mk); return $n === null ? null : [$ip, $n]; }
    return [$ip, null];
}

/** true / false, or null when the answer cannot be read (the page asks again, the question is not spent). */
function snCheck(array $q, $raw): ?bool {
    if ($raw === null || $raw === '') return false;   // skipped
    if (!is_string($raw) && !is_int($raw)) return null;
    $s = strtolower(str_replace('Ì', 'ì', trim((string)$raw)));   // mbstring may be missing
    if (strlen($s) > 64) return null;
    if (in_array($q['input'], ['ip', 'net', 'mask'], true)) $s = str_replace(',', '.', $s);   // the number keyboard of an Italian iPhone has a comma, no dot
    switch ($q['input']) {
        case 'ip':
        case 'net':
            $a = snParseAddr($s);
            if ($a === null) return null;
            if ($q['input'] === 'net' && $a[1] === null) return null;   // the subnet needs its size too
            return $a[0] === $q['answer'][0] && ($a[1] === null || $a[1] === $q['answer'][1]);
        case 'mask':
            $m = snParseIp($s);
            return $m === null ? null : $m === $q['answer'];
        case 'cidr':
            if (!preg_match('~^/?\s*(\d{1,2})$~', $s, $m)) return null;
            return (int)$m[1] === $q['answer'];
        case 'int':
            $d = preg_replace("/[\s'.,_]/u", '', $s);
            if (!preg_match('/^\d{1,12}$/', $d)) return null;
            return (int)$d === $q['answer'];
        case 'yesno':
            if (in_array($s, ['si', 'sì', 's', 'yes', 'y', 'vero', 'true'], true)) return $q['answer'] === true;
            if (in_array($s, ['no', 'n', 'falso', 'false'], true)) return $q['answer'] === false;
            return null;
    }
    return null;
}

/** Points for a right answer; $streak counts this one too (1 = first in a row). */
function snPoints(int $streak): int { return 10 + 2 * min(max($streak, 1) - 1, 5); }

function snPublic(array $q): array { return ['kind' => $q['kind'], 'input' => $q['input'], 'prompt' => $q['prompt']]; }

/** A random prefix length for the level. */
function snPrefix(string $level, int $min = 8, int $max = 30): int {
    if ($level === 'easy') return [8, 16, 24][random_int(0, 2)];
    return random_int(max($min, $level === 'hard' ? 16 : 8), $max);
}

/** A random unicast-looking address (first octet 1..223, not 127). */
function snRandIp(): int {
    do { $a = random_int(1, 223); } while ($a === 127);
    return $a << 24 | random_int(0, 0xFFFFFF);
}

/** The network/broadcast/first/last explanation, with the octet where the mask cuts in binary. */
function snExplainRange(int $ip, int $n, bool $it): string {
    $T = fn($i, $e) => $it ? $i : $e;
    $net = snNet($ip, $n); $bc = snBc($ip, $n);
    $lines = [snIp($ip) . "/$n  " . $T('maschera', 'mask') . ' ' . snIp(snMaskInt($n))];
    if ($n % 8) {
        $k = intdiv($n, 8);
        $lines[] = $T('Ottetto ' . ($k + 1), 'Octet ' . ($k + 1)) . ': ' . snOct($ip, $k) . ' = ' . snBits(snOct($ip, $k)) . ', ' . $T('maschera', 'mask') . ' ' . snBits(snOct(snMaskInt($n), $k));
        $lines[] = $T('AND → rete', 'AND → network') . ' ' . snBits(snOct($net, $k)) . ' = ' . snOct($net, $k) . $T('; bit host a 1 → broadcast ', '; host bits to 1 → broadcast ') . snBits(snOct($bc, $k)) . ' = ' . snOct($bc, $k);
    } else {
        $lines[] = $T("/$n: restano i primi $n bit (ottetti interi), gli altri ottetti vanno a 0 (rete) o a 255 (broadcast)", "/$n: the first $n bits (whole octets) stay, the other octets go to 0 (network) or 255 (broadcast)");
    }
    $lines[] = $T('Rete ', 'Network ') . snIp($net) . ' · broadcast ' . snIp($bc);
    if ($n <= 30) $lines[] = $T('Primo host ', 'First host ') . snIp($net + 1) . ' (+1) · ' . $T('ultimo ', 'last ') . snIp($bc - 1) . ' (−1)';
    return implode("\n", $lines);
}

/** VLSM: subnets for the given host counts carved from base/p, biggest first. -> [[hosts, net, prefix], ...] in allocation order, or null if they do not fit. */
function snVlsm(int $base, int $p, array $hosts): ?array {
    rsort($hosts);
    $at = $base; $out = [];
    foreach ($hosts as $h) {
        for ($n = 30; (1 << (32 - $n)) < $h + 2; $n--);   // integer loop: log() can round 64 up to 6.0000001
        $out[] = [$h, $at, $n];
        $at += 1 << (32 - $n);
    }
    return $at - $base <= (1 << (32 - $p)) ? $out : null;
}

/** A new random question. $kind forces one (tests); 'vlsm' only exists on the hard level. */
function snQuestion(string $level, bool $it, ?string $kind = null): array {
    $T = fn($i, $e) => $it ? $i : $e;
    if (!in_array($level, SN_LEVELS, true)) $level = 'easy';
    if ($kind === null) $kind = $level === 'hard' && random_int(0, 2) === 0 ? 'vlsm' : SN_KINDS[random_int(0, count(SN_KINDS) - 1)];

    if (in_array($kind, ['net', 'bc', 'first', 'last'], true)) {
        $n = snPrefix($level);
        $ip = snRandIp();
        $net = snNet($ip, $n); $bc = snBc($ip, $n);
        $what = ['net' => [$T('l\'indirizzo di rete', 'the network address'), $net], 'bc' => [$T('l\'indirizzo di broadcast', 'the broadcast address'), $bc],
                 'first' => [$T('il primo host utilizzabile', 'the first usable host'), $net + 1], 'last' => [$T('l\'ultimo host utilizzabile', 'the last usable host'), $bc - 1]][$kind];
        return ['kind' => $kind, 'input' => 'ip', 'data' => ['ip' => $ip, 'n' => $n],
            'prompt' => $T('Qual è ', 'What is ') . $what[0] . $T(' di ', ' of ') . snIp($ip) . "/$n?",
            'answer' => [$what[1], $n], 'show' => snIp($what[1]), 'explain' => snExplainRange($ip, $n, $it)];
    }
    if ($kind === 'hosts') {
        $n = snPrefix($level);
        $h = (1 << (32 - $n)) - 2;
        return ['kind' => $kind, 'input' => 'int', 'data' => ['n' => $n],
            'prompt' => $T("Quanti host utilizzabili ha una rete /$n?", "How many usable hosts does a /$n network have?"),
            'answer' => $h, 'show' => (string)$h,
            'explain' => $T("32 − $n = " . (32 - $n) . ' bit di host → 2^' . (32 - $n) . " − 2 = $h (rete e broadcast non si usano)",
                            "32 − $n = " . (32 - $n) . ' host bits → 2^' . (32 - $n) . " − 2 = $h (network and broadcast are not usable)")];
    }
    if ($kind === 'mask' || $kind === 'cidr') {
        $n = snPrefix($level);
        $m = snMaskInt($n);
        $ex = "/$n = " . snBin($m) . ' = ' . snIp($m) . ' (' . $T("$n bit a 1", "$n bits set") . ')';
        return $kind === 'mask'
            ? ['kind' => $kind, 'input' => 'mask', 'data' => ['n' => $n], 'prompt' => $T("Scrivi la maschera puntata di /$n.", "Write the dotted mask of /$n."),
               'answer' => $m, 'show' => snIp($m), 'explain' => $ex]
            : ['kind' => $kind, 'input' => 'cidr', 'data' => ['n' => $n], 'prompt' => $T('A che prefisso /n corrisponde ' . snIp($m) . '?', 'Which /n prefix is ' . snIp($m) . '?'),
               'answer' => $n, 'show' => "/$n", 'explain' => $ex];
    }
    if ($kind === 'same') {
        $n = snPrefix($level, 8, 30);
        $a = snRandIp();
        $net = snNet($a, $n); $size = 1 << (32 - $n);
        $same = random_int(0, 1) === 1;
        // the other one: inside the same block, or in the block next to it (the tricky case)
        $other = $same ? $net : ($net + $size <= 0xFFFFFFFF - $size ? $net + $size : $net - $size);
        do { $b = $other + random_int(1, $size - 2); } while ($b === $a);
        $nb = snNet($b, $n);
        return ['kind' => $kind, 'input' => 'yesno', 'data' => ['a' => $a, 'b' => $b, 'n' => $n],
            'prompt' => $T('Con maschera /' . $n . ', ' . snIp($a) . ' e ' . snIp($b) . ' sono nella stessa subnet?', 'With a /' . $n . ' mask, are ' . snIp($a) . ' and ' . snIp($b) . ' in the same subnet?'),
            'answer' => $net === $nb, 'show' => $net === $nb ? $T('sì', 'yes') : 'no',
            'explain' => '/' . $n . ' = ' . snIp(snMaskInt($n)) . "\n" . snIp($a) . ' → ' . $T('rete ', 'network ') . snIp($net) . "\n" . snIp($b) . ' → ' . $T('rete ', 'network ') . snIp($nb)
                         . "\n" . ($net === $nb ? $T('Stessa rete → sì', 'Same network → yes') : $T('Reti diverse → no', 'Different networks → no'))];
    }
    if ($kind === 'count') {
        if ($level === 'easy') { [$y, $x] = [[8, 16], [8, 24], [16, 24]][random_int(0, 2)]; }
        else { $y = random_int($level === 'hard' ? 16 : 8, 28); $x = random_int($y + 1, min(30, $y + 10)); }
        $c = 1 << ($x - $y);
        return ['kind' => $kind, 'input' => 'int', 'data' => ['x' => $x, 'y' => $y],
            'prompt' => $T("Quante subnet /$x stanno in una /$y?", "How many /$x subnets fit in a /$y?"),
            'answer' => $c, 'show' => (string)$c,
            'explain' => "$x − $y = " . ($x - $y) . $T(' bit presi in prestito → 2^', ' borrowed bits → 2^') . ($x - $y) . " = $c"];
    }
    // vlsm: 3 or 4 LANs from a /22../24, biggest first; ask the subnet of one of them
    do {
        $p = random_int(22, 24);
        $base = snNet(snRandIp(), $p);
        $hosts = [];
        for ($i = random_int(3, 4); $i > 0; $i--) $hosts[] = random_int(2, (1 << (32 - $p)) >> 2);
        $hosts = array_values(array_unique($hosts));
        $plan = count($hosts) >= 3 ? snVlsm($base, $p, $hosts) : null;
    } while (!$plan);
    $pick = $plan[random_int(0, count($plan) - 1)];
    $list = implode(', ', array_map(fn($r) => $r[0], $plan));
    $ex = [$T('Dal più grande al più piccolo, ogni rete prende la potenza di 2 ≥ host + 2:', 'Biggest first, each LAN takes the power of 2 ≥ hosts + 2:')];
    foreach ($plan as [$h, $net, $n]) $ex[] = "$h " . $T('host', 'hosts') . ' → ' . (1 << (32 - $n)) . " → " . snIp($net) . "/$n";
    return ['kind' => 'vlsm', 'input' => 'net', 'data' => ['base' => $base, 'p' => $p, 'hosts' => $hosts, 'pick' => $pick[0]],
        'prompt' => $T('VLSM: dalla rete ' . snIp($base) . "/$p servono LAN da $list host, assegnate dalla più grande. Quale subnet (indirizzo/prefisso) ha la LAN da {$pick[0]} host?",
                       'VLSM: from ' . snIp($base) . "/$p you need LANs of $list hosts, given out biggest first. Which subnet (address/prefix) does the {$pick[0]}-host LAN get?"),
        'answer' => [$pick[1], $pick[2]], 'show' => snIp($pick[1]) . '/' . $pick[2], 'explain' => implode("\n", $ex)];
}
