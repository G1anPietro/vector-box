// tests/app.test.js — pages/app.php, the download page of the Android app
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite } = require('./helpers');

const HERE = fs.existsSync(path.join(__dirname, '../public/assets/app/talvera.apk'));   // it is added when the app is ready for the testers

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('without the APK the page says so, with no broken link', { skip: HERE }, async () => {
    const html = await (await fetch(site.base + '/pages/app.php?lang=it')).text();
    assert.ok(html.includes('L’app non è ancora qui') && !html.includes('?download'));
    assert.equal(await (await fetch(site.base + '/pages/app.php?version')).text(), '');
    assert.ok(!(await (await fetch(site.base + '/')).text()).includes('pages/app.php'), 'no link to a missing app');
});

test('the page gives a real APK with its version, in both languages, and stays out of search engines', { skip: !HERE }, async () => {
    for (const [lang, word] of [['it', 'Scarica l’app'], ['en', 'Download the app']]) {
        const r = await fetch(`${site.base}/pages/app.php?lang=${lang}`), html = await r.text();
        assert.equal(r.status, 200);
        assert.match(r.headers.get('x-robots-tag'), /noindex/);
        assert.ok(html.includes(word) && html.includes('href="app.php?download"'), lang);
        const d = await fetch(site.base + '/pages/app.php?download'), apk = Buffer.from(await d.arrayBuffer());
        assert.equal(d.headers.get('content-type'), 'application/vnd.android.package-archive');
        assert.match(d.headers.get('content-disposition'), /filename="talvera-\d+\.\d+\.\d+\.apk"$/);
        assert.equal(apk.subarray(0, 2).toString(), 'PK');
        assert.ok(apk.length > 1e6);
    }
    assert.ok(!(await (await fetch(site.base + '/sitemap.php')).text()).includes('app.php'));
    assert.ok((await (await fetch(site.base + '/')).text()).includes('href="pages/app.php"'), 'the home page links it');
    const v = await fetch(site.base + '/pages/app.php?version');
    assert.equal(v.headers.get('access-control-allow-origin'), 'https://tauri.localhost');
    assert.match(await v.text(), /^\d+\.\d+\.\d+$/);
});

test('the Linux app: two packages, their version for the app, and no download for who has the latest', { skip: !fs.existsSync(path.join(__dirname, '../public/assets/app/talvera.deb')) }, async () => {
    const v = await fetch(site.base + '/pages/app.php?version=linux'), version = await v.text();
    assert.equal(v.headers.get('access-control-allow-origin'), 'tauri://localhost'); assert.match(version, /^\d+\.\d+\.\d+$/);
    for (const [kind, magic, name] of [['deb', '!<arch>', `talvera-${version}.deb`], ['tar', '\x1f\x8b', `talvera-${version}.tar.gz`]]) {
        const d = await fetch(site.base + '/pages/app.php?download=' + kind), b = Buffer.from(await d.arrayBuffer());
        assert.ok(d.headers.get('content-disposition').endsWith(`"${name}"`)); assert.equal(b.subarray(0, magic.length).toString('latin1'), magic); assert.ok(b.length > 1e6);
    }
    // a download cut halfway goes on from where it was; if the file changed meanwhile it starts again
    const part = (headers) => fetch(site.base + '/pages/app.php?download=tar', { headers }), all = await part({}), whole = Buffer.from(await all.arrayBuffer()), tag = all.headers.get('etag'), half = whole.length >> 1;
    assert.equal(all.status, 200); assert.equal(all.headers.get('accept-ranges'), 'bytes');
    const rest = await part({ Range: `bytes=${half}-`, 'If-Range': tag });
    assert.equal(rest.status, 206); assert.equal(rest.headers.get('content-range'), `bytes ${half}-${whole.length - 1}/${whole.length}`);
    assert.ok(Buffer.concat([whole.subarray(0, half), Buffer.from(await rest.arrayBuffer())]).equals(whole));
    assert.ok(Buffer.from(await (await part({ Range: 'bytes=5-9' })).arrayBuffer()).equals(whole.subarray(5, 10)));
    const other = await part({ Range: 'bytes=5-', 'If-Range': '"old"' }); assert.equal(other.status, 200); assert.equal((await other.arrayBuffer()).byteLength, whole.length);
    assert.equal((await part({ Range: `bytes=${whole.length}-` })).status, 416);
    for (const bad of ['../x', 'exe', 'version.txt']) assert.match((await fetch(site.base + '/pages/app.php?download=' + bad)).headers.get('content-type'), /html/);
    const open = async (ua) => (await fetch(site.base + '/pages/app.php?lang=it', { headers: { 'User-Agent': ua } })).text();
    assert.ok((await open('Mozilla/5.0')).includes('?download=deb'));
    const mine = await open('Mozilla/5.0 (X11; Linux x86_64) TalveraDesktop/' + version); assert.ok(mine.includes('Hai già l’ultima versione') && !mine.includes('?download=deb'));
    assert.ok((await open('Mozilla/5.0 (X11; Linux x86_64) TalveraDesktop/0.0.1')).includes('?download=deb'));
});

test('inside the app the page updates it with one button and never offers a file; the versions that cannot do it keep the download', { skip: !HERE }, async () => {
    const open = async (v) => (await fetch(site.base + '/pages/app.php?lang=it', { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) TalveraApp/' + v } })).text();
    const old = await open('0.1.1'), mid = await open('0.1.2'), last = await open((await (await fetch(site.base + '/pages/app.php?version')).text()).trim());
    assert.ok(old.includes('?download') && !old.includes('app-update'));
    assert.ok(mid.includes('id="app-update"') && mid.includes('app-aggiorna.js') && !mid.includes('?download'));
    assert.ok(last.includes('Hai già l’ultima versione') && !last.includes('id="app-update"') && !last.includes('?download'));
});
