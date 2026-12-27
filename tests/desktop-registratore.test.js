// tests/desktop-registratore.test.js — Recorder on the desktop (js/os-registratore.js) and its sounds inside Beat (js/os-ritmo.js), with the pretend microphone of Chromium: record, cut, change, save, open again,
// a row of Beat, a voice over the song measured in the WAV, the file that keeps them; and the microphone is really off after stop, close, put away, hidden page and a permission given too late (needs Playwright, else skipped)
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return {}; } })();
const opts = { skip: !chromium && 'Playwright missing' };

let site, browser;
before(async () => { if (!chromium) return; site = await startSite({ CSP_ENFORCE: 'true' }); browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }); });
after(async () => { if (!chromium) return; await browser.close(); await site.stop(); });
/** `win`: the window to open. init: more of the page before it starts. */
const open = async (win = 'win-rec', init = null, options = {}) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'en-US', ...options })).newPage();
    p.errors = []; p.posts = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('request', (r) => { if (r.method() !== 'GET') p.posts.push(r.url()); });
    p.on('console', (m) => { if (/Content Security Policy|Permissions policy/i.test(m.text())) p.errors.push(m.text()); });
    // every microphone that was given, and how many times it was asked
    await p.addInitScript(() => { localStorage.vb_os_told = '1'; window.mics = []; window.asks = 0; const old = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (c) => { window.asks++; const s = await old(c); window.mics.push(...s.getTracks()); return s; }; });
    if (init) await p.addInitScript(init);
    await p.goto(site.base + '/desktop.php'); await p.evaluate((w) => { closeWindow('win-terminal'); openWindow(w); }, win);
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); assert.deepEqual(p.posts, [], 'nothing goes to the server'); await p.context().close(); };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const states = (p) => p.evaluate(() => window.mics.map((t) => t.readyState).join());
const has = (p, sel, cls, yes = true) => p.waitForFunction(([s, c, y]) => document.querySelector(s).classList.contains(c) === y, [sel, cls, yes]);
/** Until it has recorded for most of a second (the beeps are twice a second); the time of the recording before is wiped first. */
const goes = (p, n) => p.evaluate(() => { document.getElementById('rec-time').textContent = ''; }).then(() => p.waitForFunction((x) => window.mics.length === x && document.getElementById('rec-time').textContent > '0:00.8', n));
const live = (p, sel = '.os-rec') => has(p, sel, 'live');
const text = (p, id, re) => p.waitForFunction(([i, r]) => new RegExp(r).test(document.getElementById(i).textContent), [id, re.source]);
const closed = (p) => p.waitForFunction(() => !document.getElementById('os-ask').open);
const slide = (p, id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }, [id, v]);
const record = async (p, ms) => { await p.click('#rec-go'); await live(p); await p.waitForFunction((s) => parseFloat(document.getElementById('rec-time').textContent.slice(2)) >= s, ms / 1000); await p.click('#rec-go'); await has(p, '.os-rec', 'some'); };
/** The samples of a WAV in ~/Music, from -1 to 1. */
const wav = async (p, name) => {
    const b = Buffer.from(await p.evaluate(async (n) => { const x = new Uint8Array(await (await vbBytes.get(fileSystem['~'].children.Music.children[n].blob)).arrayBuffer()); let t = ''; for (let i = 0; i < x.length; i += 30000) t += String.fromCharCode(...x.subarray(i, i + 30000)); return btoa(t); }, name), 'base64');
    assert.deepEqual([b.toString('latin1', 0, 4), b.readUInt32LE(4), b.readUInt16LE(22), b.readUInt32LE(24), b.readUInt16LE(34), b.readUInt32LE(40)], ['RIFF', b.length - 8, 1, 44100, 16, b.length - 44]);
    return Float32Array.from({ length: (b.length - 44) / 2 }, (x, i) => b.readInt16LE(44 + i * 2) / 32768);
};
const save = async (p, name) => { await p.click('#rec-save'); await p.fill('#ask-field', name); await p.click('#ask-yes'); await closed(p); await text(p, 'rec-note', new RegExp('Music/' + name)); return wav(p, name); };
/** Two sounds are the same, number by number (`by`: how far they may be; a sound kept in a file is rounded to 16 bits). Never assert.deepEqual here: when it fails Node writes the difference of all the samples and takes gigabytes. */
const same = (a, b, why, by = 0) => { const i = a.length === b.length ? a.findIndex((v, n) => Math.abs(v - b[n]) > by) : -2; assert.ok(i === -1, `${why}: ${i === -2 ? `${a.length} numbers instead of ${b.length}` : `number ${i} is ${a[i]} instead of ${b[i]}`}`); };
const loudest = (x, from = 0, to = x.length) => x.slice(from, to).reduce((a, v) => Math.max(a, Math.abs(v)), 0);
const strength = (x, hz) => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a += x[i] * Math.cos(2 * Math.PI * hz * i / 44100); b += x[i] * Math.sin(2 * Math.PI * hz * i / 44100); } return Math.hypot(a, b); };
/** When the sounds begin, in ms: it was quiet for 20 ms and is not any more. */
const hits = (x, loud = 0.02) => { const out = []; let quiet = 1e9; x.forEach((v, i) => { if (Math.abs(v) > loud) { if (quiet > 880) out.push(i / 44.1); quiet = 0; } else quiet++; }); return out; };
/** Opens in the Recorder a sound made here: `fn` gives its samples from the time in seconds. */
const give = async (p, name, seconds, fn) => {
    const n = Math.round(44100 * seconds), b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(fn(i / 44100) * 32767), 44 + i * 2);
    await p.setInputFiles('#rec-file', { name, mimeType: 'audio/wav', buffer: b }); await text(p, 'rec-name', new RegExp('^' + name.replace('.wav', '') + '$'));
};
const OFF = '0'.repeat(16), blank = (n = 8) => Array(n).fill(OFF);
const song = (more = {}, A = blank()) => ({ v: 1, bpm: 120, swing: 0, vol: Array(A.length).fill(80), mute: Array(A.length).fill(false), line: 'A', ...more, parts: { A, B: blank(A.length), C: blank(A.length), D: blank(A.length), ...more.parts } });
const beat = async (p, name, s) => { await p.evaluate(([n, t]) => { fileSystem['~'].children[n] = { type: 'file', content: t, t: Date.now() }; vbBeat(['~', n]); }, [name, JSON.stringify(s)]); await p.waitForFunction((n) => document.getElementById('beat-name').textContent === n, name); };
const exported = async (p) => { const before = await p.evaluate(() => Object.keys(fileSystem['~'].children.Music?.children || {})); await p.click('#beat-export'); await p.waitForFunction((b) => Object.keys(fileSystem['~'].children.Music?.children || {}).some((n) => !b.includes(n)) && !document.getElementById('beat-export').disabled, before); return wav(p, (await p.evaluate(() => Object.keys(fileSystem['~'].children.Music.children))).find((n) => !before.includes(n))); };
const kept = (p, name) => p.evaluate((n) => JSON.parse(JSON.parse(localStorage.vectorbox_vfs)['~'].children[n].content), name);
const places = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('vb_os'); r.onsuccess = () => { const q = r.result.transaction('bytes').objectStore('bytes').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));

