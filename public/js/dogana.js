// js/dogana.js — "Passport Control": you are the traveller at the border desk of a fictional airport. The officer asks,
// you answer (or show a document from your pocket); the meter goes from DENIED to ADMITTED. The texts are in dogana-data.js.
// The rules (no DOM) are at the top and can be tested from Node. Purely in the browser: the best score stays in this browser
// (localStorage) and is never sent anywhere, so there is no leaderboard to protect.
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const D = node ? require('./dogana-data.js') : root.DoganaData;

    const START = 50, PASS = 60;
    const DELTA = { great: 14, good: 10, doc: 16, vague: -8, odd: -12, wrong: -16, contra: -14, baddoc: -6, timeout: -10 };
    const POSITIVE = ['great', 'good', 'doc'];
    const LEVELS = { easy: { time: 0, card: true }, normal: { time: 20, card: true }, hard: { time: 12, card: false } };
    const RECAP = ['days', 'stay', 'job'];

    const pick = (list, rng) => list[Math.floor(rng() * list.length)];
    function shuffle(list, rng) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }
    const opt = (kind, t, extra) => Object.assign({ kind, t }, extra);

    /** A wrong value for a card fact: another stay / job / purpose, or a length at least two days away. */
    function otherValue(topic, s, rng, not) {
        if (topic === 'days') { const n = shuffle([2, 3, 4, 5, 6, 7, 10, 14, 21, 30], rng).find((d) => Math.abs(d - s.days) >= 2 && d !== not); return n; }
        const keys = topic === 'stay' ? Object.keys(D.STAYS) : topic === 'job' ? Object.keys(D.JOBS) : D.SCENARIOS.map((x) => x.id);
        return pick(keys.filter((k) => k !== cardValue(topic, s) && k !== not), rng);
    }
    const cardValue = (topic, s) => (topic === 'days' ? s.days : topic === 'stay' ? s.stay : topic === 'job' ? s.job : s.id);
    function sayValue(topic, v) {
        if (topic === 'days') return D.GENERIC.days.say.map((x) => x.replace('{n}', v));
        if (topic === 'stay') return D.STAYS[v].say;
        if (topic === 'job') return D.JOBS[v].say;
        return D.SCENARIOS.find((x) => x.id === v).purpose.say;
    }

    /** The question for one step of the plan: {topic, q, opts, docs, chain?}. Options are shuffled once, here. */
    function build(st, step) {
        const s = st.s, rng = st.rng, G = D.GENERIC;
        if (step.startsWith('chain:')) {
            const id = step.slice(6), n = s.chain[id];
            const opts = n.a.map(([kind, en, it, next]) => opt(kind, [en, it], { next: next || null }));
            return { topic: 'chain', node: id, q: n.q, opts: shuffle(opts, rng), docs: n.doc || [] };
        }
        let q = G[step] ? G[step].q : null, opts;
        const docs = s.proof[step] ? [s.proof[step]] : [];
        if (['purpose', 'stay', 'days', 'job'].includes(step)) {
            const right = cardValue(step, s), other = otherValue(step, s, rng);
            opts = [opt('good', sayValue(step, right), { val: right }), opt('wrong', sayValue(step, other), { val: other }), opt('vague', G[step].vague), opt('odd', G[step].odd)];
        } else if (step === 'before') {
            opts = [opt('good', s.first ? G.before.yes : G.before.no), opt('wrong', s.first ? G.before.no : G.before.yes), opt('vague', G.before.vague), opt('odd', G.before.odd)];
        } else if (step === 'pay') {
            opts = [opt('good', G.pay.good), opt('vague', G.pay.vague), opt('odd', G.pay.odd)];
        } else if (step === 'declare') {
            opts = [opt('good', s.declare || G.declare.nothing), opt('wrong', s.declare ? G.declare.nothing : G.declare.fake), opt('vague', G.declare.vague), opt('odd', G.declare.odd)];
        } else {   // recap: ask a fact again; catch the one you got wrong earlier if there is one
            const asked = RECAP.filter((t) => t in st.said);
            const t = asked.find((x) => st.said[x] !== cardValue(x, s)) || pick(asked.length ? asked : RECAP, rng);
            const right = cardValue(t, s), mine = st.said[t];
            const lie = mine !== undefined && mine !== right ? mine : otherValue(t, s, rng);
            opts = [opt('good', sayValue(t, right), { val: right }), opt('wrong', sayValue(t, lie), { val: lie }),
                opt('wrong', sayValue(t, otherValue(t, s, rng, lie)), { val: -1 }), opt('vague', G.recap.vague)];
            return { topic: 'recap', fact: t, q: G.recap[t], opts: shuffle(opts, rng), docs: s.proof[t] ? [s.proof[t]] : [] };
        }
        return { topic: step, q, opts: shuffle(opts, rng), docs };
    }

    /** A new traveller. level: easy | normal | hard. avoid = the id of the previous scenario (not twice in a row). */
    function newRound(level, rng, avoid) {
        rng = rng || Math.random;
        const s = pick(D.SCENARIOS.filter((x) => x.id !== avoid), rng);
        const decoy = pick(Object.keys(D.DOCS).filter((k) => D.DOCS[k].decoy), rng);
        const st = {
            s, level: LEVELS[level] ? level : 'normal', rng, meter: START, said: {}, bonus: 0, over: false, admitted: false, asked: 0,
            plan: ['purpose', 'stay', 'days', 'chain:' + s.chain.start, 'job', ...shuffle(['before', 'pay', 'declare'], rng), 'recap'],
            step: 0, pocket: shuffle(s.docs.concat(decoy), rng), cur: null,
        };
        st.cur = build(st, st.plan[0]);
        return st;
    }

    /**
     * The traveller answers. choice = option index | {doc: key} (show a document) | null (time is up). left = seconds left on the timer.
     * Returns {kind, delta, said: [en, it] (the traveller's line), reaction: [en, it], doc?} and moves to the next question.
     */
    function answer(st, choice, left) {
        if (st.over) return null;
        const cur = st.cur;
        let kind, said, o = null, doc = null;
        if (choice === null || choice === undefined) { kind = 'timeout'; said = D.GENERIC.silence; }
        else if (typeof choice === 'object') {
            doc = choice.doc;
            if (!st.pocket.includes(doc)) return null;
            kind = cur.docs.includes(doc) ? 'doc' : 'baddoc';
            said = D.GENERIC.show;
        } else {
            o = cur.opts[choice];
            if (!o) return null;
            kind = o.kind; said = o.t;
        }
        // consistency: telling the truth now, after saying something else before, is a contradiction
        if (cur.topic === 'recap' && (kind === 'good' || kind === 'doc')) {
            const mine = st.said[cur.fact];
            if (mine !== undefined && mine !== cardValue(cur.fact, st.s)) kind = 'contra';
        }
        if (o && o.val !== undefined && cur.topic !== 'recap') st.said[cur.topic] = o.val;
        if (kind === 'doc' && RECAP.includes(cur.topic)) st.said[cur.topic] = cardValue(cur.topic, st.s);
        const delta = DELTA[kind];
        st.meter = Math.max(0, Math.min(100, st.meter + delta));
        if (POSITIVE.includes(kind) && left > 0) st.bonus += Math.round(left * 3);
        st.asked++;
        // the chain follows the option's own next; a document follows the precise path, silence or a wrong document the vague one
        if (cur.topic === 'chain') {
            const byKind = (ks) => (cur.opts.find((x) => ks.includes(x.kind)) || {}).next;
            const next = o ? o.next : kind === 'doc' ? byKind(['great', 'good']) : byKind(['vague']);
            if (next) st.plan.splice(st.step + 1, 0, 'chain:' + next);
        }
        st.step++;
        if (st.meter <= 0 || st.step >= st.plan.length) {
            st.over = true;
            st.admitted = st.meter >= PASS;
            st.cur = null;
        } else st.cur = build(st, st.plan[st.step]);
        return { kind, delta, said, doc, reaction: pick(D.REACT[kind], st.rng) };
    }

    /** Final score: meter x 10 plus the speed bonus, only when admitted. */
    const score = (st) => (st.admitted ? st.meter * 10 + st.bonus : 0);

    const api = { START, PASS, DELTA, LEVELS, newRound, answer, score, data: D };
    if (node) { module.exports = api; return; }
    root.Dogana = api;

    VBI18N.add('it', {
        title: 'Controllo passaporti — vector-box', desc: 'Sei il viaggiatore al controllo passaporti di un aeroporto immaginario: rispondi alle domande, resta coerente con la tua scheda e mostra il documento giusto. In inglese e in italiano, gratis.',
        back: '← Giochi', h1: 'Controllo passaporti', new: 'Nuovo viaggiatore', level: 'Livello', easy: 'Facile', normal: 'Normale', hard: 'Difficile', subs: 'Sottotitoli',
        score: 'Punti', best: 'Record', question: 'Domanda', denied: 'RESPINTO', admitted: 'AMMESSO', meter: 'Indicatore di ingresso',
        card: 'La tua scheda di viaggio', go: 'Vai al banco', pocket: 'In tasca: mostra un documento', again: 'Prossimo viaggiatore', officer: 'Agente', you: 'Tu',
        help: 'Leggi la scheda, poi rispondi all\'agente. Le risposte precise e coerenti con la scheda (e con quello che hai già detto) spostano l\'indicatore verso AMMESSO; quelle vaghe, sospette o contraddittorie verso RESPINTO. Mostrare il documento giusto al momento giusto vale più di tutto. Facile: senza tempo. Difficile: la scheda sparisce quando arrivi al banco.',
        f_name: 'Chi sei', f_purpose: 'Perché viaggi', f_days: 'Quanto resti', f_stay: 'Dove dormi', f_job: 'Lavoro', f_first: 'Prima volta qui?', f_luggage: 'Bagaglio', f_note: 'Da sapere', f_docs: 'In tasca',
        days_n: '{n} giorni', yes: 'Sì', no: 'No, non è la prima volta', timer: 'Tempo: {n} s', step: '{n}', hidden: 'La scheda è nascosta (livello difficile).',
        stamp_ok: 'INGRESSO CONSENTITO', stamp_no: 'CONTROLLO SUPPLEMENTARE', end_ok: 'Ingresso consentito con {m}/100. Punti: {s}.', end_no: 'Ingresso negato ({m}/100). Riprova: rispondi con precisione e mostra i documenti giusti.', record: 'Nuovo record!',
    });
    VBI18N.add('en', {
        f_name: 'Who you are', f_purpose: 'Why you travel', f_days: 'How long', f_stay: 'Where you sleep', f_job: 'Job', f_first: 'First time here?', f_luggage: 'Luggage', f_note: 'Good to know', f_docs: 'In your pocket',
        days_n: '{n} days', yes: 'Yes', no: 'No, been before', timer: 'Time: {n} s', step: '{n}', hidden: 'The card is hidden (hard level).', officer: 'Officer', you: 'You',
        stamp_ok: 'WELCOME!', stamp_no: 'SECONDARY INSPECTION', end_ok: 'Admitted with {m}/100. Score: {s}.', end_no: 'Denied ({m}/100). Try again: be precise and show the right documents.', record: 'New record!',
    });

    const $ = (id) => document.getElementById(id);
    const t = (k, v) => VBLang.t(k, v);
    const L = () => (VBLang.lang === 'it' ? 1 : 0);
    const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
    let level = LEVELS[store.get('dogana_level')] ? store.get('dogana_level') : 'normal';
    let subs = store.get('dogana_subs') === '1';
    let st = null, lastId = null, busy = false, timer = null, deadline = 0, shown = { officer: null, you: null };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
    /** A line in the current language, with the other language underneath when subtitles are on. */
    function line(host, pair) {
        host.textContent = '';
        if (!pair) return;
        host.appendChild(el('span', 'dg-main', pair[L()]));
        if (subs && pair[0] !== pair[1]) host.appendChild(el('span', 'dg-sub', pair[1 - L()]));
    }
    function say(who, pair) { shown[who] = pair; line($(who === 'officer' ? 'dg-say' : 'dg-you'), pair); }

    function best() { return parseInt(store.get('dogana_best_' + level), 10) || 0; }
    function setMeter(m) {
        $('dg-mark').style.left = m + '%';
        const tr = $('dg-track');
        tr.setAttribute('aria-valuenow', String(m));
        tr.setAttribute('aria-valuetext', m + '/100');
        tr.dataset.zone = m >= PASS ? 'ok' : m <= 25 ? 'bad' : 'mid';
    }
    function fillDoc(key) {
        const d = D.DOCS[key], s = st.s;
        return d.body.map((b, i) => b.replace('{days}', s.days).replace('{stay}', D.STAYS[s.stay].card[i]));
    }

    function renderCard() {
        const s = st.s, f = $('dg-facts'), i = L();
        f.textContent = '';
        const row = (k, v) => { f.appendChild(el('dt', '', t(k))); f.appendChild(el('dd', '', v)); };
        row('f_name', s.name);
        row('f_purpose', s.purpose.card[i]);
        row('f_days', t('days_n', { n: s.days }));
        row('f_stay', D.STAYS[s.stay].card[i]);
        row('f_job', D.JOBS[s.job].card[i]);
        row('f_first', s.first ? t('yes') : t('no'));
        row('f_luggage', s.luggage[i]);
        row('f_note', s.note[i]);
        row('f_docs', st.pocket.map((k) => D.DOCS[k].name[i]).join(' · '));
    }
    function renderQuestion() {
        const box = $('dg-answers'), docs = $('dg-docs');
        box.textContent = ''; docs.textContent = '';
        if (!st || !st.cur || $('dg-card').dataset.phase === 'brief') return;
        $('dg-step').textContent = String(st.asked + 1);
        st.cur.opts.forEach((o, n) => {
            const b = el('button', 'dg-ans');
            b.type = 'button';
            line(b, o.t);
            b.addEventListener('click', () => choose(n));
            box.appendChild(b);
        });
        st.pocket.forEach((k) => {
            const b = el('button', 'dg-docbtn', D.DOCS[k].name[L()]);
            b.type = 'button';
            b.addEventListener('click', () => choose({ doc: k }));
            docs.appendChild(b);
        });
        lock(busy);
    }
    function lock(on) { document.querySelectorAll('.dg-ans, .dg-docbtn').forEach((b) => { b.disabled = on; }); }

    function stopTimer() { clearInterval(timer); timer = null; $('dg-timer').hidden = true; }
    function startTimer() {
        stopTimer();
        const secs = LEVELS[level].time;
        if (!secs) return;
        deadline = Date.now() + secs * 1000;
        const bar = $('dg-timer');
        bar.hidden = false;
        const tick = () => {
            const left = Math.max(0, deadline - Date.now());
            bar.firstElementChild.style.width = (left / (secs * 1000)) * 100 + '%';
            bar.setAttribute('aria-label', t('timer', { n: Math.ceil(left / 1000) }));
            if (left <= 0) { stopTimer(); choose(null); }
        };
        tick();
        timer = setInterval(tick, 100);
    }

    function slideDoc(key) {
        const d = $('dg-doc'), i = L(), body = fillDoc(key);
        $('dg-doc-name').textContent = D.DOCS[key].name[i];
        $('dg-doc-body').textContent = body[i];
        d.classList.add('up');
        setTimeout(() => d.classList.remove('up'), 2400);
    }

    async function choose(c) {
        if (!st || st.over || busy) return;
        busy = true;
        const left = timer ? Math.max(0, (deadline - Date.now()) / 1000) : 0;
        stopTimer();
        lock(true);
        const r = answer(st, c, left);
        if (!r) { busy = false; lock(false); return; }
        say('you', r.said);
        if (r.doc) slideDoc(r.doc);
        setMeter(st.meter);
        $('dg-track').dataset.kick = r.delta > 0 ? 'up' : 'down';
        await wait(r.doc ? 900 : 500);
        say('officer', r.reaction);
        await wait(r.doc ? 1700 : 1300);
        busy = false;
        if (st.over) return finish();
        say('you', null);
        say('officer', st.cur.q);
        renderQuestion();
        startTimer();
    }

    function finish() {
        const ok = st.admitted, sc = score(st);
        $('dg-answers').textContent = ''; $('dg-docs').textContent = '';
        $('dg-pocket').hidden = true;
        say('officer', ok ? D.REACT.admitted : D.REACT.denied);
        $('dg-score').textContent = String(sc);
        let rec = false;
        if (sc > best()) { store.set('dogana_best_' + level, String(sc)); rec = true; }
        $('dg-best').textContent = best() ? String(best()) : '—';
        const stamp = $('dg-stamp');
        stamp.textContent = t(ok ? 'stamp_ok' : 'stamp_no');
        stamp.className = 'dg-stamp ' + (ok ? 'ok' : 'no');
        $('dg-endline').textContent = t(ok ? 'end_ok' : 'end_no', { m: st.meter, s: sc }) + (rec && sc ? ' ' + t('record') : '');
        $('dg-card').hidden = false;
        $('dg-end').hidden = false;
        $('dg-again').focus();
    }

    function newGame() {
        stopTimer();
        busy = false;
        st = newRound(level, Math.random, lastId);
        lastId = st.s.id;
        shown = { officer: null, you: null };
        say('officer', null); say('you', null);
        setMeter(st.meter);
        $('dg-score').textContent = '—';
        $('dg-best').textContent = best() ? String(best()) : '—';
        $('dg-step').textContent = '—';
        $('dg-end').hidden = true;
        $('dg-pocket').hidden = true;
        $('dg-answers').textContent = '';
        const card = $('dg-card');
        card.hidden = false;
        card.dataset.phase = 'brief';
        $('dg-go').hidden = false;
        $('dg-hidden').hidden = true;
        renderCard();
    }
    function go() {
        const card = $('dg-card');
        card.dataset.phase = 'play';
        $('dg-go').hidden = true;
        if (!LEVELS[level].card) { card.hidden = true; $('dg-hidden').hidden = false; }
        $('dg-pocket').hidden = false;
        say('officer', st.cur.q);
        renderQuestion();
        startTimer();
        const first = document.querySelector('.dg-ans');
        if (first) first.focus();
    }

    function init() {
        document.querySelectorAll('[data-level]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.level === level));
            b.addEventListener('click', () => {
                level = b.dataset.level;
                store.set('dogana_level', level);
                document.querySelectorAll('[data-level]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
                newGame();
            });
        });
        const sb = $('dg-subs');
        sb.setAttribute('aria-pressed', String(subs));
        sb.addEventListener('click', () => {
            subs = !subs;
            store.set('dogana_subs', subs ? '1' : '0');
            sb.setAttribute('aria-pressed', String(subs));
            redraw();
        });
        $('dg-new').addEventListener('click', newGame);
        $('dg-again').addEventListener('click', newGame);
        $('dg-go').addEventListener('click', go);
        root.addEventListener('vb-lang', redraw);
        newGame();
    }
    function redraw() {
        if (!st) return;
        renderCard();
        line($('dg-say'), shown.officer);
        line($('dg-you'), shown.you);
        if (!st.over) renderQuestion();
        else finish();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
