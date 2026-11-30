// js/strumenti.js — the tools page layout: a list of tools on the side, one tool at a time on the right, a search box over the list.
// Without JavaScript every tool stays visible one under the other. The chosen tool lives in the address (#strumento-cron), so a link opens it.
(() => {
    const links = [...document.querySelectorAll('#tool-list a[data-tool]')];
    const sections = new Map([...document.querySelectorAll('section.tool')].map((s) => [s.id.replace('strumento-', ''), s]));
    if (!links.length || !sections.size) return;
    document.documentElement.classList.add('tools-js');
    const fromHash = () => { const id = location.hash.replace(/^#strumento-/, ''); return sections.has(id) ? id : links[0].dataset.tool; };
    function show(id) {
        for (const [k, s] of sections) s.hidden = k !== id;
        for (const a of links) { if (a.dataset.tool === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
    }
    window.addEventListener('hashchange', () => { show(fromHash()); window.scrollTo({ top: 0 }); });
    show(fromHash());
    const box = document.getElementById('tool-search');
    const none = document.getElementById('tool-none');
    const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (box) box.addEventListener('input', () => {
        const q = norm(box.value.trim());
        let shown = 0;
        for (const a of links) {
            const sec = sections.get(a.dataset.tool);
            const hit = q === '' || norm(a.textContent + ' ' + (sec ? sec.querySelector('.hint').textContent : '')).includes(q);
            a.hidden = !hit; if (hit) shown++;
        }
        if (none) none.hidden = shown > 0;
    });
})();
