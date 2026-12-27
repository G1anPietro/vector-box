// public/js/os-file.js — the files of desktop.php: the File window (a small Explorer), the icons on the desk and the right-click menu.
// One file system with the terminal (`fileSystem` and saveFileSystem() in js/commands.js, kept in this browser): what is in ~/Desktop is on the desk,
// what is deleted here goes to ~/.Trash and remembers where it was (`was`). A path is a list of names: ['~', 'Desktop'].
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), it = window.VBLang?.lang === 'it', T = (en, ita) => (it ? ita : en);
    const PHONE = matchMedia('(max-width: 768px)'), CRT = matchMedia('(min-width: 769px) and (min-height: 500px)');   // CRT: the same numbers as html.crt43 in css/os.css
    const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: until the page closes */ } };
    const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
    const button = (cls, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; return b; };
    const icon = (app) => document.querySelector(`.os-icons [data-open="${app}"] .di`).cloneNode(true);
    const person = (text, cls = '') => { const s = el('span', cls, text); s.translate = false; s.title = text; return s; };   // a name written by the visitor

    // ---------- the file system ----------
    const HOME = ['~'], DESK = ['~', 'Desktop'], TRASH = ['~', '.Trash'];
    const has = (d, name) => Object.hasOwn(d, name);
    const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
    /** What is inside a folder, or null when it is not there any more. */
    const at = (path) => path.reduce((d, n) => (d && has(d, n) && d[n].type === 'dir' ? d[n].children : null), fileSystem);
    const inTrash = (path) => path[1] === TRASH[1];
    const fixed = (path, name) => same(path, HOME) && (name === DESK[1] || name === TRASH[1]);
    const names = (path) => {
        const d = at(path);
        return Object.keys(d).filter((n) => !(same(path, HOME) && n === TRASH[1])).sort((a, b) => (d[b].type === 'dir') - (d[a].type === 'dir') || a.localeCompare(b, undefined, { numeric: true }));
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
    const save = () => { if (!saveFileSystem()) tell(T('This browser has no room left: what you did is lost when you close the page.', 'Questo browser non ha più spazio: quello che hai fatto si perde quando chiudi la pagina.')); };
    /** Moves or copies things into a folder, never over something that is already there. Returns their names in the new place. */
    const put = (from, list, to, copy = false) => {
        const a = at(from), b = same(to, DESK) || same(to, TRASH) ? folder(to) : at(to), out = [];
        if (!a || !b || (!copy && same(from, to))) return out;
        for (const name of list) {
            if (!has(a, name) || (!copy && fixed(from, name))) continue;
            const own = [...from, name];
            if (!copy && same(to.slice(0, own.length), own)) { tell(T('A folder cannot go inside itself.', 'Una cartella non può andare dentro se stessa.')); continue; }
            const item = copy ? structuredClone(a[name]) : a[name], fresh = free(b, name);
            if (!copy) delete a[name];
            delete item.was;
            if (same(to, TRASH)) item.was = own;
            b[fresh] = item;
            out.push(fresh);
        }
        if (out.length) save();
        return out;
    };

    // ---------- questions ----------
    const box = $('os-ask'), field = $('ask-field');
    let judge = null;
    $('ask-no').addEventListener('click', () => box.close());
    field.addEventListener('input', () => { $('ask-bad').textContent = ''; });
    box.querySelector('form').addEventListener('submit', (e) => {
        const bad = judge?.(field.value.trim());
        if (bad) { e.preventDefault(); $('ask-bad').textContent = bad; field.focus(); }
    });
    /** Asks something in a small window: with `value` a text (null = cancelled), without it yes or no. */
    const ask = (text, { what = '', value = null, ok = 'OK', check = null, only = false } = {}) => new Promise((done) => {
        $('ask-text').textContent = text; $('ask-what').textContent = what; $('ask-bad').textContent = '';
        $('ask-yes').textContent = ok; $('ask-no').hidden = only; field.hidden = value === null; field.value = value ?? '';
        judge = check;
        box.returnValue = '';
        box.onclose = () => done(box.returnValue !== 'yes' ? null : value === null ? true : field.value.trim());
        box.showModal();
        if (value !== null) { field.focus(); const dot = value.lastIndexOf('.'); field.setSelectionRange(0, dot > 0 ? dot : value.length); }
    });
    const tell = (text) => ask(text, { only: true });
    const wrong = (path, name, old) => (!name ? T('Write a name.', 'Scrivi un nome.')
        : /[/\\"]|^(\.\.?|~|__proto__)$/.test(name) ? T('This name cannot be used: no / \\ " in it.', 'Questo nome non si può usare: niente / \\ " dentro.')
            : name !== old && (has(at(path) || {}, name) || fixed(path, name)) ? T('There is already something with this name.', 'C’è già qualcosa con questo nome.') : '');

    // ---------- what can be done ----------
    let clip = null;   // { path, names, cut }
    const edit = (path, name) => {
        const d = at(path);
        window.openWindow('win-terminal');   // the editor (nano) lives in the terminal
        window.openNanoEditor(name, d[name].content || '', (text) => {
            d[name] = { ...d[name], type: 'file', content: text };
            save();
            if (name.endsWith('.conf')) parseAndApplyRiceConf(text);
        });
    };
    const open = (path, name) => {
        const item = at(path)?.[name];
        if (!item) return;
        if (item.type !== 'dir') { edit(path, name); return; }
        window.openWindow('win-files');
        go([...path, name]);
        list.focus();
    };
    const create = async (path, type) => {
        const dir = type === 'dir';
        const name = await ask(dir ? T('Name of the folder', 'Nome della cartella') : T('Name of the file', 'Nome del file'),
            { value: free(at(path), dir ? T('New folder', 'Nuova cartella') : T('note.txt', 'nota.txt')), ok: T('Create', 'Crea'), check: (n) => wrong(path, n) });
        if (!name || !at(path)) return;
        at(path)[name] = dir ? { type, children: {} } : { type, content: '' };
        choose(path, [name]);
        save();
        if (!dir) edit(path, name);
    };
    const rename = async (path, old) => {
        if (fixed(path, old)) return;
        const name = await ask(T('New name', 'Nuovo nome'), { value: old, ok: T('Rename', 'Rinomina'), check: (n) => wrong(path, n, old) }), d = at(path);
        if (!name || name === old || !d || !has(d, old)) return;
        d[name] = d[old]; delete d[old];
        if (same(path, DESK) && spots['f:' + old]) { spots['f:' + name] = spots['f:' + old]; keep(); }
        choose(path, [name]);
        save();
    };
    const remove = async (path, some) => {
        some = some.filter((n) => !fixed(path, n));
        if (!some.length) return;
        if (!inTrash(path)) { put(path, some, TRASH); return; }
        if (!await ask(T('Delete for good?', 'Eliminare per sempre?'), { what: some.join(', '), ok: T('Delete', 'Elimina') })) return;
        for (const n of some) delete at(path)[n];
        save();
    };
    const restore = (some) => {
        for (const n of some) {
            const was = at(TRASH)?.[n]?.was, to = was && at(was.slice(0, -1)) ? was.slice(0, -1) : HOME;
            const [now] = put(TRASH, [n], to);
            if (was && now && now !== was.at(-1) && !has(at(to), was.at(-1))) { at(to)[was.at(-1)] = at(to)[now]; delete at(to)[now]; save(); }   // "a (2).txt" in the trash is a.txt again
        }
    };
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
    const folderMenu = (path) => (inTrash(path) ? [[T('Empty the trash', 'Svuota il cestino'), empty]] : [
        [T('New folder', 'Nuova cartella'), () => create(path, 'dir')], [T('New file', 'Nuovo file'), () => create(path, 'file')], clip && [T('Paste', 'Incolla'), () => paste(path)],
    ]);
    const itemMenu = (path, some) => {
        const one = some.length === 1, dir = one && at(path)[some[0]].type === 'dir', still = some.every((n) => fixed(path, n));
        if (inTrash(path)) return [path.length === 2 && [T('Put back', 'Ripristina'), () => restore(some)], [T('Delete for good', 'Elimina per sempre'), () => remove(path, some)]];
        return [
            one && [T('Open', 'Apri'), () => open(path, some[0])],
            !still && [T('Cut', 'Taglia'), () => take(path, some, true)],
            [T('Copy', 'Copia'), () => take(path, some, false)],
            clip && dir && [T('Paste inside', 'Incolla qui dentro'), () => paste([...path, some[0]])],
            !still && !same(path, DESK) && [T('Put on the desktop', 'Metti sul desktop'), () => put(path, some, DESK)],
            !still && one && [T('Rename', 'Rinomina'), () => rename(path, some[0])],
            !still && [T('Delete', 'Elimina'), () => remove(path, some)],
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
    /** Dropped on a folder, on a place at the side, on the path or on the desk. With Ctrl it is a copy. */
    const drop = (where, thing, e) => {
        const to = where.vbPath;
        if (!thing.path || thing.names.some((n) => same(to, [...thing.path, n]))) return;   // an app, or a folder on itself
        const now = put(thing.path, thing.names, to, e.ctrlKey && !inTrash(to) && !inTrash(thing.path));
        if (where === desk) now.forEach((n) => { const b = icons().find((i) => i.dataset.name === n); if (b) place(b, e); });
        choose(to, now);
        mark();
    };

    // ---------- the File window ----------
    const list = $('files-list'), KIND = 'vb_os_files';
    let path = HOME, behind = [], ahead = [], last = '', view = read(KIND) === 'icons' ? 'icons' : 'list', touch = matchMedia('(pointer: coarse)').matches;
    let sel = new Set();
    const rows = () => [...list.children];
    const nameOf = (e) => e.target.closest('li')?.dataset.name;
    const mark = () => {
        for (const li of rows()) {
            li.firstChild.setAttribute('aria-pressed', String(sel.has(li.dataset.name)));
            li.classList.toggle('cut', !!clip?.cut && same(clip.path, path) && clip.names.includes(li.dataset.name));
        }
        const n = list.children.length, s = sel.size;
        $('files-status').textContent = (n === 1 ? T('1 item', '1 elemento') : T(`${n} items`, `${n} elementi`)) + (s ? ' · ' + (s === 1 ? T('1 selected', '1 selezionato') : T(`${s} selected`, `${s} selezionati`)) : '');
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
    };
    const empty = async () => {
        if (!names(TRASH).length || !await ask(T('Delete for good everything in the trash?', 'Eliminare per sempre tutto quello che c’è nel cestino?'), { ok: T('Empty the trash', 'Svuota il cestino') })) return;
        delete at(HOME)[TRASH[1]];
        folder(TRASH);
        save();
    };
    const size = (item) => {
        if (item.type === 'dir') { const n = Object.keys(item.children).length; return n === 1 ? T('1 item', '1 elemento') : T(`${n} items`, `${n} elementi`); }
        const b = new Blob([item.content || '']).size;
        return b < 1024 ? b + ' B' : (b / 1024).toLocaleString(it ? 'it' : 'en', { maximumFractionDigits: 1 }) + ' KB';
    };
    const kind = (name, item) => {
        const ext = /[^.]\.(\w{1,6})$/.exec(name)?.[1].toUpperCase();
        return item.type === 'dir' ? T('Folder', 'Cartella') : ext ? T(ext + ' file', 'File ' + ext) : 'File';
    };
    const door = (to, text, app) => {   // a button that leads to a folder, and takes what is dropped on it
        const b = button('drop', ...(app ? [icon(app)] : []), text);
        b.vbPath = to;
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
        const all = names(path);
        sel = new Set([...sel].filter((n) => has(d, n)));
        list.replaceChildren(...all.map((name) => {
            const dir = d[name].type === 'dir', li = el('li', dir ? 'drop' : ''), b = button('item', icon(dir ? 'win-files' : 'win-notes'), person(name, 'n'), el('span', 'k', kind(name, d[name])), el('span', 's', size(d[name])));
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
        for (const id of ['files-dir', 'files-new', 'files-paste']) $(id).hidden = inTrash(path);
        $('files-paste').disabled = !clip;
        $('files-empty').hidden = !inTrash(path);
        $('files-empty').disabled = !Object.keys(at(TRASH) || {}).length;
        $('files-view').setAttribute('aria-pressed', String(view === 'icons'));
        list.parentElement.classList.toggle('icons', view === 'icons');
    }
    const up = () => { if (path.length > 1) go(path.slice(0, -1)); };
    $('files-back').addEventListener('click', () => go(behind.at(-1), 'back'));
    $('files-ahead').addEventListener('click', () => go(ahead.at(-1), 'ahead'));
    $('files-up').addEventListener('click', up);
    $('files-dir').addEventListener('click', () => create(path, 'dir'));
    $('files-new').addEventListener('click', () => create(path, 'file'));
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
    draggable(list, (e) => {
        const name = nameOf(e);
        if (!name || !e.target.closest('.item')) return null;
        const some = sel.has(name) ? [...sel] : [name];
        return { path, names: some, text: some.length > 1 ? T(`${some.length} items`, `${some.length} elementi`) : name };
    }, drop);

    // ---------- the icons on the desk: a grid of cells, every icon stays in the one where it was left ----------
    const desk = document.querySelector('.os-icons'), SPOTS = 'vb_os_icons', W = 100, H = 94;   // the cells of css/os.css
    desk.vbPath = DESK;
    let spots = {};
    try { spots = JSON.parse(read(SPOTS)) || {}; } catch { /* not readable: the order of the start */ }
    const keep = () => write(SPOTS, JSON.stringify(spots));
    const icons = () => [...desk.children];
    const id = (b) => b.dataset.open || 'f:' + b.dataset.name;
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
    /** The icon goes in the free cell nearest to the mouse; the others stay where they are. */
    const place = (b, e) => {
        const { cols, rows: high } = cells(), r = desk.getBoundingClientRect(), x = (e.clientX - r.left) / W - 0.5, y = (e.clientY - r.top) / H - 0.5;
        const taken = new Set(icons().filter((i) => i !== b).map((i) => String(cell(i))));
        for (const i of icons()) spots[id(i)] ??= cell(i);
        let best = Infinity;
        for (let c = 0; c < cols; c++) for (let l = 0; l < high; l++) {
            const far = Math.hypot(c - x, l - y);
            if (far < best && !taken.has(c + ',' + l)) { best = far; spots[id(b)] = [c, l]; }
        }
        keep();
        layout();
    };
    const drawDesk = () => {
        const d = folder(DESK), focus = document.activeElement?.closest('.os-icons .file')?.dataset.name;
        desk.querySelectorAll('.file').forEach((b) => b.remove());
        for (const name of names(DESK)) {
            const dir = d[name].type === 'dir', b = button('file' + (dir ? ' drop' : ''), icon(dir ? 'win-files' : 'win-notes'), person(name));
            b.dataset.name = name;
            if (dir) b.vbPath = [...DESK, name];
            desk.append(b);
        }
        for (const k of Object.keys(spots)) if (k.startsWith('f:') && !has(d, k.slice(2))) delete spots[k];
        layout();
        if (focus) icons().find((b) => b.dataset.name === focus)?.focus();
    };
    desk.addEventListener('click', (e) => { const b = e.target.closest('.file'); if (b) open(DESK, b.dataset.name); });
    desk.addEventListener('keydown', (e) => { const b = e.target.closest('.file'); keys(e, DESK, b ? [b.dataset.name] : []); });
    document.addEventListener('keydown', (e) => { if (document.activeElement === document.body && !PHONE.matches) keys(e, DESK, []); });   // Ctrl+V after a click on the empty desk
    draggable(desk, (e) => {
        const b = e.target.closest('button');
        return b && { b, path: b.dataset.name ? DESK : null, names: [b.dataset.name], text: b.textContent.trim() };
    }, (where, thing, e) => {
        if (where === desk) place(thing.b, e);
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
        if (b) { showMenu(e.clientX, e.clientY, b.dataset.name ? itemMenu(DESK, [b.dataset.name]) : [[T('Open', 'Apri'), () => window.openWindow(b.dataset.open)]], b); return; }
        showMenu(e.clientX, e.clientY, [...folderMenu(DESK),
            [T('Tidy up the icons', 'Riordina le icone'), () => { spots = {}; keep(); layout(); }],
            [T('Tidy up the windows', 'Riordina le finestre'), tidy],
            [T('Appearance', 'Aspetto'), () => window.openWindow('win-look')],
            [T('Full screen', 'Schermo intero'), () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())]]);
    });

    addEventListener('vb-files', () => { drawDesk(); files(); });   // saved here or by a command of the terminal
    PHONE.addEventListener('change', layout);
    drawDesk();
    files();
})();
