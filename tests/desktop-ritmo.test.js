// tests/desktop-ritmo.test.js — Beat on the desktop (js/os-ritmo.js): the grid with mouse, finger and keys, parts and undo, the file, and the sound measured with numbers:
// every hit of the WAV is on time, of the right length and pitch, nothing is cut, and what is played live is given to the audio clock before its time (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
const open = async (options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options })).newPage();
    p.errors = []; p.posts = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('request', (r) => { if (r.method() !== 'GET') p.posts.push(r.url()); });
    p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.errors.push(m.text()); });
    // every sound given to the loudspeakers: when it was asked and when it must be heard
    await p.addInitScript(() => { localStorage.vb_os_told = '1'; window.starts = []; const old = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (t) { if (this.context instanceof AudioContext) window.starts.push([this.context.currentTime, t]); return old.call(this, t); }; });
    await p.goto(site.base + '/desktop.php'); await p.evaluate(() => { closeWindow('win-terminal'); openWindow('win-beat'); });
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); assert.deepEqual(p.posts, [], 'nothing goes to the server'); await p.context().close(); };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const cell = (p, r, s) => p.locator('.beat-row').nth(r + 1).locator('button.cell').nth(s);
const row = (p, r) => p.evaluate((n) => [...document.querySelectorAll('.beat-row')[n + 1].querySelectorAll('button.cell')].map((c) => (c.getAttribute('aria-pressed') === 'true' ? c.style.getPropertyValue('--n') : '0')).join(''), r);
const OFF = '0'.repeat(16), blank = () => Array(8).fill(OFF);
const song = (more = {}, A = blank()) => ({ v: 1, bpm: 120, swing: 0, vol: Array(8).fill(80), mute: Array(8).fill(false), line: 'A', ...more, parts: { A, B: blank(), C: blank(), D: blank(), ...more.parts } });
const bring = (p, name, s) => p.evaluate(([n, t]) => { fileSystem['~'].children[n] = { type: 'file', content: t, t: Date.now() }; vbBeat(['~', n]); }, [name, typeof s === 'string' ? s : JSON.stringify(s)]);
const named = (p, text) => p.waitForFunction((t) => document.getElementById('beat-name').textContent === t, text);
const closed = (p) => p.waitForFunction(() => !document.getElementById('os-ask').open);
/** Exports the song and gives back its samples, from -1 to 1. */
const exported = async (p, name, s) => {
    await bring(p, name + '.beat', s); await named(p, name + '.beat');
    await p.click('#beat-export'); await p.waitForFunction((n) => document.getElementById('beat-note').textContent.includes('Music/' + n), name);
    const b = Buffer.from(await p.evaluate(async (n) => { const x = new Uint8Array(await (await vbBytes.get(fileSystem['~'].children.Music.children[n + '.wav'].blob)).arrayBuffer()); let t = ''; for (let i = 0; i < x.length; i += 30000) t += String.fromCharCode(...x.subarray(i, i + 30000)); return btoa(t); }, name), 'base64');
    assert.deepEqual([b.toString('latin1', 0, 4), b.readUInt32LE(4), b.toString('latin1', 8, 16), b.readUInt16LE(20), b.readUInt16LE(22), b.readUInt32LE(24), b.readUInt32LE(28), b.readUInt16LE(32), b.readUInt16LE(34), b.readUInt32LE(40)], ['RIFF', b.length - 8, 'WAVEfmt ', 1, 1, 44100, 88200, 2, 16, b.length - 44]);
    return Float32Array.from({ length: (b.length - 44) / 2 }, (x, i) => b.readInt16LE(44 + i * 2) / 32768);
};
const loudest = (x, from = 0, to = x.length) => x.slice(from, to).reduce((a, v) => Math.max(a, Math.abs(v)), 0);
/** When the hits begin, in ms: the sound was silent for 20 ms and is not any more. */
const hits = (x) => { const out = []; let quiet = 1e9; x.forEach((v, i) => { if (Math.abs(v) > 0.004) { if (quiet > 880) out.push(i / 44.1); quiet = 0; } else quiet++; }); return out; };
const strength = (x, hz) => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a += x[i] * Math.cos(2 * Math.PI * hz * i / 44100); b += x[i] * Math.sin(2 * Math.PI * hz * i / 44100); } return Math.hypot(a, b); };

