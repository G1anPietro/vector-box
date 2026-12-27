// tools/cantina-prova.js — plays Basement Server (js/cantina.js) by itself and says how long everything takes. Use it after changing a number of the game.
//   node tools/cantina-prova.js          the times of somebody who stays there, and of somebody who comes back now and then
'use strict';
const C = require('../public/js/cantina.js');
const { makeRng } = require('../public/js/parola-logic.js');

/** What a sensible player would buy next: the thing that pays for itself first, waiting included. When a machine does not fit under the two
 *  brakes, it is weighed together with the steps of the ladders it needs, and those are bought first. */
function wish(s, rand) {
    const r = C.sums(s), rate = r.net + 0.001 + (r.net < 5 ? r.tap : 0), out = [], next = (x, w) => C.step(w === 'power' ? C.POWER : C.COOL, x[w] + 1).cost;
    const add = (fn, cost, room) => {
        const x = structuredClone(s); x.money = Infinity; fn(x);
        let first = { cost, fn };
        for (let i = 0, y = C.sums(x); room && i < 3 && (y.on < 1 || y.slow < 1); i++, y = C.sums(x)) {
            const w = y.on < 1 ? 'power' : 'cool';
            cost += next(x, w);
            if (first.fn === fn) first = { cost: next(s, w), fn: (z) => C.climb(z, w) };
            C.climb(x, w);
        }
        const more = C.sums(x).net - r.net;
        if (more > 0) out.push({ ...first, score: Math.max(0, cost - s.money) / rate + cost / more });
    };
    C.MACHINES.forEach((m, i) => { if (C.known(s, i)) for (const room of [false, true]) add((x) => C.buy(x, i, 1), C.price(s, i, 1), room); });
    for (const w of ['power', 'cool']) add((x) => C.climb(x, w), next(s, w), true);
    for (const u of C.offers(s)) {
        const fn = (x) => C.upgrade(x, u.id);
        if (!u.tap && !u.share && !u.hours) add(fn, u.cost, false); else if (u.cost < rate * 40) return { cost: u.cost, fn };
    }
    out.sort((a, b) => a.score - b.score);
    return out[rand ? Math.floor(rand() * Math.min(4, out.length)) : 0];   // rand: somebody who does not do the sums
}

/** Is there a machine that can be paid now and gives at least 1% more? */
const useful = (s, r) => C.MACHINES.some((m, i) => C.known(s, i) && C.price(s, i, 1) <= s.money && r.each[i] * (1 - r.tax[i]) >= r.net * 0.01);

/** Plays until the end (or `max` seconds of play). sloppy: any of the four best purchases, and a longer look around. taps: taps a second while the income is small, then a tenth. visits: null = always there; [seconds of a visit, seconds between two] */
function play({ seed = 1, taps = 3, visits = null, sloppy = false, max = 12 * 3600 } = {}) {
    const rand = makeRng(seed), s = C.fresh(0), log = { buys: [], moves: [], first: {}, end: null, slow: 0, notes: 0, line: [], rich: [] };
    let want = null, clock = 0, active = 0, away = 0, left = visits ? visits[0] : Infinity;
    const stamp = () => ({ active, clock });
    while (active < max && !s.end) {
        const r = C.sums(s);
        clock++; active++; left--;
        C.advance(s, clock * 1000);
        const n = r.net < 200 ? taps : taps / 10;
        for (let i = 0; i < Math.floor(n) + (rand() < n % 1 ? 1 : 0); i++) C.tap(s);
        if (active % 600 === 0) log.line.push(`${active / 60}' ${r.net.toExponential(1)} ${s.own.join('/')} P${s.power} C${s.cool} on${r.on.toFixed(2)} sl${r.slow.toFixed(2)}`);
        if (useful(s, r)) log.rich.push(active);
        if (r.slow < 0.999 || r.on < 0.999) log.slow++;
        if (C.watch(s, 1, rand)) log.notes++;
        if (s.note && rand() < 0.1) C.answer(s, rand() < 0.5 ? 'a' : 'b', rand);
        // a person needs a moment between two purchases
        if (active % (sloppy ? 6 : 2) === 0) {
            if (C.canEnd(s) && s.money >= C.END_COST) { C.finish(s); log.end = stamp(); break; }
            const w = sloppy ? (want = want || wish(s, rand)) : wish(s);
            if (w && w.cost <= s.money) {
                const before = [...s.own]; w.fn(s); want = null; log.buys.push(stamp());
                s.own.forEach((k, i) => { if (k && !before[i] && !s.moves) log.first[C.MACHINES[i].id] = active; });
            }
            if (s.moves < C.PLACES.length - 1 && C.gain(s)) { want = null; log.moves.push({ ...stamp(), xp: C.gain(s), run: s.run }); C.move(s); }
        }
        if (left <= 0) { left = visits[0]; clock += visits[1]; away += visits[1]; C.advance(s, clock * 1000); }
    }
    return { s, log, active, clock };
}
/** The longest wait between two of these moments from `from` to `to` seconds of play. */
function gap(times, from, to) {
    const at = [from, ...times.filter((t) => t > from && t < to), to];
    return Math.max(...at.slice(1).map((t, i) => t - at[i]));
}
module.exports = { play, gap };

if (require.main === module) {
    const hm = (x) => (x == null ? '-' : x < 120 ? Math.round(x) + 's' : x < 7200 ? Math.round(x / 60) + 'min' : (x / 3600).toFixed(1) + 'h');
    for (const [name, o] of [['active, 3 taps a second', {}], ['active, hardly taps', { taps: 0.7 }], ['active, without doing the sums', { taps: 2, sloppy: true }], ['5 minutes every 2 hours', { visits: [300, 7200] }], ['4 minutes, five times a day', { visits: [240, 4.7 * 3600] }]]) {
        for (const seed of [1, 2]) {
            const { s, log, active, clock } = play({ ...o, seed });
            console.log(`\n${name} (seed ${seed})`);
            console.log('  first purchase', hm(log.buys[0].active), '| purchases in the first 30 min', log.buys.filter((b) => b.active < 1800).length, '| longest time without a useful machine you can pay (1% more or better): 0-30 min', hm(gap(log.rich, 0, 1800)) + ', later', hm(gap(log.rich, 1800, active)), '| longest wait between two purchases: 0-30 min', hm(gap(log.buys.map((b) => b.active), 0, 1800)) + ', later', hm(gap(log.buys.map((b) => b.active), 1800, active)));
            console.log('  first of each:', Object.entries(log.first).map(([k, v]) => k + ' ' + hm(v)).join(', '));
            console.log('  moves:', log.moves.map((m) => `${hm(m.active)} of play (${hm(m.clock)}), +${m.xp}, ${m.run.toExponential(1)} served`).join('; '));
            console.log('  end:', log.end ? `${hm(log.end.active)} of play (${hm(log.end.clock)})` : `NOT REACHED, money ${s.money.toExponential(1)}, own ${s.own}`, '| time slowed down by a brake', Math.round(log.slow / active * 100) + '%', '| notes', log.notes, '| one every', hm(active / log.notes));
            if (process.argv[2] && !o.visits) console.log(log.line.slice(0, 40).join('\n'));
            if (!log.end) console.log(s.moves, s.xp, C.sums(s).net.toExponential(2));
        }
    }
}
