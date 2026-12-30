// tests/strumenti.test.js — the tools page: served in both languages, one card per tool with its script and css, linked from the menu and the sitemap.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client } = require('./helpers');

const TOOLS = ['media', 'timer', 'conta', 'verita', 'immagini', 'permessi', 'encoder', 'password', 'crack', 'jwt', 'qr', 'json', 'diff', 'regex', 'basi', 'tempo', 'colori', 'unita', 'cron', 'nginx', 'dominio', 'mailheader', 'viaggio', 'comandi', 'biglietto', 'battitura', 'segreto', 'integrali', 'metadati', 'pdf', 'testo', 'percentuali', 'equazioni', 'reti', 'impronta'];
let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('the list, in Italian and English: every tool once, with its line, linked to its own page, and no tool already open', async () => {
    for (const [lang, title] of [['it', /Strumenti online gratuiti per sviluppatori/], ['en', /Free online tools for developers/]]) {
        const html = (await new Client(site).get('/pages/strumenti.php?lang=' + lang)).text;
        assert.match(html, title);
        for (const t of TOOLS) assert.equal(html.split(`href="?tool=${t}" data-tool="${t}"`).length, 2, lang + ' entry ' + t);
        assert.equal((html.match(/<span class="line">[^<]{20,}<\/span>/g) || []).length, TOOLS.length + 7, lang + ' one line each');
        for (const [p, ext] of [['spese', 'html'], ['quando', 'html'], ['pronostici', 'html'], ['manda', 'php'], ['tessere', 'php'], ['telecomando', 'php'], ['posizione', 'php']]) assert.equal(html.split(`href="${p}.${ext}" data-tool="${p}"`).length, 2, lang + ' page ' + p);
        assert.equal((html.match(/<section class="group /g) || []).length, 5, lang + ' groups');
        assert.ok(html.includes('id="tool-search"') && !html.includes('id="tool-json"') && !html.includes('js/strumenti/'), lang + ' only the list');
        assert.match(html, /js\/strumenti\.js\?v=\d+/, lang + ' search script');
    }
});

test('the page of a tool loads that tool only (the password pair loads both scripts) and leads back to the list', async () => {
    for (const t of TOOLS) {
        const html = (await new Client(site).get('/pages/strumenti.php?tool=' + t)).text;
        assert.ok(html.includes(`id="tool-${t}"`) && html.includes('class="back-text" href="strumenti.php"'), t);
        assert.match(html, new RegExp(`css/strumenti/${t}\\.css\\?v=\\d+`), 'css ' + t);
        const js = [...html.matchAll(/js\/strumenti\/([a-z]+)\.js\?v=\d+/g)].map((m) => m[1]);
        assert.deepEqual(js, ['password', 'crack'].includes(t) ? ['password', 'crack'] : [t]);
        for (const f of [`js/strumenti/${t}.js`, `css/strumenti/${t}.css`]) assert.ok(fs.statSync(path.join(__dirname, '..', 'public', f)).size > 0, f + ' is not empty');
    }
});

test('the desktop shows the page in a window, and the page is on the menu and in the sitemap', async () => {
    const desktop = (await new Client(site).get('/desktop.php')).text;
    assert.ok(desktop.includes('data-src="pages/strumenti.php"') && !desktop.includes('tool-mode'), 'the window shows the page');
    assert.ok(!fs.existsSync(path.join(__dirname, '..', 'public/js/tools.js')));
    assert.ok((await new Client(site).get('/?lang=it')).text.includes('href="pages/strumenti.php"'));
    assert.ok((await (await fetch(site.base + '/sitemap.php')).text()).includes('/pages/strumenti.php'));
});

test('?tool=<id> is a page of its own: title, description, canonical, h1, example and links to the other tools of its group', async () => {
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
    assert.ok(cron.includes('href="?tool=nginx"') && !cron.includes('href="?tool=cron"'), 'links to the other tools only');
    assert.match(await page('?tool=dominio&lang=en'), /the domain name is sent to vector-box/);
    for (const t of TOOLS) assert.match(await page('?tool=' + t + '&lang=it'), /<h1>[^<]+<\/h1>[\s\S]*<p>[^<]{40,}<\/p>\s*<p class="hint">Esempio/, 'explanation + example for ' + t);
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
    const ids = [...page.matchAll(/\?tool=[a-z]+" data-tool="([a-z]+)"/g)].map((m) => m[1]);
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
