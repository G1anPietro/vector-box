// tests/visits.test.js — visit log (data/visits.log) and the ntfy notification for new visits
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { startSite, Client, makeAdmin, freePort } = require('./helpers');

const FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test.describe('visits', () => {
    let site, ntfy, ntfyPort;
    const pushes = [];

    test.before(async () => {
        ntfyPort = await freePort();
        ntfy = http.createServer((req, res) => {
            let body = '';
            req.on('data', (c) => { body += c; });
            req.on('end', () => { pushes.push({ title: req.headers.title, body }); res.end('{}'); });
        }).listen(ntfyPort, '127.0.0.1');
        site = await startSite({
            TRUSTED_PROXIES: '127.0.0.1',            // so X-Forwarded-For stands in for real visitors
            VISIT_NTFY_URL: `http://127.0.0.1:${ntfyPort}/visits`,
        });
    });
    test.after(async () => { ntfy.close(); await site.stop(); });

    const visit = (ip, url = '/pages/giochi.php', ua = FIREFOX, client = null) =>
        (client || new Client(site)).get(url, { headers: { 'User-Agent': ua, 'X-Forwarded-For': ip } });
    const logLines = () => {
        const f = path.join(site.root, 'data', 'visits.log');
        return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean) : [];
    };

    test('a new visitor is logged once and notified once', async () => {
        assert.equal((await visit('203.0.113.5')).status, 200);
        await visit('203.0.113.5', '/pages/resume.php');   // same visit: a page view, not a new visit
        await sleep(300);
        const lines = logLines();
        assert.equal(lines.length, 1);
        const cols = lines[0].split('\t');
        assert.equal(cols[1], '203.0.113.5');
        assert.equal(cols[3], '/pages/giochi.php');
        assert.equal(cols[4], 'Firefox, Android');
        assert.equal(cols[5], 'first');
        assert.equal(pushes.length, 1);
        assert.match(pushes[0].body, /Nuovo visitatore su \/pages\/giochi\.php/);
        assert.ok(!pushes[0].body.includes('203.0.113.5'));   // no IP and no name to somebody else's server
    });

    test('the most played games are at the top of the games page: one for each person every half hour, only games, only the last 30 days', async () => {
        const top = async () => [...(await visit('203.0.113.60')).text.split('id="top"')[1].split('</ul>')[0].matchAll(/data-id="(\w+)"/g)].map((m) => m[1]);
        const usual = await top(); assert.equal(usual.length, 6);
        const open = (ip, page) => visit(ip, '/api/visit.php?p=/pages/' + page);
        for (const ip of ['203.0.113.61', '203.0.113.62']) await open(ip, 'minato.html');
        await open('203.0.113.61', 'vault.php'); await open('203.0.113.61', 'vault.php'); await open('203.0.113.61', 'vault.php');
        for (const no of ['resume.php', '../x.html', 'minato.php']) await open('203.0.113.63', no);
        site.db("INSERT INTO game_opens (game, day, n) VALUES ('snake', '2020-01-01', 999)");
        assert.deepEqual(site.db('SELECT game, n FROM game_opens WHERE n < 900 ORDER BY game'), [{ game: 'minato', n: 2 }, { game: 'vault', n: 1 }]);
        assert.deepEqual((await top()).slice(0, 3), ['minato', 'vault', usual[0]]); assert.equal((await top()).length, 6);
    });

    test('bots and the server itself are ignored', async () => {
        const before = logLines().length;
        await visit('203.0.113.9', '/pages/giochi.php', 'Mozilla/5.0 (compatible; Googlebot/2.1)');
        await visit('203.0.113.9', '/pages/giochi.php', 'curl/8.5.0');
        await new Client(site).get('/pages/giochi.php', { headers: { 'User-Agent': FIREFOX } }); // 127.0.0.1
        await sleep(200);
        assert.equal(logLines().length, before);
    });

    test('static game pages report through the beacon', async () => {
        const r = await visit('198.51.100.7', '/api/visit.php?p=%2Fpages%2Fspia.html');
        assert.equal(r.status, 204);
        await sleep(300);
        const last = logLines().at(-1).split('\t');
        assert.equal(last[1], '198.51.100.7');
        assert.equal(last[3], '/pages/spia.html');
        assert.match(pushes.at(-1).body, /\/pages\/spia\.html/);
    });

    test('a logged-in user is named in the log, not in the notification; an admin is logged but not notified', async () => {
        const user = new Client(site);
        await user.register('visit_user');
        await visit('198.51.100.20', '/index.php', FIREFOX, user);
        await sleep(300);
        assert.equal(logLines().at(-1).split('\t')[2], 'visit_user');
        assert.match(pushes.at(-1).body, /^Un utente registrato su \/index\.php/);

        const pushesBefore = pushes.length;
        const admin = await makeAdmin(site, 'visit_admin');
        await visit('198.51.100.21', '/index.php', FIREFOX, admin);
        await sleep(300);
        assert.equal(logLines().at(-1).split('\t')[2], 'visit_admin');
        assert.equal(pushes.length, pushesBefore);
    });

    test('where they come from: the other site, an invitation, a social app, our app; never the code of a room', async () => {
        const from = async (ip, url, headers = {}) => {
            await new Client(site).get(url, { headers: { 'User-Agent': FIREFOX, 'X-Forwarded-For': ip, ...headers } });
            return logLines().at(-1).split('\t').slice(1).filter((x, i) => i === 0 || i === 5);
        };
        const page = `${site.base}/pages/spia.html`, beacon = '/api/visit.php?p=%2Fpages%2Fspia.html';
        let n = 0; const is = async (want, ...a) => { const ip = `198.51.100.${100 + n++}`; assert.deepEqual(await from(ip, ...a), [ip, want]); };
        await is('www.google.com', '/pages/giochi.php', { Referer: 'https://www.google.com/' });
        await is('org.telegram.messenger', '/pages/giochi.php', { Referer: 'android-app://org.telegram.messenger/' });
        await is('-', '/pages/giochi.php', { Referer: `${site.base}/pages/x.php` });
        await is('invito', '/pages/partite.php?sfida=ABCDEFGH');
        await is('chatgpt.com', '/pages/giochi.php?utm_source=chatgpt.com');
        await is('instagram.com', '/pages/giochi.php', { 'User-Agent': 'Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 300.0' });
        await is('app', '/pages/giochi.php', { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Safari/537.36 TalveraApp/0.1.21' });
        await is('www.bing.com', beacon + '&r=www.bing.com', { Referer: page });
        await is('invito', beacon, { Referer: page + '?room=ABCD' });
        await is('scriptx.example', beacon + '&r=' + encodeURIComponent('<script>x.example\t'), { Referer: page });
        await is('-', beacon + '&r[]=x', { Referer: page });
        await sleep(300);
        assert.ok(pushes.some((p) => /\nda Google$/.test(p.body)) && pushes.some((p) => /\nda un invito$/.test(p.body)));
        assert.ok(!fs.readFileSync(path.join(site.root, 'data', 'visits.log'), 'utf8').includes('ABCD'));
    });

    test('the beacon only accepts site paths', async () => {
        await visit('198.51.100.30', '/api/visit.php?p=https%3A%2F%2Fevil.example%2F');
        await sleep(200);
        assert.equal(logLines().at(-1).split('\t')[3], '/?');
    });
});

test.describe('visit statistics page', () => {
    test('admin only; counts come from visits.log', async () => {
        const fs = require('fs'), path = require('path');
        const site = await startSite();
        try {
            await fetch(`${site.base}/index.php`);
            const day = require('node:child_process').execFileSync('php', ['-r', 'echo date("Y-m-d");']).toString();   // the day of PHP: after midnight it is not the one of UTC
            const line = (ip, user, page, back, ref = '-') => [`${day} 10:00:00`, ip, user, page, 'Firefox, Android', back ? 'returning' : 'first', ref].join('\t');
            fs.writeFileSync(path.join(site.root, 'data/visits.log'), [line('1.1.1.1', '-', '/pages/giochi.php', false),
                line('1.1.1.2', 'mario', '/pages/spia.html', true), line('1.1.1.3', '-', '/pages/giochi.php', false)].join('\n') + '\n');
            assert.equal((await fetch(`${site.base}/pages/stats.php`)).status, 403);
            const user = new Client(site); await user.register('st_user');
            assert.equal((await user.get('/pages/stats.php')).status, 403);
            const admin = await makeAdmin(site, 'st_admin');
            const html = (await admin.get('/pages/stats.php?days=7')).text;
            assert.match(html, /<span class="big">3<\/span><span>visits today<\/span>/);
            assert.match(html, /\/pages\/giochi\.php<\/span>.*?<span class="value">2 /s);
            assert.match(html, />mario</);
            assert.match((await admin.get('/desktop.php')).text, /href="pages\/stats\.php"/);
            const refs = ['www.google.it', 'com.google.android.googlequicksearchbox', 'gemini.google.com', 'web.telegram.org', 'l.instagram.com', 'invito', 'app', 'blog.example', 'old.duckdns.org', '-'];
            fs.writeFileSync(path.join(site.root, 'data/visits.log'), refs.map((r, i) => line('1.1.2.' + i, '-', '/pages/spia.html', false, r)).join('\n') + '\n');
            const box = (await admin.get('/pages/stats.php?days=7')).text.split('id="provenienza"')[1].split('</section>')[0];
            const n = (label) => +(box.match(new RegExp(`<span class="label"[^>]*>${label}[^<]*</span>.*?class="value">(\\d+)`)) || [])[1];
            assert.deepEqual(['A search engine', 'An AI', 'A chat', 'A social', 'An invitation', 'The Talvera app', 'Another site', 'Not said, first time, on an inner page', 'Google', 'blog.example'].map(n), [2, 1, 1, 1, 1, 1, 1, 2, 2, 1]);
        } finally { await site.stop(); }
    });
});
