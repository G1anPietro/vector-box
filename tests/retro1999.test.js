// tests/retro1999.test.js — "1999 mode" of the desktop (public/js/retro1999.js): the pure helpers without a DOM, the terminal
// command and the menu toggle are wired, and the desktop renders with it in both languages.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../public/js/retro1999.js');
const { startSite, Client } = require('./helpers');

test('1999 [on|off]: on/off set the mode, nothing toggles it, anything else asks for the usage', () => {
    assert.equal(R.nextState(false, 'on'), true);
    assert.equal(R.nextState(true, 'OFF'), false);
    assert.equal(R.nextState(false, ''), true);
    assert.equal(R.nextState(true, undefined), false);
    assert.equal(R.nextState(true, 'maybe'), null);
});

test('the hit counter shows odometer digits and never a negative or broken number', () => {
    assert.equal(R.counterDigits(7), '000007');
    assert.equal(R.counterDigits('12'), '000012');
    assert.equal(R.counterDigits(null), '000000');
    assert.equal(R.counterDigits(-3), '000000');
    assert.equal(R.counterDigits(1234567), '1234567');
});

test('the modem sound is synthesised from a short plan that fits in the dial-up screen', () => {
    const plan = R.modemPlan();
    const end = Math.max(...plan.map((s) => s.t + s.dur));
    assert.ok(end * 1000 < R.DIAL_MS && R.DIAL_MS <= 4000, `sound ${end}s, screen ${R.DIAL_MS}ms`);
    for (const s of plan) {
        assert.ok(['tone', 'warble', 'noise'].includes(s.kind));
        assert.ok(s.f.length && s.f.every((f) => f > 0 && f < 4000), JSON.stringify(s));
    }
    // no recorded audio anywhere: only oscillators and generated noise
    const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'retro1999.js'), 'utf8');
    assert.ok(!/\.(mp3|wav|ogg)\b|new Audio\(/.test(src));
    assert.ok(!/\b202\d\b/.test(src), 'the year it goes back to is the real one');
});

test('the terminal knows the 1999 command (completion, help, handler)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'commands.js'), 'utf8');
    assert.match(src, /"tools", "\/whois", "whois", "1999"/);
    assert.match(src, /"1999": "Switch 1999 mode/);
    assert.match(src, /'1999'\(args, printGuestLog\)/);
});

test('the desktop loads the 1999 mode (not deferred, before the first paint) and has the toggle, in English and Italian', async () => {
    const site = await startSite();
    try {
        for (const [lang, label] of [['en', '1999 mode'], ['it', 'Modalità 1999']]) {
            const r = await new Client(site).get('/desktop.php?lang=' + lang);
            assert.equal(r.status, 200);
            assert.match(r.text, /<link rel="stylesheet" href="css\/retro1999\.css\?v=[^"]+">/);
            assert.match(r.text, /<script src="js\/retro1999\.js\?v=[^"]+"><\/script>/);
            assert.ok(r.text.includes('id="retro-toggle"') && r.text.includes(label), lang);
        }
    } finally { site.stop(); }
});
