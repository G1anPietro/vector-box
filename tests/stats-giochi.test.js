// tests/stats-giochi.test.js — the admin stats page lists the games by visits and says how many were people coming back
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite, makeAdmin, Client } = require('./helpers');

test('stats: games section counts visits per game page and the returning share; admin only', async () => {
    const site = await startSite();
    try {
        const admin = await makeAdmin(site, 'stat_admin');
        const now = new Date().toISOString().slice(0, 10) + ' 12:00:00';
        const line = (ip, page, kind) => [now, ip, '-', page, 'mobile', kind, '-', 'ok'].join('\t');
        fs.writeFileSync(path.join(site.root, 'data', 'visits.log'), [
            line('1.1.1.1', '/pages/nomi.html', 'first'), line('2.2.2.2', '/pages/nomi.html', 'returning'),
            line('3.3.3.3', '/pages/nomi.html', 'returning'), line('4.4.4.4', '/pages/dieci.html', 'first'), line('5.5.5.5', '/', 'first'),
        ].join('\n') + '\n');
        const html = (await admin.get('/pages/stats.php?lang=en')).text;
        const games = html.slice(html.indexOf('<h2>Games</h2>'));
        assert.ok(games.includes('<h2>Games</h2>'));
        assert.match(games, /nomi · 67% back/); assert.match(games, /dieci · 0% back/);
        assert.ok(games.indexOf('nomi ·') < games.indexOf('dieci ·'), 'most visited first');
        assert.ok(!games.slice(0, games.indexOf('Landing pages')).includes('>/<'), 'the home page is not a game');
        assert.equal((await new Client(site).init().then((c) => c.get('/pages/stats.php'))).status, 403);
    } finally { site.stop(); }
});
