# Weekly digest ("Haftanın özeti" / "Week in review" / "Wochenrückblick")

This file is the whole procedure for the Sunday run. It is enough on its own: follow it step by step. Read `docs/EDITORIAL.md` for the general writing rules (own words, official sources, no copying).

## What it is

Every Sunday the site publishes one short summary of that week's important AI news, in Turkish, English and German. It has a title, a 2-3 sentence intro, and 6-15 items. Each item is one of our own articles plus a one or two sentence blurb, grouped by theme, and links to the full article. The site builds the pages, the home page card, the archive, the sitemap and the structured data from the rows; nothing else is needed.

Pages (built by the Worker):
- Digest: `/tr/haftanin-ozeti/2026-w50`, `/en/week-in-review/2026-w50`, `/de/wochenrueckblick/2026-w50`
- Archive: the same path without the week (`/tr/haftanin-ozeti`).
- Home: the latest digest shows as a compact tile in the summary row next to the daily tile, with a "Yeni" badge for 7 days after `published_at` (`summaryRow` in src/worker.js). The first chip of the tag bar and the footer also link to the archive. A new digest is also sent as a notification once (docs/PUSH.md). There is no featured flag for digests.

## Which week

Use ISO weeks: Monday to Sunday, numbered as ISO 8601 (`2026-12-07` to `2026-12-13` is week 50). The run happens on Sunday (17:47 Istanbul time = 14:47 UTC), so the week is the one that ends today.

- `id` = `YYYY-wNN` with the ISO year and a two-digit week (`2026-w50`, `2027-w01`). Careful near New Year: 2026-12-28 to 2027-01-03 is `2026-w53`, not 2027.
- `week_start` = Monday `YYYY-MM-DD`, `week_end` = Sunday `YYYY-MM-DD`.
- `published_at` = the time of the run, UTC, `YYYY-MM-DDTHH:MM:SSZ`.

Quick way to compute it (any language works; this is Python):
```python
import datetime as dt
today = dt.datetime.now(dt.timezone.utc).date()        # a Sunday
y, w, _ = today.isocalendar()
digest_id = f"{y}-w{w:02d}"
week_start = (today - dt.timedelta(days=6)).isoformat()
week_end = today.isoformat()
```

## Step 0: coverage check

Before choosing, do the weekly coverage check in docs/EDITORIAL.md ("Coverage check"): open the big labs' news pages for the last 7 days and write up anything major that is missing, so the digest is built on a complete week.

## Step 1: read the week's articles from D1

All calls go to the D1 query API of database `b3185182-2b91-4e23-be59-7456c47f1e1d` (account `79e99b4e97555f88f9e93c353e1d0ff9`): `POST /accounts/{account}/d1/database/{db}/query` with body `{"sql": "...", "params": [...]}`. Always pass values as `params`, never paste them into the SQL. One statement per call.

```sql
SELECT a.id, a.kind, a.organization, a.published_at, a.featured_rank,
       en.title, en.summary,
       (SELECT group_concat(tag_slug) FROM article_tags t WHERE t.article_id = a.id) AS tags
FROM articles a JOIN article_i18n en ON en.article_id = a.id AND en.lang = 'en'
WHERE a.status = 'published' AND a.published_at >= ? AND a.published_at < ?
ORDER BY a.published_at DESC
```
params: `["<day before week_start>T21:00:00Z", "<week_end>T21:00:00Z"]`. `published_at` is stored in UTC, and Istanbul is UTC+3 all year, so these bounds are Monday 00:00 to Sunday 24:00 Istanbul time. Example for week 50: `["2026-12-06T21:00:00Z", "2026-12-13T21:00:00Z"]`.

If you need the detail of an article, read its `article_i18n` rows (`summary`, `body`) for all three languages. The digest summarizes our own articles; do not add facts that are not in them.

Blurbs follow the owner's two-reader rule (see "Article structure" in docs/EDITORIAL.md): the first sentence in plain words for anyone; where the article's `## Derinlemesine` / `## In depth` / `## Im Detail` section has a striking concrete detail (a benchmark result, a comparison, a number), the second sentence gives that one detail, exactly as the article states it. The full detail stays in the article.

