// tests/gruppi-schermo.test.js — pages/chat.php in a real browser (needs Playwright, else skipped): the two tabs, a group from its birth to its end, the form of the poll
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser, ann, bob;
const id = (n) => site.db('SELECT id FROM accounts WHERE username = ?', [n])[0].id;
const free = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not there yet */ } };
before(async () => {
    site = await startSite();
    ann = new Client(site); await ann.register('gs_ann');
    bob = new Client(site); await bob.register('gs_bob');
    if (chromium) browser = await chromium.launch();
});
after(async () => { if (browser) await browser.close(); await site.stop(); });

const open = async (client, hash = '', options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options });
    if (client) await ctx.addCookies([...client.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    const p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    await p.goto(site.base + '/pages/chat.php' + hash);
    await p.waitForSelector('#cx-rooms .cx-item', { state: 'attached' });
    return p;
};
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const group = async (name, people) => { free(); return (await ann.post('/api/groups.php', { action: 'create', name, people })).json.id; };
const title = (p, t) => p.waitForFunction((x) => document.getElementById('cx-title').textContent === x, t);

test('the chat is a page of its own: a link in the bar of every page and on the home, and it uses the whole window', opts, async () => {
    for (const u of ['/', '/pages/giochi.php', '/pages/chat.php']) assert.match((await new Client(site).get(u + '?lang=en')).text, /<nav class="desknav"[\s\S]*?pages\/chat\.php"( aria-current="page")?>Chat<\/a>/, u);
    assert.match((await new Client(site).get('/?lang=en')).text, /<a class="mcard[^"]*" href="pages\/chat\.php"/);
    const p = await open(null, '', { viewport: { width: 1920, height: 1000 } });
    const box = await p.locator('#cx').boundingBox();
    assert.ok(box.width === 1920 && box.y + box.height === 1000, JSON.stringify(box));
    await p.context().close();
    const m = await open(null, '', { ...phone, viewport: { width: 320, height: 640 } });
    assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'five links fit on a small phone');
    await m.context().close();
});

test('two tabs: people and public rooms, with the numbers, the arrows and the last one remembered; a link opens the right one', opts, async () => {
    free();
    await bob.post('/api/dm.php', { action: 'send', to: id('gs_ann'), body: 'ciao' });
    const p = await open(ann, '#room/general');
    const shown = () => p.evaluate(() => ['people', 'rooms'].filter((t) => !document.getElementById('cx-panel-' + t).hidden && document.getElementById('cx-tab-' + t).getAttribute('aria-selected') === 'true').join());
    assert.equal(await shown(), 'rooms');
    await p.waitForFunction(() => document.querySelector('#cx-tab-people .unread-badge').textContent === '1');
    assert.match(await p.getAttribute('#cx-tab-people', 'aria-label'), /People: 1 unread/);
    await p.focus('#cx-tab-rooms'); await p.keyboard.press('ArrowLeft');
    assert.equal(await shown(), 'people');
    assert.ok(await p.isVisible('#cx-people .cx-item'));
    await bob.send('lounge', 'qualcuno qui?');
    await p.waitForFunction(() => document.querySelector('#cx-tab-rooms .unread-badge').textContent === '1', null, { timeout: 9000 });
    await p.goto(site.base + '/pages/giochi.php'); await p.goto(site.base + '/pages/chat.php');
    await p.waitForSelector('#cx-people .cx-item');
    assert.equal(await shown(), 'people', 'remembered');
    assert.ok(await p.isVisible('#cx-empty'), 'no room is opened behind the list of the people');
    await p.evaluate(() => { location.hash = '#room/dev'; });
    await title(p, '#Dev Ops');
    assert.equal(await shown(), 'rooms');
    await p.evaluate(() => { location.hash = '#dm/gs_bob'; });
    await title(p, 'gs_bob');
    assert.equal(await shown(), 'people');
    assert.ok(!await p.isVisible('#cx-plus'), 'no poll in a private message');
    await p.waitForFunction(() => document.querySelector('#cx-tab-people .unread-badge').hidden);
    assert.deepEqual(p.errors, []);
    await p.context().close();
    const g = await open(null, '#dm');
    assert.ok(await g.isVisible('.cx-login a[href="login.php?next=chat.php"]') && await g.locator('#cx-newgroup').count() === 0, 'a guest finds how to get in');
    await g.context().close();
});

test('a group: made with its people, the other is told who added them, they talk, the owner changes it, somebody removed is put out', opts, async () => {
    free();
    const a = await open(ann, '#dm');
    await a.click('#cx-newgroup');
    await a.fill('#cx-group-name', 'Gita al lago');
    await a.fill('#cx-group-find input', 'gs_b');
    await a.click('#cx-group-find .chat-chip');
    assert.equal(await a.innerText('#cx-group-picked li >> nth=0').then((t) => t.split('\n')[0].trim()), 'gs_bob');
    await a.click('#cx-group-form [type=submit]');
    await title(a, 'Gita al lago');
    const g = site.db("SELECT id FROM chat_groups WHERE name = 'Gita al lago'")[0].id;
    assert.match(a.url(), new RegExp(`#group/${g}$`));
    assert.equal(await a.innerText('#cx-ginfo span'), '2');

    const b = await open(bob, '#dm');
    await b.locator('#cx-people .cx-item.group', { hasText: 'gs_ann added you' }).click();
    await b.locator('#dm-alert', { hasText: 'gs_ann added you to this group' }).waitFor();
    assert.ok(await b.locator('#dm-alert button', { hasText: 'Leave and block gs_ann' }).isVisible());
    await b.locator('#dm-alert button', { hasText: 'I stay' }).click();
    await b.waitForSelector('#dm-alert', { state: 'hidden' });
    // the two write at the same moment: neither message is lost
    await b.fill('#cx-text', 'porto io la torta'); await a.fill('#cx-text', 'chi viene?');
    await Promise.all([b.press('#cx-text', 'Enter'), a.press('#cx-text', 'Enter')]);
    for (const p of [a, b]) for (const t of ['porto io la torta', 'chi viene?']) await p.locator('#cx-log .m', { hasText: t }).waitFor({ timeout: 9000 });
    const torta = a.locator('#cx-log .m', { hasText: 'porto io la torta' });
    await torta.locator('.chat-more').click();
    await torta.locator('.chat-actions .chat-chip', { hasText: '🎉' }).click();
    await b.locator('#cx-log .m', { hasText: 'porto io la torta' }).locator('.chat-extras .chat-chip', { hasText: '🎉 1' }).waitFor({ timeout: 25000 });
    await b.locator('#cx-log .m', { hasText: 'chi viene?' }).locator('.chat-more').click();
    await b.locator('.chat-actions .chat-chip', { hasText: 'Reply' }).click();
    await b.fill('#cx-text', 'io'); await b.press('#cx-text', 'Enter');
    await a.locator('#cx-log .chat-quote', { hasText: 'gs_ann: chi viene?' }).waitFor({ timeout: 9000 });
    // the owner deletes a message of somebody else: it goes from both screens
    await torta.locator('.chat-more').click();
    await torta.locator('.chat-actions .chat-chip.bad').click();
    await b.waitForFunction(() => !document.getElementById('cx-log').textContent.includes('torta'), null, { timeout: 9000 });

    await b.click('#cx-ginfo'); await b.waitForSelector('#cx-info[open]');
    assert.ok(!await b.isVisible('#cx-owner') && !await b.isVisible('#cx-drop') && await b.isVisible('#cx-leave'), 'who is not the owner can only leave');
    assert.match(await b.innerText('#cx-info'), /not end-to-end encrypted/);
    await b.click('#cx-info [data-close]');
    await a.click('#cx-ginfo'); await a.waitForSelector('#cx-info[open]');
    await a.fill('#cx-rename-name', 'Gita al mare'); await a.click('#cx-rename button');
    await title(a, 'Gita al mare'); await title(b, 'Gita al mare');
    await a.locator('#cx-info-people li', { hasText: 'gs_bob' }).locator('button', { hasText: 'Remove' }).click();
    await b.waitForFunction(() => document.getElementById('cx-open').hidden && document.getElementById('cx-empty').textContent.includes('not in it any more'), null, { timeout: 9000 });
    assert.equal(await b.locator('#cx-people .cx-item.group').count(), 0);
    await a.click('#cx-drop');
    await a.waitForFunction(() => document.getElementById('cx-open').hidden);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM chat_groups')[0].n, 0);
    assert.deepEqual([a.errors, b.errors], [[], []]);
    await a.context().close(); await b.context().close();
});

test('a poll from the "+" next to the message box, in a room and in a group; mistakes are said in the form', opts, async () => {
    free();
    const g = await group('Voti', ['gs_bob']);
    const p = await open(ann, '#room/general');
    for (const [hash, table] of [['#room/general', 'chat_polls'], ['#group/' + g, 'chat_group_polls']]) {
        await p.evaluate((h) => { location.hash = h; }, hash);
        await title(p, hash === '#room/general' ? '#General' : 'Voti');
        await p.click('#cx-plus'); await p.click('#cx-poll-btn');
        assert.equal(await p.evaluate(() => document.activeElement.id), 'cx-poll-q');
        await p.fill('#cx-poll-q', 'Pizza | o sushi?');
        const c = p.locator('#cx-poll-choices input');
        assert.equal(await c.count(), 2);
        await c.nth(0).fill('Uguale'); await c.nth(1).fill('Uguale');
        await p.click('#cx-poll-form [type=submit]');
        assert.match(await p.innerText('#cx-poll-out'), /same/);
        for (let i = 0; i < 4; i++) await p.click('#cx-poll-add');
        assert.ok(await c.count() === 6 && !await p.isVisible('#cx-poll-add'));
        await c.nth(1).fill('Sushi'); await c.nth(4).fill('Kebab');
        await p.click('#cx-poll-form [type=submit]');
        await p.locator('#cx-log .chat-choice', { hasText: 'Kebab' }).click({ timeout: 9000 });
        await p.waitForSelector('#cx-log .chat-choice[aria-pressed="true"]:has-text("Kebab")');
        assert.ok(!await p.evaluate(() => document.getElementById('cx-poll').open));
        assert.deepEqual(JSON.parse(site.db(`SELECT options FROM ${table}`)[0].options), ['Uguale', 'Sushi', 'Kebab']);
    }
    assert.ok(await p.locator('#cx-log .m-body', { hasText: 'Pizza / o sushi?' }).isVisible());
    await p.context().close();
    // the longest poll the form allows is not refused by a room (500 characters)
    const m = await open(ann, '#room/general', phone);
    await m.tap('#cx-plus'); await m.tap('#cx-poll-btn');
    for (let i = 0; i < 4; i++) await m.tap('#cx-poll-add');
    await m.fill('#cx-poll-q', 'q'.repeat(150));
    for (let i = 0; i < 6; i++) await m.locator('#cx-poll-choices input').nth(i).fill(i + 'x'.repeat(49));
    await m.click('#cx-poll-form [type=submit]');
    await m.locator('#cx-log .chat-choice', { hasText: '5xxx' }).waitFor({ timeout: 9000 });
    assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual([p.errors, m.errors], [[], []]);
    await m.context().close();
});
