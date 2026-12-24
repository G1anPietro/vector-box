// public/js/disegna/tela.js — the sheet of "Draw and guess": strokes to and from short texts, and the canvas that shows them. Used by the phones
// (js/disegna/game.js) and by the television (js/tv.js); the server checks the same format (disegnaCleanOps in api/disegna_lib.php).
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

    const api = { SIDE, COLORS, SIZES, encode, decode, create };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    window.DisegnaTela = api;
})();