If the week has fewer than 3 articles, do not publish a digest. Say so in the run's post and stop.

## Step 2: choose and order

- Pick the items that mattered most to a reader who follows AI: major model releases, security incidents, policy and regulation decisions, results many people will talk about, changes that affect developers. Skip minor product updates and anything that repeats another item.
- 6-15 items. Fewer is fine for a quiet week; never pad.
- Several articles of the same story (same `story_id`) become one item: use the newest article.
- `position` = importance, 0 is the most important. The page groups items by theme (and the "Kimin için özet?" switcher filters them by `articles.audience`) in the order the themes first appear, and keeps your order inside each theme. The archive card shows the first two, so the top items should be the week's headlines. The archive card and the home tile show the digest title.
- Theme for each item, exactly one of:
  - `models` new models and model updates
  - `developers` APIs, SDKs, coding tools, developer infrastructure
  - `safety` safety, security, alignment, evaluations
  - `policy` laws, regulators, standards, government
  - `research` papers, science, benchmarks, academic results
  - `industry` business, partnerships, compute, hardware

## Step 3: write the text (tr, en, de)

All three languages, own words, natural in each language (not word-by-word translations). No links, email addresses, phone numbers or markdown in any field: the page adds the links itself.

- `title`: up to about 90 characters. Name the two or three biggest things of the week, plain words, no clickbait. Example: "GPT-6.3 Astra, a new risk framework from NIST and new tools for agents".
- `intro`: 2-3 sentences, up to about 400 characters. What defined the week and why it matters.
- `blurb` per item: 1-2 sentences, up to about 220 characters. What happened and why it matters to the reader. Numbers exactly as the article gives them; claims attributed to their source ("OpenAI says...").

German is formal-neutral news language; Turkish uses everyday words (avoid unexplained English jargon).

## Step 4: write to D1

Run these statements in this order, one API call each, with these exact SQL strings. The digest is written as `draft` first and only made `published` at the end, so readers never see half a digest. The whole sequence is idempotent: if any call fails, run all of them again from the top.

1. `DELETE FROM weekly_digest_item_i18n WHERE digest_id = ?` params `[id]`
2. `DELETE FROM weekly_digest_items WHERE digest_id = ?` params `[id]`
3. ```sql
   INSERT INTO weekly_digests (id, week_start, week_end, published_at, status) VALUES (?,?,?,?, 'draft') ON CONFLICT(id) DO UPDATE SET week_start=excluded.week_start, week_end=excluded.week_end, published_at=excluded.published_at, status='draft', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now')
   ```
   params `[id, week_start, week_end, published_at]`
4. For each language `tr`, `en`, `de`:
   `INSERT OR REPLACE INTO weekly_digest_i18n (digest_id, lang, title, intro) VALUES (?,?,?,?)` params `[id, lang, title, intro]`
5. For each item, in order (`position` = 0, 1, 2 ...):
   `INSERT INTO weekly_digest_items (digest_id, article_id, position, theme) VALUES (?,?,?,?)` params `[id, article_id, position, theme]`
   then for each language:
   `INSERT INTO weekly_digest_item_i18n (digest_id, article_id, lang, blurb) VALUES (?,?,?,?)` params `[id, article_id, lang, blurb]`
5b. Interest summaries (see "Interest summaries" below): first
   `DELETE FROM weekly_digest_profiles WHERE digest_id = ?` params `[id]`, then for each profile you write and each language:
   `INSERT OR REPLACE INTO weekly_digest_profiles (digest_id, profile, lang, title, body) VALUES (?,?,?,?,?)` params `[id, profile, lang, title, body]`
6. `UPDATE weekly_digests SET status = 'published', updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?` params `[id]`

`article_id` must be an existing `articles.id` (a foreign key; the insert fails otherwise).

Alternative with the repo: save the digest as `data/weekly/<id>.json` (same format as `data/weekly/2026-w50.json`) and run `python3 scripts/weekly_to_statements.py data/weekly/<id>.json`; it validates the themes and languages and prints the same statements as `[sql, params]` pairs to send one by one.

