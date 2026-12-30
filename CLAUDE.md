# CLAUDE.md · ai-news (ai.senel.tr)

Read this first when you pick up work on this repo after a context loss (it holds the hard rules), then `docs/HANDOFF.md` and the files it lists in its read order. Taking over the whole system (map, who writes which table, scheduled jobs, health checks): `docs/HANDOFF.md`. Scheduled jobs and the Claude routines' IDs and prompts: `docs/ROUTINES.md`. Deploy, rollback, migrations, secrets: `docs/DEPLOY.md`. Current state and history: `docs/STATE.md`. Writing rules for the news routine: `docs/EDITORIAL.md`. Daily and weekly summaries: `docs/DAILY.md`, `docs/WEEKLY.md`. Notifications: `docs/PUSH.md`. Interest profiles: `docs/PROFILES.md`.

## Hard rules

- **Free tier only.** No paid plan, no payment method, no R2, no Workers AI, no Vectorize. Anything that would need a card is out of scope.
- **One story, two readers.** Every article opens in plain language and ends with a deeper section for engineers under the fixed heading `## Derinlemesine` / `## In depth` / `## Im Detail` (rendered as a panel by `md()` in render.js). Details in EDITORIAL.md, "Article structure".
- **No copied text or images.** Articles are written in our own words from first-party sources; figures only when the licence allows reuse (see EDITORIAL.md).
- **No secrets in the repo.** IDs and the public Web Analytics token below are not secrets. API tokens never go in files.
- **Accessibility:** WCAG 2.1 AA. axe must report 0 violations on every page type before a deploy; keep text contrast >= 4.5:1 on the glass surfaces.
- **Per-reader features cost nothing on the server (owner's rule, 2026-12-18).** Personalization (interest profiles, tab order, favorites, read marks, the notification inbox) lives in the reader's browser. Every reader gets the same cached HTML; the page carries the data (e.g. `data-aud` on slides) and `public/app.js` reorders on the device. Never add a cookie, query string, `Vary` header, API call or D1 lookup per reader or per profile, and never split the cache key by profile. A change of profile makes zero requests. If a feature cannot work this way, ask the owner first. Details: docs/PROFILES.md "The cost rule". One agreed exception (owner, 2026-12-30): devices that follow a story read the shared, edge-cached `/api/developments?lang=` list at most every 30 minutes (docs/FOLLOW.md); never put anything about the reader in that request.
- **Costs must not grow with the archive (owner's rule, 2026-12-30).** Every query reads a bounded window on an index (by date, or `LIMIT` on a range) or a small table; anything that would count or scan all articles is a site_cache snapshot recomputed only when stories are added. Each list has a hard limit (docs/FOLLOW.md, docs/UPCOMING.md, "Caching and limits" below). Measure rows read on a large copy before shipping a new query (docs/STATE.md 2026-12-30 shows how).
- **Handover after every feature (owner's standing rule, 2026-12-18).** When a feature or change is finished, before calling it done: update the handover docs in this repo (this file, docs/HANDOFF.md, docs/STATE.md, and whichever of EDITORIAL, DAILY, WEEKLY, ROUTINES, PUSH, PROFILES, DEPLOY it touches: schema, routes, rules the routines must follow, setup steps, applied migrations, current versions). Then run a handover test: a fresh agent that reads only the repo must be able to explain how to run the routines, deploy, roll back and find the schema for the new feature; fix every gap it finds and commit. If a routine prompt would need changing, tell the owner (routines are changed only with their yes).
- **No trackers.** Only Cloudflare Web Analytics (cookieless) and our own cookieless daily unique-device counter (`src/stats.js`, see docs/STATS.md; no raw IP stored, ids deleted after their day). Share buttons are plain links; no third-party scripts.

## Architecture

One Cloudflare Worker (`src/worker.js`) renders every page on the server, plus static assets from `public/` (served before the Worker, they do not count as Worker requests), plus one D1 database.

| Path | Role |
|---|---|
| `src/worker.js` | routing, pages, sitemaps, RSS, JSON API, caching, cron entry |
| `src/render.js` | HTML layout (SEO head, header, bottom tab bar, player bar, install banner and guide sheet), brand logo SVG, cards, slider, markdown, share block, search form |
| `src/i18n.js` | `LANGS` (tr, en, de), UI strings `T`, `ABOUT`, localized slugs `SLUGS` |
| `src/search.js` | FTS5 query builder, highlighting |
| `src/feeds.js` | official RSS/Atom feeds polled by the cron into `feed_items` |
| `src/ratings.js` | LMArena leaderboard (HF dataset, CC BY 4.0) into `ratings`, ratings page |
| `src/daily.js`, `src/weekly.js` | daily summary and weekly digest pages (day/week strips, weekly profile switcher markup) |
| `src/push.js` | notification sending rules (`pick()`), FCM topics, `/api/push` |
| `src/profiles.js` | interest profile keys and `audienceOf()` (tag fallback when `articles.audience` is NULL) |
| `src/stats.js` | cookieless daily unique-device counter and its rollup |
| `src/extras.js` | `/api/developments`, `/api/match`, upcoming dates page and .ics files, owner's system status `/stats/sistem` (2026-12-30) |
| `src/snap.js` | site_cache snapshots (one-row reads for results that would scan) |
| `src/glossary.js`, `src/releases.js`, `src/pronounce.js` | glossary page and term links, model releases page, read-aloud pronunciation |
| `src/cover.js`, `src/logo.js`, `src/splash.js` | generated SVG covers, company logos, iOS splash list |
| `public/prefs.js` | runs before paint: text size, zoom, tab order (from `tabs-v1` or the interest profile) |
| `public/app.js` | read-aloud player (Web Speech API, close button, iOS watchdog, screen wake lock and resume after screen lock, HANDOFF "Read aloud"), slider, language menu, share, service worker registration, install-as-app flow, back button in the installed app, settings sheet, interest profiles (`window.aiProfile`), weekly switcher, notification inbox, favorites, following stories and "new since your last visit" (docs/FOLLOW.md) |
| `public/sw.js` | PWA service worker (offline page, visited pages, images). Bump `VERSION` and the `?v=` of CSS/JS together |
| `migrations/` | D1 schema, applied in order |
| `docs/EDITORIAL.md` | rules the daily Claude routine follows when writing articles |

### Bindings and IDs (not secrets)

- Account `79e99b4e97555f88f9e93c353e1d0ff9`, zone `senel.tr` `d3e84800be386b7486b9ddd1598f1cb1`, custom domain `ai.senel.tr`, `workers_dev: false`.
- Worker `ai-news`; D1 binding `DB` -> database `ai-news` `b3185182-2b91-4e23-be59-7456c47f1e1d`; assets binding `ASSETS`.
- Vars: `SITE_NAME` "AI Haber", `SITE_URL` "https://ai.senel.tr", `CF_BEACON_TOKEN` = `360921bfc1534003ba675ee896c904fa` (the beacon token, public by design). The Web Analytics site `ai.senel.tr` also has a separate site tag `28c3281c183045bda067ec8eb232d172`, used only by the analytics API; it is not the token.
- Cron `*/15 * * * *`: every run does the small steps (stats rollup, org-tag linking, push) and then one heavy job (feeds, or the ratings refresh when 12 h old) to stay inside 10 ms CPU. Details: docs/ROUTINES.md.

### Schema (D1)

`stories` · `articles` (slug, story_id, kind, is_development, primary_url UNIQUE, published_at, featured_until, featured_rank = importance 0-100 that also fills the home slider, push_alert, audience, format 'news'|'reaction') · `article_i18n` (article_id, lang, title, summary, body; PK article_id+lang) · `tags` (slug, name_tr, name_en, name_de, hue, kind 'topic'|'org', mark, logo, match; org tags = companies and labs, see EDITORIAL.md "Company and lab tags") · `article_tags` · `sources` (url, title, publisher, kind, role NULL|'press'|'community' for reaction pieces, lang) · `media` + `article_images` (figures with alt/caption per language, credit, licence) · `ratings` · `feed_items` + `feed_state` (breaking-news inbox) · `search_fts` (FTS5, filled by triggers on `article_i18n`) · `weekly_digests` + `weekly_digest_i18n` + `weekly_digest_items` + `weekly_digest_item_i18n` + `weekly_digest_profiles` (weekly digest and its per-profile summaries, see docs/WEEKLY.md) · `daily_digests` + `daily_digest_i18n` (with the `speech` script) + `daily_digest_items` + `daily_digest_item_i18n` (daily summary, see docs/DAILY.md) · `pronunciations` (read-aloud spoken forms, extends src/pronounce.js) · `glossary` + `glossary_i18n` (term explanations, linked into story bodies at render time) · `model_releases` + `model_release_i18n` (model timeline) · `push_subs` + `push_log` (notifications, docs/PUSH.md) · `stat_*` (cookieless counter, docs/STATS.md) · `site_cache` (snapshots, src/snap.js, 0017) · `events` + `event_i18n` (upcoming dates, 0018, docs/UPCOMING.md). `daily_digests.push` and `articles.push_alert` come from migration 0014, `articles.audience` and `weekly_digest_profiles` from 0015, `articles.format` and `sources.role` from 0016 (reaction pieces, EDITORIAL.md "Reaction pieces"). The routine adds glossary terms and model launches as it writes stories: see EDITORIAL.md "Glossary" and "Model timeline".

### Routes

- `/` -> 302 to `/tr/`, `/en/` or `/de/` by Accept-Language.
- `/{lang}/` home (featured slider, up to 10, + latest), `/{lang}/tag/{slug}` (topic or company), `/{lang}/a/{slug}` article, `/{lang}/firmalar|companies|firmen` companies and labs page (last chip of the tag bar).
- Localized slugs (`SLUGS` in i18n.js): about `hakkinda|about|ueber`, ratings `siralama|ratings|rangliste`, developers `yazilimcilar|developers|entwickler` (tag `developer`), health `saglik|health|gesundheit` (tag `health`; both tag sections come from `SECTION_TAGS` in worker.js), search `ara|search|suche`, glossary `terimler|glossary|glossar` (`src/glossary.js`), model releases `model-cikislari|model-releases|modellstarts` (`src/releases.js`, SLUGS key `timeline`, label key `releases`; old slugs in `OLD_SLUGS` 301). Another language's slug 301s to this language's. Note: `t.timeline` is the article's "developments in this story" heading, not the releases page.
- Privacy page `gizlilik|privacy|datenschutz` (PRIVACY in i18n.js): keep it true when anything stored or sent changes. Google Analytics (G-RJM7HB46X4): in consent countries (CONSENT_CC in worker.js: the 27 EU countries AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE, plus IS LI NO, GB, CH, TR per the KVKK cookie guide; unknown `XX` and Tor `T1` count as consent countries. EU territories with their own codes (e.g. RE, GP, AX) and JE, GG, IM are not in the list yet; adding them is a one-line change, the owner decides) it loads only after the cookie banner's Accept; elsewhere it is on by default (`consent-ga`=`auto`, decided via `/api/geo`, which reads request.cf.country and stores nothing; pages are edge-cached so this can't be in HTML). Toggle in Settings everywhere; the cookieless counter always runs. Installed app: one-time notification question `.push-ask` (localStorage `push-asked`), shown only after the consent event `consent-done`, never on top of the cookie banner.
- Notifications: see docs/PUSH.md (FCM, `/api/push`, `push_subs`, cron `runPush`, secret `FCM_SA`, sending rules, on-device inbox). Push alerts: decision tree in docs/EDITORIAL.md "Push alerts"; featuring alone sends nothing.
- Daily summary: `/{lang}/gunun-ozeti|daily-brief|tagesueberblick/` archive and `/YYYY-MM-DD` pages (`src/daily.js`, docs/DAILY.md), with a day strip at the top. Notification inbox: `/{lang}/bildirimler|notifications|mitteilungen` (filled in the browser from IndexedDB, docs/PUSH.md).
- Interest profiles: first-run sheet in the installed app, a dismissible strip above the slider on the website, Settings › İlgi alanları; stored as localStorage `profile-v1`, never sent. They reorder the featured slider (the day's 1-2 biggest stories stay first), set the default tab order and pick the weekly digest's "Kimin için özet?" view. docs/PROFILES.md.
- Read marks: app.js keeps the slugs of opened stories in localStorage `read-v1` (max 400, never sent anywhere) and dims those cards. Term bubbles and the timeline filter are also app.js.
- Weekly digest: `/{lang}/haftanin-ozeti|week-in-review|wochenrueckblick/` archive (12 per page) and `/{lang}/.../YYYY-wNN` digest (`src/weekly.js`). Latest digest: a compact tile in the home summary row next to the daily tile (`summaryRow` in src/worker.js), with a "Yeni" badge for 7 days after publishing; first chip of the tag bar on every listing except the home page; footer link. (The old dismissible `.wk-note` notice is no longer rendered.)
- `/{lang}/rss.xml`, `/sitemap.xml` (index) + `/sitemap-{lang}.xml` and `/sitemap-{lang}-N.xml` (2000 URLs each), `/robots.txt`, `/manifest.webmanifest`, `/offline`.
- `/cover/{id}.svg` generated covers, `/media/{id}` licensed figures.
- API: `/api/articles?lang=&tag=&limit=`, `/api/search?q=&lang=&tag=`, `/api/recent?days=30` (dedup feed for the routine, no-store, at most 600), `/api/match?q=` (archive check for the routine, EDITORIAL.md step 2), `/api/developments?lang=` (shared list for following, docs/FOLLOW.md).
- Upcoming dates: `/{lang}/yaklasanlar|upcoming|termine` and `/ics/{lang}/{id}.ics` (src/extras.js, docs/UPCOMING.md). Owner pages: `/stats`, `/stats/sistem` (system status, docs/STATS.md).

### Adding a language

Add it to `LANGS`/`LANG_META`, add blocks to `T`, `ABOUT` and `SLUGS`, add `tags.name_<lang>` and `article_images.alt_<lang>/caption_<lang>` in a migration, and tell the routine in EDITORIAL.md. hreflang, sitemaps and the switcher follow `LANGS` automatically.

## Search

SQLite FTS5 in D1 (`migrations/0004_search.sql`): `unicode61 remove_diacritics 2` plus ı/İ->i and ß->ss folding, so "guvenlik" finds "güvenlik" and "prufer" finds "Prüfer". Each word is a prefix term, ANDed, falling back to OR when nothing matches; ranked with BM25 (title 8, summary 3, body 1). Triggers on `article_i18n` keep the index in sync; never write `search_fts` directly. "Related" on article pages is by shared tags, excluding the same story.

Semantic search was **not** built: Workers AI gives 10,000 Neurons/day free (requests fail above it on the free plan) and Vectorize free is 30M queried + 5M stored vector dimensions per month/account. With bge-m3 (1024 dims) that is about 4,880 stored vectors and about 29k queries a month. Public search traffic is unbounded, so it would fail at random under load and storage fills in under a year.

## Caching and limits

`fetch()` caches every 200 GET in `caches.default` (per Cloudflare data centre) using `s-maxage`; browsers get `max-age` of at most 60 s (`/api/developments` and `/api/match` send their own, 300 s and 60 s; .ics files 3600 s). TTLs (`TTL` in worker.js): lists 300 s, articles 10800 s, search 60 s (empty search page 3600 s), about 86400 s, ratings 1800 s, sitemaps 21600 s (6 h), RSS 600 s. `/api/recent` is `no-store`. A routine insert shows up in lists within about 5 minutes; nothing needs purging. The cache key carries the deploy's version id (`__v=` from the `CF_VERSION_METADATA` binding, `version_metadata` in wrangler.jsonc), so every deploy starts with a fresh HTML cache; without it, pages rendered before a deploy kept old markup for up to 30 minutes (this hid the tab bar on the ratings page on Dec 16).  All list queries use an index and `LIMIT`.

Since 2026-12-28 (the day the D1 read limit ran out; docs/STATE.md):
- Page cache keys (`cacheUrl`) keep only `page`, `before`, `after`, `q`, `tag` on `/<lang>/...` paths, so tracking parameters from link previews share one entry.
- Results that scan many rows are snapshots in D1 table `site_cache` (src/snap.js, one row read each): `tags:popular`, `tags:org`, `rel:<article id>`, `terms:<lang>`, `pron`. Never add a per-request query that counts or scans across all articles or tags; make it a snapshot.
- The cron (`cronSnapshots`) links company tags and marks shared snapshots old only when `MAX(articles.created_at)` changed, or every 6 h. A story written by the routine shows in the tag bars within 15 minutes.
- Bounded windows (2026-12-30): related stories only from the last 365 days, popular tags 180 days, company tags 365 days (all as `x.article_id >= '<date>'` on `idx_article_tags_tag_article`; article ids start with the date); tag snapshots live 12 h; the sitemap index count and the sitemap tag list are snapshots; sitemaps are edge-cached 6 h. `/api/developments` uses `INDEXED BY idx_articles_created` and `/api/recent` names every status, because without that the planner read the whole table (measured on a 10,000-article copy).
- Every HTML page is also kept 7 days in a version-less stale cache entry. If a page cannot be built (D1 error), that copy is served; otherwise public/unavailable.html with 503.

Scale (built for 10,000+ articles): nothing ever loads all articles.
- Lists (home, tags, developers) use keyset pagination: `?before=<published_at>~<id>` for older, `?after=` for newer, ordered `published_at DESC, id DESC` on `idx_articles_pub_id`. Each page reads about 20 rows however deep it is. Old `?page=N` links still work up to 10 and 301 to the list beyond that. Deep pages are `noindex` with the list as canonical; articles are found through the sitemap.
- `idx_article_tags_tag_article` serves tag lists.
- Sitemaps are split per language into 2000 URLs per file (`sitemap-tr.xml`, `sitemap-tr-2.xml`, ...); the index lists them from a count.
- Search pages stop at page 20, `/api/recent` at 600 rows, `/api/match` at 8 results, the weekly archive at page 50.

Free limits in the order they would bite:
1. **Workers: 100,000 requests/day** (resets 00:00 UTC). Static assets in `public/` do not count; cache hits still do. One page view costs more than one request: the page itself, `POST /api/hit` (counter), `/api/geo` on the first visit, one `/cover/<id>.svg` per card or slide shown, and up to 16 `/logo/<slug>` on the home page. Plan for about 5-20 Worker requests per page view, so roughly 5,000-20,000 page views a day before the limit. Over the limit, requests get an error page until the reset; nothing is charged.
2. **D1: 5M rows read/day, 100k rows written/day.** Caching keeps reads low; one uncached home or article render reads a few hundred rows at most (before 2026-12-28 an article render read about 1,500 and the limit ran out with about 3,000 renders a day, mostly bots). Writes: the visitor counter writes 2-3 rows (plus index rows) per page view, so writes reach the limit at about 30,000-50,000 page views a day, close behind requests.
3. **D1 storage 500 MB per database.** About 10 KB per article in three languages, so roughly 50,000 articles. Figures (`media`, base64 up to 1 MB) use it fastest.
4. 10 ms CPU per request: keep pages small; the cron does only one heavy job per run.

How to watch: Cloudflare dashboard -> Workers & Pages -> `ai-news` -> Metrics (requests, errors, CPU); Storage & Databases -> D1 -> `ai-news` -> Metrics (rows read/written, size); Analytics & Logs -> Web Analytics -> `ai.senel.tr` (visits, page views, Core Web Vitals). Daily unique devices: https://ai.senel.tr/stats (owner page, unlisted). `?sayma` on any page excludes that browser from the counter. The Worker has observability logs on. There is no automatic alert before a limit is hit; check the dashboard when traffic grows. If requests get close, move covers to static files first (they are the biggest share).

## UI rules (Dec 16)

- Tabs (`TABS` in render.js, same list in public/prefs.js): news, dev, ratings, favs, health, timeline ("Model çıkışları"), orgs, daily, weekly, glossary. The default order comes from the reader's interest profile when they chose one (`PROF_TABS` in prefs.js); a hand-made order (`tabs-v1`) always wins. Phones (<= 760px): bottom bar shows the first four plus "Daha fazla" (`.tab-more` opens `#more-sheet` with the rest); header shows brand, search icon, install, settings. 761-1099px: header nav shows the first four, >= 1100px the first six; the rest sit in the header's "Daha fazla" menu (`.more-menu`). The reader reorders tabs in Settings > Sekmeleri düzenle (localStorage `tabs-v1`); prefs.js turns the order into CSS `order`/`display:none` rules inserted with CSSOM into the empty `<style id="tabs-css">` (its empty-text hash is in the CSP style-src; setting textContent would be blocked). Without JS, styles.css `html:not(.tabs-ok)` nth-child rules give the default. "Hakkında" and "Gizlilik" live in the footer and in Settings.
- Settings sheet: iOS-style grouped rows with coloured icon tiles; sub-pages (language, text size, tab order) open in the same sheet with a back button (`.set-pane[data-pane]`, app.js `show()`). Keep the switch ids `#set-zoom-in`, `#set-push-in`, `#set-ga-in`.
- Every visible string comes from `T[lang]` in `src/i18n.js`, the brand too (`siteName`: AI Haber / AI News / KI-News). `env.SITE_NAME` is no longer used for display. Each language has its own manifest (`manifest.webmanifest` tr, `manifest-en`, `manifest-de`).
- Install: `beforeinstallprompt` one-tap install on Chromium; iOS and other Android browsers get a steps sheet (`<dialog>`). Hidden in standalone mode. The banner (phones only) is dismissed for 30 days via localStorage key `install-dismissed`.
- Installed app has no browser back button, so a back button shows in the header on pages below a tab root (`body[data-root]`).
- Logo: spark + signal arcs, drawn inline (`LOGO` in render.js) and in `public/favicon.svg`; PNG icons and `public/og.png` are rendered from those SVGs (sharp). When you change asset files, bump `?v=` in render.js/sw.js and the sw `VERSION`.
- Touch targets >= 44px, safe-area insets on fixed bars, focus ring on every control.
- Apple HIG review (Dec 16): the install banner waits for a second visit or a long scroll and never shows over the player; the player shows the article title; one label per section everywhere (Yazılımcı / Developers / Entwickler, Sıralama / Ratings / Rangliste); section headings in sentence case; the language menu ticks the current language and keeps the search query; ratings show the top 10 with a "show all" button and hide votes/license columns under 600px.
- iOS install: a web page cannot open Safari's own Share menu (`navigator.share` opens a different sheet without "Add to Home Screen"; tested on an iPhone Dec 16), so the install button only opens the steps sheet. On iPhone the card sits at the top and an arrow points down to Safari's bottom bar (with a hint to tap ••• first); on iPad the arrow points to the top right. Preview the layout in any browser with `?ios-guide=phone` or `?ios-guide=pad`. Current asset and service-worker versions: docs/STATE.md "Current values".
- Page transitions: on a same-origin link tap (tab bar too) or the search form, `app.js` shows `.nav-veil` (screen blurs, a spinner and 'loading' text in a glass box), waits two frames so iOS Safari paints it, then navigates with `location.assign`. `pageshow` hides it (bfcache / swipe back); a 15 s safety timer gives the page back. A polite status line announces it and `main` gets `aria-busy`. Reduce Motion: no spin, a slow pulse. Reduce Transparency: no blur. Add `data-no-veil` to a link to skip it.
- Splash: Android builds it from the manifest (`background_color`/`theme_color` #0a0c11 and the 512 icon). iOS uses one unconditional `apple-touch-startup-image` link to `public/splash/v3/1290x2796.jpg` (`src/splash.js`; sized media-query links did not show on a real iPhone, STATE 2026-12-17). The JPG comes from `python3 scripts/splash.py` (Pillow + Inter). A changed image needs a new folder name (v4) so iOS fetches it again, and only shows after the app is removed and re-added. The inline `#boot` screen covers the cold start.
- i18n: `back` is the 404 link text, `backBtn` the header back button. Keys must stay unique per language (esbuild warns on duplicates).

## Deploy

Full runbook, rollback and the list of applied migrations: `docs/DEPLOY.md`. In short:

- Route A (owner's machine): `npx wrangler deploy`. **Never** `wrangler d1 migrations apply ai-news --remote`: the migrations were applied through the API, D1 has no `d1_migrations` table, and wrangler would rerun them all. Apply a new file with `wrangler d1 execute ai-news --remote --file ...`.
- Route B (Claude session, how it has been done so far): `bash scripts/build_deploy.sh < /dev/null`, then run `scripts/cf_deploy.js` with the Cloudflare connector's `execute` tool. Assets must be uploaded with their content type (the site rendered unstyled twice without it).
- After every deploy: open `/styles.css?v=N` in a browser and confirm it shows as text; check home, an article, search, `/de/`; confirm one cron schedule.
- Secrets (`FCM_SA`) are set by the owner, never committed. An API upload must send `keep_bindings: ['secret_text']` or the secret is dropped.

## Local dev and checks

```bash
npx wrangler d1 migrations apply ai-news --local   # local only; see docs/DEPLOY.md for remote
python3 scripts/json_to_sql.py data/seed-2026-12-16.json > /tmp/seed.sql && npx wrangler d1 execute ai-news --local --file /tmp/seed.sql
npx wrangler d1 execute ai-news --local --file data/backfill-de.sql
npx wrangler dev --local
```

Local wrangler dev also caches responses; add a dummy query string when retesting a page. Run axe on every page type and check contrast before deploying: `npm install`, then with `wrangler dev` running, `node scripts/axe_check.mjs` (pages and port in the script). `package.json` pins wrangler, jsdom and axe-core.
