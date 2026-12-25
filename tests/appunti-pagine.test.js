// tests/appunti-pagine.test.js — the class notes pages in a real browser (needs Playwright, else skipped): the upload queue on a shared computer, two open
// copies of the same thing, changing class, slow or missing network, the keyboard and the Back button
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client, makeAdmin } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser, ada, bea, A, B, sub, latino;      // Ada manages both classes, Bea is in both
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(100); } assert.fail('never: ' + what); };
const ok = (r) => { assert.equal(r.json && r.json.success, true, r.text); return r.json; };

before(async () => {
    if (!chromium) return;
    site = await startSite();
    browser = await chromium.launch();
    const admin = await makeAdmin(site, 'pg_admin');
    [ada, bea] = await Promise.all(['pg_ada', 'pg_bea'].map(async (n) => { const x = new Client(site); await x.register(n); return x; }));
    const make = async (name, subjects) => {
        const { id } = ok(await ada.post('/api/classi.php', { action: 'request', name, school: 'ITIS', adults: true }));
        ok(await admin.post('/api/classi.php', { action: 'decide', id, approve: true }));
        ok(await ada.post('/api/classi.php', { action: 'save_timetable', id, valid_from: day(-90), periods: [{ start: '08:10', end: '09:05' }],
            slots: subjects.map((subject, i) => ({ day: i + 1, period: 1, subject })) }));
        ok(await bea.post('/api/classi.php', { action: 'join', code: (await ada.get(`/api/classi.php?action=class&id=${id}`)).json.class.invite_code }));
        return id;
    };
    A = await make('5A', ['Storia', 'Matematica']);
    B = await make('3B', ['Latino']);
    sub = Object.fromEntries(site.db('SELECT name, id FROM class_subjects WHERE class_id = ?', [A]).map((s) => [s.name, s.id]));
    latino = site.db('SELECT id FROM class_subjects WHERE class_id = ?', [B])[0].id;
});
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
beforeEach(() => { if (chromium) site.db('DELETE FROM rate_limits'); });

const as = (ctx, client) => ctx.addCookies([...client.cookies, ['vb_lang', 'it']].map(([name, value]) => ({ name, value, url: site.base })));
/** A browser of its own, signed in; the class chosen is A. */
async function browse(client, path, { phone = false, cls = A } = {}) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'it-IT', timezoneId: 'Europe/Rome', ...(phone ? { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } }) });
    await as(ctx, client);
    await ctx.addInitScript((c) => { if (!localStorage.getItem('vb_appunti_class')) localStorage.setItem('vb_appunti_class', String(c)); }, cls);
    return go(await ctx.newPage(), path);
}
async function go(p, path) {
    p.setDefaultTimeout(6000);
    await p.goto(site.base + '/pages/' + path);
    await p.waitForLoadState('networkidle');
    return p;
}
const toasts = (p) => p.locator('.toast span').allTextContents();
const slow = (p, re, ms) => p.route(re, async (r) => { await sleep(ms); await r.continue().catch(() => {}); });
const text = (name, body) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(body) });
const authorOf = (name) => site.db('SELECT a.username AS u FROM class_item_files f JOIN class_items i ON i.id = f.item_id JOIN accounts a ON a.id = i.author_id WHERE f.original_name = ?', [name]).map((x) => x.u);
const queueFile = async (p, name) => { await p.setInputFiles('#files-input', text(name, name)); await p.waitForLoadState('networkidle'); await p.selectOption('#w-lesson', sub.Storia + '|'); await p.click('#send-btn'); };

test('a shared computer: the queued files of one person are not sent or shown under another account, and go out when that person is back', opts, async () => {
    const p = await browse(ada, 'appunti-carica.php?m=files');
    await p.context().clearCookies();        // the session is over
    await queueFile(p, 'di-ada.txt');
    await p.waitForSelector('.up-widget:has-text("Sessione scaduta")');
    await as(p.context(), bea);
    await p.click('.up-widget button:has-text("Riprendi")');      // Ada's page is still open, but Bea is signed in now: the server says no
    await p.waitForSelector('.up-widget:has-text("altro account")');
    const b = await go(await p.context().newPage(), 'appunti.php');
    await sleep(800);
    assert.equal(await b.locator('.up-widget:visible').count(), 0);
    assert.deepEqual(authorOf('di-ada.txt'), []);
    await b.close();
    await as(p.context(), ada);
    await go(p, 'appunti.php');
    await until('sent', () => authorOf('di-ada.txt').length);
    assert.deepEqual(authorOf('di-ada.txt'), ['pg_ada']);
    await p.context().close();
});

