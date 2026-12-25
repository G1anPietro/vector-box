// js/scacchi-campo.js — the chessboard on the screen, shared by the chess problems (js/scacchi.js), the chess page (js/scacchiera/) and the table for two (js/tavolo/game.js): the pieces,
// tap, drag, keyboard, the choice of the promoted piece, marks and arrows. The rules are in scacchi-regole.js; it needs i18n.js, or words(fn) on a page with other texts.
//   const field = ScacchiCampo.make(host, { side: () => 'w' | 'b' | '' (who may move now), onMove: (move) => {} });
//   field.show({ pos, flip, last: [squares], bad: [squares], hint: [squares], arrows: [[from, to], ...], badge: [square, text, class] });
(function (root) {
    'use strict';
    const R = root.Scacchi, NS = 'http://www.w3.org/2000/svg';
    let T = (k, v) => VBLang.t(k, v);
    const add = (lang, texts) => { if (typeof VBI18N !== 'undefined') VBI18N.add(lang, texts); };
    add('it', {
        board: 'Scacchiera', promo: 'Il pedone diventa', c_empty: 'vuota', c_piece: '{p} {s}', c_sel: 'scelto', c_can: 'puoi andare qui', w: 'bianco', b: 'nero', wf: 'bianca', bf: 'nera',
        p: 'pedone', n: 'cavallo', bi: 'alfiere', r: 'torre', q: 'donna', k: 're',
    });
    add('en', {
        board: 'Chessboard', promo: 'The pawn becomes', c_empty: 'empty', c_piece: '{s} {p}', c_sel: 'chosen', c_can: 'you can go here', w: 'white', b: 'black', wf: 'white', bf: 'black',
        p: 'pawn', n: 'knight', bi: 'bishop', r: 'rook', q: 'queen', k: 'king',
    });

    // the pieces, drawn for this site (45 x 45)
    const SHAPES = {
        p: 'M22.5 9a6 6 0 0 1 4.3 10.2l2.7 1.8v2.5h-3.3c.4 5 2.8 8 5.3 11H13.5c2.5-3 4.9-6 5.3-11h-3.3V21l2.7-1.8A6 6 0 0 1 22.5 9zM11 36.5h23V40H11z',
        r: 'M11.5 8.5h5V12h3.5V8.5h5V12h3.5V8.5h5V16l-3.5 3v11.5l3 4h-21l3-4V19l-3.5-3zM10 36.5h25V40H10z',
        n: 'M21 5.5l3.5 4c8 2 11.5 9 10.5 25H15c0-7 6.5-9.5 7-14.5-2.5 1.5-4.5 2.5-6 5-1 1.5-4.5.5-5-1.5-.5-2 .5-3.5 2-5.5 1.5-4 3-6.5 7-9zM10.5 36.5h25V40h-25z',
        b: 'M22.5 4.5a2.8 2.8 0 0 1 1.7 5c5.3 3.7 8.8 8.5 6.8 14-.7 1.8-1.8 3-3 4l2.5 7h-16l2.5-7c-1.2-1-2.3-2.2-3-4-2-5.5 1.5-10.3 6.8-14a2.8 2.8 0 0 1 1.7-5zM10 36.5h25V40H10z',
        q: 'M8 12.5l6 10 1.5-13.5 5 12L22.5 6l2 15 5-12L31 22.5l6-10-4.5 22h-20zM10 36.5h25V40H10z',
        k: 'M20.8 4h3.4v3H27v3.2h-2.8v3.3c6-3 13.3-.5 12.3 6.5-.7 5-5 8-5.5 14.5H14c-.5-6.5-4.8-9.5-5.5-14.5-1-7 6.3-9.5 12.3-6.5v-3.3H18V7h2.8zM10 36.5h25V40H10z',
    };
    const LINES = { n: 'M18.5 14.5v.1', b: 'M22.5 14v8M18.5 18h8', k: 'M22.5 17v13', r: 'M15 19h15M15 30.5h15' };
    const kindName = (p) => T(p.toLowerCase() === 'b' ? 'bi' : p.toLowerCase());
    const pieceName = (p) => T('c_piece', { p: kindName(p), s: T(R.colour(p) + ('rq'.includes(p.toLowerCase()) ? 'f' : '')) });   // in Italian a rook and a queen are feminine
    const node = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
    function piece(p) {
        const k = p.toLowerCase(), svg = node('svg', { viewBox: '0 0 45 45', class: 'sc-p ' + R.colour(p), 'aria-hidden': 'true' });
        svg.append(node('path', { d: SHAPES[k] }));
        if (LINES[k]) svg.append(node('path', { d: LINES[k], class: 'l' }));
        return svg;
    }

    function make(host, { side, onMove }) {
        let v = null, sel = -1, cur = 60, drag = null;
        const board = document.createElement('div'), promo = document.createElement('div'), lines = node('svg', { viewBox: '0 0 8 8', class: 'sc-arrows', 'aria-hidden': 'true' });
        board.className = 'sc-board'; board.setAttribute('role', 'group');
        promo.className = 'sc-promo'; promo.hidden = true; promo.setAttribute('role', 'group');
        const cells = [...Array(64).keys()].map((d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sc-cell'; b.id = 'sc-c' + d; b.dataset.d = String(d); board.append(b); return b; });
        board.append(lines); host.replaceChildren(board, promo);

        const place = (c) => (v && v.flip ? 63 - c : c);           // the square shown in a place of the board, and the other way round
        const mine = (c) => v && v.pos.b[c] !== '' && R.colour(v.pos.b[c]) === side() && v.pos.turn === side();
        const can = () => !!v && side() === v.pos.turn;

        function arrow([from, to], kind) {
            const xy = (c) => [(place(c) & 7) + 0.5, (place(c) >> 3) + 0.5], [x1, y1] = xy(from), [x2, y2] = xy(to), long = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / long, dy = (y2 - y1) / long;
            const end = [x2 - dx * 0.35, y2 - dy * 0.35], w = 0.22;
            return node('path', { class: kind || '', d: `M${x1} ${y1}L${end}M${end[0] - dy * w} ${end[1] + dx * w}L${x2} ${y2}L${end[0] + dy * w} ${end[1] - dx * w}Z` });
        }
        function paint() {
            board.setAttribute('aria-label', T('board'));
            if (!v) return;
            const goes = sel < 0 ? [] : R.moves(v.pos).filter((m) => m.from === sel).map((m) => m.to), has = (list, c) => !!list && list.includes(c);
            const check = R.inCheck(v.pos) ? v.pos.b.indexOf(v.pos.turn === 'w' ? 'K' : 'k') : -1;
            cells.forEach((b, d) => {
                const c = place(d), p = v.pos.b[c], go = goes.includes(c);
                b.className = 'sc-cell' + (((c >> 3) + c) & 1 ? ' dark' : '') + (has(v.last, c) ? ' last' : '') + (c === check ? ' check' : '') + (c === sel ? ' sel' : '') + (go ? (p ? ' take' : ' go') : '')
                    + (has(v.bad, c) ? ' bad' : '') + (has(v.hint, c) ? ' hint' : '');
                b.replaceChildren(); if (p) b.append(piece(p));
                if (v.badge && v.badge[0] === c) { const s = document.createElement('span'); s.className = 'sc-badge ' + v.badge[2]; s.textContent = v.badge[1]; b.append(s); }
                if (d > 55) b.dataset.f = R.name(c)[0]; if (d % 8 === 0) b.dataset.r = R.name(c)[1];
                b.tabIndex = d === cur ? 0 : -1;
                b.setAttribute('aria-label', [R.name(c), p ? pieceName(p) : T('c_empty'), c === sel ? T('c_sel') : '', go ? T('c_can') : ''].filter(Boolean).join(', '));
            });
            lines.replaceChildren(...(v.arrows || []).map((a) => arrow(a, a[2])));
        }
        const drop = () => { sel = -1; drag = null; promo.hidden = true; };

        function tryMove(from, to) {
            const list = R.moves(v.pos).filter((m) => m.from === from && m.to === to), pos = v.pos;
            sel = -1;
            if (!list.length) { paint(); return; }
            if (list.length === 1) { onMove(list[0]); return; }
            const p = document.createElement('p'), row = document.createElement('div');   // a pawn on the last row: which piece?
            p.textContent = T('promo'); promo.setAttribute('aria-label', T('promo'));
            row.append(...list.map((m) => {
                const b = document.createElement('button'), c = pos.turn === 'w' ? m.promo.toUpperCase() : m.promo;
                b.type = 'button'; b.setAttribute('aria-label', kindName(c)); b.append(piece(c));
                b.addEventListener('click', () => { promo.hidden = true; if (can() && v.pos === pos) onMove(m); });
                return b;
            }));
            promo.replaceChildren(p, row); promo.hidden = false; paint(); row.firstChild.focus();
        }
        /** A tap or Enter on a square: choose a piece, or move the chosen one there. */
        function tap(c, was = sel) {
            if (!can()) return;
            v.bad = null; promo.hidden = true;
            if (mine(c)) sel = c === was ? -1 : c;
            else if (sel >= 0) { tryMove(sel, c); return; }
            paint();
        }

        const squareAt = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.sc-cell'); return b && board.contains(b) ? place(+b.dataset.d) : -1; };
        board.addEventListener('pointerdown', (e) => {
            const c = squareAt(e);
            if (c < 0 || !can() || drag || e.button) return;
            e.preventDefault(); cur = place(c); cells[cur].focus({ preventScroll: true });
            drag = { id: e.pointerId, from: c, was: sel, x: e.clientX, y: e.clientY, moved: false };
            if (mine(c)) { sel = c; v.bad = null; promo.hidden = true; paint(); }
        });
        window.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.id || sel !== drag.from) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (Math.hypot(dx, dy) > 6) drag.moved = true;
            const svg = drag.moved && cells[place(drag.from)].firstChild;
            if (svg) { svg.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`; svg.parentNode.classList.add('drag'); }
        });
        window.addEventListener('pointerup', (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            const d = drag, c = squareAt(e); drag = null;
            if (!can()) return;
            if (!d.moved) tap(d.from, d.was);
            else if (c === d.from || c < 0) paint();
            else tryMove(d.from, c);
        });
        window.addEventListener('pointercancel', () => { drag = null; paint(); });
        board.addEventListener('click', (e) => { const b = e.target.closest('.sc-cell'); if (b && e.detail === 0) { cur = +b.dataset.d; tap(place(cur)); } });   // Enter, Space or a screen reader: no pointer behind it
        board.addEventListener('keydown', (e) => {
            const to = { ArrowLeft: cur % 8 ? cur - 1 : -1, ArrowRight: cur % 8 < 7 ? cur + 1 : -1, ArrowUp: cur - 8, ArrowDown: cur + 8 }[e.key];
            if (to === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
            e.preventDefault(); e.stopPropagation();
            if (to >= 0 && to < 64) { cells[cur].tabIndex = -1; cur = to; cells[cur].tabIndex = 0; cells[cur].focus({ preventScroll: true }); }
        });
        window.addEventListener('vb-lang', paint);
        paint();
        return {
            /** Draws a position; another position (or `clean`) forgets the chosen piece. */
            show(next, clean) { if (clean || !v || next.pos !== v.pos) { if (drag && drag.moved) drag = null; drop(); } v = next; paint(); },
            focus() { cells[cur].focus({ preventScroll: true }); },
        };
    }
    root.ScacchiCampo = { make, piece, pieceName, words: (fn) => { T = fn; } };
})(window);
