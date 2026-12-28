const test = require('node:test');
const assert = require('node:assert');
const api = require('../public/js/strumenti/encoder.js');
const c = (m, t, k) => api.convert(m, t, k);

test('base64 both ways, UTF-8', async () => {
    assert.equal(await c('b64-enc', 'ciao'), 'Y2lhbw==');
    assert.equal(await c('b64-dec', 'Y2lhbw=='), 'ciao');
    assert.equal(await c('b64-dec', await c('b64-enc', 'è€')), 'è€');
});
test('url both ways', async () => {
    assert.equal(await c('url-enc', 'a b&è'), 'a%20b%26%C3%A8');
    assert.equal(await c('url-dec', 'a%20b%26%C3%A8'), 'a b&è');
    await assert.rejects(c('url-dec', '%E0%A4%A'));
});
test('hex and sha256', async () => {
    assert.equal(await c('hex-enc', 'è€'), 'c3 a8 e2 82 ac');
    assert.equal(await c('hex-dec', '0xC3, a8 E282AC'), 'è€'); await assert.rejects(async () => c('hex-dec', 'c3 a'));
    assert.equal(await c('sha256', 'abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('rot13, rot47, caesar', async () => {
    assert.equal(await c('rot13', 'Hello'), 'Uryyb');
    assert.equal(await c('rot13', await c('rot13', 'Ciao, è!')), 'Ciao, è!');
    assert.equal(await c('rot47', await c('rot47', 'Ciao~!')), 'Ciao~!');
    assert.equal(await c('rot47', 'abc'), '234');
    assert.equal(await c('caesar', 'abc xyz', 3), 'def abc');
    assert.equal(await c('caesar-dec', 'def abc', 3), 'abc xyz');
    assert.equal(await c('caesar', 'a'), 'd');
});
test('morse round-trip', async () => {
    assert.equal(await c('morse-enc', 'sos 1'), '... --- ... / .----');
    assert.equal(await c('morse-dec', await c('morse-enc', 'ciao mondo')), 'CIAO MONDO');
});
test('binary round-trip, UTF-8', async () => {
    assert.equal(await c('bin-enc', 'A'), '01000001');
    assert.equal(await c('bin-dec', await c('bin-enc', 'è€')), 'è€');
});
test('banner', async () => {
    assert.equal((await c('banner', 'a')).split('\n').length, 5);
});
test('Base64 of a long text', async () => {
    const long = 'è'.repeat(300000);
    assert.equal(await c('b64-dec', await c('b64-enc', long)), long);
});
