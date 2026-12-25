// tests/lingue.test.js — Spanish, French and German: the English page translated in the browser by js/lingue.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, REPO } = require('./helpers');
const L = require(path.join(REPO, 'public/js/lingue.js'));
const tools = require(path.join(REPO, 'tools/lingue.js'));
let chromium; try { ({ chromium } = require('playwright')); } catch { /* not installed: the browser part is skipped */ }

const BOOK = { lang: 'fr', exact: { 'Play': 'Jouer', 'Level': 'Niveau', 'apples': 'pommes', 'Up to # <0>players</0> in # rooms': 'Dans # salles, <0>joueurs</0> : #' }, forms: { '{0} wins': 'Victoire de {0}', '{0} scores # against {1}': 'Contre {1}, # pour {0}', '{0} of {1}': '{0} sur {1}' } };

test('a text finds its translation with symbols, icons and numbers around it, and what is unknown stays', () => {
    const t = L.make(BOOK), say = (s) => L.say(t, s);
    assert.equal(say('Play'), 'Jouer');
    assert.equal(say('▶ Play'), '▶ Jouer');
    assert.equal(say('Level 12'), 'Niveau 12');
    assert.equal(say('Level: 3'), 'Niveau : 3', 'French puts a space before the colon');
    assert.equal(say('Ada wins'), 'Victoire de Ada');
    assert.equal(say('Ada 7 scores 1.5 against Bob 9'), 'Contre Bob 9, 1.5 pour Ada 7', 'every number goes back to its place');
    assert.equal(say('2 of 5'), '2 sur 5');
    assert.equal(say('The best game of the year'), 'The best game of the year', 'a short form takes no whole sentence');
    assert.equal(say('Something else\nPlay'), 'Something else\nJouer');
});

test('the checks refuse a translation that lost a tag, a number or a name', () => {
    assert.equal(tools.fault('Up to # <0>x</0>', 'Hasta # <0>x</0>'), '');
    assert.equal(tools.fault('Up to # <0>x</0>', 'Hasta <0>x</0>'), 'numbers (#)');
    assert.equal(tools.fault('Up to # <0>x</0>', 'Hasta # x'), 'tags');
    assert.equal(tools.fault('<0>a</0> <1>b</1>', '<0>a <1>b</0></1>'), 'tags crossed');
    assert.equal(tools.fault('{0} wins', 'gana'), 'holes');
});

test('the files of the three languages: same texts, every one sound', () => {
    const keys = tools.LANGS.map((l) => { const b = tools.book(l), all = { ...b.exact, ...b.forms }; for (const k in all) assert.equal(tools.fault(k, all[k]), '', `${l}: ${k}`); assert.equal(b.lang, l); return Object.keys(all).length; });
    assert.ok(Math.min(...keys) > 5000, String(keys));
    assert.ok(Math.max(...keys) - Math.min(...keys) < 60, String(keys));
});

test('in the browser', { skip: !chromium }, async (t) => {
    const site = await startSite(), browser = await chromium.launch();
    t.after(async () => { await browser.close(); await site.stop(); });
    fs.writeFileSync(path.join(site.root, 'public/js/lingue/fr.js'), `VBLingue.add(${JSON.stringify({ ...BOOK, exact: { ...BOOK.exact, 'Say <0>hello</0> now': 'Maintenant <0>bonjour</0>', Close: 'Fermer' } })});`);
    fs.writeFileSync(path.join(site.root, 'public/prova.html'), `<!DOCTYPE html><html lang="en"><head><title>Play</title><script src="js/tema.js"></script></head><body>
        <p id="a">Say <a href="#x">hello</a> now</p><p id="b" translate="no">Play</p><button id="c" title="Close">Play</button><p id="d"></p><div lang="it" id="e">Play</div></body></html>`);
    const open = async (url, locale) => { const p = await (await browser.newContext({ locale })).newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); await p.goto(site.base + url); await p.waitForFunction(() => document.documentElement.style.visibility === ''); return p; };
    const text = (p, s) => p.locator(s).textContent();

    const p = await open('/prova.html', 'fr-CH');
    assert.equal(await p.title(), 'Jouer');
    assert.equal(await p.evaluate(() => document.documentElement.lang), 'fr');
    assert.equal(await p.locator('#a').innerHTML(), 'Maintenant <a href="#x">bonjour</a>');
    assert.deepEqual([await text(p, '#b'), await text(p, '#c'), await p.getAttribute('#c', 'title'), await text(p, '#e')], ['Play', 'Jouer', 'Fermer', 'Play']);
    await p.evaluate(() => { document.getElementById('d').textContent = 'Ada wins'; document.getElementById('c').textContent = 'Level 4'; });
    assert.deepEqual([await text(p, '#d'), await text(p, '#c')], ['Victoire de Ada', 'Niveau 4'], 'what a script writes later');
    const asked = new Promise((r) => p.once('dialog', (d) => { r(d.message()); d.dismiss(); }));
    await p.evaluate(() => { confirm('Play'); });
    assert.equal(await asked, 'Jouer');
    assert.deepEqual(p.errors, []);

    const it = await open('/prova.html', 'it-IT');
    assert.equal(await text(it, '#c'), 'Play', 'nothing is loaded for who reads English or Italian');
    assert.equal(await it.evaluate(() => typeof VBLingue), 'undefined');

    for (const url of ['/index.php?lang=es', '/pages/snake.html?lang=es', '/pages/spia.html?lang=es', '/pages/poker.php?lang=es', '/pages/strumenti.php?tool=conta&lang=es']) {
        const e = await open(url, 'en-GB');
        assert.equal(await e.evaluate(() => document.documentElement.lang + (/vb_lang=(..)/.exec(document.cookie) || [])[1]), url.includes('spia') ? 'esundefined' : 'eses', url);
        assert.deepEqual(e.errors, [], url);
    }
    // the menu of the languages of a static page: back to Italian
    const s = await open('/pages/snake.html?lang=es', 'en-GB');
    assert.equal(await s.locator('#vb-lang select').inputValue(), 'es');
    await Promise.all([s.waitForURL((u) => !u.search), s.locator('#vb-lang select').selectOption('it')]);
    await s.waitForFunction(() => document.documentElement.lang === 'it');
});
