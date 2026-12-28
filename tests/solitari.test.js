// tests/solitari.test.js — Spider and FreeCell (js/carte.js, js/spider.js, js/freecell.js): the rules without a browser, then the pages
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startSite } = require('./helpers');
const load = (n) => require(path.join(__dirname, '..', 'public', 'js', n));
const C = load('carte.js'), Sp = load('spider.js'), Fc = load('freecell.js');

/** A FreeCell hint gives up after two seconds: here the clock stands still, or on a busy computer it would give up in games it can win. */
const hint = (R, g) => { const { now } = Date; Date.now = () => 0; try { return R.hint(g); } finally { Date.now = now; } };

/** 'Ks 9h' -> cards face up; '-Ks' is face down. */
const cards = (t) => t.split(' ').filter(Boolean).map((x) => { const up = x[0] !== '-', v = up ? x : x.slice(1); return { s: v.slice(-1), r: C.RANK.indexOf(v.slice(0, -1)), up }; });
const names = (pile) => pile.map((c) => (c.up ? '' : '-') + C.RANK[c.r] + c.s).join(' ');
/** A table with only the piles written here. */
function table(R, piles) {
    const g = { p: {} };
    R.rows.flat().filter(Boolean).forEach((id) => { g.p[id] = cards(piles[id] || ''); });
    return g;
}
const run = (s) => C.RANK.slice(1).map((r) => r + s).join(' ');           // A to K
const down = (s) => C.RANK.slice(1).reverse().map((r) => r + s).join(' ');  // K to A
const all = (g) => Object.values(g.p).flat().map((c) => c.s + c.r).sort().join();
const rng = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

