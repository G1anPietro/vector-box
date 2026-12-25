<?php
// public/pages/nascondino.php — "Hide and seek in town", one of the party games on the shared rooms (js/spia/app.js, js/nascondino/).
// PHP and not .html like the others: the web server forbids the position to every static page, and this is the only page that may ask for it.
require_once __DIR__ . '/../includes/head.php';
header('Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=(), usb=()');
$v = fn(string $f) => '../' . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
$url = 'https://talvera.site/pages/nascondino.php';
?>
<!DOCTYPE html>
<html lang="en" data-game="nascondino">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="color-scheme" content="light dark">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="Hide and seek">
    <meta name="format-detection" content="telephone=no">
    <title>Hide and seek in town</title>
    <meta name="description" content="Outdoor hide and seek with GPS, on your phones: draw a circle on the map, somebody hides, the others ask for hints. 2 to 20 players, free, no account, no app.">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="vector-box">
    <meta property="og:title" content="Hide and seek in town — Talvera · vector-box">
    <meta property="og:description" content="Outdoor hide and seek with GPS, on your phones: draw a circle on the map, somebody hides, the others ask for hints.">
    <meta property="og:url" content="<?= $url ?>">
    <link rel="alternate" hreflang="it" href="<?= $url ?>?lang=it">
    <link rel="alternate" hreflang="en" href="<?= $url ?>?lang=en">
    <link rel="alternate" hreflang="x-default" href="<?= $url ?>">
    <meta property="og:image" content="https://talvera.site/assets/og/giochi.jpg">
    <meta name="twitter:card" content="summary">
    <link rel="manifest" href="<?= $v('assets/nascondino/manifest.json') ?>">
    <link rel="icon" href="<?= $v('assets/nascondino/icon.svg') ?>" type="image/svg+xml">
    <script src="<?= $v('js/tema.js') ?>"></script>
    <link rel="stylesheet" href="<?= $v('css/spia.css') ?>">
    <link rel="stylesheet" href="<?= $v('css/leaflet.css') ?>">
    <link rel="stylesheet" href="<?= $v('css/nascondino.css') ?>">
</head>
<body>
    <div id="app">
        <noscript><p style="padding:24px">Hide and seek needs JavaScript.</p></noscript>
    </div>
    <?php foreach (['csrf', 'spia/i18n', 'spia/local', 'nascondino/texts', 'vendor/leaflet', 'nascondino/mappa', 'nascondino/game', 'back-step', 'vendor/qrcode', 'spia/app'] as $f): ?>
    <script src="<?= $v("js/$f.js") ?>"></script>
    <?php endforeach; ?>
<section class="vb-guide" aria-labelledby="vbg-h">
  <div class="g-en" lang="en">
    <p class="vb-idea"><a href="idee.php?g=nascondino">Got an idea for this game? Tell me</a></p>
    <h2 id="vbg-h">How to play Hide and seek in town</h2>
    <p>Hide and seek in town is an outdoor game for 2 to 20 players, each with their own phone. The host draws a circle on a map: a park, the old town, a whole neighbourhood. One or more players hide inside it, the others look for them with hints that come from the GPS.</p>
    <h3>Rules</h3>
    <ul>
      <li>The game picks who hides. Whoever has hidden the fewest times goes first.</li>
      <li>The hiders have a few minutes to settle and press "I am hidden here". Then the search starts.</li>
      <li>Radar tells whether a hider is within a distance of you. Compass tells whether they are north or south, east or west of you. Thermometer tells whether you got closer after a walk. A question is answered in words by the hider.</li>
      <li>After each hint the whole team waits one, two or four minutes. What a hint rules out goes dark on the map.</li>
      <li>Whoever leaves the circle shows on the seekers' map until they are back.</li>
      <li>When you find somebody, type the four digits on their phone. If the time runs out, whoever is still hidden wins.</li>
    </ul>
    <p>Keep the phone on and the page open while you play: with the screen off the GPS stops. "Pocket mode" makes the screen black without switching it off. The site keeps only the last position of each phone and deletes it after the match.</p>
    <h3>Strategy tips</h3>
    <ul>
      <li>Start with the compass from the middle of the circle: each answer cuts away half of the map.</li>
      <li>Use a big radar early and a small one when the clear part of the map is already narrow.</li>
      <li>Split up: hints asked from two different places say much more than two from the same one.</li>
      <li>If you hide, avoid the edge of the circle: one wrong step and everybody sees you.</li>
    </ul>
    <h3>Play safe</h3>
    <p>Watch the road and not the phone, keep out of private property, building sites and railway tracks, and stay in pairs in the evening.</p>
  </div>
  <div class="g-it" lang="it">
    <p class="vb-idea"><a href="idee.php?g=nascondino">Hai un'idea per questo gioco? Dimmela</a></p>
    <h2>Come si gioca a Nascondino in città</h2>
    <p>Nascondino in città è un gioco all'aperto da 2 a 20 giocatori, ognuno con il suo telefono. Chi ospita disegna un cerchio sulla mappa: un parco, il centro storico, un quartiere intero. Uno o più giocatori si nascondono dentro il cerchio, gli altri li cercano con gli indizi che arrivano dal GPS.</p>
    <h3>Regole</h3>
    <ul>
      <li>Il gioco sceglie chi si nasconde. Tocca prima a chi si è nascosto meno volte.</li>
      <li>Chi si nasconde ha qualche minuto per trovare il posto e premere "Sono nascosto qui". Poi parte la ricerca.</li>
      <li>Il radar dice se qualcuno è entro una certa distanza da te. La bussola dice se è più a nord o a sud, più a est o a ovest. Il termometro dice se camminando ti sei avvicinato. Alla domanda chi è nascosto risponde a parole.</li>
      <li>Dopo ogni indizio tutta la squadra aspetta uno, due o quattro minuti. Quello che un indizio esclude diventa scuro sulla mappa.</li>
      <li>Chi esce dal cerchio compare sulla mappa di chi cerca finché non rientra.</li>
      <li>Quando trovi qualcuno, scrivi le quattro cifre che ha sul telefono. Se finisce il tempo, vince chi è ancora nascosto.</li>
    </ul>
    <p>Mentre giocate tenete il telefono acceso e la pagina aperta: a schermo spento il GPS si ferma. La "Modalità tasca" fa diventare nero lo schermo senza spegnerlo. Il sito tiene solo l'ultima posizione di ogni telefono e la cancella dopo la partita.</p>
    <h3>Consigli di strategia</h3>
    <ul>
      <li>Comincia con la bussola dal centro del cerchio: ogni risposta toglie metà della mappa.</li>
      <li>Usa un radar grande all'inizio e uno piccolo quando la parte chiara della mappa è già stretta.</li>
      <li>Dividetevi: due indizi chiesti da posti diversi dicono molto più di due chiesti dallo stesso posto.</li>
      <li>Se ti nascondi, evita il bordo del cerchio: basta un passo sbagliato e ti vedono tutti.</li>
    </ul>
    <h3>Giocate sicuri</h3>
    <p>Guardate la strada e non il telefono, niente proprietà private, cantieri o binari, e di sera restate in due.</p>
  </div>
</section>
</body>
</html>
