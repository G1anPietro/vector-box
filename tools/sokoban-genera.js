// tools/sokoban-genera.js — makes the levels of Sokoban (public/js/sokoban-livelli.js) and solves them.
//   node tools/sokoban-genera.js > public/js/sokoban-livelli.js      (some minutes; the same seed gives the same file)
// How: it draws random rooms, then starts from the SOLVED position and pulls the crates backwards through every position there is. The farthest
// ones are the starts, so each level can be solved and the number of pushes it needs is exact. It keeps the ones where you go from one crate to
// another, turn corners and take a crate off a goal again, and throws away the ones that look like a level already chosen.
// tests/sokoban.test.js solves every level again with solve(), a different search that goes forwards.
'use strict';
const S = require('../public/js/sokoban.js');

function makeRng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Moves (l r u d, capital = push) that solve a level, or null. Most crates nearest to their goals first. */
function solve(lv, max = 400000) {
    const dirs = Object.entries(lv.DIR), far = new Map([...lv.goals].map((c) => [c, 0]));
    for (const [c, n] of far) for (const [, d] of dirs) if (lv.floor.has(c + d) && !far.has(c + d)) far.set(c + d, n + 1);
    const reach = (me, crates) => { const from = new Map([[me, '']]); for (const [c, way] of from) for (const [k, d] of dirs) if (lv.floor.has(c + d) && !crates.includes(c + d) && !from.has(c + d)) from.set(c + d, way + k); return from; };
    const todo = [], seen = new Set();
    const add = (s) => { const n = s.crates.reduce((a, c) => a + far.get(c), 0); (todo[n] = todo[n] || []).push(s); };
    add({ crates: lv.crates, me: lv.me, way: '' });
    while (seen.size < max) {
        const s = (todo.find((b) => b && b.length) || []).pop();
        if (!s) return null;
        if (s.crates.every((c) => lv.goals.has(c))) return s.way;
        const from = reach(s.me, s.crates), key = [...s.crates].sort((a, b) => a - b).join() + ':' + Math.min(...from.keys());
        if (seen.has(key)) continue;
        seen.add(key);
        s.crates.forEach((c, i) => dirs.forEach(([k, d]) => {
            if (!from.has(c - d) || !lv.floor.has(c + d) || s.crates.includes(c + d) || lv.dead.has(c + d)) return;
            add({ crates: s.crates.map((x, j) => (j === i ? c + d : x)), me: c, way: s.way + from.get(c - d) + k.toUpperCase() });
        }));
    }
    return null;
}

/** Every position that can be pulled out of the solved one: the deepest ones with their pushes. floor: list of cells, w: width of the board. */
function farthest(floor, w, goals, max) {
    const id = new Map(floor.map((c, i) => [c, i])), n = floor.length, k = goals.length;
    const nb = floor.map((c) => [-1, 1, -w, w].map((d) => (id.has(c + d) ? id.get(c + d) : -1)));
    const busy = new Uint8Array(n), mark = new Uint8Array(n), stack = new Int32Array(n);
    const flood = (from) => {   // marks what the player reaches, returns the lowest cell
        mark.fill(0); mark[from] = 1; stack[0] = from;
        let top = 1, low = from;
        while (top) { const c = stack[--top]; if (c < low) low = c; for (const x of nb[c]) if (x >= 0 && !busy[x] && !mark[x]) { mark[x] = 1; stack[top++] = x; } }
        return low;
    };
    const list = [], seen = new Set();
    const add = (boxes, player, from, push) => {
        busy.fill(0); boxes.forEach((b) => { busy[b] = 1; });
        const low = flood(player), key = boxes.reduce((a, b) => a * n + b, low);
        if (!seen.has(key)) { seen.add(key); list.push({ boxes, low, from, push, n: from ? from.n + 1 : 0 }); }
    };
    const solved = goals.map((c) => id.get(c)).sort((a, b) => a - b);
    for (let c = 0; c < n; c++) if (!solved.includes(c)) add(solved, c, null, null);
    for (let i = 0; i < list.length; i++) {
        if (list.length > max) return null;
        const s = list[i];
        busy.fill(0); s.boxes.forEach((b) => { busy[b] = 1; }); flood(s.low);
        const here = mark.slice(), full = busy.slice();
        for (let j = 0; j < k; j++) for (let d = 0; d < 4; d++) {
            const b = s.boxes[j], p = nb[b][d], q = p < 0 ? -1 : nb[p][d];
            if (q < 0 || !here[p] || full[q]) continue;
            add(s.boxes.map((x) => (x === b ? p : x)).sort((x, y) => x - y), q, s, [p, b]);
        }
    }
    const deep = list[list.length - 1].n;
    return { size: list.length, deep, ends: list.filter((s) => s.n >= deep * 0.85).slice(-400) };
}

