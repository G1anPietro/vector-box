# Traduzioni (EN di default, IT in Italia; ES, FR, DE tradotte nel browser)

Le pagine sono **scritte in due lingue**: inglese per tutti, italiano per chi arriva dall'Italia o lo sceglie. Chi legge in **spagnolo, francese o
tedesco** riceve la pagina inglese, che `js/lingue.js` traduce nel browser (più sotto). Regole di scelta (una sola, in `detectLang()` in
`public/api/helpers.php`): 1) scelta esplicita (`?lang=it|en|es|fr|de`, poi il cookie `vb_lang`); 2) visitatore dall'Italia (paese dall'IP, database locale)
→ italiano; 3) lingua del browser, se è una che abbiamo; 4) inglese.

## Come si traduce una cosa

| Dove | Come |
|---|---|
| Pagina **PHP** | `pageLang()` dà `'en'` o `'it'`; `tr(['en' => '…', 'it' => '…'])` sceglie il testo. Blocchi lunghi: `<?php if (pageLang() === 'it'): ?> … <?php else: ?> … <?php endif; ?>`. `<html lang="<?= pageLang() ?>">`. Le pagine esistenti (giochi, privacy, progetto, sicurezza…) sono il modello. |
| Pagina **.html statica** | Il testo scritto nell'HTML è **inglese**. Nel `<head>` (senza `defer`): `<script src="../js/i18n.js?v=1"></script>`. Sugli elementi `data-i18n="chiave"`; per gli attributi `data-i18n-attr="aria-label:chiave;title:altra"`; `<title data-i18n="title">` e `<meta name="description" data-i18n-attr="content:desc">` funzionano. I testi italiani: `VBI18N.add('it', { chiave: 'testo' })` (di solito in cima al JS della pagina). Aggiungi `data-lang-switch` su `<html>` per avere il menu delle lingue. |
| Testi creati da **JavaScript** | `VBLang.t('chiave', { n: 3 })` (`{n}` nel testo viene sostituito). Registra l'inglese con `VBI18N.add('en', {...})` e l'italiano con `VBI18N.add('it', {...})`. Ascolta il cambio lingua con `addEventListener('vb-lang', …)` se la pagina deve ridisegnarsi. |
| Messaggi delle **API** | Sono in inglese e restano così (l'interfaccia li mostra come sono o li traduce con il campo `code`). |

Solo `textContent` o `setAttribute`: mai `innerHTML` con testo tradotto o dell'utente. Una chiave mancante in italiano ricade sull'inglese, poi sulla chiave stessa.

## Regole di qualità
- Inglese **naturale**, non parola per parola; stesso tono (scherzoso dove lo è). Termini della scuola italiana (*verifica*, *interrogazione*, *registro*) si spiegano alla prima occorrenza.
- Non tradurre contenuti degli utenti, nomi propri, comandi del terminale, codici.
- Chiavi stabili e descrittive (`pause_title`, non `t17`). Niente testo duplicato sotto chiavi diverse.
- Controlla che **nessuna** frase italiana resti nella pagina in inglese (e viceversa): vedi `tests/lang-helpers.js` (`looksItalian()`).
- Prova nel browser: `?lang=en` e `?lang=it` (il cookie ricorda la scelta; per tornare alla scelta automatica cancella il cookie `vb_lang`).

## Spagnolo, francese, tedesco (`js/lingue.js`)
- **Chi lo carica:** un blocco uguale in `js/i18n.js`, `js/tema.js` e `js/spia/i18n.js` (una pagina ha sempre almeno uno dei tre). Solo per chi legge in
  es, fr o de; gli altri non scaricano niente. La pagina resta nascosta finché è tradotta (1,5 s al massimo).
- **Lato PHP:** `uiLang()` è la lingua vera (`UI_LANGS`), `pageLang()` quella in cui scrivere la pagina (`en` o `it`). Negli script `VBLang.ui` e `VBLang.lang`.
- **Dizionari:** `js/lingue/<lingua>.js`, un paragrafo inglese intero -> la traduzione. I tag sono `<0>…</0>`, i numeri `#`, i nomi `{0}`. Simboli, icone e
  numeri intorno alla frase non contano. Un testo che manca resta in inglese: niente si rompe.
- **Hai aggiunto o cambiato testi inglesi?** `node tools/lingue.js new <cartella>` (con Playwright, 4 minuti) scrive in `new.json` quelli senza traduzione;
  metti `es.json`, `fr.json`, `de.json` (`{ "testo inglese": "traduzione" }`) nella stessa cartella e `node tools/lingue.js add <cartella>`: rifiuta chi ha
  perso un tag, un numero o un nome.
- **Quello che scrivono le persone** non si traduce: mettilo in un elemento con `translate="no"` (`elemento.translate = false`).
- **Restano in inglese:** il Dungeon (le frasi del gioco), le e-mail di phishing e il codice da correggere, i dialoghi della dogana, i casi di Detective, le domande dei quiz, le
  notizie della bacheca, gli appunti, le e-mail del sito. Il Dossier, il lettore e la pagina del progetto non hanno il menu delle lingue.
- I **giochi da festa** hanno le cinque lingue per conto loro (`js/spia/i18n*.js` e `js/<gioco>/texts.js`): lì `lingue.js` traduce solo la guida.

## Aggiungere una lingua
Codice e nome in `UI_LANGS` (`api/helpers.php`) e `NAMES` (`js/i18n.js`), il codice nei due blocchi di `js/tema.js` e `js/spia/i18n.js` e in `LANGS` di
`tools/lingue.js`, poi `new` e `add`. Per i giochi da festa: `js/spia/i18n-xx.js` e i loro `texts.js`.
