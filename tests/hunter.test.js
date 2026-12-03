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
        assert.match(await r.text(), /"rows":\[\]/);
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
});
