// JSON formatter: pure logic of public/js/strumenti/json.js
const test = require('node:test');
const assert = require('node:assert/strict');
const j = require('../public/js/strumenti/json.js');

const bad = (t) => { const r = j.validate(t); assert.equal(r.ok, false, t); return r; };

test('valid documents of every kind pass', () => {
    for (const t of ['{}', '[]', '0', '-1.5e+3', '"x"', 'true', 'null', ' {"a": [1, 2, {"b": null}], "c": "\\u00e9\\n"} ', '[1E5, 0.5, -0]'])
        assert.equal(j.validate(t).ok, true, t);
});

test('error positions are exact (line, column, offset)', () => {
    let r = bad('{\n  "a": 1,\n  "b": 2,\n}');
    assert.deepEqual([r.code, r.line, r.col], ['trailing', 3, 9]);           // the comma itself
    r = bad('{"a": 1 "b": 2}');
    assert.deepEqual([r.code, r.line, r.col, r.pos], ['comma', 1, 9, 8]);
    r = bad("{'a': 1}");
    assert.deepEqual([r.code, r.line, r.col], ['single', 1, 2]);
    r = bad('{"a": 1} // note');
    assert.deepEqual([r.code, r.col], ['comment', 10]);
    r = bad('{\n  a: 1\n}');
    assert.deepEqual([r.code, r.line, r.col, r.ch], ['unquotedKey', 2, 3, 'a']);
    r = bad('{"a" 1}');
    assert.deepEqual([r.code, r.col], ['colon', 6]);
    r = bad('{"a": undefined}');
    assert.deepEqual([r.code, r.col, r.ch], ['literal', 7, 'undefined']);
    r = bad('[1, 2');
    assert.deepEqual([r.code, r.line, r.col], ['eof', 1, 6]);
    r = bad('{"a": "abc');
    assert.deepEqual([r.code, r.col], ['unterminated', 7]);
    r = bad('{"a": 1} x');
    assert.deepEqual([r.code, r.col], ['extra', 10]);
    r = bad('[01]');
    assert.deepEqual([r.code, r.col], ['number', 3]);
    r = bad('[1.]');
    assert.equal(r.code, 'number');
    r = bad('["a\\x"]');
    assert.deepEqual([r.code, r.col], ['escape', 4]);
    r = bad('["a\nb"]');
    assert.deepEqual([r.code, r.line, r.col], ['control', 1, 4]);
    r = bad('[,1]');
    assert.equal(r.code, 'value');
    r = bad('[1,]');
    assert.deepEqual([r.code, r.col], ['trailing', 3]);
    r = bad('  ');
    assert.equal(r.code, 'empty');
    r = bad('{"a":1,\r\n"b":}');
    assert.deepEqual([r.line, r.col], [2, 5]);
});

test('too deep nesting is an error, not a crash', () => {
    const r = bad('['.repeat(1500) + ']'.repeat(1500));
    assert.equal(r.code, 'deep');
    assert.equal(j.validate('['.repeat(900) + ']'.repeat(900)).ok, true);
});

test('descriptions exist in both languages for every code', () => {
    for (const t of ['', '[1', "{'a':1}", '{"a":1,}', '// x', '{a:1}', '{"a" 1}', '{"a":1 "b":2}', '"abc', '["\\x"]', '["a\nb"]', '[01]', '[nope]', '[1] 2', '[,]', '{1:2}', '['.repeat(1200)]) {
        const e = j.validate(t);
        for (const l of ['en', 'it']) { const s = j.describe(e, l); assert.ok(s && s.length > 10, l + ' ' + e.code); }
    }
    assert.match(j.describe(j.validate("{'a':1}"), 'en'), /double quotes/);
    assert.match(j.describe(j.validate("{'a':1}"), 'it'), /virgolette/);
});

test('fix repairs comments, single quotes, unquoted keys and trailing commas', () => {
    const src = "{\n  // name\n  name: 'it\\'s \"ok\"', /* c */\n  list: [1, 2, 3,],\n  \"url\": \"http://x.it/a,}\", nested: {a: true, b: null,},\n}";
    const f = j.fix(src);
    assert.equal(j.validate(f.text).ok, true, f.text);
    assert.deepEqual(JSON.parse(f.text), { name: 'it\'s "ok"', list: [1, 2, 3], url: 'http://x.it/a,}', nested: { a: true, b: null } });
    assert.deepEqual(f.changes, { comment: 2, single: 1, unquoted: 5, trailing: 3 });
    assert.deepEqual(j.fix('{"a":1}').changes, {});
    assert.equal(j.fix('{"a":1}').text, '{"a":1}');
    assert.equal(j.validate(j.fix('[1e5, -2.5E-3]').text).ok, true);
    // not everything is fixable: the rest is still reported
    assert.equal(j.validate(j.fix('{a: undefined}').text).ok, false);
});

