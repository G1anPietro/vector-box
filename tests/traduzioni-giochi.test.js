// Static checks for the translated game pages: English HTML, dictionaries complete, i18n.js loaded early.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { visibleText, looksItalian } = require('./lang-helpers');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

const PUB = path.join(__dirname, '..', 'public');
const ARCADE = ['minato', 'sudoku', 'dueamila', 'memory', 'tris', 'snake', 'forza4', 'dama', 'impiccato', 'simon', 'tetris', 'parola', 'vita', 'difesa', 'blackjack', 'roulette', 'phishing', 'cruciverba', 'nonogramma', 'scacchi', 'scacchiera', 'spider', 'freecell', 'sokoban', 'vero', 'altobasso', 'detective', 'cantina', 'conosci', 'spese', 'quando', 'pronostici'];
const PARTY = ['spia', 'lupus', 'cucu', 'botola', 'probabile', 'preferiresti', 'bomba', 'undercover', 'mimo', 'obbligo', 'nonhomai', 'solitario', 'proibita', 'indovina', 'bugiardo', 'bandiere', 'bingo', 'storia', 'scommessa', 'inventato', 'dieci', 'vergogna', 'processo', 'onda', 'scritto', 'missioni', 'nomi', 'quizlive', 'codenames', 'dadi', 'navale', 'tavolo', 'disegna', 'nascondino', 'telefono'];
const read = (p) => fs.readFileSync(path.join(PUB, p), 'utf8');

