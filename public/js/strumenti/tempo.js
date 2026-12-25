// js/strumenti/tempo.js — dates and timestamps: Unix time, time zones (Intl), differences, add/subtract, world clock, countdown. Pure logic in `api` (wall-clock maths done with Intl parts, so DST and month ends are handled by the platform's zone data).
(function () {
    'use strict';
    const DAY = 86400000;
    const ZONES = ['UTC', 'Europe/Rome', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Lisbon', 'Europe/Athens', 'Europe/Moscow', 'Europe/Istanbul', 'Africa/Cairo', 'Africa/Lagos', 'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Seoul', 'Australia/Perth', 'Australia/Sydney', 'Pacific/Auckland', 'Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Toronto', 'America/Mexico_City', 'America/Bogota', 'America/Sao_Paulo', 'America/Argentina/Buenos_Aires', 'Atlantic/Reykjavik'];
    const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const p2 = (n) => String(Math.abs(n)).padStart(2, '0');

    // ---- zones and wall clock
    const fmts = {};
    function validZone(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return !!tz; } catch (e) { return false; } }
    function wall(ms, tz) {
        const f = fmts[tz] || (fmts[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', era: 'short' }));
        const o = {};
        f.formatToParts(new Date(Math.floor(ms / 1000) * 1000)).forEach((x) => { o[x.type] = x.value; });
        const y = +o.year * (/^B/i.test(o.era) ? -1 : 1);
        return { y, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, ms: ((ms % 1000) + 1000) % 1000 };
    }
    function utc(y, mo, d, h, mi, s, ms) { const t = new Date(0); t.setUTCFullYear(y, mo - 1, d); t.setUTCHours(h || 0, mi || 0, s || 0, ms || 0); return t.getTime(); }
    const naive = (w) => utc(w.y, w.mo, w.d, w.h, w.mi, w.s, w.ms);
    function offsetMs(ms, tz) { return naive(wall(ms, tz)) - ms; }
    // a wall-clock time in a zone -> instant. Ambiguous (clocks go back): the earlier one. Missing (clocks go forward): shifted forward, like JS Date.
    function wallToMs(w, tz) {
        const g = naive(w), before = offsetMs(g - DAY, tz), after = offsetMs(g + DAY, tz);
        const c = [...new Set([before, after])].map((o) => g - o).filter((t) => { const x = wall(t, tz); return x.y === w.y && x.mo === w.mo && x.d === w.d && x.h === w.h && x.mi === w.mi && x.s === w.s; });
        return c.length ? Math.min(...c) : g - before;
    }
    function offsetLabel(min, colon) { const s = min < 0 ? '-' : '+', a = Math.abs(min); return s + p2(Math.floor(a / 60)) + (colon ? ':' : '') + p2(a % 60); }

    // ---- timestamps
    // |n| < 1e11 seconds (until year 5138), < 1e14 milliseconds, otherwise microseconds
    function detect(n) { const a = Math.abs(n); return a < 1e11 ? 's' : a < 1e14 ? 'ms' : 'us'; }
    function parseTimestamp(str) {
        let t = String(str).trim().replace(/[\s_]/g, '');
        if (/^-?\d+,\d+$/.test(t) && !/^-?\d{1,3},\d{3}$/.test(t)) t = t.replace(',', '.');   // one comma that cannot be a thousands separator
        t = t.replace(/,/g, '');
        if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
        const n = Number(t), unit = detect(n), ms = unit === 's' ? n * 1000 : unit === 'ms' ? n : n / 1000;
        if (!isFinite(ms) || Math.abs(ms) > 8.64e15) return null;
        return { ms: Math.round(ms), unit };
    }
    function iso(ms, tz) {
        const w = wall(ms, tz), off = Math.round(offsetMs(ms, tz) / 60000), Y = w.y < 0 || w.y > 9999 ? (w.y < 0 ? '-' : '+') + String(Math.abs(w.y)).padStart(6, '0') : String(w.y).padStart(4, '0');
        return Y + '-' + p2(w.mo) + '-' + p2(w.d) + 'T' + p2(w.h) + ':' + p2(w.mi) + ':' + p2(w.s) + '.' + String(w.ms).padStart(3, '0') + (tz === 'UTC' ? 'Z' : offsetLabel(off, true));
    }
    function rfc2822(ms, tz) {
        const w = wall(ms, tz), off = Math.round(offsetMs(ms, tz) / 60000);
        return DOW_EN[dayOfWeek(w)] + ', ' + p2(w.d) + ' ' + MON_EN[w.mo - 1] + ' ' + w.y + ' ' + p2(w.h) + ':' + p2(w.mi) + ':' + p2(w.s) + ' ' + (tz === 'UTC' ? '+0000' : offsetLabel(off, false));
    }
    function relative(ms, nowMs, lang) {
        const rf = new Intl.RelativeTimeFormat(lang === 'it' ? 'it' : 'en', { numeric: 'auto' });
        const d = (ms - nowMs) / 1000, a = Math.abs(d);
        const [v, u] = a < 60 ? [d, 'second'] : a < 3600 ? [d / 60, 'minute'] : a < 86400 ? [d / 3600, 'hour'] : a < 2592000 ? [d / 86400, 'day'] : a < 31557600 ? [d / 2629800, 'month'] : [d / 31557600, 'year'];
        return rf.format(Math.round(v), u);
    }

    // ---- calendar facts
    const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const daysIn = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    const dayOfWeek = (w) => new Date(utc(w.y, w.mo, w.d)).getUTCDay();      // 0 = Sunday
    const dayOfYear = (w) => Math.round((utc(w.y, w.mo, w.d) - utc(w.y, 1, 1)) / DAY) + 1;
    function isoWeek(w) {
        const dt = utc(w.y, w.mo, w.d), dow = (new Date(dt).getUTCDay() + 6) % 7, thu = dt + (3 - dow) * DAY, y = new Date(thu).getUTCFullYear();
        return { year: y, week: Math.floor((thu - utc(y, 1, 1)) / DAY / 7) + 1 };
    }
    function addMonths(w, n) {
        const t = w.y * 12 + (w.mo - 1) + n, y = Math.floor(t / 12), mo = t - y * 12 + 1;
        return Object.assign({}, w, { y, mo, d: Math.min(w.d, daysIn(y, mo)) });
    }
    // calendar difference on wall-clock values; totals use real elapsed time
    function diff(a, b, tz) {
        const ma = typeof a === 'number' ? a : wallToMs(a, tz), mb = typeof b === 'number' ? b : wallToMs(b, tz);
        const neg = mb < ma, [m1, m2] = neg ? [mb, ma] : [ma, mb];
        const w1 = wall(m1, tz), w2 = wall(m2, tz);
        let tm = (w2.y - w1.y) * 12 + (w2.mo - w1.mo);
        if (naive(addMonths(w1, tm)) > naive(w2)) tm--;
        let rest = naive(w2) - naive(addMonths(w1, tm));
        let days = Math.floor(rest / DAY);
        const el = m2 - m1;
        if (naive(w1) > naive(w2)) { tm = days = 0; rest = el; }   // less than an hour, while the clocks go back
        else rest = tm || days ? Math.max(0, m2 - add(m1, tz, { months: tm, days }, 1)) : el;   // what is left is real time: the clocks may have changed in between
        const hours = Math.floor(rest / 3600000); rest -= hours * 3600000;
        const minutes = Math.floor(rest / 60000); rest -= minutes * 60000;
        return { negative: neg, years: Math.floor(tm / 12), months: tm % 12, days, hours, minutes, seconds: Math.floor(rest / 1000), totalDays: el / DAY, totalHours: el / 3600000, totalSeconds: el / 1000 };
    }
    // years/months/days move the wall clock (Jan 31 + 1 month = last day of Feb; a day across DST keeps the same wall time); hours/minutes/seconds are real elapsed time
    function add(ms, tz, amt, sign) {
        const k = sign < 0 ? -1 : 1, w = wall(ms, tz), n = (v) => (Number(v) || 0) * k;
        const m = addMonths(w, n(amt.years) * 12 + n(amt.months));
        const d = new Date(utc(m.y, m.mo, m.d) + n(amt.days) * DAY);
        const moved = wallToMs({ y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: w.h, mi: w.mi, s: w.s, ms: w.ms }, tz);
        return moved + n(amt.hours) * 3600000 + n(amt.minutes) * 60000 + n(amt.seconds) * 1000;
    }
    function parseLocal(str) {
        const m = /^(-?\d{4,6})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(str).trim());
        if (!m) return null;
        const w = { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: +(m[6] || 0), ms: 0 };
        if (w.mo < 1 || w.mo > 12 || w.d < 1 || w.d > daysIn(w.y, w.mo) || w.h > 23 || w.mi > 59 || w.s > 59) return null;
        return w;
    }
    const toLocalInput = (w) => String(w.y).padStart(4, '0') + '-' + p2(w.mo) + '-' + p2(w.d) + 'T' + p2(w.h) + ':' + p2(w.mi) + ':' + p2(w.s);
    function facts(ms, tz) { const w = wall(ms, tz), iw = isoWeek(w); return { weekday: dayOfWeek(w), week: iw.week, weekYear: iw.year, dayOfYear: dayOfYear(w), leap: isLeap(w.y), year: w.y }; }
    function countdown(targetMs, nowMs) {
        const d = targetMs - nowMs, a = Math.abs(d);
        return { past: d < 0, days: Math.floor(a / DAY), hours: Math.floor(a % DAY / 3600000), minutes: Math.floor(a % 3600000 / 60000), seconds: Math.floor(a % 60000 / 1000) };
    }

    const api = { ZONES, validZone, wall, wallToMs, offsetMs, detect, parseTimestamp, iso, rfc2822, relative, isLeap, daysIn, dayOfWeek, dayOfYear, isoWeek, addMonths, diff, add, parseLocal, toLocalInput, facts, countdown, offsetLabel };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    // ---- UI
    const root = document.getElementById('tool-tempo');
    if (!root) return;
    const it = document.documentElement.lang === 'it', lang = it ? 'it' : 'en', loc = it ? 'it-IT' : 'en-GB';
    const T = it ? {
        now: 'Adesso', secs: 'Secondi (Unix)', millis: 'Millisecondi', copy: 'Copia', copied: 'Copiato', tz: 'Fuso orario (IANA)', tzHint: 'Scrivi o scegli, per esempio Europe/Rome. Usato da tutte le sezioni qui sotto.', tzBad: 'Fuso orario sconosciuto.',
        h1: 'Timestamp in data', ts: 'Timestamp Unix', tsHint: 'Secondi, millisecondi o microsecondi: l\'unità viene riconosciuta da sola.', tsBad: 'Numero non valido o fuori intervallo.', unit: { s: 'secondi', ms: 'millisecondi', us: 'microsecondi' }, detected: 'Riconosciuto come', useNow: 'Usa adesso',
        utc: 'UTC', local: 'Ora locale del browser', chosen: 'Fuso scelto', iso: 'ISO 8601', rfc: 'RFC 2822', human: 'Leggibile', rel: 'Relativo', wd: 'Giorno della settimana', wk: 'Settimana ISO', doy: 'Giorno dell\'anno', leap: 'Anno bisestile', yes: 'sì', no: 'no',
        h2: 'Data in timestamp', date: 'Data e ora (nel fuso scelto)', dateBad: 'Data non valida.', secOut: 'Timestamp (secondi)', msOut: 'Timestamp (millisecondi)',
        h3: 'Differenza fra due date', from: 'Da', to: 'A', total: 'Totale', days: 'giorni', hours: 'ore', minutes: 'minuti', seconds: 'secondi', years: 'anni', months: 'mesi', neg: 'La seconda data precede la prima.', totalDays: 'Giorni totali', totalHours: 'Ore totali', totalSecs: 'Secondi totali',
        h4: 'Somma o sottrai', base: 'Data di partenza', add: 'Aggiungi', sub: 'Sottrai', result: 'Risultato', addHint: 'Anni, mesi e giorni spostano il calendario (31 gen + 1 mese = ultimo giorno di febbraio); ore, minuti e secondi sono tempo reale.',
        h5: 'Orologi del mondo', addZone: 'Aggiungi', remove: 'Rimuovi', zoneIn: 'Aggiungi un fuso',
        h6: 'Conto alla rovescia', target: 'Data obiettivo (nel fuso scelto)', left: 'Mancano', passed: 'Trascorso da', weekdays: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
    } : {
        now: 'Now', secs: 'Seconds (Unix)', millis: 'Milliseconds', copy: 'Copy', copied: 'Copied', tz: 'Time zone (IANA)', tzHint: 'Type or pick one, for example Europe/Rome. Used by every section below.', tzBad: 'Unknown time zone.',
        h1: 'Timestamp to date', ts: 'Unix timestamp', tsHint: 'Seconds, milliseconds or microseconds: the unit is detected automatically.', tsBad: 'Invalid or out-of-range number.', unit: { s: 'seconds', ms: 'milliseconds', us: 'microseconds' }, detected: 'Detected as', useNow: 'Use now',
        utc: 'UTC', local: 'Browser local time', chosen: 'Chosen zone', iso: 'ISO 8601', rfc: 'RFC 2822', human: 'Readable', rel: 'Relative', wd: 'Day of the week', wk: 'ISO week', doy: 'Day of the year', leap: 'Leap year', yes: 'yes', no: 'no',
        h2: 'Date to timestamp', date: 'Date and time (in the chosen zone)', dateBad: 'Invalid date.', secOut: 'Timestamp (seconds)', msOut: 'Timestamp (milliseconds)',
        h3: 'Difference between two dates', from: 'From', to: 'To', total: 'Total', days: 'days', hours: 'hours', minutes: 'minutes', seconds: 'seconds', years: 'years', months: 'months', neg: 'The second date is before the first.', totalDays: 'Total days', totalHours: 'Total hours', totalSecs: 'Total seconds',
        h4: 'Add or subtract', base: 'Start date', add: 'Add', sub: 'Subtract', result: 'Result', addHint: 'Years, months and days move the calendar (Jan 31 + 1 month = last day of February); hours, minutes and seconds are real elapsed time.',
        h5: 'World clock', addZone: 'Add', remove: 'Remove', zoneIn: 'Add a zone',
        h6: 'Countdown', target: 'Target date (in the chosen zone)', left: 'Time left', passed: 'Elapsed since', weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    };
    const ONE = { anni: 'anno', mesi: 'mese', giorni: 'giorno', ore: 'ora', minuti: 'minuto', secondi: 'secondo', years: 'year', months: 'month', days: 'day', hours: 'hour', minutes: 'minute', seconds: 'second' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); if (kids) n.append(...kids); return n; };
    let uid = 0;
    const field = (label, ctl) => { ctl.id = 'tp-' + (++uid); return el('div', { className: 'tp-field' }, [el('label', { htmlFor: ctl.id, textContent: label }), ctl]); };
    const sect = (title) => { const s = el('section', { className: 'tp-sect' }, [el('h3', { className: 'tp-h', textContent: title })]); root.appendChild(s); return s; };
    async function copyText(text, b) {
        try { await navigator.clipboard.writeText(text); } catch (e) { const t = el('textarea', { value: text }); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* text stays visible */ } t.remove(); }
        b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1500);
    }
    function rows(box, list) {
        box.textContent = '';
        list.forEach(([k, v]) => {
            const b = el('button', { type: 'button', className: 'btn ghost small tp-copy', textContent: T.copy }), c = el('code', { className: 'tp-v', textContent: v });
            b.addEventListener('click', () => copyText(c.textContent, b));
            box.appendChild(el('div', { className: 'tp-row' }, [el('span', { className: 'tp-k', textContent: k }), c, b]));
        });
    }
    const msg = (box, text) => { box.textContent = ''; box.appendChild(el('p', { className: 'tp-err', textContent: text, role: 'alert' })); };
    const browserTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } })();
    const human = (ms, tz) => new Intl.DateTimeFormat(loc, { dateStyle: 'full', timeStyle: 'long', timeZone: tz }).format(new Date(ms));

    // zone picker
    const dl = el('datalist', { id: 'tp-zones' }, ZONES.concat(ZONES.includes(browserTz) ? [] : [browserTz]).map((z) => el('option', { value: z })));
    const tzIn = el('input', { type: 'text', className: 'input', value: browserTz, autocomplete: 'off', spellcheck: false }); tzIn.setAttribute('list', 'tp-zones');
    const tzMsg = el('p', { className: 'tp-err' });
    const zone = () => (validZone(tzIn.value.trim()) ? tzIn.value.trim() : browserTz);
    root.append(dl, field(T.tz, tzIn), tzMsg, el('p', { className: 'hint', textContent: T.tzHint }));

    // 1. now
    const s0 = sect(T.now), nowBox = el('div');
    s0.appendChild(nowBox);
    rows(nowBox, [[T.secs, ''], [T.millis, '']]);
    const nowV = nowBox.querySelectorAll('.tp-v');
    function tick() { const n = Date.now(); nowV[0].textContent = String(Math.floor(n / 1000)); nowV[1].textContent = String(n); }
    tick(); setInterval(tick, 100);

    // 2. timestamp -> date
    const s1 = sect(T.h1), tsIn = el('input', { type: 'text', className: 'input', inputMode: 'numeric', value: String(Math.floor(Date.now() / 1000)), autocomplete: 'off' }), tsOut = el('div'), tsNote = el('p', { className: 'hint' });
    const useNow = el('button', { type: 'button', className: 'btn ghost', textContent: T.useNow }); useNow.addEventListener('click', () => { tsIn.value = String(Math.floor(Date.now() / 1000)); render1(); });
    s1.append(field(T.ts, tsIn), el('p', { className: 'hint', textContent: T.tsHint }), useNow, tsNote, tsOut);
    function render1() {
        const r = parseTimestamp(tsIn.value);
        if (!r) { tsNote.textContent = ''; msg(tsOut, T.tsBad); return; }
        tsNote.textContent = T.detected + ': ' + T.unit[r.unit];
        const tz = zone(), list = [[T.utc + ' — ' + T.iso, iso(r.ms, 'UTC')], [T.utc + ' — ' + T.rfc, rfc2822(r.ms, 'UTC')], [T.local + ' (' + browserTz + ')', iso(r.ms, browserTz)]];
        if (tz !== browserTz) list.push([T.chosen + ' (' + tz + ')', iso(r.ms, tz)]);
        list.push([T.chosen + ' — ' + T.rfc, rfc2822(r.ms, tz)], [T.chosen + ' — ' + T.human, human(r.ms, tz)], [T.rel, relative(r.ms, Date.now(), lang)]);
        const f = facts(r.ms, tz);
        list.push([T.wd, T.weekdays[f.weekday]], [T.wk, f.weekYear + '-W' + p2(f.week)], [T.doy, String(f.dayOfYear)], [T.leap + ' (' + f.year + ')', f.leap ? T.yes : T.no]);
        rows(tsOut, list);
    }
    tsIn.addEventListener('input', render1);

    // 3. date -> timestamp
    const s2 = sect(T.h2), dIn = el('input', { type: 'datetime-local', className: 'input', step: 1 }), dOut = el('div');
    dIn.value = toLocalInput(wall(Date.now(), browserTz));
    s2.append(field(T.date, dIn), dOut);
    function render2() { const w = parseLocal(dIn.value); if (!w) { msg(dOut, T.dateBad); return; } const ms = wallToMs(w, zone()); rows(dOut, [[T.secOut, String(Math.floor(ms / 1000))], [T.msOut, String(ms)], [T.iso, iso(ms, zone())], [T.iso + ' ' + T.utc, iso(ms, 'UTC')]]); }
    dIn.addEventListener('input', render2);

    // 4. difference
    const s3 = sect(T.h3), aIn = el('input', { type: 'datetime-local', className: 'input', step: 1, value: dIn.value }), bIn = el('input', { type: 'datetime-local', className: 'input', step: 1 }), dfOut = el('div');
    bIn.value = toLocalInput(wall(Date.now() + 90 * DAY, browserTz));
    s3.append(field(T.from, aIn), field(T.to, bIn), dfOut);
    function render3() {
        const a = parseLocal(aIn.value), b = parseLocal(bIn.value);
        if (!a || !b) { msg(dfOut, T.dateBad); return; }
        const r = diff(a, b, zone()), parts = [[r.years, T.years], [r.months, T.months], [r.days, T.days], [r.hours, T.hours], [r.minutes, T.minutes], [r.seconds, T.seconds]].filter((x) => x[0]).map((x) => x[0] + ' ' + (x[0] === 1 ? ONE[x[1]] || x[1] : x[1]));
        const nf = (v) => v.toLocaleString(loc, { maximumFractionDigits: 4 });
        rows(dfOut, [[T.total, parts.join(', ') || '0 ' + T.seconds], [T.totalDays, nf(r.totalDays)], [T.totalHours, nf(r.totalHours)], [T.totalSecs, nf(r.totalSeconds)]]);
        if (r.negative) dfOut.appendChild(el('p', { className: 'hint', textContent: T.neg }));
    }
    aIn.addEventListener('input', render3); bIn.addEventListener('input', render3);

    // 5. add / subtract
    const s4 = sect(T.h4), baseIn = el('input', { type: 'datetime-local', className: 'input', step: 1, value: dIn.value }), amt = {}, sgn = el('select', { className: 'input' }, [el('option', { value: '1', textContent: T.add }), el('option', { value: '-1', textContent: T.sub })]), adOut = el('div');
    const amtRow = el('div', { className: 'tp-amt' });
    [['years', T.years], ['months', T.months], ['days', T.days], ['hours', T.hours], ['minutes', T.minutes], ['seconds', T.seconds]].forEach(([k, l]) => { amt[k] = el('input', { type: 'number', className: 'input', value: k === 'days' ? 30 : 0, step: 1 }); amt[k].addEventListener('input', render4); amtRow.appendChild(field(l, amt[k])); });
    s4.append(field(T.base, baseIn), field('+/−', sgn), amtRow, el('p', { className: 'hint', textContent: T.addHint }), adOut);
    function render4() {
        const w = parseLocal(baseIn.value); if (!w) { msg(adOut, T.dateBad); return; }
        const tz = zone(), v = {}; for (const k in amt) v[k] = amt[k].value;
        let ms, f;
        try { ms = add(wallToMs(w, tz), tz, v, +sgn.value); f = facts(ms, tz); } catch (e) { msg(adOut, T.dateBad); return; }   // too far for a date
        rows(adOut, [[T.result, iso(ms, tz)], [T.human, human(ms, tz)], [T.wd, T.weekdays[f.weekday]], [T.secOut, String(Math.floor(ms / 1000))]]);
    }
    baseIn.addEventListener('input', render4); sgn.addEventListener('input', render4);

    // 6. world clock
    const s5 = sect(T.h5), wcList = el('div', { className: 'tp-wc' }), wcIn = el('input', { type: 'text', className: 'input', autocomplete: 'off', spellcheck: false }), wcAdd = el('button', { type: 'button', className: 'btn', textContent: T.addZone });
    wcIn.setAttribute('list', 'tp-zones');
    let wc = ['UTC', 'Europe/Rome', 'America/New_York', 'Asia/Tokyo'];
    try { const s = JSON.parse(localStorage.getItem('vb-tempo-zones') || 'null'); if (Array.isArray(s)) wc = s.filter((z) => typeof z === 'string' && validZone(z)).slice(0, 24); } catch (e) { /* default list */ }
    const saveWc = () => { try { localStorage.setItem('vb-tempo-zones', JSON.stringify(wc)); } catch (e) { /* not saved */ } };
    function drawWc() {
        wcList.textContent = '';
        wc.forEach((z) => {
            const x = el('button', { type: 'button', className: 'btn ghost small tp-copy', textContent: T.remove }); x.setAttribute('aria-label', T.remove + ' ' + z);
            x.addEventListener('click', () => { wc = wc.filter((q) => q !== z); saveWc(); drawWc(); });
            wcList.appendChild(el('div', { className: 'tp-row' }, [el('span', { className: 'tp-k', textContent: z }), el('code', { className: 'tp-v' }), x]));
        });
        tickWc();
    }
    /** Every second only the times change: the buttons stay, and so does the keyboard focus. */
    function tickWc() {
        const n = Date.now();
        wcList.querySelectorAll('.tp-v').forEach((c, i) => {
            const w = wall(n, wc[i]), off = Math.round(offsetMs(n, wc[i]) / 60000);
            c.textContent = p2(w.h) + ':' + p2(w.mi) + ':' + p2(w.s) + '  ' + p2(w.d) + '/' + p2(w.mo) + '  UTC' + offsetLabel(off, true);
        });
    }
    wcAdd.addEventListener('click', () => { const z = wcIn.value.trim(); if (!validZone(z)) { tzMsg.textContent = T.tzBad; return; } tzMsg.textContent = ''; if (!wc.includes(z)) { wc.push(z); saveWc(); } wcIn.value = ''; drawWc(); });
    s5.append(wcList, field(T.zoneIn, wcIn), wcAdd);
    drawWc(); setInterval(tickWc, 1000);

    // 7. countdown
    const s6 = sect(T.h6), cdIn = el('input', { type: 'datetime-local', className: 'input', step: 1 }), cdOut = el('p', { className: 'tp-count' });
    cdIn.value = toLocalInput(wall(Date.now() + 30 * DAY, browserTz));
    s6.append(field(T.target, cdIn), cdOut);
    function render6() {
        const w = parseLocal(cdIn.value); if (!w) { cdOut.textContent = T.dateBad; return; }
        const c = countdown(wallToMs(w, zone()), Date.now());
        cdOut.textContent = (c.past ? T.passed : T.left) + ': ' + c.days + ' ' + T.days + ' ' + p2(c.hours) + ':' + p2(c.minutes) + ':' + p2(c.seconds);
    }
    cdIn.addEventListener('input', render6); setInterval(render6, 1000);

    function all() { tzMsg.textContent = validZone(tzIn.value.trim()) || !tzIn.value.trim() ? '' : T.tzBad; render1(); render2(); render3(); render4(); render6(); }
    tzIn.addEventListener('input', all);
    all();
})();
