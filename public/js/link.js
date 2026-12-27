// js/link.js — what the pages "make it, send the link" share (conosci, spese, quando, pronostici): asking the server, the list kept on this phone, copy and share.
// Each page keeps its own words; the ones here are the same everywhere. Load it before the script of the page.
(function (root) {
    'use strict';
    const isId = (s) => /^[A-Za-z0-9_-]{22}$/.test(s);
    /** The rows of a list saved on the device, whatever is in the storage. */
    function rows(raw) {
        let r = null;
        try { r = JSON.parse(raw); } catch (e) { /* damaged: from zero */ }
        return Array.isArray(r) ? r.filter((x) => x && isId(x.id)) : [];
    }
    if (typeof module !== 'undefined' && module.exports) { module.exports = { isId, rows }; return; }
    VBI18N.add('it', {
        share: 'Condividi', copy: 'Copia il link', copied: 'Copiato', no_copy: 'Non riesco a copiare: seleziona il link a mano.', wait: 'Un attimo…', retry: 'Riprova',
        e_slow_down: 'Troppe richieste: riprova tra qualche minuto.', e_net: 'Il server non risponde. Riprova.', e_bad_name: 'Scrivi un nome.',
    });
    VBI18N.add('en', {
        copied: 'Copied', no_copy: 'Cannot copy: select the link by hand.', wait: 'One moment…', retry: 'Try again',
        e_slow_down: 'Too many requests: try again in a few minutes.', e_net: 'The server does not answer. Try again.', e_bad_name: 'Write a name.',
    });
    root.VBLink = {
        isId, rows,
        /** 22 random characters, like the ones of the server. */
        code: () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
        /** The answer of the server, or { code } when it says no: one of `codes`, 'slow_down', 'bad_name', or 'net' for everything else. */
        async call(url, body, codes) {
            let j;
            try {
                j = await (await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' })).json();
            } catch (e) { return { code: 'net' }; }
            return j.success ? j : { code: [...codes, 'slow_down', 'bad_name'].includes(j.code) ? j.code : 'net' };
        },
        /** The pages opened on this phone, the last one first: { id, … }. `keeps` is false when the browser saves nothing. */
        shelf(key) {
            const s = { keeps: true, rows: [], get: (id) => s.rows.find((x) => x.id === id), put(row) { read(); write([{ ...s.get(row.id), ...row }, ...s.rows.filter((x) => x.id !== row.id)].slice(0, 30)); }, drop(id) { write(read().filter((x) => x.id !== id)); } };
            function read() { try { s.rows = rows(localStorage.getItem(key)); } catch (e) { s.keeps = false; } return s.rows; }   // again every time: another tab may have written
            function write(list) { s.rows = list; try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { s.keeps = false; } }
            read();
            return s;
        },
        async share(text, url) { try { await navigator.share({ text, url }); } catch (e) { /* closed without sending */ } },
        async copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; } },
    };
})(typeof window !== 'undefined' ? window : globalThis);