## Interest summaries (per profile, since 2026-12-18)

The week page has a "Kimin için özet?" switcher (docs/PROFILES.md). General is the digest's `intro`. For each of the other profiles (`dev`, `ai`, `health`, `biz`) write a short summary of the same week for that reader, in tr, en and de:

- Write one for a profile only when at least one of the week's items has that key in `articles.audience` (read it in step 1: `SELECT id, audience FROM articles WHERE id IN (...)`). Skip a profile with no stories; its button then does not show.
- `title`: one line, up to about 90 characters, the two or three things that matter most to that reader.
- `body`: **at most 5 sentences, aim for 4** (owner's rule 2026-12-18: "Max 4-5 cümle"), up to about 650 characters, plain text (no links, markdown or line breaks needed; blank lines become paragraphs). What the week meant for that reader and what to look at below. Built only from the week's articles that fit the profile; same rules as the intro: own words, no new facts, numbers exactly as the articles give them, claims attributed.
- The list under it is filtered on the page by `articles.audience`; you do not choose items per profile.
- With the repo script, add them to the JSON as `"profiles": {"dev": {"tr": {"title": "...", "body": "..."}, "en": {...}, "de": {...}}, ...}`; `scripts/weekly_to_statements.py` emits the DELETE and INSERTs.
- If a week's stories have no `audience` yet (older weeks), set it first as EDITORIAL.md "Audience" says.
- Where it shows: right under the "Kimin için özet?" buttons, before the story list; `title` as a heading, `body` as the paragraph. It is in the same cached HTML as the rest of the page (one parallel query on an uncached render), and switching profiles makes no request.
- Examples with all four profiles: `data/weekly/2026-w49.json` and `data/weekly/2026-w50.json` (`"profiles"`).

## Step 5: check

```sql
SELECT d.id, d.status, d.published_at,
  (SELECT count(*) FROM weekly_digest_i18n x WHERE x.digest_id = d.id) AS langs,
  (SELECT count(*) FROM weekly_digest_items i WHERE i.digest_id = d.id) AS items,
  (SELECT count(*) FROM weekly_digest_item_i18n b WHERE b.digest_id = d.id) AS blurbs
FROM weekly_digests d WHERE d.id = ?
```
Expect `status = published`, `langs = 3`, `blurbs = 3 × items`. If not, run step 4 again.
Profiles: `SELECT profile, count(*) FROM weekly_digest_profiles WHERE digest_id = ? GROUP BY profile` should give 3 per profile you wrote.

The digest page is cached for up to 30 minutes and the home page for up to 5 minutes; nothing needs purging. A brand new digest has no cached page yet, so `https://ai.senel.tr/tr/haftanin-ozeti/<id>` shows it right away.

## Step 6: post

Post one short message in the main chat: the Turkish title, the number of items and the link `https://ai.senel.tr/tr/haftanin-ozeti/<id>`.

## Fixing or hiding a digest

- Fix text, items or interest summaries: update the rows in place (`weekly_digest_i18n`, `weekly_digest_items`, `weekly_digest_item_i18n`, `weekly_digest_profiles`), or run step 4 again with the same `id` **and the same `published_at`**. Never give a published digest a new `published_at`: that restarts the 7-day home notice and can send the digest notification again (push_log only remembers 48 hours).
- Hide: `UPDATE weekly_digests SET status = 'hidden' WHERE id = ?`. Pages then return 404 and the archive skips it.

## Schema

`migrations/0005_weekly.sql`: `weekly_digests` (id, week_start, week_end, published_at, status draft/published/hidden), `weekly_digest_i18n` (digest_id, lang, title, intro), `weekly_digest_items` (digest_id, article_id, position, theme), `weekly_digest_item_i18n` (digest_id, article_id, lang, blurb). `migrations/0015_profiles.sql`: `weekly_digest_profiles` (digest_id, profile dev/ai/health/biz, lang, title, body).

## Page layout

- Week pages open with a week strip (`nav.dsw`, last 8 ISO weeks, "Bu hafta"/"Geçen hafta", empty weeks dimmed) and a calendar button to the archive. Logic: `weekStrip` in src/weekly.js.
