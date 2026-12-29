// tests/telecomando.test.js — phones as Wii Remotes: api/pad_signal.php, the page with two real browsers, and the program that speaks to Dolphin (Python).
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawn, spawnSync } = require('node:child_process');
const { startSite, Client } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const python = spawnSync('python3', ['--version']).status === 0;
const url = '/api/pad_signal.php', ROOM = '1'.repeat(16), A = 'a'.repeat(16), B = 'b'.repeat(16);

let site, browser, program, dolphin;
before(async () => {
    site = await startSite({ CSP_ENFORCE: 'true' });
    if (chromium) browser = await chromium.launch();
});
after(async () => { dolphin?.close(); program?.kill(); await browser?.close(); await site.stop(); });

test('the two messages: only for who has the code, delivered once', async () => {
    const c = await new Client(site).init(), take = async (dev, room = ROOM) => (await c.post(url, { action: 'take', room, dev })).json.signals;
    assert.equal((await c.request('POST', url, { body: { action: 'take', room: ROOM, dev: A }, csrf: false })).status, 403);
    assert.equal((await c.get(url)).status, 405);
    assert.equal((await c.post(url, { action: 'signal', room: ROOM, dev: A, to: B, body: 'one' })).status, 200);
    await c.post(url, { action: 'signal', room: ROOM, dev: A, to: B, body: 'two' });
    assert.deepEqual(await take(B, '2'.repeat(16)), [], 'another room');
    assert.deepEqual(await take(A), []);
    assert.deepEqual(await take(B), [{ from: A, body: 'two' }], 'a new try replaces the old one');
    assert.deepEqual(await take(B), []);
    await c.post(url, { action: 'signal', room: ROOM, dev: A, to: B, body: 'old' });
    site.db('UPDATE pad_signals SET created_at = created_at - 100');
    assert.deepEqual(await take(B), []);
    for (const bad of [{ room: 'x' }, { action: 'signal', to: B, body: '' }, { action: 'signal', to: B, body: 'x'.repeat(20001) }, { action: 'signal', to: 'x', body: 'x' }, { dev: [A] }, { action: 'boh' }]) assert.equal((await c.post(url, { action: 'take', room: ROOM, dev: A, ...bad })).status, 400, JSON.stringify(bad).slice(0, 80));
    for (let i = 0; i < 20; i++) await c.post(url, { action: 'signal', room: ROOM, dev: i.toString(16).padStart(16, '0'), to: B, body: 'x' });
    assert.equal((await c.post(url, { action: 'signal', room: ROOM, dev: A, to: B, body: 'x' })).status, 429, 'a room does not fill the disk');
});

/** What Dolphin does (DualShockUDPClient.cpp): asks every second, checks the checksum, reads the fields at their place. */
const listen = async () => {
    const socket = dgram.createSocket('udp4'), pads = {}, ports = {}, raw = {};
    const ask = (kind, body) => {
        const p = Buffer.concat([Buffer.from('DSUC'), Buffer.alloc(16), body]);
        p.writeUInt16LE(1001, 4); p.writeUInt16LE(body.length + 4, 6); p.writeUInt32LE(kind, 16); p.writeUInt32LE(zlib.crc32(p), 8);
        socket.send(p, 26760, '127.0.0.1');
    };
    socket.on('message', (m) => {
        const crc = m.readUInt32LE(8); m.writeUInt32LE(0, 8);
        assert.equal(zlib.crc32(m), crc); assert.equal(m.toString('latin1', 0, 4), 'DSUS'); assert.equal(m.readUInt16LE(6), m.length - 16);
        const kind = m.readUInt32LE(16);
        if (kind === 0x100001) { assert.equal(m.length, 32); ports[m[20]] = m[21]; }
        if (kind === 0x100002) {
            assert.equal(m.length, 100);
            const f = (at) => Math.round(m.readFloatLE(at) * 100) / 100 + 0;   // no "-0"
            pads[m[20]] = { arrows: [m[47], m[46], m[45], m[44]].map((v) => (v ? 1 : 0)).join(''), cross: m[49], circle: m[50], square: m[48], up: m[47], share: m[36] & 1, l1: m[53], ps: m[38], c: m[52], z: m[54], nunchuk: m[36] & 4, stick: [m[40], m[41]], accel: [f(76), f(80), f(84)], gyro: [f(88), f(92), f(96)] };
            (raw[m[20]] ??= []).push(m.readFloatLE(88));
        }
    });
    const again = setInterval(() => {
        ask(0x100001, Buffer.from([4, 0, 0, 0, 0, 1, 2, 3]));
        for (let n = 0; n < 4; n++) ask(0x100002, Buffer.from([1, n, 0, 0, 0, 0, 0, 0]));
    }, 200);
    return { pads, ports, raw, close: () => { clearInterval(again); socket.close(); } };
};
const until = async (what, fn) => { for (let i = 0; i < 150; i++) { if (await fn()) return; await new Promise((ok) => { setTimeout(ok, 100); }); } assert.fail(what); };

