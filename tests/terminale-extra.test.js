// tests/terminale-extra.test.js — the terminal commands meteo, cowsay and suoni, and api/meteo.php against a fake weather server (never the Internet)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { startSite, Client, REPO } = require('./helpers');

let site, c, fake, seen = [], mode = 'ok';
const CITY = { results: [{ name: 'Roma', country: 'Italia', latitude: 41.89, longitude: 12.51 }] };
const WEATHER = {
    current: { temperature_2m: 11.6, apparent_temperature: 9.8, relative_humidity_2m: 71, wind_speed_10m: 12.4, weather_code: 3 },
    daily: { time: ['2026-12-24', '2026-12-25', 'x'], temperature_2m_min: [4.6, 3], temperature_2m_max: [13.2, 12], precipitation_probability_max: [60, null], weather_code: [61, 0] },
};
const env = (k, v) => { const f = path.join(site.root, '.env'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').split('\n').filter((l) => !l.startsWith(k + '=')).join('\n').trimEnd() + `\n${k}=${v}\n`); };
const ask = (city, lang = 'it', opts) => c.get(`/api/meteo.php?lang=${lang}&city=${encodeURIComponent(city)}`, opts);
const forget = () => site.db('DELETE FROM rate_limits');

test.before(async () => {
    fake = http.createServer((q, s) => {
        seen.push({ url: q.url, headers: q.headers });
        if (mode === 'down') { s.statusCode = 500; return s.end('no'); }
        if (mode === 'slow') return;   // never answers
        if (mode === 'redirect') { s.statusCode = 302; s.setHeader('Location', '/secret'); return s.end(); }
        if (mode === 'junk') return s.end('<html>');
        const u = new URL(q.url, 'http://x');
        s.end(JSON.stringify(u.pathname === '/v1/search' ? (/^nessuna/i.test(u.searchParams.get('name')) ? {} : CITY) : WEATHER));
    });
    await new Promise((r) => fake.listen(0, '127.0.0.1', r));
    site = await startSite({ METEO_BASE_URL: `http://127.0.0.1:${fake.address().port}` });
    c = new Client(site);
});
test.after(async () => { fake.closeAllConnections(); fake.close(); await site.stop(); });

test('meteo: place, now and the days, whole numbers', async () => {
    const r = await ask('Roma');
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, {
        success: true, place: 'Roma', country: 'Italia', now: { temp: 12, feels: 10, humidity: 71, wind: 12, code: 3 },
        days: [{ date: '2026-12-24', min: 5, max: 13, rain: 60, code: 61 }, { date: '2026-12-25', min: 3, max: 12, rain: null, code: 0 }],
    });
    assert.deepEqual(seen.map((s) => s.url.split('?')[0]), ['/v1/search', '/v1/forecast']);
});

test('meteo: nothing about the visitor goes out, and the city is only an encoded parameter', async () => {
    seen = [];
    await ask("L'Aquila, Sant' Élia", 'en', { headers: { 'User-Agent': 'SecretBrowser/9', 'X-Forwarded-For': '203.0.113.9', Referer: 'https://a.example/' } });
    assert.equal(seen.length, 2);
    assert.equal(new URL(seen[0].url, 'http://x').searchParams.get('name'), "L'Aquila, Sant' Élia");
    assert.deepEqual([...new URL(seen[0].url, 'http://x').searchParams.keys()], ['name', 'count', 'language', 'format']);
    for (const s of seen) {
        assert.equal(s.headers['user-agent'], 'weather-client/1.0');
        assert.deepEqual(Object.keys(s.headers).sort(), ['accept', 'host', 'user-agent']);
        assert.doesNotMatch(JSON.stringify(s), /203\.0\.113|SecretBrowser|a\.example|talvera|vector/i);
    }
});

test('meteo: kept for 30 minutes, also "no such city"; other cases and languages ask again', async () => {
    seen = [];
    await ask('Roma'); await ask('ROMA'); await ask(' roma ');
    assert.equal(seen.length, 0);
    assert.equal((await ask('Nessuna citta')).json.code, 'not_found');
    assert.equal((await ask('Nessuna citta')).status, 404);
    assert.equal(seen.length, 1);
    site.db('UPDATE weather_cache SET at = at - 1801');
    await ask('Roma');
    assert.equal(seen.length, 3);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM weather_cache')[0].n, 1, 'the old ones are gone');
});

test('meteo: refused without a call: empty, too long, addresses, control characters', async () => {
    seen = []; forget();
    for (const x of ['', 'a', 'x'.repeat(61), 'http://127.0.0.1/', 'Roma&count=9', 'Roma#', '../etc', 'Ro\nma', '<b>Roma</b>', 'Ro\0ma']) assert.deepEqual([(await ask(x)).status, (await ask(x)).json.code], [400, 'bad_city'], JSON.stringify(x));
    assert.equal((await c.get('/api/meteo.php?city[]=Roma')).status, 400);
    assert.equal((await c.get('/api/meteo.php')).status, 400);
    assert.equal(seen.length, 0);
});

test('meteo: a service that fails, sends junk, redirects or does not answer: 502 soon, nothing kept', async () => {
    forget();
    for (mode of ['down', 'junk', 'redirect']) { const r = await ask('Milano ' + mode); assert.deepEqual([r.status, r.json.code], [502, 'unavailable'], mode); }
    assert.ok(!seen.some((s) => s.url === '/secret'));
    mode = 'slow';
    const t = Date.now(), r = await ask('Torino');
    assert.equal(r.status, 502);
    assert.ok(Date.now() - t < 6000);
    mode = 'ok';
    assert.equal((await ask('Torino')).status, 200);
});

test('meteo: limits per visitor and for everybody, and the switch', async () => {
    forget();
    let last;
    for (let i = 0; i < 21; i++) last = await ask('Roma');
    assert.deepEqual([last.status, last.json.code], [429, 'slow_down']);
    forget();
    site.db("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) INSERT INTO rate_limits (bucket, ts) SELECT 'meteo_all:all', CAST(strftime('%s','now') AS INTEGER) FROM n");
    seen = [];
    assert.equal((await ask('Napoli')).status, 429);
    assert.equal((await ask('Roma')).status, 200, 'a kept one still answers');
    assert.equal(seen.length, 0);
    env('METEO', 'false');
    assert.deepEqual([(await ask('Roma')).status, (await ask('Roma')).json.code], [404, 'off']);
    env('METEO', 'true');
});

/** the scripts of the terminal in a small fake browser; returns what the terminal printed. */
function terminal(lang = 'en', fetchFn) {
    const dict = {}, sound = { on: false, played: [], set(v) { this.on = v; }, play(n) { this.played.push(n); } };
    const ctx = vm.createContext({
        console, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => null, querySelectorAll: () => [] }, fetch: fetchFn, TermSound: sound,
        VBI18N: { add: (l, t) => { dict[l] = Object.assign(dict[l] || {}, t); } },
        VBLang: { lang, t: (k, v) => (dict[lang][k] || dict.en[k] || k).replace(/\{(\w+)\}/g, (m, x) => (v && x in v ? v[x] : m)) },
    });
    ctx.window = ctx;
    for (const f of ['i18n-ui.js', 'commands.js', 'terminal-texts.js', 'terminal-extra.js']) vm.runInContext(fs.readFileSync(path.join(REPO, 'public/js', f), 'utf8'), ctx);
    const run = async (line) => { ctx.printed = []; ctx.line = line; await vm.runInContext('handleCommand(line, (t, col, mode) => printed.push([termPlain(t), col, mode]))', ctx); return ctx.printed; };
    return { ctx, run, sound };
}

