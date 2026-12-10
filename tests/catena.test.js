// tests/catena.test.js — Wikisprint: the rules (no browser), the generated challenges, the same link rules as the
// builder script, safe rendering of the article, and the page wired into the game list and the sitemap
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');
const ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'public', 'js', 'catena.js'));
const SFIDE = require(path.join(ROOT, 'public', 'js', 'catena-sfide.js'));
const PAGE = 'https://example.test' + C.BASE + 'Nutella';

test('catena: only article links of the offline copy count', () => {
    assert.equal(C.titleFromHref('Ferrero_(azienda)', PAGE), 'Ferrero_(azienda)');
    assert.equal(C.titleFromHref('./Olio_di_palma', PAGE), 'Olio_di_palma');
    assert.equal(C.titleFromHref('Disastro_di_%C4%8Cernobyl%27', PAGE), "Disastro_di_Černobyl'");
    assert.equal(C.titleFromHref('#cite_note-1', PAGE), null);
    assert.equal(C.titleFromHref('https://www.nutella.it', PAGE), null);
    assert.equal(C.titleFromHref('//evil.example' + C.BASE + 'Nutella', PAGE), null, 'other origin');
    assert.equal(C.titleFromHref('./_mw_/skins.css', PAGE), null);
    assert.equal(C.titleFromHref('File:Nutella.jpg', PAGE), null);
    assert.equal(C.titleFromHref('../../other/Nutella', PAGE), null, 'outside the book');
    assert.equal(C.titleFromHref('javascript:alert(1)', PAGE), null);
    assert.equal(C.articleUrl("Disastro_di_Černobyl'"), C.BASE + "Disastro_di_%C4%8Cernobyl'");
    assert.equal(C.articleUrl('AC/DC'), C.BASE + 'AC/DC');
});

test('catena: points, rainbow link and rounds', () => {
    assert.equal(C.points(3, 3, 10.9), 1050);
    assert.equal(C.points(2, 3, 0), 1000, 'beating the known path is not a penalty');
    assert.equal(C.points(30, 3, 0), 100);
    const c = [['Nutella', 'Nutella'], ['Germania', 'Germania'], ['Prima_guerra_mondiale', 'Prima_guerra_mondiale'], ['Attentato_di_Sarajevo', 'Attentato_di_Sarajevo']];
    assert.equal(C.nextOnPath(c, 'Germania'), 'Prima_guerra_mondiale');
    assert.equal(C.nextOnPath(c, 'Francia'), null);
    assert.equal(C.nextOnPath(c, 'Attentato_di_Sarajevo'), null);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const r = C.pickRounds(SFIDE, C.ROUNDS, rnd);
    assert.equal(r.length, C.ROUNDS);
    assert.equal(new Set(r).size, C.ROUNDS);
    assert.ok(C.rivalStep(2) * 2 < C.TIME, 'the rival can arrive in time');
    assert.equal([...C.scramble('Roma', rnd)].sort().join(''), 'amor');
});

test('catena: the generated challenges are well formed', () => {
    assert.ok(SFIDE.length >= 40, 'enough challenges for the modes not to repeat too fast');
    const pairs = new Set();
    for (const c of SFIDE) {
        assert.ok(c.length >= 3, 'at least two clicks: ' + c[0][0]);
        for (const [t, via] of c) {
            for (const x of [t, via]) assert.ok(typeof x === 'string' && x && !/[\s<>"]/.test(x) && !C.NAMESPACES.some((n) => x.startsWith(n)), x);
        }
        assert.equal(new Set(c.map((s) => s[0])).size, c.length, 'no loops');
        const k = c[0][0] + '>' + c[c.length - 1][0];
        assert.ok(!pairs.has(k), 'duplicate ' + k);
        pairs.add(k);
    }
});

test('catena: the builder script uses the same book and link rules as the game', () => {
    const py = fs.readFileSync(path.join(ROOT, 'tools', 'build-catena.py'), 'utf8');
    assert.ok(py.includes(`ZIM = '${C.ZIM}'`));
    const list = (name) => JSON.parse(py.match(new RegExp(name + ' = [{(]([^})]*)[})]'))[1].replace(/'/g, '"').replace(/^/, '[').replace(/,?\s*$/, ']'));
    assert.deepEqual(list('SKIP_TAGS').sort(), C.SKIP_TAGS.slice().sort());
    assert.deepEqual(list('SKIP_CLASSES').sort(), C.SKIP_CLASSES.slice().sort());
    assert.deepEqual(list('NAMESPACES').sort(), C.NAMESPACES.slice().sort());
});

test('catena: the article is rebuilt from text, never inserted as HTML', () => {
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'catena.js'), 'utf8');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(js));
    assert.match(js, /new DOMParser\(\)\.parseFromString\(html, 'text\/html'\)/);
    assert.ok(!/setAttribute\(\s*n\./.test(js) && !/\.attributes/.test(js), 'no attribute of the article is copied');
    assert.match(js, /fetch\(articleUrl\(title\)/, 'articles come from the same-origin copy');
});

test('catena: the page is served, has no inline script, and the lists know it', async () => {
    const site = await startSite();
    try {
        const html = await (await fetch(`${site.base}/pages/catena.html`)).text();
        assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/);
        assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
        assert.match(html, /creativecommons\.org\/licenses\/by-sa\/4\.0/, 'licence credit');
        for (const f of ['/js/catena.js', '/js/catena-sfide.js', '/css/catena.css', '/assets/catena/icon.svg', '/css/arcade.css']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('catena.html'), 'in the game list');
        assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/catena.html'), 'in the sitemap');
    } finally { await site.stop(); }
});
