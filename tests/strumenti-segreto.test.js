// tests/strumenti-segreto.test.js — "Self-destructing secret": api/segreto.php (one read, atomic under concurrency, expiry, burn token,
// size limit, CSRF, rate limit, the server never holds the key or the text), pages/segreto.php headers, and the crypto of
// js/strumenti/segreto.js (Node has WebCrypto).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client } = require('./helpers');
const sg = require('../public/js/strumenti/segreto.js');

const API = '/api/segreto.php';
let site, c;
test.before(async () => { site = await startSite(); c = await new Client(site).init(); await c.get(API + '?id=x'); });   // the peek creates the database
test.after(() => site.stop());
// every test starts with empty buckets (the shape checks below would use up 20 creates an hour on their own)
test.beforeEach(() => site.db("DELETE FROM rate_limits WHERE bucket LIKE 'secret_%'"));

async function create(text, pass, ttl = 3600) {
    const box = await sg.seal(text, pass);
    const r = await c.post(API, { action: 'create', ct: box.ct, iv: box.iv, salt: box.salt, ttl });
    assert.equal(r.status, 200, r.text);
    assert.match(r.json.id, /^[A-Za-z0-9_-]{22}$/);
    assert.match(r.json.burn, /^[A-Za-z0-9_-]{22}$/);
    return { ...box, id: r.json.id, burn: r.json.burn };
}
const peek = async (id) => (await c.get(API + '?id=' + id)).json;

test('crypto: round trip, unicode, a wrong key fails, the passphrase variant needs both the link key and the passphrase', async () => {
    const text = 'pw: hunter2 — è ✓ 🔑\nline 2';
    const b = await sg.seal(text, '');
    assert.equal(b.salt, null);
    assert.equal(sg.unb64u(b.key).length, 32);
    assert.equal(sg.unb64u(b.iv).length, 12);
    assert.equal(await sg.unseal(b, b.key), text);
    await assert.rejects(sg.unseal(b, (await sg.seal('x', '')).key));
    const p = await sg.seal(text, 'correct horse');
    assert.equal(sg.unb64u(p.salt).length, 16);
    assert.equal(await sg.unseal(p, p.key, 'correct horse'), text);
    await assert.rejects(sg.unseal(p, p.key, 'wrong horse'));
    await assert.rejects(sg.unseal(p, p.key, ''));
    await assert.rejects(sg.unseal(p, b.key, 'correct horse'), 'the passphrase alone opens nothing');
    assert.ok(sg.ITER >= 600000);
    const a1 = await sg.seal(text, ''), a2 = await sg.seal(text, '');
    assert.notEqual(a1.ct, a2.ct); assert.notEqual(a1.iv, a2.iv); assert.notEqual(a1.key, a2.key);
    await assert.rejects(sg.seal('', ''), /empty/);
    await assert.rejects(sg.seal('é'.repeat(5121), ''), /big/);   // 10 242 bytes of UTF-8
    assert.equal(sg.byteLength('é'.repeat(5120)), sg.MAX);
});

test('fragment parsing: a 43-char key or burn=<22 chars>, nothing else', () => {
    const k = 'A'.repeat(42) + '_';
    assert.deepEqual(sg.parseFragment('#' + k), { key: k });
    assert.deepEqual(sg.parseFragment('#burn=' + 'b'.repeat(22)), { burn: 'b'.repeat(22) });
    for (const h of ['', '#', '#short', '#' + k + 'x', '#burn=abc', '#<script>']) assert.equal(sg.parseFragment(h), null, h);
});

test('create -> peek does not consume -> reveal once -> second reveal fails', async () => {
    const s = await create('only once');
    assert.deepEqual(await peek(s.id), { success: true, exists: true, pass: false });
    assert.deepEqual(await peek(s.id), { success: true, exists: true, pass: false });
    const r = await c.post(API, { action: 'reveal', id: s.id });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control'), /no-store/);
    assert.equal(await sg.unseal(r.json, s.key), 'only once');
    const again = await c.post(API, { action: 'reveal', id: s.id });
    assert.equal(again.status, 404);
    assert.equal(again.json.code, 'gone');
    assert.equal((await peek(s.id)).exists, false);
    assert.equal(site.db('SELECT COUNT(*) n FROM secrets WHERE id = ?', [s.id])[0].n, 0);
    const p = await create('locked', 'pass phrase');
    assert.equal((await peek(p.id)).pass, true);
    assert.equal(await sg.unseal((await c.post(API, { action: 'reveal', id: p.id })).json, p.key, 'pass phrase'), 'locked');
});

test('two readers at the same instant: exactly one gets it', async () => {
    const s = await create('race');
    const other = await new Client(site).init();
    const rs = await Promise.all([c, other, c, other].map((cl) => cl.post(API, { action: 'reveal', id: s.id })));
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 404, 404, 404]);
});

test('expiry: an expired secret is not shown and is deleted when touched; old rows go on the next create', async () => {
    const s = await create('stale');
    site.db('UPDATE secrets SET created_at = created_at - 7200, expires_at = expires_at - 7200 WHERE id = ?', [s.id]);
    assert.equal((await peek(s.id)).exists, false);
    assert.equal((await c.post(API, { action: 'reveal', id: s.id })).json.code, 'gone');
    assert.equal(site.db('SELECT COUNT(*) n FROM secrets WHERE id = ?', [s.id])[0].n, 0);
    const t = await create('stale too');
    site.db('UPDATE secrets SET expires_at = 1 WHERE id = ?', [t.id]);
    await create('fresh', '', 604800);
    assert.equal(site.db('SELECT COUNT(*) n FROM secrets WHERE id = ?', [t.id])[0].n, 0);
    const row = site.db('SELECT created_at, expires_at FROM secrets ORDER BY created_at DESC LIMIT 1')[0];
    assert.equal(row.expires_at - row.created_at, 604800);
    for (const ttl of [0, 60, 604801, 86400 * 30, '3600x']) {
        const b = await sg.seal('x', '');
        assert.equal((await c.post(API, { action: 'create', ct: b.ct, iv: b.iv, ttl })).json.code, 'bad_input', String(ttl));
    }
});

