// public/js/codenames/game.js
// "Codenames" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// The server sends the colour map ("key") only to the phones of the captains (and to everybody when the match is over): here a covered
// card gets its colour from G().key, never from anything else. Captains also get a letter on each card, so colour is not the only cue.
// All user text (names, clue words) goes in with textContent (h()).
window.CodenamesGame = (() => {
    'use strict';
    let C = null;

    const G = () => C.state.codenames;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const team = (x) => t('cn_team_' + x);
    const MARK = { r: 'R', b: 'B', n: '·', a: '☠' };

    /** My active players of one kind: captains of the team on the move, or guessers of it. */
    const meList = () => G().me.filter((m) => m.active);
    const myCaptainNow = () => meList().find((m) => m.captain && m.team === G().turn);
    const myGuesserNow = () => meList().find((m) => !m.captain && m.team === G().turn);

    function evText(e) {
        const g = G();
        switch (e.t) {
            case 'start': return t('cn_ev_start');
            case 'turn': return t('cn_ev_turn', { team: team(e.team) });
            case 'clue': return e.word ? t('cn_ev_clue', { team: team(e.team), word: e.word, n: e.n }) : t('cn_ev_clue_spoken', { team: team(e.team), n: e.n });
            case 'flip': return t('cn_ev_flip', { p: name(e.p), w: (g.cards[e.i] || {}).w || '?', c: t('cn_color_' + e.c) });
            case 'left': return t('cn_ev_left', { p: name(e.p) });
            case 'captain': return t('cn_ev_captain', { p: name(e.p) });
            case 'end': return t('cn_ev_end');
            default: return '';
        }
    }

    /** Vibrate when a new card is uncovered or the match ends. */
    function announce() {
        const g = G();
        if (!C.ui.cn || C.ui.cn.match !== g.match) C.ui.cn = { match: g.match, last: 0 };
        const u = C.ui.cn, evs = g.events;
        if (u.last && evs.some((e) => e.id > u.last && (e.t === 'flip' || e.t === 'end'))) C.vibrate([60, 40, 60]);
        if (evs.length) u.last = evs[evs.length - 1].id;
    }

    function banner() {
        const g = G();
        const mine = g.me.find((m) => m.active);
        let line = null;
        if (!mine) line = t(g.me.length ? 'cn_you_out' : 'cn_watching');
        else if (g.me.some((m) => m.active && m.captain)) line = t('cn_you_cap', { team: team(g.me.find((m) => m.active && m.captain).team) });
        else line = t('cn_you_guess', { team: team(mine.team) });
        return h('div', { class: 'cn-top' },
            h('div', { class: 'cn-score' }, ['r', 'b'].map((x) => h('span', { class: `cn-pill cn-${x}` + (g.turn === x && g.status === 'play' ? ' on' : '') }, t('cn_cards_left', { team: team(x), n: g.left[x] })))),
            g.status === 'play' ? h('p', { class: 'cn-turn', role: 'status' }, t('cn_turn_of', { team: team(g.turn) })) : null,
            h('p', { class: 'small' }, line));
    }

    function clueLine() {
        const g = G();
        if (!g.clue || g.phase !== 'guess') return null;
        return h('div', { class: `cn-clue cn-${g.clue.team}`, role: 'status' },
            h('span', { class: 'small' }, t('cn_clue_is')), ' ',
            h('b', { class: 'cn-clue-word' }, g.clue.word || t('cn_clue_spoken')), ' ',
            h('b', { class: 'cn-clue-n' }, String(g.clue.number)),
            h('span', { class: 'small cn-left' }, ' · ' + t('cn_guesses_left', { n: g.guesses })));
    }

    function board() {
        const g = G();
        const guesser = g.status === 'play' && g.phase === 'guess' ? myGuesserNow() : null;
        return h('div', { class: 'cn-board', lang: g.rules.lang, role: 'group', 'aria-label': t('cn_board') }, g.cards.map((c, i) => {
            const col = c.up ? c.c : null;
            const key = !c.up && g.key ? g.key[i] : null;   // the secret colour: only present for captains / after the end
            const cls = 'cn-card' + (col ? ` up up-${col}` : '') + (key ? ` key key-${key}` : '');
            const label = c.w + (col ? ', ' + t('cn_color_' + col) : '') + (key ? ', ' + t('cn_key_' + key) : '');
            const btn = h('button', {
                class: cls, style: `--n:${Math.min(9, Math.max(5, c.w.length))}`, type: 'button', 'aria-label': label,
                disabled: !guesser || c.up,
                onclick: () => { C.vibrate(20); C.run('guess', { player_id: guesser.player_id, idx: i }); },
            }, h('span', { class: 'cn-word' }, c.w), key ? h('span', { class: 'cn-mark', 'aria-hidden': 'true' }, MARK[key]) : null);
            return btn;
        }));
    }

    function clueForm(m) {
        const g = G();
        const word = h('input', { id: 'cn-word', class: 'cn-input', type: 'text', maxlength: '24', placeholder: t('cn_clue_ph'), autocomplete: 'off', autocapitalize: 'off', 'aria-label': t('cn_clue_label') });
        const num = h('select', { id: 'cn-num', class: 'cn-num', 'aria-label': t('cn_number_label') }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => h('option', { value: String(n) }, String(n))));
        const give = (e) => {
            e.preventDefault();
            C.vibrate(25);
            C.run('clue', { player_id: m.player_id, word: word.value.trim(), number: parseInt(num.value, 10) });
        };
        return h('form', { class: `cn-form cn-${g.turn}`, onsubmit: give },
            h('label', { class: 'small', for: 'cn-word' }, t('cn_clue_label')),
            h('div', { class: 'cn-row' }, word, num),
            h('button', { class: 'btn primary big', type: 'submit' }, t('cn_give_clue')));
    }

    function controls() {
        const g = G();
        if (g.status !== 'play') return null;
        if (g.phase === 'clue') {
            const cap = myCaptainNow();
            return cap ? clueForm(cap) : h('p', { class: 'cn-wait', role: 'status' }, t('cn_wait_clue', { team: team(g.turn) }));
        }
        const gs = myGuesserNow();
        if (gs) {
            return h('div', { class: 'cn-actions' }, h('p', { class: 'small' }, t('cn_tap_hint')),
                h('button', { class: 'btn ghost', disabled: g.made < 1, onclick: () => { C.vibrate(15); C.run('pass', { player_id: gs.player_id }); } }, t('cn_end_turn')));
        }
        if (myCaptainNow()) return h('p', { class: 'cn-wait' }, t('cn_captain_wait'));
        return h('p', { class: 'cn-wait' }, t('cn_other_turn'));
    }

    function teams() {
        const g = G();
        return h('div', { class: 'cn-teams' }, ['r', 'b'].map((x) => h('div', { class: `cn-team cn-${x}` },
            h('h3', null, team(x)),
            h('ul', null, g.order.filter((id) => C.playerById(id) && g.team[id] === x).map((id) => h('li', { class: g.active.includes(id) ? '' : 'gone' },
                name(id), g.cap[x] === id ? h('span', { class: 'small' }, ' · ' + t('cn_captain_mark')) : null))))));
    }

    function hostPanel() {
        if (!C.state.is_host) return null;
        return h('details', { class: 'panel' },
            h('summary', null, t('cn_host_tools')),
            h('p', { class: 'small muted' }, t('cn_host_note')),
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('cn_end_q'), t('cn_end'), () => C.run('end'), true) }, t('cn_end')));
    }

    function playView() {
        const g = G();
        announce();
        return h('div', { class: 'stack cn' },
            !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            banner(), clueLine(), board(), controls(),
            C.section(t('cn_teams'), teams()),
            C.section(t('cn_feed_title'), h('ol', { class: 'cn-feed' }, g.events.slice(-8).reverse().map((e) => h('li', null, evText(e))))),
            hostPanel());
    }

    function resultCard() {
        const g = G();
        const res = g.result || { winner: null, reason: 'host_ended' };
        return h('section', { class: 'panel result' },
            h('div', { class: 'stamp result-stamp' }, t('cn_standings')),
            h('h2', { class: res.winner ? `cn-${res.winner}` : '' }, res.winner ? t('cn_winner', { team: team(res.winner) }) : t('cn_no_winner')),
            h('div', { class: 'muted' }, t('cn_reason_' + res.reason)),
            h('p', { class: 'small' }, t('cn_map_revealed')),
            board());
    }

    function summary() {
        return h('div', { class: 'chips' }, h('span', { class: 'chip soft' }, t('cn_lang_' + C.state.settings.lang)));
    }

    function settings(s, { set, host }) {
        return [h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('cn_set_lang')), h('span', { class: 'set-desc' }, t('cn_set_lang_d'))),
            h('div', { role: 'group', 'aria-label': t('cn_set_lang') }, ['it', 'en'].map((v) => h('button', {
                class: 'btn small' + (s.lang === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s.lang === v), onclick: () => set({ lang: v }),
            }, t('cn_lang_' + v)))))];
    }

    return {
        init(core) {
            C = core;
            return { playView, resultCard, summary, settings };
        },
    };
})();
