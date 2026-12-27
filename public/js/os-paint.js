// public/js/os-paint.js — Paint, a window of desktop.php: pencil, eraser, line, rectangle, ellipse, bucket, undo.
// A drawing is one PNG in js/os-bytes.js, written over the old one at every save; the tree of the files has only its name, size and date (`by: 'paint'`: it opens here, not in the Viewer).
// No soft edges anywhere: the PNG is much smaller and the bucket leaves no halo.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { at, ask, tell, save, same, did, canPaint, size, T, TRASH, item, askPlace, askFile } = window.vbFiles;
    const win = $('win-paint'), sheet = $('paint-sheet'), room = sheet.parentElement, TALL = matchMedia('(max-width: 768px) and (orientation: portrait)');   // the same words as in css/os.css
    const SIDE = 2000, STEPS = 100, MEMORY = 32 * 1024 * 1024;   // the longest side of a picture brought in; how many undos, and their bytes
    // `kept` is the sheet as it was after the last finished stroke: a stroke or a shape is drawn on `sheet` and goes there when the finger is up
    const kept = document.createElement('canvas'), [pen, old] = [sheet, kept].map((c) => c.getContext('2d', { willReadFrequently: true }));

    let file = null, name = null, was = 0;   // where the drawing is saved (null: nowhere yet), the path to propose, the date of the file when it was read
    let past = [], future = [], state = 0, saved = 0, last = 0;   // a step = what was under it, only its rectangle; every state has a number, and `saved` is the one in the file
    let tool = 'pencil', thick = 5, ink = '#000000';
    const dirty = () => state !== saved;
    const paint = () => {
        $('paint-name').textContent = file ? file.slice(1).join('/') : T('Not saved yet', 'Non ancora salvato');
        $('paint-state').textContent = '· ' + (dirty() ? T('changed', 'modificato') : file ? `${size(item(file))} · ` + T('only in this browser', 'solo in questo browser') : `${sheet.width} × ${sheet.height}`);
        $('paint-undo').disabled = !past.length; $('paint-redo').disabled = !future.length;
    };
    /** The whole sheet is always in sight: smaller when it must be, bigger only by whole numbers, so every point stays a square. */
    const fit = () => {
        const k = Math.max(0.05, Math.min((room.clientWidth - 16) / sheet.width, (room.clientHeight - 16) / sheet.height)), z = k < 1 ? k : Math.floor(k);
        sheet.style.width = sheet.width * z + 'px'; sheet.style.height = sheet.height * z + 'px';
        sheet.classList.toggle('big', z > 1);
    };
    const copy = (to, from, [x, y, w, h]) => { to.clearRect(x, y, w, h); to.drawImage(from, x, y, w, h, x, y, w, h); };
    const load = (path, img = null, as = path, t = 0) => {
        const k = img ? Math.min(1, SIDE / Math.max(img.width, img.height)) : 1, [w, h] = img ? [img.width, img.height].map((n) => Math.max(1, Math.round(n * k))) : TALL.matches ? [480, 720] : [720, 480];
        for (const c of [sheet, kept]) { c.width = w; c.height = h; }
        if (img) pen.drawImage(img, 0, 0, w, h); else { pen.fillStyle = '#fff'; pen.fillRect(0, 0, w, h); }
        copy(old, sheet, [0, 0, w, h]);
        file = path; name = as; was = t; past = []; future = []; state = saved = ++last;
        fit(); paint();
    };
    new ResizeObserver(() => { if (!room.clientWidth) return; if (sheet.width) fit(); else load(null); }).observe(room);   // the sheet is made when the window opens

    // ---------- drawing: everything is made of whole rectangles, and `box` holds them all ----------
    let box = null;
    const grow = (x, y, w, h) => { box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x + w), Math.max(box[3], y + h)] : [x, y, x + w, y + h]; };
    const rect = (x, y, w, h) => { pen.fillRect(x, y, w, h); grow(x, y, w, h); };
    /** The part of `box` that is on the sheet, [x, y, w, h], or null; the next stroke starts from nothing. */
    const touched = () => {
        if (!box) return null;
        const x = Math.max(0, box[0]), y = Math.max(0, box[1]), w = Math.min(sheet.width, box[2]) - x, h = Math.min(sheet.height, box[3]) - y;
        box = null;
        return w > 0 && h > 0 ? [x, y, w, h] : null;
    };
    /** A round tip that goes from one point to the other. What it covers has no hollows, so every row is one piece. */
    const line = ([x0, y0], [x1, y1]) => {
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1, half = thick >> 1, top = Math.min(y0, y1) - half, left = [], right = [];
        const disc = Array.from({ length: thick }, (_, i) => Math.round(thick / 2 - Math.sqrt((thick / 2) ** 2 - (i + 0.5 - thick / 2) ** 2)));   // how far from the side every row of the tip starts
        for (let i = 0; i <= steps; i++) {
            const x = Math.round(x0 + (x1 - x0) * i / steps) - half, y = Math.round(y0 + (y1 - y0) * i / steps) - half - top;
            disc.forEach((d, r) => { left[y + r] = Math.min(left[y + r] ?? Infinity, x + d); right[y + r] = Math.max(right[y + r] ?? -Infinity, x + thick - d); });
        }
        left.forEach((x, r) => rect(x, top + r, right[r] - x, 1));
    };
    const frame = ([x0, y0], [x1, y1]) => [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1];
    const rectangle = (a, b) => {
        const [x, y, w, h] = frame(a, b), n = Math.min(thick, w, h);
        rect(x, y, w, n); rect(x, y + h - n, w, n); rect(x, y, n, h); rect(x + w - n, y, n, h);
    };
    const oval = (a, b) => {
        const [x, y, w, h] = frame(a, b), side = (rx, ry, d) => rx - rx * Math.sqrt(1 - (d / ry) ** 2);
        for (let i = 0, before = w; i < h / 2; i++) {
            const d = h / 2 - i - 0.5, rx = w / 2 - thick, ry = h / 2 - thick, out = Math.round(side(w / 2, h / 2, d));
            const end = rx > 0 && ry > d ? Math.max(thick + Math.round(side(rx, ry, d)), before) : w;   // it reaches the row before: no hole for the bucket
            for (const row of [y + i, y + h - 1 - i]) if (end * 2 >= w) rect(x + out, row, w - 2 * out, 1); else { rect(x + out, row, end - out, 1); rect(x + w - end, row, end - out, 1); }
            before = out;
        }
    };
    const bucket = ([x, y]) => {
        const w = sheet.width, img = pen.getImageData(0, 0, w, sheet.height), px = new Uint32Array(img.data.buffer), start = y * w + x, from = px[start];
        const to = new Uint32Array(Uint8Array.of(...[1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)), 255).buffer)[0], todo = [start];
        if (from === to) return;
        while (todo.length) {
            const i = todo.pop(), row = i - i % w;
            if (px[i] !== from) continue;
            let a = i, b = i;
            while (a > row && px[a - 1] === from) a--;
            while (b < row + w - 1 && px[b + 1] === from) b++;
            px.fill(to, a, b + 1);
            grow(a - row, row / w, b - a + 1, 1);
            for (const next of [-w, w]) for (let j = a + next; j <= b + next; j++) if (px[j] === from && (j === a + next || px[j - 1] !== from)) todo.push(j);
        }
        pen.putImageData(img, 0, 0);
    };
    const done = () => {
        const r = touched();
        if (!r) return;
        past.push({ x: r[0], y: r[1], id: state, data: old.getImageData(...r) });
        while (past.length > STEPS || (past.length > 1 && past.reduce((n, s) => n + s.data.data.length, 0) > MEMORY)) past.shift();
        future = []; state = ++last;
        copy(old, sheet, r);
        paint();
    };

    let finger = null, from = null, now = null;   // the pointer that is drawing, where it started, where it is
    const point = (e) => { const r = sheet.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) * sheet.width / r.width), Math.floor((e.clientY - r.top) * sheet.height / r.height)]; };
    const draw = (e) => {
        const to = point(e);
        if (tool === 'pencil' || tool === 'eraser') { line(now, to); now = to; return; }
        const r = touched();
        if (r) copy(pen, kept, r);
        ({ line, box: rectangle, oval })[tool](from, to);
    };
    sheet.addEventListener('pointerdown', (e) => {
        if (e.button || finger !== null) return;   // one finger draws, the hand on the glass does not
        finger = e.pointerId;
        sheet.setPointerCapture(finger);
        sheet.focus({ preventScroll: true });   // or Ctrl+Z would go to the files of the desk
        from = now = point(e);
        pen.fillStyle = tool === 'eraser' ? '#fff' : ink;
        if (tool === 'bucket') bucket([Math.min(Math.max(from[0], 0), sheet.width - 1), Math.min(Math.max(from[1], 0), sheet.height - 1)]); else draw(e);
    });
    sheet.addEventListener('pointermove', (e) => {
        if (e.pointerId !== finger || tool === 'bucket') return;
        const all = (tool === 'pencil' || tool === 'eraser') && e.getCoalescedEvents?.();   // a fast hand makes more points than frames
        (all?.length ? all : [e]).forEach(draw);
    });
    sheet.addEventListener('lostpointercapture', (e) => { if (e.pointerId === finger) { finger = null; done(); } });

    const step = (back, ahead) => {
        if (finger !== null || !back.length) return;
        const s = back.pop(), r = [s.x, s.y, s.data.width, s.data.height];
        ahead.push({ ...s, id: state, data: pen.getImageData(...r) });
        pen.putImageData(s.data, s.x, s.y);
        copy(old, sheet, r);
        state = s.id;
        paint();
    };
    const undo = () => step(past, future), redo = () => step(future, past);

    // ---------- the file ----------
    /** Writes the drawing there. False: it was not possible, it was said, and the drawing is still here. */
    const store = async (path) => {
        const id = state, before = item(path);
        try {
            const blob = await new Promise((ok, no) => { kept.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png'); });
            const place = await window.vbBytes.put(before?.blob, blob), d = at(path.slice(0, -1));
            if (!d) throw new Error('no folder');
            was = Date.now();
            d[path.at(-1)] = { ...before, type: 'file', content: '', t: was, blob: place, size: blob.size, mime: 'image/png', by: 'paint' };
        } catch (e) {
            console.warn(e);
            await tell(T('The drawing could not be saved: maybe this browser has no room left. It is still here: delete something from the trash and try again.', 'Non sono riuscito a salvare il disegno: forse questo browser non ha più spazio. Il disegno è ancora qui: elimina qualcosa dal cestino e riprova.'));
            return false;
        }
        if (!before) did([[null, path]]);
        file = name = path; saved = id;
        if (!save()) { saved = -1; paint(); return false; }
        window.vbDid?.('paint');
        paint();
        return true;
    };
    const saveAs = async () => { const path = await askPlace(name, T('drawing.png', 'disegno.png'), (n) => (!n || /\.png$/i.test(n) ? n : n + '.png')); return path ? store(path) : false; };
    let busy = null;   // one save at a time: two together would write the bytes twice
    const one = (what) => () => (busy ??= what().finally(() => { busy = null; }));
    /** True: the drawing is safe. */
    const keep = one(async () => {
        const i = item(file);
        if (!canPaint(i)) return saveAs();
        if (!dirty()) return true;
        if (i.t !== was && !await ask(T('Somebody else changed this file in the meantime. Save over it?', 'Nel frattempo questo file è stato cambiato altrove. Ci salvi sopra?'), { what: file.at(-1), ok: T('Save', 'Salva') })) return false;
        return store(file);
    }), keepAs = one(saveAs);
    /** Before the drawing goes away. True: it may. */
    const leave = async () => {
        if (!dirty()) return true;
        const a = await ask(T('Save the changes?', 'Salvi le modifiche?'), { what: file?.at(-1) || '', ok: T('Save', 'Salva'), other: T('Do not save', 'Non salvare') });
        if (a === 'other') { saved = state; return true; }
        return a ? keep() : false;
    };
    /** Shows a picture of the files on the sheet; true when it did. */
    const bringUp = async (path) => {
        const i = item(path), blob = await window.vbBytes.get(i.blob).catch(() => null);
        if (!blob) { tell(T('The content of this file is not in this browser: it is in the one where you brought it in.', 'Il contenuto di questo file non è in questo browser: è in quello dove l’hai portato dentro.'), path.at(-1)); return false; }
        const img = await createImageBitmap(new Blob([blob], { type: i.mime })).catch(() => null);
        if (!img) { tell(T('This picture cannot be used.', 'Questa immagine non si può usare.'), path.at(-1)); return false; }
        if (!await leave()) return false;
        // only a PNG that fits is saved over itself: from a photo, or from a picture made smaller, a new file is born
        const png = i.mime === 'image/png', own = png && Math.max(img.width, img.height) <= SIDE;
        load(own ? path : null, img, own ? path : [...path.slice(0, -1), path.at(-1).replace(/\.\w+$/, '') + (png ? ' (2)' : '') + '.png'], i.t);
        img.close();
        return true;
    };
    window.vbPaint = async (path) => {
        if (!(file && same(path, file)) && !await bringUp(path)) return;
        window.openWindow('win-paint');
        sheet.focus({ preventScroll: true });
    };
    win.vbClose = () => {
        if (!dirty()) { file = name = null; past = []; future = []; sheet.width = kept.width = 0; return true; }   // nothing stays in memory
        leave().then((yes) => { if (yes) window.closeWindow('win-paint'); else window.openWindow('win-paint'); });   // on a phone "back" has already covered it: it returns
        return false;
    };
    addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
    addEventListener('vb-moved', ({ detail: { from: a, to } }) => { if (file && same(file.slice(0, a.length), a) && to[1] !== TRASH[1]) { file = name = [...to, ...file.slice(a.length)]; paint(); } });
    addEventListener('vb-files', () => {   // changed or deleted somewhere else: what is drawn here and not saved stays
        if (!file || busy) return;
        const i = item(file);
        if (canPaint(i)) { if (!dirty() && i.t !== was) bringUp(file); } else if (dirty()) { file = null; paint(); } else load(null);
    });

    // ---------- buttons and keys ----------
    const choose = async () => { const p = await askFile(T('Which picture?', 'Quale immagine?'), canPaint, file); if (p) window.vbPaint(p); };
    $('paint-new').addEventListener('click', async () => { if (await leave()) load(null); });
    $('paint-open').addEventListener('click', choose);
    $('paint-save').addEventListener('click', keep);
    $('paint-as').addEventListener('click', keepAs);
    for (const [id, what] of [['paint-undo', undo], ['paint-redo', redo]]) $(id).addEventListener('click', (e) => { what(); if (e.currentTarget.disabled) sheet.focus({ preventScroll: true }); });
    const press = (kind, b) => { for (const x of win.querySelectorAll(`[data-${kind}]`)) x.setAttribute('aria-pressed', String(x === b)); };
    const colour = (value, b) => { ink = value; press('ink', b); $('paint-ink').classList.toggle('on', !b); if (tool === 'eraser') win.querySelector('[data-tool="pencil"]').click(); };   // who takes a colour wants to draw
    win.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tool], [data-size], [data-ink]');
        if (b?.dataset.tool) { tool = b.dataset.tool; press('tool', b); } else if (b?.dataset.size) { thick = +b.dataset.size; press('size', b); } else if (b) colour(b.dataset.ink, b);
    });
    for (const type of ['click', 'input']) $('paint-ink').addEventListener(type, (e) => colour(e.target.value, null));   // the click: the colour already chosen, again
    win.tabIndex = -1;   // a click on its title or its edges leaves the keys here
    win.addEventListener('keydown', (e) => {
        const key = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase(), what = { z: e.shiftKey ? redo : undo, y: redo, s: e.shiftKey ? keepAs : keep, o: choose }[key];
        if (!what) return;
        e.preventDefault();
        what();
    });
})();
