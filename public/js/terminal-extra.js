// public/js/terminal-extra.js — the shell of the terminal (quotes, |, &&, >, >>, short names, completion) and most of its commands.
// Texts: js/terminal-texts.js. The files: `fileSystem` of js/commands.js. The window (line, history, keys): js/terminal.js.
// A command is commandHandlers[name](args, print, line, bigLetters, piped): `piped` is the text before a "|". It throws a TermError when something is wrong.
// What is printed is a text or a list of pieces: 'text', { cmd: what a click writes in the line, text }, { b: 'bold' }. Never HTML.

/** The commands of `help`, by group: name -> [usage, example, what Tab completes]. The others (scan, nuke, sudo…) work, but nobody tells. */
const TERM_GROUPS = {
    shell: {
        help: ['help [<command>]', 'help cp', 'command'], history: ['history [-c]', 'history'], alias: ['alias [-d] [<name>="<command>"]', 'alias ll="ls -a"'],
        ps: ['ps', 'ps'], kill: ['kill <number>', 'kill 4'], clear: ['clear', 'clear'], exit: ['exit', 'exit'], lang: ['lang [it|en|es|fr|de]', 'lang en', ['it', 'en', 'es', 'fr', 'de']],
    },
    files: {
        ls: ['ls [-a] [<folder>]', 'ls chat', 'folder'], cd: ['cd <folder>', 'cd chat', 'folder'], pwd: ['pwd', 'pwd'], tree: ['tree [<folder>]', 'tree', 'folder'],
        cat: ['cat <file>', 'cat motd.txt', 'file'], nano: ['nano <file>', 'nano notes.txt', 'file'], touch: ['touch <file>', 'touch notes.txt', 'file'], mkdir: ['mkdir <folder>', 'mkdir photos', 'folder'],
        cp: ['cp <file> <copy>', 'cp motd.txt copy.txt', 'file'], mv: ['mv <old> <new>', 'mv copy.txt chat', 'file'], rm: ['rm [-r] <file>', 'rm copy.txt', 'file'], find: ['find [<word>]', 'find .log'],
        grep: ['grep [-v] <word> [<file>]', 'grep 2026 system.log', 'file'], head: ['head [-n <number>] [<file>]', 'head -n 3 system.log', 'file'], tail: ['tail [-n <number>] [<file>]', 'tail -n 3 system.log', 'file'],
        wc: ['wc [-l] [-w] [-c] [<file>]', 'ls chat | wc -l', 'file'], sort: ['sort [-r] [-n] [<file>]', 'ls | sort -r', 'file'], uniq: ['uniq [-c] [<file>]', 'sort list.txt | uniq -c', 'file'],
        echo: ['echo <text> [> <file>]', 'echo milk >> list.txt'],
    },
    site: {
        open: ['open <name>', 'open snake', 'place'], games: ['games [<word>]', 'games snake'], wiki: ['wiki <word>', 'wiki Dante Alighieri'], msg: ['msg <name>', 'msg anna'],
        rooms: ['rooms', 'rooms'], join: ['join <room>', 'join general', 'room'], create: ['create <room> [<name>]', 'create music'], whois: ['whois <name>', 'whois anna'], whoami: ['whoami', 'whoami'],
        ip: ['ip', 'ip'], ping: ['ping', 'ping'], uptime: ['uptime', 'uptime'], fetch: ['fetch', 'fetch'], poker: ['poker [<room>]', 'poker'], vault: ['vault', 'vault'], tools: ['tools', 'tools'],
    },
    tools: {
        calc: ['calc <sum>', 'calc (12 + 8) * 2.5'], convert: ['convert <number> <unit> <unit>', 'convert 10 km mi'], date: ['date', 'date'], cal: ['cal [<month>] [<year>]', 'cal 12 2026'],
        timer: ['timer [<time> [<text>] | stop]', 'timer 5m tea', ['stop']], todo: ['todo [add <text> | done <number> | rm <number>]', 'todo add buy milk', ['add', 'done', 'rm']], meteo: ['meteo <city>', 'meteo Roma'],
        hash: ['hash [sha256|sha512] <text>', 'hash sha256 hello', ['sha256', 'sha512']], base64: ['base64 [-d] <text>', 'base64 hello'], uuid: ['uuid', 'uuid'], pass: ['pass [<number>]', 'pass 24'],
    },
    look: {
        theme: ['theme [<name>]', 'theme nord', 'theme'], rice: ['rice add <name> <background> <colour>', 'rice add mine #101418 #7aa2f7', ['add']], matrix: ['matrix on|off|<colour>', 'matrix on', ['on', 'off']],
        1999: ['1999 [on|off]', '1999 on', ['on', 'off']], suoni: ['suoni [on|off]', 'suoni on', ['on', 'off']], screensaver: ['screensaver', 'screensaver'],
    },
    fun: {
        cowsay: ['cowsay <text>', 'fortune | cowsay'], ascii: ['ascii <text>', 'ascii hello'], fortune: ['fortune', 'fortune'], dice: ['dice [<number>d<number>]', 'dice 2d6'], coin: ['coin', 'coin'],
        pick: ['pick <name>, <name>, <name>', 'pick pizza, sushi, pasta'], virus: ['virus', 'virus'], goals: ['goals', 'goals'],
    },
};
const TERM_HELP = Object.assign({}, ...Object.values(TERM_GROUPS), { syslog: ['syslog', 'syslog'] });
/** Other names of a command: `help dir` is `help ls`. */
const TERM_SAME = { dir: 'ls', id: 'whoami', quote: 'fortune', man: 'help', salvaschermo: 'screensaver', obiettivi: 'goals', '/whois': 'whois' };
/** Lines that stay out of the history kept in the browser: the commands of the admin and the passwords. */
const TERM_SECRET = /(^|[|&]|\bsudo)\s*(sudo\b|\/(?!whois\b)|(pass|ban|timeout|unban|grantbook|revokebook|grantcv|revokecv|donor|badge|adsfree)\b)/i;

