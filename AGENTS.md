# Instructions for AI coding agents

vector-box is a self-hosted site: PHP 8 + SQLite, plain JavaScript and CSS, no framework and no build step. People use it every day.
Read [CONTRIBUTING.md](CONTRIBUTING.md) first: **its "Rules of the code" apply to you too** and are not repeated here.

## Map

- `public/`: the only folder on the web. Pages in `pages/`, JSON endpoints and `*_lib.php` in `api/`, shared pieces in `includes/`, scripts in `js/`, styles in `css/`.
- `server.js`: Node, only for the chat hub (SSE) and an old control panel. It does not run PHP.
- `bin/`: command-line workers. `lib/`: code and game data shared by PHP, Node and the tests. `tools/`: checks and generators.
- `data/`: database, sessions, uploads. Not in git, never under `public/`.
- `docs/ARCHITETTURA.md`: the full map and the recipes. Look there before searching, and before inventing a new way to do something.

## Commands

```bash
php -S 127.0.0.1:8080 -t public        # run the site (PHP_CLI_SERVER_WORKERS=4 for the chat stream or anything concurrent)
bash tools/check.sh --changed          # before you say it is done
node --test tests/chat.test.js         # one file
```

Tests use `node:test`. `tests/helpers.js` gives `startSite()` (a clean copy of the site on a free port), `Client` and `makeAdmin()`.

## Traps

- PHP function names ignore case: a helper called `strLen` collides with `strlen`. `mbstring` may be missing: use `textLength()` and `textCut()`.
- Class notes pages (`pages/appunti*.php`): every css and js file goes in the page's `$v`, or browsers keep the old copy for a year. The top bar is only in `includes/appunti-top.php`.
- `notes_fts` (search) is kept by triggers: write the material with plain INSERT, UPDATE and DELETE.
- Quizzes are judged by the server: never send an answer to the page before the person has replied.
- Chat rooms: `is_private` means only admins write, `is_hidden` means only admins read. Filter hidden rooms in the feed, the stream and the sending.
- Poker changes stay inside one `BEGIN IMMEDIATE` transaction.
- Generated files are not edited by hand: `public/errors/`, the left-handed css, the `?v=` stamps, `public/includes/numeri.json`.

## Limits

- Do what was asked, with the smallest change that does all of it. No refactoring on the side, no new dependency without asking.
- Never use a real database, a real account or the live site for a test.
- Never commit secrets, `.env`, `data/` or personal data. Stage files by name, not with `git add -A`: this repository has no `.gitignore`.
- Do not push, publish or run `updatesite.sh` unless the person you work for says so.
- A failing test is a finding: look for the reason, don't run it again until it passes and don't delete it. Say what you did not check.