test('a queue saved before the jobs had an owner is not sent by itself: "not mine" keeps it for the others, "mine" sends it', opts, async () => {
    const p = await browse(bea, 'appunti.php');
    await p.evaluate(([class_id, subject_id, lesson_date]) => new Promise((resolve) => {
        const r = indexedDB.open('vb-appunti-up', 1);
        r.onsuccess = () => {
            const t = r.result.transaction(['jobs', 'blobs'], 'readwrite');
            t.objectStore('jobs').put({ id: '1700000000000-vecchio', class_id, label: '', status: 'queued', created: Date.now() - 86400000, fields: { subject_id, kind: 'appunti', lesson_date, period: '', title: '', body: '' },
                files: [{ name: 'vecchio.txt', size: 7, hash: '', upload_id: null, received: 0 }] });
            t.objectStore('blobs').put(new Blob(['vecchio']), '1700000000000-vecchio:0');
            t.oncomplete = resolve;
        };
    }), [A, sub.Storia, day(-1)]);
    await go(p, 'appunti.php');
    await p.click('.up-widget button:has-text("Non è mio")');
    await until('the box closes', async () => !(await p.locator('.up-widget:visible').count()));
    await go(p, 'appunti.php');
    assert.equal(await p.locator('.up-widget:visible').count(), 0, 'not asked twice');
    assert.deepEqual(authorOf('vecchio.txt'), []);
    await as(p.context(), ada);
    await go(p, 'appunti.php');
    assert.ok(!(await p.textContent('.up-widget')).includes('vecchio.txt'), 'the name of the file is not told to who may not be its owner');
    await p.click('.up-widget button:has-text("È mio")');
    await until('sent', () => authorOf('vecchio.txt').length);
    assert.deepEqual(authorOf('vecchio.txt'), ['pg_ada']);
    await p.context().close();
});

test('a shared computer: the files of somebody who does not come back are deleted after a month; mine, the recent ones and the ones still to ask about stay', opts, async () => {
    const p = await browse(bea, 'appunti.php');
    const me = Number(await p.getAttribute('.app-top', 'data-user'));
    const left = () => p.evaluate(() => new Promise((resolve) => {
        const r = indexedDB.open('vb-appunti-up', 1);
        r.onsuccess = () => {
            const t = r.result.transaction(['jobs', 'blobs']), jobs = t.objectStore('jobs').getAllKeys(), blobs = t.objectStore('blobs').getAllKeys();
            t.oncomplete = () => { r.result.close(); resolve([jobs.result, blobs.result]); };
        };
    }));
    await p.evaluate(([me, class_id, subject_id]) => new Promise((resolve) => {
        const r = indexedDB.open('vb-appunti-up', 1);
        r.onsuccess = () => {
            const t = r.result.transaction(['jobs', 'blobs'], 'readwrite');
            const add = (id, days, more) => {
                t.objectStore('jobs').put({ id, class_id, label: '', status: 'failed', error: 'x', created: Date.now() - days * 86400000, fields: { subject_id }, files: [{ name: id, size: 1, hash: '', upload_id: null, received: 0 }], ...more });
                t.objectStore('blobs').put(new Blob(['x']), id + ':0');
            };
            add('a-mine-old', 40, { owner: me }); add('b-other-old', 31, { owner: me + 1000 }); add('c-other-new', 29, { owner: me + 1000 });
            add('d-refused-old', 31, { not: [me] }); add('e-to-ask-old', 31, {});
            t.oncomplete = () => { r.result.close(); resolve(); };
        };
    }), [me, A, sub.Storia]);
    await go(p, 'appunti.php');
    await until('deleted', async () => (await left())[0].length === 3);
    assert.deepEqual(await left(), [['a-mine-old', 'c-other-new', 'e-to-ask-old'], ['a-mine-old:0', 'c-other-new:0', 'e-to-ask-old:0']]);
    await p.context().close();
});

