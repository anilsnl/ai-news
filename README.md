# AI Haber · ai.senel.tr

Official-source AI news in Turkish, English and German, on Cloudflare's free tier only.

Agents and new contributors: start with [docs/HANDOFF.md](docs/HANDOFF.md) (map, jobs, health checks), then [CLAUDE.md](CLAUDE.md) (architecture, schema, limits), [docs/DEPLOY.md](docs/DEPLOY.md) and [docs/STATE.md](docs/STATE.md).

## Architecture

| Part | What | Free-tier limit that matters |
|---|---|---|
| `src/worker.js` | One Worker: server-rendered dark site, RSS, JSON API, SVG covers | 100k requests/day, 10 ms CPU |
| `public/` | CSS, app JS (read-aloud, install-as-app, slider), icons, manifests, service worker | static assets are free |
| D1 `ai-news` | stories, articles, TR/EN/DE text, tags, sources, feed inbox, FTS5 search | 5M rows read / 100k written per day, 500 MB per database |
| Cron `*/15 * * * *` | polls official RSS/Atom feeds (4 per run) into `feed_items` | 5 cron triggers per account |
| Claude routines | daily 08:33/20:33 and Sunday 17:47 Istanbul: read official sources, write TR/EN/DE in own words, insert rows (docs/ROUTINES.md) | no Cloudflare cost |

No R2, no Workers AI, no Vectorize, no paid plan, no payment method.

## Routes

- `/tr/`, `/en/`, `/de/` home; `/{lang}/tag/{slug}`; `/{lang}/a/{slug}` article
- about, ratings, developers, search under localized slugs (see CLAUDE.md); `/{lang}/rss.xml`; sitemaps
- `/api/articles?lang=tr&limit=20&tag=safety`, `/api/search?q=&lang=`, `/api/recent?days=30`
- `/cover/{id}.svg` generated cover (deterministic per article and primary tag)

## Dedup rules

- `articles.primary_url` is UNIQUE, so one official page can only ever become one article.
- A real new development of an earlier story is a new article with the same `story_id` and `is_development = 1`; the article page shows the whole story timeline.
- See `docs/EDITORIAL.md` for the checks the editorial routine runs before inserting.

## Local dev

```bash
npx wrangler d1 migrations apply ai-news --local   # local only; remote: docs/DEPLOY.md
python3 scripts/json_to_sql.py data/seed-2026-12-16.json > /tmp/seed.sql
npx wrangler d1 execute ai-news --local --file /tmp/seed.sql
npx wrangler d1 execute ai-news --local --file data/backfill-de.sql
npx wrangler dev --local
```
