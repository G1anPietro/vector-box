// tests/pagina-it.test.js — the Italian copy of the game pages for search engines (pages/pagina-it.php), the terms draft, the nginx headers
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite } = require('./helpers');
const PUB = path.join(__dirname, '..', 'public');

let site;
test.before(async () => { site = await startSite({ CSP_ENFORCE: 'true' }); });
test.after(() => site.stop());
const get = (u) => fetch(site.base + u);

test('every game page of the sitemap comes out in Italian, with the English text kept for the language switch', async () => {
    const map = await (await get('/sitemap.php')).text();
    const pages = [...map.matchAll(/\/pages\/([a-z0-9]+)\.html</g)].map((m) => m[1]);
    assert.ok(pages.length > 40);
    const titles = new Set();
    for (const p of new Set(pages)) {
        const r = await get(`/pages/pagina-it.php?p=${p}`), html = await r.text();
        assert.equal(r.status, 200, p);
        const en = fs.readFileSync(path.join(PUB, 'pages', p + '.html'), 'utf8');
        const title = /<title[^>]*>([^<]*)</.exec(html)[1], desc = /name="description"[^>]*? content="([^"]*)"/.exec(html)[1];
        assert.match(html, /<html lang="it"/, p);
        assert.notEqual(desc, /name="description"[^>]*? content="([^"]*)"/.exec(en)[1], p);
        assert.ok(desc.length >= 60, p); assert.match(title, / — Talvera · vector-box$/, p);
        assert.ok(html.includes(`<link rel="canonical" href="https://talvera.site/pages/${p}.html?lang=it">`), p);
        assert.equal(/data-i18n-en="([^"]*)"/.exec(html)[1], /<title[^>]*>([^<]*)</.exec(en)[1].replace(/"/g, '&quot;'), p);
        assert.equal(html.slice(html.indexOf('<body')).replace(/<h1.*?<\/h1>/, ''), en.slice(en.indexOf('<body')).replace(/<h1.*?<\/h1>/, ''), p + ': nothing else changes');
        titles.add(title);
    }
    assert.equal(titles.size, new Set(pages).size, 'no two pages with the same title');
});

test('only pages of the list are read', async () => {
    for (const p of ['../../.env', 'poker', 'giochi', '', '../index']) assert.equal((await get('/pages/pagina-it.php?p=' + encodeURIComponent(p))).status, 404, p);
});

test('the CSP written for nginx (docs/DEPLOY.md) is the one the PHP pages send', async () => {
    const nginx = /add_header Content-Security-Policy "([^"]*)"/.exec(fs.readFileSync(path.join(__dirname, '../docs/DEPLOY.md'), 'utf8'))[1];
    assert.equal((await get('/pages/pagina-it.php?p=tris')).headers.get('content-security-policy'), nginx);
});

test('terms of use: a draft is noindex and nobody links to it', async () => {
    assert.match(fs.readFileSync(path.join(PUB, 'includes/termini.php'), 'utf8'), /const TERMS_DRAFT = (true|false);/);
    const draft = /TERMS_DRAFT = true/.test(fs.readFileSync(path.join(PUB, 'includes/termini.php'), 'utf8'));
    for (const lang of ['it', 'en']) {
        const html = await (await get('/pages/termini.php?lang=' + lang)).text();
        assert.equal(/name="robots" content="noindex"/.test(html), draft);
        for (const p of ['/', '/pages/privacy.php', '/pages/giochi.php']) assert.equal((await (await get(p + '?lang=' + lang)).text()).includes('termini.php'), !draft, p);
    }
});
