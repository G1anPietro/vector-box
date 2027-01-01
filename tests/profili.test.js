// tests/profili.test.js — profiles, achievements and "your year": who may see what, a hidden profile is the same as none, the matches of the rooms
// are counted once and only for a real match, achievements are given once and never for numbers the browser sends, export and erasure, indexes
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');

let site, ada, bea, carl;
const uid = (name) => site.db('SELECT id FROM accounts WHERE username = ?', [name])[0].id;
const settings = (c, vis, books = false, opts) => c.post('/api/profilo.php', { action: 'settings', vis, books }, opts);
const check = async (c) => (await c.post('/api/profilo.php', { action: 'check' })).json.new.map((a) => a.id);
const page = (c, name) => c.get('/pages/profilo.php?lang=en' + (name ? '&u=' + encodeURIComponent(name) : ''));
const months = (name) => site.db('SELECT game, played, won FROM room_months WHERE user_id = ? ORDER BY game', [uid(name)]);

/** Runs PHP code with api/profilo_lib.php loaded from the copy of the site; $argv[2..] = args. Returns the JSON it prints. */
const php = (code, ...args) => JSON.parse(execFileSync('php', ['-r', 'require $argv[1] . "/public/api/spia_lib.php"; foreach (PARTY_GAMES as $x) require_once $argv[1] . "/public/api/{$x}_lib.php"; $db = getDbConnection(); ' + code,
    site.root, ...args.map(String)], { cwd: site.root }).toString());

test.before(async () => {
    site = await startSite();
    ada = new Client(site); await ada.register('pr_ada');
    bea = new Client(site); await bea.register('pr_bea');
    carl = new Client(site); await carl.register('pr_carl');
});
test.after(() => site.stop());

