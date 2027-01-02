<?php
// public/includes/scrivania.php — the "desktop" look (css/scrivania.css): the bar at the top, the title bar
// of a window and the line icons. $base is the way to public/ from the page: '' for index.php, '../' for pages/.

// The bar shows who is logged in. A page that needs no session (Privacy, Terms...) reads the one the visitor already has and never starts a new one.
if (!isset($_SESSION['username']) && isset($_COOKIE[session_name()])) {
    require_once __DIR__ . '/../api/database.php';
    initSession();
}

const DESK_ICONS = [
    'games'    => '<path d="M4 4h16v16H4z"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>',
    'books'    => '<path d="M12 6v14M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1z"/>',
    'notes'    => '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>',
    'wiki'     => '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    'toolbox'  => '<path d="M14 7a4 4 0 0 0-5 5l-6 6 3 3 6-6a4 4 0 0 0 5-5l-2.5 2.5-3-3z"/>',
    'dialect'  => '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
    'words'    => '<path d="M3 18L8 6l5 12M5 14h6M21 12v6"/><circle cx="18" cy="15" r="3"/>',
    'browser'  => '<path d="M3 4h18v16H3zM3 9h18M6 6.5h.01M9 6.5h.01M12 12.5c2 0 3 1 3 2s-1 2-3 2-3-1-3-2 1-2 3-2z"/>',
    'os'       => '<path d="M3 4h18v16H3zM7 9l3 3-3 3M13 15h4"/>',
    'account'  => '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.5-7 8-7s8 2 8 7"/>',
    'news'     => '<path d="M4 9v6h4l8 5V4L8 9zM19 9v6"/>',
    'project'  => '<path d="M3 6h7l2 3h9v11H3z"/>',
    'tempmail' => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'mail'     => '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>',
    'hunter'   => '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
    'family'   => '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>',
    'app'      => '<path d="M7 3h10v18H7zM11 18h2"/>',
    'wall'     => '<path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3M13 20h7"/>',
    'send'     => '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
    'lock'     => '<path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2"/>',
    'look'     => '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    'qr'       => '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>',
    'group'    => '<circle cx="9" cy="9" r="3.5"/><path d="M2.5 19c0-4 2.8-5.5 6.5-5.5s6.5 1.5 6.5 5.5M15.5 5.8a3.5 3.5 0 0 1 0 6.4M18 14.2c2.2.9 3.5 2.4 3.5 4.8"/>',
    'back'     => '<path d="M20 12H5M11.5 5.5 5 12l6.5 6.5"/>',
    'more'     => '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
    'room'     => '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',
    'inbox'    => '<path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5"/>',
    'star'     => '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    'draft'    => '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6"/>',
    'trash'    => '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    'settings' => '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    'reply'    => '<path d="M9 7l-5 5 5 5M4 12h9a7 7 0 0 1 7 7"/>',
    'replyall' => '<path d="M8 7l-5 5 5 5M13 7l-5 5 5 5M8 12h5a7 7 0 0 1 7 7"/>',
    'forward'  => '<path d="M15 7l5 5-5 5M20 12h-9a7 7 0 0 0-7 7"/>',
    'clip'     => '<path d="M20 11l-8 8a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7"/>',
    'refresh'  => '<path d="M20 5v5h-5M4 19v-5h5M19 10a7 7 0 0 0-12-3L4 10M5 14a7 7 0 0 0 12 3l3-3"/>',
    'close'    => '<path d="M6 6l12 12M18 6L6 18"/>',
    'tag'      => '<path d="M3 12V3h9l9 9-9 9zM7.5 7.5h.01"/>',
    'compose'  => '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    'menu'     => '<path d="M4 6h16M4 12h16M4 18h16"/>',
    'maildone' => '<path d="M3 10l9-6 9 6v10H3zM3 10l9 6 9-6"/>',
    'bell'     => '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
    'eye'      => '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    'code'     => '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
    'bin'      => '<path class="in" d="M8 7l1-4 3 2 3-3 2 5"/><path d="M4 7h16M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    'pad'      => '<path d="M5 5h14v16H5zM8 3v4M12 3v4M16 3v4M8 11h8M8 14h8M8 17h5"/>',
    'paint'    => '<path d="M12 3a9 9 0 1 0 0 18c1.7 0 2.1-1.2 1.6-2.4-.6-1.4.3-2.8 1.9-2.8H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><path d="M7.5 12.5h.01M9.5 8h.01M14.5 7.8h.01"/>',
    'eraser'   => '<path d="M4 15L14 5l6 6-9 9H9zM9 10l6 6M9 20h11"/>',
    'line'     => '<path d="M5 19L19 5"/>',
    'box'      => '<path d="M4 6h16v12H4z"/>',
    'oval'     => '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
    'bucket'   => '<path d="M11 4l8 8-7 7a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3zM4 12h15M8 7L5 4M20.5 16v3"/>',
    'picture'  => '<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5"/><circle cx="15.5" cy="9" r="1.2"/>',
    'sound'    => '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    'play'     => '<path d="M7 5l12 7-12 7z"/>',
    'pause'    => '<path d="M8.5 5v14M15.5 5v14"/>',
    'stop'     => '<path d="M6 6h12v12H6z"/>',
    'skip'     => '<path d="M5 5l10 7-10 7zM19 5v14"/>',
    'shuffle'  => '<path d="M3 7h3c5.5 0 5.5 10 11 10h3M3 17h3c1.8 0 3-1 4-2.5M13 9.5C14 8 15.2 7 17 7h3M17.5 4L20.5 7l-3 3M17.5 14l3 3-3 3"/>',
    'repeat'   => '<path d="M4 11v-1a4 4 0 0 1 4-4h11M16 3l3 3-3 3M20 13v1a4 4 0 0 1-4 4H5M8 21l-3-3 3-3"/>',
    'mic'      => '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/>',
    'beat'     => '<path d="M4 10v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7M9 12.8v7M15 12.8v7M13 9l6-6"/><ellipse cx="12" cy="10" rx="8" ry="3"/>',
    'film'     => '<path d="M3 5h18v14H3zM10 9l5 3-5 3z"/>',
    'link'     => '<path d="M10 14l4-4M9 8l2-2a4 4 0 0 1 6 6l-2 2M15 16l-2 2a4 4 0 0 1-6-6l2-2"/>',
    'bring'    => '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 14v6h16v-6"/>',
    'grid'     => '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    'restore'  => '<path d="M4 9h11a5 5 0 0 1 0 10H8M8 5L4 9l4 4"/>',
    'check'    => '<path d="M5 12l5 5 9-10"/>',
    'stats'    => '<path d="M4 20h16M7 16v-5M12 16V6M17 16V9"/>',
];

