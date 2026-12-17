# CLAUDE.md · ai-news (ai.senel.tr)

Read this first when you pick up work on this repo after a context loss. Current state and history: `docs/STATE.md`. Writing rules for the news routine: `docs/EDITORIAL.md`.

## Hard rules

- **Free tier only.** No paid plan, no payment method, no R2, no Workers AI, no Vectorize. Anything that would need a card is out of scope.
- **One story, two readers.** Every article opens in plain language and ends with a deeper section for engineers under the fixed heading `## Derinlemesine` / `## In depth` / `## Im Detail` (rendered as a panel by `md()` in render.js). Details in EDITORIAL.md, "Article structure".
- **No copied text or images.** Articles are written in our own words from first-party sources; figures only when the licence allows reuse (see EDITORIAL.md).
- **No secrets in the repo.** IDs and the public Web Analytics token below are not secrets. API tokens never go in files.
- **Accessibility:** WCAG 2.1 AA. axe must report 0 violations on every page type before a deploy; keep text contrast >= 4.5:1 on the glass surfaces.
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
| `public/app.js` | read-aloud player (Web Speech API, close button, iOS watchdog), slider, language menu, share, service worker registration, install-as-app flow, back button in the installed app |
| `public/sw.js` | PWA service worker (offline page, visited pages, images). Bump `VERSION` and the `?v=` of CSS/JS together |
| `migrations/` | D1 schema, applied in order |
| `docs/EDITORIAL.md` | rules the daily Claude routine follows when writing articles |

### Bindings and IDs (not secrets)

- Account `79e99b4e97555f88f9e93c353e1d0ff9`, zone `senel.tr` `d3e84800be386b7486b9ddd1598f1cb1`, custom domain `ai.senel.tr`, `workers_dev: false`.
- Worker `ai-news`; D1 binding `DB` -> database `ai-news` `b3185182-2b91-4e23-be59-7456c47f1e1d`; assets binding `ASSETS`.
- Vars: `SITE_NAME` "AI Haber", `SITE_URL` "https://ai.senel.tr", `CF_BEACON_TOKEN` (Web Analytics site `ai.senel.tr`, tag `28c3281c183045bda067ec8eb232d172`; the token is public by design).
- Cron `*/15 * * * *`: one job per run (feeds, or the ratings refresh when 12 h old) to stay inside 10 ms CPU.

### Schema (D1)

`stories` · `articles` (slug, story_id, kind, is_development, primary_url UNIQUE, published_at, featured_until, featured_rank) · `article_i18n` (article_id, lang, title, summary, body; PK article_id+lang) · `tags` (slug, name_tr, name_en, name_de, hue, kind 'topic'|'org', mark, logo, match; org tags = companies and labs, see EDITORIAL.md "Company and lab tags") · `article_tags` · `sources` (url, title, publisher, kind, lang) · `media` + `article_images` (figures with alt/caption per language, credit, licence) · `ratings` · `feed_items` + `feed_state` (breaking-news inbox) · `search_fts` (FTS5, filled by triggers on `article_i18n`) · `weekly_digests` + `weekly_digest_i18n` + `weekly_digest_items` + `weekly_digest_item_i18n` (weekly digest, see docs/WEEKLY.md) · `glossary` + `glossary_i18n` (term explanations, linked into story bodies at render time) · `model_releases` + `model_release_i18n` (model timeline). The routine adds glossary terms and model launches as it writes stories: see EDITORIAL.md "Glossary" and "Model timeline".

### Routes

