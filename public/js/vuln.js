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

    const api = { ROUNDS, LEVELS, newGame, answer };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Vuln = api;
    VBI18N.add('it', {
        title: 'Trova la vulnerabilità — vector-box', desc: 'Trova la riga vulnerabile in un pezzo di codice PHP, JavaScript, Python, SQL, nginx o bash: SQL injection, XSS, path traversal e altro. 10 round, spiegazione e correzione.',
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
        const saveBest = () => { try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) { /* private mode */ } };
        if (window.VBRecords) VBRecords.sync('vuln', best).then((m) => { if (m) { for (const k of LEVELS) if ((m[k] || 0) > (best[k] || 0)) best[k] = m[k]; saveBest(); paint(); } });

        function paint() {
            $('vu-round').textContent = Math.min(g.round + (snippet && !result && !g.done ? 1 : 0), ROUNDS) + '/' + ROUNDS;
            $('vu-score').textContent = String(g.score);
            $('vu-streak').textContent = String(g.streak);
            $('vu-best').textContent = String(best[level] || 0);
            document.querySelectorAll('[data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
        }

        function drawCode() {
            codeBox.replaceChildren();
            if (!snippet) return;
            codeBox.dataset.lang = snippet.lang;
            snippet.lines.forEach((text, i) => {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'vu-line'; b.dataset.i = String(i); b.tabIndex = i === 0 ? 0 : -1;   // one Tab stop for the whole code, arrows move inside
                b.setAttribute('aria-label', VBLang.t('line', { n: i + 1 }) + ': ' + text.trim());
                const n = document.createElement('span'); n.className = 'vu-n'; n.textContent = String(i + 1);
                const c = document.createElement('code'); c.textContent = text || ' ';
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
            $('vu-fix').textContent = result.fix;
        }

        async function load() {
            busy = true; result = null; snippet = null; drawCode(); drawInfo(); say('m_load');
            $('vu-next').hidden = true;
            try {
                const r = await fetch('/api/vuln.php?action=question&level=' + level + '&exclude=' + g.seen.join(','));
                const j = await r.json();
                if (!j || !j.success) throw new Error('bad answer');
                snippet = j; drawCode(); say('m_pick');
            } catch (e) { say('m_error'); $('vu-next').textContent = VBLang.t('next'); $('vu-next').hidden = false; }
            busy = false; paint();
        }

        async function pick(i) {
            if (busy || result || !snippet) return;
            busy = true;
            try {
                const r = await fetch('/api/vuln.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: snippet.id, line: i }) });
                const j = await r.json();
                if (!j || !j.success) throw new Error('bad answer');
                result = Object.assign(j, { picked: i });
            } catch (e) { busy = false; say('m_error'); return; }
            answer(g, snippet.id, result.right);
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
            next.hidden = false; next.focus();
            busy = false;
        }

        function start(lv) { if (lv) level = lv; g = newGame(level); load(); }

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
        start();
    });
})(typeof window !== 'undefined' ? window : globalThis);
