// tests/strumenti-crack.test.js — "How long to crack it?": the estimator in js/strumenti/crack.js (patterns, weak and strong samples, time and
// timeline maths, energy bound) and the ?tool=crack page in both languages, which must never send the password anywhere.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');
const c = require('../public/js/strumenti/crack.js');
const pw = require('../public/js/strumenti/password.js');

const WEAK = ['veryWeak', 'weak'];
const has = (r, pattern, extra = {}) => r.sequence.some((m) => m.pattern === pattern && Object.entries(extra).every(([k, v]) => m[k] === v));

test('common passwords are weak, capitals and a "1!" at the end do not save them', () => {
    for (const p of ['password', 'Password1!', '123456', 'qwerty123', 'P@ssw0rd', 'juventus', 'iloveyou']) {
        const r = c.estimate(p);
        assert.ok(WEAK.includes(r.label), p + ' is ' + r.label);
        assert.ok(r.log10 < 7, p + ' 10^' + r.log10);
    }
    assert.ok(has(c.estimate('password'), 'dict', { dict: 'top', rank: 1 }));
    assert.equal(c.estimate('').label, 'veryWeak');
    assert.equal(c.estimate('').bits, 0);
});

test('patterns: leetspeak, reversed words, keyboard walks, sequences, repeats, dates, years and the site name are found', () => {
    assert.ok(has(c.estimate('Dr4g0n!x'), 'dict', { word: 'dragon', leet: true }));
    assert.ok(has(c.estimate('drowssap'), 'dict', { word: 'password', reversed: true }));
    assert.ok(has(c.estimate('zaqxswcde'), 'spatial') || has(c.estimate('zaqxswcde'), 'dict'));
    assert.ok(has(c.estimate('Kp3;ghjkl;x'), 'spatial', { token: 'ghjkl;' }));
    assert.ok(has(c.estimate('Mv!2wsxcde'), 'spatial', { token: '!2wsxcde' }), 'a walk that turns');
    assert.ok(has(c.estimate('Zt!lmnopq'), 'sequence', { token: 'lmnopq' }));
    assert.ok(has(c.estimate('w%97531'), 'sequence', { token: '97531' }));
    assert.ok(has(c.estimate('Qx!xyzxyzxyz'), 'repeat', { base: 'xyz', count: 3 }));
    assert.ok(has(c.estimate('kfw15/08/1998'), 'date', { year: 1998 }));
    assert.ok(has(c.estimate('Tq24121987'), 'date', { year: 1987 }));
    assert.ok(has(c.estimate('Wolfie2019'), 'year', { token: '2019' }));
    assert.ok(has(c.estimate('vectorbox!'), 'dict', { dict: 'site' }));
    assert.ok(WEAK.includes(c.estimate('Vectorbox2026').label));
    assert.equal(c.upperVariations('word'), 1);
    assert.equal(c.upperVariations('Word'), 2);
    assert.equal(c.upperVariations('WORD'), 2);
    assert.ok(c.upperVariations('wOrD') > 2);
});

test('a passphrase of 4 random words is strong; 5 is very strong; a random 20-character string is astronomically strong', () => {
    for (const p of ['copper-lantern-meadow-violet', 'lanterna-prato-viola-sasso']) {
        const r = c.estimate(p);
        assert.ok(['strong', 'veryStrong'].includes(r.label), p + ' is ' + r.label);
        assert.ok(r.sequence.filter((m) => m.pattern === 'dict').length >= 3, 'the words are recognised, not counted as random letters');
    }
    // random words from the generator: the estimate must not be far above the exact entropy (5 x log2(list))
    let seed = 7; const rng = () => (seed = (seed * 1103515245 + 12345) >>> 0);
    for (let i = 0; i < 20; i++) {
        const p = pw.passphrase({ words: 5, sep: '-' }, rng, pw.WORDS_EN), r = c.estimate(p), exact = 5 * Math.log2(pw.WORDS_EN.length);
        assert.ok(r.bits < exact + 15, p + ' ' + r.bits + ' vs ' + exact);
        assert.ok(r.bits > exact - 25, p + ' ' + r.bits + ' vs ' + exact);
    }
    const rnd = c.estimate('k#9Lq!2vR8zW@4mX7pYt');
    assert.equal(rnd.label, 'veryStrong');
    assert.ok(rnd.bits > 110, 'bits ' + rnd.bits);
    assert.ok(c.crackLog10(rnd.log10, 1e15) > Math.log10(1.38e10 * 31557600), 'longer than the age of the universe even for a nation-state');
    assert.equal(rnd.length, 20);
    assert.deepEqual(rnd.classes, { lower: true, upper: true, digits: true, symbols: true, other: false });
    assert.equal(rnd.pool, 95);
});

