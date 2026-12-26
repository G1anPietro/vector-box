// tests/domande.test.js — "Awkward questions" and "First date": the format of the cards, the order they come out in, the proposals and their approval, the question of the day
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client, makeAdmin } = require('./helpers');
const { DECKS, START, next, five, fitText } = require('../public/js/domande.js');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

const PUB = path.join(__dirname, '../public'), CARDS = JSON.parse(fs.readFileSync(path.join(PUB, 'assets/domande/carte.json'), 'utf8'));
const LANGS = ['it', 'en', 'es', 'fr', 'de'];

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());
const php = (code, ...args) => JSON.parse(execFileSync('php', ['-r', `require $argv[1]; ${code}`, path.join(PUB, 'api/domande_lib.php'), ...args], { encoding: 'utf8', maxBuffer: 1e8 }));

test('the cards: known decks, ids that never repeat, five languages, sources, stages and dates only where they belong', () => {
    assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length, 'an id twice');
    for (const c of CARDS) {
        assert.match(c.id, /^(?!u)[a-z]+\d+$/, c.id + ': u is for the questions of the people');
        assert.ok(DECKS.includes(c.deck), c.id + ' ' + c.deck);
        assert.deepEqual(Object.keys(c).filter((k) => !['id', 'deck', 'q', 'next', 'info', 'src', 'date', 'stage', 'easy'].includes(k)), [], c.id);
        for (const k of ['q', 'next', 'info']) {
            if (k === 'info' && !c.info) continue;
            assert.deepEqual(Object.keys(c[k] || {}).sort(), [...LANGS].sort(), `${c.id}.${k}`);
            for (const l of LANGS) assert.ok(c[k][l].trim() === c[k][l] && c[k][l] && !/[<>]/.test(c[k][l]), `${c.id}.${k}.${l}`);
        }
        for (const s of c.src || []) { assert.ok(s.t && !/[<>]/.test(s.t), c.id); assert.equal(new URL(s.u).protocol, 'https:', c.id); }
        assert.equal(!!c.src, !!c.info, c.id + ': information and its sources go together');
        if (c.deck === 'appuntamento') assert.ok([1, 2, 3].includes(c.stage), c.id); else assert.ok(!('stage' in c), c.id);
        if (c.deck === 'attualita') assert.match(c.date, /^\d{4}-(0[1-9]|1[0-2])$/, c.id); else assert.ok(!('date' in c), c.id);
        if ('easy' in c) assert.equal(c.easy, true, c.id);
    }
    for (const d of DECKS) assert.ok(CARDS.some((c) => c.deck === d), 'no cards: ' + d);
    assert.ok(CARDS.some((c) => c.easy));
    const ready = five(CARDS);
    assert.equal(ready[0].easy, true); assert.deepEqual(ready.slice(1).map((c) => c.stage), [1, 2, 2, 3], 'an easy one, then deeper');
    assert.equal(new Set(ready).size, 5);
    assert.deepEqual(php('echo json_encode(QUESTION_DECKS);'), DECKS, 'the same decks for the page and the server');
});

test('a card does not come back until they have all been seen; a step back finds the one before, and forward again the same', () => {
    const pool = ['a', 'b', 'c', 'd', 'e'];
    let s = { seen: [], pos: 0 };
    for (let i = 0; i < 5; i++) s = next(s, pool);
    assert.deepEqual([...s.seen].sort(), pool);
    const back = { seen: s.seen, pos: 2 };
    assert.deepEqual(next(back, pool), { seen: s.seen, pos: 3 });
    const again = next(s, pool);
    assert.equal(again.seen.length, 2); assert.equal(again.seen[0], s.seen[4]); assert.notEqual(again.seen[1], s.seen[4], 'never twice in a row');
    assert.equal(next({ seen: ['a', 'x'], pos: 1 }, ['a', 'b']).seen[2], 'b', 'a deck turned on now: its new cards first');
    assert.deepEqual(next({ seen: ['a'], pos: 0 }, ['a']), { seen: ['a'], pos: 0 }, 'one card only');
    assert.ok(!START.includes('coppia') && !START.includes('appuntamento'));
});

test('the picture to share: every question fits its box in every language, and 200 characters too', () => {
    const width = (t, size) => t.length * size * 0.56;   // about as wide as the bold letters of the site
    for (const t of [...CARDS.flatMap((c) => LANGS.map((l) => c.q[l])), 'parole lunghe quanto basta '.repeat(8).slice(0, 200)]) {
        const { size, lines } = fitText(t, { w: 800, h: 800 }, [112, 40], width);
        assert.ok(lines.length * size * 1.2 <= 800 && lines.every((l) => width(l, size) <= 800), t);
        assert.equal(lines.join(' '), t);
    }
    assert.equal(fitText('Sì o no?', { w: 800, h: 800 }, [112, 40], width).size, 112);
});

