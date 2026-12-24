// tools/build-scacchi.js — picks the chess puzzles of public/assets/scacchi/problemi.json from the open database of Lichess. Not part of the site.
//   curl -r 0-15999999 -o p.zst https://database.lichess.org/lichess_db_puzzle.csv.zst; zstd -dc p.zst > p.csv    (the first part is enough; in an empty folder)
//   node tools/build-scacchi.js p.csv
// The file comes from outside: a row is used only if every field has the right shape and every move is legal by js/scacchi-regole.js.
'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline');
const R = require('../public/js/scacchi-regole.js');
const { makeRng } = require('../public/js/parola-logic.js');

const PER_LEVEL = 500;
// rating and number of moves of the player (a row lists the moves of both, the first is the opponent's)
const LEVELS = { easy: { rating: [700, 1200], mine: [1, 2] }, medium: { rating: [1350, 1700], mine: [2, 3] }, hard: { rating: [1850, 2300], mine: [2, 5] } };

/** [fen, moves, rating, id] or null. */
function check(line) {
    const f = line.split(',');
    if (f.length < 8) return null;
    const [id, fen, text, ...num] = f, [rating, deviation, popularity, plays] = num.slice(0, 4).map((x) => (/^-?\d{1,9}$/.test(x) ? +x : NaN));
    if (!/^[A-Za-z0-9]{5}$/.test(id) || fen.length > 100 || !/^[a-h][1-8][a-h][1-8][qrbn]?( [a-h][1-8][a-h][1-8][qrbn]?)+$/.test(text)) return null;
    if (!(deviation <= 85 && popularity >= 94 && plays >= 1000)) return null;
    const moves = text.split(' ');
    if (moves.length % 2) return null;
    const level = Object.keys(LEVELS).find((l) => rating >= LEVELS[l].rating[0] && rating <= LEVELS[l].rating[1] && moves.length / 2 >= LEVELS[l].mine[0] && moves.length / 2 <= LEVELS[l].mine[1]);
    let p = level && R.fromFen(fen);
    if (!p) return null;
    for (const m of moves) { const legal = R.parse(p, m); if (!legal) return null; p = R.play(p, legal); }
    return { level, row: [fen.split(' ').slice(0, 4).join(' '), text, rating, id] };
}

async function main(file) {
    const found = { easy: [], medium: [], hard: [] }, seen = new Set();
    let n = 0;
    for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
        n++;
        const c = check(line);
        if (c && !seen.has(c.row[0])) { seen.add(c.row[0]); found[c.level].push(c.row); }
    }
    const rng = makeRng(2026), out = { source: 'Lichess puzzle database, CC0 1.0, https://database.lichess.org/#puzzles', fields: 'fen, moves (the first is the opponent\'s), rating, id' };
    for (const [level, list] of Object.entries(found)) {
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        out[level] = list.slice(0, PER_LEVEL);
        console.log(level, out[level].length, 'of', list.length);
    }
    const to = path.join(__dirname, '..', 'public', 'assets', 'scacchi', 'problemi.json');
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, JSON.stringify(out).replace(/\],\[/g, '],\n[') + '\n');
    console.log(n, 'rows read');
}
main(process.argv[2]);
