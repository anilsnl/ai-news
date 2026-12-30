# Editorial routine (daily digest + breaking news)

The site never copies text or images. Every article is written fresh, in **Turkish, English and German** (`tr`, `en`, `de`), from official sources.
Most readers are software developers: favour developer stories (see "For developers" below).

## How much to publish (no news dump)

The routine runs every 12 hours (08:33 and 20:33 Istanbul). Per run:
- At most **8 new articles**, and at most **2 from the same organisation**.
- Aim for variety across the run: frontier labs, research and universities, **open-source AI**, developer tools, policy. Skip a story rather than publish a weak one.
- Open-source releases (GitHub release feeds) only for a major or notable minor version with a real change (new model support, big speed-up, breaking change). Never for patch releases, release candidates or nightly builds.
- `feed_items` is an inbox, not a to-do list: mark everything you don't write up as `ignored`.
- **Never ignore an item by its title alone.** Titles like "Meet Skydive" hide major launches (that one was a new ChatGPT computer-control product and was missed on Dec 16). Read `feed_items.summary`; for any item from a frontier lab (OpenAI, Google / DeepMind, Anthropic, Meta, Microsoft, NVIDIA, Mistral, DeepSeek, xAI, Apple, Amazon) whose summary does not settle it, open the page before deciding. A first-party product or model launch from these labs is never skipped for being "only a product".
- The per-run cap of 8 limits new writing, not reading: if more important items are waiting, keep them `new` for the next run instead of marking them `ignored`.

## Allowed sources

First-party only: company blogs and newsrooms (Anthropic, OpenAI, Google / Google DeepMind / Google Research, Meta AI, Microsoft Research, NVIDIA, Hugging Face, Mistral, AWS, Cloudflare...), university and lab sites (MIT, Stanford, Berkeley BAIR, CMU...), papers (arXiv, journal pages), official docs, changelogs and release notes, official government pages for policy news.
Open-source AI (first-party only): official project blogs and release pages, e.g. Hugging Face, PyTorch, Qwen, LangChain, Ollama, vLLM, llama.cpp, Transformers, Meta Llama, Mistral, Ai2, DeepSeek GitHub organisations, and model cards on huggingface.co published by the model's own organisation.
Not allowed as a source: news aggregators, social media posts, third-party blogs, press-release reposts.
One exception, only for reaction pieces (`articles.format = 'reaction'`): established news outlets (`sources.role = 'press'`) and public first-party community pages (`sources.role = 'community'`), both with `kind = 'official'`, may be extra sources for the reaction itself. See "Reaction pieces" below. Straight news never uses them.

## Steps for each run

1. Candidates: read `feed_items` where `status = 'new'` (breaking inbox, with `summary`), then check the newsrooms without feeds listed below.
2. Dedup check for each candidate. The dedup state lives in D1, nowhere else.
   - Fast path, no API token needed: `GET https://ai.senel.tr/api/recent?days=30` (max 90, at most 600 items, never cached) returns `id`, `story_id`, `primary_url`, `is_development`, `published_at`, `organization`, `langs` and `title_en` for recent articles. Compare candidates against it once per run.
   - **Archive check (since 2026-12-30), for every story you are about to write:** a development of a story older than 30 days is not in `/api/recent`. Before writing, call `GET https://ai.senel.tr/api/match?q=<2-6 distinctive English words>` (company or lab plus product, model, law or project name, e.g. `q=openai agents sdk`). It returns at most 8 articles of any age (newest stories included; it is edge-cached for an hour, so a story you wrote minutes ago may be missing) (`id`, `story_id`, `slug`, `is_development`, `published_at`, `primary_url`, `title_en`) where every word appears in the English title or summary. If one is the same story, write a development (same `story_id`, `is_development = 1`); if it is the same event, add a source instead. Limits: one call per story you write (two if the first had no hit and you can name it differently), at most 15 calls per run. No hit means a new story. Do not loop over old articles or re-check them; the check runs only for what this run writes, so its cost does not grow with the archive. Followers of a story see its developments on the site (docs/FOLLOW.md), so linking `story_id` correctly matters.
   - To look further back for a topic: `GET https://ai.senel.tr/api/search?q=<words>&lang=en` (full-text, BM25-ranked).
   - Exact check before insert: `SELECT id FROM articles WHERE primary_url = ?` -> exists: skip, mark feed item `used`.
   - Same event as an existing article but from another official page: add that page as an extra `sources` row of the existing article instead of a new article.
   - If it is a genuinely new development of an existing story (new release, new numbers, a decision, a correction), insert a new article with the same `story_id` and `is_development = 1`.
