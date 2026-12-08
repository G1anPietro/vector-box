// tests/dogana.test.js — Passport Control (pages/dogana.html): the content is complete in both languages, generated cards vary and
// stay consistent, the officers have their own rules, problem cards and the X-ray work, the career run and the trip of the day,
// the balance (random play rarely gets in, mostly-precise play usually does, with every officer), and the page wiring.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const Dg = require('../public/js/dogana.js');
const D = Dg.data;
const seeded = Dg.seeded;
const OFFICERS = Object.keys(D.OFFICERS);

/** Plays a whole round choosing with pick(state) -> choice; returns the state and the results. */
function play(level, seed, pick, o, left) {
    const st = Dg.newRound(level, seeded(seed), null, o);
    const out = [];
    while (!st.over) out.push(Dg.answer(st, pick(st), left === undefined ? 15 : left));
    return { st, out };
}
const byKind = (st, kinds) => st.cur.opts.findIndex((o) => kinds.includes(o.kind));
const best = (st) => { const d = st.cur.docs.find((k) => st.pocket.includes(k)); return d ? { doc: d } : byKind(st, ['great', 'good']); };
const until = (st, cond) => { while (!st.over && !cond(st)) Dg.answer(st, best(st), 15); return !st.over; };
const pairs = (x, where) => {
    if (Array.isArray(x) && x.length === 2 && x.every((s) => typeof s === 'string')) { assert.ok(x[0].trim() && x[1].trim(), where + ': empty text'); return; }
    if (Array.isArray(x)) { x.forEach((v, i) => pairs(v, where + '[' + i + ']')); return; }
    if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) pairs(v, where + '.' + k);
};

