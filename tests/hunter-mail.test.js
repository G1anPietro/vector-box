// tests/hunter-mail.test.js — the Hunter mailbox: tools/mail-address.php makes hunter@ for an account; api/hunter_mail.php hands
// hunter.py only that address's unhandled inbox mail, with the token, and marks it done (read + "later") or skipped ("important", unread).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { startSite, Client, REPO } = require('./helpers');

const TOKEN = 'hunter-token-0123456789abcdef';

test.describe('hunter mailbox', () => {
    let site;
    const inbound = (to, from, subject) => fetch(`${site.base}/api/mail_inbound.php`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer s3cret-s3cret' }, body: JSON.stringify({ to, from, subject, text: 'Mini PC <https://www.subito.it/informatica/mini-pc-123456789.htm> 45 €' }) });
    const api = (method, body, token = TOKEN) => fetch(`${site.base}/api/hunter_mail.php`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const cli = (...a) => spawnSync('php', [path.join(site.root, 'tools', 'mail-address.php'), ...a], { encoding: 'utf8' });

    test.before(async () => {
        site = await startSite({ MAIL_DOMAIN: 'talvera.site', MAIL_INBOUND_SECRET: 's3cret-s3cret', HUNTER_MAIL_TOKEN: TOKEN, SITE_URL: 'https://example.org' });
        await new Client(site).register('hm_bot');
        fs.mkdirSync(path.join(site.root, 'tools'), { recursive: true });   // the site copy has no tools/: the script finds the copy's database through its own location
        fs.copyFileSync(path.join(REPO, 'tools', 'mail-address.php'), path.join(site.root, 'tools', 'mail-address.php'));
    });
    test.after(async () => { await site.stop(); });

    test('the CLI makes the address and gives the mail permission; bad input fails', () => {
        let r = cli('hunter', 'hm_bot');
        assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /created hunter@talvera\.site/);
        assert.equal(site.db("SELECT can_use_mail FROM accounts WHERE username = 'hm_bot'")[0].can_use_mail, 1);
        assert.equal(cli('hunter', 'hm_bot').status, 1, 'taken');
        assert.equal(cli('tmp-x', 'hm_bot').status, 1, 'reserved');
        assert.equal(cli('other', 'nobody_here').status, 1, 'no account');
        assert.equal(cli().status, 1, 'usage');
        assert.equal(cli('other', 'hm_bot').status, 0, 'a second address for the same account');
    });

    test('token required; only hunter@ unhandled inbox mail; done and skip are remembered', async () => {
        assert.equal((await api('GET', null, null)).status, 401);
        assert.equal((await api('GET', null, 'wrong-token-0123456789abcdef')).status, 401);
        assert.equal((await inbound('hunter@talvera.site', 'Subito <noreply@subito.it>', 'Nuovi annunci')).status, 200);
        assert.equal((await inbound('hunter@talvera.site', 'Gmail <forwarding-noreply@google.com>', 'Conferma inoltro')).status, 200);
        assert.equal((await inbound('other@talvera.site', 'Subito <noreply@subito.it>', 'Not for hunter')).status, 200);
        let m = (await (await api('GET')).json()).messages;
        assert.deepEqual(m.map((x) => x.subject), ['Nuovi annunci', 'Conferma inoltro'], 'the other address of the same account is not handed out');
        assert.match(m[0].from, /subito\.it/); assert.match(m[0].body, /subito\.it\/informatica/);
        const r = await (await api('POST', { done: [m[0].id], skip: [m[1].id, 999999] })).json();
        assert.equal(r.updated, 2);
        assert.deepEqual((await (await api('GET')).json()).messages, [], 'handled mail is not handed out again');
        const rows = site.db('SELECT subject, is_read, label FROM mail_inbox ORDER BY id');
        assert.deepEqual(rows.map((x) => [x.subject, x.is_read, x.label]), [['Nuovi annunci', 1, 'later'], ['Conferma inoltro', 0, 'important'], ['Not for hunter', 0, '']]);
        const other = site.db("SELECT id FROM mail_inbox WHERE subject = 'Not for hunter'")[0].id;
        assert.equal((await (await api('POST', { done: [other] })).json()).updated, 0, 'cannot touch mail of another address');
    });
});
