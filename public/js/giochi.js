// js/giochi.js — pages/giochi.php. Start page: "I have a code", keep playing (favourites + recently opened), search in the A-Z list.
// The two shelves (?g=friends, ?g=solo): how many of you, only one phone, search, favourites, "pick for me".
// Every game is already in the page without this script; what it remembers stays on this phone (localStorage).
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it';
    const $ = (id) => document.getElementById(id);
    const cells = [...document.querySelectorAll('.group[data-kind] .cell, #az li')];   // what the search and the filters act on
    if (!cells.length) return;
    const store = {
        get(k) { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    };
    let favs = store.get('vb_game_favs'), recent = store.get('vb_game_recent');
    const state = { q: '', n: 0, one: false };

    $('tools').hidden = false;
    $('tools').addEventListener('submit', (e) => e.preventDefault());   // Enter in the search box must not reload the page
    document.querySelectorAll('.fav').forEach((b) => { b.hidden = false; });

    const matches = (c) => {
        if (state.one && c.dataset.one !== '1') return false;
        if (state.n && !(state.n >= +c.dataset.min && state.n <= +c.dataset.max)) return false;
        if (state.q && !c.dataset.name.includes(state.q)) return false;
        return true;
    };

    // Start page: favourites, then recently opened, as rows copied from the A-Z list.
    function mineShelf() {
        if (!$('mine')) return;
        const ids = [...favs, ...recent.filter((r) => !favs.includes(r))];
        const rows = ids.map((id) => cells.find((c) => c.dataset.id === id)).filter(Boolean).slice(0, 8);
        $('mine').querySelector('ul').replaceChildren(...rows.map((c) => { const r = c.cloneNode(true); r.classList.remove('hide'); return r; }));
        $('mine').hidden = !rows.length;
    }
    function paintFavs() {
        document.querySelectorAll('.cell').forEach((c) => {   // (the A-Z rows have no star)
            const on = favs.includes(c.dataset.id), b = c.querySelector('.fav');
            b.setAttribute('aria-pressed', String(on));
            b.textContent = on ? '★' : '☆';
            b.setAttribute('aria-label', (on ? (it ? 'Togli dai preferiti: ' : 'Remove from favourites: ') : (it ? 'Aggiungi ai preferiti: ' : 'Add to favourites: ')) + b.dataset.label);
        });
    }
    function apply() {
        let shown = 0;
        cells.forEach((c) => { const ok = matches(c); c.classList.toggle('hide', !ok); if (ok) shown++; });
        document.querySelectorAll('section.group[data-kind]').forEach((s) => { s.hidden = !s.querySelector('.cell:not(.hide)'); document.querySelector(`.kinds a[href="#${s.id}"]`).hidden = s.hidden; });
        $('none').hidden = shown > 0;
    }

    document.addEventListener('click', (e) => {
        const fav = e.target.closest('.fav');
        if (fav) {
            const id = fav.closest('.cell').dataset.id;
            favs = favs.includes(id) ? favs.filter((x) => x !== id) : [id, ...favs].slice(0, 20);
            store.set('vb_game_favs', favs); mineShelf(); paintFavs(); return;
        }
        const box = e.target.closest('a.box, .az a');
        if (box) {   // remembered when opened; the page then changes, so no re-render
            const id = box.closest('[data-id]').dataset.id;
            store.set('vb_game_recent', [id, ...recent.filter((x) => x !== id)].slice(0, 6));
        }
    });
    $('q').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); apply(); });
    if ($('n')) $('n').addEventListener('input', (e) => { state.n = Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0)); apply(); });
    document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {   // below 1 = any number again
        const n = Math.min(20, state.n + Number(b.dataset.step));
        $('n').value = n > 0 ? n : '';
        $('n').dispatchEvent(new Event('input'));
    }));
    if ($('one')) $('one').addEventListener('click', () => { state.one = !state.one; $('one').setAttribute('aria-pressed', String(state.one)); apply(); });

    // "I have a code": the server says which game the room is, and that page finds the phone already inside (same keys as js/spia/app.js).
    if ($('code')) $('code').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('code').querySelector('button'), msg = $('code-msg');
        btn.disabled = true; msg.textContent = '';
        try {
            const r = await fetch('../api/spia.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'join', code: $('room').value }) });
            const d = await r.json();
            if (d.success) {
                localStorage.setItem(d.game + '_token', JSON.stringify(d.token));
                localStorage.setItem(d.game + '_mode', '"online"');
                localStorage.removeItem(d.game + '_state');   // the copy of an older room
                location.href = d.game + '.html';
                return;
            }
            msg.textContent = { room_not_found: it ? 'Nessuna stanza con questo codice: ricontrolla le 4 lettere.' : 'No room with this code: check the 4 letters.',
                room_full: it ? 'La stanza è piena.' : 'The room is full.',
                slow_down: it ? 'Troppi tentativi: aspetta qualche minuto.' : 'Too many tries: wait a few minutes.' }[d.error] || (it ? 'Non riesco a entrare: riprova.' : 'Could not join: try again.');
        } catch (err) { msg.textContent = it ? 'Niente connessione: riprova.' : 'No connection: try again.'; }
        btn.disabled = false;
    });
    if ($('surprise')) $('surprise').addEventListener('click', () => {
        const pool = cells.filter(matches);
        const pick = $('pick');
        pick.replaceChildren();
        if (!pool.length) { pick.textContent = it ? 'Nessun gioco con questi filtri.' : 'No game with these filters.'; return; }
        const c = pool[Math.floor(Math.random() * pool.length)];
        const a = document.createElement('a');
        a.href = c.querySelector('a.box').getAttribute('href');
        a.textContent = c.querySelector('.name').textContent;
        pick.append(it ? 'Prova: ' : 'Try: ', a);
        c.classList.add('glow'); setTimeout(() => c.classList.remove('glow'), 2500);
        c.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    // A long single word in a name (e.g. UNDERCOVER with wide letter spacing) must not run out of its box: shrink that name until it fits.
    function fitNames() {
        document.querySelectorAll('.box .name').forEach((n) => {
            n.style.fontSize = '';
            let size = parseFloat(getComputedStyle(n).fontSize);
            const room = n.parentElement.clientHeight || Infinity;   // (on a phone the lid is not a box of its own) the name may use the height of its lid
            while ((n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > room) && size > 14) { size -= 1; n.style.fontSize = size + 'px'; }
        });
    }
    fitNames();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitNames);
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fitNames, 120); });
    mineShelf(); paintFavs();

    // Without internet only the games already saved on this phone open (js/offline.js): the others are dimmed.
    if (!navigator.onLine && window.caches) (async () => {
        const saved = new Set((await (await caches.open('vb-giochi-1')).keys()).map((r) => new URL(r.url).pathname));
        document.querySelectorAll('a.box, .az a').forEach((a) => { if (!saved.has(a.pathname)) a.style.opacity = '0.3'; });
        const p = document.createElement('p'); p.className = 'lead'; p.setAttribute('role', 'status');
        p.textContent = it ? 'Sei senza internet: si aprono i giochi non sbiaditi.' : 'You are offline: the games that are not dimmed will open.';
        document.querySelector('h1').after(p);
    })();
})();