test('two phones, the computer and Dolphin', { skip: (!chromium && 'Playwright missing') || (!python && 'Python missing') }, async () => {
    program = spawn('python3', ['-u', path.join(site.root, 'public/assets/telecomando/telecomandi.py')], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((ok, no) => { program.stdout.once('data', ok); program.once('exit', () => no(new Error('the program stopped: ports taken?'))); });
    dolphin = await listen();
    const page = await (await browser.newContext({ locale: 'en-GB' })).newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${site.base}/pages/telecomando.php`);
    await page.locator('#tc-prog.yes').waitFor();
    const code = await page.evaluate(() => sessionStorage.getItem('vb_pad_room'));

    const phone = async () => {
        const p = await (await browser.newContext({ locale: 'en-GB', viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(`${site.base}/pages/telecomando.php#${code}`);
        await p.locator('#tc-go').click();
        return p;
    };
    const one = await phone();
    await one.getByText('No motion sensors').waitFor({ timeout: 25000 });
    const two = await phone();
    await until('both are there', () => dolphin.ports[0] === 2 && dolphin.ports[1] === 2);
    assert.equal(dolphin.ports[2], 0);
    assert.equal(await page.locator('.tc-players .on').count(), 2);

    const hold = async (p, key) => { const b = await p.locator(`[data-k=${key}]`).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); };
    await hold(one, 'a');
    await until('A of the first', () => dolphin.pads[0]?.cross === 255);
    assert.equal(dolphin.pads[1].cross, 0, 'the second pressed nothing');
    await one.mouse.up();
    await until('A let go', () => dolphin.pads[0].cross === 0);
    for (const [key, field] of [['b', 'circle'], ['one', 'square'], ['up', 'up'], ['minus', 'share'], ['center', 'l1'], ['home', 'ps']]) {
        await hold(two, key);
        await until(key, () => dolphin.pads[1][field] > 0);
        await two.mouse.up();
    }
    // The cross: a finger that slides, with the diagonals; sideways (the top of the phone on the left) each arrow is the next one of the remote. Order: up, right, down, left
    const slide = async (steps) => {
        const box = await one.locator('.cross').boundingBox(), at = (x, y) => [box.x + box.width * (0.5 + x * 0.4), box.y + box.height * (0.5 + y * 0.4)];
        await one.mouse.move(...at(0, 0)); await one.mouse.down();
        for (const [x, y, want] of steps) { await one.mouse.move(...at(x, y)); await until(`${x} ${y} = ${want}`, () => dolphin.pads[0].arrows === want); }
        await one.mouse.up(); await until('let go', () => dolphin.pads[0].arrows === '0000');
    };
    await slide([[0, -1, '1000'], [0.7, -0.7, '1100'], [1, 0, '0100'], [0, 1, '0010'], [-1, 0, '0001']]);
    const twoKeys = async () => [await one.locator('.k-one').boundingBox(), await one.locator('.k-two').boundingBox(), await one.locator('.cross').boundingBox()];
    await one.locator('#tc-side').click();
    // On the glass, which has not turned: the top of the phone (y = 0) is the left of who plays, the right edge is their up
    const [k1, k2, x] = await twoKeys();
    assert.ok(x.y < 100 && k1.y > 400 && k2.y > k1.y && Math.abs(k1.x - k2.x) < 5, 'arrows on the left, 1 and 2 side by side on the right');
    await slide([[1, 0, '0100'], [0, -1, '1000'], [0, 1, '0010'], [-1, 0, '0001']]);
    await hold(one, 'up'); await until('the arrow that points up for who plays', () => dolphin.pads[0].arrows === '0100'); await one.mouse.up();
    await one.locator('#tc-side').click();
    // The Nunchuk: attached by its button, with its stick; it and "sideways" exclude each other
    assert.deepEqual([dolphin.pads[0].nunchuk, dolphin.pads[0].stick, await one.locator('.stick').isVisible()], [0, [128, 128], false]);
    await one.locator('#tc-nunchuk').click();
    await until('attached', () => dolphin.pads[0].nunchuk > 0);
    for (const key of ['c', 'z']) { await hold(one, key); await until(key, () => dolphin.pads[0][key] === 255); await one.mouse.up(); }
    const s = await one.locator('.stick').boundingBox(), to = (x, y) => one.mouse.move(s.x + s.width * (0.5 + x / 2), s.y + s.height * (0.5 + y / 2));
    await to(0, 0); await one.mouse.down();
    for (const [mx, my, want] of [[0, -0.9, [128, 255]], [0.9, 0, [255, 128]], [0, 0.9, [128, 1]], [-0.9, 0, [1, 128]]]) { await to(mx, my); await until(`stick ${mx} ${my}`, () => String(dolphin.pads[0].stick) === String(want)); }
    await one.mouse.up(); await until('the stick comes back', () => String(dolphin.pads[0].stick) === '128,128');
    await until('the delay', async () => /^\d+ ms$/.test(await one.locator('#tc-ms').textContent()));
    const inside = async () => one.locator('.face').evaluate((f) => [...f.querySelectorAll('button, .stick')].filter((b) => b.offsetWidth).every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    assert.ok(await inside(), 'all on the screen');
    await one.locator('#tc-side').click();
    await until('detached', () => dolphin.pads[0].nunchuk === 0);
    assert.ok(await inside(), 'sideways too');
    await one.locator('#tc-side').click();
    assert.deepEqual(dolphin.pads[0].accel, [0, -1, 0], 'flat on a table');
    // Turned to the right and tilted up, as the sensors of a phone say it
    await one.evaluate(() => {
        setInterval(() => dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 9.80665, y: 4.903325, z: 0 }, rotationRate: { alpha: 20, beta: 10, gamma: -30 }, interval: 16 })), 16);
    });
    await until('motion', () => dolphin.pads[0].accel[0] === -1);
    assert.deepEqual([dolphin.pads[0].accel[1], dolphin.pads[0].accel[2], dolphin.pads[0].gyro], [0, 0.5, [20, 30, 10]]);
    assert.notEqual(dolphin.raw[0].at(-1), dolphin.raw[0].at(-2), 'never perfectly still: Dolphin would lose the pointer');

    // A phone that comes back finds its place; the page closed = no controllers
    await one.reload(); await one.locator('#tc-go').click();
    await until('back', async () => await page.locator('.tc-players .on').count() === 2);
    assert.equal(await one.locator('#tc-leds i').first().getAttribute('class'), 'on');
    await page.close();
    await until('nobody', () => dolphin.ports[0] === 0 && dolphin.ports[1] === 0);
    assert.deepEqual(errors, []);
});

