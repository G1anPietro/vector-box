// tests/pronostici.test.js — Predictions: the points, the server (hidden picks, closing, who may do what, two at once, limits, deletion), the page with three phones
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');
const R = require('../public/js/pronostici.js');

const API = '/api/pronostici.php';
let site;
test.before(async () => { site = await startSite(); await fetch(site.base + API); });   // the first request makes the database
test.after(() => site.stop());
test.beforeEach(() => { site.db('DELETE FROM rate_limits'); });
const person = () => new Client(site).init();
const now = () => Math.floor(Date.now() / 1000);
const QS = [{ q: 'Who wins?', o: ['Ann', 'Bob', 'Cid'] }, { q: 'Extra time?', o: ['Yes', 'No'] }];
const key = (n) => String(n).padStart(22, 'k');
const create = async (c, extra) => c.post(API, { action: 'create', title: 'The match', closes_at: null, questions: QS, ...extra });
const answer = (c, id, name, secret, p) => c.post(API, { action: 'answer', id, name, secret, p });
const see = async (c, id) => (await c.get(`${API}?id=${id}`)).json;

test('the points: 3 for a right answer, 5 for the only one, level = same place, cancelled and unknown give nothing', () => {
    const q = (...r) => r.map((x) => ({ r: x })), P = (o) => Object.entries(o).map(([name, p]) => ({ name, p }));
    const table = (qs, people) => R.rank(qs, P(people)).map((r) => [r.place, r.name, r.points]);
    assert.deepEqual(table(q(0, 1), { ale: [0, 1], bea: [0, 0], cid: [1, null] }), [[1, 'ale', 8], [2, 'bea', 3], [3, 'cid', 0]]);
    assert.deepEqual(table(q(0, 1), { cid: [1, 0], ale: [0, 0], bea: [0, 0], dan: [] }), [[1, 'ale', 3], [1, 'bea', 3], [3, 'cid', 0], [3, 'dan', 0]]);
    assert.deepEqual(table(q(-1, null), { ale: [0, 1], bea: [-1, null] }), [[1, 'ale', 0], [1, 'bea', 0]]);
    assert.deepEqual(table(q(0), { solo: [0] }), [[1, 'solo', 5]]);
    assert.deepEqual(table(q(0), {}), []);
    assert.equal(R.utc(''), null); assert.equal(R.utc('x'), null);
    const code = "console.log(require('./public/js/pronostici.js').utc(process.argv[1]))";
    const at = (TZ, s) => Number(execFileSync(process.execPath, ['-e', code, s], { cwd: path.join(__dirname, '..'), env: { ...process.env, TZ }, encoding: 'utf8' }));
    assert.equal(at('Europe/Rome', '2027-02-13T20:45'), Date.UTC(2027, 1, 13, 19, 45) / 1000, 'winter in Italy');
    assert.equal(at('Europe/Rome', '2027-07-13T20:45'), Date.UTC(2027, 6, 13, 18, 45) / 1000, 'summer in Italy');
    assert.equal(at('America/New_York', '2027-02-13T14:45'), Date.UTC(2027, 1, 13, 19, 45) / 1000, 'the same moment');
});

test('while it is open nobody gets the picks of the others, not even who made it: only how many', async () => {
    const a = await person(), b = await person(), g = (await create(a, { title: ' <b>Final</b>‮ ', closes_at: now() + 3600 })).json;
    assert.match(g.token, /^[\w-]{22}$/);
    assert.deepEqual([g.title, g.closed, g.count, g.people, g.questions], ['<b>Final</b>', false, 0, [], QS.map((q) => ({ ...q, r: null }))]);
    const [x, y] = await Promise.all([answer(a, g.id, 'Ale', key(1), [0, 1]), answer(b, g.id, 'Zoe', key(2), [2, null])]);   // the same moment: both are in
    assert.deepEqual([x.status, y.status], [200, 200]);
    for (const r of [x.json, y.json, await see(b, g.id), await see(a, g.id), (await a.post(API, { action: 'add', id: g.id, token: g.token, q: 'Goals?', o: ['0', '1'] })).json]) {
        assert.deepEqual(r.people, []);
        assert.ok(!/Ale|Zoe|token|secret|hash|picks/.test(JSON.stringify(r)), JSON.stringify(r));
    }
    assert.equal((await see(b, g.id)).count, 2);
    // the same phone again changes its own row, also when the first answer of the server got lost
    assert.equal((await answer(b, g.id, 'Zoe', key(2), [1, 0, 1])).json.count, 2);
    const other = (await create(a)).json;   // the same key on another page is another person
    assert.equal((await answer(b, other.id, 'Zoe', key(2), [0])).json.count, 1);
    assert.equal((await answer(b, g.id, 'ZOE', key(3), [0])).json.code, 'name_taken');
    const twins = await Promise.all([answer(a, g.id, 'Cid', key(4), [0]), answer(b, g.id, 'cid', key(5), [1])]);
    assert.deepEqual(twins.map((t) => t.status).sort(), [200, 409]);
    const closed = (await a.post(API, { action: 'close', id: g.id, token: g.token })).json;
    assert.equal(closed.closed, true);
    assert.deepEqual(closed.people.slice(0, 2).sort((p, q) => (p.name < q.name ? -1 : 1)).map((p) => [p.name, p.p]), [['Ale', [0, 1]], ['Zoe', [1, 0, 1]]]);
    const seen = await b.get(`${API}?id=${g.id}`);
    assert.ok(!/token|secret|hash/.test(JSON.stringify(seen.json)));
    assert.match(seen.headers.get('cache-control'), /no-store/);
});

