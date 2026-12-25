// hunter.js — admin page: hardware-hunter finds as cards. Every text goes in with textContent (titles are untrusted).
(() => {
    const D = JSON.parse(document.getElementById('hu-data').textContent);
    const T = D.i18n;
    const $ = (id) => document.getElementById(id);
    const list = $('hu-list'), q = $('hu-q'), src = $('hu-src'), sale = $('hu-sale'), tabs = $('hu-tabs'), seg = $('hu-sort');
    const isAuction = (r) => r.sale === 'auction';
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    // Older files have no category: fall back to a title guess.
    const COMP = /\b(ram|sodimm|so-dimm|ssd|nvme|hdd|caricatore|alimentatore|batteria|tastiera|display|schermo|ventola|dissipatore)\b/i;
    const isComp = (r) => r.category ? r.category === 'component' : COMP.test(r.title);
    const ts = (r) => Date.parse(r.first_seen) || 0;
    const safeHref = (u) => /^https?:\/\//i.test(u) ? u : '';
    const rtf = new Intl.RelativeTimeFormat(document.documentElement.lang || 'it', { numeric: 'auto' });
    const ago = (ms) => {
        const s = (Date.now() - ms) / 1000;
        if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), 'minute');
        if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
        return rtf.format(-Math.round(s / 86400), 'day');
    };
    let tab = 0, byPrice = false;
    $('hu-bar').addEventListener('submit', (e) => e.preventDefault());   // Enter in the filter must not reload the page

    $('hu-updated').textContent = D.mtime ? T.updated + ' ' + ago(D.mtime * 1000) : T.empty;
    const opt = (v, t) => { const o = el('option', '', t); o.value = v; src.appendChild(o); };
    opt('', T.all);
    [...new Set(D.rows.map((r) => r.source).filter(Boolean))].sort().forEach((s) => opt(s, s));
    ['', 'fixed', 'auction'].forEach((v, i) => { const o = el('option', '', T.sale[i]); o.value = v; sale.appendChild(o); });

    // Tabs: 0 boards/mini PC/laptops, 1 components, 2 saved, 3 removed. Removed ones only show in their tab.
    const inTab = (r, i) => i === 3 ? r.hidden : !r.hidden && (i === 2 ? r.saved : !r.gone && isComp(r) === (i === 1));
    const counters = [];
    T.tabs.forEach((t, i) => {
        const b = el('button', 'hu-tab', t); b.type = 'button'; b.setAttribute('role', 'tab');
        counters.push(b.appendChild(el('span', 'n')));
        b.addEventListener('click', () => { tab = i; paint(); render(); });
        tabs.appendChild(b);
    });
    const count = () => counters.forEach((n, i) => { n.textContent = String(D.rows.filter((r) => inTab(r, i)).length); });
    T.sort.forEach((t, i) => {
        const b = el('button', '', t); b.type = 'button';
        b.addEventListener('click', () => { byPrice = i === 1; paint(); render(); });
        seg.appendChild(b);
    });
    const paint = () => {
        [...tabs.children].forEach((b, i) => b.setAttribute('aria-selected', i === tab));
        [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', (i === 1) === byPrice));
    };

    // Flip a flag now, tell the server, roll back if it refuses.
    function toggle(r, list, on) {
        const key = list === 'saved' ? 'saved' : 'hidden';
        r[key] = on; count(); render();
        fetch('../api/hunter_hide.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: r.url, list, on }) })
            .then((res) => { if (!res.ok) throw new Error(res.status); })
            .catch(() => { r[key] = !on; count(); render(); });
    }
    const iconBtn = (cls, text, label, fn) => {
        const b = el('button', 'hu-act ' + cls, text); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
        b.addEventListener('click', fn); return b;
    };

    function card(r) {
        const href = safeHref(r.url);
        const box = el('div', 'hu-item');
        const c = el(href ? 'a' : 'div', 'hu-card');
        if (href) { c.href = href; c.target = '_blank'; c.rel = 'noopener noreferrer nofollow'; }
        const acts = el('div', 'hu-acts');
        if (r.hidden) acts.appendChild(iconBtn('restore', '↺', T.restore, () => toggle(r, 'hidden', false)));
        else {
            acts.appendChild(iconBtn('save' + (r.saved ? ' on' : ''), r.saved ? '★' : '☆', r.saved ? T.unsave : T.save, () => toggle(r, 'saved', !r.saved)));
            acts.appendChild(iconBtn('hide', '✕', T.hide, () => toggle(r, 'hidden', true)));
        }
        box.append(c, acts);
        if (r.gone) c.classList.add('is-gone');
        const fresh = ts(r) && Date.now() - ts(r) < 7200e3;
        if (fresh) c.classList.add('is-new');
        const p = el('div', 'hu-price', r.price === null ? '?' : (Number.isInteger(r.price) ? r.price : r.price.toFixed(2)) + (r.currency === 'EUR' || !r.currency ? ' €' : ''));
        if (r.currency && r.currency !== 'EUR') p.appendChild(el('small', '', r.currency));
        c.appendChild(p);
        c.appendChild(el('div', 'hu-title', r.title));
        const m = el('div', 'hu-meta');
        if (r.gone) m.appendChild(el('span', 'hu-badge gone', T.sold));
        if (fresh) m.appendChild(el('span', 'hu-badge new', T.new));
        if (isAuction(r)) {
            c.classList.add('is-auction');
            const end = Date.parse(r.ends);
            m.appendChild(el('span', 'hu-badge auction', T.auction + (end ? ' · ' + T.ends + ' ' + rtf.format(Math.round((end - Date.now()) / 3600e3), 'hour') : '')));
        }
        if (r.source) m.appendChild(el('span', 'hu-badge src', r.source));
        if (r.ddr4_flag && r.ddr4_flag !== 'yes') m.appendChild(el('span', 'hu-badge', 'DDR4 ' + r.ddr4_flag));
        const bits = [r.location, ts(r) ? ago(ts(r)) : ''].filter(Boolean).join(' · ');
        if (bits) m.appendChild(el('span', '', bits));
        c.appendChild(m);
        return box;
    }

    function render() {
        const needle = q.value.trim().toLowerCase();
        const rows = D.rows.filter((r) => inTab(r, tab) && (!src.value || r.source === src.value)
            && (!sale.value || (sale.value === 'auction') === isAuction(r))
            && (!needle || (r.title + ' ' + r.location + ' ' + r.query).toLowerCase().includes(needle)));
        rows.sort(byPrice ? (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) : (a, b) => ts(b) - ts(a));
        list.replaceChildren(...(rows.length ? rows.map(card) : [el('p', 'hu-empty', T.empty)]));
    }
    q.addEventListener('input', render);
    src.addEventListener('change', render);
    sale.addEventListener('change', render);
    count(); paint(); render();
})();
