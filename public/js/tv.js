// public/js/tv.js — the television of a room (tv.html): type the code, or arrive with ?room=ABCD from "Show on the TV". It shows what
// GET api/spia.php?action=tv gives (only public things, chosen in api/tv_lib.php) and never sends anything: it is not a player.
// One small function per game says what goes on the board; a game that is not in BOARDS shows the players, the points and the time.
(() => {
    'use strict';
    const API = 'api/spia.php?action=', STATE_MS = 2000, DRAW_MS = 900;
    const LANGS = ['it', 'en', 'es', 'fr', 'de'];
    const I = window.SpiaI18n, Tela = window.DisegnaTela;
    const saved = () => { try { return JSON.parse(localStorage.getItem('spia_lang')); } catch (e) { return null; } };
    let lang = I.initial(saved, LANGS, (late) => { lang = document.documentElement.lang = late; if (view) draw(); else if (!key) entry(); });
    document.documentElement.lang = lang;
    const PREFIX = { lupus: 'lw_', cucu: 'cu_', botola: 'bo_', probabile: 'pr_', preferiresti: 'pf_', bomba: 'bm_', undercover: 'uc_', mimo: 'mm_', obbligo: 'ob_', proibita: 'pb_', indovina: 'iv_', bugiardo: 'lb_',
        bandiere: 'bd_', bingo: 'bg_', storia: 'st_', scommessa: 'sc_', inventato: 'vi_', dieci: 'dz_', nomi: 'nm_', quizlive: 'ql_', codenames: 'cn_', dadi: 'db_', navale: 'bn_', tavolo: 'tv_', disegna: 'di_', telefono: 'tf_', nascondino: 'hs_', vergogna: 'vg_', processo: 'pc_', onda: 'wv_', scritto: 'sw_', missioni: 'mi_', spia: '' };

    // The words of this page: it, en, es, fr, de. The rest comes from the texts of each game.
    const W = {
        ask: ['Scrivi il codice della stanza', 'Type the code of the room', 'Escribe el código de la sala', 'Écris le code du salon', 'Gib den Code des Raums ein'],
        ask_d: ['È sul telefono di chi ha aperto la stanza. Qui si vede solo quello che possono vedere tutti.', 'It is on the phone of whoever opened the room. Only what everybody may see is shown here.', 'Está en el teléfono de quien abrió la sala. Aquí solo se ve lo que pueden ver todos.', 'Il est sur le téléphone de la personne qui a ouvert le salon. Ici on ne voit que ce que tout le monde peut voir.', 'Er steht auf dem Handy, das den Raum geöffnet hat. Hier sieht man nur, was alle sehen dürfen.'],
        show: ['Mostra', 'Show', 'Mostrar', 'Afficher', 'Anzeigen'],
        no_room: ['Non c’è nessuna stanza con questo codice.', 'There is no room with this code.', 'No hay ninguna sala con este código.', 'Il n’y a pas de salon avec ce code.', 'Es gibt keinen Raum mit diesem Code.'],
        slow: ['Troppi tentativi: aspetta qualche minuto.', 'Too many tries: wait a few minutes.', 'Demasiados intentos: espera unos minutos.', 'Trop d’essais : attends quelques minutes.', 'Zu viele Versuche: warte ein paar Minuten.'],
        closed: ['La stanza è stata chiusa.', 'The room was closed.', 'La sala se ha cerrado.', 'Le salon a été fermé.', 'Der Raum wurde geschlossen.'],
        offline: ['Collegamento perso, riprovo…', 'Connection lost, trying again…', 'Conexión perdida, reintentando…', 'Connexion perdue, nouvel essai…', 'Verbindung verloren, neuer Versuch…'],
        join: ['Entra con il telefono', 'Join with your phone', 'Entra con el teléfono', 'Rejoins avec ton téléphone', 'Mit dem Handy mitspielen'],
        code: ['Codice', 'Code', 'Código', 'Code', 'Code'],
        wait: ['Si comincia dal telefono di chi ha aperto la stanza', 'The phone that opened the room starts the game', 'La partida empieza desde el teléfono que abrió la sala', 'La partie commence depuis le téléphone qui a ouvert le salon', 'Das Handy, das den Raum geöffnet hat, startet das Spiel'],
        players: ['Giocatori', 'Players', 'Jugadores', 'Joueurs', 'Spieler'],
        phones: ['Guardate i telefoni', 'Look at your phones', 'Mirad los teléfonos', 'Regardez vos téléphones', 'Schaut auf eure Handys'],
        phones_d: ['Ognuno legge il suo, senza farlo vedere.', 'Everybody reads their own, without showing it.', 'Cada uno lee el suyo sin enseñarlo.', 'Chacun lit le sien sans le montrer.', 'Jeder liest seins, ohne es zu zeigen.'],
        turn_of: ['Tocca a {p}', '{p}’s turn', 'Le toca a {p}', 'C’est à {p}', '{p} ist dran'],
        answer: ['Rispondete dal telefono', 'Answer on your phone', 'Responded desde el teléfono', 'Répondez sur vos téléphones', 'Antwortet am Handy'],
        vote: ['Si vota', 'Time to vote', 'A votar', 'On vote', 'Jetzt wird abgestimmt'],
        winner: ['Vince {p}!', '{p} wins!', '¡Gana {p}!', '{p} gagne !', '{p} gewinnt!'],
        winners: ['Vincono {p}!', '{p} win!', '¡Ganan {p}!', '{p} gagnent !', '{p} gewinnen!'],
        over: ['Partita finita', 'The game is over', 'Fin de la partida', 'Partie terminée', 'Das Spiel ist aus'],
        round: ['Turno {n} di {m}', 'Round {n} of {m}', 'Turno {n} de {m}', 'Tour {n} sur {m}', 'Runde {n} von {m}'],
        round_n: ['Turno {n}', 'Round {n}', 'Turno {n}', 'Tour {n}', 'Runde {n}'],
        secs: ['Secondi rimasti', 'Seconds left', 'Segundos restantes', 'Secondes restantes', 'Sekunden übrig'],
        done: ['ha fatto', 'done', 'hecho', 'c’est fait', 'fertig'],
        out: ['Esce {p}', '{p} is out', 'Sale {p}', '{p} sort', '{p} scheidet aus'],
        // Who's the spy
        sp_talk: ['Domande e risposte: comincia {p}', 'Questions and answers: {p} starts', 'Preguntas y respuestas: empieza {p}', 'Questions et réponses : {p} commence', 'Fragen und Antworten: {p} beginnt'],
        sp_vote: ['Chi è la spia? Votate', 'Who is the spy? Vote', '¿Quién es el espía? Votad', 'Qui est l’espion ? Votez', 'Wer ist der Spion? Stimmt ab'],
        sp_spies: ['Vince la spia!', 'The spy wins!', '¡Gana el espía!', 'L’espion gagne !', 'Der Spion gewinnt!'],
        sp_civ: ['La spia è stata scoperta!', 'The spy was found!', '¡Han descubierto al espía!', 'L’espion est démasqué !', 'Der Spion ist entlarvt!'],
        sp_was: ['La spia: {p}', 'The spy: {p}', 'El espía: {p}', 'L’espion : {p}', 'Der Spion: {p}'],
        sp_place: ['Il luogo: {x}', 'The place: {x}', 'El lugar: {x}', 'Le lieu : {x}', 'Der Ort: {x}'],
        // The other games
        night: ['È notte', 'It is night', 'Es de noche', 'C’est la nuit', 'Es ist Nacht'],
        day: ['Giorno {n}', 'Day {n}', 'Día {n}', 'Jour {n}', 'Tag {n}'],
        died: ['Questa notte: {p}', 'Last night: {p}', 'Esta noche: {p}', 'Cette nuit : {p}', 'Heute Nacht: {p}'],
        nobody_died: ['Questa notte non è morto nessuno', 'Nobody died last night', 'Esta noche no ha muerto nadie', 'Personne n’est mort cette nuit', 'Heute Nacht ist niemand gestorben'],
        hold: ['La bomba è di {p}', '{p} has the bomb', 'La bomba la tiene {p}', '{p} a la bombe', '{p} hat die Bombe'],
        boom: ['Bum! È scoppiata a {p}', 'Boom! It went off on {p}', '¡Bum! Le ha explotado a {p}', 'Boum ! Elle a explosé sur {p}', 'Bumm! Sie ist bei {p} explodiert'],
        likely: ['Chi è più probabile che…', 'Who is most likely to…', '¿Quién es más probable que…', 'Qui est le plus susceptible de…', 'Wer würde am ehesten…'],
        rather: ['Preferiresti…', 'Would you rather…', '¿Qué prefieres…?', 'Tu préfères…', 'Würdest du lieber…'],
        clue: ['{p} dice un indizio', '{p} gives a clue', '{p} da una pista', '{p} donne un indice', '{p} gibt einen Hinweis'],
        words: ['Le parole: {a} e {b}', 'The words: {a} and {b}', 'Las palabras: {a} y {b}', 'Les mots : {a} et {b}', 'Die Wörter: {a} und {b}'],
        mimes: ['{p} mima', '{p} mimes', '{p} hace la mímica', '{p} mime', '{p} macht Pantomime'],
        explains: ['{p} fa indovinare', '{p} explains the word', '{p} hace adivinar', '{p} fait deviner', '{p} erklärt'],
        checks: ['Controlla {p}', '{p} checks', 'Vigila {p}', '{p} surveille', '{p} passt auf'],
        team: ['Squadra {n}', 'Team {n}', 'Equipo {n}', 'Équipe {n}', 'Team {n}'],
        red: ['Rossi', 'Red', 'Rojos', 'Rouges', 'Rot'],
        blue: ['Blu', 'Blue', 'Azules', 'Bleus', 'Blau'],
        truth: ['Verità', 'Truth', 'Verdad', 'Vérité', 'Wahrheit'],
        dare: ['Obbligo', 'Dare', 'Reto', 'Action', 'Pflicht'],
        truth_dare: ['{p}: obbligo o verità?', '{p}: truth or dare?', '{p}: ¿verdad o reto?', '{p} : action ou vérité ?', '{p}: Wahrheit oder Pflicht?'],
        keeps: ['{p} ha la parola: fate domande da sì o no', '{p} has the word: ask yes or no questions', '{p} tiene la palabra: preguntas de sí o no', '{p} a le mot : posez des questions oui ou non', '{p} hat das Wort: stellt Ja-Nein-Fragen'],
        questions: ['Domande: {n} di {m}', 'Questions: {n} of {m}', 'Preguntas: {n} de {m}', 'Questions : {n} sur {m}', 'Fragen: {n} von {m}'],
        yes: ['Sì', 'Yes', 'Sí', 'Oui', 'Ja'],
        no: ['No', 'No', 'No', 'Non', 'Nein'],
        was: ['Era: {x}', 'It was: {x}', 'Era: {x}', 'C’était : {x}', 'Es war: {x}'],
        liar: ['Chi ha avuto un’altra domanda?', 'Who had another question?', '¿Quién tenía otra pregunta?', 'Qui avait une autre question ?', 'Wer hatte eine andere Frage?'],
        liar_was: ['Il bugiardo era {p}', 'The liar was {p}', 'El mentiroso era {p}', 'Le menteur était {p}', 'Der Lügner war {p}'],
        real_q: ['La domanda di tutti', 'Everybody’s question', 'La pregunta de todos', 'La question de tous', 'Die Frage von allen'],
        fake_q: ['La domanda del bugiardo', 'The liar’s question', 'La pregunta del mentiroso', 'La question du menteur', 'Die Frage des Lügners'],
        writes: ['{p} scrive una frase', '{p} writes a sentence', '{p} escribe una frase', '{p} écrit une phrase', '{p} schreibt einen Satz'],
        best_line: ['Votate la frase più bella', 'Vote for the best sentence', 'Votad la mejor frase', 'Votez pour la meilleure phrase', 'Stimmt für den besten Satz'],
        bets: ['{p} sfida {q}', '{p} challenges {q}', '{p} reta a {q}', '{p} défie {q}', '{p} fordert {q} heraus'],
        picks: ['{p} sceglie chi sfidare', '{p} chooses who to challenge', '{p} elige a quién retar', '{p} choisit qui défier', '{p} wählt, wen er herausfordert'],
        stake: ['In palio: {n}', 'At stake: {n}', 'En juego: {n}', 'En jeu : {n}', 'Einsatz: {n}'],
        true_false: ['Notizie assurde', 'True or made up?', '¿Verdadero o inventado?', 'Vrai ou inventé ?', 'Wahr oder erfunden?'],
        about: ['Scrivete una frase su {p}', 'Write a sentence about {p}', 'Escribid una frase sobre {p}', 'Écrivez une phrase sur {p}', 'Schreibt einen Satz über {p}'],
        letter: ['Lettera', 'Letter', 'Letra', 'Lettre', 'Buchstabe'],
        speaks: ['Parla {p}', '{p} speaks', 'Habla {p}', '{p} a la parole', '{p} spricht'],
        clue_wait: ['{p} pensa a un indizio', '{p} is thinking of a clue', '{p} piensa una pista', '{p} cherche un indice', '{p} überlegt einen Hinweis'],
        clue_is: ['Indizio: {x}', 'Clue: {x}', 'Pista: {x}', 'Indice : {x}', 'Hinweis: {x}'],
        from_to: ['Da «{a}» a «{b}»', 'From “{a}” to “{b}”', 'De «{a}» a «{b}»', 'De « {a} » à « {b} »', 'Von „{a}“ zu „{b}“'],
        clicks: ['{n} clic', '{n} clicks', '{n} clics', '{n} clics', '{n} Klicks'],
        dice: ['Dadi sul tavolo: {n}', 'Dice on the table: {n}', 'Dados en la mesa: {n}', 'Dés sur la table : {n}', 'Würfel auf dem Tisch: {n}'],
        there_were: ['Ce n’erano {n}', 'There were {n}', 'Había {n}', 'Il y en avait {n}', 'Es waren {n}'],
        loses_die: ['{p} perde un dado', '{p} loses a die', '{p} pierde un dado', '{p} perd un dé', '{p} verliert einen Würfel'],
        ships: ['Sistemate le navi sul telefono', 'Place your ships on the phone', 'Colocad los barcos en el teléfono', 'Placez vos bateaux sur le téléphone', 'Stellt eure Schiffe am Handy auf'],
        sea: ['Il mare di {p}', 'The sea of {p}', 'El mar de {p}', 'La mer de {p}', 'Das Meer von {p}'],
        shoots: ['Spara {p}', '{p} shoots', 'Dispara {p}', '{p} tire', '{p} schießt'],
        draws: ['Disegna {p}', '{p} draws', 'Dibuja {p}', '{p} dessine', '{p} zeichnet'],
        choosing: ['{p} sceglie una parola', '{p} is choosing a word', '{p} elige una palabra', '{p} choisit un mot', '{p} wählt ein Wort'],
        first: ['Vince la sfida: {p}', 'Wins the challenge: {p}', 'Gana el reto: {p}', 'Remporte le défi : {p}', 'Gewinnt die Aufgabe: {p}'],
        got: ['{p} ha indovinato!', '{p} got it!', '¡{p} lo ha adivinado!', '{p} a trouvé !', '{p} hat es erraten!'],
        dealer_says: ['{p} dice le vite di tutti', '{p} says everybody’s lives', '{p} dice las vidas de todos', '{p} dit les vies de tous', '{p} sagt die Leben von allen'],
        knock: ['Il mazziere {p} bussa', 'The dealer {p} knocks', 'El que reparte, {p}, llama', 'Le donneur {p} frappe', 'Der Geber {p} klopft'],
        loses_life: ['{p} perde una vita', '{p} loses a life', '{p} pierde una vida', '{p} perd une vie', '{p} verliert ein Leben'],
    };
    const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m));
    const w = (k, v) => fill(W[k][LANGS.indexOf(lang)], v);
    const t = (k, v) => I.t(lang, k, v);
    /** A text of the server: one per language ({it: ...} or [it, en, es, fr, de]) or already a plain one. */
    const tx = (x) => (x === null || x === undefined ? '' : typeof x !== 'object' ? String(x) : Array.isArray(x) ? x[LANGS.indexOf(lang)] ?? x[1] : x[lang] ?? x.en ?? x.it ?? '');

    function h(tag, cls, ...kids) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false && k !== '') el.append(k);   // append(): a text stays a text
        return el;
    }
    const big = (s) => h('p', 'big', s);
    const huge = (s) => h('p', 'huge', s);
    const note = (s) => h('p', 'note', s);

    // ---------- the room ----------
    let code = '', key = '', view = null, shown = '', dead = false;
    const G = () => view.play;
    const name = (id) => (view.players.find((p) => p.id === +id) || { name: t('someone') }).name;   // 'someone' has left the room
    const here = (id) => view.players.some((p) => p.id === +id);
    const names = (ids) => ids.map(name).join(', ');
    const won = (ids) => (ids && ids.length ? w(ids.length > 1 ? 'winners' : 'winner', { p: names(ids) }) : w('over'));

    let pace = 1;   // more than 1 for a while after "too many requests": see api() in js/spia/app.js
    async function ask(query, headers) {
        const r = await fetch(API + query, { headers, cache: 'no-store', credentials: 'same-origin' });
        const j = await r.json().catch(() => ({}));
        pace = r.status === 429 ? Math.min(2.5, pace * 1.3) : Math.max(1, pace * 0.99);
        if (!r.ok) throw Object.assign(new Error('api'), { status: r.status });
        return j;
    }

    // ---------- the boards ----------
    /** Four answers (or two): the right one stands out at the end. */
    const options = (list, right, counts) => h('ol', 'options', list.map((o, i) => h('li', right === undefined || right === null ? '' : i === right ? 'right' : 'wrong', h('b', '', 'ABCD'[i]), h('span', '', o), counts ? h('i', '', String(counts[i] || 0)) : null)));
    const answers = (list) => h('ol', 'answers' + (list.length > 8 ? ' long' : ''), list);
    const lines = (list) => h('ul', 'lines', list);
    const emoji = (iso) => String.fromCodePoint(...[...iso].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
    /** Many televisions and Windows have no flags among their letters: the Italian one drawn on a canvas has no colour, and the code is shown. */
    const FLAGS = (() => {
        const x = h('canvas').getContext('2d', { willReadFrequently: true });
        x.font = '32px sans-serif'; x.textBaseline = 'top';
        x.fillText(emoji('IT'), 0, 0);
        const d = x.getImageData(0, 0, 48, 48).data;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + 1] > d[i] + 50) return true;
        return false;
    })();
    const flag = (iso, cls = '') => h('span', `flag ${cls}${FLAGS ? '' : ' iso'}`, FLAGS ? emoji(iso) : iso);
    /** Two or three teams: [{name, players, score, on}]. */
    const teams = (list) => h('div', 'teams', list.map((x) => h('div', 'team' + (x.on ? ' on' : ''), h('span', '', x.name), x.score !== undefined ? h('b', '', String(x.score)) : null, h('small', '', names(x.players.filter(here))))));
    /** Who has answered; when the answer is out, only who had it right, with the points. */
    const scored = (g, gain) => {
        const won = Object.entries(gain || {}).filter(([, n]) => n > 0);
        return { done: g.reveal ? won.map(([p]) => +p) : g.answered, notes: Object.fromEntries(won.map(([p, n]) => [p, '+' + n])) };
    };
    const place = (o) => ({ head: [], done: [], points: null, now: null, ...o });

    /** What each game puts on the board: {top (small line), body, now (whose turn), done (who has answered), points {id: n}, notes {id: text}}. */
    const BOARDS = {
        spia(g) {
            if (g.result) return { top: '', body: [huge(w(g.result.winner === 'spies' ? 'sp_spies' : 'sp_civ')), big(w('sp_was', { p: names(g.result.spies || []) })), places[g.result.location_id] ? big(w('sp_place', { x: tx(places[g.result.location_id]) })) : null] };
            if (!g.all_seen) return { body: [huge(w('phones')), big(w('phones_d'))] };
            return { now: g.starter, done: g.vote && g.vote.voted, gone: g.out, body: huge(g.vote && g.vote.open ? w('sp_vote') : w('sp_talk', { p: name(g.starter) })) };
        },
        lupus(g) {
            const role = (r) => t('lw_role_' + r), notes = Object.fromEntries((g.dead || []).filter((d) => d.role).map((d) => [d.p, role(d.role)]));
            if (g.result) return { gone: [], notes: Object.fromEntries(Object.entries(g.result.roles || {}).map(([p, r]) => [p, role(typeof r === 'string' ? r : r.role)])), body: huge(t('lw_win_' + g.result.winner)) };
            const night = g.dawn && g.phase === 'day' && big(g.dawn.died.length ? w('died', { p: names(g.dawn.died) }) : w('nobody_died'));
            const body = g.phase === 'reveal' ? [huge(w('phones')), big(w('phones_d'))] : g.phase === 'night' ? [huge(w('night')), big(w('phones'))] : [huge(g.vote.open ? w('vote') : w('day', { n: g.day })), night];
            return { notes, done: g.vote.voted, body };
        },
        cucu(g) {
            const card = (c) => t('cu_card', { rank: { 1: t('cu_ace'), 8: t('cu_fante'), 9: t('cu_cavallo'), 10: t('cu_re') }[c[1]] || c[1], suit: t('cu_suit_' + c[0]) });
            if (g.result) return { body: huge(won(g.result.winner ? [g.result.winner] : [])), points: g.result.lives };
            if (g.reveal) return { notes: Object.fromEntries(Object.entries(g.reveal.cards || {}).filter(([, c]) => c).map(([p, c]) => [p, card(c)])), body: huge(g.reveal.loser ? w('loses_life', { p: names([].concat(g.reveal.loser)) }) : t('cu_reveal_title')) };
            const now = g.phase === 'swap' ? g.turn : g.dealer;
            return { now, body: huge(w({ recite: 'dealer_says', knock: 'knock' }[g.phase] || 'turn_of', { p: name(now) })) };
        },
        botola: (g) => ({ points: g.lives, done: g.reveal ? g.answered.filter((p) => !g.reveal.hit.includes(p)) : g.answered, body: g.result ? huge(won(g.result.winner ? [g.result.winner] : [])) : [big(tx(g.q.text)), options(tx(g.q.options), g.reveal && g.reveal.right)] }),
        quizlive: (g) => ({ points: Object.fromEntries((g.board || []).map((r) => [r.id, r.points])), ...scored(g, g.reveal && g.reveal.gains), top: w('round', { n: g.n, m: g.total }),
            body: g.result ? huge(won(g.result.winners)) : [big(g.q.text), options(g.q.options, g.reveal && g.reveal.right, g.reveal && g.reveal.counts)] }),
        bandiere: (g) => ({ points: g.points, ...scored(g, g.reveal && g.reveal.gain), top: w('round', { n: g.round, m: g.total }), body: g.result ? huge(won(g.result.winners)) : [
            g.q.flag ? flag(g.q.flag) : null, g.q.prompt ? huge(tx(g.q.prompt)) : null,
            options(tx(g.q.options).map((o) => (/^[A-Z]{2}$/.test(o) ? flag(o, 'small') : o)), g.reveal && g.reveal.right)] }),
        inventato: (g) => ({ points: g.points, ...scored(g, g.reveal && g.reveal.gain), top: w('round', { n: g.round, m: g.total }), body: g.result ? huge(won(g.result.winners))
            : [note(w('true_false')), big(tx(g.q.text)), g.reveal ? [huge(t(g.reveal.truth ? 'vi_true' : 'vi_fake')), big(tx(g.reveal.explain))] : null] }),
        probabile: (g) => ({ points: g.reveal && g.reveal.counts, done: g.voted, top: w('round', { n: g.round, m: g.rules.rounds }), body: g.result ? huge(w('over'))
            : [note(w('likely')), huge(tx(g.q.text)), g.reveal && g.reveal.marked.length ? big(names(g.reveal.marked)) : null] }),
        preferiresti: (g) => ({ points: g.result && Object.fromEntries(g.result.rows.map((r) => [r.p, r.pts])), done: g.voted, top: w('round', { n: g.round, m: g.rules.rounds }), body: g.result ? huge(won(best(g.result.rows)))
            : [note(w('rather')), h('div', 'teams two', ['a', 'b'].map((k) => h('div', 'team' + (g.reveal && g.reveal[k] > g.reveal[k === 'a' ? 'b' : 'a'] ? ' on' : ''), h('span', '', tx(g.q[k])), g.reveal ? h('b', '', String(g.reveal[k])) : null)))] }),
        bomba: (g) => ({ points: g.lives, now: g.holder, body: g.result ? huge(won(g.result.winner ? [g.result.winner] : [])) : [huge(tx(g.q.text)), big(g.boom ? w('boom', { p: name(g.boom.p) }) : w('hold', { p: name(g.holder) }))] }),
        undercover(g) {
            const notes = Object.fromEntries((g.out || []).map((o) => [o.p, t('uc_role_' + o.role)]));
            if (g.result) return { gone: [], notes: Object.fromEntries(g.result.rows.map((r) => [r.p, t('uc_role_' + r.role)])), body: [huge(t('uc_winner_' + g.result.winner)), big(w('words', { a: tx(g.result.civ), b: tx(g.result.und) }))] };
            const out = g.phase !== 'clue' && g.phase !== 'vote' && g.last && big(w('out', { p: name(g.last.p) }));
            return { notes, now: g.speaker, done: g.voted, top: w('round_n', { n: g.round }), body: [huge(g.phase === 'read' ? w('phones') : g.speaker ? w('clue', { p: name(g.speaker) }) : g.phase === 'vote' ? w('vote') : ''), out] };
        },
        mimo(g) {
            const list = g.score.map((n, i) => ({ name: w('team', { n: i + 1 }), score: n, on: g.result ? g.result.winner === i : g.team === i, players: Object.keys(g.team_of).filter((p) => g.team_of[p] === i) }));
            const last = !g.result && g.phase !== 'play' && g.last && g.last.words && g.last.words.length ? big(g.last.words.map(tx).join(' · ')) : null;
            return { now: g.mime, top: w('round', { n: g.round, m: g.rounds }), body: [huge(g.result ? w('over') : w('mimes', { p: name(g.mime) })), last, teams(list)] };
        },
        proibita(g) {
            const list = Object.keys(g.teams).map((k) => ({ name: w('team', { n: k }), score: g.score[k], on: g.result ? g.result.winner === k : g.team === k, players: g.teams[k] }));
            const log = g.phase === 'turn_end' && g.log && g.log.length ? lines(g.log.slice(-6).map((l) => h('li', l.r === 'right' || l.r === 'ok' ? 'good' : 'bad', tx(l.word)))) : null;
            return { now: g.giver, top: w('round', { n: g.turn, m: g.turns }), body: [huge(g.result ? w('over') : w('explains', { p: name(g.giver) })), g.result ? null : big(w('checks', { p: name(g.guardian) })), log, teams(list)] };
        },
        obbligo: (g) => ({ points: g.pts, now: g.cur, done: g.voted, top: w('round', { n: g.lap, m: g.laps }), body: g.result ? huge(won(g.result.winners))
            : g.card ? [note(name(g.cur) + ' · ' + w(g.card.k === 't' ? 'truth' : 'dare')), big(tx(g.card.text)), g.phase === 'vote' ? note(w('vote')) : null] : huge(w('truth_dare', { p: name(g.cur) })) }),
        indovina(g) {
            const count = (a) => Object.values(g.answers || {}).filter((x) => (x && x.a !== undefined ? x.a : x) === a).length;
            return { points: g.scores, now: g.keeper, top: w('round', { n: g.round, m: g.total }), body: g.result ? huge(won(g.result.winners)) : g.reveal ? [huge(w('was', { x: tx(g.reveal.word) })), g.reveal.p ? big(w('got', { p: name(g.reveal.p) })) : null]
                : [huge(w('keeps', { p: name(g.keeper) })), big(`${w('questions', { n: Object.keys(g.answers || {}).length, m: g.limit })} · ${w('yes')} ${count('yes')} · ${w('no')} ${count('no')}`)] };
        },
        bugiardo(g) {
            const val = (v) => (g.qtype === 'c' ? tx(g.opts[v]) : g.qtype === 'u' ? `${v} ${tx(g.opts).split('|')[v === 1 ? 0 : 1]}` : tx(v));
            const list = g.shown ? answers(g.shown.map((a) => h('li', '', val(a.v), a.p ? h('small', '', name(a.p)) : null))) : null;
            const l = g.last;
            return { points: g.scores, done: g.phase === 'vote' ? g.voted : g.answered, top: w('round', { n: g.round, m: g.total }), body: g.result ? huge(won(g.result.winners))
                : g.phase === 'reveal' && l ? [huge(l.liar ? w('liar_was', { p: name(l.liar) }) : w('over')), l.true ? [note(w('real_q')), big(tx(l.true)), note(w('fake_q')), big(tx(l.fake))] : null]
                    : [g.question ? note(w('real_q')) : null, huge(g.phase === 'answer' ? w('answer') : g.question ? tx(g.question) : w('liar')), list] };
        },
        bingo: (g) => ({ points: g.counts, body: [g.result ? huge(won((g.winners || []).filter((x) => x.place === 1).map((x) => x.p))) : g.said.length ? huge(g.pool[g.said[g.said.length - 1]]) : huge('Bingo'),
            h('ul', 'pool', g.pool.map((p, i) => h('li', g.said.includes(i) ? 'on' : '', p)))] }),
        storia: (g) => ({ now: g.writer, done: g.voted, top: w('round', { n: Math.min(g.turn + (g.writer ? 1 : 0), g.turns_total), m: g.turns_total }), body: g.result
            ? [huge(won(g.result.winners)), story(g.result.story.map((l) => [l.text, (g.result.best || []).includes(l.i)]))]
            : g.story ? [g.phase === 'vote' ? note(w('best_line')) : null, story(g.story.map((l) => [l.tr ? tx(l.tr) : l.t, false]))] : huge(w('writes', { p: name(g.writer) })) }),
        scommessa: (g) => ({ points: g.chips, now: g.target || g.cur, done: g.voted, top: w('round', { n: g.round, m: g.rounds }), body: g.result ? huge(won(g.result.winners))
            : g.target ? [note(w('bets', { p: name(g.cur), q: name(g.target) }) + ' · ' + w('stake', { n: g.stake })), g.card ? big(tx(g.card.text)) : null, g.phase === 'vote' ? note(w('vote')) : null, g.reveal ? huge(`${g.reveal.ok} – ${g.reveal.no}`) : null] : huge(w('picks', { p: name(g.cur) })) }),
        dieci: (g) => ({ points: g.scores, now: g.target, done: g.phase === 'vote' ? g.voted : g.wrote, top: w('round', { n: g.round, m: g.rounds }), body: g.result ? huge(won(best(g.result.rows)))
            : g.reveal ? [note(name(g.target)), g.reveal.rows.length ? null : big(t('dz_rv_none')), answers(g.reveal.rows.map((r) => h('li', r.win || r.prize ? 'on' : '', r.text, h('small', '', name(r.p) + ' · ' + r.n))))]
                : g.items ? [note(w('vote') + ' · ' + name(g.target)), answers(g.items.map((x) => h('li', '', x.text)))] : huge(w('about', { p: name(g.target) })) }),
        vergogna(g) {
            const say = (cards) => window.VergognaFill(tx(g.black.text), cards.map(tx)).map((p) => (p.k === 'w' ? h('b', '', p.t) : p.k === 'gap' ? '____' : p.t));
            const winner = g.reveal && g.reveal.p, rest = (g.answers || []).filter((x, i) => !g.reveal || i !== g.reveal.i);
            return { points: g.scores, now: g.result ? null : g.judge, done: g.played, top: w('round_n', { n: g.round }), body: g.result ? huge(won(g.result.winners))
                : [winner ? note(t('vg_wins', { p: name(winner) })) : null, huge(say(winner ? g.answers[g.reveal.i] : [])), g.reveal && !winner ? big(t('vg_nobody')) : null,
                    rest.length ? answers(rest.map((x) => h('li', '', x.map(tx).join(' + ')))) : null] };
        },
        processo(g) {
            const v = g.verdict;
            return { points: g.scores, now: g.result ? null : g.speaker, done: g.voted, top: w('round', { n: g.round, m: g.total }), body: g.result ? huge(won(g.result.winners))
                : [note(`${t('pc_r_prosecutor')}: ${name(g.prosecutor)} · ${t('pc_r_lawyer')}: ${name(g.lawyer)}`), v ? huge(t(v.guilty ? 'pc_guilty' : 'pc_innocent')) : null,
                    (v ? big : huge)(`${name(g.defendant)} ${tx(g.charge)}.`), g.speaker ? big(w('speaks', { p: name(g.speaker) })) : g.phase === 'vote' ? big(w('vote')) : null,
                    v && v.g + v.i ? note(t('pc_votes', { g: v.g, i: v.i })) : null, g.sentence ? big(`${t('pc_sentence')}: ${tx(g.sentence)}`) : null] };
        },
        onda(g) {
            const at = (cls, from, to, x) => { const el = h('span', cls, x); el.style.left = from + '%'; if (to !== null) el.style.width = to - from + '%'; return el; }, m = g.target;
            const dial = h('div', 'dial', h('div', '', m === null ? null : [at('b2', m - 15.5, m + 15.5), at('b3', m - 9.5, m + 9.5), at('b4', m - 4.5, m + 4.5)], g.phase === 'clue' ? null : at('needle', g.pos, null)));
            const two = g.team === null ? null : teams([0, 1].map((n) => ({ name: t('wv_team_' + n), score: g.scores[n], on: g.result ? g.result.team === n : g.team === n, players: Object.keys(g.team_of).filter((p) => g.team_of[p] === n) })));
            const total = g.team === null ? big(t(g.result ? 'wv_out_of' : 'wv_points', { n: g.scores[0], m: g.result && g.result.max })) : null;
            return { now: g.result ? null : g.giver, top: w('round', { n: g.round, m: g.total }), body: g.result ? [huge(g.result.team !== null ? t('wv_wins', { t: t('wv_team_' + g.result.team) }) : g.team === null ? w('over') : t('wv_draw')), total, two]
                : [g.phase === 'clue' ? big(t('wv_wait_clue', { p: name(g.giver) })) : [note(t('wv_clue_of', { p: name(g.giver) })), huge(g.clue || t('wv_clue_aloud'))], h('div', 'ends', g.scale.map((x) => h('b', '', tx(x)))), dial,
                    g.gain ? big(`${t('wv_got_' + g.gain.pts)} +${g.gain.pts}`) : g.phase === 'side' ? big(t('wv_side_q', { t: t('wv_team_' + (1 - g.team)) })) : null, total, two] };
        },
        scritto(g) {
            const x = g.phase === 'reveal' && g.items[g.k], n = x ? Object.values(x.votes).filter((q) => x.by.includes(q)).length : 0, on = (g.items || []).filter((i) => i.text && !i.by);
            return { points: g.scores, done: g.wrote, top: w('round', { n: g.round, m: g.total }), body: g.result ? huge(won(g.result.winners))
                : g.phase === 'write' ? [huge(tx(g.q)), note(w('answer'))]
                    : [note(tx(g.q)), x ? [huge(x.text), big(`${t('sw_signed')}: ${x.by.map(name).join(' + ')}`), note(`${t('sw_got')}: ${n} · ${t('sw_fell')}: ${Object.keys(x.votes).length - n}`)]
                        : on.length === 1 ? [huge(on[0].text), big(t('sw_who')), note(t('sw_chosen', { n: g.done, m: g.active.length }))] : [answers(on.map((i) => h('li', '', i.text))), big(t('sw_who'))]] };
        },
        missioni(g) {
            const mission = (x) => window.MissioniFill(x.q, lang, g.names[x.t]).map((p) => (p.who ? h('b', '', p.t) : p.t));
            const until = g.ends && t('mi_until', { t: new Date(g.ends * 1000).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }) });
            return { points: g.scores, body: g.result ? [huge(g.result.winners.length ? won(g.result.winners) : w('over')), lines((g.log || []).filter((x) => x.e === 'done' && x.st !== 'void').slice(-8).reverse().map((x) => h('li', '', h('span', '', h('b', '', g.names[x.p] + ': '), mission(x)))))]
                : [huge(t('mi_tv')), until ? note(until) : null] };
        },
        nomi: (g) => ({ points: g.scores, done: g.sent, top: w('round', { n: g.round, m: g.rounds }), notes: g.review && Object.fromEntries(Object.entries(g.review.round || {}).map(([p, n]) => [p, '+' + n])),
            body: g.result ? huge(won(best(g.result.rows))) : [note(w('letter')), h('p', 'letter', g.letter), h('ul', 'pool', g.rules.cats.map((c) => h('li', '', t('nm_cat_' + c))))] }),
        codenames(g) {
            const team = (k) => ({ name: w(k === 'r' ? 'red' : 'blue'), score: g.left[k], on: g.result ? g.result.winner === k : g.turn === k, players: Object.keys(g.team).filter((p) => g.team[p] === k) });
            return { now: g.phase === 'clue' ? g.cap[g.turn] : null, body: [
                big(g.result ? (g.result.winner ? t('cn_winner', { team: t('cn_team_' + g.result.winner) }) : w('over')) : g.clue && g.phase === 'guess' ? w('clue_is', { x: `${g.clue.word || t('cn_clue_spoken')} · ${g.clue.number}` }) : w('clue_wait', { p: name(g.cap[g.turn]) })),
                h('ul', 'cards', g.cards.map((c) => h('li', c.up ? 'up c-' + c.c : '', c.w))), teams([team('r'), team('b')])] };
        },
        catena: (g) => ({ points: g.points, done: Object.keys(g.prog || {}).filter((p) => g.prog[p].done).map(Number), notes: Object.fromEntries(Object.entries(g.prog || {}).map(([p, x]) => [p, w('clicks', { n: x.clicks })])), top: w('round', { n: g.round, m: g.total }),
            body: g.result ? huge(won(g.result.winners)) : [huge(w('from_to', { a: g.challenge.start.replace(/_/g, ' '), b: g.challenge.target.replace(/_/g, ' ') })), g.winner ? big(w('first', { p: name(g.winner) })) : null] }),
        dadi(g) {
            const bid = (b) => h('p', 'dice', `${b.n} ×`, die(b.f));
            if (g.result) return { points: g.left, body: huge(won(g.result.winner ? [g.result.winner] : [])) };
            if (g.shown) return { points: g.left, body: [bid(g.shown.bid), big(`${w('there_were', { n: g.shown.count })} · ${w('loses_die', { p: name(g.shown.loser) })}`), lines(Object.entries(g.shown.hands).map(([p, d]) => h('li', '', name(p), h('span', 'dice small', d.map(die)))))] };
            return { points: g.left, now: g.turn, top: w('round_n', { n: g.round }), body: [huge(w('turn_of', { p: name(g.turn) })), g.bid ? [note(name(g.bid.p)), bid(g.bid)] : null, big(w('dice', { n: g.total }))] };
        },
        navale(g) {
            const n = g.rules.size;
            const sea = (b, i) => {   // the sea under fire stands out, not the one of who shoots
                const sunk = b.sunk.flat(), el = h('div', 'sea', [...Array(n * n).keys()].map((c) => h('i', sunk.includes(c) ? 'sunk' : b.hits.includes(c) ? 'hit' : b.shots.includes(c) ? 'miss' : '')));
                el.style.setProperty('--n', n);
                return h('div', 'team' + ((g.result ? g.result.winner === i : g.turn === 1 - i && g.phase === 'play') ? ' on' : ''), h('span', '', w('sea', { p: names(g.teams[i]) })), el);
            };
            return { now: g.phase === 'play' ? g.shooter : null, done: g.phase === 'setup' ? g.teams.filter((x, i) => g.ready[i]).flat() : [],
                body: [big(g.result ? won(g.teams[g.result.winner] || []) : g.phase === 'setup' ? w('ships') : w('shoots', { p: name(g.shooter) })), h('div', 'teams', g.boards.map(sea))] };
        },
        tavolo(g) {   // five boards: X and O, discs, cards, draughts, chess
            const chess = g.kind === 'scacchi', at = (s) => (8 - s[1]) * 8 + 'abcdefgh'.indexOf(s[0]), last = !g.last ? [] : chess ? [at(g.last), at(g.last.slice(2))] : g.last;
            const won = g.result && g.result.winner, seat = (s) => ({ name: name(g.seats[s]), score: g.kind === 'memory' ? g.owner.filter((o) => o === s).length / 2 : undefined, on: g.result ? won === s : g.turn === s, players: [] });
            const face = { tris: (v) => 'XO'[v] || '', forza4: () => '', dama: (v) => (/[WB]/.test(v) ? '♛' : ''), scacchi: (v) => (v === '.' ? '' : { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }[v.toLowerCase()] + '\uFE0E') }[g.kind];
            const cells = g.kind === 'memory' ? g.cards.map((c, i) => h('i', c ? 'up' + (g.owner[i] !== null ? ' s' + g.owner[i] : '') : '', c || ''))
                : [...g.board].map((v, i) => h('i', ((i + (i >> 3)) % 2 === (chess ? 1 : g.kind === 'dama' ? 0 : 2) ? 'dark ' : '') + (v === '.' ? '' : 's' + (chess ? +(v > 'Z') : { w: 0, b: 1 }[v.toLowerCase()] ?? v)) + ((g.line || []).includes(i) ? ' win' : last.includes(i) ? ' last' : ''), face(v) && h('b', '', face(v))));
            const el = h('div', 'grid k-' + g.kind, cells);
            el.style.setProperty('--n', { tris: 3, forza4: 7, memory: 5, dama: 8, scacchi: 8 }[g.kind]);
            return { now: g.result ? null : g.seats[g.turn], top: t('tv_k_' + g.kind), body: h('div', 'table2', el, h('div', 'aside', huge(g.result ? (won === null ? t('tv_draw') : w('winner', { p: name(g.seats[won]) })) : w('turn_of', { p: name(g.seats[g.turn]) })), h('div', 'teams seats', [0, 1].map((s) => { const x = teams([seat(s)]).firstChild; x.classList.add('s' + s); if (g.kind === 'dama') x.lastChild.textContent = t(s ? 'tv_black' : 'tv_white'); return x; })))) };
        },
        disegna(g) {
            const top = t('di_turn_of', { n: g.turn, m: g.turns });
            if (g.result) return { points: g.scores, body: huge(won(g.result.winners)) };
            if (g.phase === 'choose') return { points: g.scores, now: g.drawer, top, body: huge(w('choosing', { p: name(g.drawer) })) };
            const said = h('ul', 'said', g.feed.slice(-7).reverse().map((f) => (f.ok ? h('li', 'good', w('got', { p: name(f.p) })) : h('li', '', h('b', '', name(f.p)), ' ', f.text))));
            const word = g.phase === 'reveal' ? huge(g.last.word) : h('p', 'mask', g.mask.split(' ').map((part) => h('span', '', [...part].map((c) => h('i', c === '_' ? 'gap' : '', c === '_' ? '' : c)))));
            return { points: g.scores, now: g.drawer, done: g.got, top, notes: g.last && Object.fromEntries(Object.entries(g.last.gain).map(([p, n]) => [p, '+' + n])),
                body: h('div', 'drawing', sheet.el, h('div', 'aside', note(w('draws', { p: name(g.drawer) })), word, said)) };
        },
        /** Broken telephone: while the pages are made, who is done; then the page that is read, with the one before it beside. */
        telefono(g) {
            const hearts = g.result && Object.fromEntries(g.result.rows.map((r) => [r.p, '♥ ' + r.n]));
            if (g.result) return { notes: hearts, body: huge(won(g.result.winners)) };
            if (g.phase === 'make') return { done: g.done, top: t('tf_step', { n: g.step + 1, m: g.steps }), body: [huge(w('phones')), big(w('phones_d'))] };
            const real = g.pages.filter((p) => p.k !== 'skip'), p = g.pages[g.pages.length - 1], before = real[real.indexOf(p) - 1];
            const show = (x) => (x.k === 'draw' ? drawn(x.d, t('tf_drew', { p: name(x.p) })) : big(x.tr ? tx(x.tr) : x.t));
            const said = note(t(p.k === 'skip' ? 'tf_skipped' : p.k === 'draw' ? 'tf_drew' : before ? 'tf_wrote' : 'tf_began', { p: name(p.p) }) + (p.n ? ' · ♥ ' + p.n : ''));
            const top = t('tf_chain', { n: g.at[0] + 1, m: g.total });
            if (!before || p.k === 'skip') return { now: p.p, top, body: [said, p.k === 'skip' ? null : show(p)] };
            return { now: p.p, top, body: h('div', 'drawing', show(p.k === 'draw' ? p : before), h('div', 'aside', p.k === 'draw' ? show(before) : null, said, p.k === 'draw' ? null : show(p))) };
        },
        /** No map here: where the seekers are is on their phones only. */
        nascondino(g) {
            const min = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, far = (n) => (n >= 1000 ? `${(n / 1000).toLocaleString(lang)} km` : `${n} m`);
            const said = (c) => (c.kind === 'radar' ? t('hs_l_radar_' + c.ans, { p: name(c.target), r: far(c.r) }) : c.kind !== 'ask' || c.ans === 'late' ? t('hs_l_' + c.ans + (c.ans === 'late' && !c.r ? '_no' : ''), { p: name(c.target) }) : [t('hs_q' + c.q), ' ', h('b', '', `${name(c.target)}: ${c.text}`)]);
            const found = Object.fromEntries(g.found.map((f) => [f.p, t('hs_p_found', { t: min(f.t) })]));
            const notes = { ...Object.fromEntries([...g.seekers.map((p) => [p, t('hs_p_seeks')]), ...g.hiders.map((p) => [p, t(g.phase === 'hide' && !g.ready.includes(p) ? 'hs_p_moving' : 'hs_p_hides')])]), ...found };
            if (g.result) return { notes: found, body: [huge(g.result.reason === 'found' ? t('hs_win_s') : won(g.result.winners)), big(t('hs_reason_' + g.result.reason))] };
            if (g.phase === 'hide') return { notes, done: g.ready, body: [huge(t('hs_ready_n', { n: g.ready.filter((p) => g.loose.includes(p)).length, m: g.loose.length })), note(t('hs_safety'))] };
            return { notes, done: g.found.map((f) => f.p), body: [huge(t('hs_seeking', { n: g.loose.length })), lines(g.clues.slice(-6).reverse().map((c) => h('li', '', h('span', '', said(c)))))] };
        },
    };
    const PIPS = ['', '4', '08', '048', '0268', '02468', '023568'];
    function die(f) {
        const el = h('span', 'die', [...'012345678'].map((c) => h('i', PIPS[f].includes(c) ? 'pip' : '')));
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', String(f));
        return el;
    }
    const story = (list) => h('div', 'story' + (list.length > 8 ? ' long' : ''), list.map(([s, on]) => h('span', on ? 'on' : '', s + ' ')));
    /** Who has the most points in the final rows. */
    const best = (rows) => { const top = Math.max(...rows.map((r) => r.pts)); return top > 0 ? rows.filter((r) => r.pts === top).map((r) => r.p) : []; };

    // ---------- the clock: the server says how much is left, here it only runs down ----------
    let ends = null;
    function clockFrom(g) {
        const left = g && g.status === 'play' ? g.left ?? g.read_left ?? (g.q && g.q.left) ?? (g.review && g.review.next_left) ?? g.next_left : null;
        const at = typeof left === 'number' ? Date.now() + left * 1000 : g && g.status === 'play' && g.timer_ends ? Date.now() + (g.timer_ends - view.now) * 1000 : null;
        if (g && g.reveal && typeof g.next_left === 'number') ends = Date.now() + g.next_left * 1000;
        else if (at === null || ends === null || Math.abs(at - ends) > 1500) ends = at;   // small differences are the network: no jumps
    }
    setInterval(() => {
        const el = document.querySelector('.clock');
        if (!el) return;
        const s = ends === null ? null : Math.max(0, Math.ceil((ends - Date.now()) / 1000));
        el.hidden = s === null;
        const text = s === null ? '' : s > 99 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
        if (el.textContent !== text) el.textContent = text;
        el.classList.toggle('low', s !== null && s <= 10);
    }, 250);

    // ---------- the page ----------
    const root = document.getElementById('tv');
    const joinUrl = () => `${location.origin}/pages/${view.game}.${view.game === 'nascondino' ? 'php' : 'html'}?room=${view.code}`;
    function qr() {
        const q = window.qrcode(0, 'M');
        q.addData(joinUrl()); q.make();
        const n = q.getModuleCount(), cv = h('canvas', 'qr'), x = cv.getContext('2d');
        cv.width = cv.height = (n + 4) * 8;
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height);   // black on white at night too: that is what cameras read
        x.fillStyle = '#000000';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 2) * 8, (r + 2) * 8, 8, 8);
        cv.setAttribute('role', 'img');
        cv.setAttribute('aria-label', w('join'));
        return cv;
    }
    const joinBox = () => h('div', 'join', qr(), h('div', '', h('span', '', w('join')), h('strong', '', view.code), h('small', '', location.host)));

    function crowd(b) {
        const has = (list, id) => !!list && (Array.isArray(list) ? list : Object.keys(list)).map(Number).includes(id);
        const g = G(), stay = g && (g.alive || g.active), pts = b.points || {};
        const rows = view.players.map((p) => ({ ...p, n: pts[p.id] ?? (b.points || !p.score ? null : p.score), gone: b.gone ? has(b.gone, p.id) : !!stay && !has(stay, p.id) }));
        if (b.points) rows.sort((x, y) => (y.n ?? -1) - (x.n ?? -1));
        const el = h('ol', 'crowd' + (rows.length > 10 ? ' many' : ''), rows.map((p) => h('li', (p.gone ? 'gone ' : '') + (b.now === p.id ? 'now ' : '') + (has(b.done, p.id) ? 'done' : ''),
            h('span', 'who', p.name), has(b.done, p.id) ? h('span', 'tick', '✓', h('span', 'sr', ' ' + w('done'))) : null, b.notes && b.notes[p.id] ? h('small', '', b.notes[p.id]) : null, p.n !== null ? h('b', '', String(p.n)) : null)));
        el.setAttribute('aria-label', w('players'));
        return el;
    }

    /** A long story or twenty players: smaller, until all of it is on the screen (nobody can scroll a television). On a phone the page scrolls. */
    function fit(box) {
        if (matchMedia('(max-width: 760px), (orientation: portrait)').matches) return;
        for (let z = 0.95; z > 0.4 && box.scrollHeight > box.clientHeight + 1; z -= 0.05) for (const el of box.children) el.style.zoom = z;
    }

    const gameName = () => (view.game === 'catena' ? 'Wikisprint' : t(PREFIX[view.game] === undefined ? 'title' : PREFIX[view.game] + 'title'));
    function draw() {
        const g = G(), b = g ? place((BOARDS[view.game] || (() => ({ body: huge(gameName()) })))(g)) : place({ body: [h('div', 'invite', qr(), h('div', '', big(w('join')), h('p', 'code', view.code), note(location.host), note(w('wait'))))] });
        const clock = h('span', 'clock');
        clock.hidden = true;
        clock.setAttribute('role', 'timer');
        clock.setAttribute('aria-label', w('secs'));
        const stage = h('main', 'stage g-' + view.game, b.body);
        stage.setAttribute('aria-live', 'polite');
        root.replaceChildren(h('header', 'top', h('h1', '', gameName()), h('span', 'where', b.top || ''), h('span', 'off'), clock), stage, h('aside', 'side', g ? joinBox() : null, crowd(b)));
        document.title = `${gameName()} · ${view.code}`;
        root.querySelectorAll('.stage, .crowd').forEach(fit);
    }

    const loaded = {};
    /** The texts of the game (its title, roles, winners) are the same file the phones use. */
    const texts = (game) => loaded[game] || (loaded[game] = ['spia', 'cucu', 'catena'].includes(game) ? Promise.resolve() : new Promise((ok) => {
        const s = document.createElement('script');
        s.src = `js/${game}/texts.js`;
        s.onload = s.onerror = ok;
        document.head.append(s);
    }));
    let places = {};
    const same = (v) => JSON.stringify(v, (k, x) => (/^(now|left|next_left|read_left)$/.test(k) ? undefined : x));

    async function poll() {
        if (dead) return;
        try {
            const v = await ask('tv', { 'X-Spia-Tv': key });
            await texts(v.game);
            if (v.game === 'spia' && v.play && v.play.result && !places.ok) {
                try { places = Object.fromEntries((await (await fetch('assets/spia/locations.json')).json()).locations.map((l) => [l.id, l.name])); } catch (e) { /* the place is not shown */ }
                places.ok = true;
            }
            view = v;
            if (v.game === 'nomi' && v.play) v.players.push(...v.play.active.filter((id) => id < 0).map((id) => ({ id, name: t('nm_bot', { n: -id }) })));   // the computers play for points too
            clockFrom(v.play);
            if (same(v) !== shown) { shown = same(v); draw(); }
            offline(false);
            watchDrawing();
        } catch (e) {
            if (e.status === 404) { dead = true; view = null; entry(w('closed')); return; }
            offline(e.status !== 429);
        }
        clearTimeout(timer);
        timer = setTimeout(poll, STATE_MS * pace);
    }
    let timer = null;
    const offline = (yes) => { const el = document.querySelector('.off'); if (el) el.textContent = yes ? w('offline') : ''; };

    // ---------- the drawing of "Draw and guess": only the strokes after those already here ----------
    const sheet = Tela.create();
    let tid = null, since = 0, looking = false, drawTimer = null;
    async function watchDrawing() {
        const g = view && view.game === 'disegna' && G();
        if (looking || !g || (g.phase !== 'draw' && g.tid === tid)) return;
        looking = true;
        clearTimeout(drawTimer);   // poll() calls this too: one loop only
        if (g.tid !== tid) { tid = g.tid; since = 0; sheet.clear(); }
        try {
            const r = await ask(`draw&turn=${tid}&since=${since}`, { 'X-Spia-Tv': key });
            since = r.n;
            sheet.apply(r.ops);
            if (view && G() && r.beat !== G().beat) { clearTimeout(timer); timer = setTimeout(poll, 0); }
        } catch (e) { /* the state request says what is wrong */ }
        looking = false;
        drawTimer = setTimeout(watchDrawing, DRAW_MS * pace);
    }

    /** A finished drawing of "Broken telephone", asked for once by its number. */
    const pictures = new Map();
    function drawn(d, label) {
        const box = h('div', 'picture');
        if (!pictures.has(d)) pictures.set(d, ask('page&id=' + d, { 'X-Spia-Tv': key }).then((r) => r.ops));
        pictures.get(d).then((ops) => box.append(Tela.picture(ops, label)), () => pictures.delete(d));
        return box;
    }

    // ---------- the way in ----------
    function entry(message) {
        const input = h('input', 'codebox'), form = h('form', 'entry', h('h1', '', w('ask')), h('p', 'note', w('ask_d')), input, h('button', '', w('show')), h('p', 'error', message || ''));
        Object.assign(input, { maxLength: 4, autocomplete: 'off', spellcheck: false, value: '' });
        input.setAttribute('aria-label', w('ask'));
        input.setAttribute('autocapitalize', 'characters');
        form.lastChild.setAttribute('role', 'alert');
        form.addEventListener('submit', (e) => { e.preventDefault(); enter(input.value); });
        root.replaceChildren(form);
        input.focus();
    }
    async function enter(text) {
        code = String(text).trim().toUpperCase();
        if (!/^[A-Z0-9]{4}$/.test(code)) { entry(w('no_room')); return; }
        try { key = (await ask('tv&code=' + code)).key; } catch (e) { entry(w(e.status === 404 ? 'no_room' : e.status === 429 ? 'slow' : 'offline')); return; }
        history.replaceState(null, '', '?room=' + code);   // a television switched off and on again finds the room by itself
        dead = false; shown = '';
        poll();
        stayAwake();
    }

    // ---------- the screen stays on, where the browser allows it ----------
    let lock = null;
    async function stayAwake() {
        if (!navigator.wakeLock || document.hidden || dead || (lock && !lock.released)) return;
        try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* not allowed: the television has its own settings */ }
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && key) stayAwake(); });

    const room = new URLSearchParams(location.search).get('room');
    if (room) enter(room); else entry();
})();
