# Il Dungeon del Server (roguelike)

Pagina `public/pages/dungeon.html`, interfaccia `public/js/dungeon.js`, regole in `public/js/rogue/` (senza DOM, testabili da Node).
Test: `tests/dungeon.test.js` e `tests/dungeon-touch.test.js`. Il gioco normale non usa la rete: tutto sta nel browser (localStorage: `vb_dg_run` partita, `vb_dg_meta` profilo, `vb_dg_opt` opzioni). Solo la Sfida del giorno parla con il server.

## Come è fatto
- `rng.js` numeri casuali con seme (tutta la partita è un oggetto JSON: stesso seme, stessa partita).
- `map.js` piani (stanze e corridoi, porte segrete), campo visivo, percorsi. Un piano dipende solo da (seme, piano).
- `mobs.js` settori e mostri (dati). `items.js` oggetti (dati). `classes.js` classi e abilità (dati). `meta.js` albero dei potenziamenti e medaglie (dati). `sprites.js` vecchi disegni 8x8 (restano come ripiego), `sprites-art*.js` disegni 16x16 (vedi sotto).
- `game.js` le regole: `newGame`, `act`, `save/load`, profilo (`recordRun`, `buyUpgrade`, `checkMedals`).
- `hazards.js` i pericoli del terreno (uno per settore). `sprites-tiles.js` l'aspetto dei piani (un set di tessere per settore) e i disegni dei pericoli. `recipes.js` le ricette del banco di lavoro e gli oggetti creati. `text-systems.js` le frasi di questi sistemi (si fonde dentro `MSG` di `text.js`).
- `text.js` tutte le frasi che non stanno nelle tabelle, in inglese e italiano (chiave -> `{en, it}`).
- Ogni file di dati ha in cima un commento che spiega come aggiungere un elemento.

