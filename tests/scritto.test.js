// tests/scritto.test.js — "Who wrote it?" rooms: the bank of questions, the secret of whose an answer is (nothing the other phones receive may tell it: not
// the names, the order, the numbers or who has not chosen yet), the points, equal answers, more than six players, who arrives and who leaves, one phone, LIVE, texts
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
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'scritto-q.json'), 'utf8'));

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

/** n players, one per phone (or all on the first one); the first phone is the host's. */
async function room(n = 4, { settings = {}, one = false } = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'scritto', players: one ? Array.from({ length: n }, (x, i) => 'P' + (i + 1)) : ['P1'], settings })).json.code;
    const phones = [a], ids = (await a.state()).players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const r = {
        a, phones, ids, code, start: () => a.post({ action: 'start' }), view: async (p = a) => (await p.state()).scritto, of: (id) => (one ? a : phones[ids.indexOf(id)]),
        game: () => JSON.parse(site.db(`SELECT state FROM scritto_games WHERE ${where}`, [code])[0].state),
        set: (patch) => site.db(`UPDATE scritto_games SET state = ? WHERE ${where}`, [JSON.stringify({ ...r.game(), ...patch }), code]),
        join: async (name) => { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name }); phones.push(p); ids.push((await a.state()).players.find((x) => x.name === name).id); return p; },
        write: async (id, text) => r.of(id).post({ action: 'write', player_id: id, text }),
        /** Everybody writes: their own text, or "answer of <id>". */
        all: async (texts = {}) => { for (const id of ids) assert.equal((await r.write(id, texts[id] || 'answer of ' + id)).status, 200); },
        vote: async (id, target, item = r.game().k) => r.of(id).post({ action: 'vote', player_id: id, item, target }),
        /** Everybody chooses for the answer on the table; pick(id, by) says whom. */
        round: async (pick) => { const x = r.game().items[r.game().k], k = r.game().k; for (const id of r.game().order) { const v = await r.vote(id, pick(id, x.by), k); assert.equal(v.status, 200, v.text); } },
    };
    if (!one) for (let i = 2; i <= n; i++) await r.join('P' + i);
    return r;
}
const next = (r) => r.a.post({ action: 'next' });
const someone = (r, id, not = []) => r.ids.find((x) => x !== id && !not.includes(x));

test('the bank: enough questions, short, in five languages, none twice', () => {
    assert.ok(BANK.length >= 90);
    for (const q of BANK) { assert.equal(q.length, 5); assert.ok(q.every((x) => typeof x === 'string' && x.length > 4 && x.length <= 70 && x === x.trim()), q[1]); }
    for (let l = 0; l < 5; l++) assert.equal(new Set(BANK.map((q) => q[l].toLowerCase())).size, BANK.length);
});

test('whose an answer is: with other authors the other phones receive the same, byte for byte, in every phase before the reveal', async () => {
    const r = await room(4);
    await r.start();
    const raw = async (p) => JSON.stringify({ ...(await p.state()), now: 0 });
    // while they write: who has done it, never what
    await r.write(r.ids[1], 'a secret');
    for (const p of [r.a, r.phones[2], r.phones[3]]) { const s = await raw(p); assert.ok(!s.includes('a secret')); assert.deepEqual(JSON.parse(s).scritto.wrote, [r.ids[1]]); }
    assert.equal((await r.view(r.phones[1])).me[0].text, 'a secret');
    for (const id of r.ids) if (id !== r.ids[1]) await r.write(id, 'text ' + id);
    for (let k = 0; k < 4; k++) {
        const g = r.game();
        assert.deepEqual([g.phase, g.k], ['guess', k]);
        /** The same match with the authors of all the answers gone round: whoever is the author in neither of the two must not notice. */
        const turned = (n) => g.items.map((x, i) => ({ ...x, by: g.items[(i + n) % 4].by }));
        const others = (n) => r.ids.filter((id) => id !== g.items[k].by[0] && id !== turned(n)[k].by[0]);
        const compare = async (now) => { for (const n of [1, 2, 3]) for (const id of others(n)) {
            r.set({ items: now }); const one = await raw(r.of(id));
            r.set({ items: now.map((x, i) => ({ ...x, by: turned(n)[i].by })) }); assert.equal(await raw(r.of(id)), one);
        } r.set({ items: now }); };
        await compare(g.items);
        const author = g.items[k].by[0], v = await r.view(r.of(author)), w = await r.view(r.of(someone(r, author)));
        // the author has the same buttons and the same thing to do, and is the only one who is told
        assert.deepEqual([v.me[0].own, w.me[0].own, v.me[0].todo, w.me[0].todo], [true, false, [k], [k]]);
        assert.deepEqual([v.names, v.items, v.done], [w.names, w.items, w.done]);
        assert.deepEqual(v.items.map((x) => [x.text !== null, x.by, x.votes]), [0, 1, 2, 3].map((i) => [i === k, null, null]));
        // all but the author have chosen: the others get a number, no list and no name
        for (const id of r.ids) if (id !== author) await r.vote(id, someone(r, id));
        const seen = await r.view(r.of(someone(r, author)));
        assert.deepEqual([seen.k, seen.done, seen.wrote], [k, 3, []], 'it waits for the author too');
        const guess = r.game().items;
        await compare(guess);
        // and the same if the one missing is another player: the number is the same
        const other = someone(r, author, [someone(r, author)]), votes = { ...guess[k].votes, [author]: someone(r, author) };
        delete votes[other];
        r.set({ items: guess.map((x, i) => (i === k ? { ...x, votes } : x)) });
        const watcher = r.ids.find((id) => id !== author && id !== other);
        const b = await raw(r.of(watcher)); r.set({ items: guess }); assert.equal(await raw(r.of(watcher)), b);
        await r.vote(author, someone(r, author));
    }
    // the reveal: one at a time, the ones to come stay secret
    let g = r.game();
    assert.deepEqual([g.phase, g.k], ['reveal', 0]);
    const v = await r.view(r.phones[3]);
    assert.deepEqual(v.items[0].by, g.items[0].by);
    assert.ok(!(g.items[0].by[0] in v.items[0].votes), 'the pretended choice of the author is not shown');
    assert.deepEqual(v.items.slice(1), Array(3).fill({ text: null, by: null, votes: null }));
});

