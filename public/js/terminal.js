// public/js/terminal.js — the window of the terminal: the line with its suggestion, the keys, the history, what is printed, and the editor nano.
// What the commands do: js/terminal-extra.js and js/commands.js. The look: css/terminale.css.

/** The sounds of an old terminal (command "suoni on|off"): off until asked for, made with WebAudio, no files. */
const TermSound = {
    KEY: 'vb_term_sound',
    // [frequency Hz, length s, start s, wave, volume]
    NOTES: { key: [[1500, 0.02, 0, 'square', 0.03]], enter: [[660, 0.04, 0, 'square', 0.04], [990, 0.05, 0.04, 'square', 0.04]], error: [[150, 0.22, 0, 'sawtooth', 0.06]],
        bell: [[880, 0.25, 0, 'sine', 0.2], [880, 0.25, 0.35, 'sine', 0.2], [1175, 0.5, 0.7, 'sine', 0.2]] },
    ctx: null,
    on: (() => { try { return localStorage.getItem('vb_term_sound') === '1'; } catch (e) { return false; } })(),
    set(v) { this.on = v; try { localStorage.setItem(this.KEY, v ? '1' : '0'); } catch (e) { /* private mode: until the page closes */ } },
    play(name, always = false) {   // always: the end of a timer
        if (!this.on && !always) return;
        try {
            this.ctx = this.ctx || new AudioContext();   // made at the first sound, which always follows a key press
            if (this.ctx.state === 'suspended') this.ctx.resume();
            for (const [f, len, at, wave, vol] of this.NOTES[name]) {
                const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
                o.type = wave; o.frequency.value = f;
                g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
                o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + len);
            }
        } catch (e) { /* no audio here */ }
    },
};

