// js/phishing-data.js — the messages of "Phish or not?" (pages/phishing.html). Every brand, company, person, number and domain here
// is INVENTED: domains end in the reserved .example / .test, phone numbers are in the +44 7700 900xxx range kept for fiction.
// The answer (phish) is in here on purpose: a solo learning game, nothing is scored on the server.
// Fields: id, level easy|hard, kind email|sms|chat, phish, tags (clue ids, see TAGS in phishing.js), from (string or {it,en}),
// addr (e-mail address or number), app (chat app name), attach (file name, string or {it,en}), qr (the URL in the QR code),
// it/en: {ctx (the situation, optional), subj (e-mail only), body: [paragraphs], why, clues: [..]}.
// In body, [[text|https://target]] is a link whose real target is revealed on hover/long-press; [[https://x]] shows its own target.
(function (root) {
    'use strict';
    const SCENARIOS = [
        // ---------- easy, phishing ----------
        {
            id: 'e01', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'link', 'payment', 'urgency'],
            from: 'Pacchetto Express', addr: 'pacchetto.express@consegne-mail.test',
            it: {
                subj: 'Il tuo pacco è fermo in dogana!!', body: ['Gentile cliente,', 'il tuo pacco non può essere consegnato perchè mancano 1,99 € di spese doganali. Se non paghi entro 24 ore il pacco tornerà al mittente.', '[[Paga ora 1,99 €|http://pacchett0-express.delivery-fee.test/pay]]'],
                why: 'Phishing: il mittente non è il dominio del corriere (pacchettoexpress.example) e il link porta a un sito con uno zero al posto della "o". La piccola tassa serve a rubare i dati della carta.',
                clues: ['Mittente su un dominio che non c\'entra (consegne-mail.test).', 'Il link porta a pacchett0-express.delivery-fee.test, non al sito del corriere.', 'Fretta: "entro 24 ore".', 'Chiede un pagamento piccolo con la carta: è la carta che vogliono.'],
            },
            en: {
                subj: 'Your parcel is stuck in customs!!', body: ['Dear customer,', 'your parcel cannot be delivered because €1.99 of customs fees are missing. If you do not pay within 24 hours the parcel will go back to the sender.', '[[Pay now €1.99|http://pacchett0-express.delivery-fee.test/pay]]'],
                why: 'Phishing: the sender is not the courier\'s domain (pacchettoexpress.example) and the link goes to a site with a zero instead of an "o". The tiny fee is there to steal your card details.',
                clues: ['Sender on an unrelated domain (consegne-mail.test).', 'The link goes to pacchett0-express.delivery-fee.test, not the courier\'s site.', 'Hurry: "within 24 hours".', 'Asks for a small card payment: they want the card.'],
            },
        },
        {
            id: 'e02', level: 'easy', kind: 'sms', phish: true, tags: ['domain', 'urgency', 'credentials'],
            from: '+44 7700 900123', addr: '+44 7700 900123',
            it: {
                body: ['BancaVerde: il tuo conto è stato BLOCCATO per attività sospette. Sbloccalo entro oggi: [[https://bancaverde-sblocco.test/login]]'],
                why: 'Phishing: una banca italiana non scrive da un numero estero sconosciuto, e il link non è bancaverde.example. "Conto bloccato" serve a farti agire senza pensare.',
                clues: ['Numero estero sconosciuto al posto del nome della banca.', 'Dominio finto: bancaverde-sblocco.test.', 'Paura e fretta: "BLOCCATO", "entro oggi".', 'Ti porta a una pagina di login: vogliono la password.'],
            },
            en: {
                body: ['BancaVerde: your account has been BLOCKED for suspicious activity. Unlock it today: [[https://bancaverde-sblocco.test/login]]'],
                why: 'Phishing: an Italian bank does not text you from an unknown foreign number, and the link is not bancaverde.example. "Account blocked" is there to make you act without thinking.',
                clues: ['Unknown foreign number instead of the bank\'s name.', 'Fake domain: bancaverde-sblocco.test.', 'Fear and hurry: "BLOCKED", "today".', 'It leads to a login page: they want the password.'],
            },
        },
        {
            id: 'e03', level: 'easy', kind: 'email', phish: true, tags: ['prize', 'payment', 'greeting'],
            from: 'Premi Fortunati', addr: 'vincite@premi-fortunati.test',
            it: {
                subj: '🎉 CONGRATULAZIONI hai VINTO uno smartphone!!!', body: ['Caro utente,', 'sei il visitatore numero 1.000.000 e hai vinto un telefono nuovo di zecca! Devi solo pagare 2 € di spedizione.', '[[Ritira il premio|http://premi-fortunati.test/ritira?id=88213]]'],
                why: 'Phishing: non hai partecipato a nessun concorso. Un premio a sorpresa che chiede "solo" la spedizione serve a prendere i dati della carta (spesso con un abbonamento nascosto).',
                clues: ['Premio inatteso, troppo bello per essere vero.', 'Saluto generico: "Caro utente".', 'Chiede di pagare la spedizione con la carta.'],
            },
            en: {
                subj: '🎉 CONGRATULATIONS you WON a smartphone!!!', body: ['Dear user,', 'you are visitor number 1,000,000 and you won a brand new phone! You only have to pay €2 for shipping.', '[[Claim your prize|http://premi-fortunati.test/ritira?id=88213]]'],
                why: 'Phishing: you did not enter any contest. A surprise prize that asks "only" for shipping is there to grab your card details (often with a hidden subscription).',
                clues: ['Unexpected prize, too good to be true.', 'Generic greeting: "Dear user".', 'Asks you to pay shipping by card.'],
            },
        },
        {
            id: 'e04', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'payment', 'greeting', 'urgency'],
            from: 'Cinestella', addr: 'cinestella-billing@mail-servizi.test',
            it: {
                subj: 'Abbonamento sospeso - aggiorna pagamento', body: ['Gentile Cliente,', 'non siamo riusciti ad adebitare il tuo abbonamento. Il tuo account verra sospeso tra 48 ore se non aggiorni i dati della carta.', '[[Aggiorna il pagamento|http://cinestella.billing-update.test/card]]'],
                why: 'Phishing: Cinestella scrive da cinestella.example, non da mail-servizi.test. Errori ("adebitare", "verra") e minaccia di sospensione sono tipici.',
                clues: ['Dominio del mittente sbagliato.', 'Il link va su billing-update.test.', 'Errori di ortografia e saluto generico.', 'Chiede i dati della carta con una scadenza.'],
            },
            en: {
                subj: 'Subscription suspended - update payment', body: ['Dear Costumer,', 'we was unable to charge your subscription. Your account will be suspend in 48 hours if you dont update your card details.', '[[Update payment|http://cinestella.billing-update.test/card]]'],
                why: 'Phishing: Cinestella writes from cinestella.example, not mail-servizi.test. Mistakes ("Costumer", "we was") and the suspension threat are typical.',
                clues: ['Wrong sender domain.', 'The link goes to billing-update.test.', 'Spelling mistakes and a generic greeting.', 'Asks for card details with a deadline.'],
            },
        },
        {
            id: 'e05', level: 'easy', kind: 'chat', phish: true, tags: ['spoof', 'urgency', 'credentials', 'link'],
            app: 'Pixlo', from: 'pixlo_supporto_ufficiale', addr: '@pixlo_supporto_ufficiale',
            it: {
                body: ['⚠️ Il tuo profilo ha violato il copyright e verrà ELIMINATO tra 12 ore.', 'Se pensi sia un errore compila il modulo di ricorso con nome utente e password: [[Modulo ricorso|http://pixlo-ricorso.test/form]]'],
                why: 'Phishing: l\'assistenza di un social non ti scrive in un messaggio privato da un profilo qualsiasi, e non chiede mai la password in un modulo.',
                clues: ['Un profilo qualunque che si chiama "supporto ufficiale".', 'Minaccia e conto alla rovescia.', 'Chiede la password.', 'Link a pixlo-ricorso.test, non a pixlo.example.'],
            },
            en: {
                body: ['⚠️ Your profile broke copyright rules and will be DELETED in 12 hours.', 'If you think this is a mistake, fill in the appeal form with your username and password: [[Appeal form|http://pixlo-ricorso.test/form]]'],
                why: 'Phishing: a social network\'s support team does not DM you from a random profile, and never asks for your password in a form.',
                clues: ['A random profile calling itself "official support".', 'Threat and countdown.', 'Asks for the password.', 'Link to pixlo-ricorso.test, not pixlo.example.'],
            },
        },
        {
            id: 'e06', level: 'easy', kind: 'email', phish: true, tags: ['attachment', 'urgency', 'greeting'],
            from: 'Ufficio Amministrazione', addr: 'amministrazione@fatture-online.test', attach: 'Fattura_2026.pdf.exe',
            it: {
                subj: 'Fattura non pagata - ultimo avviso', body: ['Salve,', 'in allegato la fattura non pagata. Apri subito il file per evitare costi legali.'],
                why: 'Phishing: una fattura per qualcosa che non hai comprato, da un mittente sconosciuto, con un allegato che finisce in .exe: è un programma, non un PDF.',
                clues: ['Allegato "pdf.exe": la doppia estensione nasconde un programma.', 'Non sai chi sia il mittente né cosa avresti comprato.', 'Minaccia di "costi legali".'],
            },
            en: {
                subj: 'Unpaid invoice - final notice', body: ['Hello,', 'attached is the unpaid invoice. Open the file now to avoid legal costs.'],
                why: 'Phishing: an invoice for something you never bought, from an unknown sender, with an attachment ending in .exe: it is a program, not a PDF.',
                clues: ['Attachment "pdf.exe": the double extension hides a program.', 'You do not know the sender or what you supposedly bought.', 'Threat of "legal costs".'],
            },
        },
        {
            id: 'e07', level: 'easy', kind: 'email', phish: true, tags: ['credentials', 'domain'],
            from: 'Wi-Fi Gratis', addr: 'noreply@wifi-free-login.test',
            it: {
                ctx: 'Sei in biblioteca e la connessione Wi-Fi si è appena interrotta.',
                subj: 'Sessione Wi-Fi scaduta', body: ['La tua sessione Wi-Fi è scaduta.', 'Per continuare a navigare inserisci l\'indirizzo e la password della tua casella e-mail: [[Riconnettiti|http://wifi-free-login.test/mail-login]]'],
                why: 'Phishing: nessun Wi-Fi ha bisogno della password della tua e-mail. Chi la chiede vuole entrare nella tua casella (e da lì resettare tutti gli altri account).',
                clues: ['Chiede la password di un altro servizio (la tua e-mail).', 'Mittente generico su un dominio sconosciuto.'],
            },
            en: {
                ctx: 'You are in the library and the Wi-Fi connection just dropped.',
                subj: 'Wi-Fi session expired', body: ['Your Wi-Fi session has expired.', 'To keep browsing, enter your e-mail address and mailbox password: [[Reconnect|http://wifi-free-login.test/mail-login]]'],
                why: 'Phishing: no Wi-Fi needs your e-mail password. Whoever asks wants into your mailbox (and from there they can reset all your other accounts).',
                clues: ['Asks for the password of another service (your e-mail).', 'Generic sender on an unknown domain.'],
            },
        },
        {
            id: 'e08', level: 'easy', kind: 'sms', phish: true, tags: ['prize', 'urgency', 'domain', 'credentials'],
            from: 'CoinBrio', addr: 'CoinBrio',
            it: {
                body: ['Hai ricevuto 0,5 BTC in regalo su CoinBrio! Riscattali prima che scadano (2 ore): [[https://coinbrio-bonus.test/claim]]'],
                why: 'Phishing: nessuno regala mezzo bitcoin. Il link non è coinbrio.example: la pagina chiederà login o le parole segrete del wallet.',
                clues: ['Regalo enorme e inatteso.', 'Scadenza strettissima.', 'Dominio finto: coinbrio-bonus.test.'],
            },
            en: {
                body: ['You received 0.5 BTC as a gift on CoinBrio! Claim it before it expires (2 hours): [[https://coinbrio-bonus.test/claim]]'],
                why: 'Phishing: nobody gives away half a bitcoin. The link is not coinbrio.example: the page will ask for your login or your wallet\'s secret words.',
                clues: ['Huge, unexpected gift.', 'Very tight deadline.', 'Fake domain: coinbrio-bonus.test.'],
            },
        },
        {
            id: 'e09', level: 'easy', kind: 'chat', phish: true, tags: ['otp', 'friend'],
            app: 'Ronza', from: 'Giulia R.', addr: 'Giulia R.',
            it: {
                body: ['Ciaoo! Scusa, mi è arrivato per sbaglio un codice di 6 cifre sul TUO numero 😅', 'Me lo puoi girare? È urgente 🙏'],
                why: 'Phishing: l\'account dell\'amica è stato rubato. Il codice è quello per entrare nel TUO account: se lo giri, perdi il profilo e il truffatore scrive ai tuoi contatti.',
                clues: ['Chiede un codice che è arrivato a te: i codici non si girano mai a nessuno.', 'Account di un\'amica che si comporta in modo strano.', 'Fretta: "è urgente".'],
            },
            en: {
                body: ['Heyy! Sorry, a 6-digit code was sent to YOUR number by mistake 😅', 'Can you send it to me? It\'s urgent 🙏'],
                why: 'Phishing: your friend\'s account was stolen. That code is the one to log into YOUR account: send it and you lose your profile, and the scammer writes to your contacts.',
                clues: ['Asks for a code sent to you: codes are never passed on to anyone.', 'A friend\'s account acting strangely.', 'Hurry: "it\'s urgent".'],
            },
        },
        {
            id: 'e10', level: 'easy', kind: 'sms', phish: true, tags: ['domain', 'urgency', 'credentials'],
            from: '+44 7700 900318', addr: '+44 7700 900318',
            it: {
                body: ['Postalino: la tua casella è piena al 100%. Le nuove e-mail verranno CANCELLATE. Verifica il tuo account: [[http://postalino-verifica.test/a]]'],
                why: 'Phishing: numero estero, dominio finto (postalino-verifica.test) e la paura di perdere le e-mail. La "verifica" è una pagina di login falsa.',
                clues: ['Numero sconosciuto.', 'Dominio che non è postalino.example.', 'Minaccia di cancellazione.'],
            },
            en: {
                body: ['Postalino: your mailbox is 100% full. New e-mails will be DELETED. Verify your account: [[http://postalino-verifica.test/a]]'],
                why: 'Phishing: foreign number, fake domain (postalino-verifica.test) and the fear of losing e-mails. The "verification" is a fake login page.',
                clues: ['Unknown number.', 'A domain that is not postalino.example.', 'Deletion threat.'],
            },
        },
        {
            id: 'e11', level: 'easy', kind: 'email', phish: true, tags: ['prize', 'data', 'domain'],
            from: 'JobFiore Selezione', addr: 'jobfiore.selezione2026@postalino.example',
            it: {
                subj: 'Lavoro da casa: 500 €/settimana, 1 ora al giorno', body: ['Ciao!', 'Abbiamo visto il tuo profilo e sei perfetto per noi. Nessuna esperienza richiesta, 500 € a settimana lavorando un\'ora al giorno dal telefono.', 'Per iniziare rispondi con foto della carta d\'identità (fronte e retro) e il tuo IBAN.'],
                why: 'Phishing: un\'azienda vera non scrive da una casella gratuita, non promette soldi facili senza colloquio e non chiede il documento via e-mail. Con documento e IBAN aprono conti a tuo nome.',
                clues: ['Stipendio troppo alto per poco lavoro.', 'Casella gratuita (postalino.example) invece del dominio dell\'azienda.', 'Chiede documento d\'identità e IBAN.'],
            },
            en: {
                subj: 'Work from home: €500/week, 1 hour a day', body: ['Hi!', 'We saw your profile and you are perfect for us. No experience needed, €500 a week working one hour a day from your phone.', 'To start, reply with a photo of your ID card (front and back) and your IBAN.'],
                why: 'Phishing: a real company does not write from a free mailbox, does not promise easy money without an interview and does not ask for your ID by e-mail. With ID and IBAN they open accounts in your name.',
                clues: ['Pay far too high for little work.', 'Free mailbox (postalino.example) instead of the company\'s domain.', 'Asks for ID card and IBAN.'],
            },
        },
        {
            id: 'e12', level: 'easy', kind: 'email', phish: true, tags: ['qr', 'urgency', 'domain', 'credentials'],
            from: 'Diario Lumen', addr: 'lumen-registro@notifiche-scuola.test', qr: 'http://lumen-registr0.test/login',
            it: {
                subj: 'OBBLIGATORIO: attiva la verifica in 2 passaggi entro oggi', body: ['Gentile studente,', 'dal ministero è obbligatorio attivare la nuova verifica. Scansiona il codice QR qui sotto con il telefono ed entra con le credenziali del registro, altrimenti il tuo account verrà disattivato stasera.'],
                why: 'Phishing ("quishing"): il QR porta a lumen-registr0.test, con uno zero. Il QR serve a nascondere il link e a farti aprire la pagina sul telefono, dove l\'indirizzo si vede peggio.',
                clues: ['Codice QR che porta a un dominio finto.', 'Mittente non è diariolumen.example.', 'Scadenza "entro oggi" e minaccia di disattivazione.'],
            },
            en: {
                subj: 'MANDATORY: turn on two-step verification today', body: ['Dear student,', 'the ministry now requires the new verification. Scan the QR code below with your phone and log in with your school register credentials, or your account will be disabled tonight.'],
                why: 'Phishing ("quishing"): the QR code goes to lumen-registr0.test, with a zero. The QR hides the link and makes you open the page on your phone, where the address is harder to see.',
                clues: ['QR code leading to a fake domain.', 'The sender is not diariolumen.example.', '"Today" deadline and a disabling threat.'],
            },
        },
        {
            id: 'e13', level: 'easy', kind: 'sms', phish: true, tags: ['prize', 'payment', 'domain'],
            from: 'RIMBORSI', addr: 'RIMBORSI',
            it: {
                body: ['Hai diritto a un rimborso di 248,50 €. Inserisci i dati della tua carta per riceverlo entro 3 giorni: [[https://rimborsi-online.test/carta]]'],
                why: 'Phishing: un rimborso vero non ti chiede numero della carta e codice dietro. Mittente vago e dominio sconosciuto.',
                clues: ['Soldi in arrivo a sorpresa.', 'Chiede i dati della carta per "ricevere" soldi.', 'Mittente generico e dominio sconosciuto.'],
            },
            en: {
                body: ['You are entitled to a €248.50 refund. Enter your card details to receive it within 3 days: [[https://rimborsi-online.test/carta]]'],
                why: 'Phishing: a real refund does not ask for your card number and the code on the back. Vague sender and unknown domain.',
                clues: ['Surprise money coming your way.', 'Asks for card details to "receive" money.', 'Generic sender and unknown domain.'],
            },
        },
        // ---------- easy, legit ----------
        {
            id: 'e14', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Pacchetto Express', addr: 'notifiche@pacchettoexpress.example',
            it: {
                ctx: 'Tre giorni fa hai ordinato una felpa online.',
                subj: 'Il tuo pacco PX48213 arriva oggi', body: ['Ciao,', 'il tuo pacco è in consegna oggi tra le 10 e le 13. Non devi fare nulla.', '[[Segui la spedizione|https://www.pacchettoexpress.example/traccia/PX48213]]'],
                why: 'Legittimo: dominio giusto, aspettavi un pacco, il link va sul sito del corriere e non ti chiede nulla.',
                clues: ['Mittente e link su pacchettoexpress.example.', 'Nessuna richiesta di soldi o password.', 'Coerente con quello che hai fatto (un ordine).'],
            },
            en: {
                ctx: 'Three days ago you ordered a hoodie online.',
                subj: 'Your parcel PX48213 arrives today', body: ['Hi,', 'your parcel is out for delivery today between 10 and 13. You do not need to do anything.', '[[Track your parcel|https://www.pacchettoexpress.example/traccia/PX48213]]'],
                why: 'Legit: correct domain, you were expecting a parcel, the link goes to the courier\'s site and it asks for nothing.',
                clues: ['Sender and link on pacchettoexpress.example.', 'No request for money or passwords.', 'Matches something you did (an order).'],
            },
        },
        {
            id: 'e15', level: 'easy', kind: 'sms', phish: false, tags: [],
            from: 'BancaVerde', addr: 'BancaVerde',
            it: {
                ctx: 'Hai appena installato l\'app della banca sul telefono nuovo.',
                body: ['BancaVerde: accesso all\'app da un nuovo dispositivo alle 14:02. Se non sei stato tu chiama il numero sul retro della tua carta. Non ti chiederemo mai codici o password.'],
                why: 'Legittimo: conferma qualcosa che hai appena fatto, non contiene link e ti dice di usare il numero sulla carta, non uno nel messaggio.',
                clues: ['Nessun link e nessuna richiesta.', 'Ti rimanda a un contatto che conosci già (il retro della carta).', 'Coerente con la situazione.'],
            },
            en: {
                ctx: 'You just installed the bank\'s app on your new phone.',
                body: ['BancaVerde: app login from a new device at 14:02. If this was not you, call the number on the back of your card. We will never ask for codes or passwords.'],
                why: 'Legit: it confirms something you just did, has no link and tells you to use the number on your card, not one in the message.',
                clues: ['No link and no request.', 'Sends you to a contact you already know (the back of the card).', 'Matches the situation.'],
            },
        },
        {
            id: 'e16', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Diario Lumen', addr: 'avvisi@diariolumen.example',
            it: {
                subj: 'Nuovo compito: matematica', body: ['Ciao,', 'la prof.ssa Bianchi ha pubblicato un compito per giovedì: esercizi 4-12 pagina 88.', '[[Vedi sul registro|https://app.diariolumen.example/compiti]]'],
                why: 'Legittimo: dominio giusto, link sul sito del registro, solo un avviso.',
                clues: ['Mittente e link su diariolumen.example.', 'Nessuna richiesta, nessuna fretta.'],
            },
            en: {
                subj: 'New homework: maths', body: ['Hi,', 'Ms Bianchi posted homework for Thursday: exercises 4-12 on page 88.', '[[See it in the register|https://app.diariolumen.example/compiti]]'],
                why: 'Legit: correct domain, the link goes to the register\'s site, just a notice.',
                clues: ['Sender and link on diariolumen.example.', 'No request, no hurry.'],
            },
        },
        {
            id: 'e17', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Cinestella', addr: 'ricevute@cinestella.example',
            it: {
                subj: 'Ricevuta del tuo abbonamento', body: ['Ciao Alex,', 'abbiamo addebitato 7,99 € per il mese di dicembre. Non devi fare nulla.', 'Gestisci l\'abbonamento in qualsiasi momento da [[Account|https://www.cinestella.example/account]].'],
                why: 'Legittimo: ti chiama per nome, dominio giusto, è una ricevuta e non chiede nulla.',
                clues: ['Dominio cinestella.example.', 'Saluto con il tuo nome.', 'Nessuna azione richiesta.'],
            },
            en: {
                subj: 'Your subscription receipt', body: ['Hi Alex,', 'we charged €7.99 for December. You do not need to do anything.', 'Manage your plan any time from [[Account|https://www.cinestella.example/account]].'],
                why: 'Legit: it uses your name, correct domain, it is a receipt and asks for nothing.',
                clues: ['Domain cinestella.example.', 'Greets you by name.', 'No action needed.'],
            },
        },
        {
            id: 'e18', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Marco', addr: 'Marco',
            it: {
                body: ['Stasera calcetto alle 21 al campo dietro scuola, ci sei? ⚽', 'Porta la maglia scura'],
                why: 'Legittimo: un amico che scrive come sempre, senza link, codici o soldi.',
                clues: ['Nessuna richiesta strana.', 'Tono normale per quella persona.'],
            },
            en: {
                body: ['Five-a-side football tonight at 9pm at the pitch behind school, you in? ⚽', 'Bring the dark shirt'],
                why: 'Legit: this is a friend writing to you as usual, with no links, codes or money.',
                clues: ['No strange request.', 'Normal tone for that person.'],
            },
        },
        {
            id: 'e19', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Postalino', addr: 'sicurezza@postalino.example',
            it: {
                ctx: 'Dieci minuti fa hai cambiato la password della tua e-mail.',
                subj: 'La tua password è stata cambiata', body: ['Ciao,', 'la password del tuo account Postalino è stata cambiata oggi alle 17:40.', 'Se sei stato tu, ignora questo messaggio. Se no, controlla da [[Sicurezza dell\'account|https://account.postalino.example/sicurezza]].'],
                why: 'Legittimo: conferma una cosa che hai appena fatto, dominio giusto, link sul sito vero.',
                clues: ['Dominio postalino.example anche nel link.', 'Coerente con quello che hai fatto.', 'Non chiede la password.'],
            },
            en: {
                ctx: 'Ten minutes ago you changed your e-mail password.',
                subj: 'Your password was changed', body: ['Hi,', 'the password of your Postalino account was changed today at 17:40.', 'If it was you, ignore this message. If not, check [[Account security|https://account.postalino.example/sicurezza]].'],
                why: 'Legit: it confirms something you just did, correct domain, the link goes to the real site.',
                clues: ['Domain postalino.example in the link too.', 'Matches what you did.', 'Does not ask for the password.'],
            },
        },
        {
            id: 'e20', level: 'easy', kind: 'sms', phish: false, tags: [],
            from: 'Pixlo', addr: 'Pixlo',
            it: {
                ctx: 'Stai entrando su Pixlo dal PC di casa.',
                body: ['Il tuo codice Pixlo è 482913. Non condividerlo con nessuno, nemmeno con chi dice di essere Pixlo.'],
                why: 'Legittimo: il codice lo hai chiesto tu entrando. Va scritto solo sul sito dove stai facendo l\'accesso, mai mandato a qualcuno.',
                clues: ['Arriva mentre stai facendo l\'accesso.', 'Dice di non condividerlo.', 'Nessun link.'],
            },
            en: {
                ctx: 'You are logging into Pixlo from your home computer.',
                body: ['Your Pixlo code is 482913. Do not share it with anyone, not even someone who says they are Pixlo.'],
                why: 'Legit: you asked for the code by logging in. It only goes into the site you are logging into, never to a person.',
                clues: ['It arrives while you are logging in.', 'It tells you not to share it.', 'No link.'],
            },
        },
        {
            id: 'e21', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Segreteria Istituto Ponte Alto', addr: 'segreteria@pontealto.edu.example',
            it: {
                subj: 'Uscita didattica al museo - autorizzazione', body: ['Gentili studenti e famiglie,', 'il 15 la classe 4B visiterà il museo della scienza. L\'autorizzazione si firma sul registro, sezione "Comunicazioni", entro venerdì.'],
                why: 'Legittimo: dominio della scuola, ti manda al registro che usi già e non chiede soldi o password via e-mail.',
                clues: ['Dominio pontealto.edu.example.', 'Ti rimanda a un servizio che conosci, senza link.'],
            },
            en: {
                subj: 'School trip to the museum - permission', body: ['Dear students and families,', 'on the 15th class 4B will visit the science museum. Sign the permission form in the school register, "Notices" section, by Friday.'],
                why: 'Legit: the school\'s domain, it sends you to the register you already use and asks for no money or passwords by e-mail.',
                clues: ['Domain pontealto.edu.example.', 'Sends you to a service you know, with no link.'],
            },
        },
        {
            id: 'e22', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Bazar Orbita', addr: 'ordini@orbita-shop.example',
            it: {
                ctx: 'Hai appena comprato delle cuffie su Bazar Orbita.',
                subj: 'Ordine OR-55120 confermato', body: ['Ciao Alex, grazie per l\'ordine!', 'Cuffie wireless nere — 29,90 €. Consegna prevista: martedì.', '[[I miei ordini|https://www.orbita-shop.example/ordini/OR-55120]]'],
                why: 'Legittimo: dettagli giusti di un ordine che hai appena fatto, dominio del negozio, nessuna richiesta.',
                clues: ['Dominio orbita-shop.example anche nel link.', 'Dettagli che corrispondono al tuo acquisto.'],
            },
            en: {
                ctx: 'You just bought headphones on Bazar Orbita.',
                subj: 'Order OR-55120 confirmed', body: ['Hi Alex, thanks for your order!', 'Black wireless headphones — €29.90. Expected delivery: Tuesday.', '[[My orders|https://www.orbita-shop.example/ordini/OR-55120]]'],
                why: 'Legit: correct details of an order you just placed, the shop\'s domain, no request.',
                clues: ['Domain orbita-shop.example in the link too.', 'Details match your purchase.'],
            },
        },
        {
            id: 'e23', level: 'easy', kind: 'sms', phish: false, tags: [],
            from: 'AuroraMob', addr: 'AuroraMob',
            it: {
                body: ['Telefonia Aurora: hai usato l\'80% dei giga del mese. Il traffico si rinnova il giorno 1. Dettagli nell\'app.'],
                why: 'Legittimo: un avviso di consumo senza link e senza richieste. Per i dettagli ti manda all\'app che hai già.',
                clues: ['Nessun link, nessuna richiesta.', 'Informazione normale del tuo operatore.'],
            },
            en: {
                body: ['Telefonia Aurora: you have used 80% of this month\'s data. It renews on the 1st. Details in the app.'],
                why: 'Legit: a usage notice with no link and no request. For details it sends you to the app you already have.',
                clues: ['No link, no request.', 'Normal info from your mobile operator.'],
            },
        },
        {
            id: 'e24', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'JobFiore', addr: 'selezione@jobfiore.example',
            it: {
                ctx: 'La settimana scorsa ti sei candidato come cameriere nel weekend in un locale JobFiore.',
                subj: 'Colloquio per cameriere weekend', body: ['Ciao Alex,', 'grazie per la candidatura. Ti aspettiamo giovedì alle 16 nel locale di via Roma per un colloquio di 15 minuti.', 'Rispondi a questa e-mail per confermare. Porta solo un curriculum stampato.'],
                why: 'Legittimo: segue una tua candidatura, dominio dell\'azienda, colloquio di persona, non chiede documenti o soldi.',
                clues: ['Dominio jobfiore.example.', 'Coerente con la tua candidatura.', 'Nessun dato sensibile richiesto.'],
            },
            en: {
                ctx: 'Last week you applied for a weekend waiter job at a JobFiore restaurant.',
                subj: 'Interview for weekend waiter', body: ['Hi Alex,', 'thanks for applying. Come on Thursday at 4pm to the restaurant on Via Roma for a 15-minute interview.', 'Reply to this e-mail to confirm. Just bring a printed CV.'],
                why: 'Legit: it follows your application, the company\'s domain, an in-person interview, no request for documents or money.',
                clues: ['Domain jobfiore.example.', 'Matches your application.', 'No sensitive data asked.'],
            },
        },
        {
            id: 'e25', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: '4B ✏️', addr: '4B ✏️',
            it: {
                body: ['Sofia: raga la prof ha spostato la verifica di storia a lunedì', 'Sofia: c\'è scritto anche sul registro 👍'],
                why: 'Legittimo: un messaggio normale nel gruppo classe, e ti dice dove controllare.',
                clues: ['Nessun link, nessuna richiesta.', 'Si può verificare da un\'altra fonte (il registro).'],
            },
            en: {
                body: ['Sofia: guys the teacher moved the history test to Monday', 'Sofia: it\'s in the register too 👍'],
                why: 'Legit: a normal message in the class group, and it tells you where to check.',
                clues: ['No link, no request.', 'You can check it somewhere else (the register).'],
            },
        },
        // ---------- hard, phishing ----------
        {
            id: 'h01', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'credentials'],
            from: 'BancaVerde', addr: 'assistenza@bancaverde.example.sicurezza-clienti.test',
            it: {
                subj: 'Aggiornamento dei termini di servizio', body: ['Ciao Alex,', 'abbiamo aggiornato i termini del servizio di home banking. Per continuare a usare l\'app ti chiediamo di confermarli entro la fine del mese.', '[[https://www.bancaverde.example/conferma|https://bancaverde.example.sicurezza-clienti.test/login]]', 'Grazie, il team BancaVerde'],
                why: 'Phishing ben scritto. Il dominio si legge da destra: "…sicurezza-clienti.test", e "bancaverde.example" è solo l\'inizio. Il testo del link mostra il sito vero, ma il link porta altrove.',
                clues: ['Il dominio vero è sicurezza-clienti.test (si legge l\'ultima parte prima della "/").', 'Il testo del link è diverso dalla sua destinazione: passa sopra il link.', 'Ti fa fare il login da un link nella e-mail.'],
            },
            en: {
                subj: 'Update to our terms of service', body: ['Hi Alex,', 'we have updated the terms of our online banking service. To keep using the app, please confirm them by the end of the month.', '[[https://www.bancaverde.example/conferma|https://bancaverde.example.sicurezza-clienti.test/login]]', 'Thanks, the BancaVerde team'],
                why: 'Well-written phishing. Read the domain from the right: "…sicurezza-clienti.test", and "bancaverde.example" is just the start. The link text shows the real site, but the link goes somewhere else.',
                clues: ['The real domain is sicurezza-clienti.test (read the last part before the "/").', 'The link text differs from where it goes: hover over the link.', 'It makes you log in from a link in an e-mail.'],
            },
        },
        {
            id: 'h02', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'payment'],
            from: 'Pacchetto Express', addr: 'notifiche@pacchettoеxpress.example',
            it: {
                ctx: 'Stai davvero aspettando un pacco.',
                subj: 'Consegna non riuscita: scegli una nuova data', body: ['Ciao,', 'oggi il corriere non ti ha trovato a casa. Scegli una nuova data di consegna. Per sicurezza verifichiamo la tua carta con un addebito di 0,00 €.', '[[Scegli la data|https://xn--pacchettoxpress-9kc.example/riconsegna]]'],
                why: 'Phishing difficile: la "е" di pacchettoеxpress è una lettera cirillica. Il link mostra la forma vera del nome, "xn--…" (punycode). E nessun corriere ti chiede la carta per riconsegnare.',
                clues: ['Una lettera del dominio è di un altro alfabeto: il link rivela "xn--…".', 'Chiede la carta anche se "0,00 €".', 'Arriva proprio quando aspetti un pacco: i truffatori ci contano.'],
            },
            en: {
                ctx: 'You really are waiting for a parcel.',
                subj: 'Delivery failed: pick a new date', body: ['Hi,', 'the courier did not find you at home today. Pick a new delivery date. For security we verify your card with a €0.00 charge.', '[[Pick a date|https://xn--pacchettoxpress-9kc.example/riconsegna]]'],
                why: 'Hard phishing: the "е" in pacchettoеxpress is a Cyrillic letter. The link shows the name\'s real form, "xn--…" (punycode). And no courier asks for your card to redeliver.',
                clues: ['One letter of the domain is from another alphabet: the link reveals "xn--…".', 'Asks for your card even if "€0.00".', 'It arrives exactly when you expect a parcel: scammers count on that.'],
            },
        },
        {
            id: 'h03', level: 'hard', kind: 'email', phish: true, tags: ['ceo', 'payment', 'domain', 'urgency'],
            from: 'Prof.ssa Lucia Ferretti', addr: 'l.ferretti.pontealto@postalino.example',
            it: {
                subj: 'Sei libero un attimo?', body: ['Ciao Alex,', 'mi serve un favore veloce e riservato. Puoi comprare 4 carte regalo da 25 € per i premi del torneo di classe? Te li rimborso domani.', 'Mandami una foto dei codici appena le hai, sono in riunione e non posso telefonare. Non dirlo agli altri, è una sorpresa.'],
                why: 'Phishing ("CEO fraud"): qualcuno si fa passare per un\'autorità. La docente userebbe il dominio della scuola, non una casella gratuita. Carte regalo, segreto e "non posso telefonare" sono il copione classico.',
                clues: ['Casella gratuita al posto di pontealto.edu.example.', 'Chiede carte regalo e foto dei codici.', 'Segreto e fretta, nessuna possibilità di verificare a voce.'],
            },
            en: {
                subj: 'Are you free for a moment?', body: ['Hi Alex,', 'I need a quick, private favour. Could you buy 4 gift cards of €25 each for the class tournament prizes? I will pay you back tomorrow.', 'Send me a photo of the codes as soon as you have them, I am in a meeting and cannot call. Don\'t tell the others, it\'s a surprise.'],
                why: 'Phishing ("CEO fraud"): someone pretends to be an authority. The teacher would use the school\'s domain, not a free mailbox. Gift cards, secrecy and "I cannot call" are the classic script.',
                clues: ['Free mailbox instead of pontealto.edu.example.', 'Asks for gift cards and photos of the codes.', 'Secrecy and hurry, no way to check by voice.'],
            },
        },
        {
            id: 'h04', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'credentials', 'urgency'],
            from: 'Cinestella', addr: 'sicurezza@cinestela.example',
            it: {
                subj: 'Nuovo accesso da Parigi', body: ['Ciao Alex,', 'abbiamo rilevato un accesso al tuo account da un dispositivo a Parigi, Francia.', 'Non eri tu? Proteggi subito il tuo account.', '[[Proteggi l\'account|https://www.cinestela.example/secure-login]]'],
                why: 'Phishing: "cinestela" ha una "l" sola. Usa il tuo nome e un avviso di sicurezza credibile, ma il dominio è sbagliato e ti porta a fare il login.',
                clues: ['Dominio con una lettera in meno: cinestela.example.', 'Un avviso di sicurezza usato per farti entrare in fretta.', 'Login da un link in e-mail.'],
            },
            en: {
                subj: 'New sign-in from Paris', body: ['Hi Alex,', 'we noticed a sign-in to your account from a device in Paris, France.', 'Wasn\'t you? Secure your account now.', '[[Secure account|https://www.cinestela.example/secure-login]]'],
                why: 'Phishing: "cinestela" has only one "l". It uses your name and a believable security alert, but the domain is wrong and it takes you to a login.',
                clues: ['Domain missing one letter: cinestela.example.', 'A security alert used to rush you into logging in.', 'Login from a link in an e-mail.'],
            },
        },
        {
            id: 'h05', level: 'hard', kind: 'sms', phish: true, tags: ['spoof', 'urgency'],
            from: 'BancaVerde', addr: 'BancaVerde',
            it: {
                ctx: 'L\'SMS compare nella stessa conversazione dei messaggi veri della tua banca.',
                body: ['BancaVerde: bonifico di 980,00 € in uscita verso IT60X…7721. Se NON lo hai autorizzato chiama SUBITO l\'ufficio antifrode al +44 7700 900456.'],
                why: 'Phishing (truffa telefonica): il nome del mittente di un SMS si può falsificare, quindi finisce tra i messaggi veri. Il numero da chiamare è dei truffatori: al telefono ti chiederanno i codici. Chiama solo il numero sulla carta o nell\'app.',
                clues: ['Il nome del mittente di un SMS si può falsificare.', 'Il numero da chiamare è nel messaggio (ed è estero).', 'Panico: un bonifico grosso "in uscita".'],
            },
            en: {
                ctx: 'The text shows up in the same thread as your bank\'s real messages.',
                body: ['BancaVerde: outgoing transfer of €980.00 to IT60X…7721. If you did NOT authorise it, call the fraud team NOW on +44 7700 900456.'],
                why: 'Phishing (phone scam): an SMS sender name can be faked, so it lands among the real messages. The number to call belongs to the scammers: on the phone they will ask for your codes. Only call the number on your card or in the app.',
                clues: ['An SMS sender name can be faked.', 'The number to call is in the message (and foreign).', 'Panic: a big "outgoing" transfer.'],
            },
        },
        {
            id: 'h06', level: 'hard', kind: 'chat', phish: true, tags: ['friend', 'link', 'domain', 'credentials'],
            app: 'Pixlo', from: 'sara_dellavalle', addr: '@sara_dellavalle',
            it: {
                body: ['omg sei tu in questo video?? 😂😂', '[[pixlo.example/v/8812|https://pixlo.example.video-share.test/v/8812]]'],
                why: 'Phishing: il profilo di un\'amica è stato rubato. Il link sembra di Pixlo ma il dominio vero è video-share.test, che ti chiederà di "rifare il login".',
                clues: ['Il testo del link non coincide con la destinazione.', 'Dominio vero: video-share.test.', 'Curiosità e imbarazzo per farti cliccare.'],
            },
            en: {
                body: ['omg is this you in this video?? 😂😂', '[[pixlo.example/v/8812|https://pixlo.example.video-share.test/v/8812]]'],
                why: 'Phishing: a friend\'s profile was stolen. The link looks like Pixlo but the real domain is video-share.test, which will ask you to "log in again".',
                clues: ['The link text does not match where it goes.', 'Real domain: video-share.test.', 'Curiosity and embarrassment to make you click.'],
            },
        },
        {
            id: 'h07', level: 'hard', kind: 'email', phish: true, tags: ['attachment', 'credentials', 'domain'],
            from: 'Diario Lumen', addr: 'pagelle@diariolumen-documenti.test', attach: { it: 'Pagella_1periodo.html', en: 'Report_card_term1.html' },
            it: {
                subj: 'Pagella del primo periodo disponibile', body: ['Ciao,', 'la pagella del primo periodo è disponibile. Apri l\'allegato e accedi con le credenziali del registro per visualizzarla.'],
                why: 'Phishing: un allegato .html che ti chiede di accedere è una pagina di login falsa portata dentro la e-mail. E il dominio non è diariolumen.example.',
                clues: ['Allegato .html che chiede le credenziali.', 'Dominio diariolumen-documenti.test.', 'Le pagelle si leggono sul registro, non in un allegato.'],
            },
            en: {
                subj: 'First term report card available', body: ['Hi,', 'your first term report card is available. Open the attachment and log in with your school register credentials to view it.'],
                why: 'Phishing: an .html attachment asking you to log in is a fake login page carried inside the e-mail. And the domain is not diariolumen.example.',
                clues: ['.html attachment asking for credentials.', 'Domain diariolumen-documenti.test.', 'Report cards are read in the register, not in an attachment.'],
            },
        },
        {
            id: 'h08', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'credentials'],
            from: 'Marco (tramite Postalino Drive)', addr: 'condivisione@postalino-drive.test',
            it: {
                subj: 'Marco ti ha condiviso "Appunti verifica storia.docx"', body: ['Marco ti ha invitato a vedere il documento:', '📄 Appunti verifica storia.docx', '[[Apri documento|https://postalino-drive.test/login?continue=docs]]'],
                why: 'Phishing: le condivisioni vere arrivano da postalino.example. Il nome di un compagno e il titolo credibile servono a farti mettere la password su un sito falso.',
                clues: ['Dominio postalino-drive.test invece di postalino.example.', 'Il link porta a una pagina di login.', 'Usa il nome di un amico per farti fidare.'],
            },
            en: {
                subj: 'Marco shared "History test notes.docx" with you', body: ['Marco invited you to view the document:', '📄 History test notes.docx', '[[Open document|https://postalino-drive.test/login?continue=docs]]'],
                why: 'Phishing: real shares come from postalino.example. A classmate\'s name and a believable title are there to get your password typed into a fake site.',
                clues: ['Domain postalino-drive.test instead of postalino.example.', 'The link leads to a login page.', 'Uses a friend\'s name to win your trust.'],
            },
        },
        {
            id: 'h09', level: 'hard', kind: 'email', phish: true, tags: ['qr', 'credentials', 'urgency', 'domain'],
            from: 'CoinBrio', addr: 'compliance@coinbrio-verifica.test', qr: 'https://coinbrio-verifica.test/wallet/restore',
            it: {
                subj: 'Verifica del wallet richiesta per legge', body: ['Gentile Alex,', 'a causa delle nuove norme europee devi riverificare il tuo wallet entro 72 ore. Scansiona il QR con il telefono (per sicurezza il link non funziona dal computer) e inserisci le 12 parole di recupero.'],
                why: 'Phishing: le 12 parole di recupero sono il wallet stesso. Nessuno le chiede, mai. Il QR serve a spostarti sul telefono e a nascondere il dominio finto.',
                clues: ['Chiede le parole di recupero (equivale a dare via i soldi).', 'QR che porta su coinbrio-verifica.test.', 'Legge e scadenza usate per mettere pressione.'],
            },
            en: {
                subj: 'Wallet verification required by law', body: ['Dear Alex,', 'due to new European rules you must re-verify your wallet within 72 hours. Scan the QR code with your phone (for security the link does not work on a computer) and enter your 12 recovery words.'],
                why: 'Phishing: the 12 recovery words ARE the wallet. Nobody ever asks for them. The QR code moves you to your phone and hides the fake domain.',
                clues: ['Asks for the recovery words (the same as handing over the money).', 'QR code leading to coinbrio-verifica.test.', 'Law and deadline used as pressure.'],
            },
        },
        {
            id: 'h10', level: 'hard', kind: 'chat', phish: true, tags: ['prize', 'payment'],
            app: 'Ronza', from: 'Elena - Talenti Digitali', addr: '+44 7700 900602',
            it: {
                body: ['Ciao! Cerchiamo persone per un lavoretto online: metti like a dei video e guadagni 5 € a like 💸', 'Oggi hai già guadagnato 15 €! Per sbloccare i "task premium" deposita 50 € e ne ricevi 150.'],
                why: 'Phishing (truffa dei "task"): prima ti pagano pochi euro per farti fidare, poi ti chiedono di versare soldi che non rivedrai.',
                clues: ['Soldi facili per un lavoro inutile.', 'Per guadagnare devi prima pagare.', 'Contatto sconosciuto da numero estero.'],
            },
            en: {
                body: ['Hi! We are looking for people for an online side job: like some videos and earn €5 per like 💸', 'You already earned €15 today! To unlock the "premium tasks" deposit €50 and get €150 back.'],
                why: 'Phishing (the "task" scam): first they pay you a few euros to win your trust, then they ask you to deposit money you will never see again.',
                clues: ['Easy money for pointless work.', 'You have to pay to earn.', 'Unknown contact from a foreign number.'],
            },
        },
        {
            id: 'h11', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'payment', 'prize'],
            from: 'Telefonia Aurora', addr: 'rimborsi@aurora-mobile-rimborsi.test',
            it: {
                subj: 'Rimborso per doppio addebito', body: ['Ciao Alex,', 'per un errore ti abbiamo addebitato due volte la ricarica di ottobre. Ti spetta un rimborso di 12,50 €.', 'Inserisci i dati della carta su cui vuoi riceverlo: [[Ricevi il rimborso|https://aurora-mobile-rimborsi.test/refund]]'],
                why: 'Phishing: il dominio di Telefonia Aurora è auroramobile.example. Un rimborso vero torna sul metodo di pagamento che hai già usato, senza chiederti la carta.',
                clues: ['Dominio diverso da auroramobile.example.', 'Chiede i dati della carta per darti soldi.', 'Piccola cifra credibile per non insospettirti.'],
            },
            en: {
                subj: 'Refund for a double charge', body: ['Hi Alex,', 'by mistake we charged your October top-up twice. You are owed a €12.50 refund.', 'Enter the card you want it on: [[Get your refund|https://aurora-mobile-rimborsi.test/refund]]'],
                why: 'Phishing: Telefonia Aurora\'s domain is auroramobile.example. A real refund goes back to the payment method you already used, without asking for your card.',
                clues: ['Domain different from auroramobile.example.', 'Asks for card details to give you money.', 'A small, believable amount so you do not suspect.'],
            },
        },
        {
            id: 'h12', level: 'hard', kind: 'chat', phish: true, tags: ['otp', 'spoof', 'urgency'],
            app: 'Ronza', from: 'Assistenza BancaVerde ✔', addr: '+44 7700 900777',
            it: {
                ctx: 'Un minuto fa ti è arrivato un SMS con un codice BancaVerde che non hai chiesto.',
                body: ['Buongiorno, sono Andrea dell\'antifrode BancaVerde. Abbiamo bloccato un pagamento sospetto sul suo conto.', 'Per annullarlo mi detti il codice che le è appena arrivato via SMS, è l\'unico modo per fermarlo.'],
                why: 'Phishing: il codice serve ad AUTORIZZARE il pagamento, non ad annullarlo. Una banca non scrive in chat da un numero estero e non chiede mai codici. La spunta nel nome è solo un emoji.',
                clues: ['Chiede il codice ricevuto via SMS.', 'La "✔" è scritta nel nome, non è una verifica.', 'Numero estero, urgenza e paura.'],
            },
            en: {
                ctx: 'A minute ago you got an SMS with a BancaVerde code you did not ask for.',
                body: ['Good morning, this is Andrea from BancaVerde fraud prevention. We blocked a suspicious payment on your account.', 'To cancel it, read me the code you just got by SMS, it is the only way to stop it.'],
                why: 'Phishing: the code AUTHORISES the payment, it does not cancel it. A bank does not message you on a chat app from a foreign number and never asks for codes. The tick in the name is just an emoji.',
                clues: ['Asks for the code you got by SMS.', 'The "✔" is typed into the name, it is not a verification.', 'Foreign number, urgency and fear.'],
            },
        },
        {
            id: 'h13', level: 'hard', kind: 'email', phish: true, tags: ['prize', 'credentials', 'domain', 'link'],
            from: 'Gamerra', addr: 'eventi@gamerra-rewards.test',
            it: {
                subj: 'Una skin esclusiva per te 🎁', body: ['Ciao Alex,', 'per festeggiare i 10 anni di Gamerra regaliamo una skin leggendaria ai giocatori più fedeli. Collega il tuo account per riceverla.', '[[Collega account Gamerra|https://gamerra-rewards.test/oauth/login]]'],
                why: 'Phishing: i regali veri compaiono dentro il gioco o sul sito ufficiale (gamerra.example). "Collega il tuo account" su un altro dominio vuol dire dare via la password.',
                clues: ['Regalo inatteso.', 'Dominio gamerra-rewards.test, non gamerra.example.', 'Ti chiede di inserire le credenziali del gioco.'],
            },
            en: {
                subj: 'An exclusive skin for you 🎁', body: ['Hi Alex,', 'to celebrate 10 years of Gamerra we are giving a legendary skin to our most loyal players. Link your account to get it.', '[[Link Gamerra account|https://gamerra-rewards.test/oauth/login]]'],
                why: 'Phishing: real gifts show up inside the game or on the official site (gamerra.example). "Link your account" on another domain means giving away your password.',
                clues: ['Unexpected gift.', 'Domain gamerra-rewards.test, not gamerra.example.', 'Asks for your game login.'],
            },
        },
        {
            id: 'h14', level: 'hard', kind: 'chat', phish: true, tags: ['friend', 'payment', 'urgency'],
            app: 'Ronza', from: '+44 7700 900789', addr: '+44 7700 900789',
            it: {
                body: ['Ciao tesoro sono la mamma, ho rotto il telefono e questo è il numero nuovo, salvalo ❤️', 'Mi fai un favore? Devo pagare una bolletta oggi ma l\'app non va sul telefono nuovo. Puoi fare tu un bonifico di 390 €? Ti ridò tutto stasera'],
                why: 'Phishing (truffa "ciao mamma"): un numero nuovo che dice di essere un familiare e chiede subito soldi. Prima di tutto chiama il numero vecchio o fai una domanda che solo lei sa.',
                clues: ['Numero sconosciuto che dice di essere un familiare.', 'Chiede soldi subito.', 'Una scusa per non poter chiamare o usare l\'app.'],
            },
            en: {
                body: ['Hi sweetie it\'s mum, I broke my phone and this is my new number, save it ❤️', 'Can you do me a favour? I have to pay a bill today but the app won\'t work on the new phone. Can you send a €390 bank transfer? I\'ll pay you back tonight'],
                why: 'Phishing (the "hi mum" scam): a new number that claims to be family and asks for money right away. First call the old number or ask something only she would know.',
                clues: ['Unknown number claiming to be family.', 'Asks for money right away.', 'An excuse for not calling or using the app.'],
            },
        },
        // ---------- hard, legit (they look odd) ----------
        {
            id: 'h15', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'BancaVerde', addr: 'comunicazioni@bancaverde.example',
            it: {
                subj: 'AVVISO IMPORTANTE: modifica unilaterale delle condizioni', body: ['Gentile Cliente,', 'ai sensi della normativa vigente la informiamo che dal 1° marzo cambieranno alcune condizioni del suo conto. Il documento completo è nell\'app BancaVerde, sezione Documenti.', 'Questa e-mail non contiene link: acceda all\'app come fa di solito.'],
                why: 'Legittimo anche se suona minaccioso e burocratico: dominio giusto, nessun link e nessuna richiesta. Ti dice di usare l\'app come al solito.',
                clues: ['Dominio bancaverde.example.', 'Nessun link, nessuna richiesta di dati.', 'Il tono strano o formale non è un indizio decisivo.'],
            },
            en: {
                subj: 'IMPORTANT NOTICE: changes to your account conditions', body: ['Dear Customer,', 'as required by law, we inform you that from 1 March some conditions of your account will change. The full document is in the BancaVerde app, Documents section.', 'This e-mail contains no links: open the app the way you usually do.'],
                why: 'Legit even if it sounds threatening and bureaucratic: correct domain, no links and no request. It tells you to use the app as usual.',
                clues: ['Domain bancaverde.example.', 'No link, no request for data.', 'An odd or formal tone is not a decisive clue.'],
            },
        },
        {
            id: 'h16', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Pacchetto Express', addr: 'notifiche@pacchettoexpress.example',
            it: {
                ctx: 'Aspetti un pacco da un negozio online.',
                subj: 'Spedizione PX90377 affidata al corriere', body: ['Ciao,', 'il venditore ci ha affidato il tuo pacco. Consegna stimata: venerdì.', '[[Segui la spedizione|https://click.pacchettoexpress.example/t/PX90377]]'],
                why: 'Legittimo: il link passa da "click.pacchettoexpress.example", un sottodominio del sito vero (servono a contare i clic). Leggendo da destra il dominio è pacchettoexpress.example.',
                clues: ['Il dominio finale del link è pacchettoexpress.example.', 'Un indirizzo lungo o strano non è per forza falso: conta la parte prima della "/".', 'Nessuna richiesta.'],
            },
            en: {
                ctx: 'You are expecting a parcel from an online shop.',
                subj: 'Shipment PX90377 handed to the courier', body: ['Hi,', 'the seller has handed your parcel to us. Estimated delivery: Friday.', '[[Track shipment|https://click.pacchettoexpress.example/t/PX90377]]'],
                why: 'Legit: the link goes through "click.pacchettoexpress.example", a subdomain of the real site (used to count clicks). Read from the right, the domain is pacchettoexpress.example.',
                clues: ['The link\'s final domain is pacchettoexpress.example.', 'A long or odd address is not necessarily fake: what counts is the part before the "/".', 'No request.'],
            },
        },
        {
            id: 'h17', level: 'hard', kind: 'sms', phish: false, tags: [],
            from: 'DiarioLum', addr: 'DiarioLum',
            it: {
                ctx: 'Stamattina sei entrato a scuola alla seconda ora.',
                body: ['Assenza registrata 1a ora del 03/12. Giustificare dall\'app Diario Lumen.'],
                why: 'Legittimo: il nome del mittente è tagliato (gli SMS hanno pochi caratteri), il testo è secco, ma è coerente con quello che è successo e non ha link.',
                clues: ['Coerente con un fatto vero (sei entrato tardi).', 'Nessun link: ti manda all\'app.', 'Un nome tagliato o un testo brusco non bastano a dire phishing.'],
            },
            en: {
                ctx: 'This morning you got to school for the second lesson.',
                body: ['Absence recorded 1st lesson on 03/12. Justify it in the Diario Lumen app.'],
                why: 'Legit: the sender name is cut short (SMS names are short), the text is blunt, but it matches what happened and has no link.',
                clues: ['Matches a real event (you were late).', 'No link: it sends you to the app.', 'A truncated name or a blunt text is not enough to say phishing.'],
            },
        },
        {
            id: 'h18', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Segreteria Istituto Ponte Alto', addr: 'segreteria@pontealto.edu.example', attach: 'Circolare_112.pdf',
            it: {
                subj: 'circolare n 112 assemblea', body: ['Si comunica che il giorno 12 p.v. le lezioni termineranno alle ore 11,10 x assemblea d\'istituto, gli studenti potranno uscire previa autorizzazione gia firmata.', 'distinti saluti   La segreteria'],
                why: 'Legittimo nonostante gli errori e la scrittura frettolosa: dominio della scuola, un PDF (non un programma) e nessuna richiesta.',
                clues: ['Dominio pontealto.edu.example.', 'Allegato .pdf normale, senza doppia estensione.', 'Gli errori di scrittura da soli non dicono phishing.'],
            },
            en: {
                subj: 'notice no 112 assembly', body: ['Please be informed that on the 12th lessons will end at 11.10 due to the student assembly, students may leave with the permission already signed.', 'kind regards   The office'],
                why: 'Legit despite the mistakes and rushed writing: the school\'s domain, a PDF (not a program) and no request.',
                clues: ['Domain pontealto.edu.example.', 'Normal .pdf attachment, no double extension.', 'Writing mistakes alone do not mean phishing.'],
            },
        },
        {
            id: 'h19', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Cinestella', addr: 'info@cinestella.example',
            it: {
                subj: 'Il prezzo del tuo piano cambia', body: ['Ciao Alex,', 'dal prossimo mese il tuo piano passa da 7,99 € a 8,99 €. Non devi fare nulla: il nuovo prezzo verrà applicato in automatico.', 'Se preferisci disdire puoi farlo quando vuoi da [[Account|https://www.cinestella.example/account]].'],
                why: 'Legittimo: una notizia sgradita, ma dal dominio giusto, con il link al sito vero e senza richiesta di dati.',
                clues: ['Dominio cinestella.example anche nel link.', 'Non chiede di pagare o inserire la carta.', 'Una brutta notizia non è un indizio di phishing.'],
            },
            en: {
                subj: 'Your plan\'s price is changing', body: ['Hi Alex,', 'from next month your plan goes from €7.99 to €8.99. You do not need to do anything: the new price applies automatically.', 'If you prefer to cancel you can do it any time from [[Account|https://www.cinestella.example/account]].'],
                why: 'Legit: unwelcome news, but from the right domain, with a link to the real site and no request for data.',
                clues: ['Domain cinestella.example in the link too.', 'Does not ask you to pay or enter a card.', 'Bad news is not a sign of phishing.'],
            },
        },
        {
            id: 'h20', level: 'hard', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Luca', addr: 'Luca',
            it: {
                body: ['raga ho perso il telefono ieri sul bus 😭', 'vi scrivo dal pc di mia sorella. se vedete il mio vecchio numero che vi chiede cose strane NON sono io, non dategli niente'],
                why: 'Legittimo: un amico avvisa, scrive dal suo solito account e non chiede niente. È proprio il messaggio che ti protegge dalle truffe.',
                clues: ['Account che conosci, nessuna richiesta.', 'Nessun link, nessun codice, nessun soldo.'],
            },
            en: {
                body: ['guys I lost my phone yesterday on the bus 😭', 'writing from my sister\'s pc. if my old number asks you for weird stuff it\'s NOT me, don\'t give it anything'],
                why: 'Legit: a friend warns you, from his usual account, and asks for nothing. It is exactly the message that protects you from scams.',
                clues: ['An account you know, no request.', 'No link, no code, no money.'],
            },
        },
        {
            id: 'h21', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Pixlo', addr: 'security@pixlo.example',
            it: {
                ctx: 'Mezz\'ora fa sei entrato su Pixlo da un PC della biblioteca.',
                subj: 'Nuovo accesso al tuo account', body: ['Ciao Alex,', 'nuovo accesso da un computer a Torino, oggi alle 15:12.', 'Se eri tu non devi fare nulla. Se non eri tu, cambia la password da [[Impostazioni di sicurezza|https://www.pixlo.example/settings/security]].'],
                why: 'Legittimo: sembra uguale a un phishing ("nuovo accesso!"), ma il dominio è giusto, il link va su pixlo.example e corrisponde a una cosa che hai fatto.',
                clues: ['Dominio pixlo.example, anche nel link.', 'Coerente con il tuo accesso in biblioteca.', 'Non chiede la password nella e-mail.'],
            },
            en: {
                ctx: 'Half an hour ago you logged into Pixlo from a library computer.',
                subj: 'New sign-in to your account', body: ['Hi Alex,', 'new sign-in from a computer in Turin, today at 15:12.', 'If it was you, you do not need to do anything. If not, change your password from [[Security settings|https://www.pixlo.example/settings/security]].'],
                why: 'Legit: it looks just like a phishing one ("new sign-in!"), but the domain is right, the link goes to pixlo.example and it matches something you did.',
                clues: ['Domain pixlo.example, in the link too.', 'Matches your library login.', 'Does not ask for the password in the e-mail.'],
            },
        },
        {
            id: 'h22', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Orientamento Università di Valfiorita', addr: 'orientamento@unvalfiorita.example', qr: 'https://www.unvalfiorita.example/openday/checkin',
            it: {
                ctx: 'Ti sei iscritto all\'open day dell\'università di sabato.',
                subj: 'Il tuo biglietto per l\'open day', body: ['Ciao Alex,', 'grazie per l\'iscrizione all\'open day di sabato alle 9:30. All\'ingresso mostra questo QR code per registrare la presenza.'],
                why: 'Legittimo: non tutti i QR sono trappole. Questo porta al sito dell\'università, che hai contattato tu, e non chiede password o soldi.',
                clues: ['Il QR porta a unvalfiorita.example, lo stesso dominio del mittente.', 'Coerente con la tua iscrizione.', 'Nessuna richiesta.'],
            },
            en: {
                ctx: 'You signed up for the university open day on Saturday.',
                subj: 'Your open day ticket', body: ['Hi Alex,', 'thanks for signing up for the open day on Saturday at 9:30. Show this QR code at the entrance to check in.'],
                why: 'Legit: not every QR code is a trap. This one goes to the university\'s site, which you contacted yourself, and asks for no password or money.',
                clues: ['The QR code goes to unvalfiorita.example, the same domain as the sender.', 'Matches your sign-up.', 'No request.'],
            },
        },
        {
            id: 'h23', level: 'hard', kind: 'sms', phish: false, tags: [],
            from: 'Orbita', addr: 'Orbita',
            it: {
                ctx: 'Settimana scorsa hai restituito delle scarpe comprate su Bazar Orbita.',
                body: ['Bazar Orbita: reso accettato. Rimborso di 24,90 € sul metodo di pagamento originale entro 5 giorni lavorativi.'],
                why: 'Legittimo: un rimborso vero torna da solo sul metodo che hai usato. Non chiede carta, dati o link.',
                clues: ['Nessun link e nessuna richiesta di dati.', 'Coerente con il reso che hai fatto.'],
            },
            en: {
                ctx: 'Last week you returned some shoes bought on Bazar Orbita.',
                body: ['Bazar Orbita: return accepted. €24.90 refund to the original payment method within 5 working days.'],
                why: 'Legit: a real refund goes back on its own to the method you used. It asks for no card, data or link.',
                clues: ['No link and no request for data.', 'Matches the return you made.'],
            },
        },
        {
            id: 'h24', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'CoinBrio Security', addr: 'security@coinbrio.example',
            it: {
                ctx: 'Sei in gita a Lisbona con la classe e hai provato ad aprire CoinBrio.',
                subj: 'Abbiamo bloccato un accesso dal Portogallo', body: ['Ciao Alex,', 'abbiamo bloccato un tentativo di accesso da Lisbona, Portogallo. Se eri tu, apri l\'app CoinBrio e conferma da lì.', 'Non ti chiederemo mai la password, i codici o le parole di recupero.'],
                why: 'Legittimo: dominio giusto, nessun link, ti manda all\'app e corrisponde a quello che hai fatto (eri davvero a Lisbona).',
                clues: ['Dominio coinbrio.example.', 'Nessun link: conferma dall\'app.', 'Coerente con la situazione.'],
            },
            en: {
                ctx: 'You are on a school trip in Lisbon and you tried to open CoinBrio.',
                subj: 'We blocked a sign-in from Portugal', body: ['Hi Alex,', 'we blocked a sign-in attempt from Lisbon, Portugal. If it was you, open the CoinBrio app and confirm there.', 'We will never ask for your password, codes or recovery words.'],
                why: 'Legit: correct domain, no link, it sends you to the app and matches what you did (you really were in Lisbon).',
                clues: ['Domain coinbrio.example.', 'No link: confirm in the app.', 'Matches the situation.'],
            },
        },
        {
            id: 'h25', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Telefonia Aurora', addr: 'fatture@auroramobile.example', attach: { it: 'Fattura_novembre.pdf', en: 'Invoice_November.pdf' },
            it: {
                ctx: 'Ogni mese ti arriva la bolletta del telefono via e-mail.',
                subj: 'La tua fattura di novembre', body: ['Ciao Alex,', 'in allegato la fattura di novembre: 9,99 €, addebitata sul tuo conto il giorno 5 come sempre.'],
                why: 'Legittimo: una fattura che ti aspetti, dal dominio giusto, con un PDF normale e nessuna richiesta di pagamento extra.',
                clues: ['Dominio auroramobile.example.', 'Allegato .pdf atteso, nessuna doppia estensione.', 'Nessun pagamento da fare a mano.'],
            },
            en: {
                ctx: 'Every month your phone bill arrives by e-mail.',
                subj: 'Your November invoice', body: ['Hi Alex,', 'attached is your November invoice: €9.99, charged to your account on the 5th as always.'],
                why: 'Legit: an invoice you expect, from the right domain, with a normal PDF and no request for an extra payment.',
                clues: ['Domain auroramobile.example.', 'Expected .pdf attachment, no double extension.', 'Nothing to pay by hand.'],
            },
        },
        {
            id: 'h26', level: 'hard', kind: 'sms', phish: false, tags: [],
            from: 'WiFi Bibl', addr: 'WiFi Bibl',
            it: {
                ctx: 'Nella pagina del Wi-Fi della biblioteca civica hai appena scritto il tuo numero di telefono.',
                body: ['Wi-Fi Biblioteca Civica: il tuo codice di accesso è 5521, valido 24 ore.'],
                why: 'Legittimo: il codice l\'hai chiesto tu e va scritto solo nella pagina del Wi-Fi. Mittente abbreviato e testo secco non sono un problema.',
                clues: ['Arriva subito dopo la tua richiesta.', 'Nessun link, non chiede di girare il codice a qualcuno.'],
            },
            en: {
                ctx: 'On the public library\'s Wi-Fi page you just typed your phone number.',
                body: ['Public Library Wi-Fi: your access code is 5521, valid for 24 hours.'],
                why: 'Legit: you asked for the code and it only goes into the Wi-Fi page. A short sender name and a blunt text are not a problem.',
                clues: ['It arrives right after your request.', 'No link, does not ask you to pass the code to anyone.'],
            },
        },
        // ---------- batch a2: university, scholarships, Erasmus, internships, tickets ----------
        {
            id: 'a2-01', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'payment', 'urgency'],
            from: 'Segreteria Valfiorita', addr: 'tasse@unvalfiorita-pagamenti.test',
            it: {
                subj: 'Tasse universitarie: pagamento in ritardo', body: ['Gentile studente,', 'risulta una rata delle tasse d\'iscrizione non pagata: 340,00 €. Se il pagamento non arriva entro 48 ore la tua iscrizione verrà sospesa e perderai gli esami di gennaio.', '[[Paga la rata ora|https://unvalfiorita-pagamenti.test/tasse]]'],
                why: 'Phishing: l\'università incassa le tasse dal portale dello studente, non con un link in una e-mail. Il dominio è unvalfiorita-pagamenti.test, non unvalfiorita.example. La minaccia di perdere gli esami serve a farti pagare subito con la carta.',
                clues: ['Dominio unvalfiorita-pagamenti.test invece di unvalfiorita.example.', 'Il link porta a una pagina di pagamento esterna.', 'Minaccia: iscrizione sospesa ed esami persi in 48 ore.'],
            },
            en: {
                subj: 'University fees: late payment', body: ['Dear student,', 'a fee instalment of €340.00 is unpaid. If the payment does not arrive within 48 hours your enrolment will be suspended and you will lose the January exams.', '[[Pay the instalment now|https://unvalfiorita-pagamenti.test/tasse]]'],
                why: 'Phishing: the university collects fees through the student portal, not through a link in an e-mail. The domain is unvalfiorita-pagamenti.test, not unvalfiorita.example. The threat of losing exams is there to make you pay by card straight away.',
                clues: ['Domain unvalfiorita-pagamenti.test instead of unvalfiorita.example.', 'The link goes to an outside payment page.', 'Threat: enrolment suspended and exams lost within 48 hours.'],
            },
        },
        {
            id: 'a2-02', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Segreteria Valfiorita', addr: 'segreteria@unvalfiorita.example',
            it: {
                ctx: 'Sei iscritto al secondo anno di Economia all\'Università di Valfiorita.',
                subj: 'Promemoria: rata di dicembre', body: ['Ciao Alex,', 'ti ricordiamo che la seconda rata delle tasse scade il 15 dicembre. Puoi pagarla come ogni anno dall\'area studenti, dove trovi anche il bollettino.', '[[Area studenti|https://studenti.unvalfiorita.example/tasse]]'],
                why: 'Legittimo: dominio dell\'università, ti rimanda all\'area studenti che usi già e non ti chiede di inserire la carta in una e-mail.',
                clues: ['Dominio unvalfiorita.example, anche nel link.', 'Ti rimanda al portale che usi ogni anno.', 'Nessuna minaccia né richiesta di dati.'],
            },
            en: {
                ctx: 'You are enrolled in the second year of Economics at Valfiorita University.',
                subj: 'Reminder: December instalment', body: ['Hi Alex,', 'a reminder that the second instalment of fees is due on 15 December. You can pay it as every year from the student area, where you also find the payment slip.', '[[Student area|https://studenti.unvalfiorita.example/tasse]]'],
                why: 'Legit: the university\'s domain, it sends you to the student area you already use and does not ask you to put your card into an e-mail.',
                clues: ['Domain unvalfiorita.example, in the link too.', 'It sends you to the portal you use every year.', 'No threat and no card request in the e-mail.'],
            },
        },
        {
            id: 'a2-03', level: 'easy', kind: 'sms', phish: true, tags: ['prize', 'data', 'urgency'],
            from: '+44 7700 900211', addr: '+44 7700 900211',
            it: {
                body: ['Borsa di studio: sei idoneo, accredito di 1.200 €. Conferma il tuo IBAN entro oggi: [[https://borse-studio-conferma.test/iban]]'],
                why: 'Phishing: le borse di studio non si confermano via SMS e non arrivano da numeri esteri. Il link porta a un dominio finto e l\'IBAN serve a dirottare il pagamento o a rubare i dati del conto.',
                clues: ['Numero estero per una borsa di studio.', 'Dominio finto: borse-studio-conferma.test.', 'Chiede l\'IBAN entro oggi.'],
            },
            en: {
                body: ['Scholarship: you are eligible, credit of €1,200. Confirm your IBAN by today: [[https://borse-studio-conferma.test/iban]]'],
                why: 'Phishing: scholarships are not confirmed by SMS and do not come from foreign numbers. The link goes to a fake domain, and the IBAN is there to redirect the payment or steal your account details.',
                clues: ['Foreign number for a scholarship.', 'Fake domain: borse-studio-conferma.test.', 'Asks for your IBAN by today.'],
            },
        },
        {
            id: 'a2-04', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Ufficio Diritto allo Studio', addr: 'dsu.graduatorie@unvalfiorita.example',
            it: {
                subj: 'GRADUATORIA BORSE: PUBBLICATA!!! controlla lo stato', body: ['Gentili studenti,', 'SI COMUNICA che la graduatoria provvisoria delle borse è on line. non serve fare domanda di nuovo, non serve pagare niente, l\'esito lo vedi sul portale con le tue credenziali di sempre.', '[[Graduatoria|https://www.unvalfiorita.example/borse/graduatoria]]'],
                why: 'Legittimo anche se il tono è urlato e disordinato: dominio dell\'università, il link va su unvalfiorita.example e il messaggio dice esplicitamente di non pagare nulla.',
                clues: ['Dominio unvalfiorita.example, anche nel link.', 'Scrive che non c\'è nulla da pagare: l\'opposto di una truffa.', 'Un tono urlato o scorretto non basta a dire phishing.'],
            },
            en: {
                subj: 'SCHOLARSHIP RANKING: PUBLISHED!!! check your status', body: ['Dear students,', 'PLEASE NOTE the provisional scholarship ranking is now online. you do not need to apply again, you do not need to pay anything, you see the result on the portal with your usual login.', '[[Ranking|https://www.unvalfiorita.example/borse/graduatoria]]'],
                why: 'Legit even though the tone is shouty and messy: the university\'s domain, the link goes to unvalfiorita.example, and the message explicitly says you have nothing to pay.',
                clues: ['Domain unvalfiorita.example, in the link too.', 'It says there is nothing to pay: the opposite of a scam.', 'A shouty or sloppy tone is not enough to call it phishing.'],
            },
        },
        {
            id: 'a2-05', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'payment', 'urgency'],
            from: 'Ufficio Mobilità Internazionale', addr: 'erasmus@unvalfiorita.example.mobilita-portale.test',
            it: {
                ctx: 'Hai fatto domanda per un Erasmus a Lisbona e stai aspettando l\'esito.',
                subj: 'Erasmus Lisbona: conferma la sede entro 48 ore', body: ['Gentile studente,', 'la sua candidatura per la sede di Lisbona è stata accettata. Per confermare il posto è richiesto il deposito di una polizza assicurativa di 180 €, rimborsabile a fine mobilità.', 'Conferma e paga qui: [[www.unvalfiorita.example/erasmus|https://unvalfiorita.example.mobilita-portale.test/conferma]]'],
                why: 'Phishing ben scritto: la destinazione finisce su "mobilita-portale.test", e "unvalfiorita.example" è solo l\'inizio del nome. Nessun ufficio serio chiede un pagamento con un link per confermare un posto.',
                clues: ['Il dominio vero è mobilita-portale.test (si legge da destra).', 'Chiede 180 € con la carta per confermare il posto.', 'Scadenza di 48 ore per una decisione che di solito si prende con calma.'],
            },
            en: {
                ctx: 'You applied for an Erasmus placement in Lisbon and you are waiting for the result.',
                subj: 'Erasmus Lisbon: confirm your place within 48 hours', body: ['Dear student,', 'your application for the Lisbon placement has been accepted. To confirm your place you must pay a €180 insurance deposit, refunded at the end of the mobility.', 'Confirm and pay here: [[www.unvalfiorita.example/erasmus|https://unvalfiorita.example.mobilita-portale.test/conferma]]'],
                why: 'Well-written phishing: the destination ends on "mobilita-portale.test", and "unvalfiorita.example" is only the start of the name. No serious office asks you to pay through a link to confirm a place.',
                clues: ['The real domain is mobilita-portale.test (read it from the right).', 'Asks for €180 by card to confirm the place.', 'A 48-hour deadline for a decision that is usually made calmly.'],
            },
        },
        {
            id: 'a2-06', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Chiara', addr: 'Chiara',
            it: {
                body: ['Ehi! Hai visto che l\'ufficio mobilità ha pubblicato la lista dei posti Erasmus?', 'Io sono in lista per Valencia 🤞 ma dicono di controllare il sito della segreteria, non il gruppo.'],
                why: 'Legittimo: un\'amica che ti aggiorna con parole sue, senza link, senza soldi, e ti rimanda al sito ufficiale invece di passarti un collegamento.',
                clues: ['Nessun link e nessuna richiesta.', 'Ti rimanda al sito ufficiale.', 'Tono normale per quella persona.'],
            },
            en: {
                body: ['Hey! Did you see the mobility office published the Erasmus placement list?', 'I\'m on the list for Valencia 🤞 but they say to check the secretary\'s site, not the group.'],
                why: 'Legit: a friend updating you in her own words, with no link and no money, and sending you to the official site instead of passing on a link.',
                clues: ['No link and no request.', 'It sends you to the official site.', 'A normal tone for that person.'],
            },
        },
        {
            id: 'a2-07', level: 'hard', kind: 'chat', phish: true, tags: ['data', 'payment', 'urgency'],
            app: 'Ronza', from: 'lumina_hr', addr: '@lumina_hr',
            it: {
                ctx: 'Due settimane fa hai fatto un colloquio online con Stellaria Tech.',
                body: ['Ciao Alex! Siamo felici di dirti che lo stage come sviluppatore junior è tuo 🎉', 'Per attivare il contratto ci servono copia del passaporto e il tuo IBAN entro domani, così il primo rimborso arriva a fine mese. Puoi mandarli qui in chat?'],
                why: 'Phishing: l\'azienda può essere vera, ma il messaggio arriva da un profilo chat qualsiasi. Nessun contratto si attiva mandando passaporto e IBAN in chat: sono i dati che servono per aprire conti a tuo nome.',
                clues: ['Un profilo chat non è un canale aziendale ufficiale.', 'Chiede passaporto e IBAN in chat.', 'Scadenza "entro domani" e un rimborso promesso a fine mese.'],
            },
            en: {
                ctx: 'Two weeks ago you had an online interview with Stellaria Tech.',
                body: ['Hi Alex! We are happy to tell you the junior developer internship is yours 🎉', 'To activate the contract we need a copy of your passport and your IBAN by tomorrow, so the first payment arrives at the end of the month. Can you send them here in chat?'],
                why: 'Phishing: the company may be real, but the message comes from a random chat profile. No contract is activated by sending a passport and an IBAN in a chat: those are the details needed to open accounts in your name.',
                clues: ['A chat profile is not an official company channel.', 'Asks for passport and IBAN in chat.', 'Deadline "by tomorrow" and a payment promised at the end of the month.'],
            },
        },
        {
            id: 'a2-08', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Stellaria Tech', addr: 'risorse@stellariatech.example',
            it: {
                ctx: 'Hai fatto un colloquio online con Stellaria Tech la settimana scorsa.',
                subj: 'Esito del colloquio: stage junior', body: ['Ciao Alex,', 'grazie per il colloquio di martedì. Ti proponiamo uno stage di sei mesi in sede a Valfiorita, con rimborso spese di 600 € al mese.', 'Il contratto si firma di persona in ufficio. Rispondi a questa e-mail per fissare la data.'],
                why: 'Legittimo: segue un colloquio che hai fatto, dal dominio dell\'azienda, senza link, e la firma avviene di persona in ufficio.',
                clues: ['Dominio stellariatech.example.', 'Coerente con il colloquio che hai fatto.', 'Il contratto si firma in ufficio, non in chat.'],
            },
            en: {
                ctx: 'Last week you had an online interview with Stellaria Tech.',
                subj: 'Interview result: junior internship', body: ['Hi Alex,', 'thanks for the interview on Tuesday. We offer you a six-month internship at our Valfiorita office, with a €600 monthly expense allowance.', 'The contract is signed in person at the office. Reply to this e-mail to set a date.'],
                why: 'Legit: it follows an interview you really had, comes from the company\'s domain, has no link, and the signing happens in person at the office.',
                clues: ['Domain stellariatech.example.', 'Matches the interview you had.', 'The contract is signed at the office, not in a chat.'],
            },
        },
        {
            id: 'a2-09', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'data', 'payment', 'prize'],
            from: 'Ufficio Stage Italia', addr: 'stage.lavoro@stellaria-jobs.test',
            it: {
                subj: 'Stage retribuito 900 € al mese: invia i documenti', body: ['Ciao!', 'abbiamo visto il tuo profilo: hai i requisiti per uno stage retribuito da 900 € al mese, anche da casa. Per partire invia la scansione della carta d\'identità e il codice fiscale rispondendo a questa e-mail.', 'Dopo la verifica ti chiederemo 35 € di spese di pratica: [[Paga le spese di pratica|https://stellaria-jobs.test/pratica]]'],
                why: 'Phishing: uno stage molto pagato, a distanza e senza colloquio, che chiede documenti via e-mail e poi 35 € di "spese". I documenti servono per aprire conti e chiedere prestiti a tuo nome.',
                clues: ['Stage molto pagato senza colloquio né contatto vero.', 'Chiede carta d\'identità e codice fiscale via e-mail.', 'Dominio stellaria-jobs.test, non stellariatech.example.', 'Chiede 35 € di "spese" da pagare con la carta.'],
            },
            en: {
                subj: 'Paid internship €900 a month: send your documents', body: ['Hi!', 'we have seen your profile: you meet the requirements for a paid internship of €900 a month, from home. To start, send a scan of your ID card and your tax code by replying to this e-mail.', 'After the check we will ask for €35 of handling fees: [[Pay the handling fees|https://stellaria-jobs.test/pratica]]'],
                why: 'Phishing: a very well-paid internship, at a distance and with no interview, that asks for documents by e-mail and then €35 of "fees". The documents are there to open accounts and take loans in your name.',
                clues: ['Very well-paid internship with no interview or real contact.', 'Asks for ID card and tax code by e-mail.', 'Domain stellaria-jobs.test, not stellariatech.example.', 'Asks for €35 of "fees" to pay by card.'],
            },
        },
        {
            id: 'a2-10', level: 'hard', kind: 'sms', phish: false, tags: [],
            from: 'TicketLuna', addr: 'TicketLuna',
            it: {
                ctx: 'Hai messo in vendita il tuo biglietto per il concerto di sabato sull\'app TicketLuna.',
                body: ['TicketLuna: il tuo biglietto per il concerto di sabato è stato venduto. Il pagamento di 42,00 € arriverà sul conto entro 3 giorni. Dettagli nell\'app.'],
                why: 'Legittimo: conferma una vendita che hai fatto tu sull\'app, non contiene link e ti manda all\'app per i dettagli. Un SMS secco non è phishing da solo.',
                clues: ['Nessun link e nessuna richiesta.', 'Parla di una vendita che hai fatto tu.', 'Ti rimanda all\'app, non a un sito esterno.'],
            },
            en: {
                ctx: 'You put your ticket for Saturday\'s concert up for sale on the TicketLuna app.',
                body: ['TicketLuna: your ticket for Saturday\'s concert has sold. The €42.00 payout will reach your account within 3 days. Details in the app.'],
                why: 'Legit: it confirms a sale you made yourself on the app, has no link and sends you to the app for details. A blunt SMS is not phishing on its own.',
                clues: ['No link and no request.', 'Talks about a sale you made yourself.', 'It sends you to the app, not to an outside site.'],
            },
        },
        // ---------- batch a2: marketplace, parcel lockers, gaming, top-ups ----------
        {
            id: 'a2-11', level: 'easy', kind: 'chat', phish: true, tags: ['payment', 'domain', 'link'],
            app: 'Riusalo', from: 'bici_compra_77', addr: '@bici_compra_77',
            it: {
                ctx: 'Hai messo in vendita una bici su Riusalo. Il compratore ti scrive in chat.',
                body: ['Ok la bici la prendo! Ti pago tramite corriere: il fattorino ti porta i soldi, ma prima devi attivare il ritiro. Ti mando il link che genera l\'etichetta:', '[[Attiva il ritiro sicuro|https://riusalo-corriere.test/ritiro]]', 'Inserisci i dati della carta per ricevere i soldi.'],
                why: 'Phishing: chi compra davvero non ti chiede mai di inserire la carta per ricevere denaro. Il "pagamento col corriere" è la truffa classica: il link porta a una pagina che ruba i dati della carta.',
                clues: ['Vuole pagare "col corriere": i soldi non passano da un link.', 'Ti chiede i dati della carta per ricevere denaro.', 'Link a riusalo-corriere.test, non al sito di Riusalo.'],
            },
            en: {
                ctx: 'You put a bike up for sale on Riusalo. The buyer writes to you in chat.',
                body: ['Ok I\'ll take the bike! I\'ll pay you by courier: the courier brings the money, but first you have to activate the pickup. I\'m sending you the link that creates the label:', '[[Activate secure pickup|https://riusalo-corriere.test/ritiro]]', 'Enter your card details to receive the money.'],
                why: 'Phishing: a real buyer never asks you to enter your card details to receive money. "Paying by courier" is the classic scam: the link leads to a page that steals your card data.',
                clues: ['They want to pay "by courier": money does not travel through a link.', 'Asks for your card details to receive money.', 'Link to riusalo-corriere.test, not Riusalo\'s site.'],
            },
        },
        {
            id: 'a2-12', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Riusalo', from: 'giorgia_bici', addr: '@giorgia_bici',
            it: {
                ctx: 'Hai messo in vendita una bici su Riusalo. Una compratrice ti scrive in chat.',
                body: ['Ciao, è ancora disponibile la bici? Il freno posteriore funziona? 🚲', 'Se ti va ci vediamo sabato alla stazione, pago in contanti e la provo sul posto.'],
                why: 'Legittimo: una compratrice che fa domande concrete sulla bici e propone di vedersi in un posto pubblico, pagando in contanti. Niente link, niente dati, niente corriere.',
                clues: ['Domande concrete sul prodotto.', 'Incontro di persona in un luogo pubblico.', 'Nessun link e nessuna richiesta di dati.'],
            },
            en: {
                ctx: 'You put a bike up for sale on Riusalo. A buyer writes to you in chat.',
                body: ['Hi, is the bike still available? Does the rear brake work? 🚲', 'If you like, we can meet on Saturday at the station, I\'ll pay cash and try it on the spot.'],
                why: 'Legit: a buyer who asks concrete questions about the bike and suggests meeting in a public place, paying cash. No link, no data, no courier.',
                clues: ['Concrete questions about the product.', 'Meeting in person in a public place.', 'No link and no request for data.'],
            },
        },
        {
            id: 'a2-13', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'payment'],
            from: 'Riusalo Pagamenti', addr: 'pagamenti@riusa1o.example',
            it: {
                ctx: 'Hai venduto un tavolo su Riusalo e il compratore ha scelto il pagamento tramite corriere.',
                subj: 'Pagamento tramite corriere: conferma il ritiro', body: ['Ciao Alex,', 'il tuo acquirente ha scelto il pagamento tramite corriere. Il corriere ritirerà il tavolo domani mattina, ma prima devi confermare il ritiro e i dati di accredito.', '[[www.riusalo.example/ordini|https://riusa1o.example/pagamento/ordine]]'],
                why: 'Phishing difficile: il dominio è riusa1o.example, con un "1" al posto della "l". Il testo del link mostra il sito vero, ma porta altrove. Il pagamento tramite corriere non si conferma con un link.',
                clues: ['Dominio con "1" al posto della "l": riusa1o.example.', 'Il testo del link è diverso dalla destinazione.', 'Chiede i dati di accredito per "ricevere" i soldi.'],
            },
            en: {
                ctx: 'You sold a table on Riusalo and the buyer chose courier payment.',
                subj: 'Courier payment: confirm the pickup', body: ['Hi Alex,', 'your buyer chose payment by courier. The courier will collect the table tomorrow morning, but first you must confirm the pickup and your payout details.', '[[www.riusalo.example/ordini|https://riusa1o.example/pagamento/ordine]]'],
                why: 'Hard phishing: the domain is riusa1o.example, with a "1" instead of the "l". The link text shows the real site, but it goes elsewhere. Payment by courier is not confirmed through a link.',
                clues: ['Domain with a "1" instead of the "l": riusa1o.example.', 'The link text differs from where it goes.', 'Asks for payout details to "receive" the money.'],
            },
        },
        {
            id: 'a2-14', level: 'easy', kind: 'sms', phish: true, tags: ['payment', 'domain', 'link'],
            from: 'PaccoBox', addr: 'PaccoBox',
            it: {
                body: ['PaccoBox: il tuo pacco è nell\'armadietto 14. Codice di ritiro 83-29-07. Per sbloccarlo paga 0,50 € di deposito: [[https://paccobox-sblocco.test/deposito]]'],
                why: 'Phishing: il codice di ritiro è gratis e non si paga con un link. Il "deposito" da 0,50 € serve a prendere la carta, e il dominio paccobox-sblocco.test non è quello del servizio.',
                clues: ['Un codice di ritiro non richiede un pagamento.', 'Dominio finto: paccobox-sblocco.test.', 'Una cifra piccola per non farti sospettare.'],
            },
            en: {
                body: ['PaccoBox: your parcel is in locker 14. Pickup code 83-29-07. To unlock it, pay a €0.50 deposit: [[https://paccobox-sblocco.test/deposito]]'],
                why: 'Phishing: a pickup code is free and is never paid for through a link. The €0.50 "deposit" is there to get your card, and the domain paccobox-sblocco.test is not the service\'s.',
                clues: ['A pickup code never requires payment.', 'Fake domain: paccobox-sblocco.test.', 'A tiny amount so you do not get suspicious.'],
            },
        },
        {
            id: 'a2-15', level: 'easy', kind: 'sms', phish: false, tags: [],
            from: 'PaccoBox', addr: 'PaccoBox',
            it: {
                ctx: 'Al momento dell\'ordine hai scelto il ritiro in armadietto.',
                body: ['PaccoBox: il tuo pacco è pronto nell\'armadietto 9 della stazione. Codice di ritiro 40-16-52, valido 3 giorni. Nessun pagamento richiesto.'],
                why: 'Legittimo: arriva dopo che hai scelto l\'armadietto, dà il codice e non chiede soldi né link. Il codice si usa solo sul display dell\'armadietto.',
                clues: ['Coerente con l\'ordine che hai fatto.', 'Nessun link e nessun pagamento.', 'Il codice si usa solo davanti all\'armadietto.'],
            },
            en: {
                ctx: 'When you placed the order you chose locker pickup.',
                body: ['PaccoBox: your parcel is ready in locker 9 at the station. Pickup code 40-16-52, valid for 3 days. No payment required.'],
                why: 'Legit: it arrives after you chose the locker, gives the code and asks for no money or link. The code is only used on the locker\'s screen.',
                clues: ['Matches the order you placed.', 'No link and no payment.', 'The code is only used in front of the locker.'],
            },
        },
        {
            id: 'a2-16', level: 'hard', kind: 'email', phish: true, tags: ['link', 'domain', 'credentials'],
            from: 'PaccoBox Ritiri', addr: 'ritiri@paccobox.example',
            it: {
                ctx: 'Hai un pacco da ritirare e hai scelto l\'armadietto online.',
                subj: 'Il tuo armadietto è pronto: accedi per sbloccarlo', body: ['Ciao Alex,', 'il tuo pacco è pronto nell\'armadietto 22. Per sbloccare l\'apertura accedi con le credenziali del tuo account PaccoBox.', '[[paccobox.example/armadietto|https://paccobox-armadietti.test/login]]'],
                why: 'Phishing: il mittente è giusto, ma il link mostra "paccobox.example" mentre porta a paccobox-armadietti.test. Un armadietto non si sblocca accedendo con la password da un\'e-mail: il codice si legge sul display.',
                clues: ['Il testo del link non coincide con la destinazione.', 'Dominio vero: paccobox-armadietti.test.', 'Chiede le credenziali del tuo account.'],
            },
            en: {
                ctx: 'You have a parcel to collect and you chose the online locker.',
                subj: 'Your locker is ready: log in to unlock it', body: ['Hi Alex,', 'your parcel is ready in locker 22. To unlock it, log in with your PaccoBox account credentials.', '[[paccobox.example/armadietto|https://paccobox-armadietti.test/login]]'],
                why: 'Phishing: the sender is right, but the link shows "paccobox.example" while it goes to paccobox-armadietti.test. A locker is not unlocked by logging in with your password from an e-mail: the code is read on the display.',
                clues: ['The link text does not match its destination.', 'Real domain: paccobox-armadietti.test.', 'Asks for your account credentials.'],
            },
        },
        {
            id: 'a2-17', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Pixelforge', addr: 'ordini@pixelforge.example', attach: 'Ricevuta_PF8812.pdf',
            it: {
                ctx: 'Ieri sera hai comprato un gioco su Pixelforge.',
                subj: 'Ricevuta ordine PF-8812: Cosmic Racers Deluxe', body: ['Ciao Alex,', 'grazie per l\'acquisto di Cosmic Racers Deluxe (19,99 €, carta che termina in 4417). La ricevuta è in allegato. Il gioco è già nella tua libreria: non devi fare nulla.', '[[Libreria giochi|https://www.pixelforge.example/libreria]]'],
                why: 'Legittimo: la ricevuta di un acquisto che hai fatto tu, dal dominio del negozio. L\'allegato è un PDF normale, non un programma, e il gioco è già nel tuo account.',
                clues: ['Dominio pixelforge.example, anche nel link.', 'Allegato .pdf normale, senza doppia estensione.', 'Il gioco è già nella libreria: nessuna azione richiesta.'],
            },
            en: {
                ctx: 'Last night you bought a game on Pixelforge.',
                subj: 'Receipt for order PF-8812: Cosmic Racers Deluxe', body: ['Hi Alex,', 'thanks for buying Cosmic Racers Deluxe (€19.99, card ending in 4417). The receipt is attached. The game is already in your library: you don\'t need to do anything.', '[[Game library|https://www.pixelforge.example/libreria]]'],
                why: 'Legit: a receipt for a purchase you made, from the shop\'s domain. The attachment is a normal PDF, not a program, and the game is already in your account.',
                clues: ['Domain pixelforge.example, in the link too.', 'Normal .pdf attachment, no double extension.', 'The game is already in the library: no action needed.'],
            },
        },
        {
            id: 'a2-18', level: 'easy', kind: 'chat', phish: true, tags: ['prize', 'credentials', 'domain', 'link'],
            app: 'Ronza', from: 'SkinKing_IT', addr: '@skinking_it',
            it: {
                body: ['Ehi! Ho una skin dorata rarissima, te la regalo se vuoi 😎', 'Mi basta la password del tuo account per trasferirtela, poi te la rimando. Oppure riscattala qui: [[https://pixelforge-skin.test/riscatto]]'],
                why: 'Phishing: nessuno regala skin rare e nessuno ha bisogno della tua password per "trasferire" un oggetto. Con la password ti rubano l\'account, e la skin è solo l\'esca.',
                clues: ['Regalo troppo bello per essere vero.', 'Chiede la password del tuo account.', 'Link a pixelforge-skin.test, dominio finto.'],
            },
            en: {
                body: ['Hey! I have a super rare gold skin, I\'ll give it to you if you want 😎', 'I just need your account password to transfer it, then I\'ll send your account back. Or claim it here: [[https://pixelforge-skin.test/riscatto]]'],
                why: 'Phishing: nobody gives away rare skins, and nobody needs your password to "transfer" an item. With the password they take over the account, and the skin is just the bait.',
                clues: ['A gift too good to be true.', 'Asks for your account password.', 'Link to pixelforge-skin.test, a fake domain.'],
            },
        },
        {
            id: 'a2-19', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Ricaricami', addr: 'ricevute@ricaricami.example',
            it: {
                ctx: 'Oggi hai ricaricato le gemme del tuo gioco su Ricaricami.',
                subj: 'RICARICA OK!!! 1.000 gemme ✅', body: ['Ciao Alex,', 'la ricarica di 1.000 gemme per Cosmic Racers Deluxe è completata e le gemme sono già nel gioco. Hai pagato 9,99 € con il metodo di pagamento salvato. Non serve nessuna azione.', '[[Storico ordini|https://www.ricaricami.example/ordini]]'],
                why: 'Legittimo anche se l\'oggetto è tutto maiuscole: è la ricevuta di una ricarica che hai fatto tu, dal dominio del negozio. Non chiede la password del gioco né la carta.',
                clues: ['Dominio ricaricami.example anche nel link.', 'Coerente con una ricarica che hai fatto.', 'Non chiede la password del gioco.'],
            },
            en: {
                ctx: 'Today you topped up your game gems on Ricaricami.',
                subj: 'TOP-UP OK!!! 1,000 gems ✅', body: ['Hi Alex,', 'the top-up of 1,000 gems for Cosmic Racers Deluxe is complete and the gems are already in the game. You paid €9.99 with the payment method you saved. No action is needed.', '[[Order history|https://www.ricaricami.example/ordini]]'],
                why: 'Legit even though the subject is all capitals: it is the receipt for a top-up you made, from the shop\'s domain. It does not ask for your game password or your card.',
                clues: ['Domain ricaricami.example, in the link too.', 'Matches a top-up you made.', 'Does not ask for the game password.'],
            },
        },
        {
            id: 'a2-20', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'credentials', 'urgency'],
            from: 'Pixelforge Sicurezza', addr: 'sicurezza@pixelforge-verifica.test',
            it: {
                subj: 'Il tuo account è sotto revisione per scambi vietati', body: ['Ciao Alex,', 'il sistema antifrode ha segnalato scambi di skin non consentiti dal tuo account. Se non confermi la tua identità entro 24 ore l\'account verrà chiuso insieme a tutti gli acquisti.', 'Conferma ora con il codice che ti abbiamo inviato via e-mail e la password del tuo account: [[Verifica identità|https://pixelforge-verifica.test/identita]]'],
                why: 'Phishing ben fatto: usa il nome del gioco, un\'accusa credibile e un termine preciso. Ma il dominio è pixelforge-verifica.test e la verifica chiede la password, cosa che nessun servizio antifrode fa.',
                clues: ['Dominio pixelforge-verifica.test invece del sito del gioco.', 'Chiede la password del tuo account per "verificare".', 'Accusa e scadenza di 24 ore per farti agire in fretta.'],
            },
            en: {
                subj: 'Your account is under review for banned trades', body: ['Hi Alex,', 'our anti-fraud system flagged trades of skins not allowed on your account. If you do not confirm your identity within 24 hours the account will be closed along with all your purchases.', 'Confirm now with the code we sent you by e-mail and your account password: [[Verify identity|https://pixelforge-verifica.test/identita]]'],
                why: 'Well-made phishing: it uses the game\'s name, a believable accusation and a precise term. But the domain is pixelforge-verifica.test, and the check asks for your password, which no anti-fraud team does.',
                clues: ['Domain pixelforge-verifica.test instead of the game\'s site.', 'Asks for your account password to "verify".', 'Accusation and a 24-hour deadline to make you act fast.'],
            },
        },
        // ---------- batch a2: giveaways, romance, sextortion bluff, tech support, look-alike legit ----------
        {
            id: 'a2-21', level: 'easy', kind: 'chat', phish: true, tags: ['prize', 'payment', 'domain', 'link'],
            app: 'Pixlo', from: 'Noemi Lumen', addr: '@noemi_lumen_official',
            it: {
                ctx: 'Qualche giorno fa hai commentato il giveaway di una creator su Pixlo.',
                body: ['Ciaooo!! Sei il vincitore del mio giveaway da 500 € in buoni 🎉🎉', 'Per ritirare il premio paga solo 9,90 € di spese di spedizione: [[https://noemi-giveaway.test/ritiro]]'],
                why: 'Phishing: i giveaway veri non chiedono soldi per il premio e non scrivono in privato a caso. Il link porta a un dominio che non è quello della creator, e le "spese" pagate con la carta sono il vero premio dei truffatori.',
                clues: ['Premio enorme annunciato in un messaggio privato.', 'Chiede 9,90 € di spedizione con la carta.', 'Dominio noemi-giveaway.test, non il profilo ufficiale.'],
            },
            en: {
                ctx: 'A few days ago you commented on a creator\'s giveaway on Pixlo.',
                body: ['Heyyy!! You are the winner of my €500 voucher giveaway 🎉🎉', 'To claim the prize just pay €9.90 of shipping: [[https://noemi-giveaway.test/ritiro]]'],
                why: 'Phishing: real giveaways do not ask for money to claim the prize, and winners are not messaged out of the blue. The link goes to a domain that is not the creator\'s, and the "shipping" paid by card is the scammers\' real prize.',
                clues: ['Huge prize announced in a private message.', 'Asks for €9.90 shipping by card.', 'Domain noemi-giveaway.test, not the official profile.'],
            },
        },
        {
            id: 'a2-22', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Noemi Lumen', addr: 'newsletter@noemilumen.example',
            it: {
                ctx: 'Ti sei iscritto alla newsletter della creator Noemi Lumen.',
                subj: 'Giveaway di domenica: come funziona', body: ['Ciao a tutti,', 'domenica annunciamo i vincitori del giveaway direttamente nel post, non in privato. Non serve pagare nulla per il premio e non ti scriveremo in DM per chiederti soldi.', '[[Vedi il post|https://www.noemilumen.example/post/giveaway]]'],
                why: 'Legittimo: il dominio è quello della creator, il link porta al post pubblico e il messaggio dice esplicitamente che non si paga nulla. Dice anche cosa NON farà, cosa che i truffatori non dicono.',
                clues: ['Dominio noemilumen.example, anche nel link.', 'Annuncia i vincitori in pubblico, non in privato.', 'Nessuna richiesta di soldi.'],
            },
            en: {
                ctx: 'You subscribed to creator Noemi Lumen\'s newsletter.',
                subj: 'Sunday giveaway: how it works', body: ['Hi everyone,', 'on Sunday we will announce the winners directly in the post, not in private. You do not need to pay anything for the prize, and we will never message you in DMs asking for money.', '[[See the post|https://www.noemilumen.example/post/giveaway]]'],
                why: 'Legit: the domain belongs to the creator, the link goes to the public post, and the message explicitly says nothing has to be paid. It even says what it will NOT do, which scammers never do.',
                clues: ['Domain noemilumen.example, in the link too.', 'Winners are announced publicly, not in private.', 'No request for money.'],
            },
        },
        {
            id: 'a2-23', level: 'hard', kind: 'chat', phish: true, tags: ['friend', 'payment', 'link', 'domain'],
            app: 'Cuoricino', from: 'Sofia', addr: '+44 7700 900412',
            it: {
                ctx: 'Vi scrivete da tre settimane sull\'app di incontri Cuoricino.',
                body: ['Non ci credo, con te parlo di tutto 🥰 Ti devo confessare una cosa: mio zio lavora in un fondo e da mesi guadagno con il trading sulle criptovalute. Ti faccio vedere il mio saldo, è pazzesco.', 'Se vuoi provare registrati qui e fai un primo deposito da 300 €: con il mio amico broker raddoppi in fretta. [[https://cripto-fondo-privato.test/deposito]]'],
                why: 'Phishing romantico: dopo settimane di chat, la persona "amica" ti porta a investire. I saldi mostrati sono finti e il deposito finisce nelle mani dei truffatori. Chi ti vuole bene non ti chiede di depositare soldi su un sito.',
                clues: ['Un contatto mai incontrato propone soldi facili.', 'Il deposito è su un sito sconosciuto: cripto-fondo-privato.test.', 'Ti mostra saldi e guadagni per abbassare la guardia.'],
            },
            en: {
                ctx: 'You have been chatting for three weeks on the Cuoricino dating app.',
                body: ['I can\'t believe it, I tell you everything 🥰 I have to confess something: my uncle works at a fund and for months I\'ve been earning from crypto trading. I\'ll show you my balance, it\'s crazy.', 'If you want to try, sign up here and make a first deposit of €300: with my broker friend you double it fast. [[https://cripto-fondo-privato.test/deposito]]'],
                why: 'Phishing (romance scam): after weeks of chat, the "friend" pushes you to invest. The balances shown are fake and the deposit ends in the scammers\' hands. Someone who cares about you does not ask you to deposit money on a website.',
                clues: ['A contact you have never met offers easy money.', 'The deposit is on an unknown site: cripto-fondo-privato.test.', 'Shows you balances and gains to lower your guard.'],
            },
        },
        {
            id: 'a2-24', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Cuoricino', from: 'Sofia', addr: 'Sofia',
            it: {
                ctx: 'Vi siete piaciuti sull\'app di incontri Cuoricino e vi scrivete da un paio di giorni.',
                body: ['Ehi! Ti va un caffè venerdì pomeriggio? Ci vediamo in biblioteca, così chiacchieriamo 📚', 'Ti aspetto all\'ingresso alle 16. Se non ti va bene dimmi pure, nessun problema ☕'],
                why: 'Legittimo: una persona che ti piace propone un incontro in un posto pubblico e accetta un no. Nessun link, nessun soldo e nessuna fretta.',
                clues: ['Propone un incontro in un luogo pubblico.', 'Accetta un "no": nessuna pressione.', 'Nessun link, nessuna richiesta di soldi.'],
            },
            en: {
                ctx: 'You matched on the Cuoricino dating app and have been chatting for a couple of days.',
                body: ['Hey! Fancy a coffee on Friday afternoon? Let\'s meet at the library so we can chat 📚', 'I\'ll wait for you at the entrance at 4pm. If it doesn\'t suit you just say so, no problem ☕'],
                why: 'Legit: someone you like suggests meeting in a public place and accepts a no. No link, no money and no pressure.',
                clues: ['Suggests meeting in a public place.', 'Accepts a "no": no pressure.', 'No link, no request for money.'],
            },
        },
        {
            id: 'a2-25', level: 'hard', kind: 'email', phish: true, tags: ['payment', 'urgency', 'data', 'link'],
            from: 'Un amico che ti vuole bene', addr: 'x7kq@mailbox.test',
            it: {
                subj: 'La tua password è in circolazione', body: ['Ciao,', 'la tua password compare in una lista di account rubati. Inoltre ho attivato la tua webcam mentre guardavi un video e ti ho registrato. Se non mi paghi 350 € in bitcoin entro 48 ore invio il video a tutti i tuoi contatti.', 'Non provare a contattarmi: il pagamento è l\'unica strada. Indirizzo di pagamento: [[https://pagamento-cripto-riservato.test/btc]]'],
                why: 'Phishing (ricatto bluff): la password è vecchia e presa da una fuga di dati pubblica. Nessuna webcam è stata attivata: lo scopo è spaventarti e farti pagare in bitcoin, che non si recupera. Il link è un sito di pagamento finto.',
                clues: ['Una password vecchia usata per sembrare credibile.', 'Minaccia di un video che non esiste.', 'Pagamento in bitcoin entro 48 ore, impossibile da annullare.', 'Vuole il pagamento su un sito esterno.'],
            },
            en: {
                subj: 'Your password is out there', body: ['Hi,', 'your password appears in a list of stolen accounts. I also turned on your webcam while you were watching a video and recorded you. If you do not pay me €350 in bitcoin within 48 hours I will send the video to all your contacts.', 'Do not try to contact me: payment is the only way. Payment address: [[https://pagamento-cripto-riservato.test/btc]]'],
                why: 'Phishing (sextortion bluff): the password is an old one, taken from a public data leak. No webcam was turned on: the goal is to scare you into paying in bitcoin, which cannot be recovered. The link is a fake payment site.',
                clues: ['An old password used to sound credible.', 'Threat of a video that does not exist.', 'Payment in bitcoin within 48 hours, almost impossible to undo.', 'Wants payment on an outside site.'],
            },
        },
        {
            id: 'a2-26', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Cofanetto Digitale', addr: 'sicurezza@cofanetto.example',
            it: {
                subj: 'Avviso: una password è comparsa in una fuga di dati', body: ['Ciao Alex,', 'abbiamo rilevato che una password che usavi in passato compare in una fuga di dati pubblica. Nessun dato del tuo cofanetto è stato esposto: quella password è già stata sostituita.', 'Ti consigliamo di controllare gli altri siti dove la usavi. Nessun pagamento è richiesto: [[Controllo sicurezza|https://www.cofanetto.example/sicurezza]]'],
                why: 'Legittimo anche se parla di password esposte e fughe di dati, come in una truffa: il dominio è giusto, il link va alla pagina di sicurezza, e non ci sono minacce, pagamenti o richieste di dati.',
                clues: ['Dominio cofanetto.example, anche nel link.', 'Nessun pagamento né minaccia.', 'Il tema "password esposta" da solo non basta: conta cosa ti chiede.'],
            },
            en: {
                subj: 'Alert: a password has appeared in a data leak', body: ['Hi Alex,', 'we noticed a password you used in the past appears in a public data leak. No data in your Cofanetto vault was exposed: that password has already been replaced.', 'We recommend checking the other sites where you used it. No payment is required: [[Security check|https://www.cofanetto.example/sicurezza]]'],
                why: 'Legit even though it talks about exposed passwords and leaks, like a scam: the domain is right, the link goes to the security page, and there is no threat, no payment and no request for data.',
                clues: ['Domain cofanetto.example, in the link too.', 'No payment and no threat.', 'The topic "exposed password" alone does not mean phishing: what matters is what it asks.'],
            },
        },
        {
            id: 'a2-27', level: 'easy', kind: 'sms', phish: true, tags: ['spoof', 'urgency', 'payment'],
            from: 'ScudoPC', addr: '+44 7700 900520',
            it: {
                body: ['ScudoPC ALERT: il tuo PC ha 3 virus critici e i dati bancari sono a rischio. Chiama subito il tecnico al +44 7700 900520 per la pulizia (99 €).'],
                why: 'Phishing (falso supporto tecnico): un antivirus non ti avvisa per SMS che il PC è infetto e non ti chiede di chiamare un numero estero. Il "tecnico" ti farà installare un programma che prende il controllo del PC, poi chiederà la carta.',
                clues: ['Allarme virus arrivato per SMS, da un numero estero.', 'Paura: "dati bancari a rischio".', 'Chiede di chiamare un numero e pagare 99 €.'],
            },
            en: {
                body: ['ScudoPC ALERT: your PC has 3 critical viruses and your banking data is at risk. Call the technician now on +44 7700 900520 for the cleanup (€99).'],
                why: 'Phishing (fake tech support): an antivirus company does not warn you by SMS that your PC is infected and does not ask you to call a foreign number. The "technician" will have you install a program that takes control of your PC, then ask for your card.',
                clues: ['A virus alarm arriving by SMS from a foreign number.', 'Fear: "banking data at risk".', 'Asks you to call a number and pay €99.'],
            },
        },
        {
            id: 'a2-28', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'ScudoPC', addr: 'rinnovi@scudopc.example',
            it: {
                ctx: 'Hai un abbonamento ScudoPC attivo sul tuo PC.',
                subj: 'Il tuo abbonamento ScudoPC scade tra 30 giorni', body: ['Ciao Alex,', 'il tuo abbonamento alla protezione ScudoPC scade il 2 gennaio. Puoi rinnovarlo dall\'app quando vuoi: se non lo fai resterai senza aggiornamenti, ma nessuno ti chiede di pagare da questa e-mail.', '[[Gestisci abbonamento|https://www.scudopc.example/abbonamento]]'],
                why: 'Legittimo: un promemoria dal dominio dell\'antivirus, con un link al sito vero, che ti lascia decidere e non ti chiede di pagare dall\'e-mail. "Scade" non è un\'emergenza.',
                clues: ['Dominio scudopc.example, anche nel link.', 'Nessuna richiesta di pagamento nell\'e-mail.', 'Ti lascia decidere, senza allarmi.'],
            },
            en: {
                ctx: 'You have an active ScudoPC subscription on your PC.',
                subj: 'Your ScudoPC subscription expires in 30 days', body: ['Hi Alex,', 'your ScudoPC protection subscription expires on 2 January. You can renew it from the app whenever you like; if you don\'t, you will stop getting updates, but nobody is asking you to pay from this e-mail.', '[[Manage subscription|https://www.scudopc.example/abbonamento]]'],
                why: 'Legit: a reminder from the antivirus company\'s domain, pointing to the real site, that lets you decide and does not ask you to pay from the e-mail. "Expires" is not an emergency.',
                clues: ['Domain scudopc.example, in the link too.', 'No payment request in the e-mail.', 'It lets you decide, without alarms.'],
            },
        },
        {
            id: 'a2-29', level: 'hard', kind: 'sms', phish: false, tags: [],
            from: 'ScudoPC', addr: 'ScudoPC',
            it: {
                ctx: 'Hai avviato una scansione completa del PC dall\'app ScudoPC.',
                body: ['ScudoPC: scansione completata. 0 minacce trovate su 212.406 file. Nessuna azione richiesta, il report è nell\'app.'],
                why: 'Legittimo: conferma una scansione che hai avviato tu, dice che non c\'è nulla da fare e ti rimanda all\'app. Un numero grande non è un\'esca: il vero segnale d\'allarme sarebbe un numero da chiamare.',
                clues: ['Coerente con una scansione che hai avviato.', 'Dice che non serve fare nulla.', 'Nessun numero da chiamare e nessun link.'],
            },
            en: {
                ctx: 'You started a full scan of your PC from the ScudoPC app.',
                body: ['ScudoPC: scan complete. 0 threats found in 212,406 files. No action needed, the report is in the app.'],
                why: 'Legit: it confirms a scan you started, says there is nothing to do, and sends you to the app. A big number is not a bait: the real warning sign would be a number to call.',
                clues: ['Matches a scan you started.', 'Says no action is needed.', 'No number to call and no link.'],
            },
        },
        {
            id: 'a2-30', level: 'hard', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Assistenza IT Valfiorita', addr: '@it_valfiorita',
            it: {
                ctx: 'Due giorni fa hai aperto una richiesta per il Wi-Fi dell\'aula studio.',
                body: ['Ciao Alex, il ticket #4471 sul Wi-Fi dell\'aula studio è chiuso. Il problema era la rete, non il tuo account.', 'Se si ripresenta apri una nuova richiesta dal portale studenti. Noi non ti chiederemo mai la password.'],
                why: 'Legittimo: chiude una richiesta che hai aperto tu, senza link, e ti rimanda al portale. Il tono è freddo e il mittente è solo un nome, ma nulla di quello che chiede è pericoloso.',
                clues: ['Segue una richiesta che hai aperto.', 'Nessun link e nessuna richiesta di password.', 'Il tono freddo non è un indizio decisivo.'],
            },
            en: {
                ctx: 'Two days ago you opened a ticket about the study room Wi-Fi.',
                body: ['Hi Alex, ticket #4471 about the study room Wi-Fi is closed. The problem was the network, not your account.', 'If it comes back, open a new request from the student portal. We will never ask you for your password.'],
                why: 'Legit: it closes a request you opened, with no link, and sends you back to the portal. The tone is cold and the sender is just a name, but nothing it asks is dangerous.',
                clues: ['Follows a ticket you opened.', 'No link and no request for a password.', 'A cold tone is not a decisive clue.'],
            },
        },
        // ---------- batch a2: invoices, energy refunds, gaming, gym ----------
        {
            id: 'a2-31', level: 'easy', kind: 'email', phish: true, tags: ['payment', 'domain', 'urgency'],
            from: 'Dominio Facile', addr: 'fatture@dominiofacile-pagamenti.test',
            it: {
                subj: 'Fattura n. 412: rinnovo dominio, pagamento entro 24 ore', body: ['Gentile cliente,', 'il dominio del tuo sito è stato rinnovato per 3 anni al costo di 149,00 €. Non hai ordinato questo servizio? Se non paghi entro 24 ore il dominio verrà messo in vendita.', '[[Paga la fattura 412|https://dominiofacile-pagamenti.test/fattura/412]]'],
                why: 'Phishing: una fattura per un servizio che non hai ordinato, con la minaccia di vendere il dominio. Il mittente non è dominiofacile.example, e il pagamento porta a un sito esterno.',
                clues: ['Fattura per un servizio che non hai chiesto.', 'Dominio dominiofacile-pagamenti.test, non il sito del fornitore.', 'Minaccia: "il dominio verrà messo in vendita" entro 24 ore.'],
            },
            en: {
                subj: 'Invoice no. 412: domain renewal, payment within 24 hours', body: ['Dear customer,', 'the domain of your website has been renewed for 3 years at a cost of €149.00. Did you not order this service? If you do not pay within 24 hours the domain will be put up for sale.', '[[Pay invoice 412|https://dominiofacile-pagamenti.test/fattura/412]]'],
                why: 'Phishing: an invoice for a service you never ordered, with a threat to sell your domain. The sender is not dominiofacile.example, and the payment leads to an outside site.',
                clues: ['An invoice for a service you did not ask for.', 'Domain dominiofacile-pagamenti.test, not the provider\'s site.', 'Threat: "the domain will be put up for sale" within 24 hours.'],
            },
        },
        {
            id: 'a2-32', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Cartoleria Pontealto', addr: 'contabilita@cartoleriapontealto.example', attach: 'Fattura_88.pdf',
            it: {
                ctx: 'Hai ordinato il materiale per il corso di disegno alla cartoleria del quartiere.',
                subj: 'Fattura n. 88 - materiale corso di disegno', body: ['Buongiorno,', 'in allegato la fattura n. 88 per il materiale ordinato: 46,20 € IVA inclusa. Il pagamento si fa come sempre, alla consegna o con bonifico sull\'IBAN che già conosci.', 'Grazie, a presto in negozio.'],
                why: 'Legittimo: una fattura per un acquisto che hai fatto, da un fornitore che conosci, con un normale PDF e senza coordinate bancarie nuove né fretta.',
                clues: ['Fattura per un acquisto che hai fatto.', 'Allegato .pdf normale.', 'Nessuna coordinata bancaria nuova e nessuna fretta.'],
            },
            en: {
                ctx: 'You ordered materials for the drawing course from your neighbourhood stationery shop.',
                subj: 'Invoice no. 88 - drawing course materials', body: ['Hello,', 'attached is invoice no. 88 for the materials you ordered: €46.20 VAT included. Payment is made as always, on delivery or by bank transfer to the IBAN you already know.', 'Thanks, see you in the shop.'],
                why: 'Legit: an invoice for a purchase you made, from a supplier you know, with a normal PDF and no new bank details or rush.',
                clues: ['An invoice for a purchase you made.', 'Normal .pdf attachment.', 'No new bank details and no rush.'],
            },
        },
        {
            id: 'a2-33', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'link', 'credentials'],
            from: 'Voltaluce Rimborsi', addr: 'rimborsi@voltaluce-clienti.test',
            it: {
                subj: 'Bolletta ricalcolata: rimborso di 214,30 € pronto', body: ['Gentile Alex,', 'dopo il ricalcolo dei consumi di ottobre ti spetta un rimborso di 214,30 €. Il bonifico viene eseguito entro 5 giorni lavorativi, ma prima dobbiamo verificare il conto: accedi con le credenziali del tuo profilo cliente.', '[[www.voltaluce.example/rimborsi|https://voltaluce-clienti.test/rimborso/verifica]]'],
                why: 'Phishing ben scritto: il testo del link dice "voltaluce.example" ma la destinazione è voltaluce-clienti.test. Un rimborso non si "verifica" con la password: l\'azienda ha già i dati che le servono per pagarti.',
                clues: ['Il testo del link non corrisponde alla destinazione.', 'Dominio vero: voltaluce-clienti.test.', 'Chiede le credenziali del profilo per ricevere un rimborso.'],
            },
            en: {
                subj: 'Recalculated bill: €214.30 refund ready', body: ['Dear Alex,', 'after recalculating your October usage you are owed a refund of €214.30. The transfer is made within 5 working days, but first we must verify the account: log in with your customer profile credentials.', '[[www.voltaluce.example/rimborsi|https://voltaluce-clienti.test/rimborso/verifica]]'],
                why: 'Well-written phishing: the link text says "voltaluce.example" but the destination is voltaluce-clienti.test. A refund is not "verified" with your password: the company already has the details it needs to pay you.',
                clues: ['The link text does not match its destination.', 'Real domain: voltaluce-clienti.test.', 'Asks for your profile credentials to receive a refund.'],
            },
        },
        {
            id: 'a2-34', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Voltaluce', addr: 'bollette@voltaluce.example',
            it: {
                ctx: 'Sei cliente di Voltaluce e ricevi la bolletta via e-mail.',
                subj: 'Ricalcolo consumi: credito di 214,30 € sulla prossima fattura', body: ['Gentile cliente,', 'a seguito del ricalcolo dei consumi di ottobre risulta un credito di 214,30 €. Non deve fare nulla: sarà scalato dalla prossima fattura. Il dettaglio è nell\'app Voltaluce, sezione Bolletta.', 'Questa e-mail non contiene link né richieste di pagamento.'],
                why: 'Legittimo anche se parla di crediti e ricalcoli, come in una truffa: il dominio è giusto, non ci sono link né richieste di dati, e ti manda all\'app come fai di solito.',
                clues: ['Dominio voltaluce.example.', 'Nessun link e nessuna richiesta di dati.', 'Un credito in bolletta è normale: non è un premio da riscuotere.'],
            },
            en: {
                ctx: 'You are a Voltaluce customer and you get your bills by e-mail.',
                subj: 'Consumption recalculated: €214.30 credit on your next bill', body: ['Dear customer,', 'following the recalculation of your October usage, a credit of €214.30 is shown. You do not need to do anything: it will be deducted from your next bill. The details are in the Voltaluce app, Bill section.', 'This e-mail contains no links or payment requests.'],
                why: 'Legit even though it talks about credits and recalculations, like a scam: the domain is right, there are no links and no requests for data, and it sends you to the app as you normally do.',
                clues: ['Domain voltaluce.example.', 'No link and no request for data.', 'A credit on a bill is normal: it is not a prize to claim.'],
            },
        },
        {
            id: 'a2-35', level: 'easy', kind: 'sms', phish: true, tags: ['domain', 'data', 'urgency', 'prize'],
            from: '+44 7700 900633', addr: '+44 7700 900633',
            it: {
                body: ['Voltaluce: hai diritto a un rimborso di 96,00 €. Inserisci l\'IBAN entro oggi per riceverlo: [[https://voltaluce-rimborso.test/iban]]'],
                why: 'Phishing: un rimborso vero non si chiede con un SMS da un numero estero, e un IBAN dato a un sito finto serve a dirottare pagamenti o a fare addebiti. Il dominio è voltaluce-rimborso.test, non voltaluce.example.',
                clues: ['Numero estero per un\'azienda dell\'energia.', 'Dominio finto: voltaluce-rimborso.test.', 'Chiede l\'IBAN entro oggi.'],
            },
            en: {
                body: ['Voltaluce: you are entitled to a refund of €96.00. Enter your IBAN by today to receive it: [[https://voltaluce-rimborso.test/iban]]'],
                why: 'Phishing: a real refund is not requested by SMS from a foreign number, and an IBAN given to a fake site is used to redirect payments or make debits. The domain is voltaluce-rimborso.test, not voltaluce.example.',
                clues: ['Foreign number for an energy company.', 'Fake domain: voltaluce-rimborso.test.', 'Asks for your IBAN by today.'],
            },
        },
        {
            id: 'a2-36', level: 'hard', kind: 'email', phish: true, tags: ['domain', 'payment', 'urgency'],
            from: 'Tipografia Brillante', addr: 'contabilita@tipografia-brillante.test', attach: 'Coordinate_nuove.pdf',
            it: {
                ctx: 'Stai facendo stampare i volantini per la festa di classe da una tipografia di zona.',
                subj: 'Fattura 27: nuove coordinate bancarie', body: ['Gentile cliente,', 'come da accordi, la fattura n. 27 per i volantini (180,00 €) va pagata sulle nuove coordinate bancarie della nostra azienda, a causa di una migrazione dei conti.', 'Trovi le nuove coordinate nel PDF allegato. Ti chiediamo di pagare entro venerdì e di confermare il bonifico rispondendo a questa e-mail.'],
                why: 'Phishing (frode del cambio IBAN): un fornitore che conosci cambia il conto e ti chiede di pagare in fretta. I soldi finiscono sul conto dei truffatori. Il dominio vero del fornitore è tipografiabrillante.example, non il "-test".',
                clues: ['Cambio di IBAN improvviso e poco spiegato.', 'Dominio tipografia-brillante.test, non tipografiabrillante.example.', 'Pagamento urgente e conferma con una risposta, senza verifica a voce.'],
            },
            en: {
                ctx: 'You are printing flyers for the class party with a local print shop.',
                subj: 'Invoice 27: new bank details', body: ['Dear customer,', 'as agreed, invoice no. 27 for the flyers (€180.00) must now be paid to our new bank details, because of a change of accounts.', 'Find the new details in the attached PDF. Please pay by Friday and confirm the transfer by replying to this e-mail.'],
                why: 'Phishing (bank-detail change fraud): a supplier you know changes its account and asks you to pay quickly. The money ends up in the scammers\' account. The supplier\'s real domain is tipografiabrillante.example, not the "-test" one.',
                clues: ['A sudden, poorly explained change of bank details.', 'Domain tipografia-brillante.test, not tipografiabrillante.example.', 'Urgent payment and confirmation by reply, with no check by phone.'],
            },
        },
        {
            id: 'a2-37', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Davide', addr: 'Davide',
            it: {
                body: ['Stasera gioco a Cosmic Racers, ci sei? Ho preso la nuova mappa 🏎️', 'Ti aspetto nella stanza alle 21 come sempre.'],
                why: 'Legittimo: un amico che ti invita a giocare come fa sempre. Nessun link, nessuna richiesta di password o di soldi.',
                clues: ['Un invito normale tra amici.', 'Nessun link e nessuna richiesta.'],
            },
            en: {
                body: ['Playing Cosmic Racers tonight, are you in? I got the new track 🏎️', 'I\'ll wait for you in the room at 9pm like always.'],
                why: 'Legit: a friend inviting you to play, as he always does. No link, no request for a password or money.',
                clues: ['A normal invitation between friends.', 'No link and no request.'],
            },
        },
        {
            id: 'a2-38', level: 'hard', kind: 'sms', phish: true, tags: ['link', 'domain', 'credentials', 'urgency'],
            from: 'Ricaricami', addr: 'Ricaricami',
            it: {
                body: ['Ricaricami: hai 2.000 gemme in attesa, ma scadono stanotte. Per accreditarle conferma il tuo account di gioco qui: [[https://ricaricami.example.gemme-attesa.test/conferma]]'],
                why: 'Phishing: il nome "Ricaricami" compare nel link, ma il dominio vero è gemme-attesa.test, un sito del truffatore con il nome del negozio davanti. Confermare l\'account vuol dire dare la password del gioco.',
                clues: ['Dominio vero: gemme-attesa.test, con "ricaricami.example" solo come prefisso.', 'Chiede di confermare l\'account di gioco, cioè la password.', 'Scadenza "stanotte" per le gemme.'],
            },
            en: {
                body: ['Ricaricami: you have 2,000 gems waiting, but they expire tonight. To credit them, confirm your game account here: [[https://ricaricami.example.gemme-attesa.test/conferma]]'],
                why: 'Phishing: the name "Ricaricami" is in the link, but the real domain is gemme-attesa.test, a scammer\'s site with the shop\'s name in front. Confirming the account means handing over the game password.',
                clues: ['Real domain: gemme-attesa.test, with "ricaricami.example" only as a prefix.', 'Asks you to confirm the game account, that is, the password.', 'Deadline "tonight" for the gems.'],
            },
        },
        {
            id: 'a2-39', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Dominio Facile', addr: 'fatture@dominiofacile.example', attach: 'Fattura_412.pdf',
            it: {
                ctx: 'Il dominio del tuo sito è gestito da Dominio Facile.',
                subj: 'Fattura 412 di rinnovo - nessun pagamento da fare', body: ['Buongiorno,', 'in allegato la fattura 412 del rinnovo annuale del dominio: 14,90 €, già addebitato sulla carta salvata. Non serve fare nulla.', '[[Pannello clienti|https://www.dominiofacile.example/pannello]]'],
                why: 'Legittimo anche se il titolo sembra una fattura da pagare: è già stata addebitata, il dominio è quello del fornitore, l\'allegato è un PDF e il link porta al pannello clienti.',
                clues: ['Dominio dominiofacile.example, anche nel link.', 'Dice esplicitamente che non c\'è nulla da pagare.', 'Allegato .pdf normale.'],
            },
            en: {
                ctx: 'Your website domain is managed by Dominio Facile.',
                subj: 'Invoice 412 for renewal - nothing to pay', body: ['Hello,', 'attached is invoice 412 for the annual domain renewal: €14.90, already charged to your saved card. You do not need to do anything.', '[[Client panel|https://www.dominiofacile.example/pannello]]'],
                why: 'Legit even though the title looks like an invoice to pay: it has already been charged, the domain is the provider\'s, the attachment is a normal PDF and the link goes to the client panel.',
                clues: ['Domain dominiofacile.example, in the link too.', 'It says clearly that nothing has to be paid.', 'Normal .pdf attachment.'],
            },
        },
        {
            id: 'a2-40', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Palestra Vetta', addr: 'segreteria@palestravetta.example',
            it: {
                ctx: 'Ti sei iscritto in palestra a dicembre.',
                subj: 'Iscrizione confermata dal 1° gennaio', body: ['Ciao Alex,', 'la tua iscrizione è confermata dal 1° gennaio. Il badge si ritira in reception, con un documento. Gli orari sono sul sito.', '[[Orari|https://www.palestravetta.example/orari]]'],
                why: 'Legittimo: conferma un\'iscrizione che hai fatto tu, dal dominio della palestra, e il badge si ritira di persona. Nessun pagamento online e nessun dato chiesto via e-mail.',
                clues: ['Dominio palestravetta.example, anche nel link.', 'Coerente con l\'iscrizione che hai fatto.', 'Il ritiro del badge avviene di persona.'],
            },
            en: {
                ctx: 'You signed up at the gym in December.',
                subj: 'Membership confirmed from 1 January', body: ['Hi Alex,', 'your membership is confirmed from 1 January. The badge is collected at reception, with an ID document. Opening hours are on the website.', '[[Opening hours|https://www.palestravetta.example/orari]]'],
                why: 'Legit: it confirms a membership you signed up for, from the gym\'s domain, and the badge is collected in person. No online payment and no data asked for by e-mail.',
                clues: ['Domain palestravetta.example, in the link too.', 'Matches the sign-up you made.', 'The badge is collected in person.'],
            },
        },
        // ---------- batch a2: concert tickets, account sales, fake subscriptions, remote-access scams, dating notices ----------
        {
            id: 'a2-41', level: 'easy', kind: 'sms', phish: true, tags: ['payment', 'domain', 'urgency'],
            from: '+44 7700 900745', addr: '+44 7700 900745',
            it: {
                body: ['Ciao, ho il biglietto del concerto di sabato a 40 € invece di 90. Chi paga prima se lo prende. Acquisto sicuro solo qui: [[https://ticketluna-sicuro.test/acquisto]]'],
                why: 'Phishing: i biglietti si comprano dal venditore ufficiale o nell\'app, non da un numero sconosciuto con un link. Il prezzo dimezzato è l\'esca, e il "acquisto sicuro" è una pagina finta che prende la carta.',
                clues: ['Numero sconosciuto che vende biglietti.', 'Prezzo molto più basso e "chi paga prima se lo prende".', 'Dominio finto: ticketluna-sicuro.test.'],
            },
            en: {
                body: ['Hey, I have the Saturday concert ticket for €40 instead of €90. First to pay gets it. Safe purchase only here: [[https://ticketluna-sicuro.test/acquisto]]'],
                why: 'Phishing: tickets are bought from the official seller or in the app, not from an unknown number and a link. The halved price is the bait, and the "safe purchase" is a fake page that takes your card.',
                clues: ['Unknown number selling tickets.', 'Much lower price and "first to pay gets it".', 'Fake domain: ticketluna-sicuro.test.'],
            },
        },
        {
            id: 'a2-42', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'TicketLuna', addr: 'biglietti@ticketluna.example',
            it: {
                ctx: 'Hai acquistato un biglietto per il concerto di sabato su TicketLuna.',
                subj: 'Il tuo biglietto è pronto nell\'app', body: ['Ciao Alex,', 'il tuo biglietto per il concerto di sabato è disponibile nell\'app TicketLuna, sezione I miei biglietti. Ingresso dalle 19:30.', '[[I miei biglietti|https://www.ticketluna.example/biglietti]]'],
                why: 'Legittimo: conferma un acquisto che hai fatto, dal dominio del servizio, con il link al sito vero e nessuna richiesta di pagamento o di dati.',
                clues: ['Dominio ticketluna.example, anche nel link.', 'Coerente con un acquisto che hai fatto.', 'Nessuna richiesta di pagamento.'],
            },
            en: {
                ctx: 'You bought a ticket for Saturday\'s concert on TicketLuna.',
                subj: 'Your ticket is ready in the app', body: ['Hi Alex,', 'your ticket for Saturday\'s concert is available in the TicketLuna app, under My tickets. Entry from 7:30pm.', '[[My tickets|https://www.ticketluna.example/biglietti]]'],
                why: 'Legit: it confirms a purchase you made, from the service\'s domain, with a link to the real site and no request for payment or data.',
                clues: ['Domain ticketluna.example, in the link too.', 'Matches a purchase you made.', 'No payment request.'],
            },
        },
        {
            id: 'a2-43', level: 'hard', kind: 'chat', phish: true, tags: ['credentials', 'payment', 'link', 'domain'],
            app: 'Ronza', from: 'MarcoSkins', addr: '@marco_skins_buy',
            it: {
                ctx: 'Hai messo in vendita il tuo account di gioco con le skin rare.',
                body: ['Ciao! Ti compro l\'account con le skin a 200 €, mi interessa davvero 🙂', 'Per il passaggio mi serve la mail collegata e la password, così verifico che sia tuo. Pago tramite la garanzia del sito: [[https://skin-garanzia-pagamenti.test/account]]'],
                why: 'Phishing (truffa dell\'account): chi compra un account non ha bisogno della tua password, né di un link esterno per pagare. Con mail e password ti rubano il profilo, e la vendita sparisce con loro.',
                clues: ['Chiede mail e password "per verificare".', 'Pagamento su un sito esterno con la "garanzia".', 'Tono gentile e cordiale: serve a farti abbassare la guardia.'],
            },
            en: {
                ctx: 'You put your gaming account with rare skins up for sale.',
                body: ['Hi! I\'d like to buy the account with the skins for €200, I\'m really interested 🙂', 'For the transfer I need the linked e-mail and the password, so I can check it\'s yours. I\'ll pay through the site\'s guarantee: [[https://skin-garanzia-pagamenti.test/account]]'],
                why: 'Phishing (account scam): a buyer does not need your password, or an outside link, to pay. With the e-mail and password they take over the profile, and the sale disappears with them.',
                clues: ['Asks for the e-mail and password "to check".', 'Payment on an outside site with a "guarantee".', 'A friendly, polite tone: it is there to lower your guard.'],
            },
        },
        {
            id: 'a2-44', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Palazzetto Valfiorita', addr: 'info@palazzettovalfiorita.example',
            it: {
                ctx: 'Hai un biglietto per il concerto di sabato al Palazzetto.',
                subj: 'Concerto di sabato: orari di apertura', body: ['Ciao Alex,', 'le porte aprono alle 19:30 e il concerto inizia alle 21. Il biglietto è nel tuo account TicketLuna: mostra il codice sullo schermo all\'ingresso. Niente borse grandi.', 'Ci vediamo sabato!'],
                why: 'Legittimo: informazioni pratiche per un evento a cui vai, dal palazzetto, senza link e senza richieste di dati.',
                clues: ['Informazioni pratiche per un evento che ti interessa.', 'Nessun link e nessuna richiesta di dati.', 'Il codice si mostra all\'ingresso, non si manda a nessuno.'],
            },
            en: {
                ctx: 'You have a ticket for Saturday\'s concert at the Palazzetto.',
                subj: 'Saturday concert: opening times', body: ['Hi Alex,', 'doors open at 7:30pm and the concert starts at 9pm. Your ticket is in your TicketLuna account: show the code on the screen at the entrance. No large bags.', 'See you on Saturday!'],
                why: 'Legit: practical information for an event you are going to, from the venue, with no link and no request for data.',
                clues: ['Practical information for an event you care about.', 'No link and no request for data.', 'The code is shown at the entrance, never sent to anyone.'],
            },
        },
        {
            id: 'a2-45', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Ufficio Diritto allo Studio', addr: 'dsu.pagamenti@unvalfiorita.example',
            it: {
                ctx: 'Sei assegnatario di una borsa di studio dell\'Università di Valfiorita.',
                subj: 'pagamento rata borsa: accredito entro fine gennaio', body: ['Salve,', 'si comunica che il primo acconto della borsa sarà accreditato entro il 31 gennaio sul conto indicato in domanda. nessuna azione richiesta. eventuali variazioni del conto vanno comunicate dall area studenti, non per email.', 'cordiali saluti, ufficio DSU'],
                why: 'Legittimo anche se il testo è secco e con le maiuscole sbagliate: dominio dell\'università, nessun link, nessuna richiesta, e dice di non cambiare il conto via e-mail.',
                clues: ['Dominio unvalfiorita.example.', 'Nessuna richiesta e nessun link.', 'Dice che le variazioni di conto non si fanno via e-mail.'],
            },
            en: {
                ctx: 'You have been awarded a scholarship from Valfiorita University.',
                subj: 'scholarship payment: credit by end of January', body: ['Hello,', 'the first scholarship instalment will be credited by 31 January to the account given in your application. no action required. any change to your account must be reported through the student area, not by e-mail.', 'kind regards, scholarship office'],
                why: 'Legit even though the text is curt and has odd capitalisation: the university\'s domain, no link, no request, and it says not to change your account by e-mail.',
                clues: ['Domain unvalfiorita.example.', 'No request and no link.', 'It says account changes are never made by e-mail.'],
            },
        },
        {
            id: 'a2-46', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Riusalo', from: 'Matteo_cuffie', addr: '@matteo_cuffie',
            it: {
                ctx: 'Hai venduto delle cuffie su Riusalo e il compratore ti ha scritto in chat.',
                body: ['Ok le compro! Preferisco la spedizione protetta dall\'app, quella col pulsante di Riusalo: pago prima e tu ricevi i soldi quando il pacco arriva.', 'Quando le spedisci mi mandi il numero di tracciamento qui?'],
                why: 'Legittimo: il compratore sceglie la spedizione dal pulsante dell\'app, dove il pagamento è protetto, e non manda link né chiede dati. Usare la piattaforma è il caso normale.',
                clues: ['Usa il pulsante dell\'app, non un link esterno.', 'Nessuna richiesta di carta o di dati.', 'Il tracciamento arriva in chat, come è normale.'],
            },
            en: {
                ctx: 'You sold headphones on Riusalo and the buyer wrote to you in chat.',
                body: ['Ok I\'ll buy them! I prefer the protected shipping from the app, the one with the Riusalo button: I pay first and you get the money when the parcel arrives.', 'When you ship them, can you send me the tracking number here?'],
                why: 'Legit: the buyer uses the app\'s shipping button, where payment is protected, and sends no link and asks for no data. Using the platform is the normal case.',
                clues: ['Uses the app\'s button, not an outside link.', 'No request for card or data.', 'Tracking arrives in chat, which is normal.'],
            },
        },
        {
            id: 'a2-47', level: 'hard', kind: 'email', phish: true, tags: ['prize', 'domain', 'data', 'payment'],
            from: 'Noemi Lumen Premi', addr: 'premi@noemilumen-premi.test',
            it: {
                subj: 'Hai vinto il premio del giveaway: conferma i dati di spedizione', body: ['Ciao Alex,', 'il tuo nome è tra i vincitori del giveaway di domenica. Il premio (un buono da 500 €) viene spedito solo dopo la verifica dei dati: inserisci indirizzo, data di nascita e i dati della carta per coprire le spese.', '[[Conferma i dati|https://noemilumen-premi.test/vincita]]'],
                why: 'Phishing: i vincitori si annunciano nel post pubblico della creator, non con un\'e-mail che chiede carta e data di nascita. Il dominio è noemilumen-premi.test, non noemilumen.example, e quei dati servono per furti d\'identità.',
                clues: ['Vincita annunciata per e-mail invece che nel post pubblico.', 'Dominio noemilumen-premi.test, non noemilumen.example.', 'Chiede carta e data di nascita: dati da furto d\'identità.'],
            },
            en: {
                subj: 'You won the giveaway prize: confirm your shipping details', body: ['Hi Alex,', 'your name is among the winners of Sunday\'s giveaway. The prize (a €500 voucher) is only shipped after your details are checked: enter your address, date of birth and card details to cover the costs.', '[[Confirm your details|https://noemilumen-premi.test/vincita]]'],
                why: 'Phishing: winners are announced in the creator\'s public post, not in an e-mail asking for your card and date of birth. The domain is noemilumen-premi.test, not noemilumen.example, and that data is what identity thieves want.',
                clues: ['Win announced by e-mail instead of the public post.', 'Domain noemilumen-premi.test, not noemilumen.example.', 'Asks for card and date of birth: identity-theft data.'],
            },
        },
        {
            id: 'a2-48', level: 'easy', kind: 'sms', phish: true, tags: ['payment', 'domain', 'urgency'],
            from: 'ScudoPC', addr: 'ScudoPC',
            it: {
                body: ['ScudoPC: abbonamento Premium attivato, 299 € all\'anno. Non l\'hai richiesto? Annulla subito qui: [[https://scudopc-disdetta.test/annulla]]'],
                why: 'Phishing: l\'annullamento vero si fa dall\'app o dal sito del fornitore, non da un link in un SMS. Il "non l\'hai richiesto" ti spinge ad agire in fretta, e la pagina ti chiede la carta per "verificare".',
                clues: ['Un abbonamento da 299 € che non hai chiesto.', 'Link a scudopc-disdetta.test, non al sito del fornitore.', 'Ti spinge ad agire subito, senza pensare.'],
            },
            en: {
                body: ['ScudoPC: Premium subscription activated, €299 a year. Didn\'t you request it? Cancel right away here: [[https://scudopc-disdetta.test/annulla]]'],
                why: 'Phishing: a real cancellation is done in the app or on the provider\'s site, not through a link in an SMS. The "didn\'t you request it?" pushes you to act fast, and the cancellation page asks for your card to "verify" you.',
                clues: ['A €299 subscription you never asked for.', 'Link to scudopc-disdetta.test, not the provider\'s site.', 'Pushes you to act at once, without thinking.'],
            },
        },
        {
            id: 'a2-49', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Cuoricino', addr: 'notifiche@cuoricino.example',
            it: {
                ctx: 'Hai un profilo attivo sull\'app di incontri Cuoricino.',
                subj: 'Qualcuno ti ha messo like 👀', body: ['Ciao Alex,', 'una persona ha messo like al tuo profilo. Per vedere chi è e rispondere apri l\'app: il like resta visibile per 48 ore.', '[[Apri Cuoricino|https://www.cuoricino.example/like]]'],
                why: 'Legittimo anche se punta sulla curiosità: il dominio è cuoricino.example, il link va al sito vero e non chiede soldi, codici o carte. Un\'app che ti fa voglia di aprirla non è per forza una truffa.',
                clues: ['Dominio cuoricino.example, anche nel link.', 'Nessuna richiesta di soldi, codici o carte.', 'La curiosità è il modo in cui funzionano le app di incontri: non è un indizio di phishing da solo.'],
            },
            en: {
                ctx: 'You have an active profile on the Cuoricino dating app.',
                subj: 'Someone liked you 👀', body: ['Hi Alex,', 'someone has liked your profile. To see who it is and reply, open the app: the like stays visible for 48 hours.', '[[Open Cuoricino|https://www.cuoricino.example/like]]'],
                why: 'Legit even though it plays on curiosity: the domain is cuoricino.example, the link goes to the real site and asks for no money, codes or card. An app that makes you want to open it is not necessarily a scam.',
                clues: ['Domain cuoricino.example, in the link too.', 'No request for money, codes or card.', 'Curiosity is how dating apps work: not a sign of phishing on its own.'],
            },
        },
        {
            id: 'a2-50', level: 'hard', kind: 'email', phish: true, tags: ['spoof', 'link', 'domain'],
            from: 'ScudoPC Ottimizza', addr: 'ottimizza@scudopc-assistenza.test',
            it: {
                subj: 'Il tuo PC è lento: ottimizzazione gratuita attivata per te', body: ['Ciao Alex,', 'il nostro sistema ha notato che il tuo PC rallenta e che ci sono 47 file danneggiati. Il servizio di ottimizzazione è gratuito per i clienti con abbonamento. Per attivarlo installa lo strumento di assistenza da remoto e comunica il codice che appare sullo schermo.', '[[Scarica lo strumento|https://scudopc-assistenza.test/strumento]]'],
                why: 'Phishing (falso tecnico): il programma di "assistenza da remoto" darà il controllo del PC a un estraneo. Nessun antivirus controlla i file tramite e-mail e chiede di comunicare un codice: così entrano nel conto e nella posta.',
                clues: ['Un estraneo vuole il controllo del tuo PC da remoto.', 'Dominio scudopc-assistenza.test, non il sito dell\'antivirus.', 'Un\'azienda vera non ti fa comunicare codici per "ottimizzare" il PC.'],
            },
            en: {
                subj: 'Your PC is slow: free optimisation activated for you', body: ['Hi Alex,', 'our system noticed that your PC is slowing down and that there are 47 damaged files. The optimisation service is free for subscribers. To activate it, install the remote support tool and tell us the code shown on your screen.', '[[Download the tool|https://scudopc-assistenza.test/strumento]]'],
                why: 'Phishing (fake tech support): the "remote support" program will give a stranger control of your PC. No antivirus checks your files through an e-mail and asks you to share a code: that is how they get into your bank and mail.',
                clues: ['A stranger wants remote control of your PC.', 'Domain scudopc-assistenza.test, not the antivirus company\'s site.', 'A real company does not ask you to share a code to "optimise" your PC.'],
            },
        },
        // ---------- b2 (batch 1): fines, deposit, account closure, airdrop, password reset, invite, charity, gym, SIM ----------
        {
            id: 'b2-01', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'payment', 'urgency'],
            from: 'Comune di Valmora - Polizia locale', addr: 'verbali@valmora-multe.test',
            it: {
                subj: 'Verbale n. 77321: sosta vietata - pagamento ridotto', body: ['Gentile automobilista,', 'il veicolo targato AB123CD è stato sanzionato per sosta vietata in via del Lago. Importo: 85 €, ridotto a 42 € se paghi entro 5 giorni.', '[[Paga il verbale|https://valmora-multe.test/pay/77321]]', 'Polizia locale di Valmora'],
                why: 'Phishing: il Comune non ti chiede di pagare una multa con un link in una e-mail. Il dominio è valmora-multe.test, non valmora.example, e lo sconto serve a farti avere fretta e pagare con la carta.',
                clues: ['Dominio valmora-multe.test invece di valmora.example.', 'Sconto per pagare subito: la fretta ti fa cliccare.', 'Ti chiede di pagare con la carta dal link.'],
            },
            en: {
                subj: 'Fine no. 77321: parking in a no-parking zone - reduced payment', body: ['Dear motorist,', 'the vehicle with plate AB123CD was fined for parking in a no-parking zone on Lake Street. Amount: €85, reduced to €42 if you pay within 5 days.', '[[Pay the fine|https://valmora-multe.test/pay/77321]]', 'Valmora Local Police'],
                why: 'Phishing: the council does not ask you to pay a fine through a link in an e-mail. The domain is valmora-multe.test, not valmora.example, and the discount is there to make you hurry and pay by card.',
                clues: ['Domain valmora-multe.test instead of valmora.example.', 'A discount for paying fast: the hurry makes you click.', 'Asks you to pay by card from the link.'],
            },
        },
        {
            id: 'b2-02', level: 'easy', kind: 'email', phish: true, tags: ['qr', 'payment', 'urgency', 'domain'],
            from: 'ParcoFacile', addr: 'pagamenti@parcofacile-sosta.test', qr: 'https://parcofacile-sosta.test/pay/zona4',
            it: {
                subj: 'Sosta non pagata? Paga dal telefono', body: ['Ciao,', 'risulta una sosta non pagata in zona blu per la tua auto (AB123CD). Per evitare la sanzione paga ora: inquadra il QR code qui sotto con il telefono.'],
                why: 'Phishing ("quishing"): i parchimetri hanno adesivi con QR veri, ma un\'e-mail che ti manda a pagare con un QR non viene dal gestore. Il QR porta a parcofacile-sosta.test.',
                clues: ['QR code che porta a un dominio finto (parcofacile-sosta.test).', 'Ti scrive per una sosta che non ricordi: paura e fretta.', 'Chiede di pagare e inserire la carta dal link del QR.'],
            },
            en: {
                subj: 'Unpaid parking? Pay from your phone', body: ['Hi,', 'we found an unpaid parking session in a blue zone for your car (AB123CD). To avoid the fine, pay now: scan the QR code below with your phone.'],
                why: 'Phishing ("quishing"): parking meters do have real QR stickers, but an e-mail that sends you to pay by QR is not from the parking operator. The QR goes to parcofacile-sosta.test.',
                clues: ['QR code leading to a fake domain (parcofacile-sosta.test).', 'It writes about a session you do not remember: fear and hurry.', 'Asks you to pay and enter your card from the QR link.'],
            },
        },
        {
            id: 'b2-03', level: 'easy', kind: 'sms', phish: true, tags: ['domain', 'urgency', 'credentials'],
            from: 'VELLUTINA', addr: 'VELLUTINA',
            it: {
                body: ['Vellutina: il tuo account sarà CHIUSO oggi. Verifica i dati per non perderlo: [[https://vellutina-verifica.test/account]]'],
                why: 'Phishing: un servizio vero non chiude un account in un giorno con un SMS, e il link non è vellutina.example. La pagina chiederà e-mail e password.',
                clues: ['Il dominio è vellutina-verifica.test, non vellutina.example.', 'Chiude l\'account "oggi": fretta per non farti ragionare.', 'Ti porta a una pagina che chiede e-mail e password.'],
            },
            en: {
                body: ['Vellutina: your account will be CLOSED today. Verify your details to keep it: [[https://vellutina-verifica.test/account]]'],
                why: 'Phishing: a real service does not close an account in a day over an SMS, and the link is not vellutina.example. The page will ask for your e-mail and password.',
                clues: ['The domain is vellutina-verifica.test, not vellutina.example.', 'Closes the account "today": hurry so you do not think.', 'It takes you to a page asking for your e-mail and password.'],
            },
        },
        {
            id: 'b2-04', level: 'hard', kind: 'chat', phish: true, tags: ['payment', 'urgency', 'spoof'],
            app: 'Ronza', from: 'Davide Monti', addr: '+44 7700 900356',
            it: {
                ctx: 'Hai visto un appartamento in affitto su un annuncio online e hai scritto al proprietario.',
                body: ['Ciao, sono Davide, il proprietario dell\'appartamento di via dei Cipressi. Ho già ricevuto la tua richiesta: per bloccare la casa serve una caparra di 600 €.', 'Il mio conto è cambiato, usa questo IBAN nuovo: IT00X0000000000000000000000 e mandami la ricevuta. Ti consegno le chiavi lunedì.'],
                why: 'Phishing (truffa dell\'affitto): l\'annuncio è finto o copiato. Chiedere una caparra prima di aver visto la casa e cambiare il conto in chat sono i segnali. Prima di pagare visita l\'appartamento e firma un contratto registrato.',
                clues: ['Chiede una caparra prima che tu abbia visto la casa.', 'Cambia il conto (IBAN) in chat: un trucco classico.', 'Fretta: "bloccare la casa" e chiavi lunedì.'],
            },
            en: {
                ctx: 'You found a flat to rent in an online listing and messaged the owner.',
                body: ['Hi, it\'s Davide, the owner of the flat on Cypress Street. I already got your request: to hold the flat I need a €600 deposit.', 'My bank account has changed, use this new IBAN: IT00X0000000000000000000000 and send me the receipt. I will give you the keys on Monday.'],
                why: 'Phishing (rental deposit scam): the listing is fake or copied. Asking for a deposit before you have seen the flat and changing the account in a chat are the signals. Visit the flat and sign a registered contract before paying anything.',
                clues: ['Asks for a deposit before you have seen the flat.', 'Changes the bank account (IBAN) in a chat: a classic trick.', 'Hurry: "hold the flat" and keys on Monday.'],
            },
        },
        {
            id: 'b2-05', level: 'hard', kind: 'email', phish: true, tags: ['prize', 'credentials', 'domain', 'link'],
            from: 'Airdrop Nebbiaflo', addr: 'claim@nebbiaflo-airdrop.test',
            it: {
                subj: 'Sei tra gli indirizzi scelti per l\'airdrop NBF: 3.000 token', body: ['Ciao Alex,', 'il tuo wallet è tra quelli che hanno usato il nostro vecchio test net. Hai diritto a 3.000 token NBF gratuiti.', 'Per riceverli collega il wallet e conferma la tua identità sul sito: [[Ricevi i token|https://nebbiaflo-claim.test/connect]]', 'Il team Nebbiaflo'],
                why: 'Phishing (airdrop falso): un progetto serio non regala token a chi "collega il wallet" da un link in e-mail. Il collegamento dà al sito il permesso di svuotare il wallet: il regalo è l\'esca.',
                clues: ['Token gratuiti per un test net che non ricordi di aver usato.', 'Collegare il wallet dà al sito il permesso di svuotarlo.', 'Dominio nebbiaflo-claim.test, non nebbiaflo.example.'],
            },
            en: {
                subj: 'You are among the addresses chosen for the NBF airdrop: 3,000 tokens', body: ['Hi Alex,', 'your wallet is among those that used our old test net. You are entitled to 3,000 free NBF tokens.', 'To receive them connect your wallet and confirm your identity on the site: [[Receive tokens|https://nebbiaflo-claim.test/connect]]', 'The Nebbiaflo team'],
                why: 'Phishing (fake airdrop): a serious project does not give tokens to anyone who "connects the wallet" from a link in an e-mail. The connection lets the site drain the wallet: the gift is the bait.',
                clues: ['Free tokens for a test net you do not remember using.', 'Connecting the wallet gives the site permission to empty it.', 'Domain nebbiaflo-claim.test, not nebbiaflo.example.'],
            },
        },
        {
            id: 'b2-06', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Postalino', addr: 'sicurezza@postalino.example',
            it: {
                ctx: 'Hai appena cliccato "Password dimenticata" sulla pagina di accesso di Postalino.',
                subj: 'Reimposta la tua password', body: ['Ciao,', 'hai chiesto di reimpostare la password del tuo account. Il link è valido 30 minuti: [[Reimposta la password|https://account.postalino.example/reset?t=a81f]]', 'Se non sei stato tu, ignora questo messaggio: la password attuale resta invariata. Non inoltrare questa e-mail a nessuno.'],
                why: 'Legittimo: l\'hai chiesto tu cliccando "Password dimenticata", il link va sul dominio vero e la mail non ti chiede di scrivere una password qui.',
                clues: ['Dominio postalino.example anche nel link.', 'Arriva come risposta a una tua richiesta.', 'Il codice strano dopo il "?" è normale in un reset: non vuol dire falso.'],
            },
            en: {
                ctx: 'You just clicked "Forgot password" on the Postalino sign-in page.',
                subj: 'Reset your password', body: ['Hi,', 'you asked to reset the password of your account. The link is valid for 30 minutes: [[Reset your password|https://account.postalino.example/reset?t=a81f]]', 'If it was not you, ignore this message: your current password stays the same. Do not forward this e-mail to anyone.'],
                why: 'Legit: you asked for it by clicking "Forgot password", the link goes to the real domain and the e-mail does not ask you to type a password here.',
                clues: ['Domain postalino.example in the link too.', 'It answers a request you made.', 'The strange code after the "?" is normal for a reset: it does not mean fake.'],
            },
        },
        {
            id: 'b2-07', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Chiara Neri', addr: 'chiara.neri@studiogelso.example',
            it: {
                ctx: 'Lavori in uno studio di architettura: la settimana scorsa ne avete parlato a voce.',
                subj: 'Invito: revisione planimetrie (giovedì 10:30)', body: ['Ciao Alex,', 'ti ho invitato alla riunione di giovedì alle 10:30 per rivedere le planimetrie del progetto Gelso Nord. Trovi l\'invito nel tuo calendario.', '[[Apri l\'evento|https://calendario.studiogelso.example/evento/4471]]', 'Chiara'],
                why: 'Legittimo: un collega che hai già incontrato, il dominio dello studio, un invito che ti aspettavi. Il titolo è secco, ma non è un segnale di phishing.',
                clues: ['Mittente e link sullo stesso dominio studiogelso.example.', 'Ti aspetti questa riunione: ne avete parlato.', 'Nessuna richiesta di password: solo un evento.'],
            },
            en: {
                ctx: 'You work in an architecture studio: you talked about this meeting last week.',
                subj: 'Invite: floor plan review (Thursday 10:30)', body: ['Hi Alex,', 'I invited you to Thursday\'s meeting at 10:30 to review the floor plans for the Gelso North project. You will find the invite in your calendar.', '[[Open the event|https://calendario.studiogelso.example/evento/4471]]', 'Chiara'],
                why: 'Legit: a colleague you have already met, the studio\'s domain, an invite you were expecting. The subject is short and blunt, but that is not a sign of phishing.',
                clues: ['Sender and link on the same domain, studiogelso.example.', 'You expect this meeting: you discussed it.', 'No password request: just an event.'],
            },
        },
        {
            id: 'b2-08', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Fondazione Arcobaleno', addr: 'aiuti@fondazionearcobaleno.example',
            it: {
                ctx: 'Anni fa hai donato alla Fondazione Arcobaleno.',
                subj: 'Aggiornamento: dove sono arrivati i fondi', body: ['Gentile donatore,', 'in questi mesi abbiamo ricostruito la scuola di Valmora e distribuito 300 pacchi alimentari. Il bilancio dettagliato è pubblicato sul nostro sito.', 'Non ti chiederemo mai donazioni via e-mail o con la carta in un link: si dona solo dalle pagine ufficiali.', '[[Leggi il bilancio|https://www.fondazionearcobaleno.example/bilancio]]'],
                why: 'Legittimo: un aggiornamento sui fondi, il dominio della fondazione, il link va al bilancio sul sito ufficiale e non c\'è nessuna richiesta di soldi. Parla di disastri e donazioni, ma non chiede nulla.',
                clues: ['Dominio fondazionearcobaleno.example, anche nel link.', 'Nessuna richiesta di donare: solo un resoconto.', 'Dichiara che non chiederà donazioni via e-mail.'],
            },
            en: {
                ctx: 'Years ago you donated to the Arcobaleno Foundation.',
                subj: 'Update: where the rebuilding funds went', body: ['Dear donor,', 'over these months we rebuilt the school in Valmora and handed out 300 food parcels. The detailed report is published on our website.', 'We will never ask you to donate by e-mail or by card through a link: donations only happen on the official pages.', '[[Read the report|https://www.fondazionearcobaleno.example/bilancio]]'],
                why: 'Legit: an update on the funds, the foundation\'s domain, a link to the report on the official site and no request for money. It talks about disasters and donations, but it asks for nothing.',
                clues: ['Domain fondazionearcobaleno.example, in the link too.', 'No request to donate: just a report.', 'It says explicitly it will not ask for donations by e-mail.'],
            },
        },
        {
            id: 'b2-09', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Palestra Corsaro', addr: 'ricevute@palestracorsaro.example',
            it: {
                ctx: 'Sei iscritto in palestra da settembre.',
                subj: 'Ricevuta del rinnovo mensile', body: ['Ciao Alex,', 'abbiamo addebitato 39 € per il rinnovo di dicembre sulla carta che termina in 4417. Il tuo abbonamento resta attivo fino al 31 dicembre.', 'Ricevuta completa: [[Vedi in area clienti|https://www.palestracorsaro.example/area/ricevute]]'],
                why: 'Legittimo: è la ricevuta di un abbonamento che hai davvero, dominio giusto, nessuna richiesta di dati e nessuna fretta.',
                clues: ['Dominio palestracorsaro.example, anche nel link.', 'Ti chiama per nome e mostra solo le ultime 4 cifre della carta.', 'Non chiede niente da fare.'],
            },
            en: {
                ctx: 'You have been a gym member since September.',
                subj: 'Monthly renewal receipt', body: ['Hi Alex,', 'we charged €39 for your December renewal on the card ending in 4417. Your membership stays active until 31 December.', 'Full receipt: [[See it in the client area|https://www.palestracorsaro.example/area/ricevute]]'],
                why: 'Legit: a receipt for a membership you really have, the right domain, no request for data and no hurry.',
                clues: ['Domain palestracorsaro.example, in the link too.', 'Uses your name and shows only the last 4 digits of the card.', 'Asks you to do nothing.'],
            },
        },
        {
            id: 'b2-10', level: 'easy', kind: 'sms', phish: false, tags: [],
            from: 'AuroraMob', addr: 'AuroraMob',
            it: {
                ctx: 'Hai chiesto tu al tuo operatore una nuova SIM.',
                body: ['AuroraMob: la tua nuova SIM è attiva dalle 10:14 di oggi, come da tua richiesta. Se non sei stato tu, chiama il servizio clienti al numero scritto sulla bolletta. Non ti chiederemo codici.'],
                why: 'Legittimo: conferma una richiesta che hai fatto, non ha link e ti rimanda al numero della bolletta invece di uno nel messaggio.',
                clues: ['Nessun link e nessuna richiesta di codici.', 'Ti rimanda al numero della bolletta, che già conosci.', 'Conferma qualcosa che hai appena chiesto.'],
            },
            en: {
                ctx: 'You asked your mobile operator for a new SIM card.',
                body: ['AuroraMob: your new SIM has been active since 10:14 today, as you requested. If it was not you, call the customer service number on your bill. We will never ask for codes.'],
                why: 'Legit: it confirms a request you made, has no link and sends you to the number on your bill instead of one in the message.',
                clues: ['No link and no request for codes.', 'Sends you to the number on your bill, which you already know.', 'It confirms something you just asked for.'],
            },
        },
        // ---------- b2 (batch 2): voice notes, Wi-Fi portal, fake job fee, MFA fatigue, zip share, real agency, wrong number, approvals, polls ----------
        {
            id: 'b2-11', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'credentials'],
            from: 'Ronza Voce', addr: 'notifiche@ronza-voce.test',
            it: {
                subj: 'Hai un nuovo messaggio vocale da Marta', body: ['Ciao,', 'Marta ti ha mandato un messaggio vocale di 2 minuti. Il messaggio sarà eliminato dopo l\'ascolto.', '[[Ascolta il messaggio|https://ronza-voce.test/ascolta/9931]]', 'Ronza'],
                why: 'Phishing: l\'app mostra gli avvisi dentro l\'app, non con un link a una pagina di accesso. Il dominio è ronza-voce.test e la pagina ti chiederà di entrare con il tuo account Ronza.',
                clues: ['Dominio ronza-voce.test, non il sito dell\'app.', 'Un messaggio vocale che arriva per e-mail con un link: l\'app non funziona così.', 'La pagina chiede di accedere: vogliono la password.'],
            },
            en: {
                subj: 'You have a new voice message from Marta', body: ['Hi,', 'Marta sent you a 2-minute voice message. It will be deleted after you listen to it.', '[[Listen to the message|https://ronza-voce.test/ascolta/9931]]', 'Ronza'],
                why: 'Phishing: the app shows notices inside the app, not with a link to a sign-in page. The domain is ronza-voce.test and the page will ask you to sign in with your Ronza account.',
                clues: ['Domain ronza-voce.test, not the app\'s site.', 'A voice message that arrives by e-mail with a link: the app does not work like that.', 'The page asks you to sign in: they want your password.'],
            },
        },
        {
            id: 'b2-12', level: 'easy', kind: 'sms', phish: true, tags: ['payment', 'domain'],
            from: 'StazioneWiFi', addr: 'StazioneWiFi',
            it: {
                ctx: 'Sei in stazione e il Wi-Fi pubblico ti ha chiesto un numero di telefono.',
                body: ['Wi-Fi Stazione: per restare connesso verifica la tua carta con un addebito di 1 €, rimborsato entro 24 ore: [[https://stazionewifi-accesso.test/verifica]]'],
                why: 'Phishing: un Wi-Fi pubblico non chiede la carta per restare connesso, e il link non è di un gestore conosciuto (stazionewifi-accesso.test). Il "rimborso" è una promessa che non puoi controllare.',
                clues: ['Chiede la carta per usare un Wi-Fi gratuito.', 'Dominio strano (stazionewifi-accesso.test): non è il nome di un gestore noto.', 'Rimborso promesso in 24 ore: difficile da verificare.'],
            },
            en: {
                ctx: 'You are at the station and the public Wi-Fi asked for a phone number.',
                body: ['Station Wi-Fi: to stay connected, verify your card with a €1 charge, refunded within 24 hours: [[https://stazionewifi-accesso.test/verifica]]'],
                why: 'Phishing: a public Wi-Fi does not ask for your card to stay connected, and the link is not a known provider (stazionewifi-accesso.test). The "refund" is a promise you cannot check.',
                clues: ['Asks for a card to use free Wi-Fi.', 'Strange domain (stazionewifi-accesso.test): not the name of a known provider.', 'Refund promised within 24 hours: hard to check.'],
            },
        },
        {
            id: 'b2-13', level: 'easy', kind: 'chat', phish: true, tags: ['prize', 'payment'],
            app: 'Ronza', from: 'Stella Vendite', addr: '+44 7700 900418',
            it: {
                ctx: 'Hai pubblicato il tuo CV su un sito di annunci di lavoro.',
                body: ['Buongiorno! Siamo Stella Vendite e cerchiamo 10 venditori da subito: 1.200 € al mese, orario libero.', 'Prima di iniziare serve il kit di formazione: 89 € da versare sull\'IBAN che ti mando. Il kit ti viene rimborsato con il primo stipendio.'],
                why: 'Phishing (truffa del lavoro): un lavoro vero non chiede soldi per iniziare. Stipendio alto, orario libero e un "kit" da pagare sono il copione, e il rimborso non arriva mai.',
                clues: ['Stipendio alto per un lavoro senza colloquio.', 'Chiede di pagare un kit prima di iniziare.', 'Contatto da numero estero, fuori dal sito di lavoro.'],
            },
            en: {
                ctx: 'You posted your CV on a job listings site.',
                body: ['Hello! We are Stella Vendite and we are hiring 10 salespeople straight away: €1,200 a month, flexible hours.', 'Before you start you need the training kit: €89 to pay to the IBAN I will send you. The kit is refunded with your first salary.'],
                why: 'Phishing (job scam): a real job does not ask for money to start. A high salary, flexible hours and a "kit" to pay is the script, and the refund never comes.',
                clues: ['High pay for a job with no interview.', 'Asks you to pay a kit before you start.', 'Contact from a foreign number, outside any job site.'],
            },
        },
        {
            id: 'b2-14', level: 'hard', kind: 'chat', phish: true, tags: ['otp', 'spoof', 'urgency'],
            app: 'Pixlo', from: 'Pixlo Sicurezza', addr: '+44 7700 900529',
            it: {
                ctx: 'Negli ultimi minuti sul telefono sono arrivate 7 richieste di accesso a Pixlo che non hai fatto tu.',
                body: ['Ciao, sono del team sicurezza Pixlo. Stai ricevendo richieste di accesso da un attaccante. Per bloccarle approva l\'ultima sul telefono: così il sistema capisce che sei tu.', 'Se l\'approvazione non appare, dimmi il codice a 6 cifre che ti arriva e lo blocco subito io.'],
                why: 'Phishing (MFA fatigue): le richieste di approvazione ripetute servono a farti premere "sì" per stanchezza o paura. Approvare "per bloccare" dà l\'accesso all\'attaccante, e il codice è la chiave del tuo account.',
                clues: ['Ti chiede di approvare una richiesta: la richiesta è proprio l\'attacco.', 'Chiede il codice a 6 cifre.', 'Numero sconosciuto che dice di essere la sicurezza.'],
            },
            en: {
                ctx: 'In the last few minutes your phone got 7 Pixlo sign-in requests you did not make.',
                body: ['Hi, this is the Pixlo security team. You are being hit by sign-in requests from an attacker. To stop them, approve the latest one on your phone: that way the system knows it is you.', 'If the approval does not show up, tell me the 6-digit code you receive and I will block it right away.'],
                why: 'Phishing (MFA fatigue): repeated approval requests are there to make you press "yes" out of tiredness or fear. Approving "to block them" gives the attacker access, and the code is the key to your account.',
                clues: ['It asks you to approve a request: the request is the attack itself.', 'Asks for the 6-digit code.', 'Unknown number claiming to be security.'],
            },
        },
        {
            id: 'b2-15', level: 'hard', kind: 'email', phish: true, tags: ['attachment', 'spoof', 'domain'],
            from: 'Gruppo Storia 4B', addr: 'condivisioni@drive-classe.test', attach: { it: 'Lavoro_di_gruppo.zip', en: 'Group_work.zip' },
            it: {
                subj: 'Lavoro di gruppo di storia: manca la tua parte', body: ['Ciao! Ti ho mandato il lavoro di gruppo di storia, ci manca solo la tua parte.', 'Scarica l\'archivio e apri il file al suo interno. Se chiede di abilitare le macro o un programma, accetta: è lo stesso formato che usiamo sempre.'],
                why: 'Phishing: un archivio zip da una e-mail che ti chiede di accettare "macro o programmi" fa partire un virus. Il dominio non è quello della scuola, e il lavoro di gruppo si condivide sul registro o in classe, non con zip misteriosi.',
                clues: ['Archivio .zip con un "file dentro" da aprire.', 'Ti chiede di accettare macro o programmi.', 'Dominio drive-classe.test, non quello della scuola.'],
            },
            en: {
                subj: 'History group work: your part is missing', body: ['Hi! I sent you the history group work, only your part is missing.', 'Download the archive and open the file inside. If it asks you to enable macros or a program, accept: it is the same format we always use.'],
                why: 'Phishing: a zip archive in an e-mail that asks you to accept "macros or programs" starts a virus. The domain is not the school\'s, and group work is shared through the register or in class, not with mystery zips.',
                clues: ['A .zip archive with a "file inside" to open.', 'Asks you to accept macros or programs.', 'Domain drive-classe.test, not the school\'s.'],
            },
        },
        {
            id: 'b2-16', level: 'hard', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Irene - Agenzia Ponte Lavoro', addr: '+44 7700 900634',
            it: {
                ctx: 'La settimana scorsa hai mandato la candidatura all\'Agenzia Ponte Lavoro, e ti hanno detto che avrebbero chiamato.',
                body: ['Ciao Alex, sono Irene dell\'Agenzia Ponte Lavoro. Ti scrivo dal mio numero di lavoro, come ti avevo detto al telefono: c\'è un turno di magazzino da lunedì, 8 ore, 9,50 € all\'ora.', 'In chat non ti chiedo soldi né documenti: il contratto lo firmi in agenzia, in via Mercato 4, portando il codice fiscale.'],
                why: 'Legittimo anche se arriva da un numero sconosciuto: segue una tua candidatura, non chiede soldi e ti manda a firmare il contratto di persona. Il numero di lavoro è normale per le agenzie.',
                clues: ['Segue la tua candidatura, di cui vi siete parlati al telefono.', 'Nessun pagamento e nessun link.', 'Ti manda in agenzia di persona: si può verificare.'],
            },
            en: {
                ctx: 'Last week you applied to Agenzia Ponte Lavoro, and they told you they would call.',
                body: ['Hi Alex, this is Irene from Agenzia Ponte Lavoro. I am writing from my work number, as I told you on the phone: there is a warehouse shift from Monday, 8 hours, €9.50 an hour.', 'In chat I am not asking you for money or documents: you sign the contract at the agency, on Market Street 4, bringing your tax code.'],
                why: 'Legit even though it comes from an unknown number: it follows up your application, asks for no money and sends you to sign the contract in person. A work number is normal for agencies.',
                clues: ['It follows up your application, which you discussed on the phone.', 'No payment and no link.', 'It sends you to the agency in person: you can check it.'],
            },
        },
        {
            id: 'b2-17', level: 'hard', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: '+44 7700 900705', addr: '+44 7700 900705',
            it: {
                ctx: 'Hai ricevuto un messaggio da un numero che non hai in rubrica.',
                body: ['Scusi, credo di aver sbagliato numero: volevo scrivere a mio cugino Paolo per il pranzo di domenica.', 'Non si preoccupi, la prossima volta controllo. Buona giornata!'],
                why: 'Legittimo: è un errore di numero vero. Il messaggio non chiede niente, non ha link e finisce da solo. La truffa fa l\'opposto: scrive di continuo e chiede soldi o di investire.',
                clues: ['Si scusa e chiude: nessuna richiesta.', 'Nessun link, nessun soldo, nessun codice.', 'Il segnale da cercare è l\'insistenza, qui non c\'è.'],
            },
            en: {
                ctx: 'You got a message from a number that is not in your contacts.',
                body: ['Sorry, I think I got the wrong number: I meant to write to my cousin Paul about Sunday lunch.', 'No worries, I will check next time. Have a nice day!'],
                why: 'Legit: it is a real wrong number. The message asks for nothing, has no link and ends by itself. The scammers\' trick is the opposite: they keep writing and ask for money or to invest.',
                clues: ['Apologises and stops: no request.', 'No link, no money, no code.', 'The warning sign is persistence, and here there is none.'],
            },
        },
        {
            id: 'b2-18', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Pixlo', addr: 'security@pixlo.example',
            it: {
                ctx: 'Poco fa hai approvato una richiesta di accesso sul telefono.',
                subj: 'Accesso approvato dall\'app Pixlo', body: ['Ciao Alex,', 'hai approvato dall\'app Pixlo un accesso dal tuo PC alle 09:41 di oggi. Non serve fare nulla.', 'Se non sei stato tu, cambia la password da [[Impostazioni di sicurezza|https://www.pixlo.example/settings/security]], non da questa e-mail.'],
                why: 'Legittimo: conferma un\'approvazione che hai dato tu dall\'app. Il dominio è giusto e il link va al sito vero. Non chiede codici né nuove approvazioni.',
                clues: ['Dominio pixlo.example, anche nel link.', 'Conferma un\'approvazione che hai dato tu.', 'Non ti chiede di approvare nulla o di dare codici.'],
            },
            en: {
                ctx: 'You approved a sign-in request from the Pixlo app on your phone a moment ago.',
                subj: 'Sign-in approved from the Pixlo app', body: ['Hi Alex,', 'you approved a sign-in from your PC in the Pixlo app at 09:41 today. You do not need to do anything.', 'If it was not you, change your password from [[Security settings|https://www.pixlo.example/settings/security]], not from this e-mail.'],
                why: 'Legit: it confirms an approval you gave yourself in the app. The domain is right and the link goes to the real site. It asks for no codes and no new approvals.',
                clues: ['Domain pixlo.example, in the link too.', 'It confirms an approval you gave yourself.', 'It does not ask you to approve anything or give codes.'],
            },
        },
        {
            id: 'b2-19', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Sofia rappresentante 4B', addr: 'Sofia rappresentante 4B',
            it: {
                ctx: 'Nel gruppo di classe su Ronza: la gita al museo è tra due settimane.',
                body: ['Sofia: ragazzi, la quota della gita al museo (25 €) si paga sul registro, sezione Pagamenti, entro venerdì.', 'Sofia: NON mandate soldi a me o a nessuno in privato. Se qualcuno ve li chiede in chat, non è la scuola. 🙂'],
                why: 'Legittimo: la rappresentante ti dice di pagare sul registro della scuola, non a lei. Nessun link, nessun IBAN nel messaggio, e l\'avviso contro i pagamenti privati è la cosa giusta da dire.',
                clues: ['Ti manda al registro che conosci, non a un conto privato.', 'Nessun link e nessun IBAN nel messaggio.', 'Mette in guardia dai pagamenti privati.'],
            },
            en: {
                ctx: 'In the class group on Ronza: the museum trip is in two weeks.',
                body: ['Sofia: guys, the museum trip fee (€25) is paid on the register, Payments section, by Friday.', 'Sofia: do NOT send money to me or anyone privately. If someone asks you for it in a chat, it is not the school. 🙂'],
                why: 'Legit: the class rep tells you to pay on the school register, not to her. No link, no IBAN in the message, and a warning against private payments is exactly the right thing to say.',
                clues: ['It sends you to the register you know, not to a private account.', 'No link and no IBAN in the message.', 'It warns you against private payments.'],
            },
        },
        {
            id: 'b2-20', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Ilaria', addr: 'Ilaria',
            it: {
                body: ['Ilaria: sondaggio per venerdì! Pizza 🍕 o sushi 🍣?', 'Rispondete qui nella chat scrivendo solo "pizza" o "sushi". Niente link, niente da installare.'],
                why: 'Legittimo: un sondaggio fatto con semplici messaggi in un gruppo che conosci. Non c\'è niente da cliccare, né accessi né soldi.',
                clues: ['Nessun link e nessun accesso richiesto.', 'Si vota scrivendo nella chat, come sempre.', 'Un sondaggio nel gruppo è una cosa normale.'],
            },
            en: {
                body: ['Ilaria: poll for Friday! Pizza 🍕 or sushi 🍣?', 'Answer here in the chat, just write "pizza" or "sushi". No links, nothing to install.'],
                why: 'Legit: a simple poll made with plain messages in a group you know. There is nothing to click, no login and no money.',
                clues: ['No link and no login required.', 'You vote by writing in the chat, as usual.', 'A poll in the group is a normal thing.'],
            },
        },
        // ---------- b2 (batch 3): tax refunds, poll link, gym renewal, SIM swap, disaster charity; real-looking refund, deposit contract, anti-scam notice, QR sticker, voice note ----------
        {
            id: 'b2-21', level: 'easy', kind: 'email', phish: true, tags: ['prize', 'data', 'domain', 'urgency'],
            from: 'Ufficio Rimborsi Fiscali Valmora', addr: 'rimborso@fisco-rimborsi.test',
            it: {
                subj: 'Rimborso fiscale disponibile: 412,80 €', body: ['Gentile contribuente,', 'dalla dichiarazione risulta un rimborso di 412,80 € a tuo favore. Per riceverlo conferma le coordinate del conto e il codice fiscale entro 48 ore.', '[[Conferma il rimborso|https://fisco-rimborsi.test/conferma]]'],
                why: 'Phishing: i rimborsi fiscali vengono accreditati sul conto già indicato nella dichiarazione, senza farti digitare dati da un link. Il dominio fisco-rimborsi.test non è quello ufficiale, e la scadenza di 48 ore ti spinge a non controllare.',
                clues: ['Dominio fisco-rimborsi.test, non quello ufficiale.', 'Chiede coordinate del conto e codice fiscale da un link.', 'Scadenza di 48 ore per "ricevere" soldi.'],
            },
            en: {
                subj: 'Tax refund available: €412.80', body: ['Dear taxpayer,', 'your tax return shows a refund of €412.80 in your favour. To receive it, confirm your account details and your tax code within 48 hours.', '[[Confirm the refund|https://fisco-rimborsi.test/conferma]]'],
                why: 'Phishing: tax offices pay refunds into the account already listed in your return, without making you type details from a link. The domain fisco-rimborsi.test is not the official one, and the 48-hour deadline stops you checking.',
                clues: ['Domain fisco-rimborsi.test, not the official one.', 'Asks for account details and your tax code from a link.', 'A 48-hour deadline to "receive" money.'],
            },
        },
        {
            id: 'b2-22', level: 'easy', kind: 'chat', phish: true, tags: ['link', 'credentials', 'domain', 'friend'],
            app: 'Ronza', from: 'Elisa 3C', addr: 'Elisa 3C',
            it: {
                body: ['Elisa: sondaggio per la festa di classe! Vota qui e vediamo chi porta cosa 🎉', '[[Vota il sondaggio|https://sondaggi-classe.test/login]]'],
                why: 'Phishing: un sondaggio di gruppo si vota scrivendo in chat. Un link "per votare" che chiede di accedere porta a una pagina falsa. Il dominio sondaggi-classe.test non appartiene a nessuna scuola né app.',
                clues: ['Per votare chiede di accedere: un sondaggio non lo richiede.', 'Il link va a sondaggi-classe.test.', 'Il nome di una compagna si può usare o rubare: l\'account potrebbe non essere suo.'],
            },
            en: {
                body: ['Elisa: poll for the class party! Vote here and we will see who brings what 🎉', '[[Vote in the poll|https://sondaggi-classe.test/login]]'],
                why: 'Phishing: a group poll is voted on by writing in the chat. A link to "vote" that asks you to sign in leads to a fake page. The domain sondaggi-classe.test does not belong to any school or app.',
                clues: ['To vote it asks you to sign in: a poll does not need that.', 'The link goes to sondaggi-classe.test.', 'A classmate\'s name can be used or stolen: the account may not be hers.'],
            },
        },
        {
            id: 'b2-23', level: 'easy', kind: 'sms', phish: true, tags: ['payment', 'urgency', 'domain'],
            from: 'CORSARO', addr: 'CORSARO',
            it: {
                body: ['Palestra Corsaro: il tuo abbonamento scade OGGI e non può essere rinnovato. Aggiorna la carta per non perdere i tuoi 12 mesi: [[https://corsaro-rinnovo.test/carta]]'],
                why: 'Phishing: un abbonamento non "scade oggi" per un SMS, e la palestra ha un suo dominio (palestracorsaro.example). La pagina chiederà i dati della carta con una scusa.',
                clues: ['Dominio corsaro-rinnovo.test, non palestracorsaro.example.', 'Scadenza di oggi e minaccia di perdere i mesi.', 'Chiede di aggiornare i dati della carta.'],
            },
            en: {
                body: ['Palestra Corsaro: your membership expires TODAY and cannot be renewed. Update your card to keep your 12 months: [[https://corsaro-rinnovo.test/carta]]'],
                why: 'Phishing: a membership does not "expire today" because of an SMS, and the gym has its own domain (palestracorsaro.example). The page will ask for your card details with an excuse.',
                clues: ['Domain corsaro-rinnovo.test, not palestracorsaro.example.', 'Deadline today and a threat of losing the months.', 'Asks you to update your card details.'],
            },
        },
        {
            id: 'b2-24', level: 'hard', kind: 'sms', phish: true, tags: ['spoof', 'otp', 'urgency', 'domain'],
            from: 'AuroraMob', addr: 'AuroraMob',
            it: {
                body: ['AuroraMob: è in corso una richiesta di cambio SIM sulla tua linea. Se non l\'hai fatta tu, confermala subito con il codice che stai per ricevere: [[https://auroramob-sim.test/blocco]]'],
                why: 'Phishing (SIM swap): i truffatori cercano il codice che serve a trasferire il tuo numero su un\'altra SIM. Il messaggio arriva con il nome del tuo operatore, ma il nome si può falsificare, e il link va a auroramob-sim.test.',
                clues: ['Il nome del mittente si può falsificare, anche negli SMS.', 'Ti chiede di confermare con un codice: è quello che serve a rubare la SIM.', 'Il link porta a auroramob-sim.test, non al sito dell\'operatore.'],
            },
            en: {
                body: ['AuroraMob: a SIM change request is in progress on your line. If you did not make it, confirm right away with the code you are about to receive: [[https://auroramob-sim.test/blocco]]'],
                why: 'Phishing (SIM swap): scammers try to get the code that moves your number to another SIM. The message arrives under your operator\'s name, but a name can be faked, and the link goes to auroramob-sim.test.',
                clues: ['A sender name can be faked, even in SMS.', 'It asks you to confirm with a code: that is what steals the SIM.', 'The link goes to auroramob-sim.test, not the operator\'s site.'],
            },
        },
        {
            id: 'b2-25', level: 'hard', kind: 'email', phish: true, tags: ['payment', 'urgency', 'domain', 'link'],
            from: 'Comitato Solidarietà Valmora', addr: 'dona@solidarieta-valmora.test',
            it: {
                subj: 'Alluvione a Valmora: dona ora, abbiamo bisogno stanotte', body: ['Gentile amico,', 'l\'alluvione di questa notte ha lasciato 400 famiglie senza casa a Valmora. Ogni euro conta: dona adesso con la carta, i fondi arrivano subito alle squadre di soccorso.', '[[Dona ora|https://solidarieta-valmora.test/dona]]', 'Comitato Solidarietà Valmora'],
                why: 'Phishing: le truffe seguono le catastrofi. Il dominio solidarieta-valmora.test non appartiene a nessun ente conosciuto e chiede la carta da un link con urgenza. Per donare, vai tu sul sito di un ente che conosci.',
                clues: ['Dominio solidarieta-valmora.test, non un ente conosciuto.', 'Chiede di donare con la carta da un link, con urgenza.', 'Usa una tragedia per farti agire senza controllare.'],
            },
            en: {
                subj: 'Flood in Valmora: donate now, we need help tonight', body: ['Dear friend,', 'last night\'s flood left 400 families without homes in Valmora. Every euro counts: donate now by card, the funds reach the rescue teams straight away.', '[[Donate now|https://solidarieta-valmora.test/dona]]', 'Valmora Solidarity Committee'],
                why: 'Phishing: scams follow disasters. The domain solidarieta-valmora.test does not belong to any known charity, and it asks for your card from a link with urgency. To donate, go yourself to the site of an organisation you know.',
                clues: ['Domain solidarieta-valmora.test, not a known organisation.', 'Asks you to donate by card from a link, with urgency.', 'Uses a tragedy to make you act without checking.'],
            },
        },
        {
            id: 'b2-26', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'CoinBrio', addr: 'news@coinbrio.example',
            it: {
                ctx: 'Hai un conto CoinBrio e in giro circolano annunci di regali.',
                subj: 'Nessun airdrop da riscattare questo mese', body: ['Ciao Alex,', 'in questi giorni alcuni siti e gruppi promettono token gratuiti a nome nostro. Non è vero: CoinBrio non regala token e non ti chiederà mai di collegare il wallet.', 'Se vedi un messaggio così, segnalalo al centro assistenza: [[Centro assistenza|https://www.coinbrio.example/aiuto]]'],
                why: 'Legittimo: è un avviso anti-truffa, il dominio è giusto, il link va al centro assistenza e non chiede nulla. Parla di truffe, ma non è una truffa.',
                clues: ['Dominio coinbrio.example, anche nel link.', 'Ti avvisa di non collegare il wallet: il contrario di una truffa.', 'Nessuna richiesta di agire.'],
            },
            en: {
                ctx: 'You have a CoinBrio account and you have seen posts about free tokens.',
                subj: 'No airdrop to claim this month', body: ['Hi Alex,', 'lately some sites and groups have been promising free tokens in our name. That is not true: CoinBrio does not give away tokens and will never ask you to connect your wallet.', 'If you see a message like this, report it to the help centre: [[Help centre|https://www.coinbrio.example/aiuto]]'],
                why: 'Legit: it is an anti-scam notice, the domain is right, the link goes to the help centre and it asks for nothing. It talks about scams, but it is not one.',
                clues: ['Domain coinbrio.example, in the link too.', 'It warns you not to connect your wallet: the opposite of a scam.', 'No request to act.'],
            },
        },
        {
            id: 'b2-27', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Ufficio Rimborsi Fiscali Valmora', addr: 'rimborsi@fiscovalmora.example',
            it: {
                ctx: 'Hai presentato la dichiarazione a giugno e il rimborso è stato calcolato.',
                subj: 'Rimborso in pagamento sul conto indicato', body: ['Gentile contribuente,', 'il rimborso di 412,80 € è stato disposto e sarà accreditato sul conto indicato nella dichiarazione entro 15 giorni. Non devi fare nulla.', 'Puoi vedere l\'esito nell\'area riservata del sito, come sempre.'],
                why: 'Legittimo: nessun link, nessun dato da inserire, un rimborso che torna sul conto già indicato. Essere un rimborso non è un segnale: lo sono i link e le richieste.',
                clues: ['Nessun link e nessuna richiesta di dati.', 'Il rimborso torna sul conto già indicato nella dichiarazione.', 'Ti rimanda al sito che usi già, senza link.'],
            },
            en: {
                ctx: 'You filed your tax return in June and the refund has been calculated.',
                subj: 'Refund being paid to the account on file', body: ['Dear taxpayer,', 'the refund of €412.80 has been ordered and will be credited to the account listed in your return within 15 days. You do not need to do anything.', 'You can see the result in the private area of the site, as usual.'],
                why: 'Legit: no link, no data to enter, and a refund that goes back to the account already on file. Being a refund is not a sign: links and requests are.',
                clues: ['No link and no request for data.', 'The refund goes back to the account already in your return.', 'It sends you to the site you already use, with no link.'],
            },
        },
        {
            id: 'b2-28', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Immobiliare Valmora Casa', addr: 'segreteria@valmoracasa.example',
            it: {
                ctx: 'La settimana scorsa hai visitato un appartamento con questa agenzia.',
                subj: 'Contratto di locazione pronto per la firma', body: ['Gentile Alex,', 'il contratto per l\'appartamento di via dei Cipressi è pronto. Passa in agenzia lunedì alle 10 con il documento: firma e pagamento si fanno lì, di persona, non per e-mail.'],
                why: 'Legittimo: l\'agenzia ti fa firmare di persona e non chiede soldi per e-mail. Segue una visita che hai fatto davvero.',
                clues: ['Dominio valmoracasa.example, lo stesso dell\'agenzia che ti ha mostrato la casa.', 'Firma e pagamento si fanno di persona, in agenzia.', 'Segue una visita che hai fatto davvero.'],
            },
            en: {
                ctx: 'Last week you visited a flat with this agency.',
                subj: 'Lease contract ready for signing', body: ['Dear Alex,', 'the lease for the flat on Cypress Street is ready. Come to the agency on Monday at 10 with your ID: signing and payment are done there, in person, not by e-mail.'],
                why: 'Legit: the agency has you sign in person and asks for no money by e-mail. It follows a visit you really made. The odd thing would be a payment request, and there is none.',
                clues: ['Domain valmoracasa.example, the same as the agency that showed you the flat.', 'You sign and pay in person, at the agency.', 'It follows a visit you really made.'],
            },
        },
        {
            id: 'b2-29', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Comune di Valmora - Parcheggi', addr: 'parcheggi@valmora.example', qr: 'https://parcheggi.valmora.example/zona/4',
            it: {
                subj: 'Pagare la sosta: come usare l\'adesivo QR', body: ['Gentile cliente,', 'sui parchimetri della zona 4 trovi un adesivo con un QR code. Inquadralo con il telefono per pagare la sosta: la pagina è quella del Comune, e il codice della tua zona è scritto accanto.', '[[Pagamenti del Comune|https://parcheggi.valmora.example/zona/4]]'],
                why: 'Legittimo: il QR porta a parcheggi.valmora.example, il dominio del Comune, e il messaggio ti dice dove trovare l\'adesivo. Un QR non è una trappola da solo: conta dove porta.',
                clues: ['Il QR porta a parcheggi.valmora.example, il dominio del Comune.', 'Ti spiega dove trovare l\'adesivo, senza chiedere altro.', 'Un QR non è per forza una trappola: conta dove porta.'],
            },
            en: {
                subj: 'Paying for parking: how to use the QR sticker', body: ['Dear customer,', 'on the parking meters in zone 4 you will find a sticker with a QR code. Scan it with your phone to pay for parking: the page is the council\'s, and your zone code is written next to it.', '[[Council parking payments|https://parcheggi.valmora.example/zona/4]]'],
                why: 'Legit: the QR points to parcheggi.valmora.example, the council\'s domain, and the message tells you where to find the sticker on the meter. A QR is not a trap by itself: what matters is where it leads.',
                clues: ['The QR points to parcheggi.valmora.example, the council\'s domain.', 'It tells you where to find the sticker, and asks for nothing more.', 'A QR code is not a trap by itself: what matters is where it leads.'],
            },
        },
        {
            id: 'b2-30', level: 'easy', kind: 'chat', phish: false, tags: [],
            app: 'Ronza', from: 'Nico', addr: 'Nico',
            it: {
                body: ['Nico: ti ho mandato un vocale di 40 secondi sul compito di matematica 🎤', 'Ascoltalo quando puoi, parla solo di un esercizio, niente di urgente.'],
                why: 'Legittimo: un vocale di un amico, senza link né richieste. È la notifica normale dell\'app di messaggi, e arriva dall\'amico che conosci.',
                clues: ['Un vocale di un amico che conosci, nessun link.', 'Niente urgenza: "quando puoi".', 'Nessuna richiesta di codici o soldi.'],
            },
            en: {
                body: ['Nico: I sent you a 40-second voice note about the maths homework 🎤', 'Listen when you can, it is about one exercise, nothing urgent.'],
                why: 'Legit: a voice note from a friend, with no link and no request. It is the normal notification of the messaging app, and it comes from the friend you know.',
                clues: ['A voice note from a friend you know, no link.', 'No urgency: "when you can".', 'No request for codes or money.'],
            },
        },
        // ---------- b2 (batch 4): reset you did not ask for, fake invite, wrong-number investment, fake class payment, hotel Wi-Fi; real fine by post, verification done, library, hotel code, dentist ----------
        {
            id: 'b2-31', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'urgency', 'credentials', 'link'],
            from: 'Postalino Sicurezza', addr: 'sicurezza@postalino-accesso.test',
            it: {
                subj: 'Richiesta di reimpostazione password: confermala ora', body: ['Ciao,', 'abbiamo ricevuto una richiesta di cambio password per il tuo account. Se non l\'hai fatta tu, il tuo account verrà bloccato. Conferma la nuova password entro 15 minuti: [[Conferma la password|https://postalino-accesso.test/reset]]'],
                why: 'Phishing: un reset che non hai chiesto è un tentativo di entrare nel tuo account. La pagina ti farà scrivere una password "nuova" e forse anche quella vecchia. Il dominio è postalino-accesso.test, non postalino.example.',
                clues: ['Dominio postalino-accesso.test invece di postalino.example.', 'Un reset che non hai chiesto, con la minaccia del blocco.', 'Ti fa scrivere una password nella pagina che il link apre.'],
            },
            en: {
                subj: 'Password reset request: confirm it now', body: ['Hi,', 'we received a request to change the password of your account. If you did not make it, your account will be locked. Confirm the new password within 15 minutes: [[Confirm the password|https://postalino-accesso.test/reset]]'],
                why: 'Phishing: a reset you did not ask for is an attempt to get into your account. The page will ask you for a "new" password and maybe the old one too. The domain is postalino-accesso.test, not postalino.example.',
                clues: ['Domain postalino-accesso.test instead of postalino.example.', 'A reset you did not ask for, with a lock threat.', 'It makes you type a password on the page the link opens.'],
            },
        },
        {
            id: 'b2-32', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'credentials', 'urgency', 'spoof'],
            from: 'Giorgio (invito calendario)', addr: 'inviti@meet-ponte-calendario.test',
            it: {
                subj: 'Invito: riunione di progetto oggi alle 15:00', body: ['Ciao Alex,', 'Giorgio ti ha invitato alla riunione di progetto di oggi alle 15:00. Per entrare accedi con il tuo account: [[Entra nella riunione|https://meet-ponte-calendario.test/entra]]'],
                why: 'Phishing: un invito con un link di accesso non è un invito, è una pagina di login. Il dominio meet-ponte-calendario.test non è quello del calendario che usi, e "accedi con il tuo account" serve a rubare la password.',
                clues: ['Dominio meet-ponte-calendario.test: non è quello del calendario che usi.', 'Ti chiede di accedere con il tuo account da un link.', 'Riunione "oggi": poco tempo per controllare.'],
            },
            en: {
                subj: 'Invite: project meeting today at 15:00', body: ['Hi Alex,', 'Giorgio invited you to today\'s project meeting at 15:00. To join, sign in with your account: [[Join the meeting|https://meet-ponte-calendario.test/entra]]'],
                why: 'Phishing: an invite with a sign-in link is not an invite, it is a login page. The domain meet-ponte-calendario.test is not the calendar you use, and "sign in with your account" is there to steal your password.',
                clues: ['Domain meet-ponte-calendario.test: not the calendar you use.', 'It asks you to sign in with your account from a link.', 'Meeting "today": little time to check.'],
            },
        },
        {
            id: 'b2-33', level: 'hard', kind: 'chat', phish: true, tags: ['prize', 'payment'],
            app: 'Ronza', from: '+44 7700 900877', addr: '+44 7700 900877',
            it: {
                ctx: 'Hai ricevuto un messaggio da un numero che non conosci.',
                body: ['Ciao Alex? Scusa, forse ho sbagliato numero 😊', 'Ti scrivo perché sto guadagnando molto con un piccolo investimento in criptovalute: con 500 € ne ho ricavati 4.000 in due mesi. Se vuoi ti spiego: ti apro un conto con il mio codice invito e cominci da 300 €.'],
                why: 'Phishing (truffa del "numero sbagliato" e degli investimenti): prima si finge un errore per aprire una chiacchierata, poi arrivano i guadagni facili e la piattaforma falsa. Chi ti guida ti fa versare soldi che non rivedrai.',
                clues: ['Parte come un errore di numero per aprire la conversazione.', 'Guadagni enormi in poco tempo: la promessa è il trucco.', 'Ti invita a usare un "codice invito" e una piattaforma per investire.'],
            },
            en: {
                ctx: 'You got a message from a number you do not know.',
                body: ['Hi Alex? Sorry, I may have the wrong number 😊', 'I am writing because I am making a lot of money with a small crypto investment: from €500 I got €4,000 back in two months. If you like I can explain: I will open an account for you with my invite code and you can start from €300.'],
                why: 'Phishing (the "wrong number" and investment scam): first they pretend a mistake to open a chat, then come the easy profits and the fake platform. Whoever guides you makes you pay money you will never see again.',
                clues: ['Starts like a wrong number to open the conversation.', 'Huge gains in a short time: the promise is the trick.', 'Invites you to use an "invite code" and a platform to invest.'],
            },
        },
        {
            id: 'b2-34', level: 'hard', kind: 'chat', phish: true, tags: ['spoof', 'payment', 'link', 'domain'],
            app: 'Ronza', from: 'Sofia 4B (nuovo numero)', addr: '+44 7700 900942',
            it: {
                ctx: 'Hai ricevuto un messaggio dal gruppo della classe, da un numero che non hai in rubrica.',
                body: ['Ciao, sono Sofia, ho cambiato numero. Scusa il disturbo: la quota della gita al museo (25 €) va pagata oggi, il registro è in manutenzione.', 'Puoi pagare tu sul link e poi ti rimborso? Ti mando i soldi appena rientro: [[Paga la gita|https://gita-pagamenti.test/quota]]'],
                why: 'Phishing: il "nuovo numero" di una compagna e la scusa del registro in manutenzione servono a farti pagare al suo posto. Il link va a gita-pagamenti.test, non al registro della scuola, e "paga tu, ti rimborso" è il trucco classico.',
                clues: ['Numero nuovo: chi cambia numero non chiede soldi al primo messaggio.', 'Il link va a gita-pagamenti.test, non al registro.', 'Una scusa pronta: "il registro è in manutenzione".'],
            },
            en: {
                ctx: 'You got a message in the class group from a number you do not have saved.',
                body: ['Hi, it\'s Sofia, I changed my number. Sorry to bother you: the museum trip fee (€25) has to be paid today, the register is under maintenance.', 'Can you pay on the link and I will pay you back? I will send you the money as soon as I am back: [[Pay for the trip|https://gita-pagamenti.test/quota]]'],
                why: 'Phishing: a classmate\'s "new" number and the excuse of a register under maintenance are there to make you pay in her place. The link goes to gita-pagamenti.test, not to the school register, and "pay, I will pay you back" is the classic trick.',
                clues: ['A new number: someone changing number does not ask for money in the first message.', 'The link goes to gita-pagamenti.test, not to the register.', 'A ready excuse: "the register is under maintenance".'],
            },
        },
        {
            id: 'b2-35', level: 'hard', kind: 'email', phish: true, tags: ['payment', 'domain', 'link'],
            from: 'Wi-Fi Hotel Belvedere', addr: 'accesso@belvedere-wifi.test',
            it: {
                ctx: 'Sei in hotel e hai appena collegato il telefono al Wi-Fi.',
                subj: 'Completa l\'accesso al Wi-Fi dell\'hotel', body: ['Benvenuto! Per completare l\'accesso al Wi-Fi gratuito inserisci i dati della tua carta: serve solo a verificare che sei un ospite. Non ci sarà nessun addebito.', '[[Completa l\'accesso|https://belvedere-wifi.test/accesso]]'],
                why: 'Phishing: un Wi-Fi gratuito non ti chiede la carta per "verificare" l\'ospite. "Nessun addebito" è la frase che rassicura e basta. Il dominio è belvedere-wifi.test, non quello dell\'albergo.',
                clues: ['Il Wi-Fi gratuito non chiede la carta, nemmeno con "nessun addebito".', 'Dominio belvedere-wifi.test, non il sito dell\'albergo.', 'Il link arriva in una e-mail, non dalla pagina del Wi-Fi.'],
            },
            en: {
                ctx: 'You are at a hotel and you just connected your phone to the Wi-Fi.',
                subj: 'Finish signing in to the hotel Wi-Fi', body: ['Welcome! To finish signing in to the free Wi-Fi, enter your card details: it is only to check that you are a guest. There will be no charge.', '[[Finish signing in|https://belvedere-wifi.test/accesso]]'],
                why: 'Phishing: free Wi-Fi does not ask for your card to "check" you are a guest. "No charge" is just the reassuring line. The domain is belvedere-wifi.test, not the hotel\'s.',
                clues: ['Free Wi-Fi does not ask for a card, not even with "no charge".', 'Domain belvedere-wifi.test, not the hotel\'s site.', 'The link arrives in an e-mail, not on the Wi-Fi page itself.'],
            },
        },
        {
            id: 'b2-36', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Comune di Valmora - Polizia locale', addr: 'verbali@valmora.example',
            it: {
                ctx: 'Sei il proprietario dell\'auto targata AB123CD.',
                subj: 'Verbale 55102: notifica inviata per posta', body: ['Gentile automobilista,', 'il verbale n. 55102 ti è stato notificato per posta raccomandata alla residenza. Il pagamento si fa con il bollettino incluso nel plico, entro i termini indicati.', 'Per i dettagli: [[Consulta i verbali|https://www.valmora.example/verbali]]'],
                why: 'Legittimo: il Comune usa valmora.example, il link va al sito ufficiale e il pagamento non si fa da questa e-mail. Il verbale arriva per posta, come sempre.',
                clues: ['Dominio valmora.example, anche nel link.', 'Non chiede di pagare da questa e-mail.', 'Ti rimanda al bollettino che arriva con la posta.'],
            },
            en: {
                ctx: 'You are the registered owner of the car with plate AB123CD.',
                subj: 'Fine no. 55102: notified by post', body: ['Dear motorist,', 'fine no. 55102 was sent to your home address by registered post. Payment is made with the slip inside the envelope, by the deadline shown.', 'For details: [[Check the fines|https://www.valmora.example/verbali]]'],
                why: 'Legit: the council uses valmora.example, the link goes to the official site and payment is not made from this e-mail. The fine arrives by post, as usual.',
                clues: ['Domain valmora.example, in the link too.', 'It does not ask you to pay from this e-mail.', 'It sends you to the payment slip that comes by post.'],
            },
        },
        {
            id: 'b2-37', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Postalino', addr: 'sicurezza@postalino.example',
            it: {
                ctx: 'Ieri sera hai confermato il tuo numero di telefono su Postalino.',
                subj: 'Verifica completata: il tuo account è al sicuro', body: ['Ciao,', 'la verifica in due passaggi del tuo account Postalino è stata completata ieri sera. Non devi fare nulla e il tuo account non verrà chiuso.', 'Puoi controllare le impostazioni da [[Sicurezza|https://account.postalino.example/sicurezza]].'],
                why: 'Legittimo: conferma una verifica che hai fatto tu, il dominio è giusto e il link va alla pagina della sicurezza. Anche se parla di account e chiusura, non ti chiede di fare nulla.',
                clues: ['Dominio postalino.example, anche nel link.', 'Conferma qualcosa che hai appena fatto.', 'Non chiede dati né azioni.'],
            },
            en: {
                ctx: 'Yesterday evening you confirmed your phone number on Postalino.',
                subj: 'Verification complete: your account is safe', body: ['Hi,', 'the two-step verification of your Postalino account was completed last night. You do not need to do anything and your account will not be closed.', 'You can check the settings in [[Security|https://account.postalino.example/sicurezza]].'],
                why: 'Legit: it confirms a verification you did yourself, the domain is right and the link goes to the security page. Even though it talks about accounts and closing, it asks you to do nothing.',
                clues: ['Domain postalino.example, in the link too.', 'It confirms something you just did.', 'It asks you for no data and no action.'],
            },
        },
        {
            id: 'b2-38', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Biblioteca Civica di Valmora', addr: 'prestiti@bibliotecavalmora.example',
            it: {
                ctx: 'La settimana scorsa hai prenotato questo libro online.',
                subj: 'Il tuo libro è pronto al ritiro', body: ['Ciao Alex,', 'il libro che hai prenotato è pronto al banco prestiti. Puoi ritirarlo fino a venerdì: in biblioteca ti chiederanno solo la tessera.', '[[Vedi la tua prenotazione|https://www.bibliotecavalmora.example/prenotazioni]]'],
                why: 'Legittimo: un libro che hai prenotato tu, il dominio della biblioteca, nessun pagamento e nessun dato chiesto via e-mail.',
                clues: ['Dominio bibliotecavalmora.example, anche nel link.', 'Corrisponde a una prenotazione che hai fatto.', 'Chiede solo la tessera, nessun pagamento.'],
            },
            en: {
                ctx: 'Last week you reserved this book online.',
                subj: 'Your book is ready for pick-up', body: ['Hi Alex,', 'the book you reserved is ready at the lending desk. You can collect it until Friday: at the library they will only ask for your library card.', '[[See your reservation|https://www.bibliotecavalmora.example/prenotazioni]]'],
                why: 'Legit: a book you reserved yourself, the library\'s domain, no payment and no data asked for by e-mail.',
                clues: ['Domain bibliotecavalmora.example, in the link too.', 'It matches a reservation you made.', 'It only asks for your library card, no payment.'],
            },
        },
        {
            id: 'b2-39', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Albergo Belvedere', addr: 'reception@albergobelvedere.example',
            it: {
                ctx: 'Sei in hotel da due notti.',
                subj: 'Benvenuto all\'Albergo Belvedere: il Wi-Fi è già attivo', body: ['Buongiorno Alex,', 'il Wi-Fi è già attivo: scegli la rete "Belvedere Ospiti" e usa il codice scritto sul biglietto in camera. Non ti chiediamo nessun dato né la carta.', 'Per qualsiasi problema chiama la reception dal telefono della camera.'],
                why: 'Legittimo anche se sembra una pagina di accesso: il codice è sul biglietto in camera, non ti chiede la carta né di inserire dati su un sito. Il dominio è quello dell\'albergo.',
                clues: ['Dominio albergobelvedere.example, quello dell\'albergo.', 'Il codice sta sul biglietto in camera: non ti viene chiesto altro.', 'Nessun link e nessuna carta richiesta.'],
            },
            en: {
                ctx: 'You have been staying at the hotel for two nights.',
                subj: 'Welcome to Albergo Belvedere: the Wi-Fi is already on', body: ['Good morning Alex,', 'the Wi-Fi is already on: choose the "Belvedere Guests" network and use the code on the card in your room. We do not ask you for any data or card.', 'For any problem call reception from your room phone.'],
                why: 'Legit, even though it sounds like a sign-in page: the code is on the card in your room, and it does not ask for your card or for data on a website. The domain is the hotel\'s.',
                clues: ['Domain albergobelvedere.example, the hotel\'s own.', 'The code is on the card in your room: nothing else is asked.', 'No link and no card requested.'],
            },
        },
        {
            id: 'b2-40', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Studio Sorriso Valmora', addr: 'appuntamenti@sorrisovalmora.example',
            it: {
                ctx: 'Il mese scorso hai prenotato una visita di controllo dal dentista.',
                subj: 'Promemoria: visita di controllo giovedì alle 17:30', body: ['Gentile Alex,', 'ti ricordiamo la visita di controllo di giovedì alle 17:30. Se non puoi venire, disdici almeno 24 ore prima chiamando lo studio o dal tuo profilo.', '[[Gestisci l\'appuntamento|https://www.sorrisovalmora.example/appuntamenti]]'],
                why: 'Legittimo: un promemoria di un appuntamento che hai davvero preso. Dominio dello studio, nessun pagamento e nessun dato nuovo chiesto. Anche la disdetta con 24 ore di anticipo è normale.',
                clues: ['Dominio sorrisovalmora.example, anche nel link.', 'Ricorda un appuntamento che hai preso.', 'Non chiede pagamenti né dati nuovi.'],
            },
            en: {
                ctx: 'Last month you booked a check-up at the dentist.',
                subj: 'Reminder: check-up on Thursday at 17:30', body: ['Dear Alex,', 'this is a reminder of your check-up on Thursday at 17:30. If you cannot come, cancel at least 24 hours before by calling the clinic or from your profile.', '[[Manage the appointment|https://www.sorrisovalmora.example/appuntamenti]]'],
                why: 'Legit: a reminder for an appointment you really booked. The clinic\'s domain, no payment and no new personal data asked. A 24-hour cancellation rule is normal too.',
                clues: ['Domain sorrisovalmora.example, in the link too.', 'It reminds you of an appointment you booked.', 'It asks for no payment and no new data.'],
            },
        },
        // ---------- b2 (batch 5): ZTL fine, NFT by SMS, friend's shared doc, swapped parking QR, fake voice note; real shared doc, parcel pick-up, booking, grant result, price change ----------
        {
            id: 'b2-41', level: 'easy', kind: 'email', phish: true, tags: ['domain', 'payment', 'urgency'],
            from: 'Comune di Valmora - ZTL', addr: 'ztl@valmora-varchi.test',
            it: {
                subj: 'Accesso ZTL non autorizzato: sanzione 90 €', body: ['Gentile utente,', 'la targa AB123CD è stata rilevata da un varco ZTL senza permesso alle 08:14. Sanzione: 90 €, ridotta a 45 € se paghi entro 5 giorni.', '[[Paga la sanzione|https://valmora-varchi.test/ztl/pay]]'],
                why: 'Phishing: le sanzioni ZTL non si pagano da un link in e-mail con lo sconto lampo. Il dominio valmora-varchi.test non è quello del Comune, e chiede la carta. Se hai dubbi, cerca il Comune da solo.',
                clues: ['Dominio valmora-varchi.test, non quello del Comune.', 'Sconto per pagare in fretta: pressione.', 'Ti fa pagare con la carta da un link.'],
            },
            en: {
                subj: 'Unauthorised ZTL entry: €90 penalty', body: ['Dear user,', 'plate AB123CD was detected by a ZTL gate without a permit at 08:14. Penalty: €90, reduced to €45 if you pay within 5 days.', '[[Pay the penalty|https://valmora-varchi.test/ztl/pay]]'],
                why: 'Phishing: ZTL fines are not paid from a link in an e-mail with a flash discount. The domain valmora-varchi.test is not the council\'s, and it asks for your card. If in doubt, look up the council yourself.',
                clues: ['Domain valmora-varchi.test, not the council\'s.', 'A discount for paying fast: pressure.', 'Makes you pay by card from a link.'],
            },
        },
        {
            id: 'b2-42', level: 'easy', kind: 'sms', phish: true, tags: ['prize', 'urgency', 'domain'],
            from: 'LANTERNA', addr: 'LANTERNA',
            it: {
                body: ['Lanterna NFT: hai vinto il tuo NFT esclusivo! Accettalo entro stasera collegando il wallet: [[https://lanterna-nft.test/claim]]'],
                why: 'Phishing: un NFT "vinto" che devi accettare collegando il wallet è un modo per svuotarlo. Nessun marketplace regala un NFT esclusivo via SMS, e il dominio è lanterna-nft.test.',
                clues: ['Premio inatteso via SMS.', 'Collegare il wallet dà il permesso di svuotarlo.', 'Scadenza entro stasera.'],
            },
            en: {
                body: ['Lanterna NFT: you won your exclusive NFT! Accept it by tonight by connecting your wallet: [[https://lanterna-nft.test/claim]]'],
                why: 'Phishing: an NFT "won" that you must accept by connecting your wallet is a way to empty it. No marketplace gives away an exclusive NFT by SMS, and the domain is lanterna-nft.test.',
                clues: ['Unexpected prize by SMS.', 'Connecting the wallet gives permission to empty it.', 'Deadline tonight.'],
            },
        },
        {
            id: 'b2-43', level: 'hard', kind: 'chat', phish: true, tags: ['friend', 'link', 'domain', 'credentials'],
            app: 'Ronza', from: 'Tommaso', addr: 'Tommaso',
            it: {
                ctx: 'Il gruppo di classe sta preparando una ricerca comune.',
                body: ['Ehi, ti ho condiviso la ricerca di scienze: dimmi se va bene prima di domani 📄', 'Apri il documento: [[Ricerca scienze - Documento|https://docs-classe.test/share/ricerca]]'],
                why: 'Phishing: un amico che "condivide" un documento con un link ti porta a una pagina finta. Il link va a docs-classe.test, e l\'account del compagno potrebbe essere stato rubato: chiedi a voce prima di aprire.',
                clues: ['L\'account di un compagno può essere stato rubato.', 'Il link porta a docs-classe.test, non a un servizio di documenti.', 'Il documento è un pretesto per farti fare il login.'],
            },
            en: {
                ctx: 'Your class group is preparing a joint science project.',
                body: ['Hey, I shared the science project with you: tell me if it is fine before tomorrow 📄', 'Open the document: [[Science project - Document|https://docs-classe.test/share/ricerca]]'],
                why: 'Phishing: a friend "sharing" a document with a link takes you to a fake page. The link goes to docs-classe.test, and the classmate\'s account may have been stolen: check by voice before opening.',
                clues: ['A classmate\'s account may have been stolen.', 'The link goes to docs-classe.test, not a document service.', 'The document is a pretext to make you log in.'],
            },
        },
        {
            id: 'b2-44', level: 'hard', kind: 'email', phish: true, tags: ['qr', 'payment', 'domain'],
            from: 'ParcoFacile Assistenza', addr: 'assistenza@parcofacile-zone.test', qr: 'https://parcofacile-zone.test/pay/nuovo4',
            it: {
                subj: 'Adesivo QR sostituito: nuovo codice per pagare la sosta', body: ['Gentile cliente,', 'abbiamo sostituito l\'adesivo QR del parchimetro di via del Lago, perché quello vecchio era danneggiato. Per pagare la sosta usa il nuovo codice qui sotto: il vecchio non è più valido.'],
                why: 'Phishing ("quishing"): un gestore raramente scrive per dirti di usare un altro QR. Il codice porta a parcofacile-zone.test, e la pagina chiederà la carta. Se il QR è diverso da quello sul parchimetro, non usarlo.',
                clues: ['Ti dice di usare un QR "nuovo", diverso da quello sul parchimetro.', 'Il QR porta a parcofacile-zone.test, non al gestore.', 'Chiede di pagare la sosta con la carta dalla pagina del QR.'],
            },
            en: {
                subj: 'QR sticker replaced: new code to pay for parking', body: ['Dear customer,', 'we replaced the QR sticker on the parking meter in Lake Street because the old one was damaged. To pay for parking use the new code below: the old one no longer works.'],
                why: 'Phishing ("quishing"): an operator rarely e-mails you to say to use a different QR. The code leads to parcofacile-zone.test, and the page will ask for your card. If the QR is different from the one on your meter, do not use it.',
                clues: ['It tells you to use a "new" QR, different from the one on the meter.', 'The QR leads to parcofacile-zone.test, not to the operator.', 'It asks you to pay for parking by card from the QR page.'],
            },
        },
        {
            id: 'b2-45', level: 'hard', kind: 'chat', phish: true, tags: ['spoof', 'link', 'domain', 'credentials'],
            app: 'Ronza', from: '+44 7700 900968', addr: '+44 7700 900968',
            it: {
                ctx: 'Un numero che non hai in rubrica ti ha scritto.',
                body: ['Ciao! Sono Nico, ho il telefono nuovo, questo è il mio numero 📱', 'Ti ho mandato un vocale importante nel gruppo ma non si sente bene. Ascoltalo qui: [[Ascolta il vocale|https://vocali-ronza.test/nico]]'],
                why: 'Phishing: un "amico" con un numero nuovo manda un vocale da ascoltare su un link. Il link porta a vocali-ronza.test, non all\'app, e chiede di entrare: la pagina ruba l\'account Ronza.',
                clues: ['Numero nuovo di un amico: verifica prima col vecchio numero.', 'Un vocale che non si sente: scusa per portarti su un link.', 'Il link porta a vocali-ronza.test e chiede di entrare.'],
            },
            en: {
                ctx: 'A number you do not have saved has messaged you.',
                body: ['Hi! It\'s Nico, I have a new phone, this is my new number 📱', 'I sent you an important voice note in the group but it does not play well. Listen to it here: [[Listen to the voice note|https://vocali-ronza.test/nico]]'],
                why: 'Phishing: a "friend" with a new number sends a voice note to listen to through a link. The link goes to vocali-ronza.test, not to the app, and asks you to log in: the page steals the Ronza account.',
                clues: ['A friend\'s new number: check with the old number first.', 'A voice note that does not play: an excuse to send you to a link.', 'The link goes to vocali-ronza.test and asks you to log in.'],
            },
        },
        {
            id: 'b2-46', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Sofia (tramite Postalino Drive)', addr: 'condivisione@postalino.example',
            it: {
                ctx: 'Hai chiesto a Sofia gli esercizi di fisica.',
                subj: 'Sofia ti ha condiviso "Esercizi di fisica" (sola lettura)', body: ['Ciao Alex,', 'Sofia ti ha condiviso il documento "Esercizi di fisica" in sola lettura, come le avevi chiesto.', '[[Apri il documento|https://drive.postalino.example/doc/fisica-22]]'],
                why: 'Legittimo: un documento che hai chiesto tu, condiviso dal dominio vero (postalino.example), in sola lettura, senza chiedere password.',
                clues: ['Dominio postalino.example, anche nel link.', 'Corrisponde a una richiesta che hai fatto.', 'Sola lettura: non ti chiede di inserire una password qui.'],
            },
            en: {
                ctx: 'You asked Sofia for the physics exercises.',
                subj: 'Sofia shared "Physics exercises" with you (view only)', body: ['Hi Alex,', 'Sofia shared the document "Physics exercises" with you in view-only mode, as you asked.', '[[Open the document|https://drive.postalino.example/doc/fisica-22]]'],
                why: 'Legit: a document you asked for, shared from the real domain (postalino.example), view only, without asking for a password.',
                clues: ['Domain postalino.example, in the link too.', 'It matches a request you made.', 'View only: it does not ask you to enter a password here.'],
            },
        },
        {
            id: 'b2-47', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Pacchetto Express', addr: 'notifiche@pacchettoexpress.example',
            it: {
                ctx: 'Al momento dell\'ordine hai scelto il ritiro in un punto di ritiro.',
                subj: 'Il tuo pacco è al punto di ritiro', body: ['Ciao,', 'il pacco è pronto al punto di ritiro Bar Centrale, via Roma 12. Porta un documento: hai 3 giorni per ritirarlo.'],
                why: 'Legittimo: un avviso sul punto di ritiro che hai scelto tu, dominio giusto, nessun link e nessuna richiesta di soldi o dati.',
                clues: ['Dominio pacchettoexpress.example.', 'Coerente con il punto di ritiro che hai scelto.', 'Nessun link e nessun pagamento.'],
            },
            en: {
                ctx: 'When you ordered, you chose pick-up at a collection point.',
                subj: 'Your parcel is at the collection point', body: ['Hi,', 'your parcel is ready at the Central Bar collection point, Via Roma 12. Bring an ID: you have 3 days to collect it.'],
                why: 'Legit: a notice about the pick-up point you chose, correct domain, no link and no request for money or data.',
                clues: ['Domain pacchettoexpress.example.', 'It matches the pick-up point you chose.', 'No link and no payment.'],
            },
        },
        {
            id: 'b2-48', level: 'easy', kind: 'email', phish: false, tags: [],
            from: 'Osteria Caprifoglio', addr: 'prenotazioni@caprifoglio.example',
            it: {
                ctx: 'Hai prenotato un tavolo per sabato sera.',
                subj: 'Prenotazione confermata: sabato alle 20:30, 4 persone', body: ['Ciao Alex,', 'il tuo tavolo per 4 persone è confermato sabato alle 20:30. Se devi disdire, scrivi a questa e-mail entro venerdì.'],
                why: 'Legittimo: conferma una prenotazione che hai fatto, dal dominio dell\'osteria, senza link e senza richieste di pagamento.',
                clues: ['Dominio caprifoglio.example.', 'Corrisponde alla prenotazione che hai fatto.', 'Nessun link e nessun pagamento richiesto.'],
            },
            en: {
                ctx: 'You booked a table for Saturday evening.',
                subj: 'Booking confirmed: Saturday at 20:30, 4 people', body: ['Hi Alex,', 'your table for 4 people is confirmed for Saturday at 20:30. If you need to cancel, write to this e-mail by Friday.'],
                why: 'Legit: it confirms a booking you made, from the restaurant\'s domain, with no link and no payment request.',
                clues: ['Domain caprifoglio.example.', 'It matches the booking you made.', 'No link and no payment requested.'],
            },
        },
        {
            id: 'b2-49', level: 'hard', kind: 'email', phish: false, tags: [],
            from: 'Segreteria Studenti Università di Valfiorita', addr: 'borse@unvalfiorita.example',
            it: {
                ctx: 'A settembre hai fatto domanda per una borsa di studio.',
                subj: 'Esito della domanda di borsa di studio', body: ['Gentile studente,', 'l\'esito della domanda di borsa di studio è disponibile nell\'area riservata del portale universitario. Non devi inviare nulla: la comunicazione ufficiale resta lì.', 'Non ti chiederemo mai dati bancari o password via e-mail.'],
                why: 'Legittimo: un esito che ti aspetti, dal dominio dell\'università, senza link né richieste. Ti rimanda al portale che usi già, come fanno gli enti seri.',
                clues: ['Dominio unvalfiorita.example, quello dell\'università.', 'Nessun link: ti rimanda al portale che usi già.', 'Avvisa che non chiederà dati né password.'],
            },
            en: {
                ctx: 'You applied for a study grant in September.',
                subj: 'Result of your study grant application', body: ['Dear student,', 'the result of your study grant application is available in the private area of the university portal. You do not need to send anything: the official notice stays there.', 'We will never ask you for bank details or passwords by e-mail.'],
                why: 'Legit: a result you were expecting, from the university\'s domain, with no link and no request. It sends you to the portal you already use, as serious bodies do.',
                clues: ['Domain unvalfiorita.example, the university\'s.', 'No link: it sends you to the portal you already use.', 'It warns that it will not ask for data or passwords.'],
            },
        },
        {
            id: 'b2-50', level: 'hard', kind: 'sms', phish: false, tags: [],
            from: 'AuroraMob', addr: 'AuroraMob',
            it: {
                ctx: 'Sei cliente AuroraMob da tre anni.',
                body: ['AuroraMob: dal 1° febbraio il tuo piano passa da 12 € a 13 € al mese. Non devi fare nulla. Dettagli nell\'app.'],
                why: 'Legittimo: una notizia sgradita, ma senza link né richieste. Ti manda all\'app che usi già. Parlare di soldi non fa di un messaggio una truffa.',
                clues: ['Nessun link e nessuna richiesta.', 'Ti rimanda all\'app che usi già.', 'Un aumento di prezzo non è di per sé un segnale di truffa.'],
            },
            en: {
                ctx: 'You have been an AuroraMob customer for three years.',
                body: ['AuroraMob: from 1 February your plan changes from €12 to €13 a month. You do not need to do anything. Details in the app.'],
                why: 'Legit: unwelcome news, but no link and no request. It sends you to the app you already use. Talking about money does not make a message a scam.',
                clues: ['No link and no request.', 'It sends you to the app you already use.', 'A price rise is not a scam sign in itself.'],
            },
        },
    ];
    if (typeof module !== 'undefined' && module.exports) { module.exports = SCENARIOS; return; }
    root.PhishData = SCENARIOS;
})(typeof window !== 'undefined' ? window : globalThis);
