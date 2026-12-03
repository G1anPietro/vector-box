// tests/strumenti-battitura.test.js — keystroke-dynamics maths of js/strumenti/battitura.js: features, profile, verify, identify, typos.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../public/js/strumenti/battitura.js');

const P = K.PHRASES.en;
let seed = 42;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
// a simulated typist: own hold time per key and own gap before each key; each attempt adds ~15% noise and a small overall speed change
const person = (holdBase, gapBase) => ({ hold: [...P].map(() => holdBase + rnd() * 50), gap: [...P].map(() => gapBase + rnd() * 200) });
function type(p, phrase = P) {
    const speed = 1 + gauss() * 0.06;
    let t = 1000;
    return [...phrase].map((k, i) => {
        if (i) t += Math.max(20, p.gap[i] * speed * (1 + gauss() * 0.15));
        return { k, down: t, up: t + Math.max(15, p.hold[i] * (1 + gauss() * 0.15)) };
    });
}
const enrol = (p) => K.buildProfile(Array.from({ length: 6 }, () => K.extract(type(p), P)));

test('both phrases exist and a clean attempt gives holds + two kinds of gaps', () => {
    assert.ok(K.PHRASES.it.length >= 25 && K.PHRASES.it.length <= 40 && P.length >= 25 && P.length <= 40);
    const v = K.extract([{ k: 'a', down: 0, up: 80 }, { k: 'b', down: 150, up: 200 }, { k: 'c', down: 190, up: 260 }], 'abc');
    assert.deepEqual(v, [80, 50, 70, 150, 40, 70, -10]);   // holds, keydown->keydown, keyup->keydown (negative = overlap)
});

test('typos, corrections, pastes and missing key-ups give no sample', () => {
    const good = type(person(90, 120));
    assert.ok(K.extract(good, P));
    const typo = good.map((e, i) => (i === 3 ? { ...e, k: 'x' } : e));
    assert.equal(K.extract(typo, P), null);
    const fixed = [...good.slice(0, 4), { k: 'Backspace', down: 1, up: 2 }, ...good.slice(4)];
    assert.equal(K.extract(fixed, P), null);
    assert.equal(K.extract(good.slice(0, -1), P), null);
    assert.equal(K.extract([...good.slice(0, 5), { k: 'paste' }, ...good.slice(6)], P), null);
    assert.equal(K.extract(good.map((e, i) => (i === 7 ? { ...e, up: NaN } : e)), P), null);
    assert.equal(K.buildProfile([K.extract(good, P)]), null, 'one sample is not a profile');
});

test('the same typist is accepted, a very different one is rejected', () => {
    const me = person(90, 120), other = person(60, 260);
    const prof = enrol(me);
    assert.ok(prof.threshold >= 1.5 && prof.threshold < 4, 'threshold from the spread: ' + prof.threshold);
    let ok = 0;
    for (let i = 0; i < 20; i++) ok += K.verify(prof, K.extract(type(me), P)).accepted ? 1 : 0;
    assert.ok(ok >= 17, 'own attempts accepted: ' + ok + '/20');
    for (let i = 0; i < 20; i++) {
        const r = K.verify(prof, K.extract(type(other), P));
        assert.equal(r.accepted, false);
        assert.ok(r.confidence > 0.5 && r.distance > r.threshold);
    }
    const exact = K.verify(prof, prof.mean);
    assert.ok(exact.accepted && exact.confidence > 0.95 && exact.distance === 0);
});

test('identification picks the closer profile, or nobody', () => {
    const a = person(90, 120), b = person(60, 260), c = person(140, 60);
    const profiles = [{ name: 'Io', profile: enrol(a) }, { name: 'Amico', profile: enrol(b) }];
    let right = 0;
    for (let i = 0; i < 10; i++) {
        right += K.identify(profiles, K.extract(type(a), P)).best === 'Io' ? 1 : 0;
        right += K.identify(profiles, K.extract(type(b), P)).best === 'Amico' ? 1 : 0;
    }
    assert.ok(right >= 18, 'right guesses: ' + right + '/20');
    const r = K.identify(profiles, K.extract(type(c), P));
    assert.equal(r.best, null, 'a stranger matches no one');
    assert.equal(r.ranking.length, 2);
    assert.ok(r.ranking[0].ratio <= r.ranking[1].ratio);
});
