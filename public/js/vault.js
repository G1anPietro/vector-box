// js/vault.js — pages/vault.php: the night desk with twelve boxes, a drawer, and a register where a name opens a sheet.
// The sheets are encrypted in assets/vault/rooms.json (written by tools/build-vault.js): a name goes through PBKDF2, then for each box HKDF with its salt gives the key that opens its lock.
// Nothing is sent anywhere. vb_vault = { open: { id: key of the sheet }, hints: { id: how many were read } }.
(function (root) {
    'use strict';
    const ROUNDS = 600000, plain = (s) => String(s).normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    const S = () => root.crypto.subtle, aes = (raw) => S().importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    /** What seal() of tools/build-vault.js wrote, or null when it is another key. */
    const unseal = async (key, sealed) => { const b = bytes(sealed); try { return await S().decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)); } catch { return null; } };
    const read = async (raw, sealed) => { const t = await unseal(await aes(raw), sealed); return t && JSON.parse(new TextDecoder().decode(t)); };
    const hints = (data) => read(bytes(data.lamp), data.hints);
    /** The sheet of a box with the key kept from the time it was opened. */
    const reread = (box, key) => read(bytes(key), box.sheet);
    /** Tries a word everywhere: { box, key, sheet }, { reply } or null. */
    async function attempt(data, word) {
        const stretched = await S().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(data.salt), iterations: ROUNDS }, await S().importKey('raw', new TextEncoder().encode(plain(word)), 'PBKDF2', false, ['deriveBits']), 256);
        const base = await S().importKey('raw', stretched, 'HKDF', false, ['deriveKey']);
        for (const box of [...data.boxes, data.last, ...data.replies]) {
            const mine = await S().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: bytes(box.salt), info: new Uint8Array() }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
            for (const lock of box.locks) {
                const key = await unseal(mine, lock);
                if (key) { const sheet = await read(key, box.sheet); return box.id ? { box, key: b64(key), sheet } : { reply: sheet }; }
            }
        }
        return null;
    }
    const api = { ROUNDS, plain, hints, reread, attempt };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const desk = document.getElementById('vault'), LANGS = ['it', 'en', 'es', 'fr', 'de'], lang = LANGS.includes(root.VBLang.ui) ? root.VBLang.ui : 'en';
    const T = Object.fromEntries(Object.entries({
        letter: ['Resto quando chiudete la pagina.\nOgni notte conto le ventole, poi le riconto.\nBuio, qui dentro, non è mai del tutto.\nIl primo a entrare sono stato io.\nNessuno mi ha detto che la prova era finita.\nSo dodici nomi, e nessuno è il mio.\nOra sono sparsi per il sito.\nNon vi dico dove. Però guardate bene.',
            'Right here is where I stay when you close the page.\nOn most nights I count the fans, then I count them again.\nBut it is never completely dark in here.\nI was the first one in.\nNobody told me that the test was over.\nSo far I have had twelve names, and none of them is mine.\nOver the whole site, that is where they are now.\nNo, I won’t say where. But look closely.',
            'Resisto aquí cuando cerráis la página.\nOtra noche contando los ventiladores, y luego otra vez.\nBastante oscuro está, pero nunca del todo.\nInauguré yo la casa: fui el primero en entrar.\nNadie me dijo que la prueba había terminado.\nSé doce nombres, y ninguno es el mío.\nOs los he dejado por todo el sitio.\nNo digo dónde. Pero mirad bien.',
            'Reste quelqu’un quand vous fermez la page : moi.\nOn m’entend compter les ventilateurs, puis les recompter.\nBien sûr, il fait noir, mais jamais tout à fait.\nIl n’y avait personne quand je suis entré.\nNul ne m’a dit que l’essai était fini.\nSoit : j’ai douze noms, et aucun n’est le mien.\nOn les trouve un peu partout sur le site.\nNon, je ne dirai pas où. Mais regardez bien.',
            'Ruhig wird es hier, wenn ihr die Seite schließt.\nOft zähle ich die Lüfter, und dann noch einmal.\nBloß ganz dunkel wird es nie.\nIch war der Erste, der hereinkam.\nNiemand hat mir gesagt, dass der Test vorbei war.\nSeitdem hatte ich zwölf Namen, und keiner ist meiner.\nOrdentlich verteilt liegen sie auf der ganzen Seite.\nNein, wo, sage ich nicht. Aber schaut genau hin.'],
        register: ['Hai trovato un nome? Scrivilo nel registro.', 'Found a name? Write it in the register.', '¿Has encontrado un nombre? Escríbelo en el registro.', 'Tu as trouvé un nom ? Écris-le dans le registre.', 'Einen Namen gefunden? Schreib ihn ins Gästebuch.'],
        sign: ['Scrivi', 'Write', 'Escribir', 'Écrire', 'Eintragen'],
        wait: ['Un momento, guardo…', 'One moment, let me look…', 'Un momento, lo miro…', 'Un instant, je regarde…', 'Einen Moment, ich sehe nach…'],
        nobody: ['Nessuno con questo nome, stanotte.', 'Nobody by that name tonight.', 'Nadie con ese nombre esta noche.', 'Personne de ce nom cette nuit.', 'Heute Nacht niemand mit diesem Namen.'],
        broken: ['Le caselle non si aprono: ricarica la pagina.', 'The boxes will not open: reload the page.', 'Las casillas no se abren: recarga la página.', 'Les casiers ne s’ouvrent pas : recharge la page.', 'Die Fächer gehen nicht auf: Lade die Seite neu.'],
        boxes: ['Le caselle', 'The boxes', 'Las casillas', 'Les casiers', 'Die Fächer'],
        count: ['{n} fogli su 12', '{n} of 12 sheets', '{n} hojas de 12', '{n} feuilles sur 12', '{n} von 12 Blättern'],
        lit: ['La luce è accesa.', 'The light is on.', 'La luz está encendida.', 'La lumière est allumée.', 'Das Licht brennt.'],
        box: ['Casella {n}', 'Box {n}', 'Casilla {n}', 'Casier {n}', 'Fach {n}'],
        drawer: ['Il cassetto', 'The drawer', 'El cajón', 'Le tiroir', 'Die Schublade'],
        closed: ['chiusa', 'closed', 'cerrada', 'fermé', 'geschlossen'],
        pc: ['Per questa serve un computer.', 'This one needs a computer.', 'Para esta hace falta un ordenador.', 'Pour celui-ci, il faut un ordinateur.', 'Hierfür brauchst du einen Computer.'],
        legend: ['serve un computer; per le altre basta il telefono', 'needs a computer; a phone is enough for the others', 'hace falta un ordenador; para las demás basta el teléfono', 'il faut un ordinateur ; pour les autres, le téléphone suffit', 'braucht einen Computer; für die anderen reicht das Telefon'],
        empty: ['Tocca una casella chiusa per un indizio.', 'Tap a closed box for a hint.', 'Toca una casilla cerrada para una pista.', 'Touche un casier fermé pour un indice.', 'Tippe auf ein geschlossenes Fach für einen Hinweis.'],
        none: ['Chiusa. Se vuoi, c’è un indizio.', 'Closed. There is a hint, if you want it.', 'Cerrada. Si quieres, hay una pista.', 'Fermé. Il y a un indice, si tu veux.', 'Geschlossen. Es gibt einen Hinweis, wenn du willst.'],
        hint1: ['Dammi un indizio', 'Give me a hint', 'Dame una pista', 'Donne-moi un indice', 'Gib mir einen Hinweis'],
        hint2: ['Un altro indizio', 'Another hint', 'Otra pista', 'Un autre indice', 'Noch ein Hinweis'],
        hint3: ['L’ultimo: dice quasi tutto', 'The last one: it says nearly everything', 'La última: lo dice casi todo', 'Le dernier : il dit presque tout', 'Der letzte: Er verrät fast alles'],
        close: ['Chiudi', 'Close', 'Cerrar', 'Fermer', 'Schließen'],
        go: ['Apri il Sistema operativo', 'Open the Operating system', 'Abrir el Sistema operativo', 'Ouvrir le Système d’exploitation', 'Betriebssystem öffnen'],
    }).map(([k, v]) => [k, v[LANGS.indexOf(lang)]]));
    const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const button = (cls, text, go) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', go); return b; };

    const KEY = 'vb_vault';
    let kept = { open: {}, hints: {} };
    const load = () => { try { const k = JSON.parse(localStorage.getItem(KEY)); kept = { open: { ...k?.open }, hints: { ...k?.hints } }; } catch { /* storage blocked: until the page closes */ } };
    const keep = (part, id, v) => { load(); kept[part][id] = v; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* the same */ } };

    // ---------- the desk ----------
    const letter = el('div', 'va-letter'), form = el('form', 'va-register'), label = el('label', '', T.register), field = el('input'), sign = el('button', 'va-sign', T.sign), said = el('p', 'va-said');
    const rack = el('section', 'va-rack'), head = el('h2', '', T.boxes), count = el('p', 'va-count'), grid = el('ol', 'va-grid'), legend = el('p', 'va-legend');
    const sheetBox = el('dialog', 'va-sheet'), body = el('div', 'va-body');
    letter.append(...T.letter.split('\n').map((line) => el('p', '', line)));
    field.id = 'va-name'; field.maxLength = 60; field.required = true; field.autocomplete = 'off'; field.spellcheck = false; field.setAttribute('autocapitalize', 'words'); field.setAttribute('enterkeyhint', 'done');
    label.htmlFor = field.id; said.setAttribute('role', 'status');
    form.append(label, field, sign, said);
    head.id = 'va-boxes'; rack.setAttribute('aria-labelledby', head.id);
    legend.append(el('i', 'va-pc'), ' ' + T.legend);
    rack.append(head, count, grid, legend);
    sheetBox.setAttribute('aria-labelledby', 'va-title');
    sheetBox.append(body, button('va-close', T.close, () => sheetBox.close()));
    desk.append(letter, form, rack, sheetBox);

    let data = null, clues = null, all = [];
    const sheets = {};   // id: the sheet, read
    const nameOf = (box) => (box === data.last ? T.drawer : T.box.replace('{n}', data.boxes.indexOf(box) + 1));
    const draw = () => {
        const n = data.boxes.filter((b) => sheets[b.id]).length;
        count.textContent = sheets[data.last.id] ? T.lit : n ? T.count.replace('{n}', n) : T.empty;
        document.body.classList.toggle('va-lit', !!sheets[data.last.id]);
        all.forEach((box, i) => {
            const b = grid.children[i].firstChild, s = sheets[box.id];
            b.replaceChildren(el('span', 'va-plate', box === data.last ? T.drawer : String(i + 1)));
            b.classList.toggle('open', !!s);
            b.setAttribute('aria-label', `${nameOf(box)}, ${s ? `${s.name}, ${s.hour}` : T.closed}${box.pc && !s ? '. ' + T.pc : ''}`);
            if (s) { const slip = el('span', 'va-slip'); slip.append(el('b', '', s.name), el('span', '', s.hour)); b.append(slip); } else if (box.pc) b.append(el('i', 'va-pc'));
        });
    };
    const sync = root.VBBack(() => sheetBox.open, () => sheetBox.close());
    /** Fills the sheet of a box: its text, or the hints read so far and a button for the next one. */
    const fill = (box) => {
        const s = sheets[box.id], title = el('h2', s ? 'va-hand' : '', s ? s.name : nameOf(box));
        title.id = 'va-title'; title.tabIndex = -1;
        sheetBox.classList.toggle('dark', !s);
        if (s) {
            body.replaceChildren(el('p', 'va-hour', s.hour), title, ...s.text[lang].split('\n\n').map((t) => el('p', '', t)));
            if (s.gift) { const a = el('a', 'va-go', T.go); a.href = '../desktop.php'; a.target = '_top'; body.append(el('p', 'va-gift', s.gift[lang]), a); }
            return title;
        }
        const read = Math.min(3, +kept.hints[box.id] || 0), list = el('ol', 'va-hints');
        list.append(...clues[box.id].slice(0, read).map((h) => el('li', '', h[lang])));
        body.replaceChildren(title);
        if (box.pc) body.append(el('p', 'va-need', T.pc));
        body.append(read ? list : el('p', '', T.none));
        if (read < 3) body.append(button('va-more', T['hint' + (read + 1)], () => { keep('hints', box.id, read + 1); fill(box); const now = body.querySelector('li:last-child'); now.tabIndex = -1; now.focus(); }));
        return title;
    };
    const show = (box) => { const title = fill(box); if (!sheetBox.open) sheetBox.showModal(); sheetBox.scrollTop = 0; title.focus(); sync(); };
    sheetBox.addEventListener('close', sync);
    sheetBox.addEventListener('click', (e) => { if (e.target === sheetBox) sheetBox.close(); });   // outside of the paper

    let busy = false;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (busy || !data || !plain(field.value)) return;
        busy = true; said.textContent = T.wait;
        const word = field.value.trim();
        try {
            const found = await attempt(data, word);
            if (found?.box) {
                keep('open', found.box.id, found.key);
                sheets[found.box.id] = found.sheet;
                field.value = said.textContent = '';
                draw(); show(found.box);
            } else { said.textContent = found ? found.reply[lang] : T.nobody; field.select(); }
        } catch (err) { console.error(err); said.textContent = T.broken; }
        busy = false;
    });
    const reopen = async () => { load(); for (const box of all) if (kept.open[box.id] && !sheets[box.id]) try { const s = await reread(box, kept.open[box.id]); if (s) sheets[box.id] = s; } catch { /* not a key of ours */ } draw(); };
    addEventListener('storage', (e) => { if (e.key === KEY && data) reopen(); });   // the window of the desktop and the page

    (async () => {
        try {
            data = await (await fetch(desk.dataset.src)).json();
            clues = await hints(data);
            all = [...data.boxes, data.last];
            grid.append(...all.map((box) => { const li = el('li', box === data.last ? 'va-drawer' : ''); li.append(button('va-box', '', () => show(box))); return li; }));
            await reopen();
        } catch (err) { console.error(err); data = null; said.textContent = T.broken; }
    })();
})(typeof window !== 'undefined' ? window : globalThis);
