// tests/terminale.test.js — the terminal of the desktop: the line (quotes, |, &&, >), the files, the sums, the texts in five languages; and in a real browser
// the suggestion on top of what is typed, the keys, the history (needs Playwright, else only the first part)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { startSite, Client, REPO } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

/** The scripts of the terminal without a page. run(line) gives the lines printed, bad(line) the errors. */
function shell(ui = 'en') {
    const store = {};
    const ctx = vm.createContext({
        console, structuredClone, crypto, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout, performance, fetch: async () => { throw new Error('offline'); },
        localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
        document: { getElementById: () => null, querySelectorAll: () => [] },
        VBLang: { lang: ui === 'it' ? 'it' : 'en', ui, SUPPORTED: ['en', 'it', 'es', 'fr', 'de'], t: (k) => k }, dispatchEvent() {}, Event: class {},
    });
    ctx.window = ctx;
    for (const f of ['commands.js', 'terminal-texts.js', 'terminal-extra.js']) vm.runInContext(fs.readFileSync(path.join(REPO, 'public/js', f), 'utf8'), ctx);
    const js = (code, arg) => { ctx.arg = arg; return vm.runInContext(code, ctx); };
    const all = async (line) => { ctx.printed = []; ctx.arg = line; await vm.runInContext('handleCommand(arg, (t, color) => printed.push([termPlain(t), color]))', ctx); return ctx.printed; };
    const red = js('COLORS.ERROR');
    return { js, store, run: async (l) => (await all(l)).map((x) => x[0]).join('\n'), bad: async (l) => (await all(l)).filter((x) => x[1] === red).map((x) => x[0]).join('\n') };
}

test('the line: quotes, apostrophes, |, &&, > and >>, and what is missing', async () => {
    const { js, run, bad } = shell(), words = (l) => JSON.parse(js('JSON.stringify(parseLine(arg).map((c) => [c.after, c.words, c.to, c.add]))', l));
    assert.deepEqual(words('echo "due  parole" l\'olio \'a b\' c\\ d'), [['', ['echo', 'due  parole', "l'olio", 'a b', 'c d'], null, false]]);
    assert.deepEqual(words('ls|sort -r&&echo a>x.txt'), [['', ['ls'], null, false], ['|', ['sort', '-r'], null, false], ['&&', ['echo', 'a'], 'x.txt', false]]);
    assert.deepEqual(words('echo a >> "my file"'), [['', ['echo', 'a'], 'my file', true]]);
    assert.deepEqual(words('echo "a|b" R&D "it"s "open'), [['', ['echo', 'a|b', 'R&D', 'its', '"open'], null, false]]);
    for (const l of ['ls |', '| ls', 'ls &&', 'ls || ls', 'echo a >', '> a', 'echo a > > b']) assert.match(await bad(l), /missing|no command/, l);
    assert.equal(await run('echo c b a b | uniq && echo due'), 'c b a b\ndue');
    assert.equal(await run('cat niente && echo mai'), 'There is no niente here.');
    assert.equal(await run('constructor'), 'constructor: command not found. `help` lists them all.'.replaceAll('`', ''));
    assert.match(await bad('hepl'), /Did you mean help\?/);
    assert.match(await bad('gerp x'), /Did you mean grep\?/);
});

test('files: they are written, copied, moved and deleted in the file system of the desktop, and nothing is lost by mistake', async () => {
    const { js, run, bad, store } = shell();
    await run('echo pere > a.txt'); await run('echo mele >> a.txt && echo mele >> a.txt && echo 10 >> a.txt');
    assert.equal(await run('cat a.txt'), 'pere\nmele\nmele\n10');
    assert.equal(await run('sort a.txt | uniq -c'), '   1 10\n   2 mele\n   1 pere');
    assert.equal(await run('wc a.txt'), '4  4  17'); assert.equal(await run('cat a.txt | wc -l'), '4');
    assert.equal(await run('head -n 1 a.txt'), 'pere'); assert.equal(await run('tail -2 a.txt'), 'mele\n10');
    assert.equal(await run('grep ME a.txt'), 'mele\nmele'); assert.equal(await run('cat a.txt | grep -v me'), 'pere\n10');
    assert.match(await bad('grep uva a.txt'), /Nothing/);
    await run('mkdir foto "due parole"'); await run('cp a.txt foto'); await run('cp foto "due parole"'); await run('mv a.txt foto/b.txt');
    assert.equal(await run('tree "due parole"'), 'due parole\n└── foto/\n    └── a.txt');
    assert.equal(await run('ls foto | sort -r'), 'b.txt\na.txt');
    assert.equal(await run('cd "due parole/foto" && pwd && cd ../.. && pwd'), '~/due parole/foto\n~');
    assert.equal(await run('find b.t'), '~/foto/b.txt');
    assert.match(await bad('rm foto'), /not empty: rm -r foto/); assert.match(await bad('rm -r ~'), /home folder/); assert.match(await bad('mv foto foto'), /inside itself/);
    assert.match(await bad('cp foto/a.txt foto/b.txt'), /already there/); assert.match(await bad('echo x > foto'), /is a folder/); assert.match(await bad('mkdir __proto__'), /cannot be used/); assert.match(await bad('mkdir no/si'), /no no\/si/);
    await run('cd foto'); await run('rm -r ~/foto'); assert.equal(await run('pwd'), '~', 'the folder it was in is gone');
    assert.ok(!('foto' in JSON.parse(store.vectorbox_vfs)['~'].children), 'saved');
    await run('todo add comprare il pane'); await run('todo add dormire'); await run('todo done 1'); await run('todo rm 2');
    assert.equal(await run('cat ~/todo.txt'), '[x] comprare il pane'); assert.match(await bad('todo rm 5'), /number 5/);
    js('saveFileSystem = () => false');
    assert.match(await bad('touch z'), /no room left/);
});

