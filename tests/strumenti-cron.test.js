// Cron explainer: pure logic of public/js/strumenti/cron.js
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../public/js/strumenti/cron.js');

const IT = [
    ['*/5 * * * *', 'Ogni 5 minuti'], ['30 3 * * *', 'Ogni giorno alle 03:30'], ['0 9 * * 1-5', 'Alle 09:00, dal lunedì al venerdì'],
    ['0 0 1 * *', 'Alle 00:00 del primo giorno di ogni mese'], ['15 14 1 * *', 'Alle 14:15 del primo giorno di ogni mese'],
    ['0 22 * * 1,3,5', 'Alle 22:00, ogni lunedì, mercoledì e venerdì'], ['0 */2 * * *', 'Ogni 2 ore'], ['* * * * *', 'Ogni minuto'],
    ['0 0 1 1 *', 'Alle 00:00 del 1° gennaio'], ['@daily', 'Ogni giorno alle 00:00'], ['@midnight', 'Ogni giorno alle 00:00'],
    ['@hourly', 'Ogni ora'], ['@weekly', 'Alle 00:00, ogni domenica'], ['@monthly', 'Alle 00:00 del primo giorno di ogni mese'],
    ['@yearly', 'Alle 00:00 del 1° gennaio'], ['@annually', 'Alle 00:00 del 1° gennaio'], ['@reboot', 'Una volta, all\'avvio del sistema'],
    ['15 * * * *', 'Ogni ora, al minuto 15'], ['0 9-17 * * *', 'Ogni ora, dalle 09:00 alle 17:00'], ['0 0 15 3 *', 'Alle 00:00 del 15 marzo'],
    ['0 0 1,15 * *', 'Alle 00:00 dei giorni 1 e 15 di ogni mese'], ['0 12 * * SUN', 'Alle 12:00, ogni domenica'], ['0 12 * * 5-7', 'Alle 12:00, dal venerdì alla domenica'],
    ['0 8 * jan,mar *', 'Ogni giorno alle 08:00, in gennaio e marzo'], ['0 0 13 * 5', 'Alle 00:00 del giorno 13 di ogni mese, oppure ogni venerdì'],
    ['*/10 * * * * *', 'Ogni 10 secondi'], ['0 30 9 * * MON', 'Alle 09:30, ogni lunedì'], ['0,30 9,18 * * *', 'Ogni giorno alle 09:00, 09:30, 18:00 e 18:30'],
    ['*/5 * 1 * *', 'Ogni 5 minuti, il primo giorno di ogni mese'], ['0 0 29 2 *', 'Alle 00:00 del 29 febbraio'],
];
test('explain in Italian', () => { for (const [e, t] of IT) assert.equal(c.explain(e, 'it').text, t, e); });

const EN = [
    ['*/5 * * * *', 'Every 5 minutes'], ['30 3 * * *', 'Every day at 03:30'], ['0 9 * * 1-5', 'At 09:00, Monday through Friday'],
    ['0 0 1 * *', 'At 00:00 on the first day of every month'], ['0 0 1 1 *', 'At 00:00 on January 1st'], ['0 0 22 3 *', 'At 00:00 on March 22nd'],
    ['0 22 * * 1,3,5', 'At 22:00, every Monday, Wednesday and Friday'], ['0 */2 * * *', 'Every 2 hours'], ['* * * * *', 'Every minute'],
    ['@reboot', 'Once, when the system starts'], ['0 0 13 * 5', 'At 00:00 on day 13 of every month, or every Friday'], ['*/10 * * * * *', 'Every 10 seconds'],
];
test('explain in English', () => { for (const [e, t] of EN) assert.equal(c.explain(e, 'en').text, t, e); });

test('field table and notes', () => {
    const r = c.explain('*/5 * * * *', 'it');
    assert.deepEqual(r.fields.map((f) => [f.label, f.raw, f.text]), [['minuto', '*/5', 'ogni 5'], ['ora', '*', 'ogni'], ['giorno del mese', '*', 'ogni'], ['mese', '*', 'ogni'], ['giorno della settimana', '*', 'ogni']]);
    assert.equal(c.explain('0 0 * * *', 'en').fields.length, 5);
    assert.equal(c.explain('0 0 0 * * *', 'en').fields.length, 6);
    assert.equal(c.explain('10-30/5 1,2 * mar mon-fri', 'en').fields[0].text, 'every 5, from 10 to 30');
    assert.equal(c.explain('0 0 13 * 5', 'en').notes.length, 1);          // OR rule note
    assert.equal(c.explain('0 0 * * 5', 'en').notes.length, 0);
    assert.equal(c.explain('0 0 0 * * *', 'en').notes.length, 1);         // Quartz/Spring note
});

test('errors name the field, in the page language', () => {
    assert.match(c.explain('61 * * * *', 'it').error, /«minuto».*fuori intervallo/);
    assert.match(c.explain('61 * * * *', 'en').error, /"minute".*out of range/);
    assert.match(c.explain('* * *', 'it').error, /trovati 3/);
    assert.match(c.explain('* * *', 'en').error, /found 3/);
    assert.match(c.explain('a b c d e', 'en').error, /"minute".*not valid/);
    assert.match(c.explain('', 'it').error, /Scrivi/);
    assert.match(c.explain('* * * 13 *', 'en').error, /"month"/);
    assert.match(c.explain('* * * * 8', 'en').error, /"day of week"/);
    assert.match(c.explain('0 0 ? * *', 'en').error, /Quartz/);
    assert.match(c.explain('0 0 L * *', 'it').error, /Quartz/);
    assert.match(c.explain('0 0 * * 5#2', 'en').error, /Quartz/);
    assert.match(c.explain('*/0 * * * *', 'en').error, /step/);
    assert.match(c.explain('5-1 * * * *', 'en').error, /backwards/);
    assert.match(c.explain('@nope', 'en').error, /not valid/);
    assert.equal(c.explain('61 * * * *', 'en').ok, false);
    assert.deepEqual(c.nextRuns('61 * * * *', new Date(0), 3, true), []);
});

