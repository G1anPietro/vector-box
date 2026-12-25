// js/partite.js — the list of the matches by turns (pages/partite.php): whose turn it is, the challenges, a new one by name or by link (api/partite.php).
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it', T = (en, italian) => (it ? italian : en);
    const API = '../api/partite.php', $ = (q) => document.querySelector(q);
    const NAMES = { tris: T('Tic-tac-toe', 'Tris'), forza4: T('Connect Four', 'Forza 4'), memory: 'Memory', dama: T('Draughts', 'Dama'), scacchi: T('Chess', 'Scacchi') };
    const ERRORS = {
        gone: T('This challenge is no longer there.', 'Questa sfida non c’è più.'), no_user: T('Nobody has this name.', 'Nessuno ha questo nome.'),
        yourself: T('That is you: write the name of a friend.', 'Sei tu: scrivi il nome di un amico.'), refused: T('You cannot challenge this person.', 'Non puoi sfidare questa persona.'),
        too_many: T('You have too many matches open: finish one first.', 'Hai troppe partite aperte: prima finiscine una.'), already: T('You already sent this challenge: it waits for an answer.', 'Hai già mandato questa sfida: aspetta la risposta.'),
        slow_down: T('Too many challenges: try again later.', 'Troppe sfide: riprova più tardi.'), restricted: T('Your account cannot do this now.', 'Il tuo account ora non può farlo.'),
    };
    const code = new URLSearchParams(location.search).get('sfida');
    // whoever has no account yet comes back here after the log in: the invitation waits in this tab
    const kept = (v) => { try { if (v === undefined) { const x = sessionStorage.getItem('vb_sfida'); sessionStorage.removeItem('vb_sfida'); return x; } sessionStorage.setItem('vb_sfida', v); } catch (e) { /* private window */ } return null; };
    if (!$('#new')) { if (code) kept(code); return; }

    const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null)); return e; };
    const say = (text, bad) => { const p = $('#msg'); p.textContent = text; p.classList.toggle('bad', !!bad); };
    async function call(body) {
        let r;
        try { r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(); } catch (e) { r = { code: 'offline' }; }
        if (r.success) return r;
        say(ERRORS[r.code] || T('That did not work: check the network and try again.', 'Non ha funzionato: controlla la rete e riprova.'), true);
        return null;
    }
    const open = (id) => { location.href = 'partita.php?id=' + id; };
    const ago = (t) => {
        const min = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)), f = new Intl.RelativeTimeFormat(it ? 'it' : 'en', { numeric: 'auto' });
        return min < 60 ? f.format(-min, 'minute') : min < 1440 ? f.format(-Math.round(min / 60), 'hour') : f.format(-Math.round(min / 1440), 'day');
    };
    const left = (t) => {
        const h = Math.max(0, Math.round((t - Date.now() / 1000) / 3600));
        return h < 48 ? T(h === 1 ? '1 hour left' : `${h} hours left`, h === 1 ? 'resta 1 ora' : `restano ${h} ore`) : T(`${Math.round(h / 24)} days left`, `restano ${Math.round(h / 24)} giorni`);
    };
    const link = (c) => location.origin + location.pathname + '?sfida=' + c;
    async function share(m) {
        const url = link(m.code), text = T('I challenge you to ', 'Ti sfido a ') + NAMES[m.kind];
        try {
            if (navigator.share) { await navigator.share({ title: 'Talvera', text, url }); return; }
            await navigator.clipboard.writeText(url);
            say(T('Link copied: send it to who you want to play with.', 'Link copiato: mandalo a chi vuoi sfidare.'));
        } catch (e) { if (e.name !== 'AbortError') say(url); }
    }

    function row(m) {
        const who = m.opponent, act = [];
        let info;
        const btn = (text, quiet, fn) => el('button', { type: 'button', className: quiet ? 'btn quiet' : 'btn', textContent: text, onclick: fn });
        const drop = async () => { if (await call({ action: 'drop', id: m.id })) load(); };
        if (m.status === 'wait' && m.mine) {
            info = m.code ? T('open link', 'link aperto') : T('waiting for an answer, ', 'aspetta la risposta, ') + ago(m.moved_at);
            if (m.code) act.push(btn(T('Send the link', 'Manda il link'), false, () => share(m)));
            act.push(btn(T('Take back', 'Ritira'), true, drop));
        } else if (m.status === 'wait') {
            info = ago(m.moved_at);
            act.push(btn(T('Play', 'Gioca'), false, async () => { const r = await call({ action: 'accept', id: m.id }); if (r) open(m.id); else load(); }), btn(T('No, thanks', 'No, grazie'), true, drop));
        } else if (m.status === 'play') info = m.my_turn ? left(m.lost_at) : T('last move ', 'ultima mossa ') + ago(m.moved_at);
        else {
            info = m.won === null ? T('a draw', 'pareggio') : m.won ? T('you won', 'hai vinto') : T('you lost', 'hai perso');
            act.push(btn(T('Again', 'Rivincita'), true, async () => { const r = await call({ action: 'new', kind: m.kind, to: who }); if (!r) return; if (r.match.status === 'play') open(r.match.id); else { say(T('Challenge sent to ', 'Sfida mandata a ') + who + '.'); load(); } }));
        }
        const text = [el('img', { src: `../assets/${m.kind}/icon.svg?v=1`, alt: '', width: 44, height: 44 }), el('span', {}, el('b', { textContent: who ? NAMES[m.kind] + T(' with ', ' con ') + who : NAMES[m.kind] }), el('small', { textContent: info }))];
        return el('li', {}, m.status === 'wait' ? el('div', { className: 'what' }, ...text) : el('a', { className: 'what', href: 'partita.php?id=' + m.id }, ...text), act.length ? el('div', { className: 'acts' }, ...act) : null);
    }

    async function load() {
        let r;
        try { r = await (await fetch(API + '?action=list', { cache: 'no-store' })).json(); } catch (e) { return; }
        if (!r.success) return;
        const put = (id, list) => { const box = $('#' + id); box.hidden = !list.length; box.querySelector('ul').replaceChildren(...list.map(row)); };
        const of = (f) => r.matches.filter(f);
        put('turn', of((m) => m.my_turn));
        put('asked', of((m) => m.status === 'wait' && !m.mine));
        put('waiting', of((m) => (m.status === 'play' && !m.my_turn) || (m.status === 'wait' && m.mine)));
        put('ended', of((m) => m.status === 'ended'));
    }

    const form = $('#new');
    let timer;
    form.to.addEventListener('input', () => {   // the names that start like this
        clearTimeout(timer);
        const q = form.to.value.trim();
        if (q.length < 2) return;
        timer = setTimeout(async () => {
            try {
                const r = await (await fetch('../api/dm.php?action=users&q=' + encodeURIComponent(q))).json();
                $('#names').replaceChildren(...(r.users || []).map((u) => el('option', { value: u.username })));
            } catch (e) { /* no suggestions */ }
        }, 300);
    });
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const byLink = e.submitter && e.submitter.name === 'link', to = form.to.value.trim();
        if (!byLink && !to) { say(T('Write the name of your friend, or make a link.', 'Scrivi il nome del tuo amico, oppure crea un link.'), true); form.to.focus(); return; }
        const r = await call({ action: 'new', kind: form.kind.value, to: byLink ? null : to });
        if (!r) return;
        if (r.match.status === 'play') { open(r.match.id); return; }
        await load();
        if (byLink) share(r.match);
        else { say(T('Challenge sent to ', 'Sfida mandata a ') + r.match.opponent + '.'); form.to.value = ''; }
    });

    async function invited(c) {
        history.replaceState(null, '', location.pathname);
        let r;
        try { r = await (await fetch(API + '?action=invite&code=' + encodeURIComponent(c))).json(); } catch (e) { return; }
        if (!r.success) { say(ERRORS.gone, true); return; }
        if (r.mine) { say(T('This is your own link: send it to a friend.', 'Questo link è tuo: mandalo a un amico.')); return; }
        const box = $('#invite');
        box.hidden = false;
        box.querySelector('h2').textContent = r.from + T(' challenges you to ', ' ti sfida a ') + NAMES[r.kind];
        box.querySelector('button').addEventListener('click', async () => { const x = await call({ action: 'accept', code: c }); if (x) open(x.match.id); });
    }
    const c = code || kept();
    if (c) invited(c);
    load();
    setInterval(() => { if (!document.hidden) load(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
})();
