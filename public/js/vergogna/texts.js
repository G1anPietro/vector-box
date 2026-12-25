// public/js/vergogna/texts.js — UI strings of "Cards Without Shame" (vergogna) in the five languages of the party games (merged into SpiaI18n, js/spia/i18n.js),
// and VergognaFill(), used by the game and by the television. Each line is [it, en, es, fr, de]. The cards are in lib/vergogna-q.json.
/** A black card with white cards in its gaps: [{t, k}], k = '' text of the card, 'w' a white card, 'gap' a gap still empty. A card with no gap is a question: the answer goes after it. */
window.VergognaFill = (black, whites) => {
    const parts = black.split('____');
    if (parts.length === 1) parts.splice(0, 1, black + ' ', '');
    const out = [];
    parts.forEach((p, i) => {
        if (p) out.push({ t: p, k: '' });
        if (i === parts.length - 1) return;
        const w = whites[i], start = /(^|[.!?…]\s*)$/.test(p);   // a capital letter at the beginning of a sentence
        out.push(w ? { t: start ? w[0].toUpperCase() + w.slice(1) : w, k: 'w' } : { t: '   ', k: 'gap' });
    });
    return out;
};
(() => {
    'use strict';
    const S = window.SpiaI18n && window.SpiaI18n.strings;
    if (!S) return;
    const T = {
        "vg_title": ["Carte senza vergogna", "Cards Without Shame", "Cartas sin vergüenza", "Cartes sans honte", "Karten ohne Scham"],
        "vg_tagline": ["Una carta nera con un buco, sette carte bianche in mano: riempi il buco nel modo peggiore. Il giudice premia la risposta che fa più ridere. Umorismo nero, con le notizie degli ultimi mesi.", "A black card with a gap, seven white cards in your hand: fill the gap in the worst possible way. The judge rewards the funniest answer. Dark humour, with the news of the last months.", "Una carta negra con un hueco, siete cartas blancas en la mano: rellena el hueco de la peor manera. El juez premia la respuesta más divertida. Humor negro, con las noticias de los últimos meses.", "Une carte noire à trou, sept cartes blanches en main : remplis le trou de la pire façon. Le juge récompense la réponse la plus drôle. Humour noir, avec l’actualité des derniers mois.", "Eine schwarze Karte mit Lücke, sieben weiße Karten auf der Hand: Fülle die Lücke auf die schlimmste Art. Der Richter belohnt die lustigste Antwort. Schwarzer Humor, mit den Nachrichten der letzten Monate."],
        "vg_one_phone_note": ["Ognuno gioca dal proprio telefono. Con un solo telefono, aggiungi tutti i giocatori: passa di mano e nasconde le carte di ognuno.", "Everybody plays from their own phone. With a single phone, add all the players: it is passed around and hides everybody’s cards.", "Cada uno juega desde su móvil. Con un solo móvil, añade a todos los jugadores: pasa de mano en mano y oculta las cartas de cada uno.", "Chacun joue depuis son téléphone. Avec un seul téléphone, ajoutez tous les joueurs : il passe de main en main et cache les cartes de chacun.", "Jeder spielt am eigenen Handy. Mit nur einem Handy fügst du alle Spieler hinzu: Es wird herumgereicht und verdeckt die Karten der anderen."],
        "vg_need_three": ["Servono almeno 3 giocatori.", "You need at least 3 players.", "Hacen falta al menos 3 jugadores.", "Il faut au moins 3 joueurs.", "Es braucht mindestens 3 Spieler."],
        "vg_start": ["Dai le carte", "Deal the cards", "Repartir las cartas", "Distribuer les cartes", "Karten geben"],
        "vg_new_match": ["Nuova partita", "New match", "Nueva partida", "Nouvelle partie", "Neue Partie"],
        "vg_settings_next_match": ["Le modifiche valgono dalla prossima partita.", "Changes apply from the next match.", "Los cambios valen desde la próxima partida.", "Les changements valent dès la prochaine partie.", "Änderungen gelten ab der nächsten Partie."],
        "err_need_players_vergogna": ["Servono almeno 3 giocatori.", "You need at least 3 players.", "Hacen falta al menos 3 jugadores.", "Il faut au moins 3 joueurs.", "Es braucht mindestens 3 Spieler."],
        "err_judge_waits": ["Questo giro sei il giudice: aspetta le carte degli altri.", "You are the judge this round: wait for the others’ cards.", "En esta ronda eres el juez: espera las cartas de los demás.", "Ce tour-ci, tu es le juge : attends les cartes des autres.", "In dieser Runde bist du der Richter: Warte auf die Karten der anderen."],
        "err_already_played": ["Hai già giocato.", "You already played.", "Ya has jugado.", "Tu as déjà joué.", "Du hast schon gespielt."],
        "err_bad_cards": ["Scegli le carte dalla tua mano.", "Choose cards from your hand.", "Elige cartas de tu mano.", "Choisis des cartes de ta main.", "Wähle Karten aus deiner Hand."],
        "err_not_judge": ["Decide il giudice di questo giro.", "This round’s judge decides.", "Decide el juez de esta ronda.", "C’est le juge de ce tour qui décide.", "Das entscheidet der Richter dieser Runde."],
        "err_bad_target": ["Scelta non valida.", "Not a valid choice.", "Elección no válida.", "Choix non valable.", "Ungültige Wahl."],
        "err_no_questions": ["Le carte non sono disponibili.", "The cards are not available.", "Las cartas no están disponibles.", "Les cartes ne sont pas disponibles.", "Die Karten sind nicht verfügbar."],
        "intro_vg_1_t": ["La carta nera", "The black card", "La carta negra", "La carte noire", "Die schwarze Karte"],
        "intro_vg_1": ["A ogni giro esce una frase con uno o due buchi, oppure una domanda. Un giocatore, a turno, fa il giudice.", "Every round shows a sentence with one or two gaps, or a question. One player in turn is the judge.", "En cada ronda sale una frase con uno o dos huecos, o una pregunta. Un jugador, por turnos, es el juez.", "À chaque tour sort une phrase avec un ou deux trous, ou une question. Un joueur, à tour de rôle, est le juge.", "In jeder Runde kommt ein Satz mit ein oder zwei Lücken oder eine Frage. Reihum ist ein Spieler der Richter."],
        "intro_vg_2_t": ["Le carte bianche", "The white cards", "Las cartas blancas", "Les cartes blanches", "Die weißen Karten"],
        "intro_vg_2": ["Gli altri hanno sette carte bianche e giocano in segreto quella che riempie peggio il buco.", "The others hold seven white cards and secretly play the one that fills the gap in the worst way.", "Los demás tienen siete cartas blancas y juegan en secreto la que peor rellena el hueco.", "Les autres ont sept cartes blanches et jouent en secret celle qui remplit le trou de la pire façon.", "Die anderen haben sieben weiße Karten und spielen heimlich die, die die Lücke am schlimmsten füllt."],
        "intro_vg_3_t": ["Il giudice sceglie", "The judge chooses", "El juez elige", "Le juge choisit", "Der Richter wählt"],
        "intro_vg_3": ["Le risposte compaiono senza nomi. La preferita dal giudice vale un punto, e solo quel nome viene fuori.", "The answers appear without names. The judge’s favourite is worth a point, and only that name comes out.", "Las respuestas salen sin nombres. La favorita del juez vale un punto, y solo ese nombre se descubre.", "Les réponses apparaissent sans noms. La préférée du juge vaut un point, et seul ce nom est révélé.", "Die Antworten erscheinen ohne Namen. Der Favorit des Richters bringt einen Punkt, und nur dieser Name wird verraten."],
        "help_vg_basics_t": ["Lo scopo", "The aim", "El objetivo", "Le but", "Das Ziel"],
        "help_vg_basics": ["Far ridere il giudice. Chi arriva per primo ai punti scelti vince la partita.", "Make the judge laugh. The first one to reach the chosen points wins the match.", "Hacer reír al juez. Gana quien llega primero a los puntos elegidos.", "Faire rire le juge. Le premier à atteindre les points choisis gagne la partie.", "Bring den Richter zum Lachen. Wer zuerst die gewählten Punkte hat, gewinnt."],
        "help_vg_play_t": ["Giocare le carte", "Playing the cards", "Jugar las cartas", "Jouer les cartes", "Karten spielen"],
        "help_vg_play": ["Tocca una carta della tua mano: la vedi subito dentro la frase. Se i buchi sono due, l’ordine in cui le tocchi conta. Poi conferma: la mano torna a sette carte al giro dopo. Chi non gioca in tempo salta il giro.", "Tap a card in your hand: you see it in the sentence at once. With two gaps, the order you tap them in matters. Then confirm: your hand goes back to seven cards in the next round. Whoever does not play in time skips the round.", "Toca una carta de tu mano: la ves enseguida en la frase. Si hay dos huecos, cuenta el orden en que las tocas. Luego confirma: la mano vuelve a siete cartas en la ronda siguiente. Quien no juega a tiempo se salta la ronda.", "Touche une carte de ta main : tu la vois tout de suite dans la phrase. S’il y a deux trous, l’ordre compte. Puis confirme : ta main revient à sept cartes au tour suivant. Qui ne joue pas à temps saute le tour.", "Tippe auf eine Karte deiner Hand: Du siehst sie sofort im Satz. Bei zwei Lücken zählt die Reihenfolge. Dann bestätige: In der nächsten Runde hast du wieder sieben Karten. Wer nicht rechtzeitig spielt, setzt aus."],
        "help_vg_judge_t": ["Fare il giudice", "Being the judge", "Ser el juez", "Être le juge", "Richter sein"],
        "help_vg_judge": ["Il giudice cambia a ogni giro. Legge le risposte ad alta voce e sceglie la migliore entro un minuto: se non sceglie, nessuno prende il punto. Le risposte che perdono restano anonime. Dopo tre giri di fila senza punti la partita finisce.", "The judge changes every round. They read the answers aloud and choose the best one within a minute: with no choice, nobody scores. The losing answers stay anonymous. After three rounds in a row without a point the match ends.", "El juez cambia en cada ronda. Lee las respuestas en voz alta y elige la mejor en un minuto: si no elige, nadie puntúa. Las respuestas que pierden quedan anónimas. Tras tres rondas seguidas sin puntos la partida termina.", "Le juge change à chaque tour. Il lit les réponses à voix haute et choisit la meilleure en une minute : sans choix, personne ne marque. Les réponses perdantes restent anonymes. Après trois tours de suite sans point, la partie s’arrête.", "Der Richter wechselt jede Runde. Er liest die Antworten laut vor und wählt in einer Minute die beste: Ohne Wahl gibt es keinen Punkt. Die anderen Antworten bleiben anonym. Nach drei Runden ohne Punkt endet die Partie."],
        "help_vg_host_t": ["Chi ha creato la stanza", "Whoever made the room", "Quien creó la sala", "Qui a créé le salon", "Wer den Raum erstellt hat"],
        "help_vg_host": ["Può anche giocare. Fa partire la partita, può passare subito al giro dopo quando si vede chi ha vinto, escludere un giocatore e chiudere la partita.", "They can play too. They start the match, can go on to the next round as soon as the winner is shown, exclude a player and end the match.", "También puede jugar. Empieza la partida, puede pasar a la ronda siguiente en cuanto se ve quién gana, excluir a un jugador y cerrar la partida.", "Il peut jouer aussi. Il lance la partie, peut passer au tour suivant dès que le gagnant s’affiche, exclure un joueur et terminer la partie.", "Kann auch mitspielen. Startet die Partie, kann nach der Auflösung gleich weitergehen, Spieler ausschließen und die Partie beenden."],
        "help_vg_settings_t": ["Impostazioni", "Settings", "Ajustes", "Réglages", "Einstellungen"],
        "help_vg_settings": ["Punti per vincere: 3, 5, 7 o 10. Tempo per giocare: 45, 60 o 90 secondi. Attualità: aggiunge le carte sulle notizie degli ultimi mesi (politica, scandali, sport, meme). Spenta, restano solo le carte senza tempo.", "Points to win: 3, 5, 7 or 10. Time to play: 45, 60 or 90 seconds. News: adds the cards about the last months (politics, scandals, sport, memes). When it is off, only the timeless cards are left.", "Puntos para ganar: 3, 5, 7 o 10. Tiempo para jugar: 45, 60 o 90 segundos. Actualidad: añade las cartas sobre los últimos meses (política, escándalos, deporte, memes). Apagada, quedan solo las cartas de siempre.", "Points pour gagner : 3, 5, 7 ou 10. Temps pour jouer : 45, 60 ou 90 secondes. Actualité : ajoute les cartes sur les derniers mois (politique, scandales, sport, mèmes). Éteinte, il ne reste que les cartes intemporelles.", "Punkte zum Sieg: 3, 5, 7 oder 10. Zeit zum Spielen: 45, 60 oder 90 Sekunden. Aktuelles: fügt die Karten über die letzten Monate hinzu (Politik, Skandale, Sport, Memes). Ausgeschaltet bleiben nur die zeitlosen Karten."],
        "vg_players": ["Giocatori", "Players", "Jugadores", "Joueurs", "Spieler"],
        "vg_round_n": ["Giro {n}", "Round {n}", "Ronda {n}", "Tour {n}", "Runde {n}"],
        "vg_goal_n": ["Si vince a {n}", "First to {n}", "Se gana con {n}", "Victoire à {n}", "Sieg bei {n}"],
        "vg_judge": ["Giudice", "Judge", "Juez", "Juge", "Richter"],
        "vg_judge_is": ["Giudica {p}", "{p} is the judge", "Juzga {p}", "{p} est le juge", "{p} richtet"],
        "vg_played_mark": ["Ha giocato", "Has played", "Ha jugado", "A joué", "Hat gespielt"],
        "vg_gap": ["spazio vuoto", "blank", "hueco", "trou", "Lücke"],
        "vg_your_hand": ["La tua mano", "Your hand", "Tu mano", "Ta main", "Deine Hand"],
        "vg_hand_of": ["Le carte di {p}", "{p}’s cards", "Las cartas de {p}", "Les cartes de {p}", "Karten von {p}"],
        "vg_pick_one": ["Scegli una carta.", "Choose one card.", "Elige una carta.", "Choisis une carte.", "Wähle eine Karte."],
        "vg_pick_two": ["Scegli due carte, nell’ordine dei buchi.", "Choose two cards, in the order of the gaps.", "Elige dos cartas, en el orden de los huecos.", "Choisis deux cartes, dans l’ordre des trous.", "Wähle zwei Karten in der Reihenfolge der Lücken."],
        "vg_send": ["Gioca", "Play", "Jugar", "Jouer", "Ausspielen"],
        "vg_pass_to": ["Passa il telefono a", "Pass the phone to", "Pasa el móvil a", "Passe le téléphone à", "Gib das Handy an"],
        "vg_you_judge": ["Questo giro giudichi tu", "You are the judge this round", "En esta ronda juzgas tú", "Ce tour-ci, c’est toi le juge", "In dieser Runde richtest du"],
        "vg_wait_judge": ["Leggi la carta ad alta voce. Hanno giocato {n} su {m}.", "Read the card aloud. {n} of {m} have played.", "Lee la carta en voz alta. Han jugado {n} de {m}.", "Lis la carte à voix haute. {n} sur {m} ont joué.", "Lies die Karte laut vor. {n} von {m} haben gespielt."],
        "vg_wait_play": ["Carta giocata. Hanno giocato {n} su {m}.", "Card played. {n} of {m} have played.", "Carta jugada. Han jugado {n} de {m}.", "Carte jouée. {n} sur {m} ont joué.", "Karte gespielt. {n} von {m} haben gespielt."],
        "vg_gone": ["Hai lasciato la partita.", "You left the match.", "Has dejado la partida.", "Tu as quitté la partie.", "Du hast die Partie verlassen."],
        "vg_answers": ["Le risposte", "The answers", "Las respuestas", "Les réponses", "Die Antworten"],
        "vg_choose_hint": ["Leggile ad alta voce, poi tocca la migliore.", "Read them aloud, then tap the best one.", "Léelas en voz alta y toca la mejor.", "Lis-les à voix haute, puis touche la meilleure.", "Lies sie laut vor und tippe auf die beste."],
        "vg_choose": ["Questa vince", "This one wins", "Gana esta", "Celle-ci gagne", "Diese gewinnt"],
        "vg_judge_thinks": ["{p} sta scegliendo.", "{p} is choosing.", "{p} está eligiendo.", "{p} choisit.", "{p} wählt."],
        "vg_wins": ["Il punto va a {p}", "The point goes to {p}", "El punto es para {p}", "Le point va à {p}", "Der Punkt geht an {p}"],
        "vg_nobody": ["Nessun punto in questo giro.", "No point in this round.", "Ningún punto en esta ronda.", "Aucun point ce tour-ci.", "Kein Punkt in dieser Runde."],
        "vg_others": ["Le altre risposte", "The other answers", "Las otras respuestas", "Les autres réponses", "Die anderen Antworten"],
        "vg_next_in": ["Prossimo giro tra", "Next round in", "Siguiente ronda en", "Prochain tour dans", "Nächste Runde in"],
        "vg_results_in": ["Classifica tra", "Standings in", "Clasificación en", "Classement dans", "Rangliste in"],
        "vg_next": ["Avanti", "Next", "Siguiente", "Suivant", "Weiter"],
        "vg_see_results": ["Vedi la classifica", "See the standings", "Ver la clasificación", "Voir le classement", "Rangliste ansehen"],
        "vg_host_tools": ["Strumenti di chi ha creato la stanza", "Host tools", "Herramientas de quien creó la sala", "Outils de l’hôte", "Werkzeuge des Gastgebers"],
        "vg_exclude": ["Escludi {p}", "Exclude {p}", "Excluir a {p}", "Exclure {p}", "{p} ausschließen"],
        "vg_exclude_q": ["Escludere {p} dalla partita?", "Exclude {p} from the match?", "¿Excluir a {p} de la partida?", "Exclure {p} de la partie ?", "{p} aus der Partie ausschließen?"],
        "vg_end_q": ["Chiudere la partita adesso?", "End the match now?", "¿Cerrar la partida ahora?", "Terminer la partie maintenant ?", "Partie jetzt beenden?"],
        "vg_end": ["Chiudi la partita", "End the match", "Cerrar la partida", "Terminer la partie", "Partie beenden"],
        "vg_standings": ["Classifica", "Standings", "Clasificación", "Classement", "Rangliste"],
        "vg_pts_n": ["punti: {n}", "points: {n}", "puntos: {n}", "points : {n}", "Punkte: {n}"],
        "vg_reason_finished": ["Qualcuno ha perso ogni vergogna.", "Somebody has lost all shame.", "Alguien ha perdido toda la vergüenza.", "Quelqu’un a perdu toute honte.", "Jemand hat jede Scham verloren."],
        "vg_reason_host_ended": ["La partita è stata chiusa prima della fine.", "The match was ended early.", "La partida se cerró antes del final.", "La partie a été arrêtée avant la fin.", "Die Partie wurde vorzeitig beendet."],
        "vg_reason_too_few": ["Sono rimasti meno di 3 giocatori.", "Fewer than 3 players are left.", "Quedan menos de 3 jugadores.", "Il reste moins de 3 joueurs.", "Es sind weniger als 3 Spieler übrig."],
        "vg_reason_idle": ["Tre giri senza un punto: la partita si ferma qui.", "Three rounds without a point: the match stops here.", "Tres rondas sin puntos: la partida se detiene aquí.", "Trois tours sans point : la partie s’arrête ici.", "Drei Runden ohne Punkt: Hier endet die Partie."],
        "vg_set_goal": ["Punti per vincere", "Points to win", "Puntos para ganar", "Points pour gagner", "Punkte zum Sieg"],
        "vg_set_goal_d": ["Con 5 punti una partita in 5 dura circa un quarto d’ora.", "With 5 points a match of 5 players takes about a quarter of an hour.", "Con 5 puntos, una partida de 5 dura más o menos un cuarto de hora.", "À 5 points, une partie à 5 dure environ un quart d’heure.", "Mit 5 Punkten dauert eine Partie zu fünft etwa eine Viertelstunde."],
        "vg_set_time": ["Tempo per giocare", "Time to play", "Tiempo para jugar", "Temps pour jouer", "Zeit zum Spielen"],
        "vg_set_time_d": ["Secondi per scegliere la carta. Scaduto il tempo, chi non ha giocato salta il giro.", "Seconds to choose a card. When the time is up, whoever has not played skips the round.", "Segundos para elegir la carta. Cuando se acaba el tiempo, quien no ha jugado se salta la ronda.", "Secondes pour choisir la carte. Le temps écoulé, qui n’a pas joué saute le tour.", "Sekunden für die Kartenwahl. Wer bis dahin nicht gespielt hat, setzt aus."],
        "vg_seconds_n": ["{n} s", "{n} s", "{n} s", "{n} s", "{n} s"],
        "vg_set_news": ["Attualità", "News", "Actualidad", "Actualité", "Aktuelles"],
        "vg_set_news_d": ["Aggiunge le carte sulle notizie degli ultimi mesi: politica, scandali, sport e meme. È satira.", "Adds the cards about the last months: politics, scandals, sport and memes. It is satire.", "Añade las cartas sobre los últimos meses: política, escándalos, deporte y memes. Es sátira.", "Ajoute les cartes sur les derniers mois : politique, scandales, sport et mèmes. C’est de la satire.", "Fügt die Karten über die letzten Monate hinzu: Politik, Skandale, Sport und Memes. Es ist Satire."],
        "vg_ev_start": ["Carte distribuite", "Cards dealt", "Cartas repartidas", "Cartes distribuées", "Karten verteilt"],
        "vg_ev_win": ["{p} prende il punto", "{p} takes the point", "{p} se lleva el punto", "{p} prend le point", "{p} holt den Punkt"],
        "vg_ev_left": ["{p} se ne va", "{p} leaves", "{p} se va", "{p} s’en va", "{p} geht"],
        "vg_ev_excluded": ["{p} è fuori dalla partita", "{p} is out of the match", "{p} queda fuera de la partida", "{p} est hors de la partie", "{p} ist aus der Partie raus"],
    };
    ['it', 'en', 'es', 'fr', 'de'].forEach((l, i) => { for (const k of Object.keys(T)) S[l][k] = T[k][i]; });
})();