test('longer is stronger, and very long input is still answered quickly', () => {
    assert.ok(c.estimate('Kq8#vT2m').bits < c.estimate('Kq8#vT2mXw9!').bits);
    const t0 = Date.now();
    const r = c.estimate('Zx9!kLm2#qWe'.repeat(20));
    assert.ok(Date.now() - t0 < 2000);
    assert.equal(r.length, 240);
    assert.ok(Number.isFinite(r.bits));
});

test('time, timeline and energy maths', () => {
    assert.equal(c.crackLog10(11, 1e11), 0);
    assert.equal(c.duration(-3, 'en'), 'less than a second');
    assert.equal(c.duration(0, 'en'), '1 second');
    assert.equal(c.duration(Math.log10(7200), 'en'), '2 hours');
    assert.equal(c.duration(Math.log10(3 * 86400), 'it'), '3 giorni');
    assert.equal(c.duration(Math.log10(2e6 * 31557600), 'en'), '2 million years');
    assert.equal(c.duration(Math.log10(1.38e10 * 31557600), 'en'), '13.8 billion years');
    assert.equal(c.duration(Math.log10(1.38e10 * 31557600), 'it'), '13,8 miliardi di anni');
    assert.equal(c.duration(Math.log10(3e40 * 31557600), 'en'), '3 × 10⁴⁰ years');
    assert.equal(c.sci(54.48, 'en'), '3 × 10⁵⁴');
    // milestones in order, inside the scale; positions clamp at the ends
    const ms = c.MILESTONES.map(([, lg]) => lg);
    assert.deepEqual([...ms].sort((a, b) => a - b), ms);
    assert.equal(c.MILESTONES[0][0], 'second');
    assert.equal(c.MILESTONES.at(-1)[0], 'blackholes');
    for (const lg of ms) assert.ok(lg > c.T_MIN && lg < c.T_MAX);
    assert.equal(c.timelinePos(-50), 0);
    assert.equal(c.timelinePos(500), 1);
    assert.ok(c.timelinePos(Math.log10(86400)) < c.timelinePos(Math.log10(80 * 31557600)));
    // where "password" and a random string land: the top of the line, and past the last stars
    assert.equal(c.timelinePos(c.crackLog10(c.estimate('password').log10, 1e11)), 0);
    const far = c.timelinePos(c.crackLog10(c.estimate('k#9Lq!2vR8zW@4mX7pYt').log10, 1e15));
    assert.ok(far > c.timelinePos(c.MILESTONES.find((m) => m[0] === 'stars')[1]));
    // Landauer at 2.7 K: ~2.6e-23 J per bit; counting to 2^256 is ~3e54 J (more than any star gives, far less than the universe's ~1e70 J)
    assert.ok(Math.abs(c.LANDAUER_J - 2.61e-23) < 0.01e-23);
    const e256 = c.landauerLog10(256 * Math.log10(2));
    assert.ok(e256 > 54 && e256 < 55, String(e256));
});

test('the ?tool=crack page in both languages, and the script never talks to the network or saves anything', async () => {
    const site = await startSite();
    try {
        for (const [lang, h1] of [['it', 'Quanto ci mettono a romperla?'], ['en', 'How long to crack it?']]) {
            const html = await (await fetch(`${site.base}/pages/strumenti.php?tool=crack&lang=${lang}`)).text();
            assert.ok(html.includes('<title>' + h1 + ' — '), lang + ' title');
            assert.ok(html.includes('<h1>' + h1 + '</h1>'), lang + ' h1');
            assert.match(html, /<link rel="canonical" href="[^"]*\?tool=crack">/);
            assert.match(html, /js\/strumenti\/crack\.js\?v=\d+/);
            assert.ok(html.indexOf('js/strumenti/password.js') < html.indexOf('js/strumenti/crack.js'), 'password.js (word lists) loads first');
        }
    } finally { site.stop(); }
    const src = fs.readFileSync(path.join(__dirname, '../public/js/strumenti/crack.js'), 'utf8');
    for (const bad of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'innerHTML', 'WebSocket']) assert.ok(!src.includes(bad), 'crack.js uses ' + bad);
    assert.match(src, /autocomplete: 'off', spellcheck: false/);
});

test('what comes after the first 100 characters adds nothing: 300 times the same letter is as weak as 100', () => {
    assert.equal(c.estimate('a'.repeat(300)).label, 'veryWeak');
    assert.equal(c.estimate('a'.repeat(300)).length, 300);
    assert.equal(c.estimate('password'.repeat(13)).label, 'veryWeak');
});
