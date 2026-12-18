# Daily summary ("Günün özeti" / "Daily brief" / "Tagesüberblick")

This file is the whole procedure for the daily summary. Read `docs/EDITORIAL.md` for the general writing rules (own words, official sources, no copying). Tables: `migrations/0012_daily.sql`. Code: `src/daily.js` (pages), `src/pronounce.js` (read-aloud pronunciations).

## What it is

Once a day the site publishes a short summary of that day's AI news in Turkish, English and German: a title, a 2-3 sentence intro, 3-8 items (each one of our own articles plus a one or two sentence blurb) and a **speech script**, a separate text written to be listened to. Readers can read it or tap "Özeti dinle" and hear it with the player.

Pages (built by the Worker from the rows; nothing else is needed):
- Day: `/tr/gunun-ozeti/2026-12-17`, `/en/daily-brief/2026-12-17`, `/de/tagesueberblick/2026-12-17`
- Archive: the same path without the date (`/tr/gunun-ozeti`). It is also a tab ("Bugün" / "Today" / "Heute"), in the More list by default.
- Home: the newest published summary shows as a compact tile in the summary row at the top of the home page for 30 hours after `published_at`: its title (two lines at most), a separate listen button and a link to the day page. The latest weekly digest sits beside it. Keep the title short so it reads in two lines.
- Sitemap and structured data are added automatically.
- **Notification:** the daily summary is the default notification of the day (owner's rule, 2026-12-18). `daily_digests.push`: leave it NULL and the Worker sends it when the summary has 3 or more items; set `1` to send a smaller one that still matters, `0` for a day with nothing a reader would want to be told about (then say so in the run's post). Sending happens between 09:00 and 21:30 in each language's zone; a summary published later goes out at 09:00 the next morning if it is no older than 16 hours. Rules: docs/PUSH.md "Sending rules".

## Which run writes it, and which day

- **The 20:33 Istanbul run writes it**, after it has finished and published that run's stories (docs/EDITORIAL.md steps 1-6), so the evening stories are in it.
- `id` = today's date in Istanbul, `YYYY-MM-DD`. `published_at` = the time of the run, UTC, `YYYY-MM-DDTHH:MM:SSZ`.
- The day's articles are those with `published_at` from `<yesterday>T21:00:00Z` to now (Istanbul is UTC+3 all year, so that is from Istanbul midnight).
- **Missed day:** the 08:33 run checks `SELECT id FROM daily_digests WHERE id = ?` with yesterday's Istanbul date. If there is no row and yesterday had at least 2 articles, it writes yesterday's summary (id = yesterday) with the same steps. Otherwise the 08:33 run does nothing here.
- **Quiet day:** fewer than 2 published articles that day means no summary. Say so in the run's post.
- **Already written:** if today's row exists and is `published`, the run only rewrites it when the 20:33 run added a story that belongs in it; then run step 4 again from the top (it is idempotent).

## Step 1: read the day's articles

D1 query API of database `b3185182-2b91-4e23-be59-7456c47f1e1d` (account `79e99b4e97555f88f9e93c353e1d0ff9`): `POST /accounts/{account}/d1/database/{db}/query`, body `{"sql": "...", "params": [...]}`, one statement per call, values only as `params`.

```sql
SELECT a.id, a.story_id, a.kind, a.organization, a.published_at, a.featured_rank, a.featured_until,
       en.title, en.summary
FROM articles a JOIN article_i18n en ON en.article_id = a.id AND en.lang = 'en'
WHERE a.status = 'published' AND a.published_at >= ? AND a.published_at < ?
ORDER BY COALESCE(a.featured_rank, 0) DESC, a.published_at DESC
```
params: `["<yesterday>T21:00:00Z", "<today>T21:00:00Z"]` (Istanbul dates).

Read `article_i18n` (`summary`, `body`) in all three languages for the items you pick. The summary uses only facts that are in our articles.

## Step 2: choose and order

- 3-8 items. Featured stories first (highest `featured_rank` first), then the other important ones: major releases, security incidents, policy decisions, results that affect developers. A quiet day can have 2-3 items; never pad.
- Several articles of the same story (`story_id`) become one item: use the newest.
- `position` = importance, 0 is the most important.

## Step 3: write the text (tr, en, de)

Own words, natural in each language, no links, email addresses, phone numbers or markdown in any field. Numbers exactly as the article gives them; claims attributed to their source ("OpenAI says...").

- `title`: up to about 90 characters, names the one to three biggest things of the day. Example: "OpenAI opens GPT-5.2 to everyone, NVIDIA shows a new chip".
- `intro`: 2-3 sentences, up to about 350 characters: what defined the day.
- `blurb` per item: 1-2 sentences, up to about 200 characters, following the two-reader rule (docs/EDITORIAL.md "Article structure"): the first sentence in plain words, the second (optional) the one striking concrete detail.

### Speech script (`speech`)

The device voice reads this aloud. It is written for the ear, not copied from the page:
- Open with one line naming the day: "Günün yapay zeka özeti, 17 Aralık Çarşamba." / "Your AI brief for Wednesday, 17 December." / "Ihr KI-Überblick für Mittwoch, 17. Dezember."
- Then one paragraph per item, in item order, separated by a **blank line**. The player treats each paragraph as a section (previous/next section buttons), so keep one story per paragraph.
- End with one short line, e.g. "Ayrıntılar ve kaynaklar sitede." / "Details and sources are on the site." / "Details und Quellen finden Sie auf der Seite."
- Short sentences, at most about 20 words. One idea per sentence. 150-300 words in total (one to two minutes).
- No brackets, slashes, arrows, ampersands, emoji, URLs or lists. Write symbols as words: "yüzde 12" / "12 percent" / "12 Prozent"; "3 milyar dolar" / "3 billion dollars".
- Version numbers stay as written ("GPT-5.2"); the site drops the hyphen before a number so the voice does not say "tire". Dates in words ("17 Aralık").
- Explain abbreviations a listener may not know on first use, in plain words ("büyük dil modeli", "large language model"). Write names and abbreviations the normal way (OpenAI, GPT, API): the site swaps them for how they should sound (next section), so never write phonetic spellings into `speech` yourself.
- Same facts as the written text; nothing that is not in our articles.

