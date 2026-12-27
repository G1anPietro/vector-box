// public/js/os-obiettivi.js — the hidden goals of desktop.php: twenty small things to find while using it, told one line at a time in a window (win-goals). The apps say what was done with
// window.vbDid?.('trash'), and the rest is seen from here. Only WHAT was done counts: the names, the files and the texts of the visitor are never read nor changed, and nothing goes to the server.
// vb_os_goals = { won: [ids], styles: [the ones tried], corners: how many times the logo found one, off: no notices }. Some of them open something small: EYES and SKY.
(() => {
    'use strict';
    const $ = (id) => document.getElementById(id), { T, el, ask } = window.vbFiles, KEY = 'vb_os_goals', PHONE = matchMedia('(max-width: 768px)'), root = document.documentElement;
    const EYES = 5, SKY = 12;   // how many goals open the screen saver and the wallpaper

    // id: [name, clue, what it was, true = it needs a computer]. A '$' = a command of the terminal; '$|' = two of them together
    const GOALS = {
        windows: [T('Ten windows', 'Dieci finestre'), T('There is still room on the desktop.', 'Sul desktop c’è ancora posto.'), T('Ten windows open together. The one you need is under the others.', 'Dieci finestre aperte insieme. Quella che ti serve è sotto le altre.'), true],
        half: [T('Half and half', 'Metà e metà'), T('Try pushing a window against the side of the screen.', 'Prova a spingere una finestra contro il lato dello schermo.'), T('Against the side, a window takes half of the screen. With two of them it is full.', 'Contro il lato una finestra prende metà schermo. Con due è pieno.'), true],
        trash: [T('Bin day', 'Giorno di raccolta'), T('It fills up, and nobody ever takes it down.', 'Si riempie, e nessuno lo porta mai giù.'), T('You emptied the Trash. At home it is still your turn.', 'Hai svuotato il Cestino. A casa tocca comunque a te.')],
        undo: [T('Forget I said that', 'Come non detto'), T('In File a mistake lasts two keys.', 'In File uno sbaglio dura due tasti.'), T('Ctrl+Z works on files too: moved, renamed or thrown away.', 'Ctrl+Z vale anche per i file: spostati, rinominati o buttati.')],
        deep: [T('Boxes in boxes', 'Scatole cinesi'), T('A folder fits in a folder. That one too.', 'Una cartella sta dentro una cartella. Anche quella.'), T('Five folders down. The way back is written at the top.', 'Cinque cartelle più giù. La strada per tornare è scritta in alto.')],
        link: [T('Shortcut', 'Scorciatoia'), T('The desktop can hold the pages of the site too.', 'Sul desktop ci stanno anche le pagine del sito.'), T('You put a page of the site on the desktop. From now on it is one step away.', 'Hai messo una pagina del sito sul desktop. Adesso è a un passo.')],
        paint: [T('Early works', 'Opera prima'), T('A drawing in Paint is yours when you keep it.', 'Un disegno di Paint è tuo quando lo salvi.'), T('Your first drawing is saved. The critics have not arrived yet.', 'Il primo disegno è salvato. La critica non è ancora arrivata.')],
        beat: [T('The first single', 'Il primo singolo'), T('What starts in Beat can end up in Music.', 'Quello che nasce in Ritmo può finire in Musica.'), T('Made in Beat, exported, played in Music. The tour can wait.', 'Fatto in Ritmo, esportato, suonato in Musica. Il tour può aspettare.')],
        pet: [T('Friends again', 'Pace fatta'), T('Leave the pet alone for a while, and it turns its back on you.', 'Se la lasci sola per un po’, la bestiola ti gira le spalle.'), T('It had turned its back on you. One stroke was enough.', 'Ti aveva girato le spalle. È bastata una carezza.'), true],
        styles: [T('A change of clothes', 'Cambio d’abito'), T('The desktop has four styles, and you have not worn them all.', 'Il desktop ha quattro stili, e non li hai provati tutti.'), T('Talvera, Cyberpunk, Frutiger Aero and 1999: you have tried them all.', 'Talvera, Cyberpunk, Frutiger Aero e 1999: li hai provati tutti.')],
        old: [T('The good old days', 'Si stava meglio prima'), T('In 1999 screens were not this wide.', 'Nel 1999 gli schermi non erano così larghi.'), T('1999 on a 4:3 screen. Only the weight of the monitor is missing.', 'Il 1999 su uno schermo 4:3. Manca solo il peso del monitor.'), true],
        mine: [T('Make yourself at home', 'Fai come a casa tua'), T('Somebody else chose this wallpaper.', 'Questo sfondo l’ha scelto qualcun altro.'), T('There is a picture of yours on the desktop.', 'Sul desktop c’è una tua immagine.')],
        cal: [T('See you next year', 'Ci vediamo l’anno prossimo'), T('The clock can be opened. After that, keep going.', 'L’orologio si apre. Poi vai avanti.'), T('Twelve months ahead in the calendar. Nothing planned so far.', 'Dodici mesi avanti nel calendario. Per ora nessun impegno.')],
        $sudo: [T('Who is in charge here', 'Chi comanda qui'), T('In the terminal there is a word for those in charge.', 'Nel terminale c’è una parola per chi comanda.'), T('You typed sudo. It was worth a try.', 'Hai scritto sudo. Valeva la pena provare.')],
        '$|': [T('Plumber', 'Idraulico'), T('In the terminal two commands can be joined with a pipe: |', 'Nel terminale due comandi si collegano con un tubo: |'), T('What comes out of one command goes into the next. Try fortune | cowsay.', 'Quello che esce da un comando entra nel prossimo. Prova fortune | cowsay.')],
        virus: [T('Cured', 'Guarigione'), T('Some viruses are only pretending.', 'Ci sono virus che fanno solo finta.'), T('You got rid of a pretend virus. The real ones are less polite.', 'Hai tolto di mezzo un virus finto. Quelli veri sono meno educati.'), true],
        bait: [T('Nice try', 'A me non la fai'), T('Now and then, in File, there is something nobody put there.', 'Ogni tanto in File c’è qualcosa che non ci ha messo nessuno.'), T('Thrown away without opening it. It is the right thing to do with the real ones too.', 'Buttato senza aprirlo. È la cosa giusta anche con quelli veri.'), true],
        corner: [T('Right in the corner', 'Proprio nell’angolo'), T('One of the screen savers is worth watching for a few minutes.', 'Uno dei salvaschermi merita qualche minuto di attenzione.'), T('The logo went right into the corner.', 'Il logo è finito proprio nell’angolo.'), true],
        doll: [T('Russian dolls', 'Matrioska'), T('The Browser can open this site too.', 'Il Browser sa aprire anche questo sito.'), T('A desktop inside the desktop. In there, there is another Browser.', 'Un desktop dentro il desktop. Lì dentro c’è un altro Browser.'), true],
        midnight: [T('Midnight', 'Mezzanotte'), T('There is an hour that starts with two zeros.', 'C’è un’ora che comincia con due zeri.'), T('You were here after midnight. It will all still be here tomorrow.', 'Eri qui dopo mezzanotte. Domani è ancora tutto qui.')],
    };
    const ALL = Object.keys(GOALS);

    let state = { won: [], styles: [], corners: 0 };
    /** What the browser keeps, or what this page knows when it keeps nothing. */
    const fresh = () => {
        try { const s = { won: [], styles: [], corners: 0, ...JSON.parse(localStorage.getItem(KEY)) }; return { ...s, won: ALL.filter((id) => s.won.includes(id)), styles: [...s.styles], corners: +s.corners || 0 }; } catch { return state; }
    };
    const change = (fn) => { state = fresh(); fn(state); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked: until the page closes */ } draw(); };
    const did = (id) => {
        if (!Object.hasOwn(GOALS, id) || state.won.includes(id)) return;
        change((s) => { s.won.push(id); });
        tell([id]);
    };

    // ---------- the notice: in the bar, where it covers nothing. It waits while the bar is not seen (an app on a phone, the screen saver) ----------
    const note = el('div'), line = [];
    note.id = 'goal-note'; note.setAttribute('role', 'status');
    document.querySelector('.taskbar .nightbtn').before(note);
    const tell = (ids) => { if (self !== top || state.off) return; line.push(...ids); next(); };   // inside the Browser: the desktop around it says it
    const next = () => {
        if (note.firstChild || !line.length) return;
        if (document.hidden || window.vbSaver.on() || document.body.classList.contains('m-open')) { setTimeout(next, 1000); return; }
        const id = line.shift(), star = document.querySelector('#win-goals .goal-star .di').cloneNode(true), b = el('button', '', star, el('span', '', GOALS[id][0]));
        b.type = 'button';
        b.title = T('Hidden achievement found', 'Obiettivo nascosto trovato');
        b.prepend(el('span', 'sr', b.title + ': '));
        const go = () => { if (b.matches(':hover, :focus-visible')) { setTimeout(go, 2000); return; } b.remove(); next(); };
        b.addEventListener('click', () => { b.remove(); window.openWindow('win-goals'); const li = $('goal-list').children[ALL.indexOf(id)]; li.scrollIntoView({ block: 'nearest' }); li.focus({ preventScroll: true }); next(); });
        note.append(b);
        setTimeout(go, 8000);
    };

    // ---------- the window ----------
    const draw = () => {
        const n = state.won.length;
        $('goal-count').textContent = T(`Found: ${n} of ${ALL.length}.`, `Trovati: ${n} su ${ALL.length}.`);
        $('goal-gifts').textContent = n < EYES ? T(`With ${EYES} there is a new screen saver.`, `Con ${EYES} c’è un salvaschermo nuovo.`)
            : n < SKY ? T(`You have a new screen saver, Eyes in the dark. With ${SKY} there is a wallpaper.`, `Hai un salvaschermo nuovo, Occhi nel buio. Con ${SKY} c’è uno sfondo.`)
                : T('You have a new screen saver, Eyes in the dark, and a new wallpaper, Starry sky: they are in Appearance.', 'Hai un salvaschermo nuovo, Occhi nel buio, e uno sfondo nuovo, Cielo stellato: sono in Aspetto.');
        $('goal-on').checked = !state.off;
        $('goal-reset').disabled = !n;
        $('goal-list').replaceChildren(...ALL.map((id) => {
            const [name, clue, what, pc] = GOALS[id], won = state.won.includes(id), li = el('li', won ? 'won' : '', el('b', '', won ? name : T('Not found yet', 'Non ancora trovato')), el('span', '', won ? what : clue));
            if (id === 'corner' && won && state.corners > 1) li.append(el('span', '', T(`Corners so far: ${state.corners}.`, `Angoli finora: ${state.corners}.`)));
            if (pc && !won && PHONE.matches) li.append(el('span', '', T('Only on a computer.', 'Solo da un computer.')));
            li.tabIndex = -1;
            return li;
        }));
        const sky = document.querySelector('[name="os-wall"][value="sky"]').closest('label');
        sky.hidden = n < SKY && root.dataset.wall !== 'sky';
        window.vbSaver.paint();
    };
    $('goal-on').addEventListener('change', (e) => change((s) => { s.off = !e.target.checked; }));
    $('goal-reset').addEventListener('click', async () => {
        if (!await ask(T('Forget all the achievements you found? What they opened is locked again.', 'Dimentichi tutti gli obiettivi trovati? Quello che hanno aperto si richiude.'), { ok: T('Start over', 'Ricomincia') })) return;
        window.vbWall('sky', true);
        change((s) => { s.won = []; s.styles = []; s.corners = 0; });
    });
    PHONE.addEventListener('change', draw);
    addEventListener('storage', (e) => {   // another tab, or the desktop inside the Browser
        if (e.key !== KEY) return;
        const old = state.won;
        state = fresh();
        draw();
        if (!document.hidden) tell(state.won.filter((id) => !old.includes(id)));
    });

    // ---------- what is seen from here ----------
    const look = () => {
        const style = ['retro1999', 'cyber', 'aero'].find((c) => root.classList.contains(c)) || 'talvera';
        if (!state.styles.includes(style)) change((s) => { if (!s.styles.includes(style)) s.styles.push(style); });
        if (state.styles.length > 3) did('styles');
        if (style === 'retro1999' && root.classList.contains('crt43')) did('old');
        if (root.dataset.wall === 'mine' && root.style.getPropertyValue('--wall-mine')) did('mine');
    };
    let months = 0;
    document.addEventListener('click', (e) => {
        if (e.target.closest('#beat-music')) did('beat');   // the button is there only after an export
        if (e.target.closest('#os-when, .cal-day')) months = 0;
        const turn = e.target.closest('.cal-top button');
        if (turn && (months += turn.matches(':last-child') ? 1 : -1) > 11) did('cal');
    }, true);   // before js/os-barra.js draws the month again: after that the button is not in the page
    const night = () => { if (!document.hidden && new Date().getHours() === 0) did('midnight'); };
    setInterval(night, 30000);
    const bar = document.querySelector('.os-open'), count = () => { if (bar.querySelectorAll('.taskbar-btn:not([hidden])').length > 9) did('windows'); };

    window.vbDid = did;
    window.vbGoals = { eyes: () => state.won.length >= EYES, corner() { change((s) => { s.corners++; }); did('corner'); return state.corners; } };   // js/os-salva.js
    state = fresh();
    draw();
    document.addEventListener('DOMContentLoaded', () => {   // the style and the windows are in their places
        look(); night(); count();
        new MutationObserver(look).observe(root, { attributes: true, attributeFilter: ['class', 'style', 'data-wall'] });
        new MutationObserver(count).observe(bar, { attributes: true, attributeFilter: ['hidden'], subtree: true });
        if (self !== top) did('doll');
    });
})();
