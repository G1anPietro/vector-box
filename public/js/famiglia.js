// js/famiglia.js — pages/famiglia.php: the page asks for itself again every 30 seconds while it is looked at, turns a machine on and commands it.
(() => {
    'use strict';
    const T = (en, it) => (document.documentElement.lang === 'it' ? it : en);
    const msg = document.getElementById('fa-msg');
    let waking = null;   // {name, until, dark}: just asked to turn on, looked at more often; dark: when it answers its monitor goes off

    const post = async (action, name) => (await fetch('../api/famiglia.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, name }) })).json();
    const id = (b) => [b.dataset.wake, b.dataset.do, b.dataset.name, 'dark' in b.dataset].join('|');

    async function refresh() {
        const r = await fetch(location.href, { cache: 'no-store' });
        const now = r.ok && new DOMParser().parseFromString(await r.text(), 'text/html').getElementById('fam');
        if (!now) throw new Error();
        const fam = document.getElementById('fam'), open = document.getElementById('fa-quiet')?.open, focus = document.activeElement?.closest('[data-wake], [data-do]');
        fam.replaceChildren(...now.childNodes);
        const quiet = document.getElementById('fa-quiet');
        if (quiet && open) quiet.open = true;
        if (focus) [...fam.querySelectorAll('[data-wake], [data-do]')].find((b) => id(b) === id(focus))?.focus();
        if (!waking) return;
        const { name, until, dark } = waking, off = [...fam.querySelectorAll('[data-wake]')].filter((b) => b.dataset.wake === name);
        if (!off.length) {
            if (!dark || (await post('monitor_off', name)).success) { msg.textContent = dark ? T(`${name} is on, its monitor is off.`, `${name} è accesa, a monitor spento.`) : T(`${name} is on.`, `${name} è accesa.`); waking = null; }
            else if (Date.now() > until + 120000) { msg.textContent = T(`${name} is on, but its monitor did not go off.`, `${name} è accesa, ma il monitor non si è spento.`); waking = null; }   // it answers to ping before it takes commands
        } else if (Date.now() > until) { msg.textContent = T(`${name} has not answered after two minutes.`, `${name} non ha risposto dopo due minuti.`); waking = null; }
        else off.forEach((b) => { b.disabled = true; });
    }
    async function round() {
        if (!document.hidden) await refresh().catch(() => { /* no network: the next round */ });
        setTimeout(round, waking ? 5000 : 30000);
    }
    setTimeout(round, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });

    async function wake(b) {
        const name = b.dataset.wake;
        b.disabled = true;
        try {
            if (!(await post('wake', name)).success) throw new Error();
            waking = { name, until: Date.now() + 120000, dark: 'dark' in b.dataset };
            msg.textContent = T(`Signal sent: ${name} usually answers in about 35 seconds.`, `Segnale inviato: ${name} di solito risponde in circa 35 secondi.`)
                + (waking.dark ? ' ' + T('Keep this page open until the monitor is off.', 'Tieni aperta questa pagina finché il monitor non è spento.') : '');
            setTimeout(() => refresh().catch(() => {}), 5000);
        } catch (err) {
            b.disabled = false;
            msg.textContent = T('The signal was not sent: try again.', 'Il segnale non è partito: riprova.');
        }
    }
    async function command(b) {
        const { do: action, name } = b.dataset;
        const ask = { off: T(`Shut ${name} down? Its programs close, and what is not saved is lost.`, `Spegnere ${name}? I programmi si chiudono e quello che non è salvato si perde.`),
            hibernate: T(`Hibernate ${name}? Everything stays open, but it may not wake from here: somebody may have to press its button.`, `Ibernare ${name}? Resta tutto aperto, ma da qui potrebbe non risvegliarsi: forse bisogna premere il suo tasto.`) }[action];
        if (ask && !confirm(ask)) return;
        b.disabled = true;
        const r = await post(action, name).catch(() => ({}));
        b.disabled = false;
        msg.textContent = r.success ? { monitor_on: T(`${name}: monitor on.`, `${name}: monitor acceso.`), monitor_off: T(`${name}: monitor off.`, `${name}: monitor spento.`),
            lock: T(`${name}: screen locked.`, `${name}: schermo bloccato.`), unlock: T(`${name}: screen unlocked.`, `${name}: schermo sbloccato.`),
            hibernate: T(`${name} is hibernating.`, `${name} si sta ibernando.`), off: T(`${name} is turning off.`, `${name} si sta spegnendo.`) }[action]
            : r.code === 'nobody' ? T(`Nobody is logged in on ${name}: there is no screen to command.`, `Su ${name} nessuno ha fatto l’accesso: non c’è uno schermo da comandare.`)
                : r.code === 'failed' ? T(`${name} answered, but could not do it.`, `${name} ha risposto, ma non ci è riuscito.`) : T(`${name} did not answer: try again.`, `${name} non ha risposto: riprova.`);
        if (r.success && ask) setTimeout(() => refresh().catch(() => {}), 15000);
    }
    document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wake], [data-do]');
        if (b) (b.dataset.wake ? wake : command)(b);
    });
})();
