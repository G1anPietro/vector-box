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

/** What Dolphin 2412 makes of a packet with the settings of telecomandi.py (Dynamics.cpp, WiimoteEmu.cpp): where it points, and what the remote feels (x left, y back, z up). */
const remote = (m) => {
    const half = (v) => (v * 2) / 65535 - 1, aim = [half(m[53] * 256 + m[55]), half(m[52] * 256 + m[54])], roll = (m[42] - 128) / 127 * 90;
    const turn = (axis, deg, v) => { const [i, j] = [[1, 2], [2, 0], [0, 1]][axis], c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), o = [...v]; o[i] = v[i] * c - v[j] * s; o[j] = v[i] * s + v[j] * c; return o; };
    const sent = [m.readFloatLE(76), -m.readFloatLE(84), -m.readFloatLE(80)];
    return { aim, roll, feels: turn(1, roll, turn(2, aim[0] * 12.5, turn(0, aim[1] * 10, sent))) };
};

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
            pads[m[20]] = { arrows: [m[47], m[46], m[45], m[44]].map((v) => (v ? 1 : 0)).join(''), cross: m[49], circle: m[50], square: m[48], up: m[47], share: m[36] & 1, ps: m[38], c: m[36] & 2, z: m[39], ...remote(m), nunchuk: m[36] & 4, stick: [m[40], m[41]], accel: [f(76), f(80), f(84)], gyro: [f(88), f(92), f(96)] };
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

