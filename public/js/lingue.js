// js/lingue.js — the site in Spanish, French and German. Loaded, with the texts of one language (js/lingue/<lang>.js), only by who reads
// one of them: see the block "es, fr, de" in js/i18n.js, js/tema.js and js/spia/i18n.js.
//
// The pages are written in English and Italian. For the other languages the English page is translated here, paragraph by paragraph:
//   VBLingue.add({ exact: { "English text": "translated text" }, forms: { "{0} wins": "gana {0}" } })
// A text is a whole paragraph, with its tags as <0>…</0> (links and buttons keep working) and its numbers as #: "Up to # <0>players</0>".
// A text that is not in the file stays in English. Never touched: [translate="no"] (what people write), code, fields.
// The files come from tools/lingue.js (docs/TRADUZIONI.md).
(function (root) {
    'use strict';
    const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'data-label'];
    const OFF = '[translate="no"], body [lang="it"]';   // what people write; the Italian half of a guide
    const SKIP = 'script, style, noscript, code, pre, textarea, svg, canvas, iframe, [contenteditable="true"], ' + OFF;
    const INLINE = /^(A|ABBR|B|BDI|BR|BUTTON|CODE|EM|I|IMG|INPUT|KBD|LABEL|MARK|S|SMALL|SPAN|STRONG|SUB|SUP|SVG|TIME|U|WBR|VAR|Q|CITE|DFN|DEL|INS|OUTPUT)$/i;
    const NUM = /(?<!\{)\d+(?:[.,:]\d+)*/g, N0 = 0xE000;   // the numbers of a text: private characters while it is being translated, so each one finds its place again
    const squash = (s) => s.replace(/[\s ]+/g, ' ');
    const plain = (s) => s.replace(/[-]/g, '#');

    const isInline = (e) => INLINE.test(e.tagName) && ![...e.children].some((c) => !isInline(c));
    const hasText = (e) => /\p{L}/u.test(e.textContent);
    const ownText = (e) => [...e.childNodes].some((c) => c.nodeType === 3 && /\p{L}/u.test(c.data));
    const inside = (c) => hasText(c) && isInline(c) && !c.matches(SKIP);   // part of the paragraph around it

    /** Text to key: the numbers become private characters (kept in nums), < and > are not tags. */
    const word = (s, nums) => s.replace(/[<>]/g, (x) => (x === '<' ? '‹' : '›')).replace(NUM, (n) => String.fromCharCode(N0 + nums.push(n) - 1));
    /** A paragraph as a key: { key, nodes (its child elements, by number), nums }. */
    function read(el) {
        const nodes = [], nums = [];
        const go = (e) => {
            let s = '';
            for (const c of e.childNodes) {
                if (c.nodeType === 3) s += word(c.data, nums);
                else if (c.nodeType === 1) {
                    const i = nodes.push(c) - 1;
                    s += inside(c) ? `<${i}>${go(c)}</${i}>` : `<${i}/>`;
                }
            }
            return s;
        };
        return { key: squash(go(el)).trim(), nodes, nums };
    }

    /** Calls fn(element) for every paragraph under el: the outermost elements that have a text of their own. */
    function each(el, fn) {
        if (el.matches(SKIP)) return;
        const own = ownText(el);
        if (own) fn(el);
        const down = (e) => { for (const c of e.children) if (own && inside(c)) down(c); else each(c, fn); };
        down(el);
    }

    const LEAD = /^(?:<\d+\/>|[^\p{L}\p{N}-<{("'“‘«¿¡‹$&@/.-])+/u, TAIL = /(?:<\d+\/>|[\s.:;,·•|–—→+-])+$/;
    /** What is worth translating of a key: without the symbols, icons and numbers around it, its tags counted from 0. { core, pre, post, tags } */
    function peel(key) {
        let core = key, pre = '', post = '', before;
        do {
            before = core;
            core = core.replace(LEAD, (m) => { pre += m; return ''; }).replace(TAIL, (m) => { post = m + post; return ''; });
            const w = /^<(\d+)>(.*)<\/\1>$/.exec(core);
            if (w) { pre += `<${w[1]}>`; post = `</${w[1]}>` + post; core = w[2]; }
        } while (core !== before);
        const tags = [];
        core = core.replace(/<(\/?)(\d+)(\/?)>/g, (m, a, n, b) => { let i = tags.indexOf(n); if (i < 0) i = tags.push(n) - 1; return `<${a}${i}${b}>`; });
        return { core, pre, post, tags };
    }

    /** Key -> translated text (the numbers still private characters), or null. */
    function make(book) {
        const exact = new Map(Object.entries(book.exact || {})), seen = new Map();
        const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const forms = Object.entries(book.forms || {}).map(([k, v]) => {
            const names = [], short = k.replace(/\{\d+\}|[^\p{L}]/gu, '').length < 10;   // "{0} of {1}": only single words, or it would take whole sentences
            let n = 0, m = 0;
            const re = k.split(/(\{\d+\}|#)/).map((x) => { if (x === '#') { names.push('#' + n++); return '([-])'; } if (/^\{\d+\}$/.test(x)) { names.push(x); return short ? '(\\S+?)' : '(.+?)'; } return esc(x); }).join('');
            return { re: '^' + re + '$', names, out: v.replace(/#/g, () => '{#' + m++ + '}'), hint: k.split(/\{\d+\}|#/).sort((a, b) => b.length - a.length)[0] };
        });
        const get = (core) => {   // the numbers of the text go, in order, where the translation wants them
            const t = exact.get(plain(core));
            if (t === undefined) return null;
            const nums = core.match(/[-]/g) || []; let i = 0;
            return t.replace(/#/g, () => nums[i++] ?? '');
        };
        const form = (core) => {
            if (core.length > 400) return null;
            for (const f of forms) {
                if (!core.includes(f.hint)) continue;
                const m = (f.rx = f.rx || new RegExp(f.re)).exec(core);
                if (m) return f.out.replace(/\{(#?\d+)\}/g, (x, id) => { const part = m[1 + f.names.indexOf(id[0] === '#' ? id : x)] ?? ''; return deep(part) ?? part; });
            }
            return null;
        };
        const deep = (key) => {
            const p = peel(key);
            if (!/\p{L}/u.test(p.core)) return null;
            let t = get(p.core);
            if (t === null && (t = form(key)) !== null) return t;   // whole first: "Ann wins against Bob 9" ends with a name, not with a number
            if (t === null) t = form(p.core);
            return t === null ? null : p.pre + t.replace(/<(\/?)(\d+)(\/?)>/g, (m, a, i, b) => `<${a}${p.tags[i] ?? i}${b}>`) + (book.lang === 'fr' ? p.post.replace(/^[:;]/, ' $&') : p.post);
        };
        return (key) => {
            if (!seen.has(key)) { if (seen.size > 3000) seen.clear(); seen.set(key, deep(key)); }
            return seen.get(key);
        };
    }
    const numbers = (text, nums) => text.replace(/[-]/g, (c) => nums[c.charCodeAt(0) - N0] ?? '');
    /** A plain text (an attribute, a dialog) translated, or as it was. */
    const say = (t, s) => String(s).split('\n').map((line) => { const nums = [], x = t(squash(word(line, nums)).trim()); return x === null ? line : numbers(x, nums); }).join('\n');

    /** Writes the translated paragraph with the same elements, moved where the sentence wants them. */
    function write(el, text, nodes) {
        const lead = /^\s/.test(el.textContent) ? ' ' : '', tail = /\s$/.test(el.textContent) ? ' ' : '';
        const stack = [[el, []]], done = [];
        for (const p of text.split(/(<\/?\d+\/?>)/)) {
            const m = /^<(\/?)(\d+)(\/?)>$/.exec(p);
            if (!m) { if (p) stack[stack.length - 1][1].push(p); continue; }
            if (m[1]) { done.push(stack.pop()); continue; }
            const n = nodes[m[2]];
            if (!n) return;
            stack[stack.length - 1][1].push(n);
            if (!m[3]) stack.push([n, []]);
        }
        if (stack.length !== 1) return;
        for (const [e, kids] of done) fill(e, kids);
        fill(el, [lead, ...stack[0][1], tail].filter((x) => x !== ''));
    }
    /** The children become exactly these. When only words change the text nodes stay: the scripts of the page may hold them. */
    function fill(e, kids) {
        const now = [...e.childNodes];
        if (now.length === kids.length && now.every((c, i) => (typeof kids[i] === 'string' ? c.nodeType === 3 : c === kids[i]))) {
            now.forEach((c, i) => { if (typeof kids[i] === 'string' && c.data !== kids[i]) c.data = kids[i]; });
        } else e.replaceChildren(...kids);
    }

    const api = { read, each, peel, plain, word, squash, make, say, numbers, ATTRS, OFF };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.VBLingue = api;

    const doc = root.document, html = doc.documentElement, FIELDS = ATTRS.map((a) => `[${a}]`).join();
    const show = () => { html.style.visibility = ''; };
    /** Called by js/lingue/<lang>.js. */
    api.add = (book) => {
        const t = make(book), here = () => html.lang !== 'it';   // an Italian page (visitor in Italy, a game set to Italian) stays Italian
        const paragraph = (e) => { const r = read(e), x = t(r.key); if (x !== null) write(e, numbers(x, r.nums).normalize(), r.nodes); };
        const attrs = (e) => { for (const a of ATTRS) { const v = e.getAttribute(a); if (v) { const x = say(t, v); if (x !== v) e.setAttribute(a, x); } } };
        const tree = (e) => {
            if (e.closest(OFF)) return;
            each(e, paragraph);
            if (e.matches(FIELDS)) attrs(e);
            for (const c of e.querySelectorAll(FIELDS)) if (!c.closest(OFF)) attrs(c);
        };
        const top = (e) => { while (e.parentElement && isInline(e) && ownText(e.parentElement)) e = e.parentElement; return e; };   // the paragraph an element belongs to
        const watch = new MutationObserver((list) => {
            if (!here()) return;
            const todo = new Set();
            for (const m of list) {
                if (m.type === 'attributes') { if (!m.target.closest(OFF)) attrs(m.target); continue; }
                const e = m.type === 'characterData' ? m.target.parentElement : m.target;
                if (!e || !e.isConnected) continue;
                if (m.type === 'characterData' || ownText(e)) { todo.add(top(e)); }
                for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected) todo.add(top(n));
            }
            todo.forEach(tree);
            watch.takeRecords();   // what was just written here
        });
        const start = () => {
            if (here()) { if (html.lang === 'en' || !html.lang) html.lang = book.lang; tree(html); doc.querySelectorAll('body [lang="en"]:not([translate="no"] *)').forEach((e) => { e.lang = book.lang; }); }
            watch.observe(html, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
            show();
        };
        for (const f of ['alert', 'confirm', 'prompt']) { const old = root[f].bind(root); root[f] = (m, ...rest) => old(here() && m !== undefined ? say(t, m) : m, ...rest); }
        if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
    };
})(typeof window !== 'undefined' ? window : globalThis);
