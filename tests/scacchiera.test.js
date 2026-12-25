// The chess page: the rules on the server against the ones of the page, whole games, Elo, review, openings, PGN, the bots, the matches between accounts.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), { execFileSync } = require('child_process');
const { startSite, Client } = require('./helpers');
const pub = (f) => require(path.join(__dirname, '../public', f));
const R = pub('js/scacchi-regole.js'), C = pub('js/scacchiera/conti.js'), A = pub('js/scacchiera/aperture.js'), B = pub('js/scacchiera/bot.js');

const php = (code, input) => execFileSync('php', ['-r', `require '${path.join(__dirname, '../public/api/scacchi_lib.php')}'; $in = json_decode(stream_get_contents(STDIN), true); ${code}`], { input: JSON.stringify(input || null), maxBuffer: 1 << 26 }).toString();

test('the rules in PHP and in JavaScript agree, move by move, on random games to the end', () => {
    let seed = 7;
    const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }, games = [];
    for (let i = 0; i < 30; i++) {
        const list = [], legal = [];
        let g = R.replay(null, []), end = null, quiet = 0;
        const seen = {}; seen[R.toFen(g.pos)] = 1;
        let pos = g.pos;
        while (!end && list.length < 220) {
            const all = R.moves(pos).map(R.text).sort();
            legal.push(all.join(' '));
            const m = R.parse(pos, all[rnd(all.length)]);
            quiet = pos.b[m.to] !== '' || pos.b[m.from].toLowerCase() === 'p' ? 0 : quiet + 1;
            list.push(R.text(m)); pos = R.play(pos, m); const k = R.toFen(pos); seen[k] = (seen[k] || 0) + 1;
            end = R.over({ pos, seen, quiet });
        }
        games.push({ list, legal, end });
    }
    const out = JSON.parse(php(`$out = []; foreach ($in as $g) { $c = chessNew(); $bad = null; $end = '';
        foreach ($g['list'] as $i => $m) { $l = array_keys(chessMoves($c)); sort($l, SORT_STRING); if (implode(' ', $l) !== $g['legal'][$i]) { $bad = $i; break; } $end = chessPlay($c, $m); }
        $out[] = [$bad, $end ?: null]; } echo json_encode($out);`, games));
    assert.deepEqual(out, games.map((g) => [null, g.end]));
    assert.ok(new Set(games.map((g) => g.end)).size > 1, 'different endings');
});

test('premoves: a piece can be sent wherever it could go, also over pieces that may be gone by then', () => {
    const go = (fen, from) => R.ahead(R.fromFen(fen), R.index(from)).map(R.name).sort().join(' ');
    assert.equal(go(R.START, 'e2'), 'd3 e3 e4 f3');
    assert.equal(go(R.START, 'g8'), 'e7 f6 h6');
    assert.ok(go(R.START, 'a1').split(' ').length === 14, 'a rook sees through the pieces');
    assert.ok(go(R.START, 'e1').includes('g1') && go(R.START, 'e1').includes('c1'), 'castling');
    assert.ok(!go('4k3/8/8/8/8/8/8/4K2R w - -', 'e1').includes('g1'), 'no castling once it is lost');
    // every legal move can also be prepared
    let pos = R.fromFen(R.START);
    for (let i = 0; i < 200; i++) { const all = R.moves(pos); if (!all.length) break; for (const m of all) assert.ok(R.ahead(pos, m.from).includes(m.to), R.toFen(pos) + ' ' + R.text(m)); pos = R.play(pos, all[(i * 7919) % all.length]); }
});

