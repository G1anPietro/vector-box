// public/js/commands.js — the terminal of desktop.php: its files (kept in this browser), the session, the themes and the commands of the site. The shell and the other commands: js/terminal-extra.js.

const baseSystemCommands = [];   // js/terminal-extra.js and js/admin_commands.js fill it

// the colours are in css/terminale.css; the red ones do not go into a "|" or a file
const COLORS = {
    PRIMARY: "var(--term-ink)",
    INFO: "var(--term-soft)",
    CYAN: "var(--accent-color)",
    WARNING: "var(--term-warn)",
    ERROR: "var(--term-bad)",
    WHITE: "var(--term-ink)"
};

/** `help` for the admin only. */
const ADMIN_HELP = {
    "/ban": "Permanently ban user from system. Usage: /ban <username>",
    "/timeout": "Temporarily restrict user for specified minutes. Usage: /timeout <username> [minutes]",
    "/delmsg": "Delete a reported message of a chat group. Usage: /delmsg <number>",
    "/unban": "Restore access for banned or timed-out user. Usage: /unban <username>",
    "/grantbook": "Grant book reader permissions to a user. Usage: /grantbook <username>",
    "/revokebook": "Revoke book reader permissions from a user. Usage: /revokebook <username>",
    "/grantcv": "Let a user see the CV page. Usage: /grantcv <username>",
    "/donor": "Record who donated, by hand. Usage: /donor add <amount> [user=<username>] [name=<shown name>] [public] [date=YYYY-MM-DD] | /donor list | /donor remove <id>",
    "/badge": "Give or take the supporter badge by hand. Usage: /badge add|remove <username>",
    "/adsfree": "Accounts that never see ads. Usage: /adsfree add|remove <username> | /adsfree list",
    "/revokecv": "Hide the CV page from a user. Usage: /revokecv <username>",
};

// Default File System Blueprint
const defaultFileSystem = {
    '~': {
        type: 'dir',
        children: {
            'motd.txt': { type: 'file', content: "====================================================\n  WELCOME TO VECTOR-BOX NODE v2.4.0 (AARCH64)\n  ALL CONNECTIONS ARE MONITORED AND LOGGED.\n====================================================" },
            'system.log': { type: 'file', content: "[2026-10-20 09:14:02] AUTH_FAIL: root from 192.168.1.45\n[2026-10-20 09:15:11] SERVICE_RESTART: nginx.service\n[2026-10-20 09:22:00] FIREWALL_RULE: DROPPED PACKET FROM 10.0.0.12\n[2026-10-20 10:00:00] TELEMETRY_SYNC: OK\n[2026-10-29 10:45:00] ARG_KEY_LEAK: VECTOR-2026" },
            'credits.txt': { type: 'file', content: "DEVELOPED BY: VECTOR-BOX CORE TEAM\nSYSTEM ARCHITECTURE: PURE JS / PHP TELEMETRY\nVISUAL ENGINE: CRT OVERLAY + MATRIX CANVAS" },
            'chat': {
                type: 'dir',
                children: {
                    'general.log': { type: 'file', content: "=== VIRTUAL UPLINK STREAM: #general ===\nType 'join general' to connect terminal input." },
                    'dev.log': { type: 'file', content: "=== VIRTUAL UPLINK STREAM: #dev ===\nType 'join dev' to connect terminal input." },
                    'lounge.log': { type: 'file', content: "=== VIRTUAL UPLINK STREAM: #lounge ===\nType 'join lounge' to connect terminal input." }
                }
            },
            '.config': {
                type: 'dir',
                children: {
                    'rice.conf': { 
                        type: 'file', 
                        content: `# Vector-OS Rice Configuration File\ntheme = cyberpunk\nbg_color = #06080c\naccent_color = #00ff66\nborder_color = rgba(0, 255, 102, 0.3)\ntext_muted = #8ab4f8\nprompt_color = #00ff66\npanel_bg = rgba(10, 14, 22, 0.95)\nmatrix_color = #00ff66\n` 
                    }
                }
            }
        }
    }
};

const STORAGE_KEY = 'vectorbox_vfs';

