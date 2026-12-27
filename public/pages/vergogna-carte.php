<?php
// public/pages/vergogna-carte.php — admin only: every card of "Cards Without Shame", to take out of the game or to mark as "to review" (api/vergogna_carte.php?all=1).
require_once __DIR__ . '/../includes/head.php';
require_once __DIR__ . '/../api/database.php';

initSession();
if (!sessionIsAdmin()) {
    denyPage('Questa pagina è solo per chi gestisce il sito.', 'This page is only for whoever runs the site.');
}
header('X-Robots-Tag: noindex');
$v = max(filemtime(__DIR__ . '/../js/vergogna-carte.js'), filemtime(__DIR__ . '/../css/vergogna-carte.css'), filemtime(__DIR__ . '/../js/csrf.js'));
require_once __DIR__ . '/../includes/scrivania.php';
$select = function (string $id, string $label, array $options): string {
    $h = '<select id="' . $id . '" aria-label="' . $label . '">';
    foreach ($options as $value => $text) $h .= '<option value="' . $value . '">' . $text . '</option>';
    return $h . '</select>';
};
?>
<!DOCTYPE html>
<html lang="<?= pageLang() ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#fffaf3">
    <meta name="robots" content="noindex">
    <title><?= tt('All the cards', 'Tutte le carte') ?> — Talvera · vector-box</title>
    <?= deskHead('../') ?>
    <link rel="stylesheet" href="../css/vergogna-carte.css?v=<?= $v ?>">
    <script src="../js/csrf.js?v=<?= $v ?>"></script>
    <script src="../js/vergogna-carte.js?v=<?= $v ?>" defer></script>
</head>
<body>
    <?= deskBar('../', pageLang(), '') ?>
    <main class="doc win"><?= deskTitle() ?><div class="in">
        <h1><?= tt('All the cards', 'Tutte le carte') ?></h1>
        <p><?= tt('A card you take out is no longer dealt, from the next match on. You can always put it back. With Save the page remembers how far you got.', 'Una carta tolta non esce più, dalla prossima partita in poi. Puoi sempre rimetterla. Con Salva la pagina si ricorda dove sei arrivato.') ?>
            <a href="idee.php#carte"><?= tt('Cards written by the players', 'Carte scritte dai giocatori') ?></a></p>
        <form id="vc-filters" role="search">
            <input id="vc-q" type="search" placeholder="<?= tt('Search the cards', 'Cerca nelle carte') ?>" aria-label="<?= tt('Search the cards', 'Cerca nelle carte') ?>" autocomplete="off">
            <?= $select('vc-kind', tt('Colour', 'Colore'), ['' => tt('White and black', 'Bianche e nere'), 'white' => tt('White', 'Bianche'), 'black' => tt('Black', 'Nere')]) ?>
            <?= $select('vc-deck', tt('Deck', 'Mazzo'), ['' => tt('All the decks', 'Tutti i mazzi'), '0' => tt('Always', 'Sempre'), '1' => tt('News', 'Attualità'), '2' => tt('No filter (18+)', 'Senza filtri (18+)'), '3' => tt('Italy', 'Italia'), '4' => tt('Spain', 'Spagna'), '5' => tt('France', 'Francia'), '6' => tt('Germany', 'Germania'), '7' => tt('United Kingdom', 'Regno Unito'), '8' => tt('United States', 'Stati Uniti'), '9' => tt('Absurd world', 'Mondo assurdo'), '10' => tt('Memes and brainrot', 'Meme e brainrot')]) ?>
            <?= $select('vc-mark', tt('State', 'Stato'), ['' => tt('In any state', 'In ogni stato'), 'none' => tt('Not marked', 'Non segnate'), 'look' => tt('To review', 'Da riguardare'), 'off' => tt('Taken out', 'Tolte'), 'note' => tt('With a comment', 'Con un commento')]) ?>
            <?= $select('vc-sort', tt('Order', 'Ordine'), ['' => tt('In the order of the decks', 'In ordine di mazzo'), 'best' => tt('The ones that win most', 'Quelle che vincono di più'), 'worst' => tt('The ones that win least', 'Quelle che vincono di meno')]) ?>
        </form>
        <div id="vc-bar"><button id="vc-save" type="button" class="btn"><?= tt('Save', 'Salva') ?></button> <span id="vc-said" class="muted" role="status"></span></div>
        <p id="vc-count" class="muted" role="status"></p>
        <ul id="vc-list" translate="no"></ul>
        <noscript><p><?= tt('JavaScript is needed here.', 'Qui serve JavaScript.') ?></p></noscript>
    </div></main>
</body>
</html>
