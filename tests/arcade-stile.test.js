// The small solo games wear the look of the site: css/arcade.css has the same palette as css/scrivania.css, and every page follows the night.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const PUB = path.join(__dirname, '..', 'public'), read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');

/** The variables of the palette, rule by rule. */
const palette = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').match(/(?:^|\n)\s*(?::root|html[.\w]*)[^{}]*\{[^{}]*--win:[^{}]*\}/g).map((r) => r.replace(/\s+/g, ' ').trim());

test('the palette of the games is the one of the site', () => {
    const site = palette(read('css/scrivania.css'));
    assert.ok(site.length >= 5, 'day, night and the styles of the windows');
    assert.deepStrictEqual(palette(read('css/arcade.css')), site);
});

test('every game with the common look follows day and night', () => {
    const pages = fs.readdirSync(path.join(PUB, 'pages')).filter((f) => f.endsWith('.html') && f !== 'cantina.html' && read('pages/' + f).includes('css/arcade.css'));   // the cellar is always dark
    assert.ok(pages.length > 30);
    for (const f of pages) {
        const h = read('pages/' + f);
        assert.match(h, /<script src="\.\.\/js\/tema\.js\?v=\d+"><\/script>/, f + ': js/tema.js in the head, without defer');
        assert.ok(h.indexOf('js/tema.js') < h.indexOf('</head>'), f);
    }
});
