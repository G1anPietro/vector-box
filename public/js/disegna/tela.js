// public/js/disegna/tela.js — the sheet of "Draw and guess": strokes to and from short texts, and the canvas that shows them. Used by the phones
// (js/disegna/game.js, js/telefono/game.js) and by the television (js/tv.js); the server checks the same format (disegnaCleanOps in api/disegna_lib.php).
// A sheet is 1024 x 1024. One operation is [stroke id, colour, thickness, points], "u" (undo the last stroke) or "c" (clear). Points: "_" and four
// characters for an absolute place, two characters for a step of at most 31 from the point before. Every piece starts from an absolute place.
(() => {
    'use strict';
    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-';
    const SIDE = 1024;
    const COLORS = ['#ffffff', '#1b1b1f', '#d62f2f', '#f08a1c', '#f5cf1b', '#2f9e44', '#1f6fd6', '#7b3fb5', '#8a5a33'];   // 0 is the paper (the rubber); the same by day and by night
    const SIZES = [7, 18, 44];

    function encode(points) {
        let s = '', x = null, y = null;
        for (const [a, b] of points) {
            const dx = a - x, dy = b - y;
            s += x !== null && Math.abs(dx) <= 31 && Math.abs(dy) <= 31 ? ABC[dx + 31] + ABC[dy + 31] : '_' + ABC[a >> 6] + ABC[a & 63] + ABC[b >> 6] + ABC[b & 63];
            x = a; y = b;
        }
        return s;
    }
    function decode(s) {
        const out = [], n = (i) => ABC.indexOf(s[i]);
        let x = 0, y = 0;
        for (let i = 0; i < s.length;) {
            if (s[i] === '_') { x = n(i + 1) * 64 + n(i + 2); y = n(i + 3) * 64 + n(i + 4); i += 5; } else { x += n(i) - 31; y += n(i + 1) - 31; i += 2; }
            out.push([x, y]);
        }
        return out;
    }

    /** A sheet: { el (the canvas), apply(ops), clear(), strokes }. */
    function create() {
        const el = document.createElement('canvas');
        el.width = el.height = SIDE;
        el.className = 'tela';
        const ctx = el.getContext('2d');
        ctx.lineCap = ctx.lineJoin = 'round';
        let strokes = [];
        const paper = () => { ctx.fillStyle = COLORS[0]; ctx.fillRect(0, 0, SIDE, SIDE); };
        function line(st, from) {
            const p = st.points;
            ctx.strokeStyle = COLORS[st.color];
            ctx.lineWidth = SIZES[st.size];
            ctx.beginPath();
            ctx.moveTo(p[from][0], p[from][1]);
            for (let i = from; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);   // the first one onto itself: a tap is a dot
            ctx.stroke();
        }
        function clear() { strokes = []; paper(); }
        function apply(ops) {
            for (const op of ops) {
                if (op === 'c') clear();
                else if (op === 'u') { strokes.pop(); paper(); strokes.forEach((s) => line(s, 0)); }
                else {
                    const [id, color, size, text] = op;
                    let st = strokes[strokes.length - 1];
                    if (!st || st.id !== id) { st = { id, color, size, points: [] }; strokes.push(st); }
                    const from = Math.max(0, st.points.length - 1);
                    st.points.push(...decode(text));
                    line(st, from);
                }
            }
        }
        clear();
        return { el, apply, clear, get strokes() { return strokes; } };
    }

    /**
     * The finger on a sheet. core(): the C of js/spia/app.js; may(): this phone may draw now; piece(stroke, points): a piece was drawn;
     * act('u' | 'c'): undo or clear was pressed. Returns the row of tools (texts: di_* of js/disegna/texts.js).
     */
    function pen(sheet, core, { may, piece, act }) {
        const now = { color: 1, size: 1 };
        let stroke = null;
        function place(e) {
            const r = sheet.el.getBoundingClientRect(), k = SIDE / r.width;
            const at = (v) => Math.max(0, Math.min(SIDE - 1, Math.round(v * k)));
            return [at(e.clientX - r.left), at(e.clientY - r.top)];
        }
        function mark(points) {
            sheet.apply([[stroke.id, stroke.color, stroke.size, encode(points)]]);
            piece(stroke, points);
            stroke.last = points[points.length - 1];
        }
        sheet.el.addEventListener('pointerdown', (e) => {
            if (stroke || e.button > 0 || !may()) return;
            e.preventDefault();
            try { sheet.el.setPointerCapture(e.pointerId); } catch (err) { /* the finger is already up */ }
            core().ui.holding = true;   // app.js does not redraw the page under a finger
            stroke = { id: 1 + (sheet.strokes.length ? sheet.strokes[sheet.strokes.length - 1].id : 0), pointer: e.pointerId, ...now };
            mark([place(e)]);
        });
        sheet.el.addEventListener('pointermove', (e) => {
            if (!stroke || e.pointerId !== stroke.pointer) return;
            const points = [];
            let [x, y] = stroke.last;
            for (const ev of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) {
                const p = place(ev);
                if (Math.hypot(p[0] - x, p[1] - y) < 5) continue;   // closer than that nobody sees the difference
                points.push(p); [x, y] = p;
            }
            if (points.length) mark(points);
        });
        const lift = (e) => { if (stroke && e.pointerId === stroke.pointer) { stroke = null; core().ui.holding = false; core().scheduleRender(); } };
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sheet.el.addEventListener(ev, lift);

        return function tools() {
            const { h, t, askConfirm } = core();
            const group = (key, names, cls, face) => h('div', { class: 'di-' + cls, role: 'group', 'aria-label': t(key) }, t(names).split('|').map((label, v) => h('button', {
                class: `di-tool ${cls}${v}`, title: label, 'aria-label': label, 'aria-pressed': String(now[cls] === v), onclick: (e) => {
                    now[cls] = v;
                    e.currentTarget.closest('.di-tools').querySelectorAll(`.di-tool[class*="${cls}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
                } }, face(v))));
            const dot = (style) => h('span', { class: 'di-dot', style, 'aria-hidden': 'true' });
            return h('div', { class: 'di-tools' },
                group('di_color', 'di_colors', 'color', (v) => dot(`background:${COLORS[v]}`)),
                h('div', { class: 'di-row' },
                    group('di_size', 'di_sizes', 'size', (v) => dot(`width:${8 + v * 8}px;height:${8 + v * 8}px`)),
                    h('button', { class: 'btn small', onclick: () => { if (sheet.strokes.length) { sheet.apply(['u']); act('u'); } } }, t('di_undo')),
                    h('button', { class: 'btn small', onclick: () => askConfirm(t('di_clear_q'), t('di_clear'), () => { sheet.clear(); act('c'); }, true) }, t('di_clear'))));
        };
    }

    /** A finished drawing (strokes only, no undo or clear) as an svg: many on a page weigh much less than as many canvases. */
    function picture(ops, label) {
        const NS = 'http://www.w3.org/2000/svg', el = document.createElementNS(NS, 'svg');
        for (const [k, v] of Object.entries({ viewBox: `0 0 ${SIDE} ${SIDE}`, class: 'tela', role: 'img', 'aria-label': label })) el.setAttribute(k, v);
        el.style.background = COLORS[0];
        for (const [, color, size, text] of ops) {
            const line = document.createElementNS(NS, 'path'), p = decode(text);
            const at = { d: 'M' + p.concat(p.length === 1 ? p : []).map((x) => x.join(' ')).join('L'), stroke: COLORS[color], 'stroke-width': SIZES[size], 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' };
            for (const [k, v] of Object.entries(at)) line.setAttribute(k, v);
            el.append(line);
        }
        return el;
    }

    const api = { SIDE, COLORS, SIZES, encode, decode, create, pen, picture };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    window.DisegnaTela = api;
})();
