// js/strumenti/integrali.js — "Integrals step by step": the solver (js/integrali.js) with its steps in words, the exercises read from a photo
// (api/foto_esercizio.php, only when it is turned on), and the lessons from zero with exercises made and judged here.
(function () {
    'use strict';
    const I = window.VBIntegrali, root = document.getElementById('tool-integrali');
    if (!I || !root) return;
    const it = document.documentElement.lang === 'it', { N, S, add, mul, pow, fn, div } = I.make, x = S('x');
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const p = (...kids) => el('p', {}, kids.map((k) => (typeof k === 'string' ? el('span', { textContent: k }) : k)));
    const btn = (textContent, onclick, className = 'btn small ghost') => el('button', { type: 'button', className, textContent, onclick });
    const KEY = 'vb_integrali'; let mem = {};
    try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* starts again */ }
    if (typeof mem.done !== 'object' || !mem.done) mem.done = {};
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* full */ } };
    const T = it ? {
        solve: 'Risolvi', learn: 'Impara da zero', f: 'Funzione', from: 'Da', to: 'A', opt: 'facoltativi', scan: 'Scansiona un esercizio', bad: { empty: 'Manca qualcosa.', sign: 'C’è un segno che non capisco.', open: 'Controlla le parentesi.', letter: 'Usa una sola lettera, la x.', zero: 'Qui si divide per zero.', limits: 'Controlla gli estremi: numeri come 0, 1/2, pi, e.' },
        no: 'Non trovo una primitiva. Alcune funzioni, come e^(−x²) o sin(x)/x, non ne hanno una che si possa scrivere; per altre servono regole che qui non ci sono.', none: 'Questo integrale non ha un valore: fra gli estremi la funzione non è definita o cresce senza fine.', about: 'circa', number: 'Valore calcolato con i numeri, senza formula:', result: 'Risultato', steps: 'Passaggi', graph: 'Il grafico', areaIs: 'L’area colorata sopra l’asse conta in più, quella sotto in meno.', v: 'Qui la variabile si chiama x.',
        k: { constant: 'Un numero da solo: la sua primitiva è il numero per x.', factor: 'Il numero che moltiplica si porta fuori.', sum: 'Una somma si integra un pezzo alla volta.', table: 'È nella tabella:', expand: 'Apro le parentesi e semplifico.', split: 'Divido la frazione in pezzi più semplici.', half: 'Uso le formule di bisezione: sin²x = (1 − cos 2x)/2 e cos²x = (1 + cos 2x)/2.', werner: 'Uso le formule di Werner: il prodotto diventa una somma.', tan2: 'Uso tan²x = 1/cos²x − 1.', longdiv: 'Il grado sopra non è più piccolo di quello sotto: faccio la divisione tra polinomi.', fractions: 'Scompongo il denominatore e divido in fratti semplici:', logq: 'Il denominatore ha due radici con la radice quadrata: esce un logaritmo.', arctanq: 'Il denominatore non si annulla mai (Δ < 0): esce un arcotangente.', square: 'Completo il quadrato e cambio variabile.' },
        sub1: 'Sostituzione. Chiamo', sub2: 'quindi', sub3: 'e l’integrale diventa', back: 'Rimetto la x al posto di', parts: 'Per parti: ∫ u·v′ dx = u·v − ∫ u′·v dx. Scelgo', then: 'e trovo', cyc: 'Per parti due volte: torna l’integrale di partenza, che chiamo I. Lo porto a sinistra e lo ricavo.', q: 'Completo il quadrato sotto:', logp: 'La parte con la x sopra dà il logaritmo:', arcp: 'Il resto dà:', end: 'Quindi',
        again: 'Come sopra:', def: 'Metto gli estremi nella primitiva: F(b) − F(a).',
        set: 'Leggere gli esercizi dalle foto', setHint: 'La foto viene mandata a Google Gemini, che la legge e può usarla per migliorare i suoi prodotti: inquadra solo l’esercizio, senza nomi o volti. Il sito non la conserva. I calcoli li fa questa pagina.', adult: 'Ho almeno 18 anni e voglio usarla', login: 'Per usare le foto entra nel tuo account.', reading: 'Leggo la foto…', found: 'Tocca un esercizio:', nothing: 'Non ho trovato integrali o equazioni. Avvicinati e tieni il foglio dritto e illuminato.', eq: 'Equazione',
        err: { ai_off: 'La lettura delle foto è spenta.', ai_day: 'Per oggi hai usato tutte le foto.', ai_busy: 'Troppe foto in questo momento: riprova fra un minuto.', bad_image: 'Questa immagine non si può leggere.', net: 'La lettura non risponde. Riprova fra poco.' }, photoSet: 'Impostazioni foto',
        check: 'Controlla', show: 'Mostra i passaggi', next: 'Un altro', yes: 'Giusto!', plusC: 'Ricorda sempre di aggiungere + c.', why: { derived: 'Hai fatto la derivata: qui serve la strada al contrario.', sign: 'Quasi: controlla il segno.', no: 'Non ancora. Prova a derivare quello che hai scritto: deve tornare la funzione di partenza.' }, factor: 'Quasi: derivando la tua risposta viene la funzione moltiplicata per', value: 'Non è questo il valore. Hai fatto F(b) − F(a)?', yours: 'La tua risposta', doneL: 'Lezione superata', left: 'risposte giuste per superare la lezione', lessons: 'Tutte le lezioni', nextL: 'Prossima lezione', rect: 'Rettangoli', ex: 'Esercizi', sumR: 'Somma dei rettangoli', real: 'Area vera', example: 'Esempio',
    } : {
        solve: 'Solve', learn: 'Learn from zero', f: 'Function', from: 'From', to: 'To', opt: 'optional', scan: 'Scan an exercise', bad: { empty: 'Something is missing.', sign: 'There is a sign I do not understand.', open: 'Check the brackets.', letter: 'Use one letter only, x.', zero: 'This divides by zero.', limits: 'Check the limits: numbers like 0, 1/2, pi, e.' },
        no: 'I cannot find an antiderivative. Some functions, like e^(−x²) or sin(x)/x, have none that can be written; others need rules that are not here.', none: 'This integral has no value: between the limits the function is not defined or grows without end.', about: 'about', number: 'Value worked out with numbers, without a formula:', result: 'Result', steps: 'Steps', graph: 'The graph', areaIs: 'The coloured area above the axis counts as plus, the one below as minus.', v: 'Here the variable is called x.',
        k: { constant: 'A number alone: its antiderivative is the number times x.', factor: 'The number in front goes outside.', sum: 'A sum is integrated one piece at a time.', table: 'It is in the table:', expand: 'I open the brackets and simplify.', split: 'I split the fraction into simpler pieces.', half: 'I use the half-angle formulas: sin²x = (1 − cos 2x)/2 and cos²x = (1 + cos 2x)/2.', werner: 'I use the product-to-sum formulas: the product becomes a sum.', tan2: 'I use tan²x = 1/cos²x − 1.', longdiv: 'The degree above is not smaller than the one below: I divide the polynomials.', fractions: 'I factor the denominator and split into partial fractions:', logq: 'The denominator has two roots with a square root: a logarithm comes out.', arctanq: 'The denominator is never zero (Δ < 0): an arctangent comes out.', square: 'I complete the square and change variable.' },
        sub1: 'Substitution. I call', sub2: 'so', sub3: 'and the integral becomes', back: 'I put x back in place of', parts: 'By parts: ∫ u·v′ dx = u·v − ∫ u′·v dx. I choose', then: 'and find', cyc: 'By parts twice: the first integral comes back, I call it I. I move it to the left and solve for it.', q: 'I complete the square below:', logp: 'The part with x on top gives the logarithm:', arcp: 'The rest gives:', end: 'So',
        again: 'As above:', def: 'I put the limits into the antiderivative: F(b) − F(a).',
        set: 'Read the exercises from photos', setHint: 'The photo is sent to Google Gemini, which reads it and may use it to improve its products: frame only the exercise, with no names or faces. The site does not keep it. This page does the calculations.', adult: 'I am at least 18 and I want to use it', login: 'To use photos, log in to your account.', reading: 'Reading the photo…', found: 'Tap an exercise:', nothing: 'I found no integrals or equations. Get closer and keep the sheet straight and well lit.', eq: 'Equation',
        err: { ai_off: 'The reading of photos is switched off.', ai_day: 'You have used all the photos for today.', ai_busy: 'Too many photos right now: try again in a minute.', bad_image: 'This picture cannot be read.', net: 'The reading does not answer. Try again in a moment.' }, photoSet: 'Photo settings',
        check: 'Check', show: 'Show the steps', next: 'Another one', yes: 'Right!', plusC: 'Always remember to add + c.', why: { derived: 'You found the derivative: here it is the other way round.', sign: 'Almost: check the sign.', no: 'Not yet. Derive what you wrote: it must give the function you started from.' }, factor: 'Almost: the derivative of your answer is the function multiplied by', value: 'This is not the value. Did you do F(b) − F(a)?', yours: 'Your answer', doneL: 'Lesson passed', left: 'right answers to pass the lesson', lessons: 'All the lessons', nextL: 'Next lesson', rect: 'Rectangles', ex: 'Exercises', sumR: 'Sum of the rectangles', real: 'Real area', example: 'Example',
    };
    const TABLE = { power: '∫ xⁿ dx = xⁿ⁺¹ / (n+1)', log: '∫ 1/x dx = ln|x|', exp: '∫ eˣ dx = eˣ', expa: '∫ aˣ dx = aˣ / ln a', sin: '∫ sin x dx = −cos x', cos: '∫ cos x dx = sin x', tan: '∫ tan x dx = −ln|cos x|', sec2: '∫ 1/cos²x dx = tan x', csc2: '∫ 1/sin²x dx = −cos x / sin x', sec: '∫ 1/cos x dx = ln|1/cos x + tan x|', csc: '∫ 1/sin x dx = ln|tan(x/2)|', arctan: '∫ 1/(1+x²) dx = arctan x', arcsin: '∫ 1/√(1−x²) dx = arcsin x', rootm: '∫ 1/√(a²−x²) dx = arcsin(x/a)', rootm2: '∫ √(a²−x²) dx = ½·x·√(a²−x²) + ½·a²·arcsin(x/a)', rootp: '∫ 1/√(x²±a²) dx = ln|x + √(x²±a²)|', rootp2: '∫ √(x²±a²) dx = ½·x·√(x²±a²) ± ½·a²·ln|x + √(x²±a²)|' };

    /* ---------- the steps in words ---------- */
    const eq = (...parts) => { const i = parts.indexOf('='); return el('div', { className: 'ig-eq', translate: false }, (i > 0 ? [parts.slice(0, i), parts.slice(i)] : [parts]).map((q) => I.math(q))); };   // a new line at the = when it does not fit
    const inline = (...parts) => { const m = I.math(parts); return el('span', { className: 'ig-in', translate: false }, [m]); };
    let seen = new Set();   // what this solution has already explained
    function step(n) {
        const li = el('li'), P = n.p, name = n.v + ':' + I.str(n.f), again = seen.has(name); seen.add(name);
        if (again && n.kids.length) { li.append(p(T.again), eq(I.make.I(n.f, n.v), '=', n.F)); return li; }
        const whole = I.make.I(n.f, n.v), kids = () => { if (n.kids.length) li.append(el('ol', { className: 'ig-steps' }, n.kids.map((k) => step(k)))); };
        const end = () => li.append(p(T.end), eq(whole, '=', n.F));
        if (n.k === 'table') li.append(p(T.k.table, el('span', { className: 'ig-rule', translate: false, textContent: TABLE[n.p.rule] })), eq(whole, '=', n.F));
        else if (n.k === 'constant') li.append(p(T.k.constant), eq(whole, '=', n.F));
        else if (n.k === 'subst') {
            li.append(...(P.square ? [p(T.k.square)] : []), p(T.sub1, inline(P.t, '=', P.u), T.sub2, inline('d' + P.t.v, '=', ...(I.str(P.du) === '1' ? [] : [P.du]), 'd' + n.v), T.sub3), eq(whole, '=', n.rhs)); kids();
            li.append(p(T.back, inline(P.t)), eq(whole, '=', n.F));
        } else if (n.k === 'parts') {
            li.append(p(T.parts, inline('u', '=', P.u, ',', 'v′', '=', P.dv), T.then, inline('u′', '=', P.du, ',', 'v', '=', P.V)));
            if (P.how && P.how.k !== 'table' && P.how.k !== 'constant') li.append(el('ol', { className: 'ig-steps' }, [step(P.how)]));
            li.append(eq(whole, '=', n.rhs)); kids(); end();
        } else if (n.k === 'cycle') li.append(p(T.cyc), eq('I', '=', P.one, '−', ...(I.str(P.k) === '−1' ? ['I'] : [{ t: '*I', c: mul(N(-1), P.k), i: { t: 's', v: 'I' } }])), eq('I', '=', n.F));
        else if (n.k === 'fractions') { li.append(p(T.k.fractions), eq(n.f, '=', P.sum)); kids(); end(); }
        else if (n.k === 'arctanq' || n.k === 'logq') {
            li.append(p(T.k[n.k])); if (P.sq) li.append(p(T.q), eq(P.q, '=', { t: '+', a: [mul(P.sq[0], pow({ t: '+', a: [x, P.sq[1]] }, N(2))), P.sq[2]] }));
            if (P.log && P.last) li.append(p(T.logp, inline(P.log)), p(T.arcp, inline(P.last)));
            li.append(eq(whole, '=', n.F));
        } else { li.append(p(T.k[n.k] || ''), eq(whole, '=', n.rhs)); if (n.k === 'factor' && n.kids[0].k === 'table') li.append(p(T.k.table, el('span', { className: 'ig-rule', translate: false, textContent: TABLE[n.kids[0].p.rule] }))); else kids(); end(); }
        return li;
    }

    /* ---------- the graph ---------- */
    const SVG = 'http://www.w3.org/2000/svg', sv = (tag, at) => { const n = document.createElementNS(SVG, tag); for (const k in at) n.setAttribute(k, at[k]); return n; };
    /** f (and g) between a and b, the area coloured; n = rectangles instead of the area */
    function graph(f, a, b, { n = 0, g = null } = {}) {
        const W = 640, H = 300, w = b - a || 1, l = a - w * 0.25, r = b + w * 0.25, F = (t) => I.num(f, t), G = (t) => (g ? I.num(g, t) : 0), xs = Array.from({ length: 321 }, (_, i) => l + (r - l) * i / 320);
        const ins = xs.filter((t) => t >= a && t <= b).flatMap((t) => [F(t), G(t)]).filter(Number.isFinite).sort((p1, q) => p1 - q), big = ins.length ? Math.max(Math.abs(ins[Math.floor(ins.length * 0.02)]), Math.abs(ins[Math.floor(ins.length * 0.98)])) : 1;
        const near = [...ins, 0].filter((y) => Math.abs(y) <= big * 1.5 + 1e-9); let lo = Math.min(...near), hi = Math.max(...near); if (hi - lo < 1e-9) hi = lo + 1; const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
        const X = (t) => (t - l) / (r - l) * W, Y = (y) => Math.max(-H, Math.min(2 * H, H - (y - lo) / (hi - lo) * H)), s = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', class: 'ig-graph' }), pt = (t, y) => `${X(t).toFixed(1)} ${Y(y).toFixed(1)}`;
        if (n) for (let i = 0; i < n; i++) { const t = a + w * i / n, y = F(t + w / n / 2); s.append(sv('rect', { x: X(t), y: Math.min(Y(y), Y(0)), width: X(t + w / n) - X(t), height: Math.abs(Y(y) - Y(0)), class: 'rect' })); }
        else { const mid = Array.from({ length: 201 }, (_, i) => a + w * i / 200).filter((t) => Number.isFinite(F(t)) && Number.isFinite(G(t))); if (mid.length) s.append(sv('path', { d: `M${mid.map((t) => pt(t, F(t))).join('L')}L${[...mid].reverse().map((t) => pt(t, G(t))).join('L')}Z`, class: 'area' })); }
        s.append(sv('path', { d: `M0 ${Y(0)}H${W}M${X(0)} 0V${H}`, class: 'axis' }));
        for (const [q, c] of [[g && G, 'line two'], [F, 'line']]) if (q) { let d = '', on = false, old = 0; for (const t of xs) { const y = q(t), ok = Number.isFinite(y) && !(on && Math.abs(Y(y) - Y(old)) > H * 1.2); d += ok ? (on ? 'L' : 'M') + pt(t, y) : ''; on = ok; old = y; } s.append(sv('path', { d, class: c })); }
        for (const t of [a, b]) { const tx = sv('text', { x: X(t), y: Math.min(H - 6, Y(0) + 20), 'text-anchor': 'middle' }); tx.textContent = String(+t.toFixed(2)); s.append(tx); }
        return s;
    }

    /* ---------- solving ---------- */
    const first = (s) => { seen = new Set(); return step(s); };
    const near = (v) => v.toLocaleString(document.documentElement.lang || 'en', { maximumFractionDigits: 6 });
    const errorOf = (e) => T.bad[e.message] || T.bad.sign;
    function answer(f, a, b) {
        const s = I.solve(f), out = [];
        if (a && b) {
            const d = I.definite(f, a, b, s), whole = { ...I.make.I(f, 'x'), a, b };
            out.push(d.kind === 'none' ? el('p', { className: 'bad', textContent: T.none }) : el('div', { className: 'ig-result' }, d.value ? [el('span', { textContent: T.result }), eq(d.value), ...(d.value.t === 'n' && d.value.d === 1 ? [] : [el('small', {}, [el('span', { textContent: T.about }), ' ' + near(d.about)])])] : [el('span', { textContent: T.number }), el('b', { textContent: '≈ ' + near(d.about) })]));
            const [q, r] = [I.num(a), I.num(b)].sort((m, n) => m - n); if (r > q) out.push(el('h3', { textContent: T.graph }), graph(f, q, r), p(T.areaIs));
            if (s) out.push(el('h3', { textContent: T.steps }), el('ol', { className: 'ig-steps top' }, [first(s), ...(d.value ? [el('li', {}, [p(T.def), eq(whole, '=', d.value)])] : [])]));
            return out;
        }
        if (!s) return [el('p', { className: 'bad', textContent: T.no })];
        return [el('div', { className: 'ig-result' }, [el('span', { textContent: T.result }), eq(s.F, '+', 'c')]), el('h3', { textContent: T.steps }), el('ol', { className: 'ig-steps top' }, [first(s)])];
    }
    const field = (ariaLabel, value, className = '') => el('input', { className: 'input ' + className, type: 'text', spellcheck: false, autocomplete: 'off', autocapitalize: 'none', ariaLabel, value });
    const inF = field(T.f, 'x^2*sin(x)', 'ig-f'), inA = field(T.from, ''), inB = field(T.to, ''), bad = el('p', { className: 'bad' }), view = el('div', { className: 'ig-view', translate: false }), out = el('div');
    bad.setAttribute('role', 'alert'); out.setAttribute('role', 'status');
    let wait = 0;
    function draw() {
        bad.textContent = ''; out.replaceChildren(); view.replaceChildren();
        if (!inF.value.trim()) return;
        let f, a = null, b = null, r;
        try { r = I.read(inF.value); f = I.parse(r.f, r.v); if (r.a && !inA.value) { inA.value = r.a; inB.value = r.b; } } catch (e) { bad.textContent = errorOf(e); return; }
        if (inA.value.trim() || inB.value.trim()) { try { a = I.parse(inA.value); b = I.parse(inB.value); if (!Number.isFinite(I.num(a, NaN)) || !Number.isFinite(I.num(b, NaN))) throw new Error(); } catch (e) { bad.textContent = T.bad.limits; return; } }
        view.append(I.math([{ ...I.make.I(f, 'x'), ...(a ? { a, b } : {}) }], true));
        if (r.v !== 'x') out.append(p(T.v));
        out.append(...answer(f, a, b));
    }
    const later = () => { clearTimeout(wait); wait = setTimeout(draw, 350); };
    for (const i of [inF, inA, inB]) i.addEventListener('input', later);
    const keysFor = (target, after) => el('div', { className: 'ig-keys' }, [['x²', '^2'], ['xⁿ', '^'], ['√', 'sqrt('], ['eˣ', 'e^('], ['ln', 'ln('], ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['π', 'pi'], ['/', '/'], ['(', '('], [')', ')']].map(([t, ins]) => { const b = btn(t, () => { const i = target(), at = i.selectionStart; i.setRangeText(ins, at, i.selectionEnd, 'end'); i.focus(); after(); }); b.translate = false; b.addEventListener('pointerdown', (e) => e.preventDefault()); return b; }));

    /* ---------- the photo ---------- */
    const photoSay = el('p', { className: 'hint' }), photoList = el('div', { className: 'ig-found' }), set = el('section', { className: 'ig-set', hidden: true });
    photoSay.setAttribute('role', 'status');
    const shot = el('input', { type: 'file', accept: 'image/*', className: 'im-file', ariaLabel: T.scan }); shot.setAttribute('capture', 'environment');
    const on = el('input', { type: 'checkbox', checked: !!mem.photo, onchange: () => { mem.photo = on.checked; keep(); } });
    set.append(el('h3', { textContent: T.set }), el('p', { className: 'hint', textContent: T.setHint }), el('label', { className: 'ig-check' }, [on, el('span', { textContent: T.adult })]));
    const scan = el('label', { className: 'btn ig-scan', onclick: (e) => { if (!mem.photo && e.target !== shot) { e.preventDefault(); set.hidden = false; on.focus(); } } }, [T.scan, shot]);
    shot.addEventListener('click', (e) => { if (!mem.photo) { e.preventDefault(); set.hidden = false; on.focus(); } });
    async function smaller(file) {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();   // drawn again: the place and the phone do not go with it
        return c.toDataURL('image/jpeg', 0.85).split(',')[1];
    }
    shot.addEventListener('change', async () => {
        const file = shot.files[0]; shot.value = ''; if (!file) return;
        photoList.replaceChildren(); photoSay.textContent = T.reading; scan.classList.add('busy'); set.hidden = true;
        try {
            let image; try { image = await smaller(file); } catch (e) { throw new Error('bad_image'); }
            const r = await fetch('../api/foto_esercizio.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image, adult: true }) });
            if (r.status === 401) throw new Error('login');
            const j = await r.json(); if (!j.success) throw new Error(j.code);
            const good = j.items.flatMap((q) => { if (q.kind === 'equation') return [q]; try { const g = I.parse(q.f), a = q.a && I.parse(q.a), b = q.b && I.parse(q.b); return [{ ...q, tree: { ...I.make.I(g, 'x'), ...(a && b ? { a, b } : {}) } }]; } catch (e) { return []; } });
            photoSay.textContent = good.length ? T.found : T.nothing;
            photoList.append(...good.map((q) => (q.kind === 'equation' ? el('a', { className: 'btn ghost', href: 'strumenti.php?tool=equazioni#' + encodeURIComponent(q.f) }, [el('span', { textContent: T.eq }), ' ', el('b', { textContent: q.f, translate: false })]) : (() => { const b = btn('', () => use(q), 'btn ghost'); b.append(I.math([q.tree])); b.translate = false; return b; })())));
            if (good.length === 1 && good[0].tree) use(good[0]);
        } catch (e) { photoSay.textContent = e.message === 'login' ? T.login : T.err[e.message] || T.err.net; }
        scan.classList.remove('busy');
    });
    function use(q) { inF.value = q.f; inA.value = q.a; inB.value = q.b; draw(); view.scrollIntoView({ block: 'nearest' }); }
    const solver = el('section', {}, [el('div', { className: 'ig-top' }, [scan, btn(T.photoSet, () => { set.hidden = !set.hidden; })]), set, photoSay, photoList,
        el('label', { className: 'md-field' }, [el('span', { textContent: T.f }), inF]), keysFor(() => inF, later), el('div', { className: 'ig-limits' }, [el('label', { className: 'md-field' }, [el('span', { textContent: T.from }), inA]), el('label', { className: 'md-field' }, [el('span', { textContent: T.to }), inB]), el('span', { className: 'hint', textContent: T.opt })]), bad, view, out]);

    /* ---------- the lessons ---------- */
    const any = (...l) => l[Math.floor(Math.random() * l.length)], int = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), n = (a, b) => N(int(a, b)), sg = () => N(any(1, -1)), P = I.parse;
    const xn = (k) => pow(x, N(k)), lin = () => add(mul(n(2, 5), x), n(1, 6));
    const EASY = [() => pow(I.make.E, x), () => fn('sin', x), () => fn('cos', x), () => pow(x, N(-1)), () => pow(fn('cos', x), N(-2)), () => P('1/(1+x^2)')];
    const FUN = [(u) => fn('sin', u), (u) => fn('cos', u), (u) => pow(I.make.E, u)];
    const SUBST = [() => any(...FUN)(lin()), () => pow(lin(), n(2, 6)), () => pow(lin(), N(-1)), () => mul(x, any(...FUN)(xn(2))), () => mul(n(2, 6), x, pow(add(xn(2), n(1, 5)), n(2, 5))), () => div(fn('ln', x), x), () => mul(pow(fn('sin', x), n(2, 4)), fn('cos', x)), () => div(x, add(xn(2), n(1, 9)))];
    const PARTS = [() => mul(x, any(...FUN)(x)), () => mul(x, any(...FUN)(mul(n(2, 4), x))), () => mul(n(2, 5), x, fn('ln', x)), () => fn('ln', x), () => mul(xn(2), any(...FUN)(x)), () => mul(xn(int(2, 4)), fn('ln', x))];
    const FRAC = [() => { const a = int(1, 5), b = int(1, 5); return div(N(1), mul(add(x, N(a)), add(x, N(-b)))); }, () => div(add(x, n(1, 5)), add(x, n(-4, -1))), () => div(N(1), add(xn(2), N(int(1, 4) ** 2))), () => { const a = int(1, 4); return div(add(mul(n(1, 4), x), n(1, 5)), add(xn(2), N(-a * a))); }];
    const POLY = () => add(mul(sg(), n(1, 6), xn(int(2, 4))), mul(sg(), n(1, 8), x), mul(sg(), n(1, 9)));
    const LESSONS = it ? [
        ['area', 'Che cos’è un integrale', ['Un integrale misura l’area fra il grafico di una funzione e l’asse x, da un punto a a un punto b.', 'Se il bordo è curvo, l’area non si trova con base per altezza. Allora la si riempie di rettangoli stretti e si sommano: più sono stretti, meno spazio resta fuori.', { w: 1 }, 'Il segno ∫ è una S allungata, di “somma”. In ∫ f(x) dx, f(x) è l’altezza di un rettangolo e dx la sua base, piccolissima.', 'Sotto l’asse l’altezza è negativa, quindi quell’area conta in meno.', 'Per i primi esercizi basta la geometria: un rettangolo è base per altezza, un triangolo la metà.'], () => { const b = n(2, 6); return any(() => [n(2, 6), N(0), b], () => [x, N(0), b], () => [mul(N(2), x), N(0), b])(); }],
        ['primitiva', 'La primitiva: la derivata al contrario', ['Per trovare le aree senza rettangoli serve un’idea: fare la derivata al contrario.', 'Una primitiva di f è una funzione F che, derivata, dà f. La derivata di x² è 2x, quindi una primitiva di 2x è x².', { e: '2x' }, 'Anche x² + 5 ha come derivata 2x: i numeri da soli spariscono derivando. Per questo si scrive sempre + c, che vuol dire “più un numero qualsiasi”.', 'Il controllo è sempre lo stesso, e vale per tutti gli integrali: deriva la tua risposta. Se torna la funzione di partenza, è giusta.'], () => [any(mul(N(2), x), mul(N(3), xn(2)), mul(N(4), xn(3)), n(2, 9), x, xn(2))]],
        ['potenze', 'Le potenze', ['Derivando una potenza l’esponente scende di 1. Per tornare indietro sale di 1, e si divide per il nuovo esponente: ∫ xⁿ dx = xⁿ⁺¹ / (n+1).', { e: 'x^3' }, 'Vale anche con esponenti negativi e frazioni. Prima riscrivi: 1/x² è x⁻², e √x è x^(1/2).', { e: '1/x^2' }, { e: 'sqrt(x)' }, 'C’è una sola eccezione: con n = −1 si dividerebbe per zero. L’integrale di 1/x è ln|x|.'], () => [any(xn(int(2, 7)), pow(x, N(-int(2, 5))), pow(x, N(1, 2)), pow(x, N(-1)), pow(x, N(1, 3)), pow(x, N(3, 2)))]],
        ['somme', 'Somme e numeri davanti', ['Due regole semplici: una somma si integra un pezzo alla volta, e un numero che moltiplica resta davanti.', { e: '3x^2 - 4x + 5' }, 'Attenzione: vale per i numeri, non per la x. E l’integrale di un prodotto non è il prodotto degli integrali: per quello servono altri metodi, più avanti.'], () => [POLY()]],
        ['tabella', 'Gli integrali da sapere', ['Alcuni integrali si leggono dalla tabella delle derivate, al contrario. Conviene impararli: tutti gli altri metodi servono a tornare a questi.', { t: ['power', 'log', 'exp', 'sin', 'cos', 'sec2', 'arctan', 'arcsin'] }, 'Il segno di seno e coseno è l’errore più comune. La derivata di cos x è −sin x, quindi la primitiva di sin x è −cos x.'], () => [add(mul(sg(), n(1, 5), any(...EASY)()), mul(sg(), n(2, 5), any(...EASY)()))]],
        ['definito', 'L’integrale con gli estremi', ['Quando ci sono gli estremi, il risultato è un numero: l’area. Si trova una primitiva F e si fa F(b) − F(a): prima l’estremo sopra, poi quello sotto.', { e: 'x^2', a: '0', b: '3' }, 'La + c qui non serve: si cancella nella sottrazione.', 'Se il risultato è negativo non è un errore: l’area sotto l’asse è più grande di quella sopra.', { e: 'x^2 - 4', a: '0', b: '2' }], () => any(() => [POLY(), n(0, 1), n(2, 3)], () => [fn('sin', x), N(0), I.make.PI], () => [fn('cos', x), N(0), P('pi/2')], () => [pow(I.make.E, x), N(0), N(1)], () => [mul(n(2, 5), pow(x, N(-1))), N(1), I.make.E])()],
        ['sostituzione', 'Sostituzione', ['Serve quando dentro una funzione ce n’è un’altra, e fuori si vede la sua derivata. È la regola della catena al contrario.', 'Chiama t la parte interna, scrivi dt = t′ dx, e cambia tutto da x a t. Alla fine rimetti la x.', { e: '2x*cos(x^2)' }, 'Se dentro c’è solo qualcosa come 3x + 1, la derivata è un numero: alla fine si divide per quel numero.', { e: 'e^(3x+1)' }, 'Se dopo il cambio resta una x da qualche parte, prova un’altra t.'], () => [any(...SUBST)()]],
        ['parti', 'Per parti', ['Serve per i prodotti di cose diverse, come x per eˣ. È la regola del prodotto al contrario: ∫ u·v′ dx = u·v − ∫ u′·v dx.', 'Scegli come u quello che derivando diventa più semplice, e come v′ quello che sai integrare. L’ordine giusto di solito è: prima i logaritmi, poi le potenze di x, poi seni, coseni ed esponenziali.', { e: 'x*e^x' }, 'Con ln x da solo si usa un trucco: è 1 per ln x, e v′ = 1.', { e: 'ln(x)' }, 'A volte bisogna farlo due volte, come con x² sin x.'], () => [any(...PARTS)()]],
        ['frazioni', 'Le frazioni di polinomi', ['Guarda prima i gradi. Se quello sopra non è più piccolo di quello sotto, fai la divisione.', { e: '(x^2+1)/(x-1)' }, 'Se sopra c’è la derivata di quello che c’è sotto, è un logaritmo.', { e: '2x/(x^2+5)' }, 'Se il denominatore si scompone, dividi in fratti semplici: ogni pezzo dà un logaritmo.', { e: '1/(x^2-1)' }, 'Se non si scompone (Δ < 0), esce un arcotangente.', { e: '1/(x^2+4)' }], () => [any(...FRAC)()]],
        ['curve', 'L’area fra due curve', ['L’area fra due grafici è l’integrale di quella sopra meno quella sotto.', 'Per gli estremi trova dove si incontrano: metti uguali le due funzioni e risolvi.', { c: ['2x', 'x^2', '0', '2'] }, 'Negli esercizi la differenza è già scritta: calcola l’integrale fra i due punti d’incontro.'], () => { const k = n(1, 5); return [add(mul(k, x), mul(N(-1), xn(2))), N(0), k]; }],
        ['metodo', 'Quale metodo uso?', ['Davanti a un integrale fatti queste domande, in ordine.', '1. È nella tabella, o ci arrivo aprendo le parentesi e dividendo la somma?', '2. C’è una funzione dentro un’altra, con la sua derivata fuori? Sostituzione.', '3. È un prodotto di cose diverse, o un logaritmo da solo? Per parti.', '4. È una frazione di polinomi? Divisione, logaritmo, fratti semplici o arcotangente.', '5. Ci sono potenze di seno e coseno? Se una è dispari, sostituzione; se sono pari, formule di bisezione.', { e: 'sin(x)^2' }, 'Qui gli esercizi sono mescolati: la parte difficile è scegliere.'], () => [any(POLY, any(...SUBST), any(...PARTS), any(...FRAC), () => pow(fn('sin', x), n(2, 3)))()]],
    ] : [
        ['area', 'What an integral is', ['An integral measures the area between the graph of a function and the x axis, from a point a to a point b.', 'When the edge is curved, base times height does not give the area. So it is filled with thin rectangles and they are added up: the thinner they are, the less is left out.', { w: 1 }, 'The sign ∫ is a long S, for “sum”. In ∫ f(x) dx, f(x) is the height of a rectangle and dx its base, very small.', 'Below the axis the height is negative, so that area counts as minus.', 'For the first exercises geometry is enough: a rectangle is base times height, a triangle is half of that.'], () => { const b = n(2, 6); return any(() => [n(2, 6), N(0), b], () => [x, N(0), b], () => [mul(N(2), x), N(0), b])(); }],
        ['primitiva', 'The antiderivative: the derivative backwards', ['To find areas without rectangles there is one idea: doing the derivative backwards.', 'An antiderivative of f is a function F whose derivative is f. The derivative of x² is 2x, so an antiderivative of 2x is x².', { e: '2x' }, 'x² + 5 also has the derivative 2x: numbers alone disappear. That is why one always writes + c, which means “plus any number”.', 'The check is always the same, and it works for every integral: derive your answer. If the first function comes back, it is right.'], () => [any(mul(N(2), x), mul(N(3), xn(2)), mul(N(4), xn(3)), n(2, 9), x, xn(2))]],
        ['potenze', 'Powers', ['Deriving a power, the exponent goes down by 1. Going back it goes up by 1, and one divides by the new exponent: ∫ xⁿ dx = xⁿ⁺¹ / (n+1).', { e: 'x^3' }, 'It works with negative exponents and fractions too. Rewrite first: 1/x² is x⁻², and √x is x^(1/2).', { e: '1/x^2' }, { e: 'sqrt(x)' }, 'There is only one exception: with n = −1 one would divide by zero. The integral of 1/x is ln|x|.'], () => [any(xn(int(2, 7)), pow(x, N(-int(2, 5))), pow(x, N(1, 2)), pow(x, N(-1)), pow(x, N(1, 3)), pow(x, N(3, 2)))]],
        ['somme', 'Sums and numbers in front', ['Two simple rules: a sum is integrated one piece at a time, and a number that multiplies stays in front.', { e: '3x^2 - 4x + 5' }, 'Careful: this is for numbers, not for x. And the integral of a product is not the product of the integrals: that takes other methods, further on.'], () => [POLY()]],
        ['tabella', 'The integrals to know', ['Some integrals are read from the table of derivatives, backwards. They are worth learning: all the other methods lead back to these.', { t: ['power', 'log', 'exp', 'sin', 'cos', 'sec2', 'arctan', 'arcsin'] }, 'The sign of sine and cosine is the most common mistake. The derivative of cos x is −sin x, so the antiderivative of sin x is −cos x.'], () => [add(mul(sg(), n(1, 5), any(...EASY)()), mul(sg(), n(2, 5), any(...EASY)()))]],
        ['definito', 'The integral with limits', ['When there are limits the result is a number: the area. Find an antiderivative F and do F(b) − F(a): first the upper limit, then the lower one.', { e: 'x^2', a: '0', b: '3' }, 'The + c is not needed here: it cancels out in the subtraction.', 'A negative result is not a mistake: the area below the axis is bigger than the one above.', { e: 'x^2 - 4', a: '0', b: '2' }], () => any(() => [POLY(), n(0, 1), n(2, 3)], () => [fn('sin', x), N(0), I.make.PI], () => [fn('cos', x), N(0), P('pi/2')], () => [pow(I.make.E, x), N(0), N(1)], () => [mul(n(2, 5), pow(x, N(-1))), N(1), I.make.E])()],
        ['sostituzione', 'Substitution', ['It is for a function inside another one, with its derivative outside. It is the chain rule backwards.', 'Call the inside part t, write dt = t′ dx, and change everything from x to t. At the end put x back.', { e: '2x*cos(x^2)' }, 'If inside there is only something like 3x + 1, the derivative is a number: at the end divide by that number.', { e: 'e^(3x+1)' }, 'If after the change an x is still left somewhere, try another t.'], () => [any(...SUBST)()]],
        ['parti', 'By parts', ['It is for products of different things, like x times eˣ. It is the product rule backwards: ∫ u·v′ dx = u·v − ∫ u′·v dx.', 'As u choose what gets simpler when derived, and as v′ what you can integrate. The right order is usually: logarithms first, then powers of x, then sines, cosines and exponentials.', { e: 'x*e^x' }, 'With ln x alone there is a trick: it is 1 times ln x, and v′ = 1.', { e: 'ln(x)' }, 'Sometimes it takes two rounds, as with x² sin x.'], () => [any(...PARTS)()]],
        ['frazioni', 'Fractions of polynomials', ['Look at the degrees first. If the one above is not smaller than the one below, divide.', { e: '(x^2+1)/(x-1)' }, 'If above there is the derivative of what is below, it is a logarithm.', { e: '2x/(x^2+5)' }, 'If the denominator can be factored, split into partial fractions: each piece gives a logarithm.', { e: '1/(x^2-1)' }, 'If it cannot (Δ < 0), an arctangent comes out.', { e: '1/(x^2+4)' }], () => [any(...FRAC)()]],
        ['curve', 'The area between two curves', ['The area between two graphs is the integral of the upper one minus the lower one.', 'For the limits find where they meet: put the two functions equal and solve.', { c: ['2x', 'x^2', '0', '2'] }, 'In the exercises the difference is already written: work out the integral between the two meeting points.'], () => { const k = n(1, 5); return [add(mul(k, x), mul(N(-1), xn(2))), N(0), k]; }],
        ['metodo', 'Which method do I use?', ['In front of an integral ask yourself these questions, in order.', '1. Is it in the table, or do I get there by opening the brackets and splitting the sum?', '2. Is there a function inside another one, with its derivative outside? Substitution.', '3. Is it a product of different things, or a logarithm alone? By parts.', '4. Is it a fraction of polynomials? Division, logarithm, partial fractions or arctangent.', '5. Are there powers of sine and cosine? If one is odd, substitution; if they are even, half-angle formulas.', { e: 'sin(x)^2' }, 'Here the exercises are mixed: the hard part is choosing.'], () => [any(POLY, any(...SUBST), any(...PARTS), any(...FRAC), () => pow(fn('sin', x), n(2, 3)))()]],
    ];
    const NEED = 5, learn = el('section', { hidden: true });
    function rectangles() {
        const f = P('4-x^2'), box = el('div'), slide = el('input', { type: 'range', min: 2, max: 60, value: 4, ariaLabel: T.rect }), say = el('p', { className: 'ig-count' });
        const go = () => { const k = +slide.value; let sum = 0; for (let i = 0; i < k; i++) sum += I.num(f, 2 * (i + 0.5) / k) * 2 / k; box.replaceChildren(graph(f, 0, 2, { n: k })); say.replaceChildren(el('span', { textContent: T.rect }), ` ${k} · `, el('span', { textContent: T.sumR }), ` ${near(+sum.toFixed(4))} · `, el('span', { textContent: T.real }), ` ${near(+(16 / 3).toFixed(4))}`); };
        slide.addEventListener('input', go); go();
        return el('div', { className: 'ig-widget' }, [box, slide, say]);
    }
    function block(b) {
        if (typeof b === 'string') return el('p', { textContent: b });
        if (b.w) return rectangles();
        if (b.t) return el('ul', { className: 'ig-table', translate: false }, b.t.map((k) => el('li', { textContent: TABLE[k] })));
        if (b.c) { const [f, g, a, c] = b.c.map((s) => P(s)), d = I.definite(add(f, mul(N(-1), g)), a, c); return el('div', { className: 'ig-ex' }, [graph(f, I.num(a), I.num(c), { g }), eq({ ...I.make.I({ t: '+', a: [f, mul(N(-1), g)] }, 'x'), a, b: c }, '=', d.value)]); }
        const f = P(b.e), a = b.a && P(b.a), c = b.b && P(b.b), d = a && I.definite(f, a, c), s = I.solve(f);
        return el('details', { className: 'ig-ex' }, [el('summary', {}, [el('span', { className: 'hint', textContent: T.example }), eq({ ...I.make.I(f, 'x'), ...(a ? { a, b: c } : {}) }, '=', ...(a ? [d.value] : [s.F, '+', 'c'])), el('span', { className: 'ig-more', textContent: T.show })]), el('ol', { className: 'ig-steps top' }, [first(s), ...(a ? [el('li', {}, [p(T.def), eq({ ...I.make.I(f, 'x'), a, b: c }, '=', d.value)])] : [])])]);
    }
    function exercise(id, make, passed) {
        const box = el('div', { className: 'ig-play' });
        (function round() {
            let f, a, b, s, d;
            for (let i = 0; i < 40; i++) { [f, a, b] = make(); s = I.solve(f); d = a && s ? I.definite(f, a, b, s) : null; if (s && (!a || d.value)) break; }
            const input = field(T.yours, ''), say = el('p', { className: 'ig-say' }), steps = el('div'), c = mem.done[id] || 0; say.setAttribute('role', 'status');
            let over = false;
            const judge = (e) => {
                e.preventDefault(); if (over) return;
                say.className = 'ig-say'; let g; try { g = P(input.value.replace(/\+\s*c\s*$/i, '')); } catch (err) { say.textContent = errorOf(err); return; }
                let r; if (a) { const v = I.num(g, NaN); r = { ok: Math.abs(v - d.about) < 1e-6 * (1 + Math.abs(d.about)) || (/[.,]/.test(input.value) && Math.abs(v - d.about) < 0.006), why: 'value' }; } else r = I.check(g, f);
                if (r.ok) { over = true; say.classList.add('ok'); say.replaceChildren(el('span', { textContent: T.yes }), ...(!a && !/\+\s*c\s*$/i.test(input.value) ? [' ', el('span', { textContent: T.plusC })] : [])); mem.done[id] = Math.min(NEED, (mem.done[id] || 0) + 1); keep(); count(); if (mem.done[id] === NEED) passed(); next.focus(); } else { say.classList.add('no'); say.replaceChildren(el('span', { textContent: r.why === 'factor' ? T.factor : r.why === 'value' ? T.value : T.why[r.why] }), ...(r.why === 'factor' ? [' ' + near(r.by)] : [])); }
            };
            const next = btn(T.next, round), left = el('p', { className: 'hint' }), count = () => { const q = mem.done[id] || 0; left.replaceChildren(q >= NEED ? el('b', { textContent: '✓ ' + T.doneL }) : el('span', {}, [`${q}/${NEED} `, el('span', { textContent: T.left })])); };
            const form = el('form', { onsubmit: judge }, [eq({ ...I.make.I(f, 'x'), ...(a ? { a, b } : {}) }, '=', '?'), keysFor(() => input, () => {}), el('div', { className: 'ig-answer' }, [input, el('button', { className: 'btn', textContent: T.check })]), say,
                el('div', { className: 'ig-top' }, [btn(T.show, () => { over = true; steps.replaceChildren(...answer(f, a, b).filter((q) => !(q instanceof SVGElement))); }), next]), left, steps]);
            box.replaceChildren(form); count(); if (c) input.focus({ preventScroll: true });
        })();
        return box;
    }
    function home() {
        learn.replaceChildren(el('ol', { className: 'ig-lessons' }, LESSONS.map(([id, name], i) => el('li', {}, [el('button', { type: 'button', onclick: () => lesson(i) }, [el('span', { textContent: name }), el('span', { className: 'hint', textContent: (mem.done[id] || 0) >= NEED ? '✓' : `${mem.done[id] || 0}/${NEED}` })])]))));
    }
    function lesson(i) {
        const [id, name, body, make] = LESSONS[i], after = el('p');
        const go = () => { if (LESSONS[i + 1]) after.replaceChildren(btn(T.nextL, () => lesson(i + 1), 'btn')); };
        learn.replaceChildren(el('div', { className: 'ig-top' }, [btn(T.lessons, home), ...(LESSONS[i + 1] ? [btn(T.nextL, () => lesson(i + 1))] : [])]), el('h2', { tabIndex: -1 }, [`${i + 1}. `, el('span', { textContent: name })]), ...body.map(block), el('h3', { textContent: T.ex }), exercise(id, make, go), after);
        learn.querySelector('h2').focus({ preventScroll: true }); tabs.scrollIntoView({ block: 'start' });
    }
    const tabs = el('div', { className: 'ig-tabs' }, [[T.solve, solver], [T.learn, learn]].map(([t, part]) => { const b = btn(t, () => { for (const q of [solver, learn]) q.hidden = q !== part; for (const q of tabs.children) q.setAttribute('aria-pressed', String(q === b)); if (part === learn) home(); }); b.setAttribute('aria-pressed', String(part === solver)); return b; }));
    root.append(tabs, solver, learn);
    if (location.hash === '#impara') tabs.children[1].click();
    draw();
})();