- `/` -> 302 to `/tr/`, `/en/` or `/de/` by Accept-Language.
- `/{lang}/` home (featured slider, up to 10, + latest), `/{lang}/tag/{slug}` (topic or company), `/{lang}/a/{slug}` article, `/{lang}/firmalar|companies|firmen` companies and labs page (last chip of the tag bar).
- Localized slugs (`SLUGS` in i18n.js): about `hakkinda|about|ueber`, ratings `siralama|ratings|rangliste`, developers `yazilimcilar|developers|entwickler` (tag `developer`), search `ara|search|suche`, glossary `terimler|glossary|glossar` (`src/glossary.js`), model releases `model-cikislari|model-releases|modellstarts` (`src/releases.js`, SLUGS key `timeline`, label key `releases`; old slugs in `OLD_SLUGS` 301). Another language's slug 301s to this language's. Note: `t.timeline` is the article's "developments in this story" heading, not the releases page.
- Privacy page `gizlilik|privacy|datenschutz` (PRIVACY in i18n.js): keep it true when anything stored or sent changes. Google Analytics (G-RJM7HB46X4): in consent countries (CONSENT_CC in worker.js: EU/EEA, UK, CH, TR per KVKK cookie guide; unknown country counts as consent) it loads only after the cookie banner's Accept; elsewhere it is on by default (`consent-ga`=`auto`, decided via `/api/geo`, which reads request.cf.country and stores nothing; pages are edge-cached so this can't be in HTML). Toggle in Settings everywhere; the cookieless counter always runs. Installed app: one-time notification question `.push-ask` (localStorage `push-asked`), shown only after the consent event `consent-done`, never on top of the cookie banner.
- Notifications: see docs/PUSH.md (FCM, `/api/push`, `push_subs`, cron `runPush`, secret `FCM_SA`).
- Read marks: app.js keeps the slugs of opened stories in localStorage `read-v1` (max 400, never sent anywhere) and dims those cards. Term bubbles and the timeline filter are also app.js.
- Weekly digest: `/{lang}/haftanin-ozeti|week-in-review|wochenrueckblick/` archive (12 per page) and `/{lang}/.../YYYY-wNN` digest (`src/weekly.js`). Latest digest: a slim notice above the home tag bar for 7 days after publishing, rendered `hidden` and shown by app.js unless the reader closed that week's notice (localStorage `wk-note-closed` = digest id; CSP allows no inline script); always the first chip of the tag bar; footer link.
- `/{lang}/rss.xml`, `/sitemap.xml` (index) + `/sitemap-{lang}.xml` and `/sitemap-{lang}-N.xml` (2000 URLs each), `/robots.txt`, `/manifest.webmanifest`, `/offline`.
- `/cover/{id}.svg` generated covers, `/media/{id}` licensed figures.
- API: `/api/articles?lang=&tag=&limit=`, `/api/search?q=&lang=&tag=`, `/api/recent?days=30` (dedup feed for the routine, no-store).

### Adding a language

Add it to `LANGS`/`LANG_META`, add blocks to `T`, `ABOUT` and `SLUGS`, add `tags.name_<lang>` and `article_images.alt_<lang>/caption_<lang>` in a migration, and tell the routine in EDITORIAL.md. hreflang, sitemaps and the switcher follow `LANGS` automatically.

## Search

SQLite FTS5 in D1 (`migrations/0004_search.sql`): `unicode61 remove_diacritics 2` plus ı/İ->i and ß->ss folding, so "guvenlik" finds "güvenlik" and "prufer" finds "Prüfer". Each word is a prefix term, ANDed, falling back to OR when nothing matches; ranked with BM25 (title 8, summary 3, body 1). Triggers on `article_i18n` keep the index in sync; never write `search_fts` directly. "Related" on article pages is by shared tags, excluding the same story.

Semantic search was **not** built: Workers AI gives 10,000 Neurons/day free (requests fail above it on the free plan) and Vectorize free is 30M queried + 5M stored vector dimensions per month/account. With bge-m3 (1024 dims) that is about 4,880 stored vectors and about 29k queries a month. Public search traffic is unbounded, so it would fail at random under load and storage fills in under a year.

## Caching and limits

`fetch()` caches every 200 GET in `caches.default` (per Cloudflare data centre) using `s-maxage`; browsers get `max-age` of at most 60 s. TTLs (`TTL` in worker.js): lists 300 s, articles 1800 s, search 60 s (empty search page 3600 s), about 86400 s, ratings 1800 s, sitemaps 3600 s, RSS 600 s. `/api/recent` is `no-store`. A routine insert shows up in lists within about 5 minutes; nothing needs purging. The cache key carries the deploy's version id (`__v=` from the `CF_VERSION_METADATA` binding, `version_metadata` in wrangler.jsonc), so every deploy starts with a fresh HTML cache; without it, pages rendered before a deploy kept old markup for up to 30 minutes (this hid the tab bar on the ratings page on Dec 16). All list queries use an index and `LIMIT`.

