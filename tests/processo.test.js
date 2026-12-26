// tests/processo.test.js — "The trial" rooms: the bank of charges, evidence and sentences, who does which role, the order of the speeches and their
// clock, the secret evidence and votes, the verdict and the points, the sentence, who arrives and who leaves, one shared phone, the end, the LIVE view, the texts
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client, makeAdmin } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'processo-q.json'), 'utf8'));

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h() });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

/** n players, one per phone; the first phone is the host's. The three on the bench are found with who(). */
async function room(n = 4, settings = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'processo', players: ['P1'], settings })).json.code;
    const phones = [a];
    const join = async (name) => { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name }); phones.push(p); return p; };
    for (let i = 2; i <= n; i++) await join('P' + i);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM processo_games WHERE ${where}`, [code])[0].state);
    const save = (g) => site.db(`UPDATE processo_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]);
    const ids = async () => (await a.state()).players.map((p) => p.id);
    const list = await ids();
    const r = { a, phones, code, game, save, join, ids: list, view: async (p = a) => (await p.state()).processo };
    r.of = async (pid) => phones[(await ids()).indexOf(pid)];
    r.do = async (pid, body) => (await r.of(pid)).post({ player_id: pid, ...body });
    r.start = async () => assert.equal((await a.post({ action: 'start' })).status, 200);
    /** From the charge to the vote, everybody ends their own speech. */
    r.toVote = async () => { const g = game(); await r.do(g.prosecutor, { action: 'next', step: 0 }); for (const [i, k] of ['prosecutor', 'lawyer', 'defendant'].entries()) assert.equal((await r.do(g[k], { action: 'next', step: i })).status, 200); assert.equal(game().phase, 'vote'); };
    return r;
}
const bench = (g) => [g.prosecutor, g.lawyer, g.defendant];

test('the bank: enough cards, five languages, none twice, and nothing to drink or to take off', () => {
    for (const [k, n] of [['charges', 70], ['evidence', 90], ['sentences', 50]]) {
        assert.ok(BANK[k].length >= n, k);
        for (const row of BANK[k]) { assert.equal(row.length, 5); assert.ok(row.every((x) => typeof x === 'string' && x.trim().length > 3 && x.length <= 140 && !x.endsWith('.')), row[1]); }
        for (let l = 0; l < 5; l++) assert.equal(new Set(BANK[k].map((r) => r[l].toLowerCase())).size, BANK[k].length, `${k} ${l}`);
    }
    for (const row of BANK.sentences) assert.doesNotMatch(row[1], /\b(drink|beer|shot|naked|strip|undress|kiss|slap)\b/i);
});