test('the grid: mouse, drag, keys, notes, parts, undo; every cell says what it is', opts, async () => {
    const p = await open();
    assert.equal(await row(p, 0), '1000000010100000', 'a rhythm to start from');
    await p.click('#beat-clear'); assert.equal(await row(p, 0), OFF);
    await cell(p, 0, 4).click(); assert.equal(await row(p, 0), '0000100000000000');
    assert.equal(await cell(p, 0, 4).getAttribute('aria-label'), 'Kick drum, step 5'); assert.equal(await cell(p, 0, 4).getAttribute('aria-pressed'), 'true');
    assert.ok((await p.evaluate(() => window.starts.length)) === 1, 'it is heard at once');
    // a drag turns on, from an on cell it turns off
    const drag = async (r, a, b) => { const [x, y] = await Promise.all([cell(p, r, a).boundingBox(), cell(p, r, b).boundingBox()]); await p.mouse.move(x.x + 9, x.y + 9); await p.mouse.down(); await p.mouse.move(y.x + 9, y.y + 9, { steps: 12 }); await p.mouse.up(); };
    await drag(2, 0, 7); assert.equal(await row(p, 2), '1111111100000000');
    await drag(2, 2, 5); assert.equal(await row(p, 2), '1100001100000000');
    await p.keyboard.press('Control+z'); assert.equal(await row(p, 2), '1111111100000000', 'a drag is one step'); await p.keyboard.press('Control+y'); assert.equal(await row(p, 2), '1100001100000000');
    // the keys
    await cell(p, 5, 0).focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); assert.equal(await row(p, 6), '0500000000000000');
    await p.keyboard.press('8'); assert.equal(await row(p, 6), '0800000000000000'); assert.equal(await cell(p, 6, 1).getAttribute('aria-label'), 'Bass, step 2, note 8');
    await p.click('#beat-notes button:nth-child(3)'); assert.equal(await row(p, 6), '0300000000000000');
    assert.equal(await p.locator('#beat-grid .cell[tabindex="0"]').count(), 1, 'one stop for Tab');
    await cell(p, 6, 1).focus(); await p.keyboard.press('Space'); assert.ok(await p.evaluate(() => document.querySelector('.os-beat').classList.contains('on'))); assert.equal(await row(p, 6), '0300000000000000', 'the space bar plays, it does not touch the cell');
    await p.keyboard.press('Space'); assert.ok(!await p.evaluate(() => document.querySelector('.os-beat').classList.contains('on')));
    // parts, and the song
    await p.click('[data-part="C"]'); assert.equal(await row(p, 6), OFF); await p.click('[data-part="A"]');
    const on = () => p.evaluate(() => document.querySelector('.os-beat').classList.contains('on'));
    await p.keyboard.press('Space'); assert.ok(await on(), 'after a click on a button the space bar plays'); await p.keyboard.press('Space'); assert.ok(!await on());
    await p.keyboard.press('Tab'); await p.keyboard.press('Space'); assert.ok(!await on()); assert.equal(await p.getAttribute('[data-part="B"]', 'aria-pressed'), 'true', 'a button reached with Tab is pressed'); await p.click('[data-part="A"]');
    await p.click('#beat-copy'); assert.equal(await p.getAttribute('[data-part="B"]', 'aria-pressed'), 'true'); assert.equal(await row(p, 6), '0300000000000000');
    await p.click('#beat-add'); assert.equal(await p.textContent('#beat-line'), 'AAABB'); await p.click('#beat-line button:first-child'); assert.equal(await p.textContent('#beat-line'), 'AABB');
    assert.match(await p.textContent('#beat-long'), /Song: 0:09 · WAV 807\.2 KB/); assert.match(await p.textContent('#beat-state'), /changed/);
    await end(p);
});

