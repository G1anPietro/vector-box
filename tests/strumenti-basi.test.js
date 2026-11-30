// Number bases: pure logic of public/js/strumenti/basi.js
const test = require('node:test');
const assert = require('node:assert/strict');
const b = require('../public/js/strumenti/basi.js');

test('parse: bases, prefixes, sign, separators, BigInt exactness', () => {
    assert.equal(b.parse('255', 10).value, 255n); assert.equal(b.parse('ff', 16).value, 255n); assert.equal(b.parse('0xFF', 16).value, 255n);
    assert.equal(b.parse('0b1010_1010', 2).value, 170n); assert.equal(b.parse('0o17', 8).value, 15n); assert.equal(b.parse('-1 000', 10).value, -1000n);
    assert.equal(b.parse('zz', 36).value, 1295n); assert.equal(b.parse('Zz', 36).value, 1295n);
    assert.equal(b.parse('18446744073709551616', 10).value, 1n << 64n);
    assert.equal(b.parse('ffffffffffffffffffffffff', 16).value, (1n << 96n) - 1n);
    const big = 7n ** 300n; assert.equal(b.parse(b.toBase(big, 29), 29).value, big);
});
test('parse: clear errors', () => {
    assert.deepEqual(b.parse('1012', 2), { ok: false, code: 'digit', ch: '2', pos: 3, base: 2 });
    assert.equal(b.parse('9', 8).code, 'digit'); assert.equal(b.parse('g', 16).ch, 'g'); assert.equal(b.parse('1.5', 10).ch, '.');
    assert.equal(b.parse('', 10).code, 'empty'); assert.equal(b.parse('-', 10).code, 'empty'); assert.equal(b.parse('1', 1).code, 'base'); assert.equal(b.parse('1', 37).code, 'base');
    assert.equal(b.parse('1'.repeat(5000), 10).code, 'toolong');
    assert.equal(b.parse('0x', 16).code, 'empty');
});
test('toBase, group, bitLength', () => {
    assert.equal(b.toBase(255n, 2), '11111111'); assert.equal(b.toBase(-255n, 16, true), '-FF'); assert.equal(b.toBase(0n, 8), '0');
    assert.equal(b.group('11111111', 4), '1111 1111'); assert.equal(b.group('1101', 4), '1101'); assert.equal(b.group('1234567', 3), '1 234 567'); assert.equal(b.group('-1234567', 3, ','), '-1,234,567');
    assert.equal(b.group('deadbeef', 2), 'de ad be ef'); assert.equal(b.group('abcde', 2), 'a bc de');
    assert.equal(b.bitLength(0n), 0); assert.equal(b.bitLength(255n), 8); assert.equal(b.bitLength(256n), 9); assert.equal(b.bitLength(-5n), 3);
});
test('two\'s complement table', () => {
    const t = b.twos(-1n);
    assert.equal(t[0].bin, '11111111'); assert.equal(t[0].unsigned, 255n); assert.equal(t[0].signed, -1n); assert.equal(t[3].hex, 'ffffffffffffffff');
    const u = b.twos(200n); assert.equal(u[0].signed, -56n); assert.equal(u[0].unsigned, 200n); assert.equal(u[1].signed, 200n);
    const w = b.twos(-129n); assert.equal(w[0].fits, false); assert.equal(w[1].bin, '1111111101111111');
    assert.equal(b.twos(256n)[0].fits, false); assert.equal(b.twos(-128n)[0].fits, true); assert.equal(b.twos(1n << 64n)[3].fits, false); assert.equal(b.twos((1n << 64n) - 1n)[3].fits, true);
    assert.equal(b.flip(0b1010n, 0, 8), 0b1011n); assert.equal(b.flip(0n, 7, 8), 128n); assert.equal(b.flip(128n, 7, 8), 0n);
    assert.equal(b.pattern(-2n, 8), 254n);
});
test('bitwise operations and masking', () => {
    assert.equal(b.bitwise('and', 0xf0n, 0x3cn, 8).unsigned, 0x30n); assert.equal(b.bitwise('or', 0xf0n, 0x3cn, 8).unsigned, 0xfcn); assert.equal(b.bitwise('xor', 0xf0n, 0x3cn, 8).unsigned, 0xccn);
    assert.equal(b.bitwise('not', 0x0fn, 0n, 8).unsigned, 0xf0n); assert.equal(b.bitwise('not', 0n, 0n, 32).hex, 'ffffffff'); assert.equal(b.bitwise('not', 5n, 0n, 8).signed, -6n);
    assert.equal(b.bitwise('shl', 0x81n, 1n, 8).unsigned, 2n); assert.equal(b.bitwise('shr', 0x80n, 3n, 8).unsigned, 16n);
    assert.equal(b.bitwise('sar', 0x80n, 3n, 8).unsigned, 0xf0n); assert.equal(b.bitwise('sar', 0x40n, 3n, 8).unsigned, 8n);
    assert.equal(b.bitwise('and', -1n, 0x1234n, 16).unsigned, 0x1234n);
    assert.equal(b.bitwise('shl', 1n, 9n, 8).code, 'shift'); assert.equal(b.bitwise('shl', 1n, -1n, 8).code, 'shift'); assert.equal(b.bitwise('nope', 1n, 1n, 8).code, 'op');
    assert.equal(b.bitwise('shl', 1n, 63n, 64).unsigned, 1n << 63n);
    assert.equal(b.parseAuto('0x1f').value, 31n); assert.equal(b.parseAuto('0b101').value, 5n); assert.equal(b.parseAuto('17').value, 17n); assert.equal(b.parseAuto('-0x10').value, -16n); assert.equal(b.parseAuto('0b12').ok, false);
});
test('IEEE 754 breakdown', () => {
    let r = b.ieee(0.1, 32);
    assert.equal(r.hex, '3dcccccd'); assert.equal(r.sign, 0); assert.equal(r.exp, '01111011'); assert.equal(r.mant, '10011001100110011001101'); assert.equal(r.unbiased, -4); assert.equal(r.cls, 'normal');
    assert.equal(r.exact, '0.100000001490116119384765625'); assert.equal(r.error, true);
    r = b.ieee(0.1, 64); assert.equal(r.hex, '3fb999999999999a'); assert.equal(r.exp, '01111111011'); assert.equal(r.exact, '0.1000000000000000055511151231257827021181583404541015625');
    r = b.ieee(-6.5, 64); assert.equal(r.sign, 1); assert.equal(r.hex, 'c01a000000000000'); assert.equal(r.error, false); assert.equal(r.exact, '-6.5');
    assert.equal(b.ieee(1, 32).hex, '3f800000'); assert.equal(b.ieee(0, 32).cls, 'zero'); assert.equal(b.ieee(-0, 64).hex, '8000000000000000');
    assert.equal(b.ieee(Infinity, 32).cls, 'inf'); assert.equal(b.ieee(-Infinity, 64).hex, 'fff0000000000000'); assert.equal(b.ieee(NaN, 32).cls, 'nan');
    r = b.ieee(1e-45, 32); assert.equal(r.cls, 'subnormal'); assert.equal(r.hex, '00000001'); assert.equal(r.unbiased, -126);
    r = b.ieee(5e-324, 64); assert.equal(r.cls, 'subnormal'); assert.equal(r.hex, '0000000000000001');
    assert.equal(b.ieee(1e40, 32).cls, 'inf');
    assert.equal(b.exactDecimal(2 ** 70), '1180591620717411303424'); assert.equal(b.exactDecimal(0.5), '0.5'); assert.equal(b.exactDecimal(-0), '-0');
});
test('float input parsing', () => {
    assert.equal(b.parseFloatInput('1,5'), 1.5); assert.equal(b.parseFloatInput('-2e3'), -2000); assert.equal(b.parseFloatInput('.5'), 0.5); assert.equal(b.parseFloatInput('-inf'), -Infinity); assert.ok(Number.isNaN(b.parseFloatInput('NaN')));
    assert.equal(b.parseFloatInput('abc'), null); assert.equal(b.parseFloatInput('1.2.3'), null); assert.equal(b.parseFloatInput(''), null);
});
test('characters and code points', () => {
    const c = b.charInfo(0x20ac); assert.equal(c.u, 'U+20AC'); assert.equal(c.utf8, 'E2 82 AC'); assert.equal(c.utf16, '20AC'); assert.equal(c.dec, '8364'); assert.equal(c.control, false);
    const e = b.charInfo(0x1f600); assert.equal(e.utf8, 'F0 9F 98 80'); assert.equal(e.utf16, 'D83D DE00');
    assert.equal(b.charInfo(10).control, true);
    assert.deepEqual(b.chars('A😀').map((x) => x.cp), [65, 0x1f600]);
    assert.equal(b.codePoint('65'), 65); assert.equal(b.codePoint('0x41'), 65); assert.equal(b.codePoint('U+1F600'), 0x1f600); assert.equal(b.codePoint('u+0041'), 65);
    assert.equal(b.codePoint('0x110000'), null); assert.equal(b.codePoint('0xD800'), null); assert.equal(b.codePoint('-1'), null); assert.equal(b.codePoint('x'), null);
    assert.equal(b.asciiName(0), 'NUL'); assert.equal(b.asciiName(127), 'DEL'); assert.equal(b.asciiName(32), 'SPACE'); assert.equal(b.asciiName(65), 'A');
});