test('the order of the answers is by chance, not that of the table, of the names or of who wrote first', async () => {
    const r = await room(3), seen = new Set();
    for (let i = 0; i < 30 && seen.size < 4; i++) {
        await r.start(); await r.all();
        const g = r.game();
        seen.add(g.items.map((x) => r.ids.indexOf(x.by[0])).join('') + '/' + g.items.map((x) => g.order.indexOf(x.by[0])).join(''));
        await r.a.post({ action: 'end' });
    }
    assert.ok(seen.size >= 4, [...seen].join(' '));
});

test('the points: 1 to who guesses, 1 to the author for each one fooled, nothing for the pretended choice; a choice may be changed; the whole match', async () => {
    const r = await room(4, { settings: { rounds: 3 } });
    await r.start(); await r.all();
    const [first] = r.game().items, author = first.by[0], [x, y, z] = r.ids.filter((id) => id !== author);
    assert.equal((await r.vote(x, x)).json.error, 'bad_target');
    assert.equal((await r.vote(x, 999999)).json.error, 'bad_target');
    assert.equal((await r.vote(x, y, 1)).json.error, 'not_now', 'one answer at a time');
    assert.equal((await r.vote(x, y, 9)).json.error, 'bad_target');
    assert.equal((await r.of(x).post({ action: 'vote', player_id: y, item: 0, target: author })).json.error, 'not_your_player');
    await r.vote(x, y); await r.vote(x, author); await r.vote(y, author); await r.vote(author, x);
    assert.equal((await r.view(r.of(x))).me[0].vote, author);
    await r.vote(z, x);
    for (let k = 1; k < 4; k++) await r.round((id, by) => (by.includes(id) ? someone(r, id) : by[0]));   // everybody guesses the other three
    let v = await r.view();
    assert.equal(v.phase, 'reveal');
    assert.deepEqual([v.scores[x], v.scores[y], v.scores[z], v.scores[author]], [1, 1, 0, 1]);
    assert.deepEqual(v.items[0].votes, { [x]: author, [y]: author, [z]: x });
    const step = v.step;
    await r.of(z).post({ action: 'next', step }); await r.of(x).post({ action: 'next', step });   // two press together
    assert.equal((await r.view()).k, 1);
    for (let i = 0; i < 3; i++) await next(r);
    v = await r.view();
    assert.deepEqual([v.phase, v.round, v.items.length], ['write', 2, 0]);
    assert.equal(Object.values(v.scores).reduce((a, b) => a + b), 3 + 9);
    for (let q = 2; q <= 3; q++) { await r.all(); for (let k = 0; k < 4; k++) await r.round((id, by) => (by.includes(id) ? someone(r, id) : by[0])); for (let k = 0; k < 4; k++) await next(r); }
    v = await r.view();
    assert.equal(v.status, 'ended'); assert.equal(v.result.reason, 'done');
    assert.equal(v.result.rows.reduce((s, x) => s + x.pts, 0), 12 * 3);
    assert.ok(v.result.rows.every((x) => x.pts === x.right + x.fooled) && v.result.winners.includes(v.result.rows[0].p));
    await r.start(); assert.equal(r.game().match, 2); assert.equal(r.game().deck.length, BANK.length - 4, 'the questions already seen do not come back');
});