/** Runs a game script in a sandbox with a fake VBI18N/VBLang and returns the dictionaries it registered. */
function dictionaries(js) {
    const dict = {};
    const sandbox = {
        VBI18N: { add: (l, t) => { dict[l] = Object.assign(dict[l] || {}, t); } },
        VBLang: { t: (k) => k, lang: 'en' },
        document: { addEventListener() {} }, window: {}, module: undefined,
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(js, sandbox);
    return dict;
}

for (const g of [...ARCADE, ...PARTY]) {
    test(g + ': HTML is English, i18n.js in <head> without defer', () => {
        const html = read(`pages/${g}.${g === 'nascondino' ? 'php' : 'html'}`).replace(/<\?[\s\S]*?\?>/g, '');
        assert.ok(!looksItalian(visibleText(html.replace(/<div class="g-it"[\s\S]*?<\/section>/, ''))), 'visible text looks Italian');   // the guide's Italian block is meant to be Italian
        const head = html.slice(0, html.indexOf('</head>'));
        if (ARCADE.includes(g)) assert.match(head, /<script src="\.\.\/js\/i18n\.js[^"]*"><\/script>/, 'i18n.js in head, no defer');
        assert.match(html, /<html lang="en"/);
        assert.match(html, /<meta name="description" content="[^"]{40,}"/);
        assert.ok(!looksItalian(html.match(/<meta property="og:description" content="([^"]*)"/)[1]), 'og:description is English');
    });
}

for (const g of ARCADE) {
    test(g + ': every key used exists in the dictionaries', () => {
        // the chess page has a folder of scripts: the texts of its HTML are in app.js, those of the board in scacchi-campo.js
        const html = read(`pages/${g}.html`), js = g === 'scacchiera' ? read('js/scacchiera/app.js').match(/VBI18N\.add\('it', \{[\s\S]*?\}\);/)[0] + read('js/scacchi-campo.js') : read(`js/${g}.js`);
        const d = dictionaries(js);
        assert.ok(d.it && d.en, 'both dictionaries registered');
        // the pause and sound texts are shared: js/arcade-fx.js registers them (it/en) for every page that loads it
        if (html.includes('js/arcade-fx.js')) {
            const fx = read('js/arcade-fx.js');
            for (const l of ['it', 'en']) {
                const m = fx.match(new RegExp("VBI18N\\.add\\('" + l + "', \\{([^}]*)\\}\\)"));
                assert.ok(m, 'arcade-fx.js registers its ' + l + ' texts');
                for (const k of m[1].matchAll(/(\w+):/g)) d[l][k[1]] = true;
            }
        }
        if (html.includes('js/carte.js')) for (const [l, t] of Object.entries(dictionaries(read('js/carte.js')))) d[l] = { ...t, ...d[l] };   // Spider and FreeCell share the table and its texts
        if (html.includes('js/link.js')) for (const [l, t] of Object.entries(dictionaries(read('js/link.js')))) d[l] = { ...t, ...d[l] };   // the pages "make it, send the link"
        const keys = new Set();
        for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) keys.add(m[1]);
        for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach((p) => keys.add(p.split(':')[1].trim()));
        for (const k of keys) assert.ok(k in d.it, `${g}: "${k}" missing in the Italian dictionary`);
        const used = new Set([...js.matchAll(/VBLang\.t\('([^']+)'/g)].map((m) => m[1]));
        for (const m of js.matchAll(/(?:say|msg|showMsg)\(\s*'([a-z_]+)'/g)) used.add(m[1]);
        for (const m of js.matchAll(/'(m_[a-z]+|c_[a-z]+)'/g)) used.add(m[1]);
        for (const k of used) {
            if (k === 'cat_') continue;
            assert.ok(k in d.it, `${g}: "${k}" missing in Italian`);
            assert.ok(k in d.en || (html.includes(`data-i18n="${k}"`)) || /^cat_/.test(k) || k in d.it, `${g}: "${k}" missing in English`);
        }
        // keys that the JS builds in English must exist in the English dictionary (the HTML carries the rest)
        for (const k of Object.keys(d.en)) assert.ok(k in d.it, `${g}: English-only key "${k}"`);
        for (const k of Object.keys(d.en)) assert.ok(!looksItalian(d.en[k]), `${g}: "${k}" English text looks Italian`);
    });
}

test('impiccato: English word list is big enough and A-Z only', () => {
    const I = require(path.join(PUB, 'js', 'impiccato.js'));
    assert.deepEqual(Object.keys(I.WORDS_EN), Object.keys(I.WORDS));
    let n = 0;
    for (const list of Object.values(I.WORDS_EN)) for (const w of list) { n++; assert.match(w, /^[A-Z]+$/, w); }
    assert.ok(n >= 100, 'at least 100 words');
    assert.ok(I.WORDS_EN.animali.includes('ELEPHANT'));
    assert.ok(I.WORDS.animali.includes('ELEFANTE'));
    assert.ok(I.WORDS_EN.cibo.includes(I.pick('cibo', () => 0, null, 'en').word));
});

test('party games: language order saved choice > ?lang= > cookie > browser > English', () => {
    const src = read('js/spia/i18n.js');
    const mk = (cookie, langs, saved, search = '') => {
        const sb = { window: {}, location: { search }, document: { currentScript: null, cookie }, navigator: { languages: langs } };
        sb.window = sb;
        vm.runInNewContext(src, sb);
        return sb.SpiaI18n.initial(() => saved, ['it', 'en', 'es', 'fr', 'de'], () => {});
    };
    assert.equal(mk('', [], null), 'en', 'visitor from nowhere gets English');
    assert.equal(mk('', ['de-DE'], null), 'de');
    assert.equal(mk('vb_lang=it', ['de-DE'], null), 'it', 'site cookie beats browser');
    assert.equal(mk('vb_lang=it', ['de-DE'], 'es'), 'es', 'own saved choice beats the cookie');
    assert.equal(mk('vb_lang=en', ['en-US'], null, '?room=ABCD&lang=it'), 'it', 'the Italian address that search engines know');
    assert.equal(mk('', ['en-US'], 'en', '?lang=it'), 'en', 'own saved choice beats the address');
    assert.equal(mk('', ['en-US'], null, '?lang=xx'), 'en');
});

test('party games: the late answer of the server changes the language only for the country (a Spanish phone stays in Spanish)', async () => {
    const src = read('js/spia/i18n.js');
    const late = async (answer) => {
        const got = [];
        const sb = { location: { search: '' }, document: { currentScript: { src: 'http://x/js/spia/i18n.js' }, cookie: '' }, navigator: { languages: ['es-ES'] }, URL,
            fetch: async () => ({ json: async () => answer }) };
        sb.window = sb;
        vm.runInNewContext(src, sb);
        assert.equal(sb.SpiaI18n.initial(() => null, ['it', 'en', 'es', 'fr', 'de'], (l) => got.push(l)), 'es');
        await new Promise((r) => setTimeout(r, 10));
        return got;
    };
    assert.deepEqual(await late({ lang: 'en', source: 'default' }), []);
    assert.deepEqual(await late({ lang: 'en', source: 'browser' }), []);
    assert.deepEqual(await late({ lang: 'it', source: 'country' }), ['it']);
});

test('party games: Spanish, French and German are in their own files, with the same keys and placeholders; what a game has put there stays', () => {
    const sb = { document: { currentScript: null, cookie: '' }, navigator: { languages: [] } };
    sb.window = sb;
    vm.createContext(sb);
    vm.runInContext(read('js/spia/i18n.js'), sb);
    const S = sb.SpiaI18n.strings, ph = (x) => (String(x).match(/\{\w+\}/g) || []).sort().join();
    for (const l of ['es', 'fr', 'de']) {
        S[l].create_room = 'of the game';
        vm.runInContext(read(`js/spia/i18n-${l}.js`), sb);
        assert.equal(S[l].create_room, 'of the game');
        assert.deepEqual(Object.keys(S.en).filter((k) => !(k in S[l])), [], l);
        for (const k of Object.keys(S[l])) if (k in S.en) assert.equal(ph(S[l][k]), ph(S.en[k]), `${l}.${k}`);
    }
});

test('party games in a browser: only who plays in Spanish fetches the Spanish texts, and the page is redrawn with them', { skip: !chromium && 'Playwright missing' }, async () => {
    const site = await startSite(), b = await chromium.launch();
    try {
        for (const [locale, want, files] of [['es-ES', 'Crear una sala', 1], ['it-IT', 'Crea una stanza', 0]]) {
            const p = await b.newPage({ locale }), asked = [];
            p.on('request', (r) => { if (/i18n-\w\w\.js/.test(r.url())) asked.push(r.url()); });
            for (const g of ['spia', 'lupus']) { await p.goto(`${site.base}/pages/${g}.html`); await p.locator('#app', { hasText: want }).waitFor({ timeout: 5000 }); }
            assert.equal(asked.length, files * 2, locale);
            await p.close();
        }
    } finally { await b.close(); await site.stop(); }
});