const start = async () => {
    program = spawn('python3', ['-u', path.join(site.root, 'public/assets/telecomando/telecomandi.py')], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((ok, no) => { program.stdout.once('data', ok); program.once('exit', () => no(new Error('the program stopped: ports taken?'))); });
};

test('two phones, the computer and Dolphin', { skip: (!chromium && 'Playwright missing') || (!python && 'Python missing') }, async () => {
    await start();
    dolphin = await listen();
    const page = await (await browser.newContext({ locale: 'en-GB' })).newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${site.base}/pages/telecomando.php`);
    await page.locator('#tc-prog.yes').waitFor();
    const code = await page.evaluate(() => localStorage.getItem('vb_pad_room'));

    const phone = async () => {
        const p = await (await browser.newContext({ locale: 'en-GB', viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(`${site.base}/pages/telecomando.php#${code}`);
        await p.locator('#tc-go').click();
        return p;
    };
    // The iPhone asks for the sensors: refused, it says so and stays there, once
    const refused = await (await browser.newContext({ locale: 'en-GB' })).newPage();
    await refused.addInitScript(() => { DeviceMotionEvent.requestPermission = async () => 'denied'; });
    await refused.goto(`${site.base}/pages/telecomando.php#${code}`); await refused.locator('#tc-go').click(); await refused.getByText('The motion sensors were refused').waitFor();
    assert.equal(await refused.locator('#tc-pad').isVisible(), false); await refused.locator('#tc-go').click(); await refused.locator('#tc-pad').waitFor(); await refused.close();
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
    for (const [key, field] of [['b', 'circle'], ['one', 'square'], ['up', 'up'], ['minus', 'share'], ['home', 'ps']]) {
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
    const [ka, kb] = [await one.locator('.k-a').boundingBox(), await one.locator('.k-b').boundingBox()];
    assert.ok(kb.y < ka.y && ka.y < x.y + x.height && kb.x > x.x + x.width - 5 && k2.y + k2.height < 760, 'B and A over the arrows, and some room at the right edge');
    await slide([[1, 0, '0100'], [0, -1, '1000'], [0, 1, '0010'], [-1, 0, '0001']]);
    await hold(one, 'up'); await until('the arrow that points up for who plays', () => dolphin.pads[0].arrows === '0100'); await one.mouse.up();
    await one.locator('#tc-side').click();
    // The Nunchuk: attached by its button, with its stick; sideways it is a game pad, and the arrows are not turned
    assert.deepEqual([dolphin.pads[0].nunchuk, dolphin.pads[0].stick, await one.locator('.stick').isVisible()], [0, [128, 128], false]);
    await one.locator('#tc-nunchuk').click();
    await until('attached', () => dolphin.pads[0].nunchuk > 0);
    for (const key of ['c', 'z']) { await hold(one, key); await until(key, () => dolphin.pads[0][key] > 0); await one.mouse.up(); }
    const s = await one.locator('.stick').boundingBox(), to = (x, y) => one.mouse.move(s.x + s.width * (0.5 + x / 2), s.y + s.height * (0.5 + y / 2));
    await to(0, 0); await one.mouse.down();
    for (const [mx, my, want] of [[0, -0.9, [128, 255]], [0.9, 0, [255, 128]], [0, 0.9, [128, 1]], [-0.9, 0, [1, 128]]]) { await to(mx, my); await until(`stick ${mx} ${my}`, () => String(dolphin.pads[0].stick) === String(want)); }
    await one.mouse.up(); await until('the stick comes back', () => String(dolphin.pads[0].stick) === '128,128');
    await until('the delay', async () => /^\d+ ms$/.test(await one.locator('#tc-ms').textContent()));
    const inside = async () => one.locator('.face').evaluate((f) => [...f.querySelectorAll('button, .stick')].filter((b) => b.offsetWidth).every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    assert.ok(await inside(), 'all on the screen');
    await one.locator('#tc-side').click();
    assert.ok(dolphin.pads[0].nunchuk > 0, 'still attached');
    assert.ok(await inside(), 'sideways too');
    const at = async (q) => one.locator(q).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.y + r.height / 2, 0 - r.x - r.width / 2]; });   // from the left and from the top, for who holds it
    const [c, z, lever, arrowsAt, a, b] = await Promise.all(['.k-c', '.k-z', '.stick', '.cross', '.k-a', '.k-b'].map(at));
    assert.ok(c[1] < lever[1] && z[1] < lever[1] && Math.abs((c[0] + z[0]) / 2 - lever[0]) < 5, 'C and Z over the stick');
    assert.ok(arrowsAt[0] > 500 && a[1] < arrowsAt[1] && b[1] < arrowsAt[1] && lever[0] < 300, 'the arrows on the right, under A and B');
    await slide([[1, 0, '1000'], [0, -1, '0001']]);
    await one.locator('#tc-nunchuk').click();
    await until('detached', () => dolphin.pads[0].nunchuk === 0);
    await one.locator('#tc-side').click();
    assert.deepEqual(dolphin.pads[0].accel, [0, -1, 0], 'flat on a table');
    // The pointer: the phone turns as its sensors say (g and degrees a second), Dolphin gets where it points
    const move = (acc, turn) => one.evaluate(([[x, y, z], [alpha, beta, gamma]]) => {
        clearInterval(window.moving);
        window.moving = setInterval(() => dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: x * 9.80665, y: y * 9.80665, z: z * 9.80665 }, rotationRate: { alpha, beta, gamma }, interval: 16 })), 16);
    }, [acc, turn]);
    const p0 = () => dolphin.pads[0], near = (got, want, by, what) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < by, `${what}: ${got} is not ${want}`)), still = [0, 0, 0], flat = [0, 0, 1];
    // Whole movements, with their own clock: [seconds, rotation] one after the other, from the middle; the gravity follows
    const swing = (steps) => one.evaluate((steps) => {
        clearInterval(window.moving);
        let g = [0, 0, 1], t = window.clock ?? performance.now() + 1e6;
        const read = (rate) => { const e = new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: g[0] * 9.80665, y: g[1] * 9.80665, z: g[2] * 9.80665 }, rotationRate: { alpha: rate[0], beta: rate[1], gamma: rate[2] }, interval: 16 }); Object.defineProperty(e, 'timeStamp', { value: t += 1000 / 60 }); dispatchEvent(e); };
        read([0, 0, 0]);   // the jump of the clock
        for (const [seconds, rate] of steps) for (let i = 0; i < seconds * 60; i++) {
            const [p, q, r] = rate.map((v) => v * Math.PI / 180 / 60), [x, y, z] = g, v = [x + y * r - z * q, y + z * p - x * r, z + x * q - y * p], long = Math.hypot(...v);
            g = v.map((c) => c / long); read(rate);
        }
        window.clock = t; window.moving = setInterval(() => read([0, 0, 0]), 16);
    }, steps);
    const middle = async () => { await move(flat, still); await hold(one, 'center'); await until('center', () => p0().aim.every((v) => Math.abs(v) < 0.001)); await one.mouse.up(); };
    await move(flat, still); await until('in the middle', () => p0().aim.every((v) => Math.abs(v) < 0.001));
    await move(flat, [0, 0, -20]); await until('right, and it stops at the edge', () => p0().aim[0] === 1);
    await until('at the edge the game feels the whole turn', () => p0().gyro[1] === 20);
    near(p0().feels, [0, 0, 1], 0.02, 'flat'); assert.equal(p0().aim[0], 1);
    await move(flat, [0, 0, 20]); await until('it comes back at once', () => p0().aim[0] < 0.9);
    await move(flat, [0, 0, 1]); const slow = p0().aim[0]; await until('slow turns count too', () => p0().aim[0] < slow - 0.05);
    await move(flat, still); await hold(one, 'center'); await until('center', () => p0().aim.every((v) => Math.abs(v) < 0.001)); await one.mouse.up();
    await move(flat, [10, 0, 0]); await until('up', () => p0().aim[1] > 0.5); assert.ok(Math.abs(p0().aim[0]) < 0.05, 'and only up');
    await middle(); await swing([[0.5, [0, 0, -100]], [0.5, [0, 0, 100]], [1, still]]);   // 50 degrees, three times the way to the edge
    await until('past the edge and back: where it was', () => p0().aim.every((v) => Math.abs(v) < 0.03));
    await middle(); await swing([[3, [0, 0, -2]], [1, still]]); await until('6 slow degrees are 6 degrees', () => Math.abs(p0().aim[0] - 6 / 15) < 0.03);
    await middle(); await swing([[0.25, [20, 0, 0]], [0.5, [0, 120, 0]], [1, still]]); await until('the wrist rolls, the hand stays', () => Math.abs(p0().aim[0]) < 0.05 && Math.abs(p0().aim[1] - 5 / 9) < 0.05);
    await middle();
    const lean = [-Math.sin(Math.PI / 9), 0, Math.cos(Math.PI / 9)];
    await move(lean, still); await until('leaning right', () => Math.abs(p0().roll - 20) < 1);
    near(p0().feels, [-lean[0], 0, lean[2]], 0.02, 'the game feels the phone as it is');
    // Sideways with the Nunchuk: the top of the phone is on the left, up is its right edge
    await one.locator('#tc-nunchuk').click(); await one.locator('#tc-side').click();
    await move([0.5, 0, Math.sqrt(0.75)], still); await hold(one, 'center'); await until('center', () => p0().aim.every((v) => Math.abs(v) < 0.001)); await one.mouse.up();
    await until('held like that = level, not leaning', () => Math.abs(p0().roll) < 1 && Math.abs(p0().feels[1]) < 0.02 && Math.abs(p0().feels[2] - 1) < 0.02);
    // Past upright, in front of the face: still level, and right is right (Dolphin turned the pointer upside down)
    const face = [Math.sin(100 * Math.PI / 180), 0, Math.cos(100 * Math.PI / 180)];
    await move(face, still); await hold(one, 'center'); await one.mouse.up(); await until('level', () => p0().aim.every((v) => Math.abs(v) < 0.001) && Math.abs(p0().feels[2] - 1) < 0.02 && Math.abs(p0().roll) < 1);
    await move(face, face.map((v) => v * -10)); await until('right', () => p0().aim[0] > 0.3); assert.ok(Math.abs(p0().aim[1]) < 0.05, 'and only right');
    await hold(one, 'center'); await one.mouse.up(); await move([0.5, 0, Math.sqrt(0.75)], still); await hold(one, 'center'); await until('center', () => p0().aim.every((v) => Math.abs(v) < 0.001)); await one.mouse.up();
    await move([0.5, 0, Math.sqrt(0.75)], [0, -10, 0]); await until('up', () => p0().aim[1] > 0.3); assert.ok(Math.abs(p0().aim[0]) < 0.1, 'and only up');
    // Sideways without it, a wheel: the pointer waits, the sensors go as they are
    await one.locator('#tc-nunchuk').click(); await move([1, 0.5, 0], [20, 10, -30]);
    await until('as they are', () => p0().roll === 0 && p0().gyro.join() === '20,30,10'); near(p0().feels, [-1, -0.5, 0], 0.02, 'a wheel');
    await one.locator('#tc-side').click();
    // The trackpad: the finger moves the pointer and leaves it there, a quick tap is A, and the phone that turns moves nothing
    await one.locator('#tc-track').click(); await move(flat, [0, 0, -20]); await until('the game still feels it', () => Math.abs(p0().gyro[1] - 20) < 0.5 && p0().roll === 0);
    const glass = async (dx, dy) => { const g = await one.locator('.glass').boundingBox(), [x, y] = [g.x + g.width / 2, g.y + g.height / 2]; await one.mouse.move(x, y); await one.mouse.down(); if (dx || dy) await one.mouse.move(x + dx, y + dy, { steps: 5 }); };
    const points = (x, y) => () => Math.abs(p0().aim[0] - x) < 0.02 && Math.abs(p0().aim[1] - y) < 0.02;
    await until('the pointer waits', points(0, 0)); await glass(65, -39); await until('right and up', points(0.5, 0.5)); await one.mouse.up();
    await new Promise((ok) => { setTimeout(ok, 300); }); assert.ok(points(0.5, 0.5)() && p0().cross === 0 && p0().roll === 0, 'it stays, and a slide is not A');
    await glass(0, 0); await one.mouse.up(); await until('a tap is A', () => p0().cross === 255); await until('and only a moment', () => p0().cross === 0); assert.ok(points(0.5, 0.5)());
    await hold(one, 'center'); await until('center', points(0, 0)); await one.mouse.up();
    await one.locator('#tc-nunchuk').click(); await one.locator('#tc-side').click(); assert.ok(await inside(), 'with the trackpad too');
    await glass(0, 65); await until('sideways, right for who holds it', points(0.5, 0)); await one.mouse.up();
    // The end of a touch that was never told does not leave the trackpad stuck: the next finger has it
    await one.locator('#tc-side').click();
    await one.locator('.glass').evaluate((g) => { const b = g.getBoundingClientRect(); g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 77, clientX: b.x + 20, clientY: b.y + 20 })); });
    const was = p0().aim[0]; await glass(-40, 0); await until('the new finger moves it', () => p0().aim[0] < was - 0.2); await one.mouse.up();
    // Held upright in front of the face, the game still sees a remote that points ahead (or it takes the pointer away), and it is told of the real roll
    await move([0, Math.sin(80 * Math.PI / 180), Math.cos(80 * Math.PI / 180)], still); await until('the level comes along', () => p0().feels[2] > 0.8);
    await move([Math.sin(0.5), 0, Math.cos(0.5)], still); await until('the roll is told', () => Math.abs(p0().roll) > 20);
    await move(flat, [0, 0, -20]); await one.locator('#tc-side').click();
    await one.locator('#tc-track').click(); await one.locator('#tc-side').click(); await one.locator('#tc-nunchuk').click(); await until('off: the phone points again', () => p0().aim[0] > 0.1);
    assert.notEqual(dolphin.raw[0].at(-1), dolphin.raw[0].at(-2), 'never perfectly still: Dolphin would lose the pointer');

    {
        // Its buttons where who plays wants them: dragged, made bigger, swapped, kept for that way of holding it; meanwhile the game hears nothing
        const box = (k) => one.locator(k).boundingBox(), mid = (b) => [b.x + b.width / 2, b.y + b.height / 2], near = (p, q, m = 6) => Math.hypot(p[0] - q[0], p[1] - q[1]) < m;
        const drag = async (from, to) => { await one.mouse.move(...from); await one.mouse.down(); await one.mouse.move(...to, { steps: 4 }); await one.mouse.up(); };
        const a0 = await box('.k-a'), b0 = await box('.k-b');
        await one.locator('#tc-edit').click(); assert.ok(near(mid(await box('.k-b')), mid(b0)), 'opening it moves nothing');
        await drag(mid(a0), [mid(a0)[0] + 20, mid(a0)[1] - 90]); assert.ok(near(mid(await box('.k-a')), [mid(a0)[0] + 20, mid(a0)[1] - 90])); assert.equal(p0().cross, 0, 'no A while it is moved');
        const g = mid(await box('.grip')), w0 = (await box('.k-a')).width; await drag(g, [g[0] - 40, g[1] - 10]); assert.ok(Math.abs((await box('.k-a')).width - (w0 - 40)) < 6);
        const at = [mid(await box('.k-a')), mid(await box('.k-b'))]; await one.locator('#tc-swap').click(); await one.mouse.click(...at[1]);
        assert.ok(near(mid(await box('.k-a')), at[1]) && near(mid(await box('.k-b')), at[0]), 'swapped');
        await one.mouse.move(...mid(await box('.k-b'))); await one.mouse.down(); await one.mouse.move(-300, -300); await one.mouse.up();
        const out = await box('.k-b'), bar = await box('.modes.bar'); assert.ok(out.x >= 0 && out.y >= bar.y + bar.height - 1, 'never off the glass, nor under the bar');
        if (process.env.SHOTS) await one.screenshot({ path: process.env.SHOTS + '/tasti.png' });
        await one.locator('#tc-done').click(); const kept = await box('.k-a'); await hold(one, 'a'); await until('A works where it is now', () => p0().cross === 255); await one.mouse.up();
        await one.locator('#tc-side').click(); assert.equal(await one.locator('.placed').count(), 0, 'sideways has its own'); await one.locator('#tc-side').click();
        // A phone that comes back finds its place, and its buttons where they were; the page closed = no controllers
        await one.reload(); await one.locator('#tc-go').click();
        let now; await until('the buttons are back', async () => { now = await box('.k-a'); return now && near(mid(now), mid(kept)); }); await one.locator('#tc-edit').click(); await one.locator('#tc-reset').click(); await one.locator('#tc-reset').click();
        assert.ok(near(mid(await box('.k-a')), mid(a0)) && !(await one.locator('.placed').count()), 'as at the start');
    }
    await until('back', async () => await page.locator('.tc-players .on').count() === 2);
    assert.equal(await one.locator('#tc-leds i').first().getAttribute('class'), 'on');
    // A line that dies without a word: the phone notices and comes back by itself
    const lights = () => one.locator('#tc-leds .on').count(), stuck = page.evaluate(() => { const end = Date.now() + 6000; while (Date.now() < end); });
    await until('it notices', async () => !(await lights())); await stuck; await until('it is back', async () => await lights() === 1);
    // The page closed and opened again has the same code
    const again = await page.context().newPage(); await page.close(); await again.goto(`${site.base}/pages/telecomando.php`);
    await until('both find the new page', async () => await again.locator('.tc-players .on').count() === 2);
    await again.close();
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
    assert.match(remotes, /Extension = `R3`\nNunchuk\/Buttons\/C = L3/);
    assert.match(remotes, /IMUIR\/Enabled = False/);
    assert.match(remotes, /\[BalanceBoard\]\nDevice = Board/); assert.doesNotMatch(remotes, /Cursor/);
    assert.match(read('WiimoteNew.ini.before-phones'), /Device = Old/);
});

