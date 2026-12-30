// js/avvisi.js — notifications on this device: in the Android app (it asks api/app_notifiche.php every quarter of an hour, Notifier.kt) or as web push in a browser.
// It fills <div data-avvisi="...">, for who is logged in: "ask" = the strip of the app, until it is answered once; "on" = only while they are off; "full" = always, with the way to turn them off.
(() => {
    'use strict';
    const it = document.documentElement.lang === 'it', T = (en, italian) => (it ? italian : en);
    const API = new URL('../api/notifiche.php', document.currentScript.src).href;
    const version = (/ TalveraApp\/(\d+)\.(\d+)\.(\d+)/.exec(navigator.userAgent) || []).slice(1).reduce((t, x) => t * 1000 + Number(x), 0);
    const inApp = version >= 1003 && !!window.TalveraApp;   // 0.1.3, the first one that can
    const post = async (body) => {
        const r = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
        if (!r.success) throw new Error(r.error);
        return r;
    };

    /* state(): 'on' | 'off' | 'denied'; on(): the state after asking; off() */
    const tell = (msg) => new Promise((ok) => {
        window.TalveraApp.addEventListener('message', (e) => ok(e.data), { once: true });
        window.TalveraApp.postMessage(JSON.stringify(msg));
    });
    const phone = {
        state: () => tell({ cmd: 'notify_state' }),
        async on() {
            if (await tell({ cmd: 'notify_ask' }) === 'denied') return 'denied';
            return tell({ cmd: 'notify_on', token: (await post({ action: 'app_on' })).token });
        },
        off: () => tell({ cmd: 'notify_off' }),
    };
    const worker = async () => navigator.serviceWorker.getRegistration(new URL('../pages/', API).href);
    const browser = {
        async state() {
            if (Notification.permission === 'denied') return 'denied';
            const reg = await worker(), sub = reg && await reg.pushManager.getSubscription();
            if (!sub) return 'off';
            if ((await post({ action: 'mine', endpoint: sub.endpoint })).mine) return 'on';
            await sub.unsubscribe();   // left by somebody else, or by me before a new password: it stops here
            return 'off';
        },
        async on() {
            if (await Notification.requestPermission() !== 'granted') return Notification.permission === 'denied' ? 'denied' : 'off';
            const scope = new URL('../pages/', API).href;
            const reg = await navigator.serviceWorker.register(scope + 'appunti-sw.js', { scope });
            while (!reg.active) await new Promise((ok) => setTimeout(ok, 100));
            const key = (await (await fetch(API + '?action=vapid')).json()).public_key;
            const sub = (await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).toJSON();
            await post({ action: 'subscribe', endpoint: sub.endpoint, keys: sub.keys });
            return 'on';
        },
        async off() {
            const reg = await worker(), sub = reg && await reg.pushManager.getSubscription();
            if (sub) { await post({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }   // the second is enough: the server drops what the push service calls gone
            return 'off';
        },
    };
    const here = inApp ? phone : ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? browser : null);

    const button = (text, quiet, fn) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = quiet ? 'btn quiet ghost' : 'btn'; b.textContent = text;
        b.addEventListener('click', fn);
        return b;
    };
    const seen = () => { try { localStorage.setItem('vb_avvisi', '1'); } catch (e) { /* private window */ } };

    async function fill(box) {
        const kind = box.dataset.avvisi;
        if (!here) {
            box.hidden = kind !== 'full';
            box.textContent = T('This browser cannot show notifications. On an iPhone, first add the site to the Home screen.', 'Questo browser non può mostrare notifiche. Su iPhone, prima aggiungi il sito alla schermata Home.');
            return;
        }
        const draw = (state, error) => {
            if (state !== 'off' && kind !== 'full') { box.hidden = true; return; }
            const text = document.createElement('p'), act = (fn) => async (e) => {
                e.currentTarget.disabled = true;
                try { draw(await fn()); } catch (err) { draw(state, true); }
            };
            text.setAttribute('role', 'status');
            text.textContent = error ? T('That did not work: check the network and try again.', 'Non ha funzionato: controlla la rete e riprova.')
                : state === 'on' ? T('Notifications are on: ' + (inApp ? 'private messages, ' : '') + 'your turn in a match, tests and reminders.', 'Le notifiche sono attive: ' + (inApp ? 'messaggi privati, ' : '') + 'il tuo turno in una partita, verifiche e promemoria.')
                    : state === 'denied' ? T('Notifications are blocked for this ' + (inApp ? 'app: allow them in the settings of the phone.' : 'site: allow them in the settings of the browser.'), 'Le notifiche sono bloccate per ' + (inApp ? 'questa app: consentile nelle impostazioni del telefono.' : 'questo sito: consentile nelle impostazioni del browser.'))
                        : inApp ? T('Shall we tell you when somebody writes to you or it is your turn?', 'Ti avvisiamo quando qualcuno ti scrive o tocca a te?') : T('Shall we tell you when it is your turn?', 'Ti avvisiamo quando tocca a te?');
            box.replaceChildren(text, ...(state === 'on' ? [button(T('Turn off here', 'Disattiva qui'), true, act(here.off))]
                : state === 'off' ? [button(T('Turn on', 'Attiva'), false, act(async () => { seen(); return here.on(); }))] : []),
            ...(kind === 'ask' ? [button(T('No, thanks', 'No, grazie'), true, () => { seen(); box.hidden = true; })] : []));
            box.hidden = false;
        };
        try { draw(await here.state()); } catch (e) { box.hidden = true; }
    }
    window.VBAvvisi = { inApp, fill, state: async () => (here ? here.state() : 'off') };
    // who logs out gets nothing more here: turned off first, while the session is still there (3 seconds at most)
    document.addEventListener('click', (e) => {
        const a = here && e.target.closest && e.target.closest('a[href*="logout.php"]');
        if (!a) return;
        e.preventDefault();
        Promise.race([here.off().catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]).then(() => { location.href = a.href; });
    });

    // which kinds make a sound in the app (pages/account.php)
    document.addEventListener('change', async (e) => {
        const box = e.target.closest('[data-sound]');
        if (!box) return;
        const msg = document.getElementById('sound-msg');
        box.disabled = true;
        try { await post({ action: 'app_sound', kind: box.dataset.sound, on: box.checked }); msg.textContent = T('Saved.', 'Salvato.'); }
        catch (err) { box.checked = !box.checked; msg.textContent = T('That did not work: check the network and try again.', 'Non ha funzionato: controlla la rete e riprova.'); }
        box.disabled = false;
        box.focus();
    });

    let asked = true;
    try { asked = localStorage.getItem('vb_avvisi') === '1'; } catch (e) { /* private window: no strip */ }
    document.querySelectorAll('[data-avvisi]').forEach((box) => { if (box.dataset.avvisi !== 'ask' || (inApp && !asked)) fill(box); });
})();
