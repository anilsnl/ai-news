# Editorial routine (daily digest + breaking news)

The site never copies text or images. Every article is written fresh, in Turkish and English, from official sources.

## Allowed sources

First-party only: company blogs and newsrooms (Anthropic, OpenAI, Google / Google DeepMind / Google Research, Meta AI, Microsoft Research, NVIDIA, Hugging Face, Mistral, AWS, Cloudflare...), university and lab sites (MIT, Stanford, Berkeley BAIR, CMU...), papers (arXiv, journal pages), official docs, changelogs and release notes, official government pages for policy news.
Not allowed as a source: news aggregators, social media posts, third-party blogs, press-release reposts.

## Steps for each run

1. Candidates: read `feed_items` where `status = 'new'` (breaking inbox), then check official newsrooms without feeds (anthropic.com/news, ai.meta.com/blog, mistral.ai/news).
2. Dedup check for each candidate:
   - `SELECT id FROM articles WHERE primary_url = ?` -> exists: skip, mark feed item `used`.
   - `SELECT a.id, a.story_id, i.title FROM articles a JOIN article_i18n i ON i.article_id = a.id AND i.lang = 'en' WHERE a.published_at >= date('now','-30 day') ORDER BY a.published_at DESC` -> if it is the same event as an existing article from another official page, add that page as an extra `sources` row of the existing article instead of a new article.
   - If it is a genuinely new development of an existing story (new release, new numbers, a decision, a correction), insert a new article with the same `story_id` and `is_development = 1`.
3. Read the official page itself. Write:
   - `title` (<= 110 chars), `summary` (1-3 sentences), `body` (light markdown: paragraphs, `## ` headings, `- ` lists, `**bold**`, `` `code` ``). Own words, no copied sentences, quotes of at most a few words, numbers exactly as the source gives them, the source's claims attributed to it.
   - Same content in `tr` and `en`.
   - 1-3 tags from the `tags` table; the first one drives the cover.
   - `kind = 'breaking'` only for major releases, security incidents or policy decisions announced in the last 24 hours.
4. Insert (one transaction via the D1 query API, all values as bound parameters): `stories` (INSERT OR IGNORE), `articles`, `article_i18n` x2, `article_tags`, `sources` (primary first). Then mark the feed item `used` with `article_id`, or `ignored` if not relevant to AI.
5. Read the article back from D1 and check both languages and all sources are there.
6. Notify: post the day's list (title + site link) in the main chat; for `breaking`, post right away.

Slug/id format: `yyyy-mm-dd-short-english-words` (lowercase, a-z 0-9 and hyphens). `story_id`: short stable name, e.g. `openai-gpt-6`.
