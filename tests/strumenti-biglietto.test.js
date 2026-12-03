// Business card tool: the pure parts of public/js/strumenti/biglietto.js (field cleaning, what the QR holds, print layout, QR matrix).
const test = require('node:test');
const assert = require('node:assert/strict');
const b = require('../public/js/strumenti/biglietto.js');
const lib = require('../public/js/vendor/qrcode.js');

test('clean: one line per field, control characters out, capped by code point, unknown theme -> neon', () => {
    const f = b.clean({ name: '  Ada\nRossi\t ', role: 'x'.repeat(200), c0: '😀'.repeat(70), theme: '<script>' });
    assert.equal(f.name, 'Ada Rossi');
    assert.equal(f.role.length, b.LIMITS.role);
    assert.equal(Array.from(f.c0).length, b.LIMITS.c0);
    assert.equal(f.theme, 'neon');
    assert.equal(b.clean({ theme: 'carta' }).theme, 'carta');
    assert.equal(b.clean(null).qr, '');
});

test('qrText: the typed content wins, else the first link, else the first e-mail', () => {
    assert.equal(b.qrText(b.clean({ qr: 'hello', c0: 'a@b.it' })), 'hello');
    assert.equal(b.qrText(b.clean({ c0: 'a@b.it', c1: 'talvera.site/x' })), 'https://talvera.site/x');
    assert.equal(b.qrText(b.clean({ c0: 'https://example.com' })), 'https://example.com');
    assert.equal(b.qrText(b.clean({ c0: '+39 333 1234567', c1: 'ada@talvera.site' })), 'mailto:ada@talvera.site');
    assert.equal(b.qrText(b.clean({ c0: '@handle', c1: '+39 333' })), '');
});

test('sheet: one card at true size (front above back), or 10 per A4 page, all inside the paper with marks outside the cards', () => {
    const one = b.sheet('one', ['front', 'back']);
    assert.equal(one.length, 1);
    assert.deepEqual(one[0].items.map((i) => i.side), ['front', 'back']);
    const many = b.sheet('sheet', ['front', 'back']);
    assert.equal(many.length, 2);
    for (const p of [...one, ...many]) {
        for (const i of p.items) assert.ok(i.x >= 0 && i.y >= 0 && i.x + b.W <= 210 && i.y + b.H <= 297, 'card on the page');
        for (const [x1, y1, x2, y2] of p.marks) {
            assert.ok(Math.min(x1, x2) >= 0 && Math.max(x1, x2) <= 210 && Math.min(y1, y2) >= 0 && Math.max(y1, y2) <= 297, 'mark on the page');
            const inside = p.items.some((i) => Math.max(x1, x2) > i.x && Math.min(x1, x2) < i.x + b.W && Math.max(y1, y2) > i.y && Math.min(y1, y2) < i.y + b.H);
            assert.ok(!inside, 'mark does not cross a card');
        }
    }
    assert.equal(many[0].items.length, 10);
    assert.ok(many[0].items.every((i) => i.side === 'front') && many[1].items.every((i) => i.side === 'back'));
});

test('qrMatrix: size follows the text (version 2 for a short URL, 1 for 2 letters), finder patterns in place, null when empty or too long', () => {
    const m = b.qrMatrix(lib, 'https://talvera.site');
    assert.equal(m.length, 25);   // 20 bytes at level M need version 2
    for (const [r, c] of [[0, 0], [0, m.length - 7], [m.length - 7, 0]]) {
        for (let i = 0; i < 7; i++) assert.ok(m[r][c + i] && m[r + 6][c + i] && m[r + i][c] && m[r + i][c + 6], 'finder border');
        assert.ok(m[r + 3][c + 3] && !m[r + 1][c + 1], 'finder centre and ring');
    }
    assert.equal(b.qrMatrix(lib, 'hi').length, 21);
    assert.equal(b.qrMatrix(lib, ''), null);
    assert.equal(b.qrMatrix(lib, 'x'.repeat(3000)), null);
    assert.equal(b.qrMatrix(null, 'x'), null);
});
