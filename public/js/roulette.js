// js/roulette.js — European roulette with play chips (pages/roulette.html). The server draws and pays (api/roulette.php); here are the
// table, the wheel and the bets being placed. The list of the spots (no DOM) is at the top and can be tested from Node.
(function (root) {
    'use strict';
    const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
    const range = (a, b, step) => { const out = []; for (let n = a; n <= b; n += step || 1) out.push(n); return out; };
    const color = (n) => (n === 0 ? 'green' : RED.includes(n) ? 'red' : 'black');

    /** Every spot: id => {n: numbers, kind}. The same ids as rouletteSpots() in api/roulette_lib.php. */
    function spots() {
        const out = {};
        const add = (kind, n) => { out[n.join('-')] = { n, kind }; };
        range(0, 36).forEach((n) => add('full', [n]));
        [1, 2, 3].forEach((n) => add('split', [0, n]));
        add('street', [0, 1, 2]); add('street', [0, 2, 3]); add('corner', [0, 1, 2, 3]);
        range(1, 36).forEach((n) => {
            const right = n % 3 !== 0, below = n <= 33;
            if (right) add('split', [n, n + 1]);
            if (below) add('split', [n, n + 3]);
            if (right && below) add('corner', [n, n + 1, n + 3, n + 4]);
            if (n % 3 === 1) add('street', [n, n + 1, n + 2]);
            if (n % 3 === 1 && below) add('six', range(n, n + 5));
        });
        [1, 2, 3].forEach((i) => { out['col' + i] = { n: range(i, 36, 3), kind: 'col' }; out['doz' + i] = { n: range(i * 12 - 11, i * 12), kind: 'doz' }; });
        out.red = { n: RED, kind: 'red' };
        out.black = { n: range(1, 36).filter((n) => !RED.includes(n)), kind: 'black' };
        out.even = { n: range(2, 36, 2), kind: 'even' };
        out.odd = { n: range(1, 35, 2), kind: 'odd' };
        out.low = { n: range(1, 18), kind: 'low' };
        out.high = { n: range(19, 36), kind: 'high' };
        return out;
    }
    const SPOTS = spots();
    /** What a spot pays, "to 1" (the stake comes back too). */
    const odds = (id) => 36 / SPOTS[id].n.length - 1;

    /** Where an inside spot is on the number grid (3 columns, row 0 = the zero, rows 1-12): the chip at x, y and the area to tap, in cells. */
    function place(id) {
        const { n, kind } = SPOTS[id];
        const zero = n[0] === 0, first = n[zero && n.length > 1 ? 1 : 0];
        const col = (first - 1) % 3, row = Math.ceil(first / 3);
        const box = (x, y, w, h) => ({ x, y, w, h, l: x - w / 2, t: y - h / 2 });
        if (kind === 'full') return zero ? box(1.5, 0.5, 3, 1) : box(col + 0.5, row + 0.5, 1, 1);
        if (kind === 'split') return zero || n[1] - n[0] === 3 ? box(col + 0.5, zero ? 1 : row + 1, 0.6, 0.9) : box(col + 1, row + 0.5, 0.4, 0.9);
        if (kind === 'corner') return zero ? { ...box(0, 1, 0, 0), l: 0, t: 0.5, w: 0.6, h: 1 } : box(col + 1, row + 1, 0.8, 0.9);
        if (kind === 'street') return zero ? { ...box(col + 1, 1, 0, 0), l: col + 0.55, t: 0.15, w: 0.9, h: 0.85 } : { ...box(0, row + 0.5, 0, 0), l: 0, t: row, w: 3, h: 1 };
        return { ...box(0, row + 1, 0, 0), l: 0, t: row + 0.5, w: 3, h: 1 };   // six numbers: the line between two rows
    }

    const api = { RED, WHEEL, SPOTS, color, odds, place };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    VBI18N.add('en', {
        k_full: 'Number {n}', k_split: 'Split {n}', k_street: 'Street {n}', k_corner: 'Corner {n}', k_six: 'Six line {n}', k_col: 'Column {i}', k_doz: 'Dozen {n}',
        k_red: 'Red', k_black: 'Black', k_even: 'Even', k_odd: 'Odd', k_low: '1 to 18', k_high: '19 to 36',
        s_col: '2 to 1', s_doz: '{n}', s_even: 'EVEN', s_odd: 'ODD', s_low: '1–18', s_high: '19–36', s_red: 'RED', s_black: 'BLACK',
        spot: '{name}, pays {o} to 1', spot_on: '{name}, pays {o} to 1, {c} chips on it',
        c_red: 'red', c_black: 'black', c_green: 'green', refill: 'Free chips', refill_guest: 'Start again',
        m_start: 'Pick a chip and tap the table.', m_guest: 'You are trying it out: these chips last until you close the page.', m_spin: 'No more bets…',
        m_win: '{n} {c}. {p} chips come back to you: {w} more than you staked.', m_even: '{n} {c}. Your {p} chips come back: even.', m_part: '{n} {c}. {p} chips come back out of {s}: {w} lost.', m_lose: '{n} {c}. You lose {s} chips.',
        m_chips: 'Not enough chips.', m_limit: 'At most {spot} chips on one spot and {total} on the table.', m_retry: 'No answer from the server. Press Spin again: the same spin is never charged twice.',
        m_slow: 'Too fast: wait a moment.', m_err: 'The bet was not accepted. Reload the page.', m_broke: 'No chips left. The free ones come back tomorrow.', m_broke_now: 'No chips left: take the free ones.', m_refill: 'You have {n} chips again.',
    });
    VBI18N.add('it', {
        title: 'Roulette — Talvera · vector-box', desc: 'Roulette europea gratis nel browser, con un solo zero e fiches finte: pieno, cavallo, terzina, carré, sestina, colonne, dozzine e tutto il resto. Nessun denaro vero.',
        back: '← Giochi', h1: 'Roulette', chips: 'Fiches', stake: 'Puntata', last: 'Ultimi numeri', chip: 'Fiche da puntare', kind: 'Tipo di puntata', table: 'Tappeto: con le frecce ti sposti, con Invio punti',
        t_full: 'Pieno', t_split: 'Cavallo', t_street: 'Terzina', t_corner: 'Carré', t_six: 'Sestina', spin: 'Gira', again: 'Ripeti puntata', clear: 'Togli tutto',
        help: 'Fiches finte: non si comprano, non si vincono soldi. E il banco vince sempre, a lungo andare: ogni 100 fiches puntate ne tornano in media 97,30. Il 2,70% che manca è lo zero.',
        k_full: 'Numero {n}', k_split: 'Cavallo {n}', k_street: 'Terzina {n}', k_corner: 'Carré {n}', k_six: 'Sestina {n}', k_col: 'Colonna {i}', k_doz: 'Dozzina {n}',
        k_red: 'Rosso', k_black: 'Nero', k_even: 'Pari', k_odd: 'Dispari', k_low: 'Da 1 a 18', k_high: 'Da 19 a 36',
        s_col: '2 a 1', s_doz: '{n}', s_even: 'PARI', s_odd: 'DISP.', s_low: '1–18', s_high: '19–36', s_red: 'ROSSO', s_black: 'NERO',
        spot: '{name}, paga {o} a 1', spot_on: '{name}, paga {o} a 1, {c} fiches sopra',
        c_red: 'rosso', c_black: 'nero', c_green: 'verde', refill: 'Fiches gratis', refill_guest: 'Ricomincia',
        m_start: 'Scegli una fiche e tocca il tappeto.', m_guest: 'Stai giocando in prova: queste fiches durano finché non chiudi la pagina.', m_spin: 'Rien ne va plus…',
        m_win: '{n} {c}. Ti tornano {p} fiches: {w} più di quelle puntate.', m_even: '{n} {c}. Ti tornano le tue {p} fiches: pari.', m_part: '{n} {c}. Ti tornano {p} fiches su {s}: ne perdi {w}.', m_lose: '{n} {c}. Perdi {s} fiches.',
        m_chips: 'Non hai abbastanza fiches.', m_limit: 'Al massimo {spot} fiches su una casella e {total} sul tappeto.', m_retry: 'Il server non risponde. Premi ancora Gira: lo stesso giro non si paga mai due volte.',
        m_slow: 'Troppo veloce: aspetta un momento.', m_err: 'Puntata non accettata. Ricarica la pagina.', m_broke: 'Fiches finite. Quelle gratis tornano domani.', m_broke_now: 'Fiches finite: prendi quelle gratis.', m_refill: 'Hai di nuovo {n} fiches.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        const T = (k, v) => VBLang.t(k, v);
        const API = '/api/roulette.php', SVG = 'http://www.w3.org/2000/svg', TURN = 360 / WHEEL.length;
        const still = matchMedia('(prefers-reduced-motion: reduce)');
        let limits = { start: 1000, spot: 500, total: 2000 }, logged = false, canRefill = false, chips = 0, last = [];
        let bets = {}, before = null, chip = 10, kind = 'full', angle = 0, msg = null;
        let sent = null;      // the spin sent to the server ({play_id, bets}): kept until it answers, so a second try is the same spin
        let busy = true;      // loading, or the wheel is turning
        const staked = () => Object.values(bets).reduce((a, b) => a + b, 0);
        const say = (k, v) => { msg = [k, v || {}]; $('rl-msg').textContent = T(k, v); };
        const call = async (body) => {
            const r = await fetch(API, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
            return { status: r.status, j: await r.json() };
        };

        // ---------- the wheel ----------
        const rotor = $('rl-rotor'), ball = $('rl-ball');
        WHEEL.forEach((n, i) => {
            const at = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2); };
            const p = document.createElementNS(SVG, 'path'), t = document.createElementNS(SVG, 'text');
            p.setAttribute('d', `M${at((i - 0.5) * TURN, 96)}A96 96 0 0 1 ${at((i + 0.5) * TURN, 96)}L${at((i + 0.5) * TURN, 62)}A62 62 0 0 0 ${at((i - 0.5) * TURN, 62)}Z`);
            p.setAttribute('class', 'rl-' + color(n));
            t.setAttribute('transform', `rotate(${i * TURN}) translate(0 -84)`);
            t.textContent = n;
            rotor.append(p, t);
        });
        /** Turns the wheel until n is at the top, where the ball stops; resolves when it is still. */
        function turnTo(n) {
            const stop = -WHEEL.indexOf(n) * TURN;
            angle = still.matches ? stop : stop + 360 * (Math.round((angle - stop) / 360) + 5);
            rotor.style.transform = `rotate(${angle}deg)`;
            if (still.matches) return Promise.resolve();
            ball.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-2520deg)' }], { duration: 4200, easing: 'cubic-bezier(0.15, 0.6, 0.25, 1)' });
            return new Promise((done) => setTimeout(done, 4300));   // not 'transitionend': a hidden tab may never send it
        }

        // ---------- the table ----------
        const board = $('rl-board'), table = $('rl-table'), cells = {};
        const pct = (v, of) => (100 * v / of) + '%';
        range(0, 36).forEach((n) => {
            const c = document.createElement('span');
            c.className = 'rl-cell rl-' + color(n); c.textContent = n; c.setAttribute('aria-hidden', 'true');
            cells[n] = c; board.append(c);
        });
        const nameOf = (id, set) => { const s = SPOTS[id]; return T((set || 'k_') + s.kind, { n: s.kind === 'doz' ? s.n[0] + '–' + s.n[11] : s.n.join(' '), i: id.slice(-1) }); };
        const label = (b) => { const id = b.dataset.spot; b.setAttribute('aria-label', T(bets[id] ? 'spot_on' : 'spot', { name: nameOf(id), o: odds(id), c: bets[id] })); };
        const chipEl = (id) => { const c = document.createElement('span'); c.className = 'rl-chip'; c.textContent = bets[id]; c.setAttribute('aria-hidden', 'true'); return c; };

        function drawSpots() {   // the buttons of the chosen kind of bet, over the numbers
            const keep = document.activeElement && document.activeElement.closest('#rl-board') ? document.activeElement.dataset.spot : null;
            board.querySelectorAll('.rl-hit').forEach((b) => b.remove());
            for (const id of Object.keys(SPOTS)) {
                if (SPOTS[id].kind !== kind) continue;
                const p = place(id), b = document.createElement('button');
                b.type = 'button'; b.className = 'rl-hit'; b.dataset.spot = id;
                b.style.cssText = `left:${pct(p.l, 3)};top:${pct(p.t, 13)};width:${pct(p.w, 3)};height:${pct(p.h, 13)}`;
                board.append(b);
                if (id === keep) b.focus();
            }
            board.classList.toggle('rl-dots', kind !== 'full');
            rove();
            paint();
        }
        /** One tab stop for the whole table; the arrows move inside it. */
        function rove(to) {
            const all = [...table.querySelectorAll('[data-spot]')];
            const one = to || all.find((b) => b === document.activeElement) || all.find((b) => b.classList.contains('rl-hit'));
            all.forEach((b) => { b.tabIndex = b === one ? 0 : -1; });
        }

        function paint() {
            $('rl-chips').textContent = chips - staked();
            $('rl-stake').textContent = staked();
            board.querySelectorAll('.rl-chip').forEach((c) => c.remove());
            for (const id of Object.keys(bets)) {
                if (!/^\d/.test(id)) continue;
                const p = place(id), c = chipEl(id);
                c.style.left = pct(p.x, 3); c.style.top = pct(p.y, 13);
                board.append(c);
            }
            const locked = busy || !!sent;
            table.querySelectorAll('[data-spot]').forEach((b) => {
                label(b);
                b.setAttribute('aria-disabled', String(locked));   // not "disabled": the focus would be lost at every spin
                if (b.classList.contains('rl-hit')) return;
                const id = b.dataset.spot;
                const short = document.createElement('span'); short.textContent = nameOf(id, 's_');
                b.replaceChildren(short, ...(bets[id] ? [chipEl(id)] : []));
            });
            $('rl-spin').disabled = busy || (!sent && !staked());
            $('rl-clear').disabled = locked || !staked();
            $('rl-again').disabled = locked || !before;
            $('rl-refill').hidden = logged ? !canRefill : chips >= limits.start;
            $('rl-refill').disabled = locked;
            $('rl-refill').textContent = T(logged ? 'refill' : 'refill_guest');
            $('rl-last').replaceChildren(...last.map((n) => {
                const li = document.createElement('li'); li.className = 'rl-' + color(n); li.textContent = n;
                const c = document.createElement('span'); c.className = 'sr-only'; c.textContent = ' ' + T('c_' + color(n)); li.append(c);
                return li;
            }));
        }

        function bet(id) {
            if (busy || sent) return;
            if (staked() + chip > chips) return say('m_chips');
            if ((bets[id] || 0) + chip > limits.spot || staked() + chip > limits.total) return say('m_limit', limits);
            table.querySelectorAll('.rl-won').forEach((c) => c.classList.remove('rl-won'));
            bets[id] = (bets[id] || 0) + chip;
            VBFx.play('click');
            paint();
        }

        async function spin() {
            if (busy || (!sent && !staked())) return;
            if (!sent) {
                const rnd = crypto.getRandomValues(new Uint8Array(16));
                sent = { action: 'spin', play_id: [...rnd].map((b) => b.toString(16).padStart(2, '0')).join(''), bets };
            }
            busy = true;
            paint();
            say('m_spin');
            let r = null;
            try { r = await call(sent); } catch (e) { /* no network: the same spin can be sent again */ }
            if (!r || r.status >= 500 || r.status === 429) { busy = false; paint(); return say(r && r.status === 429 ? 'm_slow' : 'm_retry'); }
            sent = null;
            if (!r.j.success) {
                if (logged && r.j.code === 'no_chips') {               // played in another tab or on another phone: show what is really left
                    try { const { j } = await call(); if (j.success) { ({ chips, can_refill: canRefill, last } = j); bets = {}; } } catch (e) { /* the next spin asks again */ }
                }
                busy = false;
                paint();
                return say(r.j.code === 'no_chips' ? 'm_chips' : r.j.code === 'limit' ? 'm_limit' : 'm_err', limits);
            }
            const { number: n, staked: s, paid: p } = r.j;
            await turnTo(n);
            chips = r.j.chips === null ? chips - s + p : r.j.chips;
            last = r.j.chips === null ? [n, ...last].slice(0, 12) : r.j.last;
            canRefill = r.j.can_refill;
            const full = bets[n] > 0;
            before = bets; bets = {}; busy = false;
            cells[n].classList.add('rl-won');
            paint();
            say(p > s ? 'm_win' : p === s ? 'm_even' : p ? 'm_part' : 'm_lose', { n, c: T('c_' + color(n)), p, s, w: Math.abs(p - s) });
            VBFx.play(p > s ? 'win' : 'bad');
            if (!chips) $('rl-msg').append(' ' + T(!logged || canRefill ? 'm_broke_now' : 'm_broke'));
            if (logged && p > s) VBScores.show('roulette', '');
            if (logged && full) import('/js/traguardi.js').then((m) => m.check()).catch(() => {});
        }

        async function refill() {
            if (busy || sent) return;
            if (!logged) chips = limits.start;
            else {
                busy = true; paint();
                try { const r = await call({ action: 'refill' }); if (r.j.success) { chips = r.j.chips; canRefill = r.j.can_refill; } } catch (e) { busy = false; paint(); return say('m_err'); }
                busy = false;
            }
            bets = {};
            paint();
            say('m_refill', { n: chips });
        }

        // ---------- controls ----------
        const strip = (attr, pick) => document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
            document.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            pick(b.dataset[attr]);
        }));
        strip('chip', (v) => { chip = +v; });
        strip('kind', (v) => { kind = v; drawSpots(); });
        const light = (e, on) => { const b = e.target.closest && e.target.closest('[data-spot]'); Object.values(cells).forEach((c) => c.classList.remove('rl-lit')); if (on && b) SPOTS[b.dataset.spot].n.forEach((n) => cells[n].classList.add('rl-lit')); };
        table.addEventListener('click', (e) => { const b = e.target.closest('[data-spot]'); if (b) { rove(b); bet(b.dataset.spot); } });
        ['focusin', 'pointerover'].forEach((ev) => table.addEventListener(ev, (e) => light(e, true)));
        ['focusout', 'pointerleave'].forEach((ev) => table.addEventListener(ev, (e) => light(e, false)));
        table.addEventListener('keydown', (e) => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], from = e.target.closest('[data-spot]');
            if (!d || !from) return;
            e.preventDefault();
            const mid = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
            const [x, y] = mid(from);
            let best = null, score = Infinity;
            table.querySelectorAll('[data-spot]').forEach((b) => {
                const [bx, by] = mid(b), along = (bx - x) * d[0] + (by - y) * d[1], across = Math.abs((bx - x) * d[1]) + Math.abs((by - y) * d[0]);
                if (along > 4 && along + 2 * across < score) { score = along + 2 * across; best = b; }   // the nearest one that way
            });
            if (best) { rove(best); best.focus(); }
        });
        $('rl-spin').addEventListener('click', async () => {
            const kept = document.activeElement === $('rl-spin');   // a disabled button loses the focus: it comes back when the wheel is still
            await spin();
            if (kept && document.activeElement === document.body) $($('rl-spin').disabled ? 'rl-again' : 'rl-spin').focus({ preventScroll: true });
        });
        $('rl-clear').addEventListener('click', () => { bets = {}; paint(); table.querySelector('[tabindex="0"]').focus({ preventScroll: true }); });
        $('rl-again').addEventListener('click', () => {
            if (Object.values(before).reduce((a, b) => a + b, 0) > chips) return say('m_chips');
            bets = { ...before }; paint();
        });
        $('rl-refill').addEventListener('click', refill);
        window.addEventListener('vb-lang', () => { paint(); if (msg) say(...msg); });

        drawSpots();
        VBScores.show('roulette', '');
        call().then(({ j }) => {
            if (!j.success) throw new Error('state');
            ({ limits, logged_in: logged, can_refill: canRefill, last } = j);
            chips = logged ? j.chips : limits.start;
            busy = false;
            paint();
            say(logged ? (chips ? 'm_start' : canRefill ? 'm_broke_now' : 'm_broke') : 'm_guest');
        }).catch(() => say('m_err'));
    });
})(typeof window !== 'undefined' ? window : globalThis);
