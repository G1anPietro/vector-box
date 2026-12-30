// js/posizione.js — the panel of pages/posizione.php: the map, the plan and the talk with FakeGps.kt of the Android app.
// To the app: { cmd: 'gps_state' | 'gps_stop' | 'gps_dev' | 'gps_overlay' } and { cmd: 'gps_start', plan }; it always answers "gps {json}":
//   { on, paused, allowed, overlay, lat, lng, kmh, left, error }   allowed = Talvera is the "mock location app" of the phone
// plan = { mode: 'still' | 'route' | 'wander', points: [[lat, lng], …], kmh, loop: 'once' | 'back' | 'round', radius, jitter, accuracy, altitude, minutes, joystick }
(function () {
    'use strict';
    const MAX = 2000, rad = Math.PI / 180;
    const metres = (a, b) => { const s = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(s))); };
    const length = (p) => p.reduce((t, x, i) => t + (i ? metres(p[i - 1], x) : 0), 0);
    /** The points of a GPX: the track, or the route, or the waypoints; thinned out when they are too many. */
    function gpx(text) {
        for (const tag of ['trkpt', 'rtept', 'wpt']) {
            const all = [...text.matchAll(new RegExp(`<${tag}\\s([^>]*)>`, 'g'))].map((m) => ['lat', 'lon'].map((k) => parseFloat((new RegExp(`\\b${k}\\s*=\\s*["']([^"']+)`).exec(m[1]) || [])[1]))).filter(([a, b]) => Math.abs(a) <= 90 && Math.abs(b) <= 180);
            if (all.length) { const step = Math.ceil(all.length / MAX); return step === 1 ? all : [...all.filter((_, i) => i % step === 0).slice(0, MAX - 1), all.at(-1)]; }
        }
        return [];
    }
    const time = (s) => { const m = Math.round(s / 60); return m < 1 ? '< 1 min' : m < 60 ? m + ' min' : `${Math.floor(m / 60)} h ${m % 60} min`; };
    const api = { metres, length, gpx, time };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('gps'), app = window.TalveraApp, L = window.L;
    if (!root || !app) return;
    const it = document.documentElement.lang === 'it', signed = root.dataset.in === '1';
    const T = it ? { setup: 'Prima volta: 2 passi nelle impostazioni', s1: 'Attiva le opzioni sviluppatore: Impostazioni › Informazioni sul telefono, tocca 7 volte “Numero build”.', s2: 'In Opzioni sviluppatore trova “Seleziona app per posizione fittizia” e scegli Talvera.', dev: 'Apri le impostazioni', find: 'Cerca una città o incolla le coordinate', go: 'Cerca', here: 'Dove sono', none: 'Nessun posto trovato.', net: 'La ricerca non risponde. Riprova fra poco.', login: 'Entra nel tuo account per vedere la mappa e cercare per nome. Con le coordinate funziona anche senza.',
        still: 'Fermo', route: 'Percorso', wander: 'A caso', tapStill: 'Tocca la mappa per scegliere il posto.', tapRoute: 'Tocca la mappa per aggiungere i punti del percorso.', tapWander: 'Tocca la mappa: camminerà intorno a quel punto.', undo: 'Togli l’ultimo', clear: 'Svuota', file: 'Apri un GPX', noGpx: 'In questo file non ci sono punti.', speed: 'Velocità', kinds: ['A piedi', 'Corsa', 'Bici', 'Auto', 'Altra'], kmh: 'km/h', loop: 'Alla fine', loops: { once: 'Si ferma', back: 'Torna indietro', round: 'Ricomincia in tondo' }, radius: 'Raggio (m)',
        more: 'Altre opzioni', jitter: 'Piccoli movimenti (m)', accuracy: 'Precisione (m)', altitude: 'Altitudine (m)', minutes: 'Si spegne dopo (minuti, 0 = mai)', joy: 'Joystick sopra le altre app', joyAsk: 'Il joystick ha bisogno del permesso “Mostra sopra altre app”.', joyBtn: 'Dai il permesso', start: 'Avvia', change: 'Applica', stop: 'Ferma', on: 'Attiva', paused: 'In pausa', off: 'Spenta: le app vedono il posto vero.', need: 'Scegli prima un posto.', need2: 'Un percorso ha bisogno di almeno due punti.', left: 'si spegne fra', denied: 'Android non lo permette ancora: Talvera non è l’app per la posizione fittizia.', failed: 'Il telefono non ha accettato la posizione. Riprova.',
        fav: 'Preferiti', recent: 'Ultimi', save: 'Salva nei preferiti', name: 'Nome', del: 'Togli', points: 'punti', bad: 'Controlla i numeri.' }
        : { setup: 'First time: 2 steps in the settings', s1: 'Turn on the developer options: Settings › About phone, tap “Build number” 7 times.', s2: 'In Developer options find “Select mock location app” and choose Talvera.', dev: 'Open the settings', find: 'Search a city or paste coordinates', go: 'Search', here: 'Where I am', none: 'No place found.', net: 'The search does not answer. Try again in a moment.', login: 'Log in to see the map and to search by name. With coordinates it works without an account too.',
            still: 'Still', route: 'Route', wander: 'At random', tapStill: 'Tap the map to choose the place.', tapRoute: 'Tap the map to add the points of the route.', tapWander: 'Tap the map: it will walk around that point.', undo: 'Remove the last', clear: 'Clear', file: 'Open a GPX', noGpx: 'There are no points in this file.', speed: 'Speed', kinds: ['Walking', 'Running', 'Bike', 'Car', 'Other'], kmh: 'km/h', loop: 'At the end', loops: { once: 'Stop', back: 'Go back', round: 'Start again in a circle' }, radius: 'Radius (m)',
            more: 'More options', jitter: 'Small movements (m)', accuracy: 'Accuracy (m)', altitude: 'Altitude (m)', minutes: 'Switch off after (minutes, 0 = never)', joy: 'Joystick over the other apps', joyAsk: 'The joystick needs the permission “Display over other apps”.', joyBtn: 'Give the permission', start: 'Start', change: 'Apply', stop: 'Stop', on: 'On', paused: 'Paused', off: 'Off: the apps see the real place.', need: 'Choose a place first.', need2: 'A route needs at least two points.', left: 'switches off in', denied: 'Android does not allow it yet: Talvera is not the mock location app.', failed: 'The phone did not accept the position. Try again.',
            fav: 'Favourites', recent: 'Latest', save: 'Save to the favourites', name: 'Name', del: 'Remove', points: 'points', bad: 'Check the numbers.' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const btn = (textContent, onclick, className = 'btn small ghost') => el('button', { type: 'button', className, textContent, onclick });
    const KEY = 'vb_gps', SPEED = [5, 10, 18, 50], CMD = (cmd, more) => app.postMessage(JSON.stringify({ cmd, ...more }));
    let mem = {}; try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* broken: starts again */ }
    mem = { fav: Array.isArray(mem.fav) ? mem.fav : [], recent: Array.isArray(mem.recent) ? mem.recent : [], last: mem.last || {} };
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* full: only this time */ } };
    const plan = { mode: 'still', points: [], kmh: 5, loop: 'once', radius: 100, jitter: 2, accuracy: 5, altitude: 100, minutes: 0, joystick: false, ...mem.last };
    let state = {}, map = null, drawn = null, me = null, looked = false;

    // ---------- the map ----------
    const mapBox = el('div', { className: 'gp-map' }), say = el('p', { className: 'bad' }), status = el('p', { className: 'gp-state' }), facts = el('p', { className: 'hint' });
    say.setAttribute('role', 'alert'); status.setAttribute('role', 'status');
    function openMap() {
        map = L.map(mapBox, { minZoom: 2, maxZoom: 18, zoomControl: false, worldCopyJump: true }).setView([42, 12.5], 5);
        map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>');
        L.control.zoom({ position: 'topright', zoomInTitle: '+', zoomOutTitle: '−' }).addTo(map);
        const layer = new (window.VBMappe.tiles(() => ({})))({ keepBuffer: 1, updateWhenIdle: true });
        layer.on('tileunload', (e) => { if (e.tile.job) e.tile.job.stop.abort(); });
        layer.addTo(map); drawn = L.layerGroup().addTo(map);
        map.on('click', (e) => { const w = e.latlng.wrap(); put([+w.lat.toFixed(6), +w.lng.toFixed(6)]); });
        new ResizeObserver(() => map.invalidateSize()).observe(mapBox);
    }
    const mark = (at, cls) => L.marker(at, { icon: L.divIcon({ className: 'gp-dot ' + cls, iconSize: [18, 18] }), interactive: false, keyboard: false });
    function put(p) { if (plan.mode === 'route') { if (plan.points.length < MAX) plan.points.push(p); } else plan.points = [p]; draw(); }
    function look() { if (!map || !plan.points.length) return; if (plan.points.length > 1) map.fitBounds(L.latLngBounds(plan.points), { padding: [24, 24], maxZoom: 17 }); else map.setView(plan.points[0], Math.max(map.getZoom(), 15)); }
    function draw() {
        const p = plan.points, route = plan.mode === 'route';
        say.textContent = '';
        routeRow.hidden = !route; loopField.hidden = !route; radiusField.hidden = plan.mode !== 'wander'; speedField.hidden = kmhField.hidden = plan.mode === 'still' && !plan.joystick;
        if (!speedField.hidden) kmhField.hidden = speed.value !== '4';
        for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.value === plan.mode));
        tip.textContent = T[{ still: 'tapStill', route: 'tapRoute', wander: 'tapWander' }[plan.mode]];
        tip.hidden = !map;
        const m = length(p);
        facts.replaceChildren(...(route && p.length ? [String(p.length), ' ', el('span', { textContent: T.points }), ` · ${m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km'} · ${time(m / (plan.kmh / 3.6))}`] : p.length ? [el('span', { textContent: p[0].join(', '), translate: false })] : []));
        if (!map) return;
        drawn.clearLayers();
        if (route && p.length > 1) L.polyline(plan.loop === 'round' ? [...p, p[0]] : p, { className: 'gp-line', interactive: false }).addTo(drawn);
        if (plan.mode === 'wander' && p.length) L.circle(p[0], { radius: plan.radius, className: 'gp-area', interactive: false }).addTo(drawn);
        if (p.length) mark(p[0], 'start').addTo(drawn);
        if (route && p.length > 1) mark(p.at(-1), 'end').addTo(drawn);
    }

    // ---------- what to look for ----------
    const found = el('div', { className: 'gp-found' });
    const find = el('input', { className: 'input', type: 'search', maxLength: 500, placeholder: T.find, ariaLabel: T.find, autocomplete: 'off', enterKeyHint: 'search' });
    const goTo = (p) => { found.replaceChildren(); put(p); if (map) { map.setView(p, 15); } };
    const search = el('form', { className: 'gp-find', onsubmit: async (e) => {
        e.preventDefault(); say.textContent = ''; found.replaceChildren();
        const q = find.value.trim(), c = window.VBMappe.coords(q);
        if (c) { goTo([c.lat, c.lng]); return; }
        if (q.length < 2) return;
        if (!signed) { say.textContent = T.login; return; }
        try {
            const r = await (await fetch(`../api/meteo.php?places&city=${encodeURIComponent(q)}&lang=${it ? 'it' : 'en'}`)).json();
            if (!r.success && r.code !== 'bad_city') throw new Error(r.code);
            if (!r.places || !r.places.length) { say.textContent = T.none; return; }
            found.append(...r.places.map((p) => { const b = btn('', () => goTo([p.lat, p.lng])); b.append(el('b', { textContent: p.name }), ' ', el('span', { textContent: p.country })); b.translate = false; return b; }));
        } catch (err) { say.textContent = T.net; }
    } }, [find, el('button', { className: 'btn', textContent: T.go })]);
    const here = btn(T.here, () => navigator.geolocation.getCurrentPosition((g) => goTo([+g.coords.latitude.toFixed(6), +g.coords.longitude.toFixed(6)]), () => { say.textContent = T.none; }, { timeout: 15000 }));

    // ---------- the plan ----------
    const field = (label, x) => el('label', { className: 'md-field' }, [el('span', { textContent: label }), x]);
    const num = (key, min, max) => { const i = el('input', { className: 'input', type: 'number', inputMode: 'decimal', min, max, step: 'any', required: true, value: plan[key], oninput: () => { if (i.checkValidity()) { plan[key] = +i.value; draw(); } } }); return i; };
    const pick = (list, value, onchange) => { const s = el('select', { className: 'input' }, list.map(([v, textContent]) => el('option', { value: v, textContent }))); s.value = value; s.onchange = () => onchange(s.value); return s; };
    const tabs = el('div', { className: 'gp-tabs' }, ['still', 'route', 'wander'].map((m) => el('button', { type: 'button', className: 'btn small ghost', value: m, textContent: T[m], onclick: () => { plan.mode = m; if (m !== 'route') plan.points = plan.points.slice(-1); draw(); } })));
    const tip = el('p', { className: 'hint' });
    const file = el('input', { type: 'file', className: 'im-file', onchange: async () => { const p = file.files[0] && file.files[0].size < 3e7 ? gpx(await file.files[0].text()) : []; file.value = ''; if (!p.length) { say.textContent = T.noGpx; return; } plan.points = p; draw(); look(); } });
    const routeRow = el('div', { className: 'gp-row' }, [btn(T.undo, () => { plan.points.pop(); draw(); }), btn(T.clear, () => { plan.points = []; draw(); }), el('label', { className: 'btn small ghost' }, [T.file, file])]);
    const speed = pick(T.kinds.map((k, i) => [i, SPEED[i] ? `${k} (${SPEED[i]} km/h)` : k]), String(SPEED.includes(plan.kmh) ? SPEED.indexOf(plan.kmh) : 4), (v) => { if (SPEED[v]) plan.kmh = kmh.value = SPEED[v]; draw(); });
    const kmh = num('kmh', 0.1, 1200), speedField = field(T.speed, speed), kmhField = field(T.kmh, kmh), loopField = field(T.loop, pick(Object.entries(T.loops), plan.loop, (v) => { plan.loop = v; draw(); })), radiusField = field(T.radius, num('radius', 5, 50000));
    const joy = el('input', { type: 'checkbox', checked: plan.joystick, onchange: () => { plan.joystick = joy.checked; draw(); show(); } });
    const joyAsk = el('p', { className: 'gp-ask', hidden: true }, [el('span', { textContent: T.joyAsk }), ' ', btn(T.joyBtn, () => CMD('gps_overlay'))]);
    const form = el('form', { noValidate: true, onsubmit: (e) => { e.preventDefault(); start(); } }, [tabs, tip, routeRow, facts, el('div', { className: 'md-row' }, [speedField, kmhField, loopField, radiusField]),
        el('label', { className: 'gp-check' }, [joy, ' ', el('span', { textContent: T.joy })]), joyAsk,
        el('details', {}, [el('summary', { textContent: T.more }), el('div', { className: 'md-row' }, [field(T.jitter, num('jitter', 0, 100)), field(T.accuracy, num('accuracy', 1, 500)), field(T.altitude, num('altitude', -500, 20000)), field(T.minutes, num('minutes', 0, 10000))])])]);
    const go = btn(T.start, () => start(), 'btn'), stop = btn(T.stop, () => CMD('gps_stop'), 'btn ghost');
    form.append(el('div', { className: 'gp-row gp-go' }, [go, stop]));
    function start() {
        say.textContent = '';
        if (!plan.points.length) { say.textContent = T.need; return; }
        if (plan.mode === 'route' && plan.points.length < 2) { say.textContent = T.need2; return; }
        if ([...form.elements].some((x) => x.willValidate && !x.closest('[hidden]') && !x.checkValidity())) { say.textContent = T.bad; return; }
        mem.last = { ...plan };
        const key = JSON.stringify(plan.points);
        mem.recent = [{ ...plan, at: Date.now() }, ...mem.recent.filter((x) => JSON.stringify(x.points) !== key)].slice(0, 6);
        keep(); lists();
        CMD('gps_start', { plan });
    }

    // ---------- favourites and latest: on this phone only ----------
    const saved = el('section', { className: 'gp-saved' });
    const label = (p) => p.name || (p.mode === 'route' ? `${T.route}, ${(length(p.points) / 1000).toFixed(1)} km` : `${T[p.mode]}, ${p.points[0].map((x) => x.toFixed(4)).join(', ')}`);
    const use = (p) => { const { name, at, ...rest } = p; Object.assign(plan, rest, { points: rest.points.map((x) => [...x]) }); keep(); mem.last = plan; for (const [i, k] of inputs) i.value = plan[k]; joy.checked = plan.joystick; loopField.querySelector('select').value = plan.loop; speed.value = String(SPEED.includes(plan.kmh) ? SPEED.indexOf(plan.kmh) : 4); draw(); look(); mapBox.scrollIntoView({ block: 'nearest' }); };
    const inputs = [[kmh, 'kmh'], ...[['jitter', T.jitter], ['accuracy', T.accuracy], ['altitude', T.altitude], ['minutes', T.minutes], ['radius', T.radius]].map(([k, t]) => [[...form.querySelectorAll('.md-field')].find((f) => f.firstChild.textContent === t).querySelector('input'), k])];
    const name = el('input', { className: 'input', type: 'text', maxLength: 60, placeholder: T.name, ariaLabel: T.name });
    function lists() {
        const list = (title, items, key) => (items.length ? [el('h2', { textContent: title }), el('ul', {}, items.map((p) => el('li', {}, [el('button', { type: 'button', className: 'gp-use', translate: false, textContent: label(p), onclick: () => use(p) }), (() => { const b = btn('✕', () => { mem[key].splice(mem[key].indexOf(p), 1); keep(); lists(); }); b.title = b.ariaLabel = T.del; return b; })()])))] : []);
        saved.replaceChildren(el('form', { className: 'gp-find', onsubmit: (e) => { e.preventDefault(); if (!plan.points.length) { say.textContent = T.need; return; } mem.fav.unshift({ ...plan, points: plan.points.map((x) => [...x]), name: name.value.trim() }); mem.fav.length = Math.min(mem.fav.length, 50); name.value = ''; keep(); lists(); } }, [name, el('button', { className: 'btn ghost', textContent: T.save })]), ...list(T.fav, mem.fav, 'fav'), ...list(T.recent, mem.recent, 'recent'));
    }

    // ---------- the answers of the app ----------
    const setup = el('section', { className: 'gp-setup', hidden: true }, [el('h2', { textContent: T.setup }), el('ol', {}, [el('li', { textContent: T.s1 }), el('li', { textContent: T.s2 })]), btn(T.dev, () => CMD('gps_dev'), 'btn')]);
    function show() {
        setup.hidden = state.allowed !== false;
        joyAsk.hidden = !plan.joystick || state.overlay !== false;
        stop.hidden = !state.on; go.textContent = state.on ? T.change : T.start;
        status.classList.toggle('on', !!state.on);
        status.replaceChildren(...(state.on ? [el('b', { textContent: state.paused ? T.paused : T.on }), ` · ${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}`, ...(state.kmh >= 0.1 ? [` · ${state.kmh.toFixed(1)} km/h`] : []), ...(state.left > 0 ? [' · ', el('span', { textContent: T.left }), ` ${Math.ceil(state.left / 60)} min`] : [])] : [el('span', { textContent: T.off })]));
        if (!map) return;
        if (!state.on) { if (me) me.remove(); me = null; return; }
        if (me) me.setLatLng([state.lat, state.lng]); else me = mark([state.lat, state.lng], 'me').addTo(map);
        if (!looked) { looked = true; if (!plan.points.length) map.setView([state.lat, state.lng], 15); }
    }
    app.addEventListener('message', ({ data }) => {
        if (!String(data).startsWith('gps ')) return;
        try { state = JSON.parse(data.slice(4)); } catch (e) { return; }
        if (state.error) say.textContent = T[state.error] || T.failed;
        show();
    });
    const ask = () => { if (!document.hidden) CMD('gps_state'); };
    root.append(setup, status, search, found, ...(signed ? [mapBox] : [el('p', { className: 'hint', textContent: T.login })]), el('div', { className: 'gp-row' }, [here]), say, form, saved);
    if (signed) openMap();
    lists(); draw(); look(); show(); ask();
    setInterval(ask, 1000);
    document.addEventListener('visibilitychange', ask);
})();
