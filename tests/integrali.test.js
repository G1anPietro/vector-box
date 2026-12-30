// tests/integrali.test.js — "Integrals step by step": the engine (js/integrali.js), the lessons' judge, and the reading of the photos with a fake Gemini
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startSite, Client } = require('./helpers');
const I = require('../public/js/integrali.js');
const P = I.parse;
const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';

test('the results are the ones of the book', () => {
    for (const [f, F] of [['x^2', 'x^3/3'], ['1/x', 'ln|x|'], ['3x^2-4x+5', 'x^3 − 2·x^2 + 5·x'], ['x e^x', 'x·e^x − e^x'], ['2x cos(x^2)', 'sin(x^2)'], ['ln x', 'x·ln(x) − x'], ['1/(x^2+1)', 'arctan(x)'], ['tan x', '−ln|cos(x)|'], ['sin^3 x', 'cos(x)^3/3 − cos(x)'], ['x/(x^2+1)', 'ln(x^2 + 1)/2'], ['1/(x^2-1)', 'ln|x − 1|/2 − ln|x + 1|/2'], ['e^x sin x', '(sin(x) − cos(x))·e^x/2']]) assert.equal(I.str(I.solve(P(f)).F), F, f);
});

test('a hundred integrals: each one derived gives back the start, and what has no antiderivative says so', () => {
    const list = 'sqrt x|x*sqrt x|2^x|(2x+1)^10|(x^2+1)/x|sin(3x)|e^(-x)|1/(2x+3)|x e^(x^2)|sin x cos x|sin^2 x cos x|ln x/x|x^2 e^x|x^2 cos x|x^2 ln x|ln^2 x|arctan x|arcsin x|x arctan x|e^(2x) cos(3x)|sin^2 x cos^2 x|sin^4 x|cos^3 x|sin^5 x|tan^2 x|tan^3 x|1/(x^2+4)|(x+3)/(x^2+3x+2)|x^3/(x^2+1)|(x^2+1)/(x-1)|(2x+3)/(x^2+2x+5)|1/(x^2-2)|1/(x(x+1)^2)|1/(x^3+x)|1/sqrt(4-x^2)|sqrt(9-4x^2)|sqrt(x^2+1)|x sqrt(x+1)|x^2 sqrt(x^3+1)|e^(sqrt x)|1/(1+sqrt x)|1/(x ln x)|sin x/(1+cos x)|1/cos x|1/sin x|x/cos^2 x|sin(2x)cos(3x)|x^3 e^(x^2)|x^5/(x^3+1)|1/(1+e^x)|1/(3x-2)^2|x(x^2+1)^5|1/(x^4-1)|1/sqrt(x^2+2x+5)|x cos(2x+1)|x arcsin x|(3x+1)/(x-1)^3|1/(x^2 sqrt x)|(sin x+cos x)^2|ln(2x+1)|ln(x^2+1)|x 3^x'.split('|');
    for (const f of list) { const r = I.solve(P(f)); assert.ok(r, f); const c = I.compare(I.diff(r.F, 'x'), P(f)); assert.ok(c.yes >= 2 && !c.off, f); }
    for (const f of ['e^(-x^2)', 'sin(x)/x', 'x^x', '1/ln x']) assert.equal(I.solve(P(f)), null, f);
});

test('with the limits: exact, only a number, or no value at all', () => {
    const d = (f, a, b) => { const r = I.definite(P(f), P(a), P(b)); return r.value ? I.str(r.value) : r.kind === 'number' ? r.about.toFixed(5) : r.kind; };
    for (const [f, a, b, v] of [['x^2', '0', '1', '1/3'], ['sin x', '0', 'pi', '2'], ['1/x', '1', 'e', '1'], ['sqrt(1-x^2)', '0', '1', 'π/4'], ['x^2', '2', '0', '−8/3'], ['1/sqrt x', '0', '1', '2'], ['e^(-x^2)', '0', '1', '0.74682'], ['ln x', '0', '1', '-1.00000'], ['1/x', '-1', '1', 'none'], ['1/x^2', '-1', '1', 'none'], ['1/x', '0', '1', 'none'], ['tan x', '0', 'pi', 'none']]) assert.equal(d(f, a, b), v, `${f} ${a} ${b}`);
});

