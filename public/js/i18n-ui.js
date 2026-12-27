// public/js/i18n-ui.js — the texts of the desktop scripts and of the small PHP pages (English first, then Italian). Needs js/i18n.js before it.
// Text that PHP writes itself uses tt() / tr() instead; this file is only for what JavaScript puts on the screen.
VBI18N.add('en', {
    error: 'ERROR', failed: 'Failed', loading: 'Loading...', today: 'Today', warning: 'WARNING', uplink_error: 'Uplink error.',
    lang_unknown: 'unknown language',
    up_sending: 'Sending…', up_done: 'Sent. Thank you!', up_fail: 'Not sent: the server does not answer. Try again in a while.', up_btn: 'Send',
    gb_empty: 'No signatures yet. Be the first.', gb_remove: 'Remove entry', gb_load_fail: 'Failed to load the wall.',
    gb_signed: 'Signed.', gb_sign_fail: 'Failed to sign.',
    st_online: 'online', st_offline: 'no answer', st_link: 'Server', st_uptime: 'On for', st_load: 'Load (1, 5, 15 min)', st_memory: 'Memory in use', st_services: 'Services', st_up: 'works', st_down: 'stopped',
    st_sampled: 'Measured {n} s ago',
    dm_none: 'No conversations yet. Find a user above to start one.', dm_loading: 'loading older messages…', dm_start: 'start of the conversation',
    dm_block: 'Block', dm_unblock: 'Unblock', dm_you_blocked: 'You blocked this user.', dm_cannot: 'You cannot write to this user.',
    dm_confirm_block: 'Block {u}? Neither of you will be able to write to the other.', dm_nouser: 'No user found',
    dm_blocked: 'blocked', dm_you: 'you:', dm_deleted: 'message deleted', dm_delete: 'Delete this message', dm_confirm_delete: 'Delete this message? It disappears for both of you.',
    dm_seen: 'Seen', dm_noblocks: 'You have not blocked anybody.',
    dm_sealed: 'encrypted message', dm_open: 'not encrypted', dm_odd: 'unknown key', dm_need_phrase: 'Encrypted message: write your recovery phrase to read it', dm_wait: 'One moment…',
    dm_lost_key: 'Message encrypted with an old key that is not in this browser', dm_broken: 'This message does not open: it was changed, or the key is another one',
    dm_state_on: 'Encrypted', dm_state_off: 'Not encrypted', dm_state_wait: 'Encrypted, but on hold',
    dm_number: 'Safety number: read it aloud to {u}, on the phone or in person. If you both see the same one, nobody is in the middle.',
    dm_they_off: 'The server can read these messages. You have switched the encryption on, {u} has not yet.', dm_you_off: 'The server can read these messages. {u} has switched the encryption on: do it too in Options.',
    dm_none_on: 'The server can read these messages. To close them, both of you switch the encryption on in Options.',
    dm_why_changed: 'The key of {u} has changed. Maybe they lost their phrase and made a new one; maybe somebody is in the middle. Ask them, not here, and compare the safety number.',
    dm_accept: 'I have checked, go on', dm_why_locked: 'This conversation is encrypted and your key is not in this browser. Write your recovery phrase to read and to write.',
    dm_why_stopped: 'This conversation was encrypted, but one of you has switched the encryption off. From now on the server could read what you write.', dm_plain: 'Write without encryption',
    dm_stop: 'Not sent: first read the warning above.', dm_refused: 'Not sent: the encryption of this conversation has just changed. Look above, then send again.',
    dm_phrase: 'Recovery phrase', dm_phrase_go: 'Open', dm_wrong_phrase: 'The phrase is not right.', dm_enc_none: 'This browser cannot encrypt (an up-to-date browser and an https address are needed).',
    dm_phrase_new: 'This is your recovery phrase. Write it down where you will find it again: it is needed on a new phone or browser, it is shown only now, and nobody can give it back to you.',
    dm_phrase_saved: 'I have written it down', dm_enc_finish: 'Switch on', dm_enc_is_on: 'On, and your key is in this browser.', dm_enc_locked: 'On, but your key is not in this browser.', dm_enc_is_off: 'Off.',
    dm_enc_on: 'Switch on', dm_enc_stop: 'Switch off', dm_enc_stop_sure: 'Switch the encryption off? The server will be able to read the next messages, in all your conversations.', dm_enc_new: 'I lost the phrase: new keys',
    dm_enc_new_sure: 'Make new keys? The messages encrypted until now will open only in the browsers that already have the old key. Whoever writes to you will see a warning.',
    pk_top: 'TOP PLAYERS // hands won', pk_player: 'PLAYER', pk_won: 'WON', pk_crwon: 'CR WON', pk_nohands: 'No hands recorded yet. Log in and play to get on the board.',
    pk_biggest: 'Your biggest pot: {n} CR', pk_lb_fail: 'Leaderboard unavailable.', pk_room: 'ROOM', pk_stage: 'STAGE', pk_nocards: 'NO CARDS DEALT',
    pk_folded: 'FOLDED', pk_empty: 'TABLE EMPTY. PRESS "SEAT" TO JOIN.', pk_create_fail: 'Failed to create room.',
    tool_err: 'ERROR: INVALID INPUT FOR SELECTED MODE',
    hk_overflow: 'BREACH FAILED: BUFFER OVERFLOW', hk_ok: 'BREACH SUCCESSFUL: ACCESS GRANTED', hk_trace: 'BREACH FAILED: TRACE DETECTED',
    arg_ok: 'DECRYPTION SUCCESSFUL', arg_log1: 'System architecture designed by Denys. All nodes operational under Ubuntu kernel 6.8.0.',
    arg_log2: "Try running 'theme matrix' or 'theme cyberpunk' inside the shell terminal.", arg_enter: 'Write a key first.', arg_denied: 'This key opens nothing',
    ad_confirm: 'Delete your account and your data for good? This cannot be undone.', ad_deleting: 'Deleting...',
    ad_done: 'Done: your account and data were deleted. Goodbye!', ad_fail: 'Could not delete the account.', ad_net: 'Network error: try again.',
    ch_online: '● {n} online', ch_typing1: '{u} is typing…', ch_typingn: '{u} are typing…', ch_typing_many: 'several people are typing…',
    ch_delete: 'Delete transmission', ch_send_fail: 'Failed to send message.',
    ch_reply: 'Reply', ch_replying: 'Reply to {u}:', ch_reply_off: 'Do not reply to this message', ch_actions: 'Reply or react to {u}', ch_quote_gone: 'This message was removed',
    ch_quote_gone_send: 'the message you were answering was removed. Send again without the quote.', ch_votes: '{n} votes', ch_vote1: '1 vote', ch_vote_login: 'log in to vote',
    ch_help_poll: 'Poll: /poll Pizza or sushi? | Pizza | Sushi (2 to 6 different choices, at most 80 characters each). Everybody with an account has one vote and can change it.',
    ch_help_more: 'The ⋯ button next to a message: reply to it or react. Press your reaction again to remove it.',
    ch_called: '{u} mentioned you in #{r}', ch_notify_none: 'This browser does not support notifications.', ch_notify_on: 'Notifications enabled: you will be alerted when someone @mentions you.',
    ch_notify_off: 'Notifications blocked. Allow them in the browser site settings.',
    no_write: 'an administrator has blocked you: you cannot write.', no_write_min: 'you cannot write for {n} more minutes.', no_fast: 'too many messages in a short time: wait a moment.', no_long: 'the message is too long.',
    no_read_only: 'only the administrators write in this room.', no_command: 'unknown command: nothing was sent.', no_room: 'this room does not exist: nothing was sent.',
    ch_help_mention: '@name calls somebody. /notify turns on the notifications for when somebody calls you.',
    rp_title: 'Report to the administrators', rp_sure: 'Report this message to the administrators?', rp_done: 'Reported', rp_fail: 'Report not sent: try again later.',
    mt_usage: 'Usage: meteo <city>', mt_wait: 'Asking for the weather…', mt_off: 'The weather is switched off on this site.', mt_none: 'No city called "{c}".', mt_slow: 'Too many requests: try again in a few minutes.',
    mt_fail: 'The weather service does not answer. Try again later.', mt_now: 'Now: {t}°C (feels like {f}), {w}, humidity {h}%, wind {v} km/h', mt_day: '{d}: {a} to {b}°C, {w}, chance of rain {r}%', mt_by: 'Weather: Open-Meteo.com (CC BY 4.0)',
    wx_0: 'clear sky', wx_1: 'mainly clear', wx_2: 'partly cloudy', wx_3: 'overcast', wx_fog: 'fog', wx_drizzle: 'drizzle', wx_rain: 'rain', wx_snow: 'snow', wx_showers: 'showers', wx_storm: 'thunderstorm', wx_x: 'unknown sky',
    cow_usage: 'Usage: cowsay <text>', snd_usage: 'Usage: suoni on|off', snd_on: 'Sounds: on.', snd_off: 'Sounds: off.'
});
VBI18N.add('it', {
    error: 'ERRORE', failed: 'Non riuscito', loading: 'Caricamento...', today: 'Oggi', warning: 'ATTENZIONE', uplink_error: 'Errore di collegamento.',
    lang_unknown: 'lingua sconosciuta',
    up_sending: 'Invio…', up_done: 'Inviato. Grazie!', up_fail: 'Non inviato: il server non risponde. Riprova tra poco.', up_btn: 'Invia',
    gb_empty: 'Ancora nessuna firma. La prima può essere la tua.', gb_remove: 'Rimuovi la firma', gb_load_fail: 'Non riesco a caricare la bacheca.',
    gb_signed: 'Firmato.', gb_sign_fail: 'Firma non riuscita.',
    st_online: 'online', st_offline: 'non risponde', st_link: 'Server', st_uptime: 'Acceso da', st_load: 'Carico (1, 5, 15 min)', st_memory: 'Memoria usata', st_services: 'Servizi', st_up: 'funziona', st_down: 'fermo',
    st_sampled: 'Misurato {n} s fa',
    dm_none: 'Ancora nessuna conversazione. Cerca un utente qui sopra per iniziarne una.', dm_loading: 'carico i messaggi precedenti…', dm_start: 'inizio della conversazione',
    dm_block: 'Blocca', dm_unblock: 'Sblocca', dm_you_blocked: 'Hai bloccato questo utente.', dm_cannot: 'Non puoi scrivere a questo utente.',
    dm_confirm_block: 'Bloccare {u}? Nessuno dei due potrà scrivere all\'altro.', dm_nouser: 'Nessun utente trovato',
    dm_blocked: 'bloccato', dm_you: 'tu:', dm_deleted: 'messaggio eliminato', dm_delete: 'Elimina questo messaggio', dm_confirm_delete: 'Eliminare questo messaggio? Sparisce per tutti e due.',
    dm_seen: 'Visto', dm_noblocks: 'Non hai bloccato nessuno.',
    dm_sealed: 'messaggio cifrato', dm_open: 'non cifrato', dm_odd: 'chiave sconosciuta', dm_need_phrase: 'Messaggio cifrato: per leggerlo scrivi la frase di recupero', dm_wait: 'Un attimo…',
    dm_lost_key: 'Messaggio cifrato con una vecchia chiave che in questo browser non c\'è', dm_broken: 'Questo messaggio non si apre: è stato cambiato, o la chiave è un\'altra',
    dm_state_on: 'Cifrata', dm_state_off: 'Non cifrata', dm_state_wait: 'Cifrata, ma in attesa',
    dm_number: 'Numero di sicurezza: leggilo a voce a {u}, al telefono o di persona. Se vedete lo stesso, in mezzo non c\'è nessuno.',
    dm_they_off: 'Il server può leggere questi messaggi. Tu hai attivato la cifratura, {u} non ancora.', dm_you_off: 'Il server può leggere questi messaggi. {u} ha attivato la cifratura: fallo anche tu in Opzioni.',
    dm_none_on: 'Il server può leggere questi messaggi. Per chiuderli attivate tutti e due la cifratura in Opzioni.',
    dm_why_changed: 'La chiave di {u} è cambiata. Forse ha perso la frase e ne ha fatta una nuova; forse c\'è qualcuno in mezzo. Chiediglielo, non qui, e confrontate il numero di sicurezza.',
    dm_accept: 'Ho controllato, continua', dm_why_locked: 'Questa conversazione è cifrata e la tua chiave non è in questo browser. Per leggere e scrivere serve la frase di recupero.',
    dm_why_stopped: 'Questa conversazione era cifrata, ma uno di voi due ha spento la cifratura. Da adesso il server potrebbe leggere quello che scrivi.', dm_plain: 'Scrivi senza cifratura',
    dm_stop: 'Non inviato: prima leggi l\'avviso qui sopra.', dm_refused: 'Non inviato: la cifratura di questa conversazione è appena cambiata. Guarda qui sopra, poi invia di nuovo.',
    dm_phrase: 'Frase di recupero', dm_phrase_go: 'Apri', dm_wrong_phrase: 'La frase non è giusta.', dm_enc_none: 'Questo browser non può cifrare (serve un browser aggiornato e un indirizzo https).',
    dm_phrase_new: 'Questa è la tua frase di recupero. Scrivila dove la ritroverai: serve su un telefono o un browser nuovo, si vede solo adesso e nessuno può ridartela.',
    dm_phrase_saved: 'L\'ho scritta', dm_enc_finish: 'Attiva', dm_enc_is_on: 'Attiva, e la tua chiave è in questo browser.', dm_enc_locked: 'Attiva, ma la tua chiave non è in questo browser.', dm_enc_is_off: 'Spenta.',
    dm_enc_on: 'Attiva', dm_enc_stop: 'Spegni', dm_enc_stop_sure: 'Spegnere la cifratura? Il server potrà leggere i prossimi messaggi, in tutte le tue conversazioni.', dm_enc_new: 'Ho perso la frase: chiavi nuove',
    dm_enc_new_sure: 'Fare chiavi nuove? I messaggi cifrati finora si apriranno solo nei browser che hanno già la vecchia chiave. Chi ti scrive vedrà un avviso.',
    pk_top: 'MIGLIORI GIOCATORI // mani vinte', pk_player: 'GIOCATORE', pk_won: 'VINTE', pk_crwon: 'CR VINTI', pk_nohands: 'Ancora nessuna mano registrata. Accedi e gioca per entrare in classifica.',
    pk_biggest: 'Il tuo piatto più grande: {n} CR', pk_lb_fail: 'Classifica non disponibile.', pk_room: 'STANZA', pk_stage: 'FASE', pk_nocards: 'NESSUNA CARTA SUL TAVOLO',
    pk_folded: 'PASSATO', pk_empty: 'TAVOLO VUOTO. PREMI "SIEDITI" PER ENTRARE.', pk_create_fail: 'Non riesco a creare la stanza.',
    tool_err: 'ERRORE: INPUT NON VALIDO PER LA MODALITÀ SCELTA',
    hk_overflow: 'INTRUSIONE FALLITA: BUFFER PIENO', hk_ok: 'INTRUSIONE RIUSCITA: ACCESSO CONCESSO', hk_trace: 'INTRUSIONE FALLITA: TRACCIATO',
    arg_ok: 'DECIFRATURA RIUSCITA', arg_log1: 'Architettura del sistema progettata da Denys. Tutti i nodi funzionano su Ubuntu, kernel 6.8.0.',
    arg_log2: "Prova a scrivere 'theme matrix' o 'theme cyberpunk' nel terminale.", arg_enter: 'Prima scrivi una chiave.', arg_denied: 'Questa chiave non apre niente',
    ad_confirm: 'Eliminare per sempre il tuo account e i tuoi dati? Non si può annullare.', ad_deleting: 'Eliminazione...',
    ad_done: 'Fatto: account e dati eliminati. Ciao!', ad_fail: 'Non sono riuscito a eliminare l\'account.', ad_net: 'Errore di rete: riprova.',
    ch_online: '● {n} online', ch_typing1: '{u} sta scrivendo…', ch_typingn: '{u} stanno scrivendo…', ch_typing_many: 'più persone stanno scrivendo…',
    ch_delete: 'Elimina messaggio', ch_send_fail: 'Invio non riuscito.',
    ch_reply: 'Rispondi', ch_replying: 'Risposta a {u}:', ch_reply_off: 'Non rispondere a questo messaggio', ch_actions: 'Rispondi o reagisci a {u}', ch_quote_gone: 'Questo messaggio è stato tolto',
    ch_quote_gone_send: 'il messaggio a cui rispondevi è stato tolto. Invia di nuovo senza la citazione.', ch_votes: '{n} voti', ch_vote1: '1 voto', ch_vote_login: 'accedi per votare',
    ch_help_poll: 'Sondaggio: /poll Pizza o sushi? | Pizza | Sushi (da 2 a 6 scelte diverse, al massimo 80 caratteri l\'una). Chi ha un account ha un voto e può cambiarlo.',
    ch_help_more: 'Il pulsante ⋯ accanto a un messaggio: rispondi o metti una reazione. Premi di nuovo la tua reazione per toglierla.',
    ch_called: '{u} ti ha chiamato in #{r}', ch_notify_none: 'Questo browser non può mostrare notifiche.', ch_notify_on: 'Notifiche attive: ti avvisiamo quando qualcuno ti chiama con @.',
    ch_notify_off: 'Le notifiche sono bloccate: consentile nelle impostazioni del browser per questo sito.',
    no_write: 'un amministratore ti ha bloccato: non puoi scrivere.', no_write_min: 'non puoi scrivere ancora per {n} minuti.', no_fast: 'troppi messaggi in poco tempo: aspetta un momento.', no_long: 'il messaggio è troppo lungo.',
    no_read_only: 'in questa stanza scrivono solo gli amministratori.', no_command: 'comando sconosciuto: non è stato inviato niente.', no_room: 'questa stanza non esiste: non è stato inviato niente.',
    ch_help_mention: '@nome chiama qualcuno. /notify accende le notifiche per quando qualcuno ti chiama.',
    rp_title: 'Segnala agli amministratori', rp_sure: 'Segnalare questo messaggio agli amministratori?', rp_done: 'Segnalato', rp_fail: 'Segnalazione non inviata: riprova più tardi.',
    mt_usage: 'Uso: meteo <città>', mt_wait: 'Chiedo il tempo che fa…', mt_off: 'Il meteo è spento su questo sito.', mt_none: 'Nessuna città che si chiama "{c}".', mt_slow: 'Troppe richieste: riprova tra qualche minuto.',
    mt_fail: 'Il servizio meteo non risponde. Riprova più tardi.', mt_now: 'Adesso: {t}°C (percepiti {f}), {w}, umidità {h}%, vento {v} km/h', mt_day: '{d}: da {a} a {b}°C, {w}, rischio pioggia {r}%', mt_by: 'Meteo: Open-Meteo.com (CC BY 4.0)',
    wx_0: 'sereno', wx_1: 'quasi sereno', wx_2: 'poco nuvoloso', wx_3: 'coperto', wx_fog: 'nebbia', wx_drizzle: 'pioviggine', wx_rain: 'pioggia', wx_snow: 'neve', wx_showers: 'rovesci', wx_storm: 'temporale', wx_x: 'cielo sconosciuto',
    cow_usage: 'Uso: cowsay <testo>', snd_usage: 'Uso: suoni on|off', snd_on: 'Suoni: accesi.', snd_off: 'Suoni: spenti.'
});

