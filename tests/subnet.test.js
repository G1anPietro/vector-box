// tests/subnet.test.js — Subnetting rush: the generator against an independent calculation, the answer formats, the endpoint
// (CSRF, answer never sent before it is given, score and streak, leaderboard written by the server only), page/list/sitemap.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { startSite, Client, REPO } = require('./helpers');

const LIB = path.join(REPO, 'public/api/subnet_lib.php');
const php = (code, ...args) => JSON.parse(execFileSync('php', ['-r', 'require $argv[1];' + code, LIB, ...args], { maxBuffer: 64 << 20 }).toString());

// independent IPv4 maths (unsigned 32-bit with >>> 0)
const ip2n = (s) => s.split('.').reduce((a, o) => (a * 256 + Number(o)), 0);
const n2ip = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
const mask = (p) => (p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0);
const net = (a, p) => (a & mask(p)) >>> 0;
const bc = (a, p) => (net(a, p) + 2 ** (32 - p) - 1);

test('generator: every kind matches an independent calculation, many random cases', () => {
    const qs = php(`$o = []; foreach (SN_LEVELS as $l) foreach (array_merge(SN_KINDS, $l === 'hard' ? ['vlsm'] : []) as $k)
        for ($i = 0; $i < 150; $i++) { $q = snQuestion($l, $i % 2 === 0, $k); $o[] = ['l' => $l] + $q; } echo json_encode($o);`);
    assert.ok(qs.length > 4000);
    for (const q of qs) {
        const d = q.data, msg = JSON.stringify(q);
        if (q.l === 'easy' && d.n !== undefined) assert.ok([8, 16, 24].includes(d.n), msg);
        if (['net', 'bc', 'first', 'last'].includes(q.kind)) {
            const want = { net: net(d.ip, d.n), bc: bc(d.ip, d.n), first: net(d.ip, d.n) + 1, last: bc(d.ip, d.n) - 1 }[q.kind];
            assert.equal(q.answer[0], want, msg);
            assert.equal(q.show, n2ip(want), msg);
            assert.ok(q.prompt.includes(n2ip(d.ip) + '/' + d.n), msg);
        } else if (q.kind === 'hosts') assert.equal(q.answer, 2 ** (32 - d.n) - 2, msg);
        else if (q.kind === 'mask') assert.equal(q.answer, mask(d.n), msg);
        else if (q.kind === 'cidr') { assert.equal(q.answer, d.n, msg); assert.ok(q.prompt.includes(n2ip(mask(d.n))), msg); }
        else if (q.kind === 'same') { assert.equal(q.answer, net(d.a, d.n) === net(d.b, d.n), msg); assert.notEqual(d.a, d.b, msg); }
        else if (q.kind === 'count') { assert.ok(d.x > d.y, msg); assert.equal(q.answer, 2 ** (d.x - d.y), msg); }
        else if (q.kind === 'vlsm') {
            // biggest first, each block the smallest power of two with room for hosts + network + broadcast
            let at = d.base, found = null;
            for (const h of [...d.hosts].sort((a, b) => b - a)) {
                let size = 4; while (size < h + 2) size *= 2;
                if (h === d.pick) found = [at, 32 - Math.log2(size)];
                at += size;
            }
            assert.ok(at - d.base <= 2 ** (32 - d.p), 'fits in the base network ' + msg);
            assert.deepEqual(q.answer, found, msg);
            assert.equal(q.answer[0] % 2 ** (32 - q.answer[1]), 0, 'aligned ' + msg);
        } else assert.fail('unknown kind ' + q.kind);
        assert.equal(typeof q.explain, 'string');
    }
    // the levels mix their kinds, and hard has VLSM
    const kinds = php(`$k = []; for ($i = 0; $i < 400; $i++) $k[snQuestion('hard', true)['kind']] = 1; echo json_encode(array_keys($k));`);
    assert.ok(kinds.includes('vlsm') && kinds.length >= 8, kinds.join());
});

