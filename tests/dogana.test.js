// tests/dogana.test.js — Passport Control (pages/dogana.html): the content is complete in both languages, the rules reward
// precise answers and the right document, catch contradictions, and the page is wired like the other solo games.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const Dg = require('../public/js/dogana.js');
const D = Dg.data;

/** Seeded random numbers, so a failing round can be replayed. */
function seeded(seed) {
    return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Plays a whole round choosing with pick(state) -> choice; returns the state and the results. */
function play(level, seed, pick) {
    const st = Dg.newRound(level, seeded(seed));
    const out = [];
    while (!st.over) out.push(Dg.answer(st, pick(st), 5));
    return { st, out };
}
const byKind = (st, kinds) => st.cur.opts.findIndex((o) => kinds.includes(o.kind));
const best = (st) => { const d = st.cur.docs.find((k) => st.pocket.includes(k)); return d ? { doc: d } : byKind(st, ['great', 'good']); };

test('content: twelve scenarios, every text in English and Italian, every link and document exists, every follow-up reachable', () => {
    assert.ok(D.SCENARIOS.length >= 12);
    const pairs = (x, where) => {
        if (Array.isArray(x) && x.length === 2 && x.every((s) => typeof s === 'string')) {
            assert.ok(x[0].trim() && x[1].trim(), where + ': empty text');
            return;
        }
        if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) pairs(v, where + '.' + k);
    };
    for (const k of ['STAYS', 'JOBS', 'DOCS', 'GENERIC', 'REACT']) pairs(D[k], k);
    const ids = new Set();
    for (const s of D.SCENARIOS) {
        assert.ok(!ids.has(s.id), 'unique id ' + s.id); ids.add(s.id);
        for (const k of ['purpose', 'luggage', 'note']) pairs(s[k], s.id + '.' + k);
        assert.ok(D.STAYS[s.stay] && D.JOBS[s.job], s.id + ': stay and job exist');
        assert.ok(Number.isInteger(s.days) && s.days >= 2, s.id + ': days');
        for (const d of s.docs) assert.ok(D.DOCS[d] && !D.DOCS[d].decoy, s.id + ': doc ' + d);
        for (const d of Object.values(s.proof)) assert.ok(s.docs.includes(d), s.id + ': proof ' + d + ' is in the pocket');
        const seen = new Set(), todo = [s.chain.start];
        while (todo.length) {
            const id = todo.pop();
            if (seen.has(id)) continue;
            seen.add(id);
            const n = s.chain[id];
            assert.ok(n, s.id + ': chain node ' + id);
            pairs(n.q, s.id + '.' + id);
            assert.ok(n.a.length >= 3 && n.a.some((a) => a[0] === 'good' || a[0] === 'great'), s.id + '.' + id + ': a precise answer');
            for (const [kind, en, it, next] of n.a) {
                assert.ok(Dg.DELTA[kind] !== undefined, kind);
                assert.ok(en && it, s.id + '.' + id + ': both languages');
                if (next) todo.push(next);
            }
            for (const d of n.doc || []) assert.ok(s.docs.includes(d), s.id + '.' + id + ': doc in pocket');
        }
        assert.deepEqual([...seen].sort(), Object.keys(s.chain).filter((k) => k !== 'start').sort(), s.id + ': no unreachable follow-up');
    }
});

test('precise answers and the right documents get every traveller admitted; 8-12 questions a round', () => {
    const met = new Set();
    for (let seed = 1; seed <= 200; seed++) {
        const { st, out } = play('normal', seed, best);
        met.add(st.s.id);
        assert.equal(st.admitted, true, st.s.id + ' seed ' + seed);
        assert.ok(out.length >= 8 && out.length <= 12, out.length + ' questions');
        assert.ok(out.every((r) => r.delta > 0));
        assert.ok(Dg.score(st) > st.meter * 10, 'speed bonus');
    }
    assert.equal(met.size, D.SCENARIOS.length, 'every scenario comes up');
});

test('vague or suspicious answers end at the inspection room with no score', () => {
    for (let seed = 1; seed <= 40; seed++) {
        const odd = play('hard', seed, (st) => byKind(st, ['odd', 'vague'])).st;
        assert.equal(odd.admitted, false);
        assert.equal(Dg.score(odd), 0);
        const silent = play('hard', seed, () => null).st;   // time always runs out
        assert.equal(silent.admitted, false);
    }
});

test('telling the truth at the recap after a different answer earlier is a contradiction', () => {
    const st = Dg.newRound('easy', seeded(7));
    let recap = null;
    while (!st.over) {
        if (st.cur.topic === 'stay') { Dg.answer(st, byKind(st, ['wrong'])); continue; }
        if (st.cur.topic === 'recap') {
            assert.equal(st.cur.fact, 'stay', 'the recap goes back to the answer that did not match');
            const right = st.cur.opts.findIndex((o) => o.val === st.s.stay);
            recap = Dg.answer(st, right);
            continue;
        }
        Dg.answer(st, best(st));
    }
    assert.equal(recap.kind, 'contra');
    assert.equal(recap.delta, Dg.DELTA.contra);
});

test('documents: the right one at the right question, a wrong one costs a little, one not in the pocket is ignored', () => {
    const st = Dg.newRound('normal', seeded(3));
    assert.equal(st.cur.topic, 'purpose');
    const decoy = st.pocket.find((k) => D.DOCS[k].decoy);
    assert.ok(decoy, 'one decoy in every pocket');
    assert.equal(Dg.answer(st, { doc: 'no-such-doc' }), null);
    const before = st.meter;
    const r = Dg.answer(st, { doc: decoy });
    assert.equal(r.kind, 'baddoc');
    assert.equal(st.meter, before + Dg.DELTA.baddoc);
    assert.equal(st.cur.topic, 'stay');
    const proof = st.s.proof.stay;
    if (proof) assert.equal(Dg.answer(st, { doc: proof }).kind, 'doc');
});

test('unusual luggage: the follow-up depends on the answer', () => {
    for (let seed = 1; seed < 500; seed++) {
        const st = Dg.newRound('normal', seeded(seed));
        if (st.s.id !== 'concert') continue;
        while (st.cur.topic !== 'chain') Dg.answer(st, best(st));
        assert.equal(st.cur.node, 'why');
        Dg.answer(st, byKind(st, ['odd']));
        assert.equal(st.cur.node, 'money', 'playing for money leads to a question about it');
        Dg.answer(st, byKind(st, ['good']));
        assert.equal(st.cur.node, 'meet');
        assert.ok(st.cur.docs.includes('concert'), 'the concert ticket answers "how will you meet her"');
        return;
    }
    assert.fail('no concert round in 500 seeds');
});

test('the page is served, has no inline script, loads the data before the game, and the lists know it', async () => {
    const site = await startSite();
    try {
        const html = await (await fetch(`${site.base}/pages/dogana.html`)).text();
        assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/);
        assert.match(html, /<html lang="en"/);
        assert.equal((html.match(/<main[\s>]/g) || []).length, 1);
        assert.match(html, /<h1[\s>]/);
        assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
        assert.ok(html.indexOf('/js/dogana-data.js') < html.indexOf('/js/dogana.js'), 'data first');
        assert.match(html, /id="dg-say"[^>]*aria-live="polite"/, 'the officer is read out');
        assert.match(html, /role="meter"/);
        for (const f of ['/js/dogana.js', '/js/dogana-data.js', '/css/dogana.css', '/assets/dogana/icon.svg', '/css/arcade.css']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('dogana.html'), 'in the game list');
        assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/dogana.html'), 'in the sitemap');
    } finally { await site.stop(); }
});