test('content: every text in English and Italian, every link and document exists, every follow-up reachable', () => {
    assert.ok(D.SCENARIOS.length >= 12);
    for (const k of ['STAYS', 'JOBS', 'DOCS', 'GENERIC', 'REACT', 'WEEKDAYS', 'CITIES', 'PURPOSES', 'LUGGAGE', 'PAYERS', 'DECLARABLE', 'PROBLEMS', 'SMALLTALK', 'OFFICERS', 'STALE']) pairs(D[k], k);
    const ids = new Set();
    for (const s of D.SCENARIOS) {
        assert.ok(!ids.has(s.id), 'unique id ' + s.id); ids.add(s.id);
        for (const k of ['purpose', 'luggage', 'note']) pairs(s[k], s.id + '.' + k);
        assert.ok(D.STAYS[s.stay] && D.JOBS[s.job] && D.CITIES[s.city] && D.WEEKDAYS[s.back], s.id + ': stay, job, city and day exist');
        assert.ok(!s.payer || D.PAYERS[s.payer], s.id + ': payer');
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
    for (const [k, p] of Object.entries(D.PURPOSES)) assert.ok(D.DOCS[p.doc] && !D.DOCS[p.doc].decoy, k + ': its document');
    for (const [k, l] of Object.entries(D.LUGGAGE)) for (const f of ['card', 'note', 'xray', 'q', 'good', 'vague', 'odd', 'wrong']) assert.ok(l[f], k + '.' + f);
    for (const [k, p] of Object.entries(D.PROBLEMS)) { assert.ok(D.DOCS[p.fix], k + ': fix'); assert.ok(!p.stale || D.STALE[p.stale], k + ': stale text'); }
    for (const k of D.GEN_STAYS) assert.ok(D.STAYS[k], k);
    for (const o of Object.values(D.OFFICERS)) assert.ok(o.name && o.tag && o.hello && o.mult && o.react && typeof o.bluff === 'number');
});

test('precise answers and the right documents get every traveller in, with every officer; 9-14 questions a round', () => {
    const met = new Set();
    for (let seed = 1; seed <= 300; seed++) {
        const officer = OFFICERS[seed % 4];
        const { st, out } = play('normal', seed, best, { officer });
        assert.equal(st.admitted, true, st.s.id + ' seed ' + seed);
        assert.ok(out.length >= 9 && out.length <= 14, out.length + ' questions');
        assert.ok(out.every((r) => r.delta > 0), 'seed ' + seed + ': ' + out.map((r) => r.kind).join());
        assert.ok(Dg.score(st) > st.meter * 10, 'speed bonus');
        const sp = play('easy', seed, best, { special: true }).st;
        assert.equal(sp.admitted, true);
        met.add(sp.s.id);
    }
    assert.equal(met.size, D.SCENARIOS.length, 'every hand-written story comes up');
});

test('generated cards: rounds differ, the question order is shuffled, the right answers match the card', () => {
    const cards = new Set(), orders = new Set(), types = new Set();
    let specials = 0;
    for (let seed = 1; seed <= 200; seed++) {
        const st = Dg.newRound('normal', seeded(seed));
        if (!st.s.gen) { specials++; continue; }
        const s = st.s;
        cards.add([s.pid, s.item, s.stay, s.job, s.days, s.payer].join());
        orders.add(st.plan.join());
        st.plan.forEach((p) => types.add(p));
        while (!st.over) {
            const c = st.cur, good = c.opts.find((o) => o.kind === 'good');
            if (['purpose', 'stay', 'hotel', 'days', 'job', 'back'].includes(c.topic) && !(s.problem && D.PROBLEMS[s.problem].topics.includes(c.topic))) {
                assert.equal(good.val, c.topic === 'purpose' ? s.pid : c.topic === 'hotel' ? s.stay : s[c.topic], c.topic);
                assert.ok(c.opts.filter((o) => o.val !== undefined && o.val !== good.val).length === 1, 'one wrong value');
            }
            if (c.topic === 'back' && !s.problem) {
                assert.ok(good.t[0].includes(D.WEEKDAYS[s.back][0]), 'the day of the card');
                assert.ok(Dg.docText(s, 'ret')[0].includes(D.WEEKDAYS[s.back][0]) && Dg.docText(s, 'ret')[1].includes(D.WEEKDAYS[s.back][1]), 'the ticket says the same day');
            }
            if (c.topic === 'hotel') assert.ok(good.t[0].includes(D.STAYS[s.stay].name[0]));
            if (c.topic === 'payer') assert.deepEqual(good.t, D.PAYERS[s.payer].say);
            Dg.answer(st, best(st), 15);
        }
    }
    assert.ok(specials > 10 && specials < 80, 'the hand-written stories are rare: ' + specials);
    assert.ok(cards.size > 120, 'cards differ: ' + cards.size);
    assert.ok(orders.size > 120, 'question orders differ: ' + orders.size);
    for (const q of ['hotel', 'back', 'payer', 'xray', 'chat']) assert.ok(types.has(q), 'question type ' + q);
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
    const st = Dg.newRound('easy', seeded(7), null, { special: false, problem: false });
    let recap = null;
    while (!st.over) {
        if (st.cur.key === 'stay' && st.cur.topic !== 'recap') { Dg.answer(st, byKind(st, ['wrong'])); continue; }
        if (st.cur.topic === 'recap') {
            assert.equal(st.cur.fact, 'stay', 'the recap goes back to the answer that did not match');
            recap = Dg.answer(st, st.cur.opts.findIndex((o) => o.val === st.s.stay));
            continue;
        }
        Dg.answer(st, best(st));
    }
    assert.equal(recap.kind, 'contra');
    assert.equal(recap.delta, Dg.DELTA.contra);
});

test('documents: the right one counts, a wrong one costs a little, one not in the pocket is ignored, one that contradicts you is caught', () => {
    const st = Dg.newRound('normal', seeded(3), null, { officer: 'chatty', special: false, problem: false });
    assert.equal(st.cur.topic, 'purpose');
    const decoy = st.pocket.find((k) => D.DOCS[k].decoy);
    assert.ok(decoy, 'one decoy in every pocket');
    assert.equal(Dg.answer(st, { doc: 'no-such-doc' }), null);
    const before = st.meter;
    assert.equal(Dg.answer(st, { doc: decoy }).kind, 'baddoc');
    assert.equal(st.meter, before + Dg.DELTA.baddoc);
    // say the wrong number of days, then show the ticket at another question: the ticket gives you away
    assert.ok(until(st, (x) => x.cur.topic === 'days'));
    Dg.answer(st, byKind(st, ['wrong']));
    assert.ok(until(st, (x) => !['days', 'recap'].includes(x.cur.topic) && x.cur.topic !== 'chain'));
    assert.equal(Dg.answer(st, { doc: 'ret' }).kind, 'contra');
});

test('officers: strict weighs vague answers more and catches bluffs, rookie believes them, tired dislikes long or slow answers, chatty makes small talk', () => {
    const vague = (officer) => { const st = Dg.newRound('easy', seeded(5), null, { officer }); return Dg.answer(st, byKind(st, ['vague'])).delta; };
    assert.ok(vague('strict') < vague('chatty'), 'strict punishes vague answers more');
    assert.equal(vague('chatty'), Dg.DELTA.vague);
    // tired: a slow reply on a timer and a long answer cost a little, but a precise answer still helps
    let st = Dg.newRound('normal', seeded(5), null, { officer: 'tired' });
    const slow = Dg.answer(st, byKind(st, ['good']), 2);
    assert.equal(slow.extra, 'slow'); assert.equal(slow.delta, Dg.DELTA.good - 4);
    let found = false;
    for (let seed = 1; seed < 200 && !found; seed++) {
        st = Dg.newRound('easy', seeded(seed), null, { officer: 'tired', special: false });
        const i = st.cur.opts.findIndex((o) => o.kind === 'good' && o.t[0].length > 60);
        if (i < 0) continue;
        const r = Dg.answer(st, i, 0);
        assert.equal(r.extra, 'long'); assert.equal(r.delta, Dg.DELTA.good - 3);
        found = true;
    }
    assert.ok(found, 'a long answer to the tired officer');
    // chatty: small talk is in every round, a friendly answer helps, a curt one does not
    for (let seed = 1; seed <= 20; seed++) {
        st = Dg.newRound('easy', seeded(seed), null, { officer: 'chatty' });
        assert.ok(st.plan.includes('chat'));
        assert.ok(!Dg.newRound('easy', seeded(seed), null, { officer: 'strict' }).plan.includes('chat'));
        assert.ok(until(st, (x) => x.cur.topic === 'chat'));
        assert.ok(Dg.answer(st, byKind(st, ['good'])).delta > 0);
    }
    // bluffing on a problem card
    const bluff = (officer, seed) => {
        const s = Dg.newRound('easy', seeded(seed), null, { officer, special: false, problem: 'declare' });
        assert.ok(until(s, (x) => x.cur.topic === 'declare'));
        return Dg.answer(s, byKind(s, ['bluff']));
    };
    for (let seed = 1; seed <= 20; seed++) {
        assert.equal(bluff('rookie', seed).kind, 'bluffok');
        assert.equal(bluff('strict', seed).kind, 'caught');
        assert.equal(bluff('strict', seed).delta, Dg.DELTA.caught);
    }
    const tired = new Set(); for (let seed = 1; seed <= 30; seed++) tired.add(bluff('tired', seed).kind);
    assert.deepEqual([...tired].sort(), ['bluffok', 'caught'], 'the others: sometimes');
});

test('problem cards: the honest answer and the right document save you, the paper the problem made wrong is caught', () => {
    for (const kind of Object.keys(D.PROBLEMS)) {
        for (let seed = 1; seed <= 30; seed++) {
            const o = { officer: 'strict', special: false, problem: kind };
            const st = Dg.newRound('normal', seeded(seed), null, o);
            if (st.s.problem !== kind) { assert.equal(kind, 'night', 'only a booked stay can have the wrong night'); continue; }
            const P = D.PROBLEMS[kind];
            assert.ok(st.pocket.includes(P.fix), 'the document that explains it is in the pocket');
            assert.ok(st.s.warn, 'the card says so');
            assert.ok(P.topics.some((t) => st.plan.includes(t)), kind + ': the question about it is asked');
            const { st: done } = play('normal', seed, (x) => {
                if (P.topics.includes(x.cur.topic)) { assert.ok(x.cur.opts.some((y) => y.kind === 'bluff')); assert.deepEqual(x.cur.docs, [P.fix]); }
                return best(x);
            }, o);
            assert.equal(done.admitted, true, kind + ' seed ' + seed);
            // honest words with no document still help
            const h = Dg.newRound('normal', seeded(seed), null, o);
            assert.ok(until(h, (x) => P.topics.includes(x.cur.topic)));
            if (P.stale) {
                assert.equal(Dg.answer(h, { doc: P.stale }).kind, 'stale');
                assert.ok(Dg.docText(st.s, P.stale)[0] !== Dg.data.DOCS[P.stale].body[0], 'the stale paper says something else');
            } else assert.ok(Dg.answer(h, byKind(h, ['good'])).delta > 0);
        }
    }
    const t = Dg.newRound('easy', seeded(9), null, { special: false, problem: 'ticket' }).s;
    assert.notEqual(t.old, t.back);
    assert.ok(Dg.docText(t, 'ret')[0].includes(D.WEEKDAYS[t.old][0]) && Dg.docText(t, 'airmail')[0].includes(D.WEEKDAYS[t.back][0]));
});

test('the X-ray asks about the second item of the luggage', () => {
    let n = 0;
    for (let seed = 1; seed <= 100 && n < 10; seed++) {
        const st = Dg.newRound('easy', seeded(seed));
        if (!st.plan.includes('xray')) continue;
        n++;
        assert.notEqual(st.extra, st.s.item);
        assert.ok(until(st, (x) => x.cur.topic === 'xray'));
        const L = D.LUGGAGE[st.extra];
        assert.ok(st.cur.q[0].includes(L.xray[0]) && st.cur.q[1].includes(L.xray[1]));
        assert.deepEqual(st.cur.opts.find((o) => o.kind === 'good').t, L.good);
        assert.notDeepEqual(st.cur.opts.find((o) => o.kind === 'wrong').t, L.good);
    }
    assert.equal(n, 10);
});

test('frequent flyer: one passport, a stamp per admission, a denial or the fifth trip ends the run; the trip of the day is the same for everyone', () => {
    const run = Dg.newRun(seeded(1));
    for (let i = 0; i < Dg.RUN; i++) {
        const st = Dg.nextTrip(run, 'normal', seeded(100 + i));
        assert.equal(st.s.name, run.name, 'the same passport');
        assert.equal(Dg.endTrip(run, st), null, 'an unfinished trip is not closed');
        while (!st.over) Dg.answer(st, best(st), 15);
        const stamp = Dg.endTrip(run, st);
        assert.equal(stamp.key, st.s.city + '|' + st.officer);
    }
    assert.equal(run.stamps.length, Dg.RUN);
    assert.equal(run.over, true);
    assert.equal(new Set(run.stamps.map((s) => s.city)).size, Dg.RUN, 'five different airports');
    const lost = Dg.newRun(seeded(2));
    const st = Dg.nextTrip(lost, 'normal', seeded(3));
    while (!st.over) Dg.answer(st, null);
    assert.equal(Dg.endTrip(lost, st), null);
    assert.equal(lost.over, true);
    assert.equal(lost.stamps.length, 0);

    const a = Dg.daily('2026-12-08', 'normal'), b = Dg.daily('2026-12-08', 'hard');
    assert.deepEqual([a.s, a.officer, a.plan, a.pocket], [b.s, b.officer, b.plan, b.pocket], 'same day, same trip');
    const days = new Set();
    for (let d = 1; d <= 20; d++) { const x = Dg.daily('2026-12-' + String(d).padStart(2, '0'), 'normal'); days.add(x.s.name + x.officer + x.plan.join()); }
    assert.ok(days.size >= 18, 'different days, different trips');
});

test('balance: random play rarely gets in (<10%), mostly-precise play usually does (>75%), with every officer', () => {
    const N = 400;
    for (const officer of OFFICERS) for (const level of ['easy', 'normal']) {
        let rnd = 0, good = 0;
        for (let seed = 1; seed <= N; seed++) {
            const r = seeded(seed * 31 + 7);
            const any = (st) => (r() < 0.2 ? { doc: st.pocket[Math.floor(r() * st.pocket.length)] } : Math.floor(r() * st.cur.opts.length));
            let st = Dg.newRound(level, seeded(seed), null, { officer });
            while (!st.over) Dg.answer(st, any(st), r() * 20);
            if (st.admitted) rnd++;
            st = Dg.newRound(level, seeded(seed), null, { officer });
            while (!st.over) Dg.answer(st, r() < 0.8 ? best(st) : any(st), r() * 20);
            if (st.admitted) good++;
        }
        assert.ok(rnd / N < 0.1, `${officer}/${level}: random play got in ${rnd}/${N}`);
        assert.ok(good / N > 0.75, `${officer}/${level}: mostly-precise play got in only ${good}/${N}`);
    }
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
        for (const m of ['single', 'career', 'daily']) assert.match(html, new RegExp(`data-mode="${m}"`));
        for (const id of ['dg-face', 'dg-passport', 'dg-xray', 'dg-offname']) assert.match(html, new RegExp(`id="${id}"`));
        assert.match(html, /Frequent flyer: up to 5 trips/, 'the help explains the modes');
        const js = require('fs').readFileSync(require('path').join(__dirname, '../public/js/dogana.js'), 'utf8');
        assert.ok(!/innerHTML/.test(js), 'texts go in with textContent');
        assert.match(js, /prefers-reduced-motion/);
        for (const f of ['/js/dogana.js', '/js/dogana-data.js', '/css/dogana.css', '/assets/dogana/icon.svg', '/css/arcade.css']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('dogana.html'), 'in the game list');
        assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/dogana.html'), 'in the sitemap');
    } finally { await site.stop(); }
});