test('spider: the deal, by number and by suits', () => {
    for (const suits of [1, 2, 4]) {
        const g = Sp.deal({ n: 5, suits });
        assert.deepEqual(Sp.rows[1].map((id) => g.p[id].length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
        assert.ok(Sp.rows[1].every((id) => g.p[id].filter((c) => c.up).length === 1 && g.p[id].at(-1).up));
        assert.equal(g.p.s.length, 50);
        const count = {};
        for (const c of Object.values(g.p).flat()) count[c.s + c.r] = (count[c.s + c.r] || 0) + 1;
        assert.equal(Object.keys(count).length, 13 * suits);
        assert.ok(Object.values(count).every((n) => n === 8 / suits));
        assert.deepEqual(Sp.deal({ n: 5, suits }), g, 'the same number, the same game');
        assert.notEqual(all(Sp.deal({ n: 6, suits })) + names(Sp.deal({ n: 6, suits }).p.t0), all(g) + names(g.p.t0));
    }
});

test('spider: only a run of one suit moves together, on any card one higher; an uncovered card turns', () => {
    const g = table(Sp, { t0: '-2h 9h 8h 7h', t1: '10s', t2: '9s 8h', t3: '9d', t4: '-3c 5s' });
    assert.equal(Sp.grab(g, 't0', 1).length, 3);
    assert.equal(Sp.grab(g, 't0', 0).length, 0, 'a covered card does not move');
    assert.equal(Sp.grab(g, 't2', 0).length, 0, 'two suits do not move together');
    assert.ok(!Sp.play(g, ['t0', 2, 't1']), 'an 8 does not go on a 10');
    assert.ok(Sp.play(g, ['t0', 2, 't3']), 'an 8 of hearts goes on a 9 of diamonds');
    assert.equal(names(g.p.t3), '9d 8h 7h');
    assert.ok(Sp.play(g, ['t0', 1, 't1']));
    assert.equal(names(g.p.t0), '2h');
    assert.ok(Sp.play(g, ['t4', 1, 't5']), 'any card goes in an empty column');
    assert.equal(names(g.p.t4), '3c');
    for (const m of [['t9', 0, 't1'], ['t1', 0, 't1'], ['s', 0, 't1'], ['f0', 0, 't1'], ['t1', -1, 't0'], ['x', 0, 't0'], ['t1', 0, 'f0'], []]) assert.ok(!Sp.play(g, m), JSON.stringify(m));
});

test('spider: the stock deals one card on every column, never with an empty column', () => {
    const g = Sp.deal({ n: 3, suits: 2 }), before = all(g);
    const gap = C.copy(g);
    gap.p.t1.push(...gap.p.t0.splice(0));
    assert.ok(!Sp.play(gap, ['s']), 'a column is empty');
    for (let i = 0; i < 5; i++) assert.ok(Sp.play(g, ['s']));
    assert.equal(g.p.s.length, 0);
    assert.ok(!Sp.play(g, ['s']), 'five deals and no more');
    assert.equal(all(g), before);
});

test('spider: a run from king to ace leaves the table, and the last one wins (game built by hand)', () => {
    const f = {};
    for (let i = 0; i < 6; i++) f['f' + i] = run('s');
    const g = table(Sp, { ...f, t0: '-4h ' + down('h').replace(' Ah', ''), t1: 'Ah', t2: down('s').replace(' 3s 2s As', ''), t3: '3s 2s As' });
    assert.ok(Sp.play(g, ['t1', 0, 't0']));
    assert.equal(names(g.p.t0), '4h', 'the run is out and the card under it turned over');
    assert.equal(names(g.p.f6), run('h'));
    assert.ok(!Sp.won(g));
    assert.deepEqual(Sp.hint(g), ['t3', 0, 't2']);
    assert.ok(Sp.play(g, Sp.hint(g)));
    assert.ok(Sp.won(g));
    const other = table(Sp, { t0: down('h').replace(' Ah', ''), t1: 'As' });
    assert.ok(Sp.play(other, ['t1', 0, 't0']));
    assert.equal(other.p.t0.length, 13, 'an ace of another suit does not close it');
});

test('freecell: the numbers give the same games as the classic Windows version', () => {
    const g = Fc.deal({ n: 1 });
    assert.deepEqual(Fc.rows[1].map((id) => names(g.p[id])), ['Jd Kd 2s 4c 3s 6d 6s', '2d Kc Ks 5c 10d 8s 9c', '9h 9s 9d 10s 4s 8d 2h', 'Jc 5s Qd Qh 10h Qs 6h', '5d Ad Js 4h 8h 6c', '7h Qc As Ac 2c 3d', '7c Kh Ah 4d Jh 8c', '5h 3h 3c 7s 7d 10c']);
    assert.equal(new Set(Object.values(Fc.deal({ n: 987654 }).p).flat().map((c) => c.s + c.r)).size, 52);
});

test('freecell: how many cards move together, also when they go to an empty column', () => {
    const base = { t0: 'Kh', t1: 'Kd', t2: '9h 8s 7h 6s 5h 4s', t3: '10s', t4: '2h', t5: '2d', t6: '3h', t7: '3d' };
    const g = table(Fc, base);
    assert.equal(Fc.limit(g), 5);
    assert.ok(!Fc.fits(g, 't2', 0, 't3'), 'six cards with four free cells: one too many');
    g.p.t7 = [];                                    // one empty column: ten, but five if they go into it
    assert.equal(Fc.limit(g), 10);
    assert.equal(Fc.limit(g, 't7'), 5);
    assert.ok(Fc.fits(g, 't2', 0, 't3'));
    assert.ok(!Fc.fits(g, 't2', 0, 't7'), 'six into the only empty column: no');
    assert.ok(Fc.fits(g, 't2', 1, 't7'), 'five: yes');
    g.p.t6 = [];                                    // two empty columns: twenty, ten into one of them
    assert.equal(Fc.limit(g), 20);
    assert.ok(Fc.fits(g, 't2', 0, 't7'));
    for (let i = 0; i < 4; i++) g.p['c' + i] = cards('Jc');
    g.p.t6 = cards('3h');
    assert.equal(Fc.limit(g, 't7'), 1);
    assert.equal(Fc.limit(g), 2);
});

test('freecell: cells take one card, foundations go up by suit and give nothing back, columns alternate colours', () => {
    const g = table(Fc, { t0: '2h Ah', t1: '7s 3h', t2: '8s', t3: '8d' });
    assert.ok(!Fc.play(g, ['t0', 1, 'f1']), 'hearts do not go on the diamonds');
    assert.ok(Fc.play(g, ['t0', 1, 'f0']) && Fc.play(g, ['t0', 0, 'f0']) && Fc.play(g, ['t1', 1, 'f0']));
    assert.equal(Fc.grab(g, 'f0', 2).length, 0);
    assert.ok(!Fc.play(g, ['t1', 0, 't2']), 'black on black');
    assert.ok(Fc.play(g, ['t1', 0, 't3']));
    assert.ok(!Fc.play(g, ['t3', 0, 'c0']), 'two cards in one cell');
    assert.ok(Fc.play(g, ['t3', 1, 'c0']));
    assert.ok(!Fc.play(g, ['t2', 0, 'c0']), 'the cell is busy');
    for (const m of [['c1', 0, 't0'], ['x', 0, 't0'], ['t2', 0, 'x'], ['t2', 5, 't0'], []]) assert.ok(!Fc.play(g, m), JSON.stringify(m));
});

test('freecell: a game built by hand is won, and Finish knows when the rest goes by itself', () => {
    const upTo = (s, n) => C.RANK.slice(1, n + 1).map((r) => r + s).join(' ');
    const g = table(Fc, { f0: upTo('h', 11), f1: upTo('d', 11), f2: upTo('c', 12), f3: upTo('s', 12), t0: 'Qh Ks', t1: 'Qd Kc', c0: 'Kh', c1: 'Kd' });
    const s = C.copy(g);
    for (const m of [['t0', 1, 'f3'], ['t0', 0, 'f0'], ['c0', 0, 'f0'], ['t1', 1, 'f2'], ['t1', 0, 'f1'], ['c1', 0, 'f1']]) { assert.ok(!Fc.won(s)); assert.ok(Fc.play(s, m), JSON.stringify(m)); }
    assert.ok(Fc.won(s));
    let n = 0;
    for (let m = Fc.finish(g); m; m = Fc.finish(g)) { assert.ok(Fc.play(g, m)); n++; }
    assert.equal(n, 6);
    assert.ok(Fc.won(g));
    assert.equal(Fc.finish(Fc.deal({ n: 1 })), null);
});

test('random games never lose or double a card, and undo (the moves played again) gives the same table', () => {
    for (const [R, o] of [[Sp, { suits: 1 }], [Sp, { suits: 2 }], [Sp, { suits: 4 }], [Fc, {}]]) {
        for (let n = 1; n <= 15; n++) {
            const rand = rng(n * 7919), g = R.deal({ ...o, n }), start = all(g), log = [], seen = [];
            for (let k = 0; k < 150; k++) {
                const list = C.moves(R, g);
                if (!list.length) break;
                seen.push(JSON.stringify(g));
                const m = list[Math.floor(rand() * list.length)], before = R.progress(g);
                assert.ok(R.play(g, m), JSON.stringify(m));
                log.push(m);
                assert.ok(R.progress(g) >= before, 'progress never goes back');
                assert.equal(all(g), start);
            }
            const again = R.deal({ ...o, n });
            log.slice(0, -1).forEach((m) => assert.ok(R.play(again, m)));
            assert.equal(JSON.stringify(again), seen.at(-1));
        }
    }
});

test('the hints are legal, never go round in circles, and win real games', () => {
    const follow = (R, o) => { const g = R.deal(o); for (let k = 0; k < 500 && !R.won(g); k++) { const m = hint(R, g); if (!m) return 'stopped'; assert.ok(R.play(g, m), JSON.stringify(m)); } return R.won(g) ? 'won' : 'circle'; };
    for (let n = 2; n <= 6; n++) assert.equal(follow(Fc, { n }), 'won', 'freecell ' + n);
    const ends = Array.from({ length: 6 }, (_, i) => follow(Sp, { n: i + 1, suits: 1 }));
    assert.ok(ends.includes('won') && !ends.includes('circle'), ends.join());
});

test('a stuck game is recognised, an open one is not', () => {
    const lost = table(Fc, { c0: 'Kh', c1: 'Kd', c2: 'Ks', c3: 'Kc', t0: 'As 5h', t1: 'Ah 5d', t2: 'Ad 7h', t3: 'Ac 7d', t4: '9h', t5: '9d', t6: 'Jh', t7: 'Jd' });
    assert.equal(C.ahead(Fc, lost, 800), null);
    assert.equal(Fc.hint(lost), null);
    lost.p.c3 = [];
    assert.notEqual(C.ahead(Fc, lost, 800), null);
    const maze = table(Sp, { t0: '-3h 8s', t1: '-3h 9h', t2: '-3h 9d', t3: '-3h 2s', t4: '-3h 2s', t5: '-3h 2s', t6: '-3h 2s', t7: '-3h 2s', t8: '-3h 2s', t9: '-3h 2s' });
    assert.notEqual(C.ahead(Sp, maze, 800), null, 'the 8 moves and turns a card');
    maze.p.t0 = cards('-3h 9s 8s'); maze.p.t1 = cards('-3h 9h');
    maze.p.s = [];
    assert.equal(C.ahead(Sp, maze, 800), null, 'the 8 only goes back and forth between the nines');
});

test('the pages are served, have no inline script, and the lists know them', async () => {
    const site = await startSite();
    try {
        const games = await (await fetch(`${site.base}/pages/giochi.php?g=solo`)).text(), map = await (await fetch(`${site.base}/sitemap.php`)).text();
        for (const [g, kind, files] of [['spider', 'cards', ['/js/spider.js', '/js/carte.js', '/css/carte.css']], ['freecell', 'cards', ['/js/freecell.js']], ['sokoban', 'puzzle', ['/js/sokoban.js', '/js/sokoban-livelli.js', '/css/sokoban.css']]]) {
            const html = await (await fetch(`${site.base}/pages/${g}.html`)).text();
            assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/, g);
            assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), g + ': no inline scripts');
            for (const f of [...files, `/assets/${g}/icon.svg`]) assert.equal((await fetch(site.base + f)).status, 200, f);
            assert.ok(games.includes(`data-id="${g}" data-kind="${kind}"`), g + ' in the game list');
            assert.ok(map.includes(`pages/${g}.html`), g + ' in the sitemap');
            assert.match(await (await fetch(`${site.base}/pages/pagina-it.php?p=${g}`)).text(), /<html lang="it"/, g);
        }
    } finally { await site.stop(); }
});

