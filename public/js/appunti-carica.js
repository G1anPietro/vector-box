// public/js/appunti-carica.js — the upload page: camera, files (with drag and drop), text, AI document.
// Photos/files/text become one upload (api/appunti.php action=upload) with a progress bar; the lesson is guessed
// from the photo time and the timetable, like on the main page.
(() => {
    'use strict';
    const C = window.AppuntiCommon;
    const { el, getJson, post } = C;
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => [...document.querySelectorAll(s)];
    const EVENT_KINDS = { verifica: VBLang.t('written_test'), interrogazione: VBLang.t('oral_exam') };

    let classes = [];
    let current = null;
    let method = null;
    let queue = [];          // File objects waiting to be sent
    let csrf = '';

    // Messages in a toast at the bottom of the screen (the buttons are far from the top of the page)
    function status(msg, kind = '') { if (msg) C.toast(msg, kind); }
    const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const subjectName = (id) => (current.subjects.find((s) => s.id === id) || {}).name || '?';

    /* ---------- methods ---------- */

    function choose(m) {
        method = m;
        $('#send-btn').textContent = VBLang.t('upload');
        $$('.method').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.method === m)));
        $$('.panel').forEach((p) => { p.hidden = p.id !== 'p-' + m; });
        const material = ['camera', 'files', 'text'].includes(m);
        $('#where').hidden = !material;
        $('#queue-box').hidden = !material || m === 'text' || !queue.length;
        $('#send-row').hidden = !material;
        status('');
        if (m === 'camera') $('#camera-input').click();
    }
    $$('.method').forEach((b) => b.addEventListener('click', () => choose(b.dataset.method)));

    /* ---------- where: lesson suggestion ---------- */

    let picks = 0;   // how many times a lesson was chosen by hand
    async function fillLessons(date, preferred) {
        const sel = $('#w-lesson');
        const before = picks, cls = current;
        let lessons = [];
        try { lessons = (await getJson(`../api/appunti.php?action=lessons&class_id=${current.id}&date=${date}`)).lessons; } catch (e) { /* none */ }
        if ($('#w-date').value !== date || current !== cls) return;      // another day (or class) was chosen in the meantime
        if (picks !== before) preferred = sel.value;  // ... or a lesson
        const groups = [];
        if (lessons.length) {
            groups.push(el('optgroup', { label: VBLang.t('lessons_of_the_day') }, ...lessons.map((l) => el('option', {
                value: `${l.subject_id}|${l.period}`,
                text: `${l.period === l.period_to ? VBLang.t('period_one', { n: l.period }) : VBLang.t('period_range', { from: l.period, to: l.period_to })} · ${l.label || subjectName(l.subject_id)} (${l.start}–${l.end})` }))));
        }
        groups.push(el('optgroup', { label: lessons.length ? VBLang.t('other_subject') : VBLang.t('subject') }, ...current.subjects.map((s) => el('option', { value: `${s.id}|`, text: s.name }))));
        sel.replaceChildren(el('option', { value: '', text: current.subjects.length ? VBLang.t('choose') : VBLang.t('the_class_representative_has_not_entered') }), ...groups);
        if (preferred && [...sel.options].some((o) => o.value === preferred)) sel.value = preferred;
        fillTopics();
    }

    /** The topic of the upload: "the site decides" by the day, or one of the subject's topics (shown only if the subject has any). */
    function fillTopics() {
        const sid = Number(($('#w-lesson').value || '').split('|')[0]) || 0;
        const list = sid ? (current.topics || []).filter((t) => t.subject_id === sid) : [];
        $('#w-topic-l').hidden = !list.length;
        $('#w-topic').replaceChildren(el('option', { value: '0', text: VBLang.t('the_site_decides_based_on_the') }), ...list.map((t) => el('option', { value: t.id, text: t.name })));
    }
    $('#w-lesson').addEventListener('change', fillTopics);

    async function suggest(tsSeconds, fromFile) {
        const cls = current;
        try {
            const s = await getJson(`../api/appunti.php?action=suggest&class_id=${current.id}&ts=${Math.floor(tsSeconds)}`);
            if (byHand || current !== cls) return;      // chosen while the answer was on its way
            $('#w-date').value = s.date;
            await fillLessons(s.date, s.lesson ? `${s.lesson.subject_id}|${s.lesson.period}` : null);
            if (fromFile) {
                const when = new Date(tsSeconds * 1000).toLocaleString(VBLang.t('locale'), { weekday: 'long', hour: '2-digit', minute: '2-digit' });
                $('#w-hint').textContent = s.lesson ? VBLang.t('photos_from_i_picked_the_lesson', { date: when }) : VBLang.t('photos_from_choose_the_lesson_yourself', { date: when });
            }
        } catch (e) { /* keep what is there */ }
    }
    let byHand = false;   // the day or the lesson was chosen by the person (or by the link they came from): the time of a photo does not change it
    $('#w-date').addEventListener('change', (ev) => { byHand = true; fillLessons(ev.target.value); });
    $('#w-lesson').addEventListener('change', () => { byHand = true; picks++; });

    window.addEventListener('beforeunload', (ev) => { if ($('#text-input').value.trim()) ev.preventDefault(); });      // a text not sent yet
    /* ---------- queue ---------- */

    let maxFiles = 20;   // the site's limit, read from the server (the admin can change it)
    let moreDays = [];   // extra lesson days for the same material (the representative)
    function drawMoreDays() {
        $('#w-more-list').replaceChildren(...moreDays.map((d) => el('li', {}, el('span', { text: d }),
            el('button', { type: 'button', class: 'ghost mini', text: '✕', title: VBLang.t('remove'), onclick: () => { moreDays = moreDays.filter((x) => x !== d); drawMoreDays(); } }))));
    }
    $('#w-more-add').addEventListener('click', () => {
        const d = $('#w-more-date').value;
        if (!d) return;
        if (d === $('#w-date').value) { status(VBLang.t('that_day_is_already_the_one'), 'err'); return; }
        if (moreDays.length >= 30) { status(VBLang.t('at_most_31_days'), 'err'); return; }
        if (!moreDays.includes(d)) moreDays.push(d);
        moreDays.sort(); drawMoreDays(); $('#w-more-date').value = '';
    });

    function addFiles(list) {
        const files = [...list];
        if (!files.length) return;
        queue.push(...files);
        if (queue.length > maxFiles) { queue = queue.slice(0, maxFiles); status(VBLang.t('at_most_files_at_a_time', { n: maxFiles }), 'err'); }
        renderQueue();
        // an audio file says when it was recorded inside itself; the date of the file is only the fallback
        Promise.all(files.map(async (f) => (f.type.startsWith('audio/') && await C.mediaTime(f)) || f.lastModified || Date.now()))
            .then((times) => { if (!byHand) suggest(Math.min(...times) / 1000, true); });
    }

    function renderQueue() {
        $('#queue-box').hidden = !queue.length || method === 'text';
        $('#queue').replaceChildren(...queue.map((f, i) => {
            const thumb = f.type.startsWith('image/') && !/heic|heif/.test(f.type)
                ? el('img', { class: 'qthumb', alt: '', src: URL.createObjectURL(f) })
                : el('span', { class: 'qthumb icon', text: f.type.startsWith('audio/') ? '🎧' : f.type === 'application/pdf' ? '📕' : /html/.test(f.type) || /\.html?$/i.test(f.name) ? '🌐' : '📄' });
            return el('li', {}, thumb, el('span', { class: 'qname', text: `${f.name} · ${C.sizeText(f.size)}` }),
                el('button', { type: 'button', class: 'ghost mini', text: '×', 'aria-label': VBLang.t('remove'), onclick: () => { queue.splice(i, 1); renderQueue(); } }));
        }));
    }

    $('#camera-input').addEventListener('change', (ev) => { addFiles(ev.target.files); ev.target.value = ''; });
    $('#files-input').addEventListener('change', (ev) => { addFiles(ev.target.files); ev.target.value = ''; });
    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
    // files can be dropped anywhere on the page (the zone included): they go to the queue (the "Scegli file" way), whatever the way chosen before
    window.VBDrop.attach({ label: VBLang.t('drop_them_here'), hint: VBLang.t('photos_audio_pdf_word_powerpoint'), onFiles: (files) => { if (!['camera', 'files'].includes(method)) choose('files'); addFiles(files); } });

    $('#text-input').addEventListener('input', () => { $('#text-preview').replaceChildren(C.md($('#text-input').value)); });

    /* ---------- send (XHR for the progress bar) ---------- */

    $('#send-btn').addEventListener('click', () => {
        const [subjectId, period] = ($('#w-lesson').value || '').split('|');
        if (!subjectId) { status(VBLang.t('choose_the_lesson_or_the_subject'), 'err'); return; }
        const text = method === 'text' ? $('#text-input').value.trim() : '';
        if (method !== 'text' && !queue.length) { status(VBLang.t('add_at_least_one_photo_or'), 'err'); return; }
        if (method === 'text' && !text) { status(VBLang.t('write_something'), 'err'); return; }

        // The queue (js/appunti-upload.js) sends it in pieces, survives a lost connection or a reload, and keeps going on the other pages
        const files = method !== 'text' ? queue.slice() : [];
        C.busy($('#send-btn'), () => window.AppuntiUpload.enqueue({
            class_id: current.id, label: subjectName(Number(subjectId)),
            fields: { subject_id: subjectId, period: period || '', kind: $('#w-kind').value, lesson_date: $('#w-date').value, title: $('#w-title').value, body: text, topic_id: Number($('#w-topic').value) || 0,
                       ...(moreDays.length && (current.perms || []).includes('material') ? { extra_dates: moreDays } : {}) },
            files,
        }).then(() => {
            status(files.length ? VBLang.t('queued_it_starts_by_itself_and') : VBLang.t('sending'), 'ok');
            $('#send-btn').textContent = VBLang.t('upload_more');
            queue = queue.filter((f) => !files.includes(f));      // what was added while the photos were being prepared is still to be sent
            byHand = byHand && queue.length > 0;
            renderQueue(); moreDays = []; drawMoreDays();
            if (text && $('#text-input').value.trim() === text) { $('#text-input').value = ''; $('#text-preview').replaceChildren(); }
            $('#w-title').value = ''; $('#w-hint').textContent = '';
        }).catch((e) => status(VBLang.t('cannot_prepare_the_files') + e.message, 'err')));
    });
    window.AppuntiUpload.on('done', (job, info) => {
        status(VBLang.t('uploaded_to_thank_you_you_will', { label: job.label || VBLang.t('class_fallback') }) + (info.duplicates.length ? VBLang.t('already_there_and_skipped', { files: info.duplicates.join(', ') }) : ''), 'ok');
        if (current && current.id === job.class_id) updateLimits();
    });

    async function updateLimits() {
        try {
            const u = await getJson(`../api/appunti.php?action=usage&class_id=${current.id}`);
            if (u.upload) maxFiles = u.upload.files;
            const per = u.upload ? VBLang.t('files_per_upload', { n: u.upload.files }) : '';
            $('#limits').textContent = VBLang.t('limits_line', { perUpload: per, mb: u.limits_mb.file, used: C.sizeText(u.used_bytes), total: u.limits_mb.class >= 1024 ? (u.limits_mb.class / 1024).toFixed(1) + ' GB' : u.limits_mb.class + ' MB' });
        } catch (e) { /* ignore */ }
    }

    /* ---------- AI document ---------- */

    let aiEvents = [];
    async function fillAiForm() {
        const f = $('#ai-form');
        f.subject_id.replaceChildren(...current.subjects.map((s) => el('option', { value: s.id, text: s.name })));
        let events = [];
        const cls = current;
        try { events = (await getJson(`../api/appunti.php?action=events&class_id=${current.id}`)).events.filter((e) => e.kind !== 'altro'); } catch (e) { /* none */ }
        if (current !== cls) return;
        events.sort((a, b) => (a.date < b.date ? 1 : -1));
        aiEvents = events;
        fillEventOptions();
        f.lesson_date.value = f.lesson_date.value || todayStr();
        toggleAiTarget();
    }
    /** The tests of the chosen subject (the subject is chosen first, in step 1). */
    function fillEventOptions(keep) {
        const f = $('#ai-form');
        const mine = aiEvents.filter((e) => String(e.subject_id) === f.subject_id.value);
        f.event_id.replaceChildren(...(mine.length
            ? mine.map((e) => el('option', { value: e.id, text: `${EVENT_KINDS[e.kind]} · ${C.dayFmt.format(C.parseDate(e.date))}` }))
            : [el('option', { value: '', text: VBLang.t('no_test_of_this_subject_in') })]));
        if (keep && [...f.event_id.options].some((o) => o.value === keep)) f.event_id.value = keep;
    }
    /** What the answer of the other AI must look like for the chosen document (step 4). */
    const FORMAT_HINT = {
        schema: VBLang.t('the_diagram_is_given_to_the'),
        quiz: VBLang.t('the_quiz_is_given_to_the'),
        _text: VBLang.t('this_document_is_given_to_the') };
    /** Downloads the material for what was chosen in step 1: a test (its material since the previous test) or one lesson day. */
    async function getMaterial(action, btn) {
        const f = $('#ai-form');
        const lesson = f.kind.value === 'lezione';
        const asPdf = action === 'pdf';
        if (asPdf) action = 'ai_pack';
        const byRange = $('#ai-range-on').checked;
        const q = new URLSearchParams({ action, class_id: current.id, scope: byRange ? 'range' : lesson ? 'day' : 'event', ...(asPdf ? { format: 'pdf' } : {}) });
        if (byRange) {
            const from = $('#ai-from').value, to = $('#ai-to').value;
            if (!from || !to || from > to) { status(VBLang.t('choose_the_first_and_the_last'), 'err'); return; }
            q.set('from', from); q.set('to', to); q.set('subject_id', f.subject_id.value);
            if (!lesson) q.set('dispensa', '1');   // for a test: the handout prompts, not the single-lesson ones
        } else if (lesson) {
            if (!f.lesson_date.value) { status(VBLang.t('choose_the_day_of_the_lesson'), 'err'); return; }
            q.set('date', f.lesson_date.value); q.set('subject_id', f.subject_id.value);
        } else {
            if (!f.event_id.value) { status(VBLang.t('choose_a_test_add_it_first'), 'err'); return; }
            q.set('event_id', f.event_id.value);
        }
        if ($('#aiget-audio').checked) q.set('audio', '1');
        btn.disabled = true;
        status(action === 'zip' ? VBLang.t('preparing_the_zip') : VBLang.t('preparing_the_file_for_the_ai'));
        try {
            const r = await fetch('../api/appunti.php?' + q, { credentials: 'same-origin' });
            if (!r.ok) { const j = await r.json().catch(() => null); throw new Error(j && j.error ? j.error : VBLang.t('download_failed')); }
            const cd = r.headers.get('content-disposition') || '';
            const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
            const name = m ? decodeURIComponent(m[1]) : (action === 'zip' ? 'appunti.zip' : asPdf ? VBLang.t('notes_for_ai_pdf') : VBLang.t('notes_for_ai_md'));
            const url = URL.createObjectURL(await r.blob());
            const a = el('a', { href: url, download: name });
            document.body.append(a); a.click();
            setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
            status(action === 'zip' ? VBLang.t('downloaded_prompt_txt_is_inside_too') : VBLang.t('downloaded_attach_it_to_the_ai'), 'ok');
        } catch (e) { status(e.message, 'err'); } finally { btn.disabled = false; }
    }
    $('#aiget-md').addEventListener('click', (ev) => getMaterial('ai_pack', ev.currentTarget));
    $('#aiget-pdf').addEventListener('click', (ev) => getMaterial('pdf', ev.currentTarget));
    $('#aiget-zip').addEventListener('click', (ev) => getMaterial('zip', ev.currentTarget));
    function toggleAiTarget() {
        const lesson = $('#ai-form').kind.value === 'lezione';
        $('#ai-format').textContent = FORMAT_HINT[$('#ai-form').kind.value] || FORMAT_HINT._text;
        $$('#p-ai .for-lesson').forEach((x) => { x.hidden = !lesson; });
        $$('#p-ai .for-event').forEach((x) => { x.hidden = lesson; });
        showPrompt();
    }
    $('#p-ai [name="kind"]').addEventListener('change', toggleAiTarget);
    $('#ai-range-on').addEventListener('change', (ev) => {
        $('#ai-range').hidden = !ev.target.checked;
        if (ev.target.checked && !$('#ai-to').value) { $('#ai-to').value = todayStr(); }
    });
    $('#p-ai [name="subject_id"]').addEventListener('change', () => fillEventOptions());

    /* Step 3: the exact text to give the AI for the chosen document (the same prompts that are inside the downloaded file) */
    const promptCache = {};
    async function promptFor(kind) {
        if (!promptCache[kind]) promptCache[kind] = await getJson(`../api/appunti.php?action=ai_prompt&kind=${kind}`);
        return promptCache[kind];
    }
    async function showPrompt() {
        const kind = $('#ai-form').kind.value;
        try {
            const p = await promptFor(kind);
            $('#aiw-prompt').textContent = p.prompt;
            $('#aiw-note').textContent = p.note;
            $('#aiw-note').hidden = !p.note;
        } catch (e) { $('#aiw-prompt').textContent = VBLang.t('cannot_load_the_prompt_it_is'); }
    }
    $('#aiw-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText($('#aiw-prompt').textContent); status(VBLang.t('prompt_copied_paste_it_into_the'), 'ok'); } catch (e) { status(VBLang.t('cannot_copy_select_the_text_and'), 'err'); }
    });
    $('#aiget-audio').addEventListener('change', async () => {
        const on = $('#aiget-audio').checked;
        $('#aiw-audio').hidden = !on;
        if (on) { try { $('#aiw-audio-prompt').textContent = (await promptFor('audio')).prompt; } catch (e) { /* the file has it too */ } }
    });
    $('#aiw-audio-copy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText($('#aiw-audio-prompt').textContent); status(VBLang.t('prompt_copied'), 'ok'); } catch (e) { status(VBLang.t('cannot_copy'), 'err'); }
    });
    $('#ai-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = ev.target;
        const lesson = f.kind.value === 'lezione';
        const picked = f.file.files[0];
        // A PDF, Word, slides or an image from the AI cannot be shown as a study document: it is saved as material of that
        // lesson or test (the site reads it like any file) and the .md / .txt / .json ones stay documents
        if (picked && !/\.(md|txt|json)$/i.test(picked.name) && !f.content.value.trim()) {
            const e = lesson ? null : aiEvents.find((x) => String(x.id) === f.event_id.value);
            if (!lesson && !e) { status(VBLang.t('choose_a_test_add_it_first'), 'err'); return; }
            try {
                // same queue as every upload: in pieces, resumable, shrunk if it is a photo
                await window.AppuntiUpload.enqueue({ class_id: current.id, label: lesson ? subjectName(Number(f.subject_id.value)) : e.subject,
                    fields: { subject_id: lesson ? f.subject_id.value : e.subject_id, period: '', kind: 'altro', lesson_date: lesson ? f.lesson_date.value : e.date,
                        title: f.title.value || VBLang.t('done_with_another_ai', { kind: f.kind.selectedOptions[0].textContent }), body: '' }, files: [picked] });
                f.title.value = ''; f.file.value = '';
                status(VBLang.t('queued_as_material_the_site_reads'), 'ok');
            } catch (er) { status(er.message, 'err'); }
            return;
        }
        const fd = new FormData();
        fd.set('action', 'upload_doc');
        fd.set('class_id', current.id);
        fd.set('kind', f.kind.value);
        fd.set('target', lesson ? 'lesson' : 'event');
        if (lesson) { fd.set('subject_id', f.subject_id.value); fd.set('lesson_date', f.lesson_date.value); } else fd.set('event_id', f.event_id.value);
        fd.set('title', f.title.value);
        fd.set('content', f.content.value);
        if (f.file.files[0]) fd.append('file', f.file.files[0], f.file.files[0].name);
        try {
            await post('../api/appunti.php', fd);
            f.title.value = ''; f.content.value = ''; f.file.value = '';
            status(VBLang.t('document_uploaded_you_will_find_it'), 'ok');
        } catch (e) {
            const msg = { bad_quiz: VBLang.t('the_quiz_must_be_the_json'), bad_schema: VBLang.t('the_diagram_must_be_the_json'), empty: VBLang.t('paste_the_text_or_choose_a'),
                bad_event: VBLang.t('choose_a_test_add_it_first'), bad_file: VBLang.t('for_a_study_document_use_a') };
            status((e.json && msg[e.json.code]) || e.message, 'err');
        }
    });

    /* ---------- prompts to copy ---------- */
    (() => {
        const P = window.AppuntiPrompts;
        const key = $('#pl-key');
        key.replaceChildren(...P.list.map((p) => el('option', { value: p.key, text: p.title })));
        const draw = () => {
            const p = P.list.find((x) => x.key === key.value);
            $('#pl-ai-l').hidden = !p.hasAi;
            $('#pl-essay-l').hidden = !p.hasEssay;
            $('#pl-text').textContent = p.text({ ai: $('#pl-ai').value, essay: $('#pl-essay').checked });
        };
        ['pl-key', 'pl-ai', 'pl-essay'].forEach((id) => $('#' + id).addEventListener('change', draw));
        $('#pl-copy').addEventListener('click', async () => {
            try { await navigator.clipboard.writeText($('#pl-text').textContent); status(VBLang.t('prompt_copied'), 'ok'); } catch (e) { status(VBLang.t('cannot_copy_use_download_txt'), 'err'); }
        });
        $('#pl-save').addEventListener('click', () => {
            const a = el('a', { href: URL.createObjectURL(new Blob([$('#pl-text').textContent], { type: 'text/plain;charset=utf-8' })), download: `prompt-${key.value}.txt` });
            document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        });
        draw();
    })();

    /* ---------- start ---------- */

    async function openClass(id) {
        const cls = (await getJson(`../api/classi.php?action=class&id=${id}`)).class;
        if (Number($('#class-select').value) !== id) return;      // another class was chosen while this one was on its way
        current = cls;
        C.store(C.CLASS_KEY, String(id));
        // the example class: the screens open, nothing can be sent
        $('#demo-banner').hidden = !current.demo;
        ['#send-btn', '#ai-form button', '#aiget-md', '#aiget-pdf', '#aiget-zip'].forEach((q) => document.querySelectorAll(q).forEach((b) => { b.disabled = !!current.demo; if (current.demo) b.title = VBLang.t('you_cannot_upload_in_the_example'); }));
        $('#w-more').hidden = !(current.perms || []).includes('material') || !!current.demo;
        moreDays = []; drawMoreDays();
        $('[data-method="timetable"]').hidden = !(current.perms || []).includes('timetable');
        $('#tt-link').href = `appunti.php?class=${id}&tab=class`;
        $('#w-date').value = todayStr();
        byHand = false;
        await suggest(Date.now() / 1000, false);
        if (current !== cls) return;
        await fillAiForm();
        updateLimits();
    }

    (async () => {
        try {
            // XMLHttpRequest (for the progress bar) is not wrapped by csrf.js: get the token here
            const r = await fetch('../api/check_session.php', { credentials: 'same-origin', cache: 'no-store' });
            csrf = (await r.json()).csrf_token || '';
            const mine = await getJson('../api/classi.php?action=mine');
            classes = mine.classes;
            if (mine.demo && (mine.guest || C.stored('vb_appunti_demo') === '1' || Number(new URLSearchParams(location.search).get('class')) === mine.demo.id)) classes = [...classes, mine.demo];   // the example class: look only
            if (!classes.length) { location.href = 'appunti.php'; return; }
            const params = new URLSearchParams(location.search);
            const want = Number(params.get('class') || C.stored(C.CLASS_KEY));
            const pick = classes.find((c) => c.id === want) || classes[0];
            const select = $('#class-select');
            select.replaceChildren(...classes.map((c) => el('option', { value: c.id, text: c.demo ? VBLang.t('example_class', { name: c.name }) : `${c.name} · ${c.school}`, selected: c.id === pick.id })));
            select.hidden = classes.length < 2;
            select.addEventListener('change', () => {
                const id = Number(select.value);
                openClass(id).catch((e) => { status(e.message, 'err'); if (current && Number(select.value) === id) select.value = String(current.id); });      // still on the class of before
            });
            await openClass(pick.id);
            choose(['camera', 'files', 'text', 'ai'].includes(params.get('m')) ? params.get('m') : 'files');
            // Coming from a test in the Study tab: that test is already selected
            // coming from "Appunti mancanti": that lesson is already chosen
            if (/^\d{4}-\d\d-\d\d$/.test(params.get('date') || '') && params.get('subject')) {
                $('#w-date').value = params.get('date');
                await fillLessons(params.get('date'), null);
                const opt = [...$('#w-lesson').options].find((o) => o.value.startsWith(params.get('subject') + '|'));
                if (opt) $('#w-lesson').value = opt.value;
                byHand = true;
                choose('files');
            }
            if (params.get('drop')) { const dropped = await C.takeHandOff(); if (dropped.length) { choose('files'); addFiles(dropped); } history.replaceState(null, '', 'appunti-carica.php'); }
            const ev = params.get('event');
            const evo = ev && aiEvents.find((x) => String(x.id) === ev);
            if (evo) { $('#ai-form').elements.subject_id.value = String(evo.subject_id); fillEventOptions(ev); }
        } catch (e) { status(e.message, 'err'); }
    })();
})();
