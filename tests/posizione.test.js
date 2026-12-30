// tests/posizione.test.js — "Change the GPS position": the pieces of the map and the search for places it needs, its files, and the panel with a stand-in for the app.
// What moves the phone is in the app: src/test/.../WalkTest.kt, and tools/emulatore.sh for the rest.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startSite, Client } = require('./helpers');
let chromium = null;
try { chromium = require('playwright').chromium; } catch (e) { /* no browser here */ }
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 TalveraApp/';

test('routes: a GPX is read and thinned out, lengths and times are right', () => {
    globalThis.document = undefined;
    const { gpx, length, time, metres } = require('../public/js/posizione.js');
    assert.deepEqual(gpx('<gpx><trk><trkseg><trkpt lat="45.1" lon="9.2"><ele>3</ele></trkpt><trkpt lon=\'9.3\' lat=\'45.2\'/></trkseg></trk><wpt lat="1" lon="1"/></gpx>'), [[45.1, 9.2], [45.2, 9.3]]);
    assert.deepEqual(gpx('<rtept lat="95" lon="1"/><rtept lat="x" lon="1"/>'), []); assert.deepEqual(gpx('hello'), []);
    const many = gpx(Array.from({ length: 9001 }, (_, i) => `<trkpt lat="${i / 1000}" lon="0"></trkpt>`).join(''));
    assert.ok(many.length <= 2000); assert.deepEqual([many[0], many.at(-1)], [[0, 0], [9, 0]]);
    assert.ok(Math.abs(metres([0, 0], [0, 1]) - 111195) < 5); assert.ok(Math.abs(metres([0, 179.5], [0, -179.5]) - 111195) < 5);
    assert.equal(length([[0, 0]]), 0); assert.deepEqual([time(20), time(600), time(3900)], ['< 1 min', '10 min', '1 h 5 min']);
});

test('the page: what it offers in a browser, in an old app and in the new one', async (t) => {
    const tiles = [], fake = http.createServer((req, res) => {
        if (req.url.includes('/search')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ results: [{ name: 'Pavia <b>', latitude: 45.19, longitude: 9.16, country: 'Italia', admin1: 'Lombardia', timezone: 'Europe/Rome' }] })); return; }
        tiles.push([req.url, req.headers]); res.setHeader('Content-Type', 'image/png'); res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    });
    await new Promise((r) => fake.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${fake.address().port}`, site = await startSite({ MAP_BASE_URL: base, METEO_BASE_URL: base });
    t.after(async () => { await site.stop(); fake.close(); });
    const c = new Client(site); await c.init();
    const page = async (ua) => (await fetch(site.base + '/pages/posizione.php', { headers: { 'User-Agent': ua } })).text();
    assert.doesNotMatch(await page('Mozilla/5.0 Chrome/131'), /id="gps"/); assert.match(await page('Mozilla/5.0 Chrome/131'), /app\.php/);
    assert.doesNotMatch(await page(UA + '0.1.19'), /id="gps"/); assert.match(await page(UA + '0.1.20'), /id="gps"/);
    assert.equal((await c.get('/api/meteo.php?places&city=Pavia')).status, 401);
    const tile = '/api/mappa.php?z=6&x=33&y=23'; const no = await c.get(tile); assert.ok(no.status >= 400, 'pieces of the map only for who is signed in');
    await c.register('gps_1');
    const yes = await c.get(tile); assert.equal(yes.status, 200);
    assert.ok((await c.get('/api/mappa.php?z=6&x=99&y=23')).status >= 400);
    if (!chromium) { t.diagnostic('no Playwright'); return; }
    const b = await chromium.launch(); t.after(() => b.close());
    const x = await b.newContext({ userAgent: UA + '0.1.20', viewport: { width: 390, height: 800 } }), p = await x.newPage(), wrong = []; p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => wrong.push(e.message));
    await x.addCookies([...c.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    await p.addInitScript(() => {
        window.sent = []; window.app = { on: false, allowed: false, overlay: false };
        const ears = []; window.TalveraApp = { addEventListener: (_, f) => ears.push(f), removeEventListener() {}, postMessage(s) { const m = JSON.parse(s); if (!m.cmd.startsWith('gps')) return; if (m.cmd !== 'gps_state') window.sent.push(m); if (m.cmd === 'gps_start') Object.assign(window.app, { on: true, paused: false, lat: m.plan.points[0][0], lng: m.plan.points[0][1], kmh: 0, left: 0 }); if (m.cmd === 'gps_stop') window.app.on = false; ears.forEach((f) => f({ data: 'gps ' + JSON.stringify(window.app) })); } };
    });
    await p.goto(site.base + '/pages/posizione.php?lang=en');
    await p.waitForSelector('.gp-setup:not([hidden])');                     // first time: how to choose Talvera in the settings
    await p.evaluate(() => { window.app.allowed = true; }); await p.waitForSelector('.gp-setup', { state: 'hidden' });
    const press = (name) => p.getByRole('button', { name, exact: true }).click();
    await press('Start'); assert.equal(await p.evaluate(() => window.sent.length), 0, 'nothing without a place');
    await p.fill('.gp-find input', 'https://www.google.com/maps/@41.8902,12.4922,15z'); await p.keyboard.press('Enter');
    await press('Start'); const [first] = await p.evaluate(() => window.sent);
    assert.deepEqual([first.plan.mode, first.plan.points], ['still', [[41.8902, 12.4922]]]);
    await p.waitForSelector('.gp-state.on');
    await p.fill('.gp-find input', 'Pavia'); await p.keyboard.press('Enter'); const place = p.locator('.gp-found button'); await place.waitFor();
    assert.match(await place.textContent(), /Pavia <b>/); await place.click();
    await press('Route'); for (const [px, py] of [[120, 120], [200, 160], [260, 90]]) await p.locator('.gp-map').click({ position: { x: px, y: py } });
    await press(await p.locator('.gp-go button').first().textContent()); const route = await p.evaluate(() => window.sent.at(-1).plan); assert.equal(route.mode, 'route'); assert.ok(route.points.length >= 3);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.vb_gps).recent.length), 2);
    await press('Stop'); assert.equal(await p.evaluate(() => window.sent.at(-1).cmd), 'gps_stop'); await p.waitForSelector('.gp-state:not(.on)');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(wrong, []);
    if (process.env.SHOTS) { await p.evaluate(() => { app.on = true; app.kmh = 5; app.left = 600; }); await p.waitForTimeout(1300); await p.screenshot({ path: process.env.SHOTS + '/gps.png', fullPage: true }); }
    assert.ok(tiles.length && tiles.every(([, h]) => !/gps_1|cookie/i.test(JSON.stringify(h))), 'who looks at the map does not reach the owner of the map');
});