test('draws: stalemate, too few pieces, the same position three times, 50 moves', () => {
    const over = (fen, ...m) => R.over(R.replay(fen, m));
    assert.equal(over('7k/5Q2/8/6K1/8/8/8/8 w - -', 'g5g6'), 'stale');
    assert.equal(over('4k3/8/8/8/8/8/8/3BK3 w - -'), 'bare'); assert.equal(over('4k3/8/8/8/8/8/8/3RK3 w - -'), null); assert.equal(over('4k3/8/8/8/8/8/8/2NNK3 w - -'), null);
    const dance = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    assert.equal(over(null, ...dance), null); assert.equal(over(null, ...dance, ...dance), 'three');
    assert.equal(php(`$c = chessNew(); foreach ($in as $m) $e = chessPlay($c, $m); echo $e;`, [...dance, ...dance]), 'three');
    assert.equal(php(`$c = ['b' => str_replace('.', '.', 'k......K................................................R.......'), 'turn' => 'w', 'castle' => '', 'ep' => -1, 'quiet' => 99, 'moves' => [], 'seen' => []]; echo chessPlay($c, 'a1b1');`), 'fifty');
    assert.equal(php(`$c = chessNew(); echo json_encode([chessPlay($c, 'e2e5'), chessPlay($c, ''), chessPlay($c, 'e2e4')]);`), '[false,false,""]');
});

test('moves as players write them, FEN and PGN there and back', () => {
    const san = (fen, m) => R.san(R.fromFen(fen), R.parse(R.fromFen(fen), m));
    assert.equal(san('4k3/8/8/8/8/8/8/R3K2R w KQ -', 'e1g1'), 'O-O'); assert.equal(san('4k3/P7/8/8/8/8/8/4K3 w - -', 'a7a8q'), 'a8=Q+');
    assert.equal(san('4k3/8/8/8/8/8/8/R2RK3 w - -', 'a1b1'), 'Rab1'); assert.equal(san('4k3/8/8/R7/8/8/8/R3K3 w - -', 'a1a3'), 'R1a3'); assert.equal(san('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -', 'd1d8'), 'Rd8#');
    assert.equal(R.toFen(R.replay(null, ['e2e4']).pos).split(' ')[3], '-', 'nobody can take en passant');
    assert.equal(R.toFen(R.replay(null, ['e2e4', 'a7a6', 'e4e5', 'd7d5']).pos).split(' ')[3], 'd6');
    const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'];
    assert.deepEqual(C.read(C.pgn({ white: 'a"b', black: 'c', moves, result: '1-0' })), { fen: null, moves });
    assert.deepEqual(C.read('1. e4 {good [%clk 1]} e5 (1... c5 2. Nf3 (2. c3)) 2. Nf3! $1 *'), { fen: null, moves: ['e2e4', 'e7e5', 'g1f3'] });
    const fen = '4k3/8/8/8/8/8/8/R3K3 b Q -';
    assert.deepEqual(C.read(C.pgn({ white: 'a', black: 'b', fen, moves: ['e8d7', 'e1c1'] })), { fen, moves: ['e8d7', 'e1c1'] });
    for (const bad of ['', 'hello', '1. e4 e4', '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', 'P3k3/8/8/8/8/8/8/4K3 w - -']) assert.equal(C.read(bad), null, bad);
});

test('Elo: the same numbers on the page and on the server; the review of a game; the pieces taken', () => {
    const cases = [];
    for (const mine of [100, 800, 1500, 2400]) for (const other of [300, 1000, 3200]) for (const s of [0, 0.5, 1]) for (const n of [0, 10, 30]) cases.push([mine, other, s, n]);
    assert.deepEqual(JSON.parse(php('echo json_encode(array_map(fn($c) => chessElo($c[0], $c[1], (float)$c[2], $c[3]), $in));', cases)), cases.map((c) => C.elo(...c)));
    assert.ok(C.elo(1000, 1000, 1, 0) === 1030 && C.elo(1000, 1000, 1, 50) === 1010 && C.elo(100, 3000, 0, 0) === 100);
    assert.equal(C.win({ cp: 0 }), 50); assert.equal(C.win({ mate: -3 }), 0);
    const judged = [{ score: { cp: 30 }, best: 'e2e4' }, { score: { cp: 30 }, best: 'e7e5' }, { score: { cp: 900 }, best: 'd2d4' }];
    const r = C.review(['e2e4', 'g7g5'], judged, 0);
    assert.deepEqual(r.list.map((x) => x.grade), ['best', 'blunder']); assert.equal(r.white, 100); assert.ok(r.black < 40); assert.equal(r.counts.b.blunder, 1);
    judged.black = true;
    assert.deepEqual(C.review(['e2e4', 'g7g5'], judged, 1).list.map((x) => [x.white, x.grade]), [[false, 'book'], [true, 'great']]);
    const t = C.taken(R.fromFen('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQKBNR w KQkq -').b);
    assert.deepEqual([t.w, t.b, t.ahead], [['q'], ['P'], 8]);
    assert.equal(C.clock(61000), '1:01'); assert.equal(C.clock(9900), '0:09.9');
});