test('a whole trial: only the right phone moves it on, the evidence is of two people, the votes are secret, then the points', async () => {
    const r = await room(4);
    await r.start();
    const g = r.game(), [pros, law, def] = bench(g), juror = g.jury[0];
    assert.equal(g.jury.length, 1);
    assert.equal(new Set([...bench(g), juror]).size, 4);
    for (const pid of g.order) {
        const v = await r.view(await r.of(pid));
        assert.equal(v.phase, 'charge');
        assert.equal(v.me[0].evidence.length, [pros, law].includes(pid) ? 2 : 0);
        assert.equal(v.me[0].evidence.every((c) => c.length === 5), true);
        const seen = JSON.stringify(v);
        for (const [o, cards] of Object.entries(g.evidence)) if (+o !== pid) for (const c of cards) assert.ok(!seen.includes(BANK.evidence[c][1]), 'the evidence of another player');
    }
    const host = await r.view(); void host;
    const plain = g.order.find((p) => p !== pros && p !== r.ids[0]);
    assert.equal((await r.do(plain, { action: 'next', step: 0 })).status, 403, 'not the prosecutor, not the host');
    assert.equal((await r.do(juror, { action: 'vote', guilty: true, best: law })).status, 409, 'not yet');
    await r.do(pros, { action: 'next', step: 0 });
    let v = await r.view();
    assert.deepEqual([v.phase, v.step, v.speaker, v.rules.time], ['speech', 0, pros, 45]);
    assert.ok(v.left > 40 && v.left <= 45);
    assert.equal((await r.do(pros, { action: 'next', step: 0 })).status, 200);
    v = await r.view();
    assert.deepEqual([v.step, v.speaker], [1, law]);
    if (pros !== r.ids[0]) assert.equal((await r.do(pros, { action: 'next', step: 1 })).status, 403, 'the prosecutor does not end the speech of the lawyer');
    await r.do(law, { action: 'next', step: 1 });
    await r.a.post({ action: 'next', step: 1 });   // a second press of the host, late: the defendant keeps the word
    assert.equal((await r.view()).speaker, def);
    await r.do(def, { action: 'next', step: 2 });
    assert.equal((await r.view()).phase, 'vote');
    assert.deepEqual((await r.view(await r.of(pros))).me[0].evidence, [], 'the evidence is put away');
    assert.equal((await r.do(law, { action: 'vote', guilty: false, best: law })).json.error, 'not_jury');
    assert.equal((await (await r.of(law)).post({ action: 'vote', player_id: juror, guilty: false, best: law })).status, 403, 'not for somebody else');
    for (const bad of [{ guilty: 'yes', best: law }, { guilty: true, best: juror }, { guilty: true }]) assert.equal((await r.do(juror, { action: 'vote', ...bad })).json.error, 'bad_target');
    assert.equal((await r.do(juror, { action: 'vote', guilty: true, best: law })).status, 200);
    v = await r.view();
    assert.equal(v.phase, 'sentence');
    assert.deepEqual([v.verdict.guilty, v.verdict.g, v.verdict.i, v.verdict.best, v.options.length, v.pickers], [true, 1, 0, [law], 3, [pros]], 'one juror: the prosecutor chooses');
    assert.deepEqual([v.scores[pros], v.scores[law], v.scores[def]], [2, 1, 0]);
    assert.equal((await r.do(juror, { action: 'sentence', pick: 0 })).json.error, 'not_jury');
    assert.equal((await r.do(pros, { action: 'sentence', pick: 5 })).json.error, 'bad_target');
    const chosen = v.options[2];
    await r.do(pros, { action: 'sentence', pick: 2 });
    v = await r.view();
    assert.equal(v.phase, 'verdict'); assert.deepEqual(v.sentence, chosen); assert.equal(v.options, null);
    await r.do(juror, { action: 'next' });
    assert.equal((await r.view()).round, 2);
});

test('everybody is each of the three once, then the match ends; the charges do not repeat in the next match of the room', async () => {
    const r = await room(5);
    await r.start();
    const did = { prosecutor: [], lawyer: [], defendant: [] }, charges = [];
    for (let i = 0; i < 5; i++) {
        const g = r.game();
        assert.equal((await r.view()).total, 5);
        for (const k of Object.keys(did)) did[k].push(g[k]);
        charges.push(g.charge);
        await r.toVote();
        for (const j of g.jury) await r.do(j, { action: 'vote', guilty: false, best: g.lawyer });
        assert.equal((await r.view()).phase, 'verdict', 'innocent: no sentence');
        await r.a.post({ action: 'next' });
    }
    for (const list of Object.values(did)) assert.equal(new Set(list).size, 5);
    const v = await r.view();
    assert.deepEqual([v.status, v.result.reason, v.result.winners.length], ['ended', 'done', 5], 'everybody won once as a lawyer');
    assert.ok(v.result.rows.every((x) => x.pts === 3));
    await r.start();
    charges.push(r.game().charge);
    assert.equal(new Set(charges).size, 6);
});

