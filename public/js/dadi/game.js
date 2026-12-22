// public/js/dadi/game.js
// "Liar's dice" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// The server rolls, keeps the dice of the others to itself until somebody doubts and judges every bid: here there is only what this
// phone may see. One shared phone: the dice show after "I am X", so the phone travels with the turn.
window.DadiGame = (() => {
    'use strict';
    let C = null;

    const G = () => C.state.dadi;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const mine = () => C.myPlayers().map((p) => p.id);
    const isMine = (pid) => mine().includes(pid);
    const isHost = () => !!C.state.is_host;
    const LOUD = ['doubt', 'left', 'end'];
    // the pips of a face on a 3 x 3 grid (cells 1..9)
    const PIPS = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];

    /** Per match UI state: last event seen, the bid being prepared, whose dice are open on a shared phone, dice covered. */
    function ui() {
        const g = G();
        if (!C.ui.db || C.ui.db.match !== g.match) C.ui.db = { match: g.match, lastEvent: 0, key: '', n: 0, f: 0, passed: '', covered: false, busy: false };
        return C.ui.db;
    }

    function die(f, cls = '') {
        const el = h('span', { class: 'db-die ' + cls, 'aria-hidden': 'true' });
        for (const c of PIPS[f] || []) el.appendChild(h('i', { class: 'p' + c }));
        return el;
    }

    const words = (n, f) => t(n === 1 ? 'db_one_of_f' : 'db_n_of_f', { n, f });
    /** "5 × [die]", with the words for who cannot see the drawing. */
    const says = (n, f, cls = '') => h('span', { class: 'db-says ' + cls }, h('span', { 'aria-hidden': 'true' }, `${n} ×`), die(f), h('span', { class: 'sr-only' }, words(n, f)));

    function evText(e) {
        const p = e.p ? name(e.p) : '';
        switch (e.t) {
            case 'start': return t('db_ev_start');
            case 'round': return t('db_ev_round', { n: e.round, p });
            case 'bid': return t('db_ev_bid', { p, b: words(e.n, e.f) });
            case 'doubt': return t('db_ev_doubt', { p, q: name(e.to), c: e.n }) + ' ' + t(e.out ? 'db_out_now' : 'db_loses_die', { p: name(e.loser) });
            case 'left': return t('db_ev_left', { p });
            case 'end': return t('db_ev_end');
            default: return '';
        }
    }

    function feel() {
        const u = ui(), g = G(), evs = g.events;
        const fresh = u.lastEvent ? evs.filter((e) => e.id > u.lastEvent) : [];
        if (fresh.some((e) => e.t === 'doubt')) { C.vibrate([200, 80, 200]); window.scrollTo(0, 0); }   // the verdict is at the top
        else if (fresh.length && g.turn && isMine(g.turn)) C.vibrate([80, 40, 80]);
        if (evs.length) u.lastEvent = evs[evs.length - 1].id;
    }

    /** The row of players: how many dice they still have, who speaks. */
    function crowd() {
        const g = G();
        return h('ul', { class: 'db-crowd', 'aria-label': t('db_players') }, g.order.filter((id) => C.playerById(id)).map((id) => {
            const n = g.left[id] || 0;
            return h('li', { class: 'db-chip' + (n ? '' : ' gone') + (isMine(id) ? ' me' : '') + (g.turn === id ? ' turn' : '') },
                h('span', { class: 'db-chip-name' }, name(id)),
                n ? [h('span', { class: 'db-left', 'aria-hidden': 'true' }, '■'.repeat(n)), h('span', { class: 'sr-only' }, t('db_dice_n', { n }))] : h('span', { class: 'db-chip-state' }, t('db_out')),
                g.turn === id ? h('span', { class: 'sr-only' }, ' ' + t('db_speaks')) : null);
        }));
    }

    const minFace = () => (G().rules.jokers ? 2 : 1);
    /** The lowest number that can be said for face f now. */
    const minN = (f) => { const b = G().bid; return !b ? 1 : (f > b.f ? b.n : b.n + 1); };

    function hand(m) {
        const u = ui();
        return h('div', { class: 'db-hand' },
            h('div', { class: 'db-dice' + (u.covered ? ' covered' : '') }, u.covered ? h('span', { class: 'db-cup' }, t('db_covered'))
                : [m.dice.map((d) => die(d, G().rules.jokers && d === 1 ? 'joker' : '')), h('span', { class: 'sr-only' }, t('db_your_dice') + ': ' + m.dice.join(', '))]),
            h('button', { id: 'db-cover', class: 'link', 'aria-pressed': String(u.covered), onclick: () => { u.covered = !u.covered; C.scheduleRender(true); } }, t(u.covered ? 'db_uncover' : 'db_cover')));
    }

    function send(action, body) {
        const u = ui();
        if (u.busy) return;
        u.busy = true;
        C.vibrate(30);
        C.run(action, body).finally(() => { u.busy = false; });
    }

    /** Number and face of the next bid, always one that the rules accept. */
    function bidMaker(pid) {
        const g = G(), u = ui();
        const key = `${g.round}:${g.bids.length}`;
        if (u.key !== key) {
            u.key = key;
            u.f = !g.bid ? minFace() : (g.bid.f < 6 ? g.bid.f + 1 : 6);
            u.n = minN(u.f);
        }
        const low = minN(u.f);
        const top = low > g.total;    // nothing higher can be said with this face
        const step = (d) => { u.n = Math.min(g.total, Math.max(low, u.n + d)); C.vibrate(12); C.scheduleRender(true); };
        const faces = [];
        for (let f = minFace(); f <= 6; f++) {
            faces.push(h('button', {
                id: 'db-face-' + f,   // the page keeps the focus of what has an id when it is drawn again
                class: 'db-face' + (u.f === f ? ' on' : ''), 'aria-pressed': String(u.f === f), 'aria-label': String(f), disabled: minN(f) > g.total,
                onclick: () => { u.f = f; u.n = Math.max(u.n, minN(f)); C.vibrate(12); C.scheduleRender(true); },
            }, die(f)));
        }
        return h('div', { class: 'db-maker' },
            h('div', { class: 'db-count', role: 'group', 'aria-label': t('db_how_many') },
                h('button', { id: 'db-less', class: 'db-step', 'aria-label': t('db_less'), disabled: u.n <= low, onclick: () => step(-1) }, '−'),
                h('output', { class: 'db-n' }, String(top ? '–' : u.n)),
                h('button', { id: 'db-more', class: 'db-step', 'aria-label': t('db_more'), disabled: u.n >= g.total, onclick: () => step(1) }, '+')),
            h('div', { class: 'db-faces', role: 'group', 'aria-label': t('db_which_face') }, faces),
            h('button', { class: 'btn primary big db-say', disabled: top, onclick: () => send('bid', { player_id: pid, n: u.n, f: u.f }) }, t('db_say'), ' ', top ? null : says(u.n, u.f)),
            g.bid ? h('button', { class: 'btn big db-doubt', onclick: () => send('doubt', { player_id: pid }) }, t('db_doubt')) : null);
    }

    function bidView() {
        const g = G(), u = ui();
        const shared = mine().length > 1;
        const myTurn = isMine(g.turn);
        const last = h('div', { class: 'db-last', role: 'status' }, g.bid
            ? [h('span', { class: 'db-lead' }, t('db_says', { p: name(g.bid.p) })), says(g.bid.n, g.bid.f, 'huge')]
            : h('span', { class: 'db-lead' }, t('db_nobody_yet')));
        const parts = [h('h2', { class: 'sr-only' }, t('db_round_n', { n: g.round })), last];
        if (myTurn) {
            const key = `${g.round}:${g.turn}`;
            if (shared && u.passed !== key + ':' + g.bids.length) return h('section', { class: 'db-round' }, parts, C.passView(g.turn, t('pass_phone_to'), () => { u.passed = key + ':' + g.bids.length; u.covered = false; C.scheduleRender(true); }));
            parts.push(h('p', { class: 'db-turn' }, shared ? t('db_turn_of', { p: name(g.turn) }) : t('db_your_turn')));
            parts.push(hand(g.me.find((m) => m.player_id === g.turn) || { dice: [] }), bidMaker(g.turn));
        } else {
            parts.push(h('p', { class: 'db-turn wait' }, t('db_turn_of', { p: name(g.turn) })));
            if (g.me.length === 1 && g.me[0].dice.length) parts.push(hand(g.me[0]));
            if (mine().length && !mine().some((id) => g.order.includes(id))) parts.push(h('p', { class: 'small muted' }, t('db_watch')));   // came in during the match
        }
        return h('section', { class: 'db-round' }, parts);
    }

    /** Every hand on the table, the dice that count lit up. */
    function table(s) {
        const jokers = G().rules.jokers;
        return h('ul', { class: 'db-table' }, G().order.filter((id) => s.hands[id]).map((id) => h('li', { class: s.loser === id ? 'loser' : '' },
            h('b', null, name(id)),
            h('span', { class: 'db-dice small' }, s.hands[id].map((d) => die(d, d === s.bid.f || (jokers && d === 1) ? 'hit' : 'dim')), h('span', { class: 'sr-only' }, s.hands[id].join(', '))))));
    }

    const verdict = (s) => [
        h('p', { class: 'db-verdict ' + (s.true ? 'true' : 'lie') }, t(s.true ? 'db_was_true' : 'db_was_lie')),
        h('p', { class: 'db-why' }, t('db_why', { p: name(s.bid.p), b: words(s.bid.n, s.bid.f), c: s.count })),
        h('p', { class: 'db-loser' }, t(s.out ? 'db_out_now' : 'db_loses_die', { p: name(s.loser) }))];

    function showView() {
        const g = G();
        if (!g.shown) return null;
        return h('section', { class: 'db-round show' },
            h('h2', { class: 'sr-only' }, t('db_round_n', { n: g.round })),
            h('div', { role: 'status' }, verdict(g.shown)),
            table(g.shown),
            h('p', { class: 'muted small' }, t('db_next_in', { n: Math.ceil(g.next_left || 0) })),
            isHost() ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('db_next')) : null);
    }

    function hostPanel() {
        if (!isHost()) return null;
        return h('details', { class: 'panel db-host' },
            h('summary', null, t('db_host_tools')),
            h('p', { class: 'small muted' }, t('db_host_note')),
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('db_end_q'), t('db_end'), () => C.run('end'), true) }, t('db_end')));
    }

    function playView() {
        const g = G();
        feel();
        return h('div', { class: 'stack db' },
            !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            h('div', { class: 'db-top' }, h('span', null, t('db_round_n', { n: g.round })), h('span', null, t('db_on_table', { n: g.total }))),
            crowd(), g.phase === 'show' ? showView() : bidView(),
            C.section(t('db_feed_title'), h('ol', { class: 'db-feed' }, g.events.slice(-8).reverse().map((e) => h('li', { class: LOUD.includes(e.t) ? 'loud' : '' }, evText(e))))),
            hostPanel());
    }

    function resultCard() {
        const g = G();
        const res = g.result || { reason: 'host_ended', rows: [], winner: null };
        return h('section', { class: 'panel result db-result' },
            h('div', { class: 'stamp result-stamp' }, res.winner ? t('db_winner', { p: name(res.winner) }) : t('db_standings')),
            h('div', { class: 'muted' }, t('db_reason_' + res.reason)),
            res.reason === 'last' && g.shown ? [verdict(g.shown), table(g.shown)] : null,
            h('ol', { class: 'db-standings' }, res.rows.filter((r) => C.playerById(r.p)).map((r) => h('li', { class: res.winner === r.p ? 'win' : '' },
                h('b', null, name(r.p)), h('span', null, t('db_stand_n', { c: r.caught, f: r.fooled }))))));
    }

    function summary() {
        const s = C.state.settings;
        return h('div', { class: 'chips' }, [t('db_sum_dice', { n: s.dice }), t(s.jokers ? 'db_sum_jokers' : 'db_sum_no_jokers')].map((c) => h('span', { class: 'chip soft' }, c)));
    }

    function settings(s, { set, toggle, host }) {
        return [
            h('div', { class: 'set-row' },
                h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('db_set_dice')), h('span', { class: 'set-desc' }, t('db_set_dice_d'))),
                h('div', { class: 'db-choices', role: 'group', 'aria-label': t('db_set_dice') }, [3, 4, 5].map((v) => h('button', {
                    class: 'btn small' + (s.dice === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s.dice === v), onclick: () => set({ dice: v }),
                }, String(v))))),
            toggle('jokers', t('db_set_jokers'), t('db_set_jokers_d')),
        ];
    }

    return {
        init(core) { C = core; return { playView, resultCard, summary, settings }; },
    };
})();
