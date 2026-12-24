// public/js/disegna/game.js
// "Disegna e indovina" (Draw and guess) screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop).
// The drawer's strokes are shown at once here and leave in batches (one request every 0.6 s while drawing); the other phones ask only for the
// batches they have not got (?action=draw). While somebody draws, the page is not rebuilt at every answer of the server: patch() changes the
// parts that moved, so the sheet and the keyboard stay where they are. The word is never in the state of a phone that has to guess it.
window.DisegnaGame = (() => {
    'use strict';
    const Tela = window.DisegnaTela;
    const LANGS = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch' };
    const SEND_MS = 600, SEE_MS = 900, SEE_QUIET_MS = 1500, STATE_MS = 3000;
    let C = null;

    const G = () => C.state && C.state.disegna;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const isHost = () => !!C.state.is_host;
    const mine = () => G().me[0] || null;   // one phone each
    const iDraw = () => !!G().word;
    const api = (...a) => window.SpiaApp.api(...a);

    // ---------- the drawing: from and to the server ----------
    const sheet = Tela.create();
    let tid = null, since = 0;       // the turn on the sheet and the last batch received
    let busy = false, timer = null, asked = false;  // the loop that asks for new strokes
    let queue = [], sending = false, sendTimer = null, stroke = null, nextId = 1;
    const pen = { color: 1, size: 1 };

    function newTurn() {
        tid = G().tid; since = 0; asked = false; queue = []; stroke = null; nextId = 1;
        sheet.clear();
    }

    /** Asks for the strokes after the last batch. The drawer does it only once, for a page opened again in the middle of a turn. */
    async function watch() {
        const g = G();
        if (busy || !g || !['draw', 'reveal'].includes(g.phase)) return;
        busy = asked = true;
        clearTimeout(timer);
        let quiet = true;
        try {
            const r = await api('GET', null, `?action=draw&turn=${tid}&since=${since}`);
            if (g.tid === tid) {
                since = r.n; quiet = !r.ops.length;
                sheet.apply(r.ops);
                nextId = Math.max(nextId, ...sheet.strokes.map((s) => s.id + 1));
            }
            if (G() && r.beat !== G().beat) window.SpiaApp.refresh();
        } catch (e) { /* offline or thrown out: the state request deals with it */ }
        busy = false;
        if (G() && G().phase === 'draw' && !iDraw()) timer = setTimeout(watch, (document.hidden ? 5000 : quiet ? SEE_QUIET_MS : SEE_MS) * window.SpiaApp.pace());
    }

    function add(op) {
        queue.push(op);
        if (!sendTimer) sendTimer = setTimeout(send, SEND_MS * window.SpiaApp.pace());
    }
    async function send() {
        sendTimer = null;
        if (sending || !queue.length) return;
        const ops = [], turn = tid;
        for (let room = 700; queue.length && ops.length < 40 && room > 0;) {
            const op = queue[0];
            if (typeof op === 'string') { ops.push(op); queue.shift(); continue; }
            const pts = op[3].splice(0, room);
            room -= pts.length;
            ops.push([op[0], op[1], op[2], Tela.encode(pts)]);
            if (!op[3].length) queue.shift();
        }
        sending = true;
        try {
            await api('POST', { action: 'strokes', turn, ops });
        } catch (e) {
            // shortcut: a batch whose answer got lost is sent again, so an undo inside it may count twice; number the batches if it ever shows
            if (turn === tid && (e.code === 'offline' || e.code === 'slow_down')) queue.unshift(...ops.map((o) => (typeof o === 'string' ? o : [o[0], o[1], o[2], Tela.decode(o[3])])));
            else if (e.code === 'sheet_full') C.toast(t('err_sheet_full'), 'bad');
        }
        sending = false;
        if (queue.length && !sendTimer) sendTimer = setTimeout(send, SEND_MS * window.SpiaApp.pace());
    }

    // ---------- the finger ----------
    function place(e) {
        const r = sheet.el.getBoundingClientRect(), k = Tela.SIDE / r.width;
        const at = (v) => Math.max(0, Math.min(Tela.SIDE - 1, Math.round(v * k)));
        return [at(e.clientX - r.left), at(e.clientY - r.top)];
    }
    function mark(points) {
        const { id, color, size } = stroke, last = queue[queue.length - 1];
        sheet.apply([[id, color, size, Tela.encode(points)]]);
        if (last && last[0] === id) last[3].push(...points); else add([id, color, size, points]);
        stroke.last = points[points.length - 1];
    }
    sheet.el.addEventListener('pointerdown', (e) => {
        if (!G() || !iDraw() || stroke || e.button > 0) return;
        e.preventDefault();
        try { sheet.el.setPointerCapture(e.pointerId); } catch (err) { /* the finger is already up */ }
        C.ui.holding = true;   // app.js does not redraw the page under a finger
        stroke = { id: nextId++, pointer: e.pointerId, ...pen };
        mark([place(e)]);
    });
    sheet.el.addEventListener('pointermove', (e) => {
        if (!stroke || e.pointerId !== stroke.pointer) return;
        const points = [];
        let [x, y] = stroke.last;
        for (const ev of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) {
            const p = place(ev);
            if (Math.hypot(p[0] - x, p[1] - y) < 5) continue;   // closer than that nobody sees the difference
            points.push(p); [x, y] = p;
        }
        if (points.length) mark(points);
    });
    const lift = (e) => { if (stroke && e.pointerId === stroke.pointer) { stroke = null; C.ui.holding = false; C.scheduleRender(); } };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sheet.el.addEventListener(ev, lift);

    function tools() {
        const group = (key, names, cls, n, face) => h('div', { class: 'di-' + cls, role: 'group', 'aria-label': t(key) }, t(names).split('|').slice(n).map((label, i) => {
            const v = i + n;
            return h('button', { class: `di-tool ${cls}${v}`, title: label, 'aria-label': label, 'aria-pressed': String(pen[cls] === v), onclick: (e) => {
                pen[cls] = v;
                e.currentTarget.closest('.di-tools').querySelectorAll(`.di-tool[class*="${cls}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
            } }, face(v));
        }));
        const dot = (style) => h('span', { class: 'di-dot', style, 'aria-hidden': 'true' });
        return h('div', { class: 'di-tools' },
            group('di_color', 'di_colors', 'color', 0, (v) => dot(`background:${Tela.COLORS[v]}`)),
            h('div', { class: 'di-row' },
                group('di_size', 'di_sizes', 'size', 0, (v) => dot(`width:${8 + v * 8}px;height:${8 + v * 8}px`)),
                h('button', { class: 'btn small', onclick: () => { if (sheet.strokes.length) { sheet.apply(['u']); add('u'); } } }, t('di_undo')),
                h('button', { class: 'btn small', onclick: () => C.askConfirm(t('di_clear_q'), t('di_clear'), () => { sheet.clear(); add('c'); }, true) }, t('di_clear'))));
    }

    // ---------- screens ----------
    let anchor = { key: '', at: 0 }, endTimer = null;
    /** When this phase ends (set once per phase: a redraw does not move it). At the end the state is read again. */
    function endsAt() {
        const g = G(), key = `${g.match}:${g.tid}:${g.phase}`;
        if (anchor.key !== key) {
            anchor = { key, at: Date.now() + g.left * 1000 };
            clearTimeout(endTimer);
            endTimer = setTimeout(() => window.SpiaApp.refresh(), g.left * 1000 + 300);
        }
        return anchor.at;
    }
    const seconds = () => String(Math.max(0, Math.ceil((anchor.at - Date.now()) / 1000)));
    setInterval(() => document.querySelectorAll('.di-clock').forEach((el) => { el.textContent = seconds(); el.classList.toggle('low', +el.textContent <= 10); }), 250);

    function mask(w) {
        return h('div', { class: 'di-mask', role: 'img', 'aria-label': t('di_mask', { n: [...w.replace(/[\s'’-]/g, '')].length, w: [...w].join(' ') }) },
            w.split(' ').map((part) => h('span', { class: 'di-part', 'aria-hidden': 'true' }, [...part].map((c) => h('span', { class: c === '_' ? 'di-gap' : 'di-letter' }, c === '_' ? '' : c)))));
    }
    function head() {
        const g = G();
        endsAt();
        return h('div', { class: 'di-head' },
            h('div', { class: 'di-line' }, h('span', null, t('di_turn_of', { n: g.turn, m: g.turns }), g.phase === 'choose' ? '' : ' · ' + t('di_draws', { p: name(g.drawer) })), h('span', { class: 'di-clock', role: 'timer' }, seconds())),
            g.phase === 'draw' ? (g.word ? h('div', { class: 'di-word' }, h('span', null, t('di_you_draw')), ' ', h('strong', null, g.word)) : mask(g.mask)) : null);
    }
    function crowd() {
        const g = G(), gain = g.last ? g.last.gain : {};
        const ids = g.order.filter((id) => C.playerById(id)).sort((a, b) => g.scores[b] - g.scores[a]);
        return h('ul', { class: 'di-crowd', 'aria-label': t('di_players') }, ids.map((id) => h('li', { class: (g.active.includes(id) ? '' : 'gone ') + (id === g.drawer ? 'draws ' : '') + (g.got.includes(id) ? 'got' : '') },
            h('span', { class: 'di-name' }, name(id)), g.got.includes(id) ? h('span', { class: 'sr-only' }, t('di_got_mark')) : null,
            gain[id] ? h('b', { class: 'di-gain' }, '+' + gain[id]) : null, h('span', { class: 'di-pts' }, t('di_pts', { n: g.scores[id] })))));
    }
    function feed() {
        const g = G(), me = mine();
        return h('div', { class: 'di-feed' },
            me && me.near ? h('p', { class: 'di-near', role: 'status' }, t('di_near', { x: me.near })) : null,
            h('ul', { 'aria-label': t('di_feed') }, g.feed.slice().reverse().map((f) => h('li', { class: f.ok ? 'ok' : '' }, f.ok ? t('di_feed_ok', { p: name(f.p) }) : [h('b', null, name(f.p)), ' ', f.text]))));
    }
    function answerForm() {
        const g = G(), me = mine();
        if (g.word) return tools();
        if (!me) return h('p', { class: 'di-note' }, t('di_watch'));
        if (!me.can_guess) return h('p', { class: 'di-note good', role: 'status' }, t('di_got_it'));
        const send = async () => {
            const input = document.getElementById('di-text'), text = input.value.trim();
            if (!text) return;
            input.value = '';
            input.focus();
            if (!await C.run('guess', { player_id: me.player_id, text }) && document.getElementById('di-text')) document.getElementById('di-text').value = text;
        };
        return h('form', { class: 'di-form', onsubmit: (e) => { e.preventDefault(); send(); } },
            h('input', { id: 'di-text', type: 'text', maxlength: '40', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'send', placeholder: t('di_answer'), 'aria-label': t('di_answer') }),
            h('button', { class: 'btn primary', type: 'submit' }, t('di_send')));
    }
    function hostPanel() {
        if (!isHost()) return null;
        return h('details', { class: 'panel di-host' }, h('summary', null, t('di_host_tools')),
            G().phase === 'draw' ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('di_close_turn')) : null,
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('di_end_q'), t('di_end'), () => C.run('end'), true) }, t('di_end')));
    }

    let live = null;   // the screen of a turn, kept while only its parts change: { key, root, parts }
    const keyNow = () => { const g = G(), me = mine(); return JSON.stringify([g.match, g.tid, g.phase, !!g.word, !!me && me.can_guess, C.netOk, isHost(), window.SpiaApp.lang]); };
    /** Called by app.js before a redraw: true = the parts that moved are up to date, nothing else to do. */
    function patch() {
        const g = G();
        if (!live || !live.root.isConnected || !g || g.status !== 'play' || g.phase !== 'draw' || live.key !== keyNow()) return false;
        for (const [k, draw] of Object.entries({ head, feed, crowd })) { const el = draw(); live.parts[k].replaceWith(el); live.parts[k] = el; }
        return true;
    }

    function chooseView() {
        const g = G();
        if (!g.choices) return h('p', { class: 'di-note big' }, t('di_choosing', { p: name(g.drawer) }));
        return h('div', { class: 'di-choose' }, h('h2', null, t('di_choose')),
            g.choices.map((w, i) => h('button', { class: 'btn big di-choice', onclick: () => { C.vibrate(20); C.run('pick', { choice: i }); } }, w)));
    }

    function playView() {
        const g = G();
        if (g.tid !== tid) newTurn();
        const parts = { head: head(), feed: feed(), crowd: crowd() };
        const offline = !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null;
        let root;
        if (g.phase === 'choose') root = h('div', { class: 'stack di' }, offline, parts.head, chooseView(), parts.crowd, hostPanel());
        else {
            sheet.el.setAttribute('role', 'img');
            sheet.el.setAttribute('aria-label', t('di_sheet'));
            const reveal = g.phase === 'reveal';
            root = h('div', { class: 'stack di' + (g.word ? ' drawing' : '') }, offline, parts.head,
                reveal ? h('div', { class: 'di-was', role: 'status' }, h('strong', null, t('di_was', { w: g.last.word })), h('span', null, t('di_why_' + g.last.why))) : null,
                h('div', { class: 'di-sheet' }, sheet.el),
                reveal ? (isHost() ? h('button', { class: 'btn primary', onclick: () => C.run('next') }, t('di_next')) : null) : answerForm(),
                reveal ? null : parts.feed, parts.crowd, hostPanel());
            if (!(iDraw() && asked)) watch();
        }
        live = { key: keyNow(), root, parts };
        return root;
    }

    function resultCard() {
        const g = G(), res = g.result, rows = res.rows.filter((r) => C.playerById(r.p));
        const names = res.winners.filter((p) => C.playerById(p)).map(name);
        return h('section', { class: 'panel result di-result' },
            h('h2', { class: 'di-win' }, names.length === 1 ? t('di_winner', { p: names[0] }) : names.length ? t('di_winners', { p: names.join(', ') }) : t('di_no_winner')),
            h('p', { class: 'muted' }, t('di_reason_' + res.reason)),
            h('ol', { class: 'di-standings' }, rows.map((r) => h('li', { class: res.winners.includes(r.p) ? 'win' : '' }, h('span', { class: 'di-name' }, name(r.p)), h('b', null, t('di_pts', { n: r.pts }))))));
    }

    function summary() {
        const s = C.state.settings;
        return h('div', { class: 'chips' }, [t('di_sum_rounds', { n: s.rounds }), t('di_sum_time', { n: s.time }), LANGS[s.lang]].map((x) => h('span', { class: 'chip soft' }, x)));
    }
    function settings(s, { set, host }) {
        const row = (key, values, label) => h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('di_set_' + key)), h('span', { class: 'set-desc' }, t(`di_set_${key}_d`))),
            h('div', { class: 'di-options', role: 'group', 'aria-label': t('di_set_' + key) }, values.map((v) => h('button', {
                class: 'btn small' + (s[key] === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s[key] === v), onclick: () => set({ [key]: v }) }, label ? label(v) : String(v)))));
        return [row('rounds', [1, 2, 3]), row('time', [60, 80, 100]), row('lang', Object.keys(LANGS), (l) => LANGS[l])];
    }

    return {
        init(core) {
            C = core;
            return { playView, resultCard, summary, settings, patch,
                lobbySettings: () => ({ lang: window.SpiaApp.lang }),   // the words start in the language of who opens the room
                pollMs: () => (G() && G().phase === 'draw' ? STATE_MS : 0) };
        },
    };
})();