test('upload page: a file added while the others are being prepared stays in the list, and the text written in the other panel too', opts, async () => {
    const p = await browse(ada, 'appunti-carica.php?m=text');
    await p.fill('#text-input', 'scritto a mano');
    await p.click('[data-method=files]');
    await p.evaluate(() => { const real = window.AppuntiUpload.enqueue; window.AppuntiUpload.enqueue = async (j) => { await new Promise((r) => setTimeout(r, 1500)); return real(j); }; });
    await queueFile(p, 'prima.txt');
    await p.setInputFiles('#files-input', text('dopo.txt', 'dopo'));
    await until('sent', () => authorOf('prima.txt').length);
    assert.match(await p.textContent('#queue'), /dopo\.txt/);
    assert.doesNotMatch(await p.textContent('#queue'), /prima\.txt/);
    assert.equal(await p.inputValue('#text-input'), 'scritto a mano');
    await p.context().close();
});

test('upload page: a lesson chosen by hand is not changed by a late suggestion; leaving with a text not sent asks first', opts, async () => {
    const p = await browse(ada, 'appunti-carica.php?m=files');
    await slow(p, /action=suggest/, 1200);
    await p.setInputFiles('#files-input', text('x.txt', 'x'));
    await p.fill('#w-date', day(-10));
    await p.dispatchEvent('#w-date', 'change');
    await sleep(500);
    await p.selectOption('#w-lesson', sub.Storia + '|');
    await sleep(1500);
    assert.deepEqual([await p.inputValue('#w-date'), await p.inputValue('#w-lesson')], [day(-10), sub.Storia + '|']);
    await p.click('[data-method=text]');
    await p.fill('#text-input', 'non ancora inviato');
    let asked = '';
    p.on('dialog', (d) => { asked = d.type(); d.accept(); });
    await p.reload();
    assert.equal(asked, 'beforeunload');
    await p.context().close();
});

test('practice test open on two devices: the page left open does not hand in its old answers, and a text written on both is kept twice', opts, async () => {
    const q = (n) => ({ type: 'mc', question: 'Domanda ' + n, options: ['no', 'si'], answer: 1, topic: '', explanation: '', doc_id: 1, q: n });
    const now = Math.floor(Date.now() / 1000), user = site.db("SELECT id FROM accounts WHERE username = 'pg_bea'")[0].id;
    site.db('INSERT INTO exam_sims (user_id, class_id, subject_id, minutes, items, answers, started_at, ends_at) VALUES (?, ?, ?, 30, ?, ?, ?, ?)',
        [user, A, sub.Storia, JSON.stringify([q(0), q(1), { type: 'open', question: 'Spiega', ref: 'x', topic: '', doc_id: 1 }]), '{"0":0,"1":0,"2":"inizio"}', now, now + 1800]);
    const saved = () => JSON.parse(site.db('SELECT answers FROM exam_sims WHERE user_id = ?', [user])[0].answers);
    const pc = await browse(bea, 'appunti-simulazione.php');
    await pc.waitForSelector('.ex-card');
    const phone = await browse(bea, 'appunti-simulazione.php', { phone: true });
    for (const n of [0, 1]) await phone.click(`.ex-card >> nth=${n} >> label >> nth=1`);
    await phone.fill('.ex-card textarea', 'dal telefono');
    await until('the phone saved', () => saved()[2] === 'dal telefono');
    await pc.fill('.ex-card textarea', 'dal computer');
    await pc.waitForSelector('.toast:has-text("due i testi")');
    assert.deepEqual(saved(), { 0: 1, 1: 1, 2: 'dal telefono\n\ndal computer' });
    assert.equal(await pc.inputValue('.ex-card textarea'), 'dal telefono\n\ndal computer');
    pc.on('dialog', (d) => d.accept());
    await pc.click('.ex-bar button');
    await pc.waitForSelector('.ex-grade');
    assert.deepEqual(saved(), { 0: 1, 1: 1, 2: 'dal telefono\n\ndal computer' });
    await pc.context().close(); await phone.context().close();
});

const deck = async (title, n) => ok(await ada.post('/api/flashcard.php', { action: 'save', class_id: A, title, cards: Array.from({ length: n }, (_, i) => ({ front: `F${i}`, back: `R${i}` })) })).id;
const cardsOf = (id) => site.db('SELECT front, back FROM flash_cards WHERE deck_id = ? ORDER BY id', [id]).map((c) => c.front + '=' + c.back);