test('the judge of the exercises says what went wrong', () => {
    const c = (a, f) => I.check(P(a), P(f));
    assert.ok(c('x^3/3', 'x^2').ok); assert.ok(c('sin(x)^2/2', 'sin x cos x').ok); assert.ok(c('-cos(2x)/4', 'sin x cos x').ok);
    assert.equal(c('2x', 'x^2').why, 'derived'); assert.equal(c('x^3', 'x^2').by, 3); assert.equal(c('-x^3/3', 'x^2').why, 'sign'); assert.equal(c('x', 'x^2').why, 'no');
});

test('what people write is read, and what is wrong is said', () => {
    for (const [s, f, a, b] of [['∫ x^2 dx', 'x^2', '', ''], ['∫_0^1 x^2 dx', 'x^2', '0', '1'], ['\\int_{0}^{\\pi} \\sin(x) dx', 'sin(x)', '0', 'π'], ['∫ dx/x', '1/x', '', ''], ['\\int \\frac{1}{x^2+1} dx', '1/(x^2 + 1)', '', ''], ['∫ t e^t dt', 'x·e^x', '', '']]) { const r = I.read(s); assert.deepEqual([I.str(P(r.f, r.v)), r.a, r.b], [f, a, b], s); }
    for (const [s, m] of [['', 'empty'], ['x+', 'empty'], ['(x', 'open'], ['x)', 'open'], ['x$', 'sign'], ['x+y', 'letter'], ['1/0', 'zero'], ['x'.repeat(400), 'sign'], ['('.repeat(299), 'empty']]) assert.throws(() => P(s), { message: m }, s);
    const t0 = Date.now(); I.solve(P('((((x+1)^9+1)^9+1)^9+1)^9')); assert.ok(Date.now() - t0 < 3000, 'too long');
});

test('the photo: only signed in, only adults who turned it on, a real picture; only exercises come back', async (t) => {
    let said = '', got = null, status = 200;
    const gemini = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { got = JSON.parse(b); res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: said }] }, finishReason: 'STOP' }] })); }); });
    await new Promise((r) => gemini.listen(0, '127.0.0.1', r));
    const site = await startSite({ GEMINI_API_KEY: 'AQ.fake', GEMINI_BASE_URL: `http://127.0.0.1:${gemini.address().port}/v1beta`, GEMINI_FAST_RPM: 6000, GEMINI_FAST_RPD: 5000 });
    t.after(async () => { await site.stop(); gemini.close(); });
    const c = new Client(site), send = (x) => c.post('/api/foto_esercizio.php', { image: JPG, adult: true, ...x });
    await c.init(); assert.equal((await send()).status, 401);
    await c.register('foto_1');
    assert.equal((await send({ adult: false })).json.code, 'not_adult');
    for (const image of ['', 'AAAA', 'non base64!', Buffer.from('<svg onload=alert(1)>').toString('base64')]) assert.equal((await send({ image })).json.code, 'bad_image');
    assert.equal(got, null, 'nothing was sent to Google');
    said = JSON.stringify({ items: [{ kind: 'integral', f: 'x^2', a: '0', b: '1' }, { kind: 'equation', f: '2x^2-3x+1=0' }, { kind: 'integral', f: '<img src=x>' }, { kind: 'altro', f: 'x' }, 'x'] });
    const r = await send();
    assert.deepEqual(r.json.items, [{ kind: 'integral', f: 'x^2', a: '0', b: '1' }, { kind: 'equation', f: '2x^2-3x+1=0', a: '', b: '' }]);
    assert.ok(JSON.stringify(got).includes(JPG)); assert.ok(!JSON.stringify(got).includes('foto_1'));
    said = 'not json'; assert.deepEqual((await send()).json.items, []);
    status = 500; const bad = await send(); assert.equal(bad.status, 502); assert.equal(bad.json.code, 'unavailable');
    c.csrf = 'x'; assert.equal((await send()).status, 403);
});