Scale (built for 10,000+ articles): nothing ever loads all articles.
- Lists (home, tags, developers) use keyset pagination: `?before=<published_at>~<id>` for older, `?after=` for newer, ordered `published_at DESC, id DESC` on `idx_articles_pub_id`. Each page reads about 20 rows however deep it is. Old `?page=N` links still work up to 10 and 301 to the list beyond that. Deep pages are `noindex` with the list as canonical; articles are found through the sitemap.
- `idx_article_tags_tag_article` serves tag lists.
- Sitemaps are split per language into 2000 URLs per file (`sitemap-tr.xml`, `sitemap-tr-2.xml`, ...); the index lists them from a count.
- Search pages stop at page 20, `/api/recent` at 400 rows, the weekly archive at page 50.

Free limits in the order they would bite:
1. **Workers: 100,000 requests/day** (resets 00:00 UTC). Static assets do not count; cache hits still do. About 3M page views/month. Over the limit, requests get an error page until the reset; nothing is charged.
2. **D1: 5M rows read/day, 100k rows written/day.** Caching keeps reads low; one uncached home render reads a few hundred rows at most.
3. **D1 storage 500 MB per database.** About 10 KB per article in three languages, so roughly 50,000 articles. Figures (`media`, base64 up to 1 MB) use it fastest.
4. 10 ms CPU per request: keep pages small; the cron does one job per run.

How to watch: Cloudflare dashboard -> Workers & Pages -> `ai-news` -> Metrics (requests, errors, CPU); Storage & Databases -> D1 -> `ai-news` -> Metrics (rows read/written, size); Analytics & Logs -> Web Analytics -> `ai.senel.tr` (visits, page views, Core Web Vitals). Daily unique devices: https://ai.senel.tr/stats (owner page, unlisted). `?sayma` on any page excludes that browser from the counter. The Worker has observability logs on.

## UI rules (Dec 16)