test('burn: a wrong token changes nothing, the right one destroys it', async () => {
    const s = await create('burn me');
    for (const burn of ['A'.repeat(22), '', null, s.id]) {
        const r = await c.post(API, { action: 'burn', id: s.id, burn });
        assert.equal(r.status, 404); assert.equal(r.json.code, 'gone');
    }
    assert.equal((await peek(s.id)).exists, true);
    assert.equal((await c.post(API, { action: 'burn', id: s.id, burn: s.burn })).json.success, true);
    assert.equal((await peek(s.id)).exists, false);
    assert.equal((await c.post(API, { action: 'reveal', id: s.id })).json.code, 'gone');
    assert.equal((await c.post(API, { action: 'burn', id: s.id, burn: s.burn })).json.code, 'gone');
});

test('size and shape: >10 KB of ciphertext refused, bad iv/salt/ct refused', async () => {
    const big = sg.b64u(new Uint8Array(10240 + 17));
    const iv = sg.b64u(new Uint8Array(12));
    assert.equal((await c.post(API, { action: 'create', ct: big, iv, ttl: 3600 })).status, 413);
    assert.equal((await c.post(API, { action: 'create', ct: 'x'.repeat(100000), iv, ttl: 3600 })).status, 413);
    const ok = sg.b64u(new Uint8Array(10240 + 16));
    const bad = [{ ct: ok, iv: sg.b64u(new Uint8Array(16)) }, { ct: ok, iv, salt: 'abc' }, { ct: 'not base64!', iv }, { ct: ok }, { ct: [ok], iv }, { ct: sg.b64u(new Uint8Array(4)), iv }];
    for (const b of bad) assert.equal((await c.post(API, { action: 'create', ttl: 3600, ...b })).json.code, 'bad_input', JSON.stringify(b).slice(0, 60));
    assert.equal((await c.post(API, { action: 'reveal', id: '../../etc' })).json.code, 'gone');
    assert.equal((await c.post(API, { action: 'nope' })).json.code, 'bad_action');
});

test('CSRF: create, reveal and burn need the token; logged-out visitors get one from check_session', async () => {
    const s = await create('csrf');
    const b = await sg.seal('x', '');
    for (const body of [{ action: 'create', ct: b.ct, iv: b.iv, ttl: 3600 }, { action: 'reveal', id: s.id }, { action: 'burn', id: s.id, burn: s.burn }]) {
        assert.equal((await c.post(API, body, { csrf: false })).status, 403, body.action);
    }
    assert.equal((await peek(s.id)).exists, true);
    assert.equal(c.session.logged_in, false);
});

test('the server never holds the key or the text: the row has only ciphertext/iv/salt, the plaintext is nowhere in the DB files', async () => {
    const text = 'PLAINTEXT-MARKER-' + Date.now();
    const s = await create(text, 'pw');
    const row = site.db('SELECT * FROM secrets WHERE id = ?', [s.id])[0];
    assert.deepEqual(Object.keys(row).sort(), ['burn_hash', 'created_at', 'ct', 'expires_at', 'id', 'iv', 'salt']);
    assert.equal(row.ct, s.ct); assert.equal(row.iv, s.iv); assert.equal(row.salt, s.salt);
    assert.notEqual(row.burn_hash, s.burn);
    const dir = path.join(site.root, 'data');
    for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('vector_uplink.sqlite'))) {
        const bytes = fs.readFileSync(path.join(dir, f));
        for (const needle of [text, s.key, s.burn]) assert.ok(!bytes.includes(Buffer.from(needle)), f + ' must not contain ' + needle.slice(0, 8));
    }
    const log = path.join(dir, 'system_errors.log');
    if (fs.existsSync(log)) assert.ok(!fs.readFileSync(log, 'utf8').includes(s.id));
});

test('the view page: noindex, no referrer, no store, no secret in the HTML; the tool page has its own script', async () => {
    const s = await create('page');
    const r = await fetch(`${site.base}/pages/segreto.php?s=${s.id}&lang=en`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    assert.match(r.headers.get('cache-control'), /no-store/);
    assert.match(r.headers.get('x-robots-tag'), /noindex/);
    const html = await r.text();
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(html, /id="segreto-view"/);
    assert.match(html, /js\/strumenti\/segreto\.js\?v=\d+/);
    assert.ok(!html.includes(s.ct));
    assert.equal((await peek(s.id)).exists, true, 'loading the page does not burn it');
    const tool = await (await fetch(`${site.base}/pages/strumenti.php?tool=segreto&lang=it`)).text();
    assert.ok(tool.includes('<title>Segreto che si autodistrugge — ') && tool.includes('id="tool-segreto"'));
});

test('rate limits: 20 creates an hour per address, then a polite refusal', async () => {
    const b = await sg.seal('x', '');
    let slow = 0;
    for (let i = 0; i < 22; i++) if ((await c.post(API, { action: 'create', ct: b.ct, iv: b.iv, ttl: 3600 })).status === 429) slow++;
    assert.ok(slow >= 2);
    const peeks = await Promise.all(Array.from({ length: 65 }, () => c.get(API + '?id=' + 'A'.repeat(22))));
    assert.ok(peeks.some((r) => r.status === 429), 'peek is limited too');
});