test('the jury: a tie is innocent, three jurors choose the sentence, nobody voting gives no points; the votes stay secret', async () => {
    const r = await room(7, { rounds: 3 });
    await r.start();
    let g = r.game();
    assert.equal(g.jury.length, 4);
    await r.toVote();
    for (const [i, j] of g.jury.slice(0, 3).entries()) await r.do(j, { action: 'vote', guilty: i > 0, best: i ? g.lawyer : g.defendant });
    let v = await r.view();
    assert.deepEqual([v.phase, v.verdict, v.voted.length], ['vote', null, 3]);
    assert.equal((await r.do(g.jury[0], { action: 'vote', guilty: true, best: g.lawyer })).json.error, 'already_voted');
    await r.do(g.jury[3], { action: 'vote', guilty: false, best: g.defendant });
    v = await r.view();
    assert.deepEqual([v.phase, v.verdict.guilty, v.verdict.g, v.verdict.i], ['verdict', false, 2, 2]);
    assert.deepEqual([v.scores[g.lawyer], v.scores[g.defendant], v.scores[g.prosecutor]], [3, 1, 0], 'both best speakers get their point');

    await r.a.post({ action: 'next' });
    g = r.game();
    await r.toVote();
    for (const j of g.jury) await r.do(j, { action: 'vote', guilty: true, best: g.prosecutor });
    v = await r.view();
    assert.deepEqual([...v.pickers].sort(), [...g.jury].sort());
    if (!g.jury.includes(r.ids[0])) assert.equal((await r.do(g.prosecutor, { action: 'sentence', pick: 0 })).json.error, 'not_jury');
    for (const [i, j] of g.jury.entries()) await r.do(j, { action: 'sentence', pick: i ? 1 : 0 });
    assert.deepEqual((await r.view()).sentence, v.options[1]);

    await r.a.post({ action: 'next' });
    g = r.game();
    await r.toVote();
    const before = r.game().scores;
    await r.a.post({ action: 'next' });   // the host counts, nobody has voted
    v = await r.view();
    assert.deepEqual([v.phase, v.verdict.g + v.verdict.i, v.scores], ['verdict', 0, before]);
    await r.a.post({ action: 'next' });
    assert.equal((await r.view()).status, 'ended', 'three trials were asked');
});

test('the clock is soft: at zero nothing happens, a little later the word passes on; without a clock nobody is hurried', async () => {
    const r = await room(4, { time: 30 });
    await r.start();
    await r.a.post({ action: 'next' });
    const at = (s) => { const g = r.game(); g.deadline = Date.now() / 1000 + s; r.save(g); };
    at(-10);
    let v = await r.view();
    assert.deepEqual([v.step, v.left], [0, 0], 'they can finish the sentence');
    at(-16);
    v = await r.view();
    assert.equal(v.step, 1); assert.ok(v.left > 25);
    const q = await room(4, { time: 0 });
    await q.start();
    await q.a.post({ action: 'next' });
    assert.equal((await q.view()).left, null); assert.equal(q.game().deadline, null);
});

test('who arrives is on the jury at once, or after the vote; who leaves the bench starts the trial again; under four the match ends', async () => {
    const r = await room(5);
    await r.start();
    let g = r.game();
    const late = await r.join('Late'), lateId = (await r.a.state()).players.find((p) => p.name === 'Late').id;
    assert.ok(r.game().jury.includes(lateId)); assert.equal((await r.view(late)).me[0].active, true);
    assert.equal((await r.view()).total, 6, 'one more trial');
    await r.toVote();
    const later = await r.join('Later'), laterId = (await r.a.state()).players.find((p) => p.name === 'Later').id;
    assert.ok(!r.game().jury.includes(laterId)); assert.equal((await later.post({ action: 'vote', player_id: laterId, guilty: true, best: g.lawyer })).json.error, 'not_jury');

    // the lawyer goes: the same defendant, another charge, another lawyer
    const old = r.game();
    assert.equal((await r.a.post({ action: 'exclude', player_id: old.lawyer })).status, 200);
    g = r.game();
    assert.deepEqual([g.phase, g.round, g.defendant], ['charge', 1, old.defendant]);
    assert.notEqual(g.charge, old.charge); assert.notEqual(g.lawyer, old.lawyer); assert.ok(g.jury.includes(laterId));
    // the defendant goes: somebody else is in the dock
    await r.a.post({ action: 'exclude', player_id: g.defendant });
    assert.notEqual(r.game().defendant, g.defendant);
    const notHost = r.phones[1];
    assert.equal((await notHost.post({ action: 'exclude', player_id: lateId })).status, 403);
    while (r.game().status === 'play') { const x = r.game(); await r.a.post({ action: 'exclude', player_id: x.order.find((p) => !x.gone.includes(p)) }); }
    assert.equal((await r.view()).result.reason, 'too_few');
});

