// IndexNow: the key file served from the site root must match the key used by tools/indexnow.php (no network).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'tools/indexnow.php'), 'utf8');

test('indexnow key file exists and matches the key in tools/indexnow.php', () => {
    const key = /const INDEXNOW_KEY = '([0-9a-f]{32})';/.exec(src)?.[1];
    assert.ok(key, 'a 32-hex key is set in the script');
    const file = path.join(root, 'public', key + '.txt');
    assert.ok(fs.existsSync(file), 'public/<key>.txt exists');
    assert.strictEqual(fs.readFileSync(file, 'utf8').trim(), key);
    assert.match(src, /api\.indexnow\.org\/indexnow/);
});
