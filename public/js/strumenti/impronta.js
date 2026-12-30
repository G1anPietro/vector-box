// js/strumenti/impronta.js — the fingerprint of a file (SHA-256, SHA-1, SHA-512), to check that a download is whole. In the browser, with crypto.subtle.
(function () {
    'use strict';
    const hex = (buffer) => [...new Uint8Array(buffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
    const KIND = { 40: 'SHA-1', 64: 'SHA-256', 128: 'SHA-512' };
    /** The fingerprint inside what was pasted ("abc… *file.iso", "sha256:abc…", with spaces) -> { kind, hex } or null. */
    function pasted(text) {
        const t = text.toLowerCase(), m = /(?:^|[^0-9a-f])([0-9a-f]{128}|[0-9a-f]{64}|[0-9a-f]{40})(?![0-9a-f])/.exec(t), h = m ? m[1] : /^[0-9a-f\s:]+$/.test(t) ? t.replace(/[\s:]/g, '') : '';
        return KIND[h.length] ? { kind: KIND[h.length], hex: h } : null;
    }
    const api = { hex, pasted };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-impronta');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { pick: 'Scegli un file', drop: 'oppure trascinalo qui', kind: 'Tipo', paste: 'Impronta da confrontare (facoltativa)', same: 'Uguale: il file è proprio quello.', other: 'Diversa: il file è cambiato, rovinato o è un altro.', odd: 'Non sembra un\'impronta SHA-1, SHA-256 o SHA-512.', copy: 'Copia', copied: 'Copiata', work: 'Un momento…', big: 'Il file è troppo grande per la memoria di questo dispositivo.' }
        : { pick: 'Choose a file', drop: 'or drag it here', kind: 'Kind', paste: 'Fingerprint to compare (optional)', same: 'The same: the file is the right one.', other: 'Different: the file was changed, is damaged or is another one.', odd: 'This does not look like a SHA-1, SHA-256 or SHA-512 fingerprint.', copy: 'Copy', copied: 'Copied', work: 'One moment…', big: 'The file is too big for the memory of this device.' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const kind = el('select', { className: 'input' }, ['SHA-256', 'SHA-1', 'SHA-512'].map((k) => el('option', { textContent: k })));
    const field = el('input', { className: 'input', type: 'text', spellcheck: false, autocomplete: 'off', autocapitalize: 'none' });
    const name = el('b', { translate: false }), sum = el('code', { className: 'fp-sum' }), verdict = el('p', { className: 'fp-say' }); verdict.setAttribute('role', 'status');
    const copy = el('button', { type: 'button', className: 'btn small', textContent: T.copy, onclick: async () => { try { await navigator.clipboard.writeText(sum.textContent); copy.textContent = T.copied; setTimeout(() => { copy.textContent = T.copy; }, 1500); } catch (e) { getSelection().selectAllChildren(sum); } } });
    const box = el('div', { className: 'fp-box', hidden: true }, [name, sum, copy]);
    let now = null, turn = 0, done = '';
    function judge() {
        const p = pasted(field.value), said = field.value.trim();
        verdict.className = 'fp-say';
        if (said && !p) verdict.textContent = T.odd;
        else if (p && done && p.kind === kind.value) { const same = p.hex === done; verdict.textContent = same ? T.same : T.other; verdict.classList.add(same ? 'ok' : 'no'); } else verdict.textContent = '';
    }
    async function work() {
        const me = ++turn; done = ''; judge();
        if (!now) return;
        box.hidden = false; name.textContent = now.name; sum.textContent = T.work; copy.hidden = true;
        try {
            const h = hex(await crypto.subtle.digest(kind.value, await now.arrayBuffer()));
            if (me === turn) { sum.textContent = done = h; copy.hidden = false; judge(); }
        } catch (e) { if (me === turn) sum.textContent = T.big; }
    }
    kind.addEventListener('change', work);
    field.addEventListener('input', () => { const p = pasted(field.value); if (p && p.kind !== kind.value) { kind.value = p.kind; work(); } else judge(); });
    const file = el('input', { type: 'file', className: 'im-file', onchange: () => { if (file.files[0]) { now = file.files[0]; work(); } file.value = ''; } });
    const zone = el('label', { className: 'im-zone' }, [el('b', { textContent: T.pick }), ' ', el('span', { textContent: T.drop }), file]);
    for (const e of ['dragover', 'dragleave', 'drop']) zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.toggle('over', e === 'dragover'); if (e === 'drop' && ev.dataTransfer.files[0]) { now = ev.dataTransfer.files[0]; work(); } });
    root.append(zone, el('div', { className: 'fp-row' }, [el('label', { className: 'md-field' }, [el('span', { textContent: T.kind }), kind]), el('label', { className: 'md-field' }, [el('span', { textContent: T.paste }), field])]), box, verdict);
})();
