// tests/catena-multi.test.js — Wikisprint with friends (game "catena" on the rooms of api/spia.php): migration V77, settings,
// 2–8 players, the same challenge for everybody (from the same generated list as the page), live progress, the finish checked
// against the target and the clock, the first valid finish wins, one sabotage each per round seen only by its target,
// rounds and the end, membership, CSRF and the rate limit
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { startSite, Client } = require('./helpers');
const SFIDE = require(path.join(__dirname, '..', 'public', 'js', 'catena-sfide.js'));

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body, opt = {}) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h(), ...opt });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

async function room(n = 2, settings = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'catena', players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const s = await a.state();
    const id = s.players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM catena_games WHERE ${where}`, [code])[0].state);
    const setGame = (g) => site.db(`UPDATE catena_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]);
    /** moves the clock of the round back, as if `s` seconds had passed (and the last page of everybody too) */
    const age = (s) => { const g = game(); g.started -= s; g.deadline -= s; for (const p of Object.values(g.prog)) p.last -= s; setGame(g); };
    return { a, phones, code, id, game, setGame, age };
}
const move = (r, k, title) => r.phones[k].post({ action: 'move', player_id: r.id[k], title });

test('migration V77 created catena_games; settings are cleaned; two players are needed; only the host starts', async () => {
    await fetch(`${site.base}/api/rooms.php`);
    assert.ok(site.db('PRAGMA user_version')[0].user_version >= 77);
    const a = await Phone.fresh();
    await a.post({ action: 'create', game: 'catena', players: ['Solo'], settings: { rounds: 99, time: 7, sabotage: 'yes', rainbow: 9, len: 7 } });
    const s = await a.state();
    assert.equal(s.game, 'catena');
    assert.deepEqual(s.settings, { rounds: 5, time: 120, sabotage: true, rainbow: 3, len: 0 });
    assert.equal((await a.post({ action: 'start' })).status, 409, 'one player is not enough');
    assert.equal((await a.post({ action: 'settings', settings: { rounds: 3, time: 60, sabotage: false, rainbow: 0, len: 3 } })).status, 200);
    assert.deepEqual((await a.state()).settings, { rounds: 3, time: 60, sabotage: false, rainbow: 0, len: 3 });

    const r = await room(2);
    assert.equal((await r.phones[1].post({ action: 'start' })).status, 403);
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    const v = (await r.phones[1].state()).catena;
    assert.equal(v.status, 'play'); assert.equal(v.phase, 'race'); assert.equal(v.total, 5);
    const c = SFIDE[v.challenge.ci];
    assert.equal(v.challenge.start, c[0][0], 'the server uses the same list as the page');
    assert.equal(v.challenge.target, c[c.length - 1][0]);
    assert.equal(v.challenge.best, c.length - 1);
    assert.equal(new Set(r.game().seq).size, 5, 'no challenge twice in a match');
    assert.deepEqual(v.me, [r.id[1]]);
});

test('at most 8 players', async () => {
    const r = await room(8);
    const p = await Phone.fresh();
    await p.post({ action: 'join', code: r.code });
    const x = await p.post({ action: 'player_add', name: 'P9' });
    assert.equal(x.status, 409); assert.equal(x.json.error, 'room_full');
});

test('moves are counted by the server and shown to the others; a finish too fast or of another target does not win', async () => {
    const r = await room(2);
    await r.a.post({ action: 'start' });
    const c = r.game(), target = SFIDE[c.seq[0]].at(-1)[0];
    assert.equal((await move(r, 0, 'Germania')).status, 200);
    let v = (await r.phones[1].state()).catena;
    assert.deepEqual([v.prog[r.id[0]].at, v.prog[r.id[0]].clicks], ['Germania', 1], 'live progress of the others');
    assert.equal((await move(r, 0, 'Francia')).json.error, 'too_fast', 'two pages in less than 0.4 s');
    r.age(1);
    const quick = await move(r, 0, target);
    assert.equal(quick.json.error, 'too_fast', 'a finish one second after the start is not human');
    assert.equal(r.game().winner, null);
    r.age(20);
    const other = SFIDE.find((x) => x.at(-1)[0] !== target).at(-1)[0];
    assert.equal((await move(r, 1, other)).status, 200);
    assert.equal(r.game().winner, null, 'the target of another challenge is just a page');
    assert.equal((await move(r, 1, '<script>')).json.error, 'bad_title');
    r.age(1);
    const fin = await move(r, 0, target);
    assert.equal(fin.status, 200);
    const g = r.game();
    assert.equal(g.winner, r.id[0]); assert.equal(g.phase, 'reveal');
    assert.equal(g.prog[r.id[0]].clicks, 2, 'the server counted the clicks');
    assert.ok(g.points[r.id[0]] >= 1000, 'points like the solo game');
    assert.equal((await move(r, 1, target)).json.error, 'not_now', 'the round is over: nobody else wins it');
});

