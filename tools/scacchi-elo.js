// tools/scacchi-elo.js — measures the Elo of the bots of the chess page: they play each other and Stockfish at a known strength. Not part of the site.
//   node tools/scacchi-elo.js [games per pair, default 40]      (about an hour of one core for 40; run it again after changing js/scacchiera/bot.js, then copy the numbers in js/scacchiera/motore.js)
// The numbers of Stockfish (UCI_Elo) are the fixed points: they are measured by its authors with long times, so ours are an estimate.
'use strict';
const path = require('path'), { spawn, fork } = require('child_process'), os = require('os');
const R = require('../public/js/scacchi-regole.js'), B = require('../public/js/scacchiera/bot.js');
const ENGINE = path.join(__dirname, '../public/js/stockfish/stockfish-19-lite-single.js');
const NAMES = Object.keys(B.BOTS), FIXED = { sf1320: 1320, sf1500: 1500, sf1700: 1700, sf1900: 1900 }, ALL = [...NAMES, ...Object.keys(FIXED)];

let engine = null, heard = '';
function stockfish(elo, fen) {
    if (!engine) { engine = spawn(process.execPath, [ENGINE]); engine.stdout.setEncoding('utf8'); }
    return new Promise((done) => {
        engine.stdout.removeAllListeners('data'); heard = '';
        engine.stdout.on('data', (d) => { heard += d; const m = /bestmove (\S+)/.exec(heard); if (m) done(m[1]); });
        engine.stdin.write(`setoption name UCI_LimitStrength value true\nsetoption name UCI_Elo value ${elo}\nposition fen ${fen} 0 1\ngo movetime 100\n`);
    });
}
/** 1 White won, 0 Black, 0.5 a draw. */
async function match(white, black) {
    const list = [];
    for (;;) {
        const g = R.replay(null, list), end = R.over(g);
        if (end) return end === 'mate' ? (g.pos.turn === 'w' ? 0 : 1) : 0.5;
        if (list.length >= 240) { const v = B.value(g.pos) * (g.pos.turn === 'w' ? 1 : -1); return v > 500 ? 1 : v < -500 ? 0 : 0.5; }
        const who = g.pos.turn === 'w' ? white : black, fen = R.toFen(g.pos);
        list.push(FIXED[who] ? await stockfish(FIXED[who], fen) : R.text(B.think(fen, who, list.at(-1))));
    }
}
/** The ratings that explain the results best, the fixed ones kept. */
function fit(results) {
    const elo = Object.fromEntries(ALL.map((n, i) => [n, FIXED[n] || 400 + i * 150]));
    for (let round = 0; round < 4000; round++) for (const n of NAMES) {
        let got = 0.5, want = 0;                                  // half a point against nobody: a bot that always loses has a number too
        for (const [a, b, s] of results) if (a === n || b === n) { got += a === n ? s : 1 - s; want += 1 / (1 + 10 ** ((elo[a === n ? b : a] - elo[n]) / 400)); }
        elo[n] += (got - want) * 4;
    }
    return elo;
}
if (process.send) process.on('message', async ([a, b]) => process.send([a, b, await match(a, b)]));
else {
    const each = +process.argv[2] || 40, todo = [], results = [];
    for (let i = 0; i < ALL.length; i++) for (let j = i + 1; j < Math.min(ALL.length, i + 4); j++) if (!(FIXED[ALL[i]] && FIXED[ALL[j]])) for (let k = 0; k < each; k++) todo.push(k % 2 ? [ALL[i], ALL[j]] : [ALL[j], ALL[i]]);
    const total = todo.length, score = {};
    for (let c = 0; c < Math.max(1, os.cpus().length - 2); c++) {
        const w = fork(__filename), next = () => (todo.length ? w.send(todo.pop()) : w.kill());
        w.on('message', ([a, b, s]) => {
            results.push([a, b, s]);
            const [x, y, v] = ALL.indexOf(a) < ALL.indexOf(b) ? [a, b, s] : [b, a, 1 - s], k = x + ' - ' + y;
            (score[k] = score[k] || [0, 0])[0] += v; score[k][1]++;
            if (results.length === total) { console.table(Object.fromEntries(Object.entries(score).map(([n, [p, m]]) => [n, `${p}/${m}`]))); console.log(fit(results)); }
            next();
        });
        next();
    }
}
