<?php
// public/includes/articoli.php — the list of the articles (pages/articoli.php, pages/articolo.php) and the draft switch.
// The text of each article lives in includes/articoli/<slug>.php (an array with 'it' and 'en' bodies, plain HTML written by me).
// ARTICLES_DRAFT = true: every article shows a "Draft" note, is noindex and stays out of the sitemap, and the links to the section
// are hidden (see articlesLinks()). Set it to false after rereading the texts.
const ARTICLES_DRAFT = true;

/** slug => [it title, en title], in the order shown on the index. */
function articlesList(): array {
    static $list = null;
    if ($list === null) {
        $list = [];
        foreach (['casa-server', 'wikipedia-offline', 'wikisprint', 'giochi-telefono', 'strumenti-dev', 'appunti-ai'] as $slug) {
            $list[$slug] = require __DIR__ . '/articoli/' . $slug . '.php';
        }
    }
    return $list;
}

/** One article (['title'=>[it,en], 'desc'=>[it,en], 'date'=>..., 'body'=>[it,en]]) or null for an unknown slug. */
function articleGet(string $slug): ?array {
    return preg_match('/^[a-z0-9-]{1,40}$/', $slug) ? (articlesList()[$slug] ?? null) : null;
}

/** HTML of the link to the articles for a footer, or '' while the section is a draft. */
function articlesLinks(string $prefix, string $lang): string {
    return ARTICLES_DRAFT ? '' : '<a href="' . $prefix . 'articoli.php">' . ($lang === 'it' ? 'Articoli' : 'Articles') . '</a>';
}
