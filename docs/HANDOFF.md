# Handoff: taking over ai.senel.tr with no chat history

Written so that any AI agent (or person) with this repo and a Cloudflare login can run the whole system: the site, the database, the scheduled jobs and the editorial work. Nothing that matters lives only in a chat.

## What you need to take over

The repo holds every rule and procedure, but these accesses live with the owner:

| Access | Used for | Without it |
|---|---|---|
| The owner's Claude account, project "Claude" | the two routines run there and post their digest in that project's chat (routines use `post_message`, which posts to the chat they were created in) | run the editorial steps by hand and report to the owner another way |
| Cloudflare account `79e99b4e97555f88f9e93c353e1d0ff9` (connector OAuth or `wrangler login`) | D1 queries, deploys, rollbacks, schedules | read-only work from the repo and the public site only |
| GitHub `anilsnl/ai-news` with push rights | `main` and the `deploy-tmp` branch used by route B | route A deploys from a local checkout still work |
| Firebase project `ainews-e2450` (owner only) | the `FCM_SA` service account key | notifications stay silent |

Nobody else holds these accounts. Ask the owner in the project chat.

## Which commit is live

Every deploy adds a docs/STATE.md entry with the `main` commit it was built from and the asset versions. To compare with what runs: `GET /accounts/{acct}/workers/scripts/ai-news/versions` lists versions with their creation time, and the newest one should match the newest STATE entry's time. When they disagree, assume the live code is the older one and redeploy from `main`.

## Read in this order

