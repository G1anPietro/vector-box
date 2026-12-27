// public/js/commands.js

const baseSystemCommands = [
    "help", "ls", "dir", "cd", "pwd", "cat", "nano", "mkdir", "touch", "echo", "rm", 
    "find", "grep", "fortune", "quote", "whoami", "id", "uptime", "history", 
    "syslog", "sudo", "ip", "scan", "nmap", "ping", "traceroute", "status", 
    "decrypt", "ascii", "theme", "matrix", "cmatrix", "nuke", "glitch", "clear",
    "rice", "fetch", "lang", "join", "rooms", "create", "poker", "vault", "tools", "/whois", "whois", "1999",
    "meteo", "cowsay", "suoni"
];

const COLORS = {
    PRIMARY: "#00f3ff",
    INFO: "#70f8ff",
    CYAN: "#00f3ff",
    WARNING: "#ffaa00",
    ERROR: "#ff3333",
    WHITE: "#ffffff"
};

const COMMAND_DESCRIPTIONS = {
    "help": "Display list of available commands or detailed syntax for a command. Usage: help [command]",
    "ls": "List directory contents in current virtual filesystem path. Aliases: dir",
    "dir": "List directory contents in current virtual filesystem path. Aliases: ls",
    "cd": "Change working directory. Usage: cd <dir|..|~>",
    "pwd": "Print current working directory path.",
    "cat": "Display virtual file contents. Usage: cat <filename>",
    "nano": "Open embedded GNU nano text editor. Usage: nano <filename>",
    "mkdir": "Create a new directory in current working path. Usage: mkdir <dirname>",
    "touch": "Create a new empty virtual file. Usage: touch <filename>",
    "echo": "Output text or write to a file. Usage: echo <text> [> <file>]",
    "rm": "Remove a virtual file or directory. Usage: rm <target>",
    "find": "Walk and display entire virtual filesystem tree.",
    "grep": "Search for pattern inside file. Usage: grep <pattern> <file>",
    "fortune": "Display a random cyberpunk quote. Aliases: quote",
    "quote": "Display a random cyberpunk quote. Aliases: fortune",
    "whoami": "Show active user identity, UID, GID, and session metadata. Aliases: id",
    "id": "Show active user identity and group details. Aliases: whoami",
    "uptime": "Display system running time and current CPU load averages.",
    "history": "View command execution history log for current session.",
    "syslog": "Fetch and display system error logs from telemetry backend.",
    "sudo": "Attempt privileged execution. Usage: sudo <command>",
    "ip": "Retrieve and display client public IPv4 address.",
    "scan": "Scan local network interfaces for active targets.",
    "nmap": "Perform port scanning sequence on target host. Usage: nmap [host]",
    "ping": "Send ICMP echo requests to measure packet latency. Usage: ping [host]",
    "traceroute": "Trace network route hops to destination target.",
    "status": "Display client viewport screen resolution and system environment.",
    "decrypt": "Run automated dictionary attack sequence on target hash. Usage: decrypt [hash]",
    "ascii": "Render ASCII text banner using local FIGlet font parser. Usage: ascii <text>",
    "theme": "Show or set the desktop theme (saved on your account when logged in). Usage: theme [name]  (no name: list)",
    "matrix": "Matrix rain background. Usage: matrix <on|off|color|#hex>",
    "cmatrix": "Trigger matrix rain canvas animation overlay.",
    "nuke": "Trigger emergency CRT screen invert visual effect.",
    "glitch": "Trigger temporary screen distortion glitch effect.",
    "clear": "Clear active shell terminal output log.",
    "rice": "Switch or add custom desktop rice styles. Usage: rice <preset> OR rice add <name> <bg_hex> <accent_hex>",
    "fetch": "Display system summary, specs, and desktop rice info banner.",
    "lang": "Show or set the site language. Usage: lang [it|en]",
    "join": "Switch active public chat channel room feed. Usage: join <room_id>",
    "rooms": "List all active public chat channel rooms.",
    "create": "Create a new public chat channel room. Usage: create <room_id> [room_name]",
    "poker": "Open the poker page. Usage: poker [room|code]",
    "vault": "Focus or launch the cipher decryption vault window.",
    "tools": "Focus or launch the developer/security converter workbench.",
    "/whois": "Display user profile metrics and public biography. Usage: /whois <username>",
    "whois": "Display user profile metrics and public biography. Usage: whois <username>",
    "1999": "Switch 1999 mode on or off: the site as a 1999 browser showed it. Usage: 1999 [on|off]",
    "meteo": "Show the weather of a city, now and for three days (data: Open-Meteo.com). Usage: meteo <city>",
    "cowsay": "A cow says it. Usage: cowsay <text>",
    "suoni": "Terminal sounds (keys, Enter, errors), off by default. Usage: suoni [on|off]",
    "/ban": "Permanently ban user from system (Admin only). Usage: /ban <username>",
    "/timeout": "Temporarily restrict user for specified minutes (Admin only). Usage: /timeout <username> [minutes]",
    "/unban": "Restore access for banned or timed-out user (Admin only). Usage: /unban <username>",
    "/grantbook": "Grant book reader permissions to a user (Admin only). Usage: /grantbook <username>",
    "grantbook": "Grant book reader permissions to a user (Admin only). Usage: grantbook <username>",
    "/revokebook": "Revoke book reader permissions from a user (Admin only). Usage: /revokebook <username>",
    "/grantcv": "Let a user see the CV page (Admin only). Usage: /grantcv <username>",
    "/donor": "Record who donated, by hand (Admin only). Usage: /donor add <amount> [user=<username>] [name=<shown name>] [public] [date=YYYY-MM-DD] | /donor list | /donor remove <id>",
    "/badge": "Give or take the supporter badge by hand (Admin only). Usage: /badge add|remove <username>",
    "/adsfree": "Accounts that never see ads (Admin only). Usage: /adsfree add|remove <username> | /adsfree list",
    "/revokecv": "Hide the CV page from a user (Admin only). Usage: /revokecv <username>",
    "revokebook": "Revoke book reader permissions from a user (Admin only). Usage: revokebook <username>",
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
                content: `=== VIRTUAL UPLINK STREAM: #${r.id} ===\nType 'join ${r.id}' to connect buffer.`
            };
        }
    });
    saveFileSystem();
}