test('cowsay: the bubble is as wide as its text, long words are cut, the text stays text', async () => {
    const { ctx, run } = terminal();
    const say = (t, w) => { ctx.a = [t, w]; return vm.runInContext('cowsay(...a)', ctx).split('\n'); };
    assert.deepEqual(say('ciao', 20).slice(0, 3), [' ______', '< ciao >', ' ------']);
    const long = say('uno due tre quattro ' + 'x'.repeat(25), 10);
    const bubble = long.slice(0, long.indexOf('   \\   ^__^'));
    assert.deepEqual(bubble.slice(1, -1).map((l) => l.slice(2, -2).trimEnd()), ['uno due', 'tre', 'quattro', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxx']);
    assert.equal(new Set(bubble.slice(1, -1).map((l) => l.length)).size, 1);
    assert.deepEqual([bubble[1][0], bubble[2][0], bubble.at(-2)[0]], ['/', '|', '\\']);
    const [[text, , how]] = await run('cowsay "<img src=x onerror=alert(1)>"');
    assert.match(text, /<img src=x/);
    assert.equal(how, 'raw');
    assert.match((await run('cowsay'))[0][0], /Usage: cowsay <text>/);
});

test('the meteo command: words for the codes, the attribution, the refusals, in both languages', async () => {
    const answer = (j) => async (u) => { answer.url = u; return { json: async () => j }; };
    const good = (await ask('Roma')).json;
    let t = terminal('it', answer(good));
    let out = (await t.run('meteo San Benedetto')).map((x) => x[0]).join('\n');
    assert.equal(answer.url, 'api/meteo.php?lang=it&city=San%20Benedetto');
    assert.match(out, /Roma, Italia\n {2}Adesso: 12°C \(percepiti 10\), coperto, umidità 71%, vento 12 km\/h/);
    assert.match(out, /gio 24: da 5 a 13°C, pioggia, rischio pioggia 60%/);
    assert.match(out, /Meteo: Open-Meteo\.com \(CC BY 4\.0\)$/);
    t = terminal('en', answer({ success: false, code: 'not_found' }));
    assert.match((await t.run('meteo Atlantis')).at(-1)[0], /No city called "Atlantis"/);
    t = terminal('en', async () => { throw new Error('offline'); });
    assert.match((await t.run('meteo Rome')).at(-1)[0], /does not answer/);
    for (let code = 0; code < 100; code++) { t.ctx.code = code; assert.notEqual(vm.runInContext('weatherWords(code)', t.ctx), 'wx_' + code, String(code)); }
});

test('suoni: off by default, on and off, wrong word', async () => {
    const { run, sound } = terminal('it');
    assert.match((await run('suoni'))[0][0], /spenti/);
    assert.match((await run('suoni on'))[0][0], /accesi/);
    assert.equal(sound.on, true);
    await run('suoni off');
    assert.equal(sound.on, false);
    assert.match((await run('suoni forse'))[0][0], /Uso: suoni \[on\|off\]/);
});

test('help and completion know the three commands; the attribution is on the credits page', async () => {
    const { ctx, run } = terminal();
    for (const cmd of ['meteo', 'cowsay', 'suoni']) {
        assert.ok(vm.runInContext('getAvailableCommands()', ctx).includes(cmd));
        assert.match((await run('help ' + cmd))[1][0], new RegExp('Usage: ' + cmd));
    }
    assert.match((await c.get('/pages/credits.php?lang=it')).text, /Open-Meteo\.com<\/a> \(<a [^>]+>CC BY 4\.0/);
    assert.match((await c.get('/pages/privacy.php?lang=en')).text, /Open-Meteo\.com, only if you type/);
});
