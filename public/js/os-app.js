// public/js/os-app.js — the small apps of desktop.php that use its files (js/os-file.js): the Notepad, the Viewer of pictures, videos and PDFs,
// the picture of the visitor as wallpaper (the drawn ones: js/os.js and css/os-sfondi.css) and the widgets on the desk (clock and note).
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { at, ask, tell, save, wrong, has, same, did, look, download, T, el, TRASH } = window.vbFiles;
    const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: until the page closes */ } };
    const json = (k) => { try { return JSON.parse(read(k)) || {}; } catch { return {}; } };
    const item = (path) => { const d = path && at(path.slice(0, -1)), n = path?.at(-1); return d && has(d, n) ? d[n] : null; };
    const isText = (i) => i?.type === 'file' && !i.blob && !i.link;
    /** Every folder but the trash, or every text in them: fn(path, item). */
    const walk = (path, fn) => { for (const [n, i] of Object.entries(at(path))) { const p = [...path, n]; if (same(p, TRASH)) continue; fn(p, i); if (i.type === 'dir') walk(p, fn); } };

    /** Asks a name and a folder for something new, starting from `path` or from `name` on the desk; `end` finishes the name. The new path, or null. */
    const askPlace = async (path, name, end = (n) => n) => {
        const dirs = ['~'];
        walk(['~'], (p, i) => { if (i.type === 'dir') dirs.push(p.join('/')); });
        const a = await ask(T('Save with this name, in this folder', 'Salva con questo nome, in questa cartella'), {
            value: path?.at(-1) || name, list: dirs.map((p) => [p, p === '~' ? 'Home' : p.slice(2)]), chosen: path ? path.slice(0, -1).join('/') : dirs.includes('~/Desktop') ? '~/Desktop' : '~',
            ok: T('Save', 'Salva'), check: (n, dir) => wrong(dir.split('/'), end(n)),
        });
        return a && at(a[1].split('/')) ? [...a[1].split('/'), end(a[0])] : null;
    };
    /** Asks one of the files that `fits` accepts. Its path, or null. */
    const askFile = async (text, fits, path) => {
        const all = [];
        walk(['~'], (p, i) => { if (fits(i, p)) all.push(p.join('/')); });
        if (!all.length) { tell(T('There is nothing to open yet.', 'Non c’è ancora niente da aprire.')); return null; }
        return (await ask(text, { list: all.map((x) => [x, x.slice(2)]), chosen: path?.join('/') || '', ok: T('Open', 'Apri') }))?.split('/') || null;
    };
    Object.assign(window.vbFiles, { item, askPlace, askFile });   // js/os-paint.js, js/os-musica.js, js/os-ritmo.js

    // ---------- the Notepad: one text at a time ----------
    const area = $('pad-text'), PAD = 'vb_os_pad';
    let file = null, was = '', base = '';   // where the text is kept (null: nowhere yet), what was in the file, and the same as the field gives it back
    const dirty = () => area.value !== base;
    const paint = () => {
        $('pad-name').textContent = file ? file.slice(1).join('/') : T('Not saved yet', 'Non ancora salvato');
        $('pad-state').textContent = dirty() ? '· ' + T('changed', 'modificato') : '';
    };
    const load = (path, text = '') => { file = path; was = text; area.value = text; base = area.value; paint(); };
    const bringUp = (path) => { const i = item(path); if (isText(i)) load(path, i.content || ''); };
    const store = () => {
        const d = at(file.slice(0, -1)), name = file.at(-1), old = item(file);
        d[name] = { ...old, type: 'file', content: area.value, t: Date.now() };
        if (!old) did([[null, file]]);
        was = area.value; base = area.value;
        save();
        if (name.endsWith('.conf')) parseAndApplyRiceConf(was);
        paint();
    };
    const saveAs = async () => {
        const path = await askPlace(file, T('note.txt', 'nota.txt'));
        if (!path) return false;
        file = path;
        store();
        return true;
    };
    /** True: the text is safe. */
    const keep = async () => {
        const i = item(file);
        if (!isText(i)) return saveAs();
        if ((i.content || '') !== was && !await ask(T('Somebody else changed this file in the meantime. Save over it?', 'Nel frattempo questo file è stato cambiato altrove. Ci salvi sopra?'), { what: file.at(-1), ok: T('Save', 'Salva') })) return false;
        store();
        return true;
    };
    /** Before the text goes away. True: it may. */
    const leave = async () => {
        if (!dirty()) return true;
        const a = await ask(T('Save the changes?', 'Salvi le modifiche?'), { what: file?.at(-1) || '', ok: T('Save', 'Salva'), other: T('Do not save', 'Non salvare') });
        if (a === 'other') { load(file, was); return true; }
        return a ? keep() : false;
    };
    window.vbPad = async (path) => {
        if (!(file && same(path, file)) && !await leave()) return;
        if (!dirty()) bringUp(path);
        window.openWindow('win-pad');
        area.focus({ preventScroll: true }); area.setSelectionRange(0, 0);
    };
    $('win-pad').vbClose = () => {
        if (!dirty()) { load(null); return true; }
        leave().then((yes) => { if (yes) window.closeWindow('win-pad'); else window.openWindow('win-pad'); });   // on a phone "back" has already covered it: it returns
        return false;
    };
    $('pad-new').addEventListener('click', async () => { if (await leave()) { load(null); area.focus(); } });
    const choose = async () => {
        const p = await askFile(T('Which text?', 'Quale testo?'), isText, file);
        if (p) window.vbPad(p);
    };
    $('pad-open').addEventListener('click', choose);
    $('pad-save').addEventListener('click', keep);
    $('pad-as').addEventListener('click', saveAs);
    area.addEventListener('input', paint);
    $('win-pad').addEventListener('keydown', (e) => {
        const key = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase();
        if (key !== 's' && key !== 'o') return;
        e.preventDefault();
        if (key === 'o') choose(); else if (e.shiftKey) saveAs(); else keep();
    });
    addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
    addEventListener('vb-moved', ({ detail: { from, to } }) => { if (file && same(file.slice(0, from.length), from) && to[1] !== TRASH[1]) { file = [...to, ...file.slice(from.length)]; paint(); } });
    addEventListener('vb-files', () => {   // changed or deleted somewhere else: what is written here and not saved stays
        if (!file) return;
        const i = item(file);
        if (isText(i)) { if (!dirty() && (i.content || '') !== was) bringUp(file); } else if (dirty()) { file = null; was = base = ''; paint(); } else load(null);
    });
    const pad = { wrap: true, size: 16, ...json(PAD) };
    const dress = () => { area.wrap = pad.wrap ? 'soft' : 'off'; area.style.fontSize = pad.size + 'px'; $('pad-wrap').setAttribute('aria-pressed', String(pad.wrap)); $('pad-less').disabled = pad.size <= 12; $('pad-more').disabled = pad.size >= 32; write(PAD, JSON.stringify(pad)); };
    $('pad-wrap').addEventListener('click', () => { pad.wrap = !pad.wrap; dress(); });
    $('pad-less').addEventListener('click', () => { pad.size -= 2; dress(); });
    $('pad-more').addEventListener('click', () => { pad.size += 2; dress(); });
    dress(); load(null);

    // ---------- the Viewer ----------
    const box = $('view-box'), PDF = 'js/vendor/pdf', V = '.min.js?v=v3.11.174';
    let shown = null, url = '';
    const clear = () => { box.replaceChildren(); if (url) URL.revokeObjectURL(url); url = ''; shown = null; };
    const no = (text) => box.replaceChildren(el('p', '', text));
    const pdfLib = () => window.pdfjsLib || new Promise((ok, bad) => {
        const s = el('script');
        s.src = PDF + V; s.onerror = bad;
        s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF + '.worker' + V; ok(window.pdfjsLib); };
        document.head.append(s);
    });
    /** Drawn by pdf.js, like the books: the file is never a document of this site. Every page when it comes near. */
    const showPdf = async (blob, mine) => {
        const doc = await (await pdfLib()).getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise, first = (await doc.getPage(1)).getViewport({ scale: 1 });
        if (shown !== mine) return;
        const near = new IntersectionObserver((all) => all.forEach(async ({ isIntersecting, target: c }) => {
            if (!isIntersecting) return;
            near.unobserve(c);
            const page = await doc.getPage(+c.dataset.n), view = page.getViewport({ scale: Math.min(3, box.clientWidth * Math.min(devicePixelRatio, 2) / first.width) });
            c.width = view.width; c.height = view.height;
            await page.render({ canvasContext: c.getContext('2d'), viewport: view }).promise;
        }), { root: box, rootMargin: '600px' });
        box.replaceChildren(...Array.from({ length: doc.numPages }, (x, i) => {
            const c = el('canvas');
            c.dataset.n = i + 1; c.style.aspectRatio = `${first.width} / ${first.height}`;
            c.setAttribute('role', 'img'); c.setAttribute('aria-label', T(`Page ${i + 1} of ${doc.numPages}`, `Pagina ${i + 1} di ${doc.numPages}`));
            near.observe(c);
            return c;
        }));
    };
    const dataUrl = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    window.vbView = async (path) => {
        const i = item(path), kind = look(i.mime), mine = shown = {}, name = path.at(-1);
        window.openWindow('win-view');
        clear(); shown = mine;
        $('view-name').textContent = name;
        $('view-save').onclick = () => download(path.slice(0, -1), [name]);
        const blob = await window.vbBytes.get(i.blob).catch(() => null);
        if (shown !== mine) return;
        if (!blob) { no(T('The content of this file is not in this browser: it is in the one where you brought it in.', 'Il contenuto di questo file non è in questo browser: è in quello dove l’hai portato dentro.')); return; }
        const cannot = () => { if (shown === mine) no(T('This kind of file cannot be shown here. You can download it.', 'Questo tipo di file qui non si può mostrare. Puoi scaricarlo.')); };
        if (!kind) { cannot(); return; }
        if (kind === 'pdf') { no(T('Opening…', 'Apro…')); showPdf(blob, mine).catch(cannot); return; }
        const typed = new Blob([blob], { type: i.mime }), e = el(kind === 'image' ? 'img' : kind);
        // an SVG can hold scripts: as an <img> they do not run, and a data: address cannot be opened as a page of this site either
        e.src = i.mime === 'image/svg+xml' ? await dataUrl(typed) : url = URL.createObjectURL(typed);
        e.onerror = cannot;
        if (kind === 'image') e.alt = name; else { e.controls = true; e.setAttribute('aria-label', name); }
        if (shown === mine) box.replaceChildren(e);
    };
    $('win-view').vbClose = clear;
    document.addEventListener('DOMContentLoaded', () => window.closeWindow('win-view'));   // it was open when the page was left: there is nothing in it now

    // ---------- a picture of the visitor as wallpaper ----------
    const root = document.documentElement, pick = $('wall-pick');
    let paper = '';
    const hang = (blob) => {
        if (paper) URL.revokeObjectURL(paper);
        paper = blob ? URL.createObjectURL(blob) : '';
        if (paper) root.style.setProperty('--wall-mine', `url("${paper}")`); else root.style.removeProperty('--wall-mine');
        $('wall-forget').hidden = !paper;
    };
    window.vbBytes.get('wallpaper').then(hang).catch(() => hang(null));
    $('wall-choose').addEventListener('click', () => { pick.value = ''; pick.click(); });
    pick.addEventListener('change', async () => {
        const f = pick.files[0], img = new Image(), from = f && URL.createObjectURL(f);
        if (!f) return;
        try {
            img.src = from;
            await img.decode();
            const k = Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight)), c = el('canvas');
            c.width = Math.max(1, img.naturalWidth * k); c.height = Math.max(1, img.naturalHeight * k);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            const small = await new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.86); });
            await window.vbBytes.set('wallpaper', small);
            hang(small);
            window.vbWall('mine');
        } catch (e) { console.warn(e); tell(T('This picture cannot be used.', 'Questa immagine non si può usare.')); } finally { URL.revokeObjectURL(from); }
    });
    $('wall-forget').addEventListener('click', async () => { await window.vbBytes.del('wallpaper'); hang(null); window.vbWall('mine', true); $('wall-choose').focus(); });
    addEventListener('vb-wall', () => { if (!paper) pick.click(); });   // "my picture" was chosen and there is none yet

    // ---------- widgets ----------
    const PLACES = 'vb_os_widgets', view = document.querySelector('.desktop-viewport'), spots = json(PLACES), NOTE = ['~', 'Notes', 'note.txt'];   // the same name in every language, or a change of language would hide it
    const widgets = { clock: $('wid-clock'), note: $('wid-note') };
    const lay = (name) => {
        const w = widgets[name], s = spots[name] || {}, x = s.x ?? Infinity, y = s.y ?? (name === 'note' ? 250 : 20);
        if (w.hidden) return;
        w.style.left = Math.max(0, Math.min(x, view.clientWidth - w.offsetWidth - (s.x === undefined ? 24 : 0))) + 'px';
        w.style.top = Math.max(0, Math.min(y, view.clientHeight - w.offsetHeight)) + 'px';
    };
    const show = (name, on) => {
        spots[name] = { ...spots[name], on };
        write(PLACES, JSON.stringify(spots));
        widgets[name].hidden = !on;
        $('wid-' + name + '-on').checked = on;
        tick();
        lay(name);
    };
    const move = (name, x, y) => { spots[name] = { on: true, x: Math.max(0, x), y: Math.max(0, y) }; lay(name); };
    const tick = () => {
        if (widgets.clock.hidden) return;
        const d = new Date(), lang = window.VBLang?.ui || 'en';
        $('hand-h').setAttribute('transform', `rotate(${d.getHours() * 30 + d.getMinutes() / 2} 50 50)`);
        $('hand-m').setAttribute('transform', `rotate(${d.getMinutes() * 6} 50 50)`);
        $('wid-time').textContent = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
        $('wid-day').textContent = d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
    };
    setInterval(tick, 5000);
    for (const [name, w] of Object.entries(widgets)) {
        const grip = w.querySelector('.wid-grip');
        $('wid-' + name + '-on').addEventListener('change', (e) => show(name, e.target.checked));
        w.querySelector('.wid-close').addEventListener('click', () => show(name, false));
        grip.addEventListener('pointerdown', (e) => {
            if (e.button) return;
            const x = w.offsetLeft - e.clientX, y = w.offsetTop - e.clientY, go = (m) => move(name, x + m.clientX, y + m.clientY);
            grip.setPointerCapture(e.pointerId);
            grip.addEventListener('pointermove', go);
            grip.addEventListener('lostpointercapture', () => { grip.removeEventListener('pointermove', go); move(name, w.offsetLeft, w.offsetTop); write(PLACES, JSON.stringify(spots)); }, { once: true });
        });
        grip.addEventListener('keydown', (e) => {
            const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
            if (!step) return;
            e.preventDefault();
            move(name, w.offsetLeft + step[0], w.offsetTop + step[1]); move(name, w.offsetLeft, w.offsetTop);
            write(PLACES, JSON.stringify(spots));
        });
        show(name, !!spots[name]?.on);
    }
    new ResizeObserver(() => { lay('clock'); lay('note'); }).observe(view);
    // the note is a file like the others: ~/Notes/note.txt, made when something is written
    const note = $('wid-text');
    let later = 0;
    const readNote = () => { const i = item(NOTE); if (!later) note.value = isText(i) ? i.content || '' : ''; };
    const writeNote = () => {
        if (!later) return;
        clearTimeout(later); later = 0;
        const home = at(['~']), i = item(NOTE);
        if (home.Notes?.type !== 'dir') { if (home.Notes) return; home.Notes = { type: 'dir', children: {}, t: Date.now() }; }
        if (i && !isText(i)) return;
        home.Notes.children[NOTE[2]] = { type: 'file', content: note.value, t: Date.now() };
        save();
    };
    note.addEventListener('input', () => { clearTimeout(later); later = setTimeout(writeNote, 600); });
    note.addEventListener('blur', writeNote);
    addEventListener('pagehide', writeNote);
    addEventListener('vb-files', readNote);
    readNote();
})();
