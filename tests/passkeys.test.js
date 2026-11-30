// tests/passkeys.test.js — passkeys (WebAuthn): a software "authenticator" makes real keys and signatures, the site must accept
// exactly the good ones (ES256 and RS256) and refuse a wrong challenge/origin/key, a missing user-verified flag, a replay and a copied key.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { startSite, Client } = require('./helpers');

// ---- the fake authenticator ----
const b64u = (b) => Buffer.from(b).toString('base64url');
const sha = (b) => crypto.createHash('sha256').update(b).digest();
const head = (major, n) => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
const cbor = (v) => {
    if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
    if (typeof v === 'string') { const b = Buffer.from(v); return Buffer.concat([head(3, b.length), b]); }
    if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
    return Buffer.concat([head(5, Object.keys(v).length), ...Object.entries(v).flatMap(([k, x]) => [cbor(/^-?\d+$/.test(k) ? Number(k) : k), cbor(x)])]);
};
let site, alice, bob, host, origin;
const rp = () => ({ host, origin });

function makeKey(kind) {
    if (kind === 'rs') {
        const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
        const j = publicKey.export({ format: 'jwk' });
        return { privateKey, cose: cbor({ 1: 3, 3: -257, '-1': Buffer.from(j.n, 'base64url'), '-2': Buffer.from(j.e, 'base64url') }) };
    }
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const j = publicKey.export({ format: 'jwk' });
    return { privateKey, cose: cbor({ 1: 2, 3: -7, '-1': 1, '-2': Buffer.from(j.x, 'base64url'), '-3': Buffer.from(j.y, 'base64url') }) };
}
const clientData = (type, challenge, o = origin) => Buffer.from(JSON.stringify({ type, challenge, origin: o, crossOrigin: false }));
const cred = (kind = 'ec') => ({ id: crypto.randomBytes(32), ...makeKey(kind), count: 0 });

function createResponse(opts, c, { flags = 0x45, o = origin, challenge, type = 'webauthn.create' } = {}) {
    const credLen = Buffer.alloc(2); credLen.writeUInt16BE(c.id.length);
    const authData = Buffer.concat([sha(host), Buffer.from([flags]), Buffer.alloc(4), Buffer.alloc(16), credLen, c.id, c.cose]);
    const cd = clientData(type, challenge ?? opts.challenge, o);
    return { response: { clientDataJSON: b64u(cd), attestationObject: b64u(cbor({ fmt: 'none', attStmt: {}, authData })) } };
}
function getResponse(opts, c, { flags = 0x05, o = origin, challenge, count } = {}) {
    c.count = count ?? c.count + 1;
    const counter = Buffer.alloc(4); counter.writeUInt32BE(c.count);
    const authData = Buffer.concat([sha(host), Buffer.from([flags]), counter]);
    const cd = clientData('webauthn.get', challenge ?? opts.challenge, o);
    const sig = crypto.sign('sha256', Buffer.concat([authData, sha(cd)]), c.privateKey);
    return { rawId: b64u(c.id), response: { clientDataJSON: b64u(cd), authenticatorData: b64u(authData), signature: b64u(sig) } };
}
const enrol = async (client, c, name = 'Phone', pw = 'password123') => {
    const b = await client.post('/api/passkeys.php', { action: 'register_begin', password: pw });
    if (!b.json.success) return b;
    return client.post('/api/passkeys.php', { action: 'register_finish', name, credential: createResponse(b.json.publicKey, c) });
};
const signIn = async (c, tweak = {}) => {
    const g = new Client(site); await g.init();
    const b = await g.post('/api/passkeys.php', { action: 'login_begin' });
    const r = await g.post('/api/passkeys.php', { action: 'login_finish', credential: getResponse(b.json.publicKey, c, tweak) });
    return { g, r };
};
const who = async (g) => (await g.get('/api/check_session.php')).json.username || '';

test.before(async () => {
    site = await startSite();
    host = '127.0.0.1'; origin = site.base;
    alice = new Client(site); await alice.register('pk_alice');
    bob = new Client(site); await bob.register('pk_bob');
});
test.after(() => site.stop());

test('only signed-in people manage passkeys; every POST needs CSRF and the password', async () => {
    assert.equal((await new Client(site).get('/api/passkeys.php')).status, 401);
    assert.equal((await alice.post('/api/passkeys.php', { action: 'register_begin', password: 'password123' }, { csrf: false })).status, 403);
    assert.equal((await alice.post('/api/passkeys.php', { action: 'register_begin' })).status, 403);              // a stolen cookie has no password
    assert.equal((await alice.post('/api/passkeys.php', { action: 'register_begin', password: 'nope-nope' })).status, 403);
    assert.deepEqual((await alice.get('/api/passkeys.php')).json.passkeys, []);
});

