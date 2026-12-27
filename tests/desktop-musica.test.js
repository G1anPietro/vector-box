// tests/desktop-musica.test.js — Music on the desktop (js/os-musica.js): songs of the device (never copied by themselves) and of File, the list and its memory, shuffle and repeat,
// files that are not there any more, one blob: address at a time, the display that stops when nobody sees it (needs Playwright, else skipped)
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
    // the blob: addresses that are open, and the frames that are drawn
    await p.addInitScript(() => {
        window.urls = new Set(); window.frames99 = 0;
        const make = URL.createObjectURL, free = URL.revokeObjectURL, raf = window.requestAnimationFrame;
        URL.createObjectURL = (b) => { const u = make.call(URL, b); window.urls.add(u); return u; }; URL.revokeObjectURL = (u) => { window.urls.delete(u); free.call(URL, u); };
        window.requestAnimationFrame = (fn) => { if (/getByteFrequencyData/.test(fn)) window.frames99++; return raf.call(window, fn); };
    });
    await p.goto(site.base + '/desktop.php'); await p.evaluate(() => closeWindow('win-terminal'));
    return p;
};
const end = async (p) => { assert.deepEqual(p.errors, []); assert.deepEqual(p.posts, [], 'nothing goes to the server'); await p.context().close(); };
/** A sound of so many seconds: a note, not silence, so the bars have something to show. */
const wav = (seconds) => { const n = Math.round(8000 * seconds), b = Buffer.alloc(44 + n); b.write('RIFF'); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); for (let i = 0; i < n; i++) b[44 + i] = 128 + 90 * Math.sin(i * 0.4); return b; };
const song = (name, seconds = 30) => ({ name, mimeType: 'audio/wav', buffer: wav(seconds) });
const pick = (p, ...all) => p.setInputFiles('#music-pick', all);
const music = (p) => p.evaluate(() => openWindow('win-music'));
const playing = (p, name) => p.waitForFunction((n) => document.querySelector('.os-music').classList.contains('on') && document.getElementById('music-title').textContent === n, name);
const songs = (p) => p.locator('#music-list .song span').allInnerTexts();
const note = (p, re) => p.waitForFunction((r) => new RegExp(r).test(document.getElementById('music-note').textContent), re.source);
const mem = (p) => p.evaluate(() => JSON.parse(localStorage.vb_os_music));
const bringIn = async (p, ...all) => { await p.setInputFiles('#files-pick', all); await p.locator('#os-ask').waitFor(); await p.click('#ask-yes'); await p.waitForFunction(() => !document.getElementById('os-ask').open); };
const places = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('vb_os'); r.onsuccess = () => { const q = r.result.transaction('bytes').objectStore('bytes').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));