function deskIcon(string $name): string {
    return '<svg class="di" aria-hidden="true" viewBox="0 0 24 24">' . DESK_ICONS[$name] . '</svg>';
}

/** Night mode: js/tema.js is not deferred, the page must not flash white first. */
function nightScript(string $base): string {
    return '<script src="' . $base . 'js/tema.js?v=' . filemtime(__DIR__ . '/../js/tema.js') . '"></script>' . visitScript($base);
}

function nightButton(string $lang): string {
    return '<button type="button" class="nightbtn" aria-pressed="false" aria-label="' . ($lang === 'it' ? 'Modalità notte' : 'Night mode') . '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg></button>';
}

/** The <link> of the look, to put before the page's own stylesheets, and its small script. */
function deskHead(string $base): string {
    $v = fn(string $f) => $base . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
    return '<link rel="preload" href="' . $base . 'assets/desk/fonts/onest.woff2" as="font" type="font/woff2" crossorigin>' . "\n    "   // with the page, or the text jumps when it arrives
        . '<link rel="stylesheet" href="' . $v('css/scrivania.css') . '">' . "\n    " . nightScript($base) . "\n"
        . '    <script src="' . $v('js/scrivania.js') . '" defer></script>';
}

/** The menu of the languages ($keep: the other parameters of the address). */
function langMenu(array $keep = []): string {
    $now = uiLang();
    $h = '<details class="lang" translate="no"><summary aria-label="' . strtoupper($now) . ', ' . tt('language: ', 'lingua: ') . UI_LANGS[$now] . '">' . strtoupper($now) . '</summary><div>';
    foreach (UI_LANGS as $l => $name) $h .= '<a href="?' . htmlspecialchars(http_build_query(array_filter($keep) + ['lang' => $l])) . '" lang="' . $l . '" hreflang="' . $l . '"' . ($l === $now ? ' aria-current="true"' : '') . '>' . $name . '</a>';
    return $h . '</div></details>';
}

