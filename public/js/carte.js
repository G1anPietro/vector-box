// js/carte.js — playing cards shared by the card games you play alone: how a card is drawn (Solitaire, Spider, FreeCell) and the whole
// table of Spider and FreeCell (drag, tap, keyboard, undo, hint, clock, saved game). The rules of each game are in its own file: an object R with
//   rows: [top row, columns] of pile names (null = a hole)      deal(o) -> g, g.p = { pile: [cards] }, a card = { s, r, up }
//   grab(g, pile, i) -> the cards that can be lifted from i     fits(g, pile, i, to)     play(g, move) -> true if it was legal
//   deals(g) -> moves that are not a card on a pile             best(g, pile, i), won(g), progress(g) (never goes down)
//   hint(g) -> a move, null = the game is stuck, undefined = none found
// A move is [pile, i, to], or ['s'] to deal from the stock. A game is saved as its number and its list of moves, so undo has no limit.
(function (root) {
    'use strict';
    const SYM = { h: '♥', d: '♦', c: '♣', s: '♠' };
    const RANK = [null, 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const red = (c) => c.s === 'h' || c.s === 'd';

    /** The cards in the order they are dealt. Same arithmetic as the classic Windows FreeCell: the same number gives the same game. */
    function shuffled(cards, number) {
        const left = cards.slice(), out = [];
        let seed = number;
        while (left.length) {
            seed = (seed * 214013 + 2531011) % 2147483648;
            const j = Math.floor(seed / 65536) % left.length;
            out.push(left[j]);
            left[j] = left[left.length - 1]; left.pop();
        }
        return out;
    }

    const copy = (g) => ({ p: Object.fromEntries(Object.entries(g.p).map(([id, v]) => [id, v.slice()])) });

    /** Every legal move; among empty piles of the same kind only the first counts. */
    function moves(R, g) {
        const out = R.deals(g);
        for (const id in g.p) {
            for (let i = g.p[id].length - 1; i >= 0 && R.grab(g, id, i).length; i--) {
                const empty = new Set();
                for (const to in g.p) {
                    if (!R.fits(g, id, i, to)) continue;
                    if (!g.p[to].length) { if (empty.has(to[0])) continue; empty.add(to[0]); }
                    out.push([id, i, to]);
                }
            }
        }
        return out;
    }

    const keyOf = (g) => Object.entries(g.p).map(([id, v]) => id[0] + v.map((c) => c.s + c.r).join('')).sort().join('|');

    /** The shortest way to get any further (see progress), a list of moves: null = there is none, the game is stuck; undefined = not found within `max` tries. */
    function ahead(R, g, max) {
        const now = R.progress(g), seen = new Set([keyOf(g)]), todo = [{ g, way: [] }];
        let tries = 0;
        for (const s of todo) {
            for (const m of moves(R, s.g)) {
                if (++tries > max) return undefined;
                const next = copy(s.g), way = [...s.way, m];
                R.play(next, m);
                if (R.progress(next) > now) return way;
                const k = keyOf(next);
                if (!seen.has(k)) { seen.add(k); todo.push({ g: next, way }); }
            }
        }
        return null;
    }

    /** hint(g) made from find(g) -> list of moves, null or undefined: the way found once is followed by the next hints, so they never go back and forth. */
    function follow(R, find) {
        let plan = {};
        return (g) => {
            const known = plan[JSON.stringify(g.p)];
            if (known) return known;
            const way = find(g), s = copy(g);
            if (!way) return way;
            plan = {};
            for (const m of way) { plan[JSON.stringify(s.p)] = m; R.play(s, m); }
            return way[0];
        };
    }

    // ---------- drawing ----------
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    // Pip positions (x%, y%, upside-down) inside the card's centre box, as on real cards
    const PIPS = {
        2: [[50, 0], [50, 100, 1]],
        3: [[50, 0], [50, 50], [50, 100, 1]],
        4: [[0, 0], [100, 0], [0, 100, 1], [100, 100, 1]],
        5: [[0, 0], [100, 0], [50, 50], [0, 100, 1], [100, 100, 1]],
        6: [[0, 0], [100, 0], [0, 50], [100, 50], [0, 100, 1], [100, 100, 1]],
        7: [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [0, 100, 1], [100, 100, 1]],
        8: [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [50, 75, 1], [0, 100, 1], [100, 100, 1]],
        9: [[0, 0], [100, 0], [0, 33], [100, 33], [50, 50], [0, 67, 1], [100, 67, 1], [0, 100, 1], [100, 100, 1]],
        10: [[0, 0], [100, 0], [50, 17], [0, 33], [100, 33], [0, 67, 1], [100, 67, 1], [50, 83, 1], [0, 100, 1], [100, 100, 1]],
    };

    function cardEl(c) {
        const e = el('div', 'card-sol' + (c.up ? (red(c) ? ' up red' : ' up') : ' down'));
        if (!c.up) return e;
        const corner = (cls) => {
            const k = el('span', 'corner ' + cls);
            k.appendChild(el('b', null, RANK[c.r]));
            k.appendChild(el('i', null, SYM[c.s]));
            return k;
        };
        e.appendChild(corner('tl'));
        e.appendChild(corner('br'));
        e.appendChild(el('span', 'pip', SYM[c.s]));
        if (c.r === 1) e.appendChild(el('span', 'ace', SYM[c.s]));
        else if (c.r > 10) {
            const court = el('span', 'court');
            court.dataset.r = RANK[c.r];
            court.appendChild(el('b', null, RANK[c.r]));
            court.appendChild(el('i', null, SYM[c.s]));
            e.appendChild(court);
        } else {
            const box = el('span', 'pips');
            PIPS[c.r].forEach(([px, py, flip]) => {
                const p = el('span', flip ? 'flip' : '', SYM[c.s]);
                p.style.left = px + '%';
                p.style.top = py + '%';
                box.appendChild(p);
            });
            e.appendChild(box);
        }
        e.setAttribute('aria-label', RANK[c.r] + ' ' + SYM[c.s]);
        return e;
    }

    const clockText = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

    const api = { SYM, RANK, red, shuffled, copy, moves, keyOf, ahead, follow, cardEl, clockText };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.VBCarte = api;

    if (typeof VBI18N !== 'undefined') {   // Solitaire has its own texts (js/spia/i18n.js)
        VBI18N.add('it', {
            undo: 'Annulla', redo: 'Ripeti', hint: 'Aiuto', finish: 'Completa', new_game: 'Nuova', moves: 'Mosse', time: 'Tempo', again: 'Ricomincia questa partita', cancel: 'Chiudi',
            new_t: 'Nuova partita', new_d: 'La partita in corso si perde.', won_t: 'Hai vinto!', won_d: '{n} mosse in {t}. Un’altra?',
            stuck: 'Non restano mosse utili: annulla qualche mossa o ricomincia.', no_hint: 'Non trovo una mossa buona da qui: prova a farne o annullarne qualcuna.', h_move: 'Prova: {card} → {to}', h_deal: 'Prova: distribuisci dal mazzo',
            card: '{r} di {s}', on: '{card}, {pile}', r1: 'asso', r11: 'fante', r12: 'donna', r13: 're', s_h: 'cuori', s_d: 'quadri', s_c: 'fiori', s_s: 'picche',
            p_t: 'colonna {n}', p_c: 'cella {n}', p_f: 'base {n}', p_s: 'mazzo', empty: '{pile}, vuota',
        });
        VBI18N.add('en', {
            new_t: 'New game', new_d: 'The game in progress will be lost.', won_t: 'You won!', won_d: '{n} moves in {t}. Another one?',
            stuck: 'No useful moves left: undo a few moves or start again.', no_hint: 'I cannot find a good move from here: try to make or undo a few.', h_move: 'Try: {card} → {to}', h_deal: 'Try: deal from the stock',
            card: '{r} of {s}', on: '{card}, {pile}', r1: 'ace', r11: 'jack', r12: 'queen', r13: 'king', s_h: 'hearts', s_d: 'diamonds', s_c: 'clubs', s_s: 'spades',
            p_t: 'column {n}', p_c: 'cell {n}', p_f: 'foundation {n}', p_s: 'stock', empty: '{pile}, empty',
        });
    }

    // ---------- the table of Spider and FreeCell ----------
    /** ui: { key: where it is saved, first: options of the first game, valid(o), choose(answer, o) -> options of the next game, status(g, o) -> [text key, values],
     *  mark(pile) -> sign on an empty pile, blocked(g, move) -> text key that says why, finish(g) -> next move when the rest goes by itself } */
    api.table = function (R, ui) {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v);
        const board = $('board'), dlg = $('ct-dlg');
        const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
        let o, g, log = [], redo = [], ms = 0;
        let sel = null;                       // the picked cards: [pile, i]
        let cur = [R.rows[1][0], Infinity];   // where the keyboard is
        let note = null, press = null, last = null, geo = null, hintTimer = null, quiet = 0;

        const theme = read('sol_settings').theme;   // the table chosen in Solitaire
        if (['classic', 'neon', 'wood', 'night'].includes(theme)) document.documentElement.dataset.theme = theme;

        const save = () => { try { localStorage.setItem(ui.key, JSON.stringify({ o, log, ms })); } catch (e) { /* private mode */ } };
        const nodes = (id, i) => [...board.querySelectorAll(`[data-p="${id}"]`)].filter((n) => +n.dataset.i >= i);
        const pileName = (id) => T('p_' + id[0], { n: +id.slice(1) + 1 });
        const cardName = (c) => T('card', { r: [1, 11, 12, 13].includes(c.r) ? T('r' + c.r) : c.r, s: T('s_' + c.s) });

        /** Plays the list of moves on a fresh deal; a saved list that is not legal stops at the last good move. */
        function replay(list) {
            g = R.deal(o); log = [];
            for (const m of list) { if (!Array.isArray(m) || !R.play(g, m)) break; log.push(m); }
        }
        function begin(options) { o = options; redo = []; ms = 0; replay([]); changed(); }
        function changed() {
            sel = null; clearTimeout(hintTimer);
            note = !R.won(g) && ahead(R, g, 800) === null ? ['stuck'] : null;
            save(); draw();
        }
        function go(m) {
            if (R.won(g)) return false;
            if (!R.play(g, m)) { const why = ui.blocked && ui.blocked(g, m); if (why) { note = [why]; chrome(); } return false; }
            log.push(m); redo = []; changed();
            if (R.won(g)) { if (navigator.vibrate) navigator.vibrate([30, 60, 30]); ask(); }
            return true;
        }
        const auto = (id, i) => { const to = R.grab(g, id, i).length ? R.best(g, id, i) : null; return !!to && go([id, i, to]); };

        const ACT = {
            undo() { if (log.length && !R.won(g)) { redo.push(log[log.length - 1]); replay(log.slice(0, -1)); changed(); } },
            redo() { const m = redo.pop(), rest = redo; if (m && go(m)) { redo = rest; chrome(); } },
            hint() {
                if (R.won(g)) return;
                const m = R.hint(g);
                sel = null; draw();
                note = !m ? [m === null ? 'stuck' : 'no_hint'] : m[0] === 's' ? ['h_deal'] : ['h_move', { card: cardName(g.p[m[0]][m[1]]), to: pileName(m[2]) }];
                chrome();
                if (!m) return;
                nodes(m[0], m[0] === 's' ? 0 : m[1]).forEach((n) => n.classList.add('hint'));
                if (m[2]) nodes(m[2], g.p[m[2]].length - 1).forEach((n) => n.classList.add('hint'));
                clearTimeout(hintTimer);
                hintTimer = setTimeout(() => { board.querySelectorAll('.hint').forEach((n) => n.classList.remove('hint')); note = null; chrome(); }, 4000);
            },
            finish() { const m = ui.finish(g); if (m && go(m) && !R.won(g)) setTimeout(ACT.finish, 90); },
            new: () => ask(),
        };

        function ask() {
            const won = R.won(g);
            $('ct-title').textContent = T(won ? 'won_t' : 'new_t');
            $('ct-text').textContent = won ? T('won_d', { n: log.length, t: clockText(ms) }) : log.length ? T('new_d') : '';
            dlg.returnValue = '';
            if (!dlg.open) dlg.showModal();
        }
        dlg.addEventListener('close', () => { if (dlg.returnValue) begin(dlg.returnValue === 'again' ? o : ui.choose(dlg.returnValue, o)); });

        function chrome() {
            const won = R.won(g), end = !won && ui.finish && !!ui.finish(g);
            $('ct-moves').textContent = String(log.length);
            $('ct-time').textContent = clockText(ms);
            $('ct-msg').textContent = T(...(note || ui.status(g, o)));
            $('ct-msg').classList.toggle('warn', !!note && note[0] === 'stuck');
            document.querySelector('[data-act="undo"]').disabled = !log.length || won;
            document.querySelector('[data-act="redo"]').disabled = !redo.length || won;
            document.querySelector('[data-act="hint"]').hidden = end;
            const f = document.querySelector('[data-act="finish"]');
            if (f) f.hidden = !end;
        }

        function draw() {
            const focused = board.contains(document.activeElement), n = R.rows[1].length;
            const W = Math.min(board.clientWidth, 1000), H = board.clientHeight, gap = W < 420 ? 2 : W < 760 ? 5 : 12;
            const cw = Math.max(28, Math.floor(Math.min((W - (n - 1) * gap) / n, H / 4.6 / 1.42))), ch = Math.round(cw * 1.42);
            const x0 = (board.clientWidth - n * cw - (n - 1) * gap) / 2, top = ch + (W < 420 ? 8 : 16);
            geo = { cw, ch, gap, x0, top, H };
            board.style.setProperty('--cw', cw + 'px');
            const tiny = cw < 60;   // narrow cards: a big number and one suit
            board.classList.toggle('tiny', tiny);
            if (press) { clearTimeout(press.timer); press = null; }
            board.replaceChildren();
            const [cp, ci] = cur, first = g.p[cp].findIndex((c) => c.up);
            cur = [cp, Math.max(first, 0, Math.min(ci, g.p[cp].length - 1))];
            const put = (node, id, i, x, y, label) => {
                node.style.cssText = `left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;z-index:${i + 1}`;
                node.dataset.p = id; node.dataset.i = i;
                if (label) { node.setAttribute('role', 'button'); node.setAttribute('aria-label', label); node.tabIndex = id === cur[0] && i === cur[1] ? 0 : -1; }
                else node.setAttribute('aria-hidden', 'true');
                board.append(node);
            };
            R.rows.forEach((ids, row) => ids.forEach((id, k) => {
                if (!id) return;
                const pile = g.p[id], x = x0 + k * (cw + gap), name = pileName(id);
                put(el('div', 'slot', ui.mark(id)), id, 0, x, row * top, pile.length ? '' : T('empty', { pile: name }));
                const downs = row ? pile.filter((c) => !c.up).length : 0, ups = pile.length - downs - 1;
                let od = ch * 0.13, ou = ch * (tiny ? 0.5 : 0.3);
                const f = (H - top - ch - 4) / Math.max(1, downs * od + ups * ou);
                if (f < 1) { od *= f; ou *= f; }
                let y = row * top;
                pile.forEach((c, i) => {
                    if (!row && i < pile.length - 2) return;   // the top row shows the last card and, while it is dragged, the one under it
                    const last2 = row || i === pile.length - 1;
                    put(cardEl(c), id, i, x, y, last2 && (c.up || id === 's') ? (c.up ? T('on', { card: cardName(c), pile: name }) : name) : '');
                    if (row) y += c.up ? ou : od;
                });
                if (id === 's' && pile.length) board.lastChild.append(el('span', 'ct-left', String(Math.ceil(pile.length / 10))));
            }));
            if (sel) nodes(...sel).forEach((e) => e.classList.add('picked'));
            if (focused) focus();
            chrome();
        }
        const focus = () => { const n = board.querySelector('[tabindex="0"]'); if (n) n.focus({ preventScroll: true }); };

        // ---------- tap and drag ----------
        /** Finger: a tap plays the best move. Mouse and keyboard: pick, then the pile; twice on the same card plays the best move. */
        function tap(id, i, finger) {
            cur = [id, i];
            if (id === 's') { sel = null; if (!go(['s'])) draw(); return; }
            const twice = last && last.k === id + ':' + i && Date.now() - last.t < 450;
            last = { k: id + ':' + i, t: Date.now() };
            const was = sel, same = was && was[0] === id && was[1] === i;
            if (was && !same && was[0] !== id && go([...was, id])) return;
            sel = null;
            if ((twice || (finger && !was)) && auto(id, i)) return;
            const can = R.grab(g, id, i).length > 0;
            if (can && !same && !finger) sel = [id, i];
            const keep = note; draw();
            if (keep && keep !== note) { note = keep; chrome(); }
            if (!can || (finger && !was)) nodes(id, i).forEach((n) => n.classList.add('shake'));
        }

        board.addEventListener('pointerdown', (e) => {
            if (e.button > 0 || !geo) return;
            const n = e.target.closest('[data-p]');
            let id = n && n.dataset.p, i = n ? +n.dataset.i : 0;
            if (!n) {   // under the last card of a column: that column
                const r = board.getBoundingClientRect();
                id = e.clientY - r.top > geo.top ? R.rows[1][Math.floor((e.clientX - r.left - geo.x0) / (geo.cw + geo.gap))] : null;
                if (!id) { if (sel) { sel = null; draw(); } return; }
                i = Math.max(0, g.p[id].length - 1);
            }
            press = { id, i, x: e.clientX, y: e.clientY, finger: e.pointerType !== 'mouse', nodes: null };
            press.timer = setTimeout(() => {   // held down: pick it, then tap where it goes
                if (!press || press.nodes || !R.grab(g, id, i).length) return;
                press = null; quiet = Date.now(); sel = [id, i]; cur = [id, i];
                if (navigator.vibrate) navigator.vibrate(15);
                draw();
            }, 450);
        });
        /** The pile where the dragged cards would land: the legal one they cover most. */
        function target(dx, dy) {
            const c = press.nodes[0], x = parseFloat(c.style.left) + dx, y = parseFloat(c.style.top) + dy;
            let best = null, most = 0;
            R.rows.forEach((ids, row) => ids.forEach((id, k) => {
                if (!id || !R.fits(g, press.id, press.i, id)) return;
                const w = geo.cw - Math.abs(x - geo.x0 - k * (geo.cw + geo.gap));
                const h = Math.min(y + geo.ch, row ? geo.H : geo.ch) - Math.max(y, row ? geo.top : 0);
                if (w > 0 && h > 0 && w * h > most) { most = w * h; best = id; }
            }));
            return best;
        }
        window.addEventListener('pointermove', (e) => {
            if (!press) return;
            const dx = e.clientX - press.x, dy = e.clientY - press.y;
            if (!press.nodes) {
                if (Math.hypot(dx, dy) < 8 || !R.grab(g, press.id, press.i).length) return;
                clearTimeout(press.timer);
                press.nodes = nodes(press.id, press.i).filter((n) => n.classList.contains('card-sol'));
                press.nodes.forEach((n, k) => { n.classList.add('dragging'); n.style.zIndex = 1000 + k; });
            }
            press.nodes.forEach((n) => { n.style.transform = `translate(${dx}px, ${dy}px)`; });
            board.querySelectorAll('.drop-ok').forEach((n) => n.classList.remove('drop-ok'));
            const to = target(dx, dy);
            if (to) nodes(to, g.p[to].length - 1).forEach((n) => n.classList.add('drop-ok'));
        }, { passive: true });
        window.addEventListener('pointerup', (e) => {
            if (!press) return;
            const p = press;
            clearTimeout(p.timer); quiet = Date.now();
            if (!p.nodes) { press = null; tap(p.id, p.i, p.finger); return; }
            const to = target(e.clientX - p.x, e.clientY - p.y);
            press = null; sel = null; cur = [to || p.id, Infinity];
            if (!to || !go([p.id, p.i, to])) draw();   // not a legal place: back where it was
        });
        window.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.timer); press = null; draw(); } });
        board.addEventListener('contextmenu', (e) => e.preventDefault());
        board.addEventListener('click', (e) => {   // a click without a pointer: screen readers
            const n = e.detail === 0 && Date.now() - quiet > 500 && e.target.closest('[data-p]');
            if (n) tap(n.dataset.p, +n.dataset.i, false);
        });

        // ---------- keyboard ----------
        function step(dx, dy) {
            let [id, i] = cur;
            let row = R.rows[1].includes(id) ? 1 : 0, k = R.rows[row].indexOf(id);
            if (dx) { const n = R.rows[row].length; do k = (k + dx + n) % n; while (!R.rows[row][k]); i = Infinity; }
            else if (row && (dy > 0 || i > Math.max(0, g.p[id].findIndex((c) => c.up)))) i += dy;
            else if (dy < 0 && row) { row = 0; if (!R.rows[0][k]) k++; i = Infinity; }
            else if (dy > 0) { row = 1; i = -1; }
            cur = [R.rows[row][k], i];
            draw(); focus();
        }
        document.addEventListener('keydown', (e) => {
            if (dlg.open || e.altKey) return;
            const k = e.key.toLowerCase(), here = board.contains(e.target);
            if (e.ctrlKey || e.metaKey) {
                const a = k === 'z' && !e.shiftKey ? 'undo' : k === 'y' || k === 'z' ? 'redo' : null;
                if (a) { e.preventDefault(); ACT[a](); }
                return;
            }
            const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
            if (d && (here || e.target === document.body)) { e.preventDefault(); step(...d); }
            else if (here && (k === 'enter' || k === ' ')) { e.preventDefault(); if (!e.repeat) tap(cur[0], cur[1], false); }
            else if (k === 'escape') { if (sel) { sel = null; draw(); } }
            else if (k === 'u') ACT.undo();
            else if (k === 'h') ACT.hint();
            else if (k === 'n') { e.preventDefault(); ACT.new(); }
            else if (k === 'd' && g.p.s) { if (!go(['s'])) draw(); }
        });

        document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => ACT[b.dataset.act]()));
        window.addEventListener('resize', () => draw());
        window.addEventListener('vb-lang', () => draw());
        window.addEventListener('pagehide', save);
        setInterval(() => { if (log.length && !R.won(g) && !document.hidden && !dlg.open) { ms += 1000; $('ct-time').textContent = clockText(ms); } }, 1000);

        const old = read(ui.key);
        if (old.o && ui.valid(old.o) && Array.isArray(old.log)) { o = old.o; ms = Math.max(0, +old.ms || 0); replay(old.log); changed(); } else begin(ui.first());
    };
})(typeof window !== 'undefined' ? window : globalThis);
