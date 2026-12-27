// public/js/vergogna/game.js
// "Cards Without Shame" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// Every round one player is the judge; the others fill the gaps of the black card with their white cards, in secret. The answers come without
// names, the judge picks one and the server says only who wrote that one. On a shared phone each local player gets their hand behind a "pass the
// phone" screen. Countdowns are drawn from the time left that the server reports, so a wrong clock changes nothing. Texts go in with textContent (h()).
window.VergognaGame = (() => {
    'use strict';
    let C = null;
    let ticker = null;

    const G = () => C.state.vergogna;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || t('someone');
    const mine = () => C.myPlayers().map((p) => p.id);
    const isMine = (pid) => mine().includes(pid);
    const isHost = () => !!C.state.is_host;
    const tx = (x) => x[(window.SpiaApp && window.SpiaApp.lang) || 'en'] || x.en;
    const LOUD = ['start', 'win', 'left', 'excluded', 'joined'];

    /** Per match UI state: deadline anchor (a new poll does not restart the countdown), the cards picked, flashes, timers. */
    function ui() {
        const g = G();
        if (!C.ui.vg || C.ui.vg.match !== g.match) C.ui.vg = { match: g.match, lastEvent: 0, flash: [], flashUntil: 0, anchor: null, timer: null, picks: [], pickKey: '' };
        return C.ui.vg;
    }

    /** What is picked now: forgotten when the round, the phase or the player with the phone changes. */
    function picks(who) {
        const u = ui(), g = G(), key = `${g.round}:${g.phase}:${who}:${g.black.c}`;
        if (u.pickKey !== key) { u.pickKey = key; u.picks = []; }
        return u.picks;
    }

    function endsAt(kind, left) {
        const u = ui(), g = G();
        const key = `${kind}:${g.round}`, due = C.state.now + left;   // the server can move the end: a shared phone that goes to its next player
        if (!u.anchor || u.anchor.key !== key || Math.abs(due - u.anchor.due) > 1.5) u.anchor = { key, due, at: Date.now() + left * 1000 };
        clearTimeout(u.timer);   // one refresh right after the time is up, without waiting for the next poll
        u.timer = setTimeout(() => { if (window.SpiaApp) window.SpiaApp.refresh(); }, Math.max(150, u.anchor.at - Date.now() + 250));
        return u.anchor.at;
    }

    const secondsTo = (at) => String(Math.max(0, Math.ceil((at - Date.now()) / 1000)));

    function counter(at) {
        const num = h('span', { class: 'vg-count', 'aria-live': 'off' }, secondsTo(at));
        clearInterval(ticker);
        ticker = setInterval(() => {
            if (!num.isConnected) { clearInterval(ticker); return; }
            num.textContent = secondsTo(at);
        }, 250);
        return num;
    }

    function countdown(at, total) {
        const left = Math.max(0, (at - Date.now()) / 1000);
        return h('div', { class: 'vg-clock' },
            h('div', { class: 'vg-bar', 'aria-hidden': 'true' }, h('div', { class: 'vg-bar-fill', style: `animation-duration:${total}s;animation-delay:-${Math.max(0, total - left).toFixed(2)}s` })),
            counter(at));
    }

    /** The countdown of a phase; nothing in a match without time. */
    const clock = (kind) => (G().q.time ? countdown(endsAt(kind, G().q.left), G().q.time) : null);
    const goalText = (n) => (n ? t('vg_goal_n', { n }) : t('vg_goal_free'));

    const evText = (e) => t('vg_ev_' + e.t, { p: e.p ? name(e.p) : '' });

    function announce() {
        const u = ui(), evs = G().events;
        const loud = evs.filter((e) => e.id > u.lastEvent && LOUD.includes(e.t));
        if (u.lastEvent && loud.length) {
            C.vibrate(loud.some((e) => e.t === 'win' && isMine(e.p)) ? [200, 60, 200] : [60, 40, 60]);
            u.flash = loud.slice(-2);
            u.flashUntil = Date.now() + 5000;
            setTimeout(() => C.scheduleRender(), 5100);
        }
        if (evs.length) u.lastEvent = evs[evs.length - 1].id;
        return Date.now() < u.flashUntil ? u.flash : [];
    }

    /** The row of players: points, who judges, who has already played (never what). */
    function stage() {
        const g = G();
        return h('ul', { class: 'vg-crowd', 'aria-label': t('vg_players') }, g.order.filter((id) => C.playerById(id)).map((id) => {
            const judge = g.judge === id, done = g.played.includes(id);
            return h('li', { class: 'vg-chip' + (g.active.includes(id) ? '' : ' gone') + (isMine(id) ? ' me' : '') + (judge ? ' judge' : '') },
                h('span', { class: 'vg-chip-name' }, name(id)),
                judge ? h('span', { class: 'vg-chip-judge' }, t('vg_judge')) : null,
                done ? h('span', { class: 'vg-chip-done', 'aria-hidden': 'true' }, '✓') : null,
                done ? h('span', { class: 'sr-only' }, t('vg_played_mark')) : null,
                h('b', { class: 'vg-chip-n' }, String(g.scores[id])));
        }));
    }

    /** The sentence of the black card with these white cards in its gaps. */
    function sentence(whites) {
        return window.VergognaFill(tx(G().black.text), whites.map(tx)).map((p) => (p.k === 'w' ? h('b', { class: 'vg-in' }, p.t)
            : p.k === 'gap' ? h('span', { class: 'vg-gap', role: 'img', 'aria-label': t('vg_gap') }, p.t) : p.t));
    }
    const blackCard = (whites = [], cls = '') => h('p', { class: 'vg-black ' + cls }, sentence(whites));

    // ---- the cards somebody wrote stay on their phone: played again with a tap, or put in another room all together ----
    const tidy = (s) => s.replace(/_{2,}/g, '____').replace(/\s+/g, ' ').trim();
    const same = (a, b) => a.kind === b.kind && a.text === b.text;
    function saved(kind) {
        let all = [];
        try { all = JSON.parse(localStorage.getItem('vergogna_mine')) || []; } catch (e) { /* none */ }
        return (Array.isArray(all) ? all : []).filter((x) => x && typeof x.text === 'string' && (kind ? x.kind === kind : ['white', 'black'].includes(x.kind)));
    }
    function save(card, stays = true) {
        const rest = saved().filter((x) => !same(x, card));
        try { localStorage.setItem('vergogna_mine', JSON.stringify((stays ? [card, ...rest] : rest).slice(0, 100))); } catch (e) { /* no room on the phone */ }
    }

    /** The card being written, drawn as the card it will be: black or white is seen at once. */
    function draft(k, id, title, hint, button, submit) {
        return h('form', { class: 'vg-draft ' + k, onsubmit: (e) => { e.preventDefault(); submit(); } },
            h('label', { for: id }, title),
            h('input', { id, type: 'text', maxlength: k === 'black' ? '130' : '80', autocomplete: 'off', enterkeyhint: 'done', 'aria-describedby': hint ? id + '-d' : null }),
            hint ? h('p', { class: 'small', id: id + '-d' }, hint) : null,
            h('button', { class: 'btn', type: 'submit' }, button));
    }

    /** During the match: write a card, or take one of the saved ones. use(text) */
    function writer(kind, use) {
        const mineSaved = saved(kind);
        const go = () => {
            const input = document.getElementById('vg-write'), text = tidy(input.value);
            if (!text) return;
            input.value = '';
            save({ kind, text }); use(text);
        };
        return h('div', { class: 'vg-writer' },
            draft(kind, 'vg-write', t('vg_write_' + kind), null, t('vg_write_use'), go),
            mineSaved.length ? h('details', null, h('summary', null, t('vg_write_saved', { n: mineSaved.length })),
                h('div', { class: 'vg-choices' }, mineSaved.map((x) => h('button', { class: 'btn small ghost', translate: 'no', onclick: () => use(x.text) }, x.text)))) : null);
    }

    function handView(m) {
        const g = G(), u = ui(), sel = picks(m.player_id), want = g.black.pick, shared = mine().length > 1;
        const at = clock('p');
        const tap = (c) => {
            C.vibrate(15);
            const i = sel.indexOf(c);
            if (i >= 0) sel.splice(i, 1); else { if (sel.length === want) sel.pop(); sel.push(c); }
            C.scheduleRender(true);
        };
        const add = (text) => {
            if (sel.includes(text)) return;
            if (sel.length === want) sel.pop();
            sel.push(text);
            C.scheduleRender(true);
        };
        const card = (c, text, own) => h('button', { class: 'vg-white' + (sel.includes(c) ? ' on' : ''), 'aria-pressed': String(sel.includes(c)), translate: own ? 'no' : null, onclick: () => tap(c) },
            text, want === 2 && sel.includes(c) ? h('span', { class: 'vg-no' }, String(sel.indexOf(c) + 1)) : null);
        // changing cards: the same hand, but a tap marks a card to give back
        const left = Math.min(m.swaps, m.hand.length), out = u.swap && u.swap.key === u.pickKey ? u.swap.cards : null;
        if (out && left) {
            const mark = (c) => { const i = out.indexOf(c); if (i >= 0) out.splice(i, 1); else if (out.length < left) out.push(c); C.vibrate(15); C.scheduleRender(true); };
            const change = async () => { if (await C.run('swap', { player_id: m.player_id, cards: [...out] })) { u.swap = null; u.picks = []; C.scheduleRender(true); } };
            return C.section(t('vg_swap_t'), at, blackCard(), h('p', { class: 'vg-hint' }, t('vg_swap_d', { n: left })),
                h('div', { class: 'vg-hand', role: 'group', 'aria-label': t('vg_swap_t') }, m.hand.map((x) => h('button', {
                    class: 'vg-white' + (out.includes(x.c) ? ' out' : ''), 'aria-pressed': String(out.includes(x.c)), onclick: () => mark(x.c) }, tx(x.text)))),
                h('button', { class: 'btn primary big vg-send', disabled: !out.length, onclick: change }, t('vg_swap_go', { n: out.length })),
                h('button', { class: 'btn ghost', onclick: () => { u.swap = null; C.scheduleRender(true); } }, t('cancel')));
        }
        const send = async () => {
            C.vibrate(25);
            if (await C.run('play', { player_id: m.player_id, cards: [...sel], black: g.black.c })) { C.ui.passed = null; u.picks = []; }
        };
        return C.section(shared ? t('vg_hand_of', { p: name(m.player_id) }) : t('vg_your_hand'), at,
            blackCard(sel.map((c) => (typeof c === 'string' ? { text: { en: c } } : m.hand.find((x) => x.c === c))).filter(Boolean).map((x) => x.text)),
            h('p', { class: 'vg-hint' }, t(want === 2 ? 'vg_pick_two' : 'vg_pick_one')),
            left ? h('button', { class: 'btn small ghost', onclick: () => { u.swap = { key: u.pickKey, cards: [] }; C.scheduleRender(true); } }, t('vg_swap_open', { n: left })) : null,
            h('div', { class: 'vg-hand', role: 'group', 'aria-label': t('vg_your_hand') }, 
                sel.filter((c) => typeof c === 'string').map((c) => card(c, c, true)), m.hand.map((x) => card(x.c, tx(x.text)))),
            g.rules.write ? writer('white', add) : null,
            h('button', { class: 'btn primary big vg-send', disabled: sel.length !== want, onclick: send }, t('vg_send')));
    }

    function roundView() {
        const g = G(), todo = g.me.find((m) => m.active && !m.judge && !m.played);
        const boss = g.rules.write && !g.played.length && g.me.find((m) => m.judge && m.active);   // the judge of this round is here and may write the black card
        const write = boss ? writer('black', async (text) => { if (await C.run('black', { player_id: boss.player_id, text })) ui().kept = g.round; }) : null;
        if (boss && todo && ui().kept !== g.round) {   // one phone for more players: the judge first
            return C.section(t('vg_judge_is', { p: name(boss.player_id) }), clock('p'), blackCard(), write,
                h('button', { class: 'btn primary big', onclick: () => { ui().kept = g.round; C.scheduleRender(true); } }, t('vg_write_keep')));
        }
        if (todo) {
            if (mine().length > 1 && C.ui.passed !== todo.player_id) {
                clock('p');
                return C.passView(todo.player_id, t('vg_pass_to'), () => { C.ui.passed = todo.player_id; C.ui.heldOnce = null; C.scheduleRender(); });
            }
            return handView(todo);
        }
        const v = { n: g.played.length, m: g.active.length - 1 }, judge = g.me.some((m) => m.judge && m.active);
        return C.section(judge ? t('vg_you_judge') : t('vg_judge_is', { p: name(g.judge) }), clock('p'), blackCard(),
            g.me.length ? h('p', { class: 'vg-wait' }, !g.me.some((m) => m.active) ? t('vg_gone') : t(judge ? 'vg_wait_judge' : 'vg_wait_play', v)) : null, write);
    }

    function judgeView() {
        const g = G(), judge = g.me.find((m) => m.judge && m.active), sel = picks('judge');
        const list = g.answers.map((whites, i) => (judge ? h('button', {
            class: 'vg-answer' + (sel[0] === i ? ' on' : ''), 'aria-pressed': String(sel[0] === i),
            onclick: () => { C.vibrate(15); sel[0] = i; C.scheduleRender(true); },
        }, sentence(whites)) : h('p', { class: 'vg-answer' }, sentence(whites))));
        return C.section(judge ? t('vg_you_judge') : t('vg_answers'), clock('j'),
            h('p', { class: 'vg-hint' }, judge ? t('vg_choose_hint') : t('vg_judge_thinks', { p: name(g.judge) })),
            h('div', { class: 'vg-answers' }, list),
            judge ? h('button', { class: 'btn primary big vg-send', disabled: sel[0] === undefined, onclick: () => { C.vibrate(25); C.run('choose', { player_id: judge.player_id, idx: sel[0] }); } }, t('vg_choose')) : null);
    }

    function revealView() {
        const g = G(), r = g.reveal, free = g.next_left === null;   // no clock: the players go on by themselves
        const rest = g.answers.filter((_, i) => i !== r.i);
        return C.section(r.p ? t('vg_wins', { p: name(r.p) }) : t('vg_nobody'), blackCard(r.i === null ? [] : g.answers[r.i], r.p ? 'won' : ''),
            rest.length ? h('h3', { class: 'vg-h3' }, t(r.p ? 'vg_others' : 'vg_answers')) : null,
            rest.length ? h('ul', { class: 'vg-rest' }, rest.map((whites) => h('li', null, whites.map(tx).join(' + ')))) : null,
            free ? null : h('p', { class: 'vg-next muted small' }, t(r.last ? 'vg_results_in' : 'vg_next_in'), ' ', counter(endsAt('r', g.next_left))),
            isHost() || (free && g.me.some((m) => m.active)) ? h('button', { class: 'btn' + (free ? ' primary big' : ' ghost'), onclick: () => C.run('next') }, t(r.last ? 'vg_see_results' : 'vg_next')) : null,
            isHost() && !g.rules.goal && !r.last ? doneButton() : null);
    }

    /** Somebody comes in while the others play: their name, and they have their cards. */
    function joinForm() {
        const add = async () => {
            const input = document.getElementById('vg-join'), name = input.value.trim();
            if (name && await C.run('player_add', { name })) { const again = document.getElementById('vg-join'); if (again) again.value = ''; }
        };
        return h('form', { class: 'add-row', onsubmit: (e) => { e.preventDefault(); add(); } },
            h('input', { id: 'vg-join', maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('player_name'), 'aria-label': t('player_name') }),
            h('button', { class: 'btn primary', type: 'submit' }, t('vg_join_go')));
    }

    /** Ends the match: without points to reach it is how it always ends. */
    const doneButton = () => {
        const k = G().rules.goal ? 'vg_end' : 'vg_done';
        return h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t(k + '_q'), t(k), () => C.run('end'), true) }, t(k));
    };

    function hostPanel() {
        if (!isHost()) return null;
        const g = G(), waiting = !g.rules.time && ['play', 'judge'].includes(g.phase);
        return h('details', { class: 'panel vg-host' },
            h('summary', null, t('vg_host_tools')),
            waiting ? h('button', { class: 'btn ghost', onclick: () => C.run('skip', { phase: g.phase }) }, t('vg_skip_' + g.phase)) : null,
            h('div', { class: 'vg-exclude' }, G().active.filter((id) => C.playerById(id)).map((id) => h('button', {
                class: 'btn small ghost', onclick: () => C.askConfirm(t('vg_exclude_q', { p: name(id) }), t('vg_exclude', { p: name(id) }), () => C.run('exclude', { player_id: id }), true),
            }, t('vg_exclude', { p: name(id) })))),
            g.me.length ? h('div', null, h('p', { class: 'small' }, t('vg_join_here')), joinForm()) : null,
            doneButton());
    }

    function playView() {
        const g = G(), flash = announce();
        return h('div', { class: 'stack vg' },
            !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            flash.length ? h('div', { class: 'vg-flash', role: 'status' }, flash.map((e) => h('div', null, evText(e)))) : null,
            h('div', { class: 'vg-top' }, h('span', null, t('vg_round_n', { n: g.round })), h('span', null, goalText(g.rules.goal))),
            stage(),
            g.me.length ? null : C.section(t('vg_join_t'), null, h('p', { class: 'vg-hint' }, t('vg_join_d')), joinForm()),
            g.phase === 'play' ? roundView() : g.phase === 'judge' ? judgeView() : revealView(),
            hostPanel());
    }

    function resultCard() {
        const res = G().result || { reason: 'host_ended', rows: [], winners: [] };
        return h('section', { class: 'panel result vg-result' },
            h('div', { class: 'stamp result-stamp' }, t('vg_standings')),
            h('div', { class: 'muted' }, t('vg_reason_' + res.reason)),
            h('ol', { class: 'vg-standings' }, res.rows.filter((r) => C.playerById(r.p)).map((r, i) => h('li', { class: 'vg-stand' + (res.winners.includes(r.p) ? ' first' : '') },
                h('span', { class: 'vg-stand-rank', 'aria-hidden': 'true' }, String(i + 1)),
                h('b', { class: 'vg-stand-name' }, name(r.p)),
                h('span', { class: 'vg-stand-n' }, t('vg_pts_n', { n: r.pts }))))));
    }

    /** The decks, as in VERGOGNA_DECKS of api/vergogna_lib.php: the number is the place, the name is the setting. From 3 on, one for each country, then the whole world and the memes. */
    const DECKS = ['always', 'news', 'adult', 'italy', 'spain', 'france', 'germany', 'uk', 'usa', 'world', 'meme'];
    const COUNTRIES = DECKS.slice(3).filter((d) => d !== 'world' && d !== 'meme');
    const deckSize = (i) => { const [b, w] = C.state.cards.decks[i]; return t('vg_deck_n', { b, w }); };

    function summary() {
        const s = C.state.settings, c = C.state.cards;
        const all = c.n + c.decks.reduce((n, [b, w], i) => n + (!i || s[DECKS[i]] ? b + w : 0), 0);
        return h('div', { class: 'chips' }, [t('vg_cards_n', { n: all }), goalText(s.goal), s.time ? t('vg_seconds_n', { n: s.time }) : t('vg_time_free'), s.news ? t('vg_set_news') : null, s.adult ? t('vg_set_adult') : null, s.world ? t('vg_set_world') : null, s.meme ? t('vg_set_meme') : null, ...COUNTRIES.filter((c) => s[c]).map((c) => t('vg_set_' + c)), s.write ? t('vg_set_write') : null].filter(Boolean).map((c) => h('span', { class: 'chip soft' }, c)));
    }

    function settings(s, { set, toggle, host }) {
        const choice = (key, values, title, desc, text) => h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t(title)), h('span', { class: 'set-desc' }, t(desc))),
            h('div', { class: 'vg-choices', role: 'group', 'aria-label': t(title) }, values.map((v) => h('button', {
                class: 'btn small' + (s[key] === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s[key] === v), onclick: () => set({ [key]: v }),
            }, text(v)))));
        return [
            toggle('news', t('vg_set_news'), t('vg_set_news_d') + ' ' + deckSize(1)),
            toggle('adult', t('vg_set_adult'), t('vg_set_adult_d') + ' ' + deckSize(2)),
            toggle('world', t('vg_set_world'), t('vg_set_world_d') + ' ' + deckSize(DECKS.indexOf('world'))),
            toggle('meme', t('vg_set_meme'), t('vg_set_meme_d') + ' ' + deckSize(DECKS.indexOf('meme'))),
            h('div', { class: 'set-row' },
                h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('vg_countries')), h('span', { class: 'set-desc' }, t('vg_countries_d'))),
                h('div', { class: 'vg-choices', role: 'group', 'aria-label': t('vg_countries') }, COUNTRIES.map((c) => h('button', {
                    class: 'btn small' + (s[c] ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(!!s[c]), onclick: () => set({ [c]: !s[c] }),
                }, t('vg_set_' + c) + ' (' + C.state.cards.decks[DECKS.indexOf(c)].reduce((a, b) => a + b) + ')')))),
            toggle('write', t('vg_set_write'), t('vg_set_write_d')),
            choice('goal', [0, 3, 5, 7, 10], 'vg_set_goal', 'vg_set_goal_d', (v) => (v ? String(v) : t('vg_free'))),
            choice('time', [0, 45, 60, 90], 'vg_set_time', 'vg_set_time_d', (v) => (v ? t('vg_seconds_n', { n: v }) : t('vg_free'))),
        ];
    }

    /** The waiting room: the cards this group writes. They are in the next match here, and an admin may put them in everybody's deck. */
    let kind = 'white';
    function roomEnd() {
        const c = C.state.cards, back = saved().filter((x) => !c.mine.some((y) => same(x, y)));
        const add = async () => {
            const input = document.getElementById('vg-card'), text = tidy(input.value);
            if (!text) return;
            input.value = '';
            const r = await C.run('card_add', { kind, text }, t('vg_own_added'));
            if (r) save({ kind, text });
            const again = document.getElementById('vg-card');   // the panel was drawn again meanwhile
            if (again) { if (!r) again.value = text; again.focus(); }
        };
        return [C.section(t('vg_own'),
            h('p', { class: 'muted small' }, t('vg_own_d')),
            h('div', { class: 'vg-kinds', role: 'group', 'aria-label': t('vg_own') }, ['white', 'black'].map((k) => h('button', {
                class: 'vg-kind ' + k, 'aria-pressed': String(kind === k), onclick: () => { kind = k; C.scheduleRender(true); },
            }, h('b', null, t('vg_own_' + k)), h('span', null, t('vg_own_' + k + '_s'))))),
            draft(kind, 'vg-card', t('vg_own_' + kind), t('vg_own_' + kind + '_d'), t('vg_own_add_' + kind), add),
            back.length ? h('button', { class: 'btn ghost', onclick: () => C.run('card_add', { cards: back.map(({ kind: k, text }) => ({ kind: k, text })) }) }, t('vg_own_back', { n: back.length })) : null,
            c.n ? h('p', { class: 'small' }, t('vg_own_n', { n: c.n })) : null,
            c.mine.length ? h('ul', { class: 'vg-own-list' }, c.mine.map((x) => h('li', { class: x.kind }, h('span', { class: 'sr-only' }, t('vg_own_' + x.kind) + ': '), h('span', { translate: 'no' }, x.text),
                h('button', { class: 'btn small ghost', 'aria-label': t('vg_own_remove') + ': ' + x.text, onclick: () => { save({ kind: x.kind, text: x.text }, false); C.run('card_remove', { id: x.id }); } }, '✕')))) : null)];
    }

    /** A new room starts with the countries of the language it is opened in: outside Italy nobody knows the people of the Italian deck. */
    const HOME = { it: ['italy'], es: ['spain'], fr: ['france'], de: ['germany'], en: ['uk', 'usa'] };
    const lobbySettings = () => Object.fromEntries((HOME[window.SpiaApp.lang] || []).map((c) => [c, true]));

    return { init(core) { C = core; return { playView, resultCard, summary, settings, roomEnd, lobbySettings }; } };
})();
