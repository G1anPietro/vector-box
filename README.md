# vector-box

A home menu and a small operating system in the browser: apps, windows and a terminal. Inside it there are a chat (rooms and private
messages), a private book reader, shared class notes with AI-written study documents, party games for phones and a shelf
of solo games, a page of small developer tools, a dialect dictionary, temporary e-mail addresses and an offline copy of the Italian Wikipedia. It is self-hosted on a small home server and built by one student.

PHP + SQLite do the work; a small optional Node.js process delivers the chat in real time.

![vector-box desktop](docs/img/desktop.png)

| Read this | For |
|---|---|
| [`docs/DOCUMENTAZIONE.md`](docs/DOCUMENTAZIONE.md) (Italian) | user guide, terminal commands, database, every API endpoint, security rules, configuration |
| [`docs/ARCHITETTURA.md`](docs/ARCHITETTURA.md) (Italian) | a map of the code: which file does what |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | server checklist: nginx, timers, workers |
| [`docs/BACKUP.md`](docs/BACKUP.md) | nightly backup and restore |
| [`docs/ADSENSE.md`](docs/ADSENSE.md) | turning the (optional) ads on |

## What's inside

| | |
|---|---|
| **Home menu** | The front page (`index.php`): "What do you want to do?", four panels (study, play, use a tool, read and look up) and an icon each for the desktop ("Operating system"), account, news, the project and temporary mail, plus the private book reader, mail, Hunter and statistics only for the accounts allowed to see them (`includes/home-access.php`). Every page outside the games and the cyberpunk desktop has the same look (`css/scrivania.css`): light windows on an evening landscape, a bar at the top (the same on phones) and a night mode. |
| **Desktop** | `desktop.php`: a small operating system: icons, windows that move, snap and minimise, a bar with a clock, an app menu with search, a calendar and a menu for every window, a search that also finds your files, a file manager with a trash and undo, a notepad, a browser with a time machine, a terminal, wallpapers, a light and a dark mode and a screen saver. Files can be kept on the account (off by default) or sent straight to another device of yours (WebRTC, never through the server). The pages of the site (chat, mail, games, notes, tools, books) open inside windows. Four styles: Talvera, Cyberpunk, Frutiger Aero and 1999 (with a dial-up screen); 18 terminal themes. On phones the icons are the home screen and an app takes the whole screen. |
| **Terminal** | A fake filesystem, network toys, themes, chat commands and admin moderation (`help` lists everything). |
| **Chat** | One page for rooms and private messages (`pages/chat.php`). Rooms (announcement-only and admin-only ones too), @mentions, quotes, reactions, polls, who's online, "is typing", real-time through the hub. |
| **Private messages** | Between registered users, with blocking and optional end-to-end encryption; no admin access path in the API. |
| **Library** | EPUB and PDF reader for allowed accounts (MOBI, AZW3, FB2 and LIT uploads are converted to EPUB with Calibre's `ebook-convert`, see `EBOOK_CONVERT` in `.env.example`): covers, reading progress, bookmarks, highlights and notes, labels and shelves, search inside the book, text options, filters, 16 ways to sort, reading statistics, an editable page number in the top bar, multi-file upload, an optional "like a book" page turn. |
| **Class notes** | Shared notes per school class: admin-approved classes, invite codes, roles and permissions, a timetable read from a photo, resumable uploads, full-text search, a board, a calendar with tests, homework and oral-exam turns, reminders (in-site, Web Push and the Android app), flashcards, temporary share links, and study documents written by Google Gemini (lesson notes, handouts, summaries, quizzes judged by the server, custom quizzes, spaced review, mind maps), plus "ask your notes" and practice tests. The AI is used only for classes declared to be adults-only. An example class is open to everyone, read-only. |
| **Party games** | 36 games to play in the same room, with a phone each (a room with a 4-letter code) or, in many of them, one phone passed around: *Who's the spy?*, *Lupus* (werewolf), *Cucù*, *Botola* (an elimination quiz with 961 questions written for this site), *Never have I ever…*, *Most likely to…*, *Would you rather…?*, *Truth or dare*, *Bet buddy* (pretend chips), *Undercover*, *Find the liar*, *10 out of 10, but…*, *Cards Without Shame* (dark humour, cards written for this site), *The trial* (a ridiculous crime, a defence, a prosecution and a jury), *Same wavelength* (one clue, one needle on a scale between two opposites), *Who wrote it?* (answers with no name: who wrote which?), *Fake or fact*, *Chain story*, *Mime*, *Guess what*, *Forbidden word*, *The bomb*, *Codenames*, *Names, things, cities*, *Quiz live*, *Lesson bingo*, *Flags*, *Draw and guess*, *Liar's dice*, *Battleship*, *Table for two*, *Hide and seek in town* (outdoors, with the GPS) and Texas Hold'em poker with bots. The server holds the secrets, keeps the time and judges. Most of them speak five languages. `tv.html` shows a room on a television, and the admin has a LIVE view. Two tools for a group: a score keeper and a wheel of names. |
| **Solo games** | Card tables (Blackjack, a European Roulette with pretend chips, Solitaire, Spider, FreeCell), arcade (Tetris, Snake, 2048, Minesweeper, Simon, Memory, *Skill check*, *Defend the server*), boards against the computer (Italian draughts, Connect Four, Tic-tac-toe), *Sokoban*, Hangman, Conway's Game of Life, daily puzzles with a streak (word of the day, 5x5 crossword in Italian and English, nonogram, sudoku, chess problems from the Lichess CC0 database), things to learn (*Subnetting rush*, *Spot the bug*, *Phish or not?*, *Wikisprint* from one Wikipedia page to another, *Passport Control*), Node Breach, ARG Vault, and a long roguelike, *The Server Dungeon* (10 sectors, 50 floors, a daily challenge whose moves the server plays again; see `docs/ROGUELIKE.md`). Most are static pages that also work without internet and can be installed. Best results are kept on the account, merged with the phone's; some games have a Top 10 (`pages/classifiche.php`). Draughts, Connect Four, Tic-tac-toe and Memory can also be played **by turns** with a friend, days apart (`pages/partite.php`). |
| **Android app** | `pages/app.php`: a test version to download (not on the Play Store). It carries the games, so they work without internet, shows the site's notifications and updates itself with one button. Its source is a separate project. |
| **Tools** | `pages/strumenti.php`: 35 small tools, each also on its own page (`?tool=<id>`): grade average, timer, word counter, truth tables, equations, hidden data of files, PDF join and split, image compressor, file permissions, encoder, password generator, a self-destructing secret (encrypted in the browser, opens once), "how long to crack it?", JWT decoder, QR codes, typing-rhythm recognition, JSON, text compare, regex, number bases, dates, colours, units, cron explainer, nginx config generator, domain check, e-mail header analyser, your packet's journey, Linux commands by problem, business card maker. Next to them, three pages of their own: split the costs, find a day, send files to another device of yours. All but the domain check, the secret and the packet journey run only in the browser. |
| **Dialect dictionary** | `pages/dialetti.php`: words and sayings sent by the users, with audio. |
| **Temporary mail** | `pages/tempmail.php`: throwaway addresses on the site's domain for everybody, no account; a small proof of work against bots, messages shown as plain text. |
| **Hunter** | `pages/hunter.php`: the listings found by the owner's hardware-hunter script (read from a JSON file outside the web root), with saved and hidden lists per person; admin and accounts with `can_use_hunter`. |
| **Offline Wikipedia** | An optional copy of the Italian Wikipedia served by [Kiwix](https://www.kiwix.org) at `/wiki/`, with a front page (`pages/wikipedia.php`) that has a search box and the credit its licence (CC BY-SA 4.0) asks for. No ads, no tracking, nothing stored. See "Offline Wikipedia" below. |
| **Accounts and privacy** | Sign-in with a password or a passkey (TOTP two-factor for the admin), optional confirmed e-mail address with separate consent to news, download of all your data, account deletion, automatic data retention, a public profile (each person chooses what it shows) with achievements, a cookie banner that loads nothing from Google before consent. Public [privacy](public/pages/privacy.php) and [security](public/pages/sicurezza.php) pages, and a [status](public/pages/stato.php) page with the last 90 days. |
| **Admin** | People panel (search, permissions such as books, mail, mail to outside addresses, Hunter, CV; ban/timeout, supporter badge), mail on the site's own domain for the admin and allowed accounts (addresses made by the admin, a Gmail-like inbox; sending to other addresses and receiving from outside are off until configured) and a separate newsletter page, donors list and a "where the money goes" page, visit, bot and attack statistics, a printable CV page (`pages/resume.php`) for allowed accounts. |

<img src="docs/img/giochi.png" alt="Games page" width="640">

## Quick start

Requirements: PHP 8 with `pdo_sqlite`, `curl`, `zip`, `xml`, `fileinfo` (`mbstring` recommended); Node.js 22 or newer.

```bash
cp .env.example .env              # fill it in (every key is explained in the file)
php -S 127.0.0.1:8080 -t public   # the site: open http://127.0.0.1:8080
```

That is enough for the site: the database and the `data/` folder are created at the first request. The first account
is a normal one; an admin is an account with `is_admin = 1` in the `accounts` table.

Optional parts:

```bash
npm install                       # only needed for the Node process
npm start                         # chat hub + old control panel; refuses to start without SESSION_SECRET, ADMIN_PASSWORD, GUEST_PASSWORD
php bin/appunti-ai.php            # one run of the class-notes worker (reminders; the AI part needs GEMINI_API_KEY)
php bin/mail-worker.php           # one run of the e-mail queue (says so and sends nothing while MAIL_DRIVER is empty)
```

When testing the chat stream or anything concurrent, give the PHP server more workers:
`PHP_CLI_SERVER_WORKERS=4 php -S 127.0.0.1:8080 -t public`.

## Configuration

Everything is in `.env` (never committed); `.env.example` documents each key. The groups:

- **Node** (`SESSION_SECRET`, `ADMIN_PASSWORD`, `GUEST_PASSWORD`, plus `MC_DIR` and `WAKE_SCRIPT` for the old control panel): used only by `server.js`.
- **Proxy** (`TRUSTED_PROXIES` for PHP, `TRUST_PROXY` for Node): who may set `X-Forwarded-For`.
- **Site** (`SITE_URL`, `CONTACT_EMAIL`, `SUPPORT_EMAIL`, `COOKIE_SECURE`, `CSP_ENFORCE`, `STATUS_CHECKS`, `PIHOLE_*` for the status panel, `GEOIP_AUTO` for the statistics map, `NEWS_TOKEN` for the news board).
- **Chat hub** (`CHAT_HUB_SECRET`, `CHAT_STREAM_URL`, `PORT`, `BIND_HOST`).
- **Notifications** to the owner (`NTFY_TOPIC_URL`, `VISIT_*`).
- **Class-notes AI** (`GEMINI_*`, `WHISPER_*`, `DEMO_CLASS`).
- **E-mail** (`MAIL_*`, `MAIL_DOMAIN`, `MAIL_INBOUND_SECRET`, `TEMPMAIL` to switch temporary mail off; see `docs/POSTA.md`), **ads and donations** (`ADSENSE_*`, `DONATE_*`), **data retention** (`RETENTION_*_DAYS`).

Serve **only** `public/`. `data/` (SQLite database, sessions, books, class files, logs) lives outside it.

## Tests

```bash
npm test                          # needs only PHP and Node on the PATH, no npm install
node --test tests/chat.test.js    # one file
```

About 2,000 tests in 239 files (`node:test`). Each suite starts a throwaway copy of the site on a free port with an empty database, so
the real one is never touched. Before a commit: `npm test`, `php -l` on every PHP file touched and `node --check` on
every JS file touched. Every new endpoint or page gets a test.

## Where things live

```
public/               the web root (the only folder the web server serves)
  index.php           the home menu (and the 404 / scanner handler)
  desktop.php         the desktop
  pages/              pages: games, reader, class notes, account, privacy, security, admin panels
  api/                JSON endpoints and shared libraries
    helpers.php         env, client IP, JSON answers, CSRF/login/admin guards, security headers
    database.php        connection, session start, versioned migrations (schema v115)
    rate_limiter.php    SQLite-backed rate limits
  includes/           head.php (headers, version, visit log), ads.php, appunti-top.php, home-access.php (who sees the private home cards)
  js/ css/ assets/    scripts, styles, icons, self-hosted fonts
  errors/             static error pages
  .well-known/        security.txt
bin/                  command-line workers (class-notes AI, Whisper, e-mail queue, example class, attack log collector)
lib/                  code shared with the tests and the Node process
server.js             Node: chat hub (SSE) and the old control panel
tests/                automated tests
tools/                backup, generators (error pages, left-handed CSS, Botola questions, world map), asset stamps, news,
                      password/TOTP reset, roguelike balance bot, Whisper wrapper
docs/                 documentation
updatesite.sh         deploy script (run on the server)
data/                 (not in git) database, sessions, uploads, logs
```

## Contributing

- Keep changes small and separate; say what a commit does in its message.
- **State-changing endpoint:** call `requireCsrf()` (and `requireAdmin()` for admin ones), report errors with
  `failInternal()` (never the exception text), add `checkRateLimit()` if it can be abused, and write a test.
- **Database change:** a new `migrateVN()` in `public/api/database.php`, bump `DB_SCHEMA_VERSION`, call it from
  `runMigrations()`. No DDL on normal requests.
- **User text** goes into the page with `textContent`, never `innerHTML`.
- **Client IP:** only through `getClientIp()`.
- **New game on the Games page:** one entry in `public/includes/giochi-elenco.php`.
- **After changing a css or js file that a static page (`*.html`) loads:** `php tools/stamp-assets.php` (it renews the `?v=` that nginx caches for a year; the tests fail if it is stale).
- After changing `public/css/appunti.css` run `python3 tools/make-lefty-css.py`.
- The repository is public: no secrets, no personal data, never `.env` or `data/`.

More recipes are in section 10 of the documentation.

## Offline Wikipedia

Optional, and not part of the PHP code: the site only has the front page (`public/pages/wikipedia.php`, which names the
Kiwix "book" in `$ZIM`; Kiwix calls a book after its file, without `.zim`). The copy itself is a ZIM file from
[download.kiwix.org](https://download.kiwix.org/zim/wikipedia/) (Italian: `mini` 3 GB intro only, `nopic` 10 GB, `maxi` 30 GB with images)
served on localhost by the official image, with a URL prefix so its links stay under `/wiki`:

```bash
docker run -d --name kiwix --restart unless-stopped -p 127.0.0.1:8081:8080 -v /path/to/zim:/data:ro \
  ghcr.io/kiwix/kiwix-serve:latest --urlRootLocation /wiki wikipedia_it_all_maxi_2026-08.zim
```

nginx must send `/wiki/` to it with its own `location ^~ /wiki/ { proxy_pass http://127.0.0.1:8081; ... }`, placed **before** the
static-files rules (otherwise nginx answers 404 to every `.css`, `.js` and image under `/wiki/` itself and the pages show unstyled),
and it should hide `Set-Cookie` and add `X-Robots-Tag: noindex` (`robots.txt` already disallows `/wiki/`). Check the file's SHA-256
against the `.sha256` file next to it. The content is Wikipedia's, under CC BY-SA 4.0: keep the credit on the front page.

## Chat delivery

PHP always stores the messages. With `CHAT_HUB_SECRET` and `CHAT_STREAM_URL` set, PHP pushes new and deleted messages to
the Node hub (`/internal/chat/publish`, loopback + secret only) and each browser keeps one SSE connection to
`/api/chat/stream`, authenticated with a signed token valid for **60 seconds and one connection**. On failure the browser
falls back to `api/uplink_stream.php` and tries the hub again later. Both streams resume from the last event id. Proxy
only `/api/chat/stream` to Node, never `/internal/`.

## Security in short

Passwords stored only as hashes, login limits per address and per account, sessions re-checked against the database on
every action that needs a login and ended by the server after 30 days without use, CSRF tokens on state-changing requests, a Content-Security-Policy (report-only until `CSP_ENFORCE=true`),
SQLite-backed rate limits, user text rendered with `textContent` (AI-written Markdown too), uploads checked by content and
stored outside the web root, one-use chat stream tokens, Web Push only to the browsers' push services.

The plain-language version, with the honest limits, is the site's security page (`public/pages/sicurezza.php`);
the technical one is section 6 of the documentation. **Found a vulnerability?** See
[`public/.well-known/security.txt`](public/.well-known/security.txt): please report it privately first.

## Deploy

On the server: `sudo bash updatesite.sh` (pulls `main`, keeps local edits in a stash, updates dependencies, fixes the
permissions of `data/`, runs the migrations as the PHP user, bumps the version used for cache-busting). `.env` must
already exist there. The full checklist is [`docs/DEPLOY.md`](docs/DEPLOY.md).
