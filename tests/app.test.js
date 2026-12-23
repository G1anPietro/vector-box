// tests/app.test.js — pages/app.php, the download page of the Android app
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('the page gives a real APK with its version, in both languages, and stays out of search engines', async () => {
    for (const [lang, word] of [['it', 'Scarica l’app'], ['en', 'Download the app']]) {
        const r = await fetch(`${site.base}/pages/app.php?lang=${lang}`), html = await r.text();
        assert.equal(r.status, 200);
        assert.match(r.headers.get('x-robots-tag'), /noindex/);
        const [, href, name] = /href="\.\.(\/assets\/app\/talvera\.apk\?v=\d+)" download="([^"]+)"/.exec(html);
        assert.ok(html.includes(word), lang);
        assert.match(name, /^talvera-\d+\.\d+\.\d+\.apk$/);
        const apk = Buffer.from(await (await fetch(site.base + href)).arrayBuffer());
        assert.equal(apk.subarray(0, 2).toString(), 'PK');
        assert.ok(apk.length > 1e6);
    }
    assert.ok(!(await (await fetch(site.base + '/sitemap.php')).text()).includes('app.php'));
});