test('sums: a parser of its own, with commas, percentages and no code', async () => {
    const { run, bad } = shell('it');
    for (const [sum, n] of [['2 + 3 * 4', '14'], ['(2+3)*4', '20'], ['2^3^2', '512'], ['-2^2', '-4'], ['2,5 x 2', '5'], ['10 % 3', '1'], ['200 + 10%', '220'], ['200 * 15%', '30'], ['0,1 + 0,2', '0.3'], ['sqrt(16) + abs(-2)', '6'], ['sqrt 9', '3'], ['sin(30°)', '0.5'], ['2 ** 10 / 4', '256'], ['1e3', '1000'], ['2 * pi', '6.28318530718']]) assert.equal(await run('calc ' + sum), n, sum);
    for (const sum of ['2 +', '(2', '2)', 'alert(1)', 'constructor', '2..3', 'pi pi', '1/0', 'ln(-1)', '()']) assert.ok(await bad('calc ' + sum), sum);
    assert.equal(await shell('en').run('calc 1,000 + 1'), '1001');
});

test('small tools: hash, base64, uuid, passwords, dice, times', async () => {
    const { run, bad, js } = shell();
    assert.equal(await run('hash sha256 ciao'), 'b133a0c0e9bee3be20163d2ad31d6248db292aa6dcb1ee087a2aa50e0fc75ae2'); assert.equal(await run('echo ciao | hash'), await run('hash ciao'));
    assert.equal(await run('base64 perché'), 'cGVyY2jDqQ=='); assert.equal(await run('base64 perché | base64 -d'), 'perché'); assert.match(await bad('base64 -d %%'), /not Base64/);
    assert.match(await run('uuid'), /^[0-9a-f]{8}-[0-9a-f]{4}-4/); assert.equal((await run('pass 40')).length, 40); assert.ok(await bad('pass 4')); assert.notEqual(await run('pass'), await run('pass'));
    for (let i = 0; i < 30; i++) { const [, a, b, t] = /^(\d) \+ (\d) = (\d+)$/.exec(await run('dice 2d6')); assert.ok(a >= 1 && a <= 6 && b >= 1 && b <= 6 && +a + +b === +t); }
    assert.ok(['pizza al taglio', 'sushi'].includes(await run('pick pizza al taglio, sushi'))); assert.ok(await bad('pick uno')); assert.ok(await bad('dice 0d6'));
    assert.deepEqual(JSON.parse(js("JSON.stringify(['5m', '90s', '1h30m', '10', '10s', 'x', '-5m'].map(seconds))")), [300, 90, 5400, 600, 10, 0, 0]);
    assert.match(await run('cal 2 2024'), /February 2024\nMo Tu We Th Fr Sa Su\n {10}1  2  3  4\n[\s\S]*26 27 28 29$/); assert.ok(await bad('cal 13 2024'));
    assert.match(await bad('sudo ls'), /sudoers/); assert.match(await bad('ip'), /server does not answer/);
});

