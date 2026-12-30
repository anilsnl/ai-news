# State and changelog

Newest first. Update this file at the end of every work session so the next one can pick up without the chat history.

## Current values (update with every deploy)

- Assets: styles.css v42, app.js v36, prefs.js v6, push.js v1, offline.html v42, service worker VERSION v50.
- Worker version: b2d160dd-1b51-4e7a-89f4-f9483340d6cc (main 9d9f832, 2026-12-30 13:45Z, route B, `FCM_SA` kept; follow, new since last visit, upcoming dates, system status). Previous for rollback: 3c931681-d3fa-4abc-84a6-a897f539b997 (D1 read cuts), before it caad1909-0d7e-4c6d-b545-ac7174337841. The tables 0018 add stay; the old code ignores them.
- Live D1: migrations 0001-0018 applied (0017's indexes built by the cron on 2026-12-29; 0018 events by the query API 2026-12-30; no `d1_migrations` table; see docs/DEPLOY.md).
- `FCM_SA` set on production (Dec 18 10:55). Push works: first article push sent 12:00 run (09:00Z), 1 subscriber on the tr topic.

## 2026-12-30 17:00 (Istanbul) · follow a story, new since last visit, upcoming dates, system status
- Owner's request (13:22Z, coordinator's four proposals, owner's yes 13:25Z): follow a story and see its developments, a "new since your last visit" count, upcoming dates with add-to-calendar, and an owner-only system status page. Owner's hard rule: cost must not grow with the archive; a limit everywhere.
- Follow (docs/FOLLOW.md): button on story pages, list on the Favorites page, dot on the Favorites tab; localStorage `follow-v1` (max 50). Devices that follow something read the shared `/api/developments?lang=` (newest development per story, last 45 days, max 150; snapshot `devs:<lang>`, edge 10 min) at most every 30 min. The routine links older stories with `/api/match` (EDITORIAL.md step 2: one call per story it writes, max 15 a run, 6 words, 8 results).
- New since last visit: `data-c` (created_at) on cards and slides, localStorage `visit-v1`, `.since-visit` line and "Yeni" badges on the home page. No request.
- Upcoming (docs/UPCOMING.md): migration 0018 `events` + `event_i18n`, page `/{lang}/yaklasanlar|upcoming|termine` (new last tab, starts under "Daha fazla"), `.ics` at `/ics/{lang}/{id}.ics`. Seeded 6 events from our own stories' official sources (data/events-seed-2026-12-30.sql). The routine adds new ones (EDITORIAL.md "Upcoming dates", max 5 a run).
- System status `/stats/sistem` (docs/STATS.md): last news run, counts, inbox, failing or stale feeds (today: `epoch` off since Dec 17, `gh-pytorch` not tried since Dec 17), snapshots, push, version. The usage box needs the optional secret `CF_STATS_TOKEN` (not set).
- Bounded queries (owner's rule): related stories from the last 365 days, popular tags 180 days, company tags 365 days (`x.article_id >= '<date>'` on `idx_article_tags_tag_article`), tag snapshots 12 h, sitemap index count and tag list as snapshots, sitemaps cached 6 h, `/api/recent` names every status (index use) and returns up to 600, `/api/developments` uses `INDEXED BY idx_articles_created`.
- Measured (2026-12-30) on a throwaway D1 copy (`ai-news-loadtest-delete-me`, deleted afterwards): 10,000 articles over 833 days and 20,000 FTS documents (about 6,700 articles in three languages). Rows read: developments list 10,360 before the INDEXED BY fix, 225 after; `/api/recent` 10,360 before, 724 after; home slider ids 505, home list 567, page 2 by cursor 21, story timeline 4, 7-day count 84, last-created 1, old sitemap count 10,000 (now a snapshot). `/api/match`: 21 rows for every query at 5,000, 10,000, 15,000 and 20,000 documents, common words included; D1 time grew from 1 to 7 ms for the commonest word. Live today (186 articles): developments 200, match 21, events page 18, recent 376.
- Estimated per day at 10,000 articles and today's traffic: new features under 20,000 rows (developments list a few recomputes x about 225 rows x 3 languages; match at most 15 x 21 per run; events page about 100 per cache miss). Whole site well under 1M of the 5M limit.
- Note: the load test wrote about 70,000 rows on 2026-12-30 (D1's daily write limit is 100,000; the day closed with headroom). Next time use fewer rows or a quieter day.
- Checks: local render against SQLite (all routes, .ics text, snapshots, cron), jsdom behaviour test (follow and unfollow, list from the shared endpoint, dot, seen moves on opening the story, no request when nothing is followed, since-visit across sessions and reloads), axe 0 violations on home, article, favorites, upcoming (tr/en/de), stats, system status, privacy. Live at 500 px: upcoming page, follow button and toast, favorites list, system status.
- Deploy: 67e3343b (main 1de21ff, 13:43Z), then **b2d160dd-1b51-4e7a-89f4-f9483340d6cc** (main 9d9f832, 13:45Z): service worker v50 only, because the v49 install in the first minute after the deploy precached the old stylesheet (the edge served the old styles.css for about a minute again). Rule for next time: after an asset bump, open the site about two minutes later and check that the new CSS rule is applied; if not, bump the SW `VERSION` once more.
- Routine prompts: no change needed. Both news runs read EDITORIAL.md, which now holds the archive check and the upcoming-dates step.

## 2026-12-28 16:40 (Istanbul) · site down: D1 daily read limit
- Owner's report 13:16Z: ai.senel.tr shows "Temporary error". Cause: the free plan's D1 limit of 5M rows read per UTC day was used up (code 7500 on every read until 00:00Z = 03:00 Istanbul). Rows read per day: Dec 24 4.91M, Dec 25 4.70M, Dec 26 3.98M, Dec 27 5.20M (about 470 503s after 21:00Z), Dec 28 6.14M by 13:20Z.
- Where the reads went (Dec 27-28, d1QueriesAdaptiveGroups): related stories 4.1M (about 1,300 rows per article render), popular tags 3.4M (about 3,300 per render), linkOrgTags in every 15-minute cron 1.1M, company tags 0.7M, glossary terms 0.45M, pronunciations 0.2M. Everything else is small.
- Traffic (Dec 28 to 13:30Z): about three quarters bots. Meta's HatchFeed link preview about 4,000 requests (one article, /en/a/2026-12-24-openai-agents-sdk-0-30, about 3,100 page requests in total), ExaSearchBot about 1,200, meta-webindexer about 400; people a few hundred. Requests come through many US data centres, and caches.default is per data centre, so the same article was built again in each. Nothing was blocked; that is the owner's choice.
- Fix (src/snap.js, worker.js): the four big results are snapshots in D1 table `site_cache` (one row read): `tags:popular`, `tags:org` (1 h, marked old by the cron when a story is added), `rel:<id>` (related story ids, daily for stories younger than 14 days, weekly after), `terms:<lang>` and `pron` (6 h). The cron runs linkOrgTags and marks snapshots old only when MAX(created_at) changed (or every 6 h); linkOrgTags now looks at `created_at` (last 3 days), so stories with older source dates get company tags too. Article edge TTL 1800 -> 10800 s. Page cache keys keep only page, before, after, q, tag (fbclid, utm_* and the like no longer split the cache). Every HTML page also goes into a version-less "stale" cache entry for 7 days; when a page cannot be built, that copy is served (`x-served-stale: 1`, no-store), else public/unavailable.html with 503. Expected reads: well under 0.5M a day at this traffic.
- Today: no sound way to show the stories before the reset. D1 refuses every read, and the D1 export API refuses this database (FTS5 table). Only pages without D1 (about, privacy) open; the rest shows the notice. The stale copies start filling once D1 answers again.
- Checks: local render against SQLite (related order unchanged, same in tr/en, snapshots written, tracking parameters hit the same cache entry with 0 reads, cron builds both indexes and marks snapshots old, D1 failure serves the stale copy, uncached page gets the notice with 503). Live 13:28Z: home shows the notice, about page loads.
- Deploy: **3c931681-d3fa-4abc-84a6-a897f539b997** (main e8797f1, 13:27Z). Rollback target: caad1909 (the old code would hit the limit again).
- After the reset: check Dec 29 rows read (d1QueriesAdaptiveGroups) and that `site_cache` has `tags:*`, `rel:*` rows and the indexes `idx_articles_created`, `idx_ratings_fetched` exist.

## 2026-12-22 13:30 (Istanbul) · stats page: date filter and charts
- Owner's request: date filter on /stats, default today; quick filters last 7 days and this month; a custom range; small charts.
- Done in src/stats.js (`statRange`, `statsPage`, `barChart`) and styles.css v41 (SW v48); rules in docs/STATS.md. No schema change, no new writes.
- Checks: local render against SQLite with 5 rolled-up days and a live day, for every range and for bad dates.
- Deploy: a662ba01 (main 7380c68), then **caad1909-0d7e-4c6d-b545-ac7174337841** (main 3ee80d1, 10:02Z: two tiles per row and one list column on phones). Live check at 500 px: filter, tiles, both charts, lists with bars, daily table. Note: right after a deploy the edge served the old styles.css for about a minute even under the new ?v=; it cleared by itself. Rollback target: f0cdb6c2.

## 2026-12-20 23:50 (Istanbul) · slider always full
- Owner's report: the slider showed only one story (the reactions piece). Cause: featuring lasts 48 h from the source date and no new straight news had been written since Dec 18 19:40Z, so every other window had run out.
- Owner's rule: never leave the slider empty; about 10 hot stories at all times, most important first, fading ones toward the end.
- Fix: the Worker now fills the slider by "heat" (`SLIDER_IDS`, src/worker.js): actively featured first, then `featured_rank` ÷ (1 + age in days), last 21 days, up to 10. The same SQL keeps those stories out of the home list on every page. Only actively featured stories can be pinned first (`hot`). EDITORIAL.md "Featured": every new article now gets an importance (`featured_rank` 100/50/30/10), featured or not.
- Backfill (D1, 20:55Z): importance set on the 67 stories of the last 21 days that had 0 (6 x 100, 2 x 50, 20 x 30, 39 x 10); existing ranks untouched. Slider now: reactions piece, Gemini Titanium, Cogentic, Gemini Helium, Anthropic safeguards, GPT-Live 1.2, Mistral 5, Claude conjectures, Gemini Live Duplex, GPT-6.3 Astra.
- Checks: local render against SQLite with 13 stories (10 in slider in heat order, the rest in the list, no duplicates); the heat query run on live D1.
- Deploy: **f0cdb6c2-990b-4eb7-b861-fc611c162908** (main 93f5434, 20:50Z). Live check: home slider shows 10, none of them repeated in the list below. Rollback target: b0afc788 (shows only actively featured stories again).
- Why no fresh stories since Dec 18: the routine did run (articles created at each 05Z/17Z run on Dec 19-20), but they had older source dates; the feeds brought nothing new after Dec 19 21:30Z (weekend). The routine prompt needs no change: it says to feature "exactly as EDITORIAL.md says", and the importance step is in EDITORIAL.md.

## 2026-12-20 17:00 (Istanbul) · reaction pieces ("Tepkiler")
- Owner's request: when developers or communities react widely to an announcement (his examples: the backlash to Anthropic's Dec 18 research-safeguards post; open-source alternatives growing after a launch), the reaction is newsworthy too, written as a clearly labelled "what people are saying" piece.
- Rules: docs/EDITORIAL.md "Reaction pieces" (threshold: two independent established outlets, or one plus a measurable first-party signal; official announcement stays primary; reactions attributed, both sides, company response, no private individuals; max one per run, never breaking or pushed). The source rule gets one narrow exception for these pieces only.
- Schema: migration 0016 (add-only) `articles.format` 'news'|'reaction', `sources.role` 'press'|'community' (rows keep `kind='official'`). A first version rebuilt `sources` to widen its CHECK; that was refused as destructive, so the columns approach replaced it.
- Site: badge "Tepkiler/Reactions/Reaktionen" on cards, slider and article; a note above the body that reactions belong to those named; "Basın/Press/Presse" and "Topluluk/Community" after such sources; JSON-LD `AnalysisNewsArticle`. styles v39, SW v46.
- Deploy: the first route B attempt was stopped by the session's safety check; after the owner's yes (2026-12-20 14:07Z) it went out as **b0afc788-3698-4128-a76b-b4c14e9b1bbe** (main 37cc89a, 14:08Z): 17 assets, 3 uploaded, cron `*/15`, `FCM_SA` kept. Live check: home page loads, styles.css?v=39 has `.badge.react`. Rollback target: b8e5ffcd.
- Routine prompt: the owner said yes (14:07Z) to the one-sentence exception in docs/ROUTINES.md; the channel session added it to the twice-daily routine's prompt at 14:07Z (docs/ROUTINES.md). The weekly routine needs no change (it only summarises articles already on the site). Note: the plain news article on the Dec 18 Anthropic post already exists (`2026-12-18-anthropic-ai-research-safeguards`), so a reaction piece on it uses that `story_id`, `is_development = 1` and the announcement URL plus `#reactions`.
- Checks: local render against SQLite with all migrations (badge in tr/en/de, note, source labels, AnalysisNewsArticle, home page); live migration read back.

## 2026-12-18 18:30 (Istanbul) · read aloud after screen lock
- Owner's report: in the installed app on iPhone, a long read-aloud stopped when the screen locked by itself, and Continue did not pick up where it stopped. Cause: iOS cuts Web Speech on lock; the player took the cut as a finished chunk (or its watchdog did on return) and moved on, so the place was lost.
- Fix (app.js v35, SW v45): screen wake lock while reading; an outside stop pauses at the start of the cut sentence; the place is saved in `tts-spot-v1` for a reload. iOS cannot keep Web Speech going with the screen locked; see HANDOFF "Read aloud".
- Checks: jsdom test with a fake engine, 17 cases (cut by error, early end, silent engine, engine left paused, reload restore, normal hidden playback on desktop still advances, close forgets the place, short sentences inside one chunk).
- Deploy: **b8e5ffcd-a90a-4e27-b850-a944d0f69649** (main 0c8fc93, 15:20Z, live; app.js?v=35 checked live). Rollback target: 1da016c7.

## 2026-12-18 13:30 (Istanbul) · interest profiles
- Owner asked for interest profiles: chosen at first launch of the app and from a small strip on the website, default General, multi-select; they order the featured stories and the bottom tabs, and the weekly digest gets a short summary per profile with an easy switch, stories listed below. No duplicates when several profiles match; a story matching more chosen profiles ranks higher. No caching or cost problems.
- Profiles: General, Software & security (`dev`), AI professional (`ai`), Health & medicine (`health`), Business & regulation (`biz`, law folded in for now). Stored only in localStorage `profile-v1`; same cached HTML for everyone, ordering on the device, zero requests on change. Full design: docs/PROFILES.md.
- Migration 0015 (applied 10:10Z): `articles.audience`, `weekly_digest_profiles`, audience set for all 64 existing stories. Routines set `audience` from their next run (EDITORIAL.md "Audience") and write weekly profile summaries (WEEKLY.md "Interest summaries"); prompts unchanged, they defer to the docs.
- Featured slider: the day's 1-2 biggest stories (`featured_rank >= 50`) stay first for everyone; the rest sort by how many chosen profiles they fit. Tabs: profile gives the default order (`PROF_TABS`), a hand-made order wins. Notification question now waits for the first-run interests sheet.
- Checks: jsdom behaviour test (strip, sheet, Settings, slider order, tab base, weekly switcher, no extra requests), axe 0 violations locally (known local 503s on glossary/model pages only), live at 500 px: strip, picker, reorder, Settings label, tab reset to the health order, weekly switcher on 2026-w50.
- Deploys: ca844a54 (main 9822d92), then **1da016c7-cc3a-4d6e-b966-af3f9c95e83e** (main 8a8edf1, deployed 10:31Z, live): keeps the pressed weekly button scrolled into view (app.js v34, SW v44). Rollback target: ca844a54.
- Weekly interest summaries written by hand for 2026-w49 and 2026-w50 (4 profiles x 3 languages each, in `data/weekly/*.json` too). Owner's rule 10:26Z: a profile summary is at most 4-5 sentences (WEEKLY.md "Interest summaries"). Checked live at 500 px: heading and text under the buttons, before the list.
- Handover test (fresh agent reading only the repo, 10:20Z) found gaps, all fixed in 8a8edf1: exact article INSERT and read-back SQL with explicit `status='draft'` (EDITORIAL step 4), `tags.site` in the org-tag INSERT, one fix procedure for published digests (same `published_at`), stale splash, cron and migration notes, PUSH 48 h source-date filter, full localStorage list (HANDOFF), `observability` in wrangler.jsonc.
- Docs: PROFILES.md new; CLAUDE.md gained the cost rule and the owner's standing handover rule; HANDOFF, ROUTINES, EDITORIAL, WEEKLY, PUSH, DEPLOY updated (also fixed stale notes: weekly home notice, push rules in ROUTINES, FCM_SA status, migration table 0014-0015); `scripts/weekly_to_statements.py` takes `profiles`; `scripts/cf_deploy.js` also returns binding names and the version id.

## 2026-12-18 12:45 (Istanbul) · notification inbox and sending rules (owner's rule)
- Owner asked for a list of received notifications with read/unread marks, without the database or Worker load, and at most 2 notifications a day: the daily summary as the default, a second only for truly breaking news (a normal model release is not enough), nothing at odd hours.
- Sending: docs/PUSH.md "Sending rules". 09:00-21:30 per language zone (tr Istanbul, en London, de Berlin), max 2 a day, one slot kept for the daily summary, alerts only for `articles.push_alert = 1`, featuring alone no longer sends. `push_log.ref` is now `<lang>:<id>`. Migration 0014 adds `articles.push_alert` and `daily_digests.push`.
- Decision tree for `push_alert`: docs/EDITORIAL.md "Push alerts". The routines read EDITORIAL/DAILY, so they apply it from their next run.
- Inbox: IndexedDB `ai-inbox` written by sw.js on every push; bell with unread count in the header (shown once the list has items or notifications are on), app icon badge, page /tr/bildirimler, /en/notifications, /de/mitteilungen. Nothing reaches the server.
- Checks: rule function 13 cases, sw inbox store tested with an in-memory IndexedDB (60-item cap, read mark kept), axe 0 violations on the inbox pages, live empty state seen at 500px.

## 2026-12-18 12:05 (Istanbul) · FCM_SA live, first push sent
- Owner first saved `FCM_SA` under Preview settings (audit log: previews_base_config at 08:48Z), which production does not read. He then added it on production in the dashboard (versions 55 "Add variable" and 56 "Updated secret", deployed 08:55Z). Code etag unchanged, cron `*/15` kept.
- 09:00Z cron: the subscriber moved to the topic (push_subs topic_ok=1) and push_log has article `2026-12-17-mistral-5-nano-flash` with status ok.
- The preview copy of FCM_SA can stay or be deleted; nothing reads it.

## 2026-12-18 10:55 (Istanbul) · day and week strips on the summary pages
- Owner asked for quick switching at the top of Günün özeti and Haftanın özeti pages instead of only the bottom prev/next cards.
- Day page: `nav.dsw` above the header with a horizontally scrolling strip of up to 21 days ending today (Istanbul). Labels "Bugün"/"Dün", otherwise short weekday + day number. Days with a summary in the page language are links; others are dimmed spans hidden from screen readers. Leading empty days before the first summary are dropped (at least 7 cells stay). If the open day is older than the window, the window moves to it. One extra D1 query in `dailyData`.
- Week page: same strip with up to 8 ISO weeks ending this week; labels "Bu hafta", "Geçen hafta", otherwise "NN. hafta" plus a short range (at least 4 cells). Extra query in `digestData`.
- A round calendar button at the end opens the archive ("Tüm günler"/"Tüm haftalar"); a native date picker was skipped because it cannot dim days without content. Bottom prev/next cards stay. The open chip is scrolled to the middle on load; desktop (fine pointer) gets the same arrow buttons as the tag bar. No page-wide swipe: it would clash with the iOS back gesture.
- `.wk-n` already existed (theme counts), so the strip uses only `.dsw-*` classes (first deploy f012b4cf had the selected week's range muted; fixed in 315904a4).
- Local axe: 0 violations on day and week pages. Live checked at 500 px on 2026-12-17 and 2026-w50.

## 2026-12-18 10:20 (Istanbul) · home and story UX review, quieter notes
- Live checked at 500 px: summary row about 105 px tall (the old daily card was about 300 px), the next featured slide peeks, story action row fits on one line, cover pill and one-line AI note show. Deployed as c2c56841 (an intermediate deploy 0710ad80 had the tiles with the big icon).
- Owner asked for an independent UX review (Apple HIG plus news-site habits) of the home top, the featured slider and the share position, and for calmer AI/voice notes.
- Home: the big daily card and the weekly notice are replaced by one summary row of compact tiles (daily: icon, date, two-line title, own listen button; weekly: latest digest, "Yeni" badge for 7 days). They open the full page directly; no popup, because a preview sheet would add a step and repeat the page. One tile spans the full width; tiles stack below 360 px or at the largest text size. Order: hero, summary row, featured slider, company strip, tag bar, list. The weekly chip is left out of the home tag bar (the tile covers it).
- Featured slider on phones (max-width 520 px): slides 88% wide with a 10 px gap so the next one peeks, height clamp(360px, 92vw, 440px), no autoplay and no pause button (WCAG 2.2.2). app.js measures the slide step instead of the track width.
- Story page: the full share block stays at the end; a round share button (system share sheet, else copy link with a status line) sits in the listen/favorite row, and the favorite button there is icon-only.
- Notes: the cover note is a small pill on the image ("Otomatik üretilmiş görsel"), the AI note under sources is one short line with an info icon and still names Claude, and the daily page's device-voice tip is shorter and hides once a voice is chosen. All three stay visible; only their weight changed.
## 2026-12-18 09:35 (Istanbul) · health and medicine section

- New topic tag `health` ("Sağlık ve tıp" / "Health & medicine" / "Gesundheit & Medizin", migration 0013) with its own section page `/tr/saglik`, `/en/health`, `/de/gesundheit`, built like the developer section (`SECTION_TAGS` in src/worker.js). Articles with the tag get the section in their breadcrumb (developer wins if both).
- Tab `health` (red heart icon) added to TABS in src/render.js and public/prefs.js after favs; new users see it at the top of the More list, saved tab orders get it appended to More. Sitemap entries added.
- Six existing stories tagged by hand (MedGemma 2, CellGemma, Outbreak Resilience, EmbeddingGemma for Biomedicine, Claude Conjectures, AlphaFold Kinome).
- Routines tag new stories through docs/EDITORIAL.md "Health and medicine"; no routine prompt change needed because both prompts defer to the docs.
- Deploy route B: 17 assets, 3 uploaded, cron kept. Live check: /tr/saglik lists the 6 stories, tag chips show, More menu has "Sağlık ve tıp".

## 2026-12-18 00:25 (Istanbul) · daily summary, voice picker, pronunciation

- Daily summary ("Günün özeti" / "Daily brief" / "Tagesüberblick"): one page per day `/{lang}/gunun-ozeti|daily-brief|tagesueberblick/YYYY-MM-DD`, archive at the bare slug, card on the home page under the hero for 30 h, sitemap entries, in the More tab list. Written by the routine (20:33 run; 08:33 run fills yesterday if missing). Procedure: docs/DAILY.md. Tables: daily_digests, daily_digest_i18n (title, intro, speech), daily_digest_items, daily_digest_item_i18n (migration 0012). No push for daily summaries.
- Read-aloud: src/pronounce.js `sayable()` rewrites every data-tts text with a per-language list (built-in BASE plus D1 `pronunciations` rows, cached 10 min). The daily summary has its own speech script (`speech`) written for listening.
- Voice: app.js ranks device voices (premium/enhanced/natural first, compact last) and Settings › Sesli okuma lets the reader pick and test one (localStorage `tts-voice-<lang>`), with a guide for downloading better voices (iOS: Erişilebilirlik › Sözlü İçerik › Sesler).
- Push: `src/push.js` now picks the highest featured rank (ORDER BY featured_rank DESC).
- Deploy used route B (scripts/build_deploy.sh + scripts/cf_deploy.js), first real run of the reconstructed cf_deploy.js: 17 assets, 5 uploaded, cron kept. Live checks done: styles/app served as CSS/JS, /tr/gunun-ozeti and /en/daily-brief show the empty state, Settings voice pane works, 500 px layout fine, cron ran at 21:15 UTC.
- Server-side neural voice not added: Workers AI TTS needs Workers AI turned on, MeloTTS is deprecated (Nov 20, 2026) and its documented languages do not include Turkish, Aura covers English/Spanish only, and storing audio files would need R2 (payment method). Piper (offline, free) has Turkish and German voices but needs a build/deploy step the routine does not have. Revisit only if Anıl asks.

## 2026-12-18 00:10 (Istanbul) · handoff docs

- Added docs/HANDOFF.md (map, accesses, who writes what, health checks), docs/ROUTINES.md (cron steps, routine IDs, full prompts, recreate steps), docs/DEPLOY.md (routes A/B, checks, rollback, migrations, secrets), scripts/build_deploy.sh, scripts/cf_deploy.js, scripts/axe_check.mjs, package.json.
- A repo-only handoff test by a separate agent found 22 gaps; fixed in the docs: draft-first inserts (status draft, publish last), foreign-key order, hard editorial cases (Google vs Google DeepMind, primary page, updated pages, variants, previews, hiding a story), weekly bounds in Istanbul time, coverage findings go in the run's post, limit estimates per page view, consent country list, beacon token vs site tag, Time Travel via API.
- This file reordered: newest first again (Dec 17 entries had been appended at the bottom and inside the first-release section).
- Code not changed. (push.js order fixed in the 00:25 entry.)

## 2026-12-17 23:10 (Istanbul) · Analytics with consent, notifications ready
- Google Analytics G-RJM7HB46X4: cookie banner (Accept / Decline, equal), nothing loads before Accept, Settings toggle, privacy page `/tr/gizlilik`. Cookieless counter unchanged.
- Web push via FCM prepared (docs/PUSH.md): settings toggle in the installed app, tokens + language in D1 (migration 0011), sw.js shows notifications. Sending waits for the `FCM_SA` secret, which Anıl adds himself. Rules: featured stories, max 2 a day, plus the weekly digest.
- Epoch AI turned off in the cron: epoch.ai answers range requests with HTTP 200 (whole file).
- Assets: styles.css v28, app.js v27, push.js v1, sw v32.
- 2026-12-17 23:20 (thread): Analytics by country: cookie banner only in consent countries (EU/EEA, UK, CH, TR per KVKK cookie guide), on by default elsewhere via /api/geo; privacy page updated. One-time notification question in the installed app after the banner. styles v27, app v26, sw v31.
- 2026-12-17 23:30 (thread): fixed unstyled site after the 23:14 deploy (assets uploaded without content type); re-uploaded with types and bumped styles v28, app v27, sw v32 so phones fetch fresh files.
- 2026-12-17 23:59 (thread): "Daha fazla" tab (bottom bar on phones, header menu on wider screens) and reader-editable tab order (Settings > Sekmeleri düzenle). Model timeline renamed "Model çıkışları" / "Model releases" / "Modellstarts", new slugs model-cikislari|model-releases|modellstarts, old slugs 301. Fixed the duplicate `timeline` i18n key (article "developments" heading showed the page name). Settings rebuilt iOS-style with sub-pages. Search icon now in the phone header. styles v30, app v28, prefs v2, sw v34, offline v29.

## 2026-12-17 23:00 (Istanbul) · glossary, model timeline, read marks
- Glossary: 27 terms written by us in tr/en/de (migration 0010). Story bodies link the first mention of each term (max 12 per story) at render time; a tap shows a bubble, `/{lang}/terimler|glossary|glossar` lists all. Routine adds new terms (EDITORIAL.md "Glossary").
- Model timeline: `/{lang}/model-takvimi|model-timeline|modell-zeitleiste`, 16 launches Dec 1-16 with official source dates (from our articles), kind filter chips, best ratings rank; ratings page links matching models to their timeline entry. Routine adds launches (EDITORIAL.md "Model timeline").
- Read marks: opened stories saved in localStorage `read-v1` (this device only), cards/slides dimmed with an "Okundu" label.
- Footer: weekly · model timeline · glossary · about · RSS · sitemap.
- Web push (Firebase) postponed by Anıl; not started.

## 2026-12-17 (during the day: strips, icons, settings, iOS launch, ratings)

- 2026-12-17: desktop scrolling for horizontal strips (company stories + tag bar): app.js wraps `.stories`/`.tagbar` in `.hs-wrap` and adds arrow buttons (`.hs-btn`, hidden at the ends), vertical wheel → sideways, mouse drag. Only when `(hover: hover) and (pointer: fine)`; touch screens untouched. Assets now styles v=21, app v=19, sw v22. Rule: every CSS/JS change, hotfixes included, bumps ?v= and the sw VERSION (the sw serves CSS cache-first).

- 2026-12-17: company icons. tags.site (migrations/0009_org_sites.sql) holds each company's own host; GET /logo/<slug> (src/logo.js) fetches the icon that site declares (raster only, unchanged, cached a week at the edge) and pages show it over the lettered badge once it loads. Apple stays lettered. Versions now styles v=22, app v=21, sw v24.
- 2026-12-17 (evening): header language menu replaced by a settings sheet (gear): language, text size (html[data-ts] → --fs multiplies every font size), pinch-zoom switch (default off only in the installed app; touch-action manipulation everywhere stops double-tap zoom). public/prefs.js applies saved settings before first paint. Read-aloud player got previous/next section (sections = "## " parts, else paragraphs; data-tts uses blank lines between sections) and 10 s back/forward (estimated as words: 2.6 words/s × speed, word events where the engine sends them). Favorites: star on story pages and cards, list only in localStorage (favs-v1), /tr/favoriler page + 5th tab. Versions: styles v=23, app v=22, prefs v=1, sw v25.
- 2026-12-17 (late): iOS launch images redrawn (scripts/splash.py, Pillow + Inter): large icon over a soft glow plus the "AI Haber" wordmark, because the old one (small icon on #0a0c11) looked like a blank black screen. New files lived in public/splash/v2/ (since replaced by v3, see the next entries) so iOS fetched them again; the old public/splash/*.png and scripts/splash.mjs are gone. iOS reads launch images only when the app is added to the home screen, so changes need a remove and re-add.
- 2026-12-17 (later): the v2 PNGs still did not show on Anıl's iPhone 15 Pro Max (pure #000 launch, not even the page colour). Changes to remove every difference from the widely used generator output: launch images are now baseline RGB JPEGs in public/splash/v3/ (no palette PNG), media queries without the `screen and` prefix, the startup links come after the apple-mobile-web-app-* metas, and the Turkish manifest's start_url is /tr/?source=pwa (no 302 from / on cold start). sw v27.
- 2026-12-17 (evening): iOS cold start still pure black after v3 splash. Added an inline boot screen (#boot, logo + name, shown only in display-mode standalone, hidden by styles.css once it loads); its CSS hash is in the CSP style-src. Service worker v28: a page load that takes over 2.5 s shows the saved copy. Diagnostic pages /ios-test-a (one startup-image link, no media query, no manifest) and /ios-test-b (one link with the 430x932@3 query). styles.css v24.
- 2026-12-17 (18:35): Test A (one startup link, no media) worked on Anıl's iPhone 15 Pro Max. Main site now ends its startup links with the same unconditional link (/splash/v3/1290x2796.jpg). If Test B (sized query) fails, drop the sized links.
- 2026-12-17 (18:40): Test B (sized media query) showed no launch image; Test A (no query) did. Main site now has only the unconditional link; the sized links, their images and the test pages are gone. scripts/splash.py now renders only 1290x2796.jpg.

**2026-12-17 19:40 — more rating boards**
- Ratings page: added six more boards from the same LMArena Hugging Face dataset (CC BY 4.0): search_style_control, document_style_control, image_edit, text_to_video, image_to_video (ids lmarena-search, -docs, -edit, -t2v, -i2v). A board shows only once it has rows; failures land in feed_state as ratings:<id>.
- ratingsDue now also runs when a board has no feed_state row yet, so a new board is fetched at the next cron tick instead of waiting 12 h.
- Not added: Artificial Analysis (site terms allow personal non-commercial use only and forbid republishing/scraping; its API needs an account and separate terms), Aider leaderboard (stale, no licence). Epoch AI data is CC BY 4.0 but ships as a zip; parsing it within the free-plan CPU limit is untested, so it is a suggestion, not live.

**2026-12-17 22:45 — ratings: open-models switch, categories, Epoch step 1**
- Ratings page: "Yalnızca açık modeller" switch (localStorage ratings-open) hides proprietary rows; a board with no open model in its top 25 says so.
- Text board: per-category top 10s (coding, maths, languages…) from the same LMArena dataset and publish date, stored as board "lmarena-text~<category>"; a select picks one list (all show without JS). Unknown category ids show their dataset name in English; add names to CAT_NAMES in src/ratings.js.
- Epoch AI (CC BY 4.0) step 1: src/epoch.js lists the zip's entries with HTTP range requests (no full download) into feed_state rows "epoch-file:<name>", at most once a day. Nothing is shown on the site yet; step 2 reads only the needed entries. Only Epoch's own runs may be shown (external runs keep their own licences).
- OpenRouter: not used. Its terms (§7.5, §12) forbid scraping/copying and grant no licence to its data.
- Assets: styles.css v25, app.js v24, sw v29.

## 2026-12-17 (featured up to 10, companies and labs)

- Up to 10 stories can be featured at once (`FEATURED_MAX = 10` in src/worker.js); EDITORIAL.md says to end the lowest-ranked one first when 10 are featured. Slider dots shrink when there are more than 6.
- Company and lab tags: migration 0008 adds `tags.kind` (`topic` or `org`), `mark`, `logo`, `match`, and 21 org tags. Articles are linked at position 10+ by matching `organization` against `match`; 49 links, every article has one.
- `linkOrgTags` runs every cron and links stories from the last 3 days, so the daily routine needs no change.
- `/tr/firmalar`, `/en/companies`, `/de/firmen`: grid of companies and labs with counts, chip at the end of the tag bar. Org tag pages show a badge hero; article pages show org chips after topic chips. Popular tags list topics only.
- Badges are our own coloured lettered marks (SVG, CSP-safe). Real logos only from official files the owner supplies: put them in public/logos/ and set `tags.logo`.
- Home page company strip (`orgStrip` in src/worker.js, classes `.stories` / `.ostory`): round badges between the slider and the latest stories, sideways scroll, top 16 by story count, coloured ring when the company has a story in the last 48 h, last circle opens the companies page. Note: `.story` is the article page class, do not reuse it.
- Caching (checked Dec 17): every page goes through `caches.default` with the deploy id in the key (lists 5 min, articles 30 min); static files come from Workers static assets, which do not count as Worker requests. Usage Dec 16 was 2,572 Worker requests (free limit 100,000 per day).
- Assets v=20, service worker v20.

## 2026-12-16 (coverage audit after the missed OpenAI Skydive story)

Why stories were missed:
- OpenAI's "Meet Skydive" (Dec 14) was in `feed_items` but marked `ignored`, most likely judged by its title alone; the inbox stored no description.
- The feed reader only started on Dec 16 and keeps items of the last 3 days, so Dec 1 to 13 depended on the manual backfill, which missed several Google, OpenAI, NVIDIA, AWS, DeepSeek and Microsoft stories.
- The `google-ai` feed (blog.google/technology/ai) misses most of Google's AI posts, which now live under /innovation-and-ai/. PyTorch's blog feed returned 404 and its GitHub release feed was flooded with CI tags.
- No feeds for Mistral, Microsoft's main blog or the NVIDIA newsroom.

Done:
- Added 14 articles with source dates (`data/audit-2026-12-16/`): OpenAI Skydive, Dynamic Weird Machine Programming, dots expansion; Gemini Live 1 / Duplex 1 (featured until Dec 18 20:00), Gemini 4 Live, Gemini agent, Nano Banana 3, Lyria 4, CellGemma; DeepSeek V4.1 Flash 1214; NVIDIA Nemotron 4 open models; AWS Trainium3SR; AWS · Anthropic on-premises Claude; Microsoft "AI safety can't wait".
- Feeds: new `google-blog` (blog.google/rss filtered to AI paths), `microsoft`, `mistral`, `nvidia-news`; PyTorch blog moved to /feed/; `gh-pytorch` replaced by PyPI releases (`pypi-torch`); release filter drops `viable/` and `trunk/` tags.
- Migration 0007: `feed_items.summary` (first 600 characters of the feed description).
- EDITORIAL.md: never ignore by title alone; cap limits writing, not reading; list of newsrooms without feeds; weekly coverage check (also Step 0 in WEEKLY.md).

Open:
- Check `feed_state` for the new feeds after a few cron runs (xAI and Qwen have no usable feed).
- Not added (medium importance): OpenAI violence interventions, OpenAI cryo-EM benchmark, Anthropic "Measuring model capabilities for pacing the frontier", Mistral Crash Dynamics, DeepMind CANOS grid models, Meta AI-assisted privacy vulnerability discovery, OpenAI-AWS and OpenAI-Salesforce partnerships.

## 2026-12-16 (fifth batch, backfill, weekly digest, share, scale)

Done:
- Backfill of Nov 30 to Dec 13: 18 articles (31 in total), source dates, no duplicates (`data/backfill-2026-12-01-13.json`).
- Date rule: `published_at` is the official source's time (EDITORIAL.md). Fixed 7 existing dates. Lists, feeds and sitemaps newest first, ties by id.
- Slider only for articles published in the last 72 hours; `featured_until` counted from the source date. Breaking badge only for 72 hours.
- Page transition loading (iOS fix): blurred veil with spinner, painted before navigating (Dec 16, 19:40).
- Weekly digest (migration 0005, `src/weekly.js`, docs/WEEKLY.md): digest pages, archive, home card, tag-bar chip, footer link. Published 2026-w49 (Nov 30 to Dec 6) and 2026-w50 (Dec 7 to 13). The Sunday 17:47 routine writes the next ones.
- Share: one row of 44 pt icon buttons (system share, copy link, X, LinkedIn, WhatsApp, Telegram, email) with tooltips, names for screen readers and copy feedback.
- Tab bar: nearly opaque with a fade under it; page bottom padding so content never sits behind it.
- Scale: keyset pagination, new indexes, sitemaps in 2000-URL parts (see CLAUDE.md, Caching and limits).
- Service worker v10 precaches with `cache: 'reload'`; assets v=9.

- Developer articles (tag `developer`) now highlight the Developers tab: `layout()` takes an optional `section`.
- Home: the big weekly card is replaced by a slim notice above the tags for 7 days after a digest, closable per week (assets v=10, SW v11).

Open:
- Web push (Firebase) not built; handled outside this repo for now.

## 2026-12-16 (fourth batch, fixes and HIG review)

Done:
- Fixed the unstyled site after the 18:05 deploy: assets were uploaded without a content type. Deploy now sets types.
- Tab bar missing on the ratings page: stale edge-cached HTML from before the redesign. The edge cache key now includes the deploy version id, so a deploy refreshes all pages at once.
- iOS install: the share-sheet step was tried and removed (iOS's web share sheet has no Add to Home Screen). The steps sheet now points at Safari's own Share button (bottom on iPhone, top right on iPad). Assets v=7, service worker v8.
- Loading bar for page transitions (only after 150 ms) and launch screens for the installed app (iOS launch images, Android from the manifest).
- Independent Apple HIG review applied (see CLAUDE.md, UI rules). EN/DE bylines no longer show "ve diğerleri".
- axe: 0 violations on 17 page types and overlays.

Open:
- Developer articles still highlight the News tab. (Fixed in the fifth batch.)
- Web push (Firebase) not built; waiting on the owner's decision.

## 2026-12-16 (third batch, app-like UI)

Done:
- Read-aloud player has a visible close (×) button; closing hides the bar first, then stops speech (iOS resume-before-cancel, watchdog if onend never fires).
- Bottom tab bar on phones (News, Developers, Ratings, Search); About moved to the footer; back button inside the installed app.
- "Install as an app": one-tap on Chromium, steps sheet on iOS (Share → Add to Home Screen) and other Android browsers; hidden when installed; banner dismissal remembered 30 days.
- New original logo and icons (spark + signal arcs), `og.png` share image (was referenced but missing).
- Brand name and remaining strings per language (AI Haber / AI News / KI-News), per-language manifests, breadcrumb label.
- axe: 0 violations on 17 page types, also with banner, sheet and player shown.

## 2026-12-16 (second batch)

Done:
- Featured slider on the home page (`featured_until`, `featured_rank`), date-ordered list below it.
- PWA: manifest, icons, service worker with offline page.
- Ratings page from the LMArena dataset (CC BY 4.0), other leaderboards linked only.
- Open-source and developer feeds; per-run cap and variety rules in EDITORIAL.md.
- Licensed figures (`media`, `article_images`) with alt text and captions per language; read-aloud reads them.
- "Liquid glass" design (dark, AA contrast, reduced-transparency and reduced-motion fallbacks), language switcher with flags.
- German (`de`) everywhere: UI, slugs, hreflang, sitemaps, voice, tag names; 6 existing articles backfilled (`data/backfill-de.sql`).
- SEO: per-language meta, canonical, hreflang + x-default, Open Graph, Twitter, JSON-LD NewsArticle + BreadcrumbList, sitemap index + per-language sitemaps, robots.txt.
- Read-aloud player: play, pause, stop, speed 0.75x-2x saved on the device.
- "For developers" section (tag `developer`).
- Share (Web Share API + plain links, no trackers) and FTS5 search with highlighting; related articles by tag.
- Edge caching with `s-maxage`; `/api/recent` for dedup.
- Cloudflare Web Analytics (cookieless), noted on the about pages.
- Own cookieless daily unique-device counter (Dec 16 evening): `POST /api/hit` beacon, D1 tables `stat_*` (migration 0006), owner page `/stats`, cron rollup deletes daily ids. See docs/STATS.md.
- axe: 0 violations on 17 page types.

Open:
- The daily routine (08:33 and 20:33 Istanbul) must follow the new EDITORIAL.md: write tr/en/de, prefer developer stories, use `/api/recent`, set featured.
- Optional: connect the GitHub repo to Workers Builds so pushes deploy automatically (needs the Cloudflare GitHub app, owner's decision).

## 2026-12-16 (first release)

Site live at ai.senel.tr on Workers + D1 free tier, TR/EN, 6 seed articles, cron polling official feeds, daily routine writing articles.
