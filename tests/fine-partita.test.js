// tests/fine-partita.test.js — end-of-game row (VBFx.end / endClear) and the way back to the solo games
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const pages = path.join(__dirname, '..', 'public', 'pages');
const fxPath = path.join(__dirname, '..', 'public', 'js', 'arcade-fx.js');

/** Just enough DOM for the helper: elements with children, id lookup, after(), remove(), click listeners. */
function fakeDom() {
    const all = [];
    const el = (tag) => {
        const e = { tag, dataset: {}, children: [], listeners: {}, id: '', className: '', textContent: '', href: '', clicks: 0 };
        e.append = (...c) => e.children.push(...c);
        e.addEventListener = (n, f) => { e.listeners[n] = f; };
        e.click = () => { e.clicks++; if (e.listeners.click) e.listeners.click(); };
        e.after = (n) => { e.next = n; all.push(n); };
        e.remove = () => { all.splice(all.indexOf(e), 1); };
        return e;
    };
    const msg = el('div');
    const doc = { createElement: el, querySelector: (s) => (s === '.ar-msg' ? msg : null), getElementById: (i) => all.find((e) => e.id === i) || null };
    return { doc, msg, all };
}

test('VBFx.end: row under the result with Play again (clicks New), Leaderboard only when asked, Other games link', () => {
    const { doc, msg, all } = fakeDom();
    globalThis.document = doc;
    delete require.cache[fxPath];
    const fx = require(fxPath);
    const newBtn = doc.createElement('button');
    fx.end(newBtn, true);
    const row = msg.next;
    assert.equal(row.id, 'ar-end');
    assert.deepEqual(row.children.map((c) => c.dataset.i18n), ['end_again', 'end_top', 'end_more']);
    assert.equal(row.children[2].href, 'giochi.php?g=solo');
    row.children[0].click();
    assert.equal(newBtn.clicks, 1, 'Play again presses the New button');
    assert.equal(all.length, 0, 'and the row is gone');
    fx.end(newBtn, false);
    assert.deepEqual(msg.next.children.map((c) => c.dataset.i18n), ['end_again', 'end_more']);
    fx.end(null, false);   // no New button (daily word): only the way out; an old row is replaced, never doubled
    assert.equal(all.length, 1);
    assert.deepEqual(msg.next.children.map((c) => c.dataset.i18n), ['end_more']);
    fx.endClear();
    assert.equal(all.length, 0);
    delete globalThis.document;
});

test('every solo page goes back to giochi.php?g=solo, never to the bare list', () => {
    const TABLE = ['segnapunti.html', 'sorteggio.html', 'domande.html', 'appuntamento.html', 'conosci.html', 'spese.html', 'quando.html', 'pronostici.html'];   // on the group shelf: they go back there
    for (const f of TABLE) assert.match(fs.readFileSync(path.join(pages, f), 'utf8'), /<a [^>]*href="giochi\.php\?g=friends"/, f);
    const solo = fs.readdirSync(pages).filter((f) => f.endsWith('.html') && !TABLE.includes(f) && /href="giochi\.php[^"]*"/.test(fs.readFileSync(path.join(pages, f), 'utf8')));
    assert.ok(solo.length >= 18, 'found the solo pages');
    for (const f of solo) assert.match(fs.readFileSync(path.join(pages, f), 'utf8'), /<a [^>]*href="giochi\.php\?g=solo"/, f);
    for (const f of solo) assert.doesNotMatch(fs.readFileSync(path.join(pages, f), 'utf8'), /href="giochi\.php"/, f);
});
