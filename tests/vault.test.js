// tests/vault.test.js — the treasure hunt (pages/vault.php, js/vault.js, tools/build-vault.js): the encryption with a made-up set of boxes, the page in a browser,
// and, only where the private folder of the hunt exists, that everything is in its place and nothing of it is in clear in the repo. It never says what or where.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, REPO } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const V = require('../public/js/vault.js');

const DIR = process.env.VAULT_DIR || path.join(os.homedir(), 'Documents/vector-box-note/vault'), HERE = fs.existsSync(path.join(DIR, 'controllo.js'));
const hunt = HERE ? require(path.join(DIR, 'controllo.js')) : null, away = !HERE && 'the private folder is not on this computer';
const L = (s) => Object.fromEntries(['it', 'en', 'es', 'fr', 'de'].map((l) => [l, `${s} ${l}`]));

let site, browser, toy;
test.before(async () => {
    // a small hunt of our own: the real one is not needed to try the page
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-hunt-')), box = (id, name, o) => ({ id, names: [name], hour: '01:0' + id, hints: ['first', 'second', 'third'].map((h) => L(`${h} hint of ${id}`)), text: L(`Sheet ${id}`), ...o });
    fs.writeFileSync(path.join(dir, 'segreti.js'), 'module.exports = ' + JSON.stringify({ boxes: [box('1', 'Red Fox'), box('2', 'Blue Owl', { names: ['Blue Owl', 'Owl'], pc: true })], last: box('z', 'Red Blue', { gift: L('A gift') }), replies: [{ words: ['red'], text: L('That is half') }] }));
    const build = () => execFileSync(process.execPath, [path.join(REPO, 'tools/build-vault.js'), dir, path.join(dir, 'rooms.json')], { encoding: 'utf8' });
    build(); const first = JSON.parse(fs.readFileSync(path.join(dir, 'rooms.json'), 'utf8')); build();
    toy = { first, data: JSON.parse(fs.readFileSync(path.join(dir, 'rooms.json'), 'utf8')), text: fs.readFileSync(path.join(dir, 'rooms.json'), 'utf8') };
    fs.rmSync(dir, { recursive: true });
    site = await startSite();
    if (chromium) browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); await site?.stop(); });

const page = async (o = {}, url = '/pages/vault.php', lang = 'en') => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, ...o });
    await c.addCookies([{ name: 'vb_lang', value: lang, url: site.base }]);
    await c.route('**/rooms.json*', (r) => r.fulfill({ contentType: 'application/json', body: toy.text }));
    const p = await c.newPage();
    p.wrong = []; p.on('pageerror', (e) => p.wrong.push(e.message));
    await p.goto(site.base + url);
    return p;
};
const write = async (p, name) => { await p.fill('#va-name', name); await p.press('#va-name', 'Enter'); };

test('a name opens its box and no other, however it is written; the rest opens nothing', async () => {
    for (const [name, id] of [['Red Fox', '1'], ['  réd-FOX ', '1'], ['owl', '2'], ['redblue', 'z']]) {
        const r = await V.attempt(toy.data, name);
        assert.equal(r?.box?.id, id, name); assert.equal(r.sheet.text.en, `Sheet ${id} en`);
        assert.equal((await V.reread(r.box, r.key)).text.en, r.sheet.text.en, 'the kept key opens it again');
    }
    assert.equal((await V.attempt(toy.data, 'Red')).reply.en, 'That is half en');
    for (const no of ['Red Fo', 'Blue']) assert.equal(await V.attempt(toy.data, no), null, no);
    assert.equal((await V.hints(toy.data))['1'][2].en, 'third hint of 1 en');
});

test('a new build keeps the sheets that people have already opened, and shows nothing in clear', async () => {
    const { key } = await V.attempt(toy.first, 'Red Fox');
    assert.equal((await V.reread(toy.data.boxes[0], key)).name, 'Red Fox');
    assert.equal(await V.reread(toy.data.boxes[1], key), null);
    // long enough not to come out by chance in the scrambled letters ('Owl' did, once)
    const low = toy.text.toLowerCase(); for (const w of ['red fox', 'redfox', 'blue owl', 'blueowl', 'red-fox', 'hint of', 'that is half', 'a gift', 'sheet 1']) assert.ok(!low.includes(w), w);
});