/** A phone in a room of the quiz: `client` may be signed in or a guest. */
async function phone(client, body) {
    const r = await client.post('/api/spia.php', body);
    const headers = { 'X-Spia-Device': r.json.token };
    return { code: r.json.code, post: (b) => client.post('/api/spia.php', b, { headers }), state: async () => (await client.get('/api/spia.php?action=state', { headers })).json };
}
/** Plays a quiz of one question: the first player answers right, the others wrong. `hosts` = [[client, [names]], ...]; the first is the host. */
async function quiz(phones, { stop = false } = {}) {
    site.db('DELETE FROM rate_limits');
    const ps = [];
    for (const [c, names] of phones) {
        const p = await phone(c, ps.length ? { action: 'join', code: ps[0].code } : { action: 'create', game: 'quizlive', players: [] });
        for (const name of names) await p.post({ action: 'player_add', name });
        ps.push(p);
    }
    await ps[0].post({ action: 'set_questions', questions: [{ q: 'Two plus two?', o: ['3', '4'], r: 1 }] });
    assert.equal((await ps[0].post({ action: 'start' })).status, 200);
    const s = await ps[0].state(), ids = Object.fromEntries(s.players.map((p) => [p.name, p.id]));
    const right = JSON.parse(site.db('SELECT state FROM quizlive_games WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [ps[0].code])[0].state).qs[0];
    const good = right.right ?? right.r;
    if (stop) { await ps[0].post({ action: 'end' }); return ps; }
    let first = true;
    for (let i = 0; i < phones.length; i++) for (const n of phones[i][1]) { await ps[i].post({ action: 'answer', player_id: ids[n], choice: first ? good : 1 - good }); first = false; }
    for (let i = 0; i < 4 && (await ps[0].state()).quizlive.status !== 'ended'; i++) await ps[0].post({ action: 'next' });
    assert.equal((await ps[0].state()).quizlive.status, 'ended');
    await ps[1].state(); await ps[0].state();   // more polls after the end change nothing
    return ps;
}

test('api: login, CSRF, method and values', async () => {
    const guest = await new Client(site).init();
    assert.equal((await settings(guest, 'users')).status, 401);
    assert.equal((await guest.post('/api/profilo.php', { action: 'check' })).status, 401);
    assert.equal((await settings(ada, 'users', false, { csrf: false })).status, 403);
    assert.equal((await ada.get('/api/profilo.php')).status, 405);
    assert.equal((await settings(ada, 'everybody')).status, 400);
    assert.equal((await ada.post('/api/profilo.php', { action: 'settings', vis: 'users', books: 'yes' })).status, 400);
    assert.equal((await ada.post('/api/profilo.php', { action: 'nope' })).status, 400);
    assert.equal(site.db('SELECT profile_vis AS v FROM accounts WHERE username = ?', ['pr_ada'])[0].v, '', 'nothing changed');
});

test('visibility: basic at the start, everything only after a yes, hidden = does not exist', async () => {
    site.db('DELETE FROM rate_limits');
    const a = uid('pr_ada'), now = Math.floor(Date.now() / 1000);
    site.db("UPDATE accounts SET bio = 'bio of ada <b>', email = 'ada@example.org' WHERE id = ?", [a]);
    site.db("INSERT INTO poker_stats (user_id, username, hands_played, hands_won, chips_won, biggest_pot) VALUES (?, 'pr_ada', 4321, 1, 10, 10)", [a]);
    site.db("INSERT INTO reading_progress (user_id, book_id, cfi_or_page, percentage) VALUES (?, 1, 'x', 100)", [a]);
    site.db("INSERT INTO game_scores (user_id, game, variant, score, created_at) VALUES (?, 'tetris', '', 98765, ?)", [a, now]);
    site.db('INSERT INTO quiz_answers (user_id, doc_id, q_index, class_id, choice, correct, answered_at) SELECT ?, 1, value, 1, 0, 1, ? FROM generate_series(1, 12)'.replace('generate_series(1, 12)', "json_each('[1,2,3,4,5,6,7,8,9,10,11,12]')"), [a, now]);

    assert.equal((await new Client(site).get('/pages/profilo.php?u=pr_ada')).status, 302, 'a guest goes to the login');
    const basic = await page(bea, 'pr_ada');
    assert.equal(basic.status, 200);
    assert.match(basic.text, /bio of ada &lt;b&gt;/);
    for (const secret of ['4321', '98765', 'Achievements', 'Books finished', 'ada@example.org']) assert.ok(!basic.text.includes(secret), secret);

    const own = await page(ada);
    for (const x of ['4321', '98765', 'Books finished', 'Revision done', 'Who sees my profile']) assert.ok(own.text.includes(x), x);
    assert.ok(!own.text.includes('ada@example.org'));

    assert.equal((await settings(ada, 'users')).status, 200);
    let full = (await page(bea, 'pr_ada')).text;
    for (const x of ['4321', '98765', 'The pot is yours']) assert.ok(full.includes(x), x);
    for (const x of ['Books finished', 'Revision done', 'ada@example.org', 'Who sees my profile', '<time']) assert.ok(!full.includes(x), 'not for the others: ' + x);
    await settings(ada, 'users', true);
    assert.ok((await page(bea, 'pr_ada')).text.includes('Books finished'));

    await settings(ada, 'none', true);
    const strip = (r) => r.text.replaceAll('pr_ada', 'X').replaceAll('pr_nobody', 'X');
    const hidden = await page(bea, 'pr_ada'), missing = await page(bea, 'pr_nobody');
    assert.equal(hidden.status, 404);
    assert.equal(missing.status, 404);
    assert.equal(strip(hidden), strip(missing));
    const who = (c, n) => c.get('/api/get_user_profile.php?username=' + n);
    assert.equal((await who(bea, 'pr_ada')).status, 404);
    assert.equal(strip(await who(bea, 'pr_ada')), strip(await who(bea, 'pr_nobody')));
    assert.equal((await who(ada, 'pr_ada')).status, 200, 'the owner still sees it');
    assert.equal((await page(ada)).status, 200);

    await settings(ada, 'users');
    site.db('UPDATE accounts SET is_banned = 1 WHERE id = ?', [a]);
    assert.equal((await page(bea, 'pr_ada')).status, 404, 'banned');
    site.db('UPDATE accounts SET is_banned = 0 WHERE id = ?', [a]);
    assert.equal((await bea.get('/pages/profilo.php?u[]=x')).status, 200, 'an array is ignored: own profile');
});

test('rooms: a finished match counts once per account, with the winner; guests are not stored', async () => {
    const guest = await new Client(site).init();
    await quiz([[ada, ['Ada']], [bea, ['Bea']], [guest, ['Guest']]]);
    assert.deepEqual(months('pr_ada'), [{ game: 'quizlive', played: 1, won: 1 }]);
    assert.deepEqual(months('pr_bea'), [{ game: 'quizlive', played: 1, won: 0 }]);
    assert.equal(site.db('SELECT COUNT(*) AS n FROM room_months')[0].n, 2);
    const s = await (await phone(ada, { action: 'create', game: 'quizlive' })).state();
    assert.ok(!JSON.stringify(s).includes('user_id'), 'the account is not told to the other phones');
});

test('rooms: a stopped match, two players on a phone and the same account in two windows do not count', async () => {
    const guest = await new Client(site).init(), again = new Client(site);
    await again.login('pr_carl');
    await quiz([[carl, ['C']], [guest, ['G']]], { stop: true });
    await quiz([[carl, ['C1', 'C2']], [guest, ['G']]]);
    await quiz([[carl, ['C']], [again, ['Me too']]]);
    assert.deepEqual(months('pr_carl'), []);
});

test('rooms: the spy game counts too', async () => {
    site.db('DELETE FROM rate_limits');
    const a = await phone(ada, { action: 'create', players: ['Ada'], settings: { spies: 1, show_count: true } });
    const others = [];
    for (const n of ['B', 'C', 'D']) { const p = await phone(await new Client(site).init(), { action: 'join', code: a.code }); await p.post({ action: 'player_add', name: n }); others.push(p); }
    await a.post({ action: 'start' });
    const spy = site.db('SELECT s.player_id AS p FROM spia_assign s JOIN spia_rooms r ON r.round_id = s.round_id WHERE r.code = ? AND s.is_spy = 1', [a.code])[0].p;
    const mine = (await a.state()).players.find((p) => p.name === 'Ada').id;
    await a.post({ action: 'vote_call' });
    const list = (await a.state()).players;
    for (const p of [a, ...others]) { const s = await p.state(), me = s.players.find((x) => x.device_id === s.device_id).id; await p.post({ action: 'vote', player_id: me, target: me === spy ? list.find((x) => x.id !== spy).id : spy }); }
    assert.deepEqual(months('pr_ada').find((g) => g.game === 'spia'), { game: 'spia', played: 1, won: spy === mine ? 0 : 1 });
});

test('winners: every room game says who won (teams, roles, standings)', () => {
    const r = php(`
        $db->exec('BEGIN');
        $dev = $db->prepare("INSERT INTO spia_devices (room_id, token_hash, joined_at, last_seen) VALUES (?, ?, 0, 0)");
        $pl = $db->prepare("INSERT INTO spia_players (room_id, device_id, name, created_at) VALUES (?, ?, ?, 0)");
        $out = [];
        foreach (PARTY_GAMES as $x) {
            $db->prepare("INSERT INTO spia_rooms (code, game, settings, created_at, updated_at) VALUES (?, ?, '{}', 0, 0)")->execute(["T$x", $x]);
            $rid = (int)$db->lastInsertId(); $dids = [];
            for ($i = 0; $i < 6; $i++) { $dev->execute([$rid, "$x$i"]); $dids[] = (int)$db->lastInsertId(); $pl->execute([$rid, end($dids), "P$i"]); }
            $db->exec("UPDATE spia_rooms SET host_device_id = $dids[0] WHERE id = $rid");
            $args = [$db, spiaRoom($db, $rid), ['id' => $dids[0]], true, [], 'start'];
            if ($x === 'cucu') $args[] = false;
            if ($x === 'quizlive') quizliveHandle(...array_replace($args, [4 => [], 5 => 'load_sample']));
            $res = ($x . 'Handle')(...$args);
            $g = ($x . 'Load')($db, $rid);
            $ids = roomPlayers($g ?? []);
            $p = $ids[0] ?? 0;
            $win = ['codenames' => 'r', 'mimo' => 0, 'navale' => 0, 'proibita' => 'A', 'undercover' => 'civilians', 'lupus' => 'village'][$x] ?? null;
            $g['result'] = $win !== null ? ['winner' => $win] : null;
            $out[$x] = ['start' => $res, 'n' => count($ids), 'teams' => $win === null ? null : roomWinners($x, $g), 'ids' => $ids];
        }
        $db->exec('ROLLBACK');
        $out['list'] = roomWinners('new', ['result' => ['winners' => [3, 4]]]);
        $out['bingo'] = roomWinners('bingo', ['result' => ['winners' => [5, 3, 4]]]);
        $out['one'] = roomWinners('new', ['result' => ['winner' => 7, 'rows' => [['p' => 1, 'pts' => 5]]]]);
        $out['draw'] = roomWinners('new', ['result' => ['winner' => null, 'rows' => [['p' => 1, 'pts' => 5]]]]);
        $out['rows'] = roomWinners('new', ['result' => ['rows' => [['p' => 1, 'pts' => 5], ['p' => 2, 'pts' => 5], ['p' => 3, 'pts' => 1]]]]);
        $out['none'] = roomWinners('new', ['result' => ['rows' => [['p' => 1, 'pts' => 0]]]]);
        echo json_encode($out);`);
    const { list, bingo, one, draw, rows, none, ...games } = r;
    assert.deepEqual(bingo, [5], 'up to the podium: only the first place is a win');
    assert.deepEqual([list, one, draw, rows, none], [[3, 4], [7], [], [1, 2], []]);
    const started = Object.entries(games).filter(([, g]) => g.start === true);   // Bingo wants its phrases first; a game for two may refuse six players
    assert.ok(started.length >= 22, 'only ' + started.length + ' games started');
    for (const [x, g] of started) {
        assert.ok(g.n >= 2, x + ' lists its players in order, in_game or teams');
        if (g.teams) { assert.ok(g.teams.length > 0 && g.teams.length < 6, x + ' winning side'); assert.ok(g.teams.every((p) => g.ids.includes(p)), x); }
    }
});

test('achievements: the list is complete and every condition exists', () => {
    const { list, numbers, icons } = php('echo json_encode(["list" => ACHIEVEMENTS, "numbers" => array_keys(profileNumbers($db, (int)$argv[2])), "icons" => array_keys(ACHIEVEMENT_ICONS)]);', uid('pr_ada'));
    assert.ok(Object.keys(list).length >= 25);
    for (const [id, a] of Object.entries(list)) {
        for (const l of ['it', 'en']) assert.ok(a[l].length === 2 && a[l].every((s) => s.length > 2), id + ' ' + l);
        assert.ok(icons.includes(a.icon), id + ' icon');
        assert.ok(a.min >= 1 && (numbers.includes(a.stat) || /^(played|won)_[a-z]+$/.test(a.stat)), id + ' stat');
    }
});

test('achievements: given once, also with several checks at the same time', async () => {
    site.db('DELETE FROM rate_limits');
    await bea.send('general', 'hello');
    const all = (await Promise.all([1, 2, 3, 4].map(() => check(bea)))).flat();
    assert.ok(all.includes('chat_1') && all.includes('room_1'));
    assert.equal(new Set(all).size, all.length, 'each one told once');
    assert.deepEqual(await check(bea), []);
    assert.ok(site.db("SELECT earned_at FROM achievements WHERE achievement = 'chat_1' AND user_id = ?", [uid('pr_bea')])[0].earned_at > 1e9);
});

test('achievements: numbers sent by the browser give none', async () => {
    const liar = new Client(site); await liar.register('pr_liar');
    const st = { played: 100, won: 100, streak: 100, best: 100, last: 1, lastWin: true, dist: [100, 0, 0, 0, 0, 0] };
    assert.equal((await liar.post('/api/parola.php', { stats: st, daily: { day: 1, guesses: ['abaco'], over: true } })).status, 200);
    assert.equal((await liar.post('/api/game_scores.php', { game: 'tetris', variant: '', score: 90000, duration_ms: 600000 })).status, 200);
    assert.equal((await liar.post('/api/records.php', { action: 'submit', game: 'botola', variant: 'hard', value: 99999 })).status, 200);
    site.db("INSERT INTO reading_log (user_id, day, seconds, pages) VALUES (?, '2026-12-01', 70000, 90000)", [uid('pr_liar')]);
    assert.deepEqual(await check(liar), []);
});

test('your year: the numbers of the year, an honest "from" where the site does not keep it all, nothing instead of zeros', async () => {
    const id = uid('pr_carl');
    const year = (now) => php('echo json_encode(yearOf($db, (int)$argv[2], (int)$argv[3]));', id, now);
    const dec = Date.UTC(2026, 11, 24, 12) / 1000, jan = Date.UTC(2027, 0, 20, 12) / 1000;
    const none = year(dec);
    assert.equal(none.year, 2026);
    assert.equal(none.few, true);
    for (const k of ['messages', 'rooms', 'records', 'reading', 'quiz', 'day']) assert.equal(none[k], null, k);
    const text = (await carl.get('/pages/anno.php?lang=en')).text;
    assert.match(text, /not much to tell/);
    assert.ok(!text.includes('id="pic"'));

    const msg = (at, n = 1, del = 0) => { for (let i = 0; i < n; i++) site.db("INSERT INTO transmissions (room_id, message, sender_ip, user_id, username, is_deleted, created_at) VALUES ('general', 'x', '', ?, 'pr_carl', ?, ?)", [id, del, at]); };
    msg('2025-12-31 22:30:00'); msg('2025-12-31 23:30:00');          // the second one is already 2026 in Italy
    msg('2026-01-10 10:00:00'); msg('2026-05-04 23:30:00', 3); msg('2026-05-05 10:00:00', 2); msg('2026-06-01 10:00:00', 4, 1);
    site.db('INSERT INTO quiz_answers (user_id, doc_id, q_index, class_id, choice, correct, answered_at) VALUES (?, 9, 1, 1, 0, 1, ?), (?, 9, 2, 1, 0, 0, ?)', [id, dec - 86400, id, dec - 86400]);
    site.db("INSERT INTO room_months (user_id, month, game, played, won) VALUES (?, '2026-12', 'dadi', 3, 1), (?, '2026-12', 'lupus', 2, 2), (?, '2025-12', 'lupus', 9, 9)", [id, id, id]);
    site.db("INSERT INTO reading_log (user_id, day, seconds, pages) VALUES (?, '2026-02-01', 3600, 40), (?, '2025-02-01', 3600, 500)", [id, id]);
    const y = year(dec);
    assert.deepEqual(y.messages, { n: 7, from: null }, 'deleted messages and last year are out');
    assert.deepEqual([y.day.day, y.day.n], ['2026-05-05', 5], 'days in Italian time');
    assert.deepEqual([y.rooms.played, y.rooms.won, y.rooms.top], [5, 3, 'dadi']);
    assert.ok(y.rooms.from, 'the count started during the year');
    assert.deepEqual([y.quiz.answers, y.quiz.right, y.reading.pages, y.reading.minutes, y.few], [2, 1, 40, 60, false]);
    const late = year(jan);
    assert.equal(late.year, 2026, 'in January the year that has just ended');
    assert.equal(late.messages.from, jan - 365 * 86400);
    assert.equal(late.messages.n, 5, 'what the retention deletes is not counted');
    assert.equal(year(Date.UTC(2027, 1, 2) / 1000).year, 2027);

    // the page shows the year of today (in January the one before): its own messages, so the test does not expire with the calendar
    const now = new Date(), y0 = now.getUTCFullYear() - (now.getUTCMonth() === 0 ? 1 : 0), day = now.getUTCMonth() === 0 ? `${y0}-12-20` : `${y0}-01-20`;
    msg(`${day} 10:00:00`, 8);
    const shown = year(Math.floor(now / 1000));
    const full = (await carl.get('/pages/anno.php?lang=en')).text;
    for (const x of ['id="pic"', `>${shown.messages.n}<`, `>20 ${day.slice(5, 7) === '12' ? 'December' : 'January'}<`, ...(shown.rooms?.from || shown.messages.from ? ['the site did not keep count before'] : [])]) assert.ok(full.includes(x), x);
    assert.equal((await new Client(site).get('/pages/anno.php')).status, 302);
    assert.ok(!(await bea.get('/pages/anno.php?lang=en&u=pr_carl')).text.includes('40 '), 'no way to ask for somebody else');
});

test('too many profiles in a minute: the page says so, not "private page"', async () => {
    let r;
    for (let i = 0; i <= 60; i++) r = await page(carl);
    site.db('DELETE FROM rate_limits');
    assert.equal(r.status, 429);
    assert.match(r.text, /<h1>Too many requests<\/h1>/);
});

test('the new queries use an index', () => {
    site.db('DELETE FROM sqlite_stat1');   // the statistics of a few rows (PRAGMA optimize) would prefer a scan
    const plan = (sql) => site.db('EXPLAIN QUERY PLAN ' + sql).map((r) => r.detail).join(' | ');
    for (const sql of ['SELECT COUNT(*) FROM transmissions WHERE user_id = 1 AND COALESCE(is_deleted, 0) = 0',
        "SELECT substr(created_at, 1, 13) h, COUNT(*) FROM transmissions WHERE user_id = 1 AND created_at >= '2026' AND created_at < '2027' GROUP BY h",
        'SELECT COUNT(*) FROM guestbook WHERE user_id = 1 AND is_deleted = 0', 'SELECT COUNT(*) FROM news_ideas WHERE user_id = 1',
        "SELECT COUNT(*) FROM dialect_words WHERE author_id = 1 AND status = 'approved'", 'SELECT SUM(correct) FROM quiz_answers WHERE user_id = 1',
        "SELECT game, SUM(played) FROM room_months WHERE user_id = 1 AND month >= '' GROUP BY game", 'SELECT * FROM achievements WHERE user_id = 1',
        'SELECT COUNT(*) FROM reading_progress WHERE user_id = 1', "SELECT SUM(pages) FROM reading_log WHERE user_id = 1 AND day >= '2026'"]) {
        const p = plan(sql);
        assert.match(p, /SEARCH/, sql);
        assert.ok(!/SCAN/.test(p), sql + ' -> ' + p);
    }
});

test('the names lead to the profile; export and erasure', async () => {
    const read = (f) => require('node:fs').readFileSync(path.join(site.root, 'public', f), 'utf8');
    for (const f of ['js/chat.js', 'js/arcade-scores.js', 'js/parola.js', 'js/poker.js']) assert.ok(read(f).includes('profilo.php?u='), f);
    const data = (await ada.get('/api/account_data.php?action=export')).json;
    assert.equal(data.account.profile_vis, 'users');
    assert.ok(data.room_matches.some((r) => r.game === 'quizlive') && data.achievements.length > 0);
    const id = uid('pr_ada');
    const r = await ada.post('/api/account_data.php', { action: 'delete', password: 'password123', delete_materials: true });
    assert.equal(r.status, 200);
    for (const t of ['room_months', 'achievements', 'spia_devices']) assert.equal(site.db(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`, [id])[0].n, 0, t);
});
