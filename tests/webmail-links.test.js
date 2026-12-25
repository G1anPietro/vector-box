// tests/webmail-links.test.js — clickable links in a mail (public/js/webmail.js linkParts, no DOM): only http(s) becomes a link,
// trailing punctuation stays text, addresses are found, and the pieces always add up to the original text
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { linkParts } = require('../public/js/webmail.js');

const links = (t) => linkParts(t).filter((p) => p.t !== 'text').map((p) => p.t + ':' + (p.href || p.v));

test('links and addresses are found; punctuation around them stays text', () => {
    assert.deepEqual(links('Vai su https://example.com/a?b=1.'), ['url:https://example.com/a?b=1']);
    assert.deepEqual(links('(vedi www.talvera.site/giochi)'), ['url:https://www.talvera.site/giochi']);
    assert.deepEqual(links('https://it.wikipedia.org/wiki/Foo_(bar), ok'), ['url:https://it.wikipedia.org/wiki/Foo_(bar)']);
    assert.deepEqual(links('scrivi a mario.rossi@talvera.site.'), ['mail:mario.rossi@talvera.site']);
    assert.deepEqual(links('<https://x.com/y>'), ['url:https://x.com/y']);
});

test('nothing but http(s) becomes a link', () => {
    assert.deepEqual(links('javascript:alert(1) data:text/html,x vbscript:x http://'), []);
    for (const p of linkParts('a https://ok.it b javascript:alert(1)')) if (p.href) assert.match(p.href, /^https?:\/\//);
});

test('the pieces join back into the original text', () => {
    const t = 'Ciao,\n> https://a.b/c?d=e&f=g.\nmail: x@y.it; www.z.com) fine "https://q.r/s"';
    assert.equal(linkParts(t).map((p) => p.v).join(''), t);
});

test('a hostile text does not block the page', () => {
    for (const s of ['a.'.repeat(25000), 'a-'.repeat(25000), 'https://a.it/' + ')'.repeat(49900), 'https://a.it/' + '.'.repeat(49900), 'a@a.'.repeat(12500)]) {
        const from = Date.now(), parts = linkParts(s);
        assert.ok(Date.now() - from < 1000, s.slice(0, 20));
        assert.equal(parts.map((p) => p.v).join(''), s);
    }
});
