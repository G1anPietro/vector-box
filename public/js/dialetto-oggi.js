// public/js/dialetto-oggi.js — "Come si dice da te?" on the home page (only in Italian): sends the sentence of the day in your dialect (api/dialetti.php, "today").
(() => {
    'use strict';
    const form = document.getElementById('say'), where = document.getElementById('say-d'), text = document.getElementById('say-t'), msg = document.getElementById('say-msg'), send = form.querySelector('button');
    try { where.value = localStorage.getItem('vb_dialetto') || ''; } catch { /* storage blocked: chosen each time */ }
    const SAID = { DUPLICATE: 'C’è già, uguale: bravo!', LIMIT: 'Ce ne sono già tante da controllare: riprova domani.', RATE: 'Per ora bastano: riprova tra un’ora.' };
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        send.disabled = true;
        try { localStorage.setItem('vb_dialetto', where.value); } catch { /* same */ }
        const r = await fetch('api/dialetti.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'today', phrase: form.dataset.phrase, dialect: where.value, term: text.value.trim() }) })
            .then((x) => x.json()).catch(() => ({}));
        send.disabled = false;
        msg.textContent = r.success ? 'Grazie! La vedrai nel dizionario appena la controllo.' : SAID[r.code] || 'Non è partita: riprova.';
        if (r.success) text.value = '';
    });
})();
