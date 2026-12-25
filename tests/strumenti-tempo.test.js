// Dates and timestamps: pure logic of public/js/strumenti/tempo.js (fixed dates, DST changes, leap years)
const test = require('node:test');
const assert = require('node:assert/strict');
const t = require('../public/js/strumenti/tempo.js');
const W = (y, mo, d, h = 0, mi = 0, s = 0) => ({ y, mo, d, h, mi, s, ms: 0 });
const U = (y, mo, d, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s);

test('timestamp unit detection and parsing', () => {
    assert.deepEqual(t.parseTimestamp('1700000000'), { ms: 1700000000000, unit: 's' });
    assert.deepEqual(t.parseTimestamp('1700000000123'), { ms: 1700000000123, unit: 'ms' });
    assert.deepEqual(t.parseTimestamp('1700000000123456'), { ms: 1700000000123, unit: 'us' });
    assert.deepEqual(t.parseTimestamp('-86400'), { ms: -86400000, unit: 's' });
    assert.deepEqual(t.parseTimestamp('1_700_000_000.5'), { ms: 1700000000500, unit: 's' });
    assert.equal(t.parseTimestamp('abc'), null); assert.equal(t.parseTimestamp(''), null);
    assert.equal(t.parseTimestamp('9'.repeat(30)), null);
});
test('iso and rfc2822 in zones', () => {
    const ms = 1700000000000;   // 2023-11-14T22:13:20Z
    assert.equal(t.iso(ms, 'UTC'), '2023-11-14T22:13:20.000Z');
    assert.equal(t.iso(ms, 'Europe/Rome'), '2023-11-14T23:13:20.000+01:00');
    assert.equal(t.iso(ms, 'Asia/Kolkata'), '2023-11-15T03:43:20.000+05:30');
    assert.equal(t.iso(ms, 'America/New_York'), '2023-11-14T17:13:20.000-05:00');
    assert.equal(t.rfc2822(ms, 'UTC'), 'Tue, 14 Nov 2023 22:13:20 +0000');
    assert.equal(t.rfc2822(ms, 'Asia/Tokyo'), 'Wed, 15 Nov 2023 07:13:20 +0900');
    assert.equal(t.iso(0, 'UTC'), '1970-01-01T00:00:00.000Z');
    assert.equal(t.iso(-1000, 'UTC'), '1969-12-31T23:59:59.000Z');
});
test('relative', () => {
    const now = U(2024, 1, 1);
    assert.equal(t.relative(now + 3 * 3600000, now, 'en'), 'in 3 hours');
    assert.equal(t.relative(now - 2 * 86400000, now, 'en'), '2 days ago');
    assert.equal(t.relative(now - 10000, now, 'en'), '10 seconds ago');
    assert.match(t.relative(now + 5 * 86400000, now, 'it'), /tra 5 giorni/);
});
test('calendar facts: leap years, weekday, ISO week, day of year', () => {
    assert.deepEqual([1900, 2000, 2023, 2024, 2100].map(t.isLeap), [false, true, false, true, false]);
    assert.equal(t.daysIn(2024, 2), 29); assert.equal(t.daysIn(2023, 2), 28);
    assert.equal(t.dayOfWeek(W(2000, 1, 1)), 6); assert.equal(t.dayOfWeek(W(2024, 2, 29)), 4);
    assert.equal(t.dayOfYear(W(2024, 12, 31)), 366); assert.equal(t.dayOfYear(W(2023, 12, 31)), 365); assert.equal(t.dayOfYear(W(2024, 3, 1)), 61);
    assert.deepEqual(t.isoWeek(W(2021, 1, 1)), { year: 2020, week: 53 });
    assert.deepEqual(t.isoWeek(W(2024, 12, 30)), { year: 2025, week: 1 });
    assert.deepEqual(t.isoWeek(W(2024, 1, 1)), { year: 2024, week: 1 });
    assert.deepEqual(t.isoWeek(W(2026, 12, 31)), { year: 2026, week: 53 });
    assert.deepEqual(t.facts(U(2024, 2, 29, 12), 'UTC'), { weekday: 4, week: 9, weekYear: 2024, dayOfYear: 60, leap: true, year: 2024 });
});
test('wall to instant around DST (Europe/Rome 2024)', () => {
    const z = 'Europe/Rome';
    assert.equal(t.wallToMs(W(2024, 3, 30, 12), z), U(2024, 3, 30, 11));            // CET +1
    assert.equal(t.wallToMs(W(2024, 3, 31, 12), z), U(2024, 3, 31, 10));            // CEST +2
    assert.equal(t.wallToMs(W(2024, 3, 31, 2, 30), z), U(2024, 3, 31, 1, 30));      // does not exist: moved forward to 03:30 CEST
    assert.equal(t.iso(t.wallToMs(W(2024, 3, 31, 2, 30), z), z), '2024-03-31T03:30:00.000+02:00');
    assert.equal(t.wallToMs(W(2024, 10, 27, 2, 30), z), U(2024, 10, 27, 0, 30));    // ambiguous: the earlier (CEST)
    assert.equal(t.wallToMs(W(2024, 10, 27, 3, 30), z), U(2024, 10, 27, 2, 30));
    assert.equal(t.wallToMs(W(2024, 7, 1, 12), 'America/New_York'), U(2024, 7, 1, 16));
    assert.equal(t.wallToMs(W(2024, 7, 1, 12), 'UTC'), U(2024, 7, 1, 12));
});
test('difference: calendar units, month ends, leap day, DST', () => {
    let d = t.diff(W(2024, 1, 31), W(2024, 3, 1), 'UTC');
    assert.deepEqual([d.years, d.months, d.days], [0, 1, 1]);
    assert.equal(d.totalDays, 30);
    d = t.diff(W(2023, 2, 28), W(2024, 2, 29), 'UTC'); assert.deepEqual([d.years, d.months, d.days], [1, 0, 1]);
    d = t.diff(W(2000, 2, 29), W(2024, 2, 29), 'UTC'); assert.deepEqual([d.years, d.months, d.days], [24, 0, 0]); assert.equal(d.totalDays, 8766);
    d = t.diff(W(2024, 1, 1, 10, 30), W(2024, 1, 2, 12, 45, 15), 'UTC'); assert.deepEqual([d.days, d.hours, d.minutes, d.seconds], [1, 2, 15, 15]);
    d = t.diff(W(2024, 3, 2), W(2024, 1, 1), 'UTC'); assert.equal(d.negative, true); assert.deepEqual([d.months, d.days], [2, 1]);
    d = t.diff(W(2024, 3, 30, 12), W(2024, 3, 31, 12), 'Europe/Rome'); assert.equal(d.days, 1); assert.equal(d.totalHours, 23);
    assert.equal(t.diff(U(2024, 1, 1), U(2024, 1, 1), 'UTC').totalSeconds, 0);
});
test('add and subtract: month clamp, DST, real hours', () => {
    const z = 'Europe/Rome', iso = (ms) => t.iso(ms, z);
    assert.equal(t.iso(t.add(U(2024, 1, 31, 12), 'UTC', { months: 1 }, 1), 'UTC'), '2024-02-29T12:00:00.000Z');
    assert.equal(t.iso(t.add(U(2023, 1, 31, 12), 'UTC', { months: 1 }, 1), 'UTC'), '2023-02-28T12:00:00.000Z');
    assert.equal(t.iso(t.add(U(2024, 2, 29, 12), 'UTC', { years: 1 }, 1), 'UTC'), '2025-02-28T12:00:00.000Z');
    assert.equal(t.iso(t.add(U(2024, 3, 31, 12), 'UTC', { months: 1 }, -1), 'UTC'), '2024-02-29T12:00:00.000Z');
    assert.equal(t.iso(t.add(U(2024, 12, 31, 0), 'UTC', { days: 1 }, 1), 'UTC'), '2025-01-01T00:00:00.000Z');
    const start = t.wallToMs(W(2024, 3, 30, 12), z);
    assert.equal(iso(t.add(start, z, { days: 1 }, 1)), '2024-03-31T12:00:00.000+02:00');       // same wall time
    assert.equal(iso(t.add(start, z, { hours: 24 }, 1)), '2024-03-31T13:00:00.000+02:00');     // 24 real hours
    assert.equal(iso(t.add(start, z, { days: 1, hours: 1, minutes: 30 }, -1)), '2024-03-29T10:30:00.000+01:00');
});
test('parseLocal and countdown and zones', () => {
    assert.deepEqual(t.parseLocal('2024-02-29T13:05'), W(2024, 2, 29, 13, 5, 0));
    assert.equal(t.parseLocal('2023-02-29T00:00'), null); assert.equal(t.parseLocal('nope'), null); assert.equal(t.parseLocal('2024-13-01T00:00'), null);
    assert.equal(t.toLocalInput(W(2024, 2, 9, 3, 4, 5)), '2024-02-09T03:04:05');
    assert.deepEqual(t.countdown(1000 + 90061000, 1000), { past: false, days: 1, hours: 1, minutes: 1, seconds: 1 });
    assert.equal(t.countdown(0, 5000).past, true);
    assert.ok(t.validZone('Europe/Rome')); assert.ok(!t.validZone('Mars/Base')); assert.ok(!t.validZone(''));
    t.ZONES.forEach((z) => assert.ok(t.validZone(z), z));
    assert.equal(t.offsetLabel(-330, true), '-05:30');
});

