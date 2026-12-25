'use strict';
// Class notes, what the audit of 2026-12-22 found: writes during the AI run, a stuck file, requests made meanwhile, merged subjects, search index
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const { promisify } = require('util');
const run = promisify(require('child_process').execFile);
const { startSite, Client, makeAdmin } = require('./helpers.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const day = (n = 0) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
let site, gemini, admin, rep, stu, A, B;
let calls = [], hook = null;      // hook(system prompt, text) -> { code } for an error, { text } for an answer

const ap = (c, b) => c.post('/api/appunti.php', b), cl = (c, b) => c.post('/api/classi.php', b), ca = (c, b) => c.post('/api/calendario.php', b);
const worker = () => run('php', [path.join(site.root, 'bin/appunti-ai.php')]).catch((e) => ({ stdout: e.stdout, stderr: e.stderr, code: e.code }));
const ask = (id) => site.db('UPDATE school_classes SET ai_requested_at = 1 WHERE id = ?', [id]);
const docs = (id, where = '1 = 1') => site.db(`SELECT doc_key, kind, status, content, subject_id FROM class_docs WHERE class_id = ? AND ${where} ORDER BY id`, [id]);
async function upload(c, fields, files = []) {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ action: 'upload', kind: 'appunti', ...fields })) fd.set(k, String(v));
    for (const f of files) fd.append('files[]', new Blob([f.content]), f.name);
    const r = await fetch(site.base + '/api/appunti.php', { method: 'POST', body: fd, headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf } });
    const j = await r.json();
    assert.equal(r.status, 200, JSON.stringify(j));
    return j.id;
}
async function makeClass(name) {
    site.db('DELETE FROM rate_limits');      // only a few requests for a class per person
    const id = (await cl(rep, { action: 'request', name, school: 'Scuola ' + name, adults: true })).json.id;
    await cl(admin, { action: 'decide', id, approve: true });
    await cl(stu, { action: 'join', code: site.db('SELECT invite_code FROM school_classes WHERE id = ?', [id])[0].invite_code });
    const periods = {}, slots = [];
    for (let d = 1; d <= 7; d++) { periods[d] = [{ start: '08:00', end: '09:00' }, { start: '09:00', end: '10:00' }, { start: '10:00', end: '11:00' }]; slots.push({ day: d, period: 3, subject: 'Storia bis' }, { day: d, period: 1, subject: 'Storia' }, { day: d, period: 2, subject: 'Fisica' }); }
    assert.equal((await cl(rep, { action: 'save_timetable', id, valid_from: '2026-01-01', periods, slots })).status, 200);
    site.db("UPDATE school_classes SET ai_last_auto = '2999-01-01' WHERE id = ?", [id]);     // only on request
    return { id, ...Object.fromEntries(site.db('SELECT id, name FROM class_subjects WHERE class_id = ?', [id]).map((s) => [s.name, s.id])) };
}

before(async () => {
    gemini = http.createServer((q, s) => {
        let raw = '';
        q.on('data', (d) => { raw += d; });
        q.on('end', async () => {
            const b = JSON.parse(raw), sys = b.systemInstruction.parts[0].text, user = b.contents[0].parts.map((p) => p.text || '').join(' ');
            calls.push(user);
            const r = (hook && await hook(sys, user)) || {};
            const text = r.text || (sys.includes('estrai le DOMANDE') ? '{"domande":[{"domanda":"Chi?","risposta":"x","origine":"prof"}]}' : sys.includes('SCHEMA (mappa') ? '{"title":"N","children":[{"label":"V"}]}'
                : sys.includes('crea un quiz') ? JSON.stringify({ questions: [0, 1, 2].map((i) => ({ question: 'D' + i, options: ['a', 'b', 'c', 'd'], answer: 1 })) }) : 'DOCUMENTO');
            s.writeHead(r.code || 200, { 'Content-Type': 'application/json' });
            s.end(JSON.stringify(r.code ? { error: { message: 'x' } } : { candidates: [{ content: { parts: [{ text }] }, finishReason: r.finish || 'STOP' }] }));
        });
    });
    await new Promise((r) => gemini.listen(0, '127.0.0.1', r));
    site = await startSite({ GEMINI_API_KEY: 'k', GEMINI_BASE_URL: `http://127.0.0.1:${gemini.address().port}`, GEMINI_FAST_RPM: 100000, GEMINI_SMART_RPM: 100000, GEMINI_FAST_RPD: 5000, GEMINI_SMART_RPD: 5000 });
    admin = await makeAdmin(site);
    rep = new Client(site); await rep.register('rep');
    stu = new Client(site); await stu.register('student');
    A = await makeClass('5A'); B = await makeClass('5B');
});
after(async () => { await site.stop(); gemini.close(); });

