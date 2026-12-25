// tests/posta-schermo.test.js — the mail page in a real browser: no text is lost on a slow or broken network or with two tabs, the chosen
// sender stays, the list acts on whole conversations, a very long message leaves even when the page closes
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

test.describe('mail page', { skip: !chromium && 'Playwright missing' }, () => {
    let site, bob, browser, ctx, from;
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await wait(100); } assert.fail('never: ' + what); };
    const drafts = () => site.db("SELECT id, to_addr, bcc_addr, subject, body FROM mail_inbox WHERE folder = 'draft' ORDER BY id");
    const got = (subject) => site.db("SELECT from_addr, length(body) n FROM mail_inbox WHERE folder = 'inbox' AND subject = ?", [subject]);
    const draft = (subject, body, more = {}) => bob.post('/api/webmail.php', { action: 'save_draft', id: 0, from_id: from, to: 'capo@talvera.site', cc: '', bcc: '', subject, body, ...more });
    const isPost = (action) => (q) => q.method() === 'POST' && (q.postData() || '').includes(`"action":"${action}"`);
    async function open(folder = 'inbox', keep = true) {
        const p = await ctx.newPage();
        if (keep) await p.route((u) => !String(u).startsWith(site.base), (r) => r.abort());   // a request made while the page closes is lost when routes are on
        await p.clock.install();
        await p.goto(site.base + '/pages/mail.php'); await p.waitForFunction(() => document.querySelector('#wm-from option'));
        if (folder !== 'inbox') { await p.click(`.wm-folder[data-folder="${folder}"]`); await p.waitForSelector('.wm-row'); }
        return p;
    }
    const write = async (p, v) => { await p.click('.wm-compose-rail'); await p.waitForSelector('#wm-win:not([hidden])'); for (const k in v) await p.fill('#wm-' + k, v[k]); };

    test.before(async () => {
        site = await startSite({ MAIL_DRIVER: 'log', MAIL_DOMAIN: 'talvera.site' });
        const admin = await makeAdmin(site, 'capo'); site.db('DELETE FROM rate_limits');
        bob = new Client(site); await bob.register('bob');
        for (const [local, username] of [['info', 'bob'], ['bob', 'bob'], ['capo', 'capo']]) await admin.post('/api/webmail.php', { action: 'create_address', local, username });
        from = (await bob.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        browser = await chromium.launch(); ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
        await ctx.addCookies([...bob.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    });
    test.after(async () => { if (browser) await browser.close(); if (site) await site.stop(); });
    test.beforeEach(() => { site.db('DELETE FROM mail_inbox'); site.db('DELETE FROM rate_limits'); });

    test('the chosen sender stays while the page looks for new mail', async () => {
        const p = await open();
        await write(p, { to: 'capo@talvera.site', subject: 'Mittente', body: 'ciao' });
        await p.selectOption('#wm-from', { index: 1 });
        const seen = p.waitForResponse((r) => r.url().includes('action=boot'));
        await p.clock.runFor(61000); await seen; await wait(200);
        assert.equal(await p.evaluate(() => document.querySelector('#wm-from').selectedOptions[0].textContent), 'bob@talvera.site');
        await p.click('#wm-send'); await p.waitForSelector('#wm-undo:not([hidden])'); await p.clock.runFor(10500);
        await until('delivered', () => got('Mittente').length === 1);
        assert.equal(got('Mittente')[0].from_addr, 'bob@talvera.site');
        await until('no draft left', () => drafts().length === 0);
        await p.click('.wm-compose-rail');
        assert.equal(await p.evaluate(() => document.querySelector('#wm-from').selectedOptions[0].textContent), 'info@talvera.site', 'a new message starts from the first one again');
        await p.close();
    });

    test('a draft on a slow network: nothing opens before its text, closing changes nothing; a failed reading says so', async () => {
        await draft('Lettera', 'tre pagine', { bcc: 'info@talvera.site' });
        const before = drafts(), p = await open('draft');
        await p.route('**/api/webmail.php?action=get&id=*', async (r) => { await wait(800); await r.continue().catch(() => {}); });
        await p.click('.wm-row'); await wait(100); await p.keyboard.press('Escape');
        assert.equal(await p.isVisible('#wm-win'), false);
        await p.waitForSelector('#wm-win:not([hidden])');
        assert.deepEqual([await p.inputValue('#wm-body'), await p.inputValue('#wm-bcc')], ['tre pagine', 'info@talvera.site']);
        await p.keyboard.press('Escape'); await p.waitForSelector('#wm-win', { state: 'hidden' });
        assert.deepEqual(drafts(), before);
        // while a draft is on its way I start something else: the draft must not land in it
        await p.click('.wm-row'); await p.click('.wm-compose-rail'); await p.fill('#wm-body', 'altro'); await wait(1200);
        assert.equal(await p.inputValue('#wm-body'), 'altro');
        await p.keyboard.press('Escape'); await p.waitForSelector('#wm-win', { state: 'hidden' });
        assert.deepEqual(drafts().map((d) => d.body), ['tre pagine', 'altro']);
        await p.unroute('**/api/webmail.php?action=get&id=*');
        await p.route('**/api/webmail.php?action=get&id=*', (r) => r.fulfill({ status: 500, body: '{}' }));
        await p.click('.wm-row'); await until('an error is shown', async () => (await p.textContent('#wm-note')).length > 2);
        assert.equal(await p.isVisible('#wm-win'), false);
        assert.equal(drafts().length, 2);
        await p.close();
    });

    test('no network: closing or sending keeps the window and the text; back online it is saved once', async () => {
        const p = await open();
        await write(p, { to: 'capo@talvera.site', subject: 'Offline', body: 'importante' });
        await ctx.setOffline(true);
        await p.keyboard.press('Escape'); await until('the failure is shown', async () => /non salvata|not saved/i.test(await p.textContent('#wm-win-msg')));
        assert.equal(await p.inputValue('#wm-body'), 'importante'); assert.equal(await p.isVisible('#wm-win'), true);
        await p.click('#wm-send'); await until('not sent', async () => /non inviato|not sent/i.test(await p.textContent('#wm-win-msg')));
        assert.equal(await p.isVisible('#wm-win'), true);
        await ctx.setOffline(false);
        await p.keyboard.press('Escape'); await p.waitForSelector('#wm-win', { state: 'hidden' });
        assert.deepEqual(drafts().map((d) => d.body), ['importante']);
        await p.close();
    });

    test('slow saves: typing goes on and nothing is lost nor doubled; "Compose" over an open message keeps the first', async () => {
        const p = await open();
        await p.route('**/api/webmail.php', async (r) => { if (isPost('save_draft')(r.request())) await wait(600); await r.continue().catch(() => {}); });
        await write(p, { subject: 'Lenta', body: 'uno' });
        await p.clock.runFor(5100); await p.fill('#wm-body', 'uno due'); await p.clock.runFor(5100); await p.fill('#wm-body', 'uno due tre');
        await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForSelector('#wm-win', { state: 'hidden' });
        assert.deepEqual(drafts().map((d) => d.body), ['uno due tre']);
        await write(p, { subject: 'Prima', body: 'testo mai salvato' });
        await p.click('.wm-compose-rail'); await until('a new empty message', async () => await p.inputValue('#wm-subject') === '');
        assert.deepEqual(drafts().map((d) => d.body), ['uno due tre', 'testo mai salvato']);
        await p.close();
    });

    test('two tabs on the same draft: both texts are kept; a tab that changed nothing writes nothing', async () => {
        await draft('Schede', 'inizio');
        const a = await open('draft'), b = await open('draft');
        for (const p of [a, b]) { await p.click('.wm-row'); await p.waitForSelector('#wm-win:not([hidden])'); }
        await a.fill('#wm-body', 'dalla prima'); await a.keyboard.press('Escape'); await a.waitForSelector('#wm-win', { state: 'hidden' });
        await b.fill('#wm-body', 'dalla seconda'); await b.keyboard.press('Escape'); await b.waitForSelector('#wm-win', { state: 'hidden' });
        assert.deepEqual(drafts().map((d) => d.body), ['dalla prima', 'dalla seconda']);
        await a.close(); await b.close();
    });

    test('the page closes: the open message is in the drafts; a sent one leaves, also when it is longer than 64 KB', async () => {
        let p = await open('inbox', false);
        await write(p, { subject: 'Aperta', body: 'non finita' }); await wait(300); await p.goto('about:blank');
        await until('saved on the way out', () => drafts().some((d) => d.body === 'non finita'));
        await p.close();
        for (const [subject, body] of [['Corta', 'x'], ['Lunga', 'è'.repeat(45000)]]) {
            p = await open('inbox', false); await write(p, { to: 'capo@talvera.site', subject, body });
            await p.click('#wm-send'); await p.waitForSelector('#wm-win', { state: 'hidden' }); await wait(300); await p.goto('about:blank');
            await until(subject + ' delivered', () => got(subject).length === 1);
            assert.equal(got(subject)[0].n, body.length);
            await until('its draft is gone', () => !drafts().some((d) => d.subject === subject));
            await p.close();
        }
    });

    test('the list: read, label and trash work on the whole conversation', async () => {
        const id = site.db("SELECT id FROM accounts WHERE username = 'bob'")[0].id;
        for (let i = 1; i <= 4; i++) site.db("INSERT INTO mail_inbox (account_id, folder, from_addr, to_addr, subject, body, created_at) VALUES (?, 'inbox', 'zio@example.com', 'bob@talvera.site', ?, 'm', ?)", [id, (i > 1 ? 'Re: ' : '') + 'Cena', i]);
        const p = await open(); await p.waitForSelector('.wm-row');
        const count = (where) => site.db(`SELECT COUNT(*) n FROM mail_inbox WHERE ${where}`)[0].n;
        await p.click('.wm-row .wm-av'); await p.click('[data-bulk="read"]'); await until('all read', () => count('is_read = 0') === 0);
        await p.waitForSelector('.wm-row:not(.unread)');
        await p.click('.wm-row .wm-av'); await p.selectOption('#wm-bulk .wm-label', 'work'); await until('all labelled', () => count("label = 'work'") === 4);
        await wait(300); await p.click('.wm-row .wm-av'); await p.click('[data-bulk="trash"]'); await until('all in the trash', () => count("folder = 'trash'") === 4);
        await until('empty list', async () => await p.locator('.wm-row').count() === 0);
        await p.close();
    });
});
