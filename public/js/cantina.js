// js/cantina.js — Basement Server: an idle game. From an old laptop in a cellar to a data center, with two brakes: the heat and the electricity meter.
// The rules (no DOM) are at the top and can be tested from Node; `node tools/cantina-prova.js` plays them and prints how long everything takes.
// Nothing runs while the page is hidden: the state has the time `t` it was true at, and advance() works out the rest.
(function (root) {
    'use strict';
    /* ---- numbers of the game ---- */
    // cost of the first one, requests a second (one request pays one euro), watts, how much of the heat stays in the cellar, share of the income that goes into the bill
    const MACHINES = [
        { id: 'laptop', cost: 15, make: 0.4, watt: 45, heat: 1, bill: 0.1 },
        { id: 'rasp', cost: 100, make: 1.7, watt: 6, heat: 1, bill: 0.02 },
        { id: 'pc', cost: 800, make: 6, watt: 450, heat: 1, bill: 0.35 },
        { id: 'server', cost: 6000, make: 22, watt: 300, heat: 1, bill: 0.25 },
        { id: 'rack', cost: 45e3, make: 90, watt: 1200, heat: 1, bill: 0.25 },
        { id: 'neighbour', cost: 350e3, make: 400, watt: 5e3, heat: 0.4, bill: 0.2 },
        { id: 'shed', cost: 3e6, make: 1900, watt: 30e3, heat: 0.6, bill: 0.2 },
        { id: 'center', cost: 28e6, make: 10e3, watt: 200e3, heat: 0.5, bill: 0.15 },
    ];
    const GROW = 1.15, NTH = MACHINES.map((m) => m.id);
    const MARKS = [10, 25, 50, 100, 200, 300, 400, 500];   // so many of the same kind: that kind makes twice as much
    // the two ladders: [watts, price]; after the last step they go on by themselves (step())
    const POWER = [[3e3, 0], [4.5e3, 1200], [6e3, 4000], [10e3, 15e3], [15e3, 50e3], [30e3, 160e3], [60e3, 600e3], [120e3, 2e6], [250e3, 7e6], [600e3, 25e6], [1.5e6, 90e6], [4e6, 350e6], [10e6, 1.4e9]];
    const COOL = [[1.2e3, 0], [2.5e3, 400], [4e3, 2500], [7e3, 9000], [12e3, 32e3], [22e3, 110e3], [45e3, 400e3], [90e3, 1.4e6], [180e3, 5e6], [400e3, 18e6], [1e6, 65e6], [2.5e6, 250e6], [6e6, 1e9]];
    // what an upgrade needs: so many of a machine, or an income of the whole life in this cellar. keep: it stays after a move
    const UPS = [
        { id: 'mouse', cost: 120, tap: 2, run: 60 },
        { id: 'ssd', cost: 500, of: 'laptop', x: 2, own: 5 },
        { id: 'script', cost: 2500, share: 0.05, run: 1500 },
        { id: 'sd', cost: 2500, of: 'rasp', x: 2, own: 5 },
        { id: 'paste', cost: 6000, heat: 0.8, own: 3, by: 'pc' },
        { id: 'ups', cost: 12e3, hours: 12, keep: true, run: 15e3 },
        { id: 'rgb', cost: 15e3, of: 'pc', x: 2, own: 5 },
        { id: 'proxy', cost: 40e3, all: 1.5, run: 40e3 },
        { id: 'virtual', cost: 80e3, of: 'server', x: 2, own: 5 },
        { id: 'volt', cost: 150e3, watt: 0.8, own: 8, by: 'server' },
        { id: 'labels', cost: 450e3, of: 'rack', x: 2, own: 5 },
        { id: 'alerts', cost: 1e6, hours: 24, keep: true, run: 1.5e6 },
        { id: 'solar', cost: 1.5e6, bill: 0.5, run: 2e6 },
        { id: 'wine', cost: 3.5e6, of: 'neighbour', x: 2, own: 5 },
        { id: 'containers', cost: 8e6, all: 1.5, run: 8e6 },
        { id: 'aisle', cost: 30e6, of: 'shed', x: 2, own: 5 },
        { id: 'ipv6', cost: 100e6, all: 1.5, run: 120e6 },
        { id: 'locks', cost: 300e6, of: 'center', x: 2, own: 5 },
    ];
    // the cellars, in order, each with something of its own; after the last one the moves go on from bunker to bunker
    const PLACES = [{ id: 'nonna' }, { id: 'condo', bill: 0.5 }, { id: 'winery', cool: 2 }, { id: 'bank', power: 2 }, { id: 'bunker', bill: 0.5, cool: 2, power: 2 }];
    const MOVE_FROM = 60e6, MOVE_GROW = 20, XP_FIRST = 10, XP_POW = 0.3, XP_EACH = 0.1, END_COST = 5e11;   // a move: so many requests served in the first cellar, then so many times more in the next
    const HOURS = 8, MAX = 1e300;
    // the notes on the wall: two choices each. k + secs: everything goes k times as fast for a while; cash: seconds of income, at once; luck: chance of `win`, else `lose`
    const NOTES = [
        { id: 'cat', by: 'pc', a: { k: 0.8, secs: 90, cash: 150 }, b: { k: 1.3, secs: 60 } },
        { id: 'vacuum', a: { k: 0.5, secs: 60, cash: 150 }, b: { cash: -20, k: 1.2, secs: 90 } },
        { id: 'viral', a: { luck: 0.65, win: { k: 3, secs: 60 }, lose: { k: 0.6, secs: 45 } }, b: { k: 1.7, secs: 120 } },
        { id: 'admin', a: { cash: 75 }, b: { luck: 0.5, win: { cash: 180 }, lose: { k: 0.7, secs: 45 } } },
        { id: 'reboot', a: { k: 1.3, secs: 180 }, b: { cash: 15 } },
        { id: 'backup', a: { luck: 0.6, win: { cash: 200 }, lose: { cash: 0 } }, b: { cash: 90 } },
        { id: 'storm', a: { k: 0.2, secs: 60, cash: 180 }, b: { luck: 0.7, win: { k: 1.5, secs: 90 }, lose: { cash: -45 } } },
        { id: 'buzz', a: { cash: 90 }, b: { k: 0.85, secs: 90, cash: 150 } },
        { id: 'cable', a: { luck: 0.5, win: { k: 1.4, secs: 120 }, lose: { k: 0.6, secs: 45 } }, b: { cash: 60 } },
        { id: 'tick', by: 'server', a: { cash: -30, k: 1.4, secs: 120 }, b: { luck: 0.5, win: { cash: 60 }, lose: { k: 0.7, secs: 60 } } },
        { id: 'cousin', by: 'pc', a: { k: 0.8, secs: 90, cash: 180 }, b: { k: 1.2, secs: 120 } },
        { id: 'dust', a: { k: 1.4, secs: 90 }, b: { luck: 0.5, win: { k: 1.5, secs: 90 }, lose: { cash: -30 } } },
    ];
    const NOTE_FIRST = 150, NOTE_EVERY = [260, 420];   // seconds of a page that is open

    /* ---- the state ---- */
    const fresh = (now) => ({ v: 1, t: now, money: 0, run: 0, all: 0, own: MACHINES.map(() => 0), cool: 0, power: 0, ups: [], xp: 0, moves: 0, note: null, seen: [], wait: NOTE_FIRST, boost: null, end: false });
    /** Whatever is in the storage -> a state that works, or null when there is nothing good in it. */
    function clean(raw, now) {
        let o = raw;
        if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch (e) { return null; } }
        if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.own)) return null;
        const num = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(v, max || MAX) : 0), int = (v, max) => Math.floor(num(v, max)), list = (l, all) => all.filter((id) => Array.isArray(l) && l.includes(id));
        const b = o.boost && typeof o.boost === 'object' ? o.boost : {};
        return {
            v: 1, t: num(o.t) || now, money: num(o.money), run: num(o.run), all: Math.max(num(o.all), num(o.run)), own: MACHINES.map((m, i) => int(o.own[i], 5000)),
            cool: int(o.cool, 200), power: int(o.power, 200), ups: list(o.ups, UPS.map((u) => u.id)), xp: int(o.xp), moves: int(o.moves, 1e6),
            note: NOTES.some((n) => n.id === o.note) ? o.note : null, seen: Array.isArray(o.seen) ? o.seen.filter((id) => NOTES.some((n) => n.id === id)).slice(-6) : [],
            wait: num(o.wait, NOTE_EVERY[1]), boost: num(b.k) && num(b.left) ? { k: num(b.k, 3), left: num(b.left, 300) } : null, end: o.end === true,
        };
    }

    /* ---- sums ---- */
    const place = (s) => PLACES[Math.min(s.moves, PLACES.length - 1)];
    const bought = (s) => UPS.filter((u) => s.ups.includes(u.id));
    const times = (list, key) => list.reduce((x, u) => x * (u[key] || 1), 1);
    /** The step n of a ladder: { watt, cost }. */
    function step(ladder, n) {
        const last = ladder.length - 1, over = Math.max(0, n - last), [w, c] = ladder[Math.min(n, last)];
        return { watt: w * 2.5 ** over, cost: c * 4 ** over };
    }
    const marks = (n) => MARKS.filter((m) => n >= m).length;
    const skill = (s) => 1 + s.xp * XP_EACH;
    /** Everything the page shows and advance() needs, for the machines of this moment. */
    function sums(s) {
        const ups = bought(s), p = place(s), all = times(ups, 'all') * skill(s), less = times(ups, 'bill') * (p.bill || 1), thin = times(ups, 'watt');
        const each = MACHINES.map((m) => 0), tax = MACHINES.map((m) => m.bill * less);
        let gross = 0, bill = 0, watt = 0, heat = 0;
        MACHINES.forEach((m, i) => {
            each[i] = m.make * 2 ** marks(s.own[i]) * times(ups.filter((u) => u.of === m.id), 'x') * all;
            const g = each[i] * s.own[i];
            gross += g; bill += g * tax[i]; watt += m.watt * thin * s.own[i]; heat += m.watt * thin * m.heat * s.own[i];
        });
        heat *= times(ups, 'heat');
        const limit = step(POWER, s.power).watt * (p.power || 1), cool = step(COOL, s.cool).watt * (p.cool || 1);
        const on = watt > limit ? limit / watt : 1;            // over the contract the meter trips and the rest stays off
        const hot = heat * on / cool, slow = hot > 1 ? Math.max(0.3, 1 / hot) : 1;   // too hot: the machines slow down so as not to cook
        const k = on * slow;
        const tapUps = times(ups, 'tap') * skill(s), share = ups.reduce((x, u) => x + (u.share || 0), 0);
        return {
            each, tax, watt, limit, heat: heat * on, cool, on, slow, temp: hot > 1 ? 70 + 25 * (1 - 1 / hot) : 18 + 52 * hot,
            gross: gross * k, bill: bill * k, net: (gross - bill) * k, tap: tapUps + share * (gross - bill) * k,
            hours: Math.max(HOURS, ...ups.map((u) => u.hours || 0)),
        };
    }
    const cap = (v) => (Number.isFinite(v) ? Math.min(Math.max(0, v), MAX) : MAX);
    const earn = (s, money, served) => { s.money = cap(s.money + money); s.run = cap(s.run + served); s.all = cap(s.all + served); };
    /** Brings the state to `now`. A clock moved back gives nothing and takes nothing. { secs, paid (after the limit of hours), money } */
    function advance(s, now) {
        const secs = (now - s.t) / 1000;
        s.t = now;
        if (!(secs > 0)) return { secs: 0, paid: 0, money: 0 };
        const r = sums(s), paid = Math.min(secs, r.hours * 3600), before = s.money;
        let units = paid;
        if (s.boost) { const b = Math.min(paid, s.boost.left); units += b * (s.boost.k - 1); s.boost.left -= secs; if (s.boost.left <= 0) s.boost = null; }
        earn(s, r.net * units, r.gross * units);
        return { secs, paid, money: s.money - before };
    }
    function tap(s) { const v = sums(s).tap; earn(s, v, v); return v; }

    /* ---- shopping: every function gives false when it cannot be done ---- */
    /** The price of n more of machine i. */
    const price = (s, i, n) => cap(MACHINES[i].cost * GROW ** s.own[i] * (GROW ** n - 1) / (GROW - 1));
    /** How many of machine i the money buys. */
    const most = (s, i) => Math.min(5000 - s.own[i], Math.max(0, Math.floor(Math.log(s.money * (GROW - 1) / (MACHINES[i].cost * GROW ** s.own[i]) + 1) / Math.log(GROW) + 1e-9)));
    const pay = (s, cost) => { if (!(cost <= s.money)) return false; s.money -= cost; return true; };
    /** A machine is on the list from when the one before it is there. */
    const known = (s, i) => i < 2 || s.own[i] > 0 || s.own[i - 1] > 0;
    function buy(s, i, n) { if (!MACHINES[i] || !(n > 0) || s.own[i] + n > 5000 || !known(s, i) || !pay(s, price(s, i, n))) return false; s.own[i] += n; return true; }
    /** The next step of 'power' or 'cool'. */
    function climb(s, what) { if (!pay(s, step(what === 'power' ? POWER : COOL, s[what] + 1).cost)) return false; s[what]++; return true; }
    const ready = (s, u) => !s.ups.includes(u.id) && (u.run ? s.run >= u.run : s.own[NTH.indexOf(u.by || u.of)] >= u.own);
    const offers = (s) => UPS.filter((u) => ready(s, u));
    function upgrade(s, id) { const u = UPS.find((x) => x.id === id); if (!u || !ready(s, u) || !pay(s, u.cost)) return false; s.ups.push(id); return true; }

    /* ---- moving house ---- */
    /** What this cellar has to serve before a move. */
    const goal = (s) => MOVE_FROM * MOVE_GROW ** Math.min(s.moves, PLACES.length - 1);
    /** Experience that a move gives now: staying longer gives more, but slower and slower. */
    const gain = (s) => (s.run >= goal(s) ? Math.floor(XP_FIRST * (s.run / MOVE_FROM) ** XP_POW) : 0);
    function move(s) {
        const xp = gain(s);
        if (!xp) return false;
        const keep = s.ups.filter((id) => UPS.find((u) => u.id === id).keep);
        Object.assign(s, fresh(s.t), { all: s.all, xp: s.xp + xp, moves: s.moves + 1, ups: keep, seen: s.seen, end: s.end });
        return xp;
    }
    /** The last thing to do: in the bunker, with a data center. */
    const canEnd = (s) => !s.end && s.moves >= PLACES.length - 1 && s.own[NTH.indexOf('center')] > 0;
    function finish(s) { if (!canEnd(s) || !pay(s, END_COST)) return false; s.end = true; return true; }

    /* ---- the notes ---- */
    /** Time with the page open: from time to time a note appears, and it stays until somebody answers. */
    function watch(s, secs, rand) {
        if (s.note) return false;
        s.wait -= secs;
        if (s.wait > 0) return false;
        const free = NOTES.filter((n) => !s.seen.includes(n.id) && (!n.by || s.own[NTH.indexOf(n.by)] > 0));
        const n = free[Math.floor(rand() * free.length)];
        s.wait = NOTE_EVERY[0] + rand() * (NOTE_EVERY[1] - NOTE_EVERY[0]);
        s.note = n.id; s.seen = [...s.seen, n.id].slice(-6);
        return true;
    }
    /** Answers the note with 'a' or 'b': { say: 'a' | 'b' | 'a_win'…, money } */
    function answer(s, which, rand) {
        const n = NOTES.find((x) => x.id === s.note);
        if (!n || !n[which]) return null;
        let e = n[which], say = which;
        if (e.luck) { const ok = rand() < e.luck; say += ok ? '_win' : '_lose'; e = ok ? e.win : e.lose; }
        const secs = e.cash || 0, net = sums(s).net;
        const money = secs > 0 ? Math.max(10, secs * net) : -Math.min(s.money * 0.1, -secs * net);   // a loss never takes more than a tenth of the money
        if (money > 0) earn(s, money, 0); else s.money += money;
        if (e.k) s.boost = { k: e.k, left: e.secs };
        s.note = null;
        return { id: n.id, say, money };
    }

    const api = { MACHINES, MARKS, POWER, COOL, UPS, PLACES, NOTES, HOURS, XP_EACH, END_COST, fresh, clean, sums, advance, tap, price, most, known, buy, step, climb, offers, upgrade, gain, goal, move, canEnd, finish, watch, answer, place, marks, skill };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Cantina = api;
})(typeof window !== 'undefined' ? window : globalThis);
