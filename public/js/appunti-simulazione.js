// public/js/appunti-simulazione.js — the practice test: choose, answer against the clock, hand in, read the correction, the past tests.
// The server keeps the time, the right answers and the grade; this page only shows what it is given and sends what is written, every few seconds.
(() => {
    'use strict';
    const C = window.AppuntiCommon;
    const { el, getJson } = C;
    const $ = (q) => document.querySelector(q);
    const API = '../api/appunti.php';
    const SAVE_EVERY = 3;       // seconds
    const form = $('#ex-form');
    const run = $('#ex-run');
    const day = new Intl.DateTimeFormat(VBLang.t('locale'), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const num = (n) => Number(n).toLocaleString(VBLang.t('locale'), { maximumFractionDigits: 1 });
    const fail = (e) => C.toast(e.message, 'err');
    let classId = 0;
    let leave = () => {};       // stops the clock and the saving of the test on the screen

    /* ---------- choosing ---------- */

    async function home() {
        leave();
        const id = classId;
        const info = await getJson(`${API}?action=study_info&class_id=${id}`);
        if (classId !== id) return;      // another class was chosen in the meantime
        const running = info.tests.find((t) => t.state === 'open');
        if (running) { await open(running.id); return; }
        run.hidden = true;
        run.replaceChildren();      // a correction still on its way must not bring its page back
        $('#ex-home').hidden = false;
        const off = !info.on || info.ai === 'demo';
        form.hidden = off;
        $('#off-note').hidden = info.ai === '';
        $('#off-note').textContent = info.ai ? C.errText({ code: info.ai }) + (off ? '' : ' ' + VBLang.t('ex_closed_only')) : '';
        form.open.disabled = info.ai !== '';
        if (info.ai) form.open.value = '0';
        $('#ex-past').hidden = !info.tests.length;
        $('#ex-list').replaceChildren(...info.tests.map((t) => el('li', {},
            el('span', {}, el('b', { text: t.grade !== null ? VBLang.t('ex_grade_n', { n: num(t.grade) }) : VBLang.t('ex_to_correct') }), el('br'),
                el('span', { class: 'muted small', text: `${t.subject ? t.subject + ' · ' : ''}${day.format(new Date(t.started_at * 1000))}` })),
            el('span', { class: 'row-actions' },
                el('button', { type: 'button', class: 'ghost mini', text: VBLang.t('open'), onclick: () => open(t.id).catch(fail) }),
                el('button', { type: 'button', class: 'danger mini', text: VBLang.t('delete'), onclick: () => remove(t.id) })))));
    }

    async function remove(id) {
        if (!confirm(VBLang.t('ex_delete_ask'))) return;
        try { await C.post(API, { action: 'exam_delete', id }); await home(); } catch (e) { fail(e); }
    }

    async function loadTopics() {
        const pool = $('#ex-pool');
        pool.textContent = VBLang.t('loading');
        $('#ex-topics').hidden = true;
        const sid = form.subject_id.value;
        const t = await getJson(`${API}?action=exam_topics&class_id=${classId}&subject_id=${sid}`);
        if (sid !== form.subject_id.value) return;      // another subject was chosen in the meantime
        pool.textContent = t.closed + t.open ? VBLang.t('ex_pool', { closed: t.closed, open: t.open }) : VBLang.t('ex_pool_empty');
        $('#ex-topics').hidden = t.topics.length < 2;
        $('#ex-topic-list').replaceChildren(...t.topics.map((x) => el('label', { class: 'check-row' }, el('input', { type: 'checkbox', name: 'topic', value: x.name }),
            el('span', {}, x.name, el('span', { class: 'muted small', text: ' · ' + VBLang.t('ex_topic_count', { closed: x.closed, open: x.open }) })))));
    }
    form.subject_id.addEventListener('change', () => loadTopics().catch(fail));

    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const want = { closed: Number(form.closed.value), open: Number(form.open.value) };
        if (!(want.closed + want.open)) { C.toast(VBLang.t('ex_choose_some'), 'err'); return; }
        try {
            const { test } = await C.post(API, { action: 'exam_start', class_id: classId, subject_id: Number(form.subject_id.value), minutes: Number(form.minutes.value), ...want,
                topics: [...form.querySelectorAll('input[name=topic]:checked')].map((x) => x.value) });
            if (test.questions.length < want.closed + want.open) C.toast(VBLang.t('ex_fewer', { n: test.questions.length }));
            answer(test);
        } catch (e) { C.toast(e.json && e.json.code === 'empty_pool' ? VBLang.t('ex_pool_empty') : e.message, 'err'); }
    });

    const screen = (...nodes) => {
        leave();
        $('#ex-home').hidden = true;
        run.hidden = false;
        run.replaceChildren(...nodes);
        window.scrollTo(0, 0);
    };
    async function open(id) {
        const { test } = await getJson(`${API}?action=exam_get&id=${id}`);
        if (test.state === 'open') answer(test); else { results(test); if (test.state === 'to_grade') correct(test); }
    }
    const heading = (q, n, tag = 'legend') => el(tag, { class: 'ex-q' }, el('span', { class: 'muted small', text: VBLang.t('ex_question_n', { n: n + 1 }) + (q.topic ? ' · ' + q.topic : '') }), el('br'), q.question);

    /* ---------- answering ---------- */

    function answer(test) {
        const mine = { ...test.answers };
        let dirty = {};             // changed here and not sent yet
        let flying = {};            // sent, no answer yet
        const known = {};           // question -> the texts the server may have because of this page; any other text comes from another device
        for (const [i, v] of Object.entries(mine)) known[i] = [v];
        let sending = false;
        let handing = false;
        let ticks = 0;
        let said = Infinity;
        const end = Date.now() + test.left * 1000;
        const clock = el('b', { class: 'ex-clock' });
        const saved = el('span', { class: 'muted small', text: VBLang.t('ex_saved') });
        const warn = el('span', { class: 'sr', role: 'status' });
        const set = (i, v) => { mine[i] = dirty[i] = v; saved.textContent = VBLang.t('ex_saving'); };

        /** The body of a save or of the delivery: only what was changed HERE (the test may be open, with newer answers, on another device). */
        const pack = (action, answers) => {
            const knew = {};
            for (const [i, v] of Object.entries(answers)) {
                knew[i] = known[i] || [];
                known[i] = [...knew[i], v];
                if (known[i].length > 6) known[i].splice(1, 1);     // the first is the last one confirmed
            }
            return { action, id: test.id, answers, knew };
        };
        const save = async (extra) => {
            if (!Object.keys(dirty).length || (sending && !extra) || handing) return;
            const part = dirty;
            dirty = {};
            flying = { ...flying, ...part };
            sending = true;
            try {
                const r = await C.rawPost(API, pack('exam_save', part), extra);
                if (r.state !== 'open') { if (!handing) await open(test.id); return; }
                for (const i of Object.keys(part)) {
                    const both = r.both[i];
                    if (both === undefined) known[i] = [part[i], ...known[i].slice(known[i].indexOf(part[i]) + 1)];
                    else if (dirty[i] === undefined) { mine[i] = both; known[i] = [both]; run.querySelectorAll('.ex-card')[i].querySelector('textarea').value = both; }
                }
                if (Object.keys(r.both).length) C.toast(VBLang.t('ex_both'), 'err');
                if (!Object.keys(dirty).length) saved.textContent = VBLang.t('ex_saved');
            } catch (e) {
                dirty = { ...part, ...dirty };      // tried again at the next tick
                saved.textContent = e.status === 401 ? e.message : VBLang.t('ex_not_saved');
            } finally { sending = false; flying = {}; }
        };
        const handIn = async (byClock) => {
            if (handing) return;
            const blank = test.questions.filter((q, i) => (q.type === 'mc' ? mine[i] === undefined : !(mine[i] || '').trim())).length;
            if (!byClock && !confirm(blank ? VBLang.t('ex_hand_in_blank', { n: blank }) : VBLang.t('ex_hand_in_ask'))) return;
            handing = true;
            try {
                const r = await C.busy(button, () => C.rawPost(API, pack('exam_submit', { ...flying, ...dirty })));
                if (Object.keys(r.both).length) C.toast(VBLang.t('ex_both'), 'err');
                if (byClock) C.toast(VBLang.t('ex_time_over'));
                results(r.test);
                if (r.test.state === 'to_grade') correct(r.test);
            } catch (e) { fail(e); setTimeout(() => { handing = false; }, 5000); }
        };
        const button = el('button', { type: 'button', text: VBLang.t('ex_hand_in'), onclick: () => handIn(false) });

        const tick = () => {
            const left = Math.max(0, Math.round((end - Date.now()) / 1000));
            clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
            for (const m of [1, 5]) if (left <= m * 60 && left > 0 && said > m) { if (left > m * 60 - 5) warn.textContent = VBLang.t('ex_minutes_left', { n: m }); said = m; break; }
            clock.classList.toggle('late', left <= 60);
            if (left === 0) handIn(true); else if (++ticks % SAVE_EVERY === 0) save();
        };
        const timer = setInterval(tick, 1000);
        const away = () => { if (document.visibilityState === 'hidden') save({ keepalive: true }); };      // the phone may close the page now

        screen(
            el('div', { class: 'ex-bar' }, el('span', {}, VBLang.t('ex_time_left'), ' ', clock), saved, warn, button),
            ...test.questions.map((q, i) => el('fieldset', { class: 'card ex-card' }, heading(q, i),
                q.type === 'mc'
                    ? q.options.map((o, k) => el('label', { class: 'ex-opt' }, el('input', { type: 'radio', name: 'q' + i, checked: mine[i] === k, onchange: () => set(i, k) }), el('span', { text: o })))
                    : el('textarea', { rows: 6, maxlength: '2000', value: mine[i] || '', 'aria-label': VBLang.t('ex_your_answer'), oninput: (ev) => set(i, ev.target.value) }))));
        document.addEventListener('visibilitychange', away);
        leave = () => { save(); clearInterval(timer); document.removeEventListener('visibilitychange', away); leave = () => {}; };
        tick();
    }

    /* ---------- the correction ---------- */

    /** The open answers: one request, asked once by the page after the delivery and then only by the button. */
    async function correct(test) {
        const box = $('#ex-ai');
        box.replaceChildren(el('p', { role: 'status', text: VBLang.t('ex_correcting') }));
        try { const r = await C.rawPost(API, { action: 'exam_grade', id: test.id }); if (box.isConnected) results(r.test); else if (run.hidden) await home(); }
        catch (e) { if (box.isConnected) retry(test, e.message); }
    }
    const retry = (test, why) => $('#ex-ai').replaceChildren(el('p', { role: 'status', text: `${why} ${VBLang.t('ex_kept')}` }),
        el('button', { type: 'button', text: VBLang.t('try_again'), onclick: () => correct(test) }));

    function results(test) {
        const CRITERIA = { correttezza: VBLang.t('ex_right'), completezza: VBLang.t('ex_complete'), chiarezza: VBLang.t('ex_clear') };
        const line = (label, text) => (text ? el('p', { class: 'ex-line' }, el('b', { text: label + ' ' }), text) : null);
        const card = (q, i) => {
            const r = test.result[i];
            const mine = test.answers[i];
            const source = el('p', { class: 'small' }, el('a', { href: C.sourceUrl(test.class_id, { kind: 'doc', id: q.doc_id }), target: '_blank', rel: 'noopener', text: VBLang.t('ex_source') }));
            if (q.type === 'mc') {
                return [el('p', { class: r.ok ? 'ex-ok' : 'ex-bad', text: r.ok ? VBLang.t('right_answer') : mine === undefined ? VBLang.t('ex_blank') : VBLang.t('wrong_answer') }),
                    r.ok ? null : line(VBLang.t('ex_your_answer'), q.options[mine]), line(VBLang.t('ex_right_answer'), q.options[q.answer]), q.explanation ? el('p', { class: 'ex-line', text: q.explanation }) : null, source];
            }
            return [mine && mine.trim() ? el('blockquote', { class: 'ex-mine', text: mine }) : el('p', { class: 'ex-bad', text: VBLang.t('ex_blank') }),
                r ? el('ul', { class: 'ex-crit' }, ...Object.entries(test.criteria).map(([k, max]) => el('li', { text: `${CRITERIA[k]}: ${r[k]}/${max}` }))) : null,
                r && r.plea ? el('p', { class: 'ex-line', text: VBLang.t('ex_plea') }) : null,
                r ? line(VBLang.t('ex_missing'), r.manca) : null, r ? line(VBLang.t('ex_tip'), r.commento) : null,
                el('details', {}, el('summary', { text: VBLang.t('ex_right_answer') }), el('div', { class: 'md' }, C.md(q.ref))), source];
        };
        screen(
            el('div', { class: 'card ex-grade' },
                test.grade !== null ? el('p', { class: 'ex-big', text: VBLang.t('ex_grade_n', { n: num(test.grade) }) }) : null,
                test.grade !== null ? el('p', { class: 'muted', text: VBLang.t('ex_points', { a: num(test.points), b: test.max }) }) : null,
                el('p', { text: VBLang.t('ex_not_a_grade') }), el('div', { id: 'ex-ai' }),
                el('button', { type: 'button', class: 'ghost', text: VBLang.t('ex_back'), onclick: () => home().catch(fail) })),
            ...test.questions.map((q, i) => el('section', { class: 'card ex-card' }, heading(q, i, 'h2'), card(q, i))));
        if (test.state === 'failed') retry(test, VBLang.t('ex_not_corrected'));
        if (test.state === 'grading') retry(test, VBLang.t('ex_grading'));
    }

    C.pickClass($('#class-select'), async (id) => {
        classId = id;
        const cls = await getJson(`../api/classi.php?action=class&id=${id}`);
        if (classId !== id) return;
        form.subject_id.replaceChildren(...cls.class.subjects.map((s) => el('option', { value: s.id, text: s.name })));
        await home();
        if (classId !== id) return;
        if (cls.class.subjects.length) await loadTopics(); else $('#ex-pool').textContent = VBLang.t('ex_pool_empty');
    }).catch(fail);
})();