## Comandi
Due modi, scelti dal Menu (`Comandi: Tocco / Croce direzionale`, salvato in `vb_dg_opt`, predefinito Tocco). La tastiera funziona sempre.
**Tocco (come Pixel Dungeon)**, sulla mappa:
- tocca una casella: ci cammini da solo (ti fermi se compare un nemico o succede qualcosa); un nemico: ci vai e attacchi (se è accanto, subito); un oggetto: ci vai e lo raccogli; le scale: ci vai e scendi; negozio, panchina, terminale: ci vai e lo usi.
- tocca te stesso: aspetti un turno (sulle scale: scendi). Doppio tocco (o tieni premuto) su di te: **Cerca**.
- tieni premuto (400 ms) su casella, mostro o oggetto: scheda con nome, descrizione, PS e danno dei mostri, senza agire; si chiude al tocco successivo.
- trascina: sposti la vista (si ricentra sull'eroe appena fai un turno); pizzica o usa + / − : tre livelli di zoom. Lo scorrimento NON muove più l'eroe.
- barra in basso: Aspetta, Cerca, Zaino e 4 slot rapidi. Tocca uno slot per usare (bere, leggere, mangiare, equipaggiare, chiavetta); per gli oggetti da lancio entra nella mira: il tocco successivo su una casella visibile (portata 6) lancia. Tieni premuto uno slot per scegliere cosa ci sta (si riempiono da soli con gli oggetti nuovi; "Vuoto" li lascia liberi). Tastiera: 1-4.
- Feedback: casella bersaglio evidenziata e puntini sul percorso, vibrazione breve (`navigator.vibrate`) quando colpisci o manchi. Con `prefers-reduced-motion` le camminate non hanno pause. La mappa ha `touch-action: none`, niente selezione né menu di pressione lunga.
**Croce direzionale**: frecce, Aspetta, Cerca e i tasti Zaino/Abilità/Esplora/Scale/Mangia/Bevi; i tocchi sulla mappa funzionano comunque.
**Tastiera**: frecce o WASD, spazio aspetta, C cerca, 1-4 slot, I zaino, E esplora, F abilità, > scale, B nascondi.
Il significato dei tocchi sta in `intentForTap(s, x, y, 'tap'|'double'|'long', aim)` e `slotIntent` in `game.js` (funzioni pure, testate in `tests/dungeon-touch.test.js`); `dungeon.js` si limita a eseguire l'intento.
Azioni nuove delle regole: `search` (raggio 3, certa a 1 casella, meno sicura più lontano; un turno) e `throw {i,x,y}` (oggetti di categoria `throw`: dardi, CD, taglierino; portata 6, colpisce il primo mostro sulla linea, il 60% si può recuperare).

## Movimento in 8 direzioni
Eroe e mostri si muovono e colpiscono anche in diagonale. Regola dell'angolo (`MAP.diagOk`): una diagonale è permessa solo se le due caselle ortogonali accanto sono libere (niente muro, niente mobili) e né la casella di partenza né quella d'arrivo è una porta (le porte si passano dritte). I mobili (negozio, panchina, terminale) si usano solo di lato. Tutti i percorsi (tocca per camminare, Esplora, inseguimento dei mostri) usano `flood`/`downhill` con 8 vicini e la stessa regola, e a parità scelgono il passo dritto. Il campo visivo non cambia. `G.touching(s, e)` dice se un mostro è colpibile. Croce direzionale 3x3 (centro = aspetta); tastiera: Y U V N (e Q) per le diagonali, tastierino numerico 1-9 (il B è il tasto "nascondi").

## Dormi
Azione `sleep` (pulsante Dormi, pressione lunga su Aspetta, tasto Z): un turno di sonno alla volta, la pagina li ripete finché `s.sleeping > 0` (ogni turno è salvato e un tocco interrompe). Si cura il doppio più in fretta, la fame va a ritmo normale, i mostri ti notano da 2 caselle più lontano. Rifiutato con un nemico in vista, con fame (< 150) o a vita piena. Si sveglia da solo per: mostro in vista ("X compare!"), ferita, fame, vita piena, 100 turni.

## Pericoli del terreno
Ogni settore ha il suo pericolo (`hazards.js`): Scantinato pozza velenosa, Aula Server ghiaccio (scivoli di una casella), Cablaggi cavo scoperto (scossa), Rete flusso di pacchetti (ti spinge; controcorrente no), Archivio scaffale che crolla (una volta), Cloud nebbia (nasconde mostri e oggetti finché non sei accanto), Firewall fiamme (danno e bruciatura), Kernel lag (perdi il turno), Mainframe calore (perdi fame e ricarica dell'abilità), Root un misto. Sono a chiazze di 2-4 caselle, 1-4 chiazze per piano (di più andando avanti nel settore), dal seme (`placeHazards` in `game.js`, stesso seme = stessi pericoli), mai sull'inizio, sulle scale o su oggetti/mostri/trappole, e **mai tagliano il piano**: ogni casella raggiungibile senza pericoli lo resta (controllato casella per casella e dai test su 300 semi per settore). Si vedono sempre, la scheda (pressione lunga) li spiega, il cammino automatico li aggira (`knownPass`; solo se non c'è altra via ci passa) e Esplora non li usa mai come meta. Il danno cresce poco: +1 ogni 8 piani e +1 per livello di accesso (`damageRange`).
- **Aggiungere un pericolo**: un oggetto in `LIST` di `hazards.js` (id, sector, kind, name, info, col, shape, dmg/turns/food), il disegno in `SPR` di `sprites-tiles.js`; i testi dei messaggi `haz_<kind>` in `text-systems.js`. Un tipo nuovo: una funzione in `HAZARD_FX` di `game.js` (riceve stato, casella, definizione, passo).
- **Aspetto di un settore**: la sua voce in `SETS` di `sprites-tiles.js` (due pavimenti e un muro 8x8, due colori d'accento).

## Banco di lavoro (crafting)
Alla panchina della Sala Server: "Banco di lavoro", si scelgono 2 o 3 oggetti dallo zaino (una pila conta un'unità per tocco) e si preme Unisci. Se corrispondono a una ricetta (in qualsiasi ordine) vengono consumati e arriva il risultato; altrimenti non succede nulla e non si perde niente. Non costa turni. Le ricette scoperte stanno nel ricettario (sul banco) e si conservano tra le partite (`meta.recipes`); l'oggetto Ricettario (`c_ricettario`, raro dal piano 2) le rivela tutte.
- **Aggiungere una ricetta**: un oggetto in `RECIPES` di `recipes.js`: `id`, `name {en,it}`, `in` (2 o 3 id oggetto o `'cat:usb'`), `out` (`{ give: [id o {k, n}] }` oppure `{ fn: 'nome' }` con la funzione in `CRAFT_FX` di `game.js`). Gli ingressi non devono ripetersi tra ricette (i test lo controllano) e gli oggetti nuovi vanno in `ITEMS` dello stesso file (`from: 99` = solo creabili).

## Élite (mini-boss) e comportamenti nuovi
Un mostro di `mobs.js` con `elite: true` (3° piano del settore in cui iniziano i suoi `floors`) o `elite: <numero piano>` compare una volta per piano, addormentato in una stanza tutta sua (`MAP.generate(seed, depth, { elite: true })` segna `room.elite`; il resto del piano non cambia), con corona e cornice oro; alla morte lascia sempre un oggetto (`drop: 'id'` nel mostro, altrimenti uno buono a caso) e dà il messaggio di vittoria. Le élite non escono come mostri normali.
Un flag nuovo su un mostro diventa comportamento con una funzione in `G.MOB_HOOKS.turn|hit|death` sotto il nome del flag (vedi il commento in `game.js`): nessun'altra modifica al motore.

## Lingue (EN predefinita, IT)
Le regole (`game.js`) non scrivono mai frasi: `log(s, 'chiave', {parametri}, colore)` salva un messaggio `{m:{k,p}}` e la pagina lo traduce con `G.text(msg, lang)` / `G.logText(voce, lang)`. Nei parametri gli id (mob, item, skill, cls, active, trap, sector, intro, verb, desc) diventano nomi nella lingua scelta. Così una partita salvata si legge in entrambe le lingue e il cambio lingua (EN | IT nel Menu, evento `vb-lang`) funziona a partita in corso. Le partite salvate prima con testo semplice (`{t:'…'}`) si mostrano com'erano.
- Testi delle tabelle (mostri, oggetti, classi, abilità, settori, trappole, medaglie, potenziamenti): oggetti `{ en: '…', it: '…' }` dentro la voce stessa. Entrambe obbligatorie.
- Altre frasi: chiave in `MSG` di `text.js` con `{en, it}`; stessi segnaposto `{x}` nelle due lingue.
- Test: `tests/dungeon-i18n.test.js` (due lingue presenti, segnaposto uguali, nessun italiano nell'inglese e viceversa, chiavi usate esistenti, vecchi salvataggi).

## Come disegnare uno sprite
Motore: `public/js/rogue/sprites-art.js` (`Rogue.art`). I disegni stanno in `sprites-art-heroes.js` (8 eroi + base), `sprites-art-mobs.js` (archetipi e singoli mostri), `sprites-art-bosses.js` (10 boss), `sprites-art-items.js` (oggetti, arredi, effetti `fx:*`). Ogni file chiama `A.add({ chiave: { r: [16 righe] } })`.
- **Formato**: 16 stringhe da 16 caratteri. `.` vuoto. Ogni carattere e' un RUOLO di colore, ricavato dal colore `col` del mostro/oggetto (stesso disegno, tanti colori): `o` contorno scuro, `s` ombra, `b` base (il colore stesso), `l` luce, `a` accento (caldo se il colore e' freddo e viceversa), `e` pupilla, `w` bianco. Colori fissi comuni: `n`/`N` pelle, `h`/`H` capelli, `k` metallo scuro, `g`/`G` grigi, `y` oro, `r` rosso, `t` legno, `p` carta, `c` vetro. Un disegno puo' ridefinire un carattere con `p: { x: 'ruolo' | '#rrggbb' }`.
- **Tre toni piu' contorno**: contorno, ombra, base, luce. Regola: contorno sempre intorno alla sagoma, luce in alto a sinistra, ombra in basso a destra, occhi con `w`+`e` (pupille verso il centro = cattivo). Il piano deve restare leggibile a 24 px su pavimento scuro: sagoma prima, dettagli poi.
- **Simmetria**: `A.mirror([8 colonne sinistre x 16 righe], [[riga, colonna, 'testo'], ...])` specchia, poi scrive le parti asimmetriche (usato per boss e oggetti). Per gli eroi `hero(patches)` parte dal corpo comune e cambia solo le righe che servono.
- **Animazione**: `A.add(defs, { anim: true })` (eroi, mostri, boss). Il fotogramma 1 abbassa di 1 px le prime `bob` righe (predefinito 10; per i volanti `bob: 13/14` = tutto il corpo); `f2: [[riga, col, 'c'], ...]` ritocca pixel solo nel fotogramma 1 (occhi, bocca). `A.sprite(nome, col, frame)`; senza `frame` segue l'orologio a 2 fps e sotto `prefers-reduced-motion` resta fermo. Una piccola canvas per (nome, colore, fotogramma), cache limitata a 500 (poi si svuota).
- **Chiavi e ripiego**: `A.chain(voce, 'm'|'i'|'h')` costruisce `sprite > m:<id> > archetype > shape > m:generic` (per gli oggetti `i:<id>` e `i:generic`, per gli eroi `hero:<classe>` e `hero`). Si disegna il primo nome che esiste; i vecchi 8x8 di `sprites.js` contano come esistenti (raddoppiati); chiave sconosciuta = punto interrogativo rosso `fx:unknown`. Nelle voci dei dati si puo' scrivere `sprite: 'chiave'` e `archetype: 'bug'` oltre a `shape`.
- **Aggiungere un mostro**: (1) se somiglia a un archetipo (`bug worm bat blob human ghost eye spider swarm robot hood chest daemon printer script crown`) basta `shape`/`archetype` + `col`: nessun disegno nuovo. (2) per un disegno proprio aggiungi `'m:<id>': { r: [...] }` in `sprites-art-mobs.js` (boss: `-bosses.js`). Oggetto: `'i:<id>'` in `-items.js` (`alias` li riusa). Eroe: `'hero:<id classe>'`.
- **Controllo**: apri `tools/sprite-sheet.html` direttamente dal disco (nessun server): ogni sprite a 64 px (due fotogrammi) e a 16/24/36 px, cornice arancione = disegnato da un ripiego, elenco "Fallbacks" in fondo. `?only=heroes|mobs|items|keys|strip`, `?f=testo` filtra, `?floor=%23rrggbb` cambia lo sfondo. Test: `tests/sprites.test.js` (16x16, caratteri definiti, ogni chiave dei dati si risolve, due fotogrammi, cache limitata).
- **Disegni dipinti (`A.pic`)**: i file `sprites-art-items2..5.js` non scrivono le 16 righe a mano: `A.pic((p) => p.rect(x,y,w,h,'B').line(...)..., gruppi)` disegna sagoma e dettagli e il motore aggiunge da solo il contorno (`o` attorno a ogni pixel pieno) e i tre toni. Matita: `px rect er disc line(x0,y0,x1,y1,c,largo) st(x,y,righe)` (stampo: `.` salta, `_` cancella). Le lettere MAIUSCOLE sono gruppi ombreggiati: `B` = il colore dell'oggetto, `G` grigio, `T` legno, `Y` oro, `R` rosso, `W` bianco, `K` metallo scuro, `C` vetro, `P` carta, piu' quelli passati come secondo argomento (`{ U: '#3a6ac0' }`); le minuscole sono i ruoli di sempre (letterali). Il risultato e' sempre un normale `{ r, p }` di 16 righe x 16 caratteri.
- **Dove sono i disegni nuovi**: `sprites-art-mobs2.js` (39 mostri `monster_<id>`: 25 normali, 10 mini-boss "elite" a tutta casella con un dettaglio dorato, 2 boss alternativi), `-items2` (armi e da lancio), `-items3` (protezioni e cibo), `-items4` (lattine e script), `-items5` (chiavette e plugin); chiave = il `sprite` dei dati (`item_<id>`, `monster_<id>`). Lattine, script, chiavette e plugin non identificati mostrano ancora SOLO l'icona della categoria (regola di `itemLook`): il disegno proprio compare dopo l'uso, nel colore dell'aspetto della partita (le lattine/chiavette/plugin usano `B` per il corpo, gli script sono sempre carta chiara e si distinguono per forma e simbolo). Nessun oggetto o mostro con chiave `sprite` usa piu' il ripiego (lo controlla `tests/sprites.test.js`).
- Se cambi un file `sprites-art*.js` alza il suo `?v=` in `dungeon.html`. `tools/sprite-sheet.html?new=1` mostra solo le voci con chiave `sprite`; `?f=a,b` accetta piu' filtri.

## Aggiungere contenuti
- Mostro: una riga `mk(settore, { id, name, shape, col, info, …comportamenti })` in `mobs.js` (numeri calcolati dal settore; `hpx`, `atkx`, `xpx` per ritoccarli).
- Oggetto: un oggetto in `items.js`; se usa un effetto nuovo, aggiungi la funzione in `EFFECTS` di `game.js`.
- Disegno: sedici righe da sedici caratteri in `sprites-art-*.js` (vedi "Come disegnare uno sprite").
- Settore: un oggetto in `SECTORS` (ogni settore dura 5 piani, il boss è all'ultimo), poi mostri e boss con `mk`.
- Classe, abilità, potenziamento, medaglia: un oggetto nella tabella giusta.

## Com'è fatta una partita
10 settori da 5 piani (50 piani), un boss ogni 5 piani (le scale restano bloccate). Dopo ogni boss c'è la Sala Server: negozio, panchina (riposo e riciclo) e scale per il settore dopo. Si salva dopo ogni turno e si riprende esattamente da lì.
Fuori dalla partita: Archivio (albero dei potenziamenti comprati con i crediti, medaglie, bestiario, storia), livelli di accesso (si sblocca il successivo vincendo; mostri +30% vita e più forti), sfida del giorno (vedi sotto).

## Contenuti (numeri)
91 tipi di nemico normali (9-10 per settore, comportamenti diversi nello stesso settore: lo controlla `tests/dungeon-content.test.js`), 12 boss (uno per settore; i settori 5 e 10 ne hanno due), 10 mini-boss (uno per settore, al piano 3 del settore), 238 oggetti (59 armi di cui 22 uniche, 33 protezioni, 12 da lancio, 16 cibi, 27 lattine, 32 script, 22 chiavette, 37 plugin), 8 classi con 4 abilità proprie ciascuna (+ le comuni).
- Mini-boss: `mini(settore, {...})` in `mobs.js` (`mini: piano`, `floors: [0, 0]` li tiene fuori dal sorteggio normale, `drop` = oggetto che lasciano sempre, `info` = la frase mostrata all'arrivo). Gli oggetti dei mini-boss hanno `from: 99`: non si trovano per terra.
- Oggetti: aiutanti `W` (arma), `A` (protezione), `T` (lancio), `F` (cibo), `I` (resto) in `items.js`; `from`/`to` sono piani (il settore n inizia al piano 5n-4). Il prezzo di armi e protezioni segue i numeri.
- Immagini: ogni voce nuova ha `sprite` (chiave descrittiva, `monster_<id>` o `item_<id>`) e `shape` (archetipo già esistente in `sprites.js`, usato finché l'immagine non c'è). Il commento `// art:` accanto a ogni mostro nuovo dice cosa disegnare.
- Cosa NON c'è perché il motore non lo sa fare: armi con portata o furto di vita, oggetti maledetti/benedetti, chiavi, set di armature con bonus, effetti nuovi. Le armi uniche variano solo danno, mira, critici e danno ai non-morti.
- Ganci del motore (già in `game.js`): `to` nelle tabelle di bottino (gli oggetti bassi spariscono nei settori alti, in `makeItem`), mini-boss come élite (`mini: piano` o `elite` in `mobs.js`, letti da `eliteOf`/`eliteDepth`, con il messaggio `mini_here` di `text.js`), `drop` alla morte (l'élite lascia sempre il suo oggetto) e due boss sullo stesso piano scelti dal seme (`bossOf(depth, seed)`).

## Bilanciamento
Il bot (`public/js/rogue/bot.js`, modulo che funziona in Node e nel browser: `Rogue.bot.decide(s, memo)` guarda lo stato e restituisce UNA azione per `Rogue.game.act`, `null` a partita finita; `memo` e' un oggetto JSON che il chiamante conserva, `memo.style` = `'normal'` o `'careful'`; ~1 ms a decisione, senza casualita': stesso stato e stesso memo = stessa azione) gioca partite con seme. Le sue regole sono spiegate in italiano e inglese in cima a `bot.js`: ordine fisso, fa la PRIMA cosa che vale (abilita', negozio/panca; emergenza: cura sotto il 35%; combattimento: abilita' di classe per tipo, oggetti sui nemici duri, colpisce il piu' debole, aspetta che il nemico arrivi; calma: equipaggia il meglio, mangia, prova pozioni ignote da ferito, dorme per curarsi sotto la soglia; luoghi: panca, negozi, terminale; pugnala i dormienti, esplora, scende).
- `normal` (predefinito) = giocatore competente: riposa sotto il 50% di vita (75% prima di un boss), usa oggetti solo se sta male, combatte dove sta. `careful` = giocatore esperto: riposa sotto il 70% (97% prima di un boss), combatte nei corridoi, usa oggetti su ogni nemico duro, scappa per le scale sotto il 35%. Nessuno dei due ha potenziamenti dell'Archivio.
- `tools/rogue-bot.js` e' solo il giro `decide()` + `act()` per Node (`play(seed, classe, {maxTurns, style})`, `ending(s)`).
- **Misurare**: `node tools/rogue-balance.js [partite per classe=100] [turni max=40000] [classe,classe] [--jobs=N] [--seed=N]`. Usa N processi (predefinito CPU-1), stampa per classe: piano medio e mediano, % vittorie, turni medi, morti per causa (mostro / pericolo / fame) e per settore; sotto: quota di morti per settore, morti per piano, killer piu' frequenti, scarto di ogni classe dalla mediana. `ROGUE_STYLE=careful` misura il bot esperto; `ROGUE_JSON=file` salva i record; `ROGUE_PARTIAL=file` rende la misura riprendibile (ogni partita finita viene aggiunta al file, una nuova esecuzione salta quelle gia' fatte: cancella il file se cambiano dati o bot); `ROGUE_DIR=cartella/rogue` misura un'altra copia delle regole (confronto prima/dopo). Tempi: ~0,8 s a partita su un PC libero, 384 partite in ~5 minuti con 4 processi.
- **Test**: `tests/dungeon-balance.test.js` fa 24 partite (3 per classe, seme fisso) e controlla: nessun blocco, piano medio tra 8 e 40, nessuna classe sotto il 60% della mediana, pochi morti nei settori 1-2 e di fame; piu' una prova che `bot.js` si carica in una sandbox `vm` senza globali di Node e gioca con un memo che passa da JSON.
- **Cosa decide i numeri** (solo dati): `mobs.js` `mk()` (vita `5+0.9*d^1.3`, colpi `[1+d/3.6, 3+d/2]` con d = 5*settore-2; mostri veloci x0.5 e che si dividono x0.8 nei colpi; tabella `SHAPE` per settore che moltiplica vita e colpi; `SUMMON_SLOW` allunga gli intervalli di evocazione; XP `2+3*sqrt(d)`), `meta.js` `xpNeed` (curva dell'esperienza `10*L + L^2`, l'unico gancio nel motore: `game.js` la legge da li'), `classes.js` (vita, vita per livello, bonus, abilita'), `hazards.js` (invariato), prezzi in `items.js` (invariati).

### Prima / dopo (bot `normal`, 48 partite per classe, 384 in tutto, stessi semi)
Prima = dati di `main` prima di questo lavoro, dopo = dati di questo ramo.

| classe | piano medio prima | vittorie prima | piano medio dopo | vittorie dopo |
|---|---|---|---|---|
| studente | 45.4 | 65% | 33.5 | 10% |
| hacker | 49.6 | 92% | 33.7 | 25% |
| prof | 47.9 | 92% | 34.1 | 2% |
| tecnico | 48.9 | 94% | 31.5 | 2% |
| bidello | 50.0 | 98% | 39.5 | 17% |
| sistemista | 47.6 | 79% | 30.0 | 0% |
| designer | 49.7 | 98% | 36.5 | 21% |
| segreteria | 42.9 | 63% | 32.2 | 2% |
| **tutte** | **47.7** | **85%** | **33.9** | **10%** |

Morti per settore (1..10), tutte le classi: prima `3 2 0 2 6 0 4 11 1 16` (solo 45 morti su 384: il resto vince o e' ancora vivo al limite di turni); dopo `1 0 1 49 79 24 57 80 24 31` (345 morti). Quota massima di un settore dopo: 23% (settori 5 e 8). Morti nei settori 1-2: 1.3% prima, 0.3% dopo. Fame: 0.8% prima, 0.5% dopo. Scarto delle classi dalla mediana: da -11%/+3% a -11%/+18% (bidello il piu' forte, sistemista il piu' debole).
Bot `careful` (32 partite per classe, dati dopo): piano medio 38.0, vittorie 14% (da 6% a 22% per classe), quota massima di un settore 31% (settore 8), fame 1.6%.
Prima i dati erano troppo facili per un giocatore che si cura dormendo (dormire e' gratis e la panca cura del tutto): l'85% di vittorie del bot competente e il livello 60+ al piano 48 mostravano che l'eroe cresceva molto piu' dei mostri.

### Cosa e' cambiato (in ordine)
1. XP: mostri `2+3*sqrt(d)` invece di `2+0.8*d`, curva `10L+L^2` invece di `10L` (livello finale ~30 invece di ~65).
2. Mostri: colpi `[1+d/3.6, 3+d/2]` (prima `[1+d/6, 3+d/3.2]`), vita con esponente 1.3, i veloci e quelli che si dividono colpiscono meno (contano doppio), evocazioni x1.25 piu' lente, `SHAPE` per smussare i gradini fra settori; boss7 e mini7 ammorbiditi, boss7 evoca ogni 8.
3. Classi: prof vita per livello 5 e atk +2; tecnico vita 38 e 4 per livello; bidello 5 per livello; sistemista vita 38, 5 per livello, kill -9 ricarica 50 e potenza 16; designer schivata 2; segreteria vita 36, 6 per livello, atk +1 e def +1.

### Limiti (cosa un bot non mostra)
- Una persona gioca meglio (fugge, usa le porte, sceglie le abilita' con un piano, gestisce gli oggetti ignoti): i numeri qui sono per un giocatore competente, uno forte vincera' di piu'. I potenziamenti dell'Archivio (comprati con i crediti tra una partita e l'altra) non sono nelle misure: aiutano i giocatori veri.
- Muri di boss: i piani 20, 25, 35, 40, 45, 50 raccolgono ognuno il 6-11% delle partite (accettabile per un boss), il piano 20 (Gateway + DDoS che si dividono) e il piu' duro per il bot.
- Il bot non soffre la noia: una partita vera dura 4-6 ore di tempo reale, il bot ~8000 turni.
- Il bot non usa mai le ricette del banco di lavoro ne' i mini-boss con astuzia; i pericoli del terreno li evita solo quando il percorso lo permette.

## Guarda il bot giocare
Nella schermata del titolo, accanto a "Sfida del giorno" e "Archivio", il bottone **Guarda il bot giocare** apre un foglio: classe (tutte e 8, anche quelle bloccate), seme (casuale; si può scrivere, fino a 8 cifre esadecimali come nel riepilogo, oppure premere "Seme di oggi"), stile (normale / prudente = `memo.style`) e "Inizia a guardare".
- **Come funziona.** `js/rogue/watch.js` (UMD, senza DOM) tiene uno stato di gioco SEPARATO e chiama `Rogue.bot.decide` + `Rogue.game.act`; `dungeon.js` lo chiama da `requestAnimationFrame` (`tick`). Velocita': 1x (600 ms per azione), 2x, 5x, 20x e "max" (tante azioni per frame, ma al massimo ~12 ms, poi cede il controllo al browser). Pausa/Avvia, Passo (una sola azione), Stop (torna al titolo). Non c'e' "prendi il controllo". La mappa segue il bot; gli zoom funzionano; tenendo premuto su una casella o un mostro compare la scheda info, senza agire.
- **Non tocca MAI il profilo vero.** Lo stato nasce da un profilo usa-e-getta (tutto sbloccato, niente potenziamenti), non si chiama `recordRun`, non si scrive `vb_dg_meta`/`vb_dg_run`/`vb_dg_opt` (nemmeno le scorciatoie rapide), niente crediti, medaglie, archivio, bestiario, statistiche. Il salvataggio e' una chiave a parte, `vb_rogue_watch` (stato + memo, ogni ~25 azioni e quando la scheda si nasconde o si chiude). Dopo un ricaricamento la partita del bot torna da sola (in pausa); dal titolo, dopo Stop, compare "Riprendi la partita del bot" con il bottone per scartarla.
- **Perche'?** Il bottone "Perche'?" apre il pannello "Cosa sta pensando?": le ultime decisioni, la piu' recente in alto, con il turno, il tipo di azione tra parentesi quadre (`move`, `use`, `sleep`...) e una frase nella lingua corrente. Le frasi vengono da `memo.why = { key, params }` che `bot.js` scrive a ogni decisione (solo scrive, non lo legge mai: le decisioni non cambiano; un test confronta l'hash delle prime 300 azioni del seme 7 con quello registrato PRIMA della modifica). Le chiavi `bot_*` sono in `js/rogue/text-bot.js` (EN e IT); `explain(why, lang, names)` sceglie la variante (`bot_flee_stairs`, `bot_wait_enemy`...) e mette i nomi. Per aggiungere un motivo: impostare `memo.why` in `bot.js` e il testo nei due codici lingua (il test controlla che ogni chiave usata esista). Non esiste un motivo "evita il pericolo": l'evitamento dei pericoli sta dentro `G.travelNext`, non e' una decisione del bot.
- **Fine.** Morte o vittoria mostrano il riepilogo normale ("Il bot e' morto al piano N" / "Il bot ha vinto!", causa e seme) con "Guarda di nuovo (stesso seme)", "Nuovo seme", "Torna al menu".
- **Robustezza.** Dopo ~200 stati uguali di fila (posizione, vita, borsa... senza contare turni e fame) la partita si ferma con un messaggio; tetto di 60000 azioni; pausa automatica quando la scheda e' nascosta; nessun ciclo occupato; con `prefers-reduced-motion` niente scossa; il suono resta spento.

## Sfida del giorno, replay e musica
Test: `tests/dungeon-sfida.test.js`.
- **Il giorno.** Fuso Europe/Rome. Il seme lo estrae il server (`random_int`) alla prima partita della giornata e lo dà solo a chi comincia (`POST start`): prima nessuno lo conosce. Il personaggio viene dal seme e il profilo è vuoto (`start()` in `replay.js`): i potenziamenti dell'Archivio non contano. Il primo tentativo di ogni account è quello della classifica, gli altri sono allenamento. Finché quel tentativo è aperto (`playing`) il server non dà il seme a un altro dispositivo; chi ha perso la partita salvata lo chiude con `POST giveup` (stato `left`, fuori dalla classifica). Una partita iniziata prima di mezzanotte si può mandare fino alla sera dopo.
- **Senza account o senza rete** (anche nell'app): la partita di allenamento di prima, con il seme preso dalla data e il proprio profilo.
- **Le mosse.** `js/rogue/replay.js`: una partita è `{ seme, mosse, abbandono }`, le mosse sono una stringa (un carattere per passo). `dungeon.js` scrive ogni azione in `s.rec.moves` prima di `G.act`, dentro la partita salvata. **Ogni azione del giocatore deve passare da `act()` di `dungeon.js`**, altrimenti il replay diverge.
- **Il controllo.** `api/dungeon_lib.php` avvia `lib/dungeon-verify.js` con Node (`timeout` 20 s, 128 MB, uno alla volta con `data/dungeon.lock`, mosse passate su stdin), rigioca la partita e confronta il risultato dichiarato. Stati: `playing`, `pending` (da verificare, non in classifica), `ok`, `bad`, `old`, `left` (rinuncia). Se Node manca o non parte, la partita resta `pending` e la riprova la prima visita alla classifica dopo un minuto.
- **`RULES` in `replay.js`** è la versione delle regole, salvata con ogni partita. Se un cambio a regole, dati o mappe fa finire diversamente le stesse mosse, alzala di uno: le partite vecchie restano in classifica ma non si possono più rivedere. Il test con l'impronta dei file lo ricorda.
- **Il motore deve restare deterministico:** niente `Math.random`, `Date`, funzioni matematiche approssimate (l'unico `Math.pow` è arrotondato, e il test prova che non dipende dalle ultime cifre).
- **Replay.** Usa lo schermo del bot (`watch.js` con `{ state }`): velocità, pausa, passo. Quelli degli altri si aprono solo dopo il proprio tentativo (lo decide il server).
- **Limiti.** Il controllo prova che le mosse danno quel risultato, non chi le ha pensate: chi modifica la pagina può farsi aiutare da un programma o provare più volte prima di mandare.
- **Musica.** `js/rogue/music.js`, WebAudio, nessun file: accordi lenti e campanelle con eco, un basso solo con nemici svegli. Ogni settore ha tonalità, modo e accordi suoi (`SECTORS`). Spenta finché non la si accende dal Menu, con il volume; tace nel titolo, sotto gli appunti finti e a pagina nascosta.

## Stato e idee future
Fatto: motore, 10 settori con 74 tipi di nemico e 10 boss, 54 oggetti, 8 classi, hub, negozi, potenziamenti, 33 medaglie, bestiario, accesso, sfida del giorno.
Da fare: 80+ nemici e 200+ oggetti, 12 boss e le élite vere (il motore c'è, mancano le definizioni), altri disegni per i mostri, bilanciamento con partite vere.

Fatto: motore, 10 settori con 91 tipi di nemico, 12 boss e 10 mini-boss, 238 oggetti, 8 classi con abilità proprie, hub, negozi, potenziamenti, 33 medaglie, bestiario, accesso, sfida del giorno.
Da fare: ganci del motore per mini-boss e `to` (vedi sopra), crafting vero (ora c'è il riciclo), pericoli di terreno per settore (acqua, lava, buio), bilanciamento con partite vere.
