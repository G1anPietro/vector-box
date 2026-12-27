// public/js/missioni/game.js
// "Secret Missions" screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// A restaurant order: the mission is the slip you hold down to read, and at the end the bill lists what everybody did. The phone stays in a pocket: `pocket`
// tells app.js that there is one player for each phone, that the screen may switch off and that a hidden page hardly ever asks (it asks at once when looked at).
// The three small screens (who with, who found you out, what is their mission) are C.ui.flow, so the back arrow and the phone's Back close them.
// Texts go in with textContent (h()).
window.MissioniGame = (() => {
    'use strict';
    let C = null;

    const G = () => C.state.missioni;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => G().names[id] || '?';   // whoever has left is still on the bill
    const isHost = () => !!C.state.is_host;
    const lang = () => window.SpiaApp.lang;
    const close = () => { C.ui.flow = null; C.scheduleRender(true); };
    const open = (kind, more) => { C.ui.flow = { kind, ...more }; C.scheduleRender(true); };

    /** The words of a mission; x: {q, t}. */
    const words = (x) => window.MissioniFill(x.q, lang(), x.t ? name(x.t) : '').map((p) => (p.who || p.own ? h('span', { translate: 'no', class: p.who ? 'mi-who' : null }, p.t) : p.t));
    const quote = (key, v) => h('span', { translate: 'no' }, t(key, v));

    /** done, caught, swap: the number says which mission is meant, so a second tap does nothing. */
    async function finish(action, target) {
        const m = G().me;
        C.vibrate(20);
        const ok = await C.run(action, { n: m.n, target });
        if (ok) { C.ui.flow = null; C.toast(t('mi_new_toast')); }
        C.scheduleRender(true);
    }

    // ---------- the match ----------
    function until() {
        const g = G();
        if (g.ends) return t('mi_until', { t: new Date(g.ends * 1000).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' }) });
        const host = C.state.devices.find((d) => d.host);
        return isHost() ? t('mi_until_you') : t('mi_until_host', { p: host && host.players.length ? C.pname(host.players[0]) : t('host') });
    }

    const accused = (a) => h('section', { class: 'mi-slip mi-ask', 'aria-live': 'polite' }, h('h2', null, quote('mi_accused', { p: name(a.by) })), h('blockquote', { translate: 'no' }, a.text), h('p', null, t('mi_accused_d')),
        h('div', { class: 'mi-two' }, [true, false].map((yes) => h('button', { class: 'btn' + (yes ? ' primary' : ''), onclick: async () => {
            C.vibrate(20);
            if (await C.run('answer', { id: a.id, yes }) && yes) C.toast(t('mi_new_toast'));
        } }, t(yes ? 'mi_yes' : 'mi_no')))));

    const vote = (x) => h('section', { class: 'mi-slip mi-ask' }, h('h2', null, t('mi_judge')), h('blockquote', null, words(x)), h('p', null, quote('mi_judge_d', { a: name(x.p), b: name(x.to) })),
        h('div', { class: 'mi-two' }, [true, false].map((ok) => h('button', { class: 'btn', onclick: () => { C.vibrate(20); C.run('judge', { id: x.id, ok }); } }, t(ok ? 'mi_valid' : 'mi_invalid')))));

    function mission(m) {
        const back = h('div', { class: 'card-face card-back' }, h('div', { class: 'card-sub' }, t('mi_yours')), h('p', { class: 'mi-mission' }, words(m)));
        const busy = m.accused.length > 0, card = C.holdCard({ player_id: m.player_id }, null, back);   // busy: first the answer
        card.setAttribute('aria-label', t('mi_hold')); card.querySelector('.card-hint').textContent = t('mi_hold');
        return [card,
            h('button', { class: 'btn primary big', disabled: busy, onclick: () => (m.t ? C.askConfirm(t('mi_done_q', { p: name(m.t) }), t('mi_done'), () => finish('done')) : open('done')) }, t('mi_done')),
            h('div', { class: 'mi-two' }, h('button', { class: 'btn', disabled: busy, onclick: () => open('caught') }, t('mi_caught')),
                h('button', { class: 'btn', disabled: busy || !m.swaps, onclick: () => C.askConfirm(t('mi_swap_q', { n: m.swaps }), t('mi_swap_ok'), () => finish('swap')) }, t('mi_swap', { n: m.swaps })))];
    }

    /** Everybody with their points; a tap on a name = "I know what you are up to". */
    function crowd(m) {
        const g = G(), waits = m ? m.accusing.map((a) => a.to) : [];
        return h('section', { class: 'mi-crowd' }, m ? h('div', null, h('h2', null, t('mi_people')), h('p', null, t('mi_people_d'))) : null,
            h('ul', null, g.active.map((id) => {
                const inside = [h('span', null, h('span', { translate: 'no' }, name(id)), waits.includes(id) ? h('small', null, t('mi_waiting')) : m && id === m.player_id ? h('small', null, t('mi_you')) : null),
                    h('b', { 'aria-label': t('mi_pts_n', { n: g.scores[id] }) }, String(g.scores[id]))];
                return h('li', null, m && id !== m.player_id ? h('button', { disabled: waits.includes(id), onclick: () => open('accuse', { pid: id }) }, inside) : h('div', null, inside));
            })));
    }

    function feedRow(x, me) {
        const head = x.e === 'denied' ? 'mi_f_denied' : x.e === 'caught' ? (x.by === me ? 'mi_f_got' : x.by ? 'mi_f_caught' : 'mi_f_burnt') : x.p === me ? 'mi_f_done' : 'mi_f_you';
        const who = x.e === 'caught' && x.p === me ? x.by : x.p, st = x.st && x.st !== 'ok' ? x.st : null;
        return h('li', { class: st === 'void' ? 'void' : '' }, h('div', { class: 'mi-line' }, h('strong', null, quote(head, { p: name(who) }), x.e === 'done' && x.p === me && !x.t && x.to ? [' ', quote('mi_f_with', { p: name(x.to) })] : null),
            x.e === 'done' && x.p === me ? h('b', null, st === 'void' ? '0' : '+2') : x.e === 'caught' && x.by === me ? h('b', null, '+1') : null),
            h('p', { class: 'mi-text' }, x.e === 'denied' ? h('span', { translate: 'no' }, x.text) : words(x)), st ? h('small', null, t('mi_st_' + st)) : null,
            x.e === 'done' && x.to === me && !st ? h('button', { class: 'link', onclick: () => C.askConfirm(t('mi_contest_q'), t('mi_contest_ok'), () => C.run('contest', { id: x.id })) }, t('mi_contest')) : null);
    }

    /** The missions people write for the room: before the start and while they play. */
    function ownForm() {
        const own = C.state.own;
        const add = async () => {
            const text = document.getElementById('mi-own').value;
            if (await C.run('own_add', { text })) { const now = document.getElementById('mi-own'); if (now) { now.value = ''; now.focus(); } }
        };
        return h('details', { class: 'mi-fold' }, h('summary', null, t('mi_own')), h('div', { class: 'stack' }, h('p', { id: 'mi-own-d' }, t('mi_own_d', { n: own.n })),
            h('form', { class: 'mi-form', onsubmit: (e) => { e.preventDefault(); add(); } },
                h('input', { id: 'mi-own', maxlength: '100', autocomplete: 'off', enterkeyhint: 'done', required: true, placeholder: t('mi_own_ph'), 'aria-label': t('mi_own'), 'aria-describedby': 'mi-own-d' }), h('button', { class: 'btn', type: 'submit' }, t('mi_own_add'))),
            own.mine.length ? h('ul', { class: 'mi-own' }, own.mine.map((o) => h('li', null, h('span', { translate: 'no' }, o.text),
                h('button', { class: 'x', 'aria-label': t('mi_own_x', { t: o.text }), onclick: () => C.run('own_remove', { id: o.id }) }, '×')))) : null));
    }

    /** Somebody opens the link while the others play: a name, and they are in. */
    function joinForm() {
        const add = () => { const who = document.getElementById('mi-join').value.trim(); if (who) C.run('player_add', { name: who }); };
        return h('form', { class: 'mi-form mi-join', onsubmit: (e) => { e.preventDefault(); add(); } }, h('label', { for: 'mi-join' }, t('mi_late')),
            h('input', { id: 'mi-join', maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', required: true, placeholder: t('player_name') }), h('button', { class: 'btn primary', type: 'submit' }, t('mi_late_go')));
    }

    const hostPanel = () => [h('details', { class: 'mi-fold' }, h('summary', null, t('mi_exclude_t')), h('div', { class: 'mi-tools' },
        G().active.filter((id) => !G().me || id !== G().me.player_id).map((id) => h('button', { class: 'btn small ghost', translate: 'no',
            onclick: () => C.askConfirm(t('mi_exclude_q', { p: name(id) }), t('mi_exclude', { p: name(id) }), () => C.run('exclude', { player_id: id }), true) }, t('mi_exclude', { p: name(id) }))))),
    h('button', { class: 'btn big mi-end', onclick: () => C.askConfirm(t('mi_end_q'), t('mi_end'), () => C.run('end')) }, t('mi_end'))];

    /** The small screens: a list of names (who with, who found you out) or the mission you think somebody has. */
    function flowView(f, m) {
        const g = G(), others = g.active.filter((id) => id !== m.player_id), cancel = h('button', { class: 'btn ghost big', onclick: close }, t('cancel'));
        if (f.kind === 'accuse') {
            if (!others.includes(f.pid)) return null;
            const send = async () => { if (await C.run('accuse', { target: f.pid, text: document.getElementById('mi-acc').value })) { C.vibrate(30); C.ui.flow = null; C.toast(t('mi_accuse_toast')); C.scheduleRender(true); } };
            return h('div', { class: 'stack mi' }, h('form', { class: 'mi-slip mi-form', onsubmit: (e) => { e.preventDefault(); send(); } }, h('label', { for: 'mi-acc', class: 'mi-big' }, quote('mi_accuse_q', { p: name(f.pid) })),
                h('input', { id: 'mi-acc', maxlength: '100', autocomplete: 'off', enterkeyhint: 'send', required: true, placeholder: t('mi_accuse_ph') }), h('button', { class: 'btn primary big', type: 'submit' }, t('mi_accuse_go'))), cancel);
        }
        const key = f.kind === 'done' ? 'mi_with_who' : 'mi_caught_who';
        return h('div', { class: 'stack mi' }, h('div', null, h('h2', { class: 'mi-big' }, t(key)), h('p', null, t(key + '_d'))),
            h('div', { class: 'mi-names' }, others.map((id) => h('button', { class: 'btn', translate: 'no', onclick: () => finish(f.kind, id) }, name(id))), h('button', { class: 'btn ghost', onclick: () => finish(f.kind, 0) }, t('mi_nobody'))), cancel);
    }

    function playView() {
        const m = G().me, sub = m && C.ui.flow && (C.ui.flow.kind === 'accuse' || !m.accused.length) ? flowView(C.ui.flow, m) : null;
        if (sub) return sub;
        C.ui.flow = null;
        return h('div', { class: 'stack mi' }, !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null, h('p', { class: 'mi-top' }, until()),
            m ? [m.accused.map(accused), mission(m), m.judge.map(vote)] : C.myPlayers().length ? h('p', { class: 'mi-big' }, t('mi_gone')) : joinForm(),
            crowd(m), m && m.feed.length ? h('section', { class: 'mi-feed' }, h('h2', null, t('mi_feed')), h('ul', null, m.feed.map((x) => feedRow(x, m.player_id)))) : null,
            m ? ownForm() : null, isHost() ? hostPanel() : null);
    }

    // ---------- the bill ----------
    /** One player's part of the bill: what they did, who they found out, what was left; then what they had been accused of, with the mission they really had. */
    function account(r, first) {
        const g = G(), line = (text, note, n, cls = '') => h('li', { class: cls }, h('div', { class: 'mi-line' }, h('span', null, text), h('b', null, n)), note ? h('small', null, note) : null);
        const rows = g.log.flatMap((x) => {
            const out = [];
            if (x.p === r.p && x.e === 'done') out.push(line(words(x), [!x.t && x.to ? quote('mi_f_with', { p: name(x.to) }) : null, x.st !== 'ok' ? [!x.t && x.to ? '; ' : null, t('mi_st_' + x.st)] : null], x.st === 'void' ? '0' : '2', x.st));
            if (x.p === r.p && x.e === 'caught') out.push(line(words(x), x.by ? quote('mi_l_caught', { p: name(x.by) }) : t('mi_l_burnt'), '0', 'void'));
            if (x.e === 'caught' && x.by === r.p) out.push(line(quote('mi_l_got', { p: name(x.p) }), null, '1'));
            return out;
        });
        const no = g.log.filter((x) => x.p === r.p && (x.e === 'denied' || x.e === 'silent')), left = g.left.find((x) => x.p === r.p);
        return h('li', { class: 'mi-account' }, h('h3', null, h('span', { translate: 'no' }, name(r.p)), first ? C.svg(CROWN) : null), h('ul', null, rows, left ? line(words(left), t('mi_l_left'), '0', 'left') : null),
            h('div', { class: 'mi-line mi-sum' }, h('span', null, t('mi_total')), h('b', null, String(r.pts))),
            no.map((x) => h('p', { class: 'mi-no' }, quote('mi_l_' + x.e, { p: name(x.by), t: x.text }), h('br'), t('mi_l_was') + ' ', h('b', null, words(x)))));
    }
    const CROWN = { cls: 'ico', stroke: false, d: 'M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5z' };

    function resultCard() {
        const res = G().result;
        return h('section', { class: 'mi-slip mi-bill' }, h('h2', null, t('mi_bill')), h('p', null, t('mi_reason_' + res.reason)), h('ol', null, res.rows.map((r) => account(r, res.winners.includes(r.p)))));
    }

    // ---------- the room ----------
    const LEVELS = ['calm', 'awkward', 'adult'];
    const hours = (n) => (n ? t('mi_h_n', { n }) : t('mi_h_0'));
    const summary = () => h('div', { class: 'chips' }, [...LEVELS.filter((k) => C.state.settings[k]).map((k) => t('mi_lv_' + k)), hours(C.state.settings.hours)].map((x) => h('span', { class: 'chip soft' }, x)));
    const settings = (s, { set, toggle, host }) => [...LEVELS.map((k) => toggle(k, t('mi_lv_' + k), t(`mi_lv_${k}_d`))),
        h('div', { class: 'set-row' }, h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('mi_set_hours')), h('span', { class: 'set-desc' }, t('mi_set_hours_d'))),
            h('div', { class: 'mi-tools', role: 'group', 'aria-label': t('mi_set_hours') }, [0, 1, 2, 3].map((n) => h('button', {
                class: 'btn small' + (s.hours === n ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s.hours === n), onclick: () => set({ hours: n }) }, hours(n)))))];

    return { init(core) { C = core; return { playView, resultCard, summary, settings, pocket: true, pollMs: () => 5000, roomEnd: () => (C.myPlayers().length ? [ownForm()] : []) }; } };
})();
