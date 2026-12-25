// public/pages/giochi-sw.js — service worker of the games that work without internet (registered by js/offline.js, one scope per page:
// the scope /pages/ belongs to appunti-sw.js, the notifications of the class notes).
// Pages: the network first, the saved copy when it does not answer. Files with an automatic ?v=: the saved copy first (that address never changes).
// The API is never saved.
'use strict';
const CACHE = 'vb-giochi-1';
const WAIT_MS = 4000;   // a connection that hangs counts as no connection

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const ours = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/api/');
const isPage = (url) => /\.(html|php)$/.test(url.pathname);
/** The name a file is saved under: a page without its query (?room=, ?lang=), except which shelf of the games it is. */
function keyOf(url) {
    if (!isPage(url)) return url.href;
    const g = url.searchParams.get('g');
    return url.origin + url.pathname + (g ? '?g=' + g : '');
}

async function save(url, res) {
    if (!res.ok || res.redirected || res.type !== 'basic') return;
    const cache = await caches.open(CACHE);
    if (!isPage(url)) {   // the new version of a file replaces the old one
        for (const k of await cache.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) await cache.delete(k); }
    }
    await cache.put(keyOf(url), res);
}

async function answer(event, url) {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(keyOf(url)).then((r) => r || (isPage(url) ? undefined : cache.match(url.href, { ignoreSearch: true })));
    if (/^\?v=\d{10}$/.test(url.search)) { const r = await cache.match(url.href); if (r) return r; }
    const net = fetch(event.request).then((res) => { event.waitUntil(save(url, res.clone())); return res; });
    net.catch(() => {});
    try {
        return await Promise.race([net, new Promise((_, no) => setTimeout(no, WAIT_MS, new Error('slow')))]);
    } catch (e) {
        const r = await saved();
        // the copy was made for whoever was signed in then: the bar without the name
        return r && url.pathname.endsWith('.php') ? new Response((await r.text()).replace(/<a class="user"[\s\S]*?<\/a>/, ''), r) : r || net;
    }
}

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (event.request.method === 'GET' && ours(url) && !event.request.headers.has('range')) event.respondWith(answer(event, url));
});

// The first visit loads its files before this worker is in charge: the page sends their list.
self.addEventListener('message', (event) => {
    const list = (event.data && Array.isArray(event.data.keep) ? event.data.keep : []).map((u) => new URL(u, self.location)).filter(ours);
    event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(list.map(async (url) => {
        if (!await cache.match(keyOf(url))) await save(url, await fetch(url));
    }))));
});