test('short names: used, not repeated for ever, removed; the lines of the admin and the passwords are not kept', async () => {
    const { js, run, bad, store } = shell();
    await run('alias ls="ls -a"'); await run('alias due="echo uno && echo due"');
    assert.match(await run('ls'), /\.config/); assert.equal(await run('due | sort'), 'uno\ndue'); assert.equal(JSON.parse(store.vb_term_alias).ls, 'ls -a');
    await run('alias -d ls'); assert.doesNotMatch(await run('ls'), /\.config/); assert.ok(await bad('alias -d ls')); assert.ok(await bad('alias x'));
    for (const [l, secret] of [['/ban tom', true], ['ban tom', true], ['ls && ban tom', true], ['sudo ls', true], ['pass 20', true], ['/donor list', true], ['/whois tom', false], ['passo', false], ['echo ban', false], ['ls', false]]) assert.equal(js('TERM_SECRET.test(arg)', l), secret, l);
});

test('completion: commands, files with spaces, folders, after a "|"; never something that does not match', async () => {
    const { js, run } = shell(), full = (l) => js('suggestion(arg)', l), words = (l) => [...js('complete(arg).words', l)];
    await run('mkdir "due parole"'); await run('touch "due parole/uno.txt"');
    assert.equal(full('he'), 'help'); assert.equal(full('HE'), 'help'); assert.equal(full('xyz'), 'xyz'); assert.equal(full('ls'), 'ls'); assert.equal(full(''), ''); assert.equal(full('cat '), 'cat ');
    assert.equal(full('cat mo'), 'cat motd.txt'); assert.equal(full('cat chat/ge'), 'cat chat/general.log'); assert.equal(full('ls | so'), 'ls | sort'); assert.equal(full('echo a > mo'), 'echo a > motd.txt');
    assert.deepEqual(words('cd '), ['chat/', '"due parole/"']); assert.deepEqual(words('cat "due parole/"u'), ['"due parole/uno.txt"']); assert.equal(full('cat "due parole/u'), 'cat "due parole/uno.txt"');
    assert.deepEqual(words('cat .c'), ['.config/']); assert.deepEqual(words('calc '), []); assert.equal(full('todo d'), 'todo done');
    for (const joke of ['scan', 'nmap', 'traceroute', 'decrypt', 'cmatrix', 'nuke', 'glitch', 'hack', 'status', 'sudo']) { assert.ok(js('Object.hasOwn(commandHandlers, arg)', joke), joke); assert.ok(!words('').includes(joke) && !words(joke.slice(0, 3)).includes(joke), joke); }
});

