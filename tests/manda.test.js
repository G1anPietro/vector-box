// tests/manda.test.js — files straight from one device to another of the same account: api/device_send.php (who sees whom) and pages/manda.php (two real browsers).
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { startSite, Client } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };
const url = '/api/device_send.php', A = 'a'.repeat(16), B = 'b'.repeat(16), C = 'c'.repeat(16);

let site, ann, bob, browser;
const free = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ } };
before(async () => {
    site = await startSite({ CSP_ENFORCE: 'true' });
    ann = new Client(site); await ann.register('md_ann'); free();
    bob = new Client(site); await bob.register('md_bob'); free();
    if (chromium) browser = await chromium.launch();
});
after(async () => { await browser?.close(); await site.stop(); });
const here = async (c, dev, name = 'Firefox · Linux') => (await c.post(url, { action: 'here', dev, name })).json;

test('the server: only devices of the same account, a message is delivered once', async () => {
    const guest = await new Client(site).init();
    assert.equal((await guest.post(url, { action: 'here', dev: A, name: 'x' })).status, 401);
    assert.equal((await ann.request('POST', url, { body: { action: 'here', dev: A, name: 'x' }, csrf: false })).status, 403);
    assert.equal((await ann.get(url)).status, 405);
    await here(ann, A); await here(bob, C, 'Chrome · Windows');
    assert.deepEqual((await here(ann, B)).devices, [{ dev: A, name: 'Firefox · Linux' }]);
    assert.deepEqual((await here(bob, C)).devices, []);
    assert.equal((await ann.post(url, { action: 'signal', dev: B, to: A, body: 'hello' })).status, 200);
    assert.equal((await bob.post(url, { action: 'signal', dev: C, to: A, body: 'evil' })).status, 404, 'the device of somebody else');
    assert.deepEqual((await here(bob, A)).signals, [], 'the same number on another account hears nothing');
    assert.deepEqual((await here(ann, A)).signals, [{ from: B, body: 'hello' }]);
    assert.deepEqual((await here(ann, A)).signals, []);
    for (const bad of [{ dev: 'x' }, { dev: A, to: 'x', action: 'signal', body: 'x' }, { dev: A, action: 'here' }, { dev: A, to: B, action: 'signal', body: 'x'.repeat(20001) }, { dev: A, to: B, action: 'signal', body: '' }, { dev: [A], action: 'here', name: 'x' }]) assert.equal((await ann.post(url, bad)).status, 400, JSON.stringify(bad).slice(0, 80));

    await ann.post(url, { action: 'bye', dev: B });
    assert.deepEqual((await here(ann, A)).devices, []);
    await here(ann, B);
    await ann.post(url, { action: 'signal', dev: B, to: A, body: 'old' });
    site.db('UPDATE send_signals SET created_at = created_at - 200');
    site.db('UPDATE send_devices SET seen = seen - 60');
    assert.deepEqual([(await here(ann, A)).signals, (await here(ann, A)).devices], [[], []], 'an old message and a closed page are gone');
    site.db('DELETE FROM send_devices');
    free();
});

const device = async (page = '/pages/manda.php', options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, serviceWorkers: 'block', locale: 'en-US', acceptDownloads: true, ...options });
    await ctx.addCookies([...ann.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    const p = await ctx.newPage();
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
    p.got = []; p.on('download', (d) => p.got.push(d));
    await p.goto(site.base + page);
    return p;
};
const until = async (what, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await what()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail('waited too long: ' + what); };
const said = (p, text) => p.locator('.md-move').first().getByText(text).waitFor({ timeout: 40000 });
const close = async (...all) => { for (const p of all) { assert.deepEqual(p.errors, []); await p.goto('about:blank'); await p.context().close(); } };   // left like a person does: the page says goodbye

test('two browsers: several files, one empty and one of 40 MB, arrive as they were; a refusal and a page closed in the middle are said', opts, async () => {
    const one = await device(), two = await device();
    await one.getByRole('button', { name: /^Send to/ }).waitFor();
    assert.ok(await one.locator('#md-alone').isHidden() && await one.getByRole('button', { name: /^Send to/ }).isDisabled(), 'nothing chosen yet');
    const big = Buffer.alloc(40 * 1024 * 1024 + 7, 'talvera-0123456789'), files = [{ name: 'big.bin', mimeType: '', buffer: big }, { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) }, { name: 'perché <b>.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') }];
    await one.setInputFiles('#md-pick', files);
    await one.getByRole('button', { name: /^Send to/ }).click();
    await two.getByRole('button', { name: 'Accept' }).click({ timeout: 40000 }).catch(async (e) => assert.fail(`${e.message}\nsender: ${await one.locator('.md-move').allInnerTexts()}\nreceiver: ${await two.locator('.md-move').allInnerTexts()}`));   // under load it says which side stopped
    await Promise.all([said(one, 'Arrived.'), said(two, 'Arrived.')]);
    await until(() => two.got.length === 3);
    for (const [i, f] of files.entries()) { assert.equal(two.got[i].suggestedFilename().replace(/[<>_]/g, ''), f.name.replace(/[<>]/g, '')); assert.ok(fs.readFileSync(await two.got[i].path()).equals(f.buffer), f.name); }

    await one.setInputFiles('#md-pick', files.slice(1));
    await one.getByRole('button', { name: /^Send to/ }).click();
    await two.getByRole('button', { name: 'Refuse' }).click({ timeout: 40000 });
    await said(one, 'The other device said no.');
    assert.equal(two.got.length, 3);

    await one.setInputFiles('#md-pick', files.slice(1, 2));
    await one.getByRole('button', { name: /^Send to/ }).click();
    await two.getByRole('button', { name: 'Accept' }).waitFor({ timeout: 40000 });
    await close(two);
    await said(one, 'The connection dropped before the end: send it again.');
    assert.equal(site.db('SELECT COUNT(*) AS n FROM send_signals')[0].n, 0, 'nothing is left on the server');
    await close(one);
    free();
});

test('from the File window: the file is already in the list; a phone gets the page whole', opts, async () => {
    const p = await device('/desktop.php', { viewport: { width: 1280, height: 800 } });
    await p.evaluate(() => { fileSystem['~'].children.Desktop.children['note.txt'] = { type: 'file', content: 'ciao' }; saveFileSystem(); });
    await p.locator('.os-icons [data-name="note.txt"]').click({ button: 'right' });
    await p.getByRole('menuitem', { name: 'Send to another device of yours' }).click();
    const w = p.frameLocator('#win-send iframe');
    await w.locator('#md-files li').waitFor();
    assert.deepEqual(await w.locator('#md-files li span').allTextContents(), ['note.txt', '4 B']);
    const phone = await device('/pages/manda.php', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await w.getByRole('button', { name: /^Send to/ }).click({ timeout: 20000 });
    await phone.getByRole('button', { name: 'Accept' }).tap({ timeout: 40000 });
    await said(phone, 'Arrived.');
    await until(() => phone.got.length === 1);
    assert.equal(fs.readFileSync(await phone.got[0].path(), 'utf8'), 'ciao');
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await close(phone, p);
});

test('without an account the page says to log in', async () => {
    const r = await fetch(site.base + '/pages/manda.php?lang=en');
    const t = await r.text();
    assert.equal(r.status, 200);
    assert.ok(t.includes('login.php?next=manda.php') && !t.includes('js/manda.js'));
});
