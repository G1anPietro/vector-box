// tests/strumenti-unita.test.js — unit converter: exact factors, offsets, binary vs decimal, fuel economy, smart box, formatting.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const u = require('../public/js/strumenti/unita.js');

const near = (a, b, rel = 1e-12) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-300, a + ' vs ' + b);

test('length factors are exact', () => {
    assert.equal(u.convert(1, 'length', 'km', 'm'), 1000);
    assert.equal(u.convert(1, 'length', 'in', 'cm'), 2.54);
    near(u.convert(1, 'length', 'mi', 'km'), 1.609344);
    near(u.convert(26.2, 'length', 'mi', 'km'), 42.1648128);
    near(u.convert(100, 'length', 'yd', 'm'), 91.44);
    assert.equal(u.convert(1, 'length', 'nmi', 'm'), 1852);
    near(u.convert(1, 'length', 'nm', 'km'), 1e-12);
});
test('mass, area, volume, speed, time, pressure, energy, power, angle', () => {
    near(u.convert(1, 'mass', 'lb', 'kg'), 0.45359237);
    near(u.convert(16, 'mass', 'oz', 'lb'), 1, 1e-12);
    near(u.convert(1, 'area', 'acre', 'm2'), 4046.8564224);
    near(u.convert(1, 'area', 'ha', 'm2'), 10000);
    near(u.convert(1, 'volume', 'gal-us', 'l'), 3.785411784);
    near(u.convert(1, 'volume', 'gal-uk', 'l'), 4.54609);
    near(u.convert(1, 'volume', 'gal-us', 'floz-us'), 128, 1e-12);
    near(u.convert(1, 'volume', 'gal-uk', 'floz-uk'), 160, 1e-12);
    near(u.convert(100, 'speed', 'kmh', 'mps'), 27.77777777777778);
    near(u.convert(60, 'speed', 'mph', 'kmh'), 96.56064);
    near(u.convert(1, 'speed', 'kn', 'kmh'), 1.852);
    assert.equal(u.convert(1, 'time', 'd', 'h'), 24);
    assert.equal(u.convert(1, 'time', 'wk', 'min'), 10080);
    near(u.convert(1, 'pressure', 'atm', 'Pa'), 101325);
    near(u.convert(1, 'pressure', 'atm', 'Torr'), 760, 1e-12);
    near(u.convert(1, 'pressure', 'bar', 'psi'), 14.503773773, 1e-9);
    near(u.convert(1, 'energy', 'kWh', 'J'), 3.6e6);
    near(u.convert(1, 'energy', 'kcal', 'kJ'), 4.184);
    near(u.convert(1, 'power', 'hp', 'kW'), 0.7456998715822702, 1e-12);
    near(u.convert(180, 'angle', 'deg', 'rad'), Math.PI, 1e-14);
    near(u.convert(1, 'angle', 'turn', 'grad'), 400, 1e-12);
});
test('temperature uses the offsets', () => {
    near(u.convert(0, 'temperature', 'C', 'F'), 32);
    near(u.convert(100, 'temperature', 'C', 'F'), 212);
    near(u.convert(-40, 'temperature', 'C', 'F'), -40);
    near(u.convert(98.6, 'temperature', 'F', 'C'), 37, 1e-12);
    near(u.convert(0, 'temperature', 'C', 'K'), 273.15);
    near(u.convert(0, 'temperature', 'K', 'C'), -273.15);
    near(u.convert(0, 'temperature', 'K', 'R'), 0 + 1e-300);
    near(u.convert(100, 'temperature', 'C', 'R'), 671.67);
    near(u.convert(-459.67, 'temperature', 'F', 'K'), 0 + 1e-300, 1);
});
test('data size: decimal and binary', () => {
    assert.equal(u.convert(1, 'data', 'kB', 'B'), 1000);
    assert.equal(u.convert(1, 'data', 'KiB', 'B'), 1024);
    assert.equal(u.convert(1, 'data', 'GiB', 'MiB'), 1024);
    assert.equal(u.convert(1, 'data', 'B', 'bit'), 8);
    near(u.convert(1, 'data', 'TB', 'TiB'), 0.9094947017729282);
    const dec = u.convertAll(1, 'data', 'B', {}).map((r) => r.id), bin = u.convertAll(1, 'data', 'B', { binary: true }).map((r) => r.id);
    assert.ok(dec.includes('MB') && !dec.includes('MiB'));
    assert.ok(bin.includes('MiB') && !bin.includes('MB'));
    assert.ok(u.convertAll(1, 'data', 'MB', { binary: true }).map((r) => r.id).includes('MB'), 'the source unit stays');
});
test('fuel economy', () => {
    near(u.convert(10, 'fuel', 'l100', 'kml'), 10);
    near(u.convert(8, 'fuel', 'l100', 'mpg-us'), 29.401822916, 1e-8);
    near(u.convert(8, 'fuel', 'l100', 'mpg-uk'), 35.31011704, 1e-8);
    near(u.convert(30, 'fuel', 'mpg-us', 'mpg-uk'), 36.0285, 1e-4);
    near(u.convert(25, 'fuel', 'mpg-us', 'l100'), 9.40858, 1e-5);
    assert.ok(!Number.isFinite(u.convert(0, 'fuel', 'l100', 'kml')));
});
test('cooking is approximate but consistent', () => {
    assert.equal(u.convert(1, 'cooking', 'tbsp', 'tsp'), 3);
    assert.equal(u.convert(1, 'cooking', 'cup', 'ml'), 250);
    near(u.convert(1, 'cooking', 'cup-us', 'ml'), 236.5882365);
});
test('round trips are stable', () => {
    for (const c of u.CATS) {
        if (c.id === 'fuel') continue;
        for (const a of c.units) for (const b of c.units) {
            const x = u.convert(u.convert(123.456, c.id, a.id, b.id), c.id, b.id, a.id);
            near(x, 123.456, 1e-9);
        }
    }
});
test('smart box', () => {
    assert.deepEqual(u.parseQuery('5 km in mi'), { value: 5, cat: 'length', from: 'km', to: 'mi' });
    assert.deepEqual(u.parseQuery('5km to mi'), { value: 5, cat: 'length', from: 'km', to: 'mi' });
    assert.deepEqual(u.parseQuery('20 c in f'), { value: 20, cat: 'temperature', from: 'C', to: 'F' });
    assert.deepEqual(u.parseQuery('-40 °F'), { value: -40, cat: 'temperature', from: 'F', to: null });
    assert.deepEqual(u.parseQuery('2 GiB to MB'), { value: 2, cat: 'data', from: 'GiB', to: 'MB' });
    assert.deepEqual(u.parseQuery('1,5 kg in lb'), { value: 1.5, cat: 'mass', from: 'kg', to: 'lb' });
    assert.deepEqual(u.parseQuery('1,234.5 m in ft'), { value: 1234.5, cat: 'length', from: 'm', to: 'ft' });
    assert.deepEqual(u.parseQuery('5 in in cm'), { value: 5, cat: 'length', from: 'in', to: 'cm' });
    assert.deepEqual(u.parseQuery('30 mpg in l/100km'), { value: 30, cat: 'fuel', from: 'mpg-us', to: 'l100' });
    assert.deepEqual(u.parseQuery('1e3 m -> km'), { value: 1000, cat: 'length', from: 'm', to: 'km' });
    assert.equal(u.parseQuery('5 km in kg'), null);
    assert.equal(u.parseQuery('km in mi'), null);
    assert.equal(u.parseQuery('5 flurbs'), null);
    assert.equal(u.parseQuery(''), null);
});
test('number formatting', () => {
    assert.equal(u.format(1 / 3, 7), '0.3333333');
    assert.equal(u.format(1000, 7), '1000');
    assert.equal(u.format(0.1 + 0.2, 7), '0.3');
    assert.equal(u.format(1.5e20, 7), '1.5 × 10^20');
    assert.equal(u.format(1.602176634e-19, 7), '1.602177 × 10^−19');
    assert.equal(u.format(0.00001234, 4), '1.234 × 10^−5');
    assert.equal(u.format(1234.5, 3, 'it'), '1230');
    assert.equal(u.format(0.5, 7, 'it'), '0,5');
    assert.equal(u.format(Infinity), '—');
    assert.equal(u.format(0), '0');
});
test('capital letters that change the unit; the Italian comma', () => {
    const go = (s) => { const q = u.parseQuery(s); return q && u.convert(q.value, q.cat, q.from, q.to); };
    assert.equal(go('1 mW in W'), 0.001);
    assert.equal(go('1 MW in kW'), 1000);
    assert.equal(go('8 Mb in MB'), 1);
    assert.equal(go('8 mb in MB'), 8, 'small letters stay bytes');
    assert.equal(go('1 mPa in Pa'), null, 'not taken for a megapascal');
    assert.equal(u.parseNumber('1,609', true), 1.609);
    assert.equal(u.parseNumber('1,609', false), 1609);
    assert.equal(u.parseNumber('1,234,567', true), 1234567);
});

test('Kb and Tb are bits like Mb and Gb', () => {
    const go = (q) => { const r = u.parseQuery(q); return r && u.convert(r.value, r.cat, r.from, r.to); };
    assert.equal(go('8 Kb in kB'), 1);
    assert.equal(go('8 Tb in TB'), 1);
    assert.equal(go('8 kb in kB'), 8, 'small letters stay bytes');
});