test('flashcards: the same deck in two tabs: the old one brings in the changes of the other and loses none of its own', opts, async () => {
    const id = await deck('Due schede', 4);
    const one = await browse(ada, 'appunti-flashcard.php#modifica=' + id);
    const two = await go(await one.context().newPage(), 'appunti-flashcard.php#modifica=' + id);
    const cell = (p, i, k) => p.locator(`#fl-cards li >> nth=${i} >> textarea >> nth=${k}`);
    await cell(two, 0, 1).fill('di là');           // changed only there
    await cell(two, 1, 1).fill('anche di là');     // changed on both
    await two.click('#fl-cards li >> nth=3 >> button');   // removed there
    await two.click('#fl-add'); await cell(two, 3, 0).fill('Nuova'); await cell(two, 3, 1).fill('di là');
    await two.click('.fl-save button');
    await two.waitForSelector('#fl-home:visible');
    await cell(one, 1, 1).fill('di qua');
    await cell(one, 2, 1).fill('solo di qua');
    await one.click('.fl-save button');
    await one.waitForSelector('.toast:has-text("altra scheda")');
    assert.deepEqual(cardsOf(id), ['F0=di là', 'F1=anche di là', 'F2=R2', 'Nuova=di là'], 'nothing saved yet');
    await one.click('.fl-save button');
    await one.waitForSelector('#fl-home:visible');
    assert.deepEqual(cardsOf(id).sort(), ['F0=di là', 'F1=anche di là', 'F1=di qua', 'F2=solo di qua', 'Nuova=di là']);
    await one.context().close();
});

test('flashcards on a slow network: Save closes the form at once, a late answer does not open the screen left before', opts, async () => {
    const id = await deck('Lento', 3), other = await deck('Altro mazzo', 3);
    const p = await browse(ada, 'appunti-flashcard.php#modifica=nuovo');
    await p.fill('#fl-edit [name=title]', 'Uno solo');
    await p.fill('#fl-cards textarea >> nth=0', 'd'); await p.fill('#fl-cards textarea >> nth=1', 'r');
    await slow(p, /action=list/, 1500);
    await p.click('.fl-save button');
    await p.waitForSelector('.toast:has-text("Mazzo salvato")');
    assert.equal(await p.isVisible('#fl-edit'), false);
    await p.waitForSelector('.fl-deck:has-text("Uno solo")');
    await p.unroute(/action=list/);
    // Back while the deck is on its way
    await slow(p, new RegExp('action=deck&id=' + id), 1200);
    await p.click('.fl-deck:has-text("Lento") button >> nth=0');
    await sleep(200);
    await p.goBack();
    await sleep(1800);
    assert.deepEqual([await p.isVisible('#fl-study'), await p.isVisible('#fl-home')], [false, true]);
    // another deck while an answer is on its way
    await p.evaluate((h) => { location.hash = h; }, 'studia=' + id);
    await p.click('.fl-show');
    await p.route('**/flashcard.php', async (r) => { if (r.request().method() === 'POST') await sleep(1200); await r.continue(); });
    await p.click('.fl-grades button >> nth=2');
    await p.evaluate((h) => { location.hash = h; }, 'studia=' + other);
    await sleep(2000);
    assert.equal(await p.textContent('#fl-study h1'), 'Altro mazzo');
    await p.context().close();
});

/** A written note of Ada's; its number. */
async function note(class_id, subject_id, lesson_date, title, body) {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ action: 'upload', class_id, subject_id, kind: 'appunti', lesson_date, title, body })) fd.set(k, String(v));
    return (await (await fetch(site.base + '/api/appunti.php', { method: 'POST', body: fd, headers: { Cookie: ada.cookieHeader(), 'X-CSRF-Token': ada.csrf } })).json()).id;
}
const choose = (p, id) => p.evaluate((v) => { const s = document.querySelector('#class-select'); s.value = v; s.dispatchEvent(new Event('change')); }, String(id));
const event = async (title, subject, cls) => ok(await ada.post('/api/appunti.php', { action: 'add_event', class_id: cls, subject_id: subject, kind: 'verifica', date: day(3), title, topics: '', period_from: '', period_to: '', topics_off: [] }));

