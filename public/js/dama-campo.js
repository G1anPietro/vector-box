// js/dama-campo.js — the boards of the games for two: a grid of squares you can move on with the arrows, and on top of it the draughts board.
// Shared by pages/dama.html (js/dama.js) and pages/tavolo.html (js/tavolo/game.js). Both redraw everything after each change;
// `u` is their small state that survives a redraw: { tab: square with the Tab stop, path: squares touched so far, why: message key }.
(function (root) {
    'use strict';
    /** cells: [{ cls, label, text, off, tap }]. A cell without a label is only drawn; `off` = it can be reached but does nothing now. */
    function grid(id, cols, cells, u, label) {
        const box = document.createElement('div');
        box.className = 'gr'; box.id = id;
        box.style.setProperty('--cols', cols);
        box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
        const live = cells.map((c, i) => (c.label && c.tap ? i : -1)).filter((i) => i >= 0);
        const stop = live.includes(u.tab) ? u.tab : live[0];
        // the next square in a direction; on a draughts board the light squares are skipped
        const ways = { ArrowLeft: [-1, -2], ArrowRight: [1, 2], ArrowUp: [-cols, 1 - cols, -1 - cols], ArrowDown: [cols, cols - 1, cols + 1] };
        cells.forEach((c, i) => {
            const el = document.createElement(c.label && c.tap ? 'button' : 'span');
            el.className = c.cls || '';
            if (c.text) el.textContent = c.text;
            if (c.label && c.tap) {
                el.type = 'button'; el.id = `${id}-${i}`; el.tabIndex = i === stop ? 0 : -1;
                el.setAttribute('aria-label', c.label);
                if (c.off) el.setAttribute('aria-disabled', 'true');
                el.addEventListener('click', () => { u.tab = i; if (!c.off) c.tap(); });
                el.addEventListener('keydown', (e) => {
                    if (!ways[e.key]) return;
                    e.preventDefault();
                    const across = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
                    const to = ways[e.key].map((d) => i + d).find((n) => live.includes(n) && (!across || Math.floor(n / cols) === Math.floor(i / cols)));
                    if (to === undefined) return;
                    const next = document.getElementById(`${id}-${to}`);
                    u.tab = to; el.tabIndex = -1; next.tabIndex = 0; next.focus();
                });
            } else if (c.label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', c.label); }
            box.append(el);
        });
        return box;
    }

    /**
     * The draughts board. o: { b, turn, can (the player here may move now), flip (black at the bottom), last (path), label, name(piece or '.', square number) }.
     * Tap a piece, then where it goes; with only one way to go on the rest of a capture is played by itself.
     * on.move(path) = a whole legal move; on.redraw() = something to show again (u.why says why a piece cannot move).
     */
    function draughts(id, o, u, on) {
        const D = root.Dama, moves = o.can ? D.legal(o.b, o.turn) : [];
        const fits = (path) => moves.filter((m) => path.every((c, i) => m.path[i] === c));
        if (!u.path || !fits(u.path).length) u.path = [];
        const at = u.path.length, chosen = at ? fits(u.path) : [];
        const goals = new Set(chosen.map((m) => m.path[at]));
        const must = moves.length && moves[0].taken.length ? new Set(moves.map((m) => m.path[0])) : new Set();
        const b = Array.from(o.b), gone = new Set(at > 1 ? chosen[0].taken.slice(0, at - 1) : []);
        if (at > 1) { const p = b[u.path[0]]; b[u.path[0]] = '.'; b[u.path[at - 1]] = p; }   // half way through a capture
        const tap = (c) => {
            u.why = null;
            if (goals.has(c)) {
                const next = [...u.path, c], left = fits(next);
                if (left.length === 1) { u.path = []; on.move(left[0].path); return; }
                u.path = next;
            } else if (at < 2 && c !== u.path[0] && D.isOf(o.b[c], o.turn)) {
                u.path = [c];
                if (!fits(u.path).length) { u.path = []; u.why = D.whyNot(o.b, o.turn, c); }
            } else u.path = [];
            on.redraw();
        };
        if (u.tab === undefined && moves.length) u.tab = o.flip ? 63 - moves[0].path[0] : moves[0].path[0];   // Tab lands on a piece that can move, not on the first square
        const cells = [];
        for (let i = 0; i < 64; i++) {
            const c = o.flip ? 63 - i : i, p = b[c];
            if (((c >> 3) + (c & 7)) % 2) { cells.push({ cls: 'dm-c' }); continue; }
            cells.push({
                cls: 'dm-c dark' + (p !== '.' ? ` p ${p.toLowerCase()}${D.isKing(p) ? ' king' : ''}` : '') + (gone.has(c) ? ' gone' : '') + (goals.has(c) ? ' goal' : '')
                    + (at && c === u.path[at - 1] ? ' on' : '') + (!at && must.has(c) ? ' must' : '') + (!at && o.last && o.last.includes(c) ? ' last' : ''),
                label: o.name(p, (c >> 1) + 1, goals.has(c)), off: !o.can, tap: () => tap(c),
            });
        }
        return grid(id, 8, o.still ? cells.map((c) => ({ cls: c.cls })) : cells, u, o.label);
    }

    root.Campo = { grid, draughts };
})(window);
