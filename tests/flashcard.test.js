// tests/flashcard.test.js — flashcards of the class notes (api/flashcard.php): decks, sharing, when a card comes back, the exam date, the cards made
// from the open questions and by the AI (a FAKE Gemini server), the daily reminder, and what goes away with an account, a class or a subject
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client, makeAdmin } = require('./helpers');

let site, admin, a, b, out, classId, storia, mate, sent = null, reply = '{"carte":[]}';
const gemini = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
        sent = JSON.parse(JSON.parse(raw).contents[0].parts[0].text);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] }, finishReason: 'STOP' }] }));
    });
});
const post = (who, body, opts) => who.post('/api/flashcard.php', body, opts);
const get = async (who, q) => (await who.get('/api/flashcard.php?' + q));
const today = () => site.today ??= execFileSync('php', ['-r', 'echo (new DateTime("now", new DateTimeZone("Europe/Rome")))->format("Y-m-d");']).toString();
const plus = (n) => new Date(Date.parse(today() + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const CARDS = [{ front: 'Capitale d\'Italia?', back: 'Roma' }, { front: 'Anno di Waterloo?', back: '1815' }];
const save = async (who, extra = {}) => (await post(who, { action: 'save', class_id: classId, title: 'Ripasso', subject_id: storia, cards: CARDS, ...extra })).json;

test.before(async () => {
    await new Promise((r) => gemini.listen(0, '127.0.0.1', r));
    site = await startSite({ GEMINI_API_KEY: 'AQ.fake', GEMINI_BASE_URL: `http://127.0.0.1:${gemini.address().port}/v1beta`, GEMINI_FAST_RPM: 6000, GEMINI_FAST_RPD: 5000, AI_ASK_PER_DAY: 2 });
    admin = await makeAdmin(site, 'fc_admin');
    [a, b, out] = await Promise.all(['fc_ada', 'fc_bea', 'fc_out'].map(async (n) => { const x = new Client(site); await x.register(n); return x; }));
    classId = (await a.post('/api/classi.php', { action: 'request', name: '5F', school: 'ITIS', adults: true })).json.id;
    await admin.post('/api/classi.php', { action: 'decide', id: classId, approve: true });
    await a.post('/api/classi.php', { action: 'save_timetable', id: classId, valid_from: '2026-09-01', periods: [{ start: '08:10', end: '09:05' }], slots: [{ day: 2, period: 1, subject: 'Storia' }, { day: 3, period: 1, subject: 'Matematica' }] });
    await b.post('/api/classi.php', { action: 'join', code: (await a.get(`/api/classi.php?action=class&id=${classId}`)).json.class.invite_code });
    const sub = (name) => site.db('SELECT id FROM class_subjects WHERE class_id = ? AND name = ?', [classId, name])[0].id;
    storia = sub('Storia'); mate = sub('Matematica');
});
test.after(async () => { await site.stop(); gemini.close(); });
test.beforeEach(() => { site.db('DELETE FROM rate_limits'); for (const t of ['flash_decks', 'flash_cards', 'flash_progress', 'notifications']) site.db(`DELETE FROM ${t}`); });

test('a deck: saved, listed, changed without losing where I am, deleted', async () => {
    const { id } = await save(a, { exam_date: plus(90) });
    let d = (await get(a, 'action=deck&id=' + id)).json;
    assert.deepEqual(d.cards.map((c) => [c.front, c.back, c.box, c.due]), [['Capitale d\'Italia?', 'Roma', 0, true], ['Anno di Waterloo?', '1815', 0, true]]);
    const [x, y] = d.cards;
    await post(a, { action: 'review', card_id: x.id, grade: 2 });
    await save(a, { id, title: 'Nuovo nome', cards: [{ id: x.id, front: 'Capitale italiana?', back: 'Roma' }, { front: 'Terza', back: 'carta' }] });
    d = (await get(a, 'action=deck&id=' + id)).json;
    assert.deepEqual(d.cards.map((c) => [c.front, c.box, c.due]), [['Capitale italiana?', 1, false], ['Terza', 0, true]]);
    assert.ok(!d.cards.some((c) => c.id === y.id));
    const l = (await get(a, 'action=list&class_id=' + classId)).json.decks;
    assert.deepEqual([l[0].title, l[0].cards, l[0].due, l[0].known, l[0].mine], ['Nuovo nome', 2, 1, 0, true]);
    assert.equal((await post(a, { action: 'delete', id })).status, 200);
    assert.equal(site.db('SELECT (SELECT COUNT(*) FROM flash_cards) + (SELECT COUNT(*) FROM flash_progress) AS n')[0].n, 0);
});

test('a deck open twice: the copy that is no longer the last one is refused and nothing changes; studying it does not count as a change', async () => {
    const { id } = await save(a);
    const old = (await get(a, 'action=deck&id=' + id)).json;
    await post(a, { action: 'review', card_id: old.cards[0].id, grade: 2 });
    assert.equal((await save(a, { id, version: old.deck.version, cards: [...old.cards, { front: 'Terza', back: 'carta' }] })).success, true);
    const r = await post(a, { action: 'save', id, class_id: classId, title: 'Vecchio', cards: old.cards, version: old.deck.version });
    assert.deepEqual([r.status, r.json.code], [409, 'changed']);
    const now = (await get(a, 'action=deck&id=' + id)).json;
    assert.deepEqual([now.deck.title, now.cards.length], ['Ripasso', 3]);
    assert.equal((await save(a, { id, version: now.deck.version, cards: now.cards })).success, true);
});

test('when a card comes back: 1, 3, 7... days, "almost" stays, "not known" starts again; twice in a day counts once', async () => {
    const { id } = await save(a);
    const card = (await get(a, 'action=deck&id=' + id)).json.cards[0].id;
    const review = async (grade) => { const r = (await post(a, { action: 'review', card_id: card, grade })).json; return [r.box, r.due_date]; };
    const again = () => site.db('UPDATE flash_progress SET due_date = ?', [today()]);
    assert.deepEqual(await review(0), [0, today()]);
    assert.deepEqual(await review(2), [1, plus(1)]);
    assert.deepEqual(await review(2), [1, plus(1)], 'not its day');
    again(); assert.deepEqual(await review(2), [2, plus(3)]);
    again(); assert.deepEqual(await review(1), [2, plus(3)]);
    again(); assert.deepEqual(await review(2), [3, plus(7)]);
    site.db('UPDATE flash_decks SET exam_date = ?', [plus(5)]);
    again(); assert.deepEqual(await review(2), [4, plus(4)], 'the day before the exam at the latest');
    site.db('UPDATE flash_decks SET exam_date = ?', [plus(1)]);
    again(); assert.deepEqual(await review(2), [5, plus(1)]);
    assert.equal((await post(a, { action: 'review', card_id: card, grade: 7 })).json.code, 'bad_grade');
});

test('who sees what: a deck is private until it is shared; only its author changes it, each one has their own progress', async () => {
    const { id } = await save(a);
    assert.equal((await get(b, 'action=deck&id=' + id)).status, 404);
    assert.equal((await get(b, 'action=list&class_id=' + classId)).json.decks.length, 0);
    const card = (await get(a, 'action=deck&id=' + id)).json.cards[0].id;
    assert.equal((await post(b, { action: 'review', card_id: card, grade: 2 })).status, 404);
    await save(a, { id, shared: true, cards: (await get(a, 'action=deck&id=' + id)).json.cards });
    assert.equal((await post(b, { action: 'review', card_id: card, grade: 2 })).status, 200);
    assert.deepEqual((await get(b, 'action=list&class_id=' + classId)).json.decks.map((d) => [d.mine, d.can_delete, d.due]), [[false, false, 1]]);
    assert.equal((await get(a, 'action=list&class_id=' + classId)).json.decks[0].due, 2);
    assert.equal((await post(b, { action: 'save', id, title: 'x', cards: CARDS })).status, 403);
    assert.equal((await post(b, { action: 'delete', id })).status, 403);
    for (const q of ['action=deck&id=' + id, 'action=list&class_id=' + classId, 'action=asked&class_id=' + classId]) assert.equal((await get(out, q)).status, 404, q);
    assert.equal((await post(out, { action: 'save', class_id: classId, title: 'x', cards: CARDS })).status, 404);
    assert.equal((await post(a, { action: 'delete', id }, { csrf: false })).status, 403);
});

test('what is refused: no name, no cards, a wrong date; a card id of another deck becomes a new card', async () => {
    assert.equal((await save(a, { title: ' ' })).code, 'no_title');
    assert.equal((await save(a, { cards: [{ front: 'solo', back: '' }] })).code, 'no_cards');
    assert.equal((await save(a, { exam_date: '2026-02-31' })).code, 'bad_date');
    assert.equal((await save(a, { cards: Array.from({ length: 301 }, (_, i) => ({ front: 'f' + i, back: 'b' })) })).code, 'too_many_cards');
    const { id } = await save(a);
    const card = (await get(a, 'action=deck&id=' + id)).json.cards[0].id;
    await save(b, { cards: [{ id: card, front: 'rubata', back: 'x' }] });
    assert.equal((await get(a, 'action=deck&id=' + id)).json.cards[0].front, 'Capitale d\'Italia?');
});

test('cards from the open questions: only the ones that have an answer', async () => {
    site.db("INSERT INTO class_docs (class_id, subject_id, kind, doc_key, lesson_date, title, content, sources, status, input_hash, model, created_at, updated_at) VALUES (?, ?, 'domande', 'domande:1', '2026-11-10', 'D', ?, '[]', 'ok', '', '', 1, 1)",
        [classId, storia, JSON.stringify({ domande: [{ domanda: 'Che cosa fu il Consolato?', risposta: 'Il governo del 1799.', origine: 'ai' }, { domanda: 'Senza risposta?', risposta: '', origine: 'prof' }] })]);
    assert.deepEqual((await get(a, `action=asked&class_id=${classId}&subject_id=${storia}`)).json.cards, [{ front: 'Che cosa fu il Consolato?', back: 'Il governo del 1799.' }]);
    assert.deepEqual((await get(a, `action=asked&class_id=${classId}&subject_id=${mate}`)).json.cards, []);
});

test('cards by the AI: only the class material goes out, broken cards are dropped, nothing is saved, the daily limit holds', async () => {
    const gen = (topic) => post(a, { action: 'generate', class_id: classId, subject_id: storia, topic });
    sent = null;
    assert.deepEqual((await gen('Napoleone')).json.cards, [], 'nothing in the material: no request goes out');
    assert.equal(sent, null);
    site.db("INSERT INTO class_items (class_id, subject_id, kind, lesson_date, title, body, author_id, source, created_at, updated_at) VALUES (?, ?, 'appunti', '2026-11-10', 'N', 'Napoleone fu esiliato a Sant''Elena. Scrivi a ada@example.com', 1, 'site', 1, 1)", [classId, storia]);
    reply = JSON.stringify({ carte: [{ fronte: 'Dove fu esiliato Napoleone?', retro: 'A Sant\'Elena' }, { fronte: 'Vuota', retro: '' }, 'rotta'] });
    assert.deepEqual((await gen('Napoleone')).json.cards, [{ front: 'Dove fu esiliato Napoleone?', back: 'A Sant\'Elena' }]);
    assert.doesNotMatch(JSON.stringify(sent), /ada@example/);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM flash_cards')[0].n, 0);
    reply = 'not json';
    assert.equal((await gen('Napoleone')).json.code, 'ai_failed');
    assert.equal((await gen('Napoleone')).json.code, 'ai_day');
    site.db('DELETE FROM rate_limits');
    site.db('UPDATE school_classes SET ai_allowed = 0');
    assert.equal((await gen('Napoleone')).json.code, 'ai_not_allowed');
    site.db('UPDATE school_classes SET ai_allowed = 1');
});

test('the daily reminder counts the cards that are due', async () => {
    const { id } = await save(a);
    const card = (await get(a, 'action=deck&id=' + id)).json.cards[0].id;
    await post(a, { action: 'review', card_id: card, grade: 0 });
    site.db('UPDATE class_members SET settings = ?', [JSON.stringify({ notify: { ripasso_on: true, ripasso_hour: 0 } })]);
    execFileSync('php', [path.join(site.root, 'bin/appunti-ai.php'), '--bells-only']);
    const n = site.db("SELECT title, url FROM notifications WHERE kind = 'ripasso'");
    assert.equal(n.length, 1, 'only who has cards to review');
    assert.match(n[0].title, /1 flashcard$/);
    assert.equal(n[0].url, '/pages/appunti-flashcard.php?class=' + classId);
});

test('merging a subject moves the decks; deleting the account or the class removes them', async () => {
    const { id } = await save(a, { shared: true });
    const card = (await get(a, 'action=deck&id=' + id)).json.cards[0].id;
    await post(b, { action: 'review', card_id: card, grade: 2 });
    await a.post('/api/classi.php', { action: 'merge_subject', id: classId, subject_id: storia, into: mate });
    assert.equal(site.db('SELECT subject_id FROM flash_decks')[0].subject_id, mate);
    const left = () => ['flash_decks', 'flash_cards', 'flash_progress'].map((t) => site.db(`SELECT COUNT(*) AS n FROM ${t}`)[0].n);
    const php = (code) => execFileSync('php', ['-r', `$_SERVER['REMOTE_ADDR'] = '127.0.0.1'; require '${site.root}/public/api/database.php'; require_once '${site.root}/public/api/classi_lib.php'; require_once '${site.root}/public/api/account_data_lib.php'; $db = getDbConnection(); ${code}`]).toString();
    const uid = site.db("SELECT id FROM accounts WHERE username = 'fc_ada'")[0].id;
    const data = JSON.parse(php(`echo json_encode(accountExport($db, ${uid}));`));
    assert.equal(data.flashcards.length, 2);
    await save(b);
    assert.deepEqual(left(), [2, 4, 1]);
    php(`accountErase($db, ${site.db("SELECT id FROM accounts WHERE username = 'fc_bea'")[0].id}, false);`);
    assert.deepEqual(left(), [1, 2, 0]);
    php(`classDelete($db, ${classId});`);
    assert.deepEqual(left(), [0, 0, 0]);
});
