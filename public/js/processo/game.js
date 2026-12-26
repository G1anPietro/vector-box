// public/js/processo/game.js
// "The trial" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// The page is read, then put down: the trial happens aloud. The phone of the prosecutor and of the lawyer shows two secret pieces of evidence, the
// jurors vote in secret. On a shared phone whatever is secret comes behind a "pass the phone" screen. The clock is drawn from the time left that
// the server reports. Texts go in with textContent (h()).
window.ProcessoGame = (() => {
    'use strict';
    let C = null;
    let ticker = null;

    const G = () => C.state.processo;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id);
    const isHost = () => !!C.state.is_host;
    const mine = () => G().me.filter((m) => m.active).map((m) => m.player_id);
    const shared = () => C.myPlayers().length > 1;
    const LANGS = ['it', 'en', 'es', 'fr', 'de'];
    const tx = (row) => row[LANGS.indexOf(window.SpiaApp.lang)] || row[1];
    const ROLES = ['prosecutor', 'defendant', 'lawyer'];
    const roleOf = (id) => ROLES.find((r) => G()[r] === id) || 'jury';

    /** Per match UI state: who has read the evidence on a shared phone, what is picked, the end of the clock. */
    function ui() {
        const g = G();
        if (!C.ui.pc || C.ui.pc.match !== g.match) C.ui.pc = { match: g.match, key: '', guilty: null, best: null, pick: null, read: [], clock: null };
        const u = C.ui.pc, key = `${g.round}:${g.defendant}:${g.phase}`;
        if (u.key !== key) Object.assign(u, { key, guilty: null, best: null, pick: null, read: [] });
        return u;
    }

    /** One of the three in the courtroom: a black robe with its white bib, and the name. */
    function figure(role) {
        const g = G(), id = g[role], on = g.speaker === id, NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 80 96');
        svg.setAttribute('aria-hidden', 'true');
        for (const [d, cls] of [['M8 96V56Q8 38 28 35L40 44L52 35Q72 38 72 56V96Z', 'robe'], ['M40 5a14 15 0 1 0 .1 0Z', 'head'],
            role === 'defendant' ? ['M14 46h52v5h-52ZM14 57h52v5h-52ZM14 68h52v5h-52ZM14 79h52v5h-52Z', 'bars'] : ['M34 36h12l3 22l-9 6l-9-6Z', 'bib']]) {
            const p = document.createElementNS(NS, 'path');
            p.setAttribute('d', d); p.setAttribute('class', cls);
            svg.append(p);
        }
        return h('li', { class: 'pc-who ' + role + (on ? ' on' : '') + (C.myPlayers().some((p) => p.id === id) ? ' me' : ''), 'aria-current': on ? 'true' : null }, svg,
            h('span', { class: 'pc-role' }, t('pc_r_' + role)), h('b', { translate: 'no' }, name(id)));
    }
    const court = () => h('ul', { class: 'pc-court' }, ROLES.map(figure));

    const charge = () => h('p', { class: 'pc-charge' }, h('b', { translate: 'no' }, name(G().defendant)), ' ', tx(G().charge), '.');

    /** Everybody with their points; while the jury votes, who has done it (never what). */
    function crowd() {
        const g = G();
        return h('ul', { class: 'pc-crowd', 'aria-label': t('pc_players') }, g.order.filter((id) => C.playerById(id)).map((id) => {
            const done = g.voted.includes(id);
            return h('li', { class: 'pc-chip' + (g.active.includes(id) ? '' : ' gone') + (done ? ' done' : '') },
                h('span', { translate: 'no' }, name(id)), done ? h('span', { role: 'img', 'aria-label': t('pc_voted_mark') }, '✓') : null, h('b', null, String(g.scores[id])));
        }));
    }

    const cards = (list) => h('ol', { class: 'pc-cards' }, list.map((x, i) => h('li', null, h('small', null, t('pc_evidence_n', { n: i + 1 })), tx(x))));
    const evidence = (m) => h('section', { class: 'pc-evidence' }, h('h3', null, t('pc_evidence')), cards(m.evidence), h('p', null, t('pc_evidence_d')));

    /** What each player of this phone is in this trial. */
    function whoAmI() {
        const g = G();
        if (!g.me.length) return joinForm();
        if (!mine().length) return h('p', { class: 'pc-me' }, t('pc_gone'));
        if (shared()) return null;
        return h('p', { class: 'pc-me' }, t('pc_you_' + roleOf(mine()[0]), { p: name(g.defendant) }));
    }

    function chargeView() {
        const g = G(), u = ui(), holders = g.me.filter((m) => m.evidence.length);
        const next = shared() && holders.find((m) => !u.read.includes(m.player_id));
        if (next) {
            if (C.ui.passed !== next.player_id) return C.passView(next.player_id, t('pc_pass_evidence'), () => { C.ui.passed = next.player_id; C.scheduleRender(); });
            return h('div', { class: 'stack' }, charge(), h('p', { class: 'pc-me' }, t('pc_you_' + roleOf(next.player_id), { p: name(g.defendant) })), evidence(next),
                h('button', { class: 'btn primary big', onclick: () => { u.read.push(next.player_id); C.ui.passed = null; C.scheduleRender(true); } }, t('pc_read')));
        }
        const boss = mine().includes(g.prosecutor);
        return [charge(), whoAmI(), shared() ? null : holders.map(evidence),
            boss || (isHost() && shared()) ? h('button', { class: 'btn primary big', onclick: () => C.run('next', { step: g.step }) }, t('pc_begin'))
                : h('p', { class: 'pc-wait' }, t('pc_begin_wait', { p: name(g.prosecutor) }))];
    }

    /** The big clock. At zero it says so and stays there: the server moves on a little later, nobody is cut off. */
    function clock() {
        const g = G(), u = ui(), key = `${g.round}:${g.defendant}:${g.step}`;
        if (g.left === null) return h('p', { class: 'pc-noclock' }, t('pc_no_clock'));
        const due = C.state.now + g.left;
        if (!u.clock || u.clock.key !== key || (g.left > 0 && Math.abs(due - u.clock.due) > 1.5)) u.clock = { key, due, at: Date.now() + g.left * 1000, rang: g.left <= 0 };
        const num = h('b', { role: 'timer', 'aria-label': t('pc_secs') }), text = h('p', { class: 'pc-over', role: 'status' }), box = h('div', { class: 'pc-clock' }, num, text);
        const at = u.clock.at, all = g.rules.time;
        const show = () => {
            const s = Math.max(0, Math.ceil((at - Date.now()) / 1000));
            num.textContent = String(s);
            box.style.setProperty('--p', Math.min(1, s / all));
            box.classList.toggle('over', !s);
            if (!s && !text.textContent) text.textContent = t('pc_over');
            if (!s && !u.clock.rang) { u.clock.rang = true; if (mine().includes(G().speaker)) C.vibrate([120, 80, 120]); }
        };
        show();
        clearInterval(ticker);
        ticker = setInterval(() => { if (box.isConnected) show(); else clearInterval(ticker); }, 250);
        return box;
    }

    function speechView() {
        const g = G(), me = mine().includes(g.speaker), next = () => { C.vibrate(20); C.run('next', { step: g.step }); };
        const holders = g.me.filter((m) => m.evidence.length && (!shared() || m.player_id === g.speaker));
        return [charge(),
            h('div', { class: 'pc-floor' }, h('h2', null, t('pc_talk_' + g.step)), h('p', { class: 'pc-speaker', translate: 'no' }, name(g.speaker)),
                me && !shared() ? h('p', null, t('pc_your_word')) : null, clock()),
            shared() ? holders.map((m) => h('details', { class: 'pc-fold' }, h('summary', null, t('pc_evidence')), cards(m.evidence))) : [holders.map(evidence), g.me.length ? null : whoAmI()],
            me ? h('button', { class: 'btn primary big', onclick: next }, t('pc_done_talk')) : isHost() ? h('button', { class: 'btn ghost', onclick: next }, t('pc_skip_talk')) : null];
    }

    const choice = (on, attrs, ...kids) => h('button', { ...attrs, class: attrs.class + (on ? ' on' : ''), 'aria-pressed': String(on) }, kids);

    function voteView() {
        const g = G(), u = ui(), juror = g.jury.find((id) => mine().includes(id) && !g.voted.includes(id));
        if (!juror) {
            return [charge(), h('p', { class: 'pc-wait', role: 'status' }, t('pc_vote_wait', { n: g.voted.length, m: g.jury.length })), g.me.length ? null : whoAmI(),
                isHost() ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('pc_count_now')) : null];
        }
        if (shared() && C.ui.passed !== juror) return C.passView(juror, t('pc_pass_vote'), () => { C.ui.passed = juror; u.guilty = u.best = null; C.scheduleRender(); });
        const set = (patch) => { C.vibrate(15); Object.assign(u, patch); C.scheduleRender(true); };
        const send = async () => {
            C.vibrate(25);
            if (await C.run('vote', { player_id: juror, guilty: u.guilty, best: u.best })) { C.ui.passed = null; u.guilty = u.best = null; C.scheduleRender(true); }
        };
        return h('div', { class: 'stack' }, h('h2', null, shared() ? t('pc_vote_of', { p: name(juror) }) : t('pc_vote_t')), charge(),
            h('div', { class: 'pc-two', role: 'group', 'aria-label': t('pc_vote_t') },
                choice(u.guilty === true, { class: 'pc-pick guilty', onclick: () => set({ guilty: true }) }, t('pc_guilty')),
                choice(u.guilty === false, { class: 'pc-pick innocent', onclick: () => set({ guilty: false }) }, t('pc_innocent'))),
            h('h3', null, t('pc_best_q')),
            h('div', { class: 'pc-three', role: 'group', 'aria-label': t('pc_best_q') }, ['prosecutor', 'lawyer', 'defendant'].map((r) => choice(u.best === g[r], { class: 'pc-pick', onclick: () => set({ best: g[r] }) },
                h('small', null, t('pc_r_' + r)), h('span', { translate: 'no' }, name(g[r]))))),
            h('button', { class: 'btn primary big', disabled: u.guilty === null || u.best === null, onclick: send }, t('pc_vote_go')));
    }

    const stamp = () => {
        const v = G().verdict;
        return [h('p', { class: 'pc-stamp ' + (v.guilty ? 'guilty' : 'innocent'), role: 'status' }, t(v.guilty ? 'pc_guilty' : 'pc_innocent')),
            h('p', { class: 'pc-count' }, v.g + v.i ? t('pc_votes', { g: v.g, i: v.i }) : t('pc_no_votes'))];
    };

    function sentenceView() {
        const g = G(), u = ui(), who = g.pickers.find((id) => mine().includes(id) && !g.voted.includes(id));
        const send = async () => { C.vibrate(25); if (await C.run('sentence', { player_id: who, pick: u.pick })) { u.pick = null; C.scheduleRender(true); } };
        const jury = g.pickers.length > 1 || g.pickers[0] !== g.prosecutor;
        return [stamp(), h('h2', null, t('pc_pick_t', { p: name(g.defendant) })),
            who && shared() ? h('p', { class: 'pc-wait' }, t('pc_pick_one', { p: name(who) })) : h('p', { class: 'pc-wait' }, jury ? t('pc_pick_jury', { n: g.voted.length, m: g.pickers.length }) : t('pc_pick_one', { p: name(g.pickers[0]) })),
            who ? h('div', { class: 'pc-options', role: 'group', 'aria-label': t('pc_pick_t', { p: name(g.defendant) }) }, g.options.map((o, i) => choice(u.pick === i, { class: 'pc-pick', onclick: () => { C.vibrate(15); u.pick = i; C.scheduleRender(true); } }, tx(o))))
                : h('ul', { class: 'pc-options' }, g.options.map((o) => h('li', { class: 'pc-pick' }, tx(o)))),
            who ? h('button', { class: 'btn primary big', disabled: u.pick === null, onclick: send }, t('pc_pick_go')) : null,
            isHost() && !who ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('pc_pick_now')) : null];
    }

    function verdictView() {
        const g = G(), v = g.verdict;
        return [stamp(), charge(),
            g.sentence ? h('div', { class: 'pc-sentence' }, h('small', null, t('pc_sentence')), h('p', null, tx(g.sentence))) : v.i ? h('p', { class: 'pc-wait' }, t('pc_free', { p: name(g.defendant) })) : null,
            v.best.length ? h('p', { class: 'pc-best' }, t('pc_best_is', { p: v.best.map(name).join(', ') })) : null,
            h('ul', { class: 'pc-gain' }, Object.entries(v.gain).map(([p, n]) => h('li', null, h('span', { translate: 'no' }, name(+p)), h('b', null, '+' + n)))),
            isHost() || mine().length ? h('button', { class: 'btn primary big', onclick: () => C.run('next') }, t(g.round >= g.total ? 'pc_see_results' : 'pc_next')) : null];
    }

    /** Somebody opens the link while the others play: a name, and they are on the jury. */
    function joinForm() {
        const add = async () => { const name = document.getElementById('pc-join').value.trim(); if (name) await C.run('player_add', { name }); };
        return h('form', { class: 'pc-join', onsubmit: (e) => { e.preventDefault(); add(); } }, h('label', { for: 'pc-join' }, t('pc_late')),
            h('input', { id: 'pc-join', maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('player_name') }),
            h('button', { class: 'btn primary', type: 'submit' }, t('pc_late_go')));
    }

    function hostPanel() {
        if (!isHost()) return null;
        const g = G(), mayOpen = g.phase === 'charge' && !mine().includes(g.prosecutor) && !shared();
        return h('details', { class: 'pc-fold' }, h('summary', null, t('pc_host_tools')),
            h('div', { class: 'pc-tools' }, mayOpen ? h('button', { class: 'btn small ghost', onclick: () => C.run('next', { step: g.step }) }, t('pc_begin')) : null,
                g.active.filter((id) => C.playerById(id)).map((id) => h('button', { class: 'btn small ghost', onclick: () => C.askConfirm(t('pc_exclude_q', { p: name(id) }), t('pc_exclude', { p: name(id) }), () => C.run('exclude', { player_id: id }), true) }, t('pc_exclude', { p: name(id) }))),
                h('button', { class: 'btn small danger', onclick: () => C.askConfirm(t('pc_end_q'), t('pc_end'), () => C.run('end'), true) }, t('pc_end'))));
    }

    function playView() {
        const g = G(), body = { charge: chargeView, speech: speechView, vote: voteView, sentence: sentenceView, verdict: verdictView }[g.phase]();
        if (body.classList && body.classList.contains('pass')) return body;
        return h('div', { class: 'stack pc' }, !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            h('p', { class: 'pc-top' }, t('pc_round', { n: g.round, m: g.total })), court(), h('div', { class: 'pc-paper', dataset: { phase: g.phase } }, body), crowd(), hostPanel());
    }

    function resultCard() {
        const res = G().result;
        return h('section', { class: 'panel result' }, h('h2', { class: 'pc-end' }, t('pc_standings')), h('p', { class: 'muted' }, t('pc_reason_' + res.reason)),
            h('ol', { class: 'pc-standings' }, res.rows.filter((r) => C.playerById(r.p)).map((r) => h('li', { class: res.winners.includes(r.p) ? 'first' : '' }, h('b', { translate: 'no' }, name(r.p)), h('span', null, t('pc_pts_n', { n: r.pts }))))));
    }

    const roundsText = (n) => (n ? t('pc_rounds_n', { n }) : t('pc_rounds_all'));
    const timeText = (n) => (n ? t('pc_seconds_n', { n }) : t('pc_time_off'));
    const summary = () => h('div', { class: 'chips' }, [roundsText(C.state.settings.rounds), timeText(C.state.settings.time)].map((x) => h('span', { class: 'chip soft' }, x)));
    function settings(s, { set, host }) {
        const row = (key, values, label) => h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('pc_set_' + key)), h('span', { class: 'set-desc' }, t(`pc_set_${key}_d`))),
            h('div', { class: 'pc-tools', role: 'group', 'aria-label': t('pc_set_' + key) }, values.map((v) => h('button', {
                class: 'btn small' + (s[key] === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s[key] === v), onclick: () => set({ [key]: v }) }, label(v)))));
        return [row('rounds', [0, 3, 5, 8], (n) => (n ? String(n) : t('pc_rounds_all'))), row('time', [30, 45, 60, 90, 0], timeText)];
    }

    return { init(core) { C = core; return { playView, resultCard, summary, settings }; } };
})();
