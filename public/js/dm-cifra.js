// public/js/dm-cifra.js — end-to-end encryption of the private messages, with WebCrypto only. js/chat.js decides when; here is how.
//  - each person has an ECDH P-256 key pair. The public half is on the server; the private one is made in the browser and kept there, not exportable;
//  - a copy of the private key is on the server wrapped with AES-256-GCM under a key made from the recovery phrase (PBKDF2-SHA-256): the phrase never leaves the browser;
//  - a message is AES-256-GCM under a key made with HKDF from the shared secret of the pair, a random IV for each one, and sender and recipient as additional data.
// Known limits (written for people in pages/chat.php): no forward secrecy, the server sees who, when and how long. Tests: tests/dm-cifra.test.js.
(function (root) {
    'use strict';
    const C = root.crypto || require('node:crypto').webcrypto;
    const ITERATIONS = 600000, MAX_ITERATIONS = 5000000;
    const EC = { name: 'ECDH', namedCurve: 'P-256' };
    const utf8 = (s) => new TextEncoder().encode(s);

    const b64 = (buf) => btoa(Array.from(new Uint8Array(buf), (x) => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const unb64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

    /** A new recovery phrase: 24 random characters (120 bits) in groups of four, without the letters that look like numbers. */
    const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const newPhrase = () => Array.from(C.getRandomValues(new Uint8Array(24)), (x) => ALPHABET[x % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
    /** The phrase as it was made, however it is typed: small letters, spaces, O for 0, I or L for 1. */
    const cleanPhrase = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

    async function phraseKey(phrase, salt, iterations) {
        const base = await C.subtle.importKey('raw', utf8(cleanPhrase(phrase)), 'PBKDF2', false, ['deriveKey']);
        return C.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    const importPrivate = (pkcs8, extractable) => C.subtle.importKey('pkcs8', pkcs8, EC, extractable, ['deriveBits']);

    /** A new pair for this person: { pub, priv (not exportable), wrapped: { salt, iv, iter, data } }. */
    async function newKeys(userId, phrase) {
        const pair = await C.subtle.generateKey(EC, true, ['deriveBits']);
        const pkcs8 = new Uint8Array(await C.subtle.exportKey('pkcs8', pair.privateKey));
        const salt = C.getRandomValues(new Uint8Array(16)), iv = C.getRandomValues(new Uint8Array(12));
        const data = await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(`vb-dm-key:${userId}`) }, await phraseKey(phrase, salt, ITERATIONS), pkcs8);
        const priv = await importPrivate(pkcs8, false);
        pkcs8.fill(0);
        return { pub: b64(await C.subtle.exportKey('raw', pair.publicKey)), priv, wrapped: { salt: b64(salt), iv: b64(iv), iter: ITERATIONS, data: b64(data) } };
    }

    /** The private key from the copy on the server. Fails with a wrong phrase, or when it is not the key that belongs to `pub`. */
    async function unwrap(userId, pub, wrapped, phrase) {
        if (!(wrapped.iter >= ITERATIONS && wrapped.iter <= MAX_ITERATIONS)) throw new Error('iterations');
        const key = await phraseKey(phrase, unb64(wrapped.salt), wrapped.iter);
        const pkcs8 = new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: unb64(wrapped.iv), additionalData: utf8(`vb-dm-key:${userId}`) }, key, unb64(wrapped.data)));
        const jwk = await C.subtle.exportKey('jwk', await importPrivate(pkcs8, true));
        if (b64(Uint8Array.from([4, ...unb64(jwk.x), ...unb64(jwk.y)])) !== pub) throw new Error('another key');
        const priv = await importPrivate(pkcs8, false);
        pkcs8.fill(0);
        return priv;
    }

    /** The key of a conversation. `me` and `other`: { id, pub }. Both sides get the same one. */
    async function pairKey(priv, me, other) {
        const theirs = await C.subtle.importKey('raw', unb64(other.pub), EC, false, []);
        const secret = await C.subtle.importKey('raw', await C.subtle.deriveBits({ name: 'ECDH', public: theirs }, priv, 256), 'HKDF', false, ['deriveKey']);
        const info = [me, other].sort((a, b) => a.id - b.id).map((p) => `${p.id}:${p.pub}`).join('|');
        return C.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf8('vb-dm-v1'), info: utf8(info) }, secret, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }

    const bound = (from, to) => utf8(`vb-dm-v1:${from}>${to}`);
    /** Text -> base64url(IV + ciphertext), good only from `from` to `to`. */
    async function encrypt(key, from, to, text) {
        const iv = C.getRandomValues(new Uint8Array(12));
        const data = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bound(from, to) }, key, utf8(text)));
        return b64(Uint8Array.from([...iv, ...data]));
    }
    async function decrypt(key, from, to, body) {
        const raw = unb64(body);
        return new TextDecoder().decode(await C.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: bound(from, to) }, key, raw.slice(12)));
    }

    // 20 digits for each person, one after the other: whoever sits in the middle would have to copy a given number, not just find two that match. PBKDF2 makes each try slow.
    async function digits(p) {
        const base = await C.subtle.importKey('raw', unb64(p.pub), 'PBKDF2', false, ['deriveBits']);
        const bits = new Uint8Array(await C.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8(`vb-dm-fp:${p.id}`), iterations: 100000 }, base, 128));
        return String(bits.reduce((n, x) => n * 256n + BigInt(x), 0n) % 10n ** 20n).padStart(20, '0');
    }
    /** The safety number of a pair, the same on both sides: 8 groups of 5 digits. */
    async function fingerprint(a, b) {
        const both = await Promise.all([a, b].sort((x, y) => x.id - y.id).map(digits));
        return both.join('').replace(/(.{5})(?=.)/g, '$1 ');
    }

    /** What this browser remembers for this account (IndexedDB can hold a key that cannot be read out): "key:<pub>" -> private key, "pin:<user id>" -> the keys seen of a person. */
    function store(userId) {
        const db = new Promise((resolve, reject) => {
            const r = root.indexedDB.open(`vb-dm-${userId}`, 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => reject(r.error);
        });
        db.catch(() => {});   // said by get() and set()
        const run = async (mode, op) => {
            const tx = (await db).transaction('kv', mode), req = op(tx.objectStore('kv'));
            return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(req.result); tx.onerror = tx.onabort = () => reject(tx.error); });
        };
        return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)) };
    }

    const api = { ITERATIONS, newPhrase, cleanPhrase, newKeys, unwrap, pairKey, encrypt, decrypt, fingerprint, store };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.DmCifra = api;
})(typeof window !== 'undefined' ? window : globalThis);
