// js/strumenti/cron.js — cron explainer: reads a cron expression in plain words (IT/EN), a field table and the next runs. Pure logic in `api`, UI drawn with textContent only.
(function () {
    'use strict';
    const SPEC = [['sec', 0, 59], ['min', 0, 59], ['hour', 0, 23], ['dom', 1, 31], ['mon', 1, 12], ['dow', 0, 7]];
    const MACROS = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
    const MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
    const DOW = 'SUN MON TUE WED THU FRI SAT'.split(' ');
    const pad = (n) => String(n).padStart(2, '0');
    const uniq = (a) => [...new Set(a)].sort((x, y) => x - y);

    const L = {
        it: {
            label: { sec: 'secondo', min: 'minuto', hour: 'ora', dom: 'giorno del mese', mon: 'mese', dow: 'giorno della settimana' },
            mon: 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' '),
            dow: 'domenica lunedì martedì mercoledì giovedì venerdì sabato'.split(' '),
            and: ' e ', every: 'ogni', fromTo: (a, b) => 'da ' + a + ' a ' + b,
            bad: (f, t) => 'Campo «' + L.it.label[f] + '»: «' + t + '» non è valido.',
            range: (f, t, a, b) => 'Campo «' + L.it.label[f] + '»: «' + t + '» è fuori intervallo (' + a + '-' + b + ').',
            back: (f, t) => 'Campo «' + L.it.label[f] + '»: «' + t + '» è un intervallo al contrario.',
            step: (f, t) => 'Campo «' + L.it.label[f] + '»: il passo in «' + t + '» deve essere un numero maggiore di 0.',
            quartz: (f, t) => 'Campo «' + L.it.label[f] + '»: «' + t + '» usa caratteri solo-Quartz (?, L, W, #), che non sono supportati.',
            count: (n) => 'Servono 5 campi (minuto ora giorno-mese mese giorno-settimana), oppure 6 con i secondi davanti: trovati ' + n + '.',
            empty: 'Scrivi un\'espressione cron, per esempio */5 * * * *.',
            reboot: 'Una volta, all\'avvio del sistema', everyMin: 'Ogni minuto', everySec: 'Ogni secondo',
            everyN: (n, u) => 'Ogni ' + n + ' ' + u, units: { sec: ['secondo', 'secondi'], min: ['minuto', 'minuti'], hour: ['ora', 'ore'] },
            everyHour: 'Ogni ora', atMinute: (m) => 'al minuto ' + m, atSecond: (s) => 'al secondo ' + s,
            at: (ts) => 'alle ' + ts.join(', ').replace(/, ([^,]*)$/, ' e $1'), everyDayAt: (t) => 'Ogni giorno ' + t,
            minutes: (v) => 'ai minuti ' + v, hoursOf: 'di ogni ora', hours: (v) => 'alle ore ' + v,
            minRange: (a, b) => 'dal minuto ' + a + ' al ' + b, hourRange: (a, b) => 'dalle ore ' + a + ' alle ' + b,
            hourSpan: (a, b) => 'dalle ' + a + ' alle ' + b,
            dowRange: (a, b) => 'dal' + (a % 7 ? '' : 'la') + ' ' + L.it.dow[a % 7] + ' al' + (b % 7 ? '' : 'la') + ' ' + L.it.dow[b % 7],
            dowList: (a) => 'ogni ' + a, monRange: (a, b) => 'da ' + L.it.mon[a - 1] + ' a ' + L.it.mon[b - 1], monList: (a) => 'in ' + a,
            or: ', oppure ', both: ', ',
            domSingle: (d, fixed) => (fixed ? 'del ' : 'il ') + (d === 1 ? 'primo giorno' : 'giorno ' + d) + ' di ogni mese',
            domDate: (d, m, fixed) => (fixed ? 'del ' : 'il ') + (d === 1 ? '1°' : d) + ' ' + L.it.mon[m - 1],
            domList: (v, fixed) => (fixed ? 'dei' : 'i') + ' giorni ' + v + ' di ogni mese', domRange: (a, b) => 'dal giorno ' + a + ' al ' + b + ' di ogni mese',
            domStep: (n) => 'ogni ' + n + ' giorni del mese', ofEveryMonth: ' di ogni mese',
            note: 'Giorno del mese e giorno della settimana sono entrambi indicati: in cron basta che UNO dei due coincida (non servono entrambi).',
            noteSec: 'Sei campi: stile Quartz/Spring, il primo è il secondo. Il cron di Linux standard ne usa solo 5.',
            meanTo: (a, b) => 'da ' + a + ' a ' + b, meanStep: (n) => 'ogni ' + n,
            ui: { title: 'Espressione cron', ex: 'Esempi', sentence: 'In parole', fields: 'Campi', field: 'Campo', value: 'Valore', means: 'Significa', next: 'Prossime 5 esecuzioni', utc: 'Mostra in UTC', local: 'Ora locale del browser', none: 'Nessuna esecuzione futura trovata.', hint: 'Incolla un\'espressione cron: 5 campi, oppure 6 con i secondi. Macro: @daily, @hourly… I caratteri Quartz (?, L, W, #) non sono supportati.', locale: 'it-IT' }
        },
        en: {
            label: { sec: 'second', min: 'minute', hour: 'hour', dom: 'day of month', mon: 'month', dow: 'day of week' },
            mon: 'January February March April May June July August September October November December'.split(' '),
            dow: 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' '),
            and: ' and ', every: 'every', fromTo: (a, b) => 'from ' + a + ' to ' + b,
            bad: (f, t) => 'Field "' + L.en.label[f] + '": "' + t + '" is not valid.',
            range: (f, t, a, b) => 'Field "' + L.en.label[f] + '": "' + t + '" is out of range (' + a + '-' + b + ').',
            back: (f, t) => 'Field "' + L.en.label[f] + '": "' + t + '" is a backwards range.',
            step: (f, t) => 'Field "' + L.en.label[f] + '": the step in "' + t + '" must be a number greater than 0.',
            quartz: (f, t) => 'Field "' + L.en.label[f] + '": "' + t + '" uses Quartz-only characters (?, L, W, #), which are not supported.',
            count: (n) => 'Expected 5 fields (minute hour day-of-month month day-of-week), or 6 with a leading seconds field: found ' + n + '.',
            empty: 'Type a cron expression, for example */5 * * * *.',
            reboot: 'Once, when the system starts', everyMin: 'Every minute', everySec: 'Every second',
            everyN: (n, u) => 'Every ' + n + ' ' + u, units: { sec: ['second', 'seconds'], min: ['minute', 'minutes'], hour: ['hour', 'hours'] },
            everyHour: 'Every hour', atMinute: (m) => 'at minute ' + m, atSecond: (s) => 'at second ' + s,
            at: (ts) => 'at ' + ts.join(', ').replace(/, ([^,]*)$/, ' and $1'), everyDayAt: (t) => 'Every day ' + t,
            minutes: (v) => 'at minutes ' + v, hoursOf: 'of every hour', hours: (v) => 'at hours ' + v,
            minRange: (a, b) => 'from minute ' + a + ' to ' + b, hourRange: (a, b) => 'from hour ' + a + ' to ' + b,
            hourSpan: (a, b) => 'from ' + a + ' to ' + b,
            dowRange: (a, b) => L.en.dow[a % 7] + ' through ' + L.en.dow[b % 7],
            dowList: (a) => 'every ' + a, monRange: (a, b) => 'from ' + L.en.mon[a - 1] + ' through ' + L.en.mon[b - 1], monList: (a) => 'in ' + a,
            or: ', or ', both: ', ',
            domSingle: (d) => 'on ' + (d === 1 ? 'the first day' : 'day ' + d) + ' of every month',
            domDate: (d, m) => 'on ' + L.en.mon[m - 1] + ' ' + ord(d),
            domList: (v) => 'on days ' + v + ' of every month', domRange: (a, b) => 'from day ' + a + ' to ' + b + ' of every month',
            domStep: (n) => 'every ' + n + ' days of the month', ofEveryMonth: ' of every month',
            note: 'Both day of month and day of week are set: in cron it is enough that ONE of the two matches (not both).',
            noteSec: 'Six fields: Quartz/Spring style, the first one is the second. Standard Linux cron has only 5.',
            meanTo: (a, b) => 'from ' + a + ' to ' + b, meanStep: (n) => 'every ' + n,
            ui: { title: 'Cron expression', ex: 'Examples', sentence: 'In words', fields: 'Fields', field: 'Field', value: 'Value', means: 'Means', next: 'Next 5 runs', utc: 'Show in UTC', local: 'Browser local time', none: 'No future run found.', hint: 'Paste a cron expression: 5 fields, or 6 with seconds. Macros: @daily, @hourly… Quartz characters (?, L, W, #) are not supported.', locale: 'en-GB' }
        }
    };
    function ord(n) { return n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const lg = (lang) => (lang === 'it' ? L.it : L.en);
    const join = (l, a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + l.and + a[a.length - 1];

    // ---- parsing ----
    function parseField(tok, spec, l) {
        const [key, min, max] = spec;
        const hi0 = key === 'dow' ? 6 : max, items = [];
        const num = (s) => /^\d+$/.test(s) ? Number(s) : key === 'mon' ? MON.indexOf(s.toUpperCase()) + 1 || NaN : key === 'dow' ? (DOW.indexOf(s.toUpperCase()) < 0 ? NaN : DOW.indexOf(s.toUpperCase())) : NaN;
        for (const part of tok.split(',')) {
            if (/[?#]|^(\d*L|\d+W|LW|L-\d+)$/i.test(part)) return { error: l.quartz(key, part) };
            const pieces = part.split('/');
            if (pieces.length > 2 || !pieces[0]) return { error: l.bad(key, part) };
            let step = 1;
            if (pieces.length === 2) { if (!/^\d+$/.test(pieces[1]) || Number(pieces[1]) < 1) return { error: l.step(key, part) }; step = Number(pieces[1]); }
            const b = pieces[0];
            let lo, hi, star = false, ranged = false;
            if (b === '*') { lo = min; hi = hi0; star = true; }
            else if (b.includes('-')) {
                const ab = b.split('-');
                if (ab.length !== 2) return { error: l.bad(key, part) };
                lo = num(ab[0]); hi = num(ab[1]); ranged = true;
            } else { lo = num(b); hi = pieces.length === 2 ? hi0 : lo; ranged = pieces.length === 2; }
            if (Number.isNaN(lo) || Number.isNaN(hi)) return { error: l.bad(key, part) };
            if (lo < min || lo > max || hi < min || hi > max) return { error: l.range(key, part, min, max) };
            if (lo > hi) return { error: l.back(key, part) };
            const kind = step > 1 ? 'step' : star ? 'star' : lo === hi && !ranged ? 'single' : lo === hi ? 'single' : 'range';
            items.push({ lo, hi, step, star, kind, pure: kind === 'step' && lo === min && hi === hi0 });
        }
        const vals = [];
        for (const it of items) for (let v = it.lo; v <= it.hi; v += it.step) vals.push(key === 'dow' ? v % 7 : v);
        return { key, raw: tok, items, values: uniq(vals), any: items.length === 1 && items[0].kind === 'star', restricted: !tok.startsWith('*') };
    }

    function parse(expr, lang) {
        const l = lg(lang || 'en');
        let s = String(expr == null ? '' : expr).trim().replace(/\s+/g, ' ');
        if (!s) return { ok: false, error: l.empty };
        if (s.toLowerCase() === '@reboot') return { ok: true, reboot: true, fields: [], f: {} };
        if (s[0] === '@') { if (!MACROS[s.toLowerCase()]) return { ok: false, error: l.bad('min', s) }; s = MACROS[s.toLowerCase()]; }
        const toks = s.split(' ');
        if (toks.length !== 5 && toks.length !== 6) return { ok: false, error: l.count(toks.length) };
        const specs = toks.length === 6 ? SPEC : SPEC.slice(1), fields = [], f = {};
        for (let i = 0; i < toks.length; i++) {
            const r = parseField(toks[i], specs[i], l);
            if (r.error) return { ok: false, error: r.error };
            fields.push(r); f[r.key] = r;
        }
        return { ok: true, hasSec: toks.length === 6, fields, f };
    }

    // ---- explaining ----
    const nameOf = (l, key, v) => key === 'mon' ? l.mon[v - 1] : key === 'dow' ? l.dow[v % 7] : String(v);
    function mean(l, fld) {
        if (fld.any) return l.every;
        return fld.items.map((i) => {
            const rng = l.meanTo(nameOf(l, fld.key, i.lo), nameOf(l, fld.key, i.hi));
            if (i.kind === 'step') return i.pure ? l.meanStep(i.step) : l.meanStep(i.step) + ', ' + rng;
            return i.kind === 'range' ? rng : nameOf(l, fld.key, i.lo);
        }).join(', ');
    }
    const unit = (l, k, n) => l.units[k][n === 1 ? 0 : 1];
    // "every N" is true only when N divides the hour (or the day): */45 runs at minutes 0 and 45, not every 45 minutes
    const SPAN = { sec: 60, min: 60, hour: 24 };
    const pureStep = (f) => f.items.length === 1 && f.items[0].pure && !((SPAN[f.key] || 0) % f.items[0].step) ? f.items[0].step : 0;
    const allSingle = (f) => f.items.every((i) => i.kind === 'single');

    function timePart(l, p) {
        const { sec, min, hour } = p.f;
        const tail = [];
        let r = null;
        if (sec && !(sec.items.length === 1 && sec.items[0].kind === 'single' && sec.values[0] === 0)) {
            if (min.any && hour.any) {
                if (sec.any) return { text: l.everySec, fixed: false };
                if (pureStep(sec)) return { text: l.everyN(pureStep(sec), unit(l, 'sec', pureStep(sec))), fixed: false };
            }
            const sv = sec.items.length === 1 && sec.items[0].kind === 'single' ? sec.values[0] : null;
            if (sv !== null && allSingle(min) && allSingle(hour) && min.values.length * hour.values.length <= 8) r = 'sec' + sv;
            else tail.push(sec.any ? l.every + ' ' + unit(l, 'sec', 1) : pureStep(sec) ? l.everyN(pureStep(sec), unit(l, 'sec', pureStep(sec))).toLowerCase() : sv !== null ? l.atSecond(sv) : l.atSecond(join(l, sec.values)));
        }
        const ss = r ? ':' + pad(Number(r.slice(3))) : '';
        let t = null;
        const mStep = pureStep(min), hStep = pureStep(hour), mSingle = min.values.length === 1;
        if (min.any && hour.any) t = { text: l.everyMin, fixed: false };
        else if (mStep && hour.any) t = { text: l.everyN(mStep, unit(l, 'min', mStep)), fixed: false };
        else if (allSingle(min) && allSingle(hour) && min.values.length * hour.values.length <= 8) {
            const ts = []; for (const h of hour.values) for (const m of min.values) ts.push(pad(h) + ':' + pad(m) + ss);
            t = { text: l.at(ts), fixed: true };
        } else if (mSingle && hour.any) t = { text: min.values[0] === 0 ? l.everyHour : l.everyHour + ', ' + l.atMinute(min.values[0]), fixed: false };
        else if (mSingle && hStep) t = { text: l.everyN(hStep, unit(l, 'hour', hStep)) + (min.values[0] ? ', ' + l.atMinute(min.values[0]) : ''), fixed: false };
        else if (mSingle && hour.items.length === 1 && hour.items[0].kind !== 'single' && !hour.items[0].star) {
            const i = hour.items[0], mm = pad(min.values[0]);
            t = { text: (i.step > 1 ? l.everyN(i.step, unit(l, 'hour', i.step)) : l.everyHour) + ', ' + l.hourSpan(pad(i.lo) + ':' + mm, pad(i.hi) + ':' + mm), fixed: false };
        } else {
            const mc = min.any ? l.every + ' ' + unit(l, 'min', 1) : mStep ? l.everyN(mStep, unit(l, 'min', mStep)).toLowerCase()
                : min.items.length === 1 && min.items[0].kind === 'range' ? l.minRange(min.items[0].lo, min.items[0].hi) : mSingle ? l.atMinute(min.values[0]) : l.minutes(join(l, min.values));
            const hc = hour.any ? l.hoursOf : hStep ? l.everyN(hStep, unit(l, 'hour', hStep)).toLowerCase()
                : hour.items.length === 1 && hour.items[0].kind === 'range' ? l.hourRange(hour.items[0].lo, hour.items[0].hi) : l.hours(join(l, hour.values));
            t = { text: mc + (hour.any ? ' ' : ', ') + hc, fixed: false };
        }
        if (tail.length) t.text += ', ' + tail.join(', ');
        return t;
    }

    function monthClause(l, mon) {
        if (mon.items.length === 1 && mon.items[0].kind === 'range') return l.monRange(mon.items[0].lo, mon.items[0].hi);
        return l.monList(join(l, mon.values.map((v) => l.mon[v - 1])));
    }
    function dowClause(l, dow) {
        if (dow.items.length === 1 && dow.items[0].kind === 'range') return l.dowRange(dow.items[0].lo, dow.items[0].hi);
        return l.dowList(join(l, [...dow.values].sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map((v) => l.dow[v])));
    }
    function domClause(l, p, fixed) {
        const { dom, mon } = p.f, i = dom.items[0], monOne = !mon.any && mon.values.length === 1;
        let text, monDone = false;
        if (dom.items.length === 1 && i.kind === 'single' && mon.any) text = l.domSingle(i.lo, fixed);
        else if (dom.items.length === 1 && i.kind === 'single' && monOne) { text = l.domDate(i.lo, mon.values[0], fixed); monDone = true; }
        else if (dom.items.length === 1 && i.kind === 'range') text = l.domRange(i.lo, i.hi);
        else if (pureStep(dom)) text = l.domStep(pureStep(dom));
        else text = l.domList(join(l, dom.values), fixed);
        if (!mon.any && !monDone) text = text.replace(l.ofEveryMonth, '') + ', ' + monthClause(l, mon);
        return { text, monDone };
    }

    function explain(expr, lang) {
        lang = lang === 'it' ? 'it' : 'en';
        const l = lg(lang), p = parse(expr, lang);
        if (!p.ok) return { ok: false, text: '', fields: [], error: p.error, notes: [] };
        if (p.reboot) return { ok: true, text: l.reboot, fields: [], error: '', notes: [] };
        const { dom, mon, dow } = p.f, notes = [], t = timePart(l, p);
        let text = t.text;
        const domShow = !dom.any, dowShow = !dow.any;
        if (!domShow && !dowShow) {
            if (mon.any) text = t.fixed ? l.everyDayAt(text) : text;
            else text = (t.fixed ? l.everyDayAt(text) : text) + ', ' + monthClause(l, mon);
        } else if (domShow && !dowShow) {
            text += (t.fixed ? ' ' : ', ') + domClause(l, p, t.fixed).text;
        } else if (!domShow && dowShow) {
            text += ', ' + dowClause(l, dow) + (mon.any ? '' : ', ' + monthClause(l, mon));
        } else {
            const d = domClause(l, p, t.fixed);
            text += (t.fixed ? ' ' : ', ') + d.text;
            text += (dom.restricted && dow.restricted ? l.or : l.both) + dowClause(l, dow);
            if (dom.restricted && dow.restricted) notes.push(l.note);
        }
        if (p.hasSec) notes.push(l.noteSec);
        const fields = p.fields.map((f) => ({ key: f.key, label: l.label[f.key], raw: f.raw, text: mean(l, f) }));
        return { ok: true, text: cap(text), fields, error: '', notes };
    }

    // ---- next runs ----
    function nextRuns(expr, fromDate, n, utc) {
        const p = parse(expr, 'en');
        if (!p.ok || p.reboot) return [];
        const { sec, min, hour, dom, mon, dow } = p.f, secs = sec ? sec.values : [0], out = [];
        const from = new Date(fromDate).getTime(), orRule = dom.restricted && dow.restricted;
        const g = utc ? { y: 'getUTCFullYear', mo: 'getUTCMonth', d: 'getUTCDate', w: 'getUTCDay' } : { y: 'getFullYear', mo: 'getMonth', d: 'getDate', w: 'getDay' };
        const start = new Date(from);
        const y0 = start[g.y](), m0 = start[g.mo](), d0 = start[g.d]();
        for (let k = 0; k < 366 * 9 && out.length < n; k++) {      // shortcut: gives up after ~9 years (covers Feb 29 even across a skipped leap year like 2100)
            const day = utc ? new Date(Date.UTC(y0, m0, d0 + k)) : new Date(y0, m0, d0 + k);
            const M = day[g.mo]() + 1, D = day[g.d](), W = day[g.w]();
            if (!mon.values.includes(M)) continue;
            const dm = dom.values.includes(D), dw = dow.values.includes(W);
            if (!(orRule ? dm || dw : dm && dw)) continue;
            const Y = day[g.y]();
            for (const h of hour.values) for (const mi of min.values) for (const s of secs) {
                const t = utc ? new Date(Date.UTC(Y, M - 1, D, h, mi, s)) : new Date(Y, M - 1, D, h, mi, s);
                if (t.getTime() <= from || (!utc && t.getHours() !== h)) continue;   // skip a time that does not exist (DST gap)
                if (out.length < n) out.push(t);
            }
        }
        return out;
    }

    const api = { parse, explain, nextRuns };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const root = document.getElementById('tool-cron');
    if (!root) return;
    const lang = document.documentElement.lang === 'it' ? 'it' : 'en', l = lg(lang), U = l.ui;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const input = el('input', 'input'); input.type = 'text'; input.value = '*/5 * * * *'; input.spellcheck = false; input.autocomplete = 'off'; input.setAttribute('aria-label', U.title);
    input.style.fontFamily = 'ui-monospace, monospace';
    const chips = el('div', 'cron-chips');
    ['*/5 * * * *', '30 3 * * *', '0 9 * * 1-5', '0 0 1 * *', '0 22 * * 1,3,5', '0 */2 * * *', '*/10 * * * * *', '@daily'].forEach((x) => {
        const b = el('button', 'btn ghost small', x); b.type = 'button'; b.style.fontFamily = 'ui-monospace, monospace';
        b.addEventListener('click', () => { input.value = x; render(); input.focus(); });
        chips.appendChild(b);
    });
    const hint = el('p', 'hint', U.hint), out = el('div'), utcBox = el('input'); utcBox.type = 'checkbox'; utcBox.id = 'cron-utc';
    const utcLab = el('label', 'cron-utc', U.utc); utcLab.htmlFor = 'cron-utc'; utcLab.prepend(utcBox);
    root.append(input, chips, hint, out);
    function render() {
        out.textContent = '';
        const r = explain(input.value, lang);
        input.setAttribute('aria-invalid', r.ok ? 'false' : 'true');
        if (!r.ok) { const e = el('p', 'cron-error', r.error); e.setAttribute('role', 'alert'); out.appendChild(e); return; }
        const box = el('p', 'cron-sentence', r.text); box.setAttribute('aria-live', 'polite'); out.appendChild(box);
        r.notes.forEach((n) => out.appendChild(el('p', 'hint', n)));
        if (r.fields.length) {
            const tb = el('table', 'cron-table'), tr = el('tr');
            [U.field, U.value, U.means].forEach((h) => tr.appendChild(el('th', '', h)));
            tb.appendChild(el('thead')).appendChild(tr);
            const body = el('tbody');
            r.fields.forEach((f) => { const row = el('tr'); row.append(el('td', '', f.label), el('td', 'cron-code', f.raw), el('td', '', f.text)); body.appendChild(row); });
            tb.appendChild(body);
            const wrap = el('div', 'cron-scroll'); wrap.appendChild(tb); out.appendChild(wrap);
        }
        out.appendChild(el('h3', 'cron-h', U.next));
        out.appendChild(utcLab);
        const runs = nextRuns(input.value, new Date(), 5, utcBox.checked);
        if (!runs.length) { out.appendChild(el('p', 'hint', U.none)); return; }
        const ul = el('ul', 'cron-runs');
        const fmt = new Intl.DateTimeFormat(U.locale, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: utcBox.checked ? 'UTC' : undefined });
        runs.forEach((d) => ul.appendChild(el('li', '', fmt.format(d))));
        out.appendChild(ul);
        out.appendChild(el('p', 'hint', utcBox.checked ? 'UTC' : U.local));
    }
    input.addEventListener('input', render);
    utcBox.addEventListener('change', render);
    render();
})();