test('the page: both languages, and it counts as an opened game', async () => {
    const en = await (await fetch(site.base + '/pages/vault.php?lang=en')).text(), it = await (await fetch(site.base + '/pages/vault.php?lang=it')).text();
    assert.match(en, /treasure hunt all over the site/); assert.match(it, /caccia al tesoro in tutto il sito/); assert.match(en, /<html lang="en"/); assert.match(it, /<html lang="it"/);
});

test('in the browser: hints one at a time, a wrong name, the sheets, and they are still there after a reload', { skip: !chromium && 'Playwright is not here' }, async () => {
    const p = await page(), box = (n) => p.locator('.va-box').nth(n), said = p.locator('.va-said'), sheet = p.locator('dialog.va-sheet');
    await box(0).waitFor(); assert.equal(await p.locator('.va-box').count(), 3);
    assert.equal(await box(0).getAttribute('aria-label'), 'Box 1, closed'); assert.match(await box(1).getAttribute('aria-label'), /needs a computer/);

    await box(0).focus(); await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'va-title', 'the focus goes to the title');
    assert.equal(await sheet.locator('li').count(), 0);
    for (const [i, h] of ['first', 'second', 'third'].entries()) { await p.click('.va-more'); assert.equal(await sheet.locator('li').count(), i + 1); assert.equal(await p.evaluate(() => document.activeElement.textContent), `${h} hint of 1 en`); }
    assert.equal(await p.locator('.va-more').count(), 0);
    await p.keyboard.press('Escape'); assert.equal(await sheet.isVisible(), false);
    assert.equal(await p.evaluate(() => document.activeElement.className), 'va-box', 'and back to the box');

    await write(p, 'nobody'); await p.waitForFunction(() => /Nobody/.test(document.querySelector('.va-said').textContent));
    await write(p, 'red'); await p.waitForFunction(() => /half/.test(document.querySelector('.va-said').textContent));
    await write(p, 'red fox'); await sheet.waitFor(); assert.match(await sheet.textContent(), /01:01.*Red Fox.*Sheet 1 en/);
    await p.goBack(); assert.equal(await sheet.isVisible(), false, 'the back button closes the sheet'); assert.match(p.url(), /vault\.php/);
    assert.equal(await said.textContent(), ''); assert.equal(await p.locator('.va-count').textContent(), '1 of 12 sheets');
    await p.reload(); await p.locator('.va-box.open').waitFor(); assert.equal(await box(0).getAttribute('aria-label'), 'Box 1, Red Fox, 01:01');
    await box(0).click(); assert.match(await sheet.textContent(), /Sheet 1 en/); await p.click('.va-close');

    await write(p, 'Red Blue'); await sheet.waitFor(); assert.match(await sheet.textContent(), /A gift en/); assert.equal(await p.locator('.va-go').getAttribute('href'), '../desktop.php');
    assert.ok(await p.evaluate(() => document.body.classList.contains('va-lit') && document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(p.wrong, []); await p.context().close();
});

test('the five languages, and storage that does not work', { skip: !chromium && 'Playwright is not here' }, async () => {
    for (const [l, name] of [['it', 'Le caselle'], ['es', 'Las casillas'], ['fr', 'Les casiers'], ['de', 'Die Fächer']]) {
        const p = await page({}, undefined, l); await p.locator('.va-box').first().waitFor();
        assert.equal(await p.locator('#va-boxes').textContent(), name);
        if (l === 'de') { await write(p, 'red fox'); await p.locator('dialog.va-sheet').waitFor(); assert.match(await p.locator('dialog.va-sheet').textContent(), /Sheet 1 de/); }
        await p.context().close();
    }
    const c = await browser.newContext(); await c.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
    await c.route('**/rooms.json*', (r) => r.fulfill({ contentType: 'application/json', body: toy.text }));
    const p = await c.newPage(); await p.goto(site.base + '/pages/vault.php'); await p.locator('.va-box').first().waitFor();
    await write(p, 'owl'); await p.locator('dialog.va-sheet').waitFor(); await p.click('.va-close'); assert.equal(await p.locator('.va-box.open').count(), 1);
    await c.close();
});

test('on the desktop: the same page in its window, and the end leaves a wallpaper', { skip: !chromium && 'Playwright is not here' }, async () => {
    const p = await page({ viewport: { width: 1280, height: 800 } }, '/desktop.php'), f = p.frameLocator('#win-vault iframe'), gift = p.locator('#wall-lamp');
    assert.ok(await p.evaluate(() => document.getElementById('wall-lamp').hidden));
    await p.evaluate(() => openWindow('win-vault')); await f.locator('#va-name').fill('red blue'); await f.locator('#va-name').press('Enter'); await f.locator('.va-close').click();
    await p.waitForFunction(() => !document.getElementById('wall-lamp').hidden);
    await p.evaluate(() => openWindow('win-look')); await gift.click(); assert.equal(await p.evaluate(() => document.documentElement.dataset.wall), 'lamp');
    await p.reload(); assert.equal(await p.evaluate(() => document.documentElement.dataset.wall), 'lamp');
    assert.deepEqual(p.wrong, []); await p.context().close();
});

test('the boxes on the site are the ones of the private folder, and each name is really where it should be', { skip: away || (!chromium && 'Playwright is not here'), timeout: 180000 }, async () => {
    const data = JSON.parse(fs.readFileSync(path.join(REPO, 'public/assets/vault/rooms.json'), 'utf8')), ids = [...data.boxes, data.last].map((b) => b.id);
    assert.equal(ids.length, 13); assert.equal(Object.keys(hunt.find).join(), ids.join());
    assert.ok(ids.length - data.boxes.filter((b) => b.pc).length > 4, 'most of them need only a phone');
    const clues = await V.hints(data); for (const id of ids) assert.equal(clues[id].length, 3);
    const opens = async (word) => (await V.attempt(data, word))?.box?.id;
    await Promise.all(Object.entries(hunt.find).map(async ([id, find]) => {
        const n = ids.indexOf(id) + 1, word = await find({ base: site.base, browser }), r = await V.attempt(data, word);
        assert.ok(r?.box?.id === id, `box ${n}: what is found in its place does not open it`);
        for (const l of ['it', 'en', 'es', 'fr', 'de']) assert.ok(r.sheet.text[l] && clues[id].every((h) => h[l]), `box ${n}, ${l}`);
        for (const name of hunt.names[id]) if (V.plain(name) !== V.plain(word)) assert.ok(await opens(name) === id, `box ${n}: one of its names does not open it`);
    }));
    assert.ok((await Promise.all(hunt.replies.flatMap((r) => r.words).map((w) => V.attempt(data, w)))).every((r) => r?.reply), 'a word without its answer');
});

test('no name, hint or line of the story is in clear in the repo', { skip: away }, () => {
    const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'public', 'tests', 'docs', 'tools', 'README.md'], { cwd: REPO, encoding: 'utf8' }).split('\n')
        .filter((f) => /\.(php|js|mjs|css|html|json|svg|txt|md|py|sh|webmanifest)$/.test(f) && !hunt.innocent.includes(f) && fs.existsSync(path.join(REPO, f)));
    const word = new RegExp(`(?<![\\p{L}\\d])(${hunt.words.join('|')})(?![\\p{L}\\d])`, 'iu'), found = [];
    for (const f of files) { const s = fs.readFileSync(path.join(REPO, f), 'utf8'); if (word.test(s) || hunt.lines.some((l) => s.includes(l))) found.push(f); }
    assert.ok(files.length > 300); assert.equal(found.join(), '');
});
