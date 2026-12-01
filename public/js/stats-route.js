// public/js/stats-route.js — the packet map of the admin statistics: asks api/traceroute.php for the route and draws it on an SVG world
// (outlines from assets/stats/world.json, no tiles, no library), one dot per hop, animated lines between them, a table beside it.
// Exported for the tests: window.routeBuild(hops) turns the answer into {points, segments, rows} (pure, no DOM).
(() => {
    'use strict';
    const NS = 'http://www.w3.org/2000/svg';
    const it = document.documentElement.lang === 'it';
    const MSG = {
        slow_down: ['Too many traces: wait a minute.', 'Troppe tracce: aspetta un minuto.'],
        busy: ['Another trace is running: try again in a few seconds.', 'Un\'altra traccia è in corso: riprova tra qualche secondo.'],
        private_ip: ['Your address is private or reserved: it cannot be traced from the internet. Pick a site.', 'Il tuo indirizzo è privato o riservato: non si può tracciare da internet. Scegli un sito.'],
        no_tool: ['This server has no traceroute, tracepath or mtr installed.', 'Questo server non ha traceroute, tracepath né mtr installati.'],
        no_result: ['No result: the server may not be allowed to send these packets.', 'Nessun risultato: il server potrebbe non poter inviare questi pacchetti.'],
        other: ['The trace failed.', 'La traccia non è riuscita.'],
    };
    const msg = (code) => (MSG[code] || MSG.other)[it ? 1 : 0];

    /** hops (as the API gives them) -> points to draw (several hops in one country are spread a little), segments between located hops, table rows. */
    function routeBuild(hops) {
        const seen = new Map(), points = [], segments = [], rows = [];
        let prev = null, lost = 0;
        for (const h of hops) {
            rows.push({ n: h.n, ip: h.ip, ms: h.ms, lost: h.ip === null, place: h.private ? null : h.country, private: !!h.private });
            if (h.ip === null) { lost++; continue; }
            if (h.x === null || h.y === null) continue;            // private address or country not drawn: listed, but no place
            const key = h.x + ',' + h.y, k = seen.get(key) || 0; seen.set(key, k + 1);
            const a = k * 2.4, r = k ? 1.2 + 0.5 * k : 0;           // second, third... hop of the same country go round the middle
            const p = { n: h.n, x: Math.round((h.x + Math.cos(a) * r) * 10) / 10, y: Math.round((h.y + Math.sin(a) * r) * 10) / 10 };
            points.push(p);
            if (prev) segments.push({ from: prev, to: p, gap: lost > 0 });
            prev = p; lost = 0;
        }
        return { points, segments, rows };
    }
    window.routeBuild = routeBuild;

    const root = document.getElementById('route');
    if (!root) return;
    const svg = document.getElementById('route-map');
    const body = document.querySelector('#route-table tbody');
    const status = document.getElementById('route-status');
    const go = document.getElementById('route-go');
    let target = 'me', timers = [];
    const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

    fetch(root.dataset.world).then((r) => r.json()).then((w) => {
        const g = el('g', {});
        for (const cc in w.countries) g.appendChild(el('path', { d: w.countries[cc].d, class: 'land' }));
        svg.insertBefore(g, svg.firstChild);
    }).catch(() => { /* no outlines: the route is still drawn */ });

    document.getElementById('route-targets').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-t]');
        if (!b) return;
        target = b.dataset.t;
        for (const x of document.querySelectorAll('#route-targets button')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
    });

    function clear() {
        timers.forEach(clearTimeout); timers = [];
        svg.querySelectorAll('.route').forEach((n) => n.remove());
        body.replaceChildren();
    }

    function draw(hops) {
        const { points, segments, rows } = routeBuild(hops);
        const layer = el('g', { class: 'route' });
        svg.appendChild(layer);
        const rowEl = new Map();
        for (const r of rows) {
            const tr = document.createElement('tr');
            if (r.lost) tr.className = 'hop-lost';
            const cells = [r.n, r.ip === null ? '*' : r.ip, r.ms === null ? '–' : r.ms.toFixed(1) + ' ms', r.private ? (it ? 'rete privata' : 'private network') : (r.place || '–')];
            for (const c of cells) { const td = document.createElement('td'); td.textContent = String(c); tr.appendChild(td); }
            body.appendChild(tr); rowEl.set(r.n, tr);
        }
        const step = 260;
        const lit = (n) => { body.querySelectorAll('.hop-on').forEach((x) => x.classList.remove('hop-on')); const t = rowEl.get(n); if (t) t.classList.add('hop-on'); };
        points.forEach((p, i) => {
            timers.push(setTimeout(() => {
                if (i > 0) {
                    const s = segments[i - 1];
                    layer.appendChild(el('line', { x1: s.from.x, y1: s.from.y, x2: s.to.x, y2: s.to.y, class: 'seg' + (s.gap ? ' gap' : '') }));
                }
                const d = el('circle', { cx: p.x, cy: p.y, r: 1.6, class: 'dot' + (i === points.length - 1 ? ' end' : '') });
                const t = el('title', {}); t.textContent = '#' + p.n; d.appendChild(t);
                d.addEventListener('pointerenter', () => lit(p.n));
                layer.appendChild(d); lit(p.n);
            }, i * step));
        });
        return points.length;
    }

    go.addEventListener('click', async () => {
        clear(); go.disabled = true; status.textContent = it ? 'Traccia in corso (fino a 20 secondi)…' : 'Tracing (up to 20 seconds)…';
        try {
            const r = await fetch(root.dataset.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target }) });
            const j = await r.json().catch(() => ({}));
            if (!j.success) { status.textContent = msg(j.code); return; }
            const n = draw(j.hops);
            status.textContent = (it ? j.hops.length + ' hop' : j.hops.length + ' hops') + (j.partial ? (it ? ' (interrotta dopo 18 s)' : ' (stopped after 18 s)') : '')
                + (n === 0 ? (it ? ': nessun punto da mostrare sulla mappa' : ': nothing to place on the map') : '') + (j.geo ? '' : (it ? '. Database dei paesi assente: niente punti.' : '. No country database: no dots.'));
        } catch (e) {
            status.textContent = msg('other');
        } finally { go.disabled = false; }
    });
})();