test('one phone for everybody: it carries both pieces of evidence and votes for each juror', async () => {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* none */ }
    const p = await Phone.fresh();
    await p.post({ action: 'create', game: 'processo', players: ['A', 'B', 'C', 'D', 'E'], settings: {} });
    await p.post({ action: 'start' });
    let v = (await p.state()).processo;
    assert.equal(v.me.filter((m) => m.evidence.length).length, 2);
    for (let step = -1; step < 3; step++) await p.post({ action: 'next' });
    v = (await p.state()).processo;
    for (const j of v.jury) assert.equal((await p.post({ action: 'vote', player_id: j, guilty: true, best: v.defendant })).status, 200);
    assert.equal((await p.state()).processo.phase, 'sentence');
});

test('the start needs four players and the host; the settings are checked; the host can end the match', async () => {
    const r = await room(3, { rounds: 7, time: 'x' });
    assert.deepEqual((await r.a.state()).settings, { rounds: 0, time: 45 });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'need_players_processo');
    await r.join('P4');
    assert.equal((await r.phones[1].post({ action: 'start' })).status, 403);
    await r.start();
    assert.equal((await r.a.post({ action: 'start' })).status, 409);
    await r.a.post({ action: 'settings', settings: { rounds: 5, time: 90 } });
    assert.equal((await r.view()).rules.time, 45, 'the match in play keeps its rules');
    assert.equal((await r.phones[1].post({ action: 'end' })).status, 403);
    await r.a.post({ action: 'end' });
    const v = await r.view();
    assert.deepEqual([v.status, v.result.reason, v.result.winners], ['ended', 'host_ended', []]);
    assert.equal((await r.a.post({ action: 'vote', player_id: r.ids[0], guilty: true, best: r.ids[1] })).status, 409);
});

test('the admin LIVE view shows the evidence and the votes with their names, a visitor cannot open it', async () => {
    const r = await room(5);
    await r.start();
    const g = r.game();
    await r.toVote();
    await r.do(g.jury[0], { action: 'vote', guilty: true, best: g.defendant });
    const admin = await makeAdmin(site, 'processo_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code).processo;
    assert.deepEqual(live.votes[g.jury[0]], { g: true, b: g.defendant });
    assert.equal(live.evidence[g.lawyer].length, 2); assert.deepEqual(live.charge, BANK.charges[g.charge]);
    assert.notEqual((await new Client(site).get('/api/spia.php?action=live')).status, 200);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /processoCard/);
});

test('the texts: every key of the screens exists in five languages, and every refusal of the server has its words', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} }, win = { SpiaI18n: { strings: dict } };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public/js/processo/texts.js'), 'utf8'), { window: win });
    const keys = Object.keys(dict.en), holes = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of Object.keys(dict)) for (const k of keys) { assert.ok(String(dict[l][k] || '').trim(), `${l}.${k}`); assert.equal(holes(dict[l][k]), holes(dict.en[k]), `${l}.${k} holes`); }
    const js = fs.readFileSync(path.join(ROOT, 'public/js/processo/game.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'public/js/tv.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'public/js/spia/app.js'), 'utf8');
    for (const [, k] of js.matchAll(/'((?:intro_)?pc_\w+)'/g)) if (!k.endsWith('_') && !/^pc_(basics|speak|jury|host|settings)$/.test(k)) assert.ok(keys.includes(k), k);
    for (const k of ['basics', 'speak', 'jury', 'host', 'settings']) assert.ok(keys.includes('help_pc_' + k) && keys.includes(`help_pc_${k}_t`), k);
    for (const k of ['r_prosecutor', 'r_lawyer', 'r_defendant', 'you_prosecutor', 'you_lawyer', 'you_defendant', 'you_jury', 'talk_0', 'talk_1', 'talk_2', 'reason_done', 'reason_host_ended', 'reason_too_few', 'set_rounds', 'set_time', 'set_rounds_d', 'set_time_d']) assert.ok(keys.includes('pc_' + k), k);
    const common = fs.readFileSync(path.join(ROOT, 'public/js/spia/i18n.js'), 'utf8');
    for (const [, e] of fs.readFileSync(path.join(ROOT, 'public/api/processo_lib.php'), 'utf8').matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + e) || common.includes(`err_${e}:`), e);
});
