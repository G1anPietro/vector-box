// tests/blackjack.test.js — Blackjack rules (public/js/blackjack.js, no DOM): totals with soft aces, blackjack 3:2, the dealer's peek, bust, the dealer
// standing on every 17, double, split (aces get one card, no blackjack after a split), the shoe, and a random-play fuzz of the payouts
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../public/js/blackjack.js');

const RANKS = { A: 1, J: 11, Q: 12, K: 13 };
const card = (x) => ({ r: RANKS[x[0]] || Number(x.slice(0, -1) || x), s: 'h' });
const c = (x) => ({ r: RANKS[x] || Number(x), s: 'h' });
/** A shoe that deals the given ranks in order (the engine pops from the end). Order: player, dealer, player, dealer, then draws. */
const shoeOf = (...ranks) => ranks.map(c).reverse();

test('values: aces are 11 until that would bust; soft is reported', () => {
    assert.deepEqual(B.value([c('A'), c('K')]), { total: 21, soft: true });
    assert.deepEqual(B.value([c('A'), c('A'), c(9)]), { total: 21, soft: true });
    assert.deepEqual(B.value([c('A'), c(5), c('K')]), { total: 16, soft: false });
    assert.deepEqual(B.value([c(10), c(6), c(7)]), { total: 23, soft: false });
    assert.equal(B.value([c('J'), c('Q')]).total, 20);
});

test('blackjack pays 3 to 2; two blackjacks push; a dealer blackjack ends the round at once', () => {
    let r = B.start(shoeOf('A', 9, 'K', 7), 10);
    assert.equal(r.phase, 'done'); assert.deepEqual(r.results, [{ res: 'blackjack', payout: 25, bet: 10 }]);
    r = B.start(shoeOf('A', 'A', 'K', 'K'), 10);
    assert.equal(r.results[0].res, 'push'); assert.equal(r.results[0].payout, 10);
    r = B.start(shoeOf(10, 'A', 9, 'K'), 10);
    assert.deepEqual([r.phase, r.hidden, r.results[0].res, r.results[0].payout], ['done', false, 'lose', 0], 'the player never plays a lost hand');
});

test('bust: the dealer does not draw when every hand is over 21; stand: the dealer draws to 17 and stands on soft 17', () => {
    let r = B.start(shoeOf(10, 10, 6, 7, 10), 10);
    B.hit(r);
    assert.equal(r.phase, 'done'); assert.equal(r.results[0].res, 'bust'); assert.equal(r.dealer.length, 2, 'the dealer keeps two cards');
    r = B.start(shoeOf(10, 5, 9, 6, 6), 10);   // player 19, dealer 11 then draws a 6 = 17
    B.stand(r);
    assert.equal(B.value(r.dealer).total, 17); assert.deepEqual([r.results[0].res, r.results[0].payout], ['win', 20]);
    r = B.start(shoeOf(10, 'A', 8, 6, 9), 10);   // player 18, dealer soft 17 stands
    B.stand(r);
    assert.deepEqual([r.dealer.length, r.results[0].res], [2, 'win']);
    r = B.start(shoeOf(10, 10, 8, 8), 10);
    B.stand(r);
    assert.deepEqual([r.results[0].res, r.results[0].payout], ['push', 10]);
    r = B.start(shoeOf(10, 10, 7, 8), 10);
    B.stand(r);
    assert.deepEqual([r.results[0].res, r.results[0].payout], ['lose', 0]);
});

test('double: needs two cards and the funds, takes exactly one card, doubles the bet', () => {
    let r = B.start(shoeOf(5, 10, 6, 8, 10), 10);
    assert.equal(B.canDouble(r, 9), false, 'not enough chips');
    assert.equal(B.canDouble(r, 10), true);
    assert.equal(B.double(r, 10), true);
    assert.deepEqual([r.hands[0].bet, r.hands[0].cards.length, r.phase, r.results[0].res, r.results[0].payout], [20, 3, 'done', 'win', 40]);
    r = B.start(shoeOf(2, 10, 3, 8, 2, 9), 10);
    B.hit(r);
    assert.equal(B.canDouble(r, 100), false, 'not after a hit');
});

test('split: once, with the funds, equal values; aces get one card each and a 21 after a split is not a blackjack', () => {
    let r = B.start(shoeOf(8, 10, 8, 7, 3, 2), 10);
    assert.equal(B.canSplit(r, 5), false);
    assert.equal(B.split(r, 10), true);
    assert.equal(r.hands.length, 2); assert.equal(B.canSplit(r, 100), false, 'only once');
    assert.deepEqual(r.hands.map((h) => B.value(h.cards).total), [11, 10]);
    B.stand(r); B.stand(r);
    assert.equal(r.phase, 'done'); assert.deepEqual(r.results.map((x) => x.res), ['lose', 'lose']);
    r = B.start(shoeOf('A', 10, 'A', 7, 'K', 9), 10);
    B.split(r, 10);
    assert.equal(r.phase, 'done', 'split aces are done at once');
    assert.deepEqual(r.results.map((x) => [x.res, x.payout]), [['win', 20], ['win', 20]], 'A+K after a split pays 1 to 1');
    assert.equal(B.isBlackjack(r.hands[0]), false);
    r = B.start(shoeOf('K', 10, 10, 7), 10);   // different cards of the same worth may split
    assert.equal(B.canSplit(r, 10), true);
});

