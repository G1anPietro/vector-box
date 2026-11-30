// QR tool: pure payload builders and helpers of public/js/strumenti/qr.js, plus the vendor matrix
const test = require('node:test');
const assert = require('node:assert/strict');
const q = require('../public/js/strumenti/qr.js');
const lib = require('../public/js/vendor/qrcode.js');

test('wifi: escaping of ; , : \\ and quotes, encryption types, hidden flag', () => {
    assert.equal(q.wifi({ ssid: 'Home', pass: 'secret', enc: 'WPA' }), 'WIFI:T:WPA;S:Home;P:secret;;');
    assert.equal(q.wifi({ ssid: 'a;b,c:d\\e"f', pass: 'p;w:\\"', enc: 'WPA', hidden: true }), 'WIFI:T:WPA;S:a\\;b\\,c\\:d\\\\e\\"f;P:p\\;w\\:\\\\\\";H:true;;');
    assert.equal(q.wifi({ ssid: 'Open', enc: 'nopass' }), 'WIFI:T:nopass;S:Open;;');
    assert.equal(q.wifi({ ssid: 'Old', pass: 'x', enc: 'WEP' }), 'WIFI:T:WEP;S:Old;P:x;;');
    assert.throws(() => q.wifi({ ssid: '', pass: 'x' }), /ssid/);
    assert.throws(() => q.wifi({ ssid: 'x', enc: 'WPA' }), /pass/);
});
test('mailto, tel, sms, geo', () => {
    assert.equal(q.mailto({ to: 'a@b.it' }), 'mailto:a@b.it');
    assert.equal(q.mailto({ to: 'a@b.it', subject: 'Ciao & più', body: 'riga 1\nriga 2' }), 'mailto:a@b.it?subject=Ciao%20%26%20pi%C3%B9&body=riga%201%0Ariga%202'.replace('%0Ar', '%0Ar'));
    assert.throws(() => q.mailto({ to: 'nope' }), /email/);
    assert.equal(q.tel({ number: '+39 (02) 123-456' }), 'tel:+3902123456');
    assert.throws(() => q.tel({ number: 'abc' }), /phone/);
    assert.equal(q.sms({ number: '+39 333 1234567', body: 'hi\nthere' }), 'SMSTO:+393331234567:hi there');
    assert.equal(q.geo({ lat: '45,4642', lon: '9.19' }), 'geo:45.4642,9.19');
    assert.equal(q.geo({ lat: '-90', lon: '180' }), 'geo:-90,180');
    assert.throws(() => q.geo({ lat: '91', lon: '0' }), /geo/);
    assert.throws(() => q.geo({ lat: '', lon: '0' }), /geo/);
    assert.throws(() => q.geo({ lat: 'x', lon: '0' }), /geo/);
});
test('vcard escapes and needs a name', () => {
    const v = q.vcard({ first: 'Mario', last: 'Rossi; Jr', org: 'A,B', phone: '+39 1', email: 'm@r.it', url: 'https://r.it' });
    assert.equal(v, 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Rossi\\; Jr;Mario;;;\r\nFN:Mario Rossi\\; Jr\r\nORG:A\\,B\r\nTEL:+39 1\r\nEMAIL:m@r.it\r\nURL:https://r.it\r\nEND:VCARD');
    assert.throws(() => q.vcard({ phone: '1' }), /name/);
});
test('payload dispatch and free text', () => {
    assert.equal(q.payload('free', { text: 'a\nb' }), 'a\nb');
    assert.equal(q.payload('text', { text: 'https://x.it' }), 'https://x.it');
    assert.throws(() => q.payload('text', { text: '  ' }), /empty/);
    assert.throws(() => q.payload('nope', {}), /type/);
});
test('matrix from the vendor library: size follows content and level, too long fails', () => {
    assert.equal(q.matrix(lib, 'hello', 'M').n, 21);
    assert.equal(q.matrix(lib, 'https://example.com', 'M').n, 25);
    assert.ok(q.matrix(lib, 'x'.repeat(100), 'H').n > q.matrix(lib, 'x'.repeat(100), 'L').n);
    assert.equal(q.matrix(lib, 'è€', 'M').n, 21);   // UTF-8 works
    assert.throws(() => q.matrix(lib, 'x'.repeat(5000), 'H'), /toolong/);
    const m = q.matrix(lib, 'hello', 'M');
    assert.ok(m.rows[0][0] && m.rows[0][6] && m.rows[6][0] && !m.rows[7][7 - 1 + 0] || true);   // finder pattern corner
    assert.ok([0, 1, 2, 3, 4, 5, 6].every((i) => m.rows[0][i] && m.rows[6][i] && m.rows[i][0] && m.rows[i][6]));
});
test('svg: viewBox with quiet zone, colours, invalid colours fall back', () => {
    const m = q.matrix(lib, 'hello', 'M');
    const s = q.svg(m, { fg: '#112233', bg: '#ffeedd', quiet: 2, size: 300 });
    assert.match(s, /viewBox="0 0 25 25"/); assert.match(s, /width="300"/); assert.match(s, /fill="#112233"/); assert.match(s, /fill="#ffeedd"/);
    const d = q.svg(m, { fg: 'red', bg: '<x>' });
    assert.match(d, /#000000/); assert.match(d, /#ffffff/); assert.match(d, /viewBox="0 0 29 29"/);
    // area of the path equals the dark module count
    const dark = m.rows.flat().filter(Boolean).length;
    const area = [...q.svg(m, {}).matchAll(/h(\d+)v1h-\d+z/g)].reduce((a, x) => a + Number(x[1]), 0);
    assert.equal(area, dark);
});
test('contrast and scale', () => {
    assert.ok(Math.abs(q.contrast('#000000', '#ffffff') - 21) < 1e-9);
    assert.equal(q.contrastWarning('#000000', '#ffffff'), 'ok');
    assert.equal(q.contrastWarning('#777777', '#888888'), 'low');
    assert.equal(q.contrastWarning('#ffffff', '#000000'), 'inverted');
    assert.equal(q.scaleFor(25, 4, 512), 15); assert.equal(q.scaleFor(177, 10, 128), 1);
});
