// js/strumenti.js — the list of the tools: the search box, and the old addresses (#strumento-cron) that now are ?tool=cron. Without JavaScript the whole list is there.
(() => {
    const links = [...document.querySelectorAll('a[data-tool]')];
    const old = links.find((a) => location.hash === '#strumento-' + a.dataset.tool);
    if (old) { location.replace(old.href); return; }
    const box = document.getElementById('tool-search'), none = document.getElementById('tool-none');
    const filter = () => {
        for (const a of links) a.hidden = !vbFind(a.textContent + ' ' + a.dataset.k, box.value);   // js/scrivania.js
        for (const g of document.querySelectorAll('.group')) g.hidden = !g.querySelector('a:not([hidden])');
        none.hidden = links.some((a) => !a.hidden);
    };
    box.addEventListener('input', filter);
    if (box.value) filter();   // the browser puts the text back after "back"
})();
