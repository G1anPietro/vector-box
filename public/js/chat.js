// public/js/chat.js — pages/chat.php: the public rooms, the private messages and the groups in one app. A list on the left with two tabs (people, public rooms), one open conversation on the right.
// Rooms: api/get_feed.php, the live stream (the Node hub or api/uplink_stream.php), api/uplink_send.php. People: api/dm.php, sealed by js/dm-cifra.js when both switch it on.
// Groups: api/groups.php, asked every few seconds with the private messages and never through the stream; here a group is a room called "g:<id>", so messages, polls, reactions and quotes are the same code.
// The page asks nothing of the desktop: every address comes from <body data-base>. User text goes in with textContent only.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const T = (k, v) => VBLang.t(k, v);
    const BASE = document.body.dataset.base || '', API = BASE + 'api/';
    const IN = document.body.dataset.in === '1';
    const cx = $('cx'), log = $('cx-log'), text = $('cx-text'), form = $('cx-form'), note = $('dm-note'), menu = $('cx-menu');
    const wide = () => matchMedia('(min-width: 769px)').matches;
    const el = (tag, cls, txt) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined) e.textContent = txt;
        return e;
    };
    const button = (txt, cls, onClick) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', onClick); return b; };
    const S = { isAdmin: false, loggedIn: false, username: '' };

    /** Asks an endpoint of the site (a path under api/) and gives back its JSON, whatever the status. */
    const ask = async (path, body) => {
        const opts = { credentials: 'same-origin', cache: 'no-store' };
        if (body) Object.assign(opts, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });   // csrf.js adds X-CSRF-Token
        const res = await fetch(API + path, opts);
        return res.json().catch(() => ({ success: false, error: 'Server returned non-JSON response.' }));
    };
    const dm = async (query, body) => {
        const data = await ask('dm.php' + (query || ''), body);
        if (!data.success) throw Object.assign(new Error(window.vbRefusal(data)), { code: data.code });
        return data;
    };

    // ---- what is open: { kind: 'room', id } | { kind: 'group', id: 'g:<id>' } | { kind: 'dm', user: { id, username } } | null ----
    let conv = null;
    const keyOf = (c) => c.kind === 'dm' ? 'd:' + c.user.id : 'r:' + c.id;
    const drafts = new Map();   // key -> what was being written there
    const activeRoom = () => conv && conv.kind !== 'dm' ? conv.id : null;
    const isGroup = (id) => String(id).startsWith('g:'), gid = (id) => Number(String(id).slice(2));
    const cur = () => conv && conv.kind === 'dm' ? conv.user : null;
    /** On the screen for real: what nobody sees must not become "read". */
    const convVisible = () => !document.hidden && $('cx-open').getClientRects().length > 0;

    // ---- the log: day lines, messages grouped by author, the view that stays where it was ----
    let tail = { a: null, d: null };
    let topEl = null;   // "loading older..." / "start of the conversation" (private messages)
    const clearLog = () => { log.replaceChildren(); tail = { a: null, d: null }; };
    const localDay = (m) => m.date && vbLocalStamp(`${m.date} ${m.created_at}`).slice(0, 10);
    const dayLabel = (d) => d === vbLocalStamp(new Date().toISOString()).slice(0, 10) ? T('today') : d;
    const hm = (utc) => vbLocalStamp(utc).slice(11, 16);
    /** Puts one row at the end. `author` groups what one person wrote in a row; null (a notice) breaks the group. */
    const addRow = (node, author, day) => {
        if (day && day !== tail.d) {
            const s = el('div', 'cx-day', dayLabel(day));
            s.dataset.date = day;
            log.append(s);
            tail.a = null;
        }
        node.classList.toggle('cont', !!author && author === tail.a);
        tail = { a: author, d: day || tail.d };
        log.append(node);
    };
    const atBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 150;
    const toBottom = () => requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    /** Draws everything again. keep: the view stays on what it showed (older pages came in, a message went); else it goes to the end. */
    const paint = (items, view, keep) => {
        const fromEnd = log.scrollHeight - log.scrollTop;
        clearLog();
        if (topEl) log.append(topEl);
        items.forEach((m) => addRow(view.make(m), view.who(m), view.day(m)));
        if (keep) log.scrollTop = log.scrollHeight - fromEnd; else toBottom();
    };

    // The database writes UTC; the day lines and the times are the reader's own (vbLocalStamp). Links are made of text nodes: no innerHTML.
    const appendTextWithLinks = (container, str) => {
        const re = /https?:\/\/[^\s]+/g;
        str = String(str);
        let last = 0, match;
        while ((match = re.exec(str)) !== null) {
            if (match.index > last) container.append(document.createTextNode(str.slice(last, match.index)));
            const a = el('a', 'cx-link', match[0]);
            a.href = match[0]; a.target = '_blank'; a.rel = 'noopener noreferrer';
            container.append(a);
            last = match.index + match[0].length;
        }
        if (last < str.length) container.append(document.createTextNode(str.slice(last)));
    };

    // ---- the person, the rooms, the sidebar ----
    let rooms = [];
    const unread = {};      // room id -> messages that came while another conversation was open
    let groups = [];        // my groups (api/groups.php?action=list)
    let convList = [];      // the conversations with people (api/dm.php?action=conversations)
    let found = null;       // the people the search box found, null = no search
    let needle = '';
    const known = new Map();   // lower-case name -> { id, username }, for #dm/<name>
    const roomName = (id) => { const r = rooms.find((x) => x.id === id); return r ? r.name : id; };

    const row = (cls, av, name, prev, meta, badge, current, onClick, said = false) => {   // said: the second line was written by a person, it is not translated
        const b = el('button', 'cx-item' + (cls ? ' ' + cls : ''));
        b.type = 'button';
        if (current) b.setAttribute('aria-current', 'true');
        const t = el('span', 'cx-text');
        const who = el('span', 'cx-name', name);
        who.translate = false;   // names are written by people
        t.append(who);
        if (prev) { const p = el('span', 'cx-prev', prev); p.translate = !said; t.append(p); }
        const pic = el('span', 'cx-av');
        pic.append(av);
        b.append(pic, t);
        if (meta || badge) {
            const m = el('span', 'cx-meta');
            if (meta) m.append(el('span', 'cx-when', meta));
            if (badge) { m.append(el('b', 'unread-badge', String(badge))); b.setAttribute('aria-label', `${name}: ${T('cx_unread', { n: badge })}`); }
            b.append(m);
        }
        b.addEventListener('click', onClick);
        return b;
    };
    const stamp = (utc) => { const d = vbLocalStamp(utc); return d.slice(0, 10) === vbLocalStamp(new Date().toISOString()).slice(0, 10) ? d.slice(11, 16) : d.slice(5, 10); };

    const renderRooms = () => {
        $('cx-rooms').replaceChildren(...rooms.map((r) => row('room', '#', r.name, Number(r.is_private) === 1 && !S.isAdmin ? T('cx_ro') : '', '',
            r.id === activeRoom() ? 0 : unread[r.id] || 0, r.id === activeRoom(), () => go('#room/' + encodeURIComponent(r.id)))));
        renderTabs();
    };
    /** The numbers on the two tabs: what waits in the other list must be seen from this one. */
    const renderTabs = () => {
        const set = (id, n) => {
            const b = $(id).querySelector('b');
            b.hidden = !n;
            b.textContent = n > 99 ? '99+' : String(n);
            if (n) $(id).setAttribute('aria-label', `${$(id).querySelector('span').textContent}: ${T('cx_unread', { n })}`); else $(id).removeAttribute('aria-label');
        };
        set('cx-tab-rooms', rooms.reduce((s, r) => s + (r.id === activeRoom() ? 0 : unread[r.id] || 0), 0));
        set('cx-tab-people', convList.reduce((s, c) => s + (cur() && cur().id === c.user.id ? 0 : c.unread), 0) + groups.reduce((s, g) => s + ('g:' + g.id === activeRoom() ? 0 : g.unread), 0));
    };
    const renderPeople = () => {
        const box = $('cx-people');
        if (!box) return;
        renderTabs();
        const q = needle.toLowerCase(), mine = groups.filter((g) => !q || g.name.toLowerCase().includes(q));
        const list = [...(found || convList.map((c) => c.user)).map((user) => ({ user, at: found ? '' : convList.find((c) => c.user.id === user.id).last.created_at })), ...mine.map((group) => ({ group, at: group.at }))];
        if (!found) list.sort((a, b) => b.at.localeCompare(a.at));   // people and groups together, the last to write first
        if (!list.length) { box.replaceChildren(el('p', 'cx-none', T(found ? 'dm_nouser' : 'dm_none'))); return; }
        box.replaceChildren(...list.map(({ user: u, group: g }) => {
            if (g) {
                const last = g.added_by ? T('gr_added', { u: g.added_by }) : g.last ? `${g.last.mine ? T('dm_you') : g.last.username + ':'} ${g.last.body.replace(/\s+/g, ' ')}` : T('gr_empty');
                return row('group', $('cx-gicon').content.cloneNode(true), g.name, last, stamp(g.at), 'g:' + g.id === activeRoom() ? 0 : g.unread, 'g:' + g.id === activeRoom(), () => { $('cx-search').value = ''; setSearch(''); go('#group/' + g.id); }, !g.added_by && !!g.last);
            }
            const c = found ? null : convList.find((x) => x.user.id === u.id);
            const prev = c ? (c.last.mine ? T('dm_you') + ' ' : '') + (c.last.deleted ? T('dm_deleted') : c.last.enc ? T('dm_sealed') : c.last.body.replace(/\s+/g, ' ')) : '';
            return row('', u.username.charAt(0).toUpperCase(), u.username + (c && c.blocked ? ` (${T('dm_blocked')})` : ''), prev, c ? stamp(c.last.created_at) : '',
                c ? c.unread : 0, !!cur() && cur().id === u.id, () => { $('cx-search').value = ''; setSearch(''); go('#dm/' + encodeURIComponent(u.username)); }, !!c && !c.last.deleted && !c.last.enc);
        }));
    };

    // ---- the session, the rooms ----
    let chatHub = null;   // { url, token, cookie } from check_session.php, null = PHP stream only
    const checkSession = async () => {
        try {
            const data = await ask('check_session.php');
            S.isAdmin = data.is_admin === 1; S.loggedIn = !!data.logged_in; S.username = data.username || '';
            // cookie: true = same-origin hub, the token travels in an HttpOnly cookie (not in the URL)
            chatHub = data.chat_stream && data.chat_stream.url && (data.chat_stream.token || data.chat_stream.cookie) ? data.chat_stream : null;
        } catch (err) { console.error('Error checking session:', err); }
    };
    const fetchRooms = async () => {
        try {
            const data = await ask('rooms.php');
            if (data.success) { rooms = data.rooms; renderRooms(); }
        } catch (err) { /* the list stays as it was */ }
    };

    // ---- rooms: messages, quotes, polls, reactions ----
    const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🎉'];   // the same list as in api/chat_lib.php
    const roomStates = {};
    const getRoomState = (id) => roomStates[id] || (roomStates[id] = { messages: [], oldestId: 0, latestId: 0, rev: 0, hasMore: true, isInitialized: false });
    let streamResumeId = 0;   // newest message id known before the stream starts
    let isSubmitting = false, isLoadingHistory = false;
    let replyTo = null;       // the message being answered: { id, username, message }

    const mayWrite = (roomId) => {
        const room = rooms.find((r) => r.id === roomId);
        return S.isAdmin || !(roomId === 'announcements' || roomId === 'news' || (room && Number(room.is_private) === 1));
    };
    const mayReact = (roomId) => S.loggedIn && mayWrite(roomId);

    const mentionsMe = (data) => {
        const me = S.username;
        if (!me || !data || !data.message || data.username === me) return false;
        return new RegExp(`(^|[^\\w@])@${me.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').test(data.message);
    };
    const baseTitle = document.title;
    let unseenMentions = 0;
    const updateTitle = () => { document.title = unseenMentions > 0 ? `(${unseenMentions}) ${baseTitle}` : baseTitle; };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { unseenMentions = 0; updateTitle(); } });
    const notifyMention = (data) => {   // only NEW live messages, never history
        if (!document.hidden) return;
        unseenMentions++;
        updateTitle();
        if ('Notification' in window && Notification.permission === 'granted') {
            try {
                const n = new Notification(T('ch_called', { u: data.username, r: data.room_id || 'general' }), { body: String(data.message).slice(0, 140), tag: `vb-mention-${data.id}` });
                n.onclick = () => { window.focus(); go('#room/' + encodeURIComponent(data.room_id || 'general')); n.close(); };
            } catch (err) { /* no notification */ }
        }
    };

    // A line of the program inside the conversation (rooms) or under it (people). kind: true = red, 'notice' = green
    const say = (message, kind) => {
        if (!conv) return;
        if (conv.kind === 'dm') { note.textContent = message || ''; return; }
        const p = el('div', 'm sys' + (kind === 'notice' ? ' ok' : kind ? ' bad' : ''), `>> ${message}`);
        addRow(p, null, null);
        toBottom();
    };

    const replyBar = $('cx-replying');
    const setReply = (data) => {
        replyTo = data;
        replyBar.hidden = !data;
        if (!data) return;
        const off = el('button', 'chat-x', '×');
        off.type = 'button';
        off.setAttribute('aria-label', T('ch_reply_off'));
        off.addEventListener('click', () => { setReply(null); text.focus(); });
        replyBar.replaceChildren(el('span', '', T('ch_replying', { u: data.username }) + ' ' + data.message), off);
        text.focus();
    };

    const handleUpdate = (u) => {   // the numbers of a message changed; an older answer is dropped
        const m = u && roomStates[u.room_id] && roomStates[u.room_id].messages.find((x) => x.id === u.id);
        if (!m || u.rev < m.rev) return;
        m.rev = u.rev;
        m.reactions = u.reactions;
        if (u.my) m.my = u.my;
        if (u.poll && m.poll) {
            m.poll.votes = u.poll.votes;
            if ('mine' in u.poll) m.poll.mine = u.poll.mine;
        }
        const p = document.getElementById(`msg-${m.id}`);
        if (p) renderExtras(p, m);
    };
    const react = async ({ id, room_id }, body) => {
        try {
            const data = await (isGroup(room_id) ? ask('groups.php', { ...body, message_id: id }) : ask('chat_react.php', { ...body, id }));
            if (data.success) handleUpdate(data.update); else say(window.vbRefusal(data), true);
        } catch (err) { say(T('ch_send_fail'), true); }
    };
    const reactionButton = (data, emoji, n) => {
        const b = el('button', 'chat-chip', n ? `${emoji} ${n}` : emoji);
        b.type = 'button';
        b.dataset.k = 'e' + emoji;
        b.setAttribute('aria-pressed', String((data.my || []).includes(emoji)));
        b.disabled = !mayReact(data.room_id);
        b.addEventListener('click', () => react(data, { action: 'react', emoji, on: !(data.my || []).includes(emoji) }));
        return b;
    };
    // Poll and reactions, under the text. Drawn again at every change: the keyboard stays on the button it was on.
    const renderExtras = (p, data) => {
        let box = p.querySelector('.chat-extras');
        if (!box) { box = el('div', 'chat-extras'); p.append(box); }
        const focus = box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
        box.replaceChildren();
        if (data.poll) {
            const total = data.poll.votes.reduce((a, b) => a + b, 0);
            const poll = el('div', 'chat-poll');
            poll.setAttribute('role', 'group');
            poll.setAttribute('aria-label', data.message);
            data.poll.options.forEach((opt, i) => {
                const n = data.poll.votes[i], b = el('button', 'chat-choice');
                b.type = 'button';
                b.dataset.k = 'v' + i;
                b.append(el('span', '', opt), el('b', '', String(n)));
                b.style.setProperty('--part', `${total ? Math.round(100 * n / total) : 0}%`);
                b.setAttribute('aria-pressed', String(data.poll.mine === i));
                b.disabled = !mayReact(data.room_id);
                b.addEventListener('click', () => { if (data.poll.mine !== i) react(data, { action: 'vote', choice: i }); });
                poll.append(b);
            });
            const votes = T(total === 1 ? 'ch_vote1' : 'ch_votes', { n: total });
            poll.append(el('small', '', S.loggedIn ? votes : `${votes} · ${T('ch_vote_login')}`));
            box.append(poll);
        }
        EMOJI.filter((e) => data.reactions && data.reactions[e]).forEach((e) => box.append(reactionButton(data, e, data.reactions[e])));
        if (focus) [...box.querySelectorAll('[data-k]')].find((b) => b.dataset.k === focus)?.focus();
    };

    const reportMessage = async (b, { id, room_id }) => {
        if (!confirm(T(isGroup(room_id) ? 'gr_report_sure' : 'rp_sure'))) return;
        b.disabled = true;
        try {
            if (!(await ask('report.php', { kind: isGroup(room_id) ? 'group' : 'chat', id })).success) throw new Error('refused');
            b.textContent = T('rp_done');
        } catch (e) { b.disabled = false; alert(T('rp_fail')); }
    };
    const deleteMessage = async (data) => {
        const group = isGroup(data.room_id);
        if (group && !confirm(T('gr_delete_sure'))) return;
        try {
            const r = await (group ? ask('groups.php', { action: 'delete', message_id: data.id }) : ask('delete_message.php', { id: data.id }));
            if (r.success) handleDeletedMessage({ id: data.id, room_id: data.room_id || 'general' });
        } catch (err) { /* it stays */ }
    };

    // "⋯" under a message: answer it, react to it, report it, delete it (rooms: the admins; groups: who wrote it and the owner). One open at a time.
    const actionsButton = (p, data, mine) => {
        const b = el('button', 'chat-x chat-more', '⋯');
        b.type = 'button';
        b.setAttribute('aria-label', T('ch_actions', { u: data.username }));
        b.setAttribute('aria-expanded', 'false');
        const close = () => { p.querySelector('.chat-actions')?.remove(); b.setAttribute('aria-expanded', 'false'); };
        b.addEventListener('click', () => {
            const wasOpen = b.getAttribute('aria-expanded') === 'true';
            log.querySelectorAll('.chat-more[aria-expanded="true"]').forEach((x) => { x.setAttribute('aria-expanded', 'false'); x.closest('.m').querySelector('.chat-actions')?.remove(); });
            if (wasOpen) return;
            const box = el('div', 'chat-actions');
            if (mayWrite(data.room_id)) {
                box.append(button(T('ch_reply'), 'chat-chip', () => { close(); setReply(data); }));
                if (mayReact(data.room_id)) EMOJI.forEach((e) => {
                    const c = reactionButton(data, e, 0);
                    c.addEventListener('click', () => { close(); b.focus(); });
                    box.append(c);
                });
            }
            const group = isGroup(data.room_id);
            if (!mine && (group || !S.isAdmin)) { const r = button(T('rp_title'), 'chat-chip', () => reportMessage(r, data)); box.append(r); }
            if (group ? mine || (groupNow() || {}).owner : S.isAdmin) box.append(button(T('ch_delete'), 'chat-chip bad', () => { close(); deleteMessage(data); }));
            p.append(box);
            b.setAttribute('aria-expanded', 'true');
            box.scrollIntoView({ block: 'nearest' });
        });
        return b;
    };
    const quoteElement = (reply) => {
        if (reply.deleted) return el('span', 'chat-quote', T('ch_quote_gone'));
        const q = button(`${reply.username}: ${reply.text}`, 'chat-quote', () => document.getElementById(`msg-${reply.id}`)?.scrollIntoView({ block: 'center' }));
        return q;
    };
    // Names for @-completion: who is online + recent authors
    let onlineUsers = [];
    const knownNames = () => {
        const names = new Set(isGroup(activeRoom()) ? [] : onlineUsers);
        Object.entries(roomStates).filter(([id]) => isGroup(id) ? id === activeRoom() : !isGroup(activeRoom())).forEach(([, st]) => st.messages.slice(-100).forEach((m) => m.username && names.add(m.username)));
        names.delete(S.username);
        return [...names].sort();
    };

    const roomMsg = (data) => {
        const mine = !!S.username && data.username === S.username;
        const p = el('div', 'm ' + (mine ? 'mine' : 'theirs'));
        p.id = `msg-${data.id}`;
        if (mentionsMe(data)) p.classList.add('cx-mention');
        if (!mine) {
            const isUser = data.username && !/^guest_/i.test(data.username);   // a registered name opens the profile (guest_ is reserved to the guests)
            const name = el(isUser ? 'a' : 'span', 'm-name', data.username || 'guest');
            if (isUser) name.href = `${BASE}pages/profilo.php?u=${encodeURIComponent(data.username)}`;
            p.append(name);
        }
        if (data.reply) p.append(quoteElement(data.reply));
        const body = el('div', 'm-body');
        appendTextWithLinks(body, data.message || '');
        p.append(body);
        renderExtras(p, data);
        const foot = el('div', 'm-foot');
        foot.append(el('time', 'm-time', data.date ? hm(`${data.date} ${data.created_at}`) : data.created_at));
        if (mayWrite(data.room_id) || S.isAdmin || !mine) foot.append(actionsButton(p, data, mine));
        p.append(foot);
        return p;
    };
    const roomView = { make: roomMsg, who: (m) => m.username, day: localDay };
    const paintRoom = (state, keep) => paint(state.messages, roomView, keep);

    /** A page of a room or of a group, as { success, messages, has_more, latest_id (rooms) }. */
    const feed = async (id, before) => {
        if (!isGroup(id)) return ask(`get_feed.php?room_id=${encodeURIComponent(id)}${before ? '&before_id=' + before : ''}&limit=25`);
        const data = await ask(`groups.php?action=thread&id=${gid(id)}${before ? '&before=' + before : ''}${convVisible() ? '' : '&peek=1'}`);
        if (data.success && !before && id === activeRoom()) { inGroup = data.group; showGroup(); }
        if (data.success) getRoomState(id).rev = Math.max(getRoomState(id).rev, ...data.messages.map((m) => m.rev));
        if (data.code === 'not_found' && id === activeRoom()) groupGone();
        return data;
    };
    const loadOlderHistory = async () => {
        const roomId = activeRoom(), state = roomId && getRoomState(roomId);
        if (!roomId || isLoadingHistory || !state.hasMore || !state.oldestId) return false;
        isLoadingHistory = true;
        try {
            const data = await feed(roomId, state.oldestId);
            if (data.success && data.messages.length > 0) {
                state.messages = [...data.messages, ...state.messages];
                state.oldestId = data.messages[0].id;
                state.hasMore = data.has_more;
                if (roomId !== activeRoom()) return false;   // another room was opened meanwhile
                paintRoom(state, true);
                return true;
            }
            state.hasMore = false;
            return false;
        } catch (err) { return false; } finally { isLoadingHistory = false; }
    };
    const fillFeedToOverflow = async () => {
        const roomId = activeRoom();
        if (!roomId) return;
        const state = getRoomState(roomId);
        if (!state.isInitialized) {
            try {
                const data = await feed(roomId);
                state.isInitialized = true;
                if (data.success && data.latest_id > streamResumeId) streamResumeId = data.latest_id;
                if (data.success && data.messages.length > 0) {
                    const last = data.messages[data.messages.length - 1].id;
                    state.messages = [...data.messages, ...state.messages.filter((m) => m.id > last)];   // some may have come from the stream meanwhile
                    state.oldestId = data.messages[0].id;
                    state.latestId = state.messages[state.messages.length - 1].id;
                    state.hasMore = data.has_more;
                } else state.hasMore = false;
            } catch (err) { /* drawn empty */ }
            if (roomId !== activeRoom()) return;   // another room was opened meanwhile: this one is drawn when it comes back
        }
        paintRoom(state, false);
        let cap = 0;
        while (state.hasMore && log.scrollHeight <= log.clientHeight + 100 && cap++ < 10) {
            if (!(await loadOlderHistory())) break;
        }
    };
    log.addEventListener('scroll', () => {
        if (log.scrollTop < 30) loadOlderHistory();
        else if (log.scrollTop < 200) dmOlder();
    }, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => {
            const id = activeRoom();
            if (id && getRoomState(id).hasMore && log.scrollHeight <= log.clientHeight + 50) fillFeedToOverflow();
            else dmFill();
        }).observe(log);
    }

    // ---- the live stream ----
    let eventSource = null, reconnectTimer = null, hubLastEventId = '', hubFailures = 0, usingHub = false, lastTypingSent = 0;
    const HUB_MAX_FAILURES = 5;      // retries at 1, 2, 4, 8 s cover a hub restart
    const HUB_RETRY_MS = 60 * 1000;  // on the PHP fallback, try the hub again every minute
    const typers = new Map();        // username -> expiry (ms) for the open room
    const renderStatus = () => {
        $('cx-status').hidden = !(usingHub && activeRoom() && !isGroup(activeRoom()));
        if ($('cx-status').hidden) return;
        $('cx-online').textContent = T('ch_online', { n: onlineUsers.length });
        $('cx-online').title = onlineUsers.join(', ');
        const names = [...typers].filter(([, exp]) => exp > Date.now()).map(([n]) => n);
        $('cx-typing').textContent = !names.length ? '' : names.length === 1 ? T('ch_typing1', { u: names[0] }) : names.length <= 3 ? T('ch_typingn', { u: names.join(', ') }) : T('ch_typing_many');
    };
    setInterval(() => {
        let changed = false;
        for (const [n, exp] of typers) if (exp <= Date.now()) { typers.delete(n); changed = true; }
        if (changed) renderStatus();
    }, 1000);

    const handleIncomingMessage = (data) => {
        if (!data || !data.id) return;
        const rId = data.room_id || 'general', state = getRoomState(rId);
        if (!isGroup(rId) && data.id > streamResumeId) streamResumeId = data.id;   // the groups have numbers of their own
        if (data.id <= state.latestId) return;   // already shown (history or replay)
        state.latestId = data.id;
        state.messages.push(data);
        if (!isGroup(rId) && mentionsMe(data)) notifyMention(data);
        if (typers.delete(data.username)) renderStatus();
        if (rId === activeRoom()) {
            const near = atBottom();
            addRow(roomMsg(data), data.username, localDay(data));
            if (near || data.username === S.username) toBottom();
        } else {
            unread[rId] = (unread[rId] || 0) + 1;
            renderRooms();
        }
    };
    const handleDeletedMessage = (data) => {
        if (!data || !data.id) return;
        const state = roomStates[data.room_id];
        if (state) state.messages = state.messages.filter((m) => m.id !== data.id);
        if (replyTo && replyTo.id === data.id) setReply(null);
        // no quote keeps the words of a removed message
        (state ? state.messages : []).filter((m) => m.reply && m.reply.id === data.id && !m.reply.deleted).forEach((m) => {
            m.reply = { id: data.id, deleted: true };
            document.querySelector(`#msg-${m.id} .chat-quote`)?.replaceWith(quoteElement(m.reply));
        });
        if (state && data.room_id === activeRoom()) paintRoom(state, true);   // the groups close up around the hole
    };
    // The hub could not replay what we missed (first connect, restart, long sleep): pull the open room from PHP and mark the others stale.
    const resyncFromServer = async () => {
        Object.keys(roomStates).forEach((id) => {
            if (id !== activeRoom()) Object.assign(roomStates[id], { isInitialized: false, messages: [], latestId: 0 });
        });
        const id = activeRoom();
        if (!id) return;
        try {
            const data = await feed(id);
            if (!data.success || id !== activeRoom()) return;
            const state = getRoomState(id);
            data.messages.forEach(handleUpdate);   // votes and reactions we did not hear about
            const fresh = data.messages.filter((m) => m.id > state.latestId);
            if (fresh.length === data.messages.length && state.latestId > 0 && fresh.length > 0) {   // missed more than one page: rebuild the room
                Object.assign(state, { messages: data.messages, oldestId: data.messages[0].id, latestId: data.messages[data.messages.length - 1].id, hasMore: data.has_more });
                paintRoom(state, false);
            } else fresh.forEach(handleIncomingMessage);
        } catch (err) { /* the next ready tries again */ }
    };
    const startStream = () => {
        clearTimeout(reconnectTimer);
        if (chatHub && hubFailures < HUB_MAX_FAILURES) initHubSSE();
        else {
            initSSE();
            if (chatHub) reconnectTimer = setTimeout(() => { hubFailures = 0; startStream(); }, HUB_RETRY_MS);   // the hub is configured but failing: try it again later
        }
    };
    // Preferred: one SSE connection to the Node chat hub. Its tokens are single-use: every (re)connect fetches a fresh one.
    const initHubSSE = async () => {
        if (eventSource) eventSource.close();
        eventSource = null;
        if (chatHub && chatHub.used) {
            await checkSession();
            if (!chatHub) { startStream(); return; }
        }
        if (eventSource) return;   // another start won the race
        chatHub.used = true;
        const url = new URL(chatHub.url, location.href);
        if (!chatHub.cookie) url.searchParams.set('token', chatHub.token);
        if (hubLastEventId) url.searchParams.set('last_id', hubLastEventId);
        const es = new EventSource(url.href);
        eventSource = es;
        const on = (name, fn, track) => es.addEventListener(name, (event) => {
            if (track && event.lastEventId) hubLastEventId = event.lastEventId;
            try { fn(event); } catch (err) { /* a broken frame */ }
        });
        es.onopen = () => { hubFailures = 0; usingHub = true; renderStatus(); };
        on('presence', (e) => { const d = JSON.parse(e.data); onlineUsers = Array.isArray(d.users) ? d.users.map(String) : []; renderStatus(); });
        on('typing', (e) => {
            const d = JSON.parse(e.data);
            if (d.room_id !== activeRoom() || !d.username) return;
            typers.set(String(d.username), Date.now() + 4000);
            renderStatus();
        });
        es.onmessage = (event) => {
            if (event.lastEventId) hubLastEventId = event.lastEventId;
            try { handleIncomingMessage(JSON.parse(event.data)); } catch (err) { /* a broken frame */ }
        };
        on('delete', (e) => handleDeletedMessage(JSON.parse(e.data)), true);
        on('update', (e) => handleUpdate(JSON.parse(e.data)), true);
        on('ready', () => resyncFromServer(), true);
        es.onerror = () => {
            if (es !== eventSource) return;
            hubFailures++;   // reset by onopen
            es.close();      // never let the browser retry with the same, used token
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => { if (es === eventSource) startStream(); }, 1000 * Math.min(8, 2 ** (hubFailures - 1)));
        };
    };
    // Fallback: the PHP stream. Event ids are message ids, so the browser's own reconnect (Last-Event-ID) resumes without gaps.
    const initSSE = () => {
        if (eventSource) eventSource.close();
        usingHub = false;
        typers.clear();
        renderStatus();
        const es = eventSource = new EventSource(`${API}uplink_stream.php?last_id=${encodeURIComponent(streamResumeId)}`);
        es.addEventListener('delete', (e) => { try { handleDeletedMessage(JSON.parse(e.data)); } catch (err) { /* broken */ } });
        es.addEventListener('update', (e) => { try { handleUpdate(JSON.parse(e.data)); } catch (err) { /* broken */ } });
        es.onmessage = (event) => {
            if (event.lastEventId) streamResumeId = Math.max(streamResumeId, Number(event.lastEventId) || 0);
            if (!event.data || !event.data.trim()) return;
            try { handleIncomingMessage(JSON.parse(event.data)); } catch (err) { /* broken */ }
        };
        let lastReady = 0;
        es.addEventListener('ready', (event) => {
            if (lastReady && Date.now() - lastReady > 60000) resyncFromServer();   // a cycle lasts 20 s: after a longer sleep, ask for what changed
            lastReady = Date.now();
            if (event.lastEventId) streamResumeId = Math.max(streamResumeId, Number(event.lastEventId) || 0);
        });
        es.onerror = () => {
            if (es !== eventSource) return;
            if (es.readyState === EventSource.CLOSED) { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(startStream, 3000); }   // CONNECTING = the browser retries by itself
        };
    };

    // ---- private messages: encryption (how is in js/dm-cifra.js; when is here) ----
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
                m.body = key ? await F.decrypt(key, m.from, m.to, m.body) : T(c.enc.me && mine === c.enc.me.pub ? 'dm_need_phrase' : 'dm_lost_key');
                m.shut = !key;
            } catch (e) { m.body = T('dm_broken'); m.shut = true; }
        }
    }
    /** The field for the recovery phrase; `done` when the key is in this browser. */
    function phraseForm(done) {
        const f = el('form', 'dm-phrase'), label = el('label', '', T('dm_phrase')), input = el('input'), out = el('p');
        input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'characters');
        label.append(input);
        out.setAttribute('role', 'alert');
        const go = el('button', 'btn', T('dm_phrase_go'));
        go.type = 'submit';
        f.append(label, go, out);
        f.addEventListener('submit', async (e) => {
            e.preventDefault();
            go.disabled = true;
            out.textContent = T('dm_wait');
            try {
                const { me, key } = await dm('?action=my_key');
                const priv = await F.unwrap(me, key.pub, key.wrapped, input.value).catch(() => { throw new Error(T('dm_wrong_phrase')); });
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
        state.querySelector('summary').textContent = T(c.mode === 'sealed' ? 'dm_state_on' : sealed ? 'dm_state_wait' : 'dm_state_off');
        state.querySelector('p').textContent = T(sealed ? 'dm_number' : onlyOne, { u });
        $('dm-number').textContent = '';
        if (sealed) F.fingerprint({ id: c.me, pub: c.enc.me.pub }, { id: c.user.id, pub: c.enc.other.pub }).then((n) => { if (ctx === c) $('dm-number').textContent = n; }).catch(() => {});
        alertEl.replaceChildren();
        alertEl.hidden = c.mode === 'plain' || c.mode === 'sealed';
        const again = async () => { await savePin(c); openDm(c.user); };
        if (!alertEl.hidden) alertEl.append(el('p', '', T('dm_why_' + c.mode, { u })));
        if (c.mode === 'changed') alertEl.append(button(T('dm_accept'), 'btn', () => { c.pin.current = c.enc.other.pub; c.pin.pubs = Object.values(c.enc.pubs); again(); }));
        if (c.mode === 'locked') alertEl.append(phraseForm(() => openDm(c.user)));
        if (c.mode === 'stopped') alertEl.append(button(T('dm_plain'), 'btn', () => { c.pin.plainOk = true; again(); }));
    }

    // ---- private messages: the open conversation ----
    let dmItems = [];          // the messages shown, oldest first
    let seenId = 0;            // my last message the other person has read
    let threadGen = 0;         // bumped on every openDm(): late answers for another conversation are dropped
    let oldestId = 0, hasMore = false, loadingOlder = false;
    let lastId = 0;            // the poll's cursor: set by the first list of conversations, then moved ONLY by poll()
    let seeded = false, pollTimer = null, peeked = false;   // peeked: the thread was loaded without marking it read

    const dmMsg = (m) => {
        const d = el('div', 'm ' + (m.mine ? 'mine' : 'theirs') + (m.shut ? ' shut' : '') + (m.deleted ? ' deleted' : ''));
        d.dataset.id = m.id;
        d.append(el('div', 'm-body', m.deleted ? T('dm_deleted') : m.body));
        const foot = el('div', 'm-foot');
        foot.append(el('time', 'm-time', hm(m.created_at)));
        if (m.odd) foot.append(el('span', 'dm-odd', T('dm_odd')));
        if (ctx && ctx.pin && !m.enc && !m.deleted) foot.append(el('span', 'dm-open', T('dm_open')));   // whoever holds the server could write one of these
        if (m.mine && !m.deleted) {
            const x = el('button', 'dm-del', '×');
            x.type = 'button';
            x.title = T('dm_delete');
            x.setAttribute('aria-label', x.title);
            x.addEventListener('click', async () => {
                if (!confirm(T('dm_confirm_delete'))) return;
                try { await dm('', { action: 'delete', id: m.id }); m.deleted = true; paintDm(true); loadConvs(); } catch (e) { say(e.message); }
            });
            foot.append(x);
        }
        const lastSeen = dmItems.filter((x) => x.mine && x.id <= seenId).pop();
        if (lastSeen === m) foot.append(el('span', 'dm-seen', T('dm_seen')));
        d.append(foot);
        return d;
    };
    const dmView = { make: dmMsg, who: (m) => m.mine ? 'me' : 'they', day: (m) => vbLocalStamp(m.created_at).slice(0, 10) };
    const paintDm = (keepView) => paint(dmItems, dmView, keepView);
    const setTop = (state) => {
        topEl.className = 'cx-top' + (state === 'loading' ? ' loading' : '');
        topEl.textContent = state === 'loading' ? T('dm_loading') : state === 'start' ? T('dm_start') : '';
    };
    const addDm = (m) => {
        if (dmItems.some((x) => x.id === m.id)) return false;   // the answer to "send" and the poll may both bring it
        dmItems.push(m);
        dmItems.sort((a, b) => a.id - b.id);
        return true;
    };

    /** Loads the 50 messages before the oldest one shown and puts them on top, keeping the view still. */
    async function dmOlder() {
        const u = cur();
        if (!u || loadingOlder || !hasMore || !oldestId || !ctx) return;
        loadingOlder = true;
        const gen = threadGen;
        setTop('loading');
        try {
            const r = await dm(`?action=thread&with=${encodeURIComponent(u.id)}&before=${oldestId}${peeked ? '&peek=1' : ''}`);
            await openAll(ctx, r.messages);
            if (gen !== threadGen) return;   // another conversation was opened meanwhile
            r.messages.forEach(addDm);
            if (r.messages.length) oldestId = Math.min(oldestId, ...r.messages.map((m) => m.id));
            hasMore = !!r.more && r.messages.length > 0;
            setTop(hasMore ? '' : 'start');
            paintDm(true);
        } catch (e) {
            if (gen === threadGen) setTop('');   // try again on the next scroll, no retry loop
        } finally {
            if (gen === threadGen) loadingOlder = false;
        }
        if (gen === threadGen) dmFill();
    }
    /** A page that does not fill the box cannot be scrolled: keep loading until it can (or the start is reached). */
    function dmFill() {
        if (cur() && hasMore && !loadingOlder && log.scrollHeight <= log.clientHeight + 4) dmOlder();
    }

    async function openDm(user) {
        const reopen = cur() && cur().id === user.id;
        if (!reopen) enter({ kind: 'dm', user }, user.username);
        const gen = ++threadGen;
        ctx = null;
        loadingOlder = false; hasMore = false; oldestId = 0;
        say('');
        const peek = !convVisible();
        try {
            const t = await dm(`?action=thread&with=${encodeURIComponent(user.id)}${peek ? '&peek=1' : ''}`);
            const c = await loadCtx(user, t.me, t.enc);
            await openAll(c, t.messages);
            if (gen !== threadGen) return;
            ctx = c;
            peeked = peek;
            showMode(c);
            topEl = el('div', 'cx-top');
            dmItems = [];
            t.messages.forEach(addDm);
            seenId = Math.max(0, ...t.messages.filter((m) => m.mine && m.read).map((m) => m.id));
            oldestId = t.messages.length ? Math.min(...t.messages.map((m) => m.id)) : 0;
            hasMore = !!t.more && t.messages.length > 0;
            setTop(hasMore || !t.messages.length ? '' : 'start');
            paintDm(false);
            $('dm-block').hidden = false;
            $('dm-block').textContent = t.blocked ? T('dm_unblock') : T('dm_block');
            $('dm-block').dataset.blocked = t.blocked ? '1' : '';
            form.hidden = !t.can_send;
            if (!t.can_send) say(t.blocked ? T('dm_you_blocked') : T('dm_cannot'));
            else if (wide()) (c.mode === 'locked' ? $('dm-alert').querySelector('input') : text).focus();
            loadConvs();
            updateCount();
            requestAnimationFrame(dmFill);
        } catch (e) {
            if (gen !== threadGen) return;
            say(e.message);
            if (e.code) { conv = null; renderPeople(); }   // it is not there any more
            else setTimeout(() => { if (gen === threadGen) openDm(user); }, 5000);   // offline: nothing can be sent until it is read again
        }
    }

    let sendingDm = false;
    async function sendDm() {
        const body = text.value.trim(), c = ctx, u = cur();
        if (!body || !u || sendingDm) return;
        if (!c) { say(T('dm_wait')); return; }
        if (c.mode !== 'plain' && c.mode !== 'sealed') { say(T('dm_stop')); return; }   // never readable without the person knowing
        sendingDm = true;
        try {
            const msg = { action: 'send', to: c.user.id, body };
            if (c.mode === 'sealed') {
                const key = await pairOf(c, c.enc.me.pub, c.enc.other.pub);
                Object.assign(msg, { body: await F.encrypt(key, c.me, c.user.id, body), from_key: c.enc.me.id, to_key: c.enc.other.id });
            }
            const r = await dm('', msg);
            if (!cur() || cur().id !== c.user.id) drafts.delete('d:' + c.user.id);   // another conversation was opened meanwhile
            else if (text.value.trim() === body) { text.value = ''; autosize(); }
            if (ctx === c) {
                addDm({ ...r.message, body });
                paintDm(false);
                say('');
            }
            loadConvs();
        } catch (e) {
            if (REFUSED.includes(e.code) && ctx === c) await openDm(c.user);   // somebody switched it on, off, or changed key: show how things are now
            say(REFUSED.includes(e.code) ? T('dm_refused') : e.message);
        } finally { sendingDm = false; }
    }

    /** Opening the page again on a conversation that was in the background: now it is read. */
    async function markRead() {
        const u = cur();
        peeked = false;
        await dm(`?action=thread&with=${encodeURIComponent(u.id)}`).catch(() => {});
        loadConvs();
        updateCount();
    }
    async function poll() {
        clearTimeout(pollTimer);
        if (!document.hidden) {
            try {
                const gen = threadGen, u = cur();
                if (peeked && u && ctx && convVisible()) await markRead();
                const r = await dm(`?action=since&after=${lastId}${u ? `&with=${u.id}` : ''}`);
                const settled = () => gen === threadGen && (!cur() || ctx);   // while a conversation loads nothing is taken (nor the cursor moved): the next round brings the same messages
                if (!settled()) { /* next round */ }
                else if (u && r.enc_state !== ctx.enc.state) {   // a key or the encryption changed: read it all again
                    r.messages.forEach((m) => { lastId = Math.max(lastId, m.id); });
                    await openDm(u);
                } else {
                    if (r.messages.length) {
                        const fresh = r.messages.filter((m) => u && (m.from === u.id || m.to === u.id) && !dmItems.some((x) => x.id === m.id));   // my own come back too
                        if (u) await openAll(ctx, fresh);
                        if (settled()) {
                            r.messages.forEach((m) => { lastId = Math.max(lastId, m.id); });
                            if (fresh.length) {
                                const near = atBottom();
                                fresh.forEach(addDm);
                                paintDm(!near);
                                if (fresh.some((m) => !m.mine)) { if (convVisible()) await markRead(); else peeked = true; }
                            }
                        }
                        loadConvs();
                        updateCount();
                    }
                    if (u && r.deleted && settled()) {
                        r.deleted.forEach((id) => { const m = dmItems.find((x) => x.id === id); if (m) m.deleted = true; });
                        seenId = r.seen;
                        paintDm(true);
                    }
                }
            } catch (e) { /* offline: try again later */ }
        }
        if (!document.hidden) await pollGroups().catch(() => { /* offline: try again later */ });
        clearTimeout(pollTimer);   // another round may have started meanwhile
        pollTimer = setTimeout(poll, document.hidden ? 15000 : 4000);
    }
    document.addEventListener('visibilitychange', () => { if (IN && !document.hidden) poll(); });

    // ---- the people list ----
    const updateCount = () => { if (window.vbDmUnread) window.vbDmUnread(); };   // the number in the bar (js/scrivania.js)
    async function loadConvs() {
        if (!IN) return;
        try {
            convList = (await dm('?action=conversations')).conversations;
            if (!seeded) for (const c of convList) lastId = Math.max(lastId, c.last.id);
            seeded = true;
            convList.forEach((c) => known.set(c.user.username.toLowerCase(), c.user));
            renderPeople();
        } catch (e) { say(e.message); }
    }
    async function findUser(name) {
        const hit = known.get(name.toLowerCase());
        if (hit) return hit;
        try {
            const u = (await dm(`?action=users&q=${encodeURIComponent(name)}`)).users.find((x) => x.username.toLowerCase() === name.toLowerCase());
            if (u) known.set(u.username.toLowerCase(), u);
            return u;
        } catch (e) { return null; }
    }
    let searchTimer = null;
    function setSearch(q) {
        needle = q;
        clearTimeout(searchTimer);
        if (!q) { found = null; renderPeople(); return; }
        searchTimer = setTimeout(async () => {
            try {
                const r = await dm(`?action=users&q=${encodeURIComponent(q)}`);
                if (needle !== q) return;
                found = r.users;
                found.forEach((u) => known.set(u.username.toLowerCase(), u));
                renderPeople();
            } catch (e) { say(e.message); }
        }, 250);
    }
    if (IN) $('cx-search').addEventListener('input', (e) => setSearch(e.target.value.trim()));

    // ---- the groups ----
    let inGroup = null;       // the open group as the server tells it: { id, name, owner, added_by, people }
    const groupNow = () => conv && conv.kind === 'group' && inGroup && inGroup.id === gid(conv.id) ? inGroup : null;
    const setGroups = (list) => {
        if (JSON.stringify(list) === JSON.stringify(groups)) return;   // nothing new: the focus stays where it is
        groups = list;
        renderPeople();
        const g = conv && conv.kind === 'group' && groups.find((x) => 'g:' + x.id === conv.id);
        if (g) headGroup(g.name, g.people);
    };
    const loadGroups = async () => { if (IN) { const r = await ask('groups.php?action=list').catch(() => ({})); if (r.success) setGroups(r.groups); } };
    const headGroup = (name, people) => {
        $('cx-title').textContent = name;
        $('cx-ginfo').querySelector('span').textContent = people;
        $('cx-ginfo').setAttribute('aria-label', T('gr_info', { n: people }));
    };
    const doGroup = async (action, body) => {
        const r = await ask('groups.php', { action, id: gid(conv.id), ...body });
        if (!r.success) throw new Error(window.vbRefusal(r));
        return r;
    };
    function groupGone() {
        leave();
        $('cx-info').close();
        $('cx-empty').textContent = T('gr_gone');
        history.replaceState(null, '', '#dm');
        loadGroups();
    }
    const leaveGroup = async (block) => { await doGroup('leave', { block }); leave(); $('cx-info').close(); history.replaceState(null, '', '#dm'); await loadGroups(); updateCount(); };
    /** What the open group adds to the conversation: the number of people and, the first time, who added me. */
    function showGroup() {
        const g = inGroup, box = $('dm-alert');
        headGroup(g.name, g.people.length);
        box.hidden = !g.added_by;
        if (!g.added_by) return;
        const run = (fn) => async () => { try { await fn(); } catch (e) { say(e.message, true); } };
        box.replaceChildren(el('p', '', T('gr_hello', { u: g.added_by })), button(T('gr_stay'), 'btn', run(async () => { await doGroup('accept'); box.hidden = true; g.added_by = null; loadGroups(); text.focus(); })), ' ',
            button(T('gr_leave'), 'btn quiet', run(() => leaveGroup(false))), ' ', button(T('gr_leave_block', { u: g.added_by }), 'btn quiet', run(() => leaveGroup(true))));
    }
    async function pollGroups() {
        const id = activeRoom(), st = id && isGroup(id) && getRoomState(id).isInitialized ? getRoomState(id) : null;
        const r = await ask(`groups.php?action=since&id=${st ? gid(id) : 0}&after=${st ? st.latestId : 0}&rev=${st ? st.rev : 0}${convVisible() ? '' : '&peek=1'}`);
        if (!r.success) return;
        setGroups(r.groups);
        if (!st || id !== activeRoom() || roomStates[id] !== st) return;
        if (!r.open) return groupGone();
        r.open.messages.forEach(handleIncomingMessage);
        r.open.updates.forEach((u) => { handleUpdate(u); st.rev = Math.max(st.rev, u.rev); });
        r.open.deleted.filter((d) => st.messages.some((m) => m.id === d || m.reply && m.reply.id === d && !m.reply.deleted)).forEach((d) => handleDeletedMessage({ id: d, room_id: id }));
        if (r.open.messages.some((m) => m.username !== S.username)) updateCount();
    }
    /** A field that finds people by name; onPick gets the one chosen (or a click, or Enter on the exact name or on the only one found). */
    function personField(box, onPick) {
        const label = el('label', '', T('gr_find')), input = el('input', 'cx-input'), list = el('div', 'cx-found');
        input.type = 'search'; input.maxLength = 32; input.autocomplete = 'off'; input.setAttribute('autocapitalize', 'off'); input.spellcheck = false;
        list.setAttribute('role', 'group'); list.setAttribute('aria-label', T('gr_found'));
        let timer = null, users = [];
        const pick = (u) => { input.value = ''; list.replaceChildren(); users = []; onPick(u); input.focus(); };
        const search = async () => {
            const q = input.value.trim();
            if (!q) { users = []; list.replaceChildren(); return; }
            try {
                const r = await dm(`?action=users&q=${encodeURIComponent(q)}`);
                if (input.value.trim() !== q) return;
                users = r.users;
                list.translate = !users.length;
                list.replaceChildren(...(users.length ? users.map((u) => button(u.username, 'chat-chip', () => pick(u))) : [el('p', 'cx-none', T('dm_nouser'))]));
            } catch (e) { list.replaceChildren(el('p', 'cx-none', e.message)); }
        };
        input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 250); });
        input.addEventListener('keydown', async (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            clearTimeout(timer);
            await search();
            const u = users.find((x) => x.username.toLowerCase() === input.value.trim().toLowerCase()) || (users.length === 1 ? users[0] : null);
            if (u) pick(u);
        });
        label.append(input);
        box.replaceChildren(label, list);
        return input;
    }
    function openGroup(id) {
        if (activeRoom() === id) return;
        delete roomStates[id];   // asked again every time: what changed while it was closed
        inGroup = null;
        enter({ kind: 'group', id }, '');
        const g = groups.find((x) => 'g:' + x.id === id);
        headGroup(g.name, g.people);
        return fillFeedToOverflow().then(() => { loadGroups(); updateCount(); });
    }

    // ---- the two tabs of the list ----
    const TAB = 'vb_chat_tab', tabs = ['people', 'rooms'];
    let tab = 'rooms';
    const setTab = (name) => {
        tab = name;
        tabs.forEach((t) => { const b = $('cx-tab-' + t); b.setAttribute('aria-selected', String(t === name)); b.tabIndex = t === name ? 0 : -1; $('cx-panel-' + t).hidden = t !== name; });
        try { localStorage.setItem(TAB, name); } catch (e) { /* storage blocked: it lasts for this page */ }
    };
    tabs.forEach((t) => {
        $('cx-tab-' + t).addEventListener('click', () => setTab(t));
        $('cx-tab-' + t).addEventListener('keydown', (e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
            e.preventDefault();
            const other = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[1] : tabs[1 - tabs.indexOf(t)];
            setTab(other); $('cx-tab-' + other).focus();
        });
    });

    // ---- opening and closing a conversation, the address ----
    const autosize = () => { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 140) + 'px'; };
    const pops = [[$('cx-more'), menu], [$('cx-plus'), $('cx-plus-menu')]];
    function closeMenu() { pops.forEach(([b, m]) => { m.hidden = true; b.setAttribute('aria-expanded', 'false'); }); }
    /** Makes `c` the open conversation: its draft in the field, the head, the parts that belong to one kind only. */
    function enter(c, title) {
        if (conv) drafts.set(keyOf(conv), text.value);
        conv = c;
        text.value = drafts.get(keyOf(c)) || '';
        text.maxLength = c.kind === 'room' ? 500 : 1000;
        $('cx-ginfo').hidden = c.kind !== 'group';
        $('cx-plus-box').hidden = c.kind === 'dm' || !mayWrite(c.id);   // a poll in a private message would not be encrypted: not there
        autosize();
        setReply(null);
        typers.clear();
        topEl = null;
        note.textContent = '';
        closeMenu();
        $('cx-title').textContent = c.kind === 'room' ? '#' + title : title;
        $('cx-open').hidden = false; $('cx-empty').hidden = true;
        $('cx-menu-box').hidden = !IN;
        $('dm-block').hidden = true;
        form.hidden = false;
        $('dm-state').hidden = true; $('dm-alert').hidden = true;
        clearLog();
        cx.classList.add('on-conv'); document.body.classList.add('cx-in');
        renderStatus();
        renderRooms();
        renderPeople();
    }
    const EMPTY = $('cx-empty').textContent;
    function leave() {
        if (conv) drafts.set(keyOf(conv), text.value);
        conv = null; ctx = null; topEl = null; threadGen++;
        $('cx-open').hidden = true; $('cx-empty').hidden = false; $('cx-empty').textContent = EMPTY;
        cx.classList.remove('on-conv'); document.body.classList.remove('cx-in');
        renderRooms();
        renderPeople();
    }
    function openRoom(id) {
        if (!rooms.some((r) => r.id === id)) id = 'general';
        if (activeRoom() === id) return;
        enter({ kind: 'room', id }, roomName(id));
        unread[id] = 0;
        renderRooms();
        return fillFeedToOverflow();
    }
    async function route() {
        const [kind, ...rest] = location.hash.slice(1).split('/');
        let arg = '';
        try { arg = decodeURIComponent(rest.join('/')); } catch (e) { /* a broken address: the list */ }
        if (kind === 'room' && arg) { setTab('rooms'); return openRoom(arg); }
        if (kind === 'dm' || kind === 'group') setTab('people');
        if (kind === 'group') {
            if (IN && !groups.some((g) => String(g.id) === arg)) await loadGroups();
            if (IN && groups.some((g) => String(g.id) === arg)) return openGroup('g:' + arg);
            leave();
            $('cx-empty').textContent = T('gr_gone');
            return;
        }
        if (kind === 'dm' && IN && arg) {
            const u = await findUser(arg);
            if (u) return cur() && cur().id === u.id ? (cx.classList.add('on-conv'), document.body.classList.add('cx-in')) : openDm(u);
            leave();
            $('cx-empty').textContent = T('cx_no_user');
            return;
        }
        if (kind !== 'dm' && wide() && tab === 'rooms') return openRoom('general');
        leave();
    }
    /** Goes to an address of the page. On a phone every opening is a step of the history, so that "back" returns to the list. */
    const go = (hash) => {
        if (location.hash !== hash) {
            if (wide() && location.hash) history.replaceState(history.state, '', hash); else history.pushState({ cx: 1 }, '', hash);
        }
        return route();
    };
    $('cx-back').addEventListener('click', () => {
        if (history.state && history.state.cx) history.back();
        else { history.replaceState(null, '', location.pathname + location.search); route(); }
    });
    window.addEventListener('hashchange', route);
    matchMedia('(min-width: 769px)').addEventListener('change', route);

    // the menu of the head (block, options) and the "+" next to the field (poll)
    pops.forEach(([b, m]) => {
        b.addEventListener('click', () => {
            const show = m.hidden;
            closeMenu();
            m.hidden = !show;
            b.setAttribute('aria-expanded', String(show));
            if (show) m.querySelector('button:not([hidden])')?.focus();
        });
        m.addEventListener('click', closeMenu);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) { closeMenu(); b.focus(); } });
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.cx-menu')) closeMenu(); });
    document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

    // ---- writing ----
    /** Writes in the open room or group; what comes back from the server, whatever it says. */
    async function post(message, roomId, replyId) {
        const group = isGroup(roomId);
        const data = await (group ? ask('groups.php', { action: 'send', id: gid(roomId), message, reply_to: replyId }) : ask('uplink_send.php', { message, room_id: roomId, reply_to: replyId }));
        if (group && data.success) await pollGroups().catch(() => { /* the next round */ });   // not only mine: somebody may have written just before
        if (group && data.code === 'not_found' && roomId === activeRoom()) groupGone();
        return data;
    }
    async function sendRoom() {
        const msg = text.value.trim(), roomId = activeRoom();
        if (!msg || isSubmitting || !roomId) return;
        if (msg.toLowerCase() === '/help') {
            text.value = ''; autosize();
            ['ch_help_poll', 'ch_help_more', 'ch_help_mention'].forEach((k) => say(T(k), 'notice'));
            return;
        }
        if (msg.toLowerCase() === '/notify') {   // local command: desktop notifications for @mentions
            text.value = ''; autosize();
            if (!('Notification' in window)) say(T('ch_notify_none'), true);
            else if ((await Notification.requestPermission()) === 'granted') say(T('ch_notify_on'), 'notice');
            else say(T('ch_notify_off'), true);
            return;
        }
        isSubmitting = true;
        try {
            const data = await post(msg, roomId, replyTo ? replyTo.id : undefined);
            if (data.code === 'quote_gone') setReply(null);
            if (data.success) {
                if (data.username) S.username = data.username;
                if (activeRoom() === roomId) { text.value = ''; autosize(); setReply(null); } else drafts.delete('r:' + roomId);
                if (data.notice) say(data.notice, 'notice');
            } else say(`${T('warning')}: ${window.vbRefusal(data)}`, true);
        } catch (err) { console.error('Send Error:', err); }
        finally { isSubmitting = false; text.focus(); }
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); if (conv) (conv.kind === 'dm' ? sendDm : sendRoom)(); });
    text.addEventListener('input', () => {
        autosize();
        const v = text.value;
        if (!usingHub || !activeRoom() || isGroup(activeRoom()) || !v.trim() || v.startsWith('/') || Date.now() - lastTypingSent < 2500) return;   // others see "typing" (hub only, at most every 2.5 s, not for /commands)
        lastTypingSent = Date.now();
        ask('chat_typing.php', { room_id: activeRoom() }).catch(() => {});
    });
    text.addEventListener('keydown', (e) => {
        if (e.key === 'Tab' && activeRoom()) {   // complete @name from who is online and recent authors
            const pos = text.selectionStart, before = text.value.slice(0, pos), m = /@([\w-]*)$/.exec(before);
            if (!m) return;
            e.preventDefault();
            const match = knownNames().find((n) => n.toLowerCase().startsWith(m[1].toLowerCase()));
            if (!match) return;
            const insert = `@${match} `;
            text.value = before.slice(0, before.length - m[0].length) + insert + text.value.slice(pos);
            const caret = pos - m[0].length + insert.length;
            text.setSelectionRange(caret, caret);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            form.requestSubmit();
        }
    });

    // ---- the form of a poll: it writes the same "/poll question | choice | choice" ----
    {
        const dlg = $('cx-poll'), box = $('cx-poll-choices'), add = $('cx-poll-add'), out = $('cx-poll-out');
        const choice = () => {
            const n = box.querySelectorAll('input').length + 1, label = el('label', '', T('po_choice', { n })), input = el('input', 'cx-input');
            input.type = 'text'; input.maxLength = 50; input.autocomplete = 'off'; input.required = n <= 2;
            label.append(input);
            box.append(label);
            add.hidden = n >= 6;
            return input;
        };
        $('cx-poll-btn').addEventListener('click', () => {
            $('cx-poll-form').reset();
            box.querySelectorAll('label').forEach((l) => l.remove());
            choice(); choice();
            out.textContent = '';
            dlg.showModal();
            $('cx-poll-q').focus();
        });
        add.addEventListener('click', () => choice().focus());
        $('cx-poll-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const clean = (i) => i.value.replace(/\|/g, '/').trim(), choices = [...box.querySelectorAll('input')].map(clean).filter(Boolean), go = e.submitter || $('cx-poll-form').querySelector('[type=submit]');
            if (choices.length < 2 || !clean($('cx-poll-q'))) { out.textContent = T('po_two'); return; }
            if (new Set(choices).size !== choices.length) { out.textContent = T('po_same'); return; }
            go.disabled = true;
            try {
                const data = await post(`/poll ${[clean($('cx-poll-q')), ...choices].join(' | ')}`, activeRoom());
                if (data.success) { dlg.close(); toBottom(); text.focus(); } else out.textContent = window.vbRefusal(data);
            } catch (err) { out.textContent = T('ch_send_fail'); } finally { go.disabled = false; }
        });
    }

    // ---- a new group, and the people and settings of the open one ----
    if (IN) {
        const dlg = $('cx-group'), out = $('cx-group-out'), info = $('cx-info'), iout = $('cx-info-out');
        let picked = [];
        const drawPicked = () => $('cx-group-picked').replaceChildren(...picked.map((u) => {
            const li = el('li', '', u.username), b = button('×', 'chat-x', () => { picked = picked.filter((x) => x !== u); drawPicked(); });
            b.setAttribute('aria-label', T('gr_not', { u: u.username }));
            li.append(b);
            return li;
        }));
        $('cx-newgroup').addEventListener('click', () => {
            $('cx-group-form').reset();
            picked = []; drawPicked(); out.textContent = '';
            personField($('cx-group-find'), (u) => { if (!picked.some((x) => x.id === u.id)) picked.push(u); drawPicked(); });
            dlg.showModal();
            $('cx-group-name').focus();
        });
        $('cx-group-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = $('cx-group-form').querySelector('[type=submit]');
            btn.disabled = true;
            try {
                const r = await ask('groups.php', { action: 'create', name: $('cx-group-name').value, people: picked.map((u) => u.username) });
                if (!r.success) { out.textContent = window.vbRefusal(r); return; }
                dlg.close();
                await loadGroups();
                await go('#group/' + r.id);
                if (r.refused.length) say(T('gr_refused', { u: r.refused.join(', ') }), true);
            } catch (err) { out.textContent = T('ch_send_fail'); } finally { btn.disabled = false; }
        });

        const act = async (action, body) => {
            iout.textContent = '';
            try { await doGroup(action, body); await refresh(); return true; } catch (e) { iout.textContent = e.message; return false; }
        };
        const refresh = async () => {
            const r = await ask(`groups.php?action=thread&id=${gid(conv.id)}&peek=1`);
            if (!r.success) return groupGone();
            inGroup = r.group;
            headGroup(inGroup.name, inGroup.people.length);
            drawInfo();
            loadGroups();
        };
        const drawInfo = () => {
            const g = inGroup;
            $('cx-info-h').textContent = g.name;
            $('cx-info-n').textContent = `(${g.people.length})`;
            $('cx-owner').hidden = $('cx-drop').hidden = !g.owner;
            $('cx-rename-name').value = g.name;
            $('cx-info-people').replaceChildren(...g.people.map((u) => {
                const li = el('li'), name = el('a', 'cx-who', u.username);
                name.href = `${BASE}pages/profilo.php?u=${encodeURIComponent(u.username)}`;
                name.translate = false;
                li.append(name);
                if (u.owner) li.append(el('span', 'cx-tag', T('gr_owner')));
                else if (g.owner) {
                    const own = button(T('gr_make_owner'), 'btn quiet', () => { if (confirm(T('gr_owner_sure', { u: u.username }))) act('owner', { user_id: u.id }); });
                    const off = button(T('gr_remove'), 'btn quiet', () => { if (confirm(T('gr_remove_sure', { u: u.username }))) act('remove', { user_id: u.id }); });
                    own.setAttribute('aria-label', `${own.textContent}: ${u.username}`); off.setAttribute('aria-label', `${off.textContent}: ${u.username}`);
                    li.append(own, off);
                }
                return li;
            }));
        };
        $('cx-ginfo').addEventListener('click', async () => {
            iout.textContent = '';
            personField($('cx-info-find'), (u) => act('add', { username: u.username }));
            await refresh().catch(() => {});
            if (groupNow() && !info.open) info.showModal();
        });
        $('cx-rename').addEventListener('submit', (e) => { e.preventDefault(); act('rename', { name: $('cx-rename-name').value }); });
        $('cx-leave').addEventListener('click', async () => {
            if (!confirm(T(inGroup.people.length === 1 ? 'gr_leave_last' : inGroup.owner ? 'gr_leave_owner' : 'gr_leave_sure'))) return;
            try { await leaveGroup(false); } catch (e) { iout.textContent = e.message; }
        });
        $('cx-drop').addEventListener('click', async () => {
            if (!confirm(T('gr_drop_sure', { g: inGroup.name }))) return;
            try { await doGroup('drop'); leave(); info.close(); history.replaceState(null, '', '#dm'); loadGroups(); } catch (e) { iout.textContent = e.message; }
        });
    }

    // ---- the options: who I blocked, the encryption ----
    if (IN) {
        const dlg = $('dm-options'), blockBtn = $('dm-block'), encBox = $('dm-enc');
        blockBtn.addEventListener('click', async () => {
            const u = cur();
            if (!u) return;
            const blocked = blockBtn.dataset.blocked === '1';
            if (!blocked && !confirm(T('dm_confirm_block', { u: u.username }))) return;
            try { await dm('', { action: blocked ? 'unblock' : 'block', user_id: u.id }); openDm(u); loadConvs(); } catch (e) { say(e.message); }
        });
        async function loadBlocks() {
            const list = $('dm-blocked');
            try {
                const { users } = await dm('?action=blocks');
                list.replaceChildren(...users.map((u) => {
                    const li = el('li', '', u.username), b = el('button', 'btn quiet', T('dm_unblock'));
                    b.type = 'button';
                    b.setAttribute('aria-label', `${b.textContent}: ${u.username}`);
                    b.addEventListener('click', async () => {
                        try { await dm('', { action: 'unblock', user_id: u.id }); } catch (e) { b.textContent = e.message; return; }
                        loadBlocks(); loadConvs();
                        if (cur() && cur().id === u.id) openDm(u);
                    });
                    li.append(b);
                    return li;
                }));
                if (!users.length) list.replaceChildren(el('li', '', T('dm_noblocks')));
            } catch (e) { list.replaceChildren(el('li', '', e.message)); }
        }
        // the encryption: on, off, the phrase on a new device, new keys for who lost the phrase
        const show = (...parts) => encBox.replaceChildren(...parts.map((p) => typeof p === 'string' ? el('p', '', p) : p));
        const changed = () => { loadEnc(); if (cur()) openDm(cur()); };
        async function loadEnc() {
            if (!window.crypto || !crypto.subtle) return show(T('dm_enc_none'));
            try {
                const { me, key } = await dm('?action=my_key');
                keep = keep || F.store(me);
                const set = (on) => async () => { try { await dm('', { action: 'enc', on }); changed(); } catch (e) { show(e.message); } };
                const fresh = button(T('dm_enc_new'), 'btn quiet', () => { if (confirm(T('dm_enc_new_sure'))) makeKeys(me, key.id); });
                if (!key) show(T('dm_enc_is_off'), button(T('dm_enc_on'), 'btn', () => makeKeys(me, null)));
                else if (!key.active) show(T('dm_enc_is_off'), button(T('dm_enc_on'), 'btn', set(true)));
                else {
                    const here = await recall('key:' + key.pub);
                    show(T(here ? 'dm_enc_is_on' : 'dm_enc_locked'), ...(here ? [] : [phraseForm(changed)]),
                        button(T('dm_enc_stop'), 'btn quiet', () => { if (confirm(T('dm_enc_stop_sure'))) set(false)(); }), fresh);
                }
            } catch (e) { show(e.message); }
        }
        async function makeKeys(me, replace) {
            show(T('dm_wait'));
            try {
                const phrase = F.newPhrase(), k = await F.newKeys(me, phrase);
                const saved = el('input'), label = el('label', 'dm-saved'), out = el('p');
                saved.type = 'checkbox';
                label.append(saved, el('span', '', T('dm_phrase_saved')));
                out.setAttribute('role', 'alert');
                const go = button(T('dm_enc_finish'), 'btn', async () => {
                    go.disabled = true;
                    try {
                        await keep.set('key:' + k.pub, k.priv);   // first here: a key nobody can use must not be switched on
                        await dm('', { action: 'key', public: k.pub, wrapped: k.wrapped, replace });
                        changed();
                    } catch (e) { out.textContent = e.message; }
                });
                go.disabled = true;
                saved.addEventListener('change', () => { go.disabled = !saved.checked; });
                show(T('dm_phrase_new'), el('output', 'dm-number', phrase), label, go, out);
            } catch (e) { show(e.message); }
        }
        $('dm-options-btn').addEventListener('click', () => { loadBlocks(); loadEnc(); dlg.showModal(); });
        dlg.addEventListener('close', () => encBox.replaceChildren());   // the phrase does not stay in the page
        $('dm-options-close').addEventListener('click', () => dlg.close());
    }

    // ---- start ----
    try { if (localStorage.getItem(TAB) === 'people') setTab('people'); } catch (e) { /* the rooms */ }
    (async () => {
        await checkSession();
        await fetchRooms();
        await Promise.all([loadConvs(), loadGroups()]);
        await route();
        startStream();
        if (IN) poll();
    })();
})();