test('the file: a small text, opened with a double click, saved again, asked for before it is lost; a broken one is refused', opts, async () => {
    const p = await open();
    await cell(p, 5, 3).click(); await p.fill('#beat-bpm', '95'); await p.fill('#beat-swing', '40'); await p.keyboard.press('Control+s'); await p.fill('#ask-field', 'mine'); await p.click('#ask-yes'); await closed(p); await named(p, 'Desktop/mine.beat');
    const kept = () => p.evaluate(() => JSON.parse(localStorage.vectorbox_vfs)['~'].children.Desktop.children['mine.beat']), first = await kept();
    assert.ok(first.content.length < 1000 && !first.blob); assert.deepEqual([JSON.parse(first.content).bpm, JSON.parse(first.content).swing, JSON.parse(first.content).parts.A[5]], [95, 40, '0001000000000000']);
    await cell(p, 5, 4).click(); await p.click('#win-beat .win-btn-close'); await p.click('#ask-no'); await closed(p); assert.equal(await row(p, 5), '0001100000000000');
    await p.click('#win-beat .win-btn-close'); await p.click('#ask-yes'); await p.waitForFunction(() => document.getElementById('win-beat').classList.contains('hidden')); assert.equal(JSON.parse((await kept()).content).parts.A[5], '0001100000000000');
    await p.reload(); await p.evaluate(() => { closeWindow('win-terminal'); openWindow('win-files'); }); await p.locator('#files-side button', { hasText: 'Desktop' }).click();
    await p.locator('#files-list li[data-name="mine.beat"] .item').dblclick(); await named(p, 'Desktop/mine.beat'); assert.equal(await row(p, 5), '0001100000000000'); assert.equal(await p.inputValue('#beat-bpm'), '95');
    // the dialog closes a moment before its answer arrives: wait for the rhythm, not for the dialog
    // nothing changed: it closes without asking. A new rhythm from the list
    await p.click('#beat-new'); await p.selectOption('#ask-list', 'Trap'); await p.click('#ask-yes'); await p.waitForFunction(() => document.getElementById('beat-bpm').value === '140'); assert.equal(await p.textContent('#beat-name'), 'Not saved yet');
    await p.click('#beat-new'); await p.click('#ask-other'); await p.waitForFunction(() => !document.querySelector('#beat-grid [aria-pressed="true"].cell'));
    await p.click('#beat-export'); await p.locator('#ask-text', { hasText: 'empty' }).waitFor(); await p.click('#ask-yes'); await closed(p);
    for (const bad of ['{', '{}', 'null', JSON.stringify(song({ line: 'AZ' })), JSON.stringify(song({ bpm: '9' })), JSON.stringify(song({ parts: { B: ['<b>'] } })), JSON.stringify(song({ vol: [1] }))]) { await bring(p, 'bad.beat', bad); await p.locator('#ask-text', { hasText: 'damaged' }).waitFor(); await p.click('#ask-yes'); await closed(p); }
    await bring(p, 'wild.beat', song({ bpm: 9999, swing: -5, vol: Array(8).fill(1e9), extra: '<img>' })); await named(p, 'wild.beat'); assert.deepEqual([await p.inputValue('#beat-bpm'), await p.inputValue('#beat-swing')], ['180', '0']);
    await end(p);
});