test('parse: lists, names, 7 = Sunday', () => {
    const p = c.parse('0 0 * JAN-MAR 0,7', 'en');
    assert.deepEqual(p.f.mon.values, [1, 2, 3]);
    assert.deepEqual(p.f.dow.values, [0]);
    assert.deepEqual(c.parse('*/20 * * * *', 'en').f.min.values, [0, 20, 40]);
    assert.deepEqual(c.parse('10-30/10 * * * *', 'en').f.min.values, [10, 20, 30]);
});

const iso = (a) => a.map((d) => d.toISOString());
test('nextRuns UTC: step, month end, year end', () => {
    assert.deepEqual(iso(c.nextRuns('*/20 * * * *', new Date('2026-01-01T00:00:00Z'), 3, true)), ['2026-01-01T00:20:00.000Z', '2026-01-01T00:40:00.000Z', '2026-01-01T01:00:00.000Z']);
    assert.deepEqual(iso(c.nextRuns('10-30/10 9 * * *', new Date('2026-03-01T09:10:00Z'), 3, true)), ['2026-03-01T09:20:00.000Z', '2026-03-01T09:30:00.000Z', '2026-03-02T09:10:00.000Z']);
    assert.deepEqual(iso(c.nextRuns('0 0 31 * *', new Date('2026-01-31T00:00:00Z'), 3, true)), ['2026-03-31T00:00:00.000Z', '2026-05-31T00:00:00.000Z', '2026-07-31T00:00:00.000Z']);
    assert.deepEqual(iso(c.nextRuns('59 23 * * *', new Date('2026-12-31T23:59:00Z'), 2, true)), ['2027-01-01T23:59:00.000Z', '2027-01-02T23:59:00.000Z']);
    assert.deepEqual(iso(c.nextRuns('0 0 1 * *', new Date('2026-12-15T10:00:00Z'), 2, true)), ['2027-01-01T00:00:00.000Z', '2027-02-01T00:00:00.000Z']);
});
test('nextRuns UTC: leap day', () => {
    assert.deepEqual(iso(c.nextRuns('0 0 29 2 *', new Date('2026-03-01T00:00:00Z'), 2, true)), ['2028-02-29T00:00:00.000Z', '2032-02-29T00:00:00.000Z']);
    assert.deepEqual(iso(c.nextRuns('0 0 29 2 *', new Date('2028-02-29T00:00:00Z'), 1, true)), ['2032-02-29T00:00:00.000Z']);
});
test('nextRuns UTC: day-of-month OR day-of-week', () => {
    // 2026-01-01 is a Thursday; "13th or Friday": Fridays 2,9 and the 13th (a Tuesday) all match
    assert.deepEqual(iso(c.nextRuns('0 0 13 * 5', new Date('2026-01-01T00:00:00Z'), 4, true)), ['2026-01-02T00:00:00.000Z', '2026-01-09T00:00:00.000Z', '2026-01-13T00:00:00.000Z', '2026-01-16T00:00:00.000Z']);
    // only one restricted: AND with the star, so just Mondays
    assert.deepEqual(iso(c.nextRuns('0 0 * * 1', new Date('2026-01-01T00:00:00Z'), 2, true)), ['2026-01-05T00:00:00.000Z', '2026-01-12T00:00:00.000Z']);
    assert.deepEqual(iso(c.nextRuns('0 0 * * 0', new Date('2026-01-01T00:00:00Z'), 1, true)), iso(c.nextRuns('0 0 * * 7', new Date('2026-01-01T00:00:00Z'), 1, true)));
});
test('nextRuns UTC: seconds field, strictly after fromDate, n', () => {
    assert.deepEqual(iso(c.nextRuns('*/20 * * * * *', new Date('2026-01-01T00:00:40Z'), 2, true)), ['2026-01-01T00:01:00.000Z', '2026-01-01T00:01:20.000Z']);
    assert.equal(c.nextRuns('* * * * *', new Date('2026-01-01T00:00:00Z'), 5, true).length, 5);
    assert.equal(c.nextRuns('* * * * *', new Date('2026-01-01T00:00:00Z'), 1, true)[0].toISOString(), '2026-01-01T00:01:00.000Z');
    assert.deepEqual(c.nextRuns('@reboot', new Date(), 5, true), []);
    assert.equal(c.nextRuns('@daily', new Date('2026-01-01T12:00:00Z'), 1, true)[0].toISOString(), '2026-01-02T00:00:00.000Z');
});
test('nextRuns local time uses the local clock', () => {
    const r = c.nextRuns('30 3 * * *', new Date(2026, 5, 10, 12, 0, 0), 2, false);
    assert.deepEqual(r.map((d) => [d.getDate(), d.getHours(), d.getMinutes()]), [[11, 3, 30], [12, 3, 30]]);
});
test('a step that does not divide the hour or the day is told minute by minute', () => {
    assert.equal(c.explain('*/45 * * * *', 'en').text, 'At minutes 0 and 45 of every hour');
    assert.equal(c.explain('*/90 * * * *', 'en').text, c.explain('0 * * * *', 'en').text);
    assert.doesNotMatch(c.explain('0 */5 * * *', 'en').text, /Every 5 hours/);
    assert.match(c.explain('0 */5 * * *', 'en').text, /^At minute 0, /, 'one minute: singular');
    assert.equal(c.explain('*/15 * * * *', 'en').text, 'Every 15 minutes');
});
