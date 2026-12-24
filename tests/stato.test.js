// tests/stato.test.js — the public status page: what it says and what it never says, the measures (once every five minutes, a site that does
// not answer is down, a measure that did not work leaves a hole), the cache, a broken database
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFile, execFileSync } = require('child_process');
const { startSite, Client, freePort } = require('./helpers');

let site, c;
const cache = () => path.join(site.root, 'data/stato_cache.json');
const fresh = () => fs.rmSync(cache(), { force: true });
const env = (vars) => { for (const [k, v] of Object.entries(vars)) { const f = path.join(site.root, '.env'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').split('\n').filter((l) => !l.startsWith(k + '=')).join('\n').trimEnd() + `\n${k}=${v}\n`); } };
const worker = () => new Promise((res, rej) => execFile('php', [path.join(site.root, 'bin/mail-worker.php')], (e, out) => (e ? rej(e) : res(out))));   // not execFileSync: this process may be the fake site
const rows = () => site.db('SELECT part, ok, bad FROM status_days ORDER BY part');
const again = () => site.db("UPDATE app_settings SET value = '0' WHERE key = 'status_measured'");
const sums = () => Object.fromEntries(rows().map((r) => [r.part, [r.ok, r.bad]]));

test.before(async () => { site = await startSite(); c = new Client(site); });
test.after(() => site.stop());

test('without measures: works now, the history is "not measured", never "working"', async () => {
    const r = await c.get('/pages/stato.php?lang=it');
    assert.equal(r.status, 200);
    assert.match(r.text, /adesso funziona tutto/);
    assert.equal((r.text.match(/<i class="none" title/g) || []).length, 5 * 90);
    assert.doesNotMatch(r.text, /<i class="ok" title/);
    assert.equal((r.text.match(/Mai misurato/g) || []).length, 5);
    assert.match(r.text, /non sono ancora partite/);
    assert.match(r.text, /Posta <span class="st-now off">spenta adesso/);
});

test('the API says only works / does not work / off', async () => {
    const r = await c.get('/api/stato.php');
    assert.deepEqual(r.json, { now: { site: true, chat: true, games: true, notes: true, mail: null } });
});

test('one minute of cache: a second request makes no new check', async () => {
    const at = JSON.parse(fs.readFileSync(cache(), 'utf8')).generated_at;
    site.db('ALTER TABLE rooms RENAME TO rooms_x');
    try {
        assert.equal((await c.get('/api/stato.php')).json.now.chat, true, 'still the old answer');
        assert.equal(JSON.parse(fs.readFileSync(cache(), 'utf8')).generated_at, at);
        fresh();
        assert.deepEqual((await c.get('/api/stato.php')).json.now, { site: true, chat: false, games: true, notes: true, mail: null });
        assert.match((await c.get('/pages/stato.php?lang=en')).text, /Not working now: Chat\./);
    } finally { site.db('ALTER TABLE rooms_x RENAME TO rooms'); fresh(); }
});

test('mail: not working when a message has been waiting for more than an hour', async () => {
    env({ MAIL_DRIVER: 'log' });
    assert.equal((await c.get('/api/stato.php')).json.now.mail, true);
    site.db("INSERT INTO mail_queue (account_id, to_email, subject, body, kind, status, created_at) VALUES (1, 'a@example.org', 's', 'b', 'x', 'pending', CAST(strftime('%s','now') AS INTEGER) - 4000)");
    fresh();
    assert.equal((await c.get('/api/stato.php')).json.now.mail, false);
    site.db("INSERT INTO mail_queue (account_id, to_email, subject, body, kind, status, created_at, sent_at) VALUES (1, 'b@example.org', 's', 'b', 'x', 'sent', CAST(strftime('%s','now') AS INTEGER) - 60, CAST(strftime('%s','now') AS INTEGER) - 60)");
    fresh();
    assert.equal((await c.get('/api/stato.php')).json.now.mail, true, 'another one left after it: only that message was refused');
    site.db('DELETE FROM mail_queue');
    env({ MAIL_DRIVER: '' });
    fresh();
});

test('the measure: off in .env writes nothing; on, one row per part, and only once every five minutes', async () => {
    await worker();
    assert.deepEqual(rows(), []);
    env({ STATUS_MEASURE: 'true', SITE_URL: site.base });
    await Promise.all([worker(), worker(), worker()]);
    await worker();
    assert.deepEqual(sums(), { site: [1, 0], chat: [1, 0], games: [1, 0], notes: [1, 0] });   // mail is off: no row
    site.db("UPDATE app_settings SET value = CAST(value AS INTEGER) - 290 WHERE key = 'status_measured'");
    execFileSync('php', [path.join(site.root, 'bin/appunti-ai.php')]);   // the other program does it too
    assert.deepEqual(sums().site, [2, 0]);
    fresh();
    const page = (await c.get('/pages/stato.php?lang=it')).text;
    assert.equal((page.match(/<i class="ok" title/g) || []).length, 4);
    assert.match(page, /100% delle misure a posto, in 1 giorno misurato su 90/);
});

test('a site that does not answer, or answers with an error, is down; an answer that is not ours is not a measure', async () => {
    env({ SITE_URL: `http://127.0.0.1:${await freePort()}` });
    again(); await worker();
    assert.deepEqual(sums(), { site: [2, 1], chat: [2, 1], games: [2, 1], notes: [2, 1], mail: [0, 1] });
    let status = 503;
    const fake = http.createServer((q, s) => { s.statusCode = status; s.end('<html>?</html>'); });
    await new Promise((r) => fake.listen(0, '127.0.0.1', r));
    try {
        env({ SITE_URL: `http://127.0.0.1:${fake.address().port}` });
        again(); await worker();
        assert.deepEqual(sums().site, [2, 2]);
        for (status of [200, 403, 404]) { again(); await worker(); }
        assert.deepEqual(sums().site, [2, 2], 'a hole, not "working" and not "down"');
    } finally { fake.close(); env({ STATUS_MEASURE: 'false' }); }
});

test('the 90 days: working, with problems, down, not measured; a failure never becomes 100%; old days are deleted', async () => {
    site.db('DELETE FROM status_days');
    const day = (i) => new Date(Date.now() - i * 86400e3).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
    const put = (i, ok, bad) => site.db("INSERT INTO status_days VALUES (?, 'site', ?, ?)", [day(i), ok, bad]);
    for (let i = 1; i <= 10; i++) put(i, 288, 0);
    put(11, 287, 1); put(12, 10, 278); put(95, 0, 5); put(120, 1, 0);
    fresh();
    const page = (await c.get('/pages/stato.php?lang=it')).text;
    const li = page.split(/<li>\n/)[1];
    assert.deepEqual(['ok', 'part', 'bad', 'none'].map((k) => (li.match(new RegExp(`<i class="${k}" title`, 'g')) || []).length), [10, 1, 1, 78]);
    assert.match(li, /91,9% delle misure a posto, in 12 giorni misurati su 90/);
    assert.match(li, /fermo per circa 5 minuti/);
    assert.match(li, /fermo per circa 23 ore/);
    site.db("DELETE FROM status_days WHERE bad > 100");
    fresh();
    assert.match((await c.get('/pages/stato.php?lang=it')).text, /99,9% delle misure/);
    env({ STATUS_MEASURE: 'true', SITE_URL: site.base });
    again(); await worker();
    env({ STATUS_MEASURE: 'false' });
    assert.equal(site.db('SELECT COUNT(*) AS n FROM status_days WHERE day = ?', [day(120)])[0].n, 0);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM status_days WHERE day = ?', [day(12)])[0].n, 0);
});

test('nothing about the machine: no versions, paths, addresses, names of programs', async () => {
    fresh();
    for (const u of ['/pages/stato.php?lang=it', '/pages/stato.php?lang=en', '/api/stato.php']) {
        const t = (await c.get(u)).text.replace(/<head>[\s\S]*?<\/head>/, '');
        assert.doesNotMatch(t, /PHP\/|SQLite|nginx|\/var\/|\/home\/|\/tmp\/|\b\d{1,3}(\.\d{1,3}){3}\b|localhost|\bCPU\b|\bRAM\b|SQLSTATE|v\d+\.\d+/i, u);
    }
});

test('a broken database: the page still opens and says so', async () => {
    const db = path.join(site.root, 'data/vector_uplink.sqlite'), keep = fs.readFileSync(db);
    const u = new Client(site); await u.init();
    for (const x of ['-wal', '-shm']) fs.rmSync(db + x, { force: true });
    fs.writeFileSync(db, 'this is not a database'.repeat(500));
    fresh();
    try {
        for (const who of [new Client(site), u]) {
            const r = await who.get('/pages/stato.php?lang=it');
            assert.equal(r.status, 200);
            assert.match(r.text, /No, il sito ha un problema/);
            assert.match(r.text, /Lo storico non si può leggere/);
            assert.doesNotMatch(r.text, /SQLSTATE|file is not a database|Stack trace/i);
        }
        assert.deepEqual((await c.get('/api/stato.php')).json, { now: { site: false, chat: false, games: false, notes: false, mail: false } });
    } finally { for (const x of ['-wal', '-shm']) fs.rmSync(db + x, { force: true }); fs.writeFileSync(db, keep); }
});

test('linked at the bottom of the main pages and in the sitemap', async () => {
    for (const u of ['/index.php', '/pages/giochi.php', '/pages/appunti.php', '/pages/come-funziona.php', '/pages/sicurezza.php', '/sitemap.php']) assert.match((await c.get(u)).text, /stato\.php/, u);
});
