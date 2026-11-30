// JWT decoder: pure logic of public/js/strumenti/jwt.js (WebCrypto from node)
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const j = require('../public/js/strumenti/jwt.js');

const JWT_IO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const mk = (h, p, s) => b64(h) + '.' + b64(p) + '.' + (s === undefined ? 'c2ln' : s);

test('base64url round trip, padding, unicode and bad input', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'héllo wörld €', '\u0000ÿ']) {
        const bytes = new TextEncoder().encode(s);
        assert.equal(j.b64urlEncode(bytes), Buffer.from(bytes).toString('base64url'));
        assert.deepEqual(Array.from(j.b64urlDecode(j.b64urlEncode(bytes))), Array.from(bytes));
    }
    assert.deepEqual(Array.from(j.b64urlDecode('YQ==')), [97]);                         // padding tolerated
    assert.throws(() => j.b64urlDecode('a+b/'), /b64/);                                  // standard alphabet is not base64url
    assert.throws(() => j.b64urlDecode('abcde'), /b64/);                                 // impossible length
    assert.throws(() => j.b64urlDecode('a b'), /b64/);
});

test('decode the well-known example token', () => {
    const d = j.decode(JWT_IO);
    assert.equal(d.ok, true);
    assert.deepEqual(d.header, { alg: 'HS256', typ: 'JWT' });
    assert.deepEqual(d.payload, { sub: '1234567890', name: 'John Doe', iat: 1516239022 });
    assert.equal(d.alg, 'HS256');
    assert.equal(d.signature, 'SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c');
    assert.equal(d.sigBytes, 32);
    assert.equal(j.decode('Bearer ' + JWT_IO + '\n').ok, true);
    assert.equal(j.decode('"' + JWT_IO + '"').ok, true);
    assert.equal(j.decode(JWT_IO.slice(0, 40) + '\n' + JWT_IO.slice(40)).ok, true);      // line-wrapped paste
});

test('decode failures say what is wrong', () => {
    assert.equal(j.decode('').code, 'empty');
    assert.equal(j.decode('   ').code, 'empty');
    assert.deepEqual([j.decode('a.b').code, j.decode('a.b').count], ['parts', 2]);
    assert.equal(j.decode('a.b.c.d').code, 'parts');
    assert.equal(j.decode('a.b.c.d.e').code, 'jwe');
    assert.deepEqual([j.decode('!!!.' + b64({}) + '.x').code, j.decode('!!!.e30.x').part], ['b64', 0]);
    assert.deepEqual([j.decode(b64({ alg: 'x' }) + '.@@.x').code, j.decode(b64({ a: 1 }) + '.@@.x').part], ['b64', 1]);
    assert.deepEqual([j.decode(b64({ a: 1 }) + '.e30.%%%').code, j.decode(b64({ a: 1 }) + '.e30.%%%').part], ['b64', 2]);
    assert.deepEqual([j.decode(b64('not json') + '.e30.x').code, j.decode(b64('not json') + '.e30.x').part], ['json', 0]);
    assert.equal(j.decode('e30.' + b64('[1]') + '.x').code, 'notobject');
    assert.equal(j.decode('e30.' + b64('"s"') + '.x').code, 'notobject');
    assert.equal(j.decode('e30.' + Buffer.from([0xff, 0xfe]).toString('base64url') + '.x').code, 'json');   // invalid UTF-8
});

test('unsecured token (alg none, empty signature) decodes', () => {
    const d = j.decode(mk({ alg: 'none' }, { a: 1 }, ''));
    assert.equal(d.ok, true); assert.equal(d.signature, ''); assert.equal(d.sigBytes, 0);
});

const NOW = Date.UTC(2025, 0, 1, 12, 0, 0), S = NOW / 1000;
const en = (p) => j.claims(p, NOW, 'en'), by = (c, n) => c.find((x) => x.name === n);

