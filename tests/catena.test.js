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
    assert.deepEqual(C.shortest(c), { p: 'Nutella → Germania → Prima guerra mondiale → Attentato di Sarajevo', n: 3 });
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const r = C.pickRounds(SFIDE, C.ROUNDS, rnd);
    assert.equal(r.length, C.ROUNDS);
    assert.equal(new Set(r).size, C.ROUNDS);
    assert.ok(C.rivalStep(2) * 2 < C.TIME, 'the rival can arrive in time');
    assert.equal([...C.scramble('Roma', rnd)].sort().join(''), 'amor');
});

test('catena: settings, modes and the daily challenge', () => {
    assert.deepEqual(C.cleanCfg(null), C.DEFAULTS, 'the defaults are the original game');
    assert.deepEqual(C.DEFAULTS, { time: 120, rounds: 5, rival: true, speed: 'normal', sabotage: true, rainbow: 1, len: 0 });
    assert.deepEqual(C.cleanCfg({ time: 7, rounds: 99, rival: 'x', speed: 'warp', sabotage: false, rainbow: 3, len: 9 }), { ...C.DEFAULTS, sabotage: false, rainbow: 3 });
    for (const len of [2, 3, 4]) {
        const l = C.ofLength(SFIDE, C.cleanCfg({ len }).len);
        assert.ok(l.length >= Math.max(...C.ROUND_OPTS), len + ': enough for the longest game');
        assert.ok(l.every((c) => (len === 4 ? c.length - 1 >= 4 : c.length - 1 === len)), 'only that length');
    }
    assert.equal(C.ofLength(SFIDE, 0).length, SFIDE.length);
    assert.ok(C.rivalStep(3, 120, 'fast') < C.rivalStep(3, 120, 'normal') && C.rivalStep(3, 120, 'normal') < C.rivalStep(3, 120, 'slow'));
    assert.ok(C.rivalStep(3, 120, 'slow') * 3 < 120, 'even the slow rival arrives before the clock');
    const cfg = { ...C.DEFAULTS, time: 60, rival: false, rainbow: 0 };
    assert.deepEqual(C.rulesFor('daily', cfg), { ...C.DEFAULTS, rounds: 1, total: 0 }, 'the daily challenge ignores the settings: same for everybody');
    const sp = C.rulesFor('sprint', C.DEFAULTS);
    assert.equal(sp.total, 180); assert.equal(sp.time, 0); assert.equal(sp.rival, false); assert.equal(sp.sabotage, false);
    const zen = C.rulesFor('zen', C.DEFAULTS);
    assert.deepEqual([zen.time, zen.total, zen.rival, zen.sabotage], [0, 0, false, false]);
    assert.equal(C.rulesFor('classic', cfg).time, 60);
    assert.equal(C.dayKey(new Date(2026, 0, 5)), '2026-01-05');
    const a = C.dailyIndex('2026-12-10', SFIDE.length), b = C.dailyIndex('2026-12-11', SFIDE.length);
    assert.equal(a, C.dailyIndex('2026-12-10', SFIDE.length), 'the same day, the same challenge');
    assert.notEqual(a, b, 'another day, another challenge');
    assert.ok(a >= 0 && a < SFIDE.length);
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
    assert.match(js, /\$\('cv-others-list'\)/);
    assert.ok(!/onclick=/.test(js), 'no inline handlers');
});

test('catena: the page is served, has no inline script, and the lists know it', async () => {
    const site = await startSite();
    try {
        const html = await (await fetch(`${site.base}/pages/catena.html`)).text();
        assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/);
        assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
        assert.match(html, /creativecommons\.org\/licenses\/by-sa\/4\.0/, 'licence credit');
        assert.match(html, /<script src="\.\.\/js\/csrf\.js\?v=\d+"><\/script>/, 'csrf.js for the room calls');
        for (const id of ['cv-settings', 'cv-mp', 'cv-others', 'cv-s-time', 'cv-r-rounds']) assert.ok(html.includes(`id="${id}"`), id);
        for (const f of ['/js/catena.js', '/js/catena-sfide.js', '/css/catena.css', '/assets/catena/icon.svg', '/css/arcade.css']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('catena.html'), 'in the game list');
        assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/catena.html'), 'in the sitemap');
    } finally { await site.stop(); }
});
