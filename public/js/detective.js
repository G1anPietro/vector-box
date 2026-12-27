// js/detective.js — Detective: one case a week, played alone. You read, mark clues, put two of them together, accuse.
// The cases are in js/detective-casi.js (written by tools/build-detective.js). The rules (no DOM) are at the top and can be tested from Node. The week uses js/giorno.js.
(function (root) {
    'use strict';
    const FIRST = 347;   // the day the first case came out, as Giorno.today() counts: Monday 14 December 2026
    const week = (day) => Math.max(0, Math.floor((day - FIRST) / 7));
    /** How many cases are out, and which one is the case of the week: when they are all out they go round again. */
    const released = (day, n) => Math.min(n, week(day) + 1);
    const weekly = (day, n) => week(day) % n;

    /** A case with its solution, which is in base64 in the file. */
    function solve(c) {
        const { x, ...rest } = c;
        return { ...rest, ...JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(x), (ch) => ch.charCodeAt(0)))) };
    }
    /** The documents on the table: [id, document]; those opened by a pair come last. */
    const table = (c, opened) => [...c.docs.map((d, i) => [String(i), d]), ...opened.map((i) => ['p' + i, c.pairs[i].doc])];
    const isClue = (line) => !/^[*?]/.test(line);
    /** Everything that can be marked: id -> { from, text }. A receipt is one clue, elsewhere every line is one. */
    function clues(c, opened) {
        const all = new Map();
        for (const [id, d] of table(c, opened)) {
            if (d.k === 'slip') { all.set(id, { from: d.t, text: d.l.join(', ') }); continue; }
            d.l.forEach((line, i) => {
                if (!isClue(line)) return;
                const p = line.split('|');
                all.set(id + '.' + i, { from: d.t, text: d.k === 'chat' ? `${p[0]}, ${p[1]}: ${p[2]}` : p.filter(Boolean).join(' · ') });
            });
        }
        return all;
    }
    /** The pair two clues make, or -1. */
    const match = (c, x, y) => c.pairs.findIndex((p) => (p.a.includes(x) && p.b.includes(y)) || (p.a.includes(y) && p.b.includes(x)));
    /** An accusation: 'right', 'weak' (right person, clue that proves nothing) or 'wrong'. */
    const judge = (c, who, clue) => (who !== c.culprit ? 'wrong' : c.proof.includes(clue) ? 'right' : 'weak');
    const grade = (s) => Math.max(1, 10 - s.h - 2 * s.w - s.p);

    /** The saved games, whatever is in the storage: { week, cur, cases: { id: { m: marked, o: opened pairs, h: hints, w: wrong people, p: weak clues, d: null or the grade (0 = told) } } }. */
    function record(raw) {
        let r = null;
        try { r = JSON.parse(raw); } catch (e) { /* damaged: from zero */ }
        r = r && typeof r === 'object' ? r : {};
        const int = (v, max) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0), list = (v, ok) => (Array.isArray(v) ? [...new Set(v.filter(ok))] : []), cases = {};
        for (const [id, s] of Object.entries(r.cases && typeof r.cases === 'object' ? r.cases : {})) {
            if (s && typeof s === 'object') cases[id] = { m: list(s.m, (v) => typeof v === 'string'), o: list(s.o, (v) => Number.isInteger(v) && v >= 0), h: int(s.h, 3), w: int(s.w, 99), p: int(s.p, 99), d: Number.isInteger(s.d) ? int(s.d, 10) : null };
        }
        return { week: Number.isInteger(r.week) ? r.week : -1, cur: typeof r.cur === 'string' ? r.cur : '', cases };
    }

    const api = { FIRST, released, weekly, solve, table, clues, match, judge, grade, record };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Detective = api;
    VBI18N.add('it', {
        title: 'Detective — Talvera · vector-box', desc: 'Un caso nuovo ogni lunedì: chi ha mangiato la torta della nonna? Chat, scontrini, foto e bugie, un colpevole solo. Gioco gratis, senza account.',
        back: '← Giochi', h1: 'Detective', pick: 'Caso', this_week: 'Il caso della settimana.', archive: 'Un caso già uscito.', lv1: 'Facile.', lv2: 'Medio.', lv3: 'Difficile.', monday: 'Un caso nuovo ogni lunedì.', all_out: 'I casi sono tutti usciti: ogni lunedì ne torna uno.',
        note: 'I casi sono scritti in italiano e in inglese.',
        v_docs: 'Prove', v_book: 'Taccuino', v_end: 'Accusa', suspects: 'Chi può essere stato', how: 'Tocca una riga per segnarla nel taccuino. Documenti, registri e foto dicono il vero. Le persone non sempre.', extra: 'Indizi nuovi',
        book: 'Taccuino', book_empty: 'Qui finiscono le righe che segni nelle prove.', book_how: 'Scegline due che si contraddicono, o che si somigliano troppo.', join: 'Metti insieme', drop: 'Togli dal taccuino',
        no0: 'Niente. Questi due vanno d\'accordo.', no1: 'Non esce niente. Prova con altri due.', no2: 'Possono essere veri tutti e due.', had: 'Questa l\'hai già trovata.', yes: 'Qui qualcosa non torna. C\'è un indizio nuovo.',
        hint: 'Un aiuto', hint_cost: 'costa un punto',
        accuse: 'Chi è stato?', which: 'La prova', which_none: 'Prima segna qualche riga nelle prove', go: 'Accusa', need: 'Scegli una persona e una prova.',
        wrong: 'No, non è stata questa persona. Almeno un indizio la tiene fuori.', weak: 'Può essere, ma con questa prova se ne va a casa. Cercane una che pesi di più.',
        tell: 'Dimmelo tu', tell_sure: 'Sicuro? Il caso si chiude senza voto',
        closed: 'Caso chiuso', told: 'Caso archiviato', was: 'È stato un lavoro di', steps: 'Com\'è andata', others: 'E gli altri?', next: 'Un altro caso', again: 'Rigioca questo caso',
        g3: 'Al primo colpo. Con te in casa non si può rubare niente.', g2: 'Bel lavoro.', g1: 'Ci sei arrivato. Il colpevole aveva fatto in tempo a cenare.', g0: 'Succede anche nei film, a metà.',
    });
    VBI18N.add('en', {
        this_week: 'The case of the week.', archive: 'An earlier case.', lv1: 'Easy.', lv2: 'Medium.', lv3: 'Hard.', monday: 'A new case every Monday.', all_out: 'All the cases are out: every Monday one comes back.',
        extra: 'New clues', drop: 'Remove from the notebook',
        no0: 'Nothing. These two get along.', no1: 'Nothing comes of it. Try another two.', no2: 'They can both be true.', had: 'You already found this one.', yes: 'Something is off here. There is a new clue.',
        which_none: 'Mark some lines in the evidence first', need: 'Choose a person and a piece of evidence.',
        wrong: 'No, it wasn\'t this person. At least one clue clears them.', weak: 'Could be, but with this evidence they walk free. Find something heavier.',
        tell: 'Just tell me', tell_sure: 'Sure? The case closes without a grade',
        closed: 'Case closed', told: 'Case shelved', next: 'Another case', again: 'Play this case again',
        g3: 'First try. Nobody could steal a thing in your house.', g2: 'Nice work.', g1: 'You got there. The culprit had time for dinner.', g0: 'It happens in films too, halfway through.',
    });

    // The maps: what never changes is drawn here, the names come from the document (n), one for each place of `at`
    const MAPS = {
        piazza: { box: '0 0 320 230', at: [[160, 34], [160, 138], [160, 206], [262, 88], [34, 28], [36, 106], [284, 116]],
            draw: '<path class="r" d="M0 118h70M250 128h70"/><path class="g" d="M70 52h180v136H70z"/><path class="b" d="M112 14h96v38h-96z"/><path class="b" d="M236 72h52v26h-52z"/><circle class="p" cx="160" cy="118" r="7"/><path class="v" d="M160 184l-15-44M160 184l15-44"/><circle class="q" cx="160" cy="188" r="6"/><path class="n" d="M34 62V36M27 44l7-9 7 9"/>' },
        fiume: { box: '0 0 320 230', at: [[52, 40], [268, 40], [160, 216], [160, 52], [108, 146], [214, 146], [192, 112]],
            draw: '<path class="w" d="M160-8c-14 60 14 100 0 238"/><path class="r" d="M60 66h200"/><path class="r" d="M56 70c-30 40 30 60 24 90s50 34 76 34 86-4 80-34 54-50 26-90"/><circle class="p" cx="56" cy="66" r="9"/><circle class="p" cx="262" cy="66" r="9"/><circle class="p" cx="160" cy="194" r="8"/>' },
        campeggio: { box: '0 0 320 230', at: [[76, 66], [236, 76], [264, 210], [168, 178], [182, 124], [218, 124], [254, 124], [290, 124]],
            draw: '<path class="f" d="M12 14h296v176H278M250 190H98M66 190H12V14"/><rect class="w2" x="34" y="34" width="84" height="54" rx="20"/><path class="g" d="M164 88h144v64H164z"/><path class="l" d="M200 88v64M236 88v64M272 88v64"/><path class="t" d="M76 94c4 30 2 60 6 92M88 94c4 30 2 60 6 92"/><path class="n" d="M250 190h28"/><path class="m" d="M66 190h32"/>' },
    };

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), KEY = 'vb_detective', G = root.Giorno;
        const rec = record((() => { try { return localStorage.getItem(KEY); } catch (e) { return null; } })());
        let day = G.today(), c, st, view = 'docs', picks = [], misses = 0, pos = {};
        const save = () => G.store(KEY, rec), list = () => root.DetectiveCasi[VBLang.lang];
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
        const button = (cls, text, f) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', f); return b; };
        const tint = (name) => 'p' + (c.people.findIndex((p) => p[0] === name) + 1);   // p0 = somebody else
        const face = (name) => { const e = el('span', 'dt-face ' + tint(name), name[0]); e.setAttribute('aria-hidden', 'true'); return e; };

        /** One line of a document: a button that marks it, or plain text if it is not a clue. */
        function clue(id, cls, ...inside) {
            const b = button('dt-clue ' + cls, undefined, () => mark(id)); b.dataset.clue = id; b.append(...inside);
            b.setAttribute('aria-pressed', String(st.m.includes(id)));
            return b;
        }
        const DRAW = {
            chat(id, d, box) {
                let last = '';
                d.l.forEach((line, i) => {
                    if (!isClue(line)) { last = ''; box.append(el('p', 'dt-sys', line.slice(1))); return; }
                    const [who, time, text, quote] = line.split('|'), mine = who === d.me, parts = [];
                    if (who !== last) parts.push(el('b', tint(who), who)); else parts.push(el('b', 'sr-only', who));
                    if (quote) parts.push(el('q', '', quote));
                    parts.push(el('span', '', text), ' ', el('small', '', time)); last = who;
                    box.append(clue(id + '.' + i, 'dt-msg' + (mine ? ' mine' : ''), ...parts));
                });
            },
            table(id, d, box) {
                box.style.setProperty('--cols', d.h.length);
                const h = el('p', 'dt-th'); d.h.forEach((x) => h.append(el('span', '', x), ' ')); box.append(h);
                d.l.forEach((line, i) => box.append(clue(id + '.' + i, 'dt-row', ...line.split('|').flatMap((x) => [el('span', '', x), ' ']))));
            },
            slip(id, d, box) { box.append(clue(id, 'dt-slip', ...d.l.flatMap((x) => [el('span', '', x), ' ']))); },
            map(id, d, box) {
                const m = MAPS[d.m], NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
                svg.setAttribute('viewBox', m.box); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', d.t); svg.innerHTML = m.draw;   // our own drawing, a constant above
                d.n.forEach((name, i) => { const t = document.createElementNS(NS, 'text'); t.setAttribute('x', m.at[i][0]); t.setAttribute('y', m.at[i][1]); t.textContent = name; svg.append(t); });
                box.append(svg); DRAW.text(id, d, box);
            },
            text(id, d, box) { d.l.forEach((line, i) => box.append(isClue(line) ? clue(id + '.' + i, 'dt-line', line) : el('p', 'dt-ask', line.slice(1)))); },
        };
        function paper(id, d) {
            const a = el('article', 'dt-doc dt-' + d.k), h = el('h4', '', d.t), box = el('div', 'dt-in'), who = d.k === 'talk' && c.people.find((p) => d.t.startsWith(p[0]));
            a.id = 'dt-d' + id; h.tabIndex = -1;
            if (who) h.prepend(face(who[0]));
            (DRAW[d.k] || DRAW.text)(id, d, box);
            a.append(h, box);
            return a;
        }

        const own = (e) => { e.translate = false; e.lang = VBLang.lang; return e; };   // the text of a case: never translated by js/lingue.js
        function paintDocs() {
            own($('dt-title')).textContent = c.title; own($('dt-lead')).textContent = c.lead;
            own($('dt-people')).replaceChildren(...c.people.map(([name, who]) => { const li = el('li'), s = el('span'); s.append(el('b', '', name), ' ', el('span', '', who)); li.append(face(name), s); return li; }));
            own($('dt-docs')).replaceChildren(...table(c, []).map(([id, d]) => paper(id, d)));
            own($('dt-new')).replaceChildren(...table(c, st.o).slice(c.docs.length).map(([id, d]) => paper(id, d)));
            $('dt-extra').hidden = !st.o.length;
        }
        function paintBook() {
            const all = clues(c, st.o), ul = own($('dt-list'));
            ul.replaceChildren(...st.m.map((id) => {
                const li = el('li'), { from, text } = all.get(id), b = button('dt-note', undefined, () => { picks = picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id].slice(-2); $('dt-said').textContent = ''; paintPicks(); });
                b.dataset.pick = id; b.append(el('small', '', from), ' ', el('span', '', text));
                const x = button('dt-x', '×', () => { mark(id); const n = $('dt-list').querySelector('button'); (n || $('dt-h-book')).focus(); });
                x.setAttribute('aria-label', T('drop') + ': ' + text);
                li.append(b, x); return li;
            }));
            $('dt-count').textContent = st.m.length ? String(st.m.length) : '';
            $('dt-empty').hidden = st.m.length > 0; $('dt-join').hidden = $('dt-pair-how').hidden = st.m.length < 2;
            const s = $('dt-which'), was = s.value;
            s.replaceChildren(...(st.m.length ? st.m.map((id) => { const t = all.get(id), o = new Option(t.from + ' — ' + (t.text.length > 90 ? t.text.slice(0, 88) + '…' : t.text), id); return own(o); }) : [new Option(T('which_none'), '')]));
            s.value = st.m.includes(was) ? was : st.m[0] || '';
            paintPicks();
        }
        function paintPicks() {
            for (const b of $('dt-list').querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(picks.includes(b.dataset.pick)));
            $('dt-join').setAttribute('aria-disabled', String(picks.length < 2));
        }
        function paintHints() {
            own($('dt-hints')).replaceChildren(...c.hints.slice(0, st.h).map((h) => el('li', '', h)));
            $('dt-hint').hidden = st.h >= 3 || st.d !== null; $('dt-left').textContent = String(3 - st.h);
        }
        function paintEnd() {
            const done = st.d !== null, box = $('dt-end');
            $('dt-form').hidden = done; box.hidden = !done;
            VBFx.endClear();
            if (!done) {
                own($('dt-who')).replaceChildren(...c.people.map(([name], i) => { const l = el('label'), r = el('input'); r.type = 'radio'; r.name = 'who'; r.value = i; l.append(r, face(name), el('span', '', name)); return l; }));
                $('dt-tell').textContent = T('tell'); delete $('dt-tell').dataset.sure; $('dt-verdict').textContent = '';
                return;
            }
            const guilty = c.people[c.culprit][0];
            $('dt-stamp').textContent = T(st.d ? 'closed' : 'told'); $('dt-grade').textContent = st.d ? st.d + '/10' : '';
            $('dt-word').textContent = T(st.d === 10 ? 'g3' : st.d > 6 ? 'g2' : st.d ? 'g1' : 'g0');
            own($('dt-guilty')).replaceChildren(face(guilty), el('b', '', guilty));
            own($('dt-why')).replaceChildren(...c.why.map((x) => el('li', '', x)));
            own($('dt-alibi')).replaceChildren(...c.people.map(([name], i) => { const li = el('li'), s = el('span'); s.append(el('b', '', name), ' ', c.alibi[i] || ''); li.append(face(name), s); return li; }).filter((_, i) => i !== c.culprit));
            VBFx.end(null, false, box);
            const row = $('ar-end'), free = list().slice(0, released(day, list().length)).find((x) => !rec.cases[x.id] || rec.cases[x.id].d === null);
            const again = button('', T('again'), () => { delete rec.cases[c.id]; start(c.id); toTop(); }); again.dataset.i18n = 'again'; row.append(again);
            if (st.d) { const n = list().findIndex((x) => x.id === c.id), g = st.d; G.share(() => G.shareText('Detective', n, g + '/10 \u{1F50D}', 'detective')); }
            if (free) { const b = button('ar-end-main', T('next'), () => { start(free.id); toTop(); }); b.dataset.i18n = 'next'; row.prepend(b); }
        }
        function paintPick() {
            const all = list(), n = released(day, all.length), now = all[weekly(day, all.length)].id, s = $('dt-case');
            own(s).replaceChildren(...all.slice(0, n).map((x, i) => { const d = (rec.cases[x.id] || {}).d; return new Option(`${i + 1}. ${x.title}${d ? ' ✓ ' + d + '/10' : d === 0 ? ' ✓' : ''}`, x.id); }).reverse());
            s.value = c.id;
            $('dt-when').textContent = T(c.id === now ? 'this_week' : 'archive'); $('dt-level').textContent = T('lv' + c.level); $('dt-monday').textContent = T(n < all.length ? 'monday' : 'all_out');
            $('dt-lang').hidden = VBLang.ui === VBLang.lang;
        }
        const paint = () => { paintPick(); paintDocs(); paintBook(); paintHints(); paintEnd(); };

        function show(v) {
            if (v === view) return;
            pos[view] = scrollY; view = v; $('dt').dataset.view = v;
            for (const b of $('dt-tabs').children) b.setAttribute('aria-pressed', String(b.dataset.view === v));
            if (getComputedStyle($('dt-tabs')).display !== 'none') scrollTo(0, pos[v] ?? $('dt').offsetTop);
        }
        function toTop() { show('docs'); $('dt-title').focus({ preventScroll: true }); $('dt-case').scrollIntoView({ block: 'center' }); }
        function start(id) {
            const all = list(), x = all.slice(0, released(day, all.length)).find((k) => k.id === id) || all[weekly(day, all.length)];
            c = solve(x);
            st = rec.cases[c.id] = rec.cases[c.id] || { m: [], o: [], h: 0, w: 0, p: 0, d: null };
            st.o = st.o.filter((i) => c.pairs[i]);
            const known = clues(c, st.o); st.m = st.m.filter((k) => known.has(k));
            rec.cur = c.id; picks = []; pos = {}; $('dt-said').textContent = ''; save(); paint();
        }
        function mark(id) {
            const on = !st.m.includes(id);
            st.m = on ? [...st.m, id] : st.m.filter((x) => x !== id); picks = picks.filter((x) => x !== id);
            document.querySelector(`[data-clue="${id}"]`).setAttribute('aria-pressed', String(on));
            save(); paintBook(); VBFx.play('click');
        }

        $('dt-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.view); });
        $('dt-case').addEventListener('change', (e) => start(e.target.value));
        $('dt-join').addEventListener('click', () => {
            if (picks.length < 2) return;
            const i = match(c, ...picks), said = $('dt-said');
            if (i < 0) { said.textContent = T('no' + misses++ % 3); VBFx.play('bad'); return; }
            if (st.o.includes(i)) { said.textContent = T('had'); return; }
            st.o.push(i); picks = []; save(); paintDocs(); paintBook(); said.textContent = T('yes'); VBFx.play('good');
            show('docs');
            const d = $('dt-dp' + i); d.classList.add('fresh'); d.scrollIntoView({ block: 'start' }); d.querySelector('h4').focus({ preventScroll: true });
        });
        $('dt-hint').addEventListener('click', () => { if (st.h < 3) { st.h++; save(); paintHints(); $('dt-hints').lastElementChild.scrollIntoView({ block: 'nearest' }); } });
        function close(g) { st.d = g; save(); paintPick(); paintHints(); paintEnd(); VBFx.play(g ? 'win' : 'lose'); $('dt-stamp').focus({ preventScroll: true }); $('dt-end').scrollIntoView({ block: 'start' }); }
        $('dt-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const who = $('dt-form').querySelector('[name=who]:checked'), clue = $('dt-which').value, said = $('dt-verdict');
            if (!who || !clue) { said.textContent = T('need'); return; }
            const v = judge(c, +who.value, clue);
            if (v === 'right') { close(grade(st)); return; }
            st[v === 'wrong' ? 'w' : 'p']++; save(); said.textContent = T(v); VBFx.play('bad');
        });
        $('dt-tell').addEventListener('click', (e) => { if (e.target.dataset.sure) close(0); else { e.target.dataset.sure = '1'; e.target.textContent = T('tell_sure'); } });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && week(G.today()) !== week(day)) { day = G.today(); paintPick(); } });   // left open over Sunday night: the new case is in the list
        addEventListener('vb-lang', () => start(c.id));

        const fresh = rec.week !== week(day); rec.week = week(day);   // the first visit of a week opens the case of the week, then the last one played
        start(fresh ? '' : rec.cur);
    });
})(typeof window !== 'undefined' ? window : globalThis);