1. This file (map, who writes what, health checks).
2. `CLAUDE.md`: hard rules, architecture, routes, caching, free-tier limits, UI rules.
3. `docs/ROUTINES.md`: everything that runs on a schedule, the two Claude routines' IDs and full prompts, how to run or recreate them.
4. `docs/EDITORIAL.md`: how to write and insert stories (dedup, featured, glossary, model releases, companies, images, sources).
5. `docs/DAILY.md`: the daily summary written by the 20:33 run, its speech script and the pronunciation list. `docs/WEEKLY.md`: the Sunday digest, step by step.
6. `docs/DEPLOY.md`: deploy, checks, rollback, migrations, secrets.
7. `docs/PUSH.md`, `docs/STATS.md`: notifications (sending rules, on-device inbox) and visitor counting.
7b. `docs/PROFILES.md`: interest profiles (reader's choice on the device, slider order, tabs, weekly switcher) and the cost rule behind them.
7c. `docs/FOLLOW.md`, `docs/UPCOMING.md`: following a story, new since the last visit, upcoming dates with .ics (2026-12-30), their limits.
8. `docs/STATE.md`: changelog, newest first, with the current asset versions. Add to it at the end of every work session.

## System map

| Piece | Where | Notes |
|---|---|---|
| Domain | `ai.senel.tr` (custom domain on zone `senel.tr`, Cloudflare DNS) | `senel.tr` itself is a different Worker (`senel-home`), not in this repo |
| Worker | `ai-news`, account `79e99b4e97555f88f9e93c353e1d0ff9` | server-renders every page; cron `*/15 * * * *` |
| Static assets | `public/` via the Workers assets binding `ASSETS` | free, do not count as Worker requests |
| Database | D1 `ai-news` `b3185182-2b91-4e23-be59-7456c47f1e1d`, binding `DB` | all content and state |
| Web Analytics | Cloudflare, site `ai.senel.tr` | cookieless |
| Google Analytics | `G-RJM7HB46X4` | only after consent in consent countries (CLAUDE.md, Routes, privacy) |
| Notifications | Firebase project `ainews-e2450` (FCM topics `news-tr/en/de`) | secret `FCM_SA` set on production (2026-12-18) |
| Code | GitHub `anilsnl/ai-news` (public), branch `main`; orphan branch `deploy-tmp` holds only the last deploy payload | |
| Writers | two Claude routines (docs/ROUTINES.md) | write D1 rows only |

All of it runs on free tiers with no payment method. Never add R2, Workers AI, Vectorize, a paid plan or anything that asks for a card.

## Who writes each table

| Table(s) | Written by | Meaning |
|---|---|---|
| `stories` | daily routine | one row per story thread (`openai-gpt-6`); developments share it |
| `articles` | daily routine (featured columns, `audience`, `push_alert` too) | one per official source page; `primary_url` UNIQUE is the dedup key; `is_development=1` = new step of an existing story; `published_at` = the source's own time; `featured_until/featured_rank` = home slider; `audience` = interest profiles the story fits (`dev ai health biz`, PROFILES.md); `push_alert` = 1 sends it as a notification (EDITORIAL.md "Push alerts"); `status` draft/published/hidden |
| `article_i18n` | daily routine | title, summary, body per language (tr, en, de all required) |
| `search_fts` | triggers on `article_i18n` only | never write it directly |
| `article_tags` | routine (topics 0-2, orgs 10+), cron `linkOrgTags` (orgs) | |
| `events`, `event_i18n` | daily routine (EDITORIAL.md "Upcoming dates", max 5 a run); seed data/events-seed-2026-12-30.sql | upcoming dates, docs/UPCOMING.md; `status` published/cancelled/draft |
| `site_cache` | the Worker (src/snap.js) on page renders, the cron marks entries old | snapshots: `tags:*`, `rel:<id>`, `terms:<lang>`, `pron`, `devs:<lang>`, `sitemap:*`, `sys:articles-seen`; safe to delete any row (it is recomputed) |
| `tags` | migrations; routine adds new org tags | `kind` topic/org, `match` = names in `articles.organization` |
| `sources` | daily routine | primary first; extra official pages of the same event go here, not into a new article; `role` press/community only on reaction pieces (`articles.format = 'reaction'`, EDITORIAL.md "Reaction pieces") |
| `daily_digests`, `daily_digest_i18n` (title, intro, speech), `daily_digest_items`, `daily_digest_item_i18n` | daily routine, 20:33 run (docs/DAILY.md) | one summary per Istanbul day, id `YYYY-MM-DD`, draft first |
| `pronunciations` | daily routine (docs/DAILY.md step 4) | how read-aloud should say a term per language; extends the base list in `src/pronounce.js` |
| `media`, `article_images` | daily routine, rarely | only openly licensed figures, base64, ≤1 MB |
| `feed_items`, `feed_state` | cron `runFeeds` inserts; routine sets `status` used/ignored | breaking-news inbox |
| `ratings` | cron `runRatings` only | LMArena boards; routine never writes |
| `glossary`, `glossary_i18n` | migration 0010; routine adds new terms | linked into bodies at render time |
| `model_releases`, `model_release_i18n` | migration 0010; routine adds launches | Model çıkışları page |
| `weekly_digests` (+ `_i18n`, `_items`, `_item_i18n`) | weekly routine | one per ISO week |
| `weekly_digest_profiles` | weekly routine | one short summary per interest profile and language (WEEKLY.md "Interest summaries") |
| `stat_*` | Worker (`/api/hit`) and cron `rollupStats` | cookieless counter; ids deleted daily |
| `push_subs`, `push_log` | Worker (`/api/push`) and cron `runPush` | token + language only |

Nothing about a single reader is stored on the server beyond `push_subs` (token + language) and the day's hashed visitor ids. Reader choices live in their browser's `localStorage`: `profile-v1` (interests), `prof-strip-x` (strip closed), `tabs-v1` (tab order), `read-v1` (read marks), `favs-v1` (favorites), `favs-hint`, `follow-v1` and `follow-chk-v1` (followed stories and the last shared developments list, docs/FOLLOW.md), `visit-v1` plus sessionStorage `visit-s` (new since the last visit), `pref-ts` and `pref-zoom` (text size, zoom), `tts-voice-<lang>`, `tts-rate` and `tts-spot-v1` (read-aloud; the last is one saved place, see "Read aloud" below), `consent-ga`, `no-stat` (opted out of the cookieless counter), `visits`, `ratings-open`, `wk-note-closed`, `install-dismissed`, and `push-asked`, `push-on`, `push-lang`, `push-token` (notifications); the notification inbox is IndexedDB `ai-inbox`. Never move any of these to the server (cost rule, CLAUDE.md). Followers read the shared, edge-cached `/api/developments` list; nothing about the reader is in that request.

## Read aloud

- Engine: the browser's Web Speech API (`speechSynthesis`), free and on the device. The player is the first block of `public/app.js`; it speaks sentence-sized chunks (up to 220 characters).
- iOS stops Web Speech when the screen locks or the app goes to the background, in Safari and in the installed app alike. No web API keeps it speaking (background audio works only for real `<audio>` files, which would need a paid voice service; cost rule). Do not try silent-audio tricks.
- So the player (owner's report 2026-12-18): holds a screen wake lock while reading, so the screen does not lock by itself (iOS 18.4+ also in the installed app; released on pause or close, taken again when the page is visible). If the engine is stopped from outside anyway (side button, call, another app), it does not skip ahead: an `interrupted`/`canceled` error, an end that comes far too early after the page was hidden, or a silent engine on return all pause the player at the start of the cut sentence. Continue starts there.
- The place is kept in `tts-spot-v1` (`{k: path|lang|text length, g: word number, t}`, one entry, 12 h) on pause, interruption, hide and page leave, and is used once when Listen is pressed again on the same page (iOS may reload the app after a long lock). Close, Stop and reaching the end delete it.

Column-by-column definitions with comments: the files in `migrations/` (each table is commented where it is created). Live check: `SELECT name FROM sqlite_master WHERE type='table'`.

## Automatic editorial rules (where each is written down)

| Rule | Where |
|---|---|
| Max 8 new stories per run, max 2 per organisation, variety, never ignore by title alone | EDITORIAL.md "How much to publish" |
| Duplicate vs new development: same `primary_url` = skip; same event from another official page = extra `sources` row; real new step = new article, same `story_id`, `is_development=1` | EDITORIAL.md "Steps for each run" 2; README "Dedup rules" |
| First-party sources only (one exception: reaction pieces may add press and community pages about the reaction); own words; no copied text; images only with an explicit reuse licence | EDITORIAL.md "Allowed sources", "Reaction pieces", "Images and figures"; CLAUDE.md hard rules |
| `published_at` = the source's time, never the run time | EDITORIAL.md "Publication date" |
| Featured (slider): up to 10 at once, as many per run as truly qualify (often 0-2), 48 h / 72 h for breaking, counted from the source date | EDITORIAL.md "Featured" |
| Notifications: max 2 a day per language, daily summary first, push alerts only for stories that pass the decision tree (docs/EDITORIAL.md), weekly digest; quiet hours outside 09:00-21:30 local; inbox kept on the device | docs/PUSH.md; code `src/push.js`, `public/sw.js`, `public/app.js` |
| New technical term in a story that the glossary lacks → add it in the same run, tr/en/de, own words | EDITORIAL.md "Glossary" |
| New model or available version announced → add to `model_releases` in the same run | EDITORIAL.md "Model timeline" |
| New company or lab with its first story → create its org tag | EDITORIAL.md "Company and lab tags" |
| Every article: plain opening + `## Derinlemesine / In depth / Im Detail`; developer stories end with the developer section | EDITORIAL.md "Article structure", "For developers" |
| Health and medicine stories get the topic tag `health`; they then show on /tr/saglik and its tab | EDITORIAL.md "Health and medicine" |
| Every new story gets `articles.audience` (1-3 of `dev ai health biz`, best fit first) | EDITORIAL.md "Audience (interest profiles)" |
| Weekly digest: one short summary per interest profile that has stories that week, tr/en/de | WEEKLY.md "Interest summaries" |
| Push alert only when a story passes the decision tree; featuring alone sends nothing | EDITORIAL.md "Push alerts" |
| Weekly coverage check of the big labs before the digest | EDITORIAL.md "Coverage check", WEEKLY.md step 0 |
| Every 20:33 run: the day's summary (3-8 items, featured first, tr/en/de, separate speech script), draft first; 08:33 writes yesterday's only if missing | docs/DAILY.md; EDITORIAL.md "Daily summary" |
| A name or abbreviation voices misread (new story or new glossary term) → add `pronunciations` rows tr/de | DAILY.md "Step 4"; EDITORIAL.md "Glossary" |

## Health checks (read-only, any time)

```sql
-- newest insert (expect within ~12 h)
SELECT max(created_at) FROM articles;
-- inbox not piling up
SELECT status, count(*) FROM feed_items WHERE fetched_at > strftime('%Y-%m-%dT%H:%M:%SZ','now','-3 days') GROUP BY status;
-- cron alive (expect last_run within 15 min)
SELECT feed, last_run, last_status FROM feed_state ORDER BY last_run DESC LIMIT 5;
-- featured right now
SELECT id, featured_rank, featured_until FROM articles WHERE featured_until > strftime('%Y-%m-%dT%H:%M:%SZ','now');
-- weekly digests
SELECT id, status, published_at FROM weekly_digests ORDER BY id DESC LIMIT 3;
-- notifications (after FCM_SA is set)
SELECT lang, topic_ok, count(*) FROM push_subs GROUP BY 1, 2;
SELECT * FROM push_log ORDER BY sent_at DESC LIMIT 5;
```

Run them with the Cloudflare connector: `POST /accounts/{acct}/d1/database/{db}/query` with `{"sql": "..."}`.

## Owner's standing decisions

- No fees of any kind; free tiers only.
- Official first-party sources only; never copy text or images; a new development of a story is not a duplicate.
- Three languages (tr, en, de) for everything the reader sees.
- Not a news dump: few, good stories; details for engineers in the deep section.
- No trackers beyond cookieless Web Analytics, the first-party counter, and GA only with consent where the law asks for it (CLAUDE.md).
- Accessibility WCAG 2.1 AA, axe clean before every deploy.
- No Apple assets (logos, icons) in the site; company badges are our own lettering unless the owner supplies an official file.
- Secrets are set by the owner only. Routines never change code, DNS, settings or repo files and never delete rows.

## Open items (2026-12-18, checked 2026-12-30)

- `FCM_SA` is set on production (2026-12-18); a leftover copy under Preview settings is unused.
- `/stats` and `/stats/sistem` have no sign-in by design: unlisted, noindex, robots-disallowed, no-store, and they show only totals and system state, nothing private. `CF_STATS_TOKEN` (optional, owner) would fill the usage box on `/stats/sistem`.
- The routine prompts predate `audience`, `push_alert` and the weekly profile summaries; they reach them through the docs (ROUTINES.md "Known differences"). Check the first runs after 2026-12-18: `SELECT count(*) FROM articles WHERE audience IS NULL AND created_at > '2026-12-18T10:30:00Z'` should stay 0, and the Sunday digest should have `weekly_digest_profiles` rows.
- No alert before a free-tier limit is reached; watching is manual (CLAUDE.md "Caching and limits").
- `feed_items` is never pruned (a few hundred rows a week; fine for years at 500 MB).
- The daily routine's prompt was aligned on 2026-12-17 (reads HANDOFF/ROUTINES too, featuring per EDITORIAL.md); it still says 7 stories per run vs 8 in EDITORIAL.md, and EDITORIAL.md wins. The weekly prompt was aligned the same day (reads HANDOFF/ROUTINES/WEEKLY, featuring per the docs).
