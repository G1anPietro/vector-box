// js/scacchiera/motore.js — who answers on the chess page: the list of the bots, their Web Worker (bot.js) and Stockfish, a Web Worker too
// (js/stockfish/, GPLv3, 1.8 MB, downloaded at the first use). Nothing here runs on the server.
(function (root) {
    'use strict';
    // the Elo of our bots comes from tools/scacchi-elo.js; the face is an emoji
    const BOTS = [
        { id: 'pulcino', en: 'Chick', it: 'Pulcino', face: '🐣', colour: '#e8b923', elo: 150, about: ['Moves whatever it finds. It has just learned how the horse goes.', 'Muove quello che trova. Ha appena imparato come va il cavallo.'] },
        { id: 'specchio', en: 'Mirror', it: 'Specchio', face: '🪞', colour: '#7f9fb8', elo: 280, about: ['Copies your moves as long as it can. Find the move that hurts whoever copies it.', 'Copia le tue mosse finché può. Trova quella che fa male a chi la copia.'] },
        { id: 'maiale', en: 'Piglet', it: 'Maialino', face: '🐷', colour: '#d9788f', elo: 310, about: ['Eats the biggest piece it can reach, always. Leave it something to eat, and set a trap.', 'Mangia sempre il pezzo più grosso che trova. Lasciagli un’esca e preparagli una trappola.'] },
        { id: 'nonna', en: 'Granny Pina', it: 'Nonna Pina', face: '👵', colour: '#a07fc0', elo: 500, about: ['Plays properly, then goes to look at the sauce: sooner or later she leaves you a piece.', 'Gioca per bene, poi va a guardare il ragù: prima o poi ti lascia un pezzo.'] },
        { id: 'cinghiale', en: 'Wild boar', it: 'Cinghiale', face: '🐗', colour: '#8a5a3c', elo: 840, about: ['Always forward: checks, captures, threats. Defend well and it runs out of pieces.', 'Sempre avanti: scacchi, prese, minacce. Difenditi bene e resta senza pezzi.'] },
        { id: 'tartaruga', en: 'Tortoise', it: 'Tartaruga', face: '🐢', colour: '#4f8a55', elo: 1190, about: ['Stays at home, avoids exchanges and waits for your mistake.', 'Sta in casa, evita gli scambi e aspetta il tuo errore.'] },
        { id: 'professore', en: 'Professor', it: 'Professore', face: '🎓', colour: '#3f6fb0', elo: 1580, about: ['Counts three moves ahead and does not give pieces away.', 'Conta tre mosse avanti e non regala pezzi.'] },
        { id: 'stockfish', en: 'Stockfish', it: 'Stockfish', face: '🐟', colour: '#2f8f8a', elo: 0, about: ['The strongest chess program in the world, on your device. Choose how strong; at its best nobody beats it.', 'Il programma di scacchi più forte del mondo, sul tuo dispositivo. Scegli tu la forza; al massimo non lo batte nessuno.'] },
    ];
    const LEVELS = [1320, 1500, 1700, 1900, 2100, 2300, 2600, 2900, 3200];   // of Stockfish; the last one is without a limit
    const here = document.currentScript.src, FISH = new URL('../stockfish/stockfish-19-lite-single', here).href, FISH_V = '?v=1000190002';   // new files: a new number
    // the addresses of the page have the version of each file (tools/stamp-assets.php)
    const inPage = (f) => { const e = document.querySelector(`[src*="${f}"], [href*="${f}"]`); return e.src || e.href; };

    // ------------------------------ our bots ------------------------------
    let own = null, asked = 0;
    const waiting = new Map();
    function bot(fen, id, last) {
        if (!own) {
            // a blob worker belongs to the service worker of the page: its files are there without internet too
            own = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(inPage('js/scacchi-regole.js'))}, ${JSON.stringify(inPage('scacchiera/bot.js'))});`], { type: 'text/javascript' })));
            own.onmessage = (e) => { waiting.get(e.data.id).ok(e.data.move); waiting.delete(e.data.id); };
            own.onerror = () => { for (const w of waiting.values()) w.no(new Error('bot')); waiting.clear(); own = null; };
        }
        return new Promise((ok, no) => { waiting.set(++asked, { ok, no }); own.postMessage({ id: asked, fen, bot: id, last }); });
    }

    // ------------------------------ Stockfish ------------------------------
    let fish = null, ready = null, job = null, queue = Promise.resolve();
    function wake() {
        if (ready) return ready;
        ready = new Promise((ok, no) => {
            const fail = () => { fish = ready = null; if (job) { job.no(new Error('stockfish')); job = null; } no(new Error('stockfish')); };
            // the page asks for the .wasm, so its service worker keeps it for when there is no internet; not a blob worker: the CSP of the page forbids WebAssembly there
            fetch(FISH + '.wasm' + FISH_V).then((res) => (res.ok ? res.blob() : Promise.reject(new Error('wasm')))).then((wasm) => {
                fish = new Worker(FISH + '.js' + FISH_V + '#' + encodeURIComponent(URL.createObjectURL(wasm)));
                fish.onerror = fail;
                fish.onmessage = (e) => {
                    const t = String(e.data);
                    if (t.startsWith('uciok')) { ok(); return; }
                    if (!job) return;
                    const s = / multipv (\d+) .*?score (cp|mate) (-?\d+)(?! \w*bound).* pv (.+)$/.exec(t);
                    if (s) {
                        const n = +s[3] * job.side;
                        job.lines[s[1] - 1] = { score: s[2] === 'cp' ? { cp: n } : { mate: n === 0 ? -job.side : n }, pv: s[4].trim().split(' '), depth: +(/ depth (\d+)/.exec(t) || [0, 0])[1] };
                        if (job.onLines) job.onLines(job.lines.filter(Boolean));
                    }
                    const b = /^bestmove (\S+)/.exec(t);
                    if (b) { const j = job; job = null; j.ok({ best: b[1] === '(none)' ? null : b[1], lines: j.lines.filter(Boolean) }); }
                };
                fish.postMessage('uci');
            }).catch(fail);
        });
        return ready;
    }
    /** Asks Stockfish about a position (fen or null, then the moves): { best, lines: [{ score (seen by White), pv, depth }] }.
     *  o: { elo (a limit), time (ms), depth, lines: how many, onLines, drop: () => true when nobody waits for the answer any more }. One question at a time. */
    function stockfish(fen, moves, o) {
        const go = async () => {
            if (o.drop && o.drop()) return null;
            await wake();
            if (o.drop && o.drop()) return null;
            const black = ((fen || ' w').split(' ')[1] === 'b') !== (moves.length % 2 === 1), limit = o.elo && o.elo < 3190;
            return new Promise((ok, no) => {
                job = { ok, no, lines: [], side: black ? -1 : 1, onLines: o.onLines };
                for (const line of [`setoption name MultiPV value ${o.lines || 1}`, `setoption name UCI_LimitStrength value ${!!limit}`, ...(limit ? [`setoption name UCI_Elo value ${o.elo}`] : []),
                    `position ${fen ? 'fen ' + fen + ' 0 1' : 'startpos'}${moves.length ? ' moves ' + moves.join(' ') : ''}`, 'go' + (o.depth ? ' depth ' + o.depth : '') + (o.time ? ' movetime ' + o.time : '')]) fish.postMessage(line);
            });
        };
        if (job && job.onLines) fish.postMessage('stop');          // a running analysis gives way at once
        const answer = queue.then(go);
        queue = answer.catch(() => {});
        return answer;
    }
    const stop = () => { if (job) fish.postMessage('stop'); };

    root.ScacchieraMotore = { BOTS, LEVELS, bot, stockfish, stop };
})(window);