test('somebody writes while the AI answers: the run goes on and no answer is lost', async () => {
    for (const d of [-3, -2]) await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(d), title: 'N', body: 'appunti di storia abbastanza lunghi da essere letti e giudicati ' + d });
    await ap(rep, { action: 'add_event', class_id: A.id, subject_id: A.Storia, kind: 'verifica', date: day(4), title: 'V' });
    let n = 0;
    hook = async () => { await stu.post('/api/appunti.php', { action: 'progress_set', ref: 'x' + (++n), idx: 1 }); };
    ask(A.id);
    const r = await worker();
    hook = null;
    assert.equal(r.code || 0, 0, r.stderr);
    assert.deepEqual([...new Set(docs(A.id, "status = 'ok'").map((d) => d.kind))].sort(), ['completo', 'domande', 'lezione', 'preparazione', 'quiz', 'riassunto', 'scheda', 'schema']);
    calls = [];
    ask(A.id); await worker();
    assert.equal(calls.length, 0, 'nothing is paid twice');
});

test('a day split by topic, or a rewrite that fails: the documents that are there stay', async () => {
    await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-2), title: 'N2', body: 'una riga in piu' });
    const before = docs(A.id);
    hook = () => ({ code: 400 });
    ask(A.id); await worker();
    assert.deepEqual(docs(A.id), before, 'a failed rewrite');
    const items = site.db('SELECT id FROM class_items WHERE class_id = ? AND lesson_date = ? ORDER BY id', [A.id, day(-2)]);
    for (const [i, name] of ['T1', 'T2'].entries()) {
        const t = (await ca(rep, { action: 'save_topic', class_id: A.id, subject_id: A.Storia, name, start: day(-5) })).json.id;
        await ap(rep, { action: 'move_items', ids: [items[i].id], topic_id: t });
    }
    hook = () => ({ code: 429 });
    ask(A.id); await worker();
    assert.ok(docs(A.id, `doc_key = 'lezione:${A.Storia}:${day(-2)}'`).length, 'the old lesson, until the new ones are written');
    hook = null;
    ask(A.id); await worker();
    assert.deepEqual(docs(A.id, `kind = 'lezione' AND lesson_date = '${day(-2)}'`).map((d) => d.doc_key.replace(/.*:t\d+$/, 'split')), ['split', 'split']);
});

test('"Genera ora" pressed during a run is done by the next one; the AI switched off during a run gets nothing more', async () => {
    await upload(stu, { class_id: A.id, subject_id: A.Fisica, lesson_date: day(-60), body: 'vecchia lezione' });
    site.db('UPDATE class_items SET updated_at = 1 WHERE lesson_date = ?', [day(-60)]);
    await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-1), body: 'lezione nuova' });
    await upload(stu, { class_id: B.id, subject_id: B.Storia, lesson_date: day(-1), body: 'TESTO DELLA CLASSE B' });
    let pressed = null;
    hook = async () => {
        if (pressed) return;
        pressed = (await ap(stu, { action: 'generate', class_id: A.id, from: day(-61), to: day(-59) })).json;
        await cl(rep, { action: 'ai_switch', id: B.id });
    };
    site.db('UPDATE school_classes SET ai_last_manual = NULL');
    calls = [];
    ask(A.id); ask(B.id); await worker();
    hook = null;
    assert.equal(pressed.success, true);
    assert.equal(calls.filter((c) => c.includes('CLASSE B')).length, 0);
    await worker();
    assert.equal(docs(A.id, `kind = 'lezione' AND lesson_date = '${day(-60)}'`).length, 1);
});

