// tests/desktop-account.test.js — the files of the desktop on the account: js/os-account.js (what is put together from two devices) and api/desktop_files.php
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');
const { vfsSame, vfsPart, vfsMerge } = require('../public/js/os-account.js');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

const f = (content, more = {}) => ({ type: 'file', content, ...more }), d = (children = {}) => ({ type: 'dir', children });
const url = '/api/desktop_files.php';
let site, ann, bob, admin;
const free = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ } };
before(async () => {
    site = await startSite();
    ann = new Client(site); await ann.register('df_ann'); free();
    bob = new Client(site); await bob.register('df_bob'); free();
    admin = await makeAdmin(site, 'df_admin');
});
after(() => site.stop());
const save = (c, rev, tree) => c.post(url, { action: 'save', rev, data: JSON.stringify(tree) });

test('two devices put together: changes, deletions, the same file changed on both, folders', () => {
    const base = d({ a: f('1'), b: f('1'), c: f('1'), dir: d({ x: f('1'), y: f('1') }) });
    const mine = d({ a: f('mine'), b: f('1'), dir: d({ x: f('1'), y: f('1'), z: f('new') }), only: f('m') });              // c deleted
    const theirs = d({ a: f('1'), b: f('theirs'), c: f('1'), dir: d({ x: f('2') }), other: f('t') });                      // y deleted
    assert.deepEqual(vfsMerge(base, mine, theirs), d({ a: f('mine'), b: f('theirs'), dir: d({ x: f('2'), z: f('new') }), other: f('t'), only: f('m') }));
    const two = vfsMerge(d({ 'n.txt': f('0'), 'n (2).txt': f('taken') }), d({ 'n.txt': f('mine'), 'n (2).txt': f('taken') }), d({ 'n.txt': f('theirs'), 'n (2).txt': f('taken') }));
    assert.deepEqual(two, d({ 'n.txt': f('theirs'), 'n (2).txt': f('taken'), 'n (3).txt': f('mine') }), 'nobody loses what they wrote');
    assert.deepEqual(vfsMerge(d({ a: f('1') }), d({ a: f('2') }), d({})), d({ a: f('2') }), 'changed here, deleted there: it stays');
    assert.deepEqual(vfsMerge(d({ a: f('1') }), d({}), d({ a: f('2') })), d({ a: f('2') }));
    assert.deepEqual(vfsMerge(d({ a: f('1') }), d({ a: d({ k: f('1') }) }), d({ a: f('2') })), d({ a: f('2'), 'a (2)': d({ k: f('1') }) }), 'a file on one side, a folder on the other');
    assert.deepEqual(vfsMerge(d(), d(), d()), d());
    assert.ok(vfsSame(f('1', { t: 1 }), f('1', { t: 2 })) && !vfsSame(f('1'), f('2')) && !vfsSame(d({ constructor: f('1') }), d({ x: f('1') })));
});

test('files brought in from the computer stay in the browser and are not lost when the rest changes', () => {
    const photo = f('', { blob: 'p1' }), mine = d({ a: f('1'), pics: d({ photo }) });
    assert.deepEqual(vfsPart(mine), d({ a: f('1'), pics: d() }));
    assert.deepEqual(vfsPart(mine, true), d({ pics: d({ photo }) }));
    assert.deepEqual(vfsMerge(d({ a: f('1'), pics: d() }), mine, d({ a: f('2'), pics: d() })), d({ a: f('2'), pics: d({ photo }) }));
});

test('the server: one copy each, only for its owner, never over a newer one', async () => {
    assert.deepEqual([(await new Client(site).get(url)).status, (await (await new Client(site).init()).post(url, { action: 'save', rev: 0, data: '{}' })).status], [401, 401]);
    assert.equal((await ann.get(url)).json.on, false);
    assert.equal((await ann.request('POST', url, { body: { action: 'save', rev: 0, data: '{}' }, csrf: false })).status, 403);
    const tree = d({ 'nota è.txt': f('segreto <b>', { t: 5 }), vuota: d(), 7: f('') });
    const one = await save(ann, 0, tree);
    assert.equal(one.status, 200, one.text);
    const back = (await ann.get(url)).json;
    assert.deepEqual(JSON.parse(back.data), tree, 'an empty folder stays a folder');
    assert.deepEqual([(await ann.get(`${url}?rev=${one.json.rev}`)).json.same, back.rev], [true, one.json.rev]);
    for (const c of [bob, admin]) { const r = await c.get(url); assert.equal(r.json.on, false); assert.ok(!r.text.includes('segreto')); }

    const old = await save(ann, 0, d());
    assert.deepEqual([old.status, old.json.on, JSON.parse(old.json.data)], [409, true, tree], 'made from an older copy');
    for (const bad of [[], 'x', null, f('x'), d({ a: { type: 'exe', content: '' } }), d({ 'a/b': f('') }), d({ a: f(3) }), { type: 'dir', children: [] }]) assert.equal((await save(ann, one.json.rev, bad)).status, 400, JSON.stringify(bad));
    assert.equal((await save(ann, one.json.rev, d({ big: f('x'.repeat(1100000)) }))).status, 413);
    assert.equal((await save(ann, one.json.rev, d(Object.fromEntries(Array.from({ length: 3100 }, (_, i) => ['f' + i, f('')]))))).status, 413);
    const odd = await save(ann, one.json.rev, d({ a: f('ok', { blob: 'id', evil: 'x', t: 'no', was: ['~', 'Desktop'] }) }));
    assert.deepEqual(JSON.parse((await ann.get(url)).json.data), d({ a: f('ok', { was: ['~', 'Desktop'] }) }), 'only what we know is kept');
    assert.ok(odd.json.rev > one.json.rev);

    free();
    assert.ok((await ann.get('/api/account_data.php?action=export')).text.includes('Desktop'), 'it is in the download of my data');
    assert.equal((await ann.post(url, { action: 'off' })).status, 200);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM desktop_files')[0].n, 0);
    assert.deepEqual([(await save(ann, odd.json.rev, d())).status, (await save(ann, odd.json.rev, d())).json.on], [409, false], 'turned off elsewhere: nothing starts again by itself');
});