test('songs of the device: they play at once, are not copied, and "Keep" puts one in File; the list remembers only what is in File', opts, async () => {
    const p = await open(); await music(p);
    assert.ok(await p.isVisible('#music-none')); assert.ok(await p.isDisabled('#music-play'));
    await pick(p, song('One.wav', 20), song('Two.wav', 65), { name: 'no.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
    await playing(p, 'One'); await note(p, /left out/);
    await p.waitForFunction(() => /2 songs · 1:25/.test(document.getElementById('music-count').textContent));
    assert.deepEqual(await p.locator('#music-list time').allInnerTexts(), ['0:20', '1:05']);
    assert.equal(await p.evaluate(() => window.urls.size), 1, 'one song in memory');
    assert.equal(await places(p), 0); assert.deepEqual((await mem(p)).list, []);
    assert.ok(!await p.evaluate(() => 'Music' in fileSystem['~'].children));

    await p.click('#music-list li:nth-child(2) .keep'); await p.locator('#os-ask').waitFor(); await p.click('#ask-yes'); await note(p, /Kept in File/);
    assert.equal(await places(p), 1); assert.equal(await p.locator('#music-list .keep').count(), 1);
    assert.deepEqual((await mem(p)).list, [[['~', 'Music', 'Two.wav'], 65]]);
    await p.reload(); await music(p); assert.deepEqual(await songs(p), ['Two']); assert.equal(await p.textContent('#music-count'), '1 song · 1:05');
    await p.click('#music-play'); await playing(p, 'Two');
    await end(p);
});

test('the buttons: pause, stop, next, previous, the bar of the time, keys; put away it goes on, closed it stops and lets go of the memory', opts, async () => {
    const p = await open(); await music(p); await pick(p, song('A.wav'), song('B.wav'), song('C.wav')); await playing(p, 'A');
    await p.waitForFunction(() => document.getElementById('music-now').textContent === '0:01');
    await p.click('#music-play'); await p.waitForFunction(() => document.getElementById('music-play').getAttribute('aria-label') === 'Play the song');
    await p.click('#music-play'); await playing(p, 'A');
    await p.click('#music-next'); await playing(p, 'B'); assert.equal(await p.evaluate(() => window.urls.size), 1);
    assert.equal(await p.locator('#music-list [aria-current]').innerText().then((s) => /B/.test(s)), true);
    await p.click('#music-prev'); await playing(p, 'A'); await p.click('#music-prev'); await playing(p, 'C'); await p.click('#music-next'); await playing(p, 'A');
    await p.fill('#music-seek', '20'); await p.waitForFunction(() => /0:2[0-3]/.test(document.getElementById('music-now').textContent));
    await p.click('#music-prev'); await p.waitForFunction(() => /0:0[0-2]/.test(document.getElementById('music-now').textContent)); assert.equal(await p.textContent('#music-title'), 'A', 'after three seconds: the same song from the start');
    assert.deepEqual(await p.evaluate(() => [navigator.mediaSession.metadata.title, navigator.mediaSession.playbackState]), ['A', 'playing']);

    await p.click('#win-music .win-btn-min'); const t = await p.textContent('#music-now');
    await p.waitForFunction((x) => document.getElementById('music-now').textContent !== x, t); assert.ok(await p.evaluate(() => document.querySelector('.os-music').classList.contains('on')));
    const f = await p.evaluate(() => window.frames99); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => window.frames99) - f <= 1, 'put away: nothing is drawn');
    await music(p); await p.waitForFunction((n) => window.frames99 > n + 5, f);

    await p.click('#music-stop'); assert.equal(await p.textContent('#music-now'), '0:00'); await p.waitForTimeout(2500);
    const g = await p.evaluate(() => window.frames99); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => window.frames99), g, 'stopped: nothing is drawn');
    await p.focus('#win-music'); await p.keyboard.press('Space'); await playing(p, 'A');
    await p.focus('#music-list li:nth-child(2) .song'); await p.keyboard.press('Delete'); assert.deepEqual(await songs(p), ['A', 'C']);
    await p.click('#win-music .win-btn-close'); assert.equal(await p.evaluate(() => window.urls.size), 0); assert.ok(!await p.evaluate(() => document.querySelector('.os-music').classList.contains('on')));
    await end(p);
});

test('at the end of a song: the next, then it stops; repeat all, repeat one, shuffle plays each of them once', opts, async () => {
    const p = await open(); await music(p);
    await p.evaluate(() => { window.heard = []; const t = document.getElementById('music-title'); new MutationObserver(() => { const n = t.textContent; if (n && window.heard.at(-1) !== n) window.heard.push(n); }).observe(t, { childList: true, subtree: true, characterData: true }); });
    const off = () => p.waitForFunction(() => !document.querySelector('.os-music').classList.contains('on'));
    await pick(p, song('A.wav', 0.3), song('B.wav', 0.3), song('C.wav', 0.3)); await p.waitForFunction(() => window.heard.length === 3); await p.waitForTimeout(700); await off();
    assert.deepEqual(await p.evaluate(() => window.heard), ['A', 'B', 'C']);
    await p.click('#music-repeat'); assert.equal(await p.getAttribute('#music-repeat', 'aria-label'), 'Repeat: all the songs');
    await p.click('#music-play'); await p.waitForFunction(() => window.heard.length >= 6);
    await p.click('#music-repeat'); const n = await p.evaluate(() => window.heard.length); await p.waitForTimeout(900); assert.ok(await p.evaluate(() => window.heard.length) <= n + 1, 'the same one again and again');
    await p.click('#music-repeat'); await off(); await p.click('#music-stop');
    await p.click('#music-shuffle'); await p.evaluate(() => { window.heard = []; }); await p.click('#music-list li:nth-child(2) .song');
    await p.waitForFunction(() => new Set([...window.heard, document.getElementById('music-title').textContent]).size === 3); await p.waitForTimeout(700); await off();
    const all = await p.evaluate(() => window.heard); assert.ok(all.length <= 3, all.join());
    assert.deepEqual([(await mem(p)).shuffle, (await mem(p)).repeat], [true, '']);
    await end(p);
});

