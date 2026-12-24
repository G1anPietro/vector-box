// js/giorno.js — shared by the puzzles of the day (parola, cruciverba, nonogramma, sudoku, scacchi): which day it is in Rome, the days in a row
// (in the browser only), Share, the time with its pause and the list of today's puzzles in <nav id="gi-nav">. Needs parola-logic.js.
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const L = node ? require('./parola-logic.js') : root.ParolaLogic;
    const KEY = 'vb_giorno', PAROLA_KEY = 'vb_parola_stats';
    const GAMES = {
        parola: { it: 'Parola', en: 'Word (Italian)' }, cruciverba: { it: 'Cruciverba', en: 'Crossword' }, nonogramma: { it: 'Nonogramma', en: 'Nonogram' },
        sudoku: { it: 'Sudoku', en: 'Sudoku' }, scacchi: { it: 'Scacchi', en: 'Chess' },
    };

    /** The date in Rome at that moment, as a local Date at midday: the puzzles change at the same moment for everybody. */
    function romeDate(now) {
        const p = {};
        for (const x of new Intl.DateTimeFormat('en', { timeZone: 'Europe/Rome', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now || new Date())) p[x.type] = +x.value;
        return new Date(p.year, p.month - 1, p.day, 12);
    }
    /** Days since 2026-01-01 in Rome (puzzle number = this + 1). */
    const today = (now) => L.dayNumber(romeDate(now));
    const timeText = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), two = (n) => String(n).padStart(2, '0'); return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60); };
    /** The text to share: name, number, result and link. The callers never put the solution in `result`. */
    const shareText = (name, day, result, page) => name + ' #' + (day + 1) + ' ' + result + '\nhttps://talvera.site/pages/' + page + '.html';
    /** The stats of a game after a puzzle of `day` was solved; a day is counted once, an older one never. */
    const addWin = (stats, day) => (stats && stats.last > day ? stats : L.addResult(stats, day, true, 1));

    const api = { romeDate, today, timeText, shareText, addWin, GAMES };
    if (node) { module.exports = api; return; }
    root.Giorno = api;

    VBI18N.add('it', { gi_nav: 'I rompicapi di oggi', gi_done: 'fatto', gi_streak: 'giorni di fila: {n}', gi_share: 'Condividi', gi_copied: 'Copiato!', gi_nocopy: 'Non riesco a copiare.' });
    VBI18N.add('en', { gi_nav: "Today's puzzles", gi_done: 'done', gi_streak: 'days in a row: {n}', gi_share: 'Share', gi_copied: 'Copied!', gi_nocopy: 'Cannot copy.' });
    const T = (k, v) => VBLang.t(k, v);

    api.load = (key) => { try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
    api.store = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private mode */ } };

    const stats = (game) => (game === 'parola' ? api.load(PAROLA_KEY) : api.load(KEY)[game]);
    api.win = (game, day) => { const all = api.load(KEY); all[game] = addWin(all[game], day); api.store(KEY, all); drawNav(); };

    /** Puts the Share button in the row under the result (VBFx.end). `text`: a function, so the language is the one of the moment. */
    api.share = (text) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ar-end-main'; b.dataset.i18n = 'gi_share'; b.textContent = T('gi_share');
        const said = document.createElement('span'); said.setAttribute('role', 'status');
        b.addEventListener('click', async () => {
            try { if (navigator.share) { await navigator.share({ text: text() }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
            try { await navigator.clipboard.writeText(text()); said.textContent = T('gi_copied'); } catch (e) { said.textContent = T('gi_nocopy'); }
        });
        const row = document.getElementById('ar-end'); row.prepend(b, said);
        row.scrollIntoView({ block: 'nearest' });   // the result is under the board: on a phone it can be off the screen
    };

    /** The time of a game: starts at the first move (go), stops by itself when the page is hidden, `reset(ms)` = the time already spent. */
    api.timer = (out, button, cover) => {
        const clock = VBFx.clock(); let base = 0, tick = null;
        const ms = () => base + clock.elapsed(), paint = () => { out.textContent = timeText(ms()); };
        const run = () => { tick = setInterval(paint, 500); }, halt = () => { clearInterval(tick); paint(); };
        const pz = VBFx.bindPause({ button, cover, can: () => clock.state === 'run', onPause: () => { clock.pause(); halt(); }, onResume: () => { clock.resume(); run(); } });
        return {
            ms, get paused() { return pz.paused; },
            go() { if (clock.state === 'idle') { clock.start(); run(); } },
            stop() { clock.stop(); halt(); },
            reset(spent) { halt(); clock.reset(); pz.reset(); base = Math.max(0, +spent || 0); paint(); },
        };
    };

    /** A page left open over midnight: `restart` when it is shown again and `day()` is no longer today. */
    api.onNewDay = (day, restart) => document.addEventListener('visibilitychange', () => { if (!document.hidden && day() !== today()) { restart(); drawNav(); } });

    function drawNav() {
        const nav = document.getElementById('gi-nav');
        if (!nav) return;
        const h = document.createElement('h2'), ul = document.createElement('ul'), now = today();
        h.id = 'gi-nav-h'; h.textContent = T('gi_nav'); nav.setAttribute('aria-labelledby', h.id);
        for (const [game, name] of Object.entries(GAMES)) {
            const s = stats(game) || {}, done = s.last === now, row = L.shownStreak(s, now);
            const li = document.createElement('li'), a = document.createElement('a'), img = document.createElement('img'), b = document.createElement('b'), small = document.createElement('small');
            a.href = game + '.html'; if (location.pathname.endsWith('/' + game + '.html')) a.setAttribute('aria-current', 'page');
            img.src = '../assets/' + game + '/icon.svg?v=1'; img.alt = ''; img.width = img.height = 36;
            b.textContent = name[VBLang.lang] || name.en;
            small.textContent = [done ? '✓ ' + T('gi_done') : '', row > 1 ? T('gi_streak', { n: row }) : ''].filter(Boolean).join(', ');
            const words = document.createElement('span'); words.append(b, small);
            a.append(img, words); li.append(a); ul.append(li);
        }
        nav.replaceChildren(h, ul);
    }
    document.addEventListener('DOMContentLoaded', drawNav);
    window.addEventListener('vb-lang', drawNav);
})(typeof window !== 'undefined' ? window : globalThis);
