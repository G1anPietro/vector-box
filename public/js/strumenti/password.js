// js/strumenti/password.js — password generator (characters, passphrase, PIN) and a local strength checker. Pure logic in `api`; nothing leaves the browser; crypto.getRandomValues with rejection sampling.
(function () {
    'use strict';
    const WORDS_EN = `
able acid acorn actor adapt admit adult agent agree ahead alarm album alert alien alley alloy alone alpha amber
ample angel anger angle ankle apple apron arena argue armor array arrow aside asset atlas attic audio avoid
awake award aware bacon badge bagel baker balance bamboo banana banjo barn basil basket batch beach beacon
beard beast beaver bench berry bike bison blade blank blast blaze blend bless blink bloom blue board boat bonus
boost boots border bottle bounce bowl brain brake brand brave bread breeze brick bride bridge brief bright
broad bronze brook broom brush bubble bucket buddy buffalo build bundle burger butter button cabin cable cactus
cake camel camera camp canal candle candy canoe canvas canyon carbon cargo carpet carrot carry castle casual
catch cattle cedar celery cellar cement chair chalk champ chaos charm chart chase cheese cherry chess chief
child chill chip choir chunk cider cinema circle circus citrus civil claim clap clay clean clear clerk click
cliff climb clock cloud clover clown club coach coast cobra cocoa coconut coffee coin comet comic copper coral
cotton couch cough count cover coyote crab craft crane crash crater crayon cream creek crew cricket crisp crowd
crown crumb crystal cube cubic cup curve cycle daisy dance dandy dawn deal debate decay decor deer delta denim
depth desert desk detail diary diesel dinner diner disco dish ditch diver dizzy doctor dodge dolphin domain
donkey donor door dozen draft dragon drain drama dream dress drift drill drink drive drone drum dryer duck dune
dusk dust eagle early earth easel east echo edge elbow elder elect elf elite ember emerald empire empty enjoy
enter entry envoy epic equal equip error essay ethic event exact exam exit extra fabric face fair fairy faith
falcon fame fancy farm fast fate fault feast feather fence fern ferry fever fiber field fiery fight film final
finch finger first fish fixed flag flame flash flask fleet flint float flock flood floor flour flow flower
fluid flute foam focus fog foil folk food forest forge fork fort forum fossil fox frame fresh friend frog frost
fruit fudge fuel funny fuzzy gadget galaxy gale game garage garden garlic gas gate gear gecko gem genie gentle
ghost giant gift ginger giraffe glacier glad glass glide globe gloom glory glove glow glue goal goat gold golf
good goose gorilla grace grade grain grand grape graph grass gravel gravy great green grid grill grin group
grove grow guard guest guide guitar gum habit hair half hall hammer hamster hand happy harbor hard harp harvest
hat hawk hazel heart heavy hedge helium helmet herb hero hickory hill hint hippo hobby hockey holly home honey
hood hope horizon horn horse hotel hound house hover human humble humor hunt hurry husky hut ice icon idea
igloo image inch index indigo ink inner input iron island ivory ivy jacket jade jaguar jam jar jazz jelly
jersey jet jewel jigsaw join joke jolly journey joy judge juice jump jungle junior juniper kale kangaroo kayak
keen kettle key kick kind king kiosk kitchen kite kitten kiwi knee knife knit knob knock knot koala label lace
ladder lake lamb lamp land lane lantern laptop laser latch laugh launch lava lawn layer leaf learn lease
leather lemon lens leopard lesson letter level lever lily limb lime linen link lion liquid list little lively
lizard llama loaf lobby lobster local lock lodge logic lollipop lone long loop lotus loud lounge love lucky
lumber lunar lunch lush lynx magic magnet maple marble march marsh mask match meadow medal melon memo mercy
merit mesh metal meteor method middle mild mile milk mill mind mineral mint mirror mist mitten mixer model
modern moist moment money monkey month moon moose morning moss motor mount mouse movie muffin mug mule mural
muscle museum music mustard myth nacho nail name napkin narrow nation native navy neat neon nest net never news
night noble noise noodle north nose note novel nugget number nurse nut oak oasis ocean olive omega onion opal
open opera orange orbit orchid order organ otter ounce outer oval oven owl oxygen oyster pace paddle page paint
pair palace palm panda panel panther paper parade parrot party pasta patch path pause peace peach peacock
peanut pearl pebble pecan pedal pencil penguin pepper perch petal piano pickle picnic piece pigeon pilot pine
pink pioneer pipe pistol pitch pixel pizza planet plank plant plaster plate play plaza plow plum plush pocket
poem poet point polar pole polka pond pony pool poppy porch port potato pouch powder power prairie prank prawn
press pretty pride prince print prism prize proof proud puddle puffin pulse pump pumpkin punch puppy purple
puzzle pyramid quail quake quartz queen quest quick quiet quilt quiz rabbit raccoon race racket radar radio
raft rail rain rally ranch range rapid raven razor reach ready realm recipe reef relay remote render reply
rescue rest rhino rhythm ribbon rice ridge rifle right ring ripple river road roast robin robot rocket rodeo
roof rookie room root rope rose round route royal rubber ruby rug rule rumble runway rural rust saddle safari
saffron sage sail salad salmon salt sample sand sandal sapphire satin sauce savvy scale scarf scene scenic
school scone scoop scout screen script sea season seat secret seed senior shade shadow shallow shape shark
sharp shed sheep shelf shell shield shift shine ship shirt shoe shore short shovel shrimp shy siren skate
sketch ski skill skirt sky slate sled sleep slice slide slim slope small smart smile smoke snack snail snake
sneak snow soap sock soda sofa solar solid sonic soup south space spark sparrow spear speed spell spice spider
spike spin spirit splash sponge spoon sport spot spray spring spruce spy square squid squirrel stable stack
staff stage stair stamp stand star state steam steel stem step stick still sting stock stone stool storm story
stove straw stream street strike string strong studio sugar summer sun sunny super supply surf swamp swan sweet
swift swim swing switch sword symbol syrup table tackle tail talent tall tango tank tape target taste tea
teacher team tempo tennis tent thorn thread throne thumb thunder ticket tide tiger tile timber time tiny tip
toast today toffee token tomato tone tool tooth topaz torch tornado tower town toy track trade trail train tray
treat tree trend tribe trick trim trip trophy truck trumpet trunk trust tub tulip tuna tunnel turkey turtle
tutor twig twin twist ultra umbrella uncle under union unique unit upper urban urge usual utopia vacuum valley
value valve vanilla vapor vase vault velvet vendor venture verse vessel video view village vine violet violin
viper visit vital vivid vocal voice volcano volume vote voyage wafer wagon waist walnut walrus waltz wand warm
wash wasp watch water wave wax wealth weasel weather weave web wedge week whale wheat wheel whip whisper
whistle wide wild willow wind window wing winter wire wisdom wish witty wizard wolf wonder wood wool word work
world worm wrap wren yacht yard yarn year yellow yoga yogurt young youth zebra zero zest zigzag zinc zone zoom
above abroad absorb accept access action active actual adjust advice affair after again agency agenda almost
always amount animal answer anyone appear around arrive artist attach august author autumn awful backup bakery
ballot barely barrel basic beauty become before behind belong below beside better beyond bigger bishop bitter
blanket bottom branch breath bridle broken budget bullet burden bureau cancel candid canopy career casino
center chance change charge choice choose chosen church client closet coffin colony column combat comedy common
copy corner cousin crazy credit crisis custom damage dancer danger dealer decade decide deeper defend define
degree demand dental desire detect device direct divide dollar double driven during eager easily editor effect
effort eight either eleven emerge enable ending energy engine enough entire equity escape estate evening exceed
except excuse expand expert export extend factor fairly family famous farmer faster father fellow female fierce
figure finish flight follow forget formal former fourth freedom frozen future gather gender global golden
govern ground growth guilty handle happen hardly health height hidden highly honest hungry hunter ignore impact
import income indeed inform injury inside intend invite itself kidney lawyer leader legacy length likely linked
listen living lonely lovely mainly manage manner margin marine market master matter medium member memory mental
merely minute mobile modest mostly mother motion murder mutual myself nearby nearly needle neither nephew
nobody normal notice object obtain office online option origin output packed parent partly pastel patrol people
period permit person phrase player please plenty poetry police policy prefer prison profit prompt proper public
pursue random rarely rather reader really reason recall recent record reduce reform refuse region regret relate
relief remain remove repair repeat replace report resort result retail return reveal review reward riding
sacred safety salary search second sector secure select sense series server settle shower signal silent silver
simple simply single sister slight smooth soccer social soften solely sooner source speech spread static status
steady stress strict submit sudden suffer surely survey system taught temple tender thanks theory thirty though
throat tissue toward travel treaty trying twelve twenty unable unfair unless unlike update useful victim viewer
vision visual walker wallet wander warmth weapon weekly weight winner within wooden worker worthy
`.trim().split(/\s+/);
    const WORDS_IT = `
abete abito accordo acqua aceto acero aglio agosto ago aiuola albero albume alce alba alpino altare altezza
amaro amico ampio anello angolo anguria anima anno antico ape apice appello aprile arancia arazzo arcobaleno
arco argento aria armadio arrivo arte asino asilo asta atlante atomo attimo aurora autunno avanti avorio
azzurro baccello badile bagno balcone baleno ballo bambino banana banco barca barile basso bastone battello
bacio becco bello benda bene berretto bestia bevanda biblioteca bicchiere bici bilancia binario biro biscotto
bivio blocco bocca bolla borgo borsa bosco botte bottone braccio bravo breve brezza briciola brillo brodo bruno
buca budino bufera buio bugia buono burro bussola busta cabina caccia cacao cactus caffe calamita calcio caldo
calmo calza cambio camera camino campana campo canale candela cane canna cantina canzone capanna capello capo
cappello carbone carico carne carota carta casa cascata caso castello catena cavallo cavo celeste cena cenere
centro cera cerchio cerino certo cervo cesto che chiave chiesa chilo chiodo chitarra chiaro ciao cibo cielo
cigno ciliegia cima cinema cinque cintura cipolla circo citta classe clima cocco coda cofano cogliere colla
collina colore colomba colonna coltello comico comodo conchiglia coniglio conto copia coppa corallo corda corno
corona corpo corsa corto cosa costa cotone cratere cravatta creta crema crescita croce crosta cubo cucchiaio
cucina cuore cupola curva dado dama danza dattero decimo delfino dente deserto destino diamante diario dieci
difesa dino dipinto disco divano dolce domani dono dorato dormire dosso dove dragone drago duca dune duomo
durata ebano eco edera edicola elmo emblema erba eroe errore estate etere fabbrica faccia fagiolo falco fama
famiglia fantasia faro fascia fata favola fazzoletto felce felice ferro festa fetta fiaba fiamma fiasco fieno
figlio filo finestra fiocco fiore firma fisso fiume flauto foglia fonte forbice forma forno forte fosso foto
fragola francobollo freccia freddo fresco frutta fucile fulmine fumo fune fungo furgone fusto gabbia galassia
galleria gallo gamba garbo gatto gazza gelato gemma genio gesso getto ghiaccio giacca giallo giardino gigante
gioco giorno giostra giraffa giro giudice giunco gola golfo gomma gonna grande grano gratis grembo gridare
grotta gruppo guanto guida gusto idea igloo imbuto impronta incudine indaco infinito inchiostro insalata
inverno invito isola istante ladro lago lama lampada lana lancia lapis larice lassu latte lavagna lavoro legno
lento leone lepre lettera letto libro lieve lima limone linea lingua liquido lisca litro livello locanda
lontano luce lucertola luglio luna lungo lupo macchina madre maestro maggio magia magnete maiale mago mais
malto mamma mandorla mano mantello mappa marca mare martello maschera matita matto mattone medaglia mela melone
membro menta mento mercato mese meta metro mezzo miele miglio milione minestra mirtillo misura mobile moda
modello molla molto monte moneta moro mosca motore mucca mulino muro museo musica nastro nave nebbia nemico
neve nido nipote noce nodo nonno nord nostro notte nube nuovo nuvola oasi occhio oceano odore offerta oliva
ombra onda opera oratore orchidea orecchio orgoglio orlo oro orologio orso ortica oste ottobre ovest ovile
pacco padre paese pagina paio palla palma pane panna pantera papavero parco parete parola passo pasta patata
pecora pedale pelle penna pepe pera perla pesca pesce peso petalo pettine piano piatto piazza piccolo piede
pietra pigna pila pino pioggia pipa pirata piscina pista pizza plastica pollo polso pomodoro ponte porta porto
positivo pozzo prato presto prima primavera prisma profumo pronto prugna pugno pulce punto quadro quaderno
quarzo quercia quinto radice radio ragno rametto rana rapa raro rasoio razzo regalo regina remo resto rete
riccio riga riso ritmo riva roccia rombo rosa rosso rotta rovere ruota rumore ruscello sabbia sacco sale salto
salvia sandalo sangue sapone sasso sbarra scala scarpa scatola scena schiena sciarpa scoglio scopa scudo scuola
secchio sedia segno sella seme sentiero sera serpente sesto seta sette sigillo silenzio sirena sole solco sonno
sorriso sosta sotto spada spalla spazio specchio spesso spiaggia spiga spilla spirito spugna squadra stagno
stalla stanza stella stelo stesso stivale strada strega studio suono superficie tabella tacco tagliere talento
tamburo tana tappeto tasca tasto tavolo tazza teatro tegola tela tempo tenda terra terzo tesoro testa tetto
tigre timone tirare tizzone toga tono topo torcia torre torta tovaglia traccia trama tramonto trave treno tre
tribu trifoglio tromba tronco trota tuono turno tutto uccello ufficio uguale ultimo umile uncino unico uomo
uovo uragano uva vacanza vaglia valle valigia vapore vasca vaso vela veloce vena vento verde verso vespa vetro
via viaggio vigna villa vincere vino viola vipera visione vista vita vite volo volpe volta vulcano zaino zampa
zanzara zattera zebra zenzero zero zinco zolla zona zucca zucchero abbaglio abbazia abitudine accento accendino
acciaio acrobata adesivo aereo affetto agenda agnello aiuto albicocca alfabeto alimento allegro alloro altalena
altopiano alveare amaca ambra ametista ancora angelo antenna anticipo antilope aquila aquilone arbusto archivio
arena argilla aroma arrosto ascensore aspetto assaggio astuccio atleta attore autore autostrada avamposto
avventura balena balsamo bandiera barbiere barriera bassotto battaglia bellezza benzina bersaglio bilico
binocolo biondo bisonte blu bolide bonsai borraccia bottega bracciale brace brigata brivido bruco bufalo buffo
cabaret cacciavite calamaro calendario calore camoscio campanile candido cannone canoa cantante capanno
capitano cappotto caramella caravella carezza carillon carovana carrozza cartolina casco castagna castoro
catino cavaliere cavolo cellula cembalo cerbiatto cerniera cestino cetriolo chiosco ciclone ciliegio cinghiale
ciotola ciuffo civetta clessidra cobra colibri colletto colosso coltre comandante cometa compasso concerto
confine coperta coraggio cornice corridoio cortile cosmo costume cresta criceto cristallo crostata cucciolo
cugino cupido curioso dalia damigella decollo delizia dentro desiderio detective dialogo dinastia diploma
dirigibile dolomiti dolcezza domino dorso dromedario duello eclissi ecologia edelweiss elefante elica elisir
emozione enigma epoca equinozio eremita esploratore estratto etichetta euforia evento fagiano falegname fanale
fantasma farfalla farina fattoria fenicottero ferrovia festival fiducia fienile figura filosofo finale
finocchio fionda fisarmonica fiordo flamenco fontana forchetta formaggio fortuna fotografia fraternita
frontiera frullato funghi fuoco furetto gabbiano galera gamberetto gazzella gelsomino generale gentile geranio
gesto ghianda giaguaro ginestra ginocchio giornale giovane girasole giubbotto giungla glicine gnocco gondola
granchio granita grillo gufo hobby imperatore incanto incontro indizio infuso ingresso insetto intervallo
inventore iride isolotto lampone lanterna lavanda lavatrice leggenda lenticchia leopardo libellula libeccio
liuto locomotiva lucciola lumaca lunario macchia magazzino magnolia mandarino mantide marea margherita marinaio
marmotta marsupio martora matrioska medusa melodia meridiana meteora microfono miniera miraggio molino montagna
mongolfiera mulo nafta narciso navigatore nespola nocciola nostalgia novella obelisco odissea officina olmo
opale orizzonte orsetto ortaggio ostrica ottone ovatta pagoda palazzo palude pantofola paracadute paradiso
parrucca passerotto pastello pavone pedina pellicano pennello pergamena pernice pesco pettirosso pianeta
pianoforte pimpinella pinguino pioppo pipistrello piramide pistacchio planetario poesia polenta polpo
pomeriggio porcellana prateria primula profeta pulcino puzzle quadrifoglio quiete rabarbaro raggio ragazzo
rampicante rapace ravanello regata relitto rifugio rinoceronte riserva rondine rosmarino rugiada sabato saggio
salice salotto sambuco sandwich sarto scacchi scarabeo scheggia scimmia scintilla scoiattolo scrigno scultura
sedano seggiola sentinella sequoia serenata serra settembre sfinge sfondo sidro silhouette sinfonia sipario
slitta soffitta solstizio sorgente sottobosco sparviero spezie spiraglio spremuta stazione stendardo stoffa
storia struzzo stupore sultano tamarindo tartaruga tavolozza tazzina tecnico tempesta tenore terrazza tessuto
tintura tombola tonno topazio tornado torrente tracolla tradizione trampolino trapezio tregua tricolore trionfo
trombone tulipano tundra turbante tucano ulivo umorismo unicorno urlo utopia vagone valanga vaniglia vassoio
vedetta veliero velluto vendemmia veranda vertigine vescovo vetrina viandante vigneto villaggio violino vivaio
vocale volante vortice zafferano zampogna zefiro zenit zigomo zodiaco zuppa
`.trim().split(/\s+/);
    const COMMON = ('password 123456 12345678 123456789 12345 1234567 1234567890 qwerty qwerty123 qwertyuiop abc123 111111 000000 123123 654321 666666 121212 112233 password1 password123 passw0rd p@ssw0rd p@ssword iloveyou ' +
        'admin admin123 administrator root toor welcome welcome1 login letmein monkey dragon master sunshine princess football baseball soccer hockey batman superman shadow michael jennifer jordan hunter ' +
        'trustno1 starwars whatever freedom secret access flower hello hello123 charlie donald freedom1 ginger pepper summer winter spring autumn cookie cheese computer internet mustang ranger killer buster ' +
        'tigger joshua thomas robert daniel andrew matthew jessica ashley nicole pokemon minecraft fortnite naruto liverpool chelsea arsenal barcelona juventus milan inter roma napoli ciao ciao123 ciaociao ' +
        'password! passwort 1q2w3e4r 1q2w3e 1qaz2wsx qazwsx zaq12wsx asdfgh asdfghjkl zxcvbn zxcvbnm qweasd qweasdzxc q1w2e3r4 azerty azerty123 123qwe 123abc abcd1234 abc12345 a1b2c3 a1b2c3d4 11111111 00000000 ' +
        '12341234 88888888 987654321 1234 4321 1111 0000 2000 2020 2021 2022 2023 2024 2025 love love123 lovely angel angel123 baby babygirl purple orange yellow samsung google facebook instagram youtube ' +
        'amore tiamo tiamo123 italia italia1 juve juventus1 forzaroma napoli1 francesco giuseppe giovanni alessandro andrea marco luca matteo lorenzo mario roberto giulia sara chiara martina valentina ' +
        'parola password2 parolachiave segreto prova prova123 test test123 testtest guest user user123 default changeme temp temp123 pass pass123 pa55word secret123 hunter2 zaq1zaq1 trustno1! superman1 ' +
        'iloveyou1 princess1 sunshine1 football1 baseball1 monkey123 dragon123 master123 shadow123 letmein1 welcome123 whatever1 mypassword mypass nothing none null qwer1234 asdf1234 zxcv1234 passpass ' +
        'lollipop bubbles cheese1 chocolate cherry banana apple apple123 samantha pepper1 ferrari porsche mercedes bmw1234 harley rangers cowboys yankees lakers').split(' ');

    const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~' };
    const LOOKALIKE = 'il1Io0O', AMBIG_SYM = '{}[]()/\\\'"`~,;:.<>';
    const KEYROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'qazwsxedcrfvtgbyhnujmikolp'];
    const GUESSES_PER_SECOND = 1e10;

    // ---- randomness: rng() returns one uint32; randInt rejects the biased tail, so every value in [0,max) is equally likely
    function cryptoRng() { const a = new Uint32Array(1); (globalThis.crypto || require('crypto').webcrypto).getRandomValues(a); return a[0]; }
    function randInt(max, rng) {
        if (!(max >= 1 && max <= 4294967296)) throw new RangeError('max');
        rng = rng || cryptoRng;
        const limit = Math.floor(4294967296 / max) * max;
        for (;;) { const x = rng() >>> 0; if (x < limit) return x % max; }
    }
    function shuffle(arr, rng) { for (let i = arr.length - 1; i > 0; i--) { const j = randInt(i + 1, rng); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
    const pick = (s, rng) => s[randInt(s.length, rng)];

    function charsets(o) {
        const out = [];
        for (const k of ['lower', 'upper', 'digits', 'symbols']) {
            if (!o[k]) continue;
            let s = SETS[k];
            if (o.noLookalike) s = [...s].filter((c) => !LOOKALIKE.includes(c)).join('');
            if (k === 'symbols' && o.noAmbiguous) s = [...s].filter((c) => !AMBIG_SYM.includes(c)).join('');
            if (s) out.push(s);
        }
        return out;
    }
    function generate(o, rng) {
        const sets = charsets(o), len = o.length | 0;
        if (!sets.length) throw new Error('no-sets');
        if (len < sets.length || len > 1024) throw new Error('length');
        const all = sets.join('');
        const chars = sets.map((s) => pick(s, rng));                    // at least one of each chosen set
        while (chars.length < len) chars.push(pick(all, rng));
        return shuffle(chars, rng).join('');
    }
    function passphrase(o, rng, words) {
        words = words || WORDS_EN;
        const n = o.words | 0;
        if (n < 1 || n > 20) throw new Error('words');
        const sep = o.sep == null ? '-' : o.sep;
        const w = [];
        for (let i = 0; i < n; i++) { let x = words[randInt(words.length, rng)]; if (o.capitalize) x = x[0].toUpperCase() + x.slice(1); w.push(x); }
        let s = w.join(sep);
        if (o.number) s += sep + randInt(100, rng);
        return s;
    }
    function pin(len, rng) { len |= 0; if (len < 3 || len > 64) throw new Error('length'); let s = ''; for (let i = 0; i < len; i++) s += randInt(10, rng); return s; }

    // ---- strength
    // Generators: the bits are exact (log2 of the number of equally likely results). Capitalising adds nothing (it is deterministic).
    function bitsCharacters(o) { const sets = charsets(o); const pool = sets.join('').length; return pool ? o.length * Math.log2(pool) : 0; }
    function bitsPassphrase(o, listSize) { return o.words * Math.log2(listSize) + (o.number ? Math.log2(100) : 0); }
    const bitsPin = (len) => len * Math.log2(10);
    function label(bits) { return bits < 28 ? 'veryWeak' : bits < 36 ? 'weak' : bits < 60 ? 'fair' : bits < 80 ? 'strong' : 'veryStrong'; }
    // average time = half the search space
    function crackSeconds(bits, rate) { return Math.pow(2, Math.max(bits - 1, 0)) / (rate || GUESSES_PER_SECOND); }
    function duration(sec, lang) {
        const it = lang === 'it';
        if (sec < 1) return it ? 'meno di un secondo' : 'less than a second';
        const U = it ? [['secondi', 1], ['minuti', 60], ['ore', 3600], ['giorni', 86400], ['anni', 31557600], ['secoli', 3155760000]] : [['seconds', 1], ['minutes', 60], ['hours', 3600], ['days', 86400], ['years', 31557600], ['centuries', 3155760000]];
        if (sec >= 3155760000 * 1e6) return it ? 'più di un milione di secoli' : 'more than a million centuries';
        let u = U[0];
        for (const x of U) if (sec >= x[1]) u = x;
        const v = sec / u[1];
        const n = v >= 100 ? Math.round(v).toLocaleString(it ? 'it-IT' : 'en-GB') : v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '');
        return n + ' ' + u[0];
    }
    const unleet = (s) => s.toLowerCase().replace(/[@4]/g, 'a').replace(/[3]/g, 'e').replace(/[1!|]/g, 'i').replace(/0/g, 'o').replace(/[$5]/g, 's').replace(/7/g, 't');
    // Check a password the user typed. Heuristic: pool-size entropy on an "effective length" that discounts repeats, sequences and keyboard walks; common passwords are capped.
    function check(pw) {
        const notes = [];
        if (!pw) return { bits: 0, label: 'veryWeak', notes: ['empty'], len: 0 };
        const len = [...pw].length;
        let pool = 0;
        if (/[a-z]/.test(pw)) pool += 26; if (/[A-Z]/.test(pw)) pool += 26; if (/[0-9]/.test(pw)) pool += 10;
        if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
        const low = pw.toLowerCase();
        const stripped = unleet(pw.replace(/[0-9!?.]+$/, ''));   // the tail first: unleet makes letters of 1 and !
        const ci = COMMON.indexOf(low), cs = COMMON.indexOf(stripped);
        if (ci >= 0 || cs >= 0 || COMMON.includes(unleet(pw))) { notes.push('common'); return { bits: Math.min(Math.log2(Math.max(ci, cs, 1) + 1) + 6, 20), label: 'veryWeak', notes, len }; }
        let eff = len;
        // whole string is one short unit repeated (abcabc, 1111)
        for (let p = 1; p <= len / 2; p++) if (len % p === 0 && pw.slice(0, p).repeat(len / p) === pw) { eff = p; notes.push('repeat'); break; }
        if (eff === len) {
            const runs = pw.match(/(.)\1{2,}/g);                              // aaa -> counts as 1 char
            if (runs) { notes.push('repeat'); runs.forEach((r) => { eff -= r.length - 1; }); }
            let seq = 0;                                                      // runs of +1/-1 code points (abc, 4321)
            for (let i = 0; i + 2 < low.length;) {
                const d = low.charCodeAt(i + 1) - low.charCodeAt(i);
                if ((d === 1 || d === -1) && low.charCodeAt(i + 2) - low.charCodeAt(i + 1) === d) {
                    let j = i + 2; while (j + 1 < low.length && low.charCodeAt(j + 1) - low.charCodeAt(j) === d) j++;
                    seq += j - i - 1; i = j + 1;
                } else i++;
            }
            if (seq) { notes.push('sequence'); eff -= seq; }
            let walk = 0;                                                     // keyboard walks of 4+ keys, either direction
            for (let i = 0; i + 4 <= low.length; i++) {
                const w = low.slice(i, i + 4);
                if (KEYROWS.some((r) => r.includes(w) || [...r].reverse().join('').includes(w))) { walk++; }
            }
            if (walk) { notes.push('walk'); eff -= walk + 2; }
        }
        eff = Math.max(eff, 1);
        if (len < 8) notes.push('short');
        if ([/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length === 1 && len < 16) notes.push('oneclass');
        let bits = eff * Math.log2(Math.max(pool, 2));
        // the tool "How long to crack it?" on the same page also knows names, words, dates: the lower of the two counts
        const found = typeof window !== 'undefined' && window.VBCrack ? window.VBCrack.estimate(pw).bits : bits;
        if (found < bits * 0.7 && !notes.length) notes.push('words');
        bits = Math.min(bits, found);
        return { bits, label: label(bits), notes, len };
    }

    const api = { randInt, shuffle, cryptoRng, charsets, generate, passphrase, pin, bitsCharacters, bitsPassphrase, bitsPin, label, crackSeconds, duration, check, WORDS_EN, WORDS_IT, COMMON, GUESSES_PER_SECOND, SETS };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    window.VBPassword = api;   // crack.js ("How long to crack it?") reuses the word lists and the passphrase maker

    // ---- UI
    const root = document.getElementById('tool-password');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        mode: 'Tipo', mChars: 'Caratteri casuali', mPhrase: 'Frase di parole', mPin: 'PIN numerico', length: 'Lunghezza', lower: 'Minuscole (a-z)', upper: 'Maiuscole (A-Z)', digits: 'Cifre (0-9)', symbols: 'Simboli (!@#…)',
        noLook: 'Escludi caratteri simili (il1Io0O)', noAmb: 'Escludi simboli ambigui ({}[]()/\\\'"`~,;:.<>)', words: 'Numero di parole', sep: 'Separatore', sepNone: 'nessuno', sepSpace: 'spazio', cap: 'Prima lettera maiuscola', num: 'Aggiungi un numero (0-99)',
        digitsN: 'Numero di cifre', count: 'Quante generarne (1-20)', gen: 'Genera', copy: 'Copia', copied: 'Copiato', entropy: (b) => 'Entropia: circa ' + b + ' bit', crack: (t, r) => 'Tempo medio per indovinarla: ' + t + ' (a ' + r + ' tentativi al secondo, attacco offline con hash veloce)',
        err: { 'no-sets': 'Scegli almeno un gruppo di caratteri.', length: 'Lunghezza troppo corta per i gruppi scelti.', words: 'Numero di parole non valido.' },
        lab: { veryWeak: 'Molto debole', weak: 'Debole', fair: 'Discreta', strong: 'Forte', veryStrong: 'Molto forte' },
        checkT: 'Controlla la tua password', checkHint: 'La password che scrivi qui viene valutata solo nel tuo browser: non viene inviata, salvata o registrata da nessuna parte.', more: 'Spiegazione completa, attacco per attacco, con la linea del tempo cosmica: ', moreLink: 'Quanto ci mettono a romperla?', pwIn: 'La tua password', show: 'Mostra',
        notes: { empty: 'Scrivi una password per valutarla.', words: 'È fatta di parole, nomi o date che chi attacca prova per primi.', common: 'È una password molto comune: viene provata per prima da chi attacca.', repeat: 'Contiene ripetizioni, che aggiungono poca sicurezza.', sequence: 'Contiene sequenze (abc, 1234) facili da indovinare.', walk: 'Contiene una sequenza di tasti vicini sulla tastiera (qwerty…).', short: 'Meno di 8 caratteri: troppo corta.', oneclass: 'Un solo tipo di carattere: meglio allungarla o mescolare i tipi.' },
        words2: (n) => 'Lista di ' + n + ' parole italiane', note: 'Le password generate non vengono inviate né salvate: nascono nel tuo browser con il generatore casuale del sistema (crypto.getRandomValues). Le stime sono indicative.', out: 'Password generate', mode2: 'Lunghezza'
    } : {
        mode: 'Type', mChars: 'Random characters', mPhrase: 'Word passphrase', mPin: 'Numeric PIN', length: 'Length', lower: 'Lowercase (a-z)', upper: 'Uppercase (A-Z)', digits: 'Digits (0-9)', symbols: 'Symbols (!@#…)',
        noLook: 'Exclude look-alike characters (il1Io0O)', noAmb: 'Exclude ambiguous symbols ({}[]()/\\\'"`~,;:.<>)', words: 'Number of words', sep: 'Separator', sepNone: 'none', sepSpace: 'space', cap: 'Capitalise each word', num: 'Add a number (0-99)',
        digitsN: 'Number of digits', count: 'How many to generate (1-20)', gen: 'Generate', copy: 'Copy', copied: 'Copied', entropy: (b) => 'Entropy: about ' + b + ' bits', crack: (t, r) => 'Average time to guess it: ' + t + ' (at ' + r + ' guesses per second, offline attack on a fast hash)',
        err: { 'no-sets': 'Choose at least one character group.', length: 'Length too short for the chosen groups.', words: 'Invalid number of words.' },
        lab: { veryWeak: 'Very weak', weak: 'Weak', fair: 'Fair', strong: 'Strong', veryStrong: 'Very strong' },
        checkT: 'Check your own password', checkHint: 'The password you type here is judged only inside your browser: it is never sent, stored or logged anywhere.', more: 'The full explanation, attacker by attacker, with the cosmic timeline: ', moreLink: 'How long to crack it?', pwIn: 'Your password', show: 'Show',
        notes: { empty: 'Type a password to rate it.', words: 'It is made of words, names or dates that attackers try first.', common: 'This is a very common password: attackers try it first.', repeat: 'It has repetitions, which add little security.', sequence: 'It has sequences (abc, 1234) that are easy to guess.', walk: 'It has a run of neighbouring keys (qwerty…).', short: 'Fewer than 8 characters: too short.', oneclass: 'Only one kind of character: make it longer or mix kinds.' },
        words2: (n) => 'List of ' + n + ' English words', note: 'Generated passwords are never sent or stored: they are made in your browser with the system random generator (crypto.getRandomValues). Estimates are indicative.', out: 'Generated passwords', mode2: 'Length'
    };
    const WORDS = it ? WORDS_IT : WORDS_EN;
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); if (kids) n.append(...kids); return n; };
    let uid = 0;
    function field(label, ctl) { ctl.id = 'pw-' + (++uid); return el('div', { className: 'pw-field' }, [el('label', { htmlFor: ctl.id, textContent: label }), ctl]); }
    function check2(label, checked) { const c = el('input', { type: 'checkbox', checked }); c.id = 'pw-' + (++uid); return [c, el('label', { className: 'pw-check', htmlFor: c.id }, [c, document.createTextNode(' ' + label)])]; }
    async function copyText(text, b) {
        try { await navigator.clipboard.writeText(text); } catch (e) {
            const t = el('textarea', { value: text }); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select();
            try { document.execCommand('copy'); } catch (e2) { /* the text stays visible */ } t.remove();
        }
        const old = b.dataset.t || b.textContent; b.dataset.t = old; b.textContent = T.copied; setTimeout(() => { b.textContent = old; }, 1500);
    }
    const copyBtn = (get) => { const b = el('button', { type: 'button', className: 'btn ghost small pw-copy', textContent: T.copy }); b.addEventListener('click', () => copyText(get(), b)); return b; };

    const modeSel = el('select', { className: 'input' }, [el('option', { value: 'chars', textContent: T.mChars }), el('option', { value: 'phrase', textContent: T.mPhrase }), el('option', { value: 'pin', textContent: T.mPin })]);
    const lenR = el('input', { type: 'range', min: 8, max: 128, value: 20 }), lenN = el('input', { type: 'number', className: 'input', min: 8, max: 128, value: 20 });
    const [cLo, lLo] = check2(T.lower, true), [cUp, lUp] = check2(T.upper, true), [cDi, lDi] = check2(T.digits, true), [cSy, lSy] = check2(T.symbols, true), [cNL, lNL] = check2(T.noLook, false), [cNA, lNA] = check2(T.noAmb, false);
    const wordsN = el('input', { type: 'number', className: 'input', min: 4, max: 10, value: 5 });
    const sepSel = el('select', { className: 'input' }, [['-', '-'], ['.', '.'], ['_', '_'], [' ', T.sepSpace], ['', T.sepNone]].map(([v, t]) => el('option', { value: v, textContent: t })));
    const [cCap, lCap] = check2(T.cap, true), [cNum, lNum] = check2(T.num, false);
    const pinN = el('input', { type: 'number', className: 'input', min: 4, max: 12, value: 6 });
    const countN = el('input', { type: 'number', className: 'input', min: 1, max: 20, value: 1 });
    const gBtn = el('button', { type: 'button', className: 'btn', textContent: T.gen });
    const lenWrap = el('div', { className: 'pw-len' }, [lenR, lenN]); lenR.setAttribute('aria-label', T.length);
    lenN.id = 'pw-len';
    const pChars = el('div', { className: 'pw-grp' }, [el('div', { className: 'pw-field' }, [el('label', { htmlFor: 'pw-len', textContent: T.length }), lenWrap]), el('div', { className: 'pw-checks' }, [lLo, lUp, lDi, lSy, lNL, lNA])]);
    const pPhrase = el('div', { className: 'pw-grp' }, [field(T.words, wordsN), field(T.sep, sepSel), el('div', { className: 'pw-checks' }, [lCap, lNum]), el('p', { className: 'hint', textContent: T.words2(WORDS.length) })]);
    const pPin = el('div', { className: 'pw-grp' }, [field(T.digitsN, pinN)]);
    const list = el('div', { className: 'pw-list' }), info = el('div', { className: 'pw-info' }); info.setAttribute('aria-live', 'polite');
    const msg = el('p', { className: 'pw-err' }); msg.setAttribute('role', 'alert');
    function clampN(n, a, b, d) { n = parseInt(n, 10); return isNaN(n) ? d : Math.min(b, Math.max(a, n)); }
    function opts() {
        return { length: clampN(lenN.value, 8, 128, 20), lower: cLo.checked, upper: cUp.checked, digits: cDi.checked, symbols: cSy.checked, noLookalike: cNL.checked, noAmbiguous: cNA.checked };
    }
    function run() {
        const m = modeSel.value, cnt = clampN(countN.value, 1, 20, 1);
        pChars.hidden = m !== 'chars'; pPhrase.hidden = m !== 'phrase'; pPin.hidden = m !== 'pin';
        list.textContent = ''; info.textContent = ''; msg.textContent = '';
        let bits, make;
        try {
            if (m === 'chars') { const o = opts(); bits = bitsCharacters(o); make = () => generate(o); generate(o); }
            else if (m === 'phrase') { const o = { words: clampN(wordsN.value, 4, 10, 5), sep: sepSel.value, capitalize: cCap.checked, number: cNum.checked }; bits = bitsPassphrase(o, WORDS.length); make = () => passphrase(o, null, WORDS); }
            else { const n = clampN(pinN.value, 4, 12, 6); bits = bitsPin(n); make = () => pin(n); }
        } catch (e) { msg.textContent = T.err[e.message] || T.err.length; return; }
        for (let i = 0; i < cnt; i++) {
            const p = make();
            list.appendChild(el('div', { className: 'pw-row' }, [el('code', { className: 'pw-code', textContent: p }), copyBtn(() => p)]));
        }
        const l = label(bits);
        info.append(el('p', { className: 'pw-meter pw-' + l, textContent: T.lab[l] + ' — ' + T.entropy(Math.round(bits)) }), el('p', { className: 'hint', textContent: T.crack(duration(crackSeconds(bits), lang()), '10' + (it ? ' miliardi' : ' billion')) }));
    }
    function lang() { return it ? 'it' : 'en'; }
    lenR.addEventListener('input', () => { lenN.value = lenR.value; run(); });
    lenN.addEventListener('input', () => { lenR.value = clampN(lenN.value, 8, 128, 20); run(); });
    [modeSel, wordsN, sepSel, pinN, countN, cLo, cUp, cDi, cSy, cNL, cNA, cCap, cNum].forEach((c) => c.addEventListener('input', run));
    gBtn.addEventListener('click', run);

    // ---- checker
    const pwIn = el('input', { type: 'password', className: 'input', autocomplete: 'off', spellcheck: false });
    const [cShow, lShow] = check2(T.show, false);
    const res = el('div', { className: 'pw-info' }); res.setAttribute('aria-live', 'polite');
    function runCheck() {
        pwIn.type = cShow.checked ? 'text' : 'password'; res.textContent = '';
        const r = check(pwIn.value);
        if (!pwIn.value) { res.appendChild(el('p', { className: 'hint', textContent: T.notes.empty })); return; }
        res.append(el('p', { className: 'pw-meter pw-' + r.label, textContent: T.lab[r.label] + ' — ' + T.entropy(Math.round(r.bits)) }), el('p', { className: 'hint', textContent: T.crack(duration(crackSeconds(r.bits), lang()), '10' + (it ? ' miliardi' : ' billion')) }));
        r.notes.forEach((n) => res.appendChild(el('p', { className: 'pw-note', textContent: T.notes[n] })));
    }
    pwIn.addEventListener('input', runCheck); cShow.addEventListener('input', runCheck);
    root.append(field(T.mode, modeSel), pChars, pPhrase, pPin, field(T.count, countN), gBtn, msg, el('h3', { className: 'pw-h', textContent: T.out }), list, info, el('p', { className: 'hint', textContent: T.note }),
        el('h3', { className: 'pw-h', textContent: T.checkT }), el('p', { className: 'hint', textContent: T.checkHint }), field(T.pwIn, pwIn), lShow, res,
        el('p', { className: 'hint' }, [document.createTextNode(T.more), el('a', { href: '?tool=crack', textContent: T.moreLink })]));
    run(); runCheck();
})();