test('format, minify, sort and indent options', () => {
    assert.equal(j.format('{"b":1,"a":[1,2]}', { indent: 2 }).text, '{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}');
    assert.equal(j.format('{"b":1}', { indent: 'tab' }).text, '{\n\t"b": 1\n}');
    assert.equal(j.format('{"b":1}', { indent: 4 }).text, '{\n    "b": 1\n}');
    assert.equal(j.format('{ "b" : 1 , "a" : [ ] }', { minify: true }).text, '{"b":1,"a":[]}');
    assert.equal(j.format('{"b":1,"a":{"z":1,"y":2}}', { sort: true, minify: true }).text, '{"a":{"y":2,"z":1},"b":1}');
    assert.equal(j.format('{"a":', {}).ok, false);
    assert.equal(j.format('{"__proto__": {"x": 1}}', { minify: true }).text, '{"__proto__":{"x":1}}');
});

test('stats count keys, depth and bytes', () => {
    const text = '{"a":{"b":[1,{"c":"é"}]}}';
    const s = j.stats(JSON.parse(text), text);
    assert.equal(s.keys, 3);
    assert.equal(s.depth, 4);
    assert.equal(s.bytes, Buffer.byteLength(text));
    assert.deepEqual(j.stats(5, '5'), { keys: 0, depth: 0, bytes: 1, values: 1 });
});

const Y = `# config
name: demo
version: 1.5
debug: false
nothing: ~
empty:
tags: [a, "b c", 3]
point: {x: 1, y: -2}
users:
  - name: ann
    roles:
      - admin
      - dev
    age: 30
  - name: 'bob''s'   # comment
    roles: []
matrix:
  - - 1
    - 2
  - - 3
quote: "a: b # not a comment"
url: http://example.com/a#frag
list_at_key_level:
- x
- y
`;

test('YAML to JSON: the common subset', () => {
    assert.deepEqual(j.yamlToJson(Y), {
        name: 'demo', version: 1.5, debug: false, nothing: null, empty: null, tags: ['a', 'b c', 3], point: { x: 1, y: -2 },
        users: [{ name: 'ann', roles: ['admin', 'dev'], age: 30 }, { name: "bob's", roles: [] }], matrix: [[1, 2], [3]],
        quote: 'a: b # not a comment', url: 'http://example.com/a#frag', list_at_key_level: ['x', 'y']
    });
    assert.deepEqual(j.yamlToJson('---\n- 1\n- two\n- true\n'), [1, 'two', true]);
    assert.equal(j.yamlToJson('hello'), 'hello');
    assert.equal(j.yamlToJson('# only a comment\n'), null);
    assert.deepEqual(j.yamlToJson('a: 007\nb: "x\\ny"'), { a: '007', b: 'x\ny' });
    assert.deepEqual(Object.keys(j.yamlToJson('__proto__: 1\nb: 2')), ['__proto__', 'b']);
});

test('YAML errors carry the line and a code; unsupported features are named', () => {
    const e = (s) => { try { j.yamlToJson(s); } catch (x) { return x; } assert.fail('no error for ' + s); };
    assert.deepEqual([e('a: &x 1').code, e('a: &x 1').line], ['unsupported', 1]);
    assert.equal(e('a: |\n  text').code, 'unsupported');
    assert.equal(e('a: *ref').code, 'unsupported');
    assert.equal(e('a: 1\n---\nb: 2').code, 'multi');
    assert.deepEqual([e('a: 1\n\tb: 2').code, e('a: 1\n\tb: 2').line], ['tab', 2]);
    assert.deepEqual([e('a: 1\n  b: 2').code, e('a: 1\n  b: 2').line], ['indent', 2]);
    assert.equal(e('a: [1, 2').code, 'flow');
    assert.equal(e('a: "open').code, 'quote');
    assert.equal(e('a: 1\nplain').code, 'notkey');
    assert.equal(e('a: 1\n- x').code, 'structure');
    assert.match(j.describeYaml(e('a: |\n x'), 'en'), /not supported/);
    assert.match(j.describeYaml(e('a: |\n x'), 'it'), /non sono supportati/);
});

test('JSON to YAML, and it round-trips through the YAML reader', () => {
    const v = { s: 'plain', t: 'true', n: '12', e: '', c: 'a: b', h: 'x #y', nl: 'l1\nl2', sp: ' pad', star: '*x', list: [1, 'two', null, false, [], {}, [1, [2]], { a: 1, b: [3] }], o: { deep: { k: 'v' } }, 'odd key': 1, '': 2 };
    const y = j.jsonToYaml(v);
    assert.deepEqual(j.yamlToJson(y), v);
    assert.equal(j.jsonToYaml([]), '[]');
    assert.equal(j.jsonToYaml('hi'), 'hi');
    assert.equal(j.jsonToYaml(null), 'null');
    assert.equal(j.jsonToYaml({ a: [1, 2] }), 'a:\n  - 1\n  - 2');
    assert.deepEqual(j.yamlToJson(j.jsonToYaml([[1, 2], [3]])), [[1, 2], [3]]);
});