function loadFileSystem() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) return JSON.parse(saved);
    } catch (e) {
        console.warn("Failed to load VFS from storage:", e);
    }
    return defaultFileSystem;
}

/** Saves the files and tells who shows them (js/os-file.js). False: the browser has no room left. */
function saveFileSystem() {
    let saved = true;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(fileSystem));
    } catch (e) {
        console.warn("Failed to save VFS to storage:", e);
        saved = false;
    }
    window.dispatchEvent(new Event('vb-files'));
    return saved;
}

const fileSystem = loadFileSystem();
if (fileSystem['~']?.children) fileSystem['~'].children['.guest_00000000'] ??= { type: 'file', content: 'T0RSQURFSw==' };
let currentPath = ['~'];

async function fetchChatRooms() {
    try { const d = await (await fetch('api/rooms.php')).json(); if (d.success) window.chatRooms = d.rooms; } catch (e) { /* offline: the rooms known until now */ }
}

function syncVFSChannelLogs() {
    if (!fileSystem['~']?.children) return;
    if (fileSystem['~'].children['chat']?.type !== 'dir') {
        fileSystem['~'].children['chat'] = { type: 'dir', children: {} };
    }
    const chatDir = fileSystem['~'].children['chat'].children;
    const rooms = window.chatRooms || [{ id: 'general' }, { id: 'dev' }, { id: 'lounge' }];
    
    rooms.forEach(r => {
        const fileName = `${r.id}.log`;
        if (!chatDir[fileName]) {
            chatDir[fileName] = {
                type: 'file',
                content: `=== VIRTUAL UPLINK STREAM: #${r.id} ===\nType 'join ${r.id}' to connect buffer.`,
                t: Date.now()
            };
        }
    });
    saveFileSystem();
}

function getCurrentDir() {
    let current = fileSystem;
    for (const folder of currentPath) {
        if (current[folder] && current[folder].type === 'dir') {
            current = current[folder].children;
        }
    }
    return current;
}

function resolvePath(pathStr) {
    if (!pathStr) return { dir: getCurrentDir(), name: "" };
    
    const parts = pathStr.split('/').filter(Boolean);
    let current = getCurrentDir();
    
    if (pathStr.startsWith('~')) {
        current = fileSystem['~'].children;
        parts.shift();
    }

    for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        if (current[p] && current[p].type === 'dir') {
            current = current[p].children;
        } else {
            return null;
        }
    }

    return {
        dir: current,
        name: parts[parts.length - 1] || ""
    };
}

function getAvailableCommands() {
    return baseSystemCommands;
}

window.SESSION_STATE = { isAdmin: false, csrfToken: '' };
/** Who is here: the prompt, the wall (js/guestbook.js) and, for the admin, their commands. */
async function loadSession() {
    try {
        const d = await (await fetch('api/check_session.php', { credentials: 'same-origin' })).json();
        Object.assign(window.SESSION_STATE, { isAdmin: d.is_admin === 1, csrfToken: d.csrf_token || '', username: d.username || '', loggedIn: !!d.logged_in });
    } catch (e) { return; /* offline: a guest */ }
    if (!window.SESSION_STATE.isAdmin) return;
    const script = document.createElement('script');
    script.src = 'js/admin_commands.js';
    document.head.appendChild(script);
}

const themeNames = () => Object.keys(window.THEMES || {});

function applyRiceTheme(themeName) {
    if (window.THEMES && window.THEMES[themeName] && typeof window.setSystemTheme === 'function') {
        window.setSystemTheme(themeName);      // a built-in theme: shown, and saved on the account (synced with menu and settings)
    } else if (typeof window.applySystemTheme === 'function') {
        window.applySystemTheme(themeName);    // a custom `rice add` theme stays in this browser
    } else {
        document.body.setAttribute("data-rice", themeName);
        localStorage.setItem("selected_rice", themeName);
    }
}

