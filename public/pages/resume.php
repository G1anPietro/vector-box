<?php
// public/pages/resume.php — CV, Italian and English (?lang=it|en), printable (Print / Save as PDF).
// Only things that can be shown: everything listed here exists in this site or on its server.
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/database.php';

$lang = pageLang();

// Private page, like the library: admin, or accounts allowed with /grantcv
initSession();
$canView = !empty($_SESSION['is_admin']);
if (!$canView && !empty($_SESSION['user_id'])) {
    $stmt = getDbConnection()->prepare('SELECT can_view_resume FROM accounts WHERE id = :id');
    $stmt->execute([':id' => (int)$_SESSION['user_id']]);
    $canView = (int)$stmt->fetchColumn() === 1;
}
if (!$canView) {
    denyPage('Il curriculum è visibile solo agli account autorizzati. Se ti serve, chiedilo a chi gestisce il sito.', 'The CV is only visible to authorised accounts. If you need it, ask whoever runs the site.');
}
$it = $lang === 'it';
$other = $it ? 'en' : 'it';
$L = fn(string $i, string $e) => $it ? $i : $e;
?>
<!DOCTYPE html>
<html lang="<?= $lang ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#16141c">
    <title>Denys Khavruniak — <?= $L('Curriculum', 'Résumé') ?></title>
    <meta name="robots" content="noindex">
    <meta name="description" content="<?= $L('Studente di informatica: Linux, reti, server e sviluppo web.', 'Computer science student: Linux, networking, servers and web development.') ?>">
    <link rel="stylesheet" href="../css/resume.css?v=5">
    <script src="../js/resume.js?v=1" defer></script>
    <?= visitScript('../') ?>
