// tests/dm-cifra.test.js — end-to-end encryption of the private messages: the crypto (js/dm-cifra.js), what the server accepts, and two real browsers
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const F = require('../public/js/dm-cifra.js');
const { startSite, Client } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

const PHRASE = 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ01';
const person = async (id) => ({ id, ...(await F.newKeys(id, PHRASE)) });
const flip = (s, i) => s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1);

test('there and back: both sides make the same key, the IV is new every time', async () => {
    const [a, b] = [await person(3), await person(12)];
    const ka = await F.pairKey(a.priv, a, b), kb = await F.pairKey(b.priv, b, a);
    for (const text of ['ciao', 'due\nrighe è 🎉', 'x'.repeat(1000), '漢'.repeat(1000)]) {
        const body = await F.encrypt(ka, 3, 12, text);
        assert.match(body, /^[A-Za-z0-9_-]{39,4100}$/, 'what api/dm.php accepts');
        assert.equal(await F.decrypt(kb, 3, 12, body), text);
        assert.equal(await F.decrypt(ka, 3, 12, body), text, 'who wrote it can read it again');
    }
    assert.notEqual(await F.encrypt(ka, 3, 12, 'ciao'), await F.encrypt(ka, 3, 12, 'ciao'));
});

test('a wrong key, a changed text, swapped people: nothing opens', async () => {
    const [a, b, c] = [await person(3), await person(12), await person(40)];
    const key = await F.pairKey(a.priv, a, b), body = await F.encrypt(key, 3, 12, 'segreto');
    await assert.rejects(F.decrypt(await F.pairKey(c.priv, c, b), 3, 12, body));
    await assert.rejects(F.decrypt(await F.pairKey(c.priv, c, a), 3, 12, body));
    for (const i of [0, 20, body.length - 3]) await assert.rejects(F.decrypt(key, 3, 12, flip(body, i)), `character ${i}`);
    await assert.rejects(F.decrypt(key, 3, 12, body.slice(0, -4)));
    await assert.rejects(F.decrypt(key, 12, 3, body), 'sender and recipient swapped');
    await assert.rejects(F.decrypt(key, 3, 40, body));
    await assert.rejects(F.decrypt(await F.pairKey(a.priv, a, { ...b, id: 13 }), 3, 12, body), 'the ids are part of the key too');
    await assert.rejects(F.pairKey(a.priv, a, { id: 12, pub: flip(b.pub, 30) }), 'a public key that is not a point of the curve');
});

