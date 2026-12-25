// public/js/dm.js
// PRIVATE_MSG window: conversations on the left, the open thread on the right.
// Polls for new messages only while the window is open. All user text goes in with textContent.
document.addEventListener('DOMContentLoaded', () => {
    const win = document.getElementById('win-dm');
    if (!win) return; // not logged in: the window is not rendered

    const $ = (id) => document.getElementById(id);
    const layout = win.querySelector('.dm-layout');
    const convsEl = $('dm-convs');
    const threadEl = $('dm-thread');
    const withEl = $('dm-with');
    const blockBtn = $('dm-block');
    const form = $('dm-form');
    const text = $('dm-text');
    const note = $('dm-note');
    const search = $('dm-search');
    const results = $('dm-search-results');

    let current = null;   // { id, username }
    let writingTo = null; // id of the person the text in the field is for
    const drafts = new Map();   // id -> what was being written to them
    // Older pages of the open conversation: loaded by themselves when scrolling up
    let threadGen = 0;    // bumped on every openThread(): late answers for another conversation are dropped
    let oldestId = 0;
    let hasMore = false;
    let loadingOlder = false;
    let topEl = null;     // sentinel at the top of #dm-thread: "loading..." / "start of the conversation"
    let lastId = 0;       // the poll's cursor: set by the first list of conversations, then moved ONLY by poll() (a message of the other person may sit just before mine)
    let seeded = false;
    let pollTimer = null;
    let searchTimer = null;

    const el = (tag, cls, txt) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined) e.textContent = txt;
        return e;
    };
    const isOpen = () => win.getClientRects().length > 0 && !document.hidden;   // really on the screen: what nobody sees must not become "read"
    const updateCount = () => { if (window.vbDmUnread) window.vbDmUnread(); };    // the number in the bar (js/scrivania.js)
    const say = (msg) => { note.textContent = msg || ''; };

    async function api(query, body) {
        const opts = { credentials: 'same-origin', cache: 'no-store' };
        if (body) {
            opts.method = 'POST';
            opts.headers = { 'Content-Type': 'application/json' };
            opts.body = JSON.stringify(body);
        }
        const res = await fetch('api/dm.php' + (query || ''), opts);
        const data = await res.json().catch(() => ({ success: false, error: 'Bad response' }));
        if (!data.success) throw Object.assign(new Error(window.vbRefusal(data)), { code: data.code });
        return data;
    }

    function renderConvs(list) {
        convsEl.replaceChildren();
        if (!seeded) for (const c of list) lastId = Math.max(lastId, c.last.id);
        seeded = true;
        if (!list.length) {
            convsEl.appendChild(el('p', 'term-muted', VBLang.t('dm_none')));
            return;
        }
        for (const c of list) {
            const b = el('button', 'dm-item' + (current && current.id === c.user.id ? ' active' : ''));
            if (c.unread) b.appendChild(el('span', 'dm-unread', String(c.unread)));
            b.appendChild(el('span', 'dm-name', c.user.username + (c.blocked ? ` (${VBLang.t('dm_blocked')})` : '')));
            b.appendChild(el('span', 'dm-preview', (c.last.mine ? VBLang.t('dm_you') + ' ' : '') + (c.last.deleted ? VBLang.t('dm_deleted') : c.last.enc ? VBLang.t('dm_sealed') : c.last.body.replace(/\s+/g, ' '))));
            b.addEventListener('click', () => openThread(c.user));
            convsEl.appendChild(b);
        }
    }

    async function loadConvs() {
        try { renderConvs((await api('?action=conversations')).conversations); } catch (e) { say(e.message); }
    }

    // ---- end-to-end encryption: when to use it (how is in js/dm-cifra.js) ----
    const F = window.DmCifra;
    let ctx = null;       // the open conversation: what the server says of the two keys, and what this browser remembers. null while it loads: nothing can be sent
    let keep = null;      // the memory of this browser for this account
    const recall = async (k) => { try { return await keep.get(k); } catch (e) { return undefined; } };
    const REFUSED = ['needs_encryption', 'encryption_off', 'key_changed'];

    async function loadCtx(user, me, enc) {
        keep = keep || F.store(me);
        const c = { me, user, enc, pairs: new Map(), pin: await recall('pin:' + user.id), priv: enc.me && await recall('key:' + enc.me.pub) };
        const both = !!(enc.me && enc.me.active && enc.other && enc.other.active);
        // the first time the keys seen are taken as good (the safety number is there to check them); from then on another one is a change to warn about
        if (!c.pin && enc.other && (both || enc.had)) c.pin = { pubs: Object.values(enc.pubs), current: enc.other.pub };
        if (both) {
            delete c.pin.plainOk;
            c.mode = c.pin.current !== enc.other.pub ? 'changed' : c.priv ? 'sealed' : 'locked';
        } else c.mode = c.pin && !c.pin.plainOk ? 'stopped' : 'plain';   // once encrypted, it goes back to readable only if the person says so
        if (c.pin) await savePin(c).catch(() => {});
        return c;
    }
    const savePin = (c) => keep.set('pin:' + c.user.id, c.pin);

    /** The key between one of my public keys and one of theirs; null when the private half is not in this browser. */
    async function pairOf(c, mine, theirs) {
        const k = mine + theirs;
        if (!c.pairs.has(k)) {
            const priv = await recall('key:' + mine);
            c.pairs.set(k, priv ? await F.pairKey(priv, { id: c.me, pub: mine }, { id: c.user.id, pub: theirs }) : null);
        }
        return c.pairs.get(k);
    }

    /** Puts the text in the place of what is sealed, or says why it does not open. */
    async function openAll(c, messages) {
        for (const m of messages) {
            if (!m.enc || m.deleted) continue;
            m.mine = m.from === c.me;   // the sender is sealed with the text; "mine" is only the word of the server
            const [mine, theirs] = (m.mine ? m.enc : [...m.enc].reverse()).map((id) => c.enc.pubs[id]);
            m.odd = !(c.pin && c.pin.pubs.includes(theirs));
            try {
                const key = await pairOf(c, mine, theirs);
                m.body = key ? await F.decrypt(key, m.from, m.to, m.body) : VBLang.t(c.enc.me && mine === c.enc.me.pub ? 'dm_need_phrase' : 'dm_lost_key');
                m.shut = !key;
            } catch (e) { m.body = VBLang.t('dm_broken'); m.shut = true; }
        }
    }

    const button = (txt, cls, onClick) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', onClick); return b; };

    /** The field for the recovery phrase; `done` when the key is in this browser. */
    function phraseForm(done) {
        const f = el('form', 'dm-phrase'), label = el('label', '', VBLang.t('dm_phrase')), input = el('input'), out = el('p');
        input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'characters');
        label.appendChild(input);
        out.setAttribute('role', 'alert');
        const go = el('button', 'btn', VBLang.t('dm_phrase_go'));
        go.type = 'submit';
        f.append(label, go, out);
        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            go.disabled = true;
            out.textContent = VBLang.t('dm_wait');
            try {
                const { me, key } = await api('?action=my_key');
                const priv = await F.unwrap(me, key.pub, key.wrapped, input.value).catch(() => { throw new Error(VBLang.t('dm_wrong_phrase')); });
                keep = keep || F.store(me);
                await keep.set('key:' + key.pub, priv);
                done();
            } catch (err) { out.textContent = err.message; go.disabled = false; }
        });
        return f;
    }

    /** The line that says whether the conversation is encrypted, and the warning when it cannot go on by itself. */
    function showMode(c) {
        const state = $('dm-state'), alertEl = $('dm-alert'), u = c.user.username, onlyOne = c.enc.me && c.enc.me.active ? 'dm_they_off' : c.enc.other && c.enc.other.active ? 'dm_you_off' : 'dm_none_on';
        const sealed = c.mode !== 'plain' && c.mode !== 'stopped';
        state.hidden = false;
        state.open = c.mode === 'changed';
        state.classList.toggle('on', c.mode === 'sealed');
        state.querySelector('summary').textContent = VBLang.t(c.mode === 'sealed' ? 'dm_state_on' : sealed ? 'dm_state_wait' : 'dm_state_off');
        state.querySelector('p').textContent = VBLang.t(sealed ? 'dm_number' : onlyOne, { u });
        $('dm-number').textContent = '';
        if (sealed) {
            F.fingerprint({ id: c.me, pub: c.enc.me.pub }, { id: c.user.id, pub: c.enc.other.pub }).then((n) => { if (ctx === c) $('dm-number').textContent = n; }).catch(() => {});
        }
        alertEl.replaceChildren();
        alertEl.hidden = c.mode === 'plain' || c.mode === 'sealed';
        const again = async () => { await savePin(c); openThread(c.user); };
        if (!alertEl.hidden) alertEl.append(el('p', '', VBLang.t('dm_why_' + c.mode, { u })));
        if (c.mode === 'changed') alertEl.append(button(VBLang.t('dm_accept'), 'btn', () => { c.pin.current = c.enc.other.pub; c.pin.pubs = Object.values(c.enc.pubs); again(); }));
        if (c.mode === 'locked') alertEl.append(phraseForm(() => openThread(c.user)));
        if (c.mode === 'stopped') alertEl.append(button(VBLang.t('dm_plain'), 'btn', () => { c.pin.plainOk = true; again(); }));
    }

    function messageEl(m) {
        const d = el('div', 'dm-msg ' + (m.mine ? 'mine' : 'theirs'));
        d.dataset.id = m.id;
        d.appendChild(el('span', 'dm-body', m.body)).translate = false;
        const foot = el('span', 'dm-time', vbLocalStamp(m.created_at).slice(5, 16));
        d.appendChild(foot);
        if (m.shut) d.classList.add('shut');
        if (m.odd) foot.appendChild(el('span', 'dm-odd', VBLang.t('dm_odd')));
        if (ctx && ctx.pin && !m.enc && !m.deleted) foot.appendChild(el('span', 'dm-open', VBLang.t('dm_open')));   // whoever holds the server could write one of these
        if (m.deleted) markDeleted(d);
        else if (m.mine) {
            const x = el('button', 'dm-del', '×');
            x.type = 'button';
            x.title = VBLang.t('dm_delete');
            x.setAttribute('aria-label', x.title);
            x.addEventListener('click', async () => {
                if (!confirm(VBLang.t('dm_confirm_delete'))) return;
                try { await api('', { action: 'delete', id: m.id }); markDeleted(d); loadConvs(); } catch (e) { say(e.message); }
            });
            foot.appendChild(x);
        }
        return d;
    }

    function markDeleted(d) {
        d.classList.add('deleted');
        d.querySelector('.dm-body').textContent = VBLang.t('dm_deleted');
        d.querySelector('.dm-del')?.remove();
    }

    /** "Seen" under the last of my messages that the other person has read. */
    function showSeen(id) {
        threadEl.querySelector('.dm-seen')?.remove();
        const last = [...threadEl.querySelectorAll('.dm-msg.mine')].filter((x) => +x.dataset.id <= id).pop();
        if (last) last.querySelector('.dm-time').append(el('span', 'dm-seen', VBLang.t('dm_seen')));
    }

    function addMessage(m) {
        if (knownIds().has(m.id)) return;   // the answer to "send" and the poll may both bring it
        const later = [...threadEl.querySelectorAll('.dm-msg')].find((x) => +x.dataset.id > m.id);   // written before one I already see
        threadEl.insertBefore(messageEl(m), later || null);
    }

    const knownIds = () => new Set([...threadEl.querySelectorAll('.dm-msg')].map((x) => +x.dataset.id));

    function setTop(state) {
        if (!topEl) return;
        topEl.className = 'dm-top' + (state === 'loading' ? ' loading' : '');
        topEl.textContent = state === 'loading' ? VBLang.t('dm_loading') : state === 'start' ? VBLang.t('dm_start') : '';
    }

    /** Loads the 50 messages before the oldest one shown and puts them on top, keeping the view still. */
    async function loadOlder() {
        if (loadingOlder || !hasMore || !current || !oldestId) return;
        loadingOlder = true;
        const gen = threadGen;
        setTop('loading');
        try {
            const r = await api(`?action=thread&with=${encodeURIComponent(current.id)}&before=${oldestId}`);
            await openAll(ctx, r.messages);
            if (gen !== threadGen) return;            // another conversation was opened meanwhile
            const known = knownIds();
            const frag = document.createDocumentFragment();
            r.messages.filter((m) => !known.has(m.id)).forEach((m) => frag.appendChild(messageEl(m)));
            if (r.messages.length) oldestId = Math.min(oldestId, ...r.messages.map((m) => m.id));
            const before = threadEl.scrollHeight;
            topEl.after(frag);
            threadEl.scrollTop += threadEl.scrollHeight - before;   // the message being read stays put
            hasMore = !!r.more && r.messages.length > 0;
            setTop(hasMore ? '' : 'start');
        } catch (e) {
            if (gen === threadGen) setTop('');          // try again on the next scroll, no retry loop
        } finally {
            if (gen === threadGen) loadingOlder = false;
        }
        if (gen === threadGen) fillIfShort();
    }

    // A page that doesn't fill the box can't be scrolled: keep loading until it can (or the start is reached)
    function fillIfShort() {
        if (hasMore && !loadingOlder && threadEl.scrollHeight <= threadEl.clientHeight + 4) loadOlder();
    }

    threadEl.addEventListener('scroll', () => {
        if (threadEl.scrollTop < 200) loadOlder();
    }, { passive: true });

    async function openThread(user) {
        current = user;
        const gen = ++threadGen;
        ctx = null;
        loadingOlder = false;
        hasMore = false;
        oldestId = 0;
        layout.classList.add('in-thread');
        withEl.textContent = user.username;
        withEl.className = '';
        say('');
        if (writingTo !== user.id) {
            drafts.set(writingTo, text.value);
            text.value = drafts.get(user.id) || '';
            writingTo = user.id;
        }
        try {
            const t = await api(`?action=thread&with=${encodeURIComponent(user.id)}`);
            const c = await loadCtx(user, t.me, t.enc);
            await openAll(c, t.messages);
            if (gen !== threadGen) return;
            ctx = c;
            showMode(c);
            topEl = el('div', 'dm-top');
            threadEl.replaceChildren(topEl);
            t.messages.forEach(addMessage);
            showSeen(Math.max(0, ...t.messages.filter((m) => m.mine && m.read).map((m) => m.id)));
            oldestId = t.messages.length ? Math.min(...t.messages.map((m) => m.id)) : 0;
            hasMore = !!t.more && t.messages.length > 0;
            setTop(hasMore || !t.messages.length ? '' : 'start');
            threadEl.scrollTop = threadEl.scrollHeight;
            blockBtn.classList.remove('hidden');
            blockBtn.textContent = t.blocked ? VBLang.t('dm_unblock') : VBLang.t('dm_block');
            blockBtn.dataset.blocked = t.blocked ? '1' : '';
            form.classList.toggle('hidden', !t.can_send);
            if (!t.can_send) say(t.blocked ? VBLang.t('dm_you_blocked') : VBLang.t('dm_cannot'));
            else (ctx.mode === 'locked' ? $('dm-alert').querySelector('input') : text).focus();
            loadConvs();
            updateCount();
            requestAnimationFrame(fillIfShort);
        } catch (e) {
            if (gen !== threadGen) return;
            say(e.message);
            if (e.code) current = null;   // it is not there any more
            else setTimeout(() => { if (gen === threadGen) openThread(user); }, 5000);   // offline: nothing can be sent until it is read again
        }
    }

    let sending = false;
    async function send() {
        const body = text.value.trim(), c = ctx;
        if (!body || !current || sending) return;
        if (!c) { say(VBLang.t('dm_wait')); return; }
        if (c.mode !== 'plain' && c.mode !== 'sealed') { say(VBLang.t('dm_stop')); return; }   // never readable without the person knowing
        sending = true;
        try {
            const msg = { action: 'send', to: c.user.id, body };
            if (c.mode === 'sealed') {
                const key = await pairOf(c, c.enc.me.pub, c.enc.other.pub);
                Object.assign(msg, { body: await F.encrypt(key, c.me, c.user.id, body), from_key: c.enc.me.id, to_key: c.enc.other.id });
            }
            const r = await api('', msg);
            if (writingTo !== c.user.id) drafts.delete(c.user.id);   // another conversation was opened meanwhile
            else if (text.value.trim() === body) text.value = '';
            if (ctx === c) {
                addMessage({ ...r.message, body });
                threadEl.scrollTop = threadEl.scrollHeight;
                say('');
            }
            loadConvs();
        } catch (e) {
            if (REFUSED.includes(e.code) && ctx === c) await openThread(c.user);   // somebody switched it on, off, or changed key: show how things are now
            say(REFUSED.includes(e.code) ? VBLang.t('dm_refused') : e.message);
        } finally { sending = false; }
    }

    async function poll() {
        clearTimeout(pollTimer);
        if (isOpen()) {
            try {
                const gen = threadGen;
                const r = await api(`?action=since&after=${lastId}${current ? `&with=${current.id}` : ''}`);
                const settled = () => gen === threadGen && (!current || ctx);   // while a conversation is loading nothing is taken (nor the cursor moved): the next round brings the same messages
                if (!settled()) { /* next round */ }
                else if (current && r.enc_state !== ctx.enc.state) {   // a key or the encryption changed: read it all again
                    r.messages.forEach((m) => { lastId = Math.max(lastId, m.id); });
                    await openThread(current);
                } else if (r.messages.length) {
                    const forThread = r.messages.filter((m) => current && (m.from === current.id || m.to === current.id));
                    const known = knownIds();
                    const fresh = forThread.filter((m) => !known.has(m.id));   // my own come back too
                    await openAll(ctx, fresh);
                    if (settled()) {
                        fresh.forEach(addMessage);
                        r.messages.forEach((m) => { lastId = Math.max(lastId, m.id); });
                    }
                    if (fresh.length && settled()) {
                        threadEl.scrollTop = threadEl.scrollHeight;
                        // mark what we just saw as read
                        if (fresh.some((m) => !m.mine)) await api(`?action=thread&with=${current.id}`).catch(() => {});
                    }
                    loadConvs();
                    updateCount();
                }
                if (r.deleted && settled()) {
                    r.deleted.forEach((id) => { const d = threadEl.querySelector(`.dm-msg[data-id="${id}"]:not(.deleted)`); if (d) markDeleted(d); });
                    showSeen(r.seen);
                }
            } catch (e) { /* offline: try again later */ }
        }
        pollTimer = setTimeout(poll, isOpen() ? 4000 : 15000);
    }

    form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
    text.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    });
    $('dm-back').addEventListener('click', () => { layout.classList.remove('in-thread'); current = ctx = null; threadGen++; loadConvs(); });
    blockBtn.addEventListener('click', async () => {
        if (!current) return;
        const blocked = blockBtn.dataset.blocked === '1';
        if (!blocked && !confirm(VBLang.t('dm_confirm_block', { u: current.username }))) return;
        try {
            await api('', { action: blocked ? 'unblock' : 'block', user_id: current.id });
            openThread(current);
        } catch (e) { say(e.message); }
    });

    // The options: who I blocked, with the way back
    const dlg = $('dm-options');
    async function loadBlocks() {
        const list = $('dm-blocked');
        try {
            const { users } = await api('?action=blocks');
            list.replaceChildren(...users.map((u) => {
                const li = el('li', '', u.username), b = el('button', 'btn quiet', VBLang.t('dm_unblock'));
                b.type = 'button';
                b.setAttribute('aria-label', `${b.textContent}: ${u.username}`);
                b.addEventListener('click', async () => {
                    try { await api('', { action: 'unblock', user_id: u.id }); } catch (e) { b.textContent = e.message; return; }
                    loadBlocks();
                    loadConvs();
                    if (current && current.id === u.id) openThread(current);
                });
                li.appendChild(b);
                return li;
            }));
            if (!users.length) list.replaceChildren(el('li', '', VBLang.t('dm_noblocks')));
        } catch (e) { list.replaceChildren(el('li', '', e.message)); }
    }

    // The encryption: on, off, the phrase on a new device, new keys for who lost the phrase
    const encBox = $('dm-enc');
    const show = (...parts) => encBox.replaceChildren(...parts.map((p) => typeof p === 'string' ? el('p', '', p) : p));
    const changed = () => { loadEnc(); if (current) openThread(current); };
    async function loadEnc() {
        if (!window.crypto || !crypto.subtle) return show(VBLang.t('dm_enc_none'));
        try {
            const { me, key } = await api('?action=my_key');
            keep = keep || F.store(me);
            const set = (on) => async () => { try { await api('', { action: 'enc', on }); changed(); } catch (e) { show(e.message); } };
            const fresh = button(VBLang.t('dm_enc_new'), 'btn quiet', () => { if (confirm(VBLang.t('dm_enc_new_sure'))) makeKeys(me, key.id); });
            if (!key) show(VBLang.t('dm_enc_is_off'), button(VBLang.t('dm_enc_on'), 'btn', () => makeKeys(me, null)));
            else if (!key.active) show(VBLang.t('dm_enc_is_off'), button(VBLang.t('dm_enc_on'), 'btn', set(true)));
            else {
                const here = await recall('key:' + key.pub);
                show(VBLang.t(here ? 'dm_enc_is_on' : 'dm_enc_locked'), ...(here ? [] : [phraseForm(changed)]),
                    button(VBLang.t('dm_enc_stop'), 'btn quiet', () => { if (confirm(VBLang.t('dm_enc_stop_sure'))) set(false)(); }), fresh);
            }
        } catch (e) { show(e.message); }
    }
    async function makeKeys(me, replace) {
        show(VBLang.t('dm_wait'));
        try {
            const phrase = F.newPhrase(), k = await F.newKeys(me, phrase);
            const saved = el('input'), label = el('label', 'dm-saved'), out = el('p');
            saved.type = 'checkbox';
            label.append(saved, el('span', '', VBLang.t('dm_phrase_saved')));
            out.setAttribute('role', 'alert');
            const go = button(VBLang.t('dm_enc_finish'), 'btn', async () => {
                go.disabled = true;
                try {
                    await keep.set('key:' + k.pub, k.priv);   // first here: a key nobody can use must not be switched on
                    await api('', { action: 'key', public: k.pub, wrapped: k.wrapped, replace });
                    changed();
                } catch (e) { out.textContent = e.message; }
            });
            go.disabled = true;
            saved.addEventListener('change', () => { go.disabled = !saved.checked; });
            show(VBLang.t('dm_phrase_new'), el('output', 'dm-number', phrase), label, go, out);
        } catch (e) { show(e.message); }
    }

    $('dm-options-btn').addEventListener('click', () => { loadBlocks(); loadEnc(); dlg.showModal(); });
    dlg.addEventListener('close', () => encBox.replaceChildren());   // the phrase does not stay in the page
    $('dm-options-close').addEventListener('click', () => dlg.close());

    search.addEventListener('input', () => {
        clearTimeout(searchTimer);
        const q = search.value.trim();
        if (!q) { results.replaceChildren(); return; }
        searchTimer = setTimeout(async () => {
            try {
                const r = await api(`?action=users&q=${encodeURIComponent(q)}`);
                results.replaceChildren();
                if (!r.users.length) results.appendChild(el('div', 'term-muted dm-item', VBLang.t('dm_nouser')));
                for (const u of r.users) {
                    const b = el('button', 'dm-item', u.username);
                    b.addEventListener('click', () => { search.value = ''; results.replaceChildren(); openThread(u); });
                    results.appendChild(b);
                }
            } catch (e) { say(e.message); }
        }, 250);
    });

    // Load when the window opens or the tab comes back (dragging also changes `style`: react only to closed -> open)
    let wasOpen = isOpen();
    const watch = () => {
        const open = isOpen();
        if (open && !wasOpen) { loadConvs(); poll(); }
        wasOpen = open;
        if (dlg.open && !win.getClientRects().length) dlg.close();   // "back" on a phone: a dialog left behind would lock the page
    };
    new MutationObserver(watch).observe(win, { attributes: true, attributeFilter: ['class', 'style'] });
    document.addEventListener('visibilitychange', watch);
    if (isOpen()) loadConvs();
    poll();
});