test('the closing is the clock of the server; then no answer, no new question; the results only after it, and they can be corrected', async () => {
    const a = await person(), b = await person(), g = (await create(a, { closes_at: now() + 3600 })).json;
    const mark = (question, r, token = g.token) => a.post(API, { action: 'mark', id: g.id, token, question, r });
    await answer(a, g.id, 'Ale', key(1), [0, 1]); await answer(b, g.id, 'Bea', key(2), [0, 0]);
    assert.equal((await mark(0, 0)).json.code, 'open', 'the answers could still be changed to the right one');
    site.db('UPDATE pronostici_games SET closes_at = ? WHERE id = ?', [now() - 1, g.id]);
    for (const [name, k, p] of [['Ale', key(1), [1, 1]], ['Late', key(3), [0, 0]]]) { const r = await answer(b, g.id, name, k, p); assert.deepEqual([r.status, r.json.code], [409, 'closed']); }
    assert.equal((await a.post(API, { action: 'add', id: g.id, token: g.token, q: 'New?', o: ['1', '2'] })).json.code, 'closed');
    assert.equal((await a.post(API, { action: 'close', id: g.id, token: g.token })).json.code, 'closed');
    assert.deepEqual((await see(b, g.id)).people.map((p) => p.p), [[0, 1], [0, 0]]);
    for (const token of [null, key(1), [g.token], '']) assert.equal((await mark(0, 0, token)).status, 404);
    for (const [q, r] of [[0, 3], [2, 0], [-1, 0], ['0', 0], [0, '1'], [0, -2], [0, 1.5], [null, 0], [0, [0]]]) assert.equal((await mark(q, r)).json.code, 'bad_input', JSON.stringify([q, r]));
    const points = async () => { const s = await see(b, g.id); return R.rank(s.questions, s.people).map((r) => [r.place, r.name, r.points]); };
    await mark(0, 0); await mark(1, 1);
    assert.deepEqual(await points(), [[1, 'Ale', 8], [2, 'Bea', 3]]);
    await mark(1, 0); assert.deepEqual(await points(), [[1, 'Bea', 8], [2, 'Ale', 3]]);
    await mark(1, -1); assert.deepEqual(await points(), [[1, 'Ale', 3], [1, 'Bea', 3]]);
    await mark(0, null); assert.deepEqual((await see(b, g.id)).questions.map((q) => q.r), [null, -1]);
    await Promise.all([mark(0, 2), mark(1, 1)]);   // two results at the same moment: both stay
    assert.deepEqual((await see(b, g.id)).questions.map((q) => q.r), [2, 1]);
});

test('only who made it closes, adds, takes off and deletes', async () => {
    const a = await person(), b = await person(), g = (await create(a)).json, other = (await create(b)).json;
    await answer(b, g.id, 'Bea', key(2), [0]);
    for (const token of [undefined, null, '', key(2), other.token, [g.token]]) for (const extra of [{ action: 'close' }, { action: 'add', q: 'x?', o: ['1', '2'] }, { action: 'off', person: 1 }, { action: 'delete' }]) assert.equal((await b.post(API, { id: g.id, token, ...extra })).status, 404, extra.action);
    let s = await see(b, g.id);
    assert.deepEqual([s.closed, s.questions.length, s.count], [false, 2, 1]);
    const add = (q, o) => a.post(API, { action: 'add', id: g.id, token: g.token, q, o });
    const both = await Promise.all([add('Third?', ['1', '2']), add('Fourth?', ['1', '2'])]);
    assert.deepEqual(both.map((r) => r.status), [200, 200]);
    assert.equal((await add('Third?', ['3', '4'])).json.code, 'twice');
    s = (await a.post(API, { action: 'close', id: g.id, token: g.token })).json;
    assert.deepEqual([s.questions.length, s.people[0].p], [4, [0]]);
    assert.equal((await a.post(API, { action: 'off', id: g.id, token: g.token, person: s.people[0].id })).json.count, 0);
    const mine = (await answer(b, other.id, 'Bea', key(2), [1])).json;
    assert.equal(mine.count, 1);
    await a.post(API, { action: 'off', id: g.id, token: g.token, person: site.db('SELECT id FROM pronostici_people WHERE game_id = ?', [other.id])[0].id });
    assert.equal((await see(b, other.id)).count, 1, 'nobody of another page');
    assert.equal((await a.post(API, { action: 'delete', id: g.id, token: g.token })).json.success, true);
    assert.equal((await b.get(`${API}?id=${g.id}`)).json.code, 'gone');
});

