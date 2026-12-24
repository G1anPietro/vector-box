// public/js/nascondino/game.js
// "Nascondino in città" (Hide and seek in town) screens. Runs inside public/js/spia/app.js (rooms, phones, settings, help, render loop).
// The phone sends its position every few seconds (action "pos"); the server answers the hints, so where a hider is never reaches this file on another
// phone. The page of a match is made of parts, each drawn again only when what it shows has changed: the map and the boxes one types in stay put.
window.NascondinoGame = (() => {
    'use strict';
    const SEND_MS = 6000, REPEAT_MS = 20000, STILL_MS = 15000, LOST_MS = 45000, WEAK = 60, STATE_MS = 3000;
    const KINDS = ['radar', 'compass', 'walk', 'ask'];
    const START = [41.9, 12.5];   // Rome: where the map of the settings opens when the phone does not say where it is (the page says so)
    const COARSE = { enableHighAccuracy: false, maximumAge: 60000, timeout: 15000 };
    let C = null;

    const G = () => C.state && C.state.nascondino;
    const t = (k, v) => C.t(k, v);
    const h = (...a) => C.h(...a);
    const name = (id) => C.pname(id) || '?';
    const mine = () => (G() && G().me[0]) || null;   // one phone each
    const isHost = () => !!C.state.is_host;
    const playing = () => !!G() && G().status === 'play';
    const hides = () => !!mine() && mine().role === 'h' && !mine().found;
    const seeks = () => !!mine() && !hides();        // a hider who was found is on this side too, but asks for nothing
    const asks = () => !!mine() && mine().role === 's';
    const metres = (n) => (n >= 1000 ? `${(n / 1000).toLocaleString(window.SpiaApp.lang)} km` : `${n} m`);
    const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const act = (action, data = {}) => C.run(action, { player_id: mine().player_id, ...here(), ...data });

    // ---------- where this phone is ----------
    const memory = { get: () => { try { return localStorage.getItem('hide_gps'); } catch (e) { return null; } }, set: () => { try { localStorage.setItem('hide_gps', '1'); } catch (e) { /* private mode */ } } };
    const gps = { at: null, acc: 0, time: 0, error: '', watch: null, asked: 0, tapped: false, sent: 0, sentTime: 0, yes: !!memory.get() };
    const fresh = () => !!gps.at && Date.now() - gps.time < LOST_MS;
    const here = () => (fresh() ? { lat: gps.at[0], lng: gps.at[1], acc: Math.round(gps.acc) } : {});
    const inApp = / TalveraApp\//.test(navigator.userAgent);
    function got(p) {
        Object.assign(gps, { at: [p.coords.latitude, p.coords.longitude], acc: p.coords.accuracy, time: Date.now(), error: '', tapped: false });
        if (!gps.yes) { gps.yes = true; memory.set(); }
        if (centre) { const put = centre; centre = null; put(...gps.at); }
        status();
        refresh();
    }
    function failed(e) {
        if (e.code === 1) { gps.error = 'denied'; stopGps(); } else if (!fresh()) gps.error = 'lost';
        status();
    }
    function startGps() {
        if (gps.watch !== null) return;
        gps.error = '';
        gps.asked = Date.now();
        if (!navigator.geolocation) { gps.error = 'denied'; status(); return; }
        gps.watch = navigator.geolocation.watchPosition(got, failed, { enableHighAccuracy: true, maximumAge: 3000, timeout: 25000 });
        status();
    }
    let allowed = '';   // what the browser says about the permission; '' = it does not say
    if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then((p) => {
        const look = () => { allowed = p.state; if (allowed === 'granted' && gps.error === 'denied') { gps.error = ''; status(); } };   // allowed in the settings of the browser: go on by itself
        look();
        p.onchange = look;
    }).catch(() => { /* an old browser */ });
    let centre = null;   // the host asked for the area around them: waiting for the position
    const turnOn = () => { gps.tapped = true; startGps(); };
    function stopGps() { if (gps.watch !== null) { navigator.geolocation.clearWatch(gps.watch); gps.watch = null; } }

    /** In a room there are no parts: the page is built again when the line about the GPS changes, not at every position. */
    let line = '';
    function status() {
        const now = JSON.stringify([gps.error, gps.watch === null, fresh(), gps.acc > WEAK]);
        if (now === line) return;
        line = now;
        if (C.state && !playing()) C.scheduleRender(true);
    }

    /** The GPS runs from the room to the end of the match, for who plays, the browser asks for the permission as soon as there is a name on this phone; a position goes out when it is new, or every 20 s. */
    function beat() {
        const room = C && C.mode === 'online' && C.state;
        const wanted = !!room && (!G() || gps.tapped || (playing() && !!mine()));   // tapped: between two matches, until the first position
        if (wanted && (gps.yes || gps.tapped || C.myPlayers().length) && gps.error !== 'denied') startGps(); else if (!wanted) stopGps();
        const now = Date.now();
        // a phone that does not move may hear nothing from watchPosition: ask. Before the first position ask for a rough one: indoors the GPS alone may never answer
        if (gps.watch !== null && now - Math.max(gps.time, gps.asked) > (!gps.at && allowed === 'granted' ? 3000 : STILL_MS)) {
            gps.asked = now + (gps.at ? 0 : COARSE.timeout);
            navigator.geolocation.getCurrentPosition(got, failed, gps.at ? { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 } : COARSE);
        }
        if (playing() && mine() && !(mine().role === 'h' && mine().found) && fresh() && now - gps.sent >= SEND_MS * window.SpiaApp.pace() && (gps.time > gps.sentTime || now - gps.sent > REPEAT_MS)) {
            gps.sent = now; gps.sentTime = gps.time;
            window.SpiaApp.api('POST', { action: 'pos', ...here() }).catch(() => { /* offline or the match has just ended: the state request deals with it */ });
        }
        if (!playing()) {
            pocket(false);
            if (seen && G() && seen.match === G().match) { seen = null; C.vibrate([300, 100, 300]); }   // over, for a phone in a pocket too
        }
        status();
        tick();
        refresh();
    }

    // ---------- the clocks: the server says how much is left, here it only runs down ----------
    const ends = {};
    function anchor(key, left) {
        const at = Date.now() + left * 1000;
        if (!ends[key] || Math.abs(ends[key] - at) > 1500) ends[key] = at;   // small differences are the network: no jumps
    }
    const left = (key) => Math.max(0, Math.ceil(((ends[key] || 0) - Date.now()) / 1000));
    let seen = null;
    function anchors() {
        const g = G();
        if (g === seen || !g) return;
        const old = seen;
        seen = g;
        const id = g.match + g.phase;
        anchor('end' + id, g.left || 0);
        anchor('next' + id, g.next_left || 0);
        if (mine() && mine().asked) anchor('asked' + g.match, mine().asked.left);
        if (!old || old.match !== g.match || !playing()) return;
        const news = old.phase !== g.phase || old.clues.length !== g.clues.length || old.found.length !== g.found.length || g.strays.length > old.strays.length;
        const asked = mine() && mine().asked && !(old.me[0] || {}).asked, stray = mine() && mine().stray && !(old.me[0] || {}).stray;
        if (asked || stray) { pocket(false); C.vibrate([200, 100, 200, 100, 200]); } else if (news) C.vibrate([80, 60, 80]);
    }
    const timer = (key, cls = '') => h('span', { class: 'hs-t ' + cls, role: 'timer', dataset: { hs: key } }, clock(left(key)));
    function tick() {
        document.querySelectorAll('[data-hs]').forEach((el) => {
            const s = left(el.dataset.hs), text = clock(s);
            if (el.textContent !== text) el.textContent = text;
            el.classList.toggle('low', el.classList.contains('hs-clock') && s <= 60);
        });
    }
    /** A sentence with a clock inside: t('…{t}…') cut around the clock. */
    const withTimer = (key, id) => { const [a, b] = t(key, { t: '\u0000' }).split('\u0000'); return [a, timer(id), b]; };

    // ---------- the screen in a pocket ----------
    let dark = null;
    function pocket(on) {
        if (!on) { if (!dark) return; dark.remove(); dark = null; document.getElementById('app').inert = false; const b = document.getElementById('hs-pocket'); if (b) b.focus({ preventScroll: true }); return; }
        if (dark) return;
        let hold = null;
        const since = Date.now();   // the Enter that opened it must not close it
        const drop = () => { clearTimeout(hold); if (dark) dark.classList.remove('held'); };
        dark = h('button', { class: 'hs-dark', onpointerdown: () => { dark.classList.add('held'); clearTimeout(hold); hold = setTimeout(() => pocket(false), 1200); }, onpointerup: drop, onpointercancel: drop, onpointerleave: drop,
            oncontextmenu: (e) => e.preventDefault(), onkeydown: (e) => { if (e.key === 'Escape') pocket(false); },
            onclick: (e) => { if (e.detail === 0 && Date.now() - since > 600) pocket(false); } }, t('hs_pocket_out'));
        document.body.append(dark);
        document.getElementById('app').inert = true;
        dark.focus();
    }

    // ---------- the map ----------
    let play = null, choose = null;
    const map = () => play || (play = window.HideMap(() => C.token));
    function drawMap() {
        const g = G(), r = g.rules;
        if (r.lat === null) return;
        const w = g.walk, who = target();
        map().show({
            area: [r.lat, r.lng], radius: r.radius, me: playing() && fresh() ? gps.at : null, spot: mine() && mine().spot, from: w && mine() && w.by === mine().player_id ? w.a : null,
            clues: g.clues.filter((c) => c.target === who), spots: (g.spots || []).map((p) => ({ ...p, name: name(p.p) })), strays: g.strays.map((p) => ({ ...p, name: name(p.p) })),
            team: g.team.filter((p) => !mine() || p.p !== mine().player_id).map((p) => ({ ...p, name: name(p.p) })),
        });
    }
    const mapBox = () => h('div', { class: 'hs-mapbox', role: 'region', 'aria-label': t('hs_map') }, map().el,
        h('button', { class: 'btn small hs-look', onclick: () => { if (gps.at) map().look(gps.at); else C.toast(t('err_no_gps'), 'bad'); } }, t('hs_look_me')));

    // ---------- the parts of the page ----------
    const local = { target: null, open: null };   // which hider the hints are about, which hint is open
    const target = () => { const l = G().loose; return l.includes(local.target) ? local.target : l[0] || null; };
    const ready = () => left('next' + G().match + G().phase) === 0;
    function walked() {
        const w = G().walk;
        if (!w || !gps.at || !mine() || w.by !== mine().player_id) return 0;
        const k = Math.PI / 180;
        return Math.round(6371000 * Math.hypot((gps.at[0] - w.a[0]) * k, (gps.at[1] - w.a[1]) * k * Math.cos(w.a[0] * k)));
    }

    /** Each part: what it depends on, and how it is drawn. */
    const PARTS = {
        head: [() => [G().phase, G().ready, G().found, G().loose, C.netOk, mine() && [mine().ready, mine().found]], () => {
            const g = G(), hiding = g.phase === 'hide';
            const title = !mine() ? t('hs_title') : mine().found ? t('hs_found_you') : hides() ? t(hiding ? 'hs_role_h' : 'hs_stay') : hiding ? t('hs_role_s') : t('hs_seeking', { n: g.loose.length });
            const note = !mine() ? t('hs_watch') : !hiding ? null : hides() ? (mine().ready ? t('hs_ready_wait') : t('hs_hide_h')) : t('hs_hide_s');
            return [!C.netOk ? h('div', { class: 'banner warn' }, t('connection_lost')) : null,
                h('div', { class: 'hs-head' }, h('h2', null, title), timer('end' + g.match + g.phase, 'hs-clock')),
                note ? h('p', { class: 'hs-sub' }, note) : null,
                hiding && g.hiders.length > 1 ? h('p', { class: 'hs-sub' }, t('hs_ready_n', { n: g.ready.filter((p) => g.loose.includes(p)).length, m: g.loose.length })) : null,
                hiding ? h('p', { class: 'hs-sub safe' }, t('hs_safety')) : null];
        }],
        alerts: [() => [G().phase, G().strays.map((s) => [s.p, s.why]), mine() && mine().stray], () => [G().strays.map((s) => h('p', { class: 'hs-alert' }, t('hs_sees_' + s.why, { p: name(s.p) }))),
            hides() && mine().stray ? h('p', { class: 'hs-alert' }, t(G().phase === 'hide' ? 'err_out_of_area' : 'hs_stray_' + mine().stray)) : null]],
        gps: [() => [mine() && !(mine().role === 'h' && mine().found), gps.error, gps.watch === null, fresh(), gps.acc > WEAK ? Math.round(gps.acc / 20) : 0], () => (mine() && !(mine().role === 'h' && mine().found) ? gpsLine(false) : null)],
        asked: [() => [mine() && mine().asked && mine().asked.q], () => {
            const a = hides() && mine().asked;
            if (!a) return null;
            const send = async (e) => { e.preventDefault(); const text = document.getElementById('hs-answer').value.trim(); if (text) act('answer', { text }); };
            return h('form', { class: 'hs-asked', onsubmit: send }, h('h3', null, t('hs_asked')), h('p', { class: 'hs-q' }, t('hs_q' + a.q)),
                h('div', { class: 'hs-type' }, h('input', { id: 'hs-answer', type: 'text', maxlength: '80', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': t('hs_answer'), placeholder: t('hs_answer') }), h('button', { class: 'btn primary', type: 'submit' }, t('hs_send'))),
                h('p', { class: 'hs-small' }, withTimer('hs_asked_d', 'asked' + G().match)));
        }],
        mine: [() => [G().phase, mine() && [mine().ready, mine().code, mine().near], hides(), fresh()], () => {
            if (!hides()) return null;
            if (G().phase === 'hide') return mine().ready ? null : h('button', { class: 'btn primary big', disabled: !fresh(), onclick: () => { C.vibrate(20); act('hidden'); } }, t('hs_i_am_hidden'));
            return [h('div', { class: 'hs-near n' + mine().near, role: 'status' }, mine().near === null ? t('hs_near_none') : t('hs_near_' + mine().near)),
                h('div', { class: 'hs-code' }, h('div', null, h('h3', null, t('hs_code')), h('p', { class: 'hs-small' }, t('hs_code_d'))), h('strong', { 'aria-label': mine().code.split('').join(' ') }, mine().code)),
                h('div', { class: 'row2' }, h('button', { class: 'btn', id: 'hs-pocket', onclick: () => pocket(true) }, t('hs_pocket')), h('button', { class: 'btn', onclick: () => C.askConfirm(t('hs_caught_q'), t('hs_caught'), () => act('caught'), true) }, t('hs_caught'))),
                h('p', { class: 'hs-small' }, t('hs_pocket_d'))];
        }],
        hints: [() => [G().phase, asks(), G().loose, target(), local.open, ready(), G().walk && G().walk.by, G().question, walked() >= G().walk_m], hintsPart],
        code: [() => [G().phase, asks()], () => {
            if (!asks() || G().phase !== 'seek') return null;
            const go = async (e) => {
                e.preventDefault();
                const code = document.getElementById('hs-catch').value.replace(/\D/g, ''), before = G().found.length;
                if (code.length !== 4) return;
                const r = await act('catch', { code });
                if (!r) return;
                const found = r.nascondino.found, box = document.getElementById('hs-catch');
                if (box) box.value = '';
                if (found.length > before && found[found.length - 1].by === mine().player_id) { C.vibrate([60, 40, 120]); C.toast(t('hs_catch_yes', { p: name(found[found.length - 1].p) })); } else C.toast(t('hs_catch_no', { n: r.nascondino.me[0].tries }), 'bad');
            };
            return h('form', { class: 'hs-box', onsubmit: go }, h('h3', null, t('hs_catch')), h('p', { class: 'hs-small' }, t('hs_catch_d')),
                h('div', { class: 'hs-type' }, h('input', { id: 'hs-catch', class: 'hs-digits', type: 'text', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', placeholder: '0000', 'aria-label': t('hs_catch_d') }), h('button', { class: 'btn primary', type: 'submit' }, t('hs_catch_go'))));
        }],
        log: [() => [G().clues.length, G().phase, G().match], () => (G().phase === 'hide' ? null : [h('h3', null, t('hs_log')),
            G().clues.length ? h('ol', { class: 'hs-log' }, G().clues.slice().reverse().map((c) => h('li', null, h('span', { class: 'hs-when' }, clock(c.at)), h('div', null, h('span', null, said(c)), h('small', null, t('hs_l_by', { p: name(c.by) })))))) : h('p', { class: 'hs-small' }, t('hs_log_none'))])],
        crowd: [() => [G().order, G().active, G().found, G().phase, G().ready, C.state.players.length], () => [h('h3', null, t('hs_players')), h('ul', { class: 'hs-crowd' }, G().order.filter((id) => C.playerById(id)).map((id) => {
            const g = G(), f = g.found.find((x) => x.p === id);
            const what = f ? t('hs_p_found', { t: clock(f.t) }) : g.seekers.includes(id) ? t('hs_p_seeks') : g.phase === 'hide' && !g.ready.includes(id) ? t('hs_p_moving') : t('hs_p_hides');
            return h('li', { class: g.active.includes(id) ? '' : 'gone' }, h('span', { class: 'hs-name' }, name(id)), h('span', { class: f ? 'found' : '' }, what));
        }))]],
        host: [() => [isHost(), G().phase], () => (!isHost() ? null : h('details', { class: 'hs-host' }, h('summary', null, t('hs_host_tools')),
            G().phase === 'hide' ? h('button', { class: 'btn ghost', onclick: () => C.run('next') }, t('hs_seek_now')) : null,
            h('button', { class: 'btn ghost', onclick: () => C.askConfirm(t('hs_end_q'), t('hs_end'), () => C.run('end'), true) }, t('hs_end'))))],
    };

    function gpsLine(inRoom) {
        const again = h('button', { class: 'btn small', onclick: turnOn }, t(gps.yes ? 'hs_retry' : 'hs_gps_on'));
        if (gps.error === 'denied') return h('div', { class: 'hs-alert' }, h('p', null, t(inApp ? 'hs_gps_app' : 'hs_gps_denied')), again);
        if (gps.watch === null) return h('div', { class: 'hs-box' }, h('h3', null, t('hs_gps_title')), h('p', null, t(inApp ? 'hs_gps_app' : 'hs_gps_why')), h('button', { class: 'btn primary', onclick: turnOn }, t('hs_gps_on')));
        if (!fresh()) return h('p', { class: gps.error || gps.at ? 'hs-alert' : 'hs-small', role: 'status' }, t(gps.error || gps.at ? 'hs_gps_lost' : 'hs_gps_wait'));
        if (gps.acc > WEAK) return h('p', { class: 'hs-alert soft', role: 'status' }, t('hs_gps_weak', { n: Math.round(gps.acc) }));
        return inRoom ? h('p', { class: 'hs-good', role: 'status' }, t('hs_gps_ok', { n: Math.round(gps.acc) })) : null;
    }

    function hintsPart() {
        const g = G(), who = target();
        if (!asks() || g.phase !== 'seek' || !who) return null;
        const redo = () => refresh();
        const ask = async (data) => { local.open = null; await act('ask', { target: who, ...data }); refresh(); };
        const box = h('section', { class: 'hs-box' });
        if (g.loose.length > 1) box.append(h('h3', null, t('hs_about')), h('div', { class: 'hs-options', role: 'group', 'aria-label': t('hs_about') }, g.loose.map((p) => h('button', { id: 'hs-to-' + p, class: 'btn small' + (p === who ? ' primary' : ' ghost'), 'aria-pressed': String(p === who), onclick: () => { local.target = p; redo(); } }, name(p)))));
        const w = g.walk;
        if (w && w.by === mine().player_id) {
            box.append(h('h3', null, t('hs_k_walk')), h('p', null, t('hs_walk_go', { m: g.walk_m })), h('div', { class: 'hs-type' },
                h('button', { id: 'hs-walked', class: 'btn primary', disabled: walked() < g.walk_m, onclick: () => act('arrived') }, t('hs_walk_done', { n: walked() })), h('button', { class: 'btn ghost', onclick: () => act('giveup') }, t('hs_cancel'))));
            return box;
        }
        box.append(h('h3', null, ready() ? t('hs_hints') : withTimer('hs_hints_in', 'next' + g.match + g.phase)));
        const pick = { radar: () => local.open === 'radar', compass: () => local.open === 'compass' };
        box.append(h('div', { class: 'hs-kinds' }, KINDS.map((k) => h('button', { id: 'hs-k-' + k, class: 'hs-kind' + (local.open === k ? ' on' : ''), disabled: !ready() || (k === 'walk' && !!w) || (k === 'ask' && !!g.question), 'aria-expanded': pick[k] ? String(pick[k]()) : null,
            onclick: () => { if (pick[k]) { local.open = local.open === k ? null : k; redo(); } else ask({ kind: k }); } }, h('strong', null, t('hs_k_' + k)), h('span', null, t(`hs_k_${k}_d`))))));
        if (local.open === 'radar' && ready()) box.append(h('p', null, t('hs_radar_pick')), h('div', { class: 'hs-options' }, g.radar.map((r) => h('button', { class: 'btn', onclick: () => ask({ kind: 'radar', r }) }, metres(r)))));
        if (local.open === 'compass' && ready()) box.append(h('p', null, t('hs_compass_pick')), h('div', { class: 'hs-options' }, ['ns', 'ew'].map((axis) => h('button', { class: 'btn', onclick: () => ask({ kind: 'compass', axis }) }, t('hs_axis_' + axis)))));
        if (w) box.append(h('p', { class: 'hs-small' }, t('hs_walk_other', { p: name(w.by) })));
        if (g.question) box.append(h('p', { class: 'hs-small' }, t('hs_ask_wait', { p: name(g.question.target), q: t('hs_q' + g.question.q) })));
        return box;
    }

    function said(c) {
        const p = name(c.target);
        if (c.kind === 'radar') return t('hs_l_radar_' + c.ans, { p, r: metres(c.r) });
        if (c.kind === 'ask') return c.ans === 'late' ? t(c.r ? 'hs_l_late' : 'hs_l_late_no', { p }) : [t('hs_q' + c.q), ' ', h('b', null, `${p}: ${c.text}`)];
        return t('hs_l_' + c.ans, { p });
    }

    // ---------- the page of a match ----------
    let live = null;   // { key, root, sig: {part: text}, el: {part: element}, map }
    const keyNow = () => JSON.stringify([G().match, !!mine() && mine().role, window.SpiaApp.lang]);
    const mapSig = () => JSON.stringify([G().rules.lat, G().clues.length, target(), G().team, G().strays, G().walk && G().walk.a, gps.at, fresh(), mine() && mine().spot]);
    function refresh() {
        if (!live || !live.root.isConnected || !playing() || C.ui.holding || live.key !== keyNow()) return false;
        anchors();
        for (const [k, [sig, draw]] of Object.entries(PARTS)) {
            const now = JSON.stringify(sig());
            if (live.sig[k] === now) continue;
            live.sig[k] = now;
            const focus = document.activeElement && live.el[k].contains(document.activeElement) ? document.activeElement.id : '';
            live.el[k].replaceChildren(...[draw()].flat(Infinity).filter(Boolean));
            if (focus && document.getElementById(focus)) document.getElementById(focus).focus({ preventScroll: true });
        }
        const b = document.getElementById('hs-walked');   // the metres run: only the words change, the button stays under the finger
        if (b) b.textContent = t('hs_walk_done', { n: walked() });
        const m = mapSig();
        if (live.map !== m) { live.map = m; drawMap(); }
        return true;
    }

    function playView() {
        const box = (k) => (live.el[k] = h('div', { class: 'hs-part hs-p-' + k, role: k === 'alerts' ? 'status' : null }));
        live = { key: keyNow(), root: null, sig: {}, el: {}, map: '' };
        live.root = h('div', { class: 'stack hs' }, ['head', 'alerts', 'gps', 'asked', 'mine', 'map', 'hints', 'code', 'log', 'crowd', 'host'].map((k) => (k === 'map' ? (mine() ? mapBox() : null) : box(k))));
        anchors();
        for (const [k, [sig, draw]] of Object.entries(PARTS)) { live.sig[k] = JSON.stringify(sig()); live.el[k].replaceChildren(...[draw()].flat(Infinity).filter(Boolean)); }
        requestAnimationFrame(refresh);   // the map measures itself once it is on the page
        return live.root;
    }

    function resultCard() {
        const g = G(), res = g.result, win = res.winners.filter((p) => C.playerById(p)).map(name);
        const title = res.reason === 'found' ? t('hs_win_s') : res.reason === 'time' && win.length ? t(win.length > 1 ? 'hs_win_hh' : 'hs_win_h', { p: win.join(', ') }) : t('hs_win_none');
        const spots = g.spots && g.spots.length && g.rules.lat !== null;
        if (spots) requestAnimationFrame(drawMap);
        return h('section', { class: 'panel result hs-result' }, h('h2', { class: 'hs-win' }, title), h('p', { class: 'muted' }, t('hs_reason_' + res.reason)),
            h('ul', { class: 'hs-crowd' }, res.rows.filter((r) => C.playerById(r.p)).map((r) => h('li', null, h('span', { class: 'hs-name' }, name(r.p)), h('span', { class: r.t === null ? '' : 'found' }, r.t === null ? (res.reason === 'time' ? t('hs_p_never') : t('hs_p_hides')) : t('hs_p_found', { t: clock(r.t) }))))),
            spots ? [h('p', { class: 'hs-small' }, t('hs_spots')), h('div', { class: 'hs-mapbox', role: 'region', 'aria-label': t('hs_map') }, map().el)] : null);
    }

    /** Before the match: the area and the position are ready on every phone, so that nobody loses time to hide with a permission. */
    function roomNote() {
        const s = C.state.settings, need = s.lat === null;
        return [need ? C.section(t('hs_place_title'), h('p', null, t(isHost() ? 'hs_place_need' : 'hs_place_wait')), isHost() ? h('button', { class: 'btn primary', onclick: () => C.openSheet('settings') }, t('hs_place_open')) : null) : null,
            G() && gps.yes && !gps.error ? null : gps.watch === null || gps.error ? h('section', { class: 'panel hs-gps' }, gpsLine(true)) : gpsLine(true)];
    }

    function summary() {
        const s = C.state.settings;
        return h('div', { class: 'chips' }, [t('hs_sum_area', { r: metres(s.radius) }), t('hs_hiders_' + s.hiders), t('hs_sum_hide', { n: s.hide }), t('hs_sum_seek', { n: s.seek }), t('hs_sum_wait', { n: s.wait / 60 })].map((x) => h('span', { class: 'chip soft' }, x)));
    }

    let wide = false;    // the host chose to look for the place on the map
    let origin = null;   // where that map opens: the first position known, so that it does not move under the finger
    function settings(s, { set, toggle, host }) {
        const place = s.lat === null ? null : [s.lat, s.lng];
        const row = (key, values, label, desc = true) => h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('hs_set_' + key)), desc ? h('span', { class: 'set-desc' }, t(`hs_set_${key}_d`)) : null),
            h('div', { class: 'hs-options', role: 'group', 'aria-label': t('hs_set_' + key) }, values.map((v) => h('button', {
                class: 'btn small' + (s[key] === v ? ' primary' : ' ghost'), disabled: !host, 'aria-pressed': String(s[key] === v), onclick: () => set({ [key]: v }) }, label(v)))));
        const put = (lat, lng) => set({ lat: +lat.toFixed(5), lng: +lng.toFixed(5) });   // the server keeps five digits too
        const onMe = () => { if (fresh()) put(...gps.at); else { centre = put; turnOn(); } };
        const onMap = () => { wide = true; if (!fresh()) turnOn(); C.scheduleRender(true); };   // the map opens where the phone is
        if (!origin && fresh()) origin = gps.at;
        const min = (n) => t('hs_min', { n });
        const seeMap = !!place || (host && (wide || !!origin));
        if (seeMap) {
            if (!choose) choose = window.HideMap(() => C.token);
            requestAnimationFrame(() => { if (choose.el.isConnected) choose.pick(place, s.radius, origin, START, host ? (p) => put(p[0], p[1]) : null); });
        }
        return [
            h('div', { class: 'set-row' }, h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('hs_set_area')), h('span', { class: 'set-desc' }, t(host ? 'hs_set_area_d' : place ? 'hs_set_radius_d' : 'hs_place_wait'))),
                host ? h('div', { class: 'hs-options' }, h('button', { class: 'btn small' + (place ? ' ghost' : ' primary'), onclick: onMe }, t('hs_area_me')), seeMap ? null : h('button', { class: 'btn small ghost', onclick: onMap }, t('hs_area_map'))) : null,
                host && (centre || !place) && (gps.error || gps.watch !== null) && !fresh() ? gpsLine(false) : null,
                seeMap && !place && !origin ? h('p', { class: 'hs-small' }, t('hs_map_rome')) : null,
                seeMap ? h('div', { class: 'hs-mapbox small', role: 'region', 'aria-label': t('hs_map') }, choose.el) : null),
            row('radius', [200, 400, 800, 1500, 3000], metres),
            row('hiders', ['one', 'half', 'most'], (v) => t('hs_hiders_' + v)),
            row('hide', [2, 5, 10, 15], min, false),
            row('seek', [15, 30, 45, 60], min, false),
            row('wait', [60, 120, 240], (v) => min(v / 60)),
            toggle('move', t('hs_set_move'), t('hs_set_move_d')),
        ];
    }

    return {
        init(core) {
            C = core;
            setInterval(beat, 500);
            return { playView, resultCard, summary, settings, patch: () => refresh(), roomNote,
                lobbyExtra: () => h('p', { class: 'hs-sub safe center' }, t('hs_safety')),
                pollMs: () => (playing() ? STATE_MS : 0) };
        },
    };
})();