test('answer formats: spaces, CIDR or dotted mask, thousands, yes/no words; unreadable = null', () => {
    const q = (input, answer) => ({ input, answer });
    const cases = [
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.64', true],
        [q('ip', [ip2n('192.168.1.64'), 26]), ' 192 . 168 . 1 . 64 ', true],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.64/26', true],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.64 / 26', true],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.64 255.255.255.192', true],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.64/24', false],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.65', false],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192,168,1,64', true],   // the Italian number keyboard of an iPhone has no dot
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1', null],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.300', null],
        [q('ip', [ip2n('192.168.1.64'), 26]), '192.168.1.64 255.0.255.0', null],
        [q('net', [ip2n('10.0.0.128'), 27]), '10.0.0.128/27', true],
        [q('net', [ip2n('10.0.0.128'), 27]), '10.0.0.128 255.255.255.224', true],
        [q('net', [ip2n('10.0.0.128'), 27]), '10.0.0.128/26', false],
        [q('net', [ip2n('10.0.0.128'), 27]), '10.0.0.128', null],
        [q('mask', mask(20)), '255.255.240.0', true],
        [q('mask', mask(20)), '255 .255. 240.0', true],
        [q('mask', mask(20)), '255.255.224.0', false],
        [q('mask', mask(20)), '/20', null],
        [q('cidr', 20), '/20', true],
        [q('cidr', 20), '20', true],
        [q('cidr', 20), ' / 20 ', true],
        [q('cidr', 20), '21', false],
        [q('cidr', 20), 'venti', null],
        [q('int', 16777214), '16777214', true],
        [q('int', 16777214), '16 777 214', true],
        [q('int', 16777214), '16.777.214', true],
        [q('int', 16777214), "16'777'214", true],
        [q('int', 62), '64', false],
        [q('int', 62), 'tanti', null],
        [q('yesno', true), 'Sì', true],
        [q('yesno', true), 'SÌ', true],
        [q('yesno', true), 'yes', true],
        [q('yesno', true), 'no', false],
        [q('yesno', false), 'N', true],
        [q('yesno', false), 'forse', null],
        [q('ip', [1, 8]), null, false],   // skipped
        [q('ip', [1, 8]), '', false],
    ];
    const got = php('echo json_encode(array_map(fn($c) => snCheck($c[0], $c[1]), json_decode($argv[2], true)));', JSON.stringify(cases));
    cases.forEach((c, i) => assert.equal(got[i], c[2], JSON.stringify(c)));
    assert.deepEqual(php('echo json_encode(array_map("snPoints", [1, 2, 3, 6, 20]));'), [10, 12, 14, 20, 20]);
    // hosts + 2 exactly a power of two: no rounding up to the next block
    assert.deepEqual(php('echo json_encode(array_column(snVlsm(0x0A000000, 24, [2, 14, 62, 30]), 2));'), [26, 27, 28, 30]);
});

/** The right answer worked out from the prompt, for the kinds that are easy to read back; null = skip it. */
function solve(prompt) {
    let m = /(\d+\.\d+\.\d+\.\d+)\/(\d+)\?$/.exec(prompt);
    if (m) {
        const a = ip2n(m[1]), p = +m[2];
        if (/network|rete/.test(prompt)) return n2ip(net(a, p));
        if (/broadcast/.test(prompt)) return n2ip(bc(a, p));
        if (/first|primo/.test(prompt)) return n2ip(net(a, p) + 1);
        if (/last|ultimo/.test(prompt)) return n2ip(bc(a, p) - 1);
    }
    if ((m = /usable hosts does a \/(\d+)/.exec(prompt))) return String(2 ** (32 - m[1]) - 2);
    if ((m = /dotted mask of \/(\d+)/.exec(prompt))) return n2ip(mask(+m[1]));
    if ((m = /How many \/(\d+) subnets fit in a \/(\d+)/.exec(prompt))) return String(2 ** (m[1] - m[2]));
    return null;
}

