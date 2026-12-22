// tests/status.test.js — public status endpoint
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { startSite, Client, freePort } = require('./helpers');

let site, upServer, upPort, downPort;

test.before(async () => {
    upPort = await freePort();
    upServer = net.createServer((s) => s.end()).listen(upPort, '127.0.0.1');
    downPort = await freePort(); // nothing listens here
    site = await startSite({
        STATUS_CHECKS: `Minecraft=127.0.0.1:${upPort}, Broken=127.0.0.1:${downPort},bad entry,X=host:99999`,
    });
});
test.after(async () => { upServer.close(); await site.stop(); });

test('status: public, reports system numbers and named service checks only', async () => {
    const r = await new Client(site).get('/api/status.php');
    assert.equal(r.status, 200);
    assert.equal(r.json.success, true);
    assert.ok(r.json.uptime_seconds > 0);
    assert.deepEqual(r.json.services.map((s) => [s.name, s.up]), [['Minecraft', true], ['Broken', false]]);
    assert.ok(!r.text.includes('127.0.0.1'), 'hosts/ports are never published');
});

test('status: cached between calls', async () => {
    const a = await new Client(site).get('/api/status.php');
    upServer.close();
    const b = await new Client(site).get('/api/status.php');
    assert.equal(a.json.generated_at, b.json.generated_at);
    assert.equal(b.json.services[0].up, true, 'served from cache, not re-checked');
});

test('status: while one visitor waits for the checks, the others get the last result at once', async () => {
    const cache = path.join(site.root, 'data', 'status_cache.json');
    fs.writeFileSync(cache, JSON.stringify({ ...JSON.parse(fs.readFileSync(cache, 'utf8')), generated_at: 1 }));
    const busy = spawn('php', ['-r', '$f = fopen($argv[1], "c"); flock($f, LOCK_EX); echo "ok"; sleep(20);', cache + '.lock']);   // somebody is running the checks
    try {
        await new Promise((r) => busy.stdout.once('data', r));
        assert.equal((await new Client(site).get('/api/status.php')).json.generated_at, 1);
    } finally { busy.kill(); }
    await new Promise((r) => (busy.exitCode === null && busy.signalCode === null ? busy.once('exit', r) : r()));
    assert.ok((await new Client(site).get('/api/status.php')).json.generated_at > 1);
});
