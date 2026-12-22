// tests/node-session.test.js — Node panel sessions survive a restart
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { freePort, waitForPort, REPO } = require('./helpers');

const hasDeps = fs.existsSync(path.join(REPO, 'node_modules', 'express'));
let hasSqlite = true;
try { require('node:sqlite'); } catch (e) { hasSqlite = false; }

test('node panel login survives a restart', { skip: (!hasDeps && 'node_modules missing') || (!hasSqlite && 'node:sqlite missing') }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-node-'));
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const env = {
        ...process.env, PORT: String(port), NODE_SESSION_DB: path.join(dir, 'sessions.sqlite'),
        SESSION_SECRET: 'test-secret', ADMIN_PASSWORD: 'admin-pass', GUEST_PASSWORD: 'guest-pass',
        NODE_ENV: 'development', MC_DIR: '/nonexistent', WAKE_SCRIPT: '/nonexistent',
    };
    const start = async () => {
        const p = spawn('node', [path.join(REPO, 'server.js')], { cwd: dir, env, stdio: ['pipe', 'ignore', 'ignore'] });
        await waitForPort(port);
        return p;
    };

    let proc = await start();
    try {
        const login = await fetch(`${base}/api/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'admin-pass' }),
        });
        assert.equal(login.status, 200);
        const cookie = login.headers.getSetCookie()[0].split(';')[0];

        proc.kill();
        await new Promise((r) => proc.on('exit', r));
        proc = await start();

        const who = await (await fetch(`${base}/api/session`, { headers: { Cookie: cookie } })).json();
        assert.equal(who && who.role, 'admin');

        // logout destroys it in the store, and ends the stream another tab still holds
        const stream = await fetch(`${base}/api/stream`, { headers: { Cookie: cookie } });
        const ended = (async () => { for await (const chunk of stream.body) void chunk; return 'ended'; })();
        await fetch(`${base}/api/logout`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{}' });
        const after = await (await fetch(`${base}/api/session`, { headers: { Cookie: cookie } })).json();
        assert.equal(after, null);
        assert.equal(await Promise.race([ended, new Promise((r) => setTimeout(r, 3000, 'still open').unref())]), 'ended');
    } finally {
        proc.kill();
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('node panel login: guesses spread over many addresses still hit the per-account limit', { skip: (!hasDeps && 'node_modules missing') || (!hasSqlite && 'node:sqlite missing') }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-node-'));
    const port = await freePort();
    const env = {
        ...process.env, PORT: String(port), NODE_SESSION_DB: path.join(dir, 'sessions.sqlite'),
        SESSION_SECRET: 'test-secret', ADMIN_PASSWORD: 'admin-pass', GUEST_PASSWORD: 'guest-pass',
        NODE_ENV: 'development', MC_DIR: '/nonexistent', WAKE_SCRIPT: '/nonexistent',
    };
    const proc = spawn('node', [path.join(REPO, 'server.js')], { cwd: dir, env, stdio: ['pipe', 'ignore', 'ignore'] });
    try {
        await waitForPort(port);
        const login = (password, i) => fetch(`http://127.0.0.1:${port}/api/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `203.0.113.${i}` },   // loopback proxy is trusted: each try from a new address
            body: JSON.stringify({ username: 'admin', password }),
        });
        for (let i = 1; i <= 30; i++) assert.equal((await login('wrong', i)).status, 401);
        assert.equal((await login('admin-pass', 99)).status, 429);
    } finally {
        proc.kill();
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('node panel: a Minecraft server that closes its input does not stop the panel, and a chat line cannot add a player', { skip: (!hasDeps && 'node_modules missing') || (!hasSqlite && 'node:sqlite missing') }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-node-'));
    fs.writeFileSync(path.join(dir, 'start.sh'), 'echo "[10:00:00] [Server thread/INFO]: Steve joined the game"\necho "[10:00:01] [Server thread/INFO]: <Steve> x: Fake joined the game"\nexec 0<&-\nexec sleep 5\n');
    const port = await freePort(), base = `http://127.0.0.1:${port}`;
    const proc = spawn('node', [path.join(REPO, 'server.js')], { cwd: dir, stdio: ['pipe', 'ignore', 'ignore'], env: {
        ...process.env, PORT: String(port), NODE_SESSION_DB: path.join(dir, 'sessions.sqlite'), SESSION_SECRET: 'test-secret', ADMIN_PASSWORD: 'admin-pass', GUEST_PASSWORD: 'guest-pass',
        NODE_ENV: 'development', MC_DIR: dir, WAKE_SCRIPT: '/nonexistent' } });
    try {
        await waitForPort(port);
        let cookie = '';
        const post = (url, body) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
        cookie = (await post('/api/login', { username: 'admin', password: 'admin-pass' })).headers.getSetCookie()[0].split(';')[0];
        assert.equal((await post('/api/action/minecraft', { action: 'start' })).status, 200);
        await new Promise((r) => setTimeout(r, 700));
        const stream = await fetch(`${base}/api/stream`, { headers: { Cookie: cookie } });
        let seen = '';
        for await (const chunk of stream.body) { seen += Buffer.from(chunk).toString(); if (seen.includes('event: players')) break; }
        assert.match(seen, /\["Steve"\]/);
        await post('/api/command', { command: 'list' });
        await new Promise((r) => setTimeout(r, 400));
        assert.equal(proc.exitCode, null);
        assert.equal((await fetch(`${base}/api/session`)).status, 200);
    } finally {
        proc.kill('SIGKILL');
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