test('it sets Dolphin up, keeping the rest and the old files', { skip: !python && 'Python missing' }, () => {
    const fs = require('node:fs'), dir = fs.mkdtempSync(path.join(site.root, 'dolphin-')), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
    const run = (d) => spawnSync('python3', ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(path.join(site.root, 'public/assets/telecomando'))}); import telecomandi; telecomandi.set_up_dolphin(sys.argv[1])`, d], { encoding: 'utf8' });
    assert.notEqual(run(dir).status, 0, 'not a folder of Dolphin');
    fs.writeFileSync(path.join(dir, 'Dolphin.ini'), '[Core]\nCPUThread = True\n');
    fs.writeFileSync(path.join(dir, 'DSUClient.ini'), '[Server]\nEnabled = False\nEntries = Mine:10.0.0.9:26760;\n');
    fs.writeFileSync(path.join(dir, 'WiimoteNew.ini'), '[Wiimote1]\nDevice = Old\nIR/Up = `Cursor Y-`\n[BalanceBoard]\nDevice = Board\n');
    for (let i = 0; i < 2; i++) assert.equal(run(dir).stderr, '');   // twice: the same result
    assert.match(read('Dolphin.ini'), /CPUThread = True[^]*BackgroundInput = True/);
    assert.match(read('DSUClient.ini'), /Enabled = True\nEntries = Phones:127\.0\.0\.1:26760;Mine:10\.0\.0\.9:26760;\n/);
    const remotes = read('WiimoteNew.ini');
    for (const n of [0, 1, 2, 3]) assert.match(remotes, new RegExp(`\\[Wiimote${n + 1}\\]\nDevice = DSUClient/${n}/Phones\nSource = 1\nButtons/A = Cross`));
    assert.match(remotes, /Extension = `R3`\nNunchuk\/Buttons\/C = R1/);
    assert.match(remotes, /\[BalanceBoard\]\nDevice = Board/); assert.doesNotMatch(remotes, /Cursor/);
    assert.match(read('WiimoteNew.ini.before-phones'), /Device = Old/);
});

test('only the page of the site may speak to the program', { skip: !python && 'Python missing' }, async () => {
    const http = require('node:http');
    const status = (origin) => new Promise((ok, no) => {
        const r = http.get({ port: 26761, host: '127.0.0.1', headers: { Origin: origin, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'AAAAAAAAAAAAAAAAAAAAAA==' } }, (a) => { a.resume(); ok(a.statusCode); });
        r.on('upgrade', (a, s) => { s.destroy(); ok(a.statusCode); }); r.on('error', no);
    });
    assert.equal(await status('https://evil.example'), 403);
    assert.equal(await status('https://talvera.site.evil.example'), 403);
    assert.equal(await status('https://talvera.site'), 101);
});