test('changing class: the filters start again, and a timetable not saved asks first', opts, async () => {
    ok(await ada.post('/api/calendario.php', { action: 'save_topic', class_id: A, id: 0, subject_id: sub.Storia, name: 'Napoleone', start: day(-40), end: '' }));
    await note(B, latino, day(-1), 'Rosa rosae', 'declinazione');
    await event('Versione', latino, B);
    const p = await browse(ada, 'appunti.php?tab=material');
    await p.selectOption('#filter-subject', String(sub.Storia));
    await p.selectOption('#filter-topic', { label: 'Napoleone' });
    await choose(p, B);
    await p.waitForSelector('#items:has-text("Rosa rosae")');
    assert.deepEqual([await p.isVisible('#filter-topic'), await p.locator('#subject-menu *').count()], [false, 0]);
    await choose(p, A);
    await p.click('[data-tab=calendar]');
    await p.selectOption('#cal-view select', String(sub.Storia));
    await choose(p, B);
    await p.waitForSelector('#events:has-text("Versione")');
    // the timetable
    await choose(p, A);
    await p.click('[data-tab=class]');
    await p.waitForSelector('.tt-cell');
    await p.click('.tt-cell >> nth=0');
    await p.fill('dialog [name=subject]', 'Filosofia');
    await p.click('dialog button[value=save]');
    const said = [];
    p.once('dialog', (d) => { said.push(d.message()); d.dismiss(); });
    await choose(p, B);
    await p.waitForLoadState('networkidle');
    assert.match(said[0] || '', /orario/);
    assert.equal(await p.inputValue('#class-select'), String(A));
    assert.match(await p.textContent('#tt-days'), /Filosofia/);
    p.once('dialog', (d) => d.accept());
    await choose(p, B);
    await p.waitForSelector('#tt-days:has-text("Latino")');
    await p.context().close();
});

test('changing class quickly on a slow network: the page stays on the class that is written in the menu', opts, async () => {
    ok(await ada.post('/api/bacheca.php', { action: 'save_announcement', class_id: A, id: 0, title: 'Avviso della 5A', body: 'x', pinned: true, notify: false }));
    const p = await browse(ada, 'appunti.php?tab=calendar', { cls: B });
    await slow(p, new RegExp(`classi\\.php\\?action=class&id=${A}$`), 1000);
    await choose(p, A); await sleep(100); await choose(p, B);
    await sleep(1600);
    assert.equal(await p.evaluate(() => window.AppuntiPage.current.id), B);
    await p.unroute(new RegExp(`classi\\.php\\?action=class&id=${A}$`));
    await choose(p, A);
    await until('class A', () => p.evaluate((id) => window.AppuntiPage.current.id === id, A));
    await slow(p, new RegExp('bacheca\\.php\\?action=overview&class_id=' + A), 1200);
    await p.click('[data-tab=board]'); await sleep(100); await choose(p, B);
    await sleep(2000);
    assert.doesNotMatch(await p.textContent('#bb-notes'), /Avviso della 5A/);
    // no network: the menu goes back to the class the page is really on
    await p.route('**/api/**', (r) => r.abort());
    await choose(p, A);
    await p.waitForSelector('.toast');
    assert.equal(await p.inputValue('#class-select'), String(B));
    await p.context().close();
});

test('a study document: Back leaves the full screen too, and it is not opened again in another class', opts, async () => {
    site.db("INSERT INTO class_docs (doc_key, class_id, subject_id, lesson_date, kind, title, content, sources, status, input_hash, model, updated_at, created_at) VALUES ('t:1', ?, ?, ?, 'lezione', 'La lezione', '# Uno', '[]', 'ok', '', '', 1, 1)", [A, sub.Storia, day(-1)]);
    const p = await browse(ada, 'appunti.php?tab=study');
    await p.click('#study-lessons .doc-row button >> nth=0');
    await p.waitForSelector('#doc-view:visible');
    await p.click('#doc-full-slot button');
    await p.click('#doc-back');
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('has-fs')), false);
    await p.click('#study-lessons .doc-row button >> nth=0');
    await p.waitForSelector('#doc-view:visible');
    await go(p, 'appunti.php');
    await p.waitForSelector('#doc-view:visible');       // the same class: opened again
    await choose(p, B);
    await until('class B', () => p.evaluate((id) => window.AppuntiPage.current.id === id, B));
    await go(p, 'appunti.php');
    await sleep(500);
    assert.equal(await p.isVisible('#doc-view'), false);
    await p.context().close();
});

