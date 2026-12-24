// js/app-aggiorna.js — pages/app.php opened inside the Android app: the button updates the app by itself (Updater.kt), no file to open by hand.
(() => {
    'use strict';
    const go = document.getElementById('app-update'), say = document.getElementById('app-said'), app = window.TalveraApp;
    if (!go || !app) return;
    const T = (en, it) => (document.documentElement.lang === 'it' ? it : en);
    const failed = (text) => { say.textContent = text; go.disabled = false; };
    app.addEventListener('message', ({ data }) => {
        if (data === 'ready') {
            say.textContent = T('Installing. If Android asks for your permission, allow it. Then the app closes: open it again and it is up to date.', 'Installo. Se Android chiede il permesso, consentilo. Poi l’app si chiude: riaprila ed è aggiornata.');
            app.postMessage('{"cmd":"install"}');
        } else if (data === 'no') failed(T('Update cancelled.', 'Aggiornamento annullato.'));
        else if (data === 'error') failed(T('The update did not work: check the network and the free space.', 'Aggiornamento non riuscito: controlla la rete e lo spazio libero.'));
        else if (/^\d+$/.test(data)) say.textContent = T('Downloading the update…', 'Scarico l’aggiornamento…') + ' ' + data + '%';
    });
    go.addEventListener('click', () => {
        go.disabled = true;
        say.textContent = T('Downloading the update…', 'Scarico l’aggiornamento…');
        app.postMessage('{"cmd":"update"}');
    });
})();
