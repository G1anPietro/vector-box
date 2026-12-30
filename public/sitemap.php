<?php
// public/sitemap.php — list of the public pages for search engines (robots.txt points here).
// Private pages (library, CV, account) and thin ones (donation pages, leaderboards and news board drawn by JS) are left out on purpose.
require_once __DIR__ . '/api/helpers.php';
header('Content-Type: application/xml; charset=utf-8');
$base = siteUrl();
$pages = [
    ['/', 'weekly', '1.0'],
    ['/pages/giochi.php', 'weekly', '0.9'],
    ['/pages/giochi.php?g=friends', 'weekly', '0.8'],
    ['/pages/giochi.php?g=solo', 'weekly', '0.8'],
    ['/pages/partite.php', 'monthly', '0.6'],
    ['/pages/poker.php', 'monthly', '0.6'],
    ['/pages/spia.html', 'monthly', '0.8'],
    ['/pages/lupus.html', 'monthly', '0.8'],
    ['/pages/nonhomai.html', 'monthly', '0.8'],
    ['/pages/domande.html', 'monthly', '0.8'],
    ['/pages/appuntamento.html', 'monthly', '0.8'],
    ['/pages/probabile.html', 'monthly', '0.8'],
    ['/pages/preferiresti.html', 'monthly', '0.8'],
    ['/pages/bomba.html', 'monthly', '0.8'],
    ['/pages/indovina.html', 'monthly', '0.8'],
    ['/pages/dieci.html', 'monthly', '0.8'],
    ['/pages/vergogna.html', 'monthly', '0.8'],
    ['/pages/processo.html', 'monthly', '0.8'],
    ['/pages/onda.html', 'monthly', '0.8'],
    ['/pages/scritto.html', 'monthly', '0.8'],
    ['/pages/missioni.html', 'monthly', '0.8'],
    ['/pages/codenames.html', 'monthly', '0.8'],
    ['/pages/nomi.html', 'monthly', '0.8'],
    ['/pages/quizlive.html', 'monthly', '0.8'],
    ['/pages/bugiardo.html', 'monthly', '0.8'],
    ['/pages/dadi.html', 'monthly', '0.8'],
    ['/pages/navale.html', 'monthly', '0.8'],
    ['/pages/disegna.html', 'monthly', '0.8'],
    ['/pages/telefono.html', 'monthly', '0.8'],
    ['/pages/nascondino.php', 'monthly', '0.8'],
    ['/pages/tavolo.html', 'monthly', '0.8'],
    ['/pages/bingo.html', 'monthly', '0.8'],
    ['/pages/bandiere.html', 'monthly', '0.8'],
    ['/pages/inventato.html', 'monthly', '0.8'],
    ['/pages/storia.html', 'monthly', '0.8'],
    ['/pages/undercover.html', 'monthly', '0.8'],
    ['/pages/mimo.html', 'monthly', '0.8'],
    ['/pages/obbligo.html', 'monthly', '0.8'],
    ['/pages/scommessa.html', 'monthly', '0.8'],
    ['/pages/proibita.html', 'monthly', '0.8'],
    ['/pages/segnapunti.html', 'monthly', '0.8'],
    ['/pages/sorteggio.html', 'monthly', '0.8'],
    ['/pages/solitario.html', 'monthly', '0.8'],
    ['/pages/cucu.html', 'monthly', '0.8'],
    ['/pages/minato.html', 'monthly', '0.7'],
    ['/pages/sudoku.html', 'daily', '0.7'],
    ['/pages/cruciverba.html', 'daily', '0.7'],
    ['/pages/nonogramma.html', 'daily', '0.7'],
    ['/pages/scacchi.html', 'daily', '0.7'],
    ['/pages/scacchiera.html', 'monthly', '0.8'],
    ['/pages/dueamila.html', 'monthly', '0.7'],
    ['/pages/spider.html', 'monthly', '0.7'],
    ['/pages/freecell.html', 'monthly', '0.7'],
    ['/pages/sokoban.html', 'monthly', '0.7'],
    ['/pages/memory.html', 'monthly', '0.7'],
    ['/pages/parola.html', 'monthly', '0.7'],
    ['/pages/subnet.html', 'monthly', '0.7'],
    ['/pages/tris.html', 'monthly', '0.7'],
    ['/pages/vero.html', 'monthly', '0.7'],
    ['/pages/altobasso.html', 'daily', '0.7'],
    ['/pages/detective.html', 'weekly', '0.7'],
    ['/pages/cantina.html', 'monthly', '0.7'],
    ['/pages/conosci.html', 'monthly', '0.7'],
    ['/pages/spese.html', 'monthly', '0.8'],
    ['/pages/quando.html', 'monthly', '0.8'],
    ['/pages/pronostici.html', 'monthly', '0.8'],
    ['/pages/dogana.html', 'monthly', '0.7'],
    ['/pages/catena.html', 'monthly', '0.7'],
    ['/pages/blackjack.html', 'monthly', '0.7'],
    ['/pages/roulette.html', 'monthly', '0.7'],
    ['/pages/botola.html', 'monthly', '0.8'],
    ['/pages/skillcheck.html', 'monthly', '0.7'],
    ['/pages/vuln.html', 'monthly', '0.7'],
    ['/pages/phishing.html', 'monthly', '0.7'],
    ['/pages/snake.html', 'monthly', '0.7'],
    ['/pages/vita.html', 'monthly', '0.7'],
    ['/pages/difesa.html', 'monthly', '0.7'],
    ['/pages/forza4.html', 'monthly', '0.7'],
    ['/pages/dama.html', 'monthly', '0.7'],
    ['/pages/tetris.html', 'monthly', '0.7'],
    ['/pages/dungeon.html', 'monthly', '0.7'],
    ['/pages/impiccato.html', 'monthly', '0.7'],
    ['/pages/simon.html', 'monthly', '0.7'],
    ['/pages/strumenti.php', 'monthly', '0.6'],
    ['/pages/tessere.php', 'monthly', '0.7'],
    ['/pages/telecomando.php', 'monthly', '0.6'],
    ['/pages/dialetti.php', 'weekly', '0.6'],
    ['/pages/progetto.php', 'monthly', '0.6'],
    ['/pages/appunti-guida.php', 'monthly', '0.6'],
    ['/pages/privacy.php', 'yearly', '0.2'],
    ['/pages/sicurezza.php', 'yearly', '0.2'],
    ['/pages/come-funziona.php', 'monthly', '0.6'],
    ['/pages/cofano.php', 'monthly', '0.5'],
    ['/pages/stato.php', 'daily', '0.3'],
    ['/pages/contatti.php', 'monthly', '0.4'],
    ['/pages/chi-siamo.php', 'monthly', '0.4'],
    ['/pages/wikipedia.php', 'yearly', '0.3'],
];
// one page per tool (pages/strumenti.php?tool=<id>); keep in step with $TOOLS there (tests/strumenti.test.js checks it)
foreach (['integrali', 'metadati', 'pdf', 'testo', 'percentuali', 'equazioni', 'reti', 'impronta', 'media', 'timer', 'conta', 'verita', 'immagini', 'permessi', 'encoder', 'password', 'crack', 'jwt', 'qr', 'json', 'diff', 'regex', 'basi', 'tempo', 'colori', 'unita', 'cron', 'nginx', 'dominio', 'mailheader', 'viaggio', 'comandi', 'biglietto', 'battitura', 'segreto'] as $t) $pages[] = ['/pages/strumenti.php?tool=' . $t, 'monthly', '0.5'];
require_once __DIR__ . '/includes/termini.php';
if (!TERMS_DRAFT) $pages[] = ['/pages/termini.php', 'yearly', '0.2'];
// articles: only once ARTICLES_DRAFT is false (includes/articoli.php)
require_once __DIR__ . '/includes/articoli.php';
if (!ARTICLES_DRAFT) {
    $pages[] = ['/pages/articoli.php', 'monthly', '0.6'];
    foreach (array_keys(articlesList()) as $slug) $pages[] = ['/pages/articolo.php?slug=' . $slug, 'monthly', '0.6'];
}
$root = __DIR__;
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($pages as [$path, $freq, $prio]) {
    $file = $root . ($path === '/' ? '/index.php' : parse_url($path, PHP_URL_PATH));
    if (!is_file($file)) continue;
    printf("  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>%s</changefreq><priority>%s</priority></url>\n",
        htmlspecialchars($base . $path, ENT_XML1), date('Y-m-d', filemtime($file)), $freq, $prio);
}
echo "</urlset>\n";