3. Read the official page itself. Write:
   - `title` (<= 110 chars), `summary` (1-3 sentences), `body` (light markdown: paragraphs, `## ` headings, `- ` lists, `**bold**`, `` `code` ``). Own words, no copied sentences, quotes of at most a few words, numbers exactly as the source gives them, the source's claims attributed to it.
   - The body follows "Article structure: one story, two readers" below. Do not cut stories short.
   - Same content in `tr`, `en` and `de` (three `article_i18n` rows). German: natural, formal-neutral ("Sie" is not needed in news text), own words, not a word-by-word translation.
   - 1-3 topic tags (`tags.kind = 'topic'`) at positions 0-2; the first one drives the cover.
   - `audience`: who the story is for, from `dev ai health biz`, in order of fit. See "Audience (interest profiles)" below. Every new article gets it.
   - Company/lab tags: also add one `article_tags` row per organization in `articles.organization` that has an org tag (`tags.kind = 'org'`), at `position` 10, 11, ... They never count toward the 1-3 topic tags and never sit at position 0. See "Company and lab tags" below.
   - `kind = 'breaking'` only for major releases, security incidents or policy decisions announced in the last 24 hours.
   - `format`: `'news'` for every normal story (the default). `'reaction'` only for a reaction piece that passes "Reaction pieces" below.
   - `featured_rank` (importance 0-100) on **every** article, featured or not: see "Featured". The home slider is filled by it.
4. Insert, draft first. The D1 query API (`POST /accounts/{account}/d1/database/{db}/query`, body `{"sql": "...", "params": [...]}`) runs one statement per call, so there is no transaction across calls. Every page, list, feed, search result and push filters on `articles.status = 'published'`, so a draft is invisible. All values as bound parameters. Order (foreign keys need it):
   1. New org `tags` row, if the organization has none yet ("Company and lab tags").
   2. `stories` (INSERT OR IGNORE).
   3. `articles` with `status = 'draft'`.
   4. `article_i18n` x3 (tr, en, de), `article_tags`, `sources` (primary first), the featured UPDATE, then `glossary` / `model_releases` rows and `media` before `article_images` when needed.
   5. Mark the feed item `used` with `article_id`, or `ignored` if not relevant to AI.

   Exact statements (one per call, values as `params`). Always write `status = 'draft'` yourself: the column's default is `'published'`, so an INSERT that leaves it out publishes at once.
   ```sql
   INSERT OR IGNORE INTO stories (id) VALUES (?);
   INSERT INTO articles (id, slug, story_id, kind, is_development, primary_url, organization, published_at, status, audience, format)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?);         -- id = slug; audience e.g. 'dev ai'; format 'news' or 'reaction'
   INSERT INTO article_i18n (article_id, lang, title, summary, body) VALUES (?, 'tr', ?, ?, ?);   -- then 'en', 'de'
   INSERT INTO article_tags (article_id, tag_slug, position) VALUES (?, ?, ?);                    -- topics 0..2, org tags 10+
   INSERT INTO sources (article_id, url, title, publisher, kind, position, lang) VALUES (?, ?, ?, ?, 'primary', 0, ?);
   UPDATE articles SET featured_rank = ? WHERE id = ?;       -- every article: importance 100/50/30/10 ("Featured")
   UPDATE articles SET featured_until = strftime('%Y-%m-%dT%H:%M:%SZ', published_at, '+48 hours'), featured_rank = ? WHERE id = ?;  -- only if featured
   UPDATE articles SET push_alert = 1 WHERE id = ?;          -- only if "Push alerts" says yes (max one a day)
   UPDATE feed_items SET status = 'used', article_id = ? WHERE id = ?;
   ```
   Read-back check before publishing (expect langs=3, tags≥1, sources≥1, audience not NULL):
   ```sql
   SELECT a.id, a.status, a.audience, a.push_alert, a.featured_until,
     (SELECT COUNT(*) FROM article_i18n WHERE article_id = a.id) AS langs,
     (SELECT COUNT(*) FROM article_tags WHERE article_id = a.id) AS tags,
     (SELECT COUNT(*) FROM sources WHERE article_id = a.id) AS sources
   FROM articles a WHERE a.id = ?;
   ```
5. Read the article back from D1 and check all three languages, tags and sources are there. Then publish: `UPDATE articles SET status = 'published' WHERE id = ?`. If a write failed, fix it and retry before publishing; a draft you cannot finish stays a draft (routines never delete rows) and the run's post names it.
   Search needs no extra step: triggers on `article_i18n` keep the `search_fts` index in sync (see "Search index").
6. Notify: post the day's list (title + site link) in the owner's project chat (docs/ROUTINES.md says where). Breaking news reaches the site at the next run (08:33 or 20:33 Istanbul); the Worker's feed reader only collects candidates in between, it does not write articles. In that run, list `breaking` stories first in the post.

### Hard cases (defaults set 2026-12-17; the owner may change them)

