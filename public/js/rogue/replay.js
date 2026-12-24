// js/rogue/replay.js — a run of the Daily challenge as a seed and a string of moves, and the way back: the same rules played again give the same run.
// The page records the moves, the server plays them again with THIS file (lib/dungeon-verify.js) and believes only what comes out; the replay viewer uses it too. No DOM.
// Everybody starts equal: the hero comes from the seed and the profile is a blank one (no upgrades from the Archive).
// The moves, one to four characters each:
//   1-9 a step in the direction of the numeric keypad (5 = wait) · z sleep · s search · d stairs · f skill of the class · l leave the shop/bench · r rest
//   u<i> use · o<i> drop · b<i> buy · y<i> recycle · q<0-2> take off · t<i><x><y> throw · k2<i><i> / k3<i><i><i> combine · i<nn> learn a skill
// A number is one character (0-9a-zA-D = 0..39). Only what matches the grammar becomes an action: nothing that comes from outside is ever run.
//
// RULES: the version of the rules, saved with every run. When a change makes the same moves end differently (rules, monsters, items, maps...), raise it by one:
// the older runs stay in the leaderboard and are shown as no longer replayable. tests/dungeon-sfida.test.js fails when a file of the rules changes, as a reminder.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./rng.js'));
    else (root.Rogue = root.Rogue || {}).replay = factory(root.Rogue.rng);
})(typeof self !== 'undefined' ? self : this, function (RNG) {
    'use strict';
    const RULES = 1, MAX_MOVES = 60000;
    const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCD', SLOTS = ['weapon', 'armor', 'plugin'];
    const PLAIN = { sleep: 'z', search: 's', descend: 'd', active: 'f', leave: 'l', rest: 'r', wait: '5' }, WITH_ITEM = { use: 'u', drop: 'o', buy: 'b', recycle: 'y' };
    const flip = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
    const PLAIN_OF = flip(PLAIN), ITEM_OF = flip(WITH_ITEM);
    // bag index 0-23, column 0-39, row 0-27
    const TOKEN = /[1-9zsdflr]|[uoby][0-9a-n]|q[0-2]|t[0-9a-n][0-9a-zA-D][0-9a-r]|k2[0-9a-n]{2}|k3[0-9a-n]{3}|i[0-9a-zA-D]{2}/y;
    const num = (c) => DIGITS.indexOf(c);

    /** An action of Rogue.game.act as text. */
    function encode(G, a) {
        if (a.t === 'move') return String(5 + a.dx - 3 * a.dy);
        if (PLAIN[a.t]) return PLAIN[a.t];
        if (WITH_ITEM[a.t]) return WITH_ITEM[a.t] + DIGITS[a.i];
        if (a.t === 'unequip') return 'q' + SLOTS.indexOf(a.slot);
        if (a.t === 'throw') return 't' + DIGITS[a.i] + DIGITS[a.x] + DIGITS[a.y];
        if (a.t === 'craft') return 'k' + a.i.length + a.i.map((i) => DIGITS[i]).join('');
        const n = Object.keys(G.SKILL).indexOf(a.id);                         // 'skill'
        return 'i' + DIGITS[Math.floor(n / 40)] + DIGITS[n % 40];
    }
    /** The text as a list of actions, or null when any part of it is not a move. */
    function decode(G, text) {
        if (typeof text !== 'string') return null;
        const out = [], skills = Object.keys(G.SKILL);
        TOKEN.lastIndex = 0;
        while (TOKEN.lastIndex < text.length) {
            const m = TOKEN.exec(text);
            if (!m || out.length >= MAX_MOVES) return null;
            const c = m[0], k = c[0], n = Number(k);
            if (PLAIN_OF[k]) out.push({ t: PLAIN_OF[k] });
            else if (n) out.push({ t: 'move', dx: (n - 1) % 3 - 1, dy: 1 - Math.floor((n - 1) / 3) });
            else if (ITEM_OF[k]) out.push({ t: ITEM_OF[k], i: num(c[1]) });
            else if (k === 'q') out.push({ t: 'unequip', slot: SLOTS[num(c[1])] });
            else if (k === 't') out.push({ t: 'throw', i: num(c[1]), x: num(c[2]), y: num(c[3]) });
            else if (k === 'k') out.push({ t: 'craft', i: [...c.slice(2)].map(num) });
            else {
                const id = skills[num(c[1]) * 40 + num(c[2])];
                if (!id) return null;
                out.push({ t: 'skill', id });
            }
        }
        return out;
    }

    /** The run everybody plays with this seed. */
    function start(G, seed, day) {
        const meta = Object.assign(G.newMeta(), { ng: 9, best: 99, bosses: 99, wins: 99, runs: 99 }), heroes = Object.keys(G.CLASS);   // every class open, nothing bought
        return G.newGame(seed, heroes[RNG.mix(seed, 99) % heroes.length], meta, { daily: day || '' });
    }
    function giveUp(s) { s.status = 'dead'; s.cause = { k: 'cause_quit' }; }
    /** What the leaderboard compares. */
    const result = (s) => ({ won: s.status === 'won' ? 1 : 0, depth: s.depth, kills: s.kills, turns: s.turn, bosses: s.bosses, lvl: s.p.lvl });
    /** Plays { seed, moves, quit } again: { s } = the final state, or { why }: the moves are not moves, go on after the end, or stop before it. */
    function run(G, o) {
        const list = decode(G, o.moves);
        if (!list) return { why: 'moves' };
        const s = start(G, o.seed);
        for (const a of list) { if (s.status !== 'play') return { why: 'after_end' }; G.act(s, a); }
        if (s.status !== 'play') return o.quit ? { why: 'after_end' } : { s };
        if (!o.quit) return { why: 'unfinished' };
        giveUp(s);
        return { s };
    }
    /** The server's answer about a run it was sent. */
    function verify(G, o) {
        if (o.rules !== RULES) return { status: 'old' };
        const r = run(G, o);
        return r.why ? { status: 'bad', why: r.why } : Object.assign({ status: 'ok' }, result(r.s));
    }
    /** A "bot" for Rogue.watch that plays the recorded moves. */
    function player(G, moves, quit) {
        const list = decode(G, moves) || [];
        let n = 0;
        return { total: list.length, decide(s) { if (n < list.length) return list[n++]; if (quit && s.status === 'play') giveUp(s); return null; } };
    }
    return { RULES, MAX_MOVES, encode, decode, start, giveUp, result, run, verify, player };
});
