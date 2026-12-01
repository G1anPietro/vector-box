// tests/strumenti.test.js — the tools page: served in both languages, one card per tool with its script and css, linked from the menu and the sitemap.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client } = require('./helpers');

const TOOLS = ['encoder', 'password', 'jwt', 'qr', 'json', 'diff', 'regex', 'basi', 'tempo', 'colori', 'unita', 'cron', 'nginx', 'dominio', 'mailheader', 'comandi'];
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

test('?lang= sends the language cookie once, not once per tt() call (50 of them made nginx answer 502 "too big header")', async () => {
    for (const lang of ['it', 'en']) {
        const res = await fetch(`${site.base}/pages/strumenti.php?lang=${lang}`);
        const cookies = res.headers.getSetCookie().filter((c) => c.startsWith('vb_lang='));
        assert.equal(cookies.length, 1, lang);
        const total = [...res.headers].reduce((n, [k, v]) => n + k.length + v.length + 4, 0);
        assert.ok(total < 3000, 'response headers stay small: ' + total);
    }
});