test('claims: relative readings in English and Italian', () => {
    let c = en({ exp: S + 3 * 3600 + 5 });
    assert.equal(by(c, 'exp').text, 'expires in 3 hours');
    assert.equal(by(c, 'exp').date.getTime(), (S + 3 * 3600 + 5) * 1000);
    assert.equal(by(en({ exp: S - 2 * 86400 }), 'exp').text, 'expired 2 days ago');
    assert.equal(by(en({ exp: S + 1 }), 'exp').text, 'expires in 1 second');
    assert.equal(by(en({ exp: S }), 'exp').text, 'expires in 0 seconds');
    assert.equal(by(en({ exp: S - 90 }), 'exp').text, 'expired 1 minute ago');
    assert.equal(by(en({ exp: S + 40 * 86400 }), 'exp').text, 'expires in 1 month');
    assert.equal(by(en({ exp: S - 800 * 86400 }), 'exp').text, 'expired 2 years ago');
    assert.match(by(en({ iat: S - 60 }), 'iat').text, /issued 1 minute ago/);
    assert.match(by(en({ iat: S + 3600 }), 'iat').text, /future/);
    assert.match(by(en({ nbf: S + 3600 }), 'nbf').text, /starts in 1 hour/);
    assert.match(by(en({ nbf: S - 3600 }), 'nbf').text, /valid since 1 hour ago/);
    assert.equal(by(j.claims({ exp: S + 3 * 3600 }, NOW, 'it'), 'exp').text, 'scade tra 3 ore');
    assert.equal(by(j.claims({ exp: S - 86400 }, NOW, 'it'), 'exp').text, 'scaduto 1 giorno fa');
    assert.deepEqual(en({ foo: 1 }), []);
    assert.deepEqual(en({ exp: 'soon', nbf: null }).map((x) => [x.name, x.ok]), [['exp', false], ['nbf', false]]);
    assert.equal(by(en({ exp: 1e20 }), 'exp').ok, false);                                // date out of range does not crash
});

test('warnings', () => {
    const codes = (h, p) => j.warnings(h, p, NOW).map((w) => w.code);
    assert.deepEqual(codes({ alg: 'HS256' }, { exp: S + 100 }), ['hmac']);
    assert.deepEqual(codes({ alg: 'RS256' }, { exp: S + 100 }), []);
    assert.deepEqual(codes({ alg: 'none' }, {}), ['algNone', 'noExp']);
    assert.deepEqual(codes({ alg: 'NoNe' }, { exp: S + 1 }), ['algNone']);
    assert.deepEqual(codes({}, { exp: S + 1 }), ['noAlg']);
    assert.ok(codes({ alg: 'ES256' }, { exp: S - 1 }).includes('expired'));
    assert.ok(codes({ alg: 'ES256' }, { exp: S + 100, nbf: S + 50 }).includes('notYet'));
    assert.ok(codes({ alg: 'ES256' }, { exp: S + 100, iat: S + 3600 }).includes('iatFuture'));
    assert.ok(!codes({ alg: 'ES256' }, { exp: S + 100, iat: S + 30 }).includes('iatFuture'));    // small clock skew is fine
    assert.ok(codes({ alg: 'ES256' }, { exp: S * 1000 }).includes('millis'));
    assert.ok(!codes({ alg: 'ES256' }, { exp: S * 1000 }).includes('expired'));
    const bad = j.warnings({ alg: 'ES256' }, { exp: 'x' }, NOW);
    assert.ok(bad.some((w) => w.code === 'badClaim' && w.claim === 'exp'));
    assert.equal(j.warnings({ alg: 'none' }, {}, NOW)[0].level, 'bad');
});

test('HS256 sign matches the reference token, verify accepts / rejects', async () => {
    const r = await j.sign('{"alg":"HS256","typ":"JWT"}', '{"sub":"1234567890","name":"John Doe","iat":1516239022}', 'your-256-bit-secret');
    assert.equal(r.ok, true); assert.equal(r.token, JWT_IO);
    assert.equal((await j.verify(JWT_IO, 'your-256-bit-secret')).ok, true);
    const wrong = await j.verify(JWT_IO, 'other');
    assert.deepEqual([wrong.ok, wrong.reason], [false, 'mismatch']);
    const parts = JWT_IO.split('.');
    const tampered = parts[0] + '.' + b64({ sub: 'admin' }) + '.' + parts[2];
    assert.equal((await j.verify(tampered, 'your-256-bit-secret')).ok, false);
    assert.equal((await j.verify(JWT_IO, '')).reason, 'nokey');
    assert.equal((await j.verify('nonsense', 'k')).reason, 'decode');
    for (const alg of ['HS384', 'HS512']) {
        const t = await j.sign(JSON.stringify({ alg }), '{"a":1}', 's3cret');
        assert.equal((await j.verify(t.token, 's3cret')).ok, true, alg);
        assert.equal((await j.verify(t.token, 's3creT')).ok, false, alg);
        const d = j.decode(t.token); assert.equal(d.sigBytes, alg === 'HS384' ? 48 : 64);
    }
});

test('verify never accepts alg none and refuses unknown algorithms', async () => {
    const t = mk({ alg: 'none' }, { a: 1 }, '');
    assert.equal((await j.verify(t, 'x')).reason, 'none');
    assert.equal((await j.verify(mk({ alg: 'none' }, {}, 'c2ln'), 'x')).ok, false);
    const u = await j.verify(mk({ alg: 'EdDSA' }, {}), 'x');
    assert.deepEqual([u.ok, u.reason, u.alg], [false, 'unsupported', 'EdDSA']);
    assert.equal((await j.verify(mk({}, {}), 'x')).reason, 'unsupported');
});

