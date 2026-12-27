// public/js/browser.js — the browser of pages/browser.php: reads what is typed, opens it in a sandboxed <iframe>, remembers bookmarks and history in this browser only.
// A page cannot see into a site of somebody else: not whether it refused to be shown here, nor where its links lead. What is known is said, nothing is guessed.
// The functions at the top have no page around them: tests/browser.test.js calls them.
(function (root) {
    'use strict';
    // checked on 27/12/2026: X-Frame-Options or frame-ancestors keep them out of any other page
    const REFUSE = /^(?:.+\.)?(?:google(?:\.\w{2,3}){1,2}|(?:duckduckgo|spacejam|github|facebook|instagram|twitter|x|reddit|netflix|youtube|tiktok|linkedin|whatsapp|bing|yahoo|chatgpt|apple|stackoverflow)\.com|twitch\.tv|claude\.ai|youtu\.be)$|^neocities\.org$/;
    const ARCHIVE = 'https://web.archive.org/web/';

    /** What was typed: { address } to open, { words } to search, { bad: true } for what must never be opened. */
    function understand(typed, own) {
        const s = typed.trim();
        if (!s) return { words: '' };
        if (/^(javascript|data|blob|file|vbscript|about|filesystem|view-source)\s*:/i.test(s)) return { bad: true };
        let link = s;
        if (!/^https?:\/\//i.test(s)) {
            if (/^\/(?!\/)/.test(s)) link = own + s;   // a page of this site
            else if (/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}[\p{L}\p{N}-]+(:\d+)?([/?#]\S*)?$/u.test(s) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#]\S*)?$/.test(s)) link = 'https://' + s;
            else return /^[a-z][a-z\d+.-]*:\S/i.test(s) ? { bad: true } : { words: s };
        }
        let u;
        try { u = new URL(link); } catch { return /\s/.test(s) ? { words: s } : { bad: true }; }
        u.username = u.password = '';   // https://bank.com@somebody.else
        if (u.origin !== own) u.protocol = 'https:';
        return { address: u.href };
    }
    const search = (words, engine, lang) => {
        const q = encodeURIComponent(words);
        return engine === 'google' ? 'https://www.google.com/search?q=' + q : engine === 'wiby' ? 'https://wiby.me/?q=' + q : `https://${lang}.wikipedia.org/w/index.php?search=${q}`;
    };
    const isOwn = (address, own) => new URL(address).origin === own;
    /** The address the frame really opens: the archive for a year, the player for a YouTube video. */
    function frameOf(address, year, own) {
        const u = new URL(address), host = u.hostname.replace(/^(www|m|music)\./, '');
        if (u.origin === own || host === 'web.archive.org') return address;
        if (year) return ARCHIVE + year + '/' + address;
        const video = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' ? u.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[1] : '';
        return /^[\w-]{6,20}$/.test(video || '') ? 'https://www.youtube-nocookie.com/embed/' + video : address;
    }
    /** A site known to stay out of other pages. */
    const refuses = (address, year, own) => !isOwn(address, own) && REFUSE.test(new URL(frameOf(address, year, own)).hostname);

    if (typeof module !== 'undefined' && module.exports) { module.exports = { understand, search, frameOf, refuses }; return; }

    // ---------- the page ----------
    const $ = (id) => document.getElementById(id), html = document.documentElement, it = html.lang === 'it', T = (en, ita) => (it ? ita : en);
    const own = location.origin, KEY = 'vb_browser', LIMIT = 40;
    window.vbBrowser = true;   // js/os.js: a desktop may open in here
    let dolls = 0;   // the browsers around this one
    try { for (let w = window; w !== w.parent; w = w.parent) if (w.parent.vbBrowser) dolls++; } catch { /* inside a page of somebody else */ }

    let mine = { marks: [], past: [], engine: 'wiki', closed: {} };
    try { mine = { ...mine, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* not readable: a new browser */ }
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* storage blocked: until the page closes */ } };

    const where = $('br-where'), view = $('br-view'), start = $('br-start'), no = $('br-no'), year = $('br-year'), out = $('br-out'), note = $('br-note'), status = $('br-status');
    /** What was opened, one after the other; null is the start page. */
    const stack = [null];
    let at = 0, now = null, frame = null, inner = 0, innerAhead = 0;

    const say = (which, text) => {   // a line under the bar; closed once, closed for good
        note.hidden = !which || !!mine.closed[which];
        note.dataset.which = which;
        note.firstElementChild.textContent = text || '';
    };
    $('br-note-x').addEventListener('click', () => { if (note.dataset.which !== 'bad') { mine.closed[note.dataset.which] = true; keep(); } note.hidden = true; });

    const arrows = () => { $('br-back').disabled = !at && !inner; $('br-ahead').disabled = at === stack.length - 1 && !innerAhead; };
    const paint = () => {
        arrows();
        $('br-again').disabled = $('br-star').disabled = !now;
        $('br-star').setAttribute('aria-pressed', String(!!now && mine.marks.some((m) => m.address === now.address && m.year === now.year)));
        where.value = now ? now.address : '';
        year.value = now ? now.year : html.classList.contains('retro1999') ? '1999' : '';
        if (now) out.href = now.year ? frameOf(now.address, now.year, own) : now.address; else out.removeAttribute('href');
        for (const [id, list] of [['br-marks', mine.marks], ['br-past', mine.past]]) {
            $(id).hidden = !list.length;
            $(id).querySelector('ul').replaceChildren(...list.map((m) => {
                const li = document.createElement('li'), b = document.createElement('button');
                b.type = 'button';
                b.textContent = m.address.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') + (m.year ? ` (${m.year})` : '');
                b.addEventListener('click', () => open(m.address, m.year));
                li.append(b);
                return li;
            }));
        }
    };
    const wait = (on) => { html.classList.toggle('br-wait', on); status.textContent = on ? T('Opening the page…', 'Apro la pagina…') : now ? T('Done', 'Fatto') : ''; };
    /** A new frame for every address: it leaves nothing in the history of the real browser. */
    const load = () => {
        const f = document.createElement('iframe'), base = history.length;
        let first = true;
        inner = innerAhead = 0;
        f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');   // no allow-top-navigation: a site cannot take the desktop away
        f.src = frameOf(now.address, now.year, own);
        f.referrerPolicy = f.src.startsWith('https://www.youtube-nocookie.com/') ? 'strict-origin' : 'no-referrer';   // without the name of this site the player answers "error 153"
        f.title = T('The page you opened', 'La pagina che hai aperto');
        f.addEventListener('load', () => {
            if (f !== frame) return;
            wait(false);
            if (isOwn(now.address, own)) try { where.value = f.contentWindow.location.href; } catch { /* it went to another site */ }
            if (first) { first = false; return; }
            if (f.vbStep) { f.vbStep = false; return; }
            if (history.length - base <= inner) return;   // a page that sent on by itself: nothing to go back to
            inner++; innerAhead = 0;
            arrows();
            if (!isOwn(now.address, own)) say('links', T('You followed a link: the address above is still the one of the page you opened. This page cannot see where the links of another site lead.', 'Hai seguito un link: qui sopra resta l’indirizzo della pagina che avevi aperto. Da qui non si può vedere dove portano i link di un altro sito.'));
        });
        wait(true);
        frame?.remove();
        frame = f;
        view.append(f);
    };
    /** Shows stack[at]: the start page, a site, or why it cannot be shown. */
    const show = () => {
        now = stack[at];
        const deep = !!now && dolls >= 3 && isOwn(now.address, own), shut = !!now && !deep && refuses(now.address, now.year, own);
        start.hidden = !!now; no.hidden = !deep && !shut; view.hidden = !now || deep || shut;
        inner = innerAhead = 0;
        say('');
        if (view.hidden) { frame?.remove(); frame = null; wait(false); if (now) status.textContent = ''; }
        if (deep || shut) {
            no.querySelector('h2').textContent = deep ? T('This is the smallest doll', 'Questa è la bambolina più piccola') : new URL(now.address).hostname.replace(/^www\./, '');
            no.querySelector('p').textContent = deep ? T('There are already three browsers around this one: another desktop would not fit.', 'Ci sono già tre browser intorno a questo: un altro desktop non ci sta.')
                : T('This site does not let itself be opened inside another page. It is its choice, there is nothing wrong.', 'Questo sito non si lascia aprire dentro un’altra pagina. È una sua scelta, non c’è niente di rotto.');
            no.querySelector('a').href = now.address;
            $('br-old').hidden = deep;
        } else if (now) {
            load();
            if (now.year) say('archive', T('The pages of the past come from the Internet Archive and take a while. If you read “429 Too Many Requests”, it asks you to wait a few minutes: then press Reload.', 'Le pagine del passato arrivano da Internet Archive e ci mettono un po’. Se leggi «429 Too Many Requests», ti chiede di aspettare qualche minuto: poi premi Ricarica.'));
            else if (!isOwn(now.address, own)) say('empty', T('If the page stays empty, the site does not let itself be opened in here: use the arrow to open it in a new tab.', 'Se la pagina resta vuota, il sito non si lascia aprire qui dentro: usa la freccia per aprirlo in una nuova scheda.'));
        }
        paint();
    };
    const open = (address, y = '') => {
        const u = new URL(address, own);
        if (u.origin === own && u.pathname === '/desktop.php' && dolls < 3) u.search = '?doll=' + (dolls + 1);   // a browser never puts the same address three times one inside the other
        stack.splice(at + 1, stack.length, { address: u.href, year: u.origin === own ? '' : y });
        at++;
        mine.past = [stack[at], ...mine.past.filter((m) => m.address !== u.href || m.year !== stack[at].year)].slice(0, LIMIT);
        keep();
        show();
    };

    $('br-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const r = understand(where.value, own);
        if (r.bad) { say('bad', T('This address cannot be opened here: only web addresses.', 'Questo indirizzo qui non si può aprire: solo indirizzi del web.')); return; }
        if (r.address) { open(r.address, year.value); where.blur(); return; }
        if (!r.words) { home(); return; }
        const s = search(r.words, mine.engine, $('br').dataset.wiki);
        if (mine.engine === 'google') window.open(s, '_blank', 'noopener,noreferrer'); else { open(s); where.blur(); }   // no year: the results of a search are not in the archive
    });
    const home = () => { if (!now) { paint(); return; } stack.splice(at + 1, stack.length, null); at++; show(); };
    $('br-home').addEventListener('click', home);
    $('br-back').addEventListener('click', () => {
        if (inner) { inner--; innerAhead++; frame.vbStep = true; history.back(); arrows(); return; }   // inside the site: the real history knows the way
        at--; show();
    });
    $('br-ahead').addEventListener('click', () => {
        if (innerAhead) { innerAhead--; inner++; frame.vbStep = true; history.forward(); arrows(); return; }
        at++; show();
    });
    $('br-again').addEventListener('click', show);
    $('br-star').addEventListener('click', () => {
        const i = mine.marks.findIndex((m) => m.address === now.address && m.year === now.year);
        if (i < 0) mine.marks.push(now); else mine.marks.splice(i, 1);
        keep(); paint();
    });
    // an address typed and not opened yet: the year is for that one, not for the page behind it
    year.addEventListener('change', () => { if (where.value.trim() && where.value !== (now?.address ?? '')) $('br-form').requestSubmit(); else if (now && !isOwn(now.address, own)) open(now.address, year.value); });
    $('br-old').addEventListener('click', () => open(now.address, html.classList.contains('retro1999') ? '1999' : '2005'));
    const engine = $('br-engine');
    engine.value = mine.engine;
    engine.addEventListener('change', () => { mine.engine = engine.value; keep(); });
    $('br-forget').addEventListener('click', () => { mine.past = []; keep(); paint(); where.focus(); });
    start.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) open(b.dataset.go, b.dataset.year); });
    where.addEventListener('focus', () => where.select());
    let style = html.classList.contains('retro1999');
    new MutationObserver(() => { const s = html.classList.contains('retro1999'); if (s !== style) { style = s; if (!now) paint(); } }).observe(html, { attributes: true, attributeFilter: ['class'] });
    paint();
})(typeof window !== 'undefined' ? window : globalThis);
