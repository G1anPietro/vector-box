// public/js/telefono/game.js
// "Telefono senza fili" (Broken telephone) screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop).
// The sheet and its tools are those of "Draw and guess" (js/disegna/tela.js). A drawing leaves whole, when its author is done or the clock is at zero;
// the drawings of the others are asked for once by their number (?action=page&id=) and shown as an svg. While somebody writes or draws the page is
// not rebuilt at every answer of the server: patch() changes only the head and the list of who is done.
window.TelefonoGame = (() => {
    'use strict';
    const Tela = window.DisegnaTela;
    const ORDER = ['it', 'en', 'es', 'fr', 'de'];
    const MAX_TEXT = 90, FULL = 6000, MAX_POINTS = 12000;   // points: no new stroke after FULL; what leaves is never more than the server takes
    let C = null;

    const G = () => C.state && C.state.telefono;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const isHost = () => !!C.state.is_host;
    const say = (p) => (p.tr ? p.tr[ORDER.indexOf(window.SpiaApp.lang)] || p.tr[1] : p.t);

    // ---------- my page ----------
    const sheet = Tela.create();
    const drawn = () => sheet.strokes.reduce((n, s) => n + s.points.length, 0);
    const tools = Tela.pen(sheet, () => C, {
        may: () => {
            const ok = G() && G().task && G().task.kind === 'draw' && !sending;
            if (ok && drawn() > FULL) { C.toast(t('err_sheet_full'), 'bad'); return false; }
            return ok;
        },
        piece() {}, act() {},
    });
    let mine = '', draft = '', idea = 0, sending = false;   // the page in hand: "match:step"

    /** Sends the page in hand. At the end of the time whatever there is leaves by itself. */
    async function send(late) {
        const g = G();
        if (!g || !g.task || sending) return;
        const data = { player_id: g.me, step: g.step };
        if (g.task.kind === 'draw') {
            let room = MAX_POINTS;
            data.ops = [];
            for (const s of sheet.strokes) {
                const points = s.points.slice(0, room);
                room -= points.length;
                if (points.length) data.ops.push([data.ops.length + 1, s.color, s.size, Tela.encode(points)]);
            }
            if (!data.ops.length) { if (!late) C.toast(t('tf_empty_sheet'), 'bad'); return; }
        } else {
            data.text = draft.trim();
            if (!data.text) return;
        }
        sending = true;
        C.vibrate(20);
        try { await C.run('page', data); } finally { sending = false; }
    }

    // ---------- the drawings of the others ----------
    const pictures = new Map();   // number of the drawing -> promise of its strokes
    function picture(d, label) {
        const box = h('div', { class: 'di-sheet tf-sheet' });
        if (!pictures.has(d)) pictures.set(d, window.SpiaApp.api('GET', null, '?action=page&id=' + d).then((r) => r.ops));
        pictures.get(d).then((ops) => box.replaceChildren(Tela.picture(ops, label)), () => { pictures.delete(d); });
        return box;
    }

    // ---------- the clock ----------
    let anchor = { key: '', at: 0 }, timer = null;
    function clock() {
        const g = G(), key = [g.match, g.phase, g.step, g.at].join(':');
        if (g.left === null) { anchor = { key, at: 0 }; clearTimeout(timer); return null; }
        if (anchor.key !== key) {
            anchor = { key, at: Date.now() + g.left * 1000 };
            clearTimeout(timer);
            timer = setTimeout(async () => { if (G() && G().phase === 'make') await send(true); window.SpiaApp.refresh(); }, g.left * 1000 + 200);
        }
        return h('span', { class: 'di-clock', role: 'timer' }, seconds());
    }
    const seconds = () => String(Math.max(0, Math.ceil((anchor.at - Date.now()) / 1000)));
    setInterval(() => { if (anchor.at) document.querySelectorAll('.tf .di-clock').forEach((el) => { el.textContent = seconds(); el.classList.toggle('low', +el.textContent <= 10); }); }, 250);

    // ---------- making ----------
    function head() {
        const g = G();
        return h('div', { class: 'di-head' }, h('div', { class: 'di-line' }, h('span', null, t('tf_step', { n: g.step + 1, m: g.steps })), clock()));
    }
    function crowd() {
        const g = G();
        return h('ul', { class: 'di-crowd', 'aria-label': t('di_players') }, g.order.filter((id) => C.playerById(id)).map((id) => h('li', { class: (g.active.includes(id) ? '' : 'gone ') + (g.done.includes(id) ? 'got' : '') },
            h('span', { class: 'di-name' }, name(id)), h('span', { class: 'di-pts' }, g.active.includes(id) ? t(g.done.includes(id) ? 'tf_done_mark' : 'tf_busy_mark') : ''))));
    }
    function hostPanel() {
        if (!isHost()) return null;
        const g = G();
        return h('details', { class: 'panel di-host' }, h('summary', null, t('di_host_tools')),
            g.phase === 'make' ? h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('tf_close_q'), t('tf_close'), () => C.run('next', { at: G().step })) }, t('tf_close')) : null,
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('di_end_q'), t('di_end'), () => C.run('end'), true) }, t('di_end')));
    }

    function writeForm() {
        const { task } = G();
        const left = h('span', { class: 'tf-left' });
        const count = () => { left.textContent = `${draft.length}/${MAX_TEXT}`; };
        const input = h('textarea', { id: 'tf-text', class: 'tf-text', rows: '3', maxlength: String(MAX_TEXT), enterkeyhint: 'send', 'aria-labelledby': 'tf-ask',
            oninput: () => { draft = input.value; count(); },
            onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } } });
        input.value = draft;
        count();
        return h('form', { class: 'tf-form', onsubmit: (e) => { e.preventDefault(); send(); } }, input,
            h('div', { class: 'di-row' }, task.ideas ? h('button', { type: 'button', class: 'btn small', onclick: () => { input.value = draft = say({ tr: task.ideas[idea++ % task.ideas.length] }).slice(0, MAX_TEXT); count(); input.focus(); } }, t('tf_idea')) : null, left),
            h('button', { class: 'btn primary big', type: 'submit' }, t('tf_pass')));
    }
    function taskView() {
        const { task } = G();
        const ask = (key) => h('h2', { id: 'tf-ask', class: 'tf-ask' }, t(key));
        if (task.kind === 'write') return [ask('tf_write'), h('p', { class: 'tf-hint' }, t('tf_write_d')), writeForm()];
        if (task.kind === 'describe') return [ask('tf_describe'), picture(task.page.d, t('di_sheet')), writeForm()];
        sheet.el.setAttribute('role', 'img');
        sheet.el.setAttribute('aria-label', t('di_sheet'));
        return [ask('tf_draw'), h('p', { class: 'tf-say', translate: 'no' }, say(task.page)), h('div', { class: 'di-sheet' }, sheet.el), tools(),
            h('button', { class: 'btn primary big', onclick: () => send() }, t('tf_pass'))];
    }

    let live = null;   // the screen of a step, kept while only its parts change
    const keyNow = () => { const g = G(); return JSON.stringify([g.match, g.step, g.task, C.netOk, isHost(), window.SpiaApp.lang]); };
    /** Called by app.js before a redraw: true = the parts that moved are up to date, nothing else to do. */
    function patch() {
        const g = G();
        if (!live || !live.root.isConnected || !g || g.phase !== 'make' || live.key !== keyNow()) return false;
        for (const [k, draw] of Object.entries({ head, crowd })) { const el = draw(); live.parts[k].replaceWith(el); live.parts[k] = el; }
        return true;
    }
    function makeView() {
        const g = G(), now = `${g.match}:${g.step}`;
        if (now !== mine) { mine = now; draft = ''; idea = 0; sheet.clear(); }
        const parts = { head: head(), crowd: crowd() };
        const root = h('div', { class: 'stack di tf' + (g.task && g.task.kind === 'draw' ? ' drawing' : '') }, offline(), parts.head,
            g.task ? taskView() : h('p', { class: 'di-note big', role: 'status' }, t(g.me ? 'tf_wait' : 'di_watch')), parts.crowd, hostPanel());
        live = { key: keyNow(), root, parts };
        return root;
    }
    const offline = () => (!C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null);

    // ---------- reading ----------
    /** Page number i of a chain. `at`: [chain, n] while it is read (hearts, and the host can take it out). */
    function page(p, i, at) {
        const who = name(p.p);
        if (p.k === 'skip') return h('li', { class: 'tf-page skip' }, h('p', { class: 'tf-by' }, t('tf_skipped', { p: who })));
        const g = G(), own = p.p === g.me;
        const heart = at && g.me && !own
            ? h('button', { class: 'tf-heart', 'aria-pressed': String(p.mine), 'aria-label': t('tf_like', { p: who }), onclick: () => { C.vibrate(15); C.run('like', { player_id: g.me, chain: at[0], n: at[1], on: !p.mine }); } }, p.mine ? '♥' : '♡', ' ', String(p.n))
            : p.n ? h('span', { class: 'tf-heart', 'aria-label': t('tf_hearts', { n: p.n }) }, '♥ ' + p.n) : null;
        return h('li', { class: 'tf-page ' + p.k },
            h('p', { class: 'tf-by' }, t(p.k === 'draw' ? 'tf_drew' : i === 0 ? 'tf_began' : 'tf_wrote', { p: who })),
            p.k === 'draw' ? picture(p.d, t('tf_drew', { p: who })) : h('p', { class: 'tf-say', translate: 'no' }, say(p)),
            h('div', { class: 'tf-tools' }, heart, at && isHost() ? h('button', { class: 'btn small ghost', onclick: () => C.askConfirm(t('tf_blank_q'), t('tf_blank'), () => C.run('blank', { chain: at[0], n: at[1] }), true) }, t('tf_blank')) : null));
    }
    let seen = '';
    function showView() {
        const g = G(), [c, n] = g.at, last = n + 1 === g.length;
        if (seen !== g.at.join()) {   // the new page is at the bottom: bring it under the eyes
            seen = g.at.join();
            setTimeout(() => { const el = document.querySelector('.tf-page:last-child'); if (el) el.scrollIntoView({ block: 'center' }); }, 80);
        }
        return h('div', { class: 'stack di tf' }, offline(),
            h('div', { class: 'di-head' }, h('div', { class: 'di-line' }, h('h2', { class: 'tf-ask' }, t('tf_chain', { n: c + 1, m: g.total })), clock())),
            h('ol', { class: 'tf-chain', 'aria-live': 'polite' }, g.pages.map((p, i) => page(p, i, [c, i]))),
            isHost() ? h('button', { class: 'btn primary big', onclick: () => C.run('next', { at: g.at }) }, t(!last ? 'tf_next' : c + 1 < g.total ? 'tf_next_chain' : 'tf_finish')) : h('p', { class: 'di-note' }, t(last ? 'tf_last' : 'tf_reading')),
            hostPanel());
    }

    const playView = () => (G().phase === 'make' ? makeView() : showView());

    const open = new Set();   // the chains opened in the results: a redraw does not close them
    function resultCard() {
        const g = G(), res = g.result, rows = res.rows.filter((r) => C.playerById(r.p));
        const names = res.winners.filter((p) => C.playerById(p)).map(name);
        return h('section', { class: 'panel result di-result tf' },
            h('h2', { class: 'di-win' }, names.length === 1 ? t('di_winner', { p: names[0] }) : names.length ? t('di_winners', { p: names.join(', ') }) : t('tf_over')),
            h('p', { class: 'muted' }, t(res.reason === 'done' ? 'tf_reason_done' : 'di_reason_' + res.reason)),
            names.length ? h('ol', { class: 'di-standings' }, rows.map((r) => h('li', { class: res.winners.includes(r.p) ? 'win' : '' }, h('span', { class: 'di-name' }, name(r.p)), h('b', null, '♥ ' + r.n)))) : null,
            g.chains.map((chain, i) => {
                if (!chain.length) return null;
                const key = `${g.match}:${i}`, list = h('ol', { class: 'tf-chain' }), fill = () => { if (!list.firstChild) list.append(...chain.map((p, i) => page(p, i))); };
                if (open.has(key)) fill();   // the drawings are asked for only when a chain is opened
                return h('details', { class: 'tf-past', open: open.has(key), ontoggle: (e) => { if (e.currentTarget.open) { open.add(key); fill(); } else open.delete(key); } }, h('summary', null, t('tf_chain_of', { p: name(chain[0].p) })), list);
            }));
    }

    function summary() {
        const s = C.state.settings;
        return h('div', { class: 'chips' }, [t('tf_sum_steps', { n: s.steps }), s.time ? t('di_sum_time', { n: s.time }) : t('tf_no_time')].map((x) => h('span', { class: 'chip soft' }, x)));
    }
    function settings(s, { set, host }) {
        const row = (key, values, label) => h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('tf_set_' + key)), h('span', { class: 'set-desc' }, t(`tf_set_${key}_d`))),
            h('div', { class: 'di-options', role: 'group', 'aria-label': t('tf_set_' + key) }, values.map((v) => h('button', {
                class: 'btn small' + (s[key] === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s[key] === v), onclick: () => set({ [key]: v }) }, label(v)))));
        return [row('steps', [4, 6, 8], String), row('time', [60, 90, 120, 0], (v) => (v ? String(v) : t('tf_no_time')))];
    }

    return { init(core) { C = core; return { playView, resultCard, summary, settings, patch }; } };
})();
