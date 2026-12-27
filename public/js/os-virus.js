// public/js/os-virus.js — pretend viruses, a joke and a small puzzle on desktop.php. Now and then (one day in three, never on the first) File shows a file that is not there; opened, it starts
// one of six; every one goes away in its own way. The collection (win-virus) starts them on purpose. Only a drawing on the page: nothing goes to the server, the files, the settings and the
// texts of the visitor are never written, and a reload cleans everything. The only thing kept is KEY: which ones were beaten. Not on a phone.
// The files of the game are not in `fileSystem`: they are a list of their own (#files-odd). ps, kill and virus of the terminal are in js/terminal-extra.js.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { T, el, picture, showMenu, draggable, TRASH } = window.vbFiles;
    const KEY = 'vb_os_virus', PHONE = matchMedia('(max-width: 768px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
    const view = document.querySelector('.desktop-viewport'), desk = document.querySelector('.os-icons'), onBox = $('virus-on');
    const button = (cls, text, run) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };
    const code = (text, tag = 'span', cls = '') => { const e = el(tag, cls, text); e.translate = false; return e; };   // the name of a file: never translated
    const any = (all) => all[Math.floor(Math.random() * all.length)];
    /** { won: [numbers], thrown: how many were thrown away unopened, day: the last day it was decided, bait: the number of today's file, off } */
    const kept = () => { const s = { won: [], thrown: 0 }; try { Object.assign(s, JSON.parse(localStorage.getItem(KEY))); } catch { /* not readable: from the start */ } return s; };
    const change = (fn) => { const s = kept(); fn(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: nothing is remembered */ } };

    let run = null;   // the one that is running: { id, files, off, undo, clue, pid }
    const later = (ms, fn) => { const t = setInterval(fn, ms); run.undo.push(() => clearInterval(t)); return () => clearInterval(t); };

    // ---------- the windows of the game: they have no id, so js/window_manager.js moves them and never saves them ----------
    const fake = (title, style, close, ...kids) => {
        const x = document.querySelector('.win-btn-close').cloneNode(true), text = el('span', '', title), w = el('section', 'cyber-panel draggable-window vx-win', el('div', 'window-header', text, el('b', 'vx-tag', T('pretend', 'per finta')), el('div', 'win-controls', x)), el('div', 'window-content-inner', ...kids));
        w.setAttribute('aria-label', title);
        x.title = T('Close', 'Chiudi'); x.setAttribute('aria-label', x.title + ': ' + title);
        x.addEventListener('click', () => close(w));
        w.style.cssText = style;
        view.append(w);
        window.makeWindowInteractive(w, '');
        window.bringToFront(w);
        run.undo.push(() => w.remove());
        return w;
    };

    // ---------- the six. start(): what it does; files: what it puts in File; proc: its name in `ps` ----------
    const LIST = [null, {
        name: T('Shy icons', 'Icone timide'), what: T('The icons run away from the mouse.', 'Le icone scappano dal mouse.'), bait: T('holiday_photos.jpg.exe', 'foto_vacanze.jpg.exe'), proc: 'mouse_helper.exe',
        clues: [T('They run from the mouse. Something is telling them to.', 'Scappano dal mouse. Qualcosa glielo sta dicendo.'), T('The terminal can say what is running: ps.', 'Il terminale sa dire che cosa sta girando: ps.'), T('One line of that list works far too hard. Write kill and its number.', 'In quella lista una riga lavora troppo. Scrivi kill e il suo numero.')],
        fact: T('Many computers hide the last part of a file name: photo.jpg.exe is shown as photo.jpg. The last part is the one that counts, and .exe is a program. You can make the computer show it: look for “file name extensions” in its settings.', 'Molti computer nascondono l’ultima parte del nome di un file: foto.jpg.exe si vede come foto.jpg. Quella che conta è l’ultima, e .exe è un programma. Si può farla vedere: cerca «estensioni dei file» nelle impostazioni.'),
        start() {
            const FAR = 140;
            desk.classList.add('vx-shy');
            run.undo.push(() => { desk.classList.remove('vx-shy'); for (const b of desk.children) b.style.translate = ''; });
            const flee = (e) => {
                const r = desk.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
                for (const b of desk.children) {
                    const w = b.offsetWidth / 2, h = b.offsetHeight / 2, x = b.offsetLeft + w, y = b.offsetTop + h, away = Math.atan2(y - py, x - px);
                    if (Math.hypot(x - px, y - py) > FAR) { b.style.translate = ''; continue; }
                    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 3.1]) {   // at the edge of the desk it runs sideways
                        const nx = Math.max(w, Math.min(px + Math.cos(away + turn) * FAR, desk.clientWidth - w)), ny = Math.max(h, Math.min(py + Math.sin(away + turn) * FAR, desk.clientHeight - h));
                        if (Math.hypot(nx - px, ny - py) < FAR * 0.8) continue;
                        b.style.translate = `${nx - x}px ${ny - y}px`;
                        break;
                    }
                }
            };
            for (const type of ['pointermove', 'pointerdown']) view.addEventListener(type, flee, { signal: run.off.signal });
        },
    }, {
        name: T('The toaster', 'Il tostapane'), what: T('You have won. A lot.', 'Hai vinto. Parecchio.'), bait: T('you_won.html.exe', 'hai_vinto.html.exe'), proc: 'toaster.exe',
        clues: [T('Closing one makes two. Read the small print.', 'Ne chiudi una e ne arrivano due. Leggi le righe piccole.'), T('They are all copies of number 1, and number 1 is not in the pile.', 'Sono tutte copie della n. 1, e la n. 1 nel mucchio non c’è.'), T('Number 1 is down on the bar. Open it and close that one.', 'La n. 1 è giù nella barra. Aprila e chiudi quella.')],
        fact: T('Prizes that pop up on a computer often come from a site that was once allowed to send notifications. You can take the permission back in the settings of the browser. Nobody wins a lottery they never entered.', 'I premi che spuntano sul computer spesso arrivano da un sito a cui una volta hai dato il permesso di mandare notifiche. Il permesso si toglie nelle impostazioni del browser. Nessuno vince una lotteria a cui non ha partecipato.'),
        start() {
            const MOST = 12, open = new Set();
            let no = 1, first = null;
            const toaster = (n) => {
                const [w, h] = [view.clientWidth, view.clientHeight], at = `left: ${Math.round(130 + Math.random() * Math.max(0, w - 470))}px; top: ${Math.round(10 + Math.random() * Math.max(0, h - 330))}px; width: 330px; height: 224px;`;
                const win_ = fake(T('You have won!', 'Hai vinto!'), at, (me) => {
                    if (n === 1) { win(); return; }
                    me.remove(); open.delete(me);
                    for (let i = open.size + 2 > MOST ? 1 : 2; i > 0; i--) toaster(++no);
                }, el('p', 'vx-big', T('You have won a toaster.', 'Hai vinto un tostapane.')), button('btn', T('Claim it', 'Ritiralo'), () => { if (open.size < MOST) toaster(++no); else say(T('The toaster is on its way. So are the others.', 'Il tostapane è in arrivo. Anche gli altri.')); }),
                el('p', 'vx-small', n === 1 ? T('Window number 1. The others are copies of this one.', 'Finestra n. 1. Le altre sono copie di questa.') : T(`Window number ${n}, copy of number 1`, `Finestra n. ${n}, copia della n. 1`)));
                if (n > 1) open.add(win_);
                win_.querySelector('.win-btn-close').focus({ preventScroll: true });
                return win_;
            };
            const bar = button('vx-bar', T('Toaster number 1', 'Tostapane n. 1'), () => { if (first) window.bringToFront(first); else first = toaster(1); });
            document.querySelector('.os-open').prepend(bar);
            run.undo.push(() => bar.remove());
            for (let i = 0; i < 4; i++) toaster(++no);
        },
    }, {
        name: T('Gravity', 'Gravità'), what: T('The letters of a page fall down.', 'Le lettere di un foglio cadono giù.'), bait: T('urgent_invoice.pdf.scr', 'fattura_urgente.pdf.scr'), proc: 'gravity.exe',
        clues: [T('Not all the letters fall.', 'Non tutte le lettere cadono.'), T('Those that are still up there spell a name. Read them in order.', 'Quelle rimaste su compongono un nome. Leggile in ordine.'), T('In File, in Home, there is a file with that name. Delete it.', 'In File, nella Home, c’è un file con quel nome. Eliminalo.')],
        fact: T('This one existed: Cascade, at the end of the 1980s, made the letters on the screen fall into a heap. Today a common way in is an attachment, and a .scr file is a program too. An invoice you did not expect is a reason to ask the sender, not to open it.', 'Questo è esistito: Cascade, alla fine degli anni Ottanta, faceva cadere le lettere dello schermo in un mucchio. Oggi una strada comune è l’allegato, e anche un file .scr è un programma. Una fattura che non aspettavi è un motivo per chiedere a chi l’ha mandata, non per aprirla.'),
        start() {
            const NAME = 'isaac', TEXT = {
                en: 'Minutes of the meeting. Present: everybody who could not find an excuse. The first point was moved to the next meeting. The second point was the first point again. Coffee was discussed at length and approved. The next meeting is on a day when nobody can come.',
                it: 'Verbale della riunione. Presenti: tutti quelli che non hanno trovato una scusa. Il primo punto è stato spostato alla prossima riunione. Il secondo punto era di nuovo il primo. Del caffè si è parlato a lungo ed è stato approvato. La prossima riunione è un giorno in cui nessuno può venire, per comodità.',
                es: 'Acta de la reunión. Presentes: todos los que no encontraron una excusa. El primer punto se dejó para la próxima reunión. El segundo punto era otra vez el primero. Del café se habló mucho y quedó aprobado. La próxima reunión es un día en que nadie puede venir, por comodidad.',
                fr: 'Compte rendu de la réunion. Présents : tous ceux qui n’ont pas trouvé d’excuse. Le premier point est reporté à la prochaine réunion. Le deuxième point était encore le premier. On a longuement parlé du café, qui est approuvé. La prochaine réunion aura lieu un jour où personne ne peut venir, par commodité.',
                de: 'Protokoll der Sitzung. Anwesend: alle, die keine Ausrede gefunden haben. Der erste Punkt wurde auf die nächste Sitzung verschoben. Der zweite Punkt war wieder der erste. Über den Kaffee wurde lange gesprochen, er ist angenommen. Die nächste Sitzung ist an einem Tag, an dem niemand kommen kann, der Einfachheit halber.',
            }[window.VBLang?.ui || 'en'];
            const stay = [...NAME].reduce((all, c, i) => [...all, TEXT.indexOf(c, Math.max((all.at(-1) ?? -1) + 1, Math.floor(TEXT.length * i / NAME.length)))], []);
            const paper = el('div', 'vx-paper'), falling = [];
            paper.translate = false;
            paper.setAttribute('aria-hidden', 'true');
            let i = 0;
            for (const word of TEXT.split(' ')) {
                const w = el('span', 'vx-word');
                for (const c of word) { const s = el('span', stay.includes(i) ? 'stay' : '', c); if (!stay.includes(i)) falling.push(s); w.append(s); i++; }
                paper.append(w, ' ');
                i++;
            }
            fake(T('A page that is not yours', 'Un foglio che non è tuo'), 'top: 30px; left: 300px; width: 520px; height: 400px;', (me) => { me.remove(); say(T('The page is closed. The letters keep falling in there.', 'Il foglio è chiuso. Là dentro le lettere continuano a cadere.')); }, paper,
                el('p', 'sr', T('The letters of this page fall down. The ones still in their place, in order: ', 'Le lettere di questo foglio cadono. Quelle rimaste al loro posto, in ordine: ') + [...NAME].join(' ')));
            falling.sort(() => Math.random() - 0.5);
            const drop = (s) => { s.style.translate = `${Math.round(Math.random() * 16 - 8)}px ${paper.clientHeight - s.offsetTop - s.offsetHeight - Math.round(Math.random() * 34)}px`; s.classList.add('down'); };
            if (still.matches) falling.splice(0).forEach(drop);
            const end = later(120, () => { if (!falling.length) { end(); paper.classList.add('over'); return; } falling.splice(0, 4).forEach(drop); });
            run.files = ['font.dll', NAME + '.dll', 'galileo.dll'].map((name) => ({
                name, open: () => say(T('It does not open. It can be deleted, though.', 'Non si apre. Però si può eliminare.')),
                drop() { if (name === NAME + '.dll') { win(); return; } run.files = run.files.filter((f) => f !== this); odd(); say(T('Deleted. The letters did not notice.', 'Eliminato. Le lettere non se ne sono accorte.')); },
            }));
        },
    }, {
        name: T('The ransom', 'Il riscatto'), what: T('Somebody has your Trash.', 'Qualcuno ha il tuo Cestino.'), bait: T('open_me_first.txt.exe', 'aprimi_subito.txt.exe'), proc: 'ransom.exe',
        clues: [T('You can pay. See how that goes.', 'Puoi pagare. Vedi come va.'), T('Whoever has a copy pays nothing.', 'Chi ha una copia non paga niente.'), T('In File, in Home: trash_copy.zip. Open it.', 'In File, nella Home: copia_cestino.zip. Aprilo.')],
        fact: T('The real one is called ransomware: it locks your files and asks for money. Police and experts say not to pay, because nobody guarantees that the files come back. What works is a copy on a disk that is not always plugged in. For some of them there are free keys at nomoreransom.org.', 'Quello vero si chiama ransomware: blocca i tuoi file e chiede soldi. Polizia ed esperti dicono di non pagare, perché nessuno garantisce che i file tornino. Quello che funziona è una copia su un disco che non sta sempre collegato. Per alcuni ci sono chiavi gratis su nomoreransom.org.'),
        start() {
            const bin = desk.querySelector('.bin'), pet = window.vbPet.on();
            bin.classList.add('vx-gone');
            run.undo.push(() => bin.classList.remove('vx-gone'));
            const more = [T('Received. Now in alphabetical order.', 'Ricevuto. Adesso in ordine alfabetico.'), T('Good. Now I want a second Trash.', 'Bene. Adesso voglio un secondo Cestino.'), T('You paid, so the price goes up. That is how it works.', 'Hai pagato, quindi il prezzo sale. Funziona così.')];
            const line = el('p', '', T('In exchange I want the list of everything you said you would do tomorrow.', 'In cambio voglio l’elenco di tutto quello che hai detto che avresti fatto domani.'));
            line.setAttribute('aria-live', 'polite');
            fake(T('Ransom note', 'Richiesta di riscatto'), 'top: 60px; left: 340px; width: 420px; height: 270px;', (me) => { me.remove(); say(T('You closed the note. The Trash is still not here.', 'Hai chiuso la lettera. Il Cestino continua a non esserci.')); },
                el('p', 'vx-big', pet ? T('It is me, the pet. I have your Trash.', 'Sono la bestiola. Ho il tuo Cestino.') : T('I have your Trash.', 'Ho il tuo Cestino.')), el('p', '', T('It is fine. It has not asked about you.', 'Sta bene. Non ha chiesto di te.')), line,
                button('btn', T('Hand over the list', 'Consegna l’elenco'), () => { line.textContent = more.length > 1 ? more.shift() : more[0]; }));
            run.files = [{ name: T('trash_copy.zip', 'copia_cestino.zip'), open: win, drop: () => say(T('That was the only copy. Luckily it is a pretend one: here it is again.', 'Era l’unica copia. Per fortuna è finta: rieccola.')) }];
        },
    }, {
        name: T('Upside down', 'Sottosopra'), what: T('The floor is now the ceiling.', 'Il pavimento adesso è il soffitto.'), bait: T('free_wallpapers.zip.exe', 'sfondi_gratis.zip.exe'), proc: 'ceiling.exe',
        clues: [T('Nothing is broken. Somebody changed a setting.', 'Non si è rotto niente. Qualcuno ha cambiato un’impostazione.'), T('The settings are in Appearance.', 'Le impostazioni sono in Aspetto.'), T('Look at the last line of Appearance. It was not there yesterday.', 'Guarda l’ultima riga di Aspetto. Ieri non c’era.')],
        fact: T('The real ones change the home page and the search engine of your browser. They often come along with another free program, or as an extension. Look at the list of your extensions now and then, and remove those you do not use.', 'Quelli veri cambiano la pagina iniziale e il motore di ricerca del browser. Spesso arrivano insieme a un altro programma gratis, o come estensione. Ogni tanto guarda l’elenco delle tue estensioni e togli quelle che non usi.'),
        start() {
            view.classList.add('vx-flip');
            run.undo.push(() => view.classList.remove('vx-flip'));
            // what is dragged would go the other way and be saved there: until it is over, nothing can be moved
            for (const type of ['pointerdown', 'mousedown']) document.addEventListener(type, (e) => { if (e.target.closest?.('.window-header, .resize-handle, .os-icons, .wid-bar')) e.stopPropagation(); }, { capture: true, signal: run.off.signal });
            const pick = el('select', '', ...[['up', T('at the top', 'in alto')], ['down', T('at the bottom', 'in basso')]].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
            const row = el('label', 'os-opt vx-floor', el('span', '', T('Where the floor is', 'Dove sta il pavimento')), pick);
            pick.addEventListener('change', win);
            document.querySelector('#win-look .window-content-inner').append(row);
            run.undo.push(() => row.remove());
        },
    }, {
        name: 'SafeEnough', what: T('An antivirus that finds something. Always.', 'Un antivirus che trova qualcosa. Sempre.'), bait: T('free_antivirus.exe', 'antivirus_gratis.exe'), proc: 'safe_enough.exe',
        clues: [T('It removes whatever it finds. Read what it found.', 'Toglie tutto quello che trova. Leggi che cosa ha trovato.'), T('It is on its own list.', 'Nella sua lista c’è anche lui.'), T('Find safe_enough.exe in the list and remove that.', 'Cerca safe_enough.exe nella lista e togli quello.')],
        fact: T('A web page cannot look through the files of your computer. One that finds 900 viruses wants you to pay, to call a number or to install something. Close the tab, then run the antivirus you already have.', 'Una pagina web non può guardare fra i file del tuo computer. Se ne trova una che dice 900 virus, vuole che paghi, che chiami un numero o che installi qualcosa. Chiudi la scheda, poi fai un controllo con l’antivirus che hai già.'),
        start() {
            let found = 900, bad = 0;
            const count = el('p', 'vx-big'), list = el('ul', 'vx-found');
            count.setAttribute('aria-live', 'polite');
            const worse = (n) => {
                found = n; bad = Math.min(3, bad + 1);
                desk.dataset.vx = bad;
                count.textContent = T(`${found} threats found`, `${found} minacce trovate`);
            };
            for (const [name, why] of [['clock.exe', T('Knows what time it is.', 'Sa che ore sono.')], ['wallpaper.jpg', T('Always behind you.', 'Sempre alle tue spalle.')], ['trash', T('Full of rubbish, or about to be.', 'Pieno di spazzatura, o quasi.')], ['keyboard.sys', T('Reads every letter you type. Then writes it.', 'Legge ogni lettera che scrivi. Poi la scrive.')], ['printer.dll', T('There is no printer.', 'Non c’è nessuna stampante.')],
                ['user.exe', T('Opens files it does not know.', 'Apre file che non conosce.')], ['calendar.exe', T('Counts the days.', 'Conta i giorni.')], ['safe_enough.exe', T('Opens windows nobody asked for.', 'Apre finestre che nessuno ha chiesto.')], ['new_folder', T('Empty. Too empty.', 'Vuota. Troppo vuota.')], ['mouse.sys', T('Follows your hand.', 'Segue la tua mano.')], ['internet.lnk', T('Full of strangers.', 'Pieno di sconosciuti.')]]) {
                const b = button('btn quiet', T('Remove', 'Togli'), () => {
                    if (name === 'safe_enough.exe') { win(); return; }
                    b.disabled = true; b.textContent = T('Removed', 'Tolto');
                    worse(found + 17);
                    say(T('Removed. It had friends.', 'Tolto. Aveva degli amici.'));
                });
                b.setAttribute('aria-label', b.textContent + ': ' + name);
                list.append(el('li', '', el('span', '', code(name, 'b'), ' ', el('small', '', why)), b));
            }
            count.textContent = T(`${found} threats found`, `${found} minacce trovate`);
            run.undo.push(() => { delete desk.dataset.vx; });
            fake('SafeEnough', 'top: 24px; left: 320px; width: 520px; height: 470px;', () => say(T('SafeEnough advises you not to close SafeEnough.', 'SafeEnough ti sconsiglia di chiudere SafeEnough.')), count,
                button('btn', T('Remove everything', 'Togli tutto'), () => { worse(found * 2); say(T('Done. There are twice as many.', 'Fatto. Adesso sono il doppio.')); }), list);
        },
    }];

    // ---------- the strip at the bottom: what is going on, the clues and the way out ----------
    const words = el('p'), name = el('b'), more = button('btn quiet', '', () => { if (!run) return; const all = LIST[run.id].clues; say(all[run.clue]); run.clue = Math.min(run.clue + 1, all.length - 1); label(); });
    const out = button('btn', '', () => { if (run) stop(); else hush(); }), strip = el('section', 'vx-strip', name, words, more, out);
    words.setAttribute('role', 'status');
    strip.setAttribute('aria-label', T('Pretend virus', 'Virus finto'));
    document.body.append(strip);
    const label = () => {
        strip.classList.toggle('on', !!(run || words.textContent));
        name.textContent = run ? LIST[run.id].name : '';
        more.textContent = run ? T(`Clue ${run.clue + 1} of 3`, `Indizio ${run.clue + 1} di 3`) : '';
        more.hidden = !run;
        out.textContent = run ? T('Enough, clean up', 'Basta, ripulisci') : 'OK';
        out.hidden = !run && !words.textContent;
    };
    const say = (text) => { words.textContent = text; label(); };
    const hush = () => say('');

    /** Takes everything away. What was there before is there again: nothing of it was ever changed. */
    const clean = () => {
        const r = run;
        if (!r) return;
        run = null;
        r.off.abort();
        r.undo.forEach((fn) => fn());
        odd(); label(); draw();
    };
    const stop = () => { clean(); say(T('Clean. Nothing of yours was touched.', 'Pulito. Le tue cose non sono state toccate.')); };
    const win = () => {
        const id = run.id;
        clean();
        change((s) => { if (!s.won.includes(id)) s.won.push(id); });
        window.vbDid?.('virus');
        draw();
        say(T(`${LIST[id].name}: gone.`, `${LIST[id].name}: sparito.`));
        window.openWindow('win-virus');
        const li = $('virus-list').children[id - 1];
        li.scrollIntoView({ block: 'nearest' }); li.focus({ preventScroll: true });
    };
    const start = (id) => {
        if (PHONE.matches) { say(T('They need a mouse and a big screen: open the desktop on a computer.', 'Servono un mouse e uno schermo grande: apri il desktop da un computer.')); return; }
        clean();
        change((s) => { delete s.bait; });
        run = { id, files: [], off: new AbortController(), undo: [], clue: 0, pid: 60 + Math.floor(Math.random() * 30) };
        if (!$('win-virus').classList.contains('hidden')) window.minimizeWindow('win-virus');
        LIST[id].start();
        odd(); draw();
        say(T('A pretend virus. Your files and settings are not touched.', 'Un virus per finta. I tuoi file e le impostazioni non vengono toccati.'));
        if (id !== 2) more.focus();
    };
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (run) stop(); else hush(); } }, true);
    PHONE.addEventListener('change', () => { if (run) stop(); odd(); draw(); });

    // ---------- the files that are not there: in Home, over the real ones ----------
    const files = el('ul', 'vx-files');
    files.id = 'files-odd';
    files.setAttribute('aria-label', T('Other files', 'Altri file'));
    $('files-list').before(files);
    const throwAway = () => { change((s) => { delete s.bait; s.thrown++; }); window.vbDid?.('bait'); odd(); draw(); say(T('Deleted without opening it. That is all it takes.', 'Eliminato senza aprirlo. Basta questo.')); };
    const odd = () => {
        const bait = kept().bait, home = $('files-list').vbPath?.length === 1, had = files.contains(document.activeElement);
        const all = !home || PHONE.matches ? [] : run ? run.files : LIST[bait] ? [{ name: LIST[bait].bait, open: () => start(bait), drop: throwAway }] : [];
        files.hidden = !all.length;
        files.replaceChildren(...all.map((f) => {
            const menu = (x, y) => showMenu(x, y, [[T('Open', 'Apri'), () => f.open()], [T('Delete', 'Elimina'), () => f.drop()]], b);
            const ext = f.name.split('.').pop().toUpperCase(), b = button('item', '', (e) => { if (!e.detail || touch) f.open(); });   // detail is 0 for a key; with the mouse it takes two clicks, as for the others
            b.append(picture({ type: 'file' }), code(f.name, 'span', 'n'), el('span', 'k', T(ext + ' file', 'File ' + ext)));
            const dots = button('more', $('files-more').content.cloneNode(true), (e) => { e.stopPropagation(); const r = dots.getBoundingClientRect(); menu(r.left, r.bottom); });
            dots.setAttribute('aria-label', T('More: ', 'Altro: ') + f.name); dots.setAttribute('aria-haspopup', 'menu');
            const li = el('li', '', b, dots);
            li.odd = f;
            li.addEventListener('dblclick', (e) => { if (!touch && !e.target.closest('.more')) f.open(); });
            li.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY); });
            b.addEventListener('keydown', (e) => { if (e.key === 'Delete') { e.preventDefault(); f.drop(); } });
            return li;
        }));
        if (had) (files.querySelector('.item') || $('files-list')).focus();
    };
    let touch = false;
    files.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, true);
    draggable(files, (e) => { const f = e.target.closest('.item') && e.target.closest('li').odd; return f && { names: [f.name], text: f.name, f }; }, (where, thing) => { if (where.vbPath?.[1] === TRASH[1]) thing.f.drop(); });
    new MutationObserver(odd).observe($('files-path'), { childList: true });   // js/os-file.js draws it again whenever the folder changes

    // ---------- the collection ----------
    const draw = () => {
        const s = kept(), list = $('virus-list');
        onBox.checked = !s.off;
        $('virus-count').textContent = T(`Beaten: ${s.won.length} of 6.`, `Sconfitti: ${s.won.length} su 6.`) + (s.thrown ? ' ' + T(`Thrown away without opening: ${s.thrown}.`, `Buttati senza aprirli: ${s.thrown}.`) : '');
        $('virus-phone').hidden = !PHONE.matches;
        list.replaceChildren(...LIST.slice(1).map((v, i) => {
            const id = i + 1, won = s.won.includes(id), b = button('btn quiet', won ? T('Again', 'Di nuovo') : T('Start', 'Avvia'), () => start(id)), li = el('li', won ? 'won' : '', el('div', '', el('b', '', v.name), el('span', '', v.what)), b);
            b.setAttribute('aria-label', b.textContent + ': ' + v.name);
            b.disabled = PHONE.matches;
            li.tabIndex = -1;
            if (won) li.append(el('p', '', v.fact));
            return li;
        }));
    };
    onBox.addEventListener('change', () => { change((s) => { s.off = !onBox.checked; delete s.bait; }); odd(); });

    /** For the terminal (js/terminal-extra.js). kill(): the key of what it answers, or null when there is no such process. */
    const PROCS = { desktop: [1, 2], clock: [4, 1], trash: [9, 0], wallpaper: [23, 1] };
    window.vbVirus = {
        start,
        procs: () => [...Object.entries(PROCS).map(([n, [pid, cpu]]) => ({ pid, cpu, name: n })), ...(run ? [{ pid: run.pid, cpu: 96, name: LIST[run.id].proc }] : [])],
        kill(what) {
            const p = window.vbVirus.procs().find((x) => String(x.pid) === what || x.name === what.toLowerCase());
            if (!p) return null;
            if (Object.hasOwn(PROCS, p.name)) return 'kill_' + p.name;
            if (run.id === 1) { win(); return 'kill_ok'; }
            run.pid++;
            return 'kill_back';
        },
    };

    // one day in three, and never the first day: the page has to be known before it can look wrong
    const today = new Date().toLocaleDateString('sv'), s = kept();
    if (s.day !== today) change((n) => {
        n.day = today;
        delete n.bait;
        if (s.day && !s.off && Math.random() < 1 / 3) { const fresh = [1, 2, 3, 4, 5, 6].filter((i) => !s.won.includes(i)); n.bait = any(fresh.length ? fresh : [1, 2, 3, 4, 5, 6]); }
    });
    label(); draw(); odd();
})();