test('archive: changing the day keeps the text as it is now, a folder that cannot be read is not "empty", the keyboard stays where it was', opts, async () => {
    const id = await note(A, sub.Matematica, day(-5), 'Limiti', 'testo vecchio');
    const p = await browse(ada, `appunti-archivio.php?class=${A}&subject=${sub.Matematica}&day=${day(-5)}&open=t${id}`);
    await p.waitForSelector('#preview .kebab-btn');
    site.db("UPDATE class_items SET body = 'testo corretto' WHERE id = ?", [id]);
    await p.click('#preview .kebab-btn');
    await p.click('#preview .kebab-list button >> nth=0');
    await p.fill('#preview .move-day input', day(-4));
    const reloaded = p.waitForEvent('load');
    await p.click('#preview .move-day button:text-is("Sposta")');
    await reloaded;
    const now = () => site.db('SELECT lesson_date, body FROM class_items WHERE id = ?', [id])[0];
    await until('moved', () => now().lesson_date === day(-4));
    assert.equal(now().body, 'testo corretto');
    await go(p, `appunti-archivio.php?class=${A}&subject=${sub.Matematica}`);
    const focused = () => p.evaluate(() => { const a = document.activeElement; return a.tagName + ' ' + (a.closest('.acol, [id^=col-]') || {}).id; });
    await p.focus('#col-folders .arow >> nth=0'); await p.keyboard.press('Enter');
    await p.waitForSelector('#col-files .arow');
    assert.equal(await focused(), 'BUTTON col-folders');
    await p.click('#col-files .row-actions button >> nth=0');
    await p.focus('#col-files .arow >> nth=0'); await p.keyboard.press('Space');
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-checked')), 'true');
    await p.route(/action=items/, (r) => r.abort());
    await p.click('#col-folders .arow >> nth=-1');
    await p.waitForSelector('#col-files:has-text("Nessuna connessione")');
    assert.doesNotMatch(await p.textContent('#col-files'), /Cartella vuota/);
    await go(p, 'appunti.php?tab=calendar');
    if (!(await p.isVisible('.mc'))) await p.click('#cal-view button >> nth=0');
    await p.focus('.mc >> nth=10'); await p.keyboard.press('Enter');
    assert.match(await p.evaluate(() => document.activeElement.className), /picked/);
    await p.context().close();
});

test('archive on a phone: reloading does not add steps to go back through', opts, async () => {
    await note(A, sub.Matematica, day(-6), 'Derivate', 'testo');
    const p = await browse(ada, 'appunti.php', { phone: true });
    await go(p, 'appunti-archivio.php');
    const level = () => p.evaluate(() => document.querySelector('#arch').dataset.level);
    for (const [i, col] of ['subjects', 'folders', 'files'].entries()) { await p.click(`#col-${col} .arow:has-text("${['Matematica', 'Appunti', 'Derivate'][i]}") >> nth=0`); await until('level', async () => await level() === String(i + 1)); }
    for (let i = 0; i < 2; i++) { await p.reload(); await until('restored', async () => await level() === '3'); await p.waitForLoadState('networkidle'); }
    const seen = [];
    for (let i = 0; i < 3; i++) { await p.goBack(); await sleep(250); seen.push(await level()); }
    assert.deepEqual(seen, ['2', '1', '0']);
    await p.goBack();
    assert.match(p.url(), /appunti\.php/);
    // the folder went away (moved or deleted, then the page reloads): one step back from the subject, not three
    await p.goForward();
    for (const [i, col] of ['subjects', 'folders', 'files'].entries()) { await p.click(`#col-${col} .arow:has-text("${['Matematica', 'Appunti', 'Derivate'][i]}") >> nth=0`); await until('level', async () => await level() === String(i + 1)); }
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('vb_arch_path')); localStorage.setItem('vb_arch_path', JSON.stringify({ ...s, f: null, e: null })); });
    await p.reload();
    await until('the subject', async () => await level() === '1');
    await sleep(500);
    await p.goBack(); await sleep(250);
    assert.equal(await level(), '0');
    await p.context().close();
});

test('errors in the language of the page: signed out while writing, a deck with no cards', opts, async () => {
    const p = await browse(ada, 'appunti-flashcard.php#modifica=nuovo');
    await p.fill('#fl-edit [name=title]', 'Vuoto');
    await p.click('.fl-save button');
    await p.waitForSelector('.toast:has-text("Scrivi almeno una carta")');
    await p.fill('#fl-cards textarea >> nth=0', 'd'); await p.fill('#fl-cards textarea >> nth=1', 'r');
    await p.context().clearCookies({ name: /sess/i });
    await p.click('.fl-save button');
    await p.waitForSelector('.toast:has-text("Non risulti più collegato")');
    await as(p.context(), ada);
    await p.click('.fl-save button');
    await p.waitForSelector('.fl-deck:has-text("Vuoto")');
    await p.context().close();
});