- Tabs (`TABS` in render.js, same list in public/prefs.js): news, dev, ratings, favs, timeline ("Model çıkışları"), orgs, weekly, glossary. Phones (<= 760px): bottom bar shows the first four plus "Daha fazla" (`.tab-more` opens `#more-sheet` with the rest); header shows brand, search icon, install, settings. 761-1099px: header nav shows the first four, >= 1100px the first six; the rest sit in the header's "Daha fazla" menu (`.more-menu`). The reader reorders tabs in Settings > Sekmeleri düzenle (localStorage `tabs-v1`); prefs.js turns the order into CSS `order`/`display:none` rules inserted with CSSOM into the empty `<style id="tabs-css">` (its empty-text hash is in the CSP style-src; setting textContent would be blocked). Without JS, styles.css `html:not(.tabs-ok)` nth-child rules give the default. "Hakkında" and "Gizlilik" live in the footer and in Settings.
- Settings sheet: iOS-style grouped rows with coloured icon tiles; sub-pages (language, text size, tab order) open in the same sheet with a back button (`.set-pane[data-pane]`, app.js `show()`). Keep the switch ids `#set-zoom-in`, `#set-push-in`, `#set-ga-in`.
- Every visible string comes from `T[lang]` in `src/i18n.js`, the brand too (`siteName`: AI Haber / AI News / KI-News). `env.SITE_NAME` is no longer used for display. Each language has its own manifest (`manifest.webmanifest` tr, `manifest-en`, `manifest-de`).
- Install: `beforeinstallprompt` one-tap install on Chromium; iOS and other Android browsers get a steps sheet (`<dialog>`). Hidden in standalone mode. The banner (phones only) is dismissed for 30 days via localStorage key `install-dismissed`.
- Installed app has no browser back button, so a back button shows in the header on pages below a tab root (`body[data-root]`).
- Logo: spark + signal arcs, drawn inline (`LOGO` in render.js) and in `public/favicon.svg`; PNG icons and `public/og.png` are rendered from those SVGs (sharp). When you change asset files, bump `?v=` in render.js/sw.js and the sw `VERSION`.
- Touch targets >= 44px, safe-area insets on fixed bars, focus ring on every control.
- Apple HIG review (Dec 16): the install banner waits for a second visit or a long scroll and never shows over the player; the player shows the article title; one label per section everywhere (Yazılımcı / Developers / Entwickler, Sıralama / Ratings / Rangliste); section headings in sentence case; the language menu ticks the current language and keeps the search query; ratings show the top 10 with a "show all" button and hide votes/license columns under 600px.
- iOS install: a web page cannot open Safari's own Share menu (`navigator.share` opens a different sheet without "Add to Home Screen"; tested on an iPhone Dec 16), so the install button only opens the steps sheet. On iPhone the card sits at the top and an arrow points down to Safari's bottom bar (with a hint to tap ••• first); on iPad the arrow points to the top right. Preview the layout in any browser with `?ios-guide=phone` or `?ios-guide=pad`. Asset version v=7, service worker v8.
- Page transitions: on a same-origin link tap (tab bar too) or the search form, `app.js` shows `.nav-veil` (screen blurs, a spinner and 'loading' text in a glass box), waits two frames so iOS Safari paints it, then navigates with `location.assign`. `pageshow` hides it (bfcache / swipe back); a 15 s safety timer gives the page back. A polite status line announces it and `main` gets `aria-busy`. Reduce Motion: no spin, a slow pulse. Reduce Transparency: no blur. Add `data-no-veil` to a link to skip it.
- Splash: Android builds it from the manifest (`background_color`/`theme_color` #0a0c11 and the 512 icon). iOS uses `apple-touch-startup-image` links (portrait + landscape for 22 iPhone/iPad sizes, list in `src/splash.js`); PNGs in `public/splash/` come from `node scripts/splash.mjs` (sharp). Add new device sizes to `SPLASH` and rerun.
- i18n: `back` is the 404 link text, `backBtn` the header back button. Keys must stay unique per language (esbuild warns on duplicates).

## Deploy

`wrangler deploy` from a machine with a Cloudflare login works as usual (`npx wrangler d1 migrations apply ai-news --remote`, then `npx wrangler deploy`).

Secrets (`FCM_SA`) are set by the owner, never committed. An API script upload must send `keep_bindings: ['secret_text']` in its metadata, or the secret is dropped.

From a Claude session without wrangler auth (how it has been done so far), through the Cloudflare API:
1. `wrangler deploy --dry-run --outdir dist --minify` to bundle; drop the `//# sourceMappingURL` line.
2. Apply new migrations with `POST /accounts/{acct}/d1/database/{db}/query` `{sql}`.
3. Assets: `POST /accounts/{acct}/workers/scripts/ai-news/assets-upload-session` with `{manifest: {"/path": {hash, size}}}`; upload each bucket to `POST /accounts/{acct}/workers/assets/upload?base64=true` with `Authorization: Bearer <upload jwt>` and FormData `hash -> File([base64])`; the last response gives the completion jwt. **Each `File` must carry its content type** (`new File([b64], hash, {type})`: js application/javascript, css text/css, svg image/svg+xml, png image/png, webmanifest application/manifest+json, html text/html, txt text/plain). Without it CSS was served as octet-stream and the site rendered unstyled (Dec 16, 18:05). The service worker also refuses to cache a CSS/JS response whose type is wrong (`goodType` in sw.js). It happened again on Dec 17 20:14 UTC (a deploy uploaded blobs with no type; the home-screen app hung): never upload an asset without its type, and after every deploy open `/styles.css?v=N` in a browser to confirm it is shown as text, not downloaded.
4. `PUT /accounts/{acct}/workers/scripts/ai-news` multipart: `metadata` = `{main_module: "worker.js", bindings: [d1 DB, assets ASSETS, version_metadata CF_VERSION_METADATA, plain_text vars], assets: {jwt}, observability: {enabled: true}}` and the `worker.js` part. Cron and custom domain stay as they are.
5. Check the live site in a browser (home, article, search, /de/, sitemap, /api/recent).

Tool calls cap how much text passes through a session, and the Cloudflare API sandbox can only reach api.cloudflare.com. Since the repo is public, the cheap route is: push first, then inside the sandbox read each file through `POST /accounts/{acct}/browser-rendering/content {url: raw.githubusercontent.com/...@sha}` (free tier), take the `<pre>` text, decode `&lt; &gt; &amp;`, and check sha256 before using it. Binary files go through a temporary branch holding their base64 text; delete the branch afterwards.

## Local dev and checks

```bash
npx wrangler d1 migrations apply ai-news --local
python3 scripts/json_to_sql.py data/seed-2026-12-16.json > /tmp/seed.sql && npx wrangler d1 execute ai-news --local --file /tmp/seed.sql
npx wrangler d1 execute ai-news --local --file data/backfill-de.sql
npx wrangler dev --local
```

Local wrangler dev also caches responses; add a dummy query string when retesting a page. Run axe (axe-core + jsdom) on every page type and check contrast before deploying.
