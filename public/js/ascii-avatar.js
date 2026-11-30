// js/ascii-avatar.js — every account gets a small avatar drawn with characters, always the same for the same name (mirrored left/right, like a face or a creature).
// asciiAvatar(name) -> { text, hue }.  Elements with data-ascii-avatar="name" are filled in automatically (Account page); /whois uses the function.
(function (root) {
    'use strict';
    const RAMP = ' .:-=+*#%@';
    function asciiAvatar(name, cols, rows) {
        cols = cols || 12; rows = rows || 6;
        let h = 2166136261 >>> 0;                                      // FNV-1a of the lowercase name: "Alice" and "alice" are the same person
        for (const ch of String(name).toLowerCase()) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
        let x = h || 1;                                                // xorshift32: the same numbers every time for the same name
        const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
        const half = cols / 2, lines = [];
        for (let r = 0; r < rows; r++) {
            let left = '';
            for (let c = 0; c < half; c++) {
                const wx = 0.3 + 0.7 * (c / (half - 1));               // denser towards the middle line
                const wy = 0.45 + 0.55 * (1 - Math.abs(r - (rows - 1) / 2) / (rows / 2));
                left += RAMP[Math.min(RAMP.length - 1, Math.floor(Math.pow(rnd() * wx * wy * 1.6, 0.8) * RAMP.length))];
            }
            lines.push(left + left.split('').reverse().join(''));
        }
        return { text: lines.join('\n'), hue: h % 360 };
    }
    function fill(scope) {
        (scope || document).querySelectorAll('[data-ascii-avatar]').forEach((n) => {
            const a = asciiAvatar(n.dataset.asciiAvatar);
            n.textContent = a.text; n.style.color = 'hsl(' + a.hue + ' 70% 65%)';
        });
    }
    root.asciiAvatar = asciiAvatar;
    if (typeof module !== 'undefined' && module.exports) module.exports = { asciiAvatar };
    else if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fill()); else fill(); }
})(typeof window !== 'undefined' ? window : globalThis);
