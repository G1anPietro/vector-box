// tests/dialetti.test.js — dialect dictionary: visibility of pending entries and audio, validation, magic-byte audio check, Range, reports, caps, erasure, export.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client, makeAdmin } = require('./helpers');

const API = '/api/dialetti.php';
const wav = (n = 200) => { const b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); return b; };
const webm = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(300, 1)]);
const ogg = () => Buffer.concat([Buffer.from('OggS'), Buffer.alloc(300, 2)]);

/** multipart POST (the helper client only speaks JSON) */
async function submit(c, fields, file, { csrf = true, mime = 'audio/webm' } = {}) {
    const fd = new FormData();
    fd.append('action', 'submit');
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    if (file) fd.append('audio', new Blob([file], { type: mime }), 'a.bin');
    const h = {};
    if (c.cookies.size) h.Cookie = c.cookieHeader();
    if (csrf && c.csrf) h['X-CSRF-Token'] = c.csrf;
    const res = await fetch(c.site.base + API, { method: 'POST', headers: h, body: fd });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) { /* */ }
    return { status: res.status, json };
}
const entry = (o = {}) => ({ dialect: 'romano', kind: 'word', term: 'abbozzà', meaning: 'smettila, lascia stare', example: '', ...o });
const raw = (c, url, headers = {}) => fetch(c.site.base + url, { headers: { ...(c.cookies.size ? { Cookie: c.cookieHeader() } : {}), ...headers } });

let site, alice, bob, admin, guest;
test.before(async () => {
    site = await startSite();
    alice = new Client(site); await alice.register('alice_d');
    bob = new Client(site); await bob.register('bob_d');
    admin = await makeAdmin(site);
    guest = new Client(site); await guest.init();
});
test.after(() => site.stop());

test('guests read approved entries only and cannot submit', async () => {
    const r = await guest.get(`${API}?dialect=romano`);
    assert.equal(r.status, 200);
    assert.ok(r.json.items.length >= 3);
    assert.ok(r.json.items.every((i) => i.status === 'approved' && i.dialect === 'romano'));
    assert.equal((await submit(guest, entry())).status, 401);
    assert.equal((await guest.get(`${API}?mine=1`)).status, 401);
    assert.equal((await guest.get(`${API}?pending=1`)).status, 403);
    assert.equal((await guest.get(`${API}?dialect=klingon`)).status, 400);
});

test('CSRF is required and validation works', async () => {
    assert.equal((await submit(alice, entry(), null, { csrf: false })).status, 403);
    assert.equal((await submit(alice, entry({ dialect: 'klingon' }))).status, 400);
    assert.equal((await submit(alice, entry({ kind: 'verb' }))).status, 400);
    assert.equal((await submit(alice, entry({ term: '' }))).status, 400);
    assert.equal((await submit(alice, entry({ term: 'x'.repeat(61) }))).json.code, 'TOO_LONG');
    assert.equal((await submit(alice, entry({ meaning: 'x'.repeat(201) }))).json.code, 'TOO_LONG');
    assert.equal((await submit(alice, entry({ example: 'x'.repeat(201) }))).json.code, 'TOO_LONG');
});

let pendingId, audioId;
test('submit text-only and with audio; pending is invisible to others but not to author and admin', async () => {
    const t = await submit(alice, entry());
    assert.equal(t.json.success, true); assert.equal(t.json.status, 'pending'); pendingId = t.json.id;
    const a = await submit(alice, entry({ term: 'mejo', meaning: 'meglio, più bene' }), wav(), { mime: 'text/plain' });
    assert.equal(a.json.success, true, JSON.stringify(a.json)); audioId = a.json.id;
    const files = fs.readdirSync(path.join(site.root, 'data', 'dialect_audio'));
    assert.equal(files.length, 1); assert.match(files[0], /^[0-9a-f]{32}\.wav$/);

    const seen = async (c) => (await c.get(`${API}?dialect=romano&q=mejo`)).json.items.length;
    assert.equal(await seen(guest), 0); assert.equal(await seen(bob), 0); assert.equal(await seen(alice), 0);   // not in the public list, not even for the author
    assert.equal((await raw(guest, `${API}?audio=${audioId}`)).status, 404);
    assert.equal((await raw(bob, `${API}?audio=${audioId}`)).status, 404);
    const mine = (await alice.get(`${API}?mine=1`)).json.items;
    assert.equal(mine.length, 2); assert.ok(mine.every((i) => i.status === 'pending'));
    const own = await raw(alice, `${API}?audio=${audioId}`);
    assert.equal(own.status, 200); assert.equal(own.headers.get('content-type'), 'audio/wav'); assert.equal(own.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await raw(admin, `${API}?audio=${audioId}`)).status, 200);
    const p = (await admin.get(`${API}?pending=1`)).json.items;
    assert.equal(p.length, 2); assert.equal(p[0].author, 'alice_d');
    assert.equal((await alice.get(`${API}?pending=1`)).status, 403);
});

