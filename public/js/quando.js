// js/quando.js — When do we meet?: some days, a link, everybody taps when they can, the page says the best day (api/quando.php).
// A slot is one day, or one part of a day; the answers of a person are a string with one character for each slot: 0 nothing, 1 yes, 2 maybe, 3 no.
(function (root) {
    'use strict';
    const MAX_DAYS = 31;

    /** The slots from the best to the worst: who can, then who maybe can, then who has said no, then the first in time. Days gone by only if there is nothing else. */
    function best(days, per, people, today) {
        const out = days.flatMap((day, d) => Array.from({ length: per }, (_, part) => {
            const s = { i: d * per + part, day, part, who: [[], [], [], []] };
            for (const p of people) s.who[Number(p.a[s.i])].push(p.name);
            return s;
        }));
        const ahead = out.filter((s) => s.day >= today);
        return (ahead.length ? ahead : out).sort((a, b) => b.who[1].length - a.who[1].length || b.who[2].length - a.who[2].length || a.who[3].length - b.who[3].length || a.i - b.i);
    }
    const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    const dateOf = (s) => new Date(...s.split('-').map((x, i) => Number(x) - (i === 1)));   // in the time of the phone, not in UTC
    /** The weeks of a month, from Monday: null before the first day. */
    function month(y, m) {
        const empty = (new Date(y, m, 1).getDay() + 6) % 7, last = new Date(y, m + 1, 0).getDate();
        return [...Array(empty).fill(null), ...Array.from({ length: last }, (_, i) => iso(new Date(y, m, i + 1)))];
    }

    const api = { MAX_DAYS, best, iso, dateOf, month };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Quando = api;
    VBI18N.add('it', {
        title: 'Quando ci vediamo? Trova il giorno che va bene a tutti — Talvera · vector-box', desc: 'Proponi qualche giorno, manda il link e ognuno tocca quando può: la pagina dice qual è il giorno migliore. Gratis, senza account.',
        back: '← Giochi', h1: 'Quando ci vediamo?',
        lead: 'Tocca i giorni possibili e manda il link. Ognuno dice quando può, la pagina trova il giorno migliore.',
        yours: 'I tuoi appuntamenti', fresh: 'Un appuntamento nuovo', what: 'Per che cosa', what_eg: 'Cena di classe', days: 'Quali giorni', prev: 'Mese prima', next: 'Mese dopo', count1: 'Un giorno scelto', count: '{n} giorni scelti', parts: 'Chiedi anche mattina, pomeriggio o sera', create: 'Crea il link',
        p0: 'mattina', p1: 'pomeriggio', p2: 'sera', best: 'Il giorno migliore', tie: 'Va bene uguale:', nobody: 'Ancora nessuna risposta.', no_day: 'Per ora nessuno può in nessun giorno.',
        can: 'Possono {k} su {n}', all_can: 'Possono tutti', maybe: 'Forse:', cant: 'Non possono:', none: 'Non hanno detto niente:', yes: 'Possono:',
        link: 'Il link', link_note: 'Chi ha il link vede i nomi e le risposte.', no_save: 'Questo browser non salva niente: se chiudi la pagina non puoi più cambiare le tue risposte.',
        mine: 'E tu quando puoi?', name: 'Il tuo nome', name_note: 'Basta un soprannome.', a1: 'Sì', a2: 'Forse', a3: 'No', rest: 'Il resto è no', send: 'Manda le risposte', update: 'Salva le modifiche', saved: 'Salvato. Puoi cambiarle quando vuoi, da questo telefono.',
        all: 'Tutte le risposte', who: 'Chi ha risposto', take_off: 'Togli', off_sure: 'Tolgo le risposte di {name}?', until: 'La pagina si cancella da sola il {d}.', other: 'Altri appuntamenti', del: 'Cancella tutto', del_sure: 'Cancello i giorni e le risposte, per tutti? Non si torna indietro.',
        e_gone: 'Questo appuntamento non c\'è più: è scaduto o chi l\'ha creato l\'ha cancellato.', e_title: 'Scrivi per che cosa vi vedete.', e_days: 'Tocca almeno un giorno.', e_many: 'Al massimo 31 giorni.', e_bad_days: 'Uno di questi giorni non va bene: scegline altri.',
        e_name_taken: 'Qualcuno ha già risposto con questo nome. Scrivine un altro.', e_full: 'Hanno già risposto in sessanta: non c\'è più posto.', e_nothing: 'Tocca almeno una risposta.', e_taken_off: 'Le tue risposte erano state tolte. Se le mandi di nuovo, tornano.',
    });
    VBI18N.add('en', {
        lead: 'Tap the possible days and send the link. Everybody says when they can, the page finds the best day.',
        count1: 'One day chosen', count: '{n} days chosen', p0: 'morning', p1: 'afternoon', p2: 'evening', tie: 'Just as good:', nobody: 'No answers yet.', no_day: 'So far nobody can on any of the days.',
        can: '{k} out of {n} can', all_can: 'Everybody can', maybe: 'Maybe:', cant: 'Cannot:', none: 'Have not said:', yes: 'Can:',
        a1: 'Yes', a2: 'Maybe', a3: 'No', send: 'Send the answers', update: 'Save the changes', saved: 'Saved. You can change them whenever you like, from this phone.',
        take_off: 'Remove', off_sure: 'Remove the answers of {name}?', until: 'The page deletes itself on {d}.', del_sure: 'Delete the days and the answers, for everybody? There is no way back.',
        e_gone: 'This page is gone: it has expired or whoever made it deleted it.', e_title: 'Write what you are meeting for.', e_days: 'Tap at least one day.', e_many: '31 days at most.', e_bad_days: 'One of these days is not possible: choose others.',
        e_name_taken: 'Somebody has already answered with this name. Write another one.', e_full: 'Sixty people have answered already: there is no more room.', e_nothing: 'Tap at least one answer.', e_taken_off: 'Your answers had been taken off. Send them again and they are back.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), API = '../api/quando.php';
        const shelf = VBLink.shelf('vb_quando');
        const today = iso(new Date()), limit = iso(new Date(Date.now() + 365 * 86400000));
        let view = '', err = '', busy = false, P = null;       // P = the page as the server last sent it
        let chosen = new Set(), shown = [new Date().getFullYear(), new Date().getMonth()];
        let mine = [], touched = false;                        // the answers being written; touched = there is something not sent yet
        const call = (body, query) => VBLink.call(API + (query || ''), body, ['gone', 'name_taken', 'full', 'bad_days', 'taken_off']);
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const own = (tag, text, cls) => { const e = el(tag, cls, text); e.translate = false; return e; };   // names and dates: never translated
        const button = (text, cls, act) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
        const day = (s, o) => dateOf(s).toLocaleDateString(VBLang.ui, o || { weekday: 'long', day: 'numeric', month: 'long' });
        const hash = () => { const id = decodeURIComponent(location.hash.slice(1)); return VBLink.isId(id) ? id : ''; };
        const linkOf = () => location.href.split('#')[0].split('?')[0] + '#' + P.id;
        const per = () => (P.parts ? 3 : 1);
        const me = () => { const r = shelf.get(P.id); return r && r.person && P.people.some((p) => p.id === r.person) ? r : null; };

        function show(v, focus) {
            view = v; paint();
            if (focus) { $(focus).focus({ preventScroll: true }); $('qd-top').scrollIntoView({ block: 'nearest' }); }
        }
        function fail(code, focus) { err = code; paint(); if (focus) $(focus).focus(); }
        function paint() {
            $('qd-start').hidden = view !== 'start'; $('qd-poll').hidden = view !== 'poll';
            $('qd-err').textContent = err ? T('e_' + err) : '';
            if (view === 'start') paintStart(); else if (view === 'poll') { paintBoard(); paintMine(); }
        }

        function paintStart() {
            $('qd-yours').hidden = !shelf.rows.length;
            $('qd-list').replaceChildren(...shelf.rows.map((g) => { const li = el('li'), a = own('a', g.title || '?'); a.href = '#' + g.id; li.append(a); return li; }));
            const [y, m] = shown, first = new Date(y, m, 1);
            $('qd-month').textContent = first.toLocaleDateString(VBLang.ui, { month: 'long', year: 'numeric' });
            $('qd-prev').disabled = iso(first) <= today;
            $('qd-next').disabled = iso(new Date(y, m + 1, 1)) > limit;
            $('qd-week').replaceChildren(...Array.from({ length: 7 }, (_, i) => own('span', new Date(2024, 0, 1 + i).toLocaleDateString(VBLang.ui, { weekday: 'short' }))));
            $('qd-days').replaceChildren(...month(y, m).map((d) => {
                if (!d) return el('span');
                const b = button(String(dateOf(d).getDate()), '', () => tap(d));
                b.dataset.day = d; b.translate = false; b.disabled = d < today || d > limit;
                b.setAttribute('aria-pressed', String(chosen.has(d))); b.setAttribute('aria-label', day(d));
                return b;
            }));
            $('qd-count').textContent = chosen.size === 1 ? T('count1') : chosen.size ? T('count', { n: chosen.size }) : '';
        }
        function tap(d) {
            err = '';
            if (chosen.has(d)) chosen.delete(d); else if (chosen.size < MAX_DAYS) chosen.add(d); else err = 'many';
            paint();
            $('qd-days').querySelector(`[data-day="${d}"]`).focus({ preventScroll: true });
        }

        /** "Label: Ale, Bea", or nothing when there is nobody. */
        const names = (label, list) => { if (!list.length) return []; const p = el('p', '', T(label) + ' '); p.append(own('b', list.join(', '))); return [p]; };
        const when = (s) => { const e = el('span'); e.append(own('span', day(s.day))); if (P.parts) e.append(' · ', el('span', '', T('p' + s.part))); return e; };
        function paintBoard() {
            const list = best(P.days, per(), P.people, today), top = list[0], n = P.people.length, any = top.who[1].length + top.who[2].length > 0;
            $('qd-name').textContent = P.title;
            $('qd-leaf').hidden = !any;
            $('qd-empty').hidden = any;
            $('qd-empty').textContent = T(n ? 'no_day' : 'nobody');
            if (any) {
                const same = list.slice(1).filter((s) => [1, 2, 3].every((k) => s.who[k].length === top.who[k].length));
                $('qd-leaf-month').textContent = day(top.day, { month: 'long', year: 'numeric' });
                $('qd-leaf-day').textContent = dateOf(top.day).getDate();
                $('qd-leaf-week').replaceChildren(own('span', day(top.day, { weekday: 'long' })), ...(P.parts ? [' · ', el('span', '', T('p' + top.part))] : []));
                const who = el('div');
                who.append(el('strong', '', n > 1 && top.who[1].length === n ? T('all_can') : T('can', { k: top.who[1].length, n })), ...names('maybe', top.who[2]), ...names('cant', top.who[3]), ...names('none', top.who[0]));
                if (same.length) { const p = el('p', '', T('tie') + ' '); same.slice(0, 3).forEach((s, i) => p.append(...(i ? [', '] : []), when(s))); if (same.length > 3) p.append(` +${same.length - 3}`); who.append(p); }
                $('qd-leaf-who').replaceChildren(who);
            }
            $('qd-link').value = linkOf();
            $('qd-share').hidden = !navigator.share;
            $('qd-nosave').hidden = shelf.keeps;
            $('qd-answers').hidden = !n;
            const slots = best(P.days, per(), P.people, '').filter((s) => s.who[0].length < n).sort((a, b) => a.i - b.i);
            $('qd-all').replaceChildren(...slots.map((s) => { const li = el('li'), h = el('h4'); h.append(when(s)); li.append(h, ...names('yes', s.who[1]), ...names('maybe', s.who[2]), ...names('cant', s.who[3])); return li; }));
            const token = (shelf.get(P.id) || {}).token;
            $('qd-owner').hidden = !token;
            $('qd-people-box').hidden = !token || !n;
            $('qd-people').replaceChildren(...P.people.map((p) => { const li = el('li'), off = button(T('take_off'), '', () => takeOff(p)); li.append(own('span', p.name), off); off.setAttribute('aria-describedby', 'qd-p' + p.id); li.firstChild.id = 'qd-p' + p.id; return li; }));
            $('qd-until').textContent = T('until', { d: new Date(P.expires_at * 1000).toLocaleDateString(VBLang.ui, { day: 'numeric', month: 'long', year: 'numeric' }) });
        }
        function paintMine() {
            $('qd-slots').replaceChildren(...P.days.map((d, n) => {
                const f = el('fieldset'), l = own('legend', day(d));
                f.append(l);
                for (let part = 0; part < per(); part++) {
                    const i = n * per() + part, row = el('div', 'qd-row');
                    if (P.parts) row.append(el('span', '', T('p' + part)));
                    const bar = el('div', 'ar-bar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', day(d) + (P.parts ? ', ' + T('p' + part) : ''));
                    for (const k of [1, 2, 3]) {
                        const b = button(T('a' + k), 'qd-a' + k, () => { mine[i] = mine[i] === k ? 0 : k; touched = true; err = ''; $('qd-err').textContent = ''; $('qd-said').textContent = ''; bar.querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', String(mine[i] === j + 1))); $('qd-rest').hidden = !mine.includes(0); });
                        b.setAttribute('aria-pressed', String(mine[i] === k));
                        bar.append(b);
                    }
                    row.append(bar); f.append(row);
                }
                return f;
            }));
            $('qd-rest').hidden = !mine.includes(0);
            $('qd-send').textContent = T(me() ? 'update' : 'send');
        }

        /** The new state from the server; what is being written here is never touched. */
        function take(r) {
            const other = !P || P.id !== r.id;
            P = { id: r.id, title: r.title, days: r.days, parts: r.parts, people: r.people, expires_at: r.expires_at };
            if (!other && touched) return;
            const m = me(), row = m && P.people.find((p) => p.id === m.person);
            mine = row ? [...row.a].map(Number) : Array(P.days.length * per()).fill(0);
            if (other || row) $('qd-who').value = row ? row.name : '';
            touched = false;
        }
        function lost() { shelf.drop(P ? P.id : hash()); P = null; err = 'gone'; if (location.hash) history.replaceState(null, '', location.pathname + location.search); show('start'); }
        async function send() {
            const name = $('qd-who').value.trim(), m = me();
            if (busy) return;
            if (!name) return fail('bad_name', 'qd-who');
            if (!mine.some(Boolean)) return fail('nothing', 'qd-mine');
            busy = true; err = '';
            const r = await call({ action: 'answer', id: P.id, name, a: mine.join(''), ...(m ? { person: m.person, secret: m.secret } : {}) });
            busy = false;
            if (r.code === 'gone') return lost();
            if (r.code === 'taken_off') { shelf.put({ id: P.id, person: 0 }); return fail(r.code, 'qd-send'); }
            if (r.code) return fail(r.code, r.code === 'name_taken' || r.code === 'bad_name' ? 'qd-who' : 'qd-send');
            shelf.put({ id: P.id, title: P.title, person: r.person, ...(r.secret ? { secret: r.secret } : {}) });
            touched = false; take(r);
            show('poll', 'qd-name');
            $('qd-said').textContent = T('saved');
        }
        async function takeOff(p) {
            if (busy || !confirm(T('off_sure', { name: p.name }))) return;
            const r = await call({ action: 'off', id: P.id, token: shelf.get(P.id).token, person: p.id });
            if (r.code) return r.code === 'gone' ? lost() : fail(r.code);
            take(r); show('poll', 'qd-name');
        }
        async function open() {
            const id = hash();
            err = '';
            if (!id) { P = null; touched = false; return show('start'); }
            if (P && P.id !== id) { P = null; touched = false; }
            const r = await call(null, '?id=' + id);
            if (id !== hash()) return;   // another link meanwhile
            if (r.code === 'gone') return lost();
            if (r.code) { err = r.code; return show(P ? 'poll' : 'start'); }
            take(r); shelf.put({ id, title: P.title });
            show('poll');
        }
        async function refresh() {
            if (document.hidden || busy) return;
            if (view === 'start' && hash() && err) return open();
            if (view !== 'poll') return;
            const id = P.id, before = JSON.stringify(P.people), r = await call(null, '?id=' + id);
            if (view !== 'poll' || busy || !P || P.id !== id) return;
            if (r.code === 'gone') return lost();
            if (r.code || JSON.stringify(r.people) === before) return;
            take(r); paintBoard();
            if (!touched && !$('qd-mine').contains(document.activeElement)) paintMine();
        }

        $('qd-prev').addEventListener('click', () => { const d = new Date(shown[0], shown[1] - 1, 1); shown = [d.getFullYear(), d.getMonth()]; paint(); });
        $('qd-next').addEventListener('click', () => { const d = new Date(shown[0], shown[1] + 1, 1); shown = [d.getFullYear(), d.getMonth()]; paint(); });
        $('qd-start').addEventListener('submit', async (e) => {
            e.preventDefault();
            if (busy) return;
            const title = $('qd-title').value.trim();
            if (!title) return fail('title', 'qd-title');
            if (!chosen.size) return fail('days', 'qd-next');
            busy = true; err = '';
            const r = await call({ action: 'create', title, days: [...chosen].sort(), parts: $('qd-parts').checked });
            busy = false;
            if (r.code) return fail(r.code);
            shelf.put({ id: r.id, title: r.title, token: r.token });
            take(r); chosen = new Set(); e.target.reset();
            history.pushState(null, '', '#' + r.id);
            show('poll', 'qd-name');
        });
        $('qd-mine').addEventListener('submit', (e) => { e.preventDefault(); send(); });
        $('qd-who').addEventListener('input', () => { touched = true; });
        $('qd-rest').addEventListener('click', () => { mine = mine.map((x) => x || 3); touched = true; err = ''; $('qd-err').textContent = ''; paintMine(); $('qd-send').focus(); });
        $('qd-share').addEventListener('click', () => VBLink.share(P.title, linkOf()));
        $('qd-copy').addEventListener('click', async () => { const ok = await VBLink.copy(linkOf()); if (!ok) { $('qd-link').hidden = false; $('qd-link').select(); } $('qd-copied').textContent = T(ok ? 'copied' : 'no_copy'); });
        $('qd-del').addEventListener('click', async () => {
            if (busy || !confirm(T('del_sure'))) return;
            const r = await call({ action: 'delete', id: P.id, token: shelf.get(P.id).token });
            if (r.code && r.code !== 'gone') return fail(r.code);
            shelf.drop(P.id); P = null; err = ''; touched = false;
            history.replaceState(null, '', location.pathname + location.search);
            show('start');
        });
        document.addEventListener('visibilitychange', refresh);
        setInterval(refresh, 30000);
        addEventListener('hashchange', open);
        addEventListener('vb-lang', () => { if (view) paint(); });
        open();
    });
})(typeof window !== 'undefined' ? window : globalThis);
