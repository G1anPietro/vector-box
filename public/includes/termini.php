<?php
// public/includes/termini.php — the draft switch of the terms of use (pages/termini.php) and the link for the footers.
const TERMS_DRAFT = true;   // set it to false after rereading the text

/** HTML of the link for a footer, or '' while the page is a draft. */
function termsLink(string $prefix, string $lang): string {
    return TERMS_DRAFT ? '' : '<a href="' . $prefix . 'termini.php">' . ($lang === 'it' ? 'Termini d’uso' : 'Terms of use') . '</a>';
}
