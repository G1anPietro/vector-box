// tests/reader-schermo.test.js — the book reader in a real browser, with a small stand-in for epub.js (no request leaves this computer):
// a slow book never lands on the next one, the keys work in the text and on the buttons, a failed download says so, the last page is 100%
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

// only what reader.js uses of epub.js: five pages, the text in a frame of its own
const STAND_IN = `window.TURNS = 0;
window.ePub = (buf) => {
    const name = new TextDecoder().decode(new Uint8Array(buf).slice(4, 5)), on = {}, hooks = []; let n = 1, box;
    const loc = () => ({ start: { cfi: 'epubcfi(' + name + '-' + n + ')', percentage: (n - 1) / 5 }, atEnd: n === 5 });
    const go = (d) => { window.TURNS++; n = Math.min(5, Math.max(1, n + d)); (on.relocated || []).forEach((f) => f(loc())); };
    const book = { spine: { hooks: { content: { register() {} } } }, ready: Promise.resolve(), loaded: { navigation: Promise.resolve({ toc: [] }) }, navigation: { toc: [] },
        locations: { total: 0, generate: async () => { book.locations.total = 5; }, cfiFromLocation: (i) => 'epubcfi(' + name + '-' + (i + 1) + ')', locationFromCfi: () => n - 1, percentageFromCfi: () => (n - 1) / 5 },
        renderTo(id) {
            box = document.createElement('iframe'); box.className = 'stand-in'; box.title = name; document.getElementById(id).append(box);
            return { themes: { fontSize() {} }, on(e, f) { (on[e] = on[e] || []).push(f); }, hooks: { content: { register(f) { hooks.push(f); } } }, annotations: { add() {}, highlight() {}, remove() {} },
                async display(c) { const m = /-(\\d+)\\)/.exec(c || ''); if (m) n = +m[1]; box.contentDocument.body.innerHTML = '<p tabindex="0">text of ' + name + '</p>'; hooks.forEach((f) => f({ document: box.contentDocument })); },
                currentLocation: loc, getContents: () => [], resize() {}, spread() {}, destroy() { box.remove(); }, next() { go(1); }, prev() { go(-1); } };
        } };
    return book;
};`;

test.describe('reader page', { skip: !chromium && 'Playwright missing' }, () => {
    let site, u, browser, p, ids;
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await wait(100); } assert.fail('never: ' + what); };
    const open = (title) => p.evaluate((t) => { VBReaderCtx.openBook(VBReaderCtx.books.find((b) => b.title === t)); }, title);
    const shown = () => p.evaluate(() => [...document.querySelectorAll('.stand-in')].map((e) => e.title).join());
    const place = (t) => (site.db('SELECT cfi_or_page, percentage FROM reading_progress WHERE book_id = ?', [ids[t]])[0] || {});
    const close = async () => { await p.click('#close-viewer-btn'); await wait(300); };

    test.before(async () => {
        site = await startSite(); u = new Client(site); await u.register('lettore');
        site.db("UPDATE accounts SET can_read_books = 1 WHERE username = 'lettore'");
        ids = {};
        for (const t of ['A', 'B', 'C', 'D']) ids[t] = site.db("INSERT INTO books (title, author, format, file_path, file_size, meta_checked) VALUES (?, 'X', ?, '/n', 10, 1) RETURNING id", [t, t === 'D' ? 'pdf' : 'epub'])[0].id;
        await u.post('/api/progress.php', { book_id: ids.B, cfi_or_page: 'epubcfi(B-3)', percentage: 40 });
        browser = await chromium.launch();
        const ctx = await browser.newContext({ viewport: { width: 1000, height: 750 }, serviceWorkers: 'block' });
        await ctx.addCookies([...u.cookies].map(([name, value]) => ({ name, value, url: site.base })));
        p = await ctx.newPage();
        await p.route('**/*', async (r) => {
            const url = r.request().url();
            if (!url.startsWith(site.base)) return r.abort();   // the reader needs nothing from other sites
            if (/vendor\/epub/.test(url)) return r.fulfill({ contentType: 'text/javascript', body: STAND_IN });
            if (/pages\/reader\.php/.test(url)) { const res = await r.fetch(); return r.fulfill({ response: res, body: (await res.text()).replace(/ integrity="[^"]*"/g, ''), headers: { ...res.headers(), 'content-security-policy': '' } }); }
            const m = /action=stream&id=(\d+)/.exec(url);
            if (!m) return r.continue();
            if (+m[1] === ids.C) return r.fulfill({ status: 503, body: 'no' });
            if (+m[1] === ids.A) await wait(1500);
            return r.fulfill({ body: Buffer.from('PK\x03\x04' + (+m[1] === ids.A ? 'A' : 'B') + 'x'.repeat(50)) }).catch(() => {});
        });
        await p.goto(site.base + '/pages/reader.php'); await p.waitForSelector('.book-card');
    });
    test.after(async () => { if (browser) await browser.close(); if (site) await site.stop(); });

    test('a slow book left behind does not appear in the next one nor move its place', async () => {
        await open('A'); await wait(200); await close(); await open('B');
        await until('B is open', async () => await shown() === 'B');
        await wait(2000);
        assert.equal(await shown(), 'B');
        await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('ArrowRight');
        await until('the place of B is saved', () => place('B').cfi_or_page === 'epubcfi(B-4)');
        assert.equal(place('A').cfi_or_page, undefined);
        await close();
    });

    test('keys: they turn the page from inside the text too; the space bar presses the button with the focus; the last page is 100%', async () => {
        await open('B'); await until('B is open', async () => await shown() === 'B'); await wait(200);
        await p.evaluate(() => { window.TURNS = 0; });
        await p.focus('#settings-btn'); await p.keyboard.press('Space');
        assert.equal(await p.getAttribute('#settings-btn', 'aria-expanded'), 'true'); assert.equal(await p.evaluate(() => TURNS), 0);
        await p.keyboard.press('Escape');
        await p.frameLocator('.stand-in').locator('p').focus(); await p.keyboard.press('ArrowLeft'); await p.keyboard.press(' '); await p.keyboard.press('ArrowRight');
        assert.equal(await p.evaluate(() => TURNS), 3);
        await until('100% on the last page', () => place('B').cfi_or_page === 'epubcfi(B-5)' && place('B').percentage === 100);
        await close();
    });

    test('a book that does not arrive says so', async () => {
        const said = () => p.evaluate(() => { const t = [...document.querySelectorAll('[id*=toast]')].find((e) => !e.hidden); return t ? t.textContent : ''; });
        for (const t of ['C', 'D']) {   // D: a PDF without pdf.js
            await open(t); await until(t + ': a message', async () => /Non riesco ad aprire il libro/.test(await said()));
            await close(); await p.evaluate(() => { document.querySelectorAll('[id*=toast]').forEach((e) => { e.hidden = true; }); });
        }
    });
});
