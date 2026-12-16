# AI Haber · ai.senel.tr

Official-source AI news in Turkish and English, on Cloudflare's free tier only.

## Architecture

| Part | What | Free-tier limit that matters |
|---|---|---|
| `src/worker.js` | One Worker: server-rendered dark site, RSS, JSON API, SVG covers | 100k requests/day, 10 ms CPU |
| `public/` | CSS, read-aloud JS (Web Speech API), favicon | static assets are free |
| D1 `ai-news` | stories, articles, TR/EN text, tags, sources, feed inbox | 5M rows read / 100k written per day, 5 GB |
| Cron `*/15 * * * *` | polls official RSS/Atom feeds (4 per run) into `feed_items` | 5 cron triggers per account |
| Claude routine | reads official sources, writes TR+EN in its own words, inserts rows, notifies | no Cloudflare cost |

No R2, no Workers AI, no paid plan, no payment method.

## Routes

- `/tr/`, `/en/` home; `/{lang}/tag/{slug}`; `/{lang}/a/{slug}` article
- `/tr/hakkinda`, `/en/about`; `/{lang}/rss.xml`; `/api/articles?lang=tr&limit=20&tag=safety`
- `/cover/{id}.svg` generated cover (deterministic per article and primary tag)

## Dedup rules

- `articles.primary_url` is UNIQUE, so one official page can only ever become one article.
- A real new development of an earlier story is a new article with the same `story_id` and `is_development = 1`; the article page shows the whole story timeline.
- See `docs/EDITORIAL.md` for the checks the editorial routine runs before inserting.

## Local dev

```bash
npx wrangler d1 migrations apply ai-news --local
python3 scripts/json_to_sql.py data/seed-2026-12-16.json > /tmp/seed.sql
npx wrangler d1 execute ai-news --local --file /tmp/seed.sql
npx wrangler dev --local
```
