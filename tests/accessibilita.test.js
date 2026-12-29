// tests/accessibilita.test.js — the basics found by the automatic accessibility check (axe-core, 36 pages): kept from coming back
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite, Client, makeAdmin } = require('./helpers');

const PUB = path.join(__dirname, '..', 'public');
const ARCADE = ['tris', 'forza4', 'dama', 'impiccato', 'memory', 'simon', 'snake', 'minato', 'sudoku', 'dueamila', 'tetris', 'parola', 'vita', 'difesa', 'skillcheck', 'blackjack', 'roulette', 'vuln', 'phishing', 'dogana', 'catena', 'segnapunti', 'sorteggio', 'cruciverba', 'nonogramma', 'scacchi', 'scacchiera', 'spider', 'freecell', 'sokoban', 'vero', 'altobasso', 'detective', 'cantina', 'conosci', 'spese', 'quando', 'pronostici'];

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('arcade pages: one main landmark around the game, a level-one heading, a language and nothing that breaks the layout', () => {
    for (const g of ARCADE) {
        const html = fs.readFileSync(path.join(PUB, 'pages', g + '.html'), 'utf8');
        assert.equal((html.match(/<main[\s>]/g) || []).length, 1, g + ': one <main>');
        assert.match(html, /<h1[\s>]/, g + ': an h1');
        assert.match(html, /<html lang="en"/, g);
    }
    for (const css of ['arcade.css', 'minato.css', 'dueamila.css']) assert.match(fs.readFileSync(path.join(PUB, 'css', css), 'utf8'), /\.ar-main \{ display: contents; \}/, css + ' keeps the layout');
});

test('the language menus have a name that contains their visible letters (EN: English, IT: Italiano)', () => {
    assert.match(fs.readFileSync(path.join(PUB, 'js/i18n.js'), 'utf8'), /menu\.setAttribute\('aria-label', lang === 'it' \? 'Lingua' : 'Language'\)/);
    for (const f of ['js/dungeon.js']) assert.match(fs.readFileSync(path.join(PUB, f), 'utf8'), /l\.toUpperCase\(\) \+ ' – ' \+ \(l === 'it' \? 'Italiano' : 'English'\)/, f);
    for (const f of ['js/spia/app.js', 'js/nonhomai/app.js']) assert.match(fs.readFileSync(path.join(PUB, f), 'utf8'), /'aria-label': lang\.toUpperCase\(\) \+ ' – ' \+ t\('language'\)/, f);
    assert.match(fs.readFileSync(path.join(PUB, 'includes/scrivania.php'), 'utf8'), /<summary aria-label="' \. strtoupper\(\$now\) \. ', ' \. tt\('language: ', 'lingua: '\) \. UI_LANGS\[\$now\]/);
});

test('news board: the progress bar has a name (the title of the item)', () => {
    assert.match(fs.readFileSync(path.join(PUB, 'js/novita.js'), 'utf8'), /'progressbar'\).*setAttribute\('aria-label', i\.title\[lang\]\)/);
});

test('2048: the grid is a group (a grid role needs rows) and empty tiles are hidden from screen readers', () => {
    assert.match(fs.readFileSync(path.join(PUB, 'pages', 'dueamila.html'), 'utf8'), /id="db-grid" role="group"/);
    const js = fs.readFileSync(path.join(PUB, 'js', 'dueamila.js'), 'utf8');
    assert.ok(!js.includes("setAttribute('aria-label', v ?") && js.includes("setAttribute('aria-hidden', 'true')"));
});

test('pages that had no level-one heading now have one (desktop, statistics, library, solitaire)', async () => {
    const admin = await makeAdmin(site, 'a11y_admin');
    site.db("UPDATE accounts SET can_read_books = 1 WHERE username = 'a11y_admin'");
    for (const p of ['/desktop.php', '/pages/stats.php', '/pages/reader.php']) {
        const r = await admin.get(p);
        assert.equal(r.status, 200, p);
        assert.match(r.text, /<h1[\s>]/, p + ' has an h1');
    }
    assert.match(fs.readFileSync(path.join(PUB, 'pages', 'solitario.html'), 'utf8'), /<h1 class="sr-only" id="sol-h1">/);
    const reader = (await admin.get('/pages/reader.php')).text;
    assert.equal((reader.match(/<main[\s>]/g) || []).length, 1, 'library: one main');
    assert.match(reader, /class="reader-brand"[^>]*aria-label="[^"]+"/, 'the brand link has a name');
    for (const lib of ['jszip.min.js', 'pdf.min.js', 'epub.min.js']) assert.match(reader, new RegExp(`<script defer src="[^"]*${lib.replace('.', '\\.')}`), lib + ' does not block the page');
});

test('the leaderboard and language bar are placed inside main', () => {
    assert.match(fs.readFileSync(path.join(PUB, 'js', 'arcade-scores.js'), 'utf8'), /document\.querySelector\('\.ar-main'\)/);
    assert.match(fs.readFileSync(path.join(PUB, 'js', 'i18n.js'), 'utf8'), /\(doc\.querySelector\('main'\) \|\| doc\.body\)\.appendChild\(host\)/);
});

test('party rooms: a sheet or a question takes the focus, keeps Tab inside, closes with Esc and gives the focus back', () => {
    const js = fs.readFileSync(path.join(PUB, 'js', 'spia', 'app.js'), 'utf8');
    assert.match(js, /el\.inert = !!\(ui\.sheet \|\| ui\.confirm\)/, 'what lies under is out of reach');
    assert.match(js, /e\.key !== 'Escape'/);
    assert.match(js, /focusBack\(layer \? \{\} : opener\)/);
    assert.match(js, /class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': ui\.confirm\.text/);
});

test('party rooms: a redraw never lands under a finger, the seconds alone redraw nothing, an open panel stays open', () => {
    const js = fs.readFileSync(path.join(PUB, 'js', 'spia', 'app.js'), 'utf8');
    assert.match(js, /if \(pressed\) \{ renderDeferred = true; return; \}\s+render\(\);/);
    assert.match(js, /\(k === 'left' \|\| k === 'read_left'\) && typeof v === 'number' \? 0 : v/);
    assert.match(js, /d\.open = folds\.get\(d\.firstChild\.textContent\) \?\? d\.open/);
});
