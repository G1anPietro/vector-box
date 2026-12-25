// public/js/appunti-chiedi.js — "Ask the notes": the question, the answer with its numbered sources, "Try again" when the AI fails.
// The answer is untrusted text: AppuntiCommon.md builds it with text nodes only, and the links are made here from the sources of the server.
(() => {
    'use strict';
    const C = window.AppuntiCommon;
    const { el, getJson } = C;
    const $ = (q) => document.querySelector(q);
    const form = $('#ask-form');
    const day = new Intl.DateTimeFormat(VBLang.t('locale'), { day: 'numeric', month: 'short', year: 'numeric' });
    let classId = 0;

    const sourceName = (s) => s.title || (s.kind === 'file' ? VBLang.t('file') : s.kind === 'doc' ? VBLang.t('document') : VBLang.t('written_notes'));
    const link = (cid, s, props) => el('a', { href: C.sourceUrl(cid, s), target: '_blank', rel: 'noopener', ...props });   // a new tab: the answers here are not saved anywhere

    function show(box, cid, r) {
        if (!r.found) { box.replaceChildren(el('p', { text: VBLang.t('ask_not_found') })); return; }
        const answer = el('div', { class: 'md' }, C.md(r.answer));
        answer.querySelectorAll('.cite').forEach((c) => {
            const n = Number((/^\[L(\d+)\]$/.exec(c.textContent) || [])[1]);
            const s = r.sources[n - 1];
            if (s) c.replaceWith(link(cid, s, { class: 'cite', text: `[${n}]`, 'aria-label': VBLang.t('ask_source_n', { n, name: sourceName(s) }) }));
        });
        box.replaceChildren(answer, el('h3', { text: VBLang.t('ask_sources') }),
            el('ol', { class: 'ask-src' }, ...r.sources.map((s) => el('li', {}, link(cid, s, { text: sourceName(s) }),
                el('span', { class: 'muted small', text: ` · ${s.subject}${s.date ? ' · ' + day.format(C.parseDate(s.date)) : ''}` })))),
            el('p', { class: 'muted small', text: VBLang.t('ask_check') }));
    }

    form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const question = form.question.value.trim();
        if (!question) return;
        const body = { action: 'ask', class_id: classId, subject_id: Number(form.subject_id.value) || 0, question };
        const box = el('div', { 'aria-live': 'polite' });
        $('#answers').prepend(el('section', { class: 'card ask-card' }, el('h2', { text: question }), box));
        const run = async () => {
            box.replaceChildren(el('p', { class: 'muted', text: VBLang.t('ask_reading') }));
            try { show(box, body.class_id, await C.rawPost('../api/appunti.php', body)); }
            catch (e) { box.replaceChildren(el('p', { text: e.message }), el('button', { type: 'button', class: 'ghost', text: VBLang.t('try_again'), onclick: run })); }
        };
        form.question.value = '';
        C.busy(form.querySelector('button'), run);
    });

    C.pickClass($('#class-select'), async (id) => {
        classId = id;
        const [info, cls] = await Promise.all([getJson(`../api/appunti.php?action=study_info&class_id=${id}`), getJson(`../api/classi.php?action=class&id=${id}`)]);
        if (classId !== id) return;      // another class was chosen in the meantime
        form.subject_id.replaceChildren(el('option', { value: '', text: VBLang.t('all_subjects') }), ...cls.class.subjects.map((s) => el('option', { value: s.id, text: s.name })));
        form.hidden = info.ai !== '';
        $('#off-note').hidden = info.ai === '';
        $('#off-note').textContent = info.ai ? C.errText({ code: info.ai }) : '';
    }).catch((e) => C.toast(e.message, 'err'));
})();
