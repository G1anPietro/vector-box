// tests/chat-pagina.test.js — pages/chat.php: the rooms and the private messages in one app (js/chat.js). The page itself, then a real browser (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser, admin;
const id = (n) => site.db('SELECT id FROM accounts WHERE username = ?', [n])[0].id;
before(async () => { site = await startSite(); admin = await makeAdmin(site); if (chromium) browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); await site.stop(); });

const open = async (client, hash = '', options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options });
    if (client) await ctx.addCookies([...client.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    const p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    p.on('dialog', (d) => d.accept());
    await p.goto(site.base + '/pages/chat.php' + hash);
    return p;
};
const phone = { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true };
const bodies = (p) => p.locator('#cx-log .m:not(.sys) .m-body').allInnerTexts();
const say = async (p, text) => { await p.fill('#cx-text', text); await p.press('#cx-text', 'Enter'); };
const title = (p) => p.locator('#cx-title').innerText();

test('the page: no index, the bar, the rooms for everybody; the people only with an account', async () => {
    const guest = await new Client(site).get('/pages/chat.php?lang=en');
    assert.equal(guest.status, 200);
    assert.equal(guest.headers.get('x-robots-tag'), 'noindex');
    assert.match(guest.text, /<meta name="description" content="[^"]{10,120}">/);
    assert.match(guest.text, /class="deskbar"/);
    assert.match(guest.text, /<a href="login.php\?next=chat.php">Log in for private messages<\/a>/);
    assert.ok(!guest.text.includes('id="dm-options"') && !guest.text.includes('id="cx-people"'), 'no people, no options for a guest');
    assert.match(guest.text, /js\/csrf\.js\?v=\d+/);
    const user = new Client(site); await user.register('cx_user');
    const page = (await user.get('/pages/chat.php?lang=it')).text;
    assert.match(page, /id="cx-people"/); assert.match(page, /id="dm-options"/); assert.match(page, /Cerca una persona o un gruppo/);
    assert.match(page, /js\/dm-cifra\.js/);
    assert.match((await new Client(site).get('/pages/login.php?next=chat.php')).text, /name="next" value="chat.php"/);
});

test('the old addresses of the desktop are gone: the bar, the notifications of the app and the visit counters point here', async () => {
    const user = new Client(site); await user.register('cx_old');
    assert.match((await user.get('/pages/giochi.php')).text, /class="dmcount" href="..\/pages\/chat.php#dm"/);
    assert.ok(!require('fs').readFileSync(require('path').join(__dirname, '..', 'public/api/app_notifiche.php'), 'utf8').includes('desktop.php#dm'));
});

test('guests read and write in the rooms; the list has the login line instead of the people', opts, async () => {
    site.db('DELETE FROM rate_limits');
    const p = await open(null);
    await p.waitForSelector('#cx-rooms .cx-item');
    assert.equal(await title(p), '#General', 'on a computer a room is open');
    await p.click('#cx-tab-people');
    assert.ok(await p.isVisible('.cx-login a[href="login.php?next=chat.php"]'));
    assert.equal(await p.locator('#cx-people').count(), 0);
    assert.equal(await p.getAttribute('#cx-text', 'maxlength'), '500');
    await say(p, 'ciao dagli ospiti');
    await p.locator('#cx-log', { hasText: 'ciao dagli ospiti' }).waitFor({ timeout: 6000 });
    await p.click('#cx-form .btn');   // the button sends too: an empty field sends nothing
    assert.equal((await bodies(p)).filter((t) => t === 'ciao dagli ospiti').length, 1);
    assert.deepEqual(p.errors, []);
    await p.context().close();
});

test('messages are grouped by author, mine on the right, one line for each day, the time is the reader\'s', opts, async () => {
    site.db("INSERT INTO transmissions (room_id, username, message, sender_ip, created_at) VALUES ('lounge', 'mario', 'che ore sono', '', '2026-03-01 20:30:00')");
    site.db("INSERT INTO transmissions (room_id, username, message, sender_ip, created_at) VALUES ('lounge', 'mario', 'e adesso', '', '2026-03-01 20:31:00')");
    site.db("INSERT INTO transmissions (room_id, username, message, sender_ip, created_at) VALUES ('lounge', 'luigi', 'boh', '', '2026-03-01 20:32:00')");
    const p = await open(null, '#room/lounge', { timezoneId: 'Asia/Tokyo' });
    await p.locator('#cx-log .m', { hasText: 'boh' }).waitFor({ timeout: 5000 });
    assert.equal(await p.locator('.cx-day').innerText(), '2026-03-02', 'Tokyo: nine hours later, the next day');
    const rows = await p.locator('#cx-log .m').evaluateAll((l) => l.map((x) => [x.querySelector('.m-time').textContent, x.classList.contains('cont'), x.className.includes('mine')]));
    assert.deepEqual(rows, [['05:30', false, false], ['05:31', true, false], ['05:32', false, false]]);
    assert.equal(await p.locator('#cx-log .m-name:visible').count(), 2, 'the name once for each run of messages');
    await p.context().close();
});

test('the refusals are in the language of the page, and a room has its own draft', opts, async () => {
    site.db('DELETE FROM rate_limits');
    const lia = new Client(site); await lia.register('cx_lia');
    const p = await open(lia, '', { locale: 'it-IT' });
    await p.waitForSelector('#cx-log');
    await say(p, '/boh');
    await p.locator('#cx-log', { hasText: 'comando sconosciuto' }).waitFor({ timeout: 5000 });
    await p.fill('#cx-text', 'bozza per general');
    await p.locator('#cx-rooms .cx-item', { hasText: 'Dev' }).click();
    await p.waitForFunction(() => document.getElementById('cx-title').textContent === '#Dev Ops');
    assert.equal(await p.inputValue('#cx-text'), '');
    await p.locator('#cx-rooms .cx-item', { hasText: 'General' }).click();
    await p.waitForFunction(() => document.getElementById('cx-title').textContent === '#General');
    assert.equal(await p.inputValue('#cx-text'), 'bozza per general');
    site.db("UPDATE accounts SET banned_until = datetime('now', '+1 day') WHERE username = 'cx_lia'");
    await say(p, 'ciao');
    await p.locator('#cx-log', { hasText: /non puoi scrivere ancora per \d+ minuti/ }).waitFor({ timeout: 5000 });
    await p.context().close();
});

test('old pages come in by themselves with one line for each day, and what arrives while a room opens stays', opts, async () => {
    site.db('DELETE FROM rate_limits');
    for (let i = 0; i < 60; i++) site.db("INSERT INTO transmissions (room_id, username, message, sender_ip) VALUES ('dev', 'mario', ?, '')", ['m' + i]);
    const mario = new Client(site); await mario.register('cx_mario');
    const p = await open(null, '#room/dev');
    for (let i = 0; i < 60 && (await bodies(p)).length < 60; i++) { await p.evaluate(() => { const l = document.getElementById('cx-log'); l.scrollTop = 0; l.dispatchEvent(new Event('scroll')); }); await p.waitForTimeout(200); }
    assert.equal((await bodies(p)).length, 60);
    assert.equal(await p.locator('#cx-log .cx-day').count(), 1);

    await mario.send('lounge', 'prima');
    let answer; const held = new Promise((ok) => { answer = ok; });
    await p.route('**/get_feed.php?room_id=lounge*', async (route) => { const r = await route.fetch(); await held; await route.fulfill({ response: r }); });
    await p.locator('#cx-rooms .cx-item', { hasText: 'Lounge' }).click();
    await p.waitForTimeout(300);
    await mario.send('lounge', 'in mezzo');
    await p.locator('#cx-log', { hasText: 'in mezzo' }).waitFor({ timeout: 10000 });
    answer();
    await p.waitForFunction(() => !document.getElementById('cx-log').textContent.includes('m59'), null, { timeout: 5000 });   // drawn again: the room before is gone
    assert.deepEqual((await bodies(p)).slice(-2), ['prima', 'in mezzo']);
    assert.ok(!(await bodies(p)).includes('m59'));
    await p.context().close();
});

test('polls, reactions, answers with a quote, report and delete work from the menu under a message', opts, async () => {
    site.db('DELETE FROM rate_limits');
    await admin.send('general', '/poll Pizza o sushi? | Pizza | Sushi');
    await admin.send('general', 'un messaggio da citare');
    const ugo = new Client(site); await ugo.register('cx_ugo');
    const p = await open(ugo, '#room/general');
    await p.locator('.chat-choice', { hasText: 'Pizza' }).click();
    await p.waitForSelector('.chat-choice[aria-pressed="true"]:has-text("Pizza")');
    assert.equal(site.db('SELECT COUNT(*) AS n FROM chat_poll_votes')[0].n, 1);
    const quoted = p.locator('#cx-log .m', { hasText: 'un messaggio da citare' }).first();
    await quoted.locator('.chat-more').click();
    await quoted.locator('.chat-actions .chat-chip', { hasText: '👍' }).click();
    await p.waitForSelector('.chat-extras .chat-chip[aria-pressed="true"]');
    await quoted.locator('.chat-more').click();
    await quoted.locator('.chat-actions .chat-chip', { hasText: 'Reply' }).click();
    assert.match(await p.innerText('#cx-replying'), /Reply to root_admin/);
    await say(p, 'risposta');
    await p.locator('#cx-log .m', { hasText: 'risposta' }).locator('.chat-quote').waitFor({ timeout: 6000 });
    await quoted.locator('.chat-more').click();
    await quoted.locator('.chat-actions .chat-chip', { hasText: 'Report' }).click();
    await quoted.locator('.chat-actions .chat-chip', { hasText: 'Reported' }).waitFor();
    assert.equal(site.db("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'segnalazione'")[0].n, 1);
    await p.context().close();

    const a = await open(admin, '#room/general');
    const row = a.locator('#cx-log .m', { hasText: 'un messaggio da citare' }).first();
    await row.locator('.chat-more').click();
    await row.locator('.chat-actions .chat-chip', { hasText: 'Delete' }).click();
    await a.waitForFunction(() => !document.getElementById('cx-log').textContent.includes('un messaggio da citare'));
    assert.match(await a.locator('#cx-log .chat-quote').first().innerText(), /not there|removed|deleted|gone/i);
    assert.deepEqual(a.errors, []);
    await a.context().close();
});

test('private messages: what is being written stays with its person', opts, async () => {
    site.db('DELETE FROM rate_limits');
    const ugo = new Client(site); await ugo.register('ds_ugo');
    for (const n of ['ds_ada', 'ds_cleo']) { await new Client(site).register(n); site.db('INSERT INTO dm_messages (sender_id, recipient_id, body) VALUES (?, ?, ?)', [id(n), id('ds_ugo'), 'ciao']); }
    const p = await open(ugo, '#dm');
    const to = async (n) => { await p.locator('#cx-people .cx-item', { hasText: n }).click(); await p.waitForFunction((x) => document.getElementById('cx-title').textContent === x && document.querySelectorAll('#cx-log .m').length > 0, n); };
    await to('ds_ada');
    await p.fill('#cx-text', 'solo per ada');
    await to('ds_cleo');
    assert.equal(await p.inputValue('#cx-text'), '');
    await p.fill('#cx-text', 'per cleo');
    await to('ds_ada');
    assert.equal(await p.inputValue('#cx-text'), 'solo per ada');
    await p.press('#cx-text', 'Enter');
    await p.waitForFunction(() => document.getElementById('cx-text').value === '');
    await to('ds_cleo');
    assert.equal(await p.inputValue('#cx-text'), 'per cleo');
    assert.deepEqual(site.db('SELECT recipient_id, body FROM dm_messages WHERE sender_id = ?', [id('ds_ugo')]), [{ recipient_id: id('ds_ada'), body: 'solo per ada' }]);
    assert.equal(await p.locator('#cx-log .m.mine .dm-seen').count(), 0);
    await p.context().close();
});

test('private messages: search, "seen", delete my own, block, and the address #dm/<name> works also when the hash changes', opts, async () => {
    site.db('DELETE FROM rate_limits');
    const eva = new Client(site), ivo = new Client(site); await eva.register('cx_eva'); await ivo.register('cx_ivo');
    await eva.post('/api/dm.php', { action: 'send', to: id('cx_ivo'), body: 'ciao ivo' });
    const e = await open(eva, '#dm'), i = await open(ivo, '#dm/cx_eva');
    await i.waitForFunction(() => document.getElementById('cx-title').textContent === 'cx_eva');
    await i.locator('#cx-log .m', { hasText: 'ciao ivo' }).waitFor();
    await e.fill('#cx-search', 'cx_i');
    await e.locator('#cx-people .cx-item', { hasText: 'cx_ivo' }).click();
    assert.match(e.url(), /#dm\/cx_ivo$/);
    await e.locator('#cx-log .m.mine .dm-seen').waitFor({ timeout: 9000 });   // ivo has the conversation in front of him: it is read
    await say(i, 'ciao eva'); await e.locator('#cx-log .m', { hasText: 'ciao eva' }).waitFor({ timeout: 9000 });
    await e.evaluate(() => { location.hash = '#room/dev'; });
    await e.waitForFunction(() => document.getElementById('cx-title').textContent === '#Dev Ops');
    await e.evaluate(() => { location.hash = '#dm/cx_nobody'; });
    await e.locator('#cx-empty', { hasText: 'nobody with that name' }).waitFor();
    await e.evaluate(() => { location.hash = '#dm/cx_ivo'; });
    await e.waitForFunction(() => document.getElementById('cx-title').textContent === 'cx_ivo');
    await e.locator('#cx-log .m.mine', { hasText: 'ciao ivo' }).locator('.dm-del').click();
    await e.locator('#cx-log .m.deleted').waitFor();
    await e.click('#cx-more'); await e.click('#dm-block');
    await e.waitForFunction(() => document.getElementById('cx-form').hidden);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM dm_blocks')[0].n, 1);
    assert.deepEqual([e.errors, i.errors], [[], []]);
    await e.context().close(); await i.context().close();
});

test('on a phone: the list first, a conversation takes the screen, the arrow and the back key of the phone return to the list', opts, async () => {
    const ann = new Client(site); await ann.register('cx_ann');
    const eli = new Client(site); await eli.register('cx_eli');
    await eli.post('/api/dm.php', { action: 'send', to: id('cx_ann'), body: 'ci sei?' });
    const unread = async () => (await ann.get('/api/dm.php?action=unread')).json.unread;
    const m = await open(ann, '', phone);
    assert.equal(await m.evaluate(() => getComputedStyle(document.body).minHeight), '0px', 'no 100vh from scrivania.css: under the address bar of a phone it hides the box to write in');
    await m.waitForSelector('#cx-rooms .cx-item');
    assert.ok(await m.isVisible('.cx-side') && !await m.isVisible('#cx-open'), 'the list comes first');
    await m.waitForSelector('#cx-tab-people .unread-badge');
    assert.equal(await unread(), 1, 'a message in a list that shows its number is not read');
    for (const back of [() => m.goBack(), () => m.tap('#cx-back')]) {
        await m.tap('#cx-rooms .cx-item >> nth=0');
        await m.waitForSelector('#cx-open', { state: 'visible' });
        assert.ok(!await m.isVisible('.cx-side') && !await m.isVisible('.deskbar'), 'the conversation has the whole screen');
        assert.match(m.url(), /#room\//);
        await back();
        await m.waitForSelector('.cx-side', { state: 'visible', timeout: 3000 });
        assert.ok(!await m.isVisible('#cx-open'));
    }
    assert.equal(await unread(), 1);
    await m.tap('#cx-tab-people');
    await m.tap('#cx-people .cx-item');
    await m.waitForSelector('#cx-log .m');
    assert.equal(await unread(), 0, 'now it is in front of the eyes: it is read');
    assert.match(m.url(), /#dm\/cx_eli$/);
    await m.evaluate(() => { location.hash = '#dm'; });
    await m.waitForSelector('.cx-side', { state: 'visible' });
    for (const w of [320, 768]) {
        await m.setViewportSize({ width: w, height: 700 });
        assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at ' + w);
    }
    assert.deepEqual(m.errors, []);
    await m.context().close();
});

test('the page keeps its parts in the page: no old window script, every address from the folder of the page', async () => {
    const js = require('fs').readFileSync(require('path').join(__dirname, '..', 'public/js/chat.js'), 'utf8');
    assert.ok(!/window_manager|getElementById\('win-/.test(js));
    assert.ok(!/fetch\('api\//.test(js) && !/'api\/[a-z_]+\.php/.test(js.replace(/`\$\{API\}/g, '')));
});