test('a file Google never answers for does not stop the others', async () => {
    await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-1) }, [{ name: 'cattivo.png', content: PNG }]);
    await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-1) }, [{ name: 'buono.png', content: PNG }]);
    hook = (sys, user) => (user.includes('cattivo') ? { code: 503 } : null);
    calls = [];
    await worker();
    assert.equal(calls.length, 1, 'one call, then it stops as before');
    await worker();
    hook = null;
    assert.deepEqual(site.db("SELECT original_name AS n, text_status AS s FROM class_item_files WHERE original_name LIKE '%ivo.png' OR original_name = 'buono.png' ORDER BY id"), [{ n: 'cattivo.png', s: 'pending' }, { n: 'buono.png', s: 'done' }]);
    site.db("UPDATE class_item_files SET text_status = 'failed' WHERE text_status = 'pending'");
});

test('two files Google never answers for do not stop the others either', async () => {
    for (const n of ['rotto1', 'rotto2', 'sano']) await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-1) }, [{ name: n + '.png', content: PNG }]);
    hook = (sys, user) => (user.includes('rotto') ? { code: 503 } : null);
    for (let i = 0; i < 3; i++) await worker();
    hook = null;
    assert.equal(site.db("SELECT text_status AS s FROM class_item_files WHERE original_name = 'sano.png'")[0].s, 'done');
    site.db("UPDATE class_item_files SET text_status = 'failed' WHERE text_status = 'pending'");
});

test('a note changed by hand WHILE the AI reads it keeps the change', async () => {
    const body = 'testo abbastanza lungo da essere giudicato dalla AI, sulla rivoluzione francese e le sue cause';
    const topic = (await ca(rep, { action: 'save_topic', class_id: A.id, subject_id: A.Storia, name: 'Rivoluzione', start: day(-5) })).json.id;
    const id = await upload(stu, { class_id: A.id, subject_id: A.Storia, kind: 'auto', lesson_date: day(-1), title: 'z', body });
    hook = async (sys) => {
        if (!sys.includes('materia')) return null;
        await ap(stu, { action: 'edit_item', id, subject_id: A.Fisica, kind: 'libro', lesson_date: day(-1), title: 'z', body });
        return { text: JSON.stringify({ tipo: 'slide', materia: 'Storia', data: null, sicuro: false, argomento: 'Rivoluzione' }) };
    };
    await worker();
    hook = null;
    const it = site.db('SELECT kind, subject_id, topic_id FROM class_items WHERE id = ?', [id])[0];
    assert.deepEqual([it.kind, it.subject_id], ['libro', A.Fisica]);
    assert.notEqual(it.topic_id, topic, 'never a topic of another subject');
});

test('a type chosen by hand stays; who left the class gets no more notifications', async () => {
    const gone = new Client(site); await gone.register('gone');
    await cl(gone, { action: 'join', code: site.db('SELECT invite_code FROM school_classes WHERE id = ?', [A.id])[0].invite_code });
    const body = 'testo abbastanza lungo da essere giudicato dalla AI, sulla storia del Novecento in Europa';
    const mine = await upload(stu, { class_id: A.id, subject_id: A.Storia, kind: 'auto', lesson_date: day(-1), title: 'x', body });
    await upload(gone, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-1), title: 'y', body });
    assert.equal((await ap(stu, { action: 'edit_item', id: mine, subject_id: A.Storia, kind: 'libro', lesson_date: day(-1), title: 'x', body })).status, 200);
    assert.equal((await cl(gone, { action: 'leave', id: A.id })).status, 200);
    hook = (sys) => (sys.includes('materia') ? { text: JSON.stringify({ tipo: 'slide', materia: 'Fisica', data: null, sicuro: true, argomento: '' }) } : null);
    await worker();
    hook = null;
    assert.deepEqual(site.db('SELECT kind, ai_state FROM class_items WHERE id = ?', [mine]), [{ kind: 'libro', ai_state: 'done' }]);
    assert.equal(site.db("SELECT COUNT(*) AS n FROM notifications WHERE user_id = (SELECT id FROM accounts WHERE username = 'gone')")[0].n, 0);
});

