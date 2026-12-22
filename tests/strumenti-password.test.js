// Password tool: pure logic of public/js/strumenti/password.js
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../public/js/strumenti/password.js');

const lcg = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };

test('randInt rejects the biased tail and is uniform', () => {
    const seq = [4294967295, 4294967295, 7];   // max=10: limit=4294967290, so the first two are rejected
    let i = 0;
    assert.equal(p.randInt(10, () => seq[i++]), 7); assert.equal(i, 3);
    const rng = lcg(1), n = 6, c = new Array(n).fill(0);
    for (let k = 0; k < 60000; k++) c[p.randInt(n, rng)]++;
    c.forEach((x) => assert.ok(x > 9300 && x < 10700, 'bucket ' + x));
    assert.throws(() => p.randInt(0));
});
test('generate: length, sets, at least one of each, look-alikes', () => {
    const rng = lcg(7);
    for (let k = 0; k < 300; k++) {
        const len = 8 + (k % 40), o = { length: len, lower: true, upper: true, digits: true, symbols: true, noLookalike: true, noAmbiguous: true };
        const s = p.generate(o, rng);
        assert.equal(s.length, len);
        assert.match(s, /[a-z]/); assert.match(s, /[A-Z]/); assert.match(s, /[0-9]/); assert.match(s, /[!@#$%^&*\-_=+;:?]/);
        assert.doesNotMatch(s, /[il1Io0O{}\[\]()\/\\'"`~,;:.<>]/);
    }
    assert.match(p.generate({ length: 30, digits: true }, rng), /^[0-9]{30}$/);
    assert.throws(() => p.generate({ length: 10 }, rng), /no-sets/);
    assert.throws(() => p.generate({ length: 2, lower: true, upper: true, digits: true }, rng), /length/);
});
test('generate: every character of the pool shows up with a similar frequency', () => {
    const rng = lcg(99), c = {};
    for (let k = 0; k < 2000; k++) for (const ch of p.generate({ length: 30, digits: true, lower: true }, rng)) c[ch] = (c[ch] || 0) + 1;
    const vals = Object.values(c); assert.equal(vals.length, 36);
    const avg = 60000 / 36; vals.forEach((v) => assert.ok(v > avg * 0.85 && v < avg * 1.15));
});
test('passphrase and pin', () => {
    const rng = lcg(3);
    const s = p.passphrase({ words: 5, sep: '-', capitalize: true, number: true }, rng, p.WORDS_IT);
    assert.match(s, /^([A-Z][a-z]+-){5}\d{1,2}$/);
    assert.match(p.passphrase({ words: 4, sep: ' ' }, rng, p.WORDS_EN), /^[a-z]+( [a-z]+){3}$/);
    assert.match(p.pin(8, rng), /^\d{8}$/);
    assert.throws(() => p.passphrase({ words: 0 }, rng));
});
test('word lists: size, no accents, no duplicates', () => {
    for (const w of [p.WORDS_EN, p.WORDS_IT]) {
        assert.ok(w.length >= 1000); assert.equal(new Set(w).size, w.length);
        w.forEach((x) => assert.match(x, /^[a-z]{3,}$/));
    }
    assert.ok(p.COMMON.length >= 200);
});
test('entropy, labels and time to crack', () => {
    const o = { length: 10, lower: true, upper: true, digits: true };
    assert.ok(Math.abs(p.bitsCharacters(o) - 10 * Math.log2(62)) < 1e-9);
    assert.ok(Math.abs(p.bitsCharacters({ length: 10, lower: true, noLookalike: true }) - 10 * Math.log2(26 - 3)) < 1e-9);  // i l o removed
    assert.ok(Math.abs(p.bitsPassphrase({ words: 5, number: true }, 1024) - (50 + Math.log2(100))) < 1e-9);
    assert.ok(Math.abs(p.bitsPin(6) - 6 * Math.log2(10)) < 1e-9);
    assert.deepEqual([20, 30, 50, 70, 100].map(p.label), ['veryWeak', 'weak', 'fair', 'strong', 'veryStrong']);
    assert.equal(p.crackSeconds(1), 1 / p.GUESSES_PER_SECOND);
    assert.equal(p.duration(0.2, 'en'), 'less than a second');
    assert.equal(p.duration(120, 'en'), '2 minutes');
    assert.match(p.duration(86400 * 3, 'it'), /3 giorni/);
    assert.match(p.duration(1e40, 'en'), /million centuries/);
});
test('check: common, repeats, sequences, keyboard walks, strong', () => {
    assert.ok(p.check('password').notes.includes('common')); assert.equal(p.check('password').label, 'veryWeak');
    assert.ok(p.check('P@ssw0rd').notes.includes('common'));
    assert.ok(p.check('Password123').notes.includes('common'));
    assert.ok(p.check('abcabcabcabc').notes.includes('repeat'));
    assert.ok(p.check('xk9aaaaZq').notes.includes('repeat'));
    assert.ok(p.check('Xk9abcdeZq').notes.includes('sequence'));
    assert.ok(p.check('Xk9qwertZq').notes.includes('walk'));
    assert.ok(p.check('abc').notes.includes('short'));
    assert.ok(p.check('correct1Horse!battery-Staple').bits > 80 || p.check('correct1Horse!battery-Staple').label === 'veryStrong');
    assert.ok(p.check('aaaaaaaaaaaaaaaa').bits < p.check('Tq7!vB2#nL9@xR4$').bits);
    assert.deepEqual(p.check('').notes, ['empty']);
});
test('a common password with a tail is still common', () => {
    for (const w of ['Password1!', 'Password123!', 'P@ssw0rd!']) assert.deepEqual([p.check(w).label, p.check(w).notes], ['veryWeak', ['common']], w);
    assert.equal(p.check('xK9!mPq2Lw#z').label, 'strong');
});
