// public/js/os-account.js — the files of the desktop on the account (api/desktop_files.php), only for whoever turns it on in the File window.
// The page keeps working on `fileSystem` (js/commands.js): this file sends it when it changes and brings in what another device wrote.
// vb_files_acc = {uid, rev, base}: whose files these are and what the server had at the last exchange. vb_files_guest: the files of who is not signed in.
// vb_files_left_<uid>: what had not reached the server when that person left (and the files that never go there).

/** Two items with the same content. When it was changed or deleted from does not count. */
function vfsSame(a, b) {
    if (!a || !b) return !a === !b;
    if (a.type !== b.type || a.content !== b.content || !a.link !== !b.link || a.blob !== b.blob) return false;
    const x = Object.keys(a.children || {}), y = Object.keys(b.children || {});
    return x.length === y.length && x.every((n) => Object.hasOwn(b.children, n) && vfsSame(a.children[n], b.children[n]));
}
/** The tree without the files that stay in this browser (`blob`: brought in from the computer). `only`: just those, with their folders. */
function vfsPart(item, only = false) {
    if (item.type !== 'dir') return !item.blob === !only ? item : null;
    const children = {};
    for (const [n, x] of Object.entries(item.children)) { const k = vfsPart(x, only); if (k && (!only || k.type !== 'dir' || Object.keys(k.children).length)) children[n] = k; }
    return { ...item, children };
}
/** What was changed here (mine) and there (theirs) since `base`, together. Both changed the same file: theirs keeps the name and mine goes beside it; one changed what the other deleted: it stays. */
function vfsMerge(base, mine, theirs) {
    if (vfsSame(mine, theirs) || vfsSame(mine, base)) return theirs;
    if (vfsSame(theirs, base) || !theirs) return mine;
    if (!mine) return theirs;
    if (mine.type !== 'dir' || theirs.type !== 'dir') return null;   // the folder decides, below
    const was = base?.type === 'dir' ? base.children : {}, children = {}, beside = [], get = (d, n) => (Object.hasOwn(d, n) ? d[n] : undefined);
    for (const n of new Set([...Object.keys(theirs.children), ...Object.keys(mine.children)])) {
        const m = get(mine.children, n), t = get(theirs.children, n), r = vfsMerge(get(was, n), m, t);
        if (r) children[n] = r;
        else if (r === null) { children[n] = t; beside.push([n, m]); }
    }
    for (const [n, m] of beside) {
        const dot = n.lastIndexOf('.'), cut = dot > 0 ? dot : n.length;
        let i = 2, name;
        do name = `${n.slice(0, cut)} (${i++})${n.slice(cut)}`; while (Object.hasOwn(children, name));
        children[name] = m;
    }
    return { ...theirs, children };
}
if (typeof module !== 'undefined') module.exports = { vfsSame, vfsPart, vfsMerge };