test('search: a note is found under its subject of now, and no more after it is deleted', async () => {
    const id = await upload(stu, { class_id: A.id, subject_id: A.Storia, lesson_date: day(-8), title: 'Ricerca', body: 'parolaunica nel testo' }, [{ name: 'foglio.txt', content: 'parolaunica nel file' }]);
    const find = async (s = '') => (await stu.get(`/api/appunti.php?action=search&class_id=${A.id}&q=parolaunica${s && '&subject_id=' + s}`)).json.results;
    assert.deepEqual((await find()).map((r) => r.kind).sort(), ['file', 'item']);
    assert.equal((await ap(stu, { action: 'edit_item', id, subject_id: A.Fisica, kind: 'appunti', lesson_date: day(-9), title: 'Ricerca', body: 'parolaunica nel testo' })).status, 200);
    assert.equal((await find(A.Storia)).length, 0);
    const now = await find(A.Fisica);
    assert.deepEqual(now.map((r) => [r.subject, r.lesson_date]), [['Fisica', day(-9)], ['Fisica', day(-9)]]);
    assert.equal(now.find((r) => r.kind === 'file').file.name, 'foglio.txt');
    assert.equal(now.find((r) => r.kind === 'item').item.author, 'student');
    await ap(stu, { action: 'delete_item', id });
    assert.equal((await find()).length, 0);
});

test('merging a subject: the documents of the other days stay, homework and turns follow', async () => {
    const dup = B['Storia bis'];
    const doc = (s, d, content) => site.db(`INSERT INTO class_docs (class_id, doc_key, subject_id, lesson_date, kind, title, content, sources, input_hash, model, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'lezione', 'L', ?, '[]', 'h', 'm', 'ok', 1, 1)`, [B.id, `lezione:${s}:${d}`, s, d, content]);
    doc(B.Storia, day(-70), 'vecchia'); doc(dup, day(-71), 'del doppione');
    assert.equal((await ca(stu, { action: 'save_homework', class_id: B.id, subject_id: dup, due: day(3), body: 'esercizi' })).status, 200);
    assert.equal((await cl(rep, { action: 'delete_subject', id: B.id, subject_id: dup })).status, 400, 'homework counts as material');
    assert.equal((await cl(rep, { action: 'merge_subject', id: B.id, subject_id: dup, into: B.Storia })).status, 200);
    assert.deepEqual(docs(B.id, "kind = 'lezione' AND lesson_date < '" + day(-65) + "'").map((d) => [d.doc_key, d.content, d.subject_id]),
        [[`lezione:${B.Storia}:${day(-70)}`, 'vecchia', B.Storia], [`lezione:${B.Storia}:${day(-71)}`, 'del doppione', B.Storia]]);
    assert.equal(site.db('SELECT subject_id FROM class_homework WHERE class_id = ?', [B.id])[0].subject_id, B.Storia);
});

test('merging a subject whose document is only a leftover: the good one stays, and the search index follows', async () => {
    const C = await makeClass('5C'), dup = C['Storia bis'];
    await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-40), body: 'materiale' });
    const doc = (s, content) => site.db(`INSERT INTO class_docs (class_id, doc_key, subject_id, lesson_date, kind, title, content, sources, input_hash, model, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'lezione', 'L', ?, '[]', 'h', 'm', 'ok', 1, 1)`, [C.id, `lezione:${s}:${day(-40)}`, s, day(-40), content]);
    doc(C.Storia, 'documento buono'); doc(dup, 'avanzo');
    assert.equal((await cl(rep, { action: 'merge_subject', id: C.id, subject_id: dup, into: C.Storia })).status, 200);
    assert.deepEqual(docs(C.id).map((d) => [d.doc_key, d.content]), [[`lezione:${C.Storia}:${day(-40)}`, 'documento buono']]);
    assert.deepEqual(site.db("SELECT body FROM notes_fts WHERE body IN ('documento buono', 'avanzo')"), [{ body: 'documento buono' }]);
});

test('two subjects merged WHILE the AI writes: their documents stay, none for the subject that is gone', async () => {
    const D = await makeClass('5D'), dup = D['Storia bis'];
    await upload(stu, { class_id: D.id, subject_id: dup, lesson_date: day(-2), body: 'appunti di storia' });
    ask(D.id); await worker();
    const n = docs(D.id, "kind = 'lezione'").length;
    assert.equal(n, 1);
    await upload(stu, { class_id: D.id, subject_id: D.Fisica, lesson_date: day(-3), body: 'appunti di fisica' });
    let merged = 0;
    hook = async () => { if (!merged++) await cl(rep, { action: 'merge_subject', id: D.id, subject_id: dup, into: D.Storia }); };
    ask(D.id); await worker();
    hook = null;
    assert.ok(merged);
    assert.equal(docs(D.id, `doc_key = 'lezione:${D.Storia}:${day(-2)}'`).length, 1);
    assert.equal(docs(D.id, `subject_id = ${dup}`).length, 0);
});