/** What a solution is like: pushes, how often you change crate, corners, crates taken off a goal again, crates that hardly move. */
function measure(s, goals) {
    let changes = 0, corners = 0, off = 0, pushes = 0, at = -1, dir = 0;
    const moved = new Map();   // where a crate is now -> how many pushes it got
    s.boxes.forEach((b) => moved.set(b, 0));
    for (let x = s; x.push; x = x.from) {
        const [a, b] = x.push;
        if (a !== at) changes++; else if (b - a !== dir) corners++;
        if (goals.has(a) && !goals.has(b)) off++;
        moved.set(b, moved.get(a) + 1); moved.delete(a);
        at = b; dir = b - a; pushes++;
    }
    return { pushes, changes, corners, off, lazy: Math.min(...moved.values()) };
}

/** Rooms and corridors on a w x h board (walls all around); every third one is symmetrical. Returns the floor cells, or null when it is not a good shape. */
function rooms(rng, w, h, want) {
    const floor = new Set(), r = (a, b) => a + Math.floor(rng() * (b - a + 1)), mirror = rng() < 0.35;
    const dig = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x > 0 && y > 0 && x < w - 1 && y < h - 1) { floor.add(y * w + x); if (mirror) floor.add(y * w + w - 1 - x); } };
    let x = r(1, w - 3), y = r(1, h - 3);
    for (let i = 0; i < 12 && floor.size < want; i++) {
        const a = r(0, 2), b = a === 2 ? r(0, 1) : r(0, 2);
        dig(x, y, x + a, y + b);
        const c = [...floor][r(0, floor.size - 1)];   // the next room starts from a cell that is already open
        x = (c % w) - r(0, 1); y = Math.floor(c / w) - r(0, 2);
    }
    if (floor.size < want - 2 || floor.size > want + 3) return null;
    const cells = [...floor], seen = new Set([cells[0]]);
    for (const c of seen) for (const d of [-1, 1, -w, w]) if (floor.has(c + d)) seen.add(c + d);
    if (seen.size !== floor.size) return null;
    const hall = (a, b) => cells.some((c) => { for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) if (!floor.has(c + i + j * w)) return false; return true; });
    return hall(4, 3) || hall(3, 4) ? null : floor;
}

/** Goals in a group (a row, a block, a corner) or apart. */
function targets(rng, floor, w, k) {
    const cells = [...floor], out = new Set([cells[Math.floor(rng() * cells.length)]]), group = rng() < 0.65;
    for (let t = 0; out.size < k && t < 200; t++) {
        const c = cells[Math.floor(rng() * cells.length)];
        if (!group || [-1, 1, -w, w].some((d) => out.has(c + d))) out.add(c);
    }
    return out.size === k ? [...out] : null;
}

function write(floor, w, goals, boxes, me) {
    const cells = [...floor], ys = cells.map((c) => Math.floor(c / w)), xs = cells.map((c) => c % w), rows = [];
    for (let y = Math.min(...ys) - 1; y <= Math.max(...ys) + 1; y++) {
        let row = '';
        for (let x = Math.min(...xs) - 1; x <= Math.max(...xs) + 1; x++) {
            const c = y * w + x, near = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some((d) => floor.has(c + d));
            row += floor.has(c) ? (boxes.has(c) ? (goals.has(c) ? '*' : '$') : c === me ? (goals.has(c) ? '+' : '@') : goals.has(c) ? '.' : ' ') : near ? '#' : ' ';
        }
        rows.push(row.trimEnd());
    }
    return rows.join('|');
}

