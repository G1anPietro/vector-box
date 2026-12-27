// tools/lingue.js — collects the English texts of the site for the other languages (js/lingue.js, docs/TRADUZIONI.md).
//   node tools/lingue.js new <dir>     the texts that js/lingue/<lang>.js do not have yet, as <dir>/new.json (needs Playwright)
//   node tools/lingue.js add <dir>     adds <dir>/<lang>.json ({ key: translation }) to js/lingue/<lang>.js, after checking tags and numbers
// Texts come from the pages opened in English (visitor and admin), from the strings of the scripts and from the PHP files.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
if (!process.execArgv.includes('--expose-internals')) process.exit(spawnSync(process.execPath, ['--expose-internals', ...process.argv.slice(1)], { stdio: 'inherit' }).status);
const acorn = require('internal/deps/acorn/acorn/dist/acorn');   // Node's own JavaScript parser: no package to install
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const LANGS = ['es', 'fr', 'de'];
const files = (glob) => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', glob], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
/** Question banks, word lists and stories of the games: they are content in two languages, not the interface. */
const CONTENT = /vendor\/|lingue|spia\/i18n|phishing-data|dogana-data|catena-sfide|detective-casi|cruciverba-|parola-words|appunti-it|appunti-prompts|\/rogue\/|dungeon/;

/** The English strings of a script: T('en', 'it'), it ? 'it' : 'en', { en: …, it: … }, VBI18N.add('en', …). */
function fromScript(code) {
    const out = [];
    const text = (n) => {
        if (!n) return null;
        if (n.type === 'Literal') return typeof n.value === 'string' ? n.value : null;
        if (n.type === 'TemplateLiteral') return n.quasis.map((q) => q.value.cooked).join('{x}');
        if (n.type === 'BinaryExpression' && n.operator === '+') { const a = text(n.left), b = text(n.right); return a === null && b === null ? null : (a ?? '{x}') + (b ?? '{x}'); }
        return null;
    };
    const all = (n) => {   // every string inside a table of texts
        const t = text(n);
        if (t !== null) out.push(t);
        else if (n.type === 'ObjectExpression') n.properties.forEach((p) => p.value && all(p.value));
        else if (n.type === 'ArrayExpression') n.elements.forEach((e) => e && all(e));
        else if (/FunctionExpression/.test(n.type)) all(n.body);
        else if (n.type === 'ConditionalExpression') { all(n.consequent); all(n.alternate); }
        else walk(n);
    };
    const name = (p) => p.key && (p.key.name || p.key.value);
    function walk(n) {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (n.type === 'ConditionalExpression') {
            const t = code.slice(n.test.start, n.test.end);
            if (/^(it|IT)$|=== 'it'$/.test(t)) { all(n.alternate); return; }
            if (/=== 'en'$/.test(t)) { all(n.consequent); return; }
        }
        if (n.type === 'CallExpression') {
            const f = n.callee.name || (n.callee.property && n.callee.property.name) || '';
            if (/^(T|L|tt)$/.test(f) && n.arguments.length > 1 && text(n.arguments[0]) !== null && text(n.arguments[1]) !== null) { all(n.arguments[0]); return; }
            if (f === 'add' && n.arguments[0] && n.arguments[0].value === 'en' && n.arguments[1]) { all(n.arguments[1]); return; }
        }
        if (n.type === 'ObjectExpression') {
            const en = n.properties.find((p) => name(p) === 'en');
            if (en) { if (!n.properties.some((p) => name(p) === 'es')) all(en.value); return; }
        }
        for (const k in n) if (k !== 'type' && n[k] && typeof n[k] === 'object') walk(n[k]);
    }
    walk(acorn.parse(code, { ecmaVersion: 'latest', ...(/^(im|ex)port /m.test(code) ? { sourceType: 'module' } : { allowReturnOutsideFunction: true }) }).body);
    return out;
}

function fromSources() {
    const list = JSON.parse(execFileSync('php', [path.join(__dirname, 'lingue-php.php'), ...files('public/*.php')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }));
    for (const f of files('public/*.js')) if (!CONTENT.test(f)) for (const t of fromScript(fs.readFileSync(path.join(ROOT, f), 'utf8'))) list.push([f, t]);
    return list;
}


const book = (lang) => {
    let b = { exact: {}, forms: {} }; const f = path.join(PUB, 'js/lingue', lang + '.js');
    if (fs.existsSync(f)) new Function('VBLingue', fs.readFileSync(f, 'utf8'))({ add: (x) => { b = x; } });
    return b;
};
const isForm = (k) => /\{\d+\}/.test(k);

