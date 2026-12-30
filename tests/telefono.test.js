// tests/telefono.test.js — "Broken telephone" rooms: who gets which page, what stays secret until the reading, empty pages, the clock, leaving,
// hearts and the winner, the host's tools, the drawings and who may ask for them, the bank, the texts and a match in three browsers
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { startSite, Client, makeAdmin } = require('./helpers');
const { encode } = require('../public/js/disegna/tela.js');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'telefono-q.json'), 'utf8'));
const LINE = (x) => [[1, 1, 1, encode([[x, x], [x + 20, x + 9], [900, 300]])]];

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
    async g() { return (await this.state()).telefono; }
    async drawing(id) { return this.c.get('/api/spia.php?action=page&id=' + id, { headers: this.h() }); }
    /** Does the task of this step: a sentence with the name of the player in it, or a line. */
    async work(text) {
        const g = await this.g();
        if (!g.task) return null;
        return this.post({ action: 'page', player_id: g.me, step: g.step, ...(g.task.kind === 'draw' ? { ops: LINE(g.me % 500) } : { text: text || `page ${g.step} of ${g.me}` }) });
    }
}
async function room(settings = {}, n = 3) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh();
    const code = (await a.post({ action: 'create', game: 'telefono', players: ['P1'], settings })).json.code;
    const phones = [a];
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    const ids = (await a.state()).players.map((p) => p.id);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const game = () => JSON.parse(site.db(`SELECT state FROM telefono_games WHERE ${where}`, [code])[0].state);
    const setGame = (change) => { const g = game(); change(g); site.db(`UPDATE telefono_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]); };
    return { a, phones, code, ids, game, setGame, of: (pid) => phones[ids.indexOf(pid)] };
}
const everybody = async (r) => { for (const p of r.phones) assert.equal((await p.work()).status, 200); };

test('settings are cleaned; three to twelve players, one phone each; only the host starts', async () => {
    const r = await room({ steps: 5, time: '60' }, 2);
    assert.deepEqual((await r.a.state()).settings, { steps: 6, time: 90 });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'need_players_telefono');
    await r.a.post({ action: 'player_add', name: 'P3' });
    assert.equal((await r.a.post({ action: 'start' })).json.error, 'one_phone_each');
    assert.equal((await r.phones[1].post({ action: 'start' })).status, 403);
    assert.deepEqual((await r.a.post({ action: 'settings', settings: { steps: 4, time: 0 } })).json.settings, { steps: 4, time: 0 });
});

test('five players, four pages: every chain goes to a different player at every step, and each sees only the page before', async () => {
    const r = await room({ steps: 4 }, 5);
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    for (let step = 0; step < 4; step++) {
        const before = r.game();
        for (const [i, p] of r.phones.entries()) {
            const s = await p.state(), g = s.telefono, id = r.ids[i];
            assert.equal(g.step, step);
            assert.equal(g.task.kind, ['write', 'draw', 'describe', 'draw'][step]);
            assert.deepEqual([g.pages, g.chains], [[], null]);
            const chain = before.chains[(before.order.indexOf(id) - step + 5) % 5];
            assert.ok(!chain.some((x) => x.p === id), 'never the same chain twice');
            const last = chain.at(-1);
            if (step === 0) assert.ok(g.task.page === null && g.task.ideas.length === 3 && g.task.ideas.every((x) => x.length === 5));
            else assert.equal(last.k === 'text' ? g.task.page.t : g.task.page.d, last.k === 'text' ? last.t : last.d);
            const said = JSON.stringify(s);
            for (const c of before.chains) for (const x of c) if (x !== last && x.t) assert.ok(!said.includes(x.t), 'a page of somebody else');
            // the drawings: only the one to describe
            for (const x of before.chains.flat()) if (x.d) assert.equal((await p.drawing(x.d)).status, x === last ? 200 : 404);
        }
        const [one] = r.phones;
        assert.equal((await one.post({ action: 'page', player_id: r.ids[1], step, text: 'x' })).json.error, 'not_your_player');
        assert.equal((await one.post({ action: 'page', player_id: r.ids[0], step: step + 1, text: 'x' })).json.error, 'not_now');
        await everybody(r);
    }
    const g = r.game();
    assert.equal(g.phase, 'show');
    assert.ok(g.chains.every((c) => c.length === 4 && new Set(c.map((x) => x.p)).size === 4));
});

test('what is sent is checked: an empty sentence, strange strokes, twice the same page', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    const page = (more, step = 0) => r.a.post({ action: 'page', player_id: r.ids[0], step, ...more });
    for (const text of ['', '   ', ['x'], null]) assert.equal((await page({ text })).json.error, 'bad_answer');
    assert.equal((await page({ text: 'a\nb ' + 'x'.repeat(200) })).status, 200);
    assert.equal(r.game().chains.flat()[0].t.length, 90);
    assert.equal((await page({ text: 'again' })).json.error, 'not_now');
    for (const p of r.phones.slice(1)) await p.work();
    for (const ops of [undefined, [], 'x', [[1, 99, 1, '_AAAA']], [[1, 1, 1, '<svg>']], Array(601).fill([1, 1, 1, '_AAAA']), [[1, 1, 1, '_AAAA' + 'AA'.repeat(12000)]]]) assert.equal((await page({ ops }, 1)).json.error, 'bad_strokes');
    assert.equal((await page({ ops: Array(600).fill([1, 1, 1, '_AAAA']) }, 1)).status, 200);
});

test('time over: an idea instead of the first sentence, then empty pages; the next player works on the last real page', async () => {
    const r = await room({ time: 60 });
    await r.a.post({ action: 'start' });
    let g = r.game();
    const late = (s = 4) => r.setGame((x) => { x.ends_at = Date.now() / 1000 - s; });
    assert.ok(Math.abs(g.ends_at - Date.now() / 1000 - 30) < 3, 'half the time to write');
    late(1);
    assert.equal((await r.a.g()).step, 0, 'three seconds of grace for what the phones send at zero');
    assert.equal((await r.a.work('just in time')).status, 200);
    late();
    const first = await r.a.g();
    g = r.game();
    assert.equal(first.step, 1);
    assert.equal(g.chains.flat().filter((x) => x.t === 'just in time').length, 1);
    assert.equal(g.chains.flat().filter((x) => x.k === 'text' && x.q !== undefined).length, 2);
    assert.ok(Math.abs(g.ends_at - Date.now() / 1000 - 60) < 3);
    for (const p of r.phones) { const { task } = await p.g(); assert.ok(task.kind === 'draw' && (task.page.t === 'just in time' || BANK.some((b) => b[0] === task.page.tr[0]))); }
    late();
    for (const p of r.phones) assert.equal((await p.g()).task.kind, 'draw', 'nobody drew: the sentence is still the last real page');
    assert.ok(r.game().chains.every((c) => c[1].k === 'skip'));
});

test('no clock: the host goes on without waiting; a late press does nothing', async () => {
    const r = await room({ time: 0 });
    await r.a.post({ action: 'start' });
    assert.equal((await r.a.g()).left, null);
    await r.a.work();
    assert.equal((await r.phones[1].post({ action: 'next', at: 0 })).status, 403);
    await r.a.post({ action: 'next', at: 0 });
    assert.equal((await r.a.g()).step, 1);
    await r.a.post({ action: 'next', at: 0 });
    assert.equal((await r.a.g()).step, 1);
});

test('the reading: page by page, hearts, the host takes a page out, the winner; then everything can be read again', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    for (let i = 0; i < 3; i++) await everybody(r);
    let g = await r.a.g();
    assert.deepEqual([g.phase, g.at, g.pages.length, g.length, g.total], ['show', [0, 0], 1, 3, 3]);
    const chains = r.game().chains, [first, second] = chains[0];
    assert.equal(g.pages[0].t, first.t);
    assert.equal((await r.a.drawing(second.d)).status, 404, 'not read yet');
    const like = (pid, chain, n, on = true) => r.of(pid).post({ action: 'like', player_id: pid, chain, n, on });
    const [x, y] = r.ids.filter((id) => id !== first.p);
    assert.equal((await like(first.p, 0, 0)).json.error, 'bad_target', 'not to yourself');
    assert.equal((await like(x, 0, 1)).json.error, 'not_now');
    await like(x, 0, 0); await like(x, 0, 0); await like(y, 0, 0); await like(y, 0, 0, false);
    g = await r.of(x).g();
    assert.deepEqual([g.pages[0].n, g.pages[0].mine], [1, true]);
    assert.equal((await r.of(y).g()).pages[0].mine, false);
    await r.a.post({ action: 'next', at: [0, 0] });
    await r.a.post({ action: 'next', at: [0, 0] });
    assert.deepEqual((await r.a.g()).at, [0, 1]);
    assert.deepEqual((await r.phones[1].drawing(second.d)).json.ops, LINE(second.p % 500));
    assert.equal((await r.phones[1].post({ action: 'blank', chain: 0, n: 1 })).status, 403);
    await r.a.post({ action: 'blank', chain: 0, n: 1 });
    assert.equal((await r.phones[1].g()).pages[1].k, 'skip');
    assert.equal((await r.phones[1].drawing(second.d)).status, 404);
    r.setGame((s) => { s.next_at = 1; });
    assert.deepEqual((await r.a.g()).at, [0, 2], 'it goes on by itself');
    for (let at = [0, 2]; (g = await r.a.g()).phase === 'show'; at = g.at) await r.a.post({ action: 'next', at: g.at });
    assert.equal(g.result.reason, 'done');
    assert.deepEqual(g.result.winners, [first.p]);
    assert.equal(g.chains.flat().length, 9);
    assert.equal((await r.phones[2].drawing(chains[1][1].d)).status, 200);
    await r.a.post({ action: 'start' });
    assert.equal(site.db('SELECT COUNT(*) AS n FROM telefono_draws WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [r.code])[0].n, 0, 'a new match forgets the old drawings');
});

test('a player leaves: their pages are skipped, the others do not wait; below two the match stops; the room takes the drawings with it', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    await r.a.work(); await r.phones[1].work();
    await r.phones[2].post({ action: 'leave' });
    assert.equal((await r.a.g()).step, 1);
    await r.a.work(); await r.phones[1].work();
    assert.equal((await r.a.g()).step, 2);
    await r.phones[1].post({ action: 'leave' });
    assert.equal((await r.a.g()).result.reason, 'too_few');
    assert.ok(site.db('SELECT COUNT(*) AS n FROM telefono_draws')[0].n > 0);
    await r.a.post({ action: 'leave' });
    assert.equal(site.db('SELECT COUNT(*) AS n FROM telefono_draws WHERE room_id NOT IN (SELECT id FROM spia_rooms)')[0].n, 0);
});

test('a television gets a drawing only when it is read', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    const key = (await r.a.c.get('/api/spia.php?action=tv&code=' + r.code)).json.key;
    for (let i = 0; i < 3; i++) await everybody(r);
    const ask = (h) => r.a.c.get('/api/spia.php?action=page&id=' + r.game().chains[0][1].d, { headers: h });
    assert.equal((await ask({ 'X-Spia-Tv': key })).status, 404);
    await r.a.post({ action: 'next', at: [0, 0] });
    assert.equal((await ask({ 'X-Spia-Tv': key })).status, 200);
    assert.equal((await ask({})).status, 401);
});

test('the admin LIVE view has every chain, nobody else gets it', async () => {
    const r = await room();
    await r.a.post({ action: 'start' });
    await everybody(r);
    const admin = await makeAdmin(site, 'telefono_admin');
    const P = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code).telefono;
    assert.deepEqual(P.chains.map((c) => c[0].t), r.game().chains.map((c) => c[0].t)); assert.ok(P.chains[0][0].t);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /telefonoCard\(room, title\)\)/);
    assert.equal((await r.a.c.get('/api/spia.php?action=live')).status, 400);
});

test('the bank: enough ideas for twelve, five languages, short enough, no doubles; every text used exists in five languages', () => {
    assert.ok(BANK.length >= 36);
    for (const row of BANK) assert.ok(row.length === 5 && row.every((s) => s.trim() === s && s.length > 5 && s.length <= 90), row[0]);
    for (let i = 0; i < 5; i++) assert.equal(new Set(BANK.map((row) => row[i])).size, BANK.length);
    const strings = { it: {}, en: {}, es: {}, fr: {}, de: {} }, read = (f) => fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8');
    for (const f of ['disegna/texts.js', 'telefono/texts.js']) vm.runInNewContext(read(f), { window: { SpiaI18n: { strings } } });
    const js = read('telefono/game.js');
    const used = [...js.matchAll(/'((?:tf|di)_[a-z_0-9]+)'/g)].map((m) => m[1]).filter((k) => !k.endsWith('_'));
    assert.ok(used.length > 40);
    for (const l of Object.keys(strings)) for (const k of [...used, 'tf_set_steps_d', 'tf_set_time_d', 'di_reason_too_few']) assert.ok(strings[l][k], l + ' ' + k);
    for (const k of Object.keys(strings.en)) for (const l of Object.keys(strings)) assert.equal((strings[l][k].match(/\{\w\}/g) || []).sort().join(), (strings.en[k].match(/\{\w\}/g) || []).sort().join(), l + ' ' + k);
});

test('three browsers play a match: write, draw with the finger, describe, read, hearts, the chains at the end', { skip: !chromium }, async () => {
    const r = await room({ time: 0 });
    const browser = await chromium.launch();
    try {
        const pages = [];
        for (const p of r.phones) {
            const c = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'en-GB' }), page = await c.newPage();
            page.errors = [];
            page.on('pageerror', (e) => page.errors.push(e.message));
            await c.addInitScript((tk) => { localStorage.setItem('telefono_token', JSON.stringify(tk)); localStorage.setItem('telefono_mode', '"online"'); localStorage.setItem('spia_lang', '"en"'); }, p.token);
            await page.goto(site.base + '/pages/telefono.html?lang=en');
            pages.push(page);
        }
        await r.a.post({ action: 'start' });
        for (const [i, p] of pages.entries()) { await p.locator('#tf-text').fill('sentence number ' + i); await p.getByRole('button', { name: 'Pass it on' }).click(); }
        for (const p of pages) {
            const sheet = p.locator('canvas.tela');
            await sheet.scrollIntoViewIfNeeded();
            await p.getByRole('button', { name: 'Pass it on' }).click();
            await p.getByText('The sheet is empty.').waitFor();
            const b = await sheet.boundingBox();
            await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 150, b.y + 90, { steps: 5 }); await p.mouse.up();
            await p.getByRole('button', { name: 'Pass it on' }).click();
        }
        for (const [i, p] of pages.entries()) {
            await p.locator('.tf-sheet svg path').waitFor();
            await p.getByRole('button', { name: 'Pass it on' }).waitFor();
            assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing wider than the phone');
            await p.locator('#tf-text').fill('I see ' + i);
            await p.locator('#tf-text').press('Enter');
        }
        await pages[0].getByRole('button', { name: 'Next page' }).click();
        await pages[0].locator('.tf-page.draw svg path').waitFor();
        await pages[0].getByRole('button', { name: 'Next page' }).click();
        await pages[0].getByRole('button', { name: 'Next chain' }).waitFor();
        const author = r.game().chains[0][0].p, fan = pages[r.ids.findIndex((id) => id !== author)];
        await fan.locator('.tf-page').nth(2).waitFor();
        await fan.locator('.tf-page').first().locator('button.tf-heart').click();
        await fan.locator('.tf-heart[aria-pressed="true"]').waitFor();
        for (let i = 0; i < 30 && r.game().phase === 'show'; i++) {   // a click before the page has the new state counts for nothing
            const at = String(r.game().at);
            await pages[0].locator('.tf > .btn.primary').click();
            for (let k = 0; k < 15 && String(r.game().at) === at && r.game().phase === 'show'; k++) await new Promise((ok) => setTimeout(ok, 100));
        }
        await pages[1].locator('.tf-past summary').first().click();
        await pages[1].locator('.tf-past[open] svg path').waitFor();
        assert.deepEqual(r.game().result.winners, [author]);
        for (const p of pages) assert.deepEqual(p.errors, []);
    } finally { await browser.close(); }
});
