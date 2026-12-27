// tests/missioni.test.js — "Secret Missions" rooms: the bank, who may read what, done / found out / swap, the accusations, the votes, the phones that stay
// in a pocket for hours, who arrives and who leaves, the missions written in the room, the bill, LIVE, the texts, and an evening in the browser
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { startSite, Client, makeAdmin } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'missioni-q.json'), 'utf8'));
const now = () => Math.floor(Date.now() / 1000);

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

/** n players, one for each phone; the first phone is the host's. */
async function room(n = 4, settings = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'missioni', players: ['P1'], settings })).json.code;
    const phones = [a], ids = (await a.state()).players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const r = {
        a, phones, ids, code, start: () => a.post({ action: 'start' }), view: async (i = 0) => (await phones[i].state()).missioni, me: async (i) => (await r.view(i)).me,
        game: () => JSON.parse(site.db(`SELECT state FROM missioni_games WHERE ${where}`, [code])[0].state),
        set: (patch) => site.db(`UPDATE missioni_games SET state = ? WHERE ${where}`, [JSON.stringify({ ...r.game(), ...patch }), code]),
        /** Gives player i mission number m of the bank, about player t. */
        give: (i, m, t = null) => { const g = r.game(); g.hand[ids[i]] = { ...g.hand[ids[i]], m, x: null, t: t === null ? null : ids[t], k: BANK[m][1] }; r.set({ hand: g.hand }); },
        join: async (name) => { const p = await Phone.fresh(); await p.post({ action: 'join', code }); const j = await p.post({ action: 'player_add', name }); if (j.status !== 200) return j; phones.push(p); ids.push((await a.state()).players.find((x) => x.name === name).id); return p; },
        do: async (i, action, more = {}) => phones[i].post({ action, n: r.game().hand[ids[i]]?.n, ...more }),
        ok: async (...x) => { const v = await r.do(...x); assert.equal(v.status, 200, v.text); return v.json; },
        no: async (error, ...x) => { const v = await r.do(...x); assert.notEqual(v.status, 200); assert.equal(v.json.error, error); },
        points: () => r.ids.map((id) => r.game().scores[id]),
    };
    for (let i = 2; i <= n; i++) await r.join('P' + i);
    return r;
}
const about = BANK.findIndex((q) => q[2].includes('{p}')), open = BANK.findIndex((q) => !q[2].includes('{p}'));

test('the bank: at least 150, all kinds, short, in five languages, none twice, the person named in all five or in none', () => {
    assert.ok(BANK.length >= 150);
    for (const q of BANK) {
        assert.equal(q.length, 7);
        assert.ok([0, 1, 2].includes(q[0]) && 'wgtcrd'.includes(q[1]), q[3]);
        const texts = q.slice(2);
        assert.ok(texts.every((x) => x.length > 8 && x.length <= 110 && x === x.trim() && !/[<>;]/.test(x)), q[3]);
        assert.equal(new Set(texts.map((x) => x.includes('{p}'))).size, 1, q[3]);
        assert.ok(texts.every((x) => !/\{(?!p\})/.test(x)), q[3]);
    }
    for (let l = 2; l < 7; l++) assert.equal(new Set(BANK.map((q) => q[l].toLowerCase())).size, BANK.length);
    for (const level of [0, 1, 2]) assert.ok(BANK.filter((q) => q[0] === level).length >= 40);
});

test('the levels: only those chosen, one at least; never two of the same kind in a row, never a mission twice before the deck is over', async () => {
    const r = await room(3, { calm: false, awkward: true, adult: false });
    await r.start();
    const seen = Object.values(r.game().hand).map((h) => h.m);
    for (let i = 0, last = r.game().hand[r.ids[0]]; i < 40; i++) {
        await r.ok(0, 'done');
        const h = r.game().hand[r.ids[0]];
        assert.notEqual(h.k, last.k); if (h.t && last.t) assert.notEqual(h.t, last.t);
        seen.push(h.m); last = h;
    }
    assert.equal(new Set(seen).size, seen.length);
    assert.ok(seen.every((m) => BANK[m][0] === 1));
    await r.a.post({ action: 'end' });
    await r.a.post({ action: 'settings', settings: { calm: false, awkward: false, adult: false, hours: 7 } });
    assert.deepEqual((await r.a.state()).settings, { calm: true, awkward: false, adult: false, hours: 0 });
});