test('the openings are legal and have a name in both languages', () => {
    for (const o of A.all()) assert.ok(o.en && o.it && R.replay(null, o.moves), o.en);
    assert.equal(A.find(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'h7h6']).it, 'Partita italiana'); assert.equal(A.find(['a2a3']), null); assert.equal(A.find([]), null);
});

test('our bots: only legal moves, a mate in one is played, each one keeps its character', () => {
    for (const name of Object.keys(B.BOTS)) {
        const list = [];
        for (let i = 0; i < 12; i++) { const g = R.replay(null, list); if (R.over(g)) break; const m = B.think(R.toFen(g.pos), name, list.at(-1)); assert.ok(R.parse(g.pos, R.text(m)), name); list.push(R.text(m)); }
        assert.equal(B.think('7k/5Q2/6K1/8/8/8/8/8 b - -', name), null, 'no move left');
    }
    for (const name of ['cinghiale', 'tartaruga', 'professore']) for (let i = 0; i < 5; i++) assert.equal(R.text(B.think('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -', name)), 'd1d8', name);
    assert.equal(R.text(B.think('4k3/8/8/3q1p2/4P3/8/8/4K3 w - -', 'maiale')), 'e4d5', 'the piglet takes the biggest piece');
    assert.equal(R.text(B.think(R.toFen(R.replay(null, ['c2c4']).pos), 'specchio', 'c2c4')), 'c7c5', 'the mirror copies');
});

