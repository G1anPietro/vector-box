// public/js/navale/game.js
// "Battleship" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// Two teams, one fleet each. The server places the ships, checks every move and shot, and sends the fleet only to the phones of its team
// (the other one gets the shots and the sunk ships). One shared phone with both teams: it asks to be passed before showing a fleet.
window.NavaleGame = (() => {
    'use strict';
    let C = null;

    const G = () => C.state.navale;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const isHost = () => !!C.state.is_host;
    const myTeams = () => [...new Set(G().me.map((m) => m.team))];
    const mineIn = (team) => G().me.filter((m) => m.team === team).map((m) => m.player_id);
    const teamName = (team) => G().teams[team].map(name).join(', ') || t('bn_team_n', { n: team + 1 });
    const cellName = (c) => String.fromCharCode(65 + (c % G().rules.size)) + (Math.floor(c / G().rules.size) + 1);

    /** Per match UI state: last event seen, the cell aimed at, the ship picked up in the setup, whose screen is open on a shared phone. */
    function ui() {
        const g = G();
        if (!C.ui.bn || C.ui.bn.match !== g.match) C.ui.bn = { match: g.match, lastEvent: 0, aim: null, ship: null, passed: '', busy: false, tab: {} };
        return C.ui.bn;
    }

    function evText(e) {
        const p = e.p ? name(e.p) : '', c = e.cell === undefined ? '' : cellName(e.cell);
        switch (e.t) {
            case 'start': return t('bn_ev_start');
            case 'battle': return t('bn_ev_battle', { p });
            case 'miss': return t('bn_ev_miss', { p, c });
            case 'hit': return t('bn_ev_hit', { p, c });
            case 'sunk': return t('bn_ev_sunk', { p, c, n: e.len });
            case 'left': return t('bn_ev_left', { p });
            case 'end': return t('bn_ev_end');
            default: return '';
        }
    }

    function feel() {
        const u = ui(), g = G(), evs = g.events;
        const fresh = u.lastEvent ? evs.filter((e) => e.id > u.lastEvent) : [];
        if (fresh.some((e) => e.t === 'sunk')) C.vibrate([250, 80, 250]);
        else if (fresh.some((e) => e.t === 'hit')) C.vibrate(120);
        else if (fresh.length && g.shooter && g.me.some((m) => m.player_id === g.shooter)) C.vibrate([60, 40, 60]);
        if (evs.length) u.lastEvent = evs[evs.length - 1].id;
    }

    async function send(action, body) {
        const u = ui();
        if (u.busy) return null;
        u.busy = true;
        try { return await C.run(action, body); } finally { u.busy = false; }
    }

    /**
     * A board: letters on top, numbers on the left. onCell(cell) makes the cells buttons (one Tab stop, the arrows move inside).
     * `open` draws the whole fleet: a phone shared by both teams has both fleets, and the enemy sea must show only the sunk ships.
     */
    function board(id, team, { onCell = null, canPick = () => true, on = () => false, open = false, label }) {
        const g = G(), b = g.boards[team], size = g.rules.size, u = ui();
        const ships = (open && b.fleet) || b.sunk;
        const at = {};
        ships.forEach((s, i) => s.forEach((c, k) => { at[c] = { i, first: k === 0, last: k === s.length - 1, down: s[1] - s[0] === size }; }));
        const shots = new Set(b.shots), hits = new Set(b.hits), sunk = new Set(b.sunk.flat());
        const tab = u.tab[id] || 0;
        const kids = [h('span', { class: 'bn-c', 'aria-hidden': 'true' })];
        for (let x = 0; x < size; x++) kids.push(h('span', { class: 'bn-c', 'aria-hidden': 'true' }, String.fromCharCode(65 + x)));
        for (let c = 0; c < size * size; c++) {
            if (c % size === 0) kids.push(h('span', { class: 'bn-c', 'aria-hidden': 'true' }, String(c / size + 1)));
            const s = at[c];
            const what = sunk.has(c) ? 'sunk' : hits.has(c) ? 'hit' : shots.has(c) ? 'miss' : s ? 'ship' : 'sea';
            const cls = 'bn-cell ' + what + (s ? ' s' + (s.down ? ' down' : '') + (s.first ? ' first' : '') + (s.last ? ' last' : '') : '') + (on(c, s) ? ' on' : '');
            if (!onCell) { kids.push(h('span', { class: cls })); continue; }
            kids.push(h('button', {
                id: `${id}-${c}`, class: cls, tabindex: c === tab ? 0 : -1, 'aria-disabled': canPick(c) ? null : 'true', 'aria-pressed': String(!!on(c, s)),
                'aria-label': `${cellName(c)}, ${t('bn_c_' + what)}`,
                onclick: () => { u.tab[id] = c; if (canPick(c)) onCell(c, s); },
                onkeydown: (e) => {
                    const d = { ArrowLeft: c % size ? -1 : 0, ArrowRight: (c + 1) % size ? 1 : 0, ArrowUp: -size, ArrowDown: size }[e.key];
                    if (d === undefined) return;
                    e.preventDefault();
                    const next = document.getElementById(`${id}-${c + d}`);
                    if (!next) return;
                    u.tab[id] = c + d; e.currentTarget.tabIndex = -1; next.tabIndex = 0; next.focus();
                },
            }));
        }
        return h('div', { class: 'bn-board n' + size, role: 'group', 'aria-label': label }, kids);
    }

    /** What is left of a fleet, as little hulls. */
    function afloat(team) {
        const g = G(), left = g.lengths.slice();
        for (const s of g.boards[team].sunk) left.splice(left.indexOf(s.length), 1);
        return h('div', { class: 'bn-afloat' }, h('span', { class: 'sr-only' }, t('bn_left', { n: left.length })),
            g.lengths.map((n) => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); return h('span', { class: 'bn-hull' + (i < 0 ? ' gone' : ''), 'aria-hidden': 'true' }, '■'.repeat(n)); }));
    }

    const pass = (pid, title, key) => C.passView(pid, title, () => { ui().passed = key; C.scheduleRender(true); });

    const watching = () => !G().me.length && C.myPlayers().length ? h('p', { class: 'small' }, t('bn_watch')) : null;   // came in during the battle

    function setupView() {
        const g = G(), u = ui(), teams = myTeams();
        const team = teams.find((x) => !g.ready[x]);
        if (team === undefined) {
            const wait = [0, 1].filter((x) => !g.ready[x]);
            return h('section', { class: 'bn-step' }, h('p', { class: 'bn-say', role: 'status' }, t('bn_waiting', { p: wait.map(teamName).join(', ') })),
                teams.length === 1 ? board('bn-own', teams[0], { open: true, label: t('bn_own') }) : watching());
        }
        const pid = mineIn(team)[0], key = 'setup:' + team;
        if (teams.length > 1 && u.passed !== key) return pass(pid, t('pass_phone_to'), key);
        const size = g.rules.size, fleet = g.boards[team].fleet;
        const move = (i, x, y, down) => send('place', { player_id: pid, ship: i, x, y, down });
        const isDown = (s) => s[1] - s[0] === size;
        return h('section', { class: 'bn-step' },
            h('h2', { class: 'bn-title' }, t('bn_place')),
            h('p', { class: 'bn-hint' }, t(u.ship === null ? 'bn_place_d' : 'bn_place_to')),
            board('bn-set', team, {
                open: true, label: t('bn_own'), on: (c, s) => !!s && s.i === u.ship,
                onCell: (c, s) => {
                    C.vibrate(12);
                    if (u.ship === null || (s && s.i !== u.ship)) { u.ship = s ? s.i : null; C.scheduleRender(true); return; }
                    if (s) { u.ship = null; C.scheduleRender(true); return; }
                    move(u.ship, c % size, Math.floor(c / size), isDown(fleet[u.ship]));
                },
            }),
            h('div', { class: 'bn-row' },
                h('button', { id: 'bn-shuffle', class: 'btn ghost', onclick: () => { u.ship = null; send('shuffle', { player_id: pid }); } }, t('bn_shuffle')),
                h('button', {
                    id: 'bn-turn', class: 'btn ghost', disabled: u.ship === null,
                    onclick: () => { const s = fleet[u.ship], n = s.length, d = !isDown(s); move(u.ship, Math.min(s[0] % size, d ? size : size - n), Math.min(Math.floor(s[0] / size), d ? size - n : size), d); },
                }, t('bn_turn'))),
            h('button', { class: 'btn primary big', onclick: () => { u.ship = null; send('ready', { player_id: pid }); } }, t('bn_ready')));
    }

    /** The last shot, said out loud. */
    function lastShot() {
        const l = G().last;
        if (!l) return null;
        const k = l.sunk ? 'sunk' : l.hit ? 'hit' : 'miss';
        return h('p', { class: 'bn-last ' + k, role: 'status' }, h('b', null, t('bn_l_' + k)), ' ', t('bn_l_who', { p: name(l.p), c: cellName(l.cell) }));
    }

    function playBoards() {
        const g = G(), u = ui(), teams = myTeams();
        const shooting = g.me.some((m) => m.player_id === g.shooter);
        if (!teams.length) {   // somebody watching
            return h('section', { class: 'bn-step' }, lastShot(), h('p', { class: 'bn-say' }, t('bn_turn_of', { p: name(g.shooter) })), watching(),
                [0, 1].map((x) => [h('h2', { class: 'bn-title' }, t('bn_sea_of', { p: teamName(x) })), afloat(x), board('bn-w' + x, x, { label: t('bn_sea_of', { p: teamName(x) }) })]));
        }
        const both = teams.length > 1;
        const me = both ? g.turn : teams[0], foe = 1 - me;
        const key = 'turn:' + g.shooter;
        if (both && u.passed !== key) return h('section', { class: 'bn-step' }, lastShot(), pass(g.shooter, t('pass_phone_to'), key));
        const free = (c) => !g.boards[foe].shots.includes(c);
        if (u.aim !== null && !free(u.aim)) u.aim = null;
        return h('section', { class: 'bn-step' },
            lastShot(),
            h('p', { class: 'bn-say' + (shooting ? ' mine' : '') }, shooting && g.me.length === 1 ? t('bn_your_turn') : t('bn_turn_of', { p: name(g.shooter) })),
            h('h2', { class: 'bn-title' }, t('bn_sea_of', { p: teamName(foe) })), afloat(foe),
            board('bn-foe', foe, {
                label: t('bn_sea_of', { p: teamName(foe) }), on: (c) => shooting && c === u.aim, canPick: free,
                onCell: shooting ? (c) => { C.vibrate(12); u.aim = c; C.scheduleRender(true); } : null,
            }),
            shooting ? h('button', {
                id: 'bn-fire', class: 'btn primary big bn-fire', disabled: u.aim === null,
                onclick: () => { const c = u.aim; u.aim = null; C.vibrate(40); send('shoot', { player_id: g.shooter, cell: c }); },
            }, u.aim === null ? t('bn_aim') : t('bn_fire', { c: cellName(u.aim) })) : null,
            h('h2', { class: 'bn-title' }, t('bn_own')), afloat(me), board('bn-own', me, { open: true, label: t('bn_own') }));
    }

    function teamsLine() {
        const g = G();
        return h('div', { class: 'bn-teams' }, [0, 1].map((x) => h('div', { class: 'bn-team' + (g.turn === x ? ' turn' : '') }, h('b', null, teamName(x)),
            h('span', null, g.phase === 'setup' ? t(g.ready[x] ? 'bn_is_ready' : 'bn_is_placing') : t('bn_left', { n: g.lengths.length - g.boards[x].sunk.length })))));
    }

    function hostPanel() {
        if (!isHost()) return null;
        return h('details', { class: 'panel bn-host' },
            h('summary', null, t('bn_host_tools')),
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('bn_end_q'), t('bn_end'), () => C.run('end'), true) }, t('bn_end')));
    }

    function playView() {
        const g = G();
        feel();
        return h('div', { class: 'stack bn ' + g.phase },
            !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            teamsLine(), g.phase === 'setup' ? setupView() : playBoards(),
            C.section(t('bn_feed_title'), h('ol', { class: 'bn-feed' }, g.events.slice(-6).reverse().map((e) => h('li', { class: e.t }, evText(e))))),
            hostPanel());
    }

    function resultCard() {
        const g = G();
        const res = g.result || { reason: 'host_ended', winner: null, rows: [] };
        const stand = (r) => t('bn_stand', { p: teamName(r.team), s: r.shots, h: r.hits, k: r.sunk });   // who shot on this sea
        return h('section', { class: 'panel result bn-result' },
            h('div', { class: 'stamp result-stamp' }, res.winner !== null ? t('bn_winner', { p: teamName(res.winner) }) : t('bn_over')),
            h('div', { class: 'muted' }, t('bn_reason_' + res.reason)),
            res.rows.map((r) => h('div', { class: 'bn-end' },
                h('h2', { class: 'bn-title' }, t('bn_sea_of', { p: teamName(r.team) })),
                board('bn-e' + r.team, r.team, { open: true, label: t('bn_sea_of', { p: teamName(r.team) }) }),
                h('p', { class: 'small' }, stand(res.rows[1 - r.team])))));
    }

    function summary() {
        const s = C.state.settings;
        return h('div', { class: 'chips' }, [t('bn_sum_size', { n: s.size }), t(s.again ? 'bn_sum_again' : 'bn_sum_one')].map((c) => h('span', { class: 'chip soft' }, c)));
    }

    function settings(s, { set, toggle, host }) {
        return [
            h('div', { class: 'set-row' },
                h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('bn_set_size')), h('span', { class: 'set-desc' }, t('bn_set_size_d'))),
                h('div', { class: 'bn-choices', role: 'group', 'aria-label': t('bn_set_size') }, [8, 10].map((v) => h('button', {
                    class: 'btn small' + (s.size === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s.size === v), onclick: () => set({ size: v }),
                }, `${v} × ${v}`)))),
            toggle('again', t('bn_set_again'), t('bn_set_again_d')),
        ];
    }

    return {
        init(core) { C = core; return { playView, resultCard, summary, settings }; },
    };
})();
