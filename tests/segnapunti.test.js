// tests/segnapunti.test.js — the score keeper (pages/segnapunti.html) and the wheel of names (pages/sorteggio.html)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startSite } = require('./helpers');
const S = require(path.join(__dirname, '../public/js/segnapunti.js')), W = require(path.join(__dirname, '../public/js/sorteggio.js'));
const hand = (game, n, x) => Object.assign(S.newHand(game, n), x);

test('scopa and scopone: the four points, scopas, ties for nobody, napola and re bello', () => {
    assert.equal(S.problem('scopa', S.newHand('scopa', 2)), 'p_missing');
    const h = hand('scopa', 3, { carte: 0, denari: S.NONE, settebello: 2, primiera: 2, scope: [1, 0, 3] });
    assert.equal(S.problem('scopa', h), null);
    assert.deepEqual(S.points('scopa', h, 3), [2, 0, 5]);
    const n = hand('scopone', 2, { carte: 0, denari: 1, settebello: 1, primiera: 0, napola: 1, napolaN: 7, rebello: 0 });
    assert.equal(S.problem('scopone', n), null);
    assert.deepEqual(S.points('scopone', n, 2), [3, 9]);
    assert.equal(S.problem('scopone', { ...n, settebello: 0 }), 'p_napola', 'seven coins in a row hold the settebello');
    assert.equal(S.problem('scopone', { ...n, napolaN: 6, denari: S.NONE }), 'p_napola', 'six coins are most of the coins');
    assert.equal(S.problem('scopone', { ...n, napolaN: 3, settebello: 0, denari: 0 }), null);
});

test('briscola, burraco and uno', () => {
    assert.equal(S.problem('briscola', { pts: [61, 58] }), 'p_120');
    assert.deepEqual(S.points('briscola', { pts: [61, 59] }, 2), [1, 0]);
    assert.deepEqual(S.points('briscola', { pts: [60, 60] }, 2), [0, 0]);
    assert.deepEqual(S.points('briscola', { pts: [30, 50, 40] }, 3), [0, 1, 0]);
    const b = hand('burraco', 2, { puliti: [1, 0], semi: [1, 0], sporchi: [0, 2], chiude: 0, senzaPozzetto: [0, 1], tavolo: [240, 130], mano: [0, 45] });
    assert.deepEqual(S.points('burraco', b, 2), [690, 185]);
    assert.equal(S.problem('burraco', b), null);
    assert.equal(S.problem('burraco', { ...b, mano: [0, 42] }), 'p_five');
    assert.equal(S.problem('uno', S.newHand('uno', 4)), 'p_winner');
    assert.deepEqual(S.points('uno', { win: 2, pts: 73 }, 4), [0, 0, 73, 0]);
});

test('the match ends at the target only when one side is alone in front', () => {
    const m = { game: 'uno', names: ['a', 'b'], target: 200, hands: [{ win: 0, pts: 199 }] };
    assert.equal(S.winner(m), -1);
    m.hands.push({ win: 1, pts: 210 });
    assert.equal(S.winner(m), 1);
    m.hands.push({ win: 0, pts: 11 });
    assert.deepEqual(S.totals(m), [210, 210]);
    assert.equal(S.winner(m), -1, 'level: one more hand');
});

test('wheel: names, a fair draw, even teams, and it stops where it should', () => {
    assert.deepEqual(W.parseNames(' Anna \n\nMarco, Marco;Marco (2)\n'), ['Anna', 'Marco', 'Marco (2)', 'Marco (2) (2)']);
    assert.equal(W.parseNames(Array.from({ length: 150 }, (_, i) => 'n' + i).join('\n')).length, 100);
    const values = [2 ** 32 - 1, 5];   // the first is in the unfair tail of 3: thrown away
    assert.equal(W.fair(3, () => values.shift()), 2);
    const people = Array.from({ length: 10 }, (_, i) => 'p' + i), made = W.teams(people, 3);
    assert.deepEqual(made.map((t) => t.length), [4, 3, 3]);
    assert.deepEqual(made.flat().sort(), people);
    assert.deepEqual(W.shuffle(people).sort(), people);
    for (const n of [1, 2, 3, 7, 28, 100]) for (let i = 0; i < n; i++) for (const off of [-0.4, 0, 0.4]) for (const from of [0, 123.4]) {
        const to = W.landing(i, n, from, off);
        assert.equal(W.sliceAt(to, n), i, `${i} of ${n}`);
        assert.ok(to >= from + 1800 && to < from + 2161);
    }
});

test('both pages are served, work offline, and the lists know them without counting them as games', async () => {
    const site = await startSite();
    try {
        const get = async (u) => (await fetch(site.base + u)).text();
        const [home, friends, map] = [await get('/pages/giochi.php?lang=en'), await get('/pages/giochi.php?g=friends&lang=en'), await get('/sitemap.php')];
        for (const g of ['segnapunti', 'sorteggio']) {
            const html = await get(`/pages/${g}.html`);
            assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/, g);
            assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), g + ': no inline scripts');
            assert.ok(html.includes('js/offline.js') && html.includes('js/back-step.js'), g);
            for (const f of [`/js/${g}.js`, `/css/${g}.css`, `/assets/${g}/icon.svg`]) assert.equal((await fetch(site.base + f)).status, 200, f);
            assert.match(friends, new RegExp(`data-id="${g}" data-kind="table"`));
            assert.ok(home.includes(`${g}.html`) && map.includes(`pages/${g}.html`), g);
        }
        const cells = (friends.match(/class="cell"/g) || []).length;
        assert.ok(home.includes(`We are a group: ${cells - 5} games<`), 'the count is of games only (not the five of the shelf "table")');
    } finally { await site.stop(); }
});