test('a mission is on one phone only: the others receive the same, byte for byte, whatever it is, and whatever people wrote for the room', async () => {
    const r = await room(4);
    await r.start();
    const raw = async (i) => JSON.stringify({ ...(await r.phones[i].state()), now: 0 });
    r.give(1, about, 0);
    const before = [await raw(0), await raw(2), await raw(3)], mine = await raw(1);
    const other = BANK.findIndex((q, i) => i > about && q[2].includes('{p}'));
    r.give(1, other, 2);
    assert.deepEqual([await raw(0), await raw(2), await raw(3)], before);
    assert.notEqual(await raw(1), mine);
    assert.deepEqual([(await r.me(1)).q, (await r.me(1)).t], [BANK[other].slice(2), r.ids[2]]);
    await r.ok(2, 'own_add', { text: 'say  hello <b>now</b>' });
    for (const i of [0, 1, 3]) { const s = await r.phones[i].state(); assert.ok(!JSON.stringify(s).includes('hello')); assert.deepEqual(s.own, { n: 1, mine: [] }); }
    assert.equal((await r.phones[2].state()).own.mine[0].text, 'say hello <b>now</b>');
    // an accusation is between the two of them
    await r.ok(3, 'accuse', { target: r.ids[0], text: 'secret idea' });
    for (const i of [1, 2]) assert.ok(!(await raw(i)).includes('secret idea'));
    assert.equal((await r.me(0)).accused[0].text, 'secret idea');
    assert.equal((await r.me(3)).accusing[0].to, r.ids[0]);
    assert.ok(!(await raw(3)).includes(JSON.stringify((await r.me(0)).q)));
    const v = await r.view(1);
    assert.deepEqual([v.log, v.left, v.result], [[], [], null]);
});

test('done, found out, swap: the points, the next mission at once, and a second tap does nothing', async () => {
    const r = await room(4);
    await r.start();
    r.give(0, about, 1);
    const n = (await r.me(0)).n;
    await r.ok(0, 'done');
    assert.deepEqual(r.points(), [2, 0, 0, 0]);
    assert.notEqual((await r.me(0)).n, n);
    await r.ok(0, 'done', { n });
    assert.deepEqual([r.points(), r.game().log.length], [[2, 0, 0, 0], 1]);
    const f = (await r.me(1)).feed[0];   // who it was done to is told which mission it was
    assert.deepEqual([f.e, f.p, f.to, f.q], ['done', r.ids[0], r.ids[1], BANK[about].slice(2)]);
    assert.deepEqual((await r.me(2)).feed, []);
    // a mission about anybody: with whom it worked is said, or with nobody in particular
    r.give(2, open); await r.ok(2, 'done', { target: r.ids[3] });
    assert.equal((await r.me(3)).feed[0].p, r.ids[2]);
    r.give(2, open); await r.no('bad_target', 2, 'done', { target: r.ids[2] }); await r.ok(2, 'done', { target: 0 });
    assert.deepEqual(r.points(), [2, 0, 4, 0]);
    // found out: the point goes to who understood it
    await r.ok(3, 'caught', { target: r.ids[1] }); await r.ok(3, 'caught', { target: 0 });
    assert.deepEqual(r.points(), [2, 1, 4, 0]);
    assert.deepEqual((await r.me(1)).feed.map((x) => x.e), ['caught', 'done']);
    for (let i = 3; i > 0; i--) { assert.equal((await r.me(3)).swaps, i); await r.ok(3, 'swap'); }
    await r.no('no_swaps', 3, 'swap');
});

