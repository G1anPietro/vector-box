// tests/partite.test.js — matches by turns between accounts (api/partite.php): the challenge by name and by link, turns, resigning, the week without a move,
// who gets which notification, blocks, and that nobody else can see or touch a match; then what the Android app gets (api/app_notifiche.php)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');

let site, a, b, c;
const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);
const post = (who, body, opts) => who.post('/api/partite.php', body, opts);
const get = (who, q) => who.get('/api/partite.php?' + q);
const idOf = (name) => site.db('SELECT id FROM accounts WHERE username = ?', [name])[0].id;
const bells = (name) => site.db("SELECT title, body, url, read_at FROM notifications WHERE kind = 'partita' AND user_id = ? ORDER BY id", [idOf(name)]);
const wait = async (fn) => { for (let i = 0; i < 40; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail('it never happened'); };   // notifications go out after the answer
const worker = () => execFileSync('php', [path.join(site.root, 'bin/appunti-ai.php'), '--bells-only'], { encoding: 'utf8' });

test.before(async () => {
    site = await startSite({ DEMO_CLASS: 'false', GEOIP_AUTO: 'false' });
    [a, b, c] = await Promise.all(['pt_anna', 'pt_bruno', 'pt_carla'].map(async (n) => { const x = new Client(site); await x.register(n); return x; }));
    site.db("UPDATE accounts SET lang = 'it'");
});
test.after(() => site.stop());
test.beforeEach(() => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ } site.db('DELETE FROM turn_matches'); site.db('DELETE FROM notifications'); });

/** A match that has started: b accepted, so b moves first. */
async function started(kind = 'tris') {
    const id = (await post(a, { action: 'new', kind, to: 'PT_Bruno' })).json.match.id;
    const r = await post(b, { action: 'accept', id });
    assert.equal(r.status, 200);
    return { id, view: r.json.match };
}