/** $here: which entry is the page ('games', 'notes', 'toolbox', 'chat', 'news', '' for none). $keep: the parameters the link to the other language must keep; null when the page has one language only. */
function deskBar(string $base, string $lang, string $here, ?array $keep = []): string {
    $it = $lang === 'it';
    $user = (string)($_SESSION['username'] ?? '');
    $in = $user !== '' && !str_starts_with($user, 'guest_');
    $links = [
        'games'   => ['pages/giochi.php', $it ? 'Giochi' : 'Games'],
        'notes'   => ['pages/appunti.php', $it ? 'Appunti' : 'Notes'],
        'toolbox' => ['pages/strumenti.php', $it ? 'Strumenti' : 'Tools'],
        'chat'    => ['pages/chat.php', 'Chat'],
        'news'    => ['pages/novita.php', $it ? 'Novità' : 'News'],
    ];
    $h = '<header class="deskbar"><a class="brand" href="' . $base . 'index.php">Talvera</a><nav class="desknav" aria-label="' . ($it ? 'Sezioni' : 'Sections') . '">';
    foreach ($links as $k => [$href, $name]) {
        $h .= '<a href="' . $base . $href . '"' . ($k === $here ? ' aria-current="page"' : '') . '>' . $name . '</a>';
    }
    $h .= '</nav>' . nightButton($lang);
    if ($keep !== null) $h .= langMenu($keep);
    if ($in) $h .= '<a class="turncount" href="' . $base . 'pages/partite.php" hidden>' . deskIcon('games') . '<b class="unread-badge"></b></a>'
        . '<a class="dmcount" href="' . $base . 'pages/chat.php#dm" hidden>' . deskIcon('mail') . '<b class="unread-badge"></b></a>';   // js/scrivania.js shows it when something is unread
    return $h . '<a class="user"' . (!empty($_SESSION['is_admin']) ? ' data-family' : '') . ' href="' . $base . ($in ? 'pages/account.php' : 'pages/login.php') . '">' . ($in ? htmlspecialchars($user) : ($it ? 'Accedi' : 'Log in')) . '</a></header>'
        . ($in && str_contains((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), ' TalveraApp/') ? noticesBox($base, 'ask') : '');   // the app offers its notifications once
}

/** Where js/avvisi.js offers the notifications on this device ($kind: 'ask', 'on' or 'full', see there). */
function noticesBox(string $base, string $kind): string {
    $v = fn(string $f) => $base . $f . '?v=' . filemtime(__DIR__ . '/../' . $f);
    return '<div data-avvisi="' . $kind . '" hidden></div><script src="' . $v('js/avvisi.js') . '" defer></script>';
}

/** The title bar of a window (without a title: the name of the page, as a text file); js/scrivania.js adds the button that rolls it up and lets it be dragged. */
function deskTitle(string $title = ''): string {
    if ($title === '') $title = basename($_SERVER['SCRIPT_NAME'], '.php') . '.txt';
    return '<div class="winbar"><span>' . htmlspecialchars($title) . '</span></div>';
}

/** The "I have a code" form (js/codice.js). */
function deskCode(string $base, string $lang): string {
    $it = $lang === 'it';
    return '<form class="code" id="code" action="' . $base . 'pages/spia.html"><label for="room">' . ($it ? 'Ho un codice' : 'I have a code') . '</label>'
        . '<input class="field" id="room" name="room" maxlength="4" pattern="[A-Za-z]{4}" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" title="' . ($it ? '4 lettere' : '4 letters') . '">'
        . '<button class="btn red" type="submit">' . ($it ? 'Entra' : 'Join') . '</button>'
        . '<a class="btn scan-btn" href="' . $base . 'pages/scansiona.php">' . deskIcon('qr') . ' ' . ($it ? 'Inquadra il QR' : 'Scan the QR') . '</a><p id="code-msg" role="alert"></p></form>';
}