test('the private key: not exportable, wrapped with the phrase (at least 600000 rounds, random salt), opened only by it', async () => {
    const a = await person(3);
    assert.equal(a.priv.extractable, false);
    await assert.rejects(webcrypto.subtle.exportKey('pkcs8', a.priv));
    assert.ok(a.wrapped.iter >= 600000);
    assert.notEqual(a.wrapped.salt, (await person(3)).wrapped.salt);

    const again = await F.unwrap(3, a.pub, a.wrapped, ' abcd efgh jkmn pqrs tvwx yzo1 ');
    assert.equal(again.extractable, false);
    const b = await person(12), body = await F.encrypt(await F.pairKey(b.priv, b, a), 12, 3, 'per il telefono nuovo');
    assert.equal(await F.decrypt(await F.pairKey(again, a, b), 12, 3, body), 'per il telefono nuovo');

    await assert.rejects(F.unwrap(3, a.pub, a.wrapped, 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ02'), 'wrong phrase');
    await assert.rejects(F.unwrap(4, a.pub, a.wrapped, PHRASE), 'the copy of somebody else');
    await assert.rejects(F.unwrap(3, b.pub, a.wrapped, PHRASE), 'not the key the server says is mine');
    await assert.rejects(F.unwrap(3, a.pub, { ...a.wrapped, iter: 1000 }, PHRASE));
});

test('the phrase and the safety number', async () => {
    assert.match(F.newPhrase(), /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.notEqual(F.newPhrase(), F.newPhrase());
    const [a, b, c] = [await person(3), await person(12), await person(12)];
    const n = await F.fingerprint(a, b);
    assert.match(n, /^(\d{5} ){7}\d{5}$/);
    assert.equal(await F.fingerprint(b, a), n, 'the same on both sides');
    assert.notEqual(await F.fingerprint(a, c), n, 'another key, another number');
});

test.describe('the server and the page', () => {
    let site, alice, bob, carol;
    const ids = {}, keys = {};
    const dm = (c, body, opts) => c.post('/api/dm.php', body, opts);
    const thread = async (c, who) => (await c.get(`/api/dm.php?action=thread&with=${ids[who]}`)).json;
    const putKey = async (c, name, replace = null) => {
        const k = await F.newKeys(ids[name], PHRASE);
        const r = await dm(c, { action: 'key', public: k.pub, wrapped: k.wrapped, replace });
        if (r.json.success) keys[name] = { ...k, id: ids[name], keyId: r.json.id };
        return r;
    };
    const sealed = async (from, to, text) => ({ action: 'send', to: ids[to], from_key: keys[from].keyId, to_key: keys[to].keyId,
        body: await F.encrypt(await F.pairKey(keys[from].priv, keys[from], keys[to]), ids[from], ids[to], text) });

    test.before(async () => {
        site = await startSite();
        alice = new Client(site); await alice.register('alice');
        bob = new Client(site); await bob.register('bob');
        carol = new Client(site); await carol.register('carol');
        for (const r of site.db('SELECT id, username FROM accounts')) ids[r.username] = r.id;
    });
    test.after(() => site.stop());

    test('a key: signed in, with CSRF, well made; only its owner gets the wrapped copy', async () => {
        const k = await F.newKeys(ids.alice, PHRASE);
        const good = { action: 'key', public: k.pub, wrapped: k.wrapped, replace: null };
        assert.equal((await dm(await new Client(site).init(), good)).status, 401);
        assert.equal((await dm(alice, good, { csrf: false })).status, 403);
        for (const bad of [{ public: 'x' }, { public: k.pub.slice(1) }, { wrapped: null }, { wrapped: { ...k.wrapped, iter: 1000 } }, { wrapped: { ...k.wrapped, salt: '' } }, { wrapped: { ...k.wrapped, data: 'a'.repeat(5000) } }]) {
            site.db('DELETE FROM rate_limits');
            assert.equal((await dm(alice, { ...good, ...bad })).status, 400, JSON.stringify(bad).slice(0, 60));
        }
        assert.equal((await dm(alice, { action: 'enc', on: true })).status, 404, 'no key yet');
        assert.equal((await putKey(alice, 'alice')).status, 200);
        assert.equal((await putKey(alice, 'alice')).status, 409, 'another device made one meanwhile: never replaced without saying so');
        const mine = (await alice.get('/api/dm.php?action=my_key')).json.key;
        assert.deepEqual([mine.pub, mine.active, mine.wrapped], [keys.alice.pub, true, keys.alice.wrapped]);
        assert.ok(!(await bob.get(`/api/dm.php?action=thread&with=${ids.alice}`)).text.includes(keys.alice.wrapped.data));
        assert.equal((await bob.get('/api/dm.php?action=my_key')).json.key, null);
    });

    test('with one side only the messages stay readable; with both the server refuses a readable one', async () => {
        assert.equal((await dm(alice, { action: 'send', to: ids.bob, body: 'vecchio, in chiaro' })).status, 200);
        await putKey(bob, 'bob');
        const refused = await dm(alice, { action: 'send', to: ids.bob, body: 'in chiaro' });
        assert.deepEqual([refused.status, refused.json.code], [409, 'needs_encryption']);

        const sent = await dm(alice, await sealed('alice', 'bob', 'segretissimo'));
        assert.equal(sent.status, 200);
        const t = await thread(bob, 'alice');
        assert.deepEqual(t.messages.map((m) => m.enc), [null, [keys.alice.keyId, keys.bob.keyId]]);
        assert.equal(t.messages[0].body, 'vecchio, in chiaro', 'the old ones can still be read');
        assert.deepEqual([t.enc.me.active, t.enc.other.active, t.enc.had, t.enc.pubs[keys.alice.keyId]], [true, true, true, keys.alice.pub]);
        const m = t.messages[1];
        assert.equal(await F.decrypt(await F.pairKey(keys.bob.priv, keys.bob, keys.alice), m.from, m.to, m.body), 'segretissimo');
        assert.ok(!JSON.stringify(site.db('SELECT * FROM dm_messages')).includes('segretissimo'));

        assert.equal((await dm(alice, { action: 'send', to: ids.carol, body: 'carol non cifra' })).status, 200);
        assert.equal((await dm(alice, { ...(await sealed('alice', 'bob', 'x')), to: ids.carol })).json.code, 'encryption_off');
        for (const body of ['corto', 'a'.repeat(4101), 'testo in chiaro con spazi, abbastanza lungo da sembrare vero']) {
            assert.equal((await dm(alice, { ...(await sealed('alice', 'bob', 'x')), body })).status, 400);
        }
    });

    test('a new key: the messages sealed for the old one are refused, the old public key stays, its wrapped copy goes', async () => {
        const old = keys.bob, late = await sealed('alice', 'bob', 'in ritardo');
        site.db('DELETE FROM rate_limits');
        assert.equal((await putKey(bob, 'bob', old.keyId)).status, 200);
        assert.equal((await dm(alice, late)).json.code, 'key_changed');
        const { enc } = await thread(alice, 'bob');
        assert.deepEqual([enc.other.pub, enc.pubs[old.keyId]], [keys.bob.pub, old.pub]);
        assert.equal(site.db('SELECT wrapped FROM dm_keys WHERE id = ?', [old.keyId])[0].wrapped, '');
    });

    test('switched off: the server says so in the poll, and accepts readable messages again', async () => {
        const state = async () => (await alice.get(`/api/dm.php?action=since&after=0&with=${ids.bob}`)).json.enc_state;
        const before = await state();
        assert.equal((await thread(alice, 'bob')).enc.state, before);
        assert.equal((await dm(bob, { action: 'enc', on: false })).json.success, true);
        assert.notEqual(await state(), before);
        assert.equal((await dm(alice, await sealed('alice', 'bob', 'x'))).json.code, 'encryption_off');
        assert.equal((await dm(alice, { action: 'send', to: ids.bob, body: 'di nuovo in chiaro' })).status, 200);
        await dm(bob, { action: 'enc', on: true });
        assert.equal(await state(), before);
    });

    test('my data: the export has the sealed text and my key; deleting the account takes the keys away', async () => {
        const data = (await bob.get('/api/account_data.php?action=export')).json;
        assert.ok(data.private_messages.some((m) => m.encrypted === 1 && /^[A-Za-z0-9_-]+$/.test(m.body)));
        assert.ok(data.message_keys.some((k) => k.public_key === keys.bob.pub));
        assert.ok(!JSON.stringify(data.message_keys).includes(keys.alice.pub));
        assert.equal((await bob.post('/api/account_data.php', { action: 'delete', password: 'password123' })).json.success, true);
        assert.equal(site.db('SELECT COUNT(*) AS n FROM dm_keys WHERE user_id = ?', [ids.bob])[0].n, 0);
        assert.equal(site.db('SELECT COUNT(*) AS n FROM dm_keys WHERE user_id = ?', [ids.alice])[0].n, 1);
    });
});

test('two browsers: switch on, write, compare the number, a new device with the phrase, a changed key, never back to readable by itself', { skip: !chromium && 'Playwright missing' }, async () => {
    const site = await startSite(), browser = await chromium.launch();
    try {
        const open = async (name, again = false) => {
            const c = new Client(site);
            await (again ? c.login(name) : c.register(name));
            const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', locale: 'en-US' });
            await ctx.addCookies([...c.cookies].map(([n, value]) => ({ name: n, value, url: site.base })).concat({ name: 'vb_lang', value: 'en', url: site.base }));
            const p = await ctx.newPage();
            p.errors = [];
            p.on('pageerror', (e) => p.errors.push(e.message));
            p.on('dialog', (d) => d.accept());
            await p.goto(site.base + '/pages/chat.php#dm');
            return p;
        };
        const options = async (p) => { await p.click('#cx-more'); await p.click('#dm-options-btn'); };
        const switchOn = async (p) => {
            await options(p);
            await p.click('#dm-enc button:has-text("Switch on")');
            const phrase = await p.locator('#dm-enc output').innerText();
            await p.check('.dm-saved input');
            await p.click('#dm-enc button:has-text("Switch on")');
            await p.waitForSelector('#dm-enc :text("your key is in this browser")');
            await p.click('#dm-options-close');
            return phrase;
        };
        const talk = async (p, name) => { await p.fill('#cx-search', name); await p.click(`#cx-people .cx-item:has-text("${name}")`); await p.waitForFunction(() => document.querySelector('#dm-state summary').textContent); };
        const write = async (p, text) => { await p.fill('#cx-text', text); await p.press('#cx-text', 'Enter'); };
        const sees = (p, text, sel = '.m-body') => p.waitForSelector(`#cx-log ${sel}:has-text("${text}")`, { timeout: 9000 });
        const state = (p, text) => p.waitForFunction((t) => document.querySelector('#dm-state summary').textContent === t, text, { timeout: 9000 });
        const last = () => site.db('SELECT body, from_key FROM dm_messages ORDER BY id DESC LIMIT 1')[0];
        const number = async (p) => { await p.waitForFunction(() => document.querySelector('#dm-number').textContent.length === 47); return p.locator('#dm-number').textContent(); };

        const ann = await open('ann'), ben = await open('ben');
        await talk(ann, 'ben'); await talk(ben, 'ann');
        await write(ann, 'readable for now'); await sees(ben, 'readable for now');
        assert.equal(last().body, 'readable for now');

        const annPhrase = await switchOn(ann);
        await state(ann, 'Not encrypted');
        await switchOn(ben);
        await state(ann, 'Encrypted'); await state(ben, 'Encrypted');   // ann hears it from the poll
        await write(ann, 'only for you'); await sees(ben, 'only for you');
        assert.ok(last().from_key && !last().body.includes('only'));
        await write(ben, 'answer'); await sees(ann, 'answer');
        assert.equal(await number(ann), await number(ben));
        await sees(ben, 'not encrypted', '.m:has-text("readable for now") .dm-open');

        // another browser of ann: closed until the phrase
        const ann2 = await open('ann', true);
        await talk(ann2, 'ben');
        await state(ann2, 'Encrypted, but on hold');
        await sees(ann2, 'write your recovery phrase');
        const before = last().body;
        await write(ann2, 'must not go');
        await ann2.waitForFunction(() => document.querySelector('#dm-note').textContent.startsWith('Not sent'));
        assert.equal(last().body, before);
        assert.equal(await ann2.inputValue('#cx-text'), 'must not go', 'what was written is still there');
        await ann2.fill('.dm-phrase input', 'WRONG'); await ann2.click('.dm-phrase button');
        await ann2.waitForSelector('.dm-phrase :text("not right")');
        await ann2.fill('.dm-phrase input', annPhrase.toLowerCase()); await ann2.click('.dm-phrase button');
        await sees(ann2, 'only for you'); await sees(ann2, 'answer');

        // ben makes new keys: ann is warned and nothing goes until she says so
        await options(ben); await ben.click('#dm-enc button:has-text("new keys")');
        await ben.check('.dm-saved input'); await ben.click('#dm-enc button:has-text("Switch on")');
        await ben.waitForSelector('#dm-enc :text("your key is in this browser")'); await ben.click('#dm-options-close');
        await ann.waitForSelector('#dm-alert:has-text("has changed")', { timeout: 9000 });
        await write(ann, 'after the change');
        await ann.waitForFunction(() => document.querySelector('#dm-note').textContent.startsWith('Not sent'));
        assert.equal(last().body, before);
        assert.equal(await number(ann), await number(ben), 'the number to compare is the new one');
        await ann.click('#dm-alert button'); await state(ann, 'Encrypted');
        await write(ann, 'after the change'); await sees(ben, 'after the change');
        await sees(ben, 'only for you'); await sees(ann, 'answer');   // both still read the old ones

        // ben switches it off: ann's page does not write readable text by itself
        await options(ben); await ben.click('#dm-enc button:has-text("Switch off")'); await ben.waitForSelector('#dm-enc :text("Off.")'); await ben.click('#dm-options-close');
        await ann.waitForSelector('#dm-alert:has-text("switched the encryption off")', { timeout: 9000 });
        const sealed = last().body;
        await write(ann, 'readable again');
        await ann.waitForFunction(() => document.querySelector('#dm-note').textContent.startsWith('Not sent'));
        assert.equal(last().body, sealed);
        await ann.click('#dm-alert button'); await ann.waitForSelector('#dm-alert', { state: 'hidden' });   // the line above says "Not encrypted" already before
        await write(ann, 'readable again'); await sees(ben, 'readable again');
        assert.equal(last().body, 'readable again');
        for (const p of [ann, ben, ann2]) assert.deepEqual(p.errors, []);
    } finally { await browser.close(); await site.stop(); }
});