test('on the server', async (t) => {
    const site = await startSite({ DEMO_CLASS: 'false', GEOIP_AUTO: 'false' });
    try {
        const [a, b] = await Promise.all(['sc_anna', 'sc_bruno'].map(async (n) => { const x = new Client(site); await x.register(n); return x; }));
        const clean = () => { try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ } };
        const post = (who, body, o) => who.post('/api/partite.php', body, o), save = (who, data, o) => who.post('/api/scacchi.php', { data }, o), me = async (who) => (await who.get('/api/scacchi.php')).json;
        const start = async (clock = '') => {
            clean();
            const id = (await post(a, { action: 'new', kind: 'scacchi', to: 'sc_bruno', clock })).json.match.id, m = (await post(b, { action: 'accept', id })).json.match;
            const white = m.my_turn ? b : a;
            return { id, w: white, l: white === a ? b : a, m };
        };
        const go = async (g, ...moves) => { let r, i = 0; for (const m of moves) { r = await post(i++ % 2 ? g.l : g.w, { action: 'move', id: g.id, move: m }); assert.equal(r.status, 200, m + ' ' + r.text); } return r.json.match; };

        await t.test('the page is there, with its files and in the lists', async () => {
            const v = await new Client(site).init(), page = (await v.get('/pages/scacchiera.html')).text;
            for (const [, f] of page.matchAll(/(?:src|href)="\.\.\/((?:js|css|assets)\/[^"?]+)/g)) assert.equal((await v.get('/' + f)).status, 200, f);
            for (const f of ['bot.js']) assert.equal((await v.get('/js/scacchiera/' + f)).status, 200);
            assert.equal((await v.get('/js/stockfish/stockfish-19-lite-single.wasm')).status, 200);
            assert.match((await v.get('/pages/giochi.php')).text, /scacchiera\.html/); assert.match((await v.get('/sitemap.php')).text, /scacchiera\.html/);
        });
        await t.test('the numbers of the page are kept for their owner only', async () => {
            const text = JSON.stringify({ v: 1, n: 3, bot: { r: 912 } });
            assert.equal((await save(a, text)).status, 200); assert.equal((await me(a)).data, text); assert.equal((await me(b)).data, null);
            const guest = await new Client(site).init(), seen = await me(guest);
            assert.deepEqual([seen.logged, seen.data, seen.people], [false, null, null]); assert.equal((await save(guest, text)).status, 401);
            assert.equal((await save(a, text, { csrf: false })).status, 403);
            for (const bad of ['x', '{}', '[]', 5, JSON.stringify({ v: 1, x: 'y'.repeat(60000) })]) assert.equal((await save(a, bad)).status, 400);
            assert.equal((await me(a)).people.n, 0, 'the browser cannot write the Elo against people');
        });
        await t.test('a match: the turn, the legal moves, mate, the Elo of both, one time only', async () => {
            const g = await start();
            assert.equal((await post(g.l, { action: 'move', id: g.id, move: 'e7e5' })).json.code, 'not_your_turn');
            for (const bad of ['e2e5', 'x', 3, ['e2e4'], null]) assert.equal((await post(g.w, { action: 'move', id: g.id, move: bad })).json.code, 'bad_move');
            const end = await go(g, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
            assert.deepEqual([end.status, end.won, end.game.result], ['ended', true, { reason: 'mate', winner: 1 }]); assert.deepEqual(end.game.change, [-30, 30]);
            assert.equal((await me(g.l)).people.r, 1030); assert.deepEqual((await me(g.w)).people.h, [970]);
            assert.equal((await post(g.l, { action: 'resign', id: g.id })).json.code, 'gone');
            assert.equal((await me(g.l)).people.n, 1); assert.deepEqual((await me(g.l)).top, [], 'not in the leaderboard before some matches');
            assert.ok((await me(a)).data, 'the saved numbers are still there');
        });
        await t.test('a match given up before both moved does not count; a draw has to be accepted', async () => {
            const n = (await me(a)).people.n;
            let g = await start(); await go(g, 'e2e4'); await post(g.l, { action: 'resign', id: g.id });
            assert.equal((await me(a)).people.n, n);
            g = await start(); await go(g, 'e2e4', 'e7e5');
            const offer = (who) => post(who, { action: 'draw', id: g.id });
            assert.equal((await offer(g.w)).json.match.game.draw, 0); assert.equal((await offer(g.w)).json.code, 'bad_move', 'one offer at a time');
            await go(g, 'g1f3'); assert.equal((await post(g.l, { action: 'move', id: g.id, move: 'b8c6' })).json.match.game.draw, null, 'a move refuses it');
            await offer(g.l);
            const end = (await offer(g.w)).json.match;
            assert.deepEqual([end.won, end.game.result.reason], [null, 'agree']); assert.equal((await me(a)).people.d, 1);
            assert.equal((await post(a, { action: 'new', kind: 'tris', to: 'sc_bruno' })).status, 200);
        });
        await t.test('the clock starts after two moves, and who runs out of time loses, whoever asks', async () => {
            clean(); assert.equal((await post(a, { action: 'new', kind: 'scacchi', to: null, clock: '99+0' })).json.code, 'bad_kind');
            const g = await start('3+0');
            assert.deepEqual(g.m.game.clock, { left: [180000, 180000], running: false });
            await go(g, 'e2e4');
            const back = (ms) => { const s = JSON.parse(site.db('SELECT state FROM turn_matches WHERE id = ?', [g.id])[0].state); if (s.clock.at) s.clock.at -= ms; site.db('UPDATE turn_matches SET state = ? WHERE id = ?', [JSON.stringify(s), g.id]); };
            assert.equal((await post(g.l, { action: 'move', id: g.id, move: 'e7e5' })).json.match.game.clock.running, true);
            back(60000);
            const m = await go(g, 'g1f3'); assert.ok(m.game.clock.left[0] <= 120000 && m.game.clock.left[0] > 110000); assert.equal(m.game.clock.left[1] > 170000, true);
            back(200000);
            const end = (await g.w.get('/api/partite.php?action=match&id=' + g.id)).json.match;
            assert.deepEqual([end.status, end.won, end.game.result], ['ended', true, { reason: 'time', winner: 0 }]);
            assert.equal((await post(g.l, { action: 'move', id: g.id, move: 'b8c6' })).json.code, 'gone');
        });
        await t.test('find an opponent: the same clock, the nearest Elo, nobody twice, and who stops asking is forgotten', async () => {
            clean(); site.db("DELETE FROM turn_matches");
            const [c, d] = await Promise.all(['sc_carla', 'sc_dino'].map(async (n) => { const x = new Client(site); await x.register(n); return x; }));
            const find = (who, clock, id) => post(who, { action: 'find', clock, id }), uid = (n) => site.db('SELECT id FROM accounts WHERE username = ?', [n])[0].id;
            assert.equal((await find(a, '1+0')).json.code, 'bad_kind'); assert.equal((await post(a, { action: 'find', clock: '3+0' }, { csrf: false })).status, 403);
            const one = (await find(a, '3+0')).json.match;
            assert.deepEqual([one.status, one.seek, one.code], ['wait', true, null]); assert.equal((await find(a, '3+0', one.id)).json.match.id, one.id, 'the same search');
            assert.equal((await find(b, '5+0')).json.match.status, 'wait', 'another clock is another search');
            assert.equal((await a.get('/api/partite.php?action=list')).json.matches.length, 0, 'a search with a clock is not in the list');
            assert.equal((await post(c, { action: 'accept', id: one.id })).json.code, 'gone', 'only through a search');
            const mine = (await find(b, '3+0')).json.match;
            assert.deepEqual([mine.status, mine.id, mine.opponent, mine.clock], ['play', one.id, 'sc_anna', '3+0']);
            assert.equal((await find(a, '3+0', one.id)).json.match.status, 'play', 'who was waiting finds it too');
            assert.equal(site.db("SELECT COUNT(*) AS n FROM turn_matches WHERE status = 'wait'")[0].n, 0);
            // the page was closed: its search is no good any more
            const old = (await find(c, '3+0')).json.match.id; site.db('UPDATE turn_matches SET seen_a = seen_a - 60 WHERE id = ?', [old]);
            const next = (await find(d, '3+0')).json.match; assert.equal(next.status, 'wait'); assert.equal(site.db('SELECT COUNT(*) AS n FROM turn_matches WHERE id = ?', [old])[0].n, 0);
            // the nearest Elo first, and never somebody who is blocked
            site.db('DELETE FROM turn_matches'); clean();
            for (const [n, r] of [['sc_anna', 1500], ['sc_bruno', 1050]]) site.db('UPDATE chess_profiles SET r = ? WHERE user_id = ?', [r, uid(n)]);
            await find(a, ''); site.db("INSERT INTO turn_matches (kind, a_id, clock, seek, seen_a, created_at, moved_at) VALUES ('scacchi', ?, '', 1, 1, strftime('%s'), strftime('%s'))", [uid('sc_bruno')]);
            assert.equal((await find(c, '')).json.match.opponent, 'sc_bruno');
            assert.equal((await a.get('/api/partite.php?action=list')).json.matches[0].seek, true, 'a search of a week stays, and is in the list');
            site.db('INSERT INTO dm_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, 1)', [uid('sc_anna'), uid('sc_dino')]);
            assert.equal((await find(d, '')).json.match.status, 'wait');
        });
        await t.test('an account that goes away takes its chess with it', async () => {
            const { id } = site.db("SELECT id FROM accounts WHERE username = 'sc_anna'")[0];
            execFileSync('php', ['-r', `require '${site.root}/public/api/database.php'; require '${site.root}/public/api/account_data_lib.php'; accountErase(getDbConnection(), ${id}, true);`]);
            assert.equal(site.db('SELECT COUNT(*) AS n FROM chess_profiles WHERE user_id = ?', [id])[0].n, 0);
        });
    } finally { await site.stop(); }
});
