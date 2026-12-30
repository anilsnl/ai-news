# Follow a story, new since the last visit (2026-12-30)

Owner's request 2026-12-30: readers can follow a story and see when it develops; the home page says how many stories are new since the last visit. Owner's hard rule for both: the cost must not grow with the archive, and there is a limit everywhere.

## How it works

- **Following lives on the device.** The "Takip et / Follow / Verfolgen" button on story pages (`followButton` in src/render.js, shown by public/app.js) stores `{ s: story_id, slug, t: title, lang, seen }` in localStorage `follow-v1`, at most 50 stories. `seen` is the newest `created_at` in the story when the reader followed it or last opened any of its articles (`data-latest` on `.story`).
- **One shared list for everyone:** `GET /api/developments?lang=tr|en|de` (src/extras.js) returns the newest development (`is_development = 1`) per story written in the last 45 days, at most 150 rows: `{ s, slug, c (created_at), t (title) }`. It is a site_cache snapshot `devs:<lang>` (recomputed when the cron sees a new story, otherwise at most every 6 h; the query uses `INDEXED BY idx_articles_created`) and the response is edge-cached for 10 minutes. It is the same for every reader; nothing about the reader is sent.
- The device fetches it only if it follows at least one story, at most every 30 minutes (localStorage `follow-chk-v1` keeps the last list), compares, then: a dot on the Favorites tab (`.tab-dot`), and the "Takip ettiğin haberler" section on the Favorites page (`.follows`), stories with a newer development first, linking to that development. Unfollow there or with the button.
- A development older than 45 days that the reader never opened is not shown as new any more. Stories with no development in 45 days simply show "no new developments".
- **Linking happens at write time:** the news routine gives a development the same `story_id` (docs/EDITORIAL.md step 2). For stories older than `/api/recent`'s 30 days it calls `/api/match` once per story it writes (at most 15 a run), so the cost follows the number of new stories, not the archive.

## New since the last visit

- localStorage `visit-v1 = { last, prev }`: when the site opens in a new browser session (sessionStorage `visit-s` not set), `prev = last` and `last = now`. Reloads in the same session keep the same baseline.
- On the home page, every card and slide carries `data-c` (the article's `created_at`). public/app.js counts the stories on the page written after the baseline, adds a "Yeni / New / Neu" badge to them and fills `.since-visit` ("Son girişinden beri N yeni haber"). If every story on the first page is new and there is an older page, it says "more than N". It counts only what the page shows; no request.

## The cost rule

This is the one per-reader feature that makes a request, so it is written down: the request goes to a list that is identical for everyone and edge-cached, only from devices that follow something, at most twice an hour. The owner agreed to this design on 2026-12-30. Never add the followed story ids or anything else per reader to the URL.

## Limits (change here and in code together)

| What | Limit | Where |
|---|---|---|
| Followed stories per device | 50 | `MAX` in app.js |
| Device check | every 30 min | `EVERY` in app.js |
| Developments window / rows | 45 days / 150 | `DEV_DAYS`, `DEV_MAX` in src/extras.js |
| Archive check per run | 15 calls, 6 words, 8 results | docs/EDITORIAL.md step 2, `apiMatch` |