/** The same shape however it is turned: share of cells in common of the two floors, best of the eight ways. */
function alike(a, b) {
    const grid = (t) => t.split('|').map((r) => [...r].map((c) => c !== '#' && c !== ' ' ? 2 : c === ' ' ? 1 : 0));
    const turn = (g) => g[0].map((_, x) => g.map((r) => r[x] || 0).reverse()), flip = (g) => g.map((r) => [...r].reverse());
    const square = (t) => { const g = grid(t), w = Math.max(...g.map((r) => r.length)); return g.map((r) => [...r, ...Array(w - r.length).fill(0)]); };
    const A = square(a);
    let B = square(b), most = 0;
    for (let i = 0; i < 8; i++) {
        let same = 0, all = 0;
        for (let y = 0; y < Math.max(A.length, B.length); y++) for (let x = 0; x < Math.max(A[0].length, B[0].length); x++) {
            const p = (A[y] || [])[x] || 0, q = (B[y] || [])[x] || 0;
            if (p || q) all++;
            if (p && q) same++;
        }
        most = Math.max(most, same / all);
        B = i === 3 ? flip(B) : turn(B);
    }
    return most;
}

//            levels crates floor   pushes  tries: rooms to look at
const STEPS = [[4, 1, [9, 14], [4, 14], 400], [6, 2, [11, 18], [8, 30], 4000], [10, 3, [14, 21], [14, 50], 15000], [10, 3, [20, 26], [24, 80], 15000], [10, 4, [19, 26], [26, 110], 15000], [10, 5, [22, 28], [32, 160], 6000]];
const interest = (m) => 3 * m.changes + 5 * m.off + m.corners + 0.3 * m.pushes;

function generate(seed, log = () => {}) {
    const rng = makeRng(seed), chosen = [];
    for (const [count, k, size, pushes, tries] of STEPS) {
        const pool = [];
        for (let t = 0; t < tries;) {
            const w = 7 + Math.floor(rng() * 3), h = 7 + Math.floor(rng() * 3), floor = rooms(rng, w, h, size[0] + Math.floor(rng() * (size[1] - size[0] + 1)));
            const goals = floor && targets(rng, floor, w, k);
            if (!goals) continue;
            t++;
            const cells = [...floor].sort((a, b) => a - b), G = new Set(goals), ids = new Set(goals.map((c) => cells.indexOf(c)));
            const f = farthest(cells, w, goals, 250000);
            if (!f || f.deep < pushes[0]) continue;
            let best = null;
            for (const s of f.ends) {
                const m = measure(s, ids);
                if (m.pushes > pushes[1] || !m.lazy || s.boxes.filter((b) => ids.has(b)).length > k / 3 || m.pushes > 5 * m.changes + 6) continue;
                if (!best || interest(m) > best.score) best = { score: interest(m), s, m };
            }
            if (!best) continue;
            const text = write(floor, w, G, new Set(best.s.boxes.map((b) => cells[b])), cells[best.s.low]);
            pool.push({ text, ...best.m, score: best.score, size: f.size });
        }
        pool.sort((a, b) => b.score - a.score);
        const mine = [];
        for (const c of pool) if (mine.length < count && ![...chosen, ...mine].some((x) => alike(x.text, c.text) > 0.8)) mine.push(c);
        log(`${k} crates: ${pool.length} good of ${tries}, kept ${mine.length}`);
        chosen.push(...mine);
    }
    // harder and harder: what you have to think about, and how many positions there are to get lost in
    return chosen.sort((a, b) => a.score + 6 * Math.log2(a.size) - b.score - 6 * Math.log2(b.size));
}

module.exports = { solve, generate, alike, parse: S.parse };

if (require.main === module) {
    const levels = generate(20261224, (s) => console.error(s));
    levels.forEach((l, i) => console.error(i + 1, 'pushes', l.pushes, 'changes', l.changes, 'off', l.off, 'score', l.score.toFixed(0), 'positions', l.size));
    process.stdout.write('// js/sokoban-livelli.js — the levels of Sokoban, from the easiest to the hardest. Original: made by tools/sokoban-genera.js (do not edit by hand).\n'
        + '(function (root) {\n    const levels = [\n' + levels.map((l) => `        '${l.text}',\n`).join('') + '    ];\n'
        + "    if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.SokobanLevels = levels;\n})(typeof window !== 'undefined' ? window : globalThis);\n");
}