document.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const input = $('guest-cmd-input'), log = $('guest-term-log'), box = $('guest-term-box'), scroll = $('term-scroll'), prompt = $('term-prompt'), ghost = $('guest-ghost-text'), typed = $('term-typed'), wordBox = $('term-words');
    if (!input) return;

    // ---------- big letters (the command `ascii`) ----------
    let figletFontData = null;
    (async function loadFont() {
        try {
            const res = await fetch('assets/Slant.flf');
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            const text = await res.text();
            figletFontData = parseFLF(text);
        } catch (err) {
            console.warn("Local FIGlet font failed to load:", err);
        }
    })();

    function parseFLF(flfText) {
        const lines = flfText.split(/\r?\n/);
        const header = lines[0].split(" ");
        const hardblank = header[0].slice(-1);
        const height = parseInt(header[1], 10) || 0;
        const commentLines = parseInt(header[5], 10) || 0;
        
        const chars = {};
        let lineIdx = 1 + commentLines;

        for (let code = 32; code <= 126; code++) {
            const charLines = [];
            for (let h = 0; h < height; h++) {
                let line = lines[lineIdx++] || "";
                line = line.replace(/[@#]+$/, "").replaceAll(hardblank, " ");
                charLines.push(line);
            }
            chars[code] = charLines;
        }

        return { height, chars };
    }

    function renderNativeAscii(text) {
        if (!figletFontData) return null;
        
        const { height, chars } = figletFontData;
        const outputLines = Array(height).fill("");

        for (let i = 0; i < text.length; i++) {
            const code = text.charCodeAt(i);
            const charGlyph = chars[code] || chars[32];
            
            for (let h = 0; h < height; h++) {
                outputLines[h] += charGlyph[h] || "";
            }
        }

        return outputLines.join("\n");
    }

    // ---------- what is printed ----------
    let atEnd = true;   // somebody reading further up is not pulled down
    const toEnd = () => { scroll.scrollTop = scroll.scrollHeight; };
    scroll.addEventListener('scroll', () => { atEnd = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 30; }, { passive: true });
    new ResizeObserver(() => { if (atEnd) toEnd(); }).observe(scroll);

    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
    /** A piece of what a command prints (see js/terminal-extra.js); in plain text the addresses become links. */
    const piece = (x) => {
        if (x.cmd) { const b = el('button', x.dir ? 'cmd dir' : 'cmd', x.text); b.type = 'button'; b.dataset.cmd = x.cmd; return b; }
        if (x.b) return el('b', x.now ? 'now' : '', x.b);
        const s = document.createElement('span');
        for (const part of String(x).split(/(https?:\/\/[^\s<>"']+)/)) {
            if (!/^https?:\/\//.test(part)) { s.append(part); continue; }
            const a = el('a', '', part); a.href = part; a.target = '_blank'; a.rel = 'noopener noreferrer';
            s.append(a);
        }
        return s;
    };
    /** Prints a text or a list of pieces. mode: 'raw' (never translated), 'row', 'list', 'head', 'big' (css/terminale.css). */
    const print = (content, color = COLORS.WHITE, mode = '') => {
        const p = document.createElement('p');
        p.className = mode;
        p.style.color = color;
        p.translate = !/\braw\b/.test(mode);
        p.append(...(Array.isArray(content) ? content : [content]).map(piece));
        log.append(p);
        while (log.childElementCount > 2000) log.firstElementChild.remove();
        if (color === COLORS.ERROR) TermSound.play('error');
        if (atEnd) toEnd();
    };

    // ---------- the prompt: name@talvera:~/folder$ ----------
    let find = null;     // Ctrl+R, the search in the history: { found, i, old }
    const who = () => window.SESSION_STATE?.username || box.dataset.user;
    const paintPrompt = () => {
        if (find) prompt.replaceChildren(el('span', 'where', `(${termWord('search')}) `));
        else prompt.replaceChildren(el('span', 'who', who() + '@talvera:'), el('span', 'where', here().join('/')), '$ ');
        prompt.classList.remove('short');
        if (prompt.offsetWidth > input.offsetWidth * 0.6) prompt.classList.add('short');   // a phone: only the folder
        input.parentElement.style.setProperty('--prompt', prompt.getBoundingClientRect().width + 'px');
    };
    new ResizeObserver(paintPrompt).observe(input.parentElement);   // also when the window opens and when the letters change size
    document.fonts?.ready.then(paintPrompt);

    // ---------- the history: kept in this browser, without the lines of TERM_SECRET ----------
    const HISTORY = 'vb_term_history', MAX = 200;
    const past = termSaved(HISTORY, []).filter((l) => typeof l === 'string'), kept = [...past];
    const remember = (line) => {
        if (past[past.length - 1] !== line) { past.push(line); if (past.length > MAX) past.shift(); }
        let whole = line;
        try { whole = expandAliases(line); } catch (e) { /* a line with a mistake: as it is */ }
        if (TERM_SECRET.test(whole) || kept[kept.length - 1] === line) return;
        kept.push(line);
        if (kept.length > MAX) kept.shift();
        termKeep(HISTORY, kept);
    };

    window.Term = {
        print, history: past, get who() { return who() + '@talvera'; },
        clear: () => log.replaceChildren(),
        forget: () => { past.length = kept.length = 0; termKeep(HISTORY, []); },
        /** How many letters fit in a line. */
        columns: () => { const s = el('span', '', '0'.repeat(20)); log.append(s); const w = s.getBoundingClientRect().width / 20; s.remove(); return w ? Math.floor(log.clientWidth / w) : 50; },
    };

    // ---------- the line and its suggestion ----------
    const TOUCH = matchMedia('(pointer: coarse)');
    let tab = null;      // the words Tab goes round: { from, words, i }
    let back = null;     // going up in the history: { start: what was typed, i }
    const showGhost = () => {
        const line = input.value;
        typed.textContent = line;   // invisible: it only pushes the suggestion to its place
        ghost.textContent = !find && input.selectionStart === line.length && input.selectionEnd === line.length ? suggestion(line).slice(line.length) : '';
    };
    const setLine = (line) => { input.value = line; input.setSelectionRange(line.length, line.length); showGhost(); };
    /** The possible words (or old lines) under the line; the chosen one is marked. */
    const showWords = (words = [], chosen = -1, use = null) => {
        wordBox.hidden = !words.length;
        wordBox.replaceChildren(...words.map((w, i) => {
            const b = el('button', i === chosen ? 'word on' : 'word', w);
            b.type = 'button'; b.tabIndex = -1;
            b.addEventListener('click', () => { use(w); input.focus(); });
            return b;
        }));
        wordBox.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
        if (atEnd) toEnd();
    };
    const useWord = (from) => (w) => { setLine(input.value.slice(0, from) + w + (/\/"?$/.test(w) ? '' : ' ')); tab = null; showWords(); };
    const reset = () => { tab = back = null; showWords(); };
    const onTab = (step) => {
        if (!tab) {
            tab = { ...complete(input.value), i: 0 };
            if (tab.words.length === 1) { useWord(tab.from)(tab.words[0]); return; }
            if (!tab.words.length) { tab = null; return; }
            if (!input.value.slice(tab.from)) { showWords(tab.words, -1, useWord(tab.from)); tab.i = -1; return; }   // nothing typed yet: first the list
            tab.i = Math.max(0, tab.words.indexOf(suggestion(input.value).slice(tab.from)));
        } else {
            tab.i = (tab.i + step + tab.words.length) % tab.words.length;
            showWords(tab.words, tab.i, useWord(tab.from));
        }
        setLine(input.value.slice(0, tab.from) + tab.words[tab.i]);
        ghost.textContent = '';
    };
    /** Up and down go only through the lines that begin like what was typed. */
    const goBack = (step) => {
        back = back || { start: input.value, i: past.length };
        let i = back.i + step;
        while (i >= 0 && i < past.length && (!past[i].startsWith(back.start) || past[i] === input.value)) i += step;
        if (i < 0) return;
        back.i = Math.min(i, past.length);
        setLine(past[i] ?? back.start);
        ghost.textContent = '';
    };
    const search = () => {
        const word = input.value.toLowerCase();
        find.found = [...new Set([...past].reverse())].filter((l) => l.toLowerCase().includes(word)).slice(0, 8);
        find.i = 0;
        showWords(find.found, 0, (l) => stopSearch(l));
    };
    const startSearch = () => {
        find = { old: input.value };
        reset(); setLine(''); paintPrompt();
        search();
    };
    const stopSearch = (line = find.old) => { find = null; paintPrompt(); reset(); setLine(line); };

    input.addEventListener('input', () => {
        TermSound.play('key');
        if (/[\r\n]/.test(input.value)) input.value = input.value.replace(/\s*[\r\n]+\s*/g, ' ').trim();   // pasted: one line
        if (find) { typed.textContent = input.value; search(); return; }
        reset();
        showGhost();
        if (TOUCH.matches) { const c = complete(input.value); if (input.value.slice(c.from)) showWords(c.words.slice(0, 8), -1, useWord(c.from)); }   // a phone has no Tab key
    });
    document.addEventListener('selectionchange', () => { if (document.activeElement === input && !tab && !back) showGhost(); });   // the suggestion only at the end of the line

    // ---------- running ----------
    const echo = (line) => {
        const p = document.createElement('p');
        p.className = 'done'; p.translate = false;
        p.append(...[...prompt.childNodes].map((n) => n.cloneNode(true)), line);
        if (prompt.classList.contains('short')) p.classList.add('short');
        log.append(p);
    };
    let last = Promise.resolve();   // one command at a time, in the order they were typed
    const run = async (line) => {
        const cmd = line.split(/\s+/)[0].toLowerCase();
        if (!/^\/[a-z][\w-]*$/.test(cmd) || Object.hasOwn(commandHandlers, cmd)) { await handleCommand(line, print, renderNativeAscii); return; }
        // "/something" that is not a command of the terminal is for the chat server; a path (/bin/ls) is not
        try {
            const res = await fetch('api/uplink_send.php', {
                method: 'POST',
                // csrf.js adds X-CSRF-Token (and fetches it if not known yet)
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ message: line })
            });
            const data = await res.json();
            if (data.notice || data.error) out(print, String(data.notice || data.error), data.notice ? COLORS.WHITE : COLORS.ERROR);
        } catch (err) { say(print, 'offline', {}, COLORS.ERROR); }
    };
    const enter = () => {
        const line = input.value.trim();
        echo(line);
        reset(); setLine('');
        atEnd = true; toEnd();
        if (!line) return;
        TermSound.play('enter');
        remember(line);
        last = last.then(() => run(line)).then(paintPrompt);
    };

    // ---------- keys ----------
    const keys = {
        Enter: () => { if (find) stopSearch(find.found[find.i] ?? input.value); else enter(); },
        ArrowUp: () => { if (find) { find.i = Math.max(0, find.i - 1); showWords(find.found, find.i, stopSearch); } else goBack(-1); },
        ArrowDown: () => { if (find) { find.i = Math.min(find.found.length - 1, find.i + 1); showWords(find.found, find.i, stopSearch); } else goBack(1); },
        PageUp: () => scroll.scrollBy(0, -scroll.clientHeight * 0.9), PageDown: () => scroll.scrollBy(0, scroll.clientHeight * 0.9),
    };
    const ctrlKeys = {
        l: () => window.Term.clear(),
        c: () => { if (find) stopSearch(); echo(input.value + '^C'); reset(); setLine(''); last = Promise.resolve(); atEnd = true; toEnd(); },
        r: () => { if (find) { find.i = (find.i + 1) % Math.max(1, find.found.length); showWords(find.found, find.i, stopSearch); } else startSearch(); },
    };
    input.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        const key = e.key.toLowerCase(), end = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
        if (e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && Object.hasOwn(ctrlKeys, key)) {
            if (key === 'c' && (input.selectionStart !== input.selectionEnd || !getSelection().isCollapsed)) return;   // something is selected: copy it
            e.preventDefault(); ctrlKeys[key]();
        } else if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) {
            if (find || !input.value || (e.shiftKey && !tab)) return;   // empty line or Shift+Tab: the focus moves on, as everywhere
            e.preventDefault(); onTab(e.shiftKey ? -1 : 1);
        } else if (e.key === 'Escape' && (find || !wordBox.hidden)) {
            e.preventDefault(); e.stopPropagation(); if (find) stopSearch(); else reset();
        } else if ((e.key === 'ArrowRight' || e.key === 'End') && end && ghost.textContent && !e.shiftKey) {
            e.preventDefault(); setLine(suggestion(input.value));
        } else if (Object.hasOwn(keys, e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); keys[e.key](); }
    });
    // the size of the letters, inside this window only
    const SIZE = 'vb_term_size';
    let size = Number(termSaved(SIZE, 15)) || 15;
    const resize = (n) => { size = Math.max(10, Math.min(30, n)); box.style.setProperty('--term-size', size + 'px'); };
    resize(size);
    box.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && ['+', '=', '-', '0'].includes(e.key)) {
            e.preventDefault(); resize(e.key === '0' ? 15 : size + (e.key === '-' ? -1 : 1)); termKeep(SIZE, size); paintPrompt();
        } else if (e.target === box && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus();   // typing after a click on the text
    });
    box.addEventListener('click', (e) => {
        const cmd = e.target.closest('.cmd');
        if (cmd) { reset(); if (find) stopSearch(); setLine(cmd.dataset.cmd); input.focus(); atEnd = true; toEnd(); return; }
        if (e.target !== input && !e.target.closest('#nano-modal, a, .word') && getSelection().isCollapsed) input.focus({ preventScroll: true });   // a selected text stays selected
    });
    paintPrompt();
    wordBox.setAttribute('aria-label', termWord('words'));
    say(print, 'hello', { u: who() }, COLORS.WHITE);
    say(print, 'try');
});

