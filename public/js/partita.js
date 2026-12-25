// js/partita.js — one match by turns (pages/partita.php): asks api/partite.php for the board and lets js/tavolo/game.js, the screen of the "Table for two", draw it.
(() => {
    'use strict';
    const lang = document.documentElement.lang, T = (en, it) => (lang === 'it' ? it : en);
    const id = Number(new URLSearchParams(location.search).get('id')), API = '../api/partite.php';
    const box = document.getElementById('board'), msg = document.getElementById('msg');
    const t = (k, v) => SpiaI18n.t(lang, k, v);
    let match = null;

    function h(tag, attrs, ...kids) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs || {})) {
            if (v === null || v === undefined || v === false) continue;
            if (typeof v === 'function') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : String(v));
        }
        el.append(...kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
        return el;
    }
    const FAILED = T('That did not work: try again.', 'Non ha funzionato: riprova.');
    const ERRORS = {   // the codes of api/partite.php; after a move that came too late the board is asked again and says it all
        bad_move: t('err_bad_move'), not_your_turn: T('It is not your turn any more.', 'Non tocca più a te.'), gone: T('This match is already over.', 'Questa partita è già finita.'),
        refused: T('You cannot challenge this person.', 'Non puoi sfidare questa persona.'), too_many: T('You have too many matches open: finish one first.', 'Hai troppe partite aperte: prima finiscine una.'),
        slow_down: T('Too fast: try again in a while.', 'Troppo veloce: riprova tra un po’.'), restricted: T('Your account cannot do this now.', 'Il tuo account ora non può farlo.'),
        already: T('You already sent this challenge: it waits for an answer.', 'Hai già mandato questa sfida: aspetta la risposta.'),
    };
    const say = (text) => { msg.textContent = text; };
    const offline = () => { core.netOk = false; draw(); };

    async function send(action, body) {
        let r;
        try { r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, id, move: body.move }) })).json(); } catch (e) { offline(); return; }
        core.netOk = true;
        if (r.success) { say(''); take(r.match); } else { say(ERRORS[r.code] || FAILED); poll(true); }
    }

    const ask = document.getElementById('ask');
    const core = {
        state: null, ui: {}, netOk: true, t, h, run: send,
        pname: (pid) => match.game.names[match.game.seats.indexOf(pid)],
        vibrate: (ms) => { if (navigator.vibrate) navigator.vibrate(ms); },
        scheduleRender: () => draw(),
        askConfirm(text, ok, fn) {
            ask.querySelector('p').textContent = text;
            ask.querySelector('[value=yes]').textContent = ok;
            ask.onclose = () => { if (ask.returnValue === 'yes') fn(); ask.returnValue = ''; };
            ask.showModal();
        },
    };
    const game = TavoloGame.init(core);

    function draw() {
        if (!match) return;
        const focus = document.activeElement && document.activeElement.id;
        const over = match.status === 'ended';
        const until = over || !match.lost_at ? null : h('p', { class: 'small center' }, (match.my_turn ? T('You have until ', 'Hai tempo fino a ') : T('They have until ', 'Ha tempo fino a '))
            + new Date(match.lost_at * 1000).toLocaleString(lang, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.');
        box.replaceChildren(over ? game.resultCard() : game.playView(), ...[until, over ? h('div', { class: 'tv-row' },
            h('button', { class: 'btn primary', type: 'button', onclick: again }, t('tv_new_match')), h('a', { class: 'btn', href: 'partite.php' }, T('All your matches', 'Tutte le partite'))) : null].filter(Boolean));
        const same = focus && document.getElementById(focus);   // the arrows go on from the same square
        if (same) same.focus();
    }
    function take(m) {
        if (match && m.version < match.version) return;
        match = m;
        core.state = { tavolo: m.game, is_host: false, devices: [{ online: true, players: m.game.seats }] };   // two people who are not here together: "offline" would say nothing
        document.title = (m.my_turn ? '● ' : '') + t('tv_k_' + m.kind) + T(' with ', ' con ') + m.opponent;
        document.getElementById('title').textContent = t('tv_k_' + m.kind);
        draw();
    }
    async function again() {
        let r;
        try { r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'new', kind: match.kind, to: match.opponent }) })).json(); } catch (e) { r = {}; }
        if (r.success && r.match.status === 'play') location.href = 'partita.php?id=' + r.match.id;
        else say(r.success ? T('Challenge sent: we tell you when they accept.', 'Sfida mandata: ti avvisiamo quando accetta.') : (ERRORS[r.code] || FAILED));
    }
    let asking = false;
    async function poll(whole) {
        if (asking || document.hidden || (match && match.status === 'ended')) return;
        asking = true;
        try {
            const r = await (await fetch(`${API}?action=match&id=${id}${match && !whole ? '&v=' + match.version : ''}`, { cache: 'no-store' })).json();
            const back = !core.netOk;
            core.netOk = true;
            if (r.match && r.match.kind === 'scacchi') location.replace('scacchiera.html#match-' + id);   // chess has a page of its own
            else if (r.match && r.match.game) take(r.match);
            else if (r.match || r.code === 'gone') location.replace('partite.php');   // still a challenge, or it is no longer there
            else if (back) draw();
        } catch (e) { if (core.netOk) offline(); }
        asking = false;
    }
    poll();
    setInterval(() => poll(), 4000);
    document.addEventListener('visibilitychange', () => poll());
})();