test('endpoint: CSRF, no game, the answer is never sent before, score + streak, finish', async () => {
    const site = await startSite();
    try {
        const g = new Client(site); await g.init();
        assert.equal((await g.post('/api/subnet.php', { action: 'start', level: 'easy' }, { csrf: false })).status, 403);
        assert.equal((await g.get('/api/subnet.php')).status, 405);
        assert.equal((await g.post('/api/subnet.php', { action: 'answer', answer: '1' })).status, 409);

        let r = await g.post('/api/subnet.php', { action: 'start', level: 'easy', lang: 'en' });
        assert.equal(r.status, 200);
        assert.deepEqual([r.json.left, r.json.score, r.json.streak], [90, 0, 0]);
        assert.deepEqual(Object.keys(r.json.question).sort(), ['input', 'kind', 'prompt']);
        assert.ok(!/answer|correct|explain|show/.test(r.text), 'nothing of the solution in the question');
        let q = r.json.question;

        // an unreadable answer does not spend the question
        const bad = { ip: 'abc', mask: 'abc', cidr: 'abc', int: 'abc', yesno: 'forse', net: 'abc' }[q.input];
        r = await g.post('/api/subnet.php', { action: 'answer', answer: bad });
        assert.deepEqual([r.status, r.json.code], [400, 'format']);

        // skip: wrong, solution shown, next question
        r = await g.post('/api/subnet.php', { action: 'answer', answer: null });
        assert.equal(r.json.right, false);
        assert.ok(r.json.correct && r.json.explain);
        assert.deepEqual(Object.keys(r.json.question).sort(), ['input', 'kind', 'prompt']);
        q = r.json.question;

        // answer right whenever we can read the question: 10, 12, 14... points
        let streak = 0, score = 0, answered = 0;
        for (let i = 0; i < 60 && answered < 4; i++) {
            const a = solve(q.prompt);
            r = await g.post('/api/subnet.php', { action: 'answer', answer: a });
            if (a === null) { streak = 0; assert.equal(r.json.right, false); }
            else {
                answered++; streak++; score += 10 + 2 * Math.min(streak - 1, 5);
                assert.equal(r.json.right, true, q.prompt + ' ' + a);
            }
            assert.deepEqual([r.json.score, r.json.streak], [score, streak]);
            q = r.json.question;
        }
        assert.equal(answered, 4);

        r = await g.post('/api/subnet.php', { action: 'finish' });
        assert.deepEqual([r.json.over, r.json.final.score, r.json.final.saved], [true, score, false], 'guests are not saved');
        r = await g.post('/api/subnet.php', { action: 'answer', answer: '1.2.3.4' });
        assert.deepEqual([r.json.over, r.json.final.score], [true, score], 'after the end nothing changes');

        // Italian prompts
        r = await g.post('/api/subnet.php', { action: 'start', level: 'hard', lang: 'it' });
        assert.ok(/\?|\.$/.test(r.json.question.prompt));
        assert.ok(/(Qual|Quant|Scrivi|A che|Con maschera|VLSM: dalla)/.test(r.json.question.prompt), r.json.question.prompt);
    } finally { await site.stop(); }
});

test('leaderboard: an account\'s score is written by the server; the page cannot post one', async () => {
    const site = await startSite();
    try {
        const u = new Client(site); await u.register('sn_ann');
        let r = await u.post('/api/subnet.php', { action: 'start', level: 'medium', lang: 'en' });
        let q = r.json.question, score = 0;
        for (let i = 0; i < 80 && score === 0; i++) {
            r = await u.post('/api/subnet.php', { action: 'answer', answer: solve(q.prompt) });
            score = r.json.score; q = r.json.question;
        }
        assert.ok(score > 0);
        r = await u.post('/api/subnet.php', { action: 'finish' });
        assert.deepEqual([r.json.final.saved, r.json.final.improved], [true, true]);
        r = await u.get('/api/game_scores.php?game=subnet&variant=medium');
        assert.deepEqual(r.json.top.map((x) => [x.name, x.score]), [['sn_ann', score]]);
        assert.deepEqual(r.json.me, { score, rank: 1 });

        // a hand-made result is refused, and a worse game keeps the best
        assert.equal((await u.post('/api/game_scores.php', { game: 'subnet', variant: 'medium', score: 99999, duration_ms: 90000 })).status, 400);
        await u.post('/api/subnet.php', { action: 'start', level: 'medium' });
        r = await u.post('/api/subnet.php', { action: 'finish' });
        assert.deepEqual([r.json.final.score, r.json.final.saved], [0, false]);
        assert.equal((await u.get('/api/game_scores.php?game=subnet&variant=medium')).json.me.score, score);
    } finally { await site.stop(); }
});

test('the page is served with no inline script, and the lists know it', async () => {
    const site = await startSite();
    try {
        const html = await (await fetch(`${site.base}/pages/subnet.html`)).text();
        assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/);
        assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html));
        for (const f of ['/js/subnet.js', '/css/subnet.css', '/assets/subnet/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
        assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('subnet.html'));
        assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/subnet.html'));
        assert.ok((await (await fetch(`${site.base}/pages/classifiche.php`)).text()).includes('data-vbs="subnet"'));
    } finally { await site.stop(); }
});
