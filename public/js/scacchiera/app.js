// js/scacchiera/app.js — the chess page (pages/scacchiera.html): one board and one panel; every tab says what they show. This file has the board, the
// names with the clocks, the list of the moves and the tab "Bots"; the others are problemi.js, amico.js, analisi.js and profilo.js (Elo and saved games).
//   SC.tabs.x = { enter?(), leave?(), view(): { pos, side, flip, last, ... , score? }, players?(): [above, below], panel(): [elements], move?(m), step?(n) }
(function (root) {
    'use strict';
    const R = root.Scacchi, C = root.ScacchieraConti, M = root.ScacchieraMotore;
    const T = (en, it) => (VBLang.lang === 'it' ? it : en), $ = (id) => document.getElementById(id);
    function h(tag, attrs, ...kids) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs || {})) {
            if (v === null || v === undefined || v === false) continue;
            if (typeof v === 'function') el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : String(v));
        }
        if (tag === 'button' && !el.hasAttribute('type')) el.type = 'button';
        el.append(...kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
        return el;
    }
    const button = (text, onclick, cls, more) => h('button', { onclick, class: cls, ...more }, text);
    /** A choice among a few: [[value, text], ...]. */
    const choice = (label, list, now, pick) => h('div', { class: 'cs-pick', role: 'group', 'aria-label': label }, h('span', { class: 'cs-lab', 'aria-hidden': 'true' }, label),
        h('div', { class: 'cs-strip' }, list.map(([v, text]) => button(text, () => pick(v), '', { 'aria-pressed': String(v === now), id: 'pick-' + label.replace(/\W+/g, '') + '-' + String(v).replace(/\W+/g, '_') }))));

    /** The moves of a game and the one on the screen (at = how many moves have been played there). */
    function line(fen, moves) {
        const l = { fen: fen || null, moves: [], all: [R.fromFen(fen || R.START)], sans: [], at: 0 };
        l.push = (text) => { const p = l.all.at(-1), m = R.parse(p, text); l.sans.push(R.san(p, m)); l.moves.push(text); l.all.push(R.play(p, m)); l.at = l.moves.length; return l; };
        l.cut = (n) => { l.moves.length = l.sans.length = n; l.all.length = n + 1; l.at = Math.min(l.at, n); };
        l.go = (n) => { l.at = Math.max(0, Math.min(l.moves.length, n)); };
        l.pos = () => l.all[l.at];
        l.last = () => { const m = l.moves[l.at - 1]; return m ? [R.index(m), R.index(m.slice(2))] : []; };
        l.live = () => l.at === l.moves.length;
        l.turn = () => l.all.at(-1).turn;
        l.over = () => R.over(R.replay(l.fen, l.moves));
        (moves || []).forEach(l.push);
        return l;
    }

    VBI18N.add('it', {
        title: 'Scacchi contro i bot, Stockfish e gli amici — Talvera · vector-box', desc: 'Gioca a scacchi contro otto bot, da quello che muove a caso fino a Stockfish, o contro altre persone online. Punteggio Elo, 1500 problemi e revisione delle partite. Gratis, senza account.',
        back: '← Giochi', h1: 'Scacchi', t_bot: 'Bot', t_puzzle: 'Problemi', t_friend: 'Online', t_analysis: 'Analisi', t_me: 'Elo',
    });
    const SC = { tabs: {}, h, T, $, button, choice, line, R, C, M, now: 'bot', draw, say, moveList, stepRow, open, go, opening, name: () => SC.me.name || T('You', 'Tu') };
    root.SC = SC;
    /** For translate=: the names people chose stay as they are, ours (You, White, the bots) follow the language. */
    SC.given = (name) => (['You', 'White', 'Black', ...M.BOTS.map((b) => b.en)].includes(name) ? null : 'no');
    const field = ScacchiCampo.make($('cs-field'), { side: () => { const t = SC.tabs[SC.now], v = t && t.view(); return v ? v.side : ''; }, onMove: (m) => { SC.tabs[SC.now].move(m); }, onAhead: () => { const t = SC.tabs[SC.now]; if (t.ahead) t.ahead(); } });
    SC.field = field;

    let said = null;
    /** The line under the board: a function, so that it follows the language. */
    function say(f) { said = f; $('cs-msg').textContent = f ? f() : ''; }

    // ------------------------------ what every tab shows ------------------------------
    function strip(box, who) {
        box.hidden = !who;
        if (!who) return;
        const t = who.taken || [];
        box.className = 'cs-who' + (who.active ? ' active' : '');
        box.replaceChildren(h('span', { class: 'cs-face', 'aria-hidden': 'true', style: who.colour ? '--face:' + who.colour : null }, who.face || '♟'),
            h('span', { class: 'cs-name' }, h('b', { translate: SC.given(who.name) }, who.name), who.elo ? h('small', null, ` (${who.elo})`) : null,
                h('span', { class: 'cs-taken', 'aria-hidden': 'true' }, t.map((p) => ScacchiCampo.piece(p)), who.ahead > 0 ? '+' + who.ahead : null)),
            who.clock === undefined || who.clock === null ? '' : h('span', { class: 'cs-clock' + (who.clock < 20000 ? ' low' : ''), role: 'timer' }, C.clock(who.clock)));
    }
    /** The two names around the board from what the tab knows of the two sides. */
    SC.sides = (pos, flip, w, b) => {
        const t = C.taken(pos.b), whole = (x, side) => x && { ...x, taken: t[side], ahead: side === 'w' ? t.ahead : -t.ahead, active: pos.turn === side };
        const list = [whole(b, 'b'), whole(w, 'w')];
        return flip ? list.reverse() : list;
    };
    function bar(v) {   // the judgement of the engine, beside the board
        const el = $('cs-eval');
        el.hidden = !v.score;
        if (!v.score) return;
        const w = C.win(v.score), text = v.score.mate !== undefined ? '#' + Math.abs(v.score.mate) : (Math.abs(v.score.cp) / 100).toFixed(1);
        el.classList.toggle('flip', !!v.flip);
        el.firstElementChild.style.height = w + '%';
        el.lastElementChild.textContent = text; el.lastElementChild.className = w >= 50 ? 'w' : 'b';
        el.setAttribute('aria-label', T('Judgement: ', 'Giudizio: ') + scoreText(v.score));
    }
    const scoreText = SC.scoreText = (s) => (s.mate !== undefined ? (s.mate > 0 ? '+' : '−') + '#' + Math.abs(s.mate) : (s.cp >= 0 ? '+' : '−') + (Math.abs(s.cp) / 100).toFixed(2));

    function draw() {
        const t = SC.tabs[SC.now], v = t.view(), focus = document.activeElement && document.activeElement.id;
        document.body.dataset.tab = SC.now; document.body.classList.toggle('cs-noboard', !!v.away);   // on a phone the lists take the place of the board
        document.querySelectorAll('[data-tab]').forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.tab === SC.now)); });
        field.show(v, !v.side && !v.ahead); bar(v);
        const who = t.players ? t.players() : [null, null];
        strip($('cs-top'), who[0]); strip($('cs-low'), who[1]);
        const panel = $('cs-panel'), keep = panel.querySelector('.cs-moves'), y = keep ? keep.scrollTop : 0;
        panel.replaceChildren(...t.panel().filter(Boolean));
        const list = panel.querySelector('.cs-moves');
        if (list) { list.scrollTop = y; const on = list.querySelector('[aria-current]'); if (on) { const a = on.offsetTop, z = a + on.offsetHeight; if (a < list.scrollTop || z > list.scrollTop + list.clientHeight) list.scrollTop = a - list.clientHeight / 2; } }
        const same = focus && $(focus);
        if (same && !document.activeElement.closest('#cs-field')) same.focus({ preventScroll: true });
        say(said);
    }

    /** The moves in two columns; `marks`: the grade of each one, after a review. */
    function moveList(l, marks, pick) {
        const black = l.all[0].turn === 'b' ? 1 : 0, rows = [], one = (i) => (i < 0 || i >= l.moves.length ? h('span', null, i < 0 ? '…' : '') : h('button', { id: 'mv-' + i, class: marks ? 'g-' + marks[i].grade : '', 'aria-current': i === l.at - 1 ? 'true' : null, onclick: () => pick(i + 1) }, l.sans[i]));
        for (let i = -black; i < l.moves.length; i += 2) rows.push(h('li', null, one(i), one(i + 1)));
        return h('ol', { class: 'cs-moves', translate: rows.length ? 'no' : null, 'aria-label': T('Moves', 'Mosse') }, rows.length ? rows : h('li', { class: 'none' }, T('No moves yet', 'Ancora nessuna mossa')));
    }
    function stepRow(l, pick) {
        const b = (id, text, label, n, off) => button(text, () => pick(n), '', { id, 'aria-label': label, disabled: off });
        return h('div', { class: 'cs-steps' }, b('st-0', '⏮', T('To the start', 'All’inizio'), 0, l.at === 0), b('st-1', '◀', T('One move back', 'Una mossa indietro'), l.at - 1, l.at === 0),
            b('st-2', '▶', T('One move on', 'Una mossa avanti'), l.at + 1, l.live()), b('st-3', '⏭', T('To the end', 'Alla fine'), l.moves.length, l.live()));
    }
    function opening(l) {
        if (l.fen) return null;
        const o = ScacchieraAperture.find(l.moves);
        return o ? h('p', { class: 'cs-open' }, T(o.en, o.it)) : null;
    }

    function open(tab, ...what) {
        if (tab !== SC.now && SC.tabs[SC.now].leave) SC.tabs[SC.now].leave();
        const other = tab !== SC.now;
        SC.now = tab; if (other) say(null);
        history.replaceState(null, '', location.pathname + location.search + (tab === 'bot' ? '' : '#' + tab));
        if (SC.tabs[tab].enter) SC.tabs[tab].enter(...what);
        draw();
        if (what.length) window.scrollTo(0, 0);
    }
    /** From a list to the board: on a phone the top of the page. */
    function go() { draw(); if ($('cs-field').getBoundingClientRect().top < 0) window.scrollTo(0, 0); }

    // ------------------------------ the bots ------------------------------
    const TIMES = ['0', '3+0', '5+0', '10+0', '15+10'], timeText = (x) => (x === '0' ? T('No clock', 'Senza') : x.endsWith('+0') ? x.slice(0, -2) + '′' : x);
    const LEVEL_NAMES = SC.levels = [[400, T2('New', 'Mai giocato')], [800, T2('Beginner', 'So le regole')], [1200, T2('Intermediate', 'Gioco ogni tanto')], [1600, T2('Strong', 'Gioco spesso')]];
    function T2(en, it) { return () => T(en, it); }
    const REASONS = SC.reasons = {
        mate: T2('checkmate', 'scacco matto'), time: T2('time is up', 'tempo finito'), resign: T2('resigned', 'abbandono'), stale: T2('stalemate', 'stallo'), bare: T2('not enough pieces to win', 'pezzi insufficienti per vincere'),
        three: T2('same position three times', 'stessa posizione tre volte'), fifty: T2('50 moves without a capture or a pawn move', '50 mosse senza prese né pedoni'), agree: T2('draw agreed', 'patta d’accordo'),
    };
    let set = { bot: null, level: 1500, side: 'r', time: '0', rated: true };   // what was chosen the last time
    let g = null;      // { bot, level, me, time, rated, line, clock: { w, b } | null, since, result, reason, change }
    let turn = 0, tick = null, arrow = null, stuck = false;

    const botOf = (id) => M.BOTS.find((b) => b.id === id), eloOf = (x) => (x.bot === 'stockfish' ? x.level : botOf(x.bot).elo);
    SC.botName = (id) => { const b = botOf(id); return b ? T(b.en, b.it) : id; };
    SC.botFace = (id) => (botOf(id) || {}).face;
    /** The bot closest to a rating: the level of Stockfish when it is stronger than ours. */
    function advised(r) {
        const ours = M.BOTS.filter((b) => b.elo), top = ours.reduce((a, b) => (Math.abs(b.elo - r) < Math.abs(a.elo - r) ? b : a)), level = M.LEVELS.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a));
        return Math.abs(level - r) < Math.abs(top.elo - r) ? { bot: 'stockfish', level } : { bot: top.id };
    }
    const save = () => { SC.me.store.cur = g && !g.result ? { bot: g.bot, level: g.level, me: g.me, time: g.time, rated: g.rated, moves: g.line.moves, clock: left() } : null; SC.me.store.set = set; SC.me.keep(); };
    function resume() {
        const c = SC.me.store.cur;
        set = { ...set, ...(SC.me.store.set || {}) };
        if (!c || !botOf(c.bot) || !R.replay(null, c.moves)) { g = null; return; }
        g = { ...c, line: line(null, c.moves), clock: c.clock, since: Date.now(), result: null };
        next();
    }
    SC.resumeBot = resume;

    /** The time left now. */
    function left() {
        if (!g.clock) return null;
        const c = { ...g.clock }, t = g.line.turn();
        if (!g.result && g.line.moves.length > 1) c[t] = Math.max(0, c[t] - (Date.now() - g.since));   // the clock starts after the first move of both
        return c;
    }
    function start() {
        const a = set.bot ? set : { ...set, ...advised(SC.me.store.bot.r) }, me = a.side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : a.side, ms = parseInt(a.time, 10) * 60000;
        g = { bot: a.bot, level: a.level, me, time: a.time, rated: a.rated, line: line(null), clock: ms ? { w: ms, b: ms } : null, since: Date.now(), result: null };
        arrow = null; say(null); save(); next(); go();
    }
    function played(text) {
        const mover = g.line.turn(), c = left();
        if (c) { g.clock = c; if (g.line.moves.length > 1) g.clock[mover] += (+g.time.split('+')[1] || 0) * 1000; }
        g.line.push(text); g.since = Date.now(); arrow = null;
        VBFx.play('click');
        const over = g.line.over();
        if (over) end(over === 'mate' ? (mover === 'w' ? '1-0' : '0-1') : '1/2-1/2', over); else save();
    }
    async function next() {   // the bot moves when it is its turn
        const mine = ++turn;
        run(); draw();
        if (!g || g.result || g.line.turn() === g.me) return;
        const t0 = Date.now(), here = g, drop = () => mine !== turn;
        stuck = false;
        let text = null;
        try {
            const strong = here.level >= 3190, hurry = here.clock && left()[here.line.turn()] < 30000;
            if (here.bot === 'stockfish') { const a = await M.stockfish(null, here.line.moves, { elo: here.level, time: hurry ? 150 : strong ? 1500 : 400, drop }); text = a && a.best; }
            else text = await M.bot(R.toFen(here.line.all.at(-1)), here.bot, here.line.moves.at(-1));
        } catch (e) { if (!drop()) { stuck = true; g.since = Date.now(); draw(); } return; }
        await new Promise((ok) => { setTimeout(ok, Math.max(0, (hurryUp(here) ? 150 : 550) - (Date.now() - t0))); });   // not in the blink of an eye
        if (drop() || !text) return;
        const back = !g.line.live() ? g.line.at : null;            // whoever is looking at an old move stays there
        played(text);
        if (back !== null) g.line.go(back);
        if (!g.result) { run(); draw(); }
    }
    const hurryUp = (x) => x.clock && left()[x.line.turn()] < 20000;
    function run() {
        clearInterval(tick);
        if (!g || !g.clock || g.result) return;
        tick = setInterval(() => {
            const c = left(), t = g.line.turn();
            if (c[t] <= 0) {   // whoever has only the king left cannot win
                g.clock = c;
                const alone = g.line.all.at(-1).b.filter((p) => p && R.colour(p) !== t).length === 1;
                end(alone ? '1/2-1/2' : t === 'w' ? '0-1' : '1-0', alone ? 'bare' : 'time');
            } else if (SC.now === 'bot') { const [a, b] = SC.tabs.bot.players(); strip($('cs-top'), a); strip($('cs-low'), b); }
        }, 200);
    }
    function end(result, reason) {
        const c = left();
        if (c) g.clock = c;
        turn++; clearInterval(tick); g.result = result; g.reason = reason;
        const score = result === '1/2-1/2' ? 0.5 : (result === '1-0') === (g.me === 'w') ? 1 : 0;
        g.change = SC.me.botResult({ bot: g.bot, level: g.level, elo: eloOf(g), me: g.me, result, reason, moves: g.line.moves, rated: g.rated, score });
        g.score = score;
        VBFx.play(score === 1 ? 'win' : score ? 'line' : 'lose');
        save(); draw();
    }
    async function hint() {
        const mine = turn;
        say(T2('Thinking…', 'Ci penso…'));
        try {
            const a = await M.stockfish(null, g.line.moves, { time: 500, drop: () => mine !== turn });
            if (!a || mine !== turn) return;
            arrow = [R.index(a.best), R.index(a.best.slice(2))]; g.line.go(g.line.moves.length); say(null);
        } catch (e) { say(noFish); }
        draw();
    }
    const noFish = SC.noFish = T2('Stockfish does not start: check the connection and try again.', 'Stockfish non parte: controlla la connessione e riprova.');
    function undo() {
        const n = g.line.moves.length - (g.line.turn() === g.me ? 2 : 1);
        if (n < 0) return;
        g.line.cut(n); g.line.go(n); g.since = Date.now(); arrow = null; save(); next();
    }

    const label = (x) => (x.bot === 'stockfish' ? `Stockfish (${x.level >= 3190 ? T('at its best', 'al massimo') : x.level})` : `${SC.botName(x.bot)} (${botOf(x.bot).elo})`);
    function setup() {
        const mine = SC.me.store.bot, a = set.bot ? set : { ...set, ...advised(mine.r) }, best = advised(mine.r), put = (o) => { set = { ...a, ...o }; SC.me.store.set = set; SC.me.keep(); draw(); };
        if (!mine.n && !SC.me.store.level) return [h('h2', null, T('How well do you play?', 'Quanto giochi bene?')), h('p', null, T('Your Elo starts from here, then the results move it.', 'Il tuo Elo parte da qui, poi lo muovono i risultati.')),
            h('div', { class: 'cs-levels' }, LEVEL_NAMES.map(([r, name], i) => button([h('b', null, name()), h('small', null, 'Elo ' + r)], () => { SC.me.level(r); set.bot = null; draw(); }, '', { id: 'lv-' + i })))];
        const b = botOf(a.bot);
        return [
            h('div', { class: 'cs-go' }, h('p', null, h('b', null, label(a)), h('small', null, a.rated ? T(`You: ${mine.r}. A win is worth +${C.elo(mine.r, eloOf(a), 1, mine.n) - mine.r}`, `Tu: ${mine.r}. Se vinci prendi +${C.elo(mine.r, eloOf(a), 1, mine.n) - mine.r}`) : T('Friendly match', 'Partita amichevole'))),
                button(T('Play', 'Gioca'), start, 'cs-main', { id: 'cs-play' })),
            h('div', { class: 'cs-bots', role: 'group', 'aria-label': T('Opponent', 'Avversario') }, M.BOTS.map((x) => button([h('span', { class: 'cs-face', 'aria-hidden': 'true', style: '--face:' + x.colour }, x.face),
                h('span', null, h('b', null, SC.botName(x.id)), h('small', null, x.elo || '1320–3200'), x.id === best.bot ? h('small', { class: 'tag' }, T('your level', 'al tuo livello')) : null, SC.me.store.beaten[x.id] ? h('small', { class: 'tag ok' }, T('beaten', 'battuto')) : null)],
            () => put({ bot: x.id, ...(x.id === 'stockfish' && best.level ? { level: best.level } : {}) }), 'cs-bot', { 'aria-pressed': String(x.id === a.bot), id: 'bot-' + x.id }))),
            h('p', { class: 'cs-about' }, T(b.about[0], b.about[1])),
            a.bot === 'stockfish' ? h('label', { class: 'cs-pick' }, h('span', { class: 'cs-lab' }, T('Strength', 'Forza')), h('select', { id: 'cs-level', onchange: (e) => put({ level: +e.target.value }), value: '' }, M.LEVELS.map((l) => h('option', { value: l, selected: l === a.level }, l >= 3190 ? T('At its best', 'Al massimo') : 'Elo ' + l)))) : null,
            choice(T('Colour', 'Colore'), [['w', T('White', 'Bianco')], ['r', T('Random', 'A caso')], ['b', T('Black', 'Nero')]], a.side, (side) => put({ side })),
            choice(T('Clock', 'Orologio'), TIMES.map((x) => [x, timeText(x)]), a.time, (time) => put({ time })),
            choice(T('Match', 'Partita'), [[true, T('For the Elo', 'Vale per l’Elo')], [false, T('Friendly, with help', 'Amichevole, con aiuti')]], a.rated, (rated) => put({ rated })),
        ];
    }
    SC.resultText = (result, reason, me) => (result === '1/2-1/2' ? T('Draw', 'Patta') : (result === '1-0') === (me === 'w') ? T('You won', 'Hai vinto') : T('You lost', 'Hai perso')) + ': ' + (REASONS[reason] ? REASONS[reason]() : reason);
    SC.changeText = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
    const pick = (n) => { g.line.go(n); draw(); };

    SC.tabs.bot = {
        view() {
            if (!g) return { pos: line(null).pos(), side: '', flip: false, away: true };
            const mine = !g.result && g.line.live() && g.line.turn() === g.me;
            return { pos: g.line.pos(), side: mine ? g.me : '', ahead: !g.result && g.line.live() ? g.me : '', flip: g.me === 'b', last: g.line.last(), arrows: arrow && g.line.live() ? [arrow] : [] };
        },
        players() {
            if (!g) return [null, null];
            const c = left(), bot = { name: SC.botName(g.bot), elo: eloOf(g), face: SC.botFace(g.bot), colour: botOf(g.bot).colour }, me = { name: SC.name(), elo: SC.me.store.bot.r, face: '🙂' };
            const w = g.me === 'w' ? me : bot, b = g.me === 'w' ? bot : me;
            return SC.sides(g.line.pos(), g.me === 'b', { ...w, clock: c && c.w }, { ...b, clock: c && c.b });
        },
        panel() {
            if (!g) return setup();
            const again = () => { set = { ...set, side: g.me === 'w' ? 'b' : 'w' }; start(); };
            return [
                g.result ? h('div', { class: 'cs-result ' + ['lost', 'draw', 'won'][g.score * 2] }, h('b', null, SC.resultText(g.result, g.reason, g.me)),
                    g.change === null ? h('span', null, T('Friendly match', 'Partita amichevole')) : h('span', null, `Elo ${SC.me.store.bot.r} (${SC.changeText(g.change)})`)) : null,
                g.result ? h('div', { class: 'cs-acts' }, button(T('Review the match', 'Rivedi la partita'), () => SC.open('analysis', { moves: g.line.moves, me: g.me, names: g.me === 'w' ? [SC.name(), SC.botName(g.bot)] : [SC.botName(g.bot), SC.name()], result: g.result, review: true }), 'cs-main'),
                    button(T('Rematch', 'Rivincita'), again), button(T('Another bot', 'Altro bot'), () => { g = null; say(null); draw(); })) : null,
                stuck ? h('div', { class: 'cs-result lost' }, h('b', null, g.bot === 'stockfish' ? noFish() : T('The bot does not answer.', 'Il bot non risponde.')), button(T('Try again', 'Riprova'), next)) : null,
                opening(g.line), moveList(g.line, null, pick), stepRow(g.line, pick),
                g.result ? null : h('div', { class: 'cs-acts' }, g.rated ? null : button(T('Hint', 'Suggerimento'), hint, '', { disabled: g.line.turn() !== g.me, id: 'cs-hint' }), g.rated ? null : button(T('Take back', 'Annulla mossa'), undo, '', { disabled: g.line.moves.length < 2, id: 'cs-undo' }),
                    button(T('Resign', 'Abbandona'), () => SC.ask(T('Give up this match?', 'Abbandoni questa partita?'), T('Resign', 'Abbandona'), () => { if (!g.result) end(g.me === 'w' ? '0-1' : '1-0', 'resign'); }), '', { id: 'cs-resign' })),
            ];
        },
        move(m) { played(R.text(m)); next(); },
        step(n) { if (g) pick(g.line.at + n); },
    };

    /** A question before something that cannot be undone. */
    SC.ask = (text, yes, fn) => {
        const d = $('cs-ask'); d.querySelector('p').textContent = text; d.querySelector('[value=yes]').textContent = yes; d.querySelector('[value=no]').textContent = T('No, go on', 'No, continuo');
        d.onclose = () => { if (d.returnValue === 'yes') fn(); d.returnValue = ''; };
        d.showModal();
    };

    const waiting = () => { try { return !!sessionStorage.getItem('vb_sfida_scacchi'); } catch (e) { return false; } };   // an invitation, from before the log in
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('button[data-tab]').forEach((b) => b.addEventListener('click', () => open(b.dataset.tab)));
        document.addEventListener('keydown', (e) => {   // the arrows walk through the moves, unless they are moving on the board or in a box
            if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || $('cs-ask').open) return;
            const t = SC.tabs[SC.now];
            if (t.step) { e.preventDefault(); t.step(e.key === 'ArrowLeft' ? -1 : 1); }
        });
        window.addEventListener('vb-lang', draw);
        window.addEventListener('pagehide', () => { if (g && !g.result) save(); });
        SC.me.begin();
        resume();
        const tab = /^#(\w+)/.exec(location.hash), id = /^#match-(\d+)/.exec(location.hash);
        if (id) open('friend', +id[1]); else if (new URLSearchParams(location.search).get('sfida') || waiting()) open('friend'); else open(tab && SC.tabs[tab[1]] ? tab[1] : 'bot');
    });
})(window);
