// tests/appunti-rigenera-quiz.test.js — regenerating a quiz drops the answers AND the points earned from the old questions
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { startSite, Client, makeAdmin } = require('./helpers');

let site, mario, luigi, classId, docId;
const quiz = (t) => JSON.stringify({ questions: [0, 1].map((i) => ({ topic: 'T', question: `${t} ${i}?`, options: ['a', 'b', 'c', 'd'], answer: 1, explanation: 'x' })) });
test.before(async () => {
    site = await startSite();
    const admin = await makeAdmin(site, 'rq_admin');
    mario = new Client(site); await mario.register('rq_mario');
    luigi = new Client(site); await luigi.register('rq_luigi');
    classId = (await mario.post('/api/classi.php', { action: 'request', name: '5F', school: 'ITIS Test', adults: true })).json.id;
    await admin.post('/api/classi.php', { action: 'decide', id: classId, approve: true });
    const code = (await mario.get(`/api/classi.php?action=class&id=${classId}`)).json.class.invite_code;
    await luigi.post('/api/classi.php', { action: 'join', code });
    await mario.post('/api/classi.php', { action: 'save_timetable', id: classId, valid_from: '2026-01-01',
        periods: { 1: [{ start: '08:00', end: '09:00' }] }, slots: [{ day: 1, period: 1, subject: 'Storia' }] });
    const sid = site.db('SELECT id FROM class_subjects WHERE class_id = ?', [classId])[0].id;
    const now = Math.floor(Date.now() / 1000);
    site.db(`INSERT INTO class_docs (class_id, doc_key, subject_id, kind, title, content, sources, input_hash, model, status, created_at, updated_at)
             VALUES (?, 'quiz:s', ?, 'quiz', 'Quiz', ?, '[]', 'h', 'test', 'ok', ?, ?)`, [classId, sid, quiz('Old'), now, now]);
    docId = site.db("SELECT id FROM class_docs WHERE doc_key = 'quiz:s'")[0].id;
});
test.after(() => site.stop());

const regenerate = (content) => execFileSync('php', ['-r',
    'require dirname($argv[1]) . "/database.php"; require $argv[1]; $db = getDbConnection(); aiSaveDoc($db, ["class_id" => (int)$argv[2], "doc_key" => "quiz:s", "subject_id" => (int)$argv[3], "kind" => "quiz", "title" => "Quiz", "content" => $argv[4], "sources" => [], "input_hash" => "h2", "model" => "t", "status" => "ok"]);',
    path.join(site.root, 'public/api/appunti_ai.php'), String(classId), String(site.db('SELECT subject_id FROM class_docs WHERE id = ?', [docId])[0].subject_id), content], { cwd: site.root });

test('a regenerated quiz removes the old answers and the points they gave, other points stay', async () => {
    const r = (await luigi.post('/api/appunti.php', { action: 'quiz_answer', doc_id: docId, q: 0, choice: 1 })).json;
    assert.equal(r.correct, true);
    // points are only given when the answer is not "too fast": put one by hand so the test does not depend on timing
    const uid = site.db("SELECT id FROM accounts WHERE username = 'rq_luigi'")[0].id;
    const ev = (ref) => site.db("INSERT INTO score_events (class_id, user_id, kind, points, ref, created_at) VALUES (?, ?, 'quiz', 10, ?, ?) RETURNING id", [classId, uid, ref, Math.floor(Date.now() / 1000)]);
    ev(`quiz:${docId}:1`); ev(`review:${docId}:0:1`); ev('quiz:9999:0');
    const count = () => site.db('SELECT COUNT(*) AS n FROM score_events WHERE class_id = ?', [classId])[0].n;
    const before = count();
    regenerate(quiz('Old'));   // same content: nothing changes
    assert.equal(count(), before);
    regenerate(quiz('New'));
    assert.equal(site.db('SELECT COUNT(*) AS n FROM quiz_answers WHERE doc_id = ?', [docId])[0].n, 0);
    const refs = site.db('SELECT ref FROM score_events WHERE class_id = ?', [classId]).map((x) => x.ref);
    assert.ok(!refs.some((x) => x.startsWith(`quiz:${docId}:`) || x.startsWith(`review:${docId}:`)), 'points of the old quiz are gone: ' + refs);
    assert.ok(refs.includes('quiz:9999:0'), 'points of other quizzes stay');
});
