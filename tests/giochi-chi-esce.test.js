// tests/giochi-chi-esce.test.js: what happens to a party match when somebody leaves, dies or presses twice at a bad moment.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');

let site;
before(async () => { site = await startSite(); });
after(async () => { await site.stop(); });

class Phone {
    static async fresh() { const p = new Phone(); p.c = await new Client(site).init(); return p; }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(action, body = {}) {
        const r = await this.c.post('/api/spia.php', { action, ...body }, { headers: this.h() });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

/** One phone for each of the n players; the first is the host. The match is started. */
async function match(game, n, settings = {}, prepare = null) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const phones = [await Phone.fresh()];
    const code = (await phones[0].post('create', { game, settings, players: ['P1'] })).json.code;
    for (let i = 2; i <= n; i++) {
        const p = await Phone.fresh();
        await p.post('join', { code });
        await p.post('player_add', { name: 'P' + i });
        phones.push(p);
    }
    const id = (await phones[0].state()).players.map((p) => p.id);
    const room = site.db('SELECT id FROM spia_rooms WHERE code = ?', [code])[0].id;
    const m = {
        phones, id, host: phones[0], of: (pid) => phones[id.indexOf(pid)],
        game: () => JSON.parse(site.db(`SELECT state FROM ${game}_games WHERE room_id = ?`, [room])[0].state),
        set: (g) => site.db(`UPDATE ${game}_games SET state = ? WHERE room_id = ?`, [JSON.stringify(g), room]),
        score: (pid) => Number(site.db('SELECT score FROM spia_players WHERE id = ?', [pid])[0].score),
        spy: () => site.db('SELECT player_id FROM spia_assign WHERE is_spy = 1 AND round_id = (SELECT round_id FROM spia_rooms WHERE id = ?)', [room])[0].player_id,
    };
    if (prepare) await prepare(m);
    assert.equal((await m.host.post('start')).status, 200);
    return m;
}
const kill = async (m, pid, lives) => { for (let i = 0; i < lives; i++) assert.equal((await m.host.post('life', { player_id: pid, delta: -1 })).status, 200); };

test('Cucù: a dealer or a player on the move who runs out of lives never blocks the hand', async () => {
    const m = await match('cucu', 3, { lives: 2 });
    let g = m.game(); g.dealer = m.id[0]; m.set(g);
    await kill(m, m.id[0], 2);
    assert.notEqual(m.game().dealer, m.id[0], 'the dealer is somebody alive');

    const q = await match('cucu', 3, { lives: 2 });
    g = q.game(); g.dealer = q.id[0]; q.set(g);
    await q.host.post('recite', { ok: true }); await q.host.post('knock'); await q.host.post('knock');
    const turn = q.game().turn;
    assert.ok(turn);
    await kill(q, turn, 2);
    g = q.game();
    assert.ok(!g.cards[turn], 'no card for who is out');
    assert.ok(g.phase !== 'swap' || g.lives[g.turn] > 0, 'the move is of somebody alive');
});

test('Cucù: a player who comes back in the middle of the hand has a card', async () => {
    const m = await match('cucu', 3, { lives: 2 });
    let g = m.game(); g.dealer = m.id[0]; g.lives[m.id[2]] = 0; delete g.cards[m.id[2]]; m.set(g);
    await m.host.post('recite', { ok: true }); await m.host.post('knock'); await m.host.post('knock');
    assert.equal((await m.host.post('talk', { player_id: m.id[1], dead_id: m.id[2] })).status, 200);
    g = m.game();
    assert.ok(g.lives[m.id[2]] > 0);
    assert.ok(g.cards[m.id[2]], 'dealt a card');
});

test('Who is the Spy: the timer starts when the last player who had not looked leaves', async () => {
    const m = await match('spia', 5, { timer: true, timer_min: 5, spies: 1 });
    const last = m.id.find((p, i) => i > 0 && p !== m.spy());
    for (const p of m.id) if (p !== last) await m.of(p).post('seen', { player_id: p });
    assert.equal((await m.host.state()).round.timer_ends, null);
    await m.of(last).post('leave');
    const r = (await m.host.state()).round;
    assert.equal(r.status, 'play');
    assert.ok(r.timer_ends > Date.now() / 1000);
});

test('Who is the Spy: the votes for a player who left do not decide', async () => {
    const m = await match('spia', 5, { spies: 1, vote: true });
    const spy = m.spy(), inn = m.id.filter((p) => p !== spy);
    const vote = (p, target) => m.of(p).post('vote', { player_id: p, target });
    await m.of(inn[1]).post('vote_call');
    await vote(inn[1], inn[0]); await vote(spy, inn[0]); await vote(inn[2], spy);
    await m.of(inn[0]).post('leave');
    await vote(inn[3], inn[1]);
    const r = (await m.of(spy).state()).round;
    assert.ok(!r.result || r.result.out !== inn[0], 'nobody votes out who is gone');
    assert.equal(r.status, 'play');
});

test('Shared story: the vote closes when the only one missing leaves', async () => {
    const m = await match('storia', 4, { rounds: 1, timer: 0 });
    for (let i = 0; i < 20 && m.game().phase === 'write'; i++) {
        const w = (await m.host.state()).storia.writer;
        await m.of(w).post('write', { player_id: w, text: 'frase numero ' + i });
    }
    const g = m.game(); g.phase = 'vote'; g.shown = g.story.length; g.next_at = null; m.set(g);
    const line = (p) => g.story.findIndex((l) => l.p === p);
    await m.of(m.id[0]).post('vote', { player_id: m.id[0], line: line(m.id[1]) });
    await m.of(m.id[1]).post('vote', { player_id: m.id[1], line: line(m.id[0]) });
    await m.of(m.id[2]).post('vote', { player_id: m.id[2], line: line(m.id[0]) });
    assert.equal(m.game().phase, 'vote');
    await m.phones[3].post('leave');
    assert.equal((await m.host.state()).storia.status, 'ended');
});

test('Undercover: a guess cut in the middle of an accented letter does not erase the match', async () => {
    const m = await match('undercover', 5);
    const g = m.game(), until = Date.now() / 1000 + 60;
    g.phase = 'guess'; g.guess = { p: m.id[1], ok: null, text: null, until, ends: until, deadline: until }; m.set(g);
    assert.equal((await m.phones[1].post('guess', { player_id: m.id[1], text: 'x'.repeat(39) + 'è un caffè' })).status, 200);
    assert.ok((await m.host.state()).undercover, 'the match is still there');
});

test('the winner is somebody who is still there, and the point goes to them', async () => {
    for (const game of ['bandiere', 'inventato', 'catena']) {
        const m = await match(game, 3, { scores: true, rounds: 5 });
        const g = m.game(); g.points = { [m.id[0]]: 100, [m.id[1]]: 500, [m.id[2]]: 50 }; m.set(g);
        await m.phones[1].post('leave');
        assert.equal((await m.host.post('end')).status, 200);
        assert.deepEqual(m.game().result.winners, [m.id[0]], game);
        assert.equal(m.score(m.id[1]), 0, game);
    }
});

test('Cucù: winning because the others left gives the point', async () => {
    const m = await match('cucu', 2, { scores: true, lives: 1 });
    await m.phones[1].post('leave');
    await m.host.state();
    assert.equal(m.game().result.winner, m.id[0]);
    assert.equal(m.score(m.id[0]), 1);
});

test('"next" pressed twice moves on only once', async () => {
    const m = await match('undercover', 4);
    const phase = m.game().phase;
    const r = await Promise.all([m.host.post('next', { phase }), m.host.post('next', { phase })]);
    assert.deepEqual(r.map((x) => x.status), [200, 200]);
    assert.equal(m.game().phase, 'clue');
    assert.equal(m.game().turn, 0, 'the first one to speak is not skipped');
});

test('Ten: who voted for the sentence of a player who leaves votes again', async () => {
    const m = await match('dieci', 5, { turns: 1, time: 60 });
    for (const p of m.id) await m.of(p).post('write', { player_id: p, text: 'risposta di prova ' + p });
    const g = m.game();
    assert.equal(g.phase, 'vote');
    const author = g.show.find((p) => p !== g.q.target), voter = m.id.find((p) => p !== author && p !== g.q.target);
    assert.equal((await m.of(voter).post('vote', { player_id: voter, idx: g.show.indexOf(author) })).status, 200);
    await m.of(author).post('leave');
    const other = m.game().show.findIndex((p) => p !== author && p !== voter);
    assert.equal((await m.of(voter).post('vote', { player_id: voter, idx: other })).status, 200);
});

test("Name, thing, city: the article l' is not part of the word", () => {
    const out = execFileSync('php', ['-r', 'foreach (["helpers", "database", "textlib", "spia_lib", "nomi_lib"] as $f) { $p = $argv[1] . "/public/api/$f.php"; if (is_file($p)) require_once $p; } foreach (["l\'ape", "L’ape", "lo zaino", "limone"] as $w) echo nomiCore(nomiNorm($w)), "\n";', site.root], { encoding: 'utf8' });
    assert.deepEqual(out.trim().split('\n'), ['ape', 'ape', 'zaino', 'limone']);
});