test('difference across a clock change: hours are real time and agree with the total', () => {
    const z = 'Europe/Rome', hm = (a, b) => { const r = t.diff(a, b, z); return [r.years, r.months, r.days, r.hours, r.minutes, r.totalHours]; };
    assert.deepEqual(hm(W(2026, 10, 25, 1), W(2026, 10, 25, 4)), [0, 0, 0, 4, 0, 4]);
    assert.deepEqual(hm(W(2027, 3, 28, 1, 30), W(2027, 3, 28, 2, 30)), [0, 0, 0, 1, 0, 1]);
    assert.deepEqual(hm(W(2027, 3, 27, 12), W(2027, 3, 28, 12)), [0, 0, 1, 0, 0, 23], 'the same hour of the next day is one day');
    assert.deepEqual(hm(W(2026, 10, 24, 1), W(2026, 10, 25, 4)), [0, 0, 1, 4, 0, 28]);
    assert.deepEqual(hm(U(2026, 10, 25, 0, 50), U(2026, 10, 25, 1, 10)), [0, 0, 0, 0, 20, 1 / 3], '02:50 to 02:10 while the clocks go back');
    assert.deepEqual(hm(U(2026, 10, 25, 1, 10), U(2026, 10, 25, 1, 40)), [0, 0, 0, 0, 30, 0.5], 'inside the second 2 o\'clock');
});
test('a timestamp with a decimal comma; commas between thousands still work', () => {
    assert.equal(t.parseTimestamp('1700000000,5').ms, 1700000000500);
    assert.equal(t.parseTimestamp('1700000000,123').ms, 1700000000123);
    assert.equal(t.parseTimestamp('1,700,000,000').ms, 1700000000000);
    assert.equal(t.parseTimestamp('86,400').ms, 86400000);
});
