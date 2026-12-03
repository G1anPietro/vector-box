// tests/vuln.test.js — Spot the bug: the snippet bank (one valid vulnerable line each, texts in it/en), the endpoint
// (no answer before the click, the server judges, CSRF, levels, exclude), the score rules, the page and the lists
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite, Client } = require('./helpers');

const BANK = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'lib', 'vuln-snippets.json'), 'utf8'));
const Vuln = require('../public/js/vuln.js');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('bank: at least 40 snippets, each with exactly one valid vulnerable line, a different fix and texts in it/en', () => {
    assert.ok(BANK.length >= 40, 'snippets: ' + BANK.length);
    for (const lv of ['easy', 'hard']) assert.ok(BANK.filter((s) => s.level === lv).length >= 10, lv);
    const seen = new Set();
    BANK.forEach((s, i) => {
        const at = `#${i} ${s.name && s.name.en}`;
        assert.ok(['php', 'js', 'python', 'sql', 'nginx', 'bash'].includes(s.lang), at);
        assert.ok(Array.isArray(s.lines) && s.lines.length >= 8 && s.lines.length <= 25, at + ': 8-25 lines');
        assert.ok(s.lines.every((l) => typeof l === 'string' && !l.includes('\n') && l.length <= 200), at + ': plain lines');
        assert.ok(Number.isInteger(s.bad) && s.bad >= 0 && s.bad < s.lines.length, at + ': one vulnerable line index');
        assert.ok(s.lines[s.bad].trim().length > 3, at + ': the vulnerable line is not blank');
        assert.ok(!s.lines.some((l) => l.startsWith('>>')), at + ': no marker left');
        assert.equal(typeof s.fix, 'string'); assert.ok(s.fix.trim() && s.fix.trim() !== s.lines[s.bad].trim(), at + ': the fix changes the line');
        assert.match(s.owasp, /^A(0[1-9]|10):2021 \S/, at + ': OWASP category');
        for (const k of ['name', 'why']) for (const l of ['it', 'en']) assert.ok(typeof s[k][l] === 'string' && s[k][l].length > 5, `${at}: ${k}.${l}`);
        const key = s.lines.join('\n');
        assert.ok(!seen.has(key), at + ': not a copy'); seen.add(key);
    });
});

const q = async (qs) => (await fetch(`${site.base}/api/vuln.php?action=question&${qs}`)).json();

test('endpoint: the question has the code but no answer; the server judges the click; CSRF and bad input refused', async () => {
    const s = await q('level=easy');
    assert.equal(s.success, true); assert.equal(s.level, 'easy');
    assert.deepEqual(s.lines, BANK[s.id].lines);
    assert.deepEqual(Object.keys(s).sort(), ['id', 'lang', 'level', 'lines', 'success'], 'nothing but the code');
    assert.ok(!/"bad"|"fix"|"why"|"owasp"/.test(JSON.stringify(s)), 'no answer in the question');
    const c = await new Client(site).init();
    const bad = BANK[s.id].bad;
    const right = (await c.post('/api/vuln.php', { id: s.id, line: bad })).json;
    assert.equal(right.right, true); assert.equal(right.bad, bad); assert.equal(right.fix, BANK[s.id].fix);
    assert.ok(right.name.it && right.name.en && right.why.it && right.why.en && right.owasp);
    const wrong = (await c.post('/api/vuln.php', { id: s.id, line: (bad + 1) % s.lines.length })).json;
    assert.equal(wrong.right, false); assert.equal(wrong.bad, bad);
    for (const body of [{ id: 9999, line: 0 }, { id: '1', line: 0 }, { id: s.id, line: -1 }, { id: s.id, line: s.lines.length }, { id: s.id, line: '0' }, { id: s.id }]) {
        assert.equal((await c.post('/api/vuln.php', body)).status, 400, JSON.stringify(body));
    }
    const noCsrf = await fetch(`${site.base}/api/vuln.php`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, line: bad }) });
    assert.notEqual(noCsrf.status, 200);
    assert.equal((await fetch(`${site.base}/api/vuln.php?action=nope`)).status, 400);
});

test('endpoint: the level is honoured and snippets already seen are not served again', async () => {
    const hard = BANK.map((s, i) => (s.level === 'hard' ? i : -1)).filter((i) => i >= 0);
    const seen = [];
    for (let k = 0; k < 6; k++) {
        const s = await q('level=hard&exclude=' + seen.join(','));
        assert.equal(s.level, 'hard'); assert.ok(!seen.includes(s.id), 'not repeated'); seen.push(s.id);
    }
    const left = hard.filter((i) => i !== hard[0]);
    assert.equal((await q('level=hard&exclude=' + left.join(','))).id, hard[0], 'the only one left');
    assert.equal((await q('level=hard&exclude=' + hard.join(','))).level, 'hard', 'all seen: starts over');
    assert.ok(['easy', 'hard'].includes((await q('level=bogus')).level), 'unknown level = mix');
});

