# Contributing

Bug reports, ideas and pull requests are welcome, in English or Italian. This is one student's project, so an answer may take a few days.

- **A bug or an idea:** open an [issue](https://github.com/G1anPietro/vector-box/issues/new/choose).
- **A security problem:** not in an issue. See [SECURITY.md](SECURITY.md).
- **A big change:** open an issue first, so you don't write something that doesn't fit.

## Start

You need PHP 8 (`pdo_sqlite`, `curl`, `zip`, `xml`, `fileinfo`) and Node.js 22 or newer.

```bash
cp .env.example .env              # the defaults are enough for the site
php -S 127.0.0.1:8080 -t public   # http://127.0.0.1:8080
```

The database is created at the first request, in `data/`. For an admin account, sign up and set `is_admin = 1` on your row of the `accounts` table.

[`docs/ARCHITETTURA.md`](docs/ARCHITETTURA.md) says which file does what and has step-by-step recipes (a game, an endpoint, a migration, a test).
It is in Italian; a browser's translation is good enough.

## Before a pull request

```bash
bash tools/check.sh --fast      # syntax only, seconds
bash tools/check.sh --changed   # syntax, then the tests about what you changed
bash tools/check.sh             # everything; GitHub runs this too
```

The tests start a throwaway copy of the site with an empty database: they never touch yours. Some open a real browser and are skipped if Playwright is not installed.

- One subject for each pull request, small commits, a message that says what changes for the person who uses the site.
- A new endpoint or page comes with a test. A bug fix comes with a test that failed before it.
- Changed something you can see? Add a screenshot, on a phone and in the dark mode too.
- No new dependency for a few lines of code.

Your code stays yours. By sending it you agree to share it under the licence of the project, the [AGPL-3.0](LICENSE).
Code or data from others: only if its licence allows it, and say where it comes from.

## Rules of the code

The tests catch some of these, not all.

- **Endpoints that change something** call `requireCsrf()` (admin ones `requireAdmin()` too) and, if they can be abused, `checkRateLimit()`.
- **Errors:** `failInternal('SOURCE', $e)`. The text of an exception never reaches the browser.
- **Sessions:** `initSession()` is read-only. To write in `$_SESSION`: `initSession(true)`, then `session_write_close()`.
- **Text written by people** goes into the page with `textContent`, never `innerHTML`, in an element with `translate="no"`.
- **IP addresses:** only `getClientIp()`, never `X-Forwarded-For`.
- **Database:** a new `migrateVN()` in `public/api/database.php`, a higher `DB_SCHEMA_VERSION`, a call in `runMigrations()`. No DDL on normal requests.
- **Colours:** the variables of `css/scrivania.css`, not new fixed ones, or the night mode breaks.
- **Languages:** every text in English and Italian. Spanish, French and German are in `js/lingue/` ([how](docs/TRADUZIONI.md)).
- **A new game** is one entry in `public/includes/giochi-elenco.php`, plus its page.
- **After changing css or js used by a static page** (`*.html`): `php tools/stamp-assets.php`. After `public/css/appunti.css`: `python3 tools/make-lefty-css.py`.
- **The repository is public:** never `.env`, `data/`, passwords, real addresses or personal data, not even in a test or a screenshot.

## AI tools

Fine to use; much of this code was written with one. Read what you send, run it, and be able to explain it. [AGENTS.md](AGENTS.md) has the instructions for them.
