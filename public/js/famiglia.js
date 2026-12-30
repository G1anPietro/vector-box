// js/famiglia.js — pages/famiglia.php: the page asks for itself again every 30 seconds while it is looked at, and turns a machine on.
(() => {
    'use strict';
    const T = (en, it) => (document.documentElement.lang === 'it' ? it : en);
    const msg = document.getElementById('fa-msg');
    let waking = null;   // {name, until}: just asked to turn on, looked at more often

    async function refresh() {
        const r = await fetch(location.href, { cache: 'no-store' });
        const now = r.ok && new DOMParser().parseFromString(await r.text(), 'text/html').getElementById('fam');
        if (!now) throw new Error();
        const fam = document.getElementById('fam'), open = document.getElementById('fa-quiet')?.open, focus = document.activeElement?.dataset?.wake;
        fam.replaceChildren(...now.childNodes);
        const quiet = document.getElementById('fa-quiet');
        if (quiet && open) quiet.open = true;
        const button = (name) => [...fam.querySelectorAll('[data-wake]')].find((b) => b.dataset.wake === name);
        if (focus) button(focus)?.focus();
        if (!waking) return;
        if (!button(waking.name)) { msg.textContent = T(`${waking.name} is on.`, `${waking.name} è accesa.`); waking = null; }
        else if (Date.now() > waking.until) { msg.textContent = T(`${waking.name} has not answered after two minutes.`, `${waking.name} non ha risposto dopo due minuti.`); waking = null; }
        else button(waking.name).disabled = true;
    }
    async function round() {
        if (!document.hidden) await refresh().catch(() => { /* no network: the next round */ });
        setTimeout(round, waking ? 5000 : 30000);
    }
    setTimeout(round, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });

    document.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-wake]');
        if (!b) return;
        const name = b.dataset.wake;
        b.disabled = true;
        try {
            const r = await (await fetch('../api/famiglia.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'wake', name }) })).json();
            if (!r.success) throw new Error();
            waking = { name, until: Date.now() + 120000 };
            msg.textContent = T(`Signal sent: ${name} usually answers in about 35 seconds.`, `Segnale inviato: ${name} di solito risponde in circa 35 secondi.`);
            setTimeout(() => refresh().catch(() => {}), 5000);
        } catch (err) {
            b.disabled = false;
            msg.textContent = T('The signal was not sent: try again.', 'Il segnale non è partito: riprova.');
        }
    });
})();