test('a holiday of more than 120 days has its own reason', async () => {
    assert.equal((await ca(rep, { action: 'save_dayoff', class_id: A.id, from: '2027-01-01', to: '2027-06-30' })).json.code, 'too_many_days');
    assert.equal((await ca(rep, { action: 'save_dayoff', class_id: A.id, from: '2027-01-02', to: '2027-01-01' })).json.code, 'bad_dates');
});

test('a banned member cannot post on the class board', async () => {
    site.db("UPDATE accounts SET is_banned = 1 WHERE username = 'rep'");
    const r = await rep.post('/api/bacheca.php', { action: 'save_announcement', class_id: A.id, title: 'x', body: 'y' });
    site.db("UPDATE accounts SET is_banned = 0 WHERE username = 'rep'");
    assert.equal(r.json.code, 'restricted');
});

test('zip: a long file name keeps its extension', async () => {
    await upload(stu, { class_id: A.id, subject_id: A.Fisica, lesson_date: day(-20) }, [{ name: 'a'.repeat(100) + '.txt', content: 'testo' }]);
    const out = await run('php', ['-r', 'require $argv[1] . "/public/api/appunti_zip.php"; echo zipFileName(str_repeat("a", 100) . ".pdf"), "|", zipFileName("senza estensione"), "|", zipFileName(".htaccess");', site.root]);
    const [long, plain, dot] = out.stdout.split('|');
    assert.equal(long, 'a'.repeat(76) + '.pdf');
    assert.equal(plain, 'senza estensione');
    assert.match(dot, /htaccess$/);
});

/* ---------- audit of 2026-12-24 ---------- */

const points = () => ['score_events', 'quiz_answers', 'review_cards'].map((t) => site.db(`SELECT COUNT(*) AS n FROM ${t}`)[0].n);

test('documents born with the old mark (author\'s name inside) are not written again, and nobody loses quiz points; a new name changes nothing either', async () => {
    const fs = require('fs'), crypto = require('crypto');
    const C = await makeClass('5C'), file = path.join(site.root, 'public/api/appunti_ai.php'), now = fs.readFileSync(file, 'utf8');
    hook = null;
    // a lesson, one with a file, a test with the teacher's questions of a lesson that has no document yet
    await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-3), body: 'Napoleone nasce nel 1769' });
    await upload(rep, { class_id: C.id, subject_id: C.Storia, kind: 'domande', lesson_date: day(-2), body: 'Dove nasce?' }, [{ name: 'a.png', content: PNG }]);
    const ev = (await ap(rep, { action: 'add_event', class_id: C.id, subject_id: C.Storia, kind: 'verifica', date: day(5) })).json.id;
    fs.writeFileSync(file, now.replace('bool $withAuthor = false', 'bool $withAuthor = true'));
    assert.notEqual(fs.readFileSync(file, 'utf8'), now);
    ask(C.id); await worker();
    const quiz = site.db("SELECT id FROM class_docs WHERE event_id = ? AND kind = 'quiz'", [ev])[0].id;
    const lesson = site.db("SELECT input_hash FROM class_docs WHERE doc_key = ?", [`lezione:${C.Storia}:${day(-3)}`])[0].input_hash;
    assert.equal(lesson, crypto.createHash('sha256').update(`[1] Appunti di student — ${day(-3)}\nNapoleone nasce nel 1769|`).digest('hex'), 'exactly the mark of the old code');
    // a rewrite that failed keeps its document with the mark "error:"
    site.db("UPDATE class_docs SET input_hash = 'error:' || input_hash WHERE doc_key = ?", [`domande:${C.Storia}:${day(-3)}`]);
    await ap(stu, { action: 'quiz_answer', doc_id: quiz, q: 0, choice: 1 });
    await ap(stu, { action: 'quiz_answer', doc_id: quiz, q: 1, choice: 0 });
    site.db("INSERT INTO score_events (class_id, user_id, kind, points, ref, created_at) VALUES (?, 1, 'quiz', 10, ?, 1)", [C.id, `quiz:${quiz}:0`]);
    const all = () => site.db('SELECT id, content, updated_at FROM class_docs WHERE class_id = ? ORDER BY id', [C.id]);
    const before = [all(), points()];

    fs.writeFileSync(file, now);      // the new version goes online
    const daily = async () => { site.db("UPDATE school_classes SET ai_last_auto = NULL, summary_time = '00:00' WHERE id = ?", [C.id]); calls = []; await worker(); return calls.length; };
    assert.equal(await daily(), 0, 'no call: nothing is written again');
    assert.deepEqual([all(), points()], before);
    await cl(stu, { action: 'display_name', id: C.id, name: 'Gigi' });
    assert.equal(await daily(), 0, 'a new name is not new material');
    assert.deepEqual([all(), points()], before);

    await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-3), body: 'Poi va a scuola in Francia' });
    assert.ok(await daily() > 0, 'new material still is');
    assert.ok(!calls.some((t) => /Gigi|student/.test(t)), 'no name of a classmate goes to the AI');
    site.db("UPDATE school_classes SET ai_last_auto = '2999-01-01' WHERE id = ?", [C.id]);
});