// ---------- texts ----------
const termLang = () => Math.max(0, ['en', 'it', 'es', 'fr', 'de'].indexOf(window.VBLang.ui || window.VBLang.lang));
/** The text of a key in the language of the page, as pieces to print. */
function termText(key, vars = {}) {
    const fill = (s) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return TERM_TEXTS[key][termLang()].split(/(`[^`]*`)/).filter(Boolean).map((s) => (s[0] === '`' ? { cmd: fill(s.slice(1, -1)), text: fill(s.slice(1, -1)).trim() } : fill(s)));
}
const termPlain = (content) => (typeof content === 'string' ? content : content.map((x) => (typeof x === 'string' ? x : x.text ?? x.b)).join(''));
const termWord = (key, vars) => termPlain(termText(key, vars));
const say = (print, key, vars, color = COLORS.INFO) => print(termText(key, vars), color, 'raw');
/** A text of the visitor or of the server: never translated. */
const out = (print, text, color = COLORS.WHITE) => print(text, color, 'raw');
class TermError extends Error { constructor(key, vars) { super(key); this.key = key; this.vars = vars; } }
const termUsage = (name) => TERM_HELP[name][0].replace(/<(\w+)>/g, (m, w) => `<${termWord('w_' + w)}>`);
const wrongUse = (name) => new TermError('usage', { u: termUsage(name) });

// ---------- the line ----------
/** A line as commands: [{ words, after: '' | '&&' | '|', to: file or null, add: ">>", at: where its name is }]. */
function parseLine(line) {
    const list = [];
    let cmd, word = null, start = 0, quote = '', toFile = false;
    const next = (after) => { cmd = { words: [], after, to: null, add: false, at: null }; list.push(cmd); };
    const end = (i) => {
        if (word === null) return;
        if (toFile) { cmd.to = word; toFile = false; } else { if (!cmd.words.length) cmd.at = [start, i]; cmd.words.push(word); }
        word = null;
    };
    const close = (sign) => {
        if (toFile) throw new TermError('incomplete', { c: cmd.add ? '>>' : '>' });
        if (!cmd.words.length) throw sign || cmd.to !== null ? new TermError('misplaced', { c: sign || '>' }) : new TermError('incomplete', { c: cmd.after });
    };
    next('');
    for (let i = 0; i < line.length; i++) {
        const c = line[i], two = line.slice(i, i + 2);
        if (quote) { if (c === quote) quote = ''; else if (c === '\\' && line[i + 1] === quote) word += line[++i]; else word += c; continue; }
        if (/\s/.test(c)) { end(i); continue; }
        if (two === '&&' || c === '|') { end(i); close(two === '&&' ? two : c); next(two === '&&' ? two : c); if (two === '&&') i++; continue; }
        if (c === '>') { end(i); if (toFile) close(); toFile = true; cmd.add = two === '>>'; if (cmd.add) i++; continue; }
        if (word === null) { word = ''; start = i; if (c === "'" && line.includes("'", i + 1)) { quote = c; continue; } }   // the apostrophe of "l'olio" is a letter
        if (c === '"' && line.includes('"', i + 1)) quote = c;
        else if (c === '\\' && /[\s"'\\|>&]/.test(line[i + 1] || '')) word += line[++i];
        else word += c;
    }
    end(line.length);
    close('');
    return list;
}
const quoted = (w) => (w === '' || /[\s"\\|>]|^'|&&/.test(w) ? '"' + w.replace(/["\\]/g, '\\$&') + '"' : w);

const termSaved = (key, or) => { try { return JSON.parse(localStorage.getItem(key)) || or; } catch (e) { return or; } };
const termKeep = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* no room or private mode: until the page closes */ } };
const termAliases = termSaved('vb_term_alias', {});
/** The line with the short names of `alias` written in full. */
function expandAliases(line) {
    for (const c of parseLine(line).reverse()) if (Object.hasOwn(termAliases, c.words[0])) line = line.slice(0, c.at[0]) + termAliases[c.words[0]] + line.slice(c.at[1]);
    return line;
}

/** How many letters to change to go from one word to the other. */
function distance(a, b) {
    if (a !== b && [...a].sort().join() === [...b].sort().join()) return 1;   // the same letters in another order: "hepl"
    let row = [...b, ''].map((x, i) => i);
    for (let i = 1; i <= a.length; i++) row = row.reduce((now, up, j) => [...now, j ? Math.min(up + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])) : i], []);
    return row[b.length];
}
function didYouMean(word) {
    if (termPlaces().some((p) => p.id === word)) return 'open ' + word;
    const near = [...getAvailableCommands(), ...Object.keys(termAliases)].map((c) => [distance(word, c), c]).sort((a, b) => a[0] - b[0])[0];
    return near && near[0] <= (word.length < 5 ? 1 : 2) ? near[1] : '';
}

/** Runs a line. What goes into a "|" or a file is not shown; the errors always are. */
async function handleCommand(line, print, bigLetters) {
    const fault = (e, name, show) => {
        if (!(e instanceof TermError)) { console.error(e); e = new TermError('broken', { c: name }); }
        say(show, e.key, e.vars, COLORS.ERROR);
    };
    let list, ok = true, text;
    try { list = parseLine(expandAliases(line)); } catch (e) { fault(e, line, print); return; }
    for (const [i, cmd] of list.entries()) {
        if (cmd.after === '&&') { if (!ok) return; text = undefined; }
        const piped = list[i + 1]?.after === '|', kept = [], name = cmd.words[0].toLowerCase();
        ok = true;
        const show = (content, color, mode = '') => {
            if (color === COLORS.ERROR) ok = false;
            if ((piped || cmd.to !== null) && color !== COLORS.ERROR && color !== COLORS.WARNING) kept.push(/\blist\b/.test(mode) ? content.map((x) => x.text).join('\n') : termPlain(content));
            else print(content, color, mode);
        };
        try {
            if (Object.hasOwn(commandHandlers, name)) window.vbDid?.(text === undefined ? '$' + name : '$|');   // js/os-obiettivi.js: the name of the command, never the rest
            if (Object.hasOwn(commandHandlers, name)) await commandHandlers[name](cmd.words.slice(1), show, cmd.words.join(' '), bigLetters, text);   // not "constructor"
            else { const d = didYouMean(name); throw new TermError(d ? 'did_you_mean' : 'not_found', { c: cmd.words[0], d }); }
            text = kept.join('\n');
            if (cmd.to !== null && ok) writeFile(cmd.to, text, cmd.add);
        } catch (e) { fault(e, name, show); }
        if (piped && !ok) return;
    }
}

// ---------- files ----------
/** The folder the visitor is in; the nearest one above when it was deleted. */
function here() {
    let dir = fileSystem, n = 0;
    while (n < currentPath.length && Object.hasOwn(dir, currentPath[n]) && dir[currentPath[n]].type === 'dir') dir = dir[currentPath[n++]].children;
    if (n < currentPath.length) currentPath = currentPath.slice(0, n);
    return currentPath;
}
/** Where a path leads: { path, name, node (undefined: not there), dir (what is in the folder around it) }. */
function locate(text) {
    const path = /^(~(?=\/|$)|\/)/.test(text) ? ['~'] : [...here()];
    for (const n of text.replace(/^~(?=\/|$)/, '').split('/')) { if (n === '..') { if (path.length > 1) path.pop(); } else if (n && n !== '.') path.push(n); }
    let node = fileSystem['~'], dir = null;
    for (const n of path.slice(1)) {
        if (!node) throw new TermError('no_file', { f: text });
        if (node.type !== 'dir') throw new TermError('not_dir', { f: text });
        dir = node.children;
        node = Object.hasOwn(dir, n) ? dir[n] : undefined;
    }
    return { path, dir, node, name: path[path.length - 1] };
}
const there = (text) => { const at = locate(text); if (!at.node) throw new TermError('no_file', { f: text }); return at; };
function folderAt(text) { const at = there(text); if (at.node.type !== 'dir') throw new TermError('not_dir', { f: text }); return at; }
function readFile(text) { const { node } = there(text); if (node.type === 'dir') throw new TermError('is_dir', { f: text }); if (node.blob) throw new TermError('not_text', { f: text }); return node.content || ''; }
const saveFiles = () => { if (saveFileSystem() === false) throw new TermError('full'); };
/** Puts a file or a folder where there is nothing yet. */
function put(at, node) {
    if (at.node) throw new TermError('exists', { f: at.name });
    if (/["\\]|^(__proto__|~)$/.test(at.name) || at.name.length > 80) throw new TermError('bad_name', { f: at.name });
    at.dir[at.name] = node;
}
function writeFile(path, text, add = false) {
    const at = locate(path), old = at.node?.content || '';
    if (at.node?.type === 'dir') throw new TermError('is_dir', { f: path });
    if (add && at.node?.blob) throw new TermError('not_text', { f: path });
    if (!at.node) put(at, { type: 'file', content: '' });
    at.dir[at.name] = { type: 'file', content: add && old ? old.replace(/\n?$/, '\n') + text : text, t: Date.now() };
    if (at.name.endsWith('.conf')) parseAndApplyRiceConf(at.dir[at.name].content);
    saveFiles();
    if (at.node) window.vbBytes?.free([at.node]);   // it was a picture: now it is a text
}
const textLines = (text) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));
/** Takes the -x options out of the arguments: { opts: 'rn', rest, n: the number of -n 3 or -3 }. */
function options(args) {
    const rest = []; let opts = '', n = null;
    for (let i = 0; i < args.length; i++) {
        const m = /^-n?(\d+)$/.exec(args[i]);
        if (m) n = +m[1]; else if (args[i] === '-n' && /^\d+$/.test(args[i + 1] || '')) n = +args[++i];
        else if (/^-[a-z]+$/i.test(args[i])) opts += args[i].slice(1); else rest.push(args[i]);
    }
    return { opts, rest, n };
}
/** The text a command works on: its file, or what comes from the "|". */
function source(name, files, piped) {
    if (files.length) return files.map(readFile).join('\n');
    if (piped === undefined) throw wrongUse(name);
    return piped;
}
const listed = (node, all) => Object.keys(node.children).filter((n) => all || n[0] !== '.').sort((a, b) => (node.children[b].type === 'dir') - (node.children[a].type === 'dir') || a.localeCompare(b, undefined, { numeric: true }));
/** Every file and folder under a folder: fn(path, node, the drawing of the tree). */
function walk(node, path, fn, all = false, draw = '') {
    const names = listed(node, all);
    names.forEach((n, i) => {
        const last = i === names.length - 1, kid = node.children[n];
        fn(path + '/' + n, kid, draw + (last ? '└── ' : '├── ') + n + (kid.type === 'dir' ? '/' : ''));
        if (kid.type === 'dir') walk(kid, path + '/' + n, fn, all, draw + (last ? '    ' : '│   '));
    });
}

Object.assign(commandHandlers, {
    ls(args, print) {
        const { opts, rest } = options(args), at = there(rest[0] || '.'), all = opts.includes('a');
        if (at.node.type !== 'dir') { out(print, at.name); return; }
        const base = rest[0] ? rest[0].replace(/\/?$/, '/') : '';
        const items = listed(at.node, all).map((n) => (at.node.children[n].type === 'dir' ? { cmd: 'cd ' + quoted(base + n), text: n + '/', dir: true } : { cmd: 'cat ' + quoted(base + n), text: n }));
        if (items.length) print(items, COLORS.WHITE, 'raw list'); else say(print, 'empty', {}, COLORS.WARNING);
    },
    cd(args) { currentPath = folderAt(args.join(' ') || '~').path; },
    pwd(args, print) { out(print, here().join('/')); },
    tree(args, print) {
        const at = folderAt(args[0] || '.'), lines = [args[0] || '.'];
        walk(at.node, '', (p, node, draw) => lines.push(draw));
        out(print, lines.join('\n'));
    },
    find(args, print) {
        const found = [], word = args.join(' ').toLowerCase(), all = word[0] === '.';
        walk(folderAt('.').node, here().join('/'), (p, node) => { if (p.slice(p.lastIndexOf('/') + 1).toLowerCase().includes(word)) found.push(p + (node.type === 'dir' ? '/' : '')); }, all);
        if (!found.length) throw new TermError('nothing');
        out(print, found.join('\n'));
    },
    cat(args, print, line, big, piped) { out(print, source('cat', args, piped)); },
    nano(args, print) {
        const path = args.join(' ');
        if (!path) throw wrongUse('nano');
        const at = locate(path);
        if (at.node?.type === 'dir') throw new TermError('is_dir', { f: path });
        if (at.node?.blob) throw new TermError('not_text', { f: path });
        const full = at.path.join('/');   // the visitor can change folder while the editor is open
        window.openNanoEditor(at.name, at.node?.content || '', (text) => {
            try { writeFile(full, text); say(print, 'saved', { f: at.name }); } catch (e) { say(print, e.key || 'broken', e.vars || { c: 'nano' }, COLORS.ERROR); }
        });
    },
    touch(args) {
        if (!args.length) throw wrongUse('touch');
        for (const f of args) { const at = locate(f); if (at.node) at.node.t = Date.now(); else put(at, { type: 'file', content: '', t: Date.now() }); }
        saveFiles();
    },
    mkdir(args) {
        if (!args.length) throw wrongUse('mkdir');
        for (const f of args) put(locate(f), { type: 'dir', children: {}, t: Date.now() });
        saveFiles();
    },
    cp(args) {
        const { rest } = options(args);
        if (rest.length !== 2) throw wrongUse('cp');
        const from = there(rest[0]);
        let to = locate(rest[1]);
        if (to.node?.type === 'dir') to = locate(rest[1] + '/' + from.name);
        put(to, structuredClone(from.node));
        saveFiles();
    },
    mv(args) {
        if (args.length !== 2) throw wrongUse('mv');
        const from = there(args[0]);
        if (!from.dir) throw new TermError('keep_home');
        let to = locate(args[1]);
        if (to.node?.type === 'dir') to = locate(args[1] + '/' + from.name);
        if (from.node.type === 'dir' && from.path.every((n, i) => n === to.path[i])) throw new TermError('inside');
        put(to, from.node);
        delete from.node.was;   // where it was before the trash (js/os-file.js)
        delete from.dir[from.name];
        saveFiles();
    },
    rm(args) {
        const { opts, rest } = options(args), gone = [];
        if (!rest.length) throw wrongUse('rm');
        for (const f of rest) {
            const at = there(f);
            if (!at.dir) throw new TermError('keep_home');
            if (at.node.type === 'dir' && Object.keys(at.node.children).length && !/r/i.test(opts)) throw new TermError('not_empty', { f, q: quoted(f) });
            gone.push(at.node);
            delete at.dir[at.name];
        }
        here();
        saveFiles();
        window.vbBytes?.free(gone);
    },
    grep(args, print, line, big, piped) {
        const { opts, rest: [word, ...files] } = options(args);
        if (!word) throw wrongUse('grep');
        const found = textLines(source('grep', files, piped)).filter((l) => l.toLowerCase().includes(word.toLowerCase()) !== opts.includes('v'));
        if (!found.length) throw new TermError('nothing');
        out(print, found.join('\n'));
    },
    head(args, print, line, big, piped) { const { rest, n } = options(args); out(print, textLines(source('head', rest, piped)).slice(0, n ?? 10).join('\n')); },
    tail(args, print, line, big, piped) { const { rest, n } = options(args), all = textLines(source('tail', rest, piped)); out(print, all.slice(Math.max(0, all.length - (n ?? 10))).join('\n')); },
    wc(args, print, line, big, piped) {
        const { opts, rest } = options(args), text = source('wc', rest, piped);
        const n = { l: textLines(text).length, w: text.split(/\s+/).filter(Boolean).length, c: [...text].length };
        out(print, Object.keys(n).filter((k) => !opts || opts.includes(k)).map((k) => n[k]).join('  '));
    },
    sort(args, print, line, big, piped) {
        const { opts, rest } = options(args);
        const list = textLines(source('sort', rest, piped)).sort(opts.includes('n') ? (a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b) : (a, b) => a.localeCompare(b));
        out(print, (opts.includes('r') ? list.reverse() : list).join('\n'));
    },
    uniq(args, print, line, big, piped) {
        const { opts, rest } = options(args), runs = [];
        for (const l of textLines(source('uniq', rest, piped))) { const last = runs[runs.length - 1]; if (last && last[1] === l) last[0]++; else runs.push([1, l]); }
        out(print, runs.map(([n, l]) => (opts.includes('c') ? `${String(n).padStart(4)} ${l}` : l)).join('\n'));
    },
    echo(args, print) { out(print, args.join(' ')); },

    // ---------- the terminal ----------
    help(args, print) {
        const name = (args[0] || '').toLowerCase();
        if (name) {
            const real = Object.hasOwn(TERM_SAME, name) ? TERM_SAME[name] : name, admin = [name, '/' + name].find((n) => Object.hasOwn(ADMIN_HELP, n));
            if (Object.hasOwn(TERM_HELP, real)) {
                say(print, 'c_' + real, {}, COLORS.WHITE);
                say(print, 'usage', { u: termUsage(real) });
                say(print, 'example', { e: TERM_HELP[real][1] });
            } else if (admin && window.SESSION_STATE.isAdmin) out(print, ADMIN_HELP[admin]);
            else throw new TermError('no_help', { c: args[0] });
            return;
        }
        const row = (c, text) => print([{ cmd: c + ' ', text: c.padEnd(10) }, ' ', text], COLORS.WHITE, 'raw row');
        for (const [g, list] of Object.entries(TERM_GROUPS)) {
            print([{ b: termWord('g_' + g) }], COLORS.CYAN, 'raw head');
            for (const c of Object.keys(list).sort((a, b) => (g === 'look') * ((a === '1999') - (b === '1999')))) row(c, termWord('c_' + c));   // a number comes first in an object
        }
        if (window.SESSION_STATE.isAdmin) {
            print([{ b: termWord('g_admin') }], COLORS.CYAN, 'raw head');
            row('syslog', termWord('c_syslog'));
            for (const [c, text] of Object.entries(ADMIN_HELP)) row(c, text);
        }
        print('', COLORS.INFO, 'raw');
        for (const k of ['help_more', 'help_join', 'help_keys']) say(print, k);
    },
    history(args, print) {
        if (args[0] === '-c') { window.Term.forget(); say(print, 'hist_off'); return; }
        out(print, window.Term.history.map((l, i) => `${String(i + 1).padStart(4)}  ${l}`).join('\n'));
    },
    alias(args, print) {
        const text = args.join(' '), [, name, value] = /^([\w-]{1,20})=(.+)$/.exec(text) || [];
        if (args[0] === '-d') {
            if (!Object.hasOwn(termAliases, args[1])) throw new TermError('alias_no', { n: args[1] || '' });
            delete termAliases[args[1]];
        } else if (name && name !== '__proto__') { parseLine(value); termAliases[name] = value; }
        else if (text) throw wrongUse('alias');
        else {
            const list = Object.entries(termAliases);
            if (list.length) out(print, list.map(([n, v]) => `${n}="${v}"`).join('\n')); else say(print, 'alias_none');
            return;
        }
        termKeep('vb_term_alias', termAliases);
    },
    // the pretend viruses of js/os-virus.js, and what runs on a desktop where nothing runs
    ps(args, print) { for (const p of window.vbVirus?.procs() || []) out(print, `${String(p.pid).padStart(4)}  ${String(p.cpu).padStart(3)}%  ${p.name}`); },
    kill(args, print) {
        const p = args.at(-1);   // kill -9 4
        if (!p) throw wrongUse('kill');
        const answer = window.vbVirus?.kill(p);
        if (!answer) throw new TermError('kill_none', { c: p });
        say(print, answer);
    },
    virus(args, print) { window.openWindow('win-virus'); say(print, 'virus_open'); },
    goals(args, print) { window.openWindow('win-goals'); say(print, 'goals_open'); },
    screensaver(args, print) { if (onPhone()) throw new TermError('saver_phone'); say(print, 'saver_on'); window.vbSaver.start(); },
    clear() { window.Term.clear(); },
    exit() { if (onPhone()) history.back(); else window.closeWindow('win-terminal'); },
});

// ---------- the site ----------
const onPhone = () => matchMedia('(max-width: 768px)').matches;
/** Shows an address in the window of an app; on a phone the page itself. */
function goIn(id, href) {
    if (onPhone()) { location.href = href; return; }
    document.querySelector(`#${id} iframe`).src = href;
    window.openWindow(id);
}
const TERM_PAGES = {
    home: 'index.php', account: 'pages/account.php', login: 'pages/login.php', news: 'pages/novita.php', rankings: 'pages/classifiche.php', matches: 'pages/partite.php', ideas: 'pages/idee.php', dialects: 'pages/dialetti.php',
    tempmail: 'pages/tempmail.php', articles: 'pages/articoli.php', privacy: 'pages/privacy.php', security: 'pages/sicurezza.php', credits: 'pages/credits.php', contacts: 'pages/contatti.php', project: 'pages/progetto.php',
};
let termPlacesList = null;
/** What `open`, and a link among the files (js/os-file.js), can open: the apps of the desktop, the games (written in the page by desktop.php) and some pages. */
function termPlaces() {
    if (termPlacesList) return termPlacesList;
    const data = document.getElementById('term-games');
    return termPlacesList = [
        ...[...document.querySelectorAll('.os-apps [data-open]')].map((b) => ({ id: b.dataset.open.slice(4), name: b.textContent.trim(), href: document.querySelector(`#${b.dataset.open} iframe`)?.dataset.src, run: () => b.click() })),
        ...(data ? JSON.parse(data.textContent) : []).map(([id, href, name, line]) => ({ id, name, line, game: true, href: 'pages/' + href, run: () => goIn('win-games', 'pages/' + href) })),
        ...Object.entries(TERM_PAGES).map(([id, href]) => ({ id, name: id, href, run: () => { location.href = href; } })),
    ];
}
async function getJson(url) { try { return await (await fetch(url, { cache: 'no-store' })).json(); } catch (e) { throw new TermError('offline'); } }
const spell = (s) => ({ d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60) });