test('sabotage: once per round, never yourself, only the target sees it; switched off by the host', async () => {
    const r = await room(3);
    await r.a.post({ action: 'start' });
    const sab = (k, to, kind = 'babel') => r.phones[k].post({ action: 'sabotage', player_id: r.id[k], target: to, kind });
    assert.equal((await sab(0, r.id[0])).json.error, 'bad_target');
    assert.equal((await sab(0, r.id[1], 'nuke')).json.error, 'bad_target');
    assert.equal((await sab(0, r.id[1], 'censor')).status, 200);
    assert.equal((await sab(0, r.id[2])).json.error, 'sabotage_used');
    const on1 = (await r.phones[1].state()).catena.sab_on_me;
    assert.equal(on1.length, 1); assert.equal(on1[0].kind, 'censor'); assert.ok(on1[0].left > 5);
    assert.equal((await r.phones[2].state()).catena.sab_on_me.length, 0);
    assert.equal((await r.a.state()).catena.sab_on_me.length, 0);
    assert.deepEqual((await r.a.state()).catena.sab_used, [r.id[0]]);
    // somebody else's player
    assert.equal((await r.phones[1].post({ action: 'sabotage', player_id: r.id[0], target: r.id[2], kind: 'babel' })).status, 403);

    const q = await room(2, { sabotage: false });
    await q.a.post({ action: 'start' });
    assert.equal((await q.a.post({ action: 'sabotage', player_id: q.id[0], target: q.id[1], kind: 'babel' })).json.error, 'no_sabotage');
});

test('the length of the path chosen for the room', async () => {
    const r = await room(2, { rounds: 10, len: 4 });
    await r.a.post({ action: 'start' });
    const bank = require('../public/js/catena-sfide.js'), seq = r.game().seq;
    assert.equal(seq.length, 10);
    assert.ok(seq.every((i) => bank[i].length > 4), 'four clicks or more');
});

test('time up, next round, end of the match; a player who leaves is out', async () => {
    const r = await room(2, { rounds: 3 });
    await r.a.post({ action: 'start' });
    r.age(200);
    let v = (await r.a.state()).catena;
    assert.equal(v.phase, 'reveal'); assert.equal(v.winner, null);
    const g = r.game(); g.next_at -= 20; r.setGame(g);
    v = (await r.a.state()).catena;
    assert.equal(v.round, 2); assert.equal(v.phase, 'race');
    assert.equal(v.prog[r.id[0]].clicks, 0, 'everybody starts again from the start article');
    r.age(30);
    await move(r, 1, 'Pagina');
    r.age(5);
    await move(r, 1, SFIDE[r.game().seq[1]].at(-1)[0]);
    assert.equal(r.game().winner, r.id[1]);
    assert.equal((await r.phones[1].post({ action: 'next' })).status, 403, 'only the host skips the pause');
    assert.equal((await r.a.post({ action: 'next' })).status, 200);
    assert.equal(r.game().round, 3);
    await r.phones[1].post({ action: 'leave' });
    assert.ok(r.game().gone.includes(r.id[1]));
    assert.equal((await r.a.post({ action: 'end' })).status, 200);
    v = (await r.a.state()).catena;
    assert.equal(v.status, 'ended');
    assert.deepEqual(v.result.winners, [], 'who left does not win, even with the most points');
});

test('only room members act; CSRF is required; too many pages are rate-limited', async () => {
    const r = await room(2);
    await r.a.post({ action: 'start' });
    const stranger = await Phone.fresh();
    assert.equal((await stranger.post({ action: 'move', player_id: r.id[0], title: 'Roma' })).status, 401, 'no device: not in the room');
    const other = await room(2);
    assert.equal((await other.a.post({ action: 'move', player_id: r.id[0], title: 'Roma' })).status, 409, 'another room: no race there');
    await other.a.post({ action: 'start' });
    assert.equal((await other.a.post({ action: 'move', player_id: r.id[0], title: 'Roma' })).status, 403, 'a player of another room');
    assert.equal((await r.a.post({ action: 'move', player_id: r.id[0], title: 'Roma' }, { csrf: false })).status, 403);
    let limited = false;
    for (let i = 0; i < 130 && !limited; i++) limited = (await move(r, 1, 'Roma')).status === 429;
    assert.ok(limited, 'the catena_move bucket stops a script');
});