test('an answer cut at the output limit says so, in the transcription and in the document', async () => {
    const C = await makeClass('5D');
    await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-1), body: 'testo' }, [{ name: 'a.png', content: PNG }]);
    hook = (sys) => (/trascrittore|APPUNTI COMPLETI/.test(sys) ? { text: 'prima parte e poi si interr', finish: 'MAX_TOKENS' } : null);
    ask(C.id); await worker();
    hook = null;
    assert.match(site.db('SELECT f.text FROM class_item_files f WHERE class_id = ?', [C.id])[0].text, /si interr\n\n> ⚠️ Testo tagliato/);
    const d = docs(C.id);
    assert.match(d.find((x) => x.kind === 'lezione').content, /⚠️ Testo tagliato/);
    assert.ok(!/tagliato/.test(d.find((x) => x.kind === 'domande').content));
});

test('a test moved to another subject and day takes its documents with it, also the ones left behind before', async () => {
    const C = await makeClass('5E');
    await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-1), body: 'testo' });
    const id = (await ap(rep, { action: 'add_event', class_id: C.id, subject_id: C.Storia, kind: 'verifica', date: day(5) })).json.id;
    ask(C.id); await worker();
    const where = () => [...new Set(site.db('SELECT subject_id, lesson_date FROM class_docs WHERE event_id = ?', [id]).map((d) => d.subject_id + ' ' + d.lesson_date))];
    assert.deepEqual(where(), [`${C.Storia} ${day(5)}`]);
    await ap(rep, { action: 'edit_event', id, subject_id: C.Fisica, kind: 'verifica', date: day(6) });
    assert.deepEqual(where(), [`${C.Fisica} ${day(6)}`]);
    site.db('UPDATE class_docs SET subject_id = ?, lesson_date = ? WHERE event_id = ?', [C.Storia, day(5), id]);
    ask(C.id); await worker();
    assert.deepEqual(where(), [`${C.Fisica} ${day(6)}`], 'the next run puts them right');
    assert.equal(docs(C.id, `kind = 'lezione' AND subject_id = ${C.Storia}`).length, 1, 'the lessons do not move');
});

test('the summary time in the last minutes of the day still has its run', async () => {
    const C = await makeClass('5F');
    await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-1), body: 'testo' });
    site.db("UPDATE school_classes SET ai_last_auto = NULL, summary_time = '23:58', timezone = 'UTC' WHERE id = ?", [C.id]);
    const at = async (hm) => { calls = []; await run('php', [path.join(site.root, 'bin/appunti-ai.php'), '--now=' + Date.parse(`${day()}T${hm}:00Z`) / 1000]); return calls.length; };
    assert.equal(await at('23:49'), 0);
    assert.ok(await at('23:54') > 0);
    assert.equal(await at('23:59'), 0, 'once');
});

