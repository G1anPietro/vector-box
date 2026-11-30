// js/strumenti/dominio.js — "Domain check": DNS, mail, certificate, connection, web headers and well-known files, with a plain verdict per item.
// The server does the checking (api/domain_check.php) and sends a flat list of checks {section, key, status, value, reasons}; everything it sends
// is drawn with textContent. Each check's sentence comes from K[key] = [title, good, warn, bad, info] below; reasons from W[code].
(() => {
    const root = document.getElementById('tool-dominio');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? {
        ph: 'esempio.it', go: 'Controlla', busy: 'Controllo in corso… può volerci mezzo minuto.', label: 'Nome del sito (solo dominio, senza https://)',
        bad_host: 'Scrivi un nome di dominio pubblico, per esempio example.com.', not_public: 'Questo nome non punta a un indirizzo pubblico: non lo controllo.',
        RATE: 'Troppi controlli: riprova tra qualche minuto.', fail: 'Il controllo non è riuscito: riprova più tardi.',
        good: 'ok', warn: 'attenzione', bad: 'problema', missing: 'manca', info: 'info', unknown: 'non so',
        sections: { dns: 'DNS', domain: 'Registrazione del dominio', email: 'Posta (email)', cert: 'Certificato', connection: 'Connessione (TLS e HTTP)', headers: 'Header web', files: 'File noti' },
        sum: 'Riepilogo', records: 'Mostra i record DNS', days: (n) => { n = +n; return n < 0 ? `scaduto da ${-n} giorni` : `${n} giorni`; }, years: (d) => { d = +d; return d >= 730 ? `${Math.floor(d / 365)} anni` : `${d} giorni`; },
        issuer: 'Emesso da', subject: 'Nome', names: 'Nomi coperti', key: 'Chiave', valid: 'Valido dal', hops: 'Reindirizzamenti seguiti', ms: 'ms', open: 'aperta', more: 'Altro',
    } : {
        ph: 'example.com', go: 'Check', busy: 'Checking… this can take up to half a minute.', label: 'Site name (domain only, no https://)',
        bad_host: 'Enter a public domain name, for example example.com.', not_public: 'This name does not point to a public address: I will not check it.',
        RATE: 'Too many checks: try again in a few minutes.', fail: 'The check did not work: try again later.',
        good: 'good', warn: 'warning', bad: 'problem', missing: 'missing', info: 'info', unknown: 'unknown',
        sections: { dns: 'DNS', domain: 'Domain registration', email: 'Email', cert: 'Certificate', connection: 'Connection (TLS and HTTP)', headers: 'Web headers', files: 'Well-known files' },
        sum: 'Summary', records: 'Show the DNS records', days: (n) => { n = +n; return n < 0 ? `expired ${-n} days ago` : `${n} days`; }, years: (d) => { d = +d; return d >= 730 ? `${Math.floor(d / 365)} years` : `${d} days`; },
        issuer: 'Issued by', subject: 'Name', names: 'Names covered', key: 'Key', valid: 'Valid from', hops: 'Redirects followed', ms: 'ms', open: 'open', more: 'More',
    };
    // K[key] = [title, good, warn, bad, info]; "missing" uses the bad sentence. An empty slot falls back to the nearest one.
    const K = it ? {
        address: ['Indirizzo', 'Il nome punta a un indirizzo.', '', 'Il nome non punta a nessun indirizzo.'],
        ipv6: ['IPv6', 'Risponde anche su IPv6.', 'Niente IPv6 (non è grave).'],
        ns: ['Server dei nomi', 'Almeno due server dei nomi: bene.', 'I server dei nomi sono pochi o vicini tra loro: se cadono, il sito sparisce.', 'Nessun server dei nomi trovato.'],
        caa: ['CAA', 'Il record CAA limita chi può emettere certificati.', 'Nessun record CAA: qualsiasi autorità può emettere certificati.'],
        soa: ['SOA', 'I tempi del record SOA sono ragionevoli.', 'Alcuni tempi del record SOA sono insoliti.'],
        ttl: ['TTL', 'Il TTL è normale.', '', '', 'Tempo di cache dei record A, in secondi.'],
        dnssec: ['DNSSEC', 'DNSSEC è attivo e la catena è valida.', 'Il dominio non è firmato con DNSSEC.', 'Il dominio ha un DS ma la catena non si verifica: può diventare irraggiungibile.', 'Non sono riuscito a controllare DNSSEC.'],
        rdap: ['Registrazione', '', '', '', 'Non sono riuscito a leggere i dati di registrazione.'],
        reg_expiry: ['Scadenza del dominio', 'Il dominio non scade a breve.', 'Il dominio scade presto: rinnovalo.', 'Il dominio è scaduto.', 'Scadenza non disponibile.'],
        reg_registrar: ['Registrar', '', '', '', 'Chi gestisce la registrazione.'],
        reg_status: ['Blocco di trasferimento', 'Il dominio è protetto contro i trasferimenti non voluti.', 'Nessun blocco di trasferimento: chiedi al registrar di attivarlo.', 'Il dominio sta per essere cancellato.'],
        reg_age: ['Età del dominio', '', '', '', 'Da quanto il dominio è registrato.'],
        spf: ['SPF', 'Il record SPF protegge la posta in uscita.', 'Il record SPF c\'è ma è debole.', 'Il record SPF è sbagliato: chiunque può falsificare la tua posta.', 'Nessun record SPF (il dominio non sembra usare la posta).'],
        spf_lookups: ['Ricerche SPF', 'Meno di 10 ricerche DNS: va bene.', 'Il record SPF usa meccanismi sconsigliati.', 'Più di 10 ricerche DNS: SPF smette di funzionare.'],
        dmarc: ['DMARC', 'DMARC blocca la posta falsificata.', 'DMARC c\'è ma non blocca nulla (p=none).', 'Il record DMARC è incompleto.', 'Nessun DMARC (il dominio non sembra usare la posta).'],
        dmarc_pct: ['Percentuale DMARC', '', 'La politica DMARC vale solo per una parte dei messaggi.'],
        dmarc_rua: ['Rapporti DMARC', 'I rapporti DMARC arrivano a un indirizzo.', '', '', 'Nessun indirizzo rua per i rapporti DMARC.'],
        dkim: ['DKIM', 'Trovata una chiave DKIM.', 'Una chiave DKIM è troppo corta.', '', 'Nessun selettore comune trovato (i selettori sono privati, non è per forza un problema).'],
        mtasts: ['MTA-STS', 'C\'è un record MTA-STS.', '', '', 'Nessun MTA-STS (facoltativo).'],
        mtasts_policy: ['Politica MTA-STS', 'La politica MTA-STS è in modalità enforce.', 'La politica MTA-STS non è ancora in enforce.', 'La politica MTA-STS è sbagliata.', 'Non sono riuscito a leggere la politica MTA-STS.'],
        tlsrpt: ['TLS-RPT', 'Ricevi rapporti sulla cifratura della posta.', '', '', 'Nessun TLS-RPT (facoltativo).'],
        bimi: ['BIMI', '', '', '', 'BIMI mostra il logo nelle caselle (facoltativo).'],
        mx: ['Server di posta (MX)', 'I server MX sono ben configurati.', 'C\'è un solo server MX: se cade, la posta si ferma.', 'Un server MX è configurato male.', 'Nessun MX o MX nullo: il dominio non riceve posta.'],
        rdns: ['DNS inverso', 'I server di posta hanno il DNS inverso.', 'Un server di posta non ha il DNS inverso: la posta può finire nello spam.'],
        cert_expiry: ['Scadenza del certificato', 'Il certificato è valido per un bel po\'.', 'Il certificato scade presto.', 'Il certificato è scaduto o non è ancora valido.', 'Scadenza non leggibile.'],
        cert_trust: ['Fiducia', 'Il certificato è fidato dal browser.', '', 'Il certificato non è fidato (autorità sconosciuta o autofirmato).'],
        cert_name: ['Nome nel certificato', 'Il certificato è per questo nome.', '', 'Il certificato non è per questo nome.'],
        cert_www: ['Anche www / dominio nudo', 'Il certificato copre anche l\'altro nome (www o senza www).', 'Il certificato non copre l\'altro nome (www o senza www).'],
        cert_chain: ['Catena', 'Il server invia anche i certificati intermedi.', 'Il server non invia il certificato intermedio: alcuni client falliranno.', 'Catena incompleta e non fidata.'],
        cert_validity: ['Durata di validità', 'Durata di validità normale.', 'Il certificato dura più di 398 giorni: i browser non lo accettano.'],
        cert_key: ['Chiave', 'Chiave di lunghezza adeguata.', '', 'Chiave troppo corta.'],
        cert_sig: ['Firma', 'Algoritmo di firma moderno.', '', 'Algoritmo di firma debole (SHA-1 o MD5).'],
        cert_issuer: ['Emesso da', '', '', '', 'L\'autorità che ha emesso il certificato.'],
        cert_wildcard: ['Wildcard', '', '', '', 'Certificato wildcard: vale per tutti i sottodomini (se la chiave si perde, vale per tutti).'],
        cert_sct: ['Certificate Transparency', 'Il certificato è registrato nei log pubblici.', '', '', 'Nessuna prova di Certificate Transparency nel certificato.'],
        cert_mustaple: ['OCSP must-staple', '', '', '', 'Il certificato richiede OCSP stapling.'],
        https: ['HTTPS', '', '', 'Non riesco a collegarmi in HTTPS (porta 443).'],
        redirect_refused: ['Reindirizzamento rifiutato', '', '', '', 'Un reindirizzamento puntava a un indirizzo non consentito ed è stato rifiutato.'],
        http_redirect: ['Da HTTP a HTTPS', 'La porta 80 manda a HTTPS con un reindirizzamento permanente.', 'La porta 80 non manda a HTTPS in modo permanente.', '', 'La porta 80 non risponde.'],
        www_consistency: ['www e dominio nudo', 'L\'altro nome rimanda a questo.', 'L\'altro nome non risponde.', '', 'L\'altro nome è gestito a parte.'],
        tls_version: ['Versione TLS', 'Versione di TLS moderna.', '', 'Versione di TLS vecchia.'],
        cipher: ['Cifrario', 'Cifrario moderno.', '', 'Cifrario debole.'],
        tls13: ['TLS 1.3', 'Supporta TLS 1.3.', 'Non supporta TLS 1.3 (il più moderno).', '', 'Non verificato.'],
        tls12: ['TLS 1.2', 'Supporta TLS 1.2.', '', 'Non supporta TLS 1.2: i client più vecchi non si collegano.', 'Non verificato.'],
        tls11: ['TLS 1.1', 'TLS 1.1 rifiutato: giusto.', '', 'Accetta ancora TLS 1.1: è vecchio e insicuro.', 'Non verificabile da questo server.'],
        tls10: ['TLS 1.0', 'TLS 1.0 rifiutato: giusto.', '', 'Accetta ancora TLS 1.0: è vecchio e insicuro.', 'Non verificabile da questo server.'],
        alpn: ['HTTP/2', 'Supporta HTTP/2.', '', '', 'HTTP/2 non rilevato.'],
        http3: ['HTTP/3', 'Annuncia HTTP/3.', '', '', 'HTTP/3 non annunciato.'],
        response_time: ['Velocità', '', 'La risposta è lenta.', '', 'Tempo di risposta del server.'],
        redirect_hops: ['Reindirizzamenti', '', 'Troppi reindirizzamenti di fila.', '', 'Numero di reindirizzamenti prima della pagina.'],
        hsts_preload: ['HSTS preload', 'Il sito è pronto per la lista HSTS preload dei browser.', 'Non è pronto per la lista HSTS preload.', '', 'Senza HSTS non c\'è preload.'],
        no_website: ['Sito web', '', '', '', 'Nessun sito web su questo nome: solo DNS e posta.'],
        time_budget: ['Tempo', '', '', '', 'Alcuni controlli opzionali sono stati saltati per il tempo.'],
        check_failed: ['Controlli non riusciti', '', '', '', 'Un gruppo di controlli non è riuscito e non è nel rapporto.'],
        hsts: ['HSTS', 'HSTS attivo: il browser userà sempre HTTPS.', 'HSTS dura poco: meglio almeno 6 mesi.', 'Manca HSTS: il browser può ancora usare HTTP.'],
        csp: ['Content-Security-Policy', 'Content-Security-Policy presente.', 'La CSP è presente ma i suoi script sono poco protetti.', 'Manca la CSP: nessun freno contro script iniettati.'],
        xfo: ['Clickjacking', 'Protetto dal clickjacking (la pagina non si incornicia).', 'Valore insolito per X-Frame-Options.', 'Manca la protezione dal clickjacking.'],
        xcto: ['X-Content-Type-Options', 'nosniff attivo.', 'Valore insolito per X-Content-Type-Options.', 'Manca X-Content-Type-Options: nosniff.'],
        referrer: ['Referrer-Policy', 'Referrer-Policy presente.', 'Referrer-Policy poco prudente (unsafe-url).', 'Manca Referrer-Policy: l\'indirizzo può finire ad altri siti.'],
        permissions: ['Permissions-Policy', 'Permissions-Policy presente.', '', 'Manca Permissions-Policy: nessun limite a camera, microfono, posizione.'],
        coop: ['Cross-Origin-Opener-Policy', 'Cross-Origin-Opener-Policy presente.', '', 'Manca Cross-Origin-Opener-Policy.'],
        disclosure: ['Informazioni sul server', 'Il server non rivela versioni.', 'Il server rivela software o versioni (aiuta chi attacca).'],
        corp: ['Cross-Origin-Resource-Policy', 'Cross-Origin-Resource-Policy presente.', '', '', 'Manca Cross-Origin-Resource-Policy (facoltativo).'],
        coep: ['Cross-Origin-Embedder-Policy', 'Cross-Origin-Embedder-Policy presente.', '', '', 'Manca Cross-Origin-Embedder-Policy (facoltativo).'],
        csp_extra: ['CSP: altre direttive', 'La CSP chiude object-src, base-uri e frame-ancestors.', '', '', 'La CSP lascia aperte alcune direttive utili.'],
        cookies: ['Cookie', 'I cookie hanno Secure, HttpOnly e SameSite.', 'Alcuni cookie mancano di attributi di sicurezza.'],
        cache: ['Cache-Control', '', '', '', 'Come la pagina può essere messa in cache.'],
        xxss: ['X-XSS-Protection', '', '', '', 'Header obsoleto: i browser moderni lo ignorano.'],
        obsolete: ['Header obsoleti', '', '', '', 'Il server invia header che non servono più.'],
        security_txt: ['security.txt', 'C\'è un security.txt: chi trova un problema sa chi avvisare.', 'security.txt risponde ma non sembra un file di testo.', '', 'Nessun security.txt (consigliato).'],
        robots: ['robots.txt', 'C\'è un robots.txt.', 'robots.txt risponde ma non è un file di testo (forse una pagina d\'errore).', '', 'Nessun robots.txt.'],
        sitemap: ['sitemap.xml', 'C\'è una sitemap.xml.', 'sitemap.xml risponde ma non è XML.', '', 'Nessuna sitemap.xml.'],
        change_password: ['change-password', '', '', '', 'Indirizzo noto per cambiare la password (facoltativo).'],
        favicon: ['favicon.ico', 'C\'è un favicon.ico.', 'favicon.ico risponde ma non è un\'immagine.', '', 'Nessun favicon.ico.'],
    } : {
        address: ['Address', 'The name points to an address.', '', 'The name points to no address.'],
        ipv6: ['IPv6', 'Also answers on IPv6.', 'No IPv6 (not serious).'],
        ns: ['Name servers', 'At least two name servers: good.', 'Few or close-by name servers: if they fail, the site disappears.', 'No name servers found.'],
        caa: ['CAA', 'A CAA record limits who may issue certificates.', 'No CAA record: any authority may issue certificates.'],
        soa: ['SOA', 'The SOA timings are sensible.', 'Some SOA timings are unusual.'],
        ttl: ['TTL', 'The TTL is normal.', '', '', 'Cache time of the A records, in seconds.'],
        dnssec: ['DNSSEC', 'DNSSEC is on and the chain is valid.', 'The domain is not signed with DNSSEC.', 'The domain has a DS record but the chain does not validate: it may become unreachable.', 'Could not check DNSSEC.'],
        rdap: ['Registration', '', '', '', 'Could not read the registration data.'],
        reg_expiry: ['Domain expiry', 'The domain does not expire soon.', 'The domain expires soon: renew it.', 'The domain has expired.', 'Expiry not available.'],
        reg_registrar: ['Registrar', '', '', '', 'Who manages the registration.'],
        reg_status: ['Transfer lock', 'The domain is protected against unwanted transfers.', 'No transfer lock: ask the registrar to turn it on.', 'The domain is about to be deleted.'],
        reg_age: ['Domain age', '', '', '', 'How long the domain has been registered.'],
        spf: ['SPF', 'The SPF record protects outgoing mail.', 'The SPF record exists but is weak.', 'The SPF record is wrong: anyone can forge your mail.', 'No SPF record (the domain does not seem to use mail).'],
        spf_lookups: ['SPF lookups', 'Fewer than 10 DNS lookups: fine.', 'The SPF record uses discouraged mechanisms.', 'More than 10 DNS lookups: SPF stops working.'],
        dmarc: ['DMARC', 'DMARC blocks forged mail.', 'DMARC exists but blocks nothing (p=none).', 'The DMARC record is incomplete.', 'No DMARC (the domain does not seem to use mail).'],
        dmarc_pct: ['DMARC percentage', '', 'The DMARC policy applies to only part of the messages.'],
        dmarc_rua: ['DMARC reports', 'DMARC reports go to an address.', '', '', 'No rua address for DMARC reports.'],
        dkim: ['DKIM', 'A DKIM key was found.', 'A DKIM key is too short.', '', 'No common selector found (selectors are private, not necessarily a problem).'],
        mtasts: ['MTA-STS', 'An MTA-STS record exists.', '', '', 'No MTA-STS (optional).'],
        mtasts_policy: ['MTA-STS policy', 'The MTA-STS policy is in enforce mode.', 'The MTA-STS policy is not enforcing yet.', 'The MTA-STS policy is wrong.', 'Could not read the MTA-STS policy.'],
        tlsrpt: ['TLS-RPT', 'You receive reports about mail encryption.', '', '', 'No TLS-RPT (optional).'],
        bimi: ['BIMI', '', '', '', 'BIMI shows your logo in mailboxes (optional).'],
        mx: ['Mail servers (MX)', 'The MX servers are set up well.', 'Only one MX server: if it fails, mail stops.', 'An MX server is misconfigured.', 'No MX or a null MX: the domain does not receive mail.'],
        rdns: ['Reverse DNS', 'The mail servers have reverse DNS.', 'A mail server has no reverse DNS: its mail may land in spam.'],
        cert_expiry: ['Certificate expiry', 'The certificate is valid for a good while.', 'The certificate expires soon.', 'The certificate has expired or is not valid yet.', 'Expiry not readable.'],
        cert_trust: ['Trust', 'The certificate is trusted by browsers.', '', 'The certificate is not trusted (unknown authority or self-signed).'],
        cert_name: ['Name in the certificate', 'The certificate is for this name.', '', 'The certificate is not for this name.'],
        cert_www: ['Also www / bare domain', 'The certificate also covers the other name (www or no www).', 'The certificate does not cover the other name (www or no www).'],
        cert_chain: ['Chain', 'The server also sends the intermediate certificates.', 'The server does not send the intermediate certificate: some clients will fail.', 'Incomplete and untrusted chain.'],
        cert_validity: ['Validity length', 'Normal validity length.', 'The certificate lasts more than 398 days: browsers do not accept that.'],
        cert_key: ['Key', 'Key of adequate size.', '', 'Key too short.'],
        cert_sig: ['Signature', 'Modern signature algorithm.', '', 'Weak signature algorithm (SHA-1 or MD5).'],
        cert_issuer: ['Issued by', '', '', '', 'The authority that issued the certificate.'],
        cert_wildcard: ['Wildcard', '', '', '', 'Wildcard certificate: valid for every subdomain (if the key leaks, it leaks for all).'],
        cert_sct: ['Certificate Transparency', 'The certificate is in the public logs.', '', '', 'No Certificate Transparency proof in the certificate.'],
        cert_mustaple: ['OCSP must-staple', '', '', '', 'The certificate requires OCSP stapling.'],
        https: ['HTTPS', '', '', 'Cannot connect over HTTPS (port 443).'],
        redirect_refused: ['Redirect refused', '', '', '', 'A redirect pointed to a forbidden address and was refused.'],
        http_redirect: ['HTTP to HTTPS', 'Port 80 redirects to HTTPS permanently.', 'Port 80 does not redirect to HTTPS permanently.', '', 'Port 80 does not answer.'],
        www_consistency: ['www and bare domain', 'The other name redirects here.', 'The other name does not answer.', '', 'The other name is served separately.'],
        tls_version: ['TLS version', 'Modern TLS version.', '', 'Old TLS version.'],
        cipher: ['Cipher', 'Modern cipher.', '', 'Weak cipher.'],
        tls13: ['TLS 1.3', 'Supports TLS 1.3.', 'No TLS 1.3 (the most modern).', '', 'Not checked.'],
        tls12: ['TLS 1.2', 'Supports TLS 1.2.', '', 'No TLS 1.2: older clients cannot connect.', 'Not checked.'],
        tls11: ['TLS 1.1', 'TLS 1.1 refused: right.', '', 'Still accepts TLS 1.1: it is old and insecure.', 'Cannot be tested from this server.'],
        tls10: ['TLS 1.0', 'TLS 1.0 refused: right.', '', 'Still accepts TLS 1.0: it is old and insecure.', 'Cannot be tested from this server.'],
        alpn: ['HTTP/2', 'Supports HTTP/2.', '', '', 'HTTP/2 not detected.'],
        http3: ['HTTP/3', 'Advertises HTTP/3.', '', '', 'HTTP/3 not advertised.'],
        response_time: ['Speed', '', 'The response is slow.', '', 'Server response time.'],
        redirect_hops: ['Redirects', '', 'Too many redirects in a row.', '', 'Number of redirects before the page.'],
        hsts_preload: ['HSTS preload', 'The site is ready for the browsers\' HSTS preload list.', 'Not ready for the HSTS preload list.', '', 'Without HSTS there is no preload.'],
        no_website: ['Website', '', '', '', 'No website on this name: DNS and mail only.'],
        time_budget: ['Time', '', '', '', 'Some optional checks were skipped to stay in time.'],
        check_failed: ['Failed checks', '', '', '', 'A group of checks failed and is not in the report.'],
        hsts: ['HSTS', 'HSTS is on: browsers will always use HTTPS.', 'HSTS is short: aim for at least 6 months.', 'No HSTS: browsers may still use HTTP.'],
        csp: ['Content-Security-Policy', 'Content-Security-Policy present.', 'CSP present but its script rules are weak.', 'No CSP: nothing slows down injected scripts.'],
        xfo: ['Clickjacking', 'Protected from clickjacking (the page cannot be framed).', 'Unusual X-Frame-Options value.', 'No clickjacking protection.'],
        xcto: ['X-Content-Type-Options', 'nosniff is on.', 'Unusual X-Content-Type-Options value.', 'X-Content-Type-Options: nosniff is missing.'],
        referrer: ['Referrer-Policy', 'Referrer-Policy present.', 'Careless Referrer-Policy (unsafe-url).', 'No Referrer-Policy: the address may leak to other sites.'],
        permissions: ['Permissions-Policy', 'Permissions-Policy present.', '', 'No Permissions-Policy: no limit on camera, microphone, location.'],
        coop: ['Cross-Origin-Opener-Policy', 'Cross-Origin-Opener-Policy present.', '', 'No Cross-Origin-Opener-Policy.'],
        disclosure: ['Server information', 'The server does not reveal versions.', 'The server reveals software or versions (helps attackers).'],
        corp: ['Cross-Origin-Resource-Policy', 'Cross-Origin-Resource-Policy present.', '', '', 'No Cross-Origin-Resource-Policy (optional).'],
        coep: ['Cross-Origin-Embedder-Policy', 'Cross-Origin-Embedder-Policy present.', '', '', 'No Cross-Origin-Embedder-Policy (optional).'],
        csp_extra: ['CSP: other directives', 'The CSP closes object-src, base-uri and frame-ancestors.', '', '', 'The CSP leaves some useful directives open.'],
        cookies: ['Cookies', 'Cookies have Secure, HttpOnly and SameSite.', 'Some cookies lack security attributes.'],
        cache: ['Cache-Control', '', '', '', 'How the page may be cached.'],
        xxss: ['X-XSS-Protection', '', '', '', 'Obsolete header: modern browsers ignore it.'],
        obsolete: ['Obsolete headers', '', '', '', 'The server sends headers that are no longer used.'],
        security_txt: ['security.txt', 'A security.txt exists: finders know whom to tell.', 'security.txt answers but does not look like a text file.', '', 'No security.txt (recommended).'],
        robots: ['robots.txt', 'A robots.txt exists.', 'robots.txt answers but is not a text file (maybe an error page).', '', 'No robots.txt.'],
        sitemap: ['sitemap.xml', 'A sitemap.xml exists.', 'sitemap.xml answers but is not XML.', '', 'No sitemap.xml.'],
        change_password: ['change-password', '', '', '', 'Well-known address to change the password (optional).'],
        favicon: ['favicon.ico', 'A favicon.ico exists.', 'favicon.ico answers but is not an image.', '', 'No favicon.ico.'],
    };
    // reasons: short concrete causes shown next to a warning or a problem
    const W = it ? {
        one_ns: 'un solo server dei nomi', same_network: 'tutti nella stessa rete', iodef: 'con indirizzo iodef per le segnalazioni', refresh_odd: 'refresh insolito', retry_odd: 'retry insolito', expire_odd: 'expire troppo breve',
        ttl_low: 'TTL molto basso', ttl_high: 'TTL molto alto', ds_not_validated: 'DS presente ma non validato', unsigned: 'dominio non firmato', unchecked: 'non controllabile', failed: 'controlli falliti', skipped: 'saltato per il tempo',
        multiple: 'più di un record SPF', plus_all: '+all permette a chiunque di inviare', neutral_all: '?all non dice nulla', softfail: '~all: i messaggi falsi sono solo sospetti', no_all: 'manca "all" in fondo', too_many_lookups: 'oltre 10 ricerche DNS', ptr: 'usa ptr (sconsigliato)',
        p_none: 'p=none: solo osservazione', no_policy: 'manca p=', sp_none: 'sp=none: i sottodomini non sono protetti', no_selector: 'nessun selettore trovato', weak_key: 'chiave corta', present: 'presente',
        policy_http: 'la politica non risponde 200', testing: 'modalità testing', bad_mode: 'modalità non valida', no_mx: 'nessun MX', null_mx: 'MX nullo: non riceve posta', cname: 'un MX punta a un CNAME', no_address: 'un MX non ha indirizzo', non_public: 'un MX ha un indirizzo non pubblico', single_mx: 'un solo MX', no_ptr: 'senza PTR',
        expired: 'scaduto', expires_soon: 'scade a breve', ok: 'ok', pending_delete: 'in cancellazione', no_lock: 'nessun blocco di trasferimento', young: 'dominio recentissimo', not_yet_valid: 'non ancora valido', untrusted: 'non fidato', name_mismatch: 'nome diverso', not_covered: 'non coperto',
        no_intermediate: 'manca l\'intermedio', too_long: 'oltre 398 giorni', weak_signature: 'firma debole', no_object_src: 'manca object-src', no_base_uri: 'manca base-uri', no_frame_ancestors: 'manca frame-ancestors', deprecated: 'obsoleto', obsolete: 'obsoleto',
        old_tls: 'TLS vecchio', weak_cipher: 'cifrario debole', slow: 'oltre 1,5 secondi', many_hops: '3 o più reindirizzamenti', no_hsts: 'senza HSTS', short_age: 'max-age sotto un anno', no_subdomains: 'manca includeSubDomains', no_preload: 'manca preload',
        wrong_type: 'tipo di contenuto inatteso', redirects: 'reindirizza', absent: 'assente', accepted: 'accettato', not_supported: 'non supportato', local_unsupported: 'questo server non può provarlo', temporary: 'reindirizzamento temporaneo (302/307)', no_redirect: 'nessun reindirizzamento a HTTPS',
        unreachable: 'non raggiungibile', both_serve: 'risponde da solo', other_status: 'risposta diversa', not_public: 'indirizzo non pubblico: rifiutato', bad_redirect: 'indirizzo di destinazione non valido: rifiutato', timeout: 'tempo scaduto', connect: 'connessione non riuscita',
        'unsafe-inline': "'unsafe-inline' negli script", 'unsafe-eval': "'unsafe-eval' negli script", '*': 'script da qualsiasi sito', 'data:': 'script data:', 'http:': 'script da http:', 'https:': 'script da qualsiasi https:', no_script_src: 'nessuna regola per gli script',
        no_secure: 'senza Secure', no_httponly: 'senza HttpOnly', no_samesite: 'senza SameSite',
    } : {
        one_ns: 'only one name server', same_network: 'all in the same network', iodef: 'with an iodef address for reports', refresh_odd: 'unusual refresh', retry_odd: 'unusual retry', expire_odd: 'expire too short',
        ttl_low: 'very low TTL', ttl_high: 'very high TTL', ds_not_validated: 'DS present but not validated', unsigned: 'domain not signed', unchecked: 'could not check', failed: 'checks failed', skipped: 'skipped for time',
        multiple: 'more than one SPF record', plus_all: '+all lets anyone send', neutral_all: '?all says nothing', softfail: '~all: forged mail is only suspicious', no_all: 'no "all" at the end', too_many_lookups: 'over 10 DNS lookups', ptr: 'uses ptr (discouraged)',
        p_none: 'p=none: monitoring only', no_policy: 'p= is missing', sp_none: 'sp=none: subdomains unprotected', no_selector: 'no selector found', weak_key: 'short key', present: 'present',
        policy_http: 'the policy does not answer 200', testing: 'testing mode', bad_mode: 'invalid mode', no_mx: 'no MX', null_mx: 'null MX: does not receive mail', cname: 'an MX points to a CNAME', no_address: 'an MX has no address', non_public: 'an MX has a non-public address', single_mx: 'one MX only', no_ptr: 'no PTR',
        expired: 'expired', expires_soon: 'expires soon', ok: 'ok', pending_delete: 'pending deletion', no_lock: 'no transfer lock', young: 'very new domain', not_yet_valid: 'not valid yet', untrusted: 'not trusted', name_mismatch: 'different name', not_covered: 'not covered',
        no_intermediate: 'intermediate missing', too_long: 'over 398 days', weak_signature: 'weak signature', no_object_src: 'no object-src', no_base_uri: 'no base-uri', no_frame_ancestors: 'no frame-ancestors', deprecated: 'deprecated', obsolete: 'obsolete',
        old_tls: 'old TLS', weak_cipher: 'weak cipher', slow: 'over 1.5 seconds', many_hops: '3 or more redirects', no_hsts: 'no HSTS', short_age: 'max-age under a year', no_subdomains: 'no includeSubDomains', no_preload: 'no preload',
        wrong_type: 'unexpected content type', redirects: 'redirects', absent: 'absent', accepted: 'accepted', not_supported: 'not supported', local_unsupported: 'this server cannot try it', temporary: 'temporary redirect (302/307)', no_redirect: 'no redirect to HTTPS',
        unreachable: 'unreachable', both_serve: 'served on its own', other_status: 'different answer', not_public: 'non-public address: refused', bad_redirect: 'invalid redirect target: refused', timeout: 'timed out', connect: 'connection failed',
        'unsafe-inline': "'unsafe-inline' in scripts", 'unsafe-eval': "'unsafe-eval' in scripts", '*': 'scripts from any site', 'data:': 'data: scripts', 'http:': 'scripts from http:', 'https:': 'scripts from any https:', no_script_src: 'no script rule',
        no_secure: 'no Secure', no_httponly: 'no HttpOnly', no_samesite: 'no SameSite',
    };
    const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } n.append(...kids); return n; };
    const SLOT = { good: [1], warn: [2, 3], bad: [3, 2], missing: [3, 2], info: [4, 1] };
    const sentence = (key, status) => { const k = K[key]; if (!k) return key; for (const i of SLOT[status] || [1]) if (k[i]) return k[i]; return ''; };
    const reasonText = (code) => { if (W[code]) return W[code]; const [c, arg] = code.split(':'); const base = W[c.startsWith('unchecked_') ? 'unchecked' : c] || c; return arg ? `${base}: ${arg}` : base; };
    const fmtValue = (key, v) => {
        if (v == null || v === '') return '';
        if (key === 'cert_expiry' || key === 'reg_expiry') return T.days(v);
        if (key === 'reg_age') return T.years(v);
        if (key === 'response_time') return `${v} ${T.ms}`;
        return v;
    };

    const form = el('form', { class: 'dom-form', autocomplete: 'off' });
    const input = el('input', { type: 'text', id: 'dom-host', placeholder: T.ph, maxlength: '300', autocapitalize: 'off', spellcheck: 'false', 'aria-label': T.label });
    const btn = el('button', { type: 'submit', class: 'btn', text: T.go });
    form.append(input, btn);
    const out = el('div', { class: 'dom-out', 'aria-live': 'polite' });
    root.append(el('label', { for: 'dom-host', class: 'hint', text: T.label }), form, out);

    // pasted URLs: keep only the host (the server validates strictly anyway)
    const clean = (s) => s.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^@/]*@/, '').split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();

    const row = (c) => {
        const r = el('li', { class: 'dom-row dom-' + c.status });
        const k = K[c.key];
        const body = el('div', { class: 'dom-body' }, el('strong', { class: 'dom-title', text: (k && k[0]) || c.key }));
        const sent = sentence(c.key, c.status);
        if (sent) body.append(el('span', { class: 'dom-text', text: ' ' + sent }));
        const why = (c.reasons || []).filter((x) => c.status !== 'good' || x === 'iodef' || x === 'present');
        if (why.length) body.append(el('span', { class: 'dom-why', text: ' (' + why.map(reasonText).join('; ') + ')' }));
        const val = fmtValue(c.key, c.value);
        if (val) body.append(el('code', { class: 'dom-detail', text: String(val) }));
        r.append(el('span', { class: 'dom-badge', text: T[c.status] || c.status }), body);
        return r;
    };

    function recordsBlock(rec) {
        const lines = [];
        for (const t of ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'CAA', 'SOA']) {
            for (const r of rec[t] || []) {
                const v = typeof r === 'string' ? r : t === 'MX' ? `${r.pri} ${r.target}` : t === 'CAA' ? `${r.flags} ${r.tag} "${r.value}"` : `${r.mname} ${r.rname} ${r.serial}`;
                lines.push(`${t}\t${v}`);
            }
        }
        return el('details', { class: 'dom-rec' }, el('summary', { text: T.records + ` (${lines.length})` }), el('pre', { class: 'out', text: lines.join('\n') }));
    }
    function certInfo(c) {
        const info = el('dl', { class: 'dom-info' });
        const add = (k, v) => { if (v) info.append(el('dt', { text: k }), el('dd', { text: v })); };
        add(T.subject, c.cn); add(T.issuer, c.issuer);
        add(T.valid, c.not_before ? `${new Date(c.not_before * 1000).toISOString().slice(0, 10)} → ${new Date(c.not_after * 1000).toISOString().slice(0, 10)}` : '');
        add(T.names, (c.sans || []).slice(0, 10).join(', '));
        add(T.key, [c.key_type, c.key_bits, c.sig].filter(Boolean).join(' '));
        return info;
    }

    function render(j) {
        out.replaceChildren();
        const s = j.summary || {};
        const bar = el('div', { class: 'dom-summary' }, el('strong', { text: T.sum + ': ' }));
        for (const [st, n] of [['good', s.good], ['warn', s.warn], ['bad', (s.bad || 0) + (s.missing || 0)], ['info', s.info]]) bar.append(el('span', { class: 'dom-chip dom-' + st, text: `${n || 0} ${T[st]}` }));
        out.append(bar);
        for (const sec of ['dns', 'domain', 'email', 'cert', 'connection', 'headers', 'files']) {
            const list = (j.checks || []).filter((c) => c.section === sec);
            if (!list.length) continue;
            const problems = list.filter((c) => c.status === 'warn' || c.status === 'bad' || c.status === 'missing').length;
            const d = el('details', { class: 'dom-sec' });
            if (problems) d.setAttribute('open', '');
            const head = el('summary', {}, el('span', { class: 'dom-sec-name', text: T.sections[sec] }), el('span', { class: 'dom-sec-count' + (problems ? ' dom-warn' : ' dom-good'), text: problems ? String(problems) : '✓' }));
            d.append(head, el('ul', { class: 'dom-list' }, ...list.map(row)));
            if (sec === 'dns') d.append(recordsBlock(j.dns.records));
            if (sec === 'cert' && j.cert) d.append(certInfo(j.cert));
            if (sec === 'connection' && j.web && j.web.hops && j.web.hops.length > 1) d.append(el('p', { class: 'hint', text: `${T.hops}: ${j.web.hops.map((h) => `${h.host} (${h.status})`).join(' → ')}` }));
            out.append(d);
        }
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const host = clean(input.value);
        input.value = host;
        out.replaceChildren();
        if (!host) return;
        btn.disabled = true; out.append(el('p', { class: 'hint', text: T.busy }));
        try {
            const r = await fetch('../api/domain_check.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host }) });
            const j = await r.json().catch(() => null);
            if (r.ok && j && j.success) render(j);
            else out.replaceChildren(el('p', { class: 'dom-err', text: (j && T[j.code]) || (r.status === 429 ? T.RATE : T.fail) }));
        } catch (err) {
            out.replaceChildren(el('p', { class: 'dom-err', text: T.fail }));
        }
        btn.disabled = false;
    });
})();
