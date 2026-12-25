// tests/hunter.test.js — admin-only hardware-hunter page: denied to users, empty state, sample file rendered, XSS inert
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client, makeAdmin } = require('./helpers');

test.describe('admin: hunter page', () => {
    let site, admin, ada;
    const page = (c) => fetch(`${site.base}/pages/hunter.php`, { headers: { Cookie: c.cookieHeader() } });
    test.before(async () => {
        site = await startSite({});
        ada = new Client(site); await ada.register('hu_ada');
        admin = await makeAdmin(site, 'hu_admin');
    });
    test.after(async () => { await site.stop(); });

    test('denied to non-admins, open to admin, friendly when there is no file', async () => {
        assert.equal((await fetch(`${site.base}/pages/hunter.php`)).status, 403);
        assert.equal((await page(ada)).status, 403);
        const r = await page(admin);
        assert.equal(r.status, 200);
        const html = await r.text();
        assert.match(html, /"rows":\[\]/);
        assert.doesNotMatch(html, /<[^>]* on[a-z]+=/, 'no inline handlers: the CSP blocks them');
    });

    test('sample results render as data, not markup', async () => {
        const dir = path.join(site.root, 'data', 'hunter');
        fs.mkdirSync(dir, { recursive: true });
        const evil = '<img src=x onerror=alert(1)>';
        fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify([
            { source: 'subito', title: evil, price: 40, currency: 'EUR', url: 'https://example.org/a', location: 'Roma', first_seen: new Date().toISOString(), ddr4_flag: 'yes', query: 'mini pc', category: 'component' },
        ]));
        const html = await (await page(admin)).text();
        assert.ok(!html.includes(evil), 'no raw tag in the page');
        assert.ok(html.includes('\\u003Cimg'), 'title is in the JSON, escaped');
        assert.ok(html.includes('"price":40'));
        assert.ok(html.includes('"category":"component"'));
        assert.ok(fs.readFileSync(path.join(__dirname, '..', 'public/js/hunter.js'), 'utf8').indexOf('innerHTML') === -1);
        fs.writeFileSync(path.join(dir, 'results.json'), '{broken');
        assert.match(await (await page(admin)).text(), /"rows":\[\]/, 'invalid file = empty state');
    });

    test('hide: admin + CSRF only, hidden listing leaves the page, undo brings it back', async () => {
        const dir = path.join(site.root, 'data', 'hunter');
        fs.mkdirSync(dir, { recursive: true });
        const url = 'https://example.org/keep-out';
        fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify([
            { source: 'subito', title: 'Mini PC test', price: 50, currency: 'EUR', url, first_seen: new Date().toISOString(), category: 'minipc', sale: 'fixed' },
        ]));
        assert.equal((await ada.post('/api/hunter_hide.php', { url })).status, 403, 'non-admin refused');
        const noCsrf = await fetch(`${site.base}/api/hunter_hide.php`, { method: 'POST', headers: { Cookie: admin.cookieHeader(), 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
        assert.equal(noCsrf.status, 403, 'CSRF required');
        assert.equal((await admin.post('/api/hunter_hide.php', { url: 'javascript:alert(1)' })).status, 400);
        assert.equal((await admin.post('/api/hunter_hide.php', { url })).status, 200);
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'hidden.json'), 'utf8')), [url]);
        const flags = async () => {
            const html = await (await page(admin)).text();
            const json = html.match(/<script id="hu-data" type="application\/json">(.*?)<\/script>/s)[1];
            return JSON.parse(json).rows.find((r) => r.url === url);
        };
        assert.equal((await flags()).hidden, true, 'removed listing is flagged for the Removed tab');
        assert.equal((await admin.post('/api/hunter_hide.php', { url, hide: false })).status, 200);
        assert.equal((await flags()).hidden, false, 'undo puts it back');
        assert.equal((await admin.post('/api/hunter_hide.php', { url, list: 'saved', on: true })).status, 200);
        assert.equal((await flags()).saved, true, 'saved flag');
        assert.equal((await admin.post('/api/hunter_hide.php', { url, list: 'nope' })).status, 400);
    });

    test('allowed user: home card, own hidden/saved lists isolated from the admin; revoke closes it', async () => {
        const dir = path.join(site.root, 'data', 'hunter');
        fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify([
            { source: 'subito', title: 'One', price: 10, url: 'https://example.org/one', category: 'minipc' },
            { source: 'subito', title: 'Two', price: 11, url: 'https://example.org/two', category: 'minipc' },
        ]));
        fs.writeFileSync(path.join(dir, 'hidden.json'), JSON.stringify(['https://example.org/one']));   // the admin's
        fs.writeFileSync(path.join(dir, 'saved.json'), '[]');
        const home = async () => (await fetch(`${site.base}/index.php`, { headers: { Cookie: ada.cookieHeader() } })).text();
        assert.ok(!(await home()).includes('pages/hunter.php'), 'no card before the grant');
        assert.equal((await ada.post('/api/hunter_hide.php', { url: 'https://example.org/two' })).status, 403, 'no permission, no write');
        site.db("UPDATE accounts SET can_use_hunter = 1 WHERE username = 'hu_ada'");
        assert.ok((await home()).includes('pages/hunter.php'), 'card after the grant');
        const rows = async (c) => {
            const html = await (await page(c)).text();
            return Object.fromEntries(JSON.parse(html.match(/<script id="hu-data" type="application\/json">(.*?)<\/script>/s)[1]).rows.map((r) => [r.title, r]));
        };
        let a = await rows(ada);
        assert.equal(a.One.hidden, false, "the admin's hidden list is not hers");
        assert.equal((await ada.post('/api/hunter_hide.php', { url: 'https://example.org/two' })).status, 200);
        assert.equal((await ada.post('/api/hunter_hide.php', { url: 'https://example.org/one', list: 'saved', on: true })).status, 200);
        a = await rows(ada);
        assert.equal(a.Two.hidden, true); assert.equal(a.One.saved, true);
        const adm = await rows(admin);
        assert.equal(adm.Two.hidden, false, 'her hide does not reach the admin');
        assert.equal(adm.One.saved, false, 'her save does not reach the admin');
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'hidden.json'), 'utf8')), ['https://example.org/one'], "admin's file untouched");
        site.db("UPDATE accounts SET can_use_hunter = 0 WHERE username = 'hu_ada'");
        assert.equal((await page(ada)).status, 403);
        assert.equal((await ada.post('/api/hunter_hide.php', { url: 'https://example.org/two', on: false })).status, 403);
    });
});
