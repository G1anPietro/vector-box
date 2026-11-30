// tests/ascii-avatar.test.js — the avatar drawn with characters: same name -> same picture, mirrored, only safe characters.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { asciiAvatar } = require('../public/js/ascii-avatar.js');

test('same name (any case) gives the same avatar; different names differ', () => {
    assert.deepEqual(asciiAvatar('Alice'), asciiAvatar('alice'));
    const names = ['alice', 'bob', 'guest_a1b2c3d4', 'denys', 'x'];
    assert.equal(new Set(names.map((n) => asciiAvatar(n).text)).size, names.length);
});
test('shape: 6 lines of 12 characters, mirrored, from the safe ramp only (nothing to escape in HTML)', () => {
    for (const n of ['alice', 'a<b>&"', 'ñandú']) {
        const lines = asciiAvatar(n).text.split('\n');
        assert.equal(lines.length, 6);
        for (const l of lines) {
            assert.equal(l.length, 12);
            assert.equal(l, l.slice(0, 6) + l.slice(0, 6).split('').reverse().join(''));
            assert.match(l, /^[ .:\-=+*#%@]+$/);
        }
        assert.ok(asciiAvatar(n).hue >= 0 && asciiAvatar(n).hue < 360);
    }
});