test('a challenge by name: accept, play to the end, each one is told when it is their turn', async () => {
    const { id, view } = await started();
    assert.equal(view.my_turn, true);
    assert.equal(view.opponent, 'pt_anna');
    assert.deepEqual(view.game.names, ['pt_bruno', 'pt_anna']);
    assert.deepEqual(view.game.me, [0]);
    await wait(() => bells('pt_bruno').some((n) => n.title === 'pt_anna ti sfida' && /^\/pages\/partite\.php#sfida-\d+$/.test(n.url)));
    assert.equal((await a.get('/api/dm.php?action=unread')).json.turns, 0);
    assert.equal((await b.get('/api/dm.php?action=unread')).json.turns, 1);

    assert.equal((await post(a, { action: 'move', id, move: 0 })).json.code, 'not_your_turn');
    assert.equal((await post(b, { action: 'move', id, move: 0 })).json.match.my_turn, false);
    await wait(() => bells('pt_anna').some((n) => n.title === 'Tocca a te' && n.body === 'Tris con pt_bruno'));
    assert.equal((await post(a, { action: 'move', id, move: 0 })).json.code, 'bad_move');
    for (const [who, move] of [[a, 3], [b, 1], [a, 4]]) assert.equal((await post(who, { action: 'move', id, move })).status, 200);
    const end = (await post(b, { action: 'move', id, move: 2 })).json.match;
    assert.equal(end.status, 'ended');
    assert.equal(end.won, true);
    assert.deepEqual(end.game.result, { reason: 'line', winner: 0 });
    await wait(() => bells('pt_anna').some((n) => n.title === 'Hai perso'));
    assert.equal(bells('pt_anna').filter((n) => !n.read_at).length, 1, 'the last notification of a match takes the place of the one before');
    assert.equal((await get(a, 'action=list')).json.matches[0].won, false);
    assert.equal((await post(a, { action: 'move', id, move: 8 })).json.code, 'gone');
});

test('the page asks only for news, and opening the board reads the notification', async () => {
    const { id } = await started('forza4');
    await post(b, { action: 'move', id, move: 3 });
    await wait(() => bells('pt_anna').length === 1);
    const full = (await get(a, `action=match&id=${id}`)).json.match;
    assert.equal(full.game.board[35 + 3], '0');
    assert.ok(bells('pt_anna')[0].read_at);
    assert.equal((await get(a, `action=match&id=${id}&v=${full.version}`)).json.same, true);
    await post(a, { action: 'move', id, move: 3 });
    assert.equal((await get(a, `action=match&id=${id}&v=${full.version}`)).json.match.version, full.version + 1);
    await post(b, { action: 'resign', id });
    await wait(() => bells('pt_anna').some((n) => n.title === 'Hai vinto'));
    assert.equal(bells('pt_anna').length, 1, 'one line a match in the list, also after reading');
});

test('Memory never sends the cards that are face down', async () => {
    const { id } = await started('memory');
    const r = (await post(b, { action: 'move', id, move: 5 })).json.match;
    assert.equal(r.my_turn, true);
    assert.equal(r.game.cards.filter(Boolean).length, 1);
    assert.equal(JSON.stringify((await get(a, `action=match&id=${id}`)).json).includes('"owner"'), true);
    assert.equal((await get(a, `action=match&id=${id}`)).json.match.game.cards.filter(Boolean).length, 1);
});

test('draughts: a legal move goes through and an illegal one does not', async () => {
    const { id, view } = await started('dama');
    const Dama = require('../public/js/dama-regole.js');
    const move = Dama.legal(view.game.board, 'w')[0].path;
    assert.equal((await post(b, { action: 'move', id, move: [0, 1] })).json.code, 'bad_move');
    assert.equal((await post(b, { action: 'move', id, move })).status, 200);
});

test('an open link: whoever opens it can play, one time only', async () => {
    const made = (await post(a, { action: 'new', kind: 'tris', to: null })).json.match;
    assert.match(made.code, /^[0-9a-f]{16}$/);
    assert.equal((await post(a, { action: 'new', kind: 'tris' })).json.match.id, made.id, 'the same link again, not a second one');
    assert.deepEqual((await get(b, 'action=invite&code=' + made.code)).json, { success: true, kind: 'tris', clock: '', from: 'pt_anna', mine: false });
    assert.equal((await post(a, { action: 'accept', code: made.code })).json.code, 'gone');
    assert.equal((await post(b, { action: 'accept', code: made.code })).json.match.opponent, 'pt_anna');
    assert.equal((await post(c, { action: 'accept', code: made.code })).json.code, 'gone');
    assert.equal((await get(c, 'action=invite&code=' + made.code)).status, 404);
});

test('two who challenge each other to the same game are already playing; a second equal challenge is refused', async () => {
    await post(a, { action: 'new', kind: 'dama', to: 'pt_bruno' });
    assert.equal((await post(a, { action: 'new', kind: 'dama', to: 'pt_bruno' })).json.code, 'already');
    const r = (await post(b, { action: 'new', kind: 'dama', to: 'pt_anna' })).json.match;
    assert.equal(r.status, 'play');
    assert.equal(site.db('SELECT COUNT(*) AS n FROM turn_matches')[0].n, 1);
});

test('refusals: unknown name, myself, unknown game, blocked, too many, without token, without login', async () => {
    assert.equal((await post(a, { action: 'new', kind: 'tris', to: 'nobody_here' })).json.code, 'no_user');
    assert.equal((await post(a, { action: 'new', kind: 'tris', to: 'pt_anna' })).json.code, 'yourself');
    assert.equal((await post(a, { action: 'new', kind: 'chess', to: 'pt_bruno' })).json.code, 'bad_kind');
    assert.equal((await post(a, { action: 'new', kind: 'tris', to: 'pt_bruno' }, { csrf: false })).status, 403);
    const guest = new Client(site); await guest.init();
    assert.equal((await get(guest, 'action=list')).status, 401);
    const id = (await post(a, { action: 'new', kind: 'tris', to: 'pt_bruno' })).json.match.id;
    site.db('INSERT INTO dm_blocks (blocker_id, blocked_id) VALUES (?, ?)', [idOf('pt_bruno'), idOf('pt_anna')]);
    assert.equal((await post(a, { action: 'new', kind: 'dama', to: 'pt_bruno' })).json.code, 'refused');
    assert.equal((await post(b, { action: 'accept', id })).json.code, 'gone');
    site.db('DELETE FROM dm_blocks');
    for (let i = 0; i < 19; i++) site.db("INSERT INTO turn_matches (kind, a_id, b_id, created_at, moved_at) VALUES ('tris', ?, ?, 1, 1)", [idOf('pt_anna'), idOf('pt_carla')]);
    assert.equal((await post(a, { action: 'new', kind: 'memory', to: 'pt_bruno' })).json.code, 'too_many');
});

test('a third person cannot see, move, resign or drop somebody else\'s match', async () => {
    const { id } = await started();
    assert.equal((await get(c, 'action=match&id=' + id)).status, 404);
    for (const action of ['move', 'resign', 'drop', 'accept']) assert.equal((await post(c, { action, id, move: 0 })).status, 404, action);
    assert.equal((await get(c, 'action=list')).json.matches.length, 0);
});

test('a challenge can be refused or taken back; whoever resigns loses', async () => {
    let id = (await post(a, { action: 'new', kind: 'tris', to: 'pt_bruno' })).json.match.id;
    assert.equal((await post(b, { action: 'drop', id })).status, 200);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM turn_matches')[0].n, 0);
    ({ id } = await started());
    assert.equal((await post(a, { action: 'drop', id })).json.code, 'gone', 'a match that has started is not taken back');
    const r = (await post(a, { action: 'resign', id })).json.match;
    assert.deepEqual([r.status, r.won, r.game.result.reason], ['ended', false, 'resign']);
    await wait(() => bells('pt_bruno').some((n) => n.title === 'Hai vinto'));
});

test('a week without a move: one warning a day before, then the other one wins', async () => {
    const { id } = await started();
    site.db('UPDATE turn_matches SET moved_at = ?', [now() - 6 * DAY - 60]);
    worker(); worker();
    assert.equal(bells('pt_bruno').filter((n) => n.title === 'Ti resta un giorno per muovere').length, 1);
    assert.equal(bells('pt_anna').length, 0);
    site.db('UPDATE turn_matches SET moved_at = ?', [now() - 7 * DAY - 60]);
    worker();
    const r = (await get(a, 'action=match&id=' + id)).json.match;
    assert.deepEqual([r.status, r.won, r.game.result.reason], ['ended', true, 'time']);
    assert.ok(bells('pt_bruno').some((n) => n.title === 'Tempo scaduto: hai perso'));
    assert.ok(bells('pt_anna').some((n) => n.title === 'Hai vinto: tempo scaduto'));
});

test('retention: ended matches go after 30 days, unanswered challenges after 14', async () => {
    const add = (status, days) => site.db('INSERT INTO turn_matches (kind, a_id, b_id, status, created_at, moved_at) VALUES (?, ?, ?, ?, ?, ?)', ['tris', idOf('pt_anna'), idOf('pt_bruno'), status, now() - days * DAY, now() - days * DAY]);
    add('ended', 31); add('ended', 29); add('wait', 15); add('wait', 13); add('play', 40);
    for (const { id } of site.db('SELECT id FROM turn_matches')) for (const url of ['/pages/partita.php?id=', '/pages/partite.php#sfida-']) site.db("INSERT INTO notifications (user_id, kind, title, url, created_at) VALUES (?, 'partita', 'x', ?, ?)", [idOf('pt_anna'), url + id, now()]);
    execFileSync('php', [path.join(site.root, 'public/api/retention.php')]);
    assert.deepEqual(site.db('SELECT status FROM turn_matches ORDER BY id').map((r) => r.status), ['ended', 'wait', 'play']);
    const urls = site.db("SELECT url FROM notifications WHERE kind = 'partita'").map((n) => Number(/\d+$/.exec(n.url)[0])), left = site.db('SELECT id FROM turn_matches').map((r) => r.id);
    assert.deepEqual(urls, left.flatMap((id) => [id, id]), 'the notifications of a match go with it');
});

/* ---------- the notifications of the Android app ---------- */

const app = (token, q = '', method = 'GET') => fetch(`${site.base}/api/app_notifiche.php${q}`, { method, headers: token ? { Authorization: 'Bearer ' + token } : {} });
const tokenOf = async (who) => (await who.post('/api/notifiche.php', { action: 'app_on' })).json.token;

test('the app gets what is new since last time: matches, notices, and private messages without their text', async () => {
    const token = await tokenOf(a);
    assert.match(token, /^[0-9a-f]{64}$/);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM app_devices WHERE token_hash = ?', [token])[0].n, 0, 'only the hash is stored');
    let r = await (await app(token)).json();
    assert.deepEqual(r.items, []);
    const from = `?n=${r.n}&m=${r.m}`;
    const { id } = await started();
    await post(b, { action: 'move', id, move: 4 });
    await wait(() => bells('pt_anna').some((n) => n.title === 'Tocca a te'));
    await b.post('/api/dm.php', { action: 'send', to: idOf('pt_anna'), body: 'un segreto' });
    await b.post('/api/dm.php', { action: 'send', to: idOf('pt_anna'), body: 'un altro' });
    r = await (await app(token, from)).json();
    assert.deepEqual(r.items.map((i) => [i.channel, i.title, i.body, i.url]), [['partite', 'Tocca a te', 'Tris con pt_bruno', `/pages/partita.php?id=${id}`], ['messaggi', 'pt_bruno', '2 messaggi privati', '/pages/chat.php#dm']]);
    assert.doesNotMatch(JSON.stringify(r), /segreto/);
    assert.deepEqual((await (await app(token, `?n=${r.n}&m=${r.m}`)).json()).items, []);
    await a.get(`/api/partite.php?action=match&id=${id}`);
    assert.deepEqual((await (await app(token, from)).json()).items.map((i) => i.channel), ['messaggi'], 'what was read on the site does not ring');
});

test('the token: refused when wrong, dies with a log out of the app, with "sign out everywhere" and with a new password', async () => {
    assert.equal((await app(null)).status, 401);
    assert.equal((await app('0'.repeat(64))).status, 401);
    const guest = new Client(site); await guest.init();
    assert.equal((await guest.post('/api/notifiche.php', { action: 'app_on' })).status, 401);
    assert.equal((await a.post('/api/notifiche.php', { action: 'app_on' }, { csrf: false })).status, 403);
    let t = await tokenOf(c);
    assert.equal((await app(t, '?off=1', 'POST')).status, 200);
    assert.equal((await app(t)).status, 401);
    t = await tokenOf(c);
    await c.post('/api/sessions.php', { action: 'revoke_others' });
    assert.equal((await app(t)).status, 401);
    for (let i = 0; i < 12; i++) t = await tokenOf(c);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM app_devices WHERE user_id = ?', [idOf('pt_carla')])[0].n, 10);
    assert.equal((await app(t)).status, 200);
});

test('the pages open without PHP errors, a guest sees only the invitation, and only the app is offered its notifications', async () => {
    const guest = new Client(site);
    const app = { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) TalveraApp/0.1.3' } };
    const id = await started();
    for (const p of ['partite.php', `partita.php?id=${id}`, 'account.php', 'appunti-flashcard.php']) {
        assert.equal((await guest.request('GET', '/pages/' + p)).status, p === 'partite.php' ? 200 : 302, p);
        const r = await a.request('GET', '/pages/' + p);
        assert.equal(r.status, 200, p);
        assert.doesNotMatch(r.text, /(Warning|Notice|Fatal error|Deprecated)<\/b>:/, p);
    }
    assert.doesNotMatch((await a.request('GET', '/pages/partite.php')).text, /data-avvisi="ask"/);
    assert.match((await a.request('GET', '/pages/partite.php', app)).text, /data-avvisi="ask"/);
    assert.match((await a.request('GET', '/pages/account.php')).text, /data-avvisi="full"/);
});

test('two challenges are two notifications: the second does not take the place of the first', async () => {
    await post(a, { action: 'new', kind: 'tris', to: 'pt_carla' });
    const { id } = (await post(b, { action: 'new', kind: 'dama', to: 'pt_carla' })).json.match;
    await wait(() => bells('pt_carla').length === 2);
    assert.deepEqual(bells('pt_carla').map((n) => n.title), ['pt_anna ti sfida', 'pt_bruno ti sfida']);
    await get(c, `action=match&id=${id}`);
    assert.deepEqual(bells('pt_carla').map((n) => !!n.read_at), [false, true], 'opening the match reads its challenge');
});