if (typeof document !== 'undefined') (() => {
    'use strict';
    const line = document.getElementById('files-account');
    if (!line) return;
    const uid = Number(document.body.dataset.uid) || 0, it = window.VBLang?.lang === 'it', T = (en, ita) => (it ? ita : en);
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
    const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
    const EMPTY = { type: 'dir', children: {} }, ACC = 'vb_files_acc', GUEST = 'vb_files_guest', left = (id) => 'vb_files_left_' + id;
    let quiet = false, timer = 0, note = '', on = false;

    const show = (tree) => {   // in place: the terminal and the File window look at the same object
        fileSystem['~'] = tree;
        quiet = true; saveFileSystem(); quiet = false;
    };
    const say = () => {
        const text = document.createElement('span'), b = document.createElement(uid ? 'button' : 'a');
        text.textContent = !uid ? T('These files stay in this browser.', 'Questi file restano in questo browser.')
            : on ? note || T('On your account: you find them on every device.', 'Sul tuo account: li ritrovi su ogni dispositivo.') : note || T('These files stay in this browser.', 'Questi file restano in questo browser.');
        b.textContent = !uid ? T('Log in to keep them on your account', 'Accedi per tenerli sul tuo account') : on ? T('Turn off', 'Disattiva') : T('Keep them on my account', 'Tienili sul mio account');
        if (uid) { b.type = 'button'; b.className = 'link'; b.addEventListener('click', on ? turnOff : turnOn); } else b.href = 'pages/login.php';
        line.replaceChildren(text, ' ', b);
    };
    const tell = (text) => { note = text; say(); };
    const ask = async (body) => {
        const r = await fetch('api/desktop_files.php' + (body ? '' : '?rev=' + (read(ACC)?.rev || 0)), body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        return { status: r.status, ...(await r.json()) };
    };

    /** Whoever was here is gone: their files leave the screen and this browser, except what never reached the server. */
    const leave = (acc) => {
        const mine = fileSystem['~'], unsent = !vfsSame(vfsPart(mine), acc.base), keep = unsent ? mine : vfsPart(mine, true);
        if ((unsent || Object.keys(keep.children).length) && !write(left(acc.uid), { base: unsent ? acc.base : EMPTY, tree: keep })) return;   // no room: better on the screen than lost
        write(ACC, null);
        show(read(GUEST) || structuredClone(defaultFileSystem['~']));
        write(GUEST, null);
    };
    /** What the server has (`d`) comes in; what is only here goes there. */
    const bring = (acc, d) => {
        const theirs = JSON.parse(d.data), merged = vfsMerge(acc.base, fileSystem['~'], theirs);
        write(ACC, { uid, rev: d.rev, base: theirs });
        if (!vfsSame(merged, fileSystem['~'])) show(merged);
    };
    const off = () => { on = false; write(ACC, null); };
    const failed = (r) => tell(r.code === 'too_big' ? T('More than 1 MB: the last changes are only in this browser.', 'Più di 1 MB: le ultime modifiche sono solo in questo browser.')
        : T('Not saved on the account yet: I will try again.', 'Non ancora salvati sull’account: riprovo.'));

    /** Sends what changed. One tab at a time: they share the files and the number of the last exchange. */
    const send = () => (navigator.locks ? navigator.locks.request('vb-files', push) : push());
    async function push() {
        try {
            for (let i = 0; i < 4; i++) {
                const acc = read(ACC);
                if (!acc || acc.uid !== uid) return;
                const tree = structuredClone(vfsPart(fileSystem['~']));
                if (vfsSame(tree, acc.base)) { if (note) tell(''); return; }
                const r = await ask({ action: 'save', rev: acc.rev, data: JSON.stringify(tree) });
                if (r.status === 200) write(ACC, { uid, rev: r.rev, base: tree });
                else if (r.status === 409 && r.on) bring(acc, r);
                else if (r.status === 409) { off(); tell(''); return; }   // turned off on another device: the files stay here
                else { failed(r); return; }
            }
        } catch { failed({}); }
    }
    const later = () => { clearTimeout(timer); timer = setTimeout(send, 1200); };

    async function turnOn() {
        try {
            // the first copy: with nothing on the server it is made from the files that are here
            const r = await ask({ action: 'save', rev: 0, data: JSON.stringify(vfsPart(fileSystem['~'])) });
            if (r.status === 409 && r.on) bring({ base: EMPTY }, r);   // on another device it was on already
            else if (r.status === 200) write(ACC, { uid, rev: r.rev, base: structuredClone(vfsPart(fileSystem['~'])) });
            else { tell(r.code === 'too_big' ? T('Too big: at most 1 MB of text.', 'Troppo grandi: al massimo 1 MB di testo.') : T('That did not work: try again.', 'Non ha funzionato: riprova.')); return; }
            on = true; tell(''); later();
        } catch { tell(T('That did not work: try again.', 'Non ha funzionato: riprova.')); }
    }
    async function turnOff() {
        if (!confirm(T('Delete the copy on the account? The files stay in this browser.', 'Cancellare la copia sull’account? I file restano in questo browser.'))) return;
        try {
            if ((await ask({ action: 'off' })).status !== 200) throw new Error('refused');
            off(); tell('');
        } catch { tell(T('That did not work: try again.', 'Non ha funzionato: riprova.')); }
    }

    /** At the start, and when the page is looked at again: what did the other devices do? */
    async function look() {
        try {
            const d = await ask(), acc = read(ACC);
            if (d.status !== 200 || d.uid !== uid) return;
            if (!d.on) { if (acc) off(); say(); return; }
            on = true;
            if (acc) { if (!d.same) bring(acc, d); }
            else {   // signed in here now: the files of who is not signed in wait apart
                if (!write(GUEST, fileSystem['~'])) return;
                const old = read(left(uid)) || { base: EMPTY, tree: EMPTY };
                fileSystem['~'] = old.tree;
                bring(old, d); show(fileSystem['~']);
                write(left(uid), null);
            }
            say(); send();
        } catch { /* offline: at the next look */ }
    }

    const was = read(ACC);
    if (was && was.uid !== uid) leave(was);   // before the File window draws anything
    say();
    if (!uid) return;
    on = !!read(ACC);
    say();
    look();
    addEventListener('vb-files', () => { if (!quiet && on) later(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); else if (on) { clearTimeout(timer); send(); } });
    addEventListener('online', look);
})();