// the admin pages: e-mail box (mail.js) and people panel (admin_users.js)
VBI18N.add('en', {
    wrong: 'Something went wrong.',
    mb_sending: 'Sending: {d}', mb_off: 'Sending: OFF (MAIL_DRIVER is empty)', mb_counts: ' · today {a}/{b} · waiting {c} · failed {d}', mb_news: ' · can get news: {a} (supporters {b})',
    mb_nothing: 'Nothing here.', mb_nosubject: '(no subject)', mb_people: '{n} people', mb_readonly: 'This message was sent: it cannot be changed.', mb_saved: 'Draft saved.',
    mb_test: 'Test queued ({n}). Press SEND NOW if no worker runs.', mb_confirm: 'Send this message to {n} people? It cannot be undone.', mb_queued: 'Queued for {n} people.',
    mb_del: 'Delete this draft?', mb_off2: 'Sending is OFF: set MAIL_DRIVER in .env.', mb_sent: 'Sent {a}, waiting {b}.',
    au_people: 'People', au_new7: 'New (7 days)', au_admins: 'Admins', au_banned: 'Banned', au_withmail: 'With e-mail', au_news: 'Want news', au_nobody: 'Nobody found.',
    au_t_admin: 'admin', au_t_banned: 'banned', au_t_supporter: 'supporter', au_t_mailnews: 'e-mail + news', au_t_unconf: 'e-mail unconfirmed', au_done: 'Done.', au_saved: 'Saved.',
    au_subject: 'Subject', au_msgph: 'Message (plain text)', au_msg: 'Message', au_joined: 'Joined', au_role: 'Role', au_r_admin: 'Administrator', au_r_user: 'Standard user',
    au_status: 'Status', au_s_banned: 'Banned', au_s_timed: 'Timed out until {d}', au_s_active: 'Active', au_confirmed: 'confirmed', au_notconf: 'not confirmed', au_wantsnews: ', wants news', au_none: 'none',
    au_activity: 'Activity', au_counts: '{a} chat messages · {b} classes · {c} notes', au_f_read: 'Can read books', au_f_upload: 'Can upload books', au_f_cv: 'Can see the résumé', au_f_mail: 'Can use the e-mail box', au_f_hunter: 'Can see Hunter', au_f_mailout: 'Can e-mail outside the site', au_f_ads: 'Never sees ads',
    au_badge_off: 'Remove supporter badge', au_badge_on: 'Give supporter badge', au_timeout: 'Time out 1 hour', au_timeout_done: 'Timed out for 1 hour.', au_ban: 'Ban', au_ban_confirm: 'Ban {u}?', au_banned_done: 'Banned.',
    au_lift: 'Lift ban / timeout', au_lifted: 'Lifted.', au_sendmail: 'Send an e-mail', au_send: 'SEND', au_send_confirm: 'Send this message to {u}?',
    au_f_off: 'Saved in the queue: sending is OFF (MAIL_DRIVER).', au_f_sent: 'Sent.', au_f_queued: 'Queued.', au_unconf_note: 'The address is not confirmed yet: nothing can be sent to it.',
    au_noaddr: 'This person has not given an e-mail address.', au_hist: 'Latest e-mails to this person'
});
VBI18N.add('it', {
    wrong: 'Qualcosa è andato storto.',
    mb_sending: 'Invio: {d}', mb_off: 'Invio: SPENTO (MAIL_DRIVER è vuoto)', mb_counts: ' · oggi {a}/{b} · in attesa {c} · falliti {d}', mb_news: ' · possono ricevere novità: {a} (sostenitori {b})',
    mb_nothing: 'Qui non c\'è niente.', mb_nosubject: '(senza oggetto)', mb_people: '{n} persone', mb_readonly: 'Questo messaggio è stato inviato: non si può modificare.', mb_saved: 'Bozza salvata.',
    mb_test: 'Prova in coda ({n}). Premi INVIA ORA se nessun lavoro è attivo.', mb_confirm: 'Inviare questo messaggio a {n} persone? Non si può annullare.', mb_queued: 'In coda per {n} persone.',
    mb_del: 'Eliminare questa bozza?', mb_off2: 'L\'invio è SPENTO: imposta MAIL_DRIVER in .env.', mb_sent: 'Inviati {a}, in attesa {b}.',
    au_people: 'Persone', au_new7: 'Nuovi (7 giorni)', au_admins: 'Amministratori', au_banned: 'Bannati', au_withmail: 'Con e-mail', au_news: 'Vogliono le novità', au_nobody: 'Nessuno trovato.',
    au_t_admin: 'admin', au_t_banned: 'bannato', au_t_supporter: 'sostenitore', au_t_mailnews: 'e-mail + novità', au_t_unconf: 'e-mail non confermata', au_done: 'Fatto.', au_saved: 'Salvato.',
    au_subject: 'Oggetto', au_msgph: 'Messaggio (solo testo)', au_msg: 'Messaggio', au_joined: 'Iscritto il', au_role: 'Ruolo', au_r_admin: 'Amministratore', au_r_user: 'Utente normale',
    au_status: 'Stato', au_s_banned: 'Bannato', au_s_timed: 'Sospeso fino a {d}', au_s_active: 'Attivo', au_confirmed: 'confermato', au_notconf: 'non confermato', au_wantsnews: ', vuole le novità', au_none: 'nessuna',
    au_activity: 'Attività', au_counts: '{a} messaggi in chat · {b} classi · {c} appunti', au_f_read: 'Può leggere i libri', au_f_upload: 'Può caricare i libri', au_f_cv: 'Può vedere il curriculum', au_f_mail: 'Può usare la posta', au_f_hunter: 'Può vedere Hunter', au_f_mailout: 'Può scrivere e-mail fuori dal sito', au_f_ads: 'Non vede mai la pubblicità',
    au_badge_off: 'Togli il distintivo di sostenitore', au_badge_on: 'Dai il distintivo di sostenitore', au_timeout: 'Sospendi per 1 ora', au_timeout_done: 'Sospeso per 1 ora.', au_ban: 'Banna', au_ban_confirm: 'Bannare {u}?', au_banned_done: 'Bannato.',
    au_lift: 'Togli ban / sospensione', au_lifted: 'Tolto.', au_sendmail: 'Invia un\'e-mail', au_send: 'INVIA', au_send_confirm: 'Inviare questo messaggio a {u}?',
    au_f_off: 'Salvato in coda: l\'invio è SPENTO (MAIL_DRIVER).', au_f_sent: 'Inviato.', au_f_queued: 'In coda.', au_unconf_note: 'L\'indirizzo non è ancora confermato: non si può inviare nulla.',
    au_noaddr: 'Questa persona non ha indicato un indirizzo e-mail.', au_hist: 'Ultime e-mail a questa persona'
});

