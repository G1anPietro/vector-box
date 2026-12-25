// public/js/appunti-flashcard.js — the flashcards: the list of the decks, the study of one, the editor (pages/appunti-flashcard.php, api/flashcard.php).
// The part after # is the screen, so the Back of the phone goes from a deck to the list.
(() => {
    'use strict';
    const C = window.AppuntiCommon, t = VBLang.t.bind(VBLang);
    const { el, getJson } = C;
    const $ = (q) => document.querySelector(q);
    const API = '../api/flashcard.php', MAX = 300;
    const form = $('#fl-edit'), study = $('#fl-study');
    const day = new Intl.DateTimeFormat(t('locale'), { day: 'numeric', month: 'long' });
    const fail = (e) => C.toast(e.message, 'err');
    let classId = 0, subjects = [], demo = false, editing = 0, dirty = false, at = '';
    let base = null;    // the deck being edited as the server gave it
    let visit = 0;      // counts the screens opened: an answer that arrives when another one is open is thrown away
    const here = () => { const n = visit; return () => n === visit; };

    const screen = (box) => { for (const x of [$('#fl-home'), study, form]) x.hidden = x !== box; window.scrollTo(0, 0); };
    const btn = (text, cls, onclick) => el('button', { type: 'button', class: cls, text, onclick });

    /* ---------- the decks ---------- */

    async function home() {
        const still = here();
        const [r, cls] = await Promise.all([getJson(`${API}?action=list&class_id=${classId}`), getJson(`../api/classi.php?action=class&id=${classId}`)]);
        if (!still()) return;
        subjects = cls.class.subjects;
        demo = r.ai === 'demo';
        $('#fl-ai').hidden = r.ai !== '';
        const name = (id) => (subjects.find((s) => s.id === id) || {}).name;
        $('#fl-decks').replaceChildren(...r.decks.map((d) => el('div', { class: 'card fl-deck' },
            el('div', {}, el('b', { text: d.title }), el('span', { class: 'muted small', text: [t('fl_numbers', { cards: d.cards, known: d.known }), name(d.subject_id), d.exam_date && d.exam_date >= r.today ? t('fl_exam_on', { d: day.format(C.parseDate(d.exam_date)) }) : '',
                d.mine ? (d.shared ? t('fl_shared') : '') : t('fl_from', { name: d.author })].filter(Boolean).join(' · ') })),
            el('div', { class: 'row-actions' },
                d.due ? btn(t('fl_study_n', { n: d.due }), '', () => { location.hash = 'studia=' + d.id; }) : btn(t('fl_practice'), 'ghost', () => { location.hash = 'studia=' + d.id; }),
                d.mine ? btn(t('edit'), 'ghost', () => { location.hash = 'modifica=' + d.id; }) : null,
                d.can_delete ? btn(t('delete'), 'danger', () => remove(d)) : null))));
        $('#fl-empty').hidden = r.decks.length > 0;
        $('#fl-empty').textContent = t(demo ? 'fl_none_demo' : 'fl_none');
        $('#fl-new').hidden = demo;
        $('#fl-remind').hidden = demo || !r.decks.length;
        screen($('#fl-home'));
    }

    async function remove(d) {
        if (!confirm(t('fl_delete_ask', { title: d.title }))) return;
        const still = here();
        try { await C.post(API, { action: 'delete', id: d.id }); C.toast(t('fl_deleted'), 'ok'); if (still()) await home(); } catch (e) { fail(e); }
    }

    /* ---------- the study ---------- */

    let keys = null;    // what a key of the keyboard does now
    async function start(id) {
        const still = here();
        const r = await getJson(`${API}?action=deck&id=${id}`);
        if (!still()) return;
        const today = r.cards.filter((c) => c.due), practice = !today.length;
        const left = practice ? r.cards : today;
        for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
        const total = left.length;
        const back = el('p', {}, el('a', { href: '#', text: t('fl_to_decks') }));
        screen(study);
        const next = () => {
            keys = null;
            if (!left.length) { study.replaceChildren(back, el('h1', { text: r.deck.title }), el('p', { class: 'empty', role: 'status', text: t(practice ? 'fl_done_practice' : 'fl_done') })); return; }
            const c = left[0];
            const answer = el('div', { class: 'fc-answer md', hidden: true }, C.md(c.back));
            const grade = async (g) => {
                keys = null;
                grades.querySelectorAll('button').forEach((b) => { b.disabled = true; });
                try { if (!practice) await C.rawPost(API, { action: 'review', card_id: c.id, grade: g }); } catch (e) { fail(e); if (still()) reveal(); return; }   // the same card stays: nothing is lost
                if (!still()) return;
                left.shift();
                if (g === 0) left.splice(Math.min(3, left.length), 0, c);   // again in a moment
                next();
            };
            const grades = el('div', { class: 'fl-grades', hidden: true }, btn(t('fl_no'), 'danger', () => grade(0)), btn(t('fl_almost'), 'ghost', () => grade(1)), btn(t('fl_yes'), '', () => grade(2)));
            const reveal = () => {
                answer.hidden = grades.hidden = false; show.hidden = true;
                grades.querySelectorAll('button').forEach((b) => { b.disabled = false; });
                keys = { 1: () => grade(0), 2: () => grade(1), 3: () => grade(2) };
            };
            const show = btn(t('show_the_answer'), 'fl-show', reveal);
            study.replaceChildren(back, el('h1', { text: r.deck.title }), el('p', { class: 'muted small', text: t('card_x_of_y', { i: total - new Set(left).size + 1, n: total, extra: '' }) }),
                el('div', { class: 'fc-card fl-big' }, el('div', { class: 'fc-q', text: c.front }), answer), show, grades);
            show.focus({ preventScroll: true });
        };
        next();
    }
    document.addEventListener('keydown', (e) => { if (!study.hidden && keys && keys[e.key] && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); keys[e.key](); } });

    /* ---------- the editor ---------- */

    const rows = () => [...$('#fl-cards').children];
    function count() {
        const list = rows();
        $('#fl-count').textContent = list.length ? `(${list.length})` : '';
        list.forEach((li, i) => {
            li.children[0].setAttribute('aria-label', t('fl_question', { n: i + 1 }));
            li.children[1].setAttribute('aria-label', t('fl_answer', { n: i + 1 }));
            li.children[2].setAttribute('aria-label', t('fl_remove_n', { n: i + 1 }));
        });
    }
    const field = (value, max, ph) => el('textarea', { rows: 2, maxlength: max, placeholder: ph, value });
    function put(c) {
        const li = el('li', {}, field(c.front, 300, t('question')), field(c.back, 1000, t('fl_answer', { n: '' }).trim()), btn('×', 'ghost', () => { li.remove(); dirty = true; count(); }));
        if (c.id) li.dataset.id = c.id;
        $('#fl-cards').append(li);
    }
    function add(cards, told) {
        const have = new Set(rows().map((li) => li.children[0].value.trim().toLowerCase()));
        rows().forEach((li) => { if (!li.children[0].value.trim() && !li.children[1].value.trim()) li.remove(); });   // the empty row of a new deck
        const fresh = cards.filter((c) => !c.front || !have.has(c.front.trim().toLowerCase())), room = MAX - rows().length;
        fresh.slice(0, room).forEach(put);
        count();
        if (fresh.length > room) C.toast(t('fl_too_many'), 'err');
        else if (told) C.toast(t('fl_cards_added', { n: fresh.length }), 'ok');
    }
    async function edit(id) {
        const still = here();
        const r = id ? await getJson(`${API}?action=deck&id=${id}`) : { deck: { title: '', subject_id: 0, exam_date: '', shared: false }, cards: [{ front: '', back: '' }] };
        if (!still()) return;
        editing = id; base = r;
        form.subject_id.replaceChildren(el('option', { value: '', text: '—' }), ...subjects.map((s) => el('option', { value: s.id, text: s.name })));
        form.title.value = r.deck.title;
        form.subject_id.value = r.deck.subject_id || '';
        form.exam_date.value = r.deck.exam_date || '';
        form.shared.checked = r.deck.shared;
        $('#fl-edit-title').textContent = t(id ? 'fl_deck_edit' : 'fl_deck_new');
        $('#fl-paste').value = $('#fl-topic').value = '';
        $('#fl-cards').replaceChildren();
        add(r.cards);
        dirty = false;
        screen(form);
    }
    /** The deck was saved from another tab or device while it was open here: its changes are brought in, what was written here stays. False = no room for all the cards. */
    function merge(r) {
        const same = (a, b) => !!a && !!b && a.front === b.front && a.back === b.back;
        const was = new Map(base.cards.map((c) => [c.id, c])), there = new Map(r.cards.map((c) => [c.id, c]));
        const ours = new Map(rows().filter((li) => li.dataset.id).map((li) => [Number(li.dataset.id), li]));
        const written = (li) => ({ front: li.children[0].value.trim(), back: li.children[1].value.trim() });
        // cards added there; cards changed there and here (or removed here): theirs comes in too, as one more card
        const extra = r.cards.filter((c) => !same(c, was.get(c.id)) && !(ours.has(c.id) && (same(written(ours.get(c.id)), was.get(c.id)) || same(written(ours.get(c.id)), c))));
        if (rows().length + extra.length > MAX) { C.toast(t('fl_too_many'), 'err'); return false; }
        for (const [id, li] of ours) {
            if (!same(written(li), was.get(id))) continue;      // changed here
            const c = there.get(id);
            if (c) { li.children[0].value = c.front; li.children[1].value = c.back; } else li.remove();
        }
        extra.forEach((c) => put(ours.has(c.id) ? { front: c.front, back: c.back } : c));
        for (const k of ['title', 'subject_id', 'exam_date']) if (form[k].value === String(base.deck[k] || '')) form[k].value = r.deck[k] || '';
        if (form.shared.checked === base.deck.shared) form.shared.checked = r.deck.shared;
        count();
        base = r; dirty = true;
        return true;
    }
    form.addEventListener('input', () => { dirty = true; });
    $('#fl-add').addEventListener('click', () => {
        const box = $('#fl-cards');
        if (rows().length >= MAX) { C.toast(t('fl_too_many'), 'err'); return; }
        const last = box.lastElementChild;
        if (!last || last.children[0].value.trim()) add([{ front: '', back: '' }]);
        box.lastElementChild.children[0].focus();
    });
    $('#fl-asked').addEventListener('click', async () => {
        try {
            const r = await C.busy($('#fl-asked'), () => getJson(`${API}?action=asked&class_id=${classId}&subject_id=${Number(form.subject_id.value) || 0}`));
            if (!r.cards.length) { C.toast(t('fl_none_asked'), 'err'); return; }
            dirty = true; add(r.cards, true);
        } catch (e) { fail(e); }
    });
    $('#fl-paste-go').addEventListener('click', () => {
        // a tab (a spreadsheet, Anki), " ; ", " = " or " - " between question and answer; the first one that is there
        const cards = $('#fl-paste').value.split('\n').map((l) => /^\s*(.+?)\s*(?:\t|;|\s=\s|\s[-–—]\s)\s*(.+?)\s*$/.exec(l)).filter(Boolean).map((m) => ({ front: m[1].slice(0, 300), back: m[2].slice(0, 1000) }));
        if (!cards.length) { C.toast(t('fl_nothing_pasted'), 'err'); return; }
        dirty = true; add(cards, true);
        $('#fl-paste').value = '';
    });
    $('#fl-ai-go').addEventListener('click', async () => {
        const topic = $('#fl-topic').value.trim();
        if (topic.length < 3) { C.toast(t('fl_topic_first'), 'err'); $('#fl-topic').focus(); return; }
        C.toast(t('fl_writing'));
        try {
            const r = await C.busy($('#fl-ai-go'), () => C.rawPost(API, { action: 'generate', class_id: classId, subject_id: Number(form.subject_id.value) || 0, topic }));
            if (!r.cards.length) { C.toast(t('fl_none_topic'), 'err'); return; }
            dirty = true; add(r.cards, true);
            if (!form.title.value.trim()) form.title.value = topic;
        } catch (e) { fail(e); }
    });
    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const cards = rows().map((li) => ({ id: Number(li.dataset.id) || 0, front: li.children[0].value.trim(), back: li.children[1].value.trim() }));
        const half = rows().find((li, i) => !cards[i].front !== !cards[i].back);   // half a card would be lost without a word
        if (half) { (half.children[0].value.trim() ? half.children[1] : half.children[0]).focus(); C.toast(t('fl_half'), 'err'); return; }
        const still = here();
        try {
            await C.post(API, { action: 'save', id: editing || undefined, version: base.deck.version, class_id: classId, title: form.title.value, subject_id: Number(form.subject_id.value) || 0, exam_date: form.exam_date.value, shared: form.shared.checked, cards });
            C.toast(t('fl_saved'), 'ok');
            if (!still()) return;
            dirty = false;
            screen($('#fl-home'));      // at once: on a slow network a second press on Save would make a second deck
            location.hash = '';
        } catch (e) {
            if (!e.json || e.json.code !== 'changed') { fail(e); return; }
            try { const r = await getJson(`${API}?action=deck&id=${editing}`); if (still() && merge(r)) C.toast(t('fl_changed'), 'err'); } catch (er) { fail(er); }
        }
    });
    window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

    /* ---------- which screen ---------- */

    async function route() {
        if (location.hash === at) return;
        if (dirty && !confirm(t('fl_leave_ask'))) { history.pushState(null, '', at || location.pathname + location.search); return; }
        dirty = false; at = location.hash; keys = null; visit++;
        const still = here();
        const m = /^#(studia|modifica)=(\d+|nuovo)$/.exec(at);
        try {
            if (m && !subjects.length) await home();    // opened from a link: the subjects are needed
            if (!still()) return;
            if (!m) { screen($('#fl-home')); await home(); } else if (m[1] === 'studia') await start(Number(m[2])); else await edit(Number(m[2]) || 0);
        } catch (e) { if (!still()) return; fail(e); if (m) location.hash = ''; }
    }
    window.addEventListener('hashchange', route);
    C.pickClass($('#class-select'), async (id) => { classId = id; subjects = []; at = null; await route(); }).catch(fail);
})();