test('it updates a Dolphin set up by an older version', { skip: !python && 'Python missing' }, () => {
    const fs = require('node:fs'), home = fs.mkdtempSync(path.join(site.root, 'home-')), dir = path.join(home, 'dolphin-emu');
    const old = () => spawnSync('python3', ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(path.join(site.root, 'public/assets/telecomando'))}); import telecomandi as t; t.update_dolphin(); print(t.updated)`], { encoding: 'utf8', env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home } }).stdout.trim().split('\n').at(-1);
    fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'Dolphin.ini'), '[Core]\n');
    assert.equal(old(), 'False', 'never set up: nothing to say');
    fs.writeFileSync(path.join(dir, 'WiimoteNew.ini'), '[Wiimote1]\nDevice = DSUClient/0/Phones\nIMUIR/Recenter = L1\n');
    assert.equal(old(), 'True'); assert.match(fs.readFileSync(path.join(dir, 'WiimoteNew.ini'), 'utf8'), /IMUIR\/Enabled = False/);
    assert.equal(old(), 'False', 'once');
});

test('--no-dolphin leaves the settings of Dolphin alone', { skip: !python && 'Python missing' }, () => {
    const start = (...args) => spawnSync('python3', ['-c', `import asyncio, sys; sys.path.insert(0, ${JSON.stringify(path.join(site.root, 'public/assets/telecomando'))}); import telecomandi as t
t.PAGE_PORT = t.DSU_PORT = 0; t.update_dolphin = lambda: print('updated'); asyncio.run(asyncio.wait_for(t.main(), .5))`, ...args], { encoding: 'utf8' }).stdout;
    assert.match(start(), /updated\nReady/); assert.match(start('--no-dolphin'), /^Ready/);
});

test('only the page of the site may speak to the program', { skip: !python && 'Python missing' }, async () => {
    if (!program) await start();   // without Playwright the test of the two phones, that starts it, is skipped
    const http = require('node:http');
    const status = (origin) => new Promise((ok, no) => {
        const r = http.get({ port: 26761, host: '127.0.0.1', headers: { Origin: origin, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'AAAAAAAAAAAAAAAAAAAAAA==' } }, (a) => { a.resume(); ok(a.statusCode); });
        r.on('upgrade', (a, s) => { s.destroy(); ok(a.statusCode); }); r.on('error', no);
    });
    assert.equal(await status('https://evil.example'), 403);
    assert.equal(await status('https://talvera.site.evil.example'), 403);
    assert.equal(await status('https://talvera.site'), 101);
});
