# Deploy, verify, roll back

Two routes. Both end with the same checks.

## Before any deploy

- Code and docs committed and pushed to `main` (the repo is the record; a deploy from uncommitted files is lost on the next one).
- Changed any file in `public/`? Bump its `?v=` everywhere it is referenced (`src/render.js`, `public/sw.js`, `public/offline.html`, and `public/app.js` for `push.js?v=`; `grep -rn 'name.js?v=' src public` finds them all) and bump `VERSION` in `public/sw.js`. The service worker serves CSS/JS cache-first, so without the bump phones keep the old file. Current values are in the newest entry of docs/STATE.md.
- New table or column? Write `migrations/00NN_name.sql` (idempotent where SQLite allows: `IF NOT EXISTS`) and apply it before the code that needs it (see "Migrations").
- axe: 0 violations on every page type: `npm install` once, then `npx wrangler dev --local` in one terminal and `node scripts/axe_check.mjs` in another (contrast is checked by hand on the glass surfaces).

## Route A: wrangler with a Cloudflare login (owner's machine)

```bash
npx wrangler deploy
```

Do **not** run `wrangler d1 migrations apply ai-news --remote`: migrations 0001-0018 were applied through the D1 query API, so D1 has no `d1_migrations` table, and wrangler would try to run all of them again (0002's `ALTER TABLE` fails on the existing column). Apply a new migration file with `npx wrangler d1 execute ai-news --remote --file migrations/00NN_x.sql` instead, and record it in the migrations table in this file.

## Route B: Claude session without wrangler auth (how every deploy so far was done)

`scripts/cf_deploy.js` repeats by hand what `wrangler.jsonc` declares (bindings, vars, compatibility date, `keep_bindings`). Whenever `wrangler.jsonc` changes, change `cf_deploy.js` in the same commit.

The Cloudflare connector's sandbox can only reach api.cloudflare.com, and tool calls cap how much text passes through a session. So the payload travels through GitHub (the repo is public) and Browser Rendering:

1. `bash scripts/build_deploy.sh < /dev/null` (stdin closed). It bundles with `wrangler deploy --dry-run --minify`, packs `worker.js` and every `public/` file into `sql/deploy.b64` on the orphan branch `deploy-tmp`, pushes, and prints `N files <hash16>` and the commit sha.
2. Run `scripts/cf_deploy.js` with the Cloudflare connector's `execute` tool (account `79e99b4e97555f88f9e93c353e1d0ff9`), with SHA and HASH filled in. It checks the hash, uploads only changed assets (each with its content type), PUTs the Worker with all bindings and `keep_bindings: ['secret_text']`, and returns the schedules (expect `["*/15 * * * *"]`), the binding names (expect `secret_text:FCM_SA` among 7) and the new version id.
   Last used successfully on 2026-12-30 (follow, upcoming dates and system status deploy), so the script matches the live Worker as of that day. After an asset bump, open the site about two minutes later: the edge can serve the old stylesheet for about a minute, and a service worker installed in that minute keeps it until the next `VERSION` bump (happened 2026-12-30, fixed with SW v50).
3. Migrations: `POST /accounts/{acct}/d1/database/b3185182-2b91-4e23-be59-7456c47f1e1d/query` with `{sql}` (one statement per call is safest).

Browser Rendering's free tier rate-limits: wait at least 13 seconds between calls, or you get HTTP 429.

## After every deploy (both routes)

1. **File types.** Open `https://ai.senel.tr/styles.css?v=<N>` and `/app.js?v=<N>` in a browser: they must show as text, not download. A wrong type made the site render unstyled and hung the home-screen app on Dec 16 and Dec 17. `public/sw.js` also refuses to cache a CSS/JS response with the wrong type (`goodType`).
2. **Pages.** Home, an article, search, `/de/`, `/tr/model-cikislari`, `/sitemap.xml`, `/api/recent`. A phone-width (390 px) and a desktop-width (1440 px) look at the home page.
3. **Cron.** `GET /accounts/{acct}/workers/scripts/ai-news/schedules` returns one schedule; within 15 minutes `feed_state.last_run` moves.
4. Add an entry to docs/STATE.md at the top: what changed, the `main` commit sha, the Worker version id (from the versions API or the deploy output) and the asset versions. This is how a later session maps the live version to a commit.

## Rolling back

- **Worker code and assets:** Cloudflare keeps the last 100 versions (and everything from the last 30 days). Dashboard: Workers & Pages → `ai-news` → Deployments → ⋯ → Rollback. Or `npx wrangler rollback <version-id>`. API: `GET /accounts/{acct}/workers/scripts/ai-news/versions`, then `POST /accounts/{acct}/workers/scripts/ai-news/deployments` with `{"strategy":"percentage","versions":[{"version_id":"<id>","percentage":100}]}`. Bindings and secrets are not changed by a rollback. The HTML cache key carries the version id, so pages refresh at once; phones may still hold newer CSS/JS until the next version bump.
- **Repo:** `git revert <commit>` on `main`, then deploy again, so the repo matches what runs.
- **D1 data:** Time Travel restores the database to any minute of the last 7 days on the free plan, at no cost: `npx wrangler d1 time-travel restore ai-news --timestamp=<RFC3339>` (or the dashboard). It overwrites the whole database in place, including everything the routines wrote since, and prints a bookmark to undo the restore. Prefer fixing single rows with SQL; a restore is the last resort. Ask the owner first. Without wrangler (route B) use the API through the Cloudflare connector: `GET /accounts/{acct}/d1/database/{db}/time_travel/bookmark?timestamp=<RFC3339>` shows the bookmark for a time, and `POST /accounts/{acct}/d1/database/{db}/time_travel/restore?timestamp=<RFC3339>` (or `?bookmark=`) restores; save the current bookmark first so the restore can be undone. Check both endpoints in the API reference before the first use.
- A bad migration: write a new migration that undoes it; never edit an applied migration file.

## Migrations: applied to the live database

| File | Adds | Applied |
|---|---|---|
| 0001_init.sql | stories, articles, article_i18n, tags, article_tags, sources, feed_items, feed_state | yes |
| 0002_featured_media_ratings.sql | featured_until/featured_rank, sources.lang, media, article_images, ratings | yes |
| 0003_german.sql | tags.name_de, article_images alt_de/caption_de | yes |
| 0004_search.sql | search_fts (FTS5) and its three triggers | yes |
| 0005_weekly.sql | weekly_digests (+ i18n, items, item i18n), keyset indexes | yes |
| 0006_stats.sql | stat_salt, stat_visitor, stat_page, stat_ref, stat_day | yes |
| 0007_feed_summary.sql | feed_items.summary | yes |
| 0008_org_tags.sql | tags.kind/mark/logo/match, 21 org tags | yes |
| 0009_org_sites.sql | tags.site | yes |
| 0010_glossary_releases.sql | glossary (+ i18n), model_releases (+ i18n), 27 terms, 16 launches | yes |
| 0011_push.sql | push_subs, push_log | yes |
| 0012_daily.sql | daily_digests (+ i18n, items, item_i18n), pronunciations | yes |
| 0013_health.sql | tag `health` (Sağlık ve tıp) + tags on 6 existing stories | yes |
| 0014_push_rules.sql | articles.push_alert, daily_digests.push (notification rules) | yes (2026-12-18) |
| 0015_profiles.sql | articles.audience, weekly_digest_profiles, audience for the 64 existing stories | yes (2026-12-18 10:10Z) |
| 0016_reactions.sql | articles.format ('news'/'reaction'), sources.role ('press'/'community'); add-only | yes (2026-12-20 ~14:05Z, read back: 83 articles 'news', 110 sources role NULL) |
| 0017_snapshots.sql | site_cache table (src/snap.js), indexes on articles.created_at and ratings.fetched_at; add-only | site_cache yes (2026-12-28 13:3xZ by hand); indexes built by the cron's `ensureSchema` after the 2026-12-29 00:00Z reset (both present on 2026-12-30) |
| 0018_events.sql | events + event_i18n (upcoming dates, docs/UPCOMING.md), idx_events_date; add-only | yes (2026-12-30 ~14:1xZ through the D1 query API, with data/events-seed-2026-12-30.sql: 6 events, 18 texts) |

Checked on 2026-12-17 against `sqlite_master`: every table, index and trigger above exists; 0014 and 0015 were checked by reading back their columns and rows on 2026-12-18. Add a row here whenever you apply a new file.


Writing a new migration:
- Number it after the last one in the table above and apply it to the live database **before** deploying code that needs it.
- SQLite has no `ADD COLUMN IF NOT EXISTS`: check with `PRAGMA table_info(articles)` before running an `ALTER TABLE ... ADD COLUMN`, and give a `NOT NULL` column a `DEFAULT`.
- Avoid the routine windows (08:30-09:30 and 20:30-21:30 Istanbul, Sundays 17:45-18:45).
- Note the Time Travel bookmark for "now" before running it.
- If the change touches columns the routines write, update EDITORIAL.md / WEEKLY.md and `scripts/json_to_sql.py` in the same commit.

## Secrets and keys (names only)

| Name | Where | Set by | Purpose |
|---|---|---|---|
| `CF_STATS_TOKEN` | Worker secret, optional (`ai-news` → Settings → Variables and Secrets) | owner only | Read-only Cloudflare API token (Account Analytics: Read, this account only) for the usage box on `/stats/sistem` (src/extras.js `usage()`). Not set as of 2026-12-30; without it the page says how to add it. `keep_bindings` keeps it on deploy. Never print its value. |
| `FCM_SA` | Worker secret (`ai-news` → Settings → Variables and Secrets) | owner only | Firebase service-account JSON for sending notifications. Set on **production** by the owner on 2026-12-18 (a copy under Preview settings is not read). Check by name only (`GET .../workers/scripts/ai-news/settings` lists `secret_text:FCM_SA`); never read or print its value. Never in chat, never in the repo. |
| Cloudflare API token | not stored anywhere | n/a | Sessions use the Cloudflare connector (OAuth) or the owner's wrangler login. |

Not secrets (public by design, may stay in the repo): account/zone/database ids, `CF_BEACON_TOKEN`, Firebase web config (`scripts/push-entry.js`), VAPID public key (`public/app.js`), GA id `G-RJM7HB46X4`.
