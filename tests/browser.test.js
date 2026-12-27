// tests/browser.test.js — the browser of the desktop (pages/browser.php, js/browser.js): what an address becomes, who may frame other sites, back and forward,
// bookmarks and history, a desktop inside the browser inside the desktop. No test asks anything to the network: every other site is a page made here.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { understand, search, frameOf, refuses } = require('../public/js/browser.js');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };
const OWN = 'https://talvera.test';

let site, browser;
before(async () => { site = await startSite({ CSP_ENFORCE: 'true' }); if (chromium) browser = await chromium.launch(); });
after(async () => { await browser?.close(); await site.stop(); });
const open = async (page = '/pages/browser.php', options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', reducedMotion: 'reduce', ...options })).newPage();
    p.errors = []; p.outside = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.context().route((u) => u.origin !== site.base, (r) => {
        p.outside.push(r.request().url());
        return r.fulfill({ contentType: 'text/html', body: `<title>x</title><h1>${new URL(r.request().url()).pathname}</h1><a href="/second">second</a> <a target="_top" href="/top">top</a>` });
    });
    await p.goto(site.base + page);
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
const go = async (p, text) => { await p.fill('#br-where', text); await p.press('#br-where', 'Enter'); };
const inside = (p) => p.frameLocator('#br-view iframe').locator('h1');

test('what is typed: addresses, words, and what is never opened', () => {
    for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<b>x', 'blob:https://a.b/c', 'file:///etc/passwd', 'view-source:https://a.b', 'ftp://a.b/c', 'mailto:a@b.c', 'https://']) {
        assert.equal(understand(bad, OWN).address, undefined, bad);
    }
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'blob:https://a.b/c', 'file:///etc/passwd', 'ftp://a.b/c']) assert.ok(understand(bad, OWN).bad, bad);
    for (const [typed, address] of [
        ['example.org', 'https://example.org/'], ['http://example.org/a?b=c', 'https://example.org/a?b=c'], ['example.org:8443/x', 'https://example.org:8443/x'],
        ['perché.it', 'https://xn--perch-fsa.it/'], ['https://bank.com@somebody.org/', 'https://somebody.org/'], ['/pages/giochi.php', OWN + '/pages/giochi.php'],
        ['//example.org', undefined], ['127.0.0.1', 'https://127.0.0.1/'],
    ]) assert.equal(understand(typed, OWN).address, address, typed);
    for (const words of ['matryoshka doll', 'cos’è un browser?', 'hello', '3.14']) assert.equal(understand(words, OWN).words, words);
    assert.equal(search('a & b', 'wiki', 'it'), 'https://it.wikipedia.org/w/index.php?search=a%20%26%20b');
    assert.equal(search('x', 'wiby', 'it'), 'https://wiby.me/?q=x');
});

test('the frame: YouTube is its player, a year is the archive, and who refuses is known', () => {
    for (const a of ['https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3', 'https://youtu.be/jNQXAC9IVRw', 'https://m.youtube.com/shorts/jNQXAC9IVRw']) assert.equal(frameOf(a, '', OWN), 'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw');
    assert.equal(frameOf('https://www.youtube.com/watch?v=../../x', '', OWN), 'https://www.youtube.com/watch?v=../../x');
    assert.equal(frameOf('https://example.org/', '1999', OWN), 'https://web.archive.org/web/1999/https://example.org/');
    assert.equal(frameOf(OWN + '/desktop.php', '1999', OWN), OWN + '/desktop.php', 'our pages have no past');
    for (const a of ['https://google.it/', 'https://www.google.co.uk/', 'https://github.com/x', 'https://www.youtube.com/']) assert.ok(refuses(a, '', OWN), a);
    for (const a of ['https://it.wikipedia.org/', 'https://notgoogle.com/', 'https://box.com/', 'https://youtu.be/jNQXAC9IVRw']) assert.ok(!refuses(a, '', OWN), a);
    assert.ok(!refuses('https://google.com/', '1999', OWN));
});

test('only the page of the browser may frame other sites', async () => {
    const frames = async (path) => /frame-src ([^;]*)/.exec((await fetch(site.base + path)).headers.get('content-security-policy'))[1].split(' ');
    assert.ok((await frames('/pages/browser.php')).includes('https:'));
    for (const other of ['/desktop.php', '/index.php', '/pages/giochi.php', '/pages/chat.php']) assert.ok(!(await frames(other)).includes('https:'), other);
});

