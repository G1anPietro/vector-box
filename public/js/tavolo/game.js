// public/js/tavolo/game.js
// "Table for two" screens: tic-tac-toe, Connect Four, Memory, draughts and chess, a phone each. Runs inside public/js/spia/app.js (rooms, phones,
// settings, help, render loop); this file draws the match. The server (api/tavolo_lib.php) checks every move and sends the board;
// the squares are drawn by js/dama-campo.js, (chess: js/scacchi-campo.js), and js/dama-regole.js and js/scacchi-regole.js only light up the moves that the server will accept.
window.TavoloGame = (() => {
    'use strict';
    let C = null;
    const KINDS = ['tris', 'forza4', 'memory', 'dama', 'scacchi'];
    const asked = new URLSearchParams(location.search).get('gioco');   // the link in tris.html, forza4.html... says which game
    let first = KINDS.includes(asked) ? asked : 'tris';

    const G = () => C.state.tavolo;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (seat) => C.pname(G().seats[seat]) || '?';
    const colors = { tris: ['tv_x', 'tv_o'], forza4: ['tv_red', 'tv_yellow'], dama: ['tv_white', 'tv_black'], scacchi: ['tv_white', 'tv_black'] };
    /** The seat this phone plays for now: the one on turn when it is here, or null. */
    const mySeat = () => (G().me.includes(G().turn) ? G().turn : null);

    /** Per match UI state: whose turn it was, the square with the Tab stop, the piece picked up, why it cannot move. */
    function ui() {
        const g = G();
        if (!C.ui.tv || C.ui.tv.match !== g.match) C.ui.tv = { match: g.match, turn: null, busy: false, path: [], why: null };
        return C.ui.tv;
    }

    async function send(action, body) {
        const u = ui();
        if (u.busy) return;
        u.busy = true;
        try { await C.run(action, body); } finally { u.busy = false; }
    }
    const move = (m) => { C.vibrate(15); send('move', { player_id: G().seats[G().turn], move: m }); };

    /** The chessboard keeps its own element: it holds the piece in the hand while the rest is drawn again. */
    let chess = null;
    function chessboard(can, still) {
        const g = G();
        if (!chess) {
            const host = h('div', { class: 'tv-chess' });
            chess = { host, played: null, field: ScacchiCampo.make(host, { side: () => (chess && chess.can ? 'wb'[G().turn] : ''), onMove: (m) => move(Scacchi.text(m)) }) };
        }
        const played = g.match + ' ' + g.moves.join(' ');
        if (chess.played !== played) { chess.played = played; chess.pos = Scacchi.replay(null, g.moves).pos; }
        chess.can = can;
        const last = g.moves.at(-1);
        chess.field.show({ pos: chess.pos, ahead: !still && g.me.length === 1 ? 'wb'[g.me[0]] : '', flip: g.me.length === 1 && g.me[0] === 1, last: last ? [Scacchi.index(last), Scacchi.index(last.slice(2))] : [] });
        return chess.host;
    }

    function board(still = false) {
        const g = G(), u = ui(), can = !still && mySeat() !== null, id = 'tv-board', label = t('tv_k_' + g.kind);
        if (g.kind === 'scacchi') return chessboard(can, still);
        const what = (v) => (v === '.' ? t('tv_empty') : t(colors[g.kind][+v]));
        if (g.kind === 'dama') {
            return Campo.draughts(id, {
                b: g.board, turn: g.turn ? 'b' : 'w', can, still, flip: g.me.length === 1 && g.me[0] === 1, last: g.last, label,
                name: (p, n, goal) => t(goal ? 'tv_sq_goal' : 'tv_sq', { n, v: t(p === '.' ? 'tv_empty' : 'tv_p_' + (p.toLowerCase() === 'w' ? 'white' : 'black') + (Dama.isKing(p) ? '_king' : '')) }),
            }, u, { move, redraw: () => C.scheduleRender(true) });
        }
        const cells = g.kind === 'memory'
            ? g.cards.map((s, i) => ({ cls: 'tv-card' + (s ? ' up' : '') + (g.owner[i] !== null ? ' own' + g.owner[i] : ''), text: s, label: t(s ? 'tv_card' : 'tv_card_down', { n: i + 1, s }),
                off: !can || g.owner[i] !== null || (g.open.length === 1 && g.open[0] === i), tap: () => move(i) }))
            : [...g.board].map((v, i) => ({ cls: `tv-${g.kind}` + (v === '.' ? '' : ' s' + v) + (g.line.includes(i) ? ' win' : '') + (g.last && g.last[0] === i ? ' last' : ''),
                text: g.kind === 'tris' ? { 0: 'X', 1: 'O' }[v] : null, label: g.kind === 'tris' ? t('tv_sq', { n: i + 1, v: what(v) }) : t('tv_slot', { c: i % 7 + 1, r: Math.floor(i / 7) + 1, v: what(v) }),
                off: !can || (g.kind === 'tris' ? v !== '.' : g.board[i % 7] !== '.'), tap: () => move(g.kind === 'tris' ? i : i % 7) }));
        const el = Campo.grid(id, { tris: 3, forza4: 7, memory: 4 }[g.kind], still ? cells.map((c) => ({ cls: c.cls, text: c.text })) : cells, u, label);
        el.classList.add('tv-b-' + g.kind);
        return el;
    }

    const pairs = (seat) => G().owner.filter((o) => o === seat).length / 2;
    const isOnline = (pid) => C.state.devices.some((d) => d.online && d.players.includes(pid));

    /** The two players: mark, name, and the pairs or "offline". */
    function seatsLine() {
        const g = G();
        return h('div', { class: 'tv-seats' }, [0, 1].map((s) => h('div', { class: 'tv-seat' + (g.status === 'play' && g.turn === s ? ' turn' : '') },
            h('b', null, name(s)),
            h('span', null, [g.kind === 'memory' ? t('tv_pairs', { n: pairs(s) }) : t(colors[g.kind][s]), g.status === 'play' && !isOnline(g.seats[s]) ? t('offline') : null].filter(Boolean).join(' · ')))));
    }

    /** What to do now, in one line. */
    function say() {
        const g = G(), u = ui(), seat = mySeat();
        if (u.why && seat !== null) return t('tv_w_' + u.why);
        if (seat === null || g.me.length === 2) return t('tv_turn_of', { p: name(g.turn) });
        if (g.kind === 'dama' && Dama.legal(g.board, seat ? 'b' : 'w')[0].taken.length) return t('tv_your_turn_must');
        return t('tv_your_turn');
    }

    function playView() {
        const g = G(), u = ui();
        if (u.turn !== g.turn) {   // a new turn
            if (u.turn !== null && mySeat() !== null) C.vibrate([60, 40, 60]);
            u.turn = g.turn; u.path = []; u.why = null;
        }
        const resign = (s) => h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('tv_resign_q'), t('tv_resign'), () => send('resign', { player_id: g.seats[s] }), true) },
            g.me.length === 2 ? `${t('tv_resign')} (${name(s)})` : t('tv_resign'));
        return h('div', { class: 'stack tv' },
            !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            seatsLine(),
            h('p', { class: 'tv-say' + (mySeat() !== null ? ' mine' : ''), role: 'status' }, say()),
            board(),
            !g.me.length ? h('p', { class: 'small' }, t('tv_watch')) : null,
            h('div', { class: 'tv-row' }, g.me.map(resign),
                C.state.is_host ? h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('tv_end_q'), t('tv_end'), () => C.run('end'), true) }, t('tv_end')) : null));
    }

    function resultCard() {
        const g = G(), res = g.result;
        const title = res.winner !== null ? t('tv_winner', { p: name(res.winner) }) : t(res.reason === 'host_ended' ? 'tv_over' : 'tv_draw');
        return h('section', { class: 'panel result tv-result' },
            h('div', { class: 'stamp result-stamp' }, title),
            h('div', { class: 'muted' }, t('tv_reason_' + res.reason, { p: res.winner === null ? '' : name(1 - res.winner) })),
            seatsLine(), board(true));
    }

    const choices = (now, pick, host = true) => h('div', { class: 'tv-kinds', role: 'group', 'aria-label': t('tv_set_kind') }, KINDS.map((k) => h('button', {
        class: 'btn small' + (now === k ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(now === k), onclick: () => pick(k),
    }, t('tv_k_' + k))));

    return {
        init(core) {
            C = core;
            ScacchiCampo.words((k, v) => t('tv_c_' + k, v));
            return {
                playView, resultCard,
                summary: () => h('div', { class: 'chips' }, h('span', { class: 'chip soft' }, t('tv_k_' + C.state.settings.kind))),
                settings: (s, { set, host }) => [h('div', { class: 'set-row' }, h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('tv_set_kind'))), choices(s.kind, (kind) => set({ kind }), host))],
                lobbyTop: () => choices(first, (k) => { first = k; C.scheduleRender(true); }),
                lobbySettings: () => ({ kind: first }),
            };
        },
    };
})();