Object.assign(commandHandlers, {
    open(args, print) {
        const word = args.join(' ').toLowerCase(), all = termPlaces();
        if (!word) throw wrongUse('open');
        const one = all.find((p) => p.id === word) || all.find((p) => p.name.toLowerCase() === word), some = one ? [one] : all.filter((p) => window.vbFind(p.id + ' ' + p.name, word));
        if (!some.length) throw new TermError('no_place', { c: args.join(' ') });
        if (some.length > 1) { say(print, 'which'); print(some.slice(0, 12).map((p) => ({ cmd: 'open ' + p.id, text: p.id })), COLORS.WHITE, 'raw list'); return; }
        say(print, 'opening', { n: some[0].name });
        some[0].run();
    },
    games(args, print) {
        const list = termPlaces().filter((p) => p.game && window.vbFind(`${p.id} ${p.name} ${p.line}`, args.join(' ')));
        if (!list.length) throw new TermError('nothing');
        for (const p of list) print([{ cmd: 'open ' + p.id, text: p.id.padEnd(12) }, ' ', { b: p.name }, ' ', p.line], COLORS.WHITE, 'row wide');
    },
    wiki(args) { if (!args.length) throw wrongUse('wiki'); goIn('win-wiki', 'pages/wikipedia.php?q=' + encodeURIComponent(args.join(' '))); },
    msg(args) {
        if (!args[0]) throw wrongUse('msg');
        if (!window.SESSION_STATE.loggedIn) throw new TermError('account_first');
        goIn('win-chat', 'pages/chat.php#dm/' + encodeURIComponent(args[0].replace(/^@/, '')));
    },
    poker(args) { goIn('win-games', 'pages/poker.php' + (args.length ? '?room=' + encodeURIComponent(args[args.length - 1]) : '')); },
    vault() { window.openWindow('win-vault'); },
    tools() { goIn('win-tools', 'pages/strumenti.php'); },
    whoami(args, print) {
        const s = window.SESSION_STATE, name = s.username || document.getElementById('guest-term-box')?.dataset.user || 'guest';
        say(print, s.isAdmin ? 'me_admin' : s.loggedIn && !name.startsWith('guest_') ? 'me_user' : 'me_guest', { u: name }, COLORS.WHITE);
    },
    async ping(args, print) {
        if (args[0] && !location.hostname.endsWith(args[0].replace(/^https?:\/\//, ''))) say(print, 'ping_other');
        const times = [], T = 4;
        for (let i = 0; i < T; i++) {
            if (i) await new Promise((r) => setTimeout(r, 300));
            const t = performance.now();
            try { await fetch('api/health.php', { cache: 'no-store' }); } catch (e) { say(print, 'offline', {}, COLORS.WARNING); continue; }
            times.push(performance.now() - t);
            say(print, 'ping_one', { n: Math.round(times[times.length - 1]) }, COLORS.WHITE);
        }
        if (!times.length) throw new TermError('offline');
        say(print, 'ping_sum', { k: times.length, t: T, n: Math.round(times.reduce((a, b) => a + b) / times.length) });
    },
    async uptime(args, print) {
        const d = await getJson('api/status.php');
        if (!d.success || d.uptime_seconds == null) throw new TermError('offline');
        say(print, 'up_for', spell(d.uptime_seconds), COLORS.WHITE);
        if (Array.isArray(d.load)) say(print, 'up_load', { l: d.load.join('  ') });
    },
    async fetch(args, print) {
        const d = await getJson('api/status.php'), html = document.documentElement.classList, ua = navigator.userAgent, box = document.getElementById('guest-term-box');
        const [, app, version] = /(Firefox|Edg|OPR)\/(\d+)/.exec(ua) || /(Chrome)\/(\d+)/.exec(ua) || /(Version)\/(\d+)/.exec(ua) || [];
        const style = html.contains('retro1999') ? '1999' : html.contains('aero') ? 'Frutiger Aero' : html.contains('cyber') ? 'Cyberpunk' : 'Talvera', up = d.uptime_seconds == null ? null : spell(d.uptime_seconds);
        print(' /\\_/\\\n( o.o )  ' + window.Term.who + '\n > ^ <', COLORS.CYAN, 'raw');
        for (const [k, v] of [['site', 'Talvera ' + box.dataset.version], ['style', `${style}, ${document.documentElement.dataset.rice}`], ['server', up && `${up.d} d ${up.h} h ${up.m} min`], ['memory', d.mem_used_pct != null && d.mem_used_pct + '%'],
            ['browser', app && `${{ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[app] || app} ${version}`], ['screen', `${screen.width}×${screen.height}`]]) {
            if (v) print([{ b: termWord('f_' + k).padEnd(12) }, ' ', v], COLORS.WHITE, 'raw row');
        }
    },
});

// ---------- tools ----------
/** A whole number from 0 to n - 1, every one as likely as the others. */
function chance(n) {
    const box = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n;
    do crypto.getRandomValues(box); while (box[0] >= top);
    return box[0] % n;
}
const CALC_WORDS = { pi: Math.PI, e: Math.E };
const CALC_FUNCTIONS = { sqrt: Math.sqrt, cbrt: Math.cbrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, ln: Math.log, log: Math.log10, exp: Math.exp, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil };
/** The result of a sum written by hand: "2,5 x 3", "200 + 10%", "sqrt(2)^3", "sin(30°)". A small parser: nothing of it runs as code. */
function calculate(text) {
    if (termLang() === 0) text = text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');   // "1,000" is a thousand in English only
    const s = text.toLowerCase().replace(/(\d),(?=\d)/g, '$1.').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, ' ').trim();
    let i = 0, percent = false;
    const bad = () => new TermError('calc_bad', { c: s.slice(i, i + 10) || s.slice(-10) || '…' });
    const eat = (...signs) => { if (s[i] === ' ') i++; const x = signs.find((w) => s.startsWith(w, i)); if (x) i += x.length; return x; };
    const atom = () => {
        let v;
        if (eat('(')) { v = sum(); if (!eat(')')) throw bad(); } else {
            const m = /^(?:(\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+)/.exec(s.slice(i));
            if (!m) throw bad();
            if (m[1]) { i += m[0].length; v = Number(m[0]); } else if (Object.hasOwn(CALC_WORDS, m[0])) { i += m[0].length; v = CALC_WORDS[m[0]]; } else if (Object.hasOwn(CALC_FUNCTIONS, m[0])) { i += m[0].length; eat(''); v = CALC_FUNCTIONS[m[0]](atom()); } else throw bad();
        }
        if (eat('°')) v *= Math.PI / 180;
        return v;
    };
    const signed = () => { if (eat('-')) return -signed(); if (eat('+')) return signed(); const v = atom(); return eat('**', '^') ? v ** signed() : v; };
    const factor = () => { const v = signed(); percent = /^ ?%(?! ?[\d(a-wyz.])/.test(s.slice(i)); if (percent) { eat('%'); return v / 100; } return v; };   // "10%", but not "10 % 3"
    const product = () => {
        let v = factor();
        for (let x; (x = eat('*', 'x', '/', '%')); percent = false) { const w = factor(); v = x === '/' ? v / w : x === '%' ? v % w : v * w; }
        return v;
    };
    const sum = () => { let v = product(); percent = false; for (let x; (x = eat('+', '-')); percent = false) { let w = product(); if (percent) w *= v; v = x === '+' ? v + w : v - w; } return v; };   // 200 + 10% = 220
    if (s.length > 300) throw new TermError('calc_none');
    const v = sum();
    if (i < s.length) throw bad();
    if (!Number.isFinite(v)) throw new TermError('calc_none');
    return String(Number(v.toPrecision(12)));
}
/** The converter of pages/strumenti.php, loaded the first time it is needed. */
const units = () => (window.VBUnits ? Promise.resolve(window.VBUnits) : new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = 'js/strumenti/unita.js?v=' + document.getElementById('guest-term-box').dataset.version;
    s.onload = () => done(window.VBUnits); s.onerror = () => fail(new TermError('offline'));
    document.head.append(s);
}));
/** Seconds in "5m", "90s", "1h30m"; a number alone is minutes. 0 = not a time. */
function seconds(text) {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(/^\d+$/.test(text) ? text + 'm' : text) || [];
    return (m[1] || 0) * 3600 + (m[2] || 0) * 60 + (m[3] || 0) * 1;
}
const termTimers = new Map();   // shortcut: they live as long as the page, move them to localStorage if somebody needs them after a reload

Object.assign(commandHandlers, {
    calc(args, print, line, big, piped) { const sum = args.join(' ') || piped; if (!sum) throw wrongUse('calc'); out(print, calculate(sum)); },
    async convert(args, print) {
        if (args.length < 2) throw wrongUse('convert');
        const U = await units(), words = args.join(' ').replace(/^([\d.,]+)(?=[^\d\s.,])/, '$1 ').split(' ');
        let q = U.parseQuery(words.join(' '));
        for (let i = 2; !q?.to && i < words.length; i++) q = U.parseQuery([...words.slice(0, i), 'in', ...words.slice(i)].join(' '));   // "10 km mi": try every place for the "in"
        if (!q?.to) throw new TermError('conv_bad');
        out(print, `${U.format(q.value, 12)} ${U.sym(q.from)} = ${U.format(U.convert(q.value, q.cat, q.from, q.to), 7)} ${U.sym(q.to)}`);
    },
    date(args, print) { out(print, new Date().toLocaleString(window.VBLang.ui || window.VBLang.lang, { dateStyle: 'full', timeStyle: 'medium' })); },
    cal(args, print) {
        const now = new Date(), lang = window.VBLang.ui || window.VBLang.lang, [a, b] = args.map(Number), alone = args.length === 1 && a > 12;
        const month = args.length && !alone ? a : now.getMonth() + 1, year = alone ? a : args.length > 1 ? b : now.getFullYear();
        if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1 || year > 9999) throw wrongUse('cal');
        const first = new Date(2000, month - 1, 1); first.setFullYear(year);
        const days = new Date(2000, month, 0); days.setFullYear(year, month, 0);
        const title = first.toLocaleDateString(lang, { month: 'long', year: 'numeric' }), today = now.getFullYear() === year && now.getMonth() === month - 1 ? now.getDate() : 0;
        const pieces = [' '.repeat(Math.max(0, Math.floor((20 - title.length) / 2))), { b: title }, '\n',
            [...Array(7)].map((x, i) => new Date(2024, 0, 1 + i).toLocaleDateString(lang, { weekday: 'short' }).slice(0, 2).padStart(2)).join(' ') + '\n' + '   '.repeat((first.getDay() + 6) % 7)];
        for (let d = 1; d <= days.getDate(); d++) {
            const end = new Date(first.getFullYear(), month - 1, d); end.setFullYear(year);
            pieces.push(d === today ? { b: String(d).padStart(2), now: true } : String(d).padStart(2), d === days.getDate() ? '' : end.getDay() === 0 ? '\n' : ' ');
        }
        print(pieces, COLORS.WHITE, 'raw');
    },
    timer(args, print) {
        if (!args.length) {
            if (!termTimers.size) { say(print, 'timer_none'); return; }
            for (const t of termTimers.values()) { const s = Math.max(0, Math.round((t.end - Date.now()) / 1000)); out(print, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}  ${t.what}`); }
            return;
        }
        if (args[0] === 'stop') { termTimers.forEach((t, id) => clearTimeout(id)); termTimers.clear(); say(print, 'timer_off'); return; }
        const s = seconds(args[0]);
        if (!s || s > 86400) throw wrongUse('timer');
        const what = args.slice(1).join(' ') || args[0];
        const id = setTimeout(() => {
            termTimers.delete(id);
            window.openWindow('win-terminal');
            say(window.Term.print, 'timer_end', { t: what }, COLORS.WARNING);
            TermSound.play('bell', true);
            if (document.hidden && window.Notification?.permission === 'granted') { try { new Notification(termWord('timer_end', { t: what })); } catch (e) { /* only from a service worker on phones */ } }
        }, s * 1000);
        termTimers.set(id, { end: Date.now() + s * 1000, what });
        say(print, 'timer_on', { t: args[0] });
    },
    todo(args, print) {
        const FILE = '~/todo.txt', at = locate(FILE), list = textLines(at.node?.content || ''), [what, ...rest] = args, n = Number(rest[0]);
        if (what === 'add' && rest.length) list.push('[ ] ' + rest.join(' '));
        else if (what === 'done' || what === 'rm') {
            if (!(Number.isInteger(n) && n >= 1 && n <= list.length)) throw new TermError('todo_no', { n: rest[0] || '' });
            if (what === 'rm') list.splice(n - 1, 1); else list[n - 1] = '[x] ' + list[n - 1].replace(/^\[.\] /, '');
        } else if (what && what !== 'list') throw wrongUse('todo');
        if (what && what !== 'list') writeFile(FILE, list.join('\n'));
        if (list.length) out(print, list.map((l, i) => `${String(i + 1).padStart(2)}  ${l}`).join('\n')); else say(print, 'todo_none');
    },
    async hash(args, print, line, big, piped) {
        const name = { sha256: 'SHA-256', sha512: 'SHA-512' }[args[0]?.toLowerCase()], text = args.slice(name ? 1 : 0).join(' ') || piped;
        if (!text) throw wrongUse('hash');
        out(print, [...new Uint8Array(await crypto.subtle.digest(name || 'SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join(''));
    },
    base64(args, print, line, big, piped) {
        const back = args[0] === '-d', text = args.slice(back ? 1 : 0).join(' ') || piped;
        if (!text) throw wrongUse('base64');
        if (!back) { out(print, btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''))); return; }
        let plain;
        try { plain = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0))); } catch (e) { throw new TermError('not_b64'); }
        out(print, plain);
    },
    uuid(args, print) { out(print, crypto.randomUUID()); },
    pass(args, print) {
        const n = args.length ? Number(args[0]) : 20, SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%*+-=?@_';   // without the look-alikes O 0 I l 1
        if (!Number.isInteger(n) || n < 8 || n > 128) throw new TermError('usage', { u: 'pass 8…128' });
        out(print, Array.from({ length: n }, () => SIGNS[chance(SIGNS.length)]).join(''));
    },
    dice(args, print) {
        const [, n, sides] = /^(\d*)d(\d+)$/i.exec(args[0] || '1d6') || [], many = Number(n || 1);
        if (!sides || many < 1 || many > 100 || sides < 2 || sides > 1000) throw wrongUse('dice');
        const rolls = Array.from({ length: many }, () => 1 + chance(Number(sides)));
        out(print, many > 1 ? `${rolls.join(' + ')} = ${rolls.reduce((a, b) => a + b)}` : String(rolls[0]));
    },
    coin(args, print) { say(print, 'coin_' + (1 + chance(2)), {}, COLORS.WHITE); },
    pick(args, print) {
        const text = args.join(' '), list = text.split(text.includes(',') ? ',' : ' ').map((x) => x.trim()).filter(Boolean);
        if (list.length < 2) throw wrongUse('pick');
        out(print, list[chance(list.length)]);
    },
});
for (const [other, name] of Object.entries(TERM_SAME)) commandHandlers[other] = commandHandlers[name];
baseSystemCommands.push(...Object.values(TERM_GROUPS).flatMap((g) => Object.keys(g)));

// ---------- completion ----------
/** The words that can stand at the end of a line: { from: where the last word starts, words }. */
function complete(line) {
    const part = /[^|]*$/.exec(line.replaceAll('&&', '||'))[0], word = /(?:[^\s\\">]|\\.|"[^"]*"?)*$/.exec(part)[0], from = line.length - word.length;
    const before = part.slice(0, part.length - word.length).trim(), name = before.split(/\s/)[0].toLowerCase(), like = (list) => list.filter((w) => w.toLowerCase().startsWith(word.toLowerCase()));
    if (!before) return { from, words: like([...getAvailableCommands(), ...Object.keys(termAliases)]) };
    const kind = before.endsWith('>') ? 'file' : TERM_HELP[TERM_SAME[name] || name]?.[2];
    if (Array.isArray(kind)) return { from, words: like(kind) };
    if (kind === 'command') return { from, words: like(getAvailableCommands()) };
    if (kind === 'place') return { from, words: like([...new Set(termPlaces().flatMap((p) => [p.id, ...(p.game || /\s/.test(p.name) ? [] : [p.name.toLowerCase()])]))]) };
    if (kind === 'room') return { from, words: like((window.chatRooms || [{ id: 'general' }, { id: 'dev' }, { id: 'lounge' }]).map((r) => r.id)) };
    if (kind === 'theme') return { from, words: like([...themeNames(), ...Object.keys(termSaved('custom_rices', {}))]) };
    if (kind !== 'file' && kind !== 'folder') return { from, words: [] };
    const typed = word.replace(/"/g, '').replace(/\\(.)/g, '$1'), cut = typed.lastIndexOf('/') + 1, start = typed.slice(cut).toLowerCase();
    let node;
    try { node = folderAt(typed.slice(0, cut) || '.').node; } catch (e) { return { from, words: [] }; }
    return { from, words: listed(node, start[0] === '.').filter((n) => (kind === 'file' || node.children[n].type === 'dir') && n.toLowerCase().startsWith(start)).map((n) => quoted(typed.slice(0, cut) + n + (node.children[n].type === 'dir' ? '/' : ''))) };
}
/** The line with its last word completed by the first one that starts the same; the line itself when nothing does or the word is already whole. */
function suggestion(line) {
    const { from, words } = complete(line), typed = line.slice(from).toLowerCase();
    if (!typed || words.some((w) => w.toLowerCase() === typed)) return line;
    const word = words.find((w) => w.toLowerCase().startsWith(typed));
    return word ? line.slice(0, from) + word : line;
}