- **Google or Google DeepMind:** write the organization the official page names as its author. Posts on deepmind.google, or blog.google posts signed by Google DeepMind, are "Google DeepMind"; Gemini app, Search, Cloud and other product posts are "Google". When the page does not say, use "Google". Both have org tags.
- **Several official pages for one launch:** `primary_url` is the maker's main announcement (blog or newsroom post). Docs, changelogs, model cards and developer-blog posts are extra `sources` rows. If only a docs page or changelog exists, it is the primary. If the main announcement appears after you already wrote the story from a docs page, add the announcement as an extra source; do not change `primary_url`.
- **The same page is updated with new facts:** `primary_url` is unique, so no second article can use it. Small corrections: update the existing `article_i18n` rows in all three languages. A real development (new numbers, wider availability): write a development article (`is_development = 1`, same `story_id`) from another official page about the update if there is one, otherwise with `primary_url` = the page URL plus `#update-YYYY-MM-DD`.
- **Model variants:** a new model name (e.g. a new "Flash" or "Mini" of a family) is a new story with its own `story_id`. A new version of the same model (new date stamp, new checkpoint, wider release) is a development of that model's story. Variants announced together are one article.
- **Developments and push:** featuring sends no notification. A development gets a push alert only if it passes the decision tree in "Push alerts" on its own.
- **Checking an existing article:** search before writing (`/api/search`, or `SELECT id FROM articles WHERE story_id = ?`). Never overwrite an article's `published_at` except to correct it to the source date.
- **Hiding a story:** `UPDATE articles SET status = 'hidden' WHERE id = ?` takes it off every page, feed and the sitemap without deleting it. Do it only when the owner asks, or when a story breaks the source or copyright rules here; say so in the run's post. `status = 'published'` brings it back.

### Newsrooms without feeds (check every run)

These publish important news but have no working feed, so the routine opens them directly each run and compares with `/api/recent`:
- Anthropic: anthropic.com/news and anthropic.com/research
- Meta: ai.meta.com/blog (rarely updated now) and about.fb.com/news (AI items)
- DeepSeek: api-docs.deepseek.com/news
- xAI: x.ai/news (now redirects; follow it) and the Grok developer release notes
- Qwen: qwen.ai/research
- Amazon: aboutamazon.com/news/aws (AI items)
- Apple: apple.com/newsroom (AI items)

### Coverage check (Sunday, with the weekly digest)

Once a week, before writing the digest, open the news index of each big lab (OpenAI, Google / DeepMind, Anthropic, Meta, Microsoft, Apple, Amazon, NVIDIA, Mistral, DeepSeek, xAI) and list their major posts of the last 7 days. Anything major that is not in D1 gets written up with its real source date (see "Older news"). Routines do not change repo files, so the run's post says what was missing and why, and suggests the fix (a feed, a filter, a rule); a later work session makes the fix and records it in `docs/STATE.md`.

Slug/id format: `yyyy-mm-dd-short-english-words` (lowercase, a-z 0-9 and hyphens). `story_id`: short stable name, e.g. `openai-gpt-6`.

## Article structure: one story, two readers

Owner's rule (Dec 16): stories are not kept short. The same article serves a reader with no technical background and an engineer. The details are often what makes a story interesting (the owner's example: a UK government AI security evaluation that compared one model with another and found it performed almost on par; the setup and the numbers are the story).

Order of the body, in every language:

1. **Plain opening** (3-5 short paragraphs, about 150-250 words): what happened, who did it, why it matters, what changes for ordinary people. No jargon; when a technical word is needed, explain it in a few words. Someone who reads only this part must understand the news.
2. **Optional context** (`## ` headings of your choice): background, earlier steps of the story, reactions from other official sources.
3. **Deep section**, under exactly this heading (the site detects it and shows it as a highlighted panel):
   - `tr`: `## Derinlemesine`
   - `en`: `## In depth`
   - `de`: `## Im Detail`

   About 150-400 words for engineers: method and setup (what was tested, how, on what data or tasks), the concrete numbers (benchmarks, scores, sizes, costs, dates) exactly as the source gives them, how results compare (with other models, earlier versions, baselines), and the limits or caveats the source itself states. `### ` sub-headings and `- ` lists are welcome. Everything from the official source or the paper it links to; attribute claims ("the institute reports..."). Never invent or estimate numbers. If the source has no technical substance, leave the deep section out rather than pad it.
4. **For `developer` articles**, the developer section comes last (see "For developers").

Headings in the body never repeat the article title. Read-aloud reads the whole body, so the plain opening must also sound good aloud.

## Reaction pieces ("Tepkiler" / "Reactions" / "Reaktionen")

Owner's rule (2026-12-20): when an announcement draws a wide, notable reaction from developers or communities, positive or negative, the reaction is news in its own right ("bunlar konuşuluyor"). Examples: a lab limits what its models may be used for and developers push back; after a launch, open-source alternatives grow fast. Such a piece is labelled on the site as "Tepkiler" / "Reactions" / "Reaktionen", with a note on the article page that the reactions belong to those named and are not the site's view (src/i18n.js `reactionNote`), and is marked up as `AnalysisNewsArticle`.

**When to write one (all must hold):**
- There is an official trigger: a first-party announcement, release or decision. It is the `primary` source, as for any story.
- The reaction is wide: at least **two independent established news outlets** report it, or one outlet plus a measurable first-party signal (a public petition or open letter page with its count, an open-source project's sudden growth on its own repository or Hugging Face page, the product's own forum or issue tracker with many reports). One viral post, a hashtag alone, or the chatter that follows every launch is not enough.
- It is about the AI field (models, tools, policies, open source), not about a person.
- At most **one reaction piece per run**, and it counts toward the run's cap. Skip it rather than write a weak one.