// The database writes the time in UTC: "2026-01-01 23:30:00" in the reader's own time (guestbook.js and chat.js use it too)
window.vbLocalStamp = (utc) => {
    const d = new Date(String(utc || '').replace(' ', 'T').replace(/Z?$/, 'Z'));
    return isNaN(d) ? String(utc || '') : new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
};

// The APIs answer in English: the refusals people meet most, in the language of the page (chat.js uses it too)
window.vbRefusal = (data) => {
    const left = data.code === 'restricted' && /(\d+) more minute/.exec(data.error);
    const key = left ? 'no_write_min' : { restricted: 'no_write', slow_down: 'no_fast', too_long: 'no_long', read_only: 'no_read_only', unknown_command: 'no_command', no_room: 'no_room',
        poll_usage: 'ch_help_poll', quote_gone: 'ch_quote_gone_send', blocked: 'dm_cannot',
        bad_name: 'gr_bad_name', too_many: 'gr_too_many', full: 'gr_full', owner_full: 'gr_owner_full', already: 'gr_already', no_user: 'cx_no_user', not_owner: 'gr_not_owner', cannot_add: 'gr_blocked' }[data.code];
    return key ? VBLang.t(key, { n: left && left[1] }) : data.error || VBLang.t('ch_send_fail');
};