/** The editor: opens a text over the terminal and calls onSave(text). Used by `nano` and by the File window. */
window.openNanoEditor = function (fileName, initialContent, onSave) {
    if (document.getElementById('nano-modal')) return;
    const make = (tag, cls, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
    const modal = make('div'), head = make('div', 'nano-head'), state = make('span'), area = make('textarea'), foot = make('div', 'nano-foot'), note = make('span');
    modal.id = 'nano-modal'; modal.translate = false;
    head.append(make('b', '', 'nano'), make('span', 'nano-name', fileName), state);
    area.value = initialContent; area.spellcheck = false; area.setAttribute('aria-label', fileName);
    note.setAttribute('role', 'status');
    let saved = area.value, warned = false;   // as the field gives it back: with other line ends it would look changed
    const close = () => {
        if (area.value !== saved && !warned) { warned = true; note.textContent = termWord('nano_lost'); return; }
        modal.remove();
        document.getElementById('guest-cmd-input')?.focus();
    };
    const save = () => { saved = area.value; onSave(saved); close(); };
    for (const [key, label, run] of [['Ctrl+S', 'nano_save', save], ['Esc', 'nano_exit', close]]) {
        const b = make('button'); b.type = 'button';
        b.append(make('b', '', key), ' ' + termWord(label));
        b.addEventListener('click', run);
        foot.append(b);
    }
    foot.append(note);
    modal.append(head, area, foot);
    document.getElementById('guest-term-box').append(modal);
    area.focus();
    area.addEventListener('input', () => { warned = false; note.textContent = ''; state.textContent = area.value === saved ? '' : termWord('nano_changed'); });
    modal.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
        if (key === 'escape' || (ctrl && key === 'x' && area.selectionStart === area.selectionEnd)) {   // with a selection Ctrl+X still cuts
            e.preventDefault();
            close();
        } else if (ctrl && (key === 's' || key === 'o')) {
            e.preventDefault();
            save();
        }
    });
};