function nodeSign(alg, priv, header, payload) {
    const head = b64(header) + '.' + b64(payload);
    const hash = 'sha' + alg.slice(2);
    let sig;
    if (alg[0] === 'R') sig = crypto.sign(hash, Buffer.from(head), priv);
    else if (alg[0] === 'P') sig = crypto.sign(hash, Buffer.from(head), { key: priv, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: Number(alg.slice(2)) / 8 });
    else sig = crypto.sign(hash, Buffer.from(head), { key: priv, dsaEncoding: 'ieee-p1363' });
    return head + '.' + sig.toString('base64url');
}

test('RS/PS/ES verification with PEM and JWK public keys', async () => {
    const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const rsaPem = rsa.publicKey.export({ type: 'spki', format: 'pem' });
    for (const alg of ['RS256', 'RS384', 'PS256']) {
        const t = nodeSign(alg, rsa.privateKey, { alg }, { sub: 'x' });
        assert.equal((await j.verify(t, rsaPem)).ok, true, alg);
        assert.equal((await j.verify(t.slice(0, -4) + 'AAAA', rsaPem)).ok, false, alg + ' tampered');
        assert.equal((await j.verify(t, JSON.stringify(rsa.publicKey.export({ format: 'jwk' })))).ok, true, alg + ' jwk');
    }
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });
    assert.equal((await j.verify(nodeSign('RS256', rsa.privateKey, { alg: 'RS256' }, {}), other)).ok, false);
    for (const [alg, curve] of [['ES256', 'prime256v1'], ['ES384', 'secp384r1'], ['ES512', 'secp521r1']]) {
        const ec = crypto.generateKeyPairSync('ec', { namedCurve: curve });
        const t = nodeSign(alg, ec.privateKey, { alg }, { sub: 'y' });
        assert.equal((await j.verify(t, ec.publicKey.export({ type: 'spki', format: 'pem' }))).ok, true, alg);
        const ec2 = crypto.generateKeyPairSync('ec', { namedCurve: curve });
        assert.equal((await j.verify(t, ec2.publicKey.export({ type: 'spki', format: 'pem' }))).ok, false, alg + ' wrong key');
    }
});

test('key problems: private key, certificate, garbage, curve mismatch, wrong type', async () => {
    const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const t = nodeSign('RS256', rsa.privateKey, { alg: 'RS256' }, {});
    const priv = await j.verify(t, rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }));
    assert.deepEqual([priv.ok, priv.reason], [false, 'pemtype:PRIVATE KEY']);
    assert.equal((await j.verify(t, rsa.publicKey.export({ type: 'pkcs1', format: 'pem' }))).reason, 'pemtype:RSA PUBLIC KEY');
    assert.equal((await j.verify(t, 'not a key')).reason, 'badkey');
    assert.equal((await j.verify(t, '{"kty":"oops"}')).reason, 'badkey');
    assert.equal((await j.verify(t, '{broken')).reason, 'badkey');
    const ecPem = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey.export({ type: 'spki', format: 'pem' });
    assert.equal((await j.verify(t, ecPem)).reason, 'badkey');                           // EC key given for an RS256 token
    const es384 = nodeSign('ES384', crypto.generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).privateKey, { alg: 'ES384' }, {});
    assert.equal((await j.verify(es384, ecPem)).reason, 'badkey');                       // P-256 key for ES384
});

test('sign: validation errors', async () => {
    assert.equal((await j.sign('{', '{}', 's')).code, 'headerJson');
    assert.equal((await j.sign('[]', '{}', 's')).code, 'headerJson');
    assert.equal((await j.sign('{"alg":"HS256"}', 'nope', 's')).code, 'payloadJson');
    assert.equal((await j.sign('{"alg":"HS256"}', '5', 's')).code, 'payloadJson');
    assert.equal((await j.sign('{"alg":"none"}', '{}', 's')).code, 'alg');
    assert.equal((await j.sign('{"alg":"RS256"}', '{}', 's')).code, 'alg');
    assert.equal((await j.sign('{}', '{}', 's')).code, 'alg');
    assert.equal((await j.sign('{"alg":"HS256"}', '{}', '')).code, 'secret');
    const ok = await j.sign('{ "alg" : "HS256" }', '{ "é": "€" }', 'k');
    assert.deepEqual(j.decode(ok.token).payload, { 'é': '€' });                          // unicode survives
    assert.equal((await j.verify(ok.token, 'k')).ok, true);
});

test('span helper', () => {
    assert.equal(j.span(59, 'en'), '59 seconds'); assert.equal(j.span(60, 'en'), '1 minute'); assert.equal(j.span(7200, 'it'), '2 ore');
    assert.equal(j.span(86400 * 400, 'en'), '1 year');
});
