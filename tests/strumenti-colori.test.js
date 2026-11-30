// tests/strumenti-colori.test.js — colour converter: parsing, conversions, palettes, WCAG contrast, colour-blindness.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../public/js/strumenti/colori.js');

const rgb = (s) => { const p = c.parse(s); return p && [Math.round(p.r), Math.round(p.g), Math.round(p.b), Math.round(p.a * 1000) / 1000]; };

test('148 named colours', () => { assert.equal(Object.keys(c.NAMES).length, 148); });
test('HEX in 3, 4, 6 and 8 digits', () => {
    assert.deepEqual(rgb('#f80'), [255, 136, 0, 1]);
    assert.deepEqual(rgb('#f808'), [255, 136, 0, 0.533]);
    assert.deepEqual(rgb('3b82f6'), [59, 130, 246, 1]);
    assert.deepEqual(rgb('#3B82F680'), [59, 130, 246, 0.502]);
    assert.equal(c.parse('#12345'), null);
    assert.equal(c.parse('#ggg'), null);
    assert.equal(c.parse(''), null);
});
test('rgb, hsl and hwb in modern and legacy syntax', () => {
    assert.deepEqual(rgb('rgb(255, 0, 0)'), [255, 0, 0, 1]);
    assert.deepEqual(rgb('rgb(255 0 0 / 50%)'), [255, 0, 0, 0.5]);
    assert.deepEqual(rgb('rgba(10,20,30,.25)'), [10, 20, 30, 0.25]);
    assert.deepEqual(rgb('rgb(100%, 0%, 50%)'), [255, 0, 128, 1]);
    assert.deepEqual(rgb('rgb(300, -5, 0)'), [255, 0, 0, 1]); // gamut clamp
    assert.deepEqual(rgb('hsl(120, 100%, 25%)'), [0, 128, 0, 1]);
    assert.deepEqual(rgb('hsl(0.5turn 100% 50%)'), [0, 255, 255, 1]);
    assert.deepEqual(rgb('hsla(240, 100%, 50%, 0.5)'), [0, 0, 255, 0.5]);
    assert.deepEqual(rgb('hwb(0 0% 0%)'), [255, 0, 0, 1]);
    assert.deepEqual(rgb('hwb(120 50% 50%)'), [128, 128, 128, 1]);
    assert.equal(c.parse('rgb(1,2)'), null);
    assert.equal(c.parse('hsl(a b c)'), null);
});
test('names, case, transparent', () => {
    assert.deepEqual(rgb('RebeccaPurple'), [102, 51, 153, 1]);
    assert.deepEqual(rgb(' tomato '), [255, 99, 71, 1]);
    assert.deepEqual(rgb('transparent'), [0, 0, 0, 0]);
    assert.equal(c.parse('notacolour'), null);
});
test('formats of a known colour', () => {
    const f = c.formats(c.parse('#3b82f6'));
    assert.equal(f.hex, '#3b82f6');
    assert.equal(f.rgb, 'rgb(59, 130, 246)');
    assert.equal(f.hsl, 'hsl(217, 91%, 60%)');
    assert.equal(f.hwb, 'hwb(217 23% 4%)');
    assert.equal(f.name, null);
    assert.match(f.oklch, /^oklch\(6[0-9]\.\d+% 0\.1\d+ 2[56]\d\.\d+\)$/);
});
test('alpha formats and named exact colour', () => {
    const f = c.formats(c.parse('rgb(255 0 0 / 50%)'));
    assert.equal(f.hex, '#ff000080');
    assert.equal(f.rgb, 'rgba(255, 0, 0, 0.5)');
    assert.equal(f.name, 'red');
    assert.equal(c.formats(c.parse('white')).hsl, 'hsl(0, 0%, 100%)');
});
test('OKLCH and Lab of red, white and black match the CSS reference values', () => {
    const r = c.toOklch(c.parse('red'));
    assert.ok(Math.abs(r.L - 0.628) < 0.002 && Math.abs(r.C - 0.2577) < 0.002 && Math.abs(r.h - 29.23) < 0.1);
    const w = c.toOklch(c.parse('white'));
    assert.ok(Math.abs(w.L - 1) < 1e-3 && w.C < 1e-3);
    const lab = c.toLab(c.parse('red'));
    assert.ok(Math.abs(lab.L - 54.29) < 0.1 && Math.abs(lab.a - 80.8) < 0.2 && Math.abs(lab.b - 69.89) < 0.2);
    const wl = c.toLab(c.parse('white'));
    assert.ok(Math.abs(wl.L - 100) < 0.05 && Math.abs(wl.a) < 0.1 && Math.abs(wl.b) < 0.1);
});
test('hex -> hsl -> rgb round trip on every named colour', () => {
    for (const n of Object.keys(c.NAMES)) {
        const p = c.parse(n), h = c.toHsl(p), back = c.hslToRgb(h.h, h.s, h.l);
        assert.ok(back.every((v, i) => Math.abs(v - [p.r, p.g, p.b][i]) < 1e-6), n);
        const w = c.toHwb(p), b2 = c.hwbToRgb(w.h, w.w, w.b);
        assert.ok(b2.every((v, i) => Math.abs(v - [p.r, p.g, p.b][i]) < 1e-6), 'hwb ' + n);
        const o = c.fromOklab(c.toOklab(p));
        assert.ok(o.every((v, i) => Math.abs(v - [p.r, p.g, p.b][i]) < 0.05), 'oklab ' + n);
    }
});
test('nearest named colour', () => {
    assert.equal(c.nearestName(c.parse('#ff0001')).name, 'red');
    assert.equal(c.nearestName(c.parse('#ff0000')).exact, true);
    assert.equal(c.nearestName(c.parse('#fe5f55')).name, 'tomato');
    assert.equal(c.nearestName(c.parse('#010101')).name, 'black');
});
test('palettes', () => {
    const red = c.parse('red'), hex = (x) => c.hex(x);
    assert.deepEqual(c.palette(red, 'complementary').map(hex), ['#ff0000', '#00ffff']);
    assert.deepEqual(c.palette(red, 'triadic').map(hex), ['#ff0000', '#00ff00', '#0000ff']);
    assert.deepEqual(c.palette(red, 'tetradic').map(hex), ['#ff0000', '#80ff00', '#00ffff', '#8000ff']);
    assert.equal(c.palette(red, 'analogous').length, 5);
    for (const s of ['shades', 'tints', 'tones']) assert.equal(c.palette(red, s).length, 5);
    assert.deepEqual(c.palette(c.parse('white'), 'shades').map(hex)[4], '#2b2b2b');
    assert.equal(hex(c.palette(c.parse('black'), 'tints')[0]), '#2b2b2b');
});
test('WCAG contrast', () => {
    assert.equal(c.contrast(c.parse('black'), c.parse('white')).toFixed(2), '21.00');
    assert.equal(c.contrast(c.parse('white'), c.parse('white')), 1);
    assert.equal(c.contrast(c.parse('#777'), c.parse('white')).toFixed(2), '4.48');
    assert.equal(c.contrast(c.parse('#767676'), c.parse('white')).toFixed(2), '4.54');
    const w = c.wcag(c.contrast(c.parse('#777'), c.parse('white')));
    assert.deepEqual(w, { aaNormal: false, aaLarge: true, aaaNormal: false, aaaLarge: false });
    assert.deepEqual(c.wcag(21), { aaNormal: true, aaLarge: true, aaaNormal: true, aaaLarge: true });
    assert.equal(c.wcag(4.5).aaNormal, true);
    assert.equal(c.wcag(4.4999).aaNormal, false);
});
test('colour-blindness simulation keeps greys and shifts reds', () => {
    for (const k of ['protanopia', 'deuteranopia', 'tritanopia']) {
        const g = c.simulate(c.parse('#808080'), k);
        assert.ok(Math.abs(g.r - 128) < 2 && Math.abs(g.g - 128) < 2 && Math.abs(g.b - 128) < 2, k);
    }
    const p = c.simulate(c.parse('red'), 'protanopia');
    assert.ok(p.r < 130 && p.r > 90 && p.g > 20);
    const t = c.simulate(c.parse('blue'), 'tritanopia');
    assert.ok(t.b < 255 && t.g > 0);
});
test('alpha is composited on the background for contrast', () => {
    const o = c.over({ r: 0, g: 0, b: 0, a: 0.5 }, { r: 255, g: 255, b: 255, a: 1 });
    assert.deepEqual([o.r, o.g, o.b], [127.5, 127.5, 127.5]);
});
