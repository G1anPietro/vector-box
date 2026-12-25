// public/js/uplink_feed.js

// The database writes the time in UTC: "2026-01-01 23:30:00" in the reader's own time (guestbook.js and dm.js use it too)
window.vbLocalStamp = (utc) => {
    const d = new Date(String(utc || '').replace(' ', 'T').replace(/Z?$/, 'Z'));
    return isNaN(d) ? String(utc || '') : new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
};

// The APIs answer in English: the refusals people meet most, in the language of the page (dm.js uses it too)
window.vbRefusal = (data) => {
    const left = data.code === 'restricted' && /(\d+) more minute/.exec(data.error);
    const key = left ? 'no_write_min' : { restricted: 'no_write', slow_down: 'no_fast', too_long: 'no_long', read_only: 'no_read_only', unknown_command: 'no_command', no_room: 'no_room',
        poll_usage: 'ch_help_poll', quote_gone: 'ch_quote_gone_send', blocked: 'dm_cannot' }[data.code];
    return key ? VBLang.t(key, { n: left && left[1] }) : data.error || VBLang.t('ch_send_fail');
};

document.addEventListener("DOMContentLoaded", () => {
    const chatLog = document.getElementById('uplink-chat-log');
    const chatInput = document.getElementById('chat-feed-input');
    const feedTermBox = document.getElementById('feed-term-box');
    const tabsContainer = document.getElementById('chat-room-tabs');

    if (!chatLog) return;

    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    };

    window.activeRoomId = 'general';
    window.chatRooms = [];
    
    const roomStates = {}; 
    const unreadCounts = {};

    let eventSource = null;
    let streamResumeId = 0;   // newest message id known before the stream starts
    let reconnectTimer = null;
    let chatHub = null;       // { url, token, cookie } from check_session.php, null = PHP stream only
    let hubLastEventId = '';  // resume point on the hub ("<boot>-<seq>")
    let hubFailures = 0;
    const HUB_MAX_FAILURES = 5;      // retries at 1, 2, 4, 8 s cover a hub restart (pm2)
    const HUB_RETRY_MS = 60 * 1000;  // on the PHP fallback, try the hub again every minute
    let isSubmitting = false;
    let isLoadingHistory = false;
    let usingHub = false;            // presence/typing only exist on the hub
    let lastTypingSent = 0;
    const typers = new Map();        // username -> expiry (ms) for the active room
    let onlineUsers = [];

    // Status line under the log: "● 3 online · alice is typing…" (hub only)
    const statusBar = document.createElement('div');
    statusBar.id = 'chat-status-bar';
    statusBar.style.cssText = 'display:none; font-size:0.72rem; color:var(--text-muted, #8ab4f8); padding:2px 6px; min-height:1.1em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; user-select:none;';
    const presenceSpan = document.createElement('span');
    const typingSpan = document.createElement('span');
    typingSpan.style.cssText = 'margin-left:10px; font-style:italic; color:var(--accent-color, #00f3ff);';
    statusBar.appendChild(presenceSpan);
    statusBar.appendChild(typingSpan);
    chatLog.insertAdjacentElement('afterend', statusBar);

    const renderStatusBar = () => {
        statusBar.style.display = usingHub ? 'block' : 'none';
        if (!usingHub) return;
        presenceSpan.textContent = VBLang.t('ch_online', { n: onlineUsers.length });
        presenceSpan.title = onlineUsers.join(', ');
        const now = Date.now();
        const names = [...typers].filter(([, exp]) => exp > now).map(([name]) => name);
        typingSpan.textContent = names.length === 0 ? ''
            : names.length === 1 ? VBLang.t('ch_typing1', { u: names[0] })
            : names.length <= 3 ? VBLang.t('ch_typingn', { u: names.join(', ') })
            : VBLang.t('ch_typing_many');
    };
    setInterval(() => {
        const now = Date.now();
        let changed = false;
        for (const [name, exp] of typers) if (exp <= now) { typers.delete(name); changed = true; }
        if (changed) renderStatusBar();
    }, 1000);

    window.SESSION_STATE = window.SESSION_STATE || { isAdmin: false, csrfToken: '' };

    // Fill `container` with the message text, turning http(s) URLs into links.
    // Built with text nodes only: user text never goes through innerHTML.
    const appendTextWithLinks = (container, text) => {
        const urlRegex = /https?:\/\/[^\s]+/g;
        const str = String(text);
        let last = 0;
        let match;
        while ((match = urlRegex.exec(str)) !== null) {
            if (match.index > last) {
                container.appendChild(document.createTextNode(str.slice(last, match.index)));
            }
            const a = document.createElement('a');
            a.href = match[0];
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.style.cssText = 'color: var(--accent-color, #00f3ff); text-decoration: underline; word-break: break-all;';
            a.textContent = match[0];
            container.appendChild(a);
            last = match.index + match[0].length;
        }
        if (last < str.length) {
            container.appendChild(document.createTextNode(str.slice(last)));
        }
    };

    const checkSessionState = async () => {
        try {
            const res = await fetch('api/check_session.php', { credentials: 'same-origin' });
            const data = await res.json();
            if (data) {
                window.SESSION_STATE.isAdmin = data.is_admin === 1;
                window.SESSION_STATE.csrfToken = data.csrf_token || '';
                window.SESSION_STATE.username = data.username || '';
                window.SESSION_STATE.loggedIn = !!data.logged_in;
                // cookie: true = same-origin hub, the token travels in an HttpOnly cookie (not in the URL)
                chatHub = data.chat_stream && data.chat_stream.url && (data.chat_stream.token || data.chat_stream.cookie)
                    ? data.chat_stream : null;

                if (typeof loadAdminCommandsIfEligible === 'function') {
                    loadAdminCommandsIfEligible();
                }
            }
        } catch (err) {
            console.error("Error checking session:", err);
        }
    };

    const getRoomState = (roomId) => {
        if (!roomStates[roomId]) {
            roomStates[roomId] = {
                messages: [],
                oldestId: 0,
                latestId: 0,
                hasMore: true,
                lastAppendedDate: null,
                isInitialized: false
            };
        }
        return roomStates[roomId];
    };

    const scrollToBottom = () => {
        requestAnimationFrame(() => {
            if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
            if (feedTermBox) feedTermBox.scrollTop = feedTermBox.scrollHeight;
        });
    };

    const localDay = (m) => m.date && vbLocalStamp(`${m.date} ${m.created_at}`).slice(0, 10);
    const formatDateLabel = (rawDate) => {
        if (!rawDate) return '';
        const today = vbLocalStamp(new Date().toISOString()).slice(0, 10);
        return rawDate === today ? VBLang.t('today') : rawDate;
    };

    const createDateSeparator = (dateStr) => {
        const div = document.createElement('div');
        div.className = 'date-separator';
        div.setAttribute('data-date', dateStr);
        div.style.cssText = 'text-align: center; color: var(--text-muted, #8ab4f8); font-size: 0.75rem; margin: 12px 0 6px 0; opacity: 0.9; font-weight: bold; user-select: none;';
        div.textContent = `─── ${formatDateLabel(dateStr)} ───`;
        return div;
    };

    // ---- @mentions -------------------------------------------------------
    const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mentionsMe = (data) => {
        const me = window.SESSION_STATE.username;
        if (!me || !data || !data.message || data.username === me) return false;
        return new RegExp(`(^|[^\\w@])@${escapeRegExp(me)}(?![\\w-])`, 'i').test(data.message);
    };

    const baseTitle = document.title;
    let unseenMentions = 0;
    const updateTitle = () => {
        document.title = unseenMentions > 0 ? `(${unseenMentions}) ${baseTitle}` : baseTitle;
    };
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { unseenMentions = 0; updateTitle(); }
    });

    // Called only for NEW live messages (not history)
    const notifyMention = (data) => {
        if (!document.hidden) return;
        unseenMentions++;
        updateTitle();
        if ('Notification' in window && Notification.permission === 'granted') {
            try {
                const n = new Notification(VBLang.t('ch_called', { u: data.username, r: data.room_id || 'general' }), {
                    body: String(data.message).slice(0, 140),
                    tag: `vb-mention-${data.id}`
                });
                n.onclick = () => { window.focus(); window.switchChatRoom(data.room_id || 'general'); n.close(); };
            } catch (err) {}
        }
    };

    // ---- quotes, polls, reactions ------------------------------------------
    const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🎉'];   // the same list as in api/chat_lib.php
    let replyTo = null;       // the message being answered: { id, username, message }

    // The answer being written, above the text field
    const replyBar = el('div', 'chat-replying');
    replyBar.hidden = true;
    chatInput?.closest('.os-row').insertAdjacentElement('beforebegin', replyBar);
    const setReply = (data) => {
        replyTo = data;
        replyBar.hidden = !data;
        if (!data) return;
        const off = el('button', 'chat-x', '×');
        off.type = 'button';
        off.setAttribute('aria-label', VBLang.t('ch_reply_off'));
        off.addEventListener('click', () => { setReply(null); chatInput.focus(); });
        replyBar.replaceChildren(el('span', '', VBLang.t('ch_replying', { u: data.username }) + ' ' + data.message), off);
        chatInput.focus();
    };

    /** Where this visitor may write: not in the rooms of the announcements. Voting and reacting need an account too. */
    const mayWrite = (roomId) => {
        const room = window.chatRooms.find((r) => r.id === roomId);
        return window.SESSION_STATE.isAdmin || !(roomId === 'announcements' || roomId === 'news' || (room && Number(room.is_private) === 1));
    };
    const mayReact = (roomId) => window.SESSION_STATE.loggedIn && mayWrite(roomId);

    // The numbers of a message changed. An answer older than what is shown is dropped; without "my" (the hub speaks to everybody) my own choices stay.
    const handleUpdate = (u) => {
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

    const say = (message, kind) => appendMessageToUI({
        created_at: new Date().toTimeString().slice(0, 8), username: 'SYSTEM', message: `>> ${message}`
    }, getRoomState(window.activeRoomId), kind);

    const react = async (body) => {
        try {
            const res = await fetch('api/chat_react.php', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body)
            });
            const data = await res.json();
            if (data.success) handleUpdate(data.update);
            else say(window.vbRefusal(data), true);
        } catch (err) { say(VBLang.t('ch_send_fail'), true); }
    };

    const reactionButton = (data, emoji, n) => {
        const mine = (data.my || []).includes(emoji);
        const b = el('button', 'chat-chip', n ? `${emoji} ${n}` : emoji);
        b.type = 'button';
        b.dataset.k = 'e' + emoji;
        b.setAttribute('aria-pressed', String(mine));
        b.disabled = !mayReact(data.room_id);
        b.addEventListener('click', () => react({ action: 'react', id: data.id, emoji, on: !(data.my || []).includes(emoji) }));
        return b;
    };

    // Poll and reactions, under the text. Drawn again at every change: the keyboard stays on the button it was on.
    const renderExtras = (p, data) => {
        let box = p.querySelector('.chat-extras');
        if (!box) { box = el('div', 'chat-extras'); p.appendChild(box); }
        const focus = box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
        box.replaceChildren();
        if (data.poll) {
            const total = data.poll.votes.reduce((a, b) => a + b, 0);
            const poll = el('div', 'chat-poll');
            poll.setAttribute('role', 'group');
            poll.setAttribute('aria-label', data.message);
            data.poll.options.forEach((text, i) => {
                const n = data.poll.votes[i], b = el('button', 'chat-choice');
                b.type = 'button';
                b.dataset.k = 'v' + i;
                b.append(el('span', '', text), el('b', '', String(n)));
                b.style.setProperty('--part', `${total ? Math.round(100 * n / total) : 0}%`);
                b.setAttribute('aria-pressed', String(data.poll.mine === i));
                b.disabled = !mayReact(data.room_id);
                b.addEventListener('click', () => { if (data.poll.mine !== i) react({ action: 'vote', id: data.id, choice: i }); });
                poll.appendChild(b);
            });
            const votes = VBLang.t(total === 1 ? 'ch_vote1' : 'ch_votes', { n: total });
            poll.appendChild(el('small', '', window.SESSION_STATE.loggedIn ? votes : `${votes} · ${VBLang.t('ch_vote_login')}`));
            box.appendChild(poll);
        }
        EMOJI.filter((e) => data.reactions && data.reactions[e]).forEach((e) => box.appendChild(reactionButton(data, e, data.reactions[e])));
        if (focus) [...box.querySelectorAll('[data-k]')].find((b) => b.dataset.k === focus)?.focus();
    };

    // "⋯" next to a message: answer it, react to it. One open at a time.
    const actionsButton = (p, data) => {
        const b = el('button', 'chat-x chat-more', '⋯');
        b.type = 'button';
        b.setAttribute('aria-label', VBLang.t('ch_actions', { u: data.username }));
        b.setAttribute('aria-expanded', 'false');
        const close = () => { p.querySelector('.chat-actions')?.remove(); b.setAttribute('aria-expanded', 'false'); };
        b.addEventListener('click', () => {
            const wasOpen = b.getAttribute('aria-expanded') === 'true';
            chatLog.querySelectorAll('.chat-more[aria-expanded="true"]').forEach((x) => { x.setAttribute('aria-expanded', 'false'); x.closest('.chat-msg-row').querySelector('.chat-actions')?.remove(); });
            if (wasOpen) return;
            const box = el('div', 'chat-actions');
            const reply = el('button', 'chat-chip', VBLang.t('ch_reply'));
            reply.type = 'button';
            reply.addEventListener('click', () => { close(); setReply(data); });
            box.appendChild(reply);
            if (mayReact(data.room_id)) EMOJI.forEach((e) => {
                const c = reactionButton(data, e, 0);
                c.addEventListener('click', () => { close(); b.focus(); });
                box.appendChild(c);
            });
            p.appendChild(box);
            b.setAttribute('aria-expanded', 'true');
            box.scrollIntoView({ block: 'nearest' });
        });
        return b;
    };

    const quoteElement = (reply) => {
        if (reply.deleted) return el('span', 'chat-quote', VBLang.t('ch_quote_gone'));
        const q = el('button', 'chat-quote', `${reply.username}: ${reply.text}`);
        q.type = 'button';
        q.addEventListener('click', () => document.getElementById(`msg-${reply.id}`)?.scrollIntoView({ block: 'center' }));
        return q;
    };

    // Names for @-completion: online users + recent authors
    const knownNames = () => {
        const names = new Set(onlineUsers);
        Object.values(roomStates).forEach((st) => st.messages.slice(-100).forEach((m) => m.username && names.add(m.username)));
        names.delete(window.SESSION_STATE.username);
        return [...names].sort();
    };

    const createMessageElement = (data, isError = false) => {
        const p = document.createElement('p');
        if (data.id) p.id = `msg-${data.id}`;
        p.className = 'chat-msg-row';
        if (!isError && mentionsMe(data)) {
            p.classList.add('chat-mention');
            p.style.cssText = 'background: rgba(255, 200, 0, 0.10); border-left: 2px solid #ffc800; padding-left: 4px;';
        }

        const prefixContainer = document.createElement('span');
        prefixContainer.className = 'chat-msg-prefix';

        if (window.SESSION_STATE.isAdmin && data.id && !isError) {
            const delBtn = document.createElement('button');
            delBtn.textContent = '[X]';
            delBtn.title = VBLang.t('ch_delete');
            delBtn.className = 'chat-del-btn';
            delBtn.addEventListener('click', async () => {
                try {
                    const res = await fetch('api/delete_message.php', {
                        method: 'POST',
                        // csrf.js adds X-CSRF-Token
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ id: data.id })
                    });
                    const resData = await res.json();
                    if (resData.success) handleDeletedMessage({ id: data.id, room_id: data.room_id || 'general' });
                } catch (err) {}
            });
            prefixContainer.appendChild(delBtn);
        }

        // Everybody else can tell the administrators (not for one's own messages)
        if (!window.SESSION_STATE.isAdmin && data.id && !isError && data.username !== window.SESSION_STATE.username) {
            prefixContainer.appendChild(window.vbReportButton('chat', data.id));
        }

        const timeSpan = document.createElement('span');
        timeSpan.className = 'chat-time-tag';
        timeSpan.textContent = `[${(data.date ? vbLocalStamp(`${data.date} ${data.created_at}`).slice(11) : data.created_at) || 'LOGGED'}]`;

        // a registered name opens the profile (guest_ is reserved to the guests)
        const known = data.id && data.username && !/^guest_/i.test(data.username);
        const userSpan = document.createElement(known ? 'a' : 'span');
        if (known) userSpan.href = `pages/profilo.php?u=${encodeURIComponent(data.username)}`;
        userSpan.className = 'chat-user-tag';
        userSpan.textContent = `${data.username || 'guest'}:`;

        prefixContainer.appendChild(timeSpan);
        prefixContainer.appendChild(userSpan);

        const textSpan = document.createElement('span');
        textSpan.className = 'chat-msg-body'; textSpan.translate = false;
        // isError: true = red warning, 'notice' = green confirmation (e.g. moderation commands)
        if (isError) textSpan.style.color = isError === 'notice' ? 'var(--ok, #33ff77)' : 'var(--no, #ff3333)';
        appendTextWithLinks(textSpan, data.message || '');

        if (data.reply) p.appendChild(quoteElement(data.reply));
        p.appendChild(prefixContainer);
        p.appendChild(textSpan);
        if (data.id) {
            if (mayWrite(data.room_id)) p.appendChild(actionsButton(p, data));
            renderExtras(p, data);
        }

        return p;
    };

    const renderRoomTabs = () => {
        if (!tabsContainer) return;
        tabsContainer.innerHTML = '';

        window.chatRooms.forEach(room => {
            const tabBtn = document.createElement('button');
            tabBtn.className = `chat-tab ${room.id === window.activeRoomId ? 'active' : ''}`;
            const tabLabel = document.createElement('span');
            tabLabel.textContent = `#${room.name}`;
            tabBtn.appendChild(tabLabel);

            if (unreadCounts[room.id] > 0 && room.id !== window.activeRoomId) {
                const badge = document.createElement('span');
                badge.className = 'unread-badge';
                badge.textContent = unreadCounts[room.id];
                tabBtn.appendChild(badge);
            }

            tabBtn.addEventListener('click', () => window.switchChatRoom(room.id));
            tabsContainer.appendChild(tabBtn);
        });
    };

    const appendMessageToUI = (data, state, isError = false) => {
        const day = localDay(data);
        if (day && day !== state.lastAppendedDate) {
            chatLog.appendChild(createDateSeparator(day));
            state.lastAppendedDate = day;
        }
        chatLog.appendChild(createMessageElement(data, isError));
        scrollToBottom();
    };

    const renderFullBuffer = (state) => {
        chatLog.innerHTML = '';
        state.lastAppendedDate = null;
        
        state.messages.forEach(msg => {
            const day = localDay(msg);
            if (day && day !== state.lastAppendedDate) {
                chatLog.appendChild(createDateSeparator(day));
                state.lastAppendedDate = day;
            }
            chatLog.appendChild(createMessageElement(msg));
        });
        scrollToBottom();
    };

    const prependMessages = (state, newMessages) => {
        const oldScrollHeight = chatLog.scrollHeight;
        const fragment = document.createDocumentFragment();

        let currentGroupDate = null;

        newMessages.forEach(msg => {
            const day = localDay(msg);
            if (day && day !== currentGroupDate) {
                currentGroupDate = day;
                fragment.appendChild(createDateSeparator(day));
            }
            fragment.appendChild(createMessageElement(msg));
        });

        const top = chatLog.firstElementChild;
        if (top && top.className === 'date-separator' && top.dataset.date === currentGroupDate) top.remove();   // the same day goes on
        chatLog.insertBefore(fragment, chatLog.firstChild);
        chatLog.scrollTop = chatLog.scrollHeight - oldScrollHeight;
    };

    const loadOlderHistory = async () => {
        const roomId = window.activeRoomId;
        const state = getRoomState(roomId);
        if (isLoadingHistory || !state.hasMore || !state.oldestId) return false;

        isLoadingHistory = true;
        try {
            const res = await fetch(`api/get_feed.php?room_id=${roomId}&before_id=${state.oldestId}&limit=25`);
            const data = await res.json();

            if (data.success && data.messages.length > 0) {
                state.messages = [...data.messages, ...state.messages];
                state.oldestId = data.messages[0].id;
                state.hasMore = data.has_more;
                if (roomId !== window.activeRoomId) return false;   // another room was opened meanwhile
                prependMessages(state, data.messages);
                return true;
            } else {
                state.hasMore = false;
                return false;
            }
        } catch (err) {
            return false;
        } finally {
            isLoadingHistory = false;
        }
    };

    const fillFeedToOverflow = async () => {
        const roomId = window.activeRoomId;
        const state = getRoomState(roomId);

        if (!state.isInitialized) {
            try {
                const res = await fetch(`api/get_feed.php?room_id=${roomId}&limit=25`);
                const data = await res.json();

                state.isInitialized = true;
                if (data.success && data.latest_id > streamResumeId) {
                    streamResumeId = data.latest_id;
                }
                if (data.success && data.messages.length > 0) {
                    const last = data.messages[data.messages.length - 1].id;
                    state.messages = [...data.messages, ...state.messages.filter((m) => m.id > last)];   // some may have come from the stream meanwhile
                    state.oldestId = data.messages[0].id;
                    state.latestId = state.messages[state.messages.length - 1].id;
                    state.hasMore = data.has_more;
                } else {
                    state.hasMore = false;
                }
            } catch (err) {}
            if (roomId !== window.activeRoomId) return;   // another room was opened meanwhile: this one is drawn when it comes back
        }

        renderFullBuffer(state);

        let safetyCap = 0;
        while (state.hasMore && chatLog.scrollHeight <= chatLog.clientHeight + 100 && safetyCap < 10) {
            safetyCap++;
            const loadedMore = await loadOlderHistory();
            if (!loadedMore) break;
        }
    };

    chatLog.addEventListener('scroll', () => {
        if (chatLog.scrollTop < 30) {
            loadOlderHistory();
        }
    });

    if (typeof ResizeObserver !== 'undefined') {
        const resizeObserver = new ResizeObserver(() => {
            const state = getRoomState(window.activeRoomId);
            if (state.hasMore && chatLog.scrollHeight <= chatLog.clientHeight + 50) {
                fillFeedToOverflow();
            }
        });
        resizeObserver.observe(chatLog);
    }

    window.switchChatRoom = async (roomId) => {
        setReply(null);
        window.activeRoomId = roomId;
        typers.clear();
        renderStatusBar();
        unreadCounts[roomId] = 0;
        renderRoomTabs();
        await fillFeedToOverflow();
    };

    window.fetchChatRooms = async () => {
        try {
            const res = await fetch('api/rooms.php');
            const data = await res.json();
            if (data.success) {
                window.chatRooms = data.rooms;
                renderRoomTabs();
            }
        } catch (err) {}
    };

    const handleIncomingMessage = (data) => {
        if (!data || !data.id) return;
        if (data.id > streamResumeId) streamResumeId = data.id;
        const rId = data.room_id || 'general';
        const state = getRoomState(rId);
        if (data.id <= state.latestId) return; // already shown (history or replay)

        state.latestId = data.id;
        state.messages.push(data);
        if (mentionsMe(data)) notifyMention(data);
        if (typers.delete(data.username)) renderStatusBar();

        if (rId === window.activeRoomId) {
            appendMessageToUI(data, state);
        } else {
            unreadCounts[rId] = (unreadCounts[rId] || 0) + 1;
            renderRoomTabs();
        }
    };

    const handleDeletedMessage = (data) => {
        if (!data || !data.id) return;
        const state = roomStates[data.room_id];
        if (state) state.messages = state.messages.filter((m) => m.id !== data.id);
        document.getElementById(`msg-${data.id}`)?.remove();
        if (replyTo && replyTo.id === data.id) setReply(null);
        // no quote keeps the words of a removed message
        (state ? state.messages : []).filter((m) => m.reply && m.reply.id === data.id && !m.reply.deleted).forEach((m) => {
            m.reply = { id: data.id, deleted: true };
            document.querySelector(`#msg-${m.id} .chat-quote`)?.replaceWith(quoteElement(m.reply));
        });
    };

    // The hub could not replay what we missed (first connect, Node restart, long
    // disconnect): pull the active room from PHP and mark the others stale.
    const resyncFromServer = async () => {
        Object.keys(roomStates).forEach((rId) => {
            if (rId !== window.activeRoomId) {
                roomStates[rId].isInitialized = false;
                roomStates[rId].messages = [];
                roomStates[rId].latestId = 0;
            }
        });
        try {
            const rId = window.activeRoomId;
            const res = await fetch(`api/get_feed.php?room_id=${encodeURIComponent(rId)}&limit=25`);
            const data = await res.json();
            if (!data.success || rId !== window.activeRoomId) return;
            const state = getRoomState(rId);
            data.messages.forEach(handleUpdate);   // votes and reactions we did not hear about
            const fresh = data.messages.filter((m) => m.id > state.latestId);
            if (fresh.length === data.messages.length && state.latestId > 0 && fresh.length > 0) {
                // Missed more than one page: rebuild the room from scratch
                state.messages = data.messages;
                state.oldestId = data.messages[0].id;
                state.latestId = data.messages[data.messages.length - 1].id;
                state.hasMore = data.has_more;
                renderFullBuffer(state);
            } else {
                fresh.forEach(handleIncomingMessage);
            }
        } catch (err) {}
    };

    const startStream = () => {
        clearTimeout(reconnectTimer);
        if (chatHub && hubFailures < HUB_MAX_FAILURES) {
            initHubSSE();
        } else {
            initSSE();
            // Node hub configured but failing: try it again later
            if (chatHub) {
                reconnectTimer = setTimeout(() => { hubFailures = 0; startStream(); }, HUB_RETRY_MS);
            }
        }
    };

    // Preferred: one SSE connection to the Node chat hub (pushes new + deleted messages).
    // Hub tokens are single-use: every (re)connect fetches a fresh one, and the browser's
    // own automatic reconnect (which would reuse the old URL) is never relied on.
    const initHubSSE = async () => {
        if (eventSource) eventSource.close();
        eventSource = null;
        if (chatHub && chatHub.used) {
            await checkSessionState();
            if (!chatHub) { startStream(); return; }
        }
        if (eventSource) return; // another start won the race
        chatHub.used = true;

        const url = new URL(chatHub.url, location.href);
        if (!chatHub.cookie) url.searchParams.set('token', chatHub.token);
        if (hubLastEventId) url.searchParams.set('last_id', hubLastEventId);

        const es = new EventSource(url.href);
        eventSource = es;
        const track = (event) => { if (event.lastEventId) hubLastEventId = event.lastEventId; };

        es.onopen = () => { hubFailures = 0; usingHub = true; renderStatusBar(); };
        es.addEventListener('presence', (event) => {
            try {
                const data = JSON.parse(event.data);
                onlineUsers = Array.isArray(data.users) ? data.users.map(String) : [];
                renderStatusBar();
            } catch (err) {}
        });
        es.addEventListener('typing', (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.room_id !== window.activeRoomId || !data.username) return;
                typers.set(String(data.username), Date.now() + 4000);
                renderStatusBar();
            } catch (err) {}
        });
        es.onmessage = (event) => {
            track(event);
            try { handleIncomingMessage(JSON.parse(event.data)); } catch (err) {}
        };
        es.addEventListener('delete', (event) => {
            track(event);
            try { handleDeletedMessage(JSON.parse(event.data)); } catch (err) {}
        });
        es.addEventListener('update', (event) => {
            track(event);
            try { handleUpdate(JSON.parse(event.data)); } catch (err) {}
        });
        es.addEventListener('ready', (event) => {
            track(event);
            resyncFromServer();
        });
        es.onerror = async () => {
            if (es !== eventSource) return;
            hubFailures++; // reset by onopen
            // Never let the browser retry with the same (already used) token: close, and
            // reconnect with a fresh token and last_id (startStream falls back to PHP once
            // HUB_MAX_FAILURES is reached).
            es.close();
            clearTimeout(reconnectTimer);
            const delay = 1000 * Math.min(8, 2 ** (hubFailures - 1));
            reconnectTimer = setTimeout(() => { if (es === eventSource) startStream(); }, delay);
        };
    };

    // Fallback: PHP stream. Event ids are message ids, so the browser's automatic
    // reconnect (Last-Event-ID) resumes without gaps.
    const initSSE = () => {
        if (eventSource) eventSource.close();
        usingHub = false;
        typers.clear();
        renderStatusBar();

        eventSource = new EventSource(`api/uplink_stream.php?last_id=${encodeURIComponent(streamResumeId)}`);

        eventSource.addEventListener('delete', (event) => {
            try { handleDeletedMessage(JSON.parse(event.data)); } catch (err) {}
        });
        eventSource.addEventListener('update', (event) => {
            try { handleUpdate(JSON.parse(event.data)); } catch (err) {}
        });
        eventSource.onmessage = (event) => {
            if (event.lastEventId) streamResumeId = Math.max(streamResumeId, Number(event.lastEventId) || 0);
            if (!event.data || !event.data.trim()) return;
            try {
                handleIncomingMessage(JSON.parse(event.data));
            } catch (err) {
                // Ignore malformed frames
            }
        };

        let lastReady = 0;
        eventSource.addEventListener('ready', (event) => {
            // a cycle lasts 20 s and says again the changes of the last minute: after a longer sleep, ask for them
            if (lastReady && Date.now() - lastReady > 60000) resyncFromServer();
            lastReady = Date.now();
            if (event.lastEventId) streamResumeId = Math.max(streamResumeId, Number(event.lastEventId) || 0);
        });

        const es = eventSource;
        es.onerror = () => {
            if (es !== eventSource) return;
            // CONNECTING = the browser retries by itself (with Last-Event-ID).
            // CLOSED = HTTP error: rebuild the stream ourselves from the last id we saw.
            if (es.readyState === EventSource.CLOSED) {
                clearTimeout(reconnectTimer);
                reconnectTimer = setTimeout(startStream, 3000);
            }
        };
    };

    if (chatInput) {
        // Tell others we're typing (hub only, at most every 2.5s, not for /commands)
        chatInput.addEventListener('input', () => {
            const v = chatInput.value;
            if (!usingHub || !v.trim() || v.startsWith('/')) return;
            const now = Date.now();
            if (now - lastTypingSent < 2500) return;
            lastTypingSent = now;
            fetch('api/chat_typing.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ room_id: window.activeRoomId })
            }).catch(() => {});
        });

        document.getElementById('chat-send-btn')?.addEventListener('click', () => chatInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })));
        chatInput.addEventListener('keydown', async (e) => {
            // Tab: complete @name from online users / recent authors
            if (e.key === 'Tab') {
                const pos = chatInput.selectionStart;
                const before = chatInput.value.slice(0, pos);
                const m = /@([\w-]*)$/.exec(before);
                if (!m) return;
                e.preventDefault();
                const match = knownNames().find((n) => n.toLowerCase().startsWith(m[1].toLowerCase()));
                if (!match) return;
                const after = chatInput.value.slice(pos);
                const insert = `@${match} `;
                chatInput.value = before.slice(0, before.length - m[0].length) + insert + after;
                const caret = pos - m[0].length + insert.length;
                chatInput.setSelectionRange(caret, caret);
                return;
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                const text = chatInput.value.trim();
                if (!text || isSubmitting) return;

                if (text.toLowerCase() === '/help') {
                    chatInput.value = '';
                    ['ch_help_poll', 'ch_help_more', 'ch_help_mention'].forEach((k) => say(VBLang.t(k), 'notice'));
                    return;
                }

                // Local command: enable desktop notifications for @mentions
                if (text.toLowerCase() === '/notify') {
                    chatInput.value = '';
                    if (!('Notification' in window)) {
                        say(VBLang.t('ch_notify_none'), true);
                    } else {
                        const perm = await Notification.requestPermission();
                        if (perm === 'granted') say(VBLang.t('ch_notify_on'), 'notice');
                        else say(VBLang.t('ch_notify_off'), true);
                    }
                    return;
                }

                isSubmitting = true;
                try {
                    // csrf.js adds X-CSRF-Token
                    const headers = { 'Content-Type': 'application/json' };

                    const res = await fetch('api/uplink_send.php', {
                        method: 'POST',
                        headers: headers,
                        credentials: 'same-origin',
                        body: JSON.stringify({ message: text, room_id: window.activeRoomId, reply_to: replyTo ? replyTo.id : undefined })
                    });
                    
                    const responseText = await res.text();
                    let data = {};
                    try {
                        data = JSON.parse(responseText);
                    } catch (parseErr) {
                        console.error("Server raw response:", responseText);
                        data = { success: false, error: "Server returned non-JSON response." };
                    }

                    if (data.code === 'quote_gone') setReply(null);
                    if (data.success) {
                        chatInput.value = '';
                        setReply(null);
                        if (data.notice) say(data.notice, 'notice');
                    } else {
                        say(`${VBLang.t('warning')}: ${window.vbRefusal(data)}`, true);
                    }
                } catch (err) {
                    console.error("Send Error:", err);
                } finally {
                    isSubmitting = false;
                    chatInput.focus();
                }
            }
        });
    }

    const init = async () => {
        await checkSessionState();
        await window.fetchChatRooms();
        await window.switchChatRoom('general');
        startStream();
    };

    init();
});