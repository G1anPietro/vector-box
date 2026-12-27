// public/js/os-file.js — the files of desktop.php: the File window (a small Explorer), the icons on the desk and the right-click menu.
// One file system with the terminal (`fileSystem` and saveFileSystem() in js/commands.js, kept in this browser): what is in ~/Desktop is on the desk,
// what is deleted here goes to ~/.Trash and remembers where it was (`was`). A path is a list of names: ['~', 'Desktop']. An item has `t`, when it was made or changed
// (ms; the old ones have none). Never keep a piece of the tree: another tab, or the account, may put a new tree in its place. Always start from at(path).
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), it = window.VBLang?.lang === 'it', T = (en, ita) => (it ? ita : en);
    const PHONE = matchMedia('(max-width: 768px)'), CRT = matchMedia('(min-width: 769px) and (min-height: 500px)');   // CRT: the same numbers as html.crt43 in css/os.css
    const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: until the page closes */ } };
    const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
    const button = (cls, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; return b; };
    const icon = (app) => document.querySelector(`.os-icons [data-open="${app}"] .di`).cloneNode(true);
    const drawing = (name) => $('files-kinds').content.querySelector(`[data-i="${name}"] .di`).cloneNode(true);
    const person = (text, cls = '') => { const s = el('span', cls, text); s.translate = false; s.title = text; return s; };   // a name written by the visitor

    // ---------- the file system ----------
    const HOME = ['~'], DESK = ['~', 'Desktop'], TRASH = ['~', '.Trash'];
    const has = (d, name) => Object.hasOwn(d, name);
    const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
    /** What is inside a folder, or null when it is not there any more. */
    const at = (path) => path.reduce((d, n) => (d && has(d, n) && d[n].type === 'dir' ? d[n].children : null), fileSystem);
    const inTrash = (path) => path[1] === TRASH[1];
    const fixed = (path, name) => same(path, HOME) && (name === DESK[1] || name === TRASH[1]);
    /** The names in a folder, folders first. how: { by: 'name' | 'kind' | 'date' | 'size', down }. */
    const names = (path, how = { by: 'name' }) => {
        const d = at(path), value = { kind: (n) => kind(n, d[n]), date: (n) => d[n].t || 0, size: (n) => bytes(d[n]) }[how.by];
        const by = (a, b) => { const [x, y] = value ? [value(a), value(b)] : []; return (typeof x === 'string' ? x.localeCompare(y) : x - y || 0) || a.localeCompare(b, undefined, { numeric: true }); };
        return Object.keys(d).filter((n) => !(same(path, HOME) && n === TRASH[1])).sort((a, b) => (d[b].type === 'dir') - (d[a].type === 'dir') || (how.down ? by(b, a) : by(a, b)));
    };
    /** A name nobody has in that folder: "a.txt" becomes "a (2).txt". */
    const free = (d, name) => {
        const dot = name.lastIndexOf('.'), cut = dot > 0 ? dot : name.length;
        let out = name;
        for (let i = 2; has(d, out); i++) out = `${name.slice(0, cut)} (${i})${name.slice(cut)}`;
        return out;
    };
    const folder = (path) => {   // the desk and the trash are made when they are needed
        const home = at(HOME), name = path[1];
        if (home[name]?.type !== 'dir') home[name] = { type: 'dir', children: home[name] ? { [name]: home[name] } : {} };
        return home[name].children;
    };
    /** False: no room, and it was said. */
    const save = () => { const ok = saveFileSystem(); if (!ok) tell(T('This browser has no room left: what you did is lost when you close the page.', 'Questo browser non ha più spazio: quello che hai fatto si perde quando chiudi la pagina.')); return ok; };
    /** Moves one thing to another path; when the name is taken there it gets a number. Returns the new path, or null when it cannot be. */
    const shift = (from, to) => {
        const a = at(from.slice(0, -1)), up = to.slice(0, -1), b = same(up, DESK) || same(up, TRASH) ? folder(up) : at(up), name = from.at(-1);
        if (!a || !b || !has(a, name) || same(up.slice(0, from.length), from)) return null;
        const item = a[name];
        delete a[name];
        delete item.was;
        if (same(up, TRASH)) item.was = from;
        const now = [...up, free(b, to.at(-1))];
        b[now.at(-1)] = item;
        window.dispatchEvent(new CustomEvent('vb-moved', { detail: { from, to: now } }));   // the Notepad follows its file
        return now;
    };

    // ---------- undo: what was done here since the page opened, as moves [from, to]; no "from" = made there, and to undo it is to put it in the trash ----------
    let done = [], undone = [];
    const did = (moves) => { if (moves.length) { done.push(moves); done = done.slice(-50); undone = []; } };
    const undo = () => {
        const moves = done.pop();
        if (!moves) return;
        const now = moves.reverse().map(([from, to]) => [shift(to, from || [...TRASH, to.at(-1)]), to]).filter(([from]) => from).reverse();
        if (now.length) { undone.push(now); window.vbDid?.('undo'); }   // js/os-obiettivi.js
        after(now.map(([from]) => from), moves.length);
    };
    const redo = () => {
        const moves = undone.pop();
        if (!moves) return;
        const now = moves.map(([from, to]) => [from, shift(from, to)]).filter(([, to]) => to);
        if (now.length) done.push(now);
        after(now.map(([, to]) => to), moves.length);
    };
    const after = (all, wanted) => {
        if (all.length) { choose(all[0].slice(0, -1), all.map((p) => p.at(-1))); save(); }
        if (all.length < wanted) tell(T('Some of it cannot be undone: it was deleted or moved in the meantime.', 'Una parte non si può annullare: nel frattempo è stata eliminata o spostata.'));
    };

    /** Moves or copies things into a folder, never over something that is already there. Returns their names in the new place. */
    const put = (from, list, to, copy = false) => {
        const a = at(from), b = same(to, DESK) || same(to, TRASH) ? folder(to) : at(to), out = [], moves = [];
        if (!a || !b || (!copy && same(from, to))) return out;
        for (const name of list) {
            if (!has(a, name) || (!copy && fixed(from, name))) continue;
            const own = [...from, name];
            if (!copy && same(to.slice(0, own.length), own)) { tell(T('A folder cannot go inside itself.', 'Una cartella non può andare dentro se stessa.')); continue; }
            let now;
            if (copy) {
                now = [...to, free(b, name)];
                b[now.at(-1)] = structuredClone(a[name]);
                delete b[now.at(-1)].was;
            } else now = shift(own, [...to, name]);
            moves.push([copy ? null : own, now]);
            out.push(now.at(-1));
        }
        did(moves);
        if (out.length) save();
        return out;
    };

    // ---------- questions ----------
    const box = $('os-ask'), field = $('ask-field'), options = $('ask-list');
    let judge = null;
    $('ask-no').addEventListener('click', () => box.close());
    $('ask-other').addEventListener('click', () => box.close('other'));
    field.addEventListener('input', () => { $('ask-bad').textContent = ''; });
    box.querySelector('form').addEventListener('submit', (e) => {
        const bad = judge?.(field.value.trim(), options.value);
        if (bad) { e.preventDefault(); $('ask-bad').textContent = bad; field.focus(); }
    });
    /** Asks something in a small window. The answer: true; with `value` a text; with `list` ([value, name], …) the one chosen; with both [text, chosen]; null = cancelled; 'other' = the third button. */
    const ask = (text, { what = '', value = null, list: some = null, chosen = '', ok = 'OK', other = '', check = null, only = false } = {}) => new Promise((done) => {
        $('ask-text').textContent = text; $('ask-what').textContent = what; $('ask-bad').textContent = '';
        $('ask-yes').textContent = ok; $('ask-no').hidden = only; field.hidden = value === null; field.value = value ?? '';
        $('ask-other').hidden = !other; $('ask-other').textContent = other; options.hidden = !some; options.required = !!some;
        options.replaceChildren(...(some || []).map(([v, n]) => { const o = el('option', '', n); o.value = v; o.translate = false; return o; }));
        options.value = chosen;
        judge = check;
        box.returnValue = '';
        box.onclose = () => done(box.returnValue === 'other' ? 'other' : box.returnValue !== 'yes' ? null : value === null ? (some ? options.value : true) : some ? [field.value.trim(), options.value] : field.value.trim());
        box.showModal();
        if (value !== null) { field.focus(); const dot = value.lastIndexOf('.'); field.setSelectionRange(0, dot > 0 ? dot : value.length); }
    });
    const tell = (text, what = '') => ask(text, { only: true, what });
    const wrong = (path, name, old) => (!name ? T('Write a name.', 'Scrivi un nome.')
        : /[/\\"]|^(\.\.?|~|__proto__)$/.test(name) ? T('This name cannot be used: no / \\ " in it.', 'Questo nome non si può usare: niente / \\ " dentro.')
            : name !== old && (has(at(path) || {}, name) || fixed(path, name)) ? T('There is already something with this name.', 'C’è già qualcosa con questo nome.') : '');

    // ---------- what can be done ----------
    let clip = null;   // { path, names, cut }
    /** The address of the site a link leads to: only one of the list of the terminal, whatever is written in the file. */
    const place = (item) => termPlaces().find((p) => p.href && '/' + p.href === item.content);
    const addLink = (path, p) => {
        const d = at(path), name = free(d, p.name.replace(/[/\\"]/g, ' ').slice(0, 70) + '.url');
        d[name] = { type: 'file', link: true, content: '/' + p.href, t: Date.now() };
        did([[null, [...path, name]]]);
        choose(path, [name]);
        save();
        window.vbDid?.('link');
    };
    const newLink = async (path) => {
        const all = termPlaces().filter((p) => p.href).sort((a, b) => a.name.localeCompare(b.name));
        const n = await ask(T('Which page?', 'Quale pagina?'), { list: all.map((p, i) => [String(i), p.name]), ok: T('Add', 'Aggiungi') });
        if (n && at(path)) addLink(path, all[n]);
    };
    const open = (path, name) => {
        const item = at(path)?.[name];
        if (!item) return;
        if (item.link) { const p = place(item); if (p) p.run(); else tell(T('This link leads to a page that is not there.', 'Questo collegamento porta a una pagina che non c’è.')); return; }
        if (item.type !== 'dir') { (!item.blob ? (isBeat(name) ? window.vbBeat : window.vbPad) : item.by === 'paint' ? window.vbPaint : isSound(item) ? window.vbMusic : window.vbView)([...path, name]); return; }
        window.openWindow('win-files');
        go([...path, name]);
        list.focus();
    };
    const create = async (path, type) => {
        const dir = type === 'dir';
        const name = await ask(dir ? T('Name of the folder', 'Nome della cartella') : T('Name of the file', 'Nome del file'),
            { value: free(at(path), dir ? T('New folder', 'Nuova cartella') : T('note.txt', 'nota.txt')), ok: T('Create', 'Crea'), check: (n) => wrong(path, n) });
        if (!name || !at(path)) return;
        at(path)[name] = dir ? { type, children: {}, t: Date.now() } : { type, content: '', t: Date.now() };
        did([[null, [...path, name]]]);
        choose(path, [name]);
        save();
        if (!dir) window.vbPad([...path, name]);
    };
    const rename = async (path, old) => {
        if (fixed(path, old)) return;
        const name = await ask(T('New name', 'Nuovo nome'), { value: old, ok: T('Rename', 'Rinomina'), check: (n) => wrong(path, n, old) }), d = at(path);
        if (!name || name === old || !d || !has(d, old)) return;
        if (same(path, DESK) && spots['f:' + old]) { spots['f:' + name] = spots['f:' + old]; keep(); }
        did([[[...path, old], shift([...path, old], [...path, name])]]);
        choose(path, [name]);
        save();
    };
    const remove = async (path, some) => {
        some = some.filter((n) => !fixed(path, n));
        if (!some.length) return;
        if (!inTrash(path)) { put(path, some, TRASH); return; }
        if (!await ask(T('Delete for good?', 'Eliminare per sempre?'), { what: some.join(', '), ok: T('Delete', 'Elimina') })) return;
        const d = at(path) || {}, gone = some.filter((n) => has(d, n)).map((n) => d[n]);
        for (const n of some) delete d[n];
        save();
        window.vbBytes.free(gone);
    };
    const restore = (some) => {
        const moves = [];
        for (const n of some) {
            const was = at(TRASH)?.[n]?.was, now = shift([...TRASH, n], was && at(was.slice(0, -1)) ? was : [...HOME, was?.at(-1) ?? n]);
            if (now) moves.push([[...TRASH, n], now]);
        }
        did(moves);
        save();
    };
    // ---------- files of the computer: a short text becomes a file like the others, the bytes of the rest go in js/os-bytes.js ----------
    const MB = 1024 * 1024, EACH = 20 * MB, ALL = 200 * MB, TEXT = 200 * 1024;
    const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', pdf: 'application/pdf' };
    /** The type of a file of the computer: some systems do not say it. */
    const typeOf = (f) => f.type || TYPES[f.name.split('.').pop().toLowerCase()] || '';
    /** How it can be shown: 'image', 'audio', 'video', 'pdf', or '' for everything else (a web page too: never opened as one of ours). */
    const look = (mime = '') => (/^image\/(png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)$/.test(mime) ? 'image' : /^(audio|video)\/[\w.+-]+$/.test(mime) ? mime.slice(0, 5) : mime === 'application/pdf' ? 'pdf' : '');
    /** A picture Paint can change (js/os-paint.js): not an SVG, which has no pixels. */
    const canPaint = (item) => !!item?.blob && look(item.mime) === 'image' && item.mime !== 'image/svg+xml';
    /** A rhythm (js/os-ritmo.js) is a text: only its name says what it is. */
    const isBeat = (name) => /\.beat$/i.test(name);
    const isSound = (item) => !!item?.blob && look(item.mime) === 'audio';
    const room = (size) => window.vbBytes.total() + size <= ALL;
    const plain = (buffer) => { try { const s = new TextDecoder('utf-8', { fatal: true }).decode(buffer); return s.includes('\0') ? null : s; } catch { return null; } };
    const bring = async (to, all) => {
        const moves = [], no = [];
        for (const f of all) {
            const name = f.name.replace(/[/\\"\x00-\x1f]/g, '_').replace(/^(\.\.?|~|__proto__)$/, '_').slice(-80) || '_', mime = typeOf(f);
            if (f.size > EACH) { no.push(T(`${name}: more than 20 MB`, `${name}: più di 20 MB`)); continue; }
            if (!room(f.size)) { no.push(T(`${name}: all together the files would be more than 200 MB`, `${name}: tutti insieme i file supererebbero i 200 MB`)); continue; }
            try {
                const buffer = await f.arrayBuffer(), text = f.size <= TEXT && !look(mime) ? plain(buffer) : null, item = { type: 'file', content: text ?? '', t: f.lastModified || Date.now() };
                if (text === null) Object.assign(item, { blob: await window.vbBytes.add(new Blob([buffer])), size: f.size, mime });
                const d = same(to, DESK) ? folder(DESK) : at(to), fresh = d && free(d, name);
                if (!d) break;
                d[fresh] = item;
                moves.push([null, [...to, fresh]]);
            } catch (e) { console.warn(e); no.push(T(`${name}: this browser could not keep it (a folder, or no room left)`, `${name}: questo browser non è riuscito a tenerlo (è una cartella, o non c’è più spazio)`)); }
        }
        const now = moves.map(([, p]) => p.at(-1));
        did(moves);
        choose(to, now);
        if (now.length) save();
        if (no.length) await tell(T('Not brought in:', 'Non portati dentro:'), no.join('\n'));
        if (now.length && !read('vb_os_told')) {
            write('vb_os_told', '1');
            tell(T('Pictures, sounds, videos and PDFs you bring in stay in this browser: nobody else sees them, and they go away if you clear its data. At most 20 MB each, 200 MB in all.', 'Immagini, suoni, video e PDF che porti dentro restano in questo browser: nessun altro li vede, e spariscono se ne cancelli i dati. Al massimo 20 MB l’uno, 200 MB in tutto.'));
        }
        return now;
    };
    const pickFile = $('files-pick');
    let bringTo = HOME;
    const bringHere = (to) => { bringTo = to; pickFile.value = ''; pickFile.click(); };
    pickFile.addEventListener('change', () => bring(bringTo, [...pickFile.files]));
    /** Gives the files back to the computer, one after the other. */
    const download = async (path, some) => {
        for (const n of some) {
            const item = at(path)?.[n], blob = item?.blob ? await window.vbBytes.get(item.blob).catch(() => null) : item && new Blob([item.content || '']);
            if (!blob) { await tell(T('The content of this file is not in this browser: it is in the one where you brought it in.', 'Il contenuto di questo file non è in questo browser: è in quello dove l’hai portato dentro.'), n); continue; }
            const a = el('a'), url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }));
            a.href = url; a.download = n;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            await new Promise((r) => { setTimeout(r, 250); });   // browsers drop downloads that start together
        }
    };
    /** Leaves the files to pages/manda.php, which sends them to another device of the same person. */
    const send = async (path, some) => {
        const out = [];
        for (const n of some) {
            const item = at(path)?.[n], blob = item?.blob ? await window.vbBytes.get(item.blob).catch(() => null) : item && (item.content || '');
            if (blob === null || blob === undefined) { await tell(T('The content of this file is not in this browser: it is in the one where you brought it in.', 'Il contenuto di questo file non è in questo browser: è in quello dove l’hai portato dentro.'), n); return; }
            out.push(new File([blob], n));
        }
        try { await window.vbBytes.set('send', out); } catch (e) { console.warn(e); }   // no storage: the page opens empty and the files are chosen there
        window.openWindow('win-send');
        $('win-send').querySelector('iframe').contentWindow?.vbTake?.();
    };
    // dropped from the computer
    const fromOutside = (e) => e.dataTransfer?.types.includes('Files');
    let lit = null;
    const light = (hit) => { if (hit !== lit) { lit?.classList.remove('over'); hit?.classList.add('over'); lit = hit; } };
    document.addEventListener('dragover', (e) => {
        if (!fromOutside(e)) return;
        e.preventDefault();   // or the browser leaves the desktop to open the file
        const hit = e.target.closest?.('.drop'), to = hit?.vbPath, may = hit?.vbDrop || (to && !inTrash(to));
        e.dataTransfer.dropEffect = may ? 'copy' : 'none';
        light(may ? hit : null);
    });
    document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) light(null); });
    document.addEventListener('drop', async (e) => {
        if (!fromOutside(e)) return;
        e.preventDefault();
        light(null);
        const hit = e.target.closest?.('.drop'), to = hit?.vbPath, some = [...e.dataTransfer.files];
        if (hit?.vbDrop) { hit.vbDrop(some); return; }   // a window that takes files (js/os-musica.js)
        if (!to || inTrash(to)) return;
        const now = await bring(to, some);
        if (hit === desk && !PHONE.matches) for (const n of now) { const b = icons().find((i) => i.dataset.name === n); if (b) settle(b, e); }
    });

    const take = (path, some, cut) => {
        some = some.filter((n) => !cut || !fixed(path, n));
        if (some.length) { clip = { path, names: some, cut }; files(); }
    };
    const paste = (to) => {
        if (!clip || !at(to) || inTrash(to)) return;
        const { path, names: some, cut } = clip;
        if (cut) clip = null;
        choose(to, put(path, some, to, !cut));
        files();
    };
    /** The keys that work both in the File window and on the desk. True: it was one of them. */
    const keys = (e, path, some) => {
        const key = e.key.toLowerCase(), ctrl = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
        if (key === 'delete' && some.length) remove(path, some);
        else if (key === 'f2' && some.length === 1 && !inTrash(path)) rename(path, some[0]);
        else if (ctrl && (key === 'c' || key === 'x') && some.length) take(path, some, key === 'x');
        else if (ctrl && key === 'v') paste(path);
        else if (key === 'escape' && some.length > 1) unpick();
        else return false;
        e.preventDefault();
        return true;
    };

    // ---------- the menu of the right button ----------
    const context = $('os-context');
    let opener = null;
    /** fixed positions are counted from the 4:3 screen when there is one (css/os.css) */
    const frame = () => (document.documentElement.classList.contains('crt43') && CRT.matches ? document.body.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight });
    /** entries: [text, what it does], or null for one that makes no sense now. */
    const showMenu = (x, y, entries, from) => {
        opener = from || document.activeElement;
        context.replaceChildren(...entries.filter(Boolean).map(([text, run]) => {
            const b = button('', text);
            b.setAttribute('role', 'menuitem');
            b.addEventListener('click', () => { context.hidden = true; opener?.focus(); run(); });
            return b;
        }));
        context.hidden = false;
        const f = frame();
        context.style.left = Math.max(4, Math.min(x - f.left, f.width - context.offsetWidth - 4)) + 'px';
        context.style.top = Math.max(4, Math.min(y - f.top, f.height - context.offsetHeight - 4)) + 'px';
        context.firstChild.focus();
    };
    context.addEventListener('keydown', (e) => {
        const all = [...context.children], i = all.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') all[(i + 1) % all.length].focus();
        else if (e.key === 'ArrowUp') all.at(i - 1).focus();
        else if (e.key === 'Escape' || e.key === 'Tab') { context.hidden = true; opener?.focus(); e.stopPropagation(); } else return;
        e.preventDefault();
    });
    const folderMenu = (path) => (inTrash(path) ? [[T('Empty the trash', 'Svuota il cestino'), empty], ...past()] : [
        [T('New folder', 'Nuova cartella'), () => create(path, 'dir')], [T('New file', 'Nuovo file'), () => create(path, 'file')], [T('New link to a page', 'Nuovo collegamento a una pagina'), () => newLink(path)], [T('Bring in a file', 'Porta dentro un file'), () => bringHere(path)], clip && [T('Paste', 'Incolla'), () => paste(path)], ...past(),
    ]);
    const past = () => [done.length && [T('Undo', 'Annulla'), undo], undone.length && [T('Redo', 'Ripeti'), redo]];
    const itemMenu = (path, some) => {
        const one = some.length === 1, dir = one && at(path)[some[0]].type === 'dir', still = some.every((n) => fixed(path, n));
        if (inTrash(path)) return [path.length === 2 && [T('Put back', 'Ripristina'), () => restore(some)], [T('Delete for good', 'Elimina per sempre'), () => remove(path, some)], ...past()];
        return [
            one && [T('Open', 'Apri'), () => open(path, some[0])],
            one && canPaint(at(path)[some[0]]) && [T('Open with Paint', 'Apri con Paint'), () => window.vbPaint([...path, some[0]])],
            !one && some.every((n) => isSound(at(path)[n])) && [T('Play with Music', 'Suona con Musica'), () => window.vbMusic(...some.map((n) => [...path, n]))],
            !still && [T('Cut', 'Taglia'), () => take(path, some, true)],
            [T('Copy', 'Copia'), () => take(path, some, false)],
            some.every((n) => at(path)[n].type === 'file' && !at(path)[n].link) && [T('Download', 'Scarica'), () => download(path, some)],
            some.every((n) => at(path)[n].type === 'file' && !at(path)[n].link) && [T('Send to another device of yours', 'Manda a un altro tuo dispositivo'), () => send(path, some)],
            clip && dir && [T('Paste inside', 'Incolla qui dentro'), () => paste([...path, some[0]])],
            !still && !same(path, DESK) && [T('Put on the desktop', 'Metti sul desktop'), () => put(path, some, DESK)],
            !still && one && [T('Rename', 'Rinomina'), () => rename(path, some[0])],
            !still && [T('Delete', 'Elimina'), () => remove(path, some)], ...past(),
        ];
    };

    // ---------- dragging with the mouse ----------
    let dropped = false;   // the click that ends a drag is not a click
    document.addEventListener('click', (e) => { if (dropped) { e.stopPropagation(); e.preventDefault(); } }, true);
    /** what(e): { path, names, text } of the thing under the mouse, or null. end(where, thing, e): where = the .drop element under the mouse. */
    const draggable = (area, what, end) => area.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch' || e.button || PHONE.matches) return;
        const thing = what(e);
        if (!thing) return;
        let ghost = null, over = null;
        const move = (m) => {
            if (!ghost) {
                if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
                ghost = el('div', 'os-ghost', person(thing.text));
                document.body.append(ghost);
                document.body.classList.add('os-drag');
            }
            const f = frame(), hit = document.elementFromPoint(m.clientX, m.clientY)?.closest('.drop') || null;
            ghost.style.translate = `${m.clientX - f.left + 12}px ${m.clientY - f.top + 8}px`;
            const box = hit?.closest('#files-list')?.getBoundingClientRect();
            if (box) list.scrollTop += m.clientY < box.top + 24 ? -10 : m.clientY > box.bottom - 24 ? 10 : 0;   // a long folder rolls while something is held near its edge
            if (hit !== over) { over?.classList.remove('over'); hit?.classList.add('over'); over = hit; }
        };
        const stop = (u) => {
            for (const [type, fn] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop], ['keydown', key]]) removeEventListener(type, fn, true);
            if (!ghost) return;
            ghost.remove();
            over?.classList.remove('over');
            document.body.classList.remove('os-drag');
            dropped = true;
            setTimeout(() => { dropped = false; });
            if (u.type === 'pointerup' && over) end(over, thing, u);
        };
        const key = (k) => { if (k.key === 'Escape') { k.stopPropagation(); stop(k); } };
        for (const [type, fn] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop], ['keydown', key]]) addEventListener(type, fn, true);
    });
    /** A rectangle drawn with the mouse from an empty point of `area`: selects what it touches; with Ctrl or Shift it adds to `now()`. */
    const lasso = (area, may, all, key, now, set) => area.addEventListener('pointerdown', (e) => {
        const r = area.getBoundingClientRect();
        if (e.pointerType !== 'mouse' || e.button || PHONE.matches || e.clientX - r.left > area.clientWidth || !may(e)) return;   // past clientWidth: the scroll bar
        const start = e.ctrlKey || e.metaKey || e.shiftKey ? [...now()] : [];
        let box = null;
        const move = (m) => {
            if (!box) {
                if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
                box = el('div', 'os-lasso');
                document.body.append(box);
                document.body.classList.add('os-drag');
            }
            const f = frame(), a = area.getBoundingClientRect(), x = Math.max(a.left, Math.min(m.clientX, a.right)), y = Math.max(a.top, Math.min(m.clientY, a.bottom));
            const [l, t, w, h] = [Math.min(x, e.clientX), Math.min(y, e.clientY), Math.abs(x - e.clientX), Math.abs(y - e.clientY)];
            Object.assign(box.style, { left: l - f.left + 'px', top: t - f.top + 'px', width: w + 'px', height: h + 'px' });
            set([...new Set([...start, ...all().filter((i) => { const b = i.getBoundingClientRect(); return b.left < l + w && b.right > l && b.top < t + h && b.bottom > t; }).map(key)])]);
        };
        const stop = () => {
            for (const [type, fn] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]]) removeEventListener(type, fn, true);
            if (!box) return;
            box.remove();
            document.body.classList.remove('os-drag');
            dropped = true;
            setTimeout(() => { dropped = false; });
        };
        for (const [type, fn] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]]) addEventListener(type, fn, true);
    });
    /** Dropped on a folder, on a place at the side, on the path or on the desk. With Ctrl it is a copy. */
    const drop = (where, thing, e) => {
        const to = where.vbPath;
        if (where.vbDrop) { where.vbDrop(thing.names.map((n) => [...thing.path || [], n])); return; }
        if (!thing.path || thing.names.some((n) => same(to, [...thing.path, n]))) return;   // an app, or a folder on itself
        const now = put(thing.path, thing.names, to, e.ctrlKey && !inTrash(to) && !inTrash(thing.path));
        if (where === desk) now.forEach((n) => { const b = icons().find((i) => i.dataset.name === n); if (b) settle(b, e); });
        choose(to, now);
        mark();
    };

    // ---------- the File window ----------
    const list = $('files-list'), KIND = 'vb_os_files';
    let path = HOME, behind = [], ahead = [], last = '', sort = { by: 'name', down: false }, view = read(KIND) === 'icons' ? 'icons' : 'list', touch = matchMedia('(pointer: coarse)').matches;
    try { sort = { ...sort, ...JSON.parse(read('vb_os_sort')) }; } catch { /* not readable: by name */ }
    let sel = new Set();
    const rows = () => [...list.children];
    const nameOf = (e) => e.target.closest('li')?.dataset.name;
    const count = (n) => (n === 1 ? T('1 item', '1 elemento') : T(`${n} items`, `${n} elementi`));
    const mark = () => {
        for (const li of rows()) {
            li.firstChild.setAttribute('aria-pressed', String(sel.has(li.dataset.name)));
            li.classList.toggle('cut', !!clip?.cut && same(clip.path, path) && clip.names.includes(li.dataset.name));
        }
        const n = list.children.length, s = sel.size;
        $('files-status').textContent = count(n) + (s ? ' · ' + (s === 1 ? T('1 selected', '1 selezionato') : T(`${s} selected`, `${s} selezionati`)) : '');
    };
    /** Selects these when the File window shows that folder (drawn at the next files()). */
    const choose = (where, some) => { if (some.length && same(where, path)) { sel = new Set(some); last = some[0]; } };
    const pick = (name, e) => {
        if (e?.shiftKey && last) {
            const all = rows().map((li) => li.dataset.name), [a, b] = [all.indexOf(last), all.indexOf(name)].sort((x, y) => x - y);
            sel = new Set(all.slice(Math.max(a, 0), b + 1));
        } else {
            if (e?.ctrlKey || e?.metaKey) { if (!sel.delete(name)) sel.add(name); } else sel = new Set([name]);
            last = name;
        }
        mark();
    };
    const go = (to, how) => {
        if (how === 'back') { ahead.push(path); behind.pop(); } else if (how === 'ahead') { behind.push(path); ahead.pop(); } else if (!same(to, path)) { behind.push(path); ahead = []; }
        path = to; sel.clear(); last = '';
        files();
        if (path.length > 5) window.vbDid?.('deep');
    };
    const empty = async () => {
        if (!names(TRASH).length || !await ask(T('Delete for good everything in the trash?', 'Eliminare per sempre tutto quello che c’è nel cestino?'), { ok: T('Empty the trash', 'Svuota il cestino') })) return;
        const gone = Object.values(at(TRASH));
        delete at(HOME)[TRASH[1]];
        folder(TRASH);
        save();
        window.vbBytes.free(gone);
        window.vbDid?.('trash');
    };
    const bytes = (item) => (item.type === 'dir' ? Object.keys(item.children).length : item.blob ? item.size : new Blob([item.content || '']).size);
    const size = (item) => {
        const b = bytes(item);
        if (item.type === 'dir') return count(b);
        const [n, unit] = b < 1024 ? [b, ' B'] : b < MB ? [b / 1024, ' KB'] : [b / MB, ' MB'];
        return n.toLocaleString(it ? 'it' : 'en', { maximumFractionDigits: 1 }) + unit;
    };
    const date = (item) => (item.t ? new Date(item.t).toLocaleString(window.VBLang?.ui || 'en', { dateStyle: 'short', timeStyle: 'short' }) : '–');
    const picture = (item) => (item.type === 'dir' ? icon('win-files') : drawing(item.link ? 'link' : item.blob ? { image: 'picture', audio: 'sound', video: 'film', pdf: 'books' }[look(item.mime)] || 'draft' : 'draft'));
    const kind = (name, item) => {
        const ext = /[^.]\.(\w{1,6})$/.exec(name)?.[1].toUpperCase();
        return item.type === 'dir' ? T('Folder', 'Cartella') : item.link ? T('Link', 'Collegamento') : ext ? T(ext + ' file', 'File ' + ext) : 'File';
    };
    const door = (to, text, app) => {   // a button that leads to a folder, and takes what is dropped on it
        const b = button('drop', ...(app ? [icon(app)] : []), text);
        b.vbPath = to;
        if (typeof text === 'string') b.title = text;   // a narrow window shows only the icon
        if (same(to, path)) b.setAttribute('aria-current', 'true');
        b.addEventListener('click', () => { go(to); list.focus(); });
        return b;
    };
    const trashIcon = document.querySelector('#files-empty .di');
    function files() {
        folder(DESK);
        if (inTrash(path)) folder(TRASH);
        while (!at(path)) path = path.slice(0, -1);   // the folder was deleted or moved
        const d = at(path), focus = list.contains(document.activeElement) && (document.activeElement.closest('li')?.dataset.name || ' ');
        list.vbPath = path;
        list.classList.toggle('icons', view === 'icons');
        const all = names(path, sort);
        for (const b of head.children) { b.setAttribute('aria-pressed', String(b.dataset.by === sort.by)); b.classList.toggle('down', sort.down); }
        sel = new Set([...sel].filter((n) => has(d, n)));
        list.replaceChildren(...all.map((name) => {
            const dir = d[name].type === 'dir', li = el('li', dir ? 'drop' : ''), b = button('item', picture(d[name]), person(name, 'n'), el('span', 'k', kind(name, d[name])), el('span', 'd', date(d[name])), el('span', 's', size(d[name])));
            const more = button('more', $('files-more').content.cloneNode(true));
            li.dataset.name = name;
            if (dir) li.vbPath = [...path, name];
            more.setAttribute('aria-label', T('More: ', 'Altro: ') + name);
            more.setAttribute('aria-haspopup', 'menu');
            li.append(b, more);
            return li;
        }));
        mark();
        if (focus) (rows().find((li) => li.dataset.name === focus || sel.has(li.dataset.name))?.firstChild || list).focus();
        $('files-none').hidden = all.length > 0;
        $('files-path').replaceChildren(...path.map((n, i) => door(path.slice(0, i + 1), i === 0 ? 'Home' : i === 1 && inTrash(path) ? T('Trash', 'Cestino') : person(n))));
        const bin = door(TRASH, T('Trash', 'Cestino'));
        bin.prepend(trashIcon.cloneNode(true));
        $('files-side').replaceChildren(door(DESK, 'Desktop', 'win-terminal'), door(HOME, 'Home', 'win-files'), ...(at([...HOME, 'chat']) ? [door([...HOME, 'chat'], 'chat', 'win-chat')] : []), bin);
        $('files-back').disabled = !behind.length; $('files-ahead').disabled = !ahead.length; $('files-up').disabled = path.length === 1;
        for (const id of ['files-dir', 'files-new', 'files-in', 'files-paste']) $(id).hidden = inTrash(path);
        $('files-paste').disabled = !clip;
        $('files-empty').hidden = !inTrash(path);
        $('files-empty').disabled = !Object.keys(at(TRASH) || {}).length;
        $('files-view').setAttribute('aria-pressed', String(view === 'icons'));
        list.parentElement.classList.toggle('icons', view === 'icons');
    }
    const head = document.querySelector('.files-head');
    head.addEventListener('click', (e) => {   // the same column again: the other way round. Dates and sizes start from the biggest
        const by = e.target.closest('button')?.dataset.by;
        if (!by) return;
        sort = { by, down: by === sort.by ? !sort.down : by === 'date' || by === 'size' };
        write('vb_os_sort', JSON.stringify(sort));
        files();
    });
    const up = () => { if (path.length > 1) go(path.slice(0, -1)); };
    $('files-back').addEventListener('click', () => go(behind.at(-1), 'back'));
    $('files-ahead').addEventListener('click', () => go(ahead.at(-1), 'ahead'));
    $('files-up').addEventListener('click', up);
    $('files-dir').addEventListener('click', () => create(path, 'dir'));
    $('files-new').addEventListener('click', () => create(path, 'file'));
    $('files-in').addEventListener('click', () => bringHere(path));
    $('files-paste').addEventListener('click', () => paste(path));
    $('files-empty').addEventListener('click', empty);
    $('files-view').addEventListener('click', () => { view = view === 'icons' ? 'list' : 'icons'; write(KIND, view); files(); });

    list.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse' && e.pointerType !== 'pen'; }, true);
    list.addEventListener('click', (e) => {
        const name = nameOf(e), more = e.target.closest('.more');
        if (!name) { sel.clear(); mark(); return; }
        if (more) {
            e.stopPropagation();   // or the desk would close the menu at once
            if (!sel.has(name)) pick(name);
            const r = more.getBoundingClientRect();
            showMenu(r.left, r.bottom, itemMenu(path, [...sel]), more);
        } else if (touch && e.detail) open(path, name);   // a finger opens at once; detail is 0 for a key
        else { pick(name, e); e.target.closest('.item').focus(); }
    });
    list.addEventListener('dblclick', (e) => { const name = nameOf(e); if (name && !touch && !e.ctrlKey && !e.shiftKey && !e.target.closest('.more')) open(path, name); });
    list.addEventListener('contextmenu', (e) => {
        const name = nameOf(e);
        e.preventDefault(); e.stopPropagation();
        if (!name) { showMenu(e.clientX, e.clientY, folderMenu(path), list); return; }
        if (!sel.has(name)) pick(name);
        showMenu(e.clientX, e.clientY, itemMenu(path, [...sel]), e.target.closest('li').firstChild);
    });
    list.addEventListener('keydown', (e) => {
        const now = nameOf(e), all = rows();
        if (keys(e, path, sel.size ? [...sel] : now ? [now] : [])) return;
        const i = all.findIndex((li) => li.dataset.name === now), wide = view === 'icons' ? all.filter((li) => li.offsetTop === all[0].offsetTop).length : 1;
        const step = { ArrowUp: -wide, ArrowDown: wide, ArrowLeft: -1, ArrowRight: 1, Home: -all.length, End: all.length }[e.key];
        if (e.key === 'Enter' && e.target.matches('.item')) open(path, now);
        else if (e.key === 'Backspace') up();
        else if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey)) { sel = new Set(all.map((li) => li.dataset.name)); mark(); } else if (step && all.length) {
            const li = all[i < 0 ? 0 : Math.max(0, Math.min(all.length - 1, i + step))];
            pick(li.dataset.name, e.shiftKey ? e : null);
            li.firstChild.focus();
        } else return;
        e.preventDefault();
    });
    /** Beside the name of a row that is not selected the mouse draws a rectangle, as on the empty part. */
    const beside = (e) => !e.target.closest('.item') || (!!e.target.closest('.k, .d, .s') && !sel.has(nameOf(e)));
    lasso(list, (e) => !e.target.closest('.more') && beside(e), rows, (li) => li.dataset.name, () => sel, (some) => { sel = new Set(some); last = some[0] || ''; mark(); });
    draggable(list, (e) => {
        const name = nameOf(e);
        if (!name || beside(e)) return null;
        const some = sel.has(name) ? [...sel] : [name];
        return { path, names: some, text: some.length > 1 ? T(`${some.length} items`, `${some.length} elementi`) : name };
    }, drop);

    // ---------- the icons on the desk: a grid of cells, every icon stays in the one where it was left ----------
    const desk = document.querySelector('.os-icons'), SPOTS = 'vb_os_icons', W = 100, H = 94;   // the cells of css/os.css
    const bin = desk.querySelector('.bin');
    desk.vbPath = DESK; bin.vbPath = TRASH;
    let picked = new Set(), gone = {};   // the icons selected; the places of the files that left the desk: if they come back (undo) they find them
    let spots = {};
    try { spots = JSON.parse(read(SPOTS)) || {}; } catch { /* not readable: the order of the start */ }
    const keep = () => write(SPOTS, JSON.stringify(spots));
    const icons = () => [...desk.children];
    const id = (b) => b.dataset.open || (b === bin ? 'bin' : 'f:' + b.dataset.name);
    const paintPicked = () => { for (const b of icons()) if (picked.has(id(b))) b.setAttribute('aria-pressed', 'true'); else b.removeAttribute('aria-pressed'); };
    const pickIcons = (some) => { picked = new Set(some); paintPicked(); };
    const unpick = () => { pickIcons([]); sel.clear(); mark(); };
    /** The files the keys and the menu work on: the selected ones, or the one with the focus. */
    const chosen = (b) => { const all = [...picked].filter((k) => k.startsWith('f:')).map((k) => k.slice(2)); return b?.dataset.name && !picked.has(id(b)) ? [b.dataset.name] : all; };
    const cells = () => ({ cols: Math.max(1, Math.floor(desk.clientWidth / W)), rows: Math.max(1, Math.floor(desk.clientHeight / H)) });
    const cell = (b) => [b.style.getPropertyValue('--c') - 1, b.style.getPropertyValue('--r') - 1];
    /** Puts every icon in its cell. One saved on a bigger screen comes inside this one, but its place is not forgotten. */
    const layout = () => {
        if (PHONE.matches) return;   // the grid of css/os.css
        const { cols, rows: high } = cells(), taken = new Set(), rest = [], fresh = Object.keys(spots).length > 0;
        const set = (b, c, r) => { taken.add(c + ',' + r); b.style.setProperty('--c', c + 1); b.style.setProperty('--r', r + 1); };
        for (const b of icons()) {
            const s = spots[id(b)], c = Math.min(s?.[0], cols - 1), r = Math.min(s?.[1], high - 1);
            if (c >= 0 && r >= 0 && !taken.has(c + ',' + r)) set(b, c, r); else rest.push(b);
        }
        let i = 0;
        for (const b of rest) {
            while (taken.has(Math.floor(i / high) + ',' + (i % high))) i++;
            set(b, Math.floor(i / high), i % high);
            if (fresh && !spots[id(b)]) { spots[id(b)] = cell(b); keep(); }   // a new icon: from now on this is its place
        }
    };
    /** The icon goes in the free cell nearest to the mouse, those selected with it keep the same distance; the others stay where they are. */
    const settle = (b, e, group = [b]) => {
        const { cols, rows: high } = cells(), r = desk.getBoundingClientRect(), x = (e.clientX - r.left) / W - 0.5, y = (e.clientY - r.top) / H - 0.5;
        const taken = new Set(icons().filter((i) => !group.includes(i)).map((i) => String(cell(i)))), from = cell(b);
        for (const i of icons()) spots[id(i)] ??= cell(i);
        for (const [i, [c0, r0]] of [b, ...group.filter((g) => g !== b)].map((g) => [g, cell(g)])) {
            let best = Infinity;
            for (let c = 0; c < cols; c++) for (let l = 0; l < high; l++) {
                const far = Math.hypot(c - x - c0 + from[0], l - y - r0 + from[1]);
                if (far < best && !taken.has(c + ',' + l)) { best = far; spots[id(i)] = [c, l]; }
            }
            taken.add(String(spots[id(i)]));
        }
        keep();
        layout();
    };
    const drawDesk = () => {
        const d = folder(DESK), focus = document.activeElement?.closest('.os-icons .file')?.dataset.name;
        desk.querySelectorAll('.file').forEach((b) => b.remove());
        for (const name of names(DESK)) {
            const dir = d[name].type === 'dir', b = button('file' + (dir ? ' drop' : ''), picture(d[name]), person(name));
            b.dataset.name = name;
            if (dir) b.vbPath = [...DESK, name];
            desk.append(b);
        }
        for (const k of Object.keys(spots)) if (k.startsWith('f:') && !has(d, k.slice(2))) { gone[k] = spots[k]; delete spots[k]; }
        for (const k of Object.keys(gone)) if (has(d, k.slice(2))) { spots[k] ??= gone[k]; delete gone[k]; }
        const n = Object.keys(at(TRASH) || {}).length;
        bin.classList.toggle('full', n > 0);
        bin.setAttribute('aria-label', T('Trash: ', 'Cestino: ') + (n ? count(n) : T('empty', 'vuoto')));
        paintPicked();
        layout();
        if (focus) icons().find((b) => b.dataset.name === focus)?.focus();
    };
    const toggle = (b) => { if (!picked.delete(id(b))) picked.add(id(b)); paintPicked(); };
    const openBin = () => { window.openWindow('win-files'); go(TRASH); list.focus(); };
    desk.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b && (e.ctrlKey || e.metaKey || e.shiftKey)) { e.stopPropagation(); toggle(b); return; }   // stopped here: js/os.js would open the app
        pickIcons([]);
        if (b === bin) openBin(); else if (b?.dataset.name) open(DESK, b.dataset.name);
    });
    const deskKeys = (e, b) => {
        const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;
        if (ctrl && e.key.toLowerCase() === 'a') pickIcons(icons().map(id));
        else if (ctrl && e.key === ' ' && b) toggle(b);
        else if (e.key === 'Escape' && picked.size) pickIcons([]);
        else { keys(e, DESK, chosen(b)); return; }
        e.preventDefault();
    };
    desk.addEventListener('keydown', (e) => deskKeys(e, e.target.closest('button')));
    document.addEventListener('keydown', (e) => {
        if (PHONE.matches || e.defaultPrevented) return;
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y') && !e.target.closest('input, textarea, select, dialog, [contenteditable]')) {
            e.preventDefault();
            if (key === 'y' || e.shiftKey) redo(); else undo();
        } else if (document.activeElement === document.body) deskKeys(e, null);   // after a click on the empty desk
    });
    lasso(desk, (e) => !e.target.closest('button'), icons, id, () => picked, pickIcons);
    draggable(desk, (e) => {
        const b = e.target.closest('button'), group = b && (picked.has(id(b)) ? icons().filter((i) => picked.has(id(i))) : [b]), some = group?.filter((i) => i.dataset.name).map((i) => i.dataset.name);
        return b && { b, group, path: some.length ? DESK : null, names: some, text: group.length > 1 ? count(group.length) : b.textContent.trim() };
    }, (where, thing, e) => {
        if (where === desk) settle(thing.b, e, thing.group);
        else drop(where, thing, e);
    });
    new ResizeObserver(layout).observe(desk);

    // the right button on the desk
    const tidy = () => document.querySelectorAll('.draggable-window:not(.hidden)').forEach((win, i) => {
        win.classList.remove('maximized');
        win.style.left = 220 + (i % 8) * 34 + 'px'; win.style.top = 12 + (i % 8) * 34 + 'px';
        window.bringToFront(win);
    });
    document.querySelector('.desktop-viewport').addEventListener('contextmenu', (e) => {
        const b = e.target.closest('.os-icons button');
        if (e.target.closest('.draggable-window') || (PHONE.matches && !b?.dataset.name)) return;
        e.preventDefault();
        if (b) { showMenu(e.clientX, e.clientY, b.dataset.name ? itemMenu(DESK, chosen(b)) : [[T('Open', 'Apri'), () => b.click()], b === bin && names(TRASH).length && [T('Empty the trash', 'Svuota il cestino'), empty]], b); return; }
        showMenu(e.clientX, e.clientY, [...folderMenu(DESK),
            [T('Tidy up the icons', 'Riordina le icone'), () => { spots = {}; keep(); layout(); }],
            [T('Tidy up the windows', 'Riordina le finestre'), tidy],
            [window.vbPet.on() ? T('Send the pet away', 'Manda via la bestiola') : T('Call a pet', 'Chiama una bestiola'), window.vbPet.toggle],
            [T('Appearance', 'Aspetto'), () => window.openWindow('win-look')],
            [T('Full screen', 'Schermo intero'), () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())]]);
    });

    // the start menu
    $('os-add').addEventListener('click', () => { $('os-start').hidden = true; $('os-menu').setAttribute('aria-expanded', 'false'); newLink(DESK); });
    document.querySelector('.os-apps').addEventListener('contextmenu', (e) => {
        const b = e.target.closest('button'), p = b && termPlaces().find((x) => 'win-' + x.id === b.dataset.open && x.href);
        if (!p) return;
        e.preventDefault();
        showMenu(e.clientX, e.clientY, [[T('Open', 'Apri'), () => b.click()], [T('Add to the desktop', 'Aggiungi al desktop'), () => { folder(DESK); addLink(DESK, p); }]], b);
    });

    window.vbFiles = { at, ask, tell, save, wrong, has, same, did, look, typeOf, isSound, isBeat, canPaint, bring, room, size, download, names, open, picture, showMenu, T, el, TRASH };   // js/os-app.js, js/os-paint.js, js/os-musica.js, js/os-ritmo.js, js/os-barra.js
    addEventListener('vb-files', () => { drawDesk(); files(); });   // saved here, by a command of the terminal, by another tab or by the account
    /** Another tab of the desktop saved: its files take the place of ours, or the next one to save here would delete what was done there. */
    addEventListener('storage', (e) => {
        if (e.key === SPOTS) { try { spots = JSON.parse(e.newValue) || {}; layout(); } catch { /* not readable */ } }
        if (e.key !== STORAGE_KEY || !e.newValue) return;
        try { const home = JSON.parse(e.newValue)['~']; if (home?.type !== 'dir') return; fileSystem['~'] = home; } catch { return; }
        window.dispatchEvent(new CustomEvent('vb-files', { detail: 'tab' }));
    });
    window.vbFiles.draggable = draggable;   // js/os-virus.js
    PHONE.addEventListener('change', layout);
    drawDesk();
    files();
})();
