// tests/desktop-schermo.test.js — the desktop in a real browser: terminal commands, the nano editor, windows that stay reachable, local time (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser, admin;
before(async () => { if (!chromium) return; site = await startSite(); browser = await chromium.launch(); admin = await makeAdmin(site); await new Client(site).register('mario'); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });

const open = async (client, options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Tokyo', ...options });
    if (client) await ctx.addCookies([...client.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    const p = await ctx.newPage();
    await p.goto(site.base + '/desktop.php');
    await p.waitForFunction(() => typeof commandHandlers !== 'undefined');
    return p;
};
const run = async (p, cmd, answer) => {
    const n = await p.locator('#guest-term-log p').count();
    await p.fill('#guest-cmd-input', cmd);
    await p.press('#guest-cmd-input', 'Enter');
    if (answer) await p.waitForFunction(([from, a]) => [...document.querySelectorAll('#guest-term-log p')].slice(from + 1).some((x) => new RegExp(a).test(x.textContent)), [n, answer], { timeout: 5000 });
    return (await p.locator('#guest-term-log p').allInnerTexts()).slice(n + 1).join('\n');
};

test('the admin commands typed in the terminal run there and never reach the chat', opts, async () => {
    const p = await open(admin);
    await p.waitForFunction(() => commandHandlers['/donor'], null, { timeout: 5000 });
    await run(p, '/donor add 20 user=mario name=Mario', 'SUCCESS');
    await run(p, '/whois mario', 'USER PROFILE');
    assert.equal(site.db('SELECT COUNT(*) AS n FROM donors')[0].n, 1);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM transmissions')[0].n, 0);
    await p.context().close();
});

test('terminal: touch creates and never empties; nano takes the click and closes with a button; Tab leaves an empty prompt', opts, async () => {
    const p = await open(null, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    await p.tap('#tb-win-terminal');
    await run(p, 'touch nuovo.txt', 'File created');
    await run(p, 'touch motd.txt'); await run(p, 'touch chat');
    assert.match(await run(p, 'cat motd.txt', 'WELCOME'), /WELCOME/);
    assert.match(await run(p, 'ls', 'nuovo'), /chat\//);
    await run(p, 'nano nota.txt');
    await p.tap('#nano-modal textarea');
    await p.keyboard.type('ciao');
    await p.tap('#nano-modal button >> nth=0');
    assert.match(await run(p, 'cat nota.txt', 'ciao'), /ciao/);
    await p.focus('#guest-cmd-input'); await p.keyboard.press('Tab');
    assert.notEqual(await p.evaluate(() => document.activeElement.id), 'guest-cmd-input');
    await p.context().close();
});

test('a window dropped under the top bar, or saved on a bigger screen, can still be reached', opts, async () => {
    const p = await open(null);
    const box = await p.locator('#win-terminal .window-header').boundingBox();
    await p.mouse.move(box.x + 100, box.y + 10); await p.mouse.down(); await p.mouse.move(700, 5, { steps: 4 }); await p.mouse.up();
    const bar = await p.evaluate(() => document.querySelector('.deskbar').getBoundingClientRect().bottom);
    assert.ok((await p.locator('#win-terminal .window-header').boundingBox()).y >= bar - 2);
    await p.evaluate(() => { const s = JSON.stringify({ left: '1900px', top: '1500px', width: '500px', height: '300px', isOpen: true }); localStorage.setItem('win_state_win-terminal', s); if (window.setSystemCookie) window.setSystemCookie('win_state_win-terminal', s, 1); });
    await p.reload();
    const r = await p.locator('#win-terminal').boundingBox();
    assert.ok(r.x <= 1366 - 80 && r.y <= 768 - 40, JSON.stringify(r));
    await p.click('#tb-win-terminal');   // the chat may be in front of it: the list brings it up
    await p.click('#win-terminal .window-header', { position: { x: 20, y: 10 }, timeout: 3000 });
    await p.context().close();
});

test('a phone on its side: every window ends inside the screen (without a mouse it cannot be moved)', opts, async () => {
    const p = await open(admin, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    for (const id of await p.evaluate(() => [...document.querySelectorAll('.taskbar-btn')].map((b) => b.id.slice(3)))) {
        await p.evaluate((w) => window.openWindow(w), id);
        const r = await p.locator('#' + id).boundingBox();
        assert.ok(r.x + r.width <= 845 && r.y + r.height <= 391, id + ' ' + JSON.stringify(r));
    }
    await p.context().close();
});

test('the list of the apps: opens, brings up what is behind, closes what is in front; on a phone one app covers the list and "back" returns to it', opts, async () => {
    const p = await open(null);
    const shown = (id) => p.isVisible('#' + id);
    await p.click('#tb-win-status');
    assert.ok(await shown('win-status') && await p.getAttribute('#tb-win-status', 'aria-pressed') === 'true');
    await p.click('#tb-win-terminal');
    assert.ok(await shown('win-terminal') && await shown('win-status'), 'the terminal was behind: it comes up, nothing closes');
    await p.click('#tb-win-terminal');
    assert.ok(!await shown('win-terminal'), 'in front: it closes');
    await p.click('#win-status .win-btn-close');
    assert.ok(!await shown('win-status') && await p.getAttribute('#tb-win-status', 'aria-pressed') === 'false');
    await p.reload();
    assert.ok(!await shown('win-terminal') && await shown('win-chatfeed'), 'remembered');
    await p.context().close();

    const m = await open(null, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    assert.ok(await m.isVisible('.launcher') && !await m.isVisible('#win-chatfeed'), 'the list comes first');
    for (const back of [() => m.goBack(), () => m.tap('#win-chatfeed .win-btn-back')]) {
        await m.tap('#tb-win-chatfeed');
        assert.ok(await m.isVisible('#win-chatfeed') && !await m.isVisible('.launcher'));
        await back();
        await m.waitForSelector('.launcher', { state: 'visible', timeout: 3000 });
        assert.ok(!await m.isVisible('#win-chatfeed') && m.url().endsWith('/desktop.php'));
    }
    await m.context().close();
});

test('the chat has a button to send', opts, async () => {
    const p = await open(admin);
    await p.fill('#chat-feed-input', 'mandato col bottone');
    await p.click('#chat-send-btn');
    await p.locator('#uplink-chat-log', { hasText: 'mandato col bottone' }).waitFor({ timeout: 5000 });
    await p.context().close();
});

test('the chat shows the time of the reader, not UTC', opts, async () => {
    site.db("INSERT INTO transmissions (room_id, username, message, sender_ip, created_at) VALUES ('general', 'mario', 'che ore sono', '', '2026-03-01 20:30:00')");
    const p = await open(null);
    const row = p.locator('#uplink-chat-log', { hasText: 'che ore sono' });
    await row.waitFor({ timeout: 5000 });
    assert.match(await row.innerText(), /2026-03-02[\s\S]*05:30:00/);   // Tokyo: nine hours later, the next day
    await p.context().close();
});

test('notifications in a browser: logging out stops them, and the next person never finds the ones of somebody else "on"', opts, async () => {
    const ada = new Client(site), cleo = new Client(site);
    await ada.register('ds_ada'); await cleo.register('ds_cleo');
    const rows = () => site.db('SELECT COUNT(*) AS n FROM push_subscriptions')[0].n;
    const leave = () => site.db("INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) SELECT id, 'https://fcm.googleapis.com/ds', 'x', 'x', 1 FROM accounts WHERE username = 'ds_ada'");
    // headless Chromium has no push service: a stand-in for the subscription of this browser
    const fake = () => {
        const sub = { endpoint: 'https://fcm.googleapis.com/ds', unsubscribe: async () => { localStorage.setItem('gone', '1'); return true; } };
        Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
        navigator.serviceWorker.getRegistration = async () => ({ pushManager: { getSubscription: async () => (localStorage.getItem('gone') ? null : sub) } });
    };
    const account = async (c) => {
        const ctx = await browser.newContext({ locale: 'en-US' });
        await ctx.addCookies([...c.cookies].map(([name, value]) => ({ name, value, url: site.base })));
        await ctx.addInitScript(fake);
        const p = await ctx.newPage();
        await p.goto(site.base + '/pages/account.php');
        await p.locator('[data-avvisi] button').waitFor();
        return p;
    };
    leave();
    let p = await account(cleo);
    assert.match(await p.locator('[data-avvisi]').innerText(), /Turn on/);
    assert.equal(await p.evaluate(() => localStorage.getItem('gone')), '1', 'and the ones of ada stop here');
    await p.context().close();

    p = await account(ada);
    assert.match(await p.locator('[data-avvisi]').innerText(), /are on: (?!private)[\s\S]*Turn off here/);
    await p.click('a[href*="logout.php"]');
    await p.waitForURL('**/login.php');
    assert.equal(rows(), 0);
    assert.equal(await p.evaluate(() => localStorage.getItem('gone')), '1');
    await p.context().close();
});

const log = (p) => p.locator('#uplink-chat-log .chat-msg-body').allInnerTexts();
const say = async (p, text) => { await p.fill('#chat-feed-input', text); await p.press('#chat-feed-input', 'Enter'); };

test('the terminal never sends a path to the chat, and join does not open rooms that do not exist', opts, async () => {
    site.db('DELETE FROM rate_limits');
    const p = await open(null), n = () => site.db('SELECT COUNT(*) AS n FROM transmissions')[0].n, before = n();
    await run(p, '/bin/ls', 'not found|unknown|Unknown');
    await run(p, '/etc/passwd', 'not found|unknown|Unknown');
    await run(p, '/bna mario', 'UNKNOWN_COMMAND');
    assert.equal(n(), before);
    await run(p, 'join genral', 'genral');
    assert.equal(await p.evaluate(() => window.activeRoomId), 'general');
    await run(p, 'join dev', 'Connected');
    assert.equal(await p.evaluate(() => window.activeRoomId), 'dev');
    await p.context().close();
});

test('the refusals of the chat are in the language of the page', opts, async () => {
    const lia = new Client(site); site.db('DELETE FROM rate_limits'); await lia.register('ds_lia');
    const p = await open(lia, { locale: 'it-IT' });
    assert.equal(await p.evaluate(() => VBLang.lang), 'it');
    assert.equal(await p.getAttribute('#chat-feed-input', 'maxlength'), '500');
    await say(p, '/boh');
    await p.locator('#uplink-chat-log', { hasText: 'comando sconosciuto' }).waitFor({ timeout: 5000 });
    site.db("UPDATE accounts SET banned_until = datetime('now', '+1 day') WHERE username = 'ds_lia'");
    await say(p, 'ciao');
    await p.locator('#uplink-chat-log', { hasText: /non puoi scrivere ancora per \d+ minuti/ }).waitFor({ timeout: 5000 });
    await p.context().close();
});

test('the chat: one line for each day while the old pages come in, and what arrives while a room opens stays', opts, async () => {
    site.db('DELETE FROM rate_limits');
    for (let i = 0; i < 60; i++) site.db("INSERT INTO transmissions (room_id, username, message, sender_ip) VALUES ('dev', 'mario', ?, '')", ['m' + i]);
    const mario = new Client(site); await mario.login('mario');
    const p = await open(null);
    await p.locator('.chat-tab', { hasText: 'Dev' }).click();
    for (let i = 0; i < 20 && (await log(p)).length < 60; i++) { await p.evaluate(() => { const l = document.getElementById('uplink-chat-log'); l.scrollTop = 0; l.dispatchEvent(new Event('scroll')); }); await p.waitForTimeout(200); }
    assert.equal((await log(p)).length, 60);
    assert.equal(await p.locator('#uplink-chat-log .date-separator').count(), 1);

    await mario.send('lounge', 'prima');
    let answer; const held = new Promise((ok) => { answer = ok; });
    await p.route('**/get_feed.php?room_id=lounge*', async (route) => { const r = await route.fetch(); await held; await route.fulfill({ response: r }); });
    await p.locator('.chat-tab', { hasText: 'Lounge' }).click();
    await p.waitForTimeout(300);
    await mario.send('lounge', 'in mezzo');
    await p.locator('#uplink-chat-log', { hasText: 'in mezzo' }).waitFor({ timeout: 10000 });
    answer();
    await p.waitForFunction(() => !document.getElementById('uplink-chat-log').textContent.includes('m59'), null, { timeout: 5000 });   // drawn again: the room before is gone
    assert.deepEqual(await log(p), ['prima', 'in mezzo']);
    await p.context().close();
});

test('private messages: what is being written stays with its person', opts, async () => {
    site.db('DELETE FROM rate_limits');
    const ugo = new Client(site); await ugo.register('ds_ugo');
    const id = (n) => site.db('SELECT id FROM accounts WHERE username = ?', [n])[0].id;
    for (const n of ['ds_ada', 'ds_cleo']) site.db('INSERT INTO dm_messages (sender_id, recipient_id, body) VALUES (?, ?, ?)', [id(n), id('ds_ugo'), 'ciao']);
    const p = await open(ugo);
    await p.evaluate(() => { location.hash = '#dm'; }); await p.reload();
    const to = async (n) => { await p.locator('.dm-item', { hasText: n }).click(); await p.waitForFunction((x) => document.getElementById('dm-with').textContent === x && document.querySelectorAll('#dm-thread .dm-msg').length > 0, n); };
    await to('ds_ada');
    await p.fill('#dm-text', 'solo per ada');
    await to('ds_cleo');
    assert.equal(await p.inputValue('#dm-text'), '');
    await p.fill('#dm-text', 'per cleo');
    await to('ds_ada');
    assert.equal(await p.inputValue('#dm-text'), 'solo per ada');
    await p.press('#dm-text', 'Enter');
    await p.waitForFunction(() => document.getElementById('dm-text').value === '');
    await to('ds_cleo');
    assert.equal(await p.inputValue('#dm-text'), 'per cleo');
    assert.deepEqual(site.db('SELECT recipient_id, body FROM dm_messages WHERE sender_id = ?', [id('ds_ugo')]), [{ recipient_id: id('ds_ada'), body: 'solo per ada' }]);
    await p.context().close();
});
