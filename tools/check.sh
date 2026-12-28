#!/bin/bash
# tools/check.sh — the one command to run before finishing any change.
#
# Usage:   bash tools/check.sh          (syntax of every PHP and JS file, then the whole test suite)
#          bash tools/check.sh --fast   (syntax only, a few seconds)
#          bash tools/check.sh --changed  (syntax, then only the tests that name a file changed since origin/main and
#                                          the ones that read whole folders; for while you work, NOT enough to deploy)
#
# It checks: `php -l` on every .php, `node --check` on every .js (node_modules and data/ excluded),
# then the tests, as `npm test` does. Exit code 0 only when everything passed.

set -uo pipefail
cd "$(dirname "$0")/.."

files() { find . -name "$1" -not -path './node_modules/*' -not -path './data/*' -not -path './.git/*' -not -path './.claude/*' -print0; }
php_n=$(files '*.php' | tr -cd '\0' | wc -c)
js_n=$(files '*.js' | tr -cd '\0' | wc -c)
errors=$(
    files '*.php' | xargs -0 -n 20 -P "$(nproc)" sh -c 'for f; do out=$(php -l "$f" 2>&1) || echo "PHP  $out"; done' _
    # one node reads them all; a file it cannot read as a plain script (import/export, or really wrong) is asked to `node --check`
    files '*.js' | node -e '
        const { Script } = require("vm"), { spawnSync } = require("child_process"), fs = require("fs");
        for (const f of fs.readFileSync(0, "utf8").split("\0").filter(Boolean)) {
            try { new Script("(function(){" + fs.readFileSync(f, "utf8").replace(/^#!.*/, "") + "\n})", { filename: f }); }
            catch { const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" }); if (r.status) console.log("JS   " + f + "\n" + r.stderr); }
        }'
)
[ -n "$errors" ] && echo "$errors"
bad=$(grep -cE '^(PHP|JS)  ' <<<"$errors")

echo "syntax: $php_n PHP files, $js_n JS files, $bad with errors"
[ "$bad" -eq 0 ] || exit 1
[ "${1:-}" = "--fast" ] && exit 0

tests=(tests/)
if [ "${1:-}" = "--changed" ]; then
    changed=$( { git diff --name-only "$(git merge-base HEAD origin/main)"; git ls-files -o --exclude-standard; } | grep -vE '^(docs|node_modules)(/|$)' | sort -u)
    # files that every page or endpoint uses: a change there can break anything
    if ! grep -qE '^(package.*\.json|tests/helpers\.js|public/api/(helpers|database)\.php|public/js/(csrf|lingue)\.js|public/(includes|css)/scrivania\..*)$' <<<"$changed"; then
        mapfile -t tests < <( { echo tests/assets-stamp.test.js; grep -lE 'readdirSync|globSync|ls-files' tests/*.test.js; grep -E '^tests/.*\.test\.js$' <<<"$changed" | xargs -r ls 2>/dev/null
            while read -r f; do n=$(basename "${f%.*}"); [ -n "$n" ] && grep -lF -- "$n" tests/*.test.js; done <<<"$changed"; } | sort -u)
    fi
    echo "tests: ${tests[*]}"
fi

log=$(mktemp)
node --test --test-concurrency=4 "${tests[@]}" >"$log" 2>&1
status=$?
grep -E '^ℹ (tests|pass|fail|skipped) ' "$log" | tr '\n' ' '
echo
if [ "$status" -ne 0 ]; then
    grep -E '^\s*✖' "$log" | sort -u
    echo "tests FAILED (full output: $log)"
    exit 1
fi
rm -f "$log"
echo "all good"
