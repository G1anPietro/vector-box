// public/js/onda/game.js
// "Same wavelength" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// The dial is a native range input (touch, mouse, arrow keys, a spoken value) laid over a drawn scale: whoever moves it sends the place at most twice a
// second (action "dial"), the others ask only for that number (GET ?action=dial) and their needle slides there. While the needle moves the page is not
// rebuilt: patch(). The target is in `secret` on the phone of the player in turn only; the others get it with the reveal. Texts go in with textContent (h()).
window.OndaGame = (() => {
    'use strict';
    const SEND_MS = 500, SEE_MS = 900, SEE_QUIET_MS = 1800, STATE_MS = 3000;
    let C = null;

    const G = () => C.state && C.state.onda;   // no state yet on the start screen, and patch() is asked there too
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id);
    const isHost = () => !!C.state.is_host;
    const mine = () => G().me.filter((m) => m.active).map((m) => m.player_id);
    const shared = () => C.myPlayers().length > 1;
    const LANGS = ['it', 'en', 'es', 'fr', 'de'];
    const tx = (row) => row[LANGS.indexOf(window.SpiaApp.lang)] || row[1];
    const team = (n) => t('wv_team_' + n);
    const iMove = () => G().phase === 'guess' && G().movers.some((p) => mine().includes(p));

    // ---------- the needle: to and from the server ----------
    let want = null, busyUntil = 0, sendTimer = null, seeTimer = null, lastKey = '';
    const busy = () => sendTimer !== null || Date.now() < busyUntil;   // my hand is on it, or was a moment ago: an old answer must not pull it back
    const place = () => (busy() && want !== null ? want : G().pos);

    function queue() {
        if (sendTimer === null) sendTimer = setTimeout(async () => {
            const pos = want;
            try { await window.SpiaApp.api('POST', { action: 'dial', pos }); } catch (e) { /* offline, or the needle was stopped: the state says it */ }
            sendTimer = null;
            if (want !== pos && G() && iMove()) queue();
        }, SEND_MS * window.SpiaApp.pace());
    }
    async function see() {
        clearTimeout(seeTimer);
        if (!G() || G().status !== 'play' || G().phase !== 'guess') return;
        let moved = false;
        if (!busy()) {
            try {
                const g = G(), r = await window.SpiaApp.api('GET', null, '?action=dial');
                if (G() && (r.phase !== G().phase || r.round !== G().round)) { window.SpiaApp.refresh(); return; }
                moved = r.pos !== g.pos;
                if (G() && !busy()) { G().pos = r.pos; show(r.pos); }
            } catch (e) { /* offline or thrown out: the state request deals with it */ }
        }
        clearTimeout(seeTimer);
        seeTimer = setTimeout(see, (document.hidden ? 5000 : moved ? SEE_MS : SEE_QUIET_MS) * Math.max(1, G() ? G().active.length / 8 : 1) * window.SpiaApp.pace());
    }

    const spoken = (pos) => (pos === 50 ? t('wv_at_mid') : t('wv_at', { n: Math.abs(pos - 50) * 2, x: tx(G().scale[pos < 50 ? 0 : 1]) }));
    function show(pos, el = document.querySelector('.wv-dial')) {
        if (!el) return;
        el.style.setProperty('--at', pos);
        const input = el.querySelector('input');
        if (input) { if (+input.value !== pos) input.value = pos; input.setAttribute('aria-valuetext', spoken(pos)); } else if (el.dataset.needle) el.setAttribute('aria-label', dialName() + ': ' + spoken(pos));
    }
    const dialName = () => t('wv_dial', { a: tx(G().scale[0]), b: tx(G().scale[1]) });

    /** The scale. target: where the bands go (null = hidden); needle: false before the clue; move: this phone may move it. */
    function dial({ target = null, needle = true, move = false }) {
        const g = G(), band = (cls, from, to, n) => { const mid = (from + to) / 2, b = h('span', { class: 'wv-band ' + cls }, mid > 0 && mid < 100 ? n : null); b.style.left = from + '%'; b.style.width = to - from + '%'; return b; };
        const el = h('div', { class: 'wv-dial' + (move ? ' mine' : ''), dataset: needle ? { needle: '1' } : {}, role: move ? null : 'img', 'aria-label': move ? null : needle ? '' : dialName() + (target === null ? '' : ': ' + spoken(target)) },
            h('div', { class: 'wv-in' },
                target === null ? null : [[2, 15.5, 9.5], [3, 9.5, 4.5]].map(([n, far, near]) => [band('b' + n, target - far, target - near, n), band('b' + n, target + near, target + far, n)]), target === null ? null : band('b4', target - 4.5, target + 4.5, 4),
                needle ? h('span', { class: 'wv-needle' }) : null),
            move ? h('input', { type: 'range', min: '0', max: '100', step: '1', 'aria-label': dialName() }) : null);
        const input = el.querySelector('input');
        if (input) {
            input.addEventListener('pointerdown', () => { busyUntil = Infinity; el.classList.add('held'); want = want === null || !busy() ? G().pos : want; });
            for (const ev of ['pointerup', 'pointercancel']) input.addEventListener(ev, () => { busyUntil = Date.now() + 1500; el.classList.remove('held'); });
            input.addEventListener('input', () => { want = +input.value; if (busyUntil !== Infinity) busyUntil = Date.now() + 1500; show(want, el); queue(); });
        }
        if (needle) show(g.phase === 'guess' ? place() : g.pos, el);
        return h('div', { class: 'wv-radio' }, h('div', { class: 'wv-ends' }, g.scale.map((x) => h('b', null, tx(x)))), el);
    }

    const clueCard = () => { const g = G(); return h('p', { class: 'wv-clue' }, h('small', null, t('wv_clue_of', { p: name(g.giver) })), g.clue ? h('span', { translate: 'no' }, g.clue) : h('span', { class: 'aloud' }, t('wv_clue_aloud'))); };

    // ---------- the phases ----------
    function clueView() {
        const g = G();
        if (!mine().includes(g.giver)) return [dial({ needle: false, target: null }), h('p', { class: 'wv-say' }, t('wv_wait_clue', { p: name(g.giver) }))];
        if (shared() && C.ui.passed !== g.giver) return C.passView(g.giver, t('wv_pass_secret'), () => { C.ui.passed = g.giver; C.scheduleRender(true); });
        const send = async () => { C.vibrate(20); if (await C.run('clue', { text: document.getElementById('wv-clue').value })) { document.getElementById('wv-clue') && (document.getElementById('wv-clue').value = ''); C.ui.passed = null; C.scheduleRender(true); } };
        return h('div', { class: 'stack' }, dial({ needle: false, target: g.secret }), h('p', { class: 'wv-say' }, t('wv_target_here')),
            h('form', { class: 'wv-form', onsubmit: (e) => { e.preventDefault(); send(); } }, h('label', { for: 'wv-clue' }, t('wv_clue_q')),
                h('input', { id: 'wv-clue', maxlength: '60', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('wv_clue_ph') }), h('button', { class: 'btn primary big', type: 'submit' }, t('wv_clue_go'))),
            h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('wv_other_scale')));
    }

    function guessView() {
        const g = G(), move = iMove(), knows = mine().includes(g.giver) && !shared();
        clearTimeout(seeTimer);
        seeTimer = setTimeout(see, SEE_MS);
        const lock = async () => { C.vibrate(30); const pos = place(); clearTimeout(sendTimer); sendTimer = null; if (await C.run('lock', { pos })) { want = null; busyUntil = 0; } };
        return [clueCard(), dial({ target: knows ? g.secret : null, move }),
            g.me.length ? h('p', { class: 'wv-say' }, t(move ? 'wv_move' : knows ? 'wv_quiet' : 'wv_other_moves', { t: g.team === null ? '' : team(g.team) })) : joinForm(),
            move ? h('button', { class: 'btn primary big', onclick: lock }, t('wv_lock')) : isHost() ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('wv_lock_now')) : null];
    }

    function sideView() {
        const g = G(), other = 1 - g.team, may = mine().some((p) => g.team_of[p] === other), knows = mine().includes(g.giver) && !shared();
        const pick = (side) => h('button', { class: 'btn primary big', onclick: () => { C.vibrate(20); C.run('side', { side }); } }, h('span', { 'aria-hidden': 'true' }, side === 'l' ? '← ' : ''), t(side === 'l' ? 'wv_left' : 'wv_right'), h('span', { 'aria-hidden': 'true' }, side === 'r' ? ' →' : ''));
        return [clueCard(), dial({ target: knows ? g.secret : null }), h('p', { class: 'wv-say', role: 'status' }, t('wv_side_q', { t: team(other) })),
            may ? h('div', { class: 'wv-two' }, pick('l'), pick('r')) : isHost() ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('wv_skip')) : null];
    }

    function revealView() {
        const g = G();
        return [clueCard(), dial({ target: g.target }),
            h('p', { class: 'wv-got p' + g.gain.pts, role: 'status' }, t('wv_got_' + g.gain.pts), h('b', null, '+' + g.gain.pts)),
            g.side && g.gain.pts < 4 ? h('p', { class: 'wv-say' }, t(g.gain.side ? 'wv_side_ok' : 'wv_side_no', { t: team(1 - g.team) })) : null,
            g.gain.pts < 4 ? h('p', { class: 'wv-say' }, t('wv_why', { p: name(g.giver) })) : null,
            isHost() || mine().length ? h('button', { class: 'btn primary big', onclick: () => C.run('next') }, t(g.round >= g.total ? 'wv_see_results' : 'wv_next')) : null];
    }

    function crowd() {
        const g = G(), chip = (id) => h('li', { class: (g.active.includes(id) ? '' : 'gone') + (g.giver === id ? ' on' : ''), translate: 'no' }, name(id));
        const here = g.order.filter((id) => C.playerById(id));
        if (g.team === null) return h('ul', { class: 'wv-crowd', 'aria-label': t('wv_players') }, here.map(chip));
        return h('div', { class: 'wv-teams' }, [0, 1].map((n) => h('section', { class: g.team === n ? 'on' : '' }, h('h3', null, team(n), h('b', null, String(g.scores[n]))),
            h('ul', { class: 'wv-crowd', 'aria-label': team(n) }, here.filter((id) => g.team_of[id] === n).map(chip)))));
    }

    /** Somebody opens the link while the others play: a name, and they are in. */
    function joinForm() {
        const add = async () => { const who = document.getElementById('wv-join').value.trim(); if (who) await C.run('player_add', { name: who }); };
        return h('form', { class: 'wv-form', onsubmit: (e) => { e.preventDefault(); add(); } }, h('label', { for: 'wv-join' }, t('wv_late')),
            h('input', { id: 'wv-join', maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('player_name') }), h('button', { class: 'btn primary', type: 'submit' }, t('wv_late_go')));
    }

    function hostPanel() {
        if (!isHost()) return null;
        return h('details', { class: 'wv-fold' }, h('summary', null, t('wv_host_tools')), h('div', { class: 'wv-tools' },
            G().active.filter((id) => C.playerById(id)).map((id) => h('button', { class: 'btn small ghost', onclick: () => C.askConfirm(t('wv_exclude_q', { p: name(id) }), t('wv_exclude', { p: name(id) }), () => C.run('exclude', { player_id: id }), true) }, t('wv_exclude', { p: name(id) }))),
            h('button', { class: 'btn small danger', onclick: () => C.askConfirm(t('wv_end_q'), t('wv_end'), () => C.run('end'), true) }, t('wv_end'))));
    }

    const key = () => JSON.stringify([{ ...C.state, now: 0, onda: { ...G(), pos: 0 } }, window.SpiaApp.lang, C.netOk]);
    /** The app has a new state: if only the needle moved, only the needle changes (the finger stays on the dial). */
    function patch() {
        if (!G() || G().status !== 'play' || G().phase !== 'guess' || key() !== lastKey || !document.querySelector('.wv-dial')) return false;
        show(place());
        return true;
    }

    function playView() {
        const g = G();
        if (g.phase !== 'guess') { want = null; busyUntil = 0; }
        lastKey = key();
        const body = { clue: clueView, guess: guessView, side: sideView, reveal: revealView }[g.phase]();
        if (body.classList && body.classList.contains('pass')) return body;
        return h('div', { class: 'stack wv' }, !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            h('p', { class: 'wv-top' }, h('span', null, t('wv_round', { n: g.round, m: g.total })), g.team === null ? h('b', null, t('wv_points', { n: g.scores[0] })) : null),
            h('div', { class: 'stack' }, body, !g.me.length && g.phase !== 'guess' ? joinForm() : null, g.me.length && !mine().length ? h('p', { class: 'wv-say' }, t('wv_gone')) : null), crowd(), hostPanel());
    }

    function resultCard() {
        const g = G(), res = g.result, coop = g.rules.mode === 'coop', part = res.max ? g.scores[0] / res.max : 0;
        return h('section', { class: 'panel result wv-result' },
            h('h2', null, coop ? t('wv_rate_' + (part >= 0.75 ? 3 : part >= 0.5 ? 2 : part >= 0.25 ? 1 : 0)) : res.team === null ? t('wv_draw') : t('wv_wins', { t: team(res.team) })),
            res.reason === 'done' ? null : h('p', { class: 'muted' }, t('wv_reason_' + res.reason)),
            coop ? h('p', { class: 'wv-total' }, t('wv_out_of', { n: g.scores[0], m: res.max })) : h('p', { class: 'wv-total' }, `${team(0)} ${g.scores[0]} – ${g.scores[1]} ${team(1)}`),
            res.turns.length ? [h('h3', null, t('wv_history')), h('ol', { class: 'wv-history' }, res.turns.map((x) => h('li', null,
                h('span', null, h('b', { translate: 'no' }, x.clue || name(x.giver)), h('small', null, x.scale.map(tx).join(' ↔ '))), h('b', { class: 'n' }, '+' + x.pts))))] : null);
    }

    const roundsText = (n) => (n ? t('wv_rounds_n', { n }) : t('wv_rounds_all'));
    const summary = () => h('div', { class: 'chips' }, [t('wv_mode_' + C.state.settings.mode), roundsText(C.state.settings.rounds)].map((x) => h('span', { class: 'chip soft' }, x)));
    function settings(s, { set, host }) {
        const row = (k, values, label) => h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('wv_set_' + k)), h('span', { class: 'set-desc' }, t(`wv_set_${k}_d`))),
            h('div', { class: 'wv-tools', role: 'group', 'aria-label': t('wv_set_' + k) }, values.map((v) => h('button', {
                class: 'btn small' + (s[k] === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s[k] === v), onclick: () => set({ [k]: v }) }, label(v)))));
        return [row('mode', ['coop', 'teams'], (v) => t('wv_mode_' + v)), row('rounds', [0, 6, 10, 16], (n) => (n ? String(n) : t('wv_rounds_all')))];
    }

    return { init(core) { C = core; return { playView, resultCard, summary, settings, patch, pollMs: () => (G() && G().status === 'play' && G().phase === 'guess' ? STATE_MS : 0) }; } };
})();
