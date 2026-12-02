// tests/poker-sale.test.js — poker rooms: lobby list, private codes, unknown room, bots filling and stepping aside, split-pot stats
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { startSite, Client } = require('./helpers');

let site, alice, bob, carl;
const form = (c, q, fields = {}) => fetch(`${site.base}/api/poker.php?${q}`, { method: 'POST', body: new URLSearchParams(fields),
    headers: { Cookie: c.cookieHeader(), 'X-CSRF-Token': c.csrf } }).then(async (r) => ({ status: r.status, json: await r.json() }));

test.before(async () => {
    site = await startSite();
    alice = new Client(site); await alice.register('ps_alice');
    bob = new Client(site); await bob.register('ps_bob');
    carl = new Client(site); await carl.register('ps_carl');
});
test.after(() => site.stop());

test('lobby: public rooms are listed, private ones (with a generated code) are not; an unknown code is a 404', async () => {
    assert.equal((await form(alice, 'action=create_room', { room_name: 'open-room', bot_count: '2' })).json.success, true);
    const priv = (await form(alice, 'action=create_room', { room_name: 'secret-room', bot_count: '1', private: '1' })).json;
    assert.match(priv.room_id, /^secret-room-[0-9a-f]{6}$/);
    assert.match(priv.room_code, /^[A-Z2-9]{5}$/, 'a private room gets a random code');
    const list = (await alice.get('/api/poker.php?action=rooms')).json;
    const ids = list.rooms.map((r) => r.id);
    assert.ok(ids.includes('open-room') && !ids.includes(priv.room_id));
    assert.equal(list.rooms.find((r) => r.id === 'open-room').bots, 2);
    const viaCode = (await alice.get('/api/poker.php?action=state&table_id=' + priv.room_code.toLowerCase())).json;
    assert.equal(viaCode.table.id, priv.room_id);
    assert.equal((await alice.get('/api/poker.php?action=state&table_id=secret-room')).status, 404, 'the name alone does not open it');
    const nope = await alice.get('/api/poker.php?action=state&table_id=NOPE99');
    assert.equal(nope.status, 404);
    assert.equal(nope.json.code, 'not_found');
});

test('write actions need the CSRF token', async () => {
    const r = await fetch(`${site.base}/api/poker.php?action=join&table_id=open-room`, { method: 'POST', headers: { Cookie: alice.cookieHeader() } });
    assert.equal(r.status, 403);
});

test('bots fill the table up to the room setting and step aside when people join; a leaver\'s seat goes back to a bot', async () => {
    await form(alice, 'action=create_room', { room_name: 'bot-room', bot_count: '3' });
    const seats = () => site.db("SELECT is_bot FROM poker_players WHERE table_id = 'bot-room'");
    await form(alice, 'action=join&table_id=bot-room');
    assert.equal(seats().filter((s) => s.is_bot).length, 3, 'one person, three bots');
    await form(bob, 'action=join&table_id=bot-room');
    let s = seats();
    assert.equal(s.length, 4);
    assert.equal(s.filter((x) => !x.is_bot).length, 2, 'the full table made room for the second person');
    await form(carl, 'action=join&table_id=bot-room');
    assert.equal(seats().filter((x) => !x.is_bot).length, 3);
    await form(carl, 'action=leave&table_id=bot-room');
    s = seats();
    assert.equal(s.length, 4);
    assert.equal(s.filter((x) => x.is_bot).length, 2, 'two people, so two bots again');
});

test('a split pot credits every winner with a win and an equal share', async () => {
    const ids = Object.fromEntries(site.db('SELECT id, username FROM accounts').map((r) => [r.username, r.id]));
    const rows = [
        { id: 1, user_id: ids.ps_alice, username: 'ps_alice', is_bot: 0 },
        { id: 2, user_id: ids.ps_bob, username: 'ps_bob', is_bot: 0 },
        { id: 3, user_id: ids.ps_carl, username: 'ps_carl', is_bot: 0 },
    ];
    const script = 'require $argv[1]; $db = new PDO("sqlite:" . $argv[2]); $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);'
        + ' $p = json_decode($argv[3], true); recordHandResult($db, $p, $p[0], 300, [$p[0], $p[1]]);';
    execFileSync('php', ['-r', script, path.join(site.root, 'public', 'api', 'poker_stats.php'),
        path.join(site.root, 'data', 'vector_uplink.sqlite'), JSON.stringify(rows)]);
    const st = Object.fromEntries(site.db('SELECT username, hands_played, hands_won, chips_won FROM poker_stats').map((r) => [r.username, r]));
    assert.deepEqual([st.ps_alice.hands_won, st.ps_alice.chips_won], [1, 150]);
    assert.deepEqual([st.ps_bob.hands_won, st.ps_bob.chips_won], [1, 150], 'the second winner is credited too, not only the first');
    assert.deepEqual([st.ps_carl.hands_won, st.ps_carl.chips_won], [0, 0]);
});

test('the poker page is served in both languages with every asset stamped, listed in the sitemap, and the desktop has no poker window any more', async () => {
    const en = await new Client(site).get('/pages/poker.php?lang=en');
    assert.equal(en.status, 200);
    assert.match(en.text, /id="pk-lobby"/);
    assert.match(en.text, /Public rooms/);
    for (const f of ['css/poker.css', 'js/poker.js', 'js/csrf.js']) assert.match(en.text, new RegExp(`${f.replace('.', '\\.')}\\?v=\\d+`), f + ' has a stamp');
    assert.match((await new Client(site).get('/pages/poker.php?lang=it')).text, /Stanze pubbliche/);
    assert.match(await fetch(`${site.base}/sitemap.php`).then((r) => r.text()), /\/pages\/poker\.php/);
    const desk = (await new Client(site).get('/desktop.php')).text;
    assert.ok(!desk.includes('win-poker') && !desk.includes('poker-btn'));
});