**Sources:**
- `primary`: the official announcement.
- `official` (no role): the company's own response or clarification, and statements published on the sites of other organisations, labs or open-source projects.
- `role = 'press'` (with `kind = 'official'`): established news outlets with an editorial process (e.g. Reuters, AP, The Verge, Ars Technica, TechCrunch, Wired, Heise, The Register, Financial Times, Bloomberg). Not aggregators, not opinion blogs, not newsletters.
- `role = 'community'` (with `kind = 'official'`): public first-party community pages, linked as a whole (a forum thread, an issue, a petition page, a project repository). Never a social media post, and never a page that is only one private person's account.
- Open each page yourself; never write from a snippet. The rule on copying stays: own words, quotes of at most a few words.

**How to write it:**
- Title and summary say plainly that this is about the reaction ("Geliştiriciler X kararına tepkili", "Developers push back on ...").
- Plain opening: what was announced (from the official page), then what the reaction is, how wide, and where it shows. Then the company's response if it gave one; if it gave none, say so only after checking its newsroom and the pieces you cite.
- Every reaction is attributed: "The Verge reports...", "an open letter signed by N developers says..." (number as the page gives it). Never state a reaction's claim as fact, and never say "everyone" or "the community" thinks something.
- Give both sides where both exist: the strongest criticism and the strongest support or the company's reasons, with the same care.
- No names of private individuals and nothing about their lives. Public figures (executives, project maintainers speaking in that role) may be named with what they said in public.
- `## Derinlemesine` / `## In depth` / `## Im Detail` holds what the official page actually changes (scope, dates, which products), and any numbers the reaction pages give, each attributed.
- `kind` stays `'daily'`; a reaction piece is never `breaking`, never gets a push alert, and is featured only with `featured_rank` below 50.
- `story_id` is the announcement's story; set `is_development = 1` when that story already has an article. A reaction is not a duplicate of the news article: same event, different subject. Its `primary_url` must still be unique: use the announcement URL plus `#reactions` when the news article already uses the announcement URL.
- Audience, tags, three languages, read-back and publishing: as for every story.