test('the WAV: each sound has its length and its pitch, hits are on time, swing moves the even ones, nothing is cut; it opens in Music', opts, async () => {
    const p = await open(), A = (r, digits) => { const a = blank(); a[r] = digits; return a; };
    // [how long it is heard at least and at most (ms), the frequency that must win over its neighbours]
    const SOUNDS = [[350, 450, 50], [150, 250], [40, 90], [350, 500], [120, 250], [300, 400, 105], [450, 500, 55], [600, 700, 440]], x = [];
    for (const [r, [min, max, hz]] of SOUNDS.entries()) {
        const s = x[r] = await exported(p, 'sound' + r, song({}, A(r, '1000000000000000')));
        assert.equal(s.length, 2 * 44100 + 35280, 'two seconds and the tail');
        const ends = s.findLastIndex((v) => Math.abs(v) > 0.002) / 44.1; assert.ok(ends > min && ends <= max, `sound ${r} ends at ${ends} ms`);
        assert.ok(loudest(s) > 0.1 && loudest(s) < 0.6, `sound ${r}: ${loudest(s)}`); assert.ok(Math.abs(s[0]) < 0.01, 'it starts from nothing');
        if (hz) { const part = s.slice(4410, 17640); for (const other of [hz * 0.8, hz * 1.25]) assert.ok(strength(part, hz) > 2 * strength(part, other), `sound ${r} is at ${hz} Hz`); }
    }
    const high = (s) => { let n = 0; for (let i = 1; i < 2205; i++) if (s[i - 1] < 0 !== s[i] < 0) n++; return n * 10; };   // crossings: the hats are the highest sounds, the kick the lowest
    assert.ok(high(x[2]) > 4000 && high(x[3]) > 4000 && high(x[0]) < 400, [high(x[2]), high(x[3]), high(x[0])].join());
    // the notes: only the five of the scale, on both rows
    const scale = [0, 3, 5, 7, 10, 12, 15, 17];
    for (const [r, low] of [[6, 55], [7, 440]]) {
        const s = await exported(p, 'scale' + r, song({}, A(r, '1020304050607080')));
        scale.forEach((up, i) => { const part = s.slice(i * 11025 + 400, i * 11025 + 10600), all = Array.from({ length: 19 }, (v, n) => strength(part, low * 2 ** ((n - 0) / 12))); assert.equal(all.indexOf(Math.max(...all)), up, `row ${r}, note ${i + 1}`); });
    }
    // on time: 16 hats at 90 a minute, then with all the swing (a triplet: the even ones a third of a step later); two parts, one after the other
    const near = (got, want) => { assert.equal(got.length, want.length, got.join()); got.forEach((t, i) => assert.ok(Math.abs(t - want[i]) < 1, `hit ${i}: ${t} instead of ${want[i]}`)); }, step = 15000 / 90;
    near(hits(await exported(p, 'even', song({ bpm: 90 }, A(2, '1'.repeat(16))))), Array.from({ length: 16 }, (v, i) => i * step));
    near(hits(await exported(p, 'swing', song({ bpm: 90, swing: 100 }, A(2, '1'.repeat(16))))), Array.from({ length: 16 }, (v, i) => (i + (i % 2) / 3) * step));
    near(hits(await exported(p, 'line', song({ bpm: 90, line: 'ABBA', parts: { B: A(2, '0000100000000000') } }, A(2, '1000000000000000')))), [0, 20, 36, 48].map((i) => i * step));
    // the open hat is stopped by the closed one, in the next bar too
    const open1 = await exported(p, 'open', song({ line: 'AB', parts: { B: A(2, '1000000000000000') } }, A(3, '0000000000000010'))); assert.ok(loudest(open1, 82688, 88100) > 0.05); assert.ok(loudest(open1, 88200 + 4500, 88200 + 11025) < 0.002);
    // a muted row and a volume at zero are not there; everything together at full volume is not cut
    assert.equal(loudest(await exported(p, 'mute', song({ mute: [true, ...Array(7).fill(false)], vol: [80, 0, 80, 80, 80, 80, 80, 80] }, ['1'.repeat(16), '1'.repeat(16), ...blank().slice(2)]))), 0);
    const all = await exported(p, 'all', song({ vol: Array(8).fill(100), bpm: 180 }, Array(8).fill('8'.repeat(16)))); assert.ok(loudest(all) > 0.9 && loudest(all) < 0.9999); assert.ok(all.every((v, i) => !i || Math.abs(v) < 0.9995 || all[i - 1] !== v), 'no flat top');
    // the longest song, all the parts full
    const full = Array(8).fill('5'.repeat(16)), long = await exported(p, 'long', song({ bpm: 60, line: 'AABBCCDDACADBDCBAABBCCDDACADBDCB', parts: { B: full, C: full, D: full } }, full)); assert.equal(long.length, 32 * 4 * 44100 + 35280);
    assert.match(await p.textContent('#beat-note'), /Saved in File: Music\/long\.wav, 10\.8 MB/);
    await p.click('#beat-music'); await p.waitForFunction(() => document.getElementById('music-title').textContent === 'long' && document.querySelector('.os-music').classList.contains('on'));
    await p.waitForFunction(() => /2:08/.test(document.getElementById('music-all').textContent));
    await end(p);
});

