// public/js/scritto/game.js
// "Who wrote it?" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// Everything happens on one slip of paper: the answer is always in the same hand, and the line for the signature stays empty until the reveal. While they
// guess, the author's phone looks like the others (same names, same buttons): only the small line under the title says something else. On a shared phone
// whatever is private comes behind a "pass the phone" screen. Texts go in with textContent (h()).
window.ScrittoGame = (() => {
    'use strict';
    let C = null;

    const G = () => C.state.scritto;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id);
    const isHost = () => !!C.state.is_host;
    const mine = () => G().me.filter((m) => m.active);
    const shared = () => C.myPlayers().length > 1;
    const LANGS = ['it', 'en', 'es', 'fr', 'de'];
    const tx = (row) => row[LANGS.indexOf(window.SpiaApp.lang)] || row[1];
    const next = () => { C.vibrate(15); C.run('next', { step: G().step }); };

    /** The slip: the answer and the line for the signature. by: the authors (null = nobody knows yet). */
    const slip = (text, by, cls = '') => h('figure', { class: 'sw-slip ' + cls }, h('blockquote', { translate: 'no', class: text.length > 45 ? 'long' : '' }, text),
        h('figcaption', { role: by ? 'status' : null }, by ? [h('span', null, t('sw_signed')), h('b', { translate: 'no' }, by.map(name).join(' + '))] : h('span', null, t('sw_unsigned'))));
    const question = () => h('h2', { class: 'sw-q' }, tx(G().q));

    /** Everybody with their points; while they write, who has done it. While they guess the list says nothing: whoever is missing could be the author. */
    function crowd() {
        const g = G();
        return h('ul', { class: 'sw-crowd', 'aria-label': t('sw_players') }, g.order.filter((id) => C.playerById(id)).map((id) => {
            const done = g.wrote.includes(id);
            return h('li', { class: (g.active.includes(id) ? '' : 'gone') + (done ? ' done' : '') }, h('span', { translate: 'no' }, name(id)),
                done ? h('span', { role: 'img', 'aria-label': t('sw_wrote_mark') }, '✓') : null, h('b', null, String(g.scores[id])));
        }));
    }

    // ---------- the phases ----------
    function writeView() {
        const g = G(), who = mine().find((m) => m.text === null);
        if (!who) {
            const own = !shared() && mine()[0];
            return [question(), own ? slip(own.text, null, 'sent') : null, g.me.length ? h('p', { class: 'sw-say', role: 'status' }, t('sw_wait_write')) : null,
                isHost() && g.wrote.length > 1 ? h('button', { class: 'btn ghost', onclick: next }, t('sw_go_without')) : null];
        }
        if (shared() && C.ui.passed !== who.player_id) return C.passView(who.player_id, t('sw_pass_write'), () => { C.ui.passed = who.player_id; C.scheduleRender(true); });
        const send = async () => {
            C.vibrate(20);
            const input = document.getElementById('sw-text');
            if (await C.run('write', { player_id: who.player_id, text: input.value })) { const now = document.getElementById('sw-text'); if (now) now.value = ''; C.ui.passed = null; C.scheduleRender(true); }
        };
        return h('div', { class: 'stack' }, question(), h('form', { class: 'sw-slip sw-form', onsubmit: (e) => { e.preventDefault(); send(); } },
            h('label', { for: 'sw-text' }, shared() ? name(who.player_id) : t('sw_your_answer')),
            h('input', { id: 'sw-text', maxlength: '80', autocomplete: 'off', enterkeyhint: 'done', required: true, placeholder: t('sw_ph') }), h('button', { class: 'btn primary big', type: 'submit' }, t('sw_send'))));
    }

    function guessView() {
        const g = G(), todo = mine().find((m) => m.todo.length), who = todo || (shared() ? null : mine()[0]);
        const left = g.solo ? null : h('p', { class: 'sw-count', role: 'status' }, t('sw_chosen', { n: g.done, m: g.active.length }));
        const skip = isHost() && !todo && !g.solo ? h('button', { class: 'btn ghost', onclick: next }, t('sw_go_without')) : null;
        const i = who && todo ? who.todo[0] : g.k;
        if (!who) return [slip(g.items[i].text, null), left, skip];
        if (shared() && C.ui.passed !== who.player_id) return C.passView(who.player_id, t('sw_pass_guess'), () => { C.ui.passed = who.player_id; C.scheduleRender(true); });
        const pick = async (target) => { C.vibrate(20); if (await C.run('vote', { player_id: who.player_id, item: i, target }) && shared() && !g.solo) { C.ui.passed = null; C.scheduleRender(true); } };
        return h('div', { class: 'stack' }, h('p', { class: 'sw-small' }, h('span', null, tx(g.q)), h('span', null, `${i + 1}/${g.items.length}`)), slip(g.items[i].text, null),
            h('div', null, h('h2', { class: 'sw-who' }, t('sw_who')), h('p', { class: 'sw-hint' }, t(who.own ? 'sw_hint_own' : g.solo ? 'sw_hint_solo' : 'sw_hint'))),
            h('div', { class: 'sw-names', role: 'group', 'aria-label': t('sw_who') }, g.names.filter((id) => id !== who.player_id).map((id) =>
                h('button', { class: 'sw-name' + (who.vote === id ? ' on' : ''), 'aria-pressed': String(who.vote === id), translate: 'no', onclick: () => pick(id) }, name(id)))),
            left, skip);
    }

    function revealView() {
        const g = G(), x = g.items[g.k], votes = Object.entries(x.votes).map(([p, q]) => [+p, q]), right = votes.filter(([, q]) => x.by.includes(q)), wrong = votes.filter(([, q]) => !x.by.includes(q));
        const last = g.k + 1 >= g.items.length;
        return [h('p', { class: 'sw-small' }, h('span', null, tx(g.q)), h('span', null, `${g.k + 1}/${g.items.length}`)), slip(x.text, x.by, 'signed'),
            h('div', { class: 'sw-out' }, right.length ? [h('h3', null, t('sw_got'), h('b', null, '+1')), h('p', { translate: 'no' }, right.map(([p]) => name(p)).join(', '))] : votes.length ? h('h3', null, t('sw_nobody')) : null,
                wrong.length ? [h('h3', null, t('sw_fell'), h('b', null, `${x.by.map(name).join(', ')} +${wrong.length}`)), h('ul', { translate: 'no' }, wrong.map(([p, q]) => h('li', null, t('sw_thought', { p: name(p), q: name(q) }))))]
                    : votes.length ? h('p', null, t('sw_all')) : null),
            isHost() || mine().length ? h('button', { class: 'btn primary big', onclick: next }, t(!last ? 'sw_next_answer' : g.round < g.total ? 'sw_next_q' : 'sw_see_results')) : null];
    }

    /** Somebody opens the link while the others play: a name, and they are in. */
    function joinForm() {
        const add = async () => { const who = document.getElementById('sw-join').value.trim(); if (who) await C.run('player_add', { name: who }); };
        return h('form', { class: 'sw-join', onsubmit: (e) => { e.preventDefault(); add(); } }, h('label', { for: 'sw-join' }, t('sw_late')),
            h('input', { id: 'sw-join', maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('player_name') }), h('button', { class: 'btn primary', type: 'submit' }, t('sw_late_go')));
    }

    function hostPanel() {
        if (!isHost()) return null;
        const g = G();
        return h('details', { class: 'sw-fold' }, h('summary', null, t('sw_host_tools')), h('div', { class: 'sw-tools' },
            g.phase === 'write' ? h('button', { class: 'btn small ghost', onclick: () => C.run('swap') }, t('sw_other_q')) : null,
            g.active.filter((id) => C.playerById(id)).map((id) => h('button', { class: 'btn small ghost', onclick: () => C.askConfirm(t('sw_exclude_q', { p: name(id) }), t('sw_exclude', { p: name(id) }), () => C.run('exclude', { player_id: id }), true) }, t('sw_exclude', { p: name(id) }))),
            h('button', { class: 'btn small danger', onclick: () => C.askConfirm(t('sw_end_q'), t('sw_end'), () => C.run('end'), true) }, t('sw_end'))));
    }

    function playView() {
        const g = G(), body = { write: writeView, guess: guessView, reveal: revealView }[g.phase]();
        if (body.classList && body.classList.contains('pass')) return body;
        return h('div', { class: 'stack sw' }, !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            h('p', { class: 'sw-top' }, t('sw_round', { n: g.round, m: g.total })), h('div', { class: 'stack' }, body, g.me.length ? null : joinForm(), g.me.length && !mine().length ? h('p', { class: 'sw-say' }, t('sw_gone')) : null), crowd(), hostPanel());
    }

    function resultCard() {
        const res = G().result;
        return h('section', { class: 'panel result sw-result' }, h('h2', null, t('sw_standings')), h('p', { class: 'muted' }, t('sw_reason_' + res.reason)),
            h('ol', { class: 'sw-standings' }, res.rows.filter((r) => C.playerById(r.p)).map((r) => h('li', { class: res.winners.includes(r.p) ? 'first' : '' },
                h('span', null, h('b', { translate: 'no' }, name(r.p)), h('small', null, t('sw_row', { r: r.right, f: r.fooled }))), h('b', { class: 'n', 'aria-label': t('sw_pts_n', { n: r.pts }) }, String(r.pts))))));
    }

    const summary = () => h('div', { class: 'chips' }, h('span', { class: 'chip soft' }, t('sw_rounds_n', { n: C.state.settings.rounds })));
    const settings = (s, { set, host }) => [h('div', { class: 'set-row' },
        h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('sw_set_rounds')), h('span', { class: 'set-desc' }, t('sw_set_rounds_d'))),
        h('div', { class: 'sw-tools', role: 'group', 'aria-label': t('sw_set_rounds') }, [3, 4, 6, 8].map((n) => h('button', {
            class: 'btn small' + (s.rounds === n ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s.rounds === n), onclick: () => set({ rounds: n }) }, String(n)))))];

    return { init(core) { C = core; return { playView, resultCard, summary, settings }; } };
})();