test('record, cut, save, open again: the microphone is asked for only by Record and is off after Stop; what was recorded can always come back', opts, async () => {
    const p = await open();
    assert.equal(await p.evaluate(() => window.asks), 0, 'opening the window asks nothing'); assert.ok(await p.isDisabled('#rec-play'));
    await record(p, 1600); assert.equal(await states(p), 'ended');
    assert.match(await p.textContent('#rec-size'), /WAV 1\d\d(\.\d)? KB/); assert.ok(!await p.isDisabled('#rec-play'));
    const all = await save(p, 'one.wav'); assert.ok(all.length > 1.5 * 44100 && all.length < 2.6 * 44100, all.length + ''); assert.ok(Math.abs(loudest(all) - 0.9) < 0.01, 'the right volume'); assert.ok(hits(all).length >= 3, 'the beeps are there');
    // the handles, also with the keys
    await slide(p, 'rec-from', 0.5); await slide(p, 'rec-to', 1.2); assert.equal(await p.textContent('#rec-time'), '0:00.7');
    await p.focus('#rec-to'); await p.keyboard.press('ArrowLeft'); await slide(p, 'rec-from', 5); assert.ok(await p.evaluate(() => document.getElementById('rec-to').value - document.getElementById('rec-from').value) >= 0.049, 'they never cross');
    await p.click('#rec-undo'); assert.equal((await save(p, 'cut.wav')).length, Math.round(0.69 * 44100));
    await p.click('#rec-first'); same(await save(p, 'again.wav'), all, 'the first sound was never touched');
    // listening: it starts and ends by itself; the space bar too
    await slide(p, 'rec-to', 0.4); await p.click('#rec-play'); await has(p, '.os-rec', 'on'); await has(p, '.os-rec', 'on', false);
    await p.focus('#rec-from'); await p.keyboard.press('Space'); await has(p, '.os-rec', 'on'); await p.keyboard.press('Space'); await has(p, '.os-rec', 'on', false);
    // it is not saved: closing asks, and "Do not save" lets it go
    await p.click('#win-rec .win-btn-close'); await p.locator('#ask-text', { hasText: 'Save the recording' }).waitFor(); await p.click('#ask-no'); await closed(p); assert.ok(await p.isVisible('#rec-go'));
    await p.click('#win-rec .win-btn-close'); await p.click('#ask-other'); await p.waitForFunction(() => document.getElementById('win-rec').classList.contains('hidden'));
    await p.evaluate(() => openWindow('win-rec')); assert.ok(await p.isDisabled('#rec-play'), 'nothing is left in it');
    await p.click('#rec-open'); await p.selectOption('#ask-list', '~/Music/cut.wav'); await p.click('#ask-yes'); await closed(p); await text(p, 'rec-name', /^cut$/); assert.equal(await p.textContent('#rec-time'), '0:00.6');
    await p.click('#win-rec .win-btn-close'); assert.ok(!await p.isVisible('#rec-go'), 'nothing changed: it closes without asking');
    await end(p);
});

