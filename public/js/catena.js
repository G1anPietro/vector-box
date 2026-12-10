// js/catena.js — Catena di voci (Link Chain): race through the real articles of the offline Wikipedia (kiwix, same origin /wiki/)
// from a harmless article to a historic disaster, only by clicking links, before the rival. The challenges and the rival's
// path come from js/catena-sfide.js (built by tools/build-catena.py). The rules (no DOM) are at the top and can be tested from Node.
// The article HTML is never inserted as HTML: it is parsed with DOMParser (which runs nothing) and rebuilt element by element
// from a short list of safe tags, with no attribute copied; links become our own <a> pointing to a checked same-origin URL.
(function (root) {
    'use strict';
    const ZIM = 'wikipedia_it_all_maxi_2026-08';
    const BASE = '/wiki/content/' + ZIM + '/';
    const TIME = 120, ROUNDS = 5, SABOTAGE_MS = 7000;
    // the same rules as tools/build-catena.py: change both together
    const SKIP_TAGS = ['table', 'sup', 'style', 'script', 'figure', 'img', 'math', 'svg'];
    const SKIP_CLASSES = ['reference', 'references', 'mw-references-wrap', 'navbox', 'noprint', 'mw-editsection', 'metadata'];
    const NAMESPACES = ['File:', 'Categoria:', 'Aiuto:', 'Wikipedia:', 'Portale:', 'Template:', 'Speciale:', 'Discussione:',
        'Progetto:', 'Utente:', 'Modulo:', 'Immagine:', 'Media:'];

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

    /** 1000 for the known path, -150 per extra click (at least 100), +5 per second left. */
    function points(clicks, best, secondsLeft) {
        return Math.max(100, 1000 - 150 * Math.max(0, clicks - best)) + 5 * Math.max(0, Math.floor(secondsLeft));
    }
    /** The link (as written on the page) the known path takes from this article, or null if the article is not on the path. */
    function nextOnPath(challenge, title) {
        const i = challenge.findIndex((s) => s[0] === title);
        return i >= 0 && i < challenge.length - 1 ? challenge[i + 1][1] : null;
    }
    /** n different challenges in random order. */
    function pickRounds(list, n, rnd) {
        const r = rnd || Math.random, a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a.slice(0, n);
    }
    /** seconds the rival spends on each article: it arrives at 85% of the time. */
    const rivalStep = (best) => (TIME * 0.85) / best;
    const scramble = (s, rnd) => { const a = [...s.toLowerCase()]; const r = rnd || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.join(''); };

    const api = { ZIM, BASE, TIME, ROUNDS, SKIP_TAGS, SKIP_CLASSES, NAMESPACES, titleFromHref, articleUrl, show, points, nextOnPath, pickRounds, rivalStep, scramble };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Catena = api;

    VBI18N.add('it', {
        title: 'Catena di voci — vector-box', desc: 'Corri tra gli articoli veri della Wikipedia offline: da una voce innocua a un disastro storico, solo cliccando i link, prima del rivale.',
        back: '← Giochi', h1: 'Catena di voci', new: 'Nuova',
        intro1: '5 sfide sugli articoli veri della Wikipedia in italiano offline. Parti da una voce innocua e arriva a quella in rosso cliccando solo i link nel testo.',
        intro2: 'Il rivale conosce una strada corta e avanza di una voce alla volta: arriva prima tu. Meno clic e più tempo rimasto valgono più punti. Un link arcobaleno per sfida illumina un link buono, se la pagina ce l\'ha; il rivale ti sabota una volta (link mescolati o censurati).',
        start: 'Inizia', round: 'Sfida', time: 'Tempo', clicks: 'Clic / strada nota', score: 'Punti', goal: 'Arriva a:', backbtn: '← Indietro', skip: 'Salta',
        credit: 'Testo da', credit2: 'e dai suoi autori, licenza', credit3: 'dalla copia offline di questo sito', credit4: 'Non collegato a Wikipedia.',
        help: 'Valgono solo i link nel testo dell\'articolo (non tabelle o note). Indietro conta come un clic. Il record resta su questo dispositivo.',
        rainbow: 'Link arcobaleno ({n})', clicks_v: '{n} / {b}', race: 'Il rivale è alla voce {i} di {n}', path: 'Percorso: {p}',
        loading: 'Carico…', load_err: 'Non riesco ad aprire questo articolo: provane un altro.', rb_none: 'Nessun link della strada nota qui: prova a tornare indietro.',
        sab_babel: 'Il rivale ha usato la TORRE DI BABELE su di te: lettere mescolate!', sab_censor: 'Il rivale ha usato la CENSURA su di te: link oscurati, scegline uno a caso…',
        win: 'Arrivato!', perfect: 'Strada perfetta!', lost_rival: 'Il rivale è arrivato prima', lost_time: 'Tempo scaduto', skipped: 'Sfida saltata',
        win_text: '{p} ({c} clic, strada nota: {b})', lost_text: 'Una strada: {p}', next: 'Prossima sfida', results: 'Risultato',
        end: 'Fine partita', end_text: 'Punteggio finale. {r}', record_new: 'Nuovo record!', record_old: 'Record: {n}', again: 'Gioca ancora',
    });
    VBI18N.add('en', {
        rainbow: 'Rainbow link ({n})', clicks_v: '{n} / {b}', race: 'The rival is on article {i} of {n}', path: 'Path: {p}',
        loading: 'Loading…', load_err: 'Could not open this article: try another one.', rb_none: 'No link of the known path here: try going back.',
        sab_babel: 'The rival used the TOWER OF BABEL on you: scrambled letters!', sab_censor: 'The rival used CENSORSHIP on you: links blacked out, pick one at random…',
        win: 'You made it!', perfect: 'Perfect path!', lost_rival: 'The rival got there first', lost_time: 'Time is up', skipped: 'Challenge skipped',
        win_text: '{p} ({c} clicks, known path: {b})', lost_text: 'One path: {p}', next: 'Next challenge', results: 'Results',
        end: 'Game over', end_text: 'Final score. {r}', record_new: 'New record!', record_old: 'Record: {n}', again: 'Play again',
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
        const t = (k, v) => VBLang.t(k, v);
        const fx = (n) => { if (root.VBFx) VBFx.play(n); };
        const KEY = 'vb_catena_best';
        let rounds, idx, total, s = null, timer = null, loadId = 0, lastEnd = null;

        const screen = (id) => { for (const x of ['cv-intro', 'cv-play', 'cv-end']) $(x).hidden = x !== id; };
        const msg = (k) => { $('cv-msg').textContent = k ? t(k) : ''; };

        function start() { rounds = pickRounds(root.CatenaSfide, ROUNDS); idx = -1; total = 0; next(); }
        function next() {
            idx++;
            if (idx >= rounds.length) return finish();
            const c = rounds[idx];
            s = { c, best: c.length - 1, target: c[c.length - 1][0], history: [], clicks: 0, left: TIME, rival: 0, rivalT: 0,
                rainbow: 1, sab: null, sabAt: 15 + Math.random() * 45, done: false };
            screen('cv-play');
            $('cv-target').textContent = show(s.target);
            $('cv-title').textContent = ''; $('cv-path').textContent = ''; $('cv-body').replaceChildren();
            open(c[0][0], false);
            clearInterval(timer);
            timer = setInterval(tick, 250);
        }
        function tick() {
            if (!s || s.done) return;
            s.left -= 0.25; s.rivalT += 0.25;
            if (s.rivalT >= rivalStep(s.best)) { s.rivalT = 0; s.rival++; }
            if (s.rival >= s.best) return end(false, 'lost_rival');
            if (s.left <= 0) return end(false, 'lost_time');
            const used = TIME - s.left;
            if (!s.sab && used >= s.sabAt) { s.sab = Math.random() < 0.5 ? 'babel' : 'censor'; s.sabUntil = used + SABOTAGE_MS / 1000; sabotage(true); }
            else if (s.sab && s.sabUntil && used >= s.sabUntil) { s.sabUntil = 0; sabotage(false); }
            bar();
        }
        function bar() {
            $('cv-time').textContent = Math.ceil(s.left) + 's';
            $('cv-clicks').textContent = t('clicks_v', { n: s.clicks, b: s.best });
            $('cv-score').textContent = String(total);
            $('cv-round').textContent = (idx + 1) + '/' + rounds.length;
            $('cv-rival').style.width = Math.min(100, (s.rival / s.best) * 100) + '%';
            $('cv-race').setAttribute('aria-label', t('race', { i: s.rival, n: s.best }));
            const rb = $('cv-rainbow');
            rb.textContent = t('rainbow', { n: s.rainbow });
            rb.disabled = !s.rainbow;
            $('cv-back').disabled = s.history.length < 2;
        }
        const original = new WeakMap();
        function sabotage(on) {
            const a = $('cv-alert');
            a.hidden = !on;
            a.textContent = on ? t(s.sab === 'babel' ? 'sab_babel' : 'sab_censor') : '';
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
            if (counted) { s.clicks++; fx('click'); }
            if (counted === 'back') s.history.pop(); else s.history.push(final);
            if (final === s.target) return end(true);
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
            const p = won ? points(s.clicks, s.best, s.left) : 0;
            total += p;
            lastEnd = { won, why, p, perfect: won && s.clicks <= s.best, path: (won ? s.history : s.c.map((x) => x[0])).map(show).join(' → '), clicks: s.clicks, best: s.best };
            paintEnd();
            screen('cv-end');
            fx(won ? 'win' : 'lose');
        }
        function paintEnd() {
            if (!lastEnd) return;
            const e = lastEnd;
            if (e.final) {
                $('cv-end-title').textContent = t('end');
                $('cv-end-text').textContent = t('end_text', { r: e.isNew ? t('record_new') : t('record_old', { n: e.rec }) });
                $('cv-end-points').textContent = String(e.total);
                $('cv-next').textContent = t('again');
                return;
            }
            $('cv-end-title').textContent = t(e.won ? (e.perfect ? 'perfect' : 'win') : e.why);
            $('cv-end-text').textContent = t(e.won ? 'win_text' : 'lost_text', { p: e.path, c: e.clicks, b: e.best });
            $('cv-end-points').textContent = '+' + e.p;
            $('cv-next').textContent = t(idx + 1 < rounds.length ? 'next' : 'results');
        }
        function finish() {
            let rec = 0;
            try { rec = Number(localStorage.getItem(KEY)) || 0; if (total > rec) localStorage.setItem(KEY, String(total)); } catch (e) { /* private mode */ }
            lastEnd = { final: true, total, rec, isNew: total > rec };
            paintEnd();
            screen('cv-end');
        }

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
        $('cv-skip').addEventListener('click', () => { if (s && !s.done) end(false, 'skipped'); });
        $('cv-start').addEventListener('click', start);
        $('cv-new').addEventListener('click', () => { clearInterval(timer); if (s) s.done = true; start(); });
        $('cv-next').addEventListener('click', () => (lastEnd && lastEnd.final ? start() : next()));
        window.addEventListener('vb-lang', () => { if (s && !s.done) bar(); paintEnd(); });
    });
})(typeof window !== 'undefined' ? window : globalThis);
