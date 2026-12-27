// public/js/os-bytes.js — the bytes of the pictures, sounds and other files brought into the desktop (js/os-file.js), kept in IndexedDB of this browser: localStorage has no room for them.
// An item of the file system has only the number of its bytes (`blob`); two copies have the same one. They are never cleaned up by guessing: free() is called
// only when an item is deleted for good (or a song of Beat no longer has a sound), because a tree set aside for another account (js/os-account.js) may still need them.
(() => {
    'use strict';
    let base = null;
    const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const open = () => (base ??= new Promise((ok, no) => {
        const r = indexedDB.open('vb_os', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('bytes');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => { base = null; no(r.error); };
    }));
    const store = async (mode) => (await open()).transaction('bytes', mode);
    /** Resolves when it is really written: a full disk is an error of the transaction, not of the request. */
    const change = async (what) => { const t = await store('readwrite'); what(t.objectStore('bytes')); await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); };
    /** Everything with bytes in there. A song of Beat (js/os-ritmo.js) is a text that names the places of its sounds. */
    const all = (item) => (item.type === 'dir' ? Object.values(item.children).flatMap(all) : item.blob ? [item] : [...(item.content || '').matchAll(/"blob":"([0-9a-f]{24})","size":(\d{1,8})\b/g)].map(([, blob, size]) => ({ blob, size: +size })));
    const needed = (id) => JSON.stringify(fileSystem).includes(id) || Object.keys(localStorage).some((k) => localStorage.getItem(k).includes(id));

    window.vbBytes = {
        /** A Blob, or undefined: it was brought in with another browser. */
        get: async (id) => wait((await store('readonly')).objectStore('bytes').get(id)),
        set: (id, blob) => change((s) => s.put(blob, id)),
        /** New bytes for one item: over the old ones (`id`), or in a new place when a copy of the item uses those too. Returns the place. */
        put: async (id, blob) => {
            if (!id || JSON.stringify(fileSystem).split(id).length > 2 || Object.keys(localStorage).some((k) => k !== STORAGE_KEY && localStorage.getItem(k).includes(id))) return window.vbBytes.add(blob);
            await window.vbBytes.set(id, blob);
            return id;
        },
        del: (id) => change((s) => s.delete(id)),
        add: async (blob) => { const id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join(''); await window.vbBytes.set(id, blob); return id; },
        /** The size of all the bytes the files of this tree use. */
        total: () => [...new Map(all(fileSystem['~']).map((i) => [i.blob, i.size])).values()].reduce((a, b) => a + b, 0),
        /** After the items were deleted for good and the files saved: their bytes go too, if nobody else uses them. */
        free: (items) => { for (const i of new Set(items.flatMap(all).map((x) => x.blob))) if (!needed(i)) window.vbBytes.del(i).catch(() => { /* they stay: nothing is lost */ }); },
    };
})();
