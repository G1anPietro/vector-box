// tests/webmail.test.js — personal mailboxes: the admin makes @domain addresses, messages between local addresses stay inside,
// others go out through the queue from the person's own address, flags/trash/search work, incoming mail needs the secret.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, Client, makeAdmin } = require('./helpers');

test.describe('webmail', () => {
    let site, admin, ada, bob, log;
    const clear = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* none yet */ } };
    const wm = (c, body) => c.post('/api/webmail.php', body);
    const inbound = (body, secret) => fetch(`${site.base}/api/mail_inbound.php`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(secret ? { Authorization: 'Bearer ' + secret } : {}) }, body: JSON.stringify(body) });

    test.before(async () => {
        site = await startSite({ MAIL_DRIVER: 'log', MAIL_DOMAIN: 'talvera.site', MAIL_INBOUND_SECRET: 's3cret-s3cret', SITE_URL: 'https://example.org' });
        log = path.join(site.root, 'data', 'mail.log');
        clear(); ada = new Client(site); await ada.register('wm_ada');
        clear(); bob = new Client(site); await bob.register('wm_bob');
        clear(); admin = await makeAdmin(site, 'wm_admin');
    });
    test.after(async () => { await site.stop(); });

    test('only the admin makes addresses; the owner gets the permission; names are checked', async () => {
        assert.equal((await wm(ada, { action: 'create_address', local: 'ada', username: 'wm_ada' })).status, 403);
        assert.equal((await ada.get('/api/webmail.php?action=boot')).status, 403, 'no permission, no mailbox');
        assert.equal((await wm(admin, { action: 'create_address', local: 'a b', username: 'wm_ada' })).json.error.length > 0, true);
        assert.equal((await wm(admin, { action: 'create_address', local: 'ada', username: 'nobody_here' })).status, 404);
        const ok = await wm(admin, { action: 'create_address', local: 'Ada.Rossi', username: 'wm_ada' });
        assert.equal(ok.json.address, 'ada.rossi@talvera.site');
        assert.equal((await wm(admin, { action: 'create_address', local: 'ada.rossi', username: 'wm_bob' })).status, 409);
        assert.equal((await wm(admin, { action: 'create_address', local: 'bob', username: 'wm_bob' })).json.success, true);
        const boot = (await ada.get('/api/webmail.php?action=boot')).json;
        assert.deepEqual(boot.addresses.map((a) => a.address), ['ada.rossi@talvera.site']);
        assert.equal((await new Client(site).init().then((c) => c.get('/api/webmail.php?action=boot'))).status, 403);
    });

    test('a message to a local address arrives at once; flags, trash, search and privacy', async () => {
        const fromId = (await ada.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        const r = await wm(ada, { action: 'send', from_id: fromId, to: 'bob@talvera.site', subject: 'Ciao Bob', body: 'primo messaggio segreto' });
        assert.deepEqual([r.json.success, r.json.delivered_here, r.json.external], [true, 1, 0]);
        const inbox = (await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows;
        assert.equal(inbox.length, 1); assert.equal(inbox[0].from_addr, 'ada.rossi@talvera.site'); assert.equal(inbox[0].is_read, 0);
        assert.equal((await ada.get('/api/webmail.php?action=list&folder=sent')).json.rows.length, 1);
        const id = inbox[0].id;
        assert.equal((await ada.get(`/api/webmail.php?action=get&id=${id}`)).status, 404, 'nobody reads another mailbox');
        assert.equal((await bob.get(`/api/webmail.php?action=get&id=${id}`)).json.message.body, 'primo messaggio segreto');
        assert.equal((await bob.get('/api/webmail.php?action=boot')).json.counts.inbox_unread, 0, 'opening marks it read');
        await wm(bob, { action: 'read', ids: [id], value: 0 });
        assert.equal((await bob.get('/api/webmail.php?action=boot')).json.counts.inbox_unread, 1);
        await wm(bob, { action: 'star', ids: [id], value: 1 });
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=starred')).json.rows.length, 1);
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox&q=segreto')).json.rows.length, 1);
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox&q=100%25')).json.rows.length, 0, 'a % is searched literally');
        await wm(ada, { action: 'trash', ids: [id] });   // not hers: nothing changes
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.length, 1);
        await wm(bob, { action: 'trash', ids: [id] });
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.length, 0);
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=starred')).json.rows.length, 0, 'trashed is not starred');
        await wm(bob, { action: 'restore', ids: [id] });
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.length, 1);
        await wm(bob, { action: 'delete', ids: [id] });   // not in the trash: refused silently
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.length, 1);
        await wm(bob, { action: 'trash', ids: [id] });
        await wm(bob, { action: 'delete', ids: [id] });   // in the trash: gone for good
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=trash')).json.rows.length, 0);
    });

    test('only the admin (and who the admin allows) writes to outside addresses (from the own address, through the queue); bad addresses and missing address are refused', async () => {
        const fromId = (await ada.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        const refused = await wm(ada, { action: 'send', from_id: fromId, to: 'someone@gmail.com', subject: 'x', body: 'y' });
        assert.deepEqual([refused.status, refused.json.error.length > 0], [403, true], 'a normal account cannot write outside');
        assert.equal(site.db("SELECT COUNT(*) AS n FROM mail_queue WHERE kind = 'user'")[0].n, 0);
        site.db("UPDATE accounts SET can_mail_out = 1 WHERE username = 'wm_ada'");   // the admin allows her: now she can
        const allowed = await wm(ada, { action: 'send', from_id: fromId, to: 'friend@gmail.com', subject: 'out', body: 'allowed' });
        assert.deepEqual([allowed.json.success, allowed.json.external], [true, 1], JSON.stringify(allowed.json));
        site.db("UPDATE accounts SET can_mail_out = 0 WHERE username = 'wm_ada'");
        assert.equal((await wm(ada, { action: 'send', from_id: fromId, to: 'friend@gmail.com', subject: 'x', body: 'y' })).status, 403, 'taken back');
        site.db("DELETE FROM mail_queue WHERE kind = 'user'");
        await wm(admin, { action: 'create_address', local: 'capo', username: 'wm_admin' });
        const adminFrom = (await admin.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        const r = await wm(admin, { action: 'send', from_id: adminFrom, to: 'someone@gmail.com', subject: 'Hi\r\nBcc: x@y.z', body: 'hello out there' });
        assert.deepEqual([r.json.success, r.json.external, r.json.sent_now], [true, 1, 1]);
        const out = fs.readFileSync(log, 'utf8');
        assert.match(out, /from=Capo <capo@talvera\.site>\tto=someone@gmail\.com/);
        assert.ok(!/^Bcc:/mi.test(out), 'no header injection through the subject');
        assert.equal((await wm(admin, { action: 'send', from_id: adminFrom, to: 'not an address', subject: 's', body: 'b' })).json.error.includes('address'), true);
        assert.equal((await wm(admin, { action: 'send', from_id: fromId, to: 'x@gmail.com', subject: 's', body: 'b' })).json.success, false, 'cannot write from somebody else\'s address');
        assert.equal((await wm(admin, { action: 'send', from_id: adminFrom, to: 'a@b.it,b@b.it,c@b.it,d@b.it,e@b.it,f@b.it,g@b.it,h@b.it,i@b.it,j@b.it,k@b.it', subject: 's', body: 'b' })).json.error.length > 0, true);
    });

    test('drafts, and incoming mail needs the secret and an existing address', async () => {
        const fromId = (await ada.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        const d = (await wm(ada, { action: 'save_draft', from_id: fromId, to: 'bob@talvera.site', subject: 'bozza', body: 'a metà' })).json.id;
        assert.equal((await wm(ada, { action: 'save_draft', id: d, from_id: fromId, to: 'bob@talvera.site', subject: 'bozza 2', body: 'a metà' })).json.id, d, 'saving again updates it');
        assert.equal((await ada.get('/api/webmail.php?action=list&folder=draft')).json.rows[0].subject, 'bozza 2');
        await wm(ada, { action: 'send', draft_id: d, from_id: fromId, to: 'bob@talvera.site', subject: 'bozza 2', body: 'finita' });
        assert.equal((await ada.get('/api/webmail.php?action=list&folder=draft')).json.rows.length, 0, 'a sent draft is gone');

        assert.equal((await inbound({ to: 'ada.rossi@talvera.site', from: 'Zed <zed@gmail.com>', subject: 'da fuori', text: 'ciao' })).status, 401);
        assert.equal((await inbound({ to: 'ada.rossi@talvera.site', from: 'z@g.com', subject: 's', text: 't' }, 'wrong-secret')).status, 401);
        assert.equal((await inbound({ to: 'nessuno@talvera.site', from: 'z@g.com', subject: 's', text: 't' }, 's3cret-s3cret')).status, 404);
        assert.equal((await inbound({ to: 'ADA.rossi@talvera.site', from: 'Zed <zed@gmail.com>', subject: 'da fuori', text: 'ciao' }, 's3cret-s3cret')).status, 200);
        const rows = (await ada.get('/api/webmail.php?action=list&folder=inbox')).json.rows;
        assert.deepEqual([rows[0].subject, rows[0].from_addr], ['da fuori', 'Zed <zed@gmail.com>']);
        site.db("UPDATE accounts SET can_use_mail = 0 WHERE username = 'wm_ada'");
        assert.equal((await ada.get('/api/webmail.php?action=boot')).status, 403, 'removing the permission closes the mailbox at once');
    });

    test('the admin can switch between own addresses (list filter); a plain account cannot filter', async () => {
        clear();
        await wm(admin, { action: 'create_address', local: 'boss', username: 'wm_admin' });
        await wm(admin, { action: 'create_address', local: 'boss.work', username: 'wm_admin' });
        await inbound({ to: 'boss@talvera.site', from: 'a@x.y', subject: 'to-boss', text: 't' }, 's3cret-s3cret');
        await inbound({ to: 'boss.work@talvera.site', from: 'a@x.y', subject: 'to-work', text: 't' }, 's3cret-s3cret');
        const subj = async (q) => (await admin.get('/api/webmail.php?action=list&folder=inbox' + q)).json.rows.map((r) => r.subject).sort();
        assert.deepEqual(await subj(''), ['to-boss', 'to-work']);
        assert.deepEqual(await subj('&addr=boss.work@talvera.site'), ['to-work']);
        assert.deepEqual(await subj('&addr=boss@talvera.site'), ['to-boss']);
        assert.deepEqual(await subj('&addr=ada.rossi@talvera.site'), ['to-boss', 'to-work'], 'not one of mine: ignored');
        assert.equal((await admin.get('/api/webmail.php?action=boot')).json.username, 'wm_admin');
    });

    test('the admin sees what the site sent (queue) in "Site mail"; others cannot', async () => {
        site.db("INSERT INTO mail_queue (to_email, subject, body, kind, status, created_at) VALUES ('who@example.org', 'Confirm your address', 'click the link', 'verify', 'sent', strftime('%s','now'))");
        const rows = (await admin.get('/api/webmail.php?action=list&folder=system')).json.rows;
        assert.ok(rows.some((r) => r.subject === 'Confirm your address' && r.to_addr === 'who@example.org' && r.from_addr === 'verify · sent'));
        const id = rows.find((r) => r.subject === 'Confirm your address').id;
        assert.equal((await admin.get(`/api/webmail.php?action=get&id=${id}&sys=1`)).json.message.body, 'click the link');
        assert.equal((await ada.get('/api/webmail.php?action=list&folder=system')).status, 403, 'a plain account');
        assert.equal((await ada.get(`/api/webmail.php?action=get&id=${id}&sys=1`)).status, 403, 'cannot read the queue');
    });

    test('the addresses panel lists the usernames to pick from (no guests)', async () => {
        const users = (await admin.get('/api/webmail.php?action=addresses')).json.users;
        assert.ok(users.includes('wm_ada') && users.includes('wm_bob') && !users.some((u) => u.startsWith('guest_')));
    });

    test('the addresses I wrote to are kept per account and per own address, and suggested next time', async () => {
        clear();
        const mine = (await admin.get('/api/webmail.php?action=boot')).json.addresses;
        const [a1, a2] = [mine.find((a) => a.address === 'boss@talvera.site'), mine.find((a) => a.address === 'boss.work@talvera.site')];
        await wm(admin, { action: 'send', from_id: a1.id, to: 'Friend@Example.org, wm_ada_x@talvera.site', subject: 's', body: 'b' });
        await wm(admin, { action: 'send', from_id: a2.id, to: 'work@example.org', subject: 's', body: 'b' });
        const c = async (q) => (await admin.get('/api/webmail.php?action=contacts' + q)).json.contacts;
        assert.deepEqual((await c('&from_id=' + a1.id)).sort(), ['friend@example.org', 'wm_ada_x@talvera.site']);
        assert.deepEqual(await c('&from_id=' + a2.id), ['work@example.org']);
        const all = await c(''); assert.ok(['friend@example.org', 'wm_ada_x@talvera.site', 'work@example.org'].every((x) => all.includes(x)), 'all of my addresses together');
        assert.deepEqual(await c('&from_id=999999'), [], 'not my address: nothing');
        assert.deepEqual((await ada.get('/api/webmail.php?action=contacts')).json.contacts || [], [], 'another account sees none of it');
    });

    test('attachments: upload, send to a local and an outside address, download only as the owner, limits, cleanup, incoming', async () => {
        clear();
        const dir = path.join(site.root, 'data', 'mail_files');
        const count = () => (fs.existsSync(dir) ? fs.readdirSync(dir).length : 0);
        const upload = async (c, name, bytes) => {
            const fd = new FormData(); fd.append('action', 'upload'); fd.append('file', new Blob([bytes]), name);
            const r = await fetch(`${site.base}/api/webmail.php`, { method: 'POST', headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf }, body: fd });
            return { status: r.status, json: await r.json() };
        };
        const mine = (await admin.get('/api/webmail.php?action=boot')).json.addresses[0];
        await wm(admin, { action: 'create_address', local: 'files.rcpt', username: 'wm_ada' });
        const up = await upload(admin, '../../etc/passwd report.pdf', Buffer.from('%PDF-1 hello attachment'));
        assert.equal(up.json.success, true); assert.equal(up.json.name.includes('/'), false, 'no path in the name');
        assert.equal((await upload(admin, 'big.bin', Buffer.alloc(11 * 1024 * 1024))).status, 413, 'over 10 MB');
        const sent = await wm(admin, { action: 'send', from_id: mine.id, to: 'files.rcpt@talvera.site, out@example.org', subject: 'with file', body: 'see attached', file_ids: [up.json.id] });
        assert.equal(sent.json.success, true);
        const adaList = (await ada.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((r) => r.subject === 'with file');
        assert.equal(adaList.nfiles, 1);
        const msg = (await ada.get('/api/webmail.php?action=get&id=' + adaList.id)).json.message;
        assert.equal(msg.files.length, 1);
        const dl = await fetch(`${site.base}/api/webmail.php?action=file&id=${msg.files[0].id}`, { headers: { Cookie: ada.cookieHeader() } });
        assert.equal(dl.headers.get('content-type'), 'application/octet-stream'); assert.match(dl.headers.get('content-disposition'), /^attachment/); assert.equal(dl.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(await dl.text(), '%PDF-1 hello attachment');
        assert.equal((await fetch(`${site.base}/api/webmail.php?action=file&id=${msg.files[0].id}`, { headers: { Cookie: bob.cookieHeader() } })).status, 404, 'another account cannot get it');
        const sentRow = (await admin.get('/api/webmail.php?action=list&folder=sent')).json.rows.find((r) => r.subject === 'with file');
        assert.equal(sentRow.nfiles, 1, 'the Sent copy keeps the file');
        assert.match(fs.readFileSync(log, 'utf8'), /files=report\.pdf:23|files=.*report/, 'the outgoing message carried the file');
        // a file alone (no subject, no text) is a message
        const solo = await upload(admin, 'solo.txt', Buffer.from('solo'));
        assert.equal((await wm(admin, { action: 'send', from_id: mine.id, to: 'files.rcpt@talvera.site', subject: '', body: '', file_ids: [solo.json.id] })).json.success, true);
        assert.equal((await wm(admin, { action: 'send', from_id: mine.id, to: 'files.rcpt@talvera.site', subject: '', body: '' })).json.success, false);
        // limits and cleanup
        for (let i = 0; i < 5; i++) assert.equal((await upload(admin, 'f' + i + '.txt', Buffer.from('x'))).json.success, true);
        assert.equal((await upload(admin, 'f6.txt', Buffer.from('x'))).status, 413, 'at most 5 pending files');
        // trash + delete forever removes the files from disk
        const before = count();
        await wm(admin, { action: 'trash', ids: [sentRow.id] });
        await wm(admin, { action: 'delete', ids: [sentRow.id] });
        assert.ok(count() < before, 'the Sent copy file is gone from disk');
        // incoming mail with attachments for an address of mine
        const okB64 = Buffer.from('incoming file').toString('base64');
        const rr = await inbound({ to: 'boss@talvera.site', from: 'x@y.z', subject: 'incoming files', text: 'hi', attachments: [{ name: 'a.txt', type: 'text/plain', data: okB64 }, { name: 'bad.bin', type: 'x/y', data: '***not base64***' }], skipped: ['huge.iso'] }, 's3cret-s3cret');
        assert.equal(rr.status, 200);
        const inc = (await admin.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((r) => r.subject === 'incoming files');
        assert.equal(inc.nfiles, 1);
        const conv = (await admin.get('/api/webmail.php?action=thread&id=' + inc.id)).json.messages;
        assert.deepEqual(conv.map((m) => [m.is_read, m.files.map((f) => f.name)]), [[1, ['a.txt']]], 'the conversation carries the files of each message');
        const got = (await admin.get('/api/webmail.php?action=get&id=' + inc.id)).json.message;
        assert.match(got.body, /Not saved: .*bad\.bin.*huge\.iso/);
        assert.equal(await (await fetch(`${site.base}/api/webmail.php?action=file&id=${got.files[0].id}`, { headers: { Cookie: admin.cookieHeader() } })).text(), 'incoming file');
    });
    test('signature, Cc/Bcc, colour labels, search in every folder, picture preview', async () => {
        const me = (await ada.get('/api/webmail.php?action=boot')).json.addresses[0];
        assert.equal((await wm(ada, { action: 'set_signature', id: me.id, signature: 'Ada\nvia mail' })).json.success, true);
        assert.equal((await ada.get('/api/webmail.php?action=boot')).json.addresses[0].signature, 'Ada\nvia mail');
        assert.equal((await wm(bob, { action: 'set_signature', id: me.id, signature: 'x' })).status, 404, 'not my address');
        const r = await wm(ada, { action: 'send', from_id: me.id, to: 'bob@talvera.site', cc: 'boss@talvera.site', bcc: 'files.rcpt@talvera.site', subject: 'ccmsg', body: 'zebra' });
        assert.deepEqual([r.json.success, r.json.delivered_here], [true, 3]);
        const row = (await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((x) => x.subject === 'ccmsg');
        const got = (await bob.get('/api/webmail.php?action=get&id=' + row.id)).json.message;
        assert.deepEqual([got.cc_addr, got.bcc_addr], ['boss@talvera.site', ''], 'the Cc is shown, the Bcc is not');
        assert.equal(got.to_addr, 'bob@talvera.site', 'everybody sees the To line');
        const bccd = (await ada.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((x) => x.subject === 'ccmsg');
        assert.equal(bccd.to_addr, 'bob@talvera.site, files.rcpt@talvera.site', 'a Bcc got it with their own address added, never the other Bcc');
        const sent = (await ada.get('/api/webmail.php?action=list&folder=sent')).json.rows.find((x) => x.subject === 'ccmsg');
        const sm = (await ada.get('/api/webmail.php?action=get&id=' + sent.id)).json.message;
        assert.deepEqual([sm.cc_addr, sm.bcc_addr], ['boss@talvera.site', 'files.rcpt@talvera.site'], 'the sender keeps both');
        assert.ok((await admin.get('/api/webmail.php?action=list&folder=inbox')).json.rows.some((x) => x.subject === 'ccmsg'), 'the Cc got it too');
        assert.equal((await wm(ada, { action: 'send', from_id: me.id, to: 'a@x.org,b@x.org,c@x.org', cc: 'd@x.org,e@x.org,f@x.org', bcc: 'g@x.org,h@x.org,i@x.org,j@x.org,k@x.org', subject: 'many', body: 'x' })).json.success, false, 'at most 10 recipients');
        // labels
        assert.equal((await wm(bob, { action: 'label', ids: [row.id], value: 'work' })).json.changed, 1);
        assert.equal((await wm(bob, { action: 'label', ids: [row.id], value: 'nope' })).json.success, false);
        assert.deepEqual((await bob.get('/api/webmail.php?action=list&folder=label:work')).json.rows.map((x) => x.subject), ['ccmsg']);
        assert.equal((await ada.get('/api/webmail.php?action=list&folder=label:work')).json.rows.length, 0, 'labels are mine');
        // the search looks in every folder but the trash
        const all = (await ada.get('/api/webmail.php?action=list&folder=all&q=zebra')).json.rows;
        assert.deepEqual([all.length, all[0].nthread], [1, 2], 'the sent copy and the inbox copy are one conversation');
        const both = (await ada.get('/api/webmail.php?action=thread&id=' + all[0].id)).json.messages;
        assert.deepEqual(both.map((x) => x.folder).sort(), ['inbox', 'sent'], 'sent and inbox together');
        await wm(ada, { action: 'trash', ids: both.map((x) => x.id) });
        assert.equal((await ada.get('/api/webmail.php?action=list&folder=all&q=zebra')).json.rows.length, 0, 'not the trash');
        // picture preview: shown inline only when the bytes are a picture; anything else stays a download
        const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('fake image data')]).toString('base64');
        await inbound({ to: 'boss@talvera.site', from: 'x@y.z', subject: 'pics', text: 'hi', attachments: [{ name: 'p.png', type: 'image/png', data: png }, { name: 'liar.png', type: 'image/png', data: Buffer.from('<script>alert(1)</script>').toString('base64') }] }, 's3cret-s3cret');
        const pm = (await admin.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((x) => x.subject === 'pics');
        const files = (await admin.get('/api/webmail.php?action=get&id=' + pm.id)).json.message.files;
        const fetchFile = (f, q) => fetch(`${site.base}/api/webmail.php?action=file&id=${f.id}${q}`, { headers: { Cookie: admin.cookieHeader() } });
        const a = await fetchFile(files.find((f) => f.name === 'p.png'), '&preview=1');
        assert.equal(a.headers.get('content-type'), 'image/png'); assert.match(a.headers.get('content-disposition'), /^inline/); assert.match(a.headers.get('content-security-policy'), /sandbox/);
        const b = await fetchFile(files.find((f) => f.name === 'liar.png'), '&preview=1');
        assert.equal(b.headers.get('content-type'), 'application/octet-stream'); assert.match(b.headers.get('content-disposition'), /^attachment/);
        assert.match((await fetchFile(files.find((f) => f.name === 'p.png'), '')).headers.get('content-disposition'), /^attachment/, 'no preview asked: a download');
    });

    test('conversations: one row per subject with the count, the thread shows every message oldest first and marks them read', async () => {
        const me = (await ada.get('/api/webmail.php?action=boot')).json.addresses[0];
        const bobMe = (await bob.get('/api/webmail.php?action=boot')).json.addresses[0];
        await wm(ada, { action: 'send', from_id: me.id, to: 'bob@talvera.site', subject: 'Lunch plans', body: 'first' });
        await wm(bob, { action: 'send', from_id: bobMe.id, to: me.address, subject: 'Re: Lunch plans', body: 'second' });
        await wm(ada, { action: 'send', from_id: me.id, to: 'bob@talvera.site', subject: 'RE: re: lunch plans', body: 'third' });
        const rows = (await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.filter((r) => /lunch plans/i.test(r.subject));
        assert.equal(rows.length, 1, 'one row for the whole conversation');
        assert.equal(rows[0].nthread, 3, 'bob has three messages in it (two received, one sent)');
        assert.equal(rows[0].is_read, 0, 'unread while any received one is unread');
        const th = (await bob.get('/api/webmail.php?action=thread&id=' + rows[0].id)).json.messages;
        assert.deepEqual(th.map((x) => x.body), ['first', 'second', 'third'], 'oldest first, both directions');
        assert.ok(th.every((x) => x.folder === 'sent' || x.is_read === 1));
        assert.equal((await ada.get('/api/webmail.php?action=thread&id=' + rows[0].id)).status, 404, 'not my message');
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((r) => /lunch plans/i.test(r.subject)).is_read, 1);
        // an empty subject is never merged with another empty one
        await wm(ada, { action: 'send', from_id: me.id, to: 'bob@talvera.site', subject: '', body: 'no subject A' });
        await wm(ada, { action: 'send', from_id: me.id, to: 'bob@talvera.site', subject: '', body: 'no subject B' });
        assert.equal((await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.filter((r) => r.subject === '').length, 2);
    });
    test('source: the raw mail as plain text for the owner only; a fallback for messages without it', async () => {
        const S = 's3cret-s3cret';
        const raw = 'Received: from x\r\nFrom: Zed <zed@gmail.com>\r\nSubject: src test\r\n\r\n<script>alert(1)</script>';
        assert.equal((await inbound({ to: 'bob@talvera.site', from: 'zed@gmail.com', subject: 'src test', text: 'hello', raw }, S)).status, 200);
        assert.equal((await inbound({ to: 'bob@talvera.site', from: 'zed@gmail.com', subject: 'src big', text: 'hello', raw: 'x'.repeat(1048576 + 50) }, S)).status, 200);
        const rows = (await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows;
        const id = rows.find((r) => r.subject === 'src test').id, big = rows.find((r) => r.subject === 'src big').id;
        const r = await bob.get(`/api/webmail.php?action=source&id=${id}`);
        assert.equal(r.status, 200); assert.equal(r.text, raw);
        assert.match(r.headers.get('content-type'), /^text\/plain; charset=utf-8/);
        assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('content-security-policy'), 'sandbox');
        assert.match(r.headers.get('content-disposition'), new RegExp(`inline; filename="mail-${id}.eml"`));
        assert.equal((await bob.get(`/api/webmail.php?action=get&id=${id}`)).json.message.raw, undefined, 'get does not carry the source');
        assert.equal((await ada.get(`/api/webmail.php?action=source&id=${id}`)).status, 404, 'not mine: 404');
        assert.equal((await bob.get('/api/webmail.php?action=source&id=999999')).status, 404);
        const b = (await bob.get(`/api/webmail.php?action=source&id=${big}`)).text;
        assert.ok(b.endsWith('\n[... truncated]') && b.length === 1048576 + 16);
        // a message written on the site has no source: reconstructed
        const fromId = (await ada.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        await wm(ada, { action: 'send', from_id: fromId, to: 'bob@talvera.site', subject: 'no raw', body: 'plain body' });
        const nid = (await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((x) => x.subject === 'no raw').id;
        const f = (await bob.get(`/api/webmail.php?action=source&id=${nid}`)).text;
        assert.match(f, /^X-Note: original source not saved/); assert.match(f, /\r\nSubject: no raw\r\n/); assert.match(f, /\r\n\r\nplain body$/);
    });

    test('conversation: accented capitals match, the newest 50 and the opened one, never the raw source; a long forward is not cut', async () => {
        clear();
        const id = site.db("SELECT id FROM accounts WHERE username = 'wm_bob'")[0].id;
        const add = (subject, body, at, raw = '') => site.db("INSERT INTO mail_inbox (account_id, folder, from_addr, to_addr, subject, body, created_at, raw) VALUES (?, 'inbox', 'x@y.it', 'bob@talvera.site', ?, ?, ?, ?) RETURNING id", [id, subject, body, at, raw])[0].id;
        const thread = async (mid) => (await bob.get('/api/webmail.php?action=thread&id=' + mid)).json.messages;
        const first = add('È arrivato il pacco', 'uno', 1, 'RAW-SOURCE'), re = add('Re: è ARRIVATO il pacco', 'due', 2);
        const t = await thread(re);
        assert.deepEqual(t.map((m) => m.id), [first, re]);
        assert.ok(!JSON.stringify(t).includes('RAW-SOURCE'));
        site.db("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 230) INSERT INTO mail_inbox (account_id, folder, subject, body, created_at) SELECT ?, 'inbox', 'Avviso', 'n' || i, 1000 + i FROM n", [id]);
        const [old, last] = ['n1', 'n230'].map((b) => site.db("SELECT id FROM mail_inbox WHERE subject = 'Avviso' AND body = ?", [b])[0].id);
        const a = await thread(last), o = await thread(old);
        assert.deepEqual([a.length, a[49].body, o.length, o[0].body], [50, 'n230', 51, 'n1']);
        const from = (await bob.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        assert.equal((await wm(bob, { action: 'send', from_id: from, to: 'ada.rossi@talvera.site', subject: 'Long', body: 'x'.repeat(30004) })).json.success, true);
        assert.equal(site.db("SELECT length(body) n FROM mail_inbox WHERE subject = 'Long' AND folder = 'inbox'")[0].n, 30004);
    });

    test('drafts in two tabs: nobody writes over the text of the other, and sending one keeps the other', async () => {
        clear();
        const from = (await bob.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        const base = { from_id: from, to: 'boss@talvera.site', cc: '', bcc: '', subject: 'Due schede' };
        const drafts = () => site.db("SELECT id, body FROM mail_inbox WHERE folder = 'draft' AND subject = 'Due schede' ORDER BY id");
        const d = (await wm(bob, { action: 'save_draft', id: 0, rev: '', ...base, body: 'inizio' })).json;
        const seen = (await bob.get('/api/webmail.php?action=get&id=' + d.id)).json.message;
        assert.equal(seen.rev, d.rev, 'both tabs know the same draft');
        const one = (await wm(bob, { action: 'save_draft', id: d.id, rev: d.rev, ...base, body: 'prima scheda' })).json;
        assert.deepEqual([one.id, one.copy], [d.id, false]);
        const two = (await wm(bob, { action: 'save_draft', id: d.id, rev: seen.rev, ...base, body: 'seconda scheda' })).json;
        assert.equal(two.copy, true); assert.notEqual(two.id, d.id);
        assert.deepEqual(drafts().map((x) => x.body), ['prima scheda', 'seconda scheda']);
        assert.equal((await wm(bob, { action: 'send', draft_id: d.id, draft_rev: seen.rev, ...base, body: 'spedita' })).json.success, true);
        assert.equal(drafts().length, 2, 'the draft changed meanwhile stays');
        assert.equal((await wm(bob, { action: 'send', draft_id: two.id, draft_rev: two.rev, ...base, body: 'spedita 2' })).json.success, true);
        assert.deepEqual(drafts().map((x) => x.body), ['prima scheda']);
    });

    test('a row of the list names every message of its conversation (not the trash, not other people)', async () => {
        const add = (who, subject, folder = 'inbox') => site.db("INSERT INTO mail_inbox (account_id, folder, from_addr, to_addr, subject, body, created_at) VALUES ((SELECT id FROM accounts WHERE username = ?), ?, 'x@y.it', 'z@y.it', ?, 't', 5) RETURNING id", [who, folder, subject])[0].id;
        const mine = [add('wm_bob', 'Cena sociale'), add('wm_bob', 'Re: cena sociale', 'sent'), add('wm_bob', 'R: Cena sociale')];
        add('wm_bob', 'Cena sociale', 'trash'); add('wm_admin', 'Cena sociale');
        const r = (await bob.get('/api/webmail.php?action=list&folder=inbox')).json.rows.find((x) => /cena sociale/i.test(x.subject));
        assert.deepEqual([r.nthread, r.ids.sort((a, b) => a - b)], [3, mine]);
    });

    test('a full mailbox: files from another person are refused with a clear error, mail from outside comes in without its original', async () => {
        clear();
        const bobId = site.db("SELECT id FROM accounts WHERE username = 'wm_bob'")[0].id;
        site.db("INSERT INTO mail_files (account_id, message_id, name, mime, size, stored, created_at) VALUES (?, 1, 'big', 'x/y', ?, 'nofile', 1)", [bobId, 300 * 1024 * 1024 - 10]);
        site.db('DELETE FROM mail_files WHERE message_id IS NULL AND queue_id IS NULL');
        const fd = new FormData(); fd.append('action', 'upload'); fd.append('file', new Blob(['twenty bytes, or more']), 'a.txt');
        const up = await (await fetch(`${site.base}/api/webmail.php`, { method: 'POST', headers: { Cookie: admin.cookieHeader(), 'X-CSRF-Token': admin.csrf }, body: fd })).json();
        const from = (await admin.get('/api/webmail.php?action=boot')).json.addresses[0].id;
        const msg = { action: 'send', from_id: from, to: 'bob@talvera.site', subject: 'Pieno', body: 'x' };
        const r = await wm(admin, { ...msg, file_ids: [up.id] });
        assert.deepEqual([r.status, r.json.code], [413, 'quota_to']); assert.match(r.json.error, /bob@talvera\.site/);
        assert.equal((await wm(admin, msg)).json.success, true, 'the text alone goes');
        assert.equal((await inbound({ to: 'bob@talvera.site', from: 'z@g.com', subject: 'Pieno fuori', text: 'testo', raw: 'R'.repeat(100) }, 's3cret-s3cret')).status, 200);
        assert.deepEqual(site.db("SELECT body, raw FROM mail_inbox WHERE subject = 'Pieno fuori'"), [{ body: 'testo', raw: '' }]);
        site.db("DELETE FROM mail_files WHERE stored = 'nofile'");
        await inbound({ to: 'bob@talvera.site', from: 'z@g.com', subject: 'Posto', text: 'testo', raw: 'R'.repeat(100) }, 's3cret-s3cret');
        assert.equal(site.db("SELECT length(raw) n FROM mail_inbox WHERE subject = 'Posto'")[0].n, 100);
    });
});