test('from File: a double click opens Music and not the Viewer, several together, all of them with one button; what is gone is skipped and said', opts, async () => {
    const p = await open(); await p.evaluate(() => openWindow('win-files'));
    await bringIn(p, song('a.wav'), song('b.wav'), song('c.wav'));
    await p.locator('#files-list li[data-name="a.wav"] .item').dblclick(); await playing(p, 'a'); assert.ok(!await p.isVisible('#win-view'));
    assert.deepEqual(await songs(p), ['a']); assert.equal(await p.locator('#music-list .keep').count(), 0);
    await p.evaluate(() => { closeWindow('win-music'); }); await p.locator('#files-list li[data-name="b.wav"] .item').click(); await p.locator('#files-list li[data-name="c.wav"] .item').click({ modifiers: ['Control'] }); await p.locator('#files-list li[data-name="c.wav"] .item').click({ button: 'right' });
    await p.locator('#os-context').getByRole('menuitem', { name: 'Play with Music' }).click(); await playing(p, 'b'); assert.deepEqual(await songs(p), ['a', 'b', 'c']);
    await p.click('#music-clear'); assert.equal(await p.evaluate(() => window.urls.size), 0);
    await p.click('#music-mine'); assert.deepEqual(await songs(p), ['a', 'b', 'c']); await p.click('#music-mine'); await note(p, /no other songs/);
    await p.evaluate(() => closeWindow('win-files')); await p.evaluate(() => handleCommand('mv b.wav song.wav', () => {}));
    // a new name with the File window is followed, a deleted file is not
    await p.click('#music-list li:nth-child(1) .song'); await playing(p, 'a'); await p.click('#music-next'); await playing(p, 'c'); await note(p, /b\.wav: it is not there any more/);
    await p.evaluate(() => openWindow('win-files')); await p.locator('#files-list li[data-name="a.wav"] .item').click(); await p.keyboard.press('F2'); await p.fill('#ask-field', 'first.wav'); await p.click('#ask-yes'); await p.waitForFunction(() => /first/.test(document.getElementById('music-list').textContent));
    await p.locator('#files-list li[data-name="c.wav"] .item').click(); await p.keyboard.press('Delete');
    assert.equal(await p.locator('#music-list .gone').count(), 2);
    await p.keyboard.press('Control+z'); assert.equal(await p.locator('#music-list .gone').count(), 1, 'put back: it plays again');
    // the bytes are in another browser; a file that is not a sound
    await p.evaluate(() => { const d = fileSystem['~'].children; d['far.wav'] = { type: 'file', content: '', blob: 'nowhere', size: 9, mime: 'audio/wav' }; saveFileSystem(); vbMusic(['~', 'far.wav']); });
    await note(p, /far\.wav: it is not in this browser/); await pick(p, { name: 'fake.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not a song at all') });
    await p.click('#music-list li:last-child .song'); await note(p, /fake\.mp3: this browser cannot play it/);
    await p.reload(); await music(p); await note(p, /1 song of the list is not in File/); assert.deepEqual(await songs(p), ['first', 'c', 'far']);
    await end(p);
});

test('dropped on the window from the computer and from File; reduced motion: no display; on a phone everything fits', opts, async () => {
    let p = await open({ reducedMotion: 'reduce' }); await p.evaluate(() => openWindow('win-files')); await bringIn(p, song('kept.wav')); await music(p);
    await p.evaluate((b) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'drop.wav', { type: 'audio/wav' })); const e = document.getElementById('music-none'); for (const type of ['dragover', 'drop']) e.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: d })); }, wav(20).toString('base64'));
    await playing(p, 'drop'); assert.equal(await p.locator('#files-list li').filter({ hasText: 'drop.wav' }).count(), 0);
    await p.evaluate(() => { const w = document.getElementById('win-music'); w.style.left = '870px'; const f = document.getElementById('win-files'); f.style.left = '0px'; });
    const a = await p.locator('#files-list li[data-name="kept.wav"] .n').boundingBox(), b = await p.locator('#music-list').boundingBox();
    await p.mouse.move(a.x + 5, a.y + 5); await p.mouse.down(); await p.mouse.move(b.x + 60, b.y + 60, { steps: 8 }); await p.mouse.up();
    assert.deepEqual(await songs(p), ['drop', 'kept']); assert.ok(await p.evaluate(() => 'kept.wav' in fileSystem['~'].children), 'only played, not moved');
    assert.ok(await p.isHidden('#music-wave')); const f = await p.evaluate(() => window.frames99); await p.waitForTimeout(300); assert.ok(await p.evaluate(() => window.frames99) - f <= 1);
    await end(p);

    p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await p.tap('.os-icons [data-open="win-music"]');
    await pick(p, song('A very long name for a song that does not fit in any display.wav')); await p.locator('.os-music.on').waitFor(); await p.locator('#music-title.far').waitFor();
    for (const s of ['.music-screen', '#music-seek', '.music-keys', '#music-volume', '.files-bar', '#music-list', '#music-status']) { const r = await p.locator('#win-music ' + s).boundingBox(); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 390 && r.y + r.height <= 844, s + JSON.stringify(r)); }
    assert.ok((await p.locator('#music-play').boundingBox()).height >= 44);
    await end(p);
});