test('in the browser: turned on, found on another device, changed on both, and gone from the screen for whoever comes next', { skip: !chromium && 'Playwright missing' }, async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const errors = [];
    const device = async (c) => {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block', locale: 'en-US', reducedMotion: 'reduce' });
        if (c) await ctx.addCookies([...c.cookies].map(([name, value]) => ({ name, value, url: site.base })));
        const p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (x) => x.accept());
        const open = async () => { free(); await p.goto(site.base + '/desktop.php'); await p.evaluate(() => openWindow('win-files')); };
        await open();
        return { ctx, p, open, line: p.locator('#files-account') };
    };
    const has = (x, name) => x.p.waitForFunction((n) => !!fileSystem['~'].children[n], name);
    const put = (x, name, content) => x.p.evaluate(([n, c]) => { fileSystem['~'].children[n] = { type: 'file', content: c }; saveFileSystem(); }, [name, content]);
    const server = async (want) => { for (let i = 0; i < 60; i++) { const r = site.db('SELECT data FROM desktop_files')[0]; if (r && r.data.includes(want)) return; await new Promise((ok) => setTimeout(ok, 100)); } assert.fail('never arrived: ' + want); };
    const text = (x, name) => x.p.evaluate((n) => fileSystem['~'].children[n]?.content, name);

    const guest = await device();
    assert.match(await guest.line.innerText(), /Only in this browser.*Log in/s);
    const one = await device(ann);
    await put(one, 'mine.txt', 'before');
    await one.line.getByRole('button', { name: 'Save them on the server too' }).click();
    await one.line.getByText('Also saved on the server').waitFor();
    await server('before');
    await put(one, 'later.txt', 'sent by itself'); await server('sent by itself');

    const two = await device(ann);
    await has(two, 'later.txt');
    assert.ok(await two.p.locator('#files-list li[data-name="mine.txt"]').isVisible(), 'drawn too');
    // both change, one of them the same file
    await two.ctx.setOffline(true);
    await put(two, 'mine.txt', 'from two'); await put(two, 'two.txt', '2');
    await put(one, 'mine.txt', 'from one'); await server('from one');
    await two.ctx.setOffline(false);
    await has(two, 'mine (2).txt'); await server('from two');
    assert.deepEqual([await text(two, 'mine.txt'), await text(two, 'mine (2).txt')], ['from one', 'from two']);
    await one.open(); await has(one, 'two.txt'); await has(one, 'mine (2).txt');

    // signed out: the next person on this computer does not see them, not even in the memory of the browser
    await two.ctx.clearCookies(); await two.open();
    assert.equal(await text(two, 'mine.txt'), undefined);
    assert.ok(!(await two.p.evaluate(() => JSON.stringify(localStorage))).includes('from one'));
    await put(two, 'visitor.txt', 'v');
    await two.ctx.addCookies([...ann.cookies].map(([name, value]) => ({ name, value, url: site.base })));
    await two.open(); await has(two, 'mine.txt');
    assert.equal(await text(two, 'visitor.txt'), undefined, 'the files of the visitor do not end up on the account');
    await two.ctx.clearCookies(); await two.open(); await has(two, 'visitor.txt');

    await one.line.getByRole('button', { name: 'Turn off' }).click();
    await one.line.getByRole('button', { name: 'Save them on the server too' }).waitFor();
    assert.equal(site.db('SELECT COUNT(*) AS n FROM desktop_files')[0].n, 0);
    assert.equal(await text(one, 'mine.txt'), 'from one', 'they stay here');
    assert.deepEqual(errors.filter((e) => !/Failed to fetch|NetworkError/.test(e)), []);
});
