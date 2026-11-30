// Regex tester: pure logic of public/js/strumenti/regex.js
const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('../public/js/strumenti/regex.js');

test('matches: indexes, groups, named groups, flags', () => {
    let o = r.work('(\\d+)-(?<w>\\w+)', 'g', 'a 12-ab, 7-x', null, 100);
    assert.equal(o.matches.length, 2);
    assert.deepEqual([o.matches[0].index, o.matches[0].text, o.matches[0].groups, o.matches[0].named], [2, '12-ab', ['12', 'ab'], { w: 'ab' }]);
    assert.equal(o.matches[1].index, 9);
    assert.equal(o.replaced, null);
    o = r.work('a', '', 'aaa', null, 100); assert.equal(o.matches.length, 1);             // no g: one match
    o = r.work('A', 'gi', 'aAa', null, 100); assert.equal(o.matches.length, 3);
    o = r.work('^b', 'gm', 'a\nb\nb', null, 100); assert.deepEqual(o.matches.map((m) => m.index), [2, 4]);
    o = r.work('a.b', 's', 'a\nb', null, 100); assert.equal(o.matches.length, 1);
    o = r.work('\\p{L}+', 'gu', 'ciao àèì 12', null, 100); assert.deepEqual(o.matches.map((m) => m.text), ['ciao', 'àèì']);
    o = r.work('a', 'gy', 'aab a', null, 100); assert.equal(o.matches.length, 2);          // sticky stops at the gap
    o = r.work('(a)|(b)', 'g', 'b', null, 100); assert.deepEqual(o.matches[0].groups, [undefined, 'b']);
    o = r.work('x', 'g', 'abc', null, 100); assert.deepEqual(o.matches, []);
});

test('zero-length matches advance (no infinite loop), also over emoji with u', () => {
    let o = r.work('x*', 'g', 'axb', null, 100);
    assert.deepEqual(o.matches.map((m) => [m.index, m.text]), [[0, ''], [1, 'x'], [2, ''], [3, '']]);
    o = r.work('', 'gu', '😀😀', null, 100);
    assert.deepEqual(o.matches.map((m) => m.index), [0, 2, 4]);
    o = r.work('\\b', 'g', 'ab cd', null, 100); assert.equal(o.matches.length, 4);
});

test('the match cap truncates', () => {
    const o = r.work('a', 'g', 'a'.repeat(5000), null, 1000);
    assert.equal(o.matches.length, 1000); assert.equal(o.truncated, true);
    assert.equal(r.work('a', 'g', 'aa', null, 1000).truncated, false);
});

test('replace preview: $1, $<name>, $&, $$ and the non-global case', () => {
    assert.equal(r.work('(\\w+)@(\\w+)', 'g', 'a@b c@d', '$2:$1', 9).replaced, 'b:a d:c');
    assert.equal(r.work('(?<y>\\d{4})-(?<m>\\d\\d)', '', '2024-05', '$<m>/$<y>', 9).replaced, '05/2024');
    assert.equal(r.work('o', 'g', 'foo', '[$&]', 9).replaced, 'f[o][o]');
    assert.equal(r.work('o', '', 'foo', '0', 9).replaced, 'f0o');
    assert.equal(r.work('a', 'g', 'a', '$$', 9).replaced, '$');
    assert.equal(r.work('a', 'g', 'aaa', '', 9).replaced, '');
});

test('invalid patterns and flags return an error, never throw', () => {
    for (const [p, f] of [['(', 'g'], ['[a-', ''], ['a', 'gg'], ['a', 'x'], ['*a', ''], ['(?<n>a)(?<n>b)', ''], ['\\p{L}', 'u' + 'z']]) {
        const o = r.work(p, f, 'a', null, 9); assert.ok(o.error && !o.matches, p + '/' + f);
    }
    assert.ok(r.work('a', 'g', 'a', null, 9).matches);
    assert.ok(r.work('(?<n', '', 'a', null, 9).error);
});

test('catastrophic shapes are recognised (fallback guard), normal ones are not', () => {
    for (const p of ['(a+)+$', '([a-z]+\\s?)*', '(x*)*y', '(\\w+\\s?)+', '(a+){2,}']) assert.equal(r.risky(p), true, p);
    for (const p of ['(\\d+)-(\\w+)', '(?:ab)*', 'a+b+', '(a|b)+', '\\(a+\\)+', 'a{2,3}']) assert.equal(r.risky(p), false, p);
    assert.equal(r.runLimited('(a+)+$', 'g', 'a'.repeat(40) + '!', null).error, 'risky');
    assert.equal(r.runLimited('(a+)+$', 'g', 'aaa', null).matches.length, 1);               // short text is fine
    const long = r.runLimited('a', 'g', 'a'.repeat(30000), null);
    assert.equal(long.matches.length, 1000);
});

const E = (p, l) => r.explain(p, l || 'en');

test('explanation tokens', () => {
    const e = E('^(\\d{3})-(?<n>[a-z]+)?\\.$');
    assert.deepEqual(e.map((x) => x.t), ['^', '(', '\\d', '{3}', ')', '-', '(?<n>', '[a-z]', '+', ')', '?', '\\.', '$']);
    assert.match(e[0].d, /Start of the text/);
    assert.match(e[2].d, /digit/);
    assert.match(e[3].d, /exactly 3 times/);
    assert.match(e[6].d, /named "n"/);
    assert.match(e[7].d, /set a-z/);
    assert.match(e[11].d, /literal character "\."/);
    assert.deepEqual(E('abc*').map((x) => x.t), ['ab', 'c', '*']);            // the quantifier binds to the last char only
    assert.deepEqual(E('a+?b{2,}c{1,3}').map((x) => x.t), ['a', '+?', 'b', '{2,}', 'c', '{1,3}']);
    assert.match(E('a+?')[1].d, /lazy/);
    assert.match(E('a{2,}')[1].d, /2 or more/);
    assert.match(E('a{1,3}')[1].d, /between 1 and 3/);
    assert.match(E('[^abc]')[0].d, /NOT in the set abc/);
    assert.match(E('[^]')[0].d, /Any character at all/);
    assert.match(E('[]')[0].d, /never matches/);
    assert.deepEqual(E('(?=a)(?!b)(?<=c)(?<!d)(?:e)').map((x) => x.t).filter((t) => t.startsWith('(')), ['(?=', '(?!', '(?<=', '(?<!', '(?:']);
    assert.match(E('\\u00e9')[0].d, /U\+00E9/);
    assert.match(E('\\x41')[0].d, /0x41/);
    assert.match(E('\\p{Lu}')[0].d, /Unicode property/);
    assert.match(E('\\1')[0].d, /group 1/);
    assert.match(E('\\k<n>')[0].d, /named "n"/);
    assert.match(E('a|b')[1].d, /OR/);
    assert.match(E('[abc')[0].d, /never closed/);
    assert.equal(E('a\\')[1].t, '\\');                                          // trailing backslash does not hang
    assert.deepEqual(E(''), []);
});

test('explanation is available in Italian and never prints undefined', () => {
    for (const p of ['^(\\d+)\\s*[a-z]{2,4}?(?<x>.)|\\b\\w\\W$', '(?<=a)b(?!c)\\u0041\\x41\\p{L}\\1\\k<x>[^]\\.']) {
        for (const l of ['en', 'it']) E(p, l).forEach((x) => assert.ok(x.d && !/undefined/.test(x.d), l + ' ' + x.t));
    }
    assert.match(E('\\d', 'it')[0].d, /cifra/);
    assert.match(E('^', 'it')[0].d, /Inizio/);
});
