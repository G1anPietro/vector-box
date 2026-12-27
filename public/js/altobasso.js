// js/altobasso.js — Higher or Lower: two things of the same kind, the number of one is shown, you say if the other has more or less.
// The numbers are in js/altobasso-dati.js. The rules (no DOM) are at the top and can be tested from Node. The challenge of the day uses js/giorno.js.
(function (root) {
    'use strict';
    const SWITCH = 3;   // "A bit of everything" changes kind after so many answers
    // gap: two things closer than this never meet (a ratio, or years); wider for the animals, whose numbers are averages
    const CATS = {
        people: { gap: 1.05 }, area: { gap: 1.05, unit: 'km²' }, cities: { gap: 1.05 }, peaks: { gap: 1.05, unit: 'm' }, rivers: { gap: 1.08, unit: 'km' },
        towers: { gap: 1.05, unit: 'm' }, weight: { gap: 1.4 }, speed: { gap: 1.15, unit: 'km/h' }, films: { gap: 2, year: true }, games: { gap: 2, year: true },
    };
    /** How far two numbers are: years apart, or how many times one is the other. Only divisions, so every browser gets the same order. */
    const far = (cat, a, b) => (CATS[cat].year ? Math.abs(a - b) : Math.max(a, b) / Math.min(a, b));
    const right = (a, b, more) => a === b || more === b > a;

    /** The next thing after `cur`: more or less at random, far from it at the beginning and closer and closer (`step` = answers so far). */
    function pick(items, cat, cur, used, step, rand) {
        const v = items[cur][1], fits = () => items.map((_, i) => i).filter((i) => i !== cur && !used.has(i) && far(cat, items[i][1], v) >= CATS[cat].gap);
        let ok = fits();
        if (ok.length < 4) { used.clear(); used.add(cur); ok = fits(); }   // all seen: from the beginning
        const more = ok.filter((i) => items[i][1] > v), less = ok.filter((i) => items[i][1] < v);
        let side = rand() < 0.5 ? more : less;
        if (side.length < 3) side = more.length > less.length ? more : less;
        side.sort((a, b) => far(cat, items[b][1], v) - far(cat, items[a][1], v) || a - b);
        const from = Math.min(0.85, step * 0.035), to = Math.min(1, from + 0.4);
        return side[Math.floor((from + rand() * (to - from)) * side.length)];
    }

    /** A game: { n, cat, a, b } with a and b rows of the data; next() after a right answer. The same `rand` gives the same game. */
    function game(data, cats, rand) {
        const used = {}, g = { n: 0, cat: null, a: null, b: null };
        let ia, ib, last = [];
        function open() {   // a new kind, not one of the last ones
            const free = cats.filter((c) => !last.includes(c));
            g.cat = free[Math.floor(rand() * free.length)];
            last = [g.cat, ...last].slice(0, Math.floor(cats.length / 2));
            const items = data[g.cat], u = used[g.cat] = used[g.cat] || new Set();
            const fresh = items.map((_, i) => i).slice(Math.floor(items.length * 0.2), Math.ceil(items.length * 0.8)).filter((i) => !u.has(i));   // not from an end of the list
            ia = fresh.length ? fresh[Math.floor(rand() * fresh.length)] : Math.floor(items.length / 2);
            u.add(ia); second();
        }
        function second() { ib = pick(data[g.cat], g.cat, ia, used[g.cat], g.n, rand); used[g.cat].add(ib); g.a = data[g.cat][ia]; g.b = data[g.cat][ib]; }
        g.next = () => { g.n++; if (cats.length > 1 && g.n % SWITCH === 0) open(); else { ia = ib; second(); } };
        open();
        return g;
    }
    /** The challenge of a day: the same for everybody, so without the Italian towns, which only Italians know. */
    const DAY_CATS = Object.keys(CATS).filter((c) => c !== 'cities');
    const daily = (data, day, makeRng) => game(data, DAY_CATS, makeRng(day * 7919 + 13));

    /** Where a number comes from (third field of the data). */
    const source = (s) => (/^Q\d+$/.test(s) ? 'https://www.wikidata.org/wiki/' + s : s.startsWith('wb:') ? 'https://data.worldbank.org/indicator/SP.POP.TOTL?locations=' + s.slice(3)
        : 'https://en.wikipedia.org/wiki/' + encodeURIComponent(s.replace(/ /g, '_')));
    /** The saved record, whatever is in the storage: { mode, best: { mode: n }, day: { day, n, over } }. */
    function record(raw) {
        let r = null;
        try { r = JSON.parse(raw); } catch (e) { /* damaged: from zero */ }
        r = r && typeof r === 'object' ? r : {};
        const int = (v) => (Number.isInteger(v) && v >= 0 ? v : 0), known = (m) => m === 'mix' || Object.hasOwn(CATS, m), d = r.day;
        return {
            mode: known(r.mode) ? r.mode : 'mix',
            best: Object.fromEntries(Object.entries(r.best || {}).filter(([m, v]) => (known(m) || m === 'day') && int(v))),
            day: d && Number.isInteger(d.day) ? { day: d.day, n: Math.min(999, int(d.n)), over: d.over === true } : null,
        };
    }

    const api = { CATS, SWITCH, DAY_CATS, far, right, pick, game, daily, source, record };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.AltoBasso = api;
    VBI18N.add('it', {
        title: 'Più alto o più basso — Talvera · vector-box', desc: 'Ha più abitanti la Polonia o il Canada? Pesa di più un lupo o uno struzzo? Vai avanti finché indovini. Gioco gratis, senza account, con una sfida uguale per tutti ogni giorno.',
        back: '← Giochi', h1: 'Più alto o più basso', new: 'Nuova', kind: 'Categoria', day: 'Sfida del giorno', streak: 'Di fila', best: 'Record',
        c_mix: 'Un po\' di tutto', c_people: 'Abitanti dei paesi', c_area: 'Superficie dei paesi', c_cities: 'Abitanti delle città italiane', c_peaks: 'Altezza delle montagne', c_rivers: 'Lunghezza dei fiumi',
        c_towers: 'Altezza di torri e monumenti', c_weight: 'Peso degli animali', c_speed: 'Velocità degli animali', c_films: 'Anno di uscita dei film', c_games: 'Anno di uscita dei videogiochi',
        n_towers: 'con base e antenna', n_weight: 'da adulti, in media', n_speed: 'di punta',
        more: 'Di più', less: 'Di meno', later: 'Dopo', earlier: 'Prima', hidden: 'numero nascosto',
        help: 'Da tastiera: freccia su per «di più», freccia giù per «di meno».',
        ok: 'Giusto.', no: 'Sbagliato.', now: 'Adesso:', end: '{n} di fila', end_day: 'Sfida del giorno: {n} di fila', tomorrow: 'La prossima è domani.', best_new: 'È il tuo record.', best_old: 'Il tuo record è {b}.', src: 'Da dove vengono i numeri:', opens: 'si apre in una nuova scheda',
        e0: 'Capita. Una volta.', e1: 'Ti stavi scaldando.', e2: 'Niente male.', e3: 'Ne sai parecchio.', e4: 'Tu gli atlanti te li leggi a letto.',
    });
    VBI18N.add('en', {
        c_mix: 'A bit of everything', c_people: 'People in each country', c_area: 'Size of countries', c_cities: 'People in Italian cities', c_peaks: 'Height of mountains', c_rivers: 'Length of rivers',
        c_towers: 'Height of towers and landmarks', c_weight: 'Weight of animals', c_speed: 'Speed of animals', c_films: 'Release year of films', c_games: 'Release year of video games',
        n_towers: 'with base and antenna', n_weight: 'adults, on average', n_speed: 'top speed', h1: 'Higher or Lower',
        more: 'More', less: 'Less', later: 'Later', earlier: 'Earlier', hidden: 'hidden number',
        ok: 'Correct.', no: 'Wrong.', now: 'Now:', end: '{n} in a row', end_day: 'Challenge of the day: {n} in a row', tomorrow: 'The next one is tomorrow.', best_new: 'That is your record.', best_old: 'Your record is {b}.', src: 'Where the numbers come from:', opens: 'opens in a new tab',
        e0: 'It happens. Once.', e1: 'You were just warming up.', e2: 'Not bad.', e3: 'You know your stuff.', e4: 'You read atlases in bed.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), KEY = 'vb_altobasso', G = root.Giorno, DATA = root.AltoBassoDati, box = $('ab');
        const calm = matchMedia('(prefers-reduced-motion: reduce)');
        const rec = record((() => { try { return localStorage.getItem(KEY); } catch (e) { return null; } })());
        let mode, g, day, busy, over, isBest, timers = [], shown;   // busy: the number is turning; shown: null = hidden, or 'ok' / 'no'
        const save = () => G.store(KEY, rec);
        const name = (row) => (Array.isArray(row[0]) ? row[0][['it', 'en', 'es', 'fr', 'de'].indexOf(VBLang.ui)] || row[0][1] : row[0]);
        const later = (f, ms) => timers.push(setTimeout(f, ms));

        function number(cat, v) {
            if (CATS[cat].year) return String(Math.round(v));
            if (cat === 'people' && v >= 1e6) return new Intl.NumberFormat(VBLang.ui, { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 3 }).format(v);
            const small = cat === 'weight' && v < 1;
            return new Intl.NumberFormat(VBLang.ui, { maximumFractionDigits: v < 1 && !small ? 2 : 1 }).format(small ? v * 1000 : v);
        }
        const unit = (cat, v) => (cat === 'weight' ? (v < 1 ? 'g' : 'kg') : CATS[cat].unit || '');
        /** The name and the number of a card; without `open` the number stays hidden, and so does what would give it away. */
        function card(id, row, open) {
            const h = $('ab-' + id), v = $('ab-' + id + '-v');
            h.textContent = name(row); h.lang = VBLang.ui;
            v.textContent = open ? number(g.cat, row[1]) : '?';
            if (open) v.removeAttribute('aria-label'); else v.setAttribute('aria-label', T('hidden'));
            $('ab-' + id + '-u').textContent = open || g.cat !== 'weight' ? unit(g.cat, row[1]) : '';
            $('ab-' + id + '-y').textContent = open && row[2] ? '(' + row[2] + ')' : '';
        }
        function paint() {
            const year = CATS[g.cat].year, note = { towers: 1, weight: 1, speed: 1 }[g.cat];
            box.dataset.cat = g.cat;
            $('ab-use').setAttribute('href', '#ab-i-' + g.cat);
            $('ab-cat').textContent = T('c_' + g.cat); $('ab-note').textContent = note ? T('n_' + g.cat) : '';
            card('a', g.a, true); card('b', g.b, shown !== null);
            $('ab-second').dataset.result = shown || '';
            $('ab-more').lastElementChild.textContent = T(year ? 'later' : 'more'); $('ab-less').lastElementChild.textContent = T(year ? 'earlier' : 'less');
            for (const id of ['ab-more', 'ab-less']) $(id).setAttribute('aria-disabled', String(busy));
            $('ab-go').hidden = over;
            $('ab-streak').textContent = String(shown === 'ok' ? g.n + 1 : g.n);
            $('ab-best').textContent = String(rec.best[mode] || 0);
            $('ab-kind').value = mode === 'day' ? rec.mode : mode;
            $('ab-day').setAttribute('aria-pressed', String(mode === 'day'));
            $('ab-new').hidden = mode === 'day';
            $('ab-end').hidden = !over;
            if (over) end(); else $('ab-src').replaceChildren();
        }
        function end() {
            const n = g.n, p = $('ab-src'), link = (row) => {
                const a = document.createElement('a'); a.href = source(row[3]); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = T('opens'); a.translate = false; a.textContent = name(row); return a;
            };
            $('ab-result').textContent = T(mode === 'day' ? 'end_day' : 'end', { n });
            $('ab-said').textContent = T(n < 1 ? 'e0' : n < 5 ? 'e1' : n < 12 ? 'e2' : n < 25 ? 'e3' : 'e4');
            $('ab-rec').textContent = mode === 'day' ? T('tomorrow') : n && isBest ? T('best_new') : rec.best[mode] ? T('best_old', { b: rec.best[mode] }) : '';
            const t = document.createElement('span'); t.textContent = T('src');
            p.replaceChildren(t, ' ', link(g.a), ' ', link(g.b));
        }
        function finish(focus) {
            busy = false; over = true; paint();
            VBFx.end(mode === 'day' ? null : $('ab-new'), false, $('ab-end'));
            if (mode === 'day') { const n = g.n; G.share(() => G.shareText(T('h1'), day, n + ' ' + '\u{1F7E9}'.repeat(Math.min(n, 12)) + '\u{1F7E5}', 'altobasso')); }
            if (focus) document.querySelector('#ar-end button').focus({ preventScroll: true });
        }
        function start(m) {
            timers.forEach(clearTimeout); timers = [];
            mode = m; busy = false; over = false; isBest = false; shown = null;
            VBFx.endClear(); $('ab-live').textContent = '';
            if (mode === 'day') {
                day = G.today();
                if (!rec.day || rec.day.day !== day) rec.day = { day, n: 0, over: false };
                g = daily(DATA, day, ParolaLogic.makeRng);
                while (g.n < rec.day.n) g.next();
                if (rec.day.over) { shown = 'no'; finish(false); return; }
            } else {
                rec.mode = mode; save();
                g = game(DATA, mode !== 'mix' ? [mode] : VBLang.lang === 'it' ? Object.keys(CATS) : DAY_CATS, Math.random);
            }
            paint();
        }
        /** What a screen reader hears; a text in [ ] is a name or a number and is not translated. */
        function live(...parts) {
            $('ab-live').replaceChildren(...parts.flatMap((p) => { const e = document.createElement('span'); e.translate = !Array.isArray(p); e.textContent = String(p); return [e, ' ']; }));
        }
        /** The number runs up to its value; the end is on a timer, so it comes also when the page is not being drawn. */
        function turn(done) {
            const v = $('ab-b-v'), to = g.b[1], cat = g.cat, from = CATS[cat].year ? g.a[1] : 0, ms = calm.matches ? 0 : 650, t0 = performance.now(), me = g;
            let live = true;
            const step = (now) => { if (!live || g !== me) return; const k = Math.min(1, Math.max(0, (now - t0) / ms)); v.textContent = number(cat, from + (to - from) * (1 - (1 - k) ** 3)); requestAnimationFrame(step); };
            if (ms) requestAnimationFrame(step);
            later(() => { live = false; done(); }, ms);
        }
        function say(more) {
            if (busy || over) return;
            const ok = right(g.a[1], g.b[1], more), n = g.n + (ok ? 1 : 0);
            busy = true;
            if (mode === 'day') { rec.day.n = n; rec.day.over = !ok; }   // at once: a reload does not give a second try
            if (n > (rec.best[mode] || 0)) { rec.best[mode] = n; isBest = true; }
            save();
            $('ab-b-v').removeAttribute('aria-label');
            turn(() => {
                shown = ok ? 'ok' : 'no'; paint(); VBFx.play(ok ? 'good' : 'bad');
                const what = [T(ok ? 'ok' : 'no'), [name(g.b) + ': ' + number(g.cat, g.b[1]) + ' ' + unit(g.cat, g.b[1])]];
                live(...what);
                later(() => {
                    if (!ok) { finish(true); return; }
                    const cat = g.cat, was = $('ab-second').getBoundingClientRect(), first = $('ab-first');
                    g.next(); shown = null; busy = false; paint();
                    live(...what, T('now'), ...(g.cat === cat ? [] : [T('c_' + g.cat), [name(g.a) + ',']]), [name(g.b)]);
                    if (calm.matches || !first.animate) return;
                    const now = first.getBoundingClientRect();
                    if (g.cat === cat) first.animate([{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
                    else first.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
                    $('ab-second').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
                }, 1100);
            });
        }
        for (const m of ['mix', ...Object.keys(CATS)]) { const o = document.createElement('option'); o.value = m; o.dataset.i18n = 'c_' + m; o.textContent = T('c_' + m); $('ab-kind').append(o); }
        $('ab-kind').addEventListener('change', (e) => start(e.target.value));
        $('ab-day').addEventListener('click', () => start(mode === 'day' ? rec.mode : 'day'));
        $('ab-new').addEventListener('click', () => start(mode));
        $('ab-more').addEventListener('click', () => say(true));
        $('ab-less').addEventListener('click', () => say(false));
        document.addEventListener('keydown', (e) => {
            if (over || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.target.closest('select, input')) return;
            e.preventDefault(); if (!e.repeat) say(e.key === 'ArrowUp');
        });
        G.onNewDay(() => (mode === 'day' ? day : G.today()), () => start('day'));
        addEventListener('vb-lang', paint);
        start(rec.mode);
    });
})(typeof window !== 'undefined' ? window : globalThis);