test('a topic deleted from the calendar: the documents of its split day no longer point at it', async () => {
    const C = await makeClass('5G');
    const topic = async (name) => (await ca(rep, { action: 'save_topic', class_id: C.id, subject_id: C.Storia, name, start: day(-9) })).json.id;
    const [t1, t2] = [await topic('T1'), await topic('T2')];
    for (const t of [t1, t2]) await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-1), body: 'testo ' + t, topic_id: t });
    ask(C.id); await worker();
    const topics = () => site.db("SELECT topic_id FROM class_docs WHERE class_id = ? AND kind = 'lezione' ORDER BY id", [C.id]).map((d) => d.topic_id);
    assert.deepEqual(topics(), [t1, t2]);
    await ca(rep, { action: 'delete_topic', id: t2 });
    assert.deepEqual(topics(), [t1, null]);
});

test('sources: the names of now, and none after the account is erased, not even in the documents of before', async () => {
    const C = await makeClass('5H');
    const luigi = new Client(site); await luigi.register('luigi_v');
    await cl(luigi, { action: 'join', code: site.db('SELECT invite_code FROM school_classes WHERE id = ?', [C.id])[0].invite_code });
    const item = await upload(luigi, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-1), body: 'testo' });
    const other = await upload(stu, { class_id: C.id, subject_id: C.Storia, lesson_date: day(-1), body: 'altro testo' });
    ask(C.id); await worker();
    const id = site.db("SELECT id FROM class_docs WHERE class_id = ? AND kind = 'lezione'", [C.id])[0].id;
    const saved = () => site.db('SELECT sources FROM class_docs WHERE id = ?', [id])[0].sources;
    assert.ok(!saved().includes('author'));
    // a document as the old code saved it, with a note deleted since
    site.db('UPDATE class_docs SET sources = ? WHERE id = ?', [JSON.stringify([[1, item, 'Luigi Verdi'], [2, other, 'student'], [3, 99999, 'Luigi Verdi']].map(([n, item_id, author]) => ({ n, item_id, author, kind: 'appunti', title: 'è "così"' }))), id]);
    const seen = async () => (await stu.get('/api/appunti.php?action=doc&id=' + id)).json.doc.sources.map((s) => [s.n, s.author, s.title]);
    await cl(luigi, { action: 'display_name', id: C.id, name: 'Gigi' });
    assert.deepEqual(await seen(), [[1, 'Gigi', 'è "così"'], [2, 'student', 'è "così"'], [3, null, 'è "così"']]);
    const gone = await luigi.post('/api/account_data.php', { action: 'delete', password: 'password123', confirm: 'luigi_v' });
    assert.equal(gone.status, 200, gone.text);
    assert.ok(!/Verdi|author/.test(saved()));
    assert.deepEqual(await seen(), [[1, null, 'è "così"'], [2, 'student', 'è "così"'], [3, null, 'è "così"']]);
});

test('class deleted: no notification, reminder or run note stays; subject deleted: its decks stay without a subject', async () => {
    const C = await makeClass('5L');
    const deck = (await stu.post('/api/flashcard.php', { action: 'save', class_id: C.id, title: 'M', subject_id: C.Fisica, cards: [{ front: 'a', back: 'b' }] })).json.id;
    assert.equal((await cl(rep, { action: 'delete_subject', id: C.id, subject_id: C.Fisica })).status, 200);
    assert.equal(site.db('SELECT subject_id FROM flash_decks WHERE id = ?', [deck])[0].subject_id, null);
    const ev = (await ap(rep, { action: 'add_event', class_id: C.id, subject_id: C.Storia, kind: 'verifica', date: day(5) })).json.id;
    site.db("INSERT INTO class_event_reminders (event_id, slot, sent_at) VALUES (?, 'd7', 1)", [ev]);
    site.db("INSERT INTO notifications (user_id, class_id, kind, title, created_at) VALUES (1, ?, 'promemoria', 'x', 1)", [C.id]);
    site.db("INSERT INTO app_settings (key, value) VALUES (?, '{}')", ['ai_last_run:' + C.id]);
    await cl(admin, { action: 'delete_class', id: C.id });
    const n = (sql, v) => site.db('SELECT COUNT(*) AS n FROM ' + sql, [v])[0].n;
    assert.deepEqual([n('notifications WHERE class_id = ?', C.id), n('class_event_reminders WHERE event_id = ?', ev), n('app_settings WHERE key = ?', 'ai_last_run:' + C.id)], [0, 0, 0]);
});

