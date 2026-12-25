// tests/migrazioni.test.js — every step of runMigrations() runs for the databases just behind it: a table made inside the step of an older
// version exists on a new database (so every other test passes) and is missing on the live one
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('each migrateVN() has its own "if ($current < N)", and the last one is the version of the schema', () => {
    const src = fs.readFileSync(path.join(__dirname, '../public/api/database.php'), 'utf8');
    const run = src.slice(src.indexOf('function runMigrations'));
    const steps = [...run.matchAll(/if \(\$current < (\d+)\) \{([\s\S]*?)\n {8}\}/g)];
    assert.ok(steps.length > 50);
    for (const [, n, body] of steps) assert.deepEqual([...body.matchAll(/migrateV(\d+)\(/g)].map((m) => m[1]), [n], 'step ' + n);
    const defined = [...src.matchAll(/function migrateV(\d+)\(/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
    assert.deepEqual(steps.map((m) => Number(m[1])), defined, 'every step is called, in order');
    assert.equal(Number(src.match(/DB_SCHEMA_VERSION = (\d+)/)[1]), defined.at(-1));
});
