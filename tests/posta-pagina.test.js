// tests/posta-pagina.test.js — the mail page: three columns, the settings are the only place for the admin tools, icons are SVG (no emoji).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client, makeAdmin } = require('./helpers');

test.describe('mail page', () => {
    let site, admin, ada;
    test.before(async () => {
        site = await startSite({ MAIL_DRIVER: 'log', MAIL_DOMAIN: 'talvera.site' });
        ada = new Client(site); await ada.register('pp_ada');
        admin = await makeAdmin(site, 'pp_admin');
        await admin.post('/api/webmail.php', { action: 'create_address', local: 'ada', username: 'pp_ada' });
    });
    test.after(async () => { await site.stop(); });
    const page = (c, q = '') => fetch(`${site.base}/pages/mail.php${q}`, { headers: { Cookie: c.cookieHeader() } }).then((r) => r.text());

    test('a person sees folders, list, reading and settings, but no admin tools', async () => {
        const h = await page(ada);
        for (const id of ['wm-rail', 'wm-list', 'wm-read', 'wm-set', 'wm-win', 'wm-bulk']) assert.ok(h.includes(`id="${id}"`), id);
        assert.ok(h.includes('<symbol id="i-reply"') && h.includes('class="di"'), 'icons come from deskIcon()');
        assert.ok(!h.includes('id="wm-addr"') && !h.includes('newsletter.php') && !h.includes('admin_users.php'));
        assert.ok(!h.includes('id="wm-fab"'), 'no floating button');
        const i18n = JSON.parse(/<script type="application\/json" id="wm-i18n">(.*?)<\/script>/s.exec(h)[1]);
        assert.ok(i18n.e_inbox && i18n.load_err && i18n.noaddr);
    });
    test('the admin finds addresses, users, newsletter and the site mail in the settings', async () => {
        const h = await page(admin, '?lang=en');
        for (const s of ['id="wm-addr"', 'id="wm-sys"', 'href="admin_users.php"', 'href="newsletter.php"']) assert.ok(h.includes(s), s);
        assert.ok(h.includes('Choose a message'));
    });
    test('no emoji used as icons in the page or the script', () => {
        const emoji = /[\u{1F300}-\u{1FAFF}★☆➤▤⚙↩➦✕✖✎⌨]/u;
        for (const f of ['public/js/webmail.js', 'public/css/mail.css']) assert.ok(!emoji.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), f);
    });
});
