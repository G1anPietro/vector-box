// tests/famiglia.test.js — pages/famiglia.php: the machines of the house, the button that turns one on, the alerts of ntfy on the page and in the app
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { promisify } = require('util');
const run = promisify(require('child_process').execFile);   // never the Sync one: the false ntfy lives in this process
const { startSite, Client, makeAdmin, freePort, REPO } = require('./helpers');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* the browser part is skipped */ }

const TOKEN = 'x'.repeat(40);

test.describe('family', () => {
    let site, ntfy, udp, admin, user, up = true;
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-ssh-')), path0 = process.env.PATH;   // a false ssh: writes what it was given and says what is in `says`
    const kept = [], packets = [], asked = [];
    const say = (title, message, priority) => kept.push({ id: 'id' + kept.length, time: Math.floor(Date.now() / 1000), event: 'message', topic: 't', title, message, ...(priority ? { priority } : {}) });

    test.before(async () => {
        const port = await freePort();
        // like ntfy: POST keeps a message, GET /t/json?poll=1&since=<id> gives the later ones
        ntfy = http.createServer((req, res) => {
            const u = new URL(req.url, 'http://x');
            if (!up) { res.statusCode = 500; return res.end(); }
            if (req.method === 'GET') {
                asked.push(u.searchParams.get('since'));
                return res.end(kept.slice(kept.findIndex((m) => m.id === u.searchParams.get('since')) + 1).map((m) => JSON.stringify(m)).join('\n') + '\n');
            }
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => { say(req.headers.title, body); res.end('{}'); });
        }).listen(port, '127.0.0.1');
        udp = dgram.createSocket('udp4');
        udp.on('message', (m) => packets.push(m));
        await new Promise((ok) => udp.bind(0, '127.0.0.1', ok));
        fs.writeFileSync(path.join(bin, 'ssh'), `#!/bin/sh\nprintf '%s\\n' "$*" >> ${bin}/asked\ncat ${bin}/says\n`, { mode: 0o755 });
        process.env.PATH = bin + ':' + path0;
        site = await startSite({
            FAMILY_SSH_KEY: '/keys/main',
            NTFY_TOPIC_URL: `http://127.0.0.1:${port}/t`, VISIT_NOTIFY: 'false', FAMILY_TOKEN: TOKEN, FAMILY_WAKE_ADDR: `127.0.0.1:${udp.address().port}`,
            FAMILY_MACHINES: '"server|127.0.0.1, main|192.0.2.1|02:00:00:aa:bb:cc, desk|127.0.0.1|02:00:00:aa:bb:dd|owner, nas|192.0.2.2||-oProxyCommand=x, t14, bad name|x|y"',
        });
        admin = await makeAdmin(site); user = new Client(site); await user.register('plain_user');
    });
    test.after(async () => { process.env.PATH = path0; ntfy.close(); udp.close(); await site.stop(); fs.rmSync(bin, { recursive: true, force: true }); });

    const again = () => site.db('UPDATE alert_sources SET tried_at = 0');
    const page = async () => (await admin.get('/pages/famiglia.php?lang=en')).text;
    const report = (body, token = TOKEN) => fetch(site.base + '/api/famiglia.php', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const box = (html, name) => html.split('<li class="').find((x) => x.includes(`>${name}</span>`)).split('</li>')[0];

    test('only the admin opens the page and turns a machine on', async () => {
        assert.equal((await new Client(site).get('/pages/famiglia.php')).status, 403);
        assert.equal((await user.get('/pages/famiglia.php')).status, 403);
        assert.equal((await user.post('/api/famiglia.php', { action: 'wake', name: 'main' })).status, 403);
        assert.equal((await admin.post('/api/famiglia.php', { action: 'wake', name: 'main' }, { csrf: false })).status, 403);
        assert.equal((await admin.post('/api/famiglia.php', { action: 'wake', name: 'server' })).status, 404);   // no MAC
        assert.equal(packets.length, 0);
        assert.equal((await admin.post('/api/famiglia.php', { action: 'wake', name: 'main' })).status, 200);
        await new Promise((ok) => setTimeout(ok, 100));
        assert.equal(packets.length, 3);
        assert.equal(packets[0].toString('hex'), 'ff'.repeat(6) + '020000aabbcc'.repeat(16));
    });

    test('the admin commands a machine that has an SSH user: only the known words, and what it answers', async () => {
        const say = (t) => fs.writeFileSync(path.join(bin, 'says'), t), asked = () => { try { return fs.readFileSync(path.join(bin, 'asked'), 'utf8').trim().split('\n'); } catch (e) { return []; } };
        const go = (who, action, name = 'desk', o) => who.post('/api/famiglia.php', { action, name }, o);
        say('ok\r\n');
        assert.equal((await go(user, 'off')).status, 403); assert.equal((await go(admin, 'off', 'desk', { csrf: false })).status, 403);
        for (const n of ['main', 'server', 'nas', 'nobody', ['desk']]) assert.equal((await go(admin, 'off', n)).status, 404);   // no user, or one that ssh would read as an option
        for (const a of ['shutdown', 'monitor_on; reboot', '', ['off']]) assert.equal((await go(admin, a)).status, 400);
        assert.deepEqual(asked(), []);
        for (const a of ['monitor_on', 'monitor_off', 'lock', 'unlock', 'hibernate', 'off']) assert.equal((await go(admin, a)).status, 200);
        assert.deepEqual(asked().map((l) => l.split(' ').slice(-2).join(' ')), ['monitor-on', 'monitor-off', 'lock', 'unlock', 'hibernate', 'shutdown'].map((w) => 'owner@127.0.0.1 ' + w));
        assert.match(asked()[0], /-i \/keys\/main .*StrictHostKeyChecking=yes -o UserKnownHostsFile=\/keys\/main\.hosts/);
        say('nobody\n'); let r = await go(admin, 'monitor_off'); assert.equal(r.status, 409); assert.equal(r.json.code, 'nobody');
        say('failed\n'); assert.equal((await go(admin, 'unlock')).json.code, 'failed');
        for (const t of ['', 'Welcome\nok']) { say(t); r = await go(admin, 'lock'); assert.equal(r.status, 502); assert.equal(r.json.code, 'no_answer'); }
        const html = await page();
        assert.deepEqual([...box(html, 'desk').matchAll(/data-do="(\w+)"/g)].map((m) => m[1]), ['monitor_on', 'monitor_off', 'lock', 'unlock', 'hibernate', 'off']);
        assert.doesNotMatch(box(html, 'main') + box(html, 'server') + box(html, 'nas'), /data-do|data-dark/);
        assert.ok(!html.includes('owner') && !html.includes('/keys/'));
    });

    test('what answers is on, what does not is off and has the button; a machine that only reports is unknown until it does', async () => {
        const html = await page();
        assert.match(box(html, 'server'), /^on"/); assert.doesNotMatch(box(html, 'server'), /data-wake/);
        assert.match(box(html, 'main'), /^off"/); assert.match(box(html, 'main'), /data-wake="main"/);
        assert.match(box(html, 't14'), /^none"/);
        assert.ok(!html.includes('bad name') && !html.includes('02:00:00') && !html.includes('192.0.2.1'));
    });

    test('a machine sends its own state only with the token, and strange data is cut', async () => {
        assert.equal((await report({ name: 't14' }, 'wrong')).status, 401);
        assert.equal((await report({ name: 'nobody' })).status, 404);
        assert.equal((await report({ name: 't14', battery: 640, charging: true, jobs: [{ name: '<b>iso</b>', pct: 40, note: 'n'.repeat(300) }, { name: 7 }, 'x'] })).status, 200);
        const t14 = box(await page(), 't14');
        assert.match(t14, /^on"/); assert.match(t14, /<b>100%<\/b>, plugged in/); assert.match(t14, /&lt;b&gt;iso&lt;\/b&gt;<\/b> 40%/);
        assert.ok(!t14.includes('n'.repeat(81)));
        site.db("UPDATE machine_reports SET at = at - 1600 WHERE name = 't14'");
        assert.match(box(await page(), 't14'), /^off"[^]*silent: off, asleep or without network/);
    });

    test('one alert when a download or a print ends and when the battery is low; never the name of the file', async () => {
        const from = kept.length, job = (kind, name, pct) => ({ kind, name, pct });
        await report({ name: 't14', battery: 50, jobs: [job('download', 'secret.iso', 90), job('print', 'vase', 99)] });
        await report({ name: 't14', battery: 20, jobs: [job('download', 'secret.iso', 100), job('print', 'vase', 100), job('download', 'old', 100)] });
        await report({ name: 't14', battery: 19, jobs: [job('download', 'secret.iso', 100), job('print', 'vase', 100)] });
        await report({ name: 't14', battery: 18, charging: true });
        const sent = kept.slice(from);
        assert.deepEqual(sent.map((m) => m.title), ['t14: batteria bassa', 't14: download finito', 't14: stampa finita']);
        assert.ok(!JSON.stringify(sent).includes('secret') && !JSON.stringify(sent).includes('vase'));
    });

    test('the alerts of ntfy are on the page once, the visits apart, and only what is new is asked', async () => {
        say('Backup <i>', 'FAILED', 5); say('visit', 'someone', 2);
        say('50 EUR', 'A board'); kept.at(-1).click = 'https://shop.example/a?b=1&c="x'; say('odd', 'link'); kept.at(-1).click = 'javascript:alert(1)';
        again(); const html = await page(); again(); await page(); await page();
        assert.equal(html.split('Backup &lt;i&gt;').length, 2);
        assert.ok(html.includes('<a href="https://shop.example/a?b=1&amp;c=&quot;x" target="_blank"') && !html.includes('javascript:'), 'the link of the alert, only http');
        assert.ok(html.indexOf('someone') > html.indexOf('id="fa-quiet"'));
        assert.equal(site.db('SELECT COUNT(*) AS n FROM admin_alerts')[0].n, kept.length);
        assert.equal(asked.at(-1), kept.at(-1).id);
        const n = asked.length; await page(); assert.equal(asked.length, n);   // not at every opening
    });

    test('in the browser: turned on with the monitor off, then turned off after a question', { skip: !chromium && 'Playwright missing' }, async () => {
        const env = path.join(site.root, '.env'), before = fs.readFileSync(env, 'utf8'), browser = await chromium.launch();
        const last = () => fs.readFileSync(path.join(bin, 'asked'), 'utf8').trim().split(' ').at(-1);
        try {
            fs.writeFileSync(env, before.replace('desk|127.0.0.1', 'desk|192.0.2.9'));   // off
            fs.writeFileSync(path.join(bin, 'says'), 'ok\n'); fs.writeFileSync(path.join(bin, 'asked'), '');
            const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'it-IT' });
            await ctx.addCookies([...(admin.cookies instanceof Map ? admin.cookies : Object.entries(admin.cookies))].map(([name, value]) => ({ name, value: String(value), url: site.base })));
            const p = await ctx.newPage(), questions = [];
            p.on('dialog', (d) => { questions.push(d.message()); questions.length > 1 ? d.accept() : d.dismiss(); });
            await p.goto(site.base + '/pages/famiglia.php?lang=it');
            await p.locator('[data-wake="desk"][data-dark]').click();
            await p.locator('#fa-msg', { hasText: 'Segnale inviato' }).waitFor();
            fs.writeFileSync(env, before);   // it has started
            await p.locator('#fa-msg', { hasText: 'desk è accesa, a monitor spento.' }).waitFor({ timeout: 20000 });
            assert.equal(last(), 'monitor-off');
            assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
            await p.locator('[data-do="off"]').click(); assert.equal(last(), 'monitor-off', 'it said no');
            await p.locator('[data-do="off"]').click(); await p.locator('#fa-msg', { hasText: 'desk si sta spegnendo' }).waitFor();
            assert.equal(last(), 'shutdown'); assert.equal(questions.length, 2);
        } finally { fs.writeFileSync(env, before); await browser.close(); }
    });

    test('ntfy down: the page opens, says so and keeps the old ones', async () => {
        up = false; again();
        const html = await page(); up = true;
        assert.match(html, /ntfy does not answer now/); assert.match(html, /Backup &lt;i&gt;/);
    });

    test('the app of an admin gets the new alerts, the visits in one line; another account gets none', async () => {
        const phone = async (who) => {
            const { token } = (await who.post('/api/notifiche.php', { action: 'app_on' })).json;
            return async (q) => (await (await fetch(site.base + '/api/app_notifiche.php' + q, { headers: { Authorization: 'Bearer ' + token } })).json()).items;
        };
        const mine = await phone(admin), theirs = await phone(user);
        assert.deepEqual(await mine(''), []); assert.deepEqual(await theirs(''), []);
        assert.deepEqual(await mine('?n=0&m=0'), []);   // nothing of what was there before
        say('Disk space low', '9%'); say('visit', 'a', 2); say('visit', 'b', 2); again();
        await run('php', [path.join(site.root, 'bin/appunti-ai.php'), '--bells-only']);   // the timer of the server
        const items = await mine('?n=0&m=0');
        assert.deepEqual(items.map((i) => [i.title, i.channel, i.kind]).sort(), [['Disk space low', 'avvisi', undefined], ['Visits to the site', 'visite', undefined]], 'the visits come without a sound until somebody chooses');
        assert.deepEqual(items.map((i) => [i.title, i.body, i.url]).sort(), [['Disk space low', '9%', '/pages/famiglia.php'], ['Visits to the site', '2 new visits', '/pages/famiglia.php']]);
        assert.deepEqual(await mine('?n=0&m=0'), []); assert.deepEqual(await theirs('?n=0&m=0'), []);
    });

    test('the card on the home page is only for the admin, and the bar tells the app', async () => {
        for (const [who, there] of [[admin, true], [user, false], [new Client(site), false]]) {
            const html = (await who.get('/index.php')).text;
            assert.equal(html.includes('href="pages/famiglia.php"'), there); assert.equal(/<a class="user" data-family /.test(html), there);
        }
    });

    test('each account chooses what makes a sound in the app; the kinds of the server are of the admin', async () => {
        const { token } = (await admin.post('/api/notifiche.php', { action: 'app_on' })).json, q = '?n=0&m=0';
        const items = async () => (await (await fetch(site.base + '/api/app_notifiche.php' + q, { headers: { Authorization: 'Bearer ' + token } })).json()).items;
        const boxes = async (who) => Object.fromEntries([...(await who.get('/pages/account.php')).text.matchAll(/data-sound="(\w+)" (checked)?/g)].map((m) => [m[1], !!m[2]]));
        const set = (who, kind, on, o) => who.post('/api/notifiche.php', { action: 'app_sound', kind, on }, o);
        await items();
        assert.deepEqual(await boxes(admin), { messaggi: true, partite: true, avvisi: true, problemi: true, batteria: true, lavori: true, scritti: true, hunter: true, attacchi: false, riepilogo: false, visite: false });
        assert.deepEqual(Object.keys(await boxes(user)), ['messaggi', 'partite', 'avvisi']);
        assert.equal((await set(user, 'hunter', false)).status, 400); assert.equal((await set(admin, 'boh', false)).status, 400);
        assert.equal((await set(admin, 'visite', true, { csrf: false })).status, 403);
        for (const [k, on] of [['visite', true], ['batteria', false], ['hunter', false], ['hunter', true], ['messaggi', false]]) assert.equal((await set(admin, k, on)).status, 200);
        const now = await boxes(admin);
        assert.deepEqual([now.visite, now.batteria, now.hunter, now.messaggi, now.attacchi], [true, false, true, false, false]);
        for (const t of ['t14: batteria bassa', 't14: download finito', 'Banned: sshd', 'ASTA 30 EUR - ebay', 'vector-box: sito']) say(t, 'x');
        say('visit', 'c', 2);
        await user.post('/api/dm.php', { action: 'send', to: site.db("SELECT id FROM accounts WHERE username = 'root_admin'")[0].id, body: 'ciao' });
        again(); await page();
        assert.deepEqual(Object.fromEntries((await items()).map((i) => [i.title, i.channel])), { 't14: batteria bassa': 'visite', 't14: download finito': 'avvisi', 'Banned: sshd': 'visite', 'ASTA 30 EUR - ebay': 'avvisi', 'vector-box: sito': 'avvisi', 'Visits to the site': 'avvisi', plain_user: 'visite' });
    });

    test('the administration page: what needs a look, the ways to the other pages, the latest alerts', async () => {
        const html = async () => (await admin.get('/pages/stats.php?lang=en')).text.split('id="sez-riepilogo"')[1].split('id="sez-visite"')[0];
        const first = await html();
        assert.match(first, /<a href="famiglia\.php">An important alert in the last 24 hours/);   // the backup, priority 5
        for (const p of ['famiglia', 'admin_users', 'mail', 'newsletter', 'hunter', 'stato']) assert.ok(first.includes(`href="${p}.php"`), p);
        assert.match(first, /vector-box: sito/); assert.ok(!first.includes('someone'), 'no visits among the alerts');
        site.db('UPDATE admin_alerts SET at = at - 90000');
        assert.ok(!(await html()).includes('important alert in'));
    });

    test('tools/famiglia-invia.py sends the battery and the jobs', async () => {
        const home = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-fam-')), conf = path.join(home, '.config/famiglia'), power = path.join(home, 'power');
        const put = (f, t, mode) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t, { mode }); };
        put(path.join(conf, 'config'), `url=${site.base}/api/famiglia.php\nname=t14\ntoken=${TOKEN}\n`);
        put(path.join(conf, 'jobs'), '#!/bin/sh\nprintf "download\\tkali\\t42.7\\t3 MB/s\\nprint\\tvase\\t\\t\\n"\n', 0o755);
        put(path.join(power, 'BAT0/type'), 'Battery\n'); put(path.join(power, 'BAT0/capacity'), '73\n'); put(path.join(power, 'AC/type'), 'Mains\n'); put(path.join(power, 'AC/online'), '1\n');
        try {
            await run('python3', [path.join(REPO, 'tools/famiglia-invia.py')], { env: { ...process.env, HOME: home, FAMILY_POWER: power } });
            assert.deepEqual(JSON.parse(site.db("SELECT data FROM machine_reports WHERE name = 't14'")[0].data),
                { battery: 73, charging: true, jobs: [{ name: 'kali', kind: 'download', pct: 42, note: '3 MB/s' }, { name: 'vase', kind: 'print', pct: null, note: '' }] });
        } finally { fs.rmSync(home, { recursive: true, force: true }); }
    });
});
