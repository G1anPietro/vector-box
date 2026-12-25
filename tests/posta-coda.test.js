// tests/posta-coda.test.js — the outgoing e-mail queue against a fake mail service on this computer (never a real one): growing waits
// between the attempts, the same key at every attempt, a refused or too old message is given up and its writer is told, the bells worker empties it too
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { execFile, execFileSync } = require('child_process');
const { startSite, Client, makeAdmin } = require('./helpers');

test.describe('mail queue', () => {
    let site, admin, me, dir, service, answer;
    const got = [];   // what reached the service
    const phpEnv = () => ({ ...process.env, PHP_INI_SCAN_DIR: ':' + dir });
    const run = (script, args = []) => new Promise((ok, no) => execFile('php', [path.join(site.root, 'bin', script), ...args], { env: phpEnv() }, (e, out, err) => (e ? no(new Error(out + err)) : ok(out))));
    const row = (id) => site.db('SELECT status, attempts, last_error, sent_at FROM mail_queue WHERE id = ?', [id])[0];
    const add = (subject, { kind = 'user', age = 0, attempts = 0, account } = {}) => site.db("INSERT INTO mail_queue (account_id, to_email, subject, body, kind, created_at, attempts, from_email) VALUES (?, 'out@example.org', ?, 'text', ?, strftime('%s','now') - ?, ?, 'capo@talvera.site') RETURNING id",
        [account || me.id, subject, kind, age, attempts])[0].id;
    const later = (id, sec) => site.db('UPDATE mail_queue SET sent_at = sent_at - ? WHERE id = ?', [sec, id]);
    const inbox = async () => (await admin.get('/api/webmail.php?action=list&folder=inbox')).json.rows;
    const send = (body) => admin.post('/api/webmail.php', { action: 'send', from_id: me.from, to: 'out@example.org', body: 'hello', ...body });

    test.before(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-posta-'));
        const key = path.join(dir, 'key.pem'), cert = path.join(dir, 'cert.pem');
        execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
        fs.writeFileSync(path.join(dir, 'ca.ini'), `curl.cainfo=${cert}\n`);
        service = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (q, r) => {
            let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { const m = { key: q.headers['idempotency-key'], ...JSON.parse(b) }; got.push(m); const [code, json] = answer(m); if (!code) { q.socket.destroy(); return; } r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(json || {})); });
        });
        await new Promise((ok) => service.listen(0, '127.0.0.1', ok));
        const before = process.env.PHP_INI_SCAN_DIR;
        process.env.PHP_INI_SCAN_DIR = ':' + dir;   // the test site trusts the fake service
        try { site = await startSite({ MAIL_DRIVER: 'http', MAIL_HTTP_URL: `https://localhost:${service.address().port}/emails`, MAIL_API_KEY: 'k', MAIL_DOMAIN: 'talvera.site', SITE_URL: 'https://example.org' }); }
        finally { if (before === undefined) delete process.env.PHP_INI_SCAN_DIR; else process.env.PHP_INI_SCAN_DIR = before; }
        admin = await makeAdmin(site, 'mq_admin');
        await admin.post('/api/webmail.php', { action: 'create_address', local: 'capo', username: 'mq_admin' });
        me = { id: site.db("SELECT id FROM accounts WHERE username = 'mq_admin'")[0].id, from: (await admin.get('/api/webmail.php?action=boot')).json.addresses[0].id };
        site.db("UPDATE accounts SET lang = 'it' WHERE id = ?", [me.id]);
    });
    test.after(async () => { await site.stop(); service.close(); fs.rmSync(dir, { recursive: true, force: true }); });
    test.beforeEach(() => { got.length = 0; answer = () => [200, { id: 'x' }]; site.db('DELETE FROM mail_queue'); site.db('DELETE FROM mail_inbox'); site.db('DELETE FROM notifications'); });

    test('the service is down: growing waits for hours, always the same key, then it goes out once', async () => {
        answer = () => [503];
        const r = await send({ subject: 'Preventivo' });
        assert.deepEqual([r.json.success, r.json.sent_now, r.json.refused], [true, 0, []]);
        const id = site.db('SELECT id FROM mail_queue')[0].id;
        assert.deepEqual([row(id).status, row(id).attempts], ['pending', 1]);
        await run('mail-worker.php');
        assert.equal(row(id).attempts, 1, 'not before its time');
        for (const wait of [60, 300, 1800, 7200, 14400]) {
            later(id, wait - 20); await run('mail-worker.php');
            const n = row(id).attempts;
            later(id, 20); await run('mail-worker.php');
            assert.equal(row(id).attempts, n + 1, `one attempt after ${wait} s`);
        }
        assert.equal(row(id).status, 'pending'); assert.equal((await inbox()).length, 0, 'nobody is worried meanwhile');
        answer = () => [200, { id: 'x' }];
        later(id, 28800);
        await Promise.all([run('mail-worker.php'), run('appunti-ai.php', ['--bells-only']), run('mail-worker.php')]);
        assert.equal(row(id).status, 'sent');
        assert.equal(got.length, 7, 'three runs together: one message');
        assert.equal(new Set(got.map((g) => g.key)).size, 1); assert.ok(got[0].key);
    });

    test('an answer lost on the way is tried again with the same key; "already accepted with this key" counts as sent', async () => {
        answer = () => [0];
        const id = add('Persa'); await run('mail-worker.php');
        assert.deepEqual([row(id).status, row(id).attempts], ['pending', 1]);
        answer = () => [409, { name: 'invalid_idempotent_request', message: 'used' }];
        later(id, 60); await run('mail-worker.php');
        assert.equal(row(id).status, 'sent');
        assert.equal(got[0].key, got[1].key);
        assert.equal((await inbox()).length, 0);
    });

    test('the last attempt fails: given up, the writer finds a message and a notification', async () => {
        answer = () => [500];
        const id = add('Ultima', { attempts: 6 }); await run('mail-worker.php');
        assert.equal(row(id).status, 'failed');
        const rows = await inbox();
        assert.deepEqual(rows.map((r) => [r.subject, r.is_read]), [['Non consegnata: Ultima', 0]]);
        assert.match(rows[0].snippet, /out@example\.org/);
        assert.deepEqual(site.db('SELECT user_id, title, url FROM notifications'), [{ user_id: me.id, title: 'Non consegnata: Ultima', url: '/pages/mail.php' }]);
        await run('mail-worker.php');
        assert.equal((await inbox()).length, 1, 'told once');
    });

    test('a refused message is not tried again: the page says it at once with the reason, and the others go on', async () => {
        answer = (m) => (m.subject === 'Rifiutata' ? [422, { name: 'validation_error', message: 'Invalid `to` field.' }] : [200, {}]);
        const r = await send({ subject: 'Rifiutata' });
        assert.deepEqual([r.json.success, r.json.sent_now, r.json.refused.length], [true, 0, 1]);
        assert.match(r.json.refused[0], /out@example\.org.*HTTP 422.*Invalid `to` field/);
        const id = site.db('SELECT id FROM mail_queue')[0].id;
        assert.equal(row(id).status, 'failed');
        assert.match((await inbox())[0].subject, /Rifiutata/);
        const a = add('Rifiutata'), b = add('Buona'); await run('mail-worker.php');
        assert.deepEqual([row(a).status, row(b).status], ['failed', 'sent']);
        for (const code of [408, 429, 401, 403]) {
            answer = () => [code]; const c = add('Dopo' + code); await run('mail-worker.php');
            assert.equal(row(c).status, 'pending', `${code} is tried again`); site.db('DELETE FROM mail_queue WHERE id = ?', [c]);
        }
    });

    test('messages left behind for a month never leave out of the blue; each writer is told', async () => {
        const month = 30 * 86400;
        const stuck = [add('Vecchia 1', { age: month, attempts: 1 }), add('Vecchia 2', { age: month, attempts: 1 }), add('Vecchia 3', { age: 86400 + 60 })];
        const quiet = [add('Conferma', { kind: 'verify', age: month }), add('News', { kind: 'bulk', age: month })];
        const fresh = add('Nuova', { age: 3600 });
        await Promise.all([run('appunti-ai.php', ['--bells-only']), run('mail-worker.php')]);
        for (const id of [...stuck, ...quiet]) assert.equal(row(id).status, 'failed');
        assert.equal(row(fresh).status, 'sent');
        assert.deepEqual(got.map((g) => g.subject), ['Nuova']);
        assert.deepEqual((await inbox()).map((r) => r.subject).sort(), [1, 2, 3].map((n) => 'Non consegnata: Vecchia ' + n), 'only what people wrote, once each');
    });

    test('a service that is down costs one attempt a run, not one timeout for each message', async () => {
        answer = () => [503];
        const ids = [add('A'), add('B'), add('C')]; await run('appunti-ai.php', ['--bells-only']);
        assert.equal(got.length, 1);
        assert.deepEqual(ids.map((id) => row(id).attempts), [1, 0, 0]);
        await run('appunti-ai.php', ['--bells-only']);
        assert.equal(got.at(-1).subject, 'B', 'the next run goes on from there');
    });

    test('a person\'s message goes before the news; an empty file is refused before sending', async () => {
        site.db("UPDATE accounts SET email = 'out@example.org', email_verified = 1, email_optin = 1 WHERE id = ?", [me.id]);
        add('Notizie', { kind: 'bulk' }); add('Mia'); await run('mail-worker.php');
        assert.deepEqual(got.map((g) => g.subject), ['Mia', 'Notizie']);
        const fd = new FormData(); fd.append('action', 'upload'); fd.append('file', new Blob([]), 'vuoto.txt');
        const up = await (await fetch(`${site.base}/api/webmail.php`, { method: 'POST', headers: { Cookie: admin.cookieHeader(), 'X-CSRF-Token': admin.csrf }, body: fd })).json();
        assert.equal(up.success, true);
        const r = await send({ subject: 'File', file_ids: [up.id] });
        assert.deepEqual([r.status >= 400, r.json.code], [true, 'empty_file']);
    });
});

test('the HTML twin of a mail: links between < >, quotes and brackets are whole, everything is escaped', () => {
    const html = (t) => /pre-wrap">(.*)<\/div>$/s.exec(execFileSync('php', ['-r', 'require $argv[1]; echo mailHtml($argv[2]);', path.join(__dirname, '..', 'public', 'api', 'mailer.php'), t]).toString())[1];
    const a = (u) => `<a href="${u}">${u}</a>`;
    assert.equal(html('<https://x.com/a>'), `&lt;${a('https://x.com/a')}&gt;`);
    assert.equal(html('"https://x.com/a", ok'), `&quot;${a('https://x.com/a')}&quot;, ok`);
    assert.equal(html('(https://x.com/?a=1&b=2).'), `(${a('https://x.com/?a=1&amp;b=2')}).`);
    assert.equal(html('https://it.wikipedia.org/wiki/Roma_(disambigua)'), a('https://it.wikipedia.org/wiki/Roma_(disambigua)'));
    assert.equal(html('<script>https://a.it/"onclick="x'), `&lt;script&gt;${a('https://a.it/')}&quot;onclick=&quot;x`);
});