test('rules: 10 rounds, score and streak, nothing after the end', () => {
    const g = Vuln.newGame('hard');
    assert.equal(g.level, 'hard'); assert.equal(Vuln.newGame('x').level, 'mix');
    [true, true, false, true, true, true, false, true, false, true].forEach((r, i) => Vuln.answer(g, i, r));
    assert.deepEqual([g.round, g.score, g.streak, g.bestStreak, g.done], [10, 7, 1, 3, true]);
    Vuln.answer(g, 99, true);
    assert.equal(g.round, 10, 'the game is over'); assert.deepEqual(g.seen, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('page: served, no inline script, code drawn with textContent only; in the game list, the sitemap and the records', async () => {
    const html = await (await fetch(`${site.base}/pages/vuln.html`)).text();
    assert.match(html, /<meta name="description" content="[^"]{40,}"[^>]*>/);
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const f of ['/js/vuln.js', '/css/vuln.css', '/assets/vuln/icon.svg', '/js/records.js', '/js/csrf.js']) assert.equal((await fetch(site.base + f)).status, 200, f);
    const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'vuln.js'), 'utf8');
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(js), 'no HTML sinks');
    assert.ok(!/\.(bad|fix)\b/.test(js.split('function load')[1].split('async function pick')[0]), 'the page learns the answer only from the check');
    assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('vuln.html'));
    assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/vuln.html'));
    const c = await new Client(site).init(); await c.register('vuln_rec');
    const sub = (variant, value) => c.post('/api/records.php', { action: 'submit', game: 'vuln', variant, value });
    assert.equal((await sub('hard', 7)).json.best, 7);
    assert.equal((await sub('hard', 11)).status, 400, 'at most 10 out of 10');
    assert.equal((await sub('nope', 5)).status, 400);
});

test('highlight: every snippet and fix tokenizes and the tokens re-join exactly into the code', () => {
    const TYPES = ['', 'kw', 'str', 'com', 'num', 'var', 'fn', 'op'];
    for (const s of BANK) for (const code of [s.lines.join('\n'), s.fix]) {
        const t = Vuln.highlight(code, s.lang);
        assert.equal(t.map((x) => x.text).join(''), code, s.lang + ': ' + code.slice(0, 40));
        assert.ok(t.every((x) => TYPES.includes(x.type) && x.text), 'known types, no empty token');
        assert.ok(t.some((x) => x.type), s.lang + ': something is coloured');
    }
    assert.deepEqual(Vuln.highlight('', 'php'), []);
    assert.deepEqual(Vuln.highlight('a b', 'cobol'), [{ type: '', text: 'a b' }]);
});

test('highlight: keywords, strings with escaped quotes, comments, numbers, variables, calls per language', () => {
    const has = (code, lang, type, text) => assert.ok(Vuln.highlight(code, lang).some((x) => x.type === type && x.text === text), `${lang} ${type} ${text}`);
    has("$a = 'it\\'s'; // note", 'php', 'str', "'it\\'s'"); has('$a = 1;', 'php', 'var', '$a'); has('if (x) foo(42);', 'php', 'kw', 'if');
    has('$a = 1; // note', 'php', 'com', '// note'); has('foo(42);', 'php', 'num', '42'); has('foo(42);', 'php', 'fn', 'foo');
    has('"id = $id!"', 'php', 'var', '$id');
    has('const s = "say \\"hi\\""; // c', 'js', 'str', '"say \\"hi\\""'); has('const s = 1;', 'js', 'kw', 'const'); has('x = 3.5e2;', 'js', 'num', '3.5e2');
    has('a(); // c', 'js', 'com', '// c'); has('Buffer.from(x)', 'js', 'fn', 'from'); has('r = /a\\/b/g;', 'js', 'str', '/a\\/b/g'); has('r = a / b / c;', 'js', 'op', '/');
    has("x = 'it\\'s'  # c", 'python', 'str', "'it\\'s'"); has('x = 1  # c', 'python', 'com', '# c'); has('def f(): pass', 'python', 'kw', 'def');
    has('n = 100_000', 'python', 'num', '100_000'); has("q = f'{a}'", 'python', 'str', "f'{a}'"); has('@app.route', 'python', 'fn', '@app.route');
    has("SELECT 'it''s' -- c", 'sql', 'str', "'it''s'"); has('select 1 -- c', 'sql', 'kw', 'select'); has('select 1 -- c', 'sql', 'com', '-- c');
    has('SET @q = 7;', 'sql', 'var', '@q'); has('SET @q = 7;', 'sql', 'num', '7');
    has('echo "a \\"b\\" $x" # c', 'bash', 'str', '"a \\"b\\" '); has('echo "$x" # c', 'bash', 'var', '$x'); has('echo 1 # c', 'bash', 'com', '# c');
    has('if [ -f x ]; then exit 1; fi', 'bash', 'kw', 'then'); has('exit 1', 'bash', 'num', '1'); has('a | sort', 'bash', 'fn', 'sort'); has('echo a#b', 'bash', '', ' a#b');
    has('listen 443 ssl; # c', 'nginx', 'kw', 'listen'); has('listen 443 ssl; # c', 'nginx', 'num', '443'); has('listen 443 ssl; # c', 'nginx', 'com', '# c');
    has('add_header X "a \\"b\\"";', 'nginx', 'str', '"a \\"b\\""'); has('try_files $uri =404;', 'nginx', 'var', '$uri');
});
