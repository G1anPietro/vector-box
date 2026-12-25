// public/js/poker.js — the poker page (pages/poker.php): lobby, table, leaderboard. Server: api/poker.php, api/poker_leaderboard.php.
// Every text from a user (names, room ids) goes in with textContent; csrf.js adds the token to the POSTs.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id);
    if (!$('pk-lobby')) return;
    let T = {};
    try { T = JSON.parse($('pk-i18n').textContent); } catch (e) { /* the texts fall back to the keys */ }
    const t = (k) => T[k] || k;

    let room = null;            // id of the room we are in
    let leaving = false;        // page hidden/closing: an aborted poll is not an error
    let busy = false;
    let shareKey = '';
    window.addEventListener('pagehide', () => { leaving = true; });

    const el = (tag, cls, text) => {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
    };
    const say = (msg) => { $('pk-msg').textContent = $('pk-note').textContent = msg || ''; };   // in the lobby or at the table: the one that is shown
    const errText = (d) => (T.err && T.err[d.error]) || d.error || t('fail');
    /** The server writes the result in English: said again in the language of the page. */
    const winnerText = (msg) => {
        const f = (k, o) => t(k).replace(/\{(\w)\}/g, (x, c) => o[c]), hand = (h) => (T.hands && T.hands[h.toLowerCase()]) || h;
        let m = /^(\S+) won (\d+) CR \(/.exec(msg);
        if (m) return f(m[2] === '0' ? 'w_zero' : 'w_fold', { w: m[1], n: m[2] });
        m = /^SPLIT POT (\d+) CR \((.+)\) WITH A (.+)!$/.exec(msg);
        if (m) return f('w_split', { w: m[2], n: m[1], h: hand(m[3]) });
        m = /^(\S+) WON (\d+) CR WITH A (.+)!$/.exec(msg);
        return m ? f('w_hand', { w: m[1], n: m[2], h: hand(m[3]) }) : msg;
    };

    const api = async (action, fields) => {
        const q = `../api/poker.php?action=${action}&table_id=${encodeURIComponent(room || 'general')}`;
        const opts = { credentials: 'same-origin' };
        if (fields) { opts.method = 'POST'; opts.body = new URLSearchParams(fields); }
        const res = await fetch(q, opts);
        let data = null;
        try { data = await res.json(); } catch (e) { /* not JSON */ }
        return { status: res.status, data: data || { success: false } };
    };

    // ---- cards ---------------------------------------------------------------
    const SUITS = { h: ['♥', 'red'], d: ['♦', 'red'], c: ['♣', 'blk'], s: ['♠', 'blk'] };
    const card = (c) => {
        const n = el('span', 'pk-card');
        if (!c || c === '??') { n.classList.add('back'); n.setAttribute('role', 'img'); n.setAttribute('aria-label', t('covered')); return n; }
        const [sym, color] = SUITS[c.slice(-1).toLowerCase()] || ['?', 'blk'];
        n.classList.add(color);
        n.append(el('span', '', c.slice(0, -1).toUpperCase()), el('span', '', sym));
        return n;
    };

    // ---- lobby ---------------------------------------------------------------
    const loadRooms = async () => {
        const list = $('pk-rooms');
        try {
            const res = await fetch('../api/poker.php?action=rooms', { credentials: 'same-origin' });
            const d = await res.json();
            if (!d.success) return;
            list.replaceChildren();
            if (!d.rooms.length) list.append(el('li', 'pk-dim', t('norooms')));
            d.rooms.forEach((r) => {
                const li = el('li', 'pk-roomrow');
                li.append(el('span', 'pk-roomname', '#' + r.id),
                    el('span', 'pk-dim', `${r.humans}/${r.max_players} ${t('players')} · ${r.bots} ${t('bots')}`));
                const b = el('button', '', t('join'));
                b.type = 'button';
                b.addEventListener('click', () => enter(r.id));
                li.append(b);
                list.append(li);
            });
        } catch (e) { if (!leaving) console.error(e); }
    };

    const renderBoard = (d) => {
        const box = $('pk-board');
        box.replaceChildren();
        const table = el('table', 'pk-lb');
        const head = el('tr');
        ['#', t('player'), t('won'), 'WIN%', t('crwon')].forEach((x) => head.append(el('th', '', x)));
        table.append(head);
        const row = (r, me) => {
            const tr = el('tr', me ? 'me' : '');
            [r.rank, r.username, `${r.hands_won}/${r.hands_played}`, `${r.win_rate}%`, r.chips_won].forEach((x) => tr.append(el('td', '', String(x))));
            const who = el('a', '', r.username);
            who.href = 'profilo.php?u=' + encodeURIComponent(r.username);
            tr.children[1].replaceChildren(who);
            table.append(tr);
        };
        d.top.forEach((r) => row(r, d.me && r.username === d.me.username));
        if (d.me && !d.top.some((r) => r.username === d.me.username)) row(d.me, true);
        box.append(table);
        if (!d.top.length) box.append(el('p', 'pk-dim', t('nohands')));
        if (d.me) box.append(el('p', 'pk-dim', `${t('biggest')}: ${d.me.biggest_pot}`));
        else box.append(el('p', 'pk-dim', t('guestnote')));
    };
    const loadBoard = async () => {
        try {
            const d = await (await fetch('../api/poker_leaderboard.php', { credentials: 'same-origin' })).json();
            if (d.success) renderBoard(d); else $('pk-board').textContent = t('lbfail');
        } catch (e) { $('pk-board').textContent = t('lbfail'); }
    };

    // ---- entering and leaving a room -----------------------------------------
    const show = (inGame) => { $('pk-lobby').hidden = inGame; $('pk-game').hidden = !inGame; };
    let seated = false;
    const sit = async () => {
        const j = await api('join', {});
        // a full table is still worth watching, but sitting failed: say so
        if (!j.data.success) say(errText(j.data));
    };
    const enter = async (target) => {
        say('');
        room = target;
        const st = await api('state');
        if (!st.data.success) { room = null; say(st.status === 404 ? t('notfound') : t('fail')); return; }
        room = st.data.table.id;
        await sit();
        shareKey = st.data.table.room_code || room;   // a private room is shared by its code, never by its id
        history.replaceState(null, '', '?room=' + encodeURIComponent(shareKey));
        show(true);
        poll();
    };
    const exit = async () => {
        if (room) await api('leave', {});
        room = null; seated = false;
        history.replaceState(null, '', location.pathname);
        show(false);
        loadRooms(); loadBoard();
    };

    let stage = '';
    // ---- table ---------------------------------------------------------------
    const draw = (d) => {
        const tb = d.table, me = d.players.find((p) => p.username === d.you && !p.is_bot);
        $('pk-title').textContent = `${t('room')} #${tb.id}` + (tb.room_code ? ` · ${t('code')}: ${tb.room_code}` : '') + ` · ${t(tb.game_stage)}`;
        $('pk-pot').textContent = tb.pot;
        if (me && !/^guest_/.test(d.you) && stage && stage !== 'SHOWDOWN' && tb.game_stage === 'SHOWDOWN') import('/js/traguardi.js').then((m) => m.check()).catch(() => {});   // the hand is over
        stage = tb.game_stage;
        const w = $('pk-winner');
        w.hidden = !tb.last_winner_msg;
        const won = tb.last_winner_msg ? winnerText(tb.last_winner_msg) : '';
        if (w.textContent !== won) w.textContent = won;

        const com = $('pk-community');
        com.replaceChildren();
        if (tb.community_cards && tb.community_cards.length) tb.community_cards.forEach((c) => com.append(card(c)));
        else com.append(el('span', 'pk-dim', t('nocards')));

        const live = tb.game_stage !== 'WAITING' && tb.game_stage !== 'SHOWDOWN';
        const seats = $('pk-seats');
        seats.replaceChildren();
        if (!d.players.length) seats.append(el('p', 'pk-dim', t('empty')));
        d.players.forEach((p) => {
            const turn = live && p.seat === tb.current_turn_seat && !p.is_folded;
            const box = el('div', 'pk-seat' + (turn ? ' turn' : '') + (p.is_folded ? ' folded' : '') + (p === me ? ' mine' : ''));
            const head = el('div', 'pk-seathead');
            const name = el('span', 'pk-name', p.username);
            if (p.is_bot) name.append(el('small', '', ' ' + t('bot')));
            if (p === me) name.append(el('small', '', ' (' + t('you') + ')'));
            if (p.is_folded) name.append(el('small', '', ' · ' + t('folded')));
            head.append(name, el('span', 'pk-chips', String(Number(p.chips) || 0) + (live && p.current_bet ? ` (+${p.current_bet})` : '')));
            const row = el('div', 'pk-cards');
            (p.hole_cards || []).forEach((c) => row.append(card(c)));
            box.append(head, row);
            seats.append(box);
        });

        const myTurn = !!me && live && me.seat === tb.current_turn_seat && !me.is_folded;
        $('pk-turn').textContent = !me ? '' : live && me.is_folded && !(me.hole_cards || []).length ? t('nexthand') : (myTurn ? t('yourturn') : (live ? t('waitturn').replace('{w}', () => (d.players.find((p) => p.seat === tb.current_turn_seat) || {}).username || '…') : ''));
        ['pk-fold', 'pk-call'].forEach((id) => { $(id).disabled = !myTurn; });
        const most = Math.min(...d.players.filter((p) => !p.is_folded).map((p) => p.chips + p.current_bet)) - tb.current_bet;   // the smallest stack is the limit (pokerCap)
        $('pk-raise').disabled = $('pk-bet').disabled = !myTurn || most <= 0;
        const toCall = me && live ? Math.max(0, Math.min(me.chips, tb.current_bet - me.current_bet)) : 0;
        $('pk-call').textContent = toCall > 0 ? `${t('callword')} ${toCall}` : t('checkword');
        $('pk-deal').disabled = !me || live;
        if (pressed && document.activeElement === document.body) {     // the button that was pressed went off for a moment: the keyboard finds its place again
            const b = [pressed, $('pk-call'), $('pk-deal')].find((x) => !x.disabled);
            if (b) b.focus({ preventScroll: true });
        }
    };

    const BUTTONS = ['pk-deal', 'pk-fold', 'pk-call', 'pk-raise'];
    let pressed = null;         // the last button used at the table
    let turnNo = 0;             // changes with every action: a state asked before it is old
    let wasHidden = false;
    document.addEventListener('visibilitychange', () => { if (document.hidden) wasHidden = true; });
    let offline = false, acting = false;
    const poll = async () => {
        if (!room || busy) return;
        busy = true;
        const asked = turnNo;
        try {
            const r = await api('state');
            if (offline) { offline = false; say(''); }
            if (asked !== turnNo) { /* something was played meanwhile: ask again below */ }
            else if (r.data.success) {
                draw(r.data);
                const here = r.data.players.some((p) => p.username === r.data.you && !p.is_bot);
                if (seated && !here && wasHidden) await sit();   // the seat was given up while the tab was hidden: sit down again (not when I left from another window)
                wasHidden = document.hidden;
                seated = here;
            }
            else if (r.status === 404) { room = null; show(false); }
        } catch (e) { if (!leaving) { offline = true; say(t('offline')); } }
        busy = false;
        if (asked !== turnNo && !acting) poll();
    };

    const act = async (action, fields) => {
        if (acting) return;
        acting = true; turnNo++;
        if (BUTTONS.includes(document.activeElement.id)) pressed = document.activeElement;
        BUTTONS.forEach((id) => { $(id).disabled = true; });
        say('');
        try {   // at least 400 ms: the second tap of a double tap must not play the next street
            const [r] = await Promise.all([api(action, fields), new Promise((ok) => setTimeout(ok, 400))]);
            if (!r.data.success) say(errText(r.data));
        } catch (e) { offline = true; say(t('offline')); }
        acting = false; turnNo++;
        poll();
    };
    $('pk-deal').addEventListener('click', () => act('deal', {}));
    $('pk-fold').addEventListener('click', () => act('play', { user_action: 'fold' }));
    $('pk-call').addEventListener('click', () => act('play', { user_action: 'call' }));
    $('pk-raise').addEventListener('click', () => act('play', { user_action: 'raise', raise_amount: $('pk-bet').value || '40' }));
    $('pk-leave').addEventListener('click', exit);
    $('pk-share').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(location.origin + location.pathname + '?room=' + encodeURIComponent(shareKey)); say(t('copied')); } catch (e) { /* no clipboard */ }
    });

    $('pk-join-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = $('pk-join-code').value.trim();
        if (v) enter(v);
    });
    $('pk-create-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        say('');
        const fields = { room_name: $('pk-create-name').value.trim(), bot_count: $('pk-create-bots').value };
        if (!fields.room_name) return;
        if ($('pk-create-private').checked) fields.private = '1';
        room = null;
        const r = await api('create_room', fields);
        if (!r.data.success) { say(errText(r.data)); return; }
        $('pk-create-name').value = '';
        enter(r.data.room_code || r.data.room_id);
    });

    setInterval(() => { if (!document.hidden) poll(); }, 2000);   // a hidden tab does not poll (it runs bots and writes)
    setInterval(() => { if (!document.hidden && !room) loadRooms(); }, 10000);
    loadRooms(); loadBoard();
    const wanted = new URLSearchParams(location.search).get('room');
    if (wanted) enter(wanted);
})();