VBI18N.add('en', {
    cx_no_user: 'There is nobody with that name.', cx_ro: 'Only the admins write here', cx_unread: '{n} unread',
    gr_added: '{u} added you', gr_empty: 'No messages yet', gr_info: 'People and settings of the group ({n} people)', gr_gone: 'This group does not exist, or you are not in it any more.',
    gr_hello: '{u} added you to this group. You also see what was written before you came in, and the others see what you write.', gr_stay: 'Fine, I stay', gr_leave: 'Leave', gr_leave_block: 'Leave and block {u}',
    gr_find: 'Add a person: write their username', gr_found: 'People found', gr_not: 'Do not add {u}', gr_refused: 'Not added: {u}. They do not exist or cannot be added by you.', gr_blocked: 'This person cannot be added by you.',
    gr_owner: 'owner', gr_make_owner: 'Make owner', gr_owner_sure: 'Make {u} the owner of the group? You stay in it, but only they can change it.', gr_remove: 'Remove', gr_remove_sure: 'Remove {u} from the group? They will not see it any more.',
    gr_leave_sure: 'Leave the group? You will not see its messages any more. What you wrote stays.', gr_leave_owner: 'Leave the group? The person who has been in it longest becomes the owner. What you wrote stays.',
    gr_leave_last: 'You are the only one left: if you leave, the group and all its messages are deleted. Leave?', gr_drop_sure: 'Delete “{g}” with all its messages, for everybody? There is no way back.',
    gr_delete_sure: 'Delete this message? It disappears for everybody in the group.', gr_report_sure: 'Report this message to the administrators? They will read this message and who wrote it, nothing else of the group.',
    gr_bad_name: 'The name has 1 to 40 characters.', gr_too_many: 'You already own 20 groups: delete one or hand it over.', gr_full: 'The group is full: 50 people at most.', gr_owner_full: 'This person already owns too many groups.',
    gr_already: 'Already in the group.', gr_not_owner: 'Only the owner of the group can do this.',
    po_choice: 'Choice {n}', po_two: 'Write a question and at least two choices.', po_same: 'Two choices are the same.',
});
VBI18N.add('it', {
    cx_no_user: 'Non c\'è nessuno con questo nome.', cx_ro: 'Qui scrivono solo gli admin', cx_unread: '{n} non letti',
    gr_added: '{u} ti ha aggiunto', gr_empty: 'Ancora nessun messaggio', gr_info: 'Persone e impostazioni del gruppo ({n} persone)', gr_gone: 'Questo gruppo non esiste, o non ne fai più parte.',
    gr_hello: '{u} ti ha aggiunto a questo gruppo. Vedi anche quello che è stato scritto prima che entrassi, e gli altri vedono quello che scrivi.', gr_stay: 'Va bene, resto', gr_leave: 'Esci', gr_leave_block: 'Esci e blocca {u}',
    gr_find: 'Aggiungi una persona: scrivi il suo nome utente', gr_found: 'Persone trovate', gr_not: 'Non aggiungere {u}', gr_refused: 'Non aggiunti: {u}. Non esistono o non puoi aggiungerli tu.', gr_blocked: 'Non puoi aggiungere questa persona.',
    gr_owner: 'proprietario', gr_make_owner: 'Rendi proprietario', gr_owner_sure: 'Passare il gruppo a {u}? Tu resti dentro, ma potrà modificarlo solo il nuovo proprietario.', gr_remove: 'Togli', gr_remove_sure: 'Togliere {u} dal gruppo? Non lo vedrà più.',
    gr_leave_sure: 'Uscire dal gruppo? Non vedrai più i suoi messaggi. Quello che hai scritto resta.', gr_leave_owner: 'Uscire dal gruppo? Il proprietario diventa chi ne fa parte da più tempo. Quello che hai scritto resta.',
    gr_leave_last: 'Sei rimasto solo tu: se esci, il gruppo e tutti i suoi messaggi vengono eliminati. Uscire?', gr_drop_sure: 'Eliminare «{g}» con tutti i messaggi, per tutti? Non si torna indietro.',
    gr_delete_sure: 'Eliminare questo messaggio? Sparisce per tutto il gruppo.', gr_report_sure: 'Segnalare questo messaggio agli amministratori? Leggeranno questo messaggio e chi l\'ha scritto, nient\'altro del gruppo.',
    gr_bad_name: 'Il nome ha da 1 a 40 caratteri.', gr_too_many: 'Hai già 20 gruppi tuoi: eliminane uno o passalo a qualcuno.', gr_full: 'Il gruppo è pieno: al massimo 50 persone.', gr_owner_full: 'Questa persona ha già troppi gruppi suoi.',
    gr_already: 'È già nel gruppo.', gr_not_owner: 'Può farlo solo il proprietario del gruppo.',
    po_choice: 'Scelta {n}', po_two: 'Scrivi una domanda e almeno due scelte.', po_same: 'Due scelte sono uguali.',
});

/** The "[!]" next to a message somebody else wrote (chat, guestbook): asks, then tells the administrators (api/report.php). */
window.vbReportButton = (kind, id) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chat-del-btn chat-report-btn'; b.textContent = '[!]';
    b.title = VBLang.t('rp_title'); b.setAttribute('aria-label', b.title);
    b.addEventListener('click', async () => {
        if (!confirm(VBLang.t('rp_sure'))) return;
        b.disabled = true;
        try {
            const r = await fetch('api/report.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ kind, id }) });
            if (!(await r.json()).success) throw new Error('refused');
            b.textContent = '[✓]'; b.title = VBLang.t('rp_done'); b.setAttribute('aria-label', b.title);
        } catch (e) { b.disabled = false; alert(VBLang.t('rp_fail')); }
    });
    return b;
};
