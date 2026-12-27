// tests/cantina.test.js — Basement Server: the sums, a damaged save and a clock that moves, the times of a whole game, the page with two tabs
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const C = require('../public/js/cantina.js'), { play, gap } = require('../tools/cantina-prova.js');

const H = 3600e3, state = (o) => ({ ...C.fresh(0), ...o });
const good = (s) => { for (const v of [s.t, s.money, s.run, s.all, s.cool, s.power, s.xp, s.moves, s.wait, ...s.own]) assert.ok(Number.isFinite(v) && v >= 0, JSON.stringify(s)); };

test('the brakes: over the contract some machines stay off, too hot they slow down, and never below zero', () => {
    const s = state({ own: [4, 0, 0, 0, 0, 0, 0, 0] });
    assert.ok(C.sums(s).on === 1 && C.sums(s).slow === 1);
    s.own[2] = 9;   // 4 kW: over 3 kW, and hotter than the cellar can take
    const r = C.sums(s);
    assert.ok(r.on < 1 && r.slow < 1 && r.net > 0 && r.temp > 70 && r.temp < 95);
    s.power = 2; s.cool = 4;
    assert.ok(C.sums(s).on === 1 && C.sums(s).slow === 1 && C.sums(s).net > r.net);
    s.own = s.own.map(() => 5000); s.xp = 1e9; good(s);
    const h = C.sums(s); assert.ok(h.net > 0 && h.slow >= 0.3 && h.on > 0);
    for (const w of [C.POWER, C.COOL]) for (let i = 1; i < 60; i++) assert.ok(C.step(w, i).watt > C.step(w, i - 1).watt && C.step(w, i).cost > C.step(w, i - 1).cost);
});

test('shopping: the price of ten is ten prices, nothing without the money, the tenth makes twice as much', () => {
    const s = state({ money: 1e4 });
    let sum = 0; for (let i = 0; i < 10; i++) sum += C.price({ ...s, own: [i, 0, 0, 0, 0, 0, 0, 0] }, 0, 1);
    assert.ok(Math.abs(C.price(s, 0, 10) - sum) < 1e-6);
    const n = C.most(s, 0); assert.ok(C.price(s, 0, n) <= s.money && C.price(s, 0, n + 1) > s.money);
    assert.equal(C.buy(s, 5, 1), false); assert.equal(C.buy(s, 0, 9), true);
    const one = C.sums(s).each[0]; C.buy(s, 0, 1); assert.equal(C.sums(s).each[0], one * 2);
    const poor = state({ money: 3 }); assert.ok(!C.buy(poor, 0, 1) && !C.climb(poor, 'cool') && !C.upgrade(poor, 'mouse') && poor.money === 3);
    assert.equal(C.upgrade(state({ money: 1e9 }), 'double'), false, 'not before there are data centers');
});

test('time: hours away up to the limit, more with a UPS; a clock moved back gives and takes nothing', () => {
    const s = state({ own: [10, 0, 0, 0, 0, 0, 0, 0] }), rate = C.sums(s).net;
    let r = C.advance(s, 2 * H); assert.ok(Math.abs(s.money - rate * 7200) < 1e-6 && r.secs === 7200);
    r = C.advance(s, 1002 * H); assert.ok(Math.abs(r.money - rate * 8 * 3600) < 1e-3 && r.paid === 8 * 3600);
    const had = s.money; r = C.advance(s, 5 * H); assert.ok(r.money === 0 && s.money === had && s.t === 5 * H);
    C.advance(s, 6 * H); assert.ok(Math.abs(s.money - had - rate * 3600) < 1e-3, 'and from there it goes on');
    s.ups = ['ups']; assert.ok(C.advance(s, 1000 * H).paid === 12 * 3600);
    const b = state({ own: [10, 0, 0, 0, 0, 0, 0, 0], boost: { k: 3, left: 60 } }); C.advance(b, 100e3);
    assert.ok(Math.abs(b.money - rate * (100 + 2 * 60)) < 1e-6 && b.boost === null, 'a boost is worth its seconds only');
    for (const bad of [NaN, Infinity, -5]) { const x = state({ own: [3, 0, 0, 0, 0, 0, 0, 0] }); C.advance(x, bad); assert.ok(x.money >= 0 && Number.isFinite(x.money), String(bad)); }
});