test('writing: cleaned, short, once, only for your own players; equal answers are one with two authors', async () => {
    const r = await room(4);
    await r.start();
    assert.equal((await r.write(r.ids[0], '   ')).json.error, 'text_empty');
    assert.equal((await r.write(r.ids[0], ['x'])).json.error, 'text_empty');
    assert.equal((await r.a.post({ action: 'write', player_id: r.ids[1], text: 'x' })).json.error, 'not_your_player');
    await r.write(r.ids[0], '  Boh \n ... ');
    assert.equal(r.game().texts[r.ids[0]], 'Boh ...');
    assert.equal((await r.write(r.ids[0], 'again')).json.error, 'already_wrote');
    await r.write(r.ids[1], 'boh'); await r.write(r.ids[2], 'x'.repeat(200)); await r.write(r.ids[3], 'x'.repeat(30));
    let g = r.game();
    assert.equal(g.texts[r.ids[2]].length, 80);
    assert.equal(g.items.length, 3);
    const two = g.items.findIndex((x) => x.by.length === 2);
    assert.deepEqual([...g.items[two].by].sort(), [r.ids[0], r.ids[1]].sort());
    r.set({ items: [g.items[two], ...g.items.filter((x, i) => i !== two)] });
    assert.ok((await r.view(r.a)).me[0].own && (await r.view(r.phones[1])).me[0].own);
    await r.vote(r.ids[0], r.ids[1]); await r.vote(r.ids[1], r.ids[0]); await r.vote(r.ids[2], r.ids[1]); await r.vote(r.ids[3], r.ids[2]);
    for (let k = 1; k < 3; k++) await r.round((id) => someone(r, id));
    g = r.game();
    assert.deepEqual(r.ids.map((id) => g.scores[id]), [1, 1, 1, 0], 'either author is right, both get the point of the one fooled');
});

test('more than six: six answers for each question, and in a match everybody comes up', async () => {
    const r = await room(16, { settings: { rounds: 3 }, one: true });
    await r.start();
    for (let q = 0; q < 3; q++) {
        await r.all();
        assert.equal(r.game().items.length, 6);
        await next(r); assert.equal(r.game().phase, 'reveal');
        for (let k = 0; k < 6; k++) await next(r);
    }
    assert.equal(r.game().status, 'ended');
    assert.ok(Object.values(r.game().shown).every((n) => n >= 1 && n <= 2));
    const b = await room(17, { one: true });
    assert.equal((await b.start()).json.error, 'too_many_scritto');
});

test('who arrives writes or guesses at once; who leaves takes the hidden answers away; too few ends', async () => {
    const r = await room(5);
    await r.start();
    for (const id of r.ids.slice(0, 4)) await r.write(id, 'answer ' + id);
    const late = await r.join('Late');
    assert.equal(r.game().phase, 'write');
    await late.post({ action: 'write', player_id: r.ids[5], text: 'late' });
    await r.phones[4].post({ action: 'leave' });   // the last one missing goes away: on with the answers
    let g = r.game();
    assert.deepEqual([g.phase, g.items.length], ['guess', 5]);
    const last = await r.join('Last');
    assert.deepEqual((await r.view(last)).me[0].todo, [0]);
    assert.ok(!(await r.view(last)).names.includes(r.ids[6]), 'who has not written is not a name to choose');
    // the author of the answer on the table leaves: another answer comes, chosen from the beginning
    const [now, then] = g.items, chooser = r.ids.find((id) => ![now.by[0], then.by[0], r.ids[4]].includes(id));
    await r.vote(chooser, now.by[0]);
    await r.of(now.by[0]).post({ action: 'leave' });
    g = r.game();
    assert.deepEqual([g.items.length, g.k, g.items[0].text, g.items[0].votes.length], [4, 0, then.text, 0]);
    // somebody chosen leaves: whoever had chosen them chooses again
    const out = g.items[2].by[0], v = r.ids.find((id) => !g.gone.includes(id) && id !== out);
    await r.vote(v, out); await r.of(out).post({ action: 'leave' });
    assert.equal(Object.keys(r.game().items[0].votes).length, 0);
    for (const id of r.game().order.filter((x) => !r.game().gone.includes(x)).slice(2)) await r.of(id).post({ action: 'leave' });
    assert.deepEqual([r.game().status, r.game().result.reason, r.game().result.winners.length], ['ended', 'too_few', 0]);
});

