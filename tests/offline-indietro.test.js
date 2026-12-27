// tests/offline-indietro.test.js — the phone's Back button (js/back-step.js) and the games without internet (js/offline.js, pages/giochi-sw.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const VBBack = require('../public/js/back-step.js');
const pub = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');

/** A window with just a history. back() below the first entry = the person left the page. */
function fakeWindow() {
    const stack = [null]; let onpop; const w = { left: false };
    w.history = { get state() { return stack[stack.length - 1]; }, pushState: (s) => stack.push(s), back: () => { if (stack.length === 1) { w.left = true; return; } stack.pop(); onpop({}); } };
    w.addEventListener = (n, f) => { onpop = f; };
    w.depth = () => stack.length;
    return w;
}

test('Back: one step at a time while something is open, then it leaves the page at once', () => {
    const w = fakeWindow(); const open = []; let sync;
    sync = VBBack(() => open.length > 0, () => { open.pop(); sync(); }, w);
    sync(); assert.equal(w.depth(), 1, 'nothing open: the history is untouched');
    open.push('room'); sync(); open.push('sheet'); sync(); sync();
    assert.equal(w.depth(), 2, 'one extra entry, however many redraws');
    w.history.back(); assert.deepEqual(open, ['room']); assert.equal(w.depth(), 2);
    w.history.back(); assert.deepEqual(open, []); assert.equal(w.depth(), 1);
    w.history.back(); assert.ok(w.left, 'no dead press');
    // closed with a button instead of Back: the extra entry goes away by itself
    const w2 = fakeWindow(); let on = true; const s2 = VBBack(() => on, () => {}, w2);
    s2(); on = false; s2(); assert.equal(w2.depth(), 1);
});

test('service worker: the API is never touched; a page is saved without its room code; a new version of a file replaces the old one', async () => {
    const store = new Map(), handlers = {};
    const url = (k) => (typeof k === 'string' ? k : k.href || k.url);
    const cache = { match: async (k, o) => store.get(url(k)) || (o && o.ignoreSearch ? [...store].find(([u]) => u.split('?')[0] === url(k).split('?')[0])?.[1] : undefined),
        put: async (k, v) => { store.set(url(k), v); }, delete: async (k) => store.delete(url(k)), keys: async () => [...store.keys()].map((u) => ({ url: u })) };
    let online = true;
    const res = (body) => ({ ok: true, redirected: false, type: 'basic', body, status: 200, headers: { 'X-Csp': 'kept' }, clone() { return this; }, text: async () => '<header><a class="user" href="account.php">mario_rossi</a></header>' + body });
    vm.runInNewContext(read('pages/giochi-sw.js'), { URL, Promise, Error, Set, Response, setTimeout: (f, ms) => setTimeout(f, ms).unref(), caches: { open: async () => cache },
        fetch: async (r) => { if (!online) throw new Error('offline'); return res(url(r)); },
        self: { location: new URL('https://x.test/pages/giochi-sw.js'), addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: {} } });
    const go = async (u) => {
        let out; const waits = [];
        handlers.fetch({ request: { url: 'https://x.test' + u, method: 'GET', headers: new Headers() }, respondWith: (p) => { out = p; }, waitUntil: (p) => waits.push(p) });
        const r = out && await out; await Promise.all(waits); return r;
    };
    assert.equal(await go('/api/spia.php?action=state'), undefined);
    await go('/pages/spia.html?room=ABCD'); await go('/pages/giochi.php?g=solo&lang=it');
    await go('/js/a.js?v=1000000001'); await go('/js/a.js?v=1000000002');
    assert.deepEqual([...store.keys()].sort(), ['https://x.test/js/a.js?v=1000000002', 'https://x.test/pages/giochi.php?g=solo', 'https://x.test/pages/spia.html']);
    online = false;
    assert.ok(await go('/pages/spia.html')); assert.ok(await go('/js/a.js?v=1000000002'));
    await assert.rejects(go('/pages/lupus.html'), /offline/);
    const shelf = await go('/pages/giochi.php?g=solo');
    assert.equal(shelf.headers.get('X-Csp'), 'kept');
    assert.match(await shelf.text(), /^<header><\/header>.*g=solo/, 'the saved page does not show the name of who was signed in');
});

test('the pages load what they need: Back and QR in every room game, offline copy and manifest in the games that need no server', () => {
    const pages = fs.readdirSync(path.join(pub, 'pages')).filter((f) => f.endsWith('.html'));
    for (const f of pages) {
        const s = read('pages/' + f);
        if (s.includes('js/spia/app.js')) assert.ok(s.indexOf('js/back-step.js') > 0 && s.indexOf('js/back-step.js') < s.indexOf('js/spia/app.js') && s.includes('vendor/qrcode.js'), f);
        if (s.includes('js/offline.js')) assert.match(s, /rel="manifest"/, f);
    }
    for (const f of ['spia', 'nonhomai', 'solitario', 'tetris', 'tris', 'spider', 'freecell', 'sokoban', 'vero', 'altobasso', 'detective', 'cantina']) assert.ok(read(`pages/${f}.html`).includes('js/offline.js'), f);
    assert.match(read('js/giochi.js'), /serviceWorker\.ready.*keep: .*\.ways a/, 'the start page of the games saves its two shelves');
    for (const i of JSON.parse(read('assets/giochi/manifest.json')).icons) assert.ok(fs.existsSync(path.join(pub, 'assets/giochi', i.src)), i.src);
});