test('wrong input: questions, times, answers, codes, CSRF; the limits', async () => {
    const c = await person(), g = (await create(c)).json, many = (n) => Array.from({ length: n }, (_, i) => 'a' + i);
    for (const questions of [[], null, 'x', [null], [{ q: 'x?' }], [{ q: 'x?', o: ['1'] }], [{ q: '', o: ['1', '2'] }], [{ q: 'x?', o: ['1', ' '] }], [{ q: ['x'], o: ['1', '2'] }], [{ q: 'x?', o: many(21) }], [{ q: 'x?', o: ['1', 2] }]]) assert.equal((await create(c, { questions })).json.code, 'bad_question', JSON.stringify(questions));
    for (const questions of [[{ q: 'x?', o: ['1', '1'] }], [QS[0], QS[0]]]) assert.equal((await create(c, { questions })).json.code, 'twice');
    assert.equal((await create(c, { questions: many(31).map((q) => ({ q, o: ['1', '2'] })) })).json.code, 'many');
    const big = (await create(c, { questions: many(30).map((q) => ({ q, o: many(20) })) })).json;
    assert.equal((await c.post(API, { action: 'add', id: big.id, token: big.token, q: 'one more', o: ['1', '2'] })).json.code, 'many');
    for (const closes_at of [0, now() - 5, now() + 500 * 86400, '2027-01-01T10:00', String(now() + 60), now() + 60.5, [now() + 60], false]) assert.equal((await create(c, { closes_at })).json.code, 'bad_time', JSON.stringify(closes_at));
    for (const title of ['', ' ', null, ['x']]) assert.equal((await create(c, { title })).json.code, 'bad_name');
    for (const p of [null, 'x', [], [null, null], [3, 0], [0, 2], [-1, 0], ['0', 0], [0, 0, 0], { a: 0 }, [[0]], [0, '']]) assert.equal((await answer(c, g.id, 'Ale', key(1), p)).json.code, 'bad_input', JSON.stringify(p));
    for (const secret of [undefined, null, '', 'short', [key(1)], key(1) + '\n']) assert.equal((await answer(c, g.id, 'Ale', secret, [0])).json.code, 'bad_input');
    for (const name of ['', ' ', null, 7]) assert.equal((await answer(c, g.id, name, key(1), [0])).json.code, 'bad_name');
    for (const bad of ['', 'x', 'a'.repeat(22), "' OR 1=1 --"]) { assert.equal((await c.get(`${API}?id=${encodeURIComponent(bad)}`)).status, 404); assert.equal((await answer(c, bad, 'Ale', key(1), [0])).status, 404); }
    assert.equal((await c.post(API, { action: 'nope', id: g.id })).json.code, 'bad_action');
    for (const action of ['create', 'answer', 'add', 'close', 'mark', 'off', 'delete']) assert.equal((await c.post(API, { action, id: g.id, token: g.token }, { csrf: false })).status, 403, action);
    assert.equal((await see(c, g.id)).count, 0);
    for (let i = 0; i < 60; i++) site.db("INSERT INTO pronostici_people (game_id, name, name_key, picks, secret_hash) VALUES (?, ?, ?, '[0]', '')", [g.id, 'p' + i, 'p' + i]);
    assert.equal((await answer(c, g.id, 'late', key(1), [0])).json.code, 'full');
    site.db('DELETE FROM rate_limits');
    let last;
    for (let i = 0; i < 21; i++) last = await create(c);
    assert.equal(last.status, 429);
    for (let i = 0; i < 301; i++) last = await answer(c, 'x', 'x', key(1), [0]);
    assert.equal(last.status, 429);
});

test('180 days after the last change, or after the closing if that is later, it is refused at once and then cleaned', async () => {
    const c = await person(), day = 86400, make = async (changed, closes) => {
        const g = (await create(c)).json; await answer(c, g.id, 'Ale', key(1), [0]);
        site.db('UPDATE pronostici_games SET changed_at = ?, closes_at = ? WHERE id = ?', [now() - changed * day, closes === null ? null : now() - closes * day, g.id]);
        return g.id;
    };
    const old = await make(181, null), closedOld = await make(300, 181), later = await make(300, 179), young = await make(179, null);
    for (const [id, status] of [[old, 404], [closedOld, 404], [later, 200], [young, 200]]) assert.equal((await c.get(`${API}?id=${id}`)).status, status);
    execFileSync('php', [path.join(site.root, 'public/api/retention.php')]);
    const left = (t, k) => site.db(`SELECT ${k} k FROM ${t}`).map((r) => r.k);
    for (const [t, k] of [['pronostici_games', 'id'], ['pronostici_people', 'game_id']]) assert.deepEqual([old, closedOld, later, young].map((id) => left(t, k).includes(id)), [false, false, true, true], t);
});