const k1 = cred('ec');
const rs = cred('rs');
test('enrolment: a good ES256 key is stored (public key only), a refused one is not', async () => {
    const b = await alice.post('/api/passkeys.php', { action: 'register_begin', password: 'password123' });
    assert.equal(b.json.publicKey.rp.id, '127.0.0.1');
    assert.equal(b.json.publicKey.authenticatorSelection.userVerification, 'required');
    const bad = [
        createResponse(b.json.publicKey, cred(), { challenge: b64u(crypto.randomBytes(32)) }),
        createResponse(b.json.publicKey, cred(), { o: 'https://evil.example' }),
        createResponse(b.json.publicKey, cred(), { flags: 0x41 }),            // not user-verified
        createResponse(b.json.publicKey, cred(), { type: 'webauthn.get' }),
    ];
    for (const c of bad) {
        const x = await alice.post('/api/passkeys.php', { action: 'register_finish', credential: c });
        assert.ok(x.status >= 400, 'refused');
        const again = await alice.post('/api/passkeys.php', { action: 'register_begin', password: 'password123' });   // the failed try used up its challenge
        b.json.publicKey = again.json.publicKey;
    }
    const ok = await alice.post('/api/passkeys.php', { action: 'register_finish', name: 'My phone', credential: createResponse(b.json.publicKey, k1) });
    assert.equal(ok.json.success, true);
    const list = (await alice.get('/api/passkeys.php')).json.passkeys;
    assert.equal(list.length, 1);
    assert.equal(list[0].name, 'My phone');
    const row = site.db("SELECT public_key FROM passkeys")[0];
    assert.match(row.public_key, /^-----BEGIN PUBLIC KEY-----/);
});

test('the same device cannot be added twice, and the challenge works once', async () => {
    const dup = await enrol(alice, k1);
    assert.ok([409, 400].includes(dup.status));
    const b = await alice.post('/api/passkeys.php', { action: 'register_begin', password: 'password123' });
    const one = createResponse(b.json.publicKey, cred());
    assert.equal((await alice.post('/api/passkeys.php', { action: 'register_finish', credential: one })).json.success, true);
    assert.equal((await alice.post('/api/passkeys.php', { action: 'register_finish', credential: createResponse(b.json.publicKey, cred()) })).status, 400);   // replayed challenge
    for (const p of (await alice.get('/api/passkeys.php')).json.passkeys.slice(1)) await alice.post('/api/passkeys.php', { action: 'delete', id: p.id });
});

test('signing in with the passkey opens the account (no username, no password)', async () => {
    const { g, r } = await signIn(k1);
    assert.equal(r.json.success, true);
    assert.equal(r.json.username, 'pk_alice');
    assert.equal(await who(g), 'pk_alice');
    assert.ok(site.db("SELECT last_used FROM passkeys")[0].last_used > 0);
});

test('refused: wrong challenge, wrong site, not user-verified, a stranger key, a copied key, a replayed challenge', async () => {
    const attempt = async (tweak, c = k1) => (await signIn(c, tweak));
    for (const tweak of [{ challenge: b64u(crypto.randomBytes(32)) }, { o: 'https://evil.example' }, { flags: 0x01 }]) {
        const { g, r } = await attempt(tweak);
        assert.equal(r.status, 401);
        assert.notEqual(await who(g), 'pk_alice');
    }
    assert.equal((await attempt({}, cred())).r.status, 401);                       // a key the site never saw
    assert.equal((await attempt({ count: 1 })).r.status, 401);                     // counter did not move forward since the good sign-in: a clone
    assert.equal((await attempt({ count: 50 })).r.json.success, true);             // moving forward is fine
    // the same signed answer sent twice: the challenge is gone the second time
    const g = new Client(site); await g.init();
    const b = await g.post('/api/passkeys.php', { action: 'login_begin' });
    const answer = getResponse(b.json.publicKey, k1);
    assert.equal((await g.post('/api/passkeys.php', { action: 'login_finish', credential: answer })).json.success, true);
    assert.equal((await g.post('/api/passkeys.php', { action: 'login_finish', credential: answer })).status, 400);
});

test('an RS256 key (some Windows setups) works too', async () => {
    assert.equal((await enrol(bob, rs, 'Laptop')).json.success, true);
    const { g, r } = await signIn(rs);
    assert.equal(r.json.success, true);
    assert.equal(await who(g), 'pk_bob');
});

test('removing: only your own passkey, and then it signs nobody in', async () => {
    const mine = (await bob.get('/api/passkeys.php')).json.passkeys[0];
    assert.equal((await alice.post('/api/passkeys.php', { action: 'delete', id: mine.id })).status, 404);
    assert.equal((await bob.post('/api/passkeys.php', { action: 'delete', id: mine.id })).json.success, true);
    assert.equal((await bob.get('/api/passkeys.php')).json.passkeys.length, 0);
    assert.equal((await signIn(rs, { count: 99 })).r.status, 401);
});

test('the login page offers the button, the account page the list; deleting the account removes the keys', async () => {
    assert.match((await new Client(site).get('/pages/login.php')).text, /id="passkey-login"/);
    assert.match((await alice.get('/pages/account.php')).text, /id="passkeys-body"/);
    const del = await alice.post('/api/account_data.php', { action: 'delete', password: 'password123' });
    assert.equal(del.json && del.json.success, true, JSON.stringify(del.json));
    assert.equal(site.db('SELECT COUNT(*) AS n FROM passkeys WHERE user_id IN (SELECT id FROM accounts)')[0].n, site.db('SELECT COUNT(*) AS n FROM passkeys')[0].n);
});