Insert example (only the parts that differ):
```sql
INSERT INTO articles (id, slug, story_id, kind, is_development, primary_url, organization, published_at, status, audience, format)
  VALUES (?, ?, ?, 'daily', 1, 'https://example.com/news/x#reactions', ?, ?, 'draft', ?, 'reaction');
INSERT INTO sources (article_id, url, title, publisher, kind, role, position, lang) VALUES (?, ?, ?, ?, 'official', 'press', 1, ?);
INSERT INTO sources (article_id, url, title, publisher, kind, role, position, lang) VALUES (?, ?, ?, ?, 'official', 'community', 2, ?);
```
`published_at` is the date of the reaction coverage you rely on (the newest of the outlets' dates), not the announcement's date.

## Upcoming dates ("Yaklaşanlar" / "Upcoming" / "Termine", since 2026-12-30)

The page `/{lang}/yaklasanlar|upcoming|termine` lists dated events from the tables `events` + `event_i18n` (migrations/0018_events.sql), each with an "add to calendar" file (`/ics/{lang}/{id}.ics`). Details: docs/UPCOMING.md.

- **When to add:** while writing a story (or reading its official source) that states an exact future date: a law or rule taking effect, a consultation or comment period closing, a parliamentary or congressional hearing or vote, a court deadline, a model or API shutdown or deprecation date, a scheduled launch with a fixed date, a major conference. Only exact days (YYYY-MM-DD); "early 2027" or "Q2" is not a date. At most 5 new events per run.
- **Source:** the official page that states the date (the same source rules as stories). If official pages disagree, use the earlier date and say so in the note.
- **Text:** a short title and one or two sentences (who, what happens, who it affects) in tr, en and de, own words. `organization` is who sets the date.
- **Dedup:** `SELECT id FROM events WHERE starts_on = ? AND (source_url = ? OR article_id = ?)` before inserting; `INSERT OR IGNORE` on the id. When a date moves, update `starts_on`/`ends_on` and `updated_at` (keep the id); when it is cancelled, set `status = 'cancelled'`.
- **Cost:** never scan or rewrite past events; only insert or update the ones this run finds.

```sql
INSERT OR IGNORE INTO events (id, starts_on, ends_on, kind, organization, source_url, article_id)
VALUES ('2027-02-09-us-house-hearing-ai-ceos', '2027-02-09', NULL, 'hearing', 'US House Energy and Commerce Committee', '<official url>', '<article id or NULL>');
-- kind: law | hearing | shutdown | release | conference | deadline | other
INSERT OR IGNORE INTO event_i18n (event_id, lang, title, note) VALUES (?, 'tr', ?, ?), (?, 'en', ?, ?), (?, 'de', ?, ?);
```

## Organization field

`articles.organization` is shown as-is in every language, so keep it language-neutral: company names joined with ` · ` (for example `Anthropic · OpenAI · Google`). Do not write "ve diğerleri", "and others" or "und weitere"; when the list is long, end it with one of those words in Turkish only and the site swaps in the reader's language (`orgText` in render.js). Never put a sentence or a person's role there.

## For developers

The section `/tr/yazilimcilar`, `/en/developers`, `/de/entwickler` lists articles tagged **`developer`**.

- Tag `developer` (as the 2nd or 3rd tag, keep the topic tag first) when a story matters to people who build software: agentic coding tools (Claude Code, Codex, Copilot, Cursor...), SDK and API changes (new endpoints, pricing, rate limits, deprecations), what a new model means for developers (context size, tool use, price per token, availability in the API), and open-source developer tooling (frameworks, inference servers, eval tools).
- Within the per-run cap, prefer developer stories over general business news.
- Every `developer` article ends (after the deep section) with a short section in each language: `## Yazılımcılar için ne anlama geliyor` / `## What this means for developers` / `## Was das für Entwickler bedeutet`: 2-4 sentences or bullets on what changes in practice (what to try, migrate, watch out for). Facts only from the official source; mark your own advice as advice.

## Publication date (`published_at`)

`published_at` is the moment the **official source** published the news, not the moment we wrote the article. Every list, feed and sitemap is ordered by it (newest first; ties by id), so it decides where the article appears.

- Take the exact time from the official page: `article:published_time` meta, JSON-LD `datePublished`, the official RSS `pubDate`, or the GitHub API (`published_at` of a release). Store it as UTC `YYYY-MM-DDTHH:MM:SSZ`.
- If the source gives only a date, use `T12:00:00Z` of that date. Some sites (Anthropic, Hugging Face, Meta) put `T00:00:00Z` in their metadata when they mean "this day": treat that as date-only.
- Never use the run time, and never give several articles the same invented time.
- When the source later shows a different time, correct `published_at`.

## Older news (backfill)

Articles older than the last few days may be added, with the same rules as any other article and their real source date. They take their place by date in the lists; they never go to the slider.

## Featured (home page slider)

Owner's rule (2026-12-20): the slider is never empty or nearly empty. It always holds up to **10** stories from the last 21 days, the most important and newest first, fading ones toward the end; a story does not simply drop out when its featuring time ends. The Worker picks them (`SLIDER_IDS` in src/worker.js) by "heat":
- **Actively featured** first: `featured_until` in the future and `published_at` in the last 72 hours.
- Then the rest by **importance ÷ (1 + age in days)**, importance being `featured_rank`. So a major story from two days ago comes before a notable one from today, and slides back as it ages.
- Stories in the slider are left out of the date-ordered list below it (on every page of that list), so nothing shows twice.
- The two biggest actively featured stories (`featured_rank >= 50`) stay first for every reader; the rest is reordered on the device for the reader's interests (docs/PROFILES.md).

**Every new article gets an importance, featured or not**, in the insert step:
`UPDATE articles SET featured_rank = ? WHERE id = ?`
- `100`: breaking (`kind = 'breaking'`): a major release, security incident or policy decision.
- `50`: major: a new frontier or widely used model, a big product launch, a policy step, a result many readers will care about.
- `30`: solid: a notable developer release (major version of a popular tool), a strong research result, a significant open-source model.
- `10`: notable but narrow. Reaction pieces: `10` or `30`, never 50 or more.
- `0`: only for filler you would not show in the slider at all.
Never inflate a rank to fill the slider: the decay and the 21-day window keep it full on quiet days.

**Actively featuring** (for the day's hot stories, which go first): set `featured_until` too, counted from the source date, in the same step:
`UPDATE articles SET featured_until = strftime('%Y-%m-%dT%H:%M:%SZ', published_at, '+48 hours'), featured_rank = ? WHERE id = ?`
- Duration: `+48 hours` by default, `+72 hours` for `kind = 'breaking'`. If that time is already past (an older article), set only `featured_rank`.
- Feature as many per run as truly qualify (usually 0-3). The slider shows at most 10 in total; active ones beyond 10 wait for a slot by heat.
- The "Son dakika / Breaking / Eilmeldung" badge shows on cards only for 72 hours after `published_at`.
- Featuring does **not** send a notification (changed 2026-12-18 at the owner's request). Notifications are the daily summary and, rarely, a push alert: see the next section.

## Push alerts (decision tree, owner's rule from 2026-12-18)

Readers get at most **2 notifications a day**. The daily summary is the default one (docs/DAILY.md, `daily_digests.push`). The second slot is for a push alert: a story big enough to interrupt someone's day. Most days have none. A normal model release is **not** an alert, even a big one (a new Claude, GPT or Gemini version, a new open-weights model, a benchmark record): it goes in the daily summary and can be featured.

Set the alert in the same write as the featured UPDATE: `UPDATE articles SET push_alert = 1 WHERE id = ?`. Only on a story written in this run, and only when every answer below leads to yes:

1. **Is it fresh?** The event happened in the last 12 hours (source date). If not: no alert.
2. **Was it a surprise?** Not a scheduled launch, keynote, earnings call or an announcement trailed in advance. If it was expected: no alert, unless step 4 (b), (c) or (d) applies anyway.
3. **Does it reach beyond AI specialists?** Ordinary people who use AI products, most developers, or markets and governments would notice or be affected within days. If only researchers or one niche care: no alert.
4. **Is it one of these kinds?**
   - (a) A leadership or ownership shock at a major AI company or platform: CEO or founder leaves or is removed, merger or acquisition of a major lab, a major lab shuts down or splits, or a CEO statement that changes the company's direction or the industry's (e.g. a Cloudflare, OpenAI or Google CEO announcing a policy that changes how the web or AI works for everyone).
   - (b) A law, court ruling or government action that takes effect and changes how a widely used AI product can be used, sold or trained (a ban, a forced shutdown, a binding ruling), not a draft or a hearing.
   - (c) A security or safety incident affecting millions of users: a large data leak, a major outage of a top AI service lasting hours, a confirmed misuse wave.
   - (d) A capability step that the maker's own page backs with numbers and that independent experts call a clear break from the frontier (not "better on benchmarks"), or a frontier model made free or open to everyone.
   If none fits: no alert.
5. **Would a reader thank us for the interruption?** If you hesitate, the answer is no.

Then:
- At most one `push_alert = 1` per Istanbul day. If two stories pass, mark the bigger one only; the other stays in the summary.
- Name the alert in the run's post ("Push alert: <title>, because <which kind>"), so the owner can see the call.
- Turning an alert off before it goes out: `UPDATE articles SET push_alert = 0 WHERE id = ?` (the Worker checks every 15 minutes, only between 09:00 and 21:30 in the reader's language zone, so an alert written at 08:33 goes out at 09:00).
- The Worker enforces the limits (docs/PUSH.md "Sending rules"); the routine only decides which story qualifies.

## Company and lab tags

The companies page (`/tr/firmalar`, `/en/companies`, `/de/firmen`, last chip of the tag bar) lists every org tag with at least one story; tapping one opens its normal tag page. There is no separate company table: companies are rows in `tags` with `kind = 'org'` (migrations/0008_org_tags.sql).

- Columns: `slug` (e.g. `openai`), `name_tr/en/de`, `hue` (badge colour), `mark` (1-4 letters drawn in the badge), `logo` (NULL; only set it to `/logos/<slug>.svg` when the owner has supplied an official file that may be used, never a copy made by the routine), `match` (JSON array of names as written in `articles.organization`, e.g. `["Amazon","AWS"]`).
- Write `articles.organization` with the exact names in `match` (e.g. "Google DeepMind", not "DeepMind (Google)"), separated by " · ".
- The site's cron also links stories from the last 3 days to org tags by `match`, so a missed row fixes itself; adding the rows in the insert is still the routine's job.
- New company or lab with its first story: create the tag in the same transaction, then tag the story:
  `INSERT OR IGNORE INTO tags (slug, name_tr, name_en, name_de, hue, kind, mark, match, site) VALUES (?, ?, ?, ?, ?, 'org', ?, ?, ?)`
  `site` is the organization's own domain (e.g. `openai.com`, migrations/0009_org_sites.sql); the companies page and the story bar use it for the icon, so a row without it shows letters only.
  Pick a hue (0-359) not too close to existing org tags, a short `mark` of 1-4 letters, and a slug in lowercase ASCII with hyphens. Only for real organizations that publish AI work (companies, labs, universities, regulators), not for products or people.

## Daily summary (20:33 run)

The 20:33 Istanbul run writes the day's summary ("Günün özeti") after its own stories are published: 3-8 items, featured first, with a separate speech script for read-aloud, draft first. The 08:33 run writes yesterday's only if it is missing. The full procedure is in `docs/DAILY.md`; it is part of every 20:33 run.

## Weekly digest

Every Sunday the weekly digest is written from the week's articles. The full procedure is in `docs/WEEKLY.md`.

## Sources: language

`sources.lang` is the language of the source's title (`'en'` default; set `'tr'`, `'de'`... when the page is in another language). It lets screen readers and read-aloud pronounce the title correctly.

## Images and figures

Default is **no image**: every article already gets a generated cover. Add a figure only if it helps understanding (a chart, a diagram, a results table) **and** reuse is clearly allowed:

- Allowed: an explicit open licence on the image or its page (e.g. CC BY 4.0 / CC BY-SA on an arXiv paper, a university news page or a government page; public domain), an official press or media kit, or terms that explicitly allow reuse with credit.
- Not allowed: anything without such a grant. Most company blogs (including Anthropic, OpenAI and Google blog images) do not grant reuse in their terms unless a press kit says so: **link to the page instead**. CC BY-NC / ND images only if shown unchanged on this non-commercial site, and note the licence exactly. If unsure, don't embed.
- Never: logos used as decoration, photos of people, screenshots of paywalled content, images with no visible source.

Storing (no hotlinking): download the original once, resize so the longest side is at most 1600 px, save as PNG (charts) or WebP/JPEG (photos), **at most 1 MB**. Then, in one transaction:
1. `INSERT INTO media (id, content_type, data_b64, width, height) VALUES (?, ?, ?, ?, ?)` with id `<article-id>-fig<N>` and the bytes as base64.
2. `INSERT INTO article_images (article_id, position, media_id, alt_tr, alt_en, alt_de, caption_tr, caption_en, caption_de, credit, license, license_url, source_url) VALUES (...)`.
3. Put the figure in all three bodies (`tr`, `en`, `de`) as a line of its own: `[[fig:N]]`.

The site serves it from `/media/<id>` and shows under it the caption, the credit, the licence (linked to `license_url`) and a link to `source_url`.

Alt text and captions (accessibility, required in all three languages):
- `alt_tr` / `alt_en` / `alt_de`: what the image shows and its main takeaway, in 1-2 sentences, written for someone who cannot see it. For a chart: what is compared, the axes and the key numbers ("Bar chart: model X solves 62% of tasks, model Y 48%"). No "image of", no file names, no copied caption text.
- `caption_tr` / `caption_en` / `caption_de`: one short sentence in your own words on why the figure matters.
- `credit`: authors / organisation and the figure number, e.g. `Figure 3, Lee et al. (2026), arXiv:2612.01234`.
- Read-aloud reads each figure as "Görsel: <alt>. <caption>" (TR) / "Image: <alt>. <caption>" (EN) / "Bild: <alt>. <caption>" (DE), so both must read well aloud: no symbols, no markdown, numbers written as digits.

## Ratings page

`/tr/siralama`, `/en/ratings` and `/de/rangliste` are filled automatically by the Worker every 12 hours from the LMArena leaderboard dataset on Hugging Face (CC BY 4.0): 9 boards (text, webdev, vision, search, documents, text-to-image, image edit, text-to-video, image-to-video) plus the text board's categories (stored as board `lmarena-text~<category>`). The routine does not write to `ratings`. Other leaderboards (Artificial Analysis, SWE-bench, Epoch AI, OpenRouter, LiveBench) are only linked; do not copy their data (Artificial Analysis and OpenRouter terms forbid it).

## Glossary (term explanations)

Story bodies are linked to the glossary automatically: the first mention of a known term gets a dotted underline and a tap shows a short explanation (`src/glossary.js`, tables `glossary` + `glossary_i18n`). The routine never writes links or explanations into the body itself.

When a story uses a technical term the glossary lacks and a general reader would stop at it (e.g. a new method, a protocol, a model type), add it in the same run (two statements, two API calls: the API runs one statement per call):

```sql
INSERT OR IGNORE INTO glossary (id) VALUES ('speculative-decoding');
INSERT OR REPLACE INTO glossary_i18n (term_id, lang, name, match, short) VALUES
 ('speculative-decoding','tr','Spekülatif çözümleme','spekülatif çözümleme*|speculative decoding','<1-2 cümle>'),
 ('speculative-decoding','en','Speculative decoding','speculative decoding','<1-2 sentences>'),
 ('speculative-decoding','de','Spekulatives Dekodieren','spekulative* Dekodier*|speculative decoding','<1-2 Sätze>');
```

- `short`: 1-2 plain sentences in your own words, in each language; never copied from a dictionary, Wikipedia or the source. No links, no email addresses.
- `match`: `|`-separated aliases as they appear in text. A trailing `*` allows word endings (Turkish suffixes: `token|tokenl*`). An all-caps alias (`RAG`, `MoE`) matches case-sensitively; others ignore case. Keep aliases specific so ordinary words do not light up.
- `id`: lowercase ASCII with hyphens; it is the anchor on `/{lang}/terimler|glossary|glossar`.
- Do not add brand or product names, people or companies; only concepts.
- Check first that the term is not there under another name: `SELECT term_id, name FROM glossary_i18n WHERE lang = 'en' AND (match LIKE ? OR name LIKE ?)` with `%<word>%`.
- Turkish name: the term Turkish tech press uses; if there is none, keep the English term as `name` and explain it in Turkish in `short`. German the same way.
- A new term links in stories within about 40 minutes (glossary.js keeps the term list for 10 minutes per Worker instance, article pages are cached 3 hours).
- Pronunciation: if the new term (or any name in a new story) is an English abbreviation or name that Turkish or German voices would read wrongly and it is not already in `src/pronounce.js` or the `pronunciations` table, add `pronunciations` rows for `tr` and `de` in the same run. How: docs/DAILY.md "Step 4: pronunciations".

## Model timeline

`/tr/model-cikislari`, `/en/model-releases`, `/de/modellstarts` ("Model çıkışları"; old `model-takvimi` URLs 301 here) list model launches by date (`src/releases.js`, tables `model_releases` + `model_release_i18n`). When a story announces a new model (or a new version that is available to use), add a row in the same run (two statements, two API calls):

```sql
INSERT OR IGNORE INTO model_releases (id, name, organization, released, kind, open_weights, source_url, article_slug, ratings_match)
 VALUES ('<id>', '<official model name>', '<organization>', '<YYYY-MM-DD from the official announcement>', 'text', 0, '<official announcement URL>', '<our article slug>', '<name as on LMArena, | separated, or NULL>');
INSERT OR REPLACE INTO model_release_i18n (release_id, lang, note) VALUES ('<id>','tr','<one sentence>'),('<id>','en','<one sentence>'),('<id>','de','<one sentence>');
```

- `released`: the date the maker announced or released it, from the official source (same rule as `published_at`), not the date we wrote about it.
- `kind`: `text`, `image`, `video`, `audio`, `science` or `special`. `open_weights` = 1 only when the weights are downloadable.
- `ratings_match`: names as they appear on the ratings page; the ratings page then links the model to its timeline entry and the timeline shows its best rank. Leave NULL when unsure.
- The note is one short sentence in your own words. Research results and features of an existing model are not launches. A preview with limited access (waitlist, selected testers) is not a launch; a model anyone can use in the maker's public API or app is, even when the maker calls it "preview" (decided 2026-12-17).
- A model that takes text, images and audio but mainly answers in text is `text`; `kind` follows the main output.

## Accessibility checklist for every article

- All three languages present; titles and summaries read well aloud.
- Headings in the body start at `## ` (the page title is the only H1).
- Link text says where it goes (no "here", "click").
- Every figure has `alt_tr`, `alt_en`, `alt_de`, `caption_tr`, `caption_en`, `caption_de`, `credit`, `license`, `license_url`, `source_url`.

## Tags

Use only slugs from the `tags` table. Each tag has `name_tr`, `name_en`, `name_de`. A new tag needs all three names (`INSERT INTO tags (slug, name_tr, name_en, name_de) VALUES (...)`).

### Health and medicine (`health`)

Two topic tags have their own section page and tab: `developer` (/tr/yazilimcilar) and `health` (/tr/saglik, /en/health, /de/gesundheit). Tag a story `health` when its main subject is AI used in medicine, health care, clinical work, drug discovery, disease tracking or public health, or life-science research aimed at human health (for example protein or cell models built for medicine). Add it next to the other topic tags; the section page fills itself. Do not tag `health` when health is only one example among many in a general model launch, or for wellness marketing with no medical content. Health stories follow the same source rules as every other story: official sources only (the lab, the company, the university, the journal or a health authority), no medical advice in our own words, and say clearly when a result is research and not an approved treatment.

## Audience (interest profiles)

Readers can pick interest profiles (docs/PROFILES.md); the featured slider, the default tabs and the weekly digest follow them. The routine tells the site who each story is for in `articles.audience`. Set it on **every** new article, in the same run, as part of the insert (`INSERT INTO articles (..., audience) VALUES (..., ?)`) or right after:

`UPDATE articles SET audience = ? WHERE id = ?` params `['dev ai', id]`

- Value: space-separated keys, the best fit first, one to three keys, only from this list:
  - `dev` Software & security: developer tools, coding models and agents for code, APIs/SDKs, releases of open-source tools and libraries, vulnerabilities, attacks, security research, cryptography.
  - `ai` AI professional: model launches and updates, research papers, open weights, benchmarks and evaluations, training and inference techniques, alignment and interpretability research.
  - `health` Health & medicine: the same scope as the `health` tag (section "Health and medicine").
  - `biz` Business & regulation: company moves, funding, partnerships, compute and data-centre deals, pricing, laws, regulators, elections, standards bodies, government policy.
- Every story is also for General; never write `general`.
- Give a story a key only when a reader of that profile would really want it near the top. A model launch with a coding focus: `ai dev`. A health model paper: `health ai`. An EU AI Act decision: `biz`. A security incident at a company: `dev biz`.
- A story tagged `health` must have `health` in its audience; a story tagged `developer` must have `dev`.
- If you forget, the site falls back to the topic tags (`src/profiles.js`), but the routine's own value is better: always set it.
- Fix an old one the same way (`UPDATE articles SET audience = ? WHERE id = ?`); pages show it within their cache time.

## Search index

`search_fts` (SQLite FTS5, `unicode61 remove_diacritics 2`, with ı/İ -> i and ß -> ss folded) is filled **only by triggers** on `article_i18n` (insert, update, delete). Never write to `search_fts` directly; just write `article_i18n`. To rebuild after a manual fix, run the backfill at the end of `migrations/0004_search.sql`.

## SEO notes

Titles <= 110 characters and summaries of 1-3 sentences become the page title and meta description in each language, so make them specific and self-contained. The Worker builds canonical URLs, hreflang, Open Graph, JSON-LD `NewsArticle` (with sources as `citation`) and per-language sitemaps from the row data; nothing to add by hand.

## Caching (what to expect after an insert)

Pages are cached per Cloudflare data centre: home, tag and section lists for up to 5 minutes, articles for 3 hours (since 2026-12-28), search for 1 minute. A development therefore shows in an older article's timeline within about 3 hours; it shows in lists and in readers' follow marks (docs/FOLLOW.md) within minutes. A new article appears in lists within about 5 minutes; no purge is needed.
