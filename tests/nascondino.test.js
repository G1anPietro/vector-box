// tests/nascondino.test.js — "Hide and seek in town" rooms: who hides, where a hider is never reaches another phone, the hints the server answers,
// the code, leaving the area, the clock, positions that are thrown away, the map pictures, the admin LIVE view, the five languages and the page files
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client, makeAdmin } = require('./helpers');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
let site, tiles, seen = [], mode = 'ok';
test.before(async () => {
    tiles = http.createServer((q, s) => {
        seen.push({ url: q.url, headers: q.headers });
        if (mode === 'down') { s.statusCode = 503; return s.end(); }
        if (mode === 'junk') return s.end('<html>');
        s.setHeader('ETag', '"abc"'); s.setHeader('Cache-Control', 'max-age=60');
        if (q.headers['if-none-match'] === '"abc"') { s.statusCode = 304; return s.end(); }
        s.setHeader('Content-Type', 'image/png'); s.end(PNG);
    });
    await new Promise((r) => tiles.listen(0, '127.0.0.1', r));
    site = await startSite({ MAP_BASE_URL: `http://127.0.0.1:${tiles.address().port}` });
});
test.after(async () => { tiles.closeAllConnections(); tiles.close(); await site.stop(); });

const ROOT = path.join(__dirname, '..');
const LANGS = ['it', 'en', 'es', 'fr', 'de'];
const HOME = [45.1847, 9.1582];
/** The place `north` and `east` metres from the centre of the area. */
const at = (north, east, acc = 5) => ({ lat: HOME[0] + north / 111195, lng: HOME[1] + east / (111195 * Math.cos(HOME[0] * Math.PI / 180)), acc });

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body, more = {}) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h(), ...more });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
    async g() { return (await this.state()).nascondino; }
    tile(z, x, y) { return this.c.get(`/api/mappa.php?z=${z}&x=${x}&y=${y}`, { headers: this.h() }); }
}
async function room(settings = {}, n = 3) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'nascondino', players: ['P1'], settings: { lat: HOME[0], lng: HOME[1], ...settings } })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const ids = (await a.state()).players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM nascondino_games WHERE ${where}`, [code])[0].state);
    /** Sets one value of the match in the database (in place: a match read and written again by JavaScript would lose its empty maps). */
    const set = (key, value) => site.db(`UPDATE nascondino_games SET state = json_set(state, ?, json(?)) WHERE ${where}`, ['$.' + key, JSON.stringify(value), code]);
    return { a, phones, code, ids, game, set, of: (pid) => phones[ids.indexOf(pid)] };
}
/** Starts, everybody has a position, the hiders say "hidden": { hiders: [{pid, phone}], seekers: [...] }. */
async function hidden(r, places = [at(100, 50)], from = at(-150, 0)) {
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    const g = r.game(), who = (role) => r.ids.filter((p) => g.roles[p] === role).map((pid) => ({ pid, phone: r.of(pid), act(action, more = {}) { return this.phone.post({ action, player_id: this.pid, ...more }); } }));
    const hiders = who('h'), seekers = who('s');
    for (const s of seekers) await s.phone.post({ action: 'pos', ...from });
    for (const [i, h] of hiders.entries()) assert.equal((await h.act('hidden', places[i] || places[0])).status, 200);
    r.set('next_at', 1);
    return { hiders, seekers };
}

test('settings are cleaned; an area, two players and one phone each are needed', async () => {
    const r = await room({ lat: 91, lng: 'x', radius: 123, hide: 99, seek: '30', hiders: 'all', wait: 0, move: 'yes' }, 1);
    assert.deepEqual((await r.a.state()).settings, { lat: null, lng: null, radius: 400, hide: 5, seek: 30, hiders: 'one', wait: 120, move: false });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'need_players_nascondino');
    await r.a.post({ action: 'player_add', name: 'P2' });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'one_phone_each');
    const q = await room({ lat: null, lng: null }, 2);
    assert.equal((await q.a.post({ action: 'start' })).json.error, 'no_area');
    assert.equal((await q.phones[1].post({ action: 'settings', settings: { radius: 800 } })).status, 403);
    const s = (await q.a.post({ action: 'settings', settings: { lat: 45.123456789, lng: 9, radius: 800, hide: 10, seek: 60, hiders: 'most', wait: 60, move: true } })).json.settings;
    assert.deepEqual(s, { lat: 45.12346, lng: 9, radius: 800, hide: 10, seek: 60, hiders: 'most', wait: 60, move: true });
});

test('who hides: the number of the settings, and whoever has hidden the least', async () => {
    for (const [hiders, n, want] of [['one', 4, 1], ['half', 5, 2], ['most', 4, 3]]) {
        const r = await room({ hiders }, n);
        await r.a.post({ action: 'start' });
        const g = r.game();
        assert.equal(Object.values(g.roles).filter((x) => x === 'h').length, want, hiders);
        assert.equal(new Set(Object.values(g.codes)).size, want);
        for (const c of Object.values(g.codes)) assert.match(c, /^\d{4}$/);
    }
    const r = await room({}, 3), first = [];
    for (let i = 0; i < 3; i++) { await r.a.post({ action: 'start' }); first.push(r.game().order.find((p) => r.game().roles[p] === 'h')); await r.a.post({ action: 'end' }); }
    assert.equal(new Set(first).size, 3, 'in three matches everybody has hidden once');
});

test('where a hider is never leaves the server, and a hider does not get where the seekers are', async () => {
    const r = await room({ hiders: 'half' }, 5);
    const { hiders, seekers } = await hidden(r, [at(101, 53), at(-87, 166)], at(-150, 12));
    assert.equal((await r.a.g()).phase, 'seek', 'all hidden: the seekers go at once');
    const late = await Phone.fresh();
    await late.post({ action: 'join', code: r.code }); await late.post({ action: 'player_add', name: 'Late' });
    for (const kind of [{ kind: 'radar', r: 100 }, { kind: 'compass', axis: 'ns' }, { kind: 'walk' }, { kind: 'ask' }]) {
        assert.equal((await seekers[0].act('ask', { ...kind, target: hiders[0].pid })).status, 200, kind.kind);
        r.set('next_at', 1);
    }
    const g = r.game(), key = await r.phones[0].c.get('/api/spia.php?action=tv&code=' + r.code);
    const tv = (await r.phones[0].c.get('/api/spia.php?action=tv', { headers: { 'X-Spia-Tv': key.json.key } })).text;
    const views = [...await Promise.all(r.phones.map((p) => p.state().then((s) => JSON.stringify(s)))), JSON.stringify(await late.state()), tv];
    const has = (text, p) => text.includes(String(p[0])) || text.includes(String(p[1]));
    for (const h of hiders) {
        const [mine, others] = [views[r.ids.indexOf(h.pid)], views.filter((v, i) => i !== r.ids.indexOf(h.pid))];
        assert.ok(has(mine, g.spot[h.pid]), 'a hider sees their own place');
        for (const v of others) { assert.ok(!has(v, g.pos[h.pid]), 'the place of a hider is on another phone'); assert.ok(!v.includes(`"${g.codes[h.pid]}"`), 'the code too'); }
    }
    const secret = g.pos[seekers[0].pid];
    assert.ok(has(views[r.ids.indexOf(seekers[1].pid)], secret), 'the seekers see each other');
    for (const v of [...hiders.map((h) => views[r.ids.indexOf(h.pid)]), views.at(-2), tv]) assert.ok(!has(v, secret), 'where the seekers are is on a phone that must not know');
    assert.ok(!has(tv, HOME), 'not even the area is on the television');
    const h = (await hiders[0].phone.g()).me[0];
    assert.equal(h.near, 3, 'a hider knows only how near: 200 to 500 m');
    assert.deepEqual((await late.g()).me, []);
});

test('hints: radar, compass and their waiting time; only for a seeker, only about somebody still hidden', async () => {
    const r = await room();
    const { hiders: [h], seekers: [s, s2] } = await hidden(r, [at(100, 50)], at(-150, 0));   // 255 m apart
    const ask = async (who, more) => { const res = await who.act('ask', { target: h.pid, ...more }); if (res.status === 200) r.set('next_at', 1); return res; };
    const last = async () => (await s.phone.g()).clues.at(-1);
    assert.equal((await ask(s, { kind: 'radar', r: 50 })).status, 200); assert.equal((await last()).ans, 'no');
    await ask(s2, { kind: 'radar', r: 200 }); assert.equal((await last()).ans, 'no');
    await ask(s, { kind: 'radar', r: 200, ...at(-90, 40) }); assert.equal((await last()).ans, 'yes', 'the position sent with the question counts');
    assert.equal((await ask(s, { kind: 'radar', r: 300 })).json.error, 'bad_target');
    await ask(s, { kind: 'compass', axis: 'ns' }); assert.equal((await last()).ans, 'n');
    await ask(s, { kind: 'compass', axis: 'ew', ...at(0, 90) }); assert.equal((await last()).ans, 'w');
    assert.equal((await h.act('ask', { target: h.pid, kind: 'radar', r: 50 })).json.error, 'not_your_turn');
    assert.equal((await s.act('ask', { target: s2.pid, kind: 'radar', r: 50 })).json.error, 'bad_target');
    assert.equal((await s.act('ask', { target: h.pid, kind: 'radar', r: 50 })).status, 200);
    assert.equal((await s2.act('ask', { target: h.pid, kind: 'radar', r: 50 })).json.error, 'too_soon', 'the wait is the same for the whole team');
    const left = (await s2.phone.g()).next_left;
    assert.ok(left > 110 && left <= 120);
    r.set('next_at', 1); r.set(`pos."${s2.pid}"[3]`, 1);
    assert.equal((await s2.act('ask', { target: h.pid, kind: 'compass', axis: 'ns' })).json.error, 'no_gps', 'an old position is not where I am');
    assert.equal((await s.phone.post({ action: 'pos', lat: 'x', lng: 9 })).json.error, 'no_gps');
});

test('the thermometer: walk far enough, then closer or farther; it can be dropped', async () => {
    const r = await room();
    const { hiders: [h], seekers: [s, s2] } = await hidden(r);
    await s.act('ask', { kind: 'walk', target: h.pid });
    r.set('next_at', 1);
    assert.equal((await s2.act('ask', { kind: 'walk', target: h.pid })).json.error, 'walk_open');
    assert.equal((await s2.act('arrived', at(0, 0))).json.error, 'not_now', 'only who is walking');
    assert.equal((await s.act('arrived', at(-120, 0))).json.error, 'walk_more');
    const g = (await s.act('arrived', at(-60, 0))).json.nascondino;
    assert.equal(g.clues.at(-1).ans, 'hot'); assert.equal(g.walk, null); assert.ok(g.clues.at(-1).a && g.clues.at(-1).b);
    await s.act('ask', { kind: 'walk', target: h.pid });
    assert.equal((await s.act('arrived', at(-200, 0))).json.nascondino.clues.at(-1).ans, 'cold');
    r.set('next_at', 1);
    await s.act('ask', { kind: 'walk', target: h.pid });
    assert.equal((await s.act('giveup')).json.nascondino.walk, null);
});

test('the question: only that hider reads that it is for them and answers; no answer in time gives a circle with the hider inside', async () => {
    const r = await room({ hiders: 'half' }, 4);
    const { hiders: [h, h2], seekers: [s] } = await hidden(r, [at(100, 50), at(0, -200)]);
    await s.act('ask', { kind: 'ask', target: h.pid });
    assert.ok((await h.phone.g()).me[0].asked.left > 100); assert.equal((await h2.phone.g()).me[0].asked, null);
    assert.equal((await h2.act('answer', { text: 'me' })).json.error, 'not_now');
    assert.equal((await h.act('answer', { text: '  ' })).json.error, 'bad_answer');
    await h.act('answer', { text: ' A <b>red</b> door ' });
    assert.equal((await s.phone.g()).clues.at(-1).text, 'A <b>red</b> door');
    r.set('next_at', 1);
    await s.act('ask', { kind: 'ask', target: h.pid });
    r.set('question.until_at', 1);
    const c = (await s.phone.g()).clues.at(-1), real = r.game().pos[h.pid];
    assert.equal(c.ans, 'late'); assert.equal(c.r, 100);
    const m = Math.hypot((c.c[0] - real[0]) * 111195, (c.c[1] - real[1]) * 111195 * Math.cos(real[0] * Math.PI / 180));
    assert.ok(m <= 82, `the hider is inside the circle, ${m} m from its middle`);
    r.set('next_at', 1);
    await s.act('ask', { kind: 'ask', target: h.pid });
    r.set('question.until_at', 1);
    assert.deepEqual((await s.phone.g()).clues.at(-1).c, c.c, 'the same circle again: many of them do not give the middle away');
});

test('the code: the right one finds the hider, five wrong ones a minute at most, all found = the seekers win', async () => {
    const r = await room();
    const { hiders: [h], seekers: [s, s2] } = await hidden(r);
    const code = (await h.phone.g()).me[0].code, wrong = code === '0000' ? '1111' : '0000';
    for (let i = 4; i >= 0; i--) assert.equal((await s.act('catch', { code: wrong })).json.nascondino.me[0].tries, i);
    assert.equal((await s.act('catch', { code })).json.error, 'too_many_codes');
    assert.equal((await h.act('catch', { code })).json.error, 'not_your_turn');
    const g = (await s2.act('catch', { code })).json.nascondino;
    assert.equal(g.status, 'ended'); assert.equal(g.result.reason, 'found');
    assert.deepEqual(g.result.winners.slice().sort(), [s.pid, s2.pid].sort());
    assert.equal(g.found[0].by, s2.pid);
});

test('nobody gets a hider by taking over a sleeping phone, a silent walk does not block the others, and a big team cannot try all the codes', async () => {
    const r = await room({}, 6);
    const { hiders: [h], seekers } = await hidden(r);
    site.db('UPDATE spia_devices SET last_seen = 1');
    const host = r.phones[0], victim = (await seekers[0].phone.state()).players.find((p) => p.id === h.pid).device_id;
    const taker = r.of(h.pid) === host ? seekers[0].phone : host;
    const res = await taker.post({ action: 'take', device_id: victim });
    assert.equal(res.json.error, 'not_now'); assert.ok(!res.text.includes(r.game().codes[h.pid]));
    const [s, s2] = seekers;
    await s.act('ask', { kind: 'walk', target: h.pid });
    r.set(`pos.${s.pid}[3]`, 1); r.set('next_at', 1);
    assert.equal((await s2.act('ask', { kind: 'walk', target: h.pid })).status, 200);
    const wrong = r.game().codes[h.pid] === '0000' ? '1111' : '0000';
    for (const x of seekers.slice(0, 3)) for (let i = 0; i < 5; i++) await x.act('catch', { code: wrong });
    assert.equal((await seekers[3].act('catch', { code: wrong })).json.error, 'too_many_codes');
});

test('a hider with a bad or an old position is not shown for the rest of the match, and false positions do not find the seekers', async () => {
    const r = await room();
    const { hiders: [h], seekers: [s] } = await hidden(r, [at(100, 0, 400)]);
    assert.equal((await s.phone.g()).phase, 'seek');
    await h.phone.post({ action: 'pos', ...at(-80, 0) });   // the first good one: here is the hiding place
    assert.deepEqual((await s.phone.g()).strays, []);
    await h.phone.post({ action: 'pos', ...at(0, 0) });
    assert.equal((await s.phone.g()).strays[0].why, 'moved');
    const near = async (place) => { await h.phone.post({ action: 'pos', ...place }); return (await h.phone.g()).me[0].near; };
    const real = await near(at(-80, 0));
    for (const n of [-150, 0, 300]) assert.equal(await near(at(n, 0, 100)), real);
    // a phone that always says "not precise" chooses its place once, too: moving it on paper tells nothing about the seekers
    const w = await room(), { hiders: [x] } = await hidden(w, [at(100, 0, 100)]);
    const seen = async (place) => { assert.equal((await x.phone.post({ action: 'pos', ...place })).status, 200); return (await x.phone.g()).me[0]; };
    const first = (await seen(at(100, 0, 100))).near;
    assert.equal(first, 3, 'an imprecise phone is told how near they are all the same');
    for (const n of [-150, 0, 300]) { const v = await seen(at(n, 0, 100)); assert.deepEqual([v.near, v.stray, v.spot], [first, null, null]); }
    assert.equal((await seen(at(-100, 0, 20))).near, 1, 'the first good position is the hiding place');
    assert.equal((await seen(at(300, 0, 100))).near, 1);
    const q = await room();
    await q.a.post({ action: 'start' });
    const g = q.game(), pid = g.order.find((p) => g.roles[p] === 'h');
    await q.of(pid).post({ action: 'pos', ...at(0, 0) });
    q.set(`pos.${pid}[3]`, Math.floor(Date.now() / 1000) - 200); q.set('ends_at', 1);
    await q.of(pid).g();
    await q.of(pid).post({ action: 'pos', ...at(200, 0) });
    assert.equal((await q.of(pid).g()).me[0].stray, null, 'the phone was locked while they ran');
});

test('a hider who gives up is on the side of the seekers; time over = who is still hidden wins', async () => {
    const r = await room({ hiders: 'half' }, 4);
    const { hiders: [h, h2], seekers: [s] } = await hidden(r, [at(100, 50), at(0, -200)]);
    await h.act('caught');
    const g = await h.phone.g();
    assert.equal(g.me[0].found, true); assert.ok(g.team.length); assert.ok(!('code' in g.me[0]));
    assert.ok(!r.game().pos[h.pid], 'the position of who was found is not kept');
    assert.equal((await h.phone.post({ action: 'pos', ...at(0, 0) })).status, 403, 'nor taken any more');
    assert.equal((await s.act('ask', { kind: 'radar', r: 100, target: h.pid })).json.error, 'bad_target');
    r.set('ends_at', 1);
    const end = await s.phone.g();
    assert.equal(end.result.reason, 'time'); assert.deepEqual(end.result.winners, [h2.pid]);
    assert.deepEqual(end.result.rows.map((x) => x.p), [h2.pid, h.pid]);
    assert.deepEqual(end.spots.map((x) => x.p).sort(), [h.pid, h2.pid].sort(), 'at the end the places are shown');
});

test('out of the area or moving when it is not allowed: shown while it lasts, with the doubt of the GPS', async () => {
    const r = await room();
    const { hiders: [h], seekers: [s] } = await hidden(r, [at(350, 0)]);
    const strays = async (place) => { await h.phone.post({ action: 'pos', ...place }); return [(await s.phone.g()).strays.map((x) => x.why).join(), (await h.phone.g()).me[0].stray]; };
    assert.deepEqual(await strays(at(390, 0)), ['', null]);
    assert.deepEqual(await strays(at(410, 0, 30)), ['', null], 'it may be inside');
    assert.deepEqual(await strays(at(450, 0)), ['out', 'out']);
    assert.deepEqual(await strays(at(200, 0)), ['moved', 'moved']);
    assert.deepEqual(await strays(at(350, 5)), ['', null], 'back: hidden again');
    const q = await room({ move: true });
    const { hiders: [m], seekers: [t] } = await hidden(q, [at(350, 0)]);
    await m.phone.post({ action: 'pos', ...at(0, 0) });
    assert.deepEqual((await t.phone.g()).strays, []);
    const w = await room();
    await w.a.post({ action: 'start' });
    const pid = w.game().order.find((p) => w.game().roles[p] === 'h');
    assert.equal((await w.of(pid).post({ action: 'hidden', player_id: pid })).json.error, 'no_gps');
    assert.equal((await w.of(pid).post({ action: 'hidden', player_id: pid, ...at(900, 0) })).json.error, 'out_of_area');
});

test('a position is not a new state for the room, and only the last one is kept', async () => {
    const r = await room();
    const { seekers: [s] } = await hidden(r);
    const v = (await r.a.state()).version;
    for (let i = 0; i < 4; i++) assert.deepEqual((await s.phone.post({ action: 'pos', ...at(i * 10, 0) })).json, { success: true });
    assert.equal((await r.a.state()).version, v);
    assert.equal(r.game().pos[s.pid].length, 4);
});

test('at the end nothing of the positions is left: ten minutes for the hiding places, an hour for a match nobody came back to', async () => {
    const r = await room();
    await hidden(r);
    await r.a.post({ action: 'end' });
    let g = r.game();
    assert.deepEqual([g.pos, g.spot, g.codes], [[], [], []]); assert.equal(g.spots.length, 1);
    assert.ok(!JSON.stringify(g.clues).includes('"c"'));
    r.set('wipe_at', 1);
    assert.equal((await r.a.g()).spots, null);
    g = r.game();
    assert.equal(g.rules.lat, null);
    const q = await room();
    await hidden(q);
    const old = (n, x = q) => { const t = Math.floor(Date.now() / 1000) - n; site.db('UPDATE nascondino_games SET updated_at = ? WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [t, x.code]); site.db('UPDATE spia_rooms SET updated_at = ? WHERE code = ?', [t, x.code]); };
    const wipe = () => +execFileSync('php', ['-r', 'chdir($argv[1]); foreach (["database", "spia_lib", "profilo_lib", "nascondino_lib"] as $f) require_once "public/api/$f.php"; echo nascondinoWipe(getDbConnection());', site.root]).toString();
    old(3000); assert.equal(wipe(), 0);
    old(3700); assert.equal(wipe(), 1); assert.equal(wipe(), 0);
    g = q.game();
    assert.equal(g.status, 'ended'); assert.deepEqual([g.pos, g.spot, g.spots, g.rules.lat], [[], [], null, null]);
    assert.equal((await q.a.state()).settings.lat, null, 'the middle of the area may be somebody\'s home');
    const e = await room();   // over, and all the phones gone: nobody asks for the state again
    await hidden(e);
    await e.a.post({ action: 'end' });
    assert.equal(wipe(), 0);
    e.set('wipe_at', 1);
    assert.equal(wipe(), 1); assert.equal(e.game().spots, null);
    assert.equal((await e.a.state()).settings.lat, HOME[0], 'the room is still in use: the area stays for the next match');
    const never = await room();   // a room where no match ever started
    old(3700, never); old(3700, e); wipe();
    for (const x of [never, e]) assert.equal((await x.a.state()).settings.lat, null);
});

test('leaving: the last seeker or the last hider closes the match; the host can start the search before the time', async () => {
    const r = await room();
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    assert.equal((await r.phones[1].post({ action: 'next' })).status, 403);
    assert.equal((await r.a.post({ action: 'next' })).json.nascondino.phase, 'seek');
    const g = r.game(), h = g.order.find((p) => g.roles[p] === 'h');
    const other = r.phones.find((p) => p !== r.of(h));
    await r.of(h).post({ action: 'leave' });
    assert.equal((await other.g()).result.reason, 'too_few');
    const q = await room();
    await q.a.post({ action: 'start' });
    q.set('ends_at', 1);
    assert.equal((await q.a.g()).phase, 'seek', 'the time to hide is over');
});

test('the admin LIVE view says who hides, not where; the profile counts the match; the room goes with its table', async () => {
    const r = await room();
    const ada = await new Client(site).init();
    await ada.register('hide_ada'); await ada.login('hide_ada');
    const p = new Phone(ada);
    await p.post({ action: 'join', code: r.code }); await p.post({ action: 'player_add', name: 'Ada' });
    r.phones.push(p); r.ids.push((await r.a.state()).players.at(-1).id);
    const { hiders: [h] } = await hidden(r);
    const admin = await makeAdmin(site, 'hide_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.equal(live.nascondino.roles[h.pid], 'h');
    assert.ok(!JSON.stringify(live).includes('45.18'), 'nor where the area is');
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /nascondinoCard/);
    await h.act('caught');
    assert.equal((await r.a.g()).status, 'ended');
    assert.deepEqual(site.db("SELECT played, won FROM room_months WHERE game = 'nascondino'"), [{ played: 1, won: h.pid === r.ids.at(-1) ? 0 : 1 }]);
    const id = site.db('SELECT id FROM spia_rooms WHERE code = ?', [r.code])[0].id;
    for (const x of r.phones) await x.post({ action: 'leave' });
    assert.equal(site.db('SELECT COUNT(*) AS n FROM nascondino_games WHERE room_id = ?', [id])[0].n, 0);
});

test('the map pictures: only for a phone of this game, kept, nothing about the visitor goes out', async () => {
    const r = await room({}, 1);
    const [z, x, y] = [15, 17217, 11746];
    seen = [];
    const t = await r.a.c.get(`/api/mappa.php?z=${z}&x=${x}&y=${y}`, { headers: { ...r.a.h(), 'User-Agent': 'SecretBrowser/9', 'X-Forwarded-For': '203.0.113.9' } });
    assert.equal(t.status, 200); assert.equal(t.headers.get('content-type'), 'image/png');
    assert.equal(seen.length, 1); assert.equal(seen[0].url, `/${z}/${x}/${y}.png`);
    assert.equal(seen[0].headers['user-agent'], 'TownHideAndSeek/1.0');
    assert.deepEqual(Object.keys(seen[0].headers).sort(), ['accept', 'host', 'user-agent']);
    assert.equal((await r.a.tile(z, x, y)).status, 200); assert.equal(seen.length, 1, 'the second time it is here already');
    const file = path.join(site.root, 'data', 'tmp', 'tiles', String(z), String(x), String(y));
    const [memo, ...rest] = fs.readFileSync(file, 'latin1').split('\n');
    assert.ok(JSON.parse(memo).until > Date.now() / 1000 + 6 * 86400, 'at least seven days, whatever a shorter max-age says');
    const age = () => fs.writeFileSync(file, [JSON.stringify({ ...JSON.parse(memo), until: 1 }), ...rest].join('\n'), 'latin1');
    age();
    assert.equal((await r.a.tile(z, x, y)).status, 200); assert.equal(seen[1].headers['if-none-match'], '"abc"', 'an old picture is asked for again only if it changed');
    age(); mode = 'down';
    assert.equal((await r.a.tile(z, x, y)).status, 200, 'their server is down: the old picture');
    assert.equal((await r.a.tile(z, x, y + 1)).status, 502);
    mode = 'junk';
    assert.equal((await r.a.tile(z, x, y + 2)).status, 502, 'not a picture');
    mode = 'ok';
    const n = seen.length, down = path.join(site.root, 'data', 'tmp', 'tiles', 'down');
    fs.writeFileSync(down, '');
    assert.equal((await r.a.tile(z, x, y + 3)).status, 502); assert.equal(seen.length, n, 'a server that does not answer is left alone for a while');
    fs.utimesSync(down, 1, 1);
    assert.equal((await r.a.tile(z, x, y + 3)).status, 200);
    site.db("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) INSERT INTO rate_limits (bucket, ts) SELECT b.bucket, ? FROM n, (SELECT DISTINCT bucket FROM rate_limits WHERE bucket LIKE 'map_new:%') b", [Math.floor(Date.now() / 1000)]);
    assert.equal((await r.a.tile(z, x, y + 4)).status, 502, 'one address does not use up the map of everybody');
    for (const [a, b, c] of [[19, 1, 1], [5, 1, 1], [15, 40000, 1], [15, -1, 1], [15, '1/../2', 1]]) assert.equal((await r.a.tile(a, b, c)).status, 400);
    assert.equal((await new Client(site).get(`/api/mappa.php?z=${z}&x=${x}&y=${y}`)).status, 403);
    const other = await Phone.fresh();
    await other.post({ action: 'create', game: 'bomba', players: ['X'] });
    assert.equal((await other.tile(z, x, y)).status, 403, 'a room of another game has no map');
});

test('translations: the five languages have the same keys and every key the game uses exists', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'nascondino', 'texts.js'), 'utf8'), { window: { SpiaI18n: { strings: dict } } });
    const keys = Object.keys(dict.en);
    const placeholders = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    for (const l of LANGS) for (const k of keys) { assert.ok(String(dict[l][k] || '').trim(), `${l}.${k} is empty`); assert.equal(placeholders(dict[l][k]), placeholders(dict.en[k]), `${l}.${k} placeholders`); }
    const js = fs.readFileSync(path.join(ROOT, 'public', 'js', 'nascondino', 'game.js'), 'utf8');
    for (const m of js.matchAll(/'(hs_[a-z0-9_]+)'/g)) assert.ok(m[1].endsWith('_') || m[1] === 'hs_q' ? keys.some((k) => k.startsWith(m[1])) : keys.includes(m[1]), 'unknown key ' + m[1]);
    for (const m of fs.readFileSync(path.join(ROOT, 'public', 'js', 'spia', 'app.js'), 'utf8').matchAll(/'(hs_\w+)'/g)) assert.ok(keys.includes(m[1]) || keys.includes('help_' + m[1]), m[1]);
    const lib = fs.readFileSync(path.join(ROOT, 'public', 'api', 'nascondino_lib.php'), 'utf8');
    for (let i = 0; i < +lib.match(/NASCONDINO_QUESTIONS = (\d+)/)[1]; i++) assert.ok(keys.includes('hs_q' + i), 'question ' + i);
    for (const k of ['found', 'time', 'host_ended', 'too_few']) assert.ok(keys.includes('hs_reason_' + k), k);
    const shared = ['host_only', 'not_now', 'round_running', 'no_round', 'not_your_player', 'not_your_turn', 'you_are_out', 'bad_target', 'bad_answer', 'out', 'moved'];
    for (const m of lib.matchAll(/return '([a-z_]+)'/g)) assert.ok(keys.includes('err_' + m[1]) || shared.includes(m[1]), 'no text for error ' + m[1]);
});

test('the page is served with its files, may ask for the position, texts go in with textContent, and the game is listed', async () => {
    for (const f of ['game', 'mappa']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.onclick\s*=/.test(fs.readFileSync(path.join(ROOT, 'public', 'js', 'nascondino', f + '.js'), 'utf8')), f);
    const res = await fetch(`${site.base}/pages/nascondino.php`), html = await res.text();
    assert.match(res.headers.get('permissions-policy'), /geolocation=\(self\)/);
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const m of html.matchAll(/(?:src|href)="(\.\.\/[^"]+)"/g)) assert.equal((await fetch(`${site.base}/pages/${m[1]}`)).status, 200, m[1]);
    assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('nascondino.php') && (await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/nascondino.php'));
});
