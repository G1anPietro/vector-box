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
        if (!data.success) throw new Error(data.error || 'Error');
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
            b.appendChild(el('span', 'dm-preview', (c.last.mine ? VBLang.t('dm_you') + ' ' : '') + (c.last.deleted ? VBLang.t('dm_deleted') : c.last.body.replace(/\s+/g, ' '))));
            b.addEventListener('click', () => openThread(c.user));
            convsEl.appendChild(b);
        }
    }

    async function loadConvs() {
        try { renderConvs((await api('?action=conversations')).conversations); } catch (e) { say(e.message); }
    }

    function messageEl(m) {
        const d = el('div', 'dm-msg ' + (m.mine ? 'mine' : 'theirs'));
        d.dataset.id = m.id;
        d.appendChild(el('span', 'dm-body', m.body));
        const foot = el('span', 'dm-time', vbLocalStamp(m.created_at).slice(5, 16));
        d.appendChild(foot);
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
        loadingOlder = false;
        hasMore = false;
        oldestId = 0;
        layout.classList.add('in-thread');
        withEl.textContent = user.username;
        withEl.className = '';
        say('');
        try {
            const t = await api(`?action=thread&with=${encodeURIComponent(user.id)}`);
            if (gen !== threadGen) return;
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
            else text.focus();
            loadConvs();
            updateCount();
            requestAnimationFrame(fillIfShort);
        } catch (e) { if (gen === threadGen) say(e.message); }
    }

    async function send() {
        const body = text.value.trim();
        if (!body || !current) return;
        try {
            const r = await api('', { action: 'send', to: current.id, body });
            text.value = '';
            addMessage(r.message);
            threadEl.scrollTop = threadEl.scrollHeight;
            say('');
            loadConvs();
        } catch (e) { say(e.message); }
    }

    async function poll() {
        clearTimeout(pollTimer);
        if (isOpen()) {
            try {
                const gen = threadGen;
                const r = await api(`?action=since&after=${lastId}${current ? `&with=${current.id}` : ''}`);
                if (r.messages.length) {
                    const forThread = r.messages.filter((m) => current && (m.from === current.id || m.to === current.id));
                    const known = knownIds();
                    const fresh = forThread.filter((m) => !known.has(m.id));   // my own come back too
                    fresh.forEach(addMessage);
                    r.messages.forEach((m) => { lastId = Math.max(lastId, m.id); });
                    if (fresh.length) {
                        threadEl.scrollTop = threadEl.scrollHeight;
                        // mark what we just saw as read
                        if (fresh.some((m) => !m.mine)) await api(`?action=thread&with=${current.id}`).catch(() => {});
                    }
                    loadConvs();
                    updateCount();
                }
                if (r.deleted && gen === threadGen) {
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
    $('dm-back').addEventListener('click', () => { layout.classList.remove('in-thread'); current = null; threadGen++; loadConvs(); });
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
    $('dm-options-btn').addEventListener('click', () => { loadBlocks(); dlg.showModal(); });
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