</head>
<body>
    <nav class="tools" aria-label="<?= $L('Strumenti', 'Tools') ?>">
        <a href="../index.php"><?= $L('Torna al sito', 'Back to the site') ?></a>
        <span class="spacer"></span>
        <a class="pill" href="?lang=<?= $other ?>" hreflang="<?= $other ?>"><?= $it ? 'English' : 'Italiano' ?></a>
        <button class="pill" type="button" id="print"><?= $L('Stampa o salva PDF', 'Print or save as PDF') ?></button>
    </nav>

    <main class="sheet">
        <header class="who">
            <h1>Denys Khavruniak</h1>
            <p class="role"><?= $L('Studente di informatica', 'Computer science student') ?></p>
            <p class="intro"><?= $L(
                'Mi occupo di Linux, reti e server. Ho trasformato un portatile senza schermo nel server che fa girare questo sito e i servizi della rete di casa, e ho scritto il sito che ci gira sopra: dai giochi multigiocatore per telefono alla chat in tempo reale, fino all’app Android.',
                'I work with Linux, networks and servers. I turned a screenless laptop into the server that runs this website and the services of my home network, and I built the site that runs on it: from multiplayer phone games to real-time chat and an Android app.') ?></p>
        </header>

        <div class="cols">
            <aside class="side">
                <section>
                    <h2><?= $L('Competenze', 'Skills') ?></h2>
                    <dl class="skills">
                        <dt><?= $L('Sistemi', 'Systems') ?></dt>
                        <dd>Linux (Ubuntu, Arch), systemd, cron, Bash, Docker, Proxmox</dd>
                        <dt><?= $L('Reti', 'Networking') ?></dt>
                        <dd>DNS, NAT <?= $L('e', 'and') ?> port forwarding, WireGuard, <?= $L('firewall', 'firewalls') ?>, Pi-hole</dd>
                        <dt>Web</dt>
                        <dd>PHP, JavaScript, Node.js / Express, SQLite, HTML, CSS, nginx</dd>
                        <dt><?= $L('Linguaggi', 'Languages') ?></dt>
                        <dd>C, Java, Python, PHP, JavaScript</dd>
                        <dt><?= $L('Strumenti', 'Tools') ?></dt>
                        <dd>Git, Playwright, Tauri, Let’s Encrypt, PM2, fail2ban, <?= $L('assistenti AI per il codice', 'AI coding assistants') ?></dd>
                        <dt><?= $L('Lingue', 'Spoken languages') ?></dt>
                        <dd><?= $L('Italiano, inglese', 'Italian, English') ?></dd>
                    </dl>
                </section>
                <section>
                    <h2><?= $L('Da vedere', 'See it') ?></h2>
                    <p class="small"><?= $L('Il sito e i giochi descritti qui sono online: ', 'The site and games described here are live: ') ?><a href="giochi.php"><?= $L('pagina dei giochi', 'games page') ?></a><span class="print-only"> (talvera.site/pages/giochi.php)</span>.</p>
                </section>
            </aside>
            <div class="main">
                <section>
                    <h2><?= $L('Progetti', 'Projects') ?></h2>

                    <div class="item">
                        <div class="head"><h3>Talvera (vector-box) — <?= $L('sito web', 'website') ?></h3><span class="when">2026 – <?= $L('oggi', 'present') ?></span></div>
                        <p><?= $L('Sito personale (talvera.site) con giochi, appunti di classe e strumenti, in cinque lingue, usato ogni giorno da un gruppo di amici.',
                                  'Personal website (talvera.site) with games, class notes and tools in five languages, used every day by a group of friends.') ?></p>
                        <ul>
                            <li><?= $L('Più di 70 giochi, 40 dei quali da fare in gruppo: stanze con codice, ruoli segreti e regole controllate dal server; scacchi con bot e partite tra due persone.',
                                       'More than 70 games, 40 of them for groups: rooms with a code, secret roles and rules enforced by the server; chess against bots or another person.') ?></li>
                            <li><?= $L('App Android in Rust (Tauri) e Kotlin: contiene i giochi che funzionano senza internet, riceve le notifiche e si aggiorna da sola.',
                                       'Android app in Rust (Tauri) and Kotlin: it carries the games that work offline, receives notifications and updates itself.') ?></li>
                            <li><?= $L('Desktop nel browser con finestre, terminale, gestore dei file e un programma per disegnare; i file restano nel browser (IndexedDB).',
                                       'A desktop in the browser with windows, a terminal, a file manager and a drawing program; files stay in the browser (IndexedDB).') ?></li>
                            <li><?= $L('Chat con stanze, gruppi e messaggi privati, che si possono cifrare da un capo all’altro: PHP e SQLite, con un hub Node.js che invia i messaggi in tempo reale (Server-Sent Events) e ripiega sul polling se l’hub si ferma.',
                                       'Chat with rooms, groups and private messages that can be end-to-end encrypted: PHP and SQLite, with a Node.js hub that pushes messages in real time (Server-Sent Events) and falls back to polling if the hub stops.') ?></li>
                            <li><?= $L('Lettore di libri EPUB e PDF privato, con permessi per utente, segnalibri e avanzamento; MOBI, AZW3, FB2 e LIT convertiti in EPUB con Calibre.',
                                       'Private EPUB and PDF reader with per-user permissions, bookmarks and reading progress; MOBI, AZW3, FB2 and LIT converted to EPUB with Calibre.') ?></li>
                            <li><?= $L('Posta personale sul dominio del sito: indirizzi creati dall’admin, casella in stile Gmail, consegna interna, invio verso l’esterno tramite coda e ricezione da un Worker Cloudflare.',
                                       'Personal mail on the site’s own domain: admin-made addresses, a Gmail-style inbox, internal delivery, outgoing mail through a queue and incoming mail from a Cloudflare Worker.') ?></li>
                            <li><?= $L('Sicurezza: protezione CSRF, Content Security Policy, limiti alle richieste, sessioni protette e password salvate solo come hash, migrazioni del database versionate.',
                                       'Security: CSRF protection, Content Security Policy, rate limiting, hardened sessions and password hashing, versioned database migrations.') ?></li>
                            <li><?= $L('Più di 2000 test automatici, sulle API e nel browser, eseguiti prima di ogni rilascio.',
                                       'More than 2,000 automated tests, on the APIs and in the browser, run before every release.') ?></li>
                        </ul>
                    </div>

                    <div class="item">
                        <div class="head"><h3><?= $L('Server di casa', 'Home server') ?></h3><span class="when">2026 – <?= $L('oggi', 'present') ?></span></div>
                        <p><?= $L('Un portatile senza schermo con Ubuntu Server, acceso giorno e notte, che ospita il sito e i servizi della casa.',
                                  'A screenless laptop running Ubuntu Server around the clock, hosting the website and the household services.') ?></p>
                        <ul>
                            <li><?= $L('nginx come reverse proxy con HTTPS (Let’s Encrypt), HTTP/2, compressione e cache; dominio proprio su Cloudflare (DNS, DNSSEC, CDN, SSL Full strict) con DuckDNS per l’IP dinamico.',
                                       'nginx reverse proxy with HTTPS (Let’s Encrypt), HTTP/2, compression and caching; own domain on Cloudflare (DNS, DNSSEC, CDN, Full strict SSL) with DuckDNS for the dynamic IP.') ?></li>
                            <li><?= $L('Pi-hole come DNS di tutta la rete di casa e VPN WireGuard per entrare nella rete da fuori; servizi in Docker.',
                                       'Pi-hole as the DNS of the whole home network and a WireGuard VPN to reach it from outside; services in Docker.') ?></li>
                            <li><?= $L('Firewall (ufw) e fail2ban; port forwarding sul router ridotto al minimo.',
                                       'Firewall (ufw) and fail2ban; router port forwarding cut down to the minimum.') ?></li>
                            <li><?= $L('Prova di carico: circa 700 richieste al secondo sulle stanze dei giochi, senza errori.',
                                       'Load test: about 700 requests per second on the game rooms, without errors.') ?></li>
                            <li><?= $L('Wikipedia in italiano completa, con le immagini, consultabile dal server senza internet (Kiwix).',
                                       'The whole Italian Wikipedia, with pictures, served from the machine itself (Kiwix).') ?></li>
                            <li><?= $L('Backup notturni su disco USB con prova di ripristino, e avvisi automatici sul telefono (ntfy) se il sito, il DNS, i backup o il disco hanno problemi.',
                                       'Nightly backups to a USB drive with a tested restore, and automatic phone alerts (ntfy) when the site, DNS, backups or disk have problems.') ?></li>
                            <li><?= $L('Diagnosi di un guasto: il disco NVMe spariva all’avvio per errori sul collegamento PCIe; risolto con i parametri del kernel e tenuto sotto controllo con SMART.',
                                       'Troubleshooting: the NVMe disk vanished at boot because of PCIe link errors; fixed with kernel parameters and monitored with SMART.') ?></li>
                        </ul>
                    </div>

                    <div class="item">
                        <div class="head"><h3><?= $L('Homelab', 'Homelab') ?></h3></div>
                        <p><?= $L('Un secondo server con Proxmox per le macchine virtuali e un server Minecraft gestito con Crafty Controller.',
                                  'A second server running Proxmox for virtual machines, and a Minecraft server managed with Crafty Controller.') ?></p>
                    </div>

                    <div class="item">
                        <div class="head"><h3><?= $L('Hardware', 'Hardware') ?></h3></div>
                        <p><?= $L('Diagnosi di problemi delle schede madri, installazioni multi-boot Windows 11 e Linux, gestione delle partizioni (GParted), scelta e montaggio dei componenti per gli aggiornamenti.',
                                  'Diagnosing motherboard faults, Windows 11 / Linux multi-boot setups, partition management (GParted), choosing and fitting components for upgrades.') ?></p>
                    </div>
                </section>

                <section>
                    <h2><?= $L('Formazione', 'Education') ?></h2>
                    <div class="item">
                        <div class="head"><h3><?= $L('Istituto tecnico, indirizzo Informatica', 'Technical high school, Computer Science track') ?></h3><span class="when"><?= $L('5° anno, 2026/27', 'final year, 2026/27') ?></span></div>
                    </div>
                </section>
            </div>

        </div>
    </main>
</body>
</html>