test('an accusation: yes = a point and a new mission; no = ten minutes; it is answered before the mission can be closed; the lie comes out at the end', async () => {
    const r = await room(4);
    await r.start();
    r.give(0, about, 1);
    await r.no('text_empty', 2, 'accuse', { target: r.ids[0], text: ' ' });
    await r.no('bad_target', 2, 'accuse', { target: r.ids[2], text: 'me' });
    await r.ok(2, 'accuse', { target: r.ids[0], text: 'you make people talk' });
    await r.no('already_accused', 2, 'accuse', { target: r.ids[0], text: 'again' });
    for (const a of ['done', 'caught', 'swap']) await r.no('answer_first', 0, a);
    const id = (await r.me(0)).accused[0].id;
    await r.ok(1, 'answer', { id, yes: true });   // not theirs to answer
    assert.deepEqual(r.points(), [0, 0, 0, 0]);
    await r.ok(0, 'answer', { id, yes: false });
    const said = (await r.me(2)).feed[0];
    assert.deepEqual([said.e, said.text, said.q], ['denied', 'you make people talk', undefined], 'the no does not tell the mission');
    await r.no('accuse_wait', 2, 'accuse', { target: r.ids[0], text: 'again' });
    await r.ok(3, 'accuse', { target: r.ids[0], text: 'words' });
    const g = r.game(); g.wait = {}; r.set(g);
    await r.ok(2, 'accuse', { target: r.ids[0], text: 'it is a word' });
    const me = await r.me(0);
    await r.ok(0, 'answer', { id: me.accused[1].id, yes: true });
    assert.deepEqual(r.points(), [0, 0, 1, 0]);
    assert.deepEqual([(await r.me(0)).accused, (await r.me(0)).n > me.n], [[], true], 'the other accusation was about a mission that is over');
    await r.ok(3, 'accuse', { target: r.ids[1], text: 'never answered' });
    await r.a.post({ action: 'end' });
    const v = await r.view(3), lie = v.log.find((x) => x.e === 'denied');
    assert.deepEqual([lie.p, lie.by, lie.q], [r.ids[0], r.ids[2], BANK[about].slice(2)]);
    assert.deepEqual(v.log.map((x) => x.e), ['denied', 'caught', 'silent']);
});

test('who it was done to says no: the others vote; most of them against = no points, a tie = it counts', async () => {
    const r = await room(4);
    await r.start();
    const done = async () => { r.give(0, about, 1); await r.ok(0, 'done'); return (await r.me(1)).feed[0].id; };
    let id = await done();
    await r.no('bad_target', 2, 'contest', { id });
    await r.ok(1, 'contest', { id });
    assert.deepEqual([(await r.me(2)).judge.map((x) => x.id), (await r.me(0)).judge, (await r.me(1)).judge], [[id], [], []]);
    await r.no('bad_target', 0, 'judge', { id, ok: true });
    await r.ok(2, 'judge', { id, ok: false });
    assert.deepEqual([(await r.me(2)).judge, r.points()[0]], [[], 2]);
    await r.ok(3, 'judge', { id, ok: false });
    assert.equal(r.points()[0], 0);
    assert.equal((await r.me(0)).feed[0].st, 'void');
    await r.ok(1, 'contest', { id });   // once only
    assert.equal(r.points()[0], 0);
    id = await done(); await r.ok(1, 'contest', { id }); await r.ok(2, 'judge', { id, ok: false }); await r.ok(3, 'judge', { id, ok: true });
    assert.deepEqual([r.points()[0], (await r.me(0)).feed[0].st], [2, 'kept']);
    // still open at the end: only the votes there are
    id = await done(); await r.ok(1, 'contest', { id }); await r.ok(2, 'judge', { id, ok: false });
    await r.a.post({ action: 'end' });
    const v = await r.view(0);
    assert.deepEqual([v.result.rows[0], v.log.map((x) => x.st)], [{ p: r.ids[0], pts: 2 }, ['void', 'kept', 'void']]);
});

