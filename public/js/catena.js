// js/catena.js — Wikisprint: race through the real articles of the offline Wikipedia (kiwix, same origin /wiki/)
// from a harmless article to a historic disaster, only by clicking links. The challenges and the rival's path come from
// js/catena-sfide.js (built by tools/build-catena.py). The rules (no DOM) are at the top and can be tested from Node.
// Modes: classic (rounds against the rival), daily (one challenge, the same for everybody, one try a day), sprint (as many
// as possible in 3 minutes), zen (no clock, rival or sabotage) and "with friends" (a room of api/spia.php, game "catena":
// the server keeps the race, see api/catena_lib.php).
// The article HTML is never inserted as HTML: it is parsed with DOMParser (which runs nothing) and rebuilt element by element
// from a short list of safe tags, with no attribute copied; links become our own <a> pointing to a checked same-origin URL.
(function (root) {
    'use strict';
    const ZIM = 'wikipedia_it_all_maxi_2026-08';
    const BASE = '/wiki/content/' + ZIM + '/';
    const TIME = 120, ROUNDS = 5, SABOTAGE_MS = 7000, SPRINT = 180;
    // the same rules as tools/build-catena.py: change both together
    const SKIP_TAGS = ['table', 'sup', 'style', 'script', 'figure', 'img', 'math', 'svg'];
    const SKIP_CLASSES = ['reference', 'references', 'mw-references-wrap', 'navbox', 'noprint', 'mw-editsection', 'metadata'];
    const NAMESPACES = ['File:', 'Categoria:', 'Aiuto:', 'Wikipedia:', 'Portale:', 'Template:', 'Speciale:', 'Discussione:',
        'Progetto:', 'Utente:', 'Modulo:', 'Immagine:', 'Media:'];
    // settings: the defaults are the original game; the same option lists as api/catena_lib.php for the room
    const DEFAULTS = { time: TIME, rounds: ROUNDS, rival: true, speed: 'normal', sabotage: true, rainbow: 1, len: 0 };
    const TIMES = [60, 90, 120, 180, 300], ROUND_OPTS = [3, 5, 8, 10], SPEEDS = { slow: 0.95, normal: 0.85, fast: 0.6 };
    const LENS = [0, 2, 3, 4];   // clicks of the known path: 0 = any, 4 = four or more

    /** Article title (underscores) a link points to, or null if it is not an article of the copy. */
    function titleFromHref(href, pageUrl) {
        if (!href || href[0] === '#') return null;
        let u;
        try { u = new URL(href, pageUrl); } catch (e) { return null; }
        if (u.origin !== new URL(pageUrl).origin || !u.pathname.startsWith(BASE)) return null;
        let t;
        try { t = decodeURIComponent(u.pathname.slice(BASE.length)); } catch (e) { return null; }
        if (!t || /^(_res_|_mw_|_assets_|-\/)/.test(t) || NAMESPACES.some((n) => t.startsWith(n))) return null;
        return t;
    }
    const articleUrl = (title) => BASE + title.split('/').map(encodeURIComponent).join('/');
    const show = (title) => String(title).replace(/_/g, ' ');

    /** 1000 for the known path, -150 per extra click (at least 100), +5 per second left. Same as catenaPoints() in PHP. */
    function points(clicks, best, secondsLeft) {
        return Math.max(100, 1000 - 150 * Math.max(0, clicks - best)) + 5 * Math.max(0, Math.floor(secondsLeft));
    }
    /** The link (as written on the page) the known path takes from this article, or null if the article is not on the path. */
    function nextOnPath(challenge, title) {
        const i = challenge.findIndex((s) => s[0] === title);
        return i >= 0 && i < challenge.length - 1 ? challenge[i + 1][1] : null;
    }
    /** The known (shortest) path of a challenge as readable text, and its clicks. */
    const shortest = (challenge) => ({ p: challenge.map((x) => show(x[0])).join(' → '), n: challenge.length - 1 });
    /** The challenges with a known path of that many clicks. Same rule as catenaOfLength() in PHP. */
    const ofLength = (list, len) => (len ? list.filter((c) => (len === 4 ? c.length > 4 : c.length === len + 1)) : list);
    /** n different challenges in random order. */
    function pickRounds(list, n, rnd) {
        const r = rnd || Math.random, a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a.slice(0, n);
    }
    /** seconds the rival spends on each article: it arrives at 95% / 85% / 60% of the time (slow / normal / fast). */
    const rivalStep = (best, time, speed) => ((time || TIME) * (SPEEDS[speed] || SPEEDS.normal)) / best;
    const scramble = (s, rnd) => { const a = [...s.toLowerCase()]; const r = rnd || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.join(''); };

    /** Settings read from storage, anything unknown back to the default. */
    function cleanCfg(c) {
        c = c && typeof c === 'object' ? c : {};
        return {
            time: TIMES.includes(c.time) ? c.time : DEFAULTS.time,
            rounds: ROUND_OPTS.includes(c.rounds) ? c.rounds : DEFAULTS.rounds,
            rival: typeof c.rival === 'boolean' ? c.rival : DEFAULTS.rival,
            speed: c.speed in SPEEDS ? c.speed : DEFAULTS.speed,
            sabotage: typeof c.sabotage === 'boolean' ? c.sabotage : DEFAULTS.sabotage,
            rainbow: [0, 1, 2, 3].includes(c.rainbow) ? c.rainbow : DEFAULTS.rainbow,
            len: LENS.includes(c.len) ? c.len : DEFAULTS.len,
        };
    }
    /** The day as YYYY-MM-DD in local time (the daily challenge changes at local midnight). */
    const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    /** Index of the daily challenge: the same for everybody on the same date, a different one each day of the list. */
    const dailyIndex = (key, n) => Math.floor(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86400000) % n;
    /** What a mode plays. time 0 = no clock per challenge; total = one clock for the whole game (sprint). */
    function rulesFor(mode, cfg) {
        if (mode === 'daily') return { ...DEFAULTS, rounds: 1, total: 0 };
        if (mode === 'sprint') return { ...cfg, rounds: Infinity, time: 0, total: SPRINT, rival: false, sabotage: false };
        if (mode === 'zen') return { ...cfg, time: 0, total: 0, rival: false, sabotage: false };
        return { ...cfg, total: 0 };
    }

    const api = { ZIM, BASE, TIME, ROUNDS, SPRINT, DEFAULTS, TIMES, ROUND_OPTS, SPEEDS, LENS, SKIP_TAGS, SKIP_CLASSES, NAMESPACES,
        titleFromHref, articleUrl, show, points, nextOnPath, shortest, ofLength, pickRounds, rivalStep, scramble, cleanCfg, dayKey, dailyIndex, rulesFor };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Catena = api;

    VBI18N.add('it', {
        title: 'Wikisprint — Talvera · vector-box', desc: 'Corri tra gli articoli veri della Wikipedia offline: da una voce innocua a un disastro storico, solo cliccando i link, prima del rivale o dei tuoi amici.',
        back: '← Giochi', h1: 'Wikisprint', menu: 'Menu', modes: 'Modalità',
        intro1: 'Articoli veri della Wikipedia in italiano offline. Parti da una voce innocua e arriva a quella in rosso cliccando solo i link nel testo.',
        m_classic: 'Classica', m_classic_d: '5 sfide contro il rivale, con sabotaggi e link arcobaleno.',
        m_daily: 'Sfida del giorno', m_daily_d: 'Una sfida, uguale per tutti oggi. Un solo tentativo.',
        m_sprint: 'Sprint', m_sprint_d: 'Più sfide che puoi in 3 minuti.',
        m_zen: 'Libera', m_zen_d: 'Niente tempo, niente rivale, niente sabotaggi: esplora e basta.',
        m_mp: 'Con gli amici', m_mp_d: 'Una stanza con un codice, da 2 a 8 giocatori, le stesse sfide: vince chi arriva prima. Sabotatevi a vicenda.',
        settings: 'Impostazioni', set_note: 'Per Classica e Libera. La sfida del giorno ha le stesse regole per tutti; quelle della stanza le sceglie chi la crea.',
        s_time: 'Tempo per sfida', s_rounds: 'Sfide per partita', s_len: 'Strada più corta', len_any: 'mista', len_2: '2 clic', len_3: '3 clic', len_4: '4 clic o più', s_rival: 'Rivale', s_speed: 'Velocità del rivale', sp_slow: 'lento', sp_normal: 'normale', sp_fast: 'veloce',
        s_sabotage: 'Sabotaggi del rivale', s_rainbow: 'Link arcobaleno per sfida', s_sound: 'Suoni e vibrazione', s_reset: 'Predefinite', s_done: 'Fatto',
        mp_name: 'Il tuo nome', mp_create: 'Crea una stanza', mp_or: 'oppure entra in una', mp_code: 'Codice della stanza', mp_join: 'Entra',
        mp_room: 'Stanza', mp_invite: 'Copia il link di invito', mp_tv: 'Mostra sulla TV', mp_enter: 'Entra in gara', mp_players: 'Giocatori', mp_rules: 'Regole',
        mp_sabotage: 'Sabotaggi tra giocatori', mp_leave: 'Esci dalla stanza',
        start: 'Inizia', round: 'Sfida', time: 'Tempo', clicks: 'Clic / strada nota', score: 'Punti', goal: 'Arriva a:', backbtn: '← Indietro', skip: 'Salta', others: 'Gli altri',
        credit: 'Testo da', credit2: 'e dai suoi autori, licenza', credit3: 'dalla copia offline di questo sito', credit4: 'Non collegato a Wikipedia.',
        help: 'Valgono solo i link nel testo dell\'articolo (non tabelle o note). Indietro conta come un clic. I record restano su questo dispositivo.',
        rainbow: 'Link arcobaleno ({n})', clicks_v: '{n} / {b}', race: 'Il rivale è alla voce {i} di {n}', path: 'Percorso: {p}',
        loading: 'Carico…', load_err: 'Non riesco ad aprire questo articolo: provane un altro.', rb_none: 'Nessun link della strada nota qui: prova a tornare indietro.',
        sab_babel: 'Il rivale ha usato la TORRE DI BABELE su di te: lettere mescolate!', sab_censor: 'Il rivale ha usato la CENSURA su di te: link oscurati, scegline uno a caso…',
        sab_babel_by: '{p} ha usato la TORRE DI BABELE su di te: lettere mescolate!', sab_censor_by: '{p} ha usato la CENSURA su di te: link oscurati!',
        win: 'Arrivato!', perfect: 'Strada perfetta!', lost_rival: 'Il rivale è arrivato prima', lost_time: 'Tempo scaduto', skipped: 'Sfida saltata',
        win_text: 'Il tuo percorso: {p} ({c} clic)', best_text: 'Strada più corta: {p} ({n} clic)', next: 'Prossima sfida', results: 'Risultato',
        end: 'Fine partita', end_text: 'Punteggio finale. {r}', record_new: 'Nuovo record!', record_old: 'Record: {n}', again: 'Gioca ancora', to_menu: 'Torna al menu',
        rec_line: 'Record: classica {c}, sprint {s}.', daily_done: 'Sfida di oggi fatta: {n} punti. Torna domani!', daily_title: 'Sfida del giorno', daily_end: 'Fatta! La prossima domani.',
        sprint_end: 'Tempo! {n} sfide in 3 minuti.', zen_end: 'Fine. Nessun record in modalità libera.',
        mp_waiting: 'Aspetta che chi ha creato la stanza inizi.', mp_need: 'Servono almeno 2 giocatori.', mp_you: '(tu)', mp_host: 'crea la stanza',
        mp_at: '{a} · {c} clic', mp_done_v: 'arrivato in {c} clic', mp_gone: 'uscito', mp_late: 'Sei entrato a partita iniziata: giocherai dalla prossima. Intanto puoi sfogliare.', mp_leave_q: 'Uscire dalla stanza?', mp_babel_on: 'Torre di Babele su {p}', mp_censor_on: 'Censura su {p}',
        mp_babel: 'Babele', mp_censor: 'Censura', mp_sab_sent: 'Sabotaggio lanciato!',
        mp_won: '{p} ha vinto la sfida!', mp_you_won: 'Hai vinto la sfida!', mp_nobody: 'Nessuno è arrivato in tempo', mp_next_in: 'Prossima sfida tra {n} s', mp_next: 'Avanti',
        mp_final: 'Classifica finale', mp_champ: 'Vince {p}!', mp_tie: 'Pareggio!', mp_back_room: 'Torna alla stanza', mp_pts: '{p}: {n} punti',
        mp_copied: 'Link copiato.', mp_link: 'Link di invito: {u}', mp_too_fast: 'Il server non ha accettato l\'arrivo: troppo veloce.',
        e_room_not_found: 'Stanza non trovata.', e_room_full: 'La stanza è piena (8 giocatori).', e_name_taken: 'Questo nome c\'è già nella stanza.',
        e_name_empty: 'Scrivi un nome.', e_slow_down: 'Troppe richieste: aspetta un momento.', e_need_players_catena: 'Servono almeno 2 giocatori.', e_offline: 'Nessuna connessione.', e_error: 'Qualcosa è andato storto.',
    });
    VBI18N.add('en', {
        rainbow: 'Rainbow link ({n})', clicks_v: '{n} / {b}', race: 'The rival is on article {i} of {n}', path: 'Path: {p}',
        loading: 'Loading…', load_err: 'Could not open this article: try another one.', rb_none: 'No link of the known path here: try going back.',
        sab_babel: 'The rival used the TOWER OF BABEL on you: scrambled letters!', sab_censor: 'The rival used CENSORSHIP on you: links blacked out, pick one at random…',
        sab_babel_by: '{p} used the TOWER OF BABEL on you: scrambled letters!', sab_censor_by: '{p} used CENSORSHIP on you: links blacked out!',
        win: 'You made it!', perfect: 'Perfect path!', lost_rival: 'The rival got there first', lost_time: 'Time is up', skipped: 'Challenge skipped',
        win_text: 'Your path: {p} ({c} clicks)', best_text: 'Shortest path: {p} ({n} clicks)', next: 'Next challenge', results: 'Results',
        end: 'Game over', end_text: 'Final score. {r}', record_new: 'New record!', record_old: 'Record: {n}', again: 'Play again', to_menu: 'Back to the menu',
        rec_line: 'Records: classic {c}, sprint {s}.', daily_done: 'Today\'s challenge done: {n} points. Come back tomorrow!', daily_title: 'Daily challenge', daily_end: 'Done! The next one tomorrow.',
        sprint_end: 'Time! {n} challenges in 3 minutes.', zen_end: 'The end. No records in free mode.',
        mp_waiting: 'Wait for the room\'s creator to start.', mp_need: 'At least 2 players are needed.', mp_you: '(you)', mp_host: 'room creator',
        mp_at: '{a} · {c} clicks', mp_done_v: 'arrived in {c} clicks', mp_gone: 'left', mp_late: 'You joined mid-game: you will play from the next one. You can browse meanwhile.', mp_leave_q: 'Leave the room?', mp_babel_on: 'Tower of Babel on {p}', mp_censor_on: 'Censorship on {p}',
        mp_babel: 'Babel', mp_censor: 'Censor', mp_sab_sent: 'Sabotage sent!',
        mp_won: '{p} won the challenge!', mp_you_won: 'You won the challenge!', mp_nobody: 'Nobody made it in time', mp_next_in: 'Next challenge in {n} s', mp_next: 'Next',
        mp_final: 'Final standings', mp_champ: '{p} wins!', mp_tie: 'A tie!', mp_back_room: 'Back to the room', mp_pts: '{p}: {n} points',
        mp_copied: 'Link copied.', mp_link: 'Invite link: {u}', mp_too_fast: 'The server did not accept the finish: too fast.',
        e_room_not_found: 'Room not found.', e_room_full: 'The room is full (8 players).', e_name_taken: 'That name is already in the room.',
        e_name_empty: 'Write a name.', e_slow_down: 'Too many requests: wait a moment.', e_need_players_catena: 'At least 2 players are needed.', e_offline: 'No connection.', e_error: 'Something went wrong.',
    });

    const BLOCK = { P: 'p', H2: 'h3', H3: 'h4', H4: 'h4', UL: 'ul', OL: 'ol', LI: 'li', DL: 'dl', DT: 'dt', DD: 'dd', BLOCKQUOTE: 'blockquote', DIV: 'div', SECTION: 'div' };
    const INLINE = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', BR: 'br' };

    /** Safe copy of the article: only the tags above, text as text nodes, wiki links as our own links. */
    function rebuild(src, pageUrl, doc) {
        const out = doc.createDocumentFragment();
        (function walk(from, to) {
            for (const n of from.childNodes) {
                if (n.nodeType === 3) { to.append(doc.createTextNode(n.data)); continue; }
                if (n.nodeType !== 1) continue;
                const tag = n.tagName.toLowerCase();
                if (SKIP_TAGS.includes(tag) || SKIP_CLASSES.some((c) => n.classList.contains(c))) continue;
                if (tag === 'a') {
                    const rel = (n.getAttribute('rel') || '').split(/\s+/);
                    const t = rel.includes('mw:WikiLink') ? titleFromHref(n.getAttribute('href'), pageUrl) : null;
                    const el = doc.createElement(t ? 'a' : 'span');
                    if (t) { el.href = articleUrl(t); el.className = 'cv-link'; el.dataset.t = t; }
                    el.textContent = n.textContent;
                    to.append(el);
                    continue;
                }
                const el = doc.createElement(BLOCK[n.tagName] || INLINE[n.tagName] || 'span');
                to.append(el);
                if (el.tagName !== 'BR') walk(n, el);
            }
        })(src, out);
        return out;
    }
    api.rebuild = rebuild;   // used by the page below and handy to check a path from the console

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        if (!$('cv-body') || !root.CatenaSfide) return;
        const SFIDE = root.CatenaSfide;
        const t = (k, v) => VBLang.t(k, v);
        const fx = (n) => { if (root.VBFx) VBFx.play(n); };
        const get = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
        const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
        const KEYS = { classic: 'vb_catena_best', sprint: 'vb_catena_best_sprint' };
        let cfg = cleanCfg(get('vb_catena_cfg', null));
        // run = the game being played: mode, rules, the challenges, where we are, the total; s = the current challenge
        let run = null, s = null, timer = null, loadId = 0, lastEnd = null;

        const SCREENS = ['cv-intro', 'cv-settings', 'cv-mp', 'cv-play', 'cv-end'];
        const screen = (id) => { if ($(id).hidden) msg(''); for (const x of SCREENS) $(x).hidden = x !== id; document.body.classList.toggle('cv-playing', id === 'cv-play'); };
        const msg = (k, v) => { $('cv-msg').textContent = k ? t(k, v) : ''; };
        const recordOf = (mode) => Number(get(KEYS[mode], 0)) || 0;

        // ---------- menu and settings ----------
        function menu() {
            stopAll();
            $('cv-records').textContent = t('rec_line', { c: recordOf('classic'), s: recordOf('sprint') });
            const d = get('vb_catena_daily', null);
            $('cv-daily-d').textContent = d && d.day === dayKey(new Date()) ? t('daily_done', { n: d.score }) : t('m_daily_d');
            screen('cv-intro');
        }
        function paintSettings() {
            $('cv-s-time').value = String(cfg.time); $('cv-s-rounds').value = String(cfg.rounds); $('cv-s-rival').checked = cfg.rival;
            $('cv-s-speed').value = cfg.speed; $('cv-s-speed').disabled = !cfg.rival; $('cv-s-sabotage').checked = cfg.sabotage;
            $('cv-s-rainbow').value = String(cfg.rainbow); $('cv-s-len').value = String(cfg.len); $('cv-s-sound').checked = !!(root.VBFx && VBFx.enabled());
        }
        function readSettings() {
            cfg = cleanCfg({ time: +$('cv-s-time').value, rounds: +$('cv-s-rounds').value, rival: $('cv-s-rival').checked, speed: $('cv-s-speed').value,
                sabotage: $('cv-s-sabotage').checked, rainbow: +$('cv-s-rainbow').value, len: +$('cv-s-len').value });
            put('vb_catena_cfg', cfg);
            if (root.VBFx && VBFx.enabled() !== $('cv-s-sound').checked) { VBFx.setEnabled($('cv-s-sound').checked); const b = document.querySelector('#fx-toggle button'); if (b) { b.textContent = VBFx.enabled() ? '\u{1F50A}' : '\u{1F507}'; b.setAttribute('aria-pressed', String(VBFx.enabled())); } }
            paintSettings();
        }

        // ---------- solo game ----------
        function startSolo(mode) {
            const rules = rulesFor(mode, cfg);
            const day = dayKey(new Date());
            const bank = ofLength(SFIDE, rules.len);
            let list;
            if (mode === 'daily') {
                const d = get('vb_catena_daily', null);
                if (d && d.day === day) { msg('daily_done', { n: d.score }); return; }
                list = [SFIDE[dailyIndex(day, SFIDE.length)]];
            } else list = pickRounds(bank, Math.min(rules.rounds, bank.length));
            msg('');
            run = { mode, day, rules, list, idx: -1, total: 0, solved: 0, left: rules.total };
            next();
        }
        function newChallenge(c, rules, from = { at: c[0][0], clicks: 0 }) {
            s = { c, best: c.length - 1, target: c[c.length - 1][0], history: [], clicks: from.clicks, left: rules.time, rival: 0, rivalT: 0,
                rainbow: rules.rainbow, sab: null, sabUntil: 0, sabAt: 15 + Math.random() * Math.max(5, (rules.time || TIME) * 0.375), done: false, rules };
            screen('cv-play');
            $('cv-target').textContent = show(s.target);
            $('cv-title').textContent = ''; $('cv-path').textContent = ''; $('cv-body').replaceChildren();
            $('cv-race').hidden = !rules.rival;
            $('cv-skip').hidden = !!mp;
            $('cv-others').hidden = !mp;
            $('cv-alert').hidden = true;
            open(from.at, false);
        }
        function next() {
            run.idx++;
            if (run.idx >= run.list.length) return finish();
            newChallenge(run.list[run.idx], run.rules);
            clearInterval(timer);
            timer = setInterval(tick, 250);
        }
        function tick() {
            if (!s || s.done) return;
            const r = s.rules;
            if (r.total) { run.left -= 0.25; if (run.left <= 0) { run.left = 0; return end(false, 'lost_time'); } }
            if (r.time) { s.left -= 0.25; }
            if (r.rival) { s.rivalT += 0.25; if (s.rivalT >= rivalStep(s.best, r.time, r.speed)) { s.rivalT = 0; s.rival++; } if (s.rival >= s.best) return end(false, 'lost_rival'); }
            if (r.time && s.left <= 0) return end(false, 'lost_time');
            const used = r.time - s.left;
            if (r.sabotage && !s.sab && used >= s.sabAt) { s.sab = Math.random() < 0.5 ? 'babel' : 'censor'; s.sabBy = null; s.sabUntil = used + SABOTAGE_MS / 1000; sabotage(true); }
            else if (r.sabotage && s.sab && s.sabUntil && used >= s.sabUntil) { s.sabUntil = 0; sabotage(false); }
            bar();
        }
        function bar() {
            const r = s.rules;
            const left = r.total ? run.left : r.time ? s.left : null;
            $('cv-time').textContent = left === null ? '∞' : Math.ceil(left) + 's';
            $('cv-clicks').textContent = t('clicks_v', { n: s.clicks, b: s.best });
            $('cv-score').textContent = String(mp ? (mpG().points[mpMe()] || 0) : run.total);
            $('cv-round').textContent = mp ? mpG().round + '/' + mpG().total : run.rules.total ? String(run.idx + 1) : (run.idx + 1) + '/' + run.list.length;
            if (r.rival) {
                $('cv-rival').style.width = Math.min(100, (s.rival / s.best) * 100) + '%';
                $('cv-race').setAttribute('aria-label', t('race', { i: s.rival, n: s.best }));
            }
            const rb = $('cv-rainbow');
            rb.hidden = !r.rainbow;
            rb.textContent = t('rainbow', { n: s.rainbow });
            rb.disabled = !s.rainbow;
            $('cv-back').disabled = s.history.length < 2;
        }
        const original = new WeakMap();
        function sabotage(on) {
            const a = $('cv-alert');
            a.hidden = !on;
            a.textContent = !on ? '' : s.sabBy ? t(s.sab === 'babel' ? 'sab_babel_by' : 'sab_censor_by', { p: s.sabBy }) : t(s.sab === 'babel' ? 'sab_babel' : 'sab_censor');
            if (on) fx('bad');
            for (const l of $('cv-body').querySelectorAll('a.cv-link')) {
                if (!original.has(l)) original.set(l, l.textContent);
                const txt = original.get(l);
                l.textContent = !on ? txt : s.sab === 'babel' ? scramble(txt) : '█'.repeat(Math.min(txt.length, 14));
            }
        }
        function light() {
            const via = nextOnPath(s.c, s.history[s.history.length - 1]);
            const links = [...$('cv-body').querySelectorAll('a.cv-link')].filter((l) => via && (l.dataset.t === via || l.dataset.t === s.c.find((x) => x[1] === via)[0]));
            links.forEach((l) => l.classList.add('cv-lit'));
            if (links.length) links[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
            else msg('rb_none');
            return links.length > 0;
        }
        async function open(title, counted) {
            const my = ++loadId;
            msg('loading');
            let html, final;
            try {
                const r = await fetch(articleUrl(title), { credentials: 'same-origin' });
                if (!r.ok) throw new Error(String(r.status));
                final = titleFromHref(r.url, r.url) || title;   // kiwix answers a redirect with the real title
                html = await r.text();
            } catch (e) { if (my === loadId) msg('load_err'); return; }
            if (my !== loadId || !s || s.done) return;
            msg('');
            // today's try counts from the first article on screen: a reload does not give a second one, a page that did not open does not use it up
            if (!counted && !mp && run.mode === 'daily') put('vb_catena_daily', { day: run.day, score: 0 });
            if (counted) { s.clicks++; fx('click'); }
            if (counted === 'back') s.history.pop(); else s.history.push(final);
            if (counted && mp) mpMove(final, final === s.target);
            if (final === s.target && !mp) return end(true);
            const page = new DOMParser().parseFromString(html, 'text/html');
            const body = page.getElementById('mw-content-text') || page.body;
            $('cv-title').textContent = show(final);
            $('cv-body').replaceChildren(rebuild(body, new URL(articleUrl(final), root.location.href).href, document));
            $('cv-source').href = 'https://it.wikipedia.org/wiki/' + encodeURIComponent(final);
            $('cv-path').textContent = t('path', { p: s.history.map(show).join(' → ') });
            if (counted) $('cv-article').scrollIntoView({ block: 'start' });
            if (s.sab && s.sabUntil) sabotage(true);
            bar();
        }
        function end(won, why) {
            s.done = true; clearInterval(timer); loadId++;
            sabotage(false);
            const p = won ? points(s.clicks, s.best, s.rules.time ? s.left : 0) : 0;
            run.total += p;
            if (won) run.solved++;
            lastEnd = { won, why, p, perfect: won && s.clicks <= s.best, path: s.history.map(show).join(' → '), clicks: s.clicks, c: s.c };
            fx(won ? 'win' : 'lose');
            if (run.rules.total && (run.left <= 0)) return finish();
            if (run.rules.total && run.idx + 1 >= run.list.length) { const more = ofLength(SFIDE, run.rules.len); run.list = run.list.concat(pickRounds(more, more.length)); }   // sprint: never runs out
            if (run.rules.total) { clearInterval(timer); return next(); }   // sprint: straight on, the clock keeps running
            paintEnd();
            screen('cv-end');
        }
        function paintEnd() {
            $('cv-standings').hidden = true;
            $('cv-end-best').textContent = '';
            if (mp) return mpPaintEnd();
            if (!lastEnd) return;
            const e = lastEnd;
            if (e.final) {
                const txt = e.mode === 'daily' ? t('daily_end') : e.mode === 'sprint' ? t('sprint_end', { n: e.solved }) + ' ' + (e.isNew ? t('record_new') : t('record_old', { n: e.rec }))
                    : e.mode === 'zen' ? t('zen_end') : t('end_text', { r: e.isNew ? t('record_new') : t('record_old', { n: e.rec }) });
                $('cv-end-title').textContent = t(e.mode === 'daily' ? 'daily_title' : 'end');
                $('cv-end-text').textContent = txt;
                $('cv-end-points').textContent = String(e.total);
                $('cv-next').textContent = t(e.mode === 'daily' ? 'to_menu' : 'again');
                return;
            }
            $('cv-end-title').textContent = t(e.won ? (e.perfect ? 'perfect' : 'win') : e.why);
            $('cv-end-text').textContent = e.clicks ? t('win_text', { p: e.path, c: e.clicks }) : '';
            $('cv-end-best').textContent = t('best_text', shortest(e.c));
            $('cv-end-points').textContent = '+' + e.p;
            $('cv-next').textContent = t(run.idx + 1 < run.list.length ? 'next' : 'results');
        }
        function finish() {
            clearInterval(timer); if (s) s.done = true;
            let rec = 0, isNew = false;
            if (KEYS[run.mode]) { rec = recordOf(run.mode); isNew = run.total > rec; if (isNew) put(KEYS[run.mode], run.total); }
            if (run.mode === 'daily') put('vb_catena_daily', { day: dayKey(new Date()), score: run.total });
            lastEnd = { final: true, mode: run.mode, total: run.total, solved: run.solved, rec, isNew };
            paintEnd();
            screen('cv-end');
        }
        function stopAll() { clearInterval(timer); if (s) s.done = true; loadId++; s = null; msg(''); }

        // ---------- with friends: a room of api/spia.php (game "catena") ----------
        const API = '../api/spia.php';
        let mp = null;            // { token, st (last state), seen: 'match:round' of the race shown, pollT, moves (promise chain), sabSeen }
        const mpG = () => mp.st.catena;
        const mpMe = () => (mp.st.catena && mp.st.catena.me[0]) || (mp.st.players.find((p) => p.device_id === mp.st.device_id) || {}).id;
        const pname = (id) => (mp.st.players.find((p) => p.id === id) || {}).name || '?';
        async function call(method, body, query) {
            const headers = {};
            if (mp && mp.token) headers['X-Spia-Device'] = mp.token;
            if (body) headers['Content-Type'] = 'application/json';
            let r, d = null;
            try { r = await fetch(API + (query || ''), { method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined }); } catch (e) { const x = new Error('offline'); x.code = 'offline'; throw x; }
            try { d = await r.json(); } catch (e) { /* not JSON */ }
            if (!r.ok || !d || d.success === false) { const x = new Error('api'); x.code = (d && d.error) || 'error'; throw x; }
            return d;
        }
        const errText = (code) => { const k = 'e_' + code; const v = t(k); return v === k ? t('e_error') : v; };
        const myName = () => ($('cv-mp-in').hidden || $('cv-mp-noname').hidden ? $('cv-name') : $('cv-name2')).value.trim();

        function mpEnter(token) {
            mp = { token, st: null, seen: null, pollT: null, moves: Promise.resolve(), sabSeen: new Set() };
            put('catena_token', token); put('catena_mode', 'online');   // the same keys the party rooms app uses (js/spia/app.js)
            return mpPoll();
        }
        function mpExit() {
            if (mp) clearTimeout(mp.pollT);
            mp = null; put('catena_token', null); put('catena_mode', null);
            menu();
        }
        async function mpPoll() {
            if (!mp) return;
            clearTimeout(mp.pollT);
            try { mpApply(await call('GET', null, '?action=state')); if (mp && mp.off) { mp.off = false; msg(''); } }
            catch (e) {
                if (e.code === 'gone' || e.code === 'no_device') { mpExit(); msg('e_room_not_found'); return; }
                if (mp && e.code === 'offline') { mp.off = true; msg('e_offline'); }
            }
            if (!mp) return;
            const racing = mp.st && mp.st.catena && mp.st.catena.status === 'play' && mp.st.catena.phase === 'race';
            mp.pollT = setTimeout(mpPoll, document.hidden ? 8000 : racing ? 1500 : 2000);
        }
        function mpApply(st) {
            if (!mp) return;
            if (mp.st && mp.st.catena && mp.st.catena.status === 'play' && st.catena && st.catena.status === 'ended') import('/js/traguardi.js').then((m) => m.check()).catch(() => {});
            mp.st = st;
            const g = st.catena;
            if (g && g.status === 'play' && g.phase === 'race') {
                const key = g.match + ':' + g.round;
                if (mp.seen !== key) mpRace(g, key);
                mpHud();
                return;
            }
            if (s && !s.done) { s.done = true; clearInterval(timer); loadId++; sabotage(false); }
            if (g && (g.phase === 'reveal' || (g.status === 'ended' && mp.seen !== 'room'))) { mpPaintEnd(); screen('cv-end'); return; }
            if (!$('cv-end').hidden && g && g.status === 'ended') { mpPaintEnd(); return; }
            mpRoom();
        }
        function mpRace(g, key) {
            mp.seen = key;
            msg('');
            const c = SFIDE[g.challenge.ci];
            const known = c && c[0][0] === g.challenge.start && c[c.length - 1][0] === g.challenge.target;
            const path = known ? c : [[g.challenge.start, g.challenge.start], [g.challenge.target, g.challenge.target]];
            mp.ends = Date.now() + g.left * 1000;
            newChallenge(path, { time: g.rules.time, total: 0, rival: false, sabotage: false, rainbow: known ? g.rules.rainbow : 0 }, g.prog[mpMe()]);   // a page opened again goes on from where it was
            if (!g.me.length) { $('cv-alert').textContent = t('mp_late'); $('cv-alert').hidden = false; }
            clearInterval(timer);
            timer = setInterval(() => { if (!s || s.done) return; s.left = Math.max(0, (mp.ends - Date.now()) / 1000); mpSabCheck(); bar(); }, 250);
        }
        /** The server is the clock and the referee: the local one only shows it. Sabotages aimed at me come with the state. */
        function mpHud() {
            const g = mpG();
            mp.ends = Date.now() + g.left * 1000;
            for (const x of g.sab_on_me) {
                const k = g.match + ':' + g.round + ':' + x.from;
                if (mp.sabSeen.has(k)) continue;
                mp.sabSeen.add(k);
                s.sab = x.kind; s.sabBy = pname(x.from); s.sabUntil = 1; s.sabEnds = Date.now() + x.left * 1000;
                sabotage(true);
            }
            const list = $('cv-others-list');
            list.replaceChildren();
            const me = mpMe();
            for (const id of g.order) {
                if (id === me) continue;
                const p = g.prog[id] || { at: '', clicks: 0, done: null };
                const li = document.createElement('li');
                const nm = document.createElement('b'); nm.textContent = pname(id);
                const where = document.createElement('span');
                where.textContent = !g.alive.includes(id) ? t('mp_gone') : p.done !== null ? t('mp_done_v', { c: p.clicks }) : t('mp_at', { a: show(p.at), c: p.clicks });
                li.append(nm, ' ', where);
                if (g.rules.sabotage && g.alive.includes(id) && !g.sab_used.includes(me) && g.alive.includes(me)) {
                    for (const kind of ['babel', 'censor']) {
                        const b = document.createElement('button');
                        b.type = 'button'; b.className = 'cv-sab';
                        b.textContent = t('mp_' + kind);
                        b.setAttribute('aria-label', t('mp_' + kind + '_on', { p: pname(id) }));
                        b.addEventListener('click', () => mpSabotage(id, kind));
                        li.append(b);
                    }
                }
                list.append(li);
            }
            if (s) bar();
        }
        function mpSabCheck() {
            if (s && s.sab && s.sabUntil && Date.now() >= s.sabEnds) { s.sabUntil = 0; sabotage(false); }
        }
        async function mpSabotage(to, kind) {
            try { mpApply(await call('POST', { action: 'sabotage', player_id: mpMe(), target: to, kind })); msg('mp_sab_sent'); fx('good'); }
            catch (e) { msg(null); $('cv-msg').textContent = errText(e.code); }
        }
        /** Every page opened goes to the server in order (one after the other); the finish is retried if it came too soon after the last page. */
        function mpMove(title, finish) {
            if (!mpG().me.length) return;   // here since after the start: only browsing
            const send = async (tries) => {
                try { const st = await call('POST', { action: 'move', player_id: mpMe(), title }); if (finish) mpApply(st); }
                catch (e) {
                    if (finish && e.code === 'too_fast' && tries > 0) { await new Promise((r) => setTimeout(r, 600)); return send(tries - 1); }
                    if (finish) { $('cv-msg').textContent = e.code === 'too_fast' ? t('mp_too_fast') : errText(e.code); }
                }
            };
            mp.moves = mp.moves.then(() => send(3));
        }
        function mpRoom() {
            const st = mp.st, g = st.catena;
            mp.seen = 'room';
            screen('cv-mp');
            $('cv-mp-out').hidden = true; $('cv-mp-in').hidden = false;
            $('cv-mp-code').textContent = st.code;
            $('cv-tv').href = '../tv.html?room=' + st.code;
            const mine = st.players.filter((p) => p.device_id === st.device_id);
            $('cv-mp-noname').hidden = mine.length > 0;
            const ul = $('cv-mp-players');
            ul.replaceChildren();
            for (const p of st.players) {
                const li = document.createElement('li');
                const host = st.devices.find((d) => d.host && d.players.includes(p.id));
                li.textContent = p.name + (p.device_id === st.device_id ? ' ' + t('mp_you') : '') + (host ? ' · ' + t('mp_host') : '') + (g && g.points[p.id] ? ' · ' + g.points[p.id] : '');
                ul.append(li);
            }
            const set = st.settings;
            for (const [id, k] of [['cv-r-rounds', 'rounds'], ['cv-r-time', 'time'], ['cv-r-rainbow', 'rainbow'], ['cv-r-len', 'len']]) { if (document.activeElement !== $(id)) $(id).value = String(set[k]); $(id).disabled = !st.is_host; }
            $('cv-r-sabotage').checked = set.sabotage; $('cv-r-sabotage').disabled = !st.is_host;
            const enough = st.players.length >= 2;
            $('cv-mp-start').hidden = !st.is_host;
            $('cv-mp-start').disabled = !enough;
            $('cv-mp-wait').textContent = !enough ? t('mp_need') : st.is_host ? '' : t('mp_waiting');
        }
        function mpPaintEnd() {
            const g = mpG(), me = mpMe();
            const sorted = g.order.slice().sort((a, b) => (g.points[b] || 0) - (g.points[a] || 0));
            const ol = $('cv-standings');
            $('cv-end-best').textContent = '';
            ol.replaceChildren();
            for (const id of sorted) { const li = document.createElement('li'); li.textContent = t('mp_pts', { p: pname(id) + (id === me ? ' ' + t('mp_you') : ''), n: g.points[id] || 0 }); ol.append(li); }
            ol.hidden = false;
            if (g.status === 'ended') {
                const w = (g.result && g.result.winners) || [];
                $('cv-end-title').textContent = t('mp_final');
                $('cv-end-text').textContent = w.length === 1 ? t('mp_champ', { p: pname(w[0]) }) : w.length ? t('mp_tie') : '';
                $('cv-end-points').textContent = String(g.points[me] || 0);
                $('cv-next').textContent = t('mp_back_room'); $('cv-next').disabled = false;
                return;
            }
            const c = SFIDE[g.challenge.ci];
            const known = c && c[0][0] === g.challenge.start && c[c.length - 1][0] === g.challenge.target;
            $('cv-end-title').textContent = g.winner === null ? t('mp_nobody') : g.winner === me ? t('mp_you_won') : t('mp_won', { p: pname(g.winner) });
            const wp = g.winner !== null ? g.prog[g.winner] : null;
            $('cv-end-text').textContent = wp ? t('mp_done_v', { c: wp.clicks }) : '';
            $('cv-end-best').textContent = known ? t('best_text', shortest(c)) : '';
            $('cv-end-points').textContent = String(g.points[me] || 0);
            $('cv-next').textContent = mp.st.is_host ? t('mp_next') : t('mp_next_in', { n: Math.ceil(g.next_left || 0) });
            $('cv-next').disabled = !mp.st.is_host;
        }
        async function mpCreate() {
            if (!myName()) return msgText(t('e_name_empty'));
            put('vb_catena_name', myName());
            try { const r = await call('POST', { action: 'create', game: 'catena', players: [myName()], settings: {} }); mpEnter(r.token); }
            catch (e) { msgText(errText(e.code)); }
        }
        async function mpJoin() {
            const code = $('cv-code').value.toUpperCase().replace(/[^A-Z]/g, '');
            if (!myName()) return msgText(t('e_name_empty'));
            put('vb_catena_name', myName());
            $('cv-name2').value = myName();   // the box of the room screen, which is on show by the time the name is sent
            try {
                const r = await call('POST', { action: 'join', code });
                await mpEnter(r.token);
                await mpAddMe();
            } catch (e) { msgText(errText(e.code)); }
        }
        async function mpAddMe() {
            try { mpApply(await call('POST', { action: 'player_add', name: myName() })); msg(''); } catch (e) { msgText(errText(e.code)); }
        }
        const msgText = (x) => { $('cv-msg').textContent = x; };
        async function mpAct(body) { try { mpApply(await call('POST', body)); } catch (e) { msgText(errText(e.code)); } }
        function mpSettings() {
            if (!mp || !mp.st.is_host) return;
            mpAct({ action: 'settings', settings: { rounds: +$('cv-r-rounds').value, time: +$('cv-r-time').value, rainbow: +$('cv-r-rainbow').value, len: +$('cv-r-len').value, sabotage: $('cv-r-sabotage').checked } });
        }
        async function mpInvite() {
            const url = location.origin + location.pathname + '?room=' + mp.st.code;
            try {
                if (navigator.share) { await navigator.share({ title: 'Wikisprint', url }); return; }
                await navigator.clipboard.writeText(url); msg('mp_copied');
            } catch (e) { msg('mp_link', { u: url }); }
        }
        function mpOpen() {
            stopAll();
            if (mp) return mpPoll();
            $('cv-mp-out').hidden = false; $('cv-mp-in').hidden = true;
            screen('cv-mp');
        }

        // ---------- wiring ----------
        $('cv-body').addEventListener('click', (e) => {
            const a = e.target.closest('a.cv-link');
            if (!a) return;
            e.preventDefault();
            if (s && !s.done) open(a.dataset.t, true);
        });
        $('cv-back').addEventListener('click', () => {
            if (!s || s.done || s.history.length < 2) return;
            open(s.history[s.history.length - 2], 'back');   // the current page leaves the history only once the previous one has loaded
        });
        $('cv-rainbow').addEventListener('click', () => { if (s && !s.done && s.rainbow && light()) { s.rainbow--; bar(); } });
        $('cv-skip').addEventListener('click', () => { if (s && !s.done && !mp) end(false, 'skipped'); });
        for (const b of document.querySelectorAll('.cv-mode')) b.addEventListener('click', () => (b.dataset.mode === 'mp' ? mpOpen() : startSolo(b.dataset.mode)));
        $('cv-new').addEventListener('click', () => { if (!mp) menu(); else if (window.confirm(t('mp_leave_q'))) mpLeave(); });
        $('cv-next').addEventListener('click', () => {
            if (mp) { const g = mpG(); if (g.status === 'ended') { mp.seen = 'room'; mpRoom(); } else mpAct({ action: 'next' }); return; }
            if (lastEnd && lastEnd.final) return lastEnd.mode === 'daily' ? menu() : startSolo(lastEnd.mode);
            next();
        });
        $('cv-open-settings').addEventListener('click', () => { paintSettings(); screen('cv-settings'); $('cv-s-time').focus(); });
        for (const id of ['cv-s-time', 'cv-s-rounds', 'cv-s-rival', 'cv-s-speed', 'cv-s-sabotage', 'cv-s-rainbow', 'cv-s-len', 'cv-s-sound']) $(id).addEventListener('change', readSettings);
        $('cv-s-reset').addEventListener('click', () => { cfg = cleanCfg(null); put('vb_catena_cfg', cfg); paintSettings(); });
        $('cv-s-done').addEventListener('click', menu);
        $('cv-create').addEventListener('click', mpCreate);
        $('cv-join').addEventListener('click', mpJoin);
        $('cv-enter').addEventListener('click', mpAddMe);
        $('cv-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
        $('cv-invite').addEventListener('click', mpInvite);
        const mpLeave = async () => { try { await call('POST', { action: 'leave' }); } catch (e) { /* gone already */ } mpExit(); };
        $('cv-leave').addEventListener('click', mpLeave);
        $('cv-mp-start').addEventListener('click', () => mpAct({ action: 'start' }));
        for (const id of ['cv-r-rounds', 'cv-r-time', 'cv-r-rainbow', 'cv-r-len', 'cv-r-sabotage']) $(id).addEventListener('change', mpSettings);
        document.addEventListener('visibilitychange', () => { if (!document.hidden && mp) mpPoll(); });
        window.addEventListener('vb-lang', () => { if (s && !s.done) bar(); if (!$('cv-end').hidden) paintEnd(); if (!$('cv-intro').hidden) menu(); if (mp && mp.st && !$('cv-mp').hidden) mpRoom(); });

        $('cv-name').value = $('cv-name2').value = get('vb_catena_name', '') || '';
        const room = new URLSearchParams(location.search).get('room');
        const saved = get('catena_token', null);
        if (saved && get('catena_mode', null) === 'online') mpEnter(saved);
        else if (room) { $('cv-code').value = room.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); mpOpen(); }
        else menu();
    });
})(typeof window !== 'undefined' ? window : globalThis);
