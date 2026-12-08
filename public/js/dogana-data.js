// js/dogana-data.js — the texts of "Passport Control" (dogana.html): every text is [English, Italiano].
// A fictional country (Lumeria) and airport (Lumen Bay). Travellers have neutral names and the Italian answers avoid
// gendered words, so any player can be any traveller. The rules that use this are in js/dogana.js.
//
// Scenario: card facts (purpose, days, stay, job, first visit, luggage, note), the documents in the pocket, which document
// proves which generic question (proof), and a chain of follow-up questions about the unusual luggage.
// Chain node: q = officer line, doc = documents that answer it, a = [kind, en, it, next node]. Kinds: great/good (precise),
// vague, odd (suspicious), wrong (contradicts the card: ends the chain).
(function (root) {
    'use strict';
    const STAYS = {
        hotel: { name: ['Hotel Aurora', 'Hotel Aurora'], card: ['Hotel Aurora (old town)', 'Hotel Aurora (centro storico)'], say: ['At the Hotel Aurora, in the old town.', "All'Hotel Aurora, nel centro storico."] },
        hostel: { name: ['Blue Door hostel', 'Ostello Porta Blu'], card: ['Blue Door hostel (near the station)', 'Ostello Porta Blu (vicino alla stazione)'], say: ['At the Blue Door hostel, near the station.', "All'ostello Porta Blu, vicino alla stazione."] },
        friend: { card: ["Your friend Lia's flat", "L'appartamento della tua amica Lia"], say: ["At my friend Lia's flat.", "Nell'appartamento della mia amica Lia."] },
        grandma: { card: ["Your grandmother's house in Vello", 'La casa di tua nonna, a Vello'], say: ["At my grandmother's house in Vello.", 'A casa di mia nonna, a Vello.'] },
        aunt: { card: ["Aunt Rita's house, by the harbour", 'La casa di zia Rita, vicino al porto'], say: ["At my aunt Rita's house, by the harbour.", 'Da mia zia Rita, vicino al porto.'] },
        campsite: { card: ['Pinewood campsite + mountain huts', 'Campeggio Pineta + rifugi'], say: ['At the Pinewood campsite in the hills.', 'Al campeggio Pineta, sulle colline.'] },
        residence: { card: ["The baking school's student residence", 'La residenza studenti della scuola'], say: ['In the student residence of my baking school.', 'Nella residenza studenti della mia scuola di pasticceria.'] },
        congress: { name: ['Harbour Congress Hotel', 'Harbour Congress Hotel'], card: ['Harbour Congress Hotel', 'Harbour Congress Hotel'], say: ['At the Harbour Congress Hotel.', "All'Harbour Congress Hotel."] },
        observatory: { card: ['Mount Sela observatory guest house', "Foresteria dell'osservatorio del monte Sela"], say: ['At the observatory guest house on Mount Sela.', "Nella foresteria dell'osservatorio, sul monte Sela."] },
        inn: { name: ['River Inn', 'River Inn'], card: ['River Inn (a small B&B)', 'River Inn (un piccolo B&B)'], say: ['At the River Inn, a small B&B.', 'Al River Inn, un piccolo B&B.'] },
        lodge: { name: ['Lake Ombra lodge', 'Lodge del lago Ombra'], card: ['Lake Ombra lodge', 'Il lodge del lago Ombra'], say: ['At the Lake Ombra lodge.', 'Al lodge del lago Ombra.'] },
        cousin: { card: ["Your cousin Tomi's house", 'La casa di tuo cugino Tomi'], say: ["At my cousin Tomi's house.", 'A casa di mio cugino Tomi.'] },
        flat: { name: ['Casa Gialla', 'Casa Gialla'], card: ['Casa Gialla, a rented flat', 'Casa Gialla, un appartamento in affitto'], say: ['In a rented flat called Casa Gialla.', 'In un appartamento in affitto, Casa Gialla.'] },
    };
    const JOBS = {
        nurse: { card: ["Nurse, children's hospital", 'Infermieristica, ospedale pediatrico'], say: ["I'm a nurse in a children's hospital.", 'Lavoro in un ospedale pediatrico, nel reparto infermieristico.'] },
        dev: { card: ['Software, for a train company', "Software, per un'azienda ferroviaria"], say: ['I write software for a train company.', "Scrivo software per un'azienda ferroviaria."] },
        designer: { card: ['Poster designer for theatres', 'Grafica di manifesti per i teatri'], say: ['I design posters for theatres.', 'Disegno manifesti per i teatri.'] },
        student: { card: ['Engineering student', 'Studi ingegneria'], say: ['I study engineering at university.', "Studio ingegneria all'università."] },
        accounts: { card: ['Accounts for a bakery chain', 'Contabilità di una catena di panetterie'], say: ['I keep the accounts for a bakery chain.', 'Tengo la contabilità di una catena di panetterie.'] },
        cook: { card: ['Cook in a small restaurant', 'Cucina di un piccolo ristorante'], say: ['I cook in a small restaurant.', 'Cucino in un piccolo ristorante.'] },
        post: { card: ['Delivers the post', 'Consegna della posta'], say: ['I deliver the post in my town.', 'Consegno la posta nella mia città.'] },
        gardener: { card: ['Gardens of a city park', 'Giardini di un parco cittadino'], say: ['I look after the plants of a city park.', 'Mi occupo delle piante di un parco cittadino.'] },
        mechanic: { card: ['Bicycle repair workshop', 'Officina di riparazione bici'], say: ['I repair bicycles in a workshop.', "Riparo biciclette in un'officina."] },
        library: { card: ['Public library', 'Biblioteca pubblica'], say: ['I work in a public library.', 'Lavoro in una biblioteca pubblica.'] },
        vet: { card: ['Vet clinic', 'Ambulatorio veterinario'], say: ['I look after animals in a vet clinic.', 'Curo gli animali in un ambulatorio veterinario.'] },
        teacher: { card: ['Science teacher', 'Insegni scienze'], say: ['I teach science at a secondary school.', 'Insegno scienze in una scuola media.'] },
    };
    // name shown on the button, text on the card that slides up ({days} = length of the stay, {stay} = where you sleep)
    const DOCS = {
        ret: { name: ['Return ticket', 'Biglietto di ritorno'], body: ['LUMEN AIR · flight back {back}, in {days} days · seat 14C', 'LUMEN AIR · volo di ritorno {back}, tra {days} giorni · posto 14C'] },
        booking: { name: ['Booking', 'Prenotazione'], body: ['Booking confirmed: {stay} · {days} days from today', 'Prenotazione confermata: {stay} · {days} giorni da oggi'] },
        concert: { name: ['Concert ticket', 'Biglietto del concerto'], body: ['MIRA VALE · LIVE · Saturday 21:00 · includes MEET THE SINGER after the show', 'MIRA VALE · LIVE · sabato ore 21 · include INCONTRO CON LA CANTANTE dopo lo spettacolo'] },
        badge: { name: ['Conference badge', 'Badge della conferenza'], body: ['FARM ROBOTS conference · SPEAKER · Thursday 10:00, room B', 'Conferenza FARM ROBOTS · RELATORE · giovedì ore 10, sala B'] },
        invite: { name: ['Wedding invitation', 'Invito al matrimonio'], body: ["Wedding at the old lighthouse of Vello, Saturday 4 pm. Handwritten: \"Your room at my place is ready! Aunt Rita\"", 'Matrimonio al vecchio faro di Vello, sabato ore 16. A mano: "La tua camera da me è pronta! Zia Rita"'] },
        letter: { name: ["Grandma's letter", 'Lettera della nonna'], body: ['"Come for my 90th birthday! Bring the presents from everyone, your bed is ready. Love, Grandma"', '"Vieni per i miei 90 anni! Porta i regali di tutti, il tuo letto è pronto. Un abbraccio, la nonna"'] },
        interview: { name: ['Interview letter', 'Lettera del colloquio'], body: ['Lumen Bay Aquarium: first interview, Tuesday 9:30. It is a first meeting only.', 'Acquario di Lumen Bay: primo colloquio, martedì ore 9:30. È solo un primo incontro.'] },
        school: { name: ['Course enrolment', 'Iscrizione al corso'], body: ['Lumen School of Baking: 2-week pastry course + room in the student residence. Final exam: a three-layer cake.', 'Scuola di pasticceria di Lumen: corso di 2 settimane + camera nella residenza studenti. Esame finale: una torta a tre piani.'] },
        tourney: { name: ['Tournament entry', 'Iscrizione al torneo'], body: ['Open table-tennis tournament · DOUBLES: Charlie + Teo · Sat-Sun', 'Torneo open di ping pong · DOPPIO: Charlie + Teo · sab-dom'] },
        map: { name: ['Trail map', 'Mappa del sentiero'], body: ['Sela Trail: route drawn in pencil, five mountain huts circled', 'Sentiero Sela: percorso a matita, cinque rifugi cerchiati'] },
        cashform: { name: ['Cash declaration', 'Dichiarazione dei contanti'], body: ['Cash declared: 2,000 lumens. Stamped at check-in.', 'Contanti dichiarati: 2.000 lumen. Timbrata al check-in.'] },
        chat: { name: ['Messages with the seller', 'Messaggi col venditore'], body: ['Printed chat from a bike forum: "1975 racing bike, cash only. See you Saturday! - Oren"', 'Chat stampata da un forum di bici: "Bici da corsa del 1975, solo contanti. Ci vediamo sabato! - Oren"'] },
        festival: { name: ['Festival pass', 'Pass del festival'], body: ['Lake Ombra Birdwatching Festival · 5-day pass · dawn walk on Friday', 'Festival del birdwatching del lago Ombra · pass 5 giorni · passeggiata all\'alba venerdì'] },
        chess: { name: ['Chess invitation', 'Invito agli scacchi'], body: ["Lumen Bay Open chess tournament. The club also thanks you for Sunday's free children's class.", 'Torneo open di scacchi di Lumen Bay. Il circolo ti ringrazia anche per la lezione gratuita ai bambini di domenica.'] },
        pass: { name: ['Observatory pass', "Pass dell'osservatorio"], body: ['Mount Sela Observatory: guest pass + room for the eclipse nights', "Osservatorio del monte Sela: pass ospite + camera per le notti dell'eclissi"] },
        // decoys: one of these is in every pocket and answers nothing
        library: { name: ['Library card', 'Tessera della biblioteca'], body: ['City library · 3 books overdue', 'Biblioteca civica · 3 libri in ritardo'], decoy: true },
        gym: { name: ['Gym card', 'Tessera della palestra'], body: ['Gym membership · last visit: a long time ago', 'Abbonamento palestra · ultima visita: tanto tempo fa'], decoy: true },
        coffee: { name: ['Coffee card', 'Tessera del bar'], body: ['9 stamps out of 10: next coffee free!', '9 timbri su 10: il prossimo caffè è gratis!'], decoy: true },
        bus: { name: ['Old bus ticket', "Vecchio biglietto dell'autobus"], body: ['Line 7 · used · three years ago', 'Linea 7 · obliterato · tre anni fa'], decoy: true },
    };
    const SCENARIOS = [
        {
            id: 'concert', back: 0, city: 'lumen', name: 'Alex, 26', job: 'nurse', days: 3, stay: 'hotel', first: true,
            purpose: { card: ["Mira Vale's concert, Saturday", 'Concerto di Mira Vale, sabato'], say: ["I'm here for Mira Vale's concert on Saturday.", 'Sono qui per il concerto di Mira Vale, sabato.'] },
            luggage: ['A guitar in its case, a small backpack', 'Una chitarra nella custodia, uno zainetto'],
            note: ['Your ticket includes "meet the singer" after the show.', 'Il tuo biglietto include "incontro con la cantante" dopo lo spettacolo.'],
            docs: ['ret', 'booking', 'concert'], proof: { purpose: 'concert', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ['I see a guitar case. Why bring a guitar to a concert?', 'Vedo una custodia. Perché porta una chitarra a un concerto?'], a: [
                    ['good', 'I want the singer to sign it.', 'Voglio farla autografare dalla cantante.', 'meet'],
                    ['odd', 'To play in the street for some money.', 'Per suonare in strada e guadagnare qualcosa.', 'money'],
                    ['vague', 'I just like having it with me.', 'Mi piace averla con me.', 'meet'],
                    ['wrong', "Guitar? It's an umbrella.", 'Chitarra? È un ombrello.'],
                ] },
                meet: { q: ['And how exactly will you meet her?', 'E come la incontrerà, esattamente?'], doc: ['concert'], a: [
                    ['great', 'My ticket includes a meet-and-greet after the show.', "Il mio biglietto include l'incontro dopo lo spettacolo."],
                    ['odd', "I'll wait outside her hotel.", 'La aspetterò fuori dal suo hotel.'],
                    ['vague', "I'll find a way.", 'Troverò un modo.'],
                ] },
                money: { q: ['Playing for money? On a holiday?', 'Suonare per soldi? In vacanza?'], a: [
                    ['good', "No, sorry, bad joke. I'm here for the concert.", 'No, scusi, battuta infelice. Sono qui per il concerto.', 'meet'],
                    ['odd', 'Only at weekends.', 'Solo nel fine settimana.'],
                    ['vague', "We'll see.", 'Vedremo.'],
                ] },
            },
        },
        {
            id: 'conference', back: 5, city: 'lumen', payer: 'work', name: 'Robin, 34', job: 'dev', days: 4, stay: 'congress', first: false,
            purpose: { card: ['Speaker at the Farm Robots conference', 'Relatore alla conferenza Farm Robots'], say: ["I'm giving a talk at the Farm Robots conference.", 'Tengo un intervento alla conferenza Farm Robots.'] },
            luggage: ['Two laptops, a suit, a box of small robot parts', 'Due portatili, un completo, una scatola di pezzi di robot'],
            note: ['Your talk is on Thursday at 10:00, room B.', 'Il tuo intervento è giovedì alle 10, sala B.'],
            docs: ['ret', 'booking', 'badge'], proof: { purpose: 'badge', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ["Two laptops and a box of robot parts. What's all this for?", 'Due portatili e una scatola di pezzi di robot. A cosa servono?'], a: [
                    ['good', "It's for a live demo during my talk.", 'Per una dimostrazione dal vivo durante il mio intervento.', 'when'],
                    ['vague', 'Work things.', 'Cose di lavoro.', 'when'],
                    ['odd', "I'd rather not explain robots at an airport.", 'Preferisco non spiegare i robot in aeroporto.', 'sell'],
                    ['wrong', "They're toys for my nephew.", 'Sono giocattoli per mio nipote.'],
                ] },
                when: { q: ['When is your talk?', 'Quando è il suo intervento?'], doc: ['badge'], a: [
                    ['great', 'Thursday at ten, room B.', 'Giovedì alle dieci, sala B.'],
                    ['wrong', 'Saturday afternoon.', 'Sabato pomeriggio.'],
                    ['vague', 'Sometime this week.', 'In settimana.'],
                ] },
                sell: { q: ['Are you planning to sell them here?', 'Ha intenzione di venderli qui?'], a: [
                    ['good', 'No, they come home with me after the demo.', 'No, tornano a casa con me dopo la dimostrazione.', 'when'],
                    ['odd', 'Depends on the offer.', "Dipende dall'offerta."],
                    ['vague', 'Probably not.', 'Probabilmente no.', 'when'],
                ] },
            },
        },
        {
            id: 'wedding', back: 1, city: 'vello', name: 'Sasha, 29', job: 'designer', days: 5, stay: 'aunt', first: false,
            purpose: { card: ["Your sister's wedding, Saturday", 'Il matrimonio di tua sorella, sabato'], say: ['My sister is getting married on Saturday.', 'Mia sorella si sposa sabato.'] },
            luggage: ['A wedding dress in a garment bag, one suitcase', 'Un abito da sposa in una sacca, una valigia'],
            note: ["The dress is your sister's: the tailor is near your home. Ceremony: old lighthouse of Vello, Saturday 4 pm.", 'L\'abito è di tua sorella: la sarta è vicino a casa tua. Cerimonia: vecchio faro di Vello, sabato ore 16.'],
            docs: ['ret', 'invite'], proof: { purpose: 'invite', days: 'ret', stay: 'invite' },
            chain: {
                start: 'why',
                why: { q: ['Is that a wedding dress? Whose is it?', 'Quello è un abito da sposa? Di chi è?'], a: [
                    ['good', "My sister's. The tailor is near my home, so I'm bringing it.", 'Di mia sorella. La sarta è vicino a casa mia, quindi lo porto io.', 'where'],
                    ['wrong', "Mine. I'm the one getting married.", 'Mio. Mi sposo io.'],
                    ['odd', "Don't ask. Long story.", 'Non me lo chieda. Lunga storia.', 'where'],
                    ['vague', "A relative's.", 'Di una parente.', 'where'],
                ] },
                where: { q: ['Where is the wedding?', "Dov'è il matrimonio?"], doc: ['invite'], a: [
                    ['great', 'At the old lighthouse of Vello, Saturday at four.', 'Al vecchio faro di Vello, sabato alle quattro.'],
                    ['wrong', 'In a church in the capital, on Sunday.', 'In una chiesa della capitale, domenica.'],
                    ['vague', 'Somewhere by the sea.', 'Da qualche parte al mare.'],
                ] },
            },
        },
        {
            id: 'grandma', back: 6, city: 'vello', payer: 'family', name: 'Noa, 22', job: 'student', days: 3, stay: 'grandma', first: false,
            purpose: { card: ["Your grandmother's 90th birthday", 'I 90 anni di tua nonna'], say: ["It's my grandmother's 90th birthday.", 'Mia nonna compie 90 anni.'] },
            luggage: ['A HUGE suitcase for 3 days, full of presents', 'Una valigia ENORME per 3 giorni, piena di regali'],
            note: ['Inside: 14 presents, one from each relative.', 'Dentro: 14 regali, uno per ogni parente.'],
            docs: ['ret', 'letter'], proof: { purpose: 'letter', days: 'ret', stay: 'letter' },
            chain: {
                start: 'why',
                why: { q: ["That's a very big suitcase for three days. What's inside?", 'È una valigia molto grande per tre giorni. Cosa c\'è dentro?'], a: [
                    ['good', 'Presents for my grandmother, from the whole family.', 'Regali per mia nonna, da parte di tutta la famiglia.', 'many'],
                    ['vague', 'Clothes, mostly.', 'Vestiti, più che altro.', 'open'],
                    ['odd', 'I like to have everything with me.', 'Mi piace avere tutto con me.', 'open'],
                    ['wrong', "It's empty. I'm going shopping.", 'È vuota. Vado a fare shopping.'],
                ] },
                many: { q: ['How many presents?', 'Quanti regali?'], doc: ['letter'], a: [
                    ['great', 'Fourteen. Every relative sent one.', 'Quattordici. Ogni parente ne ha mandato uno.'],
                    ['wrong', 'Two or three.', 'Due o tre.'],
                    ['vague', 'Quite a lot.', 'Parecchi.'],
                ] },
                open: { q: ['Could you open it, please?', 'Può aprirla, per favore?'], doc: ['letter'], a: [
                    ['good', 'Of course. They are birthday presents for my grandmother.', 'Certo. Sono regali di compleanno per mia nonna.', 'many'],
                    ['odd', 'Do I have to?', 'Devo proprio?'],
                    ['vague', "It's just stuff.", 'È solo roba.', 'many'],
                ] },
            },
        },
        {
            id: 'interview', back: 2, city: 'lumen', name: 'Kim, 31', job: 'accounts', days: 2, stay: 'hostel', first: true,
            purpose: { card: ['Job interview at the Lumen Bay Aquarium, Tuesday', "Colloquio di lavoro all'Acquario di Lumen Bay, martedì"], say: ['I have a job interview at the aquarium on Tuesday.', "Ho un colloquio di lavoro all'acquario, martedì."] },
            luggage: ['A suit bag, a folder full of papers', 'Una sacca porta-abiti, una cartellina piena di fogli'],
            note: ['It is only a first interview: you fly home on Wednesday either way.', 'È solo un primo colloquio: torni a casa mercoledì comunque vada.'],
            docs: ['ret', 'booking', 'interview'], proof: { purpose: 'interview', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ["A suit and a folder. What's in the folder?", "Un completo e una cartellina. Cosa c'è nella cartellina?"], a: [
                    ['good', 'My CV and the letter from the aquarium.', "Il mio curriculum e la lettera dell'acquario.", 'hired'],
                    ['vague', 'Papers.', 'Fogli.', 'hired'],
                    ['odd', 'Top secret documents.', 'Documenti top secret.', 'secret'],
                    ['wrong', "My grandmother's recipes.", 'Le ricette di mia nonna.'],
                ] },
                hired: { q: ['If they like you, do you start working tomorrow?', 'Se va bene, comincia a lavorare domani?'], doc: ['interview'], a: [
                    ['great', "No, it's only a first interview. I fly home on Wednesday.", 'No, è solo un primo colloquio. Torno a casa mercoledì.'],
                    ['odd', "Yes, I'll start right away!", 'Sì, comincio subito!'],
                    ['vague', "We'll see what they say.", 'Vedremo cosa dicono.'],
                ] },
                secret: { q: ['Top secret? Please explain.', 'Top secret? Mi spieghi, per favore.'], a: [
                    ['good', "Sorry, a joke. It's my CV and the interview letter.", 'Scusi, era una battuta. Sono il curriculum e la lettera del colloquio.', 'hired'],
                    ['odd', "I can't. They're secret.", 'Non posso. Sono segreti.'],
                    ['vague', 'Nothing much.', 'Niente di che.', 'hired'],
                ] },
            },
        },
        {
            id: 'pastry', back: 4, city: 'lumen', name: 'Dani, 30', job: 'cook', days: 14, stay: 'residence', first: true,
            purpose: { card: ['Two-week pastry course', 'Corso di pasticceria di due settimane'], say: ["I'm taking a two-week pastry course.", 'Faccio un corso di pasticceria di due settimane.'] },
            luggage: ["A big wooden rolling pin, piping bags, a chef's jacket", 'Un grande mattarello di legno, sac à poche, una giacca da cuoco'],
            note: ['The course ends with an exam: a three-layer cake.', 'Il corso finisce con un esame: una torta a tre piani.'],
            docs: ['ret', 'school'], proof: { purpose: 'school', days: 'ret', stay: 'school' },
            chain: {
                start: 'why',
                why: { q: ['A rolling pin in your hand luggage? Why?', 'Un mattarello nel bagaglio a mano? Perché?'], a: [
                    ['good', "It's my own, for the pastry course. I work in a kitchen.", 'È il mio, per il corso di pasticceria. Lavoro in cucina.', 'exam'],
                    ['odd', 'Self-defence.', 'Per difesa personale.', 'calm'],
                    ['vague', 'You never know.', 'Non si sa mai.', 'exam'],
                    ['wrong', "I'm a professional drummer.", 'Faccio la batteria in una band, di mestiere.'],
                ] },
                exam: { q: ['And what do you have to bake at the end?', 'E cosa deve preparare alla fine?'], doc: ['school'], a: [
                    ['great', 'A three-layer cake, for the final exam.', "Una torta a tre piani, per l'esame finale."],
                    ['wrong', 'Bread. Just bread.', 'Pane. Solo pane.'],
                    ['vague', 'Something sweet.', 'Qualcosa di dolce.'],
                ] },
                calm: { q: ['Self-defence... with a rolling pin. Try again.', 'Difesa personale... con un mattarello. Riprovi.'], a: [
                    ['good', "Sorry! It's for my pastry course.", 'Scusi! È per il mio corso di pasticceria.', 'exam'],
                    ['odd', "It's a very serious rolling pin.", 'È un mattarello molto serio.'],
                    ['vague', 'For cooking, I suppose.', 'Per cucinare, suppongo.', 'exam'],
                ] },
            },
        },
        {
            id: 'pingpong', back: 0, city: 'ardesia', name: 'Charlie, 24', job: 'post', days: 4, stay: 'inn', first: false,
            purpose: { card: ['Amateur table-tennis tournament (doubles)', 'Torneo amatoriale di ping pong (doppio)'], say: ["I'm playing in an amateur table-tennis tournament.", 'Gioco in un torneo amatoriale di ping pong.'] },
            luggage: ['Six table-tennis bats, 200 balls', 'Sei racchette da ping pong, 200 palline'],
            note: ['You play doubles: half the bats are for your partner Teo, who arrives tomorrow.', 'Giochi il doppio: metà delle racchette sono per il tuo compagno Teo, che arriva domani.'],
            docs: ['ret', 'booking', 'tourney'], proof: { purpose: 'tourney', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ['Six bats and two hundred balls. For one person?', 'Sei racchette e duecento palline. Per una persona sola?'], a: [
                    ['good', 'Half are for my doubles partner, Teo.', 'Metà sono per il mio compagno di doppio, Teo.', 'partner'],
                    ['vague', 'I like having spares.', 'Mi piace avere i ricambi.', 'partner'],
                    ['odd', "I'm opening a shop.", 'Apro un negozio.', 'shop'],
                    ['wrong', "They're for a beach volleyball match.", 'Sono per una partita di beach volley.'],
                ] },
                partner: { q: ['And where is your partner now?', 'E il suo compagno dov\'è adesso?'], doc: ['tourney'], a: [
                    ['great', 'Teo arrives tomorrow. Both our names are on the entry form.', "Teo arriva domani. I nostri nomi sono tutti e due sul modulo d'iscrizione."],
                    ['vague', 'Around somewhere.', 'Da qualche parte.'],
                    ['odd', 'Partner? What partner?', 'Compagno? Quale compagno?'],
                ] },
                shop: { q: ['A shop? I thought you came for a tournament.', 'Un negozio? Pensavo fosse qui per un torneo.'], a: [
                    ['good', 'Sorry, I was joking. It is a tournament, I play doubles.', 'Scusi, scherzavo. È un torneo, gioco il doppio.', 'partner'],
                    ['odd', 'Both!', 'Tutte e due le cose!'],
                    ['vague', "It's complicated.", 'È complicato.'],
                ] },
            },
        },
        {
            id: 'hiking', back: 6, city: 'sela', name: 'Eli, 40', job: 'gardener', days: 7, stay: 'campsite', first: true,
            purpose: { card: ['A week hiking the Sela Trail', 'Una settimana di trekking sul Sentiero Sela'], say: ["I'm hiking the Sela Trail for a week.", 'Percorro il Sentiero Sela a piedi, per una settimana.'] },
            luggage: ['A tent, walking poles, a big paper map', 'Una tenda, bastoncini da trekking, una grande mappa di carta'],
            note: ['Pinewood campsite the first and last night, mountain huts in between.', 'Campeggio Pineta la prima e l\'ultima notte, rifugi in mezzo.'],
            docs: ['ret', 'booking', 'map'], proof: { purpose: 'map', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ['A tent and poles. Where will you put up the tent?', 'Una tenda e dei bastoncini. Dove pianterà la tenda?'], a: [
                    ['good', 'At the Pinewood campsite, the first and last night.', "Al campeggio Pineta, la prima e l'ultima notte.", 'between'],
                    ['odd', 'Wherever I like. Maybe a park in the city.', 'Dove mi pare. Magari in un parco in città.', 'rules'],
                    ['vague', 'Somewhere nice.', 'Da qualche parte di bello.', 'between'],
                    ['wrong', "I don't have a tent.", 'Non ho una tenda.'],
                ] },
                between: { q: ['And the nights in between?', 'E le notti in mezzo?'], doc: ['map'], a: [
                    ['great', 'In mountain huts along the trail. My route is on the map.', 'Nei rifugi lungo il sentiero. Il percorso è sulla mappa.'],
                    ['vague', "I'll improvise.", 'Improvviserò.'],
                    ['odd', 'Under the stars, anywhere.', 'Sotto le stelle, ovunque.'],
                ] },
                rules: { q: ['Camping in city parks is not allowed here. So?', 'Qui non si campeggia nei parchi in città. Quindi?'], a: [
                    ['good', 'Then the Pinewood campsite, where I booked.', 'Allora al campeggio Pineta, dove ho prenotato.', 'between'],
                    ['odd', 'Nobody will notice.', 'Nessuno se ne accorgerà.'],
                    ['vague', "I'll think about it.", 'Ci penserò.', 'between'],
                ] },
            },
        },
        {
            id: 'bike', back: 6, city: 'ardesia', name: 'Jules, 45', job: 'mechanic', days: 2, stay: 'friend', first: false,
            purpose: { card: ['Buying a 1975 racing bike from a collector', 'Comprare una bici da corsa del 1975 da un collezionista'], say: ["I'm buying a vintage racing bike from a collector.", "Compro una bici da corsa d'epoca da un collezionista."] },
            luggage: ['2,000 lumens in cash (declared), an empty bike bag', '2.000 lumen in contanti (dichiarati), una sacca vuota per bici'],
            note: ['The seller, Oren, only takes cash. You met on a bike forum.', 'Il venditore, Oren, accetta solo contanti. Vi siete conosciuti su un forum di bici.'],
            docs: ['ret', 'cashform', 'chat'], proof: { purpose: 'chat', days: 'ret', declare: 'cashform' },
            declare: ["Yes: 2,000 lumens in cash. It's on the form.", 'Sì: 2.000 lumen in contanti. È sul modulo.'],
            chain: {
                start: 'why',
                why: { q: ['Two thousand in cash and an empty bag. Please explain.', 'Duemila in contanti e una sacca vuota. Mi spieghi, per favore.'], a: [
                    ['good', 'The bike seller only takes cash. The bag is for the bike.', 'Il venditore della bici accetta solo contanti. La sacca è per la bici.', 'who'],
                    ['odd', "I don't trust banks.", 'Non mi fido delle banche.', 'who'],
                    ['vague', 'Shopping.', 'Shopping.', 'who'],
                    ['wrong', 'What cash?', 'Quali contanti?'],
                ] },
                who: { q: ['How do you know this seller?', 'Come conosce questo venditore?'], doc: ['chat'], a: [
                    ['great', "From a bike forum. We've been writing for a month.", 'Da un forum di bici. Ci scriviamo da un mese.'],
                    ['odd', 'A friend of a friend of a friend.', 'Un amico di un amico di un amico.'],
                    ['vague', 'From the internet.', 'Da internet.'],
                ] },
            },
        },
        {
            id: 'birds', back: 6, city: 'ombra', name: 'Sam, 52', job: 'library', days: 5, stay: 'lodge', first: false,
            purpose: { card: ['Birdwatching festival at Lake Ombra', 'Festival del birdwatching al lago Ombra'], say: ["I'm going to the birdwatching festival at Lake Ombra.", 'Vado al festival del birdwatching al lago Ombra.'] },
            luggage: ['A camera with a very long lens, a notebook of bird drawings', 'Una macchina fotografica con un obiettivo lunghissimo, un quaderno di disegni di uccelli'],
            note: ['You hope to photograph the rare blue heron on the dawn walk, Friday.', "Speri di fotografare il raro airone blu alla passeggiata all'alba di venerdì."],
            docs: ['ret', 'booking', 'festival'], proof: { purpose: 'festival', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ["That's a very long lens. What will you photograph?", 'È un obiettivo molto lungo. Cosa fotograferà?'], a: [
                    ['good', 'Birds! I hope to see the blue heron.', "Uccelli! Spero di vedere l'airone blu.", 'heron'],
                    ['odd', 'People, from far away.', 'Le persone, da lontano.', 'people'],
                    ['vague', 'Nature, I guess.', 'La natura, credo.', 'heron'],
                    ['wrong', "Nothing, it's not mine.", 'Niente, non è mia.'],
                ] },
                heron: { q: ['Where do you expect to see it?', 'Dove pensa di vederlo?'], doc: ['festival'], a: [
                    ['great', 'At Lake Ombra, on the festival dawn walk on Friday.', "Al lago Ombra, alla passeggiata all'alba del festival, venerdì."],
                    ['vague', 'Near some water.', "Vicino all'acqua."],
                    ['wrong', 'At the zoo.', 'Allo zoo.'],
                ] },
                people: { q: ['People, from far away? That sounds... odd.', 'Le persone, da lontano? Suona... strano.'], a: [
                    ['good', "Sorry, I meant birds! I'm here for the birdwatching festival.", 'Scusi, intendevo uccelli! Sono qui per il festival del birdwatching.', 'heron'],
                    ['odd', 'Only interesting people.', 'Solo le persone interessanti.'],
                    ['vague', 'Whatever moves.', 'Qualunque cosa si muova.'],
                ] },
            },
        },
        {
            id: 'chess', back: 0, city: 'lumen', name: 'Max, 63', job: 'vet', days: 6, stay: 'hostel', first: false,
            purpose: { card: ['Lumen Bay Open chess tournament', 'Torneo open di scacchi di Lumen Bay'], say: ["I'm playing in the Lumen Bay Open chess tournament.", 'Gioco nel torneo open di scacchi di Lumen Bay.'] },
            luggage: ['Three chess clocks, a wooden board, a cat-shaped cushion', 'Tre orologi da scacchi, una scacchiera di legno, un cuscino a forma di gatto'],
            note: ['On Sunday you give a free chess class to children, for the club. The cushion is your lucky charm.', 'Domenica tieni una lezione gratuita di scacchi ai bambini, per il circolo. Il cuscino è il tuo portafortuna.'],
            docs: ['ret', 'booking', 'chess'], proof: { purpose: 'chess', days: 'ret', stay: 'booking' },
            chain: {
                start: 'why',
                why: { q: ['Three chess clocks? Why so many?', 'Tre orologi da scacchi? Perché così tanti?'], a: [
                    ['good', "One for my games, two for a children's class on Sunday.", 'Uno per le mie partite, due per una lezione ai bambini domenica.', 'club'],
                    ['vague', 'Spares.', 'Di riserva.', 'club'],
                    ['odd', 'Time is precious.', 'Il tempo è prezioso.', 'club'],
                    ['wrong', "They're kitchen timers.", 'Sono timer da cucina.'],
                ] },
                club: { q: ['Who organises that class?', 'Chi organizza la lezione?'], doc: ['chess'], a: [
                    ['great', "The tournament's chess club. It's free.", 'Il circolo del torneo. È gratuita.', 'cushion'],
                    ['odd', 'Nobody. I just show up and teach.', 'Nessuno. Mi presento e insegno.', 'cushion'],
                    ['vague', 'Some people.', 'Delle persone.', 'cushion'],
                ] },
                cushion: { q: ['Last thing: why a cat-shaped cushion?', 'Ultima cosa: perché un cuscino a forma di gatto?'], a: [
                    ['good', "It's my lucky charm. I use it at every tournament.", 'È il mio portafortuna. Lo uso a ogni torneo.'],
                    ['odd', "It's not a cushion.", 'Non è un cuscino.'],
                    ['vague', 'Comfort.', 'Comodità.'],
                ] },
            },
        },
        {
            id: 'eclipse', back: 1, city: 'sela', name: 'Ari, 38', job: 'teacher', days: 4, stay: 'observatory', first: true,
            purpose: { card: ["Monday's total solar eclipse, from Mount Sela", "L'eclissi totale di sole di lunedì, dal monte Sela"], say: ["I'm here to watch Monday's solar eclipse.", "Sono qui per vedere l'eclissi di sole di lunedì."] },
            luggage: ['A telescope with a sun filter, a tripod, a laptop', 'Un telescopio con filtro solare, un treppiede, un portatile'],
            note: ['Your class follows the eclipse live from school, through your telescope and laptop.', 'La tua classe segue l\'eclissi in diretta da scuola, col tuo telescopio e il portatile.'],
            docs: ['ret', 'pass'], proof: { purpose: 'pass', days: 'ret', stay: 'pass' },
            chain: {
                start: 'why',
                why: { q: ['A telescope. What are you going to look at?', 'Un telescopio. Cosa vuole guardare?'], a: [
                    ['good', "Monday's eclipse, with a proper sun filter.", "L'eclissi di lunedì, con un filtro solare apposta.", 'where'],
                    ['odd', 'My neighbours. Just kidding!', 'I miei vicini. Scherzo!', 'where'],
                    ['vague', 'The sky.', 'Il cielo.', 'where'],
                    ['wrong', "It's a lamp.", 'È una lampada.'],
                ] },
                where: { q: ['Where will you watch it from?', 'Da dove la guarderà?'], doc: ['pass'], a: [
                    ['great', 'From the observatory on Mount Sela. I have a guest pass.', "Dall'osservatorio del monte Sela. Ho un pass ospite."],
                    ['vague', 'Somewhere high up.', 'Da qualche parte in alto.', 'laptop'],
                    ['wrong', 'From the beach.', 'Dalla spiaggia.'],
                ] },
                laptop: { q: ['And a laptop. On a mountain?', 'E un portatile. In montagna?'], a: [
                    ['good', 'My class at school watches the eclipse live through my telescope.', "La mia classe a scuola guarda l'eclissi in diretta dal mio telescopio."],
                    ['vague', 'For emails.', 'Per le email.'],
                    ['odd', 'For video games, obviously.', 'Per i videogiochi, ovvio.'],
                ] },
            },
        },
    ];
    // the questions every traveller gets; vague and odd answers that fit any card
    const GENERIC = {
        purpose: { q: ['What is the purpose of your visit?', 'Qual è lo scopo della sua visita?'],
            vague: ['Oh, you know... a bit of everything.', 'Mah, un po\' di tutto.'], odd: ['Why do you want to know?', 'Perché vuole saperlo?'] },
        stay: { q: ['Where will you be staying?', 'Dove alloggerà?'], vague: ['Somewhere in the centre.', 'Da qualche parte in centro.'], odd: ["I'd rather not say.", 'Preferisco non dirlo.'] },
        days: { q: ['How long are you staying in Lumeria?', 'Quanto tempo resterà in Lumeria?'], vague: ['A while.', 'Un po\'.'], odd: ['Maybe forever, who knows?', 'Magari per sempre, chissà?'], say: ['{n} days.', '{n} giorni.'] },
        job: { q: ['What do you do for a living?', 'Che lavoro fa?'], vague: ['This and that.', 'Un po\' di questo, un po\' di quello.'], odd: ['Is this a job interview?', 'È un colloquio di lavoro?'] },
        before: { q: ['Is this your first time in Lumeria?', 'È la sua prima volta in Lumeria?'], vague: ["I don't remember.", 'Non mi ricordo.'], odd: ['Why, do you have a file on me?', 'Perché, ha un fascicolo su di me?'],
            yes: ["Yes, it's my first time.", 'Sì, è la mia prima volta.'], no: ['No, I came once, two years ago.', 'No, la prima volta è stata due anni fa.'] },
        payer: { q: ['Who is paying for the trip?', 'Chi paga il viaggio?'], vague: ["It's all sorted, don't worry.", 'È tutto a posto, non si preoccupi.'], odd: ["I'll win at cards.", 'Vincerò a carte.'] },
        hotel: { q: ["What's the name of the place you're staying at?", 'Come si chiama il posto dove alloggia?'], say: ["It's called {name}.", 'Si chiama {name}.'],
            vague: ['The one with the blue sign.', "Quello con l'insegna blu."], odd: ['Does it matter? They all look the same.', 'Importa? Sono tutti uguali.'] },
        back: { q: ['Which day do you fly back?', 'Che giorno riparte?'], say: ['On {d}.', 'Riparto {d}.'], vague: ['Some day next week.', 'Un giorno della settimana prossima.'], odd: ['Whenever I feel like it.', 'Quando mi va.'] },
        xray: { q: ['Let me put your bag through the X-ray... I see {x}. What is that?', 'Passiamo la borsa ai raggi X... Vedo {x}. Che cos\'è?'] },
        chat: { curt: ['Can we just get on with it?', 'Possiamo andare avanti?'], odd: ['I never talk about that. It is classified.', 'Non parlo mai di queste cose. Riservato.'] },
        declare: { q: ['Anything to declare?', 'Ha qualcosa da dichiarare?'], nothing: ['No, nothing to declare.', 'No, niente da dichiarare.'], fake: ['Just 10,000 lumens in my socks.', 'Solo 10.000 lumen nei calzini.'],
            vague: ['Nothing important, I think.', 'Niente di importante, credo.'], odd: ['Define "declare".', 'Cosa intende con "dichiarare"?'] },
        recap: { days: ['Sorry, remind me: how many days are you staying?', 'Scusi, mi ricorda: quanti giorni si ferma?'], stay: ['Remind me, where are you sleeping tonight?', 'Mi ricorda dove dorme stanotte?'],
            job: ['And what was your job again?', 'E qual era il suo lavoro, di nuovo?'], back: ['Remind me: which day was your flight back?', 'Mi ricorda che giorno riparte?'], vague: ['Like I said before.', 'Come ho detto prima.'] },
        show: ['Here, look.', 'Ecco, guardi.'],
        silence: ['...', '...'],
    };
    const REACT = {
        great: [['That is very clear, thank you.', 'Chiarissimo, grazie.'], ['Perfect, that helps.', 'Perfetto, così mi aiuta.']],
        good: [['Mm-hm.', 'Mm-mm.'], ['Good.', 'Bene.'], ['I see.', 'Capisco.'], ['Thank you.', 'Grazie.']],
        doc: [['Ah, it is all written here. Thank you.', 'Ah, è tutto scritto qui. Grazie.'], ['Good, that answers my question.', 'Bene, questo risponde alla mia domanda.']],
        vague: [["That's a bit vague.", 'È un po\' vago.'], ['Could you be more precise?', 'Può spiegarsi meglio?']],
        odd: [["Interesting... I'm writing that down.", 'Interessante... me lo segno.'], ['Hmm. Why so mysterious?', 'Mmh. Perché tanto mistero?']],
        wrong: [["That doesn't match your papers.", 'Non corrisponde ai suoi documenti.'], ["That's not what I see here.", 'Non è quello che vedo qui.']],
        contra: [['Earlier you told me something different.', 'Prima mi ha detto un\'altra cosa.']],
        baddoc: [['Why are you showing me this?', 'Perché mi mostra questo?'], ["That doesn't answer my question.", 'Questo non risponde alla mia domanda.']],
        timeout: [["Hello? I'm waiting for an answer.", 'Pronto? Aspetto una risposta.']],
        bluffok: [['Hm. Fine, if you say so.', 'Mmh. Va bene, se lo dice lei.'], ['Oh. Okay then!', 'Ah. Va bene allora!']],
        caught: [['Really? Your own papers say otherwise.', 'Davvero? I suoi documenti dicono altro.'], ['I can see it on the screen. Try the truth next time.', 'Lo vedo sullo schermo. La prossima volta provi con la verità.']],
        stale: [['This paper says something different!', 'Questo foglio dice un\'altra cosa!']],
        admitted: ['Welcome to Lumeria! Enjoy your stay.', 'Lumeria le dà il benvenuto! Buon soggiorno.'],
        denied: ['Please follow my colleague to the inspection room.', 'Segua il mio collega nella sala dei controlli, per favore.'],
    };
    // ---- generated travellers: a card is purpose × luggage × stay × job × length × payer × quirks (+ sometimes a problem) ----
    const WEEKDAYS = [['Monday', 'lunedì'], ['Tuesday', 'martedì'], ['Wednesday', 'mercoledì'], ['Thursday', 'giovedì'], ['Friday', 'venerdì'], ['Saturday', 'sabato'], ['Sunday', 'domenica']];
    // airports of Lumeria: the colour of their passport stamp
    const CITIES = {
        lumen: { name: ['Lumen Bay', 'Lumen Bay'], color: '#2fb8c4' },
        vello: { name: ['Vello', 'Vello'], color: '#e0703a' },
        sela: { name: ['Mount Sela', 'Monte Sela'], color: '#9b86f0' },
        ombra: { name: ['Lake Ombra', 'Lago Ombra'], color: '#47c06a' },
        ardesia: { name: ['Ardesia', 'Ardesia'], color: '#e2bd3c' },
    };
    const NAMES = ['Alex', 'Robin', 'Sasha', 'Noa', 'Kim', 'Dani', 'Charlie', 'Eli', 'Jules', 'Sam', 'Max', 'Ari', 'Lou', 'Remy', 'Toni', 'Nico', 'Gabi', 'Pat', 'Mika', 'Billie', 'Andrea', 'Fran'];
    const GEN_STAYS = ['hotel', 'hostel', 'inn', 'flat', 'friend', 'cousin'];
    const GEN_DAYS = [2, 3, 4, 5, 6, 7, 10];
    // why you travel: the card line, what you say, the document that proves it ({city} = the airport you land at)
    const PURPOSES = {
        museums: { card: ['A week of museums in {city}', 'Una settimana di musei a {city}'], say: ['I want to see the museums of {city}.', 'Voglio vedere i musei di {city}.'], doc: 'museum' },
        language: { card: ['A beginners\' course in Lumerian', 'Un corso base di lumerese'], say: ["I'm taking a beginners' course in Lumerian.", 'Faccio un corso base di lumerese.'], doc: 'course' },
        party: { card: ["An old school friend's housewarming party", 'La festa per la casa nuova di un compagno di scuola'], say: ["An old school friend has a new house, and there's a party.", 'Un vecchio compagno di scuola ha casa nuova e fa una festa.'], doc: 'party' },
        food: { card: ['The street-food festival of {city}', 'Il festival del cibo di strada di {city}'], say: ["I'm here for the street-food festival.", 'Sono qui per il festival del cibo di strada.'], doc: 'wristband' },
        marathon: { card: ['Cheering for your cousin at the {city} marathon', 'Fare il tifo per tuo cugino alla maratona di {city}'], say: ['My cousin runs the marathon, and I am the official cheering team.', 'Mio cugino corre la maratona e io sono la tifoseria ufficiale.'], doc: 'supporter' },
        choir: { card: ['Singing at the {city} choir festival', 'Cantare al festival dei cori di {city}'], say: ['I sing in a choir, and we perform at the festival.', 'Canto in un coro e ci esibiamo al festival.'], doc: 'programme' },
        puzzle: { card: ['The national jigsaw puzzle championship', 'Il campionato nazionale di puzzle'], say: ["I'm competing in the jigsaw puzzle championship.", 'Partecipo al campionato nazionale di puzzle.'], doc: 'puzzle' },
        kites: { card: ['The kite festival on the hills of {city}', 'Il festival degli aquiloni sulle colline di {city}'], say: ["I'm flying kites at the kite festival.", 'Faccio volare aquiloni al festival degli aquiloni.'], doc: 'kitepass' },
    };
    // an unusual item: the card line, the hint, how it looks on the X-ray, the officer's question and the four kinds of answer
    const LUGGAGE = {
        ducks: { card: ['40 rubber ducks', '40 paperelle di gomma'], note: ['The ducks are for a charity duck race on the river.', 'Le paperelle sono per una corsa di beneficenza sul fiume.'], xray: ['forty little duck shapes', 'quaranta sagome di papera'],
            q: ['Forty rubber ducks. Can you explain?', 'Quaranta paperelle di gomma. Mi spiega?'], good: ['They are for a charity duck race on the river.', 'Sono per una corsa di paperelle di beneficenza sul fiume.'],
            vague: ['I like ducks.', 'Mi piacciono le papere.'], odd: ["They're watching you.", 'La stanno osservando.'], wrong: ['Ducks? Those are socks.', 'Paperelle? Sono calzini.'] },
        starter: { card: ['A jar of sourdough starter called Gino', 'Un barattolo di lievito madre di nome Gino'], note: ['Gino is for a friend who bakes: theirs stopped bubbling.', 'Gino è per un amico fornaio: il suo lievito ha smesso di fare le bolle.'], xray: ['a jar with something bubbly inside', 'un barattolo con dentro qualcosa che fa le bolle'],
            q: ['What is in this bubbly jar?', "Cosa c'è in questo barattolo che fa le bolle?"], good: ["Sourdough starter for a friend who bakes. It's called Gino.", 'Lievito madre per un amico fornaio. Si chiama Gino.'],
            vague: ['Something for cooking.', 'Una cosa per cucinare.'], odd: ['A pet. Please be gentle with him.', 'Un animaletto. Lo tratti con delicatezza.'], wrong: ['Just water.', 'Solo acqua.'] },
        accordion: { card: ['An accordion', 'Una fisarmonica'], note: ['You practise every evening, even on holiday.', 'Ti eserciti ogni sera, anche in vacanza.'], xray: ['a box full of tiny metal reeds', 'una scatola piena di lamelle di metallo'],
            q: ['Is that an accordion? On holiday?', 'Quella è una fisarmonica? In vacanza?'], good: ['Yes, I practise every evening, even on holiday.', 'Sì, mi esercito ogni sera, anche in vacanza.'],
            vague: ['It goes everywhere with me.', 'Viene ovunque con me.'], odd: ['To play under windows at night.', 'Per suonare sotto le finestre di notte.'], wrong: ["It's a vacuum cleaner.", "È un'aspirapolvere."] },
        gnome: { card: ['A garden gnome in a scarf', 'Un nano da giardino con la sciarpa'], note: ['The gnome is a present for your aunt, who collects them.', 'Il nano è un regalo per tua zia, che li colleziona.'], xray: ['a little figure with a pointy hat', 'una figurina col cappello a punta'],
            q: ['Why are you travelling with a garden gnome?', 'Perché viaggia con un nano da giardino?'], good: ['It is a present for my aunt. She collects them.', 'È un regalo per mia zia. Li colleziona.'],
            vague: ["It's a long story.", 'È una lunga storia.'], odd: ['He travels with me, not the other way round.', 'È lui che viaggia con me, non il contrario.'], wrong: ['That is a lamp.', 'Quella è una lampada.'] },
        skates: { card: ['Roller skates and knee pads', 'Pattini a rotelle e ginocchiere'], note: ['You skate in the city park every morning, rain or shine.', 'Pattini nel parco cittadino ogni mattina, con ogni tempo.'], xray: ['eight little wheels', 'otto rotelline'],
            q: ['Roller skates. Planning to skate here?', 'Pattini a rotelle. Pensa di pattinare qui?'], good: ['Yes, in the city park every morning. Hence the knee pads.', 'Sì, nel parco ogni mattina. Per questo le ginocchiere.'],
            vague: ['Maybe.', 'Forse.'], odd: ['Only in the airport corridors.', "Solo nei corridoi dell'aeroporto."], wrong: ["I've never skated in my life.", 'Non ho mai pattinato in vita mia.'] },
        typewriter: { card: ['An old typewriter', 'Una vecchia macchina da scrivere'], note: ['You type a postcard for everyone you meet.', 'Scrivi una cartolina a ogni persona che incontri.'], xray: ['a heavy box full of keys and levers', 'una scatola pesante piena di tasti e leve'],
            q: ['A typewriter? Nobody uses those any more.', 'Una macchina da scrivere? Non la usa più nessuno.'], good: ['I do! I type a postcard for everyone I meet.', 'Io sì! Scrivo una cartolina a ogni persona che incontro.'],
            vague: ['It is a hobby.', 'È un hobby.'], odd: ['For my secret novel. Very secret.', 'Per il mio romanzo segreto. Molto segreto.'], wrong: ['It is a laptop.', 'È un portatile.'] },
        hats: { card: ['Seven hats in a round box', 'Sette cappelli in una cappelliera'], note: ['One hat for each day: your holiday tradition.', 'Un cappello per ogni giorno: la tua tradizione in vacanza.'], xray: ['seven round shapes in a stack', 'sette forme rotonde impilate'],
            q: ['Seven hats. For one head?', 'Sette cappelli. Per una testa sola?'], good: ['One for each day. It is my holiday tradition.', 'Uno per ogni giorno. È la mia tradizione in vacanza.'],
            vague: ['The weather changes.', 'Il tempo cambia.'], odd: ['Disguises. Just kidding!', 'Travestimenti. Scherzo!'], wrong: ['I only have one hat.', 'Ho un cappello solo.'] },
    };
    // who pays: the card line, the answer, the document that proves it (if any)
    const PAYERS = {
        self: { card: ['You, from your savings', 'Tu, coi tuoi risparmi'], say: ['I do, with my own savings.', 'Io, coi miei risparmi.'] },
        work: { card: ['Your employer (it is partly for work)', 'Il tuo datore di lavoro (è anche per lavoro)'], say: ['My employer: it is partly a work trip.', 'Il mio datore di lavoro: è anche un viaggio di lavoro.'], doc: 'worklet' },
        family: { card: ['Your family: a birthday present', 'La tua famiglia: un regalo di compleanno'], say: ['My family. It is a birthday present.', 'La mia famiglia. È un regalo di compleanno.'] },
        prize: { card: ['Nobody: you won it in a radio quiz', 'Nessuno: l\'hai vinto a un quiz alla radio'], say: ['Nobody! I won the trip in a radio quiz.', 'Nessuno! Ho vinto il viaggio a un quiz alla radio.'], doc: 'prize' },
    };
    // something you have to declare (a "declare" problem)
    const DECLARABLE = [
        ['three jars of mountain honey', 'tre barattoli di miele di montagna'],
        ['a whole wheel of cheese', 'una forma intera di formaggio'],
        ['a bag of flower bulbs', 'un sacchetto di bulbi di fiori'],
    ];
    // a card with a real problem: the honest answer + the right document save you; bluffing works only on some officers.
    // topics = the questions it is about, fix = the document that explains it, stale = the document that now says the wrong thing
    const PROBLEMS = {
        ticket: { topics: ['back'], fix: 'airmail', stale: 'ret',
            note: ['Your paper ticket still says {old}: the airline moved your flight back to {back}. Their email is in your pocket.', 'Il biglietto di carta dice ancora {old}: la compagnia ha spostato il ritorno a {back}. La loro email è in tasca.'],
            honest: ['On {back}. My paper ticket still says {old}, but the airline moved the flight: I have their email.', 'Riparto {back}. Il biglietto dice ancora {old}, ma la compagnia ha spostato il volo: ho la loro email.'],
            bluff: ['On {old}, like it says on my ticket.', 'Riparto {old}, come dice il biglietto.'] },
        night: { topics: ['stay', 'hotel'], fix: 'hotelmail', stale: 'booking',
            note: ['By mistake your printed booking starts tomorrow night; the hotel fixed it by email (it is in your pocket).', 'Per errore la prenotazione stampata parte da domani sera; l\'albergo l\'ha corretta per email (è in tasca).'],
            honest: ['{name}. The printout shows the wrong night, but they fixed it: here is their email.', '{name}. Sulla stampa c\'è la notte sbagliata, ma l\'hanno corretta: ecco la loro email.'],
            bluff: ['{name}. Everything is in order.', '{name}. È tutto in regola.'] },
        declare: { topics: ['declare'], fix: 'declform',
            note: ['You carry {item}: it must be declared. The form is in your pocket.', 'Porti {item}: va dichiarato. Il modulo è in tasca.'],
            honest: ['Yes: {item}. I filled in the form.', 'Sì: {item}. Ho compilato il modulo.'],
            bluff: ['No, nothing at all.', 'No, niente di niente.'] },
    };
    // the chatty officer's small talk: a friendly answer helps
    const SMALLTALK = [
        { q: ['Between us: is it raining where you come from too?', 'Detto tra noi: piove anche da dove viene?'], good: ['A little! I brought an umbrella. Is it always this sunny here?', "Un po'! Ho portato l'ombrello. Qui c'è sempre questo sole?"] },
        { q: ['Have you tried our famous lemon pastries yet?', 'Ha già assaggiato le nostre famose paste al limone?'], good: ['Not yet, they are first on my list. Is there a bakery you like?', 'Non ancora, sono le prime della lista. Ha un forno da consigliare?'] },
        { q: ['Did you see the big lighthouse from the plane?', "Ha visto il grande faro dall'aereo?"], good: ['Yes, from the window! It looked like a giant candle.', 'Sì, dal finestrino! Sembrava una candela gigante.'] },
        { q: ['Do you play any sport? I do pétanque on Sundays.', 'Fa qualche sport? Io la domenica gioco a bocce.'], good: ['A bit of swimming. Pétanque sounds fun, I should try it!', 'Un po\' di nuoto. Le bocce sono divertenti, dovrei provare!'] },
    ];
    // the officers. mult = how much a kind of bad answer weighs; bluff = chance a bluff gets through; chat = adds small talk;
    // impatient = long answers and slow replies cost a little; react = their own lines (else REACT)
    const OFFICERS = {
        strict: { name: ['Officer Vey', 'Agente Vey'], tag: ['strict', 'inflessibile'], mult: { vague: 1.5, odd: 1.25 }, bluff: 0,
            hello: ['Passport. Clear answers, please.', 'Passaporto. Risposte chiare, prego.'],
            react: { vague: [['Vague answers do not work at this desk.', 'A questo banco le risposte vaghe non funzionano.'], ['Precisely, please.', 'Con precisione, prego.']], good: [['Noted.', 'Annotato.'], ['Correct.', 'Corretto.']] } },
        chatty: { name: ['Officer Pim', 'Agente Pim'], tag: ['chatty', 'loquace'], mult: {}, bluff: 0.5, chat: true,
            hello: ['Hello hello! {city} welcomes you! Passport, please, and tell me everything.', 'Buongiorno! {city} le dà il benvenuto! Passaporto, prego, e mi racconti tutto.'],
            react: { good: [['Lovely!', 'Che bello!'], ['Oh, how nice.', 'Oh, che carino.']], vague: [['Oh come on, tell me more!', 'Eh dai, mi racconti di più!']] } },
        tired: { name: ['Officer Oddo', 'Agente Oddo'], tag: ['end of a long shift', 'a fine turno'], mult: {}, bluff: 0.5, impatient: true,
            hello: ['*yawn* ...Passport. Short answers, please.', '*sbadiglio* ...Passaporto. Risposte brevi, per favore.'],
            react: { long: [['Shorter, please. My shift ends in five minutes.', 'Più breve, per favore. Il mio turno finisce tra cinque minuti.']], slow: [['Come on, come on...', 'Su, su...']], good: [['Mm.', 'Mm.'], ['Fine.', 'Va bene.']] } },
        rookie: { name: ['Officer Nell', 'Agente Nell'], tag: ['first day on the job', 'al primo giorno'], mult: { odd: 0.75, wrong: 0.75 }, bluff: 1,
            hello: ['Hi! I mean... good morning. Passport, please! Did I say that right?', 'Ciao! Cioè... buongiorno. Passaporto, prego! Detto bene?'],
            react: { good: [['Great, thanks! I mean... noted.', 'Ottimo, grazie! Cioè... annotato.']], odd: [['Oh. Um. Is that allowed? Let me check the manual.', 'Oh. Ehm. Si può? Controllo il manuale.']] } },
    };
    Object.assign(DOCS, {
        museum: { name: ['Museum pass', 'Pass dei musei'], body: ['{city} museum pass · 12 museums · valid all week', 'Pass dei musei di {city} · 12 musei · valido tutta la settimana'] },
        course: { name: ['Course letter', 'Lettera del corso'], body: ['{city} Language School: Lumerian for beginners, lessons every morning', 'Scuola di lingue di {city}: lumerese per principianti, lezioni ogni mattina'] },
        party: { name: ['Party invitation', 'Invito alla festa'], body: ['"New house, new party! Saturday from 7. Bring snacks. - Pio"', '"Casa nuova, festa nuova! Sabato dalle 19. Porta gli stuzzichini. - Pio"'] },
        wristband: { name: ['Festival wristband', 'Braccialetto del festival'], body: ['{city} STREET FOOD · 3-day wristband · 10 tasting tokens', 'STREET FOOD {city} · braccialetto 3 giorni · 10 gettoni assaggio'] },
        supporter: { name: ['Supporter pass', 'Pass tifosi'], body: ['{city} Marathon · SUPPORTER · finish-line stand B', 'Maratona di {city} · TIFOSO · tribuna B al traguardo'] },
        programme: { name: ['Festival programme', 'Programma del festival'], body: ['{city} choir festival · your choir sings on Sunday at 11', 'Festival dei cori di {city} · il tuo coro canta domenica alle 11'] },
        puzzle: { name: ['Championship entry', 'Iscrizione al campionato'], body: ['Jigsaw championship · 1,000 pieces in 3 hours · table 42', 'Campionato di puzzle · 1.000 pezzi in 3 ore · tavolo 42'] },
        kitepass: { name: ['Kite festival pass', 'Pass degli aquiloni'], body: ['{city} Kite Festival · flyer pass · big launch on Saturday at 10', 'Festival degli aquiloni di {city} · pass pilota · grande lancio sabato alle 10'] },
        worklet: { name: ['Letter from work', 'Lettera del lavoro'], body: ['"We pay for your trip; please visit our partner shop on Monday. - Your manager"', '"Paghiamo noi il viaggio; lunedì passa dal negozio nostro partner. - La direzione"'] },
        prize: { name: ['Prize letter', 'Lettera del premio'], body: ['Radio Lumen quiz: congratulations, you won a trip to {city}!', 'Quiz di Radio Lumen: complimenti, hai vinto un viaggio a {city}!'] },
        airmail: { name: ['Airline email', 'Email della compagnia'], body: ['LUMEN AIR: your flight back has moved to {back}. Sorry for the change!', 'LUMEN AIR: il tuo volo di ritorno è spostato a {back}. Ci scusiamo per il cambio!'] },
        hotelmail: { name: ['Hotel email', "Email dell'albergo"], body: ['{name}: "Sorry about the date! Your room is ready from tonight, {days} nights."', '{name}: "Scusi per la data! La camera è pronta da stasera, {days} notti."'] },
        declform: { name: ['Declaration form', 'Modulo di dichiarazione'], body: ['Declared: {item}. Signed and stamped at check-in.', 'Dichiarato: {item}. Firmato e timbrato al check-in.'] },
    });
    // what the faulty document says on a problem card
    const STALE = {
        ret: ['LUMEN AIR · flight back {old} · seat 14C', 'LUMEN AIR · volo di ritorno {old} · posto 14C'],
        booking: ['Booking: {stay} · from TOMORROW night · {days} nights', 'Prenotazione: {stay} · da DOMANI sera · {days} notti'],
    };
    const data = { STAYS, JOBS, DOCS, SCENARIOS, GENERIC, REACT, WEEKDAYS, CITIES, NAMES, GEN_STAYS, GEN_DAYS, PURPOSES, LUGGAGE, PAYERS, DECLARABLE, PROBLEMS, SMALLTALK, OFFICERS, STALE };
    if (typeof module !== 'undefined' && module.exports) { module.exports = data; return; }
    root.DoganaData = data;
})(typeof window !== 'undefined' ? window : globalThis);
