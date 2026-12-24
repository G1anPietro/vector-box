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