test('a damaged save: null, or a state without absurd numbers', () => {
    for (const bad of [null, '', '{', '5', 'null', '[]', '{}', '{"v":1}', '{"v":2,"own":[1]}']) assert.equal(C.clean(bad, 7), null, String(bad));
    const s = C.clean('{"v":1,"own":["x",-3,1e99,2.7],"money":-5,"run":null,"xp":1e400,"ups":["ups","zz",5],"note":"<b>","boost":{"k":99,"left":1e9},"wait":-1,"seen":[1],"t":"x"}', 7);
    good(s); assert.ok(s.t === 7 && s.own.join() === '0,0,5000,2,0,0,0,0' && s.ups.join() === 'ups' && s.note === null && s.boost.k === 3 && s.boost.left === 300);
    C.advance(s, 1e6); good(s);
    const ok = state({ money: 12.5, own: [1, 2, 3, 0, 0, 0, 0, 0], ups: ['mouse'], note: 'cat', end: true });
    assert.deepEqual(C.clean(JSON.stringify(ok), 9), { ...ok, t: 9 });
});

test('the notes: every answer has its text in the page, no loss is bigger than a tenth, the same note does not come back at once', () => {
    const src = require('node:fs').readFileSync(require.resolve('../public/js/cantina.js'), 'utf8');
    for (const n of C.NOTES) for (const w of ['a', 'b']) for (const rnd of [0.01, 0.99]) {
        const s = state({ money: 1000, own: [9, 9, 9, 9, 0, 0, 0, 0], note: n.id }), r = C.answer(s, w, () => rnd);
        assert.equal(src.split(`r_${n.id}_${r.say}:`).length, 3, `${n.id} ${r.say}: Italian and English`);
        assert.ok(s.money >= 900 && s.note === null && C.answer(s, w, Math.random) === null); good(s);
        assert.ok(s.own.join() === '9,9,9,9,0,0,0,0', 'a note never takes a machine');
    }
    const s = state({}), got = []; let k = 0;
    for (let i = 0; i < 9000; i++) if (C.watch(s, 1, () => (k = (k + 0.37) % 1))) { got.push(s.note); s.note = null; }
    assert.ok(got.length >= 18 && got.length <= 35, got.length + ' notes in two and a half hours');
    got.forEach((id, i) => assert.ok(!got.slice(Math.max(0, i - 6), i).includes(id)));
});

test('a move: only when the cellar has served enough; the experience, the UPS and the total stay', () => {
    const s = state({ run: C.goal(state({})) - 1, own: [5, 5, 5, 0, 0, 0, 0, 0], ups: ['mouse', 'ups'], all: 1e9 });
    assert.equal(C.move(s), false); s.run += 1;
    const xp = C.move(s);
    assert.ok(xp >= 5 && s.xp === xp && s.moves === 1 && s.money === 0 && s.own.every((n) => n === 0) && s.ups.join() === 'ups' && s.all === 1e9 && C.place(s).id === 'condo');
    assert.ok(C.goal(s) > C.goal(state({})) && C.skill(s) > 1.5);
    assert.equal(C.finish(state({ money: 1e300 })), false, 'no ending from the first cellar');
});

