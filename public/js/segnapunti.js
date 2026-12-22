// js/segnapunti.js — score keeper for card games (pages/segnapunti.html): Scopa, Scopone, Briscola, Burraco, Uno.
// First the rules (pure, tested in tests/segnapunti.test.js), then the page. The match stays on this phone (localStorage), nothing is sent.
(function (root) {
    'use strict';
    // sides: how many players or teams; targets: the score that ends the match (for Briscola: hands won)
    const GAMES = {
        scopa: { sides: [2, 3], targets: [11, 16, 21], target: 11 },
        scopone: { sides: [2], targets: [11, 16, 21], target: 21 },
        briscola: { sides: [2, 3], targets: [1, 2, 3, 5], target: 2 },
        burraco: { sides: [2], targets: [1005, 1505, 2005], target: 2005 },
        uno: { sides: [2, 3, 4, 5, 6, 7, 8, 9, 10], targets: [200, 300, 500], target: 500 },
    };
    const NONE = -1;
    const isScopa = (g) => g === 'scopa' || g === 'scopone';
    const zeros = (n) => new Array(n).fill(0);

    /** An empty hand. null = not answered yet; NONE = "nobody" (a tie on cards, coins or primiera). */
    function newHand(game, n) {
        if (isScopa(game)) return { carte: null, denari: null, settebello: null, primiera: null, scope: zeros(n), napola: NONE, napolaN: 3, rebello: NONE };
        if (game === 'briscola') return { pts: new Array(n).fill(null) };
        if (game === 'burraco') return { puliti: zeros(n), semi: zeros(n), sporchi: zeros(n), chiude: NONE, senzaPozzetto: zeros(n), tavolo: zeros(n), mano: zeros(n) };
        return { win: null, pts: 0 };
    }

    /** Why the hand cannot be saved yet (a text key), or null. */
    function problem(game, hand) {
        if (isScopa(game)) {
            if (['carte', 'denari', 'settebello', 'primiera'].some((k) => hand[k] === null)) return 'p_missing';
            // the napola runs ace, two, three... of coins: from seven cards up it holds the settebello, from six it holds most of the coins
            if (hand.napola !== NONE && hand.napolaN >= 7 && hand.settebello !== hand.napola) return 'p_napola';
            if (hand.napola !== NONE && hand.napolaN >= 6 && hand.denari !== hand.napola) return 'p_napola';
            return null;
        }
        if (game === 'briscola') {
            if (hand.pts.some((p) => p === null || !Number.isInteger(p) || p < 0)) return 'p_missing';
            return hand.pts.reduce((a, b) => a + b, 0) === 120 ? null : 'p_120';
        }
        if (game === 'burraco') return [...hand.tavolo, ...hand.mano].every((p) => Number.isInteger(p) && p >= 0 && p % 5 === 0) ? null : 'p_five';
        if (hand.win === null) return 'p_winner';
        return Number.isInteger(hand.pts) && hand.pts >= 0 ? null : 'p_missing';
    }

    /** Points of one hand, one number per side. */
    function points(game, hand, n) {
        const out = zeros(n);
        if (isScopa(game)) {
            for (const k of ['carte', 'denari', 'settebello', 'primiera', 'rebello']) if (hand[k] !== null && hand[k] !== NONE) out[hand[k]] += 1;
            if (hand.napola !== NONE) out[hand.napola] += hand.napolaN;
            hand.scope.forEach((s, i) => { out[i] += s; });
        } else if (game === 'briscola') {
            const max = Math.max(...hand.pts);
            if (hand.pts.filter((p) => p === max).length === 1) out[hand.pts.indexOf(max)] = 1;   // 60-60: nobody
        } else if (game === 'burraco') {
            for (let i = 0; i < n; i++) {
                out[i] = 200 * hand.puliti[i] + 150 * hand.semi[i] + 100 * hand.sporchi[i] + (hand.chiude === i ? 100 : 0) - (hand.senzaPozzetto[i] ? 100 : 0) + hand.tavolo[i] - hand.mano[i];
            }
        } else if (hand.win !== null) out[hand.win] = hand.pts;
        return out;
    }

    function totals(m) {
        return m.hands.reduce((sum, hand) => points(m.game, hand, m.names.length).map((p, i) => p + sum[i]), zeros(m.names.length));
    }
    /** Who has won: at or over the target and alone in front (level = one more hand). -1 = nobody yet. */
    function winner(m) {
        const t = totals(m), max = Math.max(...t);
        return max >= m.target && t.filter((x) => x === max).length === 1 ? t.indexOf(max) : -1;
    }

    const api = { GAMES, NONE, newHand, problem, points, totals, winner };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    VBI18N.add('it', {
        title: 'Segnapunti per Scopa, Scopone, Briscola, Burraco e Uno — Talvera', desc: 'Segnapunti gratis per Scopa, Scopone, Briscola, Burraco e Uno: tocchi chi ha fatto i punti e fa i conti lui. Funziona anche senza internet, senza account.',
        h1: 'Segnapunti', back: '← Giochi', step_back: '← Indietro', which: 'A cosa giocate?', resume: 'Continua', lost: 'La partita in corso verrà cancellata.',
        scopa: 'Scopa', scopone: 'Scopone', briscola: 'Briscola', burraco: 'Burraco', uno: 'Uno',
        d_scopa: 'in 2 o 3, o a coppie', d_scopone: '4 giocatori a coppie', d_briscola: 'in 2 o 3, o a coppie', d_burraco: 'in 2, o a coppie', d_uno: 'da 2 a 10 giocatori',
        us: 'Noi', them: 'Voi', player: 'Giocatore {n}', who: 'Chi gioca?', name_n: 'Nome {n}', how_many: 'Quanti giocatori o squadre?', fewer: 'Uno in meno', more: 'Uno in più',
        target: 'Si vince a', target_briscola: 'Si vince con', hands_1: '1 mano', hands_n: '{n} mani', start: 'Inizia', variants: 'Varianti', v_napola: 'Napola (asso, due, tre di denari)', v_rebello: 'Re bello (re di denari)',
        add: 'Segna la mano', to_go: 'mancano {n}', wins: 'Vittoria: {name}!', again: 'Rivincita', other: 'Altro gioco', hand: 'Mano', fix: 'Tocca una mano per correggerla.', fix_n: 'Correggi la mano {n}', tie: 'Pari al traguardo: si gioca un’altra mano.',
        hand_n: 'Mano {n}', save: 'Salva', del: 'Elimina questa mano', nobody: 'Nessuno', carte: 'Carte (più di tutti)', denari: 'Denari (più di tutti)', settebello: 'Settebello', primiera: 'Primiera', scope: 'Scope',
        napola: 'Napola', napola_n: 'Carte della napola', rebello: 'Re bello', br_hint: 'Punti presi da ciascuno: in tutto sono 120.',
        puliti: 'Burrachi puliti (200)', semi: 'Semipuliti (150)', sporchi: 'Sporchi (100)', chiude: 'Chi ha chiuso (+100)', senza: 'Pozzetto non preso (−100)', yes: 'Sì', no: 'No', tavolo: 'Punti delle carte calate', mano: 'Punti rimasti in mano',
        uno_win: 'Chi ha finito le carte?', uno_pts: 'Punti delle carte rimaste agli altri', uno_add: 'Aggiungi le carte una a una', clear: 'Azzera',
        p_missing: 'Completa tutte le voci.', p_napola: 'Con quella napola, denari e settebello sono della stessa squadra.', p_120: 'Il totale deve fare 120: ora fa {n}.', p_five: 'Nel burraco i punti sono multipli di 5.', p_winner: 'Scegli chi ha finito le carte.',
    });
    VBI18N.add('en', {
        back: '← Games', step_back: '← Back', which: 'What are you playing?', resume: 'Continue', lost: 'The match in progress will be deleted.',
        scopa: 'Scopa', scopone: 'Scopone', briscola: 'Briscola', burraco: 'Burraco', uno: 'Uno',
        d_scopa: '2 or 3 players, or pairs', d_scopone: '4 players in pairs', d_briscola: '2 or 3 players, or pairs', d_burraco: '2 players, or pairs', d_uno: '2 to 10 players',
        us: 'Us', them: 'Them', player: 'Player {n}', who: 'Who is playing?', name_n: 'Name {n}', how_many: 'How many players or teams?', fewer: 'One less', more: 'One more',
        target: 'Play to', target_briscola: 'Win with', hands_1: '1 hand', hands_n: '{n} hands', start: 'Start', variants: 'Variants', v_napola: 'Napola (ace, two, three of coins)', v_rebello: 'Re bello (king of coins)',
        add: 'Score the hand', to_go: '{n} to go', wins: 'Winner: {name}!', again: 'Rematch', other: 'Another game', hand: 'Hand', fix: 'Tap a hand to correct it.', fix_n: 'Correct hand {n}', tie: 'Level at the finish: play one more hand.',
        hand_n: 'Hand {n}', save: 'Save', del: 'Delete this hand', nobody: 'Nobody', carte: 'Most cards', denari: 'Most coins', settebello: 'Settebello (seven of coins)', primiera: 'Primiera', scope: 'Scopas (sweeps)',
        napola: 'Napola', napola_n: 'Cards in the napola', rebello: 'Re bello', br_hint: 'Points taken by each side: 120 in all.',
        puliti: 'Clean burracos (200)', semi: 'Semi-clean (150)', sporchi: 'Dirty (100)', chiude: 'Who went out (+100)', senza: 'Pot not taken (−100)', yes: 'Yes', no: 'No', tavolo: 'Points of the cards on the table', mano: 'Points left in hand',
        uno_win: 'Who ran out of cards?', uno_pts: 'Points of the cards the others still hold', uno_add: 'Add the cards one by one', clear: 'Clear',
        p_missing: 'Fill in every line.', p_napola: 'With that napola, coins and settebello belong to the same side.', p_120: 'The total must be 120: now it is {n}.', p_five: 'In Burraco points are multiples of 5.', p_winner: 'Choose who ran out of cards.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const app = document.getElementById('sp-app'), back = document.getElementById('sp-back');
        if (!app) return;
        const t = (k, v) => VBLang.t(k, v), KEY = 'vb_segnapunti';
        const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
        let match = read(KEY);
        if (!match || !GAMES[match.game] || !Array.isArray(match.hands) || !Array.isArray(match.names)) match = null;
        const save = () => { try { localStorage.setItem(KEY, JSON.stringify(match)); } catch (e) { /* private mode */ } };
        let screen = match ? 'play' : 'pick', setup = null, form = null, at = 0;   // at = which hand is being written

        function h(tag, attrs, ...kids) {
            const el = document.createElement(tag);
            for (const [k, v] of Object.entries(attrs || {})) {
                if (v === null || v === undefined || v === false) continue;
                if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
                else if (k === 'value') el.value = v;
                else el.setAttribute(k, v === true ? '' : String(v));
            }
            el.append(...kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
            return el;
        }
        const go = (s) => { screen = s; draw(); window.scrollTo(0, 0); const title = app.querySelector('h2'); title.tabIndex = -1; title.focus({ preventScroll: true }); };
        const btn = (label, onclick, cls, more) => h('button', { type: 'button', class: cls, onclick, ...more }, label);
        /** A choice as one strip. options: [value, label] */
        const strip = (label, options, value, set) => h('div', { class: 'ar-bar', role: 'group', 'aria-label': label },
            options.map(([v, text]) => btn(text, () => { set(v); draw(); }, null, { 'aria-pressed': String(v === value) })));
        const stepper = (label, value, min, max, set) => h('div', { class: 'sp-step', role: 'group', 'aria-label': label },
            btn('−', () => { set(value - 1); draw(); }, null, { disabled: value <= min, 'aria-label': `${label}: ${t('fewer')}` }), h('output', null, String(value)),
            btn('+', () => { set(value + 1); draw(); }, null, { disabled: value >= max, 'aria-label': `${label}: ${t('more')}` }));
        const line = (label, control) => h('div', { class: 'sp-line' }, h('span', { class: 'sp-label' }, label), control);

        // ---------- which game ----------
        function pickView() {
            return [match ? btn([h('b', null, `${t('resume')}: ${t(match.game)}`), h('span', null, match.names.map((n, i) => `${n} ${totals(match)[i]}`).join(' · '))], () => go('play'), 'sp-game sp-main') : null,
                h('h2', null, t('which')),
                h('div', { class: 'sp-games' }, Object.keys(GAMES).map((g) => btn([h('b', null, t(g)), h('span', null, t('d_' + g))], () => {
                    setup = { game: g, names: names(g, g === 'uno' ? 4 : 2), target: GAMES[g].target, napola: false, rebello: false };
                    go('setup');
                }, 'sp-game')))];
        }
        /** Suggested names: the players of the last party game on this phone, otherwise Us / Them or Player 1, 2, 3. */
        function names(game, n) {
            if (n === 2 && game !== 'uno') return [t('us'), t('them')];
            const last = read('party_names') || [];
            return Array.from({ length: n }, (_, i) => String(last[i] || t('player', { n: i + 1 })));
        }

        // ---------- who plays, and to how many ----------
        function setupView() {
            const G = GAMES[setup.game], n = setup.names.length;
            const target = (x) => (setup.game === 'briscola' ? t(x === 1 ? 'hands_1' : 'hands_n', { n: x }) : String(x));
            return [h('h2', null, t(setup.game)),
                G.sides.length > 1 ? line(t('how_many'), stepper(t('how_many'), n, G.sides[0], G.sides[G.sides.length - 1], (v) => {
                    const fresh = names(setup.game, v);
                    setup.names = setup.game !== 'uno' && (n === 2 || v === 2) ? fresh : fresh.map((x, i) => setup.names[i] || x);
                })) : null,
                h('fieldset', { class: 'sp-names' }, h('legend', null, t('who')), setup.names.map((name, i) =>
                    h('input', { type: 'text', maxlength: 20, autocomplete: 'off', value: name, 'aria-label': t('name_n', { n: i + 1 }), onfocus: (e) => e.target.select(), oninput: (e) => { setup.names[i] = e.target.value; } }))),
                line(t(setup.game === 'briscola' ? 'target_briscola' : 'target'), strip(t('target'), G.targets.map((x) => [x, target(x)]), setup.target, (v) => { setup.target = v; })),
                isScopa(setup.game) ? h('fieldset', { class: 'sp-names' }, h('legend', null, t('variants')), ['napola', 'rebello'].map((k) =>
                    h('label', { class: 'sp-check' }, h('input', { type: 'checkbox', checked: setup[k], onchange: (e) => { setup[k] = e.target.checked; } }), t('v_' + k)))) : null,
                match && match.hands.length && winner(match) < 0 ? h('p', { class: 'ar-help' }, t('lost')) : null,
                btn(t('start'), () => {
                    match = { ...setup, names: setup.names.map((x, i) => x.trim() || t('player', { n: i + 1 })), hands: [] };
                    save(); go('play');
                }, 'sp-big')];
        }

        // ---------- the score ----------
        const open = (i) => { at = i; form = match.hands[i] ? JSON.parse(JSON.stringify(match.hands[i])) : newHand(match.game, match.names.length); go('hand'); };
        function playView() {
            const sum = totals(match), w = winner(match), top = Math.max(...sum);
            return [h('h2', { class: 'sp-title' }, t(match.game)),
                h('div', { class: 'sp-board' }, match.names.map((n, i) => h('div', { class: 'sp-side' + (w === i || (w < 0 && top > 0 && sum[i] === top) ? ' lead' : '') },
                    h('span', { class: 'sp-name' }, n), h('strong', null, String(sum[i])), h('small', null, w < 0 && sum[i] < match.target ? t('to_go', { n: match.target - sum[i] }) : ' ')))),
                w >= 0 ? h('div', { class: 'ar-msg', role: 'status' }, t('wins', { name: match.names[w] })) : (top >= match.target ? h('div', { class: 'ar-msg', role: 'status' }, t('tie')) : null),
                w >= 0 ? h('div', { class: 'ar-end' }, btn(t('again'), () => { match.hands = []; save(); go('play'); }, 'ar-end-main'), btn(t('other'), () => go('pick')))
                    : btn(t('add'), () => open(match.hands.length), 'sp-big'),
                match.hands.length ? [h('div', { class: 'sp-table' }, h('table', null,
                    h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('hand')), match.names.map((n) => h('th', { scope: 'col' }, n)))),
                    h('tbody', null, match.hands.map((hand, i) => h('tr', { onclick: () => open(i) },
                        h('th', { scope: 'row' }, btn(String(i + 1), (e) => { e.stopPropagation(); open(i); }, null, { 'aria-label': t('fix_n', { n: i + 1 }) })),
                        points(match.game, hand, match.names.length).map((p, k) => h('td', null, match.game === 'briscola' ? String(hand.pts[k]) : (p > 0 ? '+' + p : String(p)))))).reverse()))),
                h('p', { class: 'ar-help' }, t('fix'))] : null];
        }

        // ---------- one hand ----------
        function handView() {
            const g = match.game, names = match.names, n = names.length;
            const sides = names.map((x, i) => [i, x]), orNobody = [...sides, [NONE, t('nobody')]];
            const who = (k, opts, label = k) => line(t(label), strip(t(label), opts, form[k], (v) => { form[k] = v; }));
            const each = (label, cell) => h('div', { class: 'sp-each' }, h('span', { class: 'sp-label' }, label), h('div', { class: 'sp-cols' }, names.map((x, i) => h('div', null, h('small', null, x), cell(i, `${label}, ${x}`)))));
            const count = (k, max, label = k) => each(t(label), (i, l) => stepper(l, form[k][i], 0, max, (v) => { form[k][i] = v; }));
            const num = (k, i, label, after) => h('input', { type: 'number', inputmode: 'numeric', min: 0, step: g === 'burraco' ? 5 : 1, 'aria-label': label, value: form[k][i] === null || (g === 'burraco' && !form[k][i]) ? '' : form[k][i], placeholder: '0', oninput: (e) => { form[k][i] = e.target.value === '' ? (g === 'briscola' ? null : 0) : Number(e.target.value); if (after) after(i); check(); } });
            let body;
            if (isScopa(g)) {
                body = [who('carte', orNobody), who('denari', orNobody), who('settebello', sides), who('primiera', orNobody), count('scope', 20),
                    match.napola ? [who('napola', orNobody), form.napola !== NONE ? line(t('napola_n'), stepper(t('napola_n'), form.napolaN, 3, 10, (v) => { form.napolaN = v; })) : null] : null,
                    match.rebello ? who('rebello', orNobody) : null];
            } else if (g === 'briscola') {
                const other = (i) => {   // two sides: the second number is what is left of 120
                    if (n !== 2) return;
                    const p = form.pts[i], left = p === null || p < 0 || p > 120 ? null : 120 - p;
                    form.pts[1 - i] = left; app.querySelectorAll('.sp-cols input')[1 - i].value = left === null ? '' : left;
                };
                body = each(t('br_hint'), (i, l) => num('pts', i, l, other));
            } else if (g === 'burraco') {
                body = [count('puliti', 12), count('semi', 12), count('sporchi', 12), who('chiude', orNobody),
                    each(t('senza'), (i, l) => strip(l, [[0, t('no')], [1, t('yes')]], form.senzaPozzetto[i], (v) => { form.senzaPozzetto[i] = v; })),
                    each(t('tavolo'), (i, l) => num('tavolo', i, l)), each(t('mano'), (i, l) => num('mano', i, l))];
            } else {
                const add = (x) => btn('+' + x, () => { form.pts = (Number(form.pts) || 0) + x; draw(); });
                body = [h('p', { class: 'sp-label' }, t('uno_win')),
                    h('div', { class: 'sp-who', role: 'group', 'aria-label': t('uno_win') }, names.map((x, i) => btn(x, () => { form.win = i; draw(); }, null, { 'aria-pressed': String(form.win === i) }))),
                    line(t('uno_pts'), h('input', { type: 'number', inputmode: 'numeric', min: 0, id: 'sp-uno', 'aria-label': t('uno_pts'), value: form.pts || '', placeholder: '0', oninput: (e) => { form.pts = Number(e.target.value); check(); } })),
                    h('p', { class: 'sp-label' }, t('uno_add')), h('div', { class: 'sp-cards' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 20, 50].map(add), btn(t('clear'), () => { form.pts = 0; draw(); }))];
            }
            const ok = btn(t('save'), () => { match.hands[at] = form; save(); go('play'); }, 'sp-big', { id: 'sp-save' });
            return [h('h2', null, t('hand_n', { n: at + 1 })), h('div', { class: 'sp-form' }, body), h('div', { class: 'sp-foot' }, h('p', { id: 'sp-sum', role: 'status' }), ok),
                match.hands[at] ? btn(t('del'), () => { match.hands.splice(at, 1); save(); go('play'); }, 'sp-del') : null];
        }
        /** The line above Save: what the hand is worth, or what is missing. */
        function check() {
            const why = problem(match.game, form), p = points(match.game, form, match.names.length);
            document.getElementById('sp-save').disabled = !!why;
            document.getElementById('sp-sum').textContent = why ? t(why, { n: Array.isArray(form.pts) ? form.pts.reduce((a, b) => a + (b || 0), 0) : 0 }) : match.names.map((n, i) => `${n} ${p[i] > 0 ? '+' : ''}${p[i]}`).filter((x, i) => p.length < 4 || p[i]).join('  ·  ');
        }

        function draw() {
            const controls = () => [...app.querySelectorAll('button, input')], focused = controls().indexOf(document.activeElement);
            app.replaceChildren(...[({ pick: pickView, setup: setupView, play: playView, hand: handView }[screen])()].flat(Infinity).filter(Boolean));
            if (screen === 'hand') check();
            if (focused >= 0 && controls()[focused]) controls()[focused].focus({ preventScroll: true });   // the keyboard stays where it was
            back.textContent = t(screen === 'pick' ? 'back' : 'step_back');
            sync();
        }
        const stepBack = () => go({ setup: 'pick', play: 'pick', hand: 'play' }[screen]);
        const sync = VBBack(() => screen !== 'pick', stepBack);
        back.addEventListener('click', (e) => { if (screen !== 'pick') { e.preventDefault(); stepBack(); } });
        window.addEventListener('vb-lang', draw);
        draw();
    });
})(typeof window !== 'undefined' ? window : globalThis);
