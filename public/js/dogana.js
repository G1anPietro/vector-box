// js/dogana.js — "Passport Control": you are the traveller at the border desk of a fictional airport. The officer asks,
// you answer (or show a document from your pocket); the meter goes from DENIED to ADMITTED. The texts are in dogana-data.js.
// The rules (no DOM) are at the top and can be tested from Node. Purely in the browser: the best score, the best run and the
// stamp collection stay in this browser (localStorage) and are never sent anywhere, so there is no leaderboard to protect.
// A round: a card (generated from parts, or one of the hand-written stories now and then), an officer with a personality,
// a shuffled list of questions, sometimes a problem on the card, an X-ray of the bag, small talk with the chatty officer.
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const D = node ? require('./dogana-data.js') : root.DoganaData;

    const START = 50, PASS = 60, RUN = 5;
    const SPECIAL = 0.2, PROBLEM = 0.3, XRAY = 0.4;   // how often: a hand-written story, a problem on the card, an X-ray
    const DELTA = { great: 14, good: 10, doc: 16, vague: -8, odd: -12, wrong: -16, contra: -14, baddoc: -6, timeout: -10, bluffok: 6, caught: -20, stale: -14 };
    const POSITIVE = ['great', 'good', 'doc'];
    const LEVELS = { easy: { time: 0, card: true }, normal: { time: 20, card: true }, hard: { time: 12, card: false } };
    const FACTS = ['days', 'stay', 'job', 'back'];   // what the recap can ask again
    const LONG = 60;   // the tired officer finds a longer answer (English characters) too long

    const pick = (list, rng) => list[Math.floor(rng() * list.length)];
    function shuffle(list, rng) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }
    const opt = (kind, t, extra) => Object.assign({ kind, t }, extra);
    const keys = Object.keys;
    /** Seeded random numbers: the trip of the day is the same for everyone, and the tests can replay a round. */
    function seeded(seed) {
        let a = seed >>> 0;
        return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    /** The seed of a day 'YYYY-MM-DD' (FNV-1a). */
    function daySeed(day) { let h = 2166136261; for (const c of String(day)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
    /** [en, it] with {name} replaced; a value can be a string/number or an [en, it] pair. */
    const fill = (pair, v) => pair.map((x, i) => x.replace(/\{(\w+)\}/g, (m, k) => (v[k] === undefined ? m : Array.isArray(v[k]) ? v[k][i] : String(v[k]))));
    /** The values the texts of a card can use. */
    function vars(s) {
        const st = D.STAYS[s.stay];
        return { days: s.days, back: D.WEEKDAYS[s.back], old: D.WEEKDAYS[s.old] || '', stay: st.card, name: st.name || st.card, item: s.item2 || '', city: D.CITIES[s.city].name };
    }

    const cardValue = (topic, s) => (topic === 'days' ? s.days : topic === 'stay' || topic === 'hotel' ? s.stay : topic === 'job' ? s.job : topic === 'back' ? s.back : s.pid);
    function sayValue(topic, v, s) {
        const G = D.GENERIC;
        if (topic === 'days') return fill(G.days.say, { n: v });
        if (topic === 'back') return fill(G.back.say, { d: D.WEEKDAYS[v] });
        if (topic === 'stay') return D.STAYS[v].say;
        if (topic === 'hotel') return fill(G.hotel.say, { name: D.STAYS[v].name });
        if (topic === 'job') return D.JOBS[v].say;
        if (v.startsWith('sc:')) return D.SCENARIOS.find((x) => 'sc:' + x.id === v).purpose.say;
        return fill(D.PURPOSES[v.slice(2)].say, { city: D.CITIES[s.city].name });
    }
    /** A wrong value for a card fact: another stay / job / purpose / day, or a length at least two days away. */
    function otherValue(topic, s, rng, not) {
        if (topic === 'days') return shuffle([2, 3, 4, 5, 6, 7, 10, 14, 21, 30], rng).find((d) => Math.abs(d - s.days) >= 2 && d !== not);
        const all = topic === 'back' ? [0, 1, 2, 3, 4, 5, 6] : topic === 'stay' ? keys(D.STAYS) : topic === 'hotel' ? keys(D.STAYS).filter((k) => D.STAYS[k].name)
            : topic === 'job' ? keys(D.JOBS) : D.SCENARIOS.map((x) => 'sc:' + x.id).concat(keys(D.PURPOSES).map((k) => 'p:' + k));
        return pick(all.filter((k) => k !== cardValue(topic, s) && k !== not), rng);
    }

    /** A generated traveller: purpose × luggage × stay × job × length × payer × quirks, sometimes with a problem. o.city, o.problem (a kind or false). */
    function makeCard(rng, o) {
        const pk = pick(keys(D.PURPOSES), rng), item = pick(keys(D.LUGGAGE), rng), P = D.PURPOSES[pk], L = D.LUGGAGE[item];
        const city = D.CITIES[o.city] ? o.city : pick(keys(D.CITIES), rng), cn = D.CITIES[city].name;
        const s = {
            id: 'gen', gen: true, pid: 'p:' + pk, item, city, name: pick(D.NAMES, rng) + ', ' + (19 + Math.floor(rng() * 50)),
            job: pick(keys(D.JOBS), rng), days: pick(D.GEN_DAYS, rng), stay: pick(D.GEN_STAYS, rng), first: rng() < 0.5, back: Math.floor(rng() * 7), payer: pick(keys(D.PAYERS), rng),
            purpose: { card: fill(P.card, { city: cn }), say: fill(P.say, { city: cn }) }, luggage: L.card, note: L.note,
            docs: ['ret', P.doc], proof: { purpose: P.doc, days: 'ret', back: 'ret' },
            chain: { start: 'why', why: { q: L.q, a: ['good', 'vague', 'odd', 'wrong'].map((k) => [k, L[k][0], L[k][1]]) } },
        };
        if (D.STAYS[s.stay].name) { s.docs.push('booking'); s.proof.stay = s.proof.hotel = 'booking'; }
        const pd = D.PAYERS[s.payer].doc;
        if (pd) { s.docs.push(pd); s.proof.payer = pd; }
        const can = ['ticket', 'declare'].concat(s.docs.includes('booking') ? ['night'] : []);
        const kind = o.problem !== undefined ? (can.includes(o.problem) ? o.problem : null) : rng() < PROBLEM ? pick(can, rng) : null;
        if (kind) {
            const p = D.PROBLEMS[kind];
            s.problem = kind;
            s.docs.push(p.fix);
            for (const t of p.topics) s.proof[t] = p.fix;
            if (kind === 'ticket') s.old = (s.back + 1 + Math.floor(rng() * 5)) % 7;
            if (kind === 'declare') { s.item2 = pick(D.DECLARABLE, rng); s.luggage = fill(['{a} · {b}', '{a} · {b}'], { a: L.card, b: s.item2 }); }
            s.warn = fill(p.note, vars(s));
        }
        return s;
    }
    /** A hand-written story: the same fields as a generated card. */
    const fromSpecial = (sc) => Object.assign({}, sc, { pid: 'sc:' + sc.id, payer: sc.payer || 'self', proof: Object.assign({ back: 'ret' }, sc.proof) });

    /** The text of a document for this card: [en, it]. A document made wrong by the card's problem says the wrong thing. */
    function docText(s, key) {
        const p = s.problem && D.PROBLEMS[s.problem];
        return fill(p && p.stale === key ? D.STALE[key] : D.DOCS[key].body, vars(s));
    }

    /** The question for one step of the plan: {topic, key, q, opts, docs, node?, fact?}. Options are shuffled once, here. */
    function build(st, step) {
        const s = st.s, rng = st.rng, G = D.GENERIC;
        if (step.startsWith('chain:')) {
            const id = step.slice(6), n = s.chain[id];
            const opts = n.a.map(([kind, en, it, next]) => opt(kind, [en, it], { next: next || null }));
            return { topic: 'chain', node: id, q: n.q, opts: shuffle(opts, rng), docs: n.doc || [] };
        }
        const key = step === 'hotel' ? 'stay' : step, docs = s.proof[step] ? [s.proof[step]] : [], P = s.problem && D.PROBLEMS[s.problem];
        let q = G[step] ? G[step].q : null, opts;
        if (P && P.topics.includes(step)) {   // the card has a problem here: tell the truth, or bluff
            const v = vars(s);
            opts = [opt('good', fill(P.honest, v), { val: cardValue(key, s) }), opt('bluff', fill(P.bluff, v), { val: step === 'back' ? s.old : cardValue(key, s) }), opt('vague', G[step].vague), opt('odd', G[step].odd)];
        } else if (['purpose', 'stay', 'hotel', 'days', 'job', 'back'].includes(step)) {
            const right = cardValue(step, s), other = otherValue(step, s, rng);
            opts = [opt('good', sayValue(step, right, s), { val: right }), opt('wrong', sayValue(step, other, s), { val: other }), opt('vague', G[step].vague), opt('odd', G[step].odd)];
        } else if (step === 'before') {
            opts = [opt('good', s.first ? G.before.yes : G.before.no), opt('wrong', s.first ? G.before.no : G.before.yes), opt('vague', G.before.vague), opt('odd', G.before.odd)];
        } else if (step === 'payer') {
            opts = [opt('good', D.PAYERS[s.payer].say), opt('wrong', D.PAYERS[pick(keys(D.PAYERS).filter((k) => k !== s.payer), rng)].say), opt('vague', G.payer.vague), opt('odd', G.payer.odd)];
        } else if (step === 'declare') {
            opts = [opt('good', s.declare || G.declare.nothing), opt('wrong', s.declare ? G.declare.nothing : G.declare.fake), opt('vague', G.declare.vague), opt('odd', G.declare.odd)];
        } else if (step === 'chat') {   // the chatty officer's small talk: a friendly answer helps
            const t = D.SMALLTALK[st.talk];
            q = t.q;
            opts = [opt('good', t.good), opt('vague', G.chat.curt), opt('odd', G.chat.odd)];
        } else if (step === 'xray') {   // the bag goes through the X-ray: explain the item it shows
            const L = D.LUGGAGE[st.extra], W = D.LUGGAGE[pick(keys(D.LUGGAGE).filter((k) => k !== st.extra && k !== s.item), rng)];
            q = fill(G.xray.q, { x: L.xray });
            opts = [opt('good', L.good), opt('wrong', W.good), opt('vague', L.vague), opt('odd', L.odd)];
        } else {   // recap: ask a fact again; catch the one you got wrong earlier if there is one
            const asked = FACTS.filter((t) => t in st.said);
            const t = asked.find((x) => st.said[x] !== cardValue(x, s)) || pick(asked.length ? asked : ['days', 'stay', 'job'], rng);
            const right = cardValue(t, s), mine = st.said[t];
            const lie = mine !== undefined && mine !== right ? mine : otherValue(t, s, rng);
            opts = [opt('good', sayValue(t, right, s), { val: right }), opt('wrong', sayValue(t, lie, s), { val: lie }),
                opt('wrong', sayValue(t, otherValue(t, s, rng, lie), s), { val: -1 }), opt('vague', G.recap.vague)];
            return { topic: 'recap', fact: t, key: t, q: G.recap[t], opts: shuffle(opts, rng), docs: s.proof[t] ? [s.proof[t]] : [] };
        }
        return { topic: step, key, q, opts: shuffle(opts, rng), docs };
    }

    /**
     * A new traveller. level: easy | normal | hard. avoid = the id of the previous story (not twice in a row).
     * o: officer (key), special (true/false: force a hand-written story or a generated card), city, name, problem (see makeCard).
     */
    function newRound(level, rng, avoid, o) {
        rng = rng || Math.random;
        o = o || {};
        const officer = D.OFFICERS[o.officer] ? o.officer : pick(keys(D.OFFICERS), rng), off = D.OFFICERS[officer];
        const special = o.special !== undefined ? o.special : rng() < SPECIAL;
        const s = special ? fromSpecial(pick(D.SCENARIOS.filter((x) => x.id !== avoid), rng)) : makeCard(rng, o);
        if (o.name && !special) s.name = o.name;
        const decoy = pick(keys(D.DOCS).filter((k) => D.DOCS[k].decoy), rng);
        const mid = [D.STAYS[s.stay].name && rng() < 0.5 ? 'hotel' : 'stay', 'days', 'job', 'before', 'payer', 'declare'];
        if (s.problem === 'ticket' || rng() < 0.5) mid.push('back');
        const plan = shuffle(mid, rng);
        plan.splice(1 + Math.floor(rng() * 3), 0, 'chain:' + s.chain.start);
        if (rng() < XRAY) plan.splice(2 + Math.floor(rng() * (plan.length - 1)), 0, 'xray');
        if (off.chat) plan.splice(1 + Math.floor(rng() * (plan.length - 1)), 0, 'chat');
        const st = {
            s, officer, level: LEVELS[level] ? level : 'normal', rng, meter: START, said: {}, bonus: 0, over: false, admitted: false, asked: 0,
            plan: ['purpose', ...plan, 'recap'], step: 0, pocket: shuffle(s.docs.concat(decoy), rng), cur: null,
            extra: pick(keys(D.LUGGAGE).filter((k) => k !== s.item), rng), talk: Math.floor(rng() * D.SMALLTALK.length),
        };
        st.cur = build(st, st.plan[0]);
        st.cur.q = fill(['{h} {q}', '{h} {q}'], { h: fill(off.hello, vars(s)), q: st.cur.q });   // the officer's greeting
        return st;
    }

    /**
     * The traveller answers. choice = option index | {doc: key} (show a document) | null (time is up). left = seconds left on the timer.
     * Returns {kind, delta, said: [en, it] (the traveller's line), reaction: [en, it], doc?, extra?} and moves to the next question.
     * extra = 'long' | 'slow' when the tired officer took a few points off.
     */
    function answer(st, choice, left) {
        if (st.over) return null;
        const cur = st.cur, s = st.s, off = D.OFFICERS[st.officer], P = s.problem && D.PROBLEMS[s.problem];
        const lied = (f) => st.said[f] !== undefined && st.said[f] !== cardValue(f, s);
        let kind, said, o = null, doc = null;
        if (choice === null || choice === undefined) { kind = 'timeout'; said = D.GENERIC.silence; }
        else if (typeof choice === 'object') {
            doc = choice.doc;
            if (!st.pocket.includes(doc)) return null;
            kind = cur.docs.includes(doc) ? 'doc' : 'baddoc';
            said = D.GENERIC.show;
            // a paper the problem made wrong, or one that contradicts what you said before, is caught
            if (P && P.stale === doc && P.topics.includes(cur.topic)) kind = 'stale';
            else if (keys(s.proof).some((t) => s.proof[t] === doc && lied(t === 'hotel' ? 'stay' : t))) kind = 'contra';
        } else {
            o = cur.opts[choice];
            if (!o) return null;
            kind = o.kind; said = o.t;
        }
        if (kind === 'bluff') kind = off.bluff >= 1 || (off.bluff > 0 && st.rng() < off.bluff) ? 'bluffok' : 'caught';
        // consistency: telling the truth now, after saying something else before, is a contradiction
        if (cur.topic === 'recap' && (kind === 'good' || kind === 'doc') && lied(cur.fact)) kind = 'contra';
        if (o && o.val !== undefined && cur.topic !== 'recap') st.said[cur.key] = o.val;
        if (kind === 'doc' && FACTS.includes(cur.key)) st.said[cur.key] = cardValue(cur.key, s);
        let delta = DELTA[kind], extra = null;
        if (delta < 0 && off.mult[kind]) delta = Math.round(delta * off.mult[kind]);
        if (off.impatient && kind !== 'timeout') {
            const secs = LEVELS[st.level].time;
            if (secs && left < secs * 0.35) { delta -= 4; extra = 'slow'; }
            else if (said[0].length > LONG) { delta -= 3; extra = 'long'; }
        }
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
        const lines = (extra && off.react[extra]) || off.react[kind] || D.REACT[kind];
        return { kind, delta, said, doc, extra, reaction: pick(lines, st.rng) };
    }

    /** Final score: meter x 10 plus the speed bonus, only when admitted. */
    const score = (st) => (st.admitted ? st.meter * 10 + st.bonus : 0);

    /** "Frequent flyer": up to RUN trips with one passport (one name); a denial ends the run. */
    function newRun(rng) {
        rng = rng || Math.random;
        return { trip: 0, stamps: [], over: false, name: pick(D.NAMES, rng) + ', ' + (19 + Math.floor(rng() * 50)), cities: shuffle(keys(D.CITIES), rng) };
    }
    const nextTrip = (run, level, rng) => newRound(level, rng, null, { special: false, name: run.name, city: run.cities[run.trip % run.cities.length] });
    /** Closes a finished trip: returns the stamp {city, officer, key} when admitted, else null; the run is over on a denial or after RUN trips. */
    function endTrip(run, st) {
        if (run.over || !st.over) return null;
        run.trip++;
        const stamp = st.admitted ? { city: st.s.city, officer: st.officer, key: st.s.city + '|' + st.officer } : null;
        if (stamp) run.stamps.push(stamp);
        run.over = !stamp || run.trip >= RUN;
        return stamp;
    }
    /** "Trip of the day": the same card and officer for everyone on that day ('YYYY-MM-DD'). */
    const daily = (day, level) => newRound(level, seeded(daySeed(day)), null, {});

    const api = { START, PASS, RUN, DELTA, LEVELS, newRound, answer, score, docText, seeded, daySeed, newRun, nextTrip, endTrip, daily, data: D };
    if (node) { module.exports = api; return; }
    root.Dogana = api;

    VBI18N.add('it', {
        title: 'Controllo passaporti — Talvera · vector-box', desc: 'Sei il viaggiatore al controllo passaporti di un aeroporto immaginario: rispondi alle domande, resta coerente con la tua scheda e mostra il documento giusto. In inglese e in italiano, gratis.',
        back: '← Giochi', h1: 'Controllo passaporti', new: 'Nuovo viaggiatore', level: 'Livello', easy: 'Facile', normal: 'Normale', hard: 'Difficile', subs: 'Sottotitoli',
        mode: 'Modalità', single: 'Un viaggio', career: 'Viaggiatore frequente', daily: 'Viaggio del giorno', trip: 'Viaggio', passport: 'Passaporto',
        score: 'Punti', best: 'Record', question: 'Domanda', denied: 'RESPINTO', admitted: 'AMMESSO', meter: 'Indicatore di ingresso',
        card: 'La tua scheda di viaggio', go: 'Vai al banco', pocket: 'In tasca: mostra un documento (tasto D)', again: 'Prossimo viaggiatore', officer: 'Agente', you: 'Tu',
        help: 'Leggi la scheda, poi rispondi all\'agente (tasti 1-4; D per i documenti). Le risposte precise e coerenti con la scheda (e con quello che hai già detto) spostano l\'indicatore verso AMMESSO; quelle vaghe, sospette o contraddittorie verso RESPINTO. Mostrare il documento giusto al momento giusto vale più di tutto, ma un documento che smentisce quello che hai detto ti tradisce. Ogni agente ha il suo carattere: Vey è inflessibile con le risposte vaghe e scopre i bluff; Pim fa due chiacchiere (rispondi con gentilezza); Oddo è a fine turno e vuole risposte brevi e rapide; Nell è al primo giorno e si fida un po\' troppo. A volte la scheda ha un problema (biglietto, prenotazione, qualcosa da dichiarare): la verità e il documento giusto ti salvano. Viaggiatore frequente: fino a 5 viaggi con lo stesso passaporto, ogni ingresso aggiunge un timbro, un respingimento chiude la serie. Viaggio del giorno: lo stesso viaggiatore e lo stesso agente per tutti, oggi. Facile: senza tempo. Difficile: la scheda sparisce quando arrivi al banco.',
        f_name: 'Chi sei', f_purpose: 'Perché viaggi', f_days: 'Quanto resti', f_back: 'Volo di ritorno', f_stay: 'Dove dormi', f_job: 'Lavoro', f_payer: 'Chi paga', f_first: 'Prima volta qui?', f_luggage: 'Bagaglio', f_note: 'Da sapere', f_warn: 'Attenzione', f_docs: 'In tasca',
        days_n: '{n} giorni', yes: 'Sì', no: 'No, non è la prima volta', timer: 'Tempo: {n} s', step: '{n}', hidden: 'La scheda è nascosta (livello difficile).', xray: 'RAGGI X',
        stamp_ok: 'INGRESSO CONSENTITO', stamp_no: 'CONTROLLO SUPPLEMENTARE', end_ok: 'Ingresso consentito con {m}/100. Punti: {s}.', end_no: 'Ingresso negato ({m}/100). Riprova: rispondi con precisione e mostra i documenti giusti.', record: 'Nuovo record!',
        run_next: 'Prossimo viaggio ({n}/{t})', run_new: 'Nuovo passaporto', run_ok: 'Timbro aggiunto! Viaggio {n} di {t}.', run_end: 'Serie finita: {n} timbri. Miglior serie: {b}.', run_new_stamp: 'Timbro nuovo per la collezione!',
        coll: 'Collezione: {n} timbri su {t}', daily_line: 'Viaggio del giorno, {d}: stesso viaggiatore e stesso agente per tutti.', stamp_word: 'AMMESSO', try_again: 'Riprova',
    });
    VBI18N.add('en', {
        f_name: 'Who you are', f_purpose: 'Why you travel', f_days: 'How long', f_back: 'Flight back', f_stay: 'Where you sleep', f_job: 'Job', f_payer: 'Who pays', f_first: 'First time here?', f_luggage: 'Luggage', f_note: 'Good to know', f_warn: 'Watch out', f_docs: 'In your pocket',
        days_n: '{n} days', yes: 'Yes', no: 'No, been before', timer: 'Time: {n} s', step: '{n}', hidden: 'The card is hidden (hard level).', officer: 'Officer', you: 'You', xray: 'X-RAY',
        stamp_ok: 'WELCOME!', stamp_no: 'SECONDARY INSPECTION', end_ok: 'Admitted with {m}/100. Score: {s}.', end_no: 'Denied ({m}/100). Try again: be precise and show the right documents.', record: 'New record!',
        run_next: 'Next trip ({n}/{t})', run_new: 'New passport', run_ok: 'Stamp added! Trip {n} of {t}.', run_end: 'Run over: {n} stamps. Best run: {b}.', run_new_stamp: 'A new stamp for the collection!',
        coll: 'Collection: {n} of {t} stamps', daily_line: 'Trip of the day, {d}: the same traveller and officer for everyone.', stamp_word: 'ADMITTED', try_again: 'Try again', again: 'Next traveller',
    });

    const $ = (id) => document.getElementById(id);
    const t = (k, v) => VBLang.t(k, v);
    const L = () => (VBLang.lang === 'it' ? 1 : 0);
    const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
    const still = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let level = LEVELS[store.get('dogana_level')] ? store.get('dogana_level') : 'normal';
    let mode = ['single', 'career', 'daily'].includes(store.get('dogana_mode')) ? store.get('dogana_mode') : 'single';
    let subs = store.get('dogana_subs') === '1';
    let st = null, run = null, lastId = null, busy = false, timer = null, deadline = 0, typing = null, shown = { officer: null, you: null }, ended = null;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    /** The run of the frequent flyer is kept: a phone reloads a tab left in the background. The trip in play starts again. */
    const keepRun = () => store.set('dogana_run', JSON.stringify(run));
    function oldRun() {
        try {
            const r = JSON.parse(store.get('dogana_run'));
            return r && !r.over && typeof r.name === 'string' && Array.isArray(r.cities) && r.cities.length && r.cities.every((c) => D.CITIES[c]) && Array.isArray(r.stamps) && r.stamps.every((s) => s && typeof s.key === 'string') && r.trip === r.stamps.length && r.trip < RUN ? r : null;
        } catch (e) { return null; }
    }
    function collection() { try { const a = JSON.parse(store.get('dogana_stamps') || '[]'); return Array.isArray(a) ? a.filter((k) => typeof k === 'string') : []; } catch (e) { return []; } }

    function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
    /** A line in the current language, with the other language underneath when subtitles are on. */
    function line(host, pair) {
        host.textContent = '';
        if (!pair) return;
        host.appendChild(el('span', 'dg-main', pair[L()]));
        if (subs && pair[0] !== pair[1]) host.appendChild(el('span', 'dg-sub', pair[1 - L()]));
    }
    /** The officer's bubble: screen readers get the whole line at once (sr-only), the eyes get it typed out. */
    function officerLine(pair, type) {
        const host = $('dg-say');
        clearInterval(typing);
        host.textContent = '';
        if (!pair) return;
        const full = pair[L()];
        host.appendChild(el('span', 'sr-only', full + (subs && pair[0] !== pair[1] ? ' — ' + pair[1 - L()] : '')));
        const vis = el('span', 'dg-vis');
        vis.setAttribute('aria-hidden', 'true');
        host.appendChild(vis);
        const main = el('span', 'dg-main', type && !still() ? '' : full);
        vis.appendChild(main);
        if (subs && pair[0] !== pair[1]) vis.appendChild(el('span', 'dg-sub', pair[1 - L()]));
        if (!type || still()) return;
        let n = 0;
        const step = Math.max(1, Math.ceil(full.length / 40));
        typing = setInterval(() => { n += step; main.textContent = full.slice(0, n); if (n >= full.length) clearInterval(typing); }, 22);
    }
    function say(who, pair, type) { shown[who] = pair; if (who === 'officer') officerLine(pair, type); else line($('dg-you'), pair); }

    function best() { return parseInt(store.get(mode === 'daily' ? 'dogana_daily_' + today() : 'dogana_best_' + level), 10) || 0; }
    function setMeter(m) {
        $('dg-mark').style.left = m + '%';
        const tr = $('dg-track');
        tr.setAttribute('aria-valuenow', String(m));
        tr.setAttribute('aria-valuetext', m + '/100');
        tr.dataset.zone = m >= PASS ? 'ok' : m <= 25 ? 'bad' : 'mid';
        $('dg-face').dataset.mood = m >= PASS ? 'ok' : m <= 30 ? 'bad' : 'mid';
    }
    function officerName() {
        const o = D.OFFICERS[st.officer], i = L();
        $('dg-offname').textContent = o.name[i] + ' · ' + o.tag[i];
        $('dg-face').dataset.officer = st.officer;
    }

    function renderCard() {
        const s = st.s, f = $('dg-facts'), i = L(), x = D.LUGGAGE[st.extra];
        f.textContent = '';
        const row = (k, v, cls) => { f.appendChild(el('dt', cls || '', t(k))); f.appendChild(el('dd', cls || '', v)); };
        row('f_name', s.name);
        row('f_purpose', s.purpose.card[i]);
        row('f_days', t('days_n', { n: s.days }));
        row('f_back', D.WEEKDAYS[s.back][i]);
        row('f_stay', D.STAYS[s.stay].card[i]);
        row('f_job', D.JOBS[s.job].card[i]);
        row('f_payer', D.PAYERS[s.payer].card[i]);
        row('f_first', s.first ? t('yes') : t('no'));
        row('f_luggage', s.luggage[i] + ' · ' + x.card[i]);
        row('f_note', s.note[i] + ' ' + x.note[i]);
        if (s.warn) row('f_warn', s.warn[i], 'warn');
        row('f_docs', st.pocket.map((k) => D.DOCS[k].name[i]).join(' · '));
    }
    function renderQuestion() {
        const box = $('dg-answers'), docs = $('dg-docs');
        box.textContent = ''; docs.textContent = '';
        const xr = st && st.cur && st.cur.topic === 'xray' && $('dg-card').dataset.phase !== 'brief';
        $('dg-xray').hidden = !xr;
        if (xr) $('dg-xray-t').textContent = D.LUGGAGE[st.extra].xray[L()];
        if (!st || !st.cur || $('dg-card').dataset.phase === 'brief') return;
        $('dg-step').textContent = String(st.asked + 1);
        st.cur.opts.forEach((o, n) => {
            const b = el('button', 'dg-ans');
            b.type = 'button';
            line(b, o.t);
            const k = el('span', 'dg-key', String(n + 1));
            k.setAttribute('aria-hidden', 'true');
            b.prepend(k);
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
        const d = $('dg-doc'), i = L();
        $('dg-doc-name').textContent = D.DOCS[key].name[i];
        $('dg-doc-body').textContent = docText(st.s, key)[i];
        d.classList.add('up');
        setTimeout(() => d.classList.remove('up'), 2400);
    }
    function shake() {
        const tr = $('dg-track');
        tr.classList.remove('shake');
        void tr.offsetWidth;   // restart the animation
        tr.classList.add('shake');
    }

    async function choose(c) {
        if (!st || st.over || busy) return;
        const had = !!document.activeElement.closest('#dg-answers, #dg-docs');
        const mine = st;   // New pressed during the pauses below: the rest belongs to the old trip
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
        if (['contra', 'caught', 'stale', 'wrong'].includes(r.kind)) shake();
        await wait(r.doc ? 900 : 500);
        if (st !== mine) return;
        say('officer', r.reaction, true);
        await wait(r.doc ? 1700 : 1300);
        if (st !== mine) return;
        busy = false;
        if (st.over) return finish();
        say('you', null);
        say('officer', st.cur.q, true);
        renderQuestion();
        if (had) document.querySelector('.dg-ans').focus({ preventScroll: true });   // the buttons are new: the keyboard stays on the answers
        startTimer();
    }

    const SHAPES = { strict: 'rect', chatty: 'circle', tired: 'oval', rookie: 'hex' };
    /** A passport stamp: colour of the city, shape of the officer, so each city × officer pair is its own stamp. */
    function stampEl(key, fresh) {
        const [city, officer] = key.split('|'), c = D.CITIES[city], o = D.OFFICERS[officer];
        if (!c || !o) return null;
        const NS = 'http://www.w3.org/2000/svg', i = L(), svg = document.createElementNS(NS, 'svg');
        const add = (tag, at, text) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text) e.textContent = text; svg.appendChild(e); return e; };
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('class', 'dg-stampimg' + (fresh ? ' fresh' : ''));
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', c.name[i] + ' · ' + o.name[i]);
        let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
        svg.style.setProperty('--tilt', ((h % 25) - 12) + 'deg');
        const ln = { fill: 'none', stroke: c.color, 'stroke-width': 3 };
        const shape = SHAPES[officer];
        if (shape === 'rect') { add('rect', Object.assign({ x: 6, y: 18, width: 88, height: 64, rx: 4 }, ln)); add('rect', Object.assign({ x: 11, y: 23, width: 78, height: 54, rx: 2 }, ln, { 'stroke-width': 1.5 })); }
        else if (shape === 'circle') { add('circle', Object.assign({ cx: 50, cy: 50, r: 44 }, ln)); add('circle', Object.assign({ cx: 50, cy: 50, r: 37 }, ln, { 'stroke-width': 1.5, 'stroke-dasharray': '3 3' })); }
        else if (shape === 'oval') { add('ellipse', Object.assign({ cx: 50, cy: 50, rx: 46, ry: 34 }, ln)); add('ellipse', Object.assign({ cx: 50, cy: 50, rx: 40, ry: 28 }, ln, { 'stroke-width': 1.5 })); }
        else { add('polygon', Object.assign({ points: '50,5 89,27 89,73 50,95 11,73 11,27' }, ln)); add('polygon', Object.assign({ points: '50,13 82,31 82,69 50,87 18,69 18,31' }, ln, { 'stroke-width': 1.5 })); }
        const name = c.name[i].toUpperCase();
        add('text', { x: 50, y: 46, 'text-anchor': 'middle', fill: c.color, 'font-size': name.length > 9 ? 9 : 11, 'font-weight': 700 }, name);
        add('text', { x: 50, y: 60, 'text-anchor': 'middle', fill: c.color, 'font-size': 8 }, t('stamp_word'));
        add('text', { x: 50, y: 71, 'text-anchor': 'middle', fill: c.color, 'font-size': 6 }, '★ ' + o.name[0].split(' ')[1].toUpperCase() + ' ★');
        return svg;
    }
    function renderPassport(fresh) {
        const box = $('dg-passport');
        box.hidden = mode !== 'career';
        if (box.hidden || !run) return;
        $('dg-pp-name').textContent = run.name;
        const page = $('dg-stamps');
        page.textContent = '';
        run.stamps.forEach((s, n) => { const e = stampEl(s.key, fresh && n === run.stamps.length - 1); if (e) page.appendChild(e); });
        const all = collection(), total = keys(D.CITIES).length * keys(D.OFFICERS).length;
        $('dg-coll').textContent = t('coll', { n: all.length, t: total });
        const coll = $('dg-collection');
        coll.textContent = '';
        all.forEach((k) => { const e = stampEl(k); if (e) coll.appendChild(e); });
    }

    function finish() {
        stopTimer();
        const ok = st.admitted, sc = score(st);
        $('dg-answers').textContent = ''; $('dg-docs').textContent = '';
        $('dg-pocket').hidden = true;
        $('dg-xray').hidden = true;
        say('officer', ok ? D.REACT.admitted : D.REACT.denied);
        $('dg-score').textContent = String(sc);
        // a trip is closed once (finish runs again on a language change)
        if (ended !== st) {
            ended = st;
            let rec = false, fresh = false;
            const bk = mode === 'daily' ? 'dogana_daily_' + today() : 'dogana_best_' + level;
            if (sc > best()) { store.set(bk, String(sc)); rec = true; }
            if (mode === 'career' && run) {
                const stamp = endTrip(run, st);
                if (stamp) {
                    const all = collection();
                    if (!all.includes(stamp.key)) { all.push(stamp.key); store.set('dogana_stamps', JSON.stringify(all)); fresh = true; }
                }
                keepRun();
                if (run.over && run.stamps.length > (parseInt(store.get('dogana_bestrun'), 10) || 0)) store.set('dogana_bestrun', String(run.stamps.length));
                renderPassport(!!stamp);
            }
            st.rec = rec; st.fresh = fresh;
        }
        $('dg-best').textContent = best() ? String(best()) : '—';
        const stamp = $('dg-stamp');
        stamp.textContent = t(ok ? 'stamp_ok' : 'stamp_no');
        stamp.className = 'dg-stamp ' + (ok ? 'ok' : 'no');
        let msg = t(ok ? 'end_ok' : 'end_no', { m: st.meter, s: sc }) + (st.rec && sc ? ' ' + t('record') : '');
        let again = t('again');
        if (mode === 'career' && run) {
            const bestRun = parseInt(store.get('dogana_bestrun'), 10) || 0;
            if (ok && !run.over) msg += ' ' + t('run_ok', { n: run.trip, t: RUN });
            if (run.over) msg += ' ' + t('run_end', { n: run.stamps.length, b: bestRun });
            if (st.fresh) msg += ' ' + t('run_new_stamp');
            again = run.over ? t('run_new') : t('run_next', { n: run.trip + 1, t: RUN });
            $('dg-trip').textContent = run.trip + '/' + RUN;
        }
        if (mode === 'daily') again = t('try_again');
        $('dg-endline').textContent = msg;
        $('dg-again').textContent = again;
        $('dg-card').hidden = false;
        $('dg-end').hidden = false;
        $('dg-again').focus();
    }

    function newGame(fresh) {
        stopTimer();
        busy = false;
        if (mode === 'career') {
            if (fresh === true || !run || run.over) run = newRun();
            keepRun();
            st = nextTrip(run, level, Math.random);
        } else if (mode === 'daily') st = daily(today(), level);
        else st = newRound(level, Math.random, lastId);
        lastId = st.s.id;
        shown = { officer: null, you: null };
        say('officer', null); say('you', null);
        officerName();
        setMeter(st.meter);
        $('dg-score').textContent = '—';
        $('dg-best').textContent = best() ? String(best()) : '—';
        $('dg-step').textContent = '—';
        $('dg-tripbox').hidden = mode !== 'career';
        if (run) $('dg-trip').textContent = (run.trip + 1) + '/' + RUN;
        $('dg-daily').hidden = mode !== 'daily';
        $('dg-daily').textContent = t('daily_line', { d: today() });
        $('dg-end').hidden = true;
        $('dg-pocket').hidden = true;
        $('dg-xray').hidden = true;
        $('dg-answers').textContent = '';
        const card = $('dg-card');
        card.hidden = false;
        card.dataset.phase = 'brief';
        $('dg-go').hidden = false;
        $('dg-hidden').hidden = true;
        renderCard();
        renderPassport(false);
    }
    /** The meter, the desk and the answers on one screen: they come after the buttons and the score. */
    const toMeter = () => $('dg-track').parentNode.scrollIntoView();
    function go() {
        const card = $('dg-card');
        card.dataset.phase = 'play';
        $('dg-go').hidden = true;
        if (!LEVELS[level].card) { card.hidden = true; $('dg-hidden').hidden = false; }
        $('dg-pocket').hidden = false;
        say('officer', st.cur.q, true);
        renderQuestion();
        startTimer();
        const first = document.querySelector('.dg-ans');
        if (first) first.focus({ preventScroll: true });
        toMeter();
    }

    /** 1-4 answer, D jumps to the documents. */
    function onKey(e) {
        if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (!st || st.over || busy || $('dg-card').dataset.phase === 'brief') return;
        const n = parseInt(e.key, 10);
        const ans = document.querySelectorAll('.dg-ans');
        if (n >= 1 && n <= ans.length) { e.preventDefault(); ans[n - 1].click(); }
        else if (e.key === 'd' || e.key === 'D') { const d = document.querySelector('.dg-docbtn'); if (d) { e.preventDefault(); d.focus(); } }
    }

    function init() {
        const pressed = (sel, attr, val) => document.querySelectorAll(sel).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset[attr] === val)));
        pressed('[data-level]', 'level', level);
        pressed('[data-mode]', 'mode', mode);
        document.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
            level = b.dataset.level;
            store.set('dogana_level', level);
            pressed('[data-level]', 'level', level);
            newGame();
        }));
        document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
            mode = b.dataset.mode;
            store.set('dogana_mode', mode);
            pressed('[data-mode]', 'mode', mode);
            newGame(true);
        }));
        const sb = $('dg-subs');
        sb.setAttribute('aria-pressed', String(subs));
        sb.addEventListener('click', () => {
            subs = !subs;
            store.set('dogana_subs', subs ? '1' : '0');
            sb.setAttribute('aria-pressed', String(subs));
            redraw();
        });
        $('dg-new').addEventListener('click', () => newGame(true));
        $('dg-again').addEventListener('click', () => { newGame(); toMeter(); $('dg-go').focus({ preventScroll: true }); });
        $('dg-go').addEventListener('click', go);
        $('dg-track').addEventListener('animationend', () => $('dg-track').classList.remove('shake'));
        document.addEventListener('keydown', onKey);
        root.addEventListener('vb-lang', redraw);
        run = oldRun();
        newGame();
    }
    function redraw() {
        if (!st) return;
        renderCard();
        officerName();
        renderPassport(false);
        $('dg-daily').textContent = t('daily_line', { d: today() });
        officerLine(shown.officer, false);
        line($('dg-you'), shown.you);
        if (!st.over) renderQuestion();
        else finish();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
