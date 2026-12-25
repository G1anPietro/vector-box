// js/scacchiera/problemi.js — the tab "Problems" of the chess page: problems chosen by your Elo, and the three minutes sprint. The problems are the ones
// of assets/scacchi/problemi.json (js/scacchi.js has the three of the day): [fen, moves, rating, id], the first move is the opponent's.
(function (root) {
    'use strict';
    const SC = root.SC, { h, T, button, choice, R } = SC;
    const RUSH_MS = 180000, RUSH_MISS = 3;
    let all = null, failed = false, mode = 'rated', p = null, rush = null, timer = null, tick = null;
    const seen = [];
    // p: { row, line, step, pos, me, last, bad, hint, busy, lost: already counted as a mistake, over, change }

    async function load() {
        failed = false;
        try { const j = await (await fetch('../assets/scacchi/problemi.json')).json(); all = [...j.easy, ...j.medium, ...j.hard].sort((a, b) => a[2] - b[2]); } catch (e) { failed = true; }
        if (all && SC.now === 'puzzle' && !p) next(); else SC.draw();
    }
    /** One of the 40 problems closest to a rating, not one of the last seen. */
    function choose(rating) {
        let i = all.findIndex((x) => x[2] >= rating); if (i < 0) i = all.length;
        const from = Math.max(0, Math.min(all.length - 40, i - 20)), near = all.slice(from, from + 40).filter((x) => !seen.includes(x[3])), row = near[Math.floor(Math.random() * near.length)] || all[from];
        seen.push(row[3]); if (seen.length > 30) seen.shift();
        return row;
    }
    function next() {
        clearTimeout(timer);
        const row = choose(rush ? 700 + rush.n * 45 : SC.me.store.puz.r), pos = R.fromFen(row[0]);
        p = { row, line: row[1].split(' '), step: 0, pos, me: pos.turn === 'w' ? 'b' : 'w', last: [], hint: 0, busy: true, lost: false, over: false, change: null };
        SC.say(null);
        later(() => { advance(); p.busy = false; go(); SC.draw(); }, rush ? 350 : 700);
        SC.draw();
    }
    const go = () => SC.say(() => (p.me === 'w' ? T('White to move: find the best move.', 'Muove il Bianco: trova la mossa migliore.') : T('Black to move: find the best move.', 'Muove il Nero: trova la mossa migliore.')));
    function later(f, ms) { clearTimeout(timer); const here = p; timer = setTimeout(() => { if (here === p) f(); }, ms); }
    function advance() { const m = R.parse(p.pos, p.line[p.step]); p.pos = R.play(p.pos, m); p.last = [m.from, m.to]; p.step++; p.hint = 0; p.bad = null; VBFx.play('click'); }

    /** The first mistake, or help asked for, takes the points: one result for each problem. */
    function lose() { if (p.lost || rush) return; p.lost = true; p.change = SC.me.puzzleResult(p.row[2], false); }
    function solved() {
        p.over = true;
        if (rush) { rush.n++; VBFx.play('good'); next(); return; }
        if (!p.lost) p.change = SC.me.puzzleResult(p.row[2], true);
        VBFx.play(p.lost ? 'line' : 'win');
        SC.say(() => (p.lost ? T('Solved, but not at the first try.', 'Risolto, ma non al primo colpo.') : T('Solved!', 'Risolto!')));
        SC.draw();
    }
    function move(m) {
        const want = R.parse(p.pos, p.line[p.step]), same = m.from === want.from && m.to === want.to && m.promo === want.promo, mate = !same && R.isMate(R.play(p.pos, m));
        if (!same && !mate) {
            VBFx.play('bad'); lose(); p.bad = [m.from, m.to];
            if (rush && ++rush.miss >= RUSH_MISS) { stopRush(); return; }
            if (rush) { next(); return; }
            SC.say(() => T('Not this one: try again.', 'Non è questa: riprova.')); SC.draw();
            return;
        }
        if (mate) { p.pos = R.play(p.pos, m); p.last = [m.from, m.to]; p.step = p.line.length; } else advance();
        if (p.step >= p.line.length) { solved(); return; }
        p.busy = true; SC.say(() => T('Right!', 'Giusto!')); SC.draw();
        later(() => { advance(); p.busy = false; go(); SC.draw(); }, rush ? 250 : 450);
    }
    function solution() {
        lose(); p.busy = true;
        const one = () => { advance(); if (p.step < p.line.length) later(one, 900); else { p.busy = false; p.over = true; SC.say(() => T('This was the solution.', 'Questa era la soluzione.')); } SC.draw(); };
        one();
    }

    function startRush() {
        rush = { n: 0, miss: 0, end: Date.now() + RUSH_MS };
        clearInterval(tick);
        tick = setInterval(() => { if (Date.now() >= rush.end) stopRush(); else { const e = SC.$('cs-left'); if (e) e.textContent = SC.C.clock(rush.end - Date.now()); } }, 200);
        next();
    }
    let done = null;   // the last sprint: { n, best }
    function stopRush() {
        clearInterval(tick); clearTimeout(timer);
        done = { n: rush.n, best: SC.me.rushResult(rush.n) }; rush = null; p = null;
        VBFx.play(done.best ? 'win' : 'line'); SC.say(null); SC.draw();
    }
    const today = () => { try { const s = JSON.parse(localStorage.getItem('vb_scacchi')) || {}; return s.day === Giorno.today() ? ['easy', 'medium', 'hard'].filter((l) => s[l]).length : 0; } catch (e) { return 0; } };

    SC.tabs.puzzle = {
        enter() { if (!all) load(); else if (!p && mode === 'rated') next(); },
        leave() { if (rush) stopRush(); if (p && !p.over && p.busy && p.step === 0) p = null; },
        view() {
            if (!p) return { pos: SC.line(null).pos(), side: '', away: mode === 'rush' };
            const want = p.hint && !p.over ? R.parse(p.pos, p.line[p.step]) : null;
            return { pos: p.pos, side: p.over || p.busy ? '' : p.me, flip: p.me === 'b', last: p.last, bad: p.bad, hint: want ? [want.from, ...(p.hint > 1 ? [want.to] : [])] : [] };
        },
        panel() {
            const s = SC.me.store.puz, n = today();
            const top = choice(T('Kind', 'Tipo'), [['rated', T('By your Elo', 'Per il tuo Elo')], ['rush', T('Sprint, 3 minutes', 'Sprint, 3 minuti')]], mode, (m) => { if (m === mode) return; if (rush) stopRush(); mode = m; done = null; p = null; clearTimeout(timer); SC.say(null); if (all && mode === 'rated') next(); else SC.draw(); });
            const daily = h('a', { class: 'cs-daily', href: 'scacchi.html' }, h('b', null, T('The three problems of today', 'I tre problemi di oggi')), h('small', null, n === 3 ? T('all done', 'tutti fatti') : T(`${n} of 3 done, the same for everybody`, `${n} su 3 fatti, uguali per tutti`)));
            if (failed) return [top, h('div', { class: 'cs-result lost' }, h('b', null, T('The problems do not load: check the connection.', 'I problemi non si caricano: controlla la connessione.')), button(T('Try again', 'Riprova'), load)), daily];
            if (mode === 'rush' && !rush) return [top, done ? h('div', { class: 'cs-result won' }, h('b', null, T(`Solved: ${done.n}`, `Risolti: ${done.n}`)), h('span', null, done.best ? T('New record!', 'Nuovo record!') : T(`Record: ${s.rush}`, `Record: ${s.rush}`))) : null,
                h('p', null, T('As many as you can in three minutes. They get harder and harder; at the third mistake it is over.', 'Quanti ne risolvi in tre minuti? Diventano sempre più difficili; al terzo errore è finita.')),
                h('div', { class: 'cs-acts' }, button(done ? T('Again', 'Ancora') : T('Start', 'Via'), startRush, 'cs-main', { disabled: !all, id: 'cs-rush' })), daily];
            if (!p) return [top, h('p', { class: 'cs-note' }, T('Loading…', 'Carico…')), daily];
            if (rush) return [top, h('div', { class: 'cs-score' }, h('span', null, T('Time', 'Tempo'), h('b', { id: 'cs-left' }, SC.C.clock(rush.end - Date.now()))), h('span', null, T('Solved', 'Risolti'), h('b', null, rush.n)), h('span', null, T('Mistakes', 'Errori'), h('b', null, rush.miss + '/' + RUSH_MISS))),
                h('div', { class: 'cs-acts' }, button(T('Stop', 'Fermati'), stopRush))];
            const still = !p.over && !p.busy;
            return [top, h('div', { class: 'cs-score' }, h('span', null, T('You', 'Tu'), h('b', null, s.r), p.change === null ? null : h('i', { class: p.change < 0 ? 'down' : 'up' }, SC.changeText(p.change))), h('span', null, T('Problem', 'Problema'), h('b', null, p.over || p.lost ? p.row[2] : '?'))),
                h('div', { class: 'cs-acts' }, p.over ? button(T('Next problem', 'Prossimo problema'), next, 'cs-main', { id: 'cs-next' }) : null,
                    p.over ? null : button(T('Hint', 'Aiuto'), () => { lose(); p.hint = Math.min(2, p.hint + 1); SC.draw(); }, '', { disabled: !still || p.hint > 1, id: 'cs-phint' }),
                    p.over ? null : button(T('Solution', 'Soluzione'), solution, '', { disabled: !still, id: 'cs-psol' }),
                    p.over || !p.lost ? null : button(T('Skip', 'Salta'), next, '', { disabled: p.busy, id: 'cs-skip' }),
                    p.over ? button(T('Look at it with Stockfish', 'Guardalo con Stockfish'), () => SC.open('analysis', { fen: p.row[0], moves: p.line, me: p.me, names: null })) : null),
                h('p', { class: 'cs-note' }, T('Only the first try counts: a mistake, a hint or the solution take points away.', 'Conta solo il primo tentativo: un errore, un aiuto o la soluzione tolgono punti.')), daily,
                h('p', { class: 'cs-note' }, T('Problems from the open database of Lichess (CC0).', 'Problemi dal database aperto di Lichess (CC0).'))];
        },
        move,
    };
})(window);
