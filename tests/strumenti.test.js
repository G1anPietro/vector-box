// tests/strumenti.test.js — the tools page: served in both languages, one card per tool with its script and css, linked from the menu and the sitemap.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client } = require('./helpers');

const TOOLS = ['encoder', 'password', 'crack', 'jwt', 'qr', 'json', 'diff', 'regex', 'basi', 'tempo', 'colori', 'unita', 'cron', 'nginx', 'dominio', 'mailheader', 'viaggio', 'comandi', 'biglietto', 'battitura', 'segreto'];
let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('the page is served in Italian and English with one card, one script and one stylesheet per tool', async () => {
    for (const [lang, title] of [['it', /Strumenti online gratuiti per sviluppatori/], ['en', /Free online tools for developers/]]) {
        const html = (await new Client(site).get('/pages/strumenti.php?lang=' + lang)).text;
        assert.match(html, title);
        for (const t of TOOLS) {
            assert.ok(html.includes(`id="tool-${t}"`), lang + ' container ' + t);
            assert.ok(html.includes(`href="#strumento-${t}" data-tool="${t}"`), lang + ' side list entry ' + t);
            assert.match(html, new RegExp(`js/strumenti/${t}\\.js\\?v=\\d+`), lang + ' script ' + t);
            assert.match(html, new RegExp(`css/strumenti/${t}\\.css\\?v=\\d+`), lang + ' css ' + t);
            for (const f of [`js/strumenti/${t}.js`, `css/strumenti/${t}.css`]) assert.ok(fs.statSync(path.join(__dirname, '..', 'public', f)).size > 0, f + ' is not empty');
        }
        assert.ok(html.includes('id="tool-search"') && html.includes('class="tools-side"'), lang + ' side list with a search box');
        assert.match(html, /js\/strumenti\.js\?v=\d+/, lang + ' layout script');
    }
});

test('the old desktop window is gone and the page is on the menu and in the sitemap', async () => {
    const desktop = (await new Client(site).get('/desktop.php')).text;
    assert.ok(!desktop.includes('win-tools') && !desktop.includes('tb-win-tools') && !desktop.includes('tool-mode'));
    assert.ok(!fs.existsSync(path.join(__dirname, '..', 'public/js/tools.js')));
    assert.ok((await new Client(site).get('/?lang=it')).text.includes('href="pages/strumenti.php"'));
    assert.ok((await (await fetch(site.base + '/sitemap.php')).text()).includes('/pages/strumenti.php'));
});

test('?tool=<id> is a page of its own: title, description, canonical, h1, example and links to the other tools', async () => {
    const page = async (q) => (await new Client(site).get('/pages/strumenti.php' + q)).text;
    const tag = (html, re) => (html.match(re) || [])[1];
    const json = await page('?tool=json&lang=it'), cron = await page('?tool=cron&lang=en');
    assert.equal(tag(json, /<title>([^<]*)<\/title>/), 'Formattatore JSON — strumento online gratuito — Talvera · vector-box');
    assert.equal(tag(cron, /<title>([^<]*)<\/title>/), 'Cron explainer — free online tool — Talvera · vector-box');
    assert.match(json, /<link rel="canonical" href="[^"]*\/pages\/strumenti\.php\?tool=json">/);
    assert.match(cron, /<link rel="canonical" href="[^"]*\/pages\/strumenti\.php\?tool=cron">/);
    assert.match(cron, /<meta property="og:url" content="[^"]*\?tool=cron">/);
    assert.notEqual(tag(json, /<meta name="description" content="([^"]*)"/), tag(cron, /<meta name="description" content="([^"]*)"/));
    assert.match(json, /<h1>Formattatore JSON<\/h1>/);
    assert.match(cron, /<h1>Cron explainer<\/h1>/);
    assert.match(cron, /Example: &quot;30 2 \* \* 1-5&quot;/);
    assert.ok(cron.includes('href="?tool=json"') && !cron.includes('href="?tool=cron"'), 'links to the other tools only');
    assert.match(await page('?tool=dominio&lang=en'), /the domain name is sent to vector-box/);
    for (const t of TOOLS) assert.match(await page('?tool=' + t + '&lang=it'), /<h1>[^<]+<\/h1>\s*<p>[^<]{40,}<\/p>\s*<p class="hint">Esempio/, 'explanation + example for ' + t);
});

test('an unknown ?tool= gets the generic page, without echoing the value', async () => {
    for (const q of ['?tool=%3Cscript%3Ex', '?tool[]=json', '?tool=']) {
        const res = await fetch(site.base + '/pages/strumenti.php' + q + '&lang=en');
        const html = await res.text();
        assert.equal(res.status, 200, q);
        assert.match(html, /<title>Free online tools for developers/, q);
        assert.match(html, /<link rel="canonical" href="[^"]*\/pages\/strumenti\.php">/, q);
        assert.ok(!html.includes('<script>x'), q);
    }
});

test('the sitemap lists one URL per tool, the same tools the page has', async () => {
    const xml = await (await fetch(site.base + '/sitemap.php')).text();
    const page = (await new Client(site).get('/pages/strumenti.php?lang=en')).text;
    const ids = [...page.matchAll(/data-tool="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual([...ids].sort(), [...TOOLS].sort());   // the page lists them by group
    for (const t of ids) assert.ok(xml.includes(`/pages/strumenti.php?tool=${t}</loc>`), 'sitemap ' + t);
});

test('?lang= sends the language cookie once, not once per tt() call (50 of them made nginx answer 502 "too big header")', async () => {
    for (const lang of ['it', 'en']) {
        const res = await fetch(`${site.base}/pages/strumenti.php?lang=${lang}`);
        const cookies = res.headers.getSetCookie().filter((c) => c.startsWith('vb_lang='));
        assert.equal(cookies.length, 1, lang);
        const total = [...res.headers].reduce((n, [k, v]) => n + k.length + v.length + 4, 0);
        assert.ok(total < 3000, 'response headers stay small: ' + total);
    }
});
