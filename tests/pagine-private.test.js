// tests/pagine-private.test.js — a page a visitor may not open says so in their language with the way to log in; the login goes back only to pages on its list
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('refused pages: 403, a real page in both languages, nothing of the page itself', async () => {
    for (const p of ['admin_users', 'famiglia', 'stats', 'newsletter', 'mail', 'hunter', 'reader', 'resume']) {
        for (const [lang, h1, login] of [['it', 'Pagina privata', 'Accedi'], ['en', 'Private page', 'Log in']]) {
            const r = await fetch(`${site.base}/pages/${p}.php`, { headers: { Cookie: 'vb_lang=' + lang } });
            const html = await r.text();
            assert.equal(r.status, 403, p);
            assert.match(html, new RegExp(`<html lang="${lang}">[\\s\\S]*<h1>${h1}</h1>[\\s\\S]*href="login\\.php\\?next=${p}\\.php">${login}<`), p);
            assert.deepEqual([...html.matchAll(/<script[^>]*/g)].map((m) => /js\/(\w+)/.exec(m[0])?.[1]), ['tema', 'visit', 'scrivania'], p + ' runs nothing of its own');
            assert.ok(html.length < 5000, p + ' shows only the notice');
            assert.equal(r.headers.get('x-robots-tag'), 'noindex');
        }
    }
    const r = await fetch(`${site.base}/pages/articolo.php?slug=nope`);
    assert.equal(r.status, 404);
    assert.match(await r.text(), /<h1>Page not found<\/h1>/);
});

test('after the login only the pages on the list, never another site', async () => {
    const next = async (n) => /name="next" value="([^"]*)"/.exec(await (await fetch(`${site.base}/pages/login.php?next=${encodeURIComponent(n)}`)).text())?.[1];
    assert.equal(await next('mail.php'), 'mail.php');
    for (const bad of ['https://evil.example', '//evil.example', 'stats.php', '../index.php"><script>']) assert.equal(await next(bad), undefined, bad);
});
