// tests/giochi-percorso.test.js — the way through the games: start page, the two shelves, one phone, room code, invitation, texts
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const { startSite, Client } = require('./helpers');
const pub = path.join(__dirname, '..', 'public');

test('games: start page and shelves', async (t) => {
    const site = await startSite();
    t.after(() => site.stop());
    const get = async (q) => (await fetch(`${site.base}/pages/giochi.php${q}`)).text();
    const cells = (html) => [...html.matchAll(/class="cell" data-id="(\w+)".*? data-one="(\d)"/g)].map((m) => [m[1], m[2]]);
    const [home, friends, solo] = [await get('?lang=en'), await get('?g=friends&lang=en'), await get('?g=solo&lang=en')];

    const rows = (html) => [...html.matchAll(/<li data-id="(\w+)"/g)].map((m) => m[1]);
    const listed = rows(home.split('id="az"')[1]), top = rows(home.split('id="top"')[1].split('</ul>')[0]);
    assert.equal(new Set(top).size, 6, 'six games at the top'); assert.ok(top.every((x) => listed.includes(x)));
    const shelved = [...cells(friends), ...cells(solo)].map((c) => c[0]);
    assert.deepEqual([...listed].sort(), [...shelved].sort(), 'the A-Z list has every game of the two shelves, once');
    assert.ok(home.includes('href="?g=friends"') && home.includes('href="?g=solo"') && home.includes('id="code"'), 'three ways in');

    for (const [name, html] of [['start page', home], ['shelf', friends]]) for (const w of ['impostore', 'impostor ']) assert.match(html, new RegExp(`data-id="bugiardo"[^>]* data-name="[^"]*${w}`), `${name}: "${w}" finds the game`);

    const one = Object.fromEntries(cells(friends));
    assert.equal(one.spia, '1'); assert.equal(one.nonhomai, '1');
    assert.equal(one.cucu, '0', 'secret cards: a phone each'); assert.equal(one.quizlive, '0');
    assert.match(friends, /data-id="poker"[^>]* data-min="1" data-max="4"/, '"up to 4" starts from one player');
    assert.match(friends, /href="\?g=friends&amp;lang=it"/, 'the language link stays on the shelf');
    assert.ok((await get('?g=nope')).includes('class="ways"'), 'an unknown shelf is the start page');

    // what the "I have a code" form does: the answer says which game page to open, and that page exists
    const c = await new Client(site).init();
    const made = (await c.post('/api/spia.php', { action: 'create', game: 'undercover', players: [] })).json;
    const joined = (await c.post('/api/spia.php', { action: 'join', code: made.code.toLowerCase() })).json;
    assert.equal(joined.game, 'undercover');
    assert.ok(joined.token && fs.existsSync(path.join(pub, 'pages', joined.game + '.html')));
    assert.equal((await c.post('/api/spia.php', { action: 'join', code: 'QQQQ' })).json.error, 'room_not_found');
});

test('games and tools: the search does not care about accents, apostrophes, full stops and the space before a number', () => {
    const w = {};
    vm.runInNewContext(fs.readFileSync(path.join(pub, 'js/scrivania.js'), 'utf8'), { window: w, document: { documentElement: { lang: 'it' }, querySelector: () => null, querySelectorAll: () => [] } });
    for (const [text, typed] of [['Cucù', 'cucu'], ['Cucu', 'cucù'], ['Chi è la spia? Who’s the spy?', 'chi e la spia'], ['Who’s the spy?', "who's the spy"], ['Who\'s the spy?', 'who’s  spy '],
        ['Non ho mai…', 'non ho mai...'], ['Forza 4', 'forza4'], ['Forza 4', 'forza 4'], ['Base64', 'base 64'], ['Tris', ''], ['Tris', ' … ']]) assert.ok(w.vbFind(text, typed), text + ' <- ' + typed);
    assert.ok(!w.vbFind('Forza 4', 'forza 5') && !w.vbFind('Chi è la spia?', 'spia rossa'));
});

test('games: every party page goes back to the group games', () => {
    for (const f of ['js/spia/app.js', 'js/nonhomai/app.js', 'pages/poker.php']) {
        const s = fs.readFileSync(path.join(pub, f), 'utf8');
        assert.ok(s.includes('giochi.php?g=friends'), f);
        assert.ok(!/href: 'giochi\.php'/.test(s), f);
    }
});