test('the bill: the ranking, everything done and by whom, what was left; the profile counts a match only if something happened; again with other missions', async () => {
    const r = await room(3);
    assert.equal((await r.phones[1].post({ action: 'start' })).json.error, 'host_only');
    await r.start();
    assert.equal((await r.phones[1].post({ action: 'end' })).json.error, 'host_only');
    await r.a.post({ action: 'end' });
    assert.deepEqual([(await r.view(1)).result.reason, (await r.view(1)).result.winners], ['host_ended', []]);
    const first = Object.values(r.game().hand).map((x) => x.m);
    await r.start();
    assert.ok(Object.values(r.game().hand).every((x) => !first.includes(x.m)));
    r.give(1, about, 0); await r.ok(1, 'done');
    await r.a.post({ action: 'end' });
    const v = await r.view(2);
    assert.deepEqual([v.status, v.result.reason, v.result.winners, v.log.length, v.left.length, v.me], ['ended', 'done', [r.ids[1]], 1, 3, null]);
    assert.deepEqual(v.left.map((x) => x.q.length), [5, 5, 5]);
    await r.no('not_now', 1, 'done');
});

test('hours with the phone in a pocket: the mission is still there, the host stays the host, the room lives three days, the time closes the match', async () => {
    const r = await room(4, { hours: 2 });
    await r.start();
    const m = (await r.me(2)).q, back = (sec) => site.db('UPDATE spia_devices SET last_seen = last_seen - ? WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [sec, r.code]);
    back(7000);
    assert.deepEqual((await r.me(2)).q, m);
    assert.equal((await r.a.state()).is_host, true, 'two hours away');
    back(11000); await r.phones[1].state();
    assert.equal((await r.phones[1].state()).is_host, true, 'three hours: somebody has to be able to end it');
    const age = (days) => site.db('UPDATE spia_rooms SET updated_at = ? WHERE code = ?', [now() - days * 86400, r.code]);
    const prune = () => execFileSync('php', ['-r', `require '${site.root}/public/api/database.php'; require_once '${site.root}/public/api/spia_lib.php'; spiaPruneRooms(getDbConnection());`], { cwd: site.root, encoding: 'utf8' });
    age(2); prune();
    assert.deepEqual((await r.me(2)).q, m, 'the next day too');
    r.set({ ends: now() - 1 });
    assert.equal((await r.view(3)).result.reason, 'time');
    age(3.1); prune();
    assert.equal(site.db('SELECT COUNT(*) AS n FROM spia_rooms WHERE code = ?', [r.code])[0].n, 0);
});

test('one player for each phone, twelve at most; nobody can take the player of a phone that sleeps', async () => {
    const r = await room(2);
    assert.equal((await r.start()).json.error, 'need_players_missioni');
    assert.equal((await r.a.post({ action: 'player_add', name: 'Q' })).json.error, 'one_each_missioni');
    for (let i = 3; i <= 12; i++) await r.join('P' + i);
    assert.equal((await r.join('P13')).json.error, 'too_many_missioni');
    await r.start();
    site.db('UPDATE spia_devices SET last_seen = last_seen - 600 WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [r.code]);
    const dev = (await r.a.state()).devices.find((d) => d.players.includes(r.ids[3])).id;
    assert.equal((await r.a.post({ action: 'take', device_id: dev })).json.error, 'one_each_missioni');
    const hunted = {}; for (const h of Object.values(r.game().hand)) if (h.t) hunted[h.t] = (hunted[h.t] || 0) + 1;
    assert.ok(Math.max(...Object.values(hunted)) <= 2, 'the missions are not all about the same person');
});

test('who arrives gets a mission; who leaves stays on the bill and the missions about them find somebody else; fewer than three = the end', async () => {
    const r = await room(3);
    await r.start();
    await r.join('Late');
    assert.ok((await r.me(3)).q);
    r.give(1, about, 0); await r.ok(1, 'done');
    r.give(0, about, 1); r.give(2, about, 1);
    await r.ok(1, 'accuse', { target: r.ids[0], text: 'x' });
    await r.phones[1].post({ action: 'leave' });
    let v = await r.view(0);
    assert.deepEqual([v.active.includes(r.ids[1]), v.me.accused, v.names[r.ids[1]]], [false, [], 'P2']);
    for (const i of [0, 2]) assert.notEqual((await r.me(i)).t, r.ids[1]);
    assert.equal((await r.a.post({ action: 'exclude', player_id: r.ids[1] })).json.error, 'bad_target');
    await r.a.post({ action: 'exclude', player_id: r.ids[3] });
    v = await r.view(0);
    assert.deepEqual([v.status, v.result.reason, v.result.winners], ['ended', 'too_few', []]);
    assert.deepEqual(v.result.rows[0], { p: r.ids[1], pts: 2 }, 'whoever left is on the bill, not among the winners');
});

test('missions written in the room: they go to somebody else, once, as they were written; ten each; they can be taken back', async () => {
    const r = await room(3);
    assert.equal((await r.phones[1].post({ action: 'own_add', text: '' })).json.error, 'text_empty');
    for (let i = 0; i < 10; i++) await r.phones[1].post({ action: 'own_add', text: 'mine ' + i });
    assert.equal((await r.phones[1].post({ action: 'own_add', text: 'one more' })).json.error, 'too_many_own');
    const own = (await r.phones[1].state()).own.mine;
    await r.phones[0].post({ action: 'own_remove', id: own[0].id });   // of somebody else: nothing
    await r.phones[1].post({ action: 'own_remove', id: own[1].id });
    assert.equal((await r.phones[1].state()).own.n, 9);
    await r.start();
    const got = [];
    for (let i = 0; i < 60; i++) for (const k of [0, 1]) { const q = (await r.me(k)).q; if (typeof q === 'string') { assert.equal(k, 0); got.push(q); } await r.ok(k, 'caught', { target: 0 }); }
    assert.ok(got.length > 3 && new Set(got).size === got.length, String(got));
});

test('the admin LIVE view shows the missions, a visitor cannot open it', async () => {
    const r = await room(3);
    await r.start();
    const admin = await makeAdmin(site, 'boss');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.deepEqual(live.missioni.hand[r.ids[1]].q, (await r.me(1)).q);
    assert.notEqual((await new Client(site).get('/api/spia.php?action=live')).status, 200);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /missioniCard/);
});

test('the texts: every key of the screens in five languages, every refusal has its words, the name goes into the mission', () => {
    const own = fs.readFileSync(path.join(ROOT, 'public/js/missioni/game.js'), 'utf8'), js = own + fs.readFileSync(path.join(ROOT, 'public/js/spia/app.js'), 'utf8');
    const ctx = vm.createContext({ window: { SpiaI18n: { strings: {} } } });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js/missioni/texts.js'), 'utf8'), ctx);
    const S = ctx.window.SpiaI18n.strings, keys = Object.keys(S.it), holes = (x) => (x.match(/\{\w+\}/g) || []).sort().join();
    for (const l of ['en', 'es', 'fr', 'de']) { assert.deepEqual(Object.keys(S[l]), keys); for (const k of keys) assert.ok(S[l][k] && holes(S[l][k]) === holes(S.it[k]), l + ' ' + k); }
    const topics = ['basics', 'buttons', 'accuse', 'contest', 'pocket', 'fair', 'host', 'settings'];
    for (const [, k] of js.matchAll(/'((?:intro_)?mi_\w+)'/g)) if (!k.endsWith('_') && !topics.includes(k.slice(3))) assert.ok(keys.includes(k), k);
    for (const k of topics) assert.ok(keys.includes('help_mi_' + k) && keys.includes(`help_mi_${k}_t`), k);
    const lib = fs.readFileSync(path.join(ROOT, 'public/api/missioni_lib.php'), 'utf8'), common = fs.readFileSync(path.join(ROOT, 'public/js/spia/i18n.js'), 'utf8');
    for (const [, e] of lib.matchAll(/(?:return|\?|:) '([a-z]+_[a-z_]+)'/g)) assert.ok(keys.includes('err_' + e) || common.includes(`err_${e}:`), e);
    assert.ok(!/innerHTML/.test(own));
    const fill = (q, lang, who) => ctx.window.MissioniFill(q, lang, who).map((p) => p.t).join('');
    for (const [, , ...q] of BANK) for (const l of ['it', 'en', 'es', 'fr', 'de']) assert.ok(!fill(q, l, 'Anna').includes('{'), q[0]);
    assert.equal(fill(['', '', '', 'Parle de {p}'], 'fr', 'Élodie'), 'Parle d’Élodie');
    assert.equal(fill('written {p} here', 'it', 'Anna'), 'written {p} here');
});

const pw = (() => { try { return require('playwright'); } catch (e) { return null; } })();
test('an evening in the browser: the mission shows only while the card is held, done, an accusation, the phone closed and opened again, the bill', { skip: !pw && 'playwright is not here' }, async () => {
    site.db('DELETE FROM rate_limits');
    const b = await pw.chromium.launch(), errors = [];
    try {
        const phone = async (url) => {
            const p = await (await b.newContext({ viewport: { width: 360, height: 700 }, locale: 'it-IT', reducedMotion: 'reduce' })).newPage();
            p.setDefaultTimeout(15000); p.on('pageerror', (e) => errors.push(e.message));
            await p.goto(site.base + '/pages/missioni.html?lang=it' + url);
            return p;
        };
        const name = async (p, n) => {
            await p.waitForSelector('#add-player');
            await p.evaluate(() => [...document.querySelectorAll('.modal button')].find((x) => x.textContent === 'Salta')?.click());
            await p.fill('#add-player', n); await p.press('#add-player', 'Enter'); await p.waitForSelector('#my-players');
        };
        const a = await phone(''); await a.click('.lobby-actions .btn.primary'); await name(a, 'Ada');
        assert.equal(await a.locator('#add-player').count(), 0, 'one player for each phone');
        const code = await a.textContent('.chip.code'), [c, d] = [await phone('&room=' + code), await phone('&room=' + code)];
        for (const [p, n] of [[c, 'Ciro'], [d, '<b>Dea</b>']]) { if (await p.locator('#join-code').count()) { await p.fill('#join-code', code); await p.press('#join-code', 'Enter'); } await name(p, n); }
        await a.click('.bottom-bar .btn.primary:enabled'); await a.waitForSelector('.card');
        const text = a.locator('.mi-mission'), before = await text.textContent();
        assert.equal(await text.isVisible(), false);
        await a.focus('.card'); await a.keyboard.down('Enter'); await text.waitFor({ state: 'visible' }); await a.keyboard.up('Enter'); await text.waitFor({ state: 'hidden' });
        const done = async (p) => { await p.click('.mi > .btn.primary'); await p.click('.modal .btn.primary, .mi-names .btn >> nth=0'); };
        await done(a);
        await a.waitForFunction((x) => document.querySelector('.mi-mission')?.textContent !== x, before);
        // Ciro thinks he knows Ada's mission; the back arrow closes the small screen without leaving the room
        await c.waitForSelector('.card'); await c.click('.mi-crowd button:has-text("Ada")'); await c.click('.back-btn'); await c.waitForSelector('.card');
        await c.click('.mi-crowd button:has-text("Ada")'); await c.fill('#mi-acc', 'Vuoi <i>farmi ridere</i>'); await c.press('#mi-acc', 'Enter'); await c.waitForSelector('.card');
        const now = await a.locator('.mi-mission').textContent();
        await a.reload(); await a.waitForSelector('.mi-ask');   // the phone was closed: same room, same mission, the accusation waits
        assert.equal(await a.locator('.mi-mission').textContent(), now);
        assert.equal(await a.locator('.mi-ask blockquote').textContent(), 'Vuoi <i>farmi ridere</i>');
        await a.click('.mi-ask .btn:has-text("No")'); await a.waitForSelector('.mi-ask', { state: 'detached' });
        assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await a.click('.mi-end'); await a.click('.modal .btn.primary'); await a.waitForSelector('.mi-bill');
        const bill = await a.textContent('.mi-bill');
        assert.ok(bill.includes('Ciro diceva: «Vuoi <i>farmi ridere</i>». Risposta: no.') && bill.includes(now) && bill.includes(before) && bill.includes('<b>Dea</b>'));
        assert.equal(await a.locator('.mi-account').first().locator('.mi-sum b').textContent(), '2');
        await d.waitForSelector('.mi-bill');
        assert.deepEqual(errors, []);
    } finally { await b.close(); }
});
