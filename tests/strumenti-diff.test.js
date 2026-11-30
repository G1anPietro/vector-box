// Text compare: pure logic of public/js/strumenti/diff.js
const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../public/js/strumenti/diff.js');

// rebuild both texts from the edit script: the script must be a faithful description of the change
function check(a, b, o) {
    const r = d.diffText(a, b, o);
    assert.ok(!r.tooBig);
    const left = r.ops.filter((x) => x.t !== '+').map((x) => r.la[x.a]);
    const right = r.ops.filter((x) => x.t !== '-').map((x) => r.lb[x.b]);
    assert.deepEqual(left, r.la); assert.deepEqual(right, r.lb);
    return r;
}
const sig = (r) => r.ops.map((x) => x.t).join('');

test('splitLines handles every newline style and a final newline', () => {
    assert.deepEqual(d.splitLines(''), []);
    assert.deepEqual(d.splitLines('a'), ['a']);
    assert.deepEqual(d.splitLines('a\nb\n'), ['a', 'b']);
    assert.deepEqual(d.splitLines('a\r\nb\rc'), ['a', 'b', 'c']);
    assert.deepEqual(d.splitLines('a\n\n'), ['a', '']);
});

test('basic line diffs', () => {
    let r = check('a\nb\nc', 'a\nb\nc');
    assert.deepEqual([r.added, r.removed, r.same], [0, 0, 3]);
    r = check('a\nb\nc', 'a\nX\nc');
    assert.equal(sig(r), '=-+=');
    assert.deepEqual([r.added, r.removed], [1, 1]);
    r = check('', 'x\ny'); assert.deepEqual([r.added, r.removed], [2, 0]);
    r = check('x\ny', ''); assert.deepEqual([r.added, r.removed], [0, 2]);
    r = check('', ''); assert.equal(r.ops.length, 0);
    r = check('a\nb\nc\nd', 'b\nc\nd\ne'); assert.deepEqual([r.added, r.removed, r.same], [1, 1, 3]);
    r = check('1\n2\n3\n4\n5\n6\n7', '1\n3\n4\n5\n6\n6.5\n7'); assert.deepEqual([r.added, r.removed], [1, 1]);
    r = check('a\nb', 'b\na'); assert.deepEqual([r.added, r.removed], [1, 1]);
});

test('options: ignore case, whitespace, trim', () => {
    assert.equal(check('Hello\nWorld', 'hello\nworld', { case: true }).added, 0);
    assert.equal(check('Hello', 'hello').added, 1);
    assert.equal(check('a b  c', 'a   bc', { ws: true }).added, 0);
    assert.equal(check('  x  ', 'x', { trim: true }).added, 0);
    assert.equal(check('  x  ', 'x').added, 1);
    assert.equal(check('a b', 'ab', { trim: true }).added, 1);        // trim does not touch inner spaces
    const r = d.diffText('Hello', 'HELLO', { case: true });
    assert.equal(r.ops[0].textB, 'HELLO');
});

test('word-level highlight inside a changed line', () => {
    const w = d.wordDiff('the quick brown fox', 'the slow brown fox');
    assert.deepEqual(w.a, [{ s: 'the ', c: false }, { s: 'quick', c: true }, { s: ' brown fox', c: false }]);
    assert.deepEqual(w.b, [{ s: 'the ', c: false }, { s: 'slow', c: true }, { s: ' brown fox', c: false }]);
    const x = d.wordDiff('a,b', 'a;b');
    assert.equal(x.a.find((s) => s.c).s, ',');
    assert.equal(d.wordDiff('same', 'same').a.every((s) => !s.c), true);
    const long = d.wordDiff('x '.repeat(500), 'y '.repeat(500));
    assert.equal(long.a[0].c, true);                                   // too long: whole line marked, no freeze
    assert.equal(d.wordDiff('', 'abc').b[0].c, true);
});

test('rows pair removed and added lines side by side', () => {
    const r = d.diffText('a\nold1\nold2\nz', 'a\nnew1\nz\ny');
    const rows = d.rows(r.ops);
    assert.equal(rows[0].l.t, '=');
    assert.ok(rows[1].l.t === '-' && rows[1].r.t === '+' && rows[1].words);
    assert.ok(rows[2].l.t === '-' && rows[2].r === null);
    const ins = d.rows(d.diffText('a', 'a\nb').ops);
    assert.ok(ins[1].l === null && ins[1].r.t === '+');
});

test('unified diff format: headers, hunks, context, merged and split hunks', () => {
    assert.equal(d.unified(d.diffText('a\nb', 'a\nb').ops, 'x', 'y'), '--- x\n+++ y\n');
    const u = d.unified(d.diffText('a\nb\nc', 'a\nX\nc').ops, 'old', 'new');
    assert.equal(u, '--- old\n+++ new\n@@ -1,3 +1,3 @@\n a\n-b\n+X\n c\n');
    const ins = d.unified(d.diffText('', 'one\ntwo').ops);
    assert.equal(ins, '--- a\n+++ b\n@@ -0,0 +1,2 @@\n+one\n+two\n');
    const del = d.unified(d.diffText('one\ntwo', '').ops);
    assert.match(del, /@@ -1,2 \+0,0 @@\n-one\n-two\n$/);
    const lines = Array.from({ length: 30 }, (_, i) => 'l' + i);
    const mod = lines.slice(); mod[2] = 'CHANGED'; mod[25] = 'CHANGED2';
    const far = d.unified(d.diffText(lines.join('\n'), mod.join('\n')).ops);
    assert.equal((far.match(/^@@/gm) || []).length, 2);
    assert.match(far, /@@ -1,6 \+1,6 @@/);
    assert.match(far, /@@ -23,7 \+23,7 @@/);
    const near = lines.slice(); near[5] = 'X'; near[10] = 'Y';
    assert.equal((d.unified(d.diffText(lines.join('\n'), near.join('\n')).ops).match(/^@@/gm) || []).length, 1);   // gap of 4 lines merges
    assert.match(d.unified(d.diffText('a\nb', 'a\nc').ops, 'f', 'f', 0), /@@ -2,1 \+2,1 @@\n-b\n\+c/);
});

test('big inputs: 5000 lines are fast, above the cap a message flag, very different texts fall back', () => {
    const base = Array.from({ length: 5000 }, (_, i) => 'line ' + i);
    const mod = base.slice(); for (let i = 0; i < 5000; i += 100) mod[i] = 'changed ' + i;
    const t0 = Date.now();
    const r = check(base.join('\n'), mod.join('\n'));
    assert.deepEqual([r.added, r.removed], [50, 50]);
    assert.ok(Date.now() - t0 < 3000);
    const over = d.diffText(Array(5001).fill('x').join('\n'), 'y');
    assert.equal(over.tooBig, true); assert.equal(over.max, 5000);
    const a = Array.from({ length: 4000 }, (_, i) => 'a' + i).join('\n'), b = Array.from({ length: 4000 }, (_, i) => 'b' + i).join('\n');
    const f = check(a, b);
    assert.equal(f.approx, true);
    assert.deepEqual([f.added, f.removed], [4000, 4000]);
});