test('bad audio: wrong magic bytes, oversized, too long', async () => {
    assert.equal((await submit(alice, entry({ term: 'a1' }), Buffer.from('<html>not audio at all, really</html>'), { mime: 'audio/webm' })).status, 415);
    assert.equal((await submit(alice, entry({ term: 'a2' }), Buffer.concat([wav(), Buffer.alloc(1572864)]))).status, 413);
    assert.equal((await submit(alice, entry({ term: 'a3', audio_ms: '25000' }), wav())).status, 413);
    assert.equal(fs.readdirSync(path.join(site.root, 'data', 'dialect_audio')).length, 1);
    assert.equal((await submit(alice, entry({ term: 'a4' }), webm())).json.success, true);
    assert.equal((await submit(alice, entry({ term: 'a5' }), ogg())).json.success, true);
});

test('duplicates are refused, also across users and spellings', async () => {
    const d = await submit(bob, entry({ term: 'ABBOZZÀ', meaning: 'Smettila,  lascia stare' }));
    assert.equal(d.status, 409); assert.equal(d.json.code, 'DUPLICATE');
    assert.equal((await submit(bob, entry({ term: 'daje', meaning: 'dai, forza (incoraggiamento o approvazione)' }))).json.code, 'DUPLICATE');   // the seed counts too
    assert.equal((await submit(bob, entry({ term: 'daje', meaning: 'un altro significato' }))).json.success, true);
});

test('admin approve makes it public, audio streams with Range; reject hides again', async () => {
    assert.equal((await alice.post(API, { action: 'approve', id: audioId })).status, 403);
    assert.equal((await admin.post(API, { action: 'approve', id: audioId })).json.success, true);
    const l = (await guest.get(`${API}?q=MEJO`)).json.items;
    assert.equal(l.length, 1); assert.equal(l[0].has_audio, true);
    const full = await raw(guest, `${API}?audio=${audioId}`);
    assert.equal(full.status, 200); assert.equal(full.headers.get('accept-ranges'), 'bytes'); assert.equal((await full.arrayBuffer()).byteLength, 244);
    const part = await raw(guest, `${API}?audio=${audioId}`, { Range: 'bytes=10-19' });
    assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 10-19/244'); assert.equal((await part.arrayBuffer()).byteLength, 10);
    assert.equal((await raw(guest, `${API}?audio=${audioId}`, { Range: 'bytes=900-' })).status, 416);
    assert.equal((await admin.post(API, { action: 'reject', id: audioId })).json.success, true);
    assert.equal((await raw(guest, `${API}?audio=${audioId}`)).status, 404);
    assert.equal((await guest.get(`${API}?q=mejo`)).json.items.length, 0);
    assert.equal((await alice.get(`${API}?mine=1`)).json.items.find((i) => i.id === audioId).status, 'rejected');
    await admin.post(API, { action: 'approve', id: audioId });
});

test('admin entries are published at once; search and filters', async () => {
    const r = await submit(admin, entry({ dialect: 'veneto', kind: 'phrase', term: 'Gò fame, màgna sùbito', meaning: 'ho fame' }));
    assert.equal(r.json.status, 'approved');
    assert.equal((await guest.get(`${API}?q=${encodeURIComponent('GO FAME')}`)).json.items.length, 1);
    assert.equal((await guest.get(`${API}?dialect=veneto&kind=phrase`)).json.items.length, 1);
    assert.equal((await guest.get(`${API}?dialect=veneto&kind=word`)).json.items.every((i) => i.kind === 'word'), true);
    assert.equal((await guest.get(`${API}?q=${encodeURIComponent('100%')}`)).json.items.length, 0);   // LIKE wildcards are escaped
    const all = (await guest.get(`${API}?offset=0`)).json; assert.ok(all.items.length <= 30);
    assert.equal((await guest.get(`${API}?q=magnar`)).json.items[0].term, 'magnar');
});

test('report once per user; delete rules', async () => {
    const id = (await guest.get(`${API}?q=pota`)).json.items[0].id;
    assert.equal((await guest.post(API, { action: 'report', id })).status, 401);
    await bob.post(API, { action: 'report', id }); await bob.post(API, { action: 'report', id });
    assert.equal(site.db('SELECT reports FROM dialect_words WHERE id = ?', [id])[0].reports, 1);
    await alice.post(API, { action: 'report', id });
    assert.equal(site.db('SELECT reports FROM dialect_words WHERE id = ?', [id])[0].reports, 2);
    assert.equal((await admin.get(`${API}?pending=1`)).json.items.some((i) => i.id === id && i.reports === 2), true);
    assert.equal((await alice.post(API, { action: 'report', id: pendingId })).status, 404);   // pending cannot be reported
    // delete: not someone else's, own yes, audio file goes away
    assert.equal((await bob.post(API, { action: 'delete', id: audioId })).status, 404);
    assert.equal((await alice.post(API, { action: 'delete', id: pendingId })).json.success, true);
    assert.equal((await alice.post(API, { action: 'delete', id: audioId })).json.success, true);
    assert.equal(fs.readdirSync(path.join(site.root, 'data', 'dialect_audio')).length, 2);   // the webm and ogg of the earlier test
    assert.equal((await admin.post(API, { action: 'delete', id })).json.success, true);
});

