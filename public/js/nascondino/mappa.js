// public/js/nascondino/mappa.js — the map of "Hide and seek in town": Leaflet with the pictures of api/mappa.php (OpenStreetMap, through this site) and
// what the hints rule out. window.HideMap(token) -> { el, pick(place, radius, near, start, onPick), show(match) }. It knows nothing of the rules of the game.
// The element is made once and moved from screen to screen: app.js builds the page again at every change, a map must not start from zero each time.
window.HideMap = (token) => {
    'use strict';
    const L = window.L, R = 6371000, rad = Math.PI / 180;
    const el = document.createElement('div');
    el.className = 'hs-map';

    // ---------- geometry: metres around a place, good for a few kilometres ----------
    const shift = (p, north, east) => [p[0] + north / R / rad, p[1] + east / R / rad / Math.cos(p[0] * rad)];
    const metres = (from, to) => [(to[0] - from[0]) * rad * R, (to[1] - from[1]) * rad * R * Math.cos(from[0] * rad)];
    const ring = (c, r) => Array.from({ length: 72 }, (_, i) => shift(c, r * Math.cos(i * 5 * rad), r * Math.sin(i * 5 * rad)));
    const FAR = 60000;
    const box = (c) => [shift(c, -FAR, -FAR), shift(c, -FAR, FAR), shift(c, FAR, FAR), shift(c, FAR, -FAR)];
    /** Everything on one side of the line through p; (n, e) points into the side that is taken. */
    function half(p, n, e) {
        const len = Math.hypot(n, e) || 1, u = [n / len, e / len], at = (a, b) => shift(p, u[0] * a - u[1] * b, u[1] * a + u[0] * b);
        return [at(0, -FAR), at(0, FAR), at(FAR, FAR), at(FAR, -FAR)];
    }
    /** Where the hider is NOT, after this hint. */
    function excluded(c) {
        if (c.kind === 'compass' && c.c) return half(c.c, { n: -1, s: 1 }[c.ans] || 0, { e: -1, w: 1 }[c.ans] || 0);
        if (c.kind === 'walk' && c.a) {
            const [n, e] = metres(c.a, c.b), k = c.ans === 'hot' ? -1 : 1;
            return half(shift(c.a, n / 2, e / 2), n * k, e * k);
        }
        if (!c.c) return null;                                              // a question answered in words
        return c.ans === 'no' ? ring(c.c, c.r) : [box(c.c), ring(c.c, c.r)];   // "yes" and the circle of a late answer: everything outside
    }

    // ---------- the pictures ----------
    // Four at a time and again after "too many requests": a screen of map is twenty requests at once, and the web server counts them.
    const queue = [];
    let busy = 0;
    function next() {
        while (busy < 4 && queue.length) {
            const job = queue.shift();
            if (job.stop.signal.aborted) continue;
            busy++;
            load(job).finally(() => { busy--; next(); });
        }
    }
    async function load(job, tries = 0) {
        const { x, y, z } = job.at;
        try {
            const res = await fetch(`../api/mappa.php?z=${z}&x=${x}&y=${y}`, { headers: { 'X-Spia-Device': token() || '' }, credentials: 'same-origin', signal: AbortSignal.any ? AbortSignal.any([job.stop.signal, AbortSignal.timeout(12000)]) : job.stop.signal });
            if (!res.ok) throw Object.assign(new Error(String(res.status)), { final: res.status !== 429 && res.status < 500 });
            const url = URL.createObjectURL(await res.blob());
            job.img.onload = () => { URL.revokeObjectURL(url); job.done(null, job.img); };
            job.img.onerror = () => { URL.revokeObjectURL(url); job.done(new Error('picture'), job.img); };
            job.img.src = url;
        } catch (e) {   // a weak network outdoors: again, a little later each time
            if (e.final || tries >= 5 || job.stop.signal.aborted) job.done(e, job.img);
            else { await new Promise((r) => setTimeout(r, (700 + Math.random() * 900) * (tries + 1))); if (!job.stop.signal.aborted) return load(job, tries + 1); }
        }
        return null;
    }
    const Tiles = L && L.GridLayer.extend({
        createTile(at, done) {
            const img = document.createElement('img');
            img.alt = '';
            img.job = { at, img, done, stop: new AbortController() };
            queue.push(img.job);
            setTimeout(next, 0);
            return img;
        },
    });

    // ---------- the map ----------
    let map = null, layer = null, where = '', onTap = null, watched = null;
    function open() {
        if (map) return;
        map = L.map(el, { minZoom: 11, maxZoom: 18, zoomSnap: 0.5, zoomControl: false, worldCopyJump: true });
        map.attributionControl.setPrefix(false).addAttribution('<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>');
        L.control.zoom({ position: 'topright', zoomInTitle: '+', zoomOutTitle: '−' }).addTo(map);
        const tiles = new Tiles({ minNativeZoom: 11, keepBuffer: 1, updateWhenIdle: true });
        tiles.on('tileunload', (e) => { if (e.tile.job) e.tile.job.stop.abort(); });
        tiles.addTo(map);
        // one pane for what is ruled out: ten hints on top of each other are as dark as one
        map.createPane('no').classList.add('hs-no');
        layer = L.layerGroup().addTo(map);
        map.on('click', (e) => { if (onTap) onTap([e.latlng.lat, e.latlng.lng]); });
        watched = new ResizeObserver(() => map.invalidateSize());
        watched.observe(el);
    }
    /** Looks at the area, once per place and size: a redraw does not take the map out of somebody's hand. */
    function frame(c, r, more = []) {
        const key = [c, r, el.dataset.mode, more.map((p) => p.name)].join();
        if (key === where) return;
        where = key;
        const go = () => { map.invalidateSize(); map.fitBounds(L.latLngBounds([...ring(c, r), ...more.map((p) => [p.lat, p.lng])]), { animate: false, padding: [8, 8] }); };
        if (!map._loaded) map.setView(c, 15, { animate: false });
        if (el.isConnected) go(); else requestAnimationFrame(go);
    }
    const shape = (points, cls, more = {}) => L.polygon(points, { className: cls, interactive: false, ...more }).addTo(layer);
    function dot(at, cls, label) {
        const i = document.createElement('span');
        i.textContent = label || '';
        L.marker(at, { icon: L.divIcon({ className: 'hs-dot ' + cls, html: i, iconSize: [18, 18] }), interactive: false, keyboard: false, zIndexOffset: cls === 'me' ? 500 : 0 }).addTo(layer);
    }

    return {
        el,
        /** The settings: tap to put the middle of the area. No place yet: a look around `near` (the phone), or a wide one at `start`. */
        pick(place, radius, near, start, tap) {
            open();
            el.dataset.mode = 'pick';
            onTap = tap;
            layer.clearLayers();
            if (place) { shape(ring(place, radius), 'hs-area'); dot(place, 'middle'); frame(place, radius); } else if (near) { dot(near, 'me'); frame(near, 1500); } else frame(start, 9000);
        },
        /** The match: { area, radius, me, spot, clues, team, strays, spots, from }. Places are [lat, lng]; names are plain text. */
        show(m) {
            open();
            el.dataset.mode = 'play';
            onTap = null;
            layer.clearLayers();
            shape([box(m.area), ring(m.area, m.radius)], 'hs-out');
            for (const c of m.clues || []) { const no = excluded(c); if (no) shape(no, 'hs-ruled', { pane: 'no', renderer: ruled() }); }
            shape(ring(m.area, m.radius), 'hs-area');
            for (const c of m.clues || []) {   // the line of each hint, so that one can tell them apart
                if (c.c && c.r) shape(ring(c.c, c.r), 'hs-line');
                if (c.a) L.polyline([c.a, c.b], { className: 'hs-line', interactive: false }).addTo(layer);
            }
            if (m.from) { dot(m.from, 'from'); if (m.me) L.polyline([m.from, m.me], { className: 'hs-line', interactive: false }).addTo(layer); }
            if (m.spot) dot(m.spot, 'spot');
            for (const p of m.team || []) dot([p.lat, p.lng], 'team' + (p.old ? ' old' : ''), p.name);
            for (const p of m.strays || []) dot([p.lat, p.lng], 'stray', p.name);
            for (const p of m.spots || []) dot([p.lat, p.lng], 'stray', p.name);
            if (m.me) dot(m.me, 'me');
            frame(m.area, m.radius, m.strays);   // somebody outside the circle: the map makes room for them
        },
        /** Back to the whole area, or to a place. */
        look(at) { if (map) map.setView(at, Math.max(15, map.getZoom())); },
    };

    function ruled() { return map.hsRuled || (map.hsRuled = L.svg({ pane: 'no', padding: 0.6 })); }
};