const noBrowser = !(() => { try { return require('playwright'); } catch (e) { return null; } })() && 'Playwright missing';
test('in the browser: tap, drag, keyboard, undo, a reload, a win; Solitaire keeps its saved game', { skip: noBrowser }, async () => {
    const site = await startSite(), b = await require('playwright').chromium.launch();
    try {
        const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, locale: 'en-US' }), p = await ctx.newPage(), errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const put = async (key, value, page) => { await p.goto(`${site.base}/robots.txt`); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(value)]); await p.goto(`${site.base}/pages/${page}.html`); };
        const moves = () => p.textContent('#ct-moves'), pile = (id) => p.locator(`.card-sol[data-p="${id}"]`).evaluateAll((l) => l.map((n) => n.querySelector('.tl') ? n.querySelector('.tl').textContent : '-').join(' '));
        // game 1: the 3 of diamonds to a cell with a tap, then the 2 of clubs... undo brings them back
        await put('vb_freecell', { o: { n: 1 }, log: [], ms: 0 }, 'freecell');
        assert.equal(await pile('t5'), '7♥ Q♣ A♠ A♣ 2♣ 3♦');
        await p.locator('.card-sol[data-p="t5"][data-i="5"]').tap();
        assert.equal(await pile('c0'), '3♦');
        await p.locator('.card-sol[data-p="t5"][data-i="4"]').tap();
        await p.locator('.card-sol[data-p="t5"][data-i="3"]').tap();
        assert.equal(await pile('f2'), 'A♣', 'the ace goes up');
        assert.equal(await moves(), '3');
        await p.reload();
        assert.equal(await moves(), '3', 'saved');
        assert.equal(await pile('t5'), '7♥ Q♣ A♠');
        for (let i = 0; i < 3; i++) await p.click('[data-act="undo"]');
        assert.equal(await pile('t5'), '7♥ Q♣ A♠ A♣ 2♣ 3♦');
        assert.ok(await p.locator('[data-act="undo"]').isDisabled());
        await p.click('[data-act="redo"]');
        assert.equal(await pile('c0'), '3♦');
        // a whole game by its hints, almost: then Finish
        const log = []; const g = Fc.deal({ n: 2 });
        while (!Fc.finish(g)) { const m = hint(Fc, g); Fc.play(g, m); log.push(m); }
        await put('vb_freecell', { o: { n: 2 }, log, ms: 65000 }, 'freecell');
        await p.click('[data-act="finish"]');
        await p.waitForSelector('#ct-dlg[open]', { timeout: 15000 });
        assert.equal(await p.textContent('#ct-title'), 'You won!');
        await p.fill('#fc-n', '617'); await p.click('button[value="number"]');
        await p.locator('#ct-msg', { hasText: '617' }).waitFor();   // the dialog says it is closed a moment later
        // spider: drag, keyboard, the stock; ten columns fit and can be touched
        await put('vb_spider', { o: { n: 7, suits: 1 }, log: [['t0', 5, 'nope']], ms: 0 }, 'spider');
        assert.equal(await moves(), '0', 'a broken list of moves is dropped');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok((await p.locator('.card-sol[data-p="t9"]').last().boundingBox()).width >= 33);
        const first = Sp.deal({ n: 7, suits: 1 }), m = C.moves(Sp, first).find((x) => x[2]);
        const from = await p.locator(`.card-sol[data-p="${m[0]}"]`).last().boundingBox(), to = await p.locator(`.card-sol[data-p="${m[2]}"]`).last().boundingBox();
        await p.mouse.move(from.x + 15, from.y + 15); await p.mouse.down(); await p.mouse.move(to.x + 15, to.y + 25, { steps: 5 }); await p.mouse.up();
        assert.equal(await moves(), '1', 'dragged');
        await p.locator(`.card-sol[data-p="${m[2]}"]`).last().focus();
        assert.equal(await p.evaluate(() => document.activeElement.dataset.p), m[2]);
        await p.keyboard.press('Enter');
        assert.ok(await p.locator('.card-sol.picked').count());
        await p.keyboard.press('Escape');
        await p.keyboard.press('ArrowLeft');
        assert.notEqual(await p.evaluate(() => document.activeElement.dataset.p), m[2]);
        await p.keyboard.press('d');
        assert.equal(await moves(), '2');
        await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z');
        assert.equal(await moves(), '0');
        await p.click('[data-act="new"]'); await p.click('button[value="4"]');
        await p.waitForFunction(() => JSON.parse(localStorage.getItem('vb_spider')).o.suits === 4);
        // Solitaire: a game saved before the cards moved to js/carte.js opens as it was
        const c = (t) => cards(t);
        await put('sol_game', { stock: c('-5h'), waste: c('9d'), found: { h: c('Ah'), d: [], c: [], s: [] }, tab: [c('Ks'), c('-3c 2h'), [], [], [], [], []], draw: 1, moves: 12, score: 40, elapsed: 61000, startedAt: null, won: false, deal: null }, 'solitario');
        assert.equal(await p.textContent('#sol-moves'), '12');
        assert.equal(await p.locator('.card-sol.up').count(), 4);
        await p.locator('.card-sol.up[data-col="1"]').tap();
        assert.equal(await p.textContent('#sol-moves'), '13');
        assert.equal(await p.textContent('#sol-score'), '55', 'to the foundation (+10), a card turned over (+5)');
        await p.reload();
        assert.equal(await p.textContent('#sol-moves'), '13');
        // the options keep the window open and are remembered; at the end of a game the button that finishes it takes the place of the hint
        await p.click('[data-act="more"]'); await p.click('.options [data-v="3"]'); await p.click('.options [data-v="wood"]');
        assert.ok(await p.isVisible('.options'));
        assert.deepEqual(await p.evaluate(() => { const o = JSON.parse(localStorage.sol_settings); return [o.draw, o.theme, document.documentElement.dataset.theme]; }), [3, 'wood', 'wood']);
        await p.click('.options .primary');
        const upTo = (s) => Array.from({ length: 12 }, (_, i) => ({ s, r: i + 1, up: true }));
        await put('sol_game', { stock: [], waste: [], found: { h: upTo('h'), d: upTo('d'), c: upTo('c'), s: upTo('s') }, tab: [c('Kh'), c('Kd'), c('Kc'), c('Ks'), [], [], []], draw: 1, moves: 90, score: 500, elapsed: 61000, startedAt: null, won: false, deal: null }, 'solitario');
        assert.ok(!(await p.isVisible('[data-act="hint"]')));
        await p.click('[data-act="auto"]');
        await p.waitForSelector('.overlay .primary');
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.sol_game).won), true);
        assert.deepEqual(errors, []);
    } finally { await b.close(); await site.stop(); }
});
