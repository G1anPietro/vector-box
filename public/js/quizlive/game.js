// public/js/quizlive/game.js
// Quiz live screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop); this file draws the match.
// A phone without players (the host's, or a spectator's) shows the big "screen" view; a player answers on a phone view.
// The server judges and never sends the right answer before the question is closed. The countdown is drawn from the time left
// that the server reports, so a wrong clock changes nothing. All text goes in with textContent (h()).
window.QuizliveGame = (() => {
    'use strict';
    const SHAPES = ['▲', '●', '■', '◆'];
    const MAX_Q = 30;

    // ---------- the set as text (pure: tests/quizlive.test.js runs these in node) ----------
    /** "question\n*right\nwrong\n\nnext..." -> { set: [{q, o, r}], error: null | { block, why } | { why: 'empty' | 'too_many' } } */
    function parseSet(text) {
        const blocks = String(text || '').replace(/\r/g, '').split(/\n[ \t]*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
        if (!blocks.length) return { set: [], error: { why: 'empty' } };
        if (blocks.length > MAX_Q) return { set: [], error: { why: 'too_many' } };
        const set = [];
        for (let i = 0; i < blocks.length; i++) {
            const [q, ...lines] = blocks[i];
            let r = -1, rights = 0;
            const o = lines.map((l, k) => {
                if (l[0] === '*') { rights++; r = k; return l.slice(1).trim(); }
                return l[0] === '\\' ? l.slice(1).trim() : l;
            });
            const distinct = new Set(o.map((x) => x.toLowerCase())).size === o.length;
            if (o.length < 2 || o.length > 4 || rights !== 1 || !distinct || o.includes('') || q.length > 140 || o.some((x) => x.length > 70)) return { set: [], error: { block: i + 1, why: 'bad' } };
            set.push({ q, o, r });
        }
        return { set, error: null };
    }
    function formatSet(set) {
        return (set || []).map((x) => [x.q, ...x.o.map((o, k) => (k === x.r ? '*' + o : (/^[*\\]/.test(o) ? '\\' + o : o)))].join('\n')).join('\n\n');
    }

    // ---------- screens ----------
    let C = null;
    let anchor = null, timer = null, ticker = null;

    const G = () => C.state.quizlive;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const isHost = () => !!C.state.is_host;
    const ui = () => { if (!C.ui.ql) C.ui.ql = { text: null, tv: false }; return C.ui.ql; };

    /** Absolute end time of the open question / reveal, set once per phase so a re-render keeps the same end. */
    function endsAt(left) {
        const g = G();
        const key = `${g.match}:${g.n}:${g.phase}`;
        if (!anchor || anchor.key !== key) anchor = { key, at: Date.now() + left * 1000 };
        clearTimeout(timer);
        timer = setTimeout(() => { if (window.SpiaApp) window.SpiaApp.refresh(); }, Math.max(150, anchor.at - Date.now() + 250));
        return anchor.at;
    }
    function countdown(at, total) {
        const left = Math.max(0, (at - Date.now()) / 1000);
        const num = h('span', { class: 'ql-count' }, String(Math.ceil(left)));
        clearInterval(ticker);
        ticker = setInterval(() => {
            if (!num.isConnected) { clearInterval(ticker); return; }
            num.textContent = String(Math.max(0, Math.ceil((at - Date.now()) / 1000)));
        }, 250);
        return h('div', { class: 'ql-clock' },
            h('div', { class: 'ql-bar', 'aria-hidden': 'true' }, h('div', { class: 'ql-bar-fill', style: `animation-duration:${total}s;animation-delay:-${Math.max(0, total - left).toFixed(2)}s` })), num);
    }

    /** Draws the join link as a QR code (vendor/qrcode.js, nothing leaves the page). Null when the library is not loaded. */
    function qrNode(url) {
        if (typeof window.qrcode !== 'function') return null;
        let q;
        try { q = window.qrcode(0, 'M'); q.addData(url); q.make(); } catch (e) { return null; }
        const n = q.getModuleCount(), pad = 2, NS = 'http://www.w3.org/2000/svg';
        let d = '';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${n + 2 * pad} ${n + 2 * pad}`);
        svg.setAttribute('class', 'ql-qr');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'QR');
        svg.setAttribute('shape-rendering', 'crispEdges');
        const bg = document.createElementNS(NS, 'rect');
        bg.setAttribute('width', n + 2 * pad); bg.setAttribute('height', n + 2 * pad); bg.setAttribute('fill', '#ffffff');
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', d); path.setAttribute('fill', '#000000');
        svg.append(bg, path);
        return svg;
    }

    /** The lobby header, for everybody: the code, the link and its QR. */
    function roomTop() {
        const s = C.state;
        const url = `${location.origin}${location.pathname}?room=${s.code}`;
        const g = G();
        return C.section(t('ql_join_title'),
            h('div', { class: 'ql-join' },
                h('div', { class: 'ql-join-text' },
                    h('div', { class: 'ql-code', 'aria-label': s.code }, s.code),
                    h('p', { class: 'small muted' }, t('ql_join_note', { url: `${location.host}${location.pathname}` })),
                    h('p', { class: 'small' }, g && g.total ? t('ql_questions_n', { n: g.total }) : t('ql_no_questions'))),
                qrNode(url)));
    }

    function mineInGame() { return G().me.map((m) => m.player_id); }
    /** Players of this phone that are not in the match (joined late) and the screen view are both "no players here". */
    const screenView = () => !mineInGame().length || ui().tv;

    function board(limit) {
        const g = G();
        const gains = (g.reveal && g.reveal.gains) || {};
        return h('ol', { class: 'ql-board', 'aria-label': t('ql_board') }, g.board.slice(0, limit).map((b) => h('li', { class: mineInGame().includes(b.id) ? 'me' : '' },
            h('span', { class: 'ql-board-name' }, name(b.id)),
            gains[b.id] ? h('span', { class: 'ql-gain' }, '+' + gains[b.id]) : null,
            h('strong', null, t('ql_pts', { n: b.points })))));
    }

    function tiles(q, g, picked) {
        const r = g.reveal;
        const counts = r ? r.counts : null;
        return h('div', { class: 'ql-opts' + (r ? ' reveal' : '') }, q.options.map((o, i) => {
            const cls = `ql-opt o${i}` + (r ? (i === r.right ? ' good' : (picked === i ? ' bad' : ' dim')) : '');
            const body = [h('span', { class: 'ql-shape', 'aria-hidden': 'true' }, r ? (i === r.right ? '✓' : (picked === i ? '✗' : SHAPES[i])) : SHAPES[i]), h('span', { class: 'ql-opt-text' }, o)];
            if (r) body.push(h('span', { class: 'ql-opt-count' }, String(counts[i])));
            return h('div', { class: cls }, body);
        }));
    }
    const answerTiles = (q, pid) => h('div', { class: 'ql-opts' }, q.options.map((o, i) => h('button', { class: `ql-opt o${i}`, onclick: () => { C.vibrate(25); C.run('answer', { player_id: pid, choice: i }); } },
        h('span', { class: 'ql-shape', 'aria-hidden': 'true' }, SHAPES[i]), h('span', { class: 'ql-opt-text' }, o))));

    function hostPanel() {
        if (!isHost()) return null;
        const g = G();
        return h('details', { class: 'panel ql-host' }, h('summary', null, t('ql_host_tools')),
            g.phase === 'question' ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('ql_close_now')) : null,
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('ql_end_q'), t('ql_end'), () => C.run('end'), true) }, t('ql_end')));
    }
    const tvToggle = () => (mineInGame().length ? h('button', { class: 'btn small ghost ql-tvbtn', onclick: () => { ui().tv = !ui().tv; C.scheduleRender(true); } }, ui().tv ? t('ql_tv_off') : t('ql_tv')) : null);

    function playView() {
        const g = G(), q = g.q;
        const screen = screenView();
        const open = g.phase === 'question';
        const head = h('div', { class: 'ql-top' }, h('span', null, t('ql_q_n', { n: g.n, m: g.total })), tvToggle());
        const late = C.myPlayers().length && !mineInGame().length;   // joined after the start: watches this match
        const wrap = (...kids) => h('div', { class: 'stack ql' + (screen ? ' screen' : '') }, !C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
            head, late ? h('p', { class: 'muted small center' }, t('ql_watching')) : null, ...kids, hostPanel());
        if (!q) return wrap();
        if (open) {
            const at = endsAt(q.left);
            const clock = countdown(at, q.time);
            const asked = h('p', { class: 'ql-wait' }, t('ql_answers_n', { n: g.answered.length, m: g.order.length }));
            if (screen) return wrap(clock, h('p', { class: 'ql-q' }, q.text), tiles(q, g, null), asked);
            const todo = g.me.find((m) => !m.answered);
            const mine = C.myPlayers().filter((p) => mineInGame().includes(p.id));
            return wrap(clock, h('p', { class: 'ql-q' }, q.text),
                todo ? [mine.length > 1 ? h('p', { class: 'ql-who' }, t('ql_answering', { p: name(todo.player_id) })) : null, answerTiles(q, todo.player_id)]
                    : [tiles(q, { reveal: null }, null), h('p', { class: 'ql-wait' }, t('ql_sent'))],
                asked);
        }
        // reveal
        const r = g.reveal;
        if (!r) return wrap();
        const at = endsAt(g.next_left || 0);
        const next = h('p', { class: 'ql-next muted small' }, t('ql_next_in'), ' ', h('b', { class: 'ql-count' }, String(Math.ceil(Math.max(0, (at - Date.now()) / 1000)))));
        const nextBtn = isHost() ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('ql_next')) : null;
        if (screen) return wrap(h('p', { class: 'ql-q' }, q.text), tiles(q, g, null), h('h2', { class: 'ql-h' }, t('ql_board')), board(8), next, nextBtn);
        const me = g.me[0];   // a shared phone shows the first player's result
        const picked = me ? r.answers[me.player_id] : undefined;
        const gain = me ? r.gains[me.player_id] : 0;
        const rank = me ? g.board.findIndex((b) => b.id === me.player_id) + 1 : 0;
        return wrap(h('p', { class: 'ql-q small' }, q.text), tiles(q, g, picked === undefined ? null : picked),
            h('p', { class: 'ql-verdict' + (gain ? ' ok' : ' hit') }, gain ? t('ql_right', { n: gain }) : (picked === undefined ? t('ql_missed') : t('ql_wrong'))),
            me ? h('p', { class: 'ql-rank' }, t('ql_rank_n', { n: rank, pts: g.board[rank - 1].points })) : null, next, nextBtn);
    }

    function resultCard() {
        const g = G(), res = g.result || { ranking: [], winners: [], reason: 'host_ended' };
        const names = res.winners.map(name).join(', ');
        const title = !res.winners.length ? t('ql_no_winner') : (res.winners.length > 1 ? t('ql_winners', { p: names }) : t('ql_winner', { p: names }));
        return h('section', { class: 'panel result ql-result' },
            h('div', { class: 'stamp result-stamp' }, title),
            h('div', { class: 'muted' }, t('ql_reason_' + res.reason)),
            h('h3', { class: 'set-group' }, t('ql_final')),
            h('ol', { class: 'ql-board' }, res.ranking.filter(([id]) => C.playerById(id)).map(([id, pts]) => h('li', { class: res.winners.includes(id) ? 'win' : '' },
                h('span', { class: 'ql-board-name' }, name(id)), h('strong', null, t('ql_pts', { n: pts }))))));
    }

    function summary() {
        const s = C.state.settings, g = G();
        const chips = [t('ql_sum_time', { n: s.time }), g && g.total ? t('ql_questions_n', { n: g.total }) : t('ql_no_questions')];
        if (s.scores) chips.push(t('set_scores'));
        return h('div', { class: 'chips' }, chips.map((c) => h('span', { class: 'chip soft' }, c)));
    }

    // ---------- the settings sheet: time, scores and the question editor (host only) ----------
    function editor(host) {
        const u = ui(), g = G();
        if (!host) return h('p', { class: 'muted small' }, t('ql_host_only_set'));
        let stored = '';
        try { stored = localStorage.getItem('quizlive-draft') || ''; } catch (e) { /* private mode */ }
        const text = u.text !== null ? u.text : (g && g.set && g.set.length ? formatSet(g.set) : stored);
        const save = async () => {
            const box = document.getElementById('ql-text');
            const val = box ? box.value : text;
            const p = parseSet(val);
            if (p.error) { C.toast(p.error.why === 'empty' ? t('ql_edit_empty') : p.error.why === 'too_many' ? t('ql_edit_too_many') : t('ql_edit_err', { n: p.error.block }), 'bad'); return; }
            const r = await C.run('set_questions', { questions: p.set }, t('ql_edit_saved', { n: p.set.length }));
            if (r) { try { localStorage.setItem('quizlive-draft', val); } catch (e) { /* private mode */ } }
        };
        const sample = async (lang) => {
            if (!(await C.run('load_sample', { lang }))) return;
            const box = document.getElementById('ql-text');   // render() keeps what is typed in a box, so the box is filled by hand
            ui().text = formatSet(G().set);
            if (box) box.value = ui().text;
        };
        return [
            h('h3', { class: 'set-group' }, t('ql_edit_title')),
            h('p', { class: 'set-desc' }, t('ql_edit_format')),
            h('textarea', { id: 'ql-text', class: 'ql-text', rows: '14', maxlength: '12000', spellcheck: 'false', placeholder: t('ql_edit_ph'), 'aria-label': t('ql_edit_title'),
                oninput: (e) => { u.text = e.target.value; } }, text),
            h('div', { class: 'row2' },
                h('button', { class: 'btn primary', onclick: save }, t('ql_edit_save')),
                h('button', { class: 'btn ghost', onclick: () => sample('it') }, t('ql_sample_it')),
                h('button', { class: 'btn ghost', onclick: () => sample('en') }, t('ql_sample_en'))),
            h('p', { class: 'set-desc' }, t('ql_sample_note')),
        ];
    }

    function settings(s, { set, toggle, host }) {
        return [
            h('div', { class: 'set-row' },
                h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('ql_set_time')), h('span', { class: 'set-desc' }, t('ql_set_time_d'))),
                h('div', { class: 'ql-times', role: 'group' }, [10, 20, 30, 45].map((n) => h('button', {
                    class: 'btn small' + (s.time === n ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s.time === n), onclick: () => set({ time: n }),
                }, `${n} s`)))),
            toggle('scores', t('set_scores'), t('ql_set_scores_d')),
            editor(host),
        ];
    }

    return {
        parseSet, formatSet,
        init(core) { C = core; return { playView, resultCard, summary, settings, roomTop }; },
    };
})();