test('a user may have at most 10 entries waiting', async () => {
    const c = new Client(site); await c.register('carla_d');
    site.db('DELETE FROM rate_limits');
    let last;
    for (let i = 0; i < 11; i++) { last = await submit(c, entry({ term: `cap${i}`, meaning: `m${i}` })); if (i < 10) assert.equal(last.json.success, true); }
    assert.equal(last.json.code, 'LIMIT');
});

test('deleting an account removes its entries and audio; export lists them', async () => {
    const d = new Client(site); await d.register('dario_d');
    const a = await submit(d, entry({ term: 'zzdario', meaning: 'prova' }), wav());
    const file = site.db('SELECT audio_file f FROM dialect_words WHERE id = ?', [a.json.id])[0].f;
    const dir = path.join(site.root, 'data', 'dialect_audio');
    assert.ok(fs.existsSync(path.join(dir, file)));
    const ex = await d.get('/api/account_data.php?action=export');
    assert.match(ex.text, /zzdario/, ex.text.slice(0, 200));
    const del = await d.post('/api/account_data.php', { action: 'delete', password: 'password123' });
    assert.equal(del.json && del.json.success, true, del.text.slice(0, 200));
    assert.equal(site.db("SELECT COUNT(*) n FROM dialect_words WHERE term = 'zzdario'")[0].n, 0);
    assert.ok(!fs.existsSync(path.join(dir, file)));
});

test('the page is served in Italian and English', async () => {
    const it = await (await fetch(site.base + '/pages/dialetti.php?lang=it')).text();
    assert.match(it, /Dizionario dei dialetti/); assert.match(it, /<html lang="it">/); assert.match(it, /name="description"/);
    const en = await (await fetch(site.base + '/pages/dialetti.php?lang=en')).text();
    assert.match(en, /Dialect dictionary/); assert.match(en, /<html lang="en">/);
});

test('only this page may use the microphone: the header lets it record, the others stay closed', async () => {
    const site = await startSite();
    try {
        const policy = async (p) => (await fetch(site.base + p)).headers.get('permissions-policy');
        assert.match(await policy('/pages/dialetti.php'), /microphone=\(self\)/);
        assert.match(await policy('/pages/giochi.php'), /microphone=\(\)/);
    } finally { await site.stop(); }
});

test('the sentence of the day: on the Italian home page, under the rest of the site, answered without an account, shown there only once approved', async () => {
    const home = async (l) => (await (await fetch(site.base + '/?lang=' + l)).text());
    const page = await home('it'), phrase = page.match(/id="say" data-phrase="([^"]+)"/)[1].replace(/&#0?39;/g, "'");
    assert.ok(JSON.parse(fs.readFileSync(path.join(site.root, 'lib/dialetti-frasi.json'), 'utf8')).includes(phrase));
    assert.ok(page.indexOf('class="icons"') < page.indexOf('id="say"') && page.indexOf('id="say"') < page.indexOf('class="win wide today"'));
    assert.ok(!(await home('en')).includes('id="say"'), 'only for who reads Italian');
    const say = (c, o = {}) => c.post(API, { action: 'today', phrase, dialect: 'romano', term: 'Annamo <b>', ...o });
    assert.equal((await fetch(site.base + API, { method: 'POST', body: JSON.stringify({ action: 'today', phrase, dialect: 'romano', term: 'x' }) })).status, 403, 'no CSRF token');
    for (const bad of [{ phrase: 'Una frase mia' }, { dialect: 'klingon' }, { term: '  ' }, { term: 'x'.repeat(61) }, { phrase: ['x'] }]) assert.equal((await say(guest, bad)).status, 400, JSON.stringify(bad));
    assert.deepEqual((await say(guest)).json, { success: true, status: 'pending' });
    assert.equal((await say(alice, { term: 'annamo  <B>' })).json.code, 'DUPLICATE');
    assert.ok(!(await home('it')).includes('Annamo'));
    const w = (await admin.get(`${API}?pending=1`)).json.items.find((i) => i.term === 'Annamo <b>');
    assert.deepEqual([w.author, w.meaning], ['', phrase]);
    assert.equal((await admin.post(API, { action: 'approve', id: w.id })).status, 200);
    assert.ok((await home('it')).includes('<b>Romano</b> Annamo &lt;b&gt;'));
    for (let i = 0; i < 4; i++) assert.equal((await say(guest, { term: 'n' + i })).status, 200);
    assert.equal((await say(guest, { term: 'troppo' })).status, 429, 'five an hour');
    assert.deepEqual((await say(admin, { term: 'mejo' })).json, { success: true, status: 'approved' });
});
