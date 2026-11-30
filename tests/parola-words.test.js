// tests/parola-words.test.js — the big dictionary of "Parola": format, spot checks, vulgar words out, and the daily schedule frozen.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const js = (n) => require(path.join(__dirname, '..', 'public', 'js', n));
const { ANSWERS, EXTRA, BASE } = js('parola-words.js');
const { ANSWERS6, EXTRA6, BASE6 } = js('parola-words6.js');
const L = js('parola-logic.js');
const fixture = require('./fixtures/parola-schedule.json');   // the first 400 daily words of both modes, captured before the dictionary grew

const SPOT = ('aglio olive treno mangi pensi andai citta gatto libro porta mondo tempo notte giorno acqua fuoco terra cielo pasta pizza latte burro cena zuppa torta '
    + 'mela limone arance fiori rosa bosco monte fiume lago strada ponte piazza banco penna carta sedia tavolo letto camera cucina bagno chiave muro tetto luce buio '
    + 'ombra vento pioggia neve gelo caldo bello brutto grande nuovo vecchio lungo corto alto basso forte debole felice triste calmo lento amici amica nonno nonna madre '
    + 'padre figlio sposo parla corre salta dorme legge scrive canta balla ride piange vola nuota gioca ama mangia beve vede sente tocca apre chiude compra vende paga '
    + 'costa serve vuole sapra faro dico dici dice cugino tigre lupo zebra topo cavallo pesce rana ape aquila gallo mucca pecora capra oca anatra volpe orso lepre '
    + 'dente mano piede testa occhi naso bocca collo gamba spalla schiena cuore sangue pelle capelli libri scale ruote mesi anni ore ieri oggi domani sempre mai '
    + 'molto poco tanto quasi subito presto tardi forse invece ancora allora dopo prima fuori dentro sopra sotto vicino lontano anche pero mentre perche quando '
    + 'salto corsa gioco gioia amore odore sapore colpo danno forza legge lotta mezzo morte nave norma onore opera paese parte pesca pezzo prova punto razza regno resto ricco ruota scena scopo senso serie sogno sorte stato stile testo vista voce volta zaino zucca bacio banca barca carro cesto circo clima corpo corda crisi danza dieta drago fatto festa fondo forma frase furto gemma gesto globo gonna gusto isola lente linea lista lutto magia massa medio menta mente merce miele moda muso onda palla pasto patto pausa perla pigro pista poeta polpo porto posto pozzo prato quota radio ramo rete ritmo rotta salsa sasso scala segno sonno sorso spada spesa spina stalla strato sugo tappo tasca tazza tonno torre tosse trama trave trono vaso velo vetro vigna volto zampa treni sedie torte mele limoni gatti cani '
    + 'verde rosso giallo bianco nero blu viola grigio rosa marrone arrivo parto torno resto cerco trovo prendo lascio porto metto tengo faccio vado vengo').split(' ').filter((w, i, a) => /^[a-z]{5}$/.test(w) && a.indexOf(w) === i);
const SPOT6 = 'giorno pranzo sedano cipolla abbaio ancora andare aprire bambino perche citta'.split(' ').filter((w) => /^[a-z]{6}$/.test(w));
const VULGAR = ['cazzo', 'troia', 'vulva', 'cacca', 'fotti', 'merda', 'frocio', 'cagare', 'vagina', 'idiota', 'stronzo'];

test('5-letter lists: format, sorted EXTRA, no overlap, answers inside the accepted set', () => {
    for (const w of [...ANSWERS, ...EXTRA]) assert.match(w, /^[a-z]{5}$/, w);
    assert.deepEqual(EXTRA, [...new Set(EXTRA)].sort(), 'EXTRA sorted and unique');
    assert.equal(new Set(ANSWERS).size, ANSWERS.length);
    const acc = new Set([...ANSWERS, ...EXTRA]);
    assert.equal(acc.size, ANSWERS.length + EXTRA.length, 'no overlap');
    assert.ok(acc.size >= 5500, 'big dictionary: ' + acc.size);
    assert.equal(BASE, 659);
    for (const w of VULGAR) assert.ok(!acc.has(w), w);
});

test('6-letter lists: format, sorted EXTRA6, no overlap', () => {
    for (const w of [...ANSWERS6, ...EXTRA6]) assert.match(w, /^[a-z]{6}$/, w);
    assert.deepEqual(EXTRA6, [...new Set(EXTRA6)].sort(), 'EXTRA6 sorted and unique');
    assert.equal(new Set(ANSWERS6).size, ANSWERS6.length);
    const acc = new Set([...ANSWERS6, ...EXTRA6]);
    assert.equal(acc.size, ANSWERS6.length + EXTRA6.length);
    assert.ok(acc.size >= 12000, 'big dictionary: ' + acc.size);
    assert.equal(BASE6, 436);
    for (const w of VULGAR) assert.ok(!acc.has(w), w);
});

test('no roman numerals, no word of one letter, and every word has a vowel', () => {
    const roman = /^m{0,4}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;
    for (const w of [...ANSWERS, ...EXTRA, ...ANSWERS6, ...EXTRA6]) {
        assert.ok(!roman.test(w) && !/^(.)\1+$/.test(w) && /[aeiou]/.test(w), w);
    }
});

test('aglio and ordinary words and inflections are accepted', () => {
    const acc = new Set([...ANSWERS, ...EXTRA]), acc6 = new Set([...ANSWERS6, ...EXTRA6]);
    assert.ok(SPOT.length >= 150, 'spot list: ' + SPOT.length);
    const missing = SPOT.filter((w) => !acc.has(w));
    assert.deepEqual(missing, [], 'rejected: ' + missing.join(' '));
    assert.deepEqual(SPOT6.filter((w) => !acc6.has(w)), []);
    assert.ok(acc.has('aglio') && ANSWERS.includes('aglio'), 'aglio is a possible answer too');
});

test('the daily schedule of the first 400 days is exactly the one shipped before the dictionary grew', () => {
    for (let i = 0; i < 400; i++) {
        const d = new Date(2026, 0, 1 + i);
        assert.equal(L.dailyWord(d, ANSWERS, BASE), fixture.w5[i], '5 letters, day ' + i);
        assert.equal(L.dailyWord(d, ANSWERS6, BASE6), fixture.w6[i], '6 letters, day ' + i);
    }
    // the original answers are still the head of the list, in the same order, and the later days cover the new ones
    assert.equal(fixture.n5, BASE); assert.equal(fixture.n6, BASE6);
    const seen = new Set();
    for (let i = 0; i < ANSWERS.length; i++) seen.add(L.dailyWord(new Date(2026, 0, 1 + i), ANSWERS, BASE));
    assert.equal(seen.size, ANSWERS.length, 'one full cycle shows every answer once');
});