/** Every page, opened in English: [address, needs the admin]. */
function pages() {
    const list = ['index.php', 'desktop.php', 'tv.html'];
    for (const f of files('public/pages/*')) if (/\.(html|php)$/.test(f) && !/pagina-it|progetto|resume|doom|articolo\.php/.test(f)) list.push(f.replace('public/', ''));
    const src = fs.readFileSync(path.join(PUB, 'pages/strumenti.php'), 'utf8');
    for (const m of src.matchAll(/^\s*'([a-z]+)' => \[/gm)) list.push('pages/strumenti.php?tool=' + m[1]);
    for (const f of files('public/includes/articoli/*.php')) list.push('pages/articolo.php?slug=' + path.basename(f, '.php'));
    for (const g of ['friends', 'solo']) list.push('pages/giochi.php?g=' + g);
    list.push('pages/login.php?mode=register', 'pages/password_reset.php');
    return list;
}
/** The keys of the open page, as js/lingue.js will ask for them. */
const KEYS = (extra) => {
    const L = window.VBLingue, out = new Set(), key = (k) => { const c = L.plain(L.peel(k).core); if (/\p{L}{2}/u.test(c)) out.add(c); };
    const line = (s) => s.split('\n').forEach((x) => key(L.squash(L.word(x, [])).trim()));
    if (extra) {
        const box = document.createElement('div'), res = [];
        for (const [f, s] of extra) {
            out.clear();
            if (/<\/?[a-z][^>]*>|&[a-z]+;/i.test(s)) { box.innerHTML = s; L.each(box, (e) => key(L.read(e).key)); } else line(s);
            res.push([f, [...out]]);
        }
        return res;
    }
    L.each(document.documentElement, (e) => key(L.read(e).key));
    for (const a of L.ATTRS) for (const e of document.querySelectorAll(`[${a}]`)) if (!e.closest(L.OFF)) line(e.getAttribute(a));
    return [...out];
};

async function open(site, admin, code) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const make = async (cookie) => {
        const c = await browser.newContext({ bypassCSP: true, viewport: { width: 1280, height: 900 }, locale: code || 'en-GB' });
        await c.addCookies([{ name: 'vb_lang', value: code || 'en', url: site.base }]);
        if (cookie) await c.addCookies(cookie.split('; ').map((x) => ({ name: x.split('=')[0], value: x.slice(x.indexOf('=') + 1), url: site.base })));
        return c;
    };
    return { browser, visitor: await make(), admin: await make(admin) };
}
const LINGUE = () => fs.readFileSync(path.join(PUB, 'js/lingue.js'), 'utf8');

/** All the texts of the site: Map key -> where it was seen. */
async function collect(code) {
    const { startSite, makeAdmin } = require('../tests/helpers');
    const site = await startSite(), found = new Map(), put = (k, from) => { if (!found.has(k)) found.set(k, from); };
    try {
        const adm = await makeAdmin(site);
        const b = await open(site, adm.cookieHeader(), code);
        for (const who of ['visitor', 'admin']) {
            const p = await b[who].newPage(); p.on('dialog', (d) => d.dismiss());
            for (const u of pages()) {
                try {
                    await p.goto(`${site.base}/${u}`, { waitUntil: 'load', timeout: 20000 }); await p.waitForTimeout(500);
                    await p.evaluate(LINGUE());
                    for (const k of await p.evaluate(KEYS)) put(k, u);
                } catch (e) { console.error(who, u, String(e.message).split('\n')[0]); }
            }
            if (who === 'admin' && !code) for (const [f, keys] of await p.evaluate(KEYS, fromSources().map(([f, s]) => [f, holes(s)]))) keys.forEach((k) => put(k, f));
        }
        await b.browser.close();
    } finally { await site.stop(); }
    return found;
}
/** {name}, ${…}, %d -> {0}, {1}… */
const holes = (s) => { const ids = []; return s.replace(/\{\w+\}|%[ds]/g, (m) => { let i = m === '{x}' || m[0] === '%' ? -1 : ids.indexOf(m); if (i < 0) i = ids.push(m) - 1; return `{${i}}`; }); };

const same = (a, b, re) => JSON.stringify((a.match(re) || []).sort()) === JSON.stringify((b.match(re) || []).sort());
/** What is wrong with a translation, or ''. */
function fault(key, t) {
    if (typeof t !== 'string' || !t.trim()) return 'empty';
    if (!same(key, t, /<\/?\d+\/?>/g)) return 'tags';
    if (!same(key, t, /#/g)) return 'numbers (#)';
    if (!same(key, t, /\{\d+\}/g)) return 'holes';
    const open = []; for (const m of t.matchAll(/<(\/?)(\d+)(\/?)>/g)) if (m[1]) { if (open.pop() !== m[2]) return 'tags crossed'; } else if (!m[3]) open.push(m[2]);
    return open.length ? 'tags' : '';
}
function save(lang, all) {
    const b = { lang, exact: {}, forms: {} };
    for (const k of Object.keys(all).sort()) b[isForm(k) ? 'forms' : 'exact'][k] = all[k];
    fs.mkdirSync(path.join(PUB, 'js/lingue'), { recursive: true });
    fs.writeFileSync(path.join(PUB, 'js/lingue', lang + '.js'), `// js/lingue/${lang}.js — made by tools/lingue.js, read by js/lingue.js\nVBLingue.add(${JSON.stringify(b, null, 0).replace(/","/g, '",\n"')});\n`);
}

module.exports = { fromScript, book, fault, holes, LANGS };
if (require.main === module) (async () => {
    const [, , what, dir] = process.argv;
    if (what === 'new') {
        const all = await collect(), old = LANGS.map((l) => { const b = book(l); return { ...b.exact, ...b.forms }; });
        const list = [...all].filter(([k]) => !old.every((o) => k in o) && !/^([a-z]{2}(-[A-Z]{2})?|https?:\S+|[\w.-]+\.(php|js|html|css))$/.test(k));
        fs.writeFileSync(path.join(dir, 'new.json'), JSON.stringify(Object.fromEntries(list), null, 1));
        console.log(all.size, 'texts,', list.length, 'new,', list.reduce((a, [k]) => a + k.length, 0), 'characters');
    } else if (what === 'add') {
        for (const lang of LANGS) {
            const b = book(lang), all = { ...b.exact, ...b.forms }, f = path.join(dir, lang + '.json'); let n = 0;
            if (!fs.existsSync(f)) continue;
            for (const [k, t] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))) { const bad = fault(k, t); if (bad) console.log(lang, bad, '|', k.slice(0, 80), '|', String(t).slice(0, 80)); else { all[k] = t; n++; } }
            save(lang, all); console.log(lang, n, 'added,', Object.keys(all).length, 'in all');
        }
    } else console.log('node tools/lingue.js new <dir> | add <dir>');
})();
