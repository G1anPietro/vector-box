// js/vuln.js — Spot the bug: find the one vulnerable line in a short piece of code. The server (api/vuln.php) picks the
// snippet and judges the click; this file only keeps the score. The rules (no DOM) are at the top and testable from Node.
// The code is shown as text (textContent), never as HTML: it holds <script> and the like on purpose.
(function (root) {
    'use strict';
    const ROUNDS = 10;
    const LEVELS = ['easy', 'hard', 'mix'];

    function newGame(level) {
        return { level: LEVELS.includes(level) ? level : 'mix', round: 0, score: 0, streak: 0, bestStreak: 0, seen: [], done: false };
    }

    /** One answered round: the snippet id and whether the click was right. Returns the game. */
    function answer(g, id, right) {
        if (g.done) return g;
        g.round++; g.seen.push(id);
        if (right) { g.score++; g.streak++; g.bestStreak = Math.max(g.bestStreak, g.streak); } else g.streak = 0;
        g.done = g.round >= ROUNDS;
        return g;
    }

    // ---- Syntax highlighting: a small tokenizer per language, good enough for the snippets in lib/vuln-snippets.json.
    // highlight(code, lang) -> [{type, text}], type: kw str com num var fn op or '' (plain); the texts re-join into code.
    const words = (s) => new Set(s.split(' '));
    const KW = {
        php: words('abstract and array as break case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile exit extends false final finally fn for foreach function global goto if implements include include_once instanceof int float bool string insteadof interface isset list match namespace new null or print private protected public readonly require require_once return static switch throw trait true try unset use var while xor yield __DIR__ __FILE__ __LINE__ __CLASS__ __FUNCTION__ __METHOD__ __NAMESPACE__'),
        js: words('async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield'),
        python: words('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'),
        sql: words('ADD ALL ALTER AND AS ASC AUTO_INCREMENT BEGIN BY CASE CHARACTER CHECK CONSTRAINT CREATE DATABASE DATETIME DEALLOCATE DEFAULT DELETE DELIMITER DESC DISTINCT DROP ELSE ENABLE END EXECUTE EXISTS FLUSH FOR FORCE FOREIGN FROM GRANT GROUP HAVING IDENTIFIED IF IN INDEX INNER INSERT INT INTEGER INTO IS JOIN KEY LEFT LEVEL LIKE LIMIT NOT NULL ON OPTION OR ORDER POLICY PREPARE PRIMARY PRIVILEGES PROCEDURE REAL REFERENCES REVOKE ROW SECURITY SELECT SERIAL SET SIGNAL SQLSTATE TABLE TEXT THEN TIMESTAMPTZ TO TRUE FALSE UNIQUE UPDATE USER USING VALUES VARCHAR WHERE WITH IN OUT CURRENT_TIMESTAMP'),
        bash: words('if then else elif fi for while until do done case esac in function select time return exit export local readonly set trap source'),
        nginx: words('on off'),
    };
    // [type, sticky regex]; type 'id' = a word, sorted into kw / fn / var / plain below. Earlier rules win.
    const NUM = [/0x[\da-f]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?[a-z]*/iy, 'num'];
    const RULES = {
        php: [[/\/\/.*|#.*|\/\*[\s\S]*?(?:\*\/|$)/y, 'com'], [/<\?php|\?>/y, 'kw'], [/"(?:[^"\\]|\\[\s\S])*"?|'(?:[^'\\]|\\[\s\S])*'?/y, 'str'],
            [/\$\w+/y, 'var'], NUM, [/[A-Za-z_]\w*/y, 'id'], [/[-+*\/%=<>!&|^~?:.]+/y, 'op']],
        js: [[/\/\/.*|\/\*[\s\S]*?(?:\*\/|$)/y, 'com'], [/"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\[\s\S])*`?/y, 'str'],
            [/\/(?![*\/])(?:[^\/\\\n\[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y, 're'], NUM, [/[A-Za-z_$][\w$]*/y, 'id'], [/[-+*\/%=<>!&|^~?:]+/y, 'op']],
        python: [[/#.*/y, 'com'], [/[rbfu]{0,2}("""|''')[\s\S]*?(?:\1|$)|[rbfu]{0,2}(?:"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)/iy, 'str'],
            [/@[A-Za-z_][\w.]*/y, 'fn'], NUM, [/[A-Za-z_]\w*/y, 'id'], [/[-+*\/%=<>!&|^~:@]+/y, 'op']],
        sql: [[/--.*|#.*|\/\*[\s\S]*?(?:\*\/|$)/y, 'com'], [/'(?:[^']|'')*'?|"[^"]*"?/y, 'str'], [/@@?\w+/y, 'var'], NUM,
            [/[A-Za-z_]\w*/y, 'id'], [/[-+*\/%=<>!|:]+/y, 'op']],
        bash: [[/(?<![^\s;|&(])#.*/y, 'com'], [/"(?:[^"\\]|\\[\s\S])*"?|'[^']*'?/y, 'str'], [/\$(?:\{[^}\n]*\}|\w+|[@#?$!*-])/y, 'var'],
            [/[A-Za-z_]\w*(?==)/y, 'var'], [/[A-Za-z_][\w.-]*/y, 'id'], [/\d[\w.]*/y, 'num'], [/[|&<>!=$]+/y, 'op']],
        nginx: [[/#.*/y, 'com'], [/"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?/y, 'str'], [/\$\w+/y, 'var'], NUM, [/[A-Za-z_][\w.-]*/y, 'id'], [/[=~^*]+/y, 'op']],
    };
    const DQ_VARS = { php: /(\$\w+)/, bash: /(\$(?:\{[^}]*\}|\w+|[@#?$!*-]))/ };   // variables inside "double quoted" strings
    function highlight(code, lang) {
        const rules = RULES[lang], kw = KW[lang] || new Set(), out = [];
        const push = (type, text) => { const last = out[out.length - 1]; if (last && last.type === type) last.text += text; else out.push({ type, text }); };
        if (!rules) return code ? [{ type: '', text: code }] : [];
        let i = 0, prev = null, cmd = true;   // prev: last significant token (JS regex vs divide); cmd: at a bash command / nginx directive
        while (i < code.length) {
            let text = null, type = '';
            for (const [re, t] of rules) { re.lastIndex = i; const m = re.exec(code); if (m && m[0]) { text = m[0]; type = t; break; } }
            if (text === null) text = code[i];   // whitespace or punctuation: one plain character
            else if (type === 're') {   // a slash after a value is a division, not a regex
                if (prev && (/^(num|str|var)$/.test(prev.type) || (prev.type === '' && /[\w$)\]]$/.test(prev.text)))) { text = '/'; type = 'op'; } else type = 'str';
            } else if (type === 'id') {
                const up = lang === 'sql' ? text.toUpperCase() : text;
                if (kw.has(up) && code[i - 1] !== '.') type = 'kw';   // obj.from / obj.delete are names, not keywords
                else if (lang === 'nginx') type = cmd ? 'kw' : '';
                else if (lang === 'bash') type = cmd ? 'fn' : '';
                else type = /^\s*\(/.test(code.slice(i + text.length, i + text.length + 20)) ? 'fn' : '';
            }
            if (/^[\n;{}(]$/.test(text) || (type === 'op' && /[|&]$/.test(text))) cmd = true;
            else if (lang === 'bash' && type === 'kw') cmd = !/^(in|for|export|local|readonly|set|trap)$/.test(text);
            else if (text.trim() && type !== 'com' && !(lang === 'bash' && type === 'var' && code[i + text.length] === '=')) cmd = false;
            if (type === 'str' && DQ_VARS[lang] && text[0] === '"') text.split(DQ_VARS[lang]).forEach((p, k) => p && push(k % 2 ? 'var' : 'str', p));
            else push(type, text);
            if (text.trim() && type !== 'com') prev = { type, text };
            i += text.length;
        }
        return out;
    }

    const api = { ROUNDS, LEVELS, newGame, answer, highlight };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Vuln = api;
    VBI18N.add('it', {
        title: 'Trova la vulnerabilità — Talvera · vector-box', desc: 'Trova la riga vulnerabile in un pezzo di codice PHP, JavaScript, Python, SQL, nginx o bash: SQL injection, XSS, path traversal e altro. 10 round, spiegazione e correzione.',
        back: '← Giochi', h1: 'Trova la vulnerabilità', new: 'Nuova partita', level: 'Livello', easy: 'Facile', hard: 'Difficile', mix: 'Mix',
        round: 'Round', score: 'Punti', streak: 'Serie', best: 'Record', code: 'Codice: scegli la riga vulnerabile', next: 'Avanti', fixed: 'Riga corretta',
        help: 'In ogni pezzo di codice c\'è UNA riga vulnerabile: cliccala. Da tastiera: Tab fino al codice, frecce su e giù per muoversi, Invio per scegliere. Dopo la risposta trovi il nome della vulnerabilità, la categoria OWASP e la riga corretta.',
        m_load: 'Carico il codice…', m_pick: 'Quale riga è vulnerabile?', m_right: 'Giusto!', m_wrong: 'No: la riga vulnerabile è la {n}.', m_error: 'Il server non risponde. Riprova tra poco.',
        m_end: 'Fine partita: {s} su {r}, serie migliore {b}.', m_record: 'Nuovo record!', line: 'Riga {n}',
    });
    VBI18N.add('en', {
        m_load: 'Loading the code…', m_pick: 'Which line is vulnerable?', m_right: 'Right!', m_wrong: 'No: the vulnerable line is line {n}.', m_error: 'The server does not answer. Try again in a moment.',
        m_end: 'Game over: {s} out of {r}, best streak {b}.', m_record: 'New record!', line: 'Line {n}', next: 'Next', new: 'New game',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const codeBox = $('vu-code');
        if (!codeBox) return;
        const KEY = 'vb_vuln_best';
        let best = {};
        try { best = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* private mode */ }
        let level = 'mix', g = newGame(level), snippet = null, result = null, busy = false, msg = ['m_load'];
        const say = (k, v) => { msg = [k, v]; $('vu-msg').textContent = (Array.isArray(k) ? k : [[k, v]]).map(([a, b]) => VBLang.t(a, b)).join(' '); };
        const T = (o) => (o && (o[VBLang.lang] || o.en)) || '';
        // the game in progress stays after a reload (the question on screen changes: it was not judged yet)
        const saveGame = () => { try { if (g.round && !g.done) localStorage.setItem('vb_vuln_game', JSON.stringify(g)); else localStorage.removeItem('vb_vuln_game'); } catch (e) { /* private mode */ } };
        const saveBest = () => { try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) { /* private mode */ } };
        if (window.VBRecords) VBRecords.sync('vuln', best).then((m) => { if (m) { for (const k of LEVELS) if ((m[k] || 0) > (best[k] || 0)) best[k] = m[k]; saveBest(); paint(); } });

        function paint() {
            $('vu-round').textContent = Math.min(g.round + (snippet && !result && !g.done ? 1 : 0), ROUNDS) + '/' + ROUNDS;
            $('vu-score').textContent = String(g.score);
            $('vu-streak').textContent = String(g.streak);
            $('vu-best').textContent = String(best[level] || 0);
            document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
        }

        // the code as coloured spans, one array of nodes per line (textContent only: the code holds HTML on purpose)
        function colourLines(code, lang) {
            const lines = [[]];
            for (const t of highlight(code, lang)) {
                t.text.split('\n').forEach((part, k) => {
                    if (k) lines.push([]);
                    if (!part) return;
                    if (!t.type) { lines[lines.length - 1].push(document.createTextNode(part)); return; }
                    const s = document.createElement('span'); s.className = 'tk-' + t.type; s.textContent = part;
                    lines[lines.length - 1].push(s);
                });
            }
            return lines;
        }

        function drawCode() {
            codeBox.replaceChildren();
            if (!snippet) return;
            if (result) codeBox.tabIndex = 0; else codeBox.removeAttribute('tabindex');   // the lines are off after the answer: the box itself scrolls with the arrows
            codeBox.dataset.lang = snippet.lang;
            const coloured = colourLines(snippet.lines.join('\n'), snippet.lang);
            snippet.lines.forEach((text, i) => {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'vu-line'; b.dataset.i = String(i); b.tabIndex = i === 0 ? 0 : -1;   // one Tab stop for the whole code, arrows move inside
                b.setAttribute('aria-label', VBLang.t('line', { n: i + 1 }) + ': ' + text.trim());
                const n = document.createElement('span'); n.className = 'vu-n'; n.textContent = String(i + 1);
                const c = document.createElement('code');
                if (text) c.append(...coloured[i]); else c.textContent = ' ';
                b.append(n, c);
                if (result) {
                    b.disabled = true;
                    if (i === result.bad) b.classList.add('bad');
                    if (i === result.picked && !result.right) b.classList.add('wrong');
                }
                codeBox.appendChild(b);
            });
        }

        function drawInfo() {
            const box = $('vu-info');
            box.hidden = !result;
            if (!result) return;
            $('vu-name').textContent = T(result.name);
            $('vu-owasp').textContent = result.owasp;
            $('vu-why').textContent = T(result.why);
            $('vu-fix').replaceChildren(...colourLines(result.fix, snippet.lang).flatMap((l, k) => (k ? [document.createTextNode('\n'), ...l] : l)));
        }

        let turn = 0;
        async function load() {
            const onNext = document.activeElement === $('vu-next');
            const mine = ++turn;   // New pressed while an answer is on its way: that answer is of the old game
            busy = true; result = null; snippet = null; drawCode(); drawInfo(); say('m_load');
            $('vu-next').hidden = true;
            try {
                const r = await fetch('/api/vuln.php?action=question&level=' + level + '&exclude=' + g.seen.join(','));
                const j = await r.json();
                if (mine !== turn) return;
                if (!j || !j.success) throw new Error('bad answer');
                snippet = j; drawCode(); say('m_pick');
                if (onNext) codeBox.querySelector('.vu-line').focus({ preventScroll: true });
                if (codeBox.getBoundingClientRect().top < 0) codeBox.scrollIntoView();
            } catch (e) { if (mine !== turn) return; say('m_error'); $('vu-next').textContent = VBLang.t('next'); $('vu-next').hidden = false; }
            busy = false; paint();
        }

        async function pick(i) {
            if (busy || result || !snippet) return;
            const mine = turn;
            busy = true;
            try {
                const r = await fetch('/api/vuln.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: snippet.id, line: i }) });
                const j = await r.json();
                if (mine !== turn) return;
                if (!j || !j.success) throw new Error('bad answer');
                result = Object.assign(j, { picked: i });
            } catch (e) { if (mine === turn) { busy = false; say('m_error'); } return; }
            answer(g, snippet.id, result.right); saveGame();
            if (window.VBFx) VBFx.play(result.right ? 'good' : 'bad');
            const parts = [result.right ? ['m_right'] : ['m_wrong', { n: result.bad + 1 }]];
            if (g.done) {
                parts.push(['m_end', { s: g.score, r: ROUNDS, b: g.bestStreak }]);
                if (g.score > (best[level] || 0)) {
                    best[level] = g.score; saveBest(); parts.push(['m_record']);
                    if (window.VBRecords) VBRecords.submit('vuln', level, g.score);
                }
            }
            drawCode(); drawInfo(); say(parts); paint();
            const next = $('vu-next');
            next.textContent = VBLang.t(g.done ? 'new' : 'next');
            next.hidden = false; next.focus({ preventScroll: true });
            // on the screen: right or wrong, the reason and Next, and as much of the code as fits above them
            scrollBy(0, Math.max(0, Math.min(next.getBoundingClientRect().bottom + 12 - innerHeight, $('vu-msg').getBoundingClientRect().top - 8)));
            busy = false;
            if (g.done) VBFx.end(null, false, $('vu-next'));
        }

        function start(lv) { VBFx.endClear(); if (lv) level = lv; g = newGame(level); saveGame(); load(); }

        codeBox.addEventListener('click', (e) => { const b = e.target.closest('.vu-line'); if (b && !b.disabled) pick(+b.dataset.i); });
        codeBox.addEventListener('keydown', (e) => {
            const lines = [...codeBox.querySelectorAll('.vu-line')];
            const at = lines.indexOf(document.activeElement);
            if (at < 0) return;
            const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: lines.length - 1 }[e.key];
            if (to === undefined) return;
            e.preventDefault();
            const t = lines[Math.max(0, Math.min(lines.length - 1, to))];
            lines.forEach((l) => { l.tabIndex = l === t ? 0 : -1; });
            t.focus();
        });
        $('vu-next').addEventListener('click', () => (g.done ? start() : load()));
        $('vu-new').addEventListener('click', () => start());
        document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => start(b.dataset.level)));
        window.addEventListener('vb-lang', () => { say(msg[0], msg[1]); drawCode(); drawInfo(); if (!$('vu-next').hidden) $('vu-next').textContent = VBLang.t(g.done ? 'new' : 'next'); });
        try {
            const old = JSON.parse(localStorage.getItem('vb_vuln_game'));
            if (old && LEVELS.includes(old.level) && Array.isArray(old.seen) && old.round > 0 && old.round < ROUNDS) { g = Object.assign(newGame(old.level), old); level = g.level; }
        } catch (e) { /* private mode or a broken value: a new game */ }
        load();
    });
})(typeof window !== 'undefined' ? window : globalThis);
