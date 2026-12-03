// hunter.js — admin page: table of hardware-hunter listings. Every text goes in with textContent (titles are untrusted).
(() => {
    const D = JSON.parse(document.getElementById('hu-data').textContent);
    const T = D.i18n;
    const list = document.getElementById('hu-list');
    const q = document.getElementById('hu-q');
    const src = document.getElementById('hu-src');
    const sortBtn = document.getElementById('hu-sort');
    let byPrice = false;
    let tab = 0; // 0 = boards/mini PC/laptops, 1 = components
    const tabs = document.getElementById('hu-tabs');
    const isComp = (r) => r.category === 'component';
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

    document.getElementById('hu-updated').textContent = D.mtime ? T.updated + ': ' + new Date(D.mtime * 1000).toLocaleString() : T.empty;
    const opt = (v, t) => { const o = el('option', '', t); o.value = v; src.appendChild(o); };
    opt('', T.all);
    [...new Set(D.rows.map((r) => r.source).filter(Boolean))].sort().forEach((s) => opt(s, s));
    T.tabs.forEach((t, i) => {
        const b = el('button', 'nav-btn', t); b.type = 'button'; b.setAttribute('role', 'tab');
        b.addEventListener('click', () => { tab = i; paintTabs(); render(); });
        tabs.appendChild(b);
    });
    const paintTabs = () => [...tabs.children].forEach((b, i) => b.setAttribute('aria-selected', i === tab));
    paintTabs();
    const label = () => { sortBtn.textContent = byPrice ? '€ ↑' : '⏱ ↓'; sortBtn.setAttribute('aria-pressed', byPrice); };

    const ts = (r) => Date.parse(r.first_seen) || 0;
    const safeHref = (u) => /^https?:\/\//i.test(u) ? u : '';

    function render() {
        const needle = q.value.trim().toLowerCase();
        const rows = D.rows.filter((r) => (isComp(r) === (tab === 1)) && (!src.value || r.source === src.value) && (!needle || (r.title + ' ' + r.location + ' ' + r.query).toLowerCase().includes(needle)));
        rows.sort(byPrice ? (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) : (a, b) => ts(b) - ts(a));
        list.replaceChildren();
        if (!rows.length) { list.appendChild(el('p', 'term-muted', T.empty)); return; }
        for (const r of rows) {
            const row = el('div', 'au-row');
            const left = el('div');
            left.appendChild(el('div', 'au-name', r.title));
            left.appendChild(el('div', 'term-muted', [r.source, r.location, r.first_seen].filter(Boolean).join(' · ')));
            const tags = el('div', 'au-tags');
            if (ts(r) && D.now - ts(r) / 1000 < 7200) tags.appendChild(el('span', 'au-tag ok', T.new));
            if (r.ddr4_flag) tags.appendChild(el('span', 'au-tag', 'DDR4 ' + r.ddr4_flag));
            tags.appendChild(el('span', 'au-tag', r.price === null ? '?' : r.price.toFixed(2) + ' ' + (r.currency || '')));
            const href = safeHref(r.url);
            if (href) { const a = el('a', 'au-tag', T.open); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; tags.appendChild(a); }
            row.append(left, tags);
            list.appendChild(row);
        }
    }
    q.addEventListener('input', render);
    src.addEventListener('change', render);
    sortBtn.addEventListener('click', () => { byPrice = !byPrice; label(); render(); });
    label(); render();
})();