test('a proposed test that is already in the calendar is not written twice', async () => {
    const data = JSON.stringify({ kind: 'verifica', subject_id: B.Fisica, date: day(8) });
    const propose = () => site.db("INSERT INTO class_board (class_id, kind, title, body, data, status, created_at) VALUES (?, 'proposta_verifica', 'V', 'x', ?, 'open', 1) RETURNING id", [B.id, data])[0].id;
    const events = () => site.db('SELECT COUNT(*) AS n FROM class_events WHERE class_id = ? AND subject_id = ? AND event_date = ?', [B.id, B.Fisica, day(8)])[0].n;
    const accept = (id) => rep.post('/api/bacheca.php', { action: 'resolve_report', id, accept: true });
    const first = propose();
    assert.deepEqual((await Promise.all([accept(first), accept(first), accept(first)])).map((r) => r.status).sort(), [200, 404, 404]);
    assert.equal(events(), 1);
    const second = propose();
    assert.equal((await accept(second)).status, 200);
    assert.equal(events(), 1);
    assert.equal(site.db('SELECT status FROM class_board WHERE id = ?', [second])[0].status, 'done');
});

test('the questions asked in class: the same answer as comparing each one with all the others, and quick on a year of lessons', async () => {
    const code = `require $argv[1] . '/public/api/database.php'; require $argv[1] . '/public/api/appunti_lib.php'; $db = getDbConnection(); mt_srand(7);
        function slow(PDO $db, int $c): array {   // the plain way: every question with every group
            $groups = [];
            foreach ($db->query("SELECT subject_id, content FROM class_docs WHERE class_id = $c AND kind = 'domande' ORDER BY lesson_date")->fetchAll() as $d) foreach (json_decode($d['content'], true)['domande'] as $q) {
                $w = notesWords($q['domanda']); $hit = null;
                foreach ($groups as $k => $g) {
                    if ($g['s'] !== (int)$d['subject_id']) continue;
                    $common = count(array_intersect($w, $g['w'])); $small = min(count($w), count($g['w']));
                    if ($small > 0 && $common >= min(2, $small) && $common / $small >= ($small <= 3 ? 0.8 : 0.6)) { $hit = $k; break; }
                }
                if ($hit === null) $groups[] = ['s' => (int)$d['subject_id'], 'w' => $w, 'q' => $q['domanda'], 'n' => 1]; else $groups[$hit]['n']++;
            }
            $out = array_map(fn($g) => $g['s'] . '|' . $g['q'] . '|' . $g['n'], $groups); sort($out); return $out;
        }
        $fill = function (int $c, int $days, int $vocab) use ($db) {
            $db->beginTransaction();
            $ins = $db->prepare("INSERT INTO class_docs (class_id, doc_key, subject_id, kind, lesson_date, title, content, status, created_at, updated_at) VALUES (?, ?, ?, 'domande', ?, 'D', ?, 'ok', 1, 1)");
            for ($s = 1; $s <= 3; $s++) for ($d = 0; $d < $days; $d++) {
                $qs = [];
                for ($i = 0; $i < 10; $i++) { $t = []; for ($k = mt_rand(1, 7); $k > 0; $k--) $t[] = 'parola' . mt_rand(1, $vocab); $qs[] = ['domanda' => implode(' ', $t), 'risposta' => 'r', 'origine' => 'prof']; }
                $ins->execute([$c, "domande:$s:$d", $s, date('Y-m-d', 1700000000 + $d * 86400), json_encode(['domande' => $qs])]);
            }
            $db->commit();
        };
        $fill(9001, 12, 25); $fill(9002, 200, 3000);
        $fast = array_map(fn($g) => $g['subject_id'] . '|' . $g['domanda'] . '|' . $g['count'], notesAskedQuestions($db, 9001)); sort($fast);
        $t = microtime(true); $n = count(notesAskedQuestions($db, 9002));
        echo json_encode([$fast === slow($db, 9001), count($fast), $n, microtime(true) - $t]);`;
    const [same, groups, many, seconds] = JSON.parse((await run('php', ['-r', code, site.root])).stdout);
    assert.ok(same && groups > 10 && groups < 360, 'same groups, some put together: ' + groups);
    assert.ok(many > 3000 && seconds < 2, `${many} groups in ${seconds} s`);
    site.db('DELETE FROM class_docs WHERE class_id > 9000');
});
