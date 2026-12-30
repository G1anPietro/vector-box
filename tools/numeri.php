<?php
// tools/numeri.php — measures the numbers of the project page (public/includes/numeri.json): lines of code, tests, commits, rounded down.
// The script that publishes the site runs it by itself.   php tools/numeri.php [tests]   (tests = how many ran in the last full run; without it the old number stays)
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
chdir(dirname(__DIR__));
$file = 'public/includes/numeri.json';
$old = json_decode((string)@file_get_contents($file), true) ?: ['righe' => 0, 'test' => 0, 'commit' => 0];
$lines = 0;   // the code written here: no dictionaries, no libraries of others
foreach (explode("\0", (string)shell_exec('git ls-files -z')) as $f) {
    if (preg_match('/\.(php|js|cjs|mjs|css|html|py|sh)$/', $f) && !preg_match('~js/lingue/|vendor/|stockfish|\.min\.~', $f) && is_file($f)) $lines += substr_count(file_get_contents($f), "\n");
}
$down = fn(int $n, int $step) => intdiv($n, $step) * $step;
$new = ['righe' => $down($lines, 1000), 'test' => $down((int)($argv[1] ?? 0), 10) ?: $old['test'], 'commit' => $down((int)shell_exec('git rev-list --count HEAD'), 10)];
if (!$new['righe'] || !$new['commit']) { fwrite(STDERR, "numeri: git does not answer, nothing changed\n"); exit(1); }
if ($new !== $old) file_put_contents($file, json_encode($new) . "\n");
echo json_encode($new), "\n";
