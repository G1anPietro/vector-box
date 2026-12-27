// tests/notte.test.js — night mode: js/tema.js is loaded early on every page of the "desktop" look, the bar has its button, and the choice follows or overrides the device
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client } = require('./helpers');

const pub = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

test('pages: the script comes before the page is drawn, the button is in the bar', async () => {
    const site = await startSite();
    try {
        for (const p of ['/', '/pages/giochi.php', '/pages/strumenti.php', '/pages/privacy.php', '/pages/appunti-guida.php']) {
            const html = (await new Client(site).get(p + '?lang=it')).text;
            assert.match(html.split('</head>')[0], /<script src="[^"]*js\/tema\.js\?v=\d{10}"><\/script>/, p);
            assert.equal(html.match(/class="nightbtn"[^>]*aria-label="Modalità notte"/g)?.length, 1, p);
        }
    } finally { await site.stop(); }
    for (const f of fs.readdirSync(path.join(__dirname, '../public/errors')).filter((x) => x.endsWith('.html'))) assert.match(pub('errors/' + f), /<script src="\/js\/tema\.js"><\/script>/, f);
});

function open(dark, store = {}) {
    const classes = new Set(), on = {};
    const device = { matches: dark, addEventListener: (_, f) => { on.device = f; } };
    vm.runInNewContext(pub('js/tema.js'), {
        window: {}, self: 0, top: 0,
        document: {
            documentElement: { matches: () => false, classList: { toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) } },
            querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, f) => { on[t] = f; },
        },
        matchMedia: () => device, addEventListener: () => {},
        localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    });
    return { store, night: () => classes.has('night'), press: () => on.click({ target: { closest: () => ({}) } }), turn: (v) => { device.matches = v; on.device(); } };
}

test('it follows the device until the button is pressed, and again when the choice is the same as the device', () => {
    const t = open(false);
    assert.equal(t.night(), false); t.turn(true); assert.equal(t.night(), true); t.turn(false);
    t.press(); assert.equal(t.night(), true); assert.equal(t.store.vb_night, '1');
    assert.equal(open(false, t.store).night(), true, 'remembered on the next page');
    t.press(); assert.equal(t.night(), false); assert.equal('vb_night' in t.store, false);
    t.turn(true); assert.equal(t.night(), true);
    assert.equal(open(true, { vb_night: '0' }).night(), false, 'day chosen on a dark device');
});