function parseAndApplyRiceConf(confText) {
    if (!confText) return;

    const lines = confText.split('\n');
    const customStyleId = 'dynamic-rice-conf-style';
    let styleTag = document.getElementById(customStyleId);

    if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = customStyleId;
        document.head.appendChild(styleTag);
    }

    let cssRules = [];
    lines.forEach(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;

        const parts = trimmed.split('=');
        if (parts.length >= 2) {
            const key = parts[0].trim().toLowerCase();
            const val = parts.slice(1).join('=').trim();

            if (key === 'theme') {
                applyRiceTheme(val);
            } else if (key === 'matrix_color') {
                window.matrixColor = val;
            } else {
                const cssVarName = `--${key.replace('_', '-')}`;
                cssRules.push(`${cssVarName}: ${val} !important;`);
            }
        }
    });

    if (cssRules.length > 0) {
        styleTag.textContent = `body { ${cssRules.join(' ')} }`;
    }
}

function registerCustomTheme(name, bgHex, accentHex) {
    const styleId = `custom-theme-${name}`;
    let styleTag = document.getElementById(styleId);
    
    if (!styleTag) {
        styleTag = document.createElement('style');
        styleTag.id = styleId;
        document.head.appendChild(styleTag);
    }

    styleTag.textContent = `
        body[data-rice="${name}"] {
            --bg-color: ${bgHex};
            --accent-color: ${accentHex};
            --border-color: ${accentHex}55;
            --text-muted: #8ab4f8;
            --prompt-color: ${accentHex};
            --panel-bg: ${bgHex}ee;
        }
    `;

    const customThemes = JSON.parse(localStorage.getItem("custom_rices") || "{}");
    customThemes[name] = { bg: bgHex, accent: accentHex };
    localStorage.setItem("custom_rices", JSON.stringify(customThemes));
}

(function initRicingEngine() {
    try {
        const customThemes = JSON.parse(localStorage.getItem("custom_rices") || "{}");
        Object.keys(customThemes).forEach(name => {
            const { bg, accent } = customThemes[name];
            registerCustomTheme(name, bg, accent);
        });
    } catch (e) {}
})();

/** The text in a cow's speech bubble, at most `width` characters a line. */
function cowsay(text, width) {
    const lines = [''];
    for (const word of text.split(/\s+/).filter(Boolean)) {
        for (let w = [...word]; w.length; w = w.slice(width)) {   // a word longer than the bubble goes on more lines
            const piece = w.slice(0, width).join(''), last = lines[lines.length - 1];
            if (!last) lines[lines.length - 1] = piece;
            else if ([...last].length + 1 + [...piece].length <= width) lines[lines.length - 1] = `${last} ${piece}`;
            else lines.push(piece);
        }
    }
    const w = Math.max(...lines.map(l => [...l].length)), n = lines.length;
    const side = i => n === 1 ? '<>' : i === 0 ? '/\\' : i === n - 1 ? '\\/' : '||';
    return [` ${'_'.repeat(w + 2)}`,
        ...lines.map((l, i) => `${side(i)[0]} ${l}${' '.repeat(w - [...l].length)} ${side(i)[1]}`),
        ` ${'-'.repeat(w + 2)}`,
        '   \\   ^__^', '    \\  (oo)\\_______', '       (__)\\       )\\/\\', '           ||----w |', '           ||     ||'].join('\n');
}

/** The words for a WMO weather code. */
function weatherWords(code) {
    const kind = [[3, code], [48, 'fog'], [57, 'drizzle'], [67, 'rain'], [77, 'snow'], [82, 'showers'], [86, 'snow'], [99, 'storm']].find(([max]) => code <= max);
    return VBLang.t('wx_' + (code === null || !kind ? 'x' : kind[1]));
}

