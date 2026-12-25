// js/scacchiera/analisi.js — the tab "Analysis" of the chess page: a free board with the judgement of Stockfish, and the review of a finished game
// (accuracy, good moves and mistakes, the graph). It opens a game of the page, or a FEN or PGN written by hand.
(function (root) {
    'use strict';
    const SC = root.SC, { h, T, button, R, C, M } = SC, NS = 'http://www.w3.org/2000/svg';
    let l = SC.line(null), flip = false, on = true, lines = [], asked = 0, bad = false, wrong = false;
    let game = null;   // the game that was opened: { fen, moves, names, result }
    let rev = null;    // { list, white, black, counts, judged } or { at, of } while it works
    const GRADE = {
        book: ['📖', T2('book move', 'mossa di apertura'), T2('Book', 'Di apertura')], best: ['★', T2('the best move', 'la mossa migliore'), T2('Best', 'Migliori')], great: ['✓', T2('an excellent move', 'una mossa ottima'), T2('Excellent', 'Ottime')],
        good: ['·', T2('a good move', 'una buona mossa'), T2('Good', 'Buone')], slip: ['?!', T2('an inaccuracy', 'un’imprecisione'), T2('Inaccuracies', 'Imprecisioni')], error: ['?', T2('a mistake', 'un errore'), T2('Mistakes', 'Errori')], blunder: ['??', T2('a blunder', 'un errore grave'), T2('Blunders', 'Errori gravi')],
    };
    function T2(en, it) { return () => T(en, it); }

    const over = () => R.over(R.replay(l.fen, l.moves.slice(0, l.at)));
    /** On the line of the reviewed game? Then its marks hold. */
    const main = () => rev && rev.list && l.moves.every((m, i) => m === game.moves[i]);
    /** The engine looks at the position on the screen; the old question is dropped. */
    async function look() {
        const mine = ++asked;
        lines = []; bad = false;
        if (!on || SC.now !== 'analysis' || (rev && !rev.list) || !R.moves(l.pos()).length) { M.stop(); SC.draw(); return; }
        const drop = () => mine !== asked, at = l.at;
        SC.draw();
        try {
            await M.stockfish(l.fen, l.moves.slice(0, at), { depth: 18, time: 6000, lines: 3, drop, onLines: (x) => { if (!drop()) { lines = x; soon(); } } });
        } catch (e) { if (!drop()) { bad = true; SC.draw(); } }
    }
    let paint = 0;
    const soon = () => { if (!paint) paint = setTimeout(() => { paint = 0; if (SC.now === 'analysis') SC.draw(); }, 150); };   // the engine speaks faster than anybody reads
    const go = (n) => { l.go(n); look(); };

    async function review() {
        const mine = ++asked, judged = [], n = game.moves.length;
        M.stop(); rev = { at: 0, of: n }; lines = []; SC.draw();
        try {
            for (let i = 0; i <= n; i++) {
                const pos = l.all[i], none = !R.moves(pos).length;
                if (none) judged.push({ score: R.inCheck(pos) ? { mate: pos.turn === 'w' ? -1 : 1 } : { cp: 0 }, best: null });
                else {
                    const a = await M.stockfish(l.fen, l.moves.slice(0, i), { depth: 14, time: 400, drop: () => mine !== asked });
                    if (!a || mine !== asked) { if (rev && !rev.list) rev = null; return; }
                    judged.push({ score: a.lines[0].score, best: a.best });
                }
                rev.at = i; soon();
            }
        } catch (e) { rev = null; bad = true; SC.draw(); return; }
        judged.black = l.all[0].turn === 'b';
        const o = l.fen ? null : ScacchieraAperture.find(game.moves);
        rev = { ...C.review(game.moves, judged, o ? o.moves.length : 0), judged };
        look();
    }

    function show(o) {
        l = SC.line(o.fen, o.moves); game = { fen: o.fen || null, moves: o.moves.slice(), names: o.names, result: o.result }; flip = o.me === 'b'; rev = null; lines = [];
        l.go(o.review ? l.moves.length : 0);
        if (o.review && o.moves.length) review(); else look();
    }
    function moveOf(text) { const m = R.parse(l.pos(), text); return m ? R.san(l.pos(), m) : text; }
    function sanLine(pv) { let p = l.pos(); const out = []; for (const t of pv.slice(0, 8)) { const m = R.parse(p, t); if (!m) break; out.push(R.san(p, m)); p = R.play(p, m); } return out.join(' '); }

    /** The judgement of the whole game; a tap goes to that move. */
    function graph() {
        const n = rev.judged.length - 1, svg = document.createElementNS(NS, 'svg'), add = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); };
        const x = (i) => (i * 300 / n).toFixed(1), y = (i) => (80 - 0.8 * C.win(rev.judged[i].score)).toFixed(1);
        svg.setAttribute('viewBox', '0 0 300 80'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'cs-curve'); svg.setAttribute('aria-hidden', 'true');
        add('polygon', { points: `0,80 ${rev.judged.map((q, i) => x(i) + ',' + y(i)).join(' ')} 300,80` });
        add('line', { x1: 0, x2: 300, y1: 40, y2: 40 });
        if (main()) add('line', { x1: x(l.at), x2: x(l.at), y1: 0, y2: 80, class: 'now' });
        svg.addEventListener('click', (e) => { const b = svg.getBoundingClientRect(), i = Math.round((e.clientX - b.left) / b.width * n); back(); go(i); });
        return svg;
    }
    function back() { if (!main() || l.moves.length !== game.moves.length) l = SC.line(game.fen, game.moves); }
    function summary() {
        const names = game.names || [T('White', 'Bianco'), T('Black', 'Nero')], num = (v) => (v === null ? '—' : VBLang.lang === 'it' ? String(v).replace('.', ',') : v);
        return h('div', { class: 'cs-rev' }, graph(), h('table', null,
            h('thead', null, h('tr', null, h('td', null), h('th', { translate: 'no' }, names[0]), h('th', { translate: 'no' }, names[1]))),
            h('tbody', null, h('tr', { class: 'big' }, h('th', null, T('Accuracy', 'Precisione')), h('td', null, num(rev.white)), h('td', null, num(rev.black))),
                C.GRADES.filter((k) => rev.counts.w[k] + rev.counts.b[k]).map((k) => h('tr', null, h('th', null, h('span', { class: 'cs-dot g-' + k, 'aria-hidden': 'true' }, GRADE[k][0]), GRADE[k][2]()), h('td', null, rev.counts.w[k]), h('td', null, rev.counts.b[k]))))));
    }
    /** What to say about the move on the screen. */
    function comment() {
        if (!main() || !l.at) return null;
        const x = rev.list[l.at - 1], before = l.all[l.at - 1], better = x.best && R.parse(before, x.best);
        return h('p', { class: 'cs-say g-' + x.grade }, h('b', { translate: 'no' }, l.sans[l.at - 1]), T(' is ', ' è ') + GRADE[x.grade][1]() + '.', ['slip', 'error', 'blunder', 'good'].includes(x.grade) && better ? T(' Better ', ' Meglio ') + R.san(before, better) + '.' : null);
    }
    function load(e) {
        e.preventDefault();
        const r = C.read(e.target.text.value);
        wrong = !r;
        if (r) show({ fen: r.fen, moves: r.moves, me: 'w', names: null }); else SC.draw();
    }
    async function copy() {
        const names = (game && main() && game.names) || (game && game.names) || [T('White', 'Bianco'), T('Black', 'Nero')], d = new Date(), two = (n) => String(n).padStart(2, '0');
        const text = C.pgn({ white: names[0], black: names[1], date: `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`, result: game && game.result, fen: l.fen, moves: l.moves });
        try { await navigator.clipboard.writeText(text); SC.say(() => T('Copied.', 'Copiato.')); } catch (e) { SC.say(() => T('Cannot copy.', 'Non riesco a copiare.')); }
    }

    SC.tabs.analysis = {
        enter(o) { SC.say(null); if (o) show(o); else look(); },
        leave() { asked++; M.stop(); if (rev && !rev.list) rev = null; },
        view() {
            const x = main() && l.at ? rev.list[l.at - 1] : null, last = l.last(), old = x && ['slip', 'error', 'blunder'].includes(x.grade) && x.best ? x.best : null, best = lines[0] && lines[0].pv[0];
            const arrows = [...(old ? [[R.index(old), R.index(old.slice(2)), 'better']] : on && best ? [[R.index(best), R.index(best.slice(2))]] : [])];
            const score = lines[0] ? lines[0].score : main() ? rev.judged[l.at].score : !R.moves(l.pos()).length ? (R.inCheck(l.pos()) ? { mate: l.pos().turn === 'w' ? -1 : 1 } : { cp: 0 }) : null;
            return { pos: l.pos(), side: rev && !rev.list ? '' : l.pos().turn, flip, last, arrows, score: on || main() ? score || { cp: 0 } : null, badge: x ? [last[1], GRADE[x.grade][0], 'g-' + x.grade] : null };
        },
        players() { return game && game.names ? SC.sides(l.pos(), flip, { name: game.names[0], face: '♔', person: true }, { name: game.names[1], face: '♚', person: true }) : [null, null]; },
        panel() {
            if (rev && !rev.list) return [h('h2', null, T('Review of the match', 'Revisione della partita')), h('p', { role: 'status' }, T(`Stockfish is reading the moves: ${rev.at} of ${rev.of}`, `Stockfish sta leggendo le mosse: ${rev.at} su ${rev.of}`)), h('progress', { max: rev.of, value: rev.at, 'aria-label': T('Progress', 'Avanzamento') })];
            const end = over(), marks = main() ? rev.list : null, away = game && game.moves.length && !l.moves.every((m, i) => m === game.moves[i]);
            return [
                rev ? summary() : null, comment(),
                end ? h('p', { class: 'cs-say' }, SC.reasons[end]() + '.') : null,
                bad ? h('div', { class: 'cs-result lost' }, h('b', null, SC.noFish()), button(T('Try again', 'Riprova'), look)) : null,
                on && !end && !bad ? h('ol', { class: 'cs-lines', 'aria-label': T('What Stockfish would play', 'Che cosa giocherebbe Stockfish') }, [0, 1, 2].map((i) => (lines[i] ? h('li', null, h('b', null, SC.scoreText(lines[i].score)), h('span', { translate: 'no' }, sanLine(lines[i].pv))) : i ? null : h('li', { class: 'none' }, T('Thinking…', 'Ci penso…'))))) : null,
                SC.opening(l), SC.moveList(l, marks, go), SC.stepRow(l, go),
                h('div', { class: 'cs-acts' }, away ? button(T('Back to the match', 'Torna alla partita'), () => { const n = l.moves.findIndex((m, i) => m !== game.moves[i]); back(); go(Math.max(0, n)); }, 'cs-main') : null,
                    game && game.moves.length && !rev ? button(T('Review it', 'Rivedila tutta'), () => { back(); review(); }, 'cs-main') : null,
                    button(T('Turn the board', 'Gira la scacchiera'), () => { flip = !flip; SC.draw(); }, '', { id: 'an-flip' }), button(on ? T('Stockfish off', 'Spegni Stockfish') : T('Stockfish on', 'Accendi Stockfish'), () => { on = !on; look(); }, '', { id: 'an-on' }),
                    button(T('Copy the game (PGN)', 'Copia la partita (PGN)'), copy, '', { id: 'an-copy' }), button(T('Empty board', 'Da capo'), () => { game = rev = null; l = SC.line(null); look(); }, '', { id: 'an-new' })),
                h('form', { class: 'cs-load', onsubmit: load }, h('label', { for: 'an-text' }, T('Open a game (PGN) or a position (FEN)', 'Apri una partita (PGN) o una posizione (FEN)')), h('textarea', { id: 'an-text', name: 'text', rows: 3, spellcheck: 'false', maxlength: 20000, oninput: (e) => { typed = e.target.value; }, value: typed }),
                    wrong ? h('p', { class: 'cs-note down', role: 'alert' }, T('I cannot read it: it needs legal moves or a complete position.', 'Non riesco a leggerla: servono mosse valide o una posizione completa.')) : null, h('button', { type: 'submit' }, T('Open', 'Apri'))),
            ];
        },
        move(m) { const t = R.text(m); if (l.moves[l.at] !== t) { l.cut(l.at); l.push(t); } else l.go(l.at + 1); VBFx.play('click'); look(); },
        step(n) { if (!rev || rev.list) go(l.at + n); },
    };
    let typed = '';
})(window);