test('question of the day: the same for the whole day, never for a couple or a first date, never old news, not again for weeks', () => {
    const file = path.join(site.root, 'cards.json');
    const make = (n, x) => Array.from({ length: n }, (_, i) => ({ id: x.deck + i, q: {}, ...x }));
    const ask = (cards, days) => { fs.writeFileSync(file, JSON.stringify(cards)); return php('$c = json_decode(file_get_contents($argv[2]), true); echo json_encode(array_map(fn($d) => questionOfDay($c, $d)["id"] ?? null, json_decode($argv[3])));', file, JSON.stringify(days)); };
    const days = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10));
    const never = [...make(50, { deck: 'coppia' }), ...make(50, { deck: 'appuntamento', stage: 1 })], good = make(300, { deck: 'profonde' });
    const all = ask([...good, ...never], days);
    assert.deepEqual(ask([...good, ...never], days), all);
    assert.ok(all.every((id) => id.startsWith('profonde')));
    all.forEach((id, i) => assert.ok(!all.slice(Math.max(0, i - 14), i).includes(id), `${id} again on day ${i}`));
    assert.ok(new Set(all).size > 100);
    // news: 60 days from the first of its month, and not before
    const news = make(1, { deck: 'attualita', date: '2026-12' });
    assert.deepEqual(ask(news, ['2026-11-30', '2026-12-01', '2027-01-30', '2027-01-31']), [null, 'attualita0', 'attualita0', null]);
    // one card more changes few days
    const more = ask([...good, ...never, { id: 'x1', deck: 'amici', q: {} }], days);
    assert.ok(more.filter((id, i) => id !== all[i]).every((id) => id === 'x1'));
});