const commandHandlers = {   // the others: js/terminal-extra.js (there also say, out and TermError)
    async meteo(args, print) {
        const city = args.join(' ');
        if (!city) throw wrongUse('meteo');
        print(VBLang.t('mt_wait'), COLORS.INFO);
        try {
            const r = await (await fetch(`api/meteo.php?lang=${VBLang.lang}&city=${encodeURIComponent(city)}`)).json();
            if (!r.success) {
                const why = { off: 'mt_off', not_found: 'mt_none', bad_city: 'mt_none', slow_down: 'mt_slow' }[r.code] || 'mt_fail';
                print(VBLang.t(why, { c: city }), COLORS.ERROR);
                return;
            }
            const show = v => v === null ? '?' : v;
            print([r.place, r.country].filter(Boolean).join(', '), COLORS.WHITE);
            print('  ' + VBLang.t('mt_now', { t: show(r.now.temp), f: show(r.now.feels), w: weatherWords(r.now.code), h: show(r.now.humidity), v: show(r.now.wind) }), COLORS.PRIMARY);
            r.days.forEach(d => print('  ' + VBLang.t('mt_day', {
                d: new Date(d.date + 'T12:00:00Z').toLocaleDateString(VBLang.lang, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }),
                a: show(d.min), b: show(d.max), w: weatherWords(d.code), r: show(d.rain),
            }), COLORS.PRIMARY));
            print(VBLang.t('mt_by'), COLORS.INFO);
        } catch (err) {
            print(VBLang.t('mt_fail'), COLORS.ERROR);
        }
    },

    cowsay(args, print, line, bigLetters, piped) {
        const text = (args.join(' ') || piped || '').trim().slice(0, 500);
        if (!text) throw wrongUse('cowsay');
        out(print, cowsay(text, Math.max(10, Math.min(40, (window.Term?.columns() || 50) - 6))));
    },

    suoni(args, print) {
        const want = args[0]?.toLowerCase();
        if (want && want !== 'on' && want !== 'off') throw wrongUse('suoni');
        if (want) { TermSound.set(want === 'on'); TermSound.play('enter'); }
        print(VBLang.t(TermSound.on ? 'snd_on' : 'snd_off'), COLORS.PRIMARY);
    },

    async sudo(args, print, line, bigLetters) {
        if (!window.SESSION_STATE?.isAdmin) throw new TermError('sudo_no', { u: window.SESSION_STATE.username || 'guest' });
        if (args.length) await handleCommand(args.map(quoted).join(' '), print, bigLetters);
    },

    async whois(args, print) {
        const name = args[0]?.replace(/^@/, '');
        if (!name) throw wrongUse('whois');
        const d = await getJson('api/get_user_profile.php?username=' + encodeURIComponent(name));
        if (!d.success) { print(String(d.error), COLORS.ERROR); return; }
        if (window.asciiAvatar) out(print, asciiAvatar(d.username).text, COLORS.CYAN);
        print([{ b: d.username }], COLORS.WHITE, 'raw');
        for (const [k, v] of [['role', termWord(d.is_admin ? 'who_admin' : 'who_user')], ['since', d.created_at], ['bio', d.bio]]) if (v) print([{ b: termWord('who_' + k).padEnd(12) }, ' ', String(v)], COLORS.WHITE, 'raw row');
    },

    async join(args, print) {
        const room = args[0]?.toLowerCase().replace(/^#/, '');
        if (!room) throw wrongUse('join');
        await fetchChatRooms();
        if (!(window.chatRooms || []).some((r) => r.id === room)) throw new TermError('no_room', { r: room });
        window.openChatRoom(room);
        say(print, 'opening', { n: '#' + room });
    },

    async rooms(args, print) {
        await fetchChatRooms();
        syncVFSChannelLogs();
        for (const r of window.chatRooms || []) print([{ cmd: 'join ' + r.id, text: ('#' + r.id).padEnd(14) }, ' ', r.name + (parseInt(r.is_private, 10) === 1 ? ` (${termWord('room_ro')})` : '')], COLORS.WHITE, 'raw row wide');
    },

    async create(args, print) {
        const id = args[0]?.toLowerCase().replace(/^#/, '');
        if (!id) throw wrongUse('create');
        let d;
        try {
            d = await (await fetch('api/rooms.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, name: args.slice(1).join(' ') || id })
            })).json();
        } catch (err) { throw new TermError('offline'); }
        if (!d.success) { print(String(d.error), COLORS.ERROR); return; }
        say(print, 'room_made', { r: id });
        await fetchChatRooms();
        syncVFSChannelLogs();
        window.openChatRoom(id);
    },

    rice(args, print) {
        const [what, name, bg, accent] = args.map((a) => a.toLowerCase());
        if (what !== 'add') { commandHandlers.theme(args, print); return; }
        if (!accent || !/^[a-z0-9_-]{1,20}$/.test(name)) throw wrongUse('rice');
        if (![bg, accent].every((c) => /^#[0-9a-f]{6}$/.test(c))) throw new TermError('colour_bad');
        registerCustomTheme(name, bg, accent);
        applyRiceTheme(name);
        say(print, 'theme_set', { t: name });
    },

    fortune(args, print) {
        const fortunes = [
            '"There is no safe system." — Cyberpunk Axiom',
            '"Information wants to be free." — Stewart Brand',
            '"The net is vast and infinite." — Ghost in the Shell',
            '"Hack the planet!" — Hackers (1995)'
        ];
        out(print, fortunes[Math.floor(Math.random() * fortunes.length)]);
    },

    lang(args, print) {
        const l = (args[0] || '').toLowerCase();
        if (!VBLang.SUPPORTED.includes(l)) {
            if (l) throw wrongUse('lang');
            say(print, 'lang_now', { l: VBLang.ui, o: VBLang.SUPPORTED.filter((x) => x !== VBLang.ui).join(', ') });
            return;
        }
        VBLang.set(l);    // the page loads again in the new language
    },

    theme(args, print) {
        const want = args[0]?.toLowerCase(), names = [...themeNames(), ...Object.keys(termSaved('custom_rices', {}))], now = document.documentElement.getAttribute('data-rice');
        if (!want) { say(print, 'theme_now', { t: now, o: names.filter((n) => n !== now).join(', ') }); return; }
        if (!names.includes(want)) throw new TermError('theme_no', { t: want });
        applyRiceTheme(want);
        say(print, 'theme_set', { t: want });
    },
    ascii(args, print, line, bigLetters, piped) {
        const text = args.join(' ') || piped;
        if (!text) throw wrongUse('ascii');
        const big = bigLetters?.(text);
        if (big) print(big, COLORS.PRIMARY, 'raw big');
    },
    matrix(args, print) {
        const c = args[0]?.toLowerCase();
        if (!c) throw wrongUse('matrix');
        if (c === 'on' || c === 'off') { window.setMatrixEnabled(c === 'on'); say(print, 'matrix_' + c); return; }
        if (!CSS.supports('color', c)) throw new TermError('colour_bad');
        window.matrixColor = c;
        say(print, 'matrix_colour', { c });
    },
    '1999'(args, print) {
        const R = window.VBRetro;
        if (!R) return;
        const next = R.nextState(R.on, args[0]);
        if (next === null) throw wrongUse('1999');
        R.set(next, { gesture: true });   // Enter is a key press: the modem may play
        print(VBLang.t(next ? 'r99_on' : 'r99_off'), COLORS.PRIMARY);
    },
    async ip(args, print) { out(print, String((await getJson('api/get_ip.php')).ip)); },

    // jokes: they work, but `help` and Tab say nothing about them
    decrypt(args, print) {
        out(print, 'INITIATING DICTIONARY ATTACK...', COLORS.WARNING);
        setTimeout(() => out(print, 'DECRYPTED PAYLOAD: ACCESS_GRANTED', COLORS.CYAN), 1200);
    },
    cmatrix(args, print) { out(print, 'MATRIX OVERRIDE COMPLETED.', COLORS.INFO); },
    traceroute(args, print) { out(print, 'TRACEROUTE COMPLETE: TARGET REACHED', COLORS.INFO); },
    scan(args, print) { out(print, 'SCAN COMPLETE. 0 VULNERABILITIES FOUND.', COLORS.INFO); },
    nmap(args, print) { commandHandlers.scan(args, print); },
    status(args, print) { out(print, `SCREEN_RES: ${window.innerWidth}x${window.innerHeight}`, COLORS.CYAN); },
    hack(args, print) { out(print, 'REDIRECTING TO BREACH PAGE...'); setTimeout(() => { location.href = 'pages/hack.php'; }, 600); },
    nuke(args, print) { out(print, 'SYSTEM RECOVERED'); },
    glitch(args, print) { out(print, 'SIGNAL STABILIZED'); },

    async syslog(args, print) {
        let res, data;
        try { res = await fetch('api/get_log.php'); data = await res.text(); } catch (err) { throw new TermError('offline'); }
        if (!res.ok) throw new TermError('log_denied');
        if (data) out(print, data); else say(print, 'empty');
    }
};

loadSession();
