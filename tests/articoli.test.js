// tests/articoli.test.js — the articles section: index and every article answer 200 in IT and EN, the draft note and noindex
// are there while ARTICLES_DRAFT is true, and nothing about the articles is in the sitemap (or linked from the home) until it is switched off.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite } = require('./helpers');

const inc = fs.readFileSync(path.join(__dirname, '../public/includes/articoli.php'), 'utf8');
const SLUGS = [...inc.matchAll(/'([a-z0-9-]+)'(?=[,\]])/g)].map((m) => m[1]).filter((s) => fs.existsSync(path.join(__dirname, '../public/includes/articoli', s + '.php')));
const DRAFT = /const ARTICLES_DRAFT = true;/.test(inc);

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('six articles exist', () => assert.equal(SLUGS.length, 6));

for (const lang of ['it', 'en']) {
    test(`index and articles answer 200 in ${lang}`, async () => {
        const idx = await fetch(`${site.base}/pages/articoli.php?lang=${lang}`);
        assert.equal(idx.status, 200);
        const html = await idx.text();
        for (const s of SLUGS) assert.match(html, new RegExp(`articolo\\.php\\?slug=${s}"`));
        for (const s of SLUGS) {
            const res = await fetch(`${site.base}/pages/articolo.php?slug=${s}&lang=${lang}`);
            assert.equal(res.status, 200, s);
            const page = await res.text();
            assert.match(page, new RegExp(`<html lang="${lang}"`));
            assert.match(page, /<h1>[^<]+<\/h1>/);
            assert.match(page, /<link rel="canonical" href="[^"]+articolo\.php\?slug=/);
            assert.match(page, /hreflang="x-default"/);
            assert.match(page, /"@type":"Article"/);
            const words = page.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
            assert.ok(words > 750, `${s} ${lang}: only ${words} words`);
            if (DRAFT) {
                assert.match(page, /<meta name="robots" content="noindex">/);
                assert.match(page, /class="draft-note"/);
                assert.equal(res.headers.get('x-robots-tag'), 'noindex');
            }
        }
    });
}

test('unknown slug is a 404', async () => {
    assert.equal((await fetch(`${site.base}/pages/articolo.php?slug=nope`)).status, 404);
    assert.equal((await fetch(`${site.base}/pages/articolo.php?slug=../x`)).status, 404);
});

test('while draft: not in the sitemap and not linked from the home', async (t) => {
    if (!DRAFT) return t.skip('ARTICLES_DRAFT is false');
    const map = await (await fetch(`${site.base}/sitemap.php`)).text();
    assert.doesNotMatch(map, /articol[io]\.php/);
    const home = await (await fetch(`${site.base}/?lang=en`)).text();
    assert.doesNotMatch(home, /articoli\.php/);
});

test('after the draft: in the sitemap', async (t) => {
    if (DRAFT) return t.skip('still a draft');
    const map = await (await fetch(`${site.base}/sitemap.php`)).text();
    for (const s of SLUGS) assert.ok(map.includes(`articolo.php?slug=${s}`));
});