test('the times of a whole game, played by the script: first purchase, something to buy, first move, an ending', () => {
    for (const o of [{ seed: 1 }, { seed: 3, taps: 2, sloppy: true }]) {
        const { log, active, s } = play(o), at = log.buys.map((b) => b.active);
        assert.ok(at[0] <= 60 && at.filter((t) => t < 120).length >= 2, 'first purchase after ' + at[0] + ' s');
        assert.ok(gap(log.rich, 0, 1800) <= 120, 'first half hour: ' + gap(log.rich, 0, 1800) + ' s with nothing useful to buy');
        assert.ok(gap(at, 0, 1800) <= 240 && gap(log.rich, 1800, active) <= 600);
        assert.ok(log.moves[0].active > 45 * 60 && log.moves[0].active < 120 * 60, 'first move after ' + log.moves[0].active / 60 + ' min');
        assert.ok(s.end && log.moves.length === 4 && active < 8 * 3600, 'ending after ' + active / 3600 + ' h'); good(s);
    }
    const { log, s } = play({ visits: [240, 4.7 * 3600] });
    assert.ok(s.end && log.moves[0].clock < 26 * 3600, 'a few minutes at a time: first move within about a day');
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('the page: tap, buy, keyboard, note, away, broken save, two tabs, move, copy and load, the ending', async () => {
    const site = await startSite();
    let b;
    try {
        for (const f of ['/pages/cantina.html', '/js/cantina.js', '/css/cantina.css', '/assets/cantina/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.match(await (await fetch(site.base + '/pages/giochi.php')).text(), /cantina\.html/);
        assert.match(await (await fetch(site.base + '/sitemap.php')).text(), /pages\/cantina\.html/);
        if (!pw) return;
        b = await pw.chromium.launch();
        const c = await b.newContext({ viewport: { width: 360, height: 740 }, locale: 'it-IT', reducedMotion: 'reduce' }), p = await c.newPage(), errors = [];
        c.on('page', (x) => x.on('pageerror', (e) => errors.push(e.message))); p.on('pageerror', (e) => errors.push(e.message));
        const url = site.base + '/pages/cantina.html?lang=it', saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('vb_cantina')));
        /** Opens the page again on a state of our own (the page saves when it is left, so this goes in from another page of the site). */
        const open = async (o) => { await p.goto(site.base + '/robots.txt'); await p.evaluate((t) => localStorage.setItem('vb_cantina', t), typeof o === 'string' ? o : JSON.stringify({ ...C.fresh(Date.now()), ...o })); await p.goto(url); };
        const say = () => p.textContent('#cn-say');

        await p.goto(url);
        assert.match(await p.textContent('#cn-hint'), /^Tocca il portatile/);
        for (let i = 0; i < 8; i++) { await p.click('#cn-tap'); await p.waitForTimeout(80); }
        assert.equal(await p.textContent('#cn-money'), '8 €');
        await p.focus('#cn-tap'); for (let i = 0; i < 8; i++) { await p.waitForTimeout(80); await p.keyboard.press(i % 2 ? 'Enter' : 'Space'); if (i === 0) await p.waitForTimeout(900); }
        assert.ok((await saved()).money >= 15, 'the keyboard serves too: ' + (await saved()).money);
        assert.equal(await p.getAttribute('#cn-b-rasp', 'aria-disabled'), 'true');
        await p.focus('#cn-b-laptop'); await p.keyboard.press('Enter');
        assert.equal((await saved()).own[0], 1); assert.equal(await p.evaluate(() => document.activeElement.id), 'cn-b-laptop', 'the focus stays on the button');
        await p.waitForFunction(() => parseInt(document.getElementById('cn-money').textContent, 10) >= 2);
        assert.equal(await say(), '', 'what only counts up is never read aloud');
        assert.equal(await p.evaluate(() => document.querySelectorAll('[aria-live], [role=status]').length), 2);

        await open({ money: 5000, own: [20, 20, 5, 1, 0, 0, 0, 0], note: 'cable', t: Date.now() - 3 * H });
        assert.match(await say(), /^Mentre non c'eri \(3 h\) sono entrati [\d.]+ €\./);
        await p.reload(); assert.ok(await p.isVisible('#cn-note'), 'the note is still there');
        await p.click('#cn-note-b'); assert.match(await say(), /NON TOCCARE.* Entrano/); assert.equal(await p.isVisible('#cn-note'), false);
        await open({ money: 9000, own: [5, 5, 5, 0, 0, 0, 0, 0] });
        await p.click('#cn-many [value="10"]'); await p.click('#cn-b-laptop'); assert.equal((await saved()).own[0], 15);
        await p.click('#cn-many [value="1"]'); await p.click('#cn-b-pc');
        assert.match(await say(), /contatore/); assert.equal(await p.getAttribute('#cn', 'data-dark'), 'true');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        await open({ money: 100, own: [3, 0, 0, 0, 0, 0, 0, 0], t: Date.now() + 50 * H });   // the clock was wrong when it was saved
        const now = await saved(); assert.ok(await p.evaluate(() => parseInt(document.getElementById('cn-money').textContent, 10)) >= 100 && now.money < 200);
        await open('{"v":1,"own":[4'); assert.match(await say(), /rovinato/); assert.equal(await p.textContent('#cn-money'), '0 €');

        await open({ money: 1000, own: [2, 0, 0, 0, 0, 0, 0, 0] });   // two tabs: what one buys the other has, and nothing is paid twice
        const q = await c.newPage(); await q.goto(url);
        await p.click('#cn-b-laptop'); await q.click('#cn-b-rasp'); await p.click('#cn-b-laptop');
        await p.waitForTimeout(300); const both = await saved();
        assert.equal(both.own.slice(0, 2).join(), '4,1'); assert.ok(both.money < 1000 - 100 - 19 - 22 + 30, 'money ' + both.money);
        await q.waitForFunction(() => document.querySelector('[data-id=laptop] .cn-count').textContent === '× 4'); await q.close();

        await open({ money: 50, run: 2e8, all: 2e8, own: [5, 5, 5, 5, 5, 0, 0, 0] });
        await p.click('#cn-move-do'); assert.equal(await p.evaluate(() => document.activeElement.id), 'cn-move-yes');
        await p.click('#cn-move-no'); assert.equal((await saved()).moves, 0);
        await p.click('#cn-move-do'); await p.click('#cn-move-yes');
        assert.equal((await saved()).moves, 1); assert.match(await say(), /condominio.*bolletta a metà.*esperienza/i); assert.equal(await p.getAttribute('#cn', 'data-place'), 'condo');

        await p.click('#cn-saves summary'); await p.waitForFunction(() => document.getElementById('cn-save').value); const text = await p.inputValue('#cn-save');
        await p.click('#cn-reset'); await p.click('#cn-reset-yes'); assert.equal((await saved()).moves, 0);
        await p.fill('#cn-save', 'ciao'); await p.click('#cn-load'); assert.match(await p.textContent('#cn-save-say'), /non è un salvataggio/); assert.equal((await saved()).moves, 0);
        await p.fill('#cn-save', ' ' + text + '\n'); await p.click('#cn-load'); assert.equal((await saved()).moves, 1);

        await open({ money: C.END_COST * 1.1, run: 5e8, all: 5e13, moves: 4, xp: 200, own: [50, 50, 50, 40, 40, 30, 20, 2], power: 12, cool: 12 });
        await p.click('#cn-b-off'); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Era il DNS');
        assert.match(await p.textContent('#cn-end-n'), /50,0 mila miliardi di richieste e 4 traslochi/);
        await p.click('#cn-end-go'); assert.equal(await p.isVisible('#cn-end'), false); assert.equal(await p.locator('#cn-b-off').count(), 0); assert.ok((await saved()).end);

        const cd = await p.context().newCDPSession(p), before = await p.textContent('#cn-money');   // hidden: no timer runs; back: the time is worked out
        await cd.send('Emulation.setFocusEmulationEnabled', { enabled: false });
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
        const still = await p.textContent('#cn-money'); await p.waitForTimeout(900); assert.equal(await p.textContent('#cn-money'), still);
        await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
        assert.notEqual(await p.textContent('#cn-rate'), ''); assert.ok(before);
        assert.deepEqual(errors, []);
    } finally { if (b) await b.close(); await site.stop(); }
});
