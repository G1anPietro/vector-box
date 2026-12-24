// tools/build-cruciverba.js — fills the 5x5 grids of the mini crossword from tools/cruciverba/<lang>.txt (WORD|clue) and writes
// public/assets/cruciverba/<lang>.json: { source, clues: {WORD: clue}, grids: ["25 letters, # = black"] }. Not part of the site.
//   node tools/build-cruciverba.js        (same words, same seed = same grids)
// The day picks grid (day % how many), so changing the words changes the days: rebuild only to add a new cycle.
'use strict';
const fs = require('fs'), path = require('path');
const { makeRng } = require('../public/js/parola-logic.js');
const { words } = require('../public/js/cruciverba.js');

// open: how many letters may belong to one word only. Italian words end in a vowel, so a full last row is almost impossible: it needs some.
const LANGS = { it: { want: 150, open: 8, black: 6, uses: 5 }, en: { want: 150, open: 3, black: 7, uses: 6 } };
const REST = 12;   // a word does not come back for this many days

const NEAR = [...Array(25).keys()].map((c) => [c % 5 ? c - 1 : -1, c % 5 < 4 ? c + 1 : -1, c - 5, c + 5].filter((x) => x >= 0 && x < 25));

/** Black-square patterns: words of 3 to 5 letters, all connected, no letter outside a word, at most `open` letters in one word only, at most `black` black squares. */
function patterns(open, black) {
    const out = [], g = Array(25).fill('.');
    const ok = () => {
        const seen = Array(25).fill(0);
        for (const step of [1, 5]) for (let i = 0; i < 5; i++) {
            const line = [0, 1, 2, 3, 4].map((k) => (step === 1 ? i * 5 + k : k * 5 + i));
            for (let k = 0; k < 5;) {
                let n = 0; while (k + n < 5 && g[line[k + n]] === '.') n++;
                if (n === 2) return false;
                if (n > 2) for (let j = 0; j < n; j++) seen[line[k + j]]++;
                k += n + 1;
            }
        }
        const white = [...g.keys()].filter((c) => g[c] === '.');
        if (white.some((c) => !seen[c]) || white.filter((c) => seen[c] === 1).length > open) return false;
        const reach = new Set([white[0]]); for (const c of reach) NEAR[c].forEach((n) => { if (g[n] === '.') reach.add(n); });
        return reach.size === white.length;
    };
    const rec = (from, left) => { if (ok()) out.push(g.join('')); if (left) for (let c = from; c < 25; c++) { g[c] = '#'; rec(c + 1, left - 1); g[c] = '.'; } };
    rec(0, black);
    return out;
}

/** Fills a pattern, the slot with the fewest words left first; null if it takes too long. `order` = the words allowed, best first. */
function fill(pattern, order) {
    const g = [...pattern], slots = words(pattern).map((w) => w.cells), used = new Set();
    let steps = 0;
    const fits = (s) => {
        const lists = s.flatMap((c, i) => (g[c] === '.' ? [] : [order[s.length + ':' + i + g[c]] || []]));   // the words with that letter there
        const few = lists.reduce((a, b) => (b.length < a.length ? b : a), order[s.length]);
        return few.filter((w) => !used.has(w) && s.every((c, i) => g[c] === '.' || g[c] === w[i]));
    };
    const rec = (left) => {
        if (!left.length) return true;
        if (++steps > 400) return false;
        let best = null, list = null;
        for (const s of left) { const f = fits(s); if (!list || f.length < list.length) { best = s; list = f; } if (!f.length) return false; }
        for (const w of list) {
            const old = best.map((c) => g[c]);
            best.forEach((c, i) => { g[c] = w[i]; }); used.add(w);
            if (rec(left.filter((s) => s !== best))) return true;
            best.forEach((c, i) => { g[c] = old[i]; }); used.delete(w);
        }
        return false;
    };
    return rec(slots) ? g.join('') : null;
}

function build(lang) {
    const { want, open, black, uses } = LANGS[lang], rng = makeRng(2026);
    const bank = new Map(fs.readFileSync(path.join(__dirname, 'cruciverba', lang + '.txt'), 'utf8').split('\n')
        .filter((l) => l && !l.startsWith('#')).map((l) => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1).trim()]; }));
    const pats = patterns(open, black), count = new Map(), last = new Map(), grids = [];
    for (let tries = 0; grids.length < want && tries < 60000; tries++) {
        const p = pats[Math.floor(rng() * pats.length)], order = {};
        const free = [...bank.keys()].filter((w) => (count.get(w) || 0) < uses && grids.length - (last.get(w) ?? -99) > REST);
        free.map((w) => [(count.get(w) || 0) + rng(), w]).sort((a, b) => a[0] - b[0]).forEach(([, w]) => [w.length, ...[...w].map((ch, i) => w.length + ':' + i + ch)].forEach((k) => (order[k] ||= []).push(w)));
        const g = fill(p, order);
        if (!g) continue;
        words(g).forEach(({ word }) => { count.set(word, (count.get(word) || 0) + 1); last.set(word, grids.length); });
        grids.push(g);
    }
    const clues = Object.fromEntries([...count.keys()].sort().map((w) => [w, bank.get(w)]));
    const file = path.join(__dirname, '..', 'public', 'assets', 'cruciverba', lang + '.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ source: 'Words and clues written for this site (tools/cruciverba/' + lang + '.txt)', clues, grids }, null, 0) + '\n');
    console.log(lang, pats.length, 'patterns', grids.length, 'grids', count.size, 'words of', bank.size, 'mean letters', grids.reduce((n, g) => n + g.replace(/#/g, '').length, 0) / grids.length);
    return grids;
}
const show = process.argv.includes('--show');
for (const lang of Object.keys(LANGS)) { const g = build(lang); if (show) for (let i = 0; i < 12; i += 6) for (let r = 0; r < 5; r++) console.log(g.slice(i, i + 6).map((x) => x.slice(r * 5, r * 5 + 5)).join('  ')); }