test('the shoe: six decks, 24 of every rank, shuffled by the rng given; a different seed gives a different order', () => {
    const seeded = (n) => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
    const a = B.newShoe(seeded(1)), b = B.newShoe(seeded(2));
    assert.equal(a.length, 312);
    for (let rk = 1; rk <= 13; rk++) assert.equal(a.filter((x) => x.r === rk).length, 24);
    assert.notDeepEqual(a.slice(0, 20), b.slice(0, 20));
    assert.deepEqual(B.newShoe(seeded(1)).slice(0, 20), a.slice(0, 20), 'same seed, same shoe');
    assert.equal(B.newShoe().length, 312, 'the default random source works in Node');
});

test('random play: payouts stay in the allowed set and the round always ends', () => {
    let shoe = B.newShoe();
    for (let i = 0; i < 3000; i++) {
        if (shoe.length < 60) shoe = B.newShoe();
        const bet = 10 * (1 + (i % 5));
        const r = B.start(shoe, bet);
        let guard = 0;
        while (r.phase === 'player' && guard++ < 30) {
            const roll = Math.random(), h = r.hands[r.active];
            if (roll < 0.1 && B.canSplit(r, 1e9)) B.split(r, 1e9);
            else if (roll < 0.2 && B.canDouble(r, 1e9)) B.double(r, 1e9);
            else if (B.value(h.cards).total < 17) B.hit(r); else B.stand(r);
        }
        assert.equal(r.phase, 'done');
        for (const [k, x] of r.results.entries()) {
            const b0 = r.hands[k].bet;
            assert.ok([0, b0, b0 * 2, b0 * 2.5].includes(x.payout), `payout ${x.payout} for bet ${b0}`);
            assert.ok(r.hands.length > 1 ? x.res !== 'blackjack' : true, 'no blackjack after a split');
        }
    }
});

test('a reload mid-hand: the round saved as JSON comes back playable (the moves stay), anything else is refused', () => {
    // bug: only the chips were saved (with the bet already taken), so a reload during a hand showed the betting bar and the moves were gone
    let r = B.start(shoeOf(8, 10, 8, 7, 3, 2, 10, 10), 10);
    B.split(r, 10);
    const back = B.resume(JSON.parse(JSON.stringify(r)));
    assert.ok(back, 'a split round in play resumes');
    assert.deepEqual([back.phase, back.active, back.hands.length, back.hidden, B.canHit(back)], ['player', 0, 2, true, true]);
    B.stand(back); B.hit(back); B.stand(back);
    assert.equal(back.phase, 'done'); assert.equal(back.results.length, 2);
    r = B.start(shoeOf(10, 9, 6, 7, 5, 10), 20);
    const one = B.resume(JSON.parse(JSON.stringify(r)));
    assert.equal(B.double(one, 20), true); assert.equal(one.phase, 'done');
    for (const bad of [null, {}, 'x', { ...r, phase: 'done' }, { ...r, active: 3 }, { ...r, shoe: [{ r: 99, s: 'h' }] }, { ...r, hands: [] }, { ...r, dealer: [r.dealer[0]] }, { ...r, hands: [{ ...r.hands[0], bet: 'x' }] }]) {
        assert.equal(B.resume(bad), null);
    }
    const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'blackjack.js'), 'utf8');
    assert.match(page, /round: r && r\.phase === 'player' \? r : null/, 'the page saves the round in play');
    assert.match(page, /let r = resume\(saved\.round\)/, 'and restores it on load');
});

test('the page is wired like the other small games: English page, sound toggle, no inline script, listed and in the sitemap', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'pages', 'blackjack.html'), 'utf8');
    assert.match(html, /<html lang="en"/); assert.ok(html.includes('<span id="fx-toggle"></span>'));
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html));
    assert.match(html, /no real money/i, 'it says the chips are play chips');
    assert.ok(fs.readFileSync(path.join(__dirname, '..', 'public', 'includes', 'giochi-elenco.php'), 'utf8').includes('blackjack.html'));
    assert.ok(fs.readFileSync(path.join(__dirname, '..', 'public', 'sitemap.php'), 'utf8').includes('pages/blackjack.html'));
});