test('live: every sound is given to the clock before its time and evenly, also when the page is slow; the lights follow; closed or stopped nothing goes on', opts, async () => {
    const p = await open(), hats = blank(); hats[2] = '1'.repeat(16);
    await bring(p, 'live.beat', song({ bpm: 150, line: 'AB', parts: { B: hats } }, hats)); await named(p, 'live.beat');
    await p.evaluate(() => { window.starts = []; window.lights = []; new MutationObserver(() => { const i = [...document.querySelectorAll('.beat-ruler .cell')].findIndex((e) => e.classList.contains('now')); if (i >= 0 && window.lights.at(-1) !== i) window.lights.push(i); }).observe(document.querySelector('.beat-ruler'), { subtree: true, attributes: true }); });
    await p.click('#beat-whole'); await p.click('#beat-play');
    await p.evaluate(async () => { for (let i = 0; i < 20; i++) { const t = performance.now(); while (performance.now() - t < 60); await new Promise((r) => { setTimeout(r, 40); }); } });   // the page is busy more than half of the time
    const { starts, lights } = await p.evaluate(() => ({ starts: window.starts, lights: window.lights }));
    assert.ok(starts.length >= 18, starts.length + ' hits'); assert.ok(starts.every(([asked, t]) => t > asked), 'none is late');
    starts.slice(1).forEach(([, t], i) => assert.ok(Math.abs(t - starts[i][1] - 0.1) < 1e-6, `step ${i}: ${t - starts[i][1]}`));
    assert.ok(lights.length > 10); lights.slice(1).forEach((l, i) => assert.ok([1, 2].includes((l - lights[i] + 16) % 16), lights.join()));
    await p.waitForFunction(() => document.querySelector('#beat-line button:nth-child(2)').classList.contains('now') && document.querySelector('[data-part="B"]').classList.contains('now'));
    const count = () => p.evaluate(() => window.starts.length);
    await p.click('#win-beat .win-btn-min'); const n = await count(); await p.waitForTimeout(400); assert.ok(await count() > n, 'put away it goes on');
    await p.evaluate(() => openWindow('win-beat')); await p.click('#beat-play'); const m = await count(); await p.waitForTimeout(300); assert.equal(await count(), m); assert.equal(await p.locator('.os-beat .now').count(), 0);
    await p.click('#beat-play'); await p.click('#win-beat .win-btn-close'); const k = await count(); await p.waitForTimeout(300); assert.equal(await count(), k, 'closed: silence');
    await end(p);
});

test('on a phone: eight steps at a time or the volumes, everything fits, a finger draws', opts, async () => {
    const p = await open(PHONE);
    assert.equal(await p.locator('#beat-grid button.cell:visible').count(), 64); assert.equal(await p.locator('#beat-grid input:visible').count(), 0);
    const b = await cell(p, 5, 0).boundingBox(); assert.ok(b.width >= 30 && b.height >= 36, JSON.stringify(b)); assert.equal(await p.evaluate(() => { const e = document.querySelector('.os-beat'); return e.scrollWidth - e.clientWidth; }), 0);
    const cdp = await p.context().newCDPSession(p), e = await cell(p, 5, 6).boundingBox(), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: b.y + 15 }] });
    await touch('touchStart', b.x + 15); for (let i = 1; i <= 12; i++) await touch('touchMove', b.x + 15 + (e.x - b.x) * i / 12); await touch('touchEnd');
    assert.equal(await row(p, 5), '1111111000000000');
    await p.waitForTimeout(500);   // Chrome does not make a click of a tap that comes right after a drag
    await p.tap('[data-see="1"]'); await cell(p, 5, 15).waitFor(); assert.ok(!await cell(p, 5, 0).isVisible()); await cell(p, 5, 15).tap(); await p.waitForFunction(() => document.activeElement.vbAt?.[1] === 15); assert.equal(await row(p, 5), '1111111000000001');
    await p.tap('[data-see="vol"]'); await p.locator('#beat-grid input').first().waitFor(); assert.equal(await p.locator('#beat-grid input:visible').count(), 8); assert.equal(await p.locator('#beat-grid button.cell:visible').count(), 0);
    await p.tap('#win-beat .win-btn-back'); await p.locator('#os-ask').waitFor(); await p.tap('#ask-no'); await closed(p); await p.locator('#beat-grid').waitFor(); assert.equal(await row(p, 5), '1111111000000001');
    await end(p);
});