test('opening the page asks nothing to anybody; a site opens in a closed frame; back and forward, also inside the site', opts, async () => {
    const p = await open();
    await p.waitForTimeout(300);
    assert.deepEqual(p.outside, []);
    await go(p, 'javascript:document.title="broken"');
    assert.match(await p.textContent('#br-note'), /only web addresses/);
    assert.notEqual(await p.title(), 'broken');
    await go(p, 'example.org/first');
    await inside(p).filter({ hasText: '/first' }).waitFor();
    const f = p.locator('#br-view iframe');
    assert.equal(await f.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');
    assert.equal(await f.getAttribute('referrerpolicy'), 'no-referrer');
    assert.equal(await f.getAttribute('allow'), null);
    assert.equal(await p.getAttribute('#br-out', 'href'), 'https://example.org/first');

    await p.frameLocator('#br-view iframe').getByText('top').click();   // a site cannot take the page away
    await p.waitForTimeout(200);
    assert.match(p.url(), /browser\.php/);
    await p.frameLocator('#br-view iframe').getByText('second').click();
    await inside(p).filter({ hasText: '/second' }).waitFor();
    await p.locator('#br-note', { hasText: 'You followed a link' }).waitFor();
    await p.click('#br-back');
    await inside(p).filter({ hasText: '/first' }).waitFor();
    await p.click('#br-back');
    assert.ok(await p.isVisible('#br-start'));
    assert.ok(await p.isDisabled('#br-back'));
    await p.click('#br-ahead');
    await inside(p).filter({ hasText: '/first' }).waitFor();

    // words, the time machine, a site that refuses
    await go(p, 'two words');
    await inside(p).filter({ hasText: '/w/index.php' }).waitFor();
    assert.ok(p.outside.includes('https://en.wikipedia.org/w/index.php?search=two%20words'));
    const before = p.outside.length;
    await go(p, 'google.com');
    assert.match(await p.textContent('#br-no'), /google\.com/);
    assert.equal(p.outside.length, before, 'not even asked');
    await p.click('#br-old');
    await inside(p).filter({ hasText: '/web/2005/https://google.com/' }).waitFor();
    assert.equal(await p.inputValue('#br-year'), '2005');
    await p.selectOption('#br-year', '1999');
    await inside(p).filter({ hasText: '/web/1999/https://google.com/' }).waitFor();
    await end(p);
});

test('bookmarks, history and the closed notes stay in this browser and can be cleared', opts, async () => {
    const p = await open(), sent = [];
    p.on('request', (r) => { if (r.url().startsWith(site.base) && r.method() !== 'GET') sent.push(r.url()); });
    await go(p, 'example.org');
    await inside(p).waitFor();
    await p.click('#br-star');
    assert.equal(await p.getAttribute('#br-star', 'aria-pressed'), 'true');
    await p.click('#br-note-x');
    await p.reload();
    assert.equal(await p.innerText('#br-marks li'), 'example.org');
    await p.click('#br-past li button');
    await inside(p).waitFor();
    assert.ok(await p.isHidden('#br-note'), 'closed once, closed for good');
    await p.click('#br-home');
    await p.click('#br-forget');
    assert.ok(await p.isHidden('#br-past'));
    assert.deepEqual(await p.evaluate(() => { const m = JSON.parse(localStorage.vb_browser); return [m.marks.length, m.past.length]; }), [1, 0]);
    assert.deepEqual(sent, []);
    await end(p);
});

test('a desktop in the browser of the desktop: three dolls, then it stops; the desktop outside keeps its windows', opts, async () => {
    const p = await open('/desktop.php');
    await p.click('.os-icons [data-open="win-browser"]');
    const mine = await p.evaluate(() => localStorage.getItem('win_state_win-browser'));
    const child = async (f, re) => { for (let i = 0; i < 100; i++) { const c = f.childFrames().find((x) => re.test(x.url())); if (c) return c; await p.waitForTimeout(50); } throw new Error('no frame ' + re); };
    let desk = p.mainFrame();
    for (let i = 1; i <= 4; i++) {
        const w = await child(desk, /browser\.php/);
        await w.locator('#br-start').waitFor();
        await w.waitForFunction(() => window.vbBrowser);
        await w.evaluate(() => document.querySelector('[data-go="/desktop.php"]').click());
        if (i === 4) { assert.match(await w.innerText('#br-no'), /smallest doll/); assert.equal(w.childFrames().length, 0); break; }
        desk = await child(w, /desktop\.php/);
        await desk.waitForFunction(() => window.openWindow && window.vbFitWindows);
        await desk.evaluate(() => openWindow('win-browser'));
    }
    assert.equal(await p.evaluate(() => localStorage.getItem('win_state_win-browser')), mine);
    assert.deepEqual(p.outside, []);
    await end(p);
});

test('on a phone and in 1999 the browser fits the screen, and 1999 starts from its year', opts, async () => {
    const p = await open('/pages/browser.php', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    assert.ok(await p.evaluate(() => document.querySelector('#br').getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await p.isVisible('#br-out'));
    await end(p);
    const d = await open('/desktop.php');
    await d.evaluate(() => VBRetro.set(true));
    await d.evaluate(() => openWindow('win-browser'));
    const w = d.frameLocator('#win-browser iframe');
    await w.locator('.br-tm').waitFor();
    assert.equal(await w.locator('#br-year').inputValue(), '1999');
    await w.locator('#br-where').fill('example.org'); await w.locator('#br-where').press('Enter');
    await w.frameLocator('#br-view iframe').locator('h1', { hasText: '/web/1999/https://example.org/' }).waitFor();
    await end(d);
});