test('what can be done to a sound, measured: speed keeps the note, pitch keeps the length, backwards, echo, three minutes at most, a sound that is not one', opts, async () => {
    const p = await open(), tone = (t) => (t < 1 ? 0.3 * Math.sin(2 * Math.PI * 440 * t) : 0);   // one second of A, one of silence
    const wins = (x, hz) => { const part = x.slice(8820, 26460); for (const o of [0.84, 0.92, 1.09, 1.19]) assert.ok(strength(part, hz) > 3 * strength(part, hz * o), `${hz} Hz wins over ${hz * o}`); };
    const lasts = (x) => x.findLastIndex((v) => Math.abs(v) > 0.05) / 44100, near = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} instead of ${b}`);
    await give(p, 'tone.wav', 2, tone);
    await slide(p, 'rec-speed', 200); let x = await save(p, 'fast.wav'); near(x.length / 44100, 1, 0.001); near(lasts(x), 0.5, 0.05); wins(x.slice(0, 22050), 440);
    await slide(p, 'rec-speed', 50); x = await save(p, 'slow.wav'); near(x.length / 44100, 4, 0.001); near(lasts(x), 2, 0.05); wins(x, 440); assert.ok(loudest(x) > 0.89 && loudest(x) < 0.91);
    const quiet = Array.from({ length: 30 }, (v, i) => loudest(x, 4410 + i * 2205, 6615 + i * 2205)); assert.ok(Math.min(...quiet) > 0.75, 'no holes: ' + quiet.map((v) => v.toFixed(2)));
    await slide(p, 'rec-speed', 100); await slide(p, 'rec-pitch', 12); x = await save(p, 'high.wav'); near(x.length / 44100, 2, 0.001); near(lasts(x), 1, 0.05); wins(x, 880);
    await slide(p, 'rec-pitch', -12); x = await save(p, 'low.wav'); near(x.length / 44100, 2, 0.001); wins(x, 220);
    await slide(p, 'rec-pitch', 0); await p.click('#rec-back'); x = await save(p, 'back.wav'); assert.ok(loudest(x, 0, 43000) < 0.001 && loudest(x, 45000) > 0.8);
    await p.click('#rec-first'); await slide(p, 'rec-to', 0.1); await p.click('#rec-echo'); await p.click('#rec-loud'); x = await save(p, 'echo.wav'); assert.equal(x.length, 4410 + 4 * 12348);
    for (let i = 0; i < 5; i++) near(loudest(x, i * 12348, i * 12348 + 4410), 0.3 * 0.45 ** i, 0.01);
    await give(p, 'long.wav', 200, (t) => (t % 1 < 0.1 ? 0.5 : 0)); assert.equal(await p.textContent('#rec-time'), '3:00.0'); assert.match(await p.textContent('#rec-note'), /three minutes/); assert.match(await p.textContent('#rec-size'), /15\.1 MB/);
    await slide(p, 'rec-speed', 105); const t0 = Date.now(); await save(p, 'big.wav'); assert.ok(Date.now() - t0 < 20000, `${Date.now() - t0} ms`);
    await p.setInputFiles('#rec-file', { name: 'no.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not a sound') }); await p.locator('#ask-text', { hasText: 'cannot read' }).waitFor(); await p.click('#ask-yes');
    await end(p);
});

test('the microphone is off: window closed, put away, page hidden or left, and when the permission comes after the window was closed; a refusal is explained', opts, async () => {
    const p = await open(), hide = (v) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, v), start = async (n) => { await p.click('#rec-go'); await live(p); await goes(p, n); assert.match(await states(p), /live$/); assert.ok(await p.evaluate(() => document.querySelector('.os-rec').classList.contains('on')), 'the screen saver stays away'); };
    await start(1); await hide(true); assert.equal(await states(p), 'ended'); await hide(false); await text(p, 'rec-note', /put away/); assert.ok(!await p.isDisabled('#rec-play'), 'what came before is kept');
    await p.click('#rec-go'); await p.click('#ask-other'); await live(p); await goes(p, 2); await p.click('#win-rec .win-btn-min'); assert.match(await states(p), /ended$/);
    await p.evaluate(() => openWindow('win-rec')); await p.click('#rec-go'); await p.click('#ask-other'); await goes(p, 3);
    await p.evaluate(() => closeWindow('win-rec')); assert.match(await states(p), /ended$/); await p.click('#ask-other'); await p.waitForFunction(() => document.getElementById('win-rec').classList.contains('hidden'));
    await p.evaluate(() => openWindow('win-rec')); await start(4); await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide'))); assert.match(await states(p), /ended$/);
    await p.click('#rec-go'); await p.click('#ask-other'); await goes(p, 5); await p.evaluate(() => { window.mics.at(-1).dispatchEvent(new Event('ended')); }); await text(p, 'rec-note', /taken away/); assert.match(await states(p), /ended$/);
    // the browser is still asking: closed in the meantime, then the permission comes
    await p.evaluate(() => { const old = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => { window.allow = r; }); return old(c); }; });
    await p.click('#rec-go'); await p.click('#ask-other'); await p.waitForFunction(() => window.allow); await p.evaluate(() => { closeWindow('win-rec'); window.allow(); }); await p.waitForFunction(() => window.mics.length === 6 && window.mics[5].readyState === 'ended');
    await p.evaluate(() => { openWindow('win-rec'); navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }); await p.click('#rec-go'); await p.locator('#ask-text', { hasText: 'blocked' }).waitFor(); await p.click('#ask-yes'); await closed(p); await has(p, '.os-rec', 'live', false);
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotFoundError'); }; openWindow('win-beat'); }); await p.click('#beat-own'); await p.locator('#ask-text', { hasText: 'cannot find a microphone' }).waitFor(); await p.click('#ask-yes'); await has(p, '.os-beat', 'live', false); assert.ok(!await p.evaluate(() => document.getElementById('beat-grid').inert));
    const head = await (await fetch(site.base + '/desktop.php')).headers.get('permissions-policy'); assert.match(head, /microphone=\(self\)/); assert.match(head, /camera=\(\)/); assert.match((await fetch(site.base + '/pages/giochi.php')).headers.get('permissions-policy'), /microphone=\(\)/);
    await end(p);
});

test('a sound becomes a row of Beat: on time, two seconds at most, over the bars; name, volume, file, undo; without its bytes the row is silent and it is said', opts, async () => {
    const p = await open(), old = song({ bpm: 180 }); await beat(p, 'mine.beat', old); assert.ok(!await p.isVisible('.beat-who'));
    await p.evaluate(() => openWindow('win-rec')); await give(p, 'boom.wav', 3, (t) => (t < 0.3 ? 0 : 0.2 * Math.sin(2 * Math.PI * 330 * t)));   // silence, then a long note
    await p.click('#rec-beat'); await p.fill('#ask-field', '<b>Boom</b>'); await p.click('#ask-yes'); await closed(p);
    const own = p.locator('.beat-row:visible').nth(9), cell = (s) => own.locator('button.cell').nth(s); assert.equal(await own.locator('.beat-name').textContent(), '<b>Boom</b>'); assert.equal(await cell(4).getAttribute('aria-label'), '<b>Boom</b>, step 5');
    await cell(15).click(); assert.equal(await cell(15).getAttribute('aria-pressed'), 'true'); for (let i = 0; i < 2; i++) { await p.click('[data-part="B"]'); await p.click('#beat-add'); } await p.click('[data-part="A"]');   // A B B: the note rings over the two empty bars
    let x = await exported(p); const bar = 60 / 180 * 4, at = 15 * bar / 16; assert.equal(x.length, 3 * Math.round(bar * 44100) + 88200);
    assert.ok(Math.abs(hits(x)[0] / 1000 - at) < 0.004, `${hits(x)[0]}`); const last = x.findLastIndex((v) => Math.abs(v) > 0.01) / 44100; assert.ok(Math.abs(last - at - 2) < 0.02, `it ends after two seconds: ${last - at}`); assert.ok(last > 2 * bar, 'in the third bar');
    const wave = x.slice(Math.round((at + 0.01) * 44100), Math.round((at + 1.98) * 44100)); assert.ok(wave.every((v, i) => !i || Math.abs(v - wave[i - 1]) < 0.06), 'no jump where two bars meet'); assert.equal(hits(x).length, 1);
    // the file
    await p.keyboard.press('Control+s'); await p.waitForFunction(() => /only in this browser/.test(document.getElementById('beat-state').textContent)); const f = await kept(p, 'mine.beat'); assert.equal(f.mine[0].name, '<b>Boom</b>'); assert.equal(f.mine[0].size, 44 + 88200 * 2); assert.equal(f.parts.A[8], OFF.slice(1) + '1');
    assert.ok((await places(p)).includes(f.mine[0].blob)); assert.ok(await p.evaluate((n) => vbBytes.total() >= n, f.mine[0].size), 'it counts for the space');
    await p.reload(); await p.evaluate(() => { closeWindow('win-terminal'); vbBeat(['~', 'mine.beat']); }); await p.waitForFunction(() => !document.querySelector('.beat-name.gone') && document.querySelector('.beat-who').offsetParent); same(await exported(p), x, 'opened again it is the same song', 1e-4);
    // remove, undo, save, and the bytes go only when no song has them
    const more = () => p.locator('.beat-row:visible .beat-more').first().click(), menu = (t) => p.locator('#os-context button', { hasText: t }).click(); await more(); await menu('Rename'); await p.fill('#ask-field', 'Bum'); await p.click('#ask-yes'); await closed(p); assert.equal(await own.locator('.beat-name').textContent(), 'Bum');
    await more(); await menu('Remove'); assert.ok(!await p.isVisible('.beat-who')); await p.click('#beat-undo'); assert.equal(await cell(15).getAttribute('aria-pressed'), 'true'); await p.click('#beat-redo'); await p.keyboard.press('Control+s'); await p.waitForFunction(async (id) => !await vbBytes.get(id), f.mine[0].blob);
    await p.click('#beat-undo'); await p.keyboard.press('Control+s'); await p.waitForFunction(async (id) => !!await vbBytes.get(id), f.mine[0].blob);
    await p.evaluate(async (id) => { const c = fileSystem['~'].children; c['copy.beat'] = structuredClone(c['mine.beat']); delete c['mine.beat']; vbBytes.free([c['copy.beat']]); }, f.mine[0].blob); await p.waitForTimeout(100); assert.ok((await places(p)).includes(f.mine[0].blob), 'a copy still needs them');
    await p.evaluate(async (id) => { await vbBytes.del(id); saveFileSystem(); }, f.mine[0].blob); await p.reload(); await p.evaluate(() => { closeWindow('win-terminal'); vbBeat(['~', 'copy.beat']); }); await text(p, 'beat-note', /not in this browser.*Bum/); await cell(0).click(); await p.click('#beat-play'); await p.click('#beat-play'); assert.equal(loudest(await exported(p)), 0);
    // recorded from the empty row, up to four; the fifth asks which one goes
    const add = async () => { await p.click('#beat-own'); await p.locator('#os-ask').waitFor({ timeout: 9000 }); await p.click('#ask-yes'); await closed(p); };
    await add(); await add(); await add(); assert.equal(await p.locator('.beat-row:visible .beat-more').count(), 4); assert.ok(!await p.isVisible('#beat-own')); assert.match(await states(p), /^ended(,ended)*$/);
    await p.evaluate(() => vbBeatSound(Float32Array.from({ length: 9000 }, (v, i) => Math.sin(i / 9)), 'five')); await p.locator('#ask-text', { hasText: 'already four' }).waitFor(); await p.selectOption('#ask-list', '3'); await p.click('#ask-yes'); await p.waitForFunction(() => !document.getElementById('ask-field').hidden); await p.click('#ask-yes'); await closed(p); assert.equal(await p.locator('.beat-row:visible .beat-name').last().textContent(), 'five');
    for (const bad of [{ mine: [{ name: 'x', blob: '../x', size: 1 }] }, { mine: [{ name: 'x', blob: 'a'.repeat(24), size: 1 }] }, { voice: { blob: 'a'.repeat(24) } }]) { await p.evaluate((t) => { fileSystem['~'].children['bad.beat'] = { type: 'file', content: t }; vbBeat(['~', 'bad.beat']); }, JSON.stringify(song(bad))); await p.locator('#ask-text', { hasText: 'damaged' }).waitFor(); await p.click('#ask-yes'); await closed(p); }
    await end(p);
});

/** In place of the microphone, one that hears the loudspeakers: what the song gives them, after the time they take (80 ms, as a real sound card says). */
const EAR = () => {
    Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => 0.08 });
    const old = AudioNode.prototype.connect, ears = new Map();
    const ear = (ctx) => { if (!ears.has(ctx)) { const air = ctx.createDelay(1), mic = ctx.createMediaStreamDestination(); air.delayTime.value = 0.08; old.call(air, mic); ears.set(ctx, { air, mic }); } return ears.get(ctx); };
    AudioNode.prototype.connect = function (to, ...more) { if (to instanceof AudioDestinationNode && this.context instanceof AudioContext && this instanceof WaveShaperNode) old.call(this, ear(this.context).air); window.lastCtx = this.context instanceof AudioContext ? this.context : window.lastCtx; return old.call(this, to, ...more); };
    navigator.mediaDevices.getUserMedia = async () => { const s = ear(window.lastCtx).mic.stream.clone(); window.mics.push(...s.getTracks()); return s; };
};
test('a voice over the song: in the WAV it is where it was sung, it moves by what the slider says, and it is mixed as it is played', opts, async () => {
    const p = await open('win-beat', EAR), A = blank(); A[4] = '1000001000100000'; A[1] = '0000000000000100';
    await beat(p, 'sing.beat', song({ line: 'AA' }, A)); const alone = await exported(p), want = [0, 6, 10, 13, 16, 22, 26, 29].map((s) => s * 125);
    await p.click('#beat-sing'); await live(p, '.os-beat'); await text(p, 'beat-tip', /Get ready: [1-4]/); assert.ok(await p.evaluate(() => document.getElementById('beat-grid').inert), 'the song does not change while somebody sings'); assert.ok(await p.evaluate(() => document.querySelector('.os-beat').classList.contains('on')), 'the screen saver stays away');
    await text(p, 'beat-tip', /Sing: 0:0[1-4]/); await has(p, '.os-beat', 'live', false); assert.equal(await states(p), 'ended', 'at the end of the song the microphone is off');
    await has(p, '.os-beat', 'on'); await p.click('#beat-play'); assert.ok(await p.isVisible('#beat-voice'));
    const both = await exported(p); assert.equal(both.length, alone.length);
    for (let r = 0; r < 8; r++) await p.locator('.beat-row .beat-name').nth(r + 1).click();   // only the voice
    const voice = await exported(p), got = hits(voice, 0.06); assert.equal(got.length, want.length, got.join()); const off = got.map((t, i) => t - want[i]);
    assert.ok(off.every((o) => o > -8 && o < 25), 'every hit where it was: ' + off.map((o) => o.toFixed(1))); assert.ok(Math.max(...off) - Math.min(...off) < 6, 'and all by the same');
    // the same press for both: tanh(a + b)
    let worst = 0; both.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - (alone[i] + voice[i]) / (1 + alone[i] * voice[i]))); }); assert.ok(worst < 3e-4, `${worst}`); assert.ok(loudest(both) > loudest(alone));
    await slide(p, 'beat-voice-shift', -100); const early = hits(await exported(p), 0.06); early.slice(-7).forEach((t, i) => assert.ok(Math.abs(t - got[i + 1] + 100) < 3, early.join())); await slide(p, 'beat-voice-shift', 100); assert.ok(Math.abs(hits(await exported(p), 0.06)[0] - got[0] - 100) < 0.1);
    await p.click('#beat-voice-on'); assert.equal(loudest(await exported(p)), 0, 'silenced');  await p.click('#beat-voice-on'); await slide(p, 'beat-bpm', 90); await text(p, 'beat-tip', /sang at 120 BPM/); await slide(p, 'beat-bpm', 120);
    // live: the voice starts with the song, moved by the same slider
    await p.evaluate(() => { window.from = []; const old = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (t, o) { if (this.buffer.duration > 2.5 && this.context instanceof AudioContext) window.from.push([t - this.context.currentTime, o]); return old.call(this, t, o); }; });
    await p.click('#beat-play'); await p.waitForFunction(() => window.from.length === 1); const [wait, from] = await p.evaluate(() => window.from[0]); assert.ok(wait > 0.1 && wait < 0.2 && from === 0, `${wait} ${from}`); await p.waitForFunction(() => window.from.length === 2, null, { timeout: 8000 }); await p.click('#beat-play');
    // the file keeps it; sung again it takes the place of the old one, and its bytes go
    await p.keyboard.press('Control+s'); await p.waitForFunction(() => /only in this browser/.test(document.getElementById('beat-state').textContent)); const f = await kept(p, 'sing.beat'); assert.deepEqual([f.voice.bpm, f.voice.shift, f.voice.vol], [120, 100, 80]);
    const last = await exported(p); await p.reload(); await p.evaluate(() => { closeWindow('win-terminal'); vbBeat(['~', 'sing.beat']); }); await p.waitForFunction(() => document.getElementById('beat-voice').offsetParent); await p.waitForTimeout(300); same(await exported(p), last, 'opened again it is the same song', 1e-4);
    for (let r = 0; r < 8; r++) await p.locator('.beat-row .beat-name').nth(r + 1).click();
    await p.click('#beat-sing'); await text(p, 'beat-tip', /Sing: 0:01/); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); assert.match(await states(p), /ended$/); await text(p, 'beat-note', /microphone is off/);
    await p.keyboard.press('Control+s'); await p.waitForFunction(async (id) => !await vbBytes.get(id), f.voice.blob); assert.equal((await kept(p, 'sing.beat')).voice.shift, 100, 'the slider stays where it was good');
    await p.click('#beat-sing'); await text(p, 'beat-tip', /Get ready/); await p.click('#win-beat .win-btn-close'); assert.match(await states(p), /ended$/); await p.waitForFunction(() => document.getElementById('win-beat').classList.contains('hidden'));
    await end(p);
});

test('on a phone: everything fits, a finger moves a handle, "back" switches the microphone off', opts, async () => {
    const p = await open('win-rec', null, PHONE), wide = (sel) => p.evaluate((s) => { const e = document.querySelector(s); return e.scrollWidth - e.clientWidth; }, sel); assert.equal(await wide('.os-rec'), 0);
    await p.tap('#rec-go'); await live(p); await p.waitForFunction(() => document.getElementById('rec-time').textContent > '0:01'); await p.tap('#rec-go'); await has(p, '.os-rec', 'some'); assert.equal(await wide('.os-rec'), 0);
    const r = await p.locator('.rec-wave').boundingBox(), cdp = await p.context().newCDPSession(p), y = r.y + r.height / 2, touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
    await touch('touchStart', r.x + 11); for (let i = 1; i <= 8; i++) await touch('touchMove', r.x + 11 + i * r.width / 16); await touch('touchEnd'); const a = await p.evaluate(() => document.getElementById('rec-from').value / document.getElementById('rec-from').max); assert.ok(a > 0.4 && a < 0.6, `${a}`);
    await p.waitForTimeout(400); await p.tap('#rec-go'); await p.tap('#ask-other'); await goes(p, 2); await p.tap('#win-rec .win-btn-back'); await p.waitForFunction(() => window.mics[1].readyState === 'ended'); await p.locator('#os-ask').waitFor(); await p.tap('#ask-other'); await closed(p);
    await p.evaluate(() => openWindow('win-beat')); assert.equal(await wide('.os-beat'), 0); await p.tap('#beat-own'); await p.locator('#os-ask').waitFor({ timeout: 9000 }); await p.tap('#ask-yes'); await closed(p); assert.equal(await wide('.os-beat'), 0);
    await p.tap('[data-see="vol"]'); assert.ok(await p.isVisible('.beat-row:not([hidden]) .beat-more')); await end(p);
});
