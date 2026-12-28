// tools/build-vault.js — writes public/assets/vault/rooms.json, the encrypted sheets of pages/vault.php (js/vault.js opens them).
//   node tools/build-vault.js [folder [file]]      folder: where segreti.js is (default $VAULT_DIR, then ~/Documents/vector-box-note/vault); never in this repo.
// segreti.js exports boxes = [{id, names, hour, pc, hints: [{it, en, es, fr, de} x3], text: {it, …}}], last = one more, with gift, and replies = [{words, text}].
// A sheet is AES-GCM with a random key of its own, and that key is locked once with every name that opens it: the words are nowhere in the site.
// The random keys stay in chiavi.json next to segreti.js: with new ones, who already opened a sheet would lose it.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { randomBytes, createCipheriv, pbkdf2Sync, hkdfSync } = require('crypto');
const { plain, ROUNDS } = require('../public/js/vault.js');
const dir = path.resolve(process.argv[2] || process.env.VAULT_DIR || path.join(os.homedir(), 'Documents/vector-box-note/vault'));
const { boxes, last, replies } = require(path.join(dir, 'segreti.js'));

const file = path.join(dir, 'chiavi.json'), kept = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { salt: randomBytes(16).toString('base64'), keys: {} };
const seal = (key, text) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv); return Buffer.concat([iv, c.update(text), c.final(), c.getAuthTag()]).toString('base64'); };   // iv, text, tag in one piece
const slow = new Map(), stretch = (word) => { if (!slow.has(word)) slow.set(word, pbkdf2Sync(plain(word), Buffer.from(kept.salt, 'base64'), ROUNDS, 32, 'sha256')); return slow.get(word); };
const pack = (words, content, key = randomBytes(32), salt = randomBytes(16)) => ({
    salt: salt.toString('base64'), locks: words.map((w) => seal(Buffer.from(hkdfSync('sha256', stretch(w), salt, '', 32)), key)), sheet: seal(key, JSON.stringify(content)),
});
const box = ({ id, names, hour, pc, text, gift }) => {
    const k = kept.keys[id] ??= { key: randomBytes(32).toString('base64'), salt: randomBytes(16).toString('base64') };
    return { id, pc, ...pack(names, { name: names[0], hour, text, gift }, Buffer.from(k.key, 'base64'), Buffer.from(k.salt, 'base64')) };
};

const all = [...boxes, last], words = [...all.flatMap((b) => b.names), ...replies.flatMap((r) => r.words)].map(plain);
if (new Set(words).size !== words.length) throw new Error('the same word twice');
const lamp = randomBytes(32);   // the hints are only kept out of sight: their key is in the file
const out = { salt: kept.salt, lamp: lamp.toString('base64'), hints: seal(lamp, JSON.stringify(Object.fromEntries(all.map((b) => [b.id, b.hints])))), boxes: boxes.map(box), last: box(last), replies: replies.map((r) => pack(r.words, r.text)) };
fs.writeFileSync(file, JSON.stringify(kept, null, 1), { mode: 0o600 });
fs.writeFileSync(process.argv[3] || path.join(__dirname, '../public/assets/vault/rooms.json'), JSON.stringify(out) + '\n');
console.log(`${all.length} sheets, ${replies.length} answers`);