test('the host: another question, on without who sleeps, exclude, end; nobody else', async () => {
    const r = await room(4);
    await r.start();
    const q = r.game().q;
    for (const action of ['swap', 'next', 'end', 'exclude', 'settings']) assert.equal((await r.phones[1].post({ action, player_id: r.ids[0], settings: { rounds: 8 } })).status, 403, action);
    await r.write(r.ids[0], 'one');
    assert.equal((await next(r)).json.error, 'need_answers');
    await r.a.post({ action: 'swap' });
    assert.notEqual(r.game().q, q); assert.equal((await r.view()).wrote.length, 0);
    await r.write(r.ids[0], 'one'); await r.write(r.ids[1], 'two');
    await next(r);
    assert.deepEqual([r.game().phase, r.game().items.length, (await r.view()).names.length], ['guess', 2, 2]);
    await next(r); await next(r);
    assert.deepEqual([r.game().phase, Object.values(r.game().scores).reduce((a, b) => a + b)], ['reveal', 0], 'nobody chose, nobody gets anything');
    await r.a.post({ action: 'exclude', player_id: r.ids[3] });
    assert.ok(!(await r.view()).active.includes(r.ids[3]));
    await r.a.post({ action: 'end' });
    assert.deepEqual([(await r.view()).result.reason, (await r.start()).status], ['host_ended', 200]);
    await r.a.post({ action: 'end' });
    await r.a.post({ action: 'settings', settings: { rounds: 8 } }); await r.a.post({ action: 'settings', settings: { rounds: 7 } });
    assert.equal((await r.a.state()).settings.rounds, 8);
    assert.equal((await (await room(2)).start()).json.error, 'need_players_scritto');
});

test('one phone for everybody: each one guesses all the answers of the others in one go; with a second phone it is one at a time again', async () => {
    const r = await room(3, { one: true });
    await r.start(); await r.all();
    let v = await r.view();
    assert.equal(v.solo, true);
    for (const m of v.me) { const own = r.game().items.findIndex((x) => x.by[0] === m.player_id); assert.deepEqual([m.todo.length, m.todo.includes(own), m.own], [2, false, false], 'their own answer is not asked, and the screen says nothing'); }
    assert.ok(v.items.every((x) => x.text && x.by === null));
    for (const id of r.ids) for (const i of (await r.view()).me.find((m) => m.player_id === id).todo) assert.equal((await r.vote(id, r.game().items[i].by[0], i)).status, 200);
    v = await r.view();
    assert.deepEqual([v.phase, v.k, v.scores[r.ids.find((id) => id !== v.items[0].by[0])]], ['reveal', 0, 1]);
    for (let i = 0; i < 3; i++) await next(r);
    await r.all();
    const other = await r.join('Other');
    assert.equal((await r.a.post({ action: 'vote', player_id: r.ids[0], item: 0, target: r.ids[1] })).status, 200);
    v = await r.view(other);
    assert.deepEqual([v.solo, v.items.filter((x) => x.text).length, v.me[0].todo], [false, 1, [0]]);
});

test('the admin LIVE view shows whose the answers are, a visitor cannot open it', async () => {
    const r = await room(3);
    await r.start(); await r.all();
    const admin = await makeAdmin(site, 'boss');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.equal(live.scritto.texts[r.ids[1]], 'answer of ' + r.ids[1]);
    assert.ok(live.scritto.text);
    assert.notEqual((await new Client(site).get('/api/spia.php?action=live')).status, 200);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /scrittoCard/);
});

test('the texts: every key of the screens exists in five languages, every refusal has its words', () => {
    const own = fs.readFileSync(path.join(ROOT, 'public/js/scritto/game.js'), 'utf8'), js = own + fs.readFileSync(path.join(ROOT, 'public/js/spia/app.js'), 'utf8');
    const ctx = vm.createContext({ window: { SpiaI18n: { strings: {} } } });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js/scritto/texts.js'), 'utf8'), ctx);
    const S = ctx.window.SpiaI18n.strings, keys = Object.keys(S.it);
    for (const l of ['en', 'es', 'fr', 'de']) { assert.deepEqual(Object.keys(S[l]), keys); assert.ok(keys.every((k) => S[l][k]), l); }
    const topics = ['basics', 'write', 'guess', 'host', 'settings'];
    for (const [, k] of js.matchAll(/'((?:intro_)?sw_\w+)'/g)) if (!k.endsWith('_') && !topics.includes(k.slice(3))) assert.ok(keys.includes(k), k);
    for (const k of topics) assert.ok(keys.includes('help_sw_' + k) && keys.includes(`help_sw_${k}_t`), k);
    const lib = fs.readFileSync(path.join(ROOT, 'public/api/scritto_lib.php'), 'utf8'), common = fs.readFileSync(path.join(ROOT, 'public/js/spia/i18n.js'), 'utf8');
    for (const [, e] of lib.matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + e) || common.includes(`err_${e}:`), e);
    assert.ok(!/innerHTML/.test(own));
});