## Step 4: pronunciations (when needed)

The site rewrites every read-aloud text with a pronunciation list before the voice gets it: the base list in `src/pronounce.js` plus the D1 table `pronunciations (lang, term, say)`. A D1 row wins over the base entry for the same term.

When the day's text (or a new glossary term, docs/EDITORIAL.md "Glossary") has a name or abbreviation that a Turkish or German voice would spell out or read wrongly and it is in neither list, add it:
```sql
INSERT OR IGNORE INTO pronunciations (lang, term, say) VALUES (?,?,?)
```
- Check first: `SELECT lang, term, say FROM pronunciations WHERE term = ?`, and search `src/pronounce.js` for the term.
- `term` exactly as it is written in text. A term with a capital letter matches only with that case; an all-lowercase term matches any case. It matches whole words only. Add plural or inflected forms only when they are written differently (e.g. "LLMs").
- `say` = how the voice should say it, spelled for that language's voice. Turkish: English letter names as heard ("Ey", "Bi", "Si", "Di", "İ", "Ef", "Ci", "Eyç", "Ay", "Cey", "Key", "El", "Em", "En", "O", "Pi", "Kyu", "Ar", "Es", "Ti", "Yu", "Vi", "Dabılyu", "Eks", "Vay", "Zi"), names as they sound ("Antropik", "Gugıl"). German: German letter names ("A Pe I") or English-sounding spellings ("Maikrosoft"). English rows are rarely needed.
- Usually `tr` and `de`; add `en` only when an English voice gets it wrong too.
- Acronyms read as a word stay as they are (NASA, RAG). When unsure, leave it out: a wrong entry is worse than none.
- New rows are used within about 10 minutes (per Worker instance) and on pages after their cache expires (up to 30 minutes).

## Step 5: write to D1

One API call per statement, in this order, exact SQL. Draft first, published at the end; if any call fails, run all of them again from the top.

1. `DELETE FROM daily_digest_item_i18n WHERE digest_id = ?` params `[id]`
2. `DELETE FROM daily_digest_items WHERE digest_id = ?` params `[id]`
3. ```sql
   INSERT INTO daily_digests (id, published_at, status) VALUES (?, ?, 'draft') ON CONFLICT(id) DO UPDATE SET published_at = excluded.published_at, status = 'draft', updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
   ```
   params `[id, published_at]`
4. For each language `tr`, `en`, `de`:
   `INSERT OR REPLACE INTO daily_digest_i18n (digest_id, lang, title, intro, speech) VALUES (?,?,?,?,?)` params `[id, lang, title, intro, speech]`
5. For each item in order (`position` 0, 1, 2 ...):
   `INSERT INTO daily_digest_items (digest_id, article_id, position) VALUES (?,?,?)` params `[id, article_id, position]`
   then for each language:
   `INSERT INTO daily_digest_item_i18n (digest_id, article_id, lang, blurb) VALUES (?,?,?,?)` params `[id, article_id, lang, blurb]`
6. Check:
   ```sql
   SELECT d.status,
     (SELECT count(*) FROM daily_digest_i18n x WHERE x.digest_id = d.id) AS langs,
     (SELECT count(*) FROM daily_digest_items i WHERE i.digest_id = d.id) AS items,
     (SELECT count(*) FROM daily_digest_item_i18n b WHERE b.digest_id = d.id) AS blurbs
   FROM daily_digests d WHERE d.id = ?
   ```
   Expect `langs = 3` and `blurbs = 3 × items`. If not, run steps 1-5 again.
7. `UPDATE daily_digests SET status = 'published', updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?` params `[id]`

`article_id` must be an existing `articles.id` (foreign key). The home page is cached for up to 5 minutes and day pages for up to 30 minutes; nothing needs purging.

## Step 6: post

In the run's post in the main chat, add one line: the Turkish title and `https://ai.senel.tr/tr/gunun-ozeti/<id>`.

## Fixing or hiding a summary

- Fix: change the rows (or run step 5 again) and it shows within 30 minutes.
- Hide: `UPDATE daily_digests SET status = 'hidden' WHERE id = ?` removes it from the home card, archive, sitemap and its page. Only when the owner asks or it breaks the rules here; say so in the run's post.
- Wrong pronunciation: `UPDATE pronunciations SET say = ? WHERE lang = ? AND term = ?`, or `DELETE` the row (deleting a pronunciation row is allowed; it is not content).

## Voices (what readers hear)

Read-aloud uses the reader's own device voice (Web Speech); nothing is generated on the server. `public/app.js` picks the best voice the device offers for the language (Premium, then Enhanced, then Natural/Neural, then Google voices) unless the reader chose one in Settings > Read aloud, which also has a test button and short instructions for downloading a better voice on iPhone, Mac, Android and Windows. A server-made audio file would sound better but is not free at this scale; see docs/STATE.md for the research.

- Day pages open with a day strip (`nav.dsw`, last 21 days, "Bugün"/"Dün", empty days dimmed) and a calendar button to the archive. Logic: `dayStrip` in src/daily.js.
