// js/strumenti/battitura.js — "I know you by how you type": a keystroke-dynamics demo of pages/strumenti.php.
// The visitor types a fixed phrase a few times; the page learns the rhythm (how long each key is held, how long between keys)
// and then says whether a new attempt is the same person, or which saved profile it looks like.
// Everything stays in this browser: timings are never sent to the server, profiles live in localStorage only.
// Pure maths in `api` (tested in tests/strumenti-battitura.test.js): scaled Manhattan distance, threshold from the enrolment spread.
(function () {
    'use strict';
    const PHRASES = { it: 'il gatto nero dorme sul divano', en: 'the quick brown fox jumps over' };
    const MAX_MS = 1500;      // a longer pause (thinking, distracted) is clipped so it cannot swamp the score
    const FLOOR_MS = 10;      // smallest spread per feature: below this a perfectly regular key would make every attempt look "far"
    const MIN_SAMPLES = 3;
    const MIN_THRESHOLD = 1.5;

    // events: [{k: '<char>', down: ms, up: ms}] in keydown order. Returns the feature vector
    // [hold of each key..., keydown->next keydown..., keyup->next keydown...], or null when the keys are not exactly the phrase (typo, backspace, paste).
    function extract(events, phrase) {
        if (!Array.isArray(events) || events.length !== phrase.length) return null;
        for (let i = 0; i < events.length; i++) {
            const e = events[i];
            if (!e || e.k !== phrase[i] || !Number.isFinite(e.down) || !Number.isFinite(e.up) || e.up < e.down) return null;
        }
        const clip = (v) => Math.max(-MAX_MS, Math.min(MAX_MS, v));
        const hold = events.map((e) => clip(e.up - e.down));
        const dd = [], ud = [];
        for (let i = 0; i < events.length - 1; i++) {
            dd.push(clip(events[i + 1].down - events[i].down));
            ud.push(clip(events[i + 1].down - events[i].up));   // negative when the next key is pressed before this one is released
        }
        return hold.concat(dd, ud);
    }

    const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    function stats(samples) {
        const mean = samples[0].map((_, i) => avg(samples.map((s) => s[i])));
        const mad = mean.map((m, i) => Math.max(FLOOR_MS, avg(samples.map((s) => Math.abs(s[i] - m)))));
        return { mean, mad };
    }
    // per-feature scaled deviation |x - mean| / mean absolute deviation
    const deviations = (st, v) => v.map((x, i) => Math.abs(x - st.mean[i]) / st.mad[i]);
    // scaled Manhattan distance, averaged over the features so phrases of any length give numbers of the same size (about 1 = typical own attempt)
    const distance = (st, v) => avg(deviations(st, v));

    // samples: feature vectors of the same phrase. The threshold comes from the samples themselves: each one is scored
    // against a profile made of the others (leave-one-out), and the limit is their mean + 2 standard deviations.
    function buildProfile(samples) {
        if (!Array.isArray(samples) || samples.length < MIN_SAMPLES || samples.some((s) => !Array.isArray(s) || s.length !== samples[0].length)) return null;
        const st = stats(samples);
        const loo = samples.map((s, i) => distance(stats(samples.filter((_, j) => j !== i)), s));
        const m = avg(loo), sd = Math.sqrt(avg(loo.map((x) => (x - m) ** 2)));
        return { mean: st.mean, mad: st.mad, threshold: Math.max(MIN_THRESHOLD, m + 2 * sd), n: samples.length, loo };
    }

    // 50% exactly at the threshold, close to 100% well below it, close to 0% well above it
    const likeness = (d, thr) => 1 / (1 + (d / thr) ** 4);
    function verify(profile, v) {
        const d = distance(profile, v);
        const p = likeness(d, profile.threshold);
        const accepted = d <= profile.threshold;
        return { distance: d, threshold: profile.threshold, accepted, confidence: accepted ? p : 1 - p };
    }
    // profiles: [{name, profile}]. Ranks them by distance relative to each one's own threshold; best is null when no profile accepts.
    function identify(profiles, v) {
        const ranking = profiles.map(({ name, profile }) => {
            const r = verify(profile, v);
            return { name, distance: r.distance, threshold: r.threshold, ratio: r.distance / r.threshold, accepted: r.accepted };
        }).sort((a, b) => a.ratio - b.ratio);
        return { ranking, best: ranking.length && ranking[0].accepted ? ranking[0].name : null };
    }
    // how much each key contributed: its hold plus the gap that led to it (for the chart)
    function perKey(profile, v, n) {
        const dev = deviations(profile, v);
        return Array.from({ length: n }, (_, i) => (i === 0 ? dev[0] : (dev[i] + dev[n + i - 1] + dev[2 * n - 1 + i - 1]) / 3));
    }

    const api = { PHRASES, MIN_SAMPLES, extract, buildProfile, distance, verify, identify, perKey };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-battitura');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const L = (en, itText) => (it ? itText : en);
    const PHRASE = PHRASES[it ? 'it' : 'en'];
    const N = PHRASE.length;
    const SAMPLES = 6;
    const STORE = 'vb_battitura_v1';
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const pct = (x) => Math.round(x * 100) + '%';
    const fmt = (x) => x.toFixed(2).replace('.', it ? ',' : '.');

    // ---- storage: {profiles: [{name, phrase, touch, samples: [[...]]}]}; any failure (private mode) just means nothing is remembered
    function load() {
        try { const d = JSON.parse(localStorage.getItem(STORE) || '{}'); return Array.isArray(d.profiles) ? d.profiles.filter((p) => p && typeof p.name === 'string' && Array.isArray(p.samples)) : []; }
        catch (e) { return []; }
    }
    function save() {
        try { if (profiles.length) localStorage.setItem(STORE, JSON.stringify({ profiles })); else localStorage.removeItem(STORE); return true; }
        catch (e) { return false; }
    }
    let profiles = load();
    const usable = () => profiles.filter((p) => p.phrase === PHRASE).map((p) => ({ name: p.name, touch: !!p.touch, profile: buildProfile(p.samples) })).filter((p) => p.profile);

    // ---- one typing box: records keydown/keyup times, reports a finished attempt to onDone(events, touch, text)
    function typingBox(onDone) {
        const shown = el('div', { className: 'kb-phrase', ariaHidden: 'true' }, [...PHRASE].map((c) => el('span', { textContent: c === ' ' ? ' ' : c })));
        const input = el('input', { type: 'text', className: 'input kb-input', autocomplete: 'off', spellcheck: false, ariaLabel: L('Type the phrase: ', 'Scrivi la frase: ') + PHRASE });
        input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off');
        let events = [], open = new Map(), touch = false, done = false, prevLen = 0;
        const reset = () => { events = []; open = new Map(); touch = false; done = false; prevLen = 0; input.value = ''; paint(); };
        function paint() {
            const v = input.value;
            [...shown.children].forEach((s, i) => { s.className = i < v.length ? (v[i] === PHRASE[i] ? 'ok' : 'bad') : (i === v.length ? 'next' : ''); });
        }
        function maybeFinish() {
            if (done || input.value.length < N || open.size) return;
            done = true;
            const text = input.value, ev = events, t = touch;
            setTimeout(() => { onDone(ev, t, text); reset(); }, 120);
        }
        input.addEventListener('keydown', (e) => {
            if (e.isComposing || e.key === 'Unidentified' || e.key === 'Process' || e.keyCode === 229) { touch = true; return; }
            if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'Enter') { e.preventDefault(); if (!done && input.value) { done = true; const ev = events, t = touch, text = input.value; onDone(ev, t, text); reset(); } return; }
            if (e.key.length !== 1 && e.key !== 'Backspace' && e.key !== 'Delete') return;   // Shift, arrows...
            if (touch) return;
            const rec = { k: e.key.length === 1 ? e.key : 'Backspace', down: e.timeStamp, up: NaN };
            events.push(rec); open.set(e.code || e.key, rec);
        });
        input.addEventListener('keyup', (e) => {
            const rec = open.get(e.code || e.key);
            if (rec) { rec.up = e.timeStamp; open.delete(e.code || e.key); }
            maybeFinish();
        });
        // phones: many touch keyboards send no usable key events, only "input". Then the time of each new letter is all we get (no hold time).
        input.addEventListener('input', (e) => {
            paint();
            const len = input.value.length, grew = len - prevLen;
            prevLen = len;
            if (grew > 1) events.push({ k: 'paste' });   // pasted or autocompleted in one go
            if (touch) {
                if (grew === 1) events.push({ k: input.value[len - 1], down: e.timeStamp, up: e.timeStamp });
                else if (grew < 1) events.push({ k: 'edit' });
                if (len >= N) maybeFinish();
            }
        });
        input.addEventListener('blur', () => { if (!done && input.value) reset(); });
        paint();
        return { node: el('div', { className: 'kb-box' }, [shown, input]), input, reset };
    }

    // ---- chart: a "piano roll" of profile vs attempt, plus how far off each key was
    const SVGNS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs, text) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
    function timeline(v) {
        const holds = v.slice(0, N), gaps = v.slice(N, 2 * N - 1);
        const starts = [0]; for (let i = 0; i < N - 1; i++) starts.push(starts[i] + Math.max(0, gaps[i]));
        return starts.map((s, i) => [s, s + Math.max(0, holds[i])]);
    }
    function chart(profile, v) {
        const a = timeline(profile.mean), b = timeline(v);
        const total = Math.max(a[N - 1][1], b[N - 1][1]) || 1;
        const W = 760, left = 104, right = 10, x = (t) => left + (t / total) * (W - left - right);
        const H = 190, svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'kb-chart', role: 'img', 'aria-label': L('Rhythm of the profile compared with the attempt, key by key', 'Ritmo del profilo confrontato con il tentativo, tasto per tasto') });
        const row = (y, label, bars, cls) => {
            svg.append(svgEl('text', { x: 0, y: y + 13, class: 'kb-lab' }, label));
            bars.forEach(([s, e], i) => {
                svg.append(svgEl('rect', { x: x(s).toFixed(1), y, width: Math.max(1.5, x(e) - x(s)).toFixed(1), height: 18, rx: 2, class: cls }));
                if (PHRASE[i] !== ' ') svg.append(svgEl('text', { x: (x(s) + 1).toFixed(1), y: y + 32, class: 'kb-key' }, PHRASE[i]));
            });
        };
        row(10, L('profile', 'profilo'), a, 'kb-a');
        row(60, L('attempt', 'tentativo'), b, 'kb-b');
        const dev = perKey(profile, v, N), slot = (W - left - right) / N, base = 175;
        svg.append(svgEl('text', { x: 0, y: base - 12, class: 'kb-lab' }, L('how far off', 'quanto diverso')));
        dev.forEach((d, i) => {
            const h = Math.min(60, d * 15);
            svg.append(svgEl('rect', { x: (left + i * slot + 1).toFixed(1), y: (base - h).toFixed(1), width: Math.max(2, slot - 2).toFixed(1), height: Math.max(1, h).toFixed(1), class: d < 1.5 ? 'kb-d0' : d < 3 ? 'kb-d1' : 'kb-d2' }));
            if (PHRASE[i] !== ' ') svg.append(svgEl('text', { x: (left + i * slot + slot / 2).toFixed(1), y: base + 13, class: 'kb-key', 'text-anchor': 'middle' }, PHRASE[i]));
        });
        svg.append(svgEl('text', { x: W - right, y: 110, class: 'kb-lab', 'text-anchor': 'end' }, `${(total / 1000).toFixed(1)} s`));
        return el('div', { className: 'kb-scroll' }, [svg]);
    }

    // ---- page
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    root.append(el('p', { className: 'kb-privacy' }, [L('Everything stays in your browser: the timings are never sent to the server and nothing is saved on vector-box. Profiles are kept only on this device (localStorage) until you delete them.', 'Tutto resta nel tuo browser: i tempi non vengono mai inviati al server e su vector-box non si salva nulla. I profili restano solo su questo dispositivo (localStorage) finché non li cancelli.')]));
    if (coarse) root.append(el('p', { className: 'kb-warn' }, [L('You seem to be on a touch screen. Phone keyboards often do not report when a key is released, so the page can only use the gaps between letters: it works, but it is much less reliable than on a real keyboard.', 'Sembra che tu sia su uno schermo touch. Le tastiere dei telefoni spesso non dicono quando un tasto viene rilasciato, quindi la pagina può usare solo le pause tra le lettere: funziona, ma è molto meno affidabile che con una tastiera vera.')]));

    // 1. enrolment
    const nameIn = el('input', { type: 'text', className: 'input', maxLength: 20, value: profiles.some((p) => p.name === L('Me', 'Io')) ? '' : L('Me', 'Io'), placeholder: L('Profile name, e.g. Me, Friend', 'Nome del profilo, es. Io, Amico'), ariaLabel: L('Profile name', 'Nome del profilo') });
    const startBtn = el('button', { type: 'button', className: 'btn', textContent: L('Start', 'Inizia') });
    const enrolMsg = el('p', { className: 'kb-msg', ariaLive: 'polite' });
    const dots = el('div', { className: 'kb-dots', ariaHidden: 'true' });
    let enrol = null;   // {name, samples, touch}
    const enrolBox = typingBox((events, touch, text) => {
        if (!enrol) return;
        const v = text === PHRASE ? extract(events, PHRASE) : null;
        if (!v) { say(enrolMsg, L('Typo or correction: that one does not count, type it again.', 'Errore o correzione: questo non vale, riscrivila.'), 'bad'); return; }
        enrol.samples.push(v); enrol.touch = enrol.touch || touch;
        drawDots();
        if (enrol.samples.length < SAMPLES) { say(enrolMsg, L(`Good. ${SAMPLES - enrol.samples.length} more.`, `Bene. Ancora ${SAMPLES - enrol.samples.length}.`), ''); return; }
        profiles = profiles.filter((p) => !(p.name === enrol.name && p.phrase === PHRASE));
        profiles.push({ name: enrol.name, phrase: PHRASE, touch: enrol.touch, samples: enrol.samples });
        const stored = save();
        const prof = buildProfile(enrol.samples);
        say(enrolMsg, L(`Profile "${enrol.name}" ready. Your own attempts were at distance ${fmt(avg(prof.loo))} on average, so the limit is ${fmt(prof.threshold)}.`, `Profilo "${enrol.name}" pronto. I tuoi tentativi erano in media a distanza ${fmt(avg(prof.loo))}, quindi il limite è ${fmt(prof.threshold)}.`) + (stored ? '' : ' ' + L('(This browser does not let the page save it: it is lost on reload.)', '(Questo browser non permette di salvarlo: si perde ricaricando la pagina.)')), 'good');
        enrol = null; enrolArea.hidden = true; nameIn.value = ''; refresh();
    });
    const enrolArea = el('div', { hidden: true }, [dots, enrolBox.node]);
    function drawDots() { dots.replaceChildren(...Array.from({ length: SAMPLES }, (_, i) => el('span', { className: i < enrol.samples.length ? 'on' : '' }))); }
    function say(node, text, cls) { node.textContent = text; node.className = 'kb-msg' + (cls ? ' ' + cls : ''); }
    startBtn.addEventListener('click', () => {
        const name = nameIn.value.trim().slice(0, 20);
        if (!name) { say(enrolMsg, L('Give the profile a name first.', 'Prima dai un nome al profilo.'), 'bad'); nameIn.focus(); return; }
        enrol = { name, samples: [], touch: false };
        drawDots(); enrolArea.hidden = false; enrolBox.reset();
        say(enrolMsg, L(`Type the phrase ${SAMPLES} times, at your normal speed. A typo or a correction just means that sample is typed again.`, `Scrivi la frase ${SAMPLES} volte, alla tua velocità normale. Se sbagli o correggi, quel campione si riscrive.`), '');
        enrolBox.input.focus();
    });
    root.append(el('section', { className: 'kb-step' }, [
        el('h3', { textContent: L('1. Teach it your rhythm', '1. Insegnagli il tuo ritmo') }),
        el('div', { className: 'kb-row' }, [nameIn, startBtn]), enrolMsg, enrolArea,
    ]));

    // 2. test
    const who = el('select', { className: 'input', ariaLabel: L('Compare with', 'Confronta con') });
    const testMsg = el('p', { className: 'kb-msg', ariaLive: 'polite' });
    const verdict = el('div', { className: 'kb-verdict', ariaLive: 'polite' });
    const testBox = typingBox((events, touch, text) => {
        const list = usable();
        const v = text === PHRASE ? extract(events, PHRASE) : null;
        if (!v) { say(testMsg, L('Typo or correction: type it again from the start.', 'Errore o correzione: riscrivila da capo.'), 'bad'); return; }
        say(testMsg, '', '');
        const mixed = list.some((p) => p.touch !== touch);
        if (who.value === '*') {
            const r = identify(list, v);
            const top = r.ranking[0];
            const head = r.best ? L(`It looks like ${r.best}`, `Sembra ${r.best}`) : L('None of the saved profiles', 'Nessuno dei profili salvati');
            const rows = r.ranking.map((x) => el('li', {}, [el('strong', { textContent: x.name }), ` ${L('distance', 'distanza')} ${fmt(x.distance)} / ${L('limit', 'limite')} ${fmt(x.threshold)}` + (x.accepted ? ' ✓' : '')]));
            verdict.replaceChildren(el('p', { className: 'kb-big ' + (r.best ? 'yes' : 'no'), textContent: head }), el('ol', { className: 'kb-rank' }, rows), chart(list.find((p) => p.name === top.name).profile, v));
        } else {
            const p = list.find((x) => x.name === who.value);
            if (!p) return;
            const r = verify(p.profile, v);
            verdict.replaceChildren(
                el('p', { className: 'kb-big ' + (r.accepted ? 'yes' : 'no'), textContent: r.accepted ? L(`It's you, ${p.name}`, `Sei tu, ${p.name}`) : L(`That's not ${p.name}`, `Non sei ${p.name}`) }),
                el('p', { className: 'kb-score', textContent: `${L('confidence', 'sicurezza')} ${pct(r.confidence)} · ${L('distance', 'distanza')} ${fmt(r.distance)} · ${L('limit', 'limite')} ${fmt(r.threshold)}` }),
                chart(p.profile, v));
        }
        if (mixed) verdict.append(el('p', { className: 'kb-warn', textContent: L('Some profiles were made with a different kind of keyboard (touch vs physical): comparing them is not meaningful.', 'Alcuni profili sono stati creati con un altro tipo di tastiera (touch o fisica): il confronto non ha senso.') }));
        verdict.append(el('p', { className: 'hint', textContent: L('Top bars: when each key went down and how long it was held. Bottom: how unusual each key was compared with the profile (green = normal, red = very different).', 'Barre in alto: quando è stato premuto ogni tasto e per quanto. In basso: quanto ogni tasto era diverso dal profilo (verde = normale, rosso = molto diverso).') }));
    });
    const testArea = el('div', {}, [el('div', { className: 'kb-row' }, [who]), testBox.node, testMsg, verdict]);
    const testEmpty = el('p', { className: 'hint', textContent: L('Create at least one profile first.', 'Prima crea almeno un profilo.') });
    root.append(el('section', { className: 'kb-step' }, [
        el('h3', { textContent: L('2. Put it to the test', '2. Mettilo alla prova') }),
        el('p', { className: 'hint', textContent: L('Type the phrase again, or let a friend type it on the same keyboard. With two or more profiles, "Who is typing?" guesses who it is.', 'Riscrivi la frase, oppure falla scrivere a un amico sulla stessa tastiera. Con due o più profili, "Chi sta scrivendo?" prova a indovinare chi è.') }),
        testEmpty, testArea,
    ]));

    // 3. saved profiles
    const list = el('ul', { className: 'kb-list' });
    const wipe = el('button', { type: 'button', className: 'btn ghost danger small', textContent: L('Delete all my profiles', 'Cancella tutti i miei profili') });
    wipe.addEventListener('click', () => {
        if (wipe.dataset.sure !== '1') { wipe.dataset.sure = '1'; wipe.textContent = L('Sure? Click again', 'Sicuro? Clicca di nuovo'); setTimeout(() => { wipe.dataset.sure = ''; wipe.textContent = L('Delete all my profiles', 'Cancella tutti i miei profili'); }, 4000); return; }
        profiles = []; save(); wipe.dataset.sure = ''; wipe.textContent = L('Delete all my profiles', 'Cancella tutti i miei profili');
        verdict.replaceChildren(); refresh();
    });
    root.append(el('section', { className: 'kb-step' }, [el('h3', { textContent: L('Saved on this device', 'Salvati su questo dispositivo') }), list, wipe]));

    function refresh() {
        const ok = usable();
        testEmpty.hidden = ok.length > 0; testArea.hidden = ok.length === 0;
        const prev = who.value;
        who.replaceChildren(...ok.map((p) => el('option', { value: p.name, textContent: L('Is it ', 'È ') + p.name + '?' })));
        if (ok.length > 1) who.append(el('option', { value: '*', textContent: L('Who is typing?', 'Chi sta scrivendo?') }));
        if ([...who.options].some((o) => o.value === prev)) who.value = prev;
        list.replaceChildren(...profiles.map((p) => {
            const del = el('button', { type: 'button', className: 'btn ghost small', textContent: L('Delete', 'Elimina') });
            del.addEventListener('click', () => { profiles = profiles.filter((x) => x !== p); save(); refresh(); });
            const note = (p.phrase === PHRASE ? `${p.samples.length} ${L('samples', 'campioni')}` : L('other language phrase', 'frase dell\'altra lingua')) + (p.touch ? ' · touch' : '');
            return el('li', {}, [el('span', { className: 'kb-name', textContent: p.name }), el('span', { className: 'hint', textContent: note }), del]);
        }));
        if (!profiles.length) list.append(el('li', { className: 'hint', textContent: L('No profiles.', 'Nessun profilo.') }));
        wipe.hidden = !profiles.length;
    }
    refresh();

    // 4. explanation
    const sec = (title, text) => [el('h4', { textContent: title }), el('p', { textContent: text })];
    root.append(el('section', { className: 'kb-step kb-about' }, [
        el('h3', { textContent: L('What is going on', 'Cosa sta succedendo') }),
        ...sec(L('Keystroke dynamics', 'La dinamica di battitura'), L(`Everyone types with their own rhythm: how long you hold each key and how long you take to reach the next one depend on your hands, on habit and on the words. This is a behavioural biometric, like your handwriting. Here each attempt becomes ${3 * N - 2} numbers (${N} hold times and ${2 * N - 2} gaps); the profile keeps their average and their usual spread, and an attempt is scored by how many "usual spreads" it is away from the average, key by key (scaled Manhattan distance). The limit comes from your own samples: each one is compared with the others, and anything clearly further than that is "not you".`, `Ognuno scrive con il suo ritmo: quanto tieni premuto ogni tasto e quanto ci metti ad arrivare al successivo dipendono dalle mani, dall\'abitudine e dalle parole. È una biometria comportamentale, come la calligrafia. Qui ogni tentativo diventa ${3 * N - 2} numeri (${N} tempi di pressione e ${2 * N - 2} pause); il profilo ne tiene la media e lo scarto abituale, e un tentativo si misura in quanti "scarti abituali" è lontano dalla media, tasto per tasto (distanza di Manhattan scalata). Il limite viene dai tuoi stessi campioni: ognuno viene confrontato con gli altri, e quello che è chiaramente più lontano "non sei tu".`)),
        ...sec(L('Where it is used', 'Dove si usa'), L('Banks and payment services use it in the background to notice when an account is used by someone else, anti-fraud systems to tell humans from bots, and some online exam platforms to check that the same student is typing for the whole test.', 'Banche e servizi di pagamento la usano in sottofondo per accorgersi se un conto viene usato da qualcun altro, i sistemi antifrode per distinguere persone e bot, e alcune piattaforme di esami online per controllare che a scrivere sia sempre lo stesso studente.')),
        ...sec(L('Its limits', 'I suoi limiti'), L('Your rhythm changes when you are tired, in a hurry, injured or just distracted, and it changes a lot between a laptop, an external keyboard and a phone. A short phrase and six samples are very little: real systems watch much more text over a long time and still make mistakes, so they are used as one signal among many, never alone as a password.', 'Il tuo ritmo cambia quando sei stanco, di fretta, con un dito dolorante o solo distratto, e cambia molto tra portatile, tastiera esterna e telefono. Una frase corta e sei campioni sono pochissimo: i sistemi veri osservano molto più testo per molto tempo e sbagliano comunque, per questo si usano come un indizio tra tanti, mai da soli come password.')),
        ...sec(L('Privacy', 'Privacy'), L('Any website can measure these timings with a few lines of JavaScript, without asking and without cookies: deleting cookies or using private mode does not change how you type. This page keeps everything in your browser on purpose, but it shows why behaviour can identify you as well as a name.', 'Qualsiasi sito può misurare questi tempi con poche righe di JavaScript, senza chiedere e senza cookie: cancellare i cookie o usare la navigazione privata non cambia il modo in cui scrivi. Questa pagina tiene tutto nel browser apposta, ma mostra perché il comportamento può riconoscerti quanto un nome.')),
    ]));
})();
