// tests/parola-classifica.test.js — public streak leaderboard of "Parola del giorno" (api/parola_top.php)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, Client } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const day = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000);
const stats = (streak, best, last, lastWin = true) => ({ played: best + 1, won: best, streak, best, last, lastWin, dist: [0, 1, 1, 0, 0, 0] });
async function save(name, s) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* no table yet */ }
    const c = new Client(site); assert.equal((await c.register(name)).status, 200);
    assert.equal((await c.post('/api/parola.php', { stats: s, daily: { day, guesses: [], over: false } })).json.success, true);
}

const post = async (c, st) => (await c.post('/api/parola.php', { stats: st, daily: { day, guesses: [], over: false } })).json.success;
const top = async () => (await new Client(site).get('/api/parola_top.php')).json;

test('public; only what the server saw counts: a client claiming streak 99999 starts at 1', async () => {
    await save('pt_a', stats(99999, 99999, day));
    await save('pt_loss', stats(0, 2, day, false));
    const g = new Client(site); await g.init();
    const j = (await g.get('/api/parola_top.php')).json;
    assert.deepEqual(j.current, [{ name: 'pt_a', streak: 1 }]);
    assert.deepEqual(j.best, [{ name: 'pt_a', best: 1 }]);
    assert.equal((await g.post('/api/parola_top.php', {})).status, 405);
});

test('two days in a row make 2, a loss or a skipped day resets', async () => {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* none */ }
    const c = new Client(site); await c.register('pt_seq');
    assert.ok(await post(c, stats(1, 1, day - 1)));      // yesterday won
    assert.ok(await post(c, stats(2, 2, day)));          // today won
    let r = (await top()).current.find((x) => x.name === 'pt_seq');
    assert.equal(r.streak, 2);
    // the same day again changes nothing
    assert.ok(await post(c, stats(50, 50, day)));
    assert.equal((await top()).current.find((x) => x.name === 'pt_seq').streak, 2);
    // a player whose first seen win is today, after a gap in the server's view, restarts at 1
    const d = new Client(site); await d.register('pt_gap');
    assert.ok(await post(d, stats(1, 1, day - 1)));
    site.db("UPDATE parola_stats SET stats = REPLACE(stats, '\"day\":' || ?, '\"day\":' || ?) WHERE user_id = (SELECT id FROM accounts WHERE username = 'pt_gap')", [day - 1, day - 5]);
    assert.ok(await post(d, stats(9, 9, day)));
    assert.equal((await top()).current.find((x) => x.name === 'pt_gap').streak, 1);
});
