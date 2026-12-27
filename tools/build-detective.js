// tools/build-detective.js — writes public/js/detective-casi.js from tools/detective/it.js (texts and logic) and en.js (texts), after checking them.
//   node tools/build-detective.js
// In the written file a clue is named by its place: "<document>.<line>", "<document>" for a receipt, "p<pair>.<line>" for a document opened by a pair.
// The solution is in base64, only so that nobody reads it by chance in the source: this is a game played alone.
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const OUT = path.join(__dirname, '../public/js/detective-casi.js');

/** The documents without labels, and which clue each label is. */
function strip(docs, prefix, labels) {
    return docs.map((d, i) => {
        const at = prefix + i, { id, ...doc } = d;
        if (id) labels[id] = at;
        doc.l = d.l.map((line, n) => { const m = /^@(\w+) /.exec(line); if (!m) return line; assert(!labels[m[1]], 'label twice: ' + m[1]); labels[m[1]] = at + '.' + n; return line.slice(m[0].length); });
        return doc;
    });
}
function build(c, logic) {
    const labels = {}, docs = strip(c.docs, '', labels);
    const opened = c.pairs.map((p, i) => {
        const own = {}, doc = strip([p.doc], 'p' + i + '#', own)[0];
        for (const [k, v] of Object.entries(own)) { assert(!labels[k], c.id + ': label twice: ' + k); labels[k] = v.replace('#0', ''); }   // "p0#0.3" -> "p0.3"
        return doc;
    });
    const ref = (l) => { assert(labels[l], `${c.id}: no label ${l}`); return labels[l]; };
    const secret = { culprit: logic.culprit, proof: logic.proof.map(ref), pairs: logic.pairs.map((p, i) => ({ a: p.a.map(ref), b: p.b.map(ref), doc: opened[i] })), hints: c.hints, why: c.why, alibi: c.alibi };
    return { labels, out: { id: c.id, level: logic.level, title: c.title, lead: c.lead, people: c.people, docs, x: Buffer.from(JSON.stringify(secret)).toString('base64') } };
}
/** What must be the same in the two languages: kinds, lines, labels, columns, times (not the full hours, which are often words). */
const shape = (c) => [c.id, c.people.length, c.hints.length, c.why.length, c.alibi.map((a) => !a), [...c.docs, ...c.pairs.map((p) => p.doc)].map((d) => [d.k, d.id, d.m, (d.h || []).length, (d.n || []).length,
    d.l.map((l) => [(/^(@\w+ |\?|\*)/.exec(l) || [''])[0], l.split('|').length, ...(l.match(/\d+:(?!00)\d\d/g) || [])])])];

function make() {
    const it = require('./detective/it.js'), en = require('./detective/en.js'), out = { it: [], en: [] };
    assert.equal(it.length, en.length);
    it.forEach((c, i) => {
        assert.deepEqual(shape(c), shape(en[i]), c.id);
        const a = build(c, c), b = build(en[i], c);
        assert.deepEqual(a.labels, b.labels, c.id);
        out.it.push(a.out); out.en.push(b.out);
    });
    return `// js/detective-casi.js — the cases of Detective (js/detective.js). Written by tools/build-detective.js from tools/detective/: change those, not this file.
(function (root) {
    'use strict';
    const data = ${JSON.stringify(out).replace(/\},\{"id":/g, '},\n{"id":')};
    if (typeof module !== 'undefined' && module.exports) module.exports = data; else root.DetectiveCasi = data;
})(typeof window !== 'undefined' ? window : globalThis);
`;
}
module.exports = { make, OUT };
if (require.main === module) { fs.writeFileSync(OUT, make()); console.log('written', fs.statSync(OUT).size); }
