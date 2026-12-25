// js/sorteggio.js — "Who goes next?" (pages/sorteggio.html): a wheel that draws a name, makes teams or an order of turns. Made to be projected in class.
// First the logic (pure, tested in tests/segnapunti.test.js), then the page. The names stay on this device (localStorage), nothing is sent.
(function (root) {
    'use strict';
    const MAX = 100;
    /** One name per line (or separated by commas); two equal names become "Marco" and "Marco (2)", so each one is its own slice. */
    function parseNames(text) {
        const out = [], seen = new Set();
        for (const raw of String(text).split(/[\n,;]+/)) {
            const name = raw.trim().replace(/\s+/g, ' ').slice(0, 30);
            if (!name || out.length >= MAX) continue;
            let unique = name;
            for (let k = 2; seen.has(unique); k++) unique = `${name} (${k})`;
            seen.add(unique); out.push(unique);
        }
        return out;
    }
    /** A fair whole number from 0 to n-1 (the values that would favour the first names are thrown away). */
    function fair(n, next = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
        const limit = 2 ** 32 - (2 ** 32 % n);
        let x;
        do x = next(); while (x >= limit);
        return x % n;
    }
    function shuffle(list, pick = fair) {
        const a = [...list];
        for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }
    /** Teams as even as possible: 10 people in 3 teams = 4, 3, 3. */
    function teams(list, count, pick = fair) {
        const out = Array.from({ length: count }, () => []);
        shuffle(list, pick).forEach((name, i) => out[i % count].push(name));
        return out;
    }
    const mod = (a, b) => ((a % b) + b) % b;
    /** How far to turn (degrees, always forward, at least five turns) so that slice i of n stops at the pointer; off = -0.4..0.4 of a slice. */
    const landing = (i, n, from, off) => from + 1800 + mod(-(i + 0.5 + off) * 360 / n - from, 360);
    /** The slice at the pointer when the wheel is turned by deg. */
    const sliceAt = (deg, n) => Math.floor(mod(-deg, 360) / (360 / n));

    const api = { parseNames, fair, shuffle, teams, landing, sliceAt };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    VBI18N.add('it', {
        title: 'Ruota dei nomi: chi viene interrogato, squadre e turni — Talvera', desc: 'Ruota dei nomi gratis da proiettare in classe: estrae chi viene interrogato, fa le squadre e decide i turni. Senza account, i nomi restano sul dispositivo.',
        h1: 'Chi viene interrogato?', back: '← Giochi', step_back: '← Indietro', mode: 'Cosa sorteggiare', m_one: 'Un nome', m_teams: 'Squadre', m_order: 'Turni',
        names_h: 'Chi c’è?', names_l: 'Un nome per riga', names_p: 'I nomi restano su questo dispositivo: non vengono inviati al sito.', names_ok: 'Usa questi nomi', names_none: 'Scrivi almeno due nomi.',
        spin: 'Gira la ruota', make_teams: 'Fai le squadre', make_order: 'Estrai i turni', all_again: 'Ricomincia con tutti', full: 'Schermo intero', full_off: 'Esci da schermo intero',
        how_many: 'Quante squadre?', fewer: 'Una in meno', more: 'Una in più', team: 'Squadra {n}', norepeat: 'Chi è uscito non esce più', who: 'Presenti: {n} su {all}', tap: 'Tocca un nome per toglierlo (assente) o rimetterlo.', edit: 'Modifica i nomi',
        drawn: '{name}, già uscito', few: 'Servono almeno due presenti.', result: 'Risultato',
    });
    VBI18N.add('en', {
        back: '← Games', step_back: '← Back', names_none: 'Write at least two names.', spin: 'Spin the wheel', make_teams: 'Make the teams', make_order: 'Draw the order', all_again: 'Start again with everybody', full: 'Full screen', full_off: 'Leave full screen',
        team: 'Team {n}', who: 'Present: {n} of {all}', drawn: '{name}, already drawn', few: 'At least two people must be present.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), t = (k, v) => VBLang.t(k, v), KEY = 'vb_sorteggio', NS = 'http://www.w3.org/2000/svg';
        if (!$('so-wheel')) return;
        const COLORS = ['#ff8a3d', '#f2c66d', '#7fc8a9', '#6fb1e0', '#c79be8', '#f28b9b'];
        // off = absent (switched off by hand), out = already drawn
        const state = { names: [], off: [], out: [], norepeat: true, teams: 2 };
        try {
            const saved = JSON.parse(localStorage.getItem(KEY)) || {};
            for (const k of ['names', 'off', 'out']) if (Array.isArray(saved[k])) state[k] = saved[k].filter((x) => typeof x === 'string').slice(0, MAX);
            state.norepeat = saved.norepeat !== false;
            if (saved.teams >= 2 && saved.teams <= 20) state.teams = Math.floor(saved.teams);
        } catch (e) { /* nothing saved */ }
        const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } };
        let mode = 'one', editing = state.names.length < 2, spinning = false, deg = 0, slices = [];
        const here = () => state.names.filter((n) => !state.off.includes(n));                      // present
        const pool = () => here().filter((n) => !state.out.includes(n));                          // can still be drawn

        function el(tag, text, attrs) {
            const e = document.createElement(tag);
            if (text !== null && text !== undefined) e.textContent = text;
            for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
            return e;
        }
        function svg(tag, attrs, text) {
            const e = document.createElementNS(NS, tag);
            for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
            if (text) e.textContent = text;
            return e;
        }
        /** The slices, one per name; the pointer is on the right, so the drawn name stops horizontal and can be read. */
        function drawWheel(names) {
            slices = names;
            const n = names.length, R = 98, step = 360 / n, at = (a, r) => `${(r * Math.cos(a * Math.PI / 180)).toFixed(2)} ${(r * Math.sin(a * Math.PI / 180)).toFixed(2)}`;
            const size = Math.max(3, Math.min(12, 290 / n)), room = Math.floor(64 / (size * 0.5));
            $('so-slices').replaceChildren(...names.map((name, i) => {
                const g = svg('g', {}), color = COLORS[n % COLORS.length === 1 && i === n - 1 ? 2 : i % COLORS.length];   // the last one never matches the first
                g.append(n === 1 ? svg('circle', { r: R, fill: color }) : svg('path', { d: `M0 0L${at(i * step, R)}A${R} ${R} 0 ${step > 180 ? 1 : 0} 1 ${at((i + 1) * step, R)}Z`, fill: color }),
                    svg('text', { x: 87, y: 0, 'font-size': size.toFixed(1), transform: `rotate(${((i + 0.5) * step).toFixed(2)})` }, name.length > room ? name.slice(0, room - 1) + '…' : name));
                return g;
            }));
        }
        function turnTo(to, ms) {
            const w = $('so-slices');
            w.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.12, 0.7, 0.1, 1)` : 'none';
            w.style.transform = `rotate(${to}deg)`;
            deg = to;
        }

        function run() {
            if (spinning) return;
            if (mode === 'one') {
                if (!pool().length) { state.out = []; save(); $('so-result').replaceChildren(); drawWheel(pool()); return draw(); }
                const names = pool(), i = fair(names.length), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 4500;
                drawWheel(names);
                turnTo(mod(deg, 360), 0);
                $('so-slices').getBoundingClientRect();   // the browser must take the starting angle before the turn begins
                spinning = true; $('so-result').replaceChildren(); draw();
                turnTo(landing(i, names.length, deg, fair(81) / 100 - 0.4), ms);
                setTimeout(() => {
                    spinning = false;
                    if (state.norepeat) { state.out.push(names[i]); save(); }
                    $('so-result').replaceChildren(el('strong', names[i]));
                    draw();
                }, ms);
                return;
            }
            const box = $('so-result');
            if (mode === 'teams') {
                box.replaceChildren(...teams(here(), Math.min(state.teams, here().length)).map((team, i) => {
                    const card = el('section', null, { class: 'so-team' }), list = el('ul');
                    list.append(...team.map((n) => el('li', n)));
                    card.append(el('h2', t('team', { n: i + 1 })), list);
                    return card;
                }));
            } else {
                const list = el('ol');
                list.append(...shuffle(here()).map((n) => el('li', n)));
                box.replaceChildren(list);
            }
        }

        function draw() {
            document.body.classList.toggle('so-editing', editing);
            $('so-names').hidden = !editing; $('so-play').hidden = editing;
            $('so-back').textContent = t(editing && state.names.length > 1 ? 'step_back' : 'back');
            $('so-stage').dataset.mode = mode;
            document.querySelectorAll('[data-mode][aria-pressed]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.mode === mode)); });
            const present = here(), few = present.length < 2;
            $('so-count').textContent = String(state.teams);
            $('so-less').disabled = state.teams <= 2; $('so-more').disabled = state.teams >= Math.min(20, present.length);
            $('so-go').textContent = t(mode === 'teams' ? 'make_teams' : mode === 'order' ? 'make_order' : few || pool().length || spinning ? 'spin' : 'all_again');
            $('so-go').disabled = few; $('so-few').textContent = few ? t('few') : '';
            $('so-go').setAttribute('aria-disabled', String(spinning));   // not "disabled": the keyboard would lose its place
            $('so-norepeat').checked = state.norepeat;
            $('so-who').textContent = t('who', { n: present.length, all: state.names.length });
            const chips = [...$('so-chips').children], focused = chips.indexOf(document.activeElement);
            $('so-chips').replaceChildren(...state.names.map((n) => {
                const out = mode === 'one' && state.out.includes(n) && !state.off.includes(n);
                const b = el('button', (out ? '✓ ' : '') + n, { type: 'button', 'aria-pressed': String(!out && !state.off.includes(n)), ...(out ? { class: 'out', 'aria-label': t('drawn', { name: n }) } : {}) });
                b.addEventListener('click', () => {
                    if (spinning) return;
                    const on = !state.off.includes(n) && !(mode === 'one' && state.out.includes(n));
                    state.out = state.out.filter((x) => x !== n);
                    state.off = on ? [...state.off, n] : state.off.filter((x) => x !== n);
                    state.teams = Math.max(2, Math.min(state.teams, here().length));
                    save(); $('so-result').replaceChildren(); drawWheel(pool()); draw();
                });
                return b;
            }));
            if (focused >= 0 && $('so-chips').children[focused]) $('so-chips').children[focused].focus({ preventScroll: true });
            $('so-full').textContent = t(document.fullscreenElement ? 'full_off' : 'full');
            sync();
        }

        const closeNames = () => { editing = false; draw(); };
        const sync = VBBack(() => editing && state.names.length > 1, closeNames);
        $('so-back').addEventListener('click', (e) => { if (editing && state.names.length > 1) { e.preventDefault(); closeNames(); } });
        $('so-names').addEventListener('submit', (e) => {
            e.preventDefault();
            const names = parseNames($('so-text').value);
            $('so-err').textContent = names.length < 2 ? t('names_none') : '';
            if (names.length < 2) { $('so-text').focus(); return; }
            state.names = names;
            state.off = state.off.filter((n) => names.includes(n)); state.out = state.out.filter((n) => names.includes(n));
            state.teams = Math.max(2, Math.min(state.teams, here().length));
            editing = false; save(); $('so-result').replaceChildren(); drawWheel(pool()); draw(); $('so-go').focus({ preventScroll: true }); scrollTo(0, 0);   // the page was down at the button of the names
        });
        $('so-edit').addEventListener('click', () => { if (spinning) return; editing = true; $('so-text').value = state.names.join('\n'); draw(); $('so-text').focus(); });
        document.querySelectorAll('[data-mode][aria-pressed]').forEach((b) => b.addEventListener('click', () => { if (spinning) return; mode = b.dataset.mode; $('so-result').replaceChildren(); draw(); }));
        $('so-less').addEventListener('click', () => { state.teams--; save(); draw(); });
        $('so-more').addEventListener('click', () => { state.teams++; save(); draw(); });
        $('so-norepeat').addEventListener('change', (e) => { state.norepeat = e.target.checked; if (!state.norepeat) state.out = []; save(); if (!spinning) drawWheel(pool()); draw(); });
        $('so-go').addEventListener('click', run);
        $('so-full').hidden = !document.fullscreenEnabled;   // an iPhone cannot
        $('so-full').addEventListener('click', () => { (document.fullscreenElement ? document.exitFullscreen() : $('so-stage').requestFullscreen()).catch(() => {}); });
        document.addEventListener('fullscreenchange', draw);
        window.addEventListener('vb-lang', () => { if (!spinning && mode !== 'one') $('so-result').replaceChildren(); draw(); });
        $('so-text').value = state.names.join('\n');
        drawWheel(pool());
        draw();
    });
})(typeof window !== 'undefined' ? window : globalThis);