test('the home page shows it with the link to that very card, in the language of the reader', async () => {
    const c = await new Client(site).init();
    const [, id, text] = (await c.get('/?lang=de')).text.match(/href="pages\/domande\.html\?c=(\w+)"[\s\S]*?<b translate="no">([^<]*)</);
    assert.equal(text, CARDS.find((x) => x.id === id).q.de.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'));
});

test('a proposal: CSRF, length, language and 5 a day; nobody sees it until an admin says yes, then only in its language', async () => {
    const url = '/api/domande.php', c = await new Client(site).init(), admin = await makeAdmin(site, 'dq_admin');
    const list = async (l) => (await c.get(url + '?l=' + l)).json.cards;
    assert.equal((await c.post(url, { text: 'Una domanda abbastanza lunga?', l: 'it' }, { csrf: false })).status, 403);
    for (const bad of [{ text: 'corta?', l: 'it' }, { text: 'x'.repeat(201), l: 'it' }, { text: ['a'], l: 'it' }, { text: 'Una domanda abbastanza lunga?', l: 'xx' }, { text: 'Una domanda abbastanza lunga?', l: ['it'] }]) assert.equal((await c.post(url, bad)).status, 400, JSON.stringify(bad));
    assert.equal((await c.post(url, { text: '  Meglio   sapere\n o‮ no? ', l: 'it' })).json.success, true);
    assert.equal((await c.post(url, { text: 'Meglio sapere o no?', l: 'it' })).json.success, true);   // the same again
    const [q, twin] = site.db('SELECT * FROM question_ideas ORDER BY id');
    assert.equal(q.text, 'Meglio sapere o no?'); assert.deepEqual([q.status, twin.status, q.lang], ['new', 'no', 'it']);
    assert.deepEqual(await list('it'), []);

    // only an admin sees and approves them
    assert.equal((await c.get(url + '?all=1')).status, 403);
    const ok = { id: q.id, status: 'ok', deck: 'amici', text: 'Meglio sapere, o no?', next: ' E perché? ' };
    assert.equal((await c.post(url, ok)).status, 403); assert.equal((await admin.post(url, ok, { csrf: false })).status, 403);
    assert.deepEqual((await admin.get(url + '?all=1')).json.cards.map((x) => [x.id, x.status]), [[q.id, 'new']]);
    for (const bad of [{ deck: 'boh' }, { status: 'new' }, { text: 'corta' }, { next: 'x'.repeat(201) }]) assert.equal((await admin.post(url, { ...ok, ...bad })).status, 400, JSON.stringify(bad));
    assert.equal((await admin.post(url, { ...ok, id: 999 })).status, 404);
    assert.equal((await admin.post(url, ok)).json.success, true);
    assert.deepEqual(await list('it'), [{ id: 'u' + q.id, deck: 'amici', text: 'Meglio sapere, o no?', next: 'E perché?' }]);
    assert.deepEqual(await list('en'), []); assert.equal((await c.get(url + '?l[]=it')).status, 200);
    assert.equal((await admin.post(url, { ...ok, status: 'no' })).json.success, true); assert.deepEqual(await list('it'), []);
    assert.match((await admin.get('/pages/idee.php?lang=it')).text, /id="id-questions"/);

    // one notification for all the new ones, an hour after the first; the refused ones go away with time, the approved ones stay
    for (const t of ['La prima domanda nuova?', 'La seconda domanda nuova?', 'La terza domanda nuova?']) assert.equal((await c.post(url, { text: t, l: 'it' })).status, 200);
    assert.equal((await c.post(url, { text: 'Una di troppo per oggi?', l: 'it' })).status, 429);
    const worker = () => execFileSync('php', [path.join(site.root, 'bin/appunti-ai.php'), '--bells-only']);
    const told = () => site.db("SELECT title, url FROM notifications WHERE kind = 'idea' AND user_id = (SELECT id FROM accounts WHERE username = 'dq_admin')");
    worker(); assert.equal(told().length, 0);
    site.db('UPDATE question_ideas SET created_at = created_at - 3700'); worker(); worker();
    assert.equal(told().length, 1); assert.match(told()[0].title, /^3 /); assert.equal(told()[0].url, '/pages/idee.php#domande');
    await admin.post(url, ok);
    site.db('UPDATE question_ideas SET created_at = 0');
    execFileSync('php', ['-r', 'require $argv[1] . "/public/api/database.php"; require_once $argv[1] . "/public/api/retention.php"; runRetention(getDbConnection());', site.root]);
    assert.deepEqual(site.db('SELECT id FROM question_ideas').map((x) => x.id), [q.id]);
});

test('the pages, their files, the list of the games and the sitemap', async () => {
    const c = await new Client(site).init();
    for (const g of ['domande', 'appuntamento']) {
        const page = await c.get(`/pages/${g}.html`);
        assert.equal(page.status, 200);
        for (const [, f] of page.text.matchAll(/(?:src|href)="(\.\.\/[^"]+)"/g)) assert.equal((await c.get('/pages/' + f)).status, 200, f);
        assert.match(page.text, /js\/offline\.js/); assert.match(page.text, /js\/tema\.js/);
        assert.match((await c.get('/pages/giochi.php?g=friends&lang=it')).text, new RegExp(`href="${g}\\.html"`));
        assert.match((await c.get('/sitemap.php')).text, new RegExp(`/pages/${g}\\.html<`));
        assert.match((await c.get(`/pages/pagina-it.php?p=${g}`)).text, /<html lang="it"/);
    }
    assert.match((await c.get('/pages/domande.html')).text, /href="appuntamento\.html"/); assert.match((await c.get('/pages/appuntamento.html')).text, /href="domande\.html"/);
    assert.match(fs.readFileSync(path.join(PUB, 'js/domande.js'), 'utf8'), /carte\.json', \{ cache: 'no-cache' \}/, 'a new deck reaches who has the old one');
});

test('on a phone: a card at once, every question with Next in sight, back after a wrong swipe, the information, the help', { skip: !chromium && 'Playwright missing' }, async () => {
    const browser = await chromium.launch();
    try {
        const p = await (await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true, locale: 'it-IT', serviceWorkers: 'block' })).newPage();
        const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
        const q = () => p.textContent('#q-text'), ready = () => p.waitForFunction(() => document.getElementById('q-text').textContent);
        const seen = () => p.evaluate(() => { const b = document.getElementById('q-go').getBoundingClientRect(), k = document.getElementById('q-card'); return b.bottom <= innerHeight && k.scrollHeight <= k.clientHeight && document.documentElement.scrollWidth <= 390; });
        await p.goto(site.base + '/pages/domande.html'); await ready();
        const first = await q();
        await p.click('#q-go'); const second = await q(); assert.notEqual(second, first);
        await p.keyboard.press('ArrowLeft'); assert.equal(await q(), first);
        await p.click('#q-go'); assert.equal(await q(), second);
        // the longest questions of the file, in every language
        for (const l of LANGS) {
            const long = [...CARDS].sort((a, b) => (b.q[l] + b.next[l]).length - (a.q[l] + a.next[l]).length)[0];
            for (const page of ['domande', ...(long.deck === 'appuntamento' ? ['appuntamento'] : [])]) { await p.goto(`${site.base}/pages/${page}.html?c=${long.id}&lang=${l}`); await ready(); await p.evaluate(() => document.fonts.ready); assert.ok(await seen(), `${page} ${l} ${long.id}`); }
        }
        const info = CARDS.find((c) => c.info);
        await p.goto(`${site.base}/pages/domande.html?c=${info.id}&lang=it`); await ready();
        assert.equal(await p.isVisible('#q-info'), false);
        await p.click('#q-about'); assert.equal(await p.textContent('#q-info p'), info.info.it); assert.equal(await p.getAttribute('#q-about', 'aria-expanded'), 'true');
        assert.equal(await p.getAttribute('#q-info a', 'href'), info.src[0].u);
        await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#q-info'), false);
        await p.goto(site.base + '/pages/appuntamento.html'); await ready(); assert.ok(await seen());
        assert.equal(await p.locator('#q-five li').count(), 5);
        await p.click('#q-stages button >> nth=2'); assert.equal(await p.textContent('#q-deck'), 'Più a fondo');
        await p.click('#q-help'); const easy = await q(); assert.ok(CARDS.some((c) => c.easy && c.q.it === easy), easy);
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
});