function escapeHTML(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function sanitizeTarget(target) {
    if (!target) return "";
    return target.replace(/\/+$/, "").trim();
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

function focusWindow(winId) {
    const targetWin = document.getElementById(winId);
    if (targetWin) {
        targetWin.classList.remove('hidden');
        if (typeof window.bringToFront === 'function') {
            window.bringToFront(targetWin);
        } else if (window.WindowManager && typeof window.WindowManager.bringToFront === 'function') {
            window.WindowManager.bringToFront(targetWin);
        }
    }
}

function renderHelpOutput(printGuestLog) {
    const termBox = document.getElementById('guest-term-log') || document.querySelector('.terminal-box');
    const containerWidth = termBox ? termBox.clientWidth - 20 : 500;
    
    const maxCharsPerLine = Math.max(20, Math.floor(containerWidth / 8.5));
    const titleText = " AVAILABLE COMMANDS ";
    const dashCount = Math.max(2, Math.floor((maxCharsPerLine - titleText.length) / 2));
    const divider = "=".repeat(dashCount) + titleText + "=".repeat(dashCount);

    printGuestLog(divider, COLORS.INFO);

    const commands = getAvailableCommands();
    
    let gridHTML = '<div class="terminal-cmd-grid">';
    commands.forEach(cmd => {
        gridHTML += `<span class="cmd-item" style="color: ${COLORS.PRIMARY};">${escapeHTML(cmd)}</span>`;
    });
    gridHTML += '</div>';

    printGuestLog(gridHTML, COLORS.PRIMARY, 'html');

    printGuestLog("=".repeat(divider.length), COLORS.INFO);
    printGuestLog("Type 'help <command>' to view specific command usage.", COLORS.INFO);
}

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

const commandHandlers = {
    async meteo(args, printGuestLog) {
        const city = args.join(' ');
        if (!city) { printGuestLog('>> ' + VBLang.t('mt_usage'), COLORS.ERROR); return; }
        printGuestLog('>> ' + VBLang.t('mt_wait'), COLORS.INFO);
        try {
            const r = await (await fetch(`api/meteo.php?lang=${VBLang.lang}&city=${encodeURIComponent(city)}`)).json();
            if (!r.success) {
                const why = { off: 'mt_off', not_found: 'mt_none', bad_city: 'mt_none', slow_down: 'mt_slow' }[r.code] || 'mt_fail';
                printGuestLog('>> ' + VBLang.t(why, { c: city }), COLORS.ERROR);
                return;
            }
            const show = v => v === null ? '?' : v;
            printGuestLog([r.place, r.country].filter(Boolean).join(', '), COLORS.WHITE);
            printGuestLog('  ' + VBLang.t('mt_now', { t: show(r.now.temp), f: show(r.now.feels), w: weatherWords(r.now.code), h: show(r.now.humidity), v: show(r.now.wind) }), COLORS.PRIMARY);
            r.days.forEach(d => printGuestLog('  ' + VBLang.t('mt_day', {
                d: new Date(d.date + 'T12:00:00Z').toLocaleDateString(VBLang.lang, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }),
                a: show(d.min), b: show(d.max), w: weatherWords(d.code), r: show(d.rain),
            }), COLORS.PRIMARY));
            printGuestLog(VBLang.t('mt_by'), COLORS.INFO);
        } catch (err) {
            printGuestLog('>> ' + VBLang.t('mt_fail'), COLORS.ERROR);
        }
    },

    cowsay(args, printGuestLog) {
        const text = args.join(' ').slice(0, 500);
        if (!text) { printGuestLog('>> ' + VBLang.t('cow_usage'), COLORS.ERROR); return; }
        const box = document.getElementById('guest-term-log');
        printGuestLog(cowsay(text, Math.max(10, Math.min(40, Math.floor(((box && box.clientWidth) || 500) / 9) - 6))), COLORS.WHITE);
    },

    suoni(args, printGuestLog) {
        const want = args[0]?.toLowerCase();
        if (want && want !== 'on' && want !== 'off') { printGuestLog('>> ' + VBLang.t('snd_usage'), COLORS.ERROR); return; }
        if (want) { TermSound.set(want === 'on'); TermSound.play('enter'); }
        printGuestLog('>> ' + VBLang.t(TermSound.on ? 'snd_on' : 'snd_off'), COLORS.PRIMARY);
    },

    help(args, printGuestLog) {
        const targetCmd = args[0] ? args[0].toLowerCase().replace(/^\//, '') : null;

        if (targetCmd) {
            const fullKey = COMMAND_DESCRIPTIONS[`/${targetCmd}`] ? `/${targetCmd}` : targetCmd;
            if (COMMAND_DESCRIPTIONS[fullKey]) {
                printGuestLog(`>> COMMAND: ${fullKey}`, COLORS.INFO);
                printGuestLog(`   ${COMMAND_DESCRIPTIONS[fullKey]}`, COLORS.PRIMARY);
            } else {
                printGuestLog(`>> No help entry found for command '${args[0]}'.`, COLORS.ERROR);
            }
            return;
        }

        renderHelpOutput(printGuestLog);
    },

    whoami(args, printGuestLog) {
        const activeUser = window.SESSION_STATE?.username || "guest";
        const role = window.SESSION_STATE?.isAdmin ? "root" : "guest";
        const uid = window.SESSION_STATE?.isAdmin ? "0(root)" : "1000(guest)";
        printGuestLog(`USER: ${activeUser} | UID: ${uid} | PRIVILEGES: ${role.toUpperCase()}`, COLORS.CYAN);
    },

    async sudo(args, printGuestLog, rawVal, renderNativeAscii) {
        if (!window.SESSION_STATE?.isAdmin) {
            printGuestLog("[sudo] guest is not in the sudoers file. Incident reported.", COLORS.ERROR);
            return;
        }

        const targetCmd = args.join(' ').trim();
        if (!targetCmd) {
            printGuestLog(">> USAGE: sudo <command>", COLORS.WARNING);
            return;
        }

        printGuestLog(`[sudo] executing with elevated root rights: ${targetCmd}`, COLORS.INFO);
        await handleCommand(targetCmd, printGuestLog, renderNativeAscii);
    },
    
    async "/whois"(args, printGuestLog) {
            const targetUser = args[0]?.replace(/^@/, '');
            if (!targetUser) {
                printGuestLog(">> USAGE: /whois <username>", COLORS.ERROR);
                return;
            }

            try {
                const res = await fetch(`api/get_user_profile.php?username=${encodeURIComponent(targetUser)}`);
                const data = await res.json();
                if (data.success) {
                    printGuestLog(`================ USER PROFILE: ${data.username} ================`, COLORS.INFO);
                    if (window.asciiAvatar) printGuestLog(`<pre style="font-family: monospace; margin: 0; line-height: 1.1;">${asciiAvatar(data.username).text}</pre>`, COLORS.CYAN, 'html');   // characters from [ .:-=+*#%@] only: nothing to escape
                    printGuestLog(`ROLE: ${data.is_admin ? 'ADMINISTRATOR' : 'STANDARD USER'}`, COLORS.PRIMARY);
                    printGuestLog(`JOINED: ${data.created_at || 'RECORDED'}`, COLORS.PRIMARY);
                    printGuestLog(`BIO: ${data.bio || 'No public bio set.'}`, COLORS.CYAN);
                    printGuestLog("==========================================================", COLORS.INFO);
                } else {
                    printGuestLog(`>> /whois error: ${data.error}`, COLORS.ERROR);
                }
            } catch (err) {
                printGuestLog(`>> /whois failed: User '${targetUser}' not found or unreachable.`, COLORS.ERROR);
            }
    },

    vault(args, printGuestLog) {
        focusWindow('win-vault');
        printGuestLog(">> CIPHER VAULT: Window focused.", COLORS.PRIMARY);
    },

    tools(args, printGuestLog) {
        printGuestLog(">> TOOLS: moved to pages/strumenti.php, opening...", COLORS.PRIMARY);
        setTimeout(() => { window.location.href = 'pages/strumenti.php'; }, 600);
    },

    async join(args, printGuestLog) {
        const targetRoom = args[0]?.toLowerCase().replace(/^#/, '');
        if (!targetRoom) {
            printGuestLog(">> ERROR: Usage: join <room_id>", COLORS.ERROR);
            return;
        }
        await fetchChatRooms();
        if (!(window.chatRooms || []).some((r) => r.id === targetRoom)) {
            printGuestLog(`>> ERROR: No room #${targetRoom}. Type 'rooms' for the list.`, COLORS.ERROR, true);
            return;
        }
        window.openChatRoom(targetRoom);
        printGuestLog(`>> UPLINK SWITCH: Connected to #${targetRoom}`, COLORS.PRIMARY);
    },

    async rooms(args, printGuestLog) {
        await fetchChatRooms();
        syncVFSChannelLogs();
        const rooms = window.chatRooms || [];
        printGuestLog("=================== PUBLIC CHATTING ROOMS ===================", COLORS.INFO);
        rooms.forEach(r => {
            const isPriv = parseInt(r.is_private, 10) === 1 ? " [READ-ONLY / ANNOUNCEMENT]" : "";
            printGuestLog(` # ${r.id.padEnd(14)} - ${r.name}${isPriv}`, COLORS.PRIMARY);
        });
        printGuestLog("==========================================================", COLORS.INFO);
    },

    async create(args, printGuestLog) {
        const roomId = args[0]?.toLowerCase().replace(/^#/, '');
        const roomName = args.slice(1).join(' ') || roomId;

        if (!roomId) {
            printGuestLog(">> ERROR: Usage: create <room_id> [room_name]", COLORS.ERROR);
            return;
        }

        try {
            const res = await fetch('api/rooms.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: roomId, name: roomName })
            });
            const data = await res.json();

            if (data.success) {
                printGuestLog(`>> CHANNEL CREATED: Room #${roomId} is now active!`, COLORS.PRIMARY);
                await fetchChatRooms();
                syncVFSChannelLogs();
                window.openChatRoom(roomId);
            } else {
                printGuestLog(`>> ERROR: ${data.error}`, COLORS.ERROR);
            }
        } catch (err) {
            printGuestLog(">> ERROR: Failed to create channel", COLORS.ERROR);
        }
    },

    poker(args, printGuestLog) {
        // the game has its own page now: "poker [room|code]" opens it (and the room, if one is given)
        const target = (args[0] && ['join', 'create'].includes(args[0].toLowerCase()) ? args[1] : args[0]) || '';
        printGuestLog(">> CYBER_POKER: opening the poker page...", COLORS.PRIMARY);
        window.location.href = 'pages/poker.php' + (target ? '?room=' + encodeURIComponent(target) : '');
    },

    cd(args, printGuestLog) {
        const rawTarget = args[0];
        if (!rawTarget || rawTarget === '~') {
            currentPath = ['~'];
            return;
        }

        const target = sanitizeTarget(rawTarget);

        if (target === '..') {
            if (currentPath.length > 1) currentPath.pop();
            return;
        }

        const parts = target.split('/').filter(Boolean);
        let tempPath = [...currentPath];

        for (const p of parts) {
            if (p === '..') {
                if (tempPath.length > 1) tempPath.pop();
                continue;
            }
            if (p === '.') continue;

            let currentDir = fileSystem;
            for (const folder of tempPath) {
                if (currentDir[folder] && currentDir[folder].type === 'dir') {
                    currentDir = currentDir[folder].children;
                }
            }

            if (currentDir[p] && currentDir[p].type === 'dir') {
                tempPath.push(p);
            } else if (currentDir[p]?.type === 'file') {
                printGuestLog(`>> cd: not a directory: ${rawTarget}`, COLORS.ERROR);
                return;
            } else {
                printGuestLog(`>> cd: no such file or directory: ${rawTarget}`, COLORS.ERROR);
                return;
            }
        }

        currentPath = tempPath;
    },

    ls(args, printGuestLog) {
        syncVFSChannelLogs();
        const dir = getCurrentDir();
        const items = Object.keys(dir).map(name => {
            return dir[name].type === 'dir' 
                ? `<span style="color: ${COLORS.INFO}; font-weight: bold;">${escapeHTML(name)}/</span>` 
                : `<span style="color: ${COLORS.PRIMARY};">${escapeHTML(name)}</span>`;
        });
        printGuestLog(items.length ? items.join('  ') : '>> (empty directory)', COLORS.WHITE, items.length ? 'html' : false);
    },

    cat(args, printGuestLog) {
        const rawTarget = args[0];
        if (!rawTarget) {
            printGuestLog(">> ERROR: Usage: cat <filename>", COLORS.ERROR);
            return;
        }

        syncVFSChannelLogs();
        const resolved = resolvePath(rawTarget);
        if (!resolved) {
            printGuestLog(`>> cat: ${rawTarget}: No such file or directory`, COLORS.ERROR);
            return;
        }

        const { dir, name } = resolved;
        if (dir[name]?.type === 'file') {
            printGuestLog(dir[name].content, COLORS.PRIMARY);
        } else if (dir[name]?.type === 'dir') {
            printGuestLog(`>> cat: ${rawTarget}: Is a directory`, COLORS.ERROR);
        } else {
            printGuestLog(`>> cat: ${rawTarget}: No such file or directory`, COLORS.ERROR);
        }
    },

    nano(args, printGuestLog) {
        const rawTarget = args[0];
        if (!rawTarget) {
            printGuestLog(">> ERROR: Usage: nano <filename>", COLORS.ERROR);
            return;
        }

        const resolved = resolvePath(rawTarget);
        if (!resolved) {
            printGuestLog(`>> nano: cannot open ${rawTarget}: Parent directory does not exist`, COLORS.ERROR);
            return;
        }

        const { dir, name } = resolved;
        if (dir[name] && dir[name].type === 'dir') {
            printGuestLog(`>> nano: ${rawTarget}: Is a directory`, COLORS.ERROR);
            return;
        }

        const initialContent = dir[name] ? dir[name].content : "";

        if (typeof window.openNanoEditor === 'function') {
            window.openNanoEditor(name, initialContent, (savedContent) => {
                dir[name] = { type: 'file', content: savedContent };
                saveFileSystem();
                
                if (name === 'rice.conf' || name.endsWith('.conf')) {
                    parseAndApplyRiceConf(savedContent);
                    printGuestLog(`>> Reloaded desktop ricing configuration from '${name}'`, COLORS.CYAN);
                } else {
                    printGuestLog(`>> Saved changes to '${name}'`, COLORS.PRIMARY);
                }
            });
        }
    },

    mkdir(args, printGuestLog) {
        const rawTarget = args[0];
        if (!rawTarget) {
            printGuestLog(">> mkdir: missing operand", COLORS.ERROR);
            return;
        }

        const target = sanitizeTarget(rawTarget);
        const dir = getCurrentDir();

        if (dir[target]) {
            printGuestLog(`>> mkdir: cannot create directory '${target}': File exists`, COLORS.ERROR);
        } else {
            dir[target] = { type: 'dir', children: {} };
            saveFileSystem();
            printGuestLog(`>> Directory created: ${target}`, COLORS.PRIMARY);
        }
    },

    touch(args, printGuestLog) {
        const rawTarget = args[0];
        if (!rawTarget) {
            printGuestLog(">> touch: missing file operand", COLORS.ERROR);
            return;
        }

        const target = sanitizeTarget(rawTarget);
        const dir = getCurrentDir();

        if (!dir[target]) {
            dir[target] = { type: 'file', content: "" };
            saveFileSystem();
            printGuestLog(`>> File created: ${target}`, COLORS.PRIMARY);
        }
    },

    rm(args, printGuestLog) {
        const rawTarget = args[0];
        if (!rawTarget) {
            printGuestLog(">> rm: missing operand", COLORS.ERROR);
            return;
        }

        const target = sanitizeTarget(rawTarget);
        const dir = getCurrentDir();

        if (dir[target]) {
            delete dir[target];
            saveFileSystem();
            printGuestLog(`>> Removed: ${target}`, COLORS.WARNING);
        } else {
            printGuestLog(`>> rm: cannot remove '${rawTarget}': No such file or directory`, COLORS.ERROR);
        }
    },

    echo(args, printGuestLog, rawVal) {
        const echoRaw = rawVal.substring(5).trim();
        const redirectIdx = echoRaw.indexOf('>');

        if (redirectIdx !== -1) {
            const textContent = echoRaw.substring(0, redirectIdx).trim().replace(/^["']|["']$/g, '');
            const rawFileName = echoRaw.substring(redirectIdx + 1).trim();
            const fileName = sanitizeTarget(rawFileName);
            const dir = getCurrentDir();

            if (fileName) {
                dir[fileName] = { type: 'file', content: textContent };
                saveFileSystem();
                if (fileName === 'rice.conf' || fileName.endsWith('.conf')) {
                    parseAndApplyRiceConf(textContent);
                }
                printGuestLog(`>> Written to ${fileName}`, COLORS.PRIMARY);
            } else {
                printGuestLog(">> echo: syntax error near unexpected token 'newline'", COLORS.ERROR);
            }
        } else {
            printGuestLog(echoRaw.replace(/^["']|["']$/g, ''), COLORS.WHITE);
        }
    },

    rice(args, printGuestLog) {
        const action = args[0]?.toLowerCase();

        if (action === 'add') {
            const themeName = args[1]?.toLowerCase();
            const bgHex = args[2];
            const accentHex = args[3];

            if (!themeName || !bgHex || !accentHex) {
                printGuestLog(">> USAGE: rice add <name> <bg_hex> <accent_hex>", COLORS.ERROR);
                printGuestLog("   EXAMPLE: rice add TokyoNight #1a1b26 #7aa2f7", COLORS.INFO);
                return;
            }

            registerCustomTheme(themeName, bgHex, accentHex);
            applyRiceTheme(themeName);
            printGuestLog(`>> RICE CREATOR: Custom theme '${themeName.toUpperCase()}' registered and applied!`, COLORS.PRIMARY);
            return;
        }

        const customThemes = JSON.parse(localStorage.getItem("custom_rices") || "{}");
        const availableRices = [...themeNames(), ...Object.keys(customThemes)];

        if (!action || !availableRices.includes(action)) {
            printGuestLog(`>> AVAILABLE RICES: ${availableRices.join(" | ")}`, COLORS.INFO);
            printGuestLog(">> USAGE: rice <preset_name> OR rice add <name> <bg_hex> <accent_hex>", COLORS.WARNING);
            return;
        }

        applyRiceTheme(action);
        printGuestLog(`>> RICE ENGINE: Applied preset '${action.toUpperCase()}'`, COLORS.PRIMARY);
    },

    fetch(args, printGuestLog) {
        const activeRice = document.body.getAttribute("data-rice") || "cyberpunk";
        const userAgent = navigator.platform;
        const res = `${window.innerWidth}x${window.innerHeight}`;

        const fetchBanner = `
  <span style="color:var(--accent-color);">/\\_/\\</span>     <span style="color:var(--accent-color); font-weight:bold;">guest@vector-box</span>
 <span style="color:var(--accent-color);">( o.o )</span>    ------------------
  <span style="color:var(--accent-color);">> ^ <</span>     <span style="color:var(--text-muted);">OS:</span> Vector-OS v2.4.0 (aarch64)
            <span style="color:var(--text-muted);">Host:</span> Web-Browser Engine (${escapeHTML(userAgent)})
            <span style="color:var(--text-muted);">WM:</span> WindowManager.js (8-Dir Desktop Stacking)
            <span style="color:var(--text-muted);">Rice Preset:</span> ${activeRice}
            <span style="color:var(--text-muted);">Uptime:</span> 42 days, 13:37
            <span style="color:var(--text-muted);">Screen Res:</span> ${res}
            <span style="color:var(--text-muted);">Shell:</span> web-bash 5.2.15
            
            <span style="background:#000; color:#ff3333;">  </span><span style="background:#000; color:#00ff66;">  </span><span style="background:#000; color:#00f3ff;">  </span><span style="background:#000; color:#ffaa00;">  </span><span style="background:#000; color:#bd93f9;">  </span><span style="background:#000; color:#ffffff;">  </span>
        `;

        printGuestLog(fetchBanner, COLORS.PRIMARY, 'html');
    },

    pwd(args, printGuestLog) { printGuestLog(currentPath.join('/'), COLORS.CYAN); },

    find(args, printGuestLog) {
        syncVFSChannelLogs();
        printGuestLog(".", COLORS.INFO);
        function walkTree(node, prefix) {
            Object.keys(node).forEach(name => {
                const item = node[name];
                const fullPath = `${prefix}/${name}`;
                if (item.type === 'dir') {
                    printGuestLog(`${fullPath}/`, COLORS.INFO);
                    walkTree(item.children, fullPath);
                } else {
                    printGuestLog(fullPath, COLORS.PRIMARY);
                }
            });
        }
        walkTree(fileSystem['~'].children, '~');
    },

    grep(args, printGuestLog) {
        if (args.length < 2) {
            printGuestLog(">> Usage: grep <pattern> <filename>", COLORS.ERROR);
            return;
        }
        syncVFSChannelLogs();
        const [pattern, rawFileName] = args;
        const resolved = resolvePath(rawFileName);

        if (resolved && resolved.dir[resolved.name]?.type === 'file') {
            const lines = resolved.dir[resolved.name].content.split('\n');
            const matches = lines.filter(line => line.toLowerCase().includes(pattern.toLowerCase()));
            if (matches.length > 0) {
                matches.forEach(match => printGuestLog(match, COLORS.PRIMARY));
            } else {
                printGuestLog(`>> No matches found for pattern '${pattern}'`, COLORS.WARNING);
            }
        } else {
            printGuestLog(`>> grep: ${rawFileName}: No such file`, COLORS.ERROR);
        }
    },

    fortune(args, printGuestLog) {
        const fortunes = [
            '"There is no safe system." — Cyberpunk Axiom',
            '"Information wants to be free." — Stewart Brand',
            '"The net is vast and infinite." — Ghost in the Shell',
            '"Hack the planet!" — Hackers (1995)'
        ];
        const choice = fortunes[Math.floor(Math.random() * fortunes.length)];
        printGuestLog(`\n  ${choice}\n`, COLORS.CYAN);
    },

    lang(args, printGuestLog) {
        const l = (args[0] || '').toLowerCase();
        if (!l) { printGuestLog(`>> lang: ${VBLang.lang}  (lang ${VBLang.SUPPORTED.join('|')})`, COLORS.CYAN); return; }
        if (!VBLang.SUPPORTED.includes(l)) { printGuestLog(`>> lang: ${VBLang.t('lang_unknown')} (${VBLang.SUPPORTED.join(', ')})`, COLORS.ERROR); return; }
        printGuestLog(`>> lang: ${l}`, COLORS.CYAN);
        VBLang.set(l);    // the page loads again in the new language
    },

    id(args, printGuestLog) { commandHandlers.whoami(args, printGuestLog); },
    uptime(args, printGuestLog) { printGuestLog(" 11:10:00 up 42 days, 13:37, 1 user, load average: 0.12, 0.08, 0.05", COLORS.PRIMARY); },
    theme(args, printGuestLog) {
        const themeArg = args[0]?.toLowerCase();
        const names = themeNames();
        const current = document.documentElement.getAttribute('data-rice') || window.DEFAULT_THEME;
        if (!themeArg) {
            printGuestLog(`>> THEME: ${current}`, COLORS.PRIMARY);
            printGuestLog(`>> AVAILABLE: ${names.join(' | ')}`, COLORS.INFO);
            return;
        }
        if (!names.includes(themeArg)) {
            printGuestLog(`>> theme: unknown theme '${themeArg}'. Available: ${names.join(' | ')}`, COLORS.ERROR);
            return;
        }
        applyRiceTheme(themeArg);
        printGuestLog(`>> THEME APPLIED: ${themeArg.toUpperCase()}`, COLORS.PRIMARY);
    },
    decrypt(args, printGuestLog) {
        printGuestLog(">> INITIATING DICTIONARY ATTACK...", COLORS.WARNING);
        setTimeout(() => printGuestLog(">> DECRYPTED PAYLOAD: ACCESS_GRANTED", COLORS.CYAN), 1200);
    },
    ping(args, printGuestLog) { printGuestLog(">> PING node.vector-box.net (104.26.12.89) 56 bytes of data.", COLORS.INFO); },
    cmatrix(args, printGuestLog) { printGuestLog(">> MATRIX OVERRIDE COMPLETED.", COLORS.INFO); },
    ascii(args, printGuestLog, rawVal, renderNativeAscii) {
        const targetText = args.join(' ') || "VECTOR-BOX";
        const asciiBanner = renderNativeAscii ? renderNativeAscii(targetText) : null;
        if (asciiBanner) {
            printGuestLog(`<pre style="font-family: monospace; margin: 0; line-height: 1.1; white-space: pre-wrap; word-break: break-all;">${escapeHTML(asciiBanner)}</pre>`, COLORS.PRIMARY, 'html');
        }
    },
    matrix(args, printGuestLog) {
        const colorArg = args[0]?.toLowerCase();
        if (colorArg === 'on' || colorArg === 'off') {
            if (typeof window.setMatrixEnabled === 'function') window.setMatrixEnabled(colorArg === 'on');
            printGuestLog(`>> MATRIX BACKGROUND: ${colorArg.toUpperCase()}`, COLORS.PRIMARY);
        } else if (colorArg) {
            window.matrixColor = colorArg;
            printGuestLog(`>> MATRIX COLOR UPDATED: ${colorArg.toUpperCase()}`, COLORS.PRIMARY);
        }
    },
    '1999'(args, printGuestLog) {
        const R = window.VBRetro;
        if (!R) return;
        const next = R.nextState(R.on, args[0]);
        if (next === null) { printGuestLog('>> ' + VBLang.t('r99_usage'), COLORS.ERROR, true); return; }
        R.set(next, { gesture: true });   // Enter is a key press: the modem may play
        printGuestLog('>> ' + VBLang.t(next ? 'r99_on' : 'r99_off'), COLORS.PRIMARY, true);   // plain text
    },
    traceroute(args, printGuestLog) { printGuestLog(">> TRACEROUTE COMPLETE: TARGET REACHED", COLORS.INFO); },
    async ip(args, printGuestLog) {
        try {
            const res = await fetch('api/get_ip.php');
            const data = await res.json();
            printGuestLog(`>> CLIENT_IPV4: ${data.ip}`, COLORS.PRIMARY);
        } catch (err) {
            printGuestLog(">> ERROR: Failed to resolve address.", COLORS.ERROR);
        }
    },
    scan(args, printGuestLog) { printGuestLog(">> SCAN COMPLETE. 0 VULNERABILITIES FOUND.", COLORS.INFO); },
    status(args, printGuestLog) { printGuestLog(`>> SCREEN_RES: ${window.innerWidth}x${window.innerHeight}`, COLORS.CYAN); },
    hack(args, printGuestLog) { printGuestLog(">> REDIRECTING TO BREACH PAGE...", COLORS.PRIMARY); },
    nuke(args, printGuestLog) { printGuestLog(">> SYSTEM RECOVERED", COLORS.PRIMARY); },
    glitch(args, printGuestLog) { printGuestLog(">> SIGNAL STABILIZED", COLORS.PRIMARY); },
    async syslog(args, printGuestLog) {
        try {
            const res = await fetch('api/get_log.php');
            const data = await res.text();
            if (!res.ok) {
                printGuestLog(">> ACCESS DENIED: Admin privileges required.", COLORS.ERROR);
                return;
            }
            // Log lines contain attacker-influenced text: always render as plain text
            printGuestLog(data || ">> Log file empty.", COLORS.CYAN, true);
        } catch (err) {
            printGuestLog(">> ERROR: Failed to read debug log.", COLORS.ERROR);
        }
    }
};

commandHandlers.whois = commandHandlers["/whois"];
commandHandlers.dir = commandHandlers.ls;
commandHandlers.quote = commandHandlers.fortune;

loadSession();

async function handleCommand(rawVal, printGuestLog, renderNativeAscii) {
    const trimmedInput = rawVal.trim();
    if (!trimmedInput) return;

    const parts = trimmedInput.split(/\s+/);
    const commandName = parts[0].toLowerCase();
    const args = ['cd', 'cat', 'nano', 'rm', 'touch', 'mkdir'].includes(commandName)
        ? (trimmedInput.match(/"[^"]*"|\S+/g) || []).slice(1).map((a) => a.replaceAll('"', ''))   // cd "New folder"
        : parts.slice(1);

    if (Object.hasOwn(commandHandlers, commandName)) {   // not "constructor"
        await commandHandlers[commandName](args, printGuestLog, rawVal, renderNativeAscii);
    } else {
        printGuestLog(`>> command not found: ${rawVal}. Type 'help'.`, COLORS.ERROR);
    }
}