test('every command in help works, has a text, a usage and an example in the five languages', async () => {
    const texts = shell().js('TERM_TEXTS');
    for (const [k, row] of Object.entries(texts)) {
        assert.equal(row.length, 5, k);
        for (const t of row) assert.ok(typeof t === 'string' && t.trim(), k);
        for (const re of [/\{\w+\}/g, /`/g]) assert.equal(new Set(row.map((t) => (t.match(re) || []).sort().join())).size, 1, `${k}: the same values and commands in every language`);
    }
    for (const ui of ['en', 'it', 'es', 'fr', 'de']) {
        const { js, run } = shell(ui), help = await run('help');
        for (const c of js('Object.values(TERM_GROUPS).flatMap((g) => Object.keys(g))')) {
            assert.ok(js('Object.hasOwn(commandHandlers, arg)', c), c);
            assert.ok(help.includes(c + ' '), c);
            const one = (await run('help ' + c)).split('\n');
            assert.equal(one.length, 3, c); assert.ok(one[1].includes(': ' + c) || one[1].includes(' : ' + c), one[1]);
            js('parseLine(arg)', js('TERM_HELP[arg][1]', c));
        }
        assert.doesNotMatch(help, /\/ban|syslog|>>_|undefined/);
    }
});

// ---------- in a browser ----------
let site, browser;
before(async () => { if (!chromium) return; site = await startSite(); browser = await chromium.launch(); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
const open = async (look = 'talvera', options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options });
    await ctx.addInitScript((l) => { if (l === '1999') localStorage.setItem('vb_1999', '1'); else localStorage.setItem('vb_os_look', l); }, look);
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => { if (!/'active'/.test(e.message)) p.errors.push(e.message); });   // the pages of the games without their service worker
    await p.goto(site.base + '/desktop.php');
    await p.waitForFunction(() => window.Term && document.getElementById('guest-term-log').childElementCount);
    if (options.isMobile) await p.tap('.os-icons [data-open="win-terminal"]');
    return p;
};
const type = async (p, text) => { await p.focus('#guest-cmd-input'); await p.keyboard.type(text); };
const run = async (p, line) => { await type(p, line); await p.keyboard.press('Enter'); };
const line = (p) => p.inputValue('#guest-cmd-input');
const ghost = (p) => p.textContent('#guest-ghost-text');
/** The box of the ink in a picture of the line: where the drawn letters begin and end. */
const ink = async (p) => {
    const shot = (await p.locator('.term-line').screenshot()).toString('base64');
    return p.evaluate(async (b64) => {
        const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const { data } = g.getImageData(0, 0, img.width, img.height); let [l, r, t, b] = [1e9, -1, 1e9, -1];
        for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > 130) { const x = i / 4 % img.width, y = Math.floor(i / 4 / img.width); l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
        return [l, r, t, b];
    }, shot);
};

test('the letters typed and the same letters of the suggestion are in the very same place: four styles, a phone, a long line, bigger letters', opts, async () => {
    const LONG = 'echo ' + 'una riga lunga che va a capo '.repeat(6) + 'gM';
    for (const [look, options] of [['talvera'], ['cyber'], ['aero'], ['1999'], ['aero', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
        const p = await open(look, { ...options, reducedMotion: 'reduce', bypassCSP: true });
        if (look === '1999') await p.waitForTimeout(4500);   // the modem
        await p.addStyleTag({ content: '#guest-cmd-input { caret-color: transparent !important; } #win-terminal, #guest-term-box { background: #000 !important; } .term-prompt { visibility: hidden; } #guest-ghost-text { display: none; }' });
        for (const text of ['hel', 'open sna', LONG]) for (const bigger of [0, 4]) {
            await p.fill('#guest-cmd-input', ''); await type(p, text);
            for (let i = 0; i < bigger; i++) await p.keyboard.press('Control+=');
            await p.evaluate(() => { document.getElementById('term-typed').style.cssText = 'visibility: hidden; color: #fff'; document.getElementById('guest-cmd-input').style.cssText = 'color: #fff !important'; });
            const field = await ink(p);
            await p.evaluate(() => { document.getElementById('term-typed').style.visibility = 'visible'; document.getElementById('guest-cmd-input').style.visibility = 'hidden'; });
            const under = await ink(p);
            await p.evaluate(() => { document.getElementById('guest-cmd-input').style.visibility = ''; });
            assert.ok(field[1] > field[0], look);
            field.forEach((x, i) => assert.ok(Math.abs(x - under[i]) <= 1, `${look} "${text.slice(0, 10)}" +${bigger}: ${field} / ${under}`));
            await p.focus('#guest-cmd-input'); await p.keyboard.press('Control+0');
        }
        await p.context().close();
    }
});

test('keys: the suggestion is taken with → or Tab, the second Tab goes round the words, ↑ goes by what is typed, Ctrl+R, Ctrl+L, Ctrl+C', opts, async () => {
    const p = await open();
    await type(p, 'hel'); assert.equal(await ghost(p), 'p');
    await p.keyboard.press('ArrowLeft'); await p.waitForFunction(() => !document.getElementById('guest-ghost-text').textContent);
    await p.keyboard.press('End'); await p.waitForFunction(() => document.getElementById('guest-ghost-text').textContent === 'p');
    await p.keyboard.press('ArrowRight'); assert.deepEqual([await line(p), await ghost(p)], ['help', '']);
    await p.fill('#guest-cmd-input', ''); await type(p, 'u'); await p.keyboard.press('Tab'); const first = await line(p);
    assert.ok(!await p.isVisible('#term-words')); await p.keyboard.press('Tab');
    const words = await p.locator('#term-words button').allInnerTexts(); assert.deepEqual(words.sort(), ['uniq', 'uptime', 'uuid']);
    const seen = [first, await line(p)]; await p.keyboard.press('Tab'); seen.push(await line(p)); assert.deepEqual([...seen].sort(), words); await p.keyboard.press('Tab'); assert.equal(await line(p), first);
    await p.keyboard.press('Escape'); assert.ok(!await p.isVisible('#term-words')); await p.keyboard.press('Control+c'); assert.equal(await line(p), '');
    await type(p, 'cat mo'); await p.keyboard.press('Tab'); assert.equal(await line(p), 'cat motd.txt ', 'only one: whole, with a space');
    await p.keyboard.press('Control+c');
    for (const l of ['echo uno', 'pwd', 'echo due']) await run(p, l);
    await type(p, 'echo'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); assert.equal(await line(p), 'echo uno');
    await p.keyboard.press('ArrowDown'); assert.equal(await line(p), 'echo due'); await p.keyboard.press('ArrowDown'); assert.equal(await line(p), 'echo');
    await p.keyboard.press('Control+c'); await p.keyboard.press('Control+r'); await type(p, 'pw'); assert.match(await p.textContent('#term-prompt'), /search/); await p.keyboard.press('Enter'); assert.equal(await line(p), 'pwd');
    await p.keyboard.press('Control+l'); assert.equal(await p.locator('#guest-term-log p').count(), 0);
    assert.deepEqual(p.errors, []);
    await p.context().close();
});

test('the history stays for the next visit, without the lines that must not be kept; so does the size of the letters', opts, async () => {
    const p = await open();
    await run(p, 'echo ciao'); await run(p, 'pass 20'); await run(p, 'ban tizio'); await run(p, '<img src=x onerror=alert(1)>'); await p.keyboard.press('Control+-');
    assert.equal(await p.locator('#guest-term-log img').count(), 0);
    await p.reload(); await p.waitForFunction(() => window.Term);
    assert.deepEqual(await p.evaluate(() => [...Term.history]), ['echo ciao', '<img src=x onerror=alert(1)>']);
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('guest-cmd-input')).fontSize), '14px');
    await run(p, 'history -c'); await p.reload(); await p.waitForFunction(() => window.Term); assert.deepEqual(await p.evaluate(() => [...Term.history]), []);
    await p.context().close();
});

test('it looks like a terminal: the line right after the last answer, a selected text stays selected, a command in help fills the line', opts, async () => {
    const p = await open(), y = async (sel) => { const b = await p.locator(sel).boundingBox(); return [b.y, b.y + b.height]; };
    await run(p, 'echo ciao'); assert.ok(Math.abs((await y('#guest-term-log'))[1] - (await y('.term-line'))[0]) < 2); assert.match(await p.textContent('#term-prompt'), /^guest\S*@talvera:~\$ $/i);
    await run(p, 'cd chat'); assert.match(await p.textContent('#term-prompt'), /:~\/chat\$ $/);
    await p.locator('#guest-term-log p', { hasText: /^ciao$/ }).dblclick({ position: { x: 10, y: 10 } }); assert.equal((await p.evaluate(() => String(getSelection()))).trim(), 'ciao');
    await run(p, 'help'); await p.locator('#guest-term-log .cmd', { hasText: 'whoami' }).click(); assert.equal(await line(p), 'whoami ');
    await p.keyboard.press('Enter'); await p.locator('#guest-term-log p', { hasText: 'a guest without an account' }).waitFor();
    await p.context().close();
});

test('the commands of the site: open, games, convert, ping, uptime, timer, msg, exit', opts, async () => {
    const p = await open(), says = (t) => p.locator('#guest-term-log p', { hasText: t }).first().waitFor({ timeout: 5000 });
    await run(p, 'games snake'); await says(/^snake/);
    await run(p, 'open snake'); await p.waitForFunction(() => /snake\.html/.test(document.querySelector('#win-games iframe').getAttribute('src')));
    assert.ok(await p.isVisible('#win-games'));
    await run(p, 'open appearance'); await p.waitForSelector('#win-look', { state: 'visible' });
    await run(p, 'open niente-del-genere'); await says('Nothing here is called');
    await run(p, 'convert 10 km mi'); await says('10 km = 6.213712 mi'); await run(p, 'convert 20 C F'); await says('= 68'); await run(p, 'convert 3 km kg'); await says('I do not know how');
    await run(p, 'ping'); await says('4 answers out of 4'); await run(p, 'uptime'); await says('The server has been on'); await run(p, 'fetch'); await says('Browser');
    await run(p, 'msg anna'); await says('You need an account');
    await run(p, 'timer 1s tea'); await says('Time is up: tea');
    await run(p, 'ascii hi'); assert.ok(await p.locator('#guest-term-log .big').count());
    await run(p, 'exit'); await p.waitForSelector('#win-terminal', { state: 'hidden' });
    assert.deepEqual(p.errors, []);
    await p.context().close();
});

test('nano: writes the file, says when something was changed, does not lose it at the first Esc', opts, async () => {
    const p = await open();
    await run(p, 'nano nota.txt'); await p.keyboard.type('latte'); assert.match(await p.textContent('.nano-head'), /changed/);
    await p.keyboard.press('Escape'); assert.match(await p.textContent('.nano-foot'), /Not saved/); assert.ok(await p.isVisible('#nano-modal'));
    await p.keyboard.press('Control+s'); assert.ok(!await p.isVisible('#nano-modal'));
    await run(p, 'cat nota.txt'); await p.locator('#guest-term-log p', { hasText: /^latte$/ }).waitFor();
    await p.context().close();
});

test('on a phone: 16px, no sideways scroll, the possible words can be touched', opts, async () => {
    const p = await open('talvera', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await run(p, 'help'); await type(p, 'cat m');
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('guest-cmd-input')).fontSize), '16px');
    assert.ok(await p.evaluate(() => { const s = document.getElementById('term-scroll'); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; }));
    await p.tap('#term-words button'); assert.equal(await line(p), 'cat motd.txt ');
    await p.context().close();
});
