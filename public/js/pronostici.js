// js/pronostici.js — Predictions: some questions, a link, everybody picks an answer; when it is closed the picks are shown, who made it marks
// the right answers and the page counts the points (api/pronostici.php). An answer is its number in the list, from 0; -1 = question cancelled.
(function (root) {
    'use strict';
    const RIGHT = 3, ALONE = 5, MAX_ANSWERS = 20, MAX_QUESTIONS = 30;

    /** Everybody with their points, from the first: 3 for a right answer, 5 when nobody else had it. Level = same place, and the next place is skipped. */
    function rank(questions, people) {
        const rows = people.map((p) => ({ name: p.name, points: 0 }));
        questions.forEach((q, i) => {
            const got = people.flatMap((p, n) => (q.r !== null && q.r >= 0 && p.p[i] === q.r ? [n] : []));
            for (const n of got) rows[n].points += got.length === 1 ? ALONE : RIGHT;
        });
        rows.sort((a, b) => b.points - a.points);   // level: in the order they answered
        for (const r of rows) r.place = 1 + rows.filter((x) => x.points > r.points).length;
        return rows;
    }
    /** What a date field holds (the time of the phone, no zone) in UTC seconds; null when it is not a date. */
    const utc = (local) => { const t = new Date(local).getTime(); return Number.isNaN(t) ? null : Math.floor(t / 1000); };

    const api = { rank, utc };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Pronostici = api;
    VBI18N.add('it', {
        title: 'Pronostici tra amici: chi ci prende di più — Talvera · vector-box', desc: 'Scrivi le domande, manda il link e ognuno fa i suoi pronostici. Alla fine la pagina conta i punti e fa la classifica. Gratis, senza account e senza soldi.',
        back: '← Giochi', h1: 'Pronostici',
        lead: 'Scrivi le domande e manda il link. Ognuno sceglie, alla fine si vede chi ci ha preso.', money: 'Si gioca solo per i punti: niente soldi.',
        yours: 'I tuoi pronostici', fresh: 'Una sfida nuova', start_from: 'Parti da un esempio:', ex_sure: 'Metto l\'esempio al posto di quello che hai scritto?', what: 'Titolo', what_eg: 'La finale di sabato',
        question_n: 'Domanda {n}', question_eg: 'Chi vince?', answers: 'Risposte possibili', answer_n: 'Risposta {n}', drop: 'Togli questa domanda', more: 'Un\'altra domanda',
        when: 'Quando si chiude (se vuoi)', when_note: 'Dopo non si risponde più e si vedono le scelte di tutti. Se lasci vuoto, chiudi tu con un pulsante.', create: 'Crea il link',
        closes: 'Si chiude {d}.', by_hand: 'Si chiude quando lo decide chi l\'ha creato.', closed: 'Chiuso: non si risponde più.', c0: 'Ancora nessuna risposta.', c1: 'Ha risposto una persona.', c: 'Hanno risposto in {n}.',
        hidden: 'Le scelte degli altri si vedono dopo la chiusura.', link: 'Il link', no_save: 'Questo browser non salva niente: se chiudi la pagina non puoi più cambiare le tue scelte.',
        name: 'Il tuo nome', name_note: 'Basta un soprannome.', send: 'Manda i pronostici', update: 'Salva le modifiche', saved: 'Salvato. Finché è aperto puoi cambiare, da questo telefono.', missing: 'Ti manca ancora qualche risposta.',
        ranking: 'Classifica', final: 'finale', left1: 'manca un risultato', left: 'mancano {n} risultati', wait: 'Adesso si aspettano i risultati.', nobody: 'Non ha risposto nessuno.', wins: 'Vince', tie: 'Primi a pari merito', zero: 'Nessuno ci ha preso.', points: '{n} punti',
        rule: '3 punti a chi indovina, 5 se è stato l\'unico.', mark: 'Tocca la risposta giusta di ogni domanda. Se sbagli, toccane un\'altra.', cancel: 'Annulla la domanda', cancelled: 'Annullata: punti a nessuno.',
        add_q: 'Aggiungi una domanda', add: 'Aggiungi', added: 'Domanda aggiunta. Dillo a chi ha già risposto.', close: 'Chiudi adesso', close_sure: 'Chiudo adesso? Nessuno potrà più rispondere o cambiare, e si vedranno le scelte di tutti.',
        who: 'Chi ha risposto', take_off: 'Togli', off_sure: 'Tolgo {name} dalla classifica?', until: 'La pagina si cancella da sola il {d}.', other: 'Altri pronostici', del: 'Cancella tutto', del_sure: 'Cancello le domande e le risposte, per tutti? Non si torna indietro.',
        e_gone: 'Questa pagina non c\'è più: è scaduta o chi l\'ha creata l\'ha cancellata.', e_title: 'Scrivi un titolo.', e_question: 'Qui manca la domanda.', e_answers: 'Servono almeno due risposte.', e_bad_question: 'Una domanda non va bene: controlla il testo e le risposte.', e_twice: 'C\'è scritta due volte la stessa cosa.', e_many: 'Al massimo 30 domande.',
        e_bad_time: 'La chiusura deve essere nel futuro, al massimo tra un anno.', e_name_taken: 'Qualcuno ha già risposto con questo nome. Scrivine un altro.', e_full: 'Hanno già risposto in sessanta: non c\'è più posto.', e_nothing: 'Scegli almeno una risposta.', e_closed: 'Troppo tardi: è già chiuso. Quello che non avevi mandato non conta.',
    });
    VBI18N.add('en', {
        lead: 'Write the questions and send the link. Everybody picks, and in the end you see who got it right.',
        ex_sure: 'Put the example in place of what you have written?', answer_n: 'Answer {n}', question_n: 'Question {n}', question_eg: 'Who wins?', answers: 'Possible answers', drop: 'Remove this question',
        closes: 'It closes on {d}.', by_hand: 'It closes when whoever made it says so.', closed: 'Closed: no more answers.', c0: 'No answers yet.', c1: 'One person has answered.', c: '{n} people have answered.',
        send: 'Send the predictions', update: 'Save the changes', saved: 'Saved. Until it closes you can change them, from this phone.', missing: 'You still have some questions to answer.',
        final: 'final', left1: 'one result to come', left: '{n} results to come', wait: 'Now you wait for the results.', nobody: 'Nobody answered.', wins: 'The winner', tie: 'Level at the top', zero: 'Nobody got one right.', points: '{n} points',
        cancel: 'Cancel the question', cancelled: 'Cancelled: no points for anybody.', added: 'Question added. Tell whoever has already answered.', close_sure: 'Close it now? Nobody can answer or change any more, and everybody sees all the choices.',
        take_off: 'Remove', off_sure: 'Take {name} off the ranking?', until: 'The page deletes itself on {d}.', del_sure: 'Delete the questions and the answers, for everybody? There is no way back.',
        e_gone: 'This page is gone: it has expired or whoever made it deleted it.', e_title: 'Write a title.', e_question: 'The question is missing here.', e_answers: 'At least two answers are needed.', e_bad_question: 'One question is not right: check its text and its answers.', e_twice: 'The same thing is written twice.', e_many: '30 questions at most.',
        e_bad_time: 'The closing must be in the future, within a year.', e_name_taken: 'Somebody has already answered with this name. Write another one.', e_full: 'Sixty people have answered already: there is no more room.', e_nothing: 'Pick at least one answer.', e_closed: 'Too late: it is already closed. What you had not sent does not count.',
    });
    // what an example writes in the form; '' = a name to fill in
    const EXAMPLES = {
        it: [['Sanremo', [['Chi vince?', ['', '']], ['Vince il favorito?', ['Sì', 'No']], ['A che ora finisce la finale?', ['Prima dell\'una', 'Tra l\'una e le due', 'Dopo le due']]]],
            ['La partita', [['Come finisce?', ['Vince chi gioca in casa', 'Pareggio', 'Vince chi gioca fuori']], ['Quanti gol in tutto?', ['0 o 1', '2 o 3', '4 o più']], ['Chi segna per primo?', ['Chi gioca in casa', 'Chi gioca fuori', 'Nessuno']]]],
            ['Fatti nostri', [['Chi arriva per ultimo sabato?', ['', '']], ['Riusciamo a organizzare le vacanze?', ['Sì', 'No', 'Sì, ma in tre']]]]],
        en: [['Song contest', [['Who wins?', ['', '']], ['Does the favourite win?', ['Yes', 'No']], ['When does the final end?', ['Before midnight', 'Between midnight and one', 'After one']]]],
            ['The match', [['How does it end?', ['Home win', 'Draw', 'Away win']], ['How many goals in all?', ['0 or 1', '2 or 3', '4 or more']], ['Who scores first?', ['The home side', 'The away side', 'Nobody']]]],
            ['Just us', [['Who turns up last on Saturday?', ['', '']], ['Do we manage to plan the holiday?', ['Yes', 'No', 'Yes, but only three of us']]]]],
        es: [['Festival de la canción', [['¿Quién gana?', ['', '']], ['¿Gana el favorito?', ['Sí', 'No']], ['¿A qué hora acaba la final?', ['Antes de medianoche', 'Entre las doce y la una', 'Después de la una']]]],
            ['El partido', [['¿Cómo acaba?', ['Gana el de casa', 'Empate', 'Gana el de fuera']], ['¿Cuántos goles en total?', ['0 o 1', '2 o 3', '4 o más']], ['¿Quién marca primero?', ['El de casa', 'El de fuera', 'Nadie']]]],
            ['Cosas nuestras', [['¿Quién llega el último el sábado?', ['', '']], ['¿Conseguimos organizar las vacaciones?', ['Sí', 'No', 'Sí, pero solo tres']]]]],
        fr: [['Concours de chansons', [['Qui gagne ?', ['', '']], ['Le favori gagne ?', ['Oui', 'Non']], ['À quelle heure finit la finale ?', ['Avant minuit', 'Entre minuit et une heure', 'Après une heure']]]],
            ['Le match', [['Comment ça finit ?', ['Victoire à domicile', 'Match nul', 'Victoire à l\'extérieur']], ['Combien de buts en tout ?', ['0 ou 1', '2 ou 3', '4 ou plus']], ['Qui marque en premier ?', ['Ceux qui reçoivent', 'Les visiteurs', 'Personne']]]],
            ['Entre nous', [['Qui arrive en dernier samedi ?', ['', '']], ['On arrive à organiser les vacances ?', ['Oui', 'Non', 'Oui, mais à trois']]]]],
        de: [['Songcontest', [['Wer gewinnt?', ['', '']], ['Gewinnt der Favorit?', ['Ja', 'Nein']], ['Wann ist das Finale vorbei?', ['Vor Mitternacht', 'Zwischen zwölf und eins', 'Nach eins']]]],
            ['Das Spiel', [['Wie geht es aus?', ['Heimsieg', 'Unentschieden', 'Auswärtssieg']], ['Wie viele Tore insgesamt?', ['0 oder 1', '2 oder 3', '4 oder mehr']], ['Wer trifft zuerst?', ['Die Heimmannschaft', 'Die Gäste', 'Niemand']]]],
            ['Unter uns', [['Wer kommt am Samstag als Letzter?', ['', '']], ['Kriegen wir den Urlaub organisiert?', ['Ja', 'Nein', 'Ja, aber nur zu dritt']]]]],
    };

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), API = '../api/pronostici.php';
        const shelf = VBLink.shelf('vb_pronostici');
        let view = '', err = '', busy = false, P = null, typed = false;   // P = the page as the server last sent it; typed = something was written by hand in the form
        let mine = [], touched = false;                                   // my picks; touched = there is something not sent yet
        const call = (body, query) => VBLink.call(API + (query || ''), body, ['gone', 'name_taken', 'full', 'closed', 'bad_question', 'twice', 'many', 'bad_time']);
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const own = (tag, text, cls) => { const e = el(tag, cls, text); e.translate = false; return e; };   // what people write: never translated
        const button = (text, cls, act) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
        const hash = () => { const id = decodeURIComponent(location.hash.slice(1)); return VBLink.isId(id) ? id : ''; };
        const linkOf = () => location.href.split('#')[0].split('?')[0] + '#' + P.id;
        const row = () => shelf.get(P.id) || {};
        const date = (s, o) => new Date(s * 1000).toLocaleString(VBLang.ui, o);

        function show(v, focus) {
            view = v; paint();
            if (focus) { $(focus).focus({ preventScroll: true }); $('pr-top').scrollIntoView({ block: 'nearest' }); }
        }
        function say(code) { err = code; $('pr-err').textContent = err ? T('e_' + err) : ''; }
        function fail(code, focus) { say(code); if (focus) (typeof focus === 'string' ? $(focus) : focus).focus(); }
        function paint() {
            $('pr-start').hidden = view !== 'start'; $('pr-game').hidden = view !== 'game';
            $('pr-err').parentNode.classList.toggle('pr-err', view !== 'game' || !P.closed);
            say(err); words();
            if (view === 'start') paintStart(); else if (view === 'game') paintGame();
        }

        // --- writing the questions (the first form, and "add a question")
        function card(host, [q, o] = ['', ['', '']]) {
            const f = el('fieldset', 'pr-card'), box = el('div');
            const field = (parent, value, max) => {
                const i = document.createElement('input');
                Object.assign(i, { type: 'text', maxLength: max, value, autocomplete: 'off' });
                i.addEventListener('keydown', (e) => {   // Enter goes to the next line, it does not send a form half written
                    if (e.key !== 'Enter' || e.isComposing) return;
                    e.preventDefault();
                    const all = [...f.closest('form').querySelectorAll('input, button[type="submit"]')]; all[all.indexOf(i) + 1].focus();
                });
                parent.append(i);
            };
            f.append(el('legend'));
            field(f, q, 100);
            box.setAttribute('role', 'group');
            o.forEach((x) => field(box, x, 50));
            const grow = () => { if (box.children.length < MAX_ANSWERS && box.lastChild.value.trim()) { field(box, '', 50); words(); } };   // always an empty line at the end
            box.addEventListener('input', grow);
            f.append(box);
            if (host.id === 'pr-cards') f.append(button('', 'pr-drop', () => { f.remove(); words(); $('pr-more').focus(); }));
            host.append(f); grow(); words();
            return f;
        }
        /** The texts of the cards, in the language of now. */
        function words() {
            for (const id of ['pr-cards', 'pr-new']) [...$(id).children].forEach((f, n, all) => {
                const [q, ...o] = f.querySelectorAll('input'), title = T('question_n', { n: n + 1 + (id === 'pr-new' && P ? P.questions.length : 0) }), drop = f.querySelector('.pr-drop');
                f.firstChild.textContent = title; q.setAttribute('aria-label', title); q.placeholder = T('question_eg');
                f.querySelector('div').setAttribute('aria-label', T('answers'));
                o.forEach((i, k) => { i.placeholder = T('answer_n', { n: k + 1 }); i.setAttribute('aria-label', i.placeholder); });
                if (drop) { drop.textContent = T('drop'); drop.hidden = all.length < 2; }
            });
            $('pr-more').hidden = $('pr-cards').children.length >= MAX_QUESTIONS;
        }
        /** The questions of a form; or null, after saying what is missing. A card left empty is skipped when there are others. */
        function read(host) {
            const all = [...host.children].map((f) => { const [q, ...o] = f.querySelectorAll('input'); return { q, o, text: q.value.trim(), list: o.map((i) => i.value.trim()).filter(Boolean) }; });
            const full = all.filter((c) => c.text || c.list.length), use = full.length ? full : all.slice(0, 1);
            for (const c of use) {
                if (!c.text) { fail('question', c.q); return null; }
                if (c.list.length < 2) { fail('answers', c.o.find((i) => !i.value.trim())); return null; }
            }
            return use.map((c) => ({ q: c.text, o: c.list }));
        }
        function example([title, list]) {
            if (typed && !confirm(T('ex_sure'))) return;
            $('pr-title').value = title;
            $('pr-cards').replaceChildren(); list.forEach((x) => card($('pr-cards'), x));
            typed = false; say('');
            ([...$('pr-cards').querySelectorAll('.pr-card')].map((f) => [...f.querySelectorAll('div input')].slice(0, 2).find((i) => !i.value)).find(Boolean) || $('pr-when')).focus();
        }
        function paintStart() {
            $('pr-yours').hidden = !shelf.rows.length;
            $('pr-list').replaceChildren(...shelf.rows.map((g) => { const li = el('li'), a = own('a', g.title || '?'); a.href = '#' + g.id; li.append(a); return li; }));
            $('pr-examples').replaceChildren(...EXAMPLES[VBLang.ui].map((x) => { const b = button(x[0], '', () => example(x)); b.translate = false; return b; }));
            if (!typed && !$('pr-title').value) { $('pr-cards').replaceChildren(); card($('pr-cards')); }
            const now = new Date(); $('pr-when').min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        }

        // --- the page of the link
        function paintGame() {
            const { token, name, p } = row(), n = P.count, own_it = !!token;
            $('pr-name').textContent = P.title;
            $('pr-state').textContent = P.closed ? T('closed') : P.closes_at ? T('closes', { d: date(P.closes_at, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) }) : T('by_hand');
            $('pr-count').textContent = P.closed ? '' : T(n > 1 ? 'c' : 'c' + n, { n });
            $('pr-hidden').hidden = P.closed;
            $('pr-send-link').hidden = !own_it || P.closed;
            $('pr-send-link').classList.toggle('pr-first', !n);
            $('pr-link').value = linkOf();
            $('pr-share').hidden = !navigator.share;
            $('pr-nosave').hidden = shelf.keeps || P.closed;
            $('pr-mine').hidden = P.closed;
            $('pr-send').textContent = T(name ? 'update' : 'send');
            $('pr-missing').hidden = !name || P.questions.every((q, i) => Number.isInteger((p || [])[i]));
            const host = $('pr-questions');   // a question added meanwhile goes at the end: what is being chosen is not touched
            while (host.children.length < P.questions.length) host.append(question(host.children.length));
            host.querySelectorAll('input').forEach((i) => { i.checked = mine[i.name.slice(1)] === Number(i.value); });
            $('pr-slip').hidden = $('pr-results').hidden = !P.closed;
            if (P.closed) { paintRanking(name); paintResults(own_it); }
            $('pr-owner').hidden = !own_it;
            $('pr-add-box').hidden = $('pr-close').hidden = P.closed;
            $('pr-people-box').hidden = !P.people.length;
            $('pr-people').replaceChildren(...P.people.map((x) => { const li = el('li'), who = own('span', x.name), off = button(T('take_off'), '', () => takeOff(x)); who.id = 'pr-p' + x.id; off.setAttribute('aria-describedby', who.id); li.append(who, off); return li; }));
            $('pr-until').textContent = T('until', { d: date(P.expires_at, { day: 'numeric', month: 'long', year: 'numeric' }) });
        }
        function question(i) {
            const f = el('fieldset', 'pr-q');
            f.append(own('legend', P.questions[i].q), ...P.questions[i].o.map((text, k) => {
                const l = el('label', 'pr-opt'), r = document.createElement('input');
                Object.assign(r, { type: 'radio', name: 'q' + i, value: k });
                r.addEventListener('change', () => { mine[i] = k; touched = true; say(''); $('pr-said').textContent = ''; });
                l.append(r, own('span', text));
                return l;
            }));
            return f;
        }
        function paintRanking(me) {
            const left = P.questions.filter((q) => q.r === null).length, list = rank(P.questions, P.people), known = left < P.questions.length;
            $('pr-left').textContent = left ? T(left === 1 ? 'left1' : 'left', { n: left }) : T('final');
            const first = list.filter((r) => r.place === 1), top = el('p');
            if (!list.length) top.textContent = T('nobody');
            else if (!known) top.textContent = T('wait');
            else if (!left) { if (first[0].points) top.append(el('span', '', T(first.length > 1 ? 'tie' : 'wins')), own('strong', first.map((r) => r.name).join(', '))); else top.textContent = T('zero'); }
            $('pr-first').replaceChildren(...(top.hasChildNodes() ? [top] : []));
            $('pr-rank').replaceChildren(...(known ? list : []).map((r) => { const li = el('li'); if (r.name === me) li.setAttribute('aria-current', 'true'); li.append(own('span', r.place + '.'), own('span', r.name), el('span', '', T('points', { n: r.points }))); return li; }));
        }
        function paintResults(can) {
            $('pr-mark').hidden = !can;
            $('pr-sheet').replaceChildren(...P.questions.map((q, i) => {
                const s = el('section', 'pr-q'), ul = el('ul');
                s.append(own('h3', q.q));
                if (q.r === -1) s.append(el('p', 'pr-void', T('cancelled')));
                q.o.forEach((text, k) => {
                    const li = el('li'), line = can ? button('', 'pr-opt', () => mark(i, k)) : el('div', 'pr-opt'), t = own('span', text), names = P.people.filter((p) => p.p[i] === k).map((p) => p.name);
                    if (names.length) t.append(el('small', '', names.join(', ')));
                    const box = el('span', 'pr-box');
                    if (can) { line.dataset.at = i + ':' + k; line.setAttribute('aria-pressed', String(q.r === k)); }
                    if (q.r === k) { line.classList.add('right'); if (!can) box.append(el('span', 'sr-only', '✓')); }
                    line.append(box, t); li.append(line); ul.append(li);
                });
                s.append(ul);
                if (can) { const b = button(T('cancel'), 'pr-cancel', () => mark(i, -1)); b.dataset.at = i + ':-1'; b.setAttribute('aria-pressed', String(q.r === -1)); s.append(b); }
                return s;
            }));
        }
        async function mark(i, k) {
            if (busy) return;
            busy = true;
            const r = await call({ action: 'mark', id: P.id, token: row().token, question: i, r: P.questions[i].r === k ? null : k });
            busy = false;
            if (r.code) return r.code === 'gone' ? lost() : fail(r.code);
            const at = () => document.querySelector(`[data-at="${i}:${k}"]`), y = at().getBoundingClientRect().top;
            P = r; say(''); paint();
            at().focus({ preventScroll: true }); scrollBy(0, at().getBoundingClientRect().top - y);   // the ranking above has changed height: the finger stays where it was
        }

        /** The new state from the server; what is being chosen here is never touched. */
        function take(r) {
            const other = !P || P.id !== r.id;
            P = r;
            if (P.closed && touched) { err = 'closed'; touched = false; }
            if (other) { $('pr-questions').replaceChildren(); $('pr-new').replaceChildren(); card($('pr-new')); $('pr-add-box').open = false; $('pr-said').textContent = ''; }
            if (!other && touched) return;
            const m = row();
            mine = [...(m.p || [])]; $('pr-who').value = m.name || ''; touched = false;
        }
        function leave() { shelf.drop(P ? P.id : hash()); P = null; touched = false; if (location.hash) history.replaceState(null, '', location.pathname + location.search); show('start'); }
        function lost() { err = 'gone'; leave(); }
        /** One thing asked by who made it; true when it is done. */
        async function ask(body) {
            if (busy) return false;
            busy = true;
            const r = await call({ ...body, id: P.id, token: row().token });
            busy = false;
            if (r.code === 'gone') { lost(); return false; }
            if (r.code) { fail(r.code); if (r.code === 'closed') again(); return false; }
            err = ''; take(r); show('game');
            return true;
        }
        async function send() {
            const name = $('pr-who').value.trim(), p = P.questions.map((q, i) => mine[i] ?? null);
            if (busy) return;
            if (!p.some((x) => x !== null)) return fail('nothing', $('pr-questions').querySelector('input'));
            if (!name) return fail('bad_name', 'pr-who');
            const secret = row().secret || VBLink.code();
            shelf.put({ id: P.id, title: P.title, secret });   // before asking: if the answer gets lost on the way, sending again changes the same row
            busy = true;
            const r = await call({ action: 'answer', id: P.id, name, secret, p });
            busy = false;
            if (r.code === 'gone') return lost();
            if (r.code === 'closed') { touched = false; fail(r.code); await again(); if (view === 'game') show('game', 'pr-name'); return; }
            if (r.code) return fail(r.code, r.code === 'name_taken' || r.code === 'bad_name' ? 'pr-who' : 'pr-send');
            shelf.put({ id: P.id, name, p });
            touched = false; err = ''; take(r); show('game');
            $('pr-said').textContent = T('saved');
        }
        async function takeOff(x) { if (confirm(T('off_sure', { name: x.name })) && await ask({ action: 'off', person: x.id })) $('pr-name').focus(); }

        async function open() {
            const id = hash();
            err = '';
            if (!id) { P = null; touched = false; return show('start'); }
            if (P && P.id !== id) { P = null; touched = false; }
            const r = await call(null, '?id=' + id);
            if (id !== hash()) return;   // another link meanwhile
            if (r.code === 'gone') return lost();
            if (r.code) { err = r.code; return show(P ? 'game' : 'start'); }
            take(r); shelf.put({ id, title: P.title });
            show('game');
        }
        async function again() {
            if (document.hidden || busy) return;
            if (view === 'start' && hash() && err) return open();
            if (view !== 'game') return;
            const id = P.id, before = JSON.stringify(P), r = await call(null, '?id=' + id);
            if (view !== 'game' || busy || !P || P.id !== id) return;
            if (r.code === 'gone') return lost();
            if (r.code || JSON.stringify(r) === before) return;
            const at = document.activeElement && document.activeElement.dataset.at;
            take(r); paint();
            if (at) { const b = document.querySelector(`[data-at="${at}"]`); if (b) b.focus({ preventScroll: true }); }
        }

        $('pr-start').addEventListener('input', () => { typed = true; say(''); });
        $('pr-more').addEventListener('click', () => { typed = true; card($('pr-cards')).querySelector('input').focus(); });
        $('pr-start').addEventListener('submit', async (e) => {
            e.preventDefault();
            if (busy) return;
            const title = $('pr-title').value.trim(), when = $('pr-when'), closes_at = utc(when.value);
            if (!title) return fail('title', 'pr-title');
            const questions = read($('pr-cards'));
            if (!questions) return;
            if (when.validity.badInput || (when.value && !(closes_at * 1000 > Date.now()))) return fail('bad_time', when);
            busy = true; say('');
            const r = await call({ action: 'create', title, closes_at, questions });
            busy = false;
            if (r.code) return fail(r.code, r.code === 'bad_time' ? when : undefined);
            shelf.put({ id: r.id, title: r.title, token: r.token });
            delete r.token;
            take(r); e.target.reset(); typed = false;
            history.pushState(null, '', '#' + r.id);
            show('game', 'pr-name');
        });
        $('pr-mine').addEventListener('submit', (e) => { e.preventDefault(); send(); });
        $('pr-who').addEventListener('input', () => { touched = true; say(''); });
        $('pr-add').addEventListener('input', () => say(''));
        $('pr-add').addEventListener('submit', async (e) => {
            e.preventDefault();
            const list = read($('pr-new'));
            if (!list || !await ask({ action: 'add', ...list[0] })) return;
            $('pr-new').replaceChildren(); card($('pr-new'));
            $('pr-added').textContent = T('added');
        });
        $('pr-close').addEventListener('click', async () => { if (confirm(T('close_sure')) && await ask({ action: 'close' })) show('game', 'pr-name'); });
        $('pr-share').addEventListener('click', () => VBLink.share(P.title, linkOf()));
        $('pr-copy').addEventListener('click', async () => { const ok = await VBLink.copy(linkOf()); if (!ok) { $('pr-link').hidden = false; $('pr-link').select(); } $('pr-copied').textContent = T(ok ? 'copied' : 'no_copy'); });
        $('pr-del').addEventListener('click', async () => {
            if (busy || !confirm(T('del_sure'))) return;
            const r = await call({ action: 'delete', id: P.id, token: row().token });
            if (r.code && r.code !== 'gone') return fail(r.code);
            err = ''; leave();
        });
        document.addEventListener('visibilitychange', again);
        setInterval(again, 30000);
        addEventListener('hashchange', open);
        addEventListener('vb-lang', () => { if (view) paint(); });
        open();
    });
})(typeof window !== 'undefined' ? window : globalThis);